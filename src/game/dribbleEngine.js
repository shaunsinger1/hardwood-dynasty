// Skill-Based Basketball Dribbling, Pro-Stick Gesture Interpreter & Real Traveling/Pickup Rules
// Traditional NBA 2K Pro-Stick controls (Left Stick = Move, Right Stick = Flick / Hold / Rotate),
// structured with a pluggable scheme registry so a future "Dual-Hand Sticks" scheme can be added later.

import { getEffectiveLimbs, evaluateDribbleProtection } from './limbBiomechanics.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export const DRIBBLE_BATTLE_CONFIG = {
  // Pro-Stick gesture thresholds (shared by Gamepad RS and Touch Pro-Stick)
  DEADZONE: 0.28,
  ACTIVATE_MAG: 0.56,
  HOLD_MS: 185,           // Holding steady >= 185ms triggers Hold moves (Hesi / Shammgod)
  ROTATE_RAD: 1.95,       // ~112° cumulative angular sweep within 380ms triggers Spin
  ROTATE_WINDOW_MS: 380,

  // Tight, realistic ball-to-body dribble pocket (in court feet)
  POCKET_OFFSET_BASE: 0.78,      // Much tighter & closer to hip than arcade float
  POCKET_OFFSET_CROUCH: 0.68,    // Tucked even tighter in protective / low dribble
  POCKET_BOUNCE_MAX: 1.95,       // Crisp waist-high peak (tighter for high-handle guards)
  POCKET_BOUNCE_MIN: 1.38,       // Low pocket on drives / elite handles

  // Repeat-move decay & anti-spam punishment
  REPEAT_WINDOW_MS: 9500,        // Defender remembers moves used in last 9.5 seconds
  REPEAT_DECAY_2ND: 0.62,        // 2nd identical move is 38% less effective
  REPEAT_DECAY_3RD: 0.28,        // 3rd+ spam is heavily read by defender
  SPAM_RECOVERY_PENALTY: -0.24,  // Triggering during recovery window tanks win odds
  SPAM_RECOVERY_TOV_ADD: 0.19,   // Triggering during recovery spikes turnover risk

  // Combo & timing rewards
  PLANT_TO_FLOW_COMBO_BONUS: 0.11, // Chaining a Plant move -> Flow move cleanly after recovery
  CLOSEOUT_TIMING_BONUS: 0.09,     // Catching a defender mid-lunge / closing out fast

  // Off-hand & fatigue scaling
  WEAK_HAND_THRESHOLD: 74,         // Below 74 off-hand tightens timing & raises TOV risk
  WEAK_HAND_TOV_SCALE: 0.0055,     // Per rating point below threshold
  WEAK_HAND_WIN_SCALE: 0.0042,
  FATIGUE_TURBO_LOW: 35,
  FATIGUE_STAMINA_LOW: 72,

  // Real NBA Traveling & Dead-Dribble Rules
  MAX_LEGAL_GATHER_STEPS: 2,       // Gather + 2 steps is legal; 3rd step without release = TRAVEL
  PIVOT_RADIUS_FT: 1.25,           // Max legal foot/body lean radius around pinned pivot foot
};

// Pluggable Dribble Control Schemes (2K Pro-Stick active now; cleanly extensible for Dual-Hand Sticks later)
export const DRIBBLE_CONTROL_SCHEMES = {
  pro_stick_2k: {
    id: 'pro_stick_2k',
    label: '2K Pro-Stick (Classic)',
    description: 'Left Stick moves player; Right Stick flicks, holds & rotates execute dribble moves.',
    active: true,
  },
};

const SCHEME_STORAGE_KEY = 'hd_dribble_scheme_v1';

export function loadDribbleControlScheme() {
  try {
    const saved = localStorage.getItem(SCHEME_STORAGE_KEY);
    return (saved && DRIBBLE_CONTROL_SCHEMES[saved]) ? saved : 'pro_stick_2k';
  } catch {
    return 'pro_stick_2k';
  }
}

