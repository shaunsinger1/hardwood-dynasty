// Core league constants, salary cap rules, schemes, and 30 fictional NBA-style franchises

export const CAP = {
  SALARY_CAP: 164.961,   // Official 2026-27 NBA Salary Cap ($M)
  LUXURY_TAX: 200.428,
  FIRST_APRON: 209.015,
  SECOND_APRON: 221.686,
  MLE: 15.044,           // Non-taxpayer MLE (taxpayer $6.064M, room $9.366M)
  MIN_SALARY: 1.36,      // 2026-27 rookie minimum ($1.358M)
  MAX_SALARY: 63.0,      // Accommodates top 2026-27 cap hit ($62.59M)
  ROSTER_MIN: 12,
  ROSTER_MAX: 15,
};

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

// Weighted NBA-style lottery odds for seeds 1..14 (out of 1000 combinations)
export const LOTTERY_ODDS = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5];

export const DEFAULT_GAMEPLAN = {
  pace: 58,           // 0..100 (slow grind -> seven seconds)
  threeRate: 56,      // 0..100 (inside heavy -> modern 3pt barrage)
  ballMovement: 58,   // 0..100 (iso heavy -> motion offense)
  postFocus: 35,      // 0..100
  rimAttack: 55,      // 0..100
  defPressure: 55,    // 0..100 (conservative -> full court pressure / fouls)
  helpDefense: 58,    // 0..100 (stay home -> pack the paint)
  switchRate: 52,     // 0..100 (drop coverage -> switch everything)
  transitionPush: 55, // 0..100
  benchDepth: 55,     // 0..100 (tight playoff rotation -> deep 10-man)
  adaptiveAI: true,   // Automatically adjusts against opponent trends
  forceWeakHand: false, // Shade scorers onto their off-hand (beats one-handed players)
  offScheme: 'Five-Out Motion',
  defScheme: 'Switch & Help',
};

export const OFF_SCHEMES = {
  'Five-Out Motion': { pace: 64, threeRate: 74, ballMovement: 76, postFocus: 16, rimAttack: 56, transitionPush: 60 },
  'Pace & Space': { pace: 78, threeRate: 70, ballMovement: 62, postFocus: 20, rimAttack: 60, transitionPush: 82 },
  'Spread Pick & Roll': { pace: 56, threeRate: 56, ballMovement: 50, postFocus: 30, rimAttack: 74, transitionPush: 52 },
  'Triangle & Post': { pace: 40, threeRate: 30, ballMovement: 68, postFocus: 78, rimAttack: 46, transitionPush: 34 },
  'Iso Star Ball': { pace: 46, threeRate: 48, ballMovement: 26, postFocus: 42, rimAttack: 66, transitionPush: 42 },
  'Grit & Paint': { pace: 38, threeRate: 24, ballMovement: 46, postFocus: 68, rimAttack: 78, transitionPush: 36 },
};

export const DEF_SCHEMES = {
  'Switch & Help': { defPressure: 58, helpDefense: 62, switchRate: 82 },
  'Drop Coverage': { defPressure: 44, helpDefense: 74, switchRate: 18 },
  'Full-Court Press': { defPressure: 86, helpDefense: 54, switchRate: 62 },
  'Pack the Paint': { defPressure: 38, helpDefense: 88, switchRate: 34 },
  'Perimeter Lock': { defPressure: 76, helpDefense: 36, switchRate: 70 },
  'Hybrid Zone': { defPressure: 48, helpDefense: 82, switchRate: 44 },
};

export const TRAINING_FOCUS = [
  'Balanced',
  '3-Point Shooting',
  'Slash & Finish',
  'Playmaking',
  'Perimeter Defense',
  'Rim Protection',
  'Physical Conditioning',
];

