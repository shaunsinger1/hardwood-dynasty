import React, { useState } from 'react';
import {
  Gamepad2, Eye, FastForward, Calendar, Zap, TrendingUp, Award, AlertTriangle, ArrowRight, Brain,
} from 'lucide-react';
import {
  calcTeamDerived, getTeamOverall, getTeamPayroll, getCapStatusLabel, buildAdaptiveReport, fmtNum, fmtPct, fmtMoney,
} from '../game/analytics.js';
import {
  getStandings, getNextUserGame, getEarliestUnplayedUserGame, getUserTeamIds, TRADE_DEADLINE_DAY,
} from '../game/franchiseEngine.js';
import {
  formatGameDate, formatTipTime, getGameHoliday, getDayHoliday, compareGamesChrono,
} from '../game/playerGen.js';
import { computeTeamCulture } from '../game/personalityEngine.js';
import { ensureGameAssignedCrew } from '../game/refereeEngine.js';
import { getMatchupHeatIntel } from '../game/heatRivalryEngine.js';
import { TeamSwatch, OvrPill, HeatMeterButton, RivalryHeatModal, PregameRefScoutingCard } from './Shared.jsx';

export function FrontOfficeHub({
  league,
  onPlayGame,
  onSimcastGame,
  onQuickSimGame,
  onSimDays,
  onSimToDeadline,
  onSimToEndRegular,
  onApplyAdaptiveRec,
  onOpenBoxScore,
  onOpenPlayer,
  onNavigate,
}) {
  const [showHeatModal, setShowHeatModal] = useState(false);
  const userTeam = league.teams.find(t => t.id === league.userTeamId);
  const td = calcTeamDerived(userTeam);
  const payroll = getTeamPayroll(league.players, userTeam.id);
  const capStatus = getCapStatusLabel(payroll);
  const confStandings = getStandings(league, userTeam.conf);
  const myStanding = confStandings.find(r => r.team.id === userTeam.id);
  const nextGame = getNextUserGame(league);
  const earliestUserGame = getEarliestUnplayedUserGame(league);
  const hasEarlierOtherUserGame = Boolean(
    getUserTeamIds(league).length > 1
    && earliestUserGame
    && nextGame
    && earliestUserGame.id !== nextGame.id
  );
  const oppId = nextGame ? (nextGame.homeId === userTeam.id ? nextGame.awayId : nextGame.homeId) : null;
  const oppTeam = oppId ? league.teams.find(t => t.id === oppId) : null;
  const oppD = oppTeam ? calcTeamDerived(oppTeam) : null;
  const myRoster = league.players.filter(p => p.teamId === userTeam.id);
  const oppRoster = oppTeam ? league.players.filter(p => p.teamId === oppTeam.id) : [];

  const culture = computeTeamCulture(userTeam, myRoster);
  const schemeFam = Math.round(userTeam.schemeFamiliarity ?? 68);
  const adaptive = buildAdaptiveReport(userTeam, oppTeam, myRoster, oppRoster);

  const recentGames = league.schedule
    .filter(g => g.played && (g.homeId === userTeam.id || g.awayId === userTeam.id))
    .sort((a, b) => compareGamesChrono(b, a))
    .slice(0, 6);

  const topPlayers = [...myRoster].sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const injured = myRoster.filter(p => p.injury || p.suspension);
  const isRegular = league.phase === 'regular';
  const nextHoliday = nextGame ? getGameHoliday(nextGame) : null;
  const todayHoliday = getDayHoliday(league.seasonYear, league.currentDay);
  const nextCrew = isRegular && nextGame ? ensureGameAssignedCrew(league, nextGame) : null;
  const nextHeatIntel = isRegular && nextGame ? getMatchupHeatIntel(league, nextGame.homeId, nextGame.awayId, { isPlayoff: false }) : null;
  const recentPersonalityNews = (league.news || [])
    .filter(n => ['Personality', 'Drama', 'Officiating', 'Discipline'].includes(n.cat) && (!n.teamId || n.teamId === userTeam.id))
    .slice(0, 5);

  return (
    <div className="stack-lg">
      {/* KPI Strip */}
      <div className="stat-strip">
        <div className="stat-tile">
          <div className="eyebrow">Record · {userTeam.conf} #{myStanding?.seed || '—'}</div>
          <div className="stat-tile-value">{td.w}-{td.l}</div>
          <div className="stat-tile-sub">{td.winPct > 0 ? `${(td.winPct * 100).toFixed(1)}%` : '0.0%'} · Streak {userTeam.record.streak > 0 ? `W${userTeam.record.streak}` : userTeam.record.streak < 0 ? `L${Math.abs(userTeam.record.streak)}` : '—'}</div>
        </div>
        <div className="stat-tile">
          <div className="eyebrow">Net Rating</div>
          <div className={`stat-tile-value ${td.netRtg > 0 ? 'text-win' : td.netRtg < 0 ? 'text-loss' : ''}`}>
            {td.netRtg > 0 ? '+' : ''}{fmtNum(td.netRtg)}
          </div>
          <div className="stat-tile-sub">ORtg {fmtNum(td.ortg)} · DRtg {fmtNum(td.drtg)}</div>
        </div>
        <div className="stat-tile">
          <div className="eyebrow">Chemistry &amp; Scheme</div>
          <div className={`stat-tile-value ${culture.chemistry >= 80 ? 'text-win' : culture.chemistry < 62 ? 'text-loss' : 'text-gold'}`}>
            {culture.chemistry}%
          </div>
          <div className="stat-tile-sub">Scheme Fit {schemeFam}% · Aura {culture.leadershipAura >= 0 ? `+${culture.leadershipAura.toFixed(1)}` : culture.leadershipAura.toFixed(1)}</div>
        </div>
        <div className="stat-tile">
          <div className="eyebrow">Team Rating</div>
          <div className="stat-tile-value text-gold">{getTeamOverall(league.players, userTeam.id)}</div>
          <div className="stat-tile-sub">{userTeam.status} · {userTeam.gameplan.offScheme}</div>
        </div>
        <div className="stat-tile">
          <div className="eyebrow">Payroll</div>
          <div className="stat-tile-value">{fmtMoney(payroll)}</div>
          <div className="stat-tile-sub"><span className={`tag ${capStatus.cls}`} style={{ padding: '1px 6px', fontSize: 10 }}>{capStatus.label}</span></div>
        </div>
      </div>

      {/* Phase Banner if in Postseason / Offseason */}
      {league.phase !== 'regular' && (
        <div className="panel panel-pad row-between row-wrap" style={{ borderColor: 'rgba(229,163,67,0.45)', background: 'linear-gradient(90deg, rgba(229,163,67,0.12), var(--bg-surface))' }}>
          <div>
            <div className="eyebrow text-gold">Current League Phase</div>
            <div className="font-display" style={{ fontSize: 26, fontWeight: 800, textTransform: 'uppercase' }}>
              {league.phase === 'playin' ? 'Play-In Tournament Active'
                : league.phase === 'playoffs' ? `NBA-Style Playoffs — Round ${league.playoffs?.round || 1}`
                : league.phase === 'awards' ? 'Season Awards Ceremony'
                : league.phase === 'lottery' ? 'Draft Lottery Night'
                : league.phase === 'draft' ? 'Live 2-Round Draft Room'
                : 'Free Agency Market Open'}
            </div>
          </div>
          <button
            className="btn btn-primary btn-lg"
            onClick={() => onNavigate(league.phase === 'playin' || league.phase === 'playoffs' ? 'standings' : 'offseason')}
          >
            Open {league.phase === 'playin' || league.phase === 'playoffs' ? 'Bracket' : 'Offseason Center'} <ArrowRight size={15} />
          </button>
        </div>
      )}

      <div className="grid-asymmetric">
        <div className="stack-md">
          {/* Multi-team chronological notice if another controlled team plays earlier */}
          {isRegular && hasEarlierOtherUserGame && (
            <div
              className="panel panel-pad row-between row-wrap"
              style={{ gap: 10, padding: '10px 14px', borderColor: 'rgba(229,163,67,0.5)', background: 'rgba(229,163,67,0.09)' }}
            >
              <div style={{ fontSize: 12.5 }}>
                <span className="tag tag-gold" style={{ marginRight: 8, fontSize: 10 }}>NEXT IN ORDER</span>
                Your other controlled team plays earlier:{' '}
                <strong>{earliestUserGame.awayId} @ {earliestUserGame.homeId}</strong>{' '}
                <span className="text-secondary">
                  ({formatGameDate(league.seasonYear, earliestUserGame.day, true)} · {formatTipTime(earliestUserGame)})
                </span>
              </div>
              <button className="btn btn-sm btn-primary" onClick={() => onPlayGame(earliestUserGame)}>
                <Gamepad2 size={12} /> Play Earlier Game
              </button>
            </div>
          )}

          {/* Next Matchup Hero Card */}
          {isRegular && nextGame && oppTeam && (
            <div className="panel panel-pad stack-md" style={{ background: 'linear-gradient(135deg, #1b2029 0%, #14181f 100%)', borderColor: 'var(--border-default)' }}>
              <div className="row-between row-wrap" style={{ gap: 8 }}>
                <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
                  <div className="eyebrow">
                    Next Matchup · {formatGameDate(league.seasonYear, nextGame.day, true)} · {formatTipTime(nextGame)} ({nextGame.homeId === userTeam.id ? 'Home' : 'Away'})
                  </div>
                  {nextHoliday && (
                    <span className="tag tag-gold" style={{ fontSize: 10 }}>{nextHoliday}</span>
                  )}
                </div>
                <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                  {nextHeatIntel && (
                    <HeatMeterButton
                      heat={nextHeatIntel.startHeat}
                      labelPrefix="Matchup Heat"
                      onClick={() => setShowHeatModal(true)}
                    />
                  )}
                  <span className="tag tag-info">{oppTeam.gameplan.offScheme}</span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 18 }}>
                <div className="row" style={{ gap: 14, minWidth: 0 }}>
                  <TeamSwatch team={userTeam} size="xl" />
                  <div style={{ minWidth: 0 }}>
                    <div className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{userTeam.city} {userTeam.name}</div>
                    <div className="text-secondary" style={{ fontSize: 12.5, marginTop: 4 }}>{td.w}-{td.l} · OVR {getTeamOverall(league.players, userTeam.id)}</div>
                  </div>
                </div>
                <div className="font-display text-muted" style={{ fontSize: 22, fontWeight: 800, textAlign: 'center', padding: '0 6px' }}>VS</div>
                <div className="row" style={{ gap: 14, textAlign: 'right', justifyContent: 'flex-end', minWidth: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{oppTeam.city} {oppTeam.name}</div>
                    <div className="text-secondary" style={{ fontSize: 12.5, marginTop: 4 }}>{oppD.w}-{oppD.l} · OVR {getTeamOverall(league.players, oppTeam.id)}</div>
                  </div>
                  <TeamSwatch team={oppTeam} size="xl" />
                </div>
              </div>

              {nextCrew && <PregameRefScoutingCard crew={nextCrew} compact />}

              <div className="row-wrap" style={{ gap: 10 }}>
                <button className="btn btn-primary btn-lg" onClick={() => onPlayGame(nextGame)}>
                  <Gamepad2 size={16} /> Play Live 5v5
                </button>
                <button className="btn btn-lg" onClick={() => onSimcastGame(nextGame)}>
                  <Eye size={16} /> Watch / Simcast
                </button>
                <button className="btn btn-lg" onClick={() => onQuickSimGame(nextGame)}>
                  <FastForward size={16} /> Quick Sim
                </button>
              </div>
            </div>
          )}
          {showHeatModal && nextGame && (
            <RivalryHeatModal
              league={league}
              teamAId={nextGame.homeId}
              teamBId={nextGame.awayId}
              onClose={() => setShowHeatModal(false)}
            />
          )}

          {/* Calendar Simulation Controls */}
          {isRegular && (
            <div className="panel panel-pad stack-sm">
              <div className="row-between row-wrap" style={{ gap: 6 }}>
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <div className="eyebrow">
                    <Calendar size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Season Simulation · {formatGameDate(league.seasonYear, league.currentDay, true)} (Day {league.currentDay})
                  </div>
                  {todayHoliday && <span className="tag tag-gold" style={{ fontSize: 9.5 }}>{todayHoliday}</span>}
                </div>
                <span className="text-muted" style={{ fontSize: 11.5 }}>
                  {league.currentDay <= TRADE_DEADLINE_DAY ? `Deadline in ${TRADE_DEADLINE_DAY - league.currentDay}d` : 'Past Trade Deadline'}
                </span>
              </div>
              <div className="row-wrap" style={{ gap: 8, marginTop: 4 }}>
                <button className="btn btn-sm" onClick={() => onSimDays(1, false)}>Sim 1 Day</button>
                <button className="btn btn-sm" onClick={() => onSimDays(7, false)}>Sim Week</button>
                <button className="btn btn-sm" onClick={() => onSimDays(30, false)}>Sim Month</button>
                {league.currentDay < TRADE_DEADLINE_DAY && (
                  <button className="btn btn-sm" onClick={onSimToDeadline}>Sim to Deadline</button>
                )}
                <button className="btn btn-sm btn-primary" onClick={onSimToEndRegular}>Sim to Playoffs</button>
              </div>
            </div>
          )}

          {/* Adaptive AI Scouting Report */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between">
              <div className="panel-title"><Zap size={16} className="text-gold" /> Adaptive AI Gameplan Intel</div>
              {Object.keys(adaptive.recommended).length > 0 && (
                <button className="btn btn-sm btn-primary" onClick={() => onApplyAdaptiveRec(adaptive.recommended)}>
                  Apply Recommended Counter
                </button>
              )}
            </div>
            <div className="stack-sm" style={{ marginTop: 4 }}>
              {adaptive.notes.map((note, i) => (
                <div key={i} style={{ padding: '9px 12px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: 13 }}>
                  {note}
                </div>
              ))}
            </div>
          </div>

          {/* Core Roster Snapshot */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">Core Rotation</div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('roster')}>Manage Roster <ArrowRight size={13} /></button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Player</th><th>Pos</th><th className="num">OVR</th><th className="num">PPG</th><th className="num">RPG</th><th className="num">APG</th><th className="num">Salary</th></tr>
                </thead>
                <tbody>
                  {topPlayers.map(p => {
                    const gp = Math.max(1, p.seasonStats.gp);
                    return (
                      <tr key={p.id} className="clickable" onClick={() => onOpenPlayer(p)}>
                        <td>
                          <span style={{ fontWeight: 600 }}>{p.name}</span>
                          {p.injury && <span className="tag tag-loss" style={{ marginLeft: 6, fontSize: 10 }}>OUT {p.injury.gamesLeft}g</span>}
                        </td>
                        <td className="text-secondary">{p.pos}</td>
                        <td className="num"><OvrPill ovr={p.ovr} /></td>
                        <td className="num">{p.seasonStats.gp ? fmtNum(p.seasonStats.pts / gp) : '—'}</td>
                        <td className="num">{p.seasonStats.gp ? fmtNum(p.seasonStats.reb / gp) : '—'}</td>
                        <td className="num">{p.seasonStats.gp ? fmtNum(p.seasonStats.ast / gp) : '—'}</td>
                        <td className="num font-mono">{fmtMoney(p.contract.salary)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="stack-md">
          {/* Team Four Factors */}
          <div className="panel panel-pad stack-sm">
            <div className="panel-title"><TrendingUp size={15} className="text-info" /> Four Factors Profile</div>
            <div className="stack-sm" style={{ marginTop: 6 }}>
              {[
                ['Effective FG%', td.efgPct, 0.54, true],
                ['Turnover Rate', td.tovPct, 0.135, false],
                ['Off. Rebound %', td.orbPct, 0.25, true],
                ['Free Throw Rate', td.ftRate, 0.20, true],
              ].map(([label, val, avg, higherGood]) => {
                const good = higherGood ? val >= avg : val <= avg;
                return (
                  <div key={label} className="row-between" style={{ padding: '7px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                    <span className="text-secondary" style={{ fontSize: 12.5 }}>{label}</span>
                    <div className="row" style={{ gap: 8 }}>
                      <span className={`font-mono ${td.gp > 0 ? (good ? 'text-win' : 'text-loss') : ''}`} style={{ fontWeight: 600 }}>
                        {td.gp > 0 ? `${fmtPct(val)}%` : '—'}
                      </span>
                      <span className="text-muted" style={{ fontSize: 10.5 }}>avg {(avg * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Locker-Room & Personality Pulse */}
          <div className="panel panel-pad stack-sm" style={{ borderColor: 'rgba(229,163,67,0.28)' }}>
            <div className="row-between">
              <div className="panel-title"><Brain size={15} className="text-gold" /> Locker Room &amp; Culture</div>
              <span className={`tag ${culture.chemistry >= 80 ? 'tag-win' : culture.chemistry < 62 ? 'tag-loss' : 'tag-gold'}`}>
                {culture.chemistry}% Chem
              </span>
            </div>
            {culture.strengthNotes.map((s, i) => (
              <div key={`st_${i}`} style={{ fontSize: 12, color: 'var(--accent-win)', padding: '5px 8px', borderRadius: 7, background: 'rgba(53,196,122,0.08)' }}>
                • {s}
              </div>
            ))}
            {culture.frictionNotes.map((f, i) => (
              <div key={`fr_${i}`} style={{ fontSize: 12, color: 'var(--accent-loss)', padding: '5px 8px', borderRadius: 7, background: 'rgba(227,93,86,0.10)' }}>
                • {f}
              </div>
            ))}
            {recentPersonalityNews.length > 0 ? (
              <div className="stack-sm" style={{ gap: 5, marginTop: 2 }}>
                <div className="eyebrow" style={{ fontSize: 10 }}>Recent Locker-Room Moments</div>
                {recentPersonalityNews.map(n => {
                  const targetP = n.playerId ? league.players.find(x => x.id === n.playerId) : null;
                  return (
                    <button
                      key={n.id}
                      onClick={() => targetP && onOpenPlayer(targetP, 'personality')}
                      style={{
                        width: '100%', textAlign: 'left', padding: '7px 9px', borderRadius: 8, cursor: targetP ? 'pointer' : 'default',
                        background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: 11.5, color: 'var(--text-secondary)',
                      }}
                    >
                      {n.text}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-muted" style={{ fontSize: 11.5 }}>
                Locker-room moments, mentorship, technical fouls, contract-year surges, and trade-demand chatter appear here as the season unfolds.
              </div>
            )}
          </div>

          {/* Injury & Suspension Report */}
          {injured.length > 0 && (
            <div className="panel panel-pad stack-sm">
              <div className="panel-title"><AlertTriangle size={15} className="text-loss" /> Unavailable Report</div>
              {injured.map(p => (
                <div key={p.id} className="row-between" style={{ fontSize: 12.5 }}>
                  <span><strong>{p.name}</strong> ({p.pos})</span>
                  {p.injury
                    ? <span className="tag tag-loss">{p.injury.type} · {p.injury.gamesLeft}g</span>
                    : <span className="tag tag-loss">Suspended · {p.suspension.gamesLeft}g</span>}
                </div>
              ))}
            </div>
          )}

          {/* Recent Results */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between">
              <div className="panel-title">Recent Games</div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('standings')}>All</button>
            </div>
            {recentGames.length === 0 ? (
              <div className="text-muted" style={{ fontSize: 12.5, padding: '8px 0' }}>No games played yet. Tip off above!</div>
            ) : (
              recentGames.map(g => {
                const isHome = g.homeId === userTeam.id;
                const myPts = isHome ? g.homeScore : g.awayScore;
                const oppPts = isHome ? g.awayScore : g.homeScore;
                const won = myPts > oppPts;
                const oId = isHome ? g.awayId : g.homeId;
                return (
                  <button
                    key={g.id}
                    onClick={() => onOpenBoxScore(g)}
                    className="row-between"
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                      background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', textAlign: 'left',
                    }}
                  >
                    <div className="row" style={{ gap: 8 }}>
                      <span className={`tag ${won ? 'tag-win' : 'tag-loss'}`} style={{ minWidth: 26, justifyContent: 'center' }}>{won ? 'W' : 'L'}</span>
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>{isHome ? 'vs' : '@'} {oId}</span>
                    </div>
                    <span className="font-mono tabular" style={{ fontSize: 12.5 }}>{myPts}-{oppPts}{g.ot ? ` (${g.ot}OT)` : ''}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* League Wire */}
          <div className="panel panel-pad stack-sm">
            <div className="panel-title"><Award size={15} className="text-gold" /> League Wire</div>
            {league.news.slice(0, 6).map(n => {
              const targetP = n.playerId ? league.players.find(x => x.id === n.playerId) : null;
              return (
                <div
                  key={n.id}
                  onClick={() => targetP && onOpenPlayer(targetP, n.cat === 'Personality' ? 'personality' : 'overview')}
                  style={{ fontSize: 12.5, paddingBottom: 7, borderBottom: '1px solid var(--border-subtle)', cursor: targetP ? 'pointer' : 'default' }}
                >
                  <span className={`tag ${n.cat === 'Personality' ? 'tag-gold' : ''}`} style={{ marginRight: 6, fontSize: 9.5, padding: '1px 5px' }}>{n.cat}</span>
                  <span className="text-secondary">{n.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
