// Advanced basketball analytics, box score metrics, Four Factors, award ladders, scouting, and cap helpers

import { CAP } from './constants.js';

function clamp(v, lo, hi) {
  const n = Number.isFinite(v) ? v : lo;
  return Math.max(lo, Math.min(hi, n));
}

export function safeDiv(a, b, fallback = 0) {
  return b > 0 ? a / b : fallback;
}

export function fmtPct(val, digits = 1) {
  if (!Number.isFinite(val)) return '0.0';
  return (val * 100).toFixed(digits);
}

export function fmtNum(val, digits = 1) {
  if (!Number.isFinite(val)) return '0.0';
  return val.toFixed(digits);
}

export function fmtMoney(millions) {
  if (!Number.isFinite(millions)) return '$0.0M';
  const sign = millions < 0 ? '-' : '';
  return `${sign}$${Math.abs(millions).toFixed(1)}M`;
}

export function fmtHeight(inches) {
  const v = Number(inches) || 78;
  const ft = Math.floor(v / 12);
  const rem = v % 12;
  return `${ft}'${rem}"`;
}

export function ovrClass(ovr) {
  if (ovr >= 90) return 'ovr-elite';
  if (ovr >= 83) return 'ovr-star';
  if (ovr >= 76) return 'ovr-starter';
  if (ovr >= 68) return 'ovr-role';
  return 'ovr-raw';
}

export function getTeamPayroll(players, teamId) {
  return players
    .filter(p => p.teamId === teamId)
    .reduce((sum, p) => sum + (p.contract?.salary || 0), 0);
}

export function getTeamRoster(players, teamId) {
  return players
    .filter(p => p.teamId === teamId)
    .sort((a, b) => (a.rotation?.order ?? 99) - (b.rotation?.order ?? 99) || b.ovr - a.ovr);
}

export function getTeamOverall(players, teamId) {
  const r = getTeamRoster(players, teamId).sort((a, b) => b.ovr - a.ovr);
  if (!r.length) return 60;
  const top8 = r.slice(0, 8);
  const weights = [0.22, 0.18, 0.15, 0.12, 0.11, 0.09, 0.07, 0.06];
  let sum = 0, wsum = 0;
  top8.forEach((p, i) => {
    sum += p.ovr * weights[i];
    wsum += weights[i];
  });
  return Math.round(sum / wsum);
}

// Compute Game Score (Hollinger) for a single game line
export function calcGameScore(s) {
  if (!s) return 0;
  return (
    (s.pts || 0) +
    0.4 * (s.fgm || 0) -
    0.7 * (s.fga || 0) -
    0.4 * ((s.fta || 0) - (s.ftm || 0)) +
    0.7 * (s.oreb || 0) +
    0.3 * (s.dreb || 0) +
    (s.stl || 0) +
    0.7 * (s.ast || 0) +
    0.7 * (s.blk || 0) -
    0.4 * (s.pf || 0) -
    (s.tov || 0)
  );
}

