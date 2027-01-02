import React, { useEffect, useRef, useState } from 'react';
import {
  Play, Pause, FastForward, Volume2, VolumeX, ArrowLeft, Zap, SlidersHorizontal, Gamepad2,
  BookOpen, CheckCircle2, Circle, GraduationCap, Camera, Flame, Timer, Flag, Video, X, Eye, Shield,
} from 'lucide-react';
import {
  CourtEngine, PLAY_NAMES, DEFENSIVE_SCHEMES, DEFENSIVE_SCHEME_IDS, CAMERA_ANGLES, loadCameraConfig, loadRenderMode,
} from '../game/courtEngine.js';
import { CourtRenderer3D, isWebGLAvailable } from '../game/courtRenderer3D.js';
import { getTeamCourtTheme } from '../game/teamCourtThemes.js';
import {
  simPossession, simQuarter, simToEnd, finalizeSession,
  getSessionHeat, setSessionStance, callSessionTimeout, adjustHeatForSub,
  resolvePendingSimChallenge,
} from '../game/simEngine.js';
import { HEAT_STANCES } from '../game/heatRivalryEngine.js';
import { sfx } from '../game/soundEngine.js';
import { calcGameScore } from '../game/analytics.js';
import {
  TeamSwatch, ShotChart, ConfirmDialog, HeatMeterButton, RivalryHeatModal, PregameRefScoutingCard,
} from './Shared.jsx';
import { PlayerPortrait } from './PlayerPortrait.jsx';
import { ControllerSettingsPanel } from './ControllerSettingsPanel.jsx';
import { ControlsGuideModal } from './ControlsGuideModal.jsx';
import DeflectionPracticeView from './DeflectionPracticeView.jsx';
import {
  TouchControlsOverlay,
  getTouchControlsMode,
  setTouchControlsMode,
  shouldShowTouchControls,
} from './TouchControlsOverlay.jsx';
import { useBackHandler } from '../game/backNavigation.js';

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

const TUTORIAL_DRILLS = [
  { id: 'move', label: 'Move Player', hint: 'WASD / Left Stick' },
  { id: 'sprint', label: 'Sprint / Turbo', hint: 'Shift / RT' },
  { id: 'pass', label: 'Smart Pass', hint: 'E / A Button' },
  { id: 'iconPass', label: '2K Icon Pass', hint: 'I / RB Button' },
  { id: 'crossover', label: 'Dribble Move', hint: 'F / B Button' },
  { id: 'shoulder', label: 'Lower Shoulder', hint: 'B / R3 / BUMP' },
  { id: 'postUp', label: 'Post-Up', hint: 'Hold Z / LT' },
  { id: 'shotFake', label: 'Shot Fake / Pivot', hint: 'Tap Space / X' },
  { id: 'shoot', label: 'Jump Shot', hint: 'Hold Space / X' },
  { id: 'dunk', label: 'Turbo Rim Attack', hint: 'Shift + Drive + Shot' },
  { id: 'screen', label: 'Call Screen', hint: 'Q / LB' },
  { id: 'defStance', label: 'Defensive Stance', hint: 'Hold Z / LT on D' },
];

