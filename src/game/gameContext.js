// Tier 1 Shared Live Court-Read Engine ("gameContext")
// Computes the shared basketball reality once per ~0.12s:
//   - Possession phase (transition | neutral | advantage | late_clock)
//   - Live advantages (numbers break, blow-by, paint collapse & who got pulled open, open roller, mismatches)
//   - Floor General & Defensive Anchor auras (BBIQ x Leadership)
//   - Effective BBIQ & Read-Depth Tiers (1 | 2 | 3) for every player on the floor
//   - Clean hooks for Layer 2 (Scheme Recognition) and Layer 3 (Clock / Score / Stakes)

import { COURT_DIMS } from './constants.js';
import { ensurePlayerPersonality } from './personalityEngine.js';
import { BBIQ_CONFIG } from './bbiqConfig.js';

const L = COURT_DIMS.LENGTH;
const W = COURT_DIMS.WIDTH;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function isThreePointSpot(x, y, attackRight) {
  const hx = attackRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hy = COURT_DIMS.HOOP_Y;
  const inCornerZone = attackRight ? x > 80 : x < 14;
  if (inCornerZone && (y < COURT_DIMS.CORNER_THREE_Y || y > W - COURT_DIMS.CORNER_THREE_Y)) {
    return true;
  }
  return dist(x, y, hx, hy) >= COURT_DIMS.THREE_RADIUS;
}

export function isCornerThreeSpot(x, y, attackRight) {
  const inCornerZone = attackRight ? x > 79 : x < 15;
  return inCornerZone && (y < COURT_DIMS.CORNER_THREE_Y + 0.6 || y > W - COURT_DIMS.CORNER_THREE_Y - 0.6);
}

/**
 * Compute Floor General (offense) or Back-Line Defensive Quarterback (defense: Center/PF frontcourt anchor
 * who sees the whole floor in front of him and yells out screens, sides, and rotations!).
 */
function computeLeadershipAura(entities, isOffense) {
  const cfg = BBIQ_CONFIG.aura;
  let bestLeader = null;
  let bestScore = 0;

  for (const e of entities) {
    const pers = ensurePlayerPersonality(e.player);
    const iqAttr = isOffense ? (e.player.attrs?.offIQ ?? 68) : (e.player.attrs?.defIQ ?? 68);
    const combinedIQ = iqAttr * 0.55 + (pers.bballIq ?? 68) * 0.45;
    const lead = pers.leadership ?? 60;
    // On defense, the back-line frontcourt (C/PF, slot >= 3) has the whole-floor vantage point to quarterback!
    const vantageBonus = (!isOffense && e.slot >= 3) ? cfg.backlineSlotBonus : 0;
    const effLeaderIQ = combinedIQ + vantageBonus * 0.45;
    if (effLeaderIQ >= cfg.minLeaderIQ && lead >= cfg.minLeadership) {
      const score = (effLeaderIQ - cfg.minLeaderIQ) * 0.55 + (lead - cfg.minLeadership) * 0.45 + (vantageBonus * 0.25);
      if (score > bestScore) {
        bestScore = score;
        bestLeader = { id: e.id, name: e.player.lastName, combinedIQ, leadership: lead, isBackline: e.slot >= 3 };
      }
    }
  }

  if (!bestLeader) return { leaderId: null, leaderName: null, maxBoost: 0, isBackline: false };
  const cap = isOffense ? cfg.maxOffBoost : cfg.maxDefBoost;
  const maxBoost = clamp((bestScore / 18) * cap, 2.8, cap);
  return { leaderId: bestLeader.id, leaderName: bestLeader.name, maxBoost, isBackline: bestLeader.isBackline };
}

/**
 * Compute a player's effective offensive & defensive BBIQ, Motor ("oomph"), archetype role,
 * Lock-In focus bonus, Floor General / Back-Line QB aura, and fatigue.
 */
