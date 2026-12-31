import React, { useState, useEffect } from 'react';
import { Activity, AlertTriangle, Clock, ShieldAlert, TrendingUp, Zap } from 'lucide-react';
import {
  BODY_PARTS,
  BODY_PART_KEYS,
  RECOVERY_CONFIG,
  WEAR_TEAR_CONFIG,
} from '../game/injuryConfig.js';
import {
  getPlayerBodyHealthReport,
  getPlayerInjuryAttrPenalties,
  setInjuryRecoveryMode,
} from '../game/injuryEngine.js';

const VIEW_MODES = [
  { id: 'combined', label: 'Combined Risk', desc: 'Short-Term + Long-Term + Synergy' },
  { id: 'shortTerm', label: 'Short-Term Wear', desc: 'Acute load · recovers with rest' },
  { id: 'longTerm', label: 'Long-Term Wear', desc: 'Career scar & structural mileage' },
];

const SEVERITY_BADGE = {
  knock: { label: 'Knock', color: '#94a3b8' },
  minor: { label: 'Minor', color: '#e5b84b' },
  moderate: { label: 'Moderate', color: '#f97316' },
  major: { label: 'Major', color: '#e35d56' },
  career_altering: { label: 'Career-Altering', color: '#dc2626' },
};

function getPartScoreForMode(partInfo, mode) {
  if (!partInfo) return { value: 0, tier: WEAR_TEAR_CONFIG.riskColorTiers[0] };
  if (mode === 'shortTerm') return { value: partInfo.shortTerm, tier: partInfo.shortTermTier };
  if (mode === 'longTerm') return { value: partInfo.longTerm, tier: partInfo.longTermTier };
  return { value: partInfo.combined, tier: partInfo.combinedTier };
}

