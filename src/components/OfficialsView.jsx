import React, { useMemo, useState } from 'react';
import { Shield, Flame, Search, X, ArrowUpDown, Award, AlertTriangle } from 'lucide-react';
import { REF_TRAIT_DEFS, ensureLeagueReferees, calcRefGrade, PLAYOFF_REF_POOL_SIZE } from '../game/refereeEngine.js';
import { useBackHandler } from '../game/backNavigation.js';

function ratingColor(v) {
  if (v >= 85) return 'var(--accent-gold)';
  if (v >= 72) return 'var(--accent-win)';
  if (v >= 55) return 'var(--accent-info)';
  return 'var(--accent-loss)';
}

function tierBadgeClass(tier) {
  if (tier === 'Senior') return 'tag-gold';
  if (tier === 'Rookie') return 'tag-info';
  return 'tag-win';
}

function pctStr(num, den) {
  if (!den) return '—';
  return `${((num / den) * 100).toFixed(1)}%`;
}

export default function OfficialsView({ league }) {
  const refs = ensureLeagueReferees(league);
  const [tierFilter, setTierFilter] = useState('All'); // All | Playoff35 | Senior | Veteran | Rookie
  const [statsMode, setStatsMode] = useState('season'); // season | career
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('ovr');
  const [sortDir, setSortDir] = useState('desc');
  const [selectedId, setSelectedId] = useState(null);

  useBackHandler(Boolean(selectedId), () => { setSelectedId(null); return true; }, 360);

  const summary = useMemo(() => {
    const seniors = refs.filter(r => r.tier === 'Senior').length;
    const vets = refs.filter(r => r.tier === 'Veteran').length;
    const rookies = refs.filter(r => r.tier === 'Rookie').length;
    let totalChecks = 0, totalCorrect = 0, totalTechs = 0, totalEscalations = 0, totalControversies = 0, totalGames = 0;
    for (const r of refs) {
      const s = statsMode === 'career' ? r.careerStats : r.seasonStats;
      totalChecks += s?.totalChecks || 0;
      totalCorrect += s?.correctCalls || 0;
      totalTechs += s?.techsCalled || 0;
      totalEscalations += s?.escalations || 0;
      totalControversies += s?.controversies || 0;
      totalGames += s?.games || 0;
    }
    return { seniors, vets, rookies, totalChecks, totalCorrect, totalTechs, totalEscalations, totalControversies, avgAcc: totalChecks ? ((totalCorrect / totalChecks) * 100).toFixed(1) : '—', crewGames: Math.round(totalGames / 3) };
  }, [refs, statsMode]);

  const handleSort = (key) => {
    if (sortBy === key) setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortBy(key); setSortDir('desc'); }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = refs.filter(r => {
      if (tierFilter === 'Playoff35' && !r.playoffEligible) return false;
      else if (tierFilter !== 'All' && tierFilter !== 'Playoff35' && r.tier !== tierFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !String(r.number).includes(q)) return false;
      return true;
    });
    const getVal = (r) => {
      const s = statsMode === 'career' ? r.careerStats : r.seasonStats;
      switch (sortBy) {
        case 'ovr': return r.ovr;
        case 'grade': return calcRefGrade(r).score;
        case 'age': return r.age;
        case 'exp': return r.exp;
        case 'games': return s?.games || 0;
        case 'accPct': return s?.totalChecks ? s.correctCalls / s.totalChecks : 0;
        case 'fouls': return s?.games ? s.foulsCalled / s.games : 0;
        case 'techs': return s?.techsCalled || 0;
        case 'heat': return s?.games ? s.heatSum / s.games : 0;
        case 'accuracy':
        case 'whistleTightness':
        case 'consistency':
        case 'techThreshold':
        case 'gameControl':
        case 'starDeference':
        case 'homeCrowdSusceptibility':
        case 'composure':
        case 'stamina':
        case 'grudgeMemory':
          return r.ratings?.[sortBy] ?? 0;
        default: return r.ovr;
      }
    };
    list.sort((a, b) => (sortDir === 'desc' ? getVal(b) - getVal(a) : getVal(a) - getVal(b)));
    return list;
  }, [refs, tierFilter, search, sortBy, sortDir, statsMode]);

  const selectedRef = refs.find(r => r.id === selectedId) || null;
  const selStats = selectedRef ? (statsMode === 'career' ? selectedRef.careerStats : selectedRef.seasonStats) : null;

  return (
    <div className="stack-lg">
      {/* Header KPI strip */}
      <div className="panel panel-pad stack-md">
        <div className="row-between row-wrap" style={{ gap: 10 }}>
          <div>
            <div className="eyebrow">NBA Officiating Staff · {refs.length} Active Officials · Top {PLAYOFF_REF_POOL_SIZE} Earn Playoffs</div>
            <h2 className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.05, marginTop: 2 }}>
              Referee Crew &amp; Ratings
            </h2>
          </div>
          <div className="seg-tabs">
            <button className={`seg-tab ${statsMode === 'season' ? 'active' : ''}`} onClick={() => setStatsMode('season')}>Season Stats</button>
            <button className={`seg-tab ${statsMode === 'career' ? 'active' : ''}`} onClick={() => setStatsMode('career')}>Career Stats</button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi">
            <div className="kpi-label">Senior Crew Chiefs</div>
            <div className="kpi-value text-gold">{summary.seniors}</div>
            <div className="kpi-sub">12+ yrs exp</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Veterans / Rookies</div>
            <div className="kpi-value">{summary.vets} <span className="text-muted" style={{ fontSize: 16 }}>/</span> <span className="text-info">{summary.rookies}</span></div>
            <div className="kpi-sub">Top {PLAYOFF_REF_POOL_SIZE} call Playoffs</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">League Call Accuracy</div>
            <div className="kpi-value text-win">{summary.avgAcc}{summary.avgAcc !== '—' ? '%' : ''}</div>
            <div className="kpi-sub">{summary.totalChecks.toLocaleString()} contact checks</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Techs / L2M Drama</div>
            <div className="kpi-value">{summary.totalTechs} <span className="text-muted" style={{ fontSize: 16 }}>/</span> <span className="text-loss">{summary.totalControversies}</span></div>
            <div className="kpi-sub">{summary.totalEscalations} games Heat 70+</div>
          </div>
        </div>
      </div>

      {/* Filters & search */}
      <div className="panel panel-pad row-between row-wrap" style={{ gap: 10 }}>
        <div className="seg-tabs">
          {[
            ['All', `All (${refs.length})`],
            ['Playoff35', `Playoff Pool (${PLAYOFF_REF_POOL_SIZE})`],
            ['Senior', `Senior (${refs.filter(r => r.tier === 'Senior').length})`],
            ['Veteran', `Veteran (${refs.filter(r => r.tier === 'Veteran').length})`],
            ['Rookie', `Rookie (${refs.filter(r => r.tier === 'Rookie').length})`],
          ].map(([t, lbl]) => (
            <button key={t} className={`seg-tab ${tierFilter === t ? 'active' : ''}`} onClick={() => setTierFilter(t)}>
              {lbl}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, minWidth: 200 }}>
          <Search size={14} className="text-muted" />
          <input
            type="text"
            placeholder="Search name or #..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              padding: '6px 10px', borderRadius: 7, background: 'var(--bg-input)',
              color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: 12.5, width: 180,
            }}
          />
        </div>
      </div>

      {/* Main Officials Table */}
      <div className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Official</th>
                <th>Tier</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('age')}>Age</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('exp')}>Exp</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('ovr')}>OVR <ArrowUpDown size={10} /></th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('grade')}>Grd</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('accuracy')}>ACC</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('whistleTightness')}>TGH</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('consistency')}>CON</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('techThreshold')}>TCH</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('gameControl')}>CTL</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('starDeference')}>STR</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('homeCrowdSusceptibility')}>HME</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('composure')}>CMP</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('stamina')}>STM</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('grudgeMemory')}>GRD</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('games')}>GP</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('accPct')}>Call%</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('techs')}>T</th>
                <th className="num" style={{ cursor: 'pointer' }} onClick={() => handleSort('heat')}>Heat</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const s = statsMode === 'career' ? r.careerStats : r.seasonStats;
                const avgHeat = s?.games ? Math.round(s.heatSum / s.games) : 0;
                const rt = r.ratings;
                const grd = calcRefGrade(r);
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    style={{ cursor: 'pointer' }}
                    className={selectedId === r.id ? 'user-row' : ''}
                  >
                    <td className="tabular text-muted" style={{ fontSize: 11.5 }}>{r.number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.name}</div>
                      <div className="row-wrap" style={{ gap: 4, marginTop: 1 }}>
                        {r.isCrewChiefEligible && <span className="text-gold" style={{ fontSize: 9.5 }}>Chief</span>}
                        {r.playoffEligible && <span className="text-win" style={{ fontSize: 9.5 }}>· Playoff 35</span>}
                      </div>
                    </td>
                    <td><span className={`tag ${tierBadgeClass(r.tier)}`} style={{ fontSize: 10 }}>{r.tier}</span></td>
                    <td className="num tabular">{r.age}</td>
                    <td className="num tabular">{r.exp === 0 ? 'R' : r.exp}</td>
                    <td className="num tabular" style={{ fontWeight: 800, color: ratingColor(r.ovr) }}>{r.ovr}</td>
                    <td className="num tabular" style={{ fontWeight: 800, color: grd.color }}>{grd.letter}</td>
                    <td className="num tabular" style={{ color: ratingColor(rt.accuracy) }}>{rt.accuracy}</td>
                    <td className="num tabular">{rt.whistleTightness}</td>
                    <td className="num tabular" style={{ color: ratingColor(rt.consistency) }}>{rt.consistency}</td>
                    <td className="num tabular">{rt.techThreshold}</td>
                    <td className="num tabular" style={{ color: ratingColor(rt.gameControl) }}>{rt.gameControl}</td>
                    <td className="num tabular">{rt.starDeference}</td>
                    <td className="num tabular">{rt.homeCrowdSusceptibility}</td>
                    <td className="num tabular" style={{ color: ratingColor(rt.composure) }}>{rt.composure}</td>
                    <td className="num tabular" style={{ color: ratingColor(rt.stamina) }}>{rt.stamina}</td>
                    <td className="num tabular">{rt.grudgeMemory}</td>
                    <td className="num tabular">{s?.games || 0}</td>
                    <td className="num tabular">{pctStr(s?.correctCalls || 0, s?.totalChecks || 0)}</td>
                    <td className="num tabular">{s?.techsCalled || 0}</td>
                    <td className="num tabular" style={{ color: avgHeat >= 60 ? 'var(--accent-loss)' : avgHeat >= 40 ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
                      {s?.games ? avgHeat : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offseason ref turnover note */}
      {Array.isArray(league.lastRefProgression) && league.lastRefProgression.length > 0 && (
        <div className="panel panel-pad stack-sm">
          <div className="eyebrow text-gold">Last Offseason Officiating Changes</div>
          <div className="row-wrap" style={{ gap: 8, fontSize: 12 }}>
            {league.lastRefProgression.slice(0, 12).map((ev, i) => (
              <span key={i} className={`tag ${ev.type === 'retire' ? 'tag-loss' : ev.type === 'hire' ? 'tag-info' : ev.type === 'rise' ? 'tag-win' : 'tag-gold'}`}>
                {ev.type === 'retire' && `Retired: ${ev.name} (${ev.age})`}
                {ev.type === 'hire' && `Hired Rookie: ${ev.name} (${ev.ovr})`}
                {ev.type === 'rise' && `${ev.name} ${ev.oldOvr}→${ev.newOvr}`}
                {ev.type === 'fall' && `${ev.name} ${ev.oldOvr}→${ev.newOvr}`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Referee Profile Modal */}
      {selectedRef && (
        <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
          <div className="modal-card wide" onClick={e => e.stopPropagation()}>
            <div className="panel-header" style={{ padding: '16px 20px' }}>
              <div className="row" style={{ gap: 12 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: 'repeating-linear-gradient(90deg, #1b1b1d 0px, #1b1b1d 7px, #f4f4f5 7px, #f4f4f5 14px)',
                  border: '2px solid var(--accent-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: 16, color: '#0b0c10', textShadow: '0 0 6px #fff, 0 0 6px #fff',
                }}>
                  #{selectedRef.number}
                </div>
                <div>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <h2 className="font-display" style={{ fontSize: 26, fontWeight: 800, lineHeight: 1 }}>
                      {selectedRef.name}
                    </h2>
                    <span className={`tag ${tierBadgeClass(selectedRef.tier)}`}>{selectedRef.tier}</span>
                    {selectedRef.isCrewChiefEligible && <span className="tag tag-gold"><Shield size={11} /> Crew Chief</span>}
                    <span className="tag tag-win">OVR {selectedRef.ovr}</span>
                  </div>
                  <div className="text-secondary" style={{ fontSize: 12.5, marginTop: 4 }}>
                    Age {selectedRef.age} · {selectedRef.exp === 0 ? 'Rookie Year' : `${selectedRef.exp} yrs experience`} · Hired {selectedRef.hireYear}
                  </div>
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedId(null)}><X size={18} /></button>
            </div>

            <div style={{ padding: '16px 22px 22px' }} className="stack-md">
              {/* 10 Ratings */}
              <div className="grid-2" style={{ gap: 10 }}>
                {REF_TRAIT_DEFS.map(def => {
                  const val = selectedRef.ratings[def.key] ?? 50;
                  return (
                    <div key={def.key} className="panel panel-pad stack-sm" style={{ padding: '10px 12px', gap: 5 }}>
                      <div className="row-between">
                        <span style={{ fontWeight: 600, fontSize: 12.5 }}>{def.label}</span>
                        <span className="tabular" style={{ fontWeight: 800, color: ratingColor(val) }}>{val}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-input)', overflow: 'hidden' }}>
                        <div style={{ width: `${val}%`, height: '100%', background: ratingColor(val), borderRadius: 99 }} />
                      </div>
                      <div className="text-muted" style={{ fontSize: 11 }}>{def.desc}</div>
                    </div>
                  );
                })}
              </div>

              {/* Season / Career Stats Summary */}
              <div className="panel panel-pad stack-sm">
                <div className="row-between">
                  <div className="eyebrow text-gold">{statsMode === 'career' ? 'Career' : 'Current Season'} Officiating Stats</div>
                  <div className="seg-tabs">
                    <button className={`seg-tab ${statsMode === 'season' ? 'active' : ''}`} onClick={() => setStatsMode('season')}>Season</button>
                    <button className={`seg-tab ${statsMode === 'career' ? 'active' : ''}`} onClick={() => setStatsMode('career')}>Career</button>
                  </div>
                </div>
                <div className="kpi-grid">
                  <div className="kpi"><div className="kpi-label">Games (Chief)</div><div className="kpi-value">{selStats.games} <span className="text-muted" style={{ fontSize: 14 }}>({selStats.crewChiefGames})</span></div></div>
                  <div className="kpi"><div className="kpi-label">Call Accuracy</div><div className="kpi-value text-win">{pctStr(selStats.correctCalls, selStats.totalChecks)}</div><div className="kpi-sub">{selStats.missedCalls} missed · {selStats.phantomCalls} phantom</div></div>
                  <div className="kpi"><div className="kpi-label">Close-Game Acc</div><div className="kpi-value">{pctStr(selStats.closeGameCorrect, selStats.closeGameChecks)}</div><div className="kpi-sub">{selStats.closeGameChecks} clutch checks</div></div>
                  <div className="kpi"><div className="kpi-label">Techs / Ejections</div><div className="kpi-value">{selStats.techsCalled} <span className="text-muted" style={{ fontSize: 14 }}>/ {selStats.ejections}</span></div><div className="kpi-sub">Flagrants: {selStats.flagrants}</div></div>
                  <div className="kpi"><div className="kpi-label">Home / Away Fouls</div><div className="kpi-value">{selStats.homeFouls} <span className="text-muted" style={{ fontSize: 14 }}>/ {selStats.awayFouls}</span></div><div className="kpi-sub">{selStats.games ? `${(selStats.foulsCalled / selStats.games).toFixed(1)}/gm` : '—'}</div></div>
                  <div className="kpi"><div className="kpi-label">Avg / Peak Heat</div><div className="kpi-value text-gold">{selStats.games ? Math.round(selStats.heatSum / selStats.games) : 0} <span className="text-muted" style={{ fontSize: 14 }}>/ {selStats.peakHeat}</span></div><div className="kpi-sub">{selStats.escalations} games ≥ 70</div></div>
                  <div className="kpi"><div className="kpi-label">Challenges (OVT)</div><div className="kpi-value">{selStats.challengesAgainst || 0} <span className="text-loss" style={{ fontSize: 14 }}>({selStats.overturnedCalls || 0})</span></div><div className="kpi-sub">{selStats.challengesAgainst ? `${Math.round(((selStats.overturnedCalls || 0) / selStats.challengesAgainst) * 100)}% overturned` : 'No reviews yet'}</div></div>
                </div>
              </div>

              {/* Active Grudge Memory */}
              <div className="panel panel-pad stack-sm">
                <div className="eyebrow"><AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Grudge Memory &amp; Past Run-Ins</div>
                {Object.keys(selectedRef.grudges || {}).length === 0 ? (
                  <div className="text-muted" style={{ fontSize: 12 }}>No active player or coach grudges recorded yet.</div>
                ) : (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {Object.entries(selectedRef.grudges)
                      .sort((a, b) => b[1].level - a[1].level)
                      .map(([eid, g]) => (
                        <span key={eid} className={`tag ${g.level >= 40 ? 'tag-loss' : 'tag-gold'}`}>
                          <Flame size={10} /> {g.label}: {g.level}/100
                        </span>
                      ))}
                  </div>
                )}
              </div>

              {/* Career History */}
              {selectedRef.careerHistory?.length > 0 && (
                <div className="panel panel-pad stack-sm">
                  <div className="eyebrow"><Award size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Career Year-by-Year</div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Year</th><th className="num">Age</th><th className="num">OVR</th>
                          <th className="num">GP</th><th className="num">Call%</th>
                          <th className="num">Missed</th><th className="num">Phantom</th>
                          <th className="num">T</th><th className="num">EJ</th><th className="num">Avg Heat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...selectedRef.careerHistory].reverse().map(h => (
                          <tr key={h.year}>
                            <td>{h.year}</td>
                            <td className="num tabular">{h.age}</td>
                            <td className="num tabular" style={{ fontWeight: 700, color: ratingColor(h.ovr) }}>{h.ovr}</td>
                            <td className="num tabular">{h.games}</td>
                            <td className="num tabular">{pctStr(h.correctCalls, h.totalChecks)}</td>
                            <td className="num tabular">{h.missedCalls}</td>
                            <td className="num tabular">{h.phantomCalls}</td>
                            <td className="num tabular">{h.techsCalled}</td>
                            <td className="num tabular">{h.ejections}</td>
                            <td className="num tabular">{h.games ? Math.round(h.heatSum / h.games) : 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
