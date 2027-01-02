import React from 'react';
import { Zap, Shield, Flame } from 'lucide-react';
import { OFF_SCHEMES, DEF_SCHEMES } from '../game/constants.js';
import { buildAdaptiveReport, calcTeamDerived, fmtPct, fmtNum } from '../game/analytics.js';
import { computeTeamCulture } from '../game/personalityEngine.js';

export function GameplanView({ league, onUpdateGameplan }) {
  const team = league.teams.find(t => t.id === league.userTeamId);
  const gp = team.gameplan;
  const td = calcTeamDerived(team);
  const roster = league.players.filter(p => p.teamId === team.id);
  const culture = computeTeamCulture(team, roster);
  const schemeFam = Math.round(team.schemeFamiliarity ?? 68);
  const report = buildAdaptiveReport(team, null, roster, []);

  const sliders = [
    { key: 'pace', label: 'Pace & Tempo', lo: 'Grind-It-Out', hi: '7 Seconds or Less', group: 'off' },
    { key: 'threeRate', label: '3-Point Volume', lo: 'Inside Focus', hi: 'Launch Threes', group: 'off' },
    { key: 'ballMovement', label: 'Ball Movement', lo: 'Heavy Isolation', hi: 'Motion Passing', group: 'off' },
    { key: 'rimAttack', label: 'Rim Pressure', lo: 'Jump-Shot Heavy', hi: 'Attack the Paint', group: 'off' },
    { key: 'postFocus', label: 'Post-Up Frequency', lo: 'Perimeter Only', hi: 'Feed the Low Block', group: 'off' },
    { key: 'transitionPush', label: 'Transition Push', lo: 'Protect Paint', hi: 'Leak Out & Run', group: 'off' },
    { key: 'defPressure', label: 'Defensive Pressure', lo: 'Conservative', hi: 'Full-Court Heat', group: 'def' },
    { key: 'helpDefense', label: 'Paint Help / Sag', lo: 'Stay Home (3PT)', hi: 'Pack the Paint', group: 'def' },
    { key: 'switchRate', label: 'Pick & Roll Coverage', lo: 'Drop Coverage', hi: 'Switch Everything', group: 'def' },
    { key: 'benchDepth', label: 'Bench Depth', lo: 'Tight 7-8 Man', hi: 'Deep 10-11 Man', group: 'def' },
  ];

  return (
    <div className="stack-lg">
      {/* Coaching Staff & Adaptive Toggle */}
      <div className="panel panel-pad stack-sm">
        <div className="row-between row-wrap" style={{ gap: 12 }}>
          <div className="row-wrap" style={{ gap: 22 }}>
            <div>
              <div className="eyebrow">Head Coach</div>
              <div className="font-display" style={{ fontSize: 28, fontWeight: 800 }}>{team.coach.name}</div>
            </div>
            <div className="row" style={{ gap: 16 }}>
              <div><span className="eyebrow">OFF</span><div className="font-display text-gold" style={{ fontSize: 24, fontWeight: 800 }}>{team.coach.offRating}</div></div>
              <div><span className="eyebrow">DEF</span><div className="font-display text-info" style={{ fontSize: 24, fontWeight: 800 }}>{team.coach.defRating}</div></div>
              <div><span className="eyebrow">DEV</span><div className="font-display text-win" style={{ fontSize: 24, fontWeight: 800 }}>{team.coach.devRating}</div></div>
              <div><span className="eyebrow">SCHEME FIT</span><div className={`font-display ${schemeFam >= 80 ? 'text-win' : schemeFam < 58 ? 'text-loss' : 'text-gold'}`} style={{ fontSize: 24, fontWeight: 800 }}>{schemeFam}%</div></div>
              <div><span className="eyebrow">BUY-IN</span><div className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>{Math.round(culture.coachStickiness * 100)}%</div></div>
            </div>
          </div>
          <div className="row-wrap" style={{ gap: 8 }}>
            <button
              className={`btn ${gp.forceWeakHand ? 'btn-primary' : ''}`}
              title="Shade ball-handlers & drivers onto their weaker off-hand (strong against one-handed scorers, neutral vs ambidextrous stars)"
              onClick={() => onUpdateGameplan({ forceWeakHand: !gp.forceWeakHand })}
            >
              <Shield size={14} /> Force Weak Hand: {gp.forceWeakHand ? 'ON' : 'OFF'}
            </button>
            <button
              className={`btn ${gp.adaptiveAI ? 'btn-win' : ''}`}
              onClick={() => onUpdateGameplan({ adaptiveAI: !gp.adaptiveAI })}
            >
              <Zap size={14} /> Adaptive In-Game AI: {gp.adaptiveAI ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
        <div className="text-muted" style={{ fontSize: 11.5 }}>
          Roster Basketball IQ &amp; Coachability govern how fast your team masters new schemes ({Math.round(culture.schemeLearningRate * 100)}% learning speed) and how strongly coaching sticks.
        </div>
      </div>

      {/* Scheme Presets */}
      <div className="grid-2">
        <div className="panel panel-pad stack-sm">
          <div className="panel-title"><Flame size={15} className="text-gold" /> Offensive System</div>
          <div className="grid-2" style={{ gap: 8, marginTop: 4 }}>
            {Object.keys(OFF_SCHEMES).map(name => (
              <button
                key={name}
                className={`btn ${gp.offScheme === name ? 'btn-primary' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => onUpdateGameplan({ offScheme: name, ...OFF_SCHEMES[name] })}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="panel panel-pad stack-sm">
          <div className="panel-title"><Shield size={15} className="text-info" /> Defensive System</div>
          <div className="grid-2" style={{ gap: 8, marginTop: 4 }}>
            {Object.keys(DEF_SCHEMES).map(name => (
              <button
                key={name}
                className={`btn ${gp.defScheme === name ? 'btn-primary' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => onUpdateGameplan({ defScheme: name, ...DEF_SCHEMES[name] })}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Granular Sliders */}
      <div className="grid-2">
        <div className="panel panel-pad stack-md">
          <div className="panel-title">Offensive Sliders</div>
          {sliders.filter(s => s.group === 'off').map(s => (
            <div key={s.key} className="stack-sm" style={{ gap: 4 }}>
              <div className="row-between">
                <span style={{ fontWeight: 600, fontSize: 13 }}>{s.label}</span>
                <span className="font-mono text-gold">{gp[s.key]}</span>
              </div>
              <input
                type="range" className="slider" min={10} max={95}
                value={gp[s.key]}
                onChange={e => onUpdateGameplan({ [s.key]: Number(e.target.value) })}
              />
              <div className="row-between" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                <span>{s.lo}</span><span>{s.hi}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="stack-md">
          <div className="panel panel-pad stack-md">
            <div className="panel-title">Defensive &amp; Rotation Sliders</div>
            {sliders.filter(s => s.group === 'def').map(s => (
              <div key={s.key} className="stack-sm" style={{ gap: 4 }}>
                <div className="row-between">
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{s.label}</span>
                  <span className="font-mono text-info">{gp[s.key]}</span>
                </div>
                <input
                  type="range" className="slider" min={10} max={95}
                  value={gp[s.key]}
                  onChange={e => onUpdateGameplan({ [s.key]: Number(e.target.value) })}
                />
                <div className="row-between" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  <span>{s.lo}</span><span>{s.hi}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="panel panel-pad stack-sm">
            <div className="eyebrow">Current Season Output</div>
            <div className="grid-3" style={{ gap: 10, marginTop: 4 }}>
              <div><div className="text-muted" style={{ fontSize: 11 }}>ORtg</div><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 800 }}>{td.gp ? fmtNum(td.ortg) : '—'}</div></div>
              <div><div className="text-muted" style={{ fontSize: 11 }}>DRtg</div><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 800 }}>{td.gp ? fmtNum(td.drtg) : '—'}</div></div>
              <div><div className="text-muted" style={{ fontSize: 11 }}>3PAR</div><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 800 }}>{td.gp ? `${fmtPct(td.tpar)}%` : '—'}</div></div>
            </div>
            {report.notes.map((n, i) => (
              <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>• {n}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
