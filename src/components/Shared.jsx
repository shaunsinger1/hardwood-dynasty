import React, { useState } from 'react';
import { X, Award, TrendingUp, Activity, ShieldAlert, ArrowLeftRight, UserMinus } from 'lucide-react';
import { BADGE_DEFS, TRAINING_FOCUS } from '../game/constants.js';
import {
  fmtPct, fmtNum, fmtMoney, fmtHeight, ovrClass, calcSeasonDerived, calcGameScore,
} from '../game/analytics.js';
import { estimateFairSalary } from '../game/playerGen.js';

export function TeamSwatch({ team, size = '' }) {
  if (!team) return null;
  return (
    <div
      className={`team-swatch ${size}`}
      style={{
        background: `linear-gradient(145deg, ${team.primary}, ${shadeColor(team.primary, -22)})`,
        color: team.text || '#FFFFFF',
        border: `1px solid ${team.secondary}55`,
      }}
      title={`${team.city} ${team.name}`}
    >
      {team.abbr}
    </div>
  );
}

function shadeColor(hex, pct) {
  const num = parseInt((hex || '#333333').replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + pct));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + pct));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + pct));
  return `rgb(${r},${g},${b})`;
}

export function OvrPill({ ovr }) {
  return <span className={`ovr-pill ${ovrClass(ovr)}`}>{ovr}</span>;
}

