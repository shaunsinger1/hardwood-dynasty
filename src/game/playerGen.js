// Procedural player, draft class, and league generator

import { CAP, DEFAULT_GAMEPLAN, OFF_SCHEMES, DEF_SCHEMES, TEAM_TEMPLATES, COACH_NAMES, POSITIONS } from './constants.js';
import { PARODY_ROSTERS, PARODY_FREE_AGENTS, PARODY_PROSPECT_FIRSTS, PARODY_PROSPECT_LASTS } from './parodyRosters.js';
import { generatePersonality, generateInitialRevealedTraits, computeTeamCulture } from './personalityEngine.js';
import { generateRefereePool, REF_COUNT } from './refereeEngine.js';
import { ensureLeagueRivalries } from './heatRivalryEngine.js';
import { ensurePlayerInjuryData, ensureLeagueInjuryData } from './injuryEngine.js';
import { ensurePlayerLimbs } from './limbBiomechanics.js';
import { DEFAULT_INJURY_FREQUENCY } from './injuryConfig.js';

const FIRST_NAMES = [
  'Jalen', 'Marcus', 'Devin', 'Tyrese', 'Luka', 'Nikola', 'Shai', 'Anthony', 'Jayson', 'Jaylen',
  'Cade', 'Paolo', 'Victor', 'Chet', 'Ja', 'Donovan', 'Darius', 'Evan', 'Scottie', 'Franz',
  'Alperen', 'Zion', 'Brandon', 'Desmond', 'Mikal', 'OG', 'Bam', 'Derrick', 'DeMar', 'Khris',
  'LaMelo', 'Dejounte', 'Trae', 'Rudy', 'Karl', 'Domantas', 'DeAaron', 'Malik', 'Keegan', 'Jamal',
  'Aaron', 'Michael', 'Austin', 'Reaves', 'Immanuel', 'RJ', 'Jaden', 'Naz', 'Herb', 'Trey',
  'Coby', 'Ayo', 'Amen', 'Ausar', 'Scoot', 'Shaedon', 'Anfernee', 'Walker', 'Lauri', 'Keyonte',
  'Bilal', 'Deni', 'Jrue', 'Kristaps', 'Payton', 'Sam', 'Josh', 'Myles', 'Bennedict', 'Andrew',
  'Caleb', 'Jaime', 'Nikola', 'Duncan', 'Cole', 'Wendell', 'Jalen', 'Gabe', 'Cam', 'Nicolas',
  'Max', 'Tari', 'Jabari', 'Keldon', 'Devin', 'Jeremy', 'Tre', 'Stephon', 'Reed', 'Matas',
  'Isaiah', 'Noah', 'Caleb', 'Bryce', 'Kobe', 'Miles', 'Julian', 'Tyson', 'Nolan', 'Elias',
  'Andre', 'Mateo', 'Liam', 'Kai', 'Soren', 'Luka', 'Dario', 'Bojan', 'Goran', 'Milo',
];

const LAST_NAMES = [
  'Carter', 'Brooks', 'Hayes', 'Mitchell', 'Vance', 'Mercer', 'Thornton', 'Caldwell', 'Holloway', 'Sutton',
  'Sterling', 'Reeves', 'Benson', 'Dawson', 'Keller', 'Navarro', 'Okafor', 'Diallo', 'Mensah', 'Adeyemi',
  'Petrov', 'Novak', 'Kovacs', 'Bogdanov', 'Luka', 'Morales', 'Castillo', 'Herrera', 'Takahashi', 'Watanabe',
  'Lin', 'Park', 'Kim', 'Halvorsen', 'Lindholm', 'Bergstrom', 'Fontaine', 'Moreau', 'Boucher', 'Silva',
  'Santos', 'Ribeiro', 'Walker', 'Robinson', 'Harris', 'Coleman', 'Simmons', 'Foster', 'Powell', 'Sanders',
  'Price', 'Bennett', 'Wood', 'Barnes', 'Ross', 'Henderson', 'Jenkins', 'Perry', 'Butler', 'Long',
  'Patterson', 'Hughes', 'Washington', 'Russell', 'Griffin', 'Diaz', 'Hayes', 'Myers', 'Ford', 'Hamilton',
  'Graham', 'Sullivan', 'Wallace', 'Woods', 'Cole', 'West', 'Jordan', 'Owens', 'Reynolds', 'Fisher',
  'Ellis', 'Harrison', 'Gibson', 'McDonald', 'Cruz', 'Marshall', 'Ortiz', 'Gomez', 'Murray', 'Freeman',
  'Wells', 'Webb', 'Simpson', 'Stevens', 'Tucker', 'Porter', 'Hunter', 'Hicks', 'Crawford', 'Boyd',
  'Bridges', 'Garland', 'Mobley', 'Barnes', 'Wagner', 'Sengun', 'Bane', 'Maxey', 'Cunningham', 'Banchero',
];

const COLLEGES = [
  'Duke', 'Kentucky', 'Kansas', 'UNC', 'UCLA', 'Gonzaga', 'UConn', 'Villanova', 'Arizona', 'Michigan',
  'Texas', 'Indiana', 'Syracuse', 'Florida', 'Baylor', 'Houston', 'Auburn', 'Arkansas', 'Tennessee',
  'Overtime Elite', 'G League Ignite', 'France', 'Spain', 'Serbia', 'Australia', 'Canada', 'Germany',
];

let uidCounter = 1000;
export function nextId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function rand(min, max) {
  return min + Math.random() * (max - min);
}
export function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}
export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
export function gauss(mean = 0, std = 1) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + std * Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Compute overall rating weighted by position
export function calcOverall(attrs, pos) {
  const weights = {
    PG: { three: 0.11, mid: 0.07, layup: 0.10, close: 0.035, ft: 0.04, pass: 0.145, handle: 0.125, post: 0.01, offIQ: 0.08, firstStep: 0.045, shotCreation: 0.045, drawFoul: 0.03, screenSetting: 0.008, orb: 0.008, drb: 0.018, boxOut: 0.005, perimD: 0.04, poaD: 0.025, screenNav: 0.025, lateral: 0.015, hipFluidity: 0.01, intD: 0.008, rimContest: 0.005, helpDef: 0.012, defDiscipline: 0.015, steal: 0.025, block: 0.005, defIQ: 0.025, speed: 0.022, vert: 0.01, strength: 0.005, stamina: 0.005, hustle: 0.015 },
    SG: { three: 0.15, mid: 0.10, layup: 0.11, close: 0.035, ft: 0.045, pass: 0.065, handle: 0.085, post: 0.015, offIQ: 0.065, firstStep: 0.04, shotCreation: 0.05, drawFoul: 0.03, screenSetting: 0.012, orb: 0.008, drb: 0.025, boxOut: 0.008, perimD: 0.045, poaD: 0.025, screenNav: 0.025, lateral: 0.015, hipFluidity: 0.01, intD: 0.012, rimContest: 0.008, helpDef: 0.015, defDiscipline: 0.015, steal: 0.025, block: 0.01, defIQ: 0.035, speed: 0.022, vert: 0.015, strength: 0.01, stamina: 0.005, hustle: 0.015 },
    SF: { three: 0.12, mid: 0.08, layup: 0.10, close: 0.055, ft: 0.035, pass: 0.055, handle: 0.055, post: 0.035, offIQ: 0.06, firstStep: 0.035, shotCreation: 0.035, drawFoul: 0.025, screenSetting: 0.02, orb: 0.02, drb: 0.045, boxOut: 0.015, perimD: 0.045, poaD: 0.025, screenNav: 0.022, lateral: 0.015, hipFluidity: 0.01, intD: 0.035, rimContest: 0.018, helpDef: 0.025, defDiscipline: 0.02, steal: 0.022, block: 0.018, defIQ: 0.04, speed: 0.018, vert: 0.015, strength: 0.015, stamina: 0.005, hustle: 0.02 },
    PF: { three: 0.085, mid: 0.075, layup: 0.085, close: 0.09, ft: 0.03, pass: 0.04, handle: 0.03, post: 0.08, offIQ: 0.055, firstStep: 0.02, shotCreation: 0.02, drawFoul: 0.025, screenSetting: 0.045, orb: 0.045, drb: 0.07, boxOut: 0.03, perimD: 0.028, poaD: 0.01, screenNav: 0.01, lateral: 0.01, hipFluidity: 0.005, intD: 0.065, rimContest: 0.04, helpDef: 0.03, defDiscipline: 0.02, steal: 0.01, block: 0.035, defIQ: 0.04, speed: 0.01, vert: 0.01, strength: 0.02, stamina: 0.005, hustle: 0.02 },
    C:  { three: 0.045, mid: 0.045, layup: 0.075, close: 0.11, ft: 0.03, pass: 0.045, handle: 0.018, post: 0.095, offIQ: 0.045, firstStep: 0.01, shotCreation: 0.012, drawFoul: 0.025, screenSetting: 0.065, orb: 0.07, drb: 0.085, boxOut: 0.04, perimD: 0.015, poaD: 0.005, screenNav: 0.005, lateral: 0.005, hipFluidity: 0.005, intD: 0.085, rimContest: 0.06, helpDef: 0.03, defDiscipline: 0.022, steal: 0.005, block: 0.06, defIQ: 0.035, speed: 0.005, vert: 0.005, strength: 0.01, stamina: 0.005, hustle: 0.02 },
  };
  const w = weights[pos] || weights.SF;
  let sum = 0;
  let totalW = 0;
  for (const [k, wt] of Object.entries(w)) {
    sum += (attrs[k] ?? 60) * wt;
    totalW += wt;
  }
  const raw = sum / totalW;
  // Wide 0-100 disparity: MVP superstars 93-99, starters 76-88, bench 62-74, deep reserves 42-60
  return clamp(Math.round(raw * 1.26 - 15), 35, 99);
}

