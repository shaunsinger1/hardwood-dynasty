// Real Competitive NBA Basketball Tactical AI Engine
// Drives authentic 5v5 team offense (transition, Pick & Roll, Horns, Pin-Down, Post-Up, 5-Out, Star Iso,
// drive-and-kick, extra pass, 1v1 dribble creation) and fierce team defense (Man-to-Man with shading,
// P&R Drop/Switch/Trap, Help-the-Helper rim rotation, 2-3 Zone, Full-Court Press, Double Hot Star,
// active shot contests/blocks, steal pokes, and rebounding box-outs).

import { COURT_DIMS } from './constants.js';
import { getEffectiveLimbs, evaluateDribbleProtection } from './limbBiomechanics.js';

const L = COURT_DIMS.LENGTH; // 94 ft
const W = COURT_DIMS.WIDTH;  // 50 ft

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function isThreePointSpot(x, y, attackRight) {
  const hx = attackRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hy = COURT_DIMS.HOOP_Y;
  const inCornerZone = attackRight ? x > 80 : x < 14;
  if (inCornerZone && (y < COURT_DIMS.CORNER_THREE_Y || y > W - COURT_DIMS.CORNER_THREE_Y)) {
    return true;
  }
  return dist(x, y, hx, hy) >= COURT_DIMS.THREE_RADIUS;
}

export const DEFENSIVE_SCHEMES = {
  man_to_man: {
    id: 'man_to_man',
    label: 'Man-to-Man',
    short: 'MAN',
    desc: 'Tight individual matchups, shading strong hand, with weak-side rim help & P&R drop/switch.',
  },
  zone_2_3: {
    id: 'zone_2_3',
    label: '2-3 Zone',
    short: '2-3 ZONE',
    desc: 'Two guards patrol elbows/wings while three bigs wall off the paint and corners.',
  },
  full_press: {
    id: 'full_press',
    label: 'Full-Court Press',
    short: 'PRESS',
    desc: '94-foot pressure with aggressive sideline traps and passing-lane denial.',
  },
  double_star: {
    id: 'double_star',
    label: 'Double Hot Star',
    short: 'TRAP STAR',
    desc: 'Sends a timely trap at the opponent’s primary scorer while rotating behind it.',
  },
};

export const DEFENSIVE_SCHEME_IDS = Object.keys(DEFENSIVE_SCHEMES);

export const TACTICAL_PLAYS = {
  '5-Out': [
    [60, 25], // PG top of arc
    [68, 7],  // SG high wing
    [68, 43], // SF opposite wing
    [86, 3.2], // PF corner 3
    [86, 46.8], // C opposite corner 3
  ],
  'Pick & Roll': [
    [61, 25], // PG ball handler
    [86, 3.5], // SG weak corner
    [68, 42], // SF 45° wing
    [86, 46.5], // PF strong corner
    [67, 22], // C high ball screener
  ],
  'Horns': [
    [59, 25], // PG top
    [86, 3.5], // SG left corner
    [86, 46.5], // SF right corner
    [69, 17], // PF left elbow
    [69, 33], // C right elbow
  ],
  'Pin-Down': [
    [62, 16], // PG top left wing
    [82, 43], // SG curls off baseline pin-down to right wing!
    [86, 4.0], // SF weak corner
    [77, 38], // PF pin-down screener
    [80, 19], // C dunker spot
  ],
  'Post-Up': [
    [64, 14], // PG entry passer
    [68, 39], // SG top weak wing
    [86, 46], // SF weak corner
    [66, 28], // PF high reliever
    [82, 17.5], // C deep low block seal
  ],
  'Iso': [
    [65, 25], // Star iso top
    [86, 3.5], // SG deep corner
    [86, 46.5], // SF deep corner
    [65, 6.5], // PF high slot
    [65, 43.5], // C high slot
  ],
};

// 2-3 Zone base landmarks when defending RIGHT basket (x = 88.75, y = 25)
const ZONE_2_3_BASE = [
  [68, 17], // Top Left Guard
  [68, 33], // Top Right Guard
  [82, 10], // Bottom Left Wing
  [82, 40], // Bottom Right Wing
  [82.5, 25], // Center Paint Anchor
];

export function createTeamTacticsState() {
  return {
    home: {
      play: 'Pick & Roll',
      defense: 'man_to_man',
      pnrCoverage: 'drop', // 'drop' | 'switch' | 'blitz'
      manualDefense: false,
      lastAdjustAt: 0,
      runPts: 0,
    },
    away: {
      play: '5-Out',
      defense: 'man_to_man',
      pnrCoverage: 'drop',
      manualDefense: false,
      lastAdjustAt: 0,
      runPts: 0,
    },
    possessionPhase: 'setup', // 'transition' | 'setup' | 'ball_screen' | 'drive_kick' | 'post_action' | 'late_clock'
    possessionElapsed: 0,
    passesThisPoss: 0,
    screensThisPoss: 0,
    movesThisPoss: 0,
    lastScoringSide: null,
    activeRunSide: null,
    activeRunPts: 0,
    doubleTargetId: null,
    switchPairs: null, // Map or { offA, defA, offB, defB, timer }
  };
}

