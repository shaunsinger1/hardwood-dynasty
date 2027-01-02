// Deep Franchise Mode Engine: Calendar Sim, Play-In, Playoffs, Trades, Cap, Lottery, Draft, Free Agency, Progression

import { CAP, LOTTERY_ODDS, TRAINING_FOCUS } from './constants.js';
import {
  nextId, clamp, rand, randInt, pick, gauss,
  emptyStatsLine, calcOverall, detectArchetype, deriveBadges, estimateFairSalary,
  autoAssignRotation, generateDraftClass, generateBalancedSchedule, generatePlayer, seedSeasonBreakouts,
  TIP_TIME_LABELS, getGameTipMinutes, compareGamesChrono,
} from './playerGen.js';
import {
  calcAwardLadders, calcTeamDerived, calcPlayerTradeValue, calcPickTradeValue, getTeamPayroll,
} from './analytics.js';
import { simulateGameInstant, commitGameResult } from './simEngine.js';
import {
  runDailyPersonalityPulse, computeTeamCulture, ensurePlayerPersonality,
  ensureLeaguePersonalities, revealPlayerTrait, ALL_TRAIT_KEYS,
} from './personalityEngine.js';
import { ensureLeagueReferees, progressRefereesOffseason } from './refereeEngine.js';
import {
  ensureLeagueRivalries, recordPlayerTeamMove, getOrCreateRivalry,
  captureSeasonCoreSnapshots, recordPlayoffElimination, recordFreeAgencyPoach,
  recordTradeRivalryImpact, rolloverRivalriesForNewSeason,
} from './heatRivalryEngine.js';
import { applyOffseasonWearRecovery } from './injuryEngine.js';

export const TRADE_DEADLINE_DAY = 114;
export const ALL_STAR_DAY = 122;

export const CONFERENCE_DIVISIONS = {
  East: ['Atlantic', 'Central', 'Southeast'],
  West: ['Northwest', 'Pacific', 'Southwest'],
};

function divWinPct(team) {
  const w = team.record?.divW || 0;
  const l = team.record?.divL || 0;
  return (w + l) > 0 ? w / (w + l) : 0.5;
}

function confWinPct(team) {
  const w = team.record?.confW || 0;
  const l = team.record?.confL || 0;
  return (w + l) > 0 ? w / (w + l) : 0.5;
}

export function getDivisionStandings(league, conf = null) {
  const confs = conf ? [conf] : ['East', 'West'];
  const out = [];
  for (const c of confs) {
    for (const div of CONFERENCE_DIVISIONS[c]) {
      const rows = league.teams
        .filter(t => t.conf === c && t.div === div)
        .map(t => ({ team: t, d: calcTeamDerived(t) }))
        .sort((a, b) => {
          if (b.d.winPct !== a.d.winPct) return b.d.winPct - a.d.winPct;
          if (b.d.w !== a.d.w) return b.d.w - a.d.w;
          const dwDiff = divWinPct(b.team) - divWinPct(a.team);
          if (Math.abs(dwDiff) > 1e-6) return dwDiff;
          const cwDiff = confWinPct(b.team) - confWinPct(a.team);
          if (Math.abs(cwDiff) > 1e-6) return cwDiff;
          return b.d.netRtg - a.d.netRtg;
        });
      if (rows.length > 0) {
        const leadW = rows[0].d.w;
        const leadL = rows[0].d.l;
        rows.forEach((r, i) => {
          r.divRank = i + 1;
          r.isDivLeader = i === 0;
          r.gb = ((leadW - r.d.w) + (r.d.l - leadL)) / 2;
        });
      }
      out.push({ conf: c, div, rows, leader: rows[0] || null });
    }
  }
  return out;
}

export function getDivisionWinners(league) {
  const divs = getDivisionStandings(league);
  const winners = { East: {}, West: {}, ids: new Set() };
  for (const g of divs) {
    if (g.leader) {
      winners[g.conf][g.div] = g.leader.team.id;
      winners.ids.add(g.leader.team.id);
    }
  }
  return winners;
}

export function getStandings(league, conf = null) {
  const divWinners = getDivisionWinners(league);
  const divRankMap = new Map();
  getDivisionStandings(league, conf).forEach(g => {
    g.rows.forEach(r => divRankMap.set(r.team.id, r.divRank));
  });

  const list = league.teams
    .filter(t => !conf || t.conf === conf)
    .map(t => ({
      team: t,
      d: calcTeamDerived(t),
      isDivWinner: divWinners.ids.has(t.id),
      divRank: divRankMap.get(t.id) || 1,
    }))
    .sort((a, b) => {
      if (b.d.winPct !== a.d.winPct) return b.d.winPct - a.d.winPct;
      if (b.d.w !== a.d.w) return b.d.w - a.d.w;
      // NBA Tiebreaker: Division winner beats non-division winner on identical record
      if (a.isDivWinner !== b.isDivWinner) return a.isDivWinner ? -1 : 1;
      const cwDiff = confWinPct(b.team) - confWinPct(a.team);
      if (Math.abs(cwDiff) > 1e-6) return cwDiff;
      return b.d.netRtg - a.d.netRtg;
    });

  if (list.length > 0) {
    const leadW = list[0].d.w;
    const leadL = list[0].d.l;
    list.forEach((row, i) => {
      row.seed = i + 1;
      row.gb = ((leadW - row.d.w) + (row.d.l - leadL)) / 2;
      if (conf) {
        if (row.seed === 1 && row.isDivWinner) row.clinchTag = 'z';
        else if (row.isDivWinner) row.clinchTag = 'y';
        else if (row.seed <= 6) row.clinchTag = 'x';
        else if (row.seed <= 10) row.clinchTag = 'pi';
        else row.clinchTag = null;
      }
    });
  }
  return list;
}

export function getMaxRegularDay(league) {
  let m = 170;
  for (const g of league.schedule) if (g.type === 'regular' && g.day > m) m = g.day;
  return m;
}

export function getUserTeamIds(league) {
  if (!league) return [];
  if (Array.isArray(league.userTeamIds) && league.userTeamIds.length > 0) {
    return league.userTeamIds;
  }
  return league.userTeamId ? [league.userTeamId] : [];
}

export function isUserControlledTeam(league, teamId) {
  return getUserTeamIds(league).includes(teamId);
}

export function switchActiveUserTeam(league, teamId) {
  if (!league || !teamId) return false;
  const ids = getUserTeamIds(league);
  if (!ids.includes(teamId)) return false;
  league.userTeamIds = ids;
  league.userTeamId = teamId;
  return true;
}

export function toggleControlledTeam(league, teamId) {
  if (!league || !teamId) return { ok: false, msg: 'Invalid team.' };
  const ids = [...getUserTeamIds(league)];
  if (ids.includes(teamId)) {
    if (ids.length <= 1) return { ok: false, msg: 'You must control at least 1 franchise.' };
    const next = ids.filter(id => id !== teamId);
    league.userTeamIds = next;
    if (league.userTeamId === teamId) league.userTeamId = next[0];
    return { ok: true, controlled: false, msg: `Handed ${teamId} back to AI GM.` };
  }
  ids.push(teamId);
  league.userTeamIds = ids;
  league.userTeamId = teamId;
  return { ok: true, controlled: true, msg: `Now controlling ${teamId} (${ids.length} franchises active)!` };
}

export function getNextUserGame(league, teamId = null) {
  const uid = teamId || league.userTeamId;
  return league.schedule
    .filter(g => g.type === 'regular' && !g.played && (g.homeId === uid || g.awayId === uid))
    .sort(compareGamesChrono)[0] || null;
}

export function getEarliestUnplayedUserGame(league) {
  const userIds = getUserTeamIds(league);
  if (!userIds.length) return null;
  return league.schedule
    .filter(g => g.type === 'regular' && !g.played && (userIds.includes(g.homeId) || userIds.includes(g.awayId)))
    .sort(compareGamesChrono)[0] || null;
}

export function getEarlierUnplayedGames(league, targetGame) {
  if (!league || !targetGame || targetGame.type !== 'regular') {
    return { earlierAll: [], earlierUserGames: [], earlierActiveTeamGames: [], earlierOtherUserGames: [] };
  }
  const targetDay = targetGame.day || 1;
  const targetTip = getGameTipMinutes(targetGame);
  const userIds = getUserTeamIds(league);
  const activeId = league.userTeamId;

  const earlierAll = league.schedule
    .filter(g => {
      if (g.type !== 'regular' || g.played || g.id === targetGame.id) return false;
      if (g.day < targetDay) return true;
      if (g.day === targetDay && getGameTipMinutes(g) < targetTip) return true;
      return false;
    })
    .sort(compareGamesChrono);

  const earlierUserGames = earlierAll.filter(g => userIds.includes(g.homeId) || userIds.includes(g.awayId));
  const earlierActiveTeamGames = earlierUserGames.filter(g => g.homeId === activeId || g.awayId === activeId);
  const earlierOtherUserGames = earlierUserGames.filter(g => g.homeId !== activeId && g.awayId !== activeId);

  return { earlierAll, earlierUserGames, earlierActiveTeamGames, earlierOtherUserGames };
}

function getTeamById(league, id) {
  return league.teams.find(t => t.id === id);
}

function runDayBoundaryEvents(league, day) {
  // Locker-room chemistry updates & organic hidden-trait discovery events
  runDailyPersonalityPulse(league, day);

  // Dynamic deadline AI trades & buyer/seller window refresh around Trade Deadline
  if (day === 80 || day === TRADE_DEADLINE_DAY - 10) {
    updateTeamStatuses(league);
  }
  if (day === TRADE_DEADLINE_DAY) {
    if (!league.news.some(n => n.day === day && n.cat === 'Deadline')) {
      league.news.unshift({ id: nextId('nw'), day, cat: 'Deadline', text: `Trade Deadline has passed! Rosters are locked for the playoff push.` });
    }
  } else if (day > 55 && day < TRADE_DEADLINE_DAY && day % 14 === 0) {
    runMinorAITrade(league);
  }

  // Check if regular season finished
  const remaining = league.schedule.some(g => g.type === 'regular' && !g.played);
  if (!remaining && league.phase === 'regular') {
    startPlayIn(league);
  }
}

// Simulates all unplayed regular-season games scheduled on league.currentDay (in chronological tip-off order)
export function simCurrentDay(league) {
  if (league.phase !== 'regular') return { gamesPlayed: 0 };
  ensureLeagueReferees(league);
  ensureLeagueRivalries(league);
  const day = league.currentDay;
  // Also catch any unplayed stragglers from earlier days in chronological order
  const todays = league.schedule
    .filter(g => g.type === 'regular' && !g.played && g.day <= day)
    .sort(compareGamesChrono);
  const usedRefIds = new Set();
  for (const g of todays) {
    const homeTeam = getTeamById(league, g.homeId);
    const awayTeam = getTeamById(league, g.awayId);
    if (!homeTeam || !awayTeam) continue;
    const sess = simulateGameInstant({
      game: g, homeTeam, awayTeam, allPlayers: league.players,
      referees: league.referees, league, excludeRefIds: usedRefIds,
    });
    if (sess.crew?.ids) sess.crew.ids.forEach(id => usedRefIds.add(id));
    commitGameResult(league, g, sess);
  }
  league.currentDay += 1;
  runDayBoundaryEvents(league, day);
  return { gamesPlayed: todays.length };
}

