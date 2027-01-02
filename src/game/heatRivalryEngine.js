// Game Intensity, Heat Meter (0-100), Escalation Ladder, Team Rivalries & Drama Engine
// Integrates real-world NBA rivalries, ex-team revenge games, in-game coaching stances,
// chippiness performance effects, teammate backup chemistry, leaving-the-bench suspensions,
// and persistent matchup history (last 10 games + notable events).

import { clamp, rand, randInt, nextId } from './playerGen.js';
import { ensurePlayerPersonality, revealPlayerTrait } from './personalityEngine.js';

export function rivalryKey(a, b) {
  return [a, b].sort().join('__');
}

export const HEAT_STANCES = [
  {
    id: 'normal',
    label: 'Balanced',
    short: 'Balanced',
    desc: 'Standard physicality and composure.',
    defMod: 0,
    rebMod: 0,
    foulMod: 0,
    heatPerPoss: 0,
    coolBonus: 0,
    hardFoulBonus: 0,
    techRiskMult: 1.0,
    shootPoise: 0,
  },
  {
    id: 'physical',
    label: 'Play Physical',
    short: 'Physical',
    desc: '+Defense & +Rebounding, but adds Heat & foul risk.',
    defMod: 0.018,
    rebMod: 0.032,
    foulMod: 0.026,
    heatPerPoss: 0.55,
    coolBonus: -0.10,
    hardFoulBonus: 0.14,
    techRiskMult: 1.25,
    shootPoise: -0.003,
  },
  {
    id: 'composure',
    label: 'Keep Composure',
    short: 'Composure',
    desc: 'Cools Heat faster, cuts foul/tech risk & steadies shooting.',
    defMod: -0.008,
    rebMod: -0.012,
    foulMod: -0.018,
    heatPerPoss: -0.25,
    coolBonus: 0.35,
    hardFoulBonus: -0.12,
    techRiskMult: 0.55,
    shootPoise: 0.006,
  },
  {
    id: 'message',
    label: 'Send a Message',
    short: 'Message',
    desc: 'Enforcer mindset: spikes Heat, hard fouls & intimidation; high tech/flagrant risk.',
    defMod: 0.012,
    rebMod: 0.024,
    foulMod: 0.044,
    heatPerPoss: 1.15,
    coolBonus: -0.22,
    hardFoulBonus: 0.30,
    techRiskMult: 1.75,
    shootPoise: -0.006,
  },
];

export function getStanceDef(id) {
  return HEAT_STANCES.find(s => s.id === id) || HEAT_STANCES[0];
}

export function getHeatTier(heat) {
  const h = Math.round(clamp(heat || 0, 0, 100));
  if (h >= 80) return { id: 'powderkeg', label: 'Powder Keg', color: 'var(--accent-loss)', desc: 'Flagrant 2s, scuffles & rare fights in play.' };
  if (h >= 60) return { id: 'boiling', label: 'Boiling Point', color: '#f97316', desc: 'Technicals and Flagrant 1s are much likelier.' };
  if (h >= 40) return { id: 'chippy', label: 'Chippy', color: 'var(--accent-gold)', desc: 'Trash talk, shoves, and staredowns heating up.' };
  return { id: 'normal', label: 'Normal Play', color: 'var(--accent-win)', desc: 'Standard competitive basketball.' };
}

// Ex-team histories seeded to reflect current NBA roster storylines (Giannis -> MIA vs MIL, Luka -> LAL vs DAL, etc.)
export const SEEDED_EX_TEAMS = {
  'G. Freak': ['MIL'],
  'B. Portz': ['MIL'],
  'T. Herro': ['MIA'],
  'M. Turnr': ['IND'],
  'L. Donk': ['DAL'],
  'A. Daviz': ['LAL', 'DAL'],
  'J. Butlr': ['MIA', 'PHI', 'MIN'],
  'A. Wiggns': ['GSW', 'MIN'],
  'K. Durnt': ['PHX', 'GSW', 'OKC', 'BKN'],
  'D. Bruks': ['HOU', 'MEM'],
  'J. Brwn': ['BOS'],
  'K. Tawns': ['MIN'],
  'D. DiVin': ['NYC', 'GSW'],
  'J. Hardn': ['LAC', 'PHI', 'BKN', 'HOU'],
  'D. Garlnd': ['CLE'],
  'A. Gordn': ['DEN', 'ORL'],
  'D. Foxx': ['SAC'],
  'D. Bane': ['MEM'],
  'I. Stew': ['DET'],
  'P. Jorgz': ['PHI', 'LAC'],
  'C. Jhnsn': ['BKN', 'PHX'],
  'Z. LaVin': ['CHI'],
  'B. Ingrn': ['NOP', 'LAL'],
  'P. Siakm': ['TOR'],
  'O. Anoby': ['TOR'],
  'M. Bridgs': ['BKN', 'PHX'],
  'I. Hartn': ['NYC'],
  'A. Caruz': ['CHI', 'LAL'],
  'D. Murry': ['NOP', 'ATL', 'SAS'],
  'D. Huntr': ['ATL'],
  'K. Kuzma': ['WAS', 'LAL'],
};

