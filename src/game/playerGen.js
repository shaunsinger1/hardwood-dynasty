// Procedural player, draft class, and league generator

import { CAP, DEFAULT_GAMEPLAN, OFF_SCHEMES, DEF_SCHEMES, TEAM_TEMPLATES, COACH_NAMES, POSITIONS } from './constants.js';
import { PARODY_ROSTERS, PARODY_FREE_AGENTS, PARODY_PROSPECT_FIRSTS, PARODY_PROSPECT_LASTS } from './parodyRosters.js';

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
    PG: { three: 0.12, mid: 0.08, layup: 0.11, close: 0.04, ft: 0.04, pass: 0.16, handle: 0.14, post: 0.01, offIQ: 0.09, orb: 0.01, drb: 0.02, perimD: 0.05, poaD: 0.02, lateral: 0.015, hipFluidity: 0.01, intD: 0.01, steal: 0.03, block: 0.005, defIQ: 0.03, speed: 0.025, vert: 0.01, strength: 0.005, stamina: 0.005 },
    SG: { three: 0.16, mid: 0.11, layup: 0.12, close: 0.04, ft: 0.05, pass: 0.07, handle: 0.09, post: 0.02, offIQ: 0.07, orb: 0.01, drb: 0.03, perimD: 0.06, poaD: 0.025, lateral: 0.015, hipFluidity: 0.01, intD: 0.015, steal: 0.03, block: 0.01, defIQ: 0.04, speed: 0.025, vert: 0.015, strength: 0.01, stamina: 0.005 },
    SF: { three: 0.13, mid: 0.09, layup: 0.11, close: 0.06, ft: 0.04, pass: 0.06, handle: 0.06, post: 0.04, offIQ: 0.07, orb: 0.025, drb: 0.05, perimD: 0.06, poaD: 0.025, lateral: 0.015, hipFluidity: 0.01, intD: 0.04, steal: 0.025, block: 0.02, defIQ: 0.045, speed: 0.02, vert: 0.015, strength: 0.015, stamina: 0.005 },
    PF: { three: 0.09, mid: 0.08, layup: 0.09, close: 0.10, ft: 0.03, pass: 0.04, handle: 0.035, post: 0.09, offIQ: 0.06, orb: 0.05, drb: 0.08, perimD: 0.035, poaD: 0.01, lateral: 0.01, hipFluidity: 0.005, intD: 0.075, steal: 0.01, block: 0.04, defIQ: 0.045, speed: 0.01, vert: 0.01, strength: 0.02, stamina: 0.005 },
    C:  { three: 0.05, mid: 0.05, layup: 0.08, close: 0.13, ft: 0.03, pass: 0.045, handle: 0.02, post: 0.11, offIQ: 0.05, orb: 0.08, drb: 0.10, perimD: 0.02, poaD: 0.005, lateral: 0.005, hipFluidity: 0.005, intD: 0.10, steal: 0.005, block: 0.07, defIQ: 0.04, speed: 0.005, vert: 0.005, strength: 0.01, stamina: 0.005 },
  };
  const w = weights[pos] || weights.SF;
  let sum = 0;
  let totalW = 0;
  for (const [k, wt] of Object.entries(w)) {
    sum += (attrs[k] ?? 60) * wt;
    totalW += wt;
  }
  const raw = sum / totalW;
  // Slightly boost top-end separation so stars feel like 88-96 and role players 70-79
  return clamp(Math.round(raw * 1.13 - 7), 48, 99);
}

