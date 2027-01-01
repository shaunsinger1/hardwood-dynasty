// =============================================================================
// HARDWOOD DYNASTY — MASTER BALL PHYSICS & DEFLECTION CONFIG (SINGLE FILE)
// =============================================================================
// Every bounce, friction, spin, deflection, rim/backboard, and AI reaction
// parameter lives here and can be tuned live in the Deflection Practice Lab.
// =============================================================================

const STORAGE_KEY = 'hd_ball_physics_cfg_v1';

export const DEFAULT_BALL_PHYSICS_CONFIG = {
  // --- World & Ball Dimensions ---
  gravity: 32.17,           // ft/s^2 (real Earth gravity)
  ballRadius: 0.395,        // ft (~9.5 inch NBA basketball diameter)
  airDrag: 0.18,            // linear aerodynamic drag coefficient
  magnusCoeff: 0.011,       // subtle aerodynamic curve from spin (w x v)

  // --- Hardwood Floor Bounce, Friction & Spin ---
  floorRestitution: 0.73,   // vertical bounce elasticity (~53% height retention per NBA spec)
  floorFriction: 0.42,      // tangential hardwood grip during bounce
  floorSpinGrip: 0.38,      // how strongly backspin/topspin/sidespin alters bounce angle & speed
  rollingFriction: 1.55,    // deceleration while rolling along the hardwood (ft/s^2 drag factor)
  spinDecayBounce: 0.76,    // spin retained across a floor impact
  spinDecayRoll: 1.85,      // spin damping rate while rolling
  spinDecayAir: 0.28,       // gentle air spin damping
  bounceStopVz: 1.45,       // below this vertical speed (ft/s), ball transitions cleanly to rolling

  // --- Rim & Backboard ---
  rimRestitution: 0.56,     // metal rim elasticity
  rimFriction: 0.46,        // rim tangential grip
  rimSpinGrip: 0.46,        // shooter's backspin / sidespin bite off the iron
  backboardRestitution: 0.68, // tempered glass bounce elasticity
  backboardFriction: 0.32,  // glass tangential friction
  backboardSpinGrip: 0.42,  // English / spin kick off the glass
  hoopRadius: 0.75,         // 18-inch diameter NBA rim (0.75 ft radius)
  rimTubeRadius: 0.08,      // steel rim tube thickness
  rimHeight: 10.0,          // NBA 10-foot rim height
  backboardDepth: 1.25,     // ft behind hoop center (x = 4.0 left, x = 90.0 right)
  backboardHalfWidth: 3.0,  // 6-foot wide NBA glass
  backboardBottomZ: 9.5,
  backboardTopZ: 13.0,

  // --- Deflection & Contact Strength Profiles ---
  // Light fingertip: only nudges off path, trims a bit of speed, adds crisp fingertip spin
  softImpulseBlend: 0.22,
  softHandTransfer: 0.30,
  softEnergyKeep: 0.87,
  softSpinFactor: 1.15,

  // Medium deflection (lane tip / palm redirect): blends ball path & hand sweep cleanly
  mediumImpulseBlend: 0.54,
  mediumHandTransfer: 0.66,
  mediumEnergyKeep: 0.79,
  mediumSpinFactor: 1.00,

  // Hard swipe / block rejection: sends ball mostly in the direction & speed of the hand swing
  hardImpulseBlend: 0.86,
  hardHandTransfer: 1.04,
  hardEnergyKeep: 0.82,
  hardSpinFactor: 1.22,

  // Still leg / torso rebound: damped believable reflection off surface normal, loses speed
  stillBodyRestitution: 0.46,
  stillBodyTangentKeep: 0.54,
  stillBodySpinFactor: 0.68,

  // Small realistic variance (kept tight so bounces never look impossible)
  microRandomRad: 0.04,     // max ~2.3 degrees organic contact variance
  microSpeedJitter: 0.04,   // max +/- 4% organic speed variance

  // --- Player Loose-Ball Reaction Delays (seconds) ---
  reactionMinSec: 0.09,     // elite awareness/IQ/hustle reacting straight-on
  reactionMaxSec: 0.38,     // low awareness reacting to sudden tip
  facingAwayPenaltySec: 0.11, // extra delay when the deflection happens behind the player
  reactionPredictSec: 0.20, // brief lookahead along visible trajectory once reacted
};