// Strictly simulates every regular-season game scheduled earlier than targetGame (by day, then tip-off time)
export function simUntilGame(league, targetGame) {
  if (!league || !targetGame || league.phase !== 'regular' || targetGame.type !== 'regular') {
    return { gamesSimulated: 0 };
  }
  ensureLeagueReferees(league);
  ensureLeagueRivalries(league);
  let gamesSimulated = 0;
  const targetDay = targetGame.day || 1;
  const targetTip = getGameTipMinutes(targetGame);

  // 1. Advance full days prior to targetDay via simCurrentDay so deadline & AI trades trigger on schedule
  let safety = 0;
  while (league.phase === 'regular' && league.currentDay < targetDay && safety < 220) {
    const r = simCurrentDay(league);
    gamesSimulated += r.gamesPlayed;
    safety++;
  }

  if (league.phase !== 'regular') return { gamesSimulated };

  // 2. Catch any straggler games from days < targetDay + same-day games with strictly earlier tip-off
  const earlierGames = league.schedule
    .filter(g => {
      if (g.type !== 'regular' || g.played || g.id === targetGame.id) return false;
      if (g.day < targetDay) return true;
      if (g.day === targetDay && getGameTipMinutes(g) < targetTip) return true;
      return false;
    })
    .sort(compareGamesChrono);

  const usedRefIds = new Set();
  for (const g of earlierGames) {
    const homeTeam = getTeamById(league, g.homeId);
    const awayTeam = getTeamById(league, g.awayId);
    if (!homeTeam || !awayTeam) continue;
    const sess = simulateGameInstant({
      game: g, homeTeam, awayTeam, allPlayers: league.players,
      referees: league.referees, league, excludeRefIds: usedRefIds,
    });
    if (sess.crew?.ids) sess.crew.ids.forEach(id => usedRefIds.add(id));
    commitGameResult(league, g, sess);
    gamesSimulated++;
  }

  league.currentDay = targetDay;
  return { gamesSimulated };
}

// Called after a user live/quick-sim regular game completes: keeps currentDay open if another controlled team still plays today; otherwise sims remaining AI games on that day and advances
export function finishDayAfterGame(league, playedGame) {
  if (!league || !playedGame || league.phase !== 'regular' || playedGame.type !== 'regular') {
    return { dayCompleted: false, remainingUserToday: [] };
  }
  ensureLeagueReferees(league);
  ensureLeagueRivalries(league);
  const day = playedGame.day;
  const userIds = getUserTeamIds(league);
  const remainingUserToday = league.schedule
    .filter(g => g.type === 'regular' && !g.played && g.day === day && (userIds.includes(g.homeId) || userIds.includes(g.awayId)))
    .sort(compareGamesChrono);

  if (remainingUserToday.length > 0) {
    league.currentDay = day;
    return { dayCompleted: false, remainingUserToday };
  }

  // No controlled team has any remaining games today -> sim remaining AI games on this day in chronological order
  const usedRefIds = new Set((playedGame.officiating?.members || []).map(m => m.id));
  const remainingAiToday = league.schedule
    .filter(g => g.type === 'regular' && !g.played && g.day <= day)
    .sort(compareGamesChrono);
  for (const og of remainingAiToday) {
    const ht = getTeamById(league, og.homeId);
    const at = getTeamById(league, og.awayId);
    if (!ht || !at) continue;
    const sess = simulateGameInstant({
      game: og, homeTeam: ht, awayTeam: at, allPlayers: league.players,
      referees: league.referees, league, excludeRefIds: usedRefIds,
    });
    if (sess.crew?.ids) sess.crew.ids.forEach(id => usedRefIds.add(id));
    commitGameResult(league, og, sess);
  }

  if (day >= league.currentDay) {
    league.currentDay = day + 1;
  }
  runDayBoundaryEvents(league, day);
  return { dayCompleted: true, remainingUserToday: [] };
}

export function simDays(league, n = 7, stopAtUserGame = false) {
  let total = 0;
  const userIds = getUserTeamIds(league);
  for (let i = 0; i < n; i++) {
    if (league.phase !== 'regular') break;
    if (stopAtUserGame && i > 0) {
      const hasUserToday = league.schedule.some(g => g.type === 'regular' && !g.played && g.day === league.currentDay && (userIds.includes(g.homeId) || userIds.includes(g.awayId)));
      if (hasUserToday) break;
    }
    const r = simCurrentDay(league);
    total += r.gamesPlayed;
  }
  return total;
}

export function simToEndOfRegular(league) {
  let safety = 0;
  while (league.phase === 'regular' && safety < 220) {
    simCurrentDay(league);
    safety++;
  }
}

export function updateTeamStatuses(league) {
  for (const t of league.teams) {
    const d = calcTeamDerived(t);
    if (d.gp < 15) continue;
    if (d.winPct >= 0.62) t.status = 'Contender';
    else if (d.winPct >= 0.51) t.status = 'Buyer';
    else if (d.winPct >= 0.41) t.status = 'Balanced';
    else t.status = 'Rebuilder';
  }
}

// ===== PLAY-IN & PLAYOFFS =====

export function startPlayIn(league) {
  league.phase = 'playin';
  const east = getStandings(league, 'East');
  const west = getStandings(league, 'West');
  const divWinners = getDivisionWinners(league);

  // Officially crown all 6 Division Winners (3 East, 3 West)
  league.divisionWinners = {
    East: { ...divWinners.East },
    West: { ...divWinners.West },
  };
  for (const tid of divWinners.ids) {
    const tm = getTeamById(league, tid);
    if (tm) tm.divTitles = (tm.divTitles || 0) + 1;
  }

  const eastDivSummary = CONFERENCE_DIVISIONS.East.map(d => `${d}: ${divWinners.East[d]}`).join(' · ');
  const westDivSummary = CONFERENCE_DIVISIONS.West.map(d => `${d}: ${divWinners.West[d]}`).join(' · ');
  league.news.unshift({
    id: nextId('nw'),
    day: league.currentDay,
    cat: 'Divisions',
    text: `Division Champions crowned! East (${eastDivSummary}) | West (${westDivSummary}).`,
  });

  const makeConf = (st) => ({
    seeds: st.map(r => r.team.id),
    game78: { homeId: st[6].team.id, awayId: st[7].team.id, winnerId: null, loserId: null, played: false, score: null, gameId: null },
    game910: { homeId: st[8].team.id, awayId: st[9].team.id, winnerId: null, loserId: null, played: false, score: null, gameId: null },
    game8: { homeId: null, awayId: null, winnerId: null, loserId: null, played: false, score: null, gameId: null },
    seed7: null,
    seed8: null,
  });
  league.playIn = { East: makeConf(east), West: makeConf(west) };
  league.news.unshift({
    id: nextId('nw'),
    day: league.currentDay,
    cat: 'Postseason',
    text: `Regular season complete! Play-In Tournament tips off. #1 East: ${east[0].team.name} (${east[0].d.w}-${east[0].d.l}), #1 West: ${west[0].team.name} (${west[0].d.w}-${west[0].d.l}).`,
  });
}

function pickPostseasonTipMin(homeTeam) {
  if (!homeTeam || homeTeam.conf === 'East') return Math.random() < 0.6 ? 960 : 1020; // 4pm or 5pm PST
  return Math.random() < 0.35 ? 1020 : 1140; // 5pm or 7pm PST
}

function playSinglePostseasonGame(league, homeId, awayId, label, type = 'playin') {
  const homeTeam = getTeamById(league, homeId);
  const awayTeam = getTeamById(league, awayId);
  const tipMin = pickPostseasonTipMin(homeTeam);
  const g = {
    id: nextId('pg'),
    seasonYear: league.seasonYear,
    day: league.currentDay,
    tipMin,
    tipTime: TIP_TIME_LABELS[tipMin],
    holiday: null,
    type,
    label,
    homeId,
    awayId,
    played: false,
    homeScore: 0,
    awayScore: 0,
    ot: 0,
  };
  ensureLeagueReferees(league);
  ensureLeagueRivalries(league);
  const sess = simulateGameInstant({ game: g, homeTeam, awayTeam, allPlayers: league.players, referees: league.referees, league });
  commitGameResult(league, g, sess);
  league.schedule.push(g);
  return g;
}

export function applyPlayInGameOutcome(league, conf, slotKey, game) {
  if (!league.playIn?.[conf]) return false;
  const pi = league.playIn[conf];
  const slot = pi[slotKey];
  if (!slot || slot.played) return false;

  slot.played = true;
  slot.score = `${game.awayScore}-${game.homeScore}`;
  slot.gameId = game.id;
  slot.winnerId = game.homeScore > game.awayScore ? game.homeId : game.awayId;
  slot.loserId = game.homeScore > game.awayScore ? game.awayId : game.homeId;

  if (slotKey === 'game78') {
    pi.seed7 = slot.winnerId;
  } else if (slotKey === 'game8') {
    pi.seed8 = slot.winnerId;
    recordPlayoffElimination(league, { winnerId: slot.winnerId, loserId: slot.loserId, round: 0, gamesPlayed: 1, isPlayIn: true, conf });
  } else if (slotKey === 'game910') {
    recordPlayoffElimination(league, { winnerId: slot.winnerId, loserId: slot.loserId, round: 0, gamesPlayed: 1, isPlayIn: true, conf });
  }

  // Unlock the #8 Seed elimination game as soon as both 7v8 and 9v10 are decided
  if (pi.game78.played && pi.game910.played && !pi.game8.played && !pi.game8.homeId) {
    pi.game8.homeId = pi.game78.loserId;
    pi.game8.awayId = pi.game910.winnerId;
  }

  // Auto-advance to Round 1 of Playoffs once both conferences crown #7 and #8 seeds
  const allDone = ['East', 'West'].every(c => league.playIn[c]?.seed7 && league.playIn[c]?.seed8);
  if (allDone && league.phase === 'playin') {
    startPlayoffs(league);
  }
  return true;
}

export function createPlayInLiveGame(league, conf, slotKey) {
  const slot = league.playIn?.[conf]?.[slotKey];
  if (!slot || slot.played || !slot.homeId || !slot.awayId) return null;
  const labelMap = { game78: `${conf} Play-In 7v8`, game910: `${conf} Play-In 9v10`, game8: `${conf} Play-In #8 Seed` };
  const tipMin = pickPostseasonTipMin(getTeamById(league, slot.homeId));
  return {
    id: nextId('pg'),
    seasonYear: league.seasonYear,
    day: league.currentDay,
    tipMin,
    tipTime: TIP_TIME_LABELS[tipMin],
    holiday: null,
    type: 'playin',
    label: labelMap[slotKey] || `${conf} Play-In`,
    homeId: slot.homeId,
    awayId: slot.awayId,
    played: false,
    homeScore: 0,
    awayScore: 0,
    ot: 0,
    _playIn: { conf, slotKey },
  };
}