export function saveDribbleControlScheme(schemeId) {
  if (!DRIBBLE_CONTROL_SCHEMES[schemeId]) return;
  try {
    localStorage.setItem(SCHEME_STORAGE_KEY, schemeId);
  } catch {
    // ignore storage errors
  }
}

// All 9 Authentic Basketball Dribble Moves split into:
// - 'flow' (keeps player moving smoothly)
// - 'plant' (slows, brakes, or plants player to freeze/read the defender)
export const DRIBBLE_MOVES = {
  // ---- FLOWING / MOMENTUM MOVES (Keep moving) ----
  crossover: {
    id: 'crossover',
    label: 'Crossover',
    callout: 'CROSSOVER!',
    category: 'flow',
    switchesHand: true,
    duration: 0.24,
    recovery: 0.24,
    turboCost: 8,
    flashiness: 0.35,
    baseCleanWin: 0.22,
    baseSmallWin: 0.34,
    baseTurnover: 0.055,
    keepSpeedMult: 0.96,
    forwardBurst: 9.5,
    lateralBurst: 10.5,
  },
  between_legs: {
    id: 'between_legs',
    label: 'Between the Legs',
    callout: 'BETWEEN THE LEGS!',
    category: 'flow',
    switchesHand: true,
    duration: 0.26,
    recovery: 0.23,
    turboCost: 7,
    flashiness: 0.28,
    baseCleanWin: 0.19,
    baseSmallWin: 0.38,
    baseTurnover: 0.032, // Very tight & protected under legs!
    keepSpeedMult: 0.94,
    forwardBurst: 8.2,
    lateralBurst: 9.2,
  },
  behind_back: {
    id: 'behind_back',
    label: 'Behind the Back',
    callout: 'BEHIND THE BACK!',
    category: 'flow',
    switchesHand: true,
    duration: 0.27,
    recovery: 0.27,
    turboCost: 10,
    flashiness: 0.65,
    baseCleanWin: 0.27,
    baseSmallWin: 0.32,
    baseTurnover: 0.072,
    keepSpeedMult: 0.98,
    forwardBurst: 8.8,
    lateralBurst: 12.2,
  },
  spin: {
    id: 'spin',
    label: 'Spin Move',
    callout: 'SPIN MOVE!',
    category: 'flow',
    switchesHand: true,
    duration: 0.33,
    recovery: 0.34,
    turboCost: 13,
    flashiness: 0.80,
    baseCleanWin: 0.31,
    baseSmallWin: 0.27,
    baseTurnover: 0.105, // Big payoff, high strip risk if defender reads it!
    keepSpeedMult: 1.02,
    forwardBurst: 13.5,
    lateralBurst: 7.2,
  },
  in_and_out: {
    id: 'in_and_out',
    label: 'In-and-Out',
    callout: 'IN & OUT!',
    category: 'flow',
    switchesHand: false, // Fakes cross, keeps ball in same hand!
    duration: 0.23,
    recovery: 0.22,
    turboCost: 7,
    flashiness: 0.32,
    baseCleanWin: 0.20,
    baseSmallWin: 0.36,
    baseTurnover: 0.038,
    keepSpeedMult: 1.00,
    forwardBurst: 11.4,
    lateralBurst: 4.5,
  },

  // ---- PACE-CHANGE / PLANT MOVES (Slow, brake, or plant player) ----
  hesitation: {
    id: 'hesitation',
    label: 'Hesitation',
    callout: 'HESI!',
    category: 'plant',
    switchesHand: false,
    duration: 0.28,
    recovery: 0.22,
    turboCost: 5,
    flashiness: 0.26,
    baseCleanWin: 0.18,
    baseSmallWin: 0.40,
    baseTurnover: 0.028,
    keepSpeedMult: 0.24, // Hard pace-change slow/plant!
    forwardBurst: 1.2,
    lateralBurst: 1.5,
  },
  shammgod: {
    id: 'shammgod',
    label: 'Shammgod',
    callout: 'SHAMMGOD!!',
    category: 'plant',
    switchesHand: true,
    duration: 0.35,
    recovery: 0.38,
    turboCost: 14,
    flashiness: 0.95, // Flashiest move: huge ankle-breaker upside, high turnover risk!
    baseCleanWin: 0.36,
    baseSmallWin: 0.22,
    baseTurnover: 0.145,
    keepSpeedMult: 0.22, // Plants & extends bait hand, then snaps!
    forwardBurst: 4.0,
    lateralBurst: 12.8,
  },
  snatch_back: {
    id: 'snatch_back',
    label: 'Snatch Back',
    callout: 'SNATCH BACK!',
    category: 'plant',
    switchesHand: false,
    duration: 0.30,
    recovery: 0.28,
    turboCost: 10,
    flashiness: 0.58,
    baseCleanWin: 0.28,
    baseSmallWin: 0.34,
    baseTurnover: 0.062,
    keepSpeedMult: 0.10, // Full brake + hop backward for jumper separation!
    forwardBurst: -10.5,
    lateralBurst: 2.2,
  },
  stutter_step: {
    id: 'stutter_step',
    label: 'Stutter Step',
    callout: 'STUTTER!',
    category: 'plant',
    switchesHand: false,
    duration: 0.26,
    recovery: 0.21,
    turboCost: 6,
    flashiness: 0.30,
    baseCleanWin: 0.19,
    baseSmallWin: 0.39,
    baseTurnover: 0.030,
    keepSpeedMult: 0.28, // Quick choppy footwork slow-down!
    forwardBurst: 1.8,
    lateralBurst: 2.6,
  },
};

