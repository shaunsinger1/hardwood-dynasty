import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { CAP, TRAINING_FOCUS } from '../game/constants.js';
import { getTeamPayroll, getCapStatusLabel, fmtMoney, fmtNum, fmtPct, calcSeasonDerived } from '../game/analytics.js';
import { OvrPill } from './Shared.jsx';

export function RosterView({ league, onOpenPlayer, onToggleStarter, onChangeMinutes, onAutoBalance, onUpdateFocus }) {
  const team = league.teams.find(t => t.id === league.userTeamId);
  const roster = league.players
    .filter(p => p.teamId === team.id)
    .sort((a, b) => ((b.rotation?.isStarter ? 1 : 0) - (a.rotation?.isStarter ? 1 : 0)) || (b.rotation?.targetMin ?? 0) - (a.rotation?.targetMin ?? 0) || b.ovr - a.ovr);

  const payroll = getTeamPayroll(league.players, team.id);
  const capStatus = getCapStatusLabel(payroll);
  const totalMin = roster.reduce((s, p) => s + (p.rotation?.targetMin ?? 0), 0);
  const starterCount = roster.filter(p => p.rotation?.isStarter).length;
  const picks = league.draftPicks.filter(pk => pk.ownerTeamId === team.id).sort((a, b) => a.year - b.year || a.round - b.round);

  return (
    <div className="stack-lg">
      {/* Top Cap & Rotation Summary */}
      <div className="panel panel-pad stack-md">
        <div className="row-between row-wrap">
          <div className="row-wrap" style={{ gap: 18 }}>
            <div>
              <div className="eyebrow">Active Payroll</div>
              <div className="row" style={{ gap: 8 }}>
                <span className="font-display tabular" style={{ fontSize: 30, fontWeight: 800 }}>{fmtMoney(payroll)}</span>
                <span className={`tag ${capStatus.cls}`}>{capStatus.label}</span>
              </div>
            </div>
            <div>
              <div className="eyebrow">Cap / Tax / 2nd Apron</div>
              <div className="font-mono text-secondary" style={{ fontSize: 12.5, marginTop: 6 }}>
                ${CAP.SALARY_CAP}M / ${CAP.LUXURY_TAX}M / ${CAP.SECOND_APRON}M
              </div>
            </div>
            <div>
              <div className="eyebrow">Rotation Allocation</div>
              <div className={`font-display tabular ${Math.abs(totalMin - 240) <= 2 ? 'text-win' : 'text-loss'}`} style={{ fontSize: 24, fontWeight: 800 }}>
                {totalMin} / 240 MIN · {starterCount} Starters
              </div>
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={onAutoBalance}>
            <RefreshCw size={13} /> Auto-Balance Rotation
          </button>
        </div>

        {/* Visual Cap Bar */}
        <div style={{ position: 'relative', height: 10, borderRadius: 99, background: 'var(--bg-input)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${Math.min(100, (payroll / 215) * 100)}%`,
              height: '100%',
              background: payroll >= CAP.SECOND_APRON ? 'var(--accent-loss)' : payroll >= CAP.LUXURY_TAX ? 'var(--accent-gold)' : 'var(--accent-win)',
              transition: 'width 240ms ease',
            }}
          />
          <div style={{ position: 'absolute', left: `${(CAP.SALARY_CAP / 215) * 100}%`, top: 0, bottom: 0, width: 2, background: 'rgba(255,255,255,0.5)' }} title="Soft Cap" />
          <div style={{ position: 'absolute', left: `${(CAP.LUXURY_TAX / 215) * 100}%`, top: 0, bottom: 0, width: 2, background: 'rgba(229,163,67,0.8)' }} title="Luxury Tax" />
        </div>
      </div>

      {/* Depth Chart Table */}
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Roster &amp; Minutes ({roster.length}/{CAP.ROSTER_MAX})</div>
          <span className="text-muted" style={{ fontSize: 12 }}>Click any player for attributes, shot chart, extension &amp; trade options</span>
        </div>
        <div className="table-wrap">
          <table className="data-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th>Role</th>
                <th>Player</th>
                <th>Pos</th>
                <th className="num">Age</th>
                <th className="num">OVR</th>
                <th className="num">POT</th>
                <th style={{ minWidth: 108 }}>Min</th>
                <th className="num">PPG</th>
                <th className="num">RPG</th>
                <th className="num">APG</th>
                <th className="num">TS%</th>
                <th>Focus</th>
                <th className="num">Salary</th>
                <th className="num">Yrs</th>
              </tr>
            </thead>
            <tbody>
              {roster.map(p => {
                const d = calcSeasonDerived(p.seasonStats, team.stats);
                const isStarter = !!p.rotation?.isStarter;
                return (
                  <tr key={p.id} className={isStarter ? 'user-row' : ''}>
                    <td style={{ padding: '7px 6px' }}>
                      <button
                        className={`btn btn-sm ${isStarter ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 6px', fontSize: 10 }}
                        onClick={() => onToggleStarter(p.id)}
                      >
                        {isStarter ? 'START' : 'BENCH'}
                      </button>
                    </td>
                    <td className="clickable" style={{ padding: '7px 8px' }} onClick={() => onOpenPlayer(p)}>
                      <div style={{ fontWeight: 600 }}>
                        #{p.jersey} {p.name}
                        {p.injury && <span className="tag tag-loss" style={{ marginLeft: 5, fontSize: 9.5 }}><ShieldAlert size={10} /> {p.injury.gamesLeft}g</span>}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{p.archetype}</div>
                    </td>
                    <td className="text-secondary" style={{ padding: '7px 6px' }}>{p.pos}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{p.age}</td>
                    <td className="num" style={{ padding: '7px 6px' }}><OvrPill ovr={p.ovr} /></td>
                    <td className="num text-info" style={{ padding: '7px 6px' }}>{p.potential}</td>
                    <td style={{ padding: '7px 6px' }}>
                      <div className="row" style={{ gap: 6 }}>
                        <input
                          type="range"
                          className="slider"
                          min={0} max={40} step={1}
                          value={p.rotation?.targetMin ?? 0}
                          onChange={e => onChangeMinutes(p.id, Number(e.target.value))}
                        />
                        <span className="font-mono tabular" style={{ minWidth: 20, fontSize: 11.5 }}>{p.rotation?.targetMin ?? 0}</span>
                      </div>
                    </td>
                    <td className="num" style={{ fontWeight: 600, padding: '7px 6px' }}>{d.gp ? fmtNum(d.ppg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? fmtNum(d.rpg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? fmtNum(d.apg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? `${fmtPct(d.tsPct)}%` : '—'}</td>
                    <td style={{ padding: '7px 6px' }}>
                      <select
                        className="select"
                        style={{ padding: '2px 5px', fontSize: 11, maxWidth: 118 }}
                        value={p.trainingFocus || 'Balanced'}
                        onChange={e => onUpdateFocus(p.id, e.target.value)}
                      >
                        {TRAINING_FOCUS.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </td>
                    <td className="num font-mono" style={{ padding: '7px 6px' }}>{fmtMoney(p.contract.salary)}</td>
                    <td className="num text-secondary" style={{ padding: '7px 6px' }}>{p.contract.yearsLeft}y</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Future Draft Picks */}
      <div className="panel panel-pad stack-sm">
        <div className="eyebrow">Owned Draft Assets ({picks.length})</div>
        <div className="row-wrap" style={{ gap: 8, marginTop: 4 }}>
          {picks.map(pk => (
            <span key={pk.id} className={`tag ${pk.round === 1 ? 'tag-gold' : ''}`}>
              {pk.year} R{pk.round} {pk.originalTeamId !== team.id ? `(via ${pk.originalTeamId})` : '(Own)'}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
