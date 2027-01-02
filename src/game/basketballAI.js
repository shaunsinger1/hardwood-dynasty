// Real Competitive NBA Basketball Tactical AI Engine
// Drives authentic 5v5 team offense (transition, Pick & Roll, Horns, Pin-Down, Post-Up, 5-Out, Star Iso,
// drive-and-kick, extra pass, 1v1 dribble creation) and fierce team defense (Man-to-Man with shading,
// P&R Drop/Switch/Trap, Help-the-Helper rim rotation, 2-3 Zone, Full-Court Press, Double Hot Star,
// active shot contests/blocks, steal pokes, and rebounding box-outs).

import { COURT_DIMS } from './constants.js';
import { getLiveGameContext } from './gameContext.js';
import { computeBrainOffense, computeBrainDefense, computePumpFakeBiteChance, estimateShotPPP, pickSmartDribbleMove } from './playerBrain.js';

export { getLiveGameContext, computePumpFakeBiteChance };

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
 * Evaluate shot quality (0.0 to 1.0) using the Tier 0/2 PPP model.
 */
export function evaluateAIShotQuality(shooter, hoopX, hoopY, atkRight, contest, shotClock, isTransition = false) {
  const { ppp } = estimateShotPPP(shooter, {
    hoopX,
    hoopY,
    atkRight,
    isTransition,
    clockState: { shotClock },
    reads: {},
  }, contest, { perceived: false });
  return clamp(ppp / 1.65, 0, 1);
}

/**
 * Choose the smartest NBA dribble move for an AI ball handler given spacing & defender stance.
 */
export function pickAIDribbleMove(handler, primaryDef, dHoop) {
  return pickSmartDribbleMove(handler, primaryDef, dHoop, null);
}

/**
 * Tier 1 -> Tier 2 Offensive AI Entry Point (Advantage -> Sustain -> Finish / Reset + BBIQ + Motor).
 */
export function computeOffensiveAI(engine, e, dt) {
  const ctx = getLiveGameContext(engine);
  return computeBrainOffense(engine, e, ctx, dt);
}

/**
 * Tier 1 -> Tier 2 Defensive AI Entry Point (Back-Line QB, Watching Hips, Help-the-Helper, Lock-In & Foul Discipline).
 */
export function computeDefensiveAI(engine, e, dt) {
  const ctx = getLiveGameContext(engine);
  return computeBrainDefense(engine, e, ctx, dt);
}
