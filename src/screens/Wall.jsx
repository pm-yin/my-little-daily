import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { dayKey, shortDate, MOODS, MOOD_NAMES } from '../lib/game';
import { Flower, Flow, Sheet } from '../components/ui';
import { art } from '../lib/art';
import { MonthGrid } from './Diary';
import { play } from '../lib/sound';
import { tap } from '../lib/platform';
import Deco from '../components/Deco';
import { IconLock } from '../components/Icons';
import { DECOS, DECO_MAP, THEMES, THEME_MAP, nextUnlock, lockInfo } from '../lib/decor';

export const WALL_RATIO = 4 / 3; // height / width
const FLOWER_RATIO = 945 / 890;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const MAX_ITEMS = 40;
// An item is a day's flower ({ key }) or a decoration ({ deco }).
const itemValid = (it, days) => (it.deco ? !!DECO_MAP[it.deco] : !!days[it.key]?.finished);

// Largest wall width that fits the element's content box (optionally its height too).
function useWallWidth(ref, fitHeight) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setW(Math.floor(fitHeight ? Math.min(width, height / WALL_RATIO) : width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fitHeight]);
  return w;
}

// The wall itself: shared by the tab (read-only) and the arrange flow (interactive).
export function WallBoard({ items, days, pet, theme, width, selected, onTapItem, boardRef, style, children, ...handlers }) {
  const height = width * WALL_RATIO;
  const t = THEME_MAP[theme] || THEMES[0];
  return (
    <div ref={boardRef} className="wallboard" style={{ width, height, background: t.bg, ...style }} {...handlers}>
      <div className="wall-rail" style={{ background: t.rail }} />
      {items.map(it => {
        if (!itemValid(it, days)) return null;
        const w = it.s * width, h = w * (it.deco ? DECO_MAP[it.deco].ratio : FLOWER_RATIO);
        return (
          <div key={it.id} data-id={it.id} className={`wall-item ${it.deco ? 'deco-item' : ''} ${selected === it.id ? 'on' : ''}`}
            style={{ left: it.x * width - w / 2, top: it.y * height - h / 2, width: w, height: h, transform: `rotate(${it.r}deg)` }}
            onClick={onTapItem ? () => onTapItem(it) : undefined}>
            {it.deco ? <Deco id={it.deco} pet={pet} style={{ width: w, height: h }} /> : <Flower day={days[it.key]} style={{ width: w, height: h }} />}
          </div>
        );
      })}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- tab
export default function Wall() {
  const { save, open, today, goTab, updateDay } = useApp();
  useEffect(() => { if (!save.days[today]?.wallVisited) updateDay(today, d => { d.wallVisited = true; }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [view, setView] = useState('wall');
  const todayDone = save.days[today]?.finished;
  const finished = Object.values(save.days).filter(d => d.finished);
  const items = (save.wall?.items || []).filter(i => itemValid(i, save.days));
  const inBasket = finished.length - items.filter(i => !i.deco).length;
  const next = nextUnlock(finished.length);
  const box = useRef(null);
  const W = useWallWidth(box, false);

  return (
    <section className="screen with-tabs" style={{ background: '#f7efe6' }}>
      <div className="page-head">
        <h1 className="page-title">花牆</h1>
        <div className="seg" role="tablist">
          {[['wall', '我的花牆'], ['calendar', '心情月曆']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''}
              onClick={() => { if (view !== id) { play('switch'); setView(id); } }}>{label}</button>
          ))}
        </div>
      </div>
      <div className="scroll" style={{ padding: '0.1rem 0.4rem 0.4rem' }}>
        {view === 'wall' ? (
          <>
            <div ref={box}>
              {W > 0 && (
                <WallBoard items={items} days={save.days} pet={save.pet} theme={save.wall?.theme} width={W}
                  onTapItem={it => { if (it.deco) return; play('wall'); open('day', { key: it.key }); }}>
                  {items.length === 0 && (
                    <div className="wall-empty">
                      <img src={art('sprout')} alt="" style={{ width: '1.1rem' }} />
                      <div>{finished.length ? '花籃裡有花了，把它們掛上牆吧' : '完成一天的碎碎念，就會長出第一朵花'}</div>
                    </div>
                  )}
                </WallBoard>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.3rem' }}>
              <div style={{ flex: 1, fontSize: '0.34rem' }}>
                牆上 {items.filter(i => !i.deco).length} 朵花
                {inBasket > 0 && <span style={{ color: '#c0602f', fontWeight: 700 }}>・花籃裡還有 {inBasket} 朵</span>}
                <div className="muted" style={{ fontSize: '0.3rem' }}>
                  {next ? `再開 ${next.left} 朵花，解鎖「${next.name}」` : '點牆上的花，可以看那天的日記'}
                </div>
              </div>
              <button className="btn btn-peach btn-sm" disabled={!finished.length} onClick={() => { play('click'); open('arrange'); }}>布置花牆</button>
            </div>
          </>
        ) : (
          <MoodCalendar />
        )}
        {!todayDone && (
          <div className="card" style={{ marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <img src={art('sprout')} alt="" style={{ width: '0.9rem' }} />
            <div style={{ flex: 1, fontSize: '0.34rem' }}>今天的花還是一顆芽。完成碎碎念，它就會開花。</div>
            <button className="btn btn-primary btn-sm" onClick={() => { play('click'); goTab('murmur'); }}>去寫</button>
          </div>
        )}
      </div>
    </section>
  );
}

// The month view: every organised day grows one flower.
function MoodCalendar() {
  const { save, open, today, goTab } = useApp();
  const now = new Date();
  const [month, setMonth] = useState([now.getFullYear(), now.getMonth()]);
  const prefix = `${month[0]}-${String(month[1] + 1).padStart(2, '0')}`;
  const monthDays = Object.values(save.days).filter(d => d.key.startsWith(prefix) && d.finished);
  const counts = MOOD_NAMES.map(m => [m, monthDays.filter(d => d.mood === m).length]).filter(([, n]) => n);
  return (
    <>
      <div style={{ background: 'rgba(255,252,247,.95)', borderRadius: '0.3rem', padding: '0.25rem 0.2rem', boxShadow: 'var(--shadow)' }}>
        <MonthGrid month={month} setMonth={setMonth} days={save.days} selected={null}
          onPick={k => { const d = save.days[k]; play(d?.finished ? 'wall' : 'click'); if (d?.finished || d?.murmurs?.length) open('day', { key: k }); else if (k === today) goTab('murmur'); }}
          renderDay={(k, d) => {
            const day = save.days[k];
            return (
              <>
                {day?.finished ? <Flower day={day} size={0.95} moodTint /> : <div style={{ width: '0.95rem', height: '1rem', display: 'grid', placeItems: 'center' }}>
                  {k === dayKey() ? <img src={art('sprout')} alt="" style={{ width: '0.7rem', opacity: .8 }} /> : <span style={{ width: '0.12rem', height: '0.12rem', borderRadius: '50%', background: '#e3d3c3' }} />}
                </div>}
                <span style={{ fontSize: '0.26rem', color: 'var(--brown-2)' }}>{d}</span>
              </>
            );
          }} />
      </div>
      <div className="card" style={{ marginTop: '0.3rem' }}>
        <div style={{ fontWeight: 700, fontSize: '0.38rem', marginBottom: '0.15rem' }}>這個月開了 {monthDays.length} 朵花</div>
        {counts.length > 0 && <>
          <div style={{ display: 'flex', height: '0.32rem', borderRadius: '0.16rem', overflow: 'hidden' }}>
            {counts.map(([m, n]) => <div key={m} style={{ flex: n, background: MOODS[m].color }} />)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.1rem 0.3rem', marginTop: '0.12rem', fontSize: '0.32rem' }}>
            {counts.map(([m, n]) => <span key={m}>{MOODS[m].emoji} {m} {n}</span>)}
          </div>
        </>}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- arrange flow
// Drag to move, two fingers to scale / rotate (mouse wheel scales on the web), buttons as a fallback.
// Bottom panel: 花 (each day's flower, once) / 裝飾 (unlockable, reusable) / 牆面 (wall themes).
export function ArrangeFlow() {
  const { save, update, back, showToast } = useApp();
  const [items, setItems] = useState(() => structuredClone((save.wall?.items || []).filter(i => itemValid(i, save.days))));
  const [theme, setTheme] = useState(save.wall?.theme || 'cream');
  const [initial] = useState(() => JSON.stringify({ items, theme }));
  const [asking, setAsking] = useState(false);
  const [panel, setPanel] = useState('flowers');
  const [sel, setSel] = useState(null);
  const box = useRef(null);
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = Math.floor(Math.min(boxSize.w, boxSize.h / WALL_RATIO));   // wall width at 1x
  // View zoom / pan of the whole wall: z = 1..3, (ox, oy) = board offset inside the box.
  const [view, setView] = useState({ z: 1, ox: 0, oy: 0 });
  const fitView = (z, ox, oy) => {
    const bw = W * z, bh = bw * WALL_RATIO;
    return {
      z,
      ox: bw <= boxSize.w ? (boxSize.w - bw) / 2 : clamp(ox, boxSize.w - bw, 0),
      oy: bh <= boxSize.h ? (boxSize.h - bh) / 2 : clamp(oy, boxSize.h - bh, 0),
    };
  };
  const v = fitView(view.z, view.ox, view.oy);
  const BW = W * v.z, BH = BW * WALL_RATIO;   // board size on screen

  const itemsRef = useRef(items);
  const selRef = useRef(sel);
  const viewRef = useRef(v);
  useEffect(() => { itemsRef.current = items; selRef.current = sel; viewRef.current = v; });
  const ptrs = useRef(new Map());   // pointerId -> { x, y }
  const gest = useRef(null);        // { mode: 'item' | 'view' | 'tap', it, view, p: [{x,y}], moved }

  const finished = Object.values(save.days).filter(d => d.finished).sort((a, b) => b.key.localeCompare(a.key));
  const placed = new Set(items.filter(i => !i.deco).map(i => i.key));
  const basket = finished.filter(d => !placed.has(d.key));
  const selItem = items.find(i => i.id === sel);

  const patch = (id, fn) => setItems(list => list.map(i => (i.id === id ? { ...i, ...fn(i) } : i)));
  const move = (id, where) => setItems(list => {
    const it = list.find(i => i.id === id);
    if (!it) return list;
    const rest = list.filter(i => i.id !== id);
    return where === 'back' ? [it, ...rest] : [...rest, it];
  });
  // (Re)start the gesture from the current pointers, keeping its mode.
  const restart = mode => {
    const it = itemsRef.current.find(i => i.id === selRef.current);
    const p = [...ptrs.current.values()].slice(0, 2).map(q => ({ ...q }));
    if (!p.length) { gest.current = null; return; }
    if (p.length === 2) mode = it ? 'item' : 'view';      // two fingers: the selected item, else the wall
    if (mode === 'item' && !it) mode = 'view';
    gest.current = { mode, it: it && { ...it }, view: { ...viewRef.current }, p, moved: false };
  };
  const toBox = q => { const r = box.current.getBoundingClientRect(); return { x: q.x - r.left, y: q.y - r.top }; };

  const handlers = {
    onPointerDown: e => {
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.current.size === 1) {
        const hit = e.target.closest('[data-id]');
        const id = hit ? Number(hit.dataset.id) : null;
        if (id != null) { selRef.current = id; setSel(id); move(id, 'front'); tap(); restart('item'); }
        else restart('tap');    // empty spot: a tap deselects, a drag pans the zoomed wall
      } else restart();
    },
    onPointerMove: e => {
      if (!ptrs.current.has(e.pointerId)) return;
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const g = gest.current;
      const p = [...ptrs.current.values()].slice(0, 2);
      if (!g || g.p.length !== p.length) return;
      if (!g.moved && Math.hypot(p[0].x - g.p[0].x, p[0].y - g.p[0].y) > 6) g.moved = true;
      if (g.mode === 'tap' && g.moved) g.mode = 'view';
      if (p.length === 1) {
        const dx = p[0].x - g.p[0].x, dy = p[0].y - g.p[0].y;
        if (g.mode === 'item') patch(g.it.id, () => ({ x: clamp(g.it.x + dx / BW, 0, 1), y: clamp(g.it.y + dy / BH, 0, 1) }));
        else if (g.mode === 'view') setView({ ...g.view, ox: g.view.ox + dx, oy: g.view.oy + dy });
        return;
      }
      const [a0, b0] = g.p, [a1, b1] = p;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
      const c0 = toBox({ x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }), c1 = toBox({ x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 });
      if (g.mode === 'item') {
        const ang = (Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * 180 / Math.PI;
        patch(g.it.id, () => ({ s: clamp(g.it.s * d1 / d0, 0.08, 1), r: g.it.r + ang, x: clamp(g.it.x + (c1.x - c0.x) / BW, 0, 1), y: clamp(g.it.y + (c1.y - c0.y) / BH, 0, 1) }));
      } else {
        // zoom the wall around the pinch centre
        const z = clamp(g.view.z * d1 / d0, 1, 3);
        const u = (c0.x - g.view.ox) / (W * g.view.z), w = (c0.y - g.view.oy) / (W * g.view.z * WALL_RATIO);
        setView({ z, ox: c1.x - u * W * z, oy: c1.y - w * W * z * WALL_RATIO });
      }
    },
    onPointerUp: e => {
      const g = gest.current;
      ptrs.current.delete(e.pointerId);
      if (g?.mode === 'tap' && !g.moved && ptrs.current.size === 0) { selRef.current = null; setSel(null); }
      restart(g?.mode === 'tap' ? 'view' : g?.mode);
    },
    onPointerCancel: e => { ptrs.current.delete(e.pointerId); restart(gest.current?.mode); },
    onWheel: e => {
      const k = e.deltaY < 0 ? 1.08 : 1 / 1.08;
      if (sel != null) { patch(sel, i => ({ s: clamp(i.s * k, 0.08, 1) })); return; }
      const c = toBox({ x: e.clientX, y: e.clientY }), z = clamp(v.z * k, 1, 3);
      const u = (c.x - v.ox) / BW, w = (c.y - v.oy) / BH;
      setView({ z, ox: c.x - u * W * z, oy: c.y - w * W * z * WALL_RATIO });
    },
  };

  const add = fields => {
    if (items.length >= MAX_ITEMS) { showToast('牆上放滿了，先收掉一些吧'); return; }
    play('switch'); tap();
    const id = items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    setItems(list => [...list, { id, x: 0.5, y: 0.42, r: 0, ...fields }]);
    setSel(id);
  };
  const addFlower = key => add({ key, s: 0.3, r: ((items.length * 7) % 17) - 8 });
  const addDeco = d => {
    { const L = lockInfo(d, save); if (L.locked) { play('discard'); showToast(L.hint); return; } }
    add({ deco: d.id, s: d.s });
  };
  const pickTheme = t => {
    { const L = lockInfo(t, save); if (L.locked) { play('discard'); showToast(L.hint); return; } }
    play('switch'); setTheme(t.id);
  };
  const remove = () => { play('discard'); setItems(list => list.filter(i => i.id !== sel)); setSel(null); };
  const done = () => {
    update(s => { s.wall = { items, theme }; return s; });
    play('save'); showToast('花牆布置好了');
    back();
  };

  // Leaving with unsaved changes asks first, so a stray swipe doesn't throw the work away.
  const cancel = () => {
    if (JSON.stringify({ items, theme }) === initial) { back(); return; }
    play('click'); setAsking(true);
  };

  const PANELS = [['flowers', `花 ${basket.length}`], ['decos', '裝飾'], ['themes', '牆面']];
  return (
    <Flow title="布置花牆" sub="拖曳移動・兩指縮放旋轉" onBack={cancel}
      actions={<>
        <button className="btn btn-ghost" onClick={cancel}>取消</button>
        <button className="btn btn-primary" onClick={done}>完成</button>
      </>}>
      <div style={{ flex: 1, minHeight: 0, padding: '0.05rem 0.4rem', display: 'flex' }}>
        <div ref={box} className="wall-stage" {...handlers}>
          {W > 0 && <WallBoard items={items} days={save.days} pet={save.pet} theme={theme} width={BW} selected={sel}
            style={{ position: 'absolute', left: v.ox, top: v.oy }} />}
          {v.z > 1.01 && <button className="zoom-reset" onPointerDown={e => e.stopPropagation()} onClick={() => { play('click'); setView({ z: 1, ox: 0, oy: 0 }); }}>{v.z.toFixed(1)}× 還原</button>}
        </div>
      </div>
      <div style={{ flex: 'none', height: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.14rem', marginTop: '0.12rem' }}>
        {selItem ? <>
          <button className="square-btn tool" aria-label="縮小" onClick={() => patch(sel, i => ({ s: clamp(i.s / 1.12, 0.08, 1) }))}>−</button>
          <button className="square-btn tool" aria-label="放大" onClick={() => patch(sel, i => ({ s: clamp(i.s * 1.12, 0.08, 1) }))}>＋</button>
          <button className="square-btn tool" aria-label="向左轉" onClick={() => patch(sel, i => ({ r: i.r - 15 }))}>⟲</button>
          <button className="square-btn tool" aria-label="向右轉" onClick={() => patch(sel, i => ({ r: i.r + 15 }))}>⟳</button>
          <button className="square-btn tool" aria-label="移到最後面" onClick={() => { play('click'); move(sel, 'back'); }} style={{ fontSize: '0.3rem', fontWeight: 700 }}>置底</button>
          <button className="btn btn-ghost btn-sm" onClick={remove}>{selItem.deco ? '移除' : '收回'}</button>
        </> : <span className="muted" style={{ fontSize: '0.3rem', textAlign: 'center' }}>點下面的花或裝飾放上牆・兩指可以放大整面牆</span>}
      </div>
      <div className="panel">
        <div className="panel-tabs" role="tablist">
          {PANELS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={panel === id} className={panel === id ? 'on' : ''}
              onClick={() => { if (panel !== id) { play('click'); setPanel(id); } }}>{label}</button>
          ))}
        </div>
        <div className="basket">
          {panel === 'flowers' && (basket.length ? basket.map(d => (
            <button key={d.key} aria-label={`把 ${shortDate(d.key)} 的花掛上牆`} onClick={() => addFlower(d.key)}>
              <Flower day={d} size={1.05} />
              <span>{shortDate(d.key)}</span>
            </button>
          )) : <span className="muted basket-empty">{finished.length ? '所有的花都掛上牆了' : '還沒有花，先去寫碎碎念吧'}</span>)}
          {panel === 'decos' && DECOS.map(d => {
            const L = lockInfo(d, save), locked = L.locked;
            const w = 1.05, h = Math.min(1.05, w * d.ratio);
            return (
              <button key={d.id} className={locked ? 'locked' : ''} aria-label={locked ? `${d.name}（${L.hint}）` : `放上${d.name}`} onClick={() => addDeco(d)}>
                <div style={{ width: '1.05rem', height: '1.05rem', display: 'grid', placeItems: 'center' }}>
                  <Deco id={d.id} pet={save.pet} style={{ width: `${h / d.ratio}rem`, height: `${h}rem` }} />
                </div>
                <span>{locked ? <><IconLock size="0.32rem" /> {L.label}</> : d.id === 'pet' ? save.pet.name : d.name}</span>
              </button>
            );
          })}
          {panel === 'themes' && THEMES.map(t => {
            const L = lockInfo(t, save), locked = L.locked;
            return (
              <button key={t.id} className={`${locked ? 'locked' : ''} ${theme === t.id ? 'on' : ''}`} aria-label={locked ? `${t.name}（${L.hint}）` : `換成${t.name}`} onClick={() => pickTheme(t)}>
                <div className="theme-chip" style={{ background: t.bg }}><div style={{ background: t.rail }} /></div>
                <span>{locked ? <><IconLock size="0.32rem" /> {L.label}</> : t.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      {asking && (
        <Sheet title="還沒儲存喔" onClose={() => setAsking(false)}>
          <p style={{ textAlign: 'center', fontSize: '0.36rem', margin: '0 0 0.3rem' }}>剛剛的布置要保留嗎？</p>
          <div style={{ display: 'flex', gap: '0.2rem' }}>
            <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => { play('discard'); setAsking(false); back(); }}>不保留</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { setAsking(false); done(); }}>儲存並離開</button>
          </div>
        </Sheet>
      )}
    </Flow>
  );
}