export const ALL_DRIBBLE_MOVE_IDS = Object.keys(DRIBBLE_MOVES);

/**
 * Tracks continuous Right-Stick samples (Gamepad or Touch Pro-Stick)
 * and emits structured gestures: 'flick', 'hold', or 'rotate'.
 */
export class ProStickTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.fired = false;
    this.startTime = 0;
    this.peakMag = 0;
    this.peakX = 0;
    this.peakY = 0;
    this.lastAngle = null;
    this.cumSweep = 0;
  }

  /**
   * Feed normalized stick vector (rx, ry in [-1..1]) and timestamp in ms.
   * Returns null or `{ gesture: 'flick' | 'hold' | 'rotate', rx, ry, sweepDir }`.
   */
  update(rx, ry, nowMs = performance.now()) {
    const mag = Math.hypot(rx, ry);
    const { DEADZONE, ACTIVATE_MAG, HOLD_MS, ROTATE_RAD, ROTATE_WINDOW_MS } = DRIBBLE_BATTLE_CONFIG;

    if (mag >= ACTIVATE_MAG) {
      const ang = Math.atan2(ry, rx);
      if (!this.active) {
        this.active = true;
        this.fired = false;
        this.startTime = nowMs;
        this.peakMag = mag;
        this.peakX = rx;
        this.peakY = ry;
        this.lastAngle = ang;
        this.cumSweep = 0;
        return null;
      }

      if (mag > this.peakMag) {
        this.peakMag = mag;
        this.peakX = rx;
        this.peakY = ry;
      }

      // Accumulate angular rotation sweep (shortest signed delta)
      if (this.lastAngle !== null) {
        let da = ang - this.lastAngle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        this.cumSweep += da;
      }
      this.lastAngle = ang;

      const elapsed = nowMs - this.startTime;
      if (!this.fired) {
        // 1. Rotation detected (Spin Move!)
        if (Math.abs(this.cumSweep) >= ROTATE_RAD && elapsed <= ROTATE_WINDOW_MS) {
          this.fired = true;
          return {
            gesture: 'rotate',
            rx,
            ry,
            sweepDir: this.cumSweep >= 0 ? 1 : -1,
          };
        }
        // 2. Steady Hold detected (Hesitation or Shammgod!)
        if (elapsed >= HOLD_MS && Math.abs(this.cumSweep) < 0.85) {
          this.fired = true;
          return {
            gesture: 'hold',
            rx,
            ry,
            sweepDir: 0,
          };
        }
      }
      return null;
    }

    // Stick returned inside deadzone: if active and not yet fired, emit Flick!
    if (mag < DEADZONE && this.active) {
      const wasFired = this.fired;
      const elapsed = nowMs - this.startTime;
      const outX = this.peakX;
      const outY = this.peakY;
      this.reset();
      if (!wasFired && elapsed < HOLD_MS + 70) {
        return { gesture: 'flick', rx: outX, ry: outY, sweepDir: 0 };
      }
    }
    return null;
  }
}

