import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS } from '../lib/game';
import { bakeFace } from '../lib/creatureArt';
import { art } from '../lib/art';
import { play } from '../lib/sound';
import { tap as haptic } from '../lib/platform';

// The creature as the 3D model from the Unity project (creature_jelly3.fbx -> glb): its own rig,
// arms, legs and eight jelly bones, its animations from animation4.fbx (idle breath, tap bounce,
// happy, wave, receive, tired, sit down / stand up, walk), and a face plane that shows the same
// face drawings as the 2D creature, so every expression works here too.
//
// Same props as JellyCreature, so screens can swap one for the other.

const BASE = import.meta.env.BASE_URL;
const ANIM = {
  idle: 'Idle_Breath', bounce: 'Tap_Bounce', happy: 'happy', wave: 'wave', receive: 'receive',
  tired: 'tired', sit: 'sitdown', stand: 'sit_to_stand', walk: 'walk',
};
const JELLY_BONES = ['Jelly_Top', 'Jelly_Bottom', 'Jelly_Left', 'Jelly_Right', 'Jelly_TopLeft', 'Jelly_TopRight', 'Jelly_BottomLeft', 'Jelly_BottomRight'];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

let modelJob = null;
function loadModel() {
  if (!modelJob) {
    const loader = new GLTFLoader();
    modelJob = Promise.all([loader.loadAsync(`${BASE}models/creature.glb`), loader.loadAsync(`${BASE}models/creature_anims.glb`)]);
    modelJob.catch(() => { modelJob = null; });
  }
  return modelJob;
}

// soft round blush spot
function blushTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color); gr.addColorStop(0.55, `${color}aa`); gr.addColorStop(1, `${color}00`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
}