export const BADGE_DEFS = {
  'Deep Range': { cat: 'OFF', desc: 'Boosts 3PT efficiency & extends range' },
  'Posterizer': { cat: 'OFF', desc: 'Higher finishing & foul draw at the rim' },
  'Floor General': { cat: 'OFF', desc: 'Elevates teammate shot quality & lowers TOVs' },
  'Mid-Range Maestro': { cat: 'OFF', desc: 'Deadly pull-up & turnaround jumper touch' },
  'Shot Creator': { cat: 'OFF', desc: 'Excels off the dribble and in late clock iso' },
  'Lob Threat': { cat: 'OFF', desc: 'Elite roll-man finishing around the basket' },
  'Clamps': { cat: 'DEF', desc: 'Shuts down perimeter drives & pull-ups' },
  'Rim Protector': { cat: 'DEF', desc: 'Alters shots inside and generates blocks' },
  'Glass Cleaner': { cat: 'DEF', desc: 'Dominates both offensive & defensive boards' },
  'Ball Hawk': { cat: 'DEF', desc: 'Reads passing lanes for transition steals' },
  'Iron Man': { cat: 'PHY', desc: 'Superior stamina and lower injury risk' },
  'Clutch Gene': { cat: 'MEN', desc: 'Rises in the final 4 minutes of close games' },
};

