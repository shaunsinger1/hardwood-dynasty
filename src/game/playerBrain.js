// Tier 2 Individual Player Basketball IQ Brain ("playerBrain.js")
// Filters the shared Tier 1 `gameContext` through each player's effective BBIQ,
// Read-Depth Tier (1 / 2 / 3), Personality (Selflessness, Ego, Competitiveness),
// and Floor General / Defensive Anchor Aura.
//
// Offense runs on true NBA "Advantage -> Sustain -> Finish / Reset" basketball.
// Defense runs on BBIQ-differentiated help-the-helper, foul-trouble discipline,
// ball-watching vulnerability, and scheme coordination.

import { COURT_DIMS } from './constants.js';
import { getEffectiveLimbs, evaluateDribbleProtection } from './limbBiomechanics.js';
import { BBIQ_CONFIG } from './bbiqConfig.js';
import { isThreePointSpot, isCornerThreeSpot } from './gameContext.js';

const L = COURT_DIMS.LENGTH;
const W = COURT_DIMS.WIDTH;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function randRange(a, b) {
  return a + Math.random() * (b - a);
}

/**
 * Tier 0 + Tier 2 Expected Points Per Possession (PPP) valuation for a shot from entity `e`'s current spot.
 * `perceived = true` adds BBIQ-scaled evaluation noise so low-IQ players occasionally misjudge bad shots as good.
 */
export function estimateShotPPP(e, ctx, contest = 0, { perceived = false, readProfile = null } = {}) {
  const cfg = BBIQ_CONFIG.ppp;
  const attrs = e.player?.attrs || {};
  const d = dist(e.x, e.y, ctx.hoopX, ctx.hoopY);
  const is3 = isThreePointSpot(e.x, e.y, ctx.atkRight);
  const isC3 = isCornerThreeSpot(e.x, e.y, ctx.atkRight);
  const shotClock = ctx.clockState?.shotClock ?? 24;

  const threeAttr = attrs.three ?? 65;
  const midAttr = attrs.mid ?? 68;
  const closeAttr = attrs.close ?? 72;
  const layupAttr = attrs.layup ?? 74;
  const dunkAttr = attrs.dunk ?? 65;
  const postAttr = attrs.post ?? 58;

  let ppp = 0.25;
  let shotZone = 'deep';
  if (d < 6.5) {
    shotZone = 'rim';
    const fin = Math.max(layupAttr, dunkAttr, closeAttr);
    ppp = cfg.rimOpen + (fin - 72) * cfg.attrScale - contest * cfg.rimContestDrop;
    if (ctx.isTransition) ppp += cfg.transitionRimBonus;
  } else if (d < 12.2) {
    shotZone = 'paint';
    ppp = cfg.floaterBase + (closeAttr - 72) * cfg.attrScale - contest * cfg.floaterContestDrop;
    if (e.isPosting && postAttr >= 72) ppp += cfg.postSealBonus;
  } else if (is3 && d < 28.5) {
    shotZone = isC3 ? 'corner3' : 'ab3';
    if (threeAttr < 64 && shotClock > 4.0) {
      ppp = 0.28; // Non-shooters know not to fire 3s unless the clock expires
    } else {
      const base3 = isC3 ? cfg.corner3Base : cfg.ab3Base;
      ppp = base3 + (threeAttr - 72) * (cfg.attrScale * 1.45) - contest * cfg.threeContestDrop;
      if ((e.catchShootTimer || 0) > 0 && contest < 0.42) ppp += cfg.catchShootBonus;
      if ((e.driveKickBoostTimer || 0) > 0 && contest < 0.45) ppp += cfg.driveKickBonus;
    }
  } else if (!is3 && d < 22.5) {
    shotZone = 'mid';
    ppp = cfg.midBase + (midAttr - 72) * (cfg.attrScale * 1.25) - contest * cfg.midContestDrop;
    if (e.isPosting && postAttr >= 72) ppp += cfg.postSealBonus;
  } else {
    ppp = shotClock <= 2.3 ? 0.52 : 0.08;
  }

  // Hot / cold hand awareness
  const read = readProfile || ctx.reads?.[e.id];
  if ((read?.hotStreak ?? 0) >= 2) ppp += cfg.hotHandBonus;
  else if ((read?.hotStreak ?? 0) <= -3) ppp += cfg.coldHandPenalty;

  const truePPP = clamp(ppp, 0.05, 1.85);
  if (!perceived) return { ppp: truePPP, truePPP, shotZone, d, is3 };

  // Low-BBIQ perception noise: raw players misjudge contested pull-ups & miss value gaps!
  const noiseAmp = read?.evalNoise ?? 0.08;
  const egoBias = ((read?.personality?.ego ?? 60) - 60) * 0.0022;
  const perceivedPPP = clamp(truePPP + randRange(-noiseAmp, noiseAmp) + egoBias, 0.05, 1.85);
  return { ppp: perceivedPPP, truePPP, shotZone, d, is3 };
}

/**
 * Pick best shot type given position, defender contest, and finishing profile.
 */
function pickShotType(e, dHoop, contest) {
  const dunkAttr = e.player?.attrs?.dunk ?? 60;
  const postAttr = e.player?.attrs?.post ?? 55;
  if (dHoop < 5.9 && dunkAttr >= 68 && contest < 0.72) return 'dunk';
  if (dHoop < 7.8) return 'layup';
  if (dHoop < 12.2 && e.isPosting && postAttr >= 72) return 'post_hook';
  if (dHoop < 12.5 && contest >= 0.28) return 'floater';
  return 'jumper';
}

/**
 * Smart NBA dribble move picker tuned to spacing, defender distance, and BBIQ.
 */