export function simPlayInGame(league, conf, slotKey) {
  if (league.phase !== 'playin' || !league.playIn?.[conf]) return null;
  const slot = league.playIn[conf][slotKey];
  if (!slot || slot.played || !slot.homeId || !slot.awayId) return null;
  const labelMap = { game78: `${conf} Play-In 7v8`, game910: `${conf} Play-In 9v10`, game8: `${conf} Play-In #8 Seed` };
  const g = playSinglePostseasonGame(league, slot.homeId, slot.awayId, labelMap[slotKey] || `${conf} Play-In`, 'playin');
  applyPlayInGameOutcome(league, conf, slotKey, g);
  return g;
}

export function simPlayInRound(league) {
  if (league.phase !== 'playin' || !league.playIn) return;
  for (const conf of ['East', 'West']) {
    if (league.phase !== 'playin') break;
    if (!league.playIn[conf].game78.played) simPlayInGame(league, conf, 'game78');
    if (league.phase !== 'playin') break;
    if (!league.playIn[conf].game910.played) simPlayInGame(league, conf, 'game910');
    if (league.phase !== 'playin') break;
    if (!league.playIn[conf].game8.played) simPlayInGame(league, conf, 'game8');
  }
  if (league.phase === 'playin') startPlayoffs(league);
}

function makeSeries(id, round, conf, highId, lowId, highSeed, lowSeed) {
  return {
    id, round, conf, highId, lowId, highSeed, lowSeed,
    highWins: 0, lowWins: 0, winnerId: null, games: [],
  };
}

function makeOrderedSeries(league, id, round, conf, idA, seedA, idB, seedB) {
  // Higher (smaller number) seed gets home-court advantage; in Finals, better regular-season record gets home court
  let aIsHigh = seedA <= seedB;
  if (conf === 'Finals' || seedA === seedB) {
    const tA = getTeamById(league, idA);
    const tB = getTeamById(league, idB);
    const wA = tA?.record?.wins || 0;
    const wB = tB?.record?.wins || 0;
    aIsHigh = wA >= wB;
  }
  return aIsHigh
    ? makeSeries(id, round, conf, idA, idB, seedA, seedB)
    : makeSeries(id, round, conf, idB, idA, seedB, seedA);
}

export function startPlayoffs(league) {
  league.phase = 'playoffs';
  const buildR1 = (conf) => {
    const pi = league.playIn[conf];
    const s = pi.seeds;
    return [
      makeSeries(`${conf}_R1_1`, 1, conf, s[0], pi.seed8, 1, 8),
      makeSeries(`${conf}_R1_2`, 1, conf, s[3], s[4], 4, 5),
      makeSeries(`${conf}_R1_3`, 1, conf, s[2], s[5], 3, 6),
      makeSeries(`${conf}_R1_4`, 1, conf, s[1], pi.seed7, 2, 7),
    ];
  };
  league.playoffs = {
    round: 1,
    rounds: {
      1: [...buildR1('East'), ...buildR1('West')],
      2: [],
      3: [],
      4: [],
    },
    championId: null,
    runnerUpId: null,
    finalsMvpId: null,
  };
}

function findPlayoffSeries(league, seriesId) {
  const po = league.playoffs;
  if (!po) return null;
  for (const r of [1, 2, 3, 4]) {
    const f = po.rounds[r].find(s => s.id === seriesId);
    if (f) return f;
  }
  return null;
}

export function createPlayoffLiveGame(league, seriesId) {
  const target = findPlayoffSeries(league, seriesId);
  if (!target || target.winnerId) return null;
  const gameNum = target.games.length + 1;
  const highIsHome = [1, 2, 5, 7].includes(gameNum);
  const homeId = highIsHome ? target.highId : target.lowId;
  const awayId = highIsHome ? target.lowId : target.highId;
  const tipMin = pickPostseasonTipMin(getTeamById(league, homeId));
  return {
    id: nextId('pg'),
    seasonYear: league.seasonYear,
    day: league.currentDay,
    tipMin,
    tipTime: TIP_TIME_LABELS[tipMin],
    holiday: null,
    type: 'playoff',
    label: `${target.conf} ${target.round === 4 ? 'Finals' : `R${target.round}`} G${gameNum}`,
    homeId,
    awayId,
    played: false,
    homeScore: 0,
    awayScore: 0,
    ot: 0,
    _playoffSeriesId: seriesId,
  };
}

export function applyPlayoffGameOutcome(league, seriesId, game) {
  const target = findPlayoffSeries(league, seriesId);
  if (!target || target.winnerId) return false;
  target.games.push({ gameId: game.id, homeId: game.homeId, awayId: game.awayId, homeScore: game.homeScore, awayScore: game.awayScore });
  const winner = game.homeScore > game.awayScore ? game.homeId : game.awayId;
  if (winner === target.highId) target.highWins += 1;
  else target.lowWins += 1;
  if (target.highWins === 4) target.winnerId = target.highId;
  if (target.lowWins === 4) target.winnerId = target.lowId;
  if (target.winnerId) {
    const loserId = target.winnerId === target.highId ? target.lowId : target.highId;
    recordPlayoffElimination(league, {
      winnerId: target.winnerId,
      loserId,
      round: target.round,
      gamesPlayed: target.games.length,
      isPlayIn: false,
      conf: target.conf,
    });
  }

  advancePlayoffRoundIfReady(league);
  return true;
}

export function simPlayoffGameInSeries(league, seriesId) {
  const target = findPlayoffSeries(league, seriesId);
  if (!target || target.winnerId) return null;

  const gameNum = target.games.length + 1;
  const highIsHome = [1, 2, 5, 7].includes(gameNum);
  const homeId = highIsHome ? target.highId : target.lowId;
  const awayId = highIsHome ? target.lowId : target.highId;
  const g = playSinglePostseasonGame(league, homeId, awayId, `${target.conf} ${target.round === 4 ? 'Finals' : `R${target.round}`} G${gameNum}`, 'playoff');
  applyPlayoffGameOutcome(league, seriesId, g);
  return g;
}

export function simPlayoffRound(league) {
  const po = league.playoffs;
  if (!po || league.phase !== 'playoffs') return;
  const r = po.round;
  for (const s of po.rounds[r]) {
    while (!s.winnerId) {
      simPlayoffGameInSeries(league, s.id);
    }
  }
}

export function simEntirePlayoffs(league) {
  let safety = 0;
  while (league.phase === 'playoffs' && safety < 6) {
    simPlayoffRound(league);
    safety++;
  }
}

function seriesWinnerSeed(s) {
  return s.winnerId === s.highId ? s.highSeed : s.lowSeed;
}

function advancePlayoffRoundIfReady(league) {
  const po = league.playoffs;
  const r = po.round;
  const cur = po.rounds[r];
  if (!cur.length || !cur.every(s => s.winnerId)) return;

  if (r === 1) {
    const east = cur.filter(s => s.conf === 'East');
    const west = cur.filter(s => s.conf === 'West');
    po.rounds[2] = [
      makeOrderedSeries(league, 'East_R2_1', 2, 'East', east[0].winnerId, seriesWinnerSeed(east[0]), east[1].winnerId, seriesWinnerSeed(east[1])),
      makeOrderedSeries(league, 'East_R2_2', 2, 'East', east[2].winnerId, seriesWinnerSeed(east[2]), east[3].winnerId, seriesWinnerSeed(east[3])),
      makeOrderedSeries(league, 'West_R2_1', 2, 'West', west[0].winnerId, seriesWinnerSeed(west[0]), west[1].winnerId, seriesWinnerSeed(west[1])),
      makeOrderedSeries(league, 'West_R2_2', 2, 'West', west[2].winnerId, seriesWinnerSeed(west[2]), west[3].winnerId, seriesWinnerSeed(west[3])),
    ];
    po.round = 2;
  } else if (r === 2) {
    const east = cur.filter(s => s.conf === 'East');
    const west = cur.filter(s => s.conf === 'West');
    po.rounds[3] = [
      makeOrderedSeries(league, 'East_R3', 3, 'East', east[0].winnerId, seriesWinnerSeed(east[0]), east[1].winnerId, seriesWinnerSeed(east[1])),
      makeOrderedSeries(league, 'West_R3', 3, 'West', west[0].winnerId, seriesWinnerSeed(west[0]), west[1].winnerId, seriesWinnerSeed(west[1])),
    ];
    po.round = 3;
  } else if (r === 3) {
    po.rounds[4] = [
      makeOrderedSeries(league, 'Finals', 4, 'Finals', cur[0].winnerId, seriesWinnerSeed(cur[0]), cur[1].winnerId, seriesWinnerSeed(cur[1])),
    ];
    po.round = 4;
  } else if (r === 4) {
    const fin = cur[0];
    const champId = fin.winnerId;
    const runnerId = fin.highId === champId ? fin.lowId : fin.highId;
    po.championId = champId;
    po.runnerUpId = runnerId;
    const champTeam = getTeamById(league, champId);
    champTeam.championships = (champTeam.championships || 0) + 1;

    // Finals MVP: highest playoff PPG+impact on champion
    const champs = league.players.filter(p => p.teamId === champId && p.playoffStats?.gp > 0);
    champs.sort((a, b) => {
      const sa = a.playoffStats, sb = b.playoffStats;
      return (sb.pts + sb.reb * 0.7 + sb.ast * 1.1) / sb.gp - (sa.pts + sa.reb * 0.7 + sa.ast * 1.1) / sa.gp;
    });
    po.finalsMvpId = champs[0]?.id || null;

    league.news.unshift({
      id: nextId('nw'),
      day: league.currentDay,
      cat: 'Champion',
      text: `${champTeam.city} ${champTeam.name} win the ${league.seasonYear} Championship! Finals MVP: ${champs[0]?.name || '—'}.`,
    });

    finalizeAwardsAndArchive(league);
    league.phase = 'awards';
  }
}

// ===== TRADE ENGINE =====

