// =============================================================================
// HARDWOOD DYNASTY — MASTER INJURY CONFIGURATION (SINGLE EDITABLE FILE)
// =============================================================================
// All tunable numbers, multipliers, frequency presets, severity ranges,
// recovery curves, body-part rating penalties, personality modifiers, and the
// full NBA/basketball injury catalog live in this ONE file.
//
// Research grounding:
//   - Drakos et al. (17-year NBA overview, PMC3445097):
//       Lower extremity = 62.4% of injuries (72.3% of games missed).
//       Lateral ankle sprain = 13.2% (#1), patellofemoral inflammation = 11.9%,
//       lumbar strain = 7.9%, hamstring strain = 3.3%.
//   - Teramoto et al. / PLOS One NBA trends (2017–2021):
//       Sprains/hyperextensions ~33.5%, contusions/superficial ~16.6%,
//       strains ~12.8%, soreness/inflammation ~12.7%.
//   - Lisfranc review (PMC11936334): ~0.2% of injuries, ~10 mo avg return,
//       high career-altering/retirement risk (~27%).
//   - ACL reconstruction: 9–12+ months. Achilles rupture: 8–12 months.
// =============================================================================

export const INJURY_SYSTEM_VERSION = 1;

// -----------------------------------------------------------------------------
// 1. FREQUENCY PRESETS (Settings: off, low, real, high)
// -----------------------------------------------------------------------------
export const INJURY_FREQUENCY_PRESETS = {
  off:  { id: 'off',  label: 'Off',       mult: 0.00, desc: 'No injuries occur during gameplay or simulation.' },
  low:  { id: 'low',  label: 'Low',       mult: 0.45, desc: 'Reduced injury rate for casual franchise runs.' },
  real: { id: 'real', label: 'Realistic', mult: 1.00, desc: 'Calibrated to modern NBA injury rates (~18% games missed).' },
  high: { id: 'high', label: 'High',      mult: 1.75, desc: 'Elevated injury chaos demanding deep 12-man rotation management.' },
};

export const DEFAULT_INJURY_FREQUENCY = 'real';

// -----------------------------------------------------------------------------
// 2. VALID PHYSICAL RISK EVENTS (NEVER caused by stick input alone!)
// -----------------------------------------------------------------------------
export const VALID_INJURY_EVENTS = {
  contact: {
    id: 'contact',
    label: 'Physical Contact',
    baseProb: 0.0018, // per checked contact event in gameplay/sim
    bodyPartWeights: { ankle: 0.14, knee: 0.14, hand_wrist: 0.22, shoulder: 0.18, abdomen: 0.18, head: 0.14 },
  },
  hard_cut: {
    id: 'hard_cut',
    label: 'Hard Cut / Pivot',
    baseProb: 0.0014,
    bodyPartWeights: { ankle: 0.34, knee: 0.36, hand_wrist: 0.02, shoulder: 0.02, abdomen: 0.25, head: 0.01 },
  },
  landing: {
    id: 'landing',
    label: 'Contested Landing',
    baseProb: 0.0024,
    bodyPartWeights: { ankle: 0.46, knee: 0.30, hand_wrist: 0.08, shoulder: 0.05, abdomen: 0.08, head: 0.03 },
  },
  flagrant_foul: {
    id: 'flagrant_foul',
    label: 'Flagrant Foul Impact',
    baseProb: 0.0280,
    bodyPartWeights: { ankle: 0.12, knee: 0.10, hand_wrist: 0.16, shoulder: 0.20, abdomen: 0.14, head: 0.28 },
  },
  rebound_traffic: {
    id: 'rebound_traffic',
    label: 'Rebound Traffic / Collision',
    baseProb: 0.0016,
    bodyPartWeights: { ankle: 0.30, knee: 0.14, hand_wrist: 0.24, shoulder: 0.10, abdomen: 0.10, head: 0.12 },
  },
  // Used by full-game sim engine as a single aggregated per-game exposure check
  sim_game_load: {
    id: 'sim_game_load',
    label: 'Full-Game Exposure',
    baseProb: 0.0195, // ~1.95% base risk per player-game at neutral durability/fatigue
    bodyPartWeights: { ankle: 0.30, knee: 0.24, hand_wrist: 0.13, shoulder: 0.08, abdomen: 0.21, head: 0.04 },
  },
};

// Events strictly blocked from triggering injury checks
export const NON_INJURY_EVENTS = new Set([
  'stick_input', 'move', 'walk', 'dribble_idle', 'sprint_alone', 'none',
]);

// -----------------------------------------------------------------------------
// 3. PLAYER DATA BOUNDS & DEFAULT GENERATION
// -----------------------------------------------------------------------------
export const PLAYER_DATA_CONFIG = {
  durabilityMin: 25,
  durabilityMax: 99,
  durabilityBaseMean: 74,
  durabilityStdDev: 12,
  ironManBonus: 7,           // added durability for players with 'Iron Man' badge
  bigManPenaltyHeightIn: 82, // 6'10"+ slight lower-body durability adjustment
  bigManPenaltyPerIn: 1.1,
  heavyWeightLbs: 248,
  heavyWeightPenalty: 2.5,
  ageDurabilityDeclineStart: 30,
  ageDurabilityDeclinePerYear: 1.2,

  fatigueMin: 0,
  fatigueMax: 100,
  fatigueBasePerMin: 1.08,       // ~34 min -> ~37 pts raw load before stamina relief
  fatigueStaminaReliefMax: 0.28, // 99 stamina cuts fatigue gain up to 28%
  fatigueBackToBackBonus: 14,    // extra carried fatigue on 2nd night of B2B
  fatigueRecoveryPerRestDay: 24, // off-day recovery rate
  fatigueRecoveryBackToBack: 10, // minimal overnight recovery on B2B
  fatigueProfRecoveryBonus: 0.25,// high professionalism recovers up to 25% faster
};

// -----------------------------------------------------------------------------
// 4. RISK CALCULATION MULTIPLIERS (All Editable!)
// -----------------------------------------------------------------------------
export const RISK_CONFIG = {
  maxSingleEventProb: 0.35, // hard safety cap per individual risk check

  // Durability (25–99): lower durability = higher risk
  // Formula: clamp(durabilityAnchor + (75 - durability) * durabilitySlope, min, max)
  durabilityBaseline: 75,
  durabilitySlope: 0.022,  // dur 95 -> 0.56x | dur 75 -> 1.00x | dur 50 -> 1.55x | dur 25 -> 2.10x
  durabilityMinMult: 0.45,
  durabilityMaxMult: 2.35,

  // Cumulative Fatigue (0–100)
  fatigueSafeThreshold: 25,
  fatigueSlopePerPoint: 0.0175, // fatigue 25 -> 1.00x | fatigue 65 -> 1.70x | fatigue 100 -> 2.31x
  fatigueMaxMult: 2.50,

  // In-Game Heavy Minutes (current game minutes played)
  heavyMinutesThreshold: 28,
  heavyMinutesSlope: 0.055,     // 28 min -> 1.00x | 36 min -> 1.44x | 44 min -> 1.88x
  heavyMinutesMaxMult: 2.10,

  // Back-to-Back games
  backToBackMult: 1.38,
  threeInFourNightsMult: 1.22,

  // Age curve
  ageYoungSafeEnd: 27,
  ageSlopePerYear: 0.045,       // age 27 -> 1.00x | age 32 -> 1.225x | age 37 -> 1.45x
  ageMaxMult: 1.75,

  // Past injury history on the SAME body part
  historySamePartPerPrior: 0.16, // each prior injury on same part adds +16% risk
  historyRecentDaysWindow: 90,   // injury within last 90 days adds extra vulnerability
  historyRecentBonus: 0.24,      // +24% re-aggravation multiplier
  historyMajorPriorBonus: 0.18,  // prior moderate/major/career-altering injury lingers
  historyMaxMult: 2.40,

  // Flagrant foul impact multiplier (in addition to flagrant event baseProb)
  flagrantFoulMult: 2.40,

  // Hard contact intensity scaling (0.5 = light bump, 1.0 = normal, 1.6 = violent collision)
  contactIntensityMin: 0.65,
  contactIntensityMax: 1.75,

  // Rushed-back recovery multiplier (used when returning early in Step 3)
  rushedBackReinjuryMult: 2.65,
};

// -----------------------------------------------------------------------------
// 5. SEVERITY TIERS & BASE DURATION RANGES (Ready for Step 2)
// -----------------------------------------------------------------------------
export const SEVERITY_TIERS = {
  knock: {
    id: 'knock',
    label: 'Knock / Day-to-Day',
    weight: 42.0,          // % of triggered injuries
    gamesMin: 0,
    gamesMax: 0,           // plays on with small penalty
    daysMin: 1,
    daysMax: 4,
    penaltyMult: 0.35,     // small in-game penalty
    mustSit: false,
  },
  minor: {
    id: 'minor',
    label: 'Minor',
    weight: 38.0,
    gamesMin: 1,
    gamesMax: 5,
    daysMin: 2,
    daysMax: 12,
    penaltyMult: 0.65,
    mustSit: true,
  },
  moderate: {
    id: 'moderate',
    label: 'Moderate',
    weight: 15.2,
    gamesMin: 8,
    gamesMax: 28,          // ~2–8 weeks
    daysMin: 14,
    daysMax: 56,
    penaltyMult: 1.00,
    mustSit: true,
  },
  major: {
    id: 'major',
    label: 'Major',
    weight: 4.35,
    gamesMin: 36,
    gamesMax: 82,          // ~3–9 months
    daysMin: 90,
    daysMax: 270,
    penaltyMult: 1.45,
    mustSit: true,
  },
  career_altering: {
    id: 'career_altering',
    label: 'Career-Altering',
    weight: 0.45,          // very rare (~1 every 2-3 seasons league-wide)
    gamesMin: 68,
    gamesMax: 120,
    daysMin: 240,
    daysMax: 420,
    penaltyMult: 1.85,
    permanentAttrDrop: [3, 9], // permanent peak-athleticism drop range
    mustSit: true,
  },
};

