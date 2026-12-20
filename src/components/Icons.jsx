// Hand-drawn style icons that match the app's own art: soft brown outline, cream fill, pink accents.
// (Used instead of the phone's built-in emoji, which look different on every phone.)

const LINE = '#8a6450', CREAM = '#fff8ee', PINK = '#f4a3b0', PINK_DARK = '#e5899a';
const base = { fill: 'none', stroke: LINE, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };

function Svg({ size = '100%', children, label }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} {...base}>
      {children}
    </svg>
  );
}

// a speech bubble with a little heart (talk about today)
export function IconMurmur(p) {
  return (
    <Svg {...p}>
      <path d="M10 9h28a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H22l-8 6v-6h-4a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5Z" fill={CREAM} />
      <path d="M13 17h11M13 23h8" />
      <path d="M33.5 26.5c-3.6-2.4-5.5-4.2-5.5-6.3a2.6 2.6 0 0 1 5.5-1.2 2.6 2.6 0 0 1 5.5 1.2c0 2.1-1.9 3.9-5.5 6.3Z" fill={PINK} stroke={PINK_DARK} strokeWidth="1.6" />
    </Svg>
  );
}

// a rice bowl with a heart on it (eat something together)
export function IconFeed(p) {
  return (
    <Svg {...p}>
      <path d="M9 24c0-7 6.7-12 15-12s15 5 15 12" fill={CREAM} />
      <path d="M17 18.5h.01M23 16h.01M29 18h.01M20.5 21h.01M27 21.5h.01" strokeWidth="2.6" />
      <path d="M6 24h36c0 9-7 15-18 15S6 33 6 24Z" fill={CREAM} />
      <path d="M17 39.5h14" />
      <path d="M24 34.5c-3-2-4.5-3.5-4.5-5.2a2.2 2.2 0 0 1 4.5-1 2.2 2.2 0 0 1 4.5 1c0 1.7-1.5 3.2-4.5 5.2Z" fill={PINK} stroke={PINK_DARK} strokeWidth="1.6" />
    </Svg>
  );
}

// a flower with a paint brush (colour today's flower)
export function IconPaint(p) {
  return (
    <Svg {...p}>
      <path d="M20 40V27" />
      <path d="M20 35c-4.5 0-7-2.5-7.5-6 4 0 6.6 2 7.5 6Z" fill="#cfe3b4" />
      {[0, 72, 144, 216, 288].map(a => (
        <ellipse key={a} cx="20" cy="11.5" rx="4.6" ry="6" fill={a % 144 ? CREAM : '#fde0e4'} transform={`rotate(${a} 20 18)`} />
      ))}
      <circle cx="20" cy="18" r="3.6" fill="#ffd77a" />
      <path d="M41 9 31.5 24.5" strokeWidth="2.6" />
      <path d="M31.5 24.5c-2.6.2-4.4 2-4.4 4.6 0 1.5-.8 2.6-2.1 3.2 3.8 1.4 8.2-.4 8.6-4.7Z" fill={PINK} stroke={LINE} />
    </Svg>
  );
}

// a little padlock
export function IconLock(p) {
  return (
    <Svg {...p}>
      <path d="M16 21v-5a8 8 0 0 1 16 0v5" />
      <rect x="11" y="21" width="26" height="20" rx="5" fill={CREAM} />
      <path d="M24 29v4" strokeWidth="3" />
    </Svg>
  );
}

// a round tick
export function IconDone(p) {
  return (
    <Svg {...p}>
      <circle cx="24" cy="24" r="17" fill={PINK} stroke={PINK_DARK} />
      <path d="m16 24.5 5.5 5.5L33 18.5" stroke="#fff" strokeWidth="3.6" />
    </Svg>
  );
}

const TASK_ICONS = { murmur: IconMurmur, feed: IconFeed, paint: IconPaint };

// a task's icon, with a small tick (done) or padlock (not yet) badge in the corner
export function TaskIcon({ id, done, locked, size = '1rem' }) {
  const Main = TASK_ICONS[id] || IconMurmur;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <Main />
      {(done || locked) && (
        <div style={{ position: 'absolute', right: '-12%', bottom: '-10%', width: '52%', height: '52%', background: '#fffaf1', borderRadius: '50%', padding: '6%' }}>
          {done ? <IconDone label="已完成" /> : <IconLock label="還沒解鎖" />}
        </div>
      )}
    </div>
  );
}