export function evaluateTrade(league, teamAId, teamBId, outAPlayerIds = [], outBPlayerIds = [], outAPickIds = [], outBPickIds = []) {
  const teamA = getTeamById(league, teamAId);
  const teamB = getTeamById(league, teamBId);
  if (!teamA || !teamB || teamAId === teamBId) {
    return { valid: false, accepted: false, reason: 'Select two distinct teams.' };
  }
  if (league.phase === 'regular' && league.currentDay > TRADE_DEADLINE_DAY) {
    return { valid: false, accepted: false, reason: 'Trade deadline has passed for this season.' };
  }

  const outA = league.players.filter(p => outAPlayerIds.includes(p.id) && p.teamId === teamAId);
  const outB = league.players.filter(p => outBPlayerIds.includes(p.id) && p.teamId === teamBId);
  const picksA = league.draftPicks.filter(pk => outAPickIds.includes(pk.id) && pk.ownerTeamId === teamAId);
  const picksB = league.draftPicks.filter(pk => outBPickIds.includes(pk.id) && pk.ownerTeamId === teamBId);

  if (outA.length + picksA.length === 0 || outB.length + picksB.length === 0) {
    return { valid: false, accepted: false, reason: 'Add assets from both teams to propose a trade.' };
  }

  const salOutA = outA.reduce((s, p) => s + (p.contract?.salary || 0), 0);
  const salOutB = outB.reduce((s, p) => s + (p.contract?.salary || 0), 0);
  const payA = getTeamPayroll(league.players, teamAId);
  const payB = getTeamPayroll(league.players, teamBId);
  const newPayA = payA - salOutA + salOutB;
  const newPayB = payB - salOutB + salOutA;

  // Roster limits (allow flex during offseason)
  const countA = league.players.filter(p => p.teamId === teamAId).length - outA.length + outB.length;
  const countB = league.players.filter(p => p.teamId === teamBId).length - outB.length + outA.length;
  const capErrors = [];
  if (countA > CAP.ROSTER_MAX || countB > CAP.ROSTER_MAX) capErrors.push(`Rosters cannot exceed ${CAP.ROSTER_MAX} players.`);
  if (league.phase === 'regular' && (countA < 10 || countB < 10)) capErrors.push('Rosters must retain at least 10 players.');

  // NBA-inspired salary matching (125% + $2.5M when over soft cap)
  if (newPayA > CAP.SALARY_CAP && salOutB > salOutA * 1.25 + 3.0) {
    capErrors.push(`${teamA.abbr} must send out more salary (max incoming $${(salOutA * 1.25 + 3).toFixed(1)}M).`);
  }
  if (newPayB > CAP.SALARY_CAP && salOutA > salOutB * 1.25 + 3.0) {
    capErrors.push(`${teamB.abbr} must send out more salary (max incoming $${(salOutB * 1.25 + 3).toFixed(1)}M).`);
  }

  // Value calculation from teamB's perspective (AI side)
  const valInForB = outA.reduce((s, p) => s + calcPlayerTradeValue(p, teamB.status), 0) +
                    picksA.reduce((s, pk) => s + calcPickTradeValue(pk, league.teams, league.seasonYear), 0);
  const valOutForB = outB.reduce((s, p) => s + calcPlayerTradeValue(p, teamB.status), 0) +
                     picksB.reduce((s, pk) => s + calcPickTradeValue(pk, league.teams, league.seasonYear), 0);

  const bothUserControlled = isUserControlledTeam(league, teamAId) && isUserControlledTeam(league, teamBId);
  const ratio = valOutForB > 0 ? valInForB / valOutForB : 1.5;
  const accepted = capErrors.length === 0 && (bothUserControlled || ratio >= 0.96);

  let reason = capErrors[0] || '';
  if (!reason) {
    if (bothUserControlled) reason = `Both ${teamA.abbr} and ${teamB.abbr} are user-controlled — trade approved!`;
    else if (ratio >= 1.15) reason = `${teamB.name} love this package and would accept immediately.`;
    else if (ratio >= 0.96) reason = `Fair value for ${teamB.name} (${teamB.status}). They agree to the deal!`;
    else if (ratio >= 0.80) reason = `Close! ${teamB.name} want slightly more value (add a pick or upgrade talent).`;
    else reason = `${teamB.name} decline — incoming value falls short of what they're giving up.`;
  }

  return {
    valid: capErrors.length === 0,
    accepted,
    reason,
    salOutA, salOutB,
    newPayA, newPayB,
    valInForB, valOutForB,
    ratio,
    outA, outB, picksA, picksB,
  };
}

export function executeTrade(league, evalRes, teamAId, teamBId) {
  if (!evalRes.valid) return false;
  evalRes.outA.forEach(p => {
    recordPlayerTeamMove(p, teamAId, teamBId, league.seasonYear);
    p.teamId = teamBId; p.contract.birdYears = 0; p.tradeDemand = false; p.morale = clamp((p.morale ?? 75) + 6, 40, 95);
  });
  evalRes.outB.forEach(p => {
    recordPlayerTeamMove(p, teamBId, teamAId, league.seasonYear);
    p.teamId = teamAId; p.contract.birdYears = 0; p.tradeDemand = false; p.morale = clamp((p.morale ?? 75) + 6, 40, 95);
  });
  recordTradeRivalryImpact(league, teamAId, teamBId, evalRes.outA, evalRes.outB);
  evalRes.picksA.forEach(pk => { pk.ownerTeamId = teamBId; });
  evalRes.picksB.forEach(pk => { pk.ownerTeamId = teamAId; });

  const rosterA = league.players.filter(p => p.teamId === teamAId);
  const rosterB = league.players.filter(p => p.teamId === teamBId);
  autoAssignRotation(rosterA);
  autoAssignRotation(rosterB);

  const tA = getTeamById(league, teamAId);
  const tB = getTeamById(league, teamBId);
  if (tA) {
    tA.chemistry = computeTeamCulture(tA, rosterA).chemistry;
    if (evalRes.outB.length > 0) tA.schemeFamiliarity = Math.max(48, (tA.schemeFamiliarity ?? 68) - evalRes.outB.length * 3);
  }
  if (tB) {
    tB.chemistry = computeTeamCulture(tB, rosterB).chemistry;
    if (evalRes.outA.length > 0) tB.schemeFamiliarity = Math.max(48, (tB.schemeFamiliarity ?? 68) - evalRes.outA.length * 3);
  }
  const descA = [...evalRes.outA.map(p => p.name), ...evalRes.picksA.map(pk => `${pk.year} R${pk.round} (${pk.originalTeamId})`)].join(', ');
  const descB = [...evalRes.outB.map(p => p.name), ...evalRes.picksB.map(pk => `${pk.year} R${pk.round} (${pk.originalTeamId})`)].join(', ');

  league.tradeLog.unshift({
    id: nextId('tr'),
    day: league.currentDay,
    year: league.seasonYear,
    teamAId, teamBId,
    descA, descB,
  });
  league.news.unshift({
    id: nextId('nw'),
    day: league.currentDay,
    cat: 'Trade',
    text: `BLOCKBUSTER: ${tA.abbr} sends ${descA} to ${tB.abbr} for ${descB}.`,
  });
  return true;
}

export function findTradeOffers(league, userPlayerId) {
  const userP = league.players.find(p => p.id === userPlayerId);
  if (!userP || userP.teamId !== league.userTeamId) return [];
  const offers = [];
  const mySal = userP.contract?.salary || 0;
  const userIds = getUserTeamIds(league);

  for (const t of league.teams) {
    if (userIds.includes(t.id)) continue;
    const tVal = calcPlayerTradeValue(userP, t.status);
    const roster = league.players.filter(p => p.teamId === t.id).sort((a, b) => b.ovr - a.ovr);
    // Find a similar-salary player or combo
    const match = roster.find(c => {
      const s = c.contract?.salary || 0;
      const val = calcPlayerTradeValue(c, t.status);
      return Math.abs(s - mySal) <= Math.max(8, mySal * 0.4) && val >= tVal * 0.72 && val <= tVal * 1.1;
    });
    const tPick = league.draftPicks.find(pk => pk.ownerTeamId === t.id && pk.round === 1 && pk.year <= league.seasonYear + 2);
    if (match) {
      const outB = [match.id];
      const pksB = (calcPlayerTradeValue(match, t.status) < tVal * 0.9 && tPick) ? [tPick.id] : [];
      const ev = evaluateTrade(league, league.userTeamId, t.id, [userPlayerId], outB, [], pksB);
      if (ev.valid && ev.ratio >= 0.92) {
        offers.push({
          teamId: t.id,
          team: t,
          playersIn: [match],
          picksIn: pksB.map(id => league.draftPicks.find(pk => pk.id === id)),
          eval: ev,
        });
      }
    }
  }
  return offers.sort((a, b) => b.eval.valOutForB - a.eval.valOutForB).slice(0, 6);
}

function runMinorAITrade(league) {
  const userIds = getUserTeamIds(league);
  const buyers = league.teams.filter(t => !userIds.includes(t.id) && (t.status === 'Contender' || t.status === 'Buyer'));
  const sellers = league.teams.filter(t => !userIds.includes(t.id) && t.status === 'Rebuilder');
  if (!buyers.length || !sellers.length) return;
  const b = pick(buyers);
  const s = pick(sellers);
  const vet = league.players.filter(p => p.teamId === s.id && p.age >= 28 && p.ovr >= 74 && p.ovr <= 84)[0];
  const filler = league.players.filter(p => p.teamId === b.id && p.age <= 26 && p.ovr >= 68 && p.ovr <= 79 && Math.abs((p.contract?.salary || 0) - (vet?.contract?.salary || 0)) < 10)[0];
  const pk = league.draftPicks.find(p => p.ownerTeamId === b.id && p.round === 1 && p.year >= league.seasonYear);
  if (vet && filler && pk) {
    const ev = evaluateTrade(league, b.id, s.id, [filler.id], [vet.id], [pk.id], []);
    if (ev.valid) executeTrade(league, ev, b.id, s.id);
  }
}

// ===== OFFSEASON: AWARDS -> LOTTERY -> DRAFT -> FREE AGENCY -> PROGRESSION =====

