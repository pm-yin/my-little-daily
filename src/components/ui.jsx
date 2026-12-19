import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS, MOODS } from '../lib/game';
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
export function Flower({ day, size = 2, className = '', style }) {
  const color = day && day.mood ? MOODS[day.mood]?.color : null;
  const bud = !day || !day.finished;
  return (
    <div className={`flower ${bud ? 'bud' : ''} ${className}`} style={{ width: `${size}rem`, height: `${size * 945 / 890}rem`, ...style }}>
      <img src={art('flower_hydrangea')} alt="" draggable="false" />
      {color && !day.flower?.painted && <div className="tint" style={{ background: color, opacity: .75 }} />}
      {day?.flower?.painted && <img className="paint" src={day.flower.painted} alt="" draggable="false" />}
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
export function DrawPad({ color, size, opacity = 1, maskUrl, background, padRef, onStroke, initial, style, className = '' }) {
  const cv = useRef(null);
  const undo = useRef([]);
  const redo = useRef([]);
  const last = useRef(null);
  const RES = 768;
  useEffect(() => {
    const g = cv.current.getContext('2d');
    undo.current = [g.getImageData(0, 0, RES, RES)];
    if (padRef) padRef.current = {
      canvas: cv.current,
      undo() { if (undo.current.length > 1) { redo.current.push(undo.current.pop()); g.putImageData(undo.current.at(-1), 0, 0); } },
      redo() { const s = redo.current.pop(); if (s) { undo.current.push(s); g.putImageData(s, 0, 0); } },
      clear() { g.clearRect(0, 0, RES, RES); undo.current = [g.getImageData(0, 0, RES, RES)]; redo.current = []; },
      isEmpty() { return undo.current.length <= 1 && !initial; },
      toDataURL(px = 512) { const o = document.createElement('canvas'); o.width = o.height = px; o.getContext('2d').drawImage(cv.current, 0, 0, px, px); return o.toDataURL('image/png'); },
    };
    if (initial) {
      const im = new Image();
      im.onload = () => { g.drawImage(im, 0, 0, RES, RES); undo.current = [g.getImageData(0, 0, RES, RES)]; };
      im.src = initial;
    }
  }, [padRef, initial]);
  const pt = e => { const r = cv.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * RES, y: (e.clientY - r.top) / r.height * RES }; };
  const dot = (g, p) => { g.beginPath(); g.arc(p.x, p.y, size, 0, Math.PI * 2); g.fill(); };
  const g = () => { const c = cv.current.getContext('2d'); c.fillStyle = color; c.globalAlpha = opacity; return c; };
  return (
    <div className={`drawpad ${className}`} style={{ ...style, background }}
      onPointerDown={e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } last.current = pt(e); dot(g(), last.current); }}
      onPointerMove={e => {
        if (!last.current) return;
        const p = pt(e), c = g(), d = Math.hypot(p.x - last.current.x, p.y - last.current.y), n = Math.max(1, Math.ceil(d / (size * 0.4)));
        for (let i = 1; i <= n; i++) dot(c, { x: last.current.x + (p.x - last.current.x) * i / n, y: last.current.y + (p.y - last.current.y) * i / n });
        last.current = p;
      }}
      onPointerUp={() => {
        if (!last.current) return;
        last.current = null;
        const c = cv.current.getContext('2d');
        undo.current.push(c.getImageData(0, 0, RES, RES)); if (undo.current.length > 15) undo.current.splice(1, 1);
        redo.current = [];
        play('brush'); onStroke && onStroke();
      }}>
      <canvas ref={cv} width={RES} height={RES}
        style={maskUrl ? { WebkitMask: `url(${maskUrl}) center / 100% 100% no-repeat`, mask: `url(${maskUrl}) center / 100% 100% no-repeat`, mixBlendMode: 'multiply' } : undefined} />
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