export function calcSeasonDerived(rawStats, teamStats = null) {
  const s = rawStats || {};
  const gp = Math.max(0, s.gp || 0);
  const min = s.min || 0;
  const pts = s.pts || 0;
  const fgm = s.fgm || 0;
  const fga = s.fga || 0;
  const tpm = s.tpm || 0;
  const tpa = s.tpa || 0;
  const ftm = s.ftm || 0;
  const fta = s.fta || 0;
  const oreb = s.oreb || 0;
  const dreb = s.dreb || 0;
  const reb = s.reb ?? (oreb + dreb);
  const ast = s.ast || 0;
  const stl = s.stl || 0;
  const blk = s.blk || 0;
  const tov = s.tov || 0;
  const pf = s.pf || 0;
  const plusMinus = s.plusMinus || 0;

  const fgPct = safeDiv(fgm, fga);
  const tpPct = safeDiv(tpm, tpa);
  const ftPct = safeDiv(ftm, fta);
  const tsa = fga + 0.44 * fta;
  const tsPct = safeDiv(pts, 2 * tsa);
  const efgPct = safeDiv(fgm + 0.5 * tpm, fga);
  const tpar = safeDiv(tpa, fga);
  const ftr = safeDiv(fta, fga);
  const tovPct = safeDiv(tov, fga + 0.44 * fta + tov);
  const astTo = safeDiv(ast, Math.max(0.5, tov));

  const teamMin = teamStats ? Math.max(1, (teamStats.gp || 0) * 240) : Math.max(min * 5, 1);
  const teamPlays = teamStats ? Math.max(1, (teamStats.fga || 0) + 0.44 * (teamStats.fta || 0) + (teamStats.tov || 0)) : Math.max(1, (fga + 0.44 * fta + tov) * 5);
  const teamFgm = teamStats ? (teamStats.fgm || 0) : Math.max(1, fgm * 5);
  const teamReb = teamStats ? ((teamStats.oreb || 0) + (teamStats.dreb || 0)) : Math.max(1, reb * 5);
  const oppReb = teamStats ? ((teamStats.oppOreb || 0) + (teamStats.oppDreb || 0)) : teamReb;
  const oppFga = teamStats ? Math.max(1, (teamStats.oppFga || 0) - (teamStats.oppTpa || 0)) : Math.max(1, teamPlays * 0.55);
  const oppPoss = teamStats ? Math.max(1, teamStats.poss || 0) : Math.max(1, teamPlays);

  // Usage %
  const usgPct = min > 0
    ? safeDiv(100 * (fga + 0.44 * fta + tov) * (teamMin / 5), min * teamPlays) / 100
    : 0;
  // Assist %
  const astDenom = (min / (teamMin / 5)) * teamFgm - fgm;
  const astPct = astDenom > 0.5 ? Math.min(0.65, Math.max(0, safeDiv(ast, astDenom))) : 0;
  // Rebound percentages
  const orbPct = min > 0 && teamStats ? Math.min(0.32, safeDiv(oreb * (teamMin / 5), min * Math.max(1, (teamStats.oreb || 0) + (teamStats.oppDreb || 0)))) : 0;
  const drbPct = min > 0 && teamStats ? Math.min(0.45, safeDiv(dreb * (teamMin / 5), min * Math.max(1, (teamStats.dreb || 0) + (teamStats.oppOreb || 0)))) : 0;
  const trbPct = min > 0 ? Math.min(0.35, safeDiv(reb * (teamMin / 5), min * Math.max(1, teamReb + oppReb))) : 0;
  // Block % & Steal %
  const blkPct = min > 0 ? Math.min(0.18, safeDiv(blk * (teamMin / 5), min * oppFga)) : 0;
  const stlPct = min > 0 ? Math.min(0.08, safeDiv(stl * (teamMin / 5), min * oppPoss)) : 0;

  // Hollinger Game Score per game -> scaled PER approximation (league avg = 15.0)
  const gmSc = gp > 0 ? calcGameScore(s) / gp : 0;
  const mpg = gp > 0 ? min / gp : 0;
  const per = mpg > 2 ? Math.max(0, (gmSc / mpg) * 34.5 * 0.65 + 7.5 + (tsPct - 0.56) * 20) : 0;

  // OBPM & DBPM (Basketball-Reference style split)
  const obpm = mpg > 4
    ? (tsPct - 0.565) * 26 +
      (astPct - 0.14) * 14 +
      (orbPct - 0.05) * 20 -
      (tovPct - 0.13) * 22 +
      (usgPct - 0.20) * 6.5
    : 0;
  const dbpm = mpg > 4
    ? (stlPct - 0.015) * 135 +
      (blkPct - 0.018) * 65 +
      (drbPct - 0.15) * 10 -
      safeDiv(pf, Math.max(1, min)) * 12 +
      0.2
    : 0;
  const bpm = obpm + dbpm;

  // VORP & Win Shares estimate
  const possPlayed = min * safeDiv(oppPoss, teamMin, 100 / 240);
  const vorp = gp > 0 ? ((bpm - (-2.0)) * (min / Math.max(1, teamMin))) * (teamStats ? (teamStats.gp || 0) / 82 : gp / 82) : 0;
  const ws = gp > 0 ? Math.max(-2, ((bpm + 3.2) * (min / 2400)) * 2.2) : 0;
  const ortgInd = possPlayed > 0 ? 108 + obpm * 1.65 + (tsPct - 0.56) * 30 : 0;

  // Per game averages
  const ppg = safeDiv(pts, gp);
  const rpg = safeDiv(reb, gp);
  const apg = safeDiv(ast, gp);
  const spg = safeDiv(stl, gp);
  const bpg = safeDiv(blk, gp);
  const tpg = safeDiv(tov, gp);
  const fpg = safeDiv(pf, gp);
  const pmPg = safeDiv(plusMinus, gp);

  // Defensive & Hustle Tracking derived stats (season-long)
  const defFgPct = safeDiv(s.defFgm || 0, s.defFga || 0);
  const defRimFgPct = safeDiv(s.defRimFgm || 0, s.defRimFga || 0);
  const def3pPct = safeDiv(s.def3Fgm || 0, s.def3Fga || 0);
  const rimDefPg = safeDiv(s.defRimFga || 0, gp);
  const defFgaPg = safeDiv(s.defFga || 0, gp);
  const blowByPct = safeDiv(s.blowByAllowed || 0, s.poaMatchups || 0);
  const offBlowByPct = safeDiv(s.blowBys || 0, s.drives || 0);
  const deflPg = safeDiv(s.deflections || 0, gp);
  const contestPg = safeDiv(s.contestedShots || 0, gp);
  const drivesPg = safeDiv(s.drives || 0, gp);
  const potAstPg = safeDiv(s.potentialAst || 0, gp);
  const loosePg = safeDiv(s.looseBallsRecovered || 0, gp);

  return {
    gp, mpg, ppg, rpg, apg, spg, bpg, tpg, fpg, pmPg,
    fgPct, tpPct, ftPct, tsPct, efgPct, tpar, ftr, tovPct, astTo,
    usgPct, astPct, orbPct, drbPct, trbPct, blkPct, stlPct,
    gmSc, per, obpm, dbpm, bpm, vorp, ws, ortgInd,
    defFgPct, defRimFgPct, def3pPct, rimDefPg, defFgaPg,
    blowByPct, offBlowByPct, deflPg, contestPg, drivesPg, potAstPg, loosePg,
  };
}

