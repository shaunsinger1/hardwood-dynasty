import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { lookupStatGlossary } from '../game/statGlossary.js';

const HOLD_MS = 320;
const MOVE_CANCEL_PX = 12;

const CAT_COLORS = {
  Traditional: 'var(--accent-gold)',
  Advanced: 'var(--accent-info)',
  'Defense & Tracking': 'var(--accent-win)',
  Attribute: 'var(--accent-gold)',
  Tendency: '#d99b43',
  Personality: '#c084fc',
  Officials: '#f59e0b',
  Standings: 'var(--accent-info)',
  'Team Stat': 'var(--accent-info)',
  Coaching: 'var(--accent-win)',
  Rating: 'var(--accent-gold)',
  Roster: 'var(--text-secondary)',
  Position: 'var(--accent-info)',
  Status: 'var(--accent-loss)',
  'In-Game': 'var(--accent-gold)',
  Badge: 'var(--accent-gold)',
};

function isIgnoredTarget(el) {
  if (!el || el.nodeType !== 1) return true;
  if (el.closest('.stat-glossary-popover')) return true;
  if (el.closest('.live-play-mode .court-stage')) return true;
  if (el.closest('.touch-controls-overlay')) return true;
  const tag = el.tagName;
  if (tag === 'CANVAS' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
  return false;
}

// Resolve a glossary entry from any pressed element (header, attribute row, stat tile, badge, or table cell)
function resolveGlossaryForElement(startEl) {
  if (!startEl || isIgnoredTarget(startEl)) return null;

  let cur = startEl;
  for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
    if (cur.nodeType !== 1) { cur = cur.parentElement; continue; }

    // 1. Explicit data-glossary override
    if (cur.dataset?.glossary) {
      const hit = lookupStatGlossary(cur.dataset.glossary);
      if (hit) return { entry: hit, anchorEl: cur };
    }

    // 2. Direct text match on compact stat/attribute/header elements
    const tag = cur.tagName;
    if (['TH', 'SPAN', 'DIV', 'LABEL', 'BUTTON', 'STRONG', 'B', 'TD'].includes(tag)) {
      const raw = cur.textContent?.trim() || '';
      if (raw && raw.length <= 48) {
        const hit = lookupStatGlossary(raw);
        if (hit) return { entry: hit, anchorEl: cur };
      }
    }

    // 3. Stat tile / KPI card: check its .eyebrow or .kpi-label child
    if (cur.classList?.contains('stat-tile') || cur.classList?.contains('kpi')) {
      const lbl = cur.querySelector('.eyebrow, .kpi-label');
      if (lbl) {
        const hit = lookupStatGlossary(lbl.textContent || '');
        if (hit) return { entry: hit, anchorEl: lbl };
      }
    }

    // 4. Attribute / Tendency / Personality / Ref trait row: check its primary label span
    if (cur.classList?.contains('row-between') || cur.classList?.contains('stack-sm')) {
      if (cur.children.length <= 3) {
        const firstLabel = cur.querySelector('.text-secondary, .eyebrow, span');
        if (firstLabel && firstLabel !== cur) {
          const hit = lookupStatGlossary(firstLabel.textContent || '');
          if (hit) return { entry: hit, anchorEl: firstLabel };
        }
      }
    }

    // 5. Table cell (<td>): look up its column header <th> in the same table!
    if (tag === 'TD' && typeof cur.cellIndex === 'number') {
      const table = cur.closest('table');
      const headerRow = table?.querySelector('thead tr:last-child');
      const th = headerRow?.cells?.[cur.cellIndex];
      if (th) {
        const hit = lookupStatGlossary(th.textContent || '');
        if (hit) return { entry: hit, anchorEl: cur };
      }
    }

    // 6. Fallback for signature badges / pills with a descriptive title attribute
    if (cur.classList?.contains('tag') && cur.getAttribute('title')) {
      const titleText = cur.getAttribute('title').trim();
      const labelText = cur.textContent?.trim() || '';
      if (titleText.length >= 12 && labelText.length <= 36) {
        return {
          entry: { term: labelText, name: labelText, cat: 'Badge', desc: titleText },
          anchorEl: cur,
        };
      }
    }

    // Stop walking past major structural boundaries
    if (tag === 'TR' || tag === 'TABLE' || cur.classList?.contains('modal-card') || cur.classList?.contains('panel')) {
      break;
    }
    cur = cur.parentElement;
  }

  return null;
}