export default function Creature3D({ pet, width = 6, face = null, say, onTap, onPet, onAnnoyed, onDizzy, apiRef, idle = true, className = '', style, onFail }) {
  const host = useRef(null);
  const three = useRef(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({});
  useEffect(() => { cb.current = { onTap, onPet, onAnnoyed, onDizzy, onFail }; });
  const [mood, setMood] = useState(null);
  const shownFace = mood || face;
  const state = useRef({});
  useEffect(() => { state.current = { face, mood, idle, asleep: face === 'sleep' }; });
  const timers = useRef([]);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const h = width * 1.12;

  // ---- scene
  useEffect(() => {
    let alive = true, raf;
    const el = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch { cb.current.onFail?.(); return undefined; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' });

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 100);
    scene.add(new THREE.HemisphereLight(0xfffaf3, 0xf0d6c2, 2.4));
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(-1.2, 2, 2.5); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe2c8, 1.2); rim.position.set(1.5, 1, -2); scene.add(rim);

    loadModel().then(([gltf, animGltf]) => {
      if (!alive) return;
      const root = gltf.scene.clone(true);
      // re-bind the skinned meshes of the clone to the clone's bones
      const src = new Map(); gltf.scene.traverse(o => src.set(o.name, o));
      root.traverse(o => {
        if (o.isSkinnedMesh) {
          const bones = o.skeleton.bones.map(b => root.getObjectByName(b.name));
          o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses), o.bindMatrix);
        }
      });
      const pivot = new THREE.Group(); pivot.add(root); scene.add(pivot);
      // the rest pose comes from the animation file (arms down by the sides), not the model's bind pose
      // (a T-pose); the mixer also falls back to this pose when a one-off animation fades out
      animGltf.scene.traverse(a => {
        if (!a.name || a.isMesh) return;
        const b = root.getObjectByName(a.name);
        if (b && !b.isMesh && b !== root) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); }
      });

      const meshes = {};
      root.traverse(o => { if (o.isMesh) { meshes[o.name.replace(/\.?\d{3}$/, '')] = o; o.frustumCulled = false; } });
      const mats = {
        outer: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.8, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 0.6, sheenColor: new THREE.Color('#fff0e4'), depthWrite: false }),
        inner: new THREE.MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 1 }),
        limbs: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.88, roughness: 0.3, clearcoat: 0.8 }),
        face: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
        blush: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
      };
      if (meshes.Body_Outer) { meshes.Body_Outer.material = mats.outer; meshes.Body_Outer.renderOrder = 2; }
      if (meshes.Body_Inner) { meshes.Body_Inner.material = mats.inner; meshes.Body_Inner.renderOrder = 1; }
      ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].forEach(n => { if (meshes[n]) meshes[n].material = mats.limbs; });
      if (meshes.FacePlane) { meshes.FacePlane.material = mats.face; meshes.FacePlane.renderOrder = 3; }
      ['Blush_L', 'Blush_R'].forEach(n => { if (meshes[n]) { meshes[n].material = mats.blush; meshes[n].renderOrder = 3; } });

      // turn it so the face looks at the camera (+z)
      root.updateMatrixWorld(true);
      if (meshes.FacePlane && meshes.Body_Outer) {
        const fc = new THREE.Box3().setFromObject(meshes.FacePlane).getCenter(new THREE.Vector3());
        const bc = new THREE.Box3().setFromObject(meshes.Body_Outer).getCenter(new THREE.Vector3());
        const dir = fc.sub(bc); dir.y = 0;
        root.rotation.y = -Math.atan2(dir.x, dir.z);
      }
      // frame the model
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      root.position.sub(centre);
      const dist = size.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.35;
      camera.position.set(0, size.y * 0.05, dist); camera.lookAt(0, 0, 0);

      // animations
      const mixer = new THREE.AnimationMixer(root);
      const clips = {};
      animGltf.animations.forEach(c => { clips[c.name.split('|').pop()] = c; });
      const actions = {};
      Object.entries(ANIM).forEach(([k, n]) => { if (clips[n]) actions[k] = mixer.clipAction(clips[n]); });
      const idleAct = actions.idle; if (idleAct) idleAct.play();
      let oneShot = null;
      const playOnce = (k, fade = 0.2) => {
        const a = actions[k]; if (!a) return;
        if (oneShot && oneShot !== a) oneShot.fadeOut(fade);
        a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.fadeIn(fade).play();
        oneShot = a;
      };
      mixer.addEventListener('finished', e => { if (e.action === oneShot) { oneShot.fadeOut(0.3); oneShot = null; } });

      // arms and legs: back to rest (with a little flap) when no one-off animation is moving them
      const limbs = ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].map(n => root.getObjectByName(n)).filter(Boolean)
        .map(b => ({ b, q: b.quaternion.clone(), p: b.position.clone(), arm: b.name.startsWith('Arm') }));
      const flap = new THREE.Quaternion(), axis = new THREE.Vector3(1, 0, 0);
      // jelly bones: spring offsets added on top of the animation
      // off / vel are in world units; each frame they are turned into the bone parent's local space.
      // dir = which way the bone points (to its _end), so the side you pull toward stretches most.
      root.updateMatrixWorld(true);
      const jelly = JELLY_BONES.map(n => root.getObjectByName(n)).filter(Boolean).map(b => {
        const end = b.children[0];
        const a0 = b.getWorldPosition(new THREE.Vector3()), a1 = end ? end.getWorldPosition(new THREE.Vector3()) : a0.clone().add(new THREE.Vector3(0, 1, 0));
        return { b, rest: b.position.clone(), off: new THREE.Vector3(), vel: new THREE.Vector3(), dir: a1.sub(a0).normalize() };
      });
      const inv = new THREE.Matrix4(), o0 = new THREE.Vector3(), o1 = new THREE.Vector3();
      const scale = size.y;

      // Only the outer body is skinned to the jelly bones. The face, blush, belly and the roots of the
      // arms and legs are pinned to the nearest point of that skin, so a pull stretches them with it.
      const outer = meshes.Body_Outer?.isSkinnedMesh ? meshes.Body_Outer : null;
      const anchorIdx = [], anchorOf = new Map();
      const surface = [];
      if (outer) {
        const v = new THREE.Vector3(), n = outer.geometry.attributes.position.count;
        for (let i = 0; i < n; i++) surface.push(outer.getVertexPosition(i, v).applyMatrix4(outer.matrixWorld).clone());
      }
      const nearest = w => {
        let best = 0, bd = Infinity;
        for (let i = 0; i < surface.length; i++) { const d = surface[i].distanceToSquared(w); if (d < bd) { bd = d; best = i; } }
        if (!anchorOf.has(best)) { anchorOf.set(best, anchorIdx.length); anchorIdx.push(best); }
        return anchorOf.get(best);
      };
      const skins = !outer ? [] : ['FacePlane', 'Blush_L', 'Blush_R', 'Body_Inner'].map(k => meshes[k]).filter(Boolean).map(m => {
        m.geometry = m.geometry.clone(); // the clone shares geometry with the cached model
        const pos = m.geometry.attributes.position;
        const rest = Float32Array.from(pos.array), w = new THREE.Vector3();
        const link = [];
        for (let i = 0; i < pos.count; i++) link.push(nearest(w.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)));
        return { m, pos, rest, link };
      });
      const roots = !outer ? [] : limbs.map(L => ({ L, a: nearest(L.b.getWorldPosition(new THREE.Vector3())), d: new THREE.Vector3() }));
      const p0 = anchorIdx.map(() => new THREE.Vector3()), p1 = anchorIdx.map(() => new THREE.Vector3());
      const dW = anchorIdx.map(() => new THREE.Vector3()), dL = anchorIdx.map(() => new THREE.Vector3());
      const m3 = new THREE.Matrix3(), tmp = new THREE.Vector3();
      const sample = out => {
        scene.updateMatrixWorld(true);
        anchorIdx.forEach((vi, k) => outer.getVertexPosition(vi, out[k]).applyMatrix4(outer.matrixWorld));
      };

      three.current = { renderer, scene, camera, root, pivot, mats, mixer, actions, playOnce, jelly, scale, size, faceKey: null, pull: null };
      setReady(true);

      const clock = new THREE.Clock();
      const frame = () => {
        raf = requestAnimationFrame(frame);
        const T = three.current; if (!T) return;
        const dt = Math.min(0.05, clock.getDelta());
        const t = clock.elapsedTime, st = state.current;
        for (const r of roots) r.L.b.position.sub(r.d);
        mixer.update(dt);
        if (!oneShot) for (const L of limbs) {
          const ang = L.arm ? 0.12 * Math.sin(t * 2.2 + (L.b.name.endsWith('L') ? 0 : Math.PI)) : 0;
          flap.setFromAxisAngle(axis, ang);
          L.b.quaternion.slerp(L.q.clone().multiply(flap), 0.15);
          L.b.position.lerp(L.p, 0.15);
        }
        // floating + soft sway
        pivot.position.y = (st.asleep ? 0.015 : 0.03) * Math.sin(t * Math.PI * 2 / (st.asleep ? 4.6 : 3.4)) * scale;
        const tgtY = T.lookX || 0;
        pivot.rotation.y += ((0.18 * Math.sin(t * 0.45) + tgtY) - pivot.rotation.y) * 0.05;
        pivot.rotation.z = 0.03 * Math.sin(t * Math.PI * 2 / 5.3);
        // jelly springs, pulled toward the drag
        if (outer) { for (const j of jelly) j.b.position.copy(j.rest); sample(p0); }
        const pull = T.pull, plen = pull ? pull.length() : 0;
        for (const j of jelly) {
          const w = pull && plen > 0 ? 0.35 + 0.65 * Math.max(0, j.dir.dot(pull) / plen) : 0;
          const target = pull ? pull.clone().multiplyScalar(w) : new THREE.Vector3();
          const k = pull ? 260 : 140, d = pull ? 22 : 5;
          j.vel.addScaledVector(target.sub(j.off), k * dt).multiplyScalar(Math.max(0, 1 - d * dt));
          j.off.addScaledVector(j.vel, dt);
          // world offset -> parent-local offset
          inv.copy(j.b.parent.matrixWorld).invert();
          o0.set(0, 0, 0).applyMatrix4(j.b.parent.matrixWorld);
          o1.copy(o0).add(j.off).applyMatrix4(inv);
          o0.applyMatrix4(inv);
          j.b.position.copy(j.rest).add(o1.sub(o0));
        }
        // carry the face, belly and limbs along with the stretched skin
        if (outer) {
          sample(p1);
          let any = false;
          for (let k = 0; k < p0.length; k++) { dW[k].subVectors(p1[k], p0[k]); if (dW[k].lengthSq() > 1e-12) any = true; }
          for (const S of skins) {
            if (!any && !S.moved) continue;
            m3.setFromMatrix4(inv.copy(S.m.matrixWorld).invert());
            for (let k = 0; k < dW.length; k++) dL[k].copy(dW[k]).applyMatrix3(m3);
            const a = S.pos.array;
            for (let i = 0; i < S.link.length; i++) { const d = dL[S.link[i]]; a[i * 3] = S.rest[i * 3] + d.x; a[i * 3 + 1] = S.rest[i * 3 + 1] + d.y; a[i * 3 + 2] = S.rest[i * 3 + 2] + d.z; }
            S.pos.needsUpdate = true; S.moved = any;
          }
          for (const r of roots) {
            m3.setFromMatrix4(inv.copy(r.L.b.parent.matrixWorld).invert());
            r.d.copy(tmp.copy(dW[r.a]).applyMatrix3(m3));
            r.L.b.position.add(r.d);
          }
        }
        // idle life
        if (st.idle && !st.mood && !T.drag && !oneShot && t > (T.nextIdle || 4)) {
          T.nextIdle = t + rand(6, 11);
          if (st.asleep) { /* stay put */ } else if (st.face === 'sad') playOnce('tired');
          else playOnce(pick(['wave', 'happy', 'bounce', 'wave']));
        }
        renderer.render(scene, camera);
      };
      frame();
    }).catch(() => cb.current.onFail?.());

    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    });
    ro.observe(el);
    return () => {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); clearTimers();
      renderer.dispose(); renderer.domElement.remove(); three.current = null;
    };
  }, []);

  // ---- colours
  useEffect(() => {
    const T = three.current; if (!T) return;
    const body = new THREE.Color(BODY_COLORS[pet.body || 0]);
    const belly = new THREE.Color(BELLY_COLORS[pet.belly || 0]);
    T.mats.outer.color.copy(body).multiplyScalar(0.98);
    T.mats.limbs.color.copy(body).multiplyScalar(0.94);
    T.mats.inner.color.copy(belly).lerp(body, 0.3); T.mats.inner.emissive.copy(belly).multiplyScalar(0.35);
    const blush = pet.blush ? BLUSH_COLORS[pet.blush] : '#f59aa6';
    T.mats.blush.map?.dispose(); T.mats.blush.map = blushTexture(blush); T.mats.blush.needsUpdate = true;
  }, [pet.body, pet.belly, pet.blush, ready]);

  // ---- face
  useEffect(() => {
    let live = true;
    bakeFace(shownFace || 'smile').then(c => {
      const T = three.current; if (!live || !T) return;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = false; // glTF UV convention
      T.mats.face.map?.dispose(); T.mats.face.map = tex; T.mats.face.needsUpdate = true;
    });
    return () => { live = false; };
  }, [shownFace, ready]);

  // ---- reactions
  const react = (anim, faces, hold = 0.6) => {
    const T = three.current; if (!T) return;
    if (anim) T.playOnce(anim);
    clearTimers();
    const line = Array.isArray(faces) ? faces : faces ? [[faces, 0]] : [];
    line.forEach(([f, at]) => timers.current.push(setTimeout(() => setMood(f), at * 1000)));
    if (line.length) timers.current.push(setTimeout(() => setMood(null), (line.at(-1)[1] + 1 + hold) * 1000));
  };
  const reactRef = useRef(react);
  useEffect(() => { reactRef.current = react; });
  useEffect(() => {
    if (!apiRef) return undefined;
    // map the 2D creature's action names onto the model's animations
    const MAP = { hop: 'bounce', jump: 'happy', spin: 'happy', wiggle: 'happy', shake: 'bounce', stagger: 'tired', yawn: 'tired', look: 'wave', sway: 'wave', chomp: 'receive', yum: 'happy' };
    apiRef.current = {
      perform: (name, faces, _particle, hold) => reactRef.current(MAP[name] || 'bounce', faces, hold),
      emit: () => {},
      jolt: (k = 1) => { const T = three.current; if (!T) return; for (const j of T.jelly) j.vel.add(new THREE.Vector3(rand(-1, 1), rand(-0.6, 0.6), rand(-0.5, 0.5)).multiplyScalar(0.9 * k * T.scale)); },
      mouth: () => { const r = host.current?.getBoundingClientRect(); return r && { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, w: r.width * 0.8 }; },
    };
    return () => { apiRef.current = null; };
  }, [apiRef]);

  // ---- touch: tap, stroke the head, drag (jelly pull), shake left-right
  const drag = useRef(null);
  const down = e => {
    const r = host.current.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    if (u < 0.12 || u > 0.88 || v < 0.05 || v > 0.95) return;
    try { host.current.setPointerCapture(e.pointerId); } catch { /* gone */ }
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: e.clientX, t0: performance.now(), head: v < 0.42, w: r.width, accH: 0, flips: 0, sign: 0, moved: false, petted: false, long: false };
    const T = three.current; if (T) { T.drag = true; T.lookX = (u - 0.5) * 0.8; }
    const d = drag.current;
    timers.current.push(setTimeout(() => { if (drag.current === d && !d.moved) { d.long = true; setMood('kiss'); haptic(); cb.current.onPet?.(); } }, 600));
  };
  const move = e => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const fx = e.clientX - d.px; d.px = e.clientX; d.accH += Math.abs(fx);
    if (Math.abs(fx) > 3) { const s = Math.sign(fx); if (d.sign && s !== d.sign) d.flips++; d.sign = s; }
    const mx = e.clientX - d.x0, my = e.clientY - d.y0;
    if (!d.moved && Math.hypot(mx, my) > 10) { d.moved = true; if (!d.head) setMood('surprise'); }
    if (!d.moved) return;
    const T = three.current;
    if (T) {
      const n = Math.min(1, Math.hypot(mx, my) / d.w / 0.5), soft = Math.sin(n * Math.PI / 2) * 0.26 * T.scale, len = Math.hypot(mx, my) || 1;
      T.pull = new THREE.Vector3(mx / len * soft, -my / len * soft, 0);
    }
    if (d.head && !d.petted && d.accH > d.w * 0.5) { d.petted = true; setMood(pick(['love', 'shy'])); play('touch'); haptic(); cb.current.onPet?.(); }
    if (!d.annoyed && !d.head && Math.hypot(mx, my) > d.w * 0.45) { d.annoyed = true; setMood('annoyed'); cb.current.onAnnoyed?.(); }
  };
  const up = e => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const T = three.current; if (T) { T.drag = false; T.pull = null; T.lookX = 0; }
    const quick = performance.now() - d.t0 < 300 && !d.moved;
    if (quick) {
      if (state.current.asleep) react('bounce', [['surprise', 0]], 1.2);
      else react(pick(['bounce', 'happy', 'wave']), pick([[['happy', 0]], [['laugh', 0]], [['wink', 0]], [['star', 0]], [['surprise', 0], ['happy', 0.4]]]));
      play('touch'); haptic(); cb.current.onTap?.();
    } else if (d.flips >= 6) { react('tired', 'dizzy', 0.6); cb.current.onDizzy?.(); }
    else if (d.annoyed) react('bounce', 'annoyed', 0.8);
    else { clearTimers(); timers.current.push(setTimeout(() => setMood(null), d.petted || d.long ? 1200 : 350)); }
  };

  return (
    <div className={`jelly creature3d ${className}`} style={{ width: `${width}rem`, height: `${h}rem`, position: 'relative', ...style }}>
      <div className="jelly-shadow" />
      <div ref={host} role="button" aria-label="小生物，可以點、摸頭或拖曳" className="jelly-hit"
        style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {!ready && <img src={art('creature')} alt="" style={{ position: 'absolute', inset: '8% 10%', width: '80%', opacity: 0.5, pointerEvents: 'none' }} />}
      {say && <div className="speech" style={{ left: '50%', top: '-0.3rem', transform: 'translateX(-50%)' }}>{say}</div>}
    </div>
  );
}
