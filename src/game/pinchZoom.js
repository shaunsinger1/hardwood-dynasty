// =============================================================================
// HARDWOOD DYNASTY — UNIVERSAL NON-GAMEPLAY PINCH ZOOM (0.20x – 6.0x)
// =============================================================================
// Lets users pinch way out (down to 20%) or way in (up to 600%) on EVERY
// non-gameplay screen (Title, Franchise, Stats, Player Cards, Modals, Simcast).
// Automatically pauses during live 5v5 gameplay (`html.live-gameplay-active`).
// =============================================================================

const MIN_SCALE = 0.2;
const MAX_SCALE = 6.0;

let initialized = false;
let scale = 1.0;
let badgeEl = null;

function isLiveGameplay() {
  return typeof document !== 'undefined'
    && document.documentElement.classList.contains('live-gameplay-active');
}

function getTouchDist(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function ensureBadge() {
  if (typeof document === 'undefined') return null;
  if (badgeEl && document.body.contains(badgeEl)) return badgeEl;
  const btn = document.createElement('button');
  btn.id = 'hd-zoom-reset-badge';
  btn.type = 'button';
  btn.style.cssText = [
    'position:fixed',
    'right:12px',
    'bottom:max(12px, env(safe-area-inset-bottom))',
    'z-index:10000',
    'padding:5px 10px',
    'border-radius:999px',
    'border:1px solid rgba(229,163,67,0.75)',
    'background:rgba(13,16,22,0.92)',
    'color:#f3f1ed',
    'font-family:monospace',
    'font-size:11px',
    'font-weight:700',
    'cursor:pointer',
    'box-shadow:0 4px 16px rgba(0,0,0,0.45)',
    'display:none',
  ].join(';');
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    applyScale(1.0);
  });
  document.body.appendChild(btn);
  badgeEl = btn;
  return btn;
}

export function applyScale(nextScale) {
  scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
  const root = document.getElementById('root');
  if (!root) return;

  if (Math.abs(scale - 1.0) < 0.02 || isLiveGameplay()) {
    scale = 1.0;
    root.style.zoom = '';
    root.style.transform = '';
    root.style.transformOrigin = '';
    if (badgeEl) badgeEl.style.display = 'none';
    return;
  }

  // Use CSS `zoom` when supported (reflows cleanly for scrollbars & modals on Chrome/Android/Safari 18+),
  // with transform fallback if needed.
  if ('zoom' in root.style) {
    root.style.zoom = String(Math.round(scale * 1000) / 1000);
    root.style.transform = '';
    root.style.transformOrigin = '';
  } else {
    root.style.transformOrigin = 'top center';
    root.style.transform = `scale(${Math.round(scale * 1000) / 1000})`;
  }

  const badge = ensureBadge();
  if (badge) {
    badge.textContent = `${Math.round(scale * 100)}% · Reset`;
    badge.style.display = 'inline-flex';
  }
}

export function resetPinchZoom() {
  applyScale(1.0);
}

export function initUniversalPinchZoom() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  let pinching = false;
  let startDist = 0;
  let startScale = 1.0;

  window.addEventListener('touchstart', (e) => {
    if (isLiveGameplay()) {
      pinching = false;
      return;
    }
    if (e.touches && e.touches.length === 2) {
      pinching = true;
      startDist = getTouchDist(e.touches[0], e.touches[1]);
      startScale = scale;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!pinching || isLiveGameplay()) return;
    if (!e.touches || e.touches.length !== 2) return;
    const dist = getTouchDist(e.touches[0], e.touches[1]);
    if (startDist > 10) {
      const next = startScale * (dist / startDist);
      applyScale(next);
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  const endPinch = (e) => {
    if (!e.touches || e.touches.length < 2) {
      pinching = false;
    }
  };
  window.addEventListener('touchend', endPinch, { passive: true });
  window.addEventListener('touchcancel', endPinch, { passive: true });

  // Reset cleanly whenever entering live 5v5 gameplay
  const observer = new MutationObserver(() => {
    if (isLiveGameplay() && scale !== 1.0) {
      applyScale(1.0);
    }
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}
