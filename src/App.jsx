import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard, Users, Sliders, Calendar, BarChart3, ArrowLeftRight, Sparkles, History,
  Menu, X, FastForward, Gamepad2, Save, CheckCircle2, ArrowLeft,
} from 'lucide-react';
import { createNewLeague, autoAssignRotation, calcOverall, detectArchetype, deriveBadges, deriveTendencies, emptyStatsLine } from './game/playerGen.js';
import { createGameSession, simulateGameInstant, commitGameResult } from './game/simEngine.js';
import {
  simDays, simToEndOfRegular, simPlayInRound, simPlayoffRound, simEntirePlayoffs,
  simPlayoffGameInSeries, TRADE_DEADLINE_DAY, waivePlayer, extendPlayerContract, getNextUserGame,
} from './game/franchiseEngine.js';
import { saveLeague, listLeagues, loadLeague, deleteLeague } from './game/storage.js';
import { TeamSwatch, PlayerModal, BoxScoreModal } from './components/Shared.jsx';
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
  const [nav, setNav] = useState('hub');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Active live game session (franchise or exhibition)
  const [liveSession, setLiveSession] = useState(null); // { session, game, mode, userSide, isExhibition, difficulty, quarterMinutes }

  // Modals & UI helpers
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedGame, setSelectedGame] = useState(null);
  const [shopPreselect, setShopPreselect] = useState(null);
  const [progModal, setProgModal] = useState(null);
  const [toasts, setToasts] = useState([]);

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

  // Dynamic orientation: free portrait <-> landscape in Franchise/Menus/Simcast, sensor-landscape during live 5v5 gameplay
  const isInLiveGameplay = Boolean(liveSession && liveSession.mode === 'play');
  useEffect(() => {
    try {
      if (isInLiveGameplay) {
        window.HardwoodNative?.setOrientation?.('landscape');
        window.screen?.orientation?.lock?.('landscape').catch?.(() => {});
      } else {
        window.HardwoodNative?.setOrientation?.('any');
        window.screen?.orientation?.unlock?.();
      }
    } catch {
      // ignore unsupported orientation API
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

  // Start new dynasty
  const handleStartNew = async ({ userTeamId, difficulty, quarterMinutes }) => {
    const lg = createNewLeague({ userTeamId, difficulty, quarterMinutes });
    await saveLeague(lg);
    await refreshSaves();
    setLeague(lg);
    setNav('hub');
    notify(`Dynasty launched with ${userTeamId}!`);
  };

  // Load saved dynasty
  const handleLoadSave = async (id) => {
    const lg = await loadLeague(id);
    if (lg) {
      setLeague(lg);
      setNav('hub');
      notify(`Loaded ${lg.userTeamId} (${lg.seasonYear})`);
    }
  };

  const handleDeleteSave = async (id) => {
    await deleteLeague(id);
    await refreshSaves();
    notify('Save deleted.');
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
        contract: cp.contract || { salary: 8.0, yearsLeft: 2, option: null, birdYears: 1 },
        morale: 85, chemistry: 80, fatigue: 0, injury: null, trainingFocus: 'Balanced',
        draftYear: (lg.seasonYear - 3), draftPick: 15, scoutLevel: 5,
        seasonStats: emptyStatsLine(),
        playoffStats: emptyStatsLine(),
        careerStats: [], awards: [], shotLog: [],
      }));
      lg.teams.forEach(t => autoAssignRotation(lg.players.filter(p => p.teamId === t.id)));
      await saveLeague(lg);
      await refreshSaves();
      setLeague(lg);
      setNav('hub');
      notify(`Imported custom roster (${lg.players.length} players)!`);
    } else if (data?.teams && data?.players && data?.schedule) {
      data.id = data.id || `imp_${Date.now()}`;
      await saveLeague(data);
      await refreshSaves();
      setLeague(data);
      setNav('hub');
      notify(`Imported full franchise save!`);
    } else {
      notify('Unrecognized JSON format.');
    }
  };

  // Quick Play Exhibition
  const handleQuickPlay = ({ homeId, awayId, difficulty, quarterMinutes }) => {
    const tempLg = createNewLeague({ userTeamId: homeId, difficulty, quarterMinutes });
    const homeTeam = tempLg.teams.find(t => t.id === homeId);
    const awayTeam = tempLg.teams.find(t => t.id === awayId);
    const session = createGameSession({ game: { id: 'ex', type: 'exhibition' }, homeTeam, awayTeam, allPlayers: tempLg.players });
    setLiveSession({ session, game: null, mode: 'play', userSide: 'home', isExhibition: true, isTutorial: false, difficulty, quarterMinutes, soundOn: true });
  };

  // Interactive Practice Tutorial Mode
  const handleStartTutorial = () => {
    const tempLg = createNewLeague({ userTeamId: 'BOS', difficulty: 'Rookie', quarterMinutes: 12 });
    const homeTeam = tempLg.teams.find(t => t.id === 'BOS');
    const awayTeam = tempLg.teams.find(t => t.id === 'LAL');
    const session = createGameSession({ game: { id: 'tut', type: 'exhibition' }, homeTeam, awayTeam, allPlayers: tempLg.players });
    setLiveSession({ session, game: null, mode: 'play', userSide: 'home', isExhibition: true, isTutorial: true, difficulty: 'Rookie', quarterMinutes: 12, soundOn: true });
  };

  // Launch a Franchise Live or Simcast game
  const launchFranchiseGame = (game, mode = 'play') => {
    if (!league || !game) return;
    const homeTeam = league.teams.find(t => t.id === game.homeId);
    const awayTeam = league.teams.find(t => t.id === game.awayId);
    const session = createGameSession({ game, homeTeam, awayTeam, allPlayers: league.players });
    const userSide = game.homeId === league.userTeamId ? 'home' : game.awayId === league.userTeamId ? 'away' : 'spectate';
    setLiveSession({
      session,
      game,
      mode,
      userSide,
      isExhibition: false,
      difficulty: league.settings.difficulty,
      quarterMinutes: league.settings.quarterMinutes,
      soundOn: league.settings.soundOn,
    });
  };

  const handleFinishLiveGame = (finishedSession) => {
    if (liveSession && !liveSession.isExhibition && liveSession.game) {
      mutateLeague((lg) => {
        commitGameResult(lg, liveSession.game, finishedSession);
        // Advance day if that game was on current day or past
        const remainingToday = lg.schedule.some(g => g.type === 'regular' && !g.played && g.day === lg.currentDay);
        if (!remainingToday) {
          const otherToday = lg.schedule.filter(g => g.type === 'regular' && !g.played && g.day === lg.currentDay);
          otherToday.forEach(og => {
            const ht = lg.teams.find(t => t.id === og.homeId);
            const at = lg.teams.find(t => t.id === og.awayId);
            commitGameResult(lg, og, simulateGameInstant({ game: og, homeTeam: ht, awayTeam: at, allPlayers: lg.players }));
          });
        }
        // Keep currentDay synced at least through played game day
        if (liveSession.game.day >= lg.currentDay) {
          lg.currentDay = liveSession.game.day + 1;
        }
        const anyLeft = lg.schedule.some(g => g.type === 'regular' && !g.played);
        if (!anyLeft && lg.phase === 'regular') {
          simToEndOfRegular(lg);
        }
      });
      notify(`Final: ${finishedSession.awayTeam.abbr} ${finishedSession.awayScore} — ${finishedSession.homeTeam.abbr} ${finishedSession.homeScore}`);
    }
    setLiveSession(null);
  };

  const handleQuickSimGame = (game) => {
    if (!league || !game) return;
    mutateLeague((lg) => {
      const target = lg.schedule.find(g => g.id === game.id);
      if (!target || target.played) return;
      const ht = lg.teams.find(t => t.id === target.homeId);
      const at = lg.teams.find(t => t.id === target.awayId);
      const sess = simulateGameInstant({ game: target, homeTeam: ht, awayTeam: at, allPlayers: lg.players });
      commitGameResult(lg, target, sess);
      // Sim all other league games on the same day so standings stay even
      const sameDay = lg.schedule.filter(g => g.type === 'regular' && !g.played && g.day <= target.day);
      sameDay.forEach(og => {
        const h2 = lg.teams.find(t => t.id === og.homeId);
        const a2 = lg.teams.find(t => t.id === og.awayId);
        commitGameResult(lg, og, simulateGameInstant({ game: og, homeTeam: h2, awayTeam: a2, allPlayers: lg.players }));
      });
      lg.currentDay = Math.max(lg.currentDay, target.day + 1);
      if (!lg.schedule.some(g => g.type === 'regular' && !g.played) && lg.phase === 'regular') {
        simToEndOfRegular(lg);
      }
      setSelectedGame(target);
    });
  };

  // Show Live Court / Simcast fullscreen
  if (liveSession) {
    return (
      <LiveGameView
        session={liveSession.session}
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
      />
    );
  }

  // Show Title / Landing Screen
  if (!league) {
    return (
      <LandingView
        saves={saves}
        onStartNew={handleStartNew}
        onLoadSave={handleLoadSave}
        onDeleteSave={handleDeleteSave}
        onQuickPlay={handleQuickPlay}
        onStartTutorial={handleStartTutorial}
        onImportLeague={handleImport}
      />
    );
  }

  const userTeam = league.teams.find(t => t.id === league.userTeamId);
  const nextGame = getNextUserGame(league);
  const isOffseason = ['awards', 'lottery', 'draft', 'freeagency'].includes(league.phase);

  const navItems = [
    { id: 'hub', label: 'Front Office', icon: LayoutDashboard },
    { id: 'roster', label: 'Roster & Cap', icon: Users },
    { id: 'gameplan', label: 'Coaching & AI', icon: Sliders },
    { id: 'standings', label: 'Schedule & Playoffs', icon: Calendar },
    { id: 'analytics', label: 'Stats & Analytics', icon: BarChart3 },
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
          <div className="team-chip">
            <TeamSwatch team={userTeam} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userTeam.name}</div>
              <div className="tabular" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {userTeam.record.wins}-{userTeam.record.losses} · Day {league.currentDay}
              </div>
            </div>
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
              <span>{league.seasonYear} · Day {league.currentDay}</span>
            </div>
          </div>
          <div className="topbar-right">
            {league.phase === 'regular' && nextGame && (
              <>
                <button className="btn btn-sm btn-primary" onClick={() => launchFranchiseGame(nextGame, 'play')}>
                  <Gamepad2 size={13} /> Play Next
                </button>
                <button className="btn btn-sm" onClick={() => { mutateLeague(lg => simDays(lg, 7, false)); notify('Simulated 1 week.'); }}>
                  <FastForward size={13} /> Sim Week
                </button>
              </>
            )}
          </div>
        </header>

        <main className="page-body">
          <FranchiseErrorBoundary
            resetKey={`${nav}_${selectedPlayer?.id || ''}_${selectedGame?.id || ''}`}
            onRecover={() => { setSelectedPlayer(null); setSelectedGame(null); setNav('hub'); }}
          >
          {nav === 'hub' && (
            <FrontOfficeHub
              league={league}
              onPlayGame={(g) => launchFranchiseGame(g, 'play')}
              onSimcastGame={(g) => launchFranchiseGame(g, 'simcast')}
              onQuickSimGame={handleQuickSimGame}
              onSimDays={(n, stop) => { mutateLeague(lg => simDays(lg, n, stop)); notify(`Simulated ${n} day${n > 1 ? 's' : ''}.`); }}
              onSimToDeadline={() => {
                const days = Math.max(1, TRADE_DEADLINE_DAY - league.currentDay);
                mutateLeague(lg => simDays(lg, days, false));
                notify('Advanced to Trade Deadline!');
              }}
              onSimToEndRegular={() => { mutateLeague(lg => simToEndOfRegular(lg)); notify('Regular season complete! Play-In Tournament set.'); setNav('standings'); }}
              onApplyAdaptiveRec={(rec) => {
                mutateLeague(lg => {
                  const t = lg.teams.find(x => x.id === lg.userTeamId);
                  Object.assign(t.gameplan, rec);
                });
                notify('Applied Adaptive AI gameplan adjustments!');
              }}
              onOpenBoxScore={(g) => setSelectedGame(g)}
              onOpenPlayer={(p) => setSelectedPlayer(p)}
              onNavigate={(dest) => setNav(dest)}
            />
          )}

          {nav === 'roster' && (
            <RosterView
              league={league}
              onOpenPlayer={(p) => setSelectedPlayer(p)}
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
              onAutoBalance={() => {
                mutateLeague(lg => autoAssignRotation(lg.players.filter(p => p.teamId === lg.userTeamId)));
                notify('Rotation auto-balanced to 240 minutes.');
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
                  Object.assign(t.gameplan, patch);
                }, false);
              }}
            />
          )}

          {nav === 'standings' && (
            <ScheduleStandingsView
              league={league}
              onOpenBoxScore={(g) => setSelectedGame(g)}
              onPlayGame={(g) => launchFranchiseGame(g, 'play')}
              onSimPlayIn={() => { mutateLeague(lg => simPlayInRound(lg)); notify('Play-In complete! Playoffs bracket locked.'); }}
              onSimPlayoffRound={() => { mutateLeague(lg => simPlayoffRound(lg)); notify('Playoff round simulated.'); }}
              onSimAllPlayoffs={() => { mutateLeague(lg => simEntirePlayoffs(lg)); notify('Champion crowned! Awards Ceremony ready.'); setNav('offseason'); }}
              onSimSeriesGame={(sid) => {
                mutateLeague(lg => {
                  const g = simPlayoffGameInSeries(lg, sid);
                  if (g) setSelectedGame(g);
                });
              }}
            />
          )}

          {nav === 'analytics' && (
            <AnalyticsView league={league} onOpenPlayer={(p) => setSelectedPlayer(p)} />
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
              onImportRosterOrSave={handleImport}
              onReturnToTitle={() => { setLeague(null); refreshSaves(); }}
              onNotify={notify}
            />
          )}
          </FranchiseErrorBoundary>
        </main>
      </div>

      {/* Global Player Modal */}
      {selectedPlayer && (
        <FranchiseErrorBoundary
          resetKey={`player_${selectedPlayer.id}`}
          onRecover={() => setSelectedPlayer(null)}
        >
          <PlayerModal
            player={league.players.find(p => p.id === selectedPlayer.id) || selectedPlayer}
            league={league}
            onClose={() => setSelectedPlayer(null)}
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
