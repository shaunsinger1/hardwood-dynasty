// Central Editable Configuration for Hardwood Dynasty Basketball IQ (BBIQ) & Situational Brain
// Keep ALL tunable knobs in one place so every layer (Advantage Spacing, Scheme Chess, Stakes/Clock)
// can be calibrated transparently against real NBA film & box scores.

export const BBIQ_CONFIG = {
  // ===== 1. TIER 0: EXPECTED POINTS PER POSSESSION (PPP) SHOT MODEL =====
  // Used by offensive brains to compare "my shot" vs. "teammate's shot" in real basketball value.
  ppp: {
    rimOpen: 1.48,          // Uncontested layup / dunk (< 6.5 ft)
    rimContestDrop: 0.56,   // How hard a rim protector wall drops rim PPP
    floaterBase: 1.02,      // Paint touch / floater (6.5 - 12 ft)
    floaterContestDrop: 0.44,
    corner3Base: 1.18,      // Corner 3PT (highest-value perimeter shot)
    ab3Base: 1.09,          // Above-the-break 3PT
    threeContestDrop: 0.72, // Contested 3s plunge sharply in expected value
    midBase: 0.90,          // Midrange pull-up / turnaround
    midContestDrop: 0.56,
    postSealBonus: 0.20,    // Deep low-block post-up bonus for skilled post scorers
    catchShootBonus: 0.12,  // In-rhythm catch-and-shoot bonus
    driveKickBonus: 0.12,   // Extra kick-out rhythm & closeout advantage
    hotHandBonus: 0.10,     // Hot streak >= 2
    coldHandPenalty: -0.09, // Cold streak <= -3
    transitionRimBonus: 0.20,
    attrScale: 0.0085,      // Rating impact per point above/below 72
    minAcceptPPP: {
      earlyClock: 1.35,     // shotClock > 15s: only fast-break rim finishes or wide-open corner 3s
      normal: 1.06,         // shotClock 6 - 15s: balanced NBA shot diet (~34-40% 3PA, ~40% rim/paint)
      lateClock: 0.68,      // shotClock <= 5.5s: take best clean look available
      buzzer: 0.15,         // shotClock <= 2.3s: hoist anything in range
    },
  },

  // ===== 2. TIER 2: INDIVIDUAL BBIQ GAP ("BIG, CLEAR GAP") =====
  // High-IQ stars (90+) visibly run the floor and punish low-IQ (55-65) mistakes.
  iq: {
    // Blending on-court rating + 15-trait personality bballIq
    offAttrWeight: 0.58,
    defAttrWeight: 0.58,
    personalityWeight: 0.42,

    // Read-depth tiers (what layers of the floor a player actually sees)
    tier2Threshold: 68,     // >= 68 sees 2nd read (roller, dunker spot, paint-collapse kickout)
    tier3Threshold: 83,     // >= 83 sees 3rd read (weak-side cross-court skip pass, mismatch hunting, early rotation)

    // Decision processing speed (seconds between active court reads)
    highIQCadence: 0.54,    // 95 IQ reads crisply at authentic NBA half-court rhythm
    lowIQCadence: 0.96,     // 50 IQ is visibly slower to read the floor

    // Noise/error in evaluating shot PPP (low-IQ players misjudge bad shots as "good")
    highIQEvalNoise: 0.03,
    lowIQEvalNoise: 0.22,

    // Pass-vs-Shoot discipline ("good to great" pass threshold)
    goodToGreatBaseGap: 0.12,
    selflessnessWeight: 0.0032,
    egoWeight: 0.0034,

    // Defensive BBIQ behaviors
    ballWatchCutWindowBase: 0.34,
    pumpFakeBiteHighIQ: 0.14,
    pumpFakeBiteLowIQ: 0.68,
    foulTroubleDisciplineIQ: 72,
    helpRotationSpeedHighIQ: 1.12,
    helpRotationSpeedLowIQ: 0.84,

    // Fatigue drag on mental sharpness
    fatigueStartStamina: 62,
    maxFatigueIQDrop: 12,
  },

  // ===== 3. FLOOR GENERAL & BACK-LINE DEFENSIVE QUARTERBACK AURA =====
  aura: {
    minLeaderIQ: 76,
    minLeadership: 70,
    maxOffBoost: 11,
    maxDefBoost: 12,
    backlineSlotBonus: 14,
    screenCalloutBoost: 12,
    coachabilityBase: 0.55,
  },

  // ===== 4. MOTOR ("EXTRA OOMPH" — BOTH OFFENSE & DEFENSE) =====
  motor: {
    hustleWeight: 0.52,
    compWeight: 0.30,
    workEthicWeight: 0.18,
    highMotorThreshold: 78,
    lowMotorThreshold: 58,
    speedMultMin: 0.90,
    speedMultMax: 1.10,
  },

  // ===== 5. WATCHING HIPS VS. BALL-WATCHING & "IN JAIL" CRAFT =====
  duels: {
    hipDisciplineHighIQ: 0.78,
    hipDisciplineLowIQ: 0.25,
    inJailMinOffIQ: 76,
    inJailMinHandle: 78,
  },

  // ===== 6. LOCK-IN MODE (3+ STRAIGHT BUCKETS / 6+ PT OPPONENT RUN) =====
  lockIn: {
    triggerRunPts: 6,
    defIQBonus: 9,
    motorBonus: 12,
    offensePatienceBonus: 0.08,
  },

  // ===== 7. ADVANTAGE DETECTION & MISMATCH THRESHOLDS =====
  context: {
    refreshSec: 0.12,
    paintCollapseDist: 14.5,
    rimPullDist: 9.5,
    speedMismatchGap: 13,
    postMismatchGap: 12,
    foulTroubleThresholdQ13: 4,
    foulTroubleThresholdQ4: 5,
    dunkerSpotDist: 5.2,
  },

  // ===== 8. TEMPO & ANTI-HOT-POTATO GUARDRAILS =====
  tempo: {
    minHoldBeforeSwingSec: 1.25,  // Authentic NBA half-court patience (no hot-potato ping-pong!)
    maxPassesBeforeAttack: 4,
    driveCommitMinSec: 1.30,
    driveCommitMaxSec: 1.75,
    resetThresholdSec: 3.6,
  },
};
