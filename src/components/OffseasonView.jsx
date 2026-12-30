import React, { useState } from 'react';
import { Award, Dices, Search, FastForward, DollarSign, ArrowRight, Sparkles } from 'lucide-react';
import { CAP } from '../game/constants.js';
import {
  advanceToLottery, runDraftLottery, startDraft, scoutProspect, makeDraftSelection,
  simNextDraftPick, simUntilUserPick, simRemainingDraft,
  calcFreeAgentInterest, offerFreeAgentContract, simFreeAgencyAI, runProgressionAndStartNextSeason,
  isUserControlledTeam,
} from '../game/franchiseEngine.js';
import { getScoutedProspectView, getTeamPayroll, fmtMoney, fmtHeight } from '../game/analytics.js';
import { estimateFairSalary } from '../game/playerGen.js';
import { TeamSwatch, OvrPill, ConfirmDialog } from './Shared.jsx';

export function OffseasonView({ league, onLeagueMutated, onNotify, onSeasonStarted }) {
  const [offerAmounts, setOfferAmounts] = useState({});
  const [offerYears, setOfferYears] = useState({});
  const [faPos, setFaPos] = useState('ALL');
  const [confirmCfg, setConfirmCfg] = useState(null);

  const phase = league.phase;
  const userTeam = league.teams.find(t => t.id === league.userTeamId);
  const payroll = getTeamPayroll(league.players, userTeam.id);
  const capSpace = CAP.SALARY_CAP - payroll;
  const myRosterCount = league.players.filter(p => p.teamId === userTeam.id).length;

  const getPlayer = id => league.players.find(p => p.id === id);
  const getTeam = id => league.teams.find(t => t.id === id);

  // During regular season, show scouting preview of upcoming draft class!
  if (phase === 'regular' || phase === 'playin' || phase === 'playoffs') {
    const topProspects = [...league.draftClass].sort((a, b) => a.mockRank - b.mockRank).slice(0, 30);
    return (
      <div className="stack-lg">
        <div className="panel panel-pad row-between row-wrap">
          <div>
            <div className="eyebrow">Upcoming {league.seasonYear} Draft Class</div>
            <h2 className="font-display" style={{ fontSize: 28, fontWeight: 800 }}>Scouting Board</h2>
            <p className="text-secondary" style={{ fontSize: 12.5 }}>Spend scouting points during the season to uncover true OVR, upside, and badges before draft night.</p>
          </div>
          <div className="tag tag-gold" style={{ fontSize: 13, padding: '6px 12px' }}>
            <Search size={14} /> {league.scoutingPoints ?? 0} Scouting Pts Left
          </div>
        </div>

        <div className="panel table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="num">Mock</th><th>Prospect</th><th>Pos</th><th className="num">Age</th>
                <th>Size</th><th>College</th><th>Archetype</th><th className="num">Scouted OVR</th>
                <th className="num">POT Range</th><th className="text-right">Intel</th>
              </tr>
            </thead>
            <tbody>
              {topProspects.map(pr => {
                const sv = getScoutedProspectView(pr);
                return (
                  <tr key={pr.id}>
                    <td className="num font-mono text-muted">#{pr.mockRank}</td>
                    <td style={{ fontWeight: 600 }}>{pr.name}</td>
                    <td className="text-secondary">{pr.pos}</td>
                    <td className="num">{pr.age}</td>
                    <td className="text-secondary">{fmtHeight(pr.heightIn)}</td>
                    <td className="text-secondary">{pr.college}</td>
                    <td><span className="tag">{pr.archetype}</span></td>
                    <td className="num"><span className="font-mono">{sv.ovrRange}</span></td>
                    <td className="num"><span className="font-mono text-info">{sv.potRange}</span></td>
                    <td className="text-right">
                      {sv.lvl >= 5 ? (
                        <span className="tag tag-win">Fully Scouted</span>
                      ) : (
                        <button
                          className="btn btn-sm"
                          disabled={(league.scoutingPoints || 0) < 3}
                          onClick={() => {
                            if (scoutProspect(league, pr.id, 3)) {
                              onNotify(`Scouted ${pr.name} — intel updated!`);
                              onLeagueMutated();
                            }
                          }}
                        >
                          Scout (-3)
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
    );
  }

  // ===== STEPPER =====
  const steps = [
    { key: 'awards', label: '1. Awards' },
    { key: 'lottery', label: '2. Lottery' },
    { key: 'draft', label: '3. Draft' },
    { key: 'freeagency', label: '4. Free Agency' },
  ];

  const renderStepper = () => (
    <div className="row-wrap" style={{ gap: 8 }}>
      {steps.map(s => (
        <span key={s.key} className={`tag ${phase === s.key ? 'tag-gold' : ''}`} style={{ padding: '5px 11px', fontSize: 12 }}>
          {s.label}
        </span>
      ))}
    </div>
  );

  // ===== AWARDS =====
  if (phase === 'awards' && league.awardsThisYear) {
    const aw = league.awardsThisYear;
    const champ = getTeam(aw.championId);
    const items = [
      ['Most Valuable Player', getPlayer(aw.mvpId)],
      ['Finals MVP', getPlayer(aw.finalsMvpId)],
      ['Defensive Player of the Year', getPlayer(aw.dpoyId)],
      ['Rookie of the Year', getPlayer(aw.royId)],
      ['Sixth Man of the Year', getPlayer(aw.smoyId)],
      ['Most Improved Player', getPlayer(aw.mipId)],
    ];
    return (
      <div className="stack-lg">
        {renderStepper()}
        <div className="panel panel-pad row-between row-wrap" style={{ background: 'linear-gradient(120deg, rgba(229,163,67,0.16), var(--bg-surface))', borderColor: 'rgba(229,163,67,0.45)' }}>
          <div className="row" style={{ gap: 16 }}>
            <TeamSwatch team={champ} size="xl" />
            <div>
              <div className="eyebrow text-gold">{league.seasonYear} World Champions</div>
              <div className="font-display" style={{ fontSize: 38, fontWeight: 800 }}>{champ?.city} {champ?.name}</div>
            </div>
          </div>
          <button className="btn btn-primary btn-lg" onClick={() => { advanceToLottery(league); onLeagueMutated(); }}>
            Proceed to Draft Lottery <ArrowRight size={15} />
          </button>
        </div>

        <div className="grid-3">
          {items.map(([label, p]) => p && (
            <div key={label} className="panel panel-pad stack-sm">
              <div className="eyebrow"><Award size={12} style={{ verticalAlign: -2, marginRight: 4 }} />{label}</div>
              <div className="font-display" style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent-gold)' }}>{p.name}</div>
              <div className="row-between text-secondary" style={{ fontSize: 12.5 }}>
                <span>{p.teamId} · {p.pos}</span>
                <OvrPill ovr={p.ovr} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ===== LOTTERY =====
  if (phase === 'lottery') {
    return (
      <div className="stack-lg">
        {renderStepper()}
        <div className="panel panel-pad row-between row-wrap">
          <div>
            <div className="eyebrow">{league.seasonYear} Draft Lottery</div>
            <h2 className="font-display" style={{ fontSize: 30, fontWeight: 800 }}>Weighted Ping-Pong Draw</h2>
            <p className="text-secondary" style={{ fontSize: 13 }}>Bottom 14 teams enter the lottery with authentic NBA-style top-4 jump odds.</p>
          </div>
          <div className="row">
            {!league.lotteryResults ? (
              <button className="btn btn-primary btn-lg" onClick={() => { runDraftLottery(league); onLeagueMutated(); }}>
                <Dices size={16} /> Run Draft Lottery
              </button>
            ) : (
              <button className="btn btn-primary btn-lg" onClick={() => { startDraft(league); onLeagueMutated(); }}>
                Enter Draft Room <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>

        {league.lotteryResults && (
          <div className="panel table-wrap">
            <table className="data-table">
              <thead><tr><th className="num">Pick</th><th>Team</th><th className="num">Pre-Lot Rank</th><th className="num">Movement</th><th className="num">#1 Odds</th></tr></thead>
              <tbody>
                {league.lotteryResults.map(r => {
                  const t = getTeam(r.teamId);
                  return (
                    <tr key={r.slot} className={isUserControlledTeam(league, r.teamId) ? 'user-row' : ''}>
                      <td className="num font-display" style={{ fontSize: 20, fontWeight: 800, color: r.slot <= 4 ? 'var(--accent-gold)' : 'inherit' }}>#{r.slot}</td>
                      <td><div className="row" style={{ gap: 8 }}><TeamSwatch team={t} size="sm" /><span style={{ fontWeight: 600 }}>{t?.city} {t?.name}</span></div></td>
                      <td className="num text-muted">#{r.origRank}</td>
                      <td className={`num ${r.delta > 0 ? 'text-win' : r.delta < 0 ? 'text-loss' : 'text-muted'}`} style={{ fontWeight: 600 }}>
                        {r.delta > 0 ? `↑ +${r.delta}` : r.delta < 0 ? `↓ ${r.delta}` : '—'}
                      </td>
                      <td className="num font-mono">{r.odds.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ===== LIVE DRAFT ROOM =====
  if (phase === 'draft') {
    const slot = league.draftOrder?.[league.draftPickIndex];
    const onClockTeam = slot ? getTeam(slot.teamId) : null;
    const isUserTurn = slot && isUserControlledTeam(league, slot.teamId);
    const recentPicks = (league.draftOrder || []).slice(Math.max(0, league.draftPickIndex - 10), league.draftPickIndex).reverse();
    const avail = [...league.draftClass].sort((a, b) => a.mockRank - b.mockRank);

    return (
      <div className="stack-lg">
        {renderStepper()}
        <div className="panel panel-pad row-between row-wrap" style={{ borderColor: isUserTurn ? 'var(--accent-gold)' : 'var(--border-default)' }}>
          <div className="row" style={{ gap: 14 }}>
            <TeamSwatch team={onClockTeam} size="lg" />
            <div>
              <div className="eyebrow">{isUserTurn ? `YOU ARE ON THE CLOCK (${onClockTeam?.abbr})!` : 'On The Clock'}</div>
              <div className="font-display" style={{ fontSize: 28, fontWeight: 800 }}>
                Pick #{slot?.pick} (R{slot?.round}) — {onClockTeam?.city} {onClockTeam?.name}
              </div>
            </div>
          </div>
          <div className="row-wrap">
            {!isUserTurn && <button className="btn btn-sm" onClick={() => { simNextDraftPick(league); onLeagueMutated(); }}>Sim Pick</button>}
            {!isUserTurn && <button className="btn btn-sm btn-primary" onClick={() => { simUntilUserPick(league); onLeagueMutated(); }}>Sim to My Pick</button>}
            <button
              className="btn btn-sm"
              onClick={() => setConfirmCfg({
                title: 'Finish Entire Draft?',
                message: 'Are you sure you want to auto-sim all remaining draft picks (including your teams’ remaining picks)?',
                confirmLabel: 'Yes, Finish Draft',
                onConfirm: () => { setConfirmCfg(null); simRemainingDraft(league); onLeagueMutated(); },
              })}
            >
              <FastForward size={13} /> Finish Draft
            </button>
          </div>
          <ConfirmDialog
            open={Boolean(confirmCfg)}
            title={confirmCfg?.title}
            message={confirmCfg?.message}
            confirmLabel={confirmCfg?.confirmLabel}
            danger={confirmCfg?.danger}
            onConfirm={() => confirmCfg?.onConfirm?.()}
            onCancel={() => setConfirmCfg(null)}
          />
        </div>

        <div className="grid-asymmetric">
          <div className="panel table-wrap">
            <div className="panel-header">
              <div className="panel-title">Best Available Prospects ({avail.length})</div>
              <span className="tag tag-gold">{league.scoutingPoints} Scout Pts</span>
            </div>
            <table className="data-table">
              <thead><tr><th className="num">Rank</th><th>Prospect</th><th>Pos</th><th className="num">Age</th><th>Archetype</th><th className="num">OVR</th><th className="num">POT</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {avail.slice(0, 36).map(pr => {
                  const sv = getScoutedProspectView(pr);
                  return (
                    <tr key={pr.id}>
                      <td className="num font-mono text-muted">#{pr.mockRank}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{pr.name}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{fmtHeight(pr.heightIn)} · {pr.college}</div>
                      </td>
                      <td>{pr.pos}</td>
                      <td className="num">{pr.age}</td>
                      <td><span className="tag">{pr.archetype}</span></td>
                      <td className="num font-mono">{sv.ovrRange}</td>
                      <td className="num font-mono text-info">{sv.potRange}</td>
                      <td className="text-right">
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                          {sv.lvl < 5 && (league.scoutingPoints || 0) >= 3 && (
                            <button className="btn btn-sm" onClick={() => { scoutProspect(league, pr.id, 3); onLeagueMutated(); }}>Scout</button>
                          )}
                          <button
                            className="btn btn-sm btn-primary"
                            disabled={!isUserTurn}
                            onClick={() => {
                              const picked = makeDraftSelection(league, pr.id);
                              if (picked) onNotify(`Drafted ${picked.name} (${picked.ovr} OVR / ${picked.potential} POT)!`);
                              onLeagueMutated();
                            }}
                          >
                            Draft
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="panel panel-pad stack-sm">
            <div className="eyebrow">Recent Selections</div>
            {recentPicks.length === 0 ? <div className="text-muted" style={{ fontSize: 12 }}>Draft hasn't started yet.</div> : recentPicks.map(pk => (
              <div key={pk.pick} className="row-between" style={{ padding: '7px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 12.5 }}>
                <div>
                  <span className="font-mono text-gold" style={{ marginRight: 6 }}>#{pk.pick}</span>
                  <span className="text-secondary" style={{ marginRight: 6 }}>{pk.teamId}</span>
                  <strong>{pk.selectedName}</strong>
                </div>
                <span className="text-muted">{pk.selectedPos}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ===== FREE AGENCY =====
  const fas = league.players
    .filter(p => !p.teamId && (faPos === 'ALL' || p.pos === faPos))
    .sort((a, b) => b.ovr - a.ovr);

  return (
    <div className="stack-lg">
      {renderStepper()}
      <div className="panel panel-pad row-between row-wrap">
        <div>
          <div className="eyebrow">Free Agency Market · Day {league.faDay || 1}</div>
          <div className="row-wrap" style={{ gap: 18, marginTop: 4 }}>
            <span className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>
              Cap Space: <span className={capSpace >= 0 ? 'text-win' : 'text-loss'}>{fmtMoney(capSpace)}</span>
            </span>
            <span className="text-secondary" style={{ fontSize: 13 }}>MLE Available: ${CAP.MLE.toFixed(1)}M · Roster: {myRosterCount}/{CAP.ROSTER_MAX}</span>
          </div>
        </div>
        <div className="row-wrap">
          <button className="btn btn-sm" onClick={() => { const n = simFreeAgencyAI(league); onNotify(`AI teams signed ${n} free agents.`); onLeagueMutated(); }}>
            Sim FA Day
          </button>
          <button className="btn btn-primary btn-lg" onClick={() => {
            simFreeAgencyAI(league);
            const prog = runProgressionAndStartNextSeason(league);
            onSeasonStarted(prog);
          }}>
            <Sparkles size={15} /> Start {league.seasonYear + 1} Season
          </button>
        </div>
      </div>

      <div className="seg-tabs">
        {['ALL', 'PG', 'SG', 'SF', 'PF', 'C'].map(pos => (
          <button key={pos} className={`seg-tab ${faPos === pos ? 'active' : ''}`} onClick={() => setFaPos(pos)}>{pos}</button>
        ))}
      </div>

      <div className="panel table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Player</th><th>Pos</th><th className="num">Age</th><th className="num">OVR</th><th className="num">POT</th><th>Archetype</th><th className="num">Asking</th><th>Your Offer</th><th>Interest</th><th className="text-right">Sign</th></tr>
          </thead>
          <tbody>
            {fas.slice(0, 45).map(p => {
              const ask = p.askingSalary || estimateFairSalary(p.ovr, p.age, p.potential);
              const sal = offerAmounts[p.id] ?? ask;
              const yrs = offerYears[p.id] ?? (p.age <= 27 ? 3 : 2);
              const interest = calcFreeAgentInterest(league, p, userTeam.id, sal, yrs);
              return (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.name}</td>
                  <td>{p.pos}</td>
                  <td className="num">{p.age}</td>
                  <td className="num"><OvrPill ovr={p.ovr} /></td>
                  <td className="num text-info">{p.potential}</td>
                  <td><span className="tag">{p.archetype}</span></td>
                  <td className="num font-mono">{fmtMoney(ask)}</td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <input type="number" className="input" style={{ width: 68, padding: '4px 6px', fontSize: 12 }} step={0.5} min={1.4} max={63} value={sal} onChange={e => setOfferAmounts(prev => ({ ...prev, [p.id]: Number(e.target.value) }))} />
                      <select className="select" style={{ padding: '4px 6px', fontSize: 12 }} value={yrs} onChange={e => setOfferYears(prev => ({ ...prev, [p.id]: Number(e.target.value) }))}>
                        {[1, 2, 3, 4].map(y => <option key={y} value={y}>{y}y</option>)}
                      </select>
                    </div>
                  </td>
                  <td>
                    <span className={`tag ${interest.willSign ? 'tag-win' : interest.score >= 50 ? 'tag-gold' : 'tag-loss'}`}>
                      {interest.score}% · {interest.label}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        const res = offerFreeAgentContract(league, p.id, sal, yrs);
                        onNotify(res.msg);
                        onLeagueMutated();
                      }}
                    >
                      <DollarSign size={12} /> Offer
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