export function pickSmartDribbleMove(handler, primaryDef, dHoop, readProfile) {
  const attrs = handler.player?.attrs || {};
  const handle = attrs.handle ?? 70;
  const three = attrs.three ?? 68;
  const speed = attrs.speed ?? 72;
  const spd = Math.hypot(handler.vx || 0, handler.vy || 0);
  const defD = primaryDef ? dist(handler.x, handler.y, primaryDef.x, primaryDef.y) : 9;
  const tier = readProfile?.readTier ?? 2;

  if (dHoop > 18 && dHoop < 27 && three >= 78 && spd > 5.5 && defD < 4.6 && Math.random() < (tier >= 2 ? 0.34 : 0.22)) {
    return 'snatch_back';
  }
  if (defD < 3.4 && spd > 7.2 && Math.random() < 0.32) {
    return 'spin';
  }
  if (handle >= 86 && tier >= 2 && defD < 4.8 && Math.random() < 0.14) {
    return 'shammgod';
  }
  if (spd < 4.5 && Math.random() < 0.36) {
    return Math.random() < 0.52 ? 'hesitation' : 'stutter_step';
  }
  const pool = handle >= 80
    ? ['crossover', 'between_legs', 'behind_back', 'in_and_out', 'hesitation']
    : (speed >= 76 ? ['crossover', 'between_legs', 'in_and_out'] : ['crossover', 'hesitation', 'between_legs']);
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Compute BBIQ-aware pump-fake bite probability (exported for CourtEngine pump-fake resolution too!).
 */
export function computePumpFakeBiteChance(defEntity, ctx) {
  const iqCfg = BBIQ_CONFIG.iq;
  const read = ctx?.reads?.[defEntity.id];
  const defIQ = read?.effDefIQ ?? (defEntity.player?.attrs?.defIQ ?? 68);
  const iqNorm = clamp((defIQ - 45) / 50, 0, 1);
  return clamp(iqCfg.pumpFakeBiteLowIQ - iqNorm * (iqCfg.pumpFakeBiteLowIQ - iqCfg.pumpFakeBiteHighIQ), 0.10, 0.76);
}

/**
 * Evaluate passing candidates filtered by the handler's BBIQ Read-Depth Tier (1 / 2 / 3)!
 * - Tier 1 (<68): Only sees immediate 1st-layer reads (within 24 ft, same half/side of floor).
 * - Tier 2 (68-82): Sees rollers, dunker-spot bigs, and paint-collapse drive-and-kick windows.
 * - Tier 3 (83+): Sees the entire court — cross-court weak-side skip passes, mismatches, & hot hands!
 */
function evaluatePassOptions(engine, e, otherMates, ctx, readProfile, playName) {
  const tier = readProfile?.readTier ?? 2;
  const beingDoubled = ctx.advantage.type === 'double_team' || ctx.advantage.type === 'post_double';
  const results = [];

  for (const m of otherMates) {
    // Anti-ping-pong: don't immediately pass right back to who just passed to you unless doubled or late clock
    if (!beingDoubled && engine.shotClock > 5.2 && m.id === engine.lastPasserId && (e.holdTimer || 0) < 1.35) {
      continue;
    }

    const passDist = dist(e.x, e.y, m.x, m.y);
    const crossCourtY = Math.abs(m.y - e.y);
    const isSkipPass = crossCourtY >= 19 || passDist >= 26;

    // BBIQ Read-Depth Gate!
    // Low-IQ (Tier 1) literally DOES NOT SEE cross-court weak-side skip passes!
    if (tier === 1 && isSkipPass && !beingDoubled) continue;
    // Tier 2 only spots cross-court skips when the shooter is wide open after a paint collapse
    if (tier === 2 && isSkipPass && ctx.possessionPhase !== 'advantage' && !beingDoubled) continue;

    const mMatch = ctx.matchups[m.id];
    const mc = mMatch?.contest ?? engine.getContestLevel(m);
    const md = mMatch?.dHoop ?? dist(m.x, m.y, ctx.hoopX, ctx.hoopY);
    const mRead = ctx.reads[m.id];

    // Estimate teammate's expected shot PPP if we hit them right now!
    const { truePPP: mateShotPPP } = estimateShotPPP(m, ctx, mc, { perceived: false, readProfile: mRead });

    // Discount slightly for passing-lane risk (high-IQ passers see lane traffic accurately; low-IQ miss it!)
    const laneRisk = computePassLaneRisk(e, m, engine.getTeamEntities(ctx.defSide));
    const seenLaneRisk = tier >= 3 ? laneRisk : tier === 2 ? laneRisk * 0.72 : laneRisk * 0.35;

    let passValue = mateShotPPP - seenLaneRisk * 0.45;
    let reason = 'swing';

    const isRoller = engine.screenActive?.screenerId === m.id && engine.screenActive?.rolled;
    const isDunkerSpot = md < 8.5 && m.slot >= 3 && mc < 0.45;
    const isSkipOpen = ctx.advantage.skipTargetId === m.id && tier >= 3;
    const isMismatch = mMatch?.mismatchType && tier >= 2;
    const isPostSeal = playName === 'Post-Up' && m.slot >= 3 && md < 12 && mc < 0.60;

    if (md < 8.5 && mc < 0.48) {
      passValue += 0.24;
      reason = isRoller ? 'roller' : isDunkerSpot ? 'dunker_spot' : 'cutter';
    } else if (isSkipOpen) {
      passValue += 0.22; // Elite Floor General cross-court skip pass!
      reason = 'skip_pass';
    } else if (ctx.advantage.type === 'paint_collapse' && mMatch?.isThree && (m.player.attrs?.three ?? 60) >= 70 && mc < 0.34) {
      passValue += 0.18;
      reason = 'drive_kick';
    } else if (isMismatch && (mMatch.mismatchType === 'post' || mMatch.mismatchType === 'foul_trouble')) {
      passValue += (tier >= 3 ? 0.18 : 0.10);
      reason = 'mismatch_feed';
    } else if (isPostSeal && (engine.tactics?.passesThisPoss || 0) < 2) {
      passValue += 0.14;
      reason = 'post_entry';
    } else if (crossCourtY > 15 && mc < 0.38 && (e.holdTimer || 0) > 1.15 && (engine.tactics?.passesThisPoss || 0) < 3) {
      // Clean weak-side reversal to reset the defense
      passValue = Math.max(passValue, 0.96);
      reason = 'reversal';
    }

    // Feed the hot hand! (Tier 2+ notices who's cooking)
    if (tier >= 2 && (mRead?.hotStreak ?? 0) >= 2 && mc < 0.40) {
      passValue += 0.10;
    }

    results.push({ m, passValue, mateShotPPP, mc, md, isSkipPass, laneRisk, reason });
  }

  results.sort((a, b) => b.passValue - a.passValue);
  return results;
}

/**
 * Geometric passing-lane traffic check (0 = wide open lane, 1 = defender directly in the passing line).
 */
function computePassLaneRisk(from, to, defenders) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 4) return 0;
  let worst = 0;
  for (const d of defenders) {
    const t = clamp(((d.x - from.x) * dx + (d.y - from.y) * dy) / lenSq, 0, 1);
    if (t < 0.16 || t > 0.86) continue; // Ignore passer's and receiver's direct hip defenders
    const px = from.x + dx * t;
    const py = from.y + dy * t;
    const perpD = dist(d.x, d.y, px, py);
    if (perpD < 3.4) {
      const stlFactor = (d.player?.attrs?.steal ?? 65) / 85;
      worst = Math.max(worst, clamp((1 - perpD / 3.4) * stlFactor, 0, 1));
    }
  }
  return worst;
}

/**
 * Tier 2 Offensive Brain: runs "Advantage -> Sustain -> Finish / Reset" through each player's BBIQ!
 */