export function resetPossessionTactics(tactics, offSide, offTeam, defTeam, offEntities, defEntities, session, isFastBreak = false) {
  if (!tactics) return;
  tactics.possessionPhase = isFastBreak ? 'transition' : 'setup';
  tactics.possessionElapsed = 0;
  tactics.passesThisPoss = 0;
  tactics.screensThisPoss = 0;
  tactics.movesThisPoss = 0;
  tactics.switchPairs = null;

  const offState = tactics[offSide];
  const defSide = offSide === 'home' ? 'away' : 'home';
  const defState = tactics[defSide];
  const gpOff = offTeam?.gameplan || {};
  const gpDef = defTeam?.gameplan || {};

  // Pick smart offensive set suited to roster personnel & gameplan
  const bestScorer = [...offEntities].sort((a, b) => (b.player.ovr || 70) - (a.player.ovr || 70))[0];
  const hasPostBig = offEntities.some(e => (e.player.attrs.post ?? 50) >= 78);
  const hasEliteShooter = offEntities.some(e => (e.player.attrs.three ?? 50) >= 82);
  const q = session?.quarter || 1;
  const scoreDiff = offSide === 'home'
    ? (session?.homeScore || 0) - (session?.awayScore || 0)
    : (session?.awayScore || 0) - (session?.homeScore || 0);
  const isCrunch = q >= 4 && Math.abs(scoreDiff) <= 8;

  const weightedPlays = [
    { play: 'Pick & Roll', w: 34 + (isCrunch ? 14 : 0) },
    { play: '5-Out', w: 20 + ((gpOff.threeRate ?? 55) - 50) * 0.45 },
    { play: 'Horns', w: 18 },
    { play: 'Pin-Down', w: hasEliteShooter ? 20 : 8 },
    { play: 'Post-Up', w: hasPostBig ? 18 : 5 },
    { play: 'Iso', w: ((bestScorer?.player?.ovr || 75) >= 86 ? 16 : 6) + (isCrunch ? 14 : 0) },
  ];
  const totalW = weightedPlays.reduce((s, x) => s + Math.max(2, x.w), 0);
  let r = Math.random() * totalW;
  let chosenPlay = 'Pick & Roll';
  for (const item of weightedPlays) {
    r -= Math.max(2, item.w);
    if (r <= 0) { chosenPlay = item.play; break; }
  }
  offState.play = chosenPlay;

  // Dynamic AI defensive scheme adjustment (respecting manual user override!)
  if (!defState.manualDefense) {
    const defScoreDiff = -scoreDiff;
    const hotOpp = offEntities.find(e => {
      const l = session?.box?.[offSide]?.[e.id];
      return (l?.hotStreak ?? 0) >= 3 || (l?.pts ?? 0) >= 22;
    });
    tactics.doubleTargetId = hotOpp?.id || null;

    if (q >= 4 && defScoreDiff <= -5 && defScoreDiff >= -16 && (session?.clock ?? 720) < 220) {
      defState.defense = 'full_press';
      defState.pnrCoverage = 'blitz';
    } else if (hotOpp && Math.random() < 0.42) {
      defState.defense = 'double_star';
      defState.pnrCoverage = 'blitz';
    } else if (tactics.activeRunSide === offSide && tactics.activeRunPts >= 6 && Math.random() < 0.55) {
      // Throw a 2-3 zone wrinkle to break opponent's scoring rhythm!
      defState.defense = defState.defense === 'zone_2_3' ? 'man_to_man' : 'zone_2_3';
      defState.pnrCoverage = 'switch';
    } else if ((gpDef.defStyle === 'zone' || (gpDef.helpDefense ?? 55) >= 72) && Math.random() < 0.28) {
      defState.defense = 'zone_2_3';
      defState.pnrCoverage = 'drop';
    } else {
      defState.defense = 'man_to_man';
      const switchable = defEntities.filter(d => (d.player.attrs.perimD ?? 65) >= 74 && (d.player.attrs.lateral ?? 65) >= 72).length >= 3;
      defState.pnrCoverage = switchable && Math.random() < 0.45 ? 'switch' : (Math.random() < 0.22 ? 'blitz' : 'drop');
    }
  } else if (defState.defense === 'double_star') {
    const hotOpp = [...offEntities].sort((a, b) => {
      const la = session?.box?.[offSide]?.[a.id];
      const lb = session?.box?.[offSide]?.[b.id];
      return ((lb?.pts || 0) * 2 + (lb?.hotStreak || 0) * 6 + (b.player.ovr || 70))
        - ((la?.pts || 0) * 2 + (la?.hotStreak || 0) * 6 + (a.player.ovr || 70));
    })[0];
    tactics.doubleTargetId = hotOpp?.id || null;
  }
}

/**
 * Evaluate shot quality (0.0 to 1.0) from a spot so AI takes REAL high-IQ NBA shots
 * instead of random heaves!
 */
export function evaluateAIShotQuality(shooter, hoopX, hoopY, atkRight, contest, shotClock, isTransition = false) {
  const d = dist(shooter.x, shooter.y, hoopX, hoopY);
  const is3 = isThreePointSpot(shooter.x, shooter.y, atkRight);
  const attrs = shooter.player?.attrs || {};
  const threeAttr = attrs.three ?? 65;
  const midAttr = attrs.mid ?? 68;
  const closeAttr = attrs.close ?? 72;
  const layupAttr = attrs.layup ?? 74;
  const dunkAttr = attrs.dunk ?? 65;

  let baseQ = 0;
  if (d < 6.5) {
    // At the rim: layup / dunk
    const fin = Math.max(layupAttr, dunkAttr, closeAttr);
    baseQ = 0.86 + (fin - 70) * 0.004 - contest * 0.38;
  } else if (d < 12.5) {
    // Floater / paint touch
    baseQ = 0.60 + (closeAttr - 68) * 0.005 - contest * 0.44;
  } else if (is3 && d < 28.5) {
    // Perimeter 3PT shot: realistic NBA spacing — open good shooters fire cleanly!
    if (threeAttr < 66 && shotClock > 4) return 0.06;
    baseQ = 0.51 + (threeAttr - 70) * 0.010 - contest * 0.56;
    if (shooter.catchShootTimer > 0 && contest < 0.38) baseQ += 0.13; // Open catch-and-shoot rhythm!
    if (shooter.driveKickBoostTimer > 0 && contest < 0.42) baseQ += 0.11;
    // Don't heave contested early-clock 3s when the play hasn't developed
    if (shotClock > 16.5 && !isTransition && contest > 0.28) baseQ -= 0.12;
  } else if (!is3 && d < 22) {
    // Midrange pull-up / turnaround
    baseQ = 0.46 + (midAttr - 72) * 0.009 - contest * 0.52;
    if (shooter.isPosting && (attrs.post ?? 60) >= 74) baseQ += 0.20;
  } else {
    // Deep logo heave — only at buzzer!
    baseQ = shotClock <= 2.2 ? 0.45 : 0.02;
  }

  if (isTransition && d < 10) baseQ += 0.14;
  if (shotClock <= 4.5) baseQ += (4.5 - shotClock) * 0.12;
  return clamp(baseQ, 0, 1);
}

/**
 * Choose the smartest NBA dribble move for an AI ball handler given spacing & defender stance.
 */