// Seeded real-world NBA team rivalries & past altercations/storylines
const SEEDED_RIVALRIES = [
  {
    a: 'DEN', b: 'MIN', heat: 34, label: 'Western Playoff Blood Feud',
    events: [
      { year: 2025, type: 'playoff', text: 'Brutal 7-game Western Conference Semifinals war — physical paint battles and jawing after every whistle.' },
      { year: 2026, type: 'storyline', text: 'N. Jokr & J. Murry vs A. Edwrds & R. Gobr remains the fiercest heavyweight clash in the West.' },
    ],
  },
  {
    a: 'MIA', b: 'MIL', heat: 36, label: 'Blockbuster Trade & Playoff Grudge',
    events: [
      { year: 2025, type: 'trade', text: 'G. Freak\'s blockbuster move from Milwaukee to Miami — every return to Fiserv Forum is electric and hostile.' },
      { year: 2025, type: 'trade', text: 'T. Herro now suits up for Milwaukee with a massive chip on his shoulder against his former Heat squad.' },
      { year: 2024, type: 'playoff', text: 'Years of physical Eastern Conference playoff upsets built deep organizational tension.' },
    ],
  },
  {
    a: 'LAL', b: 'DAL', heat: 35, label: 'The Luka Revenge Matchup',
    events: [
      { year: 2025, type: 'trade', text: 'L. Donk\'s earth-shattering trade to Los Angeles made every Lakers-Mavs meeting must-see grudge TV.' },
      { year: 2026, type: 'storyline', text: 'K. Irvng and young cornerstone C. Flagg look to defend Dallas pride whenever L. Donk comes back to town.' },
    ],
  },
  {
    a: 'BOS', b: 'LAL', heat: 32, label: 'Historic NBA Finals Rivalry',
    events: [
      { year: 2025, type: 'rivalry', text: '18 vs 17 banners — the league\'s oldest hatred now stars J. Tatm against L. Donk.' },
    ],
  },
  {
    a: 'BOS', b: 'PHI', heat: 34, label: 'Atlantic Bad Blood & Ex-Celtic Return',
    events: [
      { year: 2025, type: 'trade', text: 'J. Brwn crossing over to Philadelphia poured gasoline on the fiercest Atlantic Division rivalry.' },
      { year: 2024, type: 'playoff', text: 'Years of bruising playoff series between Boston and J. Embde\'s Sixers never cool off.' },
    ],
  },
  {
    a: 'BOS', b: 'MIA', heat: 30, label: 'Eastern Finals Grudge Match',
    events: [
      { year: 2024, type: 'playoff', text: 'Multiple hard-nosed Eastern Conference Finals collisions left lingering physicality on both sides.' },
    ],
  },
  {
    a: 'BOS', b: 'NYC', heat: 26, label: 'Northeast Corridor Rivalry',
    events: [
      { year: 2025, type: 'rivalry', text: 'Garden vs Garden — J. Tatm and J. Brunsn battle for Eastern Conference supremacy.' },
    ],
  },
  {
    a: 'NYC', b: 'IND', heat: 32, label: 'Playoff Brawl & Trash-Talk History',
    events: [
      { year: 2025, type: 'playoff', text: 'Back-to-back fiery playoff meetings with relentless jawing between J. Brunsn, J. Hartz, and T. Hali.' },
    ],
  },
  {
    a: 'NYC', b: 'MIA', heat: 28, label: 'Old-School Physical Rivalry',
    events: [
      { year: 2024, type: 'playoff', text: 'Bruising half-court wars and decades of bad blood between New York and Miami.' },
    ],
  },
  {
    a: 'NYC', b: 'PHI', heat: 27, label: 'I-95 Playoff Slugfest',
    events: [
      { year: 2024, type: 'playoff', text: 'Controversial late-game whistles, flagrant fouls, and hostile road crowds in a classic first-round war.' },
    ],
  },
  {
    a: 'NYC', b: 'MIN', heat: 24, label: 'Blockbuster Swap Reunion',
    events: [
      { year: 2025, type: 'trade', text: 'K. Tawns returning to Minnesota while D. DiVin faces New York adds personal spice every tip-off.' },
    ],
  },
  {
    a: 'MIL', b: 'IND', heat: 31, label: 'Game-Ball Feud & Myles Turner Return',
    events: [
      { year: 2024, type: 'fight', text: 'Tunnel commotion over a game ball and heated regular-season & playoff clashes sparked lasting hostility.' },
      { year: 2025, type: 'trade', text: 'Longtime Pacer anchor M. Turnr switching sides to Milwaukee cranked the heat even higher.' },
    ],
  },
  {
    a: 'GSW', b: 'MIA', heat: 28, label: 'Jimmy Butler & Andrew Wiggins Swap',
    events: [
      { year: 2025, type: 'trade', text: 'J. Butlr\'s messy exit from Miami to Golden State makes every Warriors-Heat showdown personal.' },
    ],
  },
  {
    a: 'GSW', b: 'LAL', heat: 30, label: 'California Marquee Grudge',
    events: [
      { year: 2025, type: 'trade', text: 'A. Daviz now teaming with S. Curvy against L. Donk and the Lakers supercharges an already heated California clash.' },
    ],
  },
  {
    a: 'GSW', b: 'MIN', heat: 27, label: 'Past Scuffle & Playoff Friction',
    events: [
      { year: 2024, type: 'fight', text: 'Prior on-court altercation involving R. Gobr and Golden State left zero love lost between benches.' },
    ],
  },
  {
    a: 'GSW', b: 'MEM', heat: 26, label: 'Trash Talk & Physicality Feud',
    events: [
      { year: 2024, type: 'playoff', text: 'Years of spicy postgame quotes, hard fouls, and "dynasty" trash talk.' },
    ],
  },
  {
    a: 'GSW', b: 'SAC', heat: 24, label: 'NorCal I-80 Rivalry',
    events: [
      { year: 2024, type: 'playoff', text: 'Playoff Game 7 history, chest-stomp suspensions, and deafening Sacramento crowds.' },
    ],
  },
  {
    a: 'DET', b: 'MIN', heat: 30, label: 'Multi-Player Scuffle Carryover',
    events: [
      { year: 2025, type: 'fight', text: 'Tempestuous multi-player baseline scuffle led to multiple ejections and lingering bad blood.' },
    ],
  },
  {
    a: 'DET', b: 'MEM', heat: 24, label: 'Enforcer Homecoming',
    events: [
      { year: 2025, type: 'trade', text: 'Physical enforcer I. Stew facing his former Detroit teammates brings guaranteed paint contact.' },
    ],
  },
  {
    a: 'HOU', b: 'MIA', heat: 25, label: 'Past On-Court Altercation',
    events: [
      { year: 2025, type: 'fight', text: 'Late-game sideline skirmish and ejections turned Houston vs Miami into a chippy date on the calendar.' },
    ],
  },
  {
    a: 'HOU', b: 'PHX', heat: 29, label: 'KD Return & Dillon Brooks Grudge',
    events: [
      { year: 2025, type: 'trade', text: 'K. Durnt facing Phoenix while agitator D. Bruks faces his former Houston squad guarantees jawing.' },
    ],
  },
  {
    a: 'HOU', b: 'OKC', heat: 26, label: 'KD vs OKC & Young West Rivals',
    events: [
      { year: 2025, type: 'storyline', text: 'K. Durnt always hears loud boos in Oklahoma City as Houston challenges S. Gilg\'s Thunder.' },
    ],
  },
  {
    a: 'DAL', b: 'PHX', heat: 29, label: 'Sun-Mav Playoff Hatred',
    events: [
      { year: 2024, type: 'playoff', text: 'Game 7 blowout humiliation and years of face-to-face barking keep tensions simmering.' },
    ],
  },
  {
    a: 'LAL', b: 'PHX', heat: 28, label: 'Luka vs Booker & Dillon Brooks',
    events: [
      { year: 2025, type: 'storyline', text: 'L. Donk\'s personal rivalry with D. Buker and irritant D. Bruks lights sparks every possession.' },
    ],
  },
  {
    a: 'OKC', b: 'DAL', heat: 26, label: 'Red River Playoff Rivalry',
    events: [
      { year: 2024, type: 'playoff', text: 'High-stakes West playoff battle between S. Gilg and Dallas set an intense physical tone.' },
    ],
  },
  {
    a: 'OKC', b: 'DEN', heat: 25, label: 'MVP Heavyweight Collision',
    events: [
      { year: 2025, type: 'playoff', text: 'S. Gilg vs N. Jokr — elite West contenders trading blows for the top seed.' },
    ],
  },
  {
    a: 'OKC', b: 'SAS', heat: 23, label: 'Next-Gen Tower Rivalry',
    events: [
      { year: 2025, type: 'storyline', text: 'C. Holmg vs V. Wemby has quickly become the premier young big-man duel in basketball.' },
    ],
  },
  {
    a: 'SAS', b: 'SAC', heat: 25, label: 'De\'Aaron Fox Return',
    events: [
      { year: 2025, type: 'trade', text: 'D. Foxx\'s departure from Sacramento to team with V. Wemby brings loud emotions every visit back.' },
    ],
  },
  {
    a: 'CLE', b: 'LAC', heat: 24, label: 'Harden & Garland Swap',
    events: [
      { year: 2025, type: 'trade', text: 'J. Hardn returning to face the Clippers and D. Garlnd returning to Cleveland fuel mutual motivation.' },
    ],
  },
  {
    a: 'CLE', b: 'ORL', heat: 24, label: 'Bruising Playoff Grudge',
    events: [
      { year: 2024, type: 'playoff', text: 'Seven-game rock-fight playoff series with hard fouls and jawing in the paint.' },
    ],
  },
  {
    a: 'CLE', b: 'BOS', heat: 23, label: 'Eastern Contender Showdown',
    events: [
      { year: 2025, type: 'playoff', text: 'Top Eastern powers colliding with playoff intensity whenever they meet.' },
    ],
  },
  {
    a: 'LAL', b: 'LAC', heat: 27, label: 'Battle of Los Angeles',
    events: [
      { year: 2025, type: 'rivalry', text: 'Cross-town bragging rights in Los Angeles always bring extra edge and chatter.' },
    ],
  },
  {
    a: 'ORL', b: 'MEM', heat: 21, label: 'Desmond Bane Return',
    events: [
      { year: 2025, type: 'trade', text: 'D. Bane returning to Memphis adds sharp competitive fire on both benches.' },
    ],
  },
  {
    a: 'DEN', b: 'LAC', heat: 22, label: 'Aaron Gordon Return & Bubble History',
    events: [
      { year: 2025, type: 'trade', text: 'Playoff 3-1 comeback history plus A. Gordn suiting up against his former Denver title teammates.' },
    ],
  },
];