// 30 unlicensed parody franchises inspired by Roger Clemens NES Baseball naming
export const TEAM_TEMPLATES = [
  // EASTERN - Atlantic
  { id: 'BOS', city: 'Boston', name: 'Clovers', abbr: 'BOS', conf: 'East', div: 'Atlantic', primary: '#176B44', secondary: '#E8C56C', text: '#FFFFFF', market: 86, arena: 'Emerald Garden', tier: 'contender' },
  { id: 'NYC', city: 'New York', name: 'Bockers', abbr: 'NYC', conf: 'East', div: 'Atlantic', primary: '#1E4E8C', secondary: '#F0712B', text: '#FFFFFF', market: 98, arena: 'Midtown Forum', tier: 'playoff' },
  { id: 'BKN', city: 'Brooklyn', name: 'Swish', abbr: 'BKN', conf: 'East', div: 'Atlantic', primary: '#262930', secondary: '#D5D9E0', text: '#FFFFFF', market: 90, arena: 'Borough Pavilion', tier: 'rebuild' },
  { id: 'PHI', city: 'Philadelphia', name: 'Bells', abbr: 'PHI', conf: 'East', div: 'Atlantic', primary: '#194B96', secondary: '#D93848', text: '#FFFFFF', market: 82, arena: 'Liberty Center', tier: 'contender' },
  { id: 'TOR', city: 'Toronto', name: 'Talons', abbr: 'TOR', conf: 'East', div: 'Atlantic', primary: '#B82538', secondary: '#D4D7DC', text: '#FFFFFF', market: 78, arena: 'Bayfront Arena', tier: 'bubble' },

  // EASTERN - Central
  { id: 'MIL', city: 'Milwaukee', name: 'Stags', abbr: 'MIL', conf: 'East', div: 'Central', primary: '#1A4F33', secondary: '#E2CFA3', text: '#FFFFFF', market: 56, arena: 'Great Lakes Dome', tier: 'rebuild' },
  { id: 'CLE', city: 'Cleveland', name: 'Sabers', abbr: 'CLE', conf: 'East', div: 'Central', primary: '#7A1E32', secondary: '#E4B14B', text: '#FFFFFF', market: 60, arena: 'Cuyahoga Fieldhouse', tier: 'bubble' },
  { id: 'CHI', city: 'Chicago', name: 'Toros', abbr: 'CHI', conf: 'East', div: 'Central', primary: '#C42336', secondary: '#1B1D22', text: '#FFFFFF', market: 88, arena: 'Lakefront Center', tier: 'bubble' },
  { id: 'IND', city: 'Indiana', name: 'Striders', abbr: 'IND', conf: 'East', div: 'Central', primary: '#1A3566', secondary: '#F0BC3E', text: '#FFFFFF', market: 54, arena: 'Crossroads Fieldhouse', tier: 'bubble' },
  { id: 'DET', city: 'Detroit', name: 'Engines', abbr: 'DET', conf: 'East', div: 'Central', primary: '#1E468A', secondary: '#CE3443', text: '#FFFFFF', market: 62, arena: 'Motor City Arena', tier: 'playoff' },

  // EASTERN - Southeast
  { id: 'MIA', city: 'Miami', name: 'Sizzle', abbr: 'MIA', conf: 'East', div: 'Southeast', primary: '#9C1F38', secondary: '#F2A93B', text: '#FFFFFF', market: 80, arena: 'Biscayne Arena', tier: 'contender' },
  { id: 'ORL', city: 'Orlando', name: 'Mystics', abbr: 'ORL', conf: 'East', div: 'Southeast', primary: '#1A62AC', secondary: '#C4CED9', text: '#FFFFFF', market: 64, arena: 'Sunburst Center', tier: 'playoff' },
  { id: 'ATL', city: 'Atlanta', name: 'Condors', abbr: 'ATL', conf: 'East', div: 'Southeast', primary: '#C9303B', secondary: '#E8C547', text: '#FFFFFF', market: 76, arena: 'Peachtree Dome', tier: 'playoff' },
  { id: 'CHA', city: 'Charlotte', name: 'Buzz', abbr: 'CHA', conf: 'East', div: 'Southeast', primary: '#1D6B7D', secondary: '#C7D3DB', text: '#FFFFFF', market: 52, arena: 'Queen City Court', tier: 'bubble' },
  { id: 'WAS', city: 'Washington', name: 'Warlocks', abbr: 'WAS', conf: 'East', div: 'Southeast', primary: '#1B345E', secondary: '#CC3346', text: '#FFFFFF', market: 74, arena: 'Capitol Pavilion', tier: 'rebuild' },

  // WESTERN - Northwest
  { id: 'DEN', city: 'Denver', name: 'Carats', abbr: 'DEN', conf: 'West', div: 'Northwest', primary: '#1B2D52', secondary: '#EAB948', text: '#FFFFFF', market: 68, arena: 'Mile High Arena', tier: 'playoff' },
  { id: 'OKC', city: 'Oklahoma City', name: 'Lightning', abbr: 'OKC', conf: 'West', div: 'Northwest', primary: '#1D66A8', secondary: '#EB6D2D', text: '#FFFFFF', market: 48, arena: 'Prairie Center', tier: 'playoff' },
  { id: 'MIN', city: 'Minnesota', name: 'Howl', abbr: 'MIN', conf: 'West', div: 'Northwest', primary: '#1C365E', secondary: '#5FA868', text: '#FFFFFF', market: 62, arena: 'Twin Cities Arena', tier: 'contender' },
  { id: 'POR', city: 'Portland', name: 'Pioneers', abbr: 'POR', conf: 'West', div: 'Northwest', primary: '#C82D37', secondary: '#1F2229', text: '#FFFFFF', market: 58, arena: 'Rosewood Garden', tier: 'playoff' },
  { id: 'UTA', city: 'Utah', name: 'Brass', abbr: 'UTA', conf: 'West', div: 'Northwest', primary: '#1F3A60', secondary: '#D9AE43', text: '#FFFFFF', market: 50, arena: 'Wasatch Arena', tier: 'rebuild' },

  // WESTERN - Pacific
  { id: 'LAL', city: 'Los Angeles', name: 'Ponds', abbr: 'LAL', conf: 'West', div: 'Pacific', primary: '#C88D2B', secondary: '#1B2434', text: '#111111', market: 99, arena: 'Pacific Spotlight', tier: 'contender' },
  { id: 'LAC', city: 'Los Angeles', name: 'Sails', abbr: 'LAC', conf: 'West', div: 'Pacific', primary: '#1E3C6E', secondary: '#D93B47', text: '#FFFFFF', market: 92, arena: 'Intuit Pier', tier: 'rebuild' },
  { id: 'GSW', city: 'Golden Bay', name: 'Splash', abbr: 'GSW', conf: 'West', div: 'Pacific', primary: '#1E52A8', secondary: '#F2BE36', text: '#FFFFFF', market: 94, arena: 'Golden Span Arena', tier: 'playoff' },
  { id: 'PHX', city: 'Phoenix', name: 'Flares', abbr: 'PHX', conf: 'West', div: 'Pacific', primary: '#C85525', secondary: '#EAB44B', text: '#FFFFFF', market: 76, arena: 'Desert Dome', tier: 'bubble' },
  { id: 'SAC', city: 'Sacramento', name: 'Crowns', abbr: 'SAC', conf: 'West', div: 'Pacific', primary: '#2F3647', secondary: '#D7A348', text: '#FFFFFF', market: 56, arena: 'Valley Center', tier: 'rebuild' },

  // WESTERN - Southwest
  { id: 'DAL', city: 'Dallas', name: 'Mustangs', abbr: 'DAL', conf: 'West', div: 'Southwest', primary: '#16569B', secondary: '#BCC6D1', text: '#FFFFFF', market: 84, arena: 'Lone Star Forum', tier: 'playoff' },
  { id: 'HOU', city: 'Houston', name: 'Boosters', abbr: 'HOU', conf: 'West', div: 'Southwest', primary: '#BA2536', secondary: '#D8DCE2', text: '#FFFFFF', market: 86, arena: 'Spaceport Center', tier: 'contender' },
  { id: 'MEM', city: 'Memphis', name: 'Kodiaks', abbr: 'MEM', conf: 'West', div: 'Southwest', primary: '#2F4F73', secondary: '#E6B74E', text: '#FFFFFF', market: 46, arena: 'Beale Street Dome', tier: 'contender' },
  { id: 'NOP', city: 'New Orleans', name: 'Gulls', abbr: 'NOP', conf: 'West', div: 'Southwest', primary: '#1D3354', secondary: '#C89B45', text: '#FFFFFF', market: 52, arena: 'Bayou Pavilion', tier: 'rebuild' },
  { id: 'SAS', city: 'San Antonio', name: 'Rowels', abbr: 'SAS', conf: 'West', div: 'Southwest', primary: '#272C33', secondary: '#C8CFD9', text: '#FFFFFF', market: 58, arena: 'Alamo Arena', tier: 'contender' },
];