export function pickAIDribbleMove(handler, primaryDef, dHoop, atkRight) {
  const attrs = handler.player?.attrs || {};
  const handle = attrs.handle ?? 70;
  const three = attrs.three ?? 68;
  const speed = attrs.speed ?? 72;
  const spd = Math.hypot(handler.vx || 0, handler.vy || 0);
  const defD = primaryDef ? dist(handler.x, handler.y, primaryDef.x, primaryDef.y) : 9;

  // High-handle guards unlock flashy moves; bigs stick to simple crossovers/spins/hesi
  if (dHoop > 18 && dHoop < 27 && three >= 78 && spd > 6 && defD < 4.5 && Math.random() < 0.30) {
    return 'snatch_back'; // Create instant 3PT separation!
  }
  if (defD < 3.4 && spd > 7.5 && Math.random() < 0.32) {
    return 'spin'; // Spin off a tight body-up defender toward the rim!
  }
  if (handle >= 86 && defD < 4.8 && Math.random() < 0.14) {
    return 'shammgod'; // Elite ball handlers occasionally unleash the Shammgod!
  }
  if (spd < 4.5 && Math.random() < 0.36) {
    return Math.random() < 0.52 ? 'hesitation' : 'stutter_step'; // Pace-change freeze!
  }
  const pool = handle >= 80
    ? ['crossover', 'between_legs', 'behind_back', 'in_and_out', 'hesitation']
    : (speed >= 76 ? ['crossover', 'between_legs', 'in_and_out'] : ['crossover', 'hesitation', 'between_legs']);
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Compute target position AND tactical action for an offensive AI player.
 * Returns `{ tx, ty, sprint, action }` where action can be:
 * - `{ type: 'shoot', shotType }`
 * - `{ type: 'pass', target }`
 * - `{ type: 'dribble_move', moveId }`
 * - `{ type: 'call_screen' }`
 * - `{ type: 'pump_fake' }`
 * - `{ type: 'post_move', moveId }`
 */
export function computeOffensiveAI(engine, e, dt) {
  const tactics = engine.tactics;
  const atkRight = engine.attackRight(e.side);
  const hoopX = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hoopY = COURT_DIMS.HOOP_Y;
  const atkDir = atkRight ? 1 : -1;
  const team = e.side === 'home' ? engine.session.homeTeam : engine.session.awayTeam;
  const gp = team?.gameplan || {};
  const mates = engine.getTeamEntities(e.side);
  const opps = engine.getTeamEntities(e.side === 'home' ? 'away' : 'home');
  const offState = tactics[e.side];
  const playName = e.side === engine.userSide && engine.userSide !== 'spectate'
    ? (engine.activePlay || offState.play)
    : offState.play;

  const holder = engine.ball.holderId ? engine.getEntity(engine.ball.holderId) : null;
  const isHolder = holder && holder.id === e.id;
  const inFrontCourt = atkRight ? e.x > 47.5 : e.x < 46.5;

  // Transition detection: fast break while ball is in backcourt or early in shot clock with numbers!
  const defAheadOfBall = holder
    ? opps.filter(d => (atkRight ? d.x > holder.x - 2 : d.x < holder.x + 2)).length
    : 5;
  const isFastBreak = engine.shotClock >= 17.5 && (!inFrontCourt || defAheadOfBall <= 3);
  if (isFastBreak && tactics.possessionPhase === 'transition') {
    // stay in transition
  } else if (inFrontCourt && tactics.possessionPhase === 'transition' && defAheadOfBall >= 4) {
    tactics.possessionPhase = 'setup';
  }
  if (engine.shotClock <= 6.0) {
    tactics.possessionPhase = 'late_clock';
  }

  // ===== CASE 1: SHOT IN FLIGHT — CRASH OFFENSIVE GLASS OR GET BACK ON D! =====
  if (engine.ball.state === 'shot') {
    const isBig = e.slot >= 3 || (e.player.attrs.oreb ?? 55) >= 72;
    if (isBig) {
      // Crash the offensive glass fighting for inside rebounding position!
      const sideOff = e.slot === 3 ? -3.4 : 3.4;
      return {
        tx: hoopX - atkDir * 4.5,
        ty: clamp(hoopY + sideOff, 14, 36),
        sprint: true,
        action: null,
      };
    }
    // Guards sprint back to prevent opponent leak-out transition buckets!
    return {
      tx: clamp(L / 2 - atkDir * 6, 18, L - 18),
      ty: e.slot === 0 ? 25 : (e.y < 25 ? 16 : 34),
      sprint: true,
      action: null,
    };
  }

  // ===== CASE 2: ACTIVE PICK & ROLL SCREENER =====
  if (engine.screenActive && engine.screenActive.screenerId === e.id) {
    const sc = engine.screenActive;
    if (sc.rolled) {
      if (sc.popOut) {
        // Stretch big pops cleanly to the 3PT arc!
        return {
          tx: hoopX - atkDir * 24.5,
          ty: sc.y < 25 ? 12.5 : 37.5,
          sprint: true,
          action: null,
        };
      }
      // Hard dive roll straight down the paint lane to the rim!
      return {
        tx: hoopX - atkDir * 4.2,
        ty: clamp(hoopY + (sc.y < 25 ? -2.2 : 2.2), 18, 32),
        sprint: true,
        action: null,
      };
    }
    // Sprint into position and plant a solid physical screen!
    return {
      tx: sc.x,
      ty: sc.y,
      sprint: dist(e.x, e.y, sc.x, sc.y) > 4.5,
      action: null,
    };
  }

  // ===== CASE 3: BALL HANDLER (CPU OFFENSE OR SPECTATE) =====
  if (isHolder) {
    engine.aiDecisionTimer -= dt;
    e.holdTimer = (e.holdTimer || 0) + dt;
    e.driveCommitTimer = Math.max(0, (e.driveCommitTimer || 0) - dt);
    const dHoop = dist(e.x, e.y, hoopX, hoopY);
    const contest = engine.getContestLevel(e);
    const nearestDef = [...opps].sort((a, b) => dist(e.x, e.y, a.x, a.y) - dist(e.x, e.y, b.x, b.y))[0];
    const defD = nearestDef ? dist(e.x, e.y, nearestDef.x, nearestDef.y) : 99;
    const otherMates = mates.filter(m => m.id !== e.id);
    const isNonCreator = e.slot >= 3 || (e.player.attrs.handle ?? 65) < 68;
    const primaryCreator = [...otherMates].sort((a, b) => ((b.slot === 0 ? 18 : 0) + (b.player.attrs.handle ?? 65)) - ((a.slot === 0 ? 18 : 0) + (a.player.attrs.handle ?? 65)))[0];

    // 3A. FAST BREAK / TRANSITION PUSH & INSTANT BIG-TO-GUARD OUTLET!
    if (!inFrontCourt) {
      // Big grabbed a defensive board or steal -> outlet cleanly to PG / lead handler instead of dribbling into halfcourt traffic!
      if (isNonCreator && primaryCreator && e.holdTimer > 0.25 && engine.aiDecisionTimer <= 0.12) {
        const pgContest = engine.getContestLevel(primaryCreator);
        if (pgContest < 0.65 && primaryCreator.id !== engine.lastPasserId) {
          engine.aiDecisionTimer = 0.35;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: primaryCreator } };
        }
      }
      // Check for an outlet pass ahead to a sprinting teammate!
      if (engine.aiDecisionTimer <= 0 && e.holdTimer > 0.32) {
        const aheadMate = otherMates
          .filter(m => m.id !== engine.lastPasserId && (atkRight ? m.x > e.x + 13 : m.x < e.x - 13))
          .map(m => ({ m, c: engine.getContestLevel(m), d: dist(m.x, m.y, hoopX, hoopY) }))
          .filter(o => o.c < 0.38)
          .sort((a, b) => a.d - b.d)[0];
        if (aheadMate && (isNonCreator || Math.random() < 0.55)) {
          engine.aiDecisionTimer = 0.38;
          return { tx: e.x, ty: e.y, sprint: true, action: { type: 'pass', target: aheadMate.m } };
        }
      }
      // Push straight upcourt in the center lane with urgency!
      return {
        tx: hoopX - atkDir * 22,
        ty: clamp(e.y * 0.5 + 25 * 0.5, 13, 37),
        sprint: true,
        action: null,
      };
    }

    // 3B. DEAD DRIBBLE ('picked_up'): Must shoot or pass immediately — never travel!
    if (e.dribbleState === 'picked_up') {
      const sq = evaluateAIShotQuality(e, hoopX, hoopY, atkRight, contest, engine.shotClock, isFastBreak);
      if (sq >= 0.44 || engine.shotClock <= 3.5) {
        const sType = dHoop < 7.2 ? 'layup' : (dHoop < 12 ? 'floater' : 'jumper');
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: sType } };
      }
      const bestPass = otherMates
        .map(m => ({ m, c: engine.getContestLevel(m), d: dist(m.x, m.y, hoopX, hoopY) }))
        .sort((a, b) => a.c - b.c || a.d - b.d)[0];
      if (bestPass) {
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: bestPass.m } };
      }
    }

    // 3B2. FINISH AT THE RIM IMMEDIATELY WHEN YOU PENETRATE DEEP INTO THE PAINT!
    const isDunker = (e.player.attrs.dunk ?? 60) >= 72;
    const rimTriggerDist = isDunker && contest < 0.55 ? 5.6 : 6.4;
    if (dHoop < rimTriggerDist && (e.driveCommitTimer > 0 || contest < 0.68 || engine.shotClock <= 6)) {
      const sType = dHoop < 5.8 && (e.player.attrs.dunk ?? 60) >= 68 && contest < 0.72 ? 'dunk'
        : (dHoop < 6.8 ? 'layup' : 'floater');
      e.driveCommitTimer = 0;
      engine.aiDecisionTimer = 0.55;
      return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: sType } };
    }

    // 3B3. RHYTHM CATCH-AND-SHOOT: Fire cleanly when open in rhythm!
    if ((e.catchShootTimer > 0.18 || e.driveKickBoostTimer > 0) && contest < 0.36 && e.holdTimer > 0.18 && engine.aiDecisionTimer <= 0.15) {
      const quickQ = evaluateAIShotQuality(e, hoopX, hoopY, atkRight, contest, engine.shotClock, isFastBreak);
      if (quickQ >= 0.52) {
        engine.aiDecisionTimer = 0.55;
        const sType = dHoop < 5.8 && (e.player.attrs.dunk ?? 60) >= 68 ? 'dunk'
          : dHoop < 7.8 ? 'layup'
          : 'jumper';
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: sType } };
      }
    }

    // 3C. HIGH-IQ DECISION TICK (Drive Commitment / Shoot / Pump Fake / Pass / Call Screen / Dribble Move!)
    if (engine.aiDecisionTimer <= 0) {
      const shotQ = evaluateAIShotQuality(e, hoopX, hoopY, atkRight, contest, engine.shotClock, isFastBreak);
      const beingDoubled = opps.filter(d => dist(e.x, e.y, d.x, d.y) < 5.5).length >= 2;
      const inPaintDrive = e.driveCommitTimer > 0 && dHoop < 17 && !beingDoubled && contest < 0.60;

      // 0) Big/non-creator stuck on the perimeter with no open catch-and-shoot -> hand off to guard creator!
      if (isNonCreator && dHoop > 15.5 && shotQ < 0.52 && primaryCreator && e.holdTimer > 0.45 && primaryCreator.id !== engine.lastPasserId && engine.shotClock > 4.5) {
        const pgC = engine.getContestLevel(primaryCreator);
        if (pgC < 0.60) {
          engine.aiDecisionTimer = 0.55;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: primaryCreator } };
        }
      }

      // 1) Take high-value NBA shot! (Rim finish, floater, open 3, mid-range pull-up, or late clock)
      const shootThresh = engine.shotClock <= 5.5 ? 0.34
        : dHoop < 10.5 ? 0.48
        : isFastBreak ? 0.50
        : (e.catchShootTimer > 0.15 ? 0.50 : 0.53);
      if ((shotQ >= shootThresh && !inPaintDrive) || (dHoop < 9.2 && shotQ >= 0.46) || (engine.shotClock <= 2.4 && dHoop < 30)) {
        // Smart pump fake against a flying closeout defender!
        const defFlying = nearestDef && Math.hypot(nearestDef.vx || 0, nearestDef.vy || 0) > 9.0 && defD < 5.5 && defD > 2.2;
        if (defFlying && e.dribbleState === 'triple_threat' && (e.player.attrs.offIQ ?? 68) >= 72 && engine.shotClock > 6 && Math.random() < 0.35) {
          engine.aiDecisionTimer = 0.42;
          e.driveCommitTimer = 1.35; // Attack the closeout!
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pump_fake' } };
        }
        engine.aiDecisionTimer = 0.62;
        const sType = dHoop < 5.8 && (e.player.attrs.dunk ?? 60) >= 68 && contest < 0.72 ? 'dunk'
          : dHoop < 7.8 ? 'layup'
          : (dHoop < 12.5 && contest >= 0.30 ? 'floater' : 'jumper');
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: sType } };
      }

      // 2) Call a REAL Pick & Roll / Pick & Pop screen early in the half-court possession!
      if (
        !engine.screenActive &&
        !isNonCreator &&
        tactics.screensThisPoss < 2 &&
        dHoop >= 18 && dHoop <= 30 &&
        engine.shotClock >= 7.5 &&
        (playName === 'Pick & Roll' || playName === 'Horns' || Math.random() < 0.45)
      ) {
        engine.aiDecisionTimer = 0.65;
        tactics.possessionPhase = 'ball_screen';
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'call_screen' } };
      }

      // 3) Purposeful NBA passing (NO hot-potato! Hit cutters, rollers, open 3PT shooters, and weak-side reversals)
      const allowPass = beingDoubled || e.holdTimer >= 0.85 || (dHoop < 13 && contest >= 0.50);
      if (allowPass && !inPaintDrive && engine.shotClock > 3.2) {
        const passCandidates = otherMates
          .filter(m => beingDoubled || engine.shotClock < 5.5 || m.id !== engine.lastPasserId)
          .map(m => {
            const mc = engine.getContestLevel(m);
            const md = dist(m.x, m.y, hoopX, hoopY);
            const mIs3 = isThreePointSpot(m.x, m.y, atkRight);
            const m3Attr = m.player.attrs.three ?? 60;
            const mFin = Math.max(m.player.attrs.layup ?? 70, m.player.attrs.dunk ?? 65);
            const isRoller = engine.screenActive?.screenerId === m.id && engine.screenActive?.rolled;
            const isPostSeal = playName === 'Post-Up' && m.slot >= 3 && md < 12;
            let val = 0;
            if (md < 8.8 && mc < 0.48) val = 0.96 + (mFin - 70) * 0.004 - mc * 0.45; // Wide-open cutter / roller!
            else if (isRoller && mc < 0.56) val = 0.88;
            else if (dHoop < 15 && mIs3 && m3Attr >= 70 && mc < 0.34) val = 0.86 + (m3Attr - 70) * 0.006; // True Drive & Kick!
            else if (isPostSeal && tactics.passesThisPoss < 2 && mc < 0.62) val = 0.76;
            else if (mIs3 && m3Attr >= 74 && mc < 0.28 && e.holdTimer > 0.95) val = 0.76; // Open catch-and-shoot wing/corner 3!
            else if (tactics.passesThisPoss < 2 && mc < 0.38 && Math.abs(m.y - e.y) > 15 && e.holdTimer > 1.2) val = 0.66; // Clean weak-side reversal
            return { m, val, mc, md };
          }).sort((a, b) => b.val - a.val);

        const bestTarget = passCandidates[0];
        const passThreshold = beingDoubled ? 0.42 : (dHoop < 14 && contest >= 0.50 ? 0.54 : 0.68);
        if (bestTarget && bestTarget.val >= passThreshold) {
          engine.aiDecisionTimer = randRange(0.50, 0.82);
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: bestTarget.m } };
        }
      }

      // 4) Low-post backdown & post move if a big has deep block position!
      if (dHoop < 12.5 && (e.player.attrs.post ?? 55) >= 70 && defD < 4.8) {
        e.isPosting = true;
        engine.aiDecisionTimer = 0.48;
        const pMoves = ['drop_step', 'post_spin', 'shimmy'];
        return { tx: hoopX - atkDir * 4.5, ty: hoopY + (e.y < 25 ? -3 : 3), sprint: false, action: { type: 'post_move', moveId: pMoves[Math.floor(Math.random() * pMoves.length)] } };
      }

      // 5) Attack defender 1v1 with a REAL choreographed dribble move -> then commit to driving the gap!
      if (
        nearestDef &&
        !isNonCreator &&
        defD < 5.8 &&
        engine.shotClock >= 4.0 &&
        (!e.anim || e.anim.timer <= 0.05) &&
        (e.dribbleRecovery || 0) <= 0.05 &&
        tactics.movesThisPoss < 2 &&
        Math.random() < (0.34 + ((e.player.attrs.handle ?? 70) - 65) * 0.009)
      ) {
        const moveId = pickAIDribbleMove(e, nearestDef, dHoop, atkRight);
        e.driveCommitTimer = moveId === 'snatch_back' ? 0 : 1.35;
        engine.aiDecisionTimer = randRange(0.52, 0.82);
        return { tx: e.x, ty: e.y, sprint: true, action: { type: 'dribble_move', moveId } };
      }

      // 6) Commit to a fierce RIM DRIVE whenever a creator spots an open driving lane!
      const driveRating = ((e.player.attrs.speed ?? 72) + (e.player.attrs.handle ?? 70) + (e.player.attrs.layup ?? 72)) / 3;
      const canSlash = !isNonCreator && e.holdTimer > 0.65 && dHoop > 7.5 && dHoop < 25.5 && (!nearestDef || nearestDef.stunTimer > 0.05 || contest < 0.42 || Boolean(engine.screenActive));
      if (canSlash && e.driveCommitTimer <= 0 && Math.random() < clamp(0.24 + (driveRating - 70) * 0.009, 0.18, 0.46)) {
        e.driveCommitTimer = randRange(1.30, 1.75);
        engine.aiDecisionTimer = randRange(0.60, 0.90);
        return {
          tx: hoopX - atkDir * 2.6,
          ty: clamp(hoopY + (nearestDef && e.y >= nearestDef.y ? 3.2 : -3.2), 14, 36),
          sprint: true,
          action: null,
        };
      }

      engine.aiDecisionTimer = randRange(0.45, 0.78);
    }

    // 3D. ACTIVE BALL-HANDLER MOVEMENT (Run perimeter plays, curl off screens, explode on committed drives!)
    // If a ball screen is set, drive tightly around the screener's hip!
    if (engine.screenActive && !engine.screenActive.rolled) {
      const sc = engine.screenActive;
      const dSc = dist(e.x, e.y, sc.x, sc.y);
      if (dSc > 3.6) {
        // Set up defender and curl toward the screen!
        return {
          tx: sc.x - atkDir * 1.4,
          ty: sc.y + (sc.flipSide || 1) * 1.8,
          sprint: true,
          action: null,
        };
      }
      // Explode tightly off the screen straight down the lane!
      e.driveCommitTimer = Math.max(e.driveCommitTimer || 0, 1.45);
      return {
        tx: hoopX - atkDir * 4.5,
        ty: clamp(sc.y + (sc.flipSide || 1) * 3.6, 12, W - 12),
        sprint: true,
        action: null,
      };
    }

    // Committed rim drive, ankle-broken defender, OR fast break -> EXPLODE STRAIGHT TO THE BASKET!
    const attackingRim = e.driveCommitTimer > 0 || (nearestDef && nearestDef.stunTimer > 0.08) || (isFastBreak && contest < 0.40);
    if (attackingRim && dHoop < 28) {
      const avoidY = nearestDef ? (e.y >= nearestDef.y ? 3.0 : -3.0) : 0;
      return {
        tx: hoopX - atkDir * 2.5,
        ty: clamp(hoopY + avoidY, 15, 35),
        sprint: true,
        action: null,
      };
    }

    // Otherwise run authentic NBA perimeter spacing & probe at the 3PT arc / top of key while the play develops!
    const limbs = getEffectiveLimbs(e.player);
    const strongSideY = limbs.dominantHand === 'left'
      ? (atkRight ? 18 : 32)
      : (atkRight ? 32 : 18);
    const probeShift = Math.sin((tactics.possessionElapsed || 0) * 1.25) * 4.5;
    const idealPerimDist = isNonCreator ? 15.5 : 24.5;
    return {
      tx: hoopX - atkDir * clamp(dHoop > idealPerimDist + 2 ? dHoop - 3.5 : idealPerimDist, 18.5, 26.5),
      ty: clamp(strongSideY + probeShift, 8.5, W - 8.5),
      sprint: false,
      action: null,
    };
  }

  // ===== CASE 4: OFF-BALL OFFENSIVE TEAMMATES (LIVING NBA MOTION, EXCHANGES, CUTS & RELOCATION!) =====
  // 4A. Transition lanes: wings fill wide corners, big runs straight to rim!
  if (isFastBreak && holder && holder.side === e.side) {
    if (e.slot === 4) {
      // Rim runner sprints hard down the middle!
      return { tx: hoopX - atkDir * 4.8, ty: hoopY, sprint: true, action: null };
    }
    if (e.slot === 1 || e.slot === 2) {
      // Wing sprinters fill opposite corner 3s!
      return { tx: hoopX - atkDir * 7.2, ty: e.slot === 1 ? 3.6 : W - 3.6, sprint: true, action: null };
    }
    // Trailer big/guard trails to top of the 3PT arc!
    return { tx: hoopX - atkDir * 24.5, ty: e.slot === 3 ? 18 : 32, sprint: true, action: null };
  }

  // 4B. Half-court play landmarks + continuous living NBA off-ball intelligence!
  const spots = TACTICAL_PLAYS[playName] || TACTICAL_PLAYS['5-Out'];
  // Weak-side wing/corner dynamic NBA motion exchange every ~3.6 seconds so wings never stand like statues!
  const motionCycle = Math.floor((tactics.possessionElapsed || 0) / 3.6);
  let effectiveSlot = e.slot % spots.length;
  if (playName !== 'Post-Up' && playName !== 'Pin-Down' && (motionCycle % 2 === 1)) {
    // Swap SG (1) <-> PF (3) or SF (2) <-> C (4) on the weak side for real NBA flare/exchange action!
    if (holder && holder.y < 25) {
      if (effectiveSlot === 2) effectiveSlot = 4;
      else if (effectiveSlot === 4) effectiveSlot = 2;
    } else {
      if (effectiveSlot === 1) effectiveSlot = 3;
      else if (effectiveSlot === 3) effectiveSlot = 1;
    }
  }
  const spot = spots[effectiveSlot];
  let tx = atkRight ? spot[0] : L - spot[0];
  let ty = spot[1];
  let sprint = false;

  const holderDrivingPaint = holder && holder.side === e.side && dist(holder.x, holder.y, hoopX, hoopY) < 16.0;
  const myDef = [...opps].sort((a, b) => dist(e.x, e.y, a.x, a.y) - dist(e.x, e.y, b.x, b.y))[0];

  if (holderDrivingPaint) {
    if ((e.player.attrs.three ?? 55) >= 65) {
      // Relocate cleanly into the open corner / 45° window for Drive & Kick!
      const isCorner = effectiveSlot === 1 || effectiveSlot === 3 || Math.abs(spot[1] - 25) > 17;
      if (isCorner) {
        tx = atkRight ? 87.8 : 6.2;
        ty = e.y < 25 ? 2.5 : W - 2.5;
      } else {
        tx = atkRight ? 67.5 : L - 67.5;
        ty = holder.y < 25 ? 42.5 : 7.5;
      }
      sprint = true;
    } else if (e.slot >= 3) {
      // Non-shooting big slides to the opposite "Dunker Spot" for an easy dump-off dunk!
      tx = hoopX - atkDir * 5.0;
      ty = holder.y < 25 ? 31.2 : 18.8;
      sprint = true;
    }
  } else if (playName === 'Pin-Down' && e.slot === 1) {
    // Shooter curls around PF pin-down screen out to the right wing for a catch-and-shoot 3!
    const curlPhase = (tactics.possessionElapsed % 4.4) / 4.4;
    if (curlPhase < 0.42) {
      tx = atkRight ? 84 : 10;
      ty = 36;
    } else {
      tx = atkRight ? 69 : 25;
      ty = 41.5;
      sprint = true;
    }
  } else if (myDef && dist(myDef.x, myDef.y, hoopX, hoopY) > dist(e.x, e.y, hoopX, hoopY) + 1.2 && tactics.possessionElapsed > 2.0 && ((Math.floor(tactics.possessionElapsed * 0.65) + e.slot) % 3 === 0)) {
    // Defender overplaying the passing lane -> SHARP BACKDOOR CUT TO THE BASKET!
    tx = hoopX - atkDir * 5.2;
    ty = hoopY + (e.y < 25 ? -3.5 : 3.5);
    sprint = true;
  } else if (playName === 'Post-Up' && e.slot === 4) {
    // Seal low block cleanly!
    e.isPosting = dist(e.x, e.y, tx, ty) < 3.5;
  } else {
    // Subtle living NBA spacing adjustment (V-cut / lift-and-drift along the arc so nobody freezes!)
    const phase = (tactics.possessionElapsed || 0) * 1.15 + e.slot * 1.7;
    const isCornerSpot = Math.abs(spot[1] - 25) > 18;
    if (isCornerSpot) {
      // Lift slightly toward wing & drift back to corner to widen the passing lane
      tx += atkDir * Math.sin(phase) * -2.2;
      ty = clamp(ty + (ty < 25 ? 1 : -1) * (Math.sin(phase) * 1.4 + 1.0), 2.5, W - 2.5);
    } else {
      // Active perimeter V-cut / relocate into the ball handler's clean passing angle
      tx += atkDir * Math.cos(phase) * 1.8;
      ty = clamp(ty + Math.sin(phase) * 2.8, 5.5, W - 5.5);
    }
    sprint = dist(e.x, e.y, tx, ty) > 6.5;
  }

  return { tx, ty, sprint, action: null };
}

