import React, { useMemo, useState } from 'react';
import { Award, BarChart3 } from 'lucide-react';
import { calcSeasonDerived, calcTeamDerived, calcAwardLadders, fmtNum, fmtPct } from '../game/analytics.js';
import { TeamSwatch } from './Shared.jsx';

export function AnalyticsView({ league, onOpenPlayer }) {
  const [tab, setTab] = useState('leaders');
  const [statMode, setStatMode] = useState('trad'); // 'trad' | 'adv'
  const [posFilter, setPosFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('ppg');
  const [sortDir, setSortDir] = useState('desc');

  const teamMap = useMemo(() => new Map(league.teams.map(t => [t.id, t])), [league.teams]);

  const rows = useMemo(() => {
    return league.players
      .filter(p => p.seasonStats?.gp > 0)
      .map(p => {
        const team = teamMap.get(p.teamId);
        const d = calcSeasonDerived(p.seasonStats, team?.stats);
        return { p, team, d };
      });
  }, [league, teamMap]);

  const qualified = useMemo(() => {
    const maxGp = Math.max(1, ...league.teams.map(t => t.stats?.gp || 0));
    const minGp = maxGp >= 20 ? Math.floor(maxGp * 0.45) : Math.min(2, maxGp);
    return rows.filter(r => r.d.gp >= minGp && r.d.mpg >= 12);
  }, [rows, league.teams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter(r => (posFilter === 'ALL' || r.p.pos === posFilter))
      .filter(r => !q || r.p.name.toLowerCase().includes(q) || (r.p.teamId || '').toLowerCase().includes(q))
      .sort((a, b) => {
        const av = a.d[sortKey] ?? 0;
        const bv = b.d[sortKey] ?? 0;
        return sortDir === 'desc' ? bv - av : av - bv;
      })
      .slice(0, 80);
  }, [rows, posFilter, search, sortKey, sortDir]);

  const teamRows = useMemo(() => league.teams.map(t => ({ t, d: calcTeamDerived(t) })).sort((a, b) => b.d.netRtg - a.d.netRtg), [league.teams]);
  const ladders = useMemo(() => calcAwardLadders(league), [league]);

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortKey(key); setSortDir('desc'); }
  };

  const leaderCards = [
    { key: 'ppg', label: 'Points / G', fmt: v => fmtNum(v) },
    { key: 'rpg', label: 'Rebounds / G', fmt: v => fmtNum(v) },
    { key: 'apg', label: 'Assists / G', fmt: v => fmtNum(v) },
    { key: 'spg', label: 'Steals / G', fmt: v => fmtNum(v) },
    { key: 'bpg', label: 'Blocks / G', fmt: v => fmtNum(v) },
    { key: 'per', label: 'PER (Advanced)', fmt: v => fmtNum(v) },
    { key: 'tsPct', label: 'True Shooting %', fmt: v => `${fmtPct(v)}%`, minFgaPerG: 6 },
    { key: 'bpm', label: 'Box Plus-Minus', fmt: v => `${v >= 0 ? '+' : ''}${fmtNum(v)}` },
    { key: 'ws', label: 'Win Shares', fmt: v => fmtNum(v) },
    { key: 'rimDefPg', label: 'Rim Att Def / G', fmt: v => fmtNum(v) },
    { key: 'deflPg', label: 'Deflections / G', fmt: v => fmtNum(v) },
    { key: 'drivesPg', label: 'Drives / G', fmt: v => fmtNum(v) },
  ];

  // SVG Scatter plot for Team ORtg vs DRtg (inverted Y so top-right = elite!)
  const renderScatter = () => {
    const active = teamRows.filter(x => x.d.gp > 0);
    if (!active.length) return <div className="text-muted text-center" style={{ padding: 30 }}>Play games to populate team efficiency chart.</div>;
    const w = 680, h = 360, padX = 52, padTop = 38, padBot = 38;
    const ortgs = active.map(x => x.d.ortg);
    const drtgs = active.map(x => x.d.drtg);
    const minO = Math.min(...ortgs) - 2.2, maxO = Math.max(...ortgs) + 2.2;
    const minD = Math.min(...drtgs) - 2.2, maxD = Math.max(...drtgs) + 2.2;
    const avgO = ortgs.reduce((s, v) => s + v, 0) / ortgs.length;
    const avgD = drtgs.reduce((s, v) => s + v, 0) / drtgs.length;
    const px = o => padX + ((o - minO) / Math.max(1, maxO - minO)) * (w - padX * 2);
    const py = d => padTop + ((d - minD) / Math.max(1, maxD - minD)) * (h - padTop - padBot); // lower DRtg at top!

    return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#11141a', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
        {/* Quadrant crosshairs */}
        <line x1={px(avgO)} y1={padTop} x2={px(avgO)} y2={h - padBot} stroke="rgba(255,250,240,0.14)" strokeDasharray="4 4" />
        <line x1={padX} y1={py(avgD)} x2={w - padX} y2={py(avgD)} stroke="rgba(255,250,240,0.14)" strokeDasharray="4 4" />
        <text x={w - padX} y={20} fill="rgba(53,196,122,0.85)" fontSize="10" textAnchor="end" fontWeight="700" letterSpacing="0.06em">CONTENDERS (ELITE OFF &amp; DEF)</text>
        <text x={padX} y={20} fill="rgba(78,165,217,0.75)" fontSize="10" textAnchor="start" fontWeight="700" letterSpacing="0.06em">DEFENSIVE GRINDERS</text>
        <text x={padX} y={h - padBot + 16} fill="rgba(227,93,86,0.75)" fontSize="10" textAnchor="start" fontWeight="700" letterSpacing="0.06em">LOTTERY / REBUILD</text>
        <text x={w / 2} y={h - 9} fill="var(--text-muted)" fontSize="11" textAnchor="middle">Offensive Rating (Pts / 100 Poss) →</text>
        <text x={15} y={h / 2} fill="var(--text-muted)" fontSize="11" textAnchor="middle" transform={`rotate(-90, 15, ${h / 2})`}>Better Defense (Lower DRtg) →</text>
        {active.map(({ t, d }) => {
          const isMine = t.id === league.userTeamId;
          return (
            <g key={t.id}>
              <circle cx={px(d.ortg)} cy={py(d.drtg)} r={isMine ? 12 : 9.2} fill={t.primary} stroke={isMine ? '#e5a343' : 'rgba(255,255,255,0.45)'} strokeWidth={isMine ? 2.6 : 1.1} />
              <text x={px(d.ortg)} y={py(d.drtg) + 2.7} fill={t.text || '#fff'} fontSize="7.4" fontWeight="800" textAnchor="middle">{t.abbr}</text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="stack-lg">
      <div className="row-between row-wrap">
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'leaders' ? 'active' : ''}`} onClick={() => setTab('leaders')}>League Leaders</button>
          <button className={`seg-tab ${tab === 'players' ? 'active' : ''}`} onClick={() => setTab('players')}>Player Stats</button>
          <button className={`seg-tab ${tab === 'teams' ? 'active' : ''}`} onClick={() => setTab('teams')}>Team Analytics &amp; Four Factors</button>
          <button className={`seg-tab ${tab === 'awards' ? 'active' : ''}`} onClick={() => setTab('awards')}>Awards Race</button>
        </div>
      </div>

      {tab === 'leaders' && (
        <div className="grid-3">
          {leaderCards.map(c => {
            const pool = c.minFgaPerG
              ? qualified.filter(r => r.p.seasonStats.fga / Math.max(1, r.d.gp) >= c.minFgaPerG)
              : qualified;
            const top5 = [...pool].sort((a, b) => (b.d[c.key] ?? 0) - (a.d[c.key] ?? 0)).slice(0, 5);
            return (
              <div key={c.key} className="panel panel-pad stack-sm">
                <div className="eyebrow">{c.label}</div>
                {top5.length === 0 ? (
                  <div className="text-muted" style={{ fontSize: 12 }}>No qualified stats yet.</div>
                ) : (
                  top5.map((r, i) => (
                    <div
                      key={r.p.id}
                      className="row-between clickable"
                      style={{ padding: '6px 0', borderBottom: i < 4 ? '1px solid var(--border-subtle)' : 'none', cursor: 'pointer' }}
                      onClick={() => onOpenPlayer(r.p)}
                    >
                      <div className="row" style={{ gap: 8, minWidth: 0 }}>
                        <span className="font-mono text-muted" style={{ fontSize: 11, width: 14 }}>{i + 1}</span>
                        <TeamSwatch team={r.team} size="sm" />
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: i === 0 ? 700 : 500, fontSize: 12.5 }}>{r.p.name}</span>
                        </div>
                      </div>
                      <span className={`font-display tabular ${i === 0 ? 'text-gold' : ''}`} style={{ fontSize: 20, fontWeight: 800 }}>
                        {c.fmt(r.d[c.key])}
                      </span>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'players' && (
        <div className="stack-md">
          <div className="row-between row-wrap">
            <div className="row-wrap" style={{ gap: 8 }}>
              <input className="input" placeholder="Search player or team..." value={search} onChange={e => setSearch(e.target.value)} style={{ minWidth: 220 }} />
              <div className="seg-tabs">
                {['ALL', 'PG', 'SG', 'SF', 'PF', 'C'].map(pos => (
                  <button key={pos} className={`seg-tab ${posFilter === pos ? 'active' : ''}`} onClick={() => setPosFilter(pos)}>{pos}</button>
                ))}
              </div>
            </div>
            <div className="seg-tabs">
              <button className={`seg-tab ${statMode === 'trad' ? 'active' : ''}`} onClick={() => { setStatMode('trad'); setSortKey('ppg'); }}>Traditional</button>
              <button className={`seg-tab ${statMode === 'adv' ? 'active' : ''}`} onClick={() => { setStatMode('adv'); setSortKey('per'); }}>Advanced</button>
              <button className={`seg-tab ${statMode === 'def' ? 'active' : ''}`} onClick={() => { setStatMode('def'); setSortKey('rimDefPg'); }}>Defense &amp; Tracking</button>
            </div>
          </div>

          <div className="panel table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Player</th><th>TM</th><th>Pos</th>
                  <th className="num sortable" onClick={() => handleSort('gp')}>GP</th>
                  <th className="num sortable" onClick={() => handleSort('mpg')}>MPG</th>
                  {statMode === 'trad' ? (
                    <>
                      <th className="num sortable" onClick={() => handleSort('ppg')}>PPG</th>
                      <th className="num sortable" onClick={() => handleSort('rpg')}>RPG</th>
                      <th className="num sortable" onClick={() => handleSort('apg')}>APG</th>
                      <th className="num sortable" onClick={() => handleSort('spg')}>STL</th>
                      <th className="num sortable" onClick={() => handleSort('bpg')}>BLK</th>
                      <th className="num sortable" onClick={() => handleSort('tpg')}>TOV</th>
                      <th className="num sortable" onClick={() => handleSort('fgPct')}>FG%</th>
                      <th className="num sortable" onClick={() => handleSort('tpPct')}>3P%</th>
                      <th className="num sortable" onClick={() => handleSort('ftPct')}>FT%</th>
                    </>
                  ) : statMode === 'adv' ? (
                    <>
                      <th className="num sortable" onClick={() => handleSort('per')}>PER</th>
                      <th className="num sortable" onClick={() => handleSort('tsPct')}>TS%</th>
                      <th className="num sortable" onClick={() => handleSort('efgPct')}>eFG%</th>
                      <th className="num sortable" onClick={() => handleSort('usgPct')}>USG%</th>
                      <th className="num sortable" onClick={() => handleSort('astPct')}>AST%</th>
                      <th className="num sortable" onClick={() => handleSort('orbPct')}>ORB%</th>
                      <th className="num sortable" onClick={() => handleSort('drbPct')}>DRB%</th>
                      <th className="num sortable" onClick={() => handleSort('tovPct')}>TOV%</th>
                      <th className="num sortable" onClick={() => handleSort('ortgInd')}>ORtg</th>
                      <th className="num sortable" onClick={() => handleSort('obpm')}>OBPM</th>
                      <th className="num sortable" onClick={() => handleSort('dbpm')}>DBPM</th>
                      <th className="num sortable" onClick={() => handleSort('bpm')}>BPM</th>
                      <th className="num sortable" onClick={() => handleSort('vorp')}>VORP</th>
                      <th className="num sortable" onClick={() => handleSort('ws')}>WS</th>
                    </>
                  ) : (
                    <>
                      <th className="num sortable" onClick={() => handleSort('defFgPct')}>Def FG%</th>
                      <th className="num sortable" onClick={() => handleSort('defRimFgPct')}>Rim Def FG%</th>
                      <th className="num sortable" onClick={() => handleSort('rimDefPg')}>Rim Def/G</th>
                      <th className="num sortable" onClick={() => handleSort('def3pPct')}>Def 3P%</th>
                      <th className="num sortable" onClick={() => handleSort('blowByPct')}>Blow-By%</th>
                      <th className="num sortable" onClick={() => handleSort('offBlowByPct')}>Off Blow-By%</th>
                      <th className="num sortable" onClick={() => handleSort('deflPg')}>Defl/G</th>
                      <th className="num sortable" onClick={() => handleSort('contestPg')}>Contest/G</th>
                      <th className="num sortable" onClick={() => handleSort('drivesPg')}>Drives/G</th>
                      <th className="num sortable" onClick={() => handleSort('potAstPg')}>Pot AST/G</th>
                      <th className="num sortable" onClick={() => handleSort('loosePg')}>Loose/G</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={20} className="text-center text-muted" style={{ padding: 28 }}>
                      No player stats recorded yet — play or simulate games in Franchise mode to populate Traditional, Advanced, and Defensive Tracking stats.
                    </td>
                  </tr>
                ) : filtered.map(({ p, team, d }) => (
                  <tr key={p.id} className={`clickable ${p.teamId === league.userTeamId ? 'user-row' : ''}`} onClick={() => onOpenPlayer(p)}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td className="text-secondary">{team?.abbr || 'FA'}</td>
                    <td className="text-muted">{p.pos}</td>
                    <td className="num">{d.gp}</td>
                    <td className="num">{fmtNum(d.mpg)}</td>
                    {statMode === 'trad' ? (
                      <>
                        <td className="num" style={{ fontWeight: 700 }}>{fmtNum(d.ppg)}</td>
                        <td className="num">{fmtNum(d.rpg)}</td>
                        <td className="num">{fmtNum(d.apg)}</td>
                        <td className="num">{fmtNum(d.spg)}</td>
                        <td className="num">{fmtNum(d.bpg)}</td>
                        <td className="num">{fmtNum(d.tpg)}</td>
                        <td className="num">{fmtPct(d.fgPct)}%</td>
                        <td className="num">{fmtPct(d.tpPct)}%</td>
                        <td className="num">{fmtPct(d.ftPct)}%</td>
                      </>
                    ) : statMode === 'adv' ? (
                      <>
                        <td className="num text-gold" style={{ fontWeight: 700 }}>{fmtNum(d.per)}</td>
                        <td className="num">{fmtPct(d.tsPct)}%</td>
                        <td className="num">{fmtPct(d.efgPct)}%</td>
                        <td className="num">{fmtPct(d.usgPct)}%</td>
                        <td className="num">{fmtPct(d.astPct)}%</td>
                        <td className="num">{fmtPct(d.orbPct)}%</td>
                        <td className="num">{fmtPct(d.drbPct)}%</td>
                        <td className="num">{fmtPct(d.tovPct)}%</td>
                        <td className="num">{fmtNum(d.ortgInd, 1)}</td>
                        <td className={`num ${d.obpm >= 0 ? 'text-win' : 'text-loss'}`}>{d.obpm >= 0 ? '+' : ''}{fmtNum(d.obpm)}</td>
                        <td className={`num ${d.dbpm >= 0 ? 'text-win' : 'text-loss'}`}>{d.dbpm >= 0 ? '+' : ''}{fmtNum(d.dbpm)}</td>
                        <td className={`num ${d.bpm >= 0 ? 'text-win' : 'text-loss'}`}>{d.bpm >= 0 ? '+' : ''}{fmtNum(d.bpm)}</td>
                        <td className="num">{fmtNum(d.vorp)}</td>
                        <td className="num">{fmtNum(d.ws)}</td>
                      </>
                    ) : (
                      <>
                        <td className="num">{fmtPct(d.defFgPct)}%</td>
                        <td className="num">{fmtPct(d.defRimFgPct)}%</td>
                        <td className="num" style={{ fontWeight: 700 }}>{fmtNum(d.rimDefPg)}</td>
                        <td className="num">{fmtPct(d.def3pPct)}%</td>
                        <td className="num">{fmtPct(d.blowByPct)}%</td>
                        <td className="num">{fmtPct(d.offBlowByPct)}%</td>
                        <td className="num">{fmtNum(d.deflPg)}</td>
                        <td className="num">{fmtNum(d.contestPg)}</td>
                        <td className="num">{fmtNum(d.drivesPg)}</td>
                        <td className="num">{fmtNum(d.potAstPg)}</td>
                        <td className="num">{fmtNum(d.loosePg)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'teams' && (
        <div className="stack-md">
          <div className="panel panel-pad stack-sm">
            <div className="panel-title"><BarChart3 size={16} className="text-gold" /> Offensive vs. Defensive Rating Map</div>
            {renderScatter()}
          </div>
          <div className="panel table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Team</th><th className="num">W-L</th><th className="num">PPG</th><th className="num">OPP</th>
                  <th className="num">ORtg</th><th className="num">DRtg</th><th className="num">NetRtg</th>
                  <th className="num">Pace</th><th className="num">eFG%</th><th className="num">3PAR</th>
                  <th className="num">3P%</th><th className="num">TOV%</th><th className="num">ORB%</th><th className="num">FTR</th>
                </tr>
              </thead>
              <tbody>
                {teamRows.map(({ t, d }) => (
                  <tr key={t.id} className={t.id === league.userTeamId ? 'user-row' : ''}>
                    <td><div className="row" style={{ gap: 8 }}><TeamSwatch team={t} size="sm" /><span style={{ fontWeight: 600 }}>{t.name}</span></div></td>
                    <td className="num">{d.w}-{d.l}</td>
                    <td className="num">{d.gp ? fmtNum(d.ppg) : '—'}</td>
                    <td className="num">{d.gp ? fmtNum(d.oppPpg) : '—'}</td>
                    <td className="num">{d.gp ? fmtNum(d.ortg) : '—'}</td>
                    <td className="num">{d.gp ? fmtNum(d.drtg) : '—'}</td>
                    <td className={`num ${d.netRtg > 0 ? 'text-win' : d.netRtg < 0 ? 'text-loss' : ''}`} style={{ fontWeight: 700 }}>{d.gp ? `${d.netRtg > 0 ? '+' : ''}${fmtNum(d.netRtg)}` : '—'}</td>
                    <td className="num">{d.gp ? fmtNum(d.pace) : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.efgPct)}%` : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.tpar)}%` : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.tpPct)}%` : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.tovPct)}%` : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.orbPct)}%` : '—'}</td>
                    <td className="num">{d.gp ? `${fmtPct(d.ftRate)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'awards' && (
        <div className="grid-2">
          {[
            { title: 'MVP Ladder', list: ladders.mvp },
            { title: 'Defensive Player of the Year', list: ladders.dpoy },
            { title: 'Rookie of the Year', list: ladders.roy },
            { title: 'Sixth Man of the Year', list: ladders.smoy },
            { title: 'Most Improved Player', list: ladders.mip },
          ].map(aw => (
            <div key={aw.title} className="panel panel-pad stack-sm">
              <div className="panel-title"><Award size={15} className="text-gold" /> {aw.title}</div>
              {aw.list.length === 0 ? <div className="text-muted" style={{ fontSize: 12 }}>Sim games to generate award race.</div> : aw.list.map((item, idx) => (
                <div key={item.player.id} className="row-between clickable" style={{ padding: '7px 0', borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }} onClick={() => onOpenPlayer(item.player)}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="font-display" style={{ fontSize: 18, fontWeight: 800, color: idx === 0 ? 'var(--accent-gold)' : 'var(--text-muted)', width: 18 }}>{idx + 1}</span>
                    <TeamSwatch team={item.team} size="sm" />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{item.player.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.player.pos} · {item.team?.record.wins}-{item.team?.record.losses}</div>
                    </div>
                  </div>
                  <div className="font-mono text-secondary" style={{ fontSize: 11.5 }}>
                    {fmtNum(item.d.ppg)} / {fmtNum(item.d.rpg)} / {fmtNum(item.d.apg)}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