export function LiveGameView({
  session,
  league = null,
  mode: initialMode = 'play', // 'play' | 'simcast'
  userSide = 'home',
  quarterMinutes = 12,
  difficulty = 'Pro',
  isTutorial = false,
  soundOn = true,
  onToggleSound,
  onFinish,
  onExitWithoutSave,
  onLiveCourtChange,
}) {
  const initSide = userSide === 'away' ? 'away' : 'home';
  const [mode, setMode] = useState(initialMode);
  const [activeUserSide, setActiveUserSide] = useState(userSide);
  const [postgameStatTab, setPostgameStatTab] = useState('traditional');
  const [postgameTeamFilter, setPostgameTeamFilter] = useState('both');
  const [hud, setHud] = useState({
    homeScore: session.homeScore,
    awayScore: session.awayScore,
    homeFouls: session.teamFouls?.home || 0,
    awayFouls: session.teamFouls?.away || 0,
    quarter: session.quarter,
    clockSec: quarterMinutes * 60,
    shotClock: 24,
    possession: session.possession,
    activePlay: '5-Out',
    offPlay: 'Pick & Roll',
    defScheme: 'man_to_man',
    homeDefense: 'man_to_man',
    awayDefense: 'man_to_man',
    pnrCoverage: 'drop',
    possessionPhase: 'setup',
    activeRun: null,
    tacticalTicker: null,
    watchSpeed: 1.0,
    userSide,
    ballHolderName: '',
    ballHolderSide: null,
    ballHolderPts: 0,
    paused: false,
    ended: session.done,
    controlledName: '',
    controlledTurbo: 100,
    hasBall: false,
    heat: getSessionHeat(session),
    stance: session.stances?.[initSide] || 'normal',
    timeoutsLeft: session.timeouts?.[initSide] ?? 7,
    challengesLeft: session.challenges?.[initSide]?.left ?? 1,
    pendingChallenge: session.pendingChallenge?.play || null,
    lastChallengeResult: session.lastChallengeResult || null,
    lastPbp: session.pbp[0]?.text || 'Tip-off ready!',
  });
  const [simRunning, setSimRunning] = useState(initialMode === 'simcast');
  const [simSpeed, setSimSpeed] = useState(1); // possessions/sec = simSpeed * 1.6
  const [showPauseDrawer, setShowPauseDrawer] = useState(false);
  const [showHeatModal, setShowHeatModal] = useState(false);
  const [showControllerSetup, setShowControllerSetup] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showPhysicsLab, setShowPhysicsLab] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [dismissedVerdictAt, setDismissedVerdictAt] = useState(null);
  const [tutDone, setTutDone] = useState({});
  const [showTutorialPanel, setShowTutorialPanel] = useState(isTutorial);
  const [touchMode, setTouchMode] = useState(() => getTouchControlsMode());
  const [cameraCfg, setCameraCfg] = useState(() => loadCameraConfig());
  const [webglOk, setWebglOk] = useState(() => isWebGLAvailable());
  const [renderMode, setRenderMode] = useState(() => (isWebGLAvailable() ? loadRenderMode() : '2d'));
  const isFreshTipoff = initialMode === 'play' && !isTutorial && session.quarter === 1 && session.homeScore === 0 && session.awayScore === 0 && (session.clock ?? 720) >= 718;
  const [showBroadcastIntro, setShowBroadcastIntro] = useState(isFreshTipoff);
  const [lowerThird, setLowerThird] = useState(null);
  const [, forceTick] = useState(0);

  const canvasRef = useRef(null);
  const canvas3dRef = useRef(null);
  const engineRef = useRef(null);
  const renderer3dRef = useRef(null);
  const lastLowerThirdPbpRef = useRef('');
  const broadcastIntroRef = useRef(isFreshTipoff);

  const dismissBroadcastIntro = () => {
    broadcastIntroRef.current = false;
    setShowBroadcastIntro(false);
    if (engineRef.current && engineRef.current.paused && !showPauseDrawer) {
      engineRef.current.paused = false;
      engineRef.current.emitHUD();
    }
  };

  const updateCameraCfg = (patch) => {
    setCameraCfg(prev => {
      const next = { ...prev, ...patch };
      engineRef.current?.setCameraConfig(next);
      return next;
    });
  };

  const handleToggleRenderMode = (nextMode) => {
    if (nextMode === '3d' && !webglOk) return;
    setRenderMode(nextMode);
    engineRef.current?.setRenderMode(nextMode);
  };

  // Sync audio flag
  useEffect(() => {
    sfx.enabled = soundOn;
  }, [soundOn]);

  // Trigger sleek non-blocking TV lower-third graphic on scoring bursts / 3PT / dunks
  useEffect(() => {
    if (mode !== 'play' || !hud.lastPbp || hud.lastPbp === lastLowerThirdPbpRef.current) return;
    lastLowerThirdPbpRef.current = hud.lastPbp;
    const txt = hud.lastPbp;
    const isHighlight = /\b(3PT|dunk|slam|layup|jumper|floater|fadeaway|AND-1|swish|scores|drills|buries|hits)\b/i.test(txt);
    if (!isHighlight) return;
    // Match player from home or away box score
    const allPlayers = [
      ...(session.homeRoster || []).map(p => ({ p, team: session.homeTeam, side: 'home' })),
      ...(session.awayRoster || []).map(p => ({ p, team: session.awayTeam, side: 'away' })),
    ];
    const match = allPlayers.find(({ p }) => p?.name && txt.includes(p.name));
    if (!match) return;
    const line = session.box?.[match.side]?.[match.p.id];
    if (!line || (line.pts || 0) < 2) return;
    setLowerThird({
      player: match.p,
      team: match.team,
      pts: line.pts || 0,
      reb: line.reb || 0,
      ast: line.ast || 0,
      fgm: line.fgm || 0,
      fga: line.fga || 0,
      isHot: (line.hotStreak || 0) >= 3,
      tag: (line.hotStreak || 0) >= 3 ? 'ON FIRE' : (/\b3PT\b/i.test(txt) ? '3-POINTER' : 'BUCKET'),
    });
    const timer = setTimeout(() => setLowerThird(null), 3400);
    return () => clearTimeout(timer);
  }, [mode, hud.lastPbp, hud.homeScore, hud.awayScore, session]);

  // Mount live 5v5 Canvas + Three.js 3D Arena engine when mode === 'play'
  useEffect(() => {
    if (mode !== 'play' || !canvasRef.current) return;
    session.interactiveChallengeSide = null;
    if (session.done) {
      setHud(h => ({ ...h, ended: true, homeScore: session.homeScore, awayScore: session.awayScore }));
      return;
    }
    const eng = new CourtEngine(canvasRef.current, session, {
      userSide,
      quarterMinutes,
      difficulty,
      onHUD: (next) => {
        setHud(next);
        if (!broadcastIntroRef.current) setShowPauseDrawer(next.paused);
      },
      onGameEnd: () => {
        setHud(h => ({ ...h, ended: true, homeScore: session.homeScore, awayScore: session.awayScore }));
      },
    });

    // Attach true 3D WebGL Renderer underneath transparent 2D HUD overlay canvas
    let r3d = null;
    if (canvas3dRef.current && isWebGLAvailable()) {
      try {
        r3d = new CourtRenderer3D(canvas3dRef.current, session.homeTeam, session.awayTeam);
        renderer3dRef.current = r3d;
        eng.attachRenderer3D(r3d);
        eng.setRenderMode(renderMode);
      } catch (err) {
        console.warn('3D WebGL unavailable, falling back to 2D Classic:', err);
        setWebglOk(false);
        setRenderMode('2d');
        eng.setRenderMode('2d');
      }
    } else {
      eng.setRenderMode('2d');
    }

    if (isTutorial) {
      eng.onTutorialEvent = (evt) => {
        setTutDone(prev => (prev[evt] ? prev : { ...prev, [evt]: true }));
      };
    }
    engineRef.current = eng;
    if (broadcastIntroRef.current) eng.paused = true;
    eng.start();
    return () => {
      eng.destroy();
      engineRef.current = null;
      if (r3d) {
        r3d.dispose();
        renderer3dRef.current = null;
      }
    };
  }, [mode, session, userSide, quarterMinutes, difficulty, isTutorial]);

  // Enable interactive Coach's Challenge prompts while watching Simcast
  useEffect(() => {
    if (mode === 'simcast' && userSide !== 'spectate') {
      session.interactiveChallengeSide = userSide;
    } else {
      session.interactiveChallengeSide = null;
    }
    return () => {
      session.interactiveChallengeSide = null;
    };
  }, [mode, session, userSide]);

  // Auto-dismiss Replay Center verdict banner after 5.5s
  const latestVerdictAt = hud.lastChallengeResult?.at || session.lastChallengeResult?.at || null;
  useEffect(() => {
    if (!latestVerdictAt) return;
    const t = setTimeout(() => setDismissedVerdictAt(latestVerdictAt), 5500);
    return () => clearTimeout(t);
  }, [latestVerdictAt]);

  // Simcast auto-possession loop when mode === 'simcast'
  useEffect(() => {
    if (mode !== 'simcast' || !simRunning || session.done) return;
    const ms = simSpeed === 4 ? 140 : simSpeed === 2 ? 320 : 680;
    const uSide = userSide === 'away' ? 'away' : 'home';
    const timer = setInterval(() => {
      if (session.pendingChallenge) return; // pause automatically until user decides on Coach's Challenge!
      simPossession(session);
      setHud(h => ({
        ...h,
        homeScore: session.homeScore,
        awayScore: session.awayScore,
        quarter: session.quarter,
        clockSec: session.clock,
        possession: session.possession,
        ended: session.done,
        heat: getSessionHeat(session),
        timeoutsLeft: session.timeouts?.[uSide] ?? h.timeoutsLeft,
        challengesLeft: session.challenges?.[uSide]?.left ?? 0,
        pendingChallenge: session.pendingChallenge?.play || null,
        lastChallengeResult: session.lastChallengeResult || null,
        lastPbp: session.pbp[0]?.text || '',
      }));
      forceTick(n => n + 1);
      if (session.done) setSimRunning(false);
    }, ms);
    return () => clearInterval(timer);
  }, [mode, simRunning, simSpeed, session, userSide]);

  const handleResolveChallenge = (accept) => {
    const uSide = userSide === 'away' ? 'away' : 'home';
    if (engineRef.current?.pendingChallenge) {
      engineRef.current.resolveLiveChallenge(accept);
      forceTick(n => n + 1);
      return;
    }
    if (session.pendingChallenge) {
      resolvePendingSimChallenge(session, accept);
      setHud(h => ({
        ...h,
        homeScore: session.homeScore,
        awayScore: session.awayScore,
        quarter: session.quarter,
        clockSec: session.clock,
        possession: session.possession,
        heat: getSessionHeat(session),
        timeoutsLeft: session.timeouts?.[uSide] ?? h.timeoutsLeft,
        challengesLeft: session.challenges?.[uSide]?.left ?? 0,
        pendingChallenge: null,
        lastChallengeResult: session.lastChallengeResult || null,
        lastPbp: session.pbp[0]?.text || '',
      }));
      forceTick(n => n + 1);
    }
  };

  const handleSimRest = () => {
    if (engineRef.current) {
      if (engineRef.current.pendingChallenge) engineRef.current.resolveLiveChallenge(false);
      engineRef.current.destroy();
      engineRef.current = null;
    }
    simToEnd(session);
    setSimRunning(false);
    setShowPauseDrawer(false);
    setHud(h => ({
      ...h,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      quarter: session.quarter,
      clockSec: 0,
      heat: getSessionHeat(session),
      pendingChallenge: null,
      ended: true,
    }));
    forceTick(n => n + 1);
  };

  const handleSimQuarter = () => {
    simQuarter(session);
    const uSide = userSide === 'away' ? 'away' : 'home';
    setHud(h => ({
      ...h,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      quarter: session.quarter,
      clockSec: session.clock,
      heat: getSessionHeat(session),
      timeoutsLeft: session.timeouts?.[uSide] ?? h.timeoutsLeft,
      challengesLeft: session.challenges?.[uSide]?.left ?? 0,
      pendingChallenge: null,
      ended: session.done,
      lastPbp: session.pbp[0]?.text || '',
    }));
    forceTick(n => n + 1);
  };

  const getDisplayClock = (normClock) => {
    const qSec = (quarterMinutes || 12) * 60;
    const c = (typeof normClock === 'number' && !Number.isNaN(normClock)) ? normClock : 720;
    return Math.max(0, Math.round((Math.min(720, Math.max(0, c)) / 720) * qSec));
  };

  const handleEnterSimcast = () => {
    if (engineRef.current && !session.done) {
      session.clock = Math.max(0, Math.min(720, (engineRef.current.liveQuarterClock / Math.max(1, engineRef.current.quarterSec)) * 720));
      session.shotClock = Math.max(1, Math.min(24, Math.round(engineRef.current.shotClock || 24)));
    }
    setShowPauseDrawer(false);
    setHud(h => ({
      ...h,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      quarter: session.quarter,
      clockSec: getDisplayClock(session.clock),
      possession: session.possession,
      heat: getSessionHeat(session),
    }));
    setMode('simcast');
    setSimRunning(true);
  };

  const handleJumpIn = () => {
    if (session.pendingChallenge) resolvePendingSimChallenge(session, false);
    setSimRunning(false);
    setHud(h => ({
      ...h,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      quarter: session.quarter,
      clockSec: getDisplayClock(session.clock),
      shotClock: (typeof session.shotClock === 'number' && session.shotClock >= 1 && session.shotClock <= 24) ? Math.round(session.shotClock) : h.shotClock,
      possession: session.possession,
      heat: getSessionHeat(session),
      paused: false,
    }));
    setMode('play');
  };

  const handleSub = (side, outId, inId) => {
    const arr = session.onCourt[side];
    const idx = arr.indexOf(outId);
    if (idx >= 0) {
      arr[idx] = inId;
      adjustHeatForSub(session, side, outId, inId);
      if (engineRef.current) engineRef.current.syncLineups();
      setHud(h => ({ ...h, heat: getSessionHeat(session) }));
      forceTick(n => n + 1);
    }
  };

  const handleChangeStance = (stanceId) => {
    const side = activeUserSide === 'away' ? 'away' : 'home';
    if (engineRef.current) engineRef.current.setStance(stanceId, side);
    else setSessionStance(session, side, stanceId);
    setHud(h => ({ ...h, stance: stanceId, heat: getSessionHeat(session) }));
    forceTick(n => n + 1);
  };

  const handleCallTimeout = () => {
    const side = activeUserSide === 'away' ? 'away' : 'home';
    const ok = engineRef.current ? engineRef.current.callTimeout(side) : callSessionTimeout(session, side);
    if (ok) {
      setHud(h => ({ ...h, heat: getSessionHeat(session), timeoutsLeft: session.timeouts?.[side] ?? 0 }));
      forceTick(n => n + 1);
    }
  };

  const handleSwitchControlSide = (nextSide) => {
    setActiveUserSide(nextSide);
    if (engineRef.current) {
      engineRef.current.setUserSide(nextSide);
    }
    setHud(h => ({ ...h, userSide: nextSide, watchSpeed: nextSide === 'spectate' ? (h.watchSpeed || 1.0) : 1.0 }));
  };

  const handleChangeDefenseScheme = (schemeId) => {
    const side = activeUserSide === 'away' ? 'away' : 'home';
    engineRef.current?.setDefenseScheme(schemeId, side);
    setHud(h => ({
      ...h,
      homeDefense: side === 'home' ? schemeId : h.homeDefense,
      awayDefense: side === 'away' ? schemeId : h.awayDefense,
    }));
  };

  const handleSetWatchSpeed = (sp) => {
    engineRef.current?.setWatchSpeed(sp);
    setHud(h => ({ ...h, watchSpeed: sp }));
  };

  const cycleCameraAngle = () => {
    const idx = CAMERA_ANGLES.findIndex(c => c.id === cameraCfg.angle);
    const next = CAMERA_ANGLES[(idx + 1) % CAMERA_ANGLES.length];
    updateCameraCfg({ angle: next.id });
  };

  const home = session.homeTeam;
  const away = session.awayTeam;
  const mvp = session.mvpId ? session.pMap[session.mvpId] : null;
  const mvpLine = session.mvpId ? (session.box.home[session.mvpId] || session.box.away[session.mvpId]) : null;
  const mySide = activeUserSide === 'spectate' ? 'home' : activeUserSide;
  const myRoster = mySide === 'home' ? session.homeRoster : session.awayRoster;
  const myOnIds = new Set(session.onCourt[mySide]);
  const qLabel = hud.quarter > 4 ? `OT${hud.quarter - 4}` : `Q${hud.quarter}`;
  const liveHeat = getSessionHeat(session);
  const myStance = session.stances?.[mySide] || 'normal';
  const myDefenseScheme = mySide === 'away' ? (hud.awayDefense || 'man_to_man') : (hud.homeDefense || 'man_to_man');
  const myTimeouts = session.timeouts?.[mySide] ?? 7;
  const myChallenges = session.challenges?.[mySide] || { left: 0, used: 0, won: 0 };
  const activeChallenge = !hud.ended ? (hud.pendingChallenge || session.pendingChallenge?.play || null) : null;
  const activeReaction = (!hud.ended && mode === 'play' && !hud.paused && !showBroadcastIntro && !activeChallenge && activeUserSide !== 'spectate')
    ? (hud.reactionPrompt || null)
    : null;
  const latestVerdict = hud.lastChallengeResult || session.lastChallengeResult || null;
  const activeVerdict = !hud.ended && !activeChallenge && latestVerdict && latestVerdict.at !== dismissedVerdictAt ? latestVerdict : null;
  const isLiveCourt = mode === 'play' && !hud.ended;

  const handleResolveReaction = (choice) => {
    engineRef.current?.resolveReaction(choice);
  };

  useEffect(() => {
    if (!activeReaction) return;
    const onKey = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === '1') { e.preventDefault(); engineRef.current?.resolveReaction('work_ref'); }
      else if (e.key === '2') { e.preventDefault(); engineRef.current?.resolveReaction('jaw'); }
      else if (e.key === '3') { e.preventDefault(); engineRef.current?.resolveReaction('walk_away'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeReaction?.id]);

  // Immediately unlock portrait/landscape rotation, scrolling, and pinch-to-zoom
  // the moment live 5v5 court play transitions to Simcast or ends on the Postgame Box Score!
  useEffect(() => {
    onLiveCourtChange?.(isLiveCourt);
    return () => onLiveCourtChange?.(false);
  }, [isLiveCourt, onLiveCourtChange]);

  useEffect(() => {
    if (hud.ended) {
      setShowPauseDrawer(false);
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
    }
  }, [hud.ended]);
  const offTeamAbbr = hud.possession === 'home' ? home.abbr : away.abbr;
  const defTeamAbbr = hud.possession === 'home' ? away.abbr : home.abbr;
  const defSchemeShort = DEFENSIVE_SCHEMES[hud.defScheme]?.short || 'MAN';
  const awayFouls = hud.awayFouls ?? session.teamFouls?.away ?? 0;
  const homeFouls = hud.homeFouls ?? session.teamFouls?.home ?? 0;

  // Live-game layered back navigation:
  // 1) Close open popups first (Coach's Challenge, Controller Setup; ConfirmDialog/Heat/Controls register themselves at 430-500)
  // 2) If Pause Menu is open, Back closes it & resumes play
  // 3) During active live game / simcast, Back opens the Pause Menu instead of quitting
  // 4) On Postgame Recap, Back saves & returns cleanly
  useBackHandler(Boolean(activeChallenge), () => { handleResolveChallenge(false); return true; }, 440);
  useBackHandler(showBroadcastIntro, () => { dismissBroadcastIntro(); return true; }, 435);
  useBackHandler(showControllerSetup, () => { setShowControllerSetup(false); return true; }, 430);
  useBackHandler(showPauseDrawer && !hud.ended, () => {
    if (mode === 'play' && engineRef.current) engineRef.current.togglePause();
    else setShowPauseDrawer(false);
    return true;
  }, 350);
  useBackHandler(!hud.ended && !showPauseDrawer, () => {
    if (mode === 'play' && engineRef.current) {
      engineRef.current.togglePause();
    } else {
      setSimRunning(false);
      setShowPauseDrawer(true);
    }
    return true;
  }, 300);
  useBackHandler(hud.ended, () => {
    if (!session.done) finalizeSession(session);
    onFinish(session);
    return true;
  }, 300);

  const requestExitGame = () => {
    if (hud.ended) {
      onExitWithoutSave();
    } else {
      setConfirmAction({
        title: 'Exit Game Without Saving?',
        message: 'Are you sure you want to leave this game? Current game progress will not be saved.',
        confirmLabel: 'Yes, Exit Game',
        danger: true,
        onConfirm: () => { setConfirmAction(null); onExitWithoutSave(); },
      });
    }
  };

  const requestSimRest = () => {
    setConfirmAction({
      title: 'Sim Rest of Game?',
      message: 'Are you sure you want to simulate the rest of this game to the final buzzer?',
      confirmLabel: 'Yes, Sim Rest of Game',
      danger: true,
      onConfirm: () => { setConfirmAction(null); handleSimRest(); },
    });
  };

  return (
    <div className={`live-game-root ${isLiveCourt ? 'live-play-mode' : ''}`}>
      {/* Classic Top Bar ONLY for Simcast / Postgame Recap — Live 5v5 Court uses the full-bleed floating TV Broadcast Scorebug! */}
      {!isLiveCourt && (
        <div className="scoreboard-bar">
          <div className="score-bug-team">
            <button className="btn btn-sm btn-ghost" onClick={requestExitGame} title="Back to Front Office">
              <ArrowLeft size={13} />
            </button>
            <TeamSwatch team={away} size="sm" />
            <div className="score-team-name" title={`${away.city} ${away.name}`}>
              {away.abbr}
              {hud.possession === 'away' && !hud.ended && <span style={{ color: 'var(--accent-gold)', marginLeft: 4, fontSize: 10 }}>●</span>}
            </div>
            <div className="score-num" style={{ color: hud.awayScore > hud.homeScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
              {hud.awayScore}
            </div>
          </div>

          <div className="clock-box">
            <span className="tag tag-gold" style={{ padding: '0 4px', fontSize: 9.5, lineHeight: '15px' }}>{hud.ended ? 'FINAL' : qLabel}</span>
            <span className="font-mono" style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1 }}>{hud.ended ? '0:00' : fmtClock(hud.clockSec)}</span>
            <HeatMeterButton heat={liveHeat} compact labelPrefix="H" onClick={() => setShowHeatModal(true)} />
          </div>

          <div className="score-bug-team right">
            <div className="score-num" style={{ color: hud.homeScore > hud.awayScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
              {hud.homeScore}
            </div>
            <div className="score-team-name" title={`${home.city} ${home.name}`}>
              {hud.possession === 'home' && !hud.ended && <span style={{ color: 'var(--accent-gold)', marginRight: 4, fontSize: 10 }}>●</span>}
              {home.abbr}
            </div>
            <TeamSwatch team={home} size="sm" />
            <div className="row" style={{ gap: 2, marginLeft: 2, flexWrap: 'nowrap' }}>
              <button className="btn btn-sm btn-ghost" onClick={onToggleSound} title="Toggle Sound">
                {soundOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
              </button>
              {!hud.ended && (
                <button className="btn btn-sm" title="Sim Rest of Game" onClick={requestSimRest}>
                  <FastForward size={11} /> Sim
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mode 1: Full-Bleed Real-Time 5v5 Canvas + Redesigned TV Broadcast Overlay */}
      {isLiveCourt && (
        <>
          <div className="court-stage" style={{ position: 'relative' }}>
            <canvas
              ref={canvas3dRef}
              className="court-canvas"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                display: renderMode === '3d' && webglOk ? 'block' : 'none',
                pointerEvents: 'none',
                zIndex: 1,
              }}
            />
            <canvas
              ref={canvasRef}
              width={1128}
              height={600}
              className="court-canvas"
              style={{
                position: 'relative',
                zIndex: 2,
                background: 'transparent',
              }}
            />

            {/* REDESIGNED FLOATING TV BROADCAST SCOREBUG + LIVE TACTICAL RIBBON */}
            <div className="broadcast-hud-top">
              {/* Top-Left Minimal Utility Pill */}
              <div className="broadcast-corner-group">
                <button type="button" className="broadcast-icon-btn" onClick={requestExitGame} title="Exit Game">
                  <ArrowLeft size={13} />
                </button>
                {activeUserSide === 'spectate' && (
                  <span
                    className="broadcast-icon-btn"
                    style={{ borderColor: 'rgba(229,163,67,0.7)', color: '#fbbf24', cursor: 'default' }}
                  >
                    <Eye size={12} /> CPU vs CPU
                  </span>
                )}
              </div>

              {/* Top-Center Floating Broadcast Scorebug */}
              <div className="broadcast-scorebug-wrap">
                <div className="broadcast-scorebug">
                  {/* Away Team */}
                  <div className="broadcast-team-cell">
                    <div className="broadcast-team-stripe" style={{ background: away.primary }} />
                    <div className="broadcast-team-meta">
                      <div className="broadcast-team-abbr">
                        {away.abbr}
                        {hud.possession === 'away' && <span style={{ color: '#fbbf24', fontSize: 9 }}>●</span>}
                      </div>
                      <div className="broadcast-foul-pips" title={`Team Fouls: ${awayFouls}${awayFouls >= 5 ? ' (BONUS)' : ''}`}>
                        {[1, 2, 3, 4, 5].map(n => (
                          <span key={n} className={`broadcast-foul-pip ${awayFouls >= n ? (awayFouls >= 5 ? 'bonus' : 'on') : ''}`} />
                        ))}
                      </div>
                    </div>
                    <div className="broadcast-score-val" style={{ color: hud.awayScore > hud.homeScore ? '#fbbf24' : '#ffffff' }}>
                      {hud.awayScore}
                    </div>
                  </div>

                  {/* Center Game Clock + Shot Clock + Heat */}
                  <div className="broadcast-clock-cell">
                    <div className="broadcast-clock-row">
                      <span className="broadcast-qtr">{qLabel}</span>
                      <span className="broadcast-time">{fmtClock(hud.clockSec)}</span>
                      <span className={`broadcast-shotclock ${hud.shotClock <= 5 ? 'urgent' : ''}`}>
                        :{String(hud.shotClock).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="row" style={{ gap: 5, alignItems: 'center' }}>
                      <HeatMeterButton
                        heat={liveHeat}
                        compact
                        labelPrefix="H"
                        onClick={() => {
                          if (engineRef.current && !hud.paused && !hud.ended) engineRef.current.togglePause();
                          setShowHeatModal(true);
                        }}
                      />
                      {activeUserSide !== 'spectate' && (
                        <span
                          style={{ fontSize: 9.5, fontWeight: 800, color: myChallenges.left > 0 ? '#fbbf24' : '#64748b', display: 'inline-flex', alignItems: 'center', gap: 2 }}
                          title={`Challenges: ${myChallenges.left} · Timeouts: ${myTimeouts}`}
                        >
                          <Flag size={9} /> {myChallenges.left}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Home Team */}
                  <div className="broadcast-team-cell">
                    <div className="broadcast-score-val" style={{ color: hud.homeScore > hud.awayScore ? '#fbbf24' : '#ffffff' }}>
                      {hud.homeScore}
                    </div>
                    <div className="broadcast-team-meta" style={{ alignItems: 'flex-end' }}>
                      <div className="broadcast-team-abbr">
                        {hud.possession === 'home' && <span style={{ color: '#fbbf24', fontSize: 9 }}>●</span>}
                        {home.abbr}
                      </div>
                      <div className="broadcast-foul-pips" title={`Team Fouls: ${homeFouls}${homeFouls >= 5 ? ' (BONUS)' : ''}`}>
                        {[1, 2, 3, 4, 5].map(n => (
                          <span key={n} className={`broadcast-foul-pip ${homeFouls >= n ? (homeFouls >= 5 ? 'bonus' : 'on') : ''}`} />
                        ))}
                      </div>
                    </div>
                    <div className="broadcast-team-stripe" style={{ background: home.primary }} />
                  </div>
                </div>

                {/* Live Tactical Chess-Match / Run Ticker Ribbon */}
                <div className="broadcast-tactics-ribbon">
                  {hud.tacticalTicker ? (
                    <span style={{ color: hud.tacticalTicker.color || '#fbbf24' }}>{hud.tacticalTicker.text}</span>
                  ) : (
                    <>
                      <span>
                        <strong style={{ color: '#fbbf24' }}>{offTeamAbbr}</strong>{' '}
                        {hud.possessionPhase === 'transition' ? 'FAST BREAK' : (hud.offPlay || hud.activePlay)}
                      </span>
                      <span style={{ opacity: 0.35 }}>|</span>
                      <span>
                        <strong style={{ color: '#60a5fa' }}>{defTeamAbbr}</strong> {defSchemeShort}
                      </span>
                      {hud.activeRun && (
                        <>
                          <span style={{ opacity: 0.35 }}>|</span>
                          <span style={{ color: '#f97316' }}>
                            {hud.activeRun.side === 'home' ? home.abbr : away.abbr} {hud.activeRun.pts}-0 RUN
                          </span>
                        </>
                      )}
                      {liveHeat >= 40 && (
                        <>
                          <span style={{ opacity: 0.35 }}>|</span>
                          <span
                            className="heat-tier-pill"
                            style={{
                              background: liveHeat >= 80 ? 'rgba(239,68,68,0.28)' : liveHeat >= 60 ? 'rgba(249,115,22,0.26)' : 'rgba(251,191,36,0.22)',
                              color: liveHeat >= 80 ? '#fca5a5' : liveHeat >= 60 ? '#fdba74' : '#fde68a',
                              border: `1px solid ${liveHeat >= 80 ? 'rgba(239,68,68,0.55)' : liveHeat >= 60 ? 'rgba(249,115,22,0.5)' : 'rgba(251,191,36,0.45)'}`,
                            }}
                          >
                            {liveHeat >= 80 ? 'BOILING OVER' : liveHeat >= 60 ? 'HEATED' : 'CHIPPY'}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Top-Right Minimal Utility Cluster */}
              <div className="broadcast-corner-group">
                <button type="button" className="broadcast-icon-btn" onClick={onToggleSound} title="Toggle Sound">
                  {soundOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </button>
                <button type="button" className="broadcast-icon-btn" onClick={() => engineRef.current?.togglePause()} title="Pause & Tactics">
                  {hud.paused ? <Play size={12} /> : <Pause size={12} />}
                </button>
                <button type="button" className="broadcast-icon-btn" onClick={requestSimRest} title="Sim Rest of Game">
                  <FastForward size={12} /> SIM
                </button>
              </div>
            </div>

            {/* Non-blocking Dead-Ball Reaction Bar: Argue / Jaw / Walk Away (UNCAPPED) */}
            {activeReaction && (
              <div className="reaction-bar-wrap" data-testid="reaction-bar">
                <div className="reaction-bar-head">
                  <div className="reaction-bar-title">
                    <span style={{ color: '#fbbf24' }}>{activeReaction.playerLastName}</span>
                    <span style={{ opacity: 0.55 }}> · </span>
                    <span>{activeReaction.callLabel}</span>
                  </div>
                  <div className="reaction-bar-tags">
                    <span className={`reaction-chip ${activeReaction.refRiskLabel === 'Quick Techs' ? 'danger' : activeReaction.refRiskLabel === 'Tight Leash' ? 'warn' : ''}`}>
                      {activeReaction.officialName}: {activeReaction.refRiskLabel}
                    </span>
                    {activeReaction.warnBadge && (
                      <span className={`reaction-chip ${activeReaction.playerTechs >= 1 ? 'danger' : 'warn'}`}>
                        ⚠ {activeReaction.warnBadge}
                      </span>
                    )}
                  </div>
                </div>
                <div className="reaction-timer-track">
                  <div
                    className="reaction-timer-fill"
                    style={{ width: `${Math.max(0, Math.min(100, (activeReaction.timer / Math.max(0.1, activeReaction.duration)) * 100))}%` }}
                  />
                </div>
                <div className="reaction-btn-row">
                  <button
                    type="button"
                    className="reaction-btn work"
                    data-testid="react-work-ref"
                    onClick={() => handleResolveReaction('work_ref')}
                  >
                    <span>Work Ref [1]</span>
                    <small>Lobby · Tech / Backfire risk</small>
                  </button>
                  <button
                    type="button"
                    className="reaction-btn jaw"
                    data-testid="react-jaw"
                    onClick={() => handleResolveReaction('jaw')}
                  >
                    <span>{activeReaction.heat >= 60 ? 'Shove / Jaw [2]' : 'Stare / Jaw [2]'}</span>
                    <small>{activeReaction.heat >= 60 ? '+Heat · Scuffle risk' : '+Heat · Rattle opp'}</small>
                  </button>
                  <button
                    type="button"
                    className="reaction-btn calm"
                    data-testid="react-walk-away"
                    onClick={() => handleResolveReaction('walk_away')}
                  >
                    <span>Walk Away [3]</span>
                    <small>Cool Heat · Keep composure</small>
                  </button>
                </div>
              </div>
            )}

            {/* Option 3: Sleek Non-Blocking Live Broadcast Lower-Third Scorer Graphic */}
            {lowerThird && !activeReaction && !hud.paused && !showBroadcastIntro && (
              <div
                style={{
                  position: 'absolute',
                  bottom: activeUserSide === 'spectate' ? 60 : 14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 16,
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  background: 'rgba(10, 14, 24, 0.90)',
                  backdropFilter: 'blur(8px)',
                  border: `1.5px solid ${lowerThird.team?.secondary || '#e5a343'}`,
                  borderLeft: `5px solid ${lowerThird.team?.primary || '#1e4e8c'}`,
                  borderRadius: 10,
                  padding: '6px 12px 6px 8px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                  maxWidth: '90%',
                }}
              >
                <PlayerPortrait player={lowerThird.player} team={lowerThird.team} size={42} showNumber={false} rounded={8} />
                <div>
                  <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 13.5, color: '#fff', letterSpacing: 0.2 }}>
                      {lowerThird.player.name}
                    </span>
                    <span className="font-mono" style={{ fontSize: 11, color: lowerThird.team?.secondary || '#fbbf24', fontWeight: 700 }}>
                      #{lowerThird.player.jersey ?? 0} {lowerThird.team?.abbr}
                    </span>
                    <span
                      className={`tag ${lowerThird.isHot ? 'tag-loss' : 'tag-gold'}`}
                      style={{ fontSize: 9.5, padding: '1px 5px', fontWeight: 800 }}
                    >
                      {lowerThird.tag}
                    </span>
                  </div>
                  <div className="font-mono" style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
                    <strong style={{ color: '#fbbf24' }}>{lowerThird.pts} PTS</strong> · {lowerThird.reb} REB · {lowerThird.ast} AST · {lowerThird.fgm}-{lowerThird.fga} FG
                  </div>
                </div>
              </div>
            )}

            {/* Option 3: Pre-Game TV Broadcast Starting 5 Matchup Intro Card */}
            {showBroadcastIntro && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 24,
                  background: 'radial-gradient(circle at 50% 35%, rgba(12,18,32,0.72), rgba(7,10,18,0.88))',
                  backdropFilter: 'blur(4px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 12,
                }}
              >
                <div
                  style={{
                    width: 'min(760px, 96%)',
                    maxHeight: '94%',
                    overflowY: 'auto',
                    background: 'rgba(13, 18, 30, 0.94)',
                    border: `1.5px solid ${home.secondary || '#e5a343'}88`,
                    borderRadius: 14,
                    padding: '12px 14px',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.75)',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.4, color: 'var(--accent-gold)', textTransform: 'uppercase' }}>
                        LIVE BROADCAST · {getTeamCourtTheme(home).arenaTag}
                      </div>
                      <div className="font-display" style={{ fontSize: 20, fontWeight: 800, letterSpacing: 0.5 }}>
                        {away.city} {away.name} <span className="text-muted">@</span> {home.city} {home.name}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {session.crew?.chief && (
                        <span className="tag tag-muted" style={{ fontSize: 10.5 }}>
                          Crew Chief: {session.crew.chief.name}
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '7px 14px', fontSize: 13, fontWeight: 800 }}
                        onClick={dismissBroadcastIntro}
                      >
                        <Play size={13} /> TIP OFF
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                    {[
                      { label: 'AWAY STARTING 5', team: away, roster: session.awayRoster || [], ids: session.onCourt.away },
                      { label: 'HOME STARTING 5', team: home, roster: session.homeRoster || [], ids: session.onCourt.home },
                    ].map(({ label, team, roster, ids }) => {
                      const starters = (ids || []).map(id => roster.find(p => p.id === id)).filter(Boolean);
                      return (
                        <div
                          key={label}
                          style={{
                            background: 'rgba(20, 27, 42, 0.78)',
                            borderRadius: 10,
                            padding: '8px 10px',
                            borderTop: `3px solid ${team.primary}`,
                          }}
                        >
                          <div className="row-between" style={{ marginBottom: 6 }}>
                            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.8, color: 'var(--text-secondary)' }}>
                              {label}
                            </span>
                            <span className="font-mono" style={{ fontSize: 11, fontWeight: 700, color: team.secondary || '#fbbf24' }}>
                              {team.abbr}
                            </span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                            {starters.map(p => (
                              <div key={p.id} style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', justifyContent: 'center' }}>
                                  <PlayerPortrait player={p} team={team} size={46} showOvr rounded={8} />
                                </div>
                                <div style={{ fontSize: 10, fontWeight: 700, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {p.name.split(' ').slice(-1)[0]}
                                </div>
                                <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{p.pos}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            {isTutorial && showTutorialPanel && (
              <div
                style={{
                  position: 'absolute',
                  top: 10,
                  left: 10,
                  width: 245,
                  background: 'rgba(13,16,22,0.88)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(229,163,67,0.45)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  zIndex: 14,
                  fontSize: 11.5,
                }}
              >
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <div className="row" style={{ gap: 6, fontWeight: 700, color: 'var(--accent-gold)' }}>
                    <GraduationCap size={14} /> Practice Drills ({Object.keys(tutDone).length}/{TUTORIAL_DRILLS.length})
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ padding: '2px 6px', fontSize: 10 }} onClick={() => setShowTutorialPanel(false)}>Hide</button>
                </div>
                <div className="stack-sm" style={{ gap: 4, maxHeight: 230, overflowY: 'auto' }}>
                  {TUTORIAL_DRILLS.map(dr => {
                    const done = !!tutDone[dr.id];
                    return (
                      <div key={dr.id} className="row-between" style={{ opacity: done ? 0.55 : 1 }}>
                        <div className="row" style={{ gap: 5 }}>
                          {done ? <CheckCircle2 size={12} className="text-win" /> : <Circle size={12} className="text-muted" />}
                          <span style={{ textDecoration: done ? 'line-through' : 'none', fontWeight: done ? 400 : 600 }}>{dr.label}</span>
                        </div>
                        <span className="font-mono text-muted" style={{ fontSize: 10 }}>{dr.hint}</span>
                      </div>
                    );
                  })}
                </div>
                <button className="btn btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={() => setShowControlsGuide(true)}>
                  <BookOpen size={12} /> Full Combos &amp; Codes
                </button>
              </div>
            )}
            {hud.freeThrow?.active && !hud.paused && (
              <div
                style={{
                  position: 'absolute',
                  top: 10,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 15,
                  pointerEvents: 'none',
                  background: 'rgba(11, 15, 22, 0.90)',
                  backdropFilter: 'blur(8px)',
                  border: `1.5px solid ${hud.freeThrow.intensity >= 70 ? 'rgba(249,115,22,0.82)' : 'rgba(229,163,67,0.72)'}`,
                  borderRadius: 10,
                  padding: '7px 14px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
                  textAlign: 'center',
                  minWidth: 245,
                }}
              >
                <div className="row" style={{ gap: 8, justifyContent: 'center', marginBottom: 3 }}>
                  <span className="font-display text-gold" style={{ fontSize: 15, fontWeight: 800, letterSpacing: 0.6 }}>
                    FREE THROW {hud.freeThrow.current} OF {hud.freeThrow.total}
                  </span>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f3f1ed' }}>
                    {hud.freeThrow.shooterName}
                  </span>
                </div>
                <div className="row" style={{ gap: 7, justifyContent: 'center', fontSize: 10.5, marginBottom: 3 }}>
                  <span className="tag tag-gold" style={{ fontSize: 10, padding: '1px 6px' }}>FT {hud.freeThrow.shooterFt}</span>
                  <span className={`tag ${hud.freeThrow.intensity >= 70 ? 'tag-loss' : 'tag-info'}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                    Intensity {hud.freeThrow.intensity}
                  </span>
                  <span className={`tag ${hud.freeThrow.composure >= 75 ? 'tag-win' : ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                    Composure {hud.freeThrow.composure}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: hud.freeThrow.isUserShooter ? '#9effc8' : 'var(--text-secondary)', fontWeight: 600 }}>
                  {hud.freeThrow.isUserShooter
                    ? (hud.freeThrow.stage === 'aiming' ? 'Release inside the GREEN zone!' : 'Hold SPACE / FT SHOT button to shoot')
                    : 'Opponent at the charity stripe...'}
                </div>
              </div>
            )}
            {shouldShowTouchControls(touchMode) && !hud.paused && activeUserSide !== 'spectate' && (
              <TouchControlsOverlay engineRef={engineRef} hud={hud} userSide={activeUserSide} />
            )}
            {activeUserSide === 'spectate' && !hud.paused && !showBroadcastIntro && (
              <div className="broadcast-watch-bar">
                {[1, 1.5, 2].map(sp => (
                  <button
                    key={sp}
                    type="button"
                    className={`broadcast-watch-pill ${(hud.watchSpeed || 1) === sp ? 'active' : ''}`}
                    onClick={() => handleSetWatchSpeed(sp)}
                  >
                    {sp}x
                  </button>
                ))}
                <button type="button" className="broadcast-watch-pill" onClick={cycleCameraAngle} title="Switch Camera Angle">
                  CAM: {CAMERA_ANGLES.find(c => c.id === cameraCfg.angle)?.label || 'Broadcast'}
                </button>
                <button
                  type="button"
                  className="broadcast-watch-pill takeover"
                  onClick={() => handleSwitchControlSide('away')}
                  title={`Take control of ${away.city} ${away.name}`}
                >
                  PLAY {away.abbr}
                </button>
                <button
                  type="button"
                  className="broadcast-watch-pill takeover"
                  onClick={() => handleSwitchControlSide('home')}
                  title={`Take control of ${home.city} ${home.name}`}
                >
                  PLAY {home.abbr}
                </button>
                <button
                  type="button"
                  className="broadcast-watch-pill"
                  onClick={() => engineRef.current?.togglePause()}
                  style={{ borderColor: 'rgba(229,163,67,0.6)', color: '#fbbf24' }}
                >
                  ▶ START
                </button>
              </div>
            )}
            {!shouldShowTouchControls(touchMode) && activeUserSide !== 'spectate' && !hud.paused && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                title="Open In-Game Settings & Camera (Esc / P / Enter)"
                style={{
                  position: 'absolute',
                  bottom: 14,
                  right: 14,
                  zIndex: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: 'rgba(12, 16, 22, 0.78)',
                  border: '1.5px solid rgba(229, 163, 67, 0.65)',
                  color: '#f3f1ed',
                  fontFamily: '"Barlow Condensed", sans-serif',
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: 1.0,
                  backdropFilter: 'blur(6px)',
                  cursor: 'pointer',
                  boxShadow: '0 3px 12px rgba(0,0,0,0.45)',
                }}
              >
                <span style={{ color: '#e5a343' }}>▶</span>
                <span>START</span>
              </button>
            )}
          </div>

          {/* Bottom control legend auto-hides while ball is in play for maximum court screen space */}
          {hud.paused && (
            <div style={{ background: '#0f1217', borderTop: '1px solid var(--border-subtle)', padding: '8px 18px' }} className="row-between row-wrap">
              <div className="row-wrap" style={{ gap: 12, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                <span><span className="keycap">WASD</span> Move</span>
                <span><span className="keycap">Shift</span> Sprint</span>
                <span><span className="keycap">Space</span> {hud.hasBall ? 'Hold & Release Shot' : 'Block / Rebound'}</span>
                <span><span className="keycap">E</span> Pass</span>
                <span><span className="keycap">Q</span> Screen</span>
                <span><span className="keycap">F</span> {hud.possession === mySide ? 'Crossover' : 'Steal'}</span>
                {hud.possession === mySide && <span><span className="keycap">B</span> Lower Shoulder</span>}
                <span><span className="keycap">Tab</span> {hud.possession === mySide ? 'Play' : 'Switch'}</span>
              </div>

              <div className="row-wrap" style={{ gap: 8 }}>
                <div className="seg-tabs">
                  {PLAY_NAMES.map(pn => (
                    <button
                      key={pn}
                      className={`seg-tab ${hud.activePlay === pn ? 'active' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() => engineRef.current?.setPlay(pn)}
                    >
                      {pn}
                    </button>
                  ))}
                </div>
                <button className="btn btn-sm" onClick={() => { setMode('simcast'); setSimRunning(true); }}>
                  Simcast
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mode 2: Live Simcast / Watch + Shot Chart + Jump-In */}
      {mode === 'simcast' && !hud.ended && (
        <div className="page-body stack-md" style={{ maxWidth: 1360 }}>
          {session.crew && <PregameRefScoutingCard crew={session.crew} compact />}
          <div className="panel panel-pad stack-sm" style={{ gap: 10 }}>
            <div className="row-between row-wrap" style={{ gap: 8 }}>
              <div className="row-wrap" style={{ gap: 8 }}>
                <button className="btn btn-sm btn-primary" onClick={() => setSimRunning(r => !r)}>
                  {simRunning ? <Pause size={13} /> : <Play size={13} />} {simRunning ? 'Pause' : 'Resume'}
                </button>
                <div className="seg-tabs">
                  {[1, 2, 4].map(sp => (
                    <button key={sp} className={`seg-tab ${simSpeed === sp ? 'active' : ''}`} onClick={() => setSimSpeed(sp)}>{sp}x</button>
                  ))}
                </div>
                <button className="btn btn-sm" onClick={handleSimQuarter}>Sim Quarter</button>
                <button className="btn btn-sm" onClick={handleSimRest}>Sim to Final</button>
                <button className="btn btn-sm" disabled={myTimeouts <= 0} onClick={handleCallTimeout} title="Call Timeout to cool Heat & halt opponent run">
                  <Timer size={12} /> Timeout ({myTimeouts})
                </button>
              </div>
              <button className="btn btn-win" onClick={handleJumpIn}>
                <Gamepad2 size={15} /> Jump In &amp; Play 5v5
              </button>
            </div>
            {/* In-Game Coaching Tone / Stances */}
            <div className="row-between row-wrap" style={{ gap: 8, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="row" style={{ gap: 6, fontSize: 11.5 }}>
                <Flame size={13} className="text-gold" />
                <span className="eyebrow">Game Tone:</span>
              </div>
              <div className="seg-tabs" style={{ flexWrap: 'wrap' }}>
                {HEAT_STANCES.map(st => (
                  <button
                    key={st.id}
                    type="button"
                    className={`seg-tab ${myStance === st.id ? 'active' : ''}`}
                    style={{ fontSize: 11, padding: '4px 9px' }}
                    title={st.desc}
                    onClick={() => handleChangeStance(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid-asymmetric">
            <div className="stack-md">
              <div className="grid-2">
                <ShotChart shots={session.shots.filter(s => s.side === 'away')} title={`${away.name} Live Shots`} compact />
                <ShotChart shots={session.shots.filter(s => s.side === 'home')} title={`${home.name} Live Shots`} compact />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div className="panel-title">Live Box Score</div>
                </div>
                <div className="grid-2" style={{ gap: 0 }}>
                  {['away', 'home'].map(sk => {
                    const tm = sk === 'home' ? home : away;
                    const rows = session.onCourt[sk].map(id => session.box[sk][id]).filter(Boolean);
                    return (
                      <div key={sk} className="table-wrap" style={{ borderRight: sk === 'away' ? '1px solid var(--border-subtle)' : 'none' }}>
                        <table className="data-table">
                          <thead><tr><th>{tm.abbr} On Floor</th><th className="num">PTS</th><th className="num">REB</th><th className="num">AST</th><th className="num">FG</th></tr></thead>
                          <tbody>
                            {rows.map(l => (
                              <tr key={l.playerId}>
                                <td>{l.name} <span className="text-muted" style={{ fontSize: 10 }}>{l.pos}</span></td>
                                <td className="num" style={{ fontWeight: 700 }}>{l.pts}</td>
                                <td className="num">{l.reb}</td>
                                <td className="num">{l.ast}</td>
                                <td className="num">{l.fgm}/{l.fga}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="panel panel-pad stack-sm" style={{ maxHeight: 620, overflowY: 'auto' }}>
              <div className="row-between">
                <div className="panel-title">Play-by-Play</div>
                <span className="tag tag-gold"><Zap size={11} /> Adaptive AI On</span>
              </div>
              {session.pbp.slice(0, 60).map(ev => (
                <div key={ev.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 12.5 }}>
                  <div className="row-between" style={{ marginBottom: 2 }}>
                    <span className="font-mono text-muted" style={{ fontSize: 11 }}>{ev.q} · {ev.clock}</span>
                    <span className="font-mono" style={{ fontSize: 11, color: ev.type === 'coach' || ev.type === 'timeout' ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
                      {ev.awayScore}-{ev.homeScore}
                    </span>
                  </div>
                  <div style={{ color: ev.type === 'make3' ? 'var(--accent-gold-hover)' : ev.type === 'steal' || ev.type === 'block' ? 'var(--accent-win)' : ev.type === 'coach' ? 'var(--accent-info)' : ev.type === 'foul' ? 'var(--accent-loss)' : 'var(--text-primary)' }}>
                    {ev.text}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pause & In-Game Settings Drawer */}
      {showPauseDrawer && !hud.ended && (
        <div className="modal-backdrop" onClick={() => (engineRef.current ? engineRef.current.togglePause() : setShowPauseDrawer(false))}>
          <div className="modal-card narrow" style={{ maxHeight: '88dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title"><SlidersHorizontal size={16} /> In-Game Settings &amp; Timeout</div>
              <button className="btn btn-sm btn-primary" onClick={() => (engineRef.current ? engineRef.current.togglePause() : setShowPauseDrawer(false))}>Resume</button>
            </div>
            <div className="panel-pad stack-md">
              {/* Pregame/Live Ref Scouting & Intensity Controls */}
              {session.crew && <PregameRefScoutingCard crew={session.crew} compact />}
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }} className="stack-sm">
                <div className="row-between row-wrap" style={{ gap: 6 }}>
                  <div className="row" style={{ gap: 6, fontWeight: 700, fontSize: 13 }}>
                    <Flame size={14} className="text-gold" /> Coaching Tone &amp; Heat Control
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <HeatMeterButton heat={liveHeat} compact onClick={() => setShowHeatModal(true)} />
                    <button type="button" className="btn btn-sm" disabled={myTimeouts <= 0} onClick={handleCallTimeout}>
                      <Timer size={12} /> Timeout ({myTimeouts})
                    </button>
                  </div>
                </div>
                <div className="seg-tabs" style={{ width: '100%', flexWrap: 'wrap' }}>
                  {HEAT_STANCES.map(st => (
                    <button
                      key={st.id}
                      type="button"
                      className={`seg-tab ${myStance === st.id ? 'active' : ''}`}
                      style={{ flex: 1, fontSize: 11, padding: '5px 6px' }}
                      onClick={() => handleChangeStance(st.id)}
                    >
                      {st.short}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {HEAT_STANCES.find(s => s.id === myStance)?.desc}
                </div>
              </div>
              {/* Camera Angle, 3D Visuals & Zoom Controls (live preview behind drawer!) */}
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }} className="stack-sm">
                <div className="row-between">
                  <div className="row" style={{ gap: 6, fontWeight: 700, fontSize: 13 }}>
                    <Camera size={14} className="text-gold" /> Camera &amp; 3D Visuals
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ fontSize: 11, padding: '2px 7px' }}
                    onClick={() => updateCameraCfg({ angle: 'broadcast', zoom: 1.0 })}
                  >
                    Reset
                  </button>
                </div>
                {/* 3D Arena vs 2D Classic Toggle */}
                <div className="row-between" style={{ gap: 8 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Court Graphics</span>
                  <div className="seg-tabs" style={{ width: 'auto' }}>
                    <button
                      type="button"
                      disabled={!webglOk}
                      className={`seg-tab ${renderMode === '3d' && webglOk ? 'active' : ''}`}
                      style={{ fontSize: 11.5, padding: '4px 10px' }}
                      onClick={() => handleToggleRenderMode('3d')}
                    >
                      3D Arena
                    </button>
                    <button
                      type="button"
                      className={`seg-tab ${renderMode === '2d' || !webglOk ? 'active' : ''}`}
                      style={{ fontSize: 11.5, padding: '4px 10px' }}
                      onClick={() => handleToggleRenderMode('2d')}
                    >
                      2D Classic
                    </button>
                  </div>
                </div>
                <div className="seg-tabs" style={{ width: '100%' }}>
                  {CAMERA_ANGLES.map(cam => (
                    <button
                      key={cam.id}
                      type="button"
                      className={`seg-tab ${cameraCfg.angle === cam.id ? 'active' : ''}`}
                      style={{ flex: 1, fontSize: 11.5, padding: '6px 6px' }}
                      onClick={() => updateCameraCfg({ angle: cam.id })}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {cameraCfg.angle === '2k'
                    ? '2K Cam: True behind-the-offense view looking through transparent glass with auto-flip & camera-relative sticks.'
                    : cameraCfg.angle === 'courtside'
                      ? 'Courtside: Dramatic low press-row TV perspective right on the wood.'
                      : cameraCfg.angle === 'full'
                        ? 'Full Court: Entire 94×50 court visible from baseline to baseline.'
                        : 'Broadcast: Elevated NBA TV sideline view tracking the ball across the court.'}
                </div>
                <div style={{ marginTop: 2 }}>
                  <div className="row-between" style={{ fontSize: 12, marginBottom: 4 }}>
                    <span className="text-secondary">Zoom Level</span>
                    <span className="font-mono text-gold" style={{ fontWeight: 700 }}>{Math.round(cameraCfg.zoom * 100)}%</span>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Wide</span>
                    <input
                      type="range"
                      min="0.75"
                      max="1.40"
                      step="0.05"
                      value={cameraCfg.zoom}
                      onChange={(e) => updateCameraCfg({ zoom: parseFloat(e.target.value) })}
                      style={{ flex: 1, accentColor: 'var(--accent-gold)', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Close</span>
                  </div>
                </div>
              </div>

              {/* Control Mode: Play Home / Play Away / Watch CPU vs CPU */}
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }} className="stack-sm">
                <div className="row" style={{ gap: 6, fontWeight: 700, fontSize: 13 }}>
                  <Eye size={14} className="text-gold" /> Control Mode (Switch Anytime)
                </div>
                <div className="seg-tabs" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`seg-tab ${activeUserSide === 'home' ? 'active' : ''}`}
                    style={{ flex: 1, padding: '6px 7px', fontSize: 11.5 }}
                    onClick={() => handleSwitchControlSide('home')}
                  >
                    Play {home.abbr}
                  </button>
                  <button
                    type="button"
                    className={`seg-tab ${activeUserSide === 'away' ? 'active' : ''}`}
                    style={{ flex: 1, padding: '6px 7px', fontSize: 11.5 }}
                    onClick={() => handleSwitchControlSide('away')}
                  >
                    Play {away.abbr}
                  </button>
                  <button
                    type="button"
                    className={`seg-tab ${activeUserSide === 'spectate' ? 'active' : ''}`}
                    style={{ flex: 1, padding: '6px 7px', fontSize: 11.5 }}
                    onClick={() => handleSwitchControlSide('spectate')}
                  >
                    CPU vs CPU
                  </button>
                </div>
              </div>

              {/* Defensive Tactics */}
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }} className="stack-sm">
                <div className="row" style={{ gap: 6, fontWeight: 700, fontSize: 13 }}>
                  <Shield size={14} className="text-gold" /> Defensive Scheme ({mySide === 'away' ? away.abbr : home.abbr})
                </div>
                <div className="seg-tabs" style={{ width: '100%', flexWrap: 'wrap' }}>
                  {DEFENSIVE_SCHEME_IDS.map(sid => (
                    <button
                      key={sid}
                      type="button"
                      className={`seg-tab ${myDefenseScheme === sid ? 'active' : ''}`}
                      style={{ flex: 1, padding: '5px 7px', fontSize: 11 }}
                      onClick={() => handleChangeDefenseScheme(sid)}
                    >
                      {DEFENSIVE_SCHEMES[sid].short}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {DEFENSIVE_SCHEMES[myDefenseScheme]?.desc}
                </div>
              </div>

              {/* Offensive Playbook */}
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>Offensive Playbook</div>
                <div className="seg-tabs" style={{ width: '100%', flexWrap: 'wrap' }}>
                  {PLAY_NAMES.map(pn => (
                    <button
                      key={pn}
                      type="button"
                      className={`seg-tab ${hud.activePlay === pn ? 'active' : ''}`}
                      style={{ flex: 1, padding: '5px 7px', fontSize: 11 }}
                      onClick={() => engineRef.current?.setPlay(pn)}
                    >
                      {pn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="eyebrow" style={{ marginBottom: 8 }}>On Court — Tap to Swap</div>
                <div className="stack-sm">
                  {session.onCourt[mySide].map(pid => {
                    const p = session.pMap[pid];
                    const l = session.box[mySide][pid];
                    const bench = myRoster.filter(b => !myOnIds.has(b.id));
                    return (
                      <div key={pid} className="row-between" style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-elevated)' }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>#{p.jersey} {p.name} ({p.pos})</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {l?.pts ?? 0} PTS · {l?.reb ?? 0} REB · {l?.ast ?? 0} AST · Stamina {Math.round(l?.stamina ?? 100)}%
                          </div>
                        </div>
                        <select className="select" style={{ padding: '4px 8px', fontSize: 12 }} value={pid} onChange={e => handleSub(mySide, pid, e.target.value)}>
                          <option value={pid}>Keep In</option>
                          {bench.map(b => <option key={b.id} value={b.id}>Sub: {b.lastName} ({b.pos}, {b.ovr})</option>)}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="row-between" style={{ padding: '6px 0' }}>
                <span className="text-secondary" style={{ fontSize: 12.5 }}>Touchscreen Controls</span>
                <select
                  className="select"
                  style={{ fontSize: 12 }}
                  value={touchMode}
                  onChange={(e) => { setTouchMode(e.target.value); setTouchControlsMode(e.target.value); }}
                >
                  <option value="auto">Auto (Touch Devices)</option>
                  <option value="on">Always On</option>
                  <option value="off">Off (Controller / Keyboard)</option>
                </select>
              </div>
              <div className="row-between row-wrap" style={{ gap: 8 }}>
                <button className="btn" onClick={() => setShowControllerSetup(true)}><Gamepad2 size={14} /> Controller Setup</button>
                <button className="btn" onClick={() => setShowControlsGuide(true)}><BookOpen size={14} /> Controls &amp; Combos</button>
                <button className="btn" onClick={() => setShowPhysicsLab(true)}><SlidersHorizontal size={14} /> Ball Physics Lab</button>
                <button className="btn" onClick={handleEnterSimcast}>Switch to Simcast</button>
                <button
                  className="btn"
                  style={{ borderColor: 'rgba(229,163,67,0.55)', color: '#fbbf24' }}
                  onClick={() => setConfirmAction({
                    title: 'Sim Rest of Game?',
                    message: 'Are you sure you want to simulate the rest of this game to the final buzzer?',
                    confirmLabel: 'Yes, Sim Rest of Game',
                    danger: true,
                    onConfirm: () => { setConfirmAction(null); handleSimRest(); },
                  })}
                >
                  Sim Rest of Game
                </button>
                <button
                  className="btn btn-danger"
                  onClick={requestExitGame}
                >
                  Quit Game
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPhysicsLab && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 1300, overflowY: 'auto', background: '#0c0f15' }}
        >
          <DeflectionPracticeView
            onClose={() => {
              engineRef.current?.reloadPhysicsConfig?.();
              setShowPhysicsLab(false);
            }}
          />
        </div>
      )}

      {showControlsGuide && (
        <ControlsGuideModal onClose={() => setShowControlsGuide(false)} />
      )}

      {showControllerSetup && (
        <div className="modal-backdrop" onClick={() => setShowControllerSetup(false)}>
          <div className="modal-card" style={{ maxWidth: 920, width: '94vw', maxHeight: '88vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title"><Gamepad2 size={16} className="text-gold" /> Controller Settings</div>
              <button className="btn btn-sm btn-primary" onClick={() => setShowControllerSetup(false)}>Done</button>
            </div>
            <div className="panel-pad">
              <ControllerSettingsPanel onConfigChange={() => engineRef.current?.reloadGamepadConfig()} />
            </div>
          </div>
        </div>
      )}

      {/* Postgame / Post-Simcast Final Recap — Fully Scrollable, Rotatable (Portrait <-> Landscape) & Pinch-Zoomable */}
      {hud.ended && (
        <div
          className="page-body stack-md"
          style={{
            maxWidth: 1200,
            width: '100%',
            paddingBottom: 'max(48px, env(safe-area-inset-bottom))',
            touchAction: 'pan-x pan-y pinch-zoom',
          }}
        >
          <div className="panel panel-pad stack-md">
            <div className="row-between row-wrap" style={{ gap: 12 }}>
              <div>
                <div className="eyebrow">Postgame Report · Final</div>
                <h2 className="font-display" style={{ fontSize: 'clamp(22px, 5vw, 38px)', fontWeight: 800, lineHeight: 1.12 }}>
                  {away.name} {session.awayScore} — {home.name} {session.homeScore}
                </h2>
                {mvp && mvpLine && (
                  <div className="row row-wrap" style={{ gap: 8, marginTop: 6 }}>
                    <span className="tag tag-gold">PLAYER OF THE GAME</span>
                    <span style={{ fontWeight: 700 }}>{mvp.name}</span>
                    <span className="text-secondary font-mono" style={{ fontSize: 12 }}>
                      {mvpLine.pts} PTS · {mvpLine.reb} REB · {mvpLine.ast} AST · {mvpLine.fgm}/{mvpLine.fga} FG · GmSc {calcGameScore(mvpLine).toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
              <div className="row row-wrap" style={{ gap: 8 }}>
                <button className="btn btn-primary btn-lg" onClick={() => { if (!session.done) finalizeSession(session); onFinish(session); }}>
                  Save &amp; Continue
                </button>
              </div>
            </div>

            {/* Postgame Box Score Controls (Immediately visible without digging!) */}
            <div className="row-between row-wrap" style={{ gap: 8, paddingTop: 4 }}>
              <div className="row row-wrap" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${postgameTeamFilter === 'both' ? 'btn-primary' : ''}`}
                  onClick={() => setPostgameTeamFilter('both')}
                >
                  Both Teams
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${postgameTeamFilter === 'away' ? 'btn-primary' : ''}`}
                  onClick={() => setPostgameTeamFilter('away')}
                >
                  {away.abbr} ({session.awayScore})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${postgameTeamFilter === 'home' ? 'btn-primary' : ''}`}
                  onClick={() => setPostgameTeamFilter('home')}
                >
                  {home.abbr} ({session.homeScore})
                </button>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${postgameStatTab === 'traditional' ? 'btn-primary' : ''}`}
                  onClick={() => setPostgameStatTab('traditional')}
                >
                  Traditional
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${postgameStatTab === 'advanced' ? 'btn-primary' : ''}`}
                  onClick={() => setPostgameStatTab('advanced')}
                >
                  Advanced
                </button>
              </div>
            </div>

            {/* Full Scrollable Postgame Box Scores */}
            <div className={postgameTeamFilter === 'both' ? 'grid-2' : 'stack-md'}>
              {(postgameTeamFilter === 'both' ? ['away', 'home'] : [postgameTeamFilter]).map(sk => {
                const tm = sk === 'home' ? home : away;
                const allRows = Object.values(session.box?.[sk] || {});
                const activeRows = allRows.filter(
                  l => (l.min || 0) > 0 || (l.fga || 0) > 0 || (l.fta || 0) > 0 || (l.pts || 0) > 0
                    || (l.reb || 0) > 0 || (l.ast || 0) > 0 || (l.stl || 0) > 0 || (l.blk || 0) > 0
                    || (l.tov || 0) > 0 || (l.pf || 0) > 0
                );
                const rows = (activeRows.length > 0 ? activeRows : allRows.slice(0, 8))
                  .sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.min || 0) - (a.min || 0));
                return (
                  <div key={sk} className="panel" style={{ overflow: 'hidden' }}>
                    <div className="panel-header">
                      <div className="panel-title">{tm.city} {tm.name} ({tm.abbr}) Box Score</div>
                      <span className="font-mono text-gold" style={{ fontWeight: 700, fontSize: 13 }}>
                        {sk === 'home' ? session.homeScore : session.awayScore} PTS
                      </span>
                    </div>
                    <div className="table-wrap" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y pinch-zoom' }}>
                      {postgameStatTab === 'traditional' ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Player</th>
                              <th className="num">MIN</th>
                              <th className="num">PTS</th>
                              <th className="num">REB</th>
                              <th className="num">AST</th>
                              <th className="num">STL</th>
                              <th className="num">BLK</th>
                              <th className="num">FG</th>
                              <th className="num">3PT</th>
                              <th className="num">FT</th>
                              <th className="num">TOV</th>
                              <th className="num">PF</th>
                              <th className="num">+/-</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map(l => (
                              <tr key={l.playerId}>
                                <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{l.name}</td>
                                <td className="num">{Math.round(l.min || 0)}</td>
                                <td className="num" style={{ fontWeight: 700 }}>{l.pts || 0}</td>
                                <td className="num">{l.reb || 0}</td>
                                <td className="num">{l.ast || 0}</td>
                                <td className="num">{l.stl || 0}</td>
                                <td className="num">{l.blk || 0}</td>
                                <td className="num">{l.fgm || 0}-{l.fga || 0}</td>
                                <td className="num">{l.tpm || 0}-{l.tpa || 0}</td>
                                <td className="num">{l.ftm || 0}-{l.fta || 0}</td>
                                <td className="num">{l.tov || 0}</td>
                                <td className="num">{l.pf || 0}</td>
                                <td className={`num ${(l.plusMinus || 0) > 0 ? 'text-win' : (l.plusMinus || 0) < 0 ? 'text-loss' : ''}`}>
                                  {(l.plusMinus || 0) > 0 ? '+' : ''}{l.plusMinus || 0}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Player</th>
                              <th className="num">MIN</th>
                              <th className="num">PTS</th>
                              <th className="num">TS%</th>
                              <th className="num">eFG%</th>
                              <th className="num">GmSc</th>
                              <th className="num">OREB</th>
                              <th className="num">DREB</th>
                              <th className="num">+/-</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map(l => {
                              const tsa = (l.fga || 0) + 0.44 * (l.fta || 0);
                              const tsPct = tsa > 0 ? (((l.pts || 0) / (2 * tsa)) * 100).toFixed(1) : '—';
                              const efgPct = (l.fga || 0) > 0 ? ((((l.fgm || 0) + 0.5 * (l.tpm || 0)) / l.fga) * 100).toFixed(1) : '—';
                              const gmSc = calcGameScore(l).toFixed(1);
                              return (
                                <tr key={l.playerId}>
                                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{l.name}</td>
                                  <td className="num">{Math.round(l.min || 0)}</td>
                                  <td className="num" style={{ fontWeight: 700 }}>{l.pts || 0}</td>
                                  <td className="num">{tsPct === '—' ? '—' : `${tsPct}%`}</td>
                                  <td className="num">{efgPct === '—' ? '—' : `${efgPct}%`}</td>
                                  <td className="num" style={{ fontWeight: 700 }}>{gmSc}</td>
                                  <td className="num">{l.oreb || 0}</td>
                                  <td className="num">{l.dreb || 0}</td>
                                  <td className={`num ${(l.plusMinus || 0) > 0 ? 'text-win' : (l.plusMinus || 0) < 0 ? 'text-loss' : ''}`}>
                                    {(l.plusMinus || 0) > 0 ? '+' : ''}{l.plusMinus || 0}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid-2">
              <ShotChart shots={session.shots.filter(s => s.side === 'away')} title={`${away.name} Shot Chart`} />
              <ShotChart shots={session.shots.filter(s => s.side === 'home')} title={`${home.name} Shot Chart`} />
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        confirmLabel={confirmAction?.confirmLabel}
        danger={confirmAction?.danger}
        onConfirm={() => confirmAction?.onConfirm?.()}
        onCancel={() => setConfirmAction(null)}
      />
      {showHeatModal && league && (
        <RivalryHeatModal
          league={league}
          teamAId={session.homeTeamId}
          teamBId={session.awayTeamId}
          isPlayoff={session.gameType === 'playoff' || session.gameType === 'playin'}
          liveSession={session}
          onClose={() => setShowHeatModal(false)}
        />
      )}

      {/* NBA Coach's Challenge Prompt (subtle, non-obvious bench/player read — never reveals ground truth) */}
      {activeChallenge && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 45, background: 'rgba(6, 10, 16, 0.72)' }}
          onClick={e => e.stopPropagation()}
        >
          <div
            className="modal-card narrow"
            style={{
              maxWidth: 460,
              border: '1.5px solid rgba(229, 163, 67, 0.7)',
              boxShadow: '0 18px 48px rgba(0,0,0,0.65)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="panel-header" style={{ background: 'rgba(229, 163, 67, 0.10)' }}>
              <div className="row" style={{ gap: 8 }}>
                <Flag size={16} className="text-gold" />
                <div>
                  <div className="panel-title" style={{ fontSize: 16 }}>NBA Coach&apos;s Challenge</div>
                  <div className="text-muted" style={{ fontSize: 11 }}>
                    {qLabel} · {fmtClock(activeChallenge.clock ?? hud.clockSec)} · Ruling by {activeChallenge.officialName || 'Official'}
                  </div>
                </div>
              </div>
              <span className="tag tag-gold" style={{ fontSize: 10.5 }}>{activeChallenge.callLabel}</span>
            </div>

            <div className="panel-pad stack-md">
              <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                {activeChallenge.description}
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  background: 'var(--bg-elevated)',
                  borderLeft: '3px solid var(--accent-gold)',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.45,
                }}
              >
                <div className="eyebrow text-gold" style={{ marginBottom: 3, fontSize: 10 }}>Sideline &amp; Bench Read</div>
                {activeChallenge.clue}
              </div>

              <div className="row-between row-wrap" style={{ gap: 8, fontSize: 11.5 }}>
                <div className="row" style={{ gap: 6 }}>
                  <span className="tag tag-gold">Challenges Left: {myChallenges.left}</span>
                  <span className="tag tag-info">Timeouts: {myTimeouts}</span>
                </div>
                <span className="text-muted" style={{ fontSize: 10.5 }}>Secaucus Replay Standard</span>
              </div>

              <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                {myChallenges.used === 0
                  ? 'NBA Rule: Win your 1st challenge to retain your timeout and earn a 2nd challenge. An unsuccessful challenge costs a timeout.'
                  : 'NBA Rule (2nd Challenge): Even if overturned, a 2nd challenge still deducts a timeout and ends your challenges for the game.'}
              </div>

              <div className="row" style={{ gap: 10, justifyContent: 'flex-end', marginTop: 2 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => handleResolveChallenge(false)}
                >
                  Let Play Continue
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleResolveChallenge(true)}
                >
                  <Video size={14} /> Challenge Call
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secaucus Replay Center Verdict Toast */}
      {activeVerdict && (
        <div
          style={{
            position: 'fixed',
            top: 66,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 44,
            width: 'min(92vw, 480px)',
            background: 'rgba(13, 17, 24, 0.96)',
            backdropFilter: 'blur(10px)',
            border: `1.5px solid ${activeVerdict.overturned ? 'rgba(53, 196, 122, 0.75)' : 'rgba(227, 93, 86, 0.75)'}`,
            borderRadius: 12,
            padding: '10px 14px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
          }}
        >
          <div className="row-between" style={{ gap: 8, marginBottom: 4 }}>
            <div className="row" style={{ gap: 7 }}>
              <Video size={15} className={activeVerdict.overturned ? 'text-win' : 'text-loss'} />
              <span
                className="font-display"
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: 0.6,
                  color: activeVerdict.overturned ? 'var(--accent-win)' : 'var(--accent-loss)',
                }}
              >
                REPLAY CENTER · {activeVerdict.overturned ? 'CALL OVERTURNED!' : 'CALL STANDS'}
              </span>
              {activeVerdict.teamAbbr && (
                <span className="tag tag-info" style={{ fontSize: 10 }}>{activeVerdict.teamAbbr}</span>
              )}
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ padding: 2 }}
              onClick={() => setDismissedVerdictAt(activeVerdict.at)}
              aria-label="Dismiss replay verdict"
            >
              <X size={14} />
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.35 }}>
            {activeVerdict.reason}
          </div>
          <div className="text-muted" style={{ fontSize: 11, marginTop: 4 }}>
            {activeVerdict.overturned
              ? (activeVerdict.earnedSecond
                ? 'Timeout retained · 2nd Coach\'s Challenge earned!'
                : `2nd challenge won · Timeout charged (${activeVerdict.timeoutsLeft} TO left).`)
              : `Unsuccessful challenge · Charged a timeout (${activeVerdict.timeoutsLeft} TO left).`}
          </div>
        </div>
      )}
    </div>
  );
}
