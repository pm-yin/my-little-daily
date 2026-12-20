import { useEffect, useRef, useState } from 'react';
import { bakeCreature, creatureAlpha, CREATURE_W, CREATURE_H } from '../lib/creatureArt';
import { art } from '../lib/art';
import { play } from '../lib/sound';
import { tap as haptic } from '../lib/platform';
import { Creature } from './ui';

// The creature as a floating soft body, after the Unity CreatureJellyDrag script:
//  - it floats: slow bob + sway, with a ground shadow that shrinks as it rises
//  - drag: the body follows the finger with a soft limit and springs back with a wobble on release
//  - tap: a random reaction (hop, jump, spin, dance…) with a face, and a flower pops where you touched
//  - stroke the head side to side: love / shy face with hearts (onPet); long press: kiss
//  - pull too hard: annoyed + shake (onAnnoyed); shake it back and forth: dizzy + stagger
//  - idle: looks around, dances, winks, yawns… every few seconds; asleep it just drifts with Zzz
// Drawn as a WebGL grid mesh so it can really stretch; falls back to the flat sprite without WebGL.

const N = 16;                 // grid cells per side
const PAD = 0.35;             // extra canvas around the sprite so stretched parts are not clipped
const MAX_PULL = 0.2;         // max displacement, in sprite widths
const HEAD = 0.45;            // presses above this y count as the head
const TAP_MS = 220, TAP_MOVE = 12, PET_DIST = 90, LONG_MS = 650;
const A = CREATURE_H / CREATURE_W;

const ease = p => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const pick = list => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now() / 1000;

// Body motions: p = 0..1 -> offsets (dx, dy in sprite sizes; rot in degrees; sx / sy scale).
const ACTIONS = {
  hop: { dur: 0.55, f: p => ({ dy: -0.15 * Math.sin(Math.PI * p), sy: 1 + 0.07 * Math.sin(Math.PI * 2 * p) }) },
  jump: {
    dur: 0.9, f: p => {
      const q = p < 0.2 ? 0 : (p - 0.2) / 0.8;
      return { dy: -0.3 * 4 * q * (1 - q), sy: p < 0.2 ? 1 - 0.14 * Math.sin(p / 0.2 * Math.PI) : 1 + 0.06 * Math.sin(q * Math.PI) };
    },
  },
  spin: { dur: 1.0, f: p => ({ rot: 360 * ease(p), dy: -0.08 * Math.sin(Math.PI * p) }) },
  wiggle: { dur: 1.6, f: p => ({ rot: 11 * Math.sin(p * Math.PI * 6) * (1 - p * 0.4), dx: 0.03 * Math.sin(p * Math.PI * 6), dy: -0.03 * Math.abs(Math.sin(p * Math.PI * 6)) }) },
  shake: { dur: 0.6, f: p => ({ dx: 0.03 * Math.sin(p * Math.PI * 14) * (1 - p) }) },
  stagger: { dur: 1.6, f: p => ({ rot: 13 * Math.sin(p * Math.PI * 4) * (1 - p), dx: 0.04 * Math.sin(p * Math.PI * 2) * (1 - p) }) },
  yawn: { dur: 2.0, f: p => { const k = Math.sin(Math.PI * p); return { sy: 1 + 0.09 * k, sx: 1 - 0.04 * k, dy: -0.02 * k }; } },
  look: { dur: 2.2, f: p => ({ rot: -5 * Math.sin(p * Math.PI * 2), dx: -0.02 * Math.sin(p * Math.PI * 2) }) },
  sway: { dur: 1.4, f: p => ({ rot: 6 * Math.sin(p * Math.PI * 2) }) },
  // one bite: lunge a little, then munch (squash and stretch)
  chomp: { dur: 0.9, f: p => { const k = Math.sin(p * Math.PI * 4) * (1 - p); return { dy: -0.05 * Math.sin(Math.PI * Math.min(1, p * 3)), sy: 1 - 0.09 * k, sx: 1 + 0.07 * k }; } },
  // finished eating: a happy bounce
  yum: { dur: 1.2, f: p => ({ dy: -0.12 * Math.abs(Math.sin(p * Math.PI * 2)), sy: 1 + 0.05 * Math.sin(p * Math.PI * 4), rot: 6 * Math.sin(p * Math.PI * 2) }) },
};
// [action, face or face timeline [[face, atSeconds]], particle]
const TAP_REACTIONS = [['hop', 'happy'], ['hop', 'wink'], ['jump', 'star', 'sparkle'], ['hop', 'tongue'], ['wiggle', 'laugh', 'note'], ['jump', 'laugh', 'sparkle'], ['spin', 'star', 'sparkle']];
const IDLE_ACTIONS = [['look', [['lookL', 0], ['lookR', 1.1]]], ['wiggle', 'laugh', 'note'], ['sway', 'wink'], ['hop', 'smile'], ['yawn', 'yawn'], ['spin', 'star', 'sparkle']];


