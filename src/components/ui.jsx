import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS, MOODS, flowerTypeOf } from '../lib/game';
import { play, unlockAudio } from '../lib/sound';
import { tap } from '../lib/platform';

import { art } from '../lib/art';

// ---------------------------------------------------------------- creature
// The Unity version tints a 3D model; here the body colour multiplies the sprite and
// belly / blush are soft overlays. Index 0 = the original colours.
export function Creature({ pet, width = 6.9, className = '', style, onTap, say }) {
  const [anim, setAnim] = useState('');
  const body = pet.body ? BODY_COLORS[pet.body] : null;
  const belly = pet.belly ? BELLY_COLORS[pet.belly] : null;
  const blush = pet.blush ? BLUSH_COLORS[pet.blush] : null;
  const h = width * 713 / 690;
  const handle = () => {
    if (!onTap) return;
    setAnim('bounce'); setTimeout(() => setAnim(''), 1400);
    play('touch'); tap(); onTap();
  };
  return (
    <div className={`creature ${anim} ${className}`} style={{ width: `${width}rem`, height: `${h}rem`, ...style }} onClick={handle}>
      <img src={art(blush ? 'creature_noblush' : 'creature')} alt="小生物" draggable="false" />
      {body && <div className="layer" style={{ background: body, opacity: 0.65 }} />}
      {belly && <div className="layer" style={{ background: `radial-gradient(ellipse 22% 17% at 50% 64%, ${belly} 0%, ${belly}cc 55%, transparent 100%)`, mixBlendMode: 'normal', opacity: .8 }} />}
      {blush && <div className="layer blush-layer" style={{ background: blush }} />}
      {say && <div className="speech" style={{ left: '50%', top: '-0.3rem', transform: 'translateX(-50%)' }}>{say}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- flower of a day
// moodTint: tint an unpainted flower with its day's mood colour (the mood calendar only). Otherwise a
// flower is white until the player paints it; the shade layer gives the white petals some light.
export function Flower({ day, size = 2, className = '', style, moodTint = false }) {
  const color = moodTint && day && day.mood ? MOODS[day.mood]?.color : null;
  const bud = !day || !day.finished;
  const type = flowerTypeOf(day);
  const m = `url(${art(`flower_${type}`)}) center / 100% 100% no-repeat`;
  const mask = { WebkitMask: m, mask: m };
  return (
    <div className={`flower ${bud ? 'bud' : ''} ${className}`} style={{ width: `${size}rem`, height: `${size * 945 / 890}rem`, ...style }}>
      <img src={art(`flower_${type}`)} alt="" draggable="false" />
      {color && !day.flower?.painted && <div className="tint" style={{ background: color, opacity: .75, ...mask }} />}
      {day?.flower?.painted && <img className="paint" src={day.flower.painted} alt="" draggable="false" style={mask} />}
      <div className="shade" style={mask} />
    </div>
  );
}

// ---------------------------------------------------------------- tab bar
const TABS = [
  { id: 'home', img: 'tab_home', label: '小屋' },
  { id: 'murmur', img: 'tab_murmur', label: '碎碎念' },
  { id: 'diary', img: 'tab_diary', label: '日記' },
  { id: 'wall', img: 'tab_wall', label: '花牆' },
];
export function TabBar({ dots = {} }) {
  const { tab, goTab } = useApp();
  return (
    <nav className="tabbar">
      {TABS.map(t => (
        <button key={t.id} className={tab === t.id ? 'on' : ''} aria-label={t.label}
          onClick={() => { unlockAudio(); if (tab !== t.id) { play('click'); tap(); } goTab(t.id); }}>
          <img src={art(t.img)} alt={t.label} draggable="false" />
          {dots[t.id] && <span className="dot" />}
        </button>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- full-screen flow
// Back: swipe from the left edge (iOS habit), Android back button, or the bottom "cancel" action.
export function Flow({ title, sub, children, actions, className = '', style, onBack }) {
  const { back } = useApp();
  const goBack = onBack || back;
  const start = useRef(null);
  const [dx, setDx] = useState(0);
  return (
    <section className={`screen flow ${className}`} style={{ ...style, transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : undefined }}>
      <div className="edge-swipe"
        onPointerDown={e => { start.current = e.clientX; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }}
        onPointerMove={e => { if (start.current != null) setDx(Math.max(0, e.clientX - start.current)); }}
        onPointerUp={() => { const d = dx; start.current = null; setDx(0); if (d > 80) goBack(); }}
        onPointerCancel={() => { start.current = null; setDx(0); }} />
      {title && (
        <header className="flow-head">
          <button className="crumb" aria-label="返回" onClick={goBack}>‹</button>
          <h1 className="page-title">{title}</h1>
          {sub && <div className="page-sub">{sub}</div>}
        </header>
      )}
      {children}
      {actions && <div className="actions">{actions}</div>}
    </section>
  );
}

// ---------------------------------------------------------------- bottom sheet
export function Sheet({ title, children, onClose }) {
  const { closeSheet } = useApp();
  const close = onClose || closeSheet;
  return (
    <div className="sheet-wrap" onClick={e => e.target === e.currentTarget && close()}>
      <div className="sheet">
        <div className="grip" />
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- drawing canvas
// Brushes: pen (solid), marker (see-through, flat tip), crayon (grainy), spray (airbrush dots);
// eraser; and a fill bucket that floods the area under your finger up to the lines around it.
// A stroke is drawn on a live layer and merged when the finger lifts, so a see-through stroke
// stays even where it crosses itself.
const BRUSHES = [
  { id: 'pen', label: '畫筆' },
  { id: 'marker', label: '麥克筆' },
  { id: 'crayon', label: '蠟筆' },
  { id: 'spray', label: '噴槍' },
  { id: 'fill', label: '油漆桶' },
  { id: 'eraser', label: '橡皮擦' },
];
const RES = 768;
const rnd = (a, b) => a + Math.random() * (b - a);
const strokeAlpha = (tool, opacity) => (tool === 'marker' ? 0.55 : 1) * opacity;

function stamp(g, tool, p, size) {
  if (tool === 'marker') {
    g.beginPath(); g.ellipse(p.x, p.y, size * 1.15, size * 0.45, -0.6, 0, Math.PI * 2); g.fill();
  } else if (tool === 'crayon') {
    // waxy grain: many small specks, denser in the middle, a few gaps
    const n = Math.ceil(size * 1.6);
    for (let i = 0; i < n; i++) {
      const r = size * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
      g.globalAlpha = rnd(0.35, 1);
      g.fillRect(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.85, rnd(1.5, 3.5), rnd(1.5, 3.5));
    }
    g.globalAlpha = 1;
  } else if (tool === 'spray') {
    const n = Math.ceil(size * 1.2);
    for (let i = 0; i < n; i++) {
      const r = size * 1.7 * Math.random() ** 1.6, a = Math.random() * Math.PI * 2;
      g.beginPath(); g.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, rnd(0.8, 2.2), 0, Math.PI * 2); g.fill();
    }
  } else {
    g.beginPath(); g.arc(p.x, p.y, size, 0, Math.PI * 2); g.fill();
  }
}
const SPACING = { pen: 0.3, marker: 0.25, crayon: 0.45, spray: 0.6, eraser: 0.3 };

// Flood fill the region around (x, y) on canvas c with the colour, at the given opacity.
// Pixels count as the same region when close in colour and alpha; the fill then grows 2 px so it
// tucks under the soft edges of the lines instead of leaving a pale seam.
function floodFill(c, x, y, color, opacity) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  const img = g.getImageData(0, 0, W, H), d = img.data;
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const i0 = (y * W + x) * 4;
  const t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  const same = i => {
    const a = d[i + 3];
    if (t[3] < 40) return a < 70;                     // empty paper: stop at any ink
    return Math.abs(a - t[3]) < 70 && Math.abs(d[i] - t[0]) + Math.abs(d[i + 1] - t[1]) + Math.abs(d[i + 2] - t[2]) < 90;
  };
  const mask = new Uint8Array(W * H);
  const stack = [x, y];
  while (stack.length) {
    const sy = stack.pop(); let sx = stack.pop();
    while (sx >= 0 && !mask[sy * W + sx] && same((sy * W + sx) * 4)) sx--;
    sx++;
    let up = false, down = false;
    while (sx < W && !mask[sy * W + sx] && same((sy * W + sx) * 4)) {
      mask[sy * W + sx] = 1;
      if (sy > 0) { const m = !mask[(sy - 1) * W + sx] && same(((sy - 1) * W + sx) * 4); if (m && !up) { stack.push(sx, sy - 1); } up = m; }
      if (sy < H - 1) { const m = !mask[(sy + 1) * W + sx] && same(((sy + 1) * W + sx) * 4); if (m && !down) { stack.push(sx, sy + 1); } down = m; }
      sx++;
    }
  }
  // grow by 2 px
  for (let pass = 0; pass < 2; pass++) {
    const prev = mask.slice();
    for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) {
      const k = yy * W + xx;
      if (!prev[k] && (prev[k - 1] || prev[k + 1] || prev[k - W] || prev[k + W])) mask[k] = 1;
    }
  }
  const o = document.createElement('canvas'); o.width = W; o.height = H;
  const og = o.getContext('2d');
  og.fillStyle = color; og.fillRect(0, 0, 1, 1);
  const [r, gg, b] = og.getImageData(0, 0, 1, 1).data;
  const out = og.createImageData(W, H), od = out.data;
  for (let k = 0; k < W * H; k++) if (mask[k]) { od[k * 4] = r; od[k * 4 + 1] = gg; od[k * 4 + 2] = b; od[k * 4 + 3] = 255; }
  og.putImageData(out, 0, 0);
  g.save(); g.globalAlpha = opacity; g.drawImage(o, 0, 0); g.restore();
  return true;
}

export function DrawPad({ color, size, opacity = 1, tool = 'pen', maskUrl, background, padRef, onStroke, initial, style, className = '' }) {
  const cv = useRef(null);
  const live = useRef(null);
  const undo = useRef([]);
  const redo = useRef([]);
  const last = useRef(null);
  const toolRef = useRef(tool);
  useEffect(() => { toolRef.current = tool; });
  useEffect(() => {
    const g = cv.current.getContext('2d');
    undo.current = [g.getImageData(0, 0, RES, RES)];
    if (padRef) padRef.current = {
      canvas: cv.current,
      undo() { if (undo.current.length > 1) { redo.current.push(undo.current.pop()); g.putImageData(undo.current.at(-1), 0, 0); } },
      redo() { const s = redo.current.pop(); if (s) { undo.current.push(s); g.putImageData(s, 0, 0); } },
      clear() { g.clearRect(0, 0, RES, RES); undo.current.push(g.getImageData(0, 0, RES, RES)); redo.current = []; },
      isEmpty() {
        const d = g.getImageData(0, 0, RES, RES).data;
        for (let i = 3; i < d.length; i += 16) if (d[i] > 16) return false;
        return true;
      },
      toDataURL(px = 512) { const o = document.createElement('canvas'); o.width = o.height = px; o.getContext('2d').drawImage(cv.current, 0, 0, px, px); return o.toDataURL('image/png'); },
    };
    if (initial) {
      const im = new Image();
      im.onload = () => { g.drawImage(im, 0, 0, RES, RES); undo.current = [g.getImageData(0, 0, RES, RES)]; };
      im.src = initial;
    }
  }, [padRef, initial]);

  const pt = e => { const r = cv.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * RES, y: (e.clientY - r.top) / r.height * RES }; };
  const commit = () => {
    const c = cv.current.getContext('2d');
    undo.current.push(c.getImageData(0, 0, RES, RES)); if (undo.current.length > 20) undo.current.splice(1, 1);
    redo.current = [];
    onStroke && onStroke();
  };
  // the context a stroke paints into: eraser cuts the picture itself, brushes paint the live layer
  const ctx = () => {
    const eraser = toolRef.current === 'eraser';
    const c = (eraser ? cv : live).current.getContext('2d');
    c.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    c.fillStyle = eraser ? '#000' : color; c.globalAlpha = 1;
    return c;
  };
  const along = (c, a, b) => {
    const t = toolRef.current, s = t === 'eraser' ? size * 1.3 : size;
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / (s * SPACING[t])));
    for (let i = 1; i <= n; i++) stamp(c, t, { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }, s);
  };
  const maskStyle = maskUrl ? { WebkitMask: `url(${maskUrl}) center / 100% 100% no-repeat`, mask: `url(${maskUrl}) center / 100% 100% no-repeat`, mixBlendMode: 'multiply' } : {};
  return (
    <div className={`drawpad ${className}`} style={{ ...style, background }}
      onPointerDown={e => {
        const p = pt(e);
        if (toolRef.current === 'fill') {
          if (floodFill(cv.current, p.x, p.y, color, opacity)) { play('brush'); commit(); }
          return;
        }
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        last.current = p;
        const t = toolRef.current;
        stamp(ctx(), t, p, t === 'eraser' ? size * 1.3 : size);
      }}
      onPointerMove={e => {
        if (!last.current) return;
        const p = pt(e);
        along(ctx(), last.current, p);
        last.current = p;
      }}
      onPointerUp={() => {
        if (!last.current) return;
        last.current = null;
        const t = toolRef.current;
        if (t !== 'eraser') {
          const c = cv.current.getContext('2d');
          c.save(); c.globalAlpha = strokeAlpha(t, opacity); c.drawImage(live.current, 0, 0); c.restore();
          live.current.getContext('2d').clearRect(0, 0, RES, RES);
        }
        play('brush'); commit();
      }}>
      <canvas ref={cv} width={RES} height={RES} style={maskUrl ? maskStyle : undefined} />
      <canvas ref={live} width={RES} height={RES} className="drawpad-live" style={{ ...maskStyle, opacity: strokeAlpha(tool, opacity) }} />
    </div>
  );
}

// Tool row + undo / redo / clear (the user's own icons) for a DrawPad.
const BRUSH_ICON = {
  pen: <path d="M4 20l1.2-4.4L16.5 4.3a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.4 18.8 4 20Zm10.5-13.6 3.1 3.1" />,
  marker: <><path d="M7 17l-2.5 2.5h4L10 18" /><path d="M7.2 16.8 6 13.5l8.5-8.5a2 2 0 0 1 2.8 0l1.7 1.7a2 2 0 0 1 0 2.8L10.5 18l-3.3-1.2Z" /></>,
  crayon: <><path d="M5 19 3.8 20.2M5 19l-.6-3.2L15 5.2l3.8 3.8L8.2 19.6 5 19Z" /><path d="M12.6 7.6l3.8 3.8M10.4 9.8l3.8 3.8" /></>,
  spray: <><rect x="6" y="9" width="7" height="12" rx="1.6" /><path d="M8 9V6.5h3V9M9.5 6.5V4.5h2.5" /><circle cx="16" cy="4" r=".6" /><circle cx="18.5" cy="5.5" r=".6" /><circle cx="16.5" cy="7" r=".6" /><circle cx="19.5" cy="8.5" r=".6" /></>,
  fill: <><path d="M4.5 11.5 11 5l7 7-6.5 6.5a1.5 1.5 0 0 1-2.1 0L4.5 13.6a1.5 1.5 0 0 1 0-2.1Z" /><path d="M8.5 3.5 11 6M4.5 12.5h13" /><path d="M20 15.5s1.6 2.1 1.6 3.1a1.6 1.6 0 0 1-3.2 0c0-1 1.6-3.1 1.6-3.1Z" /></>,
  eraser: <><path d="M9 20h11M4.7 14.3l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L11 18H8.4l-3.7-3.7Z" /><path d="M9.2 9.8l5 5" /></>,
};

export function DrawTools({ pad, tool, onTool, colorDot }) {
  const act = (fn, sfx = 'click') => () => { play(sfx); fn(); };
  return (
    <div className="draw-tools">
      <div className="draw-brushes" role="radiogroup" aria-label="畫筆">
        {BRUSHES.map(b => (
          <button key={b.id} role="radio" aria-checked={tool === b.id} aria-label={b.label} className={`brush-btn ${tool === b.id ? 'on' : ''}`}
            onClick={() => { play('click'); onTool(b.id); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#5a3a2e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{BRUSH_ICON[b.id]}</svg>
            {tool === b.id && b.id !== 'eraser' && <i style={{ background: colorDot }} />}
            <small>{b.label}</small>
          </button>
        ))}
      </div>
      <div className="draw-history">
        <button className="img-btn" aria-label="復原" onClick={act(() => pad.current.undo())}><img src={art('draw_undo')} alt="" /></button>
        <button className="img-btn" aria-label="重做" onClick={act(() => pad.current.redo())}><img src={art('draw_redo')} alt="" /></button>
        <button className="img-btn" aria-label="清除" onClick={act(() => pad.current.clear(), 'discard')}><img src={art('draw_clear')} alt="" /></button>
      </div>
    </div>
  );
}

export function Palette({ colors, value, onChange }) {
  return (
    <div className="swatches" style={{ gap: '0.14rem' }}>
      {colors.map(c => (
        <button key={c} className={`swatch ${value === c ? 'on' : ''}`} style={{ background: c, width: '0.66rem', height: '0.66rem' }}
          aria-label={c} onClick={() => { play('click'); onChange(c); }} />
      ))}
    </div>
  );
}
