import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Sliders, Activity, Zap, RefreshCw } from 'lucide-react';
import { COURT_DIMS } from '../game/constants.js';
import {
  PHYSICS_TUNING_GROUPS,
  loadBallPhysicsConfig,
  saveBallPhysicsConfig,
  resetBallPhysicsConfig,
} from '../game/ballPhysicsConfig.js';
import {
  applyBallContact,
  computeNaturalBallSpin,
  computePlayerReactionDelay,
  decomposeBallSpin,
  ensureBallPhysicsState,
  predictLooseBallSpot,
  simulateBallTrajectoryPreview,
  stepLooseBallPhysics,
} from '../game/ballPhysics.js';
import { useBackHandler } from '../game/backNavigation.js';

const L = COURT_DIMS.LENGTH;
const W = COURT_DIMS.WIDTH;

const PRESETS = {
  soft: {
    id: 'soft',
    label: 'Soft (Fingertip)',
    contactType: 'light_fingertip',
    desc: 'Light fingertip graze on a crisp pass — nudges slightly off path, trims speed, adds fingertip spin.',
    startX: 54, startY: 20, startZ: 4.1,
    contactX: 66, contactY: 23,
    inSpeed: 31, inAngleDeg: 14, inVz: 1.5,
    handAngleDeg: 78, handSpeed: 5.5,
    hitOffset: 0.72, backspin: 10, sidespin: 0,
    isRimTest: false,
  },
  medium: {
    id: 'medium',
    label: 'Medium (Lane Tip)',
    contactType: 'medium_deflection',
    desc: 'Active passing-lane palm tip — blends incoming speed, contact angle, and hand sweep.',
    startX: 54, startY: 22, startZ: 4.0,
    contactX: 66, contactY: 24,
    inSpeed: 28, inAngleDeg: 10, inVz: 1.8,
    handAngleDeg: 62, handSpeed: 12.5,
    hitOffset: 0.45, backspin: 10, sidespin: 0,
    isRimTest: false,
  },
  hard: {
    id: 'hard',
    label: 'Hard (Swipe)',
    contactType: 'hard_swipe',
    desc: 'Aggressive swipe / block — drives the ball mostly in the direction and speed of the hand swing.',
    startX: 56, startY: 25, startZ: 4.2,
    contactX: 66, contactY: 25,
    inSpeed: 22, inAngleDeg: 0, inVz: 2.0,
    handAngleDeg: 112, handSpeed: 22.0,
    hitOffset: 0.35, backspin: 8, sidespin: 0,
    isRimTest: false,
  },
  body: {
    id: 'body',
    label: 'Still Leg / Body',
    contactType: 'still_body',
    desc: 'Pass striking a stationary defender’s leg/torso — rebounds at a believable angle and loses speed.',
    startX: 54, startY: 18, startZ: 2.2,
    contactX: 66, contactY: 24,
    inSpeed: 27, inAngleDeg: 26, inVz: -1.5,
    handAngleDeg: 155, handSpeed: 0,
    hitOffset: 0.25, backspin: 8, sidespin: 0,
    isRimTest: false,
  },
  rim: {
    id: 'rim',
    label: 'Rim / Glass Spin',
    contactType: 'rim_spin',
    desc: 'Shot with tunable backspin & sidespin hitting the rim & glass, then bouncing/rolling on the floor.',
    startX: 70, startY: 17, startZ: 7.4,
    contactX: 88.0, contactY: 24.7,
    inSpeed: 22, inAngleDeg: 21, inVz: -11.5,
    handAngleDeg: 180, handSpeed: 0,
    hitOffset: 0, backspin: 24, sidespin: 10,
    isRimTest: true,
  },
};

function makePracticeAgents() {
  return [
    {
      id: 'elite',
      name: 'Elite IQ (95)',
      side: 'away',
      color: '#35c47a',
      x: 73, y: 15, vx: 0, vy: 0, facing: Math.PI * 0.65,
      player: { attrs: { defIQ: 95, offIQ: 92, hustle: 95, steal: 90, speed: 88 } },
    },
    {
      id: 'avg',
      name: 'Avg Wing (74)',
      side: 'home',
      color: '#4ea5d9',
      x: 75, y: 34, vx: 0, vy: 0, facing: -Math.PI * 0.65,
      player: { attrs: { defIQ: 74, offIQ: 74, hustle: 72, steal: 70, speed: 78 } },
    },
    {
      id: 'slow',
      name: 'Back Turned (56)',
      side: 'home',
      color: '#f97316',
      x: 61, y: 35, vx: 0, vy: 0, facing: Math.PI * 0.48, // facing away!
      player: { attrs: { defIQ: 56, offIQ: 58, hustle: 55, steal: 52, speed: 68 } },
    },
  ];
}

