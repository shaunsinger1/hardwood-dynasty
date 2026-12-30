// Lifelike player appearance & NBA counterpart likeness generator

const SKIN_TONES = [
  '#f4c7a5', // 0: fair
  '#e5b088', // 1: light tan / olive
  '#c68655', // 2: medium brown
  '#9d5e38', // 3: warm brown
  '#764123', // 4: deep brown
  '#4e2a17', // 5: rich dark
];

const HAIR_COLORS = {
  black: '#171311',
  darkBrown: '#2e2018',
  brown: '#5b3c26',
  lightBrown: '#8b6138',
  blonde: '#c49a52',
  ginger: '#a84828',
  gray: '#c9c6c0',
};

// Signature likeness overrides keyed by parody player name
const LIKENESS_MAP = {
  'J. Tatm':   { skin: 2, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'P. Jorgz':  { skin: 2, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'white' },
  'D. Whyt':   { skin: 2, hair: 'bald', hairCol: 'black', beard: 'stubble', headband: true, arm: 'none', leg: 'both', shoe: 'black' },
  'P. Pritch': { skin: 0, hair: 'buzz', hairCol: 'brown', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'K. Tawns':  { skin: 2, hair: 'fade', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'team' },
  'O. Anoby':  { skin: 5, hair: 'buzz', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'J. Brunsn': { skin: 3, hair: 'braids', hairCol: 'black', beard: 'goatee', headband: true, arm: 'left', leg: 'none', shoe: 'team' },
  'M. Bridgs': { skin: 3, hair: 'fade', hairCol: 'black', beard: 'goatee', headband: false, arm: 'right', leg: 'both', shoe: 'team' },
  'J. Hartz':  { skin: 3, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: true, arm: 'none', leg: 'none', shoe: 'team' },
  'J. Embde':  { skin: 5, hair: 'fro', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'J. Brwn':   { skin: 4, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'black' },
  'T. Maxy':   { skin: 3, hair: 'braids', hairCol: 'black', beard: 'stubble', headband: false, arm: 'none', leg: 'both', shoe: 'team' },
  'L. Jems':   { skin: 4, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: true, arm: 'left', leg: 'both', shoe: 'gold' },
  'K. Leonr':  { skin: 4, hair: 'braids', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'none', shoe: 'black' },
  'S. Barnz':  { skin: 4, hair: 'fro', hairCol: 'black', beard: 'stubble', headband: false, arm: 'none', leg: 'both', shoe: 'team' },
  'E. Mobly':  { skin: 4, hair: 'fade', hairCol: 'black', beard: 'stubble', headband: false, arm: 'none', leg: 'both', shoe: 'white' },
  'D. Mitch':  { skin: 4, hair: 'braids', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'red' },
  'P. Siakm':  { skin: 5, hair: 'dreads', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'none', shoe: 'team' },
  'T. Hali':   { skin: 3, hair: 'braids', hairCol: 'black', beard: 'stubble', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'C. Cunn':   { skin: 3, hair: 'fro', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'J. Durn':   { skin: 5, hair: 'fade', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'none', shoe: 'black' },
  'G. Freak':  { skin: 5, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'team' },
  'B. Adebo':  { skin: 5, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'F. Wagnr':  { skin: 0, hair: 'wavy', hairCol: 'brown', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'P. Banc':   { skin: 2, hair: 'curly', hairCol: 'black', beard: 'goatee', headband: true, arm: 'none', leg: 'both', shoe: 'team' },
  'T. Yung':   { skin: 2, hair: 'curly', hairCol: 'black', beard: 'stubble', headband: false, arm: 'left', leg: 'none', shoe: 'team' },
  'N. Jokr':   { skin: 0, hair: 'buzz', hairCol: 'brown', beard: 'stubble', headband: false, arm: 'right', leg: 'none', shoe: 'white' },
  'J. Murry':  { skin: 2, hair: 'fade', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'team' },
  'C. Holmg':  { skin: 0, hair: 'wavy', hairCol: 'brown', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'white' },
  'J. Wilm2':  { skin: 3, hair: 'dreads', hairCol: 'black', beard: 'goatee', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'S. Gilg':   { skin: 3, hair: 'braids', hairCol: 'black', beard: 'stubble', headband: false, arm: 'right', leg: 'both', shoe: 'white' },
  'A. Edwrds': { skin: 4, hair: 'braids', hairCol: 'black', beard: 'goatee', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'L. Bal':    { skin: 1, hair: 'curly', hairCol: 'black', beard: 'stubble', headband: false, arm: 'left', leg: 'both', shoe: 'gold' },
  'J. Mornt':  { skin: 3, hair: 'dreads', hairCol: 'black', beard: 'goatee', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'J. Jksn':   { skin: 4, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'L. Markn':  { skin: 0, hair: 'wavy', hairCol: 'blonde', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'L. Donk':   { skin: 0, hair: 'wavy', hairCol: 'brown', beard: 'stubble', headband: true, arm: 'left', leg: 'both', shoe: 'team' },
  'A. Reevz':  { skin: 0, hair: 'wavy', hairCol: 'darkBrown', beard: 'none', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'D. Garlnd': { skin: 3, hair: 'braids', hairCol: 'black', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'team' },
  'B. Ingrn':  { skin: 4, hair: 'braids', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'S. Curvy':  { skin: 1, hair: 'fade', hairCol: 'darkBrown', beard: 'goatee', headband: false, arm: 'none', leg: 'both', shoe: 'gold' },
  'A. Daviz':  { skin: 4, hair: 'fade', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'right', leg: 'both', shoe: 'white' },
  'J. Butlr':  { skin: 4, hair: 'dreads', hairCol: 'black', beard: 'goatee', headband: true, arm: 'right', leg: 'both', shoe: 'black' },
  'D. Buker':  { skin: 1, hair: 'buzz', hairCol: 'black', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'team' },
  'D. Sabns':  { skin: 0, hair: 'fade', hairCol: 'brown', beard: 'full_beard', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'K. Irvng':  { skin: 3, hair: 'fro', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'black' },
  'C. Flagg':  { skin: 0, hair: 'wavy', hairCol: 'brown', beard: 'none', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'K. Durnt':  { skin: 4, hair: 'buzz', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'none', leg: 'both', shoe: 'black' },
  'A. Sengn':  { skin: 1, hair: 'wavy', hairCol: 'darkBrown', beard: 'stubble', headband: false, arm: 'none', leg: 'none', shoe: 'white' },
  'A. Thmp2':  { skin: 4, hair: 'dreads', hairCol: 'black', beard: 'none', headband: false, arm: 'none', leg: 'both', shoe: 'red' },
  'Z. Willz':  { skin: 4, hair: 'fade', hairCol: 'black', beard: 'goatee', headband: false, arm: 'none', leg: 'none', shoe: 'team' },
  'D. Foxx':   { skin: 4, hair: 'dreads', hairCol: 'black', beard: 'goatee', headband: false, arm: 'left', leg: 'both', shoe: 'team' },
  'V. Wemby':  { skin: 3, hair: 'fade', hairCol: 'black', beard: 'none', headband: false, arm: 'left', leg: 'both', shoe: 'black' },
  'J. Hardn':  { skin: 4, hair: 'braids', hairCol: 'black', beard: 'bushy_beard', headband: true, arm: 'left', leg: 'both', shoe: 'black' },
  'R. Gobrt':  { skin: 3, hair: 'buzz', hairCol: 'black', beard: 'full_beard', headband: false, arm: 'left', leg: 'both', shoe: 'white' },
  'J. Alln':   { skin: 4, hair: 'fro', hairCol: 'black', beard: 'full_beard', headband: true, arm: 'none', leg: 'both', shoe: 'white' },
  'C. Whyt':   { skin: 2, hair: 'fro', hairCol: 'black', beard: 'stubble', headband: true, arm: 'none', leg: 'none', shoe: 'team' },
};

const ALL_HAIRS = ['buzz', 'fade', 'fro', 'dreads', 'braids', 'curly', 'wavy', 'bald', 'mohawk'];
const ALL_BEARDS = ['none', 'stubble', 'goatee', 'full_beard'];
const ALL_ARMS = ['none', 'none', 'left', 'right'];

export function getPlayerAppearance(player) {
  const name = player?.name || '';
  const preset = LIKENESS_MAP[name];
  const h = String(player?.id || name).split('').reduce((a, c, idx) => a + c.charCodeAt(0) * (idx + 3), 0);

  // Body build from real height & weight (BMI-like muscle/frame factor)
  const ht = player?.heightIn || 78;
  const wt = player?.weight || 215;
  const expectedWt = 140 + (ht - 68) * 5.2;
  const buildRatio = (wt - expectedWt) / 45; // -0.6 (lanky) .. +0.6 (broad/heavy)

  if (preset) {
    return {
      skinTone: SKIN_TONES[preset.skin] || SKIN_TONES[2],
      hairStyle: preset.hair,
      hairColor: HAIR_COLORS[preset.hairCol] || HAIR_COLORS.black,
      facialHair: preset.beard,
      headband: preset.headband,
      armSleeve: preset.arm,
      legSleeve: preset.leg,
      shoeColor: preset.shoe,
      buildRatio,
    };
  }

  const skinIdx = h % SKIN_TONES.length;
  const hairStyle = ALL_HAIRS[(h >> 2) % ALL_HAIRS.length];
  const hairColKey = skinIdx <= 1
    ? (['brown', 'darkBrown', 'blonde', 'black'][(h >> 4) % 4])
    : (['black', 'black', 'darkBrown', 'brown'][(h >> 4) % 4]);
  const age = player?.age || 25;
  const facialHair = age <= 20 ? 'none' : ALL_BEARDS[(h >> 3) % ALL_BEARDS.length];

  return {
    skinTone: SKIN_TONES[skinIdx],
    hairStyle,
    hairColor: (age >= 36 && h % 3 === 0) ? HAIR_COLORS.gray : HAIR_COLORS[hairColKey],
    facialHair,
    headband: (h % 9 === 0),
    armSleeve: ALL_ARMS[(h >> 5) % ALL_ARMS.length],
    legSleeve: (h % 3 === 0) ? 'both' : 'none',
    shoeColor: ['team', 'white', 'black'][(h >> 6) % 3],
    buildRatio,
  };
}
