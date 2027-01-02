// Real-time 5v5 HTML5 Canvas Basketball Engine
// Fully playable with keyboard controls, shot timing meter, pick-and-roll screens, plays,
// physics ball arcs, smart 5v5 AI, and live sync back to the franchise sim session.

import { COURT_DIMS } from './constants.js';
import { clamp, rand } from './playerGen.js';
import {
  finalizeSession, getSessionHeat, bumpSessionHeat, setSessionStance, callSessionTimeout,
} from './simEngine.js';
import {
  evaluateContactCall, recordCrewInfraction,
  canTeamChallenge, buildChallengePrompt, resolveChallengeRules, shouldAIChallenge,
} from './refereeEngine.js';
import {
  getStanceDef, getChippinessShootMod, rollHeatEscalation, maybeVeteranCalmDown, getHeatTier,
} from './heatRivalryEngine.js';
import { ensurePlayerPersonality } from './personalityEngine.js';
import { DEFAULT_INJURY_FREQUENCY } from './injuryConfig.js';
import {
  checkInjuryRisk, generateInjuryEvent, applyInjuryToPlayer, getPlayerInjuryAttrPenalties,
} from './injuryEngine.js';
import { sfx } from './soundEngine.js';
import { loadGamepadConfig } from './gamepadConfig.js';
import { getPlayerAppearance } from './playerAppearance.js';
import { paintTeamCourtCanvas } from './teamCourtThemes.js';
import { loadBallPhysicsConfig } from './ballPhysicsConfig.js';
import {
  ensureBallPhysicsState,
  computeNaturalBallSpin,
  applyBallContact,
  stepLooseBallPhysics,
  computePlayerReactionDelay,
  predictLooseBallSpot,
} from './ballPhysics.js';
import {
  ensurePlayerLimbs,
  getEffectiveLimbs,
  evaluateDribbleProtection,
  evaluateRimFinishBiomech,
  evaluatePassLimbAngle,
  evaluateDriveAndFootwork,
  evaluateDefensiveContestBiomech,
} from './limbBiomechanics.js';
import {
  DRIBBLE_BATTLE_CONFIG,
  DRIBBLE_MOVES,
  ProStickTracker,
  resolveProStickMove,
  ensureEntityDribbleState,
  resetDribbleOnCatch,
  pickUpDribble,
  resolveDribbleBattle,
  loadDribbleControlScheme,
  saveDribbleControlScheme,
} from './dribbleEngine.js';
import {
  DEFENSIVE_SCHEMES,
  DEFENSIVE_SCHEME_IDS,
  TACTICAL_PLAYS,
  createTeamTacticsState,
  resetPossessionTactics,
  computeOffensiveAI,
  computeDefensiveAI,
  getLiveGameContext,
  computePumpFakeBiteChance,
} from './basketballAI.js';

export { DEFENSIVE_SCHEMES, DEFENSIVE_SCHEME_IDS };

const L = COURT_DIMS.LENGTH; // 94 ft
const W = COURT_DIMS.WIDTH;  // 50 ft

// Play spacing spots relative to attacking RIGHT basket (x in 0..94, y in 0..50)
const PLAYS = TACTICAL_PLAYS;

export const PLAY_NAMES = Object.keys(PLAYS);

export const CAMERA_ANGLES = [
  { id: 'broadcast', label: 'Broadcast' },
  { id: '2k', label: '2K Cam' },
  { id: 'courtside', label: 'Courtside' },
  { id: 'full', label: 'Full Court' },
];

const CAMERA_STORAGE_KEY = 'hd_camera_cfg_v1';
const RENDER_MODE_STORAGE_KEY = 'hd_render_mode_v1';

export function loadRenderMode() {
  try {
    const raw = localStorage.getItem(RENDER_MODE_STORAGE_KEY);
    return raw === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

export function saveRenderMode(mode) {
  try {
    localStorage.setItem(RENDER_MODE_STORAGE_KEY, mode === '2d' ? '2d' : '3d');
  } catch {
    // ignore storage errors
  }
}

export function loadCameraConfig() {
  try {
    const raw = localStorage.getItem(CAMERA_STORAGE_KEY);
    if (!raw) return { angle: 'broadcast', zoom: 1.0 };
    const parsed = JSON.parse(raw);
    const angle = CAMERA_ANGLES.some(a => a.id === parsed?.angle) ? parsed.angle : 'broadcast';
    const zoom = clamp(Number(parsed?.zoom) || 1.0, 0.75, 1.4);
    return { angle, zoom };
  } catch {
    return { angle: 'broadcast', zoom: 1.0 };
  }
}

export function saveCameraConfig(cfg) {
  try {
    localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify({
      angle: CAMERA_ANGLES.some(a => a.id === cfg?.angle) ? cfg.angle : 'broadcast',
      zoom: clamp(Number(cfg?.zoom) || 1.0, 0.75, 1.4),
    }));
  } catch {
    // ignore storage errors
  }
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function isThreePointSpot(x, y, attackRight) {
  const hx = attackRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hy = COURT_DIMS.HOOP_Y;
  const d = dist(x, y, hx, hy);
  // Corner 3 check
  const inCornerZone = attackRight ? x > 80 : x < 14;
  if (inCornerZone && (y < COURT_DIMS.CORNER_THREE_Y || y > W - COURT_DIMS.CORNER_THREE_Y)) {
    return true;
  }
  return d >= COURT_DIMS.THREE_RADIUS;
}

function classifyZone(x, y, attackRight) {
  const hx = attackRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
  const hy = COURT_DIMS.HOOP_Y;
  const d = dist(x, y, hx, hy);
  if (isThreePointSpot(x, y, attackRight)) {
    const inCorner = attackRight ? x > 80 : x < 14;
    return inCorner ? 'c3' : 'ab3';
  }
  if (d <= 4.5) return 'ra';
  const inPaintX = attackRight ? x >= L - 19 : x <= 19;
  if (inPaintX && y >= 17 && y <= 33) return 'paint';
  return 'mid';
}

function toHalfCourtCoords(x, y, attackRight) {
  // Canonical half court (0..50 sideline, 0..47 baseline) for Shot Chart
  if (attackRight) {
    return { x: clamp(y, 1, 49), y: clamp(L - x, 1.5, 45) };
  }
  return { x: clamp(W - y, 1, 49), y: clamp(x, 1.5, 45) };
}

// Compute NBA Free Throw difficulty profile from FT rating, Game Intensity, Composure, Fatigue & Injury
export function computeFreeThrowProfile({
  player,
  session,
  side = 'home',
  liveQuarterClock = 360,
  quarterSec = 720,
} = {}) {
  const baseFt = clamp(player?.attrs?.ft ?? 75, 25, 99);
  const injPen = getPlayerInjuryAttrPenalties(player);
  const ftInjDelta = injPen.active ? (injPen.penalties.ft || 0) : 0;
  const effectiveFt = clamp(baseFt + ftInjDelta, 25, 99);

  // Game Intensity (0..100): Heat + Crunch Time + Playoff + Road Crowd Noise
  const heat = getSessionHeat(session);
  const q = session?.quarter || 1;
  const clockFrac = clamp(liveQuarterClock / Math.max(1, quarterSec), 0, 1);
  const scoreDiff = Math.abs((session?.homeScore || 0) - (session?.awayScore || 0));
  const isPlayoff = session?.gameType === 'playoff' || session?.gameType === 'playin';
  const isCrunch = q >= 4 && clockFrac <= 0.30 && scoreDiff <= 8;
  const isClutchFinalMin = q >= 4 && clockFrac <= 0.10 && scoreDiff <= 5;
  const isAwayRoad = side === 'away';

  let intensity = heat * 0.45 + 14;
  if (isPlayoff) intensity += 16;
  if (scoreDiff <= 6 && q >= 3) intensity += 10;
  if (isCrunch) intensity += 22;
  if (isClutchFinalMin) intensity += 14;
  if (isAwayRoad) intensity += isCrunch ? 16 : 9; // hostile road crowd chanting & waving
  intensity = Math.round(clamp(intensity, 8, 100));

  // Player Composure (25..99): Competitiveness + Resilience + Low Media Sensitivity + Clutch Gene
  const tr = ensurePlayerPersonality(player || {});
  const hasClutch = Array.isArray(player?.badges) && player.badges.includes('Clutch Gene');
  const composure = Math.round(clamp(
    (tr.competitiveness ?? 65) * 0.36
    + (tr.resilience ?? 65) * 0.34
    + (100 - (tr.mediaSensitivity ?? 50)) * 0.30
    + (hasClutch ? (isCrunch ? 14 : 6) : 0),
    25, 99,
  ));

  // Net pressure felt at the line (high composure neutralizes most intensity!)
  const pressureNet = clamp((intensity - composure * 0.82) / 100, 0, 0.78);

  // Fatigue penalty from heavy legs
  const stamina = session?.box?.[side]?.[player?.id]?.stamina ?? 90;
  const fatiguePen = stamina < 68 ? clamp((68 - stamina) * 0.0012, 0, 0.035) : 0;

  // Meter geometry & speed (mirrors jump-shot meter, tuned specifically for FTs!)
  const greenWidth = clamp(
    0.075 + (effectiveFt - 50) * 0.0036 - pressureNet * 0.088 - fatiguePen,
    0.052,
    0.275,
  );
  const greenCenter = 0.74;
  const meterSpeed = clamp(
    0.86 + (90 - effectiveFt) * 0.0045 + pressureNet * 0.40 + fatiguePen * 2.5,
    0.76,
    1.52,
  );
  const wobbleAmp = pressureNet > 0.14 ? clamp(pressureNet * 0.026, 0, 0.018) : 0;
  const baseMakeProb = clamp(
    0.40 + (effectiveFt - 35) * 0.0086 - pressureNet * 0.095 - fatiguePen * 0.45,
    0.30,
    0.96,
  );

  return {
    baseFt,
    effectiveFt,
    intensity,
    composure,
    isCrunch,
    isAwayRoad,
    pressureNet: Math.round(pressureNet * 100) / 100,
    greenWidth,
    greenStart: greenCenter - greenWidth / 2,
    greenEnd: greenCenter + greenWidth / 2,
    meterSpeed,
    wobbleAmp,
    baseMakeProb,
  };
}

export class CourtEngine {
  constructor(canvas, session, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.session = session;
    this.userSide = options.userSide || 'home'; // 'home' | 'away' | 'spectate'
    this.quarterSec = (options.quarterMinutes || 12) * 60;
    this.difficulty = options.difficulty || 'Pro';
    this.onHUD = options.onHUD || (() => {});
    this.onGameEnd = options.onGameEnd || (() => {});
    this.onQuarterEnd = options.onQuarterEnd || (() => {});

    this.paused = false;
    this.pendingChallenge = null;
    this.reactionPrompt = null; // Non-blocking dead-ball Argue / Jaw / Walk Away prompt (UNCAPPED)
    this.reactionSeq = 0;
    this.refSignal = null; // { type: 'warning' | 'tech', targetX, targetY, timer, duration }
    this.teamPoiseMod = { home: { val: 0, timer: 0 }, away: { val: 0, timer: 0 } };
    this.crowdTensionCooldown = 0;
    this.session.refWarnings = this.session.refWarnings || {};
    this.session.refComplaints = this.session.refComplaints || {
      byPlayer: {},
      byTeam: { home: 0, away: 0 },
      sparkUsed: { home: false, away: false },
    };
    this.session.refWorkBonus = this.session.refWorkBonus || { home: 0, away: 0 };
    this.rafId = null;
    this.lastTime = 0;
    this.hudTimer = 0;

    // Input state
    this.keys = new Set();
    this.shootHeld = false;
    this.touchMove = { x: 0, y: 0 };
    this.touchSprint = false;
    this.touchStance = false;

    // Live clock scaled cleanly so shorter quarters still record ~48m box stats.
    // Restore exact clock & shot clock from session when returning from Simcast!
    this.minScale = 12 / (options.quarterMinutes || 12);
    const savedNormClock = (typeof session.clock === 'number' && !Number.isNaN(session.clock))
      ? clamp(session.clock, 0, 720)
      : 720;
    const restoredClock = (savedNormClock / 720) * this.quarterSec;
    const otCapSec = session.quarter > 4 ? Math.min(this.quarterSec, 300) : this.quarterSec;
    this.liveQuarterClock = restoredClock > 0.05 ? Math.min(this.quarterSec, restoredClock) : otCapSec;
    this.shotClock = (typeof session.shotClock === 'number' && session.shotClock >= 1 && session.shotClock <= 24)
      ? Math.round(session.shotClock)
      : 24;

    // Match state
    this.playIndex = 0;
    this.activePlay = PLAY_NAMES[0];
    this.tactics = createTeamTacticsState();
    this.watchSpeed = 1.0; // 1.0x | 1.5x | 2.0x in CPU vs CPU watch mode
    this.tacticalTicker = null; // { text, color, timer }
    this.phase = 'play'; // 'play' | 'inbound' | 'deadball' | 'ended'
    this.deadTimer = 0;
    this.inboundTeam = session.possession;
    this.pendingInboundSpot = null;
    this.pendingInboundOpts = null;
    this.lastPasserId = null;
    this.assistTimer = 0;
    this.screenActive = null; // { screenerId, x, y, timer }
    this.possession = session.possession;

    // Visual effects & Adjustable Camera (Broadcast | 2K Cam | Courtside | Full Court)
    this.cameraConfig = loadCameraConfig();
    this.renderMode = loadRenderMode();
    this.renderer3D = null;
    this.camX = L / 2;
    this.camY = W / 2;
    this.camRot = this.getTargetCamRot();
    this.floatTexts = [];
    this.particles = [];
    this.netWave = { left: 0, right: 0 };
    this.banner = { text: '', sub: '', timer: 0, color: '#e5a343' };

    // Entities & tunable 3D ball physics + Pro-Stick dribble engine
    this.physicsCfg = loadBallPhysicsConfig();
    this.dribbleControlScheme = loadDribbleControlScheme();
    this.padProStick = new ProStickTracker();
    this.touchProStick = new ProStickTracker();
    this._prevBallHolderId = null;
    this.entities = [];
    this.controlledId = null;
    this.ball = {
      x: L / 2, y: W / 2, z: 0.4,
      vx: 0, vy: 0, vz: 0,
      wx: 0, wy: 0, wz: 0,
      bounces: 0,
      looseEventId: 0,
      touchHistory: [],
      lastBodyTouchAt: 0,
      holderId: null,
      state: 'held', // 'held' | 'pass' | 'shot' | 'loose'
      passTargetId: null,
      passFromId: null,
      shotInfo: null, // { shooterId, side, startX, startY, targetX, targetY, t, dur, made, zone, isThree, quality, isFreeThrow }
      trail: [],
      dribblePhase: 0,
      dribbleSquash: 0,
      spinAngle: 0,
      lastDribbleSound: 0,
    };

    // Free Throw sequence state (active when phase === 'freethrow')
    this.freeThrow = null;

    // Shot meter state
    this.shotMeter = {
      active: false,
      playerId: null,
      value: 0,       // 0..1 rises then falls
      dir: 1,
      greenStart: 0.62,
      greenEnd: 0.78,
      contest: 0,
      isThree: false,
      isFreeThrow: false,
      zone: 'mid',
      releaseFlash: 0,
      releaseLabel: '',
      releaseColor: '#35c47a',
    };

    // AI timers
    this.aiDecisionTimer = 0;
    this.cpuMoveTimer = 0;
    this.stealCooldown = 0;

    // Cached offscreen hardwood court texture for silky 60fps
    this.courtCache = null;
    this.cachedW = 0;
    this.cachedH = 0;

    this.initEntities();
    this.setupPossession(this.possession, true);
    this.bindEvents();
  }

  attackRight(side) {
    // Home attacks right in Q1/Q2, left in Q3/Q4+OT
    const firstHalf = this.session.quarter <= 2;
    if (side === 'home') return firstHalf;
    return !firstHalf;
  }

  initEntities() {
    this.entities = [];
    const build = (side, ids) => {
      const team = side === 'home' ? this.session.homeTeam : this.session.awayTeam;
      ids.forEach((pid, slot) => {
        const p = this.session.pMap[pid];
        if (!p) return;
        const heightNorm = clamp((p.heightIn - 72) / 14, 0, 1);
        const skillNorm = clamp((p.attrs.handle - 35) / 62, 0, 1);
        const dribbleMoveDur = 0.21 + heightNorm * 0.085 + (1 - skillNorm) * 0.085; // ~0.22s small guard -> ~0.37s tall big
        const dribbleHeightFactor = 0.68 + heightNorm * 0.42 + (1 - skillNorm) * 0.38;
        const appearance = getPlayerAppearance(p);
        const heightScale = clamp(0.90 + ((p.heightIn - 72) / 16) * 0.24, 0.88, 1.18);
        const widthScale = clamp(1.0 + appearance.buildRatio * 0.16, 0.86, 1.18);
        this.entities.push({
          id: pid,
          player: p,
          side,
          slot,
          teamColor: team.primary,
          accentColor: team.secondary,
          textColor: team.text || '#FFFFFF',
          appearance,
          skinTone: appearance.skinTone,
          heightScale,
          widthScale,
          x: L / 2 + (side === 'home' ? -10 : 10),
          y: 12 + slot * 6.5,
          vx: 0, vy: 0, z: 0, vz: 0,
          facing: side === 'home' ? 0 : Math.PI,
          radius: 1.45 + ((p.heightIn - 74) / 14) * 0.28,
          turbo: 100,
          stunTimer: 0,
          actionTimer: 0,
          dribbleMoveDur,
          dribbleHeightFactor,
          dribbleHand: ensurePlayerLimbs(p).dominantHand,
          dribbleState: 'triple_threat',
          dribbleRecovery: 0,
          recentMoves: [],
          lastMoveCategory: null,
          lastMoveEndedAt: 0,
          gatherSteps: 0,
          gatherStepDist: 0,
          pivotX: L / 2 + (side === 'home' ? -10 : 10),
          pivotY: 12 + slot * 6.5,
          deadDribbleJabUsed: false,
          pivotFoot: ensurePlayerLimbs(p).dominantHand === 'right' ? 'left' : 'right',
          activeShootHand: ensurePlayerLimbs(p).dominantHand,
          activeTakeoffLeg: ensurePlayerLimbs(p).jumpFoot,
          activePushLeg: ensurePlayerLimbs(p).jumpFoot,
          handProtected: true,
          runPhase: 0,
          anim: null,
          aiTargetX: L / 2,
          aiTargetY: W / 2,
          aiWait: 0,
        });
      });
    };
    build('home', this.session.onCourt.home);
    build('away', this.session.onCourt.away);
    // Sync controlled player
    this.pickBestControlled();
  }

  syncLineups() {
    // Called after user makes a manual substitution during pause
    const prevPos = new Map(this.entities.map(e => [e.id, { x: e.x, y: e.y }]));
    const holder = this.ball.holderId;
    this.initEntities();
    this.entities.forEach(e => {
      if (prevPos.has(e.id)) {
        e.x = prevPos.get(e.id).x;
        e.y = prevPos.get(e.id).y;
      }
    });
    if (holder && !this.entities.some(e => e.id === holder)) {
      const sameSide = this.entities.find(e => e.side === this.possession);
      this.ball.holderId = sameSide ? sameSide.id : null;
    }
    this.pickBestControlled();
  }

  getEntity(id) {
    return this.entities.find(e => e.id === id) || null;
  }

  getTeamEntities(side) {
    return this.entities.filter(e => e.side === side);
  }

  pickBestControlled() {
    if (this.userSide === 'spectate') {
      this.controlledId = null;
      return;
    }
    const mine = this.getTeamEntities(this.userSide);
    if (!mine.length) return;
    if (this.possession === this.userSide) {
      const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
      if (holder && holder.side === this.userSide) {
        this.controlledId = holder.id;
        return;
      }
    }
    // Nearest to ball
    let best = mine[0], bestD = Infinity;
    for (const e of mine) {
      const d = dist(e.x, e.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    this.controlledId = best.id;
  }

  getTargetCamRot() {
    if (this.cameraConfig?.angle !== '2k') return 0;
    const focusSide = this.possession || (this.userSide !== 'spectate' ? this.userSide : 'home');
    return this.attackRight(focusSide) ? -Math.PI / 2 : Math.PI / 2;
  }

  setCameraConfig(partial = {}) {
    const next = {
      angle: CAMERA_ANGLES.some(a => a.id === partial.angle) ? partial.angle : (this.cameraConfig?.angle || 'broadcast'),
      zoom: clamp(partial.zoom !== undefined ? Number(partial.zoom) : (this.cameraConfig?.zoom || 1.0), 0.75, 1.4),
    };
    this.cameraConfig = next;
    saveCameraConfig(next);
    // Snap rotation immediately when changing angles in pause menu so live preview updates right away
    this.camRot = this.getTargetCamRot();
    this.updateCamera(0.25);
    this.render();
    this.emitHUD();
  }

  getCameraConfig() {
    return { ...(this.cameraConfig || { angle: 'broadcast', zoom: 1.0 }) };
  }

  attachRenderer3D(renderer3D) {
    this.renderer3D = renderer3D || null;
    this.render();
  }

  setRenderMode(mode) {
    const next = mode === '2d' ? '2d' : '3d';
    this.renderMode = next;
    saveRenderMode(next);
    this.render();
  }

  showTacticalTicker(text, color = '#e5a343', dur = 2.8) {
    this.tacticalTicker = { text, color, timer: dur };
  }

  setDefenseScheme(schemeId, side = null) {
    if (!DEFENSIVE_SCHEMES[schemeId]) return;
    const targetSide = side || (this.userSide === 'away' ? 'away' : 'home');
    if (!this.tactics?.[targetSide]) return;
    this.tactics[targetSide].defense = schemeId;
    this.tactics[targetSide].manualDefense = true;
    const teamAbbr = targetSide === 'home' ? this.session.homeTeam.abbr : this.session.awayTeam.abbr;
    this.showTacticalTicker(`${teamAbbr} DEFENSE → ${DEFENSIVE_SCHEMES[schemeId].label.toUpperCase()}`, '#4ea5d9', 2.8);
    this.logPlay(targetSide, `${teamAbbr} switches defensively to ${DEFENSIVE_SCHEMES[schemeId].label}.`, 'coach');
    this.emitHUD();
  }

  setWatchSpeed(speed) {
    const s = Number(speed);
    this.watchSpeed = (s === 1.5 || s === 2) ? s : 1.0;
    this.emitHUD();
  }

  setUserSide(nextSide) {
    const valid = nextSide === 'home' || nextSide === 'away' || nextSide === 'spectate' ? nextSide : 'home';
    this.userSide = valid;
    if (valid !== 'spectate') {
      this.watchSpeed = 1.0;
      this.pickBestControlled();
    } else {
      this.shotMeter.active = false;
      this.shootHeld = false;
      this.iconPassMode = false;
    }
    this.emitHUD();
  }

  screenDirToWorld(ix, iy) {
    if (Math.abs(this.camRot) < 0.001) return { x: ix, y: iy };
    const c = Math.cos(-this.camRot);
    const s = Math.sin(-this.camRot);
    return { x: ix * c - iy * s, y: ix * s + iy * c };
  }

  // Official NBA Rule 8 / Rule 10 / Rule 12 Throw-In Spot Calculator
  computeNBAInboundSpot(reason, spotX, spotY, inboundSide) {
    const atkRight = this.attackRight(inboundSide);
    const sx = clamp(Number.isFinite(spotX) ? spotX : L / 2, 0, L);
    const sy = clamp(Number.isFinite(spotY) ? spotY : W / 2, 0, W);

    if (reason === 'made_basket') {
      return {
        x: atkRight ? 0.6 : L - 0.6,
        y: 21,
        edge: atkRight ? 'left' : 'right',
        reason: 'made_basket',
        label: 'BASELINE INBOUND',
      };
    }

    if (reason === 'midcourt') {
      const topSide = sy < W / 2;
      return {
        x: L / 2,
        y: topSide ? 0.6 : W - 0.6,
        edge: topSide ? 'top' : 'bottom',
        reason: 'midcourt',
        label: 'MIDCOURT INBOUND',
      };
    }

    if (reason === 'oob') {
      // Exact spot where ball/player crossed out of bounds (sideline or endline)
      const dLeft = sx;
      const dRight = L - sx;
      const dTop = sy;
      const dBottom = W - sy;
      const minD = Math.min(dLeft, dRight, dTop, dBottom);

      if (minD === dLeft || minD === dRight) {
        const isLeft = minD === dLeft;
        // NBA Rule 8 Sec. III.a: cannot inbound directly behind backboard (y in [20, 30])
        let iy = clamp(sy, 3.0, W - 3.0);
        if (iy >= 20 && iy <= 30) {
          iy = iy < 25 ? 16.5 : 33.5;
        }
        return {
          x: isLeft ? 0.6 : L - 0.6,
          y: iy,
          edge: isLeft ? 'left' : 'right',
          reason: 'oob',
          label: 'BASELINE INBOUND',
        };
      }
      const isTop = minD === dTop;
      return {
        x: clamp(sx, 3.5, L - 3.5),
        y: isTop ? 0.6 : W - 0.6,
        edge: isTop ? 'top' : 'bottom',
        reason: 'oob',
        label: 'SIDELINE INBOUND',
      };
    }

    // Violations (Shot Clock, 3-Sec, 5-Sec) & Non-Shooting / Offensive Fouls:
    // NBA Rule 8 / 10 / 12: Nearest sideline, no nearer to baseline than Free Throw Line Extended (x in [19, 75])
    const topSide = sy < W / 2;
    return {
      x: clamp(sx, 19, L - 19),
      y: topSide ? 0.6 : W - 0.6,
      edge: topSide ? 'top' : 'bottom',
      reason: reason || 'violation',
      label: 'SIDELINE INBOUND',
    };
  }

  setupPossession(side, tipoff = false, inboundSpot = null, opts = null) {
    this.possession = side;
    this.session.possession = side;
    this.shotClock = opts?.minShotClock ? Math.max(opts.minShotClock, 14) : 24;
    this.backcourtTimer = 8.0;
    this.crossedHalfcourt = false;
    this.postBackTimer = 0;
    this.lastPasserId = null;
    this.assistTimer = 0;
    this.screenActive = null;
    this.shotMeter.active = false;
    this.shootHeld = false;
    this.iconPassMode = false;
    this.entities.forEach(ent => { ent.offKeyTimer = 0; ent.defKeyTimer = 0; ent.isPosting = false; ent.isDefStance = false; });

    const atkRight = this.attackRight(side);
    const offList = this.getTeamEntities(side);
    const defList = this.getTeamEntities(side === 'home' ? 'away' : 'home');
    const defSide = side === 'home' ? 'away' : 'home';
    const prevDefScheme = this.tactics?.[defSide]?.defense;
    resetPossessionTactics(
      this.tactics,
      side,
      side === 'home' ? this.session.homeTeam : this.session.awayTeam,
      side === 'home' ? this.session.awayTeam : this.session.homeTeam,
      offList,
      defList,
      this.session,
      false,
    );
    const nextDefScheme = this.tactics?.[defSide]?.defense;
    if (prevDefScheme && nextDefScheme && prevDefScheme !== nextDefScheme) {
      const dAbbr = defSide === 'home' ? this.session.homeTeam.abbr : this.session.awayTeam.abbr;
      this.showTacticalTicker(`${dAbbr} ADJUSTS → ${DEFENSIVE_SCHEMES[nextDefScheme]?.label?.toUpperCase() || nextDefScheme}`, '#4ea5d9', 2.6);
    }

    const mapX = x => (atkRight ? x : L - x);
    if (tipoff) {
      offList.forEach((e, i) => {
        e.x = mapX(38 + (i === 0 ? 4 : i * 2.5));
        e.y = [25, 11, 39, 17, 33][i] ?? 25;
        e.vx = 0; e.vy = 0; e.z = 0;
      });
      defList.forEach((e, i) => {
        e.x = mapX(68 - i * 2);
        e.y = [25, 12, 38, 19, 31][i] ?? 25;
        e.vx = 0; e.vy = 0; e.z = 0;
      });
    } else {
      const spot = inboundSpot || this.computeNBAInboundSpot('made_basket', atkRight ? 0.6 : L - 0.6, 21, side);
      const isMadeBasket = spot.reason === 'made_basket';
      const isSideline = spot.edge === 'top' || spot.edge === 'bottom';
      const inFrontcourt = atkRight ? spot.x > L / 2 + 0.5 : spot.x < L / 2 - 0.5;
      this.crossedHalfcourt = inFrontcourt;

      // Big man takes baseline made-basket inbound; wing/guard takes sideline or frontcourt BLOB
      const inbounder = isMadeBasket ? (offList[4] || offList[0]) : (offList[1] || offList[2] || offList[0]);
      const pg = offList[0] && offList[0].id !== inbounder.id ? offList[0] : (offList.find(e => e.id !== inbounder.id) || offList[0]);
      const atkHoopX = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
      const dir = atkRight ? 1 : -1;

      // Place inbounder at exact NBA throw-in spot
      inbounder.x = spot.x;
      inbounder.y = spot.y;
      inbounder.vx = 0; inbounder.vy = 0; inbounder.z = 0;
      if (spot.edge === 'top') inbounder.facing = Math.PI / 2;
      else if (spot.edge === 'bottom') inbounder.facing = -Math.PI / 2;
      else if (spot.edge === 'left') inbounder.facing = 0;
      else inbounder.facing = Math.PI;

      // Place primary receiver cleanly inbounds near the throw-in spot
      if (isSideline) {
        pg.x = clamp(spot.x + dir * (inFrontcourt ? -4.5 : 4.5), 7, L - 7);
        pg.y = spot.edge === 'top' ? 10.5 : W - 10.5;
      } else {
        const isLeftEnd = spot.edge === 'left';
        pg.x = isLeftEnd ? 10.5 : L - 10.5;
        pg.y = isMadeBasket ? 25 : clamp(spot.y + (spot.y < 25 ? 4.5 : -4.5), 8, W - 8);
      }
      pg.vx = 0; pg.vy = 0; pg.z = 0;

      if (inFrontcourt) {
        // Frontcourt BLOB / SLOB half-court set
        const setSpots = PLAYS[this.activePlay] || PLAYS['5-Out'];
        offList.forEach((e, i) => {
          if (e.id === inbounder.id || e.id === pg.id) return;
          const sp = setSpots[i] || [68, 25];
          e.x = clamp(mapX(sp[0]), 6, L - 6);
          e.y = clamp(sp[1], 5, W - 5);
          if (dist(e.x, e.y, pg.x, pg.y) < 5) e.y = clamp(e.y + (e.y < 25 ? 6 : -6), 5, W - 5);
          e.vx = 0; e.vy = 0; e.z = 0;
        });
        defList.forEach((d, i) => {
          const mark = offList[i] || pg;
          const towardHoopX = mark.x + (atkHoopX - mark.x) * 0.24;
          const towardHoopY = mark.y + (25 - mark.y) * 0.22;
          d.x = clamp(towardHoopX, 5, L - 5);
          d.y = clamp(towardHoopY, 4.5, W - 4.5);
          d.vx = 0; d.vy = 0; d.z = 0;
        });
      } else if (isSideline) {
        // Backcourt or Midcourt Sideline Inbound
        const others = offList.filter(e => e.id !== inbounder.id && e.id !== pg.id);
        others.forEach((e, idx) => {
          e.x = clamp(spot.x + dir * (11 + idx * 8.5), 8, L - 8);
          e.y = [12, 38, 25][idx] ?? 25;
          e.vx = 0; e.vy = 0; e.z = 0;
        });
        defList.forEach((d, i) => {
          const mark = offList[i] || pg;
          d.x = clamp(mark.x + dir * 7.5, 6, L - 6);
          d.y = clamp(mark.y + (25 - mark.y) * 0.18, 5, W - 5);
          d.vx = 0; d.vy = 0; d.z = 0;
        });
      } else {
        // Backcourt Baseline Inbound (made basket or backcourt baseline OOB)
        offList.forEach((e, i) => {
          if (e.id === pg.id || e.id === inbounder.id) return;
          e.x = mapX(22 + i * 7);
          e.y = [25, 10, 40, 18, 32][i] ?? 25;
          e.vx = 0; e.vy = 0; e.z = 0;
        });
        defList.forEach((e, i) => {
          e.x = mapX(46 + (i >= 3 ? 14 : 0));
          e.y = [25, 11, 39, 18, 32][i] ?? 25;
          e.vx = 0; e.vy = 0; e.z = 0;
        });
      }

      if (!isMadeBasket) {
        this.addFloat(clamp(spot.x, 8, L - 8), clamp(spot.y, 6, W - 6), spot.label, '#e5a343', 1.25);
      }

      this.inbounderId = inbounder.id;
      this.inboundTargetId = pg.id;
      this.inboundTimer = isMadeBasket ? 0.50 : 0.65;
      this.ball.state = 'held';
      this.ball.holderId = inbounder.id;
      this.ball.x = inbounder.x;
      this.ball.y = inbounder.y;
      this.ball.z = 3.6;
      this.ball.trail = [];
      this.ball.shotInfo = null;
      this.ball.lastLooseFromSide = null;
      this.ball.lastTouchedBy = null;
      this.ball.behindPlayerId = null;
      this.phase = 'inbound';
      this.pickBestControlled();
      return;
    }

    const pg = offList[0];
    this.inbounderId = null;
    this.ball.state = 'held';
    this.ball.holderId = pg.id;
    this.ball.x = pg.x;
    this.ball.y = pg.y;
    this.ball.z = 3.2;
    this.ball.trail = [];
    this.ball.shotInfo = null;
    this.ball.lastLooseFromSide = null;
    this.ball.lastTouchedBy = null;
    this.ball.behindPlayerId = null;
    this.phase = 'play';
    this.pickBestControlled();
  }

  bindEvents() {
    this._onKeyDown = (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(code);

      const tag = e.target?.tagName;
      if (code === 'KeyP' || code === 'Escape' || (code === 'Enter' && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'BUTTON')) {
        this.togglePause();
        return;
      }
      if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;

      // Free Throw shooting mode: hold & release Space/J just like jump shots!
      if (this.phase === 'freethrow') {
        if (code === 'Space' || code === 'KeyJ') {
          this.beginFreeThrowAim();
        }
        return;
      }

      // Shoot / Jump / Contest
      if (code === 'Space' || code === 'KeyJ') {
        const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
        if (this.ball.state === 'held' && holder && holder.side === this.userSide) {
          this.beginUserShot(holder);
        } else {
          this.triggerJumpOrContest();
        }
      }
      // Smart Pass
      if (code === 'KeyE' || code === 'KeyK') {
        this.triggerUserPass();
      }
      // Icon Pass 1..5
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(code)) {
        const idx = parseInt(code.replace('Digit', ''), 10) - 1;
        const mine = this.getTeamEntities(this.userSide);
        if (this.ball.state === 'held' && mine[idx] && mine[idx].id !== this.ball.holderId) {
          this.passBall(this.getEntity(this.ball.holderId), mine[idx]);
        }
      }
      // Call Screen / Pick & Roll
      if (code === 'KeyQ' || code === 'KeyL') {
        this.triggerScreen();
      }
      // Steal / Crossover
      if (code === 'KeyF' || code === 'KeyX') {
        if (this.possession === this.userSide) this.triggerCrossover();
        else this.triggerSteal();
      }
      // Eurostep / Drive burst OR Block jump
      if (code === 'KeyC' || code === 'KeyV') {
        if (this.possession === this.userSide) this.triggerCrossover();
        else this.triggerJumpOrContest();
      }
      // Lower Shoulder / Bully Move (B)
      if (code === 'KeyB') {
        if (this.possession === this.userSide) this.triggerShoulderLower();
      }
      // Toggle 2K Icon Passing (I)
      if (code === 'KeyI') {
        this.toggleIconPass();
      }
      // Switch defender / Cycle play
      if (code === 'Tab') {
        if (this.possession === this.userSide) {
          this.playIndex = (this.playIndex + 1) % PLAY_NAMES.length;
          this.activePlay = PLAY_NAMES[this.playIndex];
          this.addFloat(L / 2, 10, `PLAY: ${this.activePlay.toUpperCase()}`, '#e5a343', 1.5);
        } else {
          this.switchDefender();
        }
      }
    };

    this._onKeyUp = (e) => {
      const code = e.code;
      this.keys.delete(code);
      if ((code === 'Space' || code === 'KeyJ') && this.shotMeter.active) {
        if (this.phase === 'freethrow') this.releaseFreeThrowShot();
        else this.releaseUserShot();
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.startGamepad();
  }

  getIconPassMap() {
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (!holder || holder.side !== this.userSide) return [];
    const mates = this.getTeamEntities(this.userSide)
      .filter(m => m.id !== holder.id)
      .sort((a, b) => a.slot - b.slot);
    const icons = [
      { btn: 0, label: 'A', ps: '✕', color: '#35c47a' },
      { btn: 1, label: 'B', ps: '○', color: '#e35d56' },
      { btn: 2, label: 'X', ps: '□', color: '#4ea5d9' },
      { btn: 3, label: 'Y', ps: '△', color: '#e5a343' },
    ];
    return mates.slice(0, 4).map((m, i) => ({ entity: m, ...icons[i] }));
  }

  toggleIconPass() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (this.ball.state === 'held' && holder && holder.side === this.userSide) {
      this.iconPassMode = !this.iconPassMode;
      if (this.iconPassMode) this.onTutorialEvent?.('iconPass');
    } else {
      this.iconPassMode = false;
    }
  }

  executeIconPass(btnIdx) {
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (!holder || this.ball.state !== 'held' || holder.side !== this.userSide) {
      this.iconPassMode = false;
      return false;
    }
    const entry = this.getIconPassMap().find(x => x.btn === btnIdx);
    if (!entry) return false;
    this.iconPassMode = false;
    this.passBall(holder, entry.entity);
    return true;
  }

  reloadGamepadConfig() {
    this._gpConfig = loadGamepadConfig();
  }

  // ---- Bluetooth / USB controller support (Standard Gamepad + Custom Remapping) ----
  startGamepad() {
    this._gpConfig = loadGamepadConfig();
    this._padHeld = new Set();
    this._padBtnHeld = new Set();
    this._rsCooldown = false;

    const setVirtualKey = (code, on) => {
      const had = this._padHeld.has(code);
      if (on && !had) { this._padHeld.add(code); this._onKeyDown({ code, repeat: false, preventDefault() {} }); }
      else if (!on && had) { this._padHeld.delete(code); this._onKeyUp({ code }); }
    };

    const handleActionDown = (act) => {
      if (act === 'pause') {
        this.iconPassMode = false;
        this.togglePause();
        return;
      }
      if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
      if (this.phase === 'freethrow') {
        if (act === 'shoot' || act === 'layupDunk') this.beginFreeThrowAim();
        return;
      }
      const onOffense = this.possession === this.userSide;
      if (onOffense) {
        if (act === 'iconPass') {
          this.toggleIconPass();
        } else if (act === 'shoot' || act === 'layupDunk') {
          this.iconPassMode = false;
          const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
          if (this.ball.state === 'held' && holder && holder.side === this.userSide) {
            this.beginUserShot(holder, act === 'layupDunk');
          } else {
            this.triggerJumpOrContest();
          }
        } else if (act === 'pass') {
          this.iconPassMode = false;
          this.triggerUserPass();
        } else if (act === 'crossover') {
          this.triggerCrossover();
        } else if (act === 'shoulder') {
          this.triggerShoulderLower();
        } else if (act === 'screen') {
          this.triggerScreen();
        } else if (act === 'cyclePlay') {
          this.playIndex = (this.playIndex + 1) % PLAY_NAMES.length;
          this.activePlay = PLAY_NAMES[this.playIndex];
          this.addFloat(L / 2, 10, `PLAY: ${this.activePlay.toUpperCase()}`, '#e5a343', 1.5);
        }
      } else {
        this.iconPassMode = false;
        if (act === 'steal') {
          this.triggerSteal();
        } else if (act === 'block') {
          this.triggerJumpOrContest();
        } else if (act === 'switchDef') {
          this.switchDefender();
        }
      }
    };

    const handleActionUp = (act) => {
      if ((act === 'shoot' || act === 'layupDunk') && this.shotMeter.active) {
        if (this.phase === 'freethrow') this.releaseFreeThrowShot();
        else this.releaseUserShot();
      }
    };

    const poll = () => {
      this._padRaf = requestAnimationFrame(poll);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = [...pads].find(p => p && p.connected);
      if (!gp) return;

      const { bindings, rightStickMode } = this._gpConfig;
      const pressed = (i) => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);

      // Auto-close icon pass if possession lost or ball no longer held
      if (this.iconPassMode && (this.possession !== this.userSide || this.ball.state !== 'held' || this.paused)) {
        this.iconPassMode = false;
      }

      const onOffense = this.possession === this.userSide;
      // Sprint (ShiftLeft), Post-Up (offense KeyZ) & Defensive Stance (defense KeyZ)
      setVirtualKey('ShiftLeft', bindings.sprint !== null && bindings.sprint !== undefined && pressed(bindings.sprint));
      const stanceBtn = onOffense ? bindings.postUp : bindings.defStance;
      setVirtualKey('KeyZ', stanceBtn !== null && stanceBtn !== undefined && pressed(stanceBtn));

      // Contextual actions (Offense vs Defense + Pause)
      const activeActions = onOffense
        ? ['pause', 'iconPass', 'shoot', 'layupDunk', 'pass', 'crossover', 'screen', 'cyclePlay']
        : ['pause', 'steal', 'block', 'switchDef'];

      // Track physical button edges (including A/B/X/Y when iconPassMode is active)
      const allBtnIndices = new Set();
      for (const act of activeActions) {
        const b = bindings[act];
        if (b !== null && b !== undefined) allBtnIndices.add(b);
      }
      if (this.iconPassMode) {
        allBtnIndices.add(0); allBtnIndices.add(1); allBtnIndices.add(2); allBtnIndices.add(3);
      }

      for (const b of allBtnIndices) {
        const isDown = pressed(b);
        const wasDown = this._padBtnHeld.has(b);
        if (isDown && !wasDown) {
          this._padBtnHeld.add(b);
          if (this.iconPassMode && b >= 0 && b <= 3 && b !== bindings.iconPass) {
            this.executeIconPass(b);
            continue;
          }
          for (const act of activeActions) {
            if (bindings[act] === b) handleActionDown(act);
          }
        } else if (!isDown && wasDown) {
          this._padBtnHeld.delete(b);
          for (const act of activeActions) {
            if (bindings[act] === b) handleActionUp(act);
          }
        }
      }

      // Left stick + D-pad movement (D-pad only moves if not rebound to another action)
      const boundSet = new Set(Object.values(bindings));
      const dUp = !boundSet.has(12) && pressed(12);
      const dDown = !boundSet.has(13) && pressed(13);
      const dLeft = !boundSet.has(14) && pressed(14);
      const dRight = !boundSet.has(15) && pressed(15);

      const DZ = 0.35, x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      setVirtualKey('KeyA', x < -DZ || dLeft);
      setVirtualKey('KeyD', x > DZ || dRight);
      setVirtualKey('KeyW', y < -DZ || dUp);
      setVirtualKey('KeyS', y > DZ || dDown);

      // Right stick: 2K Pro-Stick (Flicks, Holds & Rotations) OR Icon Pass 1..4
      const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
      if (rightStickMode === 'prostick') {
        if (!this.paused && this.phase !== 'ended' && this.userSide !== 'spectate') {
          const gest = this.padProStick.update(rx, ry, performance.now());
          if (gest) this.handleProStickGesture(gest);
        } else {
          this.padProStick.reset();
        }
      } else {
        setVirtualKey('Digit1', ry < -0.7);
        setVirtualKey('Digit2', rx > 0.7);
        setVirtualKey('Digit3', ry > 0.7);
        setVirtualKey('Digit4', rx < -0.7);
      }
    };
    this._padRaf = requestAnimationFrame(poll);
  }

  setDribbleControlScheme(schemeId) {
    this.dribbleControlScheme = schemeId || 'pro_stick_2k';
    saveDribbleControlScheme(this.dribbleControlScheme);
  }

  handleProStickGesture(gest) {
    if (!gest || this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.possession === this.userSide) {
      const ctrl = this.getEntity(this.controlledId);
      if (!ctrl) return;
      const wr = this.screenDirToWorld(gest.rx || 0, gest.ry || 0);
      const move = resolveProStickMove({
        scheme: this.dribbleControlScheme,
        gesture: gest.gesture,
        worldX: wr.x,
        worldY: wr.y,
        facing: ctrl.facing || 0,
        dribbleHand: ctrl.dribbleHand || 'right',
        moveSpeed: Math.hypot(ctrl.vx || 0, ctrl.vy || 0),
        isPosting: !!ctrl.isPosting,
      });
      this.triggerCrossover(move);
    } else {
      this.triggerJumpOrContest();
    }
  }

  destroy() {
    if (!this.session.done) {
      this.session.clock = clamp((this.liveQuarterClock / Math.max(1, this.quarterSec)) * 720, 0, 720);
      this.session.shotClock = clamp(Math.round(this.shotClock), 1, 24);
    }
    if (this._padRaf) cancelAnimationFrame(this._padRaf);
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
  }

  togglePause() {
    if (this.pendingChallenge) return;
    this.paused = !this.paused;
    this.emitHUD();
  }

  setPlay(playName) {
    if (PLAYS[playName]) {
      this.activePlay = playName;
      this.playIndex = PLAY_NAMES.indexOf(playName);
      this.addFloat(L / 2, 10, `PLAY: ${playName.toUpperCase()}`, '#e5a343', 1.3);
      this.emitHUD();
    }
  }

  // ---- Touchscreen Dual-Stick & Button API ----
  setTouchMove(x, y) {
    this.touchMove.x = clamp(x, -1, 1);
    this.touchMove.y = clamp(y, -1, 1);
  }
  setTouchSprint(on) { this.touchSprint = !!on; }
  setTouchStance(on) { this.touchStance = !!on; }

  // Continuous Pro-Stick feed from Touch Right Stick (supports flicks, holds & spin rotations!)
  setTouchRightStick(rx, ry) {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') {
      this.touchProStick.reset();
      return;
    }
    const gest = this.touchProStick.update(clamp(rx, -1, 1), clamp(ry, -1, 1), performance.now());
    if (gest) this.handleProStickGesture(gest);
  }

  touchRightStick(rx, ry) {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    this.handleProStickGesture({ gesture: 'flick', rx, ry, sweepDir: 0 });
  }

  touchShootDown(forceRim = false) {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.phase === 'freethrow') {
      this.beginFreeThrowAim();
      return;
    }
    if (this.iconPassMode) { this.executeIconPass(2); return; } // X slot
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (this.ball.state === 'held' && holder && holder.side === this.userSide) {
      this.beginUserShot(holder, forceRim);
    } else {
      this.triggerJumpOrContest();
    }
  }
  touchShootUp() {
    if (this.shotMeter.active) {
      if (this.phase === 'freethrow') this.releaseFreeThrowShot();
      else this.releaseUserShot();
    }
  }
  touchPass() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.iconPassMode) { this.executeIconPass(0); return; } // A slot
    this.triggerUserPass();
  }
  touchDribbleOrSteal() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.iconPassMode) { this.executeIconPass(1); return; } // B slot
    if (this.possession === this.userSide) this.triggerCrossover();
    else this.triggerSteal();
  }
  touchScreenOrBlock() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.iconPassMode) { this.executeIconPass(3); return; } // Y slot
    if (this.possession === this.userSide) this.triggerScreen();
    else this.triggerJumpOrContest();
  }
  touchIconPass() {
    this.toggleIconPass();
    this.emitHUD();
  }
  touchShoulder() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.possession === this.userSide) this.triggerShoulderLower();
  }
  touchSwitchOrPlay() {
    if (this.paused || this.phase === 'ended' || this.userSide === 'spectate') return;
    if (this.possession === this.userSide) {
      this.playIndex = (this.playIndex + 1) % PLAY_NAMES.length;
      this.activePlay = PLAY_NAMES[this.playIndex];
      this.addFloat(L / 2, 10, `PLAY: ${this.activePlay.toUpperCase()}`, '#e5a343', 1.4);
      this.emitHUD();
    } else {
      this.switchDefender();
    }
  }

  start() {
    this.lastTime = performance.now();
    this.showBanner(`Q${this.session.quarter > 4 ? `OT${this.session.quarter - 4}` : this.session.quarter}`, 'TIP-OFF', 1.8);
    const loop = (now) => {
      const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      if (!this.paused && !this.pendingChallenge) {
        const mult = this.userSide === 'spectate' ? (this.watchSpeed || 1.0) : 1.0;
        if (mult <= 1.05) {
          this.update(rawDt);
        } else {
          // Run clean half-steps so 1.5x / 2x CPU-vs-CPU watch mode stays 100% physically accurate
          const totalDt = rawDt * mult;
          const steps = mult >= 1.8 ? 2 : 2;
          const subDt = Math.min(0.045, totalDt / steps);
          for (let s = 0; s < steps; s++) {
            if (this.paused || this.pendingChallenge || this.phase === 'ended') break;
            this.update(subDt);
          }
        }
      }
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  recordScoringRun(side, pts) {
    if (!this.tactics || !pts) return;
    if (this.tactics.activeRunSide === side) {
      this.tactics.activeRunPts = (this.tactics.activeRunPts || 0) + pts;
    } else {
      this.tactics.activeRunSide = side;
      this.tactics.activeRunPts = pts;
    }
    if (this.tactics.activeRunPts >= 6) {
      const abbr = side === 'home' ? this.session.homeTeam.abbr : this.session.awayTeam.abbr;
      this.showTacticalTicker(`${abbr} ON A ${this.tactics.activeRunPts}-0 RUN!`, '#e5a343', 2.8);
    }
  }

  showBanner(text, sub = '', dur = 1.6, color = '#e5a343') {
    this.banner = { text, sub, timer: dur, color };
  }

  addFloat(x, y, text, color = '#f3f1ed', dur = 1.15) {
    this.floatTexts.push({ x, y, text, color, life: dur, maxLife: dur });
  }

  spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(4, 16);
      this.particles.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        color, life: rand(0.3, 0.7), maxLife: 0.7, size: rand(2, 4.5),
      });
    }
  }

  getContestLevel(shooter) {
    const opp = this.getTeamEntities(shooter.side === 'home' ? 'away' : 'home');
    let closest = 99;
    for (const d of opp) {
      const dd = dist(shooter.x, shooter.y, d.x, d.y);
      if (dd < closest) closest = dd;
    }
    if (closest < 3.2) return 0.92;
    if (closest < 5.0) return 0.6;
    if (closest < 7.2) return 0.3;
    return 0.05;
  }

  classifyUserShotType(shooter, forceRimAttack = false) {
    const atkRight = this.attackRight(shooter.side);
    const hx = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;
    const dHoop = dist(shooter.x, shooter.y, hx, hy);
    const isThree = isThreePointSpot(shooter.x, shooter.y, atkRight);
    const spd = Math.hypot(shooter.vx, shooter.vy);
    const turboHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const driving = (spd > 5.5 && (atkRight ? shooter.vx > 1.5 : shooter.vx < -1.5)) || forceRimAttack;
    const movingAway = atkRight ? shooter.vx < -2.0 : shooter.vx > 2.0;
    const onBaseline = Math.abs(shooter.y - hy) > 5.2 && (atkRight ? shooter.x > L - 13.5 : shooter.x < 13.5);

    if (shooter.isPosting && !isThree) {
      return dHoop < 11 ? 'post_hook' : 'fadeaway';
    }
    if ((turboHeld || forceRimAttack) && driving && dHoop < 12.2 && (shooter.player.attrs.dunk || 50) >= 60) {
      return 'dunk';
    }
    if ((driving || turboHeld || forceRimAttack) && onBaseline && dHoop < 11.5) {
      return 'reverse_layup';
    }
    if ((driving && dHoop < 13.5) || (!isThree && dHoop < 7.2)) {
      return 'layup';
    }
    if (driving && dHoop >= 9 && dHoop <= 17 && !isThree) {
      return 'floater';
    }
    if (movingAway && !isThree) {
      return 'fadeaway';
    }
    return 'jumper';
  }

  beginUserShot(shooter, forceRimAttack = false) {
    this.shootHeld = true;
    const atkRight = this.attackRight(shooter.side);
    const isThree = isThreePointSpot(shooter.x, shooter.y, atkRight);
    const zone = classifyZone(shooter.x, shooter.y, atkRight);
    const contest = this.getContestLevel(shooter);
    const shotType = this.classifyUserShotType(shooter, forceRimAttack);
    const rating = isThree ? shooter.player.attrs.three : zone === 'mid' ? shooter.player.attrs.mid : shooter.player.attrs.layup;
    const wasDriving = Math.hypot(shooter.vx, shooter.vy) > 5.5;

    // Green window scales with rating, openness & drive-and-kick catch-and-shoot rhythm!
    const dkWin = (shooter.driveKickBoostTimer || 0) > 0 ? 0.035 : 0;
    const winWidth = clamp(0.11 + (rating - 60) * 0.0028 - contest * 0.075 + dkWin + (shooter.player.badges?.includes('Deep Range') && isThree ? 0.03 : 0), 0.06, 0.27);
    const center = 0.74;

    this.shotMeter = {
      active: true,
      playerId: shooter.id,
      value: 0.04,
      dir: 1,
      greenStart: center - winWidth / 2,
      greenEnd: center + winWidth / 2,
      contest,
      isThree,
      zone,
      shotType,
      pressTime: performance.now(),
      wasDriving,
      committedJump: false,
      releaseFlash: 0,
      releaseLabel: '',
      releaseColor: '#35c47a',
    };
  }

  commitShotJump(shooter, m) {
    if (m.committedJump) return;
    m.committedJump = true;
    const atkRight = this.attackRight(shooter.side);
    const hx = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;
    if (m.shotType === 'dunk' || m.shotType === 'layup' || m.shotType === 'reverse_layup') {
      const ang = Math.atan2(hy - shooter.y, hx - shooter.x);
      const leapSpd = m.shotType === 'dunk' ? 16 : 12;
      shooter.vx = Math.cos(ang) * leapSpd;
      shooter.vy = Math.sin(ang) * leapSpd;
      shooter.z = 0.6;
      shooter.vz = m.shotType === 'dunk' ? 14.5 : 11.2;
      if (m.shotType === 'dunk') {
        this.addFloat(shooter.x, shooter.y - 2.2, 'TAKEOFF!', '#e5a343', 0.75);
      }
    } else if (m.shotType === 'fadeaway') {
      shooter.vx = (atkRight ? -1 : 1) * 7.5;
      shooter.z = 0.5;
      shooter.vz = 10.5;
    } else {
      shooter.z = 0.4;
      shooter.vz = 9.5;
    }
  }

  callViolation(violator, callout = 'TRAVELING!', logMsg = null) {
    if (!violator || this.phase !== 'play') return;
    const oppSide = violator.side === 'home' ? 'away' : 'home';
    const vLine = this.session.box?.[violator.side]?.[violator.id];
    if (vLine) vLine.tov += 1;
    this.shotMeter.active = false;
    this.addFloat(violator.x, violator.y - 2.6, callout, '#e35d56', 1.45);
    this.logPlay(oppSide, logMsg || `${callout} on ${violator.player.name} — turnover!`, 'tov');
    sfx.whistle?.();
    const spot = this.computeNBAInboundSpot('foul', violator.x, violator.y, oppSide);
    this.setupPossession(oppSide, false, spot);
    this.inboundTimer = 0.55;
  }

  triggerShotFakeOrPivotDrag(shooter, wasDriving) {
    // Up-and-down check: already jumped off the floor and aborted shot without releasing -> TRAVELING!
    if ((shooter.z || 0) > 0.85) {
      this.callViolation(shooter, 'TRAVELING!', `UP-AND-DOWN TRAVELING on ${shooter.player.name}!`);
      return;
    }

    // Real basketball rule: once you pump-fake or gather-stop after a live dribble, your dribble is PICKED UP!
    const pickedUpNow = pickUpDribble(shooter, wasDriving ? 'gather_stop' : 'pump_fake');

    if (wasDriving) {
      // Pivot Drag / Gather step on a drive
      shooter.vx *= 0.35;
      shooter.vy *= 0.35;
      shooter.anim = { type: 'pivot_drag', timer: 0.38, duration: 0.38, fromHand: shooter.dribbleHand || 'right', dir: 1, startFacing: shooter.facing };
      this.addFloat(shooter.x, shooter.y - 2.2, pickedUpNow ? 'GATHER · DEAD DRIBBLE' : 'PIVOT DRAG!', '#4ea5d9', 0.95);
    } else {
      // Pump Fake / Shot Fake
      shooter.anim = { type: 'pump_fake', timer: 0.36, duration: 0.36, fromHand: shooter.dribbleHand || 'right', dir: 1, startFacing: shooter.facing };
      this.addFloat(shooter.x, shooter.y - 2.2, pickedUpNow ? 'SHOT FAKE · PICKUP' : 'SHOT FAKE!', '#e5a343', 0.9);
    }

    // Bait nearby defenders into jumping!
    const opps = this.getTeamEntities(shooter.side === 'home' ? 'away' : 'home');
    for (const def of opps) {
      if (dist(shooter.x, shooter.y, def.x, def.y) < 5.0) {
        const iq = def.player.attrs.defIQ ?? 65;
        const baitChance = clamp(0.62 - (iq - 65) * 0.007 + (wasDriving ? 0.10 : 0), 0.22, 0.82);
        if (Math.random() < baitChance) {
          def.z = 0.5;
          def.vz = 10.5;
          def.stunTimer = 0.68;
          this.addFloat(def.x, def.y - 2.2, 'BIT ON FAKE!', '#35c47a', 0.9);
        }
      }
    }
    sfx.dribble();
  }

  releaseUserShot() {
    if (!this.shotMeter.active) return;
    const shooter = this.getEntity(this.shotMeter.playerId);
    const m = this.shotMeter;
    const heldMs = performance.now() - (m.pressTime || 0);
    m.active = false;
    this.shootHeld = false;
    if (!shooter || this.ball.holderId !== shooter.id) return;

    // Quick tap (<155ms) = Shot Fake or Pivot Drag on a drive!
    if (heldMs < 155 && !m.committedJump) {
      this.onTutorialEvent?.('shotFake');
      this.triggerShotFakeOrPivotDrag(shooter, m.wasDriving);
      return;
    }

    this.onTutorialEvent?.(m.shotType === 'dunk' || m.shotType === 'layup' || m.shotType === 'reverse_layup' ? 'dunk' : 'shoot');

    const val = m.value;
    let timingMod = 0;
    let label = 'GOOD';
    let color = '#e5a343';
    const inGreen = val >= m.greenStart && val <= m.greenEnd;
    if (inGreen) {
      timingMod = 0.34;
      label = 'GREEN!';
      color = '#35c47a';
      sfx.greenRelease();
      this.spawnBurst(shooter.x, shooter.y, '#35c47a', 12);
    } else if (Math.abs(val - (m.greenStart + m.greenEnd) / 2) <= 0.16) {
      timingMod = 0.06;
      label = val < m.greenStart ? 'SLIGHTLY EARLY' : 'SLIGHTLY LATE';
      color = '#e5b84b';
    } else {
      timingMod = -0.22;
      label = val < m.greenStart ? 'EARLY' : 'LATE';
      color = '#e35d56';
    }

    m.releaseFlash = 1.0;
    m.releaseLabel = label;
    m.releaseColor = color;
    const typeTag = m.shotType && m.shotType !== 'jumper' ? ` · ${m.shotType.replace('_', ' ').toUpperCase()}` : '';
    this.addFloat(shooter.x, shooter.y - 2.6, `${label}${typeTag}`, color, 1.05);

    this.launchShot(shooter, timingMod, inGreen, m.shotType || 'jumper');
  }

  launchShot(shooter, timingMod = 0, guaranteedBoost = false, shotType = 'jumper') {
    const atkRight = this.attackRight(shooter.side);
    const hx = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;
    const d = dist(shooter.x, shooter.y, hx, hy);
    const zone = classifyZone(shooter.x, shooter.y, atkRight);
    const isThree = zone === 'c3' || zone === 'ab3';
    const contest = this.getContestLevel(shooter);
    const line = this.session.box[shooter.side][shooter.id];
    const diffMod = this.difficulty === 'Rookie' ? 0.09 : this.difficulty === 'Pro' ? 0.02 : this.difficulty === 'All-Star' ? -0.02 : -0.06;
    const userBoost = shooter.side === this.userSide ? diffMod : -diffMod * 0.4;

    const attr = isThree ? shooter.player.attrs.three : zone === 'mid' ? shooter.player.attrs.mid : zone === 'paint' ? shooter.player.attrs.close : shooter.player.attrs.layup;
    let baseProb;
    if (isThree) baseProb = 0.19 + (attr / 100) * 0.30 + (zone === 'c3' ? 0.04 : 0);
    else if (zone === 'mid') baseProb = 0.25 + (attr / 100) * 0.28;
    else if (zone === 'paint') baseProb = 0.35 + (attr / 100) * 0.28;
    else baseProb = 0.52 + (attr / 100) * 0.28;

    // Shot-type bonuses, spacing & contest resistance
    const typeBonus = shotType === 'dunk' ? 0.14 : shotType === 'post_hook' ? 0.07 : shotType === 'floater' ? 0.04 : shotType === 'reverse_layup' ? 0.03 : 0;
    const creationResist = ((shooter.player.attrs.shotCreation ?? shooter.player.attrs.handle) - 65) * 0.002;
    const contestResist = ((shotType === 'fadeaway' || shotType === 'post_hook' || shotType === 'floater') ? 0.68 : 1.0) - clamp(creationResist, -0.08, 0.12);
    const spaceBonus = contest < 0.25 ? 0.055 : contest < 0.45 ? 0.015 : -0.025;
    const dkBonus = (shooter.driveKickBoostTimer || 0) > 0 ? 0.065 : 0;
    shooter.driveKickBoostTimer = 0;

    const defList = this.getTeamEntities(shooter.side === 'home' ? 'away' : 'home');
    const shooterLimbs = getEffectiveLimbs(shooter.player);

    // 4-Limb Biomechanics: inside vs. outside finishing hand, takeoff leg & step-back footwork!
    let limbFinishMod = 0;
    let limbBlockMult = 1.0;
    let rimBio = null;
    if (!isThree && d < 14) {
      rimBio = evaluateRimFinishBiomech(shooter, hx, hy, defList);
      shooter.activeShootHand = rimBio.finishHand;
      shooter.activeTakeoffLeg = rimBio.takeoffLeg;
      limbFinishMod += rimBio.finishBonus;
      limbBlockMult = rimBio.blockRiskMult;
      if (shooter.vz > 0) shooter.vz *= rimBio.vertScale;
    } else {
      shooter.activeShootHand = shooterLimbs.dominantHand;
      shooter.activeTakeoffLeg = shooterLimbs.jumpFoot;
      const isStepBack = shotType === 'fadeaway' || (Math.hypot(shooter.vx || 0, shooter.vy || 0) > 4.5);
      const footBio = evaluateDriveAndFootwork(shooter, shooter.vx || 0, shooter.vy || 0, isStepBack);
      limbFinishMod += footBio.stepBackShootMod;
      // Dominant shooting hand injury/wear drag on jumpers
      const domPen = shooterLimbs.dominantHand === 'left' ? shooterLimbs.leftHandPenalty : shooterLimbs.rightHandPenalty;
      if (domPen > 0) limbFinishMod -= domPen * 0.0022;
    }

    // Check closest contesting defender's high-hand positioning against shooter's release hand
    let contestDef = null;
    let contestDefD = 9.0;
    for (const df of defList) {
      const dd = dist(shooter.x, shooter.y, df.x, df.y);
      if (dd < contestDefD) { contestDefD = dd; contestDef = df; }
    }
    const defContestBio = evaluateDefensiveContestBiomech(contestDef, shooter, shooter.activeShootHand);
    if (contestDef) contestDef.activeContestHand = defContestBio.contestHand;

    // Reactive nearby AI defender leaps to contest/swat as the shooter rises!
    if (contestDef && contestDef.id !== this.controlledId && contestDef.z <= 0.1 && contestDefD < 5.4) {
      const contestChance = clamp(0.54 + ((contestDef.player.attrs.defIQ ?? 68) - 60) * 0.009 + (d < 9 ? 0.14 : 0), 0.38, 0.90);
      if (Math.random() < contestChance) {
        this.executeAIContestJump(contestDef, shooter);
      }
    }

    const fatigueMod = line ? (line.stamina - 85) * 0.0014 : 0;
    const contestPen = contest * 0.21 * contestResist * defContestBio.contestMult;
    let finalProb = clamp(baseProb + typeBonus + spaceBonus + dkBonus + limbFinishMod + timingMod + userBoost + fatigueMod - contestPen + (guaranteedBoost ? 0.18 : 0), 0.05, guaranteedBoost && contest < 0.7 ? 0.96 : 0.94);

    // Check close-range block (hooks, floaters & shielded outside-hand layups are harder to block; exposed inside hand spikes block odds!)
    let blockedBy = null;
    if (!isThree && d < 14 && shotType !== 'floater') {
      const blkMult = (shotType === 'post_hook' ? 0.55 : 1.0) * limbBlockMult;
      for (const def of defList) {
        if (dist(shooter.x, shooter.y, def.x, def.y) < 3.6 && def.z > 0.2) {
          const blkBase = def.z > 0.7 ? 0.16 : 0.10;
          if (Math.random() < (blkBase + (def.player.attrs.block / 100) * 0.16) * blkMult) {
            blockedBy = def;
            break;
          }
        }
      }
    }

    if (blockedBy) {
      const bLine = this.session.box[blockedBy.side][blockedBy.id];
      const isCloseGoaltendWhistle = (zone === 'ra' || zone === 'paint') && Math.random() < 0.14;
      const commitCleanBlock = (isOverturned = false) => {
        if (bLine) bLine.blk += 1;
        if (line) { line.fga += 1; line.zones[zone][1] += 1; }
        this.recordShotCoord(shooter, zone, false, 0);
        if (isOverturned) {
          this.addFloat(blockedBy.x, blockedBy.y - 2.4, 'OVERTURNED · CLEAN BLOCK!', '#35c47a', 1.45);
          this.logPlay(blockedBy.side, `OVERTURNED! ${blockedBy.player.name}'s rejection of ${shooter.player.lastName} was clean — ${blockedBy.side === 'home' ? this.session.homeTeam.abbr : this.session.awayTeam.abbr} ball!`, 'block');
          const spot = this.computeNBAInboundSpot('foul', blockedBy.x, blockedBy.y, blockedBy.side);
          this.setupPossession(blockedBy.side, false, spot);
          this.inboundTimer = 0.45;
        } else {
          // Physics-based block rejection: incoming shot velocity + blocker hand swing velocity
          const toHoopAng = Math.atan2(hy - shooter.y, hx - shooter.x);
          const inSpd = isThree ? 22 : 16;
          const swipeAng = Math.atan2(shooter.y - blockedBy.y, shooter.x - blockedBy.x) + (blockedBy.facing - toHoopAng) * 0.25;
          const swipeSpd = 15 + ((blockedBy.player.attrs.block ?? 70) / 100) * 9;
          const spin = computeNaturalBallSpin(Math.cos(toHoopAng) * inSpd, Math.sin(toHoopAng) * inSpd, 16, 0);
          this.launchLooseBall({
            x: (shooter.x + blockedBy.x) * 0.5,
            y: (shooter.y + blockedBy.y) * 0.5,
            z: 6.2 + (blockedBy.z || 0) * 0.5,
            vx: Math.cos(toHoopAng) * inSpd,
            vy: Math.sin(toHoopAng) * inSpd,
            vz: 9.5,
            wx: spin.wx, wy: spin.wy, wz: spin.wz,
            contact: {
              type: 'hard_swipe',
              nx: Math.cos(swipeAng),
              ny: Math.sin(swipeAng),
              nz: -0.15,
              hx: (blockedBy.vx || 0) * 0.45 + Math.cos(swipeAng) * swipeSpd,
              hy: (blockedBy.vy || 0) * 0.45 + Math.sin(swipeAng) * swipeSpd,
              hz: -4.2,
              hitOffset: rand(-0.45, 0.45),
              verticalOffset: 0.35,
              side: blockedBy.side,
              playerId: blockedBy.id,
              playerName: blockedBy.player.lastName,
            },
            pickupLock: 0.16,
            lastShooterSide: shooter.side,
            lastLooseFromSide: shooter.side,
            lastTouchedSide: blockedBy.side,
            lastTouchedBy: blockedBy.id,
          });
          this.addFloat(blockedBy.x, blockedBy.y - 2, 'BLOCKED!', '#e35d56', 1.25);
          sfx.rimClank();
          this.logPlay(blockedBy.side, `${blockedBy.player.name} rejects ${shooter.player.lastName}!`, 'block');
          const blkHeat = getSessionHeat(this.session);
          if (blkHeat >= 40) {
            this.stageConfrontationAnim(blockedBy, shooter, 'staredown');
            this.playCrowdTension(blkHeat);
          }
        }
      };
      if (isCloseGoaltendWhistle) {
        const gtTruth = Math.random() < 0.52 ? 'wrong' : Math.random() < 0.72 ? 'marginal' : 'correct';
        const gtPlay = buildChallengePrompt({
          kind: 'goaltend',
          affectedSide: blockedBy.side,
          callLabel: 'Goaltending Violation',
          description: `Goaltending called on ${blockedBy.player.name}'s rim contest of ${shooter.player.lastName} (+2 PTS).`,
          truth: gtTruth,
          player: blockedBy.player,
          official: this.session.crew?.members?.[0] || null,
          quarter: this.session.quarter,
          clock: Math.floor(this.liveQuarterClock),
          scoreDiff: this.session.homeScore - this.session.awayScore,
        });
        this.offerLiveChallenge(
          gtPlay,
          () => commitCleanBlock(true),
          () => {
            if (line) {
              line.fga += 1; line.fgm += 1; line.pts += 2;
              line.zones[zone][0] += 1; line.zones[zone][1] += 1;
            }
            this.awardLivePoints(shooter.side, 2);
            this.recordShotCoord(shooter, zone, true, 2);
            this.addFloat(blockedBy.x, blockedBy.y - 2.4, 'GOALTENDING! +2', '#e5a343', 1.4);
            this.logPlay(shooter.side, `GOALTENDING! ${blockedBy.player.name} caught the shot on the way down — 2 pts for ${shooter.player.name}!`, 'make2');
            const spot = this.computeNBAInboundSpot('made_basket', hx, hy, blockedBy.side);
            this.setupPossession(blockedBy.side, false, spot);
            this.inboundTimer = 0.45;
          },
        );
        return;
      }
      commitCleanBlock(false);
      return;
    }

    const closestDef = [...defList].sort((a, b) => dist(shooter.x, shooter.y, a.x, a.y) - dist(shooter.x, shooter.y, b.x, b.y))[0];
    const isRimShot = zone === 'ra' || zone === 'paint';
    const defSideKey = shooter.side === 'home' ? 'away' : 'home';
    const offStanceId = this.session.stances?.[shooter.side] || 'normal';
    const defStanceId = this.session.stances?.[defSideKey] || 'normal';
    const offStance = getStanceDef(offStanceId);
    const defStance = getStanceDef(defStanceId);
    const liveHeat = getSessionHeat(this.session);

    // Chippiness, stance, live poise/rattled swing & organic NBA run momentum (modulated by Resilience — no cheesy screen shake!)
    const chipMod = getChippinessShootMod(shooter.player, liveHeat, defStanceId);
    const poiseEntry = this.teamPoiseMod?.[shooter.side];
    const teamPoiseShift = (poiseEntry && poiseEntry.timer > 0) ? poiseEntry.val : 0;
    const rattledShift = (shooter.rattledTimer || 0) > 0 ? -0.028 : 0;
    let momentumMod = 0;
    const runPts = this.tactics?.activeRunPts || 0;
    if (runPts >= 6) {
      if (this.tactics.activeRunSide === shooter.side) {
        momentumMod = Math.min(0.045, 0.02 + (runPts - 6) * 0.005); // Team on a run plays loose & rhythmic
      } else {
        const res = ensurePlayerPersonality(shooter.player).resilience ?? 65;
        // High-resilience veterans stay calm and lock in; low-resilience players tighten up slightly under a big run
        if (res < 66) momentumMod = -clamp((66 - res) * 0.0014, 0, 0.035);
      }
    }
    finalProb = clamp(finalProb + chipMod + momentumMod + teamPoiseShift + rattledShift - (defStance.defMod || 0) + (offStance.shootPoise || 0), 0.12, 0.92);

    const drawAttr = shooter.player.attrs.drawFoul ?? 60;
    const discAttr = closestDef?.player.attrs.defDiscipline ?? closestDef?.player.attrs.defIQ ?? 60;
    const foulBase = isThree ? 0.025 : isRimShot ? 0.165 : 0.065;
    const shotFoulProb = contest >= 0.32
      ? clamp(foulBase * (0.65 + contest * 0.6) + (drawAttr - 60) * 0.0012 - (discAttr - 60) * 0.001 + (defStance.foulMod || 0), 0.015, 0.38)
      : 0;
    const trueShotFoul = closestDef && Math.random() < shotFoulProb;
    const offWorkEdge = this.session.refWorkBonus?.[shooter.side] || 0;
    const defWorkEdge = this.session.refWorkBonus?.[defSideKey] || 0;
    const netWorkEdge = clamp(offWorkEdge - defWorkEdge, -1, 1);
    const shouldCheckRef = closestDef && (trueShotFoul || (contest >= 0.45 && Math.random() < 0.12));
    const refShotEval = shouldCheckRef
      ? evaluateContactCall({
          crew: this.session.crew,
          refMap: this.session.refMap,
          isTrueFoul: !!trueShotFoul,
          offPlayer: shooter.player,
          defPlayer: closestDef.player,
          offSide: shooter.side,
          quarter: this.session.quarter,
          clock: this.liveQuarterClock,
          scoreDiff: this.session.homeScore - this.session.awayScore,
          crowdNoise: this.session.gameType === 'playoff' ? 0.95 : 0.65,
          refWorkEdge: netWorkEdge,
        })
      : { called: false };
    if (shouldCheckRef && this.session.refWorkBonus) {
      if (offWorkEdge !== 0) this.session.refWorkBonus[shooter.side] = 0;
      if (defWorkEdge !== 0) this.session.refWorkBonus[defSideKey] = 0;
    }

    if (!refShotEval.called && refShotEval.isMissed && closestDef) {
      this.addFloat(shooter.x, shooter.y - 2.4, 'NO-CALL!', '#f59e0b', 1.0);
      this.playCrowdTension(Math.max(liveHeat, 44));
      this.openReactionPrompt({
        side: shooter.side,
        actor: shooter,
        opp: closestDef,
        trigger: 'missed_call',
        callLabel: 'NO-CALL ON CONTACT',
        callQuality: 'bad',
        official: refShotEval.official,
      });
    }

    if (closestDef && refShotEval.called) {
      const defPressuring = closestDef.isDefStance || Math.hypot(closestDef.vx, closestDef.vy) > 6.5 || (closestDef.id === this.controlledId && (this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')));
      const defTemp = ensurePlayerPersonality(closestDef.player).temperament;
      const hardFoulChance = clamp((isRimShot ? (defPressuring ? 0.40 : 0.20) : 0.06) + (defStance.hardFoulBonus || 0) + (liveHeat >= 60 ? 0.08 : 0), 0.04, 0.72);
      const isHardFoul = Math.random() < hardFoulChance;
      const andOneMult = isHardFoul ? 0.10 : 0.62;
      const madeAndOne = Math.random() < finalProb * andOneMult;
      const heatFlagMult = liveHeat >= 80 ? 2.1 : liveHeat >= 60 ? 1.45 : 0.75;
      const isFlagrant = !madeAndOne && isHardFoul && Math.random() < clamp((0.045 + Math.max(0, defTemp - 55) * 0.0013) * heatFlagMult + (defStanceId === 'message' ? 0.04 : 0), 0.012, 0.20);
      const isFlagrant2 = isFlagrant && Math.random() < clamp((0.12 + Math.max(0, defTemp - 65) * 0.0065) * (liveHeat >= 80 ? 1.85 : liveHeat >= 60 ? 1.15 : 0.55), 0.06, 0.42);
      const foulType = isFlagrant2 ? 'flagrant2' : isFlagrant ? 'flagrant1' : (isHardFoul ? 'hard' : (isRimShot && Math.random() < 0.38 ? 'blocking' : 'shooting'));
      const ftsCount = isThree ? 3 : 2;
      const defLine = this.session.box[closestDef.side]?.[closestDef.id];

      const commitShotFoul = () => {
        if (isHardFoul) {
          shooter.turbo = Math.max(0, shooter.turbo - 14);
          closestDef.turbo = Math.max(0, closestDef.turbo - 14);
          closestDef.stunTimer = Math.max(closestDef.stunTimer || 0, 0.50);
          if (line) line.hotStreak = Math.min(0, (line.hotStreak || 0) - 1);
          bumpSessionHeat(this.session, 6.5);
        } else {
          closestDef.turbo = Math.min(100, closestDef.turbo + 4);
        }
        if (madeAndOne) {
          const pts = isThree ? 3 : 2;
          if (line) {
            line.fga += 1; line.fgm += 1; line.pts += pts;
            line.andOnes = (line.andOnes || 0) + 1;
            line.zones[zone][0] += 1; line.zones[zone][1] += 1;
            if (isThree) { line.tpa += 1; line.tpm += 1; }
            if (shotType === 'dunk') line.dunks = (line.dunks || 0) + 1;
          }
          this.awardLivePoints(shooter.side, pts);
          this.recordShotCoord(shooter, zone, true, pts);
          this.callFoul(closestDef, shooter, 'and1', { fts: 1, hardFoul: isHardFoul, official: refShotEval.official, isPhantom: !!refShotEval.isPhantom });
          return;
        }
        this.callFoul(closestDef, shooter, foulType, { fts: ftsCount, hardFoul: isHardFoul, official: refShotEval.official, isPhantom: !!refShotEval.isPhantom });
      };

      // Realistic close shooting/blocking foul challenge window (never on flagrants; not obvious!)
      const foulTruth = refShotEval.isPhantom
        ? 'wrong'
        : (contest < 0.72 && Math.random() < 0.56 ? 'marginal' : 'correct');
      const offerProb = foulTruth === 'wrong' ? 0.85 : foulTruth === 'marginal' ? 0.42 : 0.16;
      const highStakes = (defLine?.pf || 0) >= 3 || (this.session.quarter >= 3 && Math.abs(this.session.homeScore - this.session.awayScore) <= 10) || isThree;
      if (!isFlagrant && canTeamChallenge(this.session, closestDef.side) && (foulTruth === 'wrong' || highStakes || Math.random() < 0.55) && Math.random() < offerProb) {
        const callLabel = madeAndOne
          ? 'And-One Shooting Foul'
          : (foulType === 'blocking' ? 'Blocking Foul' : isThree ? '3PT Shooting Foul' : 'Shooting Foul');
        const desc = madeAndOne
          ? `${callLabel} on ${closestDef.player.name} against ${shooter.player.lastName} (basket + 1 FT).`
          : `${callLabel} on ${closestDef.player.name} contesting ${shooter.player.lastName} (${ftsCount} FTs).`;
        const play = buildChallengePrompt({
          kind: 'foul',
          affectedSide: closestDef.side,
          callLabel,
          description: desc,
          truth: foulTruth,
          player: closestDef.player,
          official: refShotEval.official,
          quarter: this.session.quarter,
          clock: Math.floor(this.liveQuarterClock),
          scoreDiff: this.session.homeScore - this.session.awayScore,
          meta: { fts: madeAndOne ? 1 : ftsCount, foulerPf: (defLine?.pf || 0) + 1 },
        });
        this.offerLiveChallenge(
          play,
          () => {
            if (madeAndOne) {
              // NBA Rule: On overturned And-1 foul, the made basket STILL COUNTS; foul & bonus FT wiped!
              const pts = isThree ? 3 : 2;
              if (line) {
                line.fga += 1; line.fgm += 1; line.pts += pts;
                line.zones[zone][0] += 1; line.zones[zone][1] += 1;
                if (isThree) { line.tpa += 1; line.tpm += 1; }
                if (shotType === 'dunk') line.dunks = (line.dunks || 0) + 1;
              }
              this.awardLivePoints(shooter.side, pts);
              this.recordShotCoord(shooter, zone, true, pts);
              this.addFloat(closestDef.x, closestDef.y - 2.4, 'OVERTURNED · NO FOUL (BASKET GOOD)', '#35c47a', 1.5);
              const spot = this.computeNBAInboundSpot('made_basket', hx, hy, closestDef.side);
              this.setupPossession(closestDef.side, false, spot);
              this.inboundTimer = 0.45;
            } else {
              // Overturned shooting foul: no foul, no FTs, clean contest -> defense ball!
              if (line) { line.fga += 1; line.zones[zone][1] += 1; if (isThree) line.tpa += 1; }
              this.recordShotCoord(shooter, zone, false, 0);
              this.addFloat(closestDef.x, closestDef.y - 2.4, 'OVERTURNED · CLEAN CONTEST!', '#35c47a', 1.45);
              const spot = this.computeNBAInboundSpot('foul', closestDef.x, closestDef.y, closestDef.side);
              this.setupPossession(closestDef.side, false, spot);
              this.inboundTimer = 0.45;
            }
          },
          commitShotFoul,
        );
        return;
      }

      commitShotFoul();
      return;
    }

    const made = Math.random() < finalProb;
    const isRimFinish = shotType === 'dunk' || shotType === 'layup' || shotType === 'reverse_layup';
    const dur = shotType === 'dunk'
      ? clamp(0.24 + d * 0.015, 0.22, 0.40)
      : isRimFinish
        ? clamp(0.34 + d * 0.018, 0.30, 0.54)
        : clamp(0.46 + d * 0.022, 0.44, 0.96);

    // Square shooter toward rim, elevate into a real jump shot / layup / dunk, and hold follow-through!
    shooter.facing = Math.atan2(hy - shooter.y, hx - shooter.x);
    shooter.anim = {
      type: shotType || 'jumper',
      timer: isRimFinish ? 0.54 : 0.62,
      duration: isRimFinish ? 0.54 : 0.62,
      startFacing: shooter.facing,
    };
    const vertBoost = ((shooter.player.attrs.vert ?? 72) - 60) * 0.06;
    if (shooter.z < 0.4) {
      shooter.z = 0.25;
      shooter.vz = shotType === 'dunk' ? (13.8 + vertBoost) : isRimFinish ? (11.8 + vertBoost * 0.8) : (9.8 + vertBoost * 0.55);
    }
    // Reactive nearby AI defender leaps to contest the release!
    if (closestDef && closestDef.id !== this.controlledId && closestDef.z <= 0.1 && dist(closestDef.x, closestDef.y, shooter.x, shooter.y) < 5.6) {
      if (Math.random() < clamp(0.55 + ((closestDef.player.attrs.defIQ ?? 68) - 60) * 0.008, 0.35, 0.88)) {
        this.executeAIContestJump(closestDef, shooter);
      }
    }

    this.ball.state = 'shot';
    this.ball.holderId = null;
    this.ball.shotInfo = {
      shooterId: shooter.id,
      side: shooter.side,
      defenderId: closestDef?.id || null,
      contest,
      passerId: this.assistTimer > 0 && this.lastPasserId !== shooter.id ? this.lastPasserId : null,
      startX: shooter.x,
      startY: shooter.y,
      targetX: hx + (made ? 0 : rand(-1.4, 1.4)),
      targetY: hy + (made ? 0 : rand(-1.5, 1.5)),
      t: 0,
      dur,
      made,
      zone,
      isThree,
      shotType,
      atkRight,
    };
    this.ball.trail = [];
    this.screenActive = null;
  }

  recordShotCoord(shooter, zone, made, pts) {
    const hc = toHalfCourtCoords(shooter.x, shooter.y, this.attackRight(shooter.side));
    this.session.shots.push({
      side: shooter.side,
      playerId: shooter.id,
      x: hc.x,
      y: hc.y,
      made,
      zone,
      q: this.session.quarter,
      pts,
    });
  }

  resolveShot(info) {
    const shooter = this.getEntity(info.shooterId);
    const line = this.session.box[info.side]?.[info.shooterId];
    const hx = info.atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;

    const isRim = info.zone === 'ra' || info.zone === 'paint';
    const defSide = info.side === 'home' ? 'away' : 'home';
    const dLine = info.defenderId ? this.session.box[defSide]?.[info.defenderId] : null;
    if (line) {
      line.fga += 1;
      line.zones[info.zone][1] += 1;
      if (info.isThree) line.tpa += 1;
    }
    if (info.passerId && this.session.box[info.side]?.[info.passerId]) {
      const pLine = this.session.box[info.side][info.passerId];
      pLine.potentialAst = (pLine.potentialAst || 0) + 1;
    }
    if (dLine) {
      dLine.defFga = (dLine.defFga || 0) + 1;
      if (isRim) dLine.defRimFga = (dLine.defRimFga || 0) + 1;
      if (info.isThree) dLine.def3Fga = (dLine.def3Fga || 0) + 1;
      if ((info.contest || 0) >= 0.3) dLine.contestedShots = (dLine.contestedShots || 0) + 1;
    }

    if (info.made) {
      const pts = info.isThree ? 3 : 2;
      if (line) {
        line.fgm += 1;
        line.pts += pts;
        line.zones[info.zone][0] += 1;
        if (info.isThree) line.tpm += 1;
        if (info.shotType === 'dunk') line.dunks = (line.dunks || 0) + 1;
        line.hotStreak = Math.max(1, line.hotStreak + 1);
      }
      if (dLine) {
        dLine.defFgm = (dLine.defFgm || 0) + 1;
        if (isRim) dLine.defRimFgm = (dLine.defRimFgm || 0) + 1;
        if (info.isThree) dLine.def3Fgm = (dLine.def3Fgm || 0) + 1;
      }
      if (info.passerId && this.session.box[info.side]?.[info.passerId]) {
        this.session.box[info.side][info.passerId].ast += 1;
      }
      const qIdx = this.session.quarter - 1;
      if (info.side === 'home') {
        this.session.homeScore += pts;
        this.session.quarterScores.home[qIdx] = (this.session.quarterScores.home[qIdx] || 0) + pts;
      } else {
        this.session.awayScore += pts;
        this.session.quarterScores.away[qIdx] = (this.session.quarterScores.away[qIdx] || 0) + pts;
      }
      // Plus/minus
      const oppSide = info.side === 'home' ? 'away' : 'home';
      this.session.onCourt[info.side].forEach(id => { if (this.session.box[info.side][id]) this.session.box[info.side][id].plusMinus += pts; });
      this.session.onCourt[oppSide].forEach(id => { if (this.session.box[oppSide][id]) this.session.box[oppSide][id].plusMinus -= pts; });

      this.netWave[info.atkRight ? 'right' : 'left'] = 1.0;
      this.recordScoringRun(info.side, pts);
      sfx.swish();
      if (info.isThree || info.zone === 'ra') sfx.crowdCheer(info.isThree ? 0.85 : 0.55);
      this.spawnBurst(hx, hy, info.isThree ? '#e5a343' : '#35c47a', info.isThree ? 22 : 12);
      this.addFloat(hx, hy - 3, info.isThree ? 'SPLASH! +3' : 'BUCKET! +2', info.isThree ? '#e5a343' : '#35c47a', 1.35);

      if (shooter) {
        this.recordShotCoord(shooter, info.zone, true, pts);
        this.logPlay(info.side, `${shooter.player.name} ${info.isThree ? 'drains the three!' : 'scores!'}${info.passerId ? ` (ast ${this.session.pMap[info.passerId]?.lastName})` : ''}`, info.isThree ? 'make3' : 'make2');
        const offSt = getStanceDef(this.session.stances?.[info.side] || 'normal');
        const defSt = getStanceDef(this.session.stances?.[oppSide] || 'normal');
        if ((offSt.heatPerPoss || 0) + (defSt.heatPerPoss || 0) > 0.05) bumpSessionHeat(this.session, (offSt.heatPerPoss || 0) + (defSt.heatPerPoss || 0));
        bumpSessionHeat(this.session, 0, (offSt.coolBonus || 0) + (defSt.coolBonus || 0));
        const leadNow = info.side === 'home' ? (this.session.homeScore - this.session.awayScore) : (this.session.awayScore - this.session.homeScore);
        if (info.shotType === 'dunk' && (info.contest || 0) >= 0.35) {
          bumpSessionHeat(this.session, 6);
          this.addFloat(shooter.x, shooter.y - 4.2, 'POSTER DUNK! +HEAT', '#f97316', 1.35);
          const defEnt = info.defenderId ? this.getEntity(info.defenderId) : null;
          const postHeat = getSessionHeat(this.session);
          if (defEnt && postHeat >= 40) {
            this.stageConfrontationAnim(shooter, defEnt, 'staredown');
            this.playCrowdTension(postHeat);
          }
          if (defEnt) this.maybeTriggerLiveEscalation('poster_dunk', shooter, defEnt);
        } else if (this.session.quarter >= 4 && leadNow >= 18 && (info.shotType === 'dunk' || info.isThree) && Math.random() < 0.35) {
          bumpSessionHeat(this.session, 7);
          this.addFloat(shooter.x, shooter.y - 4.2, 'SHOWBOATING! +HEAT', '#f97316', 1.35);
          const defEnt = info.defenderId ? this.getEntity(info.defenderId) : null;
          const showHeat = getSessionHeat(this.session);
          if (defEnt && showHeat >= 40) {
            this.stageConfrontationAnim(defEnt, shooter, showHeat >= 60 ? 'shove' : 'staredown');
            this.playCrowdTension(showHeat);
          }
          if (defEnt) this.maybeTriggerLiveEscalation('showboat', defEnt, shooter);
        } else if (getSessionHeat(this.session) >= 46) {
          const allOn = this.entities.map(en => en.player);
          const calm = maybeVeteranCalmDown(allOn, getSessionHeat(this.session));
          if (calm) {
            bumpSessionHeat(this.session, -calm.coolAmount);
            this.logPlay(info.side, `Veteran leader ${calm.leader.name} calms tempers on the floor.`, 'coach');
          }
        }
      }

      // Immediate baseline inbound with no cutscene pause
      this.ball.shotInfo = null;
      this.setupPossession(oppSide, false, this.computeNBAInboundSpot('made_basket', hx, hy, oppSide));
      this.inboundTimer = 0.42;
    } else {
      if (line) line.hotStreak = Math.min(-1, line.hotStreak - 1);
      sfx.rimClank();
      if (shooter) {
        this.recordShotCoord(shooter, info.zone, false, 0);
        this.logPlay(info.side, `${shooter.player.lastName} misses the ${info.isThree ? 'three' : 'shot'}.`, 'miss');
      }
      // True 3D rim / backboard physics carom using incoming shot velocity & shooter backspin!
      this.ball.shotInfo = null;
      const dxShot = hx - info.startX;
      const dyShot = hy - info.startY;
      const dur = Math.max(0.35, info.dur || 0.72);
      const inVx = dxShot / dur;
      const inVy = dyShot / dur;
      const peak = info.isThree ? 18.5 : 13.0;
      const inVz = -Math.max(10, (peak * Math.PI) / dur * 0.48); // descending entry velocity into rim
      const shotAng = Math.atan2(dyShot, dxShot);
      // Slight miss offset onto front, back, or side iron so long 3s naturally carom farther!
      const rimHitAng = shotAng + (Math.random() < 0.55 ? Math.PI : 0) + rand(-1.05, 1.05);
      const rimR = this.physicsCfg.hoopRadius ?? 0.75;
      const rx = hx + Math.cos(rimHitAng) * (rimR + 0.16);
      const ry = hy + Math.sin(rimHitAng) * (rimR + 0.16);
      const spin = computeNaturalBallSpin(inVx, inVy, info.isThree ? 22 : 16, rand(-3.5, 3.5));

      this.launchLooseBall({
        x: rx,
        y: ry,
        z: (this.physicsCfg.rimHeight ?? 10.0) + 0.28,
        vx: inVx * 0.72,
        vy: inVy * 0.72,
        vz: inVz,
        wx: spin.wx,
        wy: spin.wy,
        wz: spin.wz,
        pickupLock: 0.12,
        lastShooterSide: info.side,
        lastTouchedSide: info.side,
        lastTouchedBy: shooter?.id || null,
        runInitialHoopCollision: true,
      });
    }
    this.emitHUD();
  }

  triggerUserPass() {
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (!holder || holder.side !== this.userSide || this.ball.state !== 'held') return;
    const mine = this.getTeamEntities(this.userSide).filter(e => e.id !== holder.id);
    if (!mine.length) return;

    // Determine aim direction from movement keys or left touch stick (camera-relative)
    let rawX = this.touchMove?.x || 0, rawY = this.touchMove?.y || 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawX += 1;
    const worldAim = this.screenDirToWorld(rawX, rawY);
    const ax = worldAim.x, ay = worldAim.y;
    const hasDir = Math.hypot(ax, ay) > 0.1;
    const len = hasDir ? Math.hypot(ax, ay) : 1;
    const dx = hasDir ? ax / len : Math.cos(holder.facing);
    const dy = hasDir ? ay / len : Math.sin(holder.facing);

    let best = mine[0], bestScore = -999;
    for (const tm of mine) {
      const tx = tm.x - holder.x, ty = tm.y - holder.y;
      const d = Math.hypot(tx, ty) + 0.01;
      const dot = (tx / d) * dx + (ty / d) * dy;
      const openness = this.getContestLevel(tm);
      const score = (hasDir ? dot * 3.0 : dot * 1.1) - openness * 0.9 - d * 0.015;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    this.onTutorialEvent?.('pass');
    this.passBall(holder, best);
  }

  passBall(from, to, isInbound = false) {
    if (!from || !to || from.id === to.id) return;
    const atkR = this.attackRight(from.side);
    const hx = atkR ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const fromPaint = dist(from.x, from.y, hx, COURT_DIMS.HOOP_Y) < 16.5;
    const toPerim = isThreePointSpot(to.x, to.y, atkR) || dist(to.x, to.y, hx, COURT_DIMS.HOOP_Y) >= 18.5;
    const opps = this.getTeamEntities(from.side === 'home' ? 'away' : 'home');
    const passBio = isInbound
      ? { passHand: from.dribbleHand || 'right', deflectRiskMult: 1.0, speedMult: 1.0 }
      : evaluatePassLimbAngle(from, to, opps);
    from.activePassHand = passBio.passHand;
    from.facing = Math.atan2(to.y - from.y, to.x - from.x);
    from.anim = { type: 'pass', timer: 0.28, duration: 0.28, startFacing: from.facing };
    this.ball.state = 'pass';
    this.ball.holderId = null;
    this.ball.passFromId = from.id;
    this.ball.passTargetId = to.id;
    this.ball.passDist = dist(from.x, from.y, to.x, to.y);
    this.ball.passHand = passBio.passHand;
    this.ball.passDeflectMult = passBio.deflectRiskMult;
    this.ball.passSpeedMult = passBio.speedMult;
    this.ball.isDriveAndKick = !isInbound && fromPaint && toPerim;
    this.ball.isInboundPass = !!isInbound;
    this.ball.passCheckedIds = new Set();
    this.lastPasserId = from.id;
    this.assistTimer = 3.2;
    if (!isInbound && this.tactics) {
      this.tactics.passesThisPoss = (this.tactics.passesThisPoss || 0) + 1;
    }
    to.catchShootTimer = isInbound ? 0 : 1.25;
    to.holdTimer = 0;
    to.driveCommitTimer = 0;
    this.shotMeter.active = false;
    sfx.pass();
  }

  triggerScreen() {
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (!holder || holder.side !== this.userSide) return;
    const bigs = this.getTeamEntities(this.userSide)
      .filter(e => e.id !== holder.id)
      .sort((a, b) => ((b.player.attrs.screenSetting ?? b.player.attrs.strength) * 0.65 + b.player.attrs.strength * 0.35)
        - ((a.player.attrs.screenSetting ?? a.player.attrs.strength) * 0.65 + a.player.attrs.strength * 0.35));
    if (!bigs.length) return;
    const screener = bigs[0];
    const atkRight = this.attackRight(holder.side);
    const scrSet = screener.player.attrs.screenSetting ?? screener.player.attrs.strength ?? 65;
    const tightnessDist = clamp(4.8 - ((scrSet - 40) / 60) * 1.7, 3.0, 4.9);
    const isRescreen = !!(this.screenActive && this.screenActive.screenerId === screener.id);
    const flipSide = isRescreen ? -(this.screenActive.flipSide || 1) : (holder.y > 25 ? -1 : 1);
    const popOut = (screener.player.tendencies?.pickAndPop ?? 30) >= 52;
    this.screenActive = {
      screenerId: screener.id,
      x: clamp(holder.x + (atkRight ? tightnessDist * 0.85 : -tightnessDist * 0.85), 3, L - 3),
      y: clamp(holder.y + flipSide * tightnessDist * 0.82, 3, W - 3),
      timer: 4.5,
      rolled: false,
      popOut,
      flipSide,
      tightness: scrSet,
    };
    this.onTutorialEvent?.('screen');
    this.addFloat(screener.x, screener.y - 2, isRescreen ? 'RESCREEN!' : (popOut ? 'SCREEN & POP!' : 'SCREEN & ROLL!'), '#e5a343', 1.0);
  }

  triggerCrossover(moveType = null) {
    const e = this.getEntity(this.controlledId);
    if (!e || (e.anim && e.anim.timer > 0.05)) return;
    const limbs = getEffectiveLimbs(e.player);
    ensureEntityDribbleState(e, limbs.dominantHand);
    const hasBall = this.ball.state === 'held' && this.ball.holderId === e.id;
    const atkRight = this.attackRight(e.side);

    // Real NBA Rule: Once you pick up your dribble, you CANNOT start dribbling again!
    if (hasBall && e.dribbleState === 'picked_up') {
      if (!e.deadDribbleJabUsed && !e.isPosting) {
        // First flick while dead-dribble performs a legal Pivot Jab fake without bouncing the ball
        e.deadDribbleJabUsed = true;
        e.anim = { type: 'pivot_drag', timer: 0.36, duration: 0.36, fromHand: e.dribbleHand || 'right', dir: e.pivotFoot === 'left' ? 1 : -1, startFacing: e.facing };
        this.addFloat(e.x, e.y - 2.3, 'PIVOT JAB (DEAD DRIBBLE)', '#e5a343', 0.95);
        return;
      }
      // Trying to bounce/dribble again after picking up the dribble -> real DOUBLE DRIBBLE violation!
      this.callViolation(e, 'DOUBLE DRIBBLE!', `DOUBLE DRIBBLE on ${e.player.name} — tried to dribble after pickup!`);
      return;
    }

    // Starting a dribble move from Triple Threat legally initiates a live dribble!
    if (hasBall && e.dribbleState === 'triple_threat') {
      e.dribbleState = 'live';
    }

    // Post-up footwork & moves when holding Post-Up
    if (e.isPosting && hasBall) {
      if (e.turbo < 10) return;
      e.turbo = Math.max(0, e.turbo - 10);
      this.onTutorialEvent?.('crossover');
      const postMoves = ['drop_step', 'post_spin', 'shimmy'];
      const pMove = (moveType && postMoves.includes(moveType))
        ? moveType
        : postMoves[(e.slot + Math.floor(performance.now() / 220)) % postMoves.length];
      const latDir = e.y > 25 ? -1 : 1;
      const dur = pMove === 'post_spin' ? 0.44 : 0.38;
      const prevHand = e.dribbleHand || 'right';
      const footBio = evaluateDriveAndFootwork(e, atkRight ? 1 : -1, latDir, false);
      e.activePushLeg = footBio.pushLeg;
      if (pMove === 'drop_step') {
        e.dribbleHand = (atkRight ? latDir < 0 : latDir > 0) ? 'left' : 'right';
        e.vx += (atkRight ? 1 : -1) * 14 * footBio.speedMult;
        e.vy += latDir * 9 * footBio.speedMult;
        this.addFloat(e.x, e.y - 2.2, `DROP STEP (${e.dribbleHand.toUpperCase()})!`, '#e5a343', 0.9);
      } else if (pMove === 'post_spin') {
        e.dribbleHand = e.dribbleHand === 'left' ? 'right' : 'left';
        e.vx += (atkRight ? 1 : -1) * 15 * footBio.speedMult;
        e.vy += latDir * 11 * footBio.speedMult;
        this.addFloat(e.x, e.y - 2.2, 'POST SPIN!', '#4ea5d9', 0.9);
      } else {
        this.addFloat(e.x, e.y - 2.2, 'SHIMMY!', '#35c47a', 0.85);
      }
      e.anim = {
        type: pMove === 'post_spin' ? 'spin' : pMove === 'drop_step' ? 'crossover' : 'behind_back',
        timer: dur,
        duration: dur,
        fromHand: prevHand,
        toHand: e.dribbleHand,
        dir: latDir,
        startFacing: e.facing,
      };

      const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
      for (const d of opps) {
        if (dist(e.x, e.y, d.x, d.y) < 4.4) {
          if (pMove === 'shimmy' && Math.random() < 0.65) {
            d.z = 0.5; d.vz = 9.5;
            d.stunTimer = 0.65;
            this.addFloat(d.x, d.y - 2, 'BIT ON FAKE!', '#35c47a', 0.85);
          } else if (Math.random() < 0.45 + (e.player.attrs.strength - d.player.attrs.strength) * 0.008) {
            d.stunTimer = 0.58;
            this.addFloat(d.x, d.y - 2, 'SEALED!', '#4ea5d9', 0.8);
          }
        }
      }
      sfx.dribble();
      return;
    }

    // Select one of the 9 real dribble moves (Flowing vs. Pace-Change/Plant)
    const fallbackCycle = ['crossover', 'between_legs', 'behind_back', 'spin', 'in_and_out', 'hesitation', 'snatch_back', 'stutter_step', 'shammgod'];
    let moveId;
    if (moveType && DRIBBLE_MOVES[moveType]) {
      moveId = moveType;
    } else {
      const idx = (e._moveCycleIdx || 0) % fallbackCycle.length;
      e._moveCycleIdx = idx + 1;
      moveId = fallbackCycle[idx];
    }
    const moveSpec = DRIBBLE_MOVES[moveId];

    if (e.turbo < Math.max(4, moveSpec.turboCost - 3)) return;
    e.turbo = Math.max(0, e.turbo - moveSpec.turboCost);
    this.onTutorialEvent?.('crossover');

    // Find closest on-ball defender for the skill-based 1v1 dribble battle
    const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
    let primaryDef = null;
    let bestDefD = 6.2;
    for (const d of opps) {
      const dd = dist(e.x, e.y, d.x, d.y);
      if (dd < bestDefD) { bestDefD = dd; primaryDef = d; }
    }

    const eLine = this.session.box[e.side]?.[e.id];
    const battle = resolveDribbleBattle({
      offEntity: e,
      defEntity: primaryDef,
      moveId,
      nowMs: performance.now(),
      boxStamina: eLine?.stamina ?? 90,
      courtW: W,
    });

    const fromHand = battle.fromHand;
    e.dribbleHand = battle.toHand;
    const dur = moveSpec.duration * clamp(e.dribbleHeightFactor || 1.0, 0.88, 1.14);
    const latSign = e.dribbleHand === 'left' ? -1 : 1; // relative to player facing
    const baseFacing = e.facing ?? (atkRight ? 0 : Math.PI);
    e.anim = {
      type: moveId,
      category: moveSpec.category,
      timer: dur,
      duration: dur,
      fromHand,
      toHand: e.dribbleHand,
      dir: latSign,
      outcome: battle.outcome,
      startFacing: baseFacing,
    };

    // Apply Flow (keeps moving) vs. Plant (slows / brakes / plants) kinetics!
    const fx = Math.cos(e.facing || (atkRight ? 0 : Math.PI));
    const fy = Math.sin(e.facing || (atkRight ? 0 : Math.PI));
    const rx = -Math.sin(e.facing || (atkRight ? 0 : Math.PI));
    const ry = Math.cos(e.facing || (atkRight ? 0 : Math.PI));
    const footBio = evaluateDriveAndFootwork(e, fx + rx * latSign * 0.6, fy + ry * latSign * 0.6, moveId === 'snatch_back');
    e.activePushLeg = footBio.pushLeg;

    const kScale = footBio.speedMult * battle.burstScale;
    e.vx *= moveSpec.keepSpeedMult;
    e.vy *= moveSpec.keepSpeedMult;
    e.vx += fx * moveSpec.forwardBurst * kScale + rx * (latSign * moveSpec.lateralBurst * kScale);
    e.vy += fy * moveSpec.forwardBurst * kScale + ry * (latSign * moveSpec.lateralBurst * kScale);

    if (eLine) eLine.drives = (eLine.drives || 0) + 1;
    if (primaryDef) {
      const dLine = this.session.box[primaryDef.side]?.[primaryDef.id];
      if (dLine) dLine.poaMatchups = (dLine.poaMatchups || 0) + 1;
    }

    // Resolve all 4 outcomes: clean_win | small_win | neutral | turnover
    if (battle.outcome === 'clean_win') {
      if (primaryDef) {
        primaryDef.stunTimer = Math.max(primaryDef.stunTimer || 0, battle.defenderStun);
        const dLine = this.session.box[primaryDef.side]?.[primaryDef.id];
        if (eLine) eLine.blowBys = (eLine.blowBys || 0) + 1;
        if (dLine) dLine.blowByAllowed = (dLine.blowByAllowed || 0) + 1;
      }
      const winLabel = battle.cleanComboWindow
        ? `COMBO ${moveSpec.callout}`
        : moveId === 'shammgod'
          ? 'SHAMMGOD!!'
          : moveSpec.category === 'plant'
            ? `${moveSpec.callout} FROZEN!`
            : `${moveSpec.callout} ANKLES!`;
      this.addFloat(primaryDef ? primaryDef.x : e.x, (primaryDef ? primaryDef.y : e.y) - 2.2, winLabel, '#35c47a', 1.15);
    } else if (battle.outcome === 'small_win') {
      if (primaryDef) {
        primaryDef.stunTimer = Math.max(primaryDef.stunTimer || 0, battle.defenderStun);
      }
      const smallLabel = moveSpec.category === 'plant' ? `${moveSpec.callout}` : `${moveSpec.callout} HALF STEP`;
      this.addFloat(e.x, e.y - 2.2, smallLabel, '#4ea5d9', 0.9);
    } else if (battle.outcome === 'neutral') {
      if (battle.isSpamming) {
        this.addFloat(e.x, e.y - 2.2, 'SPAM PENALTY!', '#e5a343', 0.85);
      } else if (battle.repeatCount >= 1 && primaryDef) {
        this.addFloat(primaryDef.x, primaryDef.y - 2.0, 'READ IT!', '#94a3b8', 0.85);
      }
    } else if (battle.outcome === 'turnover' && hasBall) {
      // Failed dribble -> real 3D rigid-body loose-ball poke/carom!
      const def = primaryDef;
      const nx = def ? (e.x - def.x) : -fx;
      const ny = def ? (e.y - def.y) : -fy;
      const contactType = def && (def.player.attrs.steal >= 78 || battle.repeatCount >= 1) ? 'hard_swipe' : 'medium_deflection';
      this.launchLooseBall({
        x: this.ball.x,
        y: this.ball.y,
        z: Math.max(1.2, this.ball.z || 1.7),
        vx: (e.vx || 0) * 0.9 + fx * 6.5,
        vy: (e.vy || 0) * 0.9 + fy * 6.5,
        vz: -3.2,
        contact: {
          type: contactType,
          nx, ny, nz: 0.22,
          hx: (def?.vx || 0) + nx * 10,
          hy: (def?.vy || 0) + ny * 10,
          hz: 1.8,
          hitOffset: rand(-0.4, 0.4),
          side: def ? def.side : e.side,
          playerId: def ? def.id : e.id,
          playerName: def ? def.player.lastName : e.player.lastName,
        },
        pickupLock: 0.20,
        lastLooseFromSide: e.side,
        lastTouchedSide: def ? def.side : e.side,
        lastTouchedBy: def ? def.id : e.id,
      });
      e.stunTimer = Math.max(e.stunTimer || 0, 0.34);
      const tovTxt = battle.isSpamming
        ? 'SPAM STRIPPED!'
        : battle.usingWeakOffHand
          ? 'OFF-HAND TURNOVER!'
          : battle.repeatCount >= 1
            ? 'PREDICTED · STRIPPED!'
            : 'LOST HANDLE!';
      this.addFloat(e.x, e.y - 2.3, tovTxt, '#e35d56', 1.15);
      if (def) {
        const dLine = this.session.box[def.side]?.[def.id];
        if (dLine) dLine.deflections = (dLine.deflections || 0) + 1;
      }
    }
    sfx.dribble();
  }

  triggerSteal() {
    if (this.stealCooldown > 0) return;
    const e = this.getEntity(this.controlledId);
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    if (!e || !holder || holder.side === e.side) return;
    this.stealCooldown = 0.75;
    e.turbo = Math.max(0, e.turbo - 7);
    e.anim = { type: 'steal', timer: 0.24, duration: 0.24, dir: 1 };

    const dx = holder.x - e.x;
    const dy = holder.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d >= 4.35) return;

    // Facing / positioning check: reaching from behind increases foul risk and cuts clean steal odds
    const toHolderAngle = Math.atan2(dy, dx);
    const angleDiff = Math.abs(Math.atan2(Math.sin(toHolderAngle - e.facing), Math.cos(toHolderAngle - e.facing)));
    const goodAngle = angleDiff < 1.35;
    const behindHandler = Math.cos(holder.facing - toHolderAngle) > 0.35; // defender is behind ball handler

    // Height & dribble skill factor: smaller high-handle players have tighter dribbles (harder to steal)
    // taller low-handle players have higher, slower dribbles (easier to poke loose)
    const dhf = holder.dribbleHeightFactor || 1.0;
    const midMoveExposure = holder.anim && ['crossover', 'behind_back', 'spin'].includes(holder.anim.type)
      ? (holder.player.attrs.handle < 72 ? 1.32 : 0.78)
      : 1.0;

    // 4-Limb Dribble Protection: is the active dribble hand exposed to the defender or shielded by the body?
    const dribbleProt = evaluateDribbleProtection(holder, e, W);
    const baseChance = 0.22 + (e.player.attrs.steal - holder.player.attrs.handle) * 0.0085;
    const angleMult = goodAngle ? 1.0 : 0.55;
    const behindMult = behindHandler ? 0.65 : 1.08;
    const chance = clamp(baseChance * dhf * midMoveExposure * angleMult * behindMult * dribbleProt.stealRiskMult, 0.06, 0.72);

    if (Math.random() < chance) {
      // Realistic steal outcome: 35% clean pick-pocket, 65% physics poke loose into scramble!
      if (Math.random() < 0.35 && d < 3.1) {
        const sLine = this.session.box[e.side][e.id];
        const tLine = this.session.box[holder.side][holder.id];
        if (sLine) sLine.stl += 1;
        if (tLine) tLine.tov += 1;
        this.ball.holderId = e.id;
        this.ball.state = 'held';
        this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
        this.ball.wx = 0; this.ball.wy = 0; this.ball.wz = 0;
        this.ball.lastTouchedSide = e.side;
        this.ball.lastTouchedBy = e.id;
        this.possession = e.side;
        this.session.possession = e.side;
        this.shotClock = 24;
        const atkR = this.attackRight(e.side);
        this.backcourtTimer = 8.0;
        this.crossedHalfcourt = atkR ? e.x > L / 2 + 1.2 : e.x < L / 2 - 1.2;
        this.postBackTimer = 0;
        this.addFloat(e.x, e.y - 2.2, dribbleProt.exposed ? 'EXPOSED HAND STEAL!' : 'STEAL!', '#35c47a', 1.15);
        sfx.crowdCheer(0.4);
        this.logPlay(e.side, `${e.player.name} picks ${holder.player.lastName}'s ${dribbleProt.hand} hand pocket!`, 'steal');
        this.pickBestControlled();
      } else {
        // Physics-based swipe/poke using dribble momentum, hit angle, and defender hand swing speed!
        const contactType = d > 3.4 ? 'light_fingertip' : (e.player.attrs.steal >= 80 && goodAngle ? 'hard_swipe' : 'medium_deflection');
        const swipeSpeed = contactType === 'hard_swipe' ? 16.5 : contactType === 'medium_deflection' ? 11.5 : 6.5;
        // Hand swings along defender's lunge + slight lateral chop across the ball
        const swipeDir = toHolderAngle + (holder.dribbleHand === 'left' ? 0.35 : -0.35);
        this.launchLooseBall({
          x: this.ball.x,
          y: this.ball.y,
          z: Math.max(1.5, this.ball.z || 2.1),
          vx: (holder.vx || 0) * 1.05,
          vy: (holder.vy || 0) * 1.05,
          vz: -3.0,
          contact: {
            type: contactType,
            nx: Math.cos(toHolderAngle),
            ny: Math.sin(toHolderAngle),
            nz: 0.20,
            hx: (e.vx || 0) * 0.4 + Math.cos(swipeDir) * swipeSpeed,
            hy: (e.vy || 0) * 0.4 + Math.sin(swipeDir) * swipeSpeed,
            hz: 2.2,
            hitOffset: holder.dribbleHand === 'left' ? 0.45 : -0.45,
            verticalOffset: -0.25,
            side: e.side,
            playerId: e.id,
            playerName: e.player.lastName,
          },
          pickupLock: 0.18,
          lastLooseFromSide: holder.side,
          lastTouchedSide: e.side,
          lastTouchedBy: e.id,
        });
        holder.stunTimer = 0.38;
        const sLine = this.session.box[e.side]?.[e.id];
        if (sLine) sLine.deflections = (sLine.deflections || 0) + 1;
        this.addFloat(holder.x, holder.y - 2.2, dribbleProt.exposed ? 'EXPOSED POKE!' : (contactType === 'light_fingertip' ? 'TIPPED LOOSE!' : 'POKE LOOSE!'), '#e5a343', 1.1);
        sfx.dribble();
      }
    } else {
      // Reach-in / Take / Clear Path foul check (reaching across a shielded body spikes reach-in foul odds!)
      const disc = e.player.attrs.defDiscipline ?? e.player.attrs.defIQ ?? 60;
      const baseFoul = 0.18 + (behindHandler ? 0.18 : 0) + (holder.player.attrs.handle - e.player.attrs.steal) * 0.004 - (disc - 60) * 0.002;
      const foulChance = clamp(baseFoul * dribbleProt.reachFoulMult, 0.09, 0.56);
      if (Math.random() < foulChance) {
        const atkR = this.attackRight(holder.side);
        const oppList = this.getTeamEntities(e.side);
        const aheadCount = oppList.filter(o => o.id !== e.id && (atkR ? o.x > holder.x : o.x < holder.x)).length;
        const inTransition = this.shotClock >= 18.5;
        const foulType = (behindHandler && inTransition && aheadCount === 0) ? 'clear_path'
          : (inTransition && Math.random() < 0.45) ? 'take'
          : 'reaching';
        this.callFoul(e, holder, foulType);
      } else {
        // Whiffing a steal lunge leaves the defender out of position for a blow-by!
        e.stunTimer = Math.max(e.stunTimer || 0, 0.36);
      }
    }
  }

  awardLivePoints(side, pts) {
    if (!pts) return;
    const qIdx = this.session.quarter - 1;
    if (side === 'home') {
      this.session.homeScore += pts;
      this.session.quarterScores.home[qIdx] = (this.session.quarterScores.home[qIdx] || 0) + pts;
    } else {
      this.session.awayScore += pts;
      this.session.quarterScores.away[qIdx] = (this.session.quarterScores.away[qIdx] || 0) + pts;
    }
    const opp = side === 'home' ? 'away' : 'home';
    for (const ent of this.getTeamEntities(side)) {
      if (this.session.box[side]?.[ent.id]) this.session.box[side][ent.id].plusMinus += pts;
    }
    for (const ent of this.getTeamEntities(opp)) {
      if (this.session.box[opp]?.[ent.id]) this.session.box[opp][ent.id].plusMinus -= pts;
    }
    this.recordScoringRun(side, pts);
  }

  callFoul(fouler, victim, foulType = 'reaching', opts = {}) {
    if (!fouler || !victim) return;
    const fLine = this.session.box[fouler.side]?.[fouler.id];
    const vLine = this.session.box[victim.side]?.[victim.id];
    if (fLine) fLine.pf += 1;

    const isOffensive = foulType === 'charging';
    if (!isOffensive) {
      this.session.teamFouls[fouler.side] = (this.session.teamFouls[fouler.side] || 0) + 1;
    }
    sfx.whistle();
    this.shotMeter.active = false;
    this.ball.shotInfo = null;

    if (fLine && fLine.pf >= 6) {
      this.logPlay(fouler.side, `${fouler.player.name} fouls out (6 PF)!`, 'foul');
      this.addFloat(fouler.x, fouler.y - 3.6, 'FOULED OUT (6 PF)', '#e35d56', 1.45);
    }

    if (isOffensive) {
      if (fLine) fLine.tov += 1;
      this.addFloat(fouler.x, fouler.y - 2.4, 'CHARGE! OFFENSIVE FOUL', '#e35d56', 1.35);
      this.logPlay(victim.side, `CHARGE! ${victim.player.name} draws the offensive foul on ${fouler.player.lastName}!`, 'tov');
      const spot = this.computeNBAInboundSpot('foul', fouler.x, fouler.y, victim.side);
      this.setupPossession(victim.side, false, spot);
      this.inboundTimer = 0.45;
      this.openReactionPrompt({
        side: fouler.side,
        actor: fouler,
        opp: victim,
        trigger: 'offensive_foul',
        callLabel: 'OFFENSIVE FOUL (CHARGE)',
        callQuality: opts.isPhantom ? 'bad' : 'accurate',
        official: opts.official || null,
      });
      this.emitHUD();
      return;
    }

    const inBonus = this.session.teamFouls[fouler.side] >= 5;
    let fts = opts.fts || 0;
    let retainBall = false;
    let label = 'FOUL';

    if (foulType === 'and1') {
      fts = 1;
      label = opts.hardFoul ? 'HARD FOUL · AND-ONE!' : 'TOUCH FOUL · AND-ONE!';
    } else if (foulType === 'hard') {
      fts = opts.fts || 2;
      label = 'HARD FOUL (NO AND-1)';
    } else if (foulType === 'shooting') {
      fts = opts.fts || 2;
      label = 'TOUCH SHOOTING FOUL';
    } else if (foulType === 'blocking') {
      fts = opts.fts || (inBonus ? 2 : 0);
      label = inBonus ? 'BLOCKING FOUL (BONUS)' : 'BLOCKING FOUL';
    } else if (foulType === 'take') {
      fts = 1;
      retainBall = true;
      label = 'TAKE FOUL (+BALL)';
    } else if (foulType === 'clear_path') {
      fts = 2;
      retainBall = true;
      label = 'CLEAR PATH (+BALL)';
    } else if (foulType === 'flagrant1') {
      fts = 2;
      retainBall = true;
      if (fLine) fLine.flagrantPts = (fLine.flagrantPts || 0) + 1;
      recordCrewInfraction(this.session.crew, { officialId: opts.official?.id, type: 'flagrant', entityId: fouler.id, entityName: fouler.player.name, heatSpike: 12 });
      this.triggerRefSignal('warning', fouler);
      label = 'FLAGRANT 1 (+BALL)';
    } else if (foulType === 'flagrant2') {
      fts = 2;
      retainBall = true;
      if (fLine) {
        fLine.ejected = true;
        fLine.flagrantPts = (fLine.flagrantPts || 0) + 2;
      }
      const flOff = recordCrewInfraction(this.session.crew, { officialId: opts.official?.id, type: 'flagrant', entityId: fouler.id, entityName: fouler.player.name, heatSpike: 18 });
      recordCrewInfraction(this.session.crew, { officialId: flOff?.id, type: 'ejection', entityId: fouler.id, entityName: fouler.player.name, heatSpike: 10 });
      this.triggerRefSignal('tech', fouler);
      this.showBanner('FLAGRANT 2 · EJECTED!', `${fouler.player.name.toUpperCase()} TOSSED`, 2.6, '#e35d56');
      this.subOutEjectedPlayer(fouler, 'Flagrant 2 ejection');
      label = 'FLAGRANT 2 · EJECTED!';
    } else {
      // reaching / non-shooting
      fts = inBonus ? 2 : 0;
      label = inBonus ? 'REACH FOUL (BONUS)' : 'REACHING FOUL';
    }

    const isHardOrFlagrant = !!(opts.hardFoul || foulType === 'hard' || foulType.startsWith('flagrant'));
    if (isHardOrFlagrant) {
      const hNow = getSessionHeat(this.session);
      this.playCrowdTension(Math.max(hNow, 52));
      if (hNow >= 40) {
        this.stageConfrontationAnim(victim, fouler, hNow >= 60 ? 'shove' : 'staredown');
      }
      const isFl = foulType.startsWith('flagrant');
      this.checkLivePhysicalInjury(victim, isFl ? 'flagrant_foul' : 'contact', {
        isFlagrantFoul: isFl,
        contactIntensity: foulType === 'flagrant2' ? 1.55 : foulType === 'flagrant1' ? 1.3 : 1.15,
      });
    } else {
      const hNow = getSessionHeat(this.session);
      if (hNow >= 50) this.playCrowdTension(hNow);
    }

    if (fts > 0 && vLine) {
      // If victim exited with an injury on a flagrant foul, NBA rules let the team send a floor teammate to the line
      let ftShooter = this.getEntity(victim.id);
      if (!ftShooter || victim.player.injury) {
        ftShooter = [...this.getTeamEntities(victim.side)]
          .sort((a, b) => (b.player.attrs.ft || 70) - (a.player.attrs.ft || 70))[0] || victim;
      }
      this.addFloat(victim.x, victim.y - 2.6, `${label} · ${fts} FT`, foulType.startsWith('flagrant') ? '#e35d56' : '#e5a343', 1.35);
      this.logPlay(victim.side, `${label} on ${fouler.player.lastName} — ${ftShooter.player.name} to the line for ${fts} FT${fts > 1 ? 's' : ''}.`, 'foul');
      this.startFreeThrowSequence({
        shooter: ftShooter,
        totalFts: fts,
        retainBall,
        foulLabel: label,
        fouler,
      });
    } else {
      this.addFloat(fouler.x, fouler.y - 2.3, `${label} · SIDE OUT`, '#e5a343', 1.2);
      this.logPlay(fouler.side, `${label} on ${fouler.player.lastName} — side out.`, 'foul');
      const spot = this.computeNBAInboundSpot('foul', fouler.x, fouler.y, victim.side);
      this.setupPossession(victim.side, false, spot, { minShotClock: Math.max(14, this.shotClock) });
      this.inboundTimer = 0.45;
      this.emitHUD();
    }

    // Uncapped Argue / Jaw / Walk Away dead-ball reaction window!
    // On hard/flagrant fouls, the victim's team gets the reaction (stand up for your guy or walk away).
    // On normal whistles (or if user committed the hard foul), the fouler's team gets the reaction.
    if (isHardOrFlagrant && victim.side === this.userSide && !victim.player.injury && !vLine?.ejected) {
      this.openReactionPrompt({
        side: victim.side,
        actor: victim,
        opp: fouler,
        trigger: 'hard_foul',
        callLabel: label,
        callQuality: 'hard_foul',
        official: opts.official || null,
      });
    } else if (!fLine?.ejected) {
      this.openReactionPrompt({
        side: fouler.side,
        actor: fouler,
        opp: victim,
        trigger: isHardOrFlagrant ? 'hard_foul_against' : 'foul_called',
        callLabel: label,
        callQuality: opts.isPhantom ? 'bad' : 'accurate',
        official: opts.official || null,
      });
      if (isHardOrFlagrant && victim.side !== this.userSide) {
        this.maybeTriggerLiveEscalation('hard_foul', victim, fouler);
      }
    } else if (isHardOrFlagrant) {
      this.maybeTriggerLiveEscalation('hard_foul', victim, fouler);
    }
  }

  // ===== INTERACTIVE NBA FREE THROW SYSTEM =====

  positionPlayersForFreeThrow(shooter, retainBall = false) {
    const atkRight = this.attackRight(shooter.side);
    const dir = atkRight ? 1 : -1;
    const ftX = atkRight ? L - 19.6 : 19.6;
    const ftY = W / 2;
    const hx = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;

    shooter.x = ftX;
    shooter.y = ftY;
    shooter.vx = 0; shooter.vy = 0; shooter.z = 0; shooter.vz = 0;
    shooter.facing = atkRight ? 0 : Math.PI;
    shooter.anim = null;

    const oppSide = shooter.side === 'home' ? 'away' : 'home';
    const offOthers = this.getTeamEntities(shooter.side).filter(e => e.id !== shooter.id);
    const defList = this.getTeamEntities(oppSide);

    if (retainBall) {
      // NBA Rule: Nobody lines the lane on Flagrant, Take, Clear Path, or Technical FTs
      const midX = atkRight ? L * 0.48 : L * 0.52;
      offOthers.forEach((e, i) => {
        e.x = midX - dir * (2 + i * 1.5);
        e.y = [12, 20, 30, 38][i] ?? 25;
        e.vx = 0; e.vy = 0; e.z = 0; e.facing = atkRight ? 0 : Math.PI;
      });
      defList.forEach((e, i) => {
        e.x = midX - dir * (5 + i * 1.4);
        e.y = [10, 18, 25, 32, 40][i] ?? 25;
        e.vx = 0; e.vy = 0; e.z = 0; e.facing = atkRight ? 0 : Math.PI;
      });
      return;
    }

    // Authentic NBA FT Lane Alignment (Defense gets the 2 inside low blocks nearest the rim!)
    const defSorted = [...defList].sort((a, b) => (b.player.attrs.drb || 60) - (a.player.attrs.drb || 60));
    const offSorted = [...offOthers].sort((a, b) => (b.player.attrs.orb || 60) - (a.player.attrs.orb || 60));

    // Defense: 2 low-block rebounders, 2 high-slot / elbow helpers, 1 backcourt leak
    const defSpots = [
      [hx - dir * 5.2, 16.0],  // inside low block top
      [hx - dir * 5.2, 34.0],  // inside low block bottom
      [hx - dir * 12.2, 16.0], // upper lane top
      [ftX - dir * 6.5, 19.5], // 3PT arc left
      [ftX - dir * 9.0, 30.5], // 3PT arc right
    ];
    defSorted.forEach((e, i) => {
      const sp = defSpots[i] || [L / 2, 25];
      e.x = clamp(sp[0], 3, L - 3);
      e.y = clamp(sp[1], 3, W - 3);
      e.vx = 0; e.vy = 0; e.z = 0; e.vz = 0;
      e.facing = Math.atan2(W / 2 - e.y, hx - e.x);
    });

    // Offense: 2 middle lane rebounders, 2 backcourt transition safety guards
    const offSpots = [
      [hx - dir * 8.8, 16.0],  // middle lane top
      [hx - dir * 8.8, 34.0],  // middle lane bottom
      [ftX - dir * 10.5, 15.0], // backcourt safety top
      [ftX - dir * 11.5, 35.0], // backcourt safety bottom
    ];
    offSorted.forEach((e, i) => {
      const sp = offSpots[i] || [L / 2, 25];
      e.x = clamp(sp[0], 3, L - 3);
      e.y = clamp(sp[1], 3, W - 3);
      e.vx = 0; e.vy = 0; e.z = 0; e.vz = 0;
      e.facing = Math.atan2(W / 2 - e.y, hx - e.x);
    });
  }

  startFreeThrowSequence({ shooter, totalFts = 2, retainBall = false, foulLabel = 'FREE THROWS', fouler = null }) {
    if (!shooter || totalFts <= 0) return;
    this.phase = 'freethrow';
    this.possession = shooter.side;
    this.session.possession = shooter.side;
    this.shotMeter.active = false;
    this.shotMeter.isFreeThrow = false;
    this.shootHeld = false;
    this.iconPassMode = false;
    this.screenActive = null;

    this.positionPlayersForFreeThrow(shooter, retainBall);

    const profile = computeFreeThrowProfile({
      player: shooter.player,
      session: this.session,
      side: shooter.side,
      liveQuarterClock: this.liveQuarterClock,
      quarterSec: this.quarterSec,
    });

    const isUserShooter = this.userSide !== 'spectate' && shooter.side === this.userSide;
    if (isUserShooter) this.controlledId = shooter.id;

    this.ball.state = 'held';
    this.ball.holderId = shooter.id;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.trail = [];
    this.ball.dribblePhase = 0.22;

    this.freeThrow = {
      shooterId: shooter.id,
      side: shooter.side,
      total: totalFts,
      current: 1,
      madeCount: 0,
      retainBall: !!retainBall,
      foulLabel,
      foulerName: fouler?.player?.lastName || null,
      profile,
      isUserShooter,
      stage: 'ready', // 'ready' | 'aiming' | 'flight' | 'between'
      stageTimer: isUserShooter ? 0.25 : 0.95,
      wobbleTime: 0,
    };

    const pressureTag = profile.intensity >= 75 ? ' · HIGH PRESSURE!' : '';
    this.showBanner('FREE THROWS', `${shooter.player.lastName.toUpperCase()} (${profile.effectiveFt} FT) · ${totalFts} SHOT${totalFts > 1 ? 'S' : ''}${pressureTag}`, 2.0, '#e5a343');
    this.emitHUD();
  }

  beginFreeThrowAim() {
    const ft = this.freeThrow;
    if (this.phase !== 'freethrow' || !ft || !ft.isUserShooter || ft.stage !== 'ready') return;
    const shooter = this.getEntity(ft.shooterId);
    if (!shooter) return;

    ft.stage = 'aiming';
    ft.wobbleTime = 0;
    this.shootHeld = true;
    const pr = ft.profile;
    this.shotMeter = {
      active: true,
      isFreeThrow: true,
      playerId: shooter.id,
      value: 0.04,
      dir: 1,
      greenStart: pr.greenStart,
      greenEnd: pr.greenEnd,
      contest: 0,
      isThree: false,
      zone: 'ft',
      shotType: 'freethrow',
      pressTime: performance.now(),
      wasDriving: false,
      committedJump: true,
      releaseFlash: 0,
      releaseLabel: '',
      releaseColor: '#35c47a',
      intensity: pr.intensity,
    };
    this.emitHUD();
  }

  releaseFreeThrowShot() {
    const ft = this.freeThrow;
    if (this.phase !== 'freethrow' || !ft || !this.shotMeter.active) return;
    const shooter = this.getEntity(ft.shooterId);
    const m = this.shotMeter;
    m.active = false;
    m.isFreeThrow = false;
    this.shootHeld = false;
    if (!shooter) return;

    const val = m.value;
    const center = (m.greenStart + m.greenEnd) / 2;
    const inGreen = val >= m.greenStart && val <= m.greenEnd;
    let timingMod = 0;
    let label = 'GOOD';
    let color = '#e5a343';

    if (inGreen) {
      timingMod = 0.45;
      label = 'GREEN FT!';
      color = '#35c47a';
      sfx.greenRelease();
      this.spawnBurst(shooter.x, shooter.y, '#35c47a', 10);
    } else if (Math.abs(val - center) <= 0.14) {
      timingMod = 0.04;
      label = val < m.greenStart ? 'SLIGHTLY EARLY' : 'SLIGHTLY LATE';
      color = '#e5b84b';
    } else {
      timingMod = -0.34;
      label = val < m.greenStart ? 'EARLY' : 'LATE';
      color = '#e35d56';
    }

    m.releaseFlash = 1.0;
    m.releaseLabel = label;
    m.releaseColor = color;
    this.addFloat(shooter.x, shooter.y - 2.6, label, color, 1.0);
    this.launchFreeThrowShot(shooter, timingMod, inGreen);
  }

  launchFreeThrowShot(shooter, timingMod = 0, isGreen = false) {
    const ft = this.freeThrow;
    if (!ft || !shooter) return;
    ft.stage = 'flight';
    const atkRight = this.attackRight(shooter.side);
    const hx = atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;

    // Make probability blends FT rating, Intensity, Composure, Fatigue & user release timing!
    const baseProb = ft.profile.baseMakeProb;
    const finalProb = isGreen
      ? clamp(Math.max(0.95, baseProb + 0.25), 0.94, 0.995)
      : clamp(baseProb + timingMod, 0.10, 0.97);
    const made = Math.random() < finalProb;

    this.ball.state = 'shot';
    this.ball.holderId = null;
    this.ball.trail = [];
    this.ball.shotInfo = {
      isFreeThrow: true,
      shooterId: shooter.id,
      side: shooter.side,
      startX: shooter.x,
      startY: shooter.y,
      targetX: hx + (made ? 0 : rand(-1.05, 1.05)),
      targetY: hy + (made ? 0 : rand(-1.15, 1.15)),
      t: 0,
      dur: 0.72,
      made,
      zone: 'ft',
      isThree: false,
      shotType: 'freethrow',
      atkRight,
    };
    this.emitHUD();
  }

  resolveFreeThrowShot(info) {
    const ft = this.freeThrow;
    const shooter = this.getEntity(info.shooterId);
    const vLine = this.session.box[info.side]?.[info.shooterId];
    const hx = info.atkRight ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;

    if (vLine) {
      vLine.fta += 1;
      if (info.made) vLine.ftm += 1;
    }

    const curNum = ft ? ft.current : 1;
    const totNum = ft ? ft.total : 1;

    if (info.made) {
      if (ft) ft.madeCount += 1;
      this.awardLivePoints(info.side, 1);
      this.netWave[info.atkRight ? 'right' : 'left'] = 0.85;
      sfx.swish();
      if (ft?.profile?.isCrunch) sfx.crowdCheer(0.6);
      this.spawnBurst(hx, hy, '#35c47a', 10);
      this.addFloat(hx, hy - 3.0, `SWISH! +1 (${curNum}/${totNum})`, '#35c47a', 1.25);
      this.logPlay(info.side, `${shooter?.player?.name || 'Shooter'} makes FT ${curNum} of ${totNum}.`, 'ft');
    } else {
      sfx.rimClank();
      this.addFloat(hx, hy - 3.0, `MISS FT (${curNum}/${totNum})`, '#e35d56', 1.15);
      this.logPlay(info.side, `${shooter?.player?.name || 'Shooter'} misses FT ${curNum} of ${totNum}.`, 'miss');
    }

    this.ball.shotInfo = null;

    if (!ft) {
      this.phase = 'play';
      this.emitHUD();
      return;
    }

    // More free throws remaining?
    if (ft.current < ft.total) {
      ft.stage = 'between';
      ft.stageTimer = 0.72;
      this.ball.state = 'held';
      this.ball.holderId = ft.shooterId;
      this.ball.trail = [];
      this.emitHUD();
      return;
    }

    // Final free throw completed!
    const retainBall = ft.retainBall;
    const oppSide = info.side === 'home' ? 'away' : 'home';
    this.freeThrow = null;

    if (retainBall) {
      const spot = this.computeNBAInboundSpot('midcourt', hx, hy, info.side);
      this.setupPossession(info.side, false, spot, { minShotClock: Math.max(14, this.shotClock) });
      this.inboundTimer = 0.45;
      this.emitHUD();
      return;
    }

    if (info.made) {
      const spot = this.computeNBAInboundSpot('made_basket', hx, hy, oppSide);
      this.setupPossession(oppSide, false, spot);
      this.inboundTimer = 0.42;
      this.emitHUD();
      return;
    }

    // MISSED FINAL FREE THROW -> TRUE 3D RIM CAROM REBOUND SCRAMBLE!!
    this.phase = 'play';
    this.shotClock = 24;
    const outDir = info.atkRight ? -1 : 1;
    const ftInVx = -outDir * 15.5;
    const ftInVy = rand(-1.8, 1.8);
    const ftInVz = -12.5;
    const rimR = this.physicsCfg.hoopRadius ?? 0.75;
    const rimAng = (info.atkRight ? Math.PI : 0) + rand(-0.95, 0.95);
    const spin = computeNaturalBallSpin(ftInVx, ftInVy, 18, rand(-2, 2));
    this.launchLooseBall({
      x: hx + Math.cos(rimAng) * (rimR + 0.14),
      y: hy + Math.sin(rimAng) * (rimR + 0.14),
      z: (this.physicsCfg.rimHeight ?? 10.0) + 0.25,
      vx: ftInVx * 0.75,
      vy: ftInVy * 0.75,
      vz: ftInVz,
      wx: spin.wx, wy: spin.wy, wz: spin.wz,
      pickupLock: 0.14,
      lastShooterSide: info.side,
      lastTouchedSide: info.side,
      lastTouchedBy: shooter?.id || null,
      runInitialHoopCollision: true,
    });
    this.addFloat(hx, hy - 4.4, 'LIVE REBOUND!', '#4ea5d9', 1.15);
    this.emitHUD();
  }

  updateFreeThrow(dt) {
    const ft = this.freeThrow;
    if (!ft) { this.phase = 'play'; return; }
    const shooter = this.getEntity(ft.shooterId);
    if (!shooter) {
      this.freeThrow = null;
      this.phase = 'play';
      return;
    }

    if (ft.stage === 'ready') {
      ft.stageTimer = Math.max(0, ft.stageTimer - dt);
      if (!ft.isUserShooter && ft.stageTimer <= 0) {
        // CPU shoots with natural rhythm (make probability driven by FT rating, intensity & composure!)
        this.launchFreeThrowShot(shooter, 0, false);
      }
      return;
    }

    if (ft.stage === 'aiming' && this.shotMeter.active) {
      ft.wobbleTime += dt;
      const pr = ft.profile;
      const wobble = pr.wobbleAmp > 0 ? Math.sin(ft.wobbleTime * 24) * pr.wobbleAmp * 0.35 : 0;
      this.shotMeter.value += dt * pr.meterSpeed * this.shotMeter.dir + wobble * dt * 6;
      if (this.shotMeter.value >= 1.0) {
        this.shotMeter.value = 1.0;
        this.shotMeter.dir = -1;
      } else if (this.shotMeter.value <= 0.0) {
        this.shotMeter.value = 0.0;
        this.releaseFreeThrowShot();
      }
      return;
    }

    if (ft.stage === 'between') {
      ft.stageTimer -= dt;
      if (ft.stageTimer <= 0) {
        ft.current += 1;
        ft.profile = computeFreeThrowProfile({
          player: shooter.player,
          session: this.session,
          side: ft.side,
          liveQuarterClock: this.liveQuarterClock,
          quarterSec: this.quarterSec,
        });
        ft.stage = 'ready';
        ft.stageTimer = ft.isUserShooter ? 0.22 : 0.85;
        this.ball.state = 'held';
        this.ball.holderId = shooter.id;
        this.ball.dribblePhase = 0.22;
        this.emitHUD();
      }
    }
  }

  // Real-time Step 2 injury check on physical events ONLY (never stick input alone!)
  checkLivePhysicalInjury(ent, eventType = 'contact', opts = {}) {
    if (!ent || !ent.player || ent.player.injury) return null;
    const line = this.session.box[ent.side]?.[ent.id];
    const mins = line?.min || Math.max(1, (this.session.quarter - 1) * 8);
    const liveFatigue = clamp(100 - (ent.turbo ?? 80), 0, 100);
    const check = checkInjuryRisk({
      player: ent.player,
      eventType,
      isFlagrantFoul: !!opts.isFlagrantFoul,
      minutesPlayed: mins,
      gameFatigue: liveFatigue,
      currentDay: this.session.day || 0,
      frequency: this.session.injuryFrequency || DEFAULT_INJURY_FREQUENCY,
      contactIntensity: opts.contactIntensity ?? 1.0,
    });
    if (!check.triggered) return null;

    const inj = generateInjuryEvent({
      player: ent.player,
      bodyPart: check.bodyPart,
      eventType: check.eventType,
      currentDay: this.session.day || 0,
      seasonYear: this.session.seasonYear || 2026,
      isFlagrantFoul: !!opts.isFlagrantFoul,
      inGameOccurred: true,
    });
    applyInjuryToPlayer(ent.player, inj);

    if (inj.isKnock && !inj.mustSit) {
      this.addFloat(ent.x, ent.y - 3.2, `KNOCK · ${inj.type.toUpperCase()}`, '#f59e0b', 1.5);
      this.logPlay(ent.side, `KNOCK: ${ent.player.name} shook up (${inj.type}) — plays on.`, 'foul');
      return inj;
    }

    // Must-sit injury: banner + auto-sub healthy bench player if available
    this.addFloat(ent.x, ent.y - 3.4, `INJURED · ${inj.type.toUpperCase()}`, '#e35d56', 1.85);
    this.showBanner('INJURY', `${ent.player.lastName.toUpperCase()} — ${inj.type.toUpperCase()} (${inj.gamesLeft}G)`, 2.8, '#e35d56');
    this.logPlay(ent.side, `INJURY! ${ent.player.name} exits with ${inj.type} [${inj.severityLabel}] — est. ${inj.gamesLeft} games.`, 'foul');

    const roster = ent.side === 'home' ? this.session.homeRoster : this.session.awayRoster;
    const onCourt = this.session.onCourt[ent.side];
    const onSet = new Set(onCourt);
    const sub = roster
      .filter(p => !onSet.has(p.id) && !p.injury && !p.suspension && !this.session.box[ent.side]?.[p.id]?.ejected)
      .sort((a, b) => (b.ovr || 70) - (a.ovr || 70))[0];
    if (sub) {
      const idx = onCourt.indexOf(ent.id);
      if (idx >= 0) {
        onCourt[idx] = sub.id;
        this.syncLineups();
        this.logPlay(ent.side, `${sub.name} checks in for the injured ${ent.player.lastName}.`, 'coach');
      }
    }
    return inj;
  }

  setStance(stanceId, side = null) {
    const targetSide = side || (this.userSide === 'away' ? 'away' : 'home');
    setSessionStance(this.session, targetSide, stanceId);
    this.emitHUD();
  }

  callTimeout(side = null) {
    const targetSide = side || (this.userSide === 'away' ? 'away' : 'home');
    const ok = callSessionTimeout(this.session, targetSide);
    if (ok) {
      this.showBanner('TIMEOUT', 'COACHES SETTLE TEMPERS · HEAT COOLED', 2.0, '#e5a343');
      this.emitHUD();
    }
    return ok;
  }

  offerLiveChallenge(play, onOverturned, onStands) {
    if (!play || this.pendingChallenge || !canTeamChallenge(this.session, play.affectedSide)) {
      onStands?.();
      return false;
    }
    // User's team can decide interactively via Coach's Challenge prompt
    if (this.userSide !== 'spectate' && play.affectedSide === this.userSide) {
      this.pendingChallenge = { play, onOverturned, onStands };
      this.shotMeter.active = false;
      this.shootHeld = false;
      sfx.whistle();
      this.showBanner('CLOSE CALL', "COACH'S CHALLENGE AVAILABLE", 2.4, '#e5a343');
      this.emitHUD();
      return true;
    }
    // AI opponent decides smartly using NBA challenge criteria
    if (shouldAIChallenge(this.session, play.affectedSide, play)) {
      const chTeam = play.affectedSide === 'home' ? this.session.homeTeam : this.session.awayTeam;
      const res = resolveChallengeRules(this.session, play.affectedSide, play);
      this.session.lastChallengeResult = {
        ...res,
        side: play.affectedSide,
        teamAbbr: chTeam.abbr,
        callLabel: play.callLabel,
        description: play.description,
        at: Date.now(),
      };
      this.logPlay(play.affectedSide, `COACH'S CHALLENGE (${chTeam.abbr}): Challenging ${play.callLabel} — ${play.description}`, 'coach');
      if (res.overturned) {
        const sub = res.earnedSecond ? 'KEEPS TO · 2ND CHALLENGE EARNED' : 'TIMEOUT DEDUCTED';
        this.showBanner('CALL OVERTURNED!', sub, 2.5, '#35c47a');
        this.logPlay(play.affectedSide, `REPLAY CENTER: OVERTURNED! ${res.reason}`, 'coach');
        onOverturned?.(res);
      } else {
        this.showBanner('CALL STANDS', `${chTeam.abbr} LOSES TIMEOUT`, 2.3, '#e35d56');
        this.logPlay(play.affectedSide, `REPLAY CENTER: CALL STANDS! ${res.reason}`, 'coach');
        onStands?.(res);
      }
      this.emitHUD();
      return true;
    }
    onStands?.();
    return false;
  }

  resolveLiveChallenge(accept) {
    const pending = this.pendingChallenge;
    if (!pending) return null;
    this.pendingChallenge = null;
    const { play, onOverturned, onStands } = pending;
    if (!accept) {
      onStands?.();
      this.emitHUD();
      return { accepted: false };
    }
    const chTeam = play.affectedSide === 'home' ? this.session.homeTeam : this.session.awayTeam;
    const res = resolveChallengeRules(this.session, play.affectedSide, play);
    this.session.lastChallengeResult = {
      ...res,
      side: play.affectedSide,
      teamAbbr: chTeam.abbr,
      callLabel: play.callLabel,
      description: play.description,
      at: Date.now(),
    };
    this.logPlay(play.affectedSide, `COACH'S CHALLENGE (${chTeam.abbr}): Reviewing ${play.callLabel} — ${play.description}`, 'coach');
    if (res.overturned) {
      const sub = res.earnedSecond ? 'KEEP TIMEOUT + 2ND CHALLENGE!' : 'TIMEOUT DEDUCTED (2ND CHAL)';
      this.showBanner('CALL OVERTURNED!', sub, 2.6, '#35c47a');
      this.logPlay(play.affectedSide, `REPLAY CENTER: OVERTURNED! ${res.reason} (${res.earnedSecond ? 'Retains timeout & earns 2nd challenge!' : 'Timeout charged.'})`, 'coach');
      onOverturned?.(res);
    } else {
      this.showBanner('CALL STANDS', `${chTeam.abbr} LOSES TIMEOUT`, 2.4, '#e35d56');
      this.logPlay(play.affectedSide, `REPLAY CENTER: CALL STANDS! ${res.reason} (${chTeam.abbr} charged a timeout.)`, 'coach');
      onStands?.(res);
    }
    this.emitHUD();
    return res;
  }

  playCrowdTension(heat = 45) {
    if ((this.crowdTensionCooldown || 0) > 0 || heat < 38) return;
    this.crowdTensionCooldown = 1.45;
    sfx.crowdTension(heat);
  }

  adjustLiveChemistry(side, delta) {
    if (!this.session?.teamCulture?.[side] || !delta) return;
    const cur = this.session.teamCulture[side].chemistry ?? 72;
    this.session.teamCulture[side].chemistry = Math.round(clamp(cur + delta, 20, 99) * 10) / 10;
  }

  subOutEjectedPlayer(ent, reasonLabel = 'Ejected') {
    if (!ent) return false;
    const roster = ent.side === 'home' ? this.session.homeRoster : this.session.awayRoster;
    const onCourt = this.session.onCourt?.[ent.side];
    if (!roster || !onCourt) return false;
    const onSet = new Set(onCourt);
    const sub = roster
      .filter(p => !onSet.has(p.id) && !p.injury && !p.suspension && !this.session.box?.[ent.side]?.[p.id]?.ejected)
      .sort((a, b) => (b.ovr || 70) - (a.ovr || 70))[0];
    if (sub) {
      const idx = onCourt.indexOf(ent.id);
      if (idx >= 0) {
        onCourt[idx] = sub.id;
        this.syncLineups();
        this.logPlay(ent.side, `${sub.name} checks in for ejected ${ent.player.lastName} (${reasonLabel}).`, 'coach');
        return true;
      }
    }
    return false;
  }

  triggerRefSignal(type, targetEnt) {
    if (!targetEnt) return;
    const dur = type === 'tech' ? 1.9 : 1.35;
    this.refSignal = {
      type,
      targetX: targetEnt.x,
      targetY: targetEnt.y,
      timer: dur,
      duration: dur,
    };
    if (type === 'tech') sfx.techWhistle();
    else sfx.refWarning();
  }

  stageConfrontationAnim(actorEnt, oppEnt, level = 'staredown') {
    if (!actorEnt) return;
    if (level === 'jawing') {
      // Turn toward nearest sideline/baseline official
      const refX = actorEnt.x > L / 2 ? L + 1 : -1;
      const refY = actorEnt.y > W / 2 ? W + 1.5 : -1.5;
      actorEnt.facing = Math.atan2(refY - actorEnt.y, refX - actorEnt.x);
      actorEnt.anim = { type: 'jawing', timer: 1.1, duration: 1.1 };
      return;
    }
    if (!oppEnt) return;
    const angToOpp = Math.atan2(oppEnt.y - actorEnt.y, oppEnt.x - actorEnt.x);
    actorEnt.facing = angToOpp;
    oppEnt.facing = angToOpp + Math.PI;
    if (level === 'staredown') {
      actorEnt.anim = { type: 'staredown', timer: 1.25, duration: 1.25 };
      oppEnt.anim = { type: 'staredown', timer: 1.1, duration: 1.1 };
    } else if (level === 'shove' || level === 'scuffle') {
      actorEnt.anim = { type: 'shove', timer: 0.72, duration: 0.72 };
      oppEnt.anim = { type: 'shoved_recoil', timer: 0.72, duration: 0.72 };
      // Brief physical separation impulse
      oppEnt.x = clamp(oppEnt.x + Math.cos(angToOpp) * 1.15, 2, L - 2);
      oppEnt.y = clamp(oppEnt.y + Math.sin(angToOpp) * 1.15, 2, W - 2);
      if (level === 'scuffle') {
        // Nearest teammate steps in toward the altercation so benches/floor visibly gather
        const mate = this.getTeamEntities(actorEnt.side)
          .filter(e => e.id !== actorEnt.id)
          .sort((a, b) => dist(a.x, a.y, actorEnt.x, actorEnt.y) - dist(b.x, b.y, actorEnt.x, actorEnt.y))[0];
        if (mate) {
          const mAng = Math.atan2(actorEnt.y - mate.y, actorEnt.x - mate.x);
          mate.x = clamp(mate.x + Math.cos(mAng) * Math.min(3.0, dist(mate.x, mate.y, actorEnt.x, actorEnt.y) * 0.45), 2, L - 2);
          mate.y = clamp(mate.y + Math.sin(mAng) * Math.min(3.0, dist(mate.x, mate.y, actorEnt.x, actorEnt.y) * 0.45), 2, W - 2);
          mate.facing = Math.atan2(oppEnt.y - mate.y, oppEnt.x - mate.x);
          mate.anim = { type: 'staredown', timer: 1.3, duration: 1.3 };
        }
      }
    }
  }

  getRefGrudgeLevel(officialId, playerId) {
    if (!this.session?.refMap || !officialId || !playerId) return 0;
    const refObj = this.session.refMap.get(officialId);
    const base = refObj?.grudges?.[playerId]?.level || 0;
    const inGame = (this.session.crew?.grudgeEvents || [])
      .filter(g => g.entityId === playerId)
      .reduce((s, g) => s + (g.delta || 0), 0);
    return clamp(base + inGame, 0, 100);
  }

  applyLiveTechnical(actorEnt, oppEnt, {
    official = null,
    isJustified = false,
    isWhiningSpam = false,
    reason = 'arguing with the official',
    awardFreeThrow = true,
  } = {}) {
    if (!actorEnt) return { ejected: false, backfired: false };
    const aLine = this.session.box?.[actorEnt.side]?.[actorEnt.id];
    if (!aLine || aLine.ejected) return { ejected: false, backfired: false };

    const side = actorEnt.side;
    const oppSide = side === 'home' ? 'away' : 'home';
    const complaints = this.session.refComplaints || (this.session.refComplaints = {
      byPlayer: {},
      byTeam: { home: 0, away: 0 },
      sparkUsed: { home: false, away: false },
    });

    aLine.techs = (aLine.techs || 0) + 1;
    const off = recordCrewInfraction(this.session.crew, {
      officialId: official?.id || null,
      type: 'tech',
      entityId: actorEnt.id,
      entityName: actorEnt.player.name,
      heatSpike: 10,
    });
    this.triggerRefSignal('tech', actorEnt);
    this.playCrowdTension(Math.max(getSessionHeat(this.session), 64));

    let ftText = '';
    if (awardFreeThrow) {
      const oppList = this.getTeamEntities(oppSide);
      const ftEnt = oppList.reduce((b, x) => ((x.player.attrs.ft || 70) > (b.player.attrs.ft || 70) ? x : b), oppEnt || oppList[0]);
      if (ftEnt) {
        const ftLine = this.session.box?.[oppSide]?.[ftEnt.id];
        const made = Math.random() < clamp(0.49 + ((ftEnt.player.attrs.ft || 75) - 35) * 0.0074, 0.46, 0.93);
        if (ftLine) {
          ftLine.fta += 1;
          if (made) {
            ftLine.ftm += 1;
            this.awardLivePoints(oppSide, 1);
          }
        }
        ftText = ` — ${ftEnt.player.lastName} ${made ? 'drills' : 'misses'} Tech FT`;
      }
    }

    this.session.dramaIncidents = this.session.dramaIncidents || [];
    this.session.dramaIncidents.push({
      kind: 'tech',
      side,
      playerId: actorEnt.id,
      oppPlayerId: oppEnt?.id || null,
      quarter: this.session.quarter,
      clock: this.liveQuarterClock,
    });

    // Proper risk-reward: only ONE justified protest tech can rally the locker room;
    // complaining on an accurate call OR spamming techs backfires on teammate trust, fan support & poise!
    const canRally = isJustified && !isWhiningSpam && !complaints.sparkUsed[side];
    let backfired = false;
    if (canRally) {
      complaints.sparkUsed[side] = true;
      this.teamPoiseMod[side] = { val: 0.020, timer: 18 };
      this.adjustLiveChemistry(side, 0.6);
      this.tacticalTicker = {
        text: `${actorEnt.player.lastName.toUpperCase()} DRAWS A T — TEAM RALLIES BEHIND HIM!`,
        color: '#fbbf24',
        timer: 3.4,
      };
    } else {
      backfired = true;
      const chemDrop = (!isJustified && isWhiningSpam) ? -3.2 : (!isJustified ? -2.4 : -1.8);
      this.adjustLiveChemistry(side, chemDrop);
      this.teamPoiseMod[side] = { val: -0.024, timer: 20 };
      if (this.session.refWorkBonus) this.session.refWorkBonus[side] = -1;
      const crowdNote = side === 'home' ? 'HOME FANS GROAN' : 'CROWD JEERS';
      this.tacticalTicker = {
        text: `SELFISH TECH! ${crowdNote} · TEAMMATES LOSE TRUST (-CHEM)`,
        color: '#f87171',
        timer: 3.8,
      };
    }

    let ejected = false;
    if (aLine.techs >= 2) {
      ejected = true;
      aLine.ejected = true;
      recordCrewInfraction(this.session.crew, {
        officialId: off?.id || null,
        type: 'ejection',
        entityId: actorEnt.id,
        entityName: actorEnt.player.name,
        heatSpike: 10,
      });
      if (backfired) this.adjustLiveChemistry(side, -1.5);
      this.showBanner('EJECTED!', `${actorEnt.player.name.toUpperCase()} (2ND TECH)`, 2.5, '#e35d56');
      this.logPlay(side, `2ND TECHNICAL — EJECTED! ${actorEnt.player.name} tossed for ${reason} [${off?.name || 'Ref'}]${ftText}.${backfired ? ' Teammates visibly frustrated.' : ''}`, 'foul');
      this.subOutEjectedPlayer(actorEnt, '2nd Technical');
    } else {
      this.addFloat(
        actorEnt.x,
        actorEnt.y - 3.8,
        backfired ? 'SELFISH TECH! -TRUST' : 'TECHNICAL FOUL!',
        '#e35d56',
        1.6,
      );
      this.logPlay(
        side,
        `TECHNICAL FOUL on ${actorEnt.player.name} (${reason}) [${off?.name || 'Ref'}]${ftText}.${backfired ? ' Backfires — teammates & fans frustrated (-Trust).' : ' Fires up the bench!'}`,
        'foul',
      );
    }
    return { ejected, backfired, official: off };
  }

  openReactionPrompt({
    side,
    actor,
    opp,
    trigger = 'foul_called',
    callLabel = 'FOUL CALLED',
    callQuality = 'accurate', // 'bad' | 'hard_foul' | 'accurate'
    official = null,
  } = {}) {
    if (!actor || !side) return;
    const aLine = this.session.box?.[side]?.[actor.id];
    if (!aLine || aLine.ejected) return;

    const crew = this.session.crew;
    const callingOff = official || crew?.members?.[0] || null;
    const refTechThreshold = callingOff?.ratings?.techThreshold ?? crew?.crewTechThreshold ?? 55;
    const refControl = crew?.crewGameControl ?? 70;
    const heat = Math.round(getSessionHeat(this.session));
    const playerTechs = aLine.techs || 0;
    const warnings = this.session.refWarnings?.[actor.id] || 0;
    const playerComplaints = this.session.refComplaints?.byPlayer?.[actor.id] || 0;
    const teamComplaints = this.session.refComplaints?.byTeam?.[side] || 0;

    let refRiskLabel = 'Balanced Ref';
    if (refTechThreshold <= 44) refRiskLabel = 'Quick Techs';
    else if (refTechThreshold <= 54) refRiskLabel = 'Tight Leash';
    else if (refTechThreshold >= 68) refRiskLabel = 'Patient Ref';

    let warnBadge = null;
    if (playerTechs >= 1) warnBadge = '1 TECH · EJECTION RISK';
    else if (warnings >= 1) warnBadge = 'WARNED BY REF';
    else if (playerComplaints >= 2 || teamComplaints >= 4) warnBadge = 'TEAMMATES TIRED';

    const prompt = {
      id: ++this.reactionSeq,
      side,
      playerId: actor.id,
      playerName: actor.player.name,
      playerLastName: actor.player.lastName,
      oppId: opp?.id || null,
      oppName: opp?.player?.lastName || '',
      trigger,
      callLabel,
      callQuality,
      officialId: callingOff?.id || null,
      officialName: callingOff?.name || 'Official',
      heat,
      playerTechs,
      warnings,
      playerComplaints,
      teamComplaints,
      refTechThreshold,
      refControl,
      refRiskLabel,
      warnBadge,
      timer: 2.8,
      duration: 2.8,
    };

    // CPU teams or CPU-vs-CPU spectate mode resolve naturally without UI popup
    if (this.userSide === 'spectate' || side !== this.userSide) {
      this.autoResolveReaction(prompt);
      return;
    }

    this.reactionPrompt = prompt;
    this.emitHUD();
  }

  autoResolveReaction(prompt) {
    if (!prompt) return null;
    const actor = this.getEntity(prompt.playerId);
    if (!actor) return null;
    const temp = ensurePlayerPersonality(actor.player).temperament ?? 50;
    const heat = getSessionHeat(this.session);

    // Calm players or players already sitting on 1 tech usually keep composure unless volatile at high heat
    let argueProb = clamp(
      0.06
      + Math.max(0, temp - 55) * 0.007
      + Math.max(0, heat - 38) * 0.0045
      + (prompt.callQuality === 'bad' ? 0.14 : prompt.callQuality === 'hard_foul' ? 0.18 : -0.05)
      - (prompt.playerTechs >= 1 ? 0.22 : 0)
      - (prompt.warnings >= 1 ? 0.10 : 0),
      0.02,
      0.62,
    );

    if (Math.random() > argueProb) {
      return this.resolveReaction('walk_away', prompt, { silentIfNormal: true });
    }
    const jawProb = (prompt.callQuality === 'hard_foul' ? 0.68 : 0.25) + (heat >= 60 ? 0.22 : 0);
    return this.resolveReaction(Math.random() < jawProb ? 'jaw' : 'work_ref', prompt);
  }

  resolveReaction(choice, explicitPrompt = null, { silentIfNormal = false } = {}) {
    const prompt = explicitPrompt || this.reactionPrompt;
    if (!prompt) return null;
    if (!explicitPrompt) this.reactionPrompt = null;

    const actor = this.getEntity(prompt.playerId);
    const opp = prompt.oppId ? this.getEntity(prompt.oppId) : null;
    if (!actor) {
      this.emitHUD();
      return null;
    }

    const side = prompt.side;
    const temp = ensurePlayerPersonality(actor.player).temperament ?? 50;
    const heat = getSessionHeat(this.session);
    const crew = this.session.crew;
    const official = (prompt.officialId && crew?.members?.find(m => m.id === prompt.officialId))
      || crew?.members?.[0]
      || null;
    const refTechThreshold = official?.ratings?.techThreshold ?? crew?.crewTechThreshold ?? 55;
    const refGrudgeMem = official?.ratings?.grudgeMemory ?? 50;
    const refControl = crew?.crewGameControl ?? 70;
    const priorGrudge = this.getRefGrudgeLevel(official?.id, actor.id);

    const complaints = this.session.refComplaints || (this.session.refComplaints = {
      byPlayer: {},
      byTeam: { home: 0, away: 0 },
      sparkUsed: { home: false, away: false },
    });
    const prevPlayerComplaints = complaints.byPlayer[actor.id] || 0;
    const prevTeamComplaints = complaints.byTeam[side] || 0;
    const prevWarnings = this.session.refWarnings?.[actor.id] || 0;
    const isJustified = prompt.callQuality === 'bad' || prompt.callQuality === 'hard_foul';
    const isWhiningSpam = !isJustified || prevPlayerComplaints >= 2 || prevTeamComplaints >= 4;

    // 1. WALK AWAY — Cools Heat & protects player (high-tech restraint earns subtle team respect!)
    if (choice === 'walk_away') {
      bumpSessionHeat(this.session, -3.5);
      if (prompt.playerTechs >= 1 || prevWarnings >= 1) {
        this.adjustLiveChemistry(side, 0.35);
      }
      // Only extreme volatile hotheads in a boiling game might still mutter a parting chirp
      if (temp >= 85 && heat >= 75 && Math.random() < 0.18) {
        this.triggerRefSignal('warning', actor);
        this.session.refWarnings[actor.id] = prevWarnings + 1;
        this.addFloat(actor.x, actor.y - 3.2, 'MUTTERED · REF WARNING!', '#f59e0b', 1.35);
        this.logPlay(side, `${actor.player.lastName} tries to walk away but mutters at ${official?.name || 'the ref'} — final warning!`, 'foul');
      } else if (!silentIfNormal) {
        this.addFloat(actor.x, actor.y - 2.6, 'KEPT COMPOSURE (-HEAT)', '#35c47a', 1.15);
        if (heat >= 45 || prompt.playerTechs >= 1) {
          this.logPlay(side, `${actor.player.lastName} bites his tongue and walks away — tempers cool.`, 'coach');
        }
      }
      this.emitHUD();
      return { choice: 'walk_away', outcome: 'cooled' };
    }

    // Track complaint volume (anti-spam / boy-who-cried-wolf)
    complaints.byPlayer[actor.id] = prevPlayerComplaints + 1;
    complaints.byTeam[side] = prevTeamComplaints + 1;

    // 2. WORK THE REF — Lobby the official (can earn 50/50 credibility on bad calls, OR backfire on accurate calls / spam!)
    if (choice === 'work_ref') {
      this.stageConfrontationAnim(actor, opp, 'jawing');
      const techProb = clamp(
        0.09
        + (60 - refTechThreshold) * 0.0055
        + (temp - 52) * 0.0042
        + Math.max(0, heat - 35) * 0.0048
        + (priorGrudge / 100) * (refGrudgeMem / 100) * 0.18
        + (prevWarnings >= 1 ? 0.34 : 0)
        + (prompt.playerTechs >= 1 ? 0.12 : 0)
        + (!isJustified ? 0.14 : 0)
        + prevPlayerComplaints * 0.11,
        0.06,
        0.84,
      );
      const warnProb = prevWarnings === 0 ? clamp(0.36 + (65 - refTechThreshold) * 0.004 + (!isJustified ? 0.14 : 0), 0.24, 0.58) : 0.14;
      const roll = Math.random();

      if (roll < techProb) {
        const res = this.applyLiveTechnical(actor, opp, {
          official,
          isJustified,
          isWhiningSpam,
          reason: isJustified ? `protesting the ${prompt.callLabel.toLowerCase()}` : `complaining on an accurate ${prompt.callLabel.toLowerCase()}`,
        });
        this.emitHUD();
        return { choice: 'work_ref', outcome: res.ejected ? 'ejected' : 'tech', backfired: res.backfired };
      }

      if (roll < techProb + warnProb) {
        this.session.refWarnings[actor.id] = prevWarnings + 1;
        this.triggerRefSignal('warning', actor);
        recordCrewInfraction(crew, {
          officialId: official?.id || null,
          type: 'warning',
          entityId: actor.id,
          entityName: actor.player.name,
          heatSpike: 5,
        });
        this.playCrowdTension(Math.max(heat, 48));
        if (!isJustified || isWhiningSpam) {
          this.adjustLiveChemistry(side, -1.0);
          if (this.session.refWorkBonus) this.session.refWorkBonus[side] = -1;
          this.addFloat(actor.x, actor.y - 3.4, 'REF WARNING · BAD COMPLAINT (-TRUST)', '#f97316', 1.45);
          this.tacticalTicker = {
            text: `${official?.name || 'REF'} WARNS ${actor.player.lastName.toUpperCase()} — TEAMMATES ROLL EYES (-TRUST)`,
            color: '#f97316',
            timer: 3.4,
          };
          this.logPlay(side, `REF WARNING! ${official?.name || 'Official'} cuts off ${actor.player.lastName}'s protest on an accurate call — teammates frustrated (-Trust).`, 'foul');
          this.emitHUD();
          return { choice: 'work_ref', outcome: 'warning', backfired: true };
        }
        this.addFloat(actor.x, actor.y - 3.4, 'REF WARNING! (SHORT LEASH)', '#f59e0b', 1.4);
        this.tacticalTicker = {
          text: `${official?.name || 'REF'} WARNS ${actor.player.lastName.toUpperCase()}: "THAT'S ENOUGH!"`,
          color: '#fbbf24',
          timer: 3.1,
        };
        this.logPlay(side, `REF WARNING: ${official?.name || 'Official'} holds up a hand to ${actor.player.lastName} — next outburst draws a T.`, 'foul');
        this.emitHUD();
        return { choice: 'work_ref', outcome: 'warning', backfired: false };
      }

      // Avoided warning & tech — NOW check whether the complaint was actually justified or backfired!
      if (isJustified && !isWhiningSpam) {
        bumpSessionHeat(this.session, 3.5);
        if (this.session.refWorkBonus) this.session.refWorkBonus[side] = 1;
        if (!complaints.sparkUsed[side]) {
          this.teamPoiseMod[side] = { val: 0.014, timer: 14 };
        }
        this.addFloat(actor.x, actor.y - 3.1, 'WORKED THE REF! (+50/50 EDGE)', '#35c47a', 1.35);
        this.tacticalTicker = {
          text: `${actor.player.lastName.toUpperCase()} WORKS ${official?.name?.toUpperCase() || 'THE REF'} — EARNS RESPECT ON NEXT CLOSE CALL`,
          color: '#34d399',
          timer: 3.0,
        };
        this.logPlay(side, `${actor.player.lastName} respectfully works ${official?.name || 'the official'} after the ${prompt.callLabel.toLowerCase()}.`, 'coach');
        this.emitHUD();
        return { choice: 'work_ref', outcome: 'worked_ref', backfired: false };
      }

      // Complained about an accurate call (or cried wolf too many times): BACKFIRES even without a tech!
      bumpSessionHeat(this.session, 4.0);
      this.adjustLiveChemistry(side, !isJustified ? -1.4 : -1.0);
      this.teamPoiseMod[side] = { val: -0.015, timer: 14 };
      if (this.session.refWorkBonus) this.session.refWorkBonus[side] = -1;
      this.playCrowdTension(Math.max(heat, 50));
      const fanMsg = side === 'home' ? 'FANS FRUSTRATED' : 'CROWD MOCKS WHINING';
      this.addFloat(actor.x, actor.y - 3.2, `WHINING BACKFIRED (-TRUST)`, '#f97316', 1.45);
      this.tacticalTicker = {
        text: `${actor.player.lastName.toUpperCase()} COMPLAINS ON CLEAN CALL — ${fanMsg} (-TRUST)`,
        color: '#f97316',
        timer: 3.4,
      };
      this.logPlay(side, `${actor.player.lastName} argues an accurate call — ref waves him off, teammates & fans lose patience (-Trust).`, 'foul');
      this.emitHUD();
      return { choice: 'work_ref', outcome: 'backfired_whine', backfired: true };
    }

    // 3. JAW / STARE DOWN — Confront the opponent directly (visible escalation tiers!)
    const nextHeat = bumpSessionHeat(this.session, prompt.callQuality === 'hard_foul' ? 8.5 : 6.5);
    const animLevel = nextHeat >= 80 ? 'scuffle' : nextHeat >= 60 ? 'shove' : 'staredown';
    this.stageConfrontationAnim(actor, opp, animLevel);
    this.playCrowdTension(Math.max(nextHeat, 48));

    // Standing up after a hard/flagrant foul earns locker-room respect; jawing after committing an obvious foul backfires
    let backfiredJaw = false;
    if (prompt.callQuality === 'hard_foul' && prevPlayerComplaints < 2) {
      this.adjustLiveChemistry(side, 0.9);
      if (opp) {
        const oppRes = ensurePlayerPersonality(opp.player).resilience ?? 65;
        if (oppRes < 72) {
          opp.rattledTimer = 18;
          this.addFloat(opp.x, opp.y - 2.6, 'RATTLED!', '#f59e0b', 1.2);
        }
      }
    } else if (!isJustified || isWhiningSpam) {
      backfiredJaw = true;
      this.adjustLiveChemistry(side, -1.2);
      if (opp) {
        const oppComp = ensurePlayerPersonality(opp.player).competitiveness ?? 65;
        if (oppComp >= 70) {
          this.teamPoiseMod[opp.side] = { val: 0.018, timer: 16 };
        }
      }
    }

    const oppTemp = opp ? (ensurePlayerPersonality(opp.player).temperament ?? 50) : 50;
    const scuffleProb = nextHeat >= 62
      ? clamp(
          (nextHeat >= 80 ? 0.36 : 0.16)
          + (temp + oppTemp - 110) * 0.0028
          + (72 - refControl) * 0.0045
          + (prompt.callQuality === 'hard_foul' ? 0.12 : 0),
          0.06,
          0.62,
        )
      : 0;
    const singleTechProb = clamp(
      0.14
      + (60 - refTechThreshold) * 0.0055
      + (temp - 50) * 0.004
      + Math.max(0, nextHeat - 40) * 0.005
      + (prevWarnings >= 1 ? 0.30 : 0)
      + (!isJustified ? 0.12 : 0),
      0.08,
      0.78,
    );
    const jRoll = Math.random();

    if (opp && jRoll < scuffleProb) {
      // DOUBLE-TECH SCUFFLE!
      const aLine = this.session.box?.[side]?.[actor.id];
      const oLine = this.session.box?.[opp.side]?.[opp.id];
      if (aLine) aLine.techs = (aLine.techs || 0) + 1;
      if (oLine) oLine.techs = (oLine.techs || 0) + 1;
      const off = recordCrewInfraction(crew, {
        officialId: official?.id || null,
        type: 'tech',
        entityId: actor.id,
        entityName: actor.player.name,
        heatSpike: 12,
      });
      recordCrewInfraction(crew, {
        officialId: off?.id || null,
        type: 'tech',
        entityId: opp.id,
        entityName: opp.player.name,
        heatSpike: 4,
      });
      this.stageConfrontationAnim(actor, opp, 'scuffle');
      this.triggerRefSignal('tech', actor);
      this.session.dramaIncidents = this.session.dramaIncidents || [];
      this.session.dramaIncidents.push({
        kind: 'scuffle',
        side,
        playerId: actor.id,
        oppPlayerId: opp.id,
        quarter: this.session.quarter,
        clock: this.liveQuarterClock,
      });
      this.showBanner('SCUFFLE!', 'DOUBLE TECHNICALS · PLAYERS SEPARATED', 2.4, '#f97316');
      this.logPlay(side, `SCUFFLE! ${actor.player.name} and ${opp.player.name} shove chest-to-chest — DOUBLE TECHNICALS [${off?.name || 'Ref'}]!`, 'foul');

      if (aLine && aLine.techs >= 2) {
        aLine.ejected = true;
        recordCrewInfraction(crew, { officialId: off?.id || null, type: 'ejection', entityId: actor.id, entityName: actor.player.name, heatSpike: 8 });
        this.subOutEjectedPlayer(actor, '2nd Tech (Scuffle)');
        this.logPlay(side, `${actor.player.name} picks up his 2nd technical and is EJECTED!`, 'foul');
      }
      if (oLine && oLine.techs >= 2) {
        oLine.ejected = true;
        recordCrewInfraction(crew, { officialId: off?.id || null, type: 'ejection', entityId: opp.id, entityName: opp.player.name, heatSpike: 8 });
        this.subOutEjectedPlayer(opp, '2nd Tech (Scuffle)');
        this.logPlay(opp.side, `${opp.player.name} picks up his 2nd technical and is EJECTED!`, 'foul');
      }
      this.emitHUD();
      return { choice: 'jaw', outcome: 'scuffle', backfired: backfiredJaw };
    }

    if (jRoll < scuffleProb + singleTechProb) {
      const res = this.applyLiveTechnical(actor, opp, {
        official,
        isJustified: prompt.callQuality === 'hard_foul',
        isWhiningSpam: isWhiningSpam || backfiredJaw,
        reason: `taunting & jawing at ${opp?.player?.lastName || 'an opponent'}`,
      });
      this.emitHUD();
      return { choice: 'jaw', outcome: res.ejected ? 'ejected' : 'tech', backfired: res.backfired };
    }

    // No tech — Ref warning at Heat >= 55, or intense staredown / shove!
    if (nextHeat >= 55) {
      this.session.refWarnings[actor.id] = prevWarnings + 1;
      this.triggerRefSignal('warning', actor);
      recordCrewInfraction(crew, { officialId: official?.id || null, type: 'warning', entityId: actor.id, entityName: actor.player.name, heatSpike: 4 });
      this.addFloat(actor.x, actor.y - 3.4, nextHeat >= 60 ? 'SHOVE · REF STEPS IN!' : 'JAWING · REF WARNING!', '#f97316', 1.45);
      this.tacticalTicker = {
        text: `${actor.player.lastName.toUpperCase()} & ${opp?.player?.lastName?.toUpperCase() || 'OPP'} JAWING — ${official?.name?.toUpperCase() || 'REF'} ISSUES WARNING`,
        color: '#fb923c',
        timer: 3.3,
      };
      this.logPlay(side, `${nextHeat >= 60 ? 'SHOVES TRADED!' : 'CHIRPING!'} ${actor.player.name} and ${opp?.player?.lastName || 'defender'} go chest-to-chest — ${official?.name || 'ref'} steps in with a warning.`, 'foul');
    } else {
      this.addFloat(actor.x, actor.y - 3.1, backfiredJaw ? 'UNDISCIPLINED JAWING (-TRUST)' : 'STAREDOWN! (+HEAT)', backfiredJaw ? '#f97316' : '#fbbf24', 1.35);
      this.logPlay(side, `${actor.player.name} stares down ${opp?.player?.lastName || 'his man'} after the whistle${backfiredJaw ? ' — teammates dislike the lack of discipline.' : ' — tension rises.'}`, 'foul');
    }
    this.emitHUD();
    return { choice: 'jaw', outcome: animLevel, backfired: backfiredJaw };
  }

  maybeTriggerLiveEscalation(trigger, actorEnt, oppEnt) {
    if (!actorEnt || !oppEnt) return;
    const heat = getSessionHeat(this.session);
    if (heat < 40) return;
    const mates = this.entities.filter(e => e.side === actorEnt.side).map(e => e.player);
    const leads = mates.map(p => ensurePlayerPersonality(p).leadership);
    const floorLeadership = leads.length ? Math.max(...leads) * 0.65 + (leads.reduce((a, b) => a + b, 0) / leads.length) * 0.35 : 65;
    const inc = rollHeatEscalation({
      heat,
      player: actorEnt.player,
      trigger,
      floorLeadership,
      crew: this.session.crew,
      stanceId: this.session.stances?.[actorEnt.side] || 'normal',
    });
    if (!inc || inc.kind === 'flagrant1' || inc.kind === 'flagrant2') return;
    const aLine = this.session.box[actorEnt.side]?.[actorEnt.id];
    const oLine = this.session.box[oppEnt.side]?.[oppEnt.id];
    if (!aLine || aLine.ejected) return;

    const newHeat = bumpSessionHeat(this.session, inc.heatDelta || 6);
    this.playCrowdTension(Math.max(newHeat, 48));

    if (inc.kind === 'shove') {
      this.stageConfrontationAnim(actorEnt, oppEnt, newHeat >= 60 ? 'shove' : 'staredown');
      if (newHeat >= 60) this.triggerRefSignal('warning', actorEnt);
      this.addFloat(actorEnt.x, actorEnt.y - 3.6, newHeat >= 60 ? 'CHIPPY SHOVE!' : 'STAREDOWN!', '#f59e0b', 1.4);
      this.logPlay(actorEnt.side, `CHIPPY! ${actorEnt.player.name} and ${oppEnt.player.lastName} trade shoves and staredowns!`, 'foul');
    } else if (inc.kind === 'tech') {
      this.stageConfrontationAnim(actorEnt, oppEnt, 'jawing');
      this.applyLiveTechnical(actorEnt, oppEnt, {
        isJustified: trigger === 'hard_foul' || trigger === 'missed_call',
        isWhiningSpam: (this.session.refComplaints?.byPlayer?.[actorEnt.id] || 0) >= 2,
        reason: trigger === 'poster_dunk' ? 'taunting after a dunk' : 'losing his cool',
      });
    } else if (inc.kind === 'scuffle') {
      aLine.techs = (aLine.techs || 0) + 1;
      if (oLine) oLine.techs = (oLine.techs || 0) + 1;
      const off = recordCrewInfraction(this.session.crew, { type: 'tech', entityId: actorEnt.id, entityName: actorEnt.player.name, heatSpike: 10 });
      this.stageConfrontationAnim(actorEnt, oppEnt, 'scuffle');
      this.triggerRefSignal('tech', actorEnt);
      this.session.dramaIncidents = this.session.dramaIncidents || [];
      this.session.dramaIncidents.push({ kind: 'scuffle', side: actorEnt.side, playerId: actorEnt.id, oppPlayerId: oppEnt.id, quarter: this.session.quarter, clock: this.liveQuarterClock });
      this.showBanner('SCUFFLE!', 'DOUBLE TECHNICALS · BENCHES HELD BACK', 2.4, '#f97316');
      this.logPlay(actorEnt.side, `SCUFFLE! ${actorEnt.player.name} and ${oppEnt.player.name} lock up — double technicals [${off?.name || 'Ref'}]!`, 'foul');
      if (aLine.techs >= 2) { aLine.ejected = true; this.subOutEjectedPlayer(actorEnt, '2nd Tech (Scuffle)'); }
      if (oLine && oLine.techs >= 2) { oLine.ejected = true; this.subOutEjectedPlayer(oppEnt, '2nd Tech (Scuffle)'); }
    } else if (inc.kind === 'fight') {
      aLine.techs = (aLine.techs || 0) + 2; aLine.ejected = true;
      if (oLine) { oLine.techs = (oLine.techs || 0) + 2; oLine.ejected = true; }
      recordCrewInfraction(this.session.crew, { type: 'ejection', entityId: actorEnt.id, entityName: actorEnt.player.name, heatSpike: 15 });
      this.stageConfrontationAnim(actorEnt, oppEnt, 'scuffle');
      this.triggerRefSignal('tech', actorEnt);
      this.session.dramaIncidents = this.session.dramaIncidents || [];
      this.session.dramaIncidents.push({ kind: 'fight', side: actorEnt.side, playerId: actorEnt.id, oppPlayerId: oppEnt.id, quarter: this.session.quarter, clock: this.liveQuarterClock });
      this.showBanner('ON-COURT FIGHT!', `${actorEnt.player.lastName.toUpperCase()} & ${oppEnt.player.lastName.toUpperCase()} EJECTED!`, 3.0, '#e35d56');
      this.logPlay(actorEnt.side, `BRAWL! ${actorEnt.player.name} and ${oppEnt.player.name} exchange punches — both EJECTED!`, 'foul');
      this.subOutEjectedPlayer(actorEnt, 'Fighting Ejection');
      this.subOutEjectedPlayer(oppEnt, 'Fighting Ejection');
    }
    this.emitHUD();
  }

  triggerShoulderLower() {
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    const e = holder && holder.side === this.userSide ? holder : this.getEntity(this.controlledId);
    if (!e || this.ball.holderId !== e.id || e.turbo < 8 || (e.anim && e.anim.timer > 0.05)) return;

    const atkR = this.attackRight(e.side);
    const hx = atkR ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
    const hy = COURT_DIMS.HOOP_Y;
    const toHoopAng = Math.atan2(hy - e.y, hx - e.x);
    const spd = Math.hypot(e.vx, e.vy);
    const onTheRun = spd > 4.2 && !e.isPosting;

    e.turbo = Math.max(0, e.turbo - 11);
    this.onTutorialEvent?.('shoulder');
    const dirSign = Math.cos(toHoopAng) >= 0 ? 1 : -1;
    const dur = onTheRun ? 0.32 : 0.36;
    e.anim = { type: onTheRun ? 'shoulder_drive' : 'shoulder_post', timer: dur, duration: dur, dir: dirSign };

    if (onTheRun) {
      e.vx += Math.cos(toHoopAng) * 12;
      e.vy += Math.sin(toHoopAng) * 12;
    } else {
      e.x = clamp(e.x + Math.cos(toHoopAng) * 1.4, 2, L - 2);
      e.y = clamp(e.y + Math.sin(toHoopAng) * 1.4, 2, W - 2);
    }

    const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
    const nearest = [...opps].sort((a, b) => dist(e.x, e.y, a.x, a.y) - dist(e.x, e.y, b.x, b.y))[0];
    const eLine = this.session.box[e.side]?.[e.id];
    if (eLine) eLine.drives = (eLine.drives || 0) + 1;

    if (nearest && dist(e.x, e.y, nearest.x, nearest.y) < 4.5) {
      const dLine = this.session.box[nearest.side]?.[nearest.id];
      if (dLine) dLine.poaMatchups = (dLine.poaMatchups || 0) + 1;

      const str = e.player.attrs.strength ?? 65;
      const offSkill = onTheRun ? (e.player.attrs.handle ?? 65) : (e.player.attrs.post ?? 60);
      const offPower = str * 0.55 + offSkill * 0.45;

      const dStr = nearest.player.attrs.strength ?? 65;
      const dSkill = onTheRun
        ? ((nearest.player.attrs.defDiscipline ?? nearest.player.attrs.defIQ) * 0.55 + (nearest.player.attrs.poaD ?? nearest.player.attrs.perimD) * 0.45)
        : (nearest.player.attrs.intD ?? 65);
      const defSet = nearest.isDefStance || Math.hypot(nearest.vx, nearest.vy) < 3.2;
      const defPower = dStr * 0.52 + dSkill * 0.48 + (defSet ? 8 : -8);

      // Charge check when lowering shoulder into a set defender
      const chargeChance = onTheRun && defSet
        ? clamp(0.14 + (defPower - offPower) * 0.006, 0.06, 0.34)
        : (!onTheRun && defSet ? clamp(0.07 + (defPower - offPower) * 0.004, 0.03, 0.20) : 0.02);

      if (Math.random() < chargeChance) {
        const chTruth = Math.random() < 0.34 ? 'wrong' : Math.random() < 0.68 ? 'marginal' : 'correct';
        if (canTeamChallenge(this.session, e.side) && (chTruth !== 'correct' || Math.random() < 0.30)) {
          const play = buildChallengePrompt({
            kind: 'block_charge',
            affectedSide: e.side,
            callLabel: 'Charging Foul (Block/Charge)',
            description: `Offensive charge called on ${e.player.name} driving into ${nearest.player.lastName}.`,
            truth: chTruth,
            player: e.player,
            official: this.session.crew?.members?.[0] || null,
            quarter: this.session.quarter,
            clock: Math.floor(this.liveQuarterClock),
            scoreDiff: this.session.homeScore - this.session.awayScore,
            meta: { foulerPf: (eLine?.pf || 0) + 1 },
          });
          this.offerLiveChallenge(
            play,
            () => {
              this.addFloat(nearest.x, nearest.y - 2.6, 'OVERTURNED · BLOCKING FOUL!', '#35c47a', 1.45);
              this.callFoul(nearest, e, 'blocking', { fts: 2 });
            },
            () => this.callFoul(e, nearest, 'charging'),
          );
          return;
        }
        this.callFoul(e, nearest, 'charging');
        return;
      }

      if (offPower >= defPower - 6) {
        // Bully-ball bump / post back-down!
        const push = onTheRun ? 14 : 9.5;
        nearest.vx += Math.cos(toHoopAng) * push;
        nearest.vy += Math.sin(toHoopAng) * push;
        nearest.stunTimer = 0.62;
        nearest.anim = { type: 'bump', timer: 0.28, duration: 0.28, dir: dirSign };
        if (eLine) eLine.blowBys = (eLine.blowBys || 0) + 1;
        if (dLine) dLine.blowByAllowed = (dLine.blowByAllowed || 0) + 1;
        this.addFloat(nearest.x, nearest.y - 2.2, onTheRun ? 'BULLY BUMP!' : 'BACK DOWN!', '#e5a343', 1.05);
        this.spawnBurst(nearest.x, nearest.y, '#e5a343', 8);
        if (onTheRun) {
          this.checkLivePhysicalInjury(nearest, 'contact', { contactIntensity: 1.05 });
        }
      } else if (!defSet && Math.random() < 0.24) {
        const blkTruth = Math.random() < 0.32 ? 'wrong' : Math.random() < 0.65 ? 'marginal' : 'correct';
        if (canTeamChallenge(this.session, nearest.side) && (blkTruth !== 'correct' || Math.random() < 0.28)) {
          const play = buildChallengePrompt({
            kind: 'block_charge',
            affectedSide: nearest.side,
            callLabel: 'Blocking Foul (Block/Charge)',
            description: `Defensive blocking foul called on ${nearest.player.name} against ${e.player.lastName}.`,
            truth: blkTruth,
            player: nearest.player,
            official: this.session.crew?.members?.[0] || null,
            quarter: this.session.quarter,
            clock: Math.floor(this.liveQuarterClock),
            scoreDiff: this.session.homeScore - this.session.awayScore,
            meta: { foulerPf: (dLine?.pf || 0) + 1 },
          });
          this.offerLiveChallenge(
            play,
            () => {
              this.addFloat(e.x, e.y - 2.6, 'OVERTURNED · OFFENSIVE CHARGE!', '#35c47a', 1.45);
              this.callFoul(e, nearest, 'charging');
            },
            () => this.callFoul(nearest, e, 'blocking'),
          );
          return;
        }
        this.callFoul(nearest, e, 'blocking');
        return;
      } else {
        this.addFloat(e.x, e.y - 2.0, 'STONEWALLED', '#8892a0', 0.85);
      }
    }
    sfx.dribble();
  }

  triggerJumpOrContest() {
    const e = this.getEntity(this.controlledId);
    if (!e || e.z > 0.1) return;
    this.onTutorialEvent?.('block');
    e.turbo = Math.max(0, e.turbo - 6);
    e.vz = 11.5;
  }

  switchDefender() {
    const mine = this.getTeamEntities(this.userSide);
    const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
    const tx = holder ? holder.x : this.ball.x;
    const ty = holder ? holder.y : this.ball.y;
    const sorted = [...mine].sort((a, b) => dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty));
    if (sorted.length >= 2) {
      this.controlledId = sorted[0].id === this.controlledId ? sorted[1].id : sorted[0].id;
    } else if (sorted[0]) {
      this.controlledId = sorted[0].id;
    }
  }

  logPlay(side, text, type = 'normal') {
    const sec = Math.max(0, Math.floor(this.liveQuarterClock));
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    this.session.pbp.unshift({
      id: this.session.pbp.length + 1,
      q: this.session.quarter > 4 ? `OT${this.session.quarter - 4}` : `Q${this.session.quarter}`,
      clock: `${m}:${r.toString().padStart(2, '0')}`,
      side,
      text,
      type,
      homeScore: this.session.homeScore,
      awayScore: this.session.awayScore,
    });
    if (this.session.pbp.length > 200) this.session.pbp.pop();
  }

  update(dt) {
    // Update timers
    this.stealCooldown = Math.max(0, this.stealCooldown - dt);
    this.assistTimer = Math.max(0, this.assistTimer - dt);
    this.bumpCooldown = Math.max(0, (this.bumpCooldown || 0) - dt);
    this.crowdTensionCooldown = Math.max(0, (this.crowdTensionCooldown || 0) - dt);
    this.ball.pickupLock = Math.max(0, (this.ball.pickupLock || 0) - dt);
    this.netWave.left = Math.max(0, this.netWave.left - dt * 2.2);
    this.netWave.right = Math.max(0, this.netWave.right - dt * 2.2);
    if (this.banner.timer > 0) this.banner.timer -= dt;
    if (this.shotMeter.releaseFlash > 0) this.shotMeter.releaseFlash -= dt * 1.6;
    if (this.refSignal) {
      this.refSignal.timer -= dt;
      if (this.refSignal.timer <= 0) this.refSignal = null;
    }
    if (this.teamPoiseMod) {
      for (const s of ['home', 'away']) {
        if (this.teamPoiseMod[s]?.timer > 0) {
          this.teamPoiseMod[s].timer = Math.max(0, this.teamPoiseMod[s].timer - dt);
          if (this.teamPoiseMod[s].timer <= 0) this.teamPoiseMod[s].val = 0;
        }
      }
    }
    if (this.reactionPrompt) {
      this.reactionPrompt.timer -= dt;
      if (this.reactionPrompt.timer <= 0) {
        const expired = this.reactionPrompt;
        this.reactionPrompt = null;
        this.autoResolveReaction(expired);
      }
    }

    // Float texts & particles (float upward in screen-space regardless of camera rotation)
    const upX = -Math.sin(this.camRot) * 3.5;
    const upY = -Math.cos(this.camRot) * 3.5;
    this.floatTexts = this.floatTexts.filter(f => {
      f.life -= dt;
      f.x += upX * dt;
      f.y += upY * dt;
      return f.life > 0;
    });
    this.particles = this.particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92; p.vy *= 0.92;
      return p.life > 0;
    });

    if (this.phase === 'deadball') {
      for (const e of this.entities) {
        if (e.anim) {
          e.anim.timer -= dt;
          if (e.anim.timer <= 0) e.anim = null;
        }
      }
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) {
        const spot = this.pendingInboundSpot;
        const opts = this.pendingInboundOpts;
        this.pendingInboundSpot = null;
        this.pendingInboundOpts = null;
        this.setupPossession(this.inboundTeam, false, spot, opts);
      }
      return;
    }
    if (this.phase === 'freethrow') {
      for (const e of this.entities) {
        if (e.anim && ['staredown', 'jawing', 'shove', 'shoved_recoil'].includes(e.anim.type)) {
          e.anim.timer -= dt;
          if (e.anim.timer <= 0) e.anim = null;
        }
      }
      this.updateFreeThrow(dt);
      this.updateBall(dt);
      return;
    }
    if (this.phase === 'ended') return;

    // Inbound pass execution (baseline, sideline, or midcourt)
    if (this.phase === 'inbound') {
      this.inboundTimer -= dt;
      if (this.inboundTimer <= 0) {
        const inb = this.getEntity(this.inbounderId);
        const tgt = this.getEntity(this.inboundTargetId) || this.getTeamEntities(this.possession).find(x => x.id !== this.inbounderId);
        this.phase = 'play';
        this.inbounderId = null;
        if (inb && tgt) {
          this.passBall(inb, tgt, true);
          // Step inbounder cleanly onto the court after releasing throw-in
          inb.x = clamp(inb.x, 2.2, L - 2.2);
          inb.y = clamp(inb.y, 2.2, W - 2.2);
        }
      }
    }

    // Clocks (shot clock paused during inbound throw)
    this.liveQuarterClock -= dt;
    this.session.clock = (this.liveQuarterClock / this.quarterSec) * 720;
    if (this.phase === 'play' && (this.ball.state === 'held' || this.ball.state === 'pass')) {
      this.shotClock -= dt;
    }

    // Track minutes played (scaled to realistic 48-min NBA pacing)
    const minInc = (dt / 60) * this.minScale;
    this.entities.forEach(e => {
      const line = this.session.box[e.side]?.[e.id];
      if (line) {
        line.min += minInc;
        line.stamina = Math.max(45, line.stamina - minInc * 1.15);
      }
    });

    // Shot meter progression (commit jump after 155ms hold so quick taps stay Shot Fake / Pivot Drag)
    if (this.shotMeter.active) {
      const shooter = this.getEntity(this.shotMeter.playerId);
      if (shooter && !this.shotMeter.committedJump && performance.now() - (this.shotMeter.pressTime || 0) >= 155) {
        this.commitShotJump(shooter, this.shotMeter);
      }
      const speed = this.shotMeter.isThree ? 1.08 : 1.28;
      this.shotMeter.value += dt * speed * this.shotMeter.dir;
      if (this.shotMeter.value >= 1.0) {
        this.shotMeter.value = 1.0;
        this.shotMeter.dir = -1;
      } else if (this.shotMeter.value <= 0.0) {
        this.releaseUserShot();
      }
    }

    // Shot clock violation (NBA Rule 10: sideline, no nearer baseline than FT line extended)
    if (this.shotClock <= 0) {
      sfx.buzzer();
      const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
      this.callViolation('SHOT CLOCK', this.possession, holder, '24-second shot clock violation!', 'violation', { x: holder?.x ?? this.ball.x, y: holder?.y ?? this.ball.y });
      return;
    }

    // NBA Live Rules: 8-Sec Backcourt, Over-and-Back, 5-Sec Post, 3-Sec Key (Offense & Defense)
    if (this.phase === 'play') {
      const atkRight = this.attackRight(this.possession);
      const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
      const ballX = holder ? holder.x : this.ball.x;

      // 8-Second Backcourt & Over-and-Back (NBA Rule 8: midcourt sideline throw-in)
      if (!this.crossedHalfcourt) {
        const inFront = atkRight ? ballX > L / 2 + 1.2 : ballX < L / 2 - 1.2;
        if (inFront) {
          this.crossedHalfcourt = true;
        } else if (this.ball.state === 'held' || this.ball.state === 'pass') {
          this.backcourtTimer -= dt;
          if (this.backcourtTimer <= 0) {
            this.callViolation('8-SEC VIOLATION', this.possession, holder, '8-second backcourt violation!', 'midcourt', { x: L / 2, y: holder?.y ?? this.ball.y });
            return;
          }
        }
      } else if (holder && holder.side === this.possession) {
        const backInBackcourt = atkRight ? holder.x < L / 2 - 1.4 : holder.x > L / 2 + 1.4;
        if (backInBackcourt) {
          this.callViolation('BACKCOURT', this.possession, holder, `${holder.player.lastName} commits an over-and-back violation!`, 'midcourt', { x: L / 2, y: holder.y });
          return;
        }
      }

      // 5-Second Back-to-the-Basket
      if (holder && holder.isPosting && (atkRight ? holder.x > 66 : holder.x < 28)) {
        this.postBackTimer = (this.postBackTimer || 0) + dt;
        if (this.postBackTimer >= 5.0) {
          this.callViolation('5-SEC POST', this.possession, holder, `${holder.player.lastName} called for 5-second back-to-the-basket!`, 'violation', { x: holder.x, y: holder.y });
          return;
        }
      } else {
        this.postBackTimer = 0;
      }

      // 3-Second Offensive & Defensive Key Violations (paused while shot is in the air)
      if (this.ball.state !== 'shot') {
        const inAtkKey = (ent) => {
          if (ent.y < 17 || ent.y > 33) return false;
          return atkRight ? (ent.x >= L - 19 && ent.x <= L) : (ent.x >= 0 && ent.x <= 19);
        };
        const offTeam = this.getTeamEntities(this.possession);
        const ballInKey = inAtkKey({ x: this.ball.x, y: this.ball.y });

        for (const ent of this.entities) {
          if (ent.side === this.possession) {
            if (inAtkKey(ent)) {
              ent.offKeyTimer = (ent.offKeyTimer || 0) + dt;
              if (ent.offKeyTimer >= 3.0) {
                this.callViolation('3-SEC OFFENSE', this.possession, ent, `${ent.player.lastName} called for offensive 3 seconds!`, 'violation', { x: ent.x, y: ent.y });
                return;
              }
            } else {
              ent.offKeyTimer = 0;
            }
          } else {
            const guardingClose = offTeam.some(o => dist(ent.x, ent.y, o.x, o.y) < 5.8);
            if (inAtkKey(ent) && !guardingClose && !ballInKey) {
              ent.defKeyTimer = (ent.defKeyTimer || 0) + dt;
              if (ent.defKeyTimer >= 3.0) {
                this.awardDefThreeSec(ent);
                return;
              }
            } else {
              ent.defKeyTimer = 0;
            }
          }
        }
      }
    }

    // End of quarter check
    if (this.liveQuarterClock <= 0) {
      sfx.buzzer();
      this.handleQuarterEnd();
      return;
    }

    // Screen timer update
    if (this.screenActive) {
      this.screenActive.timer -= dt;
      const scr = this.getEntity(this.screenActive.screenerId);
      const holder = this.ball.holderId && this.getEntity(this.ball.holderId);
      const scrSet = scr?.player.attrs.screenSetting ?? 65;
      const rollReadyTime = 3.0 + (scrSet / 100) * 0.7;
      if (scr && holder && dist(scr.x, scr.y, holder.x, holder.y) < 3.8 && !this.screenActive.rolled && this.screenActive.timer < rollReadyTime) {
        this.screenActive.rolled = true;
      }
      if (this.screenActive.timer <= 0) this.screenActive = null;
    }

    // Advance tactical possession clock, P&R switch timer, and live broadcast ticker
    if (this.tactics) {
      this.tactics.possessionElapsed = (this.tactics.possessionElapsed || 0) + dt;
      if (this.tactics.switchPairs) {
        this.tactics.switchPairs.timer -= dt;
        if (this.tactics.switchPairs.timer <= 0) this.tactics.switchPairs = null;
      }
    }
    if (this.tacticalTicker) {
      this.tacticalTicker.timer -= dt;
      if (this.tacticalTicker.timer <= 0) this.tacticalTicker = null;
    }

    // Update entities
    for (const e of this.entities) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.rattledTimer > 0) e.rattledTimer = Math.max(0, e.rattledTimer - dt);
      if (e.driveKickBoostTimer > 0) e.driveKickBoostTimer = Math.max(0, e.driveKickBoostTimer - dt);
      if (e.catchShootTimer > 0) e.catchShootTimer = Math.max(0, e.catchShootTimer - dt);
      if (e.aiStealCooldown > 0) e.aiStealCooldown = Math.max(0, e.aiStealCooldown - dt);
      if (e.dribbleRecovery > 0 && e.id !== this.controlledId) e.dribbleRecovery = Math.max(0, e.dribbleRecovery - dt);
      if (e.anim) {
        e.anim.timer -= dt;
        if (e.anim.timer <= 0) e.anim = null;
      }
      if (e.z > 0 || e.vz > 0) {
        e.z += e.vz * dt;
        e.vz -= 28 * dt;
        if (e.z <= 0) {
          e.z = 0; e.vz = 0;
          if (e.side !== this.possession) e.stunTimer = Math.max(e.stunTimer || 0, 0.25);
        }
      }
      if (e.id === this.inbounderId) {
        e.vx = 0; e.vy = 0;
      } else if (e.id === this.controlledId && this.userSide !== 'spectate') {
        this.updateUserEntity(e, dt);
      } else {
        e.isPosting = false;
        e.isDefStance = false;
        this.updateAIEntity(e, dt);
      }

      // Soft invisible boundary barrier for ball handlers so it's hard to accidentally dribble out of bounds
      const isDribbler = this.phase === 'play' && this.ball.state === 'held' && this.ball.holderId === e.id && e.id !== this.inbounderId;
      if (isDribbler && e.stunTimer <= 0) {
        const margin = 2.1;
        const pushingEdge = (e.x <= margin && e.vx < -2.5) || (e.x >= L - margin && e.vx > 2.5)
          || (e.y <= margin && e.vy < -2.5) || (e.y >= W - margin && e.vy > 2.5);
        e.edgePushTimer = pushingEdge ? (e.edgePushTimer || 0) + dt : 0;
        if (e.edgePushTimer < 0.72) {
          if (e.x < margin && e.vx < 0) e.vx *= 0.08;
          if (e.x > L - margin && e.vx > 0) e.vx *= 0.08;
          if (e.y < margin && e.vy < 0) e.vy *= 0.08;
          if (e.y > W - margin && e.vy > 0) e.vy *= 0.08;
        }
      } else {
        e.edgePushTimer = 0;
      }

      // Integrate position (invisible cushion keeps normal dribbles inside 1.35ft unless forced/bumped)
      const keepIn = isDribbler && e.stunTimer <= 0 && (e.edgePushTimer || 0) < 0.72;
      const minX = keepIn ? 1.35 : 0.4;
      const maxX = keepIn ? L - 1.35 : L - 0.4;
      const minY = keepIn ? 1.35 : 0.4;
      const maxY = keepIn ? W - 1.35 : W - 0.4;
      e.x = clamp(e.x + e.vx * dt, minX, maxX);
      e.y = clamp(e.y + e.vy * dt, minY, maxY);
      const spd = Math.hypot(e.vx, e.vy);
      const isShotOrPassAnim = Boolean(
        e.anim && e.anim.timer > 0 && (
          e.anim.type === 'jumper' || e.anim.type === 'layup' || e.anim.type === 'dunk'
          || e.anim.type === 'reverse_layup' || e.anim.type === 'floater'
          || e.anim.type === 'post_hook' || e.anim.type === 'fadeaway' || e.anim.type === 'pass'
        )
      );
      const lockMoveFacing = Boolean(
        e.anim && e.anim.timer > 0 && typeof e.anim.startFacing === 'number'
        && (DRIBBLE_MOVES[e.anim.type] || e.anim.type === 'pump_fake' || e.anim.type === 'pivot_drag' || isShotOrPassAnim)
      );
      let targetFacing = e.facing;
      if (e.isPosting) {
        targetFacing = this.attackRight(e.side) ? Math.PI : 0;
        e.runPhase = spd > 0.8 ? (e.runPhase || 0) + spd * dt * 0.35 : 0;
      } else if (lockMoveFacing) {
        targetFacing = e.anim.startFacing;
        e.runPhase = spd > 1.2 ? (e.runPhase || 0) + spd * dt * 0.32 : 0;
      } else if (e.side !== this.possession) {
        // NBA Defense: always maintain Ball-You-Man vision triangle!
        const toBallX = this.ball.x - e.x;
        const toBallY = this.ball.y - e.y;
        const toBallLen = Math.hypot(toBallX, toBallY) || 1;
        if (e.isDefStance || toBallLen < 9.0) {
          targetFacing = Math.atan2(toBallY, toBallX);
        } else {
          const oppMates = this.getTeamEntities(this.possession);
          const myMark = oppMates.find(o => o.slot === e.slot) || oppMates[0];
          if (myMark) {
            const toMarkX = myMark.x - e.x;
            const toMarkY = myMark.y - e.y;
            const toMarkLen = Math.hypot(toMarkX, toMarkY) || 1;
            const bx = (toBallX / toBallLen) * 0.65 + (toMarkX / toMarkLen) * 0.35;
            const by = (toBallY / toBallLen) * 0.65 + (toMarkY / toMarkLen) * 0.35;
            targetFacing = Math.atan2(by, bx);
          } else {
            targetFacing = Math.atan2(toBallY, toBallX);
          }
        }
        e.runPhase = spd > 0.8 ? (e.runPhase || 0) + spd * dt * (e.isDefStance ? 0.48 : 0.42) : 0;
      } else if (this.ball.holderId === e.id) {
        // Ball handler: face the attacking basket when probing, or sprint vector when driving hard
        const hx = this.attackRight(e.side) ? COURT_DIMS.HOOP_X_RIGHT : COURT_DIMS.HOOP_X_LEFT;
        const hy = COURT_DIMS.HOOP_Y;
        targetFacing = spd > 4.2 ? Math.atan2(e.vy, e.vx) : Math.atan2(hy - e.y, hx - e.x);
        e.runPhase = spd > 1.0 ? (e.runPhase || 0) + spd * dt * 0.42 : 0;
      } else {
        // Off-ball offense: face velocity when sprinting into a cut, otherwise square eyes & chest to the ball!
        targetFacing = spd > 3.6
          ? Math.atan2(e.vy, e.vx)
          : Math.atan2(this.ball.y - e.y, this.ball.x - e.x);
        e.runPhase = spd > 0.9 ? (e.runPhase || 0) + spd * dt * 0.42 : 0;
      }
      if (typeof targetFacing === 'number' && Number.isFinite(targetFacing)) {
        if (lockMoveFacing) {
          e.facing = targetFacing;
        } else {
          let diff = targetFacing - (e.facing || 0);
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.facing = (e.facing || 0) + diff * Math.min(1, dt * 12.0);
        }
      }
    }

    // Ball handler stepped out of bounds check (NBA Rule 8: exact crossing spot)
    if (this.phase === 'play' && this.ball.state === 'held' && this.ball.holderId) {
      const h = this.getEntity(this.ball.holderId);
      if (h && (h.x < 1.05 || h.x > L - 1.05 || h.y < 1.05 || h.y > W - 1.05)) {
        this.callViolation('OUT OF BOUNDS', h.side, h, `${h.player.lastName} stepped out of bounds!`, 'oob', { x: h.x, y: h.y });
        return;
      }
    }

    // Meaningful body contact & collision separation
    for (let i = 0; i < this.entities.length; i++) {
      for (let j = i + 1; j < this.entities.length; j++) {
        const a = this.entities[i], b = this.entities[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.radius + b.radius + 0.15;
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.5;
          const nx = dx / d, ny = dy / d;
          const screenerLock = this.screenActive && (a.id === this.screenActive.screenerId || b.id === this.screenActive.screenerId);
          if (screenerLock && a.side !== b.side) {
            const scr = a.id === this.screenActive.screenerId ? a : b;
            const def = scr === a ? b : a;
            const scrSet = scr.player.attrs.screenSetting ?? scr.player.attrs.strength ?? 65;
            if (Math.hypot(scr.vx, scr.vy) > 6.8 && this.bumpCooldown <= 0 && Math.random() < clamp(0.018 - ((scrSet - 60) * 0.00025), 0.005, 0.025)) {
              this.bumpCooldown = 3.5;
              this.screenActive = null;
              this.callFoul(scr, def, 'charging');
              return;
            }
            const scrPower = scrSet * 0.60 + scr.player.attrs.strength * 0.30 + scr.player.attrs.offIQ * 0.10;
            const liveCtx = this._gameContext;
            const backlineCallout = (liveCtx?.defSide === def.side && liveCtx?.defAura?.leaderId && liveCtx?.defAura?.isBackline) ? 8 : 0;
            const defNav = (def.player.attrs.screenNav ?? def.player.attrs.perimD) * 0.58 + (def.player.attrs.hipFluidity ?? def.player.attrs.speed) * 0.24 + def.player.attrs.defIQ * 0.18 + backlineCallout;
            const skinnyChance = defNav >= scrPower - 4 ? clamp(0.26 + (defNav - scrPower) * 0.016, 0.14, 0.72) : 0.08;
            if (Math.random() < skinnyChance) {
              // Defender gets skinny and slips through cleanly!
              def.x += (def === b ? 1 : -1) * nx * push * 0.9;
              def.y += (def === b ? 1 : -1) * ny * push * 0.9;
            } else {
              // Solid NBA screen creates real separation for the ball handler!
              const pushMult = clamp(1.5 + (scrPower - defNav) * 0.018, 1.25, 2.2);
              if (a.id === this.screenActive.screenerId) { b.x += nx * push * pushMult; b.y += ny * push * pushMult; }
              else { a.x -= nx * push * pushMult; a.y -= ny * push * pushMult; }
              const stunDur = clamp(0.35 + (scrPower - defNav) * 0.012, 0.30, 0.80);
              if (def.stunTimer < 0.2) {
                def.stunTimer = stunDur;
              }
            }
          } else if (a.side !== b.side && (a.id === this.ball.holderId || b.id === this.ball.holderId)) {
            // Directional 1v1 body contact: defenders must be SQUARELY in front of the driver's path to cut them off!
            const off = a.id === this.ball.holderId ? a : b;
            const def = off === a ? b : a;
            const offSpd = Math.hypot(off.vx, off.vy);
            const poa = def.player.attrs.poaD ?? def.player.attrs.perimD;
            const hip = def.player.attrs.hipFluidity ?? def.player.attrs.speed;
            const defPower = poa * 0.45 + def.player.attrs.strength * 0.35 + hip * 0.2 + (def.isDefStance ? 7 : 0) - (def.turbo < 20 ? 12 : 0);
            const offPower = off.player.attrs.strength * 0.45 + off.player.attrs.handle * 0.30 + off.player.attrs.speed * 0.25;

            // Measure whether defender is squarely ahead of the driver's velocity vector
            const toDefX = (def.x - off.x) / d;
            const toDefY = (def.y - off.y) / d;
            const squareDot = offSpd > 0.5 ? ((off.vx / offSpd) * toDefX + (off.vy / offSpd) * toDefY) : 0;
            const isSquaredUp = def.isDefStance && def.stunTimer <= 0 && squareDot > 0.62;

            if (isSquaredUp && defPower >= offPower + 5 && offSpd > 6.2) {
              // Defender beats the driver to the spot & walls up the driving lane!
              off.vx *= 0.58; off.vy *= 0.58;
              off.x += (off === a ? -1 : 1) * nx * push * 1.15;
              off.y += (off === a ? -1 : 1) * ny * push * 1.15;
              if (this.bumpCooldown <= 0) {
                this.bumpCooldown = 1.65;
                // Hard chest bump can jar the ball loose on low handle or tired legs
                const bobbleRisk = (off.player.attrs.handle < 66 || off.turbo < 15) ? 0.16 : 0.035;
                if (Math.random() < bobbleRisk && this.ball.state === 'held') {
                  this.launchLooseBall({
                    x: this.ball.x,
                    y: this.ball.y,
                    z: Math.max(1.5, this.ball.z || 2.0),
                    vx: (off.vx || 0) * 1.15 + Math.cos(off.facing) * 6.0,
                    vy: (off.vy || 0) * 1.15 + Math.sin(off.facing) * 6.0,
                    vz: -3.2,
                    contact: {
                      type: 'still_body',
                      nx: off.x - def.x,
                      ny: off.y - def.y,
                      nz: 0.25,
                      hx: def.vx || 0,
                      hy: def.vy || 0,
                      hz: 0,
                      hitOffset: rand(-0.35, 0.35),
                      side: def.side,
                      playerId: def.id,
                      playerName: def.player.lastName,
                    },
                    pickupLock: 0.18,
                    lastLooseFromSide: off.side,
                    lastTouchedSide: def.side,
                    lastTouchedBy: def.id,
                  });
                  this.addFloat(off.x, off.y - 2.6, 'BOBBLE!', '#e35d56', 1.0);
                }
              }
            } else if ((offPower > defPower + 4 || squareDot <= 0.62) && offSpd > 6.0) {
              // Driver turns the corner / gets a step past the defender's hip without losing speed!
              def.x += (def === b ? 1 : -1) * nx * push * 1.55;
              def.y += (def === b ? 1 : -1) * ny * push * 1.55;
              if (offPower > defPower + 8) {
                def.stunTimer = Math.max(def.stunTimer, 0.18);
              }
            } else {
              a.x -= nx * push; a.y -= ny * push;
              b.x += nx * push; b.y += ny * push;
            }
          } else {
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
          }
        }
      }
    }

    // Update ball physics & smooth broadcast camera
    this.updateBall(dt);
    this.updateCamera(dt);

    // Emit HUD ~10 Hz
    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHUD();
    }
  }

  updateUserEntity(e, dt) {
    let rawX = this.touchMove?.x || 0, rawY = this.touchMove?.y || 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawX += 1;
    const worldDir = this.screenDirToWorld(rawX, rawY);
    const ix = worldDir.x, iy = worldDir.y;
    const rawLen = Math.hypot(ix, iy);
    const len = Math.min(1, rawLen);
    const hasBall = this.ball.holderId === e.id;
    const zHeld = this.keys.has('KeyZ') || this.keys.has('ControlLeft') || this.touchStance;
    const postHeld = hasBall && zHeld && !this.shotMeter.active;
    const defStanceHeld = !hasBall && e.side !== this.possession && zHeld;
    e.isPosting = postHeld;
    e.isDefStance = defStanceHeld;

    const sprinting = !postHeld && !defStanceHeld && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && len > 0.1 && e.turbo > 4 && !this.shotMeter.active;
    if (len > 0.2) this.onTutorialEvent?.('move');
    if (sprinting) this.onTutorialEvent?.('sprint');
    if (postHeld) this.onTutorialEvent?.('postUp');
    if (defStanceHeld) this.onTutorialEvent?.('defStance');
    if (sprinting) e.turbo = Math.max(0, e.turbo - dt * 28);
    else if (defStanceHeld && len > 0.1) e.turbo = Math.max(0, e.turbo - dt * 12);
    else e.turbo = Math.min(100, e.turbo + dt * 19);

    const latAttr = e.player.attrs.lateral ?? e.player.attrs.speed;
    const hipAttr = e.player.attrs.hipFluidity ?? e.player.attrs.speed;
    const speedBase = 16.5 + (e.player.attrs.speed / 100) * 8.5;
    let maxSpd = speedBase * (postHeld ? 0.58 : sprinting ? 1.34 : 1.0) * (hasBall ? 0.92 : 1.0) * (this.shotMeter.active ? 0.25 : 1.0);
    const uInjPen = getPlayerInjuryAttrPenalties(e.player);
    if (uInjPen.active && uInjPen.penalties.speed) {
      maxSpd *= clamp(1 + uInjPen.penalties.speed * 0.014, 0.78, 1.0);
    }
    let accel = 11.5;

    if (defStanceHeld) {
      const staminaMult = e.turbo < 20 ? 0.62 : 1.0;
      const latSpd = 12.5 + (latAttr / 100) * 7.5 + (e.player.attrs.speed / 100) * 3.0;
      maxSpd = latSpd * staminaMult;
      accel = (11.0 + (hipAttr / 100) * 8.5) * staminaMult;
    }

    e.dribbleRecovery = Math.max(0, (e.dribbleRecovery || 0) - dt);
    const nx = rawLen > 1 ? ix / rawLen : ix;
    const ny = rawLen > 1 ? iy / rawLen : iy;

    // 4-Limb Footwork & Dribble Hand Speed Geometry:
    // Driving right pushes off Left Leg; driving left pushes off Right Leg; weak off-hand slows full-pace drives!
    if (rawLen > 0.08) {
      const footBio = evaluateDriveAndFootwork(e, nx, ny, false);
      e.activePushLeg = footBio.pushLeg;
      maxSpd *= footBio.speedMult;
    }
    if (hasBall) {
      ensureEntityDribbleState(e, getEffectiveLimbs(e.player).dominantHand);
      const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
      let nearestDef = null;
      let bestDefD = 8.0;
      for (const df of opps) {
        const dd = dist(e.x, e.y, df.x, df.y);
        if (dd < bestDefD) { bestDefD = dd; nearestDef = df; }
      }
      const prot = evaluateDribbleProtection(e, nearestDef, W);
      e.handProtected = !prot.exposed;
      e.handExposed = prot.exposed;
      maxSpd *= prot.speedMult;

      // Triple Threat -> Live Dribble transition when pushing stick past jab/pivot threshold
      if (e.dribbleState === 'triple_threat' && rawLen >= 0.28 && !postHeld && !this.shotMeter.active) {
        e.dribbleState = 'live';
      }

      // Real Basketball Rule: Once dribble is PICKED UP ('picked_up'), player is anchored to pivot foot!
      if (e.dribbleState === 'picked_up' && !this.shotMeter.active) {
        if (rawLen > 0.12) {
          // Rotate facing smoothly on the pivot foot
          e.facing = Math.atan2(ny, nx);
        }
        const pivDist = Math.hypot(e.x - (e.pivotX ?? e.x), e.y - (e.pivotY ?? e.y));
        if (sprinting && rawLen > 0.45) {
          // Trying to sprint/run away after picking up dribble -> accumulates illegal steps -> TRAVELING!
          e.gatherStepDist = (e.gatherStepDist || 0) + dt * 9.5;
          if (e.gatherStepDist > 4.2 || pivDist > 2.35) {
            this.callViolation(e, 'TRAVELING!', `TRAVELING on ${e.player.name} — dragged pivot foot after picking up dribble!`);
            return;
          }
          maxSpd *= 0.45;
        } else {
          // Legal pivot lean/step-around within PIVOT_RADIUS_FT (1.25ft) around pinned pivot foot
          e.gatherStepDist = Math.max(0, (e.gatherStepDist || 0) - dt * 4.0);
          if (pivDist >= DRIBBLE_BATTLE_CONFIG.PIVOT_RADIUS_FT) {
            const toPivX = (e.pivotX - e.x) / (pivDist + 0.001);
            const toPivY = (e.pivotY - e.y) / (pivDist + 0.001);
            // Allow moving back toward pivot center, block sliding further away
            const dotOut = nx * (-toPivX) + ny * (-toPivY);
            if (dotOut > 0) {
              maxSpd = 0;
            } else {
              maxSpd *= 0.35;
            }
          } else {
            maxSpd *= 0.38;
          }
        }
      }
    } else {
      e.handProtected = true;
      e.handExposed = false;
    }

    // Plant / pace-change dribble moves (Hesi, Shammgod, Snatch Back, Stutter) intentionally slow/plant the player!
    const inDribbleMove = Boolean(e.anim && e.anim.timer > 0 && DRIBBLE_MOVES[e.anim.type]);
    if (inDribbleMove && e.anim.category === 'plant') {
      maxSpd *= 0.25;
    }

    const tx = rawLen > 0.05 ? nx * maxSpd : 0;
    const ty = rawLen > 0.05 ? ny * maxSpd : 0;
    const effectiveAccel = inDribbleMove
      ? (e.anim.type === 'snatch_back' ? 2.4 : e.anim.type === 'spin' ? 3.2 : 4.6)
      : accel;
    e.vx += (tx - e.vx) * Math.min(1, effectiveAccel * dt);
    e.vy += (ty - e.vy) * Math.min(1, effectiveAccel * dt);

    // Post-up bully back-down against nearby defender (only legal if dribble is NOT picked up!)
    if (postHeld && len > 0.1 && e.dribbleState !== 'picked_up') {
      const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
      for (const def of opps) {
        const d = dist(e.x, e.y, def.x, def.y);
        if (d < 3.6) {
          const strDiff = (e.player.attrs.strength - def.player.attrs.strength) * 0.04;
          const pushPower = clamp(2.2 + strDiff, 0.5, 5.0);
          def.x += (ix / len) * pushPower * dt;
          def.y += (iy / len) * pushPower * dt;
        }
      }
    }
  }

  executeAIScreen(holder) {
    if (!holder || this.screenActive) return;
    const bigs = this.getTeamEntities(holder.side)
      .filter(m => m.id !== holder.id)
      .sort((a, b) => ((b.player.attrs.screenSetting ?? b.player.attrs.strength) * 0.65 + b.player.attrs.strength * 0.35)
        - ((a.player.attrs.screenSetting ?? a.player.attrs.strength) * 0.65 + a.player.attrs.strength * 0.35));
    const screener = bigs[0];
    if (!screener) return;
    const atkRight = this.attackRight(holder.side);
    const scrSet = screener.player.attrs.screenSetting ?? screener.player.attrs.strength ?? 65;
    const tightnessDist = clamp(4.6 - ((scrSet - 40) / 60) * 1.5, 3.0, 4.6);
    const flipSide = holder.y > 25 ? -1 : 1;
    const popOut = (screener.player.attrs.three ?? 50) >= 74 && Math.random() < 0.45;
    this.screenActive = {
      screenerId: screener.id,
      x: clamp(holder.x + (atkRight ? tightnessDist * 0.85 : -tightnessDist * 0.85), 4, L - 4),
      y: clamp(holder.y + flipSide * tightnessDist * 0.78, 4, W - 4),
      timer: 4.2,
      rolled: false,
      popOut,
      flipSide,
      tightness: scrSet,
    };
    if (this.tactics) this.tactics.screensThisPoss = (this.tactics.screensThisPoss || 0) + 1;
  }

  executeAIDribbleMove(e, moveId) {
    if (!e || (e.anim && e.anim.timer > 0.05)) return;
    const moveSpec = DRIBBLE_MOVES[moveId] || DRIBBLE_MOVES.crossover;
    const limbs = getEffectiveLimbs(e.player);
    ensureEntityDribbleState(e, limbs.dominantHand);
    if (e.dribbleState === 'picked_up') return;
    if (e.dribbleState === 'triple_threat') e.dribbleState = 'live';
    if (e.turbo < 10) return;

    e.turbo = Math.max(0, e.turbo - moveSpec.turboCost * 0.85);
    const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
    let primaryDef = null;
    let bestDefD = 6.2;
    for (const d of opps) {
      const dd = dist(e.x, e.y, d.x, d.y);
      if (dd < bestDefD) { bestDefD = dd; primaryDef = d; }
    }
    const eLine = this.session.box[e.side]?.[e.id];
    const battle = resolveDribbleBattle({
      offEntity: e,
      defEntity: primaryDef,
      moveId: moveSpec.id,
      nowMs: performance.now(),
      boxStamina: eLine?.stamina ?? 90,
      courtW: W,
    });
    if (this.tactics) this.tactics.movesThisPoss = (this.tactics.movesThisPoss || 0) + 1;

    const atkRight = this.attackRight(e.side);
    const fromHand = battle.fromHand;
    e.dribbleHand = battle.toHand;
    const dur = moveSpec.duration * clamp(e.dribbleHeightFactor || 1.0, 0.88, 1.14);
    const latSign = e.dribbleHand === 'left' ? -1 : 1;
    const baseFacing = e.facing ?? (atkRight ? 0 : Math.PI);
    e.anim = {
      type: moveSpec.id,
      category: moveSpec.category,
      timer: dur,
      duration: dur,
      fromHand,
      toHand: e.dribbleHand,
      dir: latSign,
      outcome: battle.outcome,
      startFacing: baseFacing,
    };

    const fx = Math.cos(baseFacing);
    const fy = Math.sin(baseFacing);
    const rx = -Math.sin(baseFacing);
    const ry = Math.cos(baseFacing);
    const kScale = battle.burstScale;
    e.vx = e.vx * moveSpec.keepSpeedMult + fx * moveSpec.forwardBurst * kScale + rx * (latSign * moveSpec.lateralBurst * kScale);
    e.vy = e.vy * moveSpec.keepSpeedMult + fy * moveSpec.forwardBurst * kScale + ry * (latSign * moveSpec.lateralBurst * kScale);

    if (battle.outcome === 'clean_win' && primaryDef) {
      primaryDef.stunTimer = Math.max(primaryDef.stunTimer || 0, battle.defenderStun);
      if (eLine) eLine.blowBys = (eLine.blowBys || 0) + 1;
      const dLine = this.session.box[primaryDef.side]?.[primaryDef.id];
      if (dLine) dLine.blowByAllowed = (dLine.blowByAllowed || 0) + 1;
      this.addFloat(primaryDef.x, primaryDef.y - 2.2, `${moveSpec.callout}`, '#35c47a', 0.95);
    } else if (battle.outcome === 'small_win' && primaryDef) {
      primaryDef.stunTimer = Math.max(primaryDef.stunTimer || 0, battle.defenderStun * 0.8);
    } else if (battle.outcome === 'turnover') {
      const def = primaryDef;
      if (eLine) eLine.tov += 1;
      const swipeAng = def ? Math.atan2(e.y - def.y, e.x - def.x) : baseFacing + Math.PI;
      this.launchLooseBall({
        x: this.ball.x, y: this.ball.y, z: Math.max(1.2, this.ball.z || 1.7),
        vx: (e.vx || 0) * 0.55 + Math.cos(swipeAng) * 7.5,
        vy: (e.vy || 0) * 0.55 + Math.sin(swipeAng) * 7.5,
        vz: 3.4,
        pickupLock: 0.20,
        lastLooseFromSide: e.side,
        lastTouchedSide: def ? def.side : e.side,
        lastTouchedBy: def ? def.id : e.id,
      });
      e.stunTimer = Math.max(e.stunTimer || 0, 0.42);
      this.addFloat(e.x, e.y - 2.2, 'STRIPPED!', '#e35d56', 1.0);
    }
    if (this.userSide === 'spectate' || e.side === this.userSide) sfx.dribble();
  }

  executeAIPumpFake(e) {
    if (!e || (e.anim && e.anim.timer > 0.05)) return;
    e.anim = { type: 'pump_fake', timer: 0.36, duration: 0.36, fromHand: e.dribbleHand || 'right', dir: 1, startFacing: e.facing };
    const opps = this.getTeamEntities(e.side === 'home' ? 'away' : 'home');
    const ctx = getLiveGameContext(this);
    for (const def of opps) {
      if (dist(e.x, e.y, def.x, def.y) < 5.2 && def.z <= 0.1) {
        if (Math.random() < computePumpFakeBiteChance(def, ctx)) {
          def.z = 0.5;
          def.vz = 9.5;
          def.stunTimer = 0.52;
          def.anim = { type: 'block', timer: 0.36, duration: 0.36, dir: 1 };
          this.addFloat(def.x, def.y - 2.3, 'BIT ON FAKE!', '#35c47a', 0.9);
        }
      }
    }
  }

  executeAIStealAttempt(def, holder) {
    if (!def || !holder || holder.side === def.side || this.ball.state !== 'held' || this.ball.holderId !== holder.id) return;
    const d = dist(def.x, def.y, holder.x, holder.y);
    if (d >= 4.1) return;
    def.turbo = Math.max(0, def.turbo - 6);
    def.anim = { type: 'steal', timer: 0.24, duration: 0.24, dir: 1 };

    const prot = evaluateDribbleProtection(holder, def, W);
    const dhf = holder.dribbleHeightFactor || 1.0;
    const baseChance = 0.14 + ((def.player.attrs.steal ?? 65) - (holder.player.attrs.handle ?? 70)) * 0.007;
    const chance = clamp(baseChance * dhf * prot.stealRiskMult, 0.04, 0.42);

    if (Math.random() < chance) {
      const toHolder = Math.atan2(holder.y - def.y, holder.x - def.x);
      if (Math.random() < 0.30 && d < 2.9) {
        const sLine = this.session.box[def.side]?.[def.id];
        const tLine = this.session.box[holder.side]?.[holder.id];
        if (sLine) sLine.stl += 1;
        if (tLine) tLine.tov += 1;
        this.ball.holderId = def.id;
        this.ball.state = 'held';
        this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
        this.ball.lastTouchedSide = def.side;
        this.ball.lastTouchedBy = def.id;
        this.possession = def.side;
        this.session.possession = def.side;
        this.shotClock = 24;
        const atkR = this.attackRight(def.side);
        this.backcourtTimer = 8.0;
        this.crossedHalfcourt = atkR ? def.x > L / 2 + 1.2 : def.x < L / 2 - 1.2;
        resetPossessionTactics(
          this.tactics, def.side,
          def.side === 'home' ? this.session.homeTeam : this.session.awayTeam,
          def.side === 'home' ? this.session.awayTeam : this.session.homeTeam,
          this.getTeamEntities(def.side), this.getTeamEntities(holder.side),
          this.session, true,
        );
        this.addFloat(def.x, def.y - 2.3, 'STEAL!', '#35c47a', 1.1);
        this.logPlay(def.side, `${def.player.name} rips ${holder.player.lastName}!`, 'steal');
        if (def.side === this.userSide) this.pickBestControlled();
      } else {
        const swipeSpeed = (def.player.attrs.steal ?? 65) >= 80 ? 14.5 : 10.2;
        this.launchLooseBall({
          x: this.ball.x, y: this.ball.y, z: Math.max(1.4, this.ball.z || 2.0),
          vx: (holder.vx || 0) * 0.9, vy: (holder.vy || 0) * 0.9, vz: 2.2,
          contact: {
            contactType: (def.player.attrs.steal ?? 65) >= 80 ? 'hard_swipe' : 'medium_deflection',
            handVx: Math.cos(toHolder) * swipeSpeed,
            handVy: Math.sin(toHolder) * swipeSpeed,
            handVz: 1.5,
            nx: Math.cos(toHolder), ny: Math.sin(toHolder), nz: 0.15,
            playerId: def.id, side: def.side,
          },
          pickupLock: 0.16,
          lastLooseFromSide: holder.side,
          lastTouchedSide: def.side,
          lastTouchedBy: def.id,
        });
        const dLine = this.session.box[def.side]?.[def.id];
        if (dLine) dLine.deflections = (dLine.deflections || 0) + 1;
        this.addFloat(def.x, def.y - 2.2, 'DEFLECTION!', '#4ea5d9', 0.95);
      }
    } else {
      const foulChance = clamp((0.18 - ((def.player.attrs.defDiscipline ?? 65) - 65) * 0.004) * prot.reachFoulMult, 0.07, 0.34);
      if (Math.random() < foulChance) {
        this.callFoul(def, holder, 'reaching');
      } else {
        def.stunTimer = Math.max(def.stunTimer || 0, 0.28);
      }
    }
  }

  executeAIContestJump(def, shooter) {
    if (!def || def.z > 0.1) return;
    const vert = def.player.attrs.vert ?? 70;
    def.z = 0.25;
    def.vz = 11.5 + (vert / 100) * 5.5;
    def.anim = { type: 'block', timer: 0.38, duration: 0.38, dir: 1 };
    def.activeContestHand = shooter && shooter.dribbleHand === 'left' ? 'right' : 'left';
  }

  updateAIEntity(e, dt) {
    if (e.stunTimer > 0) {
      e.vx *= 0.85; e.vy *= 0.85;
      return;
    }
    const maxSpd = 15.8 + (e.player.attrs.speed / 100) * 8.2;

    // Rebound / loose-ball chase with realistic rating-based reaction delay!
    if (this.ball.state === 'loose') {
      if (e.lastSeenLooseId !== this.ball.looseEventId) {
        e.lastSeenLooseId = this.ball.looseEventId;
        e.looseReactTimer = computePlayerReactionDelay(e.player, e, this.ball, this.physicsCfg);
      }
      if ((e.looseReactTimer || 0) > 0) {
        e.looseReactTimer = Math.max(0, e.looseReactTimer - dt);
        const coast = Math.exp(-3.4 * dt);
        e.vx *= coast;
        e.vy *= coast;
        return;
      }
      const hustleFactor = clamp(((e.player.attrs.hustle ?? 68) - 50) / 49, 0, 1);
      const lookahead = (this.physicsCfg.reactionPredictSec ?? 0.20) * (0.55 + hustleFactor * 0.75);
      const spot = predictLooseBallSpot(this.ball, lookahead, this.physicsCfg);
      const steer = Math.atan2(spot.y - e.y, spot.x - e.x);
      const chaseMult = 1.02 + hustleFactor * 0.16;
      e.vx += (Math.cos(steer) * maxSpd * chaseMult - e.vx) * Math.min(1, 9.2 * dt);
      e.vy += (Math.sin(steer) * maxSpd * chaseMult - e.vy) * Math.min(1, 9.2 * dt);
      return;
    }

    const isOffense = e.side === this.possession;
    const plan = isOffense
      ? computeOffensiveAI(this, e, dt)
      : computeDefensiveAI(this, e, dt);

    // Apply defensive stance so AI defenders visibly crouch with wide active hands & slide laterally!
    if (!isOffense) {
      e.isDefStance = Boolean(plan.stance);
    }

    // Execute any tactical basketball action triggered by the AI brain!
    const act = plan.action;
    if (act) {
      if (act.type === 'shoot') {
        this.launchShot(e, rand(-0.03, 0.055), false, act.shotType || 'jumper');
        return;
      }
      if (act.type === 'pass' && act.target) {
        this.passBall(e, act.target);
        return;
      }
      if (act.type === 'call_screen') {
        this.executeAIScreen(e);
      } else if (act.type === 'dribble_move') {
        this.executeAIDribbleMove(e, act.moveId);
      } else if (act.type === 'pump_fake') {
        this.executeAIPumpFake(e);
      } else if (act.type === 'post_move') {
        const mapped = act.moveId === 'post_spin' ? 'spin' : act.moveId === 'drop_step' ? 'crossover' : 'behind_back';
        this.executeAIDribbleMove(e, mapped);
      } else if (act.type === 'steal_poke' && act.target) {
        this.executeAIStealAttempt(e, act.target);
      } else if (act.type === 'contest_jump' && act.shooter) {
        this.executeAIContestJump(e, act.shooter);
      }
    }

    let tx = plan.tx ?? e.x;
    let ty = plan.ty ?? e.y;

    // Avoid 3-second key violations for AI (step cleanly out of paint well before 3.0s!)
    if (isOffense && (e.offKeyTimer || 0) > 1.25 && this.ball.holderId !== e.id) {
      ty = e.y < 25 ? 14.0 : 36.0;
    } else if (!isOffense && (e.defKeyTimer || 0) > 1.45) {
      ty = e.y < 25 ? 14.0 : 36.0;
    }
    tx = clamp(tx, 2.2, L - 2.2);
    ty = clamp(ty, 2.2, W - 2.2);

    const dx = tx - e.x, dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    const motorMult = clamp(plan.motorMult ?? 1.0, 0.88, 1.12);
    const sprintBoost = plan.sprint && e.turbo > 10 ? 1.22 : 0.96;
    if (plan.sprint && d > 1.8) e.turbo = Math.max(0, e.turbo - dt * 10);
    else e.turbo = Math.min(100, e.turbo + dt * 15);

    // Don't immediately overwrite a dribble move's burst velocity!
    const inMove = Boolean(e.anim && e.anim.timer > 0 && DRIBBLE_MOVES[e.anim.type]);
    const spdCap = maxSpd * sprintBoost * motorMult * (isOffense ? 1.0 : (e.isDefStance ? 0.90 : 0.99));
    const spd = d > 0.55 ? Math.min(spdCap, d * 5.8) : 0;
    const desiredVx = d > 0.1 ? (dx / d) * spd : 0;
    const desiredVy = d > 0.1 ? (dy / d) * spd : 0;
    const blend = (inMove ? 3.2 : (e.isDefStance ? 12.8 : (plan.sprint ? 11.4 : 9.8))) * (0.92 + motorMult * 0.08);
    e.vx += (desiredVx - e.vx) * Math.min(1, blend * dt);
    e.vy += (desiredVy - e.vy) * Math.min(1, blend * dt);
  }

  reloadPhysicsConfig() {
    this.physicsCfg = loadBallPhysicsConfig();
  }

  // Launch a physics-driven 3D loose ball with real spin, contact impulse, and player reaction delays
  launchLooseBall({
    x = null,
    y = null,
    z = 2.4,
    vx = 0,
    vy = 0,
    vz = 4.5,
    wx = null,
    wy = null,
    wz = null,
    contact = null,
    runInitialHoopCollision = false,
    pickupLock = 0.16,
    lastShooterSide = null,
    lastLooseFromSide = null,
    lastTouchedSide = null,
    lastTouchedBy = null,
  } = {}) {
    const b = ensureBallPhysicsState(this.ball);
    if (typeof x === 'number') b.x = x;
    if (typeof y === 'number') b.y = y;
    b.z = clamp(z, (this.physicsCfg.ballRadius ?? 0.395) + 0.05, 13.5);

    b.state = 'loose';
    b.holderId = null;
    b.passTargetId = null;
    b.passFromId = null;
    b.shotInfo = null;
    b.trail = [];
    b.bounces = 0;
    b.pickupLock = pickupLock;
    b.lastShooterSide = lastShooterSide;
    b.lastLooseFromSide = lastLooseFromSide;
    b.lastTouchedSide = lastTouchedSide || this.possession;
    b.lastTouchedBy = lastTouchedBy;
    b.lastBodyTouchAt = performance.now();

    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    if (typeof wx === 'number') b.wx = wx;
    if (typeof wy === 'number') b.wy = wy;
    if (typeof wz === 'number') b.wz = wz;

    if (contact) {
      applyBallContact(b, contact, this.physicsCfg);
    } else {
      b.looseEventId = (b.looseEventId || 0) + 1;
    }

    // Missed shots & FTs resolve real 3D rim/backboard geometry immediately on contact!
    if (runInitialHoopCollision) {
      for (let i = 0; i < 4; i++) {
        const evts = stepLooseBallPhysics(b, 0.012, this.physicsCfg);
        if (evts.some(ev => ev.kind === 'rim' || ev.kind === 'backboard')) break;
      }
    }
  }

  updateBall(dt) {
    const b = this.ball;
    b.behindPlayerId = null;
    b.dribbleSquash = Math.max(0, (b.dribbleSquash || 0) - dt * 6.5);

    if (b.state !== 'held') {
      this._prevBallHolderId = null;
    }

    if (b.state === 'held' && b.holderId) {
      const h = this.getEntity(b.holderId);
      if (!h) {
        this._prevBallHolderId = null;
        this.launchLooseBall({ vx: rand(-3, 3), vy: rand(-3, 3), z: 2.2, vz: 2.5, maxSpeed: 5 });
        return;
      }
      // Automatic Triple-Threat reset whenever a new player catches/rebounds/steals the ball!
      if (this._prevBallHolderId !== h.id) {
        this._prevBallHolderId = h.id;
        resetDribbleOnCatch(h);
      }

      b.vx = 0; b.vy = 0; b.vz = 0;
      b.lastTouchedSide = h.side;

      const dhf = h.dribbleHeightFactor || 1.0;
      const moveSpd = Math.hypot(h.vx, h.vy);
      const isInboundHold = this.phase === 'inbound' && h.id === this.inbounderId;
      const isFtHold = this.phase === 'freethrow' && this.freeThrow?.shooterId === h.id;
      const isFtAiming = isFtHold && (this.freeThrow.stage === 'aiming' || this.freeThrow.stage === 'release');
      // AI players moving quickly transition triple_threat -> live automatically
      if (h.id !== this.controlledId && h.dribbleState === 'triple_threat' && moveSpd > 2.0) {
        h.dribbleState = 'live';
      }
      const isDeadDribble = h.dribbleState === 'picked_up';
      const isTripleThreatHold = h.dribbleState === 'triple_threat' && !isFtHold && moveSpd < 1.6;

      // Real NBA dribble cadence (crisp, rhythmic, faster on drives & elite handles)
      const bouncesPerSec = isFtHold
        ? 1.35
        : (moveSpd > 10 ? 2.65 : moveSpd > 2.2 ? 2.20 : 1.75) / Math.sqrt(dhf);
      const prevPhase = b.dribblePhase || 0;
      const isHoldingStatic = isInboundHold || this.shotMeter.active || isFtAiming || isDeadDribble || isTripleThreatHold || (h.anim && ['pump_fake', 'pivot_drag'].includes(h.anim.type));
      if (!isHoldingStatic) {
        b.dribblePhase = prevPhase + dt * bouncesPerSec;
      }

      const u = b.dribblePhase - Math.floor(b.dribblePhase); // 0 -> 1 each bounce
      const hitFloor = !isHoldingStatic && Math.floor(b.dribblePhase) > Math.floor(prevPhase);

      const handSign = h.dribbleHand === 'left' ? -1 : 1;
      // Tight, realistic hip-pocket offset close to the player's body (~0.95..1.12 ft from center!)
      const pocketBase = (h.isPosting || moveSpd > 8.5)
        ? DRIBBLE_BATTLE_CONFIG.POCKET_OFFSET_CROUCH
        : DRIBBLE_BATTLE_CONFIG.POCKET_OFFSET_BASE;
      const sideOffset = pocketBase + h.radius * 0.22;
      const leadX = isHoldingStatic ? 0 : clamp(h.vx * 0.026, -0.34, 0.34);
      const leadY = isHoldingStatic ? 0 : clamp(h.vy * 0.026, -0.34, 0.34);
      const fx = Math.cos(h.facing);
      const fy = Math.sin(h.facing);
      const rx = -Math.sin(h.facing);
      const ry = Math.cos(h.facing);

      const activeMoveId = h.anim?.type;
      const isDribbleAnim = !!(activeMoveId && DRIBBLE_MOVES[activeMoveId] && !this.shotMeter.active);

      if (h.anim && activeMoveId === 'pump_fake') {
        const t = clamp(1 - h.anim.timer / h.anim.duration, 0, 1);
        const bell = Math.sin(t * Math.PI);
        b.x = h.x + fx * (0.85 + 0.18 * bell);
        b.y = h.y + fy * (0.85 + 0.18 * bell);
        b.z = 3.0 + bell * 2.55;
      } else if (h.anim && activeMoveId === 'pivot_drag') {
        const t = clamp(1 - h.anim.timer / h.anim.duration, 0, 1);
        const bell = Math.sin(t * Math.PI);
        const jabSign = h.pivotFoot === 'right' ? -1 : 1; // world sign: -1 left, +1 right
        b.x = h.x + fx * (0.72 + 0.56 * bell) + rx * jabSign * (0.42 + 0.52 * bell);
        b.y = h.y + fy * (0.72 + 0.56 * bell) + ry * jabSign * (0.42 + 0.52 * bell);
        b.z = 2.65 + 0.35 * bell;
      } else if (isInboundHold) {
        b.x = h.x + fx * 0.95;
        b.y = h.y + fy * 0.95;
        b.z = 3.5;
      } else if (isFtAiming) {
        b.x = h.x + fx * 0.95;
        b.y = h.y + fy * 0.95;
        b.z = 4.6 + (this.shotMeter.value || 0) * 1.4;
      } else if (isDeadDribble || isTripleThreatHold) {
        // Ball tucked tightly in two hands at hip/chest — NEVER bounces when dead dribble or triple threat!
        b.x = h.x + fx * 0.72 + rx * handSign * 0.42;
        b.y = h.y + fy * 0.72 + ry * handSign * 0.42;
        b.z = isDeadDribble ? 3.25 : 2.85;
      } else if (isDribbleAnim) {
        const t = clamp(1 - h.anim.timer / h.anim.duration, 0, 1);
        const bell = Math.sin(t * Math.PI);
        const fromSign = h.anim.fromHand === 'left' ? -1 : 1;
        const toSign = (h.anim.toHand || h.dribbleHand) === 'left' ? -1 : 1;
        const lat = fromSign + (toSign - fromSign) * t;
        const tightW = sideOffset * 0.98;

        if (activeMoveId === 'behind_back') {
          // Tight lower-back hip wrap synced directly with behind-the-back arm sweep!
          const backArc = bell * 1.12;
          b.x = h.x - fx * backArc + rx * lat * (tightW * 1.04);
          b.y = h.y - fy * backArc + ry * lat * (tightW * 1.04);
          b.z = 0.40 + Math.abs(t - 0.5) * 3.1 * dhf;
          if (t > 0.14 && t < 0.86) b.behindPlayerId = h.id;
        } else if (activeMoveId === 'between_legs') {
          // Crisp protected diagonal bounce right underneath the front thigh stride!
          const fwdArc = 0.18 + (0.48 - t) * 0.74;
          b.x = h.x + fx * fwdArc + rx * lat * (tightW * 0.94);
          b.y = h.y + fy * fwdArc + ry * lat * (tightW * 0.94);
          b.z = 0.42 + Math.abs(t - 0.48) * 2.85 * dhf;
        } else if (activeMoveId === 'spin') {
          // Mathematically synced to CourtRenderer3D's 360° body spin: stays tucked in front of rotating torso!
          const baseF = typeof h.anim.startFacing === 'number' ? h.anim.startFacing : h.facing;
          const worldFacingT = baseF + fromSign * t * Math.PI * 2;
          const pocketAng = worldFacingT + fromSign * 1.12 * (1 - 2 * t);
          const orbitR = tightW * 1.08;
          b.x = h.x + Math.cos(pocketAng) * orbitR;
          b.y = h.y + Math.sin(pocketAng) * orbitR;
          b.z = 0.46 + 4 * t * (1 - t) * 1.95 * dhf;
        } else if (activeMoveId === 'in_and_out') {
          // Convincing sweep inward across midline on the fake, then snaps right back outside to SAME hand!
          const feintLat = fromSign * (1 - bell * 1.28);
          b.x = h.x + fx * (0.64 + bell * 0.42) + rx * feintLat * (tightW * 1.02);
          b.y = h.y + fy * (0.64 + bell * 0.42) + ry * feintLat * (tightW * 1.02);
          b.z = 0.40 + Math.abs(t - 0.48) * 3.0 * dhf;
        } else if (activeMoveId === 'shammgod') {
          // Phase 1 (t < 0.48): extended bait push out in front of stretched arm!
          // Phase 2 (t >= 0.48): lightning diagonal whip straight across to opposite hand!
          const reachFwd = t < 0.48 ? 0.52 + (t / 0.48) * 1.32 : 1.84 - ((t - 0.48) / 0.52) * 1.32;
          const whipLat = t < 0.48 ? fromSign * 1.08 : fromSign * 1.08 + (toSign * 1.04 - fromSign * 1.08) * ((t - 0.48) / 0.52);
          b.x = h.x + fx * reachFwd + rx * whipLat * tightW;
          b.y = h.y + fy * reachFwd + ry * whipLat * tightW;
          b.z = 0.40 + (t < 0.48 ? (1 - t / 0.48) * 1.65 : ((t - 0.48) / 0.52) * 1.85) * dhf;
        } else if (activeMoveId === 'hesitation') {
          // Hesi hang: floats visibly up into shooting-threat chest pocket while braking, then snaps down
          b.x = h.x + fx * (0.72 + bell * 0.14) + rx * fromSign * (tightW * (1 - 0.25 * bell));
          b.y = h.y + fy * (0.72 + bell * 0.14) + ry * fromSign * (tightW * (1 - 0.25 * bell));
          b.z = 1.95 + bell * 1.55;
        } else if (activeMoveId === 'snatch_back') {
          // Hard low pound out front, then yanked tightly backward under hip during the hop-back!
          b.x = h.x + fx * (1.05 - t * 1.15) + rx * fromSign * (tightW * 0.96);
          b.y = h.y + fy * (1.05 - t * 1.15) + ry * fromSign * (tightW * 0.96);
          b.z = 0.39 + Math.abs(t - 0.44) * 3.25 * dhf;
        } else if (activeMoveId === 'stutter_step') {
          // Rapid low double-pound right beside hip pocket matching choppy footwork
          const dbl = Math.abs(Math.sin(t * Math.PI * 2));
          b.x = h.x + fx * 0.62 + rx * fromSign * (tightW * 0.94);
          b.y = h.y + fy * 0.62 + ry * fromSign * (tightW * 0.94);
          b.z = 0.39 + dbl * 1.68 * dhf;
        } else {
          // Crisp, tight low V-crossover bounce right across the knees
          const fwdArc = 0.56 + bell * 0.46;
          b.x = h.x + fx * fwdArc + rx * lat * (tightW * 1.02);
          b.y = h.y + fy * fwdArc + ry * lat * (tightW * 1.02);
          b.z = 0.39 + Math.abs(t - 0.48) * 3.15 * dhf;
        }
        b.spinAngle = (b.spinAngle || 0) + dt * 14;
      } else {
        // Tight, realistic close-to-hip live NBA dribble pocket!
        const fwdPocket = 0.48 + (moveSpd > 8 ? 0.14 : 0);
        b.x = h.x + fx * fwdPocket + rx * (handSign * sideOffset) + leadX;
        b.y = h.y + fy * fwdPocket + ry * (handSign * sideOffset) + leadY;
        const parabolic = 4 * u * (1 - u); // 0 on floor, 1 at hand apex
        const rawPeak = moveSpd > 9
          ? DRIBBLE_BATTLE_CONFIG.POCKET_BOUNCE_MIN
          : DRIBBLE_BATTLE_CONFIG.POCKET_BOUNCE_MAX;
        const peakHeight = clamp(rawPeak * dhf, 1.28, 2.15);
        b.z = this.shotMeter.active ? 5.1 : 0.39 + parabolic * peakHeight;
        b.spinAngle = (b.spinAngle || 0) + dt * (5.2 + moveSpd * 0.6);

        if (hitFloor) {
          b.dribbleSquash = 1.0;
          if (performance.now() - b.lastDribbleSound > 240) {
            b.lastDribbleSound = performance.now();
            if (h.side === this.userSide || this.userSide === 'spectate' || isFtHold) sfx.dribble();
          }
        }
      }
      return;
    }

    if (b.state === 'pass') {
      const to = this.getEntity(b.passTargetId);
      if (!to) {
        this.launchLooseBall({ vx: rand(-3, 3), vy: rand(-3, 3), z: 2.5, vz: 2.5, maxSpeed: 5 });
        return;
      }
      const dx = to.x - b.x, dy = to.y - b.y;
      const d = Math.hypot(dx, dy);
      const spd = (b.isDriveAndKick ? 52 : 46) * (b.passSpeedMult || 1.0);
      b.spinAngle = (b.spinAngle || 0) + dt * 14;
      b.trail.push({ x: b.x, y: b.y, z: b.z });
      if (b.trail.length > 8) b.trail.shift();

      // Passing lane deflection & steal check! (Cross-body/blocked-hand passes are more vulnerable)
      const fromEnt = b.passFromId ? this.getEntity(b.passFromId) : null;
      const isInboundPass = !!b.isInboundPass || (fromEnt && (fromEnt.x < 1.5 || fromEnt.x > L - 1.5 || fromEnt.y < 1.5 || fromEnt.y > W - 1.5));
      if (!isInboundPass) {
        const opps = this.getTeamEntities(to.side === 'home' ? 'away' : 'home');
        const isSkipPass = (b.passDist || 12) > 24;
        const laneRadius = isSkipPass ? 1.85 : 1.45;
        const handDeflectMult = b.passDeflectMult || 1.0;
        const passerSkill = fromEnt
          ? ((fromEnt.player.attrs.pass ?? 70) * 0.55 + (fromEnt.player.attrs.offIQ ?? 68) * 0.45)
          : 70;
        const passSkillMult = clamp(1.22 - (passerSkill - 62) * 0.018, 0.32, 1.30);
        if (!b.passCheckedIds) b.passCheckedIds = new Set();
        const distFromPasser = fromEnt ? dist(b.x, b.y, fromEnt.x, fromEnt.y) : 99;
        const distToReceiver = dist(b.x, b.y, to.x, to.y);
        // Only defenders truly in the passing lane (not hugging the passer or catching hip) can jump a pass!
        if (distFromPasser > 2.8 && distToReceiver > 2.4) {
          for (const opp of opps) {
            if (b.passCheckedIds.has(opp.id)) continue;
            const dOpp = dist(b.x, b.y, opp.x, opp.y);
            if (dOpp < laneRadius) {
              b.passCheckedIds.add(opp.id);
              const touchChance = clamp(((opp.player.attrs.steal / 100) * 0.11 + (isSkipPass ? 0.04 : 0.01)) * handDeflectMult * passSkillMult, 0.015, 0.20);
              if (Math.random() < touchChance) {
                if (Math.random() < 0.34 && dOpp < 1.35) {
              // Clean interception
              b.state = 'held'; b.holderId = opp.id; b.lastTouchedSide = opp.side;
              b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
              const prevSide = this.possession;
              this.possession = opp.side; this.session.possession = opp.side;
              this.shotClock = 24;
              const atkR = this.attackRight(opp.side);
              this.backcourtTimer = 8.0;
              this.crossedHalfcourt = atkR ? opp.x > L / 2 + 1.2 : opp.x < L / 2 - 1.2;
              this.postBackTimer = 0;
              const sl = this.session.box[opp.side][opp.id];
              if (sl) sl.stl += 1;
              if (b.passFromId && this.session.box[prevSide]?.[b.passFromId]) {
                this.session.box[prevSide][b.passFromId].tov += 1;
              }
              this.addFloat(opp.x, opp.y - 2, 'INTERCEPTED!', '#e35d56', 1.15);
              this.logPlay(opp.side, `${opp.player.name} jumps the passing lane for the steal!`, 'steal');
              this.pickBestControlled();
              return;
            } else {
              // Physics-based passing-lane deflection: incoming pass velocity + contact angle + hand swing speed!
              const passVx = d > 0.01 ? (dx / d) * spd * 0.72 : 0;
              const passVy = d > 0.01 ? (dy / d) * spd * 0.72 : 0;
              const passSpin = computeNaturalBallSpin(passVx, passVy, 12, 0);
              const contactType = dOpp > laneRadius * 0.78
                ? 'light_fingertip'
                : (opp.player.attrs.steal >= 80 && dOpp < 1.55 ? 'hard_swipe' : 'medium_deflection');
              const nx = b.x - opp.x;
              const ny = b.y - opp.y;
              const swipeAng = Math.atan2(ny, nx) + (opp.facing - Math.atan2(ny, nx)) * 0.35;
              const swipeSpd = contactType === 'hard_swipe' ? 16.5 : contactType === 'medium_deflection' ? 10.5 : 5.2;
              const crossSide = (passVx * ny - passVy * nx) >= 0 ? 1 : -1;
              this.launchLooseBall({
                x: b.x,
                y: b.y,
                z: Math.max(2.2, b.z),
                vx: passVx,
                vy: passVy,
                vz: 1.5,
                wx: passSpin.wx,
                wy: passSpin.wy,
                wz: passSpin.wz,
                contact: {
                  type: contactType,
                  nx, ny, nz: 0.16,
                  hx: (opp.vx || 0) * 0.55 + Math.cos(swipeAng) * swipeSpd,
                  hy: (opp.vy || 0) * 0.55 + Math.sin(swipeAng) * swipeSpd,
                  hz: contactType === 'light_fingertip' ? 1.8 : 3.2,
                  hitOffset: crossSide * (contactType === 'light_fingertip' ? 0.72 : 0.45),
                  verticalOffset: rand(-0.25, 0.25),
                  side: opp.side,
                  playerId: opp.id,
                  playerName: opp.player.lastName,
                },
                pickupLock: 0.16,
                lastLooseFromSide: to.side,
                lastTouchedSide: opp.side,
                lastTouchedBy: opp.id,
              });
              opp.anim = { type: 'steal', timer: 0.22, duration: 0.22, dir: 1 };
              const sLine = this.session.box[opp.side]?.[opp.id];
              if (sLine) sLine.deflections = (sLine.deflections || 0) + 1;
              this.addFloat(opp.x, opp.y - 2, contactType === 'light_fingertip' ? 'TIPPED!' : 'DEFLECTED!', '#e5a343', 1.05);
              sfx.dribble();
                return;
              }
            }
          }
        }
      }
    }

      if (d < 2.2) {
        const wasDriveKick = !!b.isDriveAndKick;
        b.isDriveAndKick = false;
        b.isInboundPass = false;
        b.state = 'held';
        b.holderId = to.id;
        b.vx = 0; b.vy = 0; b.vz = 0;
        b.dribblePhase = 0.45; // catch cleanly at hand height, then immediately bounce!
        b.trail = [];
        if (to.side === this.userSide) this.controlledId = to.id;

        if (wasDriveKick && this.phase === 'play') {
          const nearCornerOrEndline = to.y < 4.5 || to.y > W - 4.5 || to.x < 6.0 || to.x > L - 6.0;
          if (nearCornerOrEndline) {
            const footRisk = clamp(
              0.15 - ((to.player.attrs.offIQ - 65) * 0.0018) - ((to.player.attrs.three - 65) * 0.0008)
                + (Math.hypot(to.vx, to.vy) > 3.2 ? 0.05 : 0)
                + (this.getContestLevel(to) > 0.35 ? 0.05 : 0),
              0.05, 0.26
            );
            if (Math.random() < footRisk) {
              this.callViolation('FOOT ON THE LINE!', to.side, to, `${to.player.lastName} stepped on the end line on the drive-and-kick catch!`, 'oob', { x: to.x, y: to.y });
              return;
            }
          }
          to.driveKickBoostTimer = 1.85;
          this.addFloat(to.x, to.y - 2.3, 'DRIVE & KICK!', '#35c47a', 1.0);
        }
      } else {
        b.x += (dx / d) * spd * dt;
        b.y += (dy / d) * spd * dt;
        b.z = 3.8 + Math.sin(clamp(d / 20, 0, 1) * Math.PI) * 1.4;
      }
      return;
    }

    if (b.state === 'shot' && b.shotInfo) {
      const info = b.shotInfo;
      info.t += dt;
      const p = clamp(info.t / info.dur, 0, 1);
      b.x = info.startX + (info.targetX - info.startX) * p;
      b.y = info.startY + (info.targetY - info.startY) * p;
      const st = info.shotType || 'jumper';
      const startZ = st === 'dunk' ? 8.6 : (st === 'layup' || st === 'reverse_layup') ? 6.9 : 6.6;
      const peak = st === 'dunk'
        ? 1.2
        : (st === 'layup' || st === 'reverse_layup')
          ? 2.8
          : (st === 'floater' || st === 'post_hook')
            ? 5.2
            : info.isFreeThrow
              ? 5.0
              : info.isThree
                ? 7.6
                : 5.5;
      b.z = startZ + (10.0 - startZ) * p + Math.sin(p * Math.PI) * peak;
      b.spinAngle = (b.spinAngle || 0) - dt * 16; // crisp shooter's backspin
      b.trail.push({ x: b.x, y: b.y, z: b.z });
      if (b.trail.length > 14) b.trail.shift();

      if (p >= 1) {
        if (info.isFreeThrow) {
          this.resolveFreeThrowShot(info);
        } else {
          this.resolveShot(info);
        }
      }
      return;
    }

    if (b.state === 'loose') {
      // Full 3D rigid-body basketball physics: gravity, air drag, Magnus curve, 3D spin bounce/roll, rim & backboard!
      const physEvents = stepLooseBallPhysics(b, dt, this.physicsCfg);
      for (const ev of physEvents) {
        if (ev.kind === 'floor') {
          b.dribbleSquash = clamp((ev.postVz || 4) / 14, 0.25, 1.0);
          if (ev.impactVz > 3.6 && performance.now() - b.lastDribbleSound > 160) {
            b.lastDribbleSound = performance.now();
            sfx.dribble();
          }
        } else if (ev.kind === 'rim' || ev.kind === 'backboard') {
          if (performance.now() - b.lastDribbleSound > 160) {
            b.lastDribbleSound = performance.now();
            sfx.rimClank();
          }
        }
      }

      // Mid-flight body/leg collision: if a fast or freshly deflected loose ball hits a player's legs/body,
      // it rebounds realistically at a believable angle, loses speed, AND updates who last touched it!
      const ballSpd = Math.hypot(b.vx, b.vy);
      const nowMs = performance.now();
      if (b.z < 6.4 && nowMs - (b.lastBodyTouchAt || 0) > 150) {
        for (const e of this.entities) {
          // Skip the player who just touched it < 0.22s ago
          if (e.id === b.lastTouchedBy && nowMs - (b.lastBodyTouchAt || 0) < 220) continue;
          const d = dist(e.x, e.y, b.x, b.y);
          const bodyHitR = e.radius + (this.physicsCfg.ballRadius ?? 0.395);
          // Trigger physical body/leg carom if ball hits body while moving fast OR during pickupLock
          if (d < bodyHitR && ((b.pickupLock || 0) > 0 || ballSpd >= 16.5)) {
            const nx = b.x - e.x;
            const ny = b.y - e.y;
            const crossSide = (b.vx * ny - b.vy * nx) >= 0 ? 1 : -1;
            applyBallContact(b, {
              type: 'still_body',
              nx, ny, nz: b.z < 2.2 ? 0.26 : 0.14,
              hx: e.vx || 0,
              hy: e.vy || 0,
              hz: 0,
              hitOffset: crossSide * 0.45,
              verticalOffset: b.z < 2.2 ? -0.3 : 0.15,
              side: e.side,
              playerId: e.id,
              playerName: e.player.lastName,
            }, this.physicsCfg);
            b.lastBodyTouchAt = nowMs;
            b.pickupLock = Math.max(b.pickupLock || 0, 0.14);
            // Push cleanly outside body collision cylinder so it never gets stuck
            const sepLen = Math.hypot(nx, ny) || 1;
            b.x = e.x + (nx / sepLen) * (bodyHitR + 0.08);
            b.y = e.y + (ny / sepLen) * (bodyHitR + 0.08);
            if (nowMs - b.lastDribbleSound > 150) {
              b.lastDribbleSound = nowMs;
              sfx.dribble();
            }
            break;
          }
        }
      }

      // Loose ball crosses true sideline/baseline -> stop play & award ball based on EXACT last player who touched it!
      if (b.x < 0.25 || b.x > L - 0.25 || b.y < 0.25 || b.y > W - 0.25) {
        const lastEnt = b.lastTouchedBy ? this.getEntity(b.lastTouchedBy) : null;
        const outSide = lastEnt?.side || b.lastTouchedSide || this.possession;
        const oobSpot = { x: b.x, y: b.y };
        const culpritEnt = lastEnt || this.getTeamEntities(outSide)
          .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0];
        const oppTeam = outSide === 'home' ? this.session.awayTeam : this.session.homeTeam;
        const culpritName = culpritEnt?.player?.lastName || b.lastTouchName || 'offense';
        const oobTruth = Math.random() < 0.36 ? 'wrong' : Math.random() < 0.72 ? 'marginal' : 'correct';
        if (canTeamChallenge(this.session, outSide) && (this.session.quarter >= 3 || oobTruth === 'wrong' || Math.random() < 0.32)) {
          const play = buildChallengePrompt({
            kind: 'oob',
            affectedSide: outSide,
            callLabel: 'Out of Bounds Ruling',
            description: `Loose ball deflected out of bounds — last touched by ${culpritName}, ${oppTeam.abbr} ball.`,
            truth: oobTruth,
            player: culpritEnt?.player || null,
            official: this.session.crew?.members?.[1] || this.session.crew?.members?.[0] || null,
            quarter: this.session.quarter,
            clock: Math.floor(this.liveQuarterClock),
            scoreDiff: this.session.homeScore - this.session.awayScore,
          });
          this.offerLiveChallenge(
            play,
            () => {
              const keepTeam = outSide === 'home' ? this.session.homeTeam : this.session.awayTeam;
              this.addFloat(clamp(oobSpot.x, 6, L - 6), clamp(oobSpot.y, 6, W - 6), `OVERTURNED · ${keepTeam.abbr} BALL!`, '#35c47a', 1.45);
              const spot = this.computeNBAInboundSpot('oob', oobSpot.x, oobSpot.y, outSide);
              this.setupPossession(outSide, false, spot);
              this.inboundTimer = 0.45;
            },
            () => this.callViolation('OUT OF BOUNDS', outSide, culpritEnt, `Loose ball out of bounds off ${culpritName}!`, 'oob', oobSpot),
          );
          return;
        }
        this.callViolation('OUT OF BOUNDS', outSide, culpritEnt, `Loose ball out of bounds off ${culpritName}!`, 'oob', oobSpot);
        return;
      }

      // Responsive Pickup / Rebound / Scramble recovery (including mid-air rebounds!)
      const postSpd = Math.hypot(b.vx, b.vy);
      if ((b.pickupLock || 0) <= 0 && postSpd < 28) {
        let bestPicker = null;
        let bestDist = Infinity;
        for (const e of this.entities) {
          // Players who haven't reacted to a fresh deflection yet can't magnetically vacuum the ball
          if ((e.looseReactTimer || 0) > 0.08 && e.id !== this.controlledId) continue;
          const d = dist(e.x, e.y, b.x, b.y);
          const reachZ = 6.8 + (e.z || 0) * 1.15;
          if (d < e.radius + 1.45 && b.z < reachZ && d < bestDist) {
            bestDist = d;
            bestPicker = e;
          }
        }
        if (bestPicker) {
          const e = bestPicker;
          const isOreb = b.lastShooterSide === e.side;
          const line = this.session.box[e.side]?.[e.id];
          if (line && b.lastShooterSide) {
            if (isOreb) { line.oreb += 1; line.reb += 1; this.shotClock = Math.max(14, this.shotClock); this.addFloat(e.x, e.y - 2, 'OFF REB', '#e5a343', 0.9); }
            else { line.dreb += 1; line.reb += 1; this.shotClock = 24; this.addFloat(e.x, e.y - 2, 'REBOUND', '#4ea5d9', 0.85); }
          } else if (b.lastLooseFromSide && b.lastLooseFromSide !== e.side) {
            const stealer = b.lastTouchedBy ? this.getEntity(b.lastTouchedBy) : e;
            const sSide = stealer ? stealer.side : e.side;
            if (stealer && this.session.box[sSide]?.[stealer.id]) {
              this.session.box[sSide][stealer.id].stl += 1;
            }
            const lostList = this.getTeamEntities(b.lastLooseFromSide);
            const victim = lostList[0];
            if (victim && this.session.box[b.lastLooseFromSide]?.[victim.id]) {
              this.session.box[b.lastLooseFromSide][victim.id].tov += 1;
            }
            this.shotClock = 24;
            this.addFloat(e.x, e.y - 2, 'LOOSE BALL!', '#35c47a', 1.0);
            this.logPlay(e.side, `${e.player.name} wins the loose-ball scramble!`, 'steal');
          } else if (b.lastLooseFromSide) {
            this.addFloat(e.x, e.y - 2, 'RECOVERED', '#4ea5d9', 0.85);
          }

          const prevPos = this.possession;
          b.state = 'held';
          b.holderId = e.id;
          b.vx = 0; b.vy = 0; b.vz = 0;
          b.wx = 0; b.wy = 0; b.wz = 0;
          b.dribblePhase = 0.45;
          b.lastShooterSide = null;
          b.lastLooseFromSide = null;
          b.lastTouchedBy = e.id;
          b.lastTouchedSide = e.side;
          b.trail = [];
          this.possession = e.side;
          this.session.possession = e.side;
          if (prevPos !== e.side) {
            const atkR = this.attackRight(e.side);
            this.backcourtTimer = 8.0;
            this.crossedHalfcourt = atkR ? e.x > L / 2 + 1.2 : e.x < L / 2 - 1.2;
            this.postBackTimer = 0;
            const oppSide = e.side === 'home' ? 'away' : 'home';
            resetPossessionTactics(
              this.tactics,
              e.side,
              e.side === 'home' ? this.session.homeTeam : this.session.awayTeam,
              e.side === 'home' ? this.session.awayTeam : this.session.homeTeam,
              this.getTeamEntities(e.side),
              this.getTeamEntities(oppSide),
              this.session,
              true,
            );
          }
          this.pickBestControlled();
        }
      }
    }
  }

  callViolation(title, offendingSide, culprit = null, logText = '', reason = 'violation', spotPos = null) {
    sfx.whistle();
    this.shotMeter.active = false;
    this.shootHeld = false;
    this.iconPassMode = false;
    const victim = culprit || this.getTeamEntities(offendingSide)[0];
    if (victim && this.session.box[offendingSide]?.[victim.id]) {
      this.session.box[offendingSide][victim.id].tov += 1;
    }
    this.showBanner(title, 'TURNOVER', 1.15, '#e35d56');
    if (logText) this.logPlay(offendingSide, logText, 'tov');
    const next = offendingSide === 'home' ? 'away' : 'home';
    const sx = spotPos?.x ?? culprit?.x ?? this.ball.x;
    const sy = spotPos?.y ?? culprit?.y ?? this.ball.y;
    this.pendingInboundSpot = this.computeNBAInboundSpot(reason, sx, sy, next);
    this.pendingInboundOpts = null;
    this.phase = 'deadball';
    this.deadTimer = 0.65;
    this.inboundTeam = next;
    this.ball.state = 'held';
    this.ball.holderId = null;
    this.ball.trail = [];
  }

  awardDefThreeSec(defender) {
    sfx.whistle();
    this.shotMeter.active = false;
    this.shootHeld = false;
    this.iconPassMode = false;
    const offSide = defender.side === 'home' ? 'away' : 'home';
    const shooter = [...this.getTeamEntities(offSide)].sort((a, b) => (b.player.attrs.ft || 75) - (a.player.attrs.ft || 75))[0];
    const madeFt = shooter ? Math.random() < clamp((shooter.player.attrs.ft || 78) / 100, 0.65, 0.95) : true;
    if (shooter && this.session.box[offSide]?.[shooter.id]) {
      const sl = this.session.box[offSide][shooter.id];
      sl.fta += 1;
      if (madeFt) {
        sl.ftm += 1;
        sl.pts += 1;
        const qIdx = this.session.quarter - 1;
        if (offSide === 'home') {
          this.session.homeScore += 1;
          this.session.quarterScores.home[qIdx] = (this.session.quarterScores.home[qIdx] || 0) + 1;
        } else {
          this.session.awayScore += 1;
          this.session.quarterScores.away[qIdx] = (this.session.quarterScores.away[qIdx] || 0) + 1;
        }
      }
    }
    this.entities.forEach(ent => { ent.defKeyTimer = 0; ent.offKeyTimer = 0; });
    const nextClock = Math.max(14, this.shotClock);
    this.shotClock = nextClock;
    this.showBanner('DEF 3 SECONDS', madeFt ? 'TECH FT MADE (+1)' : 'TECH FT MISSED', 1.25, '#e5a343');
    this.logPlay(offSide, `${defender.player.lastName} called for defensive 3 seconds. ${shooter?.player.lastName || 'Shooter'} ${madeFt ? 'hits' : 'misses'} the technical FT.`, 'tech');
    this.pendingInboundSpot = this.computeNBAInboundSpot('foul', this.ball.x, this.ball.y, offSide);
    this.pendingInboundOpts = { minShotClock: nextClock };
    this.phase = 'deadball';
    this.deadTimer = 0.65;
    this.inboundTeam = offSide;
  }

  handleQuarterEnd() {
    if (this.session.quarter < 4) {
      this.session.quarter += 1;
      this.session.quarterScores.home.push(0);
      this.session.quarterScores.away.push(0);
      this.session.teamFouls = { home: 0, away: 0 };
      this.liveQuarterClock = this.quarterSec;
      this.session.clock = 720;
      this.showBanner(`Q${this.session.quarter}`, this.session.quarter === 3 ? 'SECOND HALF — SIDES SWITCH' : 'QUARTER TIP', 2.0);
      this.logPlay('home', `End of Q${this.session.quarter - 1}: ${this.session.awayTeam.abbr} ${this.session.awayScore}, ${this.session.homeTeam.abbr} ${this.session.homeScore}`, 'quarter');
      this.setupPossession(this.session.quarter % 2 === 0 ? 'away' : 'home', true);
      this.onQuarterEnd(this.session);
    } else if (this.session.homeScore === this.session.awayScore) {
      this.session.ot += 1;
      this.session.quarter += 1;
      this.session.quarterScores.home.push(0);
      this.session.quarterScores.away.push(0);
      this.liveQuarterClock = Math.max(60, Math.round(this.quarterSec * (5 / 12)));
      this.session.clock = 300;
      this.showBanner(`OVERTIME ${this.session.ot}`, '5:00 · WIN OR GO HOME', 2.2, '#e5a343');
      this.setupPossession(Math.random() < 0.5 ? 'home' : 'away', true);
    } else {
      this.phase = 'ended';
      this.session.clock = 0;
      finalizeSession(this.session);
      const winTeam = this.session.homeScore > this.session.awayScore ? this.session.homeTeam : this.session.awayTeam;
      this.showBanner('FINAL', `${winTeam.name.toUpperCase()} WIN`, 4.0, '#35c47a');
      this.emitHUD();
      this.onGameEnd(this.session);
    }
  }

  emitHUD() {
    const controlled = this.getEntity(this.controlledId);
    const holder = this.ball?.holderId ? this.getEntity(this.ball.holderId) : null;
    const holderLine = holder ? this.session.box?.[holder.side]?.[holder.id] : null;
    const uSide = this.userSide === 'away' ? 'away' : 'home';
    const ft = this.freeThrow;
    const ftShooter = ft ? this.getEntity(ft.shooterId) : null;
    const offSide = this.possession;
    const defSide = offSide === 'home' ? 'away' : 'home';
    const offPlay = (offSide === this.userSide && this.userSide !== 'spectate')
      ? this.activePlay
      : (this.tactics?.[offSide]?.play || this.activePlay);
    const defScheme = this.tactics?.[defSide]?.defense || 'man_to_man';
    this.onHUD({
      homeScore: this.session.homeScore,
      awayScore: this.session.awayScore,
      homeFouls: this.session.teamFouls?.home || 0,
      awayFouls: this.session.teamFouls?.away || 0,
      quarter: this.session.quarter,
      clockSec: Math.max(0, Math.floor(this.liveQuarterClock)),
      shotClock: Math.max(0, Math.ceil(this.shotClock)),
      possession: this.possession,
      activePlay: this.activePlay,
      offPlay,
      defScheme,
      homeDefense: this.tactics?.home?.defense || 'man_to_man',
      awayDefense: this.tactics?.away?.defense || 'man_to_man',
      pnrCoverage: this.tactics?.[defSide]?.pnrCoverage || 'drop',
      possessionPhase: this.tactics?.possessionPhase || 'setup',
      activeRun: this.tactics?.activeRunPts >= 6 ? { side: this.tactics.activeRunSide, pts: this.tactics.activeRunPts } : null,
      tacticalTicker: this.tacticalTicker ? { text: this.tacticalTicker.text, color: this.tacticalTicker.color } : null,
      watchSpeed: this.watchSpeed || 1.0,
      userSide: this.userSide,
      ballHolderName: holder ? `#${holder.player.jersey} ${holder.player.lastName}` : '',
      ballHolderSide: holder?.side || null,
      ballHolderPts: holderLine?.pts || 0,
      paused: this.paused,
      ended: this.phase === 'ended',
      controlledName: controlled ? `#${controlled.player.jersey} ${controlled.player.lastName}` : '',
      controlledTurbo: controlled ? Math.round(controlled.turbo) : 100,
      hasBall: controlled && this.ball.holderId === controlled.id,
      iconPassMode: !!this.iconPassMode,
      iconPassMap: this.iconPassMode ? this.getIconPassMap().map(x => ({ btn: x.btn, label: x.label, color: x.color, name: x.entity.player.lastName })) : [],
      heat: getSessionHeat(this.session),
      heatTier: getHeatTier(getSessionHeat(this.session)),
      stance: this.session.stances?.[uSide] || 'normal',
      timeoutsLeft: this.session.timeouts?.[uSide] ?? 7,
      challengesLeft: this.session.challenges?.[uSide]?.left ?? 0,
      pendingChallenge: this.pendingChallenge?.play || null,
      lastChallengeResult: this.session.lastChallengeResult || null,
      reactionPrompt: this.reactionPrompt ? {
        id: this.reactionPrompt.id,
        side: this.reactionPrompt.side,
        playerId: this.reactionPrompt.playerId,
        playerName: this.reactionPrompt.playerName,
        playerLastName: this.reactionPrompt.playerLastName,
        oppName: this.reactionPrompt.oppName,
        trigger: this.reactionPrompt.trigger,
        callLabel: this.reactionPrompt.callLabel,
        officialName: this.reactionPrompt.officialName,
        heat: this.reactionPrompt.heat,
        playerTechs: this.reactionPrompt.playerTechs,
        warnings: this.reactionPrompt.warnings,
        refRiskLabel: this.reactionPrompt.refRiskLabel,
        warnBadge: this.reactionPrompt.warnBadge,
        timer: Math.max(0, this.reactionPrompt.timer),
        duration: this.reactionPrompt.duration,
      } : null,
      freeThrow: (this.phase === 'freethrow' && ft) ? {
        active: true,
        shooterName: ftShooter?.player?.name || 'Shooter',
        shooterFt: ft.profile.effectiveFt,
        intensity: ft.profile.intensity,
        composure: ft.profile.composure,
        isCrunch: ft.profile.isCrunch,
        current: ft.current,
        total: ft.total,
        madeCount: ft.madeCount,
        isUserShooter: ft.isUserShooter,
        stage: ft.stage,
        retainBall: ft.retainBall,
        foulLabel: ft.foulLabel,
      } : null,
      lastPbp: this.session.pbp[0]?.text || '',
    });
  }

  // ===== RENDERING =====

  buildCourtCache(width, height) {
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const ctx = off.getContext('2d');
    paintTeamCourtCanvas(ctx, this.session.homeTeam, 0, 0, width, height, width, height);

    this.courtCache = off;
    this.cachedW = width;
    this.cachedH = height;
  }

  getCameraMetrics(cw, ch) {
    const angle = this.cameraConfig?.angle || 'broadcast';
    const zoom = clamp(this.cameraConfig?.zoom || 1.0, 0.75, 1.4);
    const isLandscape = cw >= ch;

    if (angle === 'full') {
      const sx = (cw / (L + 2)) * zoom;
      const sy = (ch / (W + 2)) * zoom;
      return { sx, sy, viewX: cw / sx, viewY: ch / sy, angle, zoom };
    }

    if (angle === '2k') {
      // Behind-the-offense vertical camera: court length (X) maps to screen height (ch), width (Y) maps to screen width (cw)
      if (isLandscape) {
        const sx = (ch / 45) * zoom;
        const sy = Math.min(cw / (W + 2), sx * 1.38) * zoom;
        return { sx, sy, viewX: ch / sx, viewY: cw / sy, angle, zoom };
      }
      // Portrait mobile 2K Cam: full 50ft sideline-to-sideline fits horizontally, ~60ft vertically
      const sy = (cw / (W + 1)) * zoom;
      const sx = Math.max(sy * 1.05, (ch / 60) * zoom);
      return { sx, sy, viewX: ch / sx, viewY: cw / sy, angle, zoom };
    }

    // Broadcast (default): slightly zoomed out to ~55ft horizontally (at 1.0x) with full 50ft sidelines visible
    if (isLandscape) {
      const sx = (cw / 55) * zoom;
      const syZoom = zoom > 1.0 ? (1 + (zoom - 1) * 0.7) : (0.85 + 0.15 * zoom);
      const sy = (ch / (W + 0.8)) * syZoom;
      return { sx, sy, viewX: cw / sx, viewY: ch / sy, angle, zoom };
    }
    const sx = (cw / 42) * zoom;
    const sy = Math.min(sx, (ch / (W + 1)) * Math.max(0.9, zoom));
    return { sx, sy, viewX: cw / sx, viewY: ch / sy, angle, zoom };
  }

  updateCamera(dt) {
    const cw = this.canvas.width || 1128;
    const ch = this.canvas.height || 600;
    const { viewX, viewY, angle } = this.getCameraMetrics(cw, ch);

    // Smoothly rotate camera toward target angle (handles 2K Cam smooth 180° possession flip)
    const targetRot = this.getTargetCamRot();
    const rotAlpha = 1 - Math.exp(-6.8 * Math.min(dt, 0.1));
    let rotDiff = targetRot - this.camRot;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    this.camRot += rotDiff * rotAlpha;
    if (Math.abs(targetRot - this.camRot) < 0.002) this.camRot = targetRot;

    const atkR = this.attackRight(this.possession);
    const lookAhead = angle === 'full'
      ? 0
      : (this.ball.state === 'shot' ? (atkR ? 8.5 : -8.5) : (atkR ? 5.8 : -5.8));
    const ctrl = this.userSide !== 'spectate' ? this.getEntity(this.controlledId) : null;

    let tx = this.ball.x + lookAhead;
    let ty = this.ball.y;
    if (ctrl && this.ball.state === 'held') {
      tx = tx * 0.80 + ctrl.x * 0.20;
      ty = ty * 0.80 + ctrl.y * 0.20;
    }

    const minCamX = Math.min(L / 2, viewX / 2 - 1.5);
    const maxCamX = Math.max(L / 2, L - viewX / 2 + 1.5);
    tx = clamp(tx, minCamX, maxCamX);

    if (viewY >= W - 0.5) {
      ty = W / 2;
    } else {
      const minCamY = Math.min(W / 2, viewY / 2 - 1.0);
      const maxCamY = Math.max(W / 2, W - viewY / 2 + 1.0);
      ty = clamp(ty, minCamY, maxCamY);
    }

    const alpha = 1 - Math.exp(-5.6 * Math.min(dt, 0.1));
    this.camX += (tx - this.camX) * alpha;
    this.camY += (ty - this.camY) * alpha;
  }

  get clockSec() {
    return this.liveQuarterClock;
  }

  renderHudOverlay3D(ctx, cw, ch) {
    const r3d = this.renderer3D;
    if (!r3d) return;

    // 1. Sleek broadcast on-floor nameplate (controlled player in user mode, active ball handler in CPU vs CPU)
    const focusEnt = this.userSide === 'spectate'
      ? (this.ball?.holderId ? this.getEntity(this.ball.holderId) : null)
      : this.getEntity(this.controlledId);
    if (focusEnt) {
      const p = r3d.projectToScreen(focusEnt.x, focusEnt.y, 0.1, cw, ch);
      if (p.visible) {
        const name = focusEnt.player?.name || focusEnt.name || '';
        const pct = clamp((focusEnt.turbo ?? 100) / 100, 0, 1);
        const shortName = (name.split(' ').slice(-1)[0] || name).toUpperCase();
        const holding = this.ball?.state === 'held' && this.ball?.holderId === focusEnt.id;
        const handTag = !holding
          ? ''
          : focusEnt.dribbleState === 'picked_up'
            ? ' · DEAD'
            : focusEnt.dribbleState === 'triple_threat'
              ? ' · TT'
              : (focusEnt.dribbleHand === 'left' ? ' · L' : ' · R');
        const label = `${shortName}${handTag}`;
        const fSize = Math.round(clamp(11 * p.scale, 10, 14));
        ctx.save();
        ctx.font = `800 ${fSize}px "Barlow Condensed", sans-serif`;
        const tw = ctx.measureText(label).width;
        const pillW = Math.max(52, tw + 16);
        const pillH = fSize + 7;
        const px0 = p.x - pillW / 2;
        const py0 = p.y + 11;

        // Glass pill backdrop + team color left accent
        ctx.fillStyle = 'rgba(8, 12, 20, 0.78)';
        ctx.strokeStyle = holding && focusEnt.dribbleState === 'picked_up'
          ? 'rgba(251, 191, 36, 0.85)'
          : holding && focusEnt.handExposed
            ? 'rgba(249, 115, 22, 0.85)'
            : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(px0, py0, pillW, pillH, 999);
        ctx.fill();
        ctx.stroke();

        // Compact turbo bar embedded along bottom edge of pill
        const barW = pillW - 10;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(px0 + 5, py0 + pillH - 3.5, barW, 2.2);
        ctx.fillStyle = pct > 0.35 ? '#35c47a' : '#e35d56';
        ctx.fillRect(px0 + 5, py0 + pillH - 3.5, barW * pct, 2.2);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = holding && focusEnt.dribbleState === 'picked_up'
          ? '#fbbf24'
          : holding && focusEnt.handExposed
            ? '#fb923c'
            : '#f8fafc';
        ctx.fillText(label, p.x, py0 + pillH * 0.43);
        ctx.restore();
      }
    }

    // 2. Shot timing / Free Throw meter projected directly next to 3D shooter!
    if (this.shotMeter.active) {
      const shooter = this.getEntity(this.shotMeter.playerId);
      if (shooter) {
        const p = r3d.projectToScreen(shooter.x, shooter.y, shooter.z + 4.8, cw, ch);
        if (p.visible) {
          const m = this.shotMeter;
          const isFt = !!m.isFreeThrow;
          const sc = clamp(p.scale, 0.85, 1.5);
          const w = Math.round((isFt ? 16 : 13) * sc);
          const h = Math.round((isFt ? 88 : 72) * sc);
          const cx = p.x + Math.round((isFt ? 36 : 26) * sc);
          const top = p.y - h * 0.55;
          const highPressure = isFt && (m.intensity || 0) >= 70;

          ctx.save();
          ctx.fillStyle = 'rgba(10,12,16,0.92)';
          ctx.strokeStyle = highPressure ? 'rgba(249,115,22,0.92)' : isFt ? 'rgba(229,163,67,0.88)' : 'rgba(255,250,240,0.62)';
          ctx.lineWidth = isFt ? 2.2 : 1.7;
          ctx.beginPath();
          ctx.roundRect(cx, top, w, h, 4);
          ctx.fill();
          ctx.stroke();

          if (isFt) {
            ctx.fillStyle = highPressure ? '#f97316' : '#e5a343';
            ctx.font = `800 ${Math.round(12 * sc)}px "Barlow Condensed", sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('FT', cx + w / 2, top - 6);
          }

          const gTop = top + h * (1 - m.greenEnd);
          const gH = h * (m.greenEnd - m.greenStart);
          ctx.fillStyle = '#35c47a';
          ctx.fillRect(cx + 1.5, gTop, w - 3, gH);

          if (isFt) {
            const midY = top + h * (1 - (m.greenStart + m.greenEnd) / 2);
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fillRect(cx + 1.5, midY - 0.8, w - 3, 1.6);
          }

          const curY = top + h * (1 - m.value);
          ctx.fillStyle = (m.value >= m.greenStart && m.value <= m.greenEnd) ? '#9effc8' : '#f3f1ed';
          ctx.fillRect(cx - 2.5, curY - 2.2, w + 5, 4.4);
          ctx.restore();
        }
      }
    }

    // 3. NBA 2K-style Icon Passing badges projected cleanly above 3D teammates
    if (this.iconPassMode && this.possession === this.userSide && this.ball.state === 'held') {
      const map = this.getIconPassMap();
      for (const item of map) {
        const p = r3d.projectToScreen(item.entity.x, item.entity.y, item.entity.z + 7.4, cw, ch);
        if (!p.visible) continue;
        const br = clamp(16 * p.scale, 13, 24);
        ctx.save();
        ctx.fillStyle = 'rgba(10,12,16,0.92)';
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = item.color;
        ctx.font = `800 ${Math.round(br * 1.1)}px "Barlow Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label, p.x, p.y + 0.5);
        ctx.restore();
      }
    }

    // 4. Floating event callouts (SWISH!, GREEN!, DEFLECTION!, FOUL!, etc.)
    for (const f of this.floatTexts) {
      const p = r3d.projectToScreen(f.x, f.y, 7.2, cw, ch);
      if (!p.visible) continue;
      const alpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(clamp(20 * p.scale, 14, 30))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, p.x, p.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, p.x, p.y);
      ctx.restore();
    }

    // 5. Screen-space Icon Pass pill & Center Banner
    if (this.iconPassMode && this.possession === this.userSide && this.ball.state === 'held') {
      ctx.save();
      ctx.fillStyle = 'rgba(10,12,16,0.86)';
      ctx.strokeStyle = '#e5a343';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cw / 2 - 90, 14, 180, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5a343';
      ctx.font = '800 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ICON PASS (A / B / X / Y)', cw / 2, 29);
      ctx.restore();
    }

    if (this.banner.timer > 0) {
      const alpha = Math.min(1, this.banner.timer * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10,12,16,0.82)';
      ctx.fillRect(cw * 0.22, ch * 0.39, cw * 0.56, ch * 0.22);
      ctx.strokeStyle = this.banner.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cw * 0.22, ch * 0.39, cw * 0.56, ch * 0.22);
      ctx.fillStyle = this.banner.color;
      ctx.font = `800 ${Math.round(clamp(cw * 0.045, 28, 60))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.banner.text, cw / 2, ch * 0.475);
      if (this.banner.sub) {
        ctx.fillStyle = '#f3f1ed';
        ctx.font = `600 ${Math.round(clamp(cw * 0.015, 13, 22))}px "Inter", sans-serif`;
        ctx.fillText(this.banner.sub, cw / 2, ch * 0.555);
      }
      ctx.restore();
    }
  }

  render() {
    const canvas = this.canvas;
    const ctx = this.ctx;

    // Match canvas resolution dynamically to full container size
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 50 && rect.height > 50) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (Math.abs(canvas.width - targetW) > 2 || Math.abs(canvas.height - targetH) > 2) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    }

    const cw = canvas.width;
    const ch = canvas.height;

    // === TRUE 3D ARENA RENDER PATH ===
    if (this.renderMode === '3d' && this.renderer3D) {
      ctx.clearRect(0, 0, cw, ch);
      this.renderer3D.render(this);
      this.renderHudOverlay3D(ctx, cw, ch);
      return;
    }

    const { sx, sy } = this.getCameraMetrics(cw, ch);
    const ps = Math.max(sx, sy) * 0.62 + Math.min(sx, sy) * 0.38;
    const worldW = Math.max(120, Math.round(L * sx));
    const worldH = Math.max(80, Math.round(W * sy));

    if (!this.courtCache || this.cachedW !== worldW || this.cachedH !== worldH) {
      this.buildCourtCache(worldW, worldH);
    }

    // Arena dark backdrop outside court apron
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, cw, ch);

    // ===== WORLD-SPACE CAMERA TRANSFORM =====
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    if (Math.abs(this.camRot) > 0.001) ctx.rotate(this.camRot);
    ctx.translate(-this.camX * sx, -this.camY * sy);
    ctx.drawImage(this.courtCache, 0, 0);

    // Draw subtle attacking hoop directional arrow for user
    if (this.userSide !== 'spectate' && this.phase === 'play') {
      const atkR = this.attackRight(this.userSide);
      const ax = atkR ? worldW - sx * 12 : sx * 12;
      const ay = this.cameraConfig?.angle === '2k' ? worldH / 2 : sy * 2.2;
      ctx.save();
      ctx.translate(ax, ay);
      if (Math.abs(this.camRot) > 0.001) ctx.rotate(-this.camRot);
      ctx.fillStyle = 'rgba(229,163,67,0.62)';
      ctx.font = `700 ${Math.round(clamp(ps * 0.95, 13, 24))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      const label = this.cameraConfig?.angle === '2k'
        ? (this.possession === this.userSide ? 'ATTACK ▲' : 'DEFEND')
        : (this.possession === this.userSide ? (atkR ? 'ATTACK →' : '← ATTACK') : 'DEFEND');
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    // Draw active screen ring
    if (this.screenActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(229,163,67,0.7)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(this.screenActive.x * sx, this.screenActive.y * sy, 2.2 * ps, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sort players by screen-down depth for clean pseudo-2.5D overlap in any camera angle
    const sinR = Math.sin(this.camRot);
    const cosR = Math.cos(this.camRot);
    const sorted = [...this.entities].sort((a, b) => (a.x * sx * sinR + a.y * sy * cosR) - (b.x * sx * sinR + b.y * sy * cosR));
    let ballDrawn = false;
    for (const e of sorted) {
      if (this.ball.behindPlayerId === e.id && !ballDrawn) {
        this.drawBall(ctx, sx, sy);
        ballDrawn = true;
      }
      this.drawPlayer(ctx, e, sx, sy);
    }

    // Draw hoops & animated nets above players
    this.drawHoop(ctx, true, sx, sy);
    this.drawHoop(ctx, false, sx, sy);

    // Draw ball & trail
    if (!ballDrawn) this.drawBall(ctx, sx, sy);

    // Draw shot timing meter next to shooter
    if (this.shotMeter.active) {
      const shooter = this.getEntity(this.shotMeter.playerId);
      if (shooter) this.drawShotMeter(ctx, shooter, sx, sy);
    }

    // NBA 2K-style Icon Passing overlay above teammates (upright in screen-space)
    if (this.iconPassMode && this.possession === this.userSide && this.ball.state === 'held') {
      const map = this.getIconPassMap();
      for (const item of map) {
        const bx = item.entity.x * sx;
        const by = item.entity.y * sy;
        const liftY = -item.entity.z * ps * 0.65 - item.entity.radius * ps * 1.95;
        const br = clamp(ps * 0.85, 13, 22);
        ctx.save();
        ctx.translate(bx, by);
        if (Math.abs(this.camRot) > 0.001) ctx.rotate(-this.camRot);
        ctx.fillStyle = 'rgba(10,12,16,0.92)';
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, liftY, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = item.color;
        ctx.font = `800 ${Math.round(br * 1.1)}px "Barlow Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label, 0, liftY + 0.5);
        ctx.restore();
      }
    }

    // Floating event popups (upright in screen-space)
    for (const f of this.floatTexts) {
      const alpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x * sx, f.y * sy);
      if (Math.abs(this.camRot) > 0.001) ctx.rotate(-this.camRot);
      ctx.font = `800 ${Math.round(clamp(ps * 1.05, 14, 28))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    // Particles (world-space)
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, p.size * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    // ===== END WORLD-SPACE CAMERA TRANSFORM =====

    // Screen-space Icon Pass top pill
    if (this.iconPassMode && this.possession === this.userSide && this.ball.state === 'held') {
      ctx.save();
      ctx.fillStyle = 'rgba(10,12,16,0.86)';
      ctx.strokeStyle = '#e5a343';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cw / 2 - 90, 14, 180, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5a343';
      ctx.font = '800 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ICON PASS (A / B / X / Y)', cw / 2, 29);
      ctx.restore();
    }

    // Screen-space Center Banner (Tip-off, Q2, Shot Clock, Final)
    if (this.banner.timer > 0) {
      const alpha = Math.min(1, this.banner.timer * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10,12,16,0.82)';
      ctx.fillRect(cw * 0.22, ch * 0.39, cw * 0.56, ch * 0.22);
      ctx.strokeStyle = this.banner.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cw * 0.22, ch * 0.39, cw * 0.56, ch * 0.22);
      ctx.fillStyle = this.banner.color;
      ctx.font = `800 ${Math.round(clamp(cw * 0.045, 28, 60))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.banner.text, cw / 2, ch * 0.475);
      if (this.banner.sub) {
        ctx.fillStyle = '#f3f1ed';
        ctx.font = `600 ${Math.round(clamp(cw * 0.015, 13, 22))}px "Inter", sans-serif`;
        ctx.fillText(this.banner.sub, cw / 2, ch * 0.555);
      }
      ctx.restore();
    }
  }

  drawPlayer(ctx, e, sx, sy) {
    const px = e.x * sx;
    const py = e.y * sy;
    const ps = Math.max(sx, sy) * 0.62 + Math.min(sx, sy) * 0.38;
    const lift = e.z * ps * 0.58;
    const r = e.radius * ps;
    const isCtrl = e.id === this.controlledId;
    const line = this.session.box[e.side]?.[e.id];
    const isHot = (line?.hotStreak ?? 0) >= 3;
    const hasBall = this.ball.state === 'held' && this.ball.holderId === e.id;
    const isShooting = hasBall && this.shotMeter.active;

    ctx.save();
    ctx.translate(px, py);
    if (Math.abs(this.camRot) > 0.001) ctx.rotate(-this.camRot);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.35, r * 0.92, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hot streak ember ring
    if (isHot) {
      ctx.strokeStyle = 'rgba(242,140,40,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 1.38, r * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Controlled player ring + stamina arc
    if (isCtrl) {
      ctx.strokeStyle = '#e5a343';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 1, r * 1.35, r * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();

      const pct = clamp(e.turbo / 100, 0, 1);
      ctx.strokeStyle = pct > 0.35 ? '#35c47a' : '#e35d56';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 1, r * 1.56, Math.PI * 0.15, Math.PI * 0.15 + Math.PI * 0.7 * pct);
      ctx.stroke();
    }

    const spd = Math.hypot(e.vx, e.vy);
    const stride = spd > 1.2 ? Math.sin(e.runPhase || 0) : 0;
    const bob = spd > 1.2 ? Math.abs(Math.cos(e.runPhase || 0)) * (r * 0.12) : 0;
    const postCrouch = (e.isPosting || e.isDefStance) ? r * 0.16 : 0;
    const dy = -lift - bob + postCrouch;
    const faceRight = Math.cos(e.facing + this.camRot) >= 0;
    const faceDir = faceRight ? 1 : -1;

    // Dribble / move visual choreography for 2D Classic mode (matches 3D Arena!)
    const animType = e.anim?.type || null;
    const animT = e.anim && e.anim.duration > 0 ? clamp(1 - e.anim.timer / e.anim.duration, 0, 1) : 0;
    const animProg = e.anim ? Math.sin(animT * Math.PI) : 0;
    let spinScaleX = 1;
    if (animType === 'spin') {
      spinScaleX = Math.cos(animT * Math.PI * 2);
    }
    const isShoulderDrive = animType === 'shoulder_drive';
    const isShoulderPost = animType === 'shoulder_post';
    const isBumped = animType === 'bump';
    const isDribbleMove = Boolean(animType && DRIBBLE_MOVES[animType]);
    const isPivotJab = animType === 'pivot_drag';
    const moveDir = (e.anim?.dir || faceDir);

    let leanX = 0;
    let leanY = 0;
    let tiltAng = 0;
    if (animType === 'crossover') {
      leanX = (animT < 0.36 ? -1 : 1) * animProg * moveDir * (r * 0.36);
      leanY = animProg * r * 0.22;
      tiltAng = (animT < 0.36 ? -1 : 1) * animProg * moveDir * 0.20;
    } else if (animType === 'between_legs') {
      leanX = animProg * moveDir * (r * 0.22);
      leanY = animProg * r * 0.30;
      tiltAng = animProg * moveDir * 0.14;
    } else if (animType === 'behind_back') {
      leanX = animProg * moveDir * (r * 0.32);
      leanY = animProg * r * 0.18;
      tiltAng = -animProg * moveDir * 0.18;
    } else if (animType === 'in_and_out') {
      const fDir = animT < 0.46 ? -1 : 1;
      leanX = fDir * Math.sin((animT < 0.46 ? animT / 0.46 : (animT - 0.46) / 0.54) * Math.PI) * moveDir * (r * 0.34);
      tiltAng = fDir * animProg * moveDir * 0.22;
    } else if (animType === 'hesitation') {
      leanY = -animProg * r * 0.20; // rises upright!
    } else if (animType === 'shammgod') {
      if (animT < 0.48) {
        const p = animT / 0.48;
        leanX = faceDir * p * (r * 0.36);
        leanY = p * r * 0.24;
        tiltAng = faceDir * p * 0.22;
      } else {
        const p = Math.sin(((animT - 0.48) / 0.52) * Math.PI);
        leanX = moveDir * p * (r * 0.42);
        leanY = (1 - (animT - 0.48) / 0.52) * r * 0.18;
        tiltAng = moveDir * p * 0.26;
      }
    } else if (animType === 'snatch_back') {
      leanX = -faceDir * animProg * (r * 0.32);
      leanY = -Math.sin(Math.min(1, animT / 0.65) * Math.PI) * (r * 0.34); // hop-back arc!
      tiltAng = -faceDir * animProg * 0.18;
    } else if (animType === 'stutter_step') {
      leanX = Math.sin(animT * Math.PI * 4) * animProg * (r * 0.24);
      leanY = animProg * r * 0.18;
      tiltAng = Math.sin(animT * Math.PI * 4) * animProg * 0.16;
    } else if (isPivotJab) {
      leanX = faceDir * animProg * (r * 0.28);
      leanY = animProg * r * 0.18;
      tiltAng = faceDir * animProg * 0.16;
    } else if (isShoulderDrive) {
      leanX = animProg * e.anim.dir * (r * 0.42);
      leanY = animProg * r * 0.16;
      tiltAng = e.anim.dir * animProg * 0.28;
    } else if (isShoulderPost) {
      leanX = animProg * e.anim.dir * (r * 0.30);
      leanY = animProg * r * 0.16;
      tiltAng = e.anim.dir * animProg * 0.18;
    } else if (isBumped) {
      leanX = -animProg * e.anim.dir * (r * 0.38);
      tiltAng = -e.anim.dir * animProg * 0.24;
    }

    ctx.save();
    ctx.translate(leanX, dy + leanY);
    if (tiltAng) ctx.rotate(tiltAng);

    // Kinetic shoulder-bump shockwave arc
    if (isShoulderDrive || isShoulderPost) {
      ctx.save();
      ctx.strokeStyle = isShoulderDrive ? 'rgba(229, 163, 67, 0.78)' : 'rgba(227, 93, 86, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      const arcAng = e.anim.dir >= 0 ? 0 : Math.PI;
      ctx.arc(e.anim.dir * r * 0.55, -r * 0.15, r * (0.7 + animProg * 0.55), arcAng - 0.85, arcAng + 0.85);
      ctx.stroke();
      ctx.restore();
    }

    const ap = e.appearance || {};
    const ws = e.widthScale || 1.0;
    const hs = e.heightScale || 1.0;
    const legCol = ap.legSleeve === 'both' ? (e.accentColor || '#1f232a') : (e.skinTone || '#d99b6c');
    const shoeMap = { team: e.teamColor, white: '#f3f1ed', black: '#1b1f26', gold: '#e5a343', red: '#d64541' };
    const shoeCol = shoeMap[ap.shoeColor] || '#f3f1ed';

    // 1. Animated Legs, Compression Sleeves & Multi-Tone Sneakers
    let stanceSpread = (e.isDefStance || e.isPosting || isShoulderPost) ? r * 0.20 : 0;
    let legSwing = stride * r * 0.45;
    if (animType === 'between_legs') {
      stanceSpread = r * 0.44 * animProg; // Deep scissor split!
    } else if (animType === 'stutter_step') {
      stanceSpread = r * 0.22 * animProg;
      legSwing = Math.sin(animT * Math.PI * 6) * r * 0.46 * animProg; // Rapid choppy steps!
    } else if (animType === 'crossover' || animType === 'shammgod' || animType === 'snatch_back') {
      stanceSpread = r * 0.30 * animProg;
    } else if (isPivotJab) {
      stanceSpread = r * 0.34 * animProg;
    }
    const lFootX = -r * 0.24 * ws - stanceSpread - legSwing * 0.5;
    const lFootY = r * 0.90 * hs - Math.max(0, -stride) * r * 0.18;
    const rFootX = r * 0.24 * ws + stanceSpread + legSwing * 0.5;
    const rFootY = r * 0.90 * hs - Math.max(0, stride) * r * 0.18;

    ctx.lineCap = 'round';
    ctx.strokeStyle = legCol;
    ctx.lineWidth = Math.max(2.4, r * 0.26 * ws);
    ctx.beginPath();
    ctx.moveTo(-r * 0.22 * ws - stanceSpread, r * 0.34);
    ctx.lineTo(lFootX, lFootY);
    ctx.moveTo(r * 0.22 * ws + stanceSpread, r * 0.34);
    ctx.lineTo(rFootX, rFootY);
    ctx.stroke();

    // Sneakers (upper + crisp white midsole)
    ctx.fillStyle = shoeCol;
    ctx.beginPath();
    ctx.ellipse(lFootX + faceDir * r * 0.08, lFootY + r * 0.03, r * 0.20, r * 0.10, 0, 0, Math.PI * 2);
    ctx.ellipse(rFootX + faceDir * r * 0.08, rFootY + r * 0.03, r * 0.20, r * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lFootX - r * 0.08, lFootY + r * 0.09);
    ctx.lineTo(lFootX + faceDir * r * 0.22, lFootY + r * 0.09);
    ctx.moveTo(rFootX - r * 0.08, rFootY + r * 0.09);
    ctx.lineTo(rFootX + faceDir * r * 0.22, rFootY + r * 0.09);
    ctx.stroke();

    // 2. Shorts with Waistband & Side Trim
    ctx.fillStyle = e.teamColor;
    ctx.beginPath();
    ctx.roundRect(-r * 0.56 * ws, r * 0.12, r * 1.12 * ws, r * 0.38 * hs, r * 0.14);
    ctx.fill();
    ctx.fillStyle = e.accentColor || '#1f232a';
    ctx.fillRect(-r * 0.55 * ws, r * 0.11, r * 1.10 * ws, r * 0.08);

    // 3. Jersey Torso with V-Neck & Side Stripes
    ctx.save();
    ctx.scale(Math.abs(spinScaleX) < 0.25 ? 0.25 : spinScaleX, 1);
    ctx.fillStyle = e.teamColor;
    ctx.strokeStyle = isCtrl ? '#f7d188' : (e.accentColor || '#1f232a');
    ctx.lineWidth = isCtrl ? 2.1 : 1.3;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62 * ws, -r * 0.56 * hs, r * 1.24 * ws, r * 0.78 * hs, r * 0.26);
    ctx.fill();
    ctx.stroke();

    // Side trim stripes
    ctx.fillStyle = e.accentColor || '#e5a343';
    ctx.fillRect(-r * 0.60 * ws, -r * 0.32 * hs, r * 0.09, r * 0.48 * hs);
    ctx.fillRect(r * 0.51 * ws, -r * 0.32 * hs, r * 0.09, r * 0.48 * hs);

    // V-neck collar
    ctx.strokeStyle = e.accentColor || '#ffffff';
    ctx.lineWidth = Math.max(1.4, r * 0.10);
    ctx.beginPath();
    ctx.moveTo(-r * 0.22 * ws, -r * 0.55 * hs);
    ctx.lineTo(0, -r * 0.40 * hs);
    ctx.lineTo(r * 0.22 * ws, -r * 0.55 * hs);
    ctx.stroke();

    // Jersey Number (with subtle shadow)
    ctx.font = `800 ${Math.round(r * 0.70)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(String(e.player.jersey), 0.8, -r * 0.14 * hs + 0.8);
    ctx.fillStyle = e.textColor;
    ctx.fillText(String(e.player.jersey), 0, -r * 0.14 * hs);
    ctx.restore();

    // 4. Animated Arms & Shooting Sleeves
    const drawArm = (x0, y0, x1, y1, hasSleeve) => {
      ctx.strokeStyle = hasSleeve ? (e.accentColor || '#1f232a') : (e.skinTone || '#d99b6c');
      ctx.lineWidth = Math.max(2.1, r * 0.22 * ws);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      // Hand
      ctx.fillStyle = e.skinTone || '#d99b6c';
      ctx.beginPath();
      ctx.arc(x1, y1, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
    };
    const leftSlv = ap.armSleeve === 'left' || ap.armSleeve === 'both';
    const rightSlv = ap.armSleeve === 'right' || ap.armSleeve === 'both';
    const armSwing = stride * r * 0.38;
    const isStealing = animType === 'steal';
    const isPumpFake = animType === 'pump_fake';
    const isJumping = e.z > 0.8;

    if (isShooting || isJumping || isPumpFake) {
      drawArm(-r * 0.56 * ws, -r * 0.36 * hs, -r * 0.68 * ws, -r * 1.06 * hs, leftSlv);
      drawArm(r * 0.56 * ws, -r * 0.36 * hs, r * 0.65 * ws, -r * 1.12 * hs, rightSlv);
    } else if (isShoulderDrive || isShoulderPost) {
      const sd = e.anim.dir;
      drawArm(sd * r * 0.52 * ws, -r * 0.34 * hs, sd * r * 0.92 * ws, -r * 0.18 * hs, sd < 0 ? leftSlv : rightSlv);
      drawArm(-sd * r * 0.52 * ws, -r * 0.34 * hs, -sd * r * 0.78 * ws, 0, sd < 0 ? rightSlv : leftSlv);
    } else if (isBumped) {
      drawArm(-r * 0.56 * ws, -r * 0.36 * hs, -r * 1.02 * ws, -r * 0.68 * hs, leftSlv);
      drawArm(r * 0.56 * ws, -r * 0.36 * hs, r * 1.02 * ws, -r * 0.68 * hs, rightSlv);
    } else if (e.isDefStance) {
      drawArm(-r * 0.56 * ws, -r * 0.36 * hs, -r * 1.08 * ws, -r * 0.28 * hs, leftSlv);
      drawArm(r * 0.56 * ws, -r * 0.36 * hs, r * 1.08 * ws, -r * 0.28 * hs, rightSlv);
    } else if (isStealing) {
      const reach = animProg * r * 0.9;
      drawArm(faceDir * r * 0.5 * ws, -r * 0.32 * hs, faceDir * (r * 0.7 + reach), -r * 0.12 * hs, faceDir < 0 ? leftSlv : rightSlv);
      drawArm(-faceDir * r * 0.52 * ws, -r * 0.32 * hs, -faceDir * r * 0.72 * ws, r * 0.1, faceDir < 0 ? rightSlv : leftSlv);
    } else if (isDribbleMove || isPivotJab) {
      if (animType === 'hesitation') {
        // Both hands hover high in shooting threat!
        drawArm(-r * 0.56 * ws, -r * 0.35 * hs, -r * 0.42 * ws, -r * 0.68 * hs, leftSlv);
        drawArm(r * 0.56 * ws, -r * 0.35 * hs, r * 0.42 * ws, -r * 0.68 * hs, rightSlv);
      } else if (animType === 'shammgod') {
        const reach = animT < 0.48 ? (animT / 0.48) * r * 0.85 : (1 - (animT - 0.48) / 0.52) * r * 0.85;
        drawArm(faceDir * r * 0.52 * ws, -r * 0.34 * hs, faceDir * (r * 0.55 + reach), r * 0.08, faceDir < 0 ? leftSlv : rightSlv);
        drawArm(-faceDir * r * 0.52 * ws, -r * 0.34 * hs, (animT >= 0.48 ? faceDir * r * 0.35 : -faceDir * r * 0.78), r * 0.12, faceDir < 0 ? rightSlv : leftSlv);
      } else if (animType === 'between_legs') {
        // Reach low between the knees!
        drawArm(-r * 0.56 * ws, -r * 0.34 * hs, -r * 0.14 * ws, r * 0.42 * hs, leftSlv);
        drawArm(r * 0.56 * ws, -r * 0.34 * hs, r * 0.14 * ws, r * 0.42 * hs, rightSlv);
      } else if (animType === 'behind_back') {
        // Wrap hands behind torso!
        drawArm(-r * 0.56 * ws, -r * 0.34 * hs, -r * 0.18 * ws, r * 0.24 * hs, leftSlv);
        drawArm(r * 0.56 * ws, -r * 0.34 * hs, r * 0.18 * ws, r * 0.24 * hs, rightSlv);
      } else if (isPivotJab) {
        drawArm(-r * 0.56 * ws, -r * 0.34 * hs, faceDir * r * 0.48 * ws, -r * 0.08 * hs, leftSlv);
        drawArm(r * 0.56 * ws, -r * 0.34 * hs, faceDir * r * 0.62 * ws, -r * 0.08 * hs, rightSlv);
      } else {
        // Crossover, spin, in-and-out, snatch-back, stutter-step dynamic cross-body reach!
        const sweep = (animT - 0.5) * 2 * moveDir * r * 0.58;
        drawArm(-r * 0.56 * ws, -r * 0.35 * hs, -r * 0.52 * ws + sweep * 0.5, r * 0.22 - animProg * r * 0.18, leftSlv);
        drawArm(r * 0.56 * ws, -r * 0.35 * hs, r * 0.52 * ws + sweep * 0.5, r * 0.22 - animProg * r * 0.18, rightSlv);
      }
    } else {
      const handSign = e.dribbleHand === 'left' ? -1 : 1;
      const uBounce = (this.ball.dribblePhase || 0) - Math.floor(this.ball.dribblePhase || 0);
      const dribblePump = hasBall ? (4 * uBounce * (1 - uBounce)) * r * 0.34 : 0;
      drawArm(-r * 0.56 * ws, -r * 0.35 * hs, -r * 0.74 * ws, r * 0.14 - (hasBall && handSign < 0 ? dribblePump : armSwing * 0.5), leftSlv);
      drawArm(r * 0.56 * ws, -r * 0.35 * hs, r * 0.74 * ws, r * 0.14 - (hasBall && handSign > 0 ? dribblePump : -armSwing * 0.5), rightSlv);
    }

    // 5. Lifelike Head, Ears, Eyes, Facial Hair, 9 Hairstyles & Headband
    const hy = -r * 0.88 * hs;
    const hr = r * 0.37;
    // Ears
    ctx.fillStyle = e.skinTone || '#d99b6c';
    ctx.beginPath();
    ctx.arc(-hr * 0.95, hy + hr * 0.05, hr * 0.22, 0, Math.PI * 2);
    ctx.arc(hr * 0.95, hy + hr * 0.05, hr * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // Head base
    ctx.beginPath();
    ctx.arc(0, hy, hr, 0, Math.PI * 2);
    ctx.fill();

    // Eyes & Brow (shifted slightly toward facing direction)
    const eyeOff = faceDir * hr * 0.18;
    ctx.fillStyle = '#141110';
    ctx.beginPath();
    ctx.arc(eyeOff - hr * 0.28, hy - hr * 0.08, hr * 0.10, 0, Math.PI * 2);
    ctx.arc(eyeOff + hr * 0.28, hy - hr * 0.08, hr * 0.10, 0, Math.PI * 2);
    ctx.fill();

    // Facial Hair
    const hairCol = ap.hairColor || '#171311';
    if (ap.facialHair === 'bushy_beard') {
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(eyeOff * 0.5, hy + hr * 0.35, hr * 0.78, 0, Math.PI);
      ctx.fill();
    } else if (ap.facialHair === 'full_beard') {
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(0, hy + hr * 0.16, hr * 0.88, 0.1, Math.PI - 0.1);
      ctx.fill();
    } else if (ap.facialHair === 'goatee') {
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.ellipse(eyeOff * 0.6, hy + hr * 0.58, hr * 0.32, hr * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (ap.facialHair === 'stubble') {
      ctx.fillStyle = 'rgba(20,16,14,0.28)';
      ctx.beginPath();
      ctx.arc(0, hy + hr * 0.16, hr * 0.88, 0.2, Math.PI - 0.2);
      ctx.fill();
    }

    // Hairstyles
    ctx.fillStyle = hairCol;
    const hsType = ap.hairStyle || 'fade';
    if (hsType === 'bald') {
      // Subtle head shine
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.beginPath();
      ctx.ellipse(-hr * 0.25, hy - hr * 0.45, hr * 0.24, hr * 0.12, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (hsType === 'buzz') {
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.12, hr * 0.98, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (hsType === 'fade') {
      ctx.beginPath();
      ctx.roundRect(-hr * 0.88, hy - hr * 1.15, hr * 1.76, hr * 0.62, hr * 0.24);
      ctx.fill();
    } else if (hsType === 'fro') {
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.38, hr * 1.24, Math.PI * 0.88, Math.PI * 2.12);
      ctx.fill();
    } else if (hsType === 'curly') {
      for (let ci = -2; ci <= 2; ci++) {
        ctx.beginPath();
        ctx.arc(ci * hr * 0.36, hy - hr * (0.85 - Math.abs(ci) * 0.08), hr * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (hsType === 'wavy') {
      ctx.beginPath();
      ctx.ellipse(faceDir * hr * 0.12, hy - hr * 0.72, hr * 1.04, hr * 0.46, faceDir * 0.18, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (hsType === 'braids') {
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.22, hr * 1.02, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hairCol;
      ctx.lineWidth = Math.max(1.5, hr * 0.22);
      for (let bi = -2; bi <= 2; bi++) {
        ctx.beginPath();
        ctx.moveTo(bi * hr * 0.34, hy - hr * 0.85);
        ctx.lineTo(bi * hr * 0.42, hy + hr * 0.28);
        ctx.stroke();
      }
    } else if (hsType === 'dreads') {
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.26, hr * 1.06, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hairCol;
      ctx.lineWidth = Math.max(1.8, hr * 0.26);
      for (let di = -3; di <= 3; di++) {
        ctx.beginPath();
        ctx.moveTo(di * hr * 0.30, hy - hr * 0.75);
        ctx.lineTo(di * hr * 0.38 - faceDir * hr * 0.12, hy + hr * 0.58);
        ctx.stroke();
      }
    } else if (hsType === 'mohawk') {
      ctx.beginPath();
      ctx.roundRect(-hr * 0.28, hy - hr * 1.35, hr * 0.56, hr * 0.82, hr * 0.2);
      ctx.fill();
    }

    // Team Headband
    if (ap.headband) {
      ctx.strokeStyle = e.accentColor || '#e5a343';
      ctx.lineWidth = Math.max(1.8, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-hr * 0.94, hy - hr * 0.34);
      ctx.lineTo(hr * 0.94, hy - hr * 0.34);
      ctx.stroke();
    }

    ctx.restore();

    // Compact surname label beneath controlled or ball handler
    if (isCtrl || hasBall) {
      const fSize = Math.round(clamp(ps * 0.62, 11, 18));
      ctx.font = `700 ${fSize}px "Inter", sans-serif`;
      ctx.fillStyle = 'rgba(10,12,16,0.78)';
      const w = ctx.measureText(e.player.lastName).width + 10;
      const pillH = fSize + 6;
      const pillY = r * 1.06 * (e.heightScale || 1);
      ctx.beginPath();
      ctx.roundRect(-w / 2, pillY, w, pillH, 4);
      ctx.fill();
      ctx.fillStyle = isCtrl ? '#f6c46a' : '#f3f1ed';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.player.lastName, 0, pillY + pillH / 2);
    }

    ctx.restore();
  }

  drawHoop(ctx, isLeft, sx, sy) {
    const hx = (isLeft ? COURT_DIMS.HOOP_X_LEFT : COURT_DIMS.HOOP_X_RIGHT) * sx;
    const hy = COURT_DIMS.HOOP_Y * sy;
    const boardX = (isLeft ? 4.0 : L - 4.0) * sx;
    const wave = this.netWave[isLeft ? 'left' : 'right'];

    // Backboard
    ctx.strokeStyle = '#f3f1ed';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(boardX, hy - 3.0 * sy);
    ctx.lineTo(boardX, hy + 3.0 * sy);
    ctx.stroke();

    // Support arm
    ctx.strokeStyle = '#1f232a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(isLeft ? 0 : L * sx, hy);
    ctx.lineTo(boardX, hy);
    ctx.stroke();

    const ps = Math.max(sx, sy) * 0.62 + Math.min(sx, sy) * 0.38;
    // Net ripple
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(hx, hy, (0.9 + wave * 0.6) * ps, 0, Math.PI * 2);
    ctx.stroke();

    // Orange rim
    ctx.strokeStyle = '#eb5d22';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 0.85 * ps, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawBall(ctx, sx, sy) {
    const b = this.ball;
    const ps = Math.max(sx, sy) * 0.62 + Math.min(sx, sy) * 0.38;
    const hasRot = Math.abs(this.camRot) > 0.001;

    // Trail on passes & shots (lift perpendicular to screen-up)
    if (b.trail.length > 1) {
      for (let i = 1; i < b.trail.length; i++) {
        const t = i / b.trail.length;
        const pt = b.trail[i];
        ctx.save();
        ctx.translate(pt.x * sx, pt.y * sy);
        if (hasRot) ctx.rotate(-this.camRot);
        ctx.fillStyle = `rgba(242,155,66,${t * 0.35})`;
        ctx.beginPath();
        ctx.arc(0, -pt.z * ps * 0.42, (0.55 + t * 0.4) * ps * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const px = b.x * sx;
    const py = b.y * sy;
    const br = (0.64 + b.z * 0.022) * ps;
    const lift = Math.max(0, b.z - 0.38) * ps * 0.44;
    const squash = (b.dribbleSquash || 0) * (b.z < 0.85 ? 0.14 : 0);

    ctx.save();
    ctx.translate(px, py);
    if (hasRot) ctx.rotate(-this.camRot);

    // Height-reactive ground shadow (tight & dark on hardwood impact, wider & softer when airborne)
    const shScale = clamp(1 - b.z * 0.042, 0.42, 1.05);
    const shAlpha = clamp(0.44 - b.z * 0.022, 0.14, 0.44);
    ctx.fillStyle = `rgba(0,0,0,${shAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 2, 0.66 * ps * shScale, 0.38 * ps * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle floor impact ripple on hardwood dribble bounce
    if ((b.dribbleSquash || 0) > 0.15) {
      const rp = 1 - b.dribbleSquash;
      ctx.strokeStyle = `rgba(243,152,62,${(b.dribbleSquash * 0.38).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 2, (0.55 + rp * 0.75) * ps, (0.30 + rp * 0.42) * ps, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Basketball body with subtle floor-contact squash & rotating seams
    ctx.save();
    ctx.translate(0, -lift);
    ctx.scale(1 + squash, 1 - squash);
    const grad = ctx.createRadialGradient(-br * 0.25, -br * 0.25, br * 0.1, 0, 0, br);
    grad.addColorStop(0, '#f7a145');
    grad.addColorStop(0.75, '#d4661a');
    grad.addColorStop(1, '#9c3e0e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();

    // Basketball rib seams rotating with dribble / shot backspin
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(b.spinAngle || 0);
    ctx.strokeStyle = 'rgba(32,14,4,0.62)';
    ctx.lineWidth = Math.max(0.9, br * 0.11);
    ctx.beginPath();
    ctx.moveTo(-br, 0);
    ctx.lineTo(br, 0);
    ctx.moveTo(0, -br);
    ctx.lineTo(0, br);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-br * 0.72, 0, br * 0.78, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(br * 0.72, 0, br * 0.78, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(30,15,5,0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  drawShotMeter(ctx, shooter, sx, sy) {
    const m = this.shotMeter;
    const ps = Math.max(sx, sy) * 0.62 + Math.min(sx, sy) * 0.38;
    const isFt = !!m.isFreeThrow;
    const w = clamp(ps * (isFt ? 0.56 : 0.45), isFt ? 12 : 10, isFt ? 18 : 15);
    const h = clamp(ps * (isFt ? 2.85 : 2.5), isFt ? 66 : 56, isFt ? 94 : 82);
    const cx = shooter.radius * ps * 1.75;
    const cy = -ps * 0.5;
    const top = cy - h / 2;

    ctx.save();
    ctx.translate(shooter.x * sx, shooter.y * sy);
    if (Math.abs(this.camRot) > 0.001) ctx.rotate(-this.camRot);

    // Frame (glows warm red/gold under high game intensity on Free Throws)
    const highPressure = isFt && (m.intensity || 0) >= 70;
    ctx.fillStyle = 'rgba(10,12,16,0.92)';
    ctx.strokeStyle = highPressure ? 'rgba(249,115,22,0.88)' : isFt ? 'rgba(229,163,67,0.82)' : 'rgba(255,250,240,0.45)';
    ctx.lineWidth = isFt ? 2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(cx, top, w, h, 4);
    ctx.fill();
    ctx.stroke();

    if (isFt) {
      ctx.fillStyle = highPressure ? '#f97316' : '#e5a343';
      ctx.font = `800 ${Math.max(10, Math.round(ps * 0.38))}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('FT', cx + w / 2, top - 5);
    }

    // Green release window
    const gTop = top + h * (1 - m.greenEnd);
    const gH = h * (m.greenEnd - m.greenStart);
    ctx.fillStyle = '#35c47a';
    ctx.fillRect(cx + 1.5, gTop, w - 3, gH);

    // Sweet-spot center tick on Free Throws
    if (isFt) {
      const midY = top + h * (1 - (m.greenStart + m.greenEnd) / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(cx + 1.5, midY - 0.75, w - 3, 1.5);
    }

    // Fill marker
    const curY = top + h * (1 - m.value);
    ctx.fillStyle = (m.value >= m.greenStart && m.value <= m.greenEnd) ? '#9effc8' : '#f3f1ed';
    ctx.fillRect(cx - 2, curY - 2, w + 4, 4);
    ctx.restore();
  }
}