// Single-game Basketball-Reference Advanced Box Score line (including OBPM & DBPM)
export function calcGameAdvancedLine(rawLine, rawTeamTot, rawOppTot, teamMin = 240, poss = 98) {
  const line = rawLine || {};
  const teamTot = rawTeamTot || {};
  const oppTot = rawOppTot || {};

  const min = Math.max(0.1, line.min || 0);
  const pts = line.pts || 0;
  const fgm = line.fgm || 0;
  const fga = line.fga || 0;
  const tpm = line.tpm || 0;
  const tpa = line.tpa || 0;
  const ftm = line.ftm || 0;
  const fta = line.fta || 0;
  const oreb = line.oreb || 0;
  const dreb = line.dreb || 0;
  const reb = line.reb ?? (oreb + dreb);
  const ast = line.ast || 0;
  const stl = line.stl || 0;
  const blk = line.blk || 0;
  const tov = line.tov || 0;
  const pf = line.pf || 0;

  const fgPct = safeDiv(fgm, fga);
  const tpPct = safeDiv(tpm, tpa);
  const ftPct = safeDiv(ftm, fta);
  const tsa = fga + 0.44 * fta;
  const tsPct = safeDiv(pts, 2 * tsa);
  const efgPct = safeDiv(fgm + 0.5 * tpm, fga);
  const tpar = safeDiv(tpa, fga);
  const ftr = safeDiv(fta, fga);
  const tovPct = safeDiv(tov, fga + 0.44 * fta + tov);

  const tmMin5 = Math.max(48, (teamMin || 240) / 5);
  const teamPlays = Math.max(1, (teamTot.fga || 0) + 0.44 * (teamTot.fta || 0) + (teamTot.tov || 0));
  const usgPct = Math.min(0.65, safeDiv((fga + 0.44 * fta + tov) * tmMin5, min * teamPlays));
  const astDen = (min / tmMin5) * Math.max(1, teamTot.fgm || 0) - fgm;
  const astPct = astDen > 0.4 ? Math.min(0.75, Math.max(0, safeDiv(ast, astDen))) : 0;
  const orbPct = Math.min(0.45, safeDiv(oreb * tmMin5, min * Math.max(1, (teamTot.oreb || 0) + (oppTot.dreb || 0))));
  const drbPct = Math.min(0.55, safeDiv(dreb * tmMin5, min * Math.max(1, (teamTot.dreb || 0) + (oppTot.oreb || 0))));
  const trbPct = Math.min(0.45, safeDiv(reb * tmMin5, min * Math.max(1, (teamTot.reb || 0) + (oppTot.reb || 0))));
  const stlPct = Math.min(0.15, safeDiv(stl * tmMin5, min * Math.max(1, poss || 98)));
  const blkPct = Math.min(0.25, safeDiv(blk * tmMin5, min * Math.max(1, (oppTot.fga || 0) - (oppTot.tpa || 0))));

  const obpm = min >= 2
    ? (tsPct - 0.565) * 26 + (astPct - 0.14) * 14 + (orbPct - 0.05) * 20 - (tovPct - 0.13) * 22 + (usgPct - 0.20) * 6.5
    : 0;
  const dbpm = min >= 2
    ? (stlPct - 0.015) * 135 + (blkPct - 0.018) * 65 + (drbPct - 0.15) * 10 - safeDiv(pf, min) * 12 + 0.2
    : 0;
  const bpm = obpm + dbpm;

  const teamOrtg = safeDiv((teamTot.pts || 0) * 100, Math.max(1, poss || 98));
  const teamDrtg = safeDiv((oppTot.pts || 0) * 100, Math.max(1, poss || 98));
  const ortg = Math.round(clamp(teamOrtg + obpm * 1.45 + (tsPct - 0.56) * 25, 45, 185));
  const drtg = Math.round(clamp(teamDrtg - dbpm * 1.45, 55, 165));

  return {
    fgPct, tpPct, ftPct, tsPct, efgPct, tpar, ftr, tovPct,
    orbPct, drbPct, trbPct, astPct, stlPct, blkPct, usgPct,
    ortg, drtg, obpm, dbpm, bpm,
    gmSc: calcGameScore(line),
  };
}