export function finalizeAwardsAndArchive(league) {
  const ladders = calcAwardLadders(league);
  const awards = {
    mvpId: ladders.mvp[0]?.player.id || null,
    dpoyId: ladders.dpoy[0]?.player.id || null,
    royId: ladders.roy[0]?.player.id || null,
    smoyId: ladders.smoy[0]?.player.id || null,
    mipId: ladders.mip[0]?.player.id || null,
    allNbaIds: ladders.allNba.slice(0, 15).map(x => x.player.id),
    finalsMvpId: league.playoffs?.finalsMvpId || null,
    championId: league.playoffs?.championId || null,
  };
  league.awardsThisYear = awards;

  // Stamp awards on players & archive season stats into careerStats
  const stamp = (pid, label) => {
    const p = league.players.find(x => x.id === pid);
    if (p) p.awards.push(`${league.seasonYear} ${label}`);
  };
  if (awards.mvpId) stamp(awards.mvpId, 'MVP');
  if (awards.dpoyId) stamp(awards.dpoyId, 'DPOY');
  if (awards.royId) stamp(awards.royId, 'ROY');
  if (awards.smoyId) stamp(awards.smoyId, '6MOY');
  if (awards.mipId) stamp(awards.mipId, 'MIP');
  if (awards.finalsMvpId) stamp(awards.finalsMvpId, 'Finals MVP');
  awards.allNbaIds.slice(0, 5).forEach(id => stamp(id, 'All-NBA 1st'));

  const teamStatsMap = new Map(league.teams.map(t => [t.id, t.stats ? {
    gp: t.stats.gp || 0,
    fgm: t.stats.fgm || 0,
    fga: t.stats.fga || 0,
    fta: t.stats.fta || 0,
    oreb: t.stats.oreb || 0,
    dreb: t.stats.dreb || 0,
    tov: t.stats.tov || 0,
    oppFga: t.stats.oppFga || 0,
    oppTpa: t.stats.oppTpa || 0,
    oppOreb: t.stats.oppOreb || 0,
    oppDreb: t.stats.oppDreb || 0,
    poss: t.stats.poss || 0,
  } : null]));

  for (const p of league.players) {
    if (p.seasonStats && p.seasonStats.gp > 0) {
      const s = p.seasonStats;
      p.careerStats.push({
        year: league.seasonYear,
        age: p.age,
        pos: p.pos,
        teamId: p.teamId,
        gp: s.gp || 0,
        gs: s.gs || 0,
        min: s.min || 0,
        pts: s.pts || 0,
        oreb: s.oreb || 0,
        dreb: s.dreb || 0,
        reb: s.reb || 0,
        ast: s.ast || 0,
        stl: s.stl || 0,
        blk: s.blk || 0,
        tov: s.tov || 0,
        pf: s.pf || 0,
        fgm: s.fgm || 0,
        fga: s.fga || 0,
        tpm: s.tpm || 0,
        tpa: s.tpa || 0,
        ftm: s.ftm || 0,
        fta: s.fta || 0,
        plusMinus: s.plusMinus || 0,
        defFga: s.defFga || 0,
        defFgm: s.defFgm || 0,
        defRimFga: s.defRimFga || 0,
        defRimFgm: s.defRimFgm || 0,
        def3Fga: s.def3Fga || 0,
        def3Fgm: s.def3Fgm || 0,
        blowByAllowed: s.blowByAllowed || 0,
        poaMatchups: s.poaMatchups || 0,
        deflections: s.deflections || 0,
        contestedShots: s.contestedShots || 0,
        drives: s.drives || 0,
        blowBys: s.blowBys || 0,
        potentialAst: s.potentialAst || 0,
        looseBallsRecovered: s.looseBallsRecovered || 0,
        andOnes: s.andOnes || 0,
        dunks: s.dunks || 0,
        teamStats: teamStatsMap.get(p.teamId) || null,
      });
    }
  }

  // Record league history
  league.history.unshift({
    year: league.seasonYear,
    championId: league.playoffs?.championId,
    runnerUpId: league.playoffs?.runnerUpId,
    finalsMvpId: league.playoffs?.finalsMvpId,
    mvpId: awards.mvpId,
    dpoyId: awards.dpoyId,
    royId: awards.royId,
    smoyId: awards.smoyId,
    mipId: awards.mipId,
    divisionWinners: league.divisionWinners || null,
  });
}

export function advanceToLottery(league) {
  league.phase = 'lottery';
  league.lotteryResults = null;
}

export function runDraftLottery(league) {
  // Bottom 14 teams by record (worst -> best)
  const overall = [...league.teams]
    .sort((a, b) => {
      const wpA = a.record.wins / Math.max(1, a.record.wins + a.record.losses);
      const wpB = b.record.wins / Math.max(1, b.record.wins + b.record.losses);
      return wpA - wpB;
    });
  const lotteryPool = overall.slice(0, 14).map((t, i) => ({
    teamId: t.id,
    team: t,
    origRank: i + 1,
    odds: LOTTERY_ODDS[i] / 10,
  }));

  // Draw top 4 weighted
  const winners = [];
  const avail = [...lotteryPool];
  for (let slot = 0; slot < 4; slot++) {
    const sum = avail.reduce((s, x) => s + x.odds, 0);
    let r = Math.random() * sum;
    let idx = 0;
    for (let i = 0; i < avail.length; i++) {
      r -= avail[i].odds;
      if (r <= 0) { idx = i; break; }
    }
    winners.push(avail.splice(idx, 1)[0]);
  }
  const restLottery = avail; // sorted worst-to-best
  const final14 = [...winners, ...restLottery];
  const playoffTeams = overall.slice(14); // 15..30

  const orderR1 = [...final14.map(x => x.teamId), ...playoffTeams.map(t => t.id)];
  const orderR2 = overall.map(t => t.id);

  // Map pick ownership using traded picks!
  const draftOrder = [];
  orderR1.forEach((origId, idx) => {
    const pk = league.draftPicks.find(p => p.year === league.seasonYear && p.round === 1 && p.originalTeamId === origId);
    draftOrder.push({ pick: idx + 1, round: 1, originalTeamId: origId, teamId: pk ? pk.ownerTeamId : origId, selectedId: null });
  });
  orderR2.forEach((origId, idx) => {
    const pk = league.draftPicks.find(p => p.year === league.seasonYear && p.round === 2 && p.originalTeamId === origId);
    draftOrder.push({ pick: 31 + idx, round: 2, originalTeamId: origId, teamId: pk ? pk.ownerTeamId : origId, selectedId: null });
  });

  league.lotteryResults = final14.map((x, idx) => ({
    slot: idx + 1,
    teamId: x.teamId,
    origRank: x.origRank,
    delta: x.origRank - (idx + 1),
    odds: x.odds,
  }));
  league.draftOrder = draftOrder;
  league.draftPickIndex = 0;
  return league.lotteryResults;
}

export function startDraft(league) {
  if (!league.draftOrder) runDraftLottery(league);
  league.phase = 'draft';
}

export function scoutProspect(league, prospectId, cost = 3) {
  if ((league.scoutingPoints || 0) < cost) return false;
  const p = league.draftClass.find(x => x.id === prospectId);
  if (!p || p.scoutLevel >= 5) return false;
  league.scoutingPoints -= cost;
  p.scoutLevel = Math.min(5, (p.scoutLevel || 1) + 2);
  ensurePlayerPersonality(p, league.seasonYear);
  const hidden = ALL_TRAIT_KEYS.filter(k => !p.revealedTraits?.[k]);
  if (hidden.length > 0 && p.scoutLevel >= 3) {
    const key = pick(hidden);
    revealPlayerTrait(league, p, key, {
      title: 'Pre-Draft Interview Intel',
      text: `background checks & combine interviews uncovered his true character makeup.`,
      impact: 'info',
    });
  }
  return true;
}

function rookieScaleSalary(pickNum) {
  if (pickNum === 1) return 12.6;
  if (pickNum <= 5) return Math.round((12.6 - (pickNum - 1) * 1.15) * 10) / 10;
  if (pickNum <= 14) return Math.round((7.8 - (pickNum - 5) * 0.44) * 10) / 10;
  if (pickNum <= 30) return Math.round((3.8 - (pickNum - 14) * 0.08) * 10) / 10;
  return CAP.MIN_SALARY;
}

export function makeDraftSelection(league, prospectId) {
  if (league.phase !== 'draft' || !league.draftOrder) return null;
  const slot = league.draftOrder[league.draftPickIndex];
  if (!slot) return null;
  const idx = league.draftClass.findIndex(p => p.id === prospectId);
  if (idx < 0) return null;

  const prospect = league.draftClass.splice(idx, 1)[0];
  prospect.teamId = slot.teamId;
  prospect.draftYear = league.seasonYear;
  prospect.draftPick = slot.pick;
  prospect.scoutLevel = 5;
  prospect.contract = {
    salary: rookieScaleSalary(slot.pick),
    yearsLeft: slot.round === 1 ? 4 : 2,
    option: slot.round === 1 ? 'Team' : null,
    birdYears: 0,
  };
  prospect.seasonStats = emptyStatsLine();
  prospect.playoffStats = emptyStatsLine();
  league.players.push(prospect);
  slot.selectedId = prospect.id;
  slot.selectedName = prospect.name;
  slot.selectedPos = prospect.pos;
  slot.selectedOvr = prospect.ovr;
  league.draftPickIndex += 1;

  if (slot.pick <= 5 || isUserControlledTeam(league, slot.teamId)) {
    league.news.unshift({
      id: nextId('nw'),
      day: league.currentDay,
      cat: 'Draft',
      text: `Pick #${slot.pick}: ${slot.teamId} selects ${prospect.name} (${prospect.pos}, ${prospect.archetype})!`,
    });
  }

  if (league.draftPickIndex >= league.draftOrder.length) {
    advanceToFreeAgency(league);
  }
  return prospect;
}

export function simNextDraftPick(league) {
  if (league.phase !== 'draft' || !league.draftOrder) return null;
  const slot = league.draftOrder[league.draftPickIndex];
  if (!slot || !league.draftClass.length) return null;
  // CPU picks BPA weighted slightly by position need + scouting noise
  const roster = league.players.filter(p => p.teamId === slot.teamId);
  const scored = league.draftClass.map(p => {
    const samePos = roster.filter(r => r.pos === p.pos).length;
    const needBonus = samePos <= 1 ? 3 : samePos >= 4 ? -3 : 0;
    return { p, score: p.ovr * 0.55 + p.potential * 0.45 + needBonus + gauss(0, 2.2) };
  }).sort((a, b) => b.score - a.score);
  return makeDraftSelection(league, scored[0].p.id);
}

export function simUntilUserPick(league) {
  let safety = 0;
  while (league.phase === 'draft' && safety < 65) {
    const slot = league.draftOrder?.[league.draftPickIndex];
    if (!slot || isUserControlledTeam(league, slot.teamId)) {
      if (slot && isUserControlledTeam(league, slot.teamId)) {
        league.userTeamId = slot.teamId;
      }
      break;
    }
    simNextDraftPick(league);
    safety++;
  }
}

export function simRemainingDraft(league) {
  let safety = 0;
  while (league.phase === 'draft' && safety < 65) {
    simNextDraftPick(league);
    safety++;
  }
}

export function advanceToFreeAgency(league) {
  // Snapshot each team's core players BEFORE expiring contracts leave in Free Agency!
  captureSeasonCoreSnapshots(league);
  // Advance contracts by 1 year & release expiring contracts into Free Agency!
  const released = [];
  for (const p of league.players) {
    if (!p.teamId) continue;
    p.contract.yearsLeft = Math.max(0, (p.contract.yearsLeft || 1) - 1);
    p.contract.birdYears = (p.contract.birdYears || 0) + 1;
    if (p.contract.yearsLeft === 0) {
      recordPlayerTeamMove(p, p.teamId, null, league.seasonYear);
      released.push(p);
      p.teamId = null;
      p.contract.salary = 0;
      p.askingSalary = estimateFairSalary(p.ovr, p.age, p.potential);
    }
  }
  // Also price existing unsigned FAs
  league.players.filter(p => !p.teamId).forEach(p => {
    p.askingSalary = estimateFairSalary(p.ovr, p.age, p.potential);
  });

  league.news.unshift({
    id: nextId('nw'),
    day: league.currentDay,
    cat: 'Free Agency',
    text: `Free Agency is open! ${released.length} veterans hit the open market.`,
  });
  league.phase = 'freeagency';
  league.faDay = 1;
}

