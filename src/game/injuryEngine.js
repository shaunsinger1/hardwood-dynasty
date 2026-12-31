// =============================================================================
// HARDWOOD DYNASTY — INJURY ENGINE (STEP 1: Player Data & Risk Check)
// =============================================================================
// All numeric constants and the full injury catalog live in ./injuryConfig.js.
// Step 1 provides:
//   - Player data hydration: durability (25-99), fatigue (0-100), injuryHistory by body part
//   - Fatigue accumulation & rest-day recovery
//   - Pure, transparent risk calculation & roll on valid physical events ONLY
//     (never caused by stick input alone!)
// =============================================================================

import {
  BODY_PARTS,
  BODY_PART_KEYS,
  DEFAULT_INJURY_FREQUENCY,
  INJURY_CATALOG,
  INJURY_FREQUENCY_PRESETS,
  NON_INJURY_EVENTS,
  PLAYER_DATA_CONFIG,
  RECOVERY_CONFIG,
  RISK_CONFIG,
  SEVERITY_TIERS,
  VALID_INJURY_EVENTS,
} from './injuryConfig.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function emptyBodyPartRecord() {
  return {
    count: 0,
    lastDay: null,
    lastSeverity: null,
    totalGamesMissed: 0,
    events: [], // [{ id, name, day, season, severity, gamesMissed }]
  };
}

export function createEmptyInjuryHistory() {
  const hist = {};
  for (const part of BODY_PART_KEYS) {
    hist[part] = emptyBodyPartRecord();
  }
  return hist;
}

