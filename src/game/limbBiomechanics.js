// 4-Limb Basketball Biomechanics Engine (Left Hand, Right Hand, Left Leg, Right Leg)
// Models authentic handedness, court-position & defender-side geometry, pivot footwork,
// inside/outside-hand rim finishing, off-hand passing angles, and left/right injury impact.
// All tuning constants live in LIMB_BIOMECH_CONFIG for easy balancing.

export const LIMB_BIOMECH_CONFIG = {
  // Ball protection vs. exposed dribble hand (defender side + sideline geometry)
  EXPOSED_HAND_STEAL_MULT: 1.42,       // Dribbling on the same side as defender
  SHIELDED_HAND_STEAL_MULT: 0.58,      // Body physically shields ball from defender
  SHIELDED_REACH_FOUL_MULT: 1.38,      // Defender reaching across offensive body risks foul
  WEAK_HAND_PRESSURE_RISK: 0.22,       // Extra strip/bobble risk when weak hand (<68) is pressured
  WEAK_HAND_DRIBBLE_SPEED_LOSS: 0.085, // Max speed dip when pushing full pace with weak hand

  // Rim finishing: outside/shielded hand vs. exposed inside hand across shot-blocker
  OUTSIDE_HAND_BLOCK_MULT: 0.62,       // Using rim + body to shield layup from help blocker
  EXPOSED_INSIDE_BLOCK_MULT: 1.52,     // Going up across a rim protector's chest
  HAND_SKILL_MAKE_WEIGHT: 0.0024,      // Per rating point above/below 78 on finishing hand
  LEG_TAKEOFF_MAKE_WEIGHT: 0.0014,     // Takeoff leg burst & lift contribution at rim
  LEG_TAKEOFF_VERT_SCALE: 0.22,        // Jump height modulation from takeoff leg rating (75 baseline)

  // Passing angles: pocket/wrap passes around defender vs. cross-body weak-hand throws
  BLOCKED_HAND_PASS_DEFLECT_MULT: 1.44, // Passing from defender-occupied side -> higher deflection
  OPEN_HAND_PASS_DEFLECT_MULT: 0.72,    // Using open-side hand around defender -> cleaner lane
  WEAK_HAND_PASS_SPEED_PENALTY: 0.14,   // Off-hand zip drop when rating is low

  // Footwork, drive push-off, pivot foot & step-back geometry
  DRIVE_PUSH_LEG_SPEED_WEIGHT: 0.0022,  // First-step burst from push-off leg rating
  STEPBACK_NATURAL_BONUS: 0.036,        // Stepping back toward off-hand side (natural hip square)
  STEPBACK_AWKWARD_PENALTY: -0.042,     // Stepping back toward dominant hand without elite off-leg
  PIVOT_FREE_LEG_BURST: 1.14,           // Sweeping/jabbing with the free leg
  PIVOT_PINNED_DRAG: 0.86,              // Trying to push toward the pinned pivot-foot side

  // Defense: forcing weak hand & proper high-hand contest
  FORCE_WEAK_HAND_EFF_PENALTY: 0.045,   // Max shooting/driving impact against one-handed players
  HIGH_HAND_CONTEST_BONUS: 0.14,        // Contesting on shooter's release hand side
  CROSS_BODY_CONTEST_FOUL_MULT: 1.28,   // Reaching across shooter's frame causes fouls

  // Injury / Wear-and-Tear link to specific limb (left vs right)
  INJURY_LIMB_PENALTY_KNOCK: 7,
  INJURY_LIMB_PENALTY_MINOR: 15,
  INJURY_LIMB_PENALTY_MODERATE: 22,
  WEAR_TEAR_MAX_LIMB_PENALTY: 10,
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Authentic real-NBA counterpart limb profiles:
// [dominantHand, leftHand, rightHand, leftLeg, rightLeg, jumpFoot]
// Note: Right-handed 1-foot leapers explode off their LEFT leg; Left-handed 1-foot leapers off their RIGHT leg.
export const REAL_NBA_LIMB_PROFILES = {
  // Iconic Left-Handed Stars & NBA Lefties
  'J. Hardn':  ['left',  95, 73, 81, 88, 'right'],    // James Harden: lethal lefty step-back & euro
  'J. Brunsn': ['left',  95, 81, 85, 89, 'two_foot'], // Jalen Brunson: master lefty footwork & pivot
  'D. Foxx':   ['left',  92, 76, 89, 94, 'right'],    // De'Aaron Fox: blinding lefty first step
  'Z. Willz':  ['left',  94, 68, 93, 96, 'two_foot'], // Zion Williamson: historic left-hand touch, weak right
  'D. Sabns':  ['left',  90, 67, 84, 87, 'two_foot'], // Domantas Sabonis: heavy lefty bully post
  'J. Randl':  ['left',  87, 68, 84, 87, 'two_foot'], // Julius Randle: lefty spin & bully drive
  'R. Barrt':  ['left',  86, 66, 83, 86, 'right'],    // RJ Barrett: strong lefty slasher
  'D. Russl':  ['left',  88, 72, 75, 78, 'right'],    // D'Angelo Russell: crafty lefty pull-up
  'N. Claxtn': ['left',  82, 62, 85, 89, 'two_foot'], // Nic Claxton: lefty rim-runner
  'I. Harte':  ['left',  83, 66, 80, 82, 'two_foot'], // Isaiah Hartenstein: lefty floater big
  'L. Kennr':  ['left',  88, 68, 72, 75, 'right'],    // Luke Kennard: pure lefty sniper
  'M. Conly':  ['left',  87, 82, 74, 76, 'right'],    // Mike Conley: ambidextrous floaters, lefty
  'J. Ingle':  ['left',  82, 66, 68, 70, 'right'],    // Joe Ingles: crafty lefty playmaker
  'K. Oubr':   ['left',  84, 68, 86, 89, 'right'],    // Kelly Oubre: lefty slasher
  'B. Simmn':  ['left',  76, 78, 84, 86, 'right'],    // Ben Simmons: unique split-hand finisher
  'C. Whit2':  ['left',  83, 72, 83, 85, 'right'],    // Cam Whitmore / lefty wing
  'M. Bagly':  ['left',  82, 62, 84, 87, 'two_foot'], // Marvin Bagley: classic left-only finisher
  'D. Green':  ['right', 74, 80, 79, 81, 'two_foot'],

  // Elite Ambidextrous Craftsmen
  'K. Irvng':  ['right', 94, 97, 88, 89, 'left'],     // Kyrie Irving: greatest off-hand finisher ever
  'L. Donk':   ['right', 91, 96, 89, 88, 'left'],     // Luka Doncic: elite left-hand whip passes & step-back
  'S. Curvy':  ['right', 90, 98, 85, 85, 'left'],     // Stephen Curry: silky left-hand scoops & handles
  'S. Gilg':   ['right', 90, 95, 92, 91, 'left'],     // Shai Gilgeous-Alexander: ambidextrous slithery drives
  'N. Jokr':   ['right', 90, 97, 84, 84, 'two_foot'], // Nikola Jokic: soft touch with both hands
  'L. Jems':   ['right', 88, 94, 91, 88, 'left'],     // LeBron James: iconic left-foot 1-leg explosion
  'V. Wemby':  ['right', 87, 94, 90, 89, 'left'],     // Victor Wembanyama: absurd reach both hands
  'T. Hali':   ['right', 88, 92, 85, 84, 'left'],     // Tyrese Haliburton: both-hand skip passer
  'T. Yung':   ['right', 87, 92, 84, 84, 'left'],     // Trae Young: floater craft both hands
  'D. Buker':  ['right', 85, 94, 86, 85, 'two_foot'], // Devin Booker: two-foot mid-range pivot master
  'K. Durnt':  ['right', 86, 96, 85, 84, 'left'],     // Kevin Durant: effortless both-way pull-up
  'J. Tatm':   ['right', 84, 94, 89, 87, 'left'],     // Jayson Tatum: smooth side-step & left-foot takeoff
  'J. Brwn':   ['right', 74, 93, 93, 90, 'two_foot'], // Jaylen Brown: explosive right-dominant slasher
  'A. Edwrds': ['right', 83, 94, 95, 96, 'two_foot'], // Anthony Edwards: nuclear two-foot power leaper
  'J. Mornt':  ['right', 85, 92, 97, 92, 'left'],     // Ja Morant: unreal left-leg one-foot flight
  'G. Freak':  ['right', 81, 95, 96, 93, 'left'],     // Giannis: giant euro-step left-foot launch
  'D. Mitch':  ['right', 84, 92, 92, 94, 'two_foot'], // Donovan Mitchell: two-foot explosive dunker
  'J. Embde':  ['right', 82, 93, 84, 85, 'two_foot'], // Joel Embiid: footwork & face-up post
  'A. Daviz':  ['right', 83, 92, 89, 88, 'two_foot'], // Anthony Davis: two-foot lob & rim protector
  'J. Butlr':  ['right', 82, 90, 86, 87, 'two_foot'], // Jimmy Butler: physical two-foot pump-fake master
  'C. Cunn':   ['right', 86, 91, 86, 85, 'left'],     // Cade Cunningham: poised two-hand initiator
  'P. Banc':   ['right', 82, 90, 89, 88, 'two_foot'], // Paolo Banchero: physical bully-ball drives
  'F. Wagnr':  ['right', 85, 89, 87, 86, 'left'],     // Franz Wagner: elite euro-step & left-hand scoop
  'A. Sengn':  ['right', 86, 91, 83, 84, 'two_foot'], // Alperen Sengun: wizard post footwork both blocks
  'T. Maxy':   ['right', 84, 92, 92, 90, 'left'],     // Tyrese Maxey: supersonic first step
  'D. Garlnd': ['right', 86, 90, 85, 84, 'left'],     // Darius Garland: shifty both-hand handle
  'E. Mobly':  ['right', 79, 87, 88, 87, 'two_foot'], // Evan Mobley: agile big-man footwork
  'P. Siakm':  ['right', 80, 89, 88, 87, 'left'],     // Pascal Siakam: signature right-to-left spin
  'C. Flagg':  ['right', 83, 88, 89, 88, 'left'],     // Cooper Flagg: versatile two-way athlete
  'T. Herro':  ['right', 82, 90, 81, 80, 'left'],     // Tyler Herro: crafty floater/shooter
  'K. Leonr':  ['right', 84, 92, 85, 86, 'two_foot'], // Kawhi Leonard: strong two-foot mid-post base
  'L. Bal':    ['right', 86, 90, 84, 83, 'left'],     // LaMelo Ball: flashy both-hand passer
  'K. Tawns':  ['right', 82, 91, 83, 82, 'two_foot'], // Karl-Anthony Towns: stretch-5 drives both ways
  'B. Adebo':  ['right', 77, 86, 87, 87, 'two_foot'], // Bam Adebayo: strong two-foot base
  'C. Holmg':  ['right', 80, 88, 87, 85, 'left'],     // Chet Holmgren: fluid stretch rim finisher
  'J. Murry':  ['right', 85, 91, 86, 85, 'left'],     // Jamal Murray: tough off-hand circus finishes
  'M. Bridgs': ['right', 80, 87, 86, 85, 'left'],     // Mikal Bridges: smooth corner/cut wing
  'S. Barnz':  ['right', 82, 87, 88, 87, 'two_foot'], // Scottie Barnes: physical playmaking forward
  'R. Gobrt':  ['right', 64, 79, 85, 86, 'two_foot'], // Rudy Gobert: classic right-hand roll finisher
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Guarantees every player object has a valid, realistic 4-limb biomechanical profile.
 */
export function ensurePlayerLimbs(player) {
  if (!player) {
    return { dominantHand: 'right', leftHand: 75, rightHand: 82, leftLeg: 78, rightLeg: 78, jumpFoot: 'left' };
  }
  if (
    player.limbs
    && typeof player.limbs.leftHand === 'number'
    && typeof player.limbs.rightHand === 'number'
    && typeof player.limbs.leftLeg === 'number'
    && typeof player.limbs.rightLeg === 'number'
  ) {
    return player.limbs;
  }

  const preset = REAL_NBA_LIMB_PROFILES[player.name];
  if (preset) {
    player.limbs = {
      dominantHand: preset[0],
      leftHand: preset[1],
      rightHand: preset[2],
      leftLeg: preset[3],
      rightLeg: preset[4],
      jumpFoot: preset[5],
    };
    return player.limbs;
  }

  const seed = hashSeed(String(player.id || player.name || 'p'));
  const attrs = player.attrs || {};
  const handle = attrs.handle ?? 72;
  const layup = attrs.layup ?? 74;
  const pass = attrs.pass ?? 70;
  const vert = attrs.vert ?? 75;
  const speed = attrs.speed ?? 75;
  const firstStep = attrs.firstStep ?? speed;
  const strength = attrs.strength ?? 74;
  const iq = attrs.offIQ ?? 74;

  // Real NBA distribution: ~11% left-handed players
  const dominantHand = (seed % 9 === 0) ? 'left' : 'right';

  // Strong hand reflects finishing, ball-handling & touch; off-hand varies realistically (6..24 pts lower)
  const domHand = clamp(Math.round(layup * 0.42 + handle * 0.36 + pass * 0.22 + ((seed % 7) - 3)), 55, 97);
  const ambidexBonus = Math.round((iq - 72) * 0.22 + (handle - 72) * 0.24);
  const offGap = clamp(15 - ambidexBonus + ((seed >> 3) % 11) - 4, 4, 28);
  const offHand = clamp(domHand - offGap, 42, domHand - 2);

  // Leg power/plant ratings: opposite leg to dominant hand is typically stronger on 1-foot leapers
  const baseLeg = clamp(Math.round(vert * 0.42 + firstStep * 0.34 + strength * 0.24), 52, 97);
  const pos = player.pos || 'SF';
  const twoFootChance = (pos === 'C' || pos === 'PF' || strength >= 84) ? 0.62 : 0.28;
  const isTwoFoot = ((seed >> 5) % 100) / 100 < twoFootChance;
  const jumpFoot = isTwoFoot ? 'two_foot' : (dominantHand === 'right' ? 'left' : 'right');

  let leftLeg = baseLeg;
  let rightLeg = baseLeg;
  if (jumpFoot === 'left') {
    leftLeg = clamp(baseLeg + 3, 52, 99);
    rightLeg = clamp(baseLeg - 2 - (seed % 3), 48, 97);
  } else if (jumpFoot === 'right') {
    rightLeg = clamp(baseLeg + 3, 52, 99);
    leftLeg = clamp(baseLeg - 2 - (seed % 3), 48, 97);
  } else {
    leftLeg = clamp(baseLeg + ((seed % 3) - 1), 52, 98);
    rightLeg = clamp(baseLeg + (((seed >> 2) % 3) - 1), 52, 98);
  }

  player.limbs = {
    dominantHand,
    leftHand: dominantHand === 'left' ? domHand : offHand,
    rightHand: dominantHand === 'right' ? domHand : offHand,
    leftLeg,
    rightLeg,
    jumpFoot,
  };
  return player.limbs;
}

/**
 * Resolves which side ('left' | 'right') an injury affects, persisted cleanly on the injury object.
 */
export function getInjuryLimbSide(injury, player) {
  if (!injury) return null;
  if (injury.side === 'left' || injury.side === 'right') return injury.side;
  const txt = String(injury.type || injury.name || '').toLowerCase();
  if (txt.includes('left')) return 'left';
  if (txt.includes('right')) return 'right';
  const limbs = ensurePlayerLimbs(player);
  const seed = hashSeed(`${player?.id || ''}_${injury.type || injury.bodyPart || ''}`);
  // Lower-body takeoff injuries bias slightly toward the preferred plant foot; upper-body toward dominant hand
  if (injury.bodyPart === 'ankle' || injury.bodyPart === 'knee') {
    if (limbs.jumpFoot === 'left') return (seed % 10) < 6 ? 'left' : 'right';
    if (limbs.jumpFoot === 'right') return (seed % 10) < 6 ? 'right' : 'left';
  } else if (injury.bodyPart === 'hand_wrist' || injury.bodyPart === 'shoulder') {
    return (seed % 10) < 6 ? limbs.dominantHand : (limbs.dominantHand === 'right' ? 'left' : 'right');
  }
  return (seed % 2 === 0) ? 'left' : 'right';
}

/**
 * Returns live effective limb ratings after active left/right injuries & localized wear-and-tear.
 */
export function getEffectiveLimbs(player) {
  const base = ensurePlayerLimbs(player);
  const eff = {
    ...base,
    leftHandPenalty: 0,
    rightHandPenalty: 0,
    leftLegPenalty: 0,
    rightLegPenalty: 0,
  };
  if (!player) return eff;

  // 1. Active injury or playing-through knock specifically impacts that side's limb!
  const inj = player.injury;
  if (inj && inj.bodyPart) {
    const side = getInjuryLimbSide(inj, player);
    const sev = inj.severity || 'knock';
    const pen = sev === 'knock'
      ? LIMB_BIOMECH_CONFIG.INJURY_LIMB_PENALTY_KNOCK
      : sev === 'minor'
        ? LIMB_BIOMECH_CONFIG.INJURY_LIMB_PENALTY_MINOR
        : LIMB_BIOMECH_CONFIG.INJURY_LIMB_PENALTY_MODERATE;

    if (inj.bodyPart === 'hand_wrist' || inj.bodyPart === 'shoulder') {
      if (side === 'left') eff.leftHandPenalty += pen;
      else eff.rightHandPenalty += pen;
    } else if (inj.bodyPart === 'ankle' || inj.bodyPart === 'knee') {
      if (side === 'left') eff.leftLegPenalty += pen;
      else eff.rightLegPenalty += pen;
    } else if (inj.bodyPart === 'abdomen') {
      // Core/groin affects both legs slightly
      eff.leftLegPenalty += Math.round(pen * 0.45);
      eff.rightLegPenalty += Math.round(pen * 0.45);
    }
  }

  // 2. Wear-and-tear (shortTerm + longTerm) localized subtle drag
  const wt = player.wearTear;
  if (wt) {
    const legWear = Math.max(
      (wt.shortTerm?.ankle || 0) * 0.65 + (wt.longTerm?.ankle || 0) * 0.35,
      (wt.shortTerm?.knee || 0) * 0.65 + (wt.longTerm?.knee || 0) * 0.35
    );
    const armWear = Math.max(
      (wt.shortTerm?.hand_wrist || 0) * 0.65 + (wt.longTerm?.hand_wrist || 0) * 0.35,
      (wt.shortTerm?.shoulder || 0) * 0.65 + (wt.longTerm?.shoulder || 0) * 0.35
    );
    const maxP = LIMB_BIOMECH_CONFIG.WEAR_TEAR_MAX_LIMB_PENALTY;
    if (legWear > 25) {
      const p = Math.round(((legWear - 25) / 75) * maxP);
      // Plant foot absorbs slightly more wear than off-foot
      if (base.jumpFoot === 'left') {
        eff.leftLegPenalty += p;
        eff.rightLegPenalty += Math.round(p * 0.55);
      } else if (base.jumpFoot === 'right') {
        eff.rightLegPenalty += p;
        eff.leftLegPenalty += Math.round(p * 0.55);
      } else {
        eff.leftLegPenalty += Math.round(p * 0.8);
        eff.rightLegPenalty += Math.round(p * 0.8);
      }
    }
    if (armWear > 25) {
      const p = Math.round(((armWear - 25) / 75) * maxP);
      if (base.dominantHand === 'left') {
        eff.leftHandPenalty += p;
        eff.rightHandPenalty += Math.round(p * 0.45);
      } else {
        eff.rightHandPenalty += p;
        eff.leftHandPenalty += Math.round(p * 0.45);
      }
    }
  }

  eff.leftHand = clamp(base.leftHand - eff.leftHandPenalty, 25, 99);
  eff.rightHand = clamp(base.rightHand - eff.rightHandPenalty, 25, 99);
  eff.leftLeg = clamp(base.leftLeg - eff.leftLegPenalty, 25, 99);
  eff.rightLeg = clamp(base.rightLeg - eff.rightLegPenalty, 25, 99);
  return eff;
}

/**
 * Signed lateral projection of point (tx, ty) onto player's RIGHT side vector.
 * In CourtEngine (+X right, +Y down): Right vector = (-sin(facing), cos(facing)).
 * > 0 => target is on player's RIGHT side.
 * < 0 => target is on player's LEFT side.
 */
export function getRelativeLateralRight(px, py, facing, tx, ty) {
  const rx = -Math.sin(facing);
  const ry = Math.cos(facing);
  return (tx - px) * rx + (ty - py) * ry;
}

/**
 * Evaluates whether the ball handler's active dribble hand is SHIELDED by their body
 * or EXPOSED to the defender / trapped against a sideline.
 */
export function evaluateDribbleProtection(holder, defender, courtW = 50) {
  const limbs = getEffectiveLimbs(holder?.player);
  const hand = holder?.dribbleHand === 'left' ? 'left' : 'right';
  const handRating = hand === 'left' ? limbs.leftHand : limbs.rightHand;
  const facing = holder?.facing || 0;

  let exposed = false;
  let shielded = false;
  let defenderSide = 'center';

  if (defender) {
    const dist = Math.hypot(defender.x - holder.x, defender.y - holder.y);
    if (dist < 7.2) {
      const latR = getRelativeLateralRight(holder.x, holder.y, facing, defender.x, defender.y);
      if (Math.abs(latR) > 0.65) {
        defenderSide = latR > 0 ? 'right' : 'left';
        if (defenderSide === hand) exposed = true;
        else shielded = true;
      }
    }
  }

  // Sideline protection geometry: along a sideline, the outside hand (away from mid-court help) is safer
  const nearTop = (holder?.y ?? 25) < 7.5;
  const nearBot = (holder?.y ?? 25) > courtW - 7.5;
  const facingRight = Math.cos(facing) >= 0;
  let sidelineOutsideHand = null;
  if (nearTop) sidelineOutsideHand = facingRight ? 'left' : 'right';
  else if (nearBot) sidelineOutsideHand = facingRight ? 'right' : 'left';

  if (sidelineOutsideHand && !exposed && !shielded) {
    if (hand === sidelineOutsideHand) shielded = true;
    else exposed = true; // dribbling into middle traffic near sideline!
  }

  const weakGap = Math.max(0, 72 - handRating) / 35; // 0..1 when hand < 72
  let stealRiskMult = 1.0;
  let reachFoulMult = 1.0;

  if (exposed) {
    stealRiskMult *= LIMB_BIOMECH_CONFIG.EXPOSED_HAND_STEAL_MULT;
    reachFoulMult *= 0.78;
  } else if (shielded) {
    stealRiskMult *= LIMB_BIOMECH_CONFIG.SHIELDED_HAND_STEAL_MULT;
    reachFoulMult *= LIMB_BIOMECH_CONFIG.SHIELDED_REACH_FOUL_MULT;
  }
  stealRiskMult *= 1 + weakGap * LIMB_BIOMECH_CONFIG.WEAK_HAND_PRESSURE_RISK;

  const speedMult = 1 - weakGap * LIMB_BIOMECH_CONFIG.WEAK_HAND_DRIBBLE_SPEED_LOSS;

  return {
    hand,
    handRating,
    exposed,
    shielded,
    defenderSide,
    preferredProtectedHand: defenderSide === 'right' ? 'left' : defenderSide === 'left' ? 'right' : (sidelineOutsideHand || limbs.dominantHand),
    stealRiskMult,
    reachFoulMult,
    speedMult,
  };
}

/**
 * Evaluates rim finishing geometry (inside vs. outside hand relative to basket & rim protector)
 * plus true takeoff leg (left leg for right-hand 1-foot layups, right leg for left-hand, or two-foot).
 */
export function evaluateRimFinishBiomech(shooter, hoopX, hoopY, defenders = []) {
  const limbs = getEffectiveLimbs(shooter?.player);
  const toHoopAng = Math.atan2(hoopY - shooter.y, hoopX - shooter.x);

  // Determine which side of the basket the driver is approaching from
  // Looking from the shooter toward the hoop: if hoop is to shooter's RIGHT, shooter is on the LEFT side of the rim!
  const atkRight = hoopX > 47;
  // Attacking right (+X): y < 25 is LEFT side of hoop; y > 25 is RIGHT side of hoop
  // Attacking left (-X): y > 25 is LEFT side of hoop; y < 25 is RIGHT side of hoop
  const laneOffset = atkRight ? (shooter.y - hoopY) : (hoopY - shooter.y);
  const approachSide = laneOffset < -1.8 ? 'left' : laneOffset > 1.8 ? 'right' : 'center';

  // Find closest rim protector contesting near the paint
  let primaryBlocker = null;
  let bestD = 9.5;
  for (const d of defenders) {
    const dd = Math.hypot(d.x - shooter.x, d.y - shooter.y);
    if (dd < bestD) {
      bestD = dd;
      primaryBlocker = d;
    }
  }

  let blockerSide = 'none';
  if (primaryBlocker && bestD < 8.5) {
    const latR = getRelativeLateralRight(shooter.x, shooter.y, toHoopAng, primaryBlocker.x, primaryBlocker.y);
    if (latR > 0.55) blockerSide = 'right';
    else if (latR < -0.55) blockerSide = 'left';
  }

  // Outside / shielded hand: away from the blocker (or outside hand along the lane side!)
  let protectedHand = limbs.dominantHand;
  if (blockerSide === 'right') protectedHand = 'left';
  else if (blockerSide === 'left') protectedHand = 'right';
  else if (approachSide === 'left') protectedHand = 'left';
  else if (approachSide === 'right') protectedHand = 'right';

  // Choose actual finishing hand:
  // Active dribbleHand strongly influences gather; high-IQ / skilled players naturally protect with outside hand,
  // while one-handed players with weak off-hands may stick to their dominant hand even when exposed!
  const activeDrib = shooter.dribbleHand === 'left' ? 'left' : 'right';
  const protectedSkill = protectedHand === 'left' ? limbs.leftHand : limbs.rightHand;
  const domSkill = limbs.dominantHand === 'left' ? limbs.leftHand : limbs.rightHand;
  const iq = shooter.player?.attrs?.offIQ ?? 74;

  let finishHand = activeDrib;
  if (activeDrib === protectedHand) {
    finishHand = protectedHand;
  } else if (protectedSkill >= 72 || (iq >= 80 && protectedSkill >= domSkill - 16)) {
    // High-IQ or solid off-hand gathers onto the shielded outside hand!
    finishHand = protectedHand;
  } else {
    // Weak off-hand player forces dominant hand even into the rim protector!
    finishHand = limbs.dominantHand;
  }

  const handSkill = finishHand === 'left' ? limbs.leftHand : limbs.rightHand;
  const isShielded = (blockerSide !== 'none' && finishHand === protectedHand) || (approachSide !== 'center' && finishHand === approachSide);
  const isExposed = blockerSide !== 'none' && finishHand === blockerSide;

  // Authentic NBA takeoff leg:
  // Two-foot power leapers or slow/post finishes gather off both legs;
  // Moving 1-foot layups/dunks explode off the OPPOSITE leg to the finishing hand!
  const spd = Math.hypot(shooter.vx || 0, shooter.vy || 0);
  const useTwoFoot = limbs.jumpFoot === 'two_foot' || shooter.isPosting || spd < 5.2;
  const takeoffLeg = useTwoFoot ? 'two_foot' : (finishHand === 'right' ? 'left' : 'right');
  const legPower = takeoffLeg === 'two_foot'
    ? Math.round((limbs.leftLeg + limbs.rightLeg) / 2)
    : (takeoffLeg === 'left' ? limbs.leftLeg : limbs.rightLeg);

  let blockRiskMult = 1.0;
  if (isShielded) blockRiskMult = LIMB_BIOMECH_CONFIG.OUTSIDE_HAND_BLOCK_MULT;
  else if (isExposed) blockRiskMult = LIMB_BIOMECH_CONFIG.EXPOSED_INSIDE_BLOCK_MULT;

  const handMod = (handSkill - 78) * LIMB_BIOMECH_CONFIG.HAND_SKILL_MAKE_WEIGHT;
  const legMod = (legPower - 78) * LIMB_BIOMECH_CONFIG.LEG_TAKEOFF_MAKE_WEIGHT;
  const shieldFinishBonus = isShielded ? 0.032 : isExposed ? -0.048 : 0;
  const finishBonus = clamp(handMod + legMod + shieldFinishBonus, -0.14, 0.12);
  const vertScale = 1 + ((legPower - 78) / 25) * LIMB_BIOMECH_CONFIG.LEG_TAKEOFF_VERT_SCALE;

  let label = finishHand === 'left' ? 'LEFT HAND' : 'RIGHT HAND';
  if (isShielded && finishHand !== limbs.dominantHand) label = `OFF-HAND ${finishHand.toUpperCase()}`;
  else if (isExposed) label = 'EXPOSED INSIDE';

  return {
    finishHand,
    takeoffLeg,
    handSkill,
    legPower,
    isShielded,
    isExposed,
    finishBonus,
    blockRiskMult,
    vertScale: clamp(vertScale, 0.84, 1.18),
    label,
  };
}

/**
 * Evaluates passing hand & deflection risk based on target angle vs. on-ball defender side.
 */
export function evaluatePassLimbAngle(passer, target, defenders = []) {
  const limbs = getEffectiveLimbs(passer?.player);
  const facing = passer?.facing || 0;
  const latTarget = getRelativeLateralRight(passer.x, passer.y, facing, target.x, target.y);

  // Straight-ahead passes can use two-hand chest/overhead; angled passes require left or right hand!
  const passHand = Math.abs(latTarget) < 2.2
    ? (passer.dribbleHand === 'left' ? 'left' : 'right')
    : (latTarget > 0 ? 'right' : 'left');

  const handSkill = passHand === 'left' ? limbs.leftHand : limbs.rightHand;

  // Check if a close defender is sitting right on the passing hand's side!
  let laneBlockedByDef = false;
  let openAroundDef = false;
  for (const d of defenders) {
    const dd = Math.hypot(d.x - passer.x, d.y - passer.y);
    if (dd < 6.8) {
      const latDef = getRelativeLateralRight(passer.x, passer.y, facing, d.x, d.y);
      if ((latDef > 0.6 && passHand === 'right') || (latDef < -0.6 && passHand === 'left')) {
        laneBlockedByDef = true;
      } else if ((latDef > 0.6 && passHand === 'left') || (latDef < -0.6 && passHand === 'right')) {
        openAroundDef = true;
      }
    }
  }

  let deflectRiskMult = 1.0;
  if (laneBlockedByDef) deflectRiskMult *= LIMB_BIOMECH_CONFIG.BLOCKED_HAND_PASS_DEFLECT_MULT;
  else if (openAroundDef) deflectRiskMult *= LIMB_BIOMECH_CONFIG.OPEN_HAND_PASS_DEFLECT_MULT;

  const weakGap = Math.max(0, 74 - handSkill) / 36;
  deflectRiskMult *= 1 + weakGap * 0.25;
  const speedMult = 1 - weakGap * LIMB_BIOMECH_CONFIG.WEAK_HAND_PASS_SPEED_PENALTY;

  return {
    passHand,
    handSkill,
    laneBlockedByDef,
    openAroundDef,
    deflectRiskMult,
    speedMult,
  };
}

/**
 * Evaluates push-off leg for drives, lateral cuts, pivot footwork & step-back jumpers.
 * Driving RIGHT explodes off the LEFT leg; driving LEFT explodes off the RIGHT leg.
 */
export function evaluateDriveAndFootwork(entity, moveX, moveY, isStepBack = false) {
  const limbs = getEffectiveLimbs(entity?.player);
  const facing = entity?.facing || 0;
  const rx = -Math.sin(facing);
  const ry = Math.cos(facing);
  const latMove = moveX * rx + moveY * ry; // >0 = moving right, <0 = moving left

  // Driving right pushes off LEFT leg; driving left pushes off RIGHT leg
  const pushLeg = latMove > 0.18 ? 'left' : latMove < -0.18 ? 'right' : (limbs.jumpFoot === 'right' ? 'right' : 'left');
  const pushLegRating = pushLeg === 'left' ? limbs.leftLeg : limbs.rightLeg;

  let speedMult = 1 + (pushLegRating - 78) * LIMB_BIOMECH_CONFIG.DRIVE_PUSH_LEG_SPEED_WEIGHT;

  // Pivot footwork when stationary / triple-threat / post-up:
  // If pivot foot is established, sweeping toward the FREE leg side gets a crisp jab/sweep burst;
  // lunging straight over the pinned pivot foot is slightly slower!
  const pivotFoot = entity?.pivotFoot || (limbs.dominantHand === 'right' ? 'left' : 'right');
  const freeFoot = pivotFoot === 'left' ? 'right' : 'left';
  let pivotBurstMult = 1.0;
  if (entity?.isPosting || (entity?.anim?.type === 'pivot_drag')) {
    if ((freeFoot === 'right' && latMove > 0.2) || (freeFoot === 'left' && latMove < -0.2)) {
      pivotBurstMult = LIMB_BIOMECH_CONFIG.PIVOT_FREE_LEG_BURST;
    } else if ((pivotFoot === 'right' && latMove > 0.2) || (pivotFoot === 'left' && latMove < -0.2)) {
      pivotBurstMult = LIMB_BIOMECH_CONFIG.PIVOT_PINNED_DRAG;
    }
  }
  speedMult *= pivotBurstMult;

  // Step-back direction biomechanics:
  // Right-handed shooter stepping back LEFT (pushing off right leg) squares hips naturally;
  // Left-handed shooter stepping back RIGHT (pushing off left leg) squares hips naturally!
  let stepBackShootMod = 0;
  if (isStepBack) {
    const naturalSide = limbs.dominantHand === 'right' ? 'left' : 'right';
    const goingNatural = (naturalSide === 'left' && latMove < -0.15) || (naturalSide === 'right' && latMove > 0.15);
    if (goingNatural) {
      stepBackShootMod = LIMB_BIOMECH_CONFIG.STEPBACK_NATURAL_BONUS + ((pushLegRating - 80) * 0.0008);
    } else if (Math.abs(latMove) > 0.15) {
      const offLegComfort = (pushLegRating - 78) * 0.0012;
      stepBackShootMod = Math.min(0.01, LIMB_BIOMECH_CONFIG.STEPBACK_AWKWARD_PENALTY + offLegComfort);
    }
  }

  return {
    pushLeg,
    pushLegRating,
    pivotFoot,
    freeFoot,
    speedMult: clamp(speedMult, 0.80, 1.18),
    stepBackShootMod,
  };
}

/**
 * Evaluates defensive hand positioning when contesting a shot:
 * High-hand contest on the shooter's release hand side contests tighter with lower foul odds;
 * reaching across the body from the opposite side increases foul risk!
 */
export function evaluateDefensiveContestBiomech(defender, shooter, shooterReleaseHand) {
  if (!defender || !shooter) return { contestMult: 1.0, foulMult: 1.0, contestHand: 'right', forcedWeak: false };
  const shooterLimbs = getEffectiveLimbs(shooter.player);
  const toDefLatR = getRelativeLateralRight(shooter.x, shooter.y, shooter.facing || 0, defender.x, defender.y);
  const defSide = toDefLatR > 0.4 ? 'right' : toDefLatR < -0.4 ? 'left' : 'center';

  const relHand = shooterReleaseHand || shooterLimbs.dominantHand;
  const shadingReleaseHand = defSide === relHand;
  const shadingDomHand = defSide === shooterLimbs.dominantHand;
  const forcedWeak = shadingDomHand && relHand !== shooterLimbs.dominantHand;

  // Defender's inside high hand mirrors the shooter's release side
  const contestHand = relHand === 'right' ? 'left' : 'right';
  const contestMult = shadingReleaseHand ? (1 + LIMB_BIOMECH_CONFIG.HIGH_HAND_CONTEST_BONUS) : 1.0;
  const foulMult = (!shadingReleaseHand && defSide !== 'center')
    ? LIMB_BIOMECH_CONFIG.CROSS_BODY_CONTEST_FOUL_MULT
    : 0.92;

  return { contestMult, foulMult, contestHand, forcedWeak };
}

/**
 * Sim-engine limb matchup evaluator (used in simEngine.js possessions):
 * Rewards ambidextrous players, punishes one-handed players when defense forces weak hand,
 * and applies localized left/right injury drag accurately in full-season simulation.
 */
export function computeSimLimbMatchup(offPlayer, defPlayer, defGameplan = {}, zone = 'rim') {
  const offL = getEffectiveLimbs(offPlayer);
  const strongHand = offL.dominantHand === 'left' ? offL.leftHand : offL.rightHand;
  const weakHand = offL.dominantHand === 'left' ? offL.rightHand : offL.leftHand;
  const handGap = Math.max(0, strongHand - weakHand); // 0 (ambidextrous) .. 30 (one-handed)
  const bestLeg = Math.max(offL.leftLeg, offL.rightLeg);
  const offLeg = Math.min(offL.leftLeg, offL.rightLeg);

  const defIQ = defPlayer?.attrs?.defIQ ?? 72;
  const poaD = defPlayer?.attrs?.poaD ?? defPlayer?.attrs?.perimD ?? 72;
  const forceWeak = !!defGameplan?.forceWeakHand || (defIQ >= 82 && handGap >= 14);

  let shootMod = 0;
  let tovMod = 0;
  let blockMod = 0;

  if (zone === 'rim' || zone === 'paint') {
    // Rim finishing heavily depends on both hands (shielding from help) & takeoff leg power!
    const ambidexBonus = ((weakHand - 74) * 0.0014) + ((bestLeg - 78) * 0.0009);
    shootMod += ambidexBonus;
    if (forceWeak && handGap >= 10) {
      const shadeStrength = clamp((poaD - 65) / 35, 0.3, 1.0);
      shootMod -= (handGap / 26) * LIMB_BIOMECH_CONFIG.FORCE_WEAK_HAND_EFF_PENALTY * shadeStrength;
      blockMod += (handGap / 28) * 0.025 * shadeStrength;
      tovMod += (handGap / 30) * 0.015 * shadeStrength;
    }
  } else {
    // Perimeter pull-ups/step-backs care about dominant hand + off-leg plant/injury drag
    const domMod = (strongHand - 80) * 0.0008;
    const legDrag = -((offL.leftLegPenalty + offL.rightLegPenalty) * 0.0012);
    const handDrag = -((offL.dominantHand === 'left' ? offL.leftHandPenalty : offL.rightHandPenalty) * 0.0018);
    shootMod += domMod + legDrag + handDrag;
    if (forceWeak && handGap >= 14) {
      tovMod += (handGap / 35) * 0.012;
      shootMod -= (handGap / 32) * 0.016;
    }
  }

  // Localized weak-leg penalty on drives
  if (offLeg < 68) {
    shootMod -= (68 - offLeg) * 0.0007;
  }

  return {
    shootMod: clamp(shootMod, -0.075, 0.055),
    tovMod: clamp(tovMod, -0.02, 0.035),
    blockMod: clamp(blockMod, -0.02, 0.045),
    forcedWeakHand: forceWeak && handGap >= 10,
    dominantHand: offL.dominantHand,
  };
}
