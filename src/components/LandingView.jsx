import React, { useState, useRef } from 'react';
import { Play, Trophy, Upload, Trash2, ArrowRight, Gamepad2, BookOpen, GraduationCap, ArrowLeft, Shuffle, Activity, Eye } from 'lucide-react';
import arenaHero from '../assets/arena_hero.jpg';
import { TEAM_TEMPLATES } from '../game/constants.js';
import { TeamSwatch } from './Shared.jsx';
import { ControlsGuideModal } from './ControlsGuideModal.jsx';
import { importJSONFile } from '../game/storage.js';
import { useBackHandler } from '../game/backNavigation.js';

function pickRandomTeam(pool, excludeIds = []) {
  const excluded = new Set(excludeIds);
  const filtered = pool.filter(t => !excluded.has(t.id));
  const candidates = filtered.length > 0 ? filtered : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function LandingView({ saves = [], onStartNew, onLoadSave, onDeleteSave, onQuickPlay, onStartTutorial, onOpenPhysicsLab, onImportLeague }) {
  const [mode, setMode] = useState('home'); // 'home' | 'new' | 'quick'
  const [showControls, setShowControls] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState('BOS');
  const [selectedTeams, setSelectedTeams] = useState(['BOS']);
  const [oppTeam, setOppTeam] = useState('LAL');
  const [controlSide, setControlSide] = useState('home'); // 'home' | 'away' | 'spectate'
  const [difficulty, setDifficulty] = useState('Pro');
  const [quarterMinutes, setQuarterMinutes] = useState(12);
  const [confFilter, setConfFilter] = useState('All');
  const fileRef = useRef(null);

  useBackHandler(mode !== 'home', () => { setMode('home'); return true; }, 220);

  const visibleTeams = TEAM_TEMPLATES.filter(t => confFilter === 'All' || t.conf === confFilter);

  const randomizeFranchiseTeam = () => {
    const picked = pickRandomTeam(visibleTeams, selectedTeams);
    if (picked) setSelectedTeams([picked.id]);
  };

  const randomizeHomeTeam = () => {
    const picked = pickRandomTeam(TEAM_TEMPLATES, [selectedTeam, oppTeam]);
    if (picked) setSelectedTeam(picked.id);
  };

  const randomizeAwayTeam = () => {
    const picked = pickRandomTeam(TEAM_TEMPLATES, [oppTeam, selectedTeam]);
    if (picked) setOppTeam(picked.id);
  };

  const toggleFranchiseTeam = (teamId) => {
    setSelectedTeams(prev => {
      if (prev.includes(teamId)) {
        if (prev.length <= 1) return prev;
        return prev.filter(id => id !== teamId);
      }
      return [...prev, teamId];
    });
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await importJSONFile(file);
      onImportLeague(data);
    } catch {
      alert('Could not parse JSON file. Make sure it is a valid Hardwood Dynasty save or roster file.');
    }
    e.target.value = '';
  };

  const formatSaveTeams = (s) => {
    const ids = Array.isArray(s.userTeamIds) && s.userTeamIds.length ? s.userTeamIds : [s.userTeamId];
    return ids.join(' + ');
  };

  return (
    <div className="landing-screen">
      <img src={arenaHero} alt="" className="landing-bg" />
      <div className="landing-vignette" />
      <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} />

      {/* Top branding strip — purely visual, zero clickable buttons at the top of the screen */}
      <header className="landing-content row-between" style={{ paddingBottom: 0, pointerEvents: 'none' }}>
        <div className="row" style={{ gap: 10 }}>
          <div className="brand-mark">HD</div>
          <div>
            <div className="brand-title">Hardwood Dynasty</div>
            <div className="brand-sub">Pro Basketball · Spacing, Gravity &amp; 5v5 Simulation</div>
          </div>
        </div>
        <div className="text-muted font-mono" style={{ fontSize: 11, letterSpacing: 1 }}>
          SEASON 2026–27
        </div>
      </header>

      {/* Main Content */}
      <main className="landing-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {mode === 'home' && (
          <div className="grid-asymmetric" style={{ alignItems: 'end', gap: 36 }}>
            <div className="stack-lg">
              <div>
                <h1 className="hero-title">
                  Create Space.<br />
                  <span style={{ color: 'var(--accent-gold)' }}>Own The Paint.</span>
                </h1>
                <p style={{ maxWidth: 560, marginTop: 18, fontSize: 16, lineHeight: 1.55, color: 'rgba(243,241,237,0.82)' }}>
                  Play real-time 5v5 basketball built around true floor spacing, shooter gravity, and physicality—or run a 30-team franchise with deep advanced tracking, NBA fouls, and adaptive AI.
                </p>
              </div>

              <div className="row-wrap" style={{ gap: 10 }}>
                <button className="btn btn-primary btn-lg" onClick={() => setMode('new')}>
                  <Trophy size={16} /> Start Franchise
                </button>
                <button className="btn btn-lg" onClick={() => { setControlSide('home'); setMode('quick'); }}>
                  <Gamepad2 size={16} /> Quick Play 5v5
                </button>
                <button className="btn btn-lg" onClick={() => { setControlSide('spectate'); setMode('quick'); }}>
                  <Eye size={16} /> CPU vs CPU
                </button>
                {onStartTutorial && (
                  <button className="btn btn-lg" onClick={onStartTutorial}>
                    <GraduationCap size={16} /> Practice Tutorial
                  </button>
                )}
                {saves.length > 0 && (
                  <button className="btn btn-lg btn-win" onClick={() => onLoadSave(saves[0].id)}>
                    <Play size={16} /> Continue ({formatSaveTeams(saves[0])} · {saves[0].seasonYear})
                  </button>
                )}
              </div>

              <div className="row-wrap" style={{ gap: 10 }}>
                <button className="btn btn-sm" onClick={() => setShowControls(true)}>
                  <BookOpen size={13} /> Controls, Combos &amp; Codes
                </button>
                {onOpenPhysicsLab && (
                  <button className="btn btn-sm" onClick={onOpenPhysicsLab}>
                    <Activity size={13} /> Deflection &amp; Physics Lab
                  </button>
                )}
                <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
                  <Upload size={13} /> Import Roster / Save
                </button>
              </div>

              <div className="row-wrap" style={{ gap: 22, paddingTop: 4, color: 'rgba(243,241,237,0.6)', fontSize: 12.5 }}>
                <span>Spacing &amp; Shooter Gravity</span>
                <span>Multi-Team Franchise Control</span>
                <span>Editable Ratings &amp; Tendencies</span>
              </div>
            </div>

            {saves.length > 0 && (
              <div className="panel panel-pad stack-sm" style={{ background: 'rgba(18,22,28,0.86)', backdropFilter: 'blur(12px)' }}>
                <div className="eyebrow">Saved Dynasties</div>
                {saves.slice(0, 4).map(s => {
                  const t = TEAM_TEMPLATES.find(x => x.id === s.userTeamId);
                  const teamIds = Array.isArray(s.userTeamIds) && s.userTeamIds.length ? s.userTeamIds : [s.userTeamId];
                  return (
                    <div key={s.id} className="row-between" style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(255,250,240,0.035)', border: '1px solid var(--border-subtle)' }}>
                      <div className="row" style={{ gap: 10, cursor: 'pointer', flex: 1 }} onClick={() => onLoadSave(s.id)}>
                        <TeamSwatch team={t} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>
                            {teamIds.length > 1 ? teamIds.join(' & ') : (t ? `${t.city} ${t.name}` : s.name)}
                            {teamIds.length > 1 && <span className="tag tag-gold" style={{ marginLeft: 6, fontSize: 9.5 }}>{teamIds.length} Teams</span>}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {s.seasonYear} · {s.phase.toUpperCase()} · Day {s.currentDay}
                          </div>
                        </div>
                      </div>
                      <div className="row" style={{ gap: 4 }}>
                        <button className="btn btn-sm btn-primary" onClick={() => onLoadSave(s.id)}><ArrowRight size={13} /></button>
                        <button className="btn btn-sm btn-ghost" onClick={() => onDeleteSave(s.id)} title="Delete save"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {mode === 'new' && (
          <div className="panel panel-pad stack-md" style={{ background: 'rgba(18,22,28,0.92)', backdropFilter: 'blur(16px)' }}>
            <div className="row-between row-wrap">
              <div>
                <h2 className="font-display" style={{ fontSize: 32, fontWeight: 800, textTransform: 'uppercase' }}>Select Your Franchise{selectedTeams.length > 1 ? 's' : ''}</h2>
                <p className="text-secondary" style={{ fontSize: 13 }}>
                  Click one team—or click multiple teams to run 2+ franchises at once and toggle between them anytime.
                </p>
              </div>
              <div className="row-wrap" style={{ gap: 10 }}>
                <div className="seg-tabs">
                  {['All', 'East', 'West'].map(c => (
                    <button key={c} className={`seg-tab ${confFilter === c ? 'active' : ''}`} onClick={() => setConfFilter(c)}>{c}</button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={randomizeFranchiseTeam}
                  title={`Pick a random ${confFilter === 'All' ? '' : `${confFilter} `}team for your franchise`}
                >
                  <Shuffle size={13} /> Random Team
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => setMode('home')}><ArrowLeft size={13} /> Back</button>
              </div>
            </div>

            <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
              <span className="eyebrow">Controlled ({selectedTeams.length}):</span>
              {selectedTeams.map((tid, idx) => {
                const t = TEAM_TEMPLATES.find(x => x.id === tid);
                return (
                  <span
                    key={tid}
                    className="tag tag-gold"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', cursor: selectedTeams.length > 1 ? 'pointer' : 'default' }}
                    onClick={() => selectedTeams.length > 1 && toggleFranchiseTeam(tid)}
                    title={selectedTeams.length > 1 ? 'Click to remove team' : 'Primary team'}
                  >
                    <TeamSwatch team={t} size="sm" />
                    <strong>{tid}</strong>{idx === 0 ? ' (Primary)' : ''} {selectedTeams.length > 1 ? '×' : ''}
                  </span>
                );
              })}
              <span className="text-muted" style={{ fontSize: 11.5 }}>
                (You can also add or remove teams anytime during your franchise)
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 10, maxHeight: 370, overflowY: 'auto', paddingRight: 4 }}>
              {visibleTeams.map(t => {
                const idx = selectedTeams.indexOf(t.id);
                const active = idx >= 0;
                return (
                  <button
                    key={t.id}
                    onClick={() => toggleFranchiseTeam(t.id)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', textAlign: 'left',
                      borderRadius: 10, cursor: 'pointer',
                      background: active ? 'var(--accent-gold-soft)' : 'rgba(255,250,240,0.03)',
                      border: active ? '1px solid rgba(229,163,67,0.7)' : '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="row" style={{ gap: 10, minWidth: 0 }}>
                      <TeamSwatch team={t} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{t.city}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{t.name} · <span style={{ textTransform: 'capitalize' }}>{t.tier}</span></div>
                      </div>
                    </div>
                    {active && (
                      <span className="tag tag-gold" style={{ fontSize: 9.5, flexShrink: 0 }}>#{idx + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="row-between row-wrap" style={{ paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="row-wrap" style={{ gap: 18 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="eyebrow">Difficulty</span>
                  <select className="select" value={difficulty} onChange={e => setDifficulty(e.target.value)}>
                    <option value="Rookie">Rookie</option>
                    <option value="Pro">Pro</option>
                    <option value="All-Star">All-Star</option>
                    <option value="Hall of Fame">Hall of Fame</option>
                  </select>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="eyebrow">Live QTR Length</span>
                  <select className="select" value={quarterMinutes} onChange={e => setQuarterMinutes(Number(e.target.value))}>
                    <option value={2}>2 Min (Fast)</option>
                    <option value={4}>4 Min (Balanced)</option>
                    <option value={6}>6 Min (Deep)</option>
                    <option value={12}>12 Min (Full NBA)</option>
                  </select>
                </div>
              </div>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => onStartNew({ userTeamId: selectedTeams[0], userTeamIds: selectedTeams, difficulty, quarterMinutes })}
              >
                <Trophy size={16} /> Launch {selectedTeams.join(' + ')} Dynasty
              </button>
            </div>
          </div>
        )}

        {mode === 'quick' && (
          <div className="panel panel-pad stack-md" style={{ maxWidth: 720, margin: '0 auto', width: '100%', background: 'rgba(18,22,28,0.92)', backdropFilter: 'blur(16px)' }}>
            <div className="row-between">
              <div>
                <h2 className="font-display" style={{ fontSize: 32, fontWeight: 800, textTransform: 'uppercase' }}>
                  {controlSide === 'spectate' ? 'CPU vs CPU Broadcast' : 'Exhibition Tip-Off'}
                </h2>
                <p className="text-secondary" style={{ fontSize: 13 }}>
                  {controlSide === 'spectate'
                    ? 'Watch two full NBA AI teams battle with real plays, Pick & Roll, dribble moves, and live defensive schemes.'
                    : 'Jump straight into a playable 5v5 game on the hardwood.'}
                </p>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => setMode('home')}><ArrowLeft size={13} /> Back</button>
            </div>

            {/* Control Mode Selector */}
            <div className="stack-sm">
              <span className="eyebrow">Control Mode</span>
              <div className="seg-tabs" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`seg-tab ${controlSide === 'home' ? 'active' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                  onClick={() => setControlSide('home')}
                >
                  <Gamepad2 size={13} /> Play Home ({selectedTeam})
                </button>
                <button
                  type="button"
                  className={`seg-tab ${controlSide === 'away' ? 'active' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                  onClick={() => setControlSide('away')}
                >
                  <Gamepad2 size={13} /> Play Away ({oppTeam})
                </button>
                <button
                  type="button"
                  className={`seg-tab ${controlSide === 'spectate' ? 'active' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                  onClick={() => setControlSide('spectate')}
                >
                  <Eye size={13} /> CPU vs CPU (Watch)
                </button>
              </div>
            </div>

            <div className="grid-2">
              <div className="stack-sm">
                <div className="row-between" style={{ gap: 8 }}>
                  <span className="eyebrow">{controlSide === 'home' ? 'Your Team (Home)' : 'Home Team'}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={randomizeHomeTeam}
                    title="Pick a random Home team"
                  >
                    <Shuffle size={11} /> Random
                  </button>
                </div>
                <select className="select" value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)}>
                  {TEAM_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.city} {t.name} ({t.abbr})</option>)}
                </select>
              </div>
              <div className="stack-sm">
                <div className="row-between" style={{ gap: 8 }}>
                  <span className="eyebrow">{controlSide === 'away' ? 'Your Team (Away)' : 'Away Team'}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={randomizeAwayTeam}
                    title="Pick a random Away team"
                  >
                    <Shuffle size={11} /> Random
                  </button>
                </div>
                <select className="select" value={oppTeam} onChange={e => setOppTeam(e.target.value)}>
                  {TEAM_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.city} {t.name} ({t.abbr})</option>)}
                </select>
              </div>
              <div className="stack-sm">
                <span className="eyebrow">Difficulty</span>
                <select className="select" value={difficulty} onChange={e => setDifficulty(e.target.value)}>
                  <option value="Rookie">Rookie</option>
                  <option value="Pro">Pro</option>
                  <option value="All-Star">All-Star</option>
                  <option value="Hall of Fame">Hall of Fame</option>
                </select>
              </div>
              <div className="stack-sm">
                <span className="eyebrow">Quarter Length</span>
                <select className="select" value={quarterMinutes} onChange={e => setQuarterMinutes(Number(e.target.value))}>
                  <option value={2}>2 Minutes</option>
                  <option value={4}>4 Minutes</option>
                  <option value={6}>6 Minutes</option>
                  <option value={12}>12 Minutes (Full NBA)</option>
                </select>
              </div>
            </div>
            <div className="row-between" style={{ paddingTop: 10 }}>
              <span className="text-muted" style={{ fontSize: 12 }}>
                {controlSide === 'spectate'
                  ? 'Watch at 1x / 1.5x / 2x speed, cycle cameras, or jump into either team anytime.'
                  : 'Controls: WASD move · Space shoot · E pass · Q screen · F steal/cross'}
              </span>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => onQuickPlay({
                  homeId: selectedTeam,
                  awayId: oppTeam === selectedTeam ? (selectedTeam === 'BOS' ? 'LAL' : 'BOS') : oppTeam,
                  difficulty,
                  quarterMinutes,
                  userSide: controlSide,
                })}
              >
                {controlSide === 'spectate' ? <><Eye size={16} /> Watch CPU vs CPU</> : <><Gamepad2 size={16} /> Tip Off Now</>}
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="landing-content row-between" style={{ paddingTop: 0, fontSize: 11.5, color: 'rgba(243,241,237,0.45)' }}>
        <span>Hardwood Dynasty — Local browser simulation &amp; canvas engine</span>
        <span>All teams &amp; players are procedurally generated fictional franchises</span>
      </footer>
      {showControls && (
        <ControlsGuideModal
          onClose={() => setShowControls(false)}
          onStartTutorial={onStartTutorial}
        />
      )}
    </div>
  );
}
