import React, { useState } from 'react';
import { X, Gamepad2, Keyboard, Smartphone, Zap, Shield, BookOpen } from 'lucide-react';
import { GAMEPAD_ACTIONS, getButtonLabel, loadGamepadConfig, PRESET_2K, PRESET_CLASSIC } from '../game/gamepadConfig.js';
import { useBackHandler } from '../game/backNavigation.js';

const COMBOS = [
  {
    name: 'Turbo Rim Attack (Layup / Dunk)',
    keys: 'Hold Shift + Drive + Space',
    pad: 'Hold RT / R2 + Left Stick + X / □',
    touch: 'Hold TURBO + Left Stick + SHOOT',
    desc: 'Triggers aggressive driving layups, reverse layups, or thunderous dunks based on Vert & Dunk tendency.',
  },
  {
    name: 'Shot Fake / Pivot Foot Drag',
    keys: 'Quick Tap Space (or J)',
    pad: 'Quick Tap X / □ (<155ms)',
    touch: 'Quick Tap SHOOT',
    desc: 'Stationary = pump fake to bait defenders into jumping. While driving = drag pivot foot for a step-through!',
  },
  {
    name: 'Lower Shoulder (On the Run)',
    keys: 'Move + B',
    pad: 'Left Stick + R3 (Right Stick Click)',
    touch: 'Move + BUMP (SHLDR)',
    desc: 'Uses Strength + Ball Handle to bully-bump defenders out of the lane. Risk of Charging Foul if defender is set!',
  },
  {
    name: 'Lower Shoulder (Post / Stationary)',
    keys: 'Hold Z (or Stand) + B',
    pad: 'Hold LT / L2 + R3',
    touch: 'Hold POST + BUMP (SHLDR)',
    desc: 'Uses Strength + Post Control to back down your defender toward the rim for an open hook or layup.',
  },
  {
    name: 'Post-Up Footwork & Shots',
    keys: 'Hold Z + F (Move) / Space (Fade)',
    pad: 'Hold LT / L2 + B (Move) / X (Shot)',
    touch: 'Hold POST + MOVE / SHOOT',
    desc: 'Hold Post-Up to shield the ball, tap Dribble Move for Drop-Step/Spin/Shimmy, or shoot for Hook/Fadeaway.',
  },
  {
    name: '2K Icon Passing',
    keys: 'I (Toggle) or 1–5 Direct Pass',
    pad: 'RB / R1 then A / B / X / Y',
    touch: 'ICON then A / B / X / Y',
    desc: 'Pulls up color-coded button icons above every teammate for pinpoint passes anywhere on the floor.',
  },
  {
    name: 'Defensive Stance & Lateral Slide',
    keys: 'Hold Z (or Ctrl)',
    pad: 'Hold LT / L2',
    touch: 'Hold STANCE',
    desc: 'Crouch and slide laterally using Lateral Ability & Hip Fluidity (drains Stamina). Walls up drives!',
  },
  {
    name: '2K Pro-Stick: Flowing Moves (Keep Moving)',
    keys: 'F / Right Stick Flicks & Spin',
    pad: 'RS Flick Off-Hand (Cross), Diag-Back (Between Legs), Back (Behind Back), Same-Hand (In & Out), Rotate (Spin)',
    touch: 'Pro-Stick Flick / Rotate',
    desc: 'Crossovers, Between-the-Legs, Behind-the-Back, Spins, and In-and-Outs keep your momentum flowing smoothly.',
  },
  {
    name: '2K Pro-Stick: Plant & Pace Moves (Slow / Freeze)',
    keys: 'Right Stick Holds & Quick Brakes',
    pad: 'RS Hold Same-Hand (Hesi), Hold Off-Hand (Shammgod), Flick Forward (Stutter), Sprint + Flick Back (Snatch Back)',
    touch: 'Pro-Stick Hold / Brake Flick',
    desc: 'Hesitations, Shammgods, Snatch Backs, and Stutter Steps brake or plant you to freeze defenders — chain cleanly into a Flow move for a combo boost!',
  },
  {
    name: 'Hard Foul vs Touch Foul',
    keys: 'Hold Shift + F or Space on Driver',
    pad: 'Hold RT / R2 + X / Y near Shooter',
    touch: 'Hold TURBO + STEAL / BLOCK',
    desc: 'Hard fouls cut And-1s & cool the shooter, but drain your Turbo, stun you, and risk Flagrant 1/2 (+Ball). Touch fouls preserve your Turbo & positioning with zero flagrant risk.',
  },
];

