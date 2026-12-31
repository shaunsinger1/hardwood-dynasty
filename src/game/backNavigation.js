// =============================================================================
// HARDWOOD DYNASTY — UNIFIED BACK NAVIGATION (ANDROID BACK + iOS EDGE SWIPE)
// =============================================================================
// Routes Android hardware/gesture Back, browser history Back (popstate),
// iOS left-edge swipe gestures, and Escape key through a single priority stack:
//   500 — Top Confirmation Dialogs (ConfirmDialog)
//   420 — Nested Sub-Modals (RivalryHeatModal, ControlsGuideModal, BoxScoreModal, Controller Setup)
//   350 — Primary Modals / Drawers (PlayerModal, Team Manager, Progression, Officials, Mobile Nav, Pause Drawer)
//   300 — Active Live Game (opens Pause menu instead of quitting)
//   200 — In-App Screen History (Franchise tabs stack, Landing setup sub-screens)
//   100 — Main Menu root (Android shows Exit confirmation before closing)
// =============================================================================

import { useEffect, useRef } from 'react';

const handlers = new Map();
let seq = 0;
let initialized = false;
let lastTriggerAt = 0;
let swipeIndicatorEl = null;

function isLiveGameplayActive() {
  return typeof document !== 'undefined'
    && document.documentElement.classList.contains('live-gameplay-active');
}

export function isAndroidNativeApp() {
  return typeof window !== 'undefined'
    && Boolean(window.HardwoodNative && typeof window.HardwoodNative.exitApp === 'function');
}

// Register a back handler; returns an unregister function
export function registerBackHandler(priority, fn) {
  const id = `bh_${++seq}`;
  handlers.set(id, { id, priority, order: seq, fn });
  return () => {
    handlers.delete(id);
  };
}

// Execute the highest-priority (most recently opened) active back handler
export function triggerAppBack(source = 'unknown') {
  const now = Date.now();
  // Debounce duplicate rapid triggers (e.g., popstate + swipe firing together)
  if (now - lastTriggerAt < 140) return true;
  lastTriggerAt = now;

  const sorted = Array.from(handlers.values()).sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.order - a.order;
  });

  for (const entry of sorted) {
    try {
      const handled = entry.fn(source);
      if (handled !== false) {
        return true;
      }
    } catch {
      // ignore handler errors and try next layer
    }
  }
  return false;
}

// React hook: automatically registers a back handler while `active` is true
export function useBackHandler(active, handler, priority = 350) {
  const fnRef = useRef(handler);
  fnRef.current = handler;

  useEffect(() => {
    if (!active) return undefined;
    return registerBackHandler(priority, (source) => fnRef.current?.(source));
  }, [active, priority]);
}

function ensureHistoryGuard() {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  try {
    if (window.history.state?.__hdGuard !== 'active') {
      window.history.replaceState({ __hdGuard: 'base' }, '');
      window.history.pushState({ __hdGuard: 'active' }, '');
    }
  } catch {
    // ignore restricted history environments (e.g. file://)
  }
}

function ensureSwipeIndicator() {
  if (typeof document === 'undefined') return null;
  if (swipeIndicatorEl && document.body.contains(swipeIndicatorEl)) return swipeIndicatorEl;
  const el = document.createElement('div');
  el.id = 'hd-edge-back-indicator';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = [
    'position:fixed',
    'left:0',
    'top:50%',
    'transform:translate(-56px, -50%)',
    'width:40px',
    'height:40px',
    'border-radius:50%',
    'background:rgba(16, 20, 28, 0.92)',
    'border:1.5px solid rgba(229, 163, 67, 0.85)',
    'color:#f3f1ed',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'font-size:20px',
    'font-weight:800',
    'box-shadow:0 6px 20px rgba(0,0,0,0.45)',
    'pointer-events:none',
    'z-index:9999',
    'opacity:0',
    'transition:opacity 120ms ease, transform 120ms ease',
  ].join(';');
  el.textContent = '‹';
  document.body.appendChild(el);
  swipeIndicatorEl = el;
  return el;
}