/**
 * Translates a Pro-Stick gesture ('flick' | 'hold' | 'rotate') + world-space stick direction
 * into one of the 9 basketball dribble moves (or post-up moves if posting!).
 */
export function resolveProStickMove({
  scheme = 'pro_stick_2k',
  gesture,
  worldX,
  worldY,
  facing = 0,
  dribbleHand = 'right',
  moveSpeed = 0,
  isPosting = false,
}) {
  // Extensible scheme switch — 'pro_stick_2k' is active; future 'dual_hand_sticks' plugs in here
  if (scheme !== 'pro_stick_2k') {
    // Fallback to pro_stick_2k until additional schemes are enabled
  }

  // Project world stick direction into player-relative axes:
  // fwd > 0 = toward where player is facing (hoop); latRight > 0 = player's RIGHT side!
  const fx = Math.cos(facing);
  const fy = Math.sin(facing);
  const rx = -Math.sin(facing);
  const ry = Math.cos(facing);
  const fwd = worldX * fx + worldY * fy;
  const latRight = worldX * rx + worldY * ry;

  // Determine whether stick points toward ball-hand side or off-hand side
  const ballIsRight = dribbleHand !== 'left';
  const towardBallHand = ballIsRight ? latRight : -latRight; // > 0 = same side as ball, < 0 = off-hand side

  if (isPosting) {
    if (gesture === 'rotate') return 'post_spin';
    if (gesture === 'hold') return 'shimmy';
    return fwd < -0.25 ? 'shimmy' : 'drop_step';
  }

  // 1. Rotation -> Spin Move!
  if (gesture === 'rotate') {
    return 'spin';
  }

  // 2. Hold -> Hesitation (same-hand / back) OR Shammgod (off-hand / forward bait!)
  if (gesture === 'hold') {
    if (towardBallHand < -0.25 && fwd > -0.25) return 'shammgod';
    return 'hesitation';
  }

  // 3. Flicks:
  // Straight forward toward hoop/defender -> Stutter Step!
  if (fwd > 0.62 && Math.abs(latRight) < 0.55) {
    return 'stutter_step';
  }
  // Straight back away from hoop -> Snatch Back (when moving fast) OR Behind the Back!
  if (fwd < -0.58 && Math.abs(latRight) < 0.55) {
    return moveSpeed > 7.2 ? 'snatch_back' : 'behind_back';
  }
  // Diagonally back toward off-hand -> Between the Legs!
  if (towardBallHand < -0.25 && fwd < -0.20) {
    return 'between_legs';
  }
  // Toward ball-hand side -> In-and-Out!
  if (towardBallHand > 0.25) {
    return 'in_and_out';
  }
  // Toward off-hand side -> Crossover!
  return 'crossover';
}

/**
 * Ensures an entity has clean dribble-battle, recovery, pickup & traveling state.
 */