export function computeBrainOffense(engine, e, ctx, dt) {
  const tactics = engine.tactics;
  const { hoopX, hoopY, atkRight, atkDir, isTransition, inFrontCourt } = ctx;
  const mates = engine.getTeamEntities(e.side);
  const opps = engine.getTeamEntities(ctx.defSide);
  const offState = tactics[e.side];
  const playName = e.side === engine.userSide && engine.userSide !== 'spectate'
    ? (engine.activePlay || offState.play)
    : offState.play;

  const holder = ctx.holderId ? engine.getEntity(ctx.holderId) : null;
  const isHolder = holder && holder.id === e.id;
  const read = ctx.reads[e.id] || { effOffIQ: 68, readTier: 2, cadence: 0.48, evalNoise: 0.09, personality: {} };
  const pers = read.personality || {};

  // Sync live possession phase into tactics for HUD / debugging transparency
  if (tactics) {
    tactics.possessionPhase = ctx.possessionPhase;
  }

  // ===== 1. SHOT IN FLIGHT -> CRASH GLASS OR SPRINT BACK ON TRANSITION D! =====
  if (engine.ball.state === 'shot') {
    const isBig = e.slot >= 3 || (e.player.attrs?.oreb ?? 55) >= 72;
    if (isBig) {
      const sideOff = e.slot === 3 ? -3.4 : 3.4;
      return { tx: hoopX - atkDir * 4.5, ty: clamp(hoopY + sideOff, 14, 36), sprint: true, action: null };
    }
    return { tx: clamp(L / 2 - atkDir * 6, 18, L - 18), ty: e.slot === 0 ? 25 : (e.y < 25 ? 16 : 34), sprint: true, action: null };
  }

  // ===== 2. ACTIVE BALL SCREENER (PLANT -> ROLL OR POP!) =====
  if (engine.screenActive && engine.screenActive.screenerId === e.id) {
    const sc = engine.screenActive;
    if (sc.rolled) {
      if (sc.popOut) {
        return { tx: hoopX - atkDir * 24.5, ty: sc.y < 25 ? 12.5 : 37.5, sprint: true, action: null };
      }
      return { tx: hoopX - atkDir * 4.2, ty: clamp(hoopY + (sc.y < 25 ? -2.2 : 2.2), 18, 32), sprint: true, action: null };
    }
    return { tx: sc.x, ty: sc.y, sprint: dist(e.x, e.y, sc.x, sc.y) > 4.2, action: null };
  }

  // ===== 3. BALL HANDLER (TIER 0 LAWS + TIER 1 CONTEXT + TIER 2 BBIQ) =====
  if (isHolder) {
    engine.aiDecisionTimer -= dt;
    e.holdTimer = (e.holdTimer || 0) + dt;
    e.driveCommitTimer = Math.max(0, (e.driveCommitTimer || 0) - dt);

    const myMatch = ctx.matchups[e.id];
    const dHoop = myMatch?.dHoop ?? dist(e.x, e.y, hoopX, hoopY);
    const contest = myMatch?.contest ?? engine.getContestLevel(e);
    const nearestDef = [...opps].sort((a, b) => dist(e.x, e.y, a.x, a.y) - dist(e.x, e.y, b.x, b.y))[0];
    const defD = nearestDef ? dist(e.x, e.y, nearestDef.x, nearestDef.y) : 99;
    const otherMates = mates.filter(m => m.id !== e.id);
    const isNonCreator = e.slot >= 3 || (e.player.attrs?.handle ?? 65) < 68;
    const primaryCreator = [...otherMates].sort(
      (a, b) => ((b.slot === 0 ? 18 : 0) + (b.player.attrs?.handle ?? 65)) - ((a.slot === 0 ? 18 : 0) + (a.player.attrs?.handle ?? 65))
    )[0];

    const myShot = estimateShotPPP(e, ctx, contest, { perceived: true, readProfile: read });
    const beingDoubled = ctx.advantage.type === 'double_team' || ctx.advantage.type === 'post_double';

    // 3A. BACKCOURT: INSTANT BIG-TO-GUARD OUTLET OR FAST-BREAK HIT-AHEAD!
    if (!inFrontCourt) {
      if (isNonCreator && primaryCreator && e.holdTimer > 0.22 && engine.aiDecisionTimer <= 0.14) {
        if ((ctx.matchups[primaryCreator.id]?.contest ?? 0) < 0.65 && primaryCreator.id !== engine.lastPasserId) {
          engine.aiDecisionTimer = read.cadence;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: primaryCreator } };
        }
      }
      if (engine.aiDecisionTimer <= 0 && e.holdTimer > 0.28) {
        const aheadMate = otherMates
          .filter(m => m.id !== engine.lastPasserId && (atkRight ? m.x > e.x + 13 : m.x < e.x - 13))
          .map(m => ({ m, c: ctx.matchups[m.id]?.contest ?? 0.5, d: dist(m.x, m.y, hoopX, hoopY), risk: computePassLaneRisk(e, m, opps) }))
          .filter(o => o.c < 0.36 && (read.readTier >= 2 ? o.risk < 0.45 : true))
          .sort((a, b) => a.d - b.d)[0];
        if (aheadMate && (isNonCreator || read.readTier >= 2 || Math.random() < 0.50)) {
          engine.aiDecisionTimer = read.cadence;
          return { tx: e.x, ty: e.y, sprint: true, action: { type: 'pass', target: aheadMate.m } };
        }
      }
      return { tx: hoopX - atkDir * 22, ty: clamp(e.y * 0.5 + 25 * 0.5, 13, 37), sprint: true, action: null };
    }

    // 3B. TIER 0 LAW: DEAD DRIBBLE ('picked_up') -> IMMEDIATE PASS OR SHOT!
    if (e.dribbleState === 'picked_up') {
      const passOpts = evaluatePassOptions(engine, e, otherMates, ctx, read, playName);
      if (myShot.ppp >= 0.96 || engine.shotClock <= 3.5 || !passOpts.length) {
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: pickShotType(e, dHoop, contest) } };
      }
      return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: passOpts[0].m } };
    }

    // 3C. PAINT FINISH OR RIM-COLLAPSE DROP-OFF/KICKOUT!
    const isDunker = (e.player.attrs?.dunk ?? 60) >= 72;
    const rimTriggerDist = isDunker && contest < 0.55 ? 5.6 : 6.4;
    if (dHoop < rimTriggerDist) {
      // High-BBIQ (Tier 2+) reads a hard rim wall and dumps off to the dunker spot / corner shooter instead of forcing into a swat!
      if (contest >= 0.54 && read.readTier >= 2 && engine.shotClock > 3.2) {
        const dropOpts = evaluatePassOptions(engine, e, otherMates, ctx, read, playName);
        if (dropOpts[0] && dropOpts[0].passValue >= myShot.ppp + 0.14) {
          e.driveCommitTimer = 0;
          engine.aiDecisionTimer = read.cadence;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: dropOpts[0].m } };
        }
      }
      e.driveCommitTimer = 0;
      engine.aiDecisionTimer = read.cadence + 0.15;
      return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: pickShotType(e, dHoop, contest) } };
    }

    // 3D. RHYTHM CATCH-AND-SHOOT (Fire cleanly when open in rhythm — high-IQ checks for extra "good-to-great" pass!)
    if ((e.catchShootTimer > 0.18 || e.driveKickBoostTimer > 0) && contest < 0.36 && e.holdTimer > 0.16 && engine.aiDecisionTimer <= 0.16) {
      if (myShot.ppp >= BBIQ_CONFIG.ppp.minAcceptPPP.normal + 0.08) {
        // High-IQ selfless players still check for a wide-open extra pass ("good to great")!
        if (read.readTier >= 3 && (pers.selflessness ?? 65) >= 72) {
          const extra = evaluatePassOptions(engine, e, otherMates, ctx, read, playName)[0];
          if (extra && extra.mateShotPPP >= myShot.truePPP + 0.24 && extra.laneRisk < 0.25) {
            engine.aiDecisionTimer = read.cadence;
            return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: extra.m } };
          }
        }
        engine.aiDecisionTimer = read.cadence + 0.15;
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: pickShotType(e, dHoop, contest) } };
      }
    }

    // 3E. TIER 2 BBIQ DECISION TICK (Cadence scales cleanly from 0.30s for 95 IQ to 0.72s for 50 IQ!)
    if (engine.aiDecisionTimer <= 0) {
      const nextTick = randRange(read.cadence * 0.85, read.cadence * 1.35);
      const inPaintDrive = e.driveCommitTimer > 0 && dHoop < 17 && !beingDoubled && contest < 0.56;

      // 0) Big/non-creator on the perimeter with no open shot -> hand off to floor general!
      if (isNonCreator && dHoop > 15.5 && myShot.ppp < 1.02 && primaryCreator && e.holdTimer > 0.42 && primaryCreator.id !== engine.lastPasserId && engine.shotClock > 4.5) {
        if ((ctx.matchups[primaryCreator.id]?.contest ?? 0.5) < 0.60) {
          engine.aiDecisionTimer = nextTick;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: primaryCreator } };
        }
      }

      // 1) Evaluate "Good-to-Great" Pass Options (filtered by Read-Depth Tier 1 / 2 / 3)
      const passOpts = evaluatePassOptions(engine, e, otherMates, ctx, read, playName);
      const bestPass = passOpts[0] || null;
      const iqCfg = BBIQ_CONFIG.iq;
      const selflessness = pers.selflessness ?? 65;
      const ego = pers.ego ?? 60;
      const goodToGreatGap = clamp(
        iqCfg.goodToGreatBaseGap - (selflessness - 65) * iqCfg.selflessnessWeight + (ego - 65) * iqCfg.egoWeight,
        -0.04, 0.34
      );

      // 2) Shot-Clock Thresholds (Tier 0 clock law + Lock-In offensive patience when stopping an opponent run!)
      const pppCfg = BBIQ_CONFIG.ppp.minAcceptPPP;
      const lockInPatience = ctx.offLockedIn && engine.shotClock > 6.5 ? BBIQ_CONFIG.lockIn.offensePatienceBonus : 0;
      const minShotPPP = (engine.shotClock <= 2.3 ? pppCfg.buzzer
        : engine.shotClock <= 5.5 ? pppCfg.lateClock
        : engine.shotClock > 15.5 && !isTransition ? pppCfg.earlyClock
        : pppCfg.normal) + lockInPatience;

      // Should we make an IMMEDIATE advantage pass (open cutter/roller, skip pass, double-team escape, or good-to-great extra pass)?
      const allowPass = beingDoubled
        || (bestPass && (bestPass.reason === 'roller' || bestPass.reason === 'dunker_spot' || bestPass.reason === 'cutter' || bestPass.reason === 'skip_pass'))
        || e.holdTimer >= BBIQ_CONFIG.tempo.minHoldBeforeSwingSec
        || (dHoop < 14 && contest >= 0.50);

      if (bestPass && allowPass && !inPaintDrive && engine.shotClock > 3.0) {
        const passBeatsMyShot = bestPass.passValue >= myShot.ppp + goodToGreatGap;
        const passIsHighValue = bestPass.passValue >= (beingDoubled ? 0.78 : (dHoop < 14 && contest >= 0.50 ? 0.94 : 1.08));
        if (beingDoubled || (passIsHighValue && (passBeatsMyShot || myShot.ppp < minShotPPP))) {
          engine.aiDecisionTimer = nextTick;
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: bestPass.m } };
        }
      }

      // 3) Take a high-PPP NBA shot (or pump-fake a flying closeout defender!)
      if ((myShot.ppp >= minShotPPP && !inPaintDrive) || (dHoop < 9.2 && myShot.ppp >= 0.90) || (engine.shotClock <= 2.4 && dHoop < 30)) {
        const defFlying = nearestDef && Math.hypot(nearestDef.vx || 0, nearestDef.vy || 0) > 8.8 && defD < 5.6 && defD > 2.2;
        if (defFlying && e.dribbleState === 'triple_threat' && read.effOffIQ >= 72 && engine.shotClock > 6 && Math.random() < 0.36) {
          engine.aiDecisionTimer = nextTick * 0.75;
          e.driveCommitTimer = 1.35; // Attack the flying closeout!
          return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pump_fake' } };
        }
        engine.aiDecisionTimer = nextTick + 0.14;
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'shoot', shotType: pickShotType(e, dHoop, contest) } };
      }

      // 4) NEUTRAL HALF-COURT CREATION ACTIONS (Create an advantage instead of wandering!)
      // 4a) Mismatch Attack (Tier 2+ BBIQ recognizes speed or 5-foul mismatch on own defender and attacks immediately!)
      const hasMyMismatch = read.readTier >= 2 && myMatch?.mismatchType && (myMatch.mismatchType === 'speed' || myMatch.mismatchType === 'foul_trouble');
      if (hasMyMismatch && !isNonCreator && dHoop > 8 && dHoop < 26 && engine.shotClock > 4.5 && e.driveCommitTimer <= 0) {
        if (nearestDef && defD < 5.8 && (!e.anim || e.anim.timer <= 0.05) && (e.dribbleRecovery || 0) <= 0.05 && Math.random() < 0.55) {
          const moveId = pickSmartDribbleMove(e, nearestDef, dHoop, read);
          e.driveCommitTimer = moveId === 'snatch_back' ? 0 : 1.45;
          engine.aiDecisionTimer = nextTick;
          return { tx: e.x, ty: e.y, sprint: true, action: { type: 'dribble_move', moveId } };
        }
        e.driveCommitTimer = 1.45;
        engine.aiDecisionTimer = nextTick;
        return { tx: hoopX - atkDir * 2.6, ty: clamp(hoopY + (nearestDef && e.y >= nearestDef.y ? 3.2 : -3.2), 14, 36), sprint: true, action: null };
      }

      // 4b) Call a High Pick & Roll / Pick & Pop to create a 2-on-1 advantage!
      if (
        !engine.screenActive &&
        !isNonCreator &&
        (tactics.screensThisPoss || 0) < 2 &&
        dHoop >= 17.5 && dHoop <= 30 &&
        engine.shotClock >= 7.2 &&
        (playName === 'Pick & Roll' || playName === 'Horns' || Math.random() < (read.readTier >= 2 ? 0.48 : 0.30))
      ) {
        engine.aiDecisionTimer = nextTick + 0.12;
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'call_screen' } };
      }

      // 4c) Low-Post Seal Backdown & Move
      if (dHoop < 12.5 && (e.player.attrs?.post ?? 55) >= 70 && defD < 4.8) {
        e.isPosting = true;
        engine.aiDecisionTimer = nextTick;
        const pMoves = ['drop_step', 'post_spin', 'shimmy'];
        return { tx: hoopX - atkDir * 4.5, ty: hoopY + (e.y < 25 ? -3 : 3), sprint: false, action: { type: 'post_move', moveId: pMoves[Math.floor(Math.random() * pMoves.length)] } };
      }

      // 4d) 1v1 Dribble Creation -> Commit to Driving the Gap!
      if (
        nearestDef &&
        !isNonCreator &&
        defD < 5.8 &&
        engine.shotClock >= 4.0 &&
        (!e.anim || e.anim.timer <= 0.05) &&
        (e.dribbleRecovery || 0) <= 0.05 &&
        (tactics.movesThisPoss || 0) < 2 &&
        Math.random() < (0.34 + ((e.player.attrs?.handle ?? 70) - 65) * 0.009)
      ) {
        const moveId = pickSmartDribbleMove(e, nearestDef, dHoop, read);
        e.driveCommitTimer = moveId === 'snatch_back' ? 0 : randRange(BBIQ_CONFIG.tempo.driveCommitMinSec, BBIQ_CONFIG.tempo.driveCommitMaxSec);
        engine.aiDecisionTimer = nextTick;
        return { tx: e.x, ty: e.y, sprint: true, action: { type: 'dribble_move', moveId } };
      }

      // 4e) Committed Rim Slash into an Open Lane!
      const driveRating = ((e.player.attrs?.speed ?? 72) + (e.player.attrs?.handle ?? 70) + (e.player.attrs?.layup ?? 72)) / 3;
      const canSlash = !isNonCreator && e.holdTimer > 0.60 && dHoop > 7.5 && dHoop < 25.5 && (!nearestDef || nearestDef.stunTimer > 0.05 || contest < 0.42 || Boolean(engine.screenActive));
      if (canSlash && e.driveCommitTimer <= 0 && Math.random() < clamp(0.24 + (driveRating - 70) * 0.009, 0.18, 0.46)) {
        e.driveCommitTimer = randRange(BBIQ_CONFIG.tempo.driveCommitMinSec, BBIQ_CONFIG.tempo.driveCommitMaxSec);
        engine.aiDecisionTimer = nextTick + 0.15;
        return { tx: hoopX - atkDir * 2.6, ty: clamp(hoopY + (nearestDef && e.y >= nearestDef.y ? 3.2 : -3.2), 14, 36), sprint: true, action: null };
      }

      // 4f) Clean Reset Reversal if defense stayed square for >2s!
      if (bestPass && e.holdTimer > 2.0 && (tactics.passesThisPoss || 0) < BBIQ_CONFIG.tempo.maxPassesBeforeAttack && engine.shotClock > 5.0) {
        engine.aiDecisionTimer = nextTick;
        return { tx: e.x, ty: e.y, sprint: false, action: { type: 'pass', target: bestPass.m } };
      }

      engine.aiDecisionTimer = nextTick;
    }

    // 3F. ACTIVE BALL-HANDLER MOVEMENT (Curl off screens, Hip-Angle "In Jail" craft vs. downhill slash, or perimeter probe!)
    if (engine.screenActive && !engine.screenActive.rolled) {
      const sc = engine.screenActive;
      const dSc = dist(e.x, e.y, sc.x, sc.y);
      if (dSc > 3.6) {
        return { tx: sc.x - atkDir * 1.4, ty: sc.y + (sc.flipSide || 1) * 1.8, sprint: true, action: null, motorMult: read.motorSpeedMult };
      }
      e.driveCommitTimer = Math.max(e.driveCommitTimer || 0, 1.45);
      return { tx: hoopX - atkDir * 4.5, ty: clamp(sc.y + (sc.flipSide || 1) * 3.6, 12, W - 12), sprint: true, action: null, motorMult: read.motorSpeedMult };
    }

    const attackingRim = e.driveCommitTimer > 0
      || (nearestDef && nearestDef.stunTimer > 0.08)
      || (isTransition && contest < 0.40);
    if (attackingRim && dHoop < 28) {
      // Craft guards (Luka/CP3/SGA) who got their shoulder past the defender's hip put him "in jail" on their back
      // and control pace down the lane to read the rim protector; slashers explode full-speed straight to the rim!
      const holdInJail = ctx.advantage.defenderInJail && read.offArchetype === 'craft_creator' && dHoop > 7.5 && dHoop < 15.0;
      const avoidY = nearestDef ? (e.y >= nearestDef.y ? 3.0 : -3.0) : 0;
      return {
        tx: hoopX - atkDir * (holdInJail ? 6.2 : 2.5),
        ty: clamp(hoopY + avoidY, 15, 35),
        sprint: !holdInJail,
        action: null,
        motorMult: read.motorSpeedMult,
      };
    }

    // Probe cleanly around the 3PT arc / top of key while the set & off-ball action develop!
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
      motorMult: read.motorSpeedMult,
    };
  }

  // ===== 4. OFF-BALL OFFENSIVE PLAYERS: LIVING ADVANTAGE -> SUSTAIN -> FINISH / RESET ROLES! =====
  return computeOffBallRoleMovement(engine, e, ctx, holder, opps, playName, read);
}