// Natural geographic, metro, state, and historic NBA rivalries with permanent baseline Heat floors
export const GEOGRAPHIC_RIVALRIES = {
  // Same-city / cross-town metro wars
  'LAC__LAL': { floor: 24, kind: 'metro', label: 'Battle of Los Angeles' },
  'BKN__NYC': { floor: 24, kind: 'metro', label: 'Battle of New York' },
  // Iconic historic rivalry
  'BOS__LAL': { floor: 22, kind: 'historic', label: 'Historic NBA Finals Rivalry' },
  // In-state & bordering-metro natural geographic rivalries
  'GSW__SAC': { floor: 19, kind: 'geographic', label: 'NorCal I-80 Rivalry' },
  'GSW__LAL': { floor: 18, kind: 'geographic', label: 'California Marquee Rivalry' },
  'DAL__SAS': { floor: 19, kind: 'geographic', label: 'I-35 Texas Rivalry' },
  'DAL__HOU': { floor: 19, kind: 'geographic', label: 'I-45 Texas Rivalry' },
  'HOU__SAS': { floor: 18, kind: 'geographic', label: 'Lone Star Rivalry' },
  'MIA__ORL': { floor: 18, kind: 'geographic', label: 'Sunshine State Rivalry' },
  'BOS__NYC': { floor: 20, kind: 'geographic', label: 'Northeast Corridor Rivalry' },
  'BOS__PHI': { floor: 20, kind: 'geographic', label: 'Atlantic Bad Blood' },
  'NYC__PHI': { floor: 19, kind: 'geographic', label: 'I-95 Corridor Rivalry' },
  'CHI__MIL': { floor: 18, kind: 'geographic', label: 'I-94 Midwest Rivalry' },
  'CHI__DET': { floor: 19, kind: 'geographic', label: 'Central Division Bad Blood' },
  'CLE__DET': { floor: 17, kind: 'geographic', label: 'Lake Erie Rivalry' },
  'PHI__WAS': { floor: 16, kind: 'geographic', label: 'I-95 Beltway Rivalry' },
  'DEN__UTA': { floor: 17, kind: 'geographic', label: 'Rocky Mountain Rivalry' },
  'MIL__MIN': { floor: 16, kind: 'geographic', label: 'Border Battle' },
  'ATL__CHA': { floor: 16, kind: 'geographic', label: 'I-85 Southeast Rivalry' },
  'LAL__PHX': { floor: 17, kind: 'geographic', label: 'Southwest Desert Rivalry' },
  'MEM__NOP': { floor: 16, kind: 'geographic', label: 'Mississippi River Rivalry' },
  'DET__TOR': { floor: 16, kind: 'geographic', label: 'Detroit–Toronto Border Rivalry' },
  'POR__UTA': { floor: 16, kind: 'geographic', label: 'Northwest Rivalry' },
};

export function getNaturalRivalryInfo(teamA, teamB) {
  const idA = typeof teamA === 'string' ? teamA : teamA?.id;
  const idB = typeof teamB === 'string' ? teamB : teamB?.id;
  if (!idA || !idB) return { floor: 6, kind: 'standard', label: null, isGeographic: false };
  const key = rivalryKey(idA, idB);
  const geo = GEOGRAPHIC_RIVALRIES[key];
  if (geo) return { floor: geo.floor, kind: geo.kind, label: geo.label, isGeographic: true };
  if (typeof teamA === 'object' && typeof teamB === 'object' && teamA?.div && teamA.div === teamB?.div) {
    return { floor: 12, kind: 'division', label: `${teamA.div} Division Rivalry`, isGeographic: false };
  }
  return { floor: 6, kind: 'standard', label: null, isGeographic: false };
}

export function ensureRivalrySeasonLog(rivalry, seasonYear = 2026) {
  if (!rivalry) return null;
  if (!rivalry.seasonLog || rivalry.seasonLog.season !== seasonYear) {
    rivalry.seasonLog = {
      season: seasonYear,
      playoffEliminatorId: null,
      playoffEliminatedId: null,
      playoffRound: 0,
      playoffGames: 0,
      playoffIncidents: 0,
      regularIncidents: 0,
      offseasonMoves: 0,
      offseasonHeatAdded: 0,
    };
  }
  return rivalry.seasonLog;
}

export function getTeamCorePlayerIds(players = [], teamId, limit = 5) {
  return players
    .filter(p => p.teamId === teamId)
    .sort((a, b) => {
      const scoreA = (a.ovr || 70) + ((a.seasonStats?.min || 0) / 260);
      const scoreB = (b.ovr || 70) + ((b.seasonStats?.min || 0) / 260);
      return scoreB - scoreA;
    })
    .slice(0, limit)
    .map(p => p.id);
}

// Snapshot each team's main rotation core (top 5 players) before offseason turnover
export function captureSeasonCoreSnapshots(league) {
  if (!league?.teams || !Array.isArray(league.players)) return {};
  const snap = {};
  for (const t of league.teams) {
    snap[t.id] = getTeamCorePlayerIds(league.players, t.id, 5);
  }
  league.prevSeasonCores = snap;
  return snap;
}

export function generateInitialRivalries() {
  const map = {};
  for (const r of SEEDED_RIVALRIES) {
    const key = rivalryKey(r.a, r.b);
    map[key] = {
      key,
      teams: [r.a, r.b].sort(),
      label: r.label,
      heat: r.heat,
      events: r.events.map(e => ({ ...e, id: nextId('rv') })),
      recentGames: [], // [{ season, day, homeId, awayId, homeScore, awayScore, ot, type, peakHeat, tag }]
      seasonLog: null,
      lastOffseasonSummary: null,
    };
  }
  // Ensure every natural geographic rivalry starts at least at its baseline floor
  for (const [key, geo] of Object.entries(GEOGRAPHIC_RIVALRIES)) {
    if (!map[key]) {
      const [a, b] = key.split('__');
      map[key] = {
        key,
        teams: [a, b],
        label: geo.label,
        heat: geo.floor,
        events: [{
          id: nextId('rv'),
          year: 2025,
          type: 'rivalry',
          text: `${geo.label} — natural regional bragging rights keep tension elevated every season.`,
        }],
        recentGames: [],
        seasonLog: null,
        lastOffseasonSummary: null,
      };
    } else if ((map[key].heat || 0) < geo.floor) {
      map[key].heat = geo.floor;
    }
  }
  return map;
}

export function ensureLeagueRivalries(league) {
  if (!league) return {};
  if (!league.rivalries || typeof league.rivalries !== 'object' || Object.keys(league.rivalries).length === 0) {
    league.rivalries = generateInitialRivalries();
  }
  // Seed prevTeams on players who haven't been initialized yet
  if (Array.isArray(league.players)) {
    for (const p of league.players) {
      if (!Array.isArray(p.prevTeams)) {
        const seeded = SEEDED_EX_TEAMS[p.name] || [];
        p.prevTeams = seeded.filter(tid => tid !== p.teamId);
      }
      if (typeof p.seasonTechs !== 'number') p.seasonTechs = 0;
      if (typeof p.playoffTechs !== 'number') p.playoffTechs = 0;
      if (typeof p.flagrantPoints !== 'number') p.flagrantPoints = 0;
      if (typeof p.finesTotal !== 'number') p.finesTotal = 0;
    }
  }
  // Seed initial core roster snapshots if not yet captured
  if (!league.prevSeasonCores && Array.isArray(league.teams) && Array.isArray(league.players)) {
    captureSeasonCoreSnapshots(league);
  }
  return league.rivalries;
}

export function recordPlayerTeamMove(player, fromTeamId, toTeamId, seasonYear = 2026) {
  if (!player || !fromTeamId || fromTeamId === toTeamId) return;
  if (!Array.isArray(player.prevTeams)) player.prevTeams = [];
  if (!player.prevTeams.includes(fromTeamId)) {
    player.prevTeams.unshift(fromTeamId);
    if (player.prevTeams.length > 5) player.prevTeams.pop();
  }
  player.lastTeamLeft = { teamId: fromTeamId, year: seasonYear };
}

