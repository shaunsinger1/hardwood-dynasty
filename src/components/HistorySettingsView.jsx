import React, { useRef } from 'react';
import { Trophy, Download, Upload, Save, Keyboard, RotateCcw, Users } from 'lucide-react';
import { exportLeagueJSON, exportRosterJSON, importJSONFile } from '../game/storage.js';
import { getUserTeamIds } from '../game/franchiseEngine.js';
import { TeamSwatch } from './Shared.jsx';
import { ControllerSettingsPanel } from './ControllerSettingsPanel.jsx';
import { getTouchControlsMode, setTouchControlsMode } from './TouchControlsOverlay.jsx';

export function HistorySettingsView({
  league,
  onSaveNow,
  onUpdateSettings,
  onSwitchTeam,
  onToggleControlledTeam,
  onImportRosterOrSave,
  onReturnToTitle,
  onNotify,
}) {
  const fileRef = useRef(null);
  const champsBoard = [...league.teams].filter(t => (t.championships || 0) > 0).sort((a, b) => b.championships - a.championships);
  const controlledIds = getUserTeamIds(league);

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await importJSONFile(file);
      onImportRosterOrSave(data);
    } catch {
      onNotify('Invalid JSON file.');
    }
    e.target.value = '';
  };

  const getPlayerName = id => league.players.find(p => p.id === id)?.name || '—';
  const getTeam = id => league.teams.find(t => t.id === id);

  return (
    <div className="stack-lg">
      {/* Multi-Team Franchise Control */}
      <div className="panel panel-pad stack-md">
        <div className="row-between row-wrap">
          <div>
            <div className="panel-title"><Users size={16} className="text-gold" /> Controlled Franchises ({controlledIds.length})</div>
            <div className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
              Control multiple teams in the same franchise. Click a team below to add/remove user control, or click an active pill in the top bar to switch anytime.
            </div>
          </div>
          <div className="row-wrap" style={{ gap: 6 }}>
            {controlledIds.map(id => {
              const t = getTeam(id);
              const isActive = league.userTeamId === id;
              return (
                <button
                  key={id}
                  className={`btn btn-sm ${isActive ? 'btn-primary' : ''}`}
                  onClick={() => onSwitchTeam?.(id)}
                  title={isActive ? 'Currently active team' : `Switch active control to ${id}`}
                >
                  <TeamSwatch team={t} size="sm" />
                  <span>{id}</span>
                  {isActive && <span style={{ fontSize: 9.5, opacity: 0.9 }}>ACTIVE</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, maxHeight: 220, overflowY: 'auto', paddingRight: 4 }}>
          {league.teams.map(t => {
            const isCtrl = controlledIds.includes(t.id);
            const isAct = league.userTeamId === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onToggleControlledTeam?.(t.id)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
                  padding: '6px 9px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                  background: isAct ? 'var(--accent-gold-soft)' : isCtrl ? 'rgba(66,184,131,0.12)' : 'rgba(255,250,240,0.025)',
                  border: isAct ? '1px solid rgba(229,163,67,0.7)' : isCtrl ? '1px solid rgba(66,184,131,0.5)' : '1px solid var(--border-subtle)',
                }}
              >
                <div className="row" style={{ gap: 6, minWidth: 0 }}>
                  <TeamSwatch team={t} size="sm" />
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.abbr} {t.record.wins}-{t.record.losses}
                  </span>
                </div>
                <span className={`tag ${isCtrl ? 'tag-win' : ''}`} style={{ fontSize: 9, padding: '1px 5px' }}>
                  {isCtrl ? 'USER' : 'AI'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* League History */}
      <div className="grid-asymmetric">
        <div className="panel">
          <div className="panel-header"><div className="panel-title"><Trophy size={16} className="text-gold" /> Championship Timeline</div></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Year</th><th>Champion</th><th>Runner-Up</th><th>Finals MVP</th><th>MVP</th><th>ROY</th></tr></thead>
              <tbody>
                {league.history?.length ? league.history.map(h => (
                  <tr key={h.year}>
                    <td className="font-mono">{h.year}</td>
                    <td><div className="row" style={{ gap: 6 }}><TeamSwatch team={getTeam(h.championId)} size="sm" /><strong>{h.championId}</strong></div></td>
                    <td className="text-secondary">{h.runnerUpId}</td>
                    <td>{getPlayerName(h.finalsMvpId)}</td>
                    <td className="text-gold">{getPlayerName(h.mvpId)}</td>
                    <td className="text-secondary">{getPlayerName(h.royId)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="text-center text-muted" style={{ padding: 24 }}>Complete your first season to start the dynasty ledger.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel panel-pad stack-sm">
          <div className="panel-title">Franchise Titles</div>
          {champsBoard.length === 0 ? <div className="text-muted" style={{ fontSize: 12.5 }}>No championships won in this save yet.</div> : champsBoard.map(t => (
            <div key={t.id} className="row-between" style={{ padding: '7px 0', borderBottom: '1px solid var(--border-subtle)' }}>
              <div className="row" style={{ gap: 8 }}><TeamSwatch team={t} size="sm" /><span>{t.city} {t.name}</span></div>
              <span className="font-display text-gold" style={{ fontSize: 22, fontWeight: 800 }}>{t.championships}×</span>
            </div>
          ))}
        </div>
      </div>

      {/* Settings & Persistence */}
      <div className="grid-2">
        <div className="panel panel-pad stack-md">
          <div className="panel-title">Gameplay Settings</div>
          <div className="row-between">
            <span className="text-secondary">Difficulty</span>
            <select className="select" value={league.settings.difficulty} onChange={e => onUpdateSettings({ difficulty: e.target.value })}>
              <option value="Rookie">Rookie</option>
              <option value="Pro">Pro</option>
              <option value="All-Star">All-Star</option>
              <option value="Hall of Fame">Hall of Fame</option>
            </select>
          </div>
          <div className="row-between">
            <span className="text-secondary">Live Quarter Length</span>
            <select className="select" value={league.settings.quarterMinutes} onChange={e => onUpdateSettings({ quarterMinutes: Number(e.target.value) })}>
              <option value={2}>2 Min (Fast)</option>
              <option value={4}>4 Min (Balanced)</option>
              <option value={6}>6 Min (Deep)</option>
              <option value={12}>12 Min (Full NBA)</option>
            </select>
          </div>
          <div className="row-between">
            <span className="text-secondary">Injury Frequency</span>
            <select
              className="select"
              value={league.settings.injuryFrequency || 'real'}
              onChange={e => {
                onUpdateSettings({ injuryFrequency: e.target.value });
                onNotify(`Injury frequency: ${e.target.value.toUpperCase()}`);
              }}
            >
              <option value="off">Off (No Injuries)</option>
              <option value="low">Low (Casual)</option>
              <option value="real">Realistic (NBA)</option>
              <option value="high">High (Injury Chaos)</option>
            </select>
          </div>
          <div className="row-between">
            <span className="text-secondary">Audio Effects</span>
            <button className={`btn btn-sm ${league.settings.soundOn ? 'btn-win' : ''}`} onClick={() => onUpdateSettings({ soundOn: !league.settings.soundOn })}>
              {league.settings.soundOn ? 'Enabled' : 'Muted'}
            </button>
          </div>
          <div className="row-between">
            <span className="text-secondary">Auto-Save (IndexedDB)</span>
            <button className={`btn btn-sm ${league.settings.autoSave ? 'btn-win' : ''}`} onClick={() => onUpdateSettings({ autoSave: !league.settings.autoSave })}>
              {league.settings.autoSave ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="row-between">
            <span className="text-secondary">Touchscreen Controls</span>
            <select
              className="select"
              defaultValue={getTouchControlsMode()}
              onChange={(e) => { setTouchControlsMode(e.target.value); onNotify(`Touchscreen controls: ${e.target.value.toUpperCase()}`); }}
            >
              <option value="auto">Auto (Touch Devices)</option>
              <option value="on">Always On</option>
              <option value="off">Off</option>
            </select>
          </div>
        </div>

        <div className="panel panel-pad stack-md">
          <div className="panel-title">Saves &amp; Custom Roster JSON</div>
          <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} />
          <div className="row-wrap" style={{ gap: 8 }}>
            <button className="btn btn-primary" onClick={onSaveNow}><Save size={14} /> Save Now</button>
            <button className="btn" onClick={() => exportLeagueJSON(league)}><Download size={14} /> Export Full Save</button>
            <button className="btn" onClick={() => exportRosterJSON(league)}><Download size={14} /> Export Roster JSON</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import JSON</button>
            <button className="btn btn-danger" onClick={onReturnToTitle}><RotateCcw size={14} /> Title Screen</button>
          </div>
          <div className="text-muted" style={{ fontSize: 12 }}>
            Last saved: {new Date(league.lastSaved || Date.now()).toLocaleTimeString()} · You can edit exported roster JSON files to create custom historic or fantasy leagues and re-import them anytime.
          </div>
        </div>
      </div>

      {/* Controller Remapping */}
      <ControllerSettingsPanel onNotify={onNotify} />

      {/* Controls Reference */}
      <div className="panel panel-pad stack-sm">
        <div className="panel-title"><Keyboard size={16} className="text-info" /> Live 5v5 Keyboard Controls</div>
        <div className="grid-3" style={{ gap: 10, marginTop: 4, fontSize: 12.5 }}>
          <div><span className="keycap">WASD</span> / <span className="keycap">Arrows</span> — Move player</div>
          <div><span className="keycap">Shift</span> — Sprint turbo burst</div>
          <div><span className="keycap">Space</span> / <span className="keycap">J</span> — Hold &amp; release shot meter / Block</div>
          <div><span className="keycap">E</span> / <span className="keycap">K</span> — Smart directional pass</div>
          <div><span className="keycap">1</span>–<span className="keycap">5</span> — Direct icon pass to slot</div>
          <div><span className="keycap">Q</span> / <span className="keycap">L</span> — Call Pick &amp; Roll screen</div>
          <div><span className="keycap">F</span> / <span className="keycap">X</span> — Steal poke / Crossover</div>
          <div><span className="keycap">Tab</span> — Cycle play / Switch defender</div>
          <div><span className="keycap">P</span> / <span className="keycap">Esc</span> — Pause, subs &amp; tactics</div>
        </div>
      </div>
    </div>
  );
}