export function calcFreeAgentInterest(league, player, teamId, offeredSalary, years) {
  const team = getTeamById(league, teamId);
  if (!team) return { score: 0, willSign: false };
  const tr = ensurePlayerPersonality(player, league.seasonYear);
  const baseAsk = player.askingSalary || estimateFairSalary(player.ovr, player.age, player.potential);
  // Money Motivation adjusts asking price & willingness to take discounts
  const moneyMult = clamp(1 + (tr.moneyMotivation - 58) * 0.004, 0.84, 1.18);
  const ask = Math.round(baseAsk * moneyMult * 10) / 10;
  const moneyRatio = offeredSalary / Math.max(CAP.MIN_SALARY, ask);
  const winFactor = (team.record.wins / Math.max(1, team.record.wins + team.record.losses)) * (16 + (tr.competitiveness - 60) * 0.14);
  // Market Appetite: high craves big markets (80+), low prefers quiet small markets (<=60)
  const teamMarket = team.market || 65;
  const marketFitBonus = clamp((24 - Math.abs(tr.marketAppetite - teamMarket)) * 0.35, -10, 10);
  // Loyalty bonus if player has Bird Rights / history with team
  const loyaltyBonus = (player.contract?.birdYears >= 2 && tr.loyalty >= 65) ? (tr.loyalty - 55) * 0.22 : 0;
  const yearsBonus = (player.age >= 30 ? years * 2.5 : (years === 3 || years === 4 ? 5 : 1));
  const moneyWeight = 62 + (tr.moneyMotivation - 55) * 0.22;
  const minRatio = clamp(0.92 + (tr.moneyMotivation - 60) * 0.0022 - (loyaltyBonus > 4 ? 0.05 : 0), 0.82, 1.02);
  const score = clamp(Math.round(moneyRatio * moneyWeight + winFactor + marketFitBonus + loyaltyBonus + yearsBonus - 8), 5, 100);
  return {
    score,
    asking: ask,
    willSign: moneyRatio >= minRatio && score >= 66,
    label: score >= 82 ? 'Very Interested' : score >= 66 ? 'Likely to Sign' : score >= 50 ? 'On the Fence' : 'Wants More',
  };
}

export function offerFreeAgentContract(league, playerId, salary, years) {
  const p = league.players.find(x => x.id === playerId && !x.teamId);
  if (!p) return { ok: false, msg: 'Player is no longer available.' };
  const teamId = league.userTeamId;
  const rosterCount = league.players.filter(x => x.teamId === teamId).length;
  if (rosterCount >= CAP.ROSTER_MAX) return { ok: false, msg: `Roster full (${CAP.ROSTER_MAX} max). Waive a player first.` };
  const payroll = getTeamPayroll(league.players, teamId);
  const overCap = payroll + salary > CAP.SALARY_CAP;
  if (overCap && salary > CAP.MLE && p.contract.birdYears < 2) {
    return { ok: false, msg: `Over cap! Max offer without Bird Rights is MLE ($${CAP.MLE.toFixed(1)}M) or minimum.` };
  }

  const interest = calcFreeAgentInterest(league, p, teamId, salary, years);
  if (interest.willSign) {
    p.teamId = teamId;
    p.contract = { salary: Math.round(salary * 10) / 10, yearsLeft: years, option: null, birdYears: 0 };
    p.morale = 90;
    p.tradeDemand = false;
    recordFreeAgencyPoach(league, p, teamId);
    autoAssignRotation(league.players.filter(x => x.teamId === teamId));
    league.news.unshift({
      id: nextId('nw'),
      day: league.currentDay,
      cat: 'Signing',
      text: `${teamId} signs ${p.name} (${p.pos}, ${p.ovr} OVR) — ${years}yr / $${(salary * years).toFixed(1)}M.`,
    });
    return { ok: true, msg: `${p.name} accepted your offer and signed!` };
  }
  return { ok: false, msg: `${p.name} declined (${interest.label}). Wants closer to $${interest.asking.toFixed(1)}M/yr.` };
}

export function waivePlayer(league, playerId) {
  const p = league.players.find(x => x.id === playerId && x.teamId === league.userTeamId);
  if (!p) return false;
  const rosterCount = league.players.filter(x => x.teamId === league.userTeamId).length;
  if (rosterCount <= 10) return false;
  p.teamId = null;
  p.contract = { salary: 0, yearsLeft: 0, option: null, birdYears: 0 };
  p.tradeDemand = false;
  p.askingSalary = estimateFairSalary(p.ovr, p.age, p.potential);
  autoAssignRotation(league.players.filter(x => x.teamId === league.userTeamId));
  return true;
}

export function extendPlayerContract(league, playerId, salary, years) {
  const p = league.players.find(x => x.id === playerId && x.teamId === league.userTeamId);
  if (!p) return { ok: false, msg: 'Player not found.' };
  const tr = ensurePlayerPersonality(p, league.seasonYear);
  if (p.tradeDemand) {
    return { ok: false, msg: `${p.name} has an active trade demand and refuses to discuss an extension right now.` };
  }
  const baseAsk = estimateFairSalary(p.ovr, p.age, p.potential);
  // High loyalty grants a hometown discount; high moneyMotivation plays hardball
  const loyaltyDisc = tr.loyalty >= 75 ? -(tr.loyalty - 70) * 0.004 : (55 - Math.min(55, tr.loyalty)) * 0.003;
  const moneyPrem = (tr.moneyMotivation - 58) * 0.0035;
  const threshold = clamp(0.90 + loyaltyDisc + moneyPrem, 0.78, 1.08);
  if (salary < baseAsk * threshold) {
    if (tr.moneyMotivation >= 78 && !(p.personalityEvents || []).some(e => e.day === league.currentDay && e.trait === 'moneyMotivation')) {
      revealPlayerTrait(league, p, 'moneyMotivation', {
        title: 'Hardball Extension Talks',
        text: `turned down an extension offer, signaling he plans to maximize every dollar.`,
        impact: 'info',
      });
    }
    return { ok: false, msg: `${p.name} wants at least $${(baseAsk * (threshold + 0.02)).toFixed(1)}M/yr to extend.` };
  }
  p.contract.salary = Math.round(salary * 10) / 10;
  p.contract.yearsLeft = years;
  p.morale = Math.min(100, (p.morale ?? 80) + 12);
  if (tr.loyalty >= 80 && salary <= baseAsk * 0.92 && !(p.personalityEvents || []).some(e => e.day === league.currentDay && e.trait === 'loyalty')) {
    revealPlayerTrait(league, p, 'loyalty', {
      title: 'Team-Friendly Extension',
      text: `signed a hometown-discount extension to keep the core together.`,
      impact: 'positive',
    });
  }
  return { ok: true, msg: `${p.name} signed a ${years}-year extension ($${salary.toFixed(1)}M/yr)!` };
}

// Evaluate whether an AI franchise is rebuilding, contending, or balanced
function getTeamWindow(team, roster = []) {
  const gp = (team.record?.wins || 0) + (team.record?.losses || 0);
  const winPct = gp >= 10 ? (team.record.wins / gp) : 0.5;
  const top8 = [...roster].sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  const avgTop8Ovr = top8.length ? top8.reduce((s, p) => s + p.ovr, 0) / top8.length : 74;
  const avgTop8Age = top8.length ? top8.reduce((s, p) => s + p.age, 0) / top8.length : 26;
  if (winPct >= 0.56 || avgTop8Ovr >= 80.5) return 'contender';
  if (winPct <= 0.42 || (avgTop8Ovr < 76.5 && avgTop8Age < 25.5)) return 'rebuilding';
  return 'balanced';
}

// Score a free agent using rating, age, potential, and team direction (not OVR alone)
function scoreFreeAgentForTeam(fa, windowMode = 'balanced') {
  const ovr = fa.ovr || 65;
  const age = fa.age || 26;
  const upside = Math.max(0, (fa.potential || ovr) - ovr);
  if (windowMode === 'rebuilding') {
    const youthBonus = age <= 21 ? 8.5 : age <= 23 ? 6.0 : age <= 25 ? 2.5 : age >= 30 ? -(age - 28) * 2.2 : 0;
    return ovr + upside * 0.55 + youthBonus;
  }
  if (windowMode === 'contender') {
    const vetBonus = (age >= 26 && age <= 33 && ovr >= 73) ? 3.2 : (age <= 21 && ovr < 72 ? -4.0 : 0);
    return ovr * 1.12 + upside * 0.14 + vetBonus - Math.max(0, age - 35) * 1.8;
  }
  const balAge = age <= 24 ? 2.5 : age >= 32 ? -(age - 30) * 1.1 : 1.0;
  return ovr + upside * 0.32 + balAge;
}

export function simFreeAgencyAI(league) {
  const userIds = getUserTeamIds(league);
  const aiTeams = league.teams.filter(t => !userIds.includes(t.id));
  const rosterByTeam = new Map();
  const windowByTeam = new Map();
  for (const t of league.teams) {
    const r = league.players.filter(x => x.teamId === t.id);
    rosterByTeam.set(t.id, r);
    windowByTeam.set(t.id, getTeamWindow(t, r));
  }

  // Value free agents by overall talent + youth upside, not OVR alone
  const freeAgents = league.players
    .filter(p => !p.teamId)
    .sort((a, b) => scoreFreeAgentForTeam(b, 'balanced') - scoreFreeAgentForTeam(a, 'balanced'));

  let signed = 0;
  for (const fa of freeAgents) {
    if (fa.ovr < 66 && (fa.potential || 66) < 76 && Math.random() < 0.55) continue;

    // Score suitors by team window fit, roster need, and cap room
    const suitors = aiTeams
      .filter(t => (rosterByTeam.get(t.id)?.length || 0) < CAP.ROSTER_MAX)
      .map(t => {
        const winMode = windowByTeam.get(t.id);
        const roster = rosterByTeam.get(t.id) || [];
        const payroll = getTeamPayroll(league.players, t.id);
        const capRoom = CAP.SALARY_CAP - payroll;
        const posCount = roster.filter(p => p.pos === fa.pos).length;
        const needBonus = posCount <= 1 ? 5.5 : posCount >= 4 ? -4.5 : 0;
        const roomBonus = capRoom >= (fa.askingSalary || 3) ? 4.0 : (capRoom < -10 ? -4.0 : 0);
        const fitScore = scoreFreeAgentForTeam(fa, winMode) + needBonus + roomBonus + rand(-2.5, 2.5);
        return { team: t, capRoom, fitScore };
      })
      .sort((a, b) => b.fitScore - a.fitScore);

    if (!suitors.length) break;
    const chosen = suitors[randInt(0, Math.min(2, suitors.length - 1))];
    const pickTeam = chosen.team;
    const ask = fa.askingSalary || CAP.MIN_SALARY;
    const sal = Math.min(ask, Math.max(CAP.MIN_SALARY, chosen.capRoom > 6 ? ask : CAP.MIN_SALARY));
    const years = fa.age <= 24 ? randInt(2, 4) : fa.age <= 29 ? randInt(1, 3) : randInt(1, 2);

    fa.teamId = pickTeam.id;
    fa.unsignedSeasons = 0;
    fa.contract = { salary: Math.round(sal * 10) / 10, yearsLeft: years, option: null, birdYears: 0 };
    rosterByTeam.get(pickTeam.id).push(fa);
    recordFreeAgencyPoach(league, fa, pickTeam.id);
    signed++;
    if (fa.ovr >= 80) {
      league.news.unshift({ id: nextId('nw'), day: league.currentDay, cat: 'Signing', text: `${pickTeam.name} sign free agent ${fa.name} (${fa.ovr} OVR, ${fa.age}yo) at $${fa.contract.salary.toFixed(1)}M/yr.` });
    }
    if (signed >= 28) break;
  }

  // Ensure every AI team has at least CAP.ROSTER_MIN players, picking best VALUE fit (never first in player array!)
  for (const t of aiTeams) {
    const r = rosterByTeam.get(t.id) || league.players.filter(x => x.teamId === t.id);
    const winMode = windowByTeam.get(t.id) || 'balanced';
    let need = CAP.ROSTER_MIN - r.length;
    while (need > 0) {
      const pool = league.players
        .filter(x => !x.teamId)
        .sort((a, b) => (scoreFreeAgentForTeam(b, winMode) + rand(-1.5, 1.5)) - (scoreFreeAgentForTeam(a, winMode) + rand(-1.5, 1.5)));
      const filler = pool[0];
      if (filler) {
        filler.teamId = t.id;
        filler.unsignedSeasons = 0;
        filler.contract = { salary: CAP.MIN_SALARY, yearsLeft: 1, option: null, birdYears: 0 };
        r.push(filler);
      } else {
        const np = generatePlayer({ targetOvr: randInt(63, 70), age: randInt(21, 27), teamId: t.id, seasonYear: league.seasonYear });
        np.unsignedSeasons = 0;
        np.contract = { salary: CAP.MIN_SALARY, yearsLeft: 1, option: null, birdYears: 0 };
        league.players.push(np);
        r.push(np);
      }
      need--;
    }
    autoAssignRotation(r);
  }

  league.faDay = (league.faDay || 1) + 1;
  return signed;
}