export function getOrCreateRivalry(league, teamAId, teamBId) {
  ensureLeagueRivalries(league);
  const key = rivalryKey(teamAId, teamBId);
  if (!league.rivalries[key]) {
    const teamA = league.teams?.find(t => t.id === teamAId) || teamAId;
    const teamB = league.teams?.find(t => t.id === teamBId) || teamBId;
    const nat = getNaturalRivalryInfo(teamA, teamB);
    league.rivalries[key] = {
      key,
      teams: [teamAId, teamBId].sort(),
      label: nat.label,
      heat: Math.max(8, nat.floor),
      events: [],
      recentGames: [],
      seasonLog: null,
      lastOffseasonSummary: null,
    };
  }
  return league.rivalries[key];
}

// Record Playoff / Play-In elimination directly onto the rivalry so next season opens hot!
export function recordPlayoffElimination(league, { winnerId, loserId, round = 1, gamesPlayed = 4, isPlayIn = false, conf = '' } = {}) {
  if (!league || !winnerId || !loserId || winnerId === loserId) return null;
  const riv = getOrCreateRivalry(league, winnerId, loserId);
  const log = ensureRivalrySeasonLog(riv, league.seasonYear || 2026);
  const roundNames = { 1: 'First Round', 2: 'Conference Semis', 3: 'Conference Finals', 4: 'NBA Finals' };
  const roundLabel = isPlayIn ? `${conf ? `${conf} ` : ''}Play-In` : (roundNames[round] || `Round ${round}`);

  let boost = isPlayIn ? 8 : (round === 4 ? 20 : round === 3 ? 16 : round === 2 ? 13 : 11);
  if (!isPlayIn && gamesPlayed >= 7) boost += 5;
  else if (!isPlayIn && gamesPlayed === 6) boost += 2;

  riv.heat = clamp((riv.heat || 10) + boost, 0, 88);
  log.playoffEliminatorId = winnerId;
  log.playoffEliminatedId = loserId;
  log.playoffRound = isPlayIn ? 0 : round;
  log.playoffGames = gamesPlayed;

  if (!riv.label && (round >= 2 || gamesPlayed >= 6)) {
    riv.label = `${roundLabel} Playoff Grudge`;
  }
  const winTeam = league.teams?.find(t => t.id === winnerId);
  const loseTeam = league.teams?.find(t => t.id === loserId);
  const wAbbr = winTeam?.abbr || winnerId;
  const lAbbr = loseTeam?.abbr || loserId;
  const seriesNote = isPlayIn ? 'in a win-or-go-home Play-In clash' : `in ${gamesPlayed} games`;

  riv.events.unshift({
    id: nextId('rv'),
    year: league.seasonYear || 2026,
    day: league.currentDay || 1,
    type: 'playoff',
    text: `${roundLabel}: ${wAbbr} eliminated ${lAbbr} ${seriesNote} — bitter postseason grudge carries into next year.`,
  });
  if (riv.events.length > 14) riv.events.length = 14;
  return riv;
}

// Record Free Agency poaching between two teams (with extra defector heat if joining the team that eliminated you!)
export function recordFreeAgencyPoach(league, player, toTeamId) {
  if (!league || !player || !toTeamId) return null;
  const fromTeamId = player.lastTeamLeft?.teamId;
  const leftYear = player.lastTeamLeft?.year;
  if (!fromTeamId || fromTeamId === toTeamId) return null;
  // Only count recent departures (current or immediately prior season) & meaningful rotation/star players
  if (leftYear && Math.abs((league.seasonYear || 2026) - leftYear) > 1) return null;
  if ((player.ovr || 70) < 76) return null;

  const riv = getOrCreateRivalry(league, fromTeamId, toTeamId);
  const log = ensureRivalrySeasonLog(riv, league.seasonYear || 2026);
  const joinedEliminator = log.playoffEliminatorId === toTeamId && log.playoffEliminatedId === fromTeamId;

  let boost = player.ovr >= 90 ? 18 : player.ovr >= 85 ? 14 : player.ovr >= 80 ? 10 : 6;
  if (joinedEliminator) boost += 10;

  riv.heat = clamp((riv.heat || 10) + boost, 0, 90);
  log.offseasonMoves = (log.offseasonMoves || 0) + 1;
  log.offseasonHeatAdded = (log.offseasonHeatAdded || 0) + boost;

  const fromAbbr = league.teams?.find(t => t.id === fromTeamId)?.abbr || fromTeamId;
  const toAbbr = league.teams?.find(t => t.id === toTeamId)?.abbr || toTeamId;
  if (!riv.label && player.ovr >= 84) {
    riv.label = `${player.lastName} Defection Rivalry`;
  }
  const eventText = joinedEliminator
    ? `SHOCK DEFECTOR! ${player.name} (${player.ovr} OVR) left ${fromAbbr} to join ${toAbbr} — the exact team that just eliminated them!`
    : `Free Agency: ${player.name} (${player.ovr} OVR) bolted ${fromAbbr} to sign with ${toAbbr} — return matchups will be hostile.`;

  riv.events.unshift({
    id: nextId('rv'),
    year: league.seasonYear || 2026,
    day: league.currentDay || 1,
    type: 'trade',
    text: eventText,
  });
  if (riv.events.length > 14) riv.events.length = 14;
  if (joinedEliminator && Array.isArray(league.news)) {
    league.news.unshift({
      id: nextId('nw'),
      day: league.currentDay || 1,
      cat: 'Drama',
      teamId: toTeamId,
      text: eventText,
    });
  }
  return riv;
}

// Record Trade rivalry impact between two teams (stars & key starters spark reunion heat and prevent offseason cooling)
export function recordTradeRivalryImpact(league, teamAId, teamBId, outA = [], outB = []) {
  if (!league || !teamAId || !teamBId || teamAId === teamBId) return null;
  const moved = [...outA, ...outB].filter(p => (p?.ovr || 0) >= 79);
  if (!moved.length) return null;

  const topOvr = Math.max(...moved.map(p => p.ovr || 79));
  const boost = topOvr >= 90 ? 16 : topOvr >= 84 ? 11 : 6;
  const riv = getOrCreateRivalry(league, teamAId, teamBId);
  const log = ensureRivalrySeasonLog(riv, league.seasonYear || 2026);
  riv.heat = clamp((riv.heat || 10) + boost, 0, 88);
  log.offseasonMoves = (log.offseasonMoves || 0) + 1;
  log.offseasonHeatAdded = (log.offseasonHeatAdded || 0) + boost;

  const aAbbr = league.teams?.find(t => t.id === teamAId)?.abbr || teamAId;
  const bAbbr = league.teams?.find(t => t.id === teamBId)?.abbr || teamBId;
  riv.events.unshift({
    id: nextId('rv'),
    year: league.seasonYear || 2026,
    day: league.currentDay || 1,
    type: 'trade',
    text: `Trade fireworks: ${moved.map(p => p.name).join(' & ')} swapped between ${aAbbr} & ${bAbbr}, sparking reunion heat.`,
  });
  if (riv.events.length > 14) riv.events.length = 14;
  return riv;
}

