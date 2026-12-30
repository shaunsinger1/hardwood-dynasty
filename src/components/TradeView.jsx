import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { evaluateTrade, executeTrade, findTradeOffers, TRADE_DEADLINE_DAY } from '../game/franchiseEngine.js';
import { calcPlayerTradeValue, fmtMoney } from '../game/analytics.js';
import { TeamSwatch, OvrPill, ConfirmDialog } from './Shared.jsx';

export function TradeView({ league, preselectedShopId = null, onLeagueMutated, onNotify }) {
  const userTeam = league.teams.find(t => t.id === league.userTeamId);
  const otherTeams = league.teams.filter(t => t.id !== userTeam.id);

  const [partnerId, setPartnerId] = useState(otherTeams[0]?.id || 'LAL');
  const [outA, setOutA] = useState(preselectedShopId ? [preselectedShopId] : []);
  const [outB, setOutB] = useState([]);
  const [picksA, setPicksA] = useState([]);
  const [picksB, setPicksB] = useState([]);
  const [shopResults, setShopResults] = useState(null);
  const [shopPlayerId, setShopPlayerId] = useState(preselectedShopId || '');
  const [confirmTrade, setConfirmTrade] = useState(null);

  useEffect(() => {
    setOutA([]);
    setOutB([]);
    setPicksA([]);
    setPicksB([]);
    setShopResults(null);
    setShopPlayerId('');
    setPartnerId(prev => (prev === userTeam.id ? (otherTeams[0]?.id || 'LAL') : prev));
  }, [userTeam.id]);

  const partner = league.teams.find(t => t.id === partnerId) || otherTeams[0];
  const myPlayers = league.players.filter(p => p.teamId === userTeam.id).sort((a, b) => b.ovr - a.ovr);
  const partnerPlayers = league.players.filter(p => p.teamId === partnerId).sort((a, b) => b.ovr - a.ovr);
  const myPicks = league.draftPicks.filter(pk => pk.ownerTeamId === userTeam.id).sort((a, b) => a.year - b.year || a.round - b.round);
  const partnerPicks = league.draftPicks.filter(pk => pk.ownerTeamId === partnerId).sort((a, b) => a.year - b.year || a.round - b.round);

  const evaluation = useMemo(() => {
    return evaluateTrade(league, userTeam.id, partnerId, outA, outB, picksA, picksB);
  }, [league, userTeam.id, partnerId, outA, outB, picksA, picksB]);

  const toggle = (list, setList, id) => {
    setList(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handlePartnerChange = (id) => {
    setPartnerId(id);
    setOutB([]);
    setPicksB([]);
  };

  const doExecute = () => {
    if (!evaluation.accepted) return;
    if (executeTrade(league, evaluation, userTeam.id, partnerId)) {
      onNotify(`Trade completed with ${partner.name}!`);
      setOutA([]); setOutB([]); setPicksA([]); setPicksB([]);
      onLeagueMutated();
    }
  };

  const handleExecute = () => {
    if (!evaluation.accepted) return;
    setConfirmTrade({
      title: 'Complete Trade?',
      message: `Are you sure you want to finalize this trade between ${userTeam.abbr} and ${partner.abbr}?`,
      confirmLabel: 'Yes, Complete Trade',
      onConfirm: () => { setConfirmTrade(null); doExecute(); },
    });
  };

  const handleShop = (pid = shopPlayerId) => {
    if (!pid) return;
    setShopPlayerId(pid);
    const offers = findTradeOffers(league, pid);
    setShopResults(offers);
    if (!offers.length) onNotify('No teams matched salary/value for this player right now.');
  };

  const handleAcceptShop = (offer) => {
    setConfirmTrade({
      title: `Accept Offer from ${offer.team.name}?`,
      message: `Are you sure you want to complete this trade with ${offer.team.city} ${offer.team.name}?`,
      confirmLabel: 'Yes, Accept Trade',
      onConfirm: () => {
        setConfirmTrade(null);
        if (executeTrade(league, offer.eval, userTeam.id, offer.teamId)) {
          onNotify(`Accepted offer from ${offer.team.name}!`);
          setShopResults(null);
          setOutA([]); setOutB([]); setPicksA([]); setPicksB([]);
          onLeagueMutated();
        }
      },
    });
  };

  const deadlinePassed = league.phase === 'regular' && league.currentDay > TRADE_DEADLINE_DAY;

  return (
    <div className="stack-lg">
      {/* Trade Finder / Shop Player Bar */}
      <div className="panel panel-pad row-between row-wrap">
        <div>
          <div className="panel-title"><Sparkles size={15} className="text-gold" /> Trade Finder — Shop a Player</div>
          <div className="text-muted" style={{ fontSize: 12 }}>Instantly receive realistic offers from AI GMs around the league.</div>
        </div>
        <div className="row-wrap">
          <select className="select" value={shopPlayerId} onChange={e => setShopPlayerId(e.target.value)}>
            <option value="">Select player to shop...</option>
            {myPlayers.map(p => (
              <option key={p.id} value={p.id}>{p.name} ({p.pos}, {p.ovr} OVR, {fmtMoney(p.contract.salary)})</option>
            ))}
          </select>
          <button className="btn btn-primary" disabled={!shopPlayerId || deadlinePassed} onClick={() => handleShop(shopPlayerId)}>
            Find Offers
          </button>
        </div>
      </div>

      {shopResults && shopResults.length > 0 && (
        <div className="grid-3">
          {shopResults.map(offer => (
            <div key={offer.teamId} className="panel panel-pad stack-sm" style={{ borderColor: 'rgba(229,163,67,0.35)' }}>
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <TeamSwatch team={offer.team} size="sm" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{offer.team.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{offer.team.status}</div>
                  </div>
                </div>
                <span className="tag tag-win">Ready</span>
              </div>
              <div style={{ fontSize: 12.5 }}>
                <div className="text-muted" style={{ fontSize: 10.5, marginBottom: 2 }}>YOU RECEIVE:</div>
                {offer.playersIn.map(p => (
                  <div key={p.id}><strong>{p.name}</strong> ({p.pos}, {p.ovr} OVR, {fmtMoney(p.contract.salary)})</div>
                ))}
                {offer.picksIn.map(pk => (
                  <div key={pk.id} className="text-gold">{pk.year} Round {pk.round} ({pk.originalTeamId})</div>
                ))}
              </div>
              <button className="btn btn-sm btn-primary" onClick={() => handleAcceptShop(offer)}>Accept Trade</button>
            </div>
          ))}
        </div>
      )}

      {/* Dual-Team Trade Machine */}
      <div className="grid-2">
        {/* User Team Side */}
        <div className="panel panel-pad stack-md">
          <div className="row-between">
            <div className="row" style={{ gap: 10 }}>
              <TeamSwatch team={userTeam} />
              <div>
                <div style={{ fontWeight: 700 }}>{userTeam.city} {userTeam.name}</div>
                <div className="text-muted" style={{ fontSize: 11.5 }}>Sending: {fmtMoney(evaluation.salOutA || 0)} · New Pay: {fmtMoney(evaluation.newPayA || 0)}</div>
              </div>
            </div>
            <span className="tag tag-gold">Your Team</span>
          </div>

          <div className="stack-sm" style={{ maxHeight: 330, overflowY: 'auto' }}>
            {myPlayers.map(p => {
              const sel = outA.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => toggle(outA, setOutA, p.id)}
                  className="row-between"
                  style={{
                    width: '100%', padding: '7px 10px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                    background: sel ? 'var(--accent-gold-soft)' : 'var(--bg-elevated)',
                    border: sel ? '1px solid rgba(229,163,67,0.55)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="row" style={{ gap: 8 }}>
                    <OvrPill ovr={p.ovr} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.pos} · Age {p.age} · {p.contract.yearsLeft}y</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono" style={{ fontSize: 12 }}>{fmtMoney(p.contract.salary)}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Val {calcPlayerTradeValue(p, partner?.status)}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>Draft Picks</div>
            <div className="row-wrap" style={{ gap: 6 }}>
              {myPicks.map(pk => {
                const sel = picksA.includes(pk.id);
                return (
                  <button
                    key={pk.id}
                    className={`btn btn-sm ${sel ? 'btn-primary' : ''}`}
                    onClick={() => toggle(picksA, setPicksA, pk.id)}
                  >
                    {pk.year} R{pk.round} ({pk.originalTeamId})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Partner Team Side */}
        <div className="panel panel-pad stack-md">
          <div className="row-between">
            <div className="row" style={{ gap: 10 }}>
              <TeamSwatch team={partner} />
              <div>
                <select className="select" value={partnerId} onChange={e => handlePartnerChange(e.target.value)} style={{ fontWeight: 700, padding: '4px 8px' }}>
                  {otherTeams.map(t => <option key={t.id} value={t.id}>{t.city} {t.name} ({t.status})</option>)}
                </select>
                <div className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }}>Sending: {fmtMoney(evaluation.salOutB || 0)} · New Pay: {fmtMoney(evaluation.newPayB || 0)}</div>
              </div>
            </div>
            <span className="tag">{partner?.status}</span>
          </div>

          <div className="stack-sm" style={{ maxHeight: 330, overflowY: 'auto' }}>
            {partnerPlayers.map(p => {
              const sel = outB.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => toggle(outB, setOutB, p.id)}
                  className="row-between"
                  style={{
                    width: '100%', padding: '7px 10px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                    background: sel ? 'var(--accent-info-soft)' : 'var(--bg-elevated)',
                    border: sel ? '1px solid rgba(78,165,217,0.55)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="row" style={{ gap: 8 }}>
                    <OvrPill ovr={p.ovr} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.pos} · Age {p.age} · {p.contract.yearsLeft}y</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono" style={{ fontSize: 12 }}>{fmtMoney(p.contract.salary)}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Val {calcPlayerTradeValue(p, partner?.status)}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>Draft Picks</div>
            <div className="row-wrap" style={{ gap: 6 }}>
              {partnerPicks.map(pk => {
                const sel = picksB.includes(pk.id);
                return (
                  <button
                    key={pk.id}
                    className={`btn btn-sm ${sel ? 'btn-primary' : ''}`}
                    onClick={() => toggle(picksB, setPicksB, pk.id)}
                  >
                    {pk.year} R{pk.round} ({pk.originalTeamId})
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Verdict Bar */}
      <div className="panel panel-pad row-between row-wrap" style={{ borderColor: evaluation.accepted ? 'rgba(53,196,122,0.5)' : 'var(--border-default)' }}>
        <div className="row" style={{ gap: 12 }}>
          {evaluation.accepted ? <CheckCircle2 size={22} className="text-win" /> : <AlertCircle size={22} className="text-gold" />}
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{evaluation.reason}</div>
            {(outA.length + outB.length + picksA.length + picksB.length) > 0 && (
              <div className="font-mono text-muted" style={{ fontSize: 11.5 }}>
                {partner?.abbr} Interest Ratio: {Math.round((evaluation.ratio || 0) * 100)}% (needs ≥96%) · In {evaluation.valInForB || 0} vs Out {evaluation.valOutForB || 0}
              </div>
            )}
          </div>
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={() => { setOutA([]); setOutB([]); setPicksA([]); setPicksB([]); }}>Reset</button>
          <button className="btn btn-win btn-lg" disabled={!evaluation.accepted} onClick={handleExecute}>
            <ArrowLeftRight size={15} /> Complete Trade
          </button>
        </div>
      </div>

      {/* Recent Trades Log */}
      {league.tradeLog?.length > 0 && (
        <div className="panel panel-pad stack-sm">
          <div className="eyebrow">Transaction History</div>
          {league.tradeLog.slice(0, 8).map(tr => (
            <div key={tr.id} style={{ fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
              <span className="font-mono text-muted" style={{ marginRight: 8 }}>{tr.year} D{tr.day}</span>
              <strong>{tr.teamAId}</strong> sends {tr.descA} ⇄ <strong>{tr.teamBId}</strong> sends {tr.descB}
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmTrade)}
        title={confirmTrade?.title}
        message={confirmTrade?.message}
        confirmLabel={confirmTrade?.confirmLabel}
        danger={confirmTrade?.danger}
        onConfirm={() => confirmTrade?.onConfirm?.()}
        onCancel={() => setConfirmTrade(null)}
      />
    </div>
  );
}