// Deterministic gaussian-ish helper for realistic player durability spread
function sampleDurabilityBase(player) {
  const cfg = PLAYER_DATA_CONFIG;
  const u1 = Math.max(0.0001, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  let dur = cfg.durabilityBaseMean + z * cfg.durabilityStdDev;

  const hasIronMan = Array.isArray(player?.badges) && player.badges.includes('Iron Man');
  if (hasIronMan) dur += cfg.ironManBonus;

  const h = player?.heightIn ?? 78;
  if (h > cfg.bigManPenaltyHeightIn) {
    dur -= (h - cfg.bigManPenaltyHeightIn) * cfg.bigManPenaltyPerIn;
  }

  const w = player?.weight ?? 215;
  if (w > cfg.heavyWeightLbs) {
    dur -= cfg.heavyWeightPenalty;
  }

  const age = player?.age ?? 25;
  if (age > cfg.ageDurabilityDeclineStart) {
    dur -= (age - cfg.ageDurabilityDeclineStart) * cfg.ageDurabilityDeclinePerYear;
  }

  // Slight blend with stamina attribute so well-conditioned players trend tougher
  const stam = player?.attrs?.stamina ?? 75;
  dur += (stam - 75) * 0.14;

  return Math.round(clamp(dur, cfg.durabilityMin, cfg.durabilityMax));
}

// Ensure every player has Step 1 injury data fields cleanly initialized
export function ensurePlayerInjuryData(player) {
  if (!player) return null;
  const cfg = PLAYER_DATA_CONFIG;

  if (typeof player.durability !== 'number' || Number.isNaN(player.durability)) {
    player.durability = sampleDurabilityBase(player);
  } else {
    player.durability = Math.round(clamp(player.durability, cfg.durabilityMin, cfg.durabilityMax));
  }

  if (typeof player.fatigue !== 'number' || Number.isNaN(player.fatigue)) {
    player.fatigue = 0;
  } else {
    player.fatigue = Math.round(clamp(player.fatigue, cfg.fatigueMin, cfg.fatigueMax) * 10) / 10;
  }

  if (!player.injuryHistory || typeof player.injuryHistory !== 'object') {
    player.injuryHistory = createEmptyInjuryHistory();
  } else {
    for (const part of BODY_PART_KEYS) {
      if (!player.injuryHistory[part] || typeof player.injuryHistory[part] !== 'object') {
        player.injuryHistory[part] = emptyBodyPartRecord();
      } else {
        const rec = player.injuryHistory[part];
        rec.count = rec.count || 0;
        rec.totalGamesMissed = rec.totalGamesMissed || 0;
        if (!Array.isArray(rec.events)) rec.events = [];
      }
    }
  }

  if (player.lastPlayedDay === undefined) {
    player.lastPlayedDay = null;
  }

  return player;
}

// Ensure league-level injury settings and hydrate all players
export function ensureLeagueInjuryData(league) {
  if (!league) return null;
  if (!league.settings || typeof league.settings !== 'object') {
    league.settings = {};
  }
  const freq = league.settings.injuryFrequency;
  if (!freq || !INJURY_FREQUENCY_PRESETS[freq]) {
    league.settings.injuryFrequency = DEFAULT_INJURY_FREQUENCY;
  }
  if (Array.isArray(league.players)) {
    for (const p of league.players) {
      ensurePlayerInjuryData(p);
    }
  }
  return league;
}

// Update persistent player fatigue (0–100) after playing a game or resting
export function updatePlayerFatigue(player, { minutesPlayed = 0, isBackToBack = false, restDays = 0, currentDay = null } = {}) {
  ensurePlayerInjuryData(player);
  const cfg = PLAYER_DATA_CONFIG;

  // Recover from rest days between games first
  if (restDays > 0) {
    const prof = player.personality?.professionalism ?? 65;
    const profMult = 1 + clamp((prof - 65) / 35, -0.15, 1) * cfg.fatigueProfRecoveryBonus;
    const recovery = restDays * cfg.fatigueRecoveryPerRestDay * profMult;
    player.fatigue = Math.max(cfg.fatigueMin, player.fatigue - recovery);
  } else if (isBackToBack && minutesPlayed > 0) {
    const prof = player.personality?.professionalism ?? 65;
    const profMult = 1 + clamp((prof - 65) / 35, -0.1, 1) * cfg.fatigueProfRecoveryBonus;
    player.fatigue = Math.max(cfg.fatigueMin, player.fatigue - cfg.fatigueRecoveryBackToBack * profMult);
  }

  // Add load from minutes played in this game
  if (minutesPlayed > 0) {
    const stam = player.attrs?.stamina ?? 75;
    const stamRelief = clamp((stam - 50) / 49, 0, 1) * cfg.fatigueStaminaReliefMax;
    const gameLoad = minutesPlayed * cfg.fatigueBasePerMin * (1 - stamRelief);
    const b2bAdd = isBackToBack ? cfg.fatigueBackToBackBonus : 0;
    player.fatigue = clamp(player.fatigue + gameLoad + b2bAdd, cfg.fatigueMin, cfg.fatigueMax);
    if (currentDay !== null) {
      player.lastPlayedDay = currentDay;
    }
  }

  player.fatigue = Math.round(player.fatigue * 10) / 10;
  return player.fatigue;
}

// Record a past injury into the player's body-part history (used by Step 2 & tests)
export function recordBodyPartHistory(player, bodyPart, { id = null, name = 'Injury', severity = 'minor', day = 0, season = null, gamesMissed = 0 } = {}) {
  ensurePlayerInjuryData(player);
  const key = BODY_PARTS[bodyPart] ? bodyPart : 'ankle';
  const rec = player.injuryHistory[key];
  rec.count += 1;
  rec.lastDay = day;
  rec.lastSeverity = severity;
  rec.totalGamesMissed += gamesMissed;
  rec.events.push({ id, name, severity, day, season, gamesMissed });
  if (rec.events.length > 20) rec.events.shift();
  return rec;
}

// Weighted pick of body part for a given physical event (skewed slightly by past injury history)
export function pickRiskBodyPart(eventType, player = null) {
  const evt = VALID_INJURY_EVENTS[eventType] || VALID_INJURY_EVENTS.contact;
  const weights = evt.bodyPartWeights;
  let total = 0;
  const entries = [];
  for (const part of BODY_PART_KEYS) {
    let w = weights[part] ?? 0.05;
    if (player?.injuryHistory?.[part]?.count > 0) {
      w *= 1 + Math.min(0.45, player.injuryHistory[part].count * 0.12);
    }
    entries.push([part, w]);
    total += w;
  }
  let r = Math.random() * total;
  for (const [part, w] of entries) {
    r -= w;
    if (r <= 0) return part;
  }
  return 'ankle';
}

// Core Step 1 pure risk calculator (transparent breakdown for testing & debugging!)
export function calculateInjuryRisk({
  player,
  eventType = 'contact',
  bodyPart = null,
  isBackToBack = false,
  isThreeInFour = false,
  minutesPlayed = 0,
  gameFatigue = null, // optional live in-game stamina depletion (0-100 where 100 = exhausted)
  currentDay = 0,
  isFlagrantFoul = false,
  contactIntensity = 1.0,
  frequency = DEFAULT_INJURY_FREQUENCY,
} = {}) {
  const freqPreset = INJURY_FREQUENCY_PRESETS[frequency] || INJURY_FREQUENCY_PRESETS[DEFAULT_INJURY_FREQUENCY];

  // Hard gate 1: Setting is 'off'
  if (!freqPreset || freqPreset.mult <= 0) {
    return {
      probability: 0,
      blockedReason: 'frequency_off',
      eventType,
      bodyPart: bodyPart || null,
      multipliers: { frequency: 0 },
    };
  }

  // Hard gate 2: NEVER caused by stick input alone!
  if (!eventType || NON_INJURY_EVENTS.has(eventType) || !VALID_INJURY_EVENTS[eventType]) {
    return {
      probability: 0,
      blockedReason: 'non_physical_event',
      eventType,
      bodyPart: bodyPart || null,
      multipliers: { frequency: freqPreset.mult },
    };
  }

  ensurePlayerInjuryData(player);
  const evt = VALID_INJURY_EVENTS[eventType];
  const cfg = RISK_CONFIG;
  const resolvedPart = bodyPart && BODY_PARTS[bodyPart] ? bodyPart : 'ankle';

  // 1. Durability multiplier (lower durability = higher risk)
  const durabilityMult = clamp(
    1 + (cfg.durabilityBaseline - player.durability) * cfg.durabilitySlope,
    cfg.durabilityMinMult,
    cfg.durabilityMaxMult,
  );

  // 2. Fatigue multiplier (combine persistent fatigue + optional live in-game fatigue)
  const effFatigue = gameFatigue !== null
    ? clamp(Math.max(player.fatigue, player.fatigue * 0.5 + gameFatigue * 0.5), 0, 100)
    : player.fatigue;
  const fatigueOver = Math.max(0, effFatigue - cfg.fatigueSafeThreshold);
  const fatigueMult = clamp(1 + fatigueOver * cfg.fatigueSlopePerPoint, 1.0, cfg.fatigueMaxMult);

  // 3. Heavy minutes multiplier
  const heavyMinOver = Math.max(0, minutesPlayed - cfg.heavyMinutesThreshold);
  const minutesMult = clamp(1 + heavyMinOver * cfg.heavyMinutesSlope, 1.0, cfg.heavyMinutesMaxMult);

  // 4. Schedule density (back-to-backs / 3-in-4 nights)
  const backToBackMult = isBackToBack
    ? cfg.backToBackMult
    : (isThreeInFour ? cfg.threeInFourNightsMult : 1.0);

  // 5. Age multiplier
  const ageOver = Math.max(0, (player.age ?? 25) - cfg.ageYoungSafeEnd);
  const ageMult = clamp(1 + ageOver * cfg.ageSlopePerYear, 1.0, cfg.ageMaxMult);

  // 6. Past injury history on the SAME body part
  const hist = player.injuryHistory?.[resolvedPart];
  let historyMult = 1.0;
  if (hist && hist.count > 0) {
    historyMult += hist.count * cfg.historySamePartPerPrior;
    if (hist.lastDay !== null && currentDay - hist.lastDay >= 0 && currentDay - hist.lastDay <= cfg.historyRecentDaysWindow) {
      historyMult += cfg.historyRecentBonus;
    }
    if (hist.lastSeverity && ['moderate', 'major', 'career_altering'].includes(hist.lastSeverity)) {
      historyMult += cfg.historyMajorPriorBonus;
    }
  }
  historyMult = clamp(historyMult, 1.0, cfg.historyMaxMult);

  // 7. Flagrant foul multiplier
  const flagrantMult = (isFlagrantFoul || eventType === 'flagrant_foul') ? cfg.flagrantFoulMult : 1.0;

  // 8. Contact intensity
  const intensityMult = clamp(contactIntensity, cfg.contactIntensityMin, cfg.contactIntensityMax);

  // 9. Rushed-back recovery multiplier (major re-injury risk!)
  const ramp = player.recoveryRamp;
  const rushedBackMult = (ramp && ramp.gamesRemaining > 0 && ramp.bodyPart === resolvedPart)
    ? (ramp.rushed
      ? (RECOVERY_CONFIG.modes.rush.reinjuryRiskMult ?? cfg.rushedBackReinjuryMult)
      : (RECOVERY_CONFIG.modes[ramp.recoveryMode]?.reinjuryRiskMult ?? 1.0))
    : 1.0;

  const rawProb = evt.baseProb
    * freqPreset.mult
    * durabilityMult
    * fatigueMult
    * minutesMult
    * backToBackMult
    * ageMult
    * historyMult
    * flagrantMult
    * intensityMult
    * rushedBackMult;

  const probability = clamp(rawProb, 0, cfg.maxSingleEventProb);

  return {
    probability,
    blockedReason: null,
    eventType,
    bodyPart: resolvedPart,
    baseProb: evt.baseProb,
    effectiveFatigue: Math.round(effFatigue * 10) / 10,
    multipliers: {
      frequency: round3(freqPreset.mult),
      durability: round3(durabilityMult),
      fatigue: round3(fatigueMult),
      minutes: round3(minutesMult),
      backToBack: round3(backToBackMult),
      age: round3(ageMult),
      history: round3(historyMult),
      flagrant: round3(flagrantMult),
      intensity: round3(intensityMult),
      rushedBack: round3(rushedBackMult),
    },
  };
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

// Roll an injury risk check on a physical play (returns { triggered, risk, bodyPart, eventType })
export function checkInjuryRisk(params = {}) {
  const { player, eventType = 'contact' } = params;
  if (!player || NON_INJURY_EVENTS.has(eventType) || !VALID_INJURY_EVENTS[eventType]) {
    return {
      triggered: false,
      bodyPart: null,
      eventType,
      risk: calculateInjuryRisk({ ...params, eventType }),
    };
  }
  const chosenPart = params.bodyPart && BODY_PARTS[params.bodyPart]
    ? params.bodyPart
    : pickRiskBodyPart(eventType, player);
  const risk = calculateInjuryRisk({ ...params, bodyPart: chosenPart });
  if (risk.probability <= 0) {
    return { triggered: false, bodyPart: chosenPart, eventType, risk };
  }
  const roll = Math.random();
  return {
    triggered: roll < risk.probability,
    roll: round3(roll),
    bodyPart: chosenPart,
    eventType,
    risk,
  };
}

// =============================================================================
// STEP 2: SEVERITY, SPECIFIC INJURY PICK, GAMES MISSED & LIFECYCLE
// =============================================================================

function randIntInclusive(lo, hi) {
  const min = Math.min(lo, hi);
  const max = Math.max(lo, hi);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Roll severity tier weighted by SEVERITY_TIERS, shifted slightly by flagrant fouls, fatigue, age & prior injury
export function rollInjurySeverity({
  isFlagrantFoul = false,
  eventType = 'contact',
  fatigue = 0,
  age = 25,
  hasPriorModeratePlus = false,
  bodyPart = 'ankle',
} = {}) {
  const weights = {
    knock: SEVERITY_TIERS.knock.weight,
    minor: SEVERITY_TIERS.minor.weight,
    moderate: SEVERITY_TIERS.moderate.weight,
    major: SEVERITY_TIERS.major.weight,
    career_altering: SEVERITY_TIERS.career_altering.weight,
  };

  // Flagrant impacts raise minor/moderate/major odds and lower harmless knocks
  if (isFlagrantFoul || eventType === 'flagrant_foul') {
    weights.knock *= 0.45;
    weights.minor *= 1.35;
    weights.moderate *= 1.65;
    weights.major *= 1.50;
    weights.career_altering *= 1.25;
  }

  // High cumulative fatigue slightly raises moderate/major soft-tissue risk
  if (fatigue >= 65) {
    weights.knock *= 0.80;
    weights.moderate *= 1.25;
    weights.major *= 1.30;
  }

  // Older players heal slower & face slightly higher major/career-altering odds
  if (age >= 32) {
    const yrs = Math.min(10, age - 31);
    weights.major *= 1 + yrs * 0.06;
    weights.career_altering *= 1 + yrs * 0.08;
  }

  // Prior moderate/major injury on the same body part increases re-aggravation severity
  if (hasPriorModeratePlus) {
    weights.knock *= 0.72;
    weights.moderate *= 1.30;
    weights.major *= 1.40;
    weights.career_altering *= 1.20;
  }

  // Head injuries lean slightly more toward minor concussion protocol rather than ignoring knocks
  if (bodyPart === 'head') {
    weights.knock *= 0.65;
    weights.minor *= 1.20;
  }

  const keys = Object.keys(weights);
  const total = keys.reduce((s, k) => s + weights[k], 0);
  let r = Math.random() * total;
  for (const k of keys) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return 'minor';
}

// Weighted pick of a specific real NBA injury from INJURY_CATALOG matching bodyPart & severity
export function pickSpecificInjury(bodyPart, severity) {
  let pool = INJURY_CATALOG.filter(i => i.bodyPart === bodyPart && i.severity === severity);
  if (pool.length === 0) {
    pool = INJURY_CATALOG.filter(i => i.severity === severity);
  }
  if (pool.length === 0) {
    return INJURY_CATALOG[0];
  }
  const total = pool.reduce((s, i) => s + (i.weight || 1), 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= (item.weight || 1);
    if (r <= 0) return item;
  }
  return pool[0];
}

// Build a complete, structured injury object from a triggered risk event
export function generateInjuryEvent({
  player,
  bodyPart = 'ankle',
  eventType = 'contact',
  currentDay = 0,
  seasonYear = 2026,
  isFlagrantFoul = false,
  inGameOccurred = false,
} = {}) {
  ensurePlayerInjuryData(player);
  const part = BODY_PARTS[bodyPart] ? bodyPart : 'ankle';
  const hist = player?.injuryHistory?.[part];
  const hasPriorModeratePlus = Boolean(
    hist?.lastSeverity && ['moderate', 'major', 'career_altering'].includes(hist.lastSeverity),
  );

  const severity = rollInjurySeverity({
    isFlagrantFoul,
    eventType,
    fatigue: player?.fatigue ?? 0,
    age: player?.age ?? 25,
    hasPriorModeratePlus,
    bodyPart: part,
  });

  const tier = SEVERITY_TIERS[severity] || SEVERITY_TIERS.minor;
  const spec = pickSpecificInjury(part, severity);

  const gRange = Array.isArray(spec.gamesRange) ? spec.gamesRange : [tier.gamesMin, tier.gamesMax];
  const gamesMissedInitial = severity === 'knock' ? 0 : Math.max(1, randIntInclusive(gRange[0], gRange[1]));
  const daysOutInitial = severity === 'knock'
    ? randIntInclusive(tier.daysMin, tier.daysMax)
    : Math.max(gamesMissedInitial * 2, randIntInclusive(tier.daysMin, tier.daysMax));

  const mustSit = Boolean(tier.mustSit || BODY_PARTS[part]?.mustSitUntilCleared);
  const permanentAttrDrop = Array.isArray(tier.permanentAttrDrop)
    ? randIntInclusive(tier.permanentAttrDrop[0], tier.permanentAttrDrop[1])
    : 0;

  return {
    id: `inj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    catalogId: spec.id,
    type: spec.name, // backwards-compatible field used by existing UI badges/tables
    bodyPart: part,
    bodyPartLabel: BODY_PARTS[part]?.label || part,
    severity,
    severityLabel: tier.label,
    commonality: spec.commonality,
    gamesMissedInitial,
    gamesLeft: gamesMissedInitial,
    daysOutInitial,
    daysLeft: daysOutInitial,
    mustSit,
    isKnock: severity === 'knock',
    inGameOccurred,
    eventType,
    day: currentDay,
    season: seasonYear,
    recoveryMode: 'rest', // Step 3 will activate 'rest' | 'rehab' | 'rush'
    permanentAttrDrop,
  };
}

// Apply generated injury to a player & record into body-part injury history
export function applyInjuryToPlayer(player, injuryEvent) {
  if (!player || !injuryEvent) return null;
  ensurePlayerInjuryData(player);

  recordBodyPartHistory(player, injuryEvent.bodyPart, {
    id: injuryEvent.catalogId,
    name: injuryEvent.type,
    severity: injuryEvent.severity,
    day: injuryEvent.day,
    season: injuryEvent.season,
    gamesMissed: injuryEvent.gamesMissedInitial,
  });

  if (injuryEvent.isKnock && !injuryEvent.mustSit) {
    // Plays on with a small knock penalty
    player.activeKnock = injuryEvent;
  } else {
    player.injury = injuryEvent;
    player.activeKnock = null;
    player.recoveryRamp = null;
  }

  // Apply permanent peak-athleticism drop once for very rare career-altering injuries
  if (injuryEvent.severity === 'career_altering' && injuryEvent.permanentAttrDrop > 0 && !injuryEvent.permanentDropApplied && player.attrs) {
    const partDef = BODY_PARTS[injuryEvent.bodyPart];
    if (partDef?.affectedAttrs) {
      const drop = injuryEvent.permanentAttrDrop;
      for (const attrKey of Object.keys(partDef.affectedAttrs)) {
        if (typeof player.attrs[attrKey] === 'number') {
          player.attrs[attrKey] = Math.round(clamp(player.attrs[attrKey] - drop, 25, 99));
        }
      }
      // Slight permanent durability erosion after a catastrophic injury
      player.durability = Math.round(clamp((player.durability ?? 70) - Math.ceil(drop * 0.8), 25, 99));
    }
    injuryEvent.permanentDropApplied = true;
  }

  // Step 4: Personality effects — morale drops on long absences & competitive players push to return
  const tr = player.personality || {};
  if (!injuryEvent.isKnock && injuryEvent.gamesMissedInitial >= 3) {
    const resCushion = clamp(1 - ((tr.resilience ?? 60) - 60) * 0.008, 0.65, 1.25);
    const drop = Math.min(
      RECOVERY_CONFIG.moraleDropCap,
      Math.round(injuryEvent.gamesMissedInitial * RECOVERY_CONFIG.moraleDropPerGameMissed * resCushion * 10) / 10,
    );
    player.morale = Math.round(clamp((player.morale ?? 80) - drop, 20, 100));
    injuryEvent.moraleHit = drop;
  }
  if (
    !injuryEvent.isKnock &&
    injuryEvent.bodyPart !== 'head' &&
    (tr.competitiveness ?? 50) >= RECOVERY_CONFIG.competitivePushThreshold
  ) {
    injuryEvent.wantsToPush = true;
  }

  return injuryEvent;
}

// Compute temporary teammate minute boosts while injured players sit out (non-mutating!)
export function getInjuryMinuteBoostMap(teamPlayers = []) {
  const boosts = {};
  if (!Array.isArray(teamPlayers) || teamPlayers.length === 0) return boosts;
  const outPlayers = teamPlayers.filter(p => p.injury);
  const healthy = teamPlayers.filter(p => !p.injury && !p.suspension);
  if (outPlayers.length === 0 || healthy.length === 0) return boosts;

  const missingMin = outPlayers.reduce((s, p) => s + (p.rotation?.targetMin ?? 16), 0);
  if (missingMin <= 0) return boosts;

  const weights = healthy.map(hp => {
    let w = Math.max(4, hp.rotation?.targetMin ?? 10);
    for (const op of outPlayers) {
      if (hp.pos === op.pos || hp.secondaryPos === op.pos) w += 12;
    }
    return w;
  });
  const totalW = weights.reduce((s, w) => s + w, 0) || 1;
  healthy.forEach((hp, i) => {
    const rawAdd = (missingMin * weights[i]) / totalW;
    const capAdd = Math.max(0, 38 - (hp.rotation?.targetMin ?? 0));
    const add = Math.min(capAdd, Math.round(rawAdd));
    if (add > 0) boosts[hp.id] = add;
  });
  return boosts;
}

// Compute healing speed multiplier from recovery mode + Work Ethic + Professionalism
export function calcRecoverySpeedMultiplier(player, mode = 'rest') {
  const m = RECOVERY_CONFIG.modes[mode] || RECOVERY_CONFIG.modes.rest;
  const tr = player?.personality || {};
  const we = tr.workEthic ?? 65;
  const prof = tr.professionalism ?? 65;
  const weBonus = clamp((we - 50) / 49, -0.06, 1) * RECOVERY_CONFIG.workEthicHealBonusMax;
  const profBonus = clamp((prof - 50) / 49, -0.06, 1) * RECOVERY_CONFIG.professionalismHealBonusMax;
  return Math.max(0.75, m.speedMult * (1 + weBonus + profBonus));
}

// Choose recovery mode: 'rest' | 'rehab' | 'rush' (head injuries CANNOT be rushed!)
export function setInjuryRecoveryMode(player, mode) {
  if (!player?.injury) return { ok: false, reason: 'no_active_injury' };
  const target = RECOVERY_CONFIG.modes[mode];
  if (!target) return { ok: false, reason: 'invalid_mode' };

  const inj = player.injury;
  if (mode === 'rush' && (inj.bodyPart === 'head' || BODY_PARTS[inj.bodyPart]?.mustSitUntilCleared)) {
    return { ok: false, reason: 'head_must_sit_until_cleared' };
  }

  const prevMode = inj.recoveryMode || 'rest';
  if (prevMode === mode) return { ok: true, injury: inj, mode };

  const prevSpeed = RECOVERY_CONFIG.modes[prevMode]?.speedMult || 1.0;
  const nextSpeed = target.speedMult || 1.0;
  const remaining = Math.max(1, inj.gamesLeft ?? 1);
  // Rescale remaining games proportionally (always >= 1 game if still sitting)
  const rescaled = Math.max(1, Math.round((remaining * prevSpeed) / nextSpeed));
  inj.gamesLeft = rescaled;
  inj.recoveryMode = mode;
  if (mode === 'rush') inj.wasRushed = true;

  return { ok: true, injury: inj, mode, gamesLeft: rescaled };
}

// Tick down a player's injury, knock, or gradual return ramp by one game
export function tickPlayerInjury(player) {
  if (!player) return { cleared: false, injury: null };
  let cleared = false;

  if (player.activeKnock) {
    player.activeKnock.daysLeft = Math.max(0, (player.activeKnock.daysLeft ?? 1) - 1);
    if (player.activeKnock.daysLeft <= 0) {
      player.activeKnock = null;
    }
  }

  if (player.recoveryRamp && !player.injury) {
    player.recoveryRamp.gamesRemaining = Math.max(0, (player.recoveryRamp.gamesRemaining ?? 1) - 1);
    if (player.recoveryRamp.gamesRemaining <= 0) {
      player.recoveryRamp = null;
    }
  }

  if (player.injury) {
    const prev = player.injury;
    const modeId = prev.recoveryMode || 'rest';
    const healMult = calcRecoverySpeedMultiplier(player, modeId);
    // Accumulate fractional healing from rehab + Work Ethic + Professionalism
    prev.healProgress = (prev.healProgress || 0) + healMult;
    const dec = Math.floor(prev.healProgress);
    if (dec > 0) {
      prev.healProgress -= dec;
      prev.gamesLeft = Math.max(0, (prev.gamesLeft ?? 1) - dec);
    }
    if (typeof prev.daysLeft === 'number') {
      prev.daysLeft = Math.max(0, prev.daysLeft - Math.round(2 * healMult));
    }
    if (prev.gamesLeft <= 0) {
      // Transition to gradual return ramp (ratings return smoothly over several games!)
      const rampGames = RECOVERY_CONFIG.gradualReturnGames[prev.severity] || 4;
      const modeDef = RECOVERY_CONFIG.modes[modeId] || RECOVERY_CONFIG.modes.rest;
      if (prev.bodyPart !== 'head' && rampGames > 0) {
        player.recoveryRamp = {
          bodyPart: prev.bodyPart,
          bodyPartLabel: prev.bodyPartLabel || BODY_PARTS[prev.bodyPart]?.label || prev.bodyPart,
          injuryName: prev.type,
          severity: prev.severity,
          recoveryMode: modeId,
          rushed: Boolean(prev.wasRushed || modeId === 'rush'),
          returnReadinessPct: modeDef.returnReadinessPct ?? 0.90,
          totalGames: rampGames,
          gamesRemaining: rampGames,
        };
      }
      player.injury = null;
      cleared = true;
    }
    return { cleared, injury: prev, recoveryRamp: player.recoveryRamp || null };
  }

  return { cleared: false, injury: null, recoveryRamp: player.recoveryRamp || null };
}

// Compute active temporary attribute penalties from knock OR gradual post-injury return ramp
export function getPlayerInjuryAttrPenalties(player) {
  if (!player) return { active: false, penalties: {}, readinessPct: 100, label: null, isKnock: false, isReturning: false };

  // Head injuries sit until cleared — no lingering on-court head penalty
  if (player.activeKnock && player.activeKnock.bodyPart !== 'head') {
    const k = player.activeKnock;
    const partDef = BODY_PARTS[k.bodyPart];
    const mult = SEVERITY_TIERS.knock.penaltyMult ?? 0.35;
    const penalties = {};
    if (partDef?.affectedAttrs) {
      for (const [attr, delta] of Object.entries(partDef.affectedAttrs)) {
        penalties[attr] = Math.round(delta * mult);
      }
    }
    return {
      active: Object.keys(penalties).length > 0,
      penalties,
      bodyPart: k.bodyPart,
      readinessPct: Math.round((1 - 0.08 * mult) * 100),
      label: `Knock: ${k.type}`,
      isKnock: true,
      isReturning: false,
    };
  }

  if (player.recoveryRamp && player.recoveryRamp.gamesRemaining > 0 && player.recoveryRamp.bodyPart !== 'head') {
    const ramp = player.recoveryRamp;
    const partDef = BODY_PARTS[ramp.bodyPart];
    const sevMult = SEVERITY_TIERS[ramp.severity]?.penaltyMult ?? 0.75;
    const fracLeft = clamp(ramp.gamesRemaining / Math.max(1, ramp.totalGames), 0, 1);
    const rushExtra = ramp.rushed ? 1.45 : 1.0;
    const scale = fracLeft * sevMult * rushExtra;
    const penalties = {};
    if (partDef?.affectedAttrs) {
      for (const [attr, delta] of Object.entries(partDef.affectedAttrs)) {
        const d = Math.round(delta * scale);
        if (d < 0) penalties[attr] = d;
      }
    }
    const baseReady = ramp.returnReadinessPct ?? 0.90;
    const readinessPct = Math.round(clamp(baseReady + (1 - baseReady) * (1 - fracLeft), 0.65, 0.99) * 100);
    return {
      active: Object.keys(penalties).length > 0,
      penalties,
      bodyPart: ramp.bodyPart,
      readinessPct,
      label: `${ramp.rushed ? 'Rushed Back' : 'Returning'} (${ramp.gamesRemaining}g left)`,
      isKnock: false,
      isReturning: true,
      rushed: !!ramp.rushed,
    };
  }

  return { active: false, penalties: {}, readinessPct: 100, label: null, isKnock: false, isReturning: false };
}

// Return shallow-cloned attrs with active knock / gradual return penalties applied (non-mutating!)
export function getEffectivePlayerAttrs(player) {
  if (!player?.attrs) return {};
  const info = getPlayerInjuryAttrPenalties(player);
  if (!info.active) return player.attrs;
  const eff = { ...player.attrs };
  for (const [k, delta] of Object.entries(info.penalties)) {
    if (typeof eff[k] === 'number') {
      eff[k] = Math.round(clamp(eff[k] + delta, 25, 99));
    }
  }
  return eff;
}

// Full-game simulation helper: updates fatigue, rolls Step 1 risk, then Step 2 severity & duration
export function checkAndApplySimInjury(player, {
  minutesPlayed = 0,
  isBackToBack = false,
  restDays = 0,
  currentDay = 0,
  seasonYear = 2026,
  frequency = DEFAULT_INJURY_FREQUENCY,
  isFlagrantFoul = false,
} = {}) {
  if (!player || player.injury) return null;
  ensurePlayerInjuryData(player);

  // Update fatigue first so heavy minutes / B2Bs are felt immediately
  updatePlayerFatigue(player, { minutesPlayed, isBackToBack, restDays, currentDay });
  if (minutesPlayed <= 2) return null;

  const check = checkInjuryRisk({
    player,
    eventType: isFlagrantFoul ? 'flagrant_foul' : 'sim_game_load',
    minutesPlayed,
    isBackToBack,
    currentDay,
    isFlagrantFoul,
    frequency,
  });

  if (!check.triggered) return null;

  const injuryEvent = generateInjuryEvent({
    player,
    bodyPart: check.bodyPart,
    eventType: check.eventType,
    currentDay,
    seasonYear,
    isFlagrantFoul,
    inGameOccurred: false,
  });

  applyInjuryToPlayer(player, injuryEvent);
  return injuryEvent;
}

