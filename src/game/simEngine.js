// Intelligent, adaptable possession-by-possession basketball simulation engine
// Powers Quick Sim, Watch/Simcast, Jump-In/Jump-Out sync, and full season stats + shot charts

import { emptyStatsLine, clamp, rand, randInt, pick, nextId, calcOverall } from './playerGen.js';
import { calcGameScore } from './analytics.js';
import {
  computeTeamCulture, getPlayerGameModifiers, ensurePlayerPersonality, revealPlayerTrait,
} from './personalityEngine.js';
import {
  assignRefereeCrew, driftCrewStandard, tickCrewHeat, evaluateContactCall,
  recordCrewInfraction, commitCrewStats, summarizeCrewForArchive,
  createInitialChallenges, canTeamChallenge, buildChallengePrompt,
  resolveChallengeRules, shouldAIChallenge,
} from './refereeEngine.js';
import {
  computeStartingHeat, getStanceDef, getChippinessShootMod, rollHeatEscalation,
  maybeVeteranCalmDown, applyDisciplineAndDrama,
} from './heatRivalryEngine.js';
import { DEFAULT_INJURY_FREQUENCY } from './injuryConfig.js';
import {
  ensurePlayerInjuryData, updatePlayerFatigue, checkInjuryRisk,
  generateInjuryEvent, applyInjuryToPlayer, tickPlayerInjury, checkAndApplySimInjury,
  getPlayerInjuryAttrPenalties,
} from './injuryEngine.js';
import { computeSimLimbMatchup } from './limbBiomechanics.js';

function emptyGameLine(player) {
  return {
    playerId: player.id,
    name: player.name,
    pos: player.pos,
    jersey: player.jersey,
    started: false,
    min: 0,
    pts: 0, oreb: 0, dreb: 0, reb: 0,
    ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, techs: 0, flagrantPts: 0,
    fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
    plusMinus: 0,
    defFga: 0, defFgm: 0,
    defRimFga: 0, defRimFgm: 0,
    def3Fga: 0, def3Fgm: 0,
    blowByAllowed: 0, poaMatchups: 0,
    deflections: 0, contestedShots: 0,
    drives: 0, blowBys: 0,
    potentialAst: 0, looseBallsRecovered: 0,
    andOnes: 0, dunks: 0,
    stamina: 100,
    hotStreak: 0, // consecutive makes/misses momentum
    zones: {
      ra: [0, 0],
      paint: [0, 0],
      mid: [0, 0],
      c3: [0, 0],
      ab3: [0, 0],
    },
  };
}

function getAvailablePlayers(players, teamId) {
  const roster = players.filter(p => p.teamId === teamId && !p.injury && !p.suspension);
  if (roster.length >= 5) return roster;
  // Emergency fallback if injury/suspension crisis
  return players.filter(p => p.teamId === teamId).sort((a, b) => b.ovr - a.ovr);
}

function pickInitialFive(roster) {
  const starters = roster.filter(p => p.rotation?.isStarter).sort((a, b) => (a.rotation?.order ?? 99) - (b.rotation?.order ?? 99));
  if (starters.length >= 5) return starters.slice(0, 5);
  const sorted = [...roster].sort((a, b) => b.ovr - a.ovr);
  return sorted.slice(0, 5);
}

function hasBadge(p, name) {
  return p.badges?.includes(name);
}

function sampleShotCoords(zone) {
  // Returns normalized half-court coords in feet (x: 0..50 sideline-to-sideline, y: 0..47 baseline-to-halfcourt, basket at x=25, y=5.25)
  if (zone === 'ra') {
    const ang = rand(-Math.PI * 0.85, Math.PI * 0.85);
    const r = rand(0.8, 3.8);
    return { x: clamp(25 + Math.sin(ang) * r, 21, 29), y: clamp(5.25 + Math.cos(ang) * r * 0.75, 2.5, 9.2) };
  }
  if (zone === 'paint') {
    return { x: rand(18, 32), y: rand(8.5, 17.5) };
  }
  if (zone === 'mid') {
    const ang = rand(-1.35, 1.35);
    const r = rand(12.5, 20.5);
    return { x: clamp(25 + Math.sin(ang) * r, 5, 45), y: clamp(5.25 + Math.cos(ang) * r, 3, 25) };
  }
  if (zone === 'c3') {
    const left = Math.random() < 0.5;
    return { x: left ? rand(1.5, 3.4) : rand(46.6, 48.5), y: rand(2.5, 12.5) };
  }
  // Above-the-break 3
  const ang = rand(-1.05, 1.05);
  const r = rand(24.0, 26.8);
  return { x: clamp(25 + Math.sin(ang) * r, 4, 46), y: clamp(5.25 + Math.cos(ang) * r, 15, 32.5) };
}

export function createGameSession({ game, homeTeam, awayTeam, allPlayers, referees = null, league = null, excludeRefIds = null }) {
  const homeRoster = getAvailablePlayers(allPlayers, homeTeam.id);
  const awayRoster = getAvailablePlayers(allPlayers, awayTeam.id);
  const homeFive = pickInitialFive(homeRoster);
  const awayFive = pickInitialFive(awayRoster);

  const homeCulture = computeTeamCulture(homeTeam, homeRoster);
  homeCulture.initialChemistry = homeCulture.chemistry;
  const awayCulture = computeTeamCulture(awayTeam, awayRoster);
  awayCulture.initialChemistry = awayCulture.chemistry;
  const isPlayoff = game?.type === 'playoff' || game?.type === 'playin';
  const seriesGameNum = game?.seriesGameNum || 1;
  const refMap = Array.isArray(referees) ? new Map(referees.map(r => [r.id, r])) : null;

  // Compute rivalry/ex-team/playoff starting Heat BEFORE crew creation, then refine with crew control
  const preHeat = computeStartingHeat({
    league,
    homeTeam,
    awayTeam,
    homeRoster,
    awayRoster,
    isPlayoff,
    seriesGameNum,
  });
  const crew = Array.isArray(referees) && referees.length >= 3
    ? assignRefereeCrew(referees, {
        isPlayoff,
        excludeIds: excludeRefIds || new Set(),
        initialHeat: preHeat.startHeat,
        forcedIds: game?.assignedCrewIds || null,
      })
    : null;
  const heatMeta = computeStartingHeat({
    league,
    homeTeam,
    awayTeam,
    homeRoster,
    awayRoster,
    isPlayoff,
    seriesGameNum,
    crew,
  });
  if (crew) {
    crew.heat = heatMeta.startHeat;
    crew.peakHeat = heatMeta.startHeat;
  }

  const box = {
    home: {},
    away: {},
  };
  const pMap = {};
  const pMods = {};

  homeRoster.forEach(p => {
    box.home[p.id] = emptyGameLine(p);
    pMap[p.id] = p;
    pMods[p.id] = getPlayerGameModifiers(p, homeTeam, homeCulture);
  });
  awayRoster.forEach(p => {
    box.away[p.id] = emptyGameLine(p);
    pMap[p.id] = p;
    pMods[p.id] = getPlayerGameModifiers(p, awayTeam, awayCulture);
  });

  homeFive.forEach(p => { box.home[p.id].started = true; });
  awayFive.forEach(p => { box.away[p.id].started = true; });

  return {
    gameId: game?.id || nextId('ex'),
    gameType: game?.type || 'regular',
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeTeam,
    awayTeam,
    homeRoster,
    awayRoster,
    teamCulture: { home: homeCulture, away: awayCulture },
    crew,
    refMap,
    heatMeta,
    heat: heatMeta.startHeat,
    stances: { home: 'normal', away: 'normal' },
    dramaIncidents: [], // [{ kind, side, playerId, oppPlayerId, quarter, clock }]
    pMap,
    pMods,
    box,
    onCourt: {
      home: homeFive.map(p => p.id),
      away: awayFive.map(p => p.id),
    },
    homeScore: 0,
    awayScore: 0,
    quarter: 1,
    clock: 720, // seconds left in quarter (12:00)
    ot: 0,
    possession: Math.random() < 0.5 ? 'home' : 'away',
    run: { side: null, pts: 0 }, // tracks unanswered scoring run
    timeouts: { home: 7, away: 7 },
    challenges: createInitialChallenges(),
    pendingChallenge: null,
    interactiveChallengeSide: null, // set to 'home' | 'away' during live Simcast to prompt user
    lastChallengeResult: null,
    teamFouls: { home: 0, away: 0 },
    dynamicAdjust: {
      home: { helpMod: 0, perimMod: 0, paceMod: 0, doubleTarget: null, label: null },
      away: { helpMod: 0, perimMod: 0, paceMod: 0, doubleTarget: null, label: null },
    },
    quarterScores: {
      home: [0],
      away: [0],
    },
    shots: [], // [{ side, playerId, x, y, made, zone, q, pts }]
    pbp: [],   // [{ id, q, clock, side, text, type, score }]
    injuryFrequency: league?.settings?.injuryFrequency || DEFAULT_INJURY_FREQUENCY,
    day: game?.day ?? league?.currentDay ?? 1,
    seasonYear: league?.seasonYear ?? 2026,
    done: false,
    mvpId: null,
  };
}

export function getSessionHeat(session) {
  return Math.round(session?.crew?.heat ?? session?.heat ?? 0);
}

export function bumpSessionHeat(session, delta = 0, extraCool = 0) {
  if (!session) return 0;
  if (session.crew) {
    const next = tickCrewHeat(session.crew, delta, extraCool);
    session.heat = next;
    return next;
  }
  const next = clamp((session.heat || 0) + (delta !== 0 ? delta : -(0.18 + extraCool)), 0, 100);
  session.heat = next;
  return next;
}

export function setSessionStance(session, side, stanceId) {
  if (!session || !['home', 'away'].includes(side)) return;
  session.stances = session.stances || { home: 'normal', away: 'normal' };
  const prev = session.stances[side];
  session.stances[side] = stanceId;
  if (prev !== stanceId) {
    const tm = side === 'home' ? session.homeTeam : session.awayTeam;
    const def = getStanceDef(stanceId);
    if (stanceId === 'message') bumpSessionHeat(session, 5);
    else if (stanceId === 'composure') bumpSessionHeat(session, -4);
    logPbp(session, side, `${tm.name} coach shifts tone → ${def.label}.`, 'coach');
  }
}

export function callSessionTimeout(session, side) {
  if (!session || !['home', 'away'].includes(side)) return false;
  if ((session.timeouts?.[side] || 0) <= 0) return false;
  session.timeouts[side] -= 1;
  const tm = side === 'home' ? session.homeTeam : session.awayTeam;
  // Timeouts noticeably cool down game Heat and stop momentum runs!
  bumpSessionHeat(session, -10);
  session.run = { side: null, pts: 0 };
  logPbp(session, side, `TIMEOUT ${tm.name} (${session.timeouts[side]} left) — coaches settle everyone down and cool the temperature.`, 'timeout');
  return true;
}

export function adjustHeatForSub(session, side, outPlayerId, inPlayerId) {
  if (!session) return;
  const outP = session.pMap?.[outPlayerId];
  const outLine = session.box?.[side]?.[outPlayerId];
  const inP = session.pMap?.[inPlayerId];
  const outTemp = outP ? ensurePlayerPersonality(outP).temperament : 50;
  const inLead = inP ? ensurePlayerPersonality(inP).leadership : 50;
  if (outP && ((outLine?.techs || 0) >= 1 || outTemp >= 74)) {
    bumpSessionHeat(session, -8);
    logPbp(session, side, `Coach pulls hothead ${outP.lastName} to cool things down on the floor.`, 'coach');
  } else if (inP && inLead >= 82 && getSessionHeat(session) >= 45) {
    bumpSessionHeat(session, -5);
    logPbp(session, side, `Veteran leader ${inP.lastName} checks in to steady the locker room.`, 'coach');
  }
}