function buildPlayerReadProfile(e, session, aura, isOffenseSide, isLockedIn = false) {
  const iqCfg = BBIQ_CONFIG.iq;
  const auraCfg = BBIQ_CONFIG.aura;
  const motorCfg = BBIQ_CONFIG.motor;
  const lockCfg = BBIQ_CONFIG.lockIn;
  const pers = ensurePlayerPersonality(e.player);
  const attrs = e.player.attrs || {};
  const boxLine = session?.box?.[e.side]?.[e.id] || {};
  const stamina = boxLine.stamina ?? 92;

  const fatigueDrop = stamina < iqCfg.fatigueStartStamina
    ? clamp(((iqCfg.fatigueStartStamina - stamina) / iqCfg.fatigueStartStamina) * iqCfg.maxFatigueIQDrop, 0, iqCfg.maxFatigueIQDrop)
    : 0;

  const coachMult = auraCfg.coachabilityBase + ((pers.coachability ?? 65) / 100) * (1 - auraCfg.coachabilityBase);
  const auraBonus = (aura && aura.leaderId && aura.leaderId !== e.id) ? aura.maxBoost * coachMult : 0;

  const rawOffIQ = (attrs.offIQ ?? 68) * iqCfg.offAttrWeight + (pers.bballIq ?? 68) * iqCfg.personalityWeight;
  const rawDefIQ = (attrs.defIQ ?? 68) * iqCfg.defAttrWeight + (pers.bballIq ?? 68) * iqCfg.personalityWeight;

  // Lock-In mode (after giving up 3 straight buckets / 6+ pt run): sharpened focus & anticipation!
  const defLockBonus = (!isOffenseSide && isLockedIn) ? lockCfg.defIQBonus : 0;

  const effOffIQ = clamp(rawOffIQ + (isOffenseSide ? auraBonus : 0) - fatigueDrop, 35, 99);
  const effDefIQ = clamp(rawDefIQ + (!isOffenseSide ? auraBonus : 0) + defLockBonus - fatigueDrop, 35, 99);

  // Motor ("that extra oomph"): drives BOTH offensive off-ball activity AND defensive effort/closeouts!
  const rawMotor = (attrs.hustle ?? 68) * motorCfg.hustleWeight
    + (pers.competitiveness ?? 68) * motorCfg.compWeight
    + (pers.workEthic ?? 68) * motorCfg.workEthicWeight;
  const motor = clamp(rawMotor + (isLockedIn ? lockCfg.motorBonus : 0) - fatigueDrop * 0.65, 35, 99);
  const motorNorm = clamp((motor - 45) / 50, 0, 1);
  const motorSpeedMult = motorCfg.speedMultMin + motorNorm * (motorCfg.speedMultMax - motorCfg.speedMultMin);

  // Offensive ability identity (determines stay-spaced shooter vs. aggressive rim slasher vs. craft creator vs. big)
  const threeAttr = attrs.three ?? 62;
  const finAttr = Math.max(attrs.layup ?? 68, attrs.dunk ?? 62);
  const offArchetype = threeAttr >= 78 && finAttr < threeAttr + 4
    ? 'shooter'
    : (e.slot >= 3 && threeAttr < 72)
      ? 'paint_big'
      : (finAttr >= 76 && (attrs.speed ?? 70) >= 74 && threeAttr < 78)
        ? 'slasher'
        : ((attrs.handle ?? 68) >= BBIQ_CONFIG.duels.inJailMinHandle && effOffIQ >= BBIQ_CONFIG.duels.inJailMinOffIQ)
          ? 'craft_creator'
          : 'balanced';

  const activeIQ = isOffenseSide ? effOffIQ : effDefIQ;
  const readTier = activeIQ >= iqCfg.tier3Threshold ? 3 : activeIQ >= iqCfg.tier2Threshold ? 2 : 1;

  // Read speed: 95 IQ -> ~0.30s, 50 IQ -> ~0.72s
  const iqNorm = clamp((activeIQ - 45) / 50, 0, 1);
  const cadence = iqCfg.lowIQCadence - iqNorm * (iqCfg.lowIQCadence - iqCfg.highIQCadence);
  const evalNoise = iqCfg.lowIQEvalNoise - iqNorm * (iqCfg.lowIQEvalNoise - iqCfg.highIQEvalNoise);

  // Watching Hips discipline (high-defIQ stays locked on handler's hips; low-defIQ watches ball/eyes!)
  const defNorm = clamp((effDefIQ - 45) / 50, 0, 1);
  const hipDiscipline = BBIQ_CONFIG.duels.hipDisciplineLowIQ
    + defNorm * (BBIQ_CONFIG.duels.hipDisciplineHighIQ - BBIQ_CONFIG.duels.hipDisciplineLowIQ);

  const q = session?.quarter || 1;
  const pf = boxLine.pf ?? 0;
  const foulDanger = pf >= (q >= 4 ? BBIQ_CONFIG.context.foulTroubleThresholdQ4 : BBIQ_CONFIG.context.foulTroubleThresholdQ13);

  return {
    id: e.id,
    side: e.side,
    slot: e.slot,
    effOffIQ,
    effDefIQ,
    activeIQ,
    readTier,
    cadence,
    evalNoise,
    motor,
    motorSpeedMult,
    hipDiscipline,
    offArchetype,
    personality: pers,
    stamina,
    hotStreak: boxLine.hotStreak ?? 0,
    pts: boxLine.pts ?? 0,
    pf,
    foulDanger,
    isLockedIn,
    isFloorGeneral: isOffenseSide && aura?.leaderId === e.id,
    isDefQuarterback: !isOffenseSide && aura?.leaderId === e.id,
    auraBoostReceived: auraBonus,
  };
}