function buildScenarioBall(params, cfg, deterministic = true) {
  const inRad = (params.inAngleDeg * Math.PI) / 180;
  const inVx = Math.cos(inRad) * params.inSpeed;
  const inVy = Math.sin(inRad) * params.inSpeed;
  const spin = computeNaturalBallSpin(inVx, inVy, params.backspin, params.sidespin);

  const ball = ensureBallPhysicsState({
    x: params.contactX,
    y: params.contactY,
    z: params.isRimTest ? 10.25 : params.startZ,
    vx: inVx,
    vy: inVy,
    vz: params.inVz,
    wx: spin.wx,
    wy: spin.wy,
    wz: spin.wz,
    lastTouchedSide: 'home',
    lastTouchedBy: 'passer',
    lastTouchName: 'Passer',
  });

  let contactSummary = null;
  if (!params.isRimTest) {
    const handRad = (params.handAngleDeg * Math.PI) / 180;
    const hx = Math.cos(handRad) * params.handSpeed;
    const hy = Math.sin(handRad) * params.handSpeed;
    // Contact normal points from hand/body toward ball (opposite incoming angle blended with hand angle)
    const nAng = params.contactType === 'still_body'
      ? handRad
      : (params.handSpeed > 0.5 ? handRad : inRad + Math.PI);
    contactSummary = applyBallContact(ball, {
      type: params.contactType,
      nx: Math.cos(nAng),
      ny: Math.sin(nAng),
      nz: params.contactType === 'still_body' ? 0.18 : 0.15,
      hx, hy,
      hz: params.contactType === 'hard_swipe' ? -1.8 : params.contactType === 'still_body' ? 0 : 1.8,
      hitOffset: params.hitOffset,
      verticalOffset: params.contactType === 'hard_swipe' ? 0.2 : -0.1,
      side: 'away',
      playerId: 'defender',
      playerName: params.contactType === 'still_body' ? 'Defender (Leg/Body)' : 'Defender',
      deterministic,
    }, cfg);
  } else {
    contactSummary = {
      inSpeed: Math.hypot(inVx, inVy, params.inVz),
      outSpeed: Math.hypot(ball.vx, ball.vy, ball.vz),
      deflectionDeg: 0,
      spin: decomposeBallSpin(ball),
    };
  }

  return { ball, contactSummary };
}

