import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import JellyCreature from '../components/Jelly';
const Creature3D = lazy(() => import('../components/Creature3D'));
import { bakeCreature } from '../lib/creatureArt';
import { art } from '../lib/art';
import { play } from '../lib/sound';
import { tap as haptic } from '../lib/platform';

// The drawn food becomes a die-cut cardboard piece (like the Unity version's stacked layers) that you
// drag to the creature's mouth. It opens its mouth when the food comes close and takes a bite each
// time the food touches it: the bite is cut out of your drawing and crumbs fall. Three bites and
// it's gone. "直接餵牠" does the same without dragging.

const FOOD_W = 2.8;          // rem
const THICK = 9;             // cardboard thickness, px at the 256 px drawing size
const EDGE = 7;              // white paper border around the drawing
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const CHEW = [['chew', 0], ['chew2', 0.15], ['chew', 0.3], ['chew2', 0.45], ['chew', 0.6]];
let crumbId = 0;

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

// Fill every hole the outside can't reach, so an outline drawing is cut out as one solid piece
// of card (the inside shows as plain card) instead of a thin ring.
function solidify(g, W, H) {
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const out = new Uint8Array(W * H), stack = [];
  const push = (x, y) => { const k = y * W + x; if (!out[k] && d[k * 4 + 3] < 128) { out[k] = 1; stack.push(k); } };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (stack.length) {
    const k = stack.pop(), x = k % W, y = (k - x) / W;
    if (x > 0) push(x - 1, y); if (x < W - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < H - 1) push(x, y + 1);
  }
  for (let k = 0; k < W * H; k++) if (!out[k] && d[k * 4 + 3] < 255) { d[k * 4] = 255; d[k * 4 + 1] = 250; d[k * 4 + 2] = 241; d[k * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
}

// Drawing (transparent PNG) -> cardboard canvas: trimmed, white paper border, darker layers below for thickness.
async function makeCardboard(src) {
  const im = await loadImg(src);
  const S = im.width;
  const t = document.createElement('canvas'); t.width = t.height = S;
  const tg = t.getContext('2d'); tg.drawImage(im, 0, 0);
  const a = tg.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (a[(y * S + x) * 4 + 3] > 16) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, m = EDGE + 2;
  const W = w + m * 2, H = h + m * 2 + THICK;
  // white silhouette, grown by EDGE
  const sil = document.createElement('canvas'); sil.width = W; sil.height = H;
  const sg = sil.getContext('2d');
  for (let i = 0; i < 24; i++) { const ang = i / 24 * Math.PI * 2; sg.drawImage(t, x0, y0, w, h, m + Math.cos(ang) * EDGE, m + Math.sin(ang) * EDGE, w, h); }
  sg.drawImage(t, x0, y0, w, h, m, m, w, h);
  sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#fffaf1'; sg.fillRect(0, 0, W, H);
  solidify(sg, W, H);
  const side = document.createElement('canvas'); side.width = W; side.height = H;
  const dg = side.getContext('2d'); dg.drawImage(sil, 0, 0);
  dg.globalCompositeOperation = 'source-in'; dg.fillStyle = '#c9ae8f'; dg.fillRect(0, 0, W, H);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let k = THICK; k >= 1; k--) g.drawImage(side, 0, k);    // the cardboard edge
  g.drawImage(sil, 0, 0);
  g.drawImage(t, x0, y0, w, h, m, m, w, h);
  return c;
}

// bites: how many bites it takes; full: it is already full (one nibble, then it stops)
export default function FeedScene({ pet, food, guess, bites: BITES = 3, full = false, onFinished, use3d: want3d = true, mood }) {
  const [no3d, setNo3d] = useState(false);
  const use3d = want3d && !no3d;
  const scene = useRef(null);
  const cv = useRef(null);
  const video = useRef(null);
  const api = useRef(null);
  const drag = useRef(null);
  const busy = useRef(false);
  const lastMove = useRef(0);
  const [ready, setReady] = useState(false);
  const [pos, setPos] = useState(null);        // food centre, px inside the scene
  const [moving, setMoving] = useState(false); // follow the finger without easing
  const [near, setNear] = useState(false);
  const [bites, setBites] = useState(0);
  const [crumbs, setCrumbs] = useState([]);
  const [say, setSay] = useState('');
  const [camera, setCamera] = useState(false);
  const bitesRef = useRef(0);

  // the creature says what the drawing is, once it has guessed (before the first bite only)
  useEffect(() => {
    if (!guess) return undefined;
    let alive = true;
    guess.then(r => {
      if (!alive || r === null || full || bitesRef.current > 0) return;   // null: the model could not run, stay quiet
      setSay(r.zh ? `這是${r.zh}對吧？看起來好好吃！` : '這是什麼呢？看起來好好吃！');
    });
    return () => { alive = false; };
  }, [guess, full]);

  // build the cardboard food and put it up and to the side
  useEffect(() => {
    let alive = true;
    ['aah', 'chew', 'chew2', 'love'].forEach(f => bakeCreature(pet, f).catch(() => {}));   // no flicker on the first bite
    makeCardboard(food).then(c => {
      if (!alive || !c || !cv.current) return;
      const d = cv.current;
      d.width = c.width; d.height = c.height;
      d.getContext('2d').drawImage(c, 0, 0);
      const r = scene.current.getBoundingClientRect();
      setPos({ x: r.width * 0.7, y: r.height * 0.3 });
      setReady(true);
      lastMove.current = performance.now();
      if (full) setSay('我好飽喔……只吃一小口就好');
    });
    return () => { alive = false; };
  }, [food, pet, full]);

  // camera background (optional)
  useEffect(() => {
    if (!camera) return;
    let stream, alive = true;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(s => { stream = s; if (alive && video.current) { video.current.srcObject = s; video.current.play?.().catch(() => {}); } else s.getTracks().forEach(t => t.stop()); })
      .catch(() => { if (alive) { setCamera(false); setSay('沒有相機權限，先用房間背景'); } });
    return () => { alive = false; stream?.getTracks().forEach(t => t.stop()); };
  }, [camera]);

  // nobody feeding? it looks at the food
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      if (busy.current || drag.current || bitesRef.current >= BITES || performance.now() - lastMove.current < 4500) return;
      lastMove.current = performance.now();
      const m = api.current?.mouth(), f = cv.current?.getBoundingClientRect();
      if (m && f) api.current.perform('look', [[f.left + f.width / 2 < m.x ? 'lookL' : 'lookR', 0]], null, 0.6);
    }, 1000);
    return () => clearInterval(id);
  }, [ready, BITES]);

  // at = the food centre (client px) when it is ahead of what is drawn, e.g. while dragging
  const geometry = at => {
    const m = api.current?.mouth();
    const r = cv.current.getBoundingClientRect();
    const fc = at || { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const f = { left: fc.x - r.width / 2, top: fc.y - r.height / 2, width: r.width, height: r.height };
    if (!m) return { fc, f, dist: Infinity };
    return { m, f, fc, dist: Math.hypot(fc.x - m.x, fc.y - m.y), reach: Math.min(f.width, f.height) * 0.45 + m.w * 0.1 };
  };

  // cut a bite out of the food on the side facing the mouth
  const cutBite = (f, m, last) => {
    const c = cv.current, g = c.getContext('2d');
    const k = c.width / f.width;
    let dx = m.x - (f.left + f.width / 2), dy = m.y - (f.top + f.height / 2);
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const a = g.getImageData(0, 0, c.width, c.height).data;
    const cx = c.width / 2, cy = c.height / 2;
    let ex = cx, ey = cy;
    for (let s = 0; s < Math.max(c.width, c.height); s += 2) {
      const x = Math.round(cx + dx * s), y = Math.round(cy + dy * s);
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) break;
      if (a[(y * c.width + x) * 4 + 3] > 20) { ex = x; ey = y; }
    }
    const R = Math.min(c.width, c.height) * 0.36;
    // crumbs in the colours around the bite
    const cols = [];
    for (let i = 0; i < 40 && cols.length < 7; i++) {
      const x = Math.round(ex - dx * R * 0.5 + rand(-R, R) * 0.6), y = Math.round(ey - dy * R * 0.5 + rand(-R, R) * 0.6);
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
      const o = (y * c.width + x) * 4;
      if (a[o + 3] > 120) cols.push(`rgb(${a[o]},${a[o + 1]},${a[o + 2]})`);
    }
    if (last) g.clearRect(0, 0, c.width, c.height);
    else {
      g.save(); g.globalCompositeOperation = 'destination-out';
      const bx = ex - dx * R * 0.05, by = ey - dy * R * 0.05;
      for (const [ox, oy, rr] of [[0, 0, R], [-dy * R * 0.75, dx * R * 0.75, R * 0.62], [dy * R * 0.75, -dx * R * 0.75, R * 0.62]]) {
        g.beginPath(); g.arc(bx + ox, by + oy, rr, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    const sr = scene.current.getBoundingClientRect();
    const px = f.left + ex / k - sr.left, py = f.top + ey / k - sr.top;
    const made = (cols.length ? cols : ['#d9b48a']).concat(cols.slice(0, 3)).map(color => ({ id: ++crumbId, x: px + rand(-12, 12), y: py + rand(-8, 8), dx: rand(-40, 40), size: rand(5, 11), color }));
    setCrumbs(list => [...list, ...made]);
    const ids = new Set(made.map(i => i.id));
    setTimeout(() => setCrumbs(list => list.filter(i => !ids.has(i.id))), 1300);
  };

  const bite = at => {
    const { m, f, fc } = geometry(at);
    if (!m || busy.current) return;
    busy.current = true;
    drag.current = null; setMoving(false); setNear(false);
    const n = bitesRef.current + 1;
    bitesRef.current = n; setBites(n);
    const last = n >= BITES;
    play('eat'); haptic();
    api.current.perform('chomp', CHEW, null, 0.15);
    cutBite(f, m, last && !full);   // full: the rest of the food is left over
    if (full) {
      setTimeout(() => {
        api.current?.perform('shake', [['nervous', 0]], null, 1.2);
        setSay('吃不下了～肚子好撐');
        setTimeout(onFinished, 1600);
      }, 950);
      return;
    }
    if (!last) {
      // the food bounces back a little; bring it again for the next bite
      const sr = scene.current.getBoundingClientRect();
      let vx = fc.x - m.x, vy = fc.y - m.y; const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
      if (vy > -0.2) { vy = -0.6; vx = vx >= 0 ? 0.8 : -0.8; }
      const back = f.width * 1.2;
      setPos({ x: clamp(fc.x - sr.left + vx * back, f.width / 2, sr.width - f.width / 2), y: clamp(fc.y - sr.top + vy * back, f.height / 2, sr.height - f.height / 2) });
      setSay(['好吃！', '再一口～'][n - 1] || '');
      setTimeout(() => { busy.current = false; }, 900);
    } else {
      setTimeout(() => {
        api.current?.perform('yum', [['love', 0]], 'heart', 1.5);
        api.current?.emit('heart', 0.5, 0.15, 5);
        play('complete');
        setSay('好好吃！謝謝你～');
        setTimeout(onFinished, 1500);
      }, 950);
    }
  };

  const handlers = {
    onPointerDown: e => {
      if (busy.current || bitesRef.current >= BITES) return;
      e.stopPropagation();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pos };
      setMoving(true); setSay(''); haptic();
      lastMove.current = performance.now();
    },
    onPointerMove: e => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const sr = scene.current.getBoundingClientRect();
      const p = { x: clamp(d.p.x + e.clientX - d.x, 0, sr.width), y: clamp(d.p.y + e.clientY - d.y, 0, sr.height) };
      setPos(p);
      lastMove.current = performance.now();
      const at = { x: sr.left + p.x, y: sr.top + p.y };
      const { dist, reach } = geometry(at);
      if (dist < reach) bite(at);
      else setNear(dist < reach * 2.6);
    },
    onPointerUp: e => {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null; setMoving(false); setNear(false);
    },
  };
  handlers.onPointerCancel = handlers.onPointerUp;

  // no dragging: the food flies to the mouth by itself
  const autoFeed = () => {
    if (busy.current || bitesRef.current >= BITES) return;
    const m = api.current?.mouth(); if (!m) return;
    const sr = scene.current.getBoundingClientRect();
    play('click'); setNear(true);
    setPos({ x: m.x - sr.left, y: m.y - sr.top });
    setTimeout(() => bite(), 520);
  };

  const done = bites >= BITES;
  return (
    <div ref={scene} className="feed-scene">
      {camera
        ? <video ref={video} autoPlay playsInline muted className="feed-bg" />
        : <div className="feed-bg" style={{ backgroundImage: `url(${art('bg_living')})` }} />}
      <div className="feed-creature">
        {use3d
          ? <Suspense fallback={<div style={{ width: '6.8rem', height: '7.6rem' }} />}>
              <Creature3D pet={pet} mood={mood} width={6.8} face={near ? (full ? 'nervous' : 'aah') : null} say={say} apiRef={api} idle={false} onFail={() => setNo3d(true)} />
            </Suspense>
          : <JellyCreature pet={pet} width={6.8} face={near ? (full ? 'nervous' : 'aah') : null} say={say} apiRef={api} idle={false} />}
      </div>
      <canvas ref={cv} aria-label="你畫的食物，拖到小生物嘴邊" role="img"
        className={`feed-food ${moving ? 'moving' : ''} ${ready && !(done && !full) ? '' : 'hidden'} ${done && full ? 'left-over' : ''}`}
        style={pos ? { left: pos.x, top: pos.y, width: `${FOOD_W}rem` } : { visibility: 'hidden' }}
        {...handlers} />
      {crumbs.map(c => <span key={c.id} className="crumb" style={{ left: c.x, top: c.y, width: c.size, height: c.size, background: c.color, '--dx': `${c.dx}px` }} />)}
      {!done && ready && (
        <div className="feed-hint">
          <span>{bites ? `還剩 ${BITES - bites} 口` : '把食物拖到牠嘴邊'}</span>
          <button className="btn btn-sm btn-ghost" onClick={autoFeed}>直接餵牠</button>
        </div>
      )}
      <button className={`feed-cam ${camera ? 'on' : ''}`} aria-label={camera ? '關掉 AR，改用房間背景' : '開啟 AR，用相機當背景'} aria-pressed={camera} onClick={() => { play('click'); setCamera(v => !v); }}>AR</button>
    </div>
  );
}

// If the feeding screen ever throws (say, while the camera starts), show a note instead of a blank page.
export class FeedGuard extends Component {
  constructor(props) { super(props); this.state = { broken: false }; }
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(err) { console.error('feeding screen', err); }
  render() {
    if (!this.state.broken) return this.props.children;
    return <div style={{ flex: 1, display: 'grid', placeItems: 'center', textAlign: 'center', padding: '0.6rem', fontSize: '0.38rem' }}>
      <p>畫面出了點問題。按上一頁回到小屋，再試一次就好。</p>
    </div>;
  }
}
