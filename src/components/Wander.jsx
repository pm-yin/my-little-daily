import { useEffect, useRef } from 'react';

// Lets its child float around its area like a little sprite: every so often it picks a spot and
// flies there along a gently curving, wobbling path, leaning into the turn and shrinking a little
// when it goes up (further away). Holding still while touched; back to the middle when resting.
const rand = (a, b) => a + Math.random() * (b - a);
const ease = p => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export default function Wander({ active = true, range = { x: 0.2, up: 0.2, down: 0.06 }, children }) {
  const area = useRef(null);
  const body = useRef(null);
  const cfg = useRef({ active, range });
  useEffect(() => { cfg.current = { active, range }; });

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const st = {
      x: 0, y: 0, tilt: 0,            // current offset (fractions of the area) and lean
      flight: null,                   // { from, to, ctrl, t0, dur, wob }
      nextAt: performance.now() + rand(3000, 6000),
      heldUntil: 0,
    };
    const hold = () => { st.heldUntil = performance.now() + 5000; st.flight = null; };
    const el = area.current;
    el.addEventListener('pointerdown', hold, true);

    let raf;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const { active: on, range: R } = cfg.current;
      const held = now < st.heldUntil;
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
      const s = 1 + clamp(st.y, -0.3, 0.3) * 0.5;   // higher up = a bit further away
      body.current.style.transform = `translate(${st.x * r.width}px, ${st.y * r.height}px) rotate(${st.tilt}deg) scale(${s})`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointerdown', hold, true); };
  }, []);

  return (
    <div ref={area} style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div ref={body} style={{ pointerEvents: 'auto', willChange: 'transform' }}>{children}</div>
    </div>
  );
}