/**
 * Living Off-Ball Roles driven by Archetype (Shooter vs Slasher vs Big), Defensive Reaction, and Offensive Motor!
 */
function computeOffBallRoleMovement(engine, e, ctx, holder, opps, playName, read) {
  const { hoopX, hoopY, atkRight, atkDir, isTransition } = ctx;
  const tactics = engine.tactics;
  const highMotor = (read.motor ?? 68) >= BBIQ_CONFIG.motor.highMotorThreshold;
  const lowMotor = (read.motor ?? 68) <= BBIQ_CONFIG.motor.lowMotorThreshold;
  const motorMult = read.motorSpeedMult ?? 1.0;

  // 4A. TRANSITION LANES (High-motor players sprint hard; low-motor players trail slower!)
  if (isTransition && holder && holder.side === e.side) {
    if (e.slot === 4) return { tx: hoopX - atkDir * 4.8, ty: hoopY, sprint: !lowMotor, action: null, motorMult };
    if (e.slot === 1 || e.slot === 2) return { tx: hoopX - atkDir * 7.2, ty: e.slot === 1 ? 3.6 : W - 3.6, sprint: !lowMotor, action: null, motorMult };
    return { tx: hoopX - atkDir * 24.5, ty: e.slot === 3 ? 18 : 32, sprint: highMotor, action: null, motorMult };
  }

  const myMatch = ctx.matchups[e.id];
  const myDef = myMatch?.defId ? engine.getEntity(myMatch.defId) : null;
  const myDefRead = myDef ? ctx.reads[myDef.id] : null;

  // 4B. LIVE ADVANTAGE SUSTAIN MODE (Drive or Post-Up: react to your defender based on YOUR ability!)
  const paintCollapse = holder && holder.side === e.side
    && (ctx.advantage.type === 'paint_collapse' || ctx.advantage.type === 'post_double' || dist(holder.x, holder.y, hoopX, hoopY) < 15.5);

  if (paintCollapse) {
    // 1) Deadly 3PT Shooter: HOLD the corner / 45° kickout window so the double-team/help gets punished by a 3!
    if (read.offArchetype === 'shooter' || (e.player.attrs?.three ?? 55) >= 74) {
      const cornerDepth = read.readTier >= 2 ? 2.4 : 4.2;
      const isCornerRole = e.slot === 1 || e.slot === 3 || Math.abs(e.y - 25) > 15;
      if (isCornerRole) {
        return {
          tx: atkRight ? 87.8 : 6.2,
          ty: e.y < 25 ? cornerDepth : W - cornerDepth,
          sprint: !lowMotor,
          action: null,
          motorMult,
        };
      }
      return {
        tx: atkRight ? 67.0 : L - 67.0,
        ty: holder.y < 25 ? 42.5 : 7.5,
        sprint: !lowMotor,
        action: null,
        motorMult,
      };
    }
    // 2) Slasher / Cutter: read your defender! If he turned his head / stepped toward the drive, KNIFE TO THE RIM!
    const defTurnedToBall = myDef && dist(myDef.x, myDef.y, holder.x, holder.y) < dist(e.x, e.y, holder.x, holder.y) - 1.5;
    if (read.offArchetype === 'slasher' && (defTurnedToBall || highMotor)) {
      return {
        tx: hoopX - atkDir * 4.8,
        ty: holder.y < 25 ? 30.5 : 19.5,
        sprint: true,
        action: null,
        motorMult,
      };
    }
    // 3) Paint Big: slide immediately to the opposite DUNKER SPOT just outside the paint lane (avoids 3-second violations!)
    if (e.slot >= 3 || read.offArchetype === 'paint_big') {
      return {
        tx: hoopX - atkDir * BBIQ_CONFIG.context.dunkerSpotDist,
        ty: holder.y < 25 ? 34.4 : 15.6,
        sprint: !lowMotor,
        action: null,
        motorMult,
      };
    }
  }

  // 4C. DYNAMIC BALL-SIDE SPACING & MOTOR-DRIVEN OFF-BALL MOTION (Neutral Half-Court)
  const baseRoles = getDynamicRoleSpots(playName, holder, atkRight, tactics.possessionElapsed || 0);
  const spot = baseRoles[e.slot % baseRoles.length];
  let tx = atkRight ? spot[0] : L - spot[0];
  let ty = spot[1];
  let sprint = false;

  if (playName === 'Pin-Down' && e.slot === 1) {
    const curlPhase = ((tactics.possessionElapsed || 0) % 4.4) / 4.4;
    if (curlPhase < 0.42) {
      tx = atkRight ? 84 : 10;
      ty = 36;
    } else {
      tx = atkRight ? 69 : 25;
      ty = 41.5;
      sprint = !lowMotor;
    }
  } else if (playName === 'Post-Up' && e.slot === 4) {
    e.isPosting = dist(e.x, e.y, tx, ty) < 3.6;
  } else if (myDef && holder && holder.side === e.side && (tactics.possessionElapsed || 0) > 1.6) {
    // BBIQ + MOTOR BACKDOOR CUT: Slashers & high-motor cutters punish overplaying or ball-watching defenders!
    const defOverplaying = dist(myDef.x, myDef.y, hoopX, hoopY) > dist(e.x, e.y, hoopX, hoopY) + 1.0;
    const defBallWatching = (myDefRead?.effDefIQ ?? 70) < read.effOffIQ - 8;
    const wantsToCut = read.offArchetype === 'slasher' || highMotor || (read.readTier >= 2 && read.offArchetype !== 'shooter');
    const cutCadence = (read.readTier >= 3 || highMotor) ? 2 : 3;
    const inCutWindow = ((Math.floor((tactics.possessionElapsed || 0) * 0.72) + e.slot) % cutCadence === 0);

    if (wantsToCut && (defOverplaying || (defBallWatching && read.readTier >= 2)) && inCutWindow && dist(e.x, e.y, hoopX, hoopY) > 11) {
      return {
        tx: hoopX - atkDir * 5.0,
        ty: hoopY + (e.y < 25 ? -3.4 : 3.4),
        sprint: true,
        action: null,
        motorMult,
      };
    }

    // Offensive Motor difference: high-motor players constantly V-cut & relocate with purpose; low-motor players coast!
    const motionAmp = highMotor ? 1.25 : lowMotor ? 0.35 : 0.90;
    const phase = (tactics.possessionElapsed || 0) * (highMotor ? 1.35 : 1.05) + e.slot * 1.7;
    const isCornerSpot = Math.abs(spot[1] - 25) > 18;
    if (isCornerSpot) {
      tx += atkDir * Math.sin(phase) * -2.0 * motionAmp;
      ty = clamp(ty + (ty < 25 ? 1 : -1) * (Math.sin(phase) * 1.2 + 0.8) * motionAmp, 2.4, W - 2.4);
    } else {
      tx += atkDir * Math.cos(phase) * 1.8 * motionAmp;
      ty = clamp(ty + Math.sin(phase) * 2.8 * motionAmp, 5.5, W - 5.5);
    }
    sprint = !lowMotor && dist(e.x, e.y, tx, ty) > (highMotor ? 4.8 : 6.8);
  }

  return { tx, ty, sprint, action: null, motorMult };
}

