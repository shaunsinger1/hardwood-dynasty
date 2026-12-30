import React, { useState, useRef } from 'react';
import { Play, Trophy, Upload, Trash2, ArrowRight, Gamepad2 } from 'lucide-react';
import arenaHero from '../assets/arena_hero.jpg';
import { TEAM_TEMPLATES } from '../game/constants.js';
import { TeamSwatch } from './Shared.jsx';
import { importJSONFile } from '../game/storage.js';

export function LandingView({ saves = [], onStartNew, onLoadSave, onDeleteSave, onQuickPlay, onImportLeague }) {
  const [mode, setMode] = useState('home'); // 'home' | 'new' | 'quick'
  const [selectedTeam, setSelectedTeam] = useState('BOS');
  const [oppTeam, setOppTeam] = useState('LAL');
  const [difficulty, setDifficulty] = useState('Pro');
  const [quarterMinutes, setQuarterMinutes] = useState(12);
  const [confFilter, setConfFilter] = useState('All');
  const fileRef = useRef(null);

  const visibleTeams = TEAM_TEMPLATES.filter(t => confFilter === 'All' || t.conf === confFilter);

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

  return (
    <div className="landing-screen">
      <img src={arenaHero} alt="" className="landing-bg" />
      <div className="landing-vignette" />

      {/* Top minimal bar */}
      <header className="landing-content row-between" style={{ paddingBottom: 0 }}>
        <div className="row" style={{ gap: 10 }}>
          <div className="brand-mark">HD</div>
          <div>
            <div className="brand-title">Hardwood Dynasty</div>
            <div className="brand-sub">Pro Basketball · 30 Franchises · Live 5v5</div>
          </div>
        </div>
        <div className="row">
          <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} />
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload size={13} /> Import Roster / Save
          </button>
          {mode !== 'home' && (
            <button className="btn btn-sm btn-ghost" onClick={() => setMode('home')}>Back</button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="landing-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {mode === 'home' && (
          <div className="grid-asymmetric" style={{ alignItems: 'end', gap: 36 }}>
            <div className="stack-lg">
              <div>
                <h1 className="hero-title">
                  Own The<br />
                  <span style={{ color: 'var(--accent-gold)' }}>Hardwood.</span>
                </h1>
                <p style={{ maxWidth: 540, marginTop: 18, fontSize: 16, lineHeight: 1.55, color: 'rgba(243,241,237,0.82)' }}>
                  Take the floor in responsive real-time 5v5 action—or run a 30-team pro franchise with adaptable AI coaching,
                  Four Factors analytics, shot charts, draft lottery, scouting, trades, and salary cap free agency.
                </p>
              </div>

              <div className="row-wrap" style={{ gap: 12 }}>
                <button className="btn btn-primary btn-lg" onClick={() => setMode('new')}>
                  <Trophy size={16} /> Start Franchise
                </button>
                <button className="btn btn-lg" onClick={() => setMode('quick')}>
                  <Gamepad2 size={16} /> Quick Play 5v5
                </button>
                {saves.length > 0 && (
                  <button className="btn btn-lg btn-win" onClick={() => onLoadSave(saves[0].id)}>
                    <Play size={16} /> Continue ({saves[0].userTeamId} · {saves[0].seasonYear})
                  </button>
                )}
              </div>

              <div className="row-wrap" style={{ gap: 22, paddingTop: 10, color: 'rgba(243,241,237,0.6)', fontSize: 12.5 }}>
                <span>30 Fictional Franchises</span>
                <span>82-Game Season &amp; Playoffs</span>
                <span>Adaptive AI &amp; Shot Charts</span>
                <span>IndexedDB Auto-Save</span>
              </div>
            </div>

            {saves.length > 0 && (
              <div className="panel panel-pad stack-sm" style={{ background: 'rgba(18,22,28,0.86)', backdropFilter: 'blur(12px)' }}>
                <div className="eyebrow">Saved Dynasties</div>
                {saves.slice(0, 4).map(s => {
                  const t = TEAM_TEMPLATES.find(x => x.id === s.userTeamId);
                  return (
                    <div key={s.id} className="row-between" style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(255,250,240,0.035)', border: '1px solid var(--border-subtle)' }}>
                      <div className="row" style={{ gap: 10, cursor: 'pointer', flex: 1 }} onClick={() => onLoadSave(s.id)}>
                        <TeamSwatch team={t} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{t ? `${t.city} ${t.name}` : s.name}</div>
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
                <h2 className="font-display" style={{ fontSize: 32, fontWeight: 800, textTransform: 'uppercase' }}>Select Your Franchise</h2>
                <p className="text-secondary" style={{ fontSize: 13 }}>Every team has its own market size, arena, coach ratings, cap situation, and championship window.</p>
              </div>
              <div className="seg-tabs">
                {['All', 'East', 'West'].map(c => (
                  <button key={c} className={`seg-tab ${confFilter === c ? 'active' : ''}`} onClick={() => setConfFilter(c)}>{c}</button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 10, maxHeight: 410, overflowY: 'auto', paddingRight: 4 }}>
              {visibleTeams.map(t => {
                const active = selectedTeam === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTeam(t.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', textAlign: 'left',
                      borderRadius: 10, cursor: 'pointer',
                      background: active ? 'var(--accent-gold-soft)' : 'rgba(255,250,240,0.03)',
                      border: active ? '1px solid rgba(229,163,67,0.6)' : '1px solid var(--border-subtle)',
                    }}
                  >
                    <TeamSwatch team={t} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{t.city}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{t.name} · <span style={{ textTransform: 'capitalize' }}>{t.tier}</span></div>
                    </div>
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
              <button className="btn btn-primary btn-lg" onClick={() => onStartNew({ userTeamId: selectedTeam, difficulty, quarterMinutes })}>
                <Trophy size={16} /> Launch {selectedTeam} Dynasty
              </button>
            </div>
          </div>
        )}

        {mode === 'quick' && (
          <div className="panel panel-pad stack-md" style={{ maxWidth: 720, margin: '0 auto', width: '100%', background: 'rgba(18,22,28,0.92)', backdropFilter: 'blur(16px)' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: 32, fontWeight: 800, textTransform: 'uppercase' }}>Exhibition Tip-Off</h2>
              <p className="text-secondary" style={{ fontSize: 13 }}>Jump straight into a playable 5v5 game on the hardwood.</p>
            </div>
            <div className="grid-2">
              <div className="stack-sm">
                <span className="eyebrow">Your Team (Home)</span>
                <select className="select" value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)}>
                  {TEAM_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.city} {t.name} ({t.abbr})</option>)}
                </select>
              </div>
              <div className="stack-sm">
                <span className="eyebrow">Opponent (Away)</span>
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
              <span className="text-muted" style={{ fontSize: 12 }}>Controls: WASD move · Space shoot · E pass · Q screen · F steal/cross</span>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => onQuickPlay({ homeId: selectedTeam, awayId: oppTeam === selectedTeam ? (selectedTeam === 'BOS' ? 'LAL' : 'BOS') : oppTeam, difficulty, quarterMinutes })}
              >
                <Gamepad2 size={16} /> Tip Off Now
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="landing-content row-between" style={{ paddingTop: 0, fontSize: 11.5, color: 'rgba(243,241,237,0.45)' }}>
        <span>Hardwood Dynasty — Local browser simulation &amp; canvas engine</span>
        <span>All teams &amp; players are procedurally generated fictional franchises</span>
      </footer>
    </div>
  );
}