// Hidden development trajectory outcome influenced by work ethic & coachability
function ensurePlayerDevOutcome(player) {
  if (player.devOutcome && ['bust', 'normal', 'late_bloomer', 'star'].includes(player.devOutcome)) {
    return player.devOutcome;
  }
  const we = player.personality?.workEthic ?? 68;
  const co = player.personality?.coachability ?? 68;
  const eff = ((we + co) / 2) - 68; // typically -25..+25
  const potBoost = Math.max(0, (player.potential ?? player.ovr) - 86) * 0.012;

  const bustW = clamp(0.24 - eff * 0.006, 0.06, 0.44);
  const starW = clamp(0.08 + eff * 0.003 + potBoost, 0.03, 0.24);
  const lateW = clamp(0.14 + eff * 0.0015, 0.08, 0.22);
  const r = Math.random();

  if (r < bustW) player.devOutcome = 'bust';
  else if (r < bustW + starW) player.devOutcome = 'star';
  else if (r < bustW + starW + lateW) player.devOutcome = 'late_bloomer';
  else player.devOutcome = 'normal';
  return player.devOutcome;
}

// Attribute-by-attribute NBA aging tiers (default order: explosiveness goes first; shooting/IQ craft lasts longest)
const AGING_TIER_EXPLOSIVE = new Set(['vert', 'firstStep', 'lateral', 'hipFluidity', 'speed']);
const AGING_TIER_MID_WEAR = new Set(['stamina', 'hustle', 'poaD', 'screenNav', 'perimD', 'steal', 'block', 'layup', 'rimContest', 'orb']);
const AGING_TIER_POSITIONAL = new Set(['strength', 'intD', 'helpDef', 'defDiscipline', 'drb', 'close', 'shotCreation', 'handle', 'drawFoul']);
const SKILL_IQ_HOLD_KEYS = new Set(['three', 'mid', 'ft', 'offIQ', 'defIQ', 'pass', 'post', 'boxOut', 'screenSetting']);

// Unique per-player aging profile:
// - 'standard': typical NBA order (explosive -> mid wear -> positional -> craft/IQ)
// - 'freak_athlete': rare genetic outlier with elite ethic/attributes who keeps explosiveness longer
// - 'early_burst_loss': loses quick-twitch/bounce earlier (often injury/wear/conditioning driven)
// - 'mid_wear_first': endurance & perimeter/chase wear fades before raw burst
// - 'craft_fade': positioning/touch/shooting erode slightly faster while legs hang on longer
function ensurePlayerAgingProfile(player) {
  if (player.agingProfile && ['standard', 'freak_athlete', 'early_burst_loss', 'mid_wear_first', 'craft_fade'].includes(player.agingProfile)) {
    return player.agingProfile;
  }
  const tr = player.personality || {};
  const we = tr.workEthic ?? 68;
  const pr = tr.professionalism ?? 68;
  const athAvg = ((player.attrs?.speed ?? 70) + (player.attrs?.vert ?? 70) + (player.attrs?.firstStep ?? 70)) / 3;
  const longWear = player.injuryWear?.longTerm || 0;

  const r = Math.random();
  // Rare athletic freak: requires strong ethic, professionalism & baseline athleticism
  if (we >= 82 && pr >= 80 && athAvg >= 78 && longWear < 45 && r < 0.14) {
    player.agingProfile = 'freak_athlete';
  } else if (longWear >= 35 || ((we + pr) / 2 < 60 && r < 0.34)) {
    player.agingProfile = 'early_burst_loss';
  } else if (r < 0.22) {
    player.agingProfile = 'early_burst_loss';
  } else if (r < 0.36) {
    player.agingProfile = 'mid_wear_first';
  } else if (r < 0.44) {
    player.agingProfile = 'craft_fade';
  } else {
    player.agingProfile = 'standard';
  }
  return player.agingProfile;
}