/**
 * Dynamic role spots that automatically mirror/exchange relative to ball side every ~3.5s.
 */
function getDynamicRoleSpots(playName, holder, atkRight, elapsed) {
  const PLAY_SPOTS = {
    '5-Out': [[60, 25], [68, 7], [68, 43], [86, 3.0], [86, 47.0]],
    'Pick & Roll': [[61, 25], [86, 3.2], [68, 42], [86, 46.8], [67, 22]],
    'Horns': [[59, 25], [86, 3.2], [86, 46.8], [69, 17], [69, 33]],
    'Pin-Down': [[62, 16], [82, 43], [86, 3.8], [77, 38], [80, 19]],
    'Post-Up': [[64, 14], [68, 39], [86, 46.2], [66, 28], [82, 17.5]],
    'Iso': [[65, 25], [86, 3.2], [86, 46.8], [65, 6.5], [65, 43.5]],
  };
  const base = (PLAY_SPOTS[playName] || PLAY_SPOTS['5-Out']).map(p => [...p]);
  const motionCycle = Math.floor(elapsed / 3.5);
  if (playName !== 'Post-Up' && playName !== 'Pin-Down' && (motionCycle % 2 === 1)) {
    if (holder && holder.y < 25) {
      const tmp = base[2]; base[2] = base[4]; base[4] = tmp;
    } else {
      const tmp = base[1]; base[1] = base[3]; base[3] = tmp;
    }
  }
  return base;
}

