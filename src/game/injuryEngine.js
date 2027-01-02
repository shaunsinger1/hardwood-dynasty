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
  REAL_NBA_INJURY_PROFILES,
  RECOVERY_CONFIG,
  RISK_CONFIG,
  SEVERITY_TIERS,
  VALID_INJURY_EVENTS,
  WEAR_TEAR_CONFIG,
} from './injuryConfig.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function emptyBodyPartRecord() {
  return {
    count: 0,
    lastDay: null,
    lastSeverity: null,
    totalGamesMissed: 0,
    events: [], // [{ id, name, day, season, year, severity, gamesMissed, source, isRecent }]
  };
}

export function createEmptyInjuryHistory() {
  const hist = {};
  for (const part of BODY_PART_KEYS) {
    hist[part] = emptyBodyPartRecord();
  }
  return hist;
}

export function createEmptyWearTear() {
  const shortTerm = {};
  const longTerm = {};
  const structuralFloor = {};
  for (const part of BODY_PART_KEYS) {
    shortTerm[part] = 0;
    longTerm[part] = 0;
    structuralFloor[part] = 0;
  }
  return { shortTerm, longTerm, structuralFloor };
}

export function getWearColorTier(score = 0) {
  const v = clamp(Math.round(score || 0), 0, 100);
  const tiers = WEAR_TEAR_CONFIG.riskColorTiers;
  for (const t of tiers) {
    if (v >= t.min && v <= t.max) return t;
  }
  return tiers[tiers.length - 1];
}

export function computeCombinedBodyPartWear(shortTerm = 0, longTerm = 0) {
  const cfg = WEAR_TEAR_CONFIG;
  const st = clamp(Number(shortTerm) || 0, cfg.shortTerm.min, cfg.shortTerm.max);
  const lt = clamp(Number(longTerm) || 0, cfg.longTerm.min, cfg.longTerm.max);
  const synergy = (st / 100) * (lt / 100) * cfg.combinedRisk.synergyBonusMax;
  const combined = clamp(
    st * cfg.combinedRisk.shortTermWeight + lt * cfg.combinedRisk.longTermWeight + synergy,
    0,
    100,
  );
  const wearRiskMult = clamp(
    cfg.combinedRisk.riskMultBase + combined * cfg.combinedRisk.riskMultPerCombinedPoint,
    1.0,
    cfg.combinedRisk.riskMultMax,
  );
  const buildAmpPct = Math.round((lt / 100) * cfg.longTerm.shortTermBuildAmpMax * 100);
  const recoveryDragPct = Math.round((lt / 100) * cfg.longTerm.shortTermRecoveryDragMax * 100);
  return {
    shortTerm: round1(st),
    longTerm: round1(lt),
    synergy: round1(synergy),
    combined: round1(combined),
    wearRiskMult: round3(wearRiskMult),
    buildAmpPct,
    recoveryDragPct,
  };
}