// Slider metadata for the Deflection Practice Lab tuning panel
export const PHYSICS_TUNING_GROUPS = [
  {
    id: 'bounce',
    title: 'Bounce & Rim / Glass',
    items: [
      { key: 'floorRestitution', label: 'Floor Bounce', min: 0.45, max: 0.88, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'rimRestitution', label: 'Rim Bounce', min: 0.30, max: 0.80, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'backboardRestitution', label: 'Backboard Bounce', min: 0.40, max: 0.88, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'stillBodyRestitution', label: 'Body / Leg Rebound', min: 0.20, max: 0.72, step: 0.01, fmt: v => `${Math.round(v * 100)}%` },
    ],
  },
  {
    id: 'friction',
    title: 'Friction & Drag',
    items: [
      { key: 'floorFriction', label: 'Floor Bounce Friction', min: 0.10, max: 0.85, step: 0.01, fmt: v => v.toFixed(2) },
      { key: 'rollingFriction', label: 'Rolling Resistance', min: 0.40, max: 3.50, step: 0.05, fmt: v => v.toFixed(2) },
      { key: 'airDrag', label: 'Air Drag', min: 0.02, max: 0.50, step: 0.01, fmt: v => v.toFixed(2) },
      { key: 'microRandomRad', label: 'Organic Variance', min: 0.00, max: 0.09, step: 0.005, fmt: v => `${(v * 180 / Math.PI).toFixed(1)}°` },
    ],
  },
  {
    id: 'spin',
    title: 'Spin & Curve',
    items: [
      { key: 'floorSpinGrip', label: 'Floor Spin Kick', min: 0.00, max: 0.85, step: 0.01, fmt: v => v.toFixed(2) },
      { key: 'rimSpinGrip', label: 'Rim Spin Bite', min: 0.00, max: 0.85, step: 0.01, fmt: v => v.toFixed(2) },
      { key: 'backboardSpinGrip', label: 'Backboard English', min: 0.00, max: 0.85, step: 0.01, fmt: v => v.toFixed(2) },
      { key: 'magnusCoeff', label: 'Air Spin Curve', min: 0.00, max: 0.035, step: 0.001, fmt: v => v.toFixed(3) },
    ],
  },
  {
    id: 'contacts',
    title: 'Deflection & Reactions',
    items: [
      { key: 'softHandTransfer', label: 'Soft Fingertip Transfer', min: 0.10, max: 0.55, step: 0.02, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'mediumHandTransfer', label: 'Medium Tip Transfer', min: 0.35, max: 0.90, step: 0.02, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'hardHandTransfer', label: 'Hard Swipe Transfer', min: 0.70, max: 1.35, step: 0.02, fmt: v => `${Math.round(v * 100)}%` },
      { key: 'reactionMaxSec', label: 'Max AI Reaction Delay', min: 0.15, max: 0.60, step: 0.01, fmt: v => `${Math.round(v * 1000)}ms` },
    ],
  },
];

let cachedConfig = null;

export function loadBallPhysicsConfig() {
  if (cachedConfig) return { ...cachedConfig };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      cachedConfig = { ...DEFAULT_BALL_PHYSICS_CONFIG, ...parsed };
      return { ...cachedConfig };
    }
  } catch {
    // ignore storage errors
  }
  cachedConfig = { ...DEFAULT_BALL_PHYSICS_CONFIG };
  return { ...cachedConfig };
}

export function saveBallPhysicsConfig(patch) {
  const next = { ...loadBallPhysicsConfig(), ...patch };
  cachedConfig = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return { ...next };
}

export function resetBallPhysicsConfig() {
  cachedConfig = { ...DEFAULT_BALL_PHYSICS_CONFIG };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return { ...cachedConfig };
}