// Resolve a pending interactive Simcast Coach's Challenge (accept = true/false)
export function resolvePendingSimChallenge(session, acceptChallenge = false) {
  const pend = session?.pendingChallenge;
  if (!pend) return null;
  session.pendingChallenge = null;
  const { play, onOverturned, onStands } = pend;
  const side = play.affectedSide;
  const tm = side === 'home' ? session.homeTeam : session.awayTeam;

  if (!acceptChallenge || !canTeamChallenge(session, side)) {
    if (typeof onStands === 'function') onStands(false);
    return { challenged: false };
  }

  const res = resolveChallengeRules(session, side, play);
  const verdict = res.overturned ? 'OVERTURNED' : 'CALL STANDS';
  const toNote = res.keptTimeout
    ? 'Timeout retained + 2nd challenge earned!'
    : `Timeout charged (${res.timeoutsLeft} left).`;
  logPbp(session, side, `COACH'S CHALLENGE (${tm.abbr}) — ${verdict}! ${res.reason} ${toNote}`, 'coach');
  session.lastChallengeResult = {
    side, teamAbbr: tm.abbr, callLabel: play.callLabel, ...res,
  };
  if (res.overturned) {
    if (typeof onOverturned === 'function') onOverturned(res);
  } else {
    if (typeof onStands === 'function') onStands(true, res);
  }
  return { challenged: true, ...res };
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function logPbp(session, side, text, type = 'normal') {
  if (session.pbp.length > 260) return;
  session.pbp.unshift({
    id: session.pbp.length + 1,
    q: session.quarter > 4 ? `OT${session.quarter - 4}` : `Q${session.quarter}`,
    clock: fmtClock(session.clock),
    side,
    text,
    type,
    homeScore: session.homeScore,
    awayScore: session.awayScore,
  });
}

function maybeAdaptDefense(session, defSide) {
  const defTeam = defSide === 'home' ? session.homeTeam : session.awayTeam;
  if (!defTeam.gameplan?.adaptiveAI) return;
  const offSide = defSide === 'home' ? 'away' : 'home';
  const offShots = session.shots.filter(s => s.side === offSide);
  const adj = session.dynamicAdjust[defSide];

  // Check hot scorer
  let hottest = null;
  let hotPts = 0;
  for (const id of session.onCourt[offSide]) {
    const line = session.box[offSide][id];
    if (line && line.pts >= 14 && (line.pts > hotPts || line.hotStreak >= 3)) {
      hotPts = line.pts;
      hottest = id;
    }
  }
  if (hottest && (hotPts >= 18 || session.box[offSide][hottest].hotStreak >= 3)) {
    if (adj.doubleTarget !== hottest) {
      adj.doubleTarget = hottest;
      const name = session.pMap[hottest]?.lastName || 'star';
      adj.label = `Blitzing ${name}`;
      logPbp(session, defSide, `${defTeam.name} coach adjusts — sending double-teams to cool off ${name}.`, 'coach');
    }
  } else {
    adj.doubleTarget = null;
  }

  // Check 3PT barrage vs paint domination
  if (offShots.length >= 16) {
    const threes = offShots.filter(s => s.zone === 'c3' || s.zone === 'ab3');
    const threeRate = threes.length / offShots.length;
    const threePct = threes.length > 0 ? threes.filter(s => s.made).length / threes.length : 0;
    const paint = offShots.filter(s => s.zone === 'ra' || s.zone === 'paint');
    const paintPct = paint.length > 0 ? paint.filter(s => s.made).length / paint.length : 0;

    if (threeRate > 0.42 && threePct > 0.36) {
      adj.perimMod = 4.5;
      adj.helpMod = -1.5;
      adj.label = 'Closing out 3PT line';
    } else if (paint.length / offShots.length > 0.48 && paintPct > 0.56) {
      adj.helpMod = 4.5;
      adj.perimMod = -1.2;
      adj.label = 'Packing the paint';
    } else {
      adj.helpMod *= 0.85;
      adj.perimMod *= 0.85;
    }
  }
}

function maybeSubPlayers(session, side, elapsedMin) {
  const team = side === 'home' ? session.homeTeam : session.awayTeam;
  const roster = side === 'home' ? session.homeRoster : session.awayRoster;
  const onIds = session.onCourt[side];
  const box = session.box[side];
  const depth = (team.gameplan?.benchDepth ?? 55) / 100; // 0..1
  const crunch = session.quarter >= 4 && session.clock < 270 && Math.abs(session.homeScore - session.awayScore) <= 10;

  // Recover bench players stamina
  const onSet = new Set(onIds);
  for (const p of roster) {
    const line = box[p.id];
    const effProf = session.pMods?.[p.id]?.effProf ?? 70;
    if (onSet.has(p.id)) {
      line.min += elapsedMin;
      const profCondMod = (effProf - 70) * 0.008;
      const drainRate = Math.max(1.2, 2.0 + ((team.gameplan?.pace ?? 55) / 100) * 1.1 - (hasBadge(p, 'Iron Man') ? 0.5 : 0) - profCondMod);
      line.stamina = Math.max(42, line.stamina - elapsedMin * drainRate);
    } else {
      line.stamina = Math.min(100, line.stamina + elapsedMin * 5.2);
    }
  }

  // Decide substitutions
  const fatigueFloor = crunch ? 56 : 74 - depth * 12;
  for (let i = 0; i < onIds.length; i++) {
    const pid = onIds[i];
    const line = box[pid];
    const p = session.pMap[pid];
    const foulOut = line.pf >= 6 || line.ejected;
    const foulTrouble = !crunch && ((session.quarter === 1 && line.pf >= 2) || (session.quarter === 2 && line.pf >= 3) || (session.quarter === 3 && line.pf >= 4));
    const tired = line.stamina < fatigueFloor && Math.random() < 0.38;
    const overMinutes = !crunch && p.rotation?.targetMin && line.min > p.rotation.targetMin + 3.5 && Math.random() < 0.25;

    if (foulOut || foulTrouble || tired || overMinutes) {
      // Find best bench replacement matching pos or versatile
      let candidates = roster.filter(c => !onSet.has(c.id) && box[c.id].pf < 6 && !box[c.id].ejected && box[c.id].stamina > 70);
      if (candidates.length === 0 && foulOut) {
        candidates = roster.filter(c => !onSet.has(c.id) && box[c.id].pf < 6 && !box[c.id].ejected);
      }
      if (candidates.length === 0) continue;
      candidates.sort((a, b) => {
        const aPosBonus = a.pos === p.pos ? 10 : a.secondaryPos === p.pos ? 5 : 0;
        const bPosBonus = b.pos === p.pos ? 10 : b.secondaryPos === p.pos ? 5 : 0;
        const aTarget = a.rotation?.targetMin ?? 10;
        const bTarget = b.rotation?.targetMin ?? 10;
        const aNeed = (aTarget - box[a.id].min) * 0.6;
        const bNeed = (bTarget - box[b.id].min) * 0.6;
        const aScore = (crunch ? a.ovr * 1.15 : a.ovr * 0.72 + aNeed) + aPosBonus + (box[a.id].stamina - 80) * 0.2;
        const bScore = (crunch ? b.ovr * 1.15 : b.ovr * 0.72 + bNeed) + bPosBonus + (box[b.id].stamina - 80) * 0.2;
        return bScore - aScore;
      });
      const subIn = candidates[0];
      onSet.delete(pid);
      onSet.add(subIn.id);
      onIds[i] = subIn.id;
    }
  }
}

function addPoints(session, side, pts, scorerLine) {
  scorerLine.pts += pts;
  const qIdx = session.quarter - 1;
  if (side === 'home') {
    session.homeScore += pts;
    session.quarterScores.home[qIdx] = (session.quarterScores.home[qIdx] || 0) + pts;
  } else {
    session.awayScore += pts;
    session.quarterScores.away[qIdx] = (session.quarterScores.away[qIdx] || 0) + pts;
  }
  const offSide = side;
  const defSide = side === 'home' ? 'away' : 'home';
  for (const id of session.onCourt[offSide]) session.box[offSide][id].plusMinus += pts;
  for (const id of session.onCourt[defSide]) session.box[defSide][id].plusMinus -= pts;

  // Track scoring run for adaptive timeouts
  if (session.run.side === side) session.run.pts += pts;
  else session.run = { side, pts };

  if (session.run.pts >= 10 && session.timeouts[defSide] > 0 && Math.random() < 0.55) {
    session.timeouts[defSide] -= 1;
    const defTeam = defSide === 'home' ? session.homeTeam : session.awayTeam;
    logPbp(session, defSide, `TIMEOUT ${defTeam.name} — trying to halt a ${session.run.pts}-0 run.`, 'timeout');
    session.run = { side: null, pts: 0 };
    // Light stamina boost from timeout
    for (const id of session.onCourt.home) session.box.home[id].stamina = Math.min(100, session.box.home[id].stamina + 6);
    for (const id of session.onCourt.away) session.box.away[id].stamina = Math.min(100, session.box.away[id].stamina + 6);
    maybeAdaptDefense(session, defSide);
  }
}

export function simPossession(session) {
  if (session.done) return session;

  const offSide = session.possession;
  const defSide = offSide === 'home' ? 'away' : 'home';
  const offTeam = offSide === 'home' ? session.homeTeam : session.awayTeam;
  const defTeam = defSide === 'home' ? session.homeTeam : session.awayTeam;
  const offGP = offTeam.gameplan || {};
  const defGP = defTeam.gameplan || {};
  const defAdj = session.dynamicAdjust[defSide];

  const offPlayers = session.onCourt[offSide].map(id => session.pMap[id]);
  const defPlayers = session.onCourt[defSide].map(id => session.pMap[id]);
  const offBox = session.box[offSide];
  const defBox = session.box[defSide];

  // Helper: weighted probabilistic pick (avoids winner-take-all steal/block/assist concentration)
  const pickWeighted = (list, weightFn) => {
    const weights = list.map(weightFn);
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return list[0];
    let pickR = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      pickR -= weights[i];
      if (pickR <= 0) return list[i];
    }
    return list[list.length - 1];
  };

  // Pace -> possession duration (typical NBA ~14.1s -> ~99.0 poss/48min)
  const paceFactor = ((offGP.pace ?? 58) + (defGP.pace ?? 58)) / 2;
  const baseDur = 16.05 - (paceFactor / 100) * 4.2; // 11.85 .. 16.05
  let possSec = clamp(baseDur + rand(-3.4, 3.4), 5.2, 22.0);
  if (possSec > session.clock) possSec = Math.max(2.0, session.clock);

  const offCulture = session.teamCulture?.[offSide];
  const defCulture = session.teamCulture?.[defSide];
  const homeCourtBonus = offSide === 'home' ? 2.2 : 0;
  const offCoachStick = offCulture?.coachStickiness ?? 1.0;
  const defCoachStick = defCulture?.coachStickiness ?? 1.0;
  const offCoach = ((offTeam.coach?.offRating ?? 78) - 75) * offCoachStick;
  const defCoach = ((defTeam.coach?.defRating ?? 78) - 75) * defCoachStick;

  // Choose primary ball handler / initiator (pass + handle + offIQ + passFreq so elite playmaking bigs like Jokic initiate too)
  const handler = pickWeighted(offPlayers, p => {
    const passT = (p.tendencies?.passFreq ?? 50) * 0.44;
    const step = (p.attrs.firstStep ?? p.attrs.speed) * 0.14;
    return Math.pow(Math.max(8, p.attrs.pass * 0.65 + p.attrs.handle * 0.42 + p.attrs.offIQ * 0.34 + step + passT), 2.25);
  });

  // Choose shooter weighted by best scoring weapons, shot creation, breakout year, hot/cold streaks, ego & contract-year drive
  const shooterPick = pickWeighted(offPlayers, p => {
    const line = offBox[p.id];
    const pm = session.pMods?.[p.id];
    const t = p.tendencies || {};
    const weapons = [p.attrs.three, p.attrs.mid, p.attrs.layup, p.attrs.close, p.attrs.post].sort((a, b) => b - a);
    const topScoring = weapons[0] * 0.56 + weapons[1] * 0.44 + (p.attrs.shotCreation ?? p.attrs.handle) * 0.42 + p.attrs.offIQ * 0.20;
    const topTend = Math.max(t.three ?? 25, t.drive ?? 28, t.post ?? 15, t.mid ?? 18) * 0.32;
    // Heliocentric superstars (Luka, SGA, Jokic, Trae, Ant) don't defer shots just because they also pass well
    const isHelioStar = p.ovr >= 88 && (p.attrs.shotCreation ?? 60) >= 86;
    const isGuardStar = (p.pos === 'PG' || p.pos === 'SG') && p.ovr >= 90;
    const passDefer = isGuardStar ? 1.18 : isHelioStar ? 1.10 : (1.04 - ((t.passFreq ?? 50) / 100) * 0.16);
    const lowCreatePen = (p.attrs.shotCreation ?? 50) < 42 && p.attrs.three < 55 && p.attrs.post < 78 ? 0.58 : 1.0;
    const starBump = Math.pow(Math.max(46, p.ovr) - 44, 1.72);
    const inGameHot = line.hotStreak >= 2 ? 1.24 : line.hotStreak <= -3 ? 0.84 : 1.0;
    const formUsage = 1 + clamp((p.form || 0) * 0.16, -0.14, 0.18)
      + (p.breakout ? (p.breakout.usageBoost || 0.20) : 0)
      - (p.slumpYear ? (p.slumpYear.usageDip || 0.10) : 0);
    const personalityUsage = clamp(1 + (pm?.egoUsageMod || 0) + (pm?.contractUsageMod || 0), 0.85, 1.20);
    const doublePenalty = defAdj.doubleTarget === p.id ? 0.72 : 1.0;
    return Math.max(5, (topScoring + topTend + starBump) * passDefer * lowCreatePen * inGameHot * formUsage * personalityUsage * doublePenalty);
  });
  let shooter = shooterPick;

  let sLine = offBox[shooter.id];
  const hLine = offBox[handler.id];

  // Matchup defender (approx same position)
  const defender = defPlayers.find(d => d.pos === shooter.pos) || pick(defPlayers);
  const dLine = defBox[defender.id];

  // Helper: realistic NBA FT% curve (~78.3% league avg, 91-92% elite, ~60% poor)
  const calcFtPct = (ftAttr, stam = 90) => clamp(0.49 + (ftAttr - 35) * 0.0074 + (stam - 88) * 0.0006, 0.46, 0.93);

  // Guard: if Simcast is waiting on a user Coach's Challenge decision, hold until resolved
  if (session.pendingChallenge) return session;

  // Helper: offers an NBA Coach's Challenge on a close, realistic reviewable play
  // Returns true if possession was paused for interactive user prompt (caller returns immediately).
  const maybeOfferChallenge = (play, onOverturned, onStands) => {
    const side = play?.affectedSide;
    if (!play || !canTeamChallenge(session, side)) {
      onStands(false);
      return false;
    }
    // Interactive Simcast mode: pause and prompt user if it's their team & high-enough leverage/close call
    if (session.interactiveChallengeSide && session.interactiveChallengeSide === side) {
      session.pendingChallenge = { play, onOverturned, onStands };
      return true;
    }
    // AI Coach decision
    if (shouldAIChallenge(session, side, play)) {
      const tm = side === 'home' ? session.homeTeam : session.awayTeam;
      const res = resolveChallengeRules(session, side, play);
      const verdict = res.overturned ? 'OVERTURNED' : 'CALL STANDS';
      const toNote = res.keptTimeout
        ? 'Timeout retained + 2nd challenge earned!'
        : `Timeout charged (${res.timeoutsLeft} left).`;
      logPbp(session, side, `COACH'S CHALLENGE (${tm.abbr}) — ${verdict}! ${res.reason} ${toNote}`, 'coach');
      session.lastChallengeResult = { side, teamAbbr: tm.abbr, callLabel: play.callLabel, ...res };
      if (res.overturned) onOverturned(res);
      else onStands(true, res);
      return false;
    }
    onStands(false);
    return false;
  };

  // Stance definitions for offense & defense
  const offStanceId = session.stances?.[offSide] || 'normal';
  const defStanceId = session.stances?.[defSide] || 'normal';
  const offStance = getStanceDef(offStanceId);
  const defStance = getStanceDef(defStanceId);

  // Heat tick: natural cooling adjusted by both teams' stances + quiet stretch cooling
  const stanceHeatNet = (offStance.heatPerPoss || 0) + (defStance.heatPerPoss || 0);
  const stanceCoolNet = (offStance.coolBonus || 0) + (defStance.coolBonus || 0);
  if (stanceHeatNet > 0.05) bumpSessionHeat(session, stanceHeatNet);
  bumpSessionHeat(session, 0, stanceCoolNet);

  // Veteran leader stepping in to calm Heat down
  const allTenPlayers = [...offPlayers, ...defPlayers];
  const curHeat0 = getSessionHeat(session);
  if (curHeat0 >= 46) {
    const calm = maybeVeteranCalmDown(allTenPlayers, curHeat0);
    if (calm) {
      bumpSessionHeat(session, -calm.coolAmount);
      logPbp(session, offPlayers.includes(calm.leader) ? offSide : defSide, `Veteran leader ${calm.leader.name} steps between players to calm tempers (Heat cooled).`, 'coach');
    } else if (curHeat0 >= 74 && Math.random() < 0.08) {
      // Coach calls a calming timeout to prevent a boil-over
      const toSide = (session.timeouts?.[defSide] || 0) > 2 ? defSide : (session.timeouts?.[offSide] || 0) > 2 ? offSide : null;
      if (toSide) callSessionTimeout(session, toSide);
    }
  }

  const avgFloorLeadership = (sidePlayers) => {
    if (!sidePlayers?.length) return 65;
    const leads = sidePlayers.map(p => ensurePlayerPersonality(p).leadership);
    return Math.max(...leads) * 0.65 + (leads.reduce((a, b) => a + b, 0) / leads.length) * 0.35;
  };

  // Escalation ladder executor (shove / tech / flagrant1 / flagrant2 / scuffle / rare fight)
  const executeEscalation = (inc, culprit, culpritSide, target, targetSide) => {
    if (!inc || !culprit) return false;
    const cBox = culpritSide === 'home' ? session.box.home : session.box.away;
    const tBox = targetSide === 'home' ? session.box.home : session.box.away;
    const oppList = targetSide === 'home' ? (offSide === 'home' ? offPlayers : defPlayers) : (offSide === 'away' ? offPlayers : defPlayers);
    const cLine = cBox[culprit.id];
    if (!cLine || cLine.ejected) return false;

    bumpSessionHeat(session, inc.heatDelta || 6);

    if (inc.kind === 'shove') {
      const verb = pick([
        `gets in ${target?.lastName || 'his defender'}'s face with a sharp staredown`,
        `exchanges shoves and heated trash talk with ${target?.lastName || 'an opponent'}`,
        `barks at ${target?.lastName || 'the bench'} after the whistle — tempers flaring`,
      ]);
      logPbp(session, culpritSide, `CHIPPY! ${culprit.name} ${verb}.`, 'foul');
      return false;
    }

    if (inc.kind === 'tech') {
      cLine.techs = (cLine.techs || 0) + 1;
      const ftTaker = oppList.reduce((b, o) => (o.attrs.ft > b.attrs.ft ? o : b), oppList[0]);
      const ftLine = tBox[ftTaker.id];
      const ftMade = Math.random() < calcFtPct(ftTaker.attrs.ft, ftLine.stamina);
      ftLine.fta += 1;
      if (ftMade) { ftLine.ftm += 1; addPoints(session, targetSide, 1, ftLine); }
      const callingOff = recordCrewInfraction(session.crew, {
        type: 'tech', entityId: culprit.id, entityName: culprit.name, heatSpike: 8,
      });
      const refTag = callingOff ? ` [${callingOff.name}]` : '';
      if (cLine.techs >= 2) {
        cLine.ejected = true;
        recordCrewInfraction(session.crew, {
          officialId: callingOff?.id, type: 'ejection', entityId: culprit.id, entityName: culprit.name, heatSpike: 8,
        });
        logPbp(session, culpritSide, `2ND TECHNICAL FOUL! ${culprit.name} is EJECTED!${refTag} ${ftTaker.lastName} ${ftMade ? 'sinks' : 'misses'} the tech FT.`, 'foul');
      } else {
        logPbp(session, culpritSide, `TECHNICAL FOUL on ${culprit.name}${refTag} — ${ftTaker.lastName} ${ftMade ? 'converts' : 'misses'} the tech FT.`, 'foul');
      }
      return false;
    }

    if (inc.kind === 'scuffle') {
      // Double technicals + bench tension; recorded as drama incident for chemistry/rivalry
      cLine.techs = (cLine.techs || 0) + 1;
      const targetLine = target ? tBox[target.id] : null;
      if (targetLine) targetLine.techs = (targetLine.techs || 0) + 1;
      const callingOff = recordCrewInfraction(session.crew, {
        type: 'tech', entityId: culprit.id, entityName: culprit.name, heatSpike: 10,
      });
      if (cLine.techs >= 2) {
        cLine.ejected = true;
        recordCrewInfraction(session.crew, { officialId: callingOff?.id, type: 'ejection', entityId: culprit.id, entityName: culprit.name, heatSpike: 6 });
      }
      if (targetLine && targetLine.techs >= 2) {
        targetLine.ejected = true;
        recordCrewInfraction(session.crew, { officialId: callingOff?.id, type: 'ejection', entityId: target.id, entityName: target.name, heatSpike: 6 });
      }
      session.dramaIncidents.push({ kind: 'scuffle', side: culpritSide, playerId: culprit.id, oppPlayerId: target?.id || null, quarter: session.quarter, clock: session.clock });
      logPbp(session, culpritSide, `SCUFFLE! ${culprit.name} and ${target?.name || 'opponents'} lock up — officials separate both benches, double technicals assessed!`, 'foul');
      return false;
    }

    if (inc.kind === 'fight') {
      // Rare headline fight: both players ejected, suspensions/fines/leaving-bench handled in commitGameResult
      cLine.techs = (cLine.techs || 0) + 2;
      cLine.ejected = true;
      const targetLine = target ? tBox[target.id] : null;
      if (targetLine) {
        targetLine.techs = (targetLine.techs || 0) + 2;
        targetLine.ejected = true;
      }
      const callingOff = recordCrewInfraction(session.crew, {
        type: 'ejection', entityId: culprit.id, entityName: culprit.name, heatSpike: 15,
      });
      if (target) {
        recordCrewInfraction(session.crew, {
          officialId: callingOff?.id, type: 'ejection', entityId: target.id, entityName: target.name, heatSpike: 5,
        });
      }
      session.dramaIncidents.push({ kind: 'fight', side: culpritSide, playerId: culprit.id, oppPlayerId: target?.id || null, quarter: session.quarter, clock: session.clock });
      logPbp(session, culpritSide, `BRAWL! ${culprit.name} and ${target?.name || 'an opponent'} throw punches! Both players are EJECTED as teammates rush in!`, 'foul');
      return true;
    }

    return false;
  };

  // Arguing technical check at ANY Heat level on a random on-court player
  const preTechHeat = getSessionHeat(session);
  if (allTenPlayers.length > 0) {
    const randActor = pick(allTenPlayers);
    const isOffActor = offPlayers.includes(randActor);
    const randSide = isOffActor ? offSide : defSide;
    const randOppSide = isOffActor ? defSide : offSide;
    const randOppPool = isOffActor ? defPlayers : offPlayers;
    const randOpp = randOppPool.length ? pick(randOppPool) : (isOffActor ? defender : shooter);
    const randTemp = ensurePlayerPersonality(randActor).temperament ?? 50;
    const crewTechThreshold = session.crew?.crewTechThreshold ?? 55;
    const actorStance = isOffActor ? offStance : defStance;
    const argueOdds = 0.0022
      * Math.pow(randTemp / 50, 2)
      * clamp(1.6 - crewTechThreshold * 0.011, 0.6, 1.4)
      * (1 + preTechHeat / 100)
      * (actorStance?.techRiskMult ?? 1.0);
    if (Math.random() < argueOdds) {
      executeEscalation({ kind: 'tech', heatDelta: 5 }, randActor, randSide, randOpp, randOppSide);
    }
  }

  // Escalation ladder ambient check on chippy possessions (Heat >= 40)
  const liveHeat = getSessionHeat(session);
  if (liveHeat >= 40 && Math.random() < 0.085) {
    const actor = Math.random() < 0.5 ? shooter : defender;
    const actorSide = actor.id === shooter.id ? offSide : defSide;
    const opp = actor.id === shooter.id ? defender : shooter;
    const oppS = actorSide === 'home' ? 'away' : 'home';
    const inc = rollHeatEscalation({
      heat: liveHeat,
      player: actor,
      trigger: 'contact',
      floorLeadership: avgFloorLeadership(actorSide === offSide ? offPlayers : defPlayers),
      crew: session.crew,
      stanceId: session.stances?.[actorSide] || 'normal',
    });
    if (inc && inc.kind !== 'flagrant1' && inc.kind !== 'flagrant2') {
      executeEscalation(inc, actor, actorSide, opp, oppS);
    }
  }

  // Late-game intentional foul if trailing team wants to stop clock
  const trailing = (offSide === 'home' ? session.awayScore - session.homeScore : session.homeScore - session.awayScore);
  if (session.quarter >= 4 && session.clock <= 34 && trailing < -2 && trailing >= -9 && Math.random() < 0.72) {
    possSec = Math.min(possSec, rand(2.2, 4.8));
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    const ftPct = calcFtPct(shooter.attrs.ft, sLine.stamina);
    let made = 0;
    for (let f = 0; f < 2; f++) {
      sLine.fta += 1;
      if (Math.random() < ftPct) { sLine.ftm += 1; made++; }
    }
    if (made > 0) addPoints(session, offSide, made, sLine);
    logPbp(session, offSide, `Intentional foul on ${shooter.lastName} — makes ${made}/2 from the stripe.`, 'ft');
    advanceClock(session, possSec, true);
    return session;
  }

  // Transition Take Foul & Clear Path Foul (~1.6% of early/fast possessions)
  if (possSec < 11.2 && Math.random() < 0.022) {
    const isClearPath = Math.random() < 0.20;
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    if (dLine.pf >= 6) logPbp(session, defSide, `${defender.name} fouls out (6 PF)!`, 'foul');
    const shooterFT = isClearPath ? handler : offPlayers.reduce((b, o) => (o.attrs.ft > b.attrs.ft ? o : b), handler);
    const ftLine = offBox[shooterFT.id];
    const ftPct = calcFtPct(shooterFT.attrs.ft, ftLine.stamina);
    const fts = isClearPath ? 2 : 1;
    let made = 0;
    for (let i = 0; i < fts; i++) {
      ftLine.fta += 1;
      if (Math.random() < ftPct) { ftLine.ftm += 1; made++; }
    }
    if (made > 0) addPoints(session, offSide, made, ftLine);
    logPbp(session, defSide, `${isClearPath ? 'CLEAR PATH FOUL' : 'TRANSITION TAKE FOUL'} on ${defender.lastName} — ${shooterFT.lastName} hits ${made}/${fts} FT & retains possession!`, 'ft');
    advanceClock(session, possSec * 0.45, false);
    return session;
  }

  // Turnover check (~12.6% NBA league avg; steals ~7.8/team/game; chemistry & scheme familiarity reduce sloppy TOVs)
  const teamDefPress = (defGP.defPressure ?? 55) / 100;
  const offMove = (offGP.ballMovement ?? 58) / 100;
  const handlerSkill = (handler.attrs.handle * 0.56 + handler.attrs.pass * 0.44) / 100;
  const avgSteal = defPlayers.reduce((s, d) => s + d.attrs.steal * 0.7 + (d.tendencies?.gambleSteal ?? 45) * 0.3, 0) / defPlayers.length / 100;
  const handlerMods = session.pMods?.[handler.id];
  const handlerLimbMatchup = computeSimLimbMatchup(handler, defender, defGP, 'perim');
  const tovProb = clamp(
    0.116 + (teamDefPress - 0.55) * 0.045 + (offMove - 0.55) * 0.012 + (avgSteal - 0.58) * 0.055 - (handlerSkill - 0.70) * 0.095 + (hasBadge(handler, 'Floor General') ? -0.012 : 0) + (handlerMods?.chemTovMod || 0) + handlerLimbMatchup.tovMod,
    0.065, 0.22
  );

  if (Math.random() < tovProb) {
    const culprit = Math.random() < 0.58 ? handler : shooter;
    const isSteal = Math.random() < clamp(0.58 + (avgSteal - 0.55) * 0.18, 0.46, 0.70);
    if (isSteal) {
      offBox[culprit.id].tov += 1;
      const thf = pickWeighted(defPlayers, d => Math.pow(Math.max(12, d.attrs.steal * 0.74 + (d.attrs.hustle ?? 55) * 0.14 + (d.tendencies?.gambleSteal ?? 45) * 0.12), 2.75));
      defBox[thf.id].stl += 1;
      defBox[thf.id].deflections = (defBox[thf.id].deflections || 0) + 1;
      defBox[thf.id].looseBallsRecovered = (defBox[thf.id].looseBallsRecovered || 0) + 1;
      logPbp(session, defSide, `${thf.name} steals it from ${culprit.lastName}!`, 'steal');
      advanceClock(session, possSec, true);
      return session;
    }

    // ~24% of non-steal turnovers are close Out-of-Bounds deflections (reviewable under NBA rules!)
    const isCloseOOB = Math.random() < 0.24;
    if (isCloseOOB && canTeamChallenge(session, offSide)) {
      const refAcc = session.crew?.crewAccuracy ?? 76;
      const missRate = clamp(0.32 - (refAcc - 65) * 0.004, 0.14, 0.36);
      const rTruth = Math.random();
      const truth = rTruth < missRate ? 'wrong' : rTruth < missRate + 0.34 ? 'marginal' : 'correct';
      const play = buildChallengePrompt({
        kind: 'oob',
        affectedSide: offSide,
        callLabel: 'Out of Bounds',
        description: `Close sideline deflection involving ${culprit.name} & ${defender.lastName} — ruled off ${offTeam.abbr}.`,
        truth,
        player: culprit,
        official: session.crew?.members?.[0] || null,
        quarter: session.quarter,
        clock: session.clock,
        scoreDiff: session.homeScore - session.awayScore,
      });
      maybeOfferChallenge(
        play,
        () => {
          logPbp(session, offSide, `REVERSAL! Out-of-bounds overturned — ${offTeam.abbr} retains possession!`, 'coach');
          advanceClock(session, possSec * 0.65, false);
        },
        () => {
          offBox[culprit.id].tov += 1;
          logPbp(session, offSide, `Out of bounds off ${culprit.name} — ${defTeam.abbr} ball.`, 'tov');
          advanceClock(session, possSec, true);
        }
      );
      return session;
    }

    offBox[culprit.id].tov += 1;
    logPbp(session, offSide, `${culprit.name} turns it over.`, 'tov');
    advanceClock(session, possSec, true);
    return session;
  }

  // Non-shooting Reaching / Holding / Blocking Foul (~6.2% of possessions, judged by assigned referee crew)
  const reachDisc = defender.attrs.defDiscipline ?? defender.attrs.defIQ;
  const nonShootFoulProb = clamp(
    0.062 + (teamDefPress - 0.55) * 0.04 + ((defender.tendencies?.gambleSteal ?? 45) - 45) * 0.0006 - (reachDisc - 60) * 0.0007,
    0.032, 0.12
  );
  const nonShootTrueFoul = Math.random() < nonShootFoulProb;
  const nonShootCheck = (nonShootTrueFoul || Math.random() < 0.14)
    ? evaluateContactCall({
        crew: session.crew,
        refMap: session.refMap,
        isTrueFoul: nonShootTrueFoul,
        offPlayer: handler,
        defPlayer: defender,
        offSide,
        quarter: session.quarter,
        clock: session.clock,
        scoreDiff: session.homeScore - session.awayScore,
        crowdNoise: session.gameType === 'playoff' ? 0.95 : 0.65,
      })
    : { called: false };
  if (nonShootCheck.called) {
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    const isReach = Math.random() < 0.62;
    const foulLabel = isReach ? 'Reaching foul' : 'Blocking foul';
    const inBonus = session.teamFouls[defSide] >= 5;
    if (dLine.pf >= 6) logPbp(session, defSide, `${defender.name} fouls out (6 PF)!`, 'foul');
    if (inBonus) {
      const ftPct = calcFtPct(handler.attrs.ft, hLine.stamina);
      let made = 0;
      for (let i = 0; i < 2; i++) {
        hLine.fta += 1;
        if (Math.random() < ftPct) { hLine.ftm += 1; made++; }
      }
      if (made > 0) addPoints(session, offSide, made, hLine);
      logPbp(session, offSide, `${foulLabel} on ${defender.lastName} (BONUS) — ${handler.lastName} hits ${made}/2 FT.`, 'ft');
      advanceClock(session, possSec * 0.7, true);
    } else {
      logPbp(session, defSide, `${foulLabel} on ${defender.lastName} — side out.`, 'foul');
      advanceClock(session, possSec * 0.55, false);
    }
    return session;
  }

  // Non-turnover deflection & loose ball scramble driven by hustle + gambleSteal
  const avgHustle = defPlayers.reduce((s, d) => s + (d.attrs.hustle ?? 60) * 0.6 + (d.tendencies?.gambleSteal ?? 45) * 0.4, 0) / defPlayers.length;
  if (Math.random() < clamp(0.085 + (avgHustle - 55) * 0.0022, 0.06, 0.22)) {
    const defl = pickWeighted(defPlayers, d => Math.pow(Math.max(12, (d.attrs.hustle ?? 60) * 0.5 + d.attrs.steal * 0.3 + (d.tendencies?.gambleSteal ?? 45) * 0.2), 1.4));
    defBox[defl.id].deflections = (defBox[defl.id].deflections || 0) + 1;
    if (Math.random() < 0.52) {
      const rec = pickWeighted(offPlayers, o => Math.pow(Math.max(12, (o.attrs.hustle ?? 60) * 0.65 + (o.tendencies?.crashGlass ?? 45) * 0.35), 1.3));
      offBox[rec.id].looseBallsRecovered = (offBox[rec.id].looseBallsRecovered || 0) + 1;
    }
  }

  // Decide shot zone using shooter tendencies + team gameplan + adaptive defense (targets ~39-41% NBA 3PAR)
  const rawT3 = shooter.attrs.three < 52 ? 0 : shooter.attrs.three < 60 ? Math.min(shooter.tendencies?.three ?? 3, 2) : (shooter.tendencies?.three ?? 30);
  const t3 = rawT3 * (1.18 + ((offGP.threeRate ?? 56) / 100) * 0.96) * (defAdj.perimMod > 2 ? 0.88 : 1.0);
  const tMid = (shooter.tendencies?.mid ?? 20) * (0.52 + (1 - (offGP.threeRate ?? 56) / 100) * 0.36);
  const tRim = (shooter.tendencies?.drive ?? 32) * (0.78 + ((offGP.rimAttack ?? 55) / 100) * 0.64) * (defAdj.helpMod > 2 ? 0.88 : 1.0);
  const tPost = (shooter.tendencies?.post ?? 12) * (0.60 + ((offGP.postFocus ?? 35) / 100) * 1.02);
  const zSum = Math.max(1, t3 + tMid + tRim + tPost);
  const zr = Math.random() * zSum;
  let zone;
  if (zr < t3) zone = Math.random() < 0.25 ? 'c3' : 'ab3';
  else if (zr < t3 + tMid) zone = 'mid';
  else if (zr < t3 + tMid + tPost) zone = Math.random() < 0.42 ? 'ra' : 'paint';
  else zone = Math.random() < 0.70 ? 'ra' : 'paint';

  let isThree = zone === 'c3' || zone === 'ab3';
  let isRim = zone === 'ra' || zone === 'paint';
  let coords = sampleShotCoords(zone);

  // Offensive Foul / Charge check on drives & post-ups (bang-bang block/charge is a classic NBA Coach's Challenge!)
  if (isRim) {
    const chargeProb = clamp(0.018 + ((defender.attrs.defIQ ?? 65) - (shooter.attrs.offIQ ?? 65)) * 0.0004, 0.008, 0.045);
    if (Math.random() < chargeProb) {
      const refAcc = session.crew?.crewAccuracy ?? 76;
      const missRate = clamp(0.36 - (refAcc - 65) * 0.004, 0.16, 0.38);
      const rTruth = Math.random();
      const truth = rTruth < missRate ? 'wrong' : rTruth < missRate + 0.34 ? 'marginal' : 'correct';
      const commitCharge = () => {
        sLine.pf += 1;
        sLine.tov += 1;
        if (sLine.pf >= 6) logPbp(session, offSide, `${shooter.name} fouls out (6 PF)!`, 'foul');
        logPbp(session, defSide, `CHARGE! ${defender.name} takes the charge on ${shooter.lastName} — offensive foul!`, 'tov');
        advanceClock(session, possSec * 0.8, true);
      };
      if (canTeamChallenge(session, offSide)) {
        const play = buildChallengePrompt({
          kind: 'block_charge',
          affectedSide: offSide,
          callLabel: 'Charging Foul',
          description: `Bang-bang collision in the lane — ${shooter.name} called for a charge against ${defender.lastName} (PF #${sLine.pf + 1}).`,
          truth,
          player: shooter,
          official: session.crew?.members?.[0] || null,
          quarter: session.quarter,
          clock: session.clock,
          scoreDiff: session.homeScore - session.awayScore,
          meta: { foulerPf: sLine.pf + 1 },
        });
        maybeOfferChallenge(
          play,
          () => {
            // Reversed from Charge to Defensive Blocking Foul -> 2 FTs!
            dLine.pf += 1;
            session.teamFouls[defSide] += 1;
            const ftPct = calcFtPct(shooter.attrs.ft, sLine.stamina);
            let made = 0;
            for (let i = 0; i < 2; i++) {
              sLine.fta += 1;
              if (Math.random() < ftPct) { sLine.ftm += 1; made++; }
            }
            if (made > 0) addPoints(session, offSide, made, sLine);
            logPbp(session, offSide, `REVERSAL! Charge overturned to BLOCKING FOUL on ${defender.lastName} — ${shooter.name} hits ${made}/2 FT!`, 'ft');
            advanceClock(session, possSec * 0.85, true);
          },
          commitCharge
        );
        return session;
      }
      commitCharge();
      return session;
    }
  }

  // Ball-Screen / Pick-and-Roll Battle: Screen Setting vs Navigation
  let screenLaneMod = 0;
  let screenThreeMod = 0;
  const runScreen = offPlayers.length >= 2 && Math.random() < clamp(0.32 + ((offGP.ballMovement ?? 55) - 55) * 0.002, 0.22, 0.44);
  if (runScreen) {
    const screener = offPlayers
      .filter(p => p.id !== handler.id)
      .reduce((best, p) => {
        const sc = (p.attrs.screenSetting ?? p.attrs.strength) * 0.65 + p.attrs.strength * 0.35;
        return sc > best.s ? { p, s: sc } : best;
      }, { p: offPlayers[0], s: -1 }).p;
    const hDef = defPlayers.find(d => d.pos === handler.pos) || defender;
    const scrLine = offBox[screener.id];
    const scrSet = screener.attrs.screenSetting ?? screener.attrs.strength;

    // Illegal Moving Screen risk
    const illegalProb = clamp(0.018 - (scrSet - 58) * 0.00035 - (screener.attrs.offIQ - 60) * 0.00018, 0.004, 0.032);
    if (Math.random() < illegalProb) {
      scrLine.pf += 1;
      scrLine.tov += 1;
      if (scrLine.pf >= 6) logPbp(session, offSide, `${screener.name} fouls out (6 PF)!`, 'foul');
      logPbp(session, defSide, `ILLEGAL SCREEN! ${screener.name} wasn't set — offensive foul!`, 'tov');
      advanceClock(session, possSec * 0.65, true);
      return session;
    }

    const scrMods = session.pMods?.[screener.id];
    const screenPower = scrSet * 0.60 + screener.attrs.strength * 0.25 + screener.attrs.offIQ * 0.15 + (scrMods?.selflessScreenMod || 0);
    const navPower = (hDef.attrs.screenNav ?? hDef.attrs.perimD) * 0.55 + (hDef.attrs.hipFluidity ?? hDef.attrs.speed) * 0.20 + (hDef.attrs.lateral ?? hDef.attrs.speed) * 0.15 + hDef.attrs.defIQ * 0.10;

    const smartRead = Math.random() < clamp(0.50 + (hDef.attrs.defIQ - 55) * 0.01, 0.38, 0.94);
    const wentOver = handler.attrs.three >= 73 ? smartRead : !smartRead;
    if (wentOver && handler.attrs.three < 65) screenLaneMod += 0.035;
    if (!wentOver && handler.attrs.three >= 73) screenThreeMod += 0.028;

    let beatScreen = navPower >= screenPower + 4;
    if (beatScreen && Math.random() < ((screener.tendencies?.rescreenFreq ?? 45) / 120)) {
      beatScreen = (navPower - 6) >= screenPower;
    }
    if (!beatScreen) {
      screenLaneMod += 0.038;
      screenThreeMod += 0.018;
      if (shooter.id !== handler.id && Math.random() < 0.28) {
        shooter = screener;
        sLine = offBox[shooter.id];
        const pop3 = shooter.attrs.three >= 72 && Math.random() < ((shooter.tendencies?.pickAndPop ?? 30) / 100);
        zone = pop3 ? 'ab3' : 'ra';
        isThree = pop3;
        isRim = !pop3;
        coords = sampleShotCoords(zone);
      }
    }
  }

  // Off-ball Gravity & Spacing: 3PT threats pull defenders out of the paint
  const offBallMates = offPlayers.filter(p => p.id !== shooter.id);
  const avgOffGravity = offBallMates.reduce((s, p) => s + clamp((p.attrs.three - 45) / 45 + (hasBadge(p, 'Deep Range') ? 0.15 : 0), 0, 1.15), 0) / Math.max(1, offBallMates.length);
  const gravityLaneMod = (avgOffGravity - 0.55) * 0.045 + screenLaneMod;

  // Track Drives, POA Matchups, Blow-By %, and Drive-and-Kick (ONLY when handler is the driver so bigs don't lose post/rim shots!)
  let driveKickBonus = 0;
  let forceAssisted = false;
  const driveFreq = (shooter.tendencies?.drive ?? 32) / 100;
  if ((isRim && shooter.id === handler.id) || Math.random() < clamp(0.14 + driveFreq * 0.28, 0.12, 0.42)) {
    hLine.drives = (hLine.drives || 0) + 1;
    dLine.poaMatchups = (dLine.poaMatchups || 0) + 1;
    const offBurst = handler.attrs.handle * 0.32 + handler.attrs.speed * 0.28 + (handler.attrs.firstStep ?? handler.attrs.speed) * 0.40;
    const gamblePenalty = Math.max(0, ((defender.tendencies?.gambleSteal ?? 45) - 55) * 0.16);
    const defContain = (defender.attrs.poaD ?? defender.attrs.perimD) * 0.35
      + (defender.attrs.lateral ?? defender.attrs.speed) * 0.25
      + (defender.attrs.hipFluidity ?? defender.attrs.speed) * 0.20
      + (defender.attrs.defDiscipline ?? defender.attrs.defIQ) * 0.20
      - gamblePenalty;
    const blowByProb = clamp(0.28 + (offBurst - defContain) * 0.0085 + gravityLaneMod, 0.06, 0.68);
    const gotBlowBy = Math.random() < blowByProb;
    if (gotBlowBy) {
      hLine.blowBys = (hLine.blowBys || 0) + 1;
      dLine.blowByAllowed = (dLine.blowByAllowed || 0) + 1;
    }

    // Drive-and-Kick: penetrating ball-handler kicks out to an open shooter (only when handler drove!)
    const kickProb = clamp(0.11 + ((handler.tendencies?.passFreq ?? 50) / 100) * 0.14 + (gotBlowBy ? 0.06 : 0), 0.08, 0.28);
    if (isRim && shooter.id === handler.id && offBallMates.length > 0 && Math.random() < kickProb) {
      const eligibleShooters = offBallMates.filter(m => m.attrs.three >= 68);
      if (eligibleShooters.length > 0) {
        const spotShooter = pickWeighted(eligibleShooters, m => Math.pow(Math.max(10, m.attrs.three - 50), 1.6));
        const isCorner = Math.random() < 0.52;
        if (isCorner) {
          const footRisk = clamp(0.032 - (spotShooter.attrs.offIQ - 65) * 0.0005, 0.01, 0.055);
          if (Math.random() < footRisk) {
            offBox[spotShooter.id].tov += 1;
            logPbp(session, defSide, `OUT OF BOUNDS! ${spotShooter.name} steps on the end line catching ${handler.lastName}'s drive-and-kick!`, 'tov');
            advanceClock(session, possSec * 0.75, true);
            return session;
          }
        }
        shooter = spotShooter;
        sLine = offBox[shooter.id];
        zone = isCorner ? 'c3' : 'ab3';
        isThree = true;
        isRim = false;
        coords = sampleShotCoords(zone);
        driveKickBonus = 0.016;
        forceAssisted = true;
      }
    }
  }

  // Assisted & Potential Assist chance (NBA ~63% assisted FG; boosted by Selflessness extra-pass culture)
  let passer = handler;
  let passerLine = hLine;
  if (shooter.id === handler.id && offPlayers.length > 1) {
    const offBallShot = (isThree && (shooter.tendencies?.pullUp3 ?? 50) < 75) || zone === 'ra';
    if (offBallShot && Math.random() < 0.34) {
      const mates = offPlayers.filter(p => p.id !== shooter.id);
      passer = pickWeighted(mates, p => Math.pow(Math.max(10, p.attrs.pass * 0.65 + p.attrs.offIQ * 0.35), 1.7));
      passerLine = offBox[passer.id];
    }
  }
  const passerMods = session.pMods?.[passer.id];
  const shooterMods = session.pMods?.[shooter.id];
  const pullUpFactor = isThree ? ((shooter.tendencies?.pullUp3 ?? 45) - 45) * 0.0024 : 0;
  const passFreqMod = ((passer.tendencies?.passFreq ?? 50) - 50) * 0.0025;
  const assisted = forceAssisted || (shooter.id !== passer.id && Math.random() < clamp(
    0.58 + offMove * 0.22 + (isThree ? 0.14 : zone === 'ra' ? 0.06 : 0) + (passer.attrs.pass - 68) * 0.0042 + passFreqMod + (passerMods?.selflessPassMod || 0) - pullUpFactor + (defAdj.doubleTarget === passer.id ? 0.14 : 0),
    0.20, 0.90
  ));
  if (assisted) passerLine.potentialAst = (passerLine.potentialAst || 0) + 1;

  // Calculate base make probability calibrated to real NBA shooting splits + form, breakout, clutch competitiveness, contract-year & chemistry
  const fatigueMod = (sLine.stamina - 88) * 0.0011;
  const streakMod = clamp(sLine.hotStreak * 0.011, -0.032, 0.036);
  const formEffMod = clamp((shooter.form || 0) * 0.042, -0.042, 0.045)
    + (shooter.breakout ? (shooter.breakout.effBoost || 0.025) : 0)
    - (shooter.slumpYear ? (shooter.slumpYear.effDip || 0.022) : 0);
  const crunch = session.quarter >= 4 && session.clock < 270 && Math.abs(session.homeScore - session.awayScore) <= 8;
  const clutchMod = crunch
    ? ((hasBadge(shooter, 'Clutch Gene') ? 0.025 : 0) + (shooterMods?.clutchCompMod || 0))
    : 0;
  const personalityEffMod = (shooterMods?.contractEffMod || 0) + (shooterMods?.moraleMod || 0) + (shooterMods?.chemEffMod || 0);
  const assistMod = assisted ? 0.014 + (hasBadge(passer, 'Floor General') ? 0.008 : 0) : 0;
  const creationBonus = !assisted ? ((shooter.attrs.shotCreation ?? shooter.attrs.handle) - 68) * 0.0008 : 0;
  const rimDef = defPlayers.reduce((m, d) => {
    const dSelfless = (session.pMods?.[d.id]?.selflessHelpMod || 0) * 60; // -3..+3 help-defense boost
    const score = (d.attrs.rimContest ?? d.attrs.intD) * 0.45 + d.attrs.intD * 0.30 + d.attrs.block * 0.15 + (d.attrs.helpDef ?? d.attrs.defIQ) * 0.10 + dSelfless;
    return Math.max(m, score);
  }, 55);
  const poa = defender.attrs.poaD ?? defender.attrs.perimD;
  const lat = defender.attrs.lateral ?? defender.attrs.speed;
  const disc = defender.attrs.defDiscipline ?? defender.attrs.defIQ;
  const perimDef = defender.attrs.perimD * 0.35 + poa * 0.22 + lat * 0.10 + defender.attrs.defIQ * 0.15 + disc * 0.18;
  const contestEdge = ((defender.tendencies?.contestFreq ?? 55) - 55) * 0.0004 + (session.pMods?.[defender.id]?.selflessHelpMod || 0) * 0.15;

  let makeProb;
  if (isThree) {
    const base = 0.117 + Math.max(0, shooter.attrs.three - 25) * 0.00402 + (zone === 'c3' ? 0.020 : 0);
    const badge = hasBadge(shooter, 'Deep Range') ? 0.012 : 0;
    const dMod = -((perimDef - 68) * 0.0016) - contestEdge - (defAdj.perimMod * 0.0045) - (hasBadge(defender, 'Clamps') ? 0.012 : 0);
    makeProb = base + badge + dMod + creationBonus + screenThreeMod + driveKickBonus + (homeCourtBonus * 0.003) + (offCoach - defCoach) * 0.0009;
  } else if (zone === 'mid') {
    const base = 0.280 + (shooter.attrs.mid / 100) * 0.202;
    const badge = hasBadge(shooter, 'Mid-Range Maestro') ? 0.020 : 0;
    const dMod = -((perimDef - 68) * 0.0015) - contestEdge;
    makeProb = base + badge + dMod + creationBonus + (offCoach - defCoach) * 0.0008;
  } else if (zone === 'paint') {
    const base = 0.344 + ((shooter.attrs.close * 0.60 + shooter.attrs.post * 0.40) / 100) * 0.240;
    const dMod = -((rimDef - 72) * 0.0018) - (defAdj.helpMod * 0.0045) + gravityLaneMod * 0.35;
    makeProb = base + dMod + (offCoach - defCoach) * 0.0008;
  } else {
    const stepBonus = ((shooter.attrs.firstStep ?? shooter.attrs.speed) - 65) * 0.0005;
    const base = 0.506 + ((shooter.attrs.layup * 0.48 + shooter.attrs.close * 0.52) / 100) * 0.230 + stepBonus;
    const badge = hasBadge(shooter, 'Posterizer') || hasBadge(shooter, 'Lob Threat') ? 0.020 : 0;
    const dMod = -((rimDef - 72) * 0.0020) - (defAdj.helpMod * 0.0055) - (defPlayers.some(d => hasBadge(d, 'Rim Protector')) ? 0.016 : 0) + gravityLaneMod * 0.45;
    makeProb = base + badge + dMod + (offCoach - defCoach) * 0.0009;
  }
  const chipShootMod = getChippinessShootMod(shooter, getSessionHeat(session), defStanceId);
  const stanceDefPenalty = -(defStance.defMod || 0) + (offStance.shootPoise || 0);
  const shootLimbMatchup = computeSimLimbMatchup(shooter, defender, defGP, isRim ? 'rim' : zone);
  makeProb = clamp(makeProb + fatigueMod + streakMod + formEffMod + clutchMod + personalityEffMod + assistMod + chipShootMod + stanceDefPenalty + shootLimbMatchup.shootMod, isThree ? 0.12 : 0.26, isThree ? 0.475 : 0.79);

  // Shooting / Blocking / Hard vs Touch / Flagrant foul check (first decide true foul, then roll ref accuracy/bias!)
  const foulBase = isThree ? 0.018 : zone === 'mid' ? 0.062 : zone === 'paint' ? 0.140 : 0.195;
  const drawMod = ((shooter.attrs.drawFoul ?? 60) - 60) * 0.0011 + ((shooter.tendencies?.foulDraw ?? 45) - 45) * 0.0007;
  const defFoulMod = -((disc - 60) * 0.0009) + ((defender.tendencies?.gambleSteal ?? 45) - 45) * 0.0005 + (defStance.foulMod || 0);
  const foulProb = clamp(foulBase + drawMod + defFoulMod + (teamDefPress - 0.55) * 0.045 + (hasBadge(shooter, 'Posterizer') && !isThree ? 0.025 : 0), 0.012, 0.36);

  const isTrueShootingFoul = Math.random() < foulProb;
  const shootRefCheck = (isTrueShootingFoul || Math.random() < (isRim ? 0.18 : 0.08))
    ? evaluateContactCall({
        crew: session.crew,
        refMap: session.refMap,
        isTrueFoul: isTrueShootingFoul,
        offPlayer: shooter,
        defPlayer: defender,
        offSide,
        quarter: session.quarter,
        clock: session.clock,
        scoreDiff: session.homeScore - session.awayScore,
        crowdNoise: session.gameType === 'playoff' ? 0.95 : 0.65,
      })
    : { called: false };

  if (!shootRefCheck.called && shootRefCheck.isMissed) {
    if (session.quarter >= 4 && Math.abs(session.homeScore - session.awayScore) <= 8 && Math.random() < 0.35) {
      logPbp(session, offSide, `NO-CALL! ${shooter.lastName} lobbies for a whistle after contact with ${defender.lastName} — play continues.`, 'foul');
    }
    const missedInc = rollHeatEscalation({
      heat: getSessionHeat(session),
      player: shooter,
      trigger: 'missed_call',
      floorLeadership: avgFloorLeadership(offPlayers),
      crew: session.crew,
      stanceId: offStanceId,
    });
    if (missedInc && missedInc.kind !== 'flagrant1' && missedInc.kind !== 'flagrant2') {
      executeEscalation(missedInc, shooter, offSide, defender, defSide);
    }
  }

  if (shootRefCheck.called) {
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    const defTemp = session.pMods?.[defender.id]?.tr?.temperament ?? 45;
    const curHeatF = getSessionHeat(session);
    const heatFlagMult = curHeatF >= 80 ? 2.1 : curHeatF >= 60 ? 1.45 : 0.75;
    const isHardFoul = isRim && Math.random() < clamp(0.24 + (teamDefPress - 0.55) * 0.4 + ((defender.attrs.strength - 65) * 0.004) + ((defTemp - 50) * 0.002) + (defStance.hardFoulBonus || 0) + (curHeatF >= 60 ? 0.08 : 0), 0.10, 0.68);
    const isFlagrant = isHardFoul && Math.random() < clamp((0.019 + Math.max(0, defTemp - 55) * 0.0010) * heatFlagMult + (defStanceId === 'message' ? 0.032 : 0), 0.008, 0.16);
    const isFlagrant2 = isFlagrant && Math.random() < clamp((0.12 + Math.max(0, defTemp - 65) * 0.0065) * (curHeatF >= 80 ? 1.85 : curHeatF >= 60 ? 1.15 : 0.55), 0.06, 0.42);
    const madeAndOne = !isFlagrant && Math.random() < (makeProb * (isHardFoul ? 0.12 : 0.58));
    const ftPct = calcFtPct(shooter.attrs.ft, sLine.stamina);
    if (dLine.pf >= 6) logPbp(session, defSide, `${defender.name} fouls out (6 PF)!`, 'foul');

    if (isHardFoul) {
      sLine.stamina = Math.max(35, sLine.stamina - 3.5);
      dLine.stamina = Math.max(35, dLine.stamina - 4.0);
      sLine.hotStreak = Math.min(0, (sLine.hotStreak || 0) - 1);
      bumpSessionHeat(session, 6.5);
      // Victim may react to hard foul based on Heat × Temperament (lowered by floor Leadership)
      const reactInc = rollHeatEscalation({
        heat: getSessionHeat(session),
        player: shooter,
        trigger: 'hard_foul',
        floorLeadership: avgFloorLeadership(offPlayers),
        crew: session.crew,
        stanceId: offStanceId,
      });
      if (reactInc && reactInc.kind !== 'flagrant1' && reactInc.kind !== 'flagrant2') {
        executeEscalation(reactInc, shooter, offSide, defender, defSide);
      }
    } else {
      dLine.stamina = Math.min(100, dLine.stamina + 0.5);
    }

    if (isFlagrant) {
      let made = 0;
      for (let i = 0; i < 2; i++) {
        sLine.fta += 1;
        if (Math.random() < ftPct) { sLine.ftm += 1; made++; }
      }
      if (made > 0) addPoints(session, offSide, made, sLine);
      dLine.flagrantPts = (dLine.flagrantPts || 0) + (isFlagrant2 ? 2 : 1);
      const flOff = recordCrewInfraction(session.crew, {
        officialId: shootRefCheck.official?.id,
        type: 'flagrant',
        entityId: defender.id,
        entityName: defender.name,
        heatSpike: isFlagrant2 ? 18 : 12,
      });
      const flTag = flOff ? ` [${flOff.name}]` : '';
      if (isFlagrant2) {
        dLine.ejected = true;
        recordCrewInfraction(session.crew, {
          officialId: flOff?.id,
          type: 'ejection',
          entityId: defender.id,
          entityName: defender.name,
          heatSpike: 10,
        });
        logPbp(session, defSide, `FLAGRANT 2! ${defender.name} is EJECTED!${flTag} ${shooter.lastName} hits ${made}/2 FT & retains ball.`, 'foul');
      } else {
        logPbp(session, defSide, `FLAGRANT 1 on ${defender.lastName}!${flTag} ${shooter.lastName} hits ${made}/2 FT & retains ball.`, 'foul');
      }
      // Flagrant foul impact injury risk check on the victim
      if (!shooter.injury) {
        const flCheck = checkInjuryRisk({
          player: shooter,
          eventType: 'flagrant_foul',
          isFlagrantFoul: true,
          minutesPlayed: sLine.min || 18,
          currentDay: session.day || 0,
          frequency: session.injuryFrequency || DEFAULT_INJURY_FREQUENCY,
          contactIntensity: isFlagrant2 ? 1.55 : 1.25,
        });
        if (flCheck.triggered) {
          const inj = generateInjuryEvent({
            player: shooter,
            bodyPart: flCheck.bodyPart,
            eventType: 'flagrant_foul',
            currentDay: session.day || 0,
            seasonYear: session.seasonYear || 2026,
            isFlagrantFoul: true,
            inGameOccurred: true,
          });
          applyInjuryToPlayer(shooter, inj);
          if (inj.isKnock && !inj.mustSit) {
            logPbp(session, offSide, `KNOCK: ${shooter.name} shook up (${inj.type}) on the flagrant foul — stays in the game.`, 'foul');
          } else {
            logPbp(session, offSide, `INJURY! ${shooter.name} exits after the flagrant foul (${inj.type} · ${inj.gamesMissedInitial}g).`, 'foul');
          }
        }
      }
      advanceClock(session, possSec * 0.65, false);
      return session;
    }

    const finishShootingFoul = () => {
      if (madeAndOne) {
        sLine.fga += 1; sLine.fgm += 1;
        sLine.andOnes = (sLine.andOnes || 0) + 1;
        sLine.zones[zone][0] += 1; sLine.zones[zone][1] += 1;
        if (isThree) { sLine.tpa += 1; sLine.tpm += 1; }
        const pts = isThree ? 3 : 2;
        addPoints(session, offSide, pts, sLine);
        if (assisted) passerLine.ast += 1;
        session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts });
        sLine.fta += 1;
        const ftMade = Math.random() < ftPct;
        if (ftMade) { sLine.ftm += 1; addPoints(session, offSide, 1, sLine); }
        sLine.hotStreak = Math.max(1, sLine.hotStreak + 1);
        logPbp(session, offSide, `AND-ONE! ${shooter.name} finishes through ${isHardFoul ? 'a hard foul' : 'contact'}${ftMade ? ' and converts the free throw!' : '.'}`, 'make3');
      } else {
        const fts = isThree ? 3 : 2;
        let made = 0;
        for (let i = 0; i < fts; i++) {
          sLine.fta += 1;
          if (Math.random() < ftPct) { sLine.ftm += 1; made++; }
        }
        if (made > 0) addPoints(session, offSide, made, sLine);
        const foulTag = isHardFoul ? 'Hard foul' : (isRim && Math.random() < 0.35 ? 'Blocking foul' : 'Touch shooting foul');
        logPbp(session, offSide, `${foulTag} on ${defender.lastName} — ${shooter.name} (${made}/${fts} FT).`, 'ft');
      }
      advanceClock(session, possSec, true);
    };

    // Close shooting/blocking foul eligible for Coach's Challenge (never obvious: includes phantom, marginal, & disputed true calls)
    const isCloseShootingCall = shootRefCheck.isPhantom || (!isHardFoul && (Math.random() < 0.24 || dLine.pf >= 4 || isThree));
    if (isCloseShootingCall && canTeamChallenge(session, defSide)) {
      const truth = shootRefCheck.isPhantom ? 'wrong' : (Math.random() < 0.58 ? 'marginal' : 'correct');
      const ftsNum = isThree ? 3 : 2;
      const callLbl = isRim ? 'Blocking / Shooting Foul' : isThree ? '3PT Shooting Foul' : 'Shooting Foul';
      const play = buildChallengePrompt({
        kind: 'foul',
        affectedSide: defSide,
        callLabel: callLbl,
        description: `Tight whistle on ${defender.name} (PF #${dLine.pf}) contesting ${shooter.name}'s ${isThree ? '3PT' : isRim ? 'rim' : 'jumper'} attempt (${madeAndOne ? 'And-1' : `${ftsNum} FT`}).`,
        truth,
        player: defender,
        official: shootRefCheck.official || null,
        quarter: session.quarter,
        clock: session.clock,
        scoreDiff: session.homeScore - session.awayScore,
        meta: { foulerPf: dLine.pf, fts: ftsNum, madeAndOne },
      });
      maybeOfferChallenge(
        play,
        () => {
          // Overturned: wipe defender's personal & team foul, cancel FTs!
          dLine.pf = Math.max(0, dLine.pf - 1);
          session.teamFouls[defSide] = Math.max(0, session.teamFouls[defSide] - 1);
          if (madeAndOne) {
            // NBA Rule: basket still counts if shot was made cleanly, but foul & bonus FT are wiped!
            sLine.fga += 1; sLine.fgm += 1;
            sLine.zones[zone][0] += 1; sLine.zones[zone][1] += 1;
            if (isThree) { sLine.tpa += 1; sLine.tpm += 1; }
            const pts = isThree ? 3 : 2;
            addPoints(session, offSide, pts, sLine);
            session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts });
            logPbp(session, defSide, `REVERSAL! Foul on ${defender.lastName} wiped — basket counts, no free throw!`, 'coach');
            advanceClock(session, possSec, true);
          } else {
            // Clean contest -> shot missed / jump ball / defensive possession!
            sLine.fga += 1;
            sLine.zones[zone][1] += 1;
            if (isThree) sLine.tpa += 1;
            logPbp(session, defSide, `REVERSAL! Shooting foul on ${defender.lastName} overturned — clean contest, ${defTeam.abbr} ball!`, 'coach');
            advanceClock(session, possSec, true);
          }
        },
        finishShootingFoul
      );
      return session;
    }

    finishShootingFoul();
    return session;
  }

  // Regular FGA + Defensive FG / Rim Defense tracking
  sLine.fga += 1;
  sLine.zones[zone][1] += 1;
  if (isThree) sLine.tpa += 1;
  const rimProtector = pickWeighted(defPlayers, d => Math.pow(Math.max(10,
    ((d.attrs.rimContest ?? d.attrs.intD) * 0.45 + d.attrs.intD * 0.25 + d.attrs.block * 0.15 + (d.attrs.helpDef ?? d.attrs.defIQ) * 0.15)
    * (0.65 + (d.tendencies?.rimDeterrence ?? 45) / 110)
  ), 1.8));
  const shotDefender = isRim ? rimProtector : defender;
  const shotDefenderLine = defBox[shotDefender.id];
  shotDefenderLine.defFga = (shotDefenderLine.defFga || 0) + 1;
  if (isRim) shotDefenderLine.defRimFga = (shotDefenderLine.defRimFga || 0) + 1;
  if (isThree) shotDefenderLine.def3Fga = (shotDefenderLine.def3Fga || 0) + 1;
  const contestProb = clamp(0.45 + ((shotDefender.tendencies?.contestFreq ?? 55) / 100) * 0.42 + ((shotDefender.attrs.helpDef ?? 60) - 60) * 0.003 + (session.pMods?.[shotDefender.id]?.selflessHelpMod || 0), 0.35, 0.94);
  if (Math.random() < contestProb) shotDefenderLine.contestedShots = (shotDefenderLine.contestedShots || 0) + 1;

  // Block / Close Goaltending check on 2PT shots (probabilistic & steep power curve so Wemby ~3.5 BPG, elite rim protectors ~2.3, wings ~0.6)
  if (!isThree) {
    const blocker = pickWeighted(defPlayers, d => Math.pow(Math.max(6, d.attrs.block * 0.76 + (d.attrs.rimContest ?? d.attrs.intD) * 0.24 + Math.max(0, d.heightIn - 76) * 2.0), 2.85));
    const blkPower = Math.pow(clamp(blocker.attrs.block, 15, 99) / 100, 2.75);
    const heightBoost = Math.max(0, (blocker.heightIn || 78) - 82) * 0.004;
    const blkProb = clamp(blkPower * (zone === 'ra' ? 0.192 : 0.078) + heightBoost + (hasBadge(blocker, 'Rim Protector') ? 0.025 : 0), 0.008, 0.26);
    if (Math.random() < blkProb) {
      // ~8% of rim blocks draw a bang-bang Goaltending whistle (classic NBA Coach's Challenge!)
      const isCloseGoaltend = zone === 'ra' && Math.random() < 0.08;
      if (isCloseGoaltend) {
        const refAcc = session.crew?.crewAccuracy ?? 76;
        const missRate = clamp(0.44 - (refAcc - 65) * 0.004, 0.24, 0.46);
        const rTruth = Math.random();
        const truth = rTruth < missRate ? 'wrong' : rTruth < missRate + 0.32 ? 'marginal' : 'correct';
        const commitGoaltend = () => {
          sLine.fgm += 1;
          sLine.zones[zone][0] += 1;
          addPoints(session, offSide, 2, sLine);
          if (assisted) passerLine.ast += 1;
          session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts: 2 });
          logPbp(session, offSide, `GOALTENDING! ${blocker.name} caught ${shooter.lastName}'s layup on the way down — 2 pts awarded!`, 'make2');
          advanceClock(session, possSec, true);
        };
        if (canTeamChallenge(session, defSide)) {
          const play = buildChallengePrompt({
            kind: 'goaltend',
            affectedSide: defSide,
            callLabel: 'Goaltending Violation',
            description: `Close rim pin by ${blocker.name} on ${shooter.name} — ruled on the downward arc (+2 pts).`,
            truth,
            player: blocker,
            official: session.crew?.members?.[1] || session.crew?.members?.[0] || null,
            quarter: session.quarter,
            clock: session.clock,
            scoreDiff: session.homeScore - session.awayScore,
          });
          maybeOfferChallenge(
            play,
            () => {
              // Overturned: clean block! Wipe 2 pts, award block + defensive rebound!
              defBox[blocker.id].blk += 1;
              sLine.hotStreak = Math.min(-1, sLine.hotStreak - 1);
              session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: false, zone, q: session.quarter, pts: 0 });
              const rb = pickRebounder(defPlayers, false);
              defBox[rb.id].dreb += 1; defBox[rb.id].reb += 1;
              logPbp(session, defSide, `REVERSAL! Goaltending overturned — CLEAN BLOCK by ${blocker.name}, 2 points wiped off the board!`, 'block');
              advanceClock(session, possSec, true);
            },
            commitGoaltend
          );
          return session;
        }
        commitGoaltend();
        return session;
      }

      defBox[blocker.id].blk += 1;
      sLine.hotStreak = Math.min(-1, sLine.hotStreak - 1);
      session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: false, zone, q: session.quarter, pts: 0 });
      logPbp(session, defSide, `${blocker.name} SWATs ${shooter.lastName}'s shot away!`, 'block');
      if (Math.random() < 0.65) {
        const rb = pickRebounder(defPlayers, false);
        defBox[rb.id].dreb += 1; defBox[rb.id].reb += 1;
        advanceClock(session, possSec, true);
      } else {
        const rb = pickRebounder(offPlayers, true);
        offBox[rb.id].oreb += 1; offBox[rb.id].reb += 1;
        advanceClock(session, possSec * 0.65, false);
      }
      return session;
    }
  }

  const made = Math.random() < makeProb;
  if (made) {
    sLine.fgm += 1;
    sLine.zones[zone][0] += 1;
    shotDefenderLine.defFgm = (shotDefenderLine.defFgm || 0) + 1;
    if (isRim) shotDefenderLine.defRimFgm = (shotDefenderLine.defRimFgm || 0) + 1;
    if (isThree) shotDefenderLine.def3Fgm = (shotDefenderLine.def3Fgm || 0) + 1;
    const pts = isThree ? 3 : 2;
    if (isThree) sLine.tpm += 1;
    addPoints(session, offSide, pts, sLine);
    if (assisted) passerLine.ast += 1;
    sLine.hotStreak = Math.max(1, sLine.hotStreak + 1);
    session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts });

    const dunkChance = clamp(((shooter.tendencies?.dunkRate ?? 35) / 100) * 0.72 + (shooter.attrs.vert - 70) * 0.006, 0.04, 0.78);
    const isDunk = zone === 'ra' && shooter.attrs.vert >= 64 && Math.random() < dunkChance;
    if (isDunk) sLine.dunks = (sLine.dunks || 0) + 1;
    const isPoster = isDunk && (hasBadge(shooter, 'Posterizer') || shooter.attrs.vert >= 82) && Math.random() < 0.28;
    const offLead = offSide === 'home' ? (session.homeScore - session.awayScore) : (session.awayScore - session.homeScore);
    const isBlowoutShowboat = session.quarter >= 4 && offLead >= 18 && (isDunk || (isThree && Math.random() < 0.35)) && Math.random() < 0.35;

    const verb = zone === 'c3' ? 'drills a corner three'
      : zone === 'ab3' ? 'buries a deep triple'
      : zone === 'mid' ? 'hits the silky mid-range jumper'
      : zone === 'paint' ? 'floats one home in the paint'
      : (isPoster ? 'POSTERIZES the rim protector' : isDunk ? 'throws down a thunderous dunk' : 'finishes at the rim');
    const astText = assisted ? ` (ast ${passer.lastName})` : '';
    logPbp(session, offSide, `${shooter.name} ${verb}${astText}.`, isThree ? 'make3' : 'make2');

    if (isPoster) {
      bumpSessionHeat(session, 5.5);
      const pInc = rollHeatEscalation({
        heat: getSessionHeat(session),
        player: Math.random() < 0.55 ? shooter : shotDefender,
        trigger: 'poster_dunk',
        floorLeadership: avgFloorLeadership(offPlayers),
        crew: session.crew,
        stanceId: offStanceId,
      });
      if (pInc && pInc.kind !== 'flagrant1' && pInc.kind !== 'flagrant2') {
        executeEscalation(pInc, shooter, offSide, shotDefender, defSide);
      }
    } else if (isBlowoutShowboat) {
      bumpSessionHeat(session, 7.0);
      logPbp(session, offSide, `SHOWBOATING! ${shooter.lastName} taunts the bench up ${offLead} — opponents aren't happy!`, 'foul');
      const sbInc = rollHeatEscalation({
        heat: getSessionHeat(session),
        player: defender,
        trigger: 'showboat',
        floorLeadership: avgFloorLeadership(defPlayers),
        crew: session.crew,
        stanceId: defStanceId,
      });
      if (sbInc && sbInc.kind !== 'flagrant1' && sbInc.kind !== 'flagrant2') {
        executeEscalation(sbInc, defender, defSide, shooter, offSide);
      }
    }

    advanceClock(session, possSec, true);
  } else {
    sLine.hotStreak = Math.min(-1, sLine.hotStreak - 1);
    session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: false, zone, q: session.quarter, pts: 0 });
    // Rebound contest incorporating boxOut + crashGlass tendency + physicality stance bonus
    const offOrbPower = offPlayers.reduce((s, p) => s + p.attrs.orb * 0.7 + (p.attrs.boxOut ?? p.attrs.strength) * 0.15 + (p.tendencies?.crashGlass ?? 45) * 0.15 + (hasBadge(p, 'Glass Cleaner') ? 10 : 0), 0);
    const defDrbPower = defPlayers.reduce((s, p) => s + p.attrs.drb * 0.7 + (p.attrs.boxOut ?? p.attrs.strength) * 0.30 + (hasBadge(p, 'Glass Cleaner') ? 10 : 0), 0);
    const stanceRebShift = (offStance.rebMod || 0) - (defStance.rebMod || 0);
    const orbProb = clamp(0.24 + (offOrbPower - defDrbPower) * 0.0014 + (isThree ? 0.03 : 0) + stanceRebShift, 0.12, 0.40);

    if (Math.random() < orbProb) {
      const rb = pickRebounder(offPlayers, true);
      offBox[rb.id].oreb += 1; offBox[rb.id].reb += 1;
      logPbp(session, offSide, `${shooter.lastName} misses — ${rb.lastName} rips down the offensive board!`, 'reb');
      advanceClock(session, Math.min(possSec, rand(4.5, 11)), false);
    } else {
      const rb = pickRebounder(defPlayers, false);
      defBox[rb.id].dreb += 1; defBox[rb.id].reb += 1;
      advanceClock(session, possSec, true);
    }
  }

  return session;
}

