import React, { useState, useEffect } from 'react';
import {
  X, ArrowLeft, Award, TrendingUp, Activity, ShieldAlert, ArrowLeftRight,
  UserMinus, Sliders, RotateCcw, Save, Sparkles, Brain, Flame,
} from 'lucide-react';
import { BADGE_DEFS, TRAINING_FOCUS, POSITIONS } from '../game/constants.js';
import {
  fmtPct, fmtNum, fmtMoney, fmtHeight, ovrClass, calcSeasonDerived, calcGameScore, calcGameAdvancedLine, safeDiv,
} from '../game/analytics.js';
import {
  estimateFairSalary, calcOverall, detectArchetype, deriveBadges, deriveTendencies, clamp,
  formatGameDate, formatTipTime, getGameHoliday,
} from '../game/playerGen.js';
import { sumBoxSide } from '../game/simEngine.js';
import {
  PERSONALITY_GROUPS, PERSONALITY_TRAITS, ALL_TRAIT_KEYS,
  ensurePlayerPersonality, getTraitTierLabel, getTraitColor,
} from '../game/personalityEngine.js';
import { getMatchupHeatIntel, getHeatTier } from '../game/heatRivalryEngine.js';
import { buildCrewScoutingReport } from '../game/refereeEngine.js';
import { BODY_PARTS, BODY_PART_KEYS, RECOVERY_CONFIG } from '../game/injuryConfig.js';
import {
  ensurePlayerInjuryData, getPlayerInjuryAttrPenalties,
  setInjuryRecoveryMode, getPlayerBodyHealthReport,
} from '../game/injuryEngine.js';
import BodyHealthDiagram from './BodyHealthDiagram.jsx';
import { PlayerPortrait } from './PlayerPortrait.jsx';
import { ensurePlayerLimbs, getEffectiveLimbs } from '../game/limbBiomechanics.js';
import { useBackHandler } from '../game/backNavigation.js';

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