export function StatGlossaryOverlay() {
  const [tip, setTip] = useState(null); // { entry, x, y, placeBelow }
  const timerRef = useRef(null);
  const startPosRef = useRef(null);
  const activePointersRef = useRef(new Set());
  const suppressClickUntilRef = useRef(0);
  const holdFiredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    const onPointerDown = (e) => {
      activePointersRef.current.add(e.pointerId);
      // Cancel if multi-touch (e.g. pinch-to-zoom!)
      if (activePointersRef.current.size > 1) {
        clearTimer();
        return;
      }

      // If tapping inside the popover close button, let it handle itself
      if (e.target?.closest?.('.stat-glossary-popover')) return;

      // Dismiss any existing tooltip on a fresh tap elsewhere
      setTip(null);
      clearTimer();
      holdFiredRef.current = false;

      if (e.button !== undefined && e.button !== 0) return; // primary button / touch only

      const targetEl = e.target;
      const resolved = resolveGlossaryForElement(targetEl);
      if (!resolved) return;

      const startX = e.clientX;
      const startY = e.clientY;
      startPosRef.current = { x: startX, y: startY };

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        holdFiredRef.current = true;
        suppressClickUntilRef.current = Date.now() + 650;
        try {
          if (navigator.vibrate) navigator.vibrate(12);
        } catch {
          // ignore vibration errors
        }

        const rect = resolved.anchorEl.getBoundingClientRect();
        const vw = window.innerWidth || 390;
        const anchorX = rect.width > 0 ? rect.left + rect.width / 2 : startX;
        const placeBelow = (rect.top || startY) < 150;
        const anchorY = placeBelow
          ? Math.min((window.innerHeight || 700) - 24, (rect.bottom || startY) + 12)
          : Math.max(24, (rect.top || startY) - 12);
        const clampedX = Math.max(150, Math.min(vw - 150, anchorX));

        setTip({
          entry: resolved.entry,
          x: clampedX,
          y: anchorY,
          placeBelow,
        });
      }, HOLD_MS);
    };

    const onPointerMove = (e) => {
      if (!timerRef.current || !startPosRef.current) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearTimer();
      }
    };

    const onPointerUpOrCancel = (e) => {
      activePointersRef.current.delete(e.pointerId);
      clearTimer();
    };

    const onClickCapture = (e) => {
      if (holdFiredRef.current || Date.now() < suppressClickUntilRef.current) {
        holdFiredRef.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onContextMenu = (e) => {
      // Prevent native Android/browser long-press menu over glossary-enabled stats & attributes
      if (holdFiredRef.current || Date.now() < suppressClickUntilRef.current || resolveGlossaryForElement(e.target)) {
        e.preventDefault();
      }
    };

    const onScroll = () => {
      clearTimer();
      setTip(prev => (prev ? null : prev));
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        clearTimer();
        setTip(null);
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUpOrCancel, true);
    window.addEventListener('pointercancel', onPointerUpOrCancel, true);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimer();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUpOrCancel, true);
      window.removeEventListener('pointercancel', onPointerUpOrCancel, true);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!tip) return null;

  const { entry, x, y, placeBelow } = tip;
  const accent = CAT_COLORS[entry.cat] || 'var(--accent-gold)';
  const showSeparateName = entry.name && entry.name.toLowerCase() !== entry.term.toLowerCase();

  return (
    <div
      className="stat-glossary-popover"
      role="tooltip"
      style={{
        position: 'fixed',
        left: x,
        top: y,
        transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        width: 'min(290px, calc(100vw - 24px))',
        zIndex: 9999,
        background: 'rgba(13, 17, 24, 0.97)',
        backdropFilter: 'blur(12px)',
        border: `1.5px solid ${accent}`,
        borderRadius: 12,
        padding: '10px 13px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.72)',
        color: 'var(--text-primary)',
        pointerEvents: 'auto',
      }}
      onClick={() => setTip(null)}
    >
      <div className="row-between" style={{ gap: 8, marginBottom: 4 }}>
        <div className="row" style={{ gap: 6, minWidth: 0 }}>
          <HelpCircle size={13} style={{ color: accent, flexShrink: 0 }} />
          <span
            className="font-display"
            style={{ fontSize: 16, fontWeight: 800, color: accent, letterSpacing: 0.4, lineHeight: 1.1 }}
          >
            {entry.term}
          </span>
          <span
            style={{
              fontSize: 9.5,
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              padding: '1px 6px',
              borderRadius: 99,
              background: 'rgba(255,255,255,0.08)',
              color: 'var(--text-secondary)',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {entry.cat}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          style={{ padding: 2, flexShrink: 0 }}
          onClick={(e) => { e.stopPropagation(); setTip(null); }}
          aria-label="Close stat description"
        >
          <X size={13} />
        </button>
      </div>
      {showSeparateName && (
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>
          {entry.name}
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.42 }}>
        {entry.desc}
      </div>
    </div>
  );
}
