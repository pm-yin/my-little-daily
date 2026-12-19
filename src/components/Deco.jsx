import { Creature } from './ui';
import { DECO_MAP } from '../lib/decor';

// Hand-drawn style wall decorations (SVG, so they stay crisp at any size).
const WOOD = '#c89b6d', WOOD_D = '#a87b52', LINE = '#9a7556';

const SVGS = {
  frame: (
    <svg viewBox="0 0 100 125">
      <path d="M30 22 L50 5 L70 22" fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="50" cy="5" r="3" fill={WOOD_D} />
      <rect x="10" y="20" width="80" height="100" rx="6" fill={WOOD} />
      <rect x="14" y="24" width="72" height="92" rx="4" fill="#dcb489" />
      <rect x="20" y="30" width="60" height="80" rx="2" fill="#fbf4e8" />
      <rect x="25" y="35" width="50" height="70" fill="#dbeef0" />
      <circle cx="62" cy="52" r="7" fill="#f7d58b" />
      <path d="M25 92 Q38 70 52 86 Q62 74 75 84 V105 H25Z" fill="#9cc391" />
      <path d="M25 98 Q45 84 75 96 V105 H25Z" fill="#84b07a" />
    </svg>
  ),
  heart: (
    <svg viewBox="0 0 100 90">
      <path d="M50 84 C20 62 4 46 4 28 C4 14 15 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C85 4 96 14 96 28 C96 46 80 62 50 84Z" fill="#f4a7a3" stroke="#e48b86" strokeWidth="3" />
      <ellipse cx="27" cy="25" rx="9" ry="6" fill="#fff" opacity=".55" transform="rotate(-30 27 25)" />
    </svg>
  ),
  star: (
    <svg viewBox="0 0 100 100">
      <polygon points="50,8 61.8,35.8 91.9,38.4 69,58.2 75.9,87.6 50,72 24.1,87.6 31,58.2 8.1,38.4 38.2,35.8" fill="#f8d77e" stroke="#eebd52" strokeWidth="6" strokeLinejoin="round" />
      <ellipse cx="42" cy="40" rx="6" ry="4" fill="#fff" opacity=".6" transform="rotate(-30 42 40)" />
    </svg>
  ),
  plant: (
    <svg viewBox="0 0 100 120">
      <ellipse cx="50" cy="38" rx="10" ry="28" fill="#8fb581" />
      <ellipse cx="33" cy="48" rx="9" ry="22" fill="#a9c99a" transform="rotate(-38 33 48)" />
      <ellipse cx="67" cy="48" rx="9" ry="22" fill="#a9c99a" transform="rotate(38 67 48)" />
      <ellipse cx="40" cy="30" rx="7" ry="18" fill="#9cc08d" transform="rotate(-15 40 30)" />
      <ellipse cx="61" cy="32" rx="7" ry="17" fill="#84ad77" transform="rotate(18 61 32)" />
      <path d="M26 72 H74 L68 116 H32 Z" fill="#d98f6b" />
      <rect x="22" y="64" width="56" height="11" rx="4" fill="#e3a07f" />
      <path d="M36 88 Q50 94 64 88" stroke="#c47a58" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  ),
  cloud: (
    <svg viewBox="0 0 100 60">
      <path d="M20 54 A15 15 0 0 1 18 25 A20 20 0 0 1 55 14 A16 16 0 0 1 80 26 A14 14 0 0 1 82 54 Z" fill="#fff" stroke="#e6d6c6" strokeWidth="2.5" />
      <ellipse cx="36" cy="28" rx="8" ry="4" fill="#f2f7fb" />
    </svg>
  ),
  bunting: (
    <svg viewBox="0 0 200 64">
      <path d="M4 10 Q100 34 196 10" stroke={LINE} strokeWidth="2.5" fill="none" />
      {[[20, 13.7, '#f4a7a3'], [50, 18.8, '#f8d77e'], [80, 21.5, '#b4c5ae'], [110, 21.9, '#a9c8e8'], [140, 19.9, '#f4a7a3'], [170, 15.6, '#f8d77e']].map(([x, y, c]) => (
        <path key={x} d={`M${x - 12} ${y} L${x + 12} ${y} L${x} ${y + 34} Z`} fill={c} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      ))}
    </svg>
  ),
  shelf: (
    <svg viewBox="0 0 200 44">
      <path d="M26 20 H42 L26 40 Z" fill={WOOD_D} />
      <path d="M174 20 H158 L174 40 Z" fill={WOOD_D} />
      <rect x="4" y="8" width="192" height="12" rx="3" fill={WOOD} />
      <rect x="4" y="17" width="192" height="4" rx="2" fill={WOOD_D} />
    </svg>
  ),
  lights: (
    <svg viewBox="0 0 200 56">
      <path d="M4 8 Q100 40 196 8" stroke="#7d6a5a" strokeWidth="2" fill="none" />
      {[[24, 14, '#f8d77e'], [56, 20.6, '#f4a7a3'], [88, 23.8, '#bfe0b3'], [120, 23.3, '#f8d77e'], [152, 19.3, '#a9c8e8'], [184, 11.7, '#f4a7a3']].map(([x, y, c]) => (
        <g key={x}>
          <circle cx={x} cy={y + 13} r="13" fill={c} opacity=".28" />
          <rect x={x - 3.5} y={y - 1} width="7" height="6" rx="1.5" fill="#8c7a6a" />
          <ellipse cx={x} cy={y + 13} rx="6" ry="8.5" fill={c} />
          <ellipse cx={x - 2} cy={y + 10} rx="1.8" ry="3" fill="#fff" opacity=".7" />
        </g>
      ))}
    </svg>
  ),
  hanging: (
    <svg viewBox="0 0 100 160">
      <path d="M50 3 L28 60 M50 3 L72 60" stroke={LINE} strokeWidth="1.8" fill="none" />
      <circle cx="50" cy="4" r="3" fill={WOOD_D} />
      {[[34, 52, -30], [46, 46, -8], [58, 47, 12], [68, 54, 34]].map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx="6" ry="13" fill="#8fb581" transform={`rotate(${r} ${x} ${y})`} />)}
      <path d="M36 80 Q26 112 36 152" stroke="#7fa874" strokeWidth="2.5" fill="none" />
      <path d="M62 82 Q74 110 64 138" stroke="#7fa874" strokeWidth="2.5" fill="none" />
      {[[31, 96, -40], [38, 112, 30], [29, 128, -35], [35, 146, 25], [68, 98, 35], [70, 116, -30], [65, 132, 30]].map(([x, y, r]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="5" ry="8" fill="#a9c99a" transform={`rotate(${r} ${x} ${y})`} />)}
      <path d="M24 58 H76 Q74 88 50 90 Q26 88 24 58Z" fill="#e8c9a8" />
      <path d="M24 58 H76 Q76 64 74 66 H26 Q24 64 24 58Z" fill="#f2dcc2" />
      <path d="M32 74 Q50 80 68 74" stroke="#d4ae88" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="44" fill="#fffaf2" stroke={WOOD} strokeWidth="8" />
      {[0, 90, 180, 270].map(a => <circle key={a} cx={50 + 33 * Math.sin(a * Math.PI / 180)} cy={50 - 33 * Math.cos(a * Math.PI / 180)} r="3.2" fill={WOOD_D} />)}
      {[30, 60, 120, 150, 210, 240, 300, 330].map(a => <circle key={a} cx={50 + 33 * Math.sin(a * Math.PI / 180)} cy={50 - 33 * Math.cos(a * Math.PI / 180)} r="1.8" fill="#d6bfa6" />)}
      <path d="M50 50 L50 26" stroke="#6b4a3a" strokeWidth="4" strokeLinecap="round" />
      <path d="M50 50 L68 58" stroke="#6b4a3a" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="50" r="4" fill="#f4a7a3" />
    </svg>
  ),
  moon: (
    <svg viewBox="0 0 100 100">
      <path d="M60 8 A42 42 0 1 0 92 66 A34 34 0 1 1 60 8 Z" fill="#f8d77e" stroke="#eebd52" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="34" cy="62" r="4" fill="#eebd52" opacity=".6" />
      <circle cx="46" cy="78" r="2.6" fill="#eebd52" opacity=".6" />
      <circle cx="80" cy="22" r="2.6" fill="#fff3c4" />
      <circle cx="88" cy="40" r="1.8" fill="#fff3c4" />
    </svg>
  ),
  window: (
    <svg viewBox="0 0 100 120">
      <defs>
        <linearGradient id="deco-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe6f0" />
          <stop offset="1" stopColor="#f6e7cf" />
        </linearGradient>
      </defs>
      <path d="M12 114 V50 A38 38 0 0 1 88 50 V114 Z" fill={WOOD} />
      <path d="M20 108 V52 A30 30 0 0 1 80 52 V108 Z" fill="url(#deco-sky)" />
      <path d="M20 96 Q36 84 50 94 Q64 82 80 92 V108 H20Z" fill="#b6d3a6" />
      <path d="M50 22 V108 M20 72 H80" stroke={WOOD} strokeWidth="5" />
      <rect x="6" y="106" width="88" height="10" rx="3" fill={WOOD_D} />
    </svg>
  ),
};

export default function Deco({ id, pet, style }) {
  const d = DECO_MAP[id];
  if (!d) return null;
  if (id === 'pet') return <Creature pet={pet} style={{ ...style, animation: 'none' }} />;
  return <div className="deco" style={style}>{SVGS[id]}</div>;
}
