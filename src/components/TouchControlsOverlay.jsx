import React, { useRef, useState } from 'react';

const TOUCH_STORAGE_KEY = 'hd_touch_controls_v1';

export function getTouchControlsMode() {
  try {
    return localStorage.getItem(TOUCH_STORAGE_KEY) || 'auto'; // 'auto' | 'on' | 'off'
  } catch {
    return 'auto';
  }
}

export function setTouchControlsMode(mode) {
  try {
    localStorage.setItem(TOUCH_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function shouldShowTouchControls(mode = getTouchControlsMode()) {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

function VirtualStick({ size = 112, knobSize = 44, label, accent = '#e5a343', onMove, onFlick, holdTick = false }) {
  const baseRef = useRef(null);
  const pointerIdRef = useRef(null);
  const flickedRef = useRef(false);
  const lastVecRef = useRef({ x: 0, y: 0 });
  const holdTimerRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const maxR = (size - knobSize) / 2;

  const stopHoldTick = () => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const updateFromEvent = (e) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = dy / maxR;
    lastVecRef.current = { x: nx, y: ny };
    setKnob({ x: dx, y: dy, active: true });
    if (onMove) onMove(nx, ny);
    if (onFlick && !flickedRef.current && Math.hypot(nx, ny) > 0.62) {
      flickedRef.current = true;
      onFlick(nx, ny);
    }
  };

  const reset = () => {
    stopHoldTick();
    pointerIdRef.current = null;
    flickedRef.current = false;
    lastVecRef.current = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0, active: false });
    if (onMove) onMove(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        baseRef.current?.setPointerCapture?.(e.pointerId);
        updateFromEvent(e);
        if (holdTick && onMove) {
          stopHoldTick();
          holdTimerRef.current = setInterval(() => {
            if (pointerIdRef.current !== null) {
              onMove(lastVecRef.current.x, lastVecRef.current.y);
            }
          }, 40);
        }
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromEvent(e);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        reset();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        reset();
      }}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'rgba(12, 16, 22, 0.52)',
        border: `2px solid ${knob.active ? accent : 'rgba(255,255,255,0.22)'}`,
        position: 'relative',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {label && !knob.active && (
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.6, color: 'rgba(255,255,255,0.45)', pointerEvents: 'none' }}>
          {label}
        </span>
      )}
      <div
        style={{
          width: knobSize,
          height: knobSize,
          borderRadius: '50%',
          background: knob.active ? accent : 'rgba(255,255,255,0.28)',
          border: '2px solid rgba(255,255,255,0.7)',
          position: 'absolute',
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          pointerEvents: 'none',
          boxShadow: '0 2px 10px rgba(0,0,0,0.45)',
        }}
      />
    </div>
  );
}

