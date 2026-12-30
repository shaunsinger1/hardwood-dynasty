import React, { useState } from 'react';
import { Trophy, FastForward, Gamepad2, Award, Clock } from 'lucide-react';
import {
  getStandings, getDivisionStandings, getDivisionWinners, CONFERENCE_DIVISIONS,
  isUserControlledTeam, getUserTeamIds, getEarliestUnplayedUserGame,
} from '../game/franchiseEngine.js';
import {
  compareGamesChrono, formatGameDate, formatTipTime, getGameHoliday,
} from '../game/playerGen.js';
import { fmtNum } from '../game/analytics.js';
import { TeamSwatch } from './Shared.jsx';

export function ScheduleStandingsView({
  league,
  onOpenBoxScore,
  onPlayGame,
  onSimPlayIn,
  onSimPlayInGame,
  onPlayPlayInGame,
  onSimPlayoffRound,
  onSimAllPlayoffs,
  onSimSeriesGame,
  onPlaySeriesGame,
}) {
  const [tab, setTab] = useState(league.phase === 'playin' || league.phase === 'playoffs' ? 'bracket' : 'standings');
  const [conf, setConf] = useState('East'); // 'East' | 'West' | 'Divisions' | 'League'
  const [schedScope, setSchedScope] = useState('mine'); // 'mine' | 'allUser' | 'today'

  const eastStandings = getStandings(league, 'East');
  const westStandings = getStandings(league, 'West');
  const standings = conf === 'East' ? eastStandings : conf === 'West' ? westStandings : getStandings(league, null);
  const divisionGroups = getDivisionStandings(league);
  const divWinners = getDivisionWinners(league);
  const seedByTeamId = new Map([
    ...eastStandings.map(r => [r.team.id, r.seed]),
    ...westStandings.map(r => [r.team.id, r.seed]),
  ]);

  const controlledIds = getUserTeamIds(league);
  const isMultiTeam = controlledIds.length > 1;
  const earliestUserGame = getEarliestUnplayedUserGame(league);

  const myGames = league.schedule
    .filter(g => g.homeId === league.userTeamId || g.awayId === league.userTeamId)
    .sort(compareGamesChrono);

  const allUserGames = isMultiTeam
    ? league.schedule
      .filter(g => controlledIds.includes(g.homeId) || controlledIds.includes(g.awayId))
      .sort(compareGamesChrono)
    : myGames;

  const todaysLeagueGames = league.schedule
    .filter(g => g.type === 'regular' && g.day === league.currentDay)
    .sort(compareGamesChrono);

  const displayedSchedule = schedScope === 'allUser' && isMultiTeam
    ? allUserGames
    : schedScope === 'today'
      ? todaysLeagueGames
      : myGames;

  const findGame = (gameId) => {
    if (!gameId) return null;
    return league.schedule.find(g => g.id === gameId) || league.gameArchive?.[gameId] || null;
  };

  const getTeam = (id) => league.teams.find(t => t.id === id);

  const isDivChamp = (teamId) => {
    if (league.divisionWinners) {
      return Object.values(league.divisionWinners.East || {}).includes(teamId)
        || Object.values(league.divisionWinners.West || {}).includes(teamId);
    }
    return divWinners.ids.has(teamId);
  };

  const renderClinchBadge = (clinchTag, isFinal = false) => {
    if (clinchTag === 'z') return <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 5px' }} title="Conference #1 Seed & Division Leader">{isFinal ? 'z · #1+Div' : 'z'}</span>;
    if (clinchTag === 'y') return <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 5px' }} title="Division Leader / Winner">{isFinal ? 'y · Div' : 'y'}</span>;
    if (clinchTag === 'x') return <span className="tag tag-win" style={{ fontSize: 9.5, padding: '1px 5px' }} title="Top-6 Playoff Seed">x</span>;
    if (clinchTag === 'pi') return <span className="tag tag-info" style={{ fontSize: 9.5, padding: '1px 5px' }} title="Play-In Tournament (Seeds 7–10)">PI</span>;
    return null;
  };

  const renderPlayInCard = (c, slotKey, title, subtitle) => {
    const slot = league.playIn?.[c]?.[slotKey];
    if (!slot) return null;
    const home = getTeam(slot.homeId);
    const away = getTeam(slot.awayId);
    const ready = Boolean(slot.homeId && slot.awayId);
    const involvesUser = isUserControlledTeam(league, slot.homeId) || isUserControlledTeam(league, slot.awayId);
    const playedGame = slot.gameId ? findGame(slot.gameId) : null;

    return (
      <div
        key={`${c}_${slotKey}`}
        className="panel panel-pad stack-sm"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: involvesUser ? 'rgba(229,163,67,0.6)' : 'var(--border-subtle)',
          padding: '12px 14px',
        }}
      >
        <div className="row-between">
          <div>
            <div className="eyebrow">{title}</div>
            <div className="text-muted" style={{ fontSize: 11 }}>{subtitle}</div>
          </div>
          {slot.played
            ? <span className="tag tag-win">Final</span>
            : ready
              ? <span className="tag tag-gold">Play-In</span>
              : <span className="tag">TBD</span>}
        </div>

        {ready ? (
          <div className="stack-sm" style={{ gap: 4, marginTop: 4 }}>
            {[
              { tm: away, tag: 'AWAY', score: playedGame?.awayScore },
              { tm: home, tag: 'HOME', score: playedGame?.homeScore },
            ].map(({ tm, tag, score }) => {
              const won = slot.played && slot.winnerId === tm?.id;
              return (
                <div key={tag} className="row-between" style={{ fontWeight: won ? 800 : 500, padding: '3px 0' }}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="text-muted font-mono" style={{ width: 16, fontSize: 11 }}>#{seedByTeamId.get(tm?.id) || '?'}</span>
                    <TeamSwatch team={tm} size="sm" />
                    <span>{tm?.city} {tm?.name}</span>
                    {isDivChamp(tm?.id) && <span className="tag tag-gold" style={{ fontSize: 9, padding: '0 4px' }}>y</span>}
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="text-muted font-mono" style={{ fontSize: 11 }}>{tm?.record?.wins}-{tm?.record?.losses}</span>
                    {slot.played && (
                      <span className="font-display tabular" style={{ fontSize: 20, fontWeight: 800, color: won ? 'var(--accent-gold)' : 'var(--text-secondary)', minWidth: 28, textAlign: 'right' }}>
                        {score ?? ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-muted" style={{ fontSize: 12, padding: '8px 0' }}>
            Awaiting Loser of 7v8 vs Winner of 9v10...
          </div>
        )}

        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          {!slot.played && ready && (
            <>
              {onPlayPlayInGame && (
                <button className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={() => onPlayPlayInGame(c, slotKey)}>
                  <Gamepad2 size={12} /> Play Live
                </button>
              )}
              {onSimPlayInGame && (
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onSimPlayInGame(c, slotKey)}>
                  <FastForward size={12} /> Sim Game
                </button>
              )}
            </>
          )}
          {slot.played && playedGame && (
            <button className="btn btn-sm" style={{ width: '100%' }} onClick={() => onOpenBoxScore(playedGame)}>
              View Box Score
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderSeriesCard = (s) => {
    const hi = getTeam(s.highId);
    const lo = getTeam(s.lowId);
    const done = !!s.winnerId;
    const involvesUser = isUserControlledTeam(league, s.highId) || isUserControlledTeam(league, s.lowId);
    return (
      <div
        key={s.id}
        className="panel panel-pad stack-sm"
        style={{
          borderColor: involvesUser ? 'rgba(229,163,67,0.55)' : 'var(--border-subtle)',
          padding: '12px 14px',
        }}
      >
        <div className="row-between">
          <span className="eyebrow">{s.conf} {s.round === 4 ? 'Finals' : `R${s.round}`}</span>
          {done ? <span className="tag tag-win">Final</span> : <span className="tag tag-gold">Best of 7</span>}
        </div>
        <div className="row-between" style={{ padding: '4px 0', fontWeight: s.winnerId === s.highId ? 800 : 500 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="text-muted" style={{ width: 14, fontSize: 11 }}>{s.highSeed}</span>
            <TeamSwatch team={hi} size="sm" />
            <span>{hi?.name}</span>
            {isDivChamp(s.highId) && <span className="tag tag-gold" style={{ fontSize: 9, padding: '0 4px' }} title="Division Winner">y</span>}
          </div>
          <span className="font-display tabular" style={{ fontSize: 22, fontWeight: 800, color: s.winnerId === s.highId ? 'var(--accent-gold)' : 'inherit' }}>{s.highWins}</span>
        </div>
        <div className="row-between" style={{ padding: '4px 0', fontWeight: s.winnerId === s.lowId ? 800 : 500 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="text-muted" style={{ width: 14, fontSize: 11 }}>{s.lowSeed}</span>
            <TeamSwatch team={lo} size="sm" />
            <span>{lo?.name}</span>
            {isDivChamp(s.lowId) && <span className="tag tag-gold" style={{ fontSize: 9, padding: '0 4px' }} title="Division Winner">y</span>}
          </div>
          <span className="font-display tabular" style={{ fontSize: 22, fontWeight: 800, color: s.winnerId === s.lowId ? 'var(--accent-gold)' : 'inherit' }}>{s.lowWins}</span>
        </div>
        {s.games?.length > 0 && (
          <div className="row-wrap" style={{ gap: 4, marginTop: 2 }}>
            {s.games.map((gm, idx) => {
              const full = findGame(gm.gameId);
              return (
                <button
                  key={gm.gameId || idx}
                  className="btn btn-sm btn-ghost"
                  style={{ padding: '2px 5px', fontSize: 10, fontFamily: 'var(--font-mono)' }}
                  onClick={() => full && onOpenBoxScore(full)}
                  title={`${gm.awayId} ${gm.awayScore} @ ${gm.homeId} ${gm.homeScore}`}
                >
                  G{idx + 1}: {gm.awayScore}-{gm.homeScore}
                </button>
              );
            })}
          </div>
        )}
        {!done && (
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            {onPlaySeriesGame && (
              <button className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={() => onPlaySeriesGame(s.id)}>
                <Gamepad2 size={12} /> Play G{s.games.length + 1}
              </button>
            )}
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onSimSeriesGame(s.id)}>
              Sim G{s.games.length + 1}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="stack-lg">
      <div className="row-between row-wrap">
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'standings' ? 'active' : ''}`} onClick={() => setTab('standings')}>Standings &amp; Divisions</button>
          <button className={`seg-tab ${tab === 'schedule' ? 'active' : ''}`} onClick={() => setTab('schedule')}>My Schedule ({myGames.filter(g => g.played).length}/{myGames.length})</button>
          <button className={`seg-tab ${tab === 'bracket' ? 'active' : ''}`} onClick={() => setTab('bracket')}>Play-In &amp; Playoffs</button>
        </div>
        {tab === 'standings' && (
          <div className="seg-tabs">
            {['East', 'West', 'Divisions', 'League'].map(c => (
              <button key={c} className={`seg-tab ${conf === c ? 'active' : ''}`} onClick={() => setConf(c)}>{c}</button>
            ))}
          </div>
        )}
      </div>

      {/* Divisions View: 3 Divisions in East + 3 Divisions in West */}
      {tab === 'standings' && conf === 'Divisions' && (
        <div className="stack-lg">
          {['East', 'West'].map(c => (
            <div key={c} className="stack-sm">
              <div className="row-between">
                <div className="panel-title">{c}ern Conference — 3 Divisions</div>
                <span className="text-muted" style={{ fontSize: 11.5 }}>Division winners earn the <strong className="text-gold">y</strong> banner &amp; hold NBA tiebreakers</span>
              </div>
              <div className="grid-3">
                {divisionGroups.filter(g => g.conf === c).map(g => (
                  <div key={g.div} className="panel">
                    <div className="panel-header" style={{ padding: '10px 14px' }}>
                      <div className="panel-title" style={{ fontSize: 14 }}>{g.div} Division</div>
                      {g.leader && (
                        <span className="tag tag-gold" style={{ fontSize: 10 }}>
                          <Award size={10} /> {g.leader.team.abbr}
                        </span>
                      )}
                    </div>
                    <div className="table-wrap">
                      <table className="data-table" style={{ fontSize: 11.5 }}>
                        <thead>
                          <tr>
                            <th>Team</th>
                            <th className="num">W-L</th>
                            <th className="num">GB</th>
                            <th className="num">DIV</th>
                            <th className="num">Seed</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.rows.map(({ team, d, gb, isDivLeader }) => {
                            const isMine = isUserControlledTeam(league, team.id);
                            const confSeed = seedByTeamId.get(team.id);
                            return (
                              <tr key={team.id} className={isMine ? 'user-row' : ''}>
                                <td style={{ padding: '7px 8px' }}>
                                  <div className="row" style={{ gap: 6 }}>
                                    <TeamSwatch team={team} size="sm" />
                                    <span style={{ fontWeight: isDivLeader || isMine ? 700 : 500 }}>{team.name}</span>
                                    {isDivLeader && <span className="tag tag-gold" style={{ fontSize: 9, padding: '0 4px' }}>y</span>}
                                  </div>
                                </td>
                                <td className="num font-mono" style={{ fontWeight: 700 }}>{d.w}-{d.l}</td>
                                <td className="num text-muted">{gb === 0 ? '—' : gb.toFixed(1)}</td>
                                <td className="num text-secondary font-mono">{team.record.divW || 0}-{team.record.divL || 0}</td>
                                <td className="num">
                                  <span className={confSeed <= 6 ? 'text-win' : confSeed <= 10 ? 'text-info' : 'text-muted'} style={{ fontWeight: 700 }}>
                                    #{confSeed}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Conference / League Standings Table */}
      {tab === 'standings' && conf !== 'Divisions' && (
        <div className="stack-sm">
          {conf !== 'League' && (
            <div className="row-wrap" style={{ gap: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>
              <span><strong className="text-gold">z</strong> = #1 Seed &amp; Div Leader</span>
              <span><strong className="text-gold">y</strong> = Division Leader</span>
              <span><strong className="text-win">x</strong> = Top-6 Playoff Spot</span>
              <span><strong className="text-info">PI</strong> = Play-In (Seeds 7–10)</span>
            </div>
          )}
          <div className="panel table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>Team</th>
                  <th>Div</th>
                  <th className="num">W</th>
                  <th className="num">L</th>
                  <th className="num">PCT</th>
                  <th className="num">GB</th>
                  <th className="num">DIV</th>
                  <th className="num">CONF</th>
                  <th className="num">HOME</th>
                  <th className="num">AWAY</th>
                  <th className="num">L10</th>
                  <th className="num">STRK</th>
                  <th className="num">NetRtg</th>
                  <th className="num">Exp W</th>
                </tr>
              </thead>
              <tbody>
                {standings.map(({ team, d, seed, gb, clinchTag }) => {
                  const isMine = isUserControlledTeam(league, team.id);
                  const l10w = team.record.last10.filter(x => x === 'W').length;
                  const l10l = team.record.last10.length - l10w;
                  return (
                    <tr key={team.id} className={isMine ? 'user-row' : ''} style={{ borderBottom: conf !== 'League' && (seed === 6 || seed === 10) ? '2px dashed rgba(229,163,67,0.45)' : undefined }}>
                      <td className="num text-muted">{seed}</td>
                      <td>
                        <div className="row" style={{ gap: 7 }}>
                          <TeamSwatch team={team} size="sm" />
                          <span style={{ fontWeight: isMine ? 700 : 500 }}>{team.city} {team.name}</span>
                          {conf !== 'League' && renderClinchBadge(clinchTag)}
                        </div>
                      </td>
                      <td className="text-muted" style={{ fontSize: 11 }}>{team.div}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{d.w}</td>
                      <td className="num">{d.l}</td>
                      <td className="num">{d.winPct.toFixed(3).replace(/^0/, '')}</td>
                      <td className="num text-muted">{gb === 0 ? '—' : gb.toFixed(1)}</td>
                      <td className="num text-secondary font-mono">{team.record.divW || 0}-{team.record.divL || 0}</td>
                      <td className="num text-secondary font-mono">{team.record.confW || 0}-{team.record.confL || 0}</td>
                      <td className="num text-secondary">{team.record.homeW}-{team.record.homeL}</td>
                      <td className="num text-secondary">{team.record.awayW}-{team.record.awayL}</td>
                      <td className="num">{l10w}-{l10l}</td>
                      <td className={`num ${team.record.streak > 0 ? 'text-win' : team.record.streak < 0 ? 'text-loss' : ''}`}>
                        {team.record.streak > 0 ? `W${team.record.streak}` : team.record.streak < 0 ? `L${Math.abs(team.record.streak)}` : '—'}
                      </td>
                      <td className={`num ${d.netRtg > 0 ? 'text-win' : d.netRtg < 0 ? 'text-loss' : ''}`} style={{ fontWeight: 600 }}>
                        {d.gp ? `${d.netRtg > 0 ? '+' : ''}${fmtNum(d.netRtg)}` : '—'}
                      </td>
                      <td className="num text-muted">{d.gp ? fmtNum(d.expWins) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'schedule' && (
        <div className="stack-sm">
          <div className="row-between row-wrap" style={{ gap: 8 }}>
            <div className="seg-tabs">
              <button className={`seg-tab ${schedScope === 'mine' ? 'active' : ''}`} onClick={() => setSchedScope('mine')}>
                {getTeam(league.userTeamId)?.abbr || 'My Team'} ({myGames.filter(g => g.played).length}/{myGames.length})
              </button>
              {isMultiTeam && (
                <button className={`seg-tab ${schedScope === 'allUser' ? 'active' : ''}`} onClick={() => setSchedScope('allUser')}>
                  All Controlled ({allUserGames.filter(g => g.played).length}/{allUserGames.length})
                </button>
              )}
              <button className={`seg-tab ${schedScope === 'today' ? 'active' : ''}`} onClick={() => setSchedScope('today')}>
                Day {league.currentDay} Slate ({todaysLeagueGames.length})
              </button>
            </div>
            <div className="text-muted" style={{ fontSize: 11.5 }}>
              Games are played strictly in chronological order (date &amp; PST tip-off)
            </div>
          </div>

          <div className="panel table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Tip-Off</th>
                  <th>Matchup</th>
                  <th>Type</th>
                  <th>Result</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedSchedule.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-muted text-center" style={{ padding: 20 }}>
                      No games scheduled on this slate.
                    </td>
                  </tr>
                )}
                {displayedSchedule.map(g => {
                  const awayTm = getTeam(g.awayId);
                  const homeTm = getTeam(g.homeId);
                  const holiday = getGameHoliday(g);
                  const isMineView = schedScope === 'mine';
                  const isHome = g.homeId === league.userTeamId;
                  const oppId = isHome ? g.awayId : g.homeId;
                  const opp = getTeam(oppId);
                  const myPts = isHome ? g.homeScore : g.awayScore;
                  const oppPts = isHome ? g.awayScore : g.homeScore;
                  const won = myPts > oppPts;
                  const myTm = getTeam(league.userTeamId);
                  const isDivGame = awayTm?.div && homeTm?.div && awayTm.div === homeTm.div;
                  const involvesUser = isUserControlledTeam(league, g.homeId) || isUserControlledTeam(league, g.awayId);
                  const isNextInOrder = !g.played && earliestUserGame && g.id === earliestUserGame.id;
                  const isAfterEarliest = !g.played && earliestUserGame && compareGamesChrono(g, earliestUserGame) > 0;
                  const isEarlyMatinee = (g.tipMin || 960) < 960;

                  return (
                    <tr key={g.id} className={isNextInOrder ? 'user-row' : ''}>
                      <td className="font-mono text-muted" style={{ whiteSpace: 'nowrap' }}>
                        <div>{formatGameDate(g.seasonYear || league.seasonYear, g.day, true)}</div>
                        <div style={{ fontSize: 10 }}>Day {g.day}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="row" style={{ gap: 5, alignItems: 'center' }}>
                          <Clock size={11} className={isEarlyMatinee ? 'text-gold' : 'text-muted'} />
                          <span className={`font-mono ${isEarlyMatinee ? 'text-gold' : 'text-secondary'}`} style={{ fontSize: 11.5, fontWeight: isEarlyMatinee ? 700 : 500 }}>
                            {formatTipTime(g)}
                          </span>
                        </div>
                        {holiday && (
                          <span className="tag tag-gold" style={{ fontSize: 9, padding: '1px 5px', marginTop: 3 }}>
                            {holiday}
                          </span>
                        )}
                      </td>
                      <td>
                        {isMineView ? (
                          <div className="row" style={{ gap: 8 }}>
                            <TeamSwatch team={opp} size="sm" />
                            <span style={{ fontWeight: 600 }}>{isHome ? 'vs' : '@'} {opp?.city} {opp?.name}</span>
                            {isDivGame && g.type === 'regular' && <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 5px' }}>DIV</span>}
                            {isNextInOrder && <span className="tag tag-win" style={{ fontSize: 9.5, padding: '1px 5px' }}>NEXT</span>}
                          </div>
                        ) : (
                          <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                            <TeamSwatch team={awayTm} size="sm" />
                            <span style={{ fontWeight: isUserControlledTeam(league, g.awayId) ? 700 : 500 }}>{awayTm?.abbr}</span>
                            <span className="text-muted">@</span>
                            <TeamSwatch team={homeTm} size="sm" />
                            <span style={{ fontWeight: isUserControlledTeam(league, g.homeId) ? 700 : 500 }}>{homeTm?.abbr}</span>
                            {isDivGame && g.type === 'regular' && <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 5px' }}>DIV</span>}
                            {isNextInOrder && <span className="tag tag-win" style={{ fontSize: 9.5, padding: '1px 5px' }}>NEXT</span>}
                          </div>
                        )}
                      </td>
                      <td><span className="tag" style={{ textTransform: 'capitalize' }}>{g.label || g.type}</span></td>
                      <td>
                        {g.played ? (
                          isMineView ? (
                            <span className={`font-mono ${won ? 'text-win' : 'text-loss'}`} style={{ fontWeight: 600 }}>
                              {won ? 'W' : 'L'} {myPts}-{oppPts}{g.ot ? ` (${g.ot}OT)` : ''}
                            </span>
                          ) : (
                            <span className="font-mono" style={{ fontWeight: 600 }}>
                              {g.awayId} {g.awayScore} — {g.homeId} {g.homeScore}{g.ot ? ` (${g.ot}OT)` : ''}
                            </span>
                          )
                        ) : <span className="text-muted">Upcoming</span>}
                      </td>
                      <td className="text-right">
                        {g.played ? (
                          <button className="btn btn-sm" onClick={() => onOpenBoxScore(g)}>Box Score</button>
                        ) : (
                          <button
                            className={`btn btn-sm ${isNextInOrder || !isAfterEarliest ? 'btn-primary' : ''}`}
                            onClick={() => onPlayGame(g)}
                            title={isAfterEarliest ? 'Sim earlier games in chronological order before playing this game' : 'Play this game live'}
                          >
                            <Gamepad2 size={12} /> {isNextInOrder ? 'Play Next' : (isAfterEarliest && involvesUser) ? 'Sim & Play' : 'Play'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'bracket' && (
        <div className="stack-md">
          {/* Live Projected Division Winners & Play-In Picture during Regular Season */}
          {league.phase === 'regular' && (
            <div className="stack-md">
              <div className="panel panel-pad stack-md">
                <div className="row-between row-wrap">
                  <div>
                    <div className="panel-title"><Award size={16} className="text-gold" /> Current Division Leaders (6 Divisions)</div>
                    <div className="text-muted" style={{ fontSize: 12 }}>Finish the 82-game regular season to crown all 6 Division Champions and tip off the Play-In Tournament.</div>
                  </div>
                  <span className="tag tag-gold">Projected Postseason</span>
                </div>
                <div className="grid-2">
                  {['East', 'West'].map(c => (
                    <div key={c} className="stack-sm">
                      <div className="eyebrow">{c}ern Conference Divisions</div>
                      <div className="grid-3" style={{ gap: 8 }}>
                        {CONFERENCE_DIVISIONS[c].map(div => {
                          const tid = divWinners[c][div];
                          const tm = getTeam(tid);
                          return (
                            <div key={div} className="panel panel-pad" style={{ background: 'var(--bg-elevated)', padding: '9px 10px' }}>
                              <div className="text-muted" style={{ fontSize: 10.5 }}>{div}</div>
                              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                                <TeamSwatch team={tm} size="sm" />
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>{tm?.abbr}</div>
                                  <div className="font-mono text-secondary" style={{ fontSize: 10.5 }}>{tm?.record.wins}-{tm?.record.losses} (#{seedByTeamId.get(tid)})</div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel panel-pad stack-md">
                <div className="panel-title"><Trophy size={16} className="text-gold" /> Projected Play-In Tournament (Seeds 7–10)</div>
                <div className="grid-2">
                  {[
                    { c: 'East', st: eastStandings },
                    { c: 'West', st: westStandings },
                  ].map(({ c, st }) => (
                    <div key={c} className="stack-sm">
                      <div className="eyebrow">{c}ern Conference Play-In</div>
                      {st.length >= 10 && (
                        <>
                          <div className="panel panel-pad row-between" style={{ background: 'var(--bg-elevated)', padding: '9px 12px' }}>
                            <span className="tag tag-gold" style={{ fontSize: 10 }}>7 vs 8</span>
                            <div className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                              <TeamSwatch team={st[7].team} size="sm" /> {st[7].team.abbr} @ <TeamSwatch team={st[6].team} size="sm" /> {st[6].team.abbr}
                            </div>
                            <span className="text-muted" style={{ fontSize: 11 }}>Winner = #7</span>
                          </div>
                          <div className="panel panel-pad row-between" style={{ background: 'var(--bg-elevated)', padding: '9px 12px' }}>
                            <span className="tag tag-info" style={{ fontSize: 10 }}>9 vs 10</span>
                            <div className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                              <TeamSwatch team={st[9].team} size="sm" /> {st[9].team.abbr} @ <TeamSwatch team={st[8].team} size="sm" /> {st[8].team.abbr}
                            </div>
                            <span className="text-muted" style={{ fontSize: 11 }}>Loser Out</span>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Crowned Division Champions Strip during Play-In & Playoffs */}
          {(league.phase === 'playin' || league.phase === 'playoffs') && league.divisionWinners && (
            <div className="panel panel-pad stack-sm">
              <div className="eyebrow"><Award size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> {league.seasonYear} Division Champions</div>
              <div className="row-wrap" style={{ gap: 8 }}>
                {['East', 'West'].flatMap(c => CONFERENCE_DIVISIONS[c].map(div => {
                  const tm = getTeam(league.divisionWinners[c]?.[div]);
                  if (!tm) return null;
                  return (
                    <span key={`${c}_${div}`} className="tag tag-gold" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px' }}>
                      <TeamSwatch team={tm} size="sm" />
                      <strong>{div}:</strong> {tm.abbr} ({tm.record.wins}-{tm.record.losses})
                    </span>
                  );
                }))}
              </div>
            </div>
          )}

          {/* Active Play-In Tournament (Playable & Individually Simmable) */}
          {league.phase === 'playin' && league.playIn && (
            <div className="panel panel-pad stack-md">
              <div className="row-between row-wrap" style={{ gap: 8 }}>
                <div>
                  <div className="panel-title">Play-In Tournament (Seeds 7–10)</div>
                  <div className="text-muted" style={{ fontSize: 12 }}>
                    Play any Play-In game live or sim individually. Winner of 7v8 claims #7; Loser of 7v8 hosts Winner of 9v10 for #8.
                  </div>
                </div>
                <button className="btn btn-primary" onClick={onSimPlayIn}>
                  <FastForward size={14} /> Sim Remaining Play-In
                </button>
              </div>
              <div className="grid-2">
                {['East', 'West'].map(c => (
                  <div key={c} className="stack-sm">
                    <div className="eyebrow">{c}ern Conference Play-In</div>
                    {renderPlayInCard(c, 'game78', '7 vs 8 Game', 'Winner locks #7 Seed · Loser plays for #8')}
                    {renderPlayInCard(c, 'game910', '9 vs 10 Elimination', 'Winner plays for #8 · Loser eliminated')}
                    {renderPlayInCard(c, 'game8', '#8 Seed Elimination Game', 'Winner locks #8 Seed · Loser eliminated')}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Completed Play-In Summary + Best-of-7 Playoffs Bracket */}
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
                    <TeamSwatch team={getTeam(league.playoffs.championId)} size="lg" />
                    <div>
                      <div className="eyebrow text-gold">{league.seasonYear} Champions</div>
                      <div className="font-display" style={{ fontSize: 30, fontWeight: 800 }}>
                        {getTeam(league.playoffs.championId)?.city} {getTeam(league.playoffs.championId)?.name}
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