function pickRebounder(players, offensive) {
  const key = offensive ? 'orb' : 'drb';
  const weights = players.map(p => Math.pow(Math.max(15, p.attrs[key] + (hasBadge(p, 'Glass Cleaner') ? 14 : 0) + (p.heightIn - 72) * 1.4), 1.9));
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[0];
}

function advanceClock(session, seconds, flipPoss) {
  const elapsedMin = seconds / 60;
  maybeSubPlayers(session, 'home', elapsedMin);
  maybeSubPlayers(session, 'away', elapsedMin);

  session.clock -= seconds;
  if (flipPoss) session.possession = session.possession === 'home' ? 'away' : 'home';

  if (session.clock <= 0.05) {
    // End of quarter
    if (session.quarter < 4) {
      logPbp(session, 'home', `End of Q${session.quarter}: ${session.awayTeam.abbr} ${session.awayScore}, ${session.homeTeam.abbr} ${session.homeScore}`, 'quarter');
      session.quarter += 1;
      session.clock = 720;
      session.teamFouls = { home: 0, away: 0 };
      session.quarterScores.home.push(0);
      session.quarterScores.away.push(0);
      driftCrewStandard(session.crew);
      // Adaptive coaches review quarter splits
      maybeAdaptDefense(session, 'home');
      maybeAdaptDefense(session, 'away');
    } else if (session.homeScore === session.awayScore) {
      // Overtime!
      session.ot += 1;
      session.quarter += 1;
      session.clock = 300;
      session.teamFouls = { home: 0, away: 0 };
      session.quarterScores.home.push(0);
      session.quarterScores.away.push(0);
      driftCrewStandard(session.crew);
      logPbp(session, 'home', `Overtime ${session.ot} tips off tied at ${session.homeScore}!`, 'quarter');
    } else {
      session.clock = 0;
      session.done = true;
      finalizeSession(session);
    }
  }
}