export function detectArchetype(attrs, pos) {
  const isBig = pos === 'PF' || pos === 'C';
  const isGuard = pos === 'PG' || pos === 'SG';
  if (attrs.three >= 84 && attrs.handle >= 82 && attrs.pass >= 78) return 'Shot-Creating Guard';
  if (attrs.pass >= 86 && attrs.offIQ >= 82) return isBig ? 'Point Center' : 'Floor General';
  if (attrs.three >= 85 && attrs.perimD >= 80) return '3-and-D Wing';
  if (attrs.three >= 84 && attrs.handle < 74) return isBig ? 'Stretch Big' : 'Sharpshooter';
  if (attrs.layup >= 85 && attrs.vert >= 82 && isGuard) return 'Athletic Slasher';
  if (attrs.post >= 83 && attrs.close >= 84) return 'Post Scorer';
  if (attrs.intD >= 84 && attrs.block >= 83) return 'Rim Protector';
  if (attrs.perimD >= 84 && attrs.steal >= 78) return 'Perimeter Lockdown';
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
  if (attrs.handle >= 82 && (attrs.three >= 79 || attrs.mid >= 80)) badges.push('Shot Creator');
  if (attrs.close >= 82 && attrs.vert >= 76 && attrs.strength >= 70) badges.push('Lob Threat');
  if (attrs.perimD >= 82) badges.push('Clamps');
  if (attrs.block >= 81 || attrs.intD >= 85) badges.push('Rim Protector');
  if (attrs.drb >= 84 || attrs.orb >= 82) badges.push('Glass Cleaner');
  if (attrs.steal >= 80) badges.push('Ball Hawk');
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

  // Base skill profile bias by position
  const bias = {
    PG: { three: 8, mid: 6, layup: 5, close: -8, ft: 8, pass: 18, handle: 18, post: -20, offIQ: 8, orb: -18, drb: -12, perimD: 2, poaD: 4, lateral: 12, hipFluidity: 14, intD: -20, steal: 8, block: -24, defIQ: 2, speed: 14, vert: 2, strength: -14, stamina: 6 },
    SG: { three: 11, mid: 8, layup: 6, close: -4, ft: 7, pass: 2, handle: 8, post: -12, offIQ: 4, orb: -14, drb: -8, perimD: 4, poaD: 6, lateral: 9, hipFluidity: 10, intD: -14, steal: 5, block: -16, defIQ: 2, speed: 10, vert: 8, strength: -8, stamina: 6 },
    SF: { three: 5, mid: 4, layup: 5, close: 2, ft: 2, pass: 0, handle: 2, post: -2, offIQ: 2, orb: -2, drb: 0, perimD: 5, poaD: 6, lateral: 5, hipFluidity: 6, intD: -2, steal: 2, block: -4, defIQ: 4, speed: 4, vert: 6, strength: 2, stamina: 4 },
    PF: { three: -3, mid: 0, layup: 2, close: 8, ft: -4, pass: -6, handle: -8, post: 10, offIQ: 0, orb: 10, drb: 10, perimD: -5, poaD: -4, lateral: -4, hipFluidity: -5, intD: 8, steal: -6, block: 8, defIQ: 2, speed: -5, vert: 1, strength: 10, stamina: 1 },
    C:  { three: -12, mid: -8, layup: 0, close: 14, ft: -10, pass: -10, handle: -16, post: 16, offIQ: -2, orb: 16, drb: 16, perimD: -14, poaD: -12, lateral: -14, hipFluidity: -16, intD: 16, steal: -12, block: 18, defIQ: 2, speed: -14, vert: -4, strength: 16, stamina: -2 },
  }[pos];

  // Signature archetype boosts for parody stars (e.g. S. Curvy = lethal 3PT, V. Wemby = elite rim protector)
  const styleBoost = {
    '3pt':   { three: 14, ft: 8, offIQ: 5 },
    'big3':  { three: 18, ft: 8, mid: 6 },
    'slash': { layup: 11, vert: 12, speed: 8, close: 6, hipFluidity: 8, lateral: 6 },
    'play':  { pass: 14, handle: 11, offIQ: 8 },
    'post':  { post: 12, close: 10, mid: 5, strength: 8 },
    'def':   { perimD: 12, poaD: 16, lateral: 14, hipFluidity: 12, steal: 9, defIQ: 9 },
    'rim':   { block: 16, intD: 13, drb: 7, orb: 6 },
    'reb':   { drb: 14, orb: 12, strength: 8 },
    'all':   { three: 6, mid: 6, layup: 6, pass: 6, perimD: 6, poaD: 6, lateral: 6, hipFluidity: 6, offIQ: 7 },
  }[styleTag] || {};

  // Add subtle player archetype variance
  const wildThree = !styleTag && Math.random() < 0.25 ? randInt(10, 20) : 0;
  const wildDef = !styleTag && Math.random() < 0.22 ? randInt(8, 16) : 0;
  const wildPlay = !styleTag && Math.random() < 0.18 ? randInt(8, 16) : 0;

  // Target raw average to hit targetOvr after formula
  const rawCenter = (targetOvr + 7) / 1.13;
  const attrs = {};
  const keys = Object.keys(bias);
  for (const k of keys) {
    let val = rawCenter + bias[k] + (styleBoost[k] || 0) + gauss(0, styleTag ? 4.5 : 7.5);
    if (k === 'three') val += wildThree;
    if (k === 'perimD' || k === 'poaD' || k === 'lateral' || k === 'hipFluidity' || k === 'intD' || k === 'block') val += wildDef * 0.7;
    if (k === 'pass' || k === 'handle') val += wildPlay * 0.7;
    attrs[k] = clamp(Math.round(val), 32, 99);
  }
  // Keep physicals grounded with age
  if (finalAge >= 32) {
    attrs.speed = clamp(attrs.speed - (finalAge - 31) * (styleTag === 'all' ? 1.5 : 3), 38, 92);
    attrs.lateral = clamp(attrs.lateral - (finalAge - 31) * (styleTag === 'all' ? 1.2 : 2.5), 38, 92);
    attrs.hipFluidity = clamp(attrs.hipFluidity - (finalAge - 31) * (styleTag === 'all' ? 1.2 : 2.5), 38, 92);
    attrs.vert = clamp(attrs.vert - (finalAge - 31) * (styleTag === 'all' ? 1.5 : 3), 38, 92);
    attrs.offIQ = clamp(attrs.offIQ + 5, 50, 99);
    attrs.defIQ = clamp(attrs.defIQ + 4, 50, 99);
  }

  // Re-calibrate gently so generated OVR closely matches targetOvr
  let curOvr = calcOverall(attrs, pos);
  let diff = targetOvr - curOvr;
  let guard = 0;
  while (Math.abs(diff) > 1 && guard < 12) {
    const nudge = Math.sign(diff) * Math.min(Math.abs(diff), 4);
    for (const k of ['three', 'mid', 'layup', 'close', 'pass', 'handle', 'post', 'perimD', 'poaD', 'lateral', 'hipFluidity', 'intD', 'drb', 'offIQ', 'defIQ']) {
      attrs[k] = clamp(attrs[k] + nudge, 32, 99);
    }
    curOvr = calcOverall(attrs, pos);
    diff = targetOvr - curOvr;
    guard++;
  }

  const ovr = calcOverall(attrs, pos);
  const upside = finalAge <= 21 ? randInt(4, 22) : finalAge <= 24 ? randInt(2, 13) : finalAge <= 27 ? randInt(0, 6) : 0;
  const potential = clamp(ovr + upside, ovr, 99);

  // Tendencies sum doesn't need to be exact 100 — used proportionally
  const tendencies = {
    three: clamp(Math.round((attrs.three - 45) * 1.15 + rand(-8, 10)), 4, 72),
    mid: clamp(Math.round((attrs.mid - 42) * 0.65 + rand(-6, 8)), 6, 44),
    drive: clamp(Math.round((attrs.layup - 42) * 0.9 + (pos === 'PG' || pos === 'SG' ? 12 : 2) + rand(-6, 8)), 10, 60),
    post: clamp(Math.round((attrs.post - 42) * 0.85 + (pos === 'C' || pos === 'PF' ? 12 : -8) + rand(-5, 6)), 2, 52),
  };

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

  return player;
}

