import React from 'react';
import { getPlayerAppearance } from '../game/playerAppearance';

function shadeHex(hex, amount) {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return hex || '#888888';
  const num = parseInt(hex.slice(1, 7), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Stylized NBA broadcast bust portrait powered by getPlayerAppearance(player).
 * Consistent across Player Cards, Box Scores, Pre-Game Broadcast Intros, and Live Lower-Thirds.
 */
export function PlayerPortrait({
  player,
  team,
  size = 64,
  showNumber = true,
  showOvr = false,
  rounded = 12,
  style = {},
}) {
  const app = getPlayerAppearance(player || {});
  const primary = team?.primary || '#1e4e8c';
  const secondary = team?.secondary || '#e8c56c';
  const jerseyNum = player?.jersey ?? ((Math.abs((player?.name || 'P').charCodeAt(0) * 7) % 55) + 1);

  const skin = app.skinTone || '#c68655';
  const skinShadow = shadeHex(skin, -24);
  const skinDeep = shadeHex(skin, -42);
  const hairCol = app.hairColor || '#171311';
  const build = Math.max(-0.5, Math.min(0.6, app.buildRatio || 0));

  const shoulderW = 40 + build * 7;
  const neckW = 14 + build * 2.8;
  const jawW = 18.5 + build * 2.2;
  const uid = `pp_${String(player?.id || player?.name || 'x').replace(/[^a-zA-Z0-9]/g, '')}_${size}`;

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: rounded,
        overflow: 'hidden',
        flexShrink: 0,
        border: `1.5px solid ${secondary}66`,
        boxShadow: `0 4px 12px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.18)`,
        background: '#0d121d',
        ...style,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        style={{ display: 'block' }}
        aria-label={player?.name || 'Player portrait'}
      >
        <defs>
          <radialGradient id={`${uid}_bg`} cx="50%" cy="32%" r="72%">
            <stop offset="0%" stopColor={primary} stopOpacity="0.92" />
            <stop offset="58%" stopColor={shadeHex(primary, -38)} stopOpacity="0.96" />
            <stop offset="100%" stopColor="#090d16" stopOpacity="1" />
          </radialGradient>
          <linearGradient id={`${uid}_jersey`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primary} />
            <stop offset="100%" stopColor={shadeHex(primary, -32)} />
          </linearGradient>
          <linearGradient id={`${uid}_face`} x1="25%" y1="10%" x2="80%" y2="95%">
            <stop offset="0%" stopColor={shadeHex(skin, 12)} />
            <stop offset="60%" stopColor={skin} />
            <stop offset="100%" stopColor={skinShadow} />
          </linearGradient>
        </defs>

        {/* Arena spotlight backdrop */}
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}_bg)`} />
        <ellipse cx="50" cy="24" rx="44" ry="20" fill={secondary} opacity="0.14" />
        <path d="M 0 86 L 100 72 L 100 100 L 0 100 Z" fill={secondary} opacity="0.08" />

        {/* Back hair volume for long styles (dreads / braids / fro) */}
        {app.hairStyle === 'fro' && (
          <ellipse cx="50" cy="34" rx="27" ry="23" fill={hairCol} />
        )}
        {(app.hairStyle === 'dreads' || app.hairStyle === 'braids') && (
          <g fill={hairCol}>
            {[-20, -14, -8, 8, 14, 20].map((dx, i) => (
              <rect key={i} x={50 + dx - 3} y="30" width="6" height={app.hairStyle === 'dreads' ? 36 : 30} rx="3" />
            ))}
          </g>
        )}

        {/* Shoulders & Jersey Torso */}
        <path
          d={`M ${50 - shoulderW} 102 Q ${50 - shoulderW * 0.92} 76 ${50 - neckW * 0.85} 71 L ${50 + neckW * 0.85} 71 Q ${50 + shoulderW * 0.92} 76 ${50 + shoulderW} 102 Z`}
          fill={skin}
        />
        {/* Tank Jersey */}
        <path
          d={`M ${50 - shoulderW * 0.78} 102 L ${50 - shoulderW * 0.62} 73 L ${50 - neckW * 0.72} 70 L 50 82 L ${50 + neckW * 0.72} 70 L ${50 + shoulderW * 0.62} 73 L ${50 + shoulderW * 0.78} 102 Z`}
          fill={`url(#${uid}_jersey)`}
        />
        {/* V-Neck Collar Trim */}
        <path
          d={`M ${50 - neckW * 0.75} 70 L 50 83 L ${50 + neckW * 0.75} 70`}
          fill="none"
          stroke={secondary}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path
          d={`M ${50 - neckW * 0.65} 70 L 50 80.5 L ${50 + neckW * 0.65} 70`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.1"
          opacity="0.7"
        />
        {/* Shoulder strap side stripes */}
        <path
          d={`M ${50 - shoulderW * 0.62} 73 L ${50 - shoulderW * 0.76} 102`}
          stroke={secondary}
          strokeWidth="2.4"
          opacity="0.88"
        />
        <path
          d={`M ${50 + shoulderW * 0.62} 73 L ${50 + shoulderW * 0.76} 102`}
          stroke={secondary}
          strokeWidth="2.4"
          opacity="0.88"
        />
        {/* Chest jersey number */}
        {showNumber && (
          <text
            x="50"
            y="95.5"
            textAnchor="middle"
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Inter, Arial Black, sans-serif"
            fill="#ffffff"
            stroke="rgba(0,0,0,0.45)"
            strokeWidth="0.9"
          >
            {jerseyNum}
          </text>
        )}

        {/* Neck + cast shadow */}
        <rect x={50 - neckW / 2} y="56" width={neckW} height="20" rx="5" fill={skinShadow} />
        <ellipse cx="50" cy="64" rx={neckW * 0.48} ry="5" fill={skinDeep} opacity="0.45" />

        {/* Ears */}
        <ellipse cx={50 - jawW - 1} cy="45" rx="3.4" ry="5.6" fill={skinShadow} />
        <ellipse cx={50 + jawW + 1} cy="45" rx="3.4" ry="5.6" fill={skinShadow} />

        {/* Head shape */}
        <path
          d={`M ${50 - jawW} 37 C ${50 - jawW} 20, ${50 + jawW} 20, ${50 + jawW} 37 L ${50 + jawW * 0.92} 50 C ${50 + jawW * 0.8} 63, ${50 + 6} 66, 50 66 C ${50 - 6} 66, ${50 - jawW * 0.8} 63, ${50 - jawW * 0.92} 50 Z`}
          fill={`url(#${uid}_face)`}
        />

        {/* Facial Hair */}
        {app.facialHair === 'stubble' && (
          <path
            d={`M ${50 - jawW * 0.84} 49 C ${50 - jawW * 0.72} 62, ${50 - 6} 65.5, 50 65.5 C ${50 + 6} 65.5, ${50 + jawW * 0.72} 62, ${50 + jawW * 0.84} 49 L ${50 + jawW * 0.72} 53 C ${50 + 7} 61, ${50 - 7} 61, ${50 - jawW * 0.72} 53 Z`}
            fill={hairCol}
            opacity="0.32"
          />
        )}
        {app.facialHair === 'goatee' && (
          <path
            d="M 42 54 Q 50 51 58 54 L 56 64 Q 50 67.5 44 64 Z"
            fill={hairCol}
            opacity="0.86"
          />
        )}
        {app.facialHair === 'full_beard' && (
          <path
            d={`M ${50 - jawW * 0.9} 46 C ${50 - jawW * 0.88} 62, ${50 - 8} 68, 50 68 C ${50 + 8} 68, ${50 + jawW * 0.88} 62, ${50 + jawW * 0.9} 46 L ${50 + jawW * 0.65} 53 Q 50 57 ${50 - jawW * 0.65} 53 Z`}
            fill={hairCol}
            opacity="0.92"
          />
        )}
        {app.facialHair === 'bushy_beard' && (
          <path
            d={`M ${50 - jawW * 0.98} 45 C ${50 - jawW * 1.04} 64, ${50 - 10} 73.5, 50 74 C ${50 + 10} 73.5, ${50 + jawW * 1.04} 64, ${50 + jawW * 0.98} 45 L ${50 + jawW * 0.62} 52 Q 50 55 ${50 - jawW * 0.62} 52 Z`}
            fill={hairCol}
          />
        )}

        {/* Eyes & Eyebrows */}
        <path d="M 38.5 39.5 Q 42.5 37.8 46.2 39.6" stroke={hairCol} strokeWidth="2.1" strokeLinecap="round" fill="none" />
        <path d="M 53.8 39.6 Q 57.5 37.8 61.5 39.5" stroke={hairCol} strokeWidth="2.1" strokeLinecap="round" fill="none" />
        <ellipse cx="42.4" cy="43.2" rx="2.7" ry="1.8" fill="#ffffff" />
        <ellipse cx="57.6" cy="43.2" rx="2.7" ry="1.8" fill="#ffffff" />
        <circle cx="42.6" cy="43.2" r="1.45" fill="#181210" />
        <circle cx="57.4" cy="43.2" r="1.45" fill="#181210" />
        <circle cx="42.1" cy="42.7" r="0.45" fill="#ffffff" />
        <circle cx="56.9" cy="42.7" r="0.45" fill="#ffffff" />

        {/* Nose & Mouth */}
        <path d="M 50 43.5 L 48.8 50.2 Q 50 51.4 51.6 50.2" stroke={skinDeep} strokeWidth="1.45" strokeLinecap="round" fill="none" />
        <path d="M 45.2 56.2 Q 50 57.8 54.8 56.2" stroke={skinDeep} strokeWidth="1.65" strokeLinecap="round" fill="none" />

        {/* Hairstyles */}
        {app.hairStyle === 'buzz' && (
          <path
            d={`M ${50 - jawW * 0.94} 36 C ${50 - jawW * 0.9} 21, ${50 + jawW * 0.9} 21, ${50 + jawW * 0.94} 36 C ${50 + jawW * 0.72} 29.5, ${50 - jawW * 0.72} 29.5, ${50 - jawW * 0.94} 36 Z`}
            fill={hairCol}
            opacity="0.88"
          />
        )}
        {app.hairStyle === 'fade' && (
          <path
            d={`M ${50 - jawW * 0.94} 36 L ${50 - jawW * 0.95} 26 C ${50 - jawW * 0.65} 18, ${50 + jawW * 0.65} 18, ${50 + jawW * 0.95} 26 L ${50 + jawW * 0.94} 36 L ${50 + jawW * 0.78} 30 L ${50 - jawW * 0.78} 30 Z`}
            fill={hairCol}
          />
        )}
        {app.hairStyle === 'curly' && (
          <g fill={hairCol}>
            <circle cx="36" cy="27" r="7" />
            <circle cx="44" cy="22" r="8" />
            <circle cx="53" cy="21" r="8.5" />
            <circle cx="62" cy="25" r="7.5" />
            <circle cx="67" cy="31" r="5.5" />
            <circle cx="33" cy="32" r="5.5" />
          </g>
        )}
        {app.hairStyle === 'wavy' && (
          <path
            d={`M ${50 - jawW} 37 C ${50 - jawW - 3} 22, ${50 - 8} 16, 51 17 C ${50 + 16} 17, ${50 + jawW + 3} 23, ${50 + jawW} 37 C ${50 + jawW * 0.75} 29, ${50 + 4} 27, ${50 - 8} 30 C ${50 - 14} 32, ${50 - jawW * 0.8} 31, ${50 - jawW} 37 Z`}
            fill={hairCol}
          />
        )}
        {app.hairStyle === 'mohawk' && (
          <path d="M 44 31 L 45 13 Q 50 10 55 13 L 56 31 Z" fill={hairCol} />
        )}
        {(app.hairStyle === 'braids' || app.hairStyle === 'dreads') && (
          <path
            d={`M ${50 - jawW * 0.95} 34 C ${50 - jawW * 0.85} 19, ${50 + jawW * 0.85} 19, ${50 + jawW * 0.95} 34 L ${50 + jawW * 0.76} 29 L ${50 - jawW * 0.76} 29 Z`}
            fill={hairCol}
          />
        )}
        {app.hairStyle === 'bald' && (
          <ellipse cx="45" cy="25" rx="6" ry="2.2" fill="#ffffff" opacity="0.22" />
        )}

        {/* Headband */}
        {app.headband && (
          <g>
            <rect x={50 - jawW - 0.5} y="29.5" width={(jawW + 0.5) * 2} height="5.2" rx="1.8" fill={primary} stroke={secondary} strokeWidth="0.9" />
            <circle cx="50" cy="32.1" r="1.4" fill={secondary} />
          </g>
        )}
      </svg>

      {showOvr && player?.ovr != null && (
        <span
          style={{
            position: 'absolute',
            bottom: 3,
            right: 3,
            fontSize: Math.max(9, Math.round(size * 0.16)),
            fontWeight: 900,
            lineHeight: 1,
            padding: '2px 4px',
            borderRadius: 4,
            background: 'rgba(8, 12, 22, 0.86)',
            color: player.ovr >= 90 ? '#fbbf24' : player.ovr >= 82 ? '#38bdf8' : '#e2e8f0',
            border: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          {player.ovr}
        </span>
      )}
    </div>
  );
}