export function finalizeSession(session) {
  session.done = true;
  // Determine MVP (highest Game Score on winning team)
  const winSide = session.homeScore >= session.awayScore ? 'home' : 'away';
  let bestId = null;
  let bestGmSc = -999;
  for (const [id, line] of Object.entries(session.box[winSide])) {
    const gs = calcGameScore(line);
    if (gs > bestGmSc) {
      bestGmSc = gs;
      bestId = id;
    }
  }
  session.mvpId = bestId;
  return session;
}

export function simToEnd(session) {
  const prevInteractive = session.interactiveChallengeSide;
  session.interactiveChallengeSide = null;
  if (session.pendingChallenge) resolvePendingSimChallenge(session, false);
  let safety = 0;
  while (!session.done && safety < 520) {
    simPossession(session);
    safety++;
  }
  if (!session.done) {
    if (session.homeScore === session.awayScore) session.homeScore += 2;
    finalizeSession(session);
  }
  session.interactiveChallengeSide = prevInteractive;
  return session;
}

export function simQuarter(session) {
  const prevInteractive = session.interactiveChallengeSide;
  session.interactiveChallengeSide = null;
  if (session.pendingChallenge) resolvePendingSimChallenge(session, false);
  const startQ = session.quarter;
  let safety = 0;
  while (!session.done && session.quarter === startQ && safety < 140) {
    simPossession(session);
    safety++;
  }
  session.interactiveChallengeSide = prevInteractive;
  return session;
}

