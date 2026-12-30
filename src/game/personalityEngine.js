// Deep 15-Trait Hidden Personality, Locker-Room Chemistry, Team Culture & Dynamic Event Engine
// Traits are rated 1-99 and start mostly hidden so GMs learn who players truly are through season events.

export const PERSONALITY_GROUPS = [
  {
    id: 'work',
    title: 'Work & Growth',
    subtitle: 'Development velocity, scheme absorption, conditioning & bounce-back',
    keys: ['workEthic', 'coachability', 'professionalism', 'resilience', 'bballIq'],
  },
  {
    id: 'ego',
    title: 'Ego & Role',
    subtitle: 'Touch appetite, bench willingness, clutch fire, payday drive & loyalty',
    keys: ['ego', 'roleAcceptance', 'competitiveness', 'moneyMotivation', 'loyalty'],
  },
  {
    id: 'locker',
    title: 'Locker Room & Drama',
    subtitle: 'Culture leadership, tech/suspension risk, unselfish play, press & market fit',
    keys: ['leadership', 'temperament', 'selflessness', 'mediaSensitivity', 'marketAppetite'],
  },
];

export const PERSONALITY_TRAITS = {
  // Work and Growth
  workEthic: {
    key: 'workEthic',
    label: 'Work Ethic',
    group: 'work',
    polarity: 'positive',
    desc: 'Speeds skill gains and slows age decline.',
    lowLabel: 'Coasts in Practice',
    highLabel: 'Relentless Gym Rat',
  },
  coachability: {
    key: 'coachability',
    label: 'Coachability',
    group: 'work',
    polarity: 'positive',
    desc: 'Boosts how much coaching, schemes, and training focus stick.',
    lowLabel: 'Hard-Headed',
    highLabel: 'Film-Room Sponge',
  },
  professionalism: {
    key: 'professionalism',
    label: 'Professionalism',
    group: 'work',
    polarity: 'positive',
    desc: 'Covers conditioning, punctuality, recovery, and nightlife discipline.',
    lowLabel: 'Off-Court Distractions',
    highLabel: "Pro's Pro",
  },
  resilience: {
    key: 'resilience',
    label: 'Resilience',
    group: 'work',
    polarity: 'positive',
    desc: 'How fast he bounces back from slumps, injuries, and benchings.',
    lowLabel: 'Easily Shaken',
    highLabel: 'Iron Mental Toughness',
  },
  bballIq: {
    key: 'bballIq',
    label: 'Basketball IQ',
    group: 'work',
    polarity: 'positive',
    desc: 'Speeds learning new schemes and elevates team execution.',
    lowLabel: 'Raw Instincts',
    highLabel: 'Floor Chessmaster',
  },

  // Ego and Role
  ego: {
    key: 'ego',
    label: 'Ego',
    group: 'ego',
    polarity: 'volatile',
    desc: 'Need for touches, starting spots, and spotlight credit.',
    lowLabel: 'Low-Maintenance',
    highLabel: 'Demands Touches & Credit',
  },
  roleAcceptance: {
    key: 'roleAcceptance',
    label: 'Role Acceptance',
    group: 'ego',
    polarity: 'positive',
    desc: 'Willingness to come off the bench or defer to teammates.',
    lowLabel: 'Refuses Backseat',
    highLabel: 'Team-First Soldier',
  },
  competitiveness: {
    key: 'competitiveness',
    label: 'Competitiveness',
    group: 'ego',
    polarity: 'dual',
    desc: 'Raises clutch play under pressure, but can also spark locker-room friction.',
    lowLabel: 'Laid-Back',
    highLabel: 'Relentless Killer',
  },
  moneyMotivation: {
    key: 'moneyMotivation',
    label: 'Money Motivation',
    group: 'ego',
    polarity: 'volatile',
    desc: 'Drives contract-year spikes, hardball holdouts, and post-payday dips.',
    lowLabel: 'Winning Over Dollars',
    highLabel: 'Chases Top Dollar',
  },
  loyalty: {
    key: 'loyalty',
    label: 'Loyalty',
    group: 'ego',
    polarity: 'positive',
    desc: 'Resistance to trade demands and preference to stay with the franchise.',
    lowLabel: 'Flight Risk',
    highLabel: 'Franchise Lifer',
  },

  // Locker Room and Drama
  leadership: {
    key: 'leadership',
    label: 'Leadership',
    group: 'locker',
    polarity: 'positive',
    desc: "Lifts (or drags) teammates' traits, development, and locker-room chemistry.",
    lowLabel: 'Locker-Room Drain',
    highLabel: 'Culture Pillar',
  },
  temperament: {
    key: 'temperament',
    label: 'Temperament',
    group: 'locker',
    polarity: 'volatile',
    desc: 'Risk of technical fouls, altercations, ejections, and suspensions.',
    lowLabel: 'Ice-Cold Composed',
    highLabel: 'Volatile / Tech Risk',
  },
  selflessness: {
    key: 'selflessness',
    label: 'Selflessness',
    group: 'locker',
    polarity: 'positive',
    desc: 'Boosts extra-pass playmaking, hard screening, and help defense.',
    lowLabel: 'Tunnel Vision',
    highLabel: 'Extra-Pass Connector',
  },
  mediaSensitivity: {
    key: 'mediaSensitivity',
    label: 'Media Sensitivity',
    group: 'locker',
    polarity: 'volatile',
    desc: 'How much headlines, critics, and social media rattle him.',
    lowLabel: 'Teflon / Unfazed',
    highLabel: 'Rattled by Headlines',
  },
  marketAppetite: {
    key: 'marketAppetite',
    label: 'Market Appetite',
    group: 'locker',
    polarity: 'dual',
    desc: 'Craves big-city spotlight (high) vs thrives in a quiet small market (low).',
    lowLabel: 'Quiet Small-Market Fit',
    highLabel: 'Big-City Spotlight',
  },
};

export const ALL_TRAIT_KEYS = Object.keys(PERSONALITY_TRAITS);

// Helper to build compact real-NBA profiles: [WE, CO, PR, RS, IQ, EG, RA, CM, MM, LY, LD, TM, SF, MS, MA]
function mkProfile(arr) {
  return {
    workEthic: arr[0],
    coachability: arr[1],
    professionalism: arr[2],
    resilience: arr[3],
    bballIq: arr[4],
    ego: arr[5],
    roleAcceptance: arr[6],
    competitiveness: arr[7],
    moneyMotivation: arr[8],
    loyalty: arr[9],
    leadership: arr[10],
    temperament: arr[11],
    selflessness: arr[12],
    mediaSensitivity: arr[13],
    marketAppetite: arr[14],
  };
}