const VS = 'attribute vec2 p; attribute vec2 uv; varying vec2 v; void main(){ v = uv; gl_Position = vec4(p, 0.0, 1.0); }';
const FS = 'precision mediump float; varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, v); }';

function initGL(cv) {
  const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const V = (N + 1) * (N + 1);
  const uv = new Float32Array(V * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = (j * (N + 1) + i) * 2; uv[k] = i / N; uv[k + 1] = j / N; }
  const idx = new Uint16Array(N * N * 6);
  let n = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.set([a, b, c, b, d, c], n); n += 6;
  }
  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const uvLoc = gl.getAttribLocation(prog, 'uv');
  gl.enableVertexAttribArray(uvLoc); gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferData(gl.ARRAY_BUFFER, V * 2 * 4, gl.DYNAMIC_DRAW);
  const pLoc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(pLoc); gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, posBuf, count: idx.length, V, pos: new Float32Array(V * 2), hasTex: false };
}

// apiRef (optional) lets a screen drive it: perform(action, faces, particle, hold), emit(kind, u, v, n),
// mouth() -> screen position of the mouth. idle = false stops the idle animations.
export default function JellyCreature({ pet, width = 6, face = null, say, onTap, onPet, onAnnoyed, onDizzy, apiRef, idle = true, className = '', style }) {
  const box = useRef(null);
  const cv = useRef(null);
  const shadow = useRef(null);
  const ctx = useRef(null);
  const sim = useRef(null);
  const drag = useRef(null);
  const act = useRef(null);            // { name, t0, dur }
  const lastTouch = useRef(0);
  const nextIdle = useRef(0);
  const timers = useRef([]);          // face timeline timers (cleared by each new reaction)
  const popTimers = useRef([]);       // particle clean-up timers (never cleared early)
  const [noGL, setNoGL] = useState(false);
  const [mood, setMood] = useState(null);       // transient face
  const [pops, setPops] = useState([]);
  const cb = useRef({});
  useEffect(() => { cb.current = { onTap, onPet, onAnnoyed, onDizzy }; }, [onTap, onPet, onAnnoyed, onDizzy]);

  const h = width * CREATURE_H / CREATURE_W;
  const shownFace = mood || face;
  const asleep = face === 'sleep';
  const { body = 0, belly = 0, blush = 0 } = pet;
  const state = useRef({});
  useEffect(() => { state.current = { asleep, face, mood, idle }; });

  // ---- particles
  const emit = (kind, u, v, n = 1) => {
    const made = Array.from({ length: n }, (_, i) => ({ id: `${now()}-${Math.random()}`, kind, u: u + rand(-0.08, 0.08), v: v + rand(-0.05, 0.05), dx: rand(-0.6, 0.6), delay: i * 0.12, img: `touch_${1 + Math.floor(Math.random() * 4)}` }));
    setPops(list => [...list, ...made]);
    const ids = new Set(made.map(m => m.id));
    popTimers.current.push(setTimeout(() => setPops(list => list.filter(x => !ids.has(x.id))), 2400 + n * 120));
  };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => () => { clearTimers(); popTimers.current.forEach(clearTimeout); }, []);

  // ---- play a body motion with a face (or a face timeline) and particles
  const perform = (name, faces, particle, hold = 0.5) => {
    const a = ACTIONS[name];
    act.current = { name, t0: now(), dur: a.dur };
    clearTimers();
    const line = Array.isArray(faces) ? faces : faces ? [[faces, 0]] : [];
    line.forEach(([f, at]) => timers.current.push(setTimeout(() => setMood(f), at * 1000)));
    if (line.length) timers.current.push(setTimeout(() => setMood(null), (a.dur + hold) * 1000 + (line.at(-1)[1] > a.dur ? line.at(-1)[1] * 1000 : 0)));
    if (particle) emit(particle, 0.5, 0.2, particle === 'note' ? 3 : 4);
  };

  const emitRef = useRef(emit), performRef = useRef(perform);
  useEffect(() => { emitRef.current = emit; performRef.current = perform; });
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      perform: (...a) => performRef.current(...a),
      emit: (...a) => emitRef.current(...a),
      // a knock from outside (phone shaken): the whole body sloshes; k ≈ 1 normal, 2+ hard
      jolt: (k = 1) => {
        const sm = sim.current; if (!sm) return;
        const ax = rand(-1, 1), ay = rand(-0.6, 0.6);
        for (let i = 0; i < sm.vx.length; i++) { const up = Math.max(0.2, 1 - sm.ry[i]); sm.vx[i] += ax * 2.2 * k * up; sm.vy[i] += ay * 1.6 * k * up; }
        lastTouch.current = now();
      },
      // the painted mouth sits at (344, 304) of the 690 x 713 sprite
      mouth: () => { const r = box.current?.getBoundingClientRect(); return r && { x: r.left + r.width * 344 / CREATURE_W, y: r.top + r.height * 304 / CREATURE_H, w: r.width }; },
    };
    return () => { apiRef.current = null; };
  }, [apiRef]);

  // ---- set up GL + the spring grid + the frame loop
  useEffect(() => {
    const g = initGL(cv.current);
    if (!g) { setNoGL(true); return; }
    ctx.current = g;
    const V = g.V, rx = new Float32Array(V), ry = new Float32Array(V);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * (N + 1) + i; rx[k] = i / N; ry[k] = j / N; }
    sim.current = { rx, ry, dx: new Float32Array(V), dy: new Float32Array(V), vx: new Float32Array(V), vy: new Float32Array(V), w: new Float32Array(V), fx: 0, fy: 0 };
    nextIdle.current = now() + rand(4, 7);

    let raf, last = performance.now(), lastZ = 0;
    const frame = ms => {
      raf = requestAnimationFrame(frame);
      const s = sim.current, c = ctx.current;
      if (!s || !c?.hasTex) return;
      const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
      const t = ms / 1000, st = state.current;
      const held = !!drag.current?.dragging;
      const k = held ? 420 : 170, damp = held ? 34 : 7;
      for (let step = 0; step < 2; step++) {
        const h2 = dt / 2;
        for (let i = 0; i < c.V; i++) {
          const tx = held ? s.fx * s.w[i] : 0, ty = held ? s.fy * s.w[i] : 0;
          s.vx[i] += (k * (tx - s.dx[i]) - damp * s.vx[i]) * h2;
          s.vy[i] += (k * (ty - s.dy[i]) - damp * s.vy[i]) * h2;
          s.dx[i] += s.vx[i] * h2; s.dy[i] += s.vy[i] * h2;
        }
      }
      // floating + breathing + current action
      const slow = st.asleep ? 4.6 : 3.4;
      let Tdx = 0, Tdy = -0.03 - (st.asleep ? 0.02 : 0.035) * Math.sin(t * Math.PI * 2 / slow), rot = 1.6 * Math.sin(t * Math.PI * 2 / 5.3), sx = 1, sy = 1;
      const a = act.current;
      if (a) {
        const p = (t - a.t0) / a.dur;
        if (p >= 1) act.current = null;
        else { const o = ACTIONS[a.name].f(Math.max(0, p)); Tdx += o.dx || 0; Tdy += o.dy || 0; rot += o.rot || 0; sx *= o.sx || 1; sy *= o.sy || 1; }
      }
      const br = 1 + 0.014 * Math.sin(t * Math.PI * 2 / 2.8), bx = 1 / Math.sqrt(br);
      const cs = Math.cos(rot * Math.PI / 180), sn = Math.sin(rot * Math.PI / 180);
      const span = 1 + 2 * PAD;
      for (let i = 0; i < c.V; i++) {
        let x = s.rx[i] + s.dx[i], y = s.ry[i] + s.dy[i];
        x = 0.5 + (x - 0.5) * bx * sx; y = 0.6 + (y - 0.6) * br;
        y = 0.9 + (y - 0.9) * sy;
        const X = x - 0.5, Y = (y - 0.6) * A;
        x = 0.5 + X * cs - Y * sn + Tdx; y = 0.6 + (X * sn + Y * cs) / A + Tdy;
        c.pos[i * 2] = ((x + PAD) / span) * 2 - 1;
        c.pos[i * 2 + 1] = 1 - ((y + PAD) / span) * 2;
      }
      const gl = c.gl;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, c.posBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, c.pos);
      gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_SHORT, 0);
      // the shadow shrinks as it rises
      if (shadow.current) {
        const lift = Math.max(0, -Tdy);
        const sc = Math.max(0.45, 1 - lift * 1.6);
        shadow.current.style.transform = `translateX(-50%) scale(${sc})`;
        shadow.current.style.opacity = String(0.9 * sc);
      }
      // idle life
      if (!drag.current && !a && t - lastTouch.current > 4) {
        if (st.asleep && !st.mood) {
          if (t - lastZ > 2.4) { lastZ = t; emitRef.current('z', 0.7, 0.22, 1); }
        } else if (t > nextIdle.current && st.idle && !st.mood && st.face !== 'sad') {
          nextIdle.current = t + rand(6, 11);
          const [n, f, part] = pick(IDLE_ACTIONS);
          performRef.current(n, f, part);
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ctx.current = null;  // the context is released with the canvas (forcing loseContext breaks a remount)
    };
  }, []);

  // ---- keep the canvas pixel size in step with its CSS size
  useEffect(() => {
    const el = box.current;
    if (!el || noGL) return;
    const ro = new ResizeObserver(() => {
      if (!cv.current) return;
      const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.current.width = Math.round(r.width * (1 + 2 * PAD) * dpr);
      cv.current.height = Math.round(r.height * (1 + 2 * PAD) * dpr);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [noGL]);

  // ---- texture = coloured creature with the current face
  useEffect(() => {
    let live = true;
    bakeCreature({ body, belly, blush }, shownFace).then(img => {
      const c = ctx.current;
      if (!live || !c) return;
      c.gl.texImage2D(c.gl.TEXTURE_2D, 0, c.gl.RGBA, c.gl.RGBA, c.gl.UNSIGNED_BYTE, img);
      c.hasTex = true;
    });
    return () => { live = false; };
  }, [body, belly, blush, shownFace]);
  // warm the reaction faces so switching is instant
  useEffect(() => {
    const p = { body, belly, blush };
    ['happy', 'annoyed', 'surprise', 'wink', 'star', 'laugh', 'love', 'shy', 'lookL', 'lookR', 'tongue', 'kiss', 'dizzy', 'yawn', 'smile']
      .forEach((f, i) => setTimeout(() => bakeCreature(p, f), 200 + i * 60));
  }, [body, belly, blush]);

  const local = e => { const r = box.current.getBoundingClientRect(); return { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, w: r.width }; };

  const down = async e => {
    const p = local(e);
    const alpha = await creatureAlpha();
    if (alpha(p.u, p.v) < 60) return;
    try { box.current.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    lastTouch.current = now();
    const s = sim.current;
    if (s) {
      for (let i = 0; i < s.w.length; i++) {
        const d = Math.hypot(s.rx[i] - p.u, s.ry[i] - p.v);
        const infl = Math.max(0, 1 - d / 0.8) ** 2;
        const anchor = 0.4 + 0.6 * Math.min(1, Math.max(0, (0.95 - s.ry[i]) / 0.5));   // floating: the bottom moves a little too
        s.w[i] = (0.25 + 0.75 * infl) * anchor;
      }
      s.fx = s.fy = 0;
    }
    const d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, t0: performance.now(), u: p.u, v: p.v, w: p.w, head: p.v < HEAD, accH: 0, accV: 0, flips: 0, lastSign: 0, dragging: false, petted: false, annoyed: false, long: false, heartAt: 0 };
    drag.current = d;
    timers.current.push(setTimeout(() => {
      if (drag.current === d && !d.dragging) { d.long = true; clearTimers(); setMood('kiss'); emit('heart', d.u, d.v - 0.1, 3); haptic(); cb.current.onPet?.(); }
    }, LONG_MS));
  };
  const move = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    lastTouch.current = now();
    const fx = e.clientX - d.px;
    d.accH += Math.abs(fx); d.accV += Math.abs(e.clientY - d.py);
    if (Math.abs(fx) > 3) { const sg = Math.sign(fx); if (d.lastSign && sg !== d.lastSign) d.flips++; d.lastSign = sg; }
    d.px = e.clientX; d.py = e.clientY;
    const mx = e.clientX - d.x0, my = e.clientY - d.y0;
    if (!d.dragging && Math.hypot(mx, my) > TAP_MOVE) { d.dragging = true; if (!d.head && !d.long) setMood('surprise'); }
    if (!d.dragging) return;
    // soft limit (sin easing), as in the Unity script
    const raw = Math.hypot(mx, my) / d.w;
    const n = Math.min(1, raw / (MAX_PULL * 1.8));
    const soft = Math.sin(n * Math.PI / 2) * MAX_PULL;
    const s = sim.current;
    if (s && raw > 0) { s.fx = mx / d.w / raw * soft; s.fy = my / d.w / raw * soft; }
    if (d.head && !d.petted && !d.annoyed && d.accH > PET_DIST && d.accH > d.accV * 1.4) {
      d.petted = true; clearTimers(); setMood(pick(['love', 'shy'])); play('touch'); haptic(); cb.current.onPet?.();
    }
    if (d.petted && performance.now() - d.heartAt > 320) { d.heartAt = performance.now(); emit('heart', d.u, 0.15); }
    if (!d.annoyed && n > 0.95 && !d.head) {
      d.annoyed = true; setMood('annoyed'); haptic(); cb.current.onAnnoyed?.();
    }
  };
  const up = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    lastTouch.current = now();
    const quick = performance.now() - d.t0 < TAP_MS && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= TAP_MOVE;
    if (quick) {
      const s = sim.current;
      if (s) for (let i = 0; i < s.vy.length; i++) s.vy[i] -= 1.1 * Math.max(0, 0.95 - s.ry[i]);  // stretch up, then wobble
      if (state.current.asleep) perform('hop', [['surprise', 0]], null, 1.2);
      else { const [n, f, part] = pick(TAP_REACTIONS); perform(n, f, part); }
      play('touch'); haptic(); cb.current.onTap?.();
    } else if (d.flips >= 6) {
      perform('stagger', 'dizzy', null, 0.6); cb.current.onDizzy?.();
    } else if (d.annoyed) {
      perform('shake', 'annoyed', null, 0.8);
    } else {
      clearTimers();
      timers.current.push(setTimeout(() => setMood(null), d.petted || d.long ? 1200 : 350));
    }
  };

  if (noGL) return <Creature pet={pet} width={width} onTap={onTap} say={say} className={className} style={style} />;
  return (
    <div className={`jelly ${className}`} style={{ width: `${width}rem`, height: `${h}rem`, ...style }}>
      <div ref={shadow} className="jelly-shadow" />
      <canvas ref={cv} aria-hidden="true"
        style={{ position: 'absolute', left: `${-PAD * 100}%`, top: `${-PAD * 100}%`, width: `${(1 + 2 * PAD) * 100}%`, height: `${(1 + 2 * PAD) * 100}%`, pointerEvents: 'none' }} />
      <div ref={box} role="button" aria-label="小生物，可以點、摸頭或拖曳" className="jelly-hit"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {pops.map(p => p.kind === 'flower' || p.kind === 'sparkle'
        ? <img key={p.id} className={`pop pop-${p.kind}`} src={art(p.kind === 'sparkle' ? 'sparkle' : p.img)} alt="" style={{ left: `${p.u * 100}%`, top: `${p.v * 100}%`, '--dx': p.dx, animationDelay: `${p.delay}s` }} />
        : <span key={p.id} className={`pop pop-${p.kind}`} style={{ left: `${p.u * 100}%`, top: `${p.v * 100}%`, '--dx': p.dx, animationDelay: `${p.delay}s` }}>{{ heart: '♥', note: '♪', z: 'Z' }[p.kind]}</span>)}
      {say && <div className="speech" style={{ left: '50%', top: '-0.5rem', transform: 'translateX(-50%)' }}>{say}</div>}
    </div>
  );
}