export function simulateGameInstant({ game, homeTeam, awayTeam, allPlayers, referees = null, league = null, excludeRefIds = null }) {
  const session = createGameSession({ game, homeTeam, awayTeam, allPlayers, referees, league, excludeRefIds });
  simToEnd(session);
  return session;
}

// Compute team totals from a game box score side
export function sumBoxSide(sideBox) {
  const tot = {
    pts: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
    fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
  };
  for (const line of Object.values(sideBox)) {
    for (const k of Object.keys(tot)) tot[k] += line[k] || 0;
  }
  return tot;
}

// Commit finished session stats to league teams, players, schedule game, and handle injury ticks
export function commitGameResult(league, game, session, { recordGameOnLeague = true } = {}) {
  const homeTeam = league.teams.find(t => t.id === session.homeTeamId);
  const awayTeam = league.teams.find(t => t.id === session.awayTeamId);
  if (!homeTeam || !awayTeam) return;

  const hTot = sumBoxSide(session.box.home);
  const aTot = sumBoxSide(session.box.away);
  const possEst = Math.round(((hTot.fga + 0.44 * hTot.fta - hTot.oreb + hTot.tov) + (aTot.fga + 0.44 * aTot.fta - aTot.oreb + aTot.tov)) / 2);

  const isPlayoff = game?.type === 'playoff' || game?.type === 'playin';
  const isRegular = game?.type === 'regular';

  // Store compact summary on game object & permanent archive
  let archiveId = null;
  if (game) {
    game.played = true;
    game.homeScore = session.homeScore;
    game.awayScore = session.awayScore;
    game.ot = session.ot;
    game.mvpId = session.mvpId;
    game.quarterScores = session.quarterScores;
    game.boxScore = {
      home: session.box.home,
      away: session.box.away,
    };
    const officiatingSummary = summarizeCrewForArchive(session.crew);
    if (officiatingSummary) game.officiating = officiatingSummary;
    // Keep shots & pbp on user games or recent playoff games to keep IndexedDB nimble
    const userIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
    const isUserGame = userIds.includes(homeTeam.id) || userIds.includes(awayTeam.id);
    if (isUserGame || isPlayoff) {
      game.shots = session.shots;
      game.pbp = session.pbp.slice(0, 120);
    } else {
      game.shots = session.shots.filter((_, i) => i % 2 === 0); // compact sample for league analytics
      game.pbp = null;
    }

    league.gameArchive = league.gameArchive || {};
    archiveId = `${league.seasonYear}_${game.id}`;
    game.archiveId = archiveId;
    league.gameArchive[archiveId] = {
      id: archiveId,
      origId: game.id,
      season: league.seasonYear,
      day: game.day || 0,
      type: game.type || 'regular',
      round: game.round || null,
      homeId: game.homeId,
      awayId: game.awayId,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      ot: session.ot || 0,
      mvpId: session.mvpId,
      quarterScores: session.quarterScores,
      boxScore: game.boxScore,
      officiating: officiatingSummary || null,
    };
  }

  if (!recordGameOnLeague) return;

  if (session.crew) {
    const uIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
    commitCrewStats(league, session.crew, {
      isPlayoff,
      homeTeam,
      awayTeam,
      scoreDiff: session.homeScore - session.awayScore,
      isUserGame: uIds.includes(homeTeam.id) || uIds.includes(awayTeam.id),
    });
  }
  applyDisciplineAndDrama(league, game, session);

  const homeWon = session.homeScore > session.awayScore;

  // Update team season stats & record (regular season only)
  if (isRegular) {
    const applyTeam = (team, won, isHome, myPts, oppPts, myT, oppT) => {
      team.record.wins += won ? 1 : 0;
      team.record.losses += won ? 0 : 1;
      if (isHome) {
        team.record.homeW += won ? 1 : 0;
        team.record.homeL += won ? 0 : 1;
      } else {
        team.record.awayW += won ? 1 : 0;
        team.record.awayL += won ? 0 : 1;
      }
      const other = isHome ? awayTeam : homeTeam;
      if (team.conf === other.conf) {
        team.record.confW += won ? 1 : 0;
        team.record.confL += won ? 0 : 1;
      }
      if (team.div && team.div === other.div) {
        team.record.divW = (team.record.divW || 0) + (won ? 1 : 0);
        team.record.divL = (team.record.divL || 0) + (won ? 0 : 1);
      }
      team.record.streak = won ? (team.record.streak >= 0 ? team.record.streak + 1 : 1) : (team.record.streak <= 0 ? team.record.streak - 1 : -1);
      team.record.last10.push(won ? 'W' : 'L');
      if (team.record.last10.length > 10) team.record.last10.shift();

      const st = team.stats;
      st.gp += 1;
      st.ptsFor += myPts;
      st.ptsAgainst += oppPts;
      st.poss += possEst;
      st.fgm += myT.fgm; st.fga += myT.fga;
      st.tpm += myT.tpm; st.tpa += myT.tpa;
      st.ftm += myT.ftm; st.fta += myT.fta;
      st.oreb += myT.oreb; st.dreb += myT.dreb; st.reb += myT.reb;
      st.ast += myT.ast; st.stl += myT.stl; st.blk += myT.blk;
      st.tov += myT.tov; st.pf += myT.pf;
      st.oppFgm += oppT.fgm; st.oppFga += oppT.fga;
      st.oppTpm += oppT.tpm; st.oppTpa += oppT.tpa;
      st.oppFtm += oppT.ftm; st.oppFta += oppT.fta;
      st.oppOreb += oppT.oreb; st.oppDreb += oppT.dreb; st.oppTov += oppT.tov;
    };

    applyTeam(homeTeam, homeWon, true, session.homeScore, session.awayScore, hTot, aTot);
    applyTeam(awayTeam, !homeWon, false, session.awayScore, session.homeScore, aTot, hTot);
  }

  // Update player season or playoff stats
  const pIndex = new Map(league.players.map(p => [p.id, p]));
  const applySide = (sideBox, sideName) => {
    for (const [pid, gl] of Object.entries(sideBox)) {
      if (gl.min <= 0.1 && gl.fga === 0) continue;
      const p = pIndex.get(pid);
      if (!p) continue;
      const target = isPlayoff ? (p.playoffStats || (p.playoffStats = emptyStatsLine())) : (p.seasonStats || (p.seasonStats = emptyStatsLine()));
      target.gp += 1;
      target.gs += gl.started ? 1 : 0;
      target.min += gl.min;
      target.pts += gl.pts;
      target.oreb += gl.oreb; target.dreb += gl.dreb; target.reb += gl.reb;
      target.ast += gl.ast; target.stl += gl.stl; target.blk += gl.blk;
      target.tov += gl.tov; target.pf += gl.pf;
      target.fgm += gl.fgm; target.fga += gl.fga;
      target.tpm += gl.tpm; target.tpa += gl.tpa;
      target.ftm += gl.ftm; target.fta += gl.fta;
      target.plusMinus += gl.plusMinus;
      for (const tk of ['defFga', 'defFgm', 'defRimFga', 'defRimFgm', 'def3Fga', 'def3Fgm', 'blowByAllowed', 'poaMatchups', 'deflections', 'contestedShots', 'drives', 'blowBys', 'potentialAst', 'looseBallsRecovered', 'andOnes', 'dunks']) {
        target[tk] = (target[tk] || 0) + (gl[tk] || 0);
      }
      if (gl.zones) {
        for (const z of ['ra', 'paint', 'mid', 'c3', 'ab3']) {
          target.zones[z][0] += gl.zones[z][0];
          target.zones[z][1] += gl.zones[z][1];
        }
      }
      // Morale feedback from playing time, winning, and Media Sensitivity in big markets
      const tr = ensurePlayerPersonality(p, league.seasonYear);
      const myTeam = sideName === 'home' ? homeTeam : awayTeam;
      const won = (sideName === 'home' && homeWon) || (sideName === 'away' && !homeWon);
      const mediaAmp = (myTeam.market ?? 68) >= 78 && tr.mediaSensitivity >= 72 ? 1.45 : 1.0;
      p.morale = clamp((p.morale ?? 80) + (won ? 0.65 : -0.55 * mediaAmp), 30, 100);

      // Multi-game Hot & Cold Streak engine (Resilience shortens slumps & boosts bounce-back!)
      if (gl.min >= 10) {
        const gmSc = calcGameScore(gl);
        const fgPct = gl.fga > 0 ? gl.fgm / gl.fga : 0.45;
        const wasCold = (p.form || 0) <= -0.25;
        if ((gmSc >= 26 || (gl.pts >= 32 && fgPct >= 0.54)) && Math.random() < 0.36) {
          p.form = Math.round(rand(0.55, 0.92) * 100) / 100;
          p.formGamesLeft = randInt(4, 7);
          // Bouncing straight back from a cold streak with a monster game logs a Resilience moment
          const hadRecentRes = (p.personalityEvents || []).some(e => e.season === league.seasonYear && e.trait === 'resilience' && (league.currentDay - e.day) < 18);
          if (wasCold && tr.resilience >= 74 && !hadRecentRes && Math.random() < 0.45) {
            revealPlayerTrait(league, p, 'resilience', {
              title: 'Monster Bounce-Back',
              text: `snapped right out of his slump with ${gl.pts} pts (${gl.fgm}/${gl.fga} FG), proving elite mental resilience.`,
              impact: 'positive',
            });
          }
        } else if (gl.fga >= 9 && fgPct <= 0.28 && Math.random() < clamp(0.40 - (tr.resilience - 65) * 0.003 + (tr.mediaSensitivity - 65) * 0.002, 0.22, 0.58)) {
          p.form = -Math.round(rand(0.50, 0.85) * 100) / 100;
          const coldDays = tr.resilience >= 82 ? randInt(1, 3) : tr.resilience <= 45 ? randInt(4, 6) : randInt(3, 5);
          p.formGamesLeft = coldDays;
        } else if ((p.formGamesLeft || 0) > 0) {
          // High resilience accelerates shaking off negative form
          const tick = (p.form || 0) < 0 && tr.resilience >= 80 && Math.random() < 0.45 ? 2 : 1;
          p.formGamesLeft = Math.max(0, p.formGamesLeft - tick);
          if (p.formGamesLeft <= 0) {
            const decayed = Math.round((p.form || 0) * 25) / 100;
            p.form = Math.abs(decayed) < 0.12 ? 0 : decayed;
          }
        } else {
          const r = Math.random();
          if (r < 0.028) {
            p.form = Math.round(rand(0.48, 0.80) * 100) / 100;
            p.formGamesLeft = randInt(3, 6);
          } else if (r > 0.970) {
            p.form = -Math.round(rand(0.46, 0.78) * 100) / 100;
            p.formGamesLeft = tr.resilience >= 82 ? randInt(1, 3) : randInt(3, 5);
          } else {
            const faded = Math.round((p.form || 0) * 65) / 100;
            p.form = Math.abs(faded) < 0.08 ? 0 : faded;
          }
        }

        // Organic in-game character moments (Temperament techs, Clutch Competitiveness, Selfless playmaking)
        const uIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
        const isUserP = uIds.includes(p.teamId);
        const recentTraitEvt = (trait, days = 18) => (p.personalityEvents || []).some(
          e => e.season === league.seasonYear && e.trait === trait && (league.currentDay - e.day) < days,
        );
        if ((gl.techs || 0) >= 1 && (gl.techs >= 2 || !recentTraitEvt('temperament', 12))) {
          revealPlayerTrait(league, p, 'temperament', {
            title: gl.techs >= 2 ? 'Ejected (2 Techs)!' : 'Technical Foul',
            text: gl.techs >= 2
              ? `lost his cool and got tossed with two technical fouls vs ${sideName === 'home' ? awayTeam.abbr : homeTeam.abbr}.`
              : `picked up a technical foul arguing calls vs ${sideName === 'home' ? awayTeam.abbr : homeTeam.abbr}.`,
            impact: 'negative',
            forceNews: gl.techs >= 2 && isUserP,
          });
        }
        const closeGame = Math.abs(session.homeScore - session.awayScore) <= 6;
        if (closeGame && won && gl.pts >= 28 && tr.competitiveness >= 80 && !recentTraitEvt('competitiveness', 20) && Math.random() < (isUserP ? 0.45 : 0.12)) {
          revealPlayerTrait(league, p, 'competitiveness', {
            title: 'Clutch Closer',
            text: `took over in a nail-biter (${gl.pts} pts in a ${Math.abs(session.homeScore - session.awayScore)}-pt win) — unmistakable competitive fire.`,
            impact: 'positive',
          });
        }
        if (gl.ast >= 11 && tr.selflessness >= 80 && !recentTraitEvt('selflessness', 20) && Math.random() < (isUserP ? 0.40 : 0.10)) {
          revealPlayerTrait(league, p, 'selflessness', {
            title: 'Playmaking Spark',
            text: `dished ${gl.ast} assists while constantly swinging the extra pass vs ${sideName === 'home' ? awayTeam.abbr : homeTeam.abbr}.`,
            impact: 'positive',
          });
        }
      }

      // Breakout player in-season skill progression (capped at 2 ticks, strictly honors potential & real attr weights)
      if (isRegular && p.breakout?.season === league.seasonYear && target.gp > 0 && target.gp % 32 === 0 && (p.breakout.growthTicks || 0) < 2 && p.ovr < (p.potential || p.ovr)) {
        const growthKeys = ['three', 'mid', 'layup', 'close', 'shotCreation', 'offIQ', 'drawFoul', 'handle', 'pass'];
        const chosen = [];
        while (chosen.length < 2) {
          const k = pick(growthKeys);
          if (!chosen.includes(k)) chosen.push(k);
        }
        chosen.forEach((k) => {
          if (typeof p.attrs[k] === 'number') {
            p.attrs[k] = clamp(p.attrs[k] + 1, 25, 99);
          }
        });
        const oldOvr = p.ovr;
        const calcOvr = calcOverall(p.attrs, p.pos);
        const capOvr = Math.min(95, p.potential || oldOvr);
        p.ovr = clamp(calcOvr, oldOvr, Math.max(oldOvr, capOvr));
        p.breakout.growthTicks = (p.breakout.growthTicks || 0) + 1;
        const uIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
        if (p.ovr > oldOvr && (p.breakout.growthTicks === 2 || uIds.includes(p.teamId))) {
          league.news.unshift({
            id: nextId('nw'),
            day: league.currentDay,
            cat: 'Breakout',
            text: `${p.name} (${p.teamId}) is having a breakout year — up to ${p.ovr} OVR (${(target.pts / target.gp).toFixed(1)} PPG)!`,
          });
          if (league.news.length > 55) league.news.pop();
        }
      }

      if (archiveId) {
        p.gameLogs = p.gameLogs || [];
        p.gameLogs.push({
          gameId: archiveId,
          season: league.seasonYear,
          day: game?.day || 0,
          type: game?.type || 'regular',
          teamId: sideName === 'home' ? homeTeam.id : awayTeam.id,
          oppId: sideName === 'home' ? awayTeam.id : homeTeam.id,
          isHome: sideName === 'home',
          won,
          teamScore: sideName === 'home' ? session.homeScore : session.awayScore,
          oppScore: sideName === 'home' ? session.awayScore : session.homeScore,
          min: gl.min, pts: gl.pts, reb: gl.reb, oreb: gl.oreb, dreb: gl.dreb,
          ast: gl.ast, stl: gl.stl, blk: gl.blk, tov: gl.tov, pf: gl.pf,
          fgm: gl.fgm, fga: gl.fga, tpm: gl.tpm, tpa: gl.tpa, ftm: gl.ftm, fta: gl.fta,
          plusMinus: gl.plusMinus,
        });
      }
    }

    // Store shot log samples on players (cap 140 shots per player for crisp personal shot charts)
    for (const sh of session.shots) {
      if (sh.side !== sideName) continue;
      const p = pIndex.get(sh.playerId);
      if (!p) continue;
      if (!p.shotLog) p.shotLog = [];
      p.shotLog.push({ x: Math.round(sh.x * 10) / 10, y: Math.round(sh.y * 10) / 10, made: sh.made, zone: sh.zone });
      if (p.shotLog.length > 160) p.shotLog.shift();
    }
  };

  applySide(session.box.home, 'home');
  applySide(session.box.away, 'away');

  // Team Growth: grow schemeFamiliarity based on roster Basketball IQ & Coachability
  for (const [tm, side] of [[homeTeam, 'home'], [awayTeam, 'away']]) {
    const learnRate = session.teamCulture?.[side]?.schemeLearningRate ?? 1.0;
    const curFam = typeof tm.schemeFamiliarity === 'number' ? tm.schemeFamiliarity : 68;
    tm.schemeFamiliarity = clamp(Math.round((curFam + 0.85 * learnRate) * 10) / 10, 20, 100);
    const tc = session.teamCulture?.[side];
    if (tc && typeof tc.chemistry === 'number' && typeof tc.initialChemistry === 'number') {
      const liveChemDelta = Math.round((tc.chemistry - tc.initialChemistry) * 10) / 10;
      if (Math.abs(liveChemDelta) > 0.05) {
        tm.chemistryCarry = clamp(Math.round(((tm.chemistryCarry || 0) + liveChemDelta) * 10) / 10, -12, 12);
      }
    }
    const rosterNow = league.players.filter(p => p.teamId === tm.id);
    tm.chemistry = computeTeamCulture(tm, rosterNow).chemistry;
  }

  // Tick down existing injuries/knocks, suspensions, update fatigue, and run Step 2 realistic injury checks
  const controlledIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
  const injuryFreq = league.settings?.injuryFrequency || DEFAULT_INJURY_FREQUENCY;
  const gameDay = game?.day ?? league.currentDay ?? 1;
  for (const [teamId, sideKey] of [[homeTeam.id, 'home'], [awayTeam.id, 'away']]) {
    const sideBox = session.box[sideKey] || {};
    for (const p of league.players) {
      if (p.teamId !== teamId) continue;
      ensurePlayerInjuryData(p);
      if (p.suspension) {
        p.suspension.gamesLeft -= 1;
        if (p.suspension.gamesLeft <= 0) p.suspension = null;
      }
      const gl = sideBox[p.id];
      const minsPlayed = gl?.min || 0;
      const prevDay = p.lastPlayedDay;
      const daysSince = (typeof prevDay === 'number' && gameDay > prevDay) ? (gameDay - prevDay) : 2;
      const isBackToBack = daysSince === 1;
      const restDays = Math.max(0, daysSince - 1);

      // If injured in-game during live/simcast flagrant foul, keep it and just log news
      if (p.injury) {
        if (p.injury.day === gameDay && p.injury.inGameOccurred) {
          if (controlledIds.includes(teamId) || p.ovr >= 85 || ['moderate', 'major', 'career_altering'].includes(p.injury.severity)) {
            league.news.unshift({
              id: nextId('nw'),
              day: league.currentDay,
              cat: 'Injury',
              text: `${p.name} (${teamId}) diagnosed with ${p.injury.type} [${p.injury.severityLabel}] — out ~${p.injury.gamesLeft} games.`,
            });
            if (league.news.length > 55) league.news.pop();
          }
          continue;
        }
        tickPlayerInjury(p);
        // Rest-day fatigue recovery while sidelined
        updatePlayerFatigue(p, { minutesPlayed: 0, restDays: Math.max(1, restDays), currentDay: prevDay });
      } else if (isRegular) {
        // Recover knock timer or gradual post-injury return ramp if active
        if (p.activeKnock || p.recoveryRamp) tickPlayerInjury(p);
        const inj = checkAndApplySimInjury(p, {
          minutesPlayed: minsPlayed,
          isBackToBack,
          restDays,
          currentDay: gameDay,
          seasonYear: league.seasonYear,
          frequency: injuryFreq,
        });
        if (inj && (controlledIds.includes(teamId) || p.ovr >= 85 || ['major', 'career_altering'].includes(inj.severity))) {
          const msg = inj.isKnock && !inj.mustSit
            ? `${p.name} (${teamId}) picked up a ${inj.type} [${inj.severityLabel}] — expected to play through it.`
            : `${p.name} (${teamId}) sidelined ~${inj.gamesLeft} games with ${inj.type} [${inj.severityLabel}].`;
          league.news.unshift({
            id: nextId('nw'),
            day: league.currentDay,
            cat: 'Injury',
            text: msg,
          });
          if (league.news.length > 55) league.news.pop();
        }
      } else {
        updatePlayerFatigue(p, { minutesPlayed: minsPlayed, isBackToBack, restDays, currentDay: gameDay });
      }
    }
  }
}