const KEYBOARD_MAP = [
  ['Move Player', 'W A S D / Arrow Keys'],
  ['Sprint / Turbo', 'Left / Right Shift'],
  ['Shoot (Hold) / Shot Fake (Tap)', 'Space or J'],
  ['Smart Pass (Directional)', 'E or K'],
  ['Icon Pass (Toggle / Direct)', 'I, or 1–5'],
  ['Dribble Move / Post Footwork', 'F, X, C, or V'],
  ['Lower Shoulder / Bully Bump', 'B'],
  ['Post-Up (Off) / Def Stance (Def)', 'Hold Z or Left Ctrl'],
  ['Call Screen / Pick & Roll', 'Q or L'],
  ['Steal / Poke Ball (Defense)', 'F or X'],
  ['Block / Rebound Jump (Defense)', 'Space, C, or V'],
  ['Cycle Play (Off) / Switch Def (Def)', 'Tab'],
  ['Pause / Tactics / Subs', 'P or Esc'],
];

const MECHANICS_CODES = [
  { title: 'Gravity & Spacing', detail: 'High-3PT shooters (80+ 3PT, Deep Range) pull defenders tight to the arc, opening driving lanes. Non-shooters (<55 3PT) get sagged off, clogging the paint!' },
  { title: 'Skill-Based 1v1 Dribble Battles (4 Outcomes)', detail: 'Every dribble move resolves into Clean Win, Small Win, Neutral, or Turnover based on timing, defender read, ratings, strong vs. weak off-hand, and fatigue. Flashy moves (Shammgod, Spin) pay off bigger but risk more turnovers; repeating or spamming moves during recovery gets read & stripped!' },
  { title: 'Real Dribble Pickup, Pivot Foot & Traveling', detail: 'You start in Triple Threat [TT], transition to Live Dribble [L]/[R], and once you pick up your dribble (pump fake / gather stop -> [DEAD]), you CANNOT start dribbling again! You can pivot legally on your pivot foot, but trying to dribble again = DOUBLE DRIBBLE, and dragging/running off your pivot foot or up-and-down = TRAVELING!' },
  { title: 'Pick & Roll / Screens (Risk vs Reward)', detail: 'Screens wall off defenders and free rollers to the rim. Risk: if your screener is still moving when colliding with a defender, an Illegal Moving Screen offensive foul is called!' },
  { title: 'Passing (Skip Pass vs Short Pass)', detail: 'Cross-court skip passes punish help defenders for wide-open 3s, but spend longer in the air with higher interception/deflection risk than short crisp passes.' },
  { title: 'Block Jumps & Steal Gambles', detail: 'Blocks & steals create instant turnovers, but whiffing a steal lunge (0.36s stun) or mistiming a jump contest (0.25s landing recovery) opens an immediate blow-by lane!' },
  { title: 'Playbook Identity (5-Out · PnR · Horns · Post · Iso)', detail: '5-Out maximizes spacing (-ORB presence). PnR creates rim/roll pressure (screen foul risk). Horns opens elbow/corner reads (tighter lanes). Post-Up draws fouls & doubles (5s back-to-basket risk). Iso clears a side for 1v1 stars (low assist / high fatigue).' },
  { title: 'Dribble Height & Strong/Off-Hand Protection', detail: 'Tighter hip-pocket dribbles protect the ball. Shield the ball away from the defender with your body; using a weak off-hand narrows move timing and spikes turnover risk.' },
  { title: 'NBA Fouls, Hard vs Touch & Bonus', detail: '5th team foul in a quarter = 2 Bonus FTs. 6 PFs = Foul Out. Includes Touch, Hard, Reaching, Blocking, Charging, Transition Take (1 FT + Ball), Clear Path (2 FTs + Ball), and Flagrant 1/2.' },
  { title: 'NBA Violations', detail: '24s Shot Clock (14s on OREB), 8s Backcourt, 5s Back-to-Basket, 3s Offensive & Defensive Key, Traveling, Double Dribble, and Out-of-Bounds on loose balls & dribbles.' },
];