// -----------------------------------------------------------------------------
// 6. BODY PARTS & ATTRIBUTE PENALTIES (Matches Spec Exactly; Ready for Step 3)
// -----------------------------------------------------------------------------
export const BODY_PARTS = {
  ankle: {
    id: 'ankle',
    label: 'Ankle / Foot',
    group: 'ankle_knee',
    // Speed, cuts, vertical, planting
    affectedAttrs: { speed: -8, firstStep: -9, lateral: -9, hipFluidity: -7, vert: -8, layup: -4 },
    mustSitUntilCleared: false,
  },
  knee: {
    id: 'knee',
    label: 'Knee / Leg',
    group: 'ankle_knee',
    // Speed, cuts, vertical, planting
    affectedAttrs: { speed: -9, firstStep: -10, lateral: -10, hipFluidity: -8, vert: -10, layup: -5 },
    mustSitUntilCleared: false,
  },
  hand_wrist: {
    id: 'hand_wrist',
    label: 'Hand / Wrist',
    group: 'hand_wrist',
    // Handling, shooting
    affectedAttrs: { handle: -10, pass: -7, three: -8, mid: -7, ft: -8, close: -5, steal: -4 },
    mustSitUntilCleared: false,
  },
  shoulder: {
    id: 'shoulder',
    label: 'Shoulder / Arm',
    group: 'shoulder',
    // Shooting, finishing
    affectedAttrs: { three: -7, mid: -7, ft: -6, layup: -8, close: -7, post: -5, block: -5 },
    mustSitUntilCleared: false,
  },
  abdomen: {
    id: 'abdomen',
    label: 'Abdomen / Core / Back',
    group: 'abdomen',
    // Speed, cuts, vertical, planting
    affectedAttrs: { speed: -7, firstStep: -8, lateral: -7, hipFluidity: -7, vert: -8, strength: -6, stamina: -9 },
    mustSitUntilCleared: false,
  },
  head: {
    id: 'head',
    label: 'Head / Concussion Protocol',
    group: 'head',
    // Must sit until cleared
    affectedAttrs: {},
    mustSitUntilCleared: true,
  },
};

export const BODY_PART_KEYS = Object.keys(BODY_PARTS);

// -----------------------------------------------------------------------------
// 7. RECOVERY MODES & PERSONALITY MODIFIERS (Ready for Step 3 & Step 4)
// -----------------------------------------------------------------------------
export const RECOVERY_CONFIG = {
  modes: {
    rest: {
      id: 'rest',
      label: 'Rest',
      speedMult: 1.00,
      reinjuryRiskMult: 0.85,
      returnReadinessPct: 0.90,
      desc: 'Standard conservative healing. Safest long-term durability outcome.',
    },
    rehab: {
      id: 'rehab',
      label: 'Active Rehab',
      speedMult: 1.18,
      reinjuryRiskMult: 0.78,
      returnReadinessPct: 0.95,
      desc: 'Targeted sports-science rehab. Slightly faster return and stronger soft tissue.',
    },
    rush: {
      id: 'rush',
      label: 'Rush Back',
      speedMult: 1.65,
      reinjuryRiskMult: 2.65, // major re-injury risk!
      returnReadinessPct: 0.72, // returns rusty with bigger initial rating penalties
      desc: 'Clears early to play through pain — severely raises re-injury risk and limits peak ratings.',
    },
  },
  gradualReturnGames: {
    knock: 2,
    minor: 4,
    moderate: 8,
    major: 16,
    career_altering: 28,
  },
  workEthicHealBonusMax: 0.22,        // 99 work ethic speeds healing up to +22%
  professionalismHealBonusMax: 0.18,  // 99 professionalism speeds healing up to +18%
  moraleDropPerGameMissed: 0.55,      // morale drops on long absences
  moraleDropCap: 22,
  competitivePushThreshold: 80,       // competitive players push to return early
};

// -----------------------------------------------------------------------------
// 7B. DUAL CONNECTED WEAR & TEAR CONFIG (Short-Term Acute + Long-Term Career)
// -----------------------------------------------------------------------------
// Short-Term Wear (0–100): in-season acute load from minutes, back-to-backs,
//   knocks, recent injuries, and rushing back. Recovers with rest days.
// Long-Term Wear (0–100): career structural mileage, scar tissue from past
//   Moderate/Major/Career-Altering injuries, age mileage, and permanent bleed
//   from chronic Short-Term overload. Recovers only slightly each offseason
//   and never drops below a player's surgical structuralFloor.
// Connection:
//   - High Long-Term wear makes Short-Term strain build FASTER and recover SLOWER.
//   - Chronic Short-Term overload (>= overflowThreshold) or rushing back bleeds
//     permanent mileage into Long-Term wear.
//   - Combined Injury / Re-Injury Risk blends BOTH + a compounding synergy term.
// -----------------------------------------------------------------------------
export const WEAR_TEAR_CONFIG = {
  shortTerm: {
    min: 0,
    max: 100,
    // Acute strain added per minute played in a game by anatomical zone
    perMinLoadByPart: {
      ankle: 0.24,
      knee: 0.22,
      abdomen: 0.16,
      hand_wrist: 0.08,
      shoulder: 0.07,
      head: 0.02,
    },
    heavyMinThreshold: 32,          // minutes above 32 accelerate acute strain
    heavyMinExtraSlope: 0.038,      // +3.8% acute load per minute over 32
    backToBackLoadMult: 1.45,       // 2nd night of B2B adds 45% more acute joint strain
    restRecoveryPerDay: 5.5,        // acute points healed per off-day
    sidelinedRecoveryMult: 1.35,    // resting while sidelined heals ST faster
    profRecoveryBonusMax: 0.25,     // high Professionalism heals ST up to 25% faster
    injurySpikeBySeverity: {
      knock: 16,
      minor: 28,
      moderate: 46,
      major: 66,
      career_altering: 82,
    },
    rushBackSpike: 24,              // rushing back immediately spikes ST strain
    overflowThreshold: 65,          // playing with ST >= 65 bleeds into Long-Term
    overflowBleedRate: 0.11,        // 11% of ST excess above 65 per game -> LT wear
    overflowBleedCapPerGame: 3.5,   // max permanent LT bleed from a single game
    recentEventWindowDays: 90,      // franchise injuries within 90d count as Short-Term history
  },

  longTerm: {
    min: 0,
    max: 100,
    // Permanent career wear added when an injury occurs on that body part
    injuryAddBySeverity: {
      knock: 1.5,
      minor: 4.5,
      moderate: 13.0,
      major: 26.0,
      career_altering: 42.0,
    },
    // Permanent surgical/structural scar floor that never fully heals away
    structuralFloorBySeverity: {
      knock: 0,
      minor: 1.0,
      moderate: 5.0,
      major: 15.0,
      career_altering: 26.0,
    },
    rushBackPermanentBleed: 8.0,    // rushing back adds permanent LT scar wear
    rushBackFloorAdd: 4.0,
    ageMileageStartAge: 26,
    ageMileagePerYearByPart: {
      ankle: 1.15,
      knee: 1.45,
      abdomen: 1.05,
      shoulder: 0.55,
      hand_wrist: 0.45,
      head: 0.15,
    },
    // Offseason rehab heals some LT wear, but NEVER below structuralFloor + age baseline
    offseasonRecoveryBase: 5.0,
    offseasonRecoveryProfBonusMax: 4.0,
    // Bidirectional connection: high LT wear accelerates ST buildup & slows ST recovery
    shortTermBuildAmpMax: 0.65,     // at LT 100, ST builds up to +65% faster
    shortTermRecoveryDragMax: 0.45, // at LT 100, ST recovers up to -45% slower
  },

  combinedRisk: {
    shortTermWeight: 0.52,
    longTermWeight: 0.48,
    synergyBonusMax: 22,            // compounding risk when BOTH ST and LT are elevated
    riskMultBase: 1.00,
    riskMultPerCombinedPoint: 0.0145, // 0->1.00x | 25->1.36x | 50->1.73x | 75->2.09x | 100->2.45x
    riskMultMax: 2.55,
  },

  // Color-coded risk & wear tiers used across Body Map, badges & Player Card
  riskColorTiers: [
    { id: 'low',      min: 0,  max: 24,  label: 'Low Risk',  shortLabel: 'Low',      color: '#35c47a', bg: 'rgba(53, 196, 122, 0.16)', border: 'rgba(53, 196, 122, 0.46)' },
    { id: 'elevated', min: 25, max: 49,  label: 'Elevated',  shortLabel: 'Elevated', color: '#e5b84b', bg: 'rgba(229, 184, 75, 0.16)', border: 'rgba(229, 184, 75, 0.48)' },
    { id: 'high',     min: 50, max: 74,  label: 'High Risk', shortLabel: 'High',     color: '#f97316', bg: 'rgba(249, 115, 22, 0.18)', border: 'rgba(249, 115, 22, 0.52)' },
    { id: 'critical', min: 75, max: 100, label: 'Critical',  shortLabel: 'Critical', color: '#e35d56', bg: 'rgba(227, 93, 86, 0.20)',  border: 'rgba(227, 93, 86, 0.58)' },
  ],
};