export default function DeflectionPracticeView({ onClose }) {
  useBackHandler(true, () => { onClose?.(); return true; }, 250);

  const [cfg, setCfg] = useState(() => loadBallPhysicsConfig());
  const [presetId, setPresetId] = useState('soft');
  const [params, setParams] = useState(() => ({ ...PRESETS.soft }));
  const [timeScale, setTimeScale] = useState(0.5); // 0.25 | 0.5 | 1.0
  const [runNonce, setRunNonce] = useState(1);

  const courtCanvasRef = useRef(null);
  const sideCanvasRef = useRef(null);

  // Deterministic preview trajectory for crisp path visualization & telemetry
  const preview = useMemo(() => {
    const { ball, contactSummary } = buildScenarioBall(params, cfg, true);
    const sim = simulateBallTrajectoryPreview(ball, 3.4, 1 / 60, cfg);
    const floorBounces = sim.events.filter(e => e.kind === 'floor');
    const hoopHits = sim.events.filter(e => e.kind === 'rim' || e.kind === 'backboard');
    return { ball, contactSummary, sim, floorBounces, hoopHits };
  }, [params, cfg]);

  const selectPreset = (id) => {
    const p = PRESETS[id];
    if (!p) return;
    setPresetId(id);
    setParams({ ...p });
    setRunNonce(n => n + 1);
  };

  const updateCfg = (key, value) => {
    const next = saveBallPhysicsConfig({ [key]: value });
    setCfg(next);
  };

  const handleResetCfg = () => {
    const next = resetBallPhysicsConfig();
    setCfg(next);
    setRunNonce(n => n + 1);
  };

  // Live animated playback on both canvases (top-down court + side elevation!)
  useEffect(() => {
    const cCanvas = courtCanvasRef.current;
    const sCanvas = sideCanvasRef.current;
    if (!cCanvas || !sCanvas) return undefined;
    const cCtx = cCanvas.getContext('2d');
    const sCtx = sCanvas.getContext('2d');

    const { ball: startBall } = buildScenarioBall(params, cfg, false);
    const liveBall = ensureBallPhysicsState({ ...startBall, touchHistory: [...(startBall.touchHistory || [])] });
    const agents = makePracticeAgents().map(a => ({
      ...a,
      reactDelay: computePlayerReactionDelay(a.player, a, liveBall, cfg),
      reactLeft: computePlayerReactionDelay(a.player, a, liveBall, cfg),
    }));

    // Approach phase (0.38s) showing incoming pass/shot arriving at the contact point before impact!
    const approachDur = 0.38;
    let phase = 'approach'; // 'approach' | 'flight' | 'done'
    let elapsed = 0;
    let simTime = 0;
    const liveTrail = [];
    const liveBounces = [];
    let rafId = null;
    let lastTs = performance.now();

    // Map half-court world coords x in [46..94], y in [0..50] to top-down canvas
    const xMin = 46, xMax = L;
    const toCX = (x) => ((x - xMin) / (xMax - xMin)) * (cCanvas.width - 36) + 18;
    const toCY = (y) => (y / W) * (cCanvas.height - 32) + 16;

    // Map side elevation x in [46..94], z in [0..15]
    const toSX = (x) => ((x - xMin) / (xMax - xMin)) * (sCanvas.width - 40) + 20;
    const toSZ = (z) => sCanvas.height - 18 - (z / 15) * (sCanvas.height - 32);

    const drawFrame = () => {
      // ---------- 1. TOP-DOWN COURT CANVAS ----------
      cCtx.clearRect(0, 0, cCanvas.width, cCanvas.height);
      cCtx.fillStyle = '#151922';
      cCtx.fillRect(0, 0, cCanvas.width, cCanvas.height);

      // Hardwood floor
      const cx0 = toCX(47), cy0 = toCY(0), cw = toCX(L) - cx0, ch = toCY(W) - cy0;
      cCtx.fillStyle = '#2a2117';
      cCtx.fillRect(cx0, cy0, cw, ch);

      // Court boundary lines
      cCtx.strokeStyle = 'rgba(229,163,67,0.55)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(cx0, cy0, cw, ch);

      // Paint / Key (right side: x 75..94, y 17..33)
      cCtx.fillStyle = 'rgba(229,163,67,0.09)';
      cCtx.fillRect(toCX(L - 19), toCY(17), toCX(L) - toCX(L - 19), toCY(33) - toCY(17));
      cCtx.strokeStyle = 'rgba(243,241,237,0.35)';
      cCtx.lineWidth = 1.4;
      cCtx.strokeRect(toCX(L - 19), toCY(17), toCX(L) - toCX(L - 19), toCY(33) - toCY(17));

      // 3-point arc
      cCtx.beginPath();
      cCtx.arc(toCX(COURT_DIMS.HOOP_X_RIGHT), toCY(COURT_DIMS.HOOP_Y), (23.75 / (xMax - xMin)) * (cCanvas.width - 36), Math.PI * 0.56, Math.PI * 1.44);
      cCtx.strokeStyle = 'rgba(243,241,237,0.28)';
      cCtx.stroke();

      // Backboard & Rim
      const bbX = toCX(COURT_DIMS.HOOP_X_RIGHT + (cfg.backboardDepth ?? 1.25));
      cCtx.strokeStyle = '#93c5fd';
      cCtx.lineWidth = 3;
      cCtx.beginPath();
      cCtx.moveTo(bbX, toCY(COURT_DIMS.HOOP_Y - 3));
      cCtx.lineTo(bbX, toCY(COURT_DIMS.HOOP_Y + 3));
      cCtx.stroke();
      cCtx.strokeStyle = '#f97316';
      cCtx.lineWidth = 2.2;
      cCtx.beginPath();
      cCtx.arc(toCX(COURT_DIMS.HOOP_X_RIGHT), toCY(COURT_DIMS.HOOP_Y), 8, 0, Math.PI * 2);
      cCtx.stroke();

      // Incoming path (dashed cyan)
      cCtx.save();
      cCtx.setLineDash([6, 5]);
      cCtx.strokeStyle = '#38bdf8';
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(toCX(params.startX), toCY(params.startY));
      cCtx.lineTo(toCX(params.contactX), toCY(params.contactY));
      cCtx.stroke();
      cCtx.restore();

      // Defender contact & hand-velocity vector arrow (gold)
      if (!params.isRimTest) {
        const px = toCX(params.contactX);
        const py = toCY(params.contactY);
        cCtx.fillStyle = 'rgba(229,163,67,0.25)';
        cCtx.beginPath();
        cCtx.arc(px, py, 12, 0, Math.PI * 2);
        cCtx.fill();

        if (params.handSpeed > 0.5) {
          const hr = (params.handAngleDeg * Math.PI) / 180;
          const len = Math.min(58, 16 + params.handSpeed * 1.9);
          const ax = px + Math.cos(hr) * len;
          const ay = py + Math.sin(hr) * len;
          cCtx.strokeStyle = '#e5a343';
          cCtx.lineWidth = 2.6;
          cCtx.beginPath();
          cCtx.moveTo(px, py);
          cCtx.lineTo(ax, ay);
          cCtx.stroke();
          // Arrowhead
          cCtx.fillStyle = '#e5a343';
          cCtx.beginPath();
          cCtx.arc(ax, ay, 3.5, 0, Math.PI * 2);
          cCtx.fill();
        }
      }

      // Predicted trajectory guide (subtle translucent curve)
      if (preview.sim.points.length > 1) {
        cCtx.strokeStyle = 'rgba(249,115,22,0.38)';
        cCtx.lineWidth = 2.5;
        cCtx.beginPath();
        preview.sim.points.forEach((pt, idx) => {
          const x = toCX(pt.x), y = toCY(pt.y);
          if (idx === 0) cCtx.moveTo(x, y);
          else cCtx.lineTo(x, y);
        });
        cCtx.stroke();
      }

      // Live animated trail (bright speed-colored path)
      for (let i = 1; i < liveTrail.length; i++) {
        const a = liveTrail[i - 1], b = liveTrail[i];
        const spdRatio = Math.min(1, b.speed / 28);
        cCtx.strokeStyle = spdRatio > 0.65 ? '#ef4444' : spdRatio > 0.35 ? '#f59e0b' : '#35c47a';
        cCtx.lineWidth = 3.2;
        cCtx.beginPath();
        cCtx.moveTo(toCX(a.x), toCY(a.y));
        cCtx.lineTo(toCX(b.x), toCY(b.y));
        cCtx.stroke();
      }

      // Predicted bounce markers (B1, B2, B3...)
      preview.floorBounces.slice(0, 6).forEach((ev, idx) => {
        const bx = toCX(ev.x), by = toCY(ev.y);
        cCtx.strokeStyle = 'rgba(255,255,255,0.65)';
        cCtx.lineWidth = 1.4;
        cCtx.beginPath();
        cCtx.arc(bx, by, 7, 0, Math.PI * 2);
        cCtx.stroke();
        cCtx.fillStyle = '#fff';
        cCtx.font = '700 9px monospace';
        cCtx.textAlign = 'center';
        cCtx.fillText(`B${idx + 1}`, bx, by - 10);
      });

      // OOB marker if ball crosses sideline/baseline
      if (preview.sim.oob) {
        const ox = toCX(Math.max(47, Math.min(L, preview.sim.oob.x)));
        const oy = toCY(Math.max(0, Math.min(W, preview.sim.oob.y)));
        cCtx.fillStyle = '#e35d56';
        cCtx.beginPath();
        cCtx.arc(ox, oy, 6, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.font = '700 10px monospace';
        cCtx.textAlign = 'center';
        cCtx.fillText('OOB', ox, oy - 10);
      }

      // Live reacting players with visible reaction-delay rings!
      for (const ag of agents) {
        const ax = toCX(ag.x), ay = toCY(ag.y);
        const reacting = phase === 'flight' && ag.reactLeft > 0;
        cCtx.fillStyle = ag.color;
        cCtx.beginPath();
        cCtx.arc(ax, ay, 8.5, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.strokeStyle = reacting ? '#e5b84b' : '#ffffff';
        cCtx.lineWidth = reacting ? 2.6 : 1.5;
        cCtx.stroke();

        // Facing tick
        cCtx.strokeStyle = '#fff';
        cCtx.lineWidth = 2;
        cCtx.beginPath();
        cCtx.moveTo(ax, ay);
        cCtx.lineTo(ax + Math.cos(ag.facing) * 12, ay + Math.sin(ag.facing) * 12);
        cCtx.stroke();

        cCtx.fillStyle = '#e2e8f0';
        cCtx.font = '700 9.5px system-ui, sans-serif';
        cCtx.textAlign = 'center';
        const tag = reacting
          ? `Reacting ${Math.round(ag.reactLeft * 1000)}ms`
          : phase === 'approach'
            ? `${ag.name} (${Math.round(ag.reactDelay * 1000)}ms)`
            : `${ag.name} · GO`;
        cCtx.fillText(tag, ax, ay + 20);
      }

      // Animated Basketball (scaled slightly by height z + spinning seam line!)
      let drawX = liveBall.x, drawY = liveBall.y, drawZ = liveBall.z;
      if (phase === 'approach') {
        const u = Math.min(1, elapsed / approachDur);
        drawX = params.startX + (params.contactX - params.startX) * u;
        drawY = params.startY + (params.contactY - params.startY) * u;
        drawZ = params.startZ + ((params.isRimTest ? 10.25 : params.startZ) - params.startZ) * u + Math.sin(u * Math.PI) * (params.isRimTest ? 4.2 : 0.7);
      }
      const bx = toCX(drawX), by = toCY(drawY);
      // Floor shadow
      cCtx.fillStyle = 'rgba(0,0,0,0.42)';
      cCtx.beginPath();
      cCtx.ellipse(bx, by + 4, 6 + Math.min(4, drawZ * 0.25), 3.2, 0, 0, Math.PI * 2);
      cCtx.fill();
      // Ball
      const ballR = 6.2 + Math.min(5, drawZ * 0.35);
      cCtx.fillStyle = '#ea580c';
      cCtx.beginPath();
      cCtx.arc(bx, by - drawZ * 1.4, ballR, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.strokeStyle = '#1c1917';
      cCtx.lineWidth = 1.4;
      cCtx.stroke();
      // Spin seam
      const sa = liveBall.spinAngle || 0;
      cCtx.beginPath();
      cCtx.moveTo(bx + Math.cos(sa) * ballR, by - drawZ * 1.4 + Math.sin(sa) * ballR);
      cCtx.lineTo(bx - Math.cos(sa) * ballR, by - drawZ * 1.4 - Math.sin(sa) * ballR);
      cCtx.stroke();

      // ---------- 2. SIDE ELEVATION BOUNCE-ARC CANVAS ----------
      sCtx.clearRect(0, 0, sCanvas.width, sCanvas.height);
      sCtx.fillStyle = '#12161f';
      sCtx.fillRect(0, 0, sCanvas.width, sCanvas.height);

      // Floor line & 10ft rim height guide
      sCtx.strokeStyle = 'rgba(229,163,67,0.5)';
      sCtx.lineWidth = 1.8;
      sCtx.beginPath();
      sCtx.moveTo(16, toSZ(0));
      sCtx.lineTo(sCanvas.width - 16, toSZ(0));
      sCtx.stroke();

      sCtx.save();
      sCtx.setLineDash([4, 4]);
      sCtx.strokeStyle = 'rgba(255,255,255,0.16)';
      sCtx.lineWidth = 1;
      sCtx.beginPath();
      sCtx.moveTo(16, toSZ(10));
      sCtx.lineTo(sCanvas.width - 16, toSZ(10));
      sCtx.stroke();
      sCtx.restore();

      sCtx.fillStyle = 'rgba(226,232,240,0.55)';
      sCtx.font = '600 9px monospace';
      sCtx.fillText('10ft Rim', 20, toSZ(10) - 4);
      sCtx.fillText('Hardwood Floor (0ft)', 20, toSZ(0) - 4);

      // Side backboard & rim
      const sBbX = toSX(COURT_DIMS.HOOP_X_RIGHT + (cfg.backboardDepth ?? 1.25));
      sCtx.strokeStyle = '#93c5fd';
      sCtx.lineWidth = 3;
      sCtx.beginPath();
      sCtx.moveTo(sBbX, toSZ(cfg.backboardBottomZ ?? 9.5));
      sCtx.lineTo(sBbX, toSZ(cfg.backboardTopZ ?? 13.0));
      sCtx.stroke();
      sCtx.strokeStyle = '#f97316';
      sCtx.lineWidth = 2.6;
      sCtx.beginPath();
      sCtx.moveTo(toSX(COURT_DIMS.HOOP_X_RIGHT - 0.75), toSZ(10));
      sCtx.lineTo(toSX(COURT_DIMS.HOOP_X_RIGHT + 0.75), toSZ(10));
      sCtx.stroke();

      // Side predicted arc
      if (preview.sim.points.length > 1) {
        sCtx.strokeStyle = 'rgba(249,115,22,0.42)';
        sCtx.lineWidth = 2;
        sCtx.beginPath();
        preview.sim.points.forEach((pt, idx) => {
          const sx = toSX(pt.x), sz = toSZ(pt.z);
          if (idx === 0) sCtx.moveTo(sx, sz);
          else sCtx.lineTo(sx, sz);
        });
        sCtx.stroke();
      }

      // Live side trail
      if (liveTrail.length > 1) {
        sCtx.strokeStyle = '#fb923c';
        sCtx.lineWidth = 2.6;
        sCtx.beginPath();
        liveTrail.forEach((pt, idx) => {
          const sx = toSX(pt.x), sz = toSZ(pt.z);
          if (idx === 0) sCtx.moveTo(sx, sz);
          else sCtx.lineTo(sx, sz);
        });
        sCtx.stroke();
      }

      // Ball dot on side elevation
      sCtx.fillStyle = '#ea580c';
      sCtx.beginPath();
      sCtx.arc(toSX(drawX), toSZ(drawZ), 5.5, 0, Math.PI * 2);
      sCtx.fill();
      sCtx.strokeStyle = '#fff';
      sCtx.lineWidth = 1.2;
      sCtx.stroke();
    };

    const tick = (now) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const dt = rawDt * timeScale;

      if (phase === 'approach') {
        elapsed += dt;
        if (elapsed >= approachDur) {
          phase = 'flight';
          liveTrail.push({ x: liveBall.x, y: liveBall.y, z: liveBall.z, speed: Math.hypot(liveBall.vx, liveBall.vy, liveBall.vz) });
        }
      } else if (phase === 'flight') {
        const evts = stepLooseBallPhysics(liveBall, dt, cfg);
        simTime += dt;
        for (const ev of evts) {
          if (ev.kind === 'floor') liveBounces.push(ev);
        }
        const spd = Math.hypot(liveBall.vx, liveBall.vy, liveBall.vz);
        liveTrail.push({ x: liveBall.x, y: liveBall.y, z: liveBall.z, speed: spd });
        if (liveTrail.length > 260) liveTrail.shift();

        // Update practice AI players with real reaction delays!
        for (const ag of agents) {
          if (ag.reactLeft > 0) {
            ag.reactLeft = Math.max(0, ag.reactLeft - dt);
          } else {
            const spot = predictLooseBallSpot(liveBall, cfg.reactionPredictSec ?? 0.2, cfg);
            const dx = spot.x - ag.x;
            const dy = spot.y - ag.y;
            const d = Math.hypot(dx, dy);
            if (d > 1.2) {
              const ang = Math.atan2(dy, dx);
              const maxS = 14 + ((ag.player.attrs.speed || 75) / 100) * 6;
              ag.vx += (Math.cos(ang) * maxS - ag.vx) * Math.min(1, 7 * dt);
              ag.vy += (Math.sin(ang) * maxS - ag.vy) * Math.min(1, 7 * dt);
              ag.x += ag.vx * dt;
              ag.y += ag.vy * dt;
              ag.facing = ang;
            }
          }
        }

        const out = liveBall.x < 0.25 || liveBall.x > L - 0.25 || liveBall.y < 0.25 || liveBall.y > W - 0.25;
        if (out || simTime > 3.6 || (liveBall.z <= (cfg.ballRadius ?? 0.395) + 0.02 && spd < 0.12)) {
          phase = 'done';
        }
      }

      drawFrame();
      if (phase !== 'done') {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [params, cfg, timeScale, runNonce, preview]);

  const cs = preview.contactSummary;
  const oobInfo = preview.sim.oob;

  return (
    <div style={{ minHeight: '100vh', background: '#0c0f15', color: 'var(--text-primary)', padding: '14px 16px 28px' }}>
      <div className="stack-md" style={{ maxWidth: 1220, margin: '0 auto' }}>
        {/* Header */}
        <div className="row-between row-wrap" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <button className="btn btn-sm" onClick={onClose}>
              <ArrowLeft size={14} /> Back
            </button>
            <div>
              <h1 className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>
                DEFLECTION &amp; BALL PHYSICS PRACTICE LAB
              </h1>
              <div className="text-secondary" style={{ fontSize: 12 }}>
                Test Soft, Medium, Hard, Still Leg/Body, and Rim/Glass Spin physics — all bounce, friction, and spin sliders save directly to live 5v5 games.
              </div>
            </div>
          </div>
          <div className="row-wrap" style={{ gap: 8 }}>
            <div className="seg-tabs">
              {[0.25, 0.5, 1.0].map(sp => (
                <button
                  key={sp}
                  type="button"
                  className={`seg-tab ${timeScale === sp ? 'active' : ''}`}
                  onClick={() => setTimeScale(sp)}
                >
                  {sp}× Speed
                </button>
              ))}
            </div>
            <button className="btn btn-sm btn-primary" onClick={() => setRunNonce(n => n + 1)}>
              <Play size={13} /> Replay Shot / Tip
            </button>
          </div>
        </div>

        {/* Preset Scenario Buttons */}
        <div className="panel panel-pad stack-sm">
          <div className="row-between row-wrap" style={{ gap: 8 }}>
            <div className="seg-tabs" style={{ flexWrap: 'wrap' }}>
              {Object.values(PRESETS).map(pr => (
                <button
                  key={pr.id}
                  type="button"
                  className={`seg-tab ${presetId === pr.id ? 'active' : ''}`}
                  onClick={() => selectPreset(pr.id)}
                >
                  {pr.label}
                </button>
              ))}
            </div>
            <span className="text-secondary" style={{ fontSize: 12 }}>{PRESETS[presetId]?.desc}</span>
          </div>

          {/* Live Physics Readout Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 8 }}>
            <div className="panel" style={{ padding: '7px 10px' }}>
              <div className="eyebrow" style={{ fontSize: 9.5 }}>Speed (In → Out)</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent-gold)' }}>
                {cs ? `${cs.inSpeed.toFixed(1)} → ${cs.outSpeed.toFixed(1)} ft/s` : '—'}
              </div>
            </div>
            <div className="panel" style={{ padding: '7px 10px' }}>
              <div className="eyebrow" style={{ fontSize: 9.5 }}>Deflection Angle</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 700 }}>
                {cs ? `${cs.deflectionDeg}°` : '0°'}
              </div>
            </div>
            <div className="panel" style={{ padding: '7px 10px' }}>
              <div className="eyebrow" style={{ fontSize: 9.5 }}>Spin (Back / Side)</div>
              <div className="font-mono" style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8' }}>
                {cs ? `${cs.spin.backspin} / ${cs.spin.sidespin} rad/s` : '—'}
              </div>
            </div>
            <div className="panel" style={{ padding: '7px 10px' }}>
              <div className="eyebrow" style={{ fontSize: 9.5 }}>Bounces / Rim Hits</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 700, color: '#35c47a' }}>
                {preview.floorBounces.length} floor · {preview.hoopHits.length} rim/glass
              </div>
            </div>
            <div className="panel" style={{ padding: '7px 10px' }}>
              <div className="eyebrow" style={{ fontSize: 9.5 }}>Out-of-Bounds Ruling</div>
              <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 700, color: oobInfo ? '#e35d56' : '#35c47a' }}>
                {oobInfo
                  ? `OOB off ${oobInfo.lastTouchName || oobInfo.lastTouchedSide} → ${oobInfo.lastTouchedSide === 'away' ? 'OFFENSE' : 'DEFENSE'} ball`
                  : 'Stays In Bounds'}
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Layout: Canvases + Shot/Contact Sliders */}
        <div className="grid-2" style={{ gap: 14, alignItems: 'start' }}>
          {/* LEFT: Dual Path Canvases */}
          <div className="stack-sm">
            <div className="panel panel-pad stack-sm">
              <div className="row-between">
                <div className="eyebrow"><Activity size={12} style={{ verticalAlign: -2 }} /> Top-Down Path, Spin Curve &amp; AI Reaction Delays</div>
                <span className="text-muted" style={{ fontSize: 10.5 }}>Blue = incoming · Gold = hand swing · Red→Green = deflected</span>
              </div>
              <canvas
                ref={courtCanvasRef}
                width={580}
                height={360}
                style={{ width: '100%', height: 'auto', borderRadius: 8, border: '1px solid var(--border-subtle)', display: 'block' }}
              />
            </div>

            <div className="panel panel-pad stack-sm">
              <div className="row-between">
                <div className="eyebrow">Side Elevation · Natural Bounce Height Decay &amp; Rim Arc</div>
                <span className="text-muted" style={{ fontSize: 10.5 }}>
                  {preview.floorBounces.slice(0, 3).map((b, i) => `B${i + 1}: ${b.speed.toFixed(1)}ft/s`).join(' · ') || 'No floor bounce yet'}
                </span>
              </div>
              <canvas
                ref={sideCanvasRef}
                width={580}
                height={150}
                style={{ width: '100%', height: 'auto', borderRadius: 8, border: '1px solid var(--border-subtle)', display: 'block' }}
              />
            </div>
          </div>

          {/* RIGHT: Incoming & Contact Controls */}
          <div className="panel panel-pad stack-sm">
            <div className="row-between">
              <div className="eyebrow"><Zap size={12} style={{ verticalAlign: -2 }} /> Test Input Controls (Incoming Ball &amp; Hand Contact)</div>
              <button className="btn btn-sm btn-ghost" onClick={() => selectPreset(presetId)}>
                <RefreshCw size={12} /> Reset Preset
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {[
                { key: 'inSpeed', label: 'Incoming Ball Speed', min: 6, max: 45, step: 1, fmt: v => `${v} ft/s` },
                { key: 'inAngleDeg', label: 'Incoming Direction', min: -60, max: 60, step: 2, fmt: v => `${v}°` },
                { key: 'handAngleDeg', label: 'Hand / Body Angle', min: -180, max: 180, step: 5, fmt: v => `${v}°` },
                { key: 'handSpeed', label: 'Hand Swing Speed', min: 0, max: 30, step: 0.5, fmt: v => `${v} ft/s` },
                { key: 'hitOffset', label: 'Off-Center Hit (Sidespin)', min: -1, max: 1, step: 0.05, fmt: v => v.toFixed(2) },
                { key: 'backspin', label: 'Initial Backspin / Topspin', min: -28, max: 28, step: 1, fmt: v => `${v > 0 ? '+' : ''}${v} rad/s` },
                { key: 'sidespin', label: 'Initial Sidespin', min: -28, max: 28, step: 1, fmt: v => `${v > 0 ? '+' : ''}${v} rad/s` },
                { key: 'inVz', label: 'Incoming Vertical Velocity', min: -16, max: 12, step: 0.5, fmt: v => `${v} ft/s` },
              ].map(ctrl => (
                <label key={ctrl.key} className="stack-sm" style={{ gap: 3, fontSize: 11.5 }}>
                  <div className="row-between">
                    <span className="text-secondary">{ctrl.label}</span>
                    <span className="font-mono" style={{ color: 'var(--accent-gold)', fontWeight: 700 }}>{ctrl.fmt(params[ctrl.key])}</span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={params[ctrl.key]}
                    onChange={e => setParams(prev => ({ ...prev, [ctrl.key]: Number(e.target.value) }))}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* ALL Bounce, Friction, Spin & Reaction Settings in ONE Place */}
        <div className="panel panel-pad stack-md">
          <div className="row-between row-wrap" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <Sliders size={15} className="text-gold" />
              <div>
                <div className="panel-title">Global Bounce, Friction &amp; Spin Settings</div>
                <div className="text-muted" style={{ fontSize: 11.5 }}>
                  Stored in one place ([ballPhysicsConfig.js]) — changes update both this Practice Lab and live 5v5 gameplay immediately.
                </div>
              </div>
            </div>
            <button className="btn btn-sm" onClick={handleResetCfg}>
              <RotateCcw size={13} /> Reset Defaults
            </button>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            {PHYSICS_TUNING_GROUPS.map(grp => (
              <div key={grp.id} className="panel panel-pad stack-sm" style={{ background: 'rgba(255,255,255,0.025)' }}>
                <div className="eyebrow text-gold">{grp.title}</div>
                {grp.items.map(item => (
                  <label key={item.key} className="stack-sm" style={{ gap: 3, fontSize: 11.5 }}>
                    <div className="row-between">
                      <span className="text-secondary">{item.label}</span>
                      <span className="font-mono" style={{ fontWeight: 700 }}>{item.fmt(cfg[item.key])}</span>
                    </div>
                    <input
                      type="range"
                      min={item.min}
                      max={item.max}
                      step={item.step}
                      value={cfg[item.key]}
                      onChange={e => updateCfg(item.key, Number(e.target.value))}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