// Multi-year Offseason Rivalry Rollover:
// - Evaluates core player continuity (similar main players vs rebuild/turnover)
// - Preserves natural geographic/historic rivalry floors
// - Cools gently (or sharply on rebuild) if last season ended cleanly
// - Heats up entering the new season if there were playoff eliminations, playoff incidents, or offseason moves!
export function rolloverRivalriesForNewSeason(league, newYear) {
  if (!league?.teams || !Array.isArray(league.players)) return [];
  ensureLeagueRivalries(league);
  const teamMap = new Map(league.teams.map(t => [t.id, t]));
  const prevCores = league.prevSeasonCores || {};
  const newCores = {};
  for (const t of league.teams) {
    newCores[t.id] = getTeamCorePlayerIds(league.players, t.id, 5);
  }

  // Ensure every geographic rivalry exists in the map
  for (const [key, geo] of Object.entries(GEOGRAPHIC_RIVALRIES)) {
    if (!league.rivalries[key]) {
      const [a, b] = key.split('__');
      getOrCreateRivalry(league, a, b);
    } else if (!league.rivalries[key].label) {
      league.rivalries[key].label = geo.label;
    }
  }

  const rolloverReport = [];

  for (const riv of Object.values(league.rivalries)) {
    if (!Array.isArray(riv.teams) || riv.teams.length !== 2) continue;
    const [idA, idB] = riv.teams;
    const teamA = teamMap.get(idA);
    const teamB = teamMap.get(idB);
    if (!teamA || !teamB) continue;

    const nat = getNaturalRivalryInfo(teamA, teamB);
    const curSetA = new Set(league.players.filter(p => p.teamId === idA).map(p => p.id));
    const curSetB = new Set(league.players.filter(p => p.teamId === idB).map(p => p.id));
    const prevA = prevCores[idA] || newCores[idA] || [];
    const prevB = prevCores[idB] || newCores[idB] || [];
    const overlapA = prevA.length ? prevA.filter(id => curSetA.has(id)).length / prevA.length : 1;
    const overlapB = prevB.length ? prevB.filter(id => curSetB.has(id)).length / prevB.length : 1;
    const pairContinuity = Math.round(((overlapA + overlapB) / 2) * 100) / 100;

    const log = riv.seasonLog || {};
    const hadPlayoffElim = Boolean(log.playoffEliminatorId);
    const hadPlayoffIncidents = (log.playoffIncidents || 0) > 0;
    const hadRegularIncidents = (log.regularIncidents || 0) > 0;
    const hadOffseasonMoves = (log.offseasonMoves || 0) > 0;

    const prevHeat = Math.round(riv.heat || nat.floor);
    let nextHeat = prevHeat;
    let reason = 'clean_offseason_cool';

    if (hadPlayoffElim || hadPlayoffIncidents || hadOffseasonMoves) {
      // Heated finish / playoff clash / offseason poaching: starts the new season HOT!
      if (hadPlayoffElim && pairContinuity >= 0.55) {
        const rematchSpark = 4 + (hadPlayoffIncidents ? 4 : 0) + (log.playoffGames >= 6 ? 2 : 0);
        nextHeat = clamp(prevHeat + rematchSpark, nat.floor, 90);
        reason = 'playoff_rematch_heating_up';
        const wAbbr = teamMap.get(log.playoffEliminatorId)?.abbr || log.playoffEliminatorId;
        const lAbbr = teamMap.get(log.playoffEliminatedId)?.abbr || log.playoffEliminatedId;
        riv.events.unshift({
          id: nextId('rv'),
          year: newYear,
          day: 1,
          type: 'playoff',
          text: `${newYear} Tip-Off: Core rosters return after ${wAbbr} knocked out ${lAbbr} — revenge tension enters the season sizzling.`,
        });
      } else if (hadPlayoffIncidents || hadOffseasonMoves) {
        const spark = (hadPlayoffIncidents ? 4 : 0) + (hadOffseasonMoves ? 3 : 0);
        nextHeat = clamp(prevHeat + spark, nat.floor, 90);
        reason = hadOffseasonMoves ? 'offseason_transaction_spark' : 'playoff_incident_carryover';
      } else {
        // Playoff elim happened, but one or both teams blew up their core: softens slightly instead of spiking
        nextHeat = clamp(prevHeat - 4, nat.floor, 88);
        reason = 'playoff_elim_roster_turnover';
      }
    } else {
      // Everything ended cleanly: cools naturally based on core continuity & geographic status
      let coolAmt;
      if (pairContinuity >= 0.72) {
        // Main players are still here -> remembers old beef, cools only a little
        coolAmt = nat.isGeographic ? 3 : 5;
        reason = hadRegularIncidents ? 'high_continuity_simmer' : 'clean_cool_same_cores';
        if (hadRegularIncidents) coolAmt = Math.max(1, coolAmt - 2);
      } else if (pairContinuity >= 0.42) {
        // Partial roster change -> cools moderately
        coolAmt = nat.isGeographic ? 6 : 10;
        reason = 'moderate_cool_partial_turnover';
      } else {
        // Major roster turnover / rebuild -> old player-driven beef fades sharply toward geographic floor
        coolAmt = nat.isGeographic ? 9 : 16;
        reason = 'sharp_cool_roster_rebuild';
      }
      nextHeat = Math.max(nat.floor, prevHeat - coolAmt);
    }

    riv.heat = Math.round(nextHeat);
    riv.lastOffseasonSummary = {
      year: newYear,
      prevHeat,
      newHeat: riv.heat,
      delta: riv.heat - prevHeat,
      pairContinuity,
      isGeographic: nat.isGeographic,
      floor: nat.floor,
      reason,
    };
    // Reset per-season ledger for the new campaign
    riv.seasonLog = {
      season: newYear,
      playoffEliminatorId: null,
      playoffEliminatedId: null,
      playoffRound: 0,
      playoffGames: 0,
      playoffIncidents: 0,
      regularIncidents: 0,
      offseasonMoves: 0,
      offseasonHeatAdded: 0,
    };
    if (riv.events.length > 14) riv.events.length = 14;
    if (riv.heat !== prevHeat || hadPlayoffElim || hadOffseasonMoves) {
      rolloverReport.push({ key: riv.key, teams: riv.teams, ...riv.lastOffseasonSummary });
    }
  }

  // Save new season's opening core rosters for next year's continuity check
  league.prevSeasonCores = newCores;
  return rolloverReport;
}

// Find active revenge-game / ex-team returnees for a matchup
export function findExTeamReturnees(homeRoster = [], awayRoster = [], homeId, awayId) {
  const list = [];
  for (const p of awayRoster) {
    if (p.prevTeams?.includes(homeId) && p.ovr >= 74) {
      list.push({ player: p, returningTo: homeId, nowWith: awayId, isHomeReturn: true });
    }
  }
  for (const p of homeRoster) {
    if (p.prevTeams?.includes(awayId) && p.ovr >= 74) {
      list.push({ player: p, returningTo: awayId, nowWith: homeId, isHomeReturn: false });
    }
  }
  return list.sort((a, b) => b.player.ovr - a.player.ovr);
}