export function generateDraftClass(year, count = 64) {
  const prospects = [];
  const usedNames = new Set();
  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[i % 5];
    let targetOvr;
    if (i < 2) targetOvr = randInt(77, 82);      // generational/top lottery
    else if (i < 6) targetOvr = randInt(73, 78); // lottery studs
    else if (i < 14) targetOvr = randInt(69, 75);
    else if (i < 30) targetOvr = randInt(65, 72);
    else targetOvr = randInt(58, 67);
    const p = generatePlayer({
      pos,
      targetOvr,
      age: Math.random() < 0.55 ? 19 : Math.random() < 0.8 ? 20 : randInt(21, 22),
      isProspect: true,
      seasonYear: year,
      usedNames,
    });
    // Ensure high upside for top prospects
    if (i < 5) p.potential = clamp(Math.max(p.potential, randInt(89, 97)), p.ovr + 6, 99);
    else if (i < 14) p.potential = clamp(Math.max(p.potential, randInt(82, 92)), p.ovr + 4, 98);
    else if (i < 30) p.potential = clamp(Math.max(p.potential, randInt(75, 86)), p.ovr + 2, 94);
    else p.potential = clamp(p.potential, p.ovr, 86);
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

export function generateBalancedSchedule(teams, seasonYear) {
  // Authentic 82-game schedule approximation:
  // Each team plays 82 games (41 home, 41 away), balanced across conference & inter-conference.
  const games = [];
  const counts = {};
  const homeCounts = {};
  teams.forEach(t => {
    counts[t.id] = 0;
    homeCounts[t.id] = 0;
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

  games.sort((a, b) => a.day - b.day);
  return games;
}

export function createNewLeague({ userTeamId = 'BOS', seasonYear = 2026, difficulty = 'Pro', quarterMinutes = 12 } = {}) {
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
      status: tpl.tier === 'contender' ? 'Contender' : tpl.tier === 'playoff' ? 'Buyer' : tpl.tier === 'bubble' ? 'Balanced' : 'Rebuilder',
      record: { wins: 0, losses: 0, homeW: 0, homeL: 0, awayW: 0, awayL: 0, confW: 0, confL: 0, streak: 0, last10: [] },
      stats: {
        gp: 0, ptsFor: 0, ptsAgainst: 0, poss: 0,
        fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
        oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0,
        oppFgm: 0, oppFga: 0, oppTpm: 0, oppTpa: 0, oppFtm: 0, oppFta: 0,
        oppOreb: 0, oppDreb: 0, oppTov: 0,
      },
      championships: 0,
    };
  });

  const players = [];
  for (const tpl of TEAM_TEMPLATES) {
    const roster = generateRosterForTeam(tpl, seasonYear, usedNames);
    players.push(...roster);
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

  const draftPicks = createInitialPicks(teams, seasonYear);
  const schedule = generateBalancedSchedule(teams, seasonYear);
  const draftClass = generateDraftClass(seasonYear, 64);

  return {
    id: nextId('lg'),
    name: `${seasonYear} Hardwood Dynasty`,
    version: 1,
    seasonYear,
    currentDay: 1,
    phase: 'regular', // 'regular' | 'playin' | 'playoffs' | 'awards' | 'lottery' | 'draft' | 'freeagency' | 'progression'
    userTeamId,
    settings: {
      difficulty,      // 'Rookie' | 'Pro' | 'All-Star' | 'Hall of Fame'
      quarterMinutes,  // 2 | 4 | 6 | 12 (live playable clock)
      autoSave: true,
      soundOn: true,
    },
    teams,
    players,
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
}