export function runProgressionAndStartNextSeason(league) {
  const newYear = league.seasonYear + 1;
  ensureLeaguePersonalities(league);
  ensureLeagueReferees(league);
  const refProgLog = progressRefereesOffseason(league);
  league.lastRefProgression = refProgLog;
  const teamMap = new Map(league.teams.map(t => [t.id, t]));
  const cultureByTeam = new Map();
  for (const t of league.teams) {
    cultureByTeam.set(t.id, computeTeamCulture(t, league.players.filter(p => p.teamId === t.id)));
  }
  const progressionLog = [];

  // Process unsigned exits, gradual retirements (33+), hidden devOutcome growth, and realistic aging curves
  league.players = league.players.filter(p => {
    p.age += 1;
    const tr = ensurePlayerPersonality(p, newYear);
    const devOutcome = ensurePlayerDevOutcome(p);
    const agingProfile = ensurePlayerAgingProfile(p);

    // Players who go unsigned for 2 full seasons leave the league
    if (!p.teamId) {
      p.unsignedSeasons = (p.unsignedSeasons || 0) + 1;
      if (p.unsignedSeasons >= 2) return false;
    } else {
      p.unsignedSeasons = 0;
    }

    // Gradual retirement starting at age 33 based on age, rating, injuries, and role.
    // Rare elite stars with high Work Ethic & Professionalism can play to 40+.
    if (p.age >= 33) {
      const longWear = p.injuryWear?.longTerm || 0;
      const majorHistory = Array.isArray(p.injuryHistory)
        ? p.injuryHistory.filter(h => h.severity === 'major' || h.severity === 'career_altering').length
        : 0;
      const injRisk = clamp(longWear * 0.0038 + majorHistory * 0.08 + (p.injury ? 0.14 : 0), 0, 0.40);
      const ovrRisk = p.ovr <= 68 ? 0.45 : p.ovr <= 72 ? 0.28 : p.ovr <= 76 ? 0.14 : p.ovr <= 80 ? 0.05 : (p.ovr >= 86 ? -0.18 : -0.05);
      const targetMin = p.rotation?.targetMin ?? 14;
      const roleRisk = !p.teamId ? 0.40 : targetMin <= 12 ? 0.18 : targetMin >= 26 ? -0.07 : 0;
      const profSave = clamp(((tr.workEthic + tr.professionalism) / 2 - 70) * 0.0035, -0.05, 0.09);

      const baseAgeProb = {
        33: 0.12,
        34: 0.22,
        35: 0.36,
        36: 0.50,
        37: 0.64,
        38: 0.74,
        39: 0.82,
        40: 0.88,
        41: 0.92,
        42: 0.96,
      }[p.age] ?? 1.0;

      const retireProb = p.age >= 43 ? 1.0 : clamp(baseAgeProb + ovrRisk + injRisk + roleRisk - profSave, p.age >= 40 && p.ovr >= 84 ? 0.38 : 0.03, 0.99);
      if (Math.random() < retireProb) {
        if (p.ovr >= 78 || p.awards?.length > 0) {
          league.news.unshift({ id: nextId('nw'), day: 0, cat: 'Retirement', text: `${p.name} retires at age ${p.age} after a storied career.` });
        }
        return false;
      }
    }

    const oldOvr = p.ovr;
    const team = p.teamId ? teamMap.get(p.teamId) : null;
    const culture = p.teamId ? cultureByTeam.get(p.teamId) : null;
    const halo = culture?.leadershipAura || 0;
    const effWork = clamp(tr.workEthic + halo * 0.35, 1, 99);
    const effCoach = clamp(tr.coachability + halo * 0.30, 1, 99);
    const effProf = clamp(tr.professionalism + halo * 0.30, 1, 99);

    const coachMult = clamp(0.70 + (effCoach - 55) * 0.009, 0.55, 1.35);
    const devBonus = team ? ((team.coach?.devRating ?? 75) - 75) * 0.06 * coachMult : 0;
    const workGrowthMod = (effWork - 68) * 0.042;
    const leaderYouthBoost = p.age <= 25 ? clamp(halo * 0.10, -0.5, 0.9) : 0;
    const gapToPot = (p.potential || p.ovr) - p.ovr;
    let delta = 0;

    if (p.age <= 22) {
      // Young players CAN bust and decline! Not everyone hits their potential.
      if (devOutcome === 'bust') {
        delta = gauss(-1.0, 1.45) + workGrowthMod * 0.5 + devBonus * 0.35;
      } else if (devOutcome === 'star') {
        delta = Math.max(0, gapToPot) * 0.26 + gauss(0.95, 1.15) + devBonus + workGrowthMod + leaderYouthBoost;
      } else if (devOutcome === 'late_bloomer') {
        delta = Math.max(0, gapToPot) * 0.11 + gauss(-0.2, 1.2) + devBonus * 0.55 + workGrowthMod * 0.55;
      } else {
        delta = Math.max(0, gapToPot) * 0.16 + gauss(0.08, 1.35) + devBonus * 0.7 + workGrowthMod * 0.7 + leaderYouthBoost * 0.45;
      }
    } else if (p.age <= 25) {
      if (devOutcome === 'bust') {
        delta = gauss(-0.9, 1.2) + workGrowthMod * 0.35;
      } else if (devOutcome === 'late_bloomer') {
        delta = Math.max(0, gapToPot) * 0.23 + gauss(0.85, 1.2) + devBonus + workGrowthMod * 0.8 + leaderYouthBoost;
      } else if (devOutcome === 'star') {
        delta = Math.max(0, gapToPot) * 0.20 + gauss(0.5, 1.1) + devBonus + workGrowthMod * 0.7 + leaderYouthBoost;
      } else {
        delta = Math.max(0, gapToPot) * 0.11 + gauss(-0.1, 1.2) + devBonus * 0.5 + workGrowthMod * 0.55;
      }
    } else if (p.age <= 29) {
      const latePeak = (devOutcome === 'late_bloomer' && p.age <= 27) ? 0.55 : 0;
      const starPrime = (devOutcome === 'star' && p.age <= 28) ? 0.30 : 0;
      delta = gauss(-0.20, 0.9) + workGrowthMod * 0.32 + latePeak + starPrime;
    }

    const d = Math.round(clamp(delta, -7, 6));
    const focus = p.trainingFocus || 'Balanced';
    const focusKeys = {
      '3-Point Shooting': ['three', 'ft', 'mid', 'shotCreation'],
      'Slash & Finish': ['layup', 'close', 'vert', 'firstStep', 'drawFoul'],
      'Playmaking': ['pass', 'handle', 'offIQ', 'shotCreation'],
      'Perimeter Defense': ['perimD', 'poaD', 'screenNav', 'lateral', 'hipFluidity', 'defDiscipline', 'steal', 'defIQ'],
      'Rim Protection': ['intD', 'rimContest', 'helpDef', 'block', 'drb', 'boxOut', 'screenSetting'],
      'Physical Conditioning': ['speed', 'stamina', 'strength', 'hustle'],
    }[focus] || [];

    // Modest targeted focus boost (only for non-bust rising players <= 26, no blanket inflation!)
    const canFocusBoost = p.age <= 26 && devOutcome !== 'bust' && effWork >= 64;
    const protectPhys = effProf >= 84 && effWork >= 82;
    let focusApplied = 0;

    // Productive 30+ veterans who are still playing well can keep sharpening non-athletic skill/IQ attributes
    // while athletic attributes still fade realistically (and unsigned players decline without getting this bonus).
    const st = p.seasonStats || {};
    const gp = st.gp || 0;
    const ppg = gp > 0 ? (st.pts || 0) / gp : 0;
    const apg = gp > 0 ? (st.ast || 0) / gp : 0;
    const rpg = gp > 0 ? (st.reb || 0) / gp : 0;
    const playingWell30s = p.age >= 30 && Boolean(p.teamId) && gp >= 35 && (ppg >= 11 || apg >= 4.5 || rpg >= 7.0 || p.ovr >= 82);
    let vetSkillGainCount = 0;
    const vetSkillCap = (effWork >= 82 || effProf >= 82) ? 3 : 2;

    // Individual aging tier adjustments based on unique agingProfile
    const tierShift = {
      standard:         { exp: 0.0,  mid: 0.0,  pos: 0.0,  craft: 0.0 },
      freak_athlete:    { exp: 0.95, mid: 0.35, pos: 0.15, craft: 0.0 },  // keeps bounce/speed longer!
      early_burst_loss: { exp: -0.9, mid: -0.2, pos: 0.15, craft: 0.15 }, // legs go early, leans on craft
      mid_wear_first:   { exp: 0.45, mid: -0.85, pos: 0.1, craft: 0.05 }, // endurance/chase fades before burst
      craft_fade:       { exp: 0.55, mid: 0.15, pos: -0.5, craft: -0.65 }, // rare case: athleticism outlasts touch/IQ
    }[agingProfile] || { exp: 0, mid: 0, pos: 0, craft: 0 };

    for (const k of Object.keys(p.attrs)) {
      let attrDelta;
      if (p.age >= 30) {
        // Attribute-by-attribute aging (NOT a flat blanket drop!) — applies to ALL players including unsigned
        const condSave = protectPhys ? 0.65 : ((effWork + effProf) / 2 - 68) * 0.018;
        if (AGING_TIER_EXPLOSIVE.has(k)) {
          const base = p.age >= 36 ? -3.0 : p.age >= 33 ? -2.0 : -1.15;
          attrDelta = Math.round(gauss(base + tierShift.exp + clamp(condSave, -0.7, 0.9), 0.75));
        } else if (AGING_TIER_MID_WEAR.has(k)) {
          const base = p.age >= 36 ? -2.2 : p.age >= 33 ? -1.3 : -0.55;
          attrDelta = Math.round(gauss(base + tierShift.mid + clamp(condSave * 0.75, -0.5, 0.7), 0.7));
        } else if (AGING_TIER_POSITIONAL.has(k)) {
          const base = p.age >= 36 ? -1.55 : p.age >= 33 ? -0.8 : -0.2;
          attrDelta = Math.round(gauss(base + tierShift.pos + clamp(condSave * 0.5, -0.4, 0.5), 0.65));
        } else if (SKILL_IQ_HOLD_KEYS.has(k)) {
          if (playingWell30s && vetSkillGainCount < vetSkillCap && agingProfile !== 'craft_fade' && Math.random() < (p.age <= 34 ? 0.45 : 0.30)) {
            attrDelta = 1;
            vetSkillGainCount++;
          } else {
            const base = p.age >= 37 ? -1.0 : p.age >= 34 ? -0.35 : 0.0;
            attrDelta = Math.round(gauss(base + tierShift.craft + clamp(condSave * 0.4, -0.3, 0.4), 0.6));
          }
        } else {
          attrDelta = Math.round(gauss(p.age >= 33 ? -0.9 : -0.3, 0.65));
        }
      } else {
        attrDelta = d + rand(-1, 1);
        if (canFocusBoost && focusKeys.includes(k) && focusApplied < 2 && Math.random() < (effCoach >= 80 ? 0.55 : 0.35)) {
          attrDelta += 1;
          focusApplied++;
        }
      }
      p.attrs[k] = clamp(Math.round(p.attrs[k] + attrDelta), 32, 99);
    }

    p.ovr = calcOverall(p.attrs, p.pos);
    // Keep potential honest: busts drop ceiling, stars can slightly nudge ceiling up rarely
    if (devOutcome === 'bust' && p.age <= 25) {
      p.potential = Math.max(p.ovr, (p.potential || p.ovr) - randInt(1, 2));
    } else if (devOutcome === 'star' && p.age <= 24 && p.ovr >= (p.potential || 0) && Math.random() < 0.22) {
      p.potential = Math.min(96, p.ovr + 1);
    } else {
      p.potential = Math.max(p.ovr, (p.potential || p.ovr) - (p.age >= 26 ? 1 : 0));
    }

    p.archetype = detectArchetype(p.attrs, p.pos);
    p.badges = deriveBadges(p.attrs, p.ovr);
    p.seasonStats = emptyStatsLine();
    p.playoffStats = emptyStatsLine();
    p.shotLog = [];
    p.injury = null;
    p.suspension = null;
    p.tradeDemand = false;
    p.fatigue = 0;
    applyOffseasonWearRecovery(p);
    p.seasonTechs = 0;
    p.playoffTechs = 0;
    p.flagrantPoints = 0;

    if (isUserControlledTeam(league, p.teamId) || Math.abs(p.ovr - oldOvr) >= 4) {
      progressionLog.push({ id: p.id, name: p.name, teamId: p.teamId, pos: p.pos, age: p.age, oldOvr, newOvr: p.ovr, diff: p.ovr - oldOvr });
    }
    return true;
  });

  // Reset team records & stats and refresh culture for new season
  league.teams.forEach(t => {
    t.record = { wins: 0, losses: 0, homeW: 0, homeL: 0, awayW: 0, awayL: 0, confW: 0, confL: 0, divW: 0, divL: 0, streak: 0, last10: [] };
    t.stats = {
      gp: 0, ptsFor: 0, ptsAgainst: 0, poss: 0,
      fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
      oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
      oppFgm: 0, oppFga: 0, oppTpm: 0, oppTpa: 0, oppFtm: 0, oppFta: 0,
      oppOreb: 0, oppDreb: 0, oppTov: 0,
    };
    const r = league.players.filter(p => p.teamId === t.id);
    autoAssignRotation(r);
    t.schemeFamiliarity = Math.max(60, Math.round((t.schemeFamiliarity ?? 70) - 8));
    t.chemistry = computeTeamCulture(t, r).chemistry;
  });

  // Add future picks (+3 years out) and prune expired picks
  league.draftPicks = league.draftPicks.filter(pk => pk.year > league.seasonYear);
  const futureYear = newYear + 3;
  league.teams.forEach(t => {
    league.draftPicks.push({ id: `pk_${futureYear}_1_${t.id}`, year: futureYear, round: 1, originalTeamId: t.id, ownerTeamId: t.id });
    league.draftPicks.push({ id: `pk_${futureYear}_2_${t.id}`, year: futureYear, round: 2, originalTeamId: t.id, ownerTeamId: t.id });
  });

  league.gameArchive = league.gameArchive || {};
  (league.schedule || []).forEach(g => {
    if (g.played && g.boxScore) {
      const key = g.archiveId || `${league.seasonYear}_${g.id}`;
      if (!league.gameArchive[key]) {
        league.gameArchive[key] = {
          id: key, origId: g.id, season: league.seasonYear, day: g.day || 0, type: g.type || 'regular',
          round: g.round || null, homeId: g.homeId, awayId: g.awayId, homeScore: g.homeScore, awayScore: g.awayScore,
          ot: g.ot || 0, mvpId: g.mvpId, quarterScores: g.quarterScores, boxScore: g.boxScore,
        };
      }
    }
  });
  league.seasonYear = newYear;
  league.currentDay = 1;
  league.phase = 'regular';
  league.lastRivalryRollover = rolloverRivalriesForNewSeason(league, newYear);
  league.schedule = generateBalancedSchedule(league.teams, newYear);
  league.playIn = null;
  league.playoffs = null;
  league.divisionWinners = null;
  league.draftClass = generateDraftClass(newYear, 64);
  league.scoutingPoints = 30;
  league.lotteryResults = null;
  league.draftOrder = null;
  league.draftPickIndex = 0;
  league.awardsThisYear = null;
  seedSeasonBreakouts(league.players, newYear);
  league.lastProgression = progressionLog
    .filter(x => isUserControlledTeam(league, x.teamId))
    .sort((a, b) => b.diff - a.diff);

  league.news.unshift({
    id: nextId('nw'),
    day: 1,
    cat: 'Season',
    text: `Welcome to the ${newYear}–${(newYear + 1).toString().slice(-2)} season! Training camp wrapped and tip-off awaits.`,
  });
  return league.lastProgression;
}