export function calcTeamDerived(team) {
  const s = team.stats || {};
  const gp = Math.max(0, s.gp || 0);
  const poss = Math.max(1, s.poss || 0);
  const ppg = safeDiv(s.ptsFor, gp);
  const oppPpg = safeDiv(s.ptsAgainst, gp);
  const pace = gp > 0 ? poss / gp : 99;
  const ortg = gp > 0 ? (s.ptsFor / poss) * 100 : 112;
  const drtg = gp > 0 ? (s.ptsAgainst / poss) * 100 : 112;
  const netRtg = ortg - drtg;
  const fgPct = safeDiv(s.fgm, s.fga);
  const tpPct = safeDiv(s.tpm, s.tpa);
  const ftPct = safeDiv(s.ftm, s.fta);
  const tsPct = safeDiv(s.ptsFor, 2 * (s.fga + 0.44 * s.fta));
  const efgPct = safeDiv(s.fgm + 0.5 * s.tpm, s.fga);
  const tovPct = safeDiv(s.tov, s.fga + 0.44 * s.fta + s.tov);
  const orbPct = safeDiv(s.oreb, s.oreb + s.oppDreb);
  const drbPct = safeDiv(s.dreb, s.dreb + s.oppOreb);
  const ftRate = safeDiv(s.ftm, s.fga);
  const oppEfgPct = safeDiv(s.oppFgm + 0.5 * s.oppTpm, s.oppFga);
  const oppTovPct = safeDiv(s.oppTov, s.oppFga + 0.44 * s.oppFta + s.oppTov);
  const oppFtRate = safeDiv(s.oppFtm, s.oppFga);
  const tpar = safeDiv(s.tpa, s.fga);

  // Pythagorean expected wins (NBA exponent 13.91)
  const expWinPct = gp > 0 && s.ptsFor > 0 && s.ptsAgainst > 0
    ? Math.pow(s.ptsFor, 13.91) / (Math.pow(s.ptsFor, 13.91) + Math.pow(s.ptsAgainst, 13.91))
    : 0.5;
  const expWins = expWinPct * gp;

  const w = team.record?.wins || 0;
  const l = team.record?.losses || 0;
  const winPct = safeDiv(w, w + l);

  return {
    gp, w, l, winPct, ppg, oppPpg, diff: ppg - oppPpg,
    pace, ortg, drtg, netRtg, fgPct, tpPct, ftPct, tsPct,
    efgPct, tovPct, orbPct, drbPct, ftRate, tpar,
    oppEfgPct, oppTovPct, oppFtRate, expWins,
  };
}