function calcAgeMileageFloor(age = 25, part = 'ankle', durability = 75) {
  const ltCfg = WEAR_TEAR_CONFIG.longTerm;
  const yrs = Math.max(0, (age ?? 25) - ltCfg.ageMileageStartAge);
  if (yrs <= 0) return 0;
  const perYr = ltCfg.ageMileagePerYearByPart[part] ?? 0.5;
  // Ironmen accumulate career age mileage noticeably slower; fragile players faster
  const durFactor = clamp(1 + (75 - (durability ?? 75)) * 0.012, 0.55, 1.35);
  return round1(clamp(yrs * perYr * durFactor, 0, 28));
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

// Seed real-life NBA career injury history + baseline age mileage once per player
function seedRealNbaInjuryProfile(player) {
  const profile = player?.name ? REAL_NBA_INJURY_PROFILES[player.name] : null;
  const ltCfg = WEAR_TEAR_CONFIG.longTerm;
  const stCfg = WEAR_TEAR_CONFIG.shortTerm;

  if (profile) {
    if (typeof profile.durability === 'number') {
      player.durability = Math.round(clamp(profile.durability, PLAYER_DATA_CONFIG.durabilityMin, PLAYER_DATA_CONFIG.durabilityMax));
    }
    const items = Array.isArray(profile.history) ? profile.history : [];
    for (const item of items) {
      const part = BODY_PARTS[item.part] ? item.part : 'ankle';
      const sev = SEVERITY_TIERS[item.severity] ? item.severity : 'moderate';
      const rec = player.injuryHistory[part];
      const alreadyHas = rec.events.some(e => e.source === 'real_nba' && e.name === item.name && e.year === item.year);
      if (alreadyHas) continue;

      rec.count += 1;
      rec.totalGamesMissed += item.gamesMissed || 0;
      if (!rec.lastSeverity || severityRank(sev) >= severityRank(rec.lastSeverity)) {
        rec.lastSeverity = sev;
      }
      rec.events.push({
        id: `nba_${item.year}_${part}`,
        name: item.name,
        severity: sev,
        day: null,
        season: item.year,
        year: item.year,
        gamesMissed: item.gamesMissed || 0,
        source: 'real_nba',
        isRecent: Boolean(item.isRecent),
      });

      // Older injuries partially healed over years, but surgical scar floor persists!
      const yearsAgo = Math.max(0, 2026 - (item.year || 2024));
      const timeDecay = clamp(1 - yearsAgo * 0.06, 0.55, 1.0);
      const ltAdd = (ltCfg.injuryAddBySeverity[sev] ?? 10) * timeDecay;
      const floorAdd = ltCfg.structuralFloorBySeverity[sev] ?? 0;

      player.wearTear.longTerm[part] = round1(clamp((player.wearTear.longTerm[part] || 0) + ltAdd, 0, 100));
      player.wearTear.structuralFloor[part] = round1(clamp((player.wearTear.structuralFloor[part] || 0) + floorAdd, 0, 75));

      // Recent real-life injuries (2024–2026) carry lingering short-term sensitivity into the new season
      if (item.isRecent) {
        const recentSt = Math.round((stCfg.injurySpikeBySeverity[sev] ?? 30) * 0.36);
        player.wearTear.shortTerm[part] = round1(clamp((player.wearTear.shortTerm[part] || 0) + recentSt, 0, 52));
      }
    }
  }

  // Subtle career age mileage for all veterans (even without a major surgery)
  for (const part of BODY_PART_KEYS) {
    const ageFloor = calcAgeMileageFloor(player.age ?? 25, part, player.durability);
    player.wearTear.longTerm[part] = round1(clamp(Math.max(player.wearTear.longTerm[part] || 0, (player.wearTear.longTerm[part] || 0) + ageFloor * 0.65), 0, 100));
    player.wearTear.structuralFloor[part] = round1(clamp(Math.max(player.wearTear.structuralFloor[part] || 0, ageFloor * 0.5), 0, 80));
  }

  player.injuryHistorySeeded = true;
}

function severityRank(sev) {
  switch (sev) {
    case 'career_altering': return 5;
    case 'major': return 4;
    case 'moderate': return 3;
    case 'minor': return 2;
    case 'knock': return 1;
    default: return 0;
  }
}

// Ensure every player has injury, wear-and-tear & real-NBA history fields cleanly initialized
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

  if (!player.wearTear || typeof player.wearTear !== 'object') {
    player.wearTear = createEmptyWearTear();
  } else {
    if (!player.wearTear.shortTerm || typeof player.wearTear.shortTerm !== 'object') player.wearTear.shortTerm = {};
    if (!player.wearTear.longTerm || typeof player.wearTear.longTerm !== 'object') player.wearTear.longTerm = {};
    if (!player.wearTear.structuralFloor || typeof player.wearTear.structuralFloor !== 'object') player.wearTear.structuralFloor = {};
    for (const part of BODY_PART_KEYS) {
      player.wearTear.shortTerm[part] = round1(clamp(Number(player.wearTear.shortTerm[part]) || 0, 0, 100));
      player.wearTear.longTerm[part] = round1(clamp(Number(player.wearTear.longTerm[part]) || 0, 0, 100));
      player.wearTear.structuralFloor[part] = round1(clamp(Number(player.wearTear.structuralFloor[part]) || 0, 0, 85));
    }
  }

  if (!player.injuryHistorySeeded) {
    seedRealNbaInjuryProfile(player);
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

// Connected Short-Term <-> Long-Term Wear & Tear update per game / rest interval
export function updateBodyWearTear(player, { minutesPlayed = 0, isBackToBack = false, restDays = 0, isSidelined = false } = {}) {
  ensurePlayerInjuryData(player);
  const stCfg = WEAR_TEAR_CONFIG.shortTerm;
  const ltCfg = WEAR_TEAR_CONFIG.longTerm;
  const wt = player.wearTear;

  const prof = player.personality?.professionalism ?? 65;
  const profRecMult = 1 + clamp((prof - 65) / 35, -0.15, 1) * stCfg.profRecoveryBonusMax;
  const durResistance = clamp(1 + (75 - (player.durability ?? 75)) * 0.0085, 0.72, 1.38);

  for (const part of BODY_PART_KEYS) {
    let st = wt.shortTerm[part] || 0;
    let lt = wt.longTerm[part] || 0;

    // 1. Rest-day Short-Term recovery — SLOWED by that joint's Long-Term wear!
    if (restDays > 0) {
      const ltDrag = 1 - (lt / 100) * ltCfg.shortTermRecoveryDragMax;
      const sideBoost = isSidelined ? stCfg.sidelinedRecoveryMult : 1.0;
      const heal = restDays * stCfg.restRecoveryPerDay * profRecMult * sideBoost * ltDrag;
      st = Math.max(stCfg.min, st - heal);
    }

    // 2. Game-minute Short-Term accumulation — AMPLIFIED by that joint's Long-Term wear!
    if (minutesPlayed > 0) {
      const baseRate = stCfg.perMinLoadByPart[part] ?? 0.1;
      const heavyExtra = 1 + Math.max(0, minutesPlayed - stCfg.heavyMinThreshold) * stCfg.heavyMinExtraSlope;
      const b2bMult = isBackToBack ? stCfg.backToBackLoadMult : 1.0;
      const ltAmp = 1 + (lt / 100) * ltCfg.shortTermBuildAmpMax;
      const gain = minutesPlayed * baseRate * heavyExtra * b2bMult * durResistance * ltAmp;
      st = clamp(st + gain, stCfg.min, stCfg.max);

      // 3. Overflow connection: playing on an acutely overloaded joint (ST >= 65) bleeds permanently into Long-Term!
      if (st >= stCfg.overflowThreshold) {
        const excess = st - stCfg.overflowThreshold;
        const bleed = Math.min(stCfg.overflowBleedCapPerGame, excess * stCfg.overflowBleedRate);
        lt = clamp(lt + bleed, ltCfg.min, ltCfg.max);
      }
    }

    wt.shortTerm[part] = round1(st);
    wt.longTerm[part] = round1(lt);
  }

  return wt;
}

// Update persistent player fatigue (0–100) & connected Short-Term/Long-Term wear after playing or resting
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

  // Update per-body-part Short-Term & Long-Term Wear & Tear in lockstep
  updateBodyWearTear(player, {
    minutesPlayed,
    isBackToBack,
    restDays,
    isSidelined: Boolean(player.injury),
  });

  return player.fatigue;
}

// Record a past injury into the player's body-part history
export function recordBodyPartHistory(player, bodyPart, { id = null, name = 'Injury', severity = 'minor', day = 0, season = null, gamesMissed = 0, source = 'franchise' } = {}) {
  ensurePlayerInjuryData(player);
  const key = BODY_PARTS[bodyPart] ? bodyPart : 'ankle';
  const rec = player.injuryHistory[key];
  rec.count += 1;
  rec.lastDay = day;
  rec.lastSeverity = severity;
  rec.totalGamesMissed += gamesMissed;
  rec.events.push({ id, name, severity, day, season, year: season, gamesMissed, source });
  if (rec.events.length > 25) rec.events.shift();
  return rec;
}

// Weighted pick of body part for a given physical event (skewed by BOTH Short-Term & Long-Term Wear!)
export function pickRiskBodyPart(eventType, player = null) {
  const evt = VALID_INJURY_EVENTS[eventType] || VALID_INJURY_EVENTS.contact;
  const weights = evt.bodyPartWeights;
  if (player) ensurePlayerInjuryData(player);
  let total = 0;
  const entries = [];
  for (const part of BODY_PART_KEYS) {
    let w = weights[part] ?? 0.05;
    if (player?.wearTear) {
      const { combined } = computeCombinedBodyPartWear(player.wearTear.shortTerm[part], player.wearTear.longTerm[part]);
      w *= 1 + (combined / 100) * 0.85;
    } else if (player?.injuryHistory?.[part]?.count > 0) {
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

// Core pure risk calculator combining Durability, Fatigue, Minutes, B2B, Age, Connected Wear & Tear, Flagrant & Rush Back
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

  // 6. Connected Short-Term + Long-Term Wear & Tear + Recent History multiplier on THIS body part
  const stVal = player.wearTear?.shortTerm?.[resolvedPart] ?? 0;
  const ltVal = player.wearTear?.longTerm?.[resolvedPart] ?? 0;
  const wearCombo = computeCombinedBodyPartWear(stVal, ltVal);
  const hist = player.injuryHistory?.[resolvedPart];
  let recentReaggBonus = 0;
  if (hist && hist.lastDay !== null && currentDay - hist.lastDay >= 0 && currentDay - hist.lastDay <= cfg.historyRecentDaysWindow) {
    recentReaggBonus = 0.14;
  }
  const historyMult = clamp(wearCombo.wearRiskMult + recentReaggBonus, 1.0, WEAR_TEAR_CONFIG.combinedRisk.riskMultMax);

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
    wearTear: wearCombo,
    multipliers: {
      frequency: round3(freqPreset.mult),
      durability: round3(durabilityMult),
      fatigue: round3(fatigueMult),
      minutes: round3(minutesMult),
      backToBack: round3(backToBackMult),
      age: round3(ageMult),
      history: round3(historyMult),
      wearAndTear: round3(wearCombo.wearRiskMult),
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

  const limbSide = (part === 'ankle' || part === 'knee' || part === 'hand_wrist' || part === 'shoulder')
    ? (Math.random() < 0.5 ? 'left' : 'right')
    : null;
  const sidePrefix = limbSide ? (limbSide === 'left' ? 'Left ' : 'Right ') : '';
  const labeledType = limbSide && !/\b(left|right)\b/i.test(spec.name) ? `${sidePrefix}${spec.name}` : spec.name;

  return {
    id: `inj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    catalogId: spec.id,
    type: labeledType, // backwards-compatible field used by existing UI badges/tables
    side: limbSide,
    bodyPart: part,
    bodyPartLabel: `${sidePrefix}${BODY_PARTS[part]?.label || part}`,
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

// Apply generated injury to a player & record into body-part injury history + dual wear & tear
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
    source: 'franchise',
  });

  // Update BOTH Short-Term acute strain and Long-Term structural wear on this body part
  const part = BODY_PARTS[injuryEvent.bodyPart] ? injuryEvent.bodyPart : 'ankle';
  const sev = injuryEvent.severity || 'minor';
  const stSpike = WEAR_TEAR_CONFIG.shortTerm.injurySpikeBySeverity[sev] ?? 24;
  const ltAdd = WEAR_TEAR_CONFIG.longTerm.injuryAddBySeverity[sev] ?? 5;
  const floorAdd = WEAR_TEAR_CONFIG.longTerm.structuralFloorBySeverity[sev] ?? 0;

  player.wearTear.shortTerm[part] = round1(clamp((player.wearTear.shortTerm[part] || 0) + stSpike, 0, 100));
  player.wearTear.longTerm[part] = round1(clamp((player.wearTear.longTerm[part] || 0) + ltAdd, 0, 100));
  player.wearTear.structuralFloor[part] = round1(clamp((player.wearTear.structuralFloor[part] || 0) + floorAdd, 0, 82));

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
  if (mode === 'rush') {
    inj.wasRushed = true;
    // Rushing back spikes Short-Term strain AND bleeds permanent scar wear into Long-Term!
    if (!inj.rushWearApplied) {
      ensurePlayerInjuryData(player);
      const part = BODY_PARTS[inj.bodyPart] ? inj.bodyPart : 'ankle';
      player.wearTear.shortTerm[part] = round1(clamp((player.wearTear.shortTerm[part] || 0) + WEAR_TEAR_CONFIG.shortTerm.rushBackSpike, 0, 100));
      player.wearTear.longTerm[part] = round1(clamp((player.wearTear.longTerm[part] || 0) + WEAR_TEAR_CONFIG.longTerm.rushBackPermanentBleed, 0, 100));
      player.wearTear.structuralFloor[part] = round1(clamp((player.wearTear.structuralFloor[part] || 0) + WEAR_TEAR_CONFIG.longTerm.rushBackFloorAdd, 0, 82));
      inj.rushWearApplied = true;
    }
  }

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

// Offseason wear recovery: Short-Term resets to 0; Long-Term heals slightly down to structuralFloor + age mileage
export function applyOffseasonWearRecovery(player) {
  if (!player) return null;
  ensurePlayerInjuryData(player);
  const ltCfg = WEAR_TEAR_CONFIG.longTerm;
  const wt = player.wearTear;
  const prof = player.personality?.professionalism ?? 65;
  const profBonus = clamp((prof - 50) / 49, 0, 1) * ltCfg.offseasonRecoveryProfBonusMax;
  const recovery = ltCfg.offseasonRecoveryBase + profBonus;

  player.activeKnock = null;
  player.recoveryRamp = null;

  for (const part of BODY_PART_KEYS) {
    // Full offseason clears acute Short-Term wear
    wt.shortTerm[part] = 0;

    // Long-Term wear improves slightly with summer rehab, but NEVER below surgical scar floor or age mileage
    const ageFloor = calcAgeMileageFloor(player.age ?? 25, part, player.durability);
    const minFloor = Math.max(wt.structuralFloor[part] || 0, ageFloor * 0.55);
    const nextLt = Math.max(minFloor, (wt.longTerm[part] || 0) - recovery);
    // Add modest new-year age mileage if past ageMileageStartAge
    const yrMileage = (player.age ?? 25) > ltCfg.ageMileageStartAge
      ? (ltCfg.ageMileagePerYearByPart[part] ?? 0.4) * clamp(1 + (75 - (player.durability ?? 75)) * 0.01, 0.55, 1.3)
      : 0;
    wt.longTerm[part] = round1(clamp(nextLt + yrMileage, 0, 100));
    wt.structuralFloor[part] = round1(clamp(Math.max(wt.structuralFloor[part] || 0, ageFloor * 0.5), 0, 82));
  }

  return wt;
}

// Detailed per-body-part medical & risk breakdown (separates Short-Term vs Long-Term while showing how they connect!)
export function getBodyPartRiskBreakdown(player, part, currentDay = 0) {
  ensurePlayerInjuryData(player);
  const key = BODY_PARTS[part] ? part : 'ankle';
  const def = BODY_PARTS[key];
  const st = player.wearTear?.shortTerm?.[key] ?? 0;
  const lt = player.wearTear?.longTerm?.[key] ?? 0;
  const floor = player.wearTear?.structuralFloor?.[key] ?? 0;
  const combo = computeCombinedBodyPartWear(st, lt);

  const hist = player.injuryHistory?.[key] || emptyBodyPartRecord();
  const events = Array.isArray(hist.events) ? hist.events : [];
  const winDays = WEAR_TEAR_CONFIG.shortTerm.recentEventWindowDays;

  // Separate Short-Term (acute / recent) history from Long-Term (career structural / chronic) history
  const shortTermHistory = [];
  const longTermHistory = [];

  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    const isRecentFranchise = ev.source !== 'real_nba'
      && typeof ev.day === 'number'
      && (currentDay === 0 || (currentDay - ev.day >= 0 && currentDay - ev.day <= winDays));
    const isShortBucket = Boolean(ev.isRecent || isRecentFranchise || ev.severity === 'knock' || ev.severity === 'minor');
    const isLongBucket = Boolean(
      ev.source === 'real_nba'
      || ['moderate', 'major', 'career_altering'].includes(ev.severity)
      || hist.count >= 2,
    );
    if (isShortBucket) shortTermHistory.push(ev);
    if (isLongBucket) longTermHistory.push(ev);
  }

  const hasActiveInjury = Boolean(player.injury && player.injury.bodyPart === key);
  const hasActiveKnock = Boolean(player.activeKnock && player.activeKnock.bodyPart === key);
  const hasRecoveryRamp = Boolean(player.recoveryRamp && player.recoveryRamp.bodyPart === key);
  const isOverflowing = st >= WEAR_TEAR_CONFIG.shortTerm.overflowThreshold;

  // Boost combined score visually if an active injury or rushed return ramp is live on this zone
  const liveBoost = hasActiveInjury ? 28 : (hasRecoveryRamp && player.recoveryRamp?.rushed ? 18 : hasActiveKnock ? 10 : 0);
  const displayCombined = round1(clamp(combo.combined + liveBoost, 0, 100));

  return {
    part: key,
    label: def.label,
    shortLabel: key === 'hand_wrist' ? 'Hand/Wrist' : def.label.split(' / ')[0],
    affectedAttrs: Object.keys(def.affectedAttrs || {}),
    shortTerm: combo.shortTerm,
    shortTermTier: getWearColorTier(combo.shortTerm),
    longTerm: combo.longTerm,
    longTermTier: getWearColorTier(combo.longTerm),
    structuralFloor: round1(floor),
    synergy: combo.synergy,
    combined: displayCombined,
    combinedTier: getWearColorTier(displayCombined),
    wearRiskMult: combo.wearRiskMult,
    buildAmpPct: combo.buildAmpPct,
    recoveryDragPct: combo.recoveryDragPct,
    isOverflowing,
    hasActiveInjury,
    hasActiveKnock,
    hasRecoveryRamp,
    totalCount: hist.count || 0,
    totalGamesMissed: hist.totalGamesMissed || 0,
    shortTermHistory,
    longTermHistory,
  };
}

// Complete body health report across all 6 anatomical zones for Player Card Body Diagram & Overview
export function getPlayerBodyHealthReport(player, currentDay = 0) {
  ensurePlayerInjuryData(player);
  const parts = {};
  let maxCombined = -1;
  let highestRiskPart = 'ankle';
  let sumSt = 0;
  let sumLt = 0;
  let sumComb = 0;
  let peakSt = 0;
  let peakLt = 0;
  let peakComb = 0;

  for (const part of BODY_PART_KEYS) {
    const info = getBodyPartRiskBreakdown(player, part, currentDay);
    parts[part] = info;
    sumSt += info.shortTerm;
    sumLt += info.longTerm;
    sumComb += info.combined;
    if (info.shortTerm > peakSt) peakSt = info.shortTerm;
    if (info.longTerm > peakLt) peakLt = info.longTerm;
    if (info.combined > peakComb) peakComb = info.combined;
    if (info.combined > maxCombined) {
      maxCombined = info.combined;
      highestRiskPart = part;
    }
  }

  const n = BODY_PART_KEYS.length;
  // Blend peak zone (65%) + whole-body average (35%) so a single Achilles/ACL hotspot clearly stands out!
  const overallShortTerm = round1(clamp(peakSt * 0.65 + (sumSt / n) * 0.35, 0, 100));
  const overallLongTerm = round1(clamp(peakLt * 0.65 + (sumLt / n) * 0.35, 0, 100));
  const overallCombined = round1(clamp(peakComb * 0.68 + (sumComb / n) * 0.32, 0, 100));

  return {
    durability: player.durability ?? 75,
    fatigue: round1(player.fatigue ?? 0),
    overallShortTerm,
    overallShortTermTier: getWearColorTier(overallShortTerm),
    overallLongTerm,
    overallLongTermTier: getWearColorTier(overallLongTerm),
    overallCombined,
    overallTier: getWearColorTier(overallCombined),
    highestRiskPart,
    highestRiskInfo: parts[highestRiskPart],
    parts,
  };
}

// Full-game simulation helper: updates fatigue & wear, rolls risk, then severity & duration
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

  // Update fatigue & per-body-part wear first so heavy minutes / B2Bs are felt immediately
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