export const COACH_NAMES = [
  'Marcus Vance', 'David Holloway', 'Rick Callahan', 'Terrence Brooks', 'Elena Morales',
  'Steve Kowalski', 'Andre Pierce', 'Greg Lindholm', 'Kenji Takahashi', 'Carlos Mendez',
  'Jason Whitaker', 'Darryl Freeman', 'Thomas Lindner', 'Ray Mercer', 'Nate Sullivan',
  'Paulino Cruz', 'Victor Okafor', 'Brian Donovan', 'Craig Halvorsen', 'Derrick Patton',
  'Trevor Banks', 'Owen Gallagher', 'Samir Patel', 'Hector Navarro', 'Benji Foster',
  'Keith Thornton', 'Lukas Petrov', 'Mitch Albright', 'Jordan Ellis', 'Gabe Romero',
];

export const HEADLINES_FLAVOR = [
  'scouts buzzing over explosive transition efficiency',
  'front office weighing deadline upgrades on the wing',
  'locker room chemistry surging after home win streak',
  'coaching staff dialing up small-ball lineups down the stretch',
  'analytical shift toward corner threes paying off early',
];

export const COURT_DIMS = {
  // NBA court in feet: 94 x 50
  LENGTH: 94,
  WIDTH: 50,
  HOOP_X_LEFT: 5.25,
  HOOP_X_RIGHT: 88.75,
  HOOP_Y: 25,
  THREE_RADIUS: 23.75,
  CORNER_THREE_Y: 3.0, // 3ft from sideline
  KEY_LENGTH: 19,
  KEY_WIDTH: 16,
  RIM_RADIUS: 0.75,
};