/**
 * Compute target position, defensive stance, AND active defensive plays (steal poke, jump block, box-out)
 * for every AI defender based on the team's live Defensive Scheme!
 */
export function computeDefensiveAI(engine, e, dt) {
  const tactics = engine.tactics;
  const offSide = engine.possession;
  const oppAtkRight = engine.attackRight(offSide);
  const defHoopX = oppAtkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const defHoopY = COURT_DIMS.HOOP_Y;
  const awayFromHoopDir = oppAtkRight ? -1 : 1; // points from defended hoop toward midcourt

  const defState = tactics[e.side];
  const scheme = defState?.defense || 'man_to_man';
  const pnrCov = defState?.pnrCoverage || 'drop';
  const team = e.side === 'home' ? engine.session.homeTeam : engine.session.awayTeam;
  const gp = team?.gameplan || {};
  const oppTeam = engine.getTeamEntities(offSide);
  const myTeam = engine.getTeamEntities(e.side);
  const holder = engine.ball.holderId ? engine.getEntity(engine.ball.holderId) : null;

  // ===== 1. SHOT IN FLIGHT -> IMMEDIATE BOX-OUT & REBOUND POSITIONING! =====
  if (engine.ball.state === 'shot') {
    const mark = oppTeam.find(o => o.slot === e.slot) || oppTeam[e.slot % oppTeam.length];
    const info = engine.ball.shotInfo;
    // Active jump contest if right next to shooter at release!
    if (info && info.t < 0.16 && info.shooterId && e.z <= 0.1) {
      const sh = engine.getEntity(info.shooterId);
      if (sh && dist(e.x, e.y, sh.x, sh.y) < 5.2 && Math.random() < clamp(0.35 + ((e.player.attrs.block ?? 60) - 55) * 0.01, 0.25, 0.85)) {
        return { tx: sh.x, ty: sh.y, sprint: true, stance: false, action: { type: 'contest_jump', shooter: sh } };
      }
    }
    // Box out: wedge body directly between opponent and the rim inside the paint!
    if (mark) {
      const bx = mark.x + (defHoopX - mark.x) * 0.42;
      const by = mark.y + (defHoopY - mark.y) * 0.35;
      return {
        tx: clamp(bx, Math.min(defHoopX, defHoopX + awayFromHoopDir * 15), Math.max(defHoopX, defHoopX + awayFromHoopDir * 15)),
        ty: clamp(by, 11, 39),
        sprint: true,
        stance: true,
        action: null,
      };
    }
  }

  // ===== 2. TRANSITION DEFENSE: PROTECT THE PAINT FIRST! =====
  const ballInBackcourt = holder && (oppAtkRight ? holder.x < 46 : holder.x > 48);
  const behindBall = holder && (oppAtkRight ? e.x < holder.x - 1.5 : e.x > holder.x + 1.5);
  if (scheme !== 'full_press' && (ballInBackcourt || behindBall) && holder && holder.side === offSide) {
    // Nearest defender picks up the ball handler to slow the break; everyone else sprints back to protect the rim!
    const nearestToBall = [...myTeam].sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y))[0];
    if (nearestToBall && nearestToBall.id === e.id && !behindBall) {
      // Stop the ball!
      return {
        tx: holder.x + (defHoopX - holder.x) * 0.14,
        ty: holder.y + (defHoopY - holder.y) * 0.08,
        sprint: true,
        stance: dist(e.x, e.y, holder.x, holder.y) < 5.5,
        action: null,
      };
    }
    if (behindBall) {
      // Sprint full speed back toward the paint!
      return {
        tx: defHoopX + awayFromHoopDir * (e.slot >= 3 ? 6.5 : 15.5),
        ty: clamp(25 + (e.slot - 2) * 5.5, 10, 40),
        sprint: true,
        stance: false,
        action: null,
      };
    }
  }

  // ===== 3. 2-3 MATCHUP ZONE DEFENSE =====
  if (scheme === 'zone_2_3') {
    const base = ZONE_2_3_BASE[e.slot % ZONE_2_3_BASE.length];
    let zx = oppAtkRight ? base[0] : L - base[0];
    let zy = base[1];
    // Shift entire zone smoothly toward the ball side!
    const bx = holder ? holder.x : engine.ball.x;
    const by = holder ? holder.y : engine.ball.y;
    const shiftY = clamp((by - 25) * 0.34, -7.5, 7.5);
    const shiftX = clamp((bx - (oppAtkRight ? 68 : 26)) * 0.18, -4.5, 4.5);
    zx += shiftX;
    zy = clamp(zy + shiftY, 5.5, W - 5.5);

    // If the ball handler enters MY zone responsibility, close out hard & lock in!
    let stance = false;
    let action = null;
    if (holder && dist(holder.x, holder.y, zx, zy) < 10.5) {
      const closestZoneDef = [...myTeam].sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y))[0];
      if (closestZoneDef && closestZoneDef.id === e.id) {
        zx = holder.x + (defHoopX - holder.x) * 0.13;
        zy = holder.y + (defHoopY - holder.y) * 0.08;
        stance = dist(e.x, e.y, holder.x, holder.y) < 6.2;
        action = maybeAIDefensivePlay(engine, e, holder, defHoopX, defHoopY, dt);
      }
    }
    return { tx: zx, ty: zy, sprint: dist(e.x, e.y, zx, zy) > 6.5, stance, action };
  }

  // ===== 4. MAN-TO-MAN, FULL-COURT PRESS, AND DOUBLE HOT STAR =====
  let mark = oppTeam.find(o => o.slot === e.slot) || oppTeam[e.slot % oppTeam.length];

  // Pick & Roll Switch override: if a switch happened this possession, swap assignments cleanly!
  if (tactics.switchPairs && tactics.switchPairs.timer > 0) {
    if (e.id === tactics.switchPairs.defA) mark = oppTeam.find(o => o.id === tactics.switchPairs.offB) || mark;
    else if (e.id === tactics.switchPairs.defB) mark = oppTeam.find(o => o.id === tactics.switchPairs.offA) || mark;
  }

  if (!mark) return { tx: defHoopX + awayFromHoopDir * 10, ty: 25, sprint: false, stance: false, action: null };

  const isBallMark = holder && holder.id === mark.id;
  const ballDistHoop = holder ? dist(holder.x, holder.y, defHoopX, defHoopY) : 38;

  // 4A. FULL-COURT PRESS / TRAP OR DOUBLE HOT STAR!
  const shouldTrapBall = holder && !isBallMark && (
    (scheme === 'full_press' && (ballInBackcourt || Math.abs(holder.y - 25) > 16)) ||
    (scheme === 'double_star' && holder.id === tactics.doubleTargetId && ballDistHoop < 25)
  );
  if (shouldTrapBall) {
    // Only the closest off-ball helper sends the double team; the other 3 rotate to protect rim & passing lanes!
    const nonBallDefs = myTeam.filter(d => {
      const dm = oppTeam.find(o => o.slot === d.slot);
      return dm && dm.id !== holder.id;
    }).sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y));
    if (nonBallDefs[0] && nonBallDefs[0].id === e.id && dist(e.x, e.y, holder.x, holder.y) < 16) {
      // Trap aggressively from the sideline/strong-hand angle!
      const trapSide = holder.y < 25 ? 2.1 : -2.1;
      const tx = holder.x + (defHoopX - holder.x) * 0.10;
      const ty = clamp(holder.y + trapSide, 3, W - 3);
      const action = maybeAIDefensivePlay(engine, e, holder, defHoopX, defHoopY, dt, 1.35);
      return { tx, ty, sprint: true, stance: dist(e.x, e.y, holder.x, holder.y) < 5.2, action };
    }
  }

  // 4B. ON-BALL DEFENDER: ACTIVE STANCE, STRONG-HAND SHADING, AND P&R COVERAGE!
  if (isBallMark) {
    const limbs = getEffectiveLimbs(mark.player);
    // Shade the ball handler's dominant hand to force them toward their weak off-hand!
    const shadeForce = gp.forceWeakHand || (e.player.attrs.defIQ ?? 65) >= 72;
    const domRight = limbs.dominantHand !== 'left';
    const shadeY = shadeForce ? ((oppAtkRight ? (domRight ? 1.15 : -1.15) : (domRight ? -1.15 : 1.15))) : 0;

    // Tighter pickup in Full-Court Press or against elite 3PT shooters
    const tightMult = scheme === 'full_press' ? 0.08 : (mark.player.attrs.three >= 78 ? 0.11 : 0.14);
    let tx = mark.x + (defHoopX - mark.x) * tightMult;
    let ty = clamp(mark.y + (defHoopY - mark.y) * 0.06 + shadeY, 2.5, W - 2.5);
    let sprint = dist(e.x, e.y, mark.x, mark.y) > 5.5;

    // Intelligent Pick & Roll Navigation (Go OVER shooters, UNDER non-shooters, OR execute SWITCH!)
    if (engine.screenActive && dist(mark.x, mark.y, engine.screenActive.x, engine.screenActive.y) < 7.2) {
      const scrEnt = engine.getEntity(engine.screenActive.screenerId);
      const scrDef = scrEnt ? myTeam.find(d => d.slot === scrEnt.slot) : null;
      if (pnrCov === 'switch' && scrEnt && scrDef && dist(scrDef.x, scrDef.y, engine.screenActive.x, engine.screenActive.y) < 6.5) {
        tactics.switchPairs = { defA: e.id, offA: mark.id, defB: scrDef.id, offB: scrEnt.id, timer: 4.5 };
      } else {
        const smartRead = (e.player.attrs.defIQ ?? 65) >= 62;
        const goOver = (mark.player.attrs.three ?? 65) >= 73 ? smartRead : !smartRead;
        if (goOver) {
          ty = mark.y - (engine.screenActive.flipSide || 1) * 1.45;
          sprint = true;
        } else {
          tx = engine.screenActive.x + (defHoopX - engine.screenActive.x) * 0.28;
          ty = engine.screenActive.y + (defHoopY - engine.screenActive.y) * 0.22;
        }
      }
    }

    const dToBall = dist(e.x, e.y, mark.x, mark.y);
    const action = maybeAIDefensivePlay(engine, e, mark, defHoopX, defHoopY, dt);
    return { tx, ty, sprint, stance: dToBall < 6.5, action };
  }

  // 4C. OFF-BALL DEFENDER: HELP-THE-HELPER, RIM PROTECTION, P&R DROP/BLITZ, AND CLOSEOUTS!
  // Check if my mark is setting a ball screen -> execute P&R Big Coverage!
  if (engine.screenActive && engine.screenActive.screenerId === mark.id && holder) {
    if (pnrCov === 'blitz' && !engine.screenActive.rolled) {
      // Aggressive Blitz / Hedge trapping the ball handler at the level of the screen!
      const tx = holder.x + (defHoopX - holder.x) * 0.14;
      const ty = holder.y + (engine.screenActive.flipSide || 1) * 1.6;
      return { tx, ty, sprint: true, stance: true, action: maybeAIDefensivePlay(engine, e, holder, defHoopX, defHoopY, dt, 1.2) };
    }
    if (pnrCov === 'drop') {
      // Classic NBA Drop Coverage: split the gap between ball handler & rim to wall off the paint!
      const tx = defHoopX + awayFromHoopDir * 9.5;
      const ty = clamp(25 + (holder.y - 25) * 0.30, 17, 33);
      return { tx, ty, sprint: dist(e.x, e.y, tx, ty) > 4.5, stance: true, action: null };
    }
  }

  // Rim protector / weak-side help rotation when the ball handler beats his man into the paint!
  const ballDef = holder ? myTeam.find(d => d.id !== e.id && dist(d.x, d.y, holder.x, holder.y) < 5.5) : null;
  const ballBeatDefender = holder && ballDistHoop < 14.5 && (!ballDef || dist(holder.x, holder.y, defHoopX, defHoopY) < dist(ballDef.x, ballDef.y, defHoopX, defHoopY) + 0.8);
  const isRimProtector = e.slot === 4 || (e.player.attrs.intD ?? 60) >= 80 || (e.player.attrs.block ?? 60) >= 78;

  if (ballBeatDefender && isRimProtector && dist(e.x, e.y, defHoopX, defHoopY) < 17) {
    // Rotate directly to the restricted area wall to challenge the drive!
    const tx = holder.x + (defHoopX - holder.x) * 0.42;
    const ty = holder.y + (defHoopY - holder.y) * 0.42;
    const action = maybeAIDefensivePlay(engine, e, holder, defHoopX, defHoopY, dt, 1.15);
    return { tx, ty, sprint: true, stance: true, action };
  }

  // Standard Gravity-Aware Help Positioning + Passing-Lane Denial on elite shooters
  const shooterGravity = clamp(
    (((mark.player.attrs.three ?? 60) - 45) * 0.88 + ((mark.player.attrs.offIQ ?? 65) - 60) * 0.25 + (mark.player.badges?.includes('Deep Range') ? 14 : 0)) / 65,
    0.10, 1.35
  );
  let helpSag = clamp(0.42 - shooterGravity * 0.28 + ((gp.helpDefense ?? 58) - 55) * 0.0022, 0.06, 0.52);
  if (scheme === 'full_press') helpSag *= 0.48; // Tighter deny in full-court press!
  if (ballDistHoop < 15.5) {
    // Weak-side help collapses / tags the roller, creating authentic NBA drive-and-kick windows!
    helpSag = Math.min(0.66, helpSag + (shooterGravity < 0.78 ? 0.24 : 0.12));
  }
  const tx = mark.x + (defHoopX - mark.x) * helpSag;
  const ty = mark.y + (defHoopY - mark.y) * (helpSag * 0.68);
  const dTarget = dist(e.x, e.y, tx, ty);
  return {
    tx,
    ty,
    sprint: dTarget > 7.0,
    stance: dTarget < 3.5 && dist(e.x, e.y, mark.x, mark.y) < 8.5,
    action: null,
  };
}