// Crisp SVG Half-Court Shot Chart showing shot locations & zone efficiency
export function ShotChart({ shots = [], zones = null, title = 'Shot Chart', compact = false }) {
  // Canonical coords: x 0..50, y 0..47, rim at (25, 5.25)
  const w = 360;
  const h = 300;
  const sx = w / 50;
  const sy = h / 38; // show baseline to 38ft for tight framing

  const rimX = 25 * sx;
  const rimY = 5.25 * sy;
  const r3 = 23.75 * sx;
  const cyCorner = 14 * sy;

  const zoneRows = zones
    ? [
        { k: 'ra', label: 'Rim (RA)' },
        { k: 'paint', label: 'Paint' },
        { k: 'mid', label: 'Mid-Range' },
        { k: 'c3', label: 'Corner 3' },
        { k: 'ab3', label: 'ATB 3' },
      ].map(({ k, label }) => {
        const [m, a] = zones[k] || [0, 0];
        return { label, m, a, pct: a > 0 ? (m / a) * 100 : null };
      })
    : [];

  return (
    <div className="stack-sm">
      {title && <div className="eyebrow">{title}</div>}
      <div style={{ background: '#171411', border: '1px solid var(--border-default)', borderRadius: 10, padding: 8, overflow: 'hidden' }}>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', maxHeight: compact ? 250 : 280, height: 'auto', display: 'block', margin: '0 auto' }}>
          <rect x="0" y="0" width={w} height={h} fill="#1d1812" />
          {/* Paint */}
          <rect x={17 * sx} y="0" width={16 * sx} height={19 * sy} fill="rgba(229,163,67,0.08)" stroke="rgba(255,250,240,0.28)" strokeWidth="1.4" />
          {/* Free throw circle */}
          <circle cx={25 * sx} cy={19 * sy} r={6 * sx} fill="none" stroke="rgba(255,250,240,0.25)" strokeWidth="1.4" />
          {/* Restricted area */}
          <path
            d={`M ${21 * sx} ${5.25 * sy} A ${4 * sx} ${4 * sy} 0 0 0 ${29 * sx} ${5.25 * sy}`}
            fill="none" stroke="rgba(255,250,240,0.32)" strokeWidth="1.4"
          />
          {/* 3PT Arc */}
          <path
            d={`M ${3 * sx} 0 L ${3 * sx} ${cyCorner} A ${r3} ${r3 * (sy / sx)} 0 0 0 ${47 * sx} ${cyCorner} L ${47 * sx} 0`}
            fill="none" stroke="rgba(255,250,240,0.38)" strokeWidth="1.6"
          />
          {/* Backboard & Rim */}
          <line x1={22 * sx} y1={4 * sy} x2={28 * sx} y2={4 * sy} stroke="rgba(255,250,240,0.75)" strokeWidth="2.4" />
          <circle cx={rimX} cy={rimY} r={0.85 * sx} fill="none" stroke="#eb5d22" strokeWidth="2" />

          {/* Shots */}
          {shots.slice(-240).map((sh, i) => {
            const cx = Math.max(6, Math.min(w - 6, sh.x * sx));
            const cy = Math.max(6, Math.min(h - 6, sh.y * sy));
            return sh.made ? (
              <circle key={i} cx={cx} cy={cy} r={compact ? 3.2 : 3.8} fill="rgba(53,196,122,0.85)" stroke="#0e1410" strokeWidth="0.7" />
            ) : (
              <g key={i} stroke="rgba(227,93,86,0.78)" strokeWidth="1.5">
                <line x1={cx - 3} y1={cy - 3} x2={cx + 3} y2={cy + 3} />
                <line x1={cx + 3} y1={cy - 3} x2={cx - 3} y2={cy + 3} />
              </g>
            );
          })}
        </svg>
        <div className="row-between" style={{ paddingTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
          <span>● Made ({shots.filter(s => s.made).length})</span>
          <span>✕ Missed ({shots.filter(s => !s.made).length})</span>
        </div>
      </div>

      {zoneRows.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
          {zoneRows.map(z => (
            <div key={z.label} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '6px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{z.label}</div>
              <div className="tabular font-display" style={{ fontSize: 16, fontWeight: 700, color: z.pct === null ? 'var(--text-muted)' : z.pct >= 52 ? 'var(--accent-win)' : z.pct >= 36 ? 'var(--text-primary)' : 'var(--accent-loss)' }}>
                {z.pct === null ? '—' : `${z.pct.toFixed(0)}%`}
              </div>
              <div className="tabular" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{z.m}/{z.a}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Detailed Player Profile Modal
export function PlayerModal({ player, league, onClose, onUpdateFocus, onExtend, onWaive, onShop }) {
  const [tab, setTab] = useState('overview');
  const [extYears, setExtYears] = useState(3);
  const team = league.teams.find(t => t.id === player.teamId);
  const fairSal = estimateFairSalary(player.ovr, player.age, player.potential);
  const [extSal, setExtSal] = useState(Math.round(fairSal * 10) / 10);
  const d = calcSeasonDerived(player.seasonStats, team?.stats);
  const isMine = player.teamId === league.userTeamId;

  const attrGroups = [
    {
      title: 'Scoring & Shooting',
      items: [
        ['3PT Shot', player.attrs.three],
        ['Mid-Range', player.attrs.mid],
        ['Layup / Drive', player.attrs.layup],
        ['Close Shot', player.attrs.close],
        ['Free Throw', player.attrs.ft],
        ['Post Control', player.attrs.post],
      ],
    },
    {
      title: 'Playmaking & IQ',
      items: [
        ['Passing', player.attrs.pass],
        ['Ball Handle', player.attrs.handle],
        ['Offense IQ', player.attrs.offIQ],
        ['Defense IQ', player.attrs.defIQ],
      ],
    },
    {
      title: 'Defense & Glass',
      items: [
        ['Perimeter D', player.attrs.perimD],
        ['Point of Attack D', player.attrs.poaD ?? player.attrs.perimD],
        ['Lateral Ability', player.attrs.lateral ?? player.attrs.speed],
        ['Interior D', player.attrs.intD],
        ['Steal', player.attrs.steal],
        ['Block', player.attrs.block],
        ['Off Rebound', player.attrs.orb],
        ['Def Rebound', player.attrs.drb],
      ],
    },
    {
      title: 'Physical',
      items: [
        ['Speed', player.attrs.speed],
        ['Hip Fluidity', player.attrs.hipFluidity ?? player.attrs.speed],
        ['Vertical', player.attrs.vert],
        ['Strength', player.attrs.strength],
        ['Stamina', player.attrs.stamina],
      ],
    },
  ];

  const barColor = (v) => (v >= 85 ? 'var(--accent-gold)' : v >= 75 ? 'var(--accent-win)' : v >= 62 ? 'var(--accent-info)' : 'var(--text-muted)');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '18px 22px' }}>
          <div className="row" style={{ gap: 14 }}>
            <TeamSwatch team={team} size="lg" />
            <div>
              <div className="row" style={{ gap: 8 }}>
                <h2 className="font-display" style={{ fontSize: 30, fontWeight: 800, lineHeight: 1 }}>
                  #{player.jersey} {player.name}
                </h2>
                <OvrPill ovr={player.ovr} />
                <span className="tag tag-info">POT {player.potential}</span>
                {player.injury && (
                  <span className="tag tag-loss"><ShieldAlert size={12} /> {player.injury.type} ({player.injury.gamesLeft}g)</span>
                )}
              </div>
              <div className="row-wrap" style={{ marginTop: 4, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <span>{player.pos} / {player.secondaryPos}</span>
                <span>•</span>
                <span>{player.archetype}</span>
                <span>•</span>
                <span>Age {player.age}</span>
                <span>•</span>
                <span>{fmtHeight(player.heightIn)}, {player.weight} lb</span>
                <span>•</span>
                <span>Wingspan {fmtHeight(player.wingspanIn)}</span>
                <span>•</span>
                <span>{player.college}</span>
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div style={{ padding: '16px 22px 22px' }} className="stack-md">
          <div className="row-between row-wrap">
            <div className="seg-tabs">
              {['overview', 'attributes', 'shots', 'career', ...(isMine ? ['contract'] : [])].map(t => (
                <button key={t} className={`seg-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            {isMine && (
              <div className="row">
                {onShop && (
                  <button className="btn btn-sm" onClick={() => { onShop(player.id); onClose(); }}>
                    <ArrowLeftRight size={13} /> Shop Player
                  </button>
                )}
                {onWaive && (
                  <button className="btn btn-sm btn-danger" onClick={() => { onWaive(player.id); onClose(); }}>
                    <UserMinus size={13} /> Waive
                  </button>
                )}
              </div>
            )}
          </div>

          {tab === 'overview' && (
            <div className="stack-md">
              <div className="stat-strip">
                <div className="stat-tile"><div className="eyebrow">PPG</div><div className="stat-tile-value">{fmtNum(d.ppg)}</div><div className="stat-tile-sub">{d.gp} GP · {fmtNum(d.mpg)} MPG</div></div>
                <div className="stat-tile"><div className="eyebrow">RPG</div><div className="stat-tile-value">{fmtNum(d.rpg)}</div><div className="stat-tile-sub">TRB% {fmtPct(d.trbPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">APG</div><div className="stat-tile-value">{fmtNum(d.apg)}</div><div className="stat-tile-sub">AST% {fmtPct(d.astPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">TS%</div><div className="stat-tile-value">{fmtPct(d.tsPct)}%</div><div className="stat-tile-sub">eFG {fmtPct(d.efgPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">PER</div><div className="stat-tile-value text-gold">{fmtNum(d.per)}</div><div className="stat-tile-sub">USG {fmtPct(d.usgPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">BPM</div><div className={`stat-tile-value ${d.bpm >= 0 ? 'text-win' : 'text-loss'}`}>{d.bpm >= 0 ? '+' : ''}{fmtNum(d.bpm)}</div><div className="stat-tile-sub">WS {fmtNum(d.ws)}</div></div>
              </div>

              <div className="grid-2">
                <div className="panel panel-pad stack-sm">
                  <div className="eyebrow">Shooting Splits &amp; Advanced</div>
                  <div className="grid-3" style={{ gap: 10, marginTop: 4 }}>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>FG%</span><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 700 }}>{fmtPct(d.fgPct)}%</div></div>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>3P%</span><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 700 }}>{fmtPct(d.tpPct)}%</div></div>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>FT%</span><div className="font-display tabular" style={{ fontSize: 22, fontWeight: 700 }}>{fmtPct(d.ftPct)}%</div></div>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>STL / BLK</span><div className="font-display tabular" style={{ fontSize: 20, fontWeight: 700 }}>{fmtNum(d.spg)} / {fmtNum(d.bpg)}</div></div>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>TOV%</span><div className="font-display tabular" style={{ fontSize: 20, fontWeight: 700 }}>{fmtPct(d.tovPct)}%</div></div>
                    <div><span className="text-muted" style={{ fontSize: 11 }}>VORP</span><div className="font-display tabular" style={{ fontSize: 20, fontWeight: 700 }}>{fmtNum(d.vorp)}</div></div>
                  </div>
                </div>

                <div className="panel panel-pad stack-sm">
                  <div className="eyebrow">Archetype Badges &amp; Status</div>
                  <div className="row-wrap" style={{ marginTop: 4 }}>
                    {player.badges?.length ? player.badges.map(b => (
                      <span key={b} className="tag tag-gold" title={BADGE_DEFS[b]?.desc || ''}>
                        <Award size={11} /> {b}
                      </span>
                    )) : <span className="text-muted">No signature badges yet</span>}
                  </div>
                  <div className="row-between" style={{ marginTop: 10, fontSize: 12.5 }}>
                    <span className="text-secondary">Contract</span>
                    <span className="font-mono">{player.teamId ? `${fmtMoney(player.contract.salary)} · ${player.contract.yearsLeft}yr${player.contract.option ? ` (${player.contract.option} Opt)` : ''}` : 'Free Agent'}</span>
                  </div>
                  <div className="row-between" style={{ fontSize: 12.5 }}>
                    <span className="text-secondary">Morale</span>
                    <span className="tabular">{Math.round(player.morale ?? 80)}%</span>
                  </div>
                  {isMine && onUpdateFocus && (
                    <div className="row-between" style={{ marginTop: 4 }}>
                      <span className="text-secondary" style={{ fontSize: 12.5 }}>Training Focus</span>
                      <select
                        className="select"
                        style={{ padding: '4px 8px', fontSize: 12 }}
                        value={player.trainingFocus || 'Balanced'}
                        onChange={e => onUpdateFocus(player.id, e.target.value)}
                      >
                        {TRAINING_FOCUS.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'attributes' && (
            <div className="grid-2">
              {attrGroups.map(g => (
                <div key={g.title} className="panel panel-pad stack-sm">
                  <div className="eyebrow">{g.title}</div>
                  {g.items.map(([label, val]) => (
                    <div key={label} className="stack-sm" style={{ gap: 3 }}>
                      <div className="row-between" style={{ fontSize: 12.5 }}>
                        <span className="text-secondary">{label}</span>
                        <span className="font-mono tabular" style={{ fontWeight: 600 }}>{val}</span>
                      </div>
                      <div className="meter"><div style={{ width: `${val}%`, background: barColor(val) }} /></div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'shots' && (
            <div className="grid-2">
              <ShotChart shots={player.shotLog || []} zones={player.seasonStats?.zones} title={`${player.name} Shot Chart (${league.seasonYear})`} />
              <div className="panel panel-pad stack-sm">
                <div className="eyebrow">Offensive Tendencies</div>
                {[
                  ['3-Point Attempt', player.tendencies?.three ?? 30],
                  ['Drive to Rim', player.tendencies?.drive ?? 30],
                  ['Mid-Range Pull-Up', player.tendencies?.mid ?? 20],
                  ['Post-Up Frequency', player.tendencies?.post ?? 10],
                ].map(([label, val]) => (
                  <div key={label} className="stack-sm" style={{ gap: 3 }}>
                    <div className="row-between" style={{ fontSize: 12.5 }}>
                      <span className="text-secondary">{label}</span>
                      <span className="font-mono tabular">{val}</span>
                    </div>
                    <div className="meter"><div style={{ width: `${Math.min(100, val * 1.4)}%`, background: 'var(--accent-gold)' }} /></div>
                  </div>
                ))}
                <div className="eyebrow" style={{ marginTop: 12 }}>Awards &amp; Honors</div>
                <div className="row-wrap">
                  {player.awards?.length ? player.awards.map((a, i) => <span key={i} className="tag tag-gold">{a}</span>) : <span className="text-muted">No major awards yet</span>}
                </div>
              </div>
            </div>
          )}

          {tab === 'career' && (
            <div className="panel table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Year</th><th>Team</th><th className="num">GP</th><th className="num">MPG</th>
                    <th className="num">PPG</th><th className="num">RPG</th><th className="num">APG</th>
                    <th className="num">FG%</th><th className="num">3P%</th><th className="num">FT%</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(player.careerStats || []), ...(player.seasonStats.gp > 0 ? [{ year: `${league.seasonYear}*`, teamId: player.teamId, ...player.seasonStats }] : [])].map((row, idx) => (
                    <tr key={idx}>
                      <td className="font-mono">{row.year}</td>
                      <td>{row.teamId || 'FA'}</td>
                      <td className="num">{row.gp}</td>
                      <td className="num">{fmtNum(row.min / Math.max(1, row.gp))}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{fmtNum(row.pts / Math.max(1, row.gp))}</td>
                      <td className="num">{fmtNum(row.reb / Math.max(1, row.gp))}</td>
                      <td className="num">{fmtNum(row.ast / Math.max(1, row.gp))}</td>
                      <td className="num">{fmtPct(row.fga > 0 ? row.fgm / row.fga : 0)}%</td>
                      <td className="num">{fmtPct(row.tpa > 0 ? row.tpm / row.tpa : 0)}%</td>
                      <td className="num">{fmtPct(row.fta > 0 ? row.ftm / row.fta : 0)}%</td>
                    </tr>
                  ))}
                  {(!player.careerStats?.length && player.seasonStats.gp === 0) && (
                    <tr><td colSpan={10} className="text-center text-muted" style={{ padding: 20 }}>No game data recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'contract' && isMine && (
            <div className="panel panel-pad stack-md">
              <div className="row-between">
                <div>
                  <div className="eyebrow">Contract Extension</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Current deal: <strong className="font-mono">{fmtMoney(player.contract.salary)}/yr</strong> · {player.contract.yearsLeft} yrs remaining.
                    Market value estimate: <strong className="font-mono text-gold">{fmtMoney(fairSal)}/yr</strong>.
                  </div>
                </div>
              </div>
              <div className="grid-2">
                <div className="stack-sm">
                  <div className="row-between"><span className="eyebrow">Salary Offer / Year</span><span className="font-mono text-gold">{fmtMoney(extSal)}</span></div>
                  <input type="range" className="slider" min={1.4} max={63} step={0.5} value={extSal} onChange={e => setExtSal(Number(e.target.value))} />
                </div>
                <div className="stack-sm">
                  <div className="row-between"><span className="eyebrow">Length</span><span className="font-mono">{extYears} Years</span></div>
                  <div className="seg-tabs">
                    {[2, 3, 4, 5].map(y => (
                      <button key={y} className={`seg-tab ${extYears === y ? 'active' : ''}`} onClick={() => setExtYears(y)}>{y}Y</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="row-between">
                <span className="text-muted" style={{ fontSize: 12 }}>Total commitment: {fmtMoney(extSal * extYears)}</span>
                <button className="btn btn-primary" onClick={() => onExtend && onExtend(player.id, extSal, extYears)}>
                  Sign Extension
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Completed Game Box Score + Shot Chart + PBP Modal
export function BoxScoreModal({ game, league, onClose }) {
  const [tab, setTab] = useState('away');
  const home = league.teams.find(t => t.id === game.homeId);
  const away = league.teams.find(t => t.id === game.awayId);
  if (!game || !game.boxScore) return null;

  const renderSide = (sideKey) => {
    const lines = Object.values(game.boxScore[sideKey] || {})
      .filter(l => l.min > 0.1 || l.fga > 0)
      .sort((a, b) => (b.started ? 1 : 0) - (a.started ? 1 : 0) || b.min - a.min);
    return (
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Player</th><th className="num">MIN</th><th className="num">PTS</th><th className="num">REB</th>
              <th className="num">AST</th><th className="num">STL</th><th className="num">BLK</th>
              <th className="num">TOV</th><th className="num">FG</th><th className="num">3PT</th>
              <th className="num">FT</th><th className="num">GmSc</th><th className="num">+/-</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(l => (
              <tr key={l.playerId} className={l.playerId === game.mvpId ? 'user-row' : ''}>
                <td>
                  <span style={{ fontWeight: l.started ? 600 : 400 }}>{l.name}</span>
                  <span className="text-muted" style={{ fontSize: 11, marginLeft: 5 }}>{l.pos}</span>
                  {l.playerId === game.mvpId && <span className="tag tag-gold" style={{ marginLeft: 6, padding: '1px 5px', fontSize: 9 }}>MVP</span>}
                </td>
                <td className="num">{l.min.toFixed(0)}</td>
                <td className="num" style={{ fontWeight: 700 }}>{l.pts}</td>
                <td className="num">{l.reb}</td>
                <td className="num">{l.ast}</td>
                <td className="num">{l.stl}</td>
                <td className="num">{l.blk}</td>
                <td className="num">{l.tov}</td>
                <td className="num">{l.fgm}-{l.fga}</td>
                <td className="num">{l.tpm}-{l.tpa}</td>
                <td className="num">{l.ftm}-{l.fta}</td>
                <td className="num text-gold">{calcGameScore(l).toFixed(1)}</td>
                <td className={`num ${l.plusMinus > 0 ? 'text-win' : l.plusMinus < 0 ? 'text-loss' : ''}`}>
                  {l.plusMinus > 0 ? '+' : ''}{l.plusMinus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '18px 22px' }}>
          <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 10 }}>
              <TeamSwatch team={away} size="lg" />
              <div>
                <div className="eyebrow">{away?.city}</div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>{away?.name}</div>
              </div>
              <div className="font-display tabular" style={{ fontSize: 40, fontWeight: 800, marginLeft: 8, color: game.awayScore > game.homeScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
                {game.awayScore}
              </div>
            </div>
            <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>FINAL{game.ot ? ` / ${game.ot}OT` : ''}</div>
            <div className="row" style={{ gap: 10 }}>
              <div className="font-display tabular" style={{ fontSize: 40, fontWeight: 800, marginRight: 8, color: game.homeScore > game.awayScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
                {game.homeScore}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="eyebrow">{home?.city}</div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>{home?.name}</div>
              </div>
              <TeamSwatch team={home} size="lg" />
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        <div style={{ padding: '14px 22px 22px' }} className="stack-md">
          {game.quarterScores && (
            <div className="table-wrap">
              <table className="data-table" style={{ maxWidth: 460 }}>
                <thead>
                  <tr>
                    <th>Team</th>
                    {game.quarterScores.away.map((_, i) => <th key={i} className="num">{i < 4 ? `Q${i + 1}` : `OT${i - 3}`}</th>)}
                    <th className="num">TOT</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td style={{ fontWeight: 600 }}>{away?.abbr}</td>{game.quarterScores.away.map((s, i) => <td key={i} className="num">{s}</td>)}<td className="num" style={{ fontWeight: 700 }}>{game.awayScore}</td></tr>
                  <tr><td style={{ fontWeight: 600 }}>{home?.abbr}</td>{game.quarterScores.home.map((s, i) => <td key={i} className="num">{s}</td>)}<td className="num" style={{ fontWeight: 700 }}>{game.homeScore}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="seg-tabs">
            <button className={`seg-tab ${tab === 'away' ? 'active' : ''}`} onClick={() => setTab('away')}>{away?.name} Box</button>
            <button className={`seg-tab ${tab === 'home' ? 'active' : ''}`} onClick={() => setTab('home')}>{home?.name} Box</button>
            {game.shots?.length > 0 && <button className={`seg-tab ${tab === 'shots' ? 'active' : ''}`} onClick={() => setTab('shots')}>Shot Charts</button>}
            {game.pbp?.length > 0 && <button className={`seg-tab ${tab === 'pbp' ? 'active' : ''}`} onClick={() => setTab('pbp')}>Play-by-Play</button>}
          </div>

          {tab === 'away' && <div className="panel">{renderSide('away')}</div>}
          {tab === 'home' && <div className="panel">{renderSide('home')}</div>}
          {tab === 'shots' && (
            <div className="grid-2">
              <ShotChart shots={game.shots.filter(s => s.side === 'away')} title={`${away?.name} Shot Chart`} />
              <ShotChart shots={game.shots.filter(s => s.side === 'home')} title={`${home?.name} Shot Chart`} />
            </div>
          )}
          {tab === 'pbp' && (
            <div className="panel panel-pad" style={{ maxHeight: 340, overflowY: 'auto' }}>
              <div className="stack-sm">
                {game.pbp.map(ev => (
                  <div key={ev.id} className="row-between" style={{ fontSize: 12.5, paddingBottom: 6, borderBottom: '1px solid var(--border-subtle)' }}>
                    <div className="row" style={{ gap: 10 }}>
                      <span className="font-mono text-muted" style={{ minWidth: 64 }}>{ev.q} {ev.clock}</span>
                      <span>{ev.text}</span>
                    </div>
                    <span className="font-mono text-secondary">{ev.awayScore}-{ev.homeScore}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