export function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message = '',
  confirmLabel = 'Yes, Continue',
  secondaryLabel = null,
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onSecondary,
  onCancel,
}) {
  useBackHandler(Boolean(open), () => { onCancel?.(); return true; }, 500);
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1200 }}
      onClick={onCancel}
    >
      <div
        className="modal-card narrow"
        style={{ maxWidth: 460, borderColor: danger ? 'rgba(235,87,87,0.55)' : 'rgba(229,163,67,0.55)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="panel-header" style={{ padding: '14px 18px' }}>
          <div className="panel-title">{title}</div>
          <button className="btn btn-ghost btn-sm" onClick={onCancel} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="panel-pad stack-md">
          {message && (
            <p className="text-secondary" style={{ fontSize: 13.5, lineHeight: 1.5, margin: 0, whiteSpace: 'pre-line' }}>
              {message}
            </p>
          )}
          <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-sm" onClick={onCancel}>{cancelLabel}</button>
            {secondaryLabel && onSecondary && (
              <button className="btn btn-sm" onClick={onSecondary}>
                {secondaryLabel}
              </button>
            )}
            <button
              className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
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

const EDIT_ATTR_GROUPS = [
  {
    title: 'Scoring & Shooting',
    items: [
      ['three', '3PT Shot'],
      ['mid', 'Mid-Range'],
      ['layup', 'Layup / Drive'],
      ['close', 'Close Shot'],
      ['shotCreation', 'Shot Creation'],
      ['drawFoul', 'Draw Foul'],
      ['ft', 'Free Throw'],
      ['post', 'Post Control'],
    ],
  },
  {
    title: 'Playmaking & IQ',
    items: [
      ['pass', 'Passing'],
      ['handle', 'Ball Handle'],
      ['firstStep', 'First Step'],
      ['screenSetting', 'Screen Setting'],
      ['offIQ', 'Offense IQ'],
      ['defIQ', 'Defense IQ'],
    ],
  },
  {
    title: 'Defense & Glass',
    items: [
      ['perimD', 'Perimeter D'],
      ['poaD', 'Point of Attack D'],
      ['screenNav', 'Screen Navigation'],
      ['lateral', 'Lateral Ability'],
      ['intD', 'Interior D'],
      ['rimContest', 'Rim Contest'],
      ['helpDef', 'Help Defense'],
      ['defDiscipline', 'Def Discipline'],
      ['steal', 'Steal'],
      ['block', 'Block'],
      ['orb', 'Off Rebound'],
      ['drb', 'Def Rebound'],
      ['boxOut', 'Box Out'],
    ],
  },
  {
    title: 'Physical & Hustle',
    items: [
      ['speed', 'Speed'],
      ['hipFluidity', 'Hip Fluidity'],
      ['vert', 'Vertical'],
      ['strength', 'Strength'],
      ['stamina', 'Stamina'],
      ['hustle', 'Hustle'],
    ],
  },
];

const EDIT_TENDENCY_GROUPS = [
  {
    title: 'Offensive Tendencies',
    color: 'var(--accent-gold)',
    items: [
      ['three', '3-Point Attempt', 30],
      ['pullUp3', 'Pull-Up 3 vs Catch & Shoot', 40],
      ['drive', 'Drive to Rim', 30],
      ['mid', 'Mid-Range Pull-Up', 20],
      ['post', 'Post-Up Frequency', 10],
      ['passFreq', 'Pass-First / Playmaking', 50],
      ['foulDraw', 'Draw Foul Craft', 45],
      ['dunkRate', 'Dunk vs Layup', 35],
      ['pickAndPop', 'Pick & Pop vs Roll', 30],
      ['rescreenFreq', 'Rescreen Frequency', 45],
    ],
  },
  {
    title: 'Defensive & Hustle Tendencies',
    color: 'var(--accent-info)',
    items: [
      ['contestFreq', 'Shot Contest Aggression', 55],
      ['rimDeterrence', 'Rim Protection / Help', 45],
      ['gambleSteal', 'Steal / Passing-Lane Gamble', 45],
      ['crashGlass', 'Crash Offensive Glass', 45],
    ],
  },
];

function buildEditableAttrs(attrs = {}) {
  return {
    three: attrs.three ?? 60,
    mid: attrs.mid ?? 60,
    layup: attrs.layup ?? 65,
    close: attrs.close ?? 65,
    shotCreation: attrs.shotCreation ?? attrs.handle ?? 60,
    drawFoul: attrs.drawFoul ?? 60,
    ft: attrs.ft ?? 72,
    post: attrs.post ?? 50,
    pass: attrs.pass ?? 60,
    handle: attrs.handle ?? 60,
    firstStep: attrs.firstStep ?? attrs.speed ?? 65,
    screenSetting: attrs.screenSetting ?? attrs.strength ?? 60,
    offIQ: attrs.offIQ ?? 65,
    defIQ: attrs.defIQ ?? 65,
    perimD: attrs.perimD ?? 65,
    poaD: attrs.poaD ?? attrs.perimD ?? 65,
    screenNav: attrs.screenNav ?? attrs.perimD ?? 65,
    lateral: attrs.lateral ?? attrs.speed ?? 65,
    intD: attrs.intD ?? 60,
    rimContest: attrs.rimContest ?? attrs.intD ?? 60,
    helpDef: attrs.helpDef ?? attrs.defIQ ?? 65,
    defDiscipline: attrs.defDiscipline ?? attrs.defIQ ?? 65,
    steal: attrs.steal ?? 60,
    block: attrs.block ?? 55,
    orb: attrs.orb ?? 50,
    drb: attrs.drb ?? 60,
    boxOut: attrs.boxOut ?? attrs.strength ?? 60,
    speed: attrs.speed ?? 68,
    hipFluidity: attrs.hipFluidity ?? attrs.speed ?? 65,
    vert: attrs.vert ?? 68,
    strength: attrs.strength ?? 65,
    stamina: attrs.stamina ?? 78,
    hustle: attrs.hustle ?? 65,
  };
}

function buildEditableTendencies(tend = {}) {
  return {
    three: tend.three ?? 30,
    pullUp3: tend.pullUp3 ?? 40,
    drive: tend.drive ?? 30,
    mid: tend.mid ?? 20,
    post: tend.post ?? 10,
    passFreq: tend.passFreq ?? 50,
    foulDraw: tend.foulDraw ?? 45,
    dunkRate: tend.dunkRate ?? 35,
    pickAndPop: tend.pickAndPop ?? 30,
    rescreenFreq: tend.rescreenFreq ?? 45,
    contestFreq: tend.contestFreq ?? 55,
    rimDeterrence: tend.rimDeterrence ?? 45,
    gambleSteal: tend.gambleSteal ?? 45,
    crashGlass: tend.crashGlass ?? 45,
  };
}

// Detailed Player Profile Modal
export function PlayerModal({ player, league, initialTab = 'overview', onClose, onUpdateFocus, onExtend, onWaive, onShop, onSavePlayer }) {
  useBackHandler(Boolean(player), () => { onClose?.(); return true; }, 360);
  const [tab, setTab] = useState(initialTab);
  const [careerView, setCareerView] = useState('traditional'); // 'traditional' | 'advanced'
  const [careerMode, setCareerMode] = useState('perGame'); // 'perGame' | 'totals'
  const playerPersonality = ensurePlayerPersonality(player, league.seasonYear);
  const playerLimbs = ensurePlayerLimbs(player);
  const effLimbs = getEffectiveLimbs(player);

  const [confirmCfg, setConfirmCfg] = useState(null);
  const [editSubTab, setEditSubTab] = useState('attrs'); // 'attrs' | 'tendencies' | 'personality' | 'bio'
  const [editAttrs, setEditAttrs] = useState(() => buildEditableAttrs(player.attrs));
  const [editTend, setEditTend] = useState(() => buildEditableTendencies(player.tendencies));
  const [editPersonality, setEditPersonality] = useState(() => ({ ...playerPersonality }));
  const [editLimbs, setEditLimbs] = useState(() => ({ ...playerLimbs }));
  const [editBio, setEditBio] = useState(() => ({
    name: player.name || '',
    pos: player.pos || 'SF',
    secondaryPos: player.secondaryPos || player.pos || 'SF',
    age: player.age ?? 25,
    jersey: player.jersey ?? 0,
    potential: player.potential ?? player.ovr ?? 75,
    heightIn: player.heightIn ?? 78,
    wingspanIn: player.wingspanIn ?? ((player.heightIn ?? 78) + 3),
    weight: player.weight ?? 215,
  }));
  const [extYears, setExtYears] = useState(3);
  const [logSeason, setLogSeason] = useState('all');
  const [boxGame, setBoxGame] = useState(null);
  const [, setInjTick] = useState(0);

  useEffect(() => {
    const pers = ensurePlayerPersonality(player, league.seasonYear);
    const lmb = ensurePlayerLimbs(player);
    setTab(initialTab);
    setEditAttrs(buildEditableAttrs(player.attrs));
    setEditTend(buildEditableTendencies(player.tendencies));
    setEditPersonality({ ...pers });
    setEditLimbs({ ...lmb });
    setEditBio({
      name: player.name || '',
      pos: player.pos || 'SF',
      secondaryPos: player.secondaryPos || player.pos || 'SF',
      age: player.age ?? 25,
      jersey: player.jersey ?? 0,
      potential: player.potential ?? player.ovr ?? 75,
      heightIn: player.heightIn ?? 78,
      wingspanIn: player.wingspanIn ?? ((player.heightIn ?? 78) + 3),
      weight: player.weight ?? 215,
    });
  }, [player.id, initialTab]);

  const team = league.teams.find(t => t.id === player.teamId);
  const fairSal = estimateFairSalary(player.ovr, player.age, player.potential);
  const [extSal, setExtSal] = useState(Math.round(fairSal * 10) / 10);
  const d = calcSeasonDerived(player.seasonStats, team?.stats);
  const isMine = player.teamId === league.userTeamId;

  const liveOvr = calcOverall(editAttrs, editBio.pos);
  const liveArchetype = detectArchetype(editAttrs, editBio.pos);
  const liveBadges = deriveBadges(editAttrs, liveOvr);

  const resetEdits = () => {
    const pers = ensurePlayerPersonality(player, league.seasonYear);
    const lmb = ensurePlayerLimbs(player);
    setEditAttrs(buildEditableAttrs(player.attrs));
    setEditTend(buildEditableTendencies(player.tendencies));
    setEditPersonality({ ...pers });
    setEditLimbs({ ...lmb });
    setEditBio({
      name: player.name || '',
      pos: player.pos || 'SF',
      secondaryPos: player.secondaryPos || player.pos || 'SF',
      age: player.age ?? 25,
      jersey: player.jersey ?? 0,
      potential: player.potential ?? player.ovr ?? 75,
      heightIn: player.heightIn ?? 78,
      wingspanIn: player.wingspanIn ?? ((player.heightIn ?? 78) + 3),
      weight: player.weight ?? 215,
    });
  };

  const nudgeAllAttrs = (delta) => {
    setEditAttrs(prev => {
      const next = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = clamp(Number(v) + delta, 1, 99);
      }
      return next;
    });
  };

  const handleSaveEdits = () => {
    if (!onSavePlayer) return;
    const cleanName = (editBio.name || '').trim() || player.name;
    const parts = cleanName.split(/\s+/);
    const cleanAttrs = {};
    for (const [k, v] of Object.entries(editAttrs)) {
      cleanAttrs[k] = clamp(Math.round(Number(v) || 0), 1, 99);
    }
    const cleanTend = {};
    for (const [k, v] of Object.entries(editTend)) {
      cleanTend[k] = clamp(Math.round(Number(v) || 0), 0, 99);
    }
    const cleanPersonality = {};
    for (const k of ALL_TRAIT_KEYS) {
      cleanPersonality[k] = clamp(Math.round(Number(editPersonality[k]) || 50), 1, 99);
    }
    const cleanLimbs = {
      dominantHand: editLimbs.dominantHand === 'left' ? 'left' : 'right',
      leftHand: clamp(Math.round(Number(editLimbs.leftHand) || 75), 1, 99),
      rightHand: clamp(Math.round(Number(editLimbs.rightHand) || 75), 1, 99),
      leftLeg: clamp(Math.round(Number(editLimbs.leftLeg) || 75), 1, 99),
      rightLeg: clamp(Math.round(Number(editLimbs.rightLeg) || 75), 1, 99),
      jumpFoot: ['left', 'right', 'two_foot'].includes(editLimbs.jumpFoot) ? editLimbs.jumpFoot : 'left',
    };
    const newOvr = calcOverall(cleanAttrs, editBio.pos);
    onSavePlayer(player.id, {
      name: cleanName,
      firstName: parts[0] || cleanName,
      lastName: parts.slice(1).join(' ') || cleanName,
      pos: editBio.pos,
      secondaryPos: editBio.secondaryPos,
      age: clamp(Math.round(Number(editBio.age) || 25), 18, 45),
      jersey: clamp(Math.round(Number(editBio.jersey) || 0), 0, 99),
      potential: clamp(Math.round(Number(editBio.potential) || newOvr), newOvr, 99),
      heightIn: clamp(Math.round(Number(editBio.heightIn) || 78), 66, 92),
      wingspanIn: clamp(Math.round(Number(editBio.wingspanIn) || 81), 68, 98),
      weight: clamp(Math.round(Number(editBio.weight) || 215), 155, 330),
      attrs: cleanAttrs,
      tendencies: cleanTend,
      personality: cleanPersonality,
      limbs: cleanLimbs,
      ovr: newOvr,
      archetype: detectArchetype(cleanAttrs, editBio.pos),
      badges: deriveBadges(cleanAttrs, newOvr),
    });
  };

  const findArchiveGame = (gameId) => {
    if (!gameId) return null;
    if (league.gameArchive?.[gameId]) return league.gameArchive[gameId];
    return (league.schedule || []).find(g => g.archiveId === gameId || g.id === gameId) || null;
  };

  const getLogAdvanced = (log) => {
    const g = findArchiveGame(log.gameId);
    if (!g || !g.boxScore) return null;
    const mySideKey = g.homeId === log.teamId ? 'home' : 'away';
    const oppSideKey = mySideKey === 'home' ? 'away' : 'home';
    const myTot = sumBoxSide(g.boxScore[mySideKey] || {});
    const oppTot = sumBoxSide(g.boxScore[oppSideKey] || {});
    const poss = Math.max(1, Math.round(((myTot.fga + 0.44 * myTot.fta - myTot.oreb + myTot.tov) + (oppTot.fga + 0.44 * oppTot.fta - oppTot.oreb + oppTot.tov)) / 2));
    const teamMin = 240 + (g.ot || 0) * 25;
    return calcGameAdvancedLine(log, myTot, oppTot, teamMin, poss);
  };

  const attrGroups = [
    {
      title: 'Scoring & Shooting',
      items: [
        ['3PT Shot', player.attrs.three],
        ['Mid-Range', player.attrs.mid],
        ['Layup / Drive', player.attrs.layup],
        ['Close Shot', player.attrs.close],
        ['Shot Creation', player.attrs.shotCreation ?? player.attrs.handle],
        ['Draw Foul', player.attrs.drawFoul ?? 60],
        ['Free Throw', player.attrs.ft],
        ['Post Control', player.attrs.post],
      ],
    },
    {
      title: 'Playmaking & IQ',
      items: [
        ['Passing', player.attrs.pass],
        ['Ball Handle', player.attrs.handle],
        ['First Step', player.attrs.firstStep ?? player.attrs.speed],
        ['Screen Setting', player.attrs.screenSetting ?? player.attrs.strength],
        ['Offense IQ', player.attrs.offIQ],
        ['Defense IQ', player.attrs.defIQ],
      ],
    },
    {
      title: 'Defense & Glass',
      items: [
        ['Perimeter D', player.attrs.perimD],
        ['Point of Attack D', player.attrs.poaD ?? player.attrs.perimD],
        ['Screen Navigation', player.attrs.screenNav ?? player.attrs.perimD],
        ['Lateral Ability', player.attrs.lateral ?? player.attrs.speed],
        ['Interior D', player.attrs.intD],
        ['Rim Contest', player.attrs.rimContest ?? player.attrs.intD],
        ['Help Defense', player.attrs.helpDef ?? player.attrs.defIQ],
        ['Def Discipline', player.attrs.defDiscipline ?? player.attrs.defIQ],
        ['Steal', player.attrs.steal],
        ['Block', player.attrs.block],
        ['Off Rebound', player.attrs.orb],
        ['Def Rebound', player.attrs.drb],
        ['Box Out', player.attrs.boxOut ?? player.attrs.strength],
      ],
    },
    {
      title: 'Physical & Hustle',
      items: [
        ['Speed', player.attrs.speed],
        ['Hip Fluidity', player.attrs.hipFluidity ?? player.attrs.speed],
        ['Vertical', player.attrs.vert],
        ['Strength', player.attrs.strength],
        ['Stamina', player.attrs.stamina],
        ['Hustle', player.attrs.hustle ?? 60],
      ],
    },
  ];

  const barColor = (v) => (v >= 85 ? 'var(--accent-gold)' : v >= 75 ? 'var(--accent-win)' : v >= 62 ? 'var(--accent-info)' : 'var(--text-muted)');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '16px 20px' }}>
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <button className="btn btn-sm" onClick={onClose} title="Back to Franchise" style={{ flexShrink: 0 }}>
              <ArrowLeft size={15} /> Back
            </button>
            <PlayerPortrait player={player} team={team} size={64} rounded={12} />
            <TeamSwatch team={team} size="md" />
            <div style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <h2 className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>
                  #{player.jersey} {player.name}
                </h2>
                <OvrPill ovr={player.ovr} />
                <span className="tag tag-info">POT {player.potential}</span>
                {player.breakout?.season === league.seasonYear && (
                  <span className="tag tag-win">📈 BREAKOUT YEAR</span>
                )}
                {(player.form || 0) >= 0.45 && (
                  <span className="tag tag-gold">🔥 HOT STREAK</span>
                )}
                {(player.form || 0) <= -0.45 && (
                  <span className="tag tag-info">❄️ COLD SPELL</span>
                )}
                {player.injury && (
                  <span className="tag tag-loss"><ShieldAlert size={12} /> {player.injury.type} ({player.injury.gamesLeft}g)</span>
                )}
                {player.suspension && (
                  <span className="tag tag-loss">SUSPENDED ({player.suspension.gamesLeft}g)</span>
                )}
                {player.tradeDemand && (
                  <span className="tag tag-loss">TRADE DEMAND</span>
                )}
                {player.teamId && player.contract?.yearsLeft === 1 && (
                  <span className="tag tag-gold">CONTRACT YEAR</span>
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
                <span style={{ color: playerLimbs.dominantHand === 'left' ? 'var(--accent-gold)' : 'var(--text-secondary)', fontWeight: 600 }}>
                  {playerLimbs.dominantHand === 'left' ? 'Left-Handed' : 'Right-Handed'} ({playerLimbs.jumpFoot === 'two_foot' ? '2-Foot' : `${playerLimbs.jumpFoot === 'left' ? 'L' : 'R'}-Foot`} Jump)
                </span>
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
              {[
                ['overview', 'Overview'],
                ['medical', 'Body / Medical'],
                ['personality', 'Personality (15)'],
                ['gamelog', `Game Logs (${player.gameLogs?.length || 0})`],
                ['attributes', 'Attributes'],
                ['shots', 'Shots'],
                ['career', 'Career'],
                ...(onSavePlayer ? [['edit', 'Edit Ratings']] : []),
                ...(isMine ? [['contract', 'Contract']] : []),
              ].map(([t, lbl]) => (
                <button key={t} className={`seg-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
                  {lbl}
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 6 }}>
              {onSavePlayer && tab !== 'edit' && (
                <button className="btn btn-sm btn-primary" onClick={() => setTab('edit')}>
                  <Sliders size={13} /> Edit Ratings
                </button>
              )}
              {isMine && onShop && (
                <button className="btn btn-sm" onClick={() => { onShop(player.id); onClose(); }}>
                  <ArrowLeftRight size={13} /> Shop Player
                </button>
              )}
              {isMine && onWaive && (
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => setConfirmCfg({
                    title: 'Waive Player?',
                    message: `Are you sure you want to waive ${player.name} (${player.ovr} OVR) to Free Agency?`,
                    confirmLabel: 'Yes, Waive Player',
                    danger: true,
                    onConfirm: () => { setConfirmCfg(null); onWaive(player.id); onClose(); },
                  })}
                >
                  <UserMinus size={13} /> Waive
                </button>
              )}
            </div>
          </div>

          {tab === 'overview' && (
            <div className="stack-md">
              <div className="stat-strip">
                <div className="stat-tile"><div className="eyebrow">PPG</div><div className="stat-tile-value">{fmtNum(d.ppg)}</div><div className="stat-tile-sub">{d.gp} GP · {fmtNum(d.mpg)} MPG</div></div>
                <div className="stat-tile"><div className="eyebrow">RPG</div><div className="stat-tile-value">{fmtNum(d.rpg)}</div><div className="stat-tile-sub">TRB% {fmtPct(d.trbPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">APG</div><div className="stat-tile-value">{fmtNum(d.apg)}</div><div className="stat-tile-sub">AST% {fmtPct(d.astPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">TS%</div><div className="stat-tile-value">{fmtPct(d.tsPct)}%</div><div className="stat-tile-sub">eFG {fmtPct(d.efgPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">PER</div><div className="stat-tile-value text-gold">{fmtNum(d.per)}</div><div className="stat-tile-sub">USG {fmtPct(d.usgPct)}%</div></div>
                <div className="stat-tile"><div className="eyebrow">BPM</div><div className={`stat-tile-value ${d.bpm >= 0 ? 'text-win' : 'text-loss'}`}>{d.bpm >= 0 ? '+' : ''}{fmtNum(d.bpm)}</div><div className="stat-tile-sub">O {d.obpm >= 0 ? '+' : ''}{fmtNum(d.obpm)} · D {d.dbpm >= 0 ? '+' : ''}{fmtNum(d.dbpm)}</div></div>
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

              {/* Health, Durability, Fatigue, Dual Wear & Tear Summary & Body Map Link */}
              {(() => {
                ensurePlayerInjuryData(player);
                const bodyReport = getPlayerBodyHealthReport(player, league.currentDay || 0);
                const penInfo = getPlayerInjuryAttrPenalties(player);
                const inj = player.injury;
                const isHeadInj = inj && (inj.bodyPart === 'head' || BODY_PARTS[inj.bodyPart]?.mustSitUntilCleared);
                const dur = player.durability ?? 75;
                const fat = Math.round(player.fatigue ?? 0);
                const durCol = dur >= 82 ? 'var(--accent-win)' : dur >= 65 ? 'var(--accent-gold)' : 'var(--accent-loss)';
                const fatCol = fat >= 65 ? 'var(--accent-loss)' : fat >= 40 ? 'var(--accent-gold)' : 'var(--accent-win)';
                return (
                  <div className="panel panel-pad stack-sm" style={{ borderColor: inj ? 'rgba(227,93,86,0.45)' : bodyReport.overallTier.border }}>
                    <div className="row-between row-wrap" style={{ gap: 8 }}>
                      <div className="row" style={{ gap: 7, alignItems: 'center' }}>
                        <Activity size={14} style={{ color: inj ? 'var(--accent-loss)' : bodyReport.overallTier.color }} />
                        <div className="eyebrow">Health, Wear &amp; Tear &amp; Injury Risk</div>
                      </div>
                      <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                        <span
                          className="tag"
                          style={{ borderColor: bodyReport.overallTier.border, color: bodyReport.overallTier.color, background: bodyReport.overallTier.bg, fontSize: 10.5, fontWeight: 700 }}
                          title="Combined Risk blends Short-Term acute strain + Long-Term career wear + synergy"
                        >
                          Risk: {bodyReport.overallTier.shortLabel} ({Math.round(bodyReport.overallCombined)})
                        </span>
                        <span
                          className="tag"
                          style={{ borderColor: bodyReport.overallShortTermTier.border, color: bodyReport.overallShortTermTier.color, fontSize: 10.5 }}
                          title="Short-Term Wear: acute in-season strain (recovers with rest)"
                        >
                          ST Wear {Math.round(bodyReport.overallShortTerm)}
                        </span>
                        <span
                          className="tag"
                          style={{ borderColor: bodyReport.overallLongTermTier.border, color: bodyReport.overallLongTermTier.color, fontSize: 10.5 }}
                          title="Long-Term Wear: career structural mileage & surgical scar tissue"
                        >
                          LT Wear {Math.round(bodyReport.overallLongTerm)}
                        </span>
                        <span className="tag" style={{ borderColor: durCol, color: durCol, fontSize: 10.5 }}>
                          DUR {dur}
                        </span>
                        <span className="tag" style={{ borderColor: fatCol, color: fatCol, fontSize: 10.5 }}>
                          Fatigue {fat}
                        </span>
                        <button className="btn btn-sm" onClick={() => setTab('medical')}>
                          Inspect Body Map
                        </button>
                      </div>
                    </div>

                    {inj ? (
                      <div className="stack-sm" style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(227,93,86,0.09)', border: '1px solid rgba(227,93,86,0.28)' }}>
                        <div className="row-between row-wrap" style={{ gap: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--accent-loss)' }}>
                            OUT {inj.gamesLeft}g · {inj.type}
                          </span>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            {inj.wantsToPush && (
                              <span className="tag tag-gold" style={{ fontSize: 10 }}>🔥 Wants to Return</span>
                            )}
                            <span className="tag tag-loss" style={{ fontSize: 10 }}>
                              {inj.severityLabel || inj.severity} · {inj.bodyPartLabel || inj.bodyPart}
                            </span>
                          </div>
                        </div>
                        {inj.moraleHit > 0 && (
                          <div className="text-muted" style={{ fontSize: 11 }}>
                            Morale impact: -{inj.moraleHit} from extended absence.
                          </div>
                        )}
                        <div className="row-between row-wrap" style={{ gap: 8, marginTop: 2 }}>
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
                                  onClick={() => {
                                    const res = setInjuryRecoveryMode(player, m.id);
                                    if (res.ok) setInjTick(n => n + 1);
                                  }}
                                >
                                  {m.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        {isHeadInj && (
                          <div style={{ fontSize: 10.5, color: 'var(--accent-gold)' }}>
                            NBA Concussion Protocol: must sit until medically cleared (cannot rush back).
                          </div>
                        )}
                        {!isHeadInj && (inj.recoveryMode === 'rush' || inj.wasRushed) && (
                          <div style={{ fontSize: 10.5, color: 'var(--accent-loss)' }}>
                            Warning: Rushing back raises re-injury risk ({RECOVERY_CONFIG.modes.rush.reinjuryRiskMult}×), adds permanent Long-Term scar wear, and lowers initial return ratings.
                          </div>
                        )}
                      </div>
                    ) : penInfo.active ? (
                      <div className="row-between row-wrap" style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(229,163,67,0.09)', fontSize: 12 }}>
                        <span style={{ fontWeight: 600, color: 'var(--accent-gold)' }}>{penInfo.label}</span>
                        <span className="text-muted">
                          Readiness {penInfo.readinessPct}% · {Object.entries(penInfo.penalties).map(([k, v]) => `${k} ${v}`).join(', ')}
                        </span>
                      </div>
                    ) : (
                      <div className="text-muted" style={{ fontSize: 12 }}>
                        Cleared to play · Highest watch zone: <strong style={{ color: bodyReport.highestRiskInfo.combinedTier.color }}>{bodyReport.highestRiskInfo.label}</strong> (ST {Math.round(bodyReport.highestRiskInfo.shortTerm)} · LT {Math.round(bodyReport.highestRiskInfo.longTerm)} · {bodyReport.highestRiskInfo.wearRiskMult.toFixed(2)}× risk).
                      </div>
                    )}

                    <div className="row-wrap" style={{ gap: 6, marginTop: 2 }}>
                      {BODY_PART_KEYS.map(part => {
                        const z = bodyReport.parts[part];
                        return (
                          <button
                            key={part}
                            type="button"
                            onClick={() => setTab('medical')}
                            className="tag"
                            style={{
                              cursor: 'pointer',
                              fontSize: 10,
                              color: z.combinedTier.color,
                              borderColor: z.combinedTier.border,
                              background: z.combinedTier.bg,
                            }}
                            title={`${z.label}: Combined ${Math.round(z.combined)} (${z.combinedTier.label}) | Short-Term ${Math.round(z.shortTerm)} | Long-Term ${Math.round(z.longTerm)} | ${z.totalCount} prior event(s)`}
                          >
                            {z.shortLabel}: {Math.round(z.combined)}{z.totalCount > 0 ? ` · ${z.totalCount}x` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Personality & Character Profile Snapshot (all 15 traits visible) */}
              <div className="panel panel-pad stack-sm" style={{ borderColor: 'rgba(229,163,67,0.28)' }}>
                <div className="row-between row-wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 7, alignItems: 'center' }}>
                    <Brain size={14} className="text-gold" />
                    <div className="eyebrow">Signature Personality Traits</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => setTab('personality')}>
                    View All 15 Traits
                  </button>
                </div>
                <div className="row-wrap" style={{ gap: 6, marginTop: 4 }}>
                  {[...ALL_TRAIT_KEYS]
                    .sort((a, b) => Math.abs((playerPersonality[b] ?? 55) - 55) - Math.abs((playerPersonality[a] ?? 55) - 55))
                    .slice(0, 6)
                    .map(k => {
                      const def = PERSONALITY_TRAITS[k];
                      const val = playerPersonality[k];
                      return (
                        <span
                          key={k}
                          className="tag"
                          style={{ borderColor: getTraitColor(k, val), color: 'var(--text-primary)', fontSize: 11 }}
                          title={`${def.desc} (${getTraitTierLabel(k, val)})`}
                        >
                          <strong>{def.label}:</strong>{' '}
                          <span className="font-mono" style={{ color: getTraitColor(k, val), fontWeight: 700 }}>{val}</span>
                          <span className="text-muted" style={{ fontSize: 10 }}>· {getTraitTierLabel(k, val)}</span>
                        </span>
                      );
                    })}
                </div>
              </div>

              <div className="panel panel-pad stack-sm">
                <div className="eyebrow">Season Defensive, Rim &amp; Hustle Tracking</div>
                <div className="grid-4" style={{ gap: 10, marginTop: 4 }}>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Def FG%</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtPct(d.defFgPct)}%</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Rim Def FG%</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtPct(d.defRimFgPct)}%</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Rim Att Def / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.rimDefPg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Def 3P%</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtPct(d.def3pPct)}%</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Blow-By %</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtPct(d.blowByPct)}%</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Deflections / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.deflPg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Contests / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.contestPg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Drives / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.drivesPg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Pot. AST / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.potAstPg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>Loose Balls / G</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.loosePg)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>OBPM / DBPM</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{d.obpm >= 0 ? '+' : ''}{fmtNum(d.obpm)} / {d.dbpm >= 0 ? '+' : ''}{fmtNum(d.dbpm)}</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>ORB% / DRB%</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtPct(d.orbPct)}% / {fmtPct(d.drbPct)}%</div></div>
                  <div><span className="text-muted" style={{ fontSize: 11 }}>ORtg</span><div className="font-display tabular" style={{ fontSize: 19, fontWeight: 700 }}>{fmtNum(d.ortgInd, 1)}</div></div>
                </div>
              </div>
            </div>
          )}

          {tab === 'medical' && (
            <BodyHealthDiagram
              player={player}
              currentDay={league.currentDay || 0}
              isMine={isMine}
              onRecoveryChanged={() => setInjTick(n => n + 1)}
            />
          )}

          {tab === 'personality' && (
            <div className="stack-md">
              <div className="panel panel-pad row-between row-wrap" style={{ gap: 10, borderColor: 'rgba(229,163,67,0.35)', background: 'rgba(229,163,67,0.05)' }}>
                <div>
                  <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                    <Brain size={16} className="text-gold" />
                    <div className="panel-title">15-Trait Personality Profile</div>
                  </div>
                  <div className="text-secondary" style={{ fontSize: 12, marginTop: 3 }}>
                    Rated 1–99 across Work &amp; Growth, Ego &amp; Role, and Locker Room &amp; Drama — directly driving chemistry, development, clutch play, techs, contract-year spikes, scheme learning, and trade demands.
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {player.tradeDemand && <span className="tag tag-loss">Trade Demand Active</span>}
                  {player.suspension && <span className="tag tag-loss">Suspended {player.suspension.gamesLeft}g</span>}
                </div>
              </div>

              <div className="grid-3">
                {PERSONALITY_GROUPS.map(group => (
                  <div key={group.id} className="panel panel-pad stack-sm">
                    <div>
                      <div className="eyebrow text-gold">{group.title}</div>
                      <div className="text-muted" style={{ fontSize: 11, marginTop: 2 }}>{group.subtitle}</div>
                    </div>
                    <div className="stack-sm" style={{ gap: 10, marginTop: 4 }}>
                      {group.keys.map(k => {
                        const def = PERSONALITY_TRAITS[k];
                        const val = playerPersonality[k];
                        const color = getTraitColor(k, val);
                        return (
                          <div
                            key={k}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: 'var(--bg-elevated)',
                              border: '1px solid var(--border-default)',
                            }}
                          >
                            <div className="row-between" style={{ gap: 6 }}>
                              <span style={{ fontWeight: 600, fontSize: 12.5 }}>{def.label}</span>
                              <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{getTraitTierLabel(k, val)}</span>
                                <span className="font-mono tabular" style={{ fontWeight: 800, fontSize: 13.5, color }}>{val}</span>
                              </div>
                            </div>
                            <div className="meter" style={{ marginTop: 5 }}>
                              <div style={{ width: `${val}%`, background: color }} />
                            </div>
                            <div className="text-muted" style={{ fontSize: 10.5, marginTop: 4, lineHeight: 1.35 }}>
                              {def.desc}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Character & Locker-Room Event Timeline */}
              <div className="panel panel-pad stack-sm">
                <div className="row-between">
                  <div className="eyebrow">Observed Character &amp; Locker-Room Moments</div>
                  <span className="text-muted" style={{ fontSize: 11 }}>{player.personalityEvents?.length || 0} recorded</span>
                </div>
                {(!player.personalityEvents || player.personalityEvents.length === 0) ? (
                  <div className="text-muted" style={{ fontSize: 12.5, padding: '8px 0' }}>
                    No character events recorded yet. Play or simulate games to watch {player.name}&apos;s traits play out in practice, clutch moments, slumps, contract years, and locker-room dynamics.
                  </div>
                ) : (
                  <div className="stack-sm" style={{ maxHeight: 240, overflowY: 'auto' }}>
                    {player.personalityEvents.map(ev => (
                      <div
                        key={ev.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'var(--bg-elevated)',
                          borderLeft: `3px solid ${ev.impact === 'positive' ? 'var(--accent-win)' : ev.impact === 'negative' ? 'var(--accent-loss)' : 'var(--accent-gold)'}`,
                        }}
                      >
                        <div className="row-between row-wrap" style={{ gap: 6 }}>
                          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                            <strong style={{ fontSize: 12.5 }}>{ev.title}</strong>
                            <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                              {ev.traitLabel}: {ev.traitVal}
                            </span>
                          </div>
                          <span className="font-mono text-muted" style={{ fontSize: 10.5 }}>
                            {ev.season} · Day {ev.day}
                          </span>
                        </div>
                        <div className="text-secondary" style={{ fontSize: 12, marginTop: 3 }}>
                          {player.name} {ev.text}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'gamelog' && (() => {
            const logs = [...(player.gameLogs || [])].reverse();
            const seasons = [...new Set(logs.map(l => l.season))];
            const filtered = logSeason === 'all' ? logs : logs.filter(l => l.season === Number(logSeason));
            return (
              <div className="stack-sm">
                <div className="row-between row-wrap">
                  <div className="text-secondary" style={{ fontSize: 12.5 }}>
                    Click any game to open its full Basketball-Reference Basic &amp; Advanced Box Score.
                  </div>
                  {seasons.length > 1 && (
                    <select className="select" style={{ fontSize: 12 }} value={logSeason} onChange={e => setLogSeason(e.target.value)}>
                      <option value="all">All Seasons ({logs.length})</option>
                      {seasons.map(yr => <option key={yr} value={yr}>{yr}–{(yr + 1).toString().slice(-2)}</option>)}
                    </select>
                  )}
                </div>
                <div className="table-wrap" style={{ maxHeight: 380, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Season</th><th>Matchup</th><th>Result</th>
                        <th className="num">MP</th><th className="num">PTS</th><th className="num">REB</th>
                        <th className="num">AST</th><th className="num">STL</th><th className="num">BLK</th>
                        <th className="num">FG</th><th className="num">3P</th><th className="num">+/-</th>
                        <th className="num">GmSc</th><th className="num">OBPM</th><th className="num">DBPM</th><th className="num">BPM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.length === 0 ? (
                        <tr><td colSpan={16} className="text-center text-muted" style={{ padding: 24 }}>No games logged yet.</td></tr>
                      ) : filtered.map((l, idx) => {
                        const adv = getLogAdvanced(l);
                        const archGame = findArchiveGame(l.gameId);
                        return (
                          <tr
                            key={`${l.gameId}_${idx}`}
                            style={{ cursor: archGame ? 'pointer' : 'default' }}
                            onClick={() => { if (archGame) setBoxGame(archGame); }}
                            title={archGame ? 'Click to open full game box score' : ''}
                          >
                            <td className="font-mono">{l.season} · D{l.day}{l.type === 'playoff' ? ' (PO)' : ''}</td>
                            <td>{l.isHome ? 'vs' : '@'} <strong>{l.oppId}</strong></td>
                            <td className={l.won ? 'text-win' : 'text-loss'} style={{ fontWeight: 600 }}>
                              {l.won ? 'W' : 'L'} {l.teamScore}-{l.oppScore}
                            </td>
                            <td className="num">{fmtNum(l.min, 0)}</td>
                            <td className="num" style={{ fontWeight: 700 }}>{l.pts ?? 0}</td>
                            <td className="num">{l.reb ?? 0}</td>
                            <td className="num">{l.ast ?? 0}</td>
                            <td className="num">{l.stl ?? 0}</td>
                            <td className="num">{l.blk ?? 0}</td>
                            <td className="num">{l.fgm ?? 0}-{l.fga ?? 0}</td>
                            <td className="num">{l.tpm ?? 0}-{l.tpa ?? 0}</td>
                            <td className={`num ${(l.plusMinus || 0) > 0 ? 'text-win' : (l.plusMinus || 0) < 0 ? 'text-loss' : ''}`}>{(l.plusMinus || 0) > 0 ? '+' : ''}{l.plusMinus ?? 0}</td>
                            <td className="num text-gold">{fmtNum(calcGameScore(l), 1)}</td>
                            <td className="num">{adv ? `${adv.obpm >= 0 ? '+' : ''}${fmtNum(adv.obpm, 1)}` : '—'}</td>
                            <td className="num">{adv ? `${adv.dbpm >= 0 ? '+' : ''}${fmtNum(adv.dbpm, 1)}` : '—'}</td>
                            <td className="num" style={{ fontWeight: 600 }}>{adv ? `${adv.bpm >= 0 ? '+' : ''}${fmtNum(adv.bpm, 1)}` : '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {tab === 'attributes' && (
            <div className="stack-md">
              <div className="panel panel-pad stack-sm" style={{ borderLeft: '3px solid var(--accent-gold)' }}>
                <div className="row-between row-wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="eyebrow text-gold">4-Limb Biomechanics</span>
                    <span className="tag tag-gold" style={{ fontSize: 10 }}>
                      {playerLimbs.dominantHand === 'left' ? 'LEFT-HANDED' : 'RIGHT-HANDED'}
                    </span>
                    <span className="tag tag-info" style={{ fontSize: 10 }}>
                      {playerLimbs.jumpFoot === 'two_foot' ? '2-FOOT LEAPER' : `${playerLimbs.jumpFoot.toUpperCase()}-LEG TAKEOFF`}
                    </span>
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {Math.abs(playerLimbs.leftHand - playerLimbs.rightHand) <= 6
                      ? 'Scouting: Elite ambidextrous — comfortable finishing & passing either way'
                      : `Scouting: ${playerLimbs.dominantHand === 'left' ? 'Left-dominant (force right!)' : 'Right-dominant (force left!)'}`}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginTop: 4 }}>
                  {[
                    { key: 'leftHand', label: 'Left Hand', base: playerLimbs.leftHand, eff: effLimbs.leftHand, pen: effLimbs.leftHandPenalty, isDom: playerLimbs.dominantHand === 'left' },
                    { key: 'rightHand', label: 'Right Hand', base: playerLimbs.rightHand, eff: effLimbs.rightHand, pen: effLimbs.rightHandPenalty, isDom: playerLimbs.dominantHand === 'right' },
                    { key: 'leftLeg', label: 'Left Leg (Plant/Burst)', base: playerLimbs.leftLeg, eff: effLimbs.leftLeg, pen: effLimbs.leftLegPenalty, isDom: playerLimbs.jumpFoot === 'left' },
                    { key: 'rightLeg', label: 'Right Leg (Plant/Burst)', base: playerLimbs.rightLeg, eff: effLimbs.rightLeg, pen: effLimbs.rightLegPenalty, isDom: playerLimbs.jumpFoot === 'right' },
                  ].map(item => (
                    <div key={item.key} className="stack-sm" style={{ gap: 3 }}>
                      <div className="row-between" style={{ fontSize: 12 }}>
                        <span className="text-secondary">
                          {item.label} {item.isDom && <strong className="text-gold" style={{ fontSize: 10 }}>★</strong>}
                        </span>
                        <span className="font-mono tabular" style={{ fontWeight: 700 }}>
                          {item.eff}
                          {item.pen > 0 && (
                            <span className="text-loss" style={{ fontSize: 10.5, marginLeft: 4 }}>(-{item.pen})</span>
                          )}
                        </span>
                      </div>
                      <div className="meter"><div style={{ width: `${item.eff}%`, background: barColor(item.eff) }} /></div>
                    </div>
                  ))}
                </div>
              </div>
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
            </div>
          )}

          {tab === 'shots' && (
            <div className="grid-2">
              <ShotChart shots={player.shotLog || []} zones={player.seasonStats?.zones} title={`${player.name} Shot Chart (${league.seasonYear})`} />
              <div className="panel panel-pad stack-sm">
                <div className="eyebrow">Offensive Tendencies</div>
                {[
                  ['3-Point Attempt', player.tendencies?.three ?? 30],
                  ['Pull-Up 3 vs Catch & Shoot', player.tendencies?.pullUp3 ?? 40],
                  ['Drive to Rim', player.tendencies?.drive ?? 30],
                  ['Mid-Range Pull-Up', player.tendencies?.mid ?? 20],
                  ['Post-Up Frequency', player.tendencies?.post ?? 10],
                  ['Pass-First / Playmaking', player.tendencies?.passFreq ?? 50],
                  ['Draw Foul Craft', player.tendencies?.foulDraw ?? 45],
                  ['Dunk vs Layup', player.tendencies?.dunkRate ?? 35],
                  ['Pick & Pop vs Roll', player.tendencies?.pickAndPop ?? 30],
                  ['Rescreen Frequency', player.tendencies?.rescreenFreq ?? 45],
                ].map(([label, val]) => (
                  <div key={label} className="stack-sm" style={{ gap: 3 }}>
                    <div className="row-between" style={{ fontSize: 12 }}>
                      <span className="text-secondary">{label}</span>
                      <span className="font-mono tabular">{val}</span>
                    </div>
                    <div className="meter"><div style={{ width: `${Math.min(100, val)}%`, background: 'var(--accent-gold)' }} /></div>
                  </div>
                ))}
                <div className="eyebrow" style={{ marginTop: 10 }}>Defensive &amp; Hustle Tendencies</div>
                {[
                  ['Shot Contest Aggression', player.tendencies?.contestFreq ?? 55],
                  ['Rim Protection / Help', player.tendencies?.rimDeterrence ?? 45],
                  ['Steal / Passing-Lane Gamble', player.tendencies?.gambleSteal ?? 45],
                  ['Crash Offensive Glass', player.tendencies?.crashGlass ?? 45],
                ].map(([label, val]) => (
                  <div key={label} className="stack-sm" style={{ gap: 3 }}>
                    <div className="row-between" style={{ fontSize: 12 }}>
                      <span className="text-secondary">{label}</span>
                      <span className="font-mono tabular">{val}</span>
                    </div>
                    <div className="meter"><div style={{ width: `${Math.min(100, val)}%`, background: 'var(--accent-info)' }} /></div>
                  </div>
                ))}
                <div className="eyebrow" style={{ marginTop: 10 }}>Awards &amp; Honors</div>
                <div className="row-wrap">
                  {player.awards?.length ? player.awards.map((a, i) => <span key={i} className="tag tag-gold">{a}</span>) : <span className="text-muted">No major awards yet</span>}
                </div>
              </div>
            </div>
          )}

          {tab === 'career' && (() => {
            const currentRow = player.seasonStats?.gp > 0
              ? {
                year: `${league.seasonYear}*`,
                age: player.age,
                pos: player.pos,
                teamId: player.teamId,
                ...player.seasonStats,
                teamStats: team?.stats || null,
              }
              : null;
            const rows = [...(player.careerStats || []), ...(currentRow ? [currentRow] : [])];

            // Compute aggregated career totals across all seasons
            const sumKeys = [
              'gp', 'gs', 'min', 'pts', 'oreb', 'dreb', 'reb', 'ast', 'stl', 'blk', 'tov', 'pf',
              'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'plusMinus',
              'defFga', 'defFgm', 'defRimFga', 'defRimFgm', 'def3Fga', 'def3Fgm',
              'blowByAllowed', 'poaMatchups', 'deflections', 'contestedShots',
              'drives', 'blowBys', 'potentialAst', 'looseBallsRecovered', 'andOnes', 'dunks',
            ];
            const careerTot = {};
            sumKeys.forEach(k => { careerTot[k] = 0; });
            const careerTeamTot = { gp: 0, fgm: 0, fga: 0, fta: 0, oreb: 0, dreb: 0, tov: 0, oppFga: 0, oppTpa: 0, oppOreb: 0, oppDreb: 0, poss: 0 };
            let hasTeamSnap = false;
            rows.forEach(r => {
              sumKeys.forEach(k => { careerTot[k] += (r[k] || 0); });
              if (r.teamStats) {
                hasTeamSnap = true;
                Object.keys(careerTeamTot).forEach(tk => { careerTeamTot[tk] += (r.teamStats[tk] || 0); });
              }
            });
            const careerDerived = rows.length ? calcSeasonDerived(careerTot, hasTeamSnap ? careerTeamTot : null) : null;
            const isPerGame = careerMode === 'perGame';

            const fmtVal = (total, g) => isPerGame ? fmtNum(total / Math.max(1, g)) : Math.round(total);

            return (
              <div className="stack-sm">
                <div className="row-between row-wrap" style={{ gap: 8 }}>
                  <div className="seg-tabs">
                    <button className={`seg-tab ${careerView === 'traditional' ? 'active' : ''}`} onClick={() => setCareerView('traditional')}>
                      Traditional Stats
                    </button>
                    <button className={`seg-tab ${careerView === 'advanced' ? 'active' : ''}`} onClick={() => setCareerView('advanced')}>
                      Advanced &amp; Tracking
                    </button>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    {careerView === 'traditional' && (
                      <div className="seg-tabs">
                        <button className={`seg-tab ${careerMode === 'perGame' ? 'active' : ''}`} onClick={() => setCareerMode('perGame')}>Per Game</button>
                        <button className={`seg-tab ${careerMode === 'totals' ? 'active' : ''}`} onClick={() => setCareerMode('totals')}>Totals</button>
                      </div>
                    )}
                    <span className="text-muted" style={{ fontSize: 11.5 }}>{rows.length} season{rows.length === 1 ? '' : 's'} tracked</span>
                  </div>
                </div>

                {careerView === 'traditional' ? (
                  <div className="panel table-wrap">
                    <table className="data-table" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                      <thead>
                        <tr>
                          <th>Year</th><th>Age</th><th>Team</th>
                          <th className="num">GP</th><th className="num">GS</th>
                          <th className="num">{isPerGame ? 'MPG' : 'MP'}</th>
                          <th className="num">{isPerGame ? 'PPG' : 'PTS'}</th>
                          <th className="num">FG</th><th className="num">FGA</th><th className="num">FG%</th>
                          <th className="num">3P</th><th className="num">3PA</th><th className="num">3P%</th>
                          <th className="num">2P</th><th className="num">2PA</th><th className="num">2P%</th>
                          <th className="num">FT</th><th className="num">FTA</th><th className="num">FT%</th>
                          <th className="num">ORB</th><th className="num">DRB</th><th className="num">TRB</th>
                          <th className="num">AST</th><th className="num">STL</th><th className="num">BLK</th>
                          <th className="num">TOV</th><th className="num">PF</th>
                          <th className="num">+/-</th><th className="num">AND1</th><th className="num">DNK</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => {
                          const g = Math.max(1, row.gp || 0);
                          const twoM = Math.max(0, (row.fgm || 0) - (row.tpm || 0));
                          const twoA = Math.max(0, (row.fga || 0) - (row.tpa || 0));
                          const pm = isPerGame ? (row.plusMinus || 0) / g : (row.plusMinus || 0);
                          return (
                            <tr key={idx}>
                              <td className="font-mono" style={{ fontWeight: 600 }}>{row.year}</td>
                              <td className="text-secondary">{row.age ?? '—'}</td>
                              <td>{row.teamId || 'FA'}</td>
                              <td className="num">{row.gp || 0}</td>
                              <td className="num">{row.gs ?? 0}</td>
                              <td className="num">{fmtVal(row.min || 0, g)}</td>
                              <td className="num text-gold" style={{ fontWeight: 700 }}>{fmtVal(row.pts || 0, g)}</td>
                              <td className="num">{fmtVal(row.fgm || 0, g)}</td>
                              <td className="num">{fmtVal(row.fga || 0, g)}</td>
                              <td className="num">{fmtPct(safeDiv(row.fgm || 0, row.fga || 0))}%</td>
                              <td className="num">{fmtVal(row.tpm || 0, g)}</td>
                              <td className="num">{fmtVal(row.tpa || 0, g)}</td>
                              <td className="num">{fmtPct(safeDiv(row.tpm || 0, row.tpa || 0))}%</td>
                              <td className="num">{fmtVal(twoM, g)}</td>
                              <td className="num">{fmtVal(twoA, g)}</td>
                              <td className="num">{fmtPct(safeDiv(twoM, twoA))}%</td>
                              <td className="num">{fmtVal(row.ftm || 0, g)}</td>
                              <td className="num">{fmtVal(row.fta || 0, g)}</td>
                              <td className="num">{fmtPct(safeDiv(row.ftm || 0, row.fta || 0))}%</td>
                              <td className="num">{fmtVal(row.oreb || 0, g)}</td>
                              <td className="num">{fmtVal(row.dreb || 0, g)}</td>
                              <td className="num" style={{ fontWeight: 600 }}>{fmtVal(row.reb || 0, g)}</td>
                              <td className="num" style={{ fontWeight: 600 }}>{fmtVal(row.ast || 0, g)}</td>
                              <td className="num">{fmtVal(row.stl || 0, g)}</td>
                              <td className="num">{fmtVal(row.blk || 0, g)}</td>
                              <td className="num">{fmtVal(row.tov || 0, g)}</td>
                              <td className="num">{fmtVal(row.pf || 0, g)}</td>
                              <td className={`num ${pm > 0 ? 'text-win' : pm < 0 ? 'text-loss' : ''}`}>
                                {pm > 0 ? '+' : ''}{isPerGame ? fmtNum(pm) : Math.round(pm)}
                              </td>
                              <td className="num">{row.andOnes ?? 0}</td>
                              <td className="num">{row.dunks ?? 0}</td>
                            </tr>
                          );
                        })}
                        {rows.length > 0 && (() => {
                          const g = Math.max(1, careerTot.gp);
                          const twoM = Math.max(0, careerTot.fgm - careerTot.tpm);
                          const twoA = Math.max(0, careerTot.fga - careerTot.tpa);
                          const pm = isPerGame ? careerTot.plusMinus / g : careerTot.plusMinus;
                          return (
                            <tr className="user-row" style={{ fontWeight: 700, borderTop: '2px solid var(--border-default)' }}>
                              <td className="font-mono">Career</td>
                              <td>—</td>
                              <td>{rows.length}y</td>
                              <td className="num">{careerTot.gp}</td>
                              <td className="num">{careerTot.gs}</td>
                              <td className="num">{fmtVal(careerTot.min, g)}</td>
                              <td className="num text-gold">{fmtVal(careerTot.pts, g)}</td>
                              <td className="num">{fmtVal(careerTot.fgm, g)}</td>
                              <td className="num">{fmtVal(careerTot.fga, g)}</td>
                              <td className="num">{fmtPct(safeDiv(careerTot.fgm, careerTot.fga))}%</td>
                              <td className="num">{fmtVal(careerTot.tpm, g)}</td>
                              <td className="num">{fmtVal(careerTot.tpa, g)}</td>
                              <td className="num">{fmtPct(safeDiv(careerTot.tpm, careerTot.tpa))}%</td>
                              <td className="num">{fmtVal(twoM, g)}</td>
                              <td className="num">{fmtVal(twoA, g)}</td>
                              <td className="num">{fmtPct(safeDiv(twoM, twoA))}%</td>
                              <td className="num">{fmtVal(careerTot.ftm, g)}</td>
                              <td className="num">{fmtVal(careerTot.fta, g)}</td>
                              <td className="num">{fmtPct(safeDiv(careerTot.ftm, careerTot.fta))}%</td>
                              <td className="num">{fmtVal(careerTot.oreb, g)}</td>
                              <td className="num">{fmtVal(careerTot.dreb, g)}</td>
                              <td className="num">{fmtVal(careerTot.reb, g)}</td>
                              <td className="num">{fmtVal(careerTot.ast, g)}</td>
                              <td className="num">{fmtVal(careerTot.stl, g)}</td>
                              <td className="num">{fmtVal(careerTot.blk, g)}</td>
                              <td className="num">{fmtVal(careerTot.tov, g)}</td>
                              <td className="num">{fmtVal(careerTot.pf, g)}</td>
                              <td className={`num ${pm > 0 ? 'text-win' : pm < 0 ? 'text-loss' : ''}`}>
                                {pm > 0 ? '+' : ''}{isPerGame ? fmtNum(pm) : Math.round(pm)}
                              </td>
                              <td className="num">{careerTot.andOnes}</td>
                              <td className="num">{careerTot.dunks}</td>
                            </tr>
                          );
                        })()}
                        {rows.length === 0 && (
                          <tr><td colSpan={30} className="text-center text-muted" style={{ padding: 20 }}>No game data recorded yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="panel table-wrap">
                    <table className="data-table" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                      <thead>
                        <tr>
                          <th>Year</th><th>Age</th><th>Team</th>
                          <th className="num">GP</th><th className="num">MP</th>
                          <th className="num">PER</th><th className="num">TS%</th><th className="num">eFG%</th>
                          <th className="num">3PAr</th><th className="num">FTr</th>
                          <th className="num">ORB%</th><th className="num">DRB%</th><th className="num">TRB%</th>
                          <th className="num">AST%</th><th className="num">STL%</th><th className="num">BLK%</th>
                          <th className="num">TOV%</th><th className="num">USG%</th><th className="num">AST/TO</th>
                          <th className="num">ORtg</th><th className="num">GmSc</th>
                          <th className="num">OBPM</th><th className="num">DBPM</th><th className="num">BPM</th>
                          <th className="num">VORP</th><th className="num">WS</th>
                          <th className="num">DFG%</th><th className="num">RimDFG%</th><th className="num">RimDef/G</th>
                          <th className="num">D3P%</th><th className="num">BlowBy%</th><th className="num">OffBB%</th>
                          <th className="num">Defl/G</th><th className="num">Cont/G</th><th className="num">Drv/G</th>
                          <th className="num">PotAst/G</th><th className="num">Loose/G</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => {
                          const adv = calcSeasonDerived(row, row.teamStats || null);
                          return (
                            <tr key={idx}>
                              <td className="font-mono" style={{ fontWeight: 600 }}>{row.year}</td>
                              <td className="text-secondary">{row.age ?? '—'}</td>
                              <td>{row.teamId || 'FA'}</td>
                              <td className="num">{row.gp || 0}</td>
                              <td className="num">{Math.round(row.min || 0)}</td>
                              <td className="num text-gold" style={{ fontWeight: 700 }}>{fmtNum(adv.per)}</td>
                              <td className="num">{fmtPct(adv.tsPct)}%</td>
                              <td className="num">{fmtPct(adv.efgPct)}%</td>
                              <td className="num">{fmtPct(adv.tpar)}%</td>
                              <td className="num">{fmtPct(adv.ftr)}%</td>
                              <td className="num">{fmtPct(adv.orbPct)}%</td>
                              <td className="num">{fmtPct(adv.drbPct)}%</td>
                              <td className="num">{fmtPct(adv.trbPct)}%</td>
                              <td className="num">{fmtPct(adv.astPct)}%</td>
                              <td className="num">{fmtPct(adv.stlPct)}%</td>
                              <td className="num">{fmtPct(adv.blkPct)}%</td>
                              <td className="num">{fmtPct(adv.tovPct)}%</td>
                              <td className="num">{fmtPct(adv.usgPct)}%</td>
                              <td className="num">{fmtNum(adv.astTo, 2)}</td>
                              <td className="num">{fmtNum(adv.ortgInd)}</td>
                              <td className="num">{fmtNum(adv.gmSc)}</td>
                              <td className={`num ${adv.obpm >= 0 ? 'text-win' : 'text-loss'}`}>{adv.obpm >= 0 ? '+' : ''}{fmtNum(adv.obpm)}</td>
                              <td className={`num ${adv.dbpm >= 0 ? 'text-win' : 'text-loss'}`}>{adv.dbpm >= 0 ? '+' : ''}{fmtNum(adv.dbpm)}</td>
                              <td className={`num ${adv.bpm >= 0 ? 'text-win' : 'text-loss'}`} style={{ fontWeight: 700 }}>{adv.bpm >= 0 ? '+' : ''}{fmtNum(adv.bpm)}</td>
                              <td className="num">{fmtNum(adv.vorp)}</td>
                              <td className="num">{fmtNum(adv.ws)}</td>
                              <td className="num">{row.defFga ? `${fmtPct(adv.defFgPct)}%` : '—'}</td>
                              <td className="num">{row.defRimFga ? `${fmtPct(adv.defRimFgPct)}%` : '—'}</td>
                              <td className="num">{row.defRimFga ? fmtNum(adv.rimDefPg) : '—'}</td>
                              <td className="num">{row.def3Fga ? `${fmtPct(adv.def3pPct)}%` : '—'}</td>
                              <td className="num">{row.poaMatchups ? `${fmtPct(adv.blowByPct)}%` : '—'}</td>
                              <td className="num">{row.drives ? `${fmtPct(adv.offBlowByPct)}%` : '—'}</td>
                              <td className="num">{fmtNum(adv.deflPg)}</td>
                              <td className="num">{fmtNum(adv.contestPg)}</td>
                              <td className="num">{fmtNum(adv.drivesPg)}</td>
                              <td className="num">{fmtNum(adv.potAstPg)}</td>
                              <td className="num">{fmtNum(adv.loosePg)}</td>
                            </tr>
                          );
                        })}
                        {careerDerived && (
                          <tr className="user-row" style={{ fontWeight: 700, borderTop: '2px solid var(--border-default)' }}>
                            <td className="font-mono">Career</td>
                            <td>—</td>
                            <td>{rows.length}y</td>
                            <td className="num">{careerTot.gp}</td>
                            <td className="num">{Math.round(careerTot.min)}</td>
                            <td className="num text-gold">{fmtNum(careerDerived.per)}</td>
                            <td className="num">{fmtPct(careerDerived.tsPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.efgPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.tpar)}%</td>
                            <td className="num">{fmtPct(careerDerived.ftr)}%</td>
                            <td className="num">{fmtPct(careerDerived.orbPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.drbPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.trbPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.astPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.stlPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.blkPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.tovPct)}%</td>
                            <td className="num">{fmtPct(careerDerived.usgPct)}%</td>
                            <td className="num">{fmtNum(careerDerived.astTo, 2)}</td>
                            <td className="num">{fmtNum(careerDerived.ortgInd)}</td>
                            <td className="num">{fmtNum(careerDerived.gmSc)}</td>
                            <td className={`num ${careerDerived.obpm >= 0 ? 'text-win' : 'text-loss'}`}>{careerDerived.obpm >= 0 ? '+' : ''}{fmtNum(careerDerived.obpm)}</td>
                            <td className={`num ${careerDerived.dbpm >= 0 ? 'text-win' : 'text-loss'}`}>{careerDerived.dbpm >= 0 ? '+' : ''}{fmtNum(careerDerived.dbpm)}</td>
                            <td className={`num ${careerDerived.bpm >= 0 ? 'text-win' : 'text-loss'}`}>{careerDerived.bpm >= 0 ? '+' : ''}{fmtNum(careerDerived.bpm)}</td>
                            <td className="num">{fmtNum(careerDerived.vorp)}</td>
                            <td className="num">{fmtNum(careerDerived.ws)}</td>
                            <td className="num">{careerTot.defFga ? `${fmtPct(careerDerived.defFgPct)}%` : '—'}</td>
                            <td className="num">{careerTot.defRimFga ? `${fmtPct(careerDerived.defRimFgPct)}%` : '—'}</td>
                            <td className="num">{careerTot.defRimFga ? fmtNum(careerDerived.rimDefPg) : '—'}</td>
                            <td className="num">{careerTot.def3Fga ? `${fmtPct(careerDerived.def3pPct)}%` : '—'}</td>
                            <td className="num">{careerTot.poaMatchups ? `${fmtPct(careerDerived.blowByPct)}%` : '—'}</td>
                            <td className="num">{careerTot.drives ? `${fmtPct(careerDerived.offBlowByPct)}%` : '—'}</td>
                            <td className="num">{fmtNum(careerDerived.deflPg)}</td>
                            <td className="num">{fmtNum(careerDerived.contestPg)}</td>
                            <td className="num">{fmtNum(careerDerived.drivesPg)}</td>
                            <td className="num">{fmtNum(careerDerived.potAstPg)}</td>
                            <td className="num">{fmtNum(careerDerived.loosePg)}</td>
                          </tr>
                        )}
                        {rows.length === 0 && (
                          <tr><td colSpan={37} className="text-center text-muted" style={{ padding: 20 }}>No game data recorded yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'edit' && onSavePlayer && (
            <div className="stack-md">
              {/* Live OVR & Save Bar */}
              <div className="panel panel-pad row-between row-wrap" style={{ borderColor: 'rgba(229,163,67,0.45)', background: 'rgba(229,163,67,0.06)' }}>
                <div className="row-wrap" style={{ gap: 12, alignItems: 'center' }}>
                  <div>
                    <div className="eyebrow">Live Preview OVR</div>
                    <div className="row" style={{ gap: 8, marginTop: 2 }}>
                      <OvrPill ovr={liveOvr} />
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>{liveArchetype}</span>
                      <span className="text-muted" style={{ fontSize: 11.5 }}>({liveBadges.length} badges)</span>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="eyebrow">POT</span>
                    <input
                      type="number"
                      min={liveOvr}
                      max={99}
                      value={editBio.potential}
                      onChange={e => setEditBio(b => ({ ...b, potential: clamp(Number(e.target.value) || liveOvr, 1, 99) }))}
                      style={{ width: 56, padding: '4px 6px', borderRadius: 6, background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                    />
                  </div>
                </div>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <button className="btn btn-sm" onClick={() => nudgeAllAttrs(-5)} title="Lower all attributes by 5">-5 All</button>
                  <button className="btn btn-sm" onClick={() => nudgeAllAttrs(5)} title="Raise all attributes by 5">+5 All</button>
                  <button
                    className="btn btn-sm"
                    onClick={() => setEditTend(buildEditableTendencies(deriveTendencies(editAttrs, editBio.pos)))}
                    title="Recalculate realistic tendencies from current attributes"
                  >
                    <Sparkles size={12} /> Auto-Tendencies
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => setConfirmCfg({
                      title: 'Reset Player Edits?',
                      message: `Are you sure you want to discard your unsaved edits for ${player.name}?`,
                      confirmLabel: 'Yes, Reset',
                      danger: true,
                      onConfirm: () => { setConfirmCfg(null); resetEdits(); },
                    })}
                  >
                    <RotateCcw size={12} /> Reset
                  </button>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => setConfirmCfg({
                      title: 'Save Player Changes?',
                      message: `Are you sure you want to save your edited attributes & tendencies for ${editBio.name || player.name} (OVR ${player.ovr} → ${liveOvr})?`,
                      confirmLabel: 'Yes, Save Changes',
                      onConfirm: () => { setConfirmCfg(null); handleSaveEdits(); },
                    })}
                  >
                    <Save size={13} /> Save Changes
                  </button>
                </div>
              </div>

              {/* Editor Sub-Tabs */}
              <div className="row-between row-wrap">
                <div className="seg-tabs">
                  {[
                    ['attrs', 'Attributes (33)'],
                    ['tendencies', 'Tendencies (14)'],
                    ['personality', 'Personality (15)'],
                    ['bio', 'Bio & Physical'],
                  ].map(([st, lbl]) => (
                    <button key={st} className={`seg-tab ${editSubTab === st ? 'active' : ''}`} onClick={() => setEditSubTab(st)}>
                      {lbl}
                    </button>
                  ))}
                </div>
                <span className="text-muted" style={{ fontSize: 11.5 }}>Drag sliders or type exact values, then click Save Changes</span>
              </div>

              {editSubTab === 'attrs' && (
                <div className="grid-2">
                  {EDIT_ATTR_GROUPS.map(g => (
                    <div key={g.title} className="panel panel-pad stack-sm">
                      <div className="eyebrow">{g.title}</div>
                      {g.items.map(([key, label]) => {
                        const val = editAttrs[key] ?? 60;
                        return (
                          <div key={key} className="row" style={{ gap: 8, alignItems: 'center' }}>
                            <span className="text-secondary" style={{ fontSize: 12, minWidth: 118 }}>{label}</span>
                            <input
                              type="range"
                              className="slider"
                              style={{ flex: 1 }}
                              min={1}
                              max={99}
                              step={1}
                              value={val}
                              onChange={e => setEditAttrs(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                            />
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={val}
                              onChange={e => setEditAttrs(prev => ({ ...prev, [key]: clamp(Number(e.target.value) || 1, 1, 99) }))}
                              style={{
                                width: 48, padding: '2px 5px', textAlign: 'center', borderRadius: 5,
                                background: 'var(--bg-input)', color: barColor(val),
                                border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700,
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {editSubTab === 'tendencies' && (
                <div className="grid-2">
                  {EDIT_TENDENCY_GROUPS.map(g => (
                    <div key={g.title} className="panel panel-pad stack-sm">
                      <div className="eyebrow">{g.title}</div>
                      {g.items.map(([key, label]) => {
                        const val = editTend[key] ?? 40;
                        return (
                          <div key={key} className="row" style={{ gap: 8, alignItems: 'center' }}>
                            <span className="text-secondary" style={{ fontSize: 12, minWidth: 155 }}>{label}</span>
                            <input
                              type="range"
                              className="slider"
                              style={{ flex: 1 }}
                              min={0}
                              max={99}
                              step={1}
                              value={val}
                              onChange={e => setEditTend(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                            />
                            <input
                              type="number"
                              min={0}
                              max={99}
                              value={val}
                              onChange={e => setEditTend(prev => ({ ...prev, [key]: clamp(Number(e.target.value) || 0, 0, 99) }))}
                              style={{
                                width: 48, padding: '2px 5px', textAlign: 'center', borderRadius: 5,
                                background: 'var(--bg-input)', color: g.color,
                                border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700,
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {editSubTab === 'personality' && (
                <div className="stack-md">
                  <div className="panel panel-pad text-secondary" style={{ fontSize: 12 }}>
                    Edit any of {player.name}&apos;s 15 personality traits (1–99), then click <strong>Save Changes</strong> above.
                  </div>
                  <div className="grid-3">
                    {PERSONALITY_GROUPS.map(g => (
                      <div key={g.id} className="panel panel-pad stack-sm">
                        <div className="eyebrow text-gold">{g.title}</div>
                        {g.keys.map(key => {
                          const def = PERSONALITY_TRAITS[key];
                          const val = editPersonality[key] ?? 55;
                          return (
                            <div key={key} className="stack-sm" style={{ gap: 3 }}>
                              <div className="row-between" style={{ gap: 6 }}>
                                <span className="text-secondary" style={{ fontSize: 11.5 }}>{def.label}</span>
                                <span style={{ fontSize: 10, color: getTraitColor(key, val), fontWeight: 700 }}>
                                  {getTraitTierLabel(key, val)}
                                </span>
                              </div>
                              <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                                <input
                                  type="range"
                                  className="slider"
                                  style={{ flex: 1 }}
                                  min={1}
                                  max={99}
                                  step={1}
                                  value={val}
                                  onChange={e => setEditPersonality(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={val}
                                  onChange={e => setEditPersonality(prev => ({ ...prev, [key]: clamp(Number(e.target.value) || 1, 1, 99) }))}
                                  style={{
                                    width: 44, padding: '2px 4px', textAlign: 'center', borderRadius: 5,
                                    background: 'var(--bg-input)', color: getTraitColor(key, val),
                                    border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: 700,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editSubTab === 'bio' && (
                <div className="panel panel-pad grid-2" style={{ gap: 14 }}>
                  <div className="stack-sm">
                    <span className="eyebrow">Player Name</span>
                    <input
                      type="text"
                      value={editBio.name}
                      onChange={e => setEditBio(b => ({ ...b, name: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 7, background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: 13 }}
                    />
                  </div>
                  <div className="grid-2" style={{ gap: 10 }}>
                    <div className="stack-sm">
                      <span className="eyebrow">Primary Pos</span>
                      <select className="select" value={editBio.pos} onChange={e => setEditBio(b => ({ ...b, pos: e.target.value }))}>
                        {POSITIONS.map(pos => <option key={pos} value={pos}>{pos}</option>)}
                      </select>
                    </div>
                    <div className="stack-sm">
                      <span className="eyebrow">Secondary Pos</span>
                      <select className="select" value={editBio.secondaryPos} onChange={e => setEditBio(b => ({ ...b, secondaryPos: e.target.value }))}>
                        {POSITIONS.map(pos => <option key={pos} value={pos}>{pos}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid-3" style={{ gap: 10 }}>
                    <div className="stack-sm">
                      <span className="eyebrow">Age</span>
                      <input type="number" min={18} max={45} value={editBio.age} onChange={e => setEditBio(b => ({ ...b, age: Number(e.target.value) }))} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)' }} />
                    </div>
                    <div className="stack-sm">
                      <span className="eyebrow">Jersey #</span>
                      <input type="number" min={0} max={99} value={editBio.jersey} onChange={e => setEditBio(b => ({ ...b, jersey: Number(e.target.value) }))} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)' }} />
                    </div>
                    <div className="stack-sm">
                      <span className="eyebrow">Weight (lb)</span>
                      <input type="number" min={155} max={330} value={editBio.weight} onChange={e => setEditBio(b => ({ ...b, weight: Number(e.target.value) }))} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontFamily: 'var(--font-mono)' }} />
                    </div>
                  </div>
                  <div className="grid-2" style={{ gap: 10 }}>
                    <div className="stack-sm">
                      <span className="eyebrow">Height ({fmtHeight(editBio.heightIn)})</span>
                      <input type="range" className="slider" min={66} max={92} value={editBio.heightIn} onChange={e => setEditBio(b => ({ ...b, heightIn: Number(e.target.value) }))} />
                    </div>
                    <div className="stack-sm">
                      <span className="eyebrow">Wingspan ({fmtHeight(editBio.wingspanIn)})</span>
                      <input type="range" className="slider" min={68} max={98} value={editBio.wingspanIn} onChange={e => setEditBio(b => ({ ...b, wingspanIn: Number(e.target.value) }))} />
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }} className="stack-sm">
                    <div className="eyebrow text-gold">4-Limb Biomechanics (Hands &amp; Legs)</div>
                    <div className="grid-2" style={{ gap: 10 }}>
                      <div className="stack-sm">
                        <span className="eyebrow">Dominant Hand</span>
                        <select className="select" value={editLimbs.dominantHand} onChange={e => setEditLimbs(l => ({ ...l, dominantHand: e.target.value }))}>
                          <option value="right">Right-Handed</option>
                          <option value="left">Left-Handed</option>
                        </select>
                      </div>
                      <div className="stack-sm">
                        <span className="eyebrow">Preferred Takeoff Foot</span>
                        <select className="select" value={editLimbs.jumpFoot} onChange={e => setEditLimbs(l => ({ ...l, jumpFoot: e.target.value }))}>
                          <option value="left">Left-Leg 1-Foot Takeoff</option>
                          <option value="right">Right-Leg 1-Foot Takeoff</option>
                          <option value="two_foot">Two-Foot Power Gather</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid-2" style={{ gap: 10, marginTop: 4 }}>
                      {[
                        ['leftHand', 'Left Hand'],
                        ['rightHand', 'Right Hand'],
                        ['leftLeg', 'Left Leg (Plant/Burst)'],
                        ['rightLeg', 'Right Leg (Plant/Burst)'],
                      ].map(([k, lbl]) => (
                        <div key={k} className="stack-sm" style={{ gap: 3 }}>
                          <div className="row-between" style={{ fontSize: 12 }}>
                            <span className="text-secondary">{lbl}</span>
                            <span className="font-mono text-gold" style={{ fontWeight: 700 }}>{editLimbs[k]}</span>
                          </div>
                          <input
                            type="range"
                            className="slider"
                            min={25}
                            max={99}
                            value={editLimbs[k]}
                            onChange={e => setEditLimbs(l => ({ ...l, [k]: Number(e.target.value) }))}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="row-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                <span className="text-muted" style={{ fontSize: 12 }}>
                  Edits take effect immediately in both live 5v5 gameplay and franchise simulations.
                </span>
                <button
                  className="btn btn-primary"
                  onClick={() => setConfirmCfg({
                    title: 'Save Player Changes?',
                    message: `Are you sure you want to save your edited attributes & tendencies for ${editBio.name || player.name} (OVR ${player.ovr} → ${liveOvr})?`,
                    confirmLabel: 'Yes, Save Changes',
                    onConfirm: () => { setConfirmCfg(null); handleSaveEdits(); },
                  })}
                >
                  <Save size={14} /> Save Player Ratings &amp; Tendencies
                </button>
              </div>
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
                <button
                  className="btn btn-primary"
                  onClick={() => setConfirmCfg({
                    title: 'Sign Contract Extension?',
                    message: `Are you sure you want to extend ${player.name} for ${extYears} years at ${fmtMoney(extSal)}/yr (${fmtMoney(extSal * extYears)} total)?`,
                    confirmLabel: 'Yes, Sign Extension',
                    onConfirm: () => { setConfirmCfg(null); onExtend && onExtend(player.id, extSal, extYears); },
                  })}
                >
                  Sign Extension
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {boxGame && (
        <BoxScoreModal game={boxGame} league={league} onClose={() => setBoxGame(null)} />
      )}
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
  );
}

// Completed Game Box Score (Basketball-Reference Basic & Advanced) + Shot Chart + PBP Modal
export function BoxScoreModal({ game, league, onClose }) {
  useBackHandler(Boolean(game && game.boxScore), () => { onClose?.(); return true; }, 410);
  const [tab, setTab] = useState('away');
  const [boxType, setBoxType] = useState('basic'); // 'basic' | 'advanced'
  const [showHeat, setShowHeat] = useState(false);
  const home = league.teams.find(t => t.id === game?.homeId);
  const away = league.teams.find(t => t.id === game?.awayId);
  if (!game || !game.boxScore) return null;

  const hTot = sumBoxSide(game.boxScore.home || {});
  const aTot = sumBoxSide(game.boxScore.away || {});
  const possEst = Math.max(1, Math.round(((hTot.fga + 0.44 * hTot.fta - hTot.oreb + hTot.tov) + (aTot.fga + 0.44 * aTot.fta - aTot.oreb + aTot.tov)) / 2));
  const teamMin = 240 + (game.ot || 0) * 25;

  const renderSide = (sideKey) => {
    const lines = Object.values(game.boxScore[sideKey] || {})
      .filter(l => l.min > 0.1 || l.fga > 0)
      .sort((a, b) => (b.started ? 1 : 0) - (a.started ? 1 : 0) || b.min - a.min);
    const myTot = sideKey === 'home' ? hTot : aTot;
    const oppTot = sideKey === 'home' ? aTot : hTot;

    if (boxType === 'advanced') {
      return (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Player</th><th className="num">MP</th>
                <th className="num">TS%</th><th className="num">eFG%</th>
                <th className="num">3PAr</th><th className="num">FTr</th>
                <th className="num">ORB%</th><th className="num">DRB%</th><th className="num">TRB%</th>
                <th className="num">AST%</th><th className="num">STL%</th><th className="num">BLK%</th>
                <th className="num">TOV%</th><th className="num">USG%</th>
                <th className="num">ORtg</th><th className="num">DRtg</th>
                <th className="num">OBPM</th><th className="num">DBPM</th><th className="num">BPM</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(l => {
                const a = calcGameAdvancedLine(l, myTot, oppTot, teamMin, possEst);
                return (
                  <tr key={l.playerId} className={l.playerId === game.mvpId ? 'user-row' : ''}>
                    <td>
                      <span style={{ fontWeight: l.started ? 600 : 400 }}>{l.name}</span>
                      <span className="text-muted" style={{ fontSize: 11, marginLeft: 5 }}>{l.pos}</span>
                    </td>
                    <td className="num">{fmtNum(l.min, 0)}</td>
                    <td className="num">{fmtPct(a.tsPct)}%</td>
                    <td className="num">{fmtPct(a.efgPct)}%</td>
                    <td className="num">{fmtNum(a.tpar, 2)}</td>
                    <td className="num">{fmtNum(a.ftr, 2)}</td>
                    <td className="num">{fmtPct(a.orbPct)}%</td>
                    <td className="num">{fmtPct(a.drbPct)}%</td>
                    <td className="num">{fmtPct(a.trbPct)}%</td>
                    <td className="num">{fmtPct(a.astPct)}%</td>
                    <td className="num">{fmtPct(a.stlPct)}%</td>
                    <td className="num">{fmtPct(a.blkPct)}%</td>
                    <td className="num">{fmtPct(a.tovPct)}%</td>
                    <td className="num">{fmtPct(a.usgPct)}%</td>
                    <td className="num">{a.ortg}</td>
                    <td className="num">{a.drtg}</td>
                    <td className={`num ${a.obpm >= 0 ? 'text-win' : 'text-loss'}`}>{a.obpm >= 0 ? '+' : ''}{fmtNum(a.obpm, 1)}</td>
                    <td className={`num ${a.dbpm >= 0 ? 'text-win' : 'text-loss'}`}>{a.dbpm >= 0 ? '+' : ''}{fmtNum(a.dbpm, 1)}</td>
                    <td className={`num ${a.bpm >= 0 ? 'text-win' : 'text-loss'}`} style={{ fontWeight: 700 }}>{a.bpm >= 0 ? '+' : ''}{fmtNum(a.bpm, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    const fmtSlashPct = (m, a) => (a > 0 ? `.${Math.round((m / a) * 1000).toString().padStart(3, '0')}` : '—');
    return (
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Player</th><th className="num">MP</th>
              <th className="num">FG</th><th className="num">FGA</th><th className="num">FG%</th>
              <th className="num">3P</th><th className="num">3PA</th><th className="num">3P%</th>
              <th className="num">FT</th><th className="num">FTA</th><th className="num">FT%</th>
              <th className="num">ORB</th><th className="num">DRB</th><th className="num">TRB</th>
              <th className="num">AST</th><th className="num">STL</th><th className="num">BLK</th>
              <th className="num">TOV</th><th className="num">PF</th><th className="num">PTS</th>
              <th className="num">GmSc</th><th className="num">+/-</th>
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
                <td className="num">{fmtNum(l.min, 0)}</td>
                <td className="num">{l.fgm ?? 0}</td><td className="num">{l.fga ?? 0}</td><td className="num">{fmtSlashPct(l.fgm || 0, l.fga || 0)}</td>
                <td className="num">{l.tpm ?? 0}</td><td className="num">{l.tpa ?? 0}</td><td className="num">{fmtSlashPct(l.tpm || 0, l.tpa || 0)}</td>
                <td className="num">{l.ftm ?? 0}</td><td className="num">{l.fta ?? 0}</td><td className="num">{fmtSlashPct(l.ftm || 0, l.fta || 0)}</td>
                <td className="num">{l.oreb ?? 0}</td><td className="num">{l.dreb ?? 0}</td><td className="num">{l.reb ?? 0}</td>
                <td className="num">{l.ast ?? 0}</td><td className="num">{l.stl ?? 0}</td><td className="num">{l.blk ?? 0}</td>
                <td className="num">{l.tov ?? 0}</td><td className="num">{l.pf ?? 0}</td>
                <td className="num" style={{ fontWeight: 700 }}>{l.pts ?? 0}</td>
                <td className="num text-gold">{fmtNum(calcGameScore(l), 1)}</td>
                <td className={`num ${(l.plusMinus || 0) > 0 ? 'text-win' : (l.plusMinus || 0) < 0 ? 'text-loss' : ''}`}>
                  {(l.plusMinus || 0) > 0 ? '+' : ''}{l.plusMinus ?? 0}
                </td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700, borderTop: '2px solid var(--border-subtle)', background: 'rgba(255,255,255,0.03)' }}>
              <td>Team Totals</td>
              <td className="num">{teamMin}</td>
              <td className="num">{myTot.fgm}</td><td className="num">{myTot.fga}</td><td className="num">{fmtSlashPct(myTot.fgm, myTot.fga)}</td>
              <td className="num">{myTot.tpm}</td><td className="num">{myTot.tpa}</td><td className="num">{fmtSlashPct(myTot.tpm, myTot.tpa)}</td>
              <td className="num">{myTot.ftm}</td><td className="num">{myTot.fta}</td><td className="num">{fmtSlashPct(myTot.ftm, myTot.fta)}</td>
              <td className="num">{myTot.oreb}</td><td className="num">{myTot.dreb}</td><td className="num">{myTot.reb}</td>
              <td className="num">{myTot.ast}</td><td className="num">{myTot.stl}</td><td className="num">{myTot.blk}</td>
              <td className="num">{myTot.tov}</td><td className="num">{myTot.pf}</td>
              <td className="num">{myTot.pts}</td>
              <td className="num">—</td><td className="num">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '16px 20px' }}>
          <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={onClose} title="Back">
              <ArrowLeft size={15} /> Back
            </button>
            <div className="row" style={{ gap: 10 }}>
              <TeamSwatch team={away} size="lg" />
              <div>
                <div className="eyebrow">{away?.city}</div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>{away?.name}</div>
              </div>
              <div className="font-display tabular" style={{ fontSize: 38, fontWeight: 800, marginLeft: 8, color: game.awayScore > game.homeScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
                {game.awayScore}
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>FINAL{game.ot ? ` / ${game.ot}OT` : ''}</div>
              <div className="text-muted" style={{ fontSize: 10.5, marginTop: 2 }}>
                {formatGameDate(game.seasonYear || league.seasonYear, game.day, true)} · {formatTipTime(game)}
              </div>
              {getGameHoliday(game) && (
                <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 6px', marginTop: 3 }}>{getGameHoliday(game)}</span>
              )}
            </div>
            <div className="row" style={{ gap: 10 }}>
              <div className="font-display tabular" style={{ fontSize: 38, fontWeight: 800, marginRight: 8, color: game.homeScore > game.awayScore ? 'var(--accent-gold)' : 'var(--text-primary)' }}>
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
          {(() => {
            const allLines = [
              ...Object.values(game.boxScore.home || {}).map(l => ({ l, team: home })),
              ...Object.values(game.boxScore.away || {}).map(l => ({ l, team: away })),
            ].filter(x => x.l && (x.l.min > 0.1 || x.l.pts > 0));
            const mvpEntry = allLines.find(x => x.l.playerId === game.mvpId)
              || allLines.sort((a, b) => calcGameScore(b.l) - calcGameScore(a.l))[0];
            if (!mvpEntry) return null;
            const rosterPlayer = league.players?.find(p => p.id === mvpEntry.l.playerId)
              || { id: mvpEntry.l.playerId, name: mvpEntry.l.name, jersey: mvpEntry.l.jersey ?? 0 };
            return (
              <div
                className="panel row-between row-wrap"
                style={{
                  padding: '8px 14px',
                  gap: 10,
                  borderLeft: `4px solid ${mvpEntry.team?.primary || '#e5a343'}`,
                  background: 'linear-gradient(90deg, rgba(229,163,67,0.10), rgba(16,22,34,0.65))',
                }}
              >
                <div className="row" style={{ gap: 10 }}>
                  <PlayerPortrait player={rosterPlayer} team={mvpEntry.team} size={48} showOvr rounded={10} />
                  <div>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="tag tag-gold" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                        <Award size={10} /> PLAYER OF THE GAME
                      </span>
                      <span className="font-mono text-muted" style={{ fontSize: 11 }}>{mvpEntry.team?.abbr}</span>
                    </div>
                    <div className="font-display" style={{ fontSize: 18, fontWeight: 800, marginTop: 1 }}>
                      {mvpEntry.l.name}
                    </div>
                  </div>
                </div>
                <div className="font-mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <strong className="text-gold">{mvpEntry.l.pts} PTS</strong> · {mvpEntry.l.reb} REB · {mvpEntry.l.ast} AST · {mvpEntry.l.fgm}-{mvpEntry.l.fga} FG
                </div>
              </div>
            );
          })()}
          {game.officiating?.members?.length > 0 && (
            <div className="panel panel-pad row-between row-wrap" style={{ gap: 8, padding: '10px 14px' }}>
              <div className="row-wrap" style={{ gap: 6, fontSize: 11.5 }}>
                <span className="eyebrow text-gold" style={{ marginRight: 2 }}>Crew:</span>
                {game.officiating.members.map(m => (
                  <span key={m.id} className={`tag ${m.id === game.officiating.chiefId ? 'tag-gold' : 'tag-info'}`} style={{ fontSize: 10.5 }}>
                    {m.id === game.officiating.chiefId ? 'Chief ' : ''}#{m.number} {m.name} ({m.grade || m.ovr})
                  </span>
                ))}
              </div>
              <div className="row-wrap" style={{ gap: 10, fontSize: 11.5 }}>
                <span>Acc <strong className="text-win">{game.officiating.totalChecks ? ((game.officiating.correctCalls / game.officiating.totalChecks) * 100).toFixed(1) : '—'}%</strong></span>
                <span className="text-muted">Missed {game.officiating.missedCalls} · Soft {game.officiating.phantomCalls}</span>
                {(game.officiating.challenges || 0) > 0 && (
                  <span>Chal <strong>{game.officiating.overturned || 0}/{game.officiating.challenges}</strong> OVT</span>
                )}
                <span>T <strong>{game.officiating.techsCalled}</strong>{game.officiating.ejections > 0 ? ` · EJ ${game.officiating.ejections}` : ''}</span>
                <HeatMeterButton heat={game.officiating.peakHeat} compact onClick={() => setShowHeat(true)} />
              </div>
            </div>
          )}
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

          <div className="row-between row-wrap" style={{ gap: 8 }}>
            <div className="seg-tabs">
              <button className={`seg-tab ${tab === 'away' ? 'active' : ''}`} onClick={() => setTab('away')}>{away?.name} Box</button>
              <button className={`seg-tab ${tab === 'home' ? 'active' : ''}`} onClick={() => setTab('home')}>{home?.name} Box</button>
              {game.shots?.length > 0 && <button className={`seg-tab ${tab === 'shots' ? 'active' : ''}`} onClick={() => setTab('shots')}>Shot Charts</button>}
              {game.pbp?.length > 0 && <button className={`seg-tab ${tab === 'pbp' ? 'active' : ''}`} onClick={() => setTab('pbp')}>Play-by-Play</button>}
            </div>
            {(tab === 'away' || tab === 'home') && (
              <div className="seg-tabs">
                <button className={`seg-tab ${boxType === 'basic' ? 'active' : ''}`} onClick={() => setBoxType('basic')}>Basic Box Score</button>
                <button className={`seg-tab ${boxType === 'advanced' ? 'active' : ''}`} onClick={() => setBoxType('advanced')}>Advanced Box Score</button>
              </div>
            )}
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
      {showHeat && (
        <RivalryHeatModal
          league={league}
          teamAId={game.homeId}
          teamBId={game.awayId}
          isPlayoff={game.type === 'playoff' || game.type === 'playin'}
          onClose={() => setShowHeat(false)}
        />
      )}
    </div>
  );
}

// Pregame Referee Crew Scouting Card ("Tight whistle · Quick with techs" + Coach Adjustment Advice)
export function PregameRefScoutingCard({ crew, compact = false }) {
  if (!crew?.members?.length) return null;
  const scout = buildCrewScoutingReport(crew);
  if (!scout) return null;

  return (
    <div
      className="panel panel-pad stack-sm"
      style={{
        padding: compact ? '8px 12px' : '11px 14px',
        background: 'rgba(255, 250, 240, 0.03)',
        borderColor: 'var(--border-subtle)',
        gap: 6,
      }}
    >
      <div className="row-between row-wrap" style={{ gap: 8 }}>
        <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
          <span className="eyebrow text-gold">Pregame Ref Scouting</span>
          {scout.tags.slice(0, 4).map((t, i) => (
            <span key={i} className={`tag ${t.cls}`} style={{ fontSize: 10, padding: '1px 6px' }}>{t.text}</span>
          ))}
        </div>
        <div className="row-wrap" style={{ gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
          {crew.members.map(m => (
            <span key={m.id} style={{ fontWeight: m.id === crew.chiefId ? 700 : 400, color: m.id === crew.chiefId ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
              {m.id === crew.chiefId ? 'Chief ' : ''}#{m.number} {m.name}{m.grade ? ` (${m.grade})` : ''}
            </span>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
        <strong style={{ color: 'var(--text-primary)' }}>Coach Intel:</strong> {scout.coachAdvice}
        <span className="text-muted" style={{ marginLeft: 8 }}>
          (Tight {crew.crewTightness} · Tech Tol {crew.crewTechThreshold} · Control {crew.crewGameControl})
        </span>
      </div>
    </div>
  );
}

// Clickable Heat Meter pill button
export function HeatMeterButton({ heat = 15, compact = false, labelPrefix = 'Heat', onClick }) {
  const tier = getHeatTier(heat);
  const h = Math.round(clamp(heat || 0, 0, 100));
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn btn-sm"
      title={`Click to inspect Rivalry & Heat Meter (${tier.label}: ${tier.desc})`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 4 : 6,
        padding: compact ? '2px 8px' : '5px 11px',
        fontSize: compact ? 11 : 12,
        borderColor: h >= 60 ? tier.color : 'var(--border-default)',
        background: h >= 80 ? 'rgba(227,93,86,0.16)' : h >= 60 ? 'rgba(249,115,22,0.14)' : h >= 40 ? 'rgba(229,163,67,0.12)' : 'rgba(255,255,255,0.04)',
        color: tier.color,
        fontWeight: 700,
      }}
    >
      <Flame size={compact ? 11 : 13} />
      <span>{labelPrefix} {h}</span>
      {!compact && <span style={{ opacity: 0.85, fontWeight: 600 }}>· {tier.label}</span>}
    </button>
  );
}

// Clickable Rivalry & Heat Meter Modal (Last 5-10 games + notable rivalry/fight/trade-return events)
export function RivalryHeatModal({ league, teamAId, teamBId, isPlayoff = false, liveSession = null, onClose }) {
  const intel = getMatchupHeatIntel(league, teamAId, teamBId, { isPlayoff, liveSession });
  useBackHandler(Boolean(intel), () => { onClose?.(); return true; }, 430);
  if (!intel) return null;

  const { teamA, teamB, label, rivalryRating, currentHeat, peakHeat, tier, reasons, returnees, events, recentGames } = intel;
  const h2hA = recentGames.filter(g => (g.homeId === teamA.id ? g.homeScore > g.awayScore : g.awayScore > g.homeScore)).length;
  const h2hB = recentGames.length - h2hA;

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1200 }}>
      <div className="modal-card wide" style={{ maxWidth: 760, maxHeight: '88dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '16px 20px' }}>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <Flame size={20} style={{ color: tier.color }} />
            <div>
              <div className="eyebrow" style={{ color: tier.color }}>Rivalry &amp; Heat Meter · {tier.label}</div>
              <div className="font-display" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.05 }}>
                {teamB.abbr} vs {teamA.abbr} — {label}
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        <div style={{ padding: '16px 22px 22px' }} className="stack-md">
          {/* Heat Meter Bar & Ladder */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between row-wrap" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 10 }}>
                <TeamSwatch team={teamB} />
                <span className="font-display" style={{ fontSize: 18, fontWeight: 800 }}>VS</span>
                <TeamSwatch team={teamA} />
                <span className="tag tag-info">Rivalry Rating {rivalryRating}/100</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="font-display tabular" style={{ fontSize: 28, fontWeight: 800, color: tier.color }}>
                  {currentHeat}
                </span>
                <span className="text-muted" style={{ fontSize: 12 }}>/ 100{liveSession ? ` (Peak ${peakHeat})` : ' Starting Heat'}</span>
              </div>
            </div>

            <div style={{ position: 'relative', height: 12, borderRadius: 99, background: 'var(--bg-input)', overflow: 'hidden' }}>
              <div style={{
                width: `${clamp(currentHeat, 0, 100)}%`,
                height: '100%',
                borderRadius: 99,
                background: 'linear-gradient(90deg, #35c47a 0%, #e5a343 45%, #f97316 70%, #e35d56 100%)',
                transition: 'width 0.3s ease',
              }} />
            </div>

            <div className="row-between" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              <span>0–39 Normal</span>
              <span>40–59 Chippy / Shoves</span>
              <span>60–79 Techs &amp; Flagrant 1</span>
              <span>80–100 Flagrant 2 / Scuffles / Fights</span>
            </div>

            {reasons.length > 0 && (
              <div className="row-wrap" style={{ gap: 6, marginTop: 4 }}>
                {reasons.map((r, i) => (
                  <span key={i} className="tag tag-gold" style={{ fontSize: 10.5 }}>{r}</span>
                ))}
              </div>
            )}
          </div>

          {/* Ex-Team Revenge Returnees */}
          {returnees.length > 0 && (
            <div className="panel panel-pad stack-sm">
              <div className="eyebrow text-gold">Ex-Team Revenge Matchups</div>
              <div className="row-wrap" style={{ gap: 8 }}>
                {returnees.map(rt => (
                  <span key={rt.player.id} className="tag tag-loss" style={{ fontSize: 11.5 }}>
                    {rt.player.name} ({rt.nowWith}, {rt.player.ovr} OVR) vs former team {rt.returningTo}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Notable Rivalry Storylines & History */}
          <div className="panel panel-pad stack-sm">
            <div className="eyebrow">Notable Events &amp; Storylines Driving the Heat</div>
            {events.length === 0 ? (
              <div className="text-muted" style={{ fontSize: 12.5 }}>
                No major flashpoints recorded between {teamB.name} and {teamA.name} yet — playoff battles, trades, chippy games, or fights will build their rivalry over time.
              </div>
            ) : (
              <div className="stack-sm" style={{ gap: 8 }}>
                {events.slice(0, 8).map((ev, i) => (
                  <div key={ev.id || i} className="row" style={{ gap: 10, alignItems: 'flex-start', fontSize: 12.5, paddingBottom: 6, borderBottom: '1px solid var(--border-subtle)' }}>
                    <span className={`tag ${ev.type === 'fight' ? 'tag-loss' : ev.type === 'trade' || ev.type === 'playoff' ? 'tag-gold' : 'tag-info'}`} style={{ fontSize: 9.5, flexShrink: 0, textTransform: 'uppercase' }}>
                      {ev.type || 'Note'}
                    </span>
                    <div style={{ flex: 1 }}>
                      <span className="text-muted" style={{ fontSize: 11, marginRight: 6 }}>{ev.year}{ev.day ? ` · Day ${ev.day}` : ''}:</span>
                      <span>{ev.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Last 10 Head-to-Head Meetings */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between">
              <div className="eyebrow">Last {Math.min(10, Math.max(5, recentGames.length))} Meetings</div>
              {recentGames.length > 0 && (
                <span className="text-secondary" style={{ fontSize: 11.5 }}>
                  Recent Series: <strong>{teamA.abbr} {h2hA}</strong> – <strong>{h2hB} {teamB.abbr}</strong>
                </span>
              )}
            </div>
            {recentGames.length === 0 ? (
              <div className="text-muted" style={{ fontSize: 12.5 }}>
                No completed games between {teamB.abbr} and {teamA.abbr} in this franchise yet — results will log here automatically as the season unfolds.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Season</th>
                      <th>Matchup</th>
                      <th className="num">Score</th>
                      <th className="num">Peak Heat</th>
                      <th className="num">Techs</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentGames.slice(0, 10).map((g, idx) => {
                      const awayWon = g.awayScore > g.homeScore;
                      return (
                        <tr key={g.id || idx}>
                          <td className="tabular text-muted" style={{ fontSize: 11.5 }}>{g.season} · D{g.day}</td>
                          <td style={{ fontSize: 12.5 }}>
                            <strong style={{ color: awayWon ? 'var(--accent-gold)' : 'var(--text-primary)' }}>{g.awayId}</strong>
                            {' @ '}
                            <strong style={{ color: !awayWon ? 'var(--accent-gold)' : 'var(--text-primary)' }}>{g.homeId}</strong>
                          </td>
                          <td className="num tabular" style={{ fontWeight: 700 }}>
                            {g.awayScore}–{g.homeScore}{g.ot ? ` (${g.ot}OT)` : ''}
                          </td>
                          <td className="num tabular" style={{ color: (g.peakHeat || 0) >= 70 ? 'var(--accent-loss)' : (g.peakHeat || 0) >= 45 ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
                            {g.peakHeat || '—'}
                          </td>
                          <td className="num tabular">{g.techs ?? 0}</td>
                          <td>
                            {g.tag && (
                              <span className={`tag ${g.tag === 'FIGHT' || g.tag === 'SCUFFLE' ? 'tag-loss' : 'tag-gold'}`} style={{ fontSize: 9.5 }}>
                                {g.tag}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