export default function BodyHealthDiagram({
  player,
  currentDay = 0,
  isMine = false,
  onRecoveryChanged = null,
}) {
  const [viewMode, setViewMode] = useState('combined'); // 'combined' | 'shortTerm' | 'longTerm'
  const [historyTab, setHistoryTab] = useState('both'); // 'both' | 'short' | 'long'
  const [, setLocalTick] = useState(0);

  const report = getPlayerBodyHealthReport(player, currentDay);
  const penInfo = getPlayerInjuryAttrPenalties(player);

  const defaultSelected = player.injury?.bodyPart
    || player.activeKnock?.bodyPart
    || player.recoveryRamp?.bodyPart
    || report.highestRiskPart
    || 'knee';

  const [selectedPart, setSelectedPart] = useState(defaultSelected);

  useEffect(() => {
    setSelectedPart(defaultSelected);
  }, [player.id]);

  const sel = report.parts[selectedPart] || report.parts.ankle;
  const inj = player.injury;
  const isHeadInj = inj && (inj.bodyPart === 'head' || BODY_PARTS[inj.bodyPart]?.mustSitUntilCleared);

  const zoneColor = (partKey) => getPartScoreForMode(report.parts[partKey], viewMode).tier.color;
  const zoneScore = (partKey) => Math.round(getPartScoreForMode(report.parts[partKey], viewMode).value);
  const isSel = (partKey) => selectedPart === partKey;

  const zoneFill = (partKey) => {
    const col = zoneColor(partKey);
    const val = zoneScore(partKey);
    const opacity = val >= 75 ? 0.58 : val >= 50 ? 0.46 : val >= 25 ? 0.34 : 0.22;
    return { fill: col, fillOpacity: isSel(partKey) ? Math.min(0.75, opacity + 0.18) : opacity };
  };

  const handleModeChange = (modeId) => {
    const res = setInjuryRecoveryMode(player, modeId);
    if (res.ok) {
      setLocalTick(n => n + 1);
      if (onRecoveryChanged) onRecoveryChanged();
    }
  };

  return (
    <div className="stack-md">
      {/* Top Banner + View Toggle */}
      <div
        className="panel panel-pad stack-sm"
        style={{
          borderColor: report.overallTier.border,
          background: `linear-gradient(135deg, ${report.overallTier.bg}, rgba(18,22,30,0.65))`,
        }}
      >
        <div className="row-between row-wrap" style={{ gap: 10 }}>
          <div>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <Activity size={16} style={{ color: report.overallTier.color }} />
              <div className="panel-title">Medical Body Map &amp; Wear &amp; Tear</div>
              <span
                className="tag"
                style={{
                  color: report.overallTier.color,
                  borderColor: report.overallTier.border,
                  background: report.overallTier.bg,
                  fontSize: 10.5,
                  fontWeight: 700,
                }}
              >
                {report.overallTier.label} ({Math.round(report.overallCombined)})
              </span>
            </div>
            <div className="text-secondary" style={{ fontSize: 11.5, marginTop: 3 }}>
              Short-Term acute strain &amp; Long-Term career wear are tracked separately yet connected — switch views to inspect how they combine into injury &amp; re-injury risk.
            </div>
          </div>

          <div className="seg-tabs">
            {VIEW_MODES.map(m => (
              <button
                key={m.id}
                type="button"
                className={`seg-tab ${viewMode === m.id ? 'active' : ''}`}
                title={m.desc}
                onClick={() => setViewMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: 8, marginTop: 4 }}>
          <div className="panel" style={{ padding: '7px 10px', borderColor: report.overallTier.border }}>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>Combined Risk</div>
            <div className="font-display tabular" style={{ fontSize: 20, fontWeight: 800, color: report.overallTier.color }}>
              {Math.round(report.overallCombined)}
              <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 4 }}>{report.overallTier.shortLabel}</span>
            </div>
          </div>
          <div className="panel" style={{ padding: '7px 10px', borderColor: report.overallShortTermTier.border }}>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>Short-Term Wear</div>
            <div className="font-display tabular" style={{ fontSize: 20, fontWeight: 800, color: report.overallShortTermTier.color }}>
              {Math.round(report.overallShortTerm)}
              <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 4 }}>Acute</span>
            </div>
          </div>
          <div className="panel" style={{ padding: '7px 10px', borderColor: report.overallLongTermTier.border }}>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>Long-Term Wear</div>
            <div className="font-display tabular" style={{ fontSize: 20, fontWeight: 800, color: report.overallLongTermTier.color }}>
              {Math.round(report.overallLongTerm)}
              <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 4 }}>Career</span>
            </div>
          </div>
          <div className="panel" style={{ padding: '7px 10px' }}>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>Durability</div>
            <div
              className="font-display tabular"
              style={{
                fontSize: 20,
                fontWeight: 800,
                color: report.durability >= 82 ? '#35c47a' : report.durability >= 65 ? '#e5b84b' : '#e35d56',
              }}
            >
              {report.durability}
              <span className="text-muted" style={{ fontSize: 10, fontWeight: 500, marginLeft: 4 }}>/99</span>
            </div>
          </div>
          <div className="panel" style={{ padding: '7px 10px' }}>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>Fatigue</div>
            <div
              className="font-display tabular"
              style={{
                fontSize: 20,
                fontWeight: 800,
                color: report.fatigue >= 65 ? '#e35d56' : report.fatigue >= 40 ? '#e5b84b' : '#35c47a',
              }}
            >
              {Math.round(report.fatigue)}
              <span className="text-muted" style={{ fontSize: 10, fontWeight: 500, marginLeft: 4 }}>/100</span>
            </div>
          </div>
        </div>

        {/* Color Risk Legend */}
        <div className="row-wrap" style={{ gap: 10, fontSize: 10.5, paddingTop: 2 }}>
          <span className="text-muted" style={{ fontWeight: 600 }}>Color Key:</span>
          {WEAR_TEAR_CONFIG.riskColorTiers.map(t => (
            <span key={t.id} className="row" style={{ gap: 5, alignItems: 'center' }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: t.color, display: 'inline-block', boxShadow: `0 0 6px ${t.color}` }} />
              <span style={{ color: t.color, fontWeight: 600 }}>{t.label}</span>
              <span className="text-muted">({t.min}–{t.max})</span>
            </span>
          ))}
        </div>
      </div>

      {/* Active Injury / Recovery Plan Controls if injured or returning */}
      {inj && (
        <div className="panel panel-pad stack-sm" style={{ background: 'rgba(227,93,86,0.09)', borderColor: 'rgba(227,93,86,0.38)' }}>
          <div className="row-between row-wrap" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 7, alignItems: 'center' }}>
              <ShieldAlert size={15} style={{ color: 'var(--accent-loss)' }} />
              <strong style={{ color: 'var(--accent-loss)', fontSize: 13 }}>
                ACTIVE INJURY: {inj.type} — OUT {inj.gamesLeft}g
              </strong>
              <span className="tag tag-loss" style={{ fontSize: 10 }}>
                {inj.severityLabel || inj.severity} · {inj.bodyPartLabel || inj.bodyPart}
              </span>
            </div>
            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
              <span className="text-secondary" style={{ fontSize: 11.5 }}>Recovery Plan:</span>
              <div className="seg-tabs">
                {Object.values(RECOVERY_CONFIG.modes).map(m => {
                  const activeMode = (inj.recoveryMode || 'rest') === m.id;
                  const blocked = m.id === 'rush' && isHeadInj;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={blocked || !isMine}
                      title={blocked ? 'Head / concussion injuries must sit until cleared' : m.desc}
                      className={`seg-tab ${activeMode ? 'active' : ''}`}
                      style={{ padding: '3px 9px', fontSize: 11, opacity: blocked ? 0.4 : 1 }}
                      onClick={() => handleModeChange(m.id)}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {!isHeadInj && (inj.recoveryMode === 'rush' || inj.wasRushed) && (
            <div style={{ fontSize: 11, color: 'var(--accent-loss)' }}>
              Rushing back adds +{WEAR_TEAR_CONFIG.shortTerm.rushBackSpike} Short-Term strain, +{WEAR_TEAR_CONFIG.longTerm.rushBackPermanentBleed} permanent Long-Term scar wear, and {RECOVERY_CONFIG.modes.rush.reinjuryRiskMult}× re-injury risk!
            </div>
          )}
        </div>
      )}

      {!inj && penInfo.active && (
        <div className="panel panel-pad row-between row-wrap" style={{ gap: 8, background: 'rgba(229,163,67,0.09)', borderColor: 'rgba(229,163,67,0.38)', fontSize: 12 }}>
          <strong style={{ color: 'var(--accent-gold)' }}>{penInfo.label}</strong>
          <span className="text-muted">
            Readiness {penInfo.readinessPct}% · Active penalties: {Object.entries(penInfo.penalties).map(([k, v]) => `${k} ${v}`).join(', ')}
          </span>
        </div>
      )}

      {/* Main 2-Column Interactive Body Diagram + Zone Breakdown */}
      <div className="grid-2" style={{ alignItems: 'start', gap: 14 }}>
        {/* LEFT: Interactive SVG Human Silhouette */}
        <div className="panel panel-pad stack-sm" style={{ alignItems: 'center' }}>
          <div className="row-between" style={{ width: '100%' }}>
            <div className="eyebrow">
              Interactive Body Map · {VIEW_MODES.find(m => m.id === viewMode)?.label}
            </div>
            <span className="text-muted" style={{ fontSize: 10.5 }}>Tap any zone</span>
          </div>

          <div style={{ width: '100%', maxWidth: 280, margin: '2px auto 0' }}>
            <svg
              viewBox="0 0 260 400"
              style={{ width: '100%', height: 'auto', display: 'block', userSelect: 'none' }}
              role="img"
              aria-label="Player body injury and wear-and-tear diagram"
            >
              <defs>
                <filter id="hdZoneGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Subtle anatomical court-grid backdrop */}
              <circle cx="130" cy="200" r="118" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="130" y1="18" x2="130" y2="384" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="3 4" />

              {/* Base Athletic Silhouette */}
              <g fill="rgba(148,163,184,0.12)" stroke="rgba(148,163,184,0.42)" strokeWidth="1.8" strokeLinejoin="round">
                {/* Head & Neck */}
                <ellipse cx="130" cy="44" rx="22" ry="26" />
                <path d="M120 69 L120 82 L140 82 L140 69" />
                {/* Torso & Pelvis */}
                <path d="M90 86 Q130 78 170 86 L162 178 Q130 188 98 178 Z" />
                <path d="M98 178 L162 178 L166 214 L138 222 L130 206 L122 222 L94 214 Z" />
                {/* Left Arm (viewer's left) */}
                <path d="M90 86 L68 104 L52 162 L40 208 L54 212 L68 168 L84 122 Z" />
                {/* Right Arm (viewer's right) */}
                <path d="M170 86 L192 104 L208 162 L220 208 L206 212 L192 168 L176 122 Z" />
                {/* Hands */}
                <ellipse cx="44" cy="224" rx="10" ry="14" />
                <ellipse cx="216" cy="224" rx="10" ry="14" />
                {/* Left Leg */}
                <path d="M96 214 L125 220 L121 294 L117 356 L99 356 L96 292 Z" />
                {/* Right Leg */}
                <path d="M164 214 L135 220 L139 294 L143 356 L161 356 L164 292 Z" />
                {/* Feet / Ankles */}
                <path d="M98 356 L118 356 L120 374 L88 378 Q86 368 98 356 Z" />
                <path d="M162 356 L142 356 L140 374 L172 378 Q174 368 162 356 Z" />
              </g>

              {/* ====== CLICKABLE COLOR-CODED ANATOMICAL ZONES ====== */}

              {/* 1. HEAD / CONCUSSION */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('head')}>
                <ellipse
                  cx="130"
                  cy="44"
                  rx="24"
                  ry="27"
                  {...zoneFill('head')}
                  stroke={zoneColor('head')}
                  strokeWidth={isSel('head') ? 3 : 1.8}
                  filter={isSel('head') || zoneScore('head') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="130" y="48" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800" fontFamily="monospace">
                  {zoneScore('head')}
                </text>
              </g>

              {/* 2. SHOULDER / ARM */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('shoulder')}>
                <ellipse
                  cx="82"
                  cy="102"
                  rx="20"
                  ry="18"
                  {...zoneFill('shoulder')}
                  stroke={zoneColor('shoulder')}
                  strokeWidth={isSel('shoulder') ? 3 : 1.8}
                  filter={isSel('shoulder') || zoneScore('shoulder') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <ellipse
                  cx="178"
                  cy="102"
                  rx="20"
                  ry="18"
                  {...zoneFill('shoulder')}
                  stroke={zoneColor('shoulder')}
                  strokeWidth={isSel('shoulder') ? 3 : 1.8}
                  filter={isSel('shoulder') || zoneScore('shoulder') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="178" y="106" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="800" fontFamily="monospace">
                  {zoneScore('shoulder')}
                </text>
              </g>

              {/* 3. ABDOMEN / CORE / BACK / HIP */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('abdomen')}>
                <rect
                  x="96"
                  y="134"
                  width="68"
                  height="72"
                  rx="16"
                  {...zoneFill('abdomen')}
                  stroke={zoneColor('abdomen')}
                  strokeWidth={isSel('abdomen') ? 3 : 1.8}
                  filter={isSel('abdomen') || zoneScore('abdomen') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="130" y="175" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800" fontFamily="monospace">
                  {zoneScore('abdomen')}
                </text>
              </g>

              {/* 4. HAND / WRIST */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('hand_wrist')}>
                <ellipse
                  cx="44"
                  cy="222"
                  rx="16"
                  ry="20"
                  {...zoneFill('hand_wrist')}
                  stroke={zoneColor('hand_wrist')}
                  strokeWidth={isSel('hand_wrist') ? 3 : 1.8}
                  filter={isSel('hand_wrist') || zoneScore('hand_wrist') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <ellipse
                  cx="216"
                  cy="222"
                  rx="16"
                  ry="20"
                  {...zoneFill('hand_wrist')}
                  stroke={zoneColor('hand_wrist')}
                  strokeWidth={isSel('hand_wrist') ? 3 : 1.8}
                  filter={isSel('hand_wrist') || zoneScore('hand_wrist') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="216" y="226" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="800" fontFamily="monospace">
                  {zoneScore('hand_wrist')}
                </text>
              </g>

              {/* 5. KNEE / LEG */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('knee')}>
                <ellipse
                  cx="109"
                  cy="288"
                  rx="18"
                  ry="22"
                  {...zoneFill('knee')}
                  stroke={zoneColor('knee')}
                  strokeWidth={isSel('knee') ? 3 : 1.8}
                  filter={isSel('knee') || zoneScore('knee') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <ellipse
                  cx="151"
                  cy="288"
                  rx="18"
                  ry="22"
                  {...zoneFill('knee')}
                  stroke={zoneColor('knee')}
                  strokeWidth={isSel('knee') ? 3 : 1.8}
                  filter={isSel('knee') || zoneScore('knee') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="151" y="292" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800" fontFamily="monospace">
                  {zoneScore('knee')}
                </text>
              </g>

              {/* 6. ANKLE / FOOT */}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelectedPart('ankle')}>
                <ellipse
                  cx="106"
                  cy="364"
                  rx="21"
                  ry="16"
                  {...zoneFill('ankle')}
                  stroke={zoneColor('ankle')}
                  strokeWidth={isSel('ankle') ? 3 : 1.8}
                  filter={isSel('ankle') || zoneScore('ankle') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <ellipse
                  cx="154"
                  cy="364"
                  rx="21"
                  ry="16"
                  {...zoneFill('ankle')}
                  stroke={zoneColor('ankle')}
                  strokeWidth={isSel('ankle') ? 3 : 1.8}
                  filter={isSel('ankle') || zoneScore('ankle') >= 50 ? 'url(#hdZoneGlow)' : undefined}
                />
                <text x="154" y="368" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="800" fontFamily="monospace">
                  {zoneScore('ankle')}
                </text>
              </g>

              {/* Clean leader labels */}
              <g fill="rgba(226,232,240,0.72)" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
                <text x="160" y="36">HEAD</text>
                <text x="8" y="96">SHOULDER</text>
                <text x="172" y="172">CORE / BACK</text>
                <text x="4" y="256">HAND/WRIST</text>
                <text x="36" y="292">KNEE</text>
                <text x="26" y="368">ANKLE/FOOT</text>
              </g>
            </svg>
          </div>

          {/* Quick-tap Body Zone Chips */}
          <div className="row-wrap" style={{ gap: 6, justifyContent: 'center', width: '100%' }}>
            {BODY_PART_KEYS.map(partKey => {
              const pInfo = report.parts[partKey];
              const { value, tier } = getPartScoreForMode(pInfo, viewMode);
              const active = selectedPart === partKey;
              return (
                <button
                  key={partKey}
                  type="button"
                  onClick={() => setSelectedPart(partKey)}
                  style={{
                    cursor: 'pointer',
                    padding: '4px 9px',
                    borderRadius: 7,
                    fontSize: 11,
                    fontWeight: active ? 700 : 600,
                    background: active ? tier.bg : 'rgba(255,255,255,0.03)',
                    border: `1.5px solid ${active ? tier.color : tier.border}`,
                    color: active ? '#fff' : tier.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: tier.color }} />
                  {pInfo.shortLabel}
                  <span className="font-mono">{Math.round(value)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Selected Zone Dual Wear & Tear Breakdown + Separate Histories */}
        <div className="stack-sm">
          <div className="panel panel-pad stack-sm" style={{ borderColor: sel.combinedTier.border }}>
            <div className="row-between row-wrap" style={{ gap: 6 }}>
              <div>
                <div className="eyebrow" style={{ color: sel.combinedTier.color }}>Selected Body Zone</div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.15 }}>
                  {sel.label}
                </div>
              </div>
              <div className="row-wrap" style={{ gap: 6 }}>
                <span
                  className="tag"
                  style={{
                    color: sel.combinedTier.color,
                    borderColor: sel.combinedTier.border,
                    background: sel.combinedTier.bg,
                    fontWeight: 700,
                  }}
                >
                  {sel.combinedTier.label} · {Math.round(sel.combined)}/100
                </span>
                <span className="tag" style={{ fontSize: 10.5, fontFamily: 'monospace' }}>
                  Risk {sel.wearRiskMult.toFixed(2)}×
                </span>
              </div>
            </div>

            {/* Dual Separate Bars: Short-Term vs Long-Term */}
            <div className="grid-2" style={{ gap: 10, marginTop: 4 }}>
              {/* Short-Term Acute Wear */}
              <div className="panel" style={{ padding: '9px 11px', borderColor: sel.shortTermTier.border, background: 'rgba(15,20,28,0.55)' }}>
                <div className="row-between" style={{ fontSize: 11, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Zap size={12} style={{ color: sel.shortTermTier.color }} /> Short-Term Wear
                  </span>
                  <span className="font-mono" style={{ fontWeight: 800, color: sel.shortTermTier.color }}>
                    {Math.round(sel.shortTerm)}/100
                  </span>
                </div>
                <div style={{ height: 7, borderRadius: 4, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, sel.shortTerm)}%`, height: '100%', background: sel.shortTermTier.color, transition: 'width 200ms ease' }} />
                </div>
                <div className="text-muted" style={{ fontSize: 10, marginTop: 5 }}>
                  In-season acute strain (mins, B2Bs, knocks). Heals with rest days.
                </div>
              </div>

              {/* Long-Term Career Wear */}
              <div className="panel" style={{ padding: '9px 11px', borderColor: sel.longTermTier.border, background: 'rgba(15,20,28,0.55)' }}>
                <div className="row-between" style={{ fontSize: 11, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} style={{ color: sel.longTermTier.color }} /> Long-Term Wear
                  </span>
                  <span className="font-mono" style={{ fontWeight: 800, color: sel.longTermTier.color }}>
                    {Math.round(sel.longTerm)}/100
                  </span>
                </div>
                <div style={{ position: 'relative', height: 7, borderRadius: 4, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, sel.longTerm)}%`, height: '100%', background: sel.longTermTier.color, transition: 'width 200ms ease' }} />
                  {sel.structuralFloor > 0 && (
                    <div
                      title={`Permanent structural scar floor: ${Math.round(sel.structuralFloor)}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: `${Math.min(98, sel.structuralFloor)}%`,
                        width: 2,
                        background: '#ffffff',
                        opacity: 0.85,
                      }}
                    />
                  )}
                </div>
                <div className="text-muted" style={{ fontSize: 10, marginTop: 5 }}>
                  Career mileage &amp; surgical scar tissue{sel.structuralFloor > 0 ? ` (scar floor: ${Math.round(sel.structuralFloor)})` : ''}.
                </div>
              </div>
            </div>

            {/* How Short-Term & Long-Term Connect on THIS Joint */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border-subtle)',
                fontSize: 11,
                lineHeight: 1.45,
              }}
            >
              <div className="row" style={{ gap: 6, alignItems: 'center', marginBottom: 4, fontWeight: 700, color: 'var(--accent-gold)' }}>
                <TrendingUp size={12} /> How Short-Term &amp; Long-Term Connect Here
              </div>
              <div className="text-secondary">
                • <strong>Long-Term → Short-Term:</strong>{' '}
                {sel.buildAmpPct > 0
                  ? `Career wear here makes acute game strain build +${sel.buildAmpPct}% faster and recover -${sel.recoveryDragPct}% slower on off-days.`
                  : 'Clean structural joint — acute strain builds and recovers at normal healthy rates.'}
              </div>
              <div className="text-secondary" style={{ marginTop: 2 }}>
                • <strong>Short-Term → Long-Term:</strong>{' '}
                {sel.isOverflowing ? (
                  <span style={{ color: 'var(--accent-loss)', fontWeight: 600 }}>
                    <AlertTriangle size={11} style={{ verticalAlign: -1 }} /> OVERLOAD BLEED ACTIVE (≥65): Playing heavy minutes right now permanently adds Long-Term wear!
                  </span>
                ) : (
                  `Safe below 65 (${Math.round(sel.shortTerm)}/65). Crossing 65 or rushing back bleeds permanent scar wear into Long-Term.`
                )}
              </div>
              {sel.synergy >= 1 && (
                <div className="text-secondary" style={{ marginTop: 2 }}>
                  • <strong>Compounding Synergy:</strong> Elevated acute &amp; career wear together add <strong>+{sel.synergy.toFixed(1)}</strong> extra combined risk points.
                </div>
              )}
              {sel.affectedAttrs.length > 0 && (
                <div className="text-muted" style={{ marginTop: 4, fontSize: 10.5 }}>
                  Impacts when injured: {sel.affectedAttrs.join(', ')}
                </div>
              )}
            </div>
          </div>

          {/* Separate Short-Term & Long-Term Injury Histories */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between row-wrap" style={{ gap: 6 }}>
              <div className="eyebrow">
                {sel.shortLabel} Medical History ({sel.totalCount} events · {sel.totalGamesMissed}g missed)
              </div>
              <div className="seg-tabs">
                {[
                  ['both', 'Both'],
                  ['long', `Long-Term (${sel.longTermHistory.length})`],
                  ['short', `Short-Term (${sel.shortTermHistory.length})`],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`seg-tab ${historyTab === k ? 'active' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    onClick={() => setHistoryTab(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {(historyTab === 'both' || historyTab === 'long') && (
              <div className="stack-sm">
                <div style={{ fontSize: 10.5, fontWeight: 700, color: sel.longTermTier.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Long-Term Career History
                </div>
                {sel.longTermHistory.length === 0 ? (
                  <div className="text-muted" style={{ fontSize: 11.5 }}>No major career structural injuries on record for {sel.shortLabel.toLowerCase()}.</div>
                ) : (
                  <div className="stack-sm" style={{ maxHeight: 150, overflowY: 'auto' }}>
                    {sel.longTermHistory.map((ev, i) => {
                      const sevMeta = SEVERITY_BADGE[ev.severity] || SEVERITY_BADGE.minor;
                      return (
                        <div
                          key={`lt_${ev.id || i}_${i}`}
                          className="row-between"
                          style={{
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: 'rgba(255,255,255,0.03)',
                            borderLeft: `3px solid ${sevMeta.color}`,
                            fontSize: 11.5,
                            gap: 8,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600 }}>{ev.name}</div>
                            <div className="text-muted" style={{ fontSize: 10 }}>
                              {ev.year || ev.season || 'Career'} · {ev.source === 'real_nba' ? 'Real NBA History' : 'Franchise'} · {ev.gamesMissed || 0}g missed
                            </div>
                          </div>
                          <span className="tag" style={{ fontSize: 9.5, color: sevMeta.color, borderColor: sevMeta.color, flexShrink: 0 }}>
                            {sevMeta.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {(historyTab === 'both' || historyTab === 'short') && (
              <div className="stack-sm" style={{ marginTop: historyTab === 'both' ? 6 : 0 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: sel.shortTermTier.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Short-Term / Recent Acute Log
                </div>
                {sel.shortTermHistory.length === 0 && !sel.hasActiveInjury && !sel.hasActiveKnock && !sel.hasRecoveryRamp ? (
                  <div className="text-muted" style={{ fontSize: 11.5 }}>
                    No recent acute injuries on {sel.shortLabel.toLowerCase()} (current acute load: {Math.round(sel.shortTerm)}/100).
                  </div>
                ) : (
                  <div className="stack-sm" style={{ maxHeight: 130, overflowY: 'auto' }}>
                    {sel.hasActiveInjury && inj && (
                      <div style={{ padding: '5px 8px', borderRadius: 6, background: 'rgba(227,93,86,0.14)', borderLeft: '3px solid #e35d56', fontSize: 11.5 }}>
                        <strong>Active Out:</strong> {inj.type} ({inj.gamesLeft}g left)
                      </div>
                    )}
                    {sel.hasActiveKnock && player.activeKnock && (
                      <div style={{ padding: '5px 8px', borderRadius: 6, background: 'rgba(229,184,75,0.14)', borderLeft: '3px solid #e5b84b', fontSize: 11.5 }}>
                        <strong>Active Knock:</strong> {player.activeKnock.type} ({player.activeKnock.daysLeft}g)
                      </div>
                    )}
                    {sel.hasRecoveryRamp && player.recoveryRamp && (
                      <div style={{ padding: '5px 8px', borderRadius: 6, background: 'rgba(249,115,22,0.14)', borderLeft: '3px solid #f97316', fontSize: 11.5 }}>
                        <strong>{player.recoveryRamp.rushed ? 'Rushed Return Ramp' : 'Gradual Return Ramp'}:</strong> {player.recoveryRamp.injuryName} ({player.recoveryRamp.gamesRemaining}g left)
                      </div>
                    )}
                    {sel.shortTermHistory.map((ev, i) => {
                      const sevMeta = SEVERITY_BADGE[ev.severity] || SEVERITY_BADGE.minor;
                      return (
                        <div
                          key={`st_${ev.id || i}_${i}`}
                          className="row-between"
                          style={{
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: 'rgba(255,255,255,0.025)',
                            borderLeft: `3px solid ${sevMeta.color}`,
                            fontSize: 11.5,
                            gap: 8,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600 }}>{ev.name}</div>
                            <div className="text-muted" style={{ fontSize: 10 }}>
                              {ev.source === 'real_nba' ? `${ev.year} · Recent NBA Watch` : `Day ${ev.day ?? '—'} · Season ${ev.season ?? ''}`} · {ev.gamesMissed || 0}g
                            </div>
                          </div>
                          <span className="tag" style={{ fontSize: 9.5, color: sevMeta.color, borderColor: sevMeta.color, flexShrink: 0 }}>
                            {sevMeta.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