/**
 * Tier 2 BBIQ-Driven Defensive Brain:
 * - Back-Line Defensive Quarterback (C/PF) yells out screen sides & angles, giving guards an early head start!
 * - High-defIQ defenders watch HIPS, anticipate help-the-helper rotations, and stay disciplined in foul trouble.
 * - Lock-In mode (after giving up 3+ straight buckets) removes ball-watching and spikes defensive motor & focus!
 */
export function computeBrainDefense(engine, e, ctx, dt) {
  const tactics = engine.tactics;
  const offSide = ctx.offSide;
  const oppAtkRight = ctx.atkRight;
  const defHoopX = ctx.hoopX;
  const defHoopY = ctx.hoopY;
  const awayFromHoopDir = oppAtkRight ? -1 : 1;

  const defState = tactics[e.side];
  const scheme = defState?.defense || 'man_to_man';
  const pnrCov = defState?.pnrCoverage || 'drop';
  const team = e.side === 'home' ? engine.session.homeTeam : engine.session.awayTeam;
  const gp = team?.gameplan || {};
  const oppTeam = engine.getTeamEntities(offSide);
  const myTeam = engine.getTeamEntities(e.side);
  const holder = ctx.holderId ? engine.getEntity(ctx.holderId) : null;
  const read = ctx.reads[e.id] || { effDefIQ: 68, readTier: 2, motor: 68, motorSpeedMult: 1.0, foulDanger: false, isLockedIn: false, personality: {} };
  const motorMult = read.motorSpeedMult ?? 1.0;

  // 1. SHOT IN FLIGHT -> CONTEST JUMP & IMMEDIATE BOX-OUT!
  if (engine.ball.state === 'shot') {
    const mark = oppTeam.find(o => o.slot === e.slot) || oppTeam[e.slot % oppTeam.length];
    const info = engine.ball.shotInfo;
    if (info && info.t < 0.16 && info.shooterId && e.z <= 0.1) {
      const sh = engine.getEntity(info.shooterId);
      if (sh && dist(e.x, e.y, sh.x, sh.y) < 5.2 && Math.random() < clamp(0.35 + ((e.player.attrs?.block ?? 60) - 55) * 0.01, 0.25, 0.85)) {
        return { tx: sh.x, ty: sh.y, sprint: true, stance: false, action: { type: 'contest_jump', shooter: sh }, motorMult };
      }
    }
    if (mark) {
      const boxWeight = (read.readTier >= 2 || (read.motor ?? 68) >= 78) ? 0.46 : 0.30;
      const bx = mark.x + (defHoopX - mark.x) * boxWeight;
      const by = mark.y + (defHoopY - mark.y) * (boxWeight * 0.82);
      return {
        tx: clamp(bx, Math.min(defHoopX, defHoopX + awayFromHoopDir * 15), Math.max(defHoopX, defHoopX + awayFromHoopDir * 15)),
        ty: clamp(by, 11, 39),
        sprint: true,
        stance: true,
        action: null,
        motorMult,
      };
    }
  }

  // 2. TRANSITION DEFENSE: PROTECT THE PAINT FIRST!
  const ballInBackcourt = holder && (oppAtkRight ? holder.x < 46 : holder.x > 48);
  const behindBall = holder && (oppAtkRight ? e.x < holder.x - 1.5 : e.x > holder.x + 1.5);
  if (scheme !== 'full_press' && (ballInBackcourt || behindBall) && holder && holder.side === offSide) {
    const nearestToBall = [...myTeam].sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y))[0];
    if (nearestToBall && nearestToBall.id === e.id && !behindBall) {
      return {
        tx: holder.x + (defHoopX - holder.x) * 0.14,
        ty: holder.y + (defHoopY - holder.y) * 0.08,
        sprint: true,
        stance: dist(e.x, e.y, holder.x, holder.y) < 5.5,
        action: null,
        motorMult,
      };
    }
    if (behindBall) {
      return {
        tx: defHoopX + awayFromHoopDir * (e.slot >= 3 ? 6.5 : 15.5),
        ty: clamp(25 + (e.slot - 2) * 5.5, 10, 40),
        sprint: true,
        stance: false,
        action: null,
        motorMult,
      };
    }
  }

  // 3. 2-3 ZONE COVERAGE (Base landmarks — Layer 2 adds full Zone-vs-Zone-Buster chess!)
  if (scheme === 'zone_2_3') {
    const ZONE_2_3_BASE = [[68, 17], [68, 33], [82, 10], [82, 40], [82.5, 25]];
    const base = ZONE_2_3_BASE[e.slot % ZONE_2_3_BASE.length];
    let zx = oppAtkRight ? base[0] : L - base[0];
    let zy = base[1];
    const bx = holder ? holder.x : engine.ball.x;
    const by = holder ? holder.y : engine.ball.y;
    const shiftMult = (read.readTier >= 3 || read.isLockedIn) ? 0.39 : read.readTier === 2 ? 0.33 : 0.25;
    zx += clamp((bx - (oppAtkRight ? 68 : 26)) * 0.18, -4.5, 4.5);
    zy = clamp(zy + clamp((by - 25) * shiftMult, -7.8, 7.8), 5.2, W - 5.2);

    let stance = false;
    let action = null;
    if (holder && dist(holder.x, holder.y, zx, zy) < 10.5) {
      const closestZoneDef = [...myTeam].sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y))[0];
      if (closestZoneDef && closestZoneDef.id === e.id) {
        zx = holder.x + (defHoopX - holder.x) * 0.13;
        zy = holder.y + (defHoopY - holder.y) * 0.08;
        stance = dist(e.x, e.y, holder.x, holder.y) < 6.2;
        action = maybeSmartDefensivePlay(engine, e, holder, read, dt);
      }
    }
    return { tx: zx, ty: zy, sprint: dist(e.x, e.y, zx, zy) > 6.0, stance, action, motorMult };
  }

  // 4. MAN-TO-MAN, FULL-COURT PRESS & DOUBLE HOT STAR
  let mark = oppTeam.find(o => o.slot === e.slot) || oppTeam[e.slot % oppTeam.length];
  if (tactics.switchPairs && tactics.switchPairs.timer > 0) {
    if (e.id === tactics.switchPairs.defA) mark = oppTeam.find(o => o.id === tactics.switchPairs.offB) || mark;
    else if (e.id === tactics.switchPairs.defB) mark = oppTeam.find(o => o.id === tactics.switchPairs.offA) || mark;
  }
  if (!mark) return { tx: defHoopX + awayFromHoopDir * 10, ty: 25, sprint: false, stance: false, action: null, motorMult };

  const isBallMark = holder && holder.id === mark.id;
  const ballDistHoop = holder ? dist(holder.x, holder.y, defHoopX, defHoopY) : 38;

  // 4A. TRAP / DOUBLE-TEAM
  const shouldTrapBall = holder && !isBallMark && (
    (scheme === 'full_press' && (ballInBackcourt || Math.abs(holder.y - 25) > 16)) ||
    (scheme === 'double_star' && holder.id === tactics.doubleTargetId && ballDistHoop < 25)
  );
  if (shouldTrapBall) {
    const nonBallDefs = myTeam.filter(d => {
      const dm = oppTeam.find(o => o.slot === d.slot);
      return dm && dm.id !== holder.id;
    }).sort((a, b) => dist(a.x, a.y, holder.x, holder.y) - dist(b.x, b.y, holder.x, holder.y));
    if (nonBallDefs[0] && nonBallDefs[0].id === e.id && dist(e.x, e.y, holder.x, holder.y) < 16) {
      const trapSide = holder.y < 25 ? 2.1 : -2.1;
      return {
        tx: holder.x + (defHoopX - holder.x) * 0.10,
        ty: clamp(holder.y + trapSide, 3, W - 3),
        sprint: true,
        stance: dist(e.x, e.y, holder.x, holder.y) < 5.2,
        action: maybeSmartDefensivePlay(engine, e, holder, read, dt, 1.3),
        motorMult,
      };
    }
  }

  // 4B. ON-BALL DEFENDER: WATCHING HIPS, STRONG-HAND SHADING & BACK-LINE QB SCREEN CALLOUTS!
  if (isBallMark) {
    const limbs = getEffectiveLimbs(mark.player);
    const shadeForce = gp.forceWeakHand || read.effDefIQ >= 74 || read.isLockedIn;
    const domRight = limbs.dominantHand !== 'left';
    const shadeY = shadeForce ? ((oppAtkRight ? (domRight ? 1.15 : -1.15) : (domRight ? -1.15 : 1.15))) : 0;

    // Lock-In mode tightens on-ball cushion to deny easy rhythm looks!
    const lockTight = read.isLockedIn ? 0.02 : 0;
    const tightMult = Math.max(0.07, (scheme === 'full_press' ? 0.08 : ((mark.player.attrs?.three ?? 65) >= 78 ? 0.11 : 0.14)) - lockTight);
    let tx = mark.x + (defHoopX - mark.x) * tightMult;
    let ty = clamp(mark.y + (defHoopY - mark.y) * 0.06 + shadeY, 2.5, W - 2.5);
    let sprint = dist(e.x, e.y, mark.x, mark.y) > 5.2;

    // Back-Line Defensive Quarterback (Center/PF) calls out "SCREEN LEFT/RIGHT!" early -> wider reaction radius!
    const hasBacklineQB = Boolean(ctx.defAura?.leaderId && ctx.defAura?.isBackline);
    const screenAlertDist = hasBacklineQB ? 9.5 : 6.8;
    if (engine.screenActive && dist(mark.x, mark.y, engine.screenActive.x, engine.screenActive.y) < screenAlertDist) {
      const scrEnt = engine.getEntity(engine.screenActive.screenerId);
      const scrDef = scrEnt ? myTeam.find(d => d.slot === scrEnt.slot) : null;
      if (pnrCov === 'switch' && scrEnt && scrDef && dist(scrDef.x, scrDef.y, engine.screenActive.x, engine.screenActive.y) < 6.8) {
        tactics.switchPairs = { defA: e.id, offA: mark.id, defB: scrDef.id, offB: scrEnt.id, timer: 4.5 };
      } else {
        const effScreenIQ = read.effDefIQ + (hasBacklineQB ? BBIQ_CONFIG.aura.screenCalloutBoost : 0);
        const smartRead = effScreenIQ >= 68;
        const goOver = (mark.player.attrs?.three ?? 65) >= 73 ? smartRead : !smartRead;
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
    return { tx, ty, sprint, stance: dToBall < 6.5, action: maybeSmartDefensivePlay(engine, e, mark, read, dt), motorMult };
  }

  // 4C. OFF-BALL DEFENDER: P&R BIG COVERAGE, HELP-THE-HELPER RIM ROTATION & BALL-WATCHING!
  if (engine.screenActive && engine.screenActive.screenerId === mark.id && holder) {
    if (pnrCov === 'blitz' && !engine.screenActive.rolled) {
      return {
        tx: holder.x + (defHoopX - holder.x) * 0.14,
        ty: holder.y + (engine.screenActive.flipSide || 1) * 1.6,
        sprint: true,
        stance: true,
        action: maybeSmartDefensivePlay(engine, e, holder, read, dt, 1.15),
        motorMult,
      };
    }
    if (pnrCov === 'drop') {
      const tx = defHoopX + awayFromHoopDir * 9.5;
      const ty = clamp(25 + (holder.y - 25) * 0.30, 17, 33);
      return { tx, ty, sprint: dist(e.x, e.y, tx, ty) > 4.5, stance: true, action: null, motorMult };
    }
  }

  // Early Rim-Protection Rotation on Paint Collapse / Blow-By (High-defIQ / High-Motor / Lock-In rotates EARLY!)
  const rimRotRange = (read.readTier >= 3 || read.isLockedIn) ? 19.0 : read.readTier === 2 ? 15.5 : 11.5;
  const isRimProtector = e.slot === 4 || (e.player.attrs?.intD ?? 60) >= 78 || (e.player.attrs?.block ?? 60) >= 76;
  const driverAttacking = holder && (ctx.advantage.type === 'paint_collapse' || (ctx.advantage.type === 'blowby' && (read.readTier >= 2 || read.isLockedIn)));

  if (driverAttacking && isRimProtector && dist(e.x, e.y, defHoopX, defHoopY) < rimRotRange) {
    const tx = holder.x + (defHoopX - holder.x) * 0.42;
    const ty = holder.y + (defHoopY - holder.y) * 0.42;
    return { tx, ty, sprint: true, stance: true, action: maybeSmartDefensivePlay(engine, e, holder, read, dt, 1.1), motorMult };
  }

  // Help-the-Helper (Tier 2+ or Locked-In weak-side wing drops down to split the gap when the rim protector rotates!)
  if (driverAttacking && !isRimProtector && (read.readTier >= 2 || read.isLockedIn) && dist(mark.x, mark.y, defHoopX, defHoopY) > 15 && Math.sign(mark.y - 25) !== Math.sign((holder?.y ?? 25) - 25)) {
    const split = (read.readTier >= 3 || read.isLockedIn) ? 0.56 : 0.44;
    const tx = mark.x + (defHoopX - mark.x) * split;
    const ty = mark.y + (defHoopY - mark.y) * (split * 0.72);
    return { tx, ty, sprint: dist(e.x, e.y, tx, ty) > 4.8, stance: true, action: null, motorMult };
  }

  // Standard Shooter-Gravity Help Positioning + Low-IQ Ball-Watching Vulnerability (Eliminated during LOCK-IN!)
  const shooterGravity = clamp(
    (((mark.player.attrs?.three ?? 60) - 45) * 0.88 + ((mark.player.attrs?.offIQ ?? 65) - 60) * 0.25 + (mark.player.badges?.includes('Deep Range') ? 14 : 0)) / 65,
    0.10, 1.35
  );
  let helpSag = clamp(0.42 - shooterGravity * 0.28 + ((gp.helpDefense ?? 58) - 55) * 0.0022, 0.06, 0.52);
  if (scheme === 'full_press') helpSag *= 0.48;
  if (ballDistHoop < 15.5) {
    helpSag = Math.min(0.66, helpSag + (shooterGravity < 0.78 ? 0.24 : 0.12));
  }

  let ballWatchX = 0;
  let ballWatchY = 0;
  if (read.readTier === 1 && !read.isLockedIn && holder) {
    ballWatchX = clamp((holder.x - mark.x) * 0.12, -2.4, 2.4);
    ballWatchY = clamp((holder.y - mark.y) * 0.12, -2.4, 2.4);
  }

  const tx = mark.x + (defHoopX - mark.x) * helpSag + ballWatchX;
  const ty = mark.y + (defHoopY - mark.y) * (helpSag * 0.68) + ballWatchY;
  const dTarget = dist(e.x, e.y, tx, ty);
  return {
    tx,
    ty,
    sprint: dTarget > (read.isLockedIn ? 5.2 : 6.8),
    stance: dTarget < 3.5 && dist(e.x, e.y, mark.x, mark.y) < 8.5,
    action: null,
    motorMult,
  };
}

/**
 * Disciplined, BBIQ-aware steal pokes & closeout contests (respects foul trouble!).
 */
function maybeSmartDefensivePlay(engine, def, holder, readProfile, dt, aggMult = 1.0) {
  if (!def || !holder || def.stunTimer > 0) return null;
  const d = dist(def.x, def.y, holder.x, holder.y);

  // Foul-trouble restraint: Smart defenders (defIQ >= 72) sitting on 4-5 fouls do NOT recklessly reach!
  const foulDisciplined = readProfile?.foulDanger && (readProfile?.effDefIQ ?? 68) >= BBIQ_CONFIG.iq.foulTroubleDisciplineIQ;

  if (!foulDisciplined && d < 3.4 && (!def.aiStealCooldown || def.aiStealCooldown <= 0)) {
    const prot = evaluateDribbleProtection(holder, def, W);
    const stlAttr = def.player.attrs?.steal ?? 65;
    const hndAttr = holder.player.attrs?.handle ?? 70;
    if (prot.exposed || stlAttr >= 78 || (readProfile?.readTier === 1 && Math.random() < 0.35)) {
      const exposedBonus = prot.exposed ? 1.55 : 0.38;
      const perSecChance = clamp((0.09 + (stlAttr - hndAttr) * 0.004) * exposedBonus * aggMult, 0.02, 0.28);
      if (Math.random() < perSecChance * dt) {
        def.aiStealCooldown = randRange(3.2, 5.4);
        return { type: 'steal_poke', target: holder };
      }
    }
  }

  // Active closeout contest on user/CPU shot meter
  if (d < 5.0 && engine.shotMeter?.active && engine.shotMeter?.playerId === holder.id && def.z <= 0.1) {
    const iq = readProfile?.effDefIQ ?? (def.player.attrs?.defIQ ?? 68);
    if (Math.random() < clamp(0.45 + (iq - 60) * 0.01, 0.30, 0.85) * dt * 12) {
      return { type: 'contest_jump', shooter: holder };
    }
  }
  return null;
}
