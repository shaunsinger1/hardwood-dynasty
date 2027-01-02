import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard, Users, Sliders, Calendar, BarChart3, ArrowLeftRight, Sparkles, History,
  Menu, X, FastForward, Gamepad2, Save, CheckCircle2, ArrowLeft, Plus, Repeat, Shield,
} from 'lucide-react';
import {
  createNewLeague, autoAssignRotation, calcOverall, detectArchetype, deriveBadges, deriveTendencies, emptyStatsLine,
  formatGameDate, formatTipTime, getDayHoliday,
} from './game/playerGen.js';
import { createGameSession, simulateGameInstant, commitGameResult } from './game/simEngine.js';
import {
  simDays, simToEndOfRegular, simPlayInRound, simPlayInGame, createPlayInLiveGame, applyPlayInGameOutcome,
  simPlayoffRound, simEntirePlayoffs, simPlayoffGameInSeries, createPlayoffLiveGame, applyPlayoffGameOutcome,
  TRADE_DEADLINE_DAY, waivePlayer, extendPlayerContract, getNextUserGame,
  getEarlierUnplayedGames, simUntilGame, finishDayAfterGame,
  getUserTeamIds, switchActiveUserTeam, toggleControlledTeam,
} from './game/franchiseEngine.js';
import { saveLeague, listLeagues, loadLeague, deleteLeague } from './game/storage.js';
import { ensureLeaguePersonalities } from './game/personalityEngine.js';
import { ensureLeagueReferees } from './game/refereeEngine.js';
import { TeamSwatch, PlayerModal, BoxScoreModal, ConfirmDialog } from './components/Shared.jsx';
import { LandingView } from './components/LandingView.jsx';
import { LiveGameView } from './components/LiveGameView.jsx';
import { FrontOfficeHub } from './components/FrontOfficeHub.jsx';
import { RosterView } from './components/RosterView.jsx';
import { GameplanView } from './components/GameplanView.jsx';
import { ScheduleStandingsView } from './components/ScheduleStandingsView.jsx';
import { AnalyticsView } from './components/AnalyticsView.jsx';
import { TradeView } from './components/TradeView.jsx';
import { OffseasonView } from './components/OffseasonView.jsx';
import { HistorySettingsView } from './components/HistorySettingsView.jsx';
import OfficialsView from './components/OfficialsView.jsx';
import DeflectionPracticeView from './components/DeflectionPracticeView.jsx';
import { initBackNavigation, useBackHandler, isAndroidNativeApp } from './game/backNavigation.js';
import { initUniversalPinchZoom } from './game/pinchZoom.js';

class FranchiseErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="panel panel-pad stack-md" style={{ maxWidth: 560, margin: '40px auto' }}>
          <div className="panel-title text-loss">Display Error Recovered</div>
          <p className="text-secondary" style={{ fontSize: 13 }}>
            Something went wrong rendering this screen ({this.state.error?.message || 'unexpected data'}). Your franchise save is safe.
          </p>
          <div className="row" style={{ gap: 10 }}>
            <button
              className="btn btn-primary"
              onClick={() => {
                this.setState({ error: null });
                this.props.onRecover?.();
              }}
            >
              <ArrowLeft size={15} /> Back to Franchise Hub
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [league, setLeague] = useState(null);
  const [saves, setSaves] = useState([]);
  const [navHistory, setNavHistory] = useState(['hub']);
  const nav = navHistory[navHistory.length - 1] || 'hub';
  const setNav = useCallback((nextNav, { reset = false } = {}) => {
    setNavHistory(prev => {
      const target = nextNav || 'hub';
      if (reset) return [target];
      if (prev[prev.length - 1] === target) return prev;
      const next = [...prev, target];
      return next.length > 30 ? next.slice(-30) : next;
    });
  }, []);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Active live game session (franchise or exhibition)
  const [liveSession, setLiveSession] = useState(null); // { session, game, mode, userSide, isExhibition, difficulty, quarterMinutes }

  // Modals & UI helpers
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedPlayerTab, setSelectedPlayerTab] = useState('overview');
  const [selectedGame, setSelectedGame] = useState(null);
  const [shopPreselect, setShopPreselect] = useState(null);
  const [progModal, setProgModal] = useState(null);
  const [teamManagerOpen, setTeamManagerOpen] = useState(false);
  const [physicsLabOpen, setPhysicsLabOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [toasts, setToasts] = useState([]);

  const askConfirm = useCallback(({
    title, message, confirmLabel = 'Yes, Continue', secondaryLabel = null, cancelLabel = 'Cancel',
    danger = false, onConfirm, onSecondary = null,
  }) => {
    setConfirmModal({ title, message, confirmLabel, secondaryLabel, cancelLabel, danger, onConfirm, onSecondary });
  }, []);

  const openPlayerProfile = useCallback((p, tab = 'overview') => {
    setSelectedPlayerTab(tab);
    setSelectedPlayer(p);
  }, []);

  const notify = useCallback((text) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-2), { id, text }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3200);
  }, []);

  const refreshSaves = useCallback(async () => {
    const list = await listLeagues();
    setSaves(list);
  }, []);

  useEffect(() => {
    refreshSaves();
  }, [refreshSaves]);

  // Initialize unified Android Back + iOS left-edge swipe + browser history guard & universal non-gameplay pinch zoom
  useEffect(() => {
    initBackNavigation();
    initUniversalPinchZoom();
  }, []);

  // App-level Back handlers (lower priority than ConfirmDialog[500] / nested modals[410-430] / PlayerModal[360])
  useBackHandler(mobileNavOpen, () => { setMobileNavOpen(false); return true; }, 370);
  useBackHandler(teamManagerOpen, () => { setTeamManagerOpen(false); return true; }, 360);
  useBackHandler(Boolean(progModal), () => { setProgModal(null); return true; }, 360);

  // Franchise screen back history: step back through previously visited screens;
  // when at the root Front Office Hub, ask before returning to the Main Menu.
  useBackHandler(Boolean(league && !liveSession), () => {
    if (navHistory.length > 1) {
      setNavHistory(prev => (prev.length > 1 ? prev.slice(0, -1) : prev));
      return true;
    }
    if (nav !== 'hub') {
      setNavHistory(['hub']);
      return true;
    }
    askConfirm({
      title: 'Return to Main Menu?',
      message: 'Your franchise is auto-saved. Return to the Hardwood Dynasty title screen?',
      confirmLabel: 'Yes, Main Menu',
      onConfirm: () => {
        setConfirmModal(null);
        setLeague(null);
        setNavHistory(['hub']);
        refreshSaves();
      },
    });
    return true;
  }, 200);

  // Main Menu root back handler: on Android, ask before closing the app!
  useBackHandler(Boolean(!league && !liveSession), (source) => {
    if (source === 'android' || isAndroidNativeApp()) {
      askConfirm({
        title: 'Exit Hardwood Dynasty?',
        message: 'Are you sure you want to close the game and return to your home screen?',
        confirmLabel: 'Exit Game',
        cancelLabel: 'Stay',
        danger: true,
        onConfirm: () => {
          setConfirmModal(null);
          window.HardwoodNative?.exitApp?.();
        },
      });
    }
    return true;
  }, 100);

  // Dynamic orientation & pinch-to-zoom:
  // Free portrait <-> landscape + pinch-to-zoom everywhere outside active live 5v5 court gameplay
  // (including Simcast and Postgame / Post-Simcast Box Scores!);
  // sensor-landscape + locked 1x viewport ONLY while live 5v5 court play is active.
  const [liveCourtActive, setLiveCourtActive] = useState(false);
  useEffect(() => {
    if (!liveSession) {
      setLiveCourtActive(false);
    } else {
      setLiveCourtActive(liveSession.mode === 'play' && !liveSession.session?.done);
    }
  }, [liveSession]);

  const isInLiveGameplay = Boolean(liveSession && liveCourtActive);
  useEffect(() => {
    try {
      const vp = document.querySelector('meta[name="viewport"]');
      document.documentElement.classList.toggle('live-gameplay-active', isInLiveGameplay);
      if (isInLiveGameplay) {
        if (vp) {
          vp.setAttribute('content', 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
        }
        window.HardwoodNative?.setZoomEnabled?.(false);
        window.HardwoodNative?.setOrientation?.('landscape');
        window.screen?.orientation?.lock?.('landscape').catch?.(() => {});
      } else {
        if (vp) {
          vp.setAttribute('content', 'width=device-width, initial-scale=1.0, minimum-scale=0.1, maximum-scale=10.0, user-scalable=yes, viewport-fit=cover');
        }
        window.HardwoodNative?.setZoomEnabled?.(true);
        window.HardwoodNative?.setOrientation?.('any');
        window.screen?.orientation?.unlock?.();
      }
    } catch {
      // ignore unsupported orientation/zoom API
    }
  }, [isInLiveGameplay]);

  const leagueRef = React.useRef(null);
  leagueRef.current = league;

  const mutateLeague = useCallback((updater = null, shouldSave = true) => {
    const cur = leagueRef.current;
    if (!cur) return;
    if (updater) updater(cur);
    const next = { ...cur };
    leagueRef.current = next;
    setLeague(next);
    if (shouldSave && next.settings?.autoSave !== false) {
      saveLeague(next).then(refreshSaves);
    }
  }, [refreshSaves]);

  const handleSwitchTeam = useCallback((teamId) => {
    mutateLeague(lg => {
      switchActiveUserTeam(lg, teamId);
    });
    const t = leagueRef.current?.teams?.find(x => x.id === teamId);
    notify(`Switched active control to ${t ? `${t.city} ${t.name}` : teamId}`);
  }, [mutateLeague, notify]);

  const handleCycleTeam = useCallback(() => {
    const cur = leagueRef.current;
    if (!cur) return;
    const ids = getUserTeamIds(cur);
    if (ids.length <= 1) {
      setTeamManagerOpen(true);
      return;
    }
    const idx = ids.indexOf(cur.userTeamId);
    const nextId = ids[(idx + 1) % ids.length];
    handleSwitchTeam(nextId);
  }, [handleSwitchTeam]);

  const handleToggleControlledTeam = useCallback((teamId) => {
    let res = null;
    mutateLeague(lg => {
      res = toggleControlledTeam(lg, teamId);
    });
    if (res?.msg) notify(res.msg);
  }, [mutateLeague, notify]);

  const handleSavePlayer = useCallback((pid, patch) => {
    let updatedName = '';
    let updatedOvr = 0;
    mutateLeague(lg => {
      const p = lg.players.find(x => x.id === pid);
      if (!p) return;
      Object.assign(p, patch);
      updatedName = p.name;
      updatedOvr = p.ovr;
    });
    if (updatedName) notify(`Saved ratings & tendencies for ${updatedName} (${updatedOvr} OVR)!`);
  }, [mutateLeague, notify]);

  // Start new dynasty
  const handleStartNew = async ({ userTeamId, userTeamIds, difficulty, quarterMinutes }) => {
    const lg = createNewLeague({ userTeamId, userTeamIds, difficulty, quarterMinutes });
    await saveLeague(lg);
    await refreshSaves();
    setLeague(lg);
    setNav('hub', { reset: true });
    const ids = getUserTeamIds(lg);
    notify(`Dynasty launched with ${ids.join(' + ')}!`);
  };

  // Load saved dynasty
  const handleLoadSave = async (id) => {
    const lg = await loadLeague(id);
    if (lg) {
      if (!Array.isArray(lg.userTeamIds) || lg.userTeamIds.length === 0) {
        lg.userTeamIds = [lg.userTeamId];
      }
      ensureLeaguePersonalities(lg);
      setLeague(lg);
      setNav('hub', { reset: true });
      notify(`Loaded ${lg.userTeamIds.join(' + ')} (${lg.seasonYear})`);
    }
  };

  const handleDeleteSave = (id) => {
    const target = saves.find(s => s.id === id);
    askConfirm({
      title: 'Delete Saved Dynasty?',
      message: `Are you sure you want to permanently delete "${target ? `${target.userTeamId} (${target.seasonYear})` : 'this save'}"? This cannot be undone.`,
      confirmLabel: 'Yes, Delete Save',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(null);
        await deleteLeague(id);
        await refreshSaves();
        notify('Save deleted.');
      },
    });
  };

  // Import custom roster JSON or full save JSON
  const handleImport = async (data) => {
    if (data?.format === 'hardwood-dynasty-roster-v1' && Array.isArray(data.players)) {
      const lg = createNewLeague({ userTeamId: data.teams?.[0]?.id || 'BOS', seasonYear: data.seasonYear || 2026 });
      // Overlay team names/colors if supplied
      if (Array.isArray(data.teams)) {
        data.teams.forEach(ct => {
          const target = lg.teams.find(t => t.id === ct.id);
          if (target) Object.assign(target, ct);
        });
      }
      // Replace players
      lg.players = data.players.map((cp, idx) => ({
        id: `imp_${idx}_${Date.now().toString(36)}`,
        name: cp.name,
        firstName: (cp.name || 'Player').split(' ')[0],
        lastName: (cp.name || 'Player').split(' ').slice(1).join(' ') || cp.name,
        pos: cp.pos || 'SF',
        secondaryPos: cp.pos || 'SF',
        age: cp.age || 25,
        heightIn: cp.heightIn || 78,
        weight: cp.weight || 215,
        wingspanIn: (cp.heightIn || 78) + 3,
        college: 'Imported',
        jersey: cp.jersey ?? (idx % 50),
        teamId: cp.teamId || null,
        attrs: cp.attrs,
        ovr: cp.ovr || calcOverall(cp.attrs, cp.pos || 'SF'),
        potential: cp.potential || 80,
        archetype: cp.archetype || detectArchetype(cp.attrs, cp.pos || 'SF'),
        badges: cp.badges || deriveBadges(cp.attrs, cp.ovr || 75),
        tendencies: cp.tendencies || deriveTendencies(cp.attrs, cp.pos || 'SF'),
        personality: cp.personality || null,
        revealedTraits: cp.revealedTraits || null,
        personalityEvents: cp.personalityEvents || [],
        contract: cp.contract || { salary: 8.0, yearsLeft: 2, option: null, birdYears: 1 },
        morale: 85, chemistry: 80, fatigue: 0, injury: null, suspension: null, tradeDemand: false, trainingFocus: 'Balanced',
        draftYear: (lg.seasonYear - 3), draftPick: 15, scoutLevel: 5,
        seasonStats: emptyStatsLine(),
        playoffStats: emptyStatsLine(),
        careerStats: [], awards: [], shotLog: [],
      }));
      lg.teams.forEach(t => autoAssignRotation(lg.players.filter(p => p.teamId === t.id)));
      ensureLeaguePersonalities(lg);
      await saveLeague(lg);
      await refreshSaves();
      setLeague(lg);
      setNav('hub');
      notify(`Imported custom roster (${lg.players.length} players)!`);
    } else if (data?.teams && data?.players && data?.schedule) {
      data.id = data.id || `imp_${Date.now()}`;
      if (!Array.isArray(data.userTeamIds) || data.userTeamIds.length === 0) {
        data.userTeamIds = [data.userTeamId];
      }
      ensureLeaguePersonalities(data);
      await saveLeague(data);
      await refreshSaves();
      setLeague(data);
      setNav('hub');
      notify(`Imported full franchise save!`);
    } else {
      notify('Unrecognized JSON format.');
    }
  };

  // Quick Play Exhibition (supports Play Home, Play Away, and CPU vs CPU Watch!)
  const handleQuickPlay = ({ homeId, awayId, difficulty, quarterMinutes, userSide = 'home' }) => {
    const tempLg = createNewLeague({ userTeamId: userSide === 'away' ? awayId : homeId, difficulty, quarterMinutes });
    const homeTeam = tempLg.teams.find(t => t.id === homeId);
    const awayTeam = tempLg.teams.find(t => t.id === awayId);
    const session = createGameSession({ game: { id: 'ex', type: 'exhibition' }, homeTeam, awayTeam, allPlayers: tempLg.players, referees: tempLg.referees, league: tempLg });
    setLiveSession({ session, game: null, mode: 'play', userSide, isExhibition: true, isTutorial: false, difficulty, quarterMinutes, soundOn: true });
  };

  // Interactive Practice Tutorial Mode
  const handleStartTutorial = () => {
    const tempLg = createNewLeague({ userTeamId: 'BOS', difficulty: 'Rookie', quarterMinutes: 12 });
    const homeTeam = tempLg.teams.find(t => t.id === 'BOS');
    const awayTeam = tempLg.teams.find(t => t.id === 'LAL');
    const session = createGameSession({ game: { id: 'tut', type: 'exhibition' }, homeTeam, awayTeam, allPlayers: tempLg.players, referees: tempLg.referees, league: tempLg });
    setLiveSession({ session, game: null, mode: 'play', userSide: 'home', isExhibition: true, isTutorial: true, difficulty: 'Rookie', quarterMinutes: 12, soundOn: true });
  };

  const launchFranchiseGameNow = (lg, game, mode = 'play') => {
    if (!lg || !game) return;
    const homeTeam = lg.teams.find(t => t.id === game.homeId);
    const awayTeam = lg.teams.find(t => t.id === game.awayId);
    if (!homeTeam || !awayTeam) return;
    ensureLeagueReferees(lg);
    const session = createGameSession({ game, homeTeam, awayTeam, allPlayers: lg.players, referees: lg.referees, league: lg });
    const controlledIds = getUserTeamIds(lg);
    let userSide = 'spectate';
    if (game.homeId === lg.userTeamId) userSide = 'home';
    else if (game.awayId === lg.userTeamId) userSide = 'away';
    else if (controlledIds.includes(game.homeId)) userSide = 'home';
    else if (controlledIds.includes(game.awayId)) userSide = 'away';
    setLiveSession({
      session,
      game,
      mode,
      userSide,
      isExhibition: false,
      difficulty: lg.settings.difficulty,
      quarterMinutes: lg.settings.quarterMinutes,
      soundOn: lg.settings.soundOn,
    });
  };

  const describeGameBrief = (lg, g) =>
    `${g.awayId} @ ${g.homeId} (${formatGameDate(lg.seasonYear, g.day, true)} · ${formatTipTime(g)})`;

  // Launch a Franchise Live or Simcast game — enforces strict chronological order
  const launchFranchiseGame = (game, mode = 'play') => {
    const curLg = leagueRef.current;
    if (!curLg || !game) return;

    if (game.type === 'regular' && !game.played) {
      const { earlierAll, earlierUserGames, earlierActiveTeamGames, earlierOtherUserGames } = getEarlierUnplayedGames(curLg, game);
      const isMultiTeam = getUserTeamIds(curLg).length > 1;
      const actionVerb = mode === 'simcast' ? 'simcasting' : 'playing';

      if (earlierUserGames.length > 0) {
        const firstEarlier = earlierUserGames[0];
        const previewList = earlierUserGames.slice(0, 3).map(g => describeGameBrief(curLg, g)).join(', ')
          + (earlierUserGames.length > 3 ? `, +${earlierUserGames.length - 3} more` : '');
        const otherAiCount = earlierAll.length - earlierUserGames.length;
        const targetLabel = describeGameBrief(curLg, game);

        const isOtherControlledOnly = isMultiTeam && earlierOtherUserGames.length > 0 && earlierActiveTeamGames.length === 0;
        const title = isOtherControlledOnly
          ? 'Simulate Other Controlled Teams?'
          : 'Simulate Earlier Games In Order?';
        const message = isOtherControlledOnly
          ? `Games must be played in chronological order.\n\nBefore ${targetLabel}, ${earlierOtherUserGames.length} earlier game${earlierOtherUserGames.length === 1 ? '' : 's'} for your other controlled team${earlierOtherUserGames.length === 1 ? '' : 's'} remain unplayed (${previewList})${otherAiCount > 0 ? `, plus ${otherAiCount} league game${otherAiCount === 1 ? '' : 's'}` : ''}.\n\nDo you want to simulate all earlier games before ${actionVerb} this game?`
          : `Games must be played in chronological order.\n\nBefore ${targetLabel}, ${earlierAll.length} earlier league game${earlierAll.length === 1 ? '' : 's'} remain unplayed — including ${earlierUserGames.length} game${earlierUserGames.length === 1 ? '' : 's'} for your controlled franchise${isMultiTeam ? 's' : ''} (${previewList}).\n\nSimulate all earlier games up to this tip-off before ${actionVerb}?`;

        askConfirm({
          title,
          message,
          confirmLabel: `Yes, Sim Earlier & ${mode === 'simcast' ? 'Simcast' : 'Play'}`,
          secondaryLabel: `Play ${firstEarlier.awayId}@${firstEarlier.homeId} First`,
          onSecondary: () => {
            setConfirmModal(null);
            const controlled = getUserTeamIds(leagueRef.current);
            const targetCtrlTeam = controlled.includes(firstEarlier.homeId)
              ? firstEarlier.homeId
              : controlled.includes(firstEarlier.awayId)
                ? firstEarlier.awayId
                : null;
            if (targetCtrlTeam && targetCtrlTeam !== leagueRef.current.userTeamId) {
              mutateLeague(lg => { switchActiveUserTeam(lg, targetCtrlTeam); }, false);
            }
            const freshFirst = leagueRef.current.schedule.find(g => g.id === firstEarlier.id);
            if (freshFirst && !freshFirst.played) {
              launchFranchiseGame(freshFirst, mode);
            }
          },
          onConfirm: () => {
            setConfirmModal(null);
            let simCount = 0;
            mutateLeague(lg => {
              const res = simUntilGame(lg, game);
              simCount = res.gamesSimulated;
            });
            const updatedLg = leagueRef.current;
            const freshTarget = updatedLg?.schedule?.find(g => g.id === game.id);
            if (simCount > 0) notify(`Simulated ${simCount} earlier game${simCount === 1 ? '' : 's'} in chronological order.`);
            if (freshTarget && !freshTarget.played) {
              launchFranchiseGameNow(updatedLg, freshTarget, mode);
            }
          },
        });
        return;
      }

      // Only earlier AI-only games exist -> sim them automatically in order so schedule stays chronological
      if (earlierAll.length > 0) {
        mutateLeague(lg => {
          simUntilGame(lg, game);
        });
        const updatedLg = leagueRef.current;
        const freshTarget = updatedLg?.schedule?.find(g => g.id === game.id);
        if (freshTarget && !freshTarget.played) {
          launchFranchiseGameNow(updatedLg, freshTarget, mode);
        }
        return;
      }
    }

    launchFranchiseGameNow(curLg, game, mode);
  };

  const handleFinishLiveGame = (finishedSession) => {
    if (liveSession && !liveSession.isExhibition && liveSession.game) {
      const gRef = liveSession.game;
      let remainingUserToday = [];
      mutateLeague((lg) => {
        const schedGame = lg.schedule.find(x => x.id === gRef.id) || gRef;
        commitGameResult(lg, schedGame, finishedSession);
        if (gRef._playIn) {
          if (!lg.schedule.some(x => x.id === schedGame.id)) lg.schedule.push(schedGame);
          applyPlayInGameOutcome(lg, gRef._playIn.conf, gRef._playIn.slotKey, schedGame);
          return;
        }
        if (gRef._playoffSeriesId) {
          if (!lg.schedule.some(x => x.id === schedGame.id)) lg.schedule.push(schedGame);
          applyPlayoffGameOutcome(lg, gRef._playoffSeriesId, schedGame);
          return;
        }
        const dayRes = finishDayAfterGame(lg, schedGame);
        remainingUserToday = dayRes.remainingUserToday || [];
      });
      const scoreText = `Final: ${finishedSession.awayTeam.abbr} ${finishedSession.awayScore} — ${finishedSession.homeTeam.abbr} ${finishedSession.homeScore}`;
      if (remainingUserToday.length > 0) {
        const nextRem = remainingUserToday[0];
        notify(`${scoreText} · Also today: ${nextRem.awayId} @ ${nextRem.homeId} (${formatTipTime(nextRem)})`);
      } else {
        notify(scoreText);
      }
    }
    setLiveSession(null);
  };

  const executeQuickSimGame = (game) => {
    const curLg = leagueRef.current;
    if (!curLg || !game) return;
    let remainingUserToday = [];
    mutateLeague((lg) => {
      const target = lg.schedule.find(g => g.id === game.id);
      if (!target || target.played) return;
      simUntilGame(lg, target);
      if (target.played) return;
      const ht = lg.teams.find(t => t.id === target.homeId);
      const at = lg.teams.find(t => t.id === target.awayId);
      ensureLeagueReferees(lg);
      const sess = simulateGameInstant({ game: target, homeTeam: ht, awayTeam: at, allPlayers: lg.players, referees: lg.referees, league: lg });
      commitGameResult(lg, target, sess);
      const dayRes = finishDayAfterGame(lg, target);
      remainingUserToday = dayRes.remainingUserToday || [];
      setSelectedGame(target);
    });
    if (remainingUserToday.length > 0) {
      const nextRem = remainingUserToday[0];
      notify(`Another controlled team still plays today: ${nextRem.awayId} @ ${nextRem.homeId} (${formatTipTime(nextRem)})`);
    }
  };

  const requestQuickSimGame = (game) => {
    const curLg = leagueRef.current;
    if (!curLg || !game) return;
    const { earlierAll, earlierUserGames, earlierOtherUserGames } = getEarlierUnplayedGames(curLg, game);
    const targetLabel = describeGameBrief(curLg, game);
    if (earlierUserGames.length > 0) {
      const preview = earlierUserGames.slice(0, 3).map(g => describeGameBrief(curLg, g)).join(', ')
        + (earlierUserGames.length > 3 ? `, +${earlierUserGames.length - 3} more` : '');
      const isMultiTeam = getUserTeamIds(curLg).length > 1;
      askConfirm({
        title: earlierOtherUserGames.length > 0 && isMultiTeam ? 'Sim Earlier Multi-Team Games & Quick Sim?' : 'Sim Earlier Games & Quick Sim?',
        message: `Games must be played in chronological order.\n\nQuick-simming ${targetLabel} will also simulate ${earlierAll.length} earlier game${earlierAll.length === 1 ? '' : 's'} — including ${earlierUserGames.length} controlled-team game${earlierUserGames.length === 1 ? '' : 's'} (${preview}).\n\nDo you want to simulate all earlier games and quick-sim this matchup?`,
        confirmLabel: 'Yes, Sim All & Quick Sim',
        onConfirm: () => { setConfirmModal(null); executeQuickSimGame(game); },
      });
      return;
    }
    askConfirm({
      title: 'Quick Sim This Game?',
      message: `Are you sure you want to simulate ${targetLabel} instead of playing it live?`,
      confirmLabel: 'Yes, Quick Sim',
      onConfirm: () => { setConfirmModal(null); executeQuickSimGame(game); },
    });
  };

  // Show Live Court / Simcast fullscreen
  if (liveSession) {
    return (
      <LiveGameView
        session={liveSession.session}
        league={league}
        mode={liveSession.mode}
        userSide={liveSession.userSide}
        quarterMinutes={liveSession.quarterMinutes}
        difficulty={liveSession.difficulty}
        isTutorial={liveSession.isTutorial}
        soundOn={liveSession.soundOn}
        onToggleSound={() => {
          setLiveSession(ls => ({ ...ls, soundOn: !ls.soundOn }));
          if (league) mutateLeague(lg => { lg.settings.soundOn = !lg.settings.soundOn; }, false);
        }}
        onFinish={handleFinishLiveGame}
        onExitWithoutSave={() => setLiveSession(null)}
        onLiveCourtChange={setLiveCourtActive}
      />
    );
  }

  // Show Interactive Deflection & Ball Physics Practice Lab
  if (physicsLabOpen) {
    return <DeflectionPracticeView onClose={() => setPhysicsLabOpen(false)} />;
  }

  // Show Title / Landing Screen
  if (!league) {
    return (
      <>
        <LandingView
          saves={saves}
          onStartNew={handleStartNew}
          onLoadSave={handleLoadSave}
          onDeleteSave={handleDeleteSave}
          onQuickPlay={handleQuickPlay}
          onStartTutorial={handleStartTutorial}
          onOpenPhysicsLab={() => setPhysicsLabOpen(true)}
          onImportLeague={handleImport}
        />
        <ConfirmDialog
          open={Boolean(confirmModal)}
          title={confirmModal?.title}
          message={confirmModal?.message}
          confirmLabel={confirmModal?.confirmLabel}
          secondaryLabel={confirmModal?.secondaryLabel}
          cancelLabel={confirmModal?.cancelLabel}
          danger={confirmModal?.danger}
          onConfirm={() => confirmModal?.onConfirm?.()}
          onSecondary={confirmModal?.onSecondary ? () => confirmModal.onSecondary() : null}
          onCancel={() => setConfirmModal(null)}
        />
      </>
    );
  }

  const controlledIds = getUserTeamIds(league);
  const controlledTeams = controlledIds.map(id => league.teams.find(t => t.id === id)).filter(Boolean);
  const userTeam = league.teams.find(t => t.id === league.userTeamId) || controlledTeams[0] || league.teams[0];
  const nextGame = getNextUserGame(league);
  const isOffseason = ['awards', 'lottery', 'draft', 'freeagency'].includes(league.phase);

  const navItems = [
    { id: 'hub', label: 'Front Office', icon: LayoutDashboard },
    { id: 'roster', label: 'Roster & Cap', icon: Users },
    { id: 'gameplan', label: 'Coaching & AI', icon: Sliders },
    { id: 'standings', label: 'Schedule & Playoffs', icon: Calendar },
    { id: 'analytics', label: 'Stats & Analytics', icon: BarChart3 },
    { id: 'officials', label: 'Officials (80)', icon: Shield },
    { id: 'trades', label: 'Trade Machine', icon: ArrowLeftRight },
    { id: 'offseason', label: isOffseason ? 'Offseason Hub' : 'Draft & Scouting', icon: Sparkles, badge: isOffseason ? '!' : null },
    { id: 'history', label: 'History & Settings', icon: History },
  ];

  const pageTitle = navItems.find(n => n.id === nav)?.label || 'Front Office';

  return (
    <div className="app-shell">
      {/* Sidebar Nav */}
      <aside className={`sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div className="row-between">
          <div className="brand-lockup" style={{ borderBottom: 'none', marginBottom: 0, paddingBottom: 12 }}>
            <div className="brand-mark">HD</div>
            <div>
              <div className="brand-title">Hardwood</div>
              <div className="brand-sub">{league.seasonYear}–{(league.seasonYear + 1).toString().slice(-2)} Season</div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm mobile-nav-toggle" onClick={() => setMobileNavOpen(false)}><X size={16} /></button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)', marginBottom: 10 }} />
        <div className="nav-group-label">Franchise</div>
        <div className="stack-sm" style={{ gap: 2 }}>
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${nav === item.id ? 'active' : ''}`}
                onClick={() => { setNav(item.id); setMobileNavOpen(false); }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {item.badge && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </div>

        <div className="sidebar-footer">
          <div className="stack-sm" style={{ gap: 6 }}>
            {controlledTeams.map(ct => {
              const isAct = ct.id === userTeam.id;
              return (
                <div
                  key={ct.id}
                  className="team-chip"
                  onClick={() => !isAct && handleSwitchTeam(ct.id)}
                  style={{
                    cursor: isAct ? 'default' : 'pointer',
                    borderColor: isAct ? 'rgba(229,163,67,0.65)' : 'var(--border-subtle)',
                    background: isAct ? 'rgba(229,163,67,0.10)' : 'rgba(255,250,240,0.025)',
                  }}
                  title={isAct ? 'Active franchise' : `Switch to ${ct.city} ${ct.name}`}
                >
                  <TeamSwatch team={ct} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ct.name}</div>
                    <div className="tabular" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {ct.record.wins}-{ct.record.losses} {isAct ? `· Day ${league.currentDay}` : '· Tap to switch'}
                    </div>
                  </div>
                </div>
              );
            })}
            <button className="btn btn-sm" style={{ width: '100%' }} onClick={() => setTeamManagerOpen(true)}>
              <Plus size={12} /> {controlledTeams.length > 1 ? `Manage Teams (${controlledTeams.length})` : 'Add 2nd Team'}
            </button>
          </div>
          <button className="btn btn-sm btn-ghost" style={{ width: '100%' }} onClick={async () => { await saveLeague(league); await refreshSaves(); notify('Dynasty saved to IndexedDB.'); }}>
            <Save size={13} /> Quick Save
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button className="btn btn-ghost btn-sm mobile-nav-toggle" onClick={() => setMobileNavOpen(true)} aria-label="Menu"><Menu size={18} /></button>
            {nav !== 'hub' && (
              <button
                className="btn btn-sm"
                onClick={() => { setSelectedPlayer(null); setSelectedGame(null); setNav('hub'); }}
                title="Back to Main Franchise Screen"
              >
                <ArrowLeft size={15} /> Franchise
              </button>
            )}
            <h1 className="topbar-title">{pageTitle}</h1>
            <div className="topbar-meta">
              <span className="tag tag-gold">{league.phase.toUpperCase()}</span>
              <span>{formatGameDate(league.seasonYear, league.currentDay)} · Day {league.currentDay}</span>
              {getDayHoliday(league.seasonYear, league.currentDay) && (
                <span className="tag tag-gold" style={{ fontSize: 9.5 }}>{getDayHoliday(league.seasonYear, league.currentDay)}</span>
              )}
            </div>
          </div>
          <div className="topbar-right">
            {/* Always-accessible Multi-Team Switcher / Instant Toggle */}
            <div className="row" style={{ gap: 4, alignItems: 'center' }}>
              {controlledTeams.length > 1 ? (
                <>
                  {controlledTeams.map(ct => {
                    const isAct = ct.id === userTeam.id;
                    return (
                      <button
                        key={ct.id}
                        className={`btn btn-sm ${isAct ? 'btn-primary' : ''}`}
                        style={{ padding: '4px 8px', gap: 5 }}
                        onClick={() => !isAct && handleSwitchTeam(ct.id)}
                        title={`Control ${ct.city} ${ct.name}`}
                      >
                        <TeamSwatch team={ct} size="sm" />
                        <span>{ct.abbr}</span>
                      </button>
                    );
                  })}
                  <button
                    className="btn btn-sm"
                    style={{ padding: '4px 7px' }}
                    onClick={handleCycleTeam}
                    title="Quick Toggle Between Controlled Teams"
                  >
                    <Repeat size={13} />
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    style={{ padding: '4px 7px' }}
                    onClick={() => setTeamManagerOpen(true)}
                    title="Add or Remove Controlled Teams"
                  >
                    <Plus size={13} />
                  </button>
                </>
              ) : (
                <button
                  className="btn btn-sm"
                  onClick={() => setTeamManagerOpen(true)}
                  title="Control a 2nd team in this franchise and toggle between them anytime"
                >
                  <TeamSwatch team={userTeam} size="sm" />
                  <span>{userTeam.abbr}</span>
                  <Plus size={12} />
                  <span>2nd Team</span>
                </button>
              )}
            </div>
            {league.phase === 'regular' && nextGame && (
              <>
                <button className="btn btn-sm btn-primary" onClick={() => launchFranchiseGame(nextGame, 'play')}>
                  <Gamepad2 size={13} /> Play Next
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => askConfirm({
                    title: 'Simulate 1 Week?',
                    message: 'Are you sure you want to simulate the next 7 days across the league?',
                    confirmLabel: 'Yes, Sim Week',
                    onConfirm: () => { setConfirmModal(null); mutateLeague(lg => simDays(lg, 7, false)); notify('Simulated 1 week.'); },
                  })}
                >
                  <FastForward size={13} /> Sim Week
                </button>
              </>
            )}
          </div>
        </header>

        <main className="page-body">
          <FranchiseErrorBoundary
            resetKey={`${nav}_${userTeam.id}_${selectedPlayer?.id || ''}_${selectedGame?.id || ''}`}
            onRecover={() => { setSelectedPlayer(null); setSelectedGame(null); setNav('hub'); }}
          >
          {nav === 'hub' && (
            <FrontOfficeHub
              league={league}
              onPlayGame={(g) => launchFranchiseGame(g, 'play')}
              onSimcastGame={(g) => launchFranchiseGame(g, 'simcast')}
              onQuickSimGame={(g) => requestQuickSimGame(g)}
              onSimDays={(n, stop) => {
                if (n >= 7) {
                  askConfirm({
                    title: `Simulate ${n} Days?`,
                    message: `Are you sure you want to simulate the next ${n} days of the regular season?`,
                    confirmLabel: `Yes, Sim ${n} Days`,
                    onConfirm: () => { setConfirmModal(null); mutateLeague(lg => simDays(lg, n, stop)); notify(`Simulated ${n} days.`); },
                  });
                } else {
                  mutateLeague(lg => simDays(lg, n, stop));
                  notify(`Simulated ${n} day${n > 1 ? 's' : ''}.`);
                }
              }}
              onSimToDeadline={() => askConfirm({
                title: 'Sim to Trade Deadline?',
                message: `Are you sure you want to simulate ahead to the Trade Deadline (Day ${TRADE_DEADLINE_DAY})?`,
                confirmLabel: 'Yes, Sim to Deadline',
                onConfirm: () => {
                  setConfirmModal(null);
                  const days = Math.max(1, TRADE_DEADLINE_DAY - league.currentDay);
                  mutateLeague(lg => simDays(lg, days, false));
                  notify('Advanced to Trade Deadline!');
                },
              })}
              onSimToEndRegular={() => askConfirm({
                title: 'Sim to End of Regular Season?',
                message: 'Are you sure you want to simulate all remaining regular-season games straight to the Play-In Tournament?',
                confirmLabel: 'Yes, Sim to Playoffs',
                danger: true,
                onConfirm: () => {
                  setConfirmModal(null);
                  mutateLeague(lg => simToEndOfRegular(lg));
                  notify('Regular season complete! Play-In Tournament set.');
                  setNav('standings');
                },
              })}
              onApplyAdaptiveRec={(rec) => {
                mutateLeague(lg => {
                  const t = lg.teams.find(x => x.id === lg.userTeamId);
                  Object.assign(t.gameplan, rec);
                });
                notify('Applied Adaptive AI gameplan adjustments!');
              }}
              onOpenBoxScore={(g) => setSelectedGame(g)}
              onOpenPlayer={(p, tab = 'overview') => openPlayerProfile(p, tab)}
              onNavigate={(dest) => setNav(dest)}
            />
          )}

          {nav === 'roster' && (
            <RosterView
              league={league}
              onOpenPlayer={(p) => openPlayerProfile(p, 'overview')}
              onEditPlayer={(p) => openPlayerProfile(p, 'edit')}
              onToggleStarter={(pid) => {
                mutateLeague(lg => {
                  const p = lg.players.find(x => x.id === pid);
                  if (p) {
                    p.rotation = p.rotation || { isStarter: false, targetMin: 10, order: 10 };
                    p.rotation.isStarter = !p.rotation.isStarter;
                  }
                });
              }}
              onChangeMinutes={(pid, mins) => {
                mutateLeague(lg => {
                  const p = lg.players.find(x => x.id === pid);
                  if (p) {
                    p.rotation = p.rotation || { isStarter: false, targetMin: mins, order: 10 };
                    p.rotation.targetMin = mins;
                  }
                }, false);
              }}
              onAutoBalance={(tid) => {
                const targetId = tid || league.userTeamId;
                askConfirm({
                  title: 'Auto-Balance Rotation?',
                  message: `Are you sure you want to reset ${targetId}'s custom minutes and auto-balance the rotation to 240 minutes?`,
                  confirmLabel: 'Yes, Auto-Balance',
                  onConfirm: () => {
                    setConfirmModal(null);
                    mutateLeague(lg => autoAssignRotation(lg.players.filter(p => p.teamId === targetId)));
                    notify('Rotation auto-balanced to 240 minutes.');
                  },
                });
              }}
              onUpdateFocus={(pid, focus) => {
                mutateLeague(lg => {
                  const p = lg.players.find(x => x.id === pid);
                  if (p) p.trainingFocus = focus;
                });
              }}
            />
          )}

          {nav === 'gameplan' && (
            <GameplanView
              league={league}
              onUpdateGameplan={(patch) => {
                mutateLeague(lg => {
                  const t = lg.teams.find(x => x.id === lg.userTeamId);
                  const switchedScheme = (patch.offScheme && patch.offScheme !== t.gameplan.offScheme)
                    || (patch.defScheme && patch.defScheme !== t.gameplan.defScheme);
                  Object.assign(t.gameplan, patch);
                  if (switchedScheme) {
                    t.schemeFamiliarity = Math.max(44, Math.round((t.schemeFamiliarity ?? 68) - 14));
                  }
                }, false);
              }}
            />
          )}

          {nav === 'standings' && (
            <ScheduleStandingsView
              league={league}
              onOpenBoxScore={(g) => setSelectedGame(g)}
              onPlayGame={(g) => launchFranchiseGame(g, 'play')}
              onSimPlayIn={() => askConfirm({
                title: 'Sim Remaining Play-In?',
                message: 'Are you sure you want to simulate all remaining Play-In games and lock the Playoff bracket?',
                confirmLabel: 'Yes, Sim Play-In',
                onConfirm: () => { setConfirmModal(null); mutateLeague(lg => simPlayInRound(lg)); notify('Play-In complete! Playoffs bracket locked.'); },
              })}
              onSimPlayInGame={(c, slotKey) => {
                mutateLeague(lg => {
                  const g = simPlayInGame(lg, c, slotKey);
                  if (g) setSelectedGame(g);
                });
              }}
              onPlayPlayInGame={(c, slotKey) => {
                const g = createPlayInLiveGame(league, c, slotKey);
                if (g) launchFranchiseGame(g, 'play');
              }}
              onSimPlayoffRound={() => askConfirm({
                title: 'Sim Current Playoff Round?',
                message: 'Are you sure you want to simulate the rest of the current playoff round?',
                confirmLabel: 'Yes, Sim Round',
                onConfirm: () => { setConfirmModal(null); mutateLeague(lg => simPlayoffRound(lg)); notify('Playoff round simulated.'); },
              })}
              onSimAllPlayoffs={() => askConfirm({
                title: 'Sim Entire Playoffs?',
                message: 'Are you sure you want to simulate the entire postseason straight to the NBA Finals champion?',
                confirmLabel: 'Yes, Sim Playoffs',
                danger: true,
                onConfirm: () => {
                  setConfirmModal(null);
                  mutateLeague(lg => simEntirePlayoffs(lg));
                  notify('Champion crowned! Awards Ceremony ready.');
                  setNav('offseason');
                },
              })}
              onSimSeriesGame={(sid) => {
                mutateLeague(lg => {
                  const g = simPlayoffGameInSeries(lg, sid);
                  if (g) setSelectedGame(g);
                });
              }}
              onPlaySeriesGame={(sid) => {
                const g = createPlayoffLiveGame(league, sid);
                if (g) launchFranchiseGame(g, 'play');
              }}
            />
          )}

          {nav === 'analytics' && (
            <AnalyticsView league={league} onOpenPlayer={(p) => openPlayerProfile(p, 'overview')} />
          )}

          {nav === 'officials' && (
            <OfficialsView league={league} />
          )}

          {nav === 'trades' && (
            <TradeView
              league={league}
              preselectedShopId={shopPreselect}
              onLeagueMutated={() => mutateLeague()}
              onNotify={notify}
            />
          )}

          {nav === 'offseason' && (
            <OffseasonView
              league={league}
              onLeagueMutated={() => mutateLeague()}
              onNotify={notify}
              onSeasonStarted={(prog) => {
                mutateLeague();
                setProgModal(prog);
                setNav('hub');
                notify(`Welcome to the ${league.seasonYear} season!`);
              }}
            />
          )}

          {nav === 'history' && (
            <HistorySettingsView
              league={league}
              onSaveNow={async () => { await saveLeague(league); await refreshSaves(); notify('Dynasty saved.'); }}
              onUpdateSettings={(patch) => mutateLeague(lg => Object.assign(lg.settings, patch))}
              onSwitchTeam={handleSwitchTeam}
              onToggleControlledTeam={handleToggleControlledTeam}
              onImportRosterOrSave={handleImport}
              onReturnToTitle={() => askConfirm({
                title: 'Return to Title Screen?',
                message: 'Are you sure you want to exit to the Title Screen? Your franchise is auto-saved.',
                confirmLabel: 'Yes, Return to Title',
                danger: true,
                onConfirm: () => { setConfirmModal(null); setLeague(null); refreshSaves(); },
              })}
              onNotify={notify}
            />
          )}
          </FranchiseErrorBoundary>
        </main>
      </div>

      {/* Global Player Modal (with Full Attributes & Tendencies Editor) */}
      {selectedPlayer && (
        <FranchiseErrorBoundary
          resetKey={`player_${selectedPlayer.id}_${selectedPlayerTab}`}
          onRecover={() => setSelectedPlayer(null)}
        >
          <PlayerModal
            player={league.players.find(p => p.id === selectedPlayer.id) || selectedPlayer}
            league={league}
            initialTab={selectedPlayerTab}
            onClose={() => setSelectedPlayer(null)}
            onSavePlayer={handleSavePlayer}
            onUpdateFocus={(pid, focus) => {
              mutateLeague(lg => {
                const p = lg.players.find(x => x.id === pid);
                if (p) p.trainingFocus = focus;
              });
              notify('Training focus updated.');
            }}
            onExtend={(pid, sal, yrs) => {
              const res = extendPlayerContract(league, pid, sal, yrs);
              notify(res.msg);
              if (res.ok) mutateLeague();
            }}
            onWaive={(pid) => {
              if (waivePlayer(league, pid)) {
                notify('Player waived to free agency.');
                mutateLeague();
              } else {
                notify('Cannot waive — minimum roster size reached.');
              }
            }}
            onShop={(pid) => {
              setShopPreselect(pid);
              setNav('trades');
            }}
          />
        </FranchiseErrorBoundary>
      )}

      {/* Controlled Franchises Manager Modal */}
      {teamManagerOpen && (
        <div className="modal-backdrop" onClick={() => setTeamManagerOpen(false)}>
          <div className="modal-card wide" onClick={e => e.stopPropagation()}>
            <div className="panel-header" style={{ padding: '16px 20px' }}>
              <div>
                <div className="panel-title"><Users size={16} className="text-gold" /> Controlled Franchises ({controlledTeams.length})</div>
                <div className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
                  Toggle any team ON to control multiple franchises simultaneously, then switch between them anytime from the top bar.
                </div>
              </div>
              <button className="btn btn-sm btn-primary" onClick={() => setTeamManagerOpen(false)}>Done</button>
            </div>
            <div className="panel-pad stack-md">
              <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
                <span className="eyebrow">Active Switching:</span>
                {controlledTeams.map(ct => {
                  const isAct = ct.id === userTeam.id;
                  return (
                    <button
                      key={ct.id}
                      className={`btn btn-sm ${isAct ? 'btn-primary' : ''}`}
                      onClick={() => handleSwitchTeam(ct.id)}
                    >
                      <TeamSwatch team={ct} size="sm" />
                      <span>{ct.city} {ct.name}</span>
                      {isAct && <span style={{ fontSize: 9.5, opacity: 0.9 }}>ACTIVE</span>}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8, maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
                {league.teams.map(t => {
                  const isCtrl = controlledIds.includes(t.id);
                  const isAct = t.id === userTeam.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => handleToggleControlledTeam(t.id)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                        padding: '8px 10px', borderRadius: 9, cursor: 'pointer', textAlign: 'left',
                        background: isAct ? 'var(--accent-gold-soft)' : isCtrl ? 'rgba(66,184,131,0.12)' : 'rgba(255,250,240,0.03)',
                        border: isAct ? '1px solid rgba(229,163,67,0.75)' : isCtrl ? '1px solid rgba(66,184,131,0.55)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="row" style={{ gap: 8, minWidth: 0 }}>
                        <TeamSwatch team={t} size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.city} {t.name}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{t.record.wins}-{t.record.losses} · {t.conf}</div>
                        </div>
                      </div>
                      <span className={`tag ${isCtrl ? 'tag-win' : ''}`} style={{ fontSize: 9.5, flexShrink: 0 }}>
                        {isCtrl ? 'USER' : 'AI'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Box Score Modal */}
      {selectedGame && (
        <FranchiseErrorBoundary
          resetKey={`box_${selectedGame.id}`}
          onRecover={() => setSelectedGame(null)}
        >
          <BoxScoreModal game={selectedGame} league={league} onClose={() => setSelectedGame(null)} />
        </FranchiseErrorBoundary>
      )}

      {/* Offseason Progression Modal */}
      {progModal && (
        <div className="modal-backdrop" onClick={() => setProgModal(null)}>
          <div className="modal-card narrow" onClick={e => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title"><Sparkles size={16} className="text-gold" /> Training Camp Progression</div>
              <button className="btn btn-sm btn-primary" onClick={() => setProgModal(null)}>Let&apos;s Tip Off</button>
            </div>
            <div className="panel-pad stack-sm" style={{ maxHeight: 420, overflowY: 'auto' }}>
              {progModal.map(r => (
                <div key={r.id} className="row-between" style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-elevated)' }}>
                  <div><strong>{r.name}</strong> <span className="text-muted" style={{ fontSize: 11.5 }}>{r.pos} · Age {r.age}</span></div>
                  <div className="font-mono" style={{ fontSize: 13 }}>
                    {r.oldOvr} → <strong>{r.newOvr}</strong>{' '}
                    <span className={r.diff > 0 ? 'text-win' : r.diff < 0 ? 'text-loss' : 'text-muted'}>
                      ({r.diff > 0 ? `+${r.diff}` : r.diff})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Global Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        message={confirmModal?.message}
        confirmLabel={confirmModal?.confirmLabel}
        secondaryLabel={confirmModal?.secondaryLabel}
        cancelLabel={confirmModal?.cancelLabel}
        danger={confirmModal?.danger}
        onConfirm={() => confirmModal?.onConfirm?.()}
        onSecondary={confirmModal?.onSecondary ? () => confirmModal.onSecondary() : null}
        onCancel={() => setConfirmModal(null)}
      />

      {/* Toast Stack */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className="toast">
            <CheckCircle2 size={15} className="text-gold" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
