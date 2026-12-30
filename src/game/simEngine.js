// Intelligent, adaptable possession-by-possession basketball simulation engine
// Powers Quick Sim, Watch/Simcast, Jump-In/Jump-Out sync, and full season stats + shot charts

import { emptyStatsLine, clamp, rand, pick, nextId } from './playerGen.js';
import { calcGameScore } from './analytics.js';

function emptyGameLine(player) {
  return {
    playerId: player.id,
    name: player.name,
    pos: player.pos,
    jersey: player.jersey,
    started: false,
    min: 0,
    pts: 0, oreb: 0, dreb: 0, reb: 0,
    ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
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
  const roster = players.filter(p => p.teamId === teamId && !p.injury);
  if (roster.length >= 5) return roster;
  // Emergency fallback if injury crisis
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

export function createGameSession({ game, homeTeam, awayTeam, allPlayers }) {
  const homeRoster = getAvailablePlayers(allPlayers, homeTeam.id);
  const awayRoster = getAvailablePlayers(allPlayers, awayTeam.id);
  const homeFive = pickInitialFive(homeRoster);
  const awayFive = pickInitialFive(awayRoster);

  const box = {
    home: {},
    away: {},
  };
  const pMap = {};

  homeRoster.forEach(p => {
    box.home[p.id] = emptyGameLine(p);
    pMap[p.id] = p;
  });
  awayRoster.forEach(p => {
    box.away[p.id] = emptyGameLine(p);
    pMap[p.id] = p;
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
    pMap,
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
    done: false,
    mvpId: null,
  };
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
    if (onSet.has(p.id)) {
      line.min += elapsedMin;
      const drainRate = 2.0 + ((team.gameplan?.pace ?? 55) / 100) * 1.1 - (hasBadge(p, 'Iron Man') ? 0.5 : 0);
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
    const foulOut = line.pf >= 6;
    const foulTrouble = !crunch && ((session.quarter === 1 && line.pf >= 2) || (session.quarter === 2 && line.pf >= 3) || (session.quarter === 3 && line.pf >= 4));
    const tired = line.stamina < fatigueFloor && Math.random() < 0.38;
    const overMinutes = !crunch && p.rotation?.targetMin && line.min > p.rotation.targetMin + 3.5 && Math.random() < 0.25;

    if (foulOut || foulTrouble || tired || overMinutes) {
      // Find best bench replacement matching pos or versatile
      const candidates = roster.filter(c => !onSet.has(c.id) && box[c.id].pf < 6 && box[c.id].stamina > 70);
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

  // Pace -> possession duration (typical NBA ~14.0s -> ~99-101 poss/48min)
  const paceFactor = ((offGP.pace ?? 58) + (defGP.pace ?? 58)) / 2;
  const baseDur = 16.0 - (paceFactor / 100) * 4.4; // 11.6 .. 16.0
  let possSec = clamp(baseDur + rand(-3.6, 3.6), 5.2, 22.0);
  if (possSec > session.clock) possSec = Math.max(2.0, session.clock);

  const homeCourtBonus = offSide === 'home' ? 2.4 : 0;
  const offCoach = (offTeam.coach?.offRating ?? 78) - 75;
  const defCoach = (defTeam.coach?.defRating ?? 78) - 75;

  // Choose primary ball handler / initiator
  const initWeights = offPlayers.map(p => Math.pow(Math.max(10, p.attrs.handle * 0.65 + p.attrs.pass * 0.55 + p.attrs.offIQ * 0.4), 1.8));
  const initSum = initWeights.reduce((a, b) => a + b, 0);
  let r = Math.random() * initSum;
  let handler = offPlayers[0];
  for (let i = 0; i < offPlayers.length; i++) {
    r -= initWeights[i];
    if (r <= 0) { handler = offPlayers[i]; break; }
  }

  // Choose shooter weighted by scoring talent, usage, gameplan, and hot hand
  const shotWeights = offPlayers.map(p => {
    const line = offBox[p.id];
    const base = p.attrs.three * 0.36 + p.attrs.mid * 0.24 + p.attrs.layup * 0.38 + p.attrs.close * 0.24 + p.attrs.offIQ * 0.3;
    const starBump = Math.pow(Math.max(55, p.ovr) - 52, 1.52);
    const hotBump = line.hotStreak >= 2 ? 1.24 : 1.0;
    const doublePenalty = defAdj.doubleTarget === p.id ? 0.68 : 1.0;
    return Math.max(5, (base + starBump) * hotBump * doublePenalty);
  });
  const sSum = shotWeights.reduce((a, b) => a + b, 0);
  r = Math.random() * sSum;
  let shooter = offPlayers[0];
  for (let i = 0; i < offPlayers.length; i++) {
    r -= shotWeights[i];
    if (r <= 0) { shooter = offPlayers[i]; break; }
  }

  const sLine = offBox[shooter.id];
  const hLine = offBox[handler.id];

  // Matchup defender (approx same position or rim protector)
  const defender = defPlayers.find(d => d.pos === shooter.pos) || pick(defPlayers);
  const dLine = defBox[defender.id];

  // Late-game intentional foul if trailing team wants to stop clock
  const trailing = (offSide === 'home' ? session.awayScore - session.homeScore : session.homeScore - session.awayScore);
  if (session.quarter >= 4 && session.clock <= 34 && trailing < -2 && trailing >= -9 && Math.random() < 0.72) {
    possSec = Math.min(possSec, rand(2.2, 4.8));
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    const ftPct = clamp(0.45 + (sLine.stamina / 100) * 0.04 + (shooter.attrs.ft - 40) * 0.0085, 0.45, 0.94);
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

  // Turnover check (~13.2% NBA league avg)
  const teamDefPress = (defGP.defPressure ?? 55) / 100;
  const offMove = (offGP.ballMovement ?? 58) / 100;
  const handlerSkill = (handler.attrs.handle * 0.6 + handler.attrs.pass * 0.4) / 100;
  const avgSteal = defPlayers.reduce((s, d) => s + d.attrs.steal, 0) / defPlayers.length / 100;
  const tovProb = clamp(
    0.132 + (teamDefPress - 0.55) * 0.055 + (offMove - 0.55) * 0.015 + (avgSteal - 0.65) * 0.06 - (handlerSkill - 0.72) * 0.13 + (hasBadge(handler, 'Floor General') ? -0.018 : 0),
    0.075, 0.22
  );

  if (Math.random() < tovProb) {
    const culprit = Math.random() < 0.65 ? handler : shooter;
    offBox[culprit.id].tov += 1;
    const isSteal = Math.random() < (0.56 + avgSteal * 0.2);
    if (isSteal) {
      const thf = defPlayers.reduce((best, d) => (d.attrs.steal * rand(0.7, 1.3) > best.s ? { p: d, s: d.attrs.steal * rand(0.7, 1.3) } : best), { p: defPlayers[0], s: 0 }).p;
      defBox[thf.id].stl += 1;
      defBox[thf.id].deflections = (defBox[thf.id].deflections || 0) + 1;
      defBox[thf.id].looseBallsRecovered = (defBox[thf.id].looseBallsRecovered || 0) + 1;
      logPbp(session, defSide, `${thf.name} steals it from ${culprit.lastName}!`, 'steal');
    } else {
      logPbp(session, offSide, `${culprit.name} turns it over.`, 'tov');
    }
    advanceClock(session, possSec, true);
    return session;
  }

  // Occasional non-turnover deflection & loose ball scramble
  if (Math.random() < 0.16) {
    const defl = pick(defPlayers);
    defBox[defl.id].deflections = (defBox[defl.id].deflections || 0) + 1;
    if (Math.random() < 0.5) offBox[handler.id].looseBallsRecovered = (offBox[handler.id].looseBallsRecovered || 0) + 1;
  }

  // Decide shot zone using shooter tendencies + team gameplan + adaptive defense
  const t3 = (shooter.tendencies?.three ?? 30) * (0.95 + ((offGP.threeRate ?? 56) / 100) * 0.95) * (defAdj.perimMod > 2 ? 0.86 : 1.0);
  const tMid = (shooter.tendencies?.mid ?? 20) * (0.68 + (1 - (offGP.threeRate ?? 56) / 100) * 0.48);
  const tRim = (shooter.tendencies?.drive ?? 32) * (0.7 + ((offGP.rimAttack ?? 55) / 100) * 0.72) * (defAdj.helpMod > 2 ? 0.86 : 1.0);
  const tPost = (shooter.tendencies?.post ?? 12) * (0.45 + ((offGP.postFocus ?? 35) / 100) * 1.1);
  const zSum = t3 + tMid + tRim + tPost;
  const zr = Math.random() * zSum;
  let zone;
  if (zr < t3) zone = Math.random() < 0.26 ? 'c3' : 'ab3';
  else if (zr < t3 + tMid) zone = 'mid';
  else if (zr < t3 + tMid + tPost) zone = 'paint';
  else zone = Math.random() < 0.68 ? 'ra' : 'paint';

  const isThree = zone === 'c3' || zone === 'ab3';
  const isRim = zone === 'ra' || zone === 'paint';
  const coords = sampleShotCoords(zone);

  // Track Drives, POA Matchups, and Blow-By %
  if (isRim || Math.random() < 0.35) {
    hLine.drives = (hLine.drives || 0) + 1;
    dLine.poaMatchups = (dLine.poaMatchups || 0) + 1;
    const offBurst = handler.attrs.handle * 0.5 + handler.attrs.speed * 0.5;
    const defContain = (defender.attrs.poaD ?? defender.attrs.perimD) * 0.45 + (defender.attrs.lateral ?? defender.attrs.speed) * 0.35 + (defender.attrs.hipFluidity ?? defender.attrs.speed) * 0.20;
    const blowByProb = clamp(0.28 + (offBurst - defContain) * 0.008, 0.08, 0.62);
    if (Math.random() < blowByProb) {
      hLine.blowBys = (hLine.blowBys || 0) + 1;
      dLine.blowByAllowed = (dLine.blowByAllowed || 0) + 1;
    }
  }

  // Assisted & Potential Assist chance (modern NBA ~62% of FGM assisted)
  const assisted = shooter.id !== handler.id && Math.random() < clamp(
    0.52 + offMove * 0.25 + (isThree ? 0.16 : 0) + (handler.attrs.pass - 70) * 0.004 + (defAdj.doubleTarget === handler.id ? 0.18 : 0),
    0.18, 0.9
  );
  if (assisted) hLine.potentialAst = (hLine.potentialAst || 0) + 1;

  // Calculate base make probability (calibrated to modern NBA: ~47% FG, ~36.5% 3P, ~66% RA)
  const fatigueMod = (sLine.stamina - 88) * 0.0014;
  const streakMod = clamp(sLine.hotStreak * 0.011, -0.025, 0.033);
  const crunch = session.quarter >= 4 && session.clock < 240 && Math.abs(session.homeScore - session.awayScore) <= 6;
  const clutchMod = crunch && hasBadge(shooter, 'Clutch Gene') ? 0.042 : 0;
  const assistMod = assisted ? 0.028 + (hasBadge(handler, 'Floor General') ? 0.018 : 0) : 0;
  const rimDef = defPlayers.reduce((m, d) => Math.max(m, d.attrs.intD * 0.6 + d.attrs.block * 0.4), 60);
  const poa = defender.attrs.poaD ?? defender.attrs.perimD;
  const lat = defender.attrs.lateral ?? defender.attrs.speed;
  const perimDef = defender.attrs.perimD * 0.45 + poa * 0.25 + lat * 0.1 + defender.attrs.defIQ * 0.20;

  let makeProb;
  if (isThree) {
    const base = 0.148 + (shooter.attrs.three / 100) * 0.245 + (zone === 'c3' ? 0.028 : 0);
    const badge = hasBadge(shooter, 'Deep Range') ? 0.022 : 0;
    const dMod = -((perimDef - 68) * 0.002) - (defAdj.perimMod * 0.0065) - (hasBadge(defender, 'Clamps') ? 0.018 : 0);
    makeProb = base + badge + dMod + (homeCourtBonus * 0.004) + (offCoach - defCoach) * 0.0012;
  } else if (zone === 'mid') {
    const base = 0.27 + (shooter.attrs.mid / 100) * 0.25;
    const badge = hasBadge(shooter, 'Mid-Range Maestro') ? 0.03 : 0;
    const dMod = -((perimDef - 68) * 0.0016);
    makeProb = base + badge + dMod + (offCoach - defCoach) * 0.001;
  } else if (zone === 'paint') {
    const base = 0.34 + ((shooter.attrs.close * 0.55 + shooter.attrs.post * 0.45) / 100) * 0.25;
    const dMod = -((rimDef - 70) * 0.0022) - (defAdj.helpMod * 0.006);
    makeProb = base + dMod + (offCoach - defCoach) * 0.001;
  } else {
    // Restricted area
    const base = 0.50 + ((shooter.attrs.layup * 0.6 + shooter.attrs.close * 0.4) / 100) * 0.26;
    const badge = hasBadge(shooter, 'Posterizer') || hasBadge(shooter, 'Lob Threat') ? 0.028 : 0;
    const dMod = -((rimDef - 70) * 0.0026) - (defAdj.helpMod * 0.007) - (defPlayers.some(d => hasBadge(d, 'Rim Protector')) ? 0.022 : 0);
    makeProb = base + badge + dMod + (offCoach - defCoach) * 0.0012;
  }
  makeProb = clamp(makeProb + fatigueMod + streakMod + clutchMod + assistMod, isThree ? 0.16 : 0.28, isThree ? 0.51 : 0.80);

  // Shooting foul check (higher inside, influenced by defensive pressure)
  const foulBase = isThree ? 0.025 : zone === 'mid' ? 0.065 : zone === 'paint' ? 0.135 : 0.195;
  const foulProb = clamp(foulBase + (teamDefPress - 0.55) * 0.06 + (hasBadge(shooter, 'Posterizer') && !isThree ? 0.035 : 0), 0.015, 0.32);

  if (Math.random() < foulProb) {
    dLine.pf += 1;
    session.teamFouls[defSide] += 1;
    const madeAndOne = Math.random() < (makeProb * 0.62);
    const ftPct = clamp(0.45 + (shooter.attrs.ft - 40) * 0.0085, 0.42, 0.94);

    if (madeAndOne) {
      sLine.fga += 1; sLine.fgm += 1;
      sLine.zones[zone][0] += 1; sLine.zones[zone][1] += 1;
      if (isThree) { sLine.tpa += 1; sLine.tpm += 1; }
      const pts = isThree ? 3 : 2;
      addPoints(session, offSide, pts, sLine);
      if (assisted) hLine.ast += 1;
      session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts });
      sLine.fta += 1;
      const ftMade = Math.random() < ftPct;
      if (ftMade) { sLine.ftm += 1; addPoints(session, offSide, 1, sLine); }
      sLine.hotStreak = Math.max(1, sLine.hotStreak + 1);
      logPbp(session, offSide, `AND-ONE! ${shooter.name} finishes through contact${ftMade ? ' and converts the free throw!' : '.'}`, 'make3');
    } else {
      const fts = isThree ? 3 : 2;
      let made = 0;
      for (let i = 0; i < fts; i++) {
        sLine.fta += 1;
        if (Math.random() < ftPct) { sLine.ftm += 1; made++; }
      }
      if (made > 0) addPoints(session, offSide, made, sLine);
      logPbp(session, offSide, `${defender.lastName} fouls ${shooter.name} (${made}/${fts} FT).`, 'ft');
    }
    advanceClock(session, possSec, true);
    return session;
  }

  // Regular FGA + Defensive FG / Rim Defense tracking
  sLine.fga += 1;
  sLine.zones[zone][1] += 1;
  if (isThree) sLine.tpa += 1;
  const rimProtector = defPlayers.reduce((best, d) => ((d.attrs.intD * 0.6 + d.attrs.block * 0.4) > best.s ? { p: d, s: d.attrs.intD * 0.6 + d.attrs.block * 0.4 } : best), { p: defPlayers[0], s: 0 }).p;
  const shotDefenderLine = isRim ? defBox[rimProtector.id] : dLine;
  shotDefenderLine.defFga = (shotDefenderLine.defFga || 0) + 1;
  if (isRim) shotDefenderLine.defRimFga = (shotDefenderLine.defRimFga || 0) + 1;
  if (isThree) shotDefenderLine.def3Fga = (shotDefenderLine.def3Fga || 0) + 1;
  if (Math.random() < 0.68) shotDefenderLine.contestedShots = (shotDefenderLine.contestedShots || 0) + 1;

  // Block check on 2PT shots
  if (!isThree) {
    const blocker = defPlayers.reduce((best, d) => (d.attrs.block * rand(0.7, 1.3) > best.s ? { p: d, s: d.attrs.block * rand(0.7, 1.3) } : best), { p: defPlayers[0], s: 0 }).p;
    const blkProb = clamp((blocker.attrs.block / 100) * (zone === 'ra' ? 0.085 : 0.038) + (hasBadge(blocker, 'Rim Protector') ? 0.025 : 0), 0.01, 0.14);
    if (Math.random() < blkProb) {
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
    if (assisted) hLine.ast += 1;
    sLine.hotStreak = Math.max(1, sLine.hotStreak + 1);
    session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: true, zone, q: session.quarter, pts });

    const isDunk = zone === 'ra' && shooter.attrs.vert >= 80 && Math.random() < 0.45;
    if (isDunk) sLine.dunks = (sLine.dunks || 0) + 1;
    const verb = zone === 'c3' ? 'drills a corner three'
      : zone === 'ab3' ? 'buries a deep triple'
      : zone === 'mid' ? 'hits the silky mid-range jumper'
      : zone === 'paint' ? 'floats one home in the paint'
      : (isDunk ? 'throws down a thunderous dunk' : 'finishes at the rim');
    const astText = assisted ? ` (ast ${handler.lastName})` : '';
    logPbp(session, offSide, `${shooter.name} ${verb}${astText}.`, isThree ? 'make3' : 'make2');
    advanceClock(session, possSec, true);
  } else {
    sLine.hotStreak = Math.min(-1, sLine.hotStreak - 1);
    session.shots.push({ side: offSide, playerId: shooter.id, x: coords.x, y: coords.y, made: false, zone, q: session.quarter, pts: 0 });
    // Rebound contest (NBA avg ORB% ~24.5%)
    const offOrbPower = offPlayers.reduce((s, p) => s + p.attrs.orb + (hasBadge(p, 'Glass Cleaner') ? 10 : 0), 0);
    const defDrbPower = defPlayers.reduce((s, p) => s + p.attrs.drb + (hasBadge(p, 'Glass Cleaner') ? 10 : 0), 0);
    const orbProb = clamp(0.24 + (offOrbPower - defDrbPower) * 0.0014 + (isThree ? 0.03 : 0), 0.14, 0.36);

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
  let safety = 0;
  while (!session.done && safety < 520) {
    simPossession(session);
    safety++;
  }
  if (!session.done) {
    if (session.homeScore === session.awayScore) session.homeScore += 2;
    finalizeSession(session);
  }
  return session;
}

export function simQuarter(session) {
  const startQ = session.quarter;
  let safety = 0;
  while (!session.done && session.quarter === startQ && safety < 140) {
    simPossession(session);
    safety++;
  }
  return session;
}

export function simulateGameInstant({ game, homeTeam, awayTeam, allPlayers }) {
  const session = createGameSession({ game, homeTeam, awayTeam, allPlayers });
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
    // Keep shots & pbp on user games or recent playoff games to keep IndexedDB nimble
    const isUserGame = homeTeam.id === league.userTeamId || awayTeam.id === league.userTeamId;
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
    };
  }

  if (!recordGameOnLeague) return;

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
      // Subtle morale feedback from playing time & winning
      const won = (sideName === 'home' && homeWon) || (sideName === 'away' && !homeWon);
      p.morale = clamp((p.morale ?? 80) + (won ? 0.6 : -0.5), 40, 100);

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

  // Tick down existing injuries and small chance of minor injury on played teams
  const injuries = ['Ankle Sprain', 'Sore Knee', 'Hamstring Tightness', 'Calf Strain', 'Wrist Sprain', 'Back Spasms'];
  for (const teamId of [homeTeam.id, awayTeam.id]) {
    for (const p of league.players) {
      if (p.teamId !== teamId) continue;
      if (p.injury) {
        p.injury.gamesLeft -= 1;
        if (p.injury.gamesLeft <= 0) p.injury = null;
      } else if (isRegular && Math.random() < (hasBadge(p, 'Iron Man') ? 0.0014 : 0.0032)) {
        const gLeft = Math.floor(rand(2, 11));
        const type = pick(injuries);
        p.injury = { type, gamesLeft: gLeft };
        if (teamId === league.userTeamId || p.ovr >= 85) {
          league.news.unshift({
            id: nextId('nw'),
            day: league.currentDay,
            cat: 'Injury',
            text: `${p.name} (${teamId}) sidelined ~${gLeft} games with ${type}.`,
          });
          if (league.news.length > 40) league.news.pop();
        }
      }
    }
  }
}
