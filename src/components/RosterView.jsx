import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, Sliders } from 'lucide-react';
import { CAP, TRAINING_FOCUS } from '../game/constants.js';
import { getTeamPayroll, getCapStatusLabel, fmtMoney, fmtNum, fmtPct, calcSeasonDerived } from '../game/analytics.js';
import { getUserTeamIds, isUserControlledTeam } from '../game/franchiseEngine.js';
import { computeTeamCulture } from '../game/personalityEngine.js';
import { getInjuryMinuteBoostMap } from '../game/injuryEngine.js';
import { OvrPill, TeamSwatch } from './Shared.jsx';

export function RosterView({ league, onOpenPlayer, onEditPlayer, onToggleStarter, onChangeMinutes, onAutoBalance, onUpdateFocus }) {
  const [viewTeamId, setViewTeamId] = useState(league.userTeamId);

  // Sync viewed roster whenever the user switches their active controlled franchise
  useEffect(() => {
    setViewTeamId(league.userTeamId);
  }, [league.userTeamId]);

  const isFAView = viewTeamId === '__FA__';
  const team = isFAView ? null : (league.teams.find(t => t.id === viewTeamId) || league.teams.find(t => t.id === league.userTeamId));
  const canManageRotation = !isFAView && team && isUserControlledTeam(league, team.id);
  const controlledIds = getUserTeamIds(league);

  const roster = isFAView
    ? league.players.filter(p => !p.teamId).sort((a, b) => b.ovr - a.ovr)
    : league.players
      .filter(p => p.teamId === team.id)
      .sort((a, b) => ((b.rotation?.isStarter ? 1 : 0) - (a.rotation?.isStarter ? 1 : 0)) || (b.rotation?.targetMin ?? 0) - (a.rotation?.targetMin ?? 0) || b.ovr - a.ovr);

  const injuryBoosts = isFAView ? {} : getInjuryMinuteBoostMap(roster);
  const culture = team ? computeTeamCulture(team, roster) : null;
  const payroll = team ? getTeamPayroll(league.players, team.id) : 0;
  const capStatus = getCapStatusLabel(payroll);
  const totalMin = roster.reduce((s, p) => s + (p.rotation?.targetMin ?? 0), 0);
  const starterCount = roster.filter(p => p.rotation?.isStarter).length;
  const picks = team ? league.draftPicks.filter(pk => pk.ownerTeamId === team.id).sort((a, b) => a.year - b.year || a.round - b.round) : [];

  return (
    <div className="stack-lg">
      {/* Team Switcher Bar (browse any team or Free Agents to edit any player in the league) */}
      <div className="panel panel-pad row-between row-wrap" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 10 }}>
          {team && <TeamSwatch team={team} />}
          <div>
            <div className="eyebrow">{isFAView ? 'Free Agent Pool' : canManageRotation ? 'Your Controlled Roster' : 'Scouting & Editing League Roster'}</div>
            <div className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>
              {isFAView ? `Free Agents (${roster.length})` : `${team.city} ${team.name}`}
            </div>
          </div>
        </div>
        <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
          <span className="eyebrow">Inspect / Edit Team:</span>
          <select className="select" value={viewTeamId} onChange={e => setViewTeamId(e.target.value)}>
            <optgroup label="Your Controlled Franchises">
              {controlledIds.map(id => {
                const t = league.teams.find(x => x.id === id);
                if (!t) return null;
                return <option key={t.id} value={t.id}>★ {t.city} {t.name} ({t.abbr})</option>;
              })}
            </optgroup>
            <optgroup label="All Other Franchises">
              {league.teams.filter(t => !controlledIds.includes(t.id)).map(t => (
                <option key={t.id} value={t.id}>{t.city} {t.name} ({t.abbr})</option>
              ))}
            </optgroup>
            <optgroup label="Unsigned Players">
              <option value="__FA__">Free Agents Pool</option>
            </optgroup>
          </select>
        </div>
      </div>

      {/* Top Cap & Rotation Summary */}
      {!isFAView && team && (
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
              {culture && (
                <div>
                  <div className="eyebrow">Locker Room</div>
                  <div className={`font-display tabular ${culture.chemistry >= 80 ? 'text-win' : culture.chemistry < 62 ? 'text-loss' : 'text-gold'}`} style={{ fontSize: 24, fontWeight: 800 }}>
                    {culture.chemistry}% Chem
                  </div>
                </div>
              )}
            </div>
            {canManageRotation && (
              <button className="btn btn-primary btn-sm" onClick={() => onAutoBalance(team.id)}>
                <RefreshCw size={13} /> Auto-Balance Rotation
              </button>
            )}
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
      )}

      {/* Depth Chart & Player Editor Table */}
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            {isFAView ? `Free Agents (${roster.length})` : `Roster & Minutes (${roster.length}/${CAP.ROSTER_MAX})`}
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            Click any player to inspect stats &amp; personality traits, or click <strong>Edit</strong>
          </span>
        </div>
        <div className="table-wrap">
          <table className="data-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                {!isFAView && <th>Role</th>}
                <th>Player</th>
                <th>Pos</th>
                <th className="num">Age</th>
                <th className="num">OVR</th>
                <th className="num">POT</th>
                {!isFAView && <th style={{ minWidth: 108 }}>Min</th>}
                <th className="num">PPG</th>
                <th className="num">RPG</th>
                <th className="num">APG</th>
                <th className="num">TS%</th>
                {canManageRotation && <th>Focus</th>}
                <th className="num">Salary</th>
                <th className="num">Yrs</th>
                <th className="text-right">Ratings</th>
              </tr>
            </thead>
            <tbody>
              {roster.map(p => {
                const d = calcSeasonDerived(p.seasonStats, team?.stats);
                const isStarter = !!p.rotation?.isStarter;
                return (
                  <tr key={p.id} className={!isFAView && isStarter ? 'user-row' : ''}>
                    {!isFAView && (
                      <td style={{ padding: '7px 6px' }}>
                        <button
                          className={`btn btn-sm ${isStarter ? 'btn-primary' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 10 }}
                          disabled={!canManageRotation}
                          onClick={() => canManageRotation && onToggleStarter(p.id)}
                        >
                          {isStarter ? 'START' : 'BENCH'}
                        </button>
                      </td>
                    )}
                    <td className="clickable" style={{ padding: '7px 8px' }} onClick={() => onOpenPlayer(p)}>
                      <div style={{ fontWeight: 600 }}>
                        #{p.jersey} {p.name}
                        {p.injury && <span className="tag tag-loss" style={{ marginLeft: 5, fontSize: 9.5 }}><ShieldAlert size={10} /> {p.injury.gamesLeft}g</span>}
                        {!p.injury && p.activeKnock && <span className="tag tag-gold" style={{ marginLeft: 5, fontSize: 9.5 }} title={p.activeKnock.type}>KNOCK</span>}
                        {!p.injury && !p.activeKnock && p.recoveryRamp && <span className="tag tag-info" style={{ marginLeft: 5, fontSize: 9.5 }} title={`Returning from ${p.recoveryRamp.injuryName}`}>RTN {p.recoveryRamp.gamesRemaining}g</span>}
                        {p.suspension && <span className="tag tag-loss" style={{ marginLeft: 5, fontSize: 9.5 }}>SUSP {p.suspension.gamesLeft}g</span>}
                        {p.tradeDemand && <span className="tag tag-loss" style={{ marginLeft: 5, fontSize: 9.5 }}>TRADE REQ</span>}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {p.archetype}
                        {typeof p.durability === 'number' && <span> · DUR {p.durability}</span>}
                        {injuryBoosts[p.id] > 0 && <span className="text-win"> · +{injuryBoosts[p.id]}m (inj)</span>}
                      </div>
                    </td>
                    <td className="text-secondary" style={{ padding: '7px 6px' }}>{p.pos}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{p.age}</td>
                    <td className="num" style={{ padding: '7px 6px' }}><OvrPill ovr={p.ovr} /></td>
                    <td className="num text-info" style={{ padding: '7px 6px' }}>{p.potential}</td>
                    {!isFAView && (
                      <td style={{ padding: '7px 6px' }}>
                        <div className="row" style={{ gap: 6 }}>
                          <input
                            type="range"
                            className="slider"
                            min={0} max={40} step={1}
                            disabled={!canManageRotation}
                            value={p.rotation?.targetMin ?? 0}
                            onChange={e => canManageRotation && onChangeMinutes(p.id, Number(e.target.value))}
                          />
                          <span className="font-mono tabular" style={{ minWidth: 20, fontSize: 11.5 }}>{p.rotation?.targetMin ?? 0}</span>
                        </div>
                      </td>
                    )}
                    <td className="num" style={{ fontWeight: 600, padding: '7px 6px' }}>{d.gp ? fmtNum(d.ppg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? fmtNum(d.rpg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? fmtNum(d.apg) : '—'}</td>
                    <td className="num" style={{ padding: '7px 6px' }}>{d.gp ? `${fmtPct(d.tsPct)}%` : '—'}</td>
                    {canManageRotation && (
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
                    )}
                    <td className="num font-mono" style={{ padding: '7px 6px' }}>{p.contract?.salary ? fmtMoney(p.contract.salary) : 'FA'}</td>
                    <td className="num text-secondary" style={{ padding: '7px 6px' }}>{p.contract?.yearsLeft ? `${p.contract.yearsLeft}y` : '—'}</td>
                    <td className="text-right" style={{ padding: '7px 6px' }}>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => (onEditPlayer ? onEditPlayer(p) : onOpenPlayer(p))}
                        title={`Edit ${p.name}'s attributes & tendencies`}
                      >
                        <Sliders size={11} /> Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Future Draft Picks */}
      {!isFAView && team && (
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
      )}
    </div>
  );
}