export function calcAwardLadders(league) {
  const teamMap = new Map(league.teams.map(t => [t.id, t]));
  const active = league.players.filter(p => p.teamId && p.seasonStats.gp >= Math.min(10, Math.max(1, Math.floor((league.currentDay || 1) / 3))));

  const scored = active.map(p => {
    const team = teamMap.get(p.teamId);
    const d = calcSeasonDerived(p.seasonStats, team?.stats);
    const td = team ? calcTeamDerived(team) : { winPct: 0.5 };
    const mvp = d.ppg * 1.15 + d.rpg * 0.72 + d.apg * 1.25 + d.spg * 1.8 + d.bpg * 1.5 - d.tpg * 0.9 + d.per * 0.8 + td.winPct * 26 + (d.tsPct - 0.55) * 32;
    const dpoy = d.bpg * 5.2 + d.spg * 4.4 + d.drbPct * 32 + p.attrs.intD * 0.14 + p.attrs.perimD * 0.14 - (td.drtg ? (td.drtg - 110) * 0.85 : 0) + td.winPct * 12;
    const roy = p.draftYear === league.seasonYear ? (d.ppg * 1.4 + d.rpg * 0.9 + d.apg * 1.3 + d.per * 0.6 + d.spg * 1.5 + d.bpg * 1.2) : -999;
    const isBench = !p.rotation?.isStarter || (p.seasonStats.gs / Math.max(1, p.seasonStats.gp)) < 0.45;
    const smoy = isBench ? (d.ppg * 1.45 + d.rpg * 0.8 + d.apg * 1.1 + d.per * 0.55 + td.winPct * 10) : -999;
    const prev = p.careerStats?.length ? p.careerStats[p.careerStats.length - 1] : null;
    const prevPpg = prev && prev.gp > 5 ? prev.pts / prev.gp : Math.max(4, d.ppg - 1);
    const mip = prev ? ((d.ppg - prevPpg) * 2.2 + (d.tsPct - 0.54) * 18 + td.winPct * 8) : (p.age <= 24 ? d.ppg * 0.5 + d.per * 0.4 : -999);
    const allNba = mvp * 0.82 + d.bpm * 1.6;
    return { player: p, team, d, mvp, dpoy, roy, smoy, mip, allNba };
  });

  const top = (key, n = 5) => scored.filter(x => x[key] > -500).sort((a, b) => b[key] - a[key]).slice(0, n);
  return {
    mvp: top('mvp', 6),
    dpoy: top('dpoy', 6),
    roy: top('roy', 6),
    smoy: top('smoy', 6),
    mip: top('mip', 6),
    allNba: top('allNba', 15),
  };
}

// Trade valuation model used by AI GMs & Trade Finder
export function calcPlayerTradeValue(player, teamStatus = 'Balanced') {
  const ovr = player.ovr;
  const age = player.age;
  const pot = player.potential;
  const sal = player.contract?.salary || 0;
  const yrs = player.contract?.yearsLeft || 1;

  // Base exponential talent value
  let val = Math.pow(Math.max(0, ovr - 58), 1.82) * 0.9;
  // Upside for young players
  if (age <= 24) {
    val += (pot - ovr) * (teamStatus === 'Rebuilder' ? 6.2 : 3.6);
    val += (25 - age) * (teamStatus === 'Rebuilder' ? 14 : 6);
  }
  // Veteran discount for rebuilders
  if (age >= 31) {
    val *= teamStatus === 'Contender' ? 0.94 : 0.72;
  }
  // Surplus contract value (rookie/bargain vs overpay)
  const expectedSal = ovr >= 88 ? 42 : ovr >= 82 ? 25 : ovr >= 76 ? 12 : 4;
  const surplus = expectedSal - sal;
  val += surplus * (yrs >= 2 ? 2.4 : 1.1);
  if (sal > 32 && ovr < 81) val -= (sal - 24) * 5.0; // bad contract penalty
  if (player.injury && player.injury.gamesLeft > 15) val *= 0.85;
  return Math.max(8, Math.round(val));
}

export function calcPickTradeValue(pick, teams, seasonYear) {
  const orig = teams.find(t => t.id === pick.originalTeamId);
  const w = orig?.record?.wins || 0;
  const l = orig?.record?.losses || 0;
  const wp = w + l > 0 ? w / (w + l) : (orig?.tier === 'contender' ? 0.65 : orig?.tier === 'playoff' ? 0.54 : orig?.tier === 'bubble' ? 0.48 : 0.32);
  const yrsOut = Math.max(0, pick.year - seasonYear);
  const discount = Math.pow(0.87, yrsOut);
  if (pick.round === 1) {
    const base = 100 + (1 - wp) * 320;
    return Math.round(base * discount);
  }
  return Math.round((32 + (1 - wp) * 44) * discount);
}

