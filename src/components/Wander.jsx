import { useEffect, useRef } from 'react';

// Lets its child float around its area like a little sprite: every so often it picks a spot and
// flies there along a gently curving, wobbling path, leaning into the turn and shrinking a little
// when it goes up (further away). Holding still while touched; back to the middle when resting.
const rand = (a, b) => a + Math.random() * (b - a);
const ease = p => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const s0 = st => 1 + clamp(st.y, -0.3, 0.3) * 0.5;

// apiRef.dash(side): it zooms off to the left (-1) or right (+1) wall, smacks into it, falls over,
// lies there a moment and floats back. onBonk(side) fires on impact, onUp when it gets back up.
// apiRef.side(clientX): which side of it a screen point is (-1 / +1).
export default function Wander({ active = true, range = { x: 0.2, up: 0.2, down: 0.06 }, apiRef, onBonk, onUp, children }) {
  const area = useRef(null);
  const body = useRef(null);
  const cfg = useRef({ active, range, onBonk, onUp });
  useEffect(() => { cfg.current = { active, range, onBonk, onUp }; });

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const st = {
      x: 0, y: 0, tilt: 0,            // current offset (fractions of the area) and lean
      level: 0, levelTo: 0,           // counter-lean against the phone's tilt, so it stays upright
      flight: null,                   // { from, to, ctrl, t0, dur, wob }
      nextAt: performance.now() + rand(3000, 6000),
      heldUntil: 0,
    };
    const hold = () => { if (st.stunt) return; st.heldUntil = performance.now() + 5000; st.flight = null; };
    const el = area.current;
    if (apiRef) apiRef.current = {
      dash: side => {
        if (st.stunt) return false;
        st.flight = null; st.heldUntil = 0;
        st.stunt = { phase: 'dash', side, t0: performance.now(), x0: st.x, y0: st.y, rot: 0, sx: 1 };
        return true;
      },
      busy: () => !!st.stunt,
      // the phone's left/right tilt in degrees: it leans the other way so it stays level with the ground
      setLevel: g => { st.levelTo = -clamp(g, -40, 40); },
      // carried by two fingers: follows them, then stays put a while
      moveBy: (dx, dy) => {
        if (st.stunt) return;
        const r = el.getBoundingClientRect(); if (!r.width) return;
        st.flight = null; st.heldUntil = performance.now() + 8000;
        st.x = clamp(st.x + dx / r.width, -0.42, 0.42); st.y = clamp(st.y + dy / r.height, -0.4, 0.3);
      },
      side: clientX => { const r = body.current.getBoundingClientRect(); return clientX < r.left + r.width / 2 ? -1 : 1; },
    };
    el.addEventListener('pointerdown', hold, true);

    let raf;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const { active: on, range: R } = cfg.current;
      const held = now < st.heldUntil;
      // the dash into the wall: speed up, smack (squash flat against it), tip over, lie there, get up
      if (st.stunt) {
        const S = st.stunt, t = (now - S.t0) / 1000;
        const b = body.current.getBoundingClientRect();
        const wall = clamp(0.5 - (b.width / s0(st) * 0.33) / r.width, 0.05, 0.48);   // its side touches the screen edge
        if (S.phase === 'dash') {
          const dist = 1.6 * t * t + 0.25 * t;                      // accelerating
          st.x = S.x0 + S.side * dist; st.y = S.y0 + (0.04 - S.y0) * Math.min(1, t * 2);
          st.tilt = S.side * Math.min(18, t * 60);
          if (S.side * st.x >= wall) { st.x = S.side * wall; S.phase = 'bonk'; S.t0 = now; cfg.current.onBonk?.(S.side); }
        } else if (S.phase === 'bonk') {
          const k = Math.min(1, t / 0.12);                          // flatten against the wall, then bounce off
          S.sx = t < 0.12 ? 1 - 0.28 * k : 1 - 0.28 * Math.max(0, 1 - (t - 0.12) / 0.25) * Math.cos((t - 0.12) * 18);
          st.x = S.side * (wall - (t > 0.12 ? Math.min(0.05, (t - 0.12) * 0.25) : 0));
          if (t > 0.4) { S.phase = 'fall'; S.t0 = now; S.xf = st.x; }
        } else if (S.phase === 'fall') {
          const p = Math.min(1, t / 0.45), bounce = p < 1 ? 0 : 0;
          const e = 1 - (1 - p) * (1 - p);
          S.rot = -S.side * (82 * e + bounce); st.tilt = 0; S.sx = 1;
          st.y = 0.04 + 0.09 * e;
          if (t > 0.45 + 1.8) { S.phase = 'up'; S.t0 = now; }
        } else if (S.phase === 'up') {
          const p = Math.min(1, t / 0.6), e = p * p * (3 - 2 * p);
          S.rot = -S.side * 82 * (1 - e) + Math.sin(p * Math.PI) * S.side * 8;
          st.y = 0.13 - 0.09 * e - 0.05 * Math.sin(p * Math.PI);
          if (p >= 1) {
            st.stunt = null; S.rot = 0; cfg.current.onUp?.();
            st.flight = { from: { x: st.x, y: st.y }, to: { x: 0, y: 0 }, ctrl: { x: st.x / 2, y: st.y - 0.1 }, t0: now, dur: 2400, wob: 0.015 };
          }
        }
        const sc = s0(st);
        body.current.style.transform = `translate(${st.x * r.width}px, ${st.y * r.height}px) rotate(${(st.tilt || 0) + (S.rot || 0)}deg) scale(${sc * (S.sx || 1)}, ${sc * (2 - (S.sx || 1))})`;
        return;
      }
      if (!st.flight && !held) {
        if (!on && (Math.abs(st.x) > 0.01 || Math.abs(st.y) > 0.01)) {
          st.flight = { from: { x: st.x, y: st.y }, to: { x: 0, y: 0 }, ctrl: { x: st.x / 2, y: st.y / 2 }, t0: now, dur: 2600, wob: 0 };
        } else if (on && now > st.nextAt) {
          // somewhere new, not too close to where it is now
          let to;
          for (let i = 0; i < 6; i++) {
            to = { x: rand(-R.x, R.x), y: Math.random() < 0.6 ? rand(-R.up, 0) : rand(0, R.down) };
            if (Math.hypot(to.x - st.x, to.y - st.y) > 0.12) break;
          }
          if (Math.random() < 0.25) to = { x: rand(-0.05, 0.05), y: rand(-0.04, 0.03) };   // home to the middle now and then
          const mid = { x: (st.x + to.x) / 2, y: (st.y + to.y) / 2 };
          const d = Math.hypot(to.x - st.x, to.y - st.y);
          // swing out to one side for a curvy path
          const side = Math.random() < 0.5 ? -1 : 1;
          const ctrl = { x: mid.x - (to.y - st.y) * 0.6 * side, y: mid.y + (to.x - st.x) * 0.6 * side - d * 0.3 };
          st.flight = { from: { x: st.x, y: st.y }, to, ctrl, t0: now, dur: 2400 + d * 6000, wob: rand(0.012, 0.025) };
        }
      }
      let vx = 0;
      if (st.flight && !held) {
        const f = st.flight;
        const p = clamp((now - f.t0) / f.dur, 0, 1), q = ease(p);
        const bz = (a, c, b) => (1 - q) * (1 - q) * a + 2 * (1 - q) * q * c + q * q * b;
        const nx = bz(f.from.x, f.ctrl.x, f.to.x);
        const ny = bz(f.from.y, f.ctrl.y, f.to.y) + Math.sin(p * Math.PI * 4) * f.wob * Math.sin(p * Math.PI);
        vx = nx - st.x;
        st.x = nx; st.y = ny;
        if (p >= 1) { st.flight = null; st.nextAt = now + rand(6000, 12000); }
      }
      // lean into the direction of travel, settle back when hovering
      st.tilt += (clamp(vx * 1600, -12, 12) - st.tilt) * 0.08;
      if (Math.abs(st.tilt) < 0.01) st.tilt = 0;
      st.level += (st.levelTo - st.level) * 0.12;
      const s = s0(st);   // higher up = a bit further away
      body.current.style.transform = `translate(${st.x * r.width}px, ${st.y * r.height}px) rotate(${st.tilt + st.level}deg) scale(${s})`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointerdown', hold, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={area} style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div ref={body} style={{ pointerEvents: 'auto', willChange: 'transform' }}>{children}</div>
    </div>
  );
}