// Compute starting Heat (0-100) for a matchup from rivalry, playoff series, ex-team grudges & ref strictness
export function computeStartingHeat({
  league = null,
  homeTeam,
  awayTeam,
  homeRoster = [],
  awayRoster = [],
  isPlayoff = false,
  seriesGameNum = 1,
  crew = null,
}) {
  if (!homeTeam || !awayTeam) {
    return { startHeat: 12, reasons: [], rivalry: null, returnees: [] };
  }
  const rivalry = league ? getOrCreateRivalry(league, homeTeam.id, awayTeam.id) : null;
  const nat = getNaturalRivalryInfo(homeTeam, awayTeam);
  const reasons = [];
  let heat = 10;

  if (rivalry && rivalry.heat > 10) {
    const rivAdd = Math.round((rivalry.heat - 8) * 0.85);
    heat += rivAdd;
    reasons.push(rivalry.label ? `${rivalry.label} (+${rivAdd})` : `Team Rivalry (+${rivAdd})`);
  }

  if (nat.isGeographic && (!rivalry || !rivalry.label || rivalry.heat <= nat.floor + 2)) {
    reasons.push(`Natural ${nat.kind === 'metro' ? 'Cross-Town' : nat.kind === 'historic' ? 'Historic' : 'Geographic'} Rivalry (Floor ${nat.floor})`);
  }

  if (rivalry?.lastOffseasonSummary) {
    const s = rivalry.lastOffseasonSummary;
    if (s.reason === 'playoff_rematch_heating_up') {
      reasons.push(`Playoff Rematch Carryover (${Math.round(s.pairContinuity * 100)}% cores back)`);
    } else if (s.reason === 'offseason_transaction_spark') {
      reasons.push(`Offseason Transaction Bad Blood`);
    } else if (s.reason === 'sharp_cool_roster_rebuild' && s.delta < 0) {
      reasons.push(`Roster Turnover Cooled Old Beef (${s.delta})`);
    }
  }

  if (homeTeam.div && homeTeam.div === awayTeam.div) {
    heat += 4;
    reasons.push(`Division Matchup (+4)`);
  }

  if (isPlayoff) {
    const poAdd = 16 + Math.min(6, Math.max(0, (seriesGameNum || 1) - 1)) * 3;
    heat += poAdd;
    reasons.push(`Playoff Intensity${seriesGameNum > 1 ? ` · Game ${seriesGameNum}` : ''} (+${poAdd})`);
  }

  // Ex-team returnees (e.g., Giannis returning to Milwaukee, Luka returning to Dallas)
  const returnees = findExTeamReturnees(homeRoster, awayRoster, homeTeam.id, awayTeam.id);
  if (returnees.length > 0) {
    const top = returnees[0];
    const starBoost = top.player.ovr >= 90 ? 12 : top.player.ovr >= 83 ? 8 : 5;
    const totalRet = Math.min(18, starBoost + Math.max(0, returnees.length - 1) * 3);
    heat += totalRet;
    reasons.push(`${top.player.name} faces former team ${top.returningTo} (+${totalRet})`);
  }

  // Recent fight / scuffle carryover from rivalry events
  const recentFight = (rivalry?.events || []).slice(0, 4).some(e => e.type === 'fight');
  if (recentFight) {
    heat += 6;
    reasons.push('Past fight / altercation carryover (+6)');
  }

  // Referee strictness / weak Game Control slightly shifts starting tension
  if (crew) {
    if (crew.crewGameControl <= 60) {
      heat += 4;
      reasons.push(`Loose Crew Control (${crew.crewGameControl}) (+4)`);
    } else if (crew.crewGameControl >= 86) {
      heat -= 3;
      reasons.push(`Strong Crew Chief Control (${crew.crewGameControl}) (-3)`);
    }
  }

  return {
    startHeat: Math.round(clamp(heat, 8, 66)),
    reasons,
    rivalry,
    returnees,
  };
}

// Performance impact of chippiness (Heat >= 45):
// High Competitiveness players thrive; low Resilience / Media-Sensitive players lose focus & shoot worse
export function getChippinessShootMod(player, heat = 0, oppStanceId = 'normal') {
  if (!player || heat < 42) return 0;
  const tr = ensurePlayerPersonality(player);
  const intensity = clamp((heat - 40) / 60, 0, 1); // 0..1
  let mod = 0;

  // High Competitiveness thrives in chippy, heated battles!
  if (tr.competitiveness >= 76) {
    mod += ((tr.competitiveness - 72) / 27) * 0.024 * intensity;
  } else if (tr.competitiveness <= 48) {
    mod -= ((52 - tr.competitiveness) / 40) * 0.018 * intensity;
  }

  // Low Resilience or High Media Sensitivity rattles focus under hostility
  if (tr.resilience <= 55) {
    mod -= ((58 - tr.resilience) / 45) * 0.020 * intensity;
  }
  if (tr.mediaSensitivity >= 74) {
    mod -= ((tr.mediaSensitivity - 70) / 29) * 0.014 * intensity;
  }

  // Opponent "Send a Message" stance rattles low-resilience players even more
  if (oppStanceId === 'message' && tr.resilience < 65) {
    mod -= 0.008 * intensity;
  }

  return clamp(mod, -0.032, 0.028);
}

// Roll escalation incident on Heat × Temperament + trigger, lowered by on-floor Leadership
// Returns null or { kind: 'shove' | 'tech' | 'flagrant1' | 'flagrant2' | 'scuffle' | 'fight', heatDelta }
export function rollHeatEscalation({
  heat = 0,
  player,
  trigger = 'contact', // 'missed_call' | 'hard_foul' | 'poster_dunk' | 'showboat' | 'taunt' | 'shove' | 'contact'
  floorLeadership = 65,
  crew = null,
  stanceId = 'normal',
}) {
  if (!player || heat < 40) return null;
  const tr = ensurePlayerPersonality(player);
  const temp = tr.temperament ?? 48;
  const stance = getStanceDef(stanceId);

  // Calm player (temperament <= 35) almost never snaps!
  if (temp <= 34 && heat < 88) return null;

  const triggerWeight = {
    hard_foul: 1.45,
    missed_call: 1.15,
    poster_dunk: 1.10,
    showboat: 1.25,
    taunt: 1.20,
    shove: 1.50,
    contact: 0.72,
  }[trigger] || 0.85;

  // Leadership on the floor lowers odds of snapping
  const leaderDamp = clamp(1.12 - (floorLeadership - 62) * 0.011, 0.58, 1.18);
  // Weak crew control lets things snowball; strict ref tech threshold raises tech likelihood
  const crewCtrl = crew?.crewGameControl ?? 70;
  const crewTechThr = crew?.crewTechThreshold ?? 55;
  const controlMult = clamp(1.22 - (crewCtrl - 55) * 0.009, 0.72, 1.32);
  const strictTechMult = clamp(1.28 - (crewTechThr - 40) * 0.0085, 0.65, 1.45);

  // Core score: Heat (0.4..1.0) × Temperament^1.35
  const tempFactor = Math.pow(clamp((temp - 18) / 81, 0.05, 1.0), 1.35);
  const heatFactor = clamp((heat - 30) / 70, 0.08, 1.0);
  const snapChance = clamp(
    (heat >= 80 ? 0.28 : 0.056) * heatFactor * tempFactor * triggerWeight * leaderDamp * controlMult * stance.techRiskMult,
    0.001,
    0.58
  );

  if (Math.random() >= snapChance) return null;

  // Escalation ladder strictly follows Heat bands!
  if (heat < 60) {
    // 40-59: trash talk, shoves, staredowns (rare quick tech only if ref is super strict & player very volatile)
    if (temp >= 80 && crewTechThr <= 40 && Math.random() < 0.22) {
      return { kind: 'tech', heatDelta: 9 };
    }
    return { kind: 'shove', heatDelta: 6 };
  }

  if (heat < 80) {
    // 60-79: technicals & Flagrant 1s become likelier
    const r = Math.random();
    const techShare = clamp(0.42 * strictTechMult, 0.28, 0.66);
    if (trigger === 'hard_foul' && r < 0.34) return { kind: 'flagrant1', heatDelta: 12 };
    if (r < techShare) return { kind: 'tech', heatDelta: 10 };
    return { kind: 'shove', heatDelta: 7 };
  }

  // 80-100: Flagrant 2s, scuffles, and VERY RARE fights (~2-5 per season league-wide!)
  const r = Math.random();
  const fightProb = temp >= 62 && (trigger === 'hard_foul' || trigger === 'shove' || trigger === 'showboat')
    ? clamp(0.28 * (heat / 85) * ((temp - 45) / 54) * controlMult, 0.09, 0.40)
    : (temp >= 68 ? 0.14 : 0.04);
  if (r < fightProb) return { kind: 'fight', heatDelta: 15 };
  if (trigger === 'hard_foul' && r < 0.42) return { kind: 'flagrant2', heatDelta: 14 };
  if (r < 0.66) return { kind: 'scuffle', heatDelta: 10 };
  return { kind: 'tech', heatDelta: 8 };
}

// Check if a veteran leader on the floor steps in to calm Heat down
export function maybeVeteranCalmDown(onCourtPlayers = [], heat = 0) {
  if (heat < 44 || !onCourtPlayers.length) return null;
  const leaders = onCourtPlayers
    .map(p => ({ p, lead: ensurePlayerPersonality(p).leadership }))
    .filter(x => x.lead >= 80)
    .sort((a, b) => b.lead - a.lead);
  if (!leaders.length) return null;
  const top = leaders[0];
  const prob = clamp(0.025 + ((top.lead - 78) / 21) * 0.045, 0.02, 0.08);
  if (Math.random() < prob) {
    return { leader: top.p, coolAmount: Math.round(rand(7, 13)) };
  }
  return null;
}