// Scouting fog-of-war helper for draft prospects
export function getScoutedProspectView(prospect) {
  const lvl = prospect.scoutLevel || 1;
  const spread = Math.max(0, (5 - lvl) * 0.25); // 1.0 -> 0.0
  const estOvr = Math.round(prospect.ovr + (prospect.scoutedOvrOffset || 0) * spread);
  const estPot = Math.round(prospect.potential + (prospect.scoutedPotOffset || 0) * spread);
  const errOvr = Math.round((5 - lvl) * 1.8);
  const errPot = Math.round((5 - lvl) * 2.5);
  return {
    lvl,
    estOvr: Math.max(50, Math.min(99, estOvr)),
    estPot: Math.max(55, Math.min(99, estPot)),
    ovrRange: errOvr > 0 ? `${Math.max(48, estOvr - errOvr)}–${Math.min(99, estOvr + errOvr)}` : `${prospect.ovr}`,
    potRange: errPot > 0 ? `${Math.max(52, estPot - errPot)}–${Math.min(99, estPot + errPot)}` : `${prospect.potential}`,
    exact: lvl >= 4,
  };
}

export function getCapStatusLabel(payroll) {
  if (payroll >= CAP.SECOND_APRON) return { label: '2nd Apron', cls: 'tag-loss' };
  if (payroll >= CAP.FIRST_APRON) return { label: '1st Apron', cls: 'tag-loss' };
  if (payroll >= CAP.LUXURY_TAX) return { label: 'Luxury Tax', cls: 'tag-gold' };
  if (payroll >= CAP.SALARY_CAP) return { label: 'Over Cap', cls: 'tag-info' };
  return { label: 'Cap Space', cls: 'tag-win' };
}

// Adaptive AI coaching scout report: inspects recent opponent & team stats to advise counters
export function buildAdaptiveReport(team, oppTeam, teamPlayers, oppPlayers) {
  const td = calcTeamDerived(team);
  const od = oppTeam ? calcTeamDerived(oppTeam) : null;
  const notes = [];
  const rec = {};

  if (od && od.gp >= 3) {
    if (od.tpar > 0.41) {
      notes.push(`${oppTeam.name} launch ${(od.tpar * 100).toFixed(1)}% of shots from three. Tighten perimeter switching and lower paint packing.`);
      rec.defScheme = 'Perimeter Lock';
      rec.switchRate = 76;
      rec.helpDefense = 42;
    } else if (od.tpar < 0.30) {
      notes.push(`${oppTeam.name} attack the paint relentlessly (${(od.tpar * 100).toFixed(1)}% 3PA rate). Pack the paint and contest at the rim.`);
      rec.defScheme = 'Pack the Paint';
      rec.helpDefense = 84;
    }
    if (od.pace >= 102) {
      notes.push(`High-tempo opponent (${od.pace.toFixed(1)} pace). Control transition defense and slow possessions to protect legs.`);
    }
    if (od.drtg > 115.5) {
      notes.push(`Vulnerable defense (${od.drtg.toFixed(1)} DRtg). Increase rim pressure and keep ball movement crisp to exploit rotations.`);
      rec.rimAttack = 72;
      rec.ballMovement = 72;
    } else if (od.drtg < 109.5) {
      notes.push(`Elite half-court defense (${od.drtg.toFixed(1)} DRtg). Push early offense before they get set.`);
      rec.transitionPush = 78;
      rec.pace = Math.max(66, team.gameplan.pace);
    }
  }

  // Own team strengths/weaknesses
  const best3 = [...teamPlayers].sort((a, b) => b.attrs.three - a.attrs.three).slice(0, 3);
  const avg3 = best3.reduce((s, p) => s + p.attrs.three, 0) / Math.max(1, best3.length);
  if (avg3 >= 83 && team.gameplan.threeRate < 62) {
    notes.push(`Your top shooters average ${avg3.toFixed(0)} 3PT rating. Raising 3PT Volume unlocks higher expected value.`);
    rec.threeRate = 72;
  }

  if (td.gp >= 3 && td.tovPct > 0.145) {
    notes.push(`Turnover rate is elevated at ${(td.tovPct * 100).toFixed(1)}%. Consider dialing back pace or isolating your lead handler.`);
  }
  if (td.gp >= 3 && td.orbPct > 0.27) {
    notes.push(`Crashing the glass well (${(td.orbPct * 100).toFixed(1)}% ORB%). Second-chance points are fueling your offense.`);
  }

  if (notes.length === 0) {
    notes.push(`Balanced matchup profile. Adaptive AI will monitor hot hands, foul trouble, and shot zones every quarter.`);
  }

  return { notes, recommended: rec };
}