export function ensureEntityDribbleState(e, dominantHand = 'right') {
  if (!e) return;
  if (!e.dribbleState) e.dribbleState = 'triple_threat'; // 'triple_threat' | 'live' | 'picked_up'
  if (typeof e.dribbleRecovery !== 'number') e.dribbleRecovery = 0;
  if (!Array.isArray(e.recentMoves)) e.recentMoves = [];
  if (typeof e.lastMoveCategory !== 'string') e.lastMoveCategory = null;
  if (typeof e.lastMoveEndedAt !== 'number') e.lastMoveEndedAt = 0;
  if (typeof e.gatherSteps !== 'number') e.gatherSteps = 0;
  if (typeof e.gatherStepDist !== 'number') e.gatherStepDist = 0;
  if (typeof e.pivotX !== 'number') e.pivotX = e.x || 47;
  if (typeof e.pivotY !== 'number') e.pivotY = e.y || 25;
  if (!e.pivotFoot) e.pivotFoot = dominantHand === 'right' ? 'left' : 'right';
  if (typeof e.deadDribbleJabUsed !== 'boolean') e.deadDribbleJabUsed = false;
}

/**
 * Resets a player's dribble state on catching a pass, rebounding, or starting a possession.
 */
export function resetDribbleOnCatch(e) {
  if (!e) return;
  const limbs = getEffectiveLimbs(e.player);
  e.dribbleState = 'triple_threat';
  e.dribbleRecovery = 0;
  e.gatherSteps = 0;
  e.gatherStepDist = 0;
  e.pivotX = e.x;
  e.pivotY = e.y;
  e.pivotFoot = limbs.dominantHand === 'right' ? 'left' : 'right';
  e.deadDribbleJabUsed = false;
  e.dribbleHand = limbs.dominantHand;
}

/**
 * Permanently picks up the dribble for the rest of this possession touch!
 * Once picked up, the player CANNOT start dribbling again until they pass or shoot.
 */
export function pickUpDribble(e, reason = 'manual') {
  if (!e) return false;
  if (e.dribbleState === 'picked_up') return false;
  if (e.dribbleState === 'live') {
    e.dribbleState = 'picked_up';
    e.pivotX = e.x;
    e.pivotY = e.y;
    e.gatherSteps = 0;
    e.gatherStepDist = 0;
    e.deadDribbleJabUsed = false;
    e.pickupReason = reason;
    return true;
  }
  return false;
}

/**
 * Skill-based 4-outcome dribble battle resolver!
 * Outcomes: 'clean_win' | 'small_win' | 'neutral' | 'turnover'
 */