// Apply post-game / season discipline consequences (accumulated techs, flagrant pts, fights, leaving bench, teammate backup chemistry)
export function applyDisciplineAndDrama(league, game, session) {
  if (!league || !session) return;
  ensureLeagueRivalries(league);
  const isPlayoff = game?.type === 'playoff' || game?.type === 'playin';
  const homeTeam = league.teams.find(t => t.id === session.homeTeamId);
  const awayTeam = league.teams.find(t => t.id === session.awayTeamId);
  if (!homeTeam || !awayTeam) return;
  const pIndex = new Map(league.players.map(p => [p.id, p]));

  // 1. Accumulated Technicals & Flagrant Points suspensions
  const processSideBox = (sideBox, team) => {
    for (const [pid, gl] of Object.entries(sideBox || {})) {
      const p = pIndex.get(pid);
      if (!p) continue;

      if ((gl.techs || 0) > 0) {
        if (isPlayoff) {
          p.playoffTechs = (p.playoffTechs || 0) + gl.techs;
          if (p.playoffTechs >= 7 && (p.playoffTechs - gl.techs) < 7) {
            p.suspension = { gamesLeft: 1, reason: 'Playoff Tech Limit (7 Techs)' };
            p.finesTotal = (p.finesTotal || 0) + 5000;
            league.news.unshift({
              id: nextId('nw'), day: league.currentDay, cat: 'Discipline', teamId: team.id,
              text: `${p.name} (${team.abbr}) suspended 1 playoff game after hitting 7 postseason technical fouls.`,
            });
          }
        } else {
          const prevT = p.seasonTechs || 0;
          p.seasonTechs = prevT + gl.techs;
          // 16th tech = 1-game suspension; every 2nd tech thereafter (18, 20...) = 1-game suspension
          const crossed16 = prevT < 16 && p.seasonTechs >= 16;
          const crossedExtra = p.seasonTechs >= 18 && Math.floor((p.seasonTechs - 16) / 2) > Math.floor(Math.max(0, prevT - 16) / 2);
          if (crossed16 || crossedExtra) {
            p.suspension = { gamesLeft: 1, reason: `Accumulated Technicals (${p.seasonTechs})` };
            p.finesTotal = (p.finesTotal || 0) + 5000;
            league.news.unshift({
              id: nextId('nw'), day: league.currentDay, cat: 'Discipline', teamId: team.id,
              text: `${p.name} (${team.abbr}) automatically suspended 1 game after picking up his ${p.seasonTechs}th technical foul of the season.`,
            });
          }
        }
      }

      if ((gl.flagrantPts || 0) > 0) {
        const prevFP = p.flagrantPoints || 0;
        p.flagrantPoints = prevFP + gl.flagrantPts;
        const limit = isPlayoff ? 4 : 5;
        if (p.flagrantPoints >= limit && prevFP < limit) {
          p.suspension = { gamesLeft: 1, reason: `Flagrant Foul Points (${p.flagrantPoints} pts)` };
          p.finesTotal = (p.finesTotal || 0) + 15000;
          league.news.unshift({
            id: nextId('nw'), day: league.currentDay, cat: 'Discipline', teamId: team.id,
            text: `${p.name} (${team.abbr}) suspended 1 game & fined $15K after reaching ${p.flagrantPoints} flagrant foul points.`,
          });
        }
      }
    }
  };
  processSideBox(session.box?.home, homeTeam);
  processSideBox(session.box?.away, awayTeam);

  // 2. Process major in-game drama events (fights, scuffles, teammate backup chemistry, leaving the bench)
  const incidents = session.dramaIncidents || [];
  const rivalry = getOrCreateRivalry(league, homeTeam.id, awayTeam.id);
  const seasonLog = ensureRivalrySeasonLog(rivalry, league.seasonYear || 2026);
  const natInfo = getNaturalRivalryInfo(homeTeam, awayTeam);

  for (const inc of incidents) {
    const p1 = pIndex.get(inc.playerId);
    const p2 = inc.oppPlayerId ? pIndex.get(inc.oppPlayerId) : null;
    const t1 = inc.side === 'home' ? homeTeam : awayTeam;
    const t2 = inc.side === 'home' ? awayTeam : homeTeam;

    if (inc.kind === 'fight' && p1) {
      const susp1 = randInt(2, 5);
      const fine1 = randInt(25, 50) * 1000;
      p1.suspension = { gamesLeft: Math.max(p1.suspension?.gamesLeft || 0, susp1), reason: `On-Court Fight vs ${t2.abbr}` };
      p1.finesTotal = (p1.finesTotal || 0) + fine1;
      revealPlayerTrait(league, p1, 'temperament', {
        title: `Suspended ${susp1}g (Fight)`,
        text: `ejected and fined $${(fine1 / 1000).toFixed(0)}K after an on-court fight vs ${t2.abbr}.`,
        impact: 'negative',
        forceNews: false,
      });

      if (p2) {
        const susp2 = randInt(1, 4);
        const fine2 = randInt(20, 40) * 1000;
        p2.suspension = { gamesLeft: Math.max(p2.suspension?.gamesLeft || 0, susp2), reason: `On-Court Fight vs ${t1.abbr}` };
        p2.finesTotal = (p2.finesTotal || 0) + fine2;
      }

      // Check Leaving the Bench (rare automatic 1-game suspension!)
      const leftBenchNames = [];
      for (const [sideTeam, sideKey] of [[t1, inc.side], [t2, inc.side === 'home' ? 'away' : 'home']]) {
        const onSet = new Set(session.onCourt?.[sideKey] || []);
        const bench = league.players.filter(pl => pl.teamId === sideTeam.id && !onSet.has(pl.id) && !pl.injury && !pl.suspension);
        for (const bp of bench) {
          const btr = ensurePlayerPersonality(bp);
          const leaveProb = clamp((btr.temperament - 60) * 0.002 + (btr.loyalty - 65) * 0.0015 - (btr.professionalism - 55) * 0.002, 0, 0.14);
          if (leaveProb > 0.02 && Math.random() < leaveProb) {
            bp.suspension = { gamesLeft: 1, reason: 'Left Bench Area During Altercation' };
            bp.finesTotal = (bp.finesTotal || 0) + 15000;
            leftBenchNames.push(`${bp.name} (${sideTeam.abbr})`);
            break; // max 1 per bench
          }
        }
      }

      const benchNote = leftBenchNames.length ? ` ${leftBenchNames.join(' & ')} also suspended 1g for leaving the bench!` : '';
      const headline = `FIGHT! ${p1.name} (${t1.abbr})${p2 ? ` and ${p2.name} (${t2.abbr})` : ''} exchange blows — ${p1.name} suspended ${susp1} games & fined $${(fine1 / 1000).toFixed(0)}K.${benchNote}`;
      league.news.unshift({ id: nextId('nw'), day: league.currentDay, cat: 'Drama', teamId: t1.id, text: headline });

      // Carry fight into persistent rivalry (even hotter if it exploded in the playoffs!)
      rivalry.heat = clamp((rivalry.heat || 12) + (isPlayoff ? 20 : 16), 0, 90);
      if (isPlayoff) seasonLog.playoffIncidents += 2;
      else seasonLog.regularIncidents += 1;
      rivalry.events.unshift({
        id: nextId('rv'),
        year: league.seasonYear,
        day: league.currentDay,
        type: 'fight',
        text: `${isPlayoff ? 'Playoff ' : ''}On-court fight between ${p1.name} (${t1.abbr})${p2 ? ` & ${p2.name} (${t2.abbr})` : ''} sparked ejections, suspensions & fines.${benchNote}`,
      });
    }

    // Teammate backup chemistry check on fights & scuffles
    if ((inc.kind === 'fight' || inc.kind === 'scuffle') && p1) {
      const mates = league.players.filter(pl => pl.teamId === t1.id && pl.id !== p1.id && (session.onCourt?.[inc.side] || []).includes(pl.id));
      let backedUp = 0;
      let hungDry = 0;
      for (const m of mates) {
        const mtr = ensurePlayerPersonality(m);
        if (mtr.loyalty >= 64 || mtr.competitiveness >= 72 || mtr.leadership >= 72) {
          m.morale = clamp((m.morale ?? 80) + 3, 30, 100);
          backedUp++;
        } else if (mtr.loyalty <= 46 && mtr.ego >= 68) {
          m.morale = clamp((m.morale ?? 80) - 3, 30, 100);
          hungDry++;
        }
      }
      if (backedUp >= 2 && hungDry === 0) {
        t1.chemistryCarry = clamp((t1.chemistryCarry || 0) + 2, -12, 12);
        t1.chemistry = clamp((t1.chemistry ?? 75) + 2, 25, 99);
      } else if (hungDry > 0) {
        t1.chemistryCarry = clamp((t1.chemistryCarry || 0) - 2, -12, 12);
        t1.chemistry = clamp((t1.chemistry ?? 75) - 2, 25, 99);
      }
    }

    if (inc.kind === 'scuffle' && p1) {
      rivalry.heat = clamp((rivalry.heat || 10) + (isPlayoff ? 9 : 6), 0, 90);
      if (isPlayoff) seasonLog.playoffIncidents += 1;
      else seasonLog.regularIncidents += 1;
      rivalry.events.unshift({
        id: nextId('rv'),
        year: league.seasonYear,
        day: league.currentDay,
        type: 'scuffle',
        text: `${isPlayoff ? 'Playoff ' : ''}Heated scuffle involving ${p1.name} (${t1.abbr})${p2 ? ` and ${p2.name} (${t2.abbr})` : ''} forced officials to separate both teams.`,
      });
    }
  }

  // 3. Record matchup result in rivalry.recentGames (keeps last 10 meetings!)
  const peakHeat = Math.round(session.crew?.peakHeat ?? session.heat ?? 0);
  const diff = Math.abs(session.homeScore - session.awayScore);
  const hasFight = incidents.some(i => i.kind === 'fight');
  const hasScuffle = incidents.some(i => i.kind === 'scuffle');
  const totalTechs = Object.values(session.box?.home || {}).reduce((s, l) => s + (l.techs || 0), 0)
    + Object.values(session.box?.away || {}).reduce((s, l) => s + (l.techs || 0), 0);
  const totalFlagrantPts = Object.values(session.box?.home || {}).reduce((s, l) => s + (l.flagrantPts || 0), 0)
    + Object.values(session.box?.away || {}).reduce((s, l) => s + (l.flagrantPts || 0), 0);
  const tag = hasFight ? 'FIGHT' : hasScuffle ? 'SCUFFLE' : session.ot ? `${session.ot}OT` : isPlayoff ? 'PLAYOFF' : diff <= 3 ? 'THRILLER' : peakHeat >= 65 ? 'CHIPPY' : null;

  if (isPlayoff && (totalFlagrantPts >= 1 || totalTechs >= 3)) {
    seasonLog.playoffIncidents += 1;
  }

  rivalry.recentGames = rivalry.recentGames || [];
  rivalry.recentGames.unshift({
    id: game?.id || nextId('rg'),
    season: league.seasonYear,
    day: game?.day || league.currentDay || 1,
    type: game?.type || 'regular',
    homeId: homeTeam.id,
    awayId: awayTeam.id,
    homeScore: session.homeScore,
    awayScore: session.awayScore,
    ot: session.ot || 0,
    peakHeat,
    techs: totalTechs,
    tag,
  });
  if (rivalry.recentGames.length > 10) rivalry.recentGames.length = 10;

  // Close thriller / playoff war / high-heat game adds persistent rivalry storyline
  if (isPlayoff && diff <= 5) {
    rivalry.heat = clamp((rivalry.heat || 10) + 5, 0, 90);
    rivalry.events.unshift({
      id: nextId('rv'), year: league.seasonYear, day: league.currentDay, type: 'playoff',
      text: `Nail-biting playoff battle (${awayTeam.abbr} ${session.awayScore}–${session.homeScore} ${homeTeam.abbr}${session.ot ? ` in ${session.ot}OT` : ''}) raised the stakes.`,
    });
  } else if (!hasFight && !hasScuffle && peakHeat >= 68 && totalTechs >= 2) {
    rivalry.heat = clamp((rivalry.heat || 10) + 4, 0, 90);
    rivalry.events.unshift({
      id: nextId('rv'), year: league.seasonYear, day: league.currentDay, type: 'chippy',
      text: `Chippy contest (${totalTechs} technicals, peak Heat ${peakHeat}) left tempers simmering between ${awayTeam.abbr} & ${homeTeam.abbr}.`,
    });
  } else if (peakHeat < 35 && !isPlayoff && (rivalry.heat || 0) > Math.max(16, natInfo.floor)) {
    // Quiet non-rivalry game gently cools persistent heat by 1 (never below natural geographic/division floor!)
    rivalry.heat = Math.max(natInfo.floor, rivalry.heat - 1);
  }

  if (rivalry.events.length > 14) rivalry.events.length = 14;
}

