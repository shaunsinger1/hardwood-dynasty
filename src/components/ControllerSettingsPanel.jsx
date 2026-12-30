import React, { useEffect, useState } from 'react';
import { Gamepad2, RotateCcw } from 'lucide-react';
import {
  BUTTON_LABELS,
  GAMEPAD_ACTIONS,
  PRESET_2K,
  PRESET_CLASSIC,
  getButtonLabel,
  loadGamepadConfig,
  saveGamepadConfig,
} from '../game/gamepadConfig.js';

export function ControllerSettingsPanel({ onNotify, onConfigChange }) {
  const [cfg, setCfg] = useState(() => loadGamepadConfig());
  const [listeningFor, setListeningFor] = useState(null);
  const [padName, setPadName] = useState('');

  const updateCfg = (next) => {
    setCfg(next);
    saveGamepadConfig(next);
    if (onConfigChange) onConfigChange(next);
  };

  // Poll connected gamepad for status + live button capture when remapping
  useEffect(() => {
    let raf = 0;
    let baseline = new Set();

    if (listeningFor) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = [...pads].find(p => p && p.connected);
      if (gp) {
        gp.buttons.forEach((b, i) => {
          if (b && (b.pressed || b.value > 0.5)) baseline.add(i);
        });
      }
    }

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = [...pads].find(p => p && p.connected);
      setPadName(gp ? gp.id : '');

      if (!listeningFor || !gp) return;
      for (let i = 0; i < gp.buttons.length; i++) {
        const b = gp.buttons[i];
        const down = !!b && (b.pressed || b.value > 0.5);
        if (down && !baseline.has(i)) {
          const next = {
            ...cfg,
            presetName: 'Custom',
            bindings: { ...cfg.bindings, [listeningFor]: i },
          };
          updateCfg(next);
          setListeningFor(null);
          if (onNotify) onNotify(`Bound to ${getButtonLabel(i)}`);
          return;
        }
        if (!down && baseline.has(i)) {
          baseline.delete(i);
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [listeningFor, cfg]);

  const applyPreset = (preset) => {
    const next = structuredClone(preset);
    updateCfg(next);
    setListeningFor(null);
    if (onNotify) onNotify(`Loaded ${preset.presetName} controller preset.`);
  };

  const groups = ['Offense', 'Defense', 'General'];

  return (
    <div className="panel panel-pad stack-md">
      <div className="row-between row-wrap" style={{ gap: 10 }}>
        <div className="panel-title">
          <Gamepad2 size={16} className="text-gold" /> Bluetooth Controller &amp; Button Remapping
        </div>
        <div className="row-wrap" style={{ gap: 8 }}>
          <button
            className={`btn btn-sm ${cfg.presetName === 'NBA 2K Style' ? 'btn-primary' : ''}`}
            onClick={() => applyPreset(PRESET_2K)}
          >
            NBA 2K Style
          </button>
          <button
            className={`btn btn-sm ${cfg.presetName === 'Classic Arcade' ? 'btn-primary' : ''}`}
            onClick={() => applyPreset(PRESET_CLASSIC)}
          >
            Classic Arcade
          </button>
          <button
            className="btn btn-sm"
            onClick={() => applyPreset(PRESET_2K)}
            title="Reset to NBA 2K defaults"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      <div className="row-between row-wrap" style={{ gap: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: 12.5 }}>
          <span className="text-secondary">Controller: </span>
          {padName ? (
            <strong className="text-win">{padName.slice(0, 48)}</strong>
          ) : (
            <span className="text-muted">Not detected yet — pair via Bluetooth and press any button</span>
          )}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="text-secondary" style={{ fontSize: 12.5 }}>Right Stick:</span>
          <select
            className="select"
            value={cfg.rightStickMode}
            onChange={(e) => updateCfg({ ...cfg, rightStickMode: e.target.value })}
          >
            <option value="prostick">Pro Stick (Dribble / Contest)</option>
            <option value="iconpass">Icon Pass (Teammate 1–4)</option>
          </select>
        </div>
      </div>

      <div className="grid-3" style={{ gap: 12 }}>
        {groups.map(group => (
          <div key={group} className="stack-sm" style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'rgba(0,0,0,0.18)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, color: 'var(--text-secondary)' }}>
              {group}
            </div>
            {GAMEPAD_ACTIONS.filter(a => a.group === group).map(act => {
              const isListening = listeningFor === act.id;
              const currentBtn = cfg.bindings[act.id];
              return (
                <div key={act.id} className="row-between" style={{ gap: 8, padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>{act.label}</div>
                    <div className="text-muted" style={{ fontSize: 11 }}>{act.desc}</div>
                  </div>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    <button
                      className={`btn btn-sm ${isListening ? 'btn-gold' : ''}`}
                      style={{ minWidth: 92, justifyContent: 'center' }}
                      onClick={() => setListeningFor(isListening ? null : act.id)}
                      title="Click then press a button on your controller"
                    >
                      {isListening ? 'Press btn...' : getButtonLabel(currentBtn)}
                    </button>
                    <select
                      className="select"
                      aria-label={`Select button for ${act.label}`}
                      style={{ width: 34, padding: '4px 2px', fontSize: 11 }}
                      value={currentBtn ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        updateCfg({
                          ...cfg,
                          presetName: 'Custom',
                          bindings: { ...cfg.bindings, [act.id]: val },
                        });
                        setListeningFor(null);
                      }}
                    >
                      {Object.entries(BUTTON_LABELS).map(([idx, lbl]) => (
                        <option key={idx} value={idx}>{lbl}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="text-muted" style={{ fontSize: 12 }}>
        Tip: Click any button badge and press a button on your Bluetooth controller to remap it, or use the dropdown next to it. Left Stick &amp; D-Pad move your player. Saved automatically on your device.
      </div>
    </div>
  );
}