export function detectArchetype(attrs, pos) {
  const isBig = pos === 'PF' || pos === 'C';
  const isGuard = pos === 'PG' || pos === 'SG';
  if (attrs.three >= 84 && attrs.handle >= 82 && attrs.pass >= 78) return 'Shot-Creating Guard';
  if (attrs.pass >= 86 && attrs.offIQ >= 82) return isBig ? 'Point Center' : 'Floor General';
  if (attrs.three >= 85 && attrs.perimD >= 80) return '3-and-D Wing';
  if (attrs.three >= 84 && attrs.handle < 74) return isBig ? 'Stretch Big' : 'Sharpshooter';
  if (attrs.layup >= 85 && (attrs.firstStep ?? attrs.speed) >= 82 && isGuard) return 'Athletic Slasher';
  if (attrs.post >= 83 && attrs.close >= 84) return 'Post Scorer';
  if ((attrs.rimContest ?? attrs.intD) >= 84 && (attrs.intD >= 83 || attrs.block >= 83)) return 'Rim Protector';
  if (attrs.perimD >= 84 && (attrs.poaD ?? attrs.perimD) >= 82) return 'Perimeter Lockdown';
  if (attrs.drb >= 84 && attrs.orb >= 78) return 'Glass Cleaner';
  if (attrs.mid >= 82 && attrs.layup >= 78) return 'Two-Level Scorer';
  if (isBig && attrs.close >= 78 && attrs.intD >= 75) return 'Two-Way Big';
  if (isGuard && attrs.three >= 75 && attrs.pass >= 72) return 'Combo Guard';
  return isBig ? 'Energy Big' : isGuard ? 'Scoring Guard' : 'All-Around Wing';
}

export function deriveBadges(attrs, ovr) {
  const badges = [];
  if (attrs.three >= 83) badges.push('Deep Range');
  if (attrs.layup >= 84 && attrs.vert >= 78) badges.push('Posterizer');
  if (attrs.pass >= 83 && attrs.offIQ >= 78) badges.push('Floor General');
  if (attrs.mid >= 83) badges.push('Mid-Range Maestro');
  if ((attrs.shotCreation ?? attrs.handle) >= 82 && (attrs.three >= 79 || attrs.mid >= 80)) badges.push('Shot Creator');
  if (attrs.close >= 82 && attrs.vert >= 76 && attrs.strength >= 70) badges.push('Lob Threat');
  if (attrs.perimD >= 82 || (attrs.poaD ?? 0) >= 84) badges.push('Clamps');
  if (attrs.block >= 81 || attrs.intD >= 85 || (attrs.rimContest ?? 0) >= 85) badges.push('Rim Protector');
  if (attrs.drb >= 84 || attrs.orb >= 82 || (attrs.boxOut ?? 0) >= 84) badges.push('Glass Cleaner');
  if (attrs.steal >= 80 || (attrs.hustle ?? 0) >= 85) badges.push('Ball Hawk');
  if (attrs.stamina >= 86) badges.push('Iron Man');
  if (ovr >= 85 && attrs.offIQ >= 80) badges.push('Clutch Gene');
  return badges.slice(0, 5);
}

export function estimateFairSalary(ovr, age, potential = ovr) {
  // 2026-27 NBA curve ($164.96M cap): 95 OVR ~$57M, 88 ~$41M, 82 ~$25M, 76 ~$12M, 70 ~$3.8M
  const effective = ovr * 0.85 + Math.max(ovr, potential) * 0.15 * (age <= 24 ? 1 : 0.35);
  let sal;
  if (effective >= 90) sal = 44 + (effective - 90) * 3.1;
  else if (effective >= 84) sal = 26 + (effective - 84) * 3.0;
  else if (effective >= 78) sal = 12 + (effective - 78) * 2.3;
  else if (effective >= 72) sal = 3.8 + (effective - 72) * 1.3;
  else sal = CAP.MIN_SALARY + Math.max(0, effective - 65) * 0.28;
  if (age >= 34) sal *= 0.88;
  return Math.round(clamp(sal, CAP.MIN_SALARY, CAP.MAX_SALARY) * 10) / 10;
}

export function emptyStatsLine() {
  return {
    gp: 0, gs: 0, min: 0, pts: 0, oreb: 0, dreb: 0, reb: 0,
    ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
    fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
    plusMinus: 0,
    // Defensive & Hustle / Tracking Stats
    defFga: 0, defFgm: 0,
    defRimFga: 0, defRimFgm: 0,
    def3Fga: 0, def3Fgm: 0,
    blowByAllowed: 0, poaMatchups: 0,
    deflections: 0, contestedShots: 0,
    drives: 0, blowBys: 0,
    potentialAst: 0, looseBallsRecovered: 0,
    andOnes: 0, dunks: 0,
    // Shot zone tracking [made, attempted]
    zones: {
      ra: [0, 0],     // Restricted area
      paint: [0, 0],  // Non-RA paint
      mid: [0, 0],    // Mid-range
      c3: [0, 0],     // Corner 3
      ab3: [0, 0],    // Above-the-break 3
    },
  };
}