/**
 * Compute or return cached Tier 1 Live Game Context for the current possession tick.
 */
export function getLiveGameContext(engine, forceRefresh = false) {
  const now = engine.tactics?.possessionElapsed ?? 0;
  const cached = engine._gameContext;
  const samePoss = cached && cached.offSide === engine.possession && cached.holderId === engine.ball.holderId;
  if (!forceRefresh && samePoss && Math.abs(now - cached.atElapsed) < BBIQ_CONFIG.context.refreshSec) {
    return cached;
  }

  const offSide = engine.possession || 'home';
  const defSide = offSide === 'home' ? 'away' : 'home';
  const offEntities = engine.getTeamEntities(offSide);
  const defEntities = engine.getTeamEntities(defSide);
  const atkRight = engine.attackRight(offSide);
  const hoopX = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hoopY = COURT_DIMS.HOOP_Y;
  const atkDir = atkRight ? 1 : -1;
  const holder = engine.ball.holderId ? engine.getEntity(engine.ball.holderId) : null;

  // Lock-In Mode: team that just gave up 3+ straight buckets (6+ unanswered pts) flips into LOCK-IN focus!
  const activeRunSide = engine.tactics?.activeRunSide || null;
  const activeRunPts = engine.tactics?.activeRunPts || 0;
  const defLockedIn = activeRunSide === offSide && activeRunPts >= BBIQ_CONFIG.lockIn.triggerRunPts;
  const offLockedIn = activeRunSide === defSide && activeRunPts >= BBIQ_CONFIG.lockIn.triggerRunPts;

  // 1. Floor General & Back-Line Defensive Quarterback Auras
  const offAura = computeLeadershipAura(offEntities, true);
  const defAura = computeLeadershipAura(defEntities, false);

  // 2. Individual BBIQ + Motor + Personality + Lock-In + Foul-Trouble Profiles
  const reads = {};
  for (const e of offEntities) reads[e.id] = buildPlayerReadProfile(e, engine.session, offAura, true, offLockedIn);
  for (const e of defEntities) reads[e.id] = buildPlayerReadProfile(e, engine.session, defAura, false, defLockedIn);

  // 3. Matchup & Mismatch Scan (Speed, Post/Size, and 5-Foul Targets!)
  const matchups = {};
  const mismatches = [];
  for (const off of offEntities) {
    let def = null;
    let bestD = 999;
    for (const d of defEntities) {
      const dd = dist(off.x, off.y, d.x, d.y);
      if (dd < bestD) { bestD = dd; def = d; }
    }
    const defRead = def ? reads[def.id] : null;
    let mismatchType = null;
    let mismatchScore = 0;

    if (def) {
      const offSpd = (off.player.attrs?.speed ?? 70) * 0.6 + (off.player.attrs?.handle ?? 68) * 0.4;
      const defLat = (def.player.attrs?.lateral ?? def.player.attrs?.speed ?? 70) * 0.5 + (def.player.attrs?.perimD ?? 68) * 0.5;
      const speedGap = offSpd - defLat;

      const offPost = (off.player.attrs?.post ?? 55) * 0.55 + (off.player.attrs?.strength ?? 68) * 0.45;
      const defInt = (def.player.attrs?.intD ?? 64) * 0.55 + (def.player.attrs?.strength ?? 68) * 0.45;
      const postGap = offPost - defInt;

      if (defRead?.foulDanger) {
        mismatchType = 'foul_trouble';
        mismatchScore = 20 + (defRead.pf >= 5 ? 10 : 0);
      } else if (speedGap >= BBIQ_CONFIG.context.speedMismatchGap) {
        mismatchType = 'speed';
        mismatchScore = speedGap;
      } else if ((off.player.attrs?.post ?? 55) >= 72 && postGap >= BBIQ_CONFIG.context.postMismatchGap) {
        mismatchType = 'post';
        mismatchScore = postGap;
      }
    }

    const entry = {
      offId: off.id,
      defId: def?.id || null,
      defDist: bestD,
      contest: engine.getContestLevel(off),
      dHoop: dist(off.x, off.y, hoopX, hoopY),
      isThree: isThreePointSpot(off.x, off.y, atkRight),
      isCornerThree: isCornerThreeSpot(off.x, off.y, atkRight),
      mismatchType,
      mismatchScore,
    };
    matchups[off.id] = entry;
    if (mismatchType) mismatches.push(entry);
  }
  mismatches.sort((a, b) => b.mismatchScore - a.mismatchScore);

  // 4. Transition / Advantage / Hip-Angle ("In Jail") / Paint Collapse Detection!
  const inFrontCourt = holder ? (atkRight ? holder.x > 47.5 : holder.x < 46.5) : false;
  const defAheadOfBall = holder
    ? defEntities.filter(d => (atkRight ? d.x > holder.x - 2.0 : d.x < holder.x + 2.0)).length
    : 5;
  const offAheadOrEven = holder
    ? offEntities.filter(o => (atkRight ? o.x >= holder.x - 6.0 : o.x <= holder.x + 6.0)).length
    : 0;
  const isTransition = engine.shotClock >= 17.5 && (!inFrontCourt || defAheadOfBall <= 3);
  const hasNumbers = isTransition && offAheadOrEven > defAheadOfBall;

  let advantage = {
    active: false,
    type: null,
    driverId: null,
    pulledDefId: null,
    openTeammateId: null,
    skipTargetId: null,
    defenderInJail: false,
  };

  if (hasNumbers) {
    advantage = { active: true, type: 'numbers', driverId: holder?.id || null, pulledDefId: null, openTeammateId: null, skipTargetId: null, defenderInJail: false };
  } else if (holder && holder.side === offSide && inFrontCourt) {
    const hMatch = matchups[holder.id];
    const hDistHoop = hMatch?.dHoop ?? 30;
    const nearbyDefs = defEntities.filter(d => dist(holder.x, holder.y, d.x, d.y) < 6.2);
    const primaryDef = nearbyDefs.sort((a, b) => dist(holder.x, holder.y, a.x, a.y) - dist(holder.x, holder.y, b.x, b.y))[0] || null;

    // Real-hooper Hip-Angle check: did the driver get his shoulder past the defender's hip with an angle to the rim?
    const defDistHoop = primaryDef ? dist(primaryDef.x, primaryDef.y, hoopX, hoopY) : 99;
    const shoulderPastHip = Boolean(primaryDef && (hDistHoop + 0.6 < defDistHoop) && dist(holder.x, holder.y, primaryDef.x, primaryDef.y) < 4.8);
    const primaryBeaten = !primaryDef || primaryDef.stunTimer > 0.08 || shoulderPastHip;

    const otherOff = offEntities.filter(o => o.id !== holder.id);
    const openShooters = otherOff
      .map(o => ({ o, m: matchups[o.id], three: o.player.attrs?.three ?? 60 }))
      .filter(x => x.m && x.m.contest < 0.28)
      .sort((a, b) => {
        const aScore = (a.m.dHoop < 9 ? 100 : a.three + (a.m.isCornerThree ? 12 : 0)) - a.m.contest * 50;
        const bScore = (b.m.dHoop < 9 ? 100 : b.three + (b.m.isCornerThree ? 12 : 0)) - b.m.contest * 50;
        return bScore - aScore;
      });

    const skipCandidates = openShooters.filter(x => Math.abs(x.o.y - holder.y) >= 18 && (x.m.isThree ? x.three >= 70 : x.m.dHoop < 9));
    const skipTargetId = skipCandidates[0]?.o.id || null;
    const openTeammateId = openShooters[0]?.o.id || null;

    if (nearbyDefs.length >= 2) {
      advantage = {
        active: true,
        type: hDistHoop < 12 ? 'post_double' : 'double_team',
        driverId: holder.id,
        pulledDefId: nearbyDefs[1]?.id || null,
        openTeammateId,
        skipTargetId,
        defenderInJail: false,
      };
    } else if (hDistHoop < BBIQ_CONFIG.context.paintCollapseDist && (primaryBeaten || nearbyDefs.length >= 1)) {
      advantage = {
        active: true,
        type: 'paint_collapse',
        driverId: holder.id,
        pulledDefId: nearbyDefs[0]?.id || null,
        openTeammateId,
        skipTargetId,
        defenderInJail: shoulderPastHip,
      };
    } else if (engine.screenActive?.rolled) {
      const roller = engine.getEntity(engine.screenActive.screenerId);
      if (roller && (matchups[roller.id]?.contest ?? 1) < 0.45) {
        advantage = {
          active: true,
          type: 'open_roller',
          driverId: holder.id,
          pulledDefId: null,
          openTeammateId: roller.id,
          skipTargetId,
          defenderInJail: shoulderPastHip,
        };
      }
    } else if (primaryBeaten && hDistHoop < 25) {
      advantage = {
        active: true,
        type: 'blowby',
        driverId: holder.id,
        pulledDefId: null,
        openTeammateId,
        skipTargetId,
        defenderInJail: shoulderPastHip,
      };
    } else if (mismatches.length > 0) {
      advantage = {
        active: true,
        type: 'mismatch',
        driverId: mismatches[0].offId,
        pulledDefId: mismatches[0].defId,
        openTeammateId: mismatches[0].offId !== holder.id ? mismatches[0].offId : openTeammateId,
        skipTargetId,
        defenderInJail: false,
      };
    }
  }

  // 5. Possession Phase
  let possessionPhase = 'neutral';
  if (engine.shotClock <= 5.5) possessionPhase = 'late_clock';
  else if (isTransition) possessionPhase = 'transition';
  else if (advantage.active && advantage.type !== 'mismatch') possessionPhase = 'advantage';

  // 6. Clean Hooks for Layer 2 (Observed Defense) & Layer 3 (Clock / Score / Stakes)
  const q = engine.session?.quarter || 1;
  const clock = engine.liveQuarterClock ?? 720;
  const scoreDiff = offSide === 'home'
    ? (engine.session?.homeScore || 0) - (engine.session?.awayScore || 0)
    : (engine.session?.awayScore || 0) - (engine.session?.homeScore || 0);
  const isCrunch = q >= 4 && clock <= 180 && Math.abs(scoreDiff) <= 8;

  const ctx = {
    atElapsed: now,
    offSide,
    defSide,
    atkRight,
    atkDir,
    hoopX,
    hoopY,
    holderId: holder?.id || null,
    inFrontCourt,
    defAheadOfBall,
    isTransition,
    hasNumbers,
    possessionPhase,
    advantage,
    offAura,
    defAura,
    defLockedIn,
    offLockedIn,
    reads,
    matchups,
    mismatches,
    observedDefense: {
      scheme: engine.tactics?.[defSide]?.defense || 'man_to_man',
      pnrCoverage: engine.tactics?.[defSide]?.pnrCoverage || 'drop',
    },
    clockState: {
      quarter: q,
      clock,
      shotClock: engine.shotClock ?? 24,
      scoreDiff,
      isCrunch,
      mode: 'normal',
    },
  };

  engine._gameContext = ctx;
  return ctx;
}