/**
 * Decides if an AI on-ball or help defender actively reaches for a steal or jumps to contest!
 */
function maybeAIDefensivePlay(engine, def, holder, defHoopX, defHoopY, dt, aggMult = 1.0) {
  if (!def || !holder || def.stunTimer > 0) return null;
  const d = dist(def.x, def.y, holder.x, holder.y);

  // 1. Disciplined, selective steal poke only when ball handler exposes the ball or defender is an elite ball-hawk!
  if (d < 3.4 && (!def.aiStealCooldown || def.aiStealCooldown <= 0)) {
    const prot = evaluateDribbleProtection(holder, def, W);
    const stlAttr = def.player.attrs.steal ?? 65;
    const hndAttr = holder.player.attrs.handle ?? 70;
    if (prot.exposed || stlAttr >= 78) {
      const exposedBonus = prot.exposed ? 1.55 : 0.38;
      const perSecChance = clamp((0.09 + (stlAttr - hndAttr) * 0.004) * exposedBonus * aggMult, 0.02, 0.28);
      if (Math.random() < perSecChance * dt) {
        def.aiStealCooldown = randRange(3.2, 5.4);
        return { type: 'steal_poke', target: holder };
      }
    }
  }

  // 2. Active closeout contest if user/CPU shooter is actively pulling up!
  if (d < 5.0 && engine.shotMeter?.active && engine.shotMeter?.playerId === holder.id && def.z <= 0.1) {
    const iq = def.player.attrs.defIQ ?? 68;
    if (Math.random() < clamp(0.45 + (iq - 60) * 0.01, 0.30, 0.85) * dt * 12) {
      return { type: 'contest_jump', shooter: holder };
    }
  }
  return null;
}

function randRange(a, b) {
  return a + Math.random() * (b - a);
}