export function deriveTendencies(attrs, pos, styleTag = null) {
  const isGuard = pos === 'PG' || pos === 'SG';
  const isBig = pos === 'PF' || pos === 'C';
  const creation = attrs.shotCreation ?? attrs.handle ?? 60;
  const step = attrs.firstStep ?? attrs.speed ?? 60;
  const drawF = attrs.drawFoul ?? 55;
  const rimC = attrs.rimContest ?? attrs.intD ?? 55;
  const help = attrs.helpDef ?? attrs.defIQ ?? 55;
  const disc = attrs.defDiscipline ?? attrs.defIQ ?? 55;
  const hust = attrs.hustle ?? attrs.stamina ?? 60;

  return {
    // Offensive Shot & Playmaking Tendencies (1-99)
    three: attrs.three < 56
      ? clamp(Math.round((attrs.three - 46) * 0.6), 1, 6)
      : clamp(Math.round((attrs.three - 38) * 1.15 + (styleTag === '3pt' || styleTag === 'big3' ? 14 : 0) + rand(-8, 10)), 4, 90),
    pullUp3: clamp(Math.round((creation * 0.55 + attrs.three * 0.35 - 25) + (isGuard ? 10 : -12) + rand(-10, 12)), 4, 92),
    drive: clamp(Math.round((attrs.layup * 0.55 + step * 0.45 - 32) + (isGuard ? 8 : 2) + (styleTag === 'slash' ? 16 : 0) + rand(-10, 12)), 6, 92),
    mid: clamp(Math.round((attrs.mid * 0.6 + creation * 0.3 - 30) + rand(-10, 12)), 4, 78),
    post: clamp(Math.round((attrs.post * 0.75 + attrs.strength * 0.25 - 35) + (isBig ? 14 : -14) + (styleTag === 'post' ? 18 : 0) + rand(-8, 10)), 2, 86),
    passFreq: clamp(Math.round((attrs.pass * 0.65 + attrs.offIQ * 0.35 - 20) + (pos === 'PG' ? 12 : 0) + (styleTag === 'play' ? 16 : 0) + rand(-10, 10)), 10, 95),
    foulDraw: clamp(Math.round((drawF * 0.7 + attrs.layup * 0.2 - 15) + (styleTag === 'slash' || styleTag === 'post' ? 10 : 0) + rand(-10, 10)), 5, 92),
    dunkRate: clamp(Math.round((attrs.vert * 0.6 + attrs.strength * 0.25 + (attrs.close - 50) * 0.3 - 20) + (isBig ? 10 : -4) + rand(-10, 12)), 2, 92),
    pickAndPop: clamp(Math.round((attrs.three * 0.65 + attrs.mid * 0.25 - attrs.close * 0.2 - 12) + (styleTag === 'big3' ? 22 : 0) + rand(-10, 10)), 4, 90),
    rescreenFreq: clamp(Math.round(((attrs.screenSetting ?? 60) * 0.65 + attrs.offIQ * 0.35 - 24) + (isBig ? 12 : -8) + rand(-10, 10)), 8, 92),
    // Defensive & Hustle Tendencies (1-99)
    contestFreq: clamp(Math.round((help * 0.45 + attrs.defIQ * 0.35 + disc * 0.2 - 10) + (styleTag === 'def' || styleTag === 'rim' ? 12 : 0) + rand(-10, 10)), 15, 95),
    rimDeterrence: clamp(Math.round((rimC * 0.55 + attrs.block * 0.35 + attrs.intD * 0.2 - 22) + (isBig ? 14 : -16) + (styleTag === 'rim' ? 16 : 0) + rand(-8, 10)), 4, 96),
    gambleSteal: clamp(Math.round((attrs.steal * 0.75 + hust * 0.3 - disc * 0.25 - 12) + rand(-10, 12)), 6, 90),
    crashGlass: clamp(Math.round((attrs.orb * 0.55 + hust * 0.35 + (attrs.boxOut ?? 60) * 0.2 - 22) + (isBig ? 14 : -12) + (styleTag === 'reb' ? 16 : 0) + rand(-10, 10)), 5, 94),
  };
}

// Real-NBA star profile overrides so marquee parody players replicate authentic NBA statlines
const STAR_PROFILES = {
  'V. Wemby':  { three: 81, mid: 78, layup: 89, close: 95, post: 84, ft: 84, pass: 76, handle: 78, shotCreation: 86, drawFoul: 86, orb: 82, drb: 92, block: 99, rimContest: 99, intD: 97, steal: 78, speed: 78 },
  'N. Jokr':   { three: 83, mid: 88, layup: 94, close: 98, post: 98, ft: 83, pass: 99, handle: 84, offIQ: 99, shotCreation: 92, drawFoul: 88, orb: 88, drb: 96, block: 64, rimContest: 72, steal: 76 },
  'L. Donk':   { three: 85, mid: 88, layup: 92, close: 88, post: 85, ft: 80, pass: 97, handle: 96, offIQ: 98, shotCreation: 98, drawFoul: 94, drb: 82, orb: 42, steal: 68, perimD: 60, poaD: 56, block: 42 },
  'S. Gilg':   { three: 79, mid: 94, layup: 96, close: 92, post: 72, ft: 90, pass: 85, handle: 95, offIQ: 95, shotCreation: 97, drawFoul: 96, drb: 66, steal: 91, perimD: 88, poaD: 90, block: 68 },
  'G. Freak':  { three: 54, mid: 70, layup: 98, close: 98, post: 93, ft: 64, pass: 82, handle: 83, offIQ: 90, shotCreation: 90, drawFoul: 98, orb: 84, drb: 93, block: 84, rimContest: 88, steal: 72, speed: 92, strength: 96 },
  'J. Embde':  { three: 78, mid: 88, layup: 88, close: 95, post: 96, ft: 89, pass: 76, handle: 72, shotCreation: 88, drawFoul: 96, orb: 80, drb: 91, block: 88, rimContest: 92, steal: 66 },
  'A. Daviz':  { three: 66, mid: 79, layup: 90, close: 95, post: 90, ft: 80, pass: 70, handle: 66, shotCreation: 80, drawFoul: 88, orb: 86, drb: 94, block: 94, rimContest: 96, intD: 96, steal: 74 },
  'S. Curvy':  { three: 98, mid: 92, layup: 88, close: 82, ft: 94, pass: 86, handle: 94, shotCreation: 94, drawFoul: 76, steal: 66, perimD: 68, block: 34 },
  'A. Edwrds': { three: 85, mid: 82, layup: 93, close: 86, ft: 84, pass: 78, handle: 88, shotCreation: 92, drawFoul: 86, drb: 68, steal: 76, perimD: 82, block: 56 },
  'J. Tatm':   { three: 84, mid: 84, layup: 90, close: 88, post: 80, ft: 84, pass: 82, handle: 86, shotCreation: 90, drawFoul: 86, drb: 82, steal: 72, block: 62, perimD: 84 },
  'K. Durnt':  { three: 89, mid: 96, layup: 88, close: 86, post: 82, ft: 89, pass: 78, handle: 84, shotCreation: 92, drawFoul: 84, drb: 76, steal: 64, block: 74 },
  'D. Buker':  { three: 83, mid: 92, layup: 88, close: 84, ft: 88, pass: 84, handle: 88, shotCreation: 91, drawFoul: 85, steal: 66, block: 42 },
  'J. Brunsn': { three: 84, mid: 90, layup: 90, close: 86, ft: 85, pass: 86, handle: 92, shotCreation: 93, drawFoul: 88, steal: 64, block: 28 },
  'T. Hali':   { three: 86, mid: 82, layup: 84, ft: 86, pass: 97, handle: 92, offIQ: 96, shotCreation: 84, steal: 76, block: 48 },
  'T. Yung':   { three: 83, mid: 82, layup: 84, ft: 87, pass: 97, handle: 93, offIQ: 93, shotCreation: 88, drawFoul: 88, steal: 68, perimD: 48, block: 25 },
  'C. Cunn':   { three: 81, mid: 84, layup: 88, ft: 85, pass: 92, handle: 90, offIQ: 90, shotCreation: 89, drawFoul: 84, drb: 72, steal: 74, block: 58 },
  'T. Maxy':   { three: 84, mid: 82, layup: 90, ft: 87, pass: 82, handle: 88, shotCreation: 88, drawFoul: 82, steal: 76, speed: 96, block: 40 },
  'D. Mitch':  { three: 84, mid: 84, layup: 91, ft: 86, pass: 80, handle: 89, shotCreation: 91, drawFoul: 85, steal: 78, block: 44 },
  'K. Tawns':  { three: 88, mid: 82, layup: 86, close: 90, post: 86, ft: 86, pass: 72, handle: 72, shotCreation: 82, drawFoul: 84, orb: 82, drb: 92, block: 66, steal: 62 },
  'C. Holmg':  { three: 81, mid: 76, layup: 84, close: 88, post: 74, ft: 81, shotCreation: 74, orb: 74, drb: 84, block: 95, rimContest: 96, steal: 68 },
  'R. Gobr':   { three: 18, mid: 28, layup: 78, close: 90, post: 60, ft: 64, pass: 46, handle: 34, shotCreation: 28, orb: 90, drb: 94, block: 92, rimContest: 96, intD: 95, steal: 58 },
  'D. Danls':  { three: 72, mid: 70, layup: 80, ft: 70, pass: 78, handle: 80, steal: 98, perimD: 96, poaD: 97, hustle: 96, defIQ: 92, block: 62 },
  'A. Simns':  { three: 84, mid: 76, layup: 78, close: 66, ft: 88, pass: 72, handle: 80, shotCreation: 82, drawFoul: 68, steal: 54, perimD: 54, block: 28 },
  'S. Shrp':   { three: 77, mid: 74, layup: 85, close: 76, ft: 80, pass: 68, handle: 78, shotCreation: 80, drawFoul: 72, vert: 97, steal: 64, perimD: 64, block: 48 },
  'L. Jems':   { three: 83, mid: 82, layup: 90, close: 88, post: 84, ft: 76, pass: 92, handle: 86, offIQ: 99, shotCreation: 86, drb: 78, steal: 66, block: 56 },
};

