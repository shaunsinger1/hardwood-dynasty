// Standard Gamepad button mapping, presets (NBA 2K & Classic), and localStorage persistence.

const STORAGE_KEY = 'hd_gamepad_map_v1';

export const BUTTON_LABELS = {
  0: 'A / ✕',
  1: 'B / ○',
  2: 'X / □',
  3: 'Y / △',
  4: 'LB / L1',
  5: 'RB / R1',
  6: 'LT / L2',
  7: 'RT / R2',
  8: 'Select / Share',
  9: 'Start / Options',
  10: 'L3 (Left Stick)',
  11: 'R3 (Right Stick)',
  12: 'D-Pad Up',
  13: 'D-Pad Down',
  14: 'D-Pad Left',
  15: 'D-Pad Right',
  16: 'Home / Guide',
};

export function getButtonLabel(idx) {
  if (idx === null || idx === undefined) return 'Unbound';
  return BUTTON_LABELS[idx] || `Button ${idx}`;
}

export const GAMEPAD_ACTIONS = [
  { id: 'shoot', label: 'Shoot (Hold & Release)', group: 'Offense', desc: 'Hold to fill shot meter; hold Turbo + Drive for Layup/Dunk' },
  { id: 'layupDunk', label: 'Dedicated Layup / Dunk', group: 'Offense', desc: 'Optional direct rim attack (or use Turbo + Shoot while driving)' },
  { id: 'postUp', label: 'Post-Up (Hold)', group: 'Offense', desc: 'Back down defender, post moves & turnaround shots' },
  { id: 'pass', label: 'Smart Pass', group: 'Offense', desc: 'Directional pass to open teammate (or kick out of post)' },
  { id: 'iconPass', label: 'Icon Pass (Toggle 2K Icons)', group: 'Offense', desc: 'Pull up A/B/X/Y icons above teammates, then tap button to pass' },
  { id: 'crossover', label: 'Dribble / Post Move', group: 'Offense', desc: 'Crossover/spin, or Drop-Step/Shimmy in the post' },
  { id: 'shoulder', label: 'Lower Shoulder / Bully', group: 'Offense', desc: 'Use Strength+Handle on the run, or Strength+Post stationary/post-up' },
  { id: 'screen', label: 'Call Screen / Pick & Roll', group: 'Offense', desc: 'Summon big man to set a screen' },
  { id: 'cyclePlay', label: 'Cycle Offensive Play', group: 'Offense', desc: 'Switch between 5-Out, PnR, Horns, etc.' },
  { id: 'defStance', label: 'Defensive Stance (Hold)', group: 'Defense', desc: 'Crouch & slide laterally (uses Stamina, Lateral & Hip Fluidity)' },
  { id: 'steal', label: 'Steal / Poke Ball', group: 'Defense', desc: 'Reach in for a steal on the ball handler' },
  { id: 'block', label: 'Block / Rebound Jump', group: 'Defense', desc: 'Jump to contest shots or grab boards' },
  { id: 'switchDef', label: 'Switch Defender', group: 'Defense', desc: 'Swap to defender closest to the ball' },
  { id: 'sprint', label: 'Sprint / Turbo', group: 'General', desc: 'Hold to sprint (triggers dunks/layups when driving)' },
  { id: 'pause', label: 'Pause / Tactics', group: 'General', desc: 'Open pause, subs & timeout menu' },
];

export const PRESET_2K = {
  presetName: 'NBA 2K Style',
  rightStickMode: 'prostick', // 'prostick' | 'iconpass'
  bindings: {
    shoot: 2,      // X / Square
    layupDunk: null, // Optional; Turbo + Shoot while driving triggers layup/dunk
    postUp: 6,     // LT / L2
    defStance: 6,  // LT / L2
    pass: 0,       // A / Cross
    iconPass: 5,   // RB / R1
    crossover: 1,  // B / Circle
    shoulder: 11,  // R3 / Right Stick Click
    screen: 4,     // LB / L1
    cyclePlay: 8,  // Select / Share
    steal: 2,      // X / Square
    block: 3,      // Y / Triangle
    switchDef: 0,  // A / Cross
    sprint: 7,     // RT / R2
    pause: 9,      // Start / Options
  },
};

export const PRESET_CLASSIC = {
  presetName: 'Classic Arcade',
  rightStickMode: 'iconpass',
  bindings: {
    shoot: 0,      // A / Cross
    layupDunk: null,
    postUp: 6,     // LT / L2
    defStance: 6,  // LT / L2
    pass: 1,       // B / Circle
    iconPass: 5,   // RB / R1
    crossover: 2,  // X / Square
    shoulder: 11,  // R3 / Right Stick Click
    screen: 4,     // LB / L1
    cyclePlay: 8,  // Select / Share
    steal: 2,      // X / Square
    block: 3,      // Y / Triangle
    switchDef: 5,  // RB / R1
    sprint: 7,     // RT / R2
    pause: 9,      // Start / Options
  },
};

export function loadGamepadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(PRESET_2K);
    const parsed = JSON.parse(raw);
    return {
      presetName: parsed.presetName || 'Custom',
      rightStickMode: parsed.rightStickMode || 'prostick',
      bindings: { ...PRESET_2K.bindings, ...(parsed.bindings || {}) },
    };
  } catch {
    return structuredClone(PRESET_2K);
  }
}

export function saveGamepadConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}