export function ControlsGuideModal({ onClose, onStartTutorial }) {
  const [tab, setTab] = useState('combos'); // 'combos' | 'gamepad' | 'keyboard' | 'rules'
  const cfg = loadGamepadConfig();
  useBackHandler(true, () => { onClose?.(); return true; }, 430);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" style={{ maxWidth: 960, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: '16px 22px' }}>
          <div className="row" style={{ gap: 10 }}>
            <BookOpen size={18} className="text-gold" />
            <div>
              <div className="font-display" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>CONTROLS, COMBOS &amp; MECHANICS GUIDE</div>
              <div className="text-muted" style={{ fontSize: 12 }}>All buttons, controller maps, skill combos, spacing/gravity rules &amp; foul codes</div>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {onStartTutorial && (
              <button className="btn btn-sm btn-primary" onClick={() => { onClose(); onStartTutorial(); }}>
                <Zap size={13} /> Launch Practice Tutorial
              </button>
            )}
            <button className="btn btn-sm btn-ghost" onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        <div style={{ padding: '12px 22px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="seg-tabs">
            <button className={`seg-tab ${tab === 'combos' ? 'active' : ''}`} onClick={() => setTab('combos')}><Zap size={13} /> Combos &amp; Moves</button>
            <button className={`seg-tab ${tab === 'gamepad' ? 'active' : ''}`} onClick={() => setTab('gamepad')}><Gamepad2 size={13} /> Controller Map</button>
            <button className={`seg-tab ${tab === 'keyboard' ? 'active' : ''}`} onClick={() => setTab('keyboard')}><Keyboard size={13} /> Keyboard &amp; Touch</button>
            <button className={`seg-tab ${tab === 'rules' ? 'active' : ''}`} onClick={() => setTab('rules')}><Shield size={13} /> Gravity, Fouls &amp; Rules</button>
          </div>
        </div>

        <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
          {tab === 'combos' && (
            <div className="grid-2" style={{ gap: 12 }}>
              {COMBOS.map(c => (
                <div key={c.name} className="panel panel-pad stack-sm" style={{ background: 'rgba(255,250,240,0.025)' }}>
                  <div className="font-display" style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent-gold)' }}>{c.name}</div>
                  <div className="stack-sm" style={{ gap: 4, fontSize: 11.5 }}>
                    <div><span className="text-muted">Controller:</span> <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{c.pad}</span></div>
                    <div><span className="text-muted">Keyboard:</span> <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{c.keys}</span></div>
                    <div><span className="text-muted">Touch:</span> <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{c.touch}</span></div>
                  </div>
                  <div className="text-secondary" style={{ fontSize: 12, lineHeight: 1.45, marginTop: 2 }}>{c.desc}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'gamepad' && (
            <div className="stack-md">
              <div className="row-between row-wrap">
                <div className="text-secondary" style={{ fontSize: 12.5 }}>
                  Active Profile: <strong className="text-gold">{cfg.presetName}</strong> · Right Stick: <strong className="text-primary">{cfg.rightStickMode === 'prostick' ? '2K Pro Stick' : 'Icon Pass'}</strong>
                </div>
                <div className="text-muted" style={{ fontSize: 11.5 }}>Customize bindings anytime in Live Game → Controller Setup</div>
              </div>
              <div className="panel table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Group</th>
                      <th>Your Binding</th>
                      <th>NBA 2K Default</th>
                      <th>Classic Default</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {GAMEPAD_ACTIONS.map(a => (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 600 }}>{a.label}</td>
                        <td className="text-muted">{a.group}</td>
                        <td className="font-mono text-gold" style={{ fontWeight: 700 }}>{getButtonLabel(cfg.bindings[a.id])}</td>
                        <td className="font-mono text-secondary">{getButtonLabel(PRESET_2K.bindings[a.id])}</td>
                        <td className="font-mono text-secondary">{getButtonLabel(PRESET_CLASSIC.bindings[a.id])}</td>
                        <td className="text-secondary" style={{ fontSize: 12 }}>{a.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'keyboard' && (
            <div className="grid-2" style={{ gap: 16 }}>
              <div className="panel panel-pad stack-sm">
                <div className="eyebrow"><Keyboard size={12} /> Keyboard Bindings</div>
                {KEYBOARD_MAP.map(([act, key]) => (
                  <div key={act} className="row-between" style={{ padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 12.5 }}>
                    <span className="text-secondary">{act}</span>
                    <span className="keycap">{key}</span>
                  </div>
                ))}
              </div>
              <div className="panel panel-pad stack-sm">
                <div className="eyebrow"><Smartphone size={12} /> Touchscreen Twin-Stick Layout</div>
                <div className="stack-sm" style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  <div><strong className="text-primary">Left Stick (MOVE):</strong> 360° movement &amp; driving direction.</div>
                  <div><strong className="text-primary">Left Triggers:</strong> <span className="text-gold">POST / STANCE</span> (Hold) &amp; <span className="text-win">TURBO</span> (Hold Sprint).</div>
                  <div><strong className="text-primary">Right Stick (PRO STICK / CONTEST):</strong> Flick for crossovers, step-backs, behind-the-back, spins, or defensive shot contests.</div>
                  <div><strong className="text-primary">Right Secondary:</strong> <span className="text-loss">BUMP (SHLDR)</span> to lower shoulder, <span className="text-gold">ICON</span> for 2K icon passing, <span className="text-primary">PLAY</span> to cycle sets.</div>
                  <div><strong className="text-primary">A / B / X / Y Face Buttons:</strong> Pass/Switch, Move/Steal, Shoot (Tap=Fake)/Block, Screen/Contest.</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="stack-sm">
              {MECHANICS_CODES.map(m => (
                <div key={m.title} className="panel panel-pad stack-sm" style={{ background: 'rgba(255,250,240,0.025)' }}>
                  <div className="font-display" style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-gold)' }}>{m.title}</div>
                  <div className="text-secondary" style={{ fontSize: 13, lineHeight: 1.55 }}>{m.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