// Build complete Rivalry & Heat Meter intel payload for the clickable UI modal
export function getMatchupHeatIntel(league, teamAId, teamBId, { isPlayoff = false, seriesGameNum = 1, liveSession = null } = {}) {
  if (!league || !teamAId || !teamBId) return null;
  const teamA = league.teams.find(t => t.id === teamAId);
  const teamB = league.teams.find(t => t.id === teamBId);
  if (!teamA || !teamB) return null;

  const rosterA = league.players.filter(p => p.teamId === teamAId);
  const rosterB = league.players.filter(p => p.teamId === teamBId);
  const calc = computeStartingHeat({
    league,
    homeTeam: teamA,
    awayTeam: teamB,
    homeRoster: rosterA,
    awayRoster: rosterB,
    isPlayoff,
    seriesGameNum,
    crew: liveSession?.crew || null,
  });

  const rivalry = calc.rivalry;
  // Combine rivalry.recentGames with any archived/schedule games if recentGames is sparse
  let recentGames = [...(rivalry?.recentGames || [])];
  if (recentGames.length < 10) {
    const seen = new Set(recentGames.map(g => g.id));
    const extras = (league.schedule || [])
      .filter(g => g.played && ((g.homeId === teamAId && g.awayId === teamBId) || (g.homeId === teamBId && g.awayId === teamAId)) && !seen.has(g.id))
      .sort((a, b) => (b.day || 0) - (a.day || 0))
      .slice(0, 10 - recentGames.length)
      .map(g => ({
        id: g.id,
        season: g.seasonYear || league.seasonYear,
        day: g.day || 1,
        type: g.type || 'regular',
        homeId: g.homeId,
        awayId: g.awayId,
        homeScore: g.homeScore,
        awayScore: g.awayScore,
        ot: g.ot || 0,
        peakHeat: g.officiating?.peakHeat ?? 0,
        techs: g.officiating?.techsCalled ?? 0,
        tag: g.ot ? `${g.ot}OT` : g.type === 'playoff' ? 'PLAYOFF' : null,
      }));
    recentGames = [...recentGames, ...extras].slice(0, 10);
  }

  const currentHeat = liveSession ? Math.round(liveSession.crew?.heat ?? liveSession.heat ?? calc.startHeat) : calc.startHeat;
  const peakHeat = liveSession ? Math.round(liveSession.crew?.peakHeat ?? currentHeat) : currentHeat;

  return {
    teamA,
    teamB,
    label: rivalry?.label || 'League Matchup',
    rivalryRating: Math.round(rivalry?.heat || 10),
    startHeat: calc.startHeat,
    currentHeat,
    peakHeat,
    tier: getHeatTier(currentHeat),
    reasons: calc.reasons,
    returnees: calc.returnees,
    events: rivalry?.events || [],
    recentGames,
  };
}
