import React, { useState } from 'react';
import { Trophy, FastForward, Gamepad2 } from 'lucide-react';
import { getStandings } from '../game/franchiseEngine.js';
import { fmtNum } from '../game/analytics.js';
import { TeamSwatch } from './Shared.jsx';

export function ScheduleStandingsView({
  league,
  onOpenBoxScore,
  onPlayGame,
  onSimPlayIn,
  onSimPlayoffRound,
  onSimAllPlayoffs,
  onSimSeriesGame,
}) {
  const [tab, setTab] = useState(league.phase === 'playin' || league.phase === 'playoffs' ? 'bracket' : 'standings');
  const [conf, setConf] = useState('East');

  const standings = getStandings(league, conf === 'League' ? null : conf);
  const myGames = league.schedule
    .filter(g => g.homeId === league.userTeamId || g.awayId === league.userTeamId)
    .sort((a, b) => a.day - b.day);

  const renderSeriesCard = (s) => {
    const hi = league.teams.find(t => t.id === s.highId);
    const lo = league.teams.find(t => t.id === s.lowId);
    const done = !!s.winnerId;
    return (
      <div key={s.id} className="panel panel-pad stack-sm" style={{ borderColor: (s.highId === league.userTeamId || s.lowId === league.userTeamId) ? 'rgba(229,163,67,0.45)' : 'var(--border-subtle)', padding: '12px 14px' }}>
        <div className="row-between">
          <span className="eyebrow">{s.conf} {s.round === 4 ? 'Finals' : `R${s.round}`}</span>
          {done ? <span className="tag tag-win">Final</span> : <span className="tag tag-gold">Best of 7</span>}
        </div>
        <div className="row-between" style={{ padding: '4px 0', fontWeight: s.winnerId === s.highId ? 800 : 500 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="text-muted" style={{ width: 14, fontSize: 11 }}>{s.highSeed}</span>
            <TeamSwatch team={hi} size="sm" />
            <span>{hi?.name}</span>
          </div>
          <span className="font-display tabular" style={{ fontSize: 22, fontWeight: 800, color: s.winnerId === s.highId ? 'var(--accent-gold)' : 'inherit' }}>{s.highWins}</span>
        </div>
        <div className="row-between" style={{ padding: '4px 0', fontWeight: s.winnerId === s.lowId ? 800 : 500 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="text-muted" style={{ width: 14, fontSize: 11 }}>{s.lowSeed}</span>
            <TeamSwatch team={lo} size="sm" />
            <span>{lo?.name}</span>
          </div>
          <span className="font-display tabular" style={{ fontSize: 22, fontWeight: 800, color: s.winnerId === s.lowId ? 'var(--accent-gold)' : 'inherit' }}>{s.lowWins}</span>
        </div>
        {!done && (
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onSimSeriesGame(s.id)}>Sim G{s.games.length + 1}</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="stack-lg">
      <div className="row-between row-wrap">
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'standings' ? 'active' : ''}`} onClick={() => setTab('standings')}>Standings &amp; NetRtg</button>
          <button className={`seg-tab ${tab === 'schedule' ? 'active' : ''}`} onClick={() => setTab('schedule')}>My Schedule ({myGames.filter(g => g.played).length}/{myGames.length})</button>
          <button className={`seg-tab ${tab === 'bracket' ? 'active' : ''}`} onClick={() => setTab('bracket')}>Play-In &amp; Playoffs</button>
        </div>
        {tab === 'standings' && (
          <div className="seg-tabs">
            {['East', 'West', 'League'].map(c => (
              <button key={c} className={`seg-tab ${conf === c ? 'active' : ''}`} onClick={() => setConf(c)}>{c}</button>
            ))}
          </div>
        )}
      </div>

      {tab === 'standings' && (
        <div className="panel table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Team</th>
                <th className="num">W</th>
                <th className="num">L</th>
                <th className="num">PCT</th>
                <th className="num">GB</th>
                <th className="num">HOME</th>
                <th className="num">AWAY</th>
                <th className="num">L10</th>
                <th className="num">STRK</th>
                <th className="num">ORtg</th>
                <th className="num">DRtg</th>
                <th className="num">NetRtg</th>
                <th className="num">Pace</th>
                <th className="num">Exp W</th>
              </tr>
            </thead>
            <tbody>
              {standings.map(({ team, d, seed, gb }) => {
                const isMine = team.id === league.userTeamId;
                const l10w = team.record.last10.filter(x => x === 'W').length;
                const l10l = team.record.last10.length - l10w;
                return (
                  <tr key={team.id} className={isMine ? 'user-row' : ''} style={{ borderBottom: conf !== 'League' && (seed === 6 || seed === 10) ? '2px dashed rgba(229,163,67,0.35)' : undefined }}>
                    <td className="num text-muted">{seed}</td>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <TeamSwatch team={team} size="sm" />
                        <span style={{ fontWeight: isMine ? 700 : 500 }}>{team.city} {team.name}</span>
                        <span className="text-muted" style={{ fontSize: 10.5 }}>{team.status}</span>
                      </div>
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>{d.w}</td>
                    <td className="num">{d.l}</td>
                    <td className="num">{d.winPct.toFixed(3).replace(/^0/, '')}</td>
                    <td className="num text-muted">{gb === 0 ? '—' : gb.toFixed(1)}</td>
                    <td className="num text-secondary">{team.record.homeW}-{team.record.homeL}</td>
                    <td className="num text-secondary">{team.record.awayW}-{team.record.awayL}</td>
                    <td className="num">{l10w}-{l10l}</td>
                    <td className={`num ${team.record.streak > 0 ? 'text-win' : team.record.streak < 0 ? 'text-loss' : ''}`}>
                      {team.record.streak > 0 ? `W${team.record.streak}` : team.record.streak < 0 ? `L${Math.abs(team.record.streak)}` : '—'}
                    </td>
                    <td className="num">{d.gp ? fmtNum(d.ortg) : '—'}</td>
                    <td className="num">{d.gp ? fmtNum(d.drtg) : '—'}</td>
                    <td className={`num ${d.netRtg > 0 ? 'text-win' : d.netRtg < 0 ? 'text-loss' : ''}`} style={{ fontWeight: 600 }}>
                      {d.gp ? `${d.netRtg > 0 ? '+' : ''}${fmtNum(d.netRtg)}` : '—'}
                    </td>
                    <td className="num text-secondary">{d.gp ? fmtNum(d.pace) : '—'}</td>
                    <td className="num text-muted">{d.gp ? fmtNum(d.expWins) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'schedule' && (
        <div className="panel table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Day</th><th>Matchup</th><th>Type</th><th>Result</th><th className="text-right">Action</th></tr>
            </thead>
            <tbody>
              {myGames.map(g => {
                const isHome = g.homeId === league.userTeamId;
                const oppId = isHome ? g.awayId : g.homeId;
                const opp = league.teams.find(t => t.id === oppId);
                const myPts = isHome ? g.homeScore : g.awayScore;
                const oppPts = isHome ? g.awayScore : g.homeScore;
                const won = myPts > oppPts;
                return (
                  <tr key={g.id}>
                    <td className="font-mono text-muted">D{g.day}</td>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <TeamSwatch team={opp} size="sm" />
                        <span style={{ fontWeight: 600 }}>{isHome ? 'vs' : '@'} {opp?.city} {opp?.name}</span>
                      </div>
                    </td>
                    <td><span className="tag" style={{ textTransform: 'capitalize' }}>{g.type}</span></td>
                    <td>
                      {g.played ? (
                        <span className={`font-mono ${won ? 'text-win' : 'text-loss'}`} style={{ fontWeight: 600 }}>
                          {won ? 'W' : 'L'} {myPts}-{oppPts}{g.ot ? ` (${g.ot}OT)` : ''}
                        </span>
                      ) : <span className="text-muted">Upcoming</span>}
                    </td>
                    <td className="text-right">
                      {g.played ? (
                        <button className="btn btn-sm" onClick={() => onOpenBoxScore(g)}>Box Score</button>
                      ) : (
                        <button className="btn btn-sm btn-primary" onClick={() => onPlayGame(g)}>
                          <Gamepad2 size={12} /> Play
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bracket' && (
        <div className="stack-md">
          {league.phase === 'regular' && (
            <div className="panel panel-pad text-center" style={{ padding: 40 }}>
              <Trophy size={36} className="text-gold" style={{ marginBottom: 10 }} />
              <div className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>Postseason Awaits</div>
              <p className="text-secondary" style={{ marginTop: 6 }}>Finish the 82-game regular season to unlock the Play-In Tournament and Best-of-7 Playoffs.</p>
            </div>
          )}

          {league.phase === 'playin' && league.playIn && (
            <div className="panel panel-pad stack-md">
              <div className="row-between">
                <div className="panel-title">Play-In Tournament (Seeds 7–10)</div>
                <button className="btn btn-primary" onClick={onSimPlayIn}>
                  <FastForward size={14} /> Sim Play-In &amp; Set Bracket
                </button>
              </div>
              <div className="grid-2">
                {['East', 'West'].map(c => (
                  <div key={c} className="stack-sm">
                    <div className="eyebrow">{c}ern Conference</div>
                    <div className="panel panel-pad" style={{ background: 'var(--bg-elevated)' }}>7v8: {league.playIn[c].game78.homeId} vs {league.playIn[c].game78.awayId}</div>
                    <div className="panel panel-pad" style={{ background: 'var(--bg-elevated)' }}>9v10: {league.playIn[c].game910.homeId} vs {league.playIn[c].game910.awayId}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {league.playoffs && (
            <div className="stack-md">
              {league.phase === 'playoffs' && (
                <div className="panel panel-pad row-between row-wrap">
                  <div className="panel-title"><Trophy size={16} className="text-gold" /> Round {league.playoffs.round} Active</div>
                  <div className="row">
                    <button className="btn btn-sm" onClick={onSimPlayoffRound}>Sim Current Round</button>
                    <button className="btn btn-sm btn-primary" onClick={onSimAllPlayoffs}>Sim Remaining Playoffs</button>
                  </div>
                </div>
              )}

              {league.playoffs.championId && (
                <div className="panel panel-pad row-between" style={{ borderColor: 'var(--accent-gold)', background: 'var(--accent-gold-soft)' }}>
                  <div className="row" style={{ gap: 14 }}>
                    <TeamSwatch team={league.teams.find(t => t.id === league.playoffs.championId)} size="lg" />
                    <div>
                      <div className="eyebrow text-gold">{league.seasonYear} Champions</div>
                      <div className="font-display" style={{ fontSize: 30, fontWeight: 800 }}>
                        {league.teams.find(t => t.id === league.playoffs.championId)?.city} {league.teams.find(t => t.id === league.playoffs.championId)?.name}
                      </div>
                    </div>
                  </div>
                  <Trophy size={32} className="text-gold" />
                </div>
              )}

              {[4, 3, 2, 1].filter(r => league.playoffs.rounds[r]?.length > 0).map(r => (
                <div key={r} className="stack-sm">
                  <div className="eyebrow">{r === 4 ? 'Championship Finals' : r === 3 ? 'Conference Finals' : r === 2 ? 'Conference Semifinals' : 'First Round'}</div>
                  <div className={r === 4 ? 'grid-2' : r === 3 ? 'grid-2' : 'grid-3'} style={{ gridTemplateColumns: r === 4 ? 'minmax(280px, 420px)' : undefined }}>
                    {league.playoffs.rounds[r].map(renderSeriesCard)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