export function generatePlayer({
  pos = pick(POSITIONS),
  targetOvr = 75,
  age = null,
  teamId = null,
  jersey = null,
  isProspect = false,
  seasonYear = 2026,
  usedNames = null,
  customName = null,
  customHeightIn = null,
  styleTag = null,
  customSalary = null,
  customYearsLeft = null,
  customOption = undefined,
} = {}) {
  let first, last, fullName;
  if (customName) {
    const parts = customName.split(' ');
    first = parts[0] || '';
    last = parts.slice(1).join(' ') || customName;
    fullName = customName;
  } else if (isProspect) {
    first = pick(PARODY_PROSPECT_FIRSTS);
    last = pick(PARODY_PROSPECT_LASTS);
    let tries = 0;
    while (usedNames && usedNames.has(`${first} ${last}`) && tries < 20) {
      first = pick(PARODY_PROSPECT_FIRSTS);
      last = pick(PARODY_PROSPECT_LASTS);
      tries++;
    }
    fullName = `${first} ${last}`;
    if (usedNames) usedNames.add(fullName);
  } else {
    first = pick(FIRST_NAMES);
    last = pick(LAST_NAMES);
    if (usedNames) {
      let tries = 0;
      while (usedNames.has(`${first} ${last}`) && tries < 15) {
        first = pick(FIRST_NAMES);
        last = pick(LAST_NAMES);
        tries++;
      }
      usedNames.add(`${first} ${last}`);
    }
    fullName = `${first} ${last}`;
  }

  const finalAge = age ?? (isProspect ? randInt(19, 22) : clamp(Math.round(gauss(26.2, 3.8)), 19, 37));

  // Height in inches by position
  const htRanges = { PG: [72, 77], SG: [75, 80], SF: [77, 82], PF: [79, 84], C: [82, 88] };
  const [hLo, hHi] = htRanges[pos];
  const heightIn = customHeightIn ?? randInt(hLo, hHi);
  const wtRanges = { PG: [175, 205], SG: [190, 225], SF: [205, 240], PF: [220, 260], C: [235, 285] };
  const weight = randInt(wtRanges[pos][0], wtRanges[pos][1]);

  // Balanced 0-100 positional bias (prevents saturating every guard at 99 steal/FT or every center at 99 block)
  const bias = {
    PG: { three: 8, mid: 6, layup: 6, close: -14, ft: 6, pass: 20, handle: 20, post: -34, offIQ: 10, firstStep: 16, shotCreation: 14, drawFoul: 5, screenSetting: -18, orb: -30, drb: -18, boxOut: -24, perimD: 0, poaD: 4, screenNav: 10, lateral: 14, hipFluidity: 16, intD: -34, rimContest: -36, helpDef: -4, defDiscipline: 2, steal: -2, block: -38, defIQ: 2, speed: 16, vert: 2, strength: -22, stamina: 8, hustle: 4 },
    SG: { three: 11, mid: 8, layup: 7, close: -8, ft: 5, pass: 2, handle: 8, post: -22, offIQ: 5, firstStep: 10, shotCreation: 12, drawFoul: 5, screenSetting: -12, orb: -24, drb: -12, boxOut: -16, perimD: 4, poaD: 6, screenNav: 10, lateral: 10, hipFluidity: 11, intD: -24, rimContest: -26, helpDef: 0, defDiscipline: 2, steal: -4, block: -30, defIQ: 2, speed: 10, vert: 10, strength: -12, stamina: 7, hustle: 3 },
    SF: { three: 5, mid: 4, layup: 5, close: 2, ft: 1, pass: 0, handle: 2, post: -4, offIQ: 2, firstStep: 4, shotCreation: 4, drawFoul: 3, screenSetting: 2, orb: -4, drb: 0, boxOut: 0, perimD: 6, poaD: 7, screenNav: 7, lateral: 5, hipFluidity: 6, intD: -4, rimContest: -8, helpDef: 8, defDiscipline: 5, steal: -4, block: -14, defIQ: 5, speed: 4, vert: 7, strength: 3, stamina: 5, hustle: 4 },
    PF: { three: -6, mid: -2, layup: 2, close: 10, ft: -5, pass: -10, handle: -14, post: 14, offIQ: 0, firstStep: -8, shotCreation: -8, drawFoul: 3, screenSetting: 14, orb: 14, drb: 14, boxOut: 14, perimD: -8, poaD: -8, screenNav: -8, lateral: -8, hipFluidity: -10, intD: 10, rimContest: 10, helpDef: 8, defDiscipline: 2, steal: -12, block: 0, defIQ: 3, speed: -8, vert: 2, strength: 14, stamina: 1, hustle: 3 },
    C:  { three: -28, mid: -18, layup: 0, close: 18, ft: -12, pass: -16, handle: -28, post: 20, offIQ: -4, firstStep: -22, shotCreation: -22, drawFoul: 5, screenSetting: 20, orb: 22, drb: 22, boxOut: 22, perimD: -22, poaD: -22, screenNav: -18, lateral: -24, hipFluidity: -26, intD: 16, rimContest: 14, helpDef: 8, defDiscipline: 2, steal: -20, block: 8, defIQ: 3, speed: -22, vert: -6, strength: 22, stamina: -3, hustle: 0 },
  }[pos];

  // Signature archetype boosts for parody stars
  const styleBoost = {
    '3pt':   { three: 14, ft: 8, offIQ: 5, shotCreation: 8 },
    'big3':  { three: 28, ft: 10, mid: 8, shotCreation: 8, screenSetting: 12 },
    'slash': { layup: 14, vert: 15, speed: 10, close: 8, firstStep: 16, drawFoul: 14, hipFluidity: 10, lateral: 8 },
    'play':  { pass: 18, handle: 14, offIQ: 10, shotCreation: 10, firstStep: 8 },
    'post':  { post: 16, close: 12, mid: 6, strength: 10, drawFoul: 12, boxOut: 8, screenSetting: 14 },
    'def':   { perimD: 16, poaD: 20, screenNav: 20, lateral: 18, hipFluidity: 16, defDiscipline: 16, helpDef: 14, steal: 22, hustle: 14, defIQ: 12 },
    'rim':   { block: 22, intD: 14, rimContest: 20, helpDef: 14, defDiscipline: 10, drb: 8, orb: 8, boxOut: 12, screenSetting: 14 },
    'reb':   { drb: 18, orb: 16, boxOut: 20, strength: 10, hustle: 14, screenSetting: 16 },
    'all':   { three: 6, mid: 6, layup: 7, pass: 7, firstStep: 8, shotCreation: 9, drawFoul: 7, perimD: 7, poaD: 7, screenNav: 7, lateral: 7, hipFluidity: 7, helpDef: 7, offIQ: 7 },
  }[styleTag] || {};

  // Add wide archetype variance so generated players have distinct statistical identities
  const wildThree = !styleTag && Math.random() < 0.25 ? randInt(12, 22) : 0;
  const wildDef = !styleTag && Math.random() < 0.22 ? randInt(10, 20) : 0;
  const wildPlay = !styleTag && Math.random() < 0.18 ? randInt(10, 20) : 0;
  const wildFoul = !styleTag && Math.random() < 0.20 ? randInt(10, 18) : 0;
  const wildHustle = !styleTag && Math.random() < 0.22 ? randInt(10, 18) : 0;
  const wildRim = !styleTag && (pos === 'PF' || pos === 'C') && Math.random() < 0.24 ? randInt(12, 20) : 0;

  // Target raw average to hit targetOvr after formula (raw * 1.26 - 15)
  const rawCenter = (targetOvr + 15) / 1.26;
  const attrs = {};
  const keys = Object.keys(bias);
  for (const k of keys) {
    // Keep FT, steal, and block centered cleanly so 75-95 OVR players don't all hit 99
    const center = (k === 'ft' || k === 'steal' || k === 'block') ? (rawCenter * 0.78 + 14) : rawCenter;
    let val = center + bias[k] + (styleBoost[k] || 0) + gauss(0, styleTag ? 5.5 : 10.5);
    if (k === 'three') val += wildThree;
    if (k === 'perimD' || k === 'poaD' || k === 'screenNav' || k === 'lateral' || k === 'hipFluidity' || k === 'defDiscipline' || k === 'helpDef') val += wildDef * 0.75;
    if (k === 'intD' || k === 'block' || k === 'rimContest' || k === 'screenSetting') val += wildDef * 0.35 + wildRim * 0.85;
    if (k === 'pass' || k === 'handle' || k === 'shotCreation') val += wildPlay * 0.75;
    if (k === 'drawFoul' || k === 'firstStep') val += wildFoul * 0.75;
    if (k === 'hustle' || k === 'boxOut') val += wildHustle * 0.75;
    attrs[k] = clamp(Math.round(val), 5, 99);
  }
  // Keep physicals grounded with age
  if (finalAge >= 32) {
    attrs.speed = clamp(attrs.speed - (finalAge - 31) * (styleTag === 'all' ? 1.5 : 3), 15, 92);
    attrs.firstStep = clamp(attrs.firstStep - (finalAge - 31) * (styleTag === 'all' ? 1.4 : 2.8), 15, 92);
    attrs.lateral = clamp(attrs.lateral - (finalAge - 31) * (styleTag === 'all' ? 1.2 : 2.5), 15, 92);
    attrs.hipFluidity = clamp(attrs.hipFluidity - (finalAge - 31) * (styleTag === 'all' ? 1.2 : 2.5), 15, 92);
    attrs.vert = clamp(attrs.vert - (finalAge - 31) * (styleTag === 'all' ? 1.5 : 3), 15, 92);
    attrs.offIQ = clamp(attrs.offIQ + 5, 35, 99);
    attrs.defIQ = clamp(attrs.defIQ + 4, 35, 99);
    attrs.defDiscipline = clamp(attrs.defDiscipline + 4, 35, 99);
    attrs.screenSetting = clamp(attrs.screenSetting + 4, 25, 99);
  }

  // Re-calibrate gently so generated OVR closely matches targetOvr
  let curOvr = calcOverall(attrs, pos);
  let diff = targetOvr - curOvr;
  let guard = 0;
  while (Math.abs(diff) > 1 && guard < 12) {
    const nudge = Math.sign(diff) * Math.min(Math.abs(diff), 4);
    for (const k of ['three', 'mid', 'layup', 'close', 'pass', 'handle', 'post', 'firstStep', 'shotCreation', 'drawFoul', 'screenSetting', 'perimD', 'poaD', 'screenNav', 'lateral', 'hipFluidity', 'intD', 'rimContest', 'helpDef', 'defDiscipline', 'drb', 'boxOut', 'offIQ', 'defIQ']) {
      attrs[k] = clamp(attrs[k] + nudge, 5, 99);
    }
    curOvr = calcOverall(attrs, pos);
    diff = targetOvr - curOvr;
    guard++;
  }

  // Apply real-NBA star attribute overrides after calibration so signature strengths/weaknesses stay authentic
  const starOv = customName ? STAR_PROFILES[customName] : null;
  if (starOv) {
    for (const [k, v] of Object.entries(starOv)) {
      attrs[k] = clamp(v, 5, 99);
    }
  }

  const ovr = starOv ? clamp(Math.round((calcOverall(attrs, pos) + targetOvr) / 2), targetOvr - 1, Math.min(99, targetOvr + 1)) : calcOverall(attrs, pos);
  const upside = finalAge <= 21 ? randInt(4, 22) : finalAge <= 24 ? randInt(2, 13) : finalAge <= 27 ? randInt(0, 6) : 0;
  const potential = clamp(ovr + upside, ovr, 99);

  const tendencies = deriveTendencies(attrs, pos, styleTag);

  const hasCustomSal = customSalary != null && !isProspect;
  const hasCustomYrs = customYearsLeft != null && !isProspect;
  const salary = hasCustomSal ? customSalary : (isProspect ? 0 : estimateFairSalary(ovr, finalAge, potential) * rand(0.84, 1.14));
  const years = hasCustomYrs ? customYearsLeft : (isProspect ? 0 : randInt(1, finalAge <= 27 ? 4 : 3));
  const roundedSal = hasCustomSal
    ? Math.round(customSalary * 100) / 100
    : (isProspect ? 0 : Math.round(clamp(salary, CAP.MIN_SALARY, CAP.MAX_SALARY) * 10) / 10);
  const contractOption = customOption !== undefined
    ? customOption
    : (hasCustomSal ? null : (years >= 3 && Math.random() < 0.25 ? (ovr >= 82 ? 'Player' : 'Team') : null));

  // Player jersey number
  const jerseyNum = jersey ?? randInt(0, 55);

  const player = {
    id: nextId(isProspect ? 'pr' : 'p'),
    name: fullName,
    firstName: first,
    lastName: last,
    pos,
    secondaryPos: pos === 'PG' ? 'SG' : pos === 'SG' ? pick(['PG', 'SF']) : pos === 'SF' ? pick(['SG', 'PF']) : pos === 'PF' ? pick(['SF', 'C']) : 'PF',
    age: finalAge,
    heightIn,
    weight,
    wingspanIn: heightIn + randInt(1, 7),
    college: pick(COLLEGES),
    jersey: jerseyNum,
    teamId,
    attrs,
    ovr,
    potential,
    archetype: detectArchetype(attrs, pos),
    badges: deriveBadges(attrs, ovr),
    tendencies,
    contract: {
      salary: roundedSal,
      yearsLeft: years,
      option: contractOption,
      birdYears: isProspect ? 0 : randInt(1, 4),
    },
    morale: randInt(72, 95),
    chemistry: randInt(68, 92),
    fatigue: 0,
    injury: null, // null or { type, gamesLeft }
    suspension: null, // null or { gamesLeft, reason }
    tradeDemand: false,
    trainingFocus: 'Balanced',
    draftYear: isProspect ? seasonYear : seasonYear - Math.max(0, finalAge - randInt(19, 22)),
    draftPick: isProspect ? null : randInt(1, 60),
    scoutLevel: isProspect ? 1 : 5, // 1..5 fog of war for prospects
    seasonStats: emptyStatsLine(),
    playoffStats: emptyStatsLine(),
    careerStats: [], // array of { year, teamId, ...line }
    awards: [],
    shotLog: [], // recent shot samples [{x, y, made, zone, gameId}]
  };

  player.personality = generatePersonality(player);
  player.revealedTraits = generateInitialRevealedTraits(player, seasonYear);
  player.personalityEvents = [];
  ensurePlayerInjuryData(player);
  ensurePlayerLimbs(player);

  return player;
}

