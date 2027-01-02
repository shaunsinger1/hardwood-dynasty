// 80-Official NBA Referee Crew Engine
// Handles generation (Senior, Veteran, Rookie), 10 traits (1-99), 3-person crew assignment,
// contact-play officiating (true foul -> accuracy/tightness/drift/bias roll), Heat meter,
// grudge memory carryover, season/career stat tracking, and aging/progression/turnover.

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function rand(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

function randInt(lo, hi) {
  return Math.floor(rand(lo, hi + 1));
}

function gauss(mean = 0, std = 1) {
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

let _refSeq = 1;
function nextRefId() {
  return `ref_${Date.now().toString(36)}_${(_refSeq++).toString(36)}`;
}

export const REF_COUNT = 80;

export const REF_TRAIT_DEFS = [
  { key: 'accuracy', label: 'Accuracy', short: 'ACC', desc: 'Base rate of correct calls on contact plays.' },
  { key: 'whistleTightness', label: 'Whistle Tightness', short: 'TGH', desc: 'How much contact triggers a foul whistle (higher = tighter).' },
  { key: 'consistency', label: 'Consistency', short: 'CON', desc: 'Whether the foul standard holds steady all game.' },
  { key: 'techThreshold', label: 'Tech Threshold', short: 'TCH', desc: 'Tolerance for complaining (higher = calmer, fewer quick techs).' },
  { key: 'gameControl', label: 'Game Control', short: 'CTL', desc: 'Ability to cool chippy games down before they boil over.' },
  { key: 'starDeference', label: 'Star Deference', short: 'STR', desc: 'Benefit of the doubt given to superstars on 50/50 calls.' },
  { key: 'homeCrowdSusceptibility', label: 'Home Crowd Tilt', short: 'HME', desc: 'Subtle tilt toward the home team under loud crowd noise.' },
  { key: 'composure', label: 'Composure', short: 'CMP', desc: 'Accuracy late in close or hostile playoff-style games.' },
  { key: 'stamina', label: 'Stamina', short: 'STM', desc: 'Late-game positioning & missed-call resistance, especially for older refs.' },
  { key: 'grudgeMemory', label: 'Grudge Memory', short: 'GRD', desc: 'Carryover from past run-ins with players or coaches.' },
];

export const REF_TRAIT_KEYS = REF_TRAIT_DEFS.map(d => d.key);

const FIRST_NAMES = [
  'Scott', 'Tony', 'Marc', 'Zach', 'James', 'Josh', 'Ben', 'Courtney', 'Sean', 'Kevin',
  'David', 'Eric', 'John', 'Bill', 'Rodney', 'Tre', 'Tyler', 'Natalie', 'Lauren', 'Ashley',
  'Curtis', 'Mitchell', 'Brian', 'Kane', 'Jacyn', 'Brent', 'Gediminas', 'Karl', 'Pat', 'Mark',
  'Ray', 'Dedric', 'Phenizee', 'Marat', 'Nick', 'Aaron', 'Brandon', 'Matt', 'Brett', 'Jason',
  'Michael', 'Dan', 'Tom', 'Rob', 'Chris', 'Derek', 'Andre', 'Jamal', 'Carlos', 'Mateo',
  'Danielle', 'Simone', 'Jenna', 'Kelsey', 'Rachel', 'Evan', 'Lucas', 'Devon', 'Caleb', 'Jordan',
  'Trevor', 'Grant', 'Malik', 'Omar', 'Darius', 'Isaiah', 'Connor', 'Ryan', 'Gavin', 'Cole',
  'Sasha', 'Viktor', 'Luka', 'Marco', 'Nolan', 'Wesley', 'Hector', 'Adrian', 'Miles', 'Seth',
];

const LAST_NAMES = [
  'Foster', 'Brothers', 'Davis', 'Zarba', 'Capers', 'Tiven', 'Taylor', 'Kirkland', 'Wright', 'Cutler',
  'Guthrie', 'Dalen', 'Goble', 'Kennedy', 'Mott', 'Maddox', 'Ford', 'Sago', 'Holtkamp', 'Moyer-Gleich',
  'Blair', 'Ervin', 'Forte', 'Fitzgerald', 'Goble', 'Barnaky', 'Petraitis', 'Lane', 'Fraher', 'Lindsay',
  'Acosta', 'Taylor', 'Ransom', 'Kogut', 'Buchert', 'Smith', 'Adair', 'Boland', 'Nansel', 'Goldenberg',
  'Malloy', 'Corcoran', 'Washington', 'Callahan', 'Richardson', 'Phillips', 'Horton', 'Bauer', 'Hanson', 'Lopez',
  'Morales', 'Bennett', 'Brooks', 'Griffin', 'Hayes', 'Henderson', 'Jenkins', 'Kelley', 'Mitchell', 'Monroe',
  'Norris', 'Owens', 'Parker', 'Pierce', 'Porter', 'Powell', 'Reynolds', 'Sanders', 'Simmons', 'Stevens',
  'Turner', 'Vargas', 'Walker', 'Warren', 'Watkins', 'Webb', 'West', 'Wheeler', 'Willis', 'Young',
];

// Flavorful senior crew chief archetypes inspired by real NBA officiating profiles
const SENIOR_CREW_PROFILES = [
  { name: 'S. Fosters', age: 58, exp: 28, number: 48, ratings: { accuracy: 81, whistleTightness: 58, consistency: 72, techThreshold: 38, gameControl: 84, starDeference: 54, homeCrowdSusceptibility: 42, composure: 82, stamina: 56, grudgeMemory: 86 } },
  { name: 'T. Broths', age: 60, exp: 29, number: 25, ratings: { accuracy: 76, whistleTightness: 68, consistency: 64, techThreshold: 32, gameControl: 78, starDeference: 61, homeCrowdSusceptibility: 52, composure: 75, stamina: 52, grudgeMemory: 88 } },
  { name: 'M. Daviz', age: 57, exp: 26, number: 8, ratings: { accuracy: 86, whistleTightness: 48, consistency: 84, techThreshold: 64, gameControl: 88, starDeference: 52, homeCrowdSusceptibility: 40, composure: 87, stamina: 60, grudgeMemory: 52 } },
  { name: 'Z. Zarbo', age: 50, exp: 21, number: 15, ratings: { accuracy: 89, whistleTightness: 52, consistency: 86, techThreshold: 58, gameControl: 89, starDeference: 56, homeCrowdSusceptibility: 43, composure: 90, stamina: 74, grudgeMemory: 56 } },
  { name: 'J. Capers', age: 63, exp: 29, number: 19, ratings: { accuracy: 87, whistleTightness: 50, consistency: 83, techThreshold: 68, gameControl: 92, starDeference: 55, homeCrowdSusceptibility: 44, composure: 88, stamina: 54, grudgeMemory: 46 } },
  { name: 'J. Tivenn', age: 47, exp: 16, number: 58, ratings: { accuracy: 88, whistleTightness: 54, consistency: 85, techThreshold: 56, gameControl: 84, starDeference: 54, homeCrowdSusceptibility: 46, composure: 86, stamina: 79, grudgeMemory: 50 } },
  { name: 'D. Guthry', age: 51, exp: 19, number: 16, ratings: { accuracy: 85, whistleTightness: 55, consistency: 81, techThreshold: 61, gameControl: 85, starDeference: 57, homeCrowdSusceptibility: 45, composure: 84, stamina: 72, grudgeMemory: 49 } },
  { name: 'B. Kenned', age: 59, exp: 27, number: 55, ratings: { accuracy: 85, whistleTightness: 46, consistency: 82, techThreshold: 74, gameControl: 87, starDeference: 50, homeCrowdSusceptibility: 41, composure: 85, stamina: 59, grudgeMemory: 38 } },
];

export function emptyRefStats() {
  return {
    games: 0,
    crewChiefGames: 0,
    playoffGames: 0,
    totalChecks: 0,
    correctCalls: 0,
    missedCalls: 0,
    phantomCalls: 0,
    foulsCalled: 0,
    homeFouls: 0,
    awayFouls: 0,
    techsCalled: 0,
    ejections: 0,
    flagrants: 0,
    closeGameChecks: 0,
    closeGameCorrect: 0,
    starFavorCalls: 0,
    grudgeCalls: 0,
    heatSum: 0,
    peakHeat: 0,
    escalations: 0, // games where heat >= 70
    controversies: 0, // late close-game blown/phantom calls triggering media drama
    challengesAgainst: 0,
    overturnedCalls: 0,
  };
}

export function calcRefOvr(ratings) {
  if (!ratings) return 65;
  // Whistle tightness, starDeference, homeCrowd, grudgeMemory are style/bias traits rather than pure "skill"
  // so OVR reflects officiating competence & reliability
  const core =
    (ratings.accuracy ?? 70) * 0.30 +
    (ratings.consistency ?? 70) * 0.20 +
    (ratings.gameControl ?? 70) * 0.18 +
    (ratings.composure ?? 70) * 0.16 +
    (ratings.stamina ?? 70) * 0.08 +
    (ratings.techThreshold ?? 55) * 0.08;
  // Slight penalty for extreme bias traits
  const biasPenalty = Math.max(0, ((ratings.homeCrowdSusceptibility ?? 50) - 58) * 0.08)
    + Math.max(0, ((ratings.starDeference ?? 55) - 62) * 0.06);
  return Math.round(clamp(core - biasPenalty, 30, 99));
}

export function getRefTier(ref) {
  if (!ref) return 'Official';
  if (ref.exp <= 2) return 'Rookie';
  if (ref.exp >= 12 || ref.isCrewChiefEligible) return 'Senior';
  return 'Veteran';
}

export function generateReferee({ tier = 'veteran', usedNames = new Set(), usedNumbers = new Set(), preset = null, seasonYear = 2026 } = {}) {
  let name;
  let number;
  let age;
  let exp;
  let ratings;

  if (preset) {
    name = preset.name;
    number = preset.number;
    age = preset.age;
    exp = preset.exp;
    ratings = { ...preset.ratings };
  } else {
    for (let tries = 0; tries < 40; tries++) {
      const f = FIRST_NAMES[randInt(0, FIRST_NAMES.length - 1)];
      const l = LAST_NAMES[randInt(0, LAST_NAMES.length - 1)];
      const cand = `${f[0]}. ${l}`;
      if (!usedNames.has(cand)) { name = cand; break; }
    }
    if (!name) name = `Official ${randInt(100, 999)}`;

    for (let tries = 0; tries < 120; tries++) {
      const cand = randInt(1, 99);
      if (!usedNumbers.has(cand)) { number = cand; break; }
    }
    if (number == null) number = randInt(1, 99);

    if (tier === 'senior') {
      age = randInt(46, 62);
      exp = randInt(13, Math.min(28, age - 25));
      ratings = {
        accuracy: Math.round(clamp(gauss(81, 6), 62, 94)),
        whistleTightness: Math.round(clamp(gauss(52, 11), 24, 82)),
        consistency: Math.round(clamp(gauss(78, 7), 56, 94)),
        techThreshold: Math.round(clamp(gauss(56, 13), 24, 88)),
        gameControl: Math.round(clamp(gauss(82, 7), 58, 96)),
        starDeference: Math.round(clamp(gauss(56, 11), 28, 84)),
        homeCrowdSusceptibility: Math.round(clamp(gauss(45, 10), 18, 76)),
        composure: Math.round(clamp(gauss(81, 7), 58, 95)),
        stamina: Math.round(clamp(gauss(62 - Math.max(0, age - 50) * 1.1, 8), 32, 86)),
        grudgeMemory: Math.round(clamp(gauss(54, 15), 18, 92)),
      };
    } else if (tier === 'rookie') {
      age = randInt(26, 33);
      exp = randInt(0, 2);
      ratings = {
        accuracy: Math.round(clamp(gauss(63, 7), 44, 79)),
        whistleTightness: Math.round(clamp(gauss(54, 12), 25, 84)),
        consistency: Math.round(clamp(gauss(56, 8), 36, 75)),
        techThreshold: Math.round(clamp(gauss(50, 12), 24, 80)),
        gameControl: Math.round(clamp(gauss(52, 8), 32, 72)),
        starDeference: Math.round(clamp(gauss(62, 11), 34, 88)),
        homeCrowdSusceptibility: Math.round(clamp(gauss(62, 10), 36, 88)),
        composure: Math.round(clamp(gauss(53, 8), 34, 74)),
        stamina: Math.round(clamp(gauss(88, 6), 72, 99)),
        grudgeMemory: Math.round(clamp(gauss(44, 12), 15, 78)),
      };
    } else {
      age = randInt(34, 47);
      exp = randInt(4, 12);
      ratings = {
        accuracy: Math.round(clamp(gauss(74, 7), 54, 89)),
        whistleTightness: Math.round(clamp(gauss(53, 11), 25, 82)),
        consistency: Math.round(clamp(gauss(70, 8), 48, 88)),
        techThreshold: Math.round(clamp(gauss(55, 12), 24, 86)),
        gameControl: Math.round(clamp(gauss(70, 8), 48, 88)),
        starDeference: Math.round(clamp(gauss(55, 10), 28, 82)),
        homeCrowdSusceptibility: Math.round(clamp(gauss(52, 10), 24, 80)),
        composure: Math.round(clamp(gauss(71, 8), 48, 89)),
        stamina: Math.round(clamp(gauss(78, 7), 58, 95)),
        grudgeMemory: Math.round(clamp(gauss(48, 13), 16, 86)),
      };
    }
  }

  usedNames.add(name);
  usedNumbers.add(number);

  const ref = {
    id: nextRefId(),
    name,
    number,
    age,
    exp,
    hireYear: seasonYear - exp,
    tier: exp <= 2 ? 'Rookie' : exp >= 12 ? 'Senior' : 'Veteran',
    isCrewChiefEligible: exp >= 11 || tier === 'senior',
    potential: Math.round(clamp(calcRefOvr(ratings) + (tier === 'rookie' ? randInt(10, 22) : tier === 'veteran' ? randInt(2, 11) : randInt(0, 3)), 55, 96)),
    ratings,
    ovr: calcRefOvr(ratings),
    seasonStats: emptyRefStats(),
    careerStats: emptyRefStats(),
    careerHistory: [], // [{ year, age, ovr, tier, ...seasonStats }]
    grudges: {},       // { [entityId]: { level: 0..100, label, lastDay, season } }
  };
  return ref;
}

export function generateRefereePool(seasonYear = 2026, count = REF_COUNT) {
  const usedNames = new Set();
  const usedNumbers = new Set();
  const refs = [];

  for (const preset of SENIOR_CREW_PROFILES) {
    if (refs.length >= count) break;
    refs.push(generateReferee({ tier: 'senior', usedNames, usedNumbers, preset, seasonYear }));
  }

  // Fill up to 24 seniors, 38 veterans, 18 rookies (total 80)
  const targetSenior = Math.min(24, count);
  const targetVet = Math.min(38, Math.max(0, count - targetSenior));

  while (refs.length < targetSenior) {
    refs.push(generateReferee({ tier: 'senior', usedNames, usedNumbers, seasonYear }));
  }
  while (refs.length < targetSenior + targetVet) {
    refs.push(generateReferee({ tier: 'veteran', usedNames, usedNumbers, seasonYear }));
  }
  while (refs.length < count) {
    refs.push(generateReferee({ tier: 'rookie', usedNames, usedNumbers, seasonYear }));
  }

  return refs;
}

export const PLAYOFF_REF_POOL_SIZE = 35;

export function scoreToLetterGrade(score) {
  if (score >= 94) return 'A+';
  if (score >= 89) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 81) return 'B+';
  if (score >= 76) return 'B';
  if (score >= 72) return 'B-';
  if (score >= 68) return 'C+';
  if (score >= 63) return 'C';
  if (score >= 59) return 'C-';
  if (score >= 54) return 'D+';
  if (score >= 50) return 'D';
  if (score >= 46) return 'D-';
  return 'F';
}

// Live officiating performance grade (A+ to F) based on season call accuracy, clutch accuracy, control, overturned calls & controversies
export function calcRefGrade(ref) {
  if (!ref) return { letter: 'B', score: 76, color: 'var(--accent-info)' };
  const s = ref.seasonStats || {};
  const games = s.games || 0;
  if (games < 3 || (s.totalChecks || 0) < 20) {
    // Early season falls back to base OVR rating
    const base = Math.round(clamp(ref.ovr ?? 70, 35, 97));
    const letter = scoreToLetterGrade(base);
    const color = base >= 85 ? 'var(--accent-gold)' : base >= 72 ? 'var(--accent-win)' : base >= 59 ? 'var(--accent-info)' : 'var(--accent-loss)';
    return { letter, score: base, color };
  }
  const acc = s.correctCalls / Math.max(1, s.totalChecks); // ~0.88..0.96
  const closeAcc = s.closeGameChecks >= 4 ? (s.closeGameCorrect / s.closeGameChecks) : acc;
  const escRate = (s.escalations || 0) / Math.max(1, games);
  const contRate = (s.controversies || 0) / Math.max(1, games);
  const ovRate = (s.overturnedCalls || 0) / Math.max(1, games);
  const raw = 60 + (acc - 0.88) * 340 + (closeAcc - 0.88) * 140 - escRate * 28 - contRate * 32 - ovRate * 16;
  const score = Math.round(clamp(raw, 30, 99));
  const letter = scoreToLetterGrade(score);
  const color = score >= 85 ? 'var(--accent-gold)' : score >= 72 ? 'var(--accent-win)' : score >= 59 ? 'var(--accent-info)' : 'var(--accent-loss)';
  return { letter, score, color };
}

// Rank officials by combination of best (OVR + live season Grade) + most senior (experience) to select the 35 postseason refs
export function calcPlayoffSelectionScore(ref) {
  if (!ref) return 0;
  const grade = calcRefGrade(ref).score;
  const ovrPart = (ref.ovr ?? 65) * 0.44 + grade * 0.28;
  const seniorPart = Math.min(26, ref.exp ?? 0) * 1.45;
  const compPart = (ref.ratings?.composure ?? 65) * 0.10;
  return ovrPart + seniorPart + compPart;
}

export function getPlayoffRefereePool(refs, count = PLAYOFF_REF_POOL_SIZE) {
  if (!Array.isArray(refs)) return [];
  const ranked = [...refs].sort((a, b) => calcPlayoffSelectionScore(b) - calcPlayoffSelectionScore(a));
  const topIds = new Set(ranked.slice(0, count).map(r => r.id));
  for (const r of refs) r.playoffEligible = topIds.has(r.id);
  return ranked.slice(0, count);
}

export function ensureLeagueReferees(league) {
  if (!league) return [];
  if (!Array.isArray(league.referees) || league.referees.length === 0) {
    league.referees = generateRefereePool(league.seasonYear || 2026, REF_COUNT);
  }
  for (const r of league.referees) {
    if (!r.ratings) {
      r.ratings = {
        accuracy: 72, whistleTightness: 52, consistency: 68, techThreshold: 55,
        gameControl: 68, starDeference: 55, homeCrowdSusceptibility: 50,
        composure: 68, stamina: 72, grudgeMemory: 48,
      };
    }
    if (typeof r.ovr !== 'number') r.ovr = calcRefOvr(r.ratings);
    if (!r.seasonStats) r.seasonStats = emptyRefStats();
    if (!r.careerStats) r.careerStats = emptyRefStats();
    if (!Array.isArray(r.careerHistory)) r.careerHistory = [];
    if (!r.grudges) r.grudges = {};
    r.tier = getRefTier(r);
  }
  getPlayoffRefereePool(league.referees, PLAYOFF_REF_POOL_SIZE);
  return league.referees;
}

// Assign a fresh 3-person officiating crew (1 Crew Chief + 2 officials) to a game
// Postseason games draw strictly from the top 35 best/graded/most-senior officials.
export function assignRefereeCrew(refs, { isPlayoff = false, excludeIds = new Set(), initialHeat = null, forcedIds = null } = {}) {
  if (!Array.isArray(refs) || refs.length < 3) return null;

  let chief = null, ref2 = null, ref3 = null;
  if (Array.isArray(forcedIds) && forcedIds.length === 3) {
    const byId = new Map(refs.map(r => [r.id, r]));
    const picked = forcedIds.map(id => byId.get(id)).filter(Boolean);
    if (picked.length === 3) [chief, ref2, ref3] = picked;
  }

  if (!chief || !ref2 || !ref3) {
    const baseList = isPlayoff ? getPlayoffRefereePool(refs, PLAYOFF_REF_POOL_SIZE) : refs;
    const available = baseList.filter(r => !excludeIds.has(r.id));
    const pool = available.length >= 3 ? available : baseList;

    // Crew Chief: drawn from Senior / Crew Chief eligible officials
    let chiefs = pool.filter(r => r.isCrewChiefEligible || r.tier === 'Senior');
    if (chiefs.length === 0) chiefs = [...pool].sort((a, b) => calcPlayoffSelectionScore(b) - calcPlayoffSelectionScore(a)).slice(0, 12);

    const pickWeightedRef = (list, playoffBoost = false) => {
      const weights = list.map(r => {
        const gp = playoffBoost ? (r.seasonStats?.playoffGames || 0) : (r.seasonStats?.games || 0);
        const loadPenalty = 1 / (1 + gp * (playoffBoost ? 0.35 : 0.06));
        const skill = playoffBoost ? Math.pow(Math.max(40, calcPlayoffSelectionScore(r)), 1.6) : Math.max(20, r.ovr);
        return skill * loadPenalty;
      });
      const sum = weights.reduce((a, b) => a + b, 0);
      let rv = Math.random() * sum;
      for (let i = 0; i < list.length; i++) {
        rv -= weights[i];
        if (rv <= 0) return list[i];
      }
      return list[0];
    };

    chief = pickWeightedRef(chiefs, isPlayoff);
    const remaining1 = pool.filter(r => r.id !== chief.id);
    ref2 = pickWeightedRef(remaining1, isPlayoff);
    const remaining2 = remaining1.filter(r => r.id !== ref2.id);
    ref3 = pickWeightedRef(remaining2, isPlayoff);
  }

  // Crew Chief's Game Control counts most (55% / 22.5% / 22.5%)
  const crewGameControl = Math.round(
    chief.ratings.gameControl * 0.55 + ref2.ratings.gameControl * 0.225 + ref3.ratings.gameControl * 0.225
  );
  const crewTechThreshold = Math.round(
    chief.ratings.techThreshold * 0.45 + ref2.ratings.techThreshold * 0.275 + ref3.ratings.techThreshold * 0.275
  );
  const crewConsistency = Math.round(
    chief.ratings.consistency * 0.40 + ref2.ratings.consistency * 0.30 + ref3.ratings.consistency * 0.30
  );
  const crewTightness = Math.round(
    (chief.ratings.whistleTightness + ref2.ratings.whistleTightness + ref3.ratings.whistleTightness) / 3
  );
  const crewAccuracy = Math.round(
    (chief.ratings.accuracy + ref2.ratings.accuracy + ref3.ratings.accuracy) / 3
  );
  const crewStarDef = Math.round(
    (chief.ratings.starDeference + ref2.ratings.starDeference + ref3.ratings.starDeference) / 3
  );
  const crewHomeTilt = Math.round(
    (chief.ratings.homeCrowdSusceptibility + ref2.ratings.homeCrowdSusceptibility + ref3.ratings.homeCrowdSusceptibility) / 3
  );
  const crewComposure = Math.round(
    (chief.ratings.composure + ref2.ratings.composure + ref3.ratings.composure) / 3
  );

  // Initial standard drift set by consistency (lower consistency = wider drift)
  const driftRange = ((100 - crewConsistency) / 100) * 0.055;
  const startHeat = typeof initialHeat === 'number' ? clamp(Math.round(initialHeat), 0, 100) : (isPlayoff ? 24 : 10);

  return {
    ids: [chief.id, ref2.id, ref3.id],
    chiefId: chief.id,
    members: [
      { id: chief.id, name: chief.name, number: chief.number, tier: chief.tier, ovr: chief.ovr, grade: calcRefGrade(chief).letter, role: 'Crew Chief', ratings: { ...chief.ratings } },
      { id: ref2.id, name: ref2.name, number: ref2.number, tier: ref2.tier, ovr: ref2.ovr, grade: calcRefGrade(ref2).letter, role: 'Referee', ratings: { ...ref2.ratings } },
      { id: ref3.id, name: ref3.name, number: ref3.number, tier: ref3.tier, ovr: ref3.ovr, grade: calcRefGrade(ref3).letter, role: 'Umpire', ratings: { ...ref3.ratings } },
    ],
    crewGameControl,
    crewTechThreshold,
    crewConsistency,
    crewTightness,
    crewAccuracy,
    crewStarDef,
    crewHomeTilt,
    crewComposure,
    driftRange,
    // In-game dynamic state
    standardDrift: rand(-driftRange, driftRange),
    heat: startHeat,
    peakHeat: startHeat,
    statsById: {
      [chief.id]: { totalChecks: 0, correctCalls: 0, missedCalls: 0, phantomCalls: 0, foulsCalled: 0, homeFouls: 0, awayFouls: 0, techsCalled: 0, ejections: 0, flagrants: 0, closeGameChecks: 0, closeGameCorrect: 0, starFavorCalls: 0, grudgeCalls: 0, controversies: 0, challengesAgainst: 0, overturnedCalls: 0 },
      [ref2.id]: { totalChecks: 0, correctCalls: 0, missedCalls: 0, phantomCalls: 0, foulsCalled: 0, homeFouls: 0, awayFouls: 0, techsCalled: 0, ejections: 0, flagrants: 0, closeGameChecks: 0, closeGameCorrect: 0, starFavorCalls: 0, grudgeCalls: 0, controversies: 0, challengesAgainst: 0, overturnedCalls: 0 },
      [ref3.id]: { totalChecks: 0, correctCalls: 0, missedCalls: 0, phantomCalls: 0, foulsCalled: 0, homeFouls: 0, awayFouls: 0, techsCalled: 0, ejections: 0, flagrants: 0, closeGameChecks: 0, closeGameCorrect: 0, starFavorCalls: 0, grudgeCalls: 0, controversies: 0, challengesAgainst: 0, overturnedCalls: 0 },
    },
    grudgeEvents: [], // [{ refId, entityId, label, delta }]
    controversies: [], // [{ officialName, kind, q, clock, text }]
  };
}

// Pregame Referee Scouting Card: produces crisp scouting tags + coach gameplan recommendations!
export function buildCrewScoutingReport(crew) {
  if (!crew) return null;
  const tags = [];
  const tips = [];

  if ((crew.crewTightness ?? 52) >= 59) {
    tags.push({ text: 'Tight Whistle', cls: 'tag-gold' });
    tips.push('Attack the rim to draw FTs & play less physical on defense.');
  } else if ((crew.crewTightness ?? 52) <= 45) {
    tags.push({ text: "Lets 'Em Play", cls: 'tag-win' });
    tips.push('Physical defense & crashing the glass are rewarded tonight.');
  } else {
    tags.push({ text: 'Balanced Whistle', cls: 'tag-info' });
  }

  if ((crew.crewTechThreshold ?? 55) <= 46) {
    tags.push({ text: 'Quick With Techs', cls: 'tag-loss' });
    tips.push('Keep hotheads quiet & consider "Keep Composure" stance.');
  } else if ((crew.crewTechThreshold ?? 55) >= 66) {
    tags.push({ text: 'Patient With Chatter', cls: 'tag-win' });
  }

  if ((crew.crewGameControl ?? 70) <= 62) {
    tags.push({ text: 'Loose Game Control', cls: 'tag-loss' });
    tips.push('Chippiness can snowball fast — watch Heat & use timeouts.');
  } else if ((crew.crewGameControl ?? 70) >= 82) {
    tags.push({ text: 'Strong Crew Control', cls: 'tag-win' });
  }

  if ((crew.crewConsistency ?? 70) <= 62) {
    tags.push({ text: 'Drifting Standard', cls: 'tag-gold' });
  }
  if ((crew.crewStarDef ?? 55) >= 63) {
    tags.push({ text: 'Star-Friendly Calls', cls: 'tag-gold' });
    tips.push('Feed your top star on drives for 50/50 whistles.');
  }
  if ((crew.crewHomeTilt ?? 50) >= 59) {
    tags.push({ text: 'Home-Crowd Tilt', cls: 'tag-info' });
  }
  if ((crew.crewComposure ?? 70) >= 82) {
    tags.push({ text: 'Clutch Composure', cls: 'tag-win' });
  }

  const headline = tags.slice(0, 3).map(t => t.text).join(' · ');
  const coachAdvice = tips.length ? tips[0] : 'Standard whistle expected — play your normal gameplan.';
  return { headline, tags, tips, coachAdvice };
}

// Pre-assign & persist a deterministic 3-man crew onto an upcoming game so the pregame scouting card matches the actual game crew!
export function ensureGameAssignedCrew(league, game) {
  if (!league || !game) return null;
  const refs = ensureLeagueReferees(league);
  const isPlayoff = game.type === 'playoff' || game.type === 'playin';
  if (Array.isArray(game.assignedCrewIds) && game.assignedCrewIds.length === 3) {
    return assignRefereeCrew(refs, { isPlayoff, forcedIds: game.assignedCrewIds });
  }
  const crew = assignRefereeCrew(refs, { isPlayoff });
  if (crew?.ids?.length === 3) {
    game.assignedCrewIds = [...crew.ids];
  }
  return crew;
}

// Re-roll the crew's call-standard drift at each quarter break (or rarely mid-game)
export function driftCrewStandard(crew) {
  if (!crew) return;
  const r = crew.driftRange || 0.02;
  crew.standardDrift = clamp(crew.standardDrift * 0.4 + rand(-r, r), -0.05, 0.05);
}

// Cool down or let Heat snowball based on crew chief's Game Control (plus optional extraCool from stances/timeouts)
export function tickCrewHeat(crew, delta = 0, extraCool = 0) {
  if (!crew) return 0;
  if (delta > 0) {
    // Weak crew amplifies escalations; strong crew dampens them
    const ctrlFactor = clamp(1.28 - (crew.crewGameControl - 55) * 0.011, 0.68, 1.38);
    crew.heat = clamp(crew.heat + delta * ctrlFactor, 0, 100);
  } else if (delta < 0) {
    // Direct cooling (timeouts, subbing out hothead, veteran leader stepping in)
    crew.heat = clamp(crew.heat + delta, 0, 100);
  } else {
    // Natural cooling between possessions (faster with high crewGameControl; weak crews let heat linger)
    const cool = Math.max(0.02, 0.02 + (crew.crewGameControl / 100) * 0.08 + extraCool);
    crew.heat = Math.max(0, crew.heat - cool);
  }
  if (crew.heat > (crew.peakHeat || 0)) crew.peakHeat = crew.heat;
  return crew.heat;
}

// Pick which official on the 3-person crew makes the call (Crew Chief slightly higher share)
export function pickCallingOfficial(crew) {
  if (!crew?.members?.length) return null;
  const r = Math.random();
  if (r < 0.38) return crew.members[0];
  if (r < 0.69) return crew.members[1];
  return crew.members[2];
}

// Core contact-play officiating decision:
// 1. Caller already decided whether the contact was TRULY a foul (`isTrueFoul`)
// 2. Roll `accuracy`, adjusted by `whistleTightness`, `consistency` drift, late-game `stamina` & `composure`,
//    and strictly SMALL bias modifiers (`starDeference`, `homeCrowdSusceptibility`, `grudgeMemory`).
// Returns { called, isCorrect, isMissed, isPhantom, official, starFavor, grudgeTilt }
export function evaluateContactCall({
  crew,
  refMap = null,
  isTrueFoul,
  offPlayer = null,
  defPlayer = null,
  offSide = 'home',      // 'home' | 'away'
  quarter = 1,
  clock = 720,
  scoreDiff = 0,         // abs(home - away)
  crowdNoise = 0.65,     // 0..1 home arena intensity
  offCoachId = null,
  defCoachId = null,
  refWorkEdge = 0,       // -1..+1 subtle credibility nudge (earned by working ref on bad call, lost by crying wolf!)
}) {
  if (!crew) {
    return { called: isTrueFoul, isCorrect: true, isMissed: false, isPhantom: false, official: null, starFavor: false, grudgeTilt: false };
  }

  const off = pickCallingOfficial(crew);
  const tr = off.ratings;
  const refObj = refMap?.get(off.id) || null;
  const st = crew.statsById[off.id];

  // Late-game fatigue & close-game composure adjustments
  const isLate = quarter >= 4;
  const isClose = isLate && clock < 300 && Math.abs(scoreDiff) <= 8;
  const fatiguePen = isLate ? Math.max(0, (74 - tr.stamina) * 0.0014) : 0;
  const composurePen = isClose ? Math.max(0, (76 - tr.composure) * 0.0018) : 0;
  const ageLatePen = (isLate && refObj && refObj.age >= 54) ? Math.max(0, (refObj.age - 52) * 0.0015) : 0;

  // Base accuracy ~84% to ~95.5% (realistic NBA L2M/game accuracy)
  const accuracy = clamp(
    0.825 + (tr.accuracy - 50) * 0.0028 - fatiguePen - composurePen - ageLatePen,
    0.76,
    0.965
  );

  // Small whistle tightness & consistency drift (shifts whistle tendency on borderline plays)
  const tightnessShift = (tr.whistleTightness - 52) * 0.0012; // ±0.036 max
  const driftShift = crew.standardDrift || 0;                 // ±0.05 max

  // SMALL bias modifiers (strictly a few percent on 50/50 calls so players never feel cheated!)
  const offStar = (offPlayer?.ovr ?? 74) >= 86;
  const defStar = (defPlayer?.ovr ?? 74) >= 86;
  let starBias = 0;
  if (offStar && !defStar) starBias = ((tr.starDeference - 50) / 50) * 0.022;      // max ~±2.2%
  else if (defStar && !offStar) starBias = -((tr.starDeference - 50) / 50) * 0.020;

  // Home crowd susceptibility (positive helps home offense get whistle / home defense avoid whistle)
  const crowdStrength = clamp(crowdNoise + (isClose ? 0.25 : 0), 0.3, 1.15);
  const homeRaw = ((tr.homeCrowdSusceptibility - 45) / 55) * 0.022 * crowdStrength; // max ~±2.5%
  const homeBias = offSide === 'home' ? homeRaw : -homeRaw;

  // Grudge memory carryover from past run-ins with players or coaches
  let grudgeBias = 0;
  if (refObj?.grudges && tr.grudgeMemory >= 35) {
    const grMem = (tr.grudgeMemory - 25) / 74;
    const defG = Math.max(
      refObj.grudges[defPlayer?.id]?.level || 0,
      refObj.grudges[defCoachId]?.level || 0
    );
    const offG = Math.max(
      refObj.grudges[offPlayer?.id]?.level || 0,
      refObj.grudges[offCoachId]?.level || 0
    );
    // Defender with grudge slightly more likely to get whistled; offense with grudge less likely
    grudgeBias = clamp(((defG - offG) / 100) * 0.028 * grMem, -0.028, 0.028);
  }

  // Subtle credibility shift from working the ref (+1.6%) vs crying wolf on accurate calls (-1.6%)
  const workBias = clamp(refWorkEdge || 0, -1, 1) * 0.016;

  // Convert into whistle probability given ground truth
  const whistleBias = tightnessShift + driftShift + starBias + homeBias + grudgeBias + workBias;
  let called;
  if (isTrueFoul) {
    // Chance of correctly blowing the whistle on a real foul
    const callProb = clamp(accuracy + whistleBias * 0.55, 0.72, 0.985);
    called = Math.random() < callProb;
  } else {
    // Chance of a phantom/soft whistle on clean contact
    const phantomProb = clamp((1 - accuracy) * 0.42 + whistleBias * 0.45, 0.015, 0.14);
    called = Math.random() < phantomProb;
  }

  const isCorrect = called === isTrueFoul;
  const isMissed = isTrueFoul && !called;
  const isPhantom = !isTrueFoul && called;
  const starFavor = called && starBias > 0.012 && (isPhantom || (isTrueFoul && Math.random() < 0.35));
  const grudgeTilt = called && grudgeBias > 0.012 && (isPhantom || (isTrueFoul && Math.random() < 0.4));

  // Record on in-game ref stats
  if (st) {
    st.totalChecks += 1;
    if (isCorrect) st.correctCalls += 1;
    if (isMissed) st.missedCalls += 1;
    if (isPhantom) st.phantomCalls += 1;
    if (isClose) {
      st.closeGameChecks += 1;
      if (isCorrect) st.closeGameCorrect += 1;
    }
    if (called) {
      st.foulsCalled += 1;
      const defSide = offSide === 'home' ? 'away' : 'home';
      if (defSide === 'home') st.homeFouls += 1;
      else st.awayFouls += 1;
      if (starFavor) st.starFavorCalls += 1;
      if (grudgeTilt) st.grudgeCalls += 1;
    }
    // Controversial late close-game blown/phantom call (Last 2 Minutes, <= 5 pts)
    if (!isCorrect && quarter >= 4 && clock <= 120 && Math.abs(scoreDiff) <= 5) {
      st.controversies = (st.controversies || 0) + 1;
      if (Array.isArray(crew.controversies) && crew.controversies.length < 3) {
        const mins = Math.floor(Math.max(0, clock) / 60);
        const secs = Math.floor(Math.max(0, clock) % 60).toString().padStart(2, '0');
        crew.controversies.push({
          officialId: off.id,
          officialName: off.name,
          kind: isMissed ? 'missed' : 'phantom',
          q: quarter > 4 ? `OT${quarter - 4}` : `Q${quarter}`,
          clock: `${mins}:${secs}`,
          playerName: offPlayer?.name || defPlayer?.name || 'a key player',
        });
      }
    }
  }

  // Missed/phantom calls raise game Heat slightly!
  if (isMissed) tickCrewHeat(crew, 3.2);
  else if (isPhantom) tickCrewHeat(crew, 4.0);

  return { called, isCorrect, isMissed, isPhantom, official: off, starFavor, grudgeTilt };
}

// Record a technical foul, flagrant, or ejection on the crew and seed grudge memory
export function recordCrewInfraction(crew, { officialId = null, type = 'tech', entityId = null, entityName = null, heatSpike = 12 } = {}) {
  if (!crew) return null;
  const off = (officialId && crew.members.find(m => m.id === officialId)) || pickCallingOfficial(crew);
  const st = crew.statsById[off.id];
  if (st) {
    if (type === 'tech') st.techsCalled += 1;
    if (type === 'flagrant') st.flagrants += 1;
    if (type === 'ejection') st.ejections += 1;
  }
  tickCrewHeat(crew, heatSpike);
  if (entityId) {
    crew.grudgeEvents.push({
      refId: off.id,
      entityId,
      label: entityName || entityId,
      delta: type === 'ejection' ? 28 : type === 'flagrant' ? 18 : type === 'warning' ? 6 : 14,
    });
  }
  return off;
}

// Commit a finished game's officiating crew stats, grudges & controversial-call media drama onto league.referees
export function commitCrewStats(league, crew, { isPlayoff = false, homeTeam = null, awayTeam = null, scoreDiff = 10, isUserGame = false } = {}) {
  if (!league || !crew?.ids?.length) return;
  const refs = ensureLeagueReferees(league);
  const refMap = new Map(refs.map(r => [r.id, r]));
  const heatVal = Math.round(crew.peakHeat ?? crew.heat ?? 0);
  const escalated = heatVal >= 70 ? 1 : 0;

  for (const id of crew.ids) {
    const r = refMap.get(id);
    if (!r) continue;
    const gs = crew.statsById?.[id];
    const isChief = id === crew.chiefId;

    const applyTo = (bucket) => {
      bucket.games += 1;
      if (isChief) bucket.crewChiefGames += 1;
      if (isPlayoff) bucket.playoffGames += 1;
      bucket.heatSum += heatVal;
      if (heatVal > (bucket.peakHeat || 0)) bucket.peakHeat = heatVal;
      bucket.escalations += escalated;
      if (gs) {
        for (const k of [
          'totalChecks', 'correctCalls', 'missedCalls', 'phantomCalls',
          'foulsCalled', 'homeFouls', 'awayFouls', 'techsCalled',
          'ejections', 'flagrants', 'closeGameChecks', 'closeGameCorrect',
          'starFavorCalls', 'grudgeCalls', 'controversies', 'challengesAgainst', 'overturnedCalls',
        ]) {
          bucket[k] = (bucket[k] || 0) + (gs[k] || 0);
        }
      }
    };
    applyTo(r.seasonStats);
    applyTo(r.careerStats);
  }

  // Controversial late-game calls spark L2M Report media drama!
  if (Array.isArray(crew.controversies) && crew.controversies.length > 0 && Math.abs(scoreDiff) <= 5) {
    if (isUserGame || isPlayoff || Math.random() < 0.14) {
      const c = crew.controversies[0];
      const matchStr = awayTeam && homeTeam ? `${awayTeam.abbr} @ ${homeTeam.abbr}` : 'late-game thriller';
      const verb = c.kind === 'missed'
        ? `missed a crucial late foul involving ${c.playerName}`
        : `whistled a controversial late touch foul involving ${c.playerName}`;
      league.news = league.news || [];
      league.news.unshift({
        id: `nw_ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        day: league.currentDay || 1,
        cat: 'Officiating',
        teamId: homeTeam?.id || null,
        text: `L2M REPORT DRAMA (${matchStr}): League admits official ${c.officialName} ${verb} (${c.q} ${c.clock}) — sparking postgame outcry.`,
      });
    }
  }

  // Refresh Top-35 postseason eligibility grades periodically
  getPlayoffRefereePool(refs, PLAYOFF_REF_POOL_SIZE);

  // Apply grudge memory carryover from run-ins
  if (Array.isArray(crew.grudgeEvents)) {
    for (const ev of crew.grudgeEvents) {
      const r = refMap.get(ev.refId);
      if (!r || !ev.entityId) continue;
      if (r.ratings.grudgeMemory < 22) continue;
      const scale = 0.45 + (r.ratings.grudgeMemory / 100) * 0.9;
      const prev = r.grudges[ev.entityId]?.level || 0;
      r.grudges[ev.entityId] = {
        level: Math.round(clamp(prev + ev.delta * scale, 0, 100)),
        label: ev.label || ev.entityId,
        lastDay: league.currentDay || 1,
        season: league.seasonYear || 2026,
      };
    }
  }
}

// Record a Coach's Challenge review against an official on the crew
export function recordCrewChallengeOutcome(crew, officialId = null, overturned = false) {
  if (!crew?.statsById) return;
  const targetId = (officialId && crew.statsById[officialId]) ? officialId : crew.chiefId;
  const st = crew.statsById[targetId];
  if (!st) return;
  st.challengesAgainst = (st.challengesAgainst || 0) + 1;
  if (overturned) st.overturnedCalls = (st.overturnedCalls || 0) + 1;
}

// Compact summary saved on game / gameArchive for box score viewing
export function summarizeCrewForArchive(crew) {
  if (!crew) return null;
  let totalChecks = 0, correct = 0, missed = 0, phantom = 0, techs = 0, ejections = 0, fouls = 0, challenges = 0, overturned = 0;
  for (const st of Object.values(crew.statsById || {})) {
    totalChecks += st.totalChecks || 0;
    correct += st.correctCalls || 0;
    missed += st.missedCalls || 0;
    phantom += st.phantomCalls || 0;
    techs += st.techsCalled || 0;
    ejections += st.ejections || 0;
    fouls += st.foulsCalled || 0;
    challenges += st.challengesAgainst || 0;
    overturned += st.overturnedCalls || 0;
  }
  return {
    members: crew.members.map(m => ({ id: m.id, name: m.name, number: m.number, tier: m.tier, ovr: m.ovr, role: m.role })),
    chiefId: crew.chiefId,
    crewGameControl: crew.crewGameControl,
    crewTechThreshold: crew.crewTechThreshold,
    crewConsistency: crew.crewConsistency,
    peakHeat: Math.round(crew.peakHeat ?? crew.heat ?? 0),
    finalHeat: Math.round(crew.heat ?? 0),
    totalChecks,
    correctCalls: correct,
    missedCalls: missed,
    phantomCalls: phantom,
    foulsCalled: fouls,
    techsCalled: techs,
    ejections,
    challenges,
    overturned,
  };
}

// Offseason progression, aging, grudge decay, retirements, and rookie ref hiring (keeps exactly 80 officials)
export function progressRefereesOffseason(league) {
  const refs = ensureLeagueReferees(league);
  const retiringYear = league.seasonYear;
  const newYear = retiringYear + 1;
  const usedNames = new Set();
  const usedNumbers = new Set();
  const log = [];

  // Archive season stats & process aging/retirements
  const survivors = [];
  for (const r of refs) {
    if (r.seasonStats?.games > 0) {
      r.careerHistory.push({
        year: retiringYear,
        age: r.age,
        ovr: r.ovr,
        tier: r.tier,
        ...r.seasonStats,
      });
    }

    r.age += 1;
    r.exp += 1;

    // Retirement check (older refs or declining low-rated vets)
    const shouldRetire =
      r.age >= 68 ||
      (r.age >= 63 && Math.random() < 0.45) ||
      (r.age >= 59 && r.ratings.stamina <= 42 && Math.random() < 0.35) ||
      (r.exp >= 32 && Math.random() < 0.40);

    if (shouldRetire) {
      log.push({ type: 'retire', name: r.name, age: r.age - 1, games: r.careerStats.games });
      continue;
    }

    const oldOvr = r.ovr;
    const rt = r.ratings;

    // Progression curves by career stage
    if (r.exp <= 4) {
      // Rookies & young refs grow rapidly in accuracy, consistency, control, composure
      rt.accuracy = Math.round(clamp(rt.accuracy + gauss(2.8, 1.4), 40, 96));
      rt.consistency = Math.round(clamp(rt.consistency + gauss(3.1, 1.5), 38, 95));
      rt.gameControl = Math.round(clamp(rt.gameControl + gauss(3.4, 1.6), 36, 95));
      rt.composure = Math.round(clamp(rt.composure + gauss(3.0, 1.5), 36, 95));
      rt.homeCrowdSusceptibility = Math.round(clamp(rt.homeCrowdSusceptibility - gauss(1.8, 1.3), 18, 86));
      rt.starDeference = Math.round(clamp(rt.starDeference - gauss(0.8, 1.2), 25, 86));
      rt.stamina = Math.round(clamp(rt.stamina + gauss(0.4, 1.0), 50, 99));
    } else if (r.exp <= 13) {
      // Prime years: refine craft, small variance
      rt.accuracy = Math.round(clamp(rt.accuracy + gauss(0.9, 1.3), 48, 97));
      rt.consistency = Math.round(clamp(rt.consistency + gauss(1.0, 1.4), 44, 96));
      rt.gameControl = Math.round(clamp(rt.gameControl + gauss(1.2, 1.4), 44, 97));
      rt.composure = Math.round(clamp(rt.composure + gauss(1.0, 1.3), 44, 96));
      rt.stamina = Math.round(clamp(rt.stamina - gauss(0.5, 0.9), 42, 96));
    } else {
      // Senior years: stamina declines, composure/control can still hold or dip slightly
      rt.accuracy = Math.round(clamp(rt.accuracy + gauss(-0.4, 1.4), 50, 96));
      rt.consistency = Math.round(clamp(rt.consistency + gauss(-0.3, 1.4), 48, 95));
      rt.gameControl = Math.round(clamp(rt.gameControl + gauss(0.1, 1.2), 52, 97));
      rt.composure = Math.round(clamp(rt.composure + gauss(-0.1, 1.2), 50, 96));
      rt.stamina = Math.round(clamp(rt.stamina - gauss(r.age >= 56 ? 2.4 : 1.5, 1.1), 24, 88));
    }

    // Subtle personality drift on whistle tightness & tech threshold
    rt.whistleTightness = Math.round(clamp(rt.whistleTightness + gauss(0, 1.2), 20, 86));
    rt.techThreshold = Math.round(clamp(rt.techThreshold + gauss(0, 1.4), 20, 90));
    rt.grudgeMemory = Math.round(clamp(rt.grudgeMemory + gauss(0, 0.9), 12, 95));

    // Decay old grudges slightly between seasons
    for (const [eid, g] of Object.entries(r.grudges || {})) {
      const nextLvl = Math.round(g.level * (0.42 + (rt.grudgeMemory / 100) * 0.42));
      if (nextLvl < 8) delete r.grudges[eid];
      else g.level = nextLvl;
    }

    r.ovr = calcRefOvr(rt);
    r.isCrewChiefEligible = r.exp >= 11 || (r.exp >= 9 && r.ratings.gameControl >= 80);
    r.tier = getRefTier(r);
    r.seasonStats = emptyRefStats();

    usedNames.add(r.name);
    usedNumbers.add(r.number);
    survivors.push(r);

    if (Math.abs(r.ovr - oldOvr) >= 3) {
      log.push({ type: r.ovr > oldOvr ? 'rise' : 'fall', name: r.name, oldOvr, newOvr: r.ovr });
    }
  }

  // Hire rookie officials to restore the full 80-man staff
  while (survivors.length < REF_COUNT) {
    const rookie = generateReferee({ tier: 'rookie', usedNames, usedNumbers, seasonYear: newYear });
    rookie.exp = 0;
    rookie.hireYear = newYear;
    rookie.tier = 'Rookie';
    rookie.isCrewChiefEligible = false;
    survivors.push(rookie);
    log.push({ type: 'hire', name: rookie.name, ovr: rookie.ovr });
  }

  league.referees = survivors;
  return log;
}

// =========================================================================
// NBA COACH'S CHALLENGE ENGINE (Exact NBA Rules + Subtle Non-Obvious Clues)
// Reviewable: Called Personal Foul, Block/Charge, Out-of-Bounds, Goaltending
// Rules:
//   - Must have a timeout remaining to initiate a challenge.
//   - Start with 1 challenge.
//   - If 1st challenge is SUCCESSFUL -> KEEP timeout + EARN a 2nd challenge.
//   - If 2nd challenge is SUCCESSFUL -> LOSE timeout + 0 challenges left.
//   - If ANY challenge is UNSUCCESSFUL -> LOSE timeout + 0 challenges left.
//   - Overturn requires "clear and conclusive evidence" at Replay Center.
// =========================================================================

export function createInitialChallenges() {
  return {
    home: { left: 1, used: 0, won: 0 },
    away: { left: 1, used: 0, won: 0 },
  };
}

export function canTeamChallenge(session, side) {
  if (!session || !['home', 'away'].includes(side)) return false;
  const ch = session.challenges?.[side];
  const to = session.timeouts?.[side] ?? 0;
  return Boolean(ch && ch.left > 0 && to > 0);
}

// Generate realistic, subtle, non-obvious on-court clue (NEVER spoils ground truth!)
export function buildChallengePrompt({
  kind = 'foul', // 'foul' | 'block_charge' | 'oob' | 'goaltend'
  affectedSide,  // team hurt by the call (who can challenge)
  callLabel,
  description,
  truth = 'marginal', // 'wrong' | 'marginal' | 'correct' (HIDDEN from user UI!)
  player = null,
  official = null,
  quarter = 1,
  clock = 720,
  scoreDiff = 0,
  meta = {},
}) {
  const iq = player?.personality?.bballIq ?? 70;
  const temp = player?.personality?.temperament ?? 50;
  const pName = player?.lastName || player?.name || 'Player';

  // Imperfect human signal: high-IQ calm player is more trustworthy; hothead often insists even when wrong
  let playerSignal = 'unsure'; // 'strong_twirl' | 'mild_protest' | 'hesitant'
  if (truth === 'wrong') {
    const readChance = clamp(0.58 + (iq - 65) * 0.008, 0.45, 0.84);
    playerSignal = Math.random() < readChance ? 'strong_twirl' : 'mild_protest';
  } else if (truth === 'marginal') {
    const twirlChance = clamp(0.36 + (temp - 50) * 0.006, 0.22, 0.62);
    playerSignal = Math.random() < twirlChance ? 'strong_twirl' : (Math.random() < 0.6 ? 'mild_protest' : 'hesitant');
  } else {
    // Ref actually got it right — hotheads STILL protest; calm high-IQ players admit it
    const falseTwirl = clamp(0.18 + (temp - 55) * 0.011 - (iq - 70) * 0.006, 0.06, 0.62);
    playerSignal = Math.random() < falseTwirl ? 'strong_twirl' : (Math.random() < 0.4 ? 'mild_protest' : 'hesitant');
  }

  let clue;
  if (playerSignal === 'strong_twirl') {
    clue = kind === 'oob'
      ? `${pName} immediately twirls his finger toward the bench — insists it went off the opponent last.`
      : kind === 'goaltend'
        ? `${pName} adamantly twirls his finger — swears he pinned it on the way up.`
        : kind === 'block_charge'
          ? `${pName} fiercely signals for a review — believes feet were set outside the restricted area.`
          : `${pName} immediately twirls his finger for a challenge — insists contact was clean/marginal.`;
  } else if (playerSignal === 'mild_protest') {
    clue = `Bang-bang angle at full speed — ${pName} is lobbying the ref while video assistants scramble for a slow-mo look.`;
  } else {
    clue = `Tough bang-bang play — ${pName} glances toward the bench without pushing hard; video room says it's razor-close.`;
  }

  return {
    id: `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    affectedSide,
    callLabel,
    description,
    clue,
    truth, // internal only — UI must NEVER display this before replay finishes!
    playerId: player?.id || null,
    playerName: player?.name || null,
    officialId: official?.id || null,
    officialName: official?.name || 'Official',
    quarter,
    clock,
    scoreDiff,
    meta,
  };
}

// Secaucus Replay Center "Clear and Conclusive Evidence" review
export function evaluateReplayCenter(truth = 'marginal') {
  if (truth === 'wrong') {
    // Genuinely blown call — overturned ~86% of the time (14% too inconclusive to overturn)
    const overturned = Math.random() < 0.86;
    return {
      overturned,
      reason: overturned
        ? 'Clear & conclusive video evidence shows the call on the floor was incorrect.'
        : 'Call stands — camera angles are inconclusive to overturn under NBA replay standard.',
    };
  }
  if (truth === 'marginal') {
    // Razor-close 50/50 play — call stands ~85% of the time
    const overturned = Math.random() < 0.15;
    return {
      overturned,
      reason: overturned
        ? 'Slow-motion replay shows clean/marginal contact — call overturned.'
        : 'Call stands — marginal contact confirmed on replay; not enough to overturn.',
    };
  }
  // Ref got it right — upheld 98% of the time
  const overturned = Math.random() < 0.02;
  return {
    overturned,
    reason: overturned
      ? 'Replay spots a subtle angle shift — call surprisingly overturned.'
      : 'Call confirmed — replay clearly upholds the official\'s ruling on the floor.',
  };
}

// Apply exact NBA challenge accounting (timeout retention, 2nd challenge grant, ref stats, Heat)
export function resolveChallengeRules(session, side, play) {
  if (!canTeamChallenge(session, side) || !play) return { ok: false };
  const ch = session.challenges[side];
  ch.used += 1;
  const isFirst = ch.used === 1;

  const review = evaluateReplayCenter(play.truth);
  const overturned = review.overturned;

  let keptTimeout = false;
  let earnedSecond = false;
  if (overturned) {
    ch.won += 1;
    if (isFirst) {
      // NBA Rule: Winning 1st challenge retains timeout AND grants a 2nd challenge!
      keptTimeout = true;
      earnedSecond = true;
      ch.left = 1;
    } else {
      // NBA Rule: Winning 2nd challenge STILL costs the timeout and ends challenges for the game
      session.timeouts[side] = Math.max(0, (session.timeouts[side] || 1) - 1);
      ch.left = 0;
    }
  } else {
    // Unsuccessful challenge loses timeout and forfeits remaining challenges
    session.timeouts[side] = Math.max(0, (session.timeouts[side] || 1) - 1);
    ch.left = 0;
  }

  recordCrewChallengeOutcome(session.crew, play.officialId, overturned);
  if (session.crew) {
    tickCrewHeat(session.crew, overturned ? -4 : 3);
    session.heat = session.crew.heat;
  }

  return {
    ok: true,
    overturned,
    isFirst,
    keptTimeout,
    earnedSecond,
    reason: review.reason,
    timeoutsLeft: session.timeouts[side],
    challengesLeft: ch.left,
  };
}

// Realistic AI Coach Challenge decision (~1.0-1.3 challenges/game across both teams, ~50% success rate)
export function shouldAIChallenge(session, side, play) {
  if (!canTeamChallenge(session, side) || !play) return false;
  const q = session.quarter || 1;
  const clock = session.clock ?? 720;
  const diff = Math.abs((session.homeScore || 0) - (session.awayScore || 0));
  const ch = session.challenges[side];
  const timeoutsLeft = session.timeouts?.[side] ?? 0;

  // Save timeout if dangerously low unless crunch time
  if (timeoutsLeft <= 1 && !(q >= 4 && clock <= 150 && diff <= 6)) return false;

  // Leverage weight (coaches rarely burn a challenge in Q1 unless foul trouble or obvious wrong call)
  const playerPF = play.meta?.foulerPf ?? 0;
  const highLeverage =
    (q >= 4 && diff <= 10) ||
    (q === 3 && diff <= 12) ||
    playerPF >= 4 ||
    play.kind === 'goaltend' ||
    (play.meta?.fts === 3);

  if (q === 1 && !highLeverage) return false;
  if (diff >= 18 && q >= 4) return false;

  const team = side === 'home' ? session.homeTeam : session.awayTeam;
  const coachIq = ((team?.coach?.offRating ?? 75) + (team?.coach?.defRating ?? 75)) / 2;
  const skillEdge = (coachIq - 72) * 0.004;

  // AI has imperfect video-coordinator intel (matches real NBA ~50-54% win rate!)
  let prob = 0;
  if (play.truth === 'wrong') {
    prob = (highLeverage ? 0.56 : 0.24) + skillEdge;
  } else if (play.truth === 'marginal') {
    prob = (highLeverage ? 0.14 : 0.04) - skillEdge * 0.5;
  } else {
    prob = highLeverage ? 0.035 : 0.008;
  }

  // Slightly more conservative on 2nd challenge since it ALWAYS costs a timeout
  if (ch.used >= 1) prob *= 0.65;

  return Math.random() < clamp(prob, 0, 0.72);
}