export function resolveDribbleBattle({
  offEntity,
  defEntity,
  moveId,
  nowMs = performance.now(),
  boxStamina = 90,
  courtW = 50,
  rng = Math.random,
}) {
  const move = DRIBBLE_MOVES[moveId] || DRIBBLE_MOVES.crossover;
  const offPlayer = offEntity?.player || {};
  const defPlayer = defEntity?.player || null;
  const offLimbs = getEffectiveLimbs(offPlayer);
  ensureEntityDribbleState(offEntity, offLimbs.dominantHand);

  const fromHand = offEntity.dribbleHand === 'left' ? 'left' : 'right';
  const toHand = move.switchesHand ? (fromHand === 'right' ? 'left' : 'right') : fromHand;
  const fromHandRating = fromHand === 'left' ? offLimbs.leftHand : offLimbs.rightHand;
  const toHandRating = toHand === 'left' ? offLimbs.leftHand : offLimbs.rightHand;
  const activeMoveHandRating = Math.min(fromHandRating, toHandRating) * 0.65 + Math.max(fromHandRating, toHandRating) * 0.35;
  const usingWeakOffHand = (fromHand !== offLimbs.dominantHand) || (toHand !== offLimbs.dominantHand);

  // 1. Repeat move decay (defender reads repeated moves in the last 9.5s!)
  const recent = (offEntity.recentMoves || []).filter(m => nowMs - m.at <= DRIBBLE_BATTLE_CONFIG.REPEAT_WINDOW_MS);
  const sameCount = recent.filter(m => m.id === move.id).length;
  const repeatMult = sameCount === 0
    ? 1.0
    : sameCount === 1
      ? DRIBBLE_BATTLE_CONFIG.REPEAT_DECAY_2ND
      : DRIBBLE_BATTLE_CONFIG.REPEAT_DECAY_3RD;
  const repeatTovAdd = sameCount === 0 ? 0 : sameCount === 1 ? 0.055 : 0.14;

  // 2. Recovery spam check vs. smart Plant -> Flow combo timing!
  const isSpamming = (offEntity.dribbleRecovery || 0) > 0.02;
  const cleanComboWindow = !isSpamming
    && offEntity.lastMoveCategory === 'plant'
    && move.category === 'flow'
    && (nowMs - (offEntity.lastMoveEndedAt || 0)) <= 1250;

  // 3. Ratings comparison (Handle + First Step + IQ vs. POA Defense + Lateral + Def IQ + Steal)
  const offHandle = offPlayer.attrs?.handle ?? 75;
  const offStep = offPlayer.attrs?.firstStep ?? offPlayer.attrs?.speed ?? 75;
  const offIQ = offPlayer.attrs?.offIQ ?? 74;
  const offScore = offHandle * 0.48 + activeMoveHandRating * 0.24 + offStep * 0.18 + offIQ * 0.10;

  let defScore = 66;
  let defSteal = 62;
  let defClosingOut = false;
  let defTight = false;
  let protAfter = { shielded: false, exposed: false, stealRiskMult: 1.0 };

  if (defEntity && defPlayer) {
    const dPoa = defPlayer.attrs?.poaD ?? defPlayer.attrs?.perimD ?? 72;
    const dLat = defPlayer.attrs?.lateral ?? defPlayer.attrs?.speed ?? 72;
    const dIQ = defPlayer.attrs?.defIQ ?? 72;
    defSteal = defPlayer.attrs?.steal ?? 68;
    defScore = dPoa * 0.40 + dLat * 0.28 + dIQ * 0.22 + defSteal * 0.10 + (defEntity.isDefStance ? 6.5 : 0);

    const dx = offEntity.x - defEntity.x;
    const dy = offEntity.y - defEntity.y;
    const d = Math.hypot(dx, dy) + 0.01;
    defTight = d < 4.6;
    // Defender closing out / lunging toward handler gives offense a timing edge!
    const approachSpd = ((defEntity.vx || 0) * (dx / d)) + ((defEntity.vy || 0) * (dy / d));
    defClosingOut = approachSpd > 4.2 && d < 6.2;

    protAfter = evaluateDribbleProtection({ ...offEntity, dribbleHand: toHand }, defEntity, courtW);
  }

  const ratingDiff = (offScore - defScore) * 0.0065;

  // 4. Weak off-hand timing & turnover penalty
  const weakGap = Math.max(0, DRIBBLE_BATTLE_CONFIG.WEAK_HAND_THRESHOLD - activeMoveHandRating);
  const offHandWinPen = usingWeakOffHand ? -(weakGap * DRIBBLE_BATTLE_CONFIG.WEAK_HAND_WIN_SCALE) : 0;
  const offHandTovAdd = usingWeakOffHand ? (weakGap * DRIBBLE_BATTLE_CONFIG.WEAK_HAND_TOV_SCALE * (0.7 + move.flashiness * 0.6)) : 0;

  // 5. Fatigue (both live turbo and game box stamina)
  const turbo = offEntity.turbo ?? 100;
  const fatigueFactor = (turbo < DRIBBLE_BATTLE_CONFIG.FATIGUE_TURBO_LOW ? (DRIBBLE_BATTLE_CONFIG.FATIGUE_TURBO_LOW - turbo) / 35 : 0)
    + (boxStamina < DRIBBLE_BATTLE_CONFIG.FATIGUE_STAMINA_LOW ? (DRIBBLE_BATTLE_CONFIG.FATIGUE_STAMINA_LOW - boxStamina) / 50 : 0);
  const fatigueWinPen = -fatigueFactor * 0.10;
  const fatigueTovAdd = fatigueFactor * (0.065 + move.flashiness * 0.05);

  // 6. Compute final 4-outcome probabilities!
  const timingBonus = (cleanComboWindow ? DRIBBLE_BATTLE_CONFIG.PLANT_TO_FLOW_COMBO_BONUS : 0)
    + (defClosingOut ? DRIBBLE_BATTLE_CONFIG.CLOSEOUT_TIMING_BONUS : 0)
    + (isSpamming ? DRIBBLE_BATTLE_CONFIG.SPAM_RECOVERY_PENALTY : 0);
  const shieldBonus = protAfter.shielded ? 0.055 : protAfter.exposed ? -0.055 : 0;

  let pTurnover = move.baseTurnover * (defTight ? 1.15 : 0.45)
    + repeatTovAdd
    + offHandTovAdd
    + fatigueTovAdd
    + (isSpamming ? DRIBBLE_BATTLE_CONFIG.SPAM_RECOVERY_TOV_ADD : 0)
    + (defSteal - offHandle) * 0.0024;
  if (protAfter.exposed) pTurnover *= 1.32;
  else if (protAfter.shielded) pTurnover *= 0.72;
  if (!defEntity) pTurnover *= 0.25; // Open-court move rarely turnovers unless dead tired + weak off-hand spam
  pTurnover = clamp(pTurnover, 0.008, 0.48);

  let pClean = (move.baseCleanWin + ratingDiff + timingBonus + shieldBonus + offHandWinPen + fatigueWinPen) * repeatMult;
  pClean = clamp(pClean, 0.03, 0.62);

  let pSmall = (move.baseSmallWin + ratingDiff * 0.55 + (cleanComboWindow ? 0.05 : 0) + offHandWinPen * 0.5) * Math.max(0.45, repeatMult);
  pSmall = clamp(pSmall, 0.08, 0.52);

  // Ensure probabilities never exceed 1.0 (remaining mass is 'neutral')
  const totalNonNeutral = pTurnover + pClean + pSmall;
  if (totalNonNeutral > 0.94) {
    const scale = 0.94 / totalNonNeutral;
    pTurnover *= scale;
    pClean *= scale;
    pSmall *= scale;
  }

  const roll = rng();
  let outcome = 'neutral';
  if (roll < pTurnover) outcome = 'turnover';
  else if (roll < pTurnover + pClean) outcome = 'clean_win';
  else if (roll < pTurnover + pClean + pSmall) outcome = 'small_win';

  // Record move into recent history for repeat decay & combo tracking
  recent.push({ id: move.id, at: nowMs });
  if (recent.length > 6) recent.shift();
  offEntity.recentMoves = recent;
  offEntity.lastMoveCategory = move.category;
  offEntity.lastMoveEndedAt = nowMs + move.duration * 1000;
  offEntity.dribbleRecovery = move.duration + move.recovery;

  return {
    move,
    outcome, // 'clean_win' | 'small_win' | 'neutral' | 'turnover'
    fromHand,
    toHand,
    usingWeakOffHand,
    isSpamming,
    cleanComboWindow,
    repeatCount: sameCount,
    probs: { pClean, pSmall, pTurnover, pNeutral: Math.max(0, 1 - pClean - pSmall - pTurnover) },
    defenderStun: outcome === 'clean_win'
      ? (0.54 + move.flashiness * 0.24)
      : outcome === 'small_win'
        ? (0.22 + move.flashiness * 0.08)
        : 0,
    burstScale: outcome === 'clean_win' ? 1.24 : outcome === 'small_win' ? 1.02 : 0.72,
  };
}