// -----------------------------------------------------------------------------
// 7C. REAL-LIFE NBA CAREER INJURY HISTORIES & DURABILITY PROFILES
// -----------------------------------------------------------------------------
// Keyed by exact parodyRosters.js player names. Hydrated once per player on
// league creation / load so real-life histories (Lillard's Achilles, Butler's
// ACL, Tatum's Achilles, Embiid's meniscus/foot, Kawhi's knee, Mikal Bridges'
// Ironman durability, etc.) directly seed Long-Term & Short-Term Wear & Tear!
// -----------------------------------------------------------------------------
export const REAL_NBA_INJURY_PROFILES = {
  // === MAJOR RECENT ACHILLES / ACL / STRUCTURAL STORIES ===
  'D. Lillrd': {
    durability: 64,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2025, severity: 'career_altering', gamesMissed: 82, isRecent: true },
      { part: 'ankle', name: 'Grade 1 Calf / Achilles Strain', year: 2024, severity: 'minor', gamesMissed: 6 },
      { part: 'abdomen', name: 'Core Muscle / Abdominal Surgery', year: 2022, severity: 'major', gamesMissed: 47 },
    ],
  },
  'J. Butlr': {
    durability: 62,
    history: [
      { part: 'knee', name: 'Complete ACL Tear (Right Knee)', year: 2026, severity: 'career_altering', gamesMissed: 78, isRecent: true },
      { part: 'knee', name: 'Grade 2 MCL Sprain', year: 2024, severity: 'moderate', gamesMissed: 14 },
      { part: 'ankle', name: 'Grade 2 Lateral Ankle Sprain', year: 2023, severity: 'minor', gamesMissed: 5 },
    ],
  },
  'J. Tatm': {
    durability: 79,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2025, severity: 'career_altering', gamesMissed: 66, isRecent: true },
      { part: 'hand_wrist', name: 'Wrist Tendinitis', year: 2022, severity: 'minor', gamesMissed: 3 },
    ],
  },
  'T. Hali': {
    durability: 72,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture (Finals)', year: 2025, severity: 'career_altering', gamesMissed: 82, isRecent: true },
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2024, severity: 'moderate', gamesMissed: 13 },
      { part: 'abdomen', name: 'Lower Back Spasms', year: 2024, severity: 'minor', gamesMissed: 4 },
    ],
  },
  'K. Irvng': {
    durability: 58,
    history: [
      { part: 'knee', name: 'Complete ACL Tear', year: 2025, severity: 'career_altering', gamesMissed: 82, isRecent: true },
      { part: 'ankle', name: 'Grade 2 Lateral Ankle Sprain', year: 2021, severity: 'moderate', gamesMissed: 10 },
      { part: 'shoulder', name: 'Shoulder Impingement Surgery', year: 2020, severity: 'major', gamesMissed: 42 },
      { part: 'knee', name: 'Fractured Kneecap (Patella)', year: 2015, severity: 'major', gamesMissed: 24 },
    ],
  },
  'J. Embde': {
    durability: 42,
    history: [
      { part: 'knee', name: 'Left Knee Arthroscopic Surgery', year: 2025, severity: 'major', gamesMissed: 58, isRecent: true },
      { part: 'knee', name: 'Meniscus Tear (Surgical Repair)', year: 2024, severity: 'major', gamesMissed: 43 },
      { part: 'head', name: 'Orbital Bone Fracture', year: 2022, severity: 'moderate', gamesMissed: 4 },
      { part: 'knee', name: 'Meniscus Tear (Left Knee)', year: 2017, severity: 'major', gamesMissed: 51 },
      { part: 'ankle', name: 'Navicular Stress Fracture', year: 2015, severity: 'major', gamesMissed: 82 },
    ],
  },
  'K. Leonr': {
    durability: 46,
    history: [
      { part: 'knee', name: 'Chronic Right Knee Inflammation', year: 2024, severity: 'major', gamesMissed: 36, isRecent: true },
      { part: 'knee', name: 'Torn Right Meniscus', year: 2023, severity: 'major', gamesMissed: 24 },
      { part: 'knee', name: 'Complete ACL Tear (Right Knee)', year: 2021, severity: 'career_altering', gamesMissed: 82 },
      { part: 'knee', name: 'Quadriceps Tendinopathy', year: 2018, severity: 'major', gamesMissed: 73 },
    ],
  },
  'A. Daviz': {
    durability: 52,
    history: [
      { part: 'abdomen', name: 'Grade 2 Adductor / Groin Strain', year: 2026, severity: 'major', gamesMissed: 48, isRecent: true },
      { part: 'ankle', name: 'Midfoot Stress Injury', year: 2023, severity: 'moderate', gamesMissed: 20 },
      { part: 'knee', name: 'Grade 2 MCL Sprain', year: 2022, severity: 'moderate', gamesMissed: 17 },
      { part: 'ankle', name: 'Calf / Achilles Tendinosis', year: 2021, severity: 'moderate', gamesMissed: 30 },
    ],
  },
  'J. Mornt': {
    durability: 56,
    history: [
      { part: 'shoulder', name: 'Elbow UCL Sprain', year: 2026, severity: 'major', gamesMissed: 44, isRecent: true },
      { part: 'shoulder', name: 'Torn Shoulder Labrum (SLAP)', year: 2024, severity: 'major', gamesMissed: 62 },
      { part: 'abdomen', name: 'Hip Subluxation / Pelvic Strain', year: 2024, severity: 'moderate', gamesMissed: 10 },
      { part: 'knee', name: 'Knee Bone Bruise', year: 2022, severity: 'moderate', gamesMissed: 12 },
    ],
  },
  'Z. Willz': {
    durability: 48,
    history: [
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2024, severity: 'moderate', gamesMissed: 27, isRecent: true },
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2023, severity: 'major', gamesMissed: 45 },
      { part: 'ankle', name: 'Jones Fracture (5th Metatarsal)', year: 2021, severity: 'major', gamesMissed: 82 },
      { part: 'knee', name: 'Meniscus Tear (Surgical Repair)', year: 2019, severity: 'major', gamesMissed: 44 },
    ],
  },
  'L. Bal': {
    durability: 54,
    history: [
      { part: 'ankle', name: 'Recurring Grade 2 Ankle Sprains', year: 2024, severity: 'major', gamesMissed: 48, isRecent: true },
      { part: 'ankle', name: 'Displaced Right Ankle Fracture', year: 2023, severity: 'major', gamesMissed: 36 },
      { part: 'hand_wrist', name: 'Distal Radius Wrist Fracture', year: 2021, severity: 'moderate', gamesMissed: 21 },
    ],
  },
  'C. Holmg': {
    durability: 66,
    history: [
      { part: 'abdomen', name: 'Right Iliac Wing / Hip Fracture', year: 2024, severity: 'major', gamesMissed: 39, isRecent: true },
      { part: 'ankle', name: 'Lisfranc Fracture-Dislocation', year: 2022, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'V. Wemby': {
    durability: 76,
    history: [
      { part: 'shoulder', name: 'Venous Thoracic Outlet / Shoulder DVT', year: 2025, severity: 'major', gamesMissed: 30, isRecent: true },
      { part: 'ankle', name: 'Grade 1 Lateral Ankle Sprain', year: 2024, severity: 'minor', gamesMissed: 4 },
    ],
  },
  'K. Durnt': {
    durability: 68,
    history: [
      { part: 'knee', name: 'Grade 2 MCL Sprain', year: 2023, severity: 'moderate', gamesMissed: 20 },
      { part: 'knee', name: 'Grade 2 MCL Sprain', year: 2022, severity: 'moderate', gamesMissed: 21 },
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2019, severity: 'career_altering', gamesMissed: 82 },
      { part: 'ankle', name: 'Jones Fracture (5th Metatarsal)', year: 2015, severity: 'major', gamesMissed: 55 },
    ],
  },
  'K. Zinger': {
    durability: 52,
    history: [
      { part: 'ankle', name: 'Medial Retinaculum / Ankle Tendon Surgery', year: 2024, severity: 'major', gamesMissed: 32, isRecent: true },
      { part: 'knee', name: 'Meniscus Tear', year: 2020, severity: 'major', gamesMissed: 24 },
      { part: 'knee', name: 'Complete ACL Tear', year: 2018, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'P. Jorgz': {
    durability: 59,
    history: [
      { part: 'knee', name: 'Knee Hyperextension & Bone Bruise', year: 2025, severity: 'moderate', gamesMissed: 28, isRecent: true },
      { part: 'shoulder', name: 'Dual Shoulder Labrum / Rotator Cuff Surgery', year: 2019, severity: 'major', gamesMissed: 24 },
      { part: 'knee', name: 'Tibia / Fibula Fracture', year: 2014, severity: 'major', gamesMissed: 76 },
    ],
  },
  'J. Murry': {
    durability: 68,
    history: [
      { part: 'knee', name: 'Calf & Hamstring Strains', year: 2024, severity: 'moderate', gamesMissed: 16 },
      { part: 'knee', name: 'Complete ACL Tear (Left Knee)', year: 2021, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'M. Portr': {
    durability: 64,
    history: [
      { part: 'abdomen', name: 'Herniated Lumbar Disc (Surgery)', year: 2021, severity: 'major', gamesMissed: 73 },
      { part: 'abdomen', name: 'Degenerative Spinal Disc Surgery', year: 2018, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'D. Murry': {
    durability: 60,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2025, severity: 'career_altering', gamesMissed: 68, isRecent: true },
      { part: 'hand_wrist', name: 'Fractured Left Hand', year: 2024, severity: 'moderate', gamesMissed: 17 },
      { part: 'knee', name: 'Complete ACL Tear', year: 2018, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'M. Robsn': {
    durability: 50,
    history: [
      { part: 'ankle', name: 'Ankle Stress Fracture Re-Surgery', year: 2024, severity: 'major', gamesMissed: 56, isRecent: true },
      { part: 'hand_wrist', name: 'Thumb Fracture Surgery', year: 2023, severity: 'moderate', gamesMissed: 14 },
      { part: 'ankle', name: 'Fifth Metatarsal Foot Fracture', year: 2021, severity: 'major', gamesMissed: 40 },
    ],
  },
  'R. Wilms': {
    durability: 44,
    history: [
      { part: 'knee', name: 'Patellar Ligament Knee Surgery', year: 2023, severity: 'major', gamesMissed: 76, isRecent: true },
      { part: 'knee', name: 'Meniscus Tear (Surgical Repair)', year: 2022, severity: 'major', gamesMissed: 44 },
    ],
  },
  'S. Curvy': {
    durability: 74,
    history: [
      { part: 'shoulder', name: 'Shoulder Subluxation', year: 2023, severity: 'moderate', gamesMissed: 11 },
      { part: 'ankle', name: 'Grade 2 Foot Ligament Sprain', year: 2022, severity: 'moderate', gamesMissed: 12 },
      { part: 'hand_wrist', name: 'Broken Left Hand (2nd Metacarpal)', year: 2019, severity: 'major', gamesMissed: 58 },
      { part: 'ankle', name: 'Chronic Ankle Ligament Reconstruction', year: 2012, severity: 'major', gamesMissed: 40 },
    ],
  },
  'L. Jems': {
    durability: 84,
    history: [
      { part: 'ankle', name: 'Foot Tendon Tear', year: 2023, severity: 'moderate', gamesMissed: 13 },
      { part: 'ankle', name: 'High Ankle Sprain (Syndesmosis)', year: 2021, severity: 'moderate', gamesMissed: 26 },
      { part: 'abdomen', name: 'Grade 2 Groin Tear', year: 2018, severity: 'moderate', gamesMissed: 17 },
    ],
  },
  'K. Thmps': {
    durability: 64,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2020, severity: 'career_altering', gamesMissed: 82 },
      { part: 'knee', name: 'Complete ACL Tear', year: 2019, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'J. Isac': {
    durability: 45,
    history: [
      { part: 'abdomen', name: 'Torn Left Adductor (Surgery)', year: 2023, severity: 'major', gamesMissed: 42 },
      { part: 'knee', name: 'Complete ACL Tear', year: 2020, severity: 'career_altering', gamesMissed: 120 },
    ],
  },
  'B. Simns': {
    durability: 46,
    history: [
      { part: 'abdomen', name: 'Herniated Lumbar Disc / Nerve Impingement', year: 2024, severity: 'major', gamesMissed: 67, isRecent: true },
      { part: 'abdomen', name: 'Degenerative Spinal Disc Surgery', year: 2022, severity: 'career_altering', gamesMissed: 82 },
    ],
  },
  'B. Beal': {
    durability: 57,
    history: [
      { part: 'abdomen', name: 'Lumbar Back Strain', year: 2024, severity: 'moderate', gamesMissed: 24, isRecent: true },
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2023, severity: 'moderate', gamesMissed: 22 },
      { part: 'hand_wrist', name: 'Scapholunate Wrist Ligament Surgery', year: 2022, severity: 'major', gamesMissed: 40 },
    ],
  },
  'K. Midltn': {
    durability: 55,
    history: [
      { part: 'ankle', name: 'Bilateral Ankle Arthroscopic Surgery', year: 2024, severity: 'major', gamesMissed: 36, isRecent: true },
      { part: 'knee', name: 'Grade 2 MCL Sprain & Knee Surgery', year: 2022, severity: 'major', gamesMissed: 48 },
    ],
  },
  'S. Adms': {
    durability: 62,
    history: [
      { part: 'knee', name: 'Grade 3 PCL Tear (Surgery)', year: 2023, severity: 'major', gamesMissed: 82 },
    ],
  },
  'S. Bey': {
    durability: 68,
    history: [
      { part: 'knee', name: 'Complete ACL Tear', year: 2024, severity: 'career_altering', gamesMissed: 82, isRecent: true },
    ],
  },
  'D. Meltn': {
    durability: 58,
    history: [
      { part: 'knee', name: 'Complete ACL Tear', year: 2024, severity: 'career_altering', gamesMissed: 76, isRecent: true },
      { part: 'abdomen', name: 'Lumbar Spine Stress Reaction', year: 2024, severity: 'moderate', gamesMissed: 32 },
    ],
  },
  'J. Wisemn': {
    durability: 52,
    history: [
      { part: 'ankle', name: 'Complete Achilles Tendon Rupture', year: 2024, severity: 'career_altering', gamesMissed: 81, isRecent: true },
      { part: 'knee', name: 'Meniscus Tear (Surgical Repair)', year: 2021, severity: 'major', gamesMissed: 82 },
    ],
  },
  'L. Donk': {
    durability: 74,
    history: [
      { part: 'knee', name: 'Grade 2 Calf (Soleus) Strain', year: 2025, severity: 'moderate', gamesMissed: 22, isRecent: true },
      { part: 'knee', name: 'Knee Sprain & Calf Strain', year: 2022, severity: 'moderate', gamesMissed: 8 },
    ],
  },
  'G. Freak': {
    durability: 85,
    history: [
      { part: 'knee', name: 'Soleus Calf Strain', year: 2024, severity: 'moderate', gamesMissed: 9 },
      { part: 'abdomen', name: 'Lower Back Contusion', year: 2023, severity: 'minor', gamesMissed: 3 },
      { part: 'knee', name: 'Mild Knee Hyperextension', year: 2021, severity: 'minor', gamesMissed: 4 },
    ],
  },
  'T. Yung': {
    durability: 74,
    history: [
      { part: 'ankle', name: 'Achilles Tendinitis Flare-Up', year: 2025, severity: 'minor', gamesMissed: 6, isRecent: true },
      { part: 'hand_wrist', name: 'Finger UCL Tear Surgery', year: 2024, severity: 'moderate', gamesMissed: 23 },
    ],
  },
  'B. Ingrn': {
    durability: 60,
    history: [
      { part: 'ankle', name: 'High Ankle Sprain', year: 2024, severity: 'moderate', gamesMissed: 24, isRecent: true },
      { part: 'ankle', name: 'Grade 2 Great Toe Contusion', year: 2023, severity: 'moderate', gamesMissed: 29 },
      { part: 'shoulder', name: 'Venous Thoracic Outlet / Shoulder DVT', year: 2019, severity: 'major', gamesMissed: 19 },
    ],
  },
  'D. Garlnd': {
    durability: 70,
    history: [
      { part: 'ankle', name: 'Grade 2 Turf Toe / Ankle Sprain', year: 2025, severity: 'moderate', gamesMissed: 12, isRecent: true },
      { part: 'head', name: 'Hairline Jaw Fracture', year: 2023, severity: 'moderate', gamesMissed: 19 },
    ],
  },
  'K. Tawns': {
    durability: 71,
    history: [
      { part: 'knee', name: 'Meniscus Tear (Arthroscopic Trim)', year: 2024, severity: 'moderate', gamesMissed: 18 },
      { part: 'knee', name: 'Grade 3 Calf Strain', year: 2022, severity: 'major', gamesMissed: 51 },
    ],
  },
  'O. Anoby': {
    durability: 68,
    history: [
      { part: 'shoulder', name: 'Elbow Bone Spur Surgery', year: 2024, severity: 'moderate', gamesMissed: 18 },
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2024, severity: 'moderate', gamesMissed: 8 },
      { part: 'hand_wrist', name: 'Grade 1 Wrist Sprain', year: 2023, severity: 'minor', gamesMissed: 6 },
    ],
  },
  'D. Mitch': {
    durability: 76,
    history: [
      { part: 'knee', name: 'Knee Bone Bruise & Calf Strain', year: 2024, severity: 'moderate', gamesMissed: 18 },
      { part: 'ankle', name: 'Grade 2 Lateral Ankle Sprain', year: 2021, severity: 'moderate', gamesMissed: 16 },
    ],
  },
  'Z. LaVin': {
    durability: 64,
    history: [
      { part: 'ankle', name: 'Jones / Midfoot Foot Surgery', year: 2024, severity: 'major', gamesMissed: 57 },
      { part: 'knee', name: 'Complete ACL Tear', year: 2017, severity: 'career_altering', gamesMissed: 60 },
    ],
  },
  'C. Cunn': {
    durability: 75,
    history: [
      { part: 'knee', name: 'Left Tibial Stress Fracture Surgery', year: 2022, severity: 'major', gamesMissed: 70 },
    ],
  },
  'T. Herro': {
    durability: 67,
    history: [
      { part: 'ankle', name: 'Foot / Knee Tendinitis', year: 2024, severity: 'moderate', gamesMissed: 20 },
      { part: 'hand_wrist', name: 'Broken Right Hand', year: 2023, severity: 'moderate', gamesMissed: 18 },
    ],
  },
  'P. Banc': {
    durability: 81,
    history: [
      { part: 'abdomen', name: 'Grade 2 Oblique Tear', year: 2024, severity: 'moderate', gamesMissed: 34, isRecent: true },
    ],
  },
  'F. Wagnr': {
    durability: 83,
    history: [
      { part: 'abdomen', name: 'Grade 2 Oblique Tear', year: 2024, severity: 'moderate', gamesMissed: 20, isRecent: true },
    ],
  },
  'D. Bane': {
    durability: 70,
    history: [
      { part: 'ankle', name: 'Grade 3 Ankle Sprain', year: 2024, severity: 'moderate', gamesMissed: 28 },
      { part: 'abdomen', name: 'Oblique Strain', year: 2024, severity: 'moderate', gamesMissed: 10 },
      { part: 'ankle', name: 'Grade 2 Turf Toe', year: 2022, severity: 'moderate', gamesMissed: 17 },
    ],
  },
  'J. Suggz': {
    durability: 64,
    history: [
      { part: 'knee', name: 'Knee Trochlea Cartilage Surgery', year: 2025, severity: 'major', gamesMissed: 44, isRecent: true },
      { part: 'ankle', name: 'Grade 2 Ankle Sprain', year: 2022, severity: 'moderate', gamesMissed: 18 },
    ],
  },
  'J. Brwn': {
    durability: 77,
    history: [
      { part: 'knee', name: 'Knee Posterior Impingement', year: 2025, severity: 'moderate', gamesMissed: 14, isRecent: true },
      { part: 'head', name: 'Facial Bone Fracture', year: 2023, severity: 'minor', gamesMissed: 4 },
      { part: 'hand_wrist', name: 'Scapholunate Wrist Ligament Tear', year: 2021, severity: 'major', gamesMissed: 16 },
    ],
  },
  'J. Brunsn': {
    durability: 80,
    history: [
      { part: 'ankle', name: 'Grade 2 Lateral Ankle Sprain', year: 2025, severity: 'moderate', gamesMissed: 15, isRecent: true },
      { part: 'hand_wrist', name: 'Fractured Left Hand', year: 2024, severity: 'moderate', gamesMissed: 12 },
    ],
  },
  'D. Foxx': {
    durability: 79,
    history: [
      { part: 'hand_wrist', name: 'Finger Tendon Surgery', year: 2025, severity: 'moderate', gamesMissed: 18, isRecent: true },
      { part: 'ankle', name: 'Grade 1 Lateral Ankle Sprain', year: 2023, severity: 'minor', gamesMissed: 5 },
    ],
  },
  'A. Sengn': {
    durability: 80,
    history: [
      { part: 'ankle', name: 'Grade 3 Ankle Sprain & Knee Bruise', year: 2024, severity: 'moderate', gamesMissed: 18 },
    ],
  },
  'S. Barnz': {
    durability: 79,
    history: [
      { part: 'head', name: 'Orbital Bone Fracture', year: 2024, severity: 'moderate', gamesMissed: 11, isRecent: true },
      { part: 'hand_wrist', name: 'Fractured Left Hand', year: 2024, severity: 'moderate', gamesMissed: 22 },
    ],
  },
  'J. Randl': {
    durability: 74,
    history: [
      { part: 'shoulder', name: 'Anterior Shoulder Dislocation Surgery', year: 2024, severity: 'major', gamesMissed: 36 },
      { part: 'knee', name: 'Tibia Fracture', year: 2014, severity: 'major', gamesMissed: 81 },
    ],
  },
  'J. McKan': {
    durability: 72,
    history: [
      { part: 'knee', name: 'Lateral Meniscus Tear Surgery', year: 2024, severity: 'major', gamesMissed: 58, isRecent: true },
    ],
  },
  'N. Topic': {
    durability: 68,
    history: [
      { part: 'knee', name: 'Complete ACL Tear', year: 2024, severity: 'career_altering', gamesMissed: 82, isRecent: true },
    ],
  },
  'M. Wagnr': {
    durability: 68,
    history: [
      { part: 'knee', name: 'Complete ACL Tear', year: 2024, severity: 'career_altering', gamesMissed: 54, isRecent: true },
    ],
  },
  'G. Wilms': {
    durability: 66,
    history: [
      { part: 'knee', name: 'Complete ACL & Meniscus Tear', year: 2024, severity: 'career_altering', gamesMissed: 66, isRecent: true },
    ],
  },
  'H. Jonez': {
    durability: 72,
    history: [
      { part: 'shoulder', name: 'Torn Shoulder Labrum (SLAP)', year: 2025, severity: 'major', gamesMissed: 52, isRecent: true },
    ],
  },
  'D. Livly': {
    durability: 68,
    history: [
      { part: 'ankle', name: 'Ankle Stress Fracture', year: 2025, severity: 'moderate', gamesMissed: 30, isRecent: true },
    ],
  },
  'M. Wilms': {
    durability: 56,
    history: [
      { part: 'abdomen', name: 'Lower Back Stress Injury', year: 2024, severity: 'major', gamesMissed: 60 },
    ],
  },
  'J. Vandb': {
    durability: 56,
    history: [
      { part: 'ankle', name: 'Bilateral Foot Surgery', year: 2024, severity: 'major', gamesMissed: 58, isRecent: true },
    ],
  },
  'M. Smrt': {
    durability: 62,
    history: [
      { part: 'hand_wrist', name: 'Severe Finger Tear & Ankle Sprains', year: 2024, severity: 'moderate', gamesMissed: 45, isRecent: true },
    ],
  },
  'A. Caruz': {
    durability: 68,
    history: [
      { part: 'abdomen', name: 'Hip & Hamstring Strains', year: 2024, severity: 'minor', gamesMissed: 14 },
      { part: 'hand_wrist', name: 'Distal Radius Wrist Fracture', year: 2022, severity: 'moderate', gamesMissed: 22 },
    ],
  },
  'J. Jksn': {
    durability: 74,
    history: [
      { part: 'ankle', name: 'Foot Stress Fracture Surgery', year: 2022, severity: 'major', gamesMissed: 24 },
      { part: 'knee', name: 'Meniscus Tear (Surgical Repair)', year: 2020, severity: 'major', gamesMissed: 61 },
    ],
  },
  'B. Millr': {
    durability: 71,
    history: [
      { part: 'hand_wrist', name: 'Scapholunate Wrist Ligament Surgery', year: 2025, severity: 'major', gamesMissed: 50, isRecent: true },
    ],
  },
  'J. Hardn': {
    durability: 77,
    history: [
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2022, severity: 'moderate', gamesMissed: 18 },
      { part: 'knee', name: 'Grade 2 Hamstring Strain', year: 2021, severity: 'moderate', gamesMissed: 18 },
    ],
  },
  'D. Buker': {
    durability: 78,
    history: [
      { part: 'abdomen', name: 'Groin & Calf Strains', year: 2023, severity: 'moderate', gamesMissed: 21 },
      { part: 'knee', name: 'Grade 1 Hamstring Strain', year: 2022, severity: 'minor', gamesMissed: 5 },
    ],
  },
  'E. Mobly': {
    durability: 79,
    history: [
      { part: 'knee', name: 'Knee Arthroscopic Surgery', year: 2024, severity: 'moderate', gamesMissed: 22 },
    ],
  },
  'T. Maxy': {
    durability: 87,
    history: [
      { part: 'ankle', name: 'Minor Foot Fracture', year: 2022, severity: 'moderate', gamesMissed: 18 },
    ],
  },
  'P. Siakm': {
    durability: 90,
    history: [
      { part: 'shoulder', name: 'Torn Shoulder Labrum', year: 2021, severity: 'moderate', gamesMissed: 12 },
    ],
  },
  'B. Adebo': {
    durability: 90,
    history: [
      { part: 'hand_wrist', name: 'Thumb UCL Surgery', year: 2021, severity: 'moderate', gamesMissed: 22 },
    ],
  },
  // === NBA IRONMEN (HIGH DURABILITY, ULTRA-LOW WEAR) ===
  'M. Bridgs': { durability: 98, history: [] },
  'H. Barz':   { durability: 95, history: [] },
  'N. Jokr':   { durability: 93, history: [{ part: 'hand_wrist', name: 'Mild Wrist Soreness', year: 2023, severity: 'minor', gamesMissed: 3 }] },
  'A. Edwrds': { durability: 92, history: [{ part: 'ankle', name: 'Grade 1 Lateral Ankle Sprain', year: 2023, severity: 'minor', gamesMissed: 3 }] },
  'D. Sabns':  { durability: 92, history: [{ part: 'hand_wrist', name: 'Thumb UCL Avulsion (Played Through)', year: 2022, severity: 'knock', gamesMissed: 1 }] },
  'J. Hartz':  { durability: 92, history: [{ part: 'abdomen', name: 'Abdominal Strain', year: 2024, severity: 'minor', gamesMissed: 2 }] },
  'S. Gilg':   { durability: 91, history: [{ part: 'ankle', name: 'Plantar Fasciitis Flare-Up', year: 2021, severity: 'moderate', gamesMissed: 25 }] },
  'D. Whyt':   { durability: 91, history: [{ part: 'ankle', name: 'Mild Ankle Sprain', year: 2022, severity: 'minor', gamesMissed: 3 }] },
  'R. Gobr':   { durability: 89, history: [{ part: 'knee', name: 'Mild Knee Contusion', year: 2022, severity: 'minor', gamesMissed: 4 }] },
  'J. Alen':   { durability: 89, history: [{ part: 'abdomen', name: 'Bruised Ribs', year: 2024, severity: 'minor', gamesMissed: 5 }] },
};

// -----------------------------------------------------------------------------
// 8. COMPREHENSIVE NBA / BASKETBALL INJURY CATALOG (100+ Real Injuries)
// -----------------------------------------------------------------------------
// Fields:
//   id, name, bodyPart (matches BODY_PARTS), severity (matches SEVERITY_TIERS),
//   weight (relative rarity within that bodyPart + severity bucket),
//   commonality ('very_common' | 'common' | 'uncommon' | 'rare' | 'very_rare'),
//   gamesRange: [min, max] (specific realistic NBA timeline override)
// -----------------------------------------------------------------------------
export const INJURY_CATALOG = [
  // ================= ANKLE / FOOT (Most common NBA body area ~30%) =================
  // Knock
  { id: 'ank_mild_roll',        name: 'Tweaked Ankle',                      bodyPart: 'ankle', severity: 'knock', weight: 30, commonality: 'very_common', gamesRange: [0, 0] },
  { id: 'ank_sore_achilles',    name: 'Achilles Soreness',                  bodyPart: 'ankle', severity: 'knock', weight: 14, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'foot_arch_sore',       name: 'Plantar Arch Soreness',              bodyPart: 'ankle', severity: 'knock', weight: 12, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'foot_heel_bruise',     name: 'Heel Bruise (Stone Bruise)',         bodyPart: 'ankle', severity: 'knock', weight: 10, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'toe_jammed',           name: 'Jammed Great Toe',                   bodyPart: 'ankle', severity: 'knock', weight: 10, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'foot_contusion',       name: 'Top-of-Foot Contusion',              bodyPart: 'ankle', severity: 'knock', weight: 10, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'ank_peroneal_tight',   name: 'Peroneal Tendon Tightness',          bodyPart: 'ankle', severity: 'knock', weight: 6,  commonality: 'uncommon',    gamesRange: [0, 0] },
  // Minor (1–5 games)
  { id: 'ank_lat_sprain_g1',    name: 'Grade 1 Lateral Ankle Sprain',       bodyPart: 'ankle', severity: 'minor', weight: 40, commonality: 'very_common', gamesRange: [1, 4] },
  { id: 'ank_inversion_sprain', name: 'Mild Inversion Ankle Sprain',        bodyPart: 'ankle', severity: 'minor', weight: 22, commonality: 'very_common', gamesRange: [1, 5] },
  { id: 'ank_soreness',         name: 'Sore Ankle / Joint Inflammation',    bodyPart: 'ankle', severity: 'minor', weight: 18, commonality: 'common',      gamesRange: [1, 3] },
  { id: 'foot_turf_toe_g1',     name: 'Grade 1 Turf Toe',                   bodyPart: 'ankle', severity: 'minor', weight: 8,  commonality: 'uncommon',    gamesRange: [1, 4] },
  { id: 'foot_plantar_flare',   name: 'Plantar Fasciitis Flare-Up',         bodyPart: 'ankle', severity: 'minor', weight: 10, commonality: 'common',      gamesRange: [1, 5] },
  { id: 'ank_achilles_tend_m',  name: 'Mild Achilles Tendinitis',           bodyPart: 'ankle', severity: 'minor', weight: 9,  commonality: 'common',      gamesRange: [2, 5] },
  { id: 'foot_bone_bruise',     name: 'Midfoot Bone Bruise',                bodyPart: 'ankle', severity: 'minor', weight: 7,  commonality: 'uncommon',    gamesRange: [2, 5] },
  { id: 'toe_sprain',           name: 'Sprained Toe',                       bodyPart: 'ankle', severity: 'minor', weight: 6,  commonality: 'uncommon',    gamesRange: [1, 3] },
  { id: 'ank_peroneal_strain',  name: 'Peroneal Tendon Strain',             bodyPart: 'ankle', severity: 'minor', weight: 5,  commonality: 'uncommon',    gamesRange: [2, 5] },
  // Moderate (2–8 weeks)
  { id: 'ank_lat_sprain_g2',    name: 'Grade 2 Lateral Ankle Sprain',       bodyPart: 'ankle', severity: 'moderate', weight: 32, commonality: 'common',   gamesRange: [7, 18] },
  { id: 'ank_high_sprain',      name: 'High Ankle Sprain (Syndesmosis)',    bodyPart: 'ankle', severity: 'moderate', weight: 18, commonality: 'common',   gamesRange: [14, 28] },
  { id: 'foot_plantar_tear',    name: 'Partial Plantar Fascia Tear',        bodyPart: 'ankle', severity: 'moderate', weight: 10, commonality: 'uncommon', gamesRange: [12, 26] },
  { id: 'foot_stress_react',    name: 'Metatarsal Stress Reaction',         bodyPart: 'ankle', severity: 'moderate', weight: 10, commonality: 'uncommon', gamesRange: [14, 28] },
  { id: 'ank_deltoid_sprain',   name: 'Medial (Deltoid) Ankle Sprain',      bodyPart: 'ankle', severity: 'moderate', weight: 8,  commonality: 'uncommon', gamesRange: [10, 22] },
  { id: 'foot_turf_toe_g2',     name: 'Grade 2 Turf Toe',                   bodyPart: 'ankle', severity: 'moderate', weight: 7,  commonality: 'uncommon', gamesRange: [10, 24] },
  { id: 'ank_achilles_tend_mod',name: 'Moderate Achilles Tendinopathy',     bodyPart: 'ankle', severity: 'moderate', weight: 9,  commonality: 'uncommon', gamesRange: [10, 24] },
  { id: 'toe_fracture',         name: 'Avulsion Toe Fracture',              bodyPart: 'ankle', severity: 'moderate', weight: 6,  commonality: 'rare',     gamesRange: [12, 22] },
  { id: 'foot_sesamoiditis',    name: 'Sesamoiditis / Stress Pain',         bodyPart: 'ankle', severity: 'moderate', weight: 4,  commonality: 'rare',     gamesRange: [10, 24] },
  // Major (3–9 months)
  { id: 'ank_jones_fx',         name: 'Jones Fracture (5th Metatarsal)',    bodyPart: 'ankle', severity: 'major', weight: 24, commonality: 'uncommon', gamesRange: [34, 58] },
  { id: 'ank_fracture_bimal',   name: 'Displaced Ankle Fracture',           bodyPart: 'ankle', severity: 'major', weight: 14, commonality: 'rare',     gamesRange: [42, 72] },
  { id: 'ank_ligament_recon',   name: 'Grade 3 Ankle Ligament Rupture',     bodyPart: 'ankle', severity: 'major', weight: 18, commonality: 'uncommon', gamesRange: [36, 56] },
  { id: 'foot_navicular_fx',    name: 'Navicular Stress Fracture',          bodyPart: 'ankle', severity: 'major', weight: 10, commonality: 'rare',     gamesRange: [48, 82] },
  { id: 'ank_achilles_partial', name: 'Partial Achilles Tendon Tear',       bodyPart: 'ankle', severity: 'major', weight: 14, commonality: 'rare',     gamesRange: [40, 68] },
  { id: 'foot_calcaneal_fx',    name: 'Heel (Calcaneal) Stress Fracture',   bodyPart: 'ankle', severity: 'major', weight: 5,  commonality: 'very_rare', gamesRange: [38, 60] },
  // Career-Altering
  { id: 'ank_achilles_rupture', name: 'Complete Achilles Tendon Rupture',   bodyPart: 'ankle', severity: 'career_altering', weight: 52, commonality: 'rare',      gamesRange: [72, 110] },
  { id: 'foot_lisfranc_disloc', name: 'Lisfranc Fracture-Dislocation',      bodyPart: 'ankle', severity: 'career_altering', weight: 28, commonality: 'very_rare', gamesRange: [70, 105] },
  { id: 'ank_talus_ocd',        name: 'Talar Osteochondritis Dissecans',    bodyPart: 'ankle', severity: 'career_altering', weight: 20, commonality: 'very_rare', gamesRange: [65, 96] },

  // ================= KNEE / LEG (~24% of NBA injuries) =================
  // Knock
  { id: 'knee_contusion',       name: 'Knee Contusion (Banged Knees)',      bodyPart: 'knee', severity: 'knock', weight: 28, commonality: 'very_common', gamesRange: [0, 0] },
  { id: 'knee_soreness',        name: 'General Knee Soreness',              bodyPart: 'knee', severity: 'knock', weight: 22, commonality: 'very_common', gamesRange: [0, 0] },
  { id: 'leg_quad_charley',     name: 'Quad Contusion (Charley Horse)',     bodyPart: 'knee', severity: 'knock', weight: 18, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'leg_calf_cramp',       name: 'Calf Tightness / Cramp',             bodyPart: 'knee', severity: 'knock', weight: 18, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'leg_shin_sore',        name: 'Shin Splints Soreness',              bodyPart: 'knee', severity: 'knock', weight: 10, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'knee_bursa_bump',      name: 'Prepatellar Bursa Bump',             bodyPart: 'knee', severity: 'knock', weight: 6,  commonality: 'uncommon',    gamesRange: [0, 0] },
  // Minor (1–5 games)
  { id: 'knee_pfps',            name: 'Patellofemoral Inflammation',        bodyPart: 'knee', severity: 'minor', weight: 30, commonality: 'very_common', gamesRange: [1, 5] },
  { id: 'knee_jumpers',         name: "Jumper's Knee (Patellar Tendinitis)",bodyPart: 'knee', severity: 'minor', weight: 22, commonality: 'very_common', gamesRange: [1, 5] },
  { id: 'knee_hyperext_m',      name: 'Mild Knee Hyperextension',           bodyPart: 'knee', severity: 'minor', weight: 14, commonality: 'common',      gamesRange: [1, 4] },
  { id: 'knee_effusion',        name: 'Knee Swelling / Effusion',           bodyPart: 'knee', severity: 'minor', weight: 12, commonality: 'common',      gamesRange: [1, 4] },
  { id: 'leg_ham_g1',           name: 'Grade 1 Hamstring Strain',           bodyPart: 'knee', severity: 'minor', weight: 24, commonality: 'very_common', gamesRange: [2, 5] },
  { id: 'leg_calf_g1',          name: 'Grade 1 Calf (Gastroc) Strain',      bodyPart: 'knee', severity: 'minor', weight: 18, commonality: 'common',      gamesRange: [2, 5] },
  { id: 'leg_quad_g1',          name: 'Grade 1 Quadriceps Strain',          bodyPart: 'knee', severity: 'minor', weight: 12, commonality: 'common',      gamesRange: [1, 4] },
  { id: 'knee_it_band',         name: 'IT Band Syndrome',                   bodyPart: 'knee', severity: 'minor', weight: 8,  commonality: 'uncommon',    gamesRange: [1, 5] },
  { id: 'knee_bone_bruise_m',   name: 'Minor Knee Bone Bruise',             bodyPart: 'knee', severity: 'minor', weight: 9,  commonality: 'uncommon',    gamesRange: [2, 5] },
  // Moderate (2–8 weeks)
  { id: 'knee_mcl_g1_2',        name: 'Grade 1–2 MCL Sprain',               bodyPart: 'knee', severity: 'moderate', weight: 26, commonality: 'common',   gamesRange: [10, 24] },
  { id: 'leg_ham_g2',           name: 'Grade 2 Hamstring Strain',           bodyPart: 'knee', severity: 'moderate', weight: 24, commonality: 'common',   gamesRange: [10, 24] },
  { id: 'leg_calf_g2',          name: 'Grade 2 Calf (Soleus) Strain',       bodyPart: 'knee', severity: 'moderate', weight: 16, commonality: 'common',   gamesRange: [10, 26] },
  { id: 'knee_meniscus_trim',   name: 'Meniscus Tear (Arthroscopic Trim)',  bodyPart: 'knee', severity: 'moderate', weight: 16, commonality: 'common',   gamesRange: [14, 28] },
  { id: 'knee_bone_bruise_mod', name: 'Tibial Plateau Bone Bruise',         bodyPart: 'knee', severity: 'moderate', weight: 10, commonality: 'uncommon', gamesRange: [12, 26] },
  { id: 'knee_pcl_g1_2',        name: 'Grade 1–2 PCL Sprain',               bodyPart: 'knee', severity: 'moderate', weight: 6,  commonality: 'rare',     gamesRange: [12, 26] },
  { id: 'knee_lcl_sprain',      name: 'LCL Sprain',                         bodyPart: 'knee', severity: 'moderate', weight: 6,  commonality: 'rare',     gamesRange: [12, 26] },
  { id: 'leg_quad_g2',          name: 'Grade 2 Quadriceps Strain',          bodyPart: 'knee', severity: 'moderate', weight: 9,  commonality: 'uncommon', gamesRange: [10, 22] },
  { id: 'leg_tibia_stress',     name: 'Tibial Stress Reaction',             bodyPart: 'knee', severity: 'moderate', weight: 7,  commonality: 'uncommon', gamesRange: [14, 28] },
  // Major (3–9 months)
  { id: 'knee_meniscus_repair', name: 'Meniscus Tear (Surgical Repair)',    bodyPart: 'knee', severity: 'major', weight: 30, commonality: 'uncommon', gamesRange: [38, 66] },
  { id: 'knee_mcl_g3',          name: 'Grade 3 MCL Tear',                   bodyPart: 'knee', severity: 'major', weight: 14, commonality: 'rare',     gamesRange: [32, 50] },
  { id: 'knee_patellar_tendon', name: 'Patellar Tendon Rupture',            bodyPart: 'knee', severity: 'major', weight: 10, commonality: 'rare',     gamesRange: [56, 82] },
  { id: 'knee_quad_tendon',     name: 'Quadriceps Tendon Tear',             bodyPart: 'knee', severity: 'major', weight: 8,  commonality: 'very_rare', gamesRange: [50, 78] },
  { id: 'leg_ham_g3',           name: 'Grade 3 Hamstring Tear',             bodyPart: 'knee', severity: 'major', weight: 14, commonality: 'rare',     gamesRange: [32, 54] },
  { id: 'leg_tibia_fx',         name: 'Tibia / Fibula Fracture',            bodyPart: 'knee', severity: 'major', weight: 9,  commonality: 'very_rare', gamesRange: [48, 78] },
  { id: 'knee_patella_disloc',  name: 'Patellar Dislocation',               bodyPart: 'knee', severity: 'major', weight: 10, commonality: 'rare',     gamesRange: [30, 52] },
  { id: 'knee_pcl_g3',          name: 'Grade 3 PCL Tear',                   bodyPart: 'knee', severity: 'major', weight: 6,  commonality: 'very_rare', gamesRange: [44, 70] },
  // Career-Altering
  { id: 'knee_acl_rupture',     name: 'Complete ACL Tear',                  bodyPart: 'knee', severity: 'career_altering', weight: 58, commonality: 'rare',      gamesRange: [74, 112] },
  { id: 'knee_microfracture',   name: 'Articular Cartilage Defect / Surgery', bodyPart: 'knee', severity: 'career_altering', weight: 22, commonality: 'very_rare', gamesRange: [78, 120] },
  { id: 'knee_multi_ligament',  name: 'Multi-Ligament Knee Dislocation',    bodyPart: 'knee', severity: 'career_altering', weight: 10, commonality: 'very_rare', gamesRange: [90, 120] },
  { id: 'knee_ocd',             name: 'Osteochondritis Dissecans (Knee)',   bodyPart: 'knee', severity: 'career_altering', weight: 10, commonality: 'very_rare', gamesRange: [68, 100] },

  // ================= HAND / WRIST (~13% of NBA injuries) =================
  // Knock
  { id: 'hand_jammed_finger',   name: 'Jammed Finger',                      bodyPart: 'hand_wrist', severity: 'knock', weight: 36, commonality: 'very_common', gamesRange: [0, 0] },
  { id: 'hand_contusion',       name: 'Hand Contusion',                     bodyPart: 'hand_wrist', severity: 'knock', weight: 18, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'wrist_soreness',       name: 'Wrist Soreness',                     bodyPart: 'hand_wrist', severity: 'knock', weight: 18, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'hand_thumb_tweak',     name: 'Tweaked Thumb',                      bodyPart: 'hand_wrist', severity: 'knock', weight: 16, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'hand_lac',             name: 'Finger Laceration / Split Callus',   bodyPart: 'hand_wrist', severity: 'knock', weight: 12, commonality: 'common',      gamesRange: [0, 0] },
  // Minor (1–5 games)
  { id: 'wrist_sprain_g1',      name: 'Grade 1 Wrist Sprain',               bodyPart: 'hand_wrist', severity: 'minor', weight: 32, commonality: 'common',   gamesRange: [1, 4] },
  { id: 'hand_finger_sprain',   name: 'Sprained Finger (DIP/PIP Joint)',    bodyPart: 'hand_wrist', severity: 'minor', weight: 26, commonality: 'common',   gamesRange: [1, 4] },
  { id: 'hand_thumb_sprain_m',  name: 'Mild Thumb Sprain',                  bodyPart: 'hand_wrist', severity: 'minor', weight: 20, commonality: 'common',   gamesRange: [1, 5] },
  { id: 'hand_disloc_finger',   name: 'Dislocated Finger (Reduced)',        bodyPart: 'hand_wrist', severity: 'minor', weight: 12, commonality: 'uncommon', gamesRange: [1, 4] },
  { id: 'hand_mallet_m',        name: 'Mild Mallet Finger',                 bodyPart: 'hand_wrist', severity: 'minor', weight: 8,  commonality: 'uncommon', gamesRange: [1, 5] },
  { id: 'wrist_tendinitis',     name: 'Wrist Tendinitis',                   bodyPart: 'hand_wrist', severity: 'minor', weight: 10, commonality: 'common',   gamesRange: [1, 4] },
  // Moderate (2–8 weeks)
  { id: 'hand_boxers_fx',       name: "Boxer's Fracture (5th Metacarpal)",  bodyPart: 'hand_wrist', severity: 'moderate', weight: 24, commonality: 'uncommon', gamesRange: [14, 28] },
  { id: 'hand_finger_fx',       name: 'Non-Displaced Finger Fracture',      bodyPart: 'hand_wrist', severity: 'moderate', weight: 22, commonality: 'common',   gamesRange: [10, 22] },
  { id: 'hand_thumb_ucl',       name: 'Thumb UCL Tear (Skier’s Thumb)',     bodyPart: 'hand_wrist', severity: 'moderate', weight: 18, commonality: 'uncommon', gamesRange: [14, 28] },
  { id: 'wrist_sprain_g2',      name: 'Grade 2 Wrist Sprain',               bodyPart: 'hand_wrist', severity: 'moderate', weight: 16, commonality: 'uncommon', gamesRange: [10, 22] },
  { id: 'hand_volar_plate',     name: 'Volar Plate Avulsion Injury',        bodyPart: 'hand_wrist', severity: 'moderate', weight: 8,  commonality: 'rare',     gamesRange: [10, 20] },
  { id: 'wrist_tfcc_mild',      name: 'TFCC Wrist Irritation',              bodyPart: 'hand_wrist', severity: 'moderate', weight: 10, commonality: 'rare',     gamesRange: [12, 26] },
  // Major (3–9 months)
  { id: 'wrist_scaphoid_fx',    name: 'Scaphoid Wrist Fracture',            bodyPart: 'hand_wrist', severity: 'major', weight: 32, commonality: 'rare',      gamesRange: [34, 58] },
  { id: 'wrist_scapholunate',   name: 'Scapholunate Ligament Tear',         bodyPart: 'hand_wrist', severity: 'major', weight: 22, commonality: 'very_rare', gamesRange: [40, 68] },
  { id: 'hand_metacarpal_surg', name: 'Displaced Metacarpal Fracture',      bodyPart: 'hand_wrist', severity: 'major', weight: 28, commonality: 'rare',      gamesRange: [28, 46] },
  { id: 'wrist_distal_radius',  name: 'Distal Radius (Wrist) Fracture',     bodyPart: 'hand_wrist', severity: 'major', weight: 18, commonality: 'rare',      gamesRange: [32, 54] },
  // Career-Altering (extremely rare for hand/wrist)
  { id: 'wrist_tfcc_severe',    name: 'Complex Wrist Ligament Collapse',    bodyPart: 'hand_wrist', severity: 'career_altering', weight: 100, commonality: 'very_rare', gamesRange: [60, 88] },

  // ================= SHOULDER / ARM (~8% of NBA injuries) =================
  // Knock
  { id: 'shld_stinger',         name: 'Shoulder Stinger / Burner',          bodyPart: 'shoulder', severity: 'knock', weight: 30, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'shld_contusion',       name: 'Shoulder Contusion',                 bodyPart: 'shoulder', severity: 'knock', weight: 26, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'shld_soreness',        name: 'Rotator Cuff Soreness',              bodyPart: 'shoulder', severity: 'knock', weight: 24, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'arm_elbow_bump',       name: 'Elbow Contusion / Funny Bone',       bodyPart: 'shoulder', severity: 'knock', weight: 20, commonality: 'common',   gamesRange: [0, 0] },
  // Minor (1–5 games)
  { id: 'shld_ac_g1',           name: 'Grade 1 AC Joint Sprain',            bodyPart: 'shoulder', severity: 'minor', weight: 32, commonality: 'common',   gamesRange: [1, 5] },
  { id: 'shld_strain_deltoid',  name: 'Deltoid / Shoulder Strain',          bodyPart: 'shoulder', severity: 'minor', weight: 26, commonality: 'common',   gamesRange: [1, 4] },
  { id: 'shld_impingement',     name: 'Shoulder Impingement',               bodyPart: 'shoulder', severity: 'minor', weight: 18, commonality: 'uncommon', gamesRange: [2, 5] },
  { id: 'arm_biceps_tend',      name: 'Biceps Tendinitis',                  bodyPart: 'shoulder', severity: 'minor', weight: 12, commonality: 'uncommon', gamesRange: [1, 4] },
  { id: 'arm_elbow_sprain_m',   name: 'Mild Elbow Hyperextension',          bodyPart: 'shoulder', severity: 'minor', weight: 12, commonality: 'uncommon', gamesRange: [1, 5] },
  // Moderate (2–8 weeks)
  { id: 'shld_ac_g2',           name: 'Grade 2 AC Joint Separation',        bodyPart: 'shoulder', severity: 'moderate', weight: 28, commonality: 'uncommon', gamesRange: [10, 22] },
  { id: 'shld_sublux',          name: 'Shoulder Subluxation',               bodyPart: 'shoulder', severity: 'moderate', weight: 26, commonality: 'uncommon', gamesRange: [12, 26] },
  { id: 'shld_rotator_strain',  name: 'Partial Rotator Cuff Tear',          bodyPart: 'shoulder', severity: 'moderate', weight: 20, commonality: 'uncommon', gamesRange: [14, 28] },
  { id: 'arm_biceps_strain',    name: 'Grade 2 Biceps Strain',              bodyPart: 'shoulder', severity: 'moderate', weight: 10, commonality: 'rare',     gamesRange: [10, 20] },
  { id: 'arm_elbow_ucl_m',      name: 'Elbow UCL Sprain',                   bodyPart: 'shoulder', severity: 'moderate', weight: 8,  commonality: 'rare',     gamesRange: [14, 28] },
  { id: 'arm_pec_strain',       name: 'Pectoral Strain',                    bodyPart: 'shoulder', severity: 'moderate', weight: 8,  commonality: 'rare',     gamesRange: [10, 22] },
  // Major (3–9 months)
  { id: 'shld_labrum_tear',     name: 'Torn Shoulder Labrum (SLAP)',        bodyPart: 'shoulder', severity: 'major', weight: 38, commonality: 'uncommon', gamesRange: [44, 74] },
  { id: 'shld_dislocation',     name: 'Anterior Shoulder Dislocation',      bodyPart: 'shoulder', severity: 'major', weight: 24, commonality: 'rare',     gamesRange: [32, 56] },
  { id: 'shld_clavicle_fx',     name: 'Fractured Clavicle (Collarbone)',    bodyPart: 'shoulder', severity: 'major', weight: 18, commonality: 'rare',     gamesRange: [30, 48] },
  { id: 'arm_triceps_rupture',  name: 'Torn Triceps Tendon',                bodyPart: 'shoulder', severity: 'major', weight: 10, commonality: 'very_rare', gamesRange: [44, 68] },
  { id: 'shld_rotator_full',    name: 'Full-Thickness Rotator Cuff Tear',   bodyPart: 'shoulder', severity: 'major', weight: 10, commonality: 'very_rare', gamesRange: [52, 82] },
  // Career-Altering
  { id: 'shld_tos',             name: 'Venous Thoracic Outlet Syndrome',    bodyPart: 'shoulder', severity: 'career_altering', weight: 100, commonality: 'very_rare', gamesRange: [60, 96] },

  // ================= ABDOMEN / CORE / HIP / BACK (~21% of NBA injuries) =================
  // Knock
  { id: 'back_stiffness',       name: 'Lower Back Tightness',               bodyPart: 'abdomen', severity: 'knock', weight: 32, commonality: 'very_common', gamesRange: [0, 0] },
  { id: 'hip_pointer_m',        name: 'Mild Hip Pointer',                   bodyPart: 'abdomen', severity: 'knock', weight: 22, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'core_oblique_tight',   name: 'Oblique Tightness',                  bodyPart: 'abdomen', severity: 'knock', weight: 16, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'rib_bruise',           name: 'Bruised Ribs',                       bodyPart: 'abdomen', severity: 'knock', weight: 16, commonality: 'common',      gamesRange: [0, 0] },
  { id: 'groin_soreness',       name: 'Groin Tightness',                    bodyPart: 'abdomen', severity: 'knock', weight: 14, commonality: 'common',      gamesRange: [0, 0] },
  // Minor (1–5 games)
  { id: 'back_lumbar_strain',   name: 'Lumbar (Lower Back) Strain',         bodyPart: 'abdomen', severity: 'minor', weight: 34, commonality: 'very_common', gamesRange: [1, 5] },
  { id: 'back_spasms',          name: 'Back Spasms',                        bodyPart: 'abdomen', severity: 'minor', weight: 24, commonality: 'very_common', gamesRange: [1, 4] },
  { id: 'groin_g1',             name: 'Grade 1 Groin (Adductor) Strain',    bodyPart: 'abdomen', severity: 'minor', weight: 18, commonality: 'common',      gamesRange: [2, 5] },
  { id: 'hip_flexor_g1',        name: 'Grade 1 Hip Flexor Strain',          bodyPart: 'abdomen', severity: 'minor', weight: 14, commonality: 'common',      gamesRange: [1, 5] },
  { id: 'core_ab_g1',           name: 'Grade 1 Abdominal / Oblique Strain', bodyPart: 'abdomen', severity: 'minor', weight: 12, commonality: 'common',      gamesRange: [2, 5] },
  { id: 'rib_intercostal',      name: 'Intercostal Muscle Strain',          bodyPart: 'abdomen', severity: 'minor', weight: 8,  commonality: 'uncommon',    gamesRange: [1, 5] },
  // Moderate (2–8 weeks)
  { id: 'groin_g2',             name: 'Grade 2 Groin (Adductor) Strain',    bodyPart: 'abdomen', severity: 'moderate', weight: 26, commonality: 'common',   gamesRange: [10, 24] },
  { id: 'core_oblique_g2',      name: 'Grade 2 Oblique Strain',             bodyPart: 'abdomen', severity: 'moderate', weight: 20, commonality: 'uncommon', gamesRange: [12, 26] },
  { id: 'rib_fracture',         name: 'Non-Displaced Rib Fracture',         bodyPart: 'abdomen', severity: 'moderate', weight: 16, commonality: 'uncommon', gamesRange: [14, 28] },
  { id: 'hip_flexor_g2',        name: 'Grade 2 Hip Flexor Tear',            bodyPart: 'abdomen', severity: 'moderate', weight: 14, commonality: 'uncommon', gamesRange: [10, 22] },
  { id: 'back_disc_bulge',      name: 'Lumbar Disc Irritation',             bodyPart: 'abdomen', severity: 'moderate', weight: 14, commonality: 'uncommon', gamesRange: [12, 28] },
  { id: 'core_rectus_g2',       name: 'Abdominal Wall Strain',              bodyPart: 'abdomen', severity: 'moderate', weight: 10, commonality: 'uncommon', gamesRange: [10, 24] },
  // Major (3–9 months)
  { id: 'core_sports_hernia',   name: 'Sports Hernia (Core Muscle Injury)', bodyPart: 'abdomen', severity: 'major', weight: 32, commonality: 'uncommon', gamesRange: [30, 52] },
  { id: 'back_herniated_disc',  name: 'Herniated Lumbar Disc (Surgery)',    bodyPart: 'abdomen', severity: 'major', weight: 24, commonality: 'rare',     gamesRange: [44, 76] },
  { id: 'hip_labrum_tear',      name: 'Hip Labral Tear',                    bodyPart: 'abdomen', severity: 'major', weight: 22, commonality: 'rare',     gamesRange: [42, 72] },
  { id: 'back_stress_fx',       name: 'Pars Stress Fracture (Spine)',       bodyPart: 'abdomen', severity: 'major', weight: 12, commonality: 'very_rare', gamesRange: [46, 74] },
  { id: 'pelvis_avulsion',      name: 'Pelvic / Adductor Avulsion Tear',    bodyPart: 'abdomen', severity: 'major', weight: 10, commonality: 'very_rare', gamesRange: [38, 62] },
  // Career-Altering
  { id: 'sys_dvt_clot',         name: 'Deep Vein Thrombosis (Blood Clot)',  bodyPart: 'abdomen', severity: 'career_altering', weight: 65, commonality: 'very_rare', gamesRange: [60, 110] },
  { id: 'back_chronic_disc',    name: 'Degenerative Spinal Disc Surgery',   bodyPart: 'abdomen', severity: 'career_altering', weight: 35, commonality: 'very_rare', gamesRange: [75, 120] },

  // ================= HEAD / FACE / CONCUSSION PROTOCOL (~4% of NBA injuries) =================
  // NOTE: Per spec, HEAD injuries MUST sit until cleared (even light concussions).
  // Knock (minor face/lip/nose — cleared next possession / minimal)
  { id: 'head_lip_cut',         name: 'Split Lip / Facial Laceration',      bodyPart: 'head', severity: 'knock', weight: 34, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'head_nose_bump',       name: 'Nasal Contusion',                    bodyPart: 'head', severity: 'knock', weight: 30, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'head_eye_poke',        name: 'Minor Eye Poke (Corneal Scratch)',   bodyPart: 'head', severity: 'knock', weight: 22, commonality: 'common',   gamesRange: [0, 0] },
  { id: 'head_jaw_bump',        name: 'Jaw Contusion',                      bodyPart: 'head', severity: 'knock', weight: 14, commonality: 'uncommon', gamesRange: [0, 0] },
  // Minor (1–5 games — Concussion Protocol, Nasal fracture w/ mask)
  { id: 'head_concussion_g1',   name: 'Concussion (NBA Protocol)',          bodyPart: 'head', severity: 'minor', weight: 52, commonality: 'common',   gamesRange: [2, 5] },
  { id: 'head_nasal_fx',        name: 'Nasal Fracture (Fitted Mask)',       bodyPart: 'head', severity: 'minor', weight: 24, commonality: 'uncommon', gamesRange: [1, 4] },
  { id: 'head_corneal_abras',   name: 'Corneal Abrasion',                   bodyPart: 'head', severity: 'minor', weight: 14, commonality: 'uncommon', gamesRange: [1, 3] },
  { id: 'head_tooth_fx',        name: 'Fractured Tooth / Dental Trauma',    bodyPart: 'head', severity: 'minor', weight: 10, commonality: 'rare',     gamesRange: [1, 2] },
  // Moderate (2–8 weeks)
  { id: 'head_concussion_mod',  name: 'Concussion (Lingering Symptoms)',    bodyPart: 'head', severity: 'moderate', weight: 46, commonality: 'uncommon', gamesRange: [8, 20] },
  { id: 'head_orbital_fx',      name: 'Orbital Bone Fracture',              bodyPart: 'head', severity: 'moderate', weight: 28, commonality: 'rare',     gamesRange: [10, 22] },
  { id: 'head_jaw_fx',          name: 'Hairline Jaw Fracture',              bodyPart: 'head', severity: 'moderate', weight: 14, commonality: 'rare',     gamesRange: [12, 24] },
  { id: 'head_neck_sprain',     name: 'Cervical (Neck) Sprain',             bodyPart: 'head', severity: 'moderate', weight: 12, commonality: 'uncommon', gamesRange: [8, 18] },
  // Major (3–9 months)
  { id: 'head_post_concuss',    name: 'Post-Concussion Syndrome',           bodyPart: 'head', severity: 'major', weight: 48, commonality: 'rare',      gamesRange: [24, 52] },
  { id: 'head_retinal_detach',  name: 'Detached Retina (Eye Surgery)',      bodyPart: 'head', severity: 'major', weight: 30, commonality: 'very_rare', gamesRange: [30, 56] },
  { id: 'head_zygomatic_fx',    name: 'Depressed Cheekbone Fracture',       bodyPart: 'head', severity: 'major', weight: 22, commonality: 'very_rare', gamesRange: [20, 38] },
  // Career-Altering
  { id: 'head_severe_tbi',      name: 'Recurrent Concussion Evaluation',    bodyPart: 'head', severity: 'career_altering', weight: 100, commonality: 'very_rare', gamesRange: [55, 110] },
];

// Quick summary helper for verifying catalog distribution
export function getInjuryCatalogSummary() {
  const byPart = {};
  const bySeverity = {};
  for (const item of INJURY_CATALOG) {
    byPart[item.bodyPart] = (byPart[item.bodyPart] || 0) + 1;
    bySeverity[item.severity] = (bySeverity[item.severity] || 0) + 1;
  }
  return { total: INJURY_CATALOG.length, byPart, bySeverity };
}