export function generateDraftClass(year, count = 64) {
  const prospects = [];
  const usedNames = new Set();
  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[i % 5];
    let targetOvr;
    if (i < 2) targetOvr = randInt(76, 80);      // generational/top lottery
    else if (i < 6) targetOvr = randInt(72, 77); // lottery studs
    else if (i < 14) targetOvr = randInt(68, 74);
    else if (i < 30) targetOvr = randInt(64, 71);
    else targetOvr = randInt(57, 66);
    const p = generatePlayer({
      pos,
      targetOvr,
      age: Math.random() < 0.55 ? 19 : Math.random() < 0.8 ? 20 : randInt(21, 22),
      isProspect: true,
      seasonYear: year,
      usedNames,
    });
    // Ensure realistic upside for top prospects (rare generational 88-93 ceiling)
    if (i < 2) p.potential = clamp(Math.max(p.potential, randInt(88, 93)), p.ovr + 4, 94);
    else if (i < 5) p.potential = clamp(Math.max(p.potential, randInt(84, 89)), p.ovr + 3, 92);
    else if (i < 14) p.potential = clamp(Math.max(p.potential, randInt(78, 85)), p.ovr + 3, 88);
    else if (i < 30) p.potential = clamp(Math.max(p.potential, randInt(73, 81)), p.ovr + 2, 85);
    else p.potential = clamp(p.potential, p.ovr, 80);
    p.mockRank = i + 1;
    p.scoutLevel = i < 6 ? 2 : 1;
    // Slight public mock noise
    p.scoutedOvrOffset = Math.round(gauss(0, 4.5));
    p.scoutedPotOffset = Math.round(gauss(0, 6.0));
    prospects.push(p);
  }
  // Sort by perceived draft stock
  prospects.sort((a, b) => (b.ovr * 0.55 + b.potential * 0.45 + rand(-3, 3)) - (a.ovr * 0.55 + a.potential * 0.45 + rand(-3, 3)));
  prospects.forEach((p, idx) => { p.mockRank = idx + 1; });
  return prospects;
}