// Curated real-life NBA counterpart personality profiles matching parodyRosters.js names
// Order: [WE, CO, PR, RS, IQ, | EG, RA, CM, MM, LY, | LD, TM, SF, MS, MA]
export const REAL_NBA_PERSONALITIES = {
  // === SUPERSTARS & FRANCHISE FACES ===
  'N. Jokr':  mkProfile([88, 86, 92, 95, 99,  28, 84, 88, 42, 95,  88, 48, 99, 12, 14]), // Nikola Jokic
  'S. Gilg':  mkProfile([96, 93, 96, 94, 93,  56, 78, 93, 55, 88,  92, 18, 84, 22, 42]), // Shai Gilgeous-Alexander
  'G. Freak': mkProfile([98, 84, 95, 92, 84,  72, 52, 98, 62, 86,  92, 54, 78, 46, 52]), // Giannis Antetokounmpo
  'L. Donk':  mkProfile([72, 64, 62, 86, 98,  86, 36, 95, 68, 76,  76, 84, 78, 52, 76]), // Luka Doncic
  'V. Wemby': mkProfile([98, 94, 97, 91, 93,  58, 74, 95, 44, 92,  88, 24, 88, 24, 48]), // Victor Wembanyama
  'S. Curvy': mkProfile([98, 95, 98, 96, 97,  46, 84, 96, 50, 99,  98, 26, 95, 28, 74]), // Stephen Curry
  'L. Jems':  mkProfile([99, 66, 99, 95, 99,  88, 44, 96, 76, 62,  95, 46, 88, 64, 96]), // LeBron James
  'K. Durnt': mkProfile([95, 72, 90, 84, 93,  78, 62, 90, 64, 42,  62, 56, 72, 92, 82]), // Kevin Durant
  'J. Tatm':  mkProfile([92, 88, 94, 88, 88,  66, 74, 88, 64, 90,  84, 30, 82, 58, 78]), // Jayson Tatum
  'J. Brwn':  mkProfile([93, 78, 90, 86, 82,  78, 56, 92, 74, 74,  80, 52, 66, 72, 76]), // Jaylen Brown
  'A. Edwrds':mkProfile([88, 80, 72, 92, 82,  84, 46, 97, 66, 82,  86, 74, 68, 28, 68]), // Anthony Edwards
  'J. Embde': mkProfile([74, 68, 64, 62, 86,  88, 34, 88, 74, 78,  66, 72, 62, 78, 76]), // Joel Embiid
  'J. Brunsn':mkProfile([96, 94, 96, 94, 94,  54, 78, 95, 38, 94,  96, 28, 86, 22, 82]), // Jalen Brunson
  'D. Buker': mkProfile([91, 84, 89, 88, 87,  72, 68, 93, 66, 92,  82, 58, 76, 44, 74]), // Devin Booker
  'A. Daviz': mkProfile([82, 84, 84, 70, 88,  66, 72, 84, 68, 62,  72, 36, 82, 54, 86]), // Anthony Davis
  'J. Butlr': mkProfile([96, 56, 76, 92, 91,  86, 32, 99, 84, 44,  82, 78, 78, 34, 86]), // Jimmy Butler
  'K. Leonr': mkProfile([88, 78, 82, 64, 92,  60, 66, 88, 72, 48,  64, 14, 76, 12, 88]), // Kawhi Leonard
  'K. Irvng': mkProfile([86, 60, 68, 78, 92,  82, 52, 91, 68, 48,  66, 54, 70, 84, 86]), // Kyrie Irving
  'J. Hardn': mkProfile([74, 58, 56, 78, 94,  84, 50, 78, 88, 34,  64, 44, 74, 56, 92]), // James Harden
  'D. Mitch': mkProfile([92, 88, 92, 90, 86,  70, 66, 93, 66, 76,  90, 38, 78, 42, 78]), // Donovan Mitchell
  'T. Maxy':  mkProfile([97, 96, 97, 94, 88,  44, 86, 91, 52, 90,  90, 18, 88, 24, 66]), // Tyrese Maxey
  'T. Hali':  mkProfile([90, 90, 92, 86, 95,  56, 76, 88, 58, 88,  90, 32, 96, 54, 52]), // Tyrese Haliburton
  'C. Cunn':  mkProfile([92, 90, 92, 90, 91,  62, 72, 90, 58, 88,  91, 34, 86, 34, 54]), // Cade Cunningham
  'P. Banc':  mkProfile([88, 86, 88, 86, 85,  74, 58, 90, 64, 82,  84, 44, 74, 42, 68]), // Paolo Banchero
  'F. Wagnr': mkProfile([92, 92, 94, 88, 90,  46, 86, 86, 50, 88,  80, 26, 90, 28, 44]), // Franz Wagner
  'K. Tawns': mkProfile([82, 82, 84, 74, 82,  68, 74, 78, 66, 84,  70, 56, 78, 78, 78]), // Karl-Anthony Towns
  'J. Murry': mkProfile([84, 82, 76, 86, 86,  72, 68, 95, 68, 88,  78, 64, 78, 46, 54]), // Jamal Murray
  'D. Foxx':  mkProfile([86, 80, 84, 86, 86,  72, 60, 92, 72, 62,  80, 44, 76, 48, 74]), // De'Aaron Fox
  'B. Adebo': mkProfile([95, 94, 96, 92, 90,  48, 86, 92, 56, 92,  94, 36, 92, 30, 72]), // Bam Adebayo
  'D. Sabns': mkProfile([94, 92, 95, 92, 92,  44, 84, 90, 54, 86,  86, 42, 94, 26, 42]), // Domantas Sabonis
  'C. Holmg': mkProfile([95, 92, 94, 92, 90,  54, 84, 94, 48, 88,  82, 34, 90, 32, 42]), // Chet Holmgren
  'J. Wilm2': mkProfile([94, 94, 94, 90, 90,  48, 88, 90, 50, 88,  86, 26, 92, 26, 44]), // Jalen Williams
  'E. Mobly': mkProfile([92, 94, 95, 88, 90,  36, 90, 84, 48, 88,  76, 18, 92, 24, 40]), // Evan Mobley
  'A. Sengn': mkProfile([90, 84, 86, 86, 92,  70, 62, 90, 60, 82,  78, 56, 86, 42, 64]), // Alperen Sengun
  'S. Barnz': mkProfile([88, 84, 84, 86, 88,  58, 80, 88, 56, 86,  84, 50, 90, 44, 58]), // Scottie Barnes
  'C. Flagg': mkProfile([96, 94, 95, 92, 92,  50, 84, 95, 46, 86,  88, 38, 92, 28, 54]), // Cooper Flagg
  'T. Yung':  mkProfile([86, 68, 82, 88, 90,  86, 38, 92, 74, 68,  72, 64, 74, 52, 84]), // Trae Young
  'J. Mornt': mkProfile([82, 64, 46, 76, 84,  88, 36, 94, 72, 74,  68, 86, 72, 68, 74]), // Ja Morant
  'Z. Willz': mkProfile([56, 72, 44, 62, 82,  68, 68, 78, 66, 66,  60, 34, 78, 66, 76]), // Zion Williamson
  'L. Bal':   mkProfile([74, 66, 66, 74, 86,  82, 46, 82, 74, 64,  66, 56, 74, 44, 88]), // LaMelo Ball
  'D. Lillrd':mkProfile([94, 86, 94, 92, 90,  74, 64, 96, 68, 88,  92, 34, 78, 44, 58]), // Damian Lillard
  'P. Siakm': mkProfile([94, 90, 94, 90, 88,  56, 84, 90, 62, 82,  86, 36, 86, 32, 56]), // Pascal Siakam
  'D. Garlnd':mkProfile([88, 88, 90, 82, 88,  60, 76, 86, 62, 76,  82, 30, 88, 48, 72]), // Darius Garland
  'B. Ingrn': mkProfile([82, 76, 82, 76, 82,  74, 58, 80, 78, 64,  64, 46, 72, 54, 76]), // Brandon Ingram
  'J. Jksn':  mkProfile([88, 86, 90, 84, 84,  62, 78, 88, 62, 82,  80, 50, 80, 40, 62]), // Jaren Jackson Jr.
  'L. Markn': mkProfile([92, 92, 96, 88, 88,  44, 86, 84, 54, 88,  78, 20, 88, 22, 32]), // Lauri Markkanen
  'J. Jhnsn': mkProfile([90, 88, 90, 88, 86,  54, 84, 88, 56, 82,  80, 34, 88, 30, 58]), // Jalen Johnson
  'A. Reevz': mkProfile([94, 92, 94, 90, 90,  54, 86, 92, 56, 86,  82, 34, 88, 32, 78]), // Austin Reaves
  'A. Thmp2': mkProfile([96, 94, 95, 92, 88,  42, 90, 94, 48, 86,  82, 38, 92, 24, 54]), // Amen Thompson
  'A. Thmps': mkProfile([95, 94, 95, 90, 88,  40, 92, 92, 46, 86,  80, 34, 92, 24, 50]), // Ausar Thompson
  'B. Millr': mkProfile([88, 84, 86, 86, 84,  64, 76, 88, 60, 80,  76, 38, 78, 36, 56]), // Brandon Miller
  'J. Durn':  mkProfile([88, 86, 88, 86, 80,  46, 88, 88, 56, 82,  76, 48, 86, 28, 48]), // Jalen Duren
  'S. Castl': mkProfile([94, 94, 95, 92, 88,  42, 92, 92, 46, 88,  84, 30, 90, 22, 46]), // Stephon Castle
  'D. Harpr': mkProfile([90, 88, 90, 88, 88,  58, 80, 90, 54, 82,  82, 34, 86, 30, 62]), // Dylan Harper

  // === NOTABLE CULTURE SETTERS, VOLATILE STARS & SPECIALISTS ===
  'D. Gren':  mkProfile([86, 66, 64, 86, 97,  76, 76, 98, 64, 88,  84, 97, 90, 62, 78]), // Draymond Green
  'D. Bruks': mkProfile([88, 72, 78, 90, 74,  78, 64, 96, 68, 62,  66, 94, 66, 24, 64]), // Dillon Brooks
  'I. Stew':  mkProfile([88, 76, 72, 86, 74,  54, 80, 95, 56, 82,  72, 95, 82, 42, 40]), // Isaiah Stewart
  'J. Pool':  mkProfile([74, 56, 62, 68, 64,  86, 38, 76, 84, 48,  42, 64, 46, 74, 86]), // Jordan Poole
  'J. Randl': mkProfile([86, 68, 80, 72, 76,  80, 46, 86, 72, 64,  66, 78, 60, 78, 76]), // Julius Randle
  'B. Simns': mkProfile([42, 46, 48, 36, 84,  74, 44, 42, 86, 36,  40, 48, 72, 90, 92]), // Ben Simmons
  'D. Aytn':  mkProfile([54, 56, 58, 58, 68,  76, 46, 54, 92, 48,  46, 50, 62, 72, 66]), // Deandre Ayton
  'P. Jorgz': mkProfile([80, 76, 80, 70, 84,  76, 64, 76, 84, 46,  68, 42, 72, 76, 92]), // Paul George
  'Z. LaVin': mkProfile([84, 72, 82, 76, 74,  80, 50, 78, 82, 56,  62, 44, 62, 62, 82]), // Zach LaVine
  'B. Beal':  mkProfile([80, 76, 84, 72, 80,  74, 62, 78, 88, 72,  70, 36, 74, 58, 76]), // Bradley Beal
  'J. Holday':mkProfile([95, 96, 98, 94, 94,  30, 96, 92, 46, 88,  95, 16, 97, 18, 48]), // Jrue Holiday
  'D. Whyt':  mkProfile([94, 96, 97, 92, 94,  28, 96, 90, 44, 90,  86, 18, 97, 20, 46]), // Derrick White
  'A. Caruz': mkProfile([96, 96, 96, 94, 94,  26, 97, 96, 44, 86,  90, 32, 97, 20, 48]), // Alex Caruso
  'J. Hartz': mkProfile([94, 92, 90, 94, 88,  34, 95, 94, 48, 92,  88, 48, 95, 28, 74]), // Josh Hart
  'M. Bridgs':mkProfile([94, 94, 96, 96, 88,  42, 92, 86, 52, 86,  84, 20, 92, 34, 74]), // Mikal Bridges
  'O. Anoby': mkProfile([90, 90, 92, 84, 86,  46, 86, 86, 68, 72,  68, 22, 88, 22, 72]), // OG Anunoby
  'A. Horfrd':mkProfile([95, 96, 99, 94, 95,  26, 96, 88, 46, 90,  97, 16, 96, 16, 52]), // Al Horford
  'M. Conly': mkProfile([94, 97, 99, 92, 95,  22, 97, 86, 42, 92,  98, 10, 98, 16, 38]), // Mike Conley
  'S. Adms':  mkProfile([92, 94, 96, 92, 86,  20, 97, 90, 42, 90,  94, 26, 98, 14, 30]), // Steven Adams
  'M. Smrt':  mkProfile([92, 82, 86, 92, 88,  62, 76, 97, 54, 88,  92, 82, 86, 38, 64]), // Marcus Smart
  'R. Gobr':  mkProfile([92, 82, 90, 82, 88,  66, 72, 88, 66, 78,  68, 64, 78, 72, 50]), // Rudy Gobert
  'J. Alen':  mkProfile([88, 94, 94, 84, 86,  28, 94, 80, 46, 88,  80, 16, 94, 34, 36]), // Jarrett Allen
  'T. Herro': mkProfile([88, 82, 84, 84, 82,  76, 62, 88, 72, 74,  72, 48, 70, 52, 82]), // Tyler Herro
  'K. Kuzma': mkProfile([74, 70, 74, 74, 72,  78, 52, 72, 76, 58,  56, 52, 58, 66, 90]), // Kyle Kuzma
  'M. Portr': mkProfile([80, 76, 80, 82, 72,  74, 66, 76, 72, 72,  56, 36, 56, 54, 74]), // Michael Porter Jr.
  'C. Thoms': mkProfile([82, 64, 76, 82, 68,  86, 40, 86, 84, 58,  48, 50, 36, 56, 82]), // Cam Thomas
  'F. VanVlt':mkProfile([94, 88, 94, 92, 92,  64, 74, 92, 76, 72,  94, 46, 84, 34, 68]), // Fred VanVleet
  'A. Gordn': mkProfile([90, 92, 92, 90, 86,  38, 94, 90, 52, 86,  84, 42, 92, 26, 62]), // Aaron Gordon
  'K. Zinger':mkProfile([84, 84, 86, 74, 86,  64, 76, 82, 64, 64,  70, 44, 80, 48, 78]), // Kristaps Porzingis
  'J. Suggz': mkProfile([94, 92, 92, 90, 86,  44, 90, 96, 50, 88,  88, 64, 92, 32, 52]), // Jalen Suggs
  'D. Bane':  mkProfile([94, 90, 92, 90, 86,  56, 84, 92, 58, 82,  84, 48, 84, 30, 52]), // Desmond Bane
  'B. Portz': mkProfile([90, 82, 82, 88, 78,  66, 84, 94, 60, 84,  82, 84, 76, 36, 54]), // Bobby Portis
  'K. Thmps': mkProfile([88, 78, 88, 76, 86,  74, 52, 88, 64, 76,  76, 54, 76, 72, 74]), // Klay Thompson
  'N. Reid':  mkProfile([92, 92, 92, 90, 84,  46, 92, 88, 56, 88,  80, 34, 86, 26, 48]), // Naz Reid
  'P. Pritch':mkProfile([96, 92, 95, 92, 88,  52, 88, 94, 50, 86,  80, 36, 86, 24, 52]), // Payton Pritchard
  'J. Alvrdo':mkProfile([94, 92, 92, 94, 86,  42, 94, 96, 50, 88,  86, 66, 92, 26, 64]), // Jose Alvarado
  'J. Kumga': mkProfile([84, 64, 74, 76, 72,  80, 42, 84, 84, 52,  54, 56, 58, 62, 76]), // Jonathan Kuminga
  'S. Shrp':  mkProfile([82, 80, 84, 80, 76,  66, 72, 82, 62, 76,  62, 32, 74, 44, 58]), // Shaedon Sharpe
  'A. Simns': mkProfile([86, 84, 88, 80, 78,  66, 70, 80, 68, 72,  66, 26, 74, 46, 62]), // Anfernee Simons
  'J. Gren':  mkProfile([84, 76, 76, 78, 74,  78, 54, 84, 76, 66,  64, 48, 64, 60, 82]), // Jalen Green
  'D. Murry': mkProfile([88, 74, 80, 84, 82,  78, 52, 92, 70, 60,  72, 74, 68, 72, 74]), // Dejounte Murray
  'T. McCon': mkProfile([97, 96, 98, 96, 92,  22, 98, 96, 40, 94,  94, 34, 97, 16, 34]), // T.J. McConnell
  'D. DeRoz': mkProfile([95, 88, 96, 90, 90,  64, 74, 92, 58, 86,  92, 44, 82, 42, 76]), // DeMar DeRozan
  'H. Jonez': mkProfile([94, 95, 96, 92, 88,  26, 96, 92, 44, 88,  84, 24, 94, 20, 38]), // Herb Jones
  'D. Danls': mkProfile([93, 94, 94, 90, 90,  34, 94, 90, 48, 86,  80, 26, 94, 22, 44]), // Dyson Daniels
  'I. Zubac': mkProfile([92, 94, 96, 90, 86,  30, 94, 86, 48, 88,  80, 28, 92, 20, 56]), // Ivica Zubac
  'M. Turnr': mkProfile([88, 90, 94, 86, 86,  42, 88, 82, 56, 84,  82, 26, 88, 36, 48]), // Myles Turner
  'A. Wiggns':mkProfile([72, 80, 84, 74, 78,  48, 86, 68, 66, 72,  60, 22, 80, 54, 62]), // Andrew Wiggins
  'J. McDan': mkProfile([86, 86, 84, 82, 82,  44, 88, 88, 52, 82,  68, 68, 86, 36, 44]), // Jaden McDaniels
  'D. DiVin': mkProfile([92, 90, 92, 90, 86,  48, 90, 92, 52, 80,  82, 56, 88, 28, 64]), // Donte DiVincenzo
  'C. McClm': mkProfile([92, 90, 98, 90, 90,  58, 84, 86, 56, 84,  94, 22, 84, 28, 62]), // CJ McCollum
  'A. Nembd': mkProfile([92, 94, 94, 92, 92,  36, 92, 92, 48, 86,  84, 30, 94, 22, 44]), // Andrew Nembhard
  'W. Kessl': mkProfile([90, 92, 94, 86, 84,  34, 92, 86, 48, 84,  74, 26, 90, 24, 38]), // Walker Kessler
  'L. Dortz': mkProfile([94, 94, 94, 92, 84,  36, 94, 94, 48, 88,  82, 54, 90, 22, 40]), // Lu Dort
  'I. Hartn': mkProfile([92, 94, 95, 90, 90,  32, 94, 88, 60, 80,  84, 36, 95, 22, 56]), // Isaiah Hartenstein
  'M. Monk':  mkProfile([86, 82, 84, 88, 82,  66, 86, 90, 62, 84,  78, 48, 80, 32, 62]), // Malik Monk
  'K. Murry': mkProfile([90, 94, 96, 86, 86,  32, 94, 82, 46, 88,  72, 14, 90, 22, 34]), // Keegan Murray
  'C. Brawn': mkProfile([94, 94, 94, 92, 86,  36, 94, 94, 48, 86,  80, 44, 90, 22, 42]), // Christian Braun
  'K. Loony': mkProfile([94, 97, 98, 94, 92,  18, 98, 88, 40, 92,  92, 14, 98, 16, 48]), // Kevon Looney
  'B. Lopz':  mkProfile([90, 94, 96, 92, 90,  34, 94, 86, 48, 86,  86, 30, 92, 22, 52]), // Brook Lopez
  'D. Shrod': mkProfile([88, 76, 84, 90, 84,  72, 64, 92, 74, 52,  76, 62, 76, 44, 68]), // Dennis Schroder
  'G. Aln':   mkProfile([90, 90, 90, 88, 84,  44, 90, 90, 52, 78,  74, 72, 86, 36, 52]), // Grayson Allen
  'C. Whyt':  mkProfile([90, 88, 92, 88, 82,  58, 80, 88, 58, 84,  80, 30, 82, 34, 64]), // Coby White
  'T. Murpy': mkProfile([90, 92, 94, 88, 86,  46, 88, 86, 54, 84,  80, 24, 88, 28, 54]), // Trey Murphy III
  'J. Giddy': mkProfile([86, 84, 78, 82, 92,  56, 78, 82, 56, 76,  74, 28, 92, 56, 60]), // Josh Giddey
  'D. Avdja': mkProfile([92, 90, 92, 88, 88,  46, 88, 90, 50, 84,  80, 38, 90, 32, 48]), // Deni Avdija
  'S. Hendr': mkProfile([90, 86, 88, 86, 80,  62, 76, 92, 56, 82,  80, 42, 80, 40, 58]), // Scoot Henderson
  'K. Midltn':mkProfile([90, 92, 96, 88, 90,  46, 88, 88, 54, 90,  90, 22, 90, 22, 44]), // Khris Middleton
  'T. Easn':  mkProfile([94, 90, 90, 92, 82,  42, 92, 95, 50, 84,  78, 62, 88, 26, 52]), // Tari Eason
  'R. Shepd': mkProfile([92, 94, 94, 88, 90,  36, 92, 88, 46, 86,  78, 22, 92, 26, 44]), // Reed Sheppard
  'D. Livly': mkProfile([92, 94, 94, 92, 88,  34, 94, 90, 46, 88,  82, 34, 92, 24, 52]), // Dereck Lively II
  'M. Robsn': mkProfile([76, 80, 76, 74, 76,  42, 86, 82, 58, 80,  66, 40, 84, 52, 62]), // Mitchell Robinson
  'J. Clrksn':mkProfile([82, 78, 80, 86, 74,  74, 84, 84, 66, 74,  72, 50, 56, 36, 78]), // Jordan Clarkson
  'B. Podzm': mkProfile([94, 90, 92, 90, 90,  58, 86, 94, 50, 84,  82, 48, 88, 30, 62]), // Brandin Podziemski
  'M. Wagnr': mkProfile([90, 88, 90, 90, 84,  48, 92, 94, 48, 86,  80, 78, 88, 24, 44]), // Moritz Wagner
  'J. Jacqz': mkProfile([92, 92, 94, 90, 88,  46, 90, 90, 48, 84,  80, 32, 88, 24, 66]), // Jaime Jaquez Jr.
  'B. Jems':  mkProfile([88, 92, 94, 88, 82,  34, 94, 84, 44, 84,  74, 22, 88, 42, 82]), // Bronny James
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hashStr(s) {
  const str = String(s || 'p');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Deterministic pseudo-random in [0, 1) from seed
function seeded01(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function seededGauss(seed, mean = 0, std = 1) {
  const u1 = Math.max(1e-6, seeded01(seed + 11));
  const u2 = seeded01(seed + 37);
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

export function generatePersonality(playerLike, { deterministic = false } = {}) {
  const name = playerLike?.name || playerLike?.customName || '';
  if (name && REAL_NBA_PERSONALITIES[name]) {
    return { ...REAL_NBA_PERSONALITIES[name] };
  }

  const attrs = playerLike?.attrs || {};
  const ovr = playerLike?.ovr ?? 74;
  const age = playerLike?.age ?? 24;
  const pos = playerLike?.pos || 'SF';
  const baseSeed = hashStr(playerLike?.id || name || `${pos}_${ovr}_${age}`);

  const noise = (slot, std = 14) => {
    if (deterministic) return seededGauss(baseSeed + slot * 97, 0, std);
    const u = Math.max(1e-6, Math.random());
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * std;
  };

  const iqAnchor = ((attrs.offIQ ?? 72) + (attrs.defIQ ?? 72)) / 2;
  const hustleAnchor = attrs.hustle ?? 70;
  const passAnchor = attrs.pass ?? 68;
  const helpAnchor = attrs.helpDef ?? attrs.defIQ ?? 68;
  const starTilt = clamp((ovr - 74) * 0.9, -10, 18);
  const vetTilt = clamp((age - 24) * 1.4, -8, 16);

  const workEthic = clamp(Math.round(64 + (hustleAnchor - 70) * 0.45 + noise(1, 15)), 15, 99);
  const coachability = clamp(Math.round(68 + (iqAnchor - 70) * 0.28 - starTilt * 0.25 + noise(2, 15)), 18, 99);
  const professionalism = clamp(Math.round(68 + vetTilt * 0.55 + (workEthic - 65) * 0.30 + noise(3, 15)), 15, 99);
  const resilience = clamp(Math.round(66 + vetTilt * 0.35 + (workEthic - 65) * 0.25 + noise(4, 16)), 15, 99);
  const bballIq = clamp(Math.round(iqAnchor * 0.78 + 16 + vetTilt * 0.35 + noise(5, 9)), 20, 99);

  const ego = clamp(Math.round(48 + starTilt * 1.15 - (passAnchor - 70) * 0.12 + noise(6, 16)), 10, 99);
  const roleAcceptance = clamp(Math.round(82 - (ego - 50) * 0.65 + vetTilt * 0.25 + noise(7, 14)), 12, 99);
  const competitiveness = clamp(Math.round(66 + (hustleAnchor - 70) * 0.35 + starTilt * 0.45 + noise(8, 15)), 18, 99);
  const moneyMotivation = clamp(Math.round(56 + (ego - 50) * 0.28 + noise(9, 17)), 12, 99);
  const loyalty = clamp(Math.round(66 - (moneyMotivation - 55) * 0.22 + vetTilt * 0.20 + noise(10, 17)), 12, 99);

  const leadership = clamp(Math.round(54 + vetTilt * 0.85 + starTilt * 0.45 + (bballIq - 70) * 0.25 + noise(11, 15)), 15, 99);
  const temperament = clamp(Math.round(44 + (competitiveness - 68) * 0.35 - (professionalism - 70) * 0.28 + noise(12, 18)), 8, 98);
  const selflessness = clamp(Math.round(68 + (passAnchor - 68) * 0.32 + (helpAnchor - 68) * 0.22 - (ego - 50) * 0.42 + noise(13, 13)), 15, 99);
  const mediaSensitivity = clamp(Math.round(48 - (resilience - 68) * 0.30 + (ego - 50) * 0.20 + noise(14, 18)), 8, 96);
  const marketAppetite = clamp(Math.round(54 + (ego - 50) * 0.35 + starTilt * 0.30 + noise(15, 19)), 8, 98);

  return {
    workEthic,
    coachability,
    professionalism,
    resilience,
    bballIq,
    ego,
    roleAcceptance,
    competitiveness,
    moneyMotivation,
    loyalty,
    leadership,
    temperament,
    selflessness,
    mediaSensitivity,
    marketAppetite,
  };
}

// Generate initial revealed traits (mostly hidden! 0 for prospects, 0-1 for youth, 1-2 extreme public traits for established vets)
export function generateInitialRevealedTraits(player, seasonYear = 2026) {
  const traits = player.personality || {};
  const revealed = {};
  if (!player.teamId && (player.scoutLevel || 1) < 4) return revealed; // un-scouted prospects start completely hidden

  const age = player.age ?? 24;
  const ovr = player.ovr ?? 74;
  // Rank traits by extremity (distance from 55) so only unmistakable public reputation traits start known
  const ranked = ALL_TRAIT_KEYS
    .map(k => ({ k, val: traits[k] ?? 55, ext: Math.abs((traits[k] ?? 55) - 55) }))
    .sort((a, b) => b.ext - a.ext);

  let maxReveal = 0;
  if (age >= 28 && ovr >= 82) maxReveal = 2;
  else if (age >= 25 || ovr >= 86) maxReveal = 1;
  else if (age >= 22 && ranked[0]?.ext >= 36) maxReveal = 1;

  for (let i = 0; i < Math.min(maxReveal, ranked.length); i++) {
    if (ranked[i].ext >= 28) {
      revealed[ranked[i].k] = {
        day: 0,
        season: seasonYear,
        source: 'League Reputation',
      };
    }
  }
  return revealed;
}

// Safe backfill for existing saves loaded without personality traits
export function ensurePlayerPersonality(player, seasonYear = 2026) {
  if (!player) return null;
  if (!player.personality || typeof player.personality.workEthic !== 'number') {
    player.personality = generatePersonality(player, { deterministic: true });
  } else {
    // Ensure all 15 keys exist
    const fallback = generatePersonality(player, { deterministic: true });
    for (const k of ALL_TRAIT_KEYS) {
      if (typeof player.personality[k] !== 'number') {
        player.personality[k] = fallback[k];
      }
    }
  }
  if (!player.revealedTraits || typeof player.revealedTraits !== 'object') {
    player.revealedTraits = generateInitialRevealedTraits(player, seasonYear);
  }
  if (!Array.isArray(player.personalityEvents)) {
    player.personalityEvents = [];
  }
  return player.personality;
}

export function ensureLeaguePersonalities(league) {
  if (!league) return;
  const yr = league.seasonYear || 2026;
  for (const p of league.players || []) {
    ensurePlayerPersonality(p, yr);
  }
  for (const p of league.draftClass || []) {
    if (!p.personality) {
      p.personality = generatePersonality(p, { deterministic: true });
      p.revealedTraits = {};
      p.personalityEvents = [];
    }
  }
  for (const t of league.teams || []) {
    if (typeof t.schemeFamiliarity !== 'number') t.schemeFamiliarity = 68;
    if (typeof t.chemistry !== 'number') {
      const roster = (league.players || []).filter(p => p.teamId === t.id);
      t.chemistry = computeTeamCulture(t, roster).chemistry;
    }
  }
}

export function getTraitTierLabel(traitKey, value) {
  const def = PERSONALITY_TRAITS[traitKey];
  if (!def) return 'Average';
  if (value >= 86) return def.highLabel;
  if (value >= 72) return def.polarity === 'volatile' ? 'Elevated' : 'Strong';
  if (value >= 46) return 'Balanced';
  if (value >= 30) return def.polarity === 'volatile' ? 'Low' : 'Below Avg';
  return def.lowLabel;
}

export function getTraitColor(traitKey, value) {
  const def = PERSONALITY_TRAITS[traitKey];
  if (!def) return 'var(--text-primary)';
  if (def.polarity === 'positive') {
    if (value >= 82) return 'var(--accent-win)';
    if (value >= 66) return 'var(--accent-gold)';
    if (value >= 45) return 'var(--text-primary)';
    return 'var(--accent-loss)';
  }
  if (def.polarity === 'volatile') {
    if (value >= 78) return 'var(--accent-loss)';
    if (value >= 60) return 'var(--accent-gold)';
    if (value <= 30) return 'var(--accent-win)';
    return 'var(--text-secondary)';
  }
  // dual (competitiveness, marketAppetite)
  if (value >= 82) return 'var(--accent-gold)';
  if (value <= 35) return 'var(--accent-info)';
  return 'var(--text-primary)';
}

// Compute team-wide locker room chemistry, leadership halo, scheme learning velocity, and friction insights
export function computeTeamCulture(team, roster = []) {
  if (!team || !roster.length) {
    return {
      chemistry: 75,
      leadershipAura: 0,
      coachStickiness: 1.0,
      schemeLearningRate: 1.0,
      devEnvironment: 0,
      avgIq: 72,
      avgCoachability: 72,
      avgSelflessness: 72,
      alphaLeader: null,
      frictionNotes: [],
      strengthNotes: [],
    };
  }

  // Weight core rotation players more heavily than deep-bench players
  const weighted = roster.map(p => {
    const tr = ensurePlayerPersonality(p);
    const minW = Math.max(4, p.rotation?.targetMin ?? (p.rotation?.isStarter ? 30 : 12));
    return { p, tr, w: minW };
  });
  const totalW = weighted.reduce((s, x) => s + x.w, 0) || 1;
  const wAvg = (key) => weighted.reduce((s, x) => s + (x.tr[key] ?? 60) * x.w, 0) / totalW;

  const avgLeadership = wAvg('leadership');
  const avgSelflessness = wAvg('selflessness');
  const avgCoachability = wAvg('coachability');
  const avgIq = wAvg('bballIq');
  const avgProf = wAvg('professionalism');
  const avgTemp = wAvg('temperament');
  const avgComp = wAvg('competitiveness');
  const avgMorale = weighted.reduce((s, x) => s + (x.p.morale ?? 80) * x.w, 0) / totalW;

  // Leadership Halo: top locker-room leaders lift everyone, toxic high-minute players drag the room down
  const sortedByLead = [...weighted].sort((a, b) => b.tr.leadership - a.tr.leadership);
  const topLeader = sortedByLead[0];
  const top2Lead = sortedByLead.slice(0, 2).reduce((s, x) => s + x.tr.leadership, 0) / Math.min(2, sortedByLead.length);
  const toxicDrain = weighted
    .filter(x => x.w >= 18 && x.tr.leadership <= 44 && (x.tr.ego >= 74 || x.tr.temperament >= 74))
    .reduce((s, x) => s + (48 - x.tr.leadership) * 0.14, 0);
  const leadershipAura = clamp(Math.round(((top2Lead - 72) * 0.28 + (avgLeadership - 66) * 0.15 - toxicDrain) * 10) / 10, -8, 10);

  // Ego Clash: too many high-ego stars competing for the same ball
  const highEgoCore = weighted.filter(x => x.w >= 20 && x.tr.ego >= 76);
  const egoExcess = highEgoCore.length >= 2
    ? (highEgoCore.reduce((s, x) => s + (x.tr.ego - 70), 0) - 12) * 0.22
    : 0;

  // Bench / Role friction: good players with low roleAcceptance coming off bench
  const roleFriction = weighted
    .filter(x => !x.p.rotation?.isStarter && x.p.ovr >= 75 && x.tr.roleAcceptance <= 52 && x.tr.ego >= 68)
    .reduce((s, x) => s + (56 - x.tr.roleAcceptance) * 0.18, 0);

  // Competitiveness friction during losing skids
  const losingSkid = Math.max(0, -(team.record?.streak || 0));
  const compFriction = losingSkid >= 3 && avgComp >= 76 ? (losingSkid - 2) * (avgComp - 70) * 0.08 : 0;

  // Market fit average across core
  const teamMarket = team.market ?? 68;
  let marketDelta = 0;
  for (const x of weighted) {
    const gap = Math.abs(x.tr.marketAppetite - teamMarket);
    if (gap <= 18) marketDelta += 0.8 * (x.w / totalW);
    else if (gap >= 36) marketDelta -= 2.2 * (x.w / totalW);
  }

  // Trade demand drag
  const demandPenalty = weighted.filter(x => x.p.tradeDemand).length * 4.5;

  // Winning momentum bonus
  const gp = (team.record?.wins || 0) + (team.record?.losses || 0);
  const winPct = gp > 0 ? (team.record.wins / gp) : 0.5;
  const winBonus = gp >= 5 ? (winPct - 0.5) * 14 : 0;

  const rawChem = 72
    + leadershipAura * 1.15
    + (avgSelflessness - 72) * 0.26
    + (avgProf - 72) * 0.16
    + (avgMorale - 78) * 0.22
    + winBonus
    + marketDelta * 1.6
    - Math.max(0, egoExcess)
    - roleFriction
    - compFriction
    - Math.max(0, (avgTemp - 56) * 0.16)
    - demandPenalty;

  const chemistry = clamp(Math.round(rawChem), 25, 99);
  const coachStickiness = clamp(0.75 + (avgCoachability - 60) * 0.0085 + (leadershipAura * 0.012), 0.65, 1.32);
  const schemeLearningRate = clamp(0.70 + (avgIq - 65) * 0.012 + (avgCoachability - 65) * 0.008, 0.55, 1.45);
  const devEnvironment = clamp(Math.round(((team.coach?.devRating ?? 75) - 75) * 0.18 + leadershipAura * 0.45 + (avgCoachability - 70) * 0.12), -6, 10);

  const strengthNotes = [];
  const frictionNotes = [];
  if (leadershipAura >= 3.5 && topLeader) {
    strengthNotes.push(`Strong veteran leadership led by ${topLeader.p.name} is lifting teammates' focus & development.`);
  }
  if (avgSelflessness >= 82) {
    strengthNotes.push('High-selflessness roster — ball movement, screening, and help rotations are humming.');
  }
  if (avgIq >= 84 && avgCoachability >= 80) {
    strengthNotes.push('High Basketball IQ & coachability — roster absorbs scheme adjustments rapidly.');
  }
  if (egoExcess >= 4) {
    frictionNotes.push(`Touch-share tension: ${highEgoCore.length} high-ego scorers competing for the spotlight.`);
  }
  if (roleFriction >= 3) {
    frictionNotes.push('Bench rotation unrest — talented reserves are pushing for starting minutes.');
  }
  if (compFriction >= 2) {
    frictionNotes.push('Competitive frustration boiling over during the current losing skid.');
  }
  if (demandPenalty > 0) {
    const names = weighted.filter(x => x.p.tradeDemand).map(x => x.p.name).join(', ');
    frictionNotes.push(`Active trade demand (${names}) is weighing on locker-room chemistry.`);
  }

  return {
    chemistry,
    leadershipAura,
    coachStickiness,
    schemeLearningRate,
    devEnvironment,
    avgIq: Math.round(avgIq),
    avgCoachability: Math.round(avgCoachability),
    avgSelflessness: Math.round(avgSelflessness),
    alphaLeader: topLeader?.p || null,
    frictionNotes,
    strengthNotes,
  };
}

// Compute effective per-player trait modifiers for a single game (includes leadership halo + contract-year / payday motivation)
export function getPlayerGameModifiers(player, team, teamCulture) {
  const tr = ensurePlayerPersonality(player);
  const halo = (teamCulture?.leadershipAura || 0) * 0.45; // -3.6 to +4.5 lift on teammates' discipline traits
  const effWork = clamp(tr.workEthic + halo, 1, 99);
  const effProf = clamp(tr.professionalism + halo, 1, 99);
  const effRes = clamp(tr.resilience + halo, 1, 99);
  const effCoach = clamp(tr.coachability + halo, 1, 99);

  // Money Motivation: contract-year spike vs post-payday complacency dip
  const yrsLeft = player.contract?.yearsLeft ?? 2;
  const sal = player.contract?.salary ?? 8;
  let contractEffMod = 0;
  let contractUsageMod = 0;
  if (yrsLeft === 1 && tr.moneyMotivation >= 68) {
    const intensity = (tr.moneyMotivation - 62) / 37; // 0.16 .. 1.0
    contractEffMod = 0.008 + intensity * 0.014;      // up to +2.2% shooting boost in contract year
    contractUsageMod = 0.03 + intensity * 0.06;      // chases stats/touches
  } else if (yrsLeft >= 4 && sal >= 24 && tr.moneyMotivation >= 74 && effWork < 74) {
    const intensity = ((tr.moneyMotivation - 70) / 29) * ((78 - effWork) / 50);
    contractEffMod = -clamp(intensity * 0.016, 0.004, 0.016);
    contractUsageMod = -clamp(intensity * 0.04, 0.01, 0.04);
  }

  // Ego vs Selflessness usage & passing tilt
  const egoUsageMod = clamp((tr.ego - 58) * 0.0022 - (tr.selflessness - 68) * 0.0014, -0.09, 0.11);
  const selflessPassMod = clamp((tr.selflessness - 68) * 0.0028, -0.08, 0.09);
  const selflessHelpMod = clamp((tr.selflessness - 68) * 0.0016, -0.05, 0.05);
  const selflessScreenMod = clamp((tr.selflessness - 68) * 0.14, -5, 5);

  // Competitiveness clutch modifier (applied in crunch time)
  const clutchCompMod = clamp((tr.competitiveness - 68) * 0.00095, -0.025, 0.030);

  // Temperament technical & flagrant risk
  const techProbPerPoss = tr.temperament >= 70
    ? 0.00018 + Math.pow((tr.temperament - 68) / 31, 2.0) * 0.0017
    : 0.00004;

  // Morale & chemistry performance bump (subtle so NBA averages stay authentic)
  const moraleMod = clamp(((player.morale ?? 80) - 75) * 0.00035, -0.014, 0.009);
  const chem = teamCulture?.chemistry ?? team?.chemistry ?? 75;
  const fam = team?.schemeFamiliarity ?? 68;
  const chemEffMod = clamp((chem - 72) * 0.00038 + (fam - 70) * 0.00028, -0.018, 0.018);
  const chemTovMod = clamp((72 - chem) * 0.00042 + (70 - fam) * 0.00032, -0.015, 0.018);

  return {
    tr,
    effWork,
    effProf,
    effRes,
    effCoach,
    contractEffMod,
    contractUsageMod,
    egoUsageMod,
    selflessPassMod,
    selflessHelpMod,
    selflessScreenMod,
    clutchCompMod,
    techProbPerPoss,
    moraleMod,
    chemEffMod,
    chemTovMod,
  };
}

// Reveal a hidden trait on a player and record the character event on player + league wire
export function revealPlayerTrait(league, player, traitKey, { title, text, impact = 'info', forceNews = false } = {}) {
  if (!player || !PERSONALITY_TRAITS[traitKey]) return false;
  ensurePlayerPersonality(player, league?.seasonYear || 2026);
  const wasHidden = !player.revealedTraits[traitKey];
  const day = league?.currentDay || 1;
  const season = league?.seasonYear || 2026;

  if (wasHidden) {
    player.revealedTraits[traitKey] = {
      day,
      season,
      source: title || 'Locker-Room Event',
    };
  }

  const evt = {
    id: `pe_${day}_${traitKey}_${Math.random().toString(36).slice(2, 6)}`,
    day,
    season,
    traitKey,
    traitLabel: PERSONALITY_TRAITS[traitKey].label,
    traitVal: player.personality[traitKey],
    newlyRevealed: wasHidden,
    title: title || PERSONALITY_TRAITS[traitKey].label,
    text,
    impact, // 'positive' | 'negative' | 'info'
  };

  player.personalityEvents.unshift(evt);
  if (player.personalityEvents.length > 24) player.personalityEvents.pop();

  if (league) {
    const userIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
    const isUserTeam = userIds.includes(player.teamId);
    if (isUserTeam || forceNews || (wasHidden && player.ovr >= 85)) {
      league.news = league.news || [];
      league.news.unshift({
        id: `nw_p_${day}_${Math.random().toString(36).slice(2, 7)}`,
        day,
        cat: 'Personality',
        playerId: player.id,
        teamId: player.teamId,
        traitKey,
        text: `${player.name} (${player.teamId || 'FA'}): ${text}${wasHidden ? ` [${PERSONALITY_TRAITS[traitKey].label} revealed: ${player.personality[traitKey]}]` : ''}`,
      });
      if (league.news.length > 55) league.news.pop();
    }
  }
  return wasHidden;
}

// Evaluate contextual personality events after games / daily ticks — reveals hidden traits organically!
export function runDailyPersonalityPulse(league, day) {
  if (!league || league.phase !== 'regular') return [];
  ensureLeaguePersonalities(league);

  const userIds = Array.isArray(league.userTeamIds) && league.userTeamIds.length ? league.userTeamIds : [league.userTeamId];
  const firedEvents = [];

  // Recompute chemistry & tick scheme familiarity for teams that played recently
  const teamRosterMap = new Map();
  for (const t of league.teams) teamRosterMap.set(t.id, []);
  for (const p of league.players) {
    if (p.teamId && teamRosterMap.has(p.teamId)) teamRosterMap.get(p.teamId).push(p);
  }

  for (const t of league.teams) {
    const roster = teamRosterMap.get(t.id) || [];
    const culture = computeTeamCulture(t, roster);
    t.chemistry = culture.chemistry;
    // Gradually adjust morale toward healthy/toxic locker-room equilibrium
    for (const p of roster) {
      const tr = p.personality;
      // Market fit gentle drift
      const mGap = tr.marketAppetite - (t.market ?? 68);
      if (Math.abs(mGap) >= 34 && day % 10 === 0) {
        p.morale = clamp((p.morale ?? 80) - 0.8, 35, 100);
      } else if (Math.abs(mGap) <= 16 && day % 12 === 0) {
        p.morale = clamp((p.morale ?? 80) + 0.5, 35, 100);
      }
      // Bench role frustration for high-ego / low-roleAcceptance players
      if (!p.rotation?.isStarter && p.ovr >= 76 && tr.roleAcceptance <= 48 && day % 8 === 0) {
        p.morale = clamp((p.morale ?? 80) - 1.5, 32, 100);
      }
      // Clear trade demand if winning and morale rebounds
      if (p.tradeDemand && (p.morale ?? 60) >= 82 && (t.record?.wins || 0) > (t.record?.losses || 0)) {
        p.tradeDemand = false;
      }
    }
  }

  // Trigger 1-2 rich discovery events every 2-3 days (heavily biased toward user's controlled teams so the user learns their roster!)
  const candidateTeams = [
    ...league.teams.filter(t => userIds.includes(t.id)),
    ...league.teams.filter(t => !userIds.includes(t.id) && Math.random() < 0.08),
  ];

  for (const team of candidateTeams) {
    const isUser = userIds.includes(team.id);
    // ~24% chance per day on user team (roughly 1 discovery event every 4 days -> ~35-45 events per season!)
    if (Math.random() > (isUser ? 0.24 : 0.14)) continue;

    const roster = teamRosterMap.get(team.id) || [];
    if (!roster.length) continue;

    // Prefer players with unrevealed traits who actually get minutes
    const pool = roster
      .filter(p => (p.rotation?.targetMin ?? 0) >= 8 || p.ovr >= 73)
      .sort((a, b) => {
        const hidA = ALL_TRAIT_KEYS.length - Object.keys(a.revealedTraits || {}).length;
        const hidB = ALL_TRAIT_KEYS.length - Object.keys(b.revealedTraits || {}).length;
        return (hidB + Math.random() * 4) - (hidA + Math.random() * 4);
      });
    const p = pool[0];
    if (!p) continue;

    const tr = p.personality;
    const unrevealed = ALL_TRAIT_KEYS.filter(k => !p.revealedTraits?.[k]);
    if (!unrevealed.length && Math.random() < 0.7) continue;

    const gp = (team.record?.wins || 0) + (team.record?.losses || 0);
    const winPct = gp > 0 ? team.record.wins / gp : 0.5;
    const losingStreak = -(team.record?.streak || 0);
    const isBigMarket = (team.market ?? 68) >= 78;
    const isSmallMarket = (team.market ?? 68) <= 60;

    // Score candidate events based on current context & trait extremity
    const eventOptions = [];

    // 1. Work Ethic
    if (tr.workEthic >= 78) {
      eventOptions.push({
        key: 'workEthic', weight: 1.4,
        run: () => {
          p.morale = clamp((p.morale ?? 80) + 3, 35, 100);
          return revealPlayerTrait(league, p, 'workEthic', {
            title: 'First In, Last Out',
            text: `spotted putting up 500 extra shots at 5:30 AM before shootaround — coaches rave about his work ethic.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.workEthic <= 46) {
      eventOptions.push({
        key: 'workEthic', weight: 1.5,
        run: () => {
          return revealPlayerTrait(league, p, 'workEthic', {
            title: 'Light Practice Intensity',
            text: `coaches quietly note he's been coasting through skill workouts and skipping optional reps.`,
            impact: 'negative',
          });
        },
      });
    }

    // 2. Coachability
    if (tr.coachability >= 80) {
      eventOptions.push({
        key: 'coachability', weight: 1.3,
        run: () => {
          team.schemeFamiliarity = clamp((team.schemeFamiliarity ?? 68) + 2, 20, 100);
          return revealPlayerTrait(league, p, 'coachability', {
            title: 'Film Room Sponge',
            text: `absorbed every tweak from Coach ${team.coach?.name || 'staff'} in film study, sharpening team execution.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.coachability <= 48) {
      eventOptions.push({
        key: 'coachability', weight: 1.5,
        run: () => {
          team.schemeFamiliarity = clamp((team.schemeFamiliarity ?? 68) - 2, 20, 100);
          return revealPlayerTrait(league, p, 'coachability', {
            title: 'Waved Off the Play Call',
            text: `visibly brushed off a late-game set from the bench, raising concerns about coachability.`,
            impact: 'negative',
          });
        },
      });
    }

    // 3. Professionalism
    if (tr.professionalism >= 82) {
      eventOptions.push({
        key: 'professionalism', weight: 1.2,
        run: () => {
          p.fatigue = Math.max(0, (p.fatigue || 0) - 8);
          return revealPlayerTrait(league, p, 'professionalism', {
            title: "Pro's Pro Routine",
            text: `body-care, conditioning, and recovery habits have set the standard for the entire locker room.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.professionalism <= 48) {
      eventOptions.push({
        key: 'professionalism', weight: 1.7,
        run: () => {
          p.morale = clamp((p.morale ?? 80) - 4, 30, 100);
          p.form = Math.min(p.form || 0, -0.35);
          p.formGamesLeft = Math.max(p.formGamesLeft || 0, 2);
          return revealPlayerTrait(league, p, 'professionalism', {
            title: 'Late to Shootaround',
            text: `arrived late to morning shootaround after a late night out on the road trip — conditioning under scrutiny.`,
            impact: 'negative',
          });
        },
      });
    }

    // 4. Resilience
    if (tr.resilience >= 80 && ((p.form || 0) < -0.15 || p.injury)) {
      eventOptions.push({
        key: 'resilience', weight: 2.2,
        run: () => {
          p.form = Math.max(0, (p.form || 0) + 0.55);
          p.formGamesLeft = 0;
          return revealPlayerTrait(league, p, 'resilience', {
            title: 'Bounced Right Back',
            text: `shrugged off recent adversity with poised work in practice, shaking off his cold spell fast.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.resilience <= 46 && ((p.form || 0) < -0.15 || losingStreak >= 2)) {
      eventOptions.push({
        key: 'resilience', weight: 2.0,
        run: () => {
          p.morale = clamp((p.morale ?? 80) - 5, 30, 100);
          return revealPlayerTrait(league, p, 'resilience', {
            title: 'Pressing Through Slump',
            text: `looks visibly rattled by recent struggles and is slow to regain confidence.`,
            impact: 'negative',
          });
        },
      });
    }

    // 5. Basketball IQ
    if (tr.bballIq >= 84) {
      eventOptions.push({
        key: 'bballIq', weight: 1.4,
        run: () => {
          team.schemeFamiliarity = clamp((team.schemeFamiliarity ?? 68) + 2.5, 20, 100);
          return revealPlayerTrait(league, p, 'bballIq', {
            title: 'Coach on the Floor',
            text: `called out the opponent's ATO plays before they unfolded — elite Basketball IQ accelerating scheme mastery.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.bballIq <= 50) {
      eventOptions.push({
        key: 'bballIq', weight: 1.3,
        run: () => {
          return revealPlayerTrait(league, p, 'bballIq', {
            title: 'Missed Defensive Rotations',
            text: `film session highlighted recurring mental lapses learning the defensive coverage.`,
            impact: 'negative',
          });
        },
      });
    }

    // 6. Ego
    if (tr.ego >= 78) {
      eventOptions.push({
        key: 'ego', weight: 1.6,
        run: () => {
          p.morale = clamp((p.morale ?? 80) - 3, 32, 100);
          return revealPlayerTrait(league, p, 'ego', {
            title: 'Wants More Touches',
            text: `told reporters he feels the offense is at its best when the ball runs through him down the stretch.`,
            impact: 'negative',
          });
        },
      });
    } else if (tr.ego <= 38) {
      eventOptions.push({
        key: 'ego', weight: 1.3,
        run: () => {
          p.morale = clamp((p.morale ?? 80) + 4, 35, 100);
          return revealPlayerTrait(league, p, 'ego', {
            title: 'Zero-Ego Mentality',
            text: `brushed off questions about shot volume — "Couldn't care less who leads in scoring if we win."`,
            impact: 'positive',
          });
        },
      });
    }

    // 7. Role Acceptance
    if (!p.rotation?.isStarter && tr.roleAcceptance <= 48 && p.ovr >= 74) {
      eventOptions.push({
        key: 'roleAcceptance', weight: 2.3,
        run: () => {
          p.morale = clamp((p.morale ?? 80) - 7, 28, 100);
          return revealPlayerTrait(league, p, 'roleAcceptance', {
            title: 'Frustrated Off the Bench',
            text: `believes he's a starter in this league and is growing restless with his reserve role.`,
            impact: 'negative',
          });
        },
      });
    } else if (tr.roleAcceptance >= 82) {
      eventOptions.push({
        key: 'roleAcceptance', weight: 1.3,
        run: () => {
          return revealPlayerTrait(league, p, 'roleAcceptance', {
            title: 'Embraced His Role',
            text: `praised by teammates for accepting whatever minutes or role the lineup needs without complaint.`,
            impact: 'positive',
          });
        },
      });
    }

    // 8. Competitiveness
    if (tr.competitiveness >= 84) {
      eventOptions.push({
        key: 'competitiveness', weight: losingStreak >= 3 ? 2.2 : 1.3,
        run: () => {
          if (losingStreak >= 3) {
            return revealPlayerTrait(league, p, 'competitiveness', {
              title: 'Heated Practice Scrimmage',
              text: `barked at teammates during a chippy scrimmage — his relentless fire is lighting a spark, with some friction.`,
              impact: 'info',
            });
          }
          return revealPlayerTrait(league, p, 'competitiveness', {
            title: 'Obsessed With Winning',
            text: `stayed furious after a narrow loss, demanding higher fourth-quarter intensity from everyone.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.competitiveness <= 48) {
      eventOptions.push({
        key: 'competitiveness', weight: 1.3,
        run: () => {
          return revealPlayerTrait(league, p, 'competitiveness', {
            title: 'Questioned Motor',
            text: `scouts noted passive body language when the game tightened in the fourth quarter.`,
            impact: 'negative',
          });
        },
      });
    }

    // 9. Money Motivation
    if (tr.moneyMotivation >= 74 && (p.contract?.yearsLeft ?? 2) === 1) {
      eventOptions.push({
        key: 'moneyMotivation', weight: 2.4,
        run: () => {
          p.form = Math.max(p.form || 0, 0.50);
          p.formGamesLeft = Math.max(p.formGamesLeft || 0, 5);
          return revealPlayerTrait(league, p, 'moneyMotivation', {
            title: 'Contract-Year Surge',
            text: `playing with unmistakable urgency heading into free agency — clearly eyeing a massive payday.`,
            impact: 'info',
          });
        },
      });
    } else if (tr.moneyMotivation >= 76 && (p.contract?.yearsLeft ?? 1) >= 4 && (p.contract?.salary ?? 0) >= 24 && tr.workEthic < 74) {
      eventOptions.push({
        key: 'moneyMotivation', weight: 2.0,
        run: () => {
          return revealPlayerTrait(league, p, 'moneyMotivation', {
            title: 'Post-Payday Dip',
            text: `edge has noticeably cooled since locking in his big long-term contract.`,
            impact: 'negative',
          });
        },
      });
    } else if (tr.moneyMotivation <= 44) {
      eventOptions.push({
        key: 'moneyMotivation', weight: 1.2,
        run: () => {
          return revealPlayerTrait(league, p, 'moneyMotivation', {
            title: 'Team-Friendly Outlook',
            text: `hinted he cares far more about chasing rings than squeezing every last dollar on his next contract.`,
            impact: 'positive',
          });
        },
      });
    }

    // 10. Loyalty (can trigger Trade Demand if low loyalty + losing/unhappy!)
    if (tr.loyalty <= 46 && ((gp >= 15 && winPct < 0.42) || (p.morale ?? 80) < 58)) {
      eventOptions.push({
        key: 'loyalty', weight: 2.4,
        run: () => {
          p.tradeDemand = true;
          p.morale = clamp((p.morale ?? 65) - 10, 25, 100);
          return revealPlayerTrait(league, p, 'loyalty', {
            title: 'Trade Demand Rumblings!',
            text: `his camp quietly signaled openness to a change of scenery — requesting a trade if the team doesn't turn it around.`,
            impact: 'negative',
            forceNews: true,
          });
        },
      });
    } else if (tr.loyalty >= 82) {
      eventOptions.push({
        key: 'loyalty', weight: 1.3,
        run: () => {
          p.morale = clamp((p.morale ?? 80) + 4, 35, 100);
          return revealPlayerTrait(league, p, 'loyalty', {
            title: 'Loyal to the Franchise',
            text: `shut down trade chatter publicly — "I want to build something lasting right here in ${team.city}."`,
            impact: 'positive',
          });
        },
      });
    }

    // 11. Leadership
    if (tr.leadership >= 82) {
      eventOptions.push({
        key: 'leadership', weight: 1.6,
        run: () => {
          roster.forEach(m => { m.morale = clamp((m.morale ?? 80) + 3, 35, 100); });
          return revealPlayerTrait(league, p, 'leadership', {
            title: 'Locker-Room Pillar',
            text: `organized a players-only film dinner that energized the young core and lifted team chemistry.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.leadership <= 44) {
      eventOptions.push({
        key: 'leadership', weight: 1.5,
        run: () => {
          roster.forEach(m => { if (m.id !== p.id) m.morale = clamp((m.morale ?? 80) - 2, 35, 100); });
          return revealPlayerTrait(league, p, 'leadership', {
            title: 'Locker-Room Tension',
            text: `pointing fingers on the bench during timeouts has quietly worn on teammates.`,
            impact: 'negative',
          });
        },
      });
    }

    // 12. Temperament (can cause suspension if extreme!)
    if (tr.temperament >= 84 && !p.suspension && !p.injury && Math.random() < 0.35) {
      eventOptions.push({
        key: 'temperament', weight: 2.0,
        run: () => {
          const games = tr.temperament >= 92 ? 2 : 1;
          p.suspension = { gamesLeft: games, reason: 'On-Court Altercation / Tech Accumulation' };
          return revealPlayerTrait(league, p, 'temperament', {
            title: `Suspended ${games} Game${games > 1 ? 's' : ''}!`,
            text: `hit with a ${games}-game league suspension after boiling over in a heated confrontation.`,
            impact: 'negative',
            forceNews: true,
          });
        },
      });
    } else if (tr.temperament >= 74) {
      eventOptions.push({
        key: 'temperament', weight: 1.5,
        run: () => {
          return revealPlayerTrait(league, p, 'temperament', {
            title: 'Fiery Fuse',
            text: `drew a costly technical foul jawing at officials — teammates had to pull him back.`,
            impact: 'negative',
          });
        },
      });
    } else if (tr.temperament <= 28) {
      eventOptions.push({
        key: 'temperament', weight: 1.2,
        run: () => {
          return revealPlayerTrait(league, p, 'temperament', {
            title: 'Ice-Cold Composure',
            text: `barely blinked after taking a hard foul and calmly sank both free throws.`,
            impact: 'positive',
          });
        },
      });
    }

    // 13. Selflessness
    if (tr.selflessness >= 84) {
      eventOptions.push({
        key: 'selflessness', weight: 1.4,
        run: () => {
          return revealPlayerTrait(league, p, 'selflessness', {
            title: 'Extra-Pass Connector',
            text: `constantly setting bruising off-ball screens and making the extra pass to open teammates.`,
            impact: 'positive',
          });
        },
      });
    } else if (tr.selflessness <= 46) {
      eventOptions.push({
        key: 'selflessness', weight: 1.5,
        run: () => {
          return revealPlayerTrait(league, p, 'selflessness', {
            title: 'Ball-Stopping Stretches',
            text: `teammates noticed possessions stalling when he hunts tough iso looks over open cutters.`,
            impact: 'negative',
          });
        },
      });
    }

    // 14. Media Sensitivity
    if (tr.mediaSensitivity >= 72) {
      eventOptions.push({
        key: 'mediaSensitivity', weight: 1.6,
        run: () => {
          p.morale = clamp((p.morale ?? 80) - 4, 32, 100);
          if (Math.random() < 0.45) {
            p.form = Math.min(p.form || 0, -0.35);
            p.formGamesLeft = Math.max(p.formGamesLeft || 0, 3);
          }
          return revealPlayerTrait(league, p, 'mediaSensitivity', {
            title: 'Rattled by Social Media',
            text: `got drawn into back-and-forth chatter over harsh headlines — noise appears to be getting under his skin.`,
            impact: 'negative',
          });
        },
      });
    } else if (tr.mediaSensitivity <= 28) {
      eventOptions.push({
        key: 'mediaSensitivity', weight: 1.2,
        run: () => {
          return revealPlayerTrait(league, p, 'mediaSensitivity', {
            title: 'Unfazed by the Noise',
            text: `laughed off critical headlines in postgame media — completely immune to outside pressure.`,
            impact: 'positive',
          });
        },
      });
    }

    // 15. Market Appetite
    if (tr.marketAppetite >= 76) {
      eventOptions.push({
        key: 'marketAppetite', weight: 1.4,
        run: () => {
          if (isBigMarket) {
            p.morale = clamp((p.morale ?? 80) + 5, 35, 100);
            return revealPlayerTrait(league, p, 'marketAppetite', {
              title: 'Loves the Big-City Stage',
              text: `is thriving under the bright lights and endorsement buzz in ${team.city}.`,
              impact: 'positive',
            });
          }
          if (isSmallMarket) {
            p.morale = clamp((p.morale ?? 80) - 4, 32, 100);
            return revealPlayerTrait(league, p, 'marketAppetite', {
              title: 'Craves a Bigger Spotlight',
              text: `admitted in a podcast interview he misses big-city energy and national TV exposure.`,
              impact: 'negative',
            });
          }
          return revealPlayerTrait(league, p, 'marketAppetite', {
            title: 'Eyes on the Big Stage',
            text: `clearly enjoys national TV marquee matchups and big-market attention.`,
            impact: 'info',
          });
        },
      });
    } else if (tr.marketAppetite <= 40) {
      eventOptions.push({
        key: 'marketAppetite', weight: 1.3,
        run: () => {
          if (isSmallMarket) {
            p.morale = clamp((p.morale ?? 80) + 5, 35, 100);
            return revealPlayerTrait(league, p, 'marketAppetite', {
              title: 'Small-Market Homebody',
              text: `loves the quiet focus and tight-knit community in ${team.city} — zero interest in big-city drama.`,
              impact: 'positive',
            });
          }
          return revealPlayerTrait(league, p, 'marketAppetite', {
            title: 'Prefers Quiet Focus',
            text: `prefers staying out of the media circus and keeping his head down on basketball.`,
            impact: 'info',
          });
        },
      });
    }

    // Prioritize events that reveal a still-hidden trait!
    const preferred = eventOptions.filter(e => !p.revealedTraits?.[e.key]);
    const pickPool = preferred.length > 0 ? preferred : eventOptions;
    if (!pickPool.length) continue;

    const totalW = pickPool.reduce((s, e) => s + e.weight, 0);
    let r = Math.random() * totalW;
    let chosen = pickPool[0];
    for (const opt of pickPool) {
      r -= opt.weight;
      if (r <= 0) { chosen = opt; break; }
    }
    chosen.run();
    firedEvents.push({ playerId: p.id, teamId: team.id, traitKey: chosen.key });
  }

  return firedEvents;
}