function TouchBtn({ label, sub, color = '#f3f1ed', bg = 'rgba(14,18,24,0.68)', size = 54, active = false, onDown, onUp }) {
  const [pressed, setPressed] = useState(false);
  const isLit = pressed || active;
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setPressed(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (onDown) onDown();
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setPressed(false);
        if (onUp) onUp();
      }}
      onPointerCancel={() => {
        setPressed(false);
        if (onUp) onUp();
      }}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: isLit ? color : bg,
        color: isLit ? '#0d1015' : color,
        border: `2px solid ${color}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        lineHeight: 1.05,
        fontWeight: 800,
        fontSize: size >= 60 ? 12 : 10.5,
        fontFamily: '"Barlow Condensed", sans-serif',
        letterSpacing: 0.4,
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        boxShadow: '0 3px 12px rgba(0,0,0,0.45)',
        padding: 2,
      }}
    >
      <span>{label}</span>
      {sub && <span style={{ fontSize: 8.5, opacity: 0.85, fontWeight: 600 }}>{sub}</span>}
    </button>
  );
}

export function TouchControlsOverlay({ engineRef, hud, userSide }) {
  const [sprintHeld, setSprintHeld] = useState(false);
  const [stanceHeld, setStanceHeld] = useState(false);
  const onOffense = hud.possession === userSide;
  const iconMap = hud.iconPassMode ? (hud.iconPassMap || []) : [];

  const getIconSlot = (btnIdx, fallbackLabel, fallbackSub, fallbackColor) => {
    if (!hud.iconPassMode) return { label: fallbackLabel, sub: fallbackSub, color: fallbackColor };
    const found = iconMap.find(x => x.btn === btnIdx);
    return found
      ? { label: found.label, sub: found.name?.slice(0, 7), color: found.color }
      : { label: fallbackLabel, sub: '', color: 'rgba(255,255,255,0.35)' };
  };

  const isUserFT = Boolean(hud.freeThrow?.active && hud.freeThrow?.isUserShooter);
  const slotA = getIconSlot(0, onOffense ? 'PASS' : 'SWITCH', onOffense ? 'A' : 'DEF', '#35c47a');
  const slotB = getIconSlot(1, onOffense ? 'MOVE' : 'STEAL', onOffense ? 'CROSS' : 'POKE', '#e35d56');
  const slotX = isUserFT
    ? { label: 'FT SHOT', sub: 'HOLD', color: '#e5a343' }
    : getIconSlot(2, onOffense ? 'SHOOT' : 'BLOCK', onOffense ? 'TAP=FAKE' : 'JUMP', '#4ea5d9');
  const slotY = getIconSlot(3, onOffense ? 'SCREEN' : 'CONTEST', onOffense ? 'P&R' : 'JUMP', '#e5a343');

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        padding: '10px 14px max(10px, env(safe-area-inset-bottom))',
        zIndex: 12,
      }}
    >
      {/* Bottom-Center On-Screen START Button (lowered away from top bezel) */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          engineRef.current?.togglePause();
        }}
        style={{
          position: 'absolute',
          bottom: 'max(10px, env(safe-area-inset-bottom))',
          left: '50%',
          transform: 'translateX(-50%)',
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 16px',
          borderRadius: 999,
          background: 'rgba(12, 16, 22, 0.78)',
          border: '1.5px solid rgba(229, 163, 67, 0.68)',
          color: '#f3f1ed',
          fontFamily: '"Barlow Condensed", sans-serif',
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: 1.1,
          backdropFilter: 'blur(6px)',
          boxShadow: '0 3px 12px rgba(0,0,0,0.45)',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#e5a343' }}>▶</span>
        <span>START</span>
      </button>

      {/* Left Side: Hold triggers + Left Move Stick */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, pointerEvents: 'auto' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <TouchBtn
            label={onOffense ? 'POST' : 'STANCE'}
            sub="HOLD"
            color="#e5a343"
            size={46}
            active={stanceHeld}
            onDown={() => { setStanceHeld(true); engineRef.current?.setTouchStance(true); }}
            onUp={() => { setStanceHeld(false); engineRef.current?.setTouchStance(false); }}
          />
          <TouchBtn
            label="TURBO"
            sub="SPRINT"
            color="#35c47a"
            size={46}
            active={sprintHeld}
            onDown={() => { setSprintHeld(true); engineRef.current?.setTouchSprint(true); }}
            onUp={() => { setSprintHeld(false); engineRef.current?.setTouchSprint(false); }}
          />
        </div>
        <VirtualStick
          size={108}
          knobSize={42}
          label="MOVE"
          accent="#e5a343"
          onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
        />
      </div>

      {/* Right Side: Pro Stick + Action Buttons */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, pointerEvents: 'auto' }}>
        {/* Right Pro Stick + Secondary Triggers */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {onOffense && (
              <>
                <TouchBtn
                  label="BUMP"
                  sub="SHLDR"
                  color="#e35d56"
                  size={44}
                  onDown={() => engineRef.current?.touchShoulder()}
                />
                <TouchBtn
                  label="ICON"
                  sub={hud.iconPassMode ? 'CANCEL' : 'PASS'}
                  color="#e5a343"
                  size={44}
                  active={hud.iconPassMode}
                  onDown={() => engineRef.current?.touchIconPass()}
                />
              </>
            )}
            <TouchBtn
              label={onOffense ? 'PLAY' : 'TURBO'}
              sub={onOffense ? hud.activePlay?.slice(0, 6) : 'HOLD'}
              color={onOffense ? '#c9ced6' : '#35c47a'}
              size={44}
              active={!onOffense && sprintHeld}
              onDown={() => {
                if (onOffense) engineRef.current?.touchSwitchOrPlay();
                else { setSprintHeld(true); engineRef.current?.setTouchSprint(true); }
              }}
              onUp={() => {
                if (!onOffense) { setSprintHeld(false); engineRef.current?.setTouchSprint(false); }
              }}
            />
          </div>
          <VirtualStick
            size={88}
            knobSize={36}
            label={onOffense ? 'PRO STICK' : 'CONTEST'}
            accent="#4ea5d9"
            holdTick
            onMove={(rx, ry) => engineRef.current?.setTouchRightStick(rx, ry)}
          />
        </div>

        {/* 4 Face Buttons (Diamond Layout) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 44px)', gridTemplateRows: 'repeat(3, 42px)', alignItems: 'center', justifyItems: 'center' }}>
          <div style={{ gridColumn: 2, gridRow: 1 }}>
            <TouchBtn
              label={slotY.label}
              sub={slotY.sub}
              color={slotY.color}
              size={50}
              onDown={() => engineRef.current?.touchScreenOrBlock()}
            />
          </div>
          <div style={{ gridColumn: 1, gridRow: 2 }}>
            <TouchBtn
              label={slotX.label}
              sub={slotX.sub}
              color={slotX.color}
              size={58}
              onDown={() => engineRef.current?.touchShootDown(false)}
              onUp={() => engineRef.current?.touchShootUp()}
            />
          </div>
          <div style={{ gridColumn: 3, gridRow: 2 }}>
            <TouchBtn
              label={slotB.label}
              sub={slotB.sub}
              color={slotB.color}
              size={50}
              onDown={() => engineRef.current?.touchDribbleOrSteal()}
            />
          </div>
          <div style={{ gridColumn: 2, gridRow: 3 }}>
            <TouchBtn
              label={slotA.label}
              sub={slotA.sub}
              color={slotA.color}
              size={54}
              onDown={() => engineRef.current?.touchPass()}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