export function generateRosterForTeam(teamTpl, seasonYear, usedNames) {
  const parodyList = PARODY_ROSTERS[teamTpl.id];
  if (parodyList && parodyList.length > 0) {
    const players = parodyList.map(([customName, pos, targetOvr, age, jersey, customHeightIn, styleTag, customSalary, customYearsLeft, customOption]) => {
      if (usedNames) usedNames.add(customName);
      return generatePlayer({
        pos,
        targetOvr,
        age,
        teamId: teamTpl.id,
        jersey,
        seasonYear,
        customName,
        customHeightIn,
        styleTag,
        customSalary: customSalary ?? null,
        customYearsLeft: customYearsLeft ?? null,
        customOption: customOption ?? null,
      });
    });
    autoAssignRotation(players);
    return players;
  }

  const tierProfiles = {
    contender: [91, 86, 82, 79, 77, 75, 74, 72, 71, 69, 68, 67, 65, 64],
    playoff:   [87, 83, 80, 77, 75, 74, 72, 71, 70, 68, 67, 66, 65, 64],
    bubble:    [84, 80, 78, 76, 74, 73, 72, 70, 69, 68, 67, 66, 64, 63],
    rebuild:   [80, 77, 75, 73, 72, 70, 69, 68, 67, 66, 65, 64, 63, 62],
  };
  const targets = tierProfiles[teamTpl.tier] || tierProfiles.bubble;
  const posPlan = ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SG', 'SF', 'PF', 'C', 'SG', 'SF', 'PF', 'C'];
  const usedJerseys = new Set();
  const players = [];

  for (let i = 0; i < targets.length; i++) {
    let jersey = randInt(0, 45);
    while (usedJerseys.has(jersey)) jersey = randInt(0, 55);
    usedJerseys.add(jersey);

    const ageBias = teamTpl.tier === 'rebuild' && i < 6 ? randInt(19, 24) : null;
    const p = generatePlayer({
      pos: posPlan[i],
      targetOvr: clamp(targets[i] + randInt(-2, 2), 60, 95),
      age: ageBias,
      teamId: teamTpl.id,
      jersey,
      seasonYear,
      usedNames,
    });
    players.push(p);
  }

  // Assign default rotation minutes totaling 240
  autoAssignRotation(players);
  return players;
}

export function autoAssignRotation(teamPlayers) {
  const healthy = teamPlayers.filter(p => !p.injury);
  const byPos = {};
  for (const pos of POSITIONS) {
    byPos[pos] = healthy.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
  }
  const starters = [];
  const used = new Set();
  for (const pos of POSITIONS) {
    if (byPos[pos].length > 0) {
      starters.push(byPos[pos][0]);
      used.add(byPos[pos][0].id);
    }
  }
  // Fill any missing starter slot
  const remaining = healthy.filter(p => !used.has(p.id)).sort((a, b) => b.ovr - a.ovr);
  while (starters.length < 5 && remaining.length > 0) {
    const next = remaining.shift();
    starters.push(next);
    used.add(next.id);
  }
  const bench = healthy.filter(p => !used.has(p.id)).sort((a, b) => b.ovr - a.ovr);
  const ordered = [...starters, ...bench];

  // Clear first
  teamPlayers.forEach(p => {
    p.rotation = { isStarter: false, targetMin: 0, order: 99 };
  });

  // Allocate 240 minutes cleanly
  const templateMins = [34, 33, 32, 31, 30, 22, 18, 15, 13, 12]; // sum = 240
  let assignedSum = 0;
  ordered.forEach((p, idx) => {
    const isStarter = idx < 5;
    const targetMin = idx < templateMins.length ? templateMins[idx] : 0;
    assignedSum += targetMin;
    p.rotation = { isStarter, targetMin, order: idx };
  });
  if (assignedSum < 240 && ordered.length > 0) {
    ordered[0].rotation.targetMin += (240 - assignedSum);
  }
}

export function createInitialPicks(teams, startYear) {
  const picks = [];
  for (let yr = startYear; yr <= startYear + 3; yr++) {
    for (const t of teams) {
      picks.push({
        id: `pk_${yr}_1_${t.id}`,
        year: yr,
        round: 1,
        originalTeamId: t.id,
        ownerTeamId: t.id,
      });
      picks.push({
        id: `pk_${yr}_2_${t.id}`,
        year: yr,
        round: 2,
        originalTeamId: t.id,
        ownerTeamId: t.id,
      });
    }
  }
  return picks;
}

export const TIP_TIME_LABELS = {
  600: '10:00 AM PST',
  720: '12:00 PM PST',
  840: '2:00 PM PST',
  960: '4:00 PM PST',
  1020: '5:00 PM PST',
  1140: '7:00 PM PST',
};

const REGULAR_TIP_SLOTS = [960, 1020, 1140];
const HOLIDAY_SLATE_SLOTS = [600, 720, 840, 960, 1020, 1140];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getSeasonDate(seasonYear, day = 1) {
  const yr = Number(seasonYear) || 2026;
  const d = Math.max(1, Number(day) || 1);
  // Regular season tips off Oct 21 of seasonYear
  return new Date(Date.UTC(yr, 9, 21 + (d - 1)));
}

