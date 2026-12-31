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