function updateSwipeIndicator(progress, yPos) {
  const el = ensureSwipeIndicator();
  if (!el) return;
  if (progress <= 0) {
    el.style.opacity = '0';
    el.style.transform = 'translate(-56px, -50%)';
    return;
  }
  const clamped = Math.min(1, progress);
  const x = -38 + clamped * 52;
  el.style.top = `${Math.max(60, Math.min(window.innerHeight - 60, yPos))}px`;
  el.style.opacity = String(0.35 + clamped * 0.65);
  el.style.transform = `translate(${x}px, -50%) scale(${0.86 + clamped * 0.18})`;
  el.style.borderColor = clamped >= 1 ? '#e5a343' : 'rgba(229, 163, 67, 0.55)';
}

// Install global listeners once: Android bridge hook, browser popstate guard,
// iOS left-edge swipe gesture, and Escape key fallback.
export function initBackNavigation() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // 1. Android MainActivity.java calls window.__hardwoodHandleBack('android')
  window.__hardwoodHandleBack = (source = 'android') => triggerAppBack(source);

  // 2. Browser / iOS Safari Back button & native edge-swipe popstate guard
  ensureHistoryGuard();
  window.addEventListener('popstate', () => {
    triggerAppBack('popstate');
    // Immediately re-arm the guard so the next Back stays inside the game
    try {
      window.history.pushState({ __hdGuard: 'active' }, '');
    } catch {
      // ignore
    }
  });

  // 3. iOS Left-Edge Swipe Gesture (works in both Safari and Home Screen PWA!)
  let tracking = false;
  let startX = 0;
  let startY = 0;
  let lastDx = 0;
  let cancelled = false;

  const resetSwipe = () => {
    tracking = false;
    cancelled = false;
    lastDx = 0;
    updateSwipeIndicator(0, startY);
  };

  window.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) {
      resetSwipe();
      return;
    }
    const t = e.touches[0];
    const inLive = isLiveGameplayActive();
    // Keep left-edge zone narrow & upper-half during live 5v5 gameplay so the bottom-left joystick is never interrupted!
    const edgeMaxX = inLive ? 24 : 36;
    if (t.clientX > edgeMaxX) return;
    if (inLive && t.clientY > window.innerHeight * 0.45) return;

    // Never hijack touches starting on sliders/inputs/canvas joystick controls
    const target = e.target;
    if (target && typeof target.closest === 'function') {
      if (target.closest('input[type="range"], textarea, select')) return;
    }

    tracking = true;
    cancelled = false;
    startX = t.clientX;
    startY = t.clientY;
    lastDx = 0;
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!tracking || cancelled || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = Math.abs(t.clientY - startY);

    // If user scrolls vertically or drags left, cancel edge-back
    if (dx < -8 || (dy > 28 && dy > dx * 0.9)) {
      resetSwipe();
      cancelled = true;
      return;
    }

    lastDx = dx;
    if (dx > 16) {
      updateSwipeIndicator((dx - 16) / 56, startY);
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (!tracking || cancelled) {
      resetSwipe();
      return;
    }
    const dx = lastDx;
    resetSwipe();
    if (dx >= 68) {
      triggerAppBack('ios-swipe');
    }
  }, { passive: true });

  window.addEventListener('touchcancel', resetSwipe, { passive: true });

  // 4. Desktop keyboard Escape convenience (ignore while typing in an input)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // LiveGameView's CourtEngine already handles Escape directly during active gameplay
    if (isLiveGameplayActive()) return;
    if (handlers.size > 0) {
      const handled = triggerAppBack('escape');
      if (handled) e.preventDefault();
    }
  });
}

// Reset helper for unit tests
export function __resetBackHandlersForTest() {
  handlers.clear();
  lastTriggerAt = 0;
}