export function formatGameDate(seasonYear, day = 1, includeWeekday = false) {
  const dt = getSeasonDate(seasonYear, day);
  const base = `${MONTH_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
  return includeWeekday ? `${WEEKDAY_SHORT[dt.getUTCDay()]}, ${base}` : base;
}

export function getHolidayForDate(date) {
  if (!date) return null;
  const m = date.getUTCMonth(); // 0-indexed
  const d = date.getUTCDate();
  const dow = date.getUTCDay(); // 0=Sun..6=Sat

  if (m === 10 && d === 11) return 'Veterans Day';
  if (m === 10 && dow === 4 && d >= 22 && d <= 28) return 'Thanksgiving';
  if (m === 10 && dow === 5 && d >= 23 && d <= 29) return 'Thanksgiving Showcase';
  if (m === 11 && d === 25) return 'Christmas Day';
  if (m === 11 && d === 31) return "New Year's Eve";
  if (m === 0 && d === 1) return "New Year's Day";
  if (m === 0 && dow === 1 && d >= 15 && d <= 21) return 'MLK Day';
  if (m === 1 && dow === 1 && d >= 15 && d <= 21) return "Presidents' Day";
  return null;
}

export function getDayHoliday(seasonYear, day) {
  return getHolidayForDate(getSeasonDate(seasonYear, day));
}

export function getGameHoliday(game) {
  if (!game) return null;
  if (game.holiday !== undefined) return game.holiday;
  return getDayHoliday(game.seasonYear || 2026, game.day || 1);
}

function hashGameId(id) {
  const s = String(id || '0');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getGameTipMinutes(game) {
  if (!game) return 1140;
  if (typeof game.tipMin === 'number' && Number.isFinite(game.tipMin)) return game.tipMin;
  const h = hashGameId(game.id);
  const holiday = getGameHoliday(game);
  if (holiday && h % 2 === 0) {
    return HOLIDAY_SLATE_SLOTS[h % HOLIDAY_SLATE_SLOTS.length];
  }
  return REGULAR_TIP_SLOTS[h % REGULAR_TIP_SLOTS.length];
}

export function formatTipTime(game) {
  if (game?.tipTime) return game.tipTime;
  const mins = getGameTipMinutes(game);
  return TIP_TIME_LABELS[mins] || '7:00 PM PST';
}

export function compareGamesChrono(a, b) {
  const dayDiff = (a?.day || 0) - (b?.day || 0);
  if (dayDiff !== 0) return dayDiff;
  const tipDiff = getGameTipMinutes(a) - getGameTipMinutes(b);
  if (tipDiff !== 0) return tipDiff;
  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

function pickRegularTipMinutes(homeTeam) {
  const r = Math.random();
  if (!homeTeam || homeTeam.conf === 'East') {
    if (r < 0.55) return 960;   // 4:00 PM PST (7:00 PM ET)
    if (r < 0.90) return 1020;  // 5:00 PM PST (8:00 PM ET)
    return 1140;                // 7:00 PM PST
  }
  if (homeTeam.div === 'Pacific') {
    if (r < 0.06) return 960;
    if (r < 0.26) return 1020;
    return 1140;                // 7:00 PM PST
  }
  // Mountain / Central West teams (Northwest / Southwest)
  if (r < 0.14) return 960;
  if (r < 0.62) return 1020;    // 5:00 PM PST (7:00 PM CT)
  return 1140;                  // 7:00 PM PST
}

export function generateBalancedSchedule(teams, seasonYear) {
  // Authentic 82-game schedule approximation:
  // Each team plays 82 games (41 home, 41 away), balanced across conference & inter-conference.
  const games = [];
  const counts = {};
  const homeCounts = {};
  const teamById = new Map();
  teams.forEach(t => {
    counts[t.id] = 0;
    homeCounts[t.id] = 0;
    teamById.set(t.id, t);
  });

  const makePairings = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const a = teams[i], b = teams[j];
      let n;
      if (a.div === b.div) n = 4;            // 4 div opponents * 4 = 16
      else if (a.conf === b.conf) n = 3;     // 10 conf opponents * 3 = 30 -> extra 6 added below = 36
      else n = 2;                            // 15 other conf opponents * 2 = 30 -> total = 82!
      for (let k = 0; k < n; k++) {
        const homeA = k % 2 === 0;
        makePairings.push({
          homeId: homeA ? a.id : b.id,
          awayId: homeA ? b.id : a.id,
        });
        counts[a.id]++; counts[b.id]++;
        homeCounts[homeA ? a.id : b.id]++;
      }
    }
  }

  // Add 6 extra intra-conference games per team (total 3 per conference? 15*6/2 = 45 per conf)
  for (const conf of ['East', 'West']) {
    const confTeams = teams.filter(t => t.conf === conf);
    // Use ring offset pairings: offset 1..3 within shuffled list gives exact +6 games per team (Wait: 15 teams => 3 offsets * 15 = 45 matchups = 6 per team!)
    const ids = confTeams.map(t => t.id);
    for (let offset = 1; offset <= 3; offset++) {
      for (let i = 0; i < ids.length; i++) {
        const aId = ids[i];
        const bId = ids[(i + offset) % ids.length];
        const homeA = i % 2 === 0;
        makePairings.push({
          homeId: homeA ? aId : bId,
          awayId: homeA ? bId : aId,
        });
        counts[aId]++; counts[bId]++;
        homeCounts[homeA ? aId : bId]++;
      }
    }
  }

  // Shuffle pairings into 165 calendar days (roughly Oct 21 -> Apr 13)
  for (let i = makePairings.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [makePairings[i], makePairings[j]] = [makePairings[j], makePairings[i]];
  }

  // Assign days avoiding back-to-back overload where easy
  const teamLastDay = {};
  const dayLoad = {};
  makePairings.forEach((pair, idx) => {
    let day = Math.floor((idx / makePairings.length) * 165) + 1;
    // Slight nudge if same team already plays this day
    let tries = 0;
    while (tries < 20) {
      const hDays = teamLastDay[pair.homeId] || new Set();
      const aDays = teamLastDay[pair.awayId] || new Set();
      if (!hDays.has(day) && !aDays.has(day) && (dayLoad[day] || 0) < 12) break;
      day = ((day + 1 - 1) % 170) + 1;
      tries++;
    }
    if (!teamLastDay[pair.homeId]) teamLastDay[pair.homeId] = new Set();
    if (!teamLastDay[pair.awayId]) teamLastDay[pair.awayId] = new Set();
    teamLastDay[pair.homeId].add(day);
    teamLastDay[pair.awayId].add(day);
    dayLoad[day] = (dayLoad[day] || 0) + 1;

    games.push({
      id: `g_${seasonYear}_${idx + 1}`,
      seasonYear,
      day,
      tipMin: 1140,
      tipTime: TIP_TIME_LABELS[1140],
      holiday: null,
      type: 'regular', // 'regular' | 'playin' | 'playoff'
      homeId: pair.homeId,
      awayId: pair.awayId,
      played: false,
      homeScore: 0,
      awayScore: 0,
      ot: 0,
      boxScore: null,
      shots: null,
      pbp: null,
      mvpId: null,
    });
  });

  // Assign PST tip-off times by day (4pm/5pm/7pm PST on normal days; 10am/12pm/2pm + evening on holiday slates)
  const gamesByDay = new Map();
  for (const g of games) {
    if (!gamesByDay.has(g.day)) gamesByDay.set(g.day, []);
    gamesByDay.get(g.day).push(g);
  }

  const majorHolidays = new Set(['Christmas Day', 'MLK Day', "New Year's Day", 'Thanksgiving', "Presidents' Day"]);
  for (const [day, dayGames] of gamesByDay.entries()) {
    const holiday = getDayHoliday(seasonYear, day);
    if (holiday) {
      // Sort East hosts earlier and West hosts later so holiday matinee times feel natural
      dayGames.sort((a, b) => {
        const ha = teamById.get(a.homeId);
        const hb = teamById.get(b.homeId);
        const score = (t) => (!t ? 1 : t.conf === 'East' ? 0 : t.div === 'Pacific' ? 2 : 1);
        return score(ha) - score(hb);
      });
      const isMajor = majorHolidays.has(holiday);
      dayGames.forEach((g, idx) => {
        let tipMin;
        if (isMajor) {
          tipMin = HOLIDAY_SLATE_SLOTS[idx % HOLIDAY_SLATE_SLOTS.length];
        } else if (idx < 3 && (idx === 0 || Math.random() < 0.72)) {
          tipMin = [600, 720, 840][idx % 3];
        } else {
          tipMin = pickRegularTipMinutes(teamById.get(g.homeId));
        }
        g.tipMin = tipMin;
        g.tipTime = TIP_TIME_LABELS[tipMin];
        g.holiday = holiday;
      });
    } else {
      for (const g of dayGames) {
        const tipMin = pickRegularTipMinutes(teamById.get(g.homeId));
        g.tipMin = tipMin;
        g.tipTime = TIP_TIME_LABELS[tipMin];
        g.holiday = null;
      }
    }
  }

  games.sort(compareGamesChrono);
  return games;
}

// Organically select breakout young players, veteran slump years, and opening-week hot/cold form streaks each season
export function seedSeasonBreakouts(players, seasonYear) {
  for (const p of players) {
    p.breakout = null;
    p.slumpYear = null;
    p.form = 0;
    p.formGamesLeft = 0;
  }

  // 1. Breakout candidates: rostered young/rising players (age 19-26, OVR 74-86), excluding busts & boosted by Work Ethic / Coachability / hidden dev outcome
  const breakoutPool = players
    .filter(p => p.teamId && p.age >= 19 && p.age <= 26 && p.ovr >= 74 && p.ovr <= 86 && p.devOutcome !== 'bust' && (p.potential - p.ovr) >= 2)
    .map(p => {
      const we = p.personality?.workEthic ?? 68;
      const co = p.personality?.coachability ?? 68;
      const devMult = p.devOutcome === 'star' ? 1.55 : p.devOutcome === 'late_bloomer' ? (p.age >= 23 ? 1.6 : 0.9) : 0.85;
      const traitBoost = 1 + ((we - 68) * 0.008 + (co - 68) * 0.004);
      return {
        p,
        score: Math.max(1, (p.potential - p.ovr) * 1.4 + (27 - p.age) * 1.6 + (p.ovr - 72) * 1.0 + ((p.rotation?.targetMin || 16) - 14) * 0.5) * devMult * clamp(traitBoost, 0.55, 1.5) * rand(0.45, 1.45),
      };
    })
    .sort((a, b) => b.score - a.score);

  const numBreakouts = randInt(6, 8);
  for (const item of breakoutPool.slice(0, numBreakouts)) {
    const p = item.p;
    p.breakout = {
      season: seasonYear,
      usageBoost: Math.round(rand(0.14, 0.24) * 100) / 100,
      effBoost: Math.round(rand(0.016, 0.030) * 1000) / 1000,
      growthTicks: 0,
      startOvr: p.ovr,
    };
    if (p.rotation) {
      p.rotation.targetMin = clamp((p.rotation.targetMin || 20) + 4, 22, 35);
    }
  }

  // 2. Surprise down-year veterans (age 29-38, OVR 72-87), mitigated by high Work Ethic & Professionalism
  const slumpPool = players
    .filter(p => p.teamId && p.age >= 29 && p.ovr >= 72 && p.ovr <= 87 && !p.breakout)
    .map(p => {
      const we = p.personality?.workEthic ?? 68;
      const pr = p.personality?.professionalism ?? 68;
      const resist = clamp(1 - ((we - 65) * 0.008 + (pr - 65) * 0.006), 0.45, 1.55);
      return { p, score: (p.age - 27) * resist * rand(0.4, 1.6) };
    })
    .sort((a, b) => b.score - a.score);

  const numSlumps = randInt(5, 7);
  for (const item of slumpPool.slice(0, numSlumps)) {
    item.p.slumpYear = {
      season: seasonYear,
      usageDip: Math.round(rand(0.08, 0.16) * 100) / 100,
      effDip: Math.round(rand(0.018, 0.032) * 1000) / 1000,
    };
  }

  // 3. Seed opening-week hot & cold streaks across rostered rotation players
  const rotation = players.filter(p => p.teamId && p.ovr >= 74);
  for (const p of rotation) {
    const roll = Math.random();
    if (roll < 0.06) {
      p.form = Math.round(rand(0.55, 0.88) * 100) / 100;
      p.formGamesLeft = randInt(4, 7);
    } else if (roll < 0.11) {
      p.form = -Math.round(rand(0.50, 0.82) * 100) / 100;
      p.formGamesLeft = randInt(3, 5);
    }
  }
}

export function createNewLeague({ userTeamId = 'BOS', userTeamIds = null, seasonYear = 2026, difficulty = 'Pro', quarterMinutes = 12 } = {}) {
  const controlledIds = Array.from(new Set(
    Array.isArray(userTeamIds) && userTeamIds.length > 0 ? userTeamIds : [userTeamId]
  ));
  const activeTeamId = controlledIds[0] || userTeamId || 'BOS';
  const usedNames = new Set();
  const offKeys = Object.keys(OFF_SCHEMES);
  const defKeys = Object.keys(DEF_SCHEMES);

  const teams = TEAM_TEMPLATES.map((tpl, idx) => {
    const offScheme = pick(offKeys);
    const defScheme = pick(defKeys);
    return {
      ...tpl,
      coach: {
        name: COACH_NAMES[idx % COACH_NAMES.length],
        offRating: randInt(68, 92),
        defRating: randInt(68, 92),
        devRating: randInt(65, 92),
      },
      gameplan: {
        ...DEFAULT_GAMEPLAN,
        ...OFF_SCHEMES[offScheme],
        ...DEF_SCHEMES[defScheme],
        offScheme,
        defScheme,
        adaptiveAI: true,
      },
      chemistry: 75,
      schemeFamiliarity: 68,
      status: tpl.tier === 'contender' ? 'Contender' : tpl.tier === 'playoff' ? 'Buyer' : tpl.tier === 'bubble' ? 'Balanced' : 'Rebuilder',
      record: { wins: 0, losses: 0, homeW: 0, homeL: 0, awayW: 0, awayL: 0, confW: 0, confL: 0, divW: 0, divL: 0, streak: 0, last10: [] },
      stats: {
        gp: 0, ptsFor: 0, ptsAgainst: 0, poss: 0,
        fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
        oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
        oppFgm: 0, oppFga: 0, oppTpm: 0, oppTpa: 0, oppFtm: 0, oppFta: 0,
        oppOreb: 0, oppDreb: 0, oppTov: 0,
      },
      championships: 0,
      divTitles: 0,
    };
  });

  const players = [];
  for (const tpl of TEAM_TEMPLATES) {
    const roster = generateRosterForTeam(tpl, seasonYear, usedNames);
    players.push(...roster);
  }

  // Initialize authentic starting locker-room chemistry per team based on roster personalities
  for (const t of teams) {
    const teamRoster = players.filter(p => p.teamId === t.id);
    t.chemistry = computeTeamCulture(t, teamRoster).chemistry;
  }

  // Seed free agent pool with parody veterans + young flyers
  for (const [customName, pos, targetOvr, age, styleTag] of PARODY_FREE_AGENTS) {
    const p = generatePlayer({
      pos, targetOvr, age, teamId: null, seasonYear, customName, styleTag,
    });
    p.contract = { salary: 0, yearsLeft: 0, option: null, birdYears: 0 };
    players.push(p);
  }
  for (let i = 0; i < 20; i++) {
    const p = generatePlayer({
      pos: POSITIONS[i % 5],
      targetOvr: randInt(62, 73),
      age: randInt(21, 30),
      teamId: null,
      isProspect: true,
      seasonYear,
      usedNames,
    });
    p.scoutLevel = 5;
    p.draftYear = seasonYear - randInt(1, 5);
    p.contract = { salary: 0, yearsLeft: 0, option: null, birdYears: 0 };
    players.push(p);
  }

  seedSeasonBreakouts(players, seasonYear);

  const draftPicks = createInitialPicks(teams, seasonYear);
  const schedule = generateBalancedSchedule(teams, seasonYear);
  const draftClass = generateDraftClass(seasonYear, 64);

  const league = {
    id: nextId('lg'),
    name: `${seasonYear} Hardwood Dynasty`,
    version: 1,
    seasonYear,
    currentDay: 1,
    phase: 'regular', // 'regular' | 'playin' | 'playoffs' | 'awards' | 'lottery' | 'draft' | 'freeagency' | 'progression'
    userTeamId: activeTeamId,
    userTeamIds: controlledIds,
    settings: {
      difficulty,      // 'Rookie' | 'Pro' | 'All-Star' | 'Hall of Fame'
      quarterMinutes,  // 2 | 4 | 6 | 12 (live playable clock)
      injuryFrequency: DEFAULT_INJURY_FREQUENCY, // 'off' | 'low' | 'real' | 'high'
      autoSave: true,
      soundOn: true,
    },
    teams,
    players,
    referees: generateRefereePool(seasonYear, REF_COUNT),
    schedule,
    gameArchive: {},
    playIn: null,
    playoffs: null,
    draftPicks,
    draftClass,
    scoutingPoints: 30,
    lotteryResults: null,
    draftOrder: null,
    draftPickIndex: 0,
    tradeLog: [],
    news: [
      { id: nextId('nw'), day: 0, cat: 'League', text: `Tip-off is here for the ${seasonYear}–${(seasonYear + 1).toString().slice(-2)} season! 30 franchises chase the championship.` },
      { id: nextId('nw'), day: 0, cat: 'Intel', text: `Adaptive AI Scouting is live. Your coaching staff tracks opponent shot zones and tendencies after every game.` },
    ],
    history: [], // [{ year, championId, runnerUpId, finalsMvpId, mvpId, royId, dpoyId, smoyId, mipId, standings }]
    records: {},
    awardsThisYear: null,
    faOffers: {},
    lastSaved: Date.now(),
  };
  ensureLeagueRivalries(league);
  ensureLeagueInjuryData(league);
  return league;
}
