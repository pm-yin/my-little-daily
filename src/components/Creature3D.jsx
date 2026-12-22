import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS } from '../lib/game';
import { bakeFace, FACE_BOX } from '../lib/creatureArt';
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
// the drawing area reaches this far (of the creature's size) past each side, so a stretched pull
// or a raised arm is never cut off at the edge of the canvas
const PAD = 0.35, SPAN = 1 + 2 * PAD;
const ANIM = {
  idle: 'Idle_Breath', bounce: 'Tap_Bounce', happy: 'happy', wave: 'wave', receive: 'receive',
  tired: 'tired', sit: 'sitdown', stand: 'sit_to_stand', walk: 'walk',
};
const JELLY_BONES = ['Jelly_Top', 'Jelly_Bottom', 'Jelly_Left', 'Jelly_Right', 'Jelly_TopLeft', 'Jelly_TopRight', 'Jelly_BottomLeft', 'Jelly_BottomRight'];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// Extra actions done in code on top of the animation clips. Each is f(p) for p = 0..1 that returns
// how the whole creature moves (x, y, rx, ry, rz in units of its height / radians, sx, sy) and how far
// each arm (aL, aR) and leg (lL, lR) swings out to its side. land = a jelly wobble when it ends.
const bell = p => Math.sin(p * Math.PI);
const ease = p => p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
const TAU = Math.PI * 2;
const MOVES = {
  spin: { dur: 1.0, f: p => ({ ry: TAU * ease(p), y: 0.08 * bell(p), aL: 0.7 * bell(p), aR: 0.7 * bell(p) }) },
  jump: { dur: 0.9, land: 1, f: p => ({ y: 0.32 * bell(p), sy: p < 0.12 ? 1 - p * 1.5 : 1 + 0.08 * bell(p), sx: p < 0.12 ? 1 + p : 1, aL: 1.3 * bell(p), aR: 1.3 * bell(p), lL: 0.3 * bell(p), lR: 0.3 * bell(p) }) },
  flip: { dur: 1.1, land: 1, f: p => ({ y: 0.38 * bell(p), rz: -TAU * ease(p), aL: 0.9 * bell(p), aR: 0.9 * bell(p) }) },
  glance: { dur: 1.4, f: p => ({ ry: 0.3 * bell(p), rz: 0.05 * bell(p) }) },
  nod: { dur: 0.9, f: p => ({ rx: 0.28 * Math.sin(p * 4 * Math.PI) * (1 - p) }) },
  no: { dur: 1.0, f: p => ({ ry: 0.5 * Math.sin(p * 6 * Math.PI) * (1 - p) }) },
  wiggle: { dur: 1.0, f: p => ({ rz: 0.22 * Math.sin(p * 8 * Math.PI) * (1 - p), sx: 1 + 0.05 * Math.sin(p * 16 * Math.PI) * (1 - p), aL: 0.4 * bell(p), aR: 0.4 * bell(p) }) },
  dance: { dur: 2.6, f: p => { const b = Math.sin(p * 6 * Math.PI); return { rz: 0.16 * b, x: 0.07 * Math.sin(p * 3 * Math.PI), y: 0.05 * Math.abs(b), aL: 1.6 * Math.max(0, b), aR: 1.6 * Math.max(0, -b), lL: 0.35 * Math.max(0, -b), lR: 0.35 * Math.max(0, b) }; } },
  cheer: { dur: 1.4, f: p => { const e = Math.min(1, bell(p) * 1.6); return { y: 0.06 * Math.abs(Math.sin(p * 4 * Math.PI)), aL: 2.5 * e + 0.25 * Math.sin(p * 12 * Math.PI), aR: 2.5 * e - 0.25 * Math.sin(p * 12 * Math.PI) }; } },
  flap: { dur: 1.6, f: p => { const e = bell(p), fl = Math.sin(p * 12 * Math.PI); return { y: 0.14 * e, aL: e * (1.3 + 0.7 * fl), aR: e * (1.3 + 0.7 * fl), lL: 0.2 * e, lR: 0.2 * e }; } },
  waveHi: { dur: 1.8, f: p => { const e = Math.min(1, bell(p) * 1.8); return { rz: -0.08 * e, aR: e * (2.5 + 0.35 * Math.sin(p * 10 * Math.PI)) }; } },
  peek: { dur: 1.8, f: p => { const side = p < 0.5 ? -1 : 1, e = bell((p % 0.5) * 2); return { x: 0.16 * side * e, rz: -0.28 * side * e }; } },
  squish: { dur: 0.8, land: 0.6, f: p => ({ sy: 1 - 0.24 * bell(p), sx: 1 + 0.16 * bell(p), aL: 0.5 * bell(p), aR: 0.5 * bell(p) }) },
  shiver: { dur: 1.0, f: p => ({ x: 0.012 * Math.sin(p * 70) * (1 - p), aL: 0.3, aR: 0.3 }) },
  dizzy: { dur: 1.8, f: p => ({ rz: 0.26 * Math.sin(p * 5 * Math.PI) * (1 - p * 0.5), ry: 0.4 * Math.sin(p * 3 * Math.PI) * (1 - p), x: 0.04 * Math.sin(p * 5 * Math.PI) }) },
  sway: { dur: 2.2, f: p => ({ rz: 0.15 * Math.sin(p * 4 * Math.PI), aL: 0.3 * bell(p), aR: 0.3 * bell(p) }) },
  stretch: { dur: 1.8, f: p => { const e = bell(p); return { sy: 1 + 0.14 * e, sx: 1 - 0.06 * e, aL: 2.7 * e, aR: 2.7 * e, y: 0.03 * e }; } },
  kick: { dur: 1.2, f: p => ({ lL: 0.7 * Math.max(0, Math.sin(p * 4 * Math.PI)), lR: 0.7 * Math.max(0, -Math.sin(p * 4 * Math.PI)), aL: 0.5 * bell(p), aR: 0.5 * bell(p), y: 0.03 * bell(p) }) },
};
const NONE = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, aL: 0, aR: 0, lL: 0, lR: 0 };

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
// the belly ball as a cloud of light, not a solid ball: it shines where you look straight into it and
// fades to nothing towards its rim, so it has no edge
function softLight(mat) {
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      float cloud = pow(facing, 2.6);
      gl_FragColor.rgb *= cloud;
      gl_FragColor.a *= cloud;`);
  };
  mat.customProgramCacheKey = () => 'softLight';
  return mat;
}

// soft round light: white hot middle fading out (tinted by the material colour, added onto the scene)
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // a gaussian-like falloff: no ring, no disc, just light thinning out
  for (let i = 0; i <= 10; i++) { const r = i / 10; gr.addColorStop(r, `rgba(255,255,255,${Math.exp(-r * r * 5.5).toFixed(3)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function blushTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color); gr.addColorStop(0.55, `${color}aa`); gr.addColorStop(1, `${color}00`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
}

// Extra props for the feed and photo screens:
//   interactive = false: touches go to the screen behind (the photo screen moves it with a finger)
//   still: no floating or swaying (for photos);  yaw: turn it (radians);  pose: a held pose, see POSES3D
export default function Creature3D({ onMoveBy, pet, mood: moodStat = 70, width = 6, face = null, say, onTap, onPet, onAnnoyed, onDizzy, apiRef, idle = true, interactive = true, still = false, yaw = 0, pose = null, className = '', style, onFail }) {
  const host = useRef(null);
  const three = useRef(null);
  const stage = useRef(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({});
  useEffect(() => { cb.current = { onTap, onPet, onAnnoyed, onDizzy, onFail, onMoveBy }; });
  const [mood, setMood] = useState(null);
  const shownFace = mood || face;
  const state = useRef({});
  useEffect(() => { state.current = { face, mood, idle, asleep: face === 'sleep', moodStat, still, yaw }; });
  const timers = useRef([]);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const h = width * 1.12;

  // ---- scene
  useEffect(() => {
    let alive = true, raf;
    const el = stage.current;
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
    // something light to reflect: without it the glossy coat mirrors black at the edges, which shows as
    // dark smudges when it turns
    try {
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;
      pm.dispose();
    } catch { /* plain lights only */ }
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
      const pivot = new THREE.Group(), mover = new THREE.Group(); mover.add(root); pivot.add(mover); scene.add(pivot);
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
        inner: softLight(new THREE.MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })),
        limbs: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.88, roughness: 0.3, clearcoat: 0.8 }),
        face: new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
        blush: new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
      };
      if (meshes.Body_Outer) { meshes.Body_Outer.material = mats.outer; meshes.Body_Outer.renderOrder = 2; }
      if (meshes.Body_Inner) { meshes.Body_Inner.material = mats.inner; meshes.Body_Inner.renderOrder = 1; }
      ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].forEach(n => { if (meshes[n]) { meshes[n].material = mats.limbs; meshes[n].renderOrder = 1.7; } });
      // the body is see-through, but the roots of the arms and legs inside it should not show:
      // write the body's depth first (no colour), so only what sticks out of the body is drawn
      if (meshes.Body_Outer) {
        const shell = meshes.Body_Outer.clone();
        shell.material = new THREE.MeshBasicMaterial({ colorWrite: false });
        shell.renderOrder = 1.5; shell.frustumCulled = false;
        meshes.Body_Outer.parent.add(shell);
      }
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
      const dist = size.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.35 * SPAN;
      camera.position.set(0, size.y * 0.05, dist); camera.lookAt(0, 0, 0);

      // animations
      const clock = new THREE.Clock();
      const mixer = new THREE.AnimationMixer(root);
      const clips = {};
      animGltf.animations.forEach(c => { clips[c.name.split('|').pop()] = c; });
      const actions = {};
      Object.entries(ANIM).forEach(([k, n]) => { if (clips[n]) actions[k] = mixer.clipAction(clips[n]); });
      const idleAct = actions.idle; if (idleAct) idleAct.play();
      // a pose held still (photo screen): a code-made action frozen at one moment, or a clip paused
      let held = null, heldAct = null;
      const setPose = P => {
        if (heldAct) { heldAct.stop(); heldAct = null; }
        held = null;
        if (!P) return;
        if (P.move && MOVES[P.move]) held = P;
        else if (P.clip && actions[P.clip]) {
          const a = actions[P.clip];
          a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play();
          a.paused = true; a.time = a.getClip().duration * P.at;
          heldAct = a;
        }
      };
      const isMoving = () => !!move;
      let oneShot = null;
      let move = null;
      const playOnce = (k, fade = 0.2) => {
        if (MOVES[k]) { if (oneShot) { oneShot.fadeOut(0.15); oneShot = null; } move = { m: MOVES[k], t0: clock.elapsedTime }; return; }
        const a = actions[k]; if (!a) return;
        if (oneShot && oneShot !== a) oneShot.fadeOut(fade);
        a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.fadeIn(fade).play();
        oneShot = a;
      };
      mixer.addEventListener('finished', e => { if (e.action === oneShot) { oneShot.fadeOut(0.3); oneShot = null; } });

      // arms and legs: back to rest (with a little flap) when no one-off animation is moving them
      const limbs = ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].map(n => root.getObjectByName(n)).filter(Boolean)
        .map(b => ({ b, q: b.quaternion.clone(), p: b.position.clone(), arm: b.name.startsWith('Arm'), side: Math.sign(b.getWorldPosition(new THREE.Vector3()).x) || 1, base: new THREE.Quaternion(), off: false }));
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
      const gP = new THREE.Vector3(), gN = new THREE.Vector3(), gT = new THREE.Vector3(), gCur = new THREE.Vector3();
      const gQ = new THREE.Quaternion(), gQw = new THREE.Quaternion(), gQp = new THREE.Quaternion(), b2 = new THREE.Quaternion();
      const gPlane = new THREE.Plane(), gRay = new THREE.Raycaster();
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

      // arm and leg meshes hang off their bones: a touch on one grabs that bone
      const limbHits = ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].map(k => meshes[k]).filter(Boolean);
      const swing = new THREE.Quaternion(), IDQ = new THREE.Quaternion();
      const gTint = new THREE.Color(), WARM = new THREE.Color('#ffc46b'), COOL = new THREE.Color('#8fa8d8'), ROSY = new THREE.Color('#ff9fb4'), WHITE = new THREE.Color('#ffffff');
      // the belly light's colour by state: asleep blue, hungry amber, sleepy lavender, low blue-grey, happy gold
      const BED = new THREE.Color('#2f6bff'), HUNGRY_C = new THREE.Color('#ffa84d'), TIRED_C = new THREE.Color('#b8a6ff'), LOW_C = new THREE.Color('#7f9cc8'), GOLD_C = new THREE.Color('#ffd166');
      const stateWant = new THREE.Color();
      const feelBase = new THREE.Color(), feelWant = new THREE.Color();
      const c = h => new THREE.Color(h);
      const FEEL = {
        love: c('#ff6f9f'), kiss: c('#ff6f9f'), shy: c('#ff8fb3'),
        happy: c('#ffcf5c'), laugh: c('#ffcf5c'), cheer: c('#ffd84d'), star: c('#ffe066'), wink: c('#ffc86b'),
        surprise: c('#fff3a8'), aah: c('#ffb46b'), nervous: c('#ff9f5c'),
        annoyed: c('#ff5a3c'), dizzy: c('#8ee08f'),
        sad: c('#6f9cff'), cry: c('#5f8cff'),
        sleep: c('#a993ff'), yawn: c('#c0b0ee'),
      };
      void ROSY;
      // the light inside the belly: a glowing ball (soft halo + bright core) that follows the belly
      const belly = meshes.Body_Inner || null;
      const bellyCentre = new THREE.Vector3(), glowAt = new THREE.Vector3();
      if (belly) { belly.geometry.computeBoundingBox(); belly.geometry.boundingBox.getCenter(bellyCentre); }
      const glowTex = glowTexture();
      const glowMat = (o) => new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, opacity: o });
      const halo = new THREE.Sprite(glowMat(0.5)), core = new THREE.Sprite(glowMat(0.6));
      halo.renderOrder = 2.5; core.renderOrder = 2.6;
      if (belly) scene.add(halo, core);
      const glowSize = size.y;
      const faceMesh = meshes.FacePlane || null, faceParts = ['FacePlane', 'Blush_L', 'Blush_R'].map(k => meshes[k]).filter(Boolean);
      const fP = new THREE.Vector3(), fN = new THREE.Vector3(), fC = new THREE.Vector3(), fM = new THREE.Matrix3();
      // which face-plane vertex sits on the mouth: the drawn mouth is at (344, 304) of the sprite
      let mouthIdx = -1;
      if (faceMesh?.geometry.attributes.uv) {
        const uv = faceMesh.geometry.attributes.uv, mu = (344 - FACE_BOX[0]) / FACE_BOX[2], mv0 = (304 - FACE_BOX[1]) / FACE_BOX[3];
        let bd = Infinity;
        for (let i = 0; i < uv.count; i++) { const d = (uv.getX(i) - mu) ** 2 + (uv.getY(i) - mv0) ** 2; if (d < bd) { bd = d; mouthIdx = i; } }
      }
      const mouthAt = () => {
        if (mouthIdx < 0) return null;
        const v = new THREE.Vector3().fromBufferAttribute(faceMesh.geometry.attributes.position, mouthIdx).applyMatrix4(faceMesh.matrixWorld).project(camera);
        return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };   // 0..1 of the canvas
      };
      const snapshot = () => {
        renderer.render(scene, camera);
        const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height;
        c.getContext('2d').drawImage(renderer.domElement, 0, 0);
        return c;
      };
      const faceNormal = new THREE.Vector3();
      if (faceMesh) {
        // which way the face plane looks: from its normal, flipped if it points into the body
        faceNormal.fromBufferAttribute(faceMesh.geometry.attributes.normal, 0);
        root.updateMatrixWorld(true);
        const wn = faceNormal.clone().applyMatrix3(fM.getNormalMatrix(faceMesh.matrixWorld));
        const out = faceMesh.getWorldPosition(new THREE.Vector3()).sub(new THREE.Box3().setFromObject(meshes.Body_Outer || faceMesh).getCenter(new THREE.Vector3()));
        if (wn.dot(out) < 0) faceNormal.negate();
      }
      const stopOneShot = () => { if (oneShot) { oneShot.fadeOut(0.15); oneShot = null; } };
      three.current = { spinX: { a: 0, v: 0 }, spinY: { a: 0, v: 0 }, mouthAt, snapshot, setPose, isMoving, renderer, scene, camera, root, pivot, mats, mixer, actions, playOnce, stopOneShot, jelly, limbs, limbHits, body: meshes.Body_Outer, scale, size, faceKey: null, pull: null, grab: null };
      setReady(true);

      const frame = () => {
        raf = requestAnimationFrame(frame);
        const T = three.current; if (!T) return;
        const dt = Math.min(0.05, clock.getDelta());
        const t = clock.elapsedTime, st = state.current;
        for (const r of roots) r.L.b.position.sub(r.d);
        for (const L of limbs) if (L.off) { L.b.quaternion.copy(L.base); L.off = false; }
        mixer.update(dt);
        if (!oneShot && !heldAct) for (const L of limbs) {
          if (T.grab?.L === L) continue;
          const ang = L.arm ? 0.12 * Math.sin(t * 2.2 + (L.b.name.endsWith('L') ? 0 : Math.PI)) : 0;
          flap.setFromAxisAngle(axis, ang);
          L.b.quaternion.slerp(L.q.clone().multiply(flap), 0.15);
          L.b.position.lerp(L.p, 0.15);
        }
        // holding a hand or foot: that limb turns to point at the finger
        if (T.grab) {
          const G = T.grab, b = G.L.b;
          b.parent.updateWorldMatrix(true, false);
          b.getWorldPosition(gP);
          camera.getWorldDirection(gN);
          gPlane.setFromNormalAndCoplanarPoint(gN, gP);
          gRay.setFromCamera(G.ndc, camera);
          if (gRay.ray.intersectPlane(gPlane, gT)) {
            const want = gT.sub(gP);
            if (want.lengthSq() > 1e-10) {
              want.normalize();
              b.getWorldQuaternion(gQw);
              gCur.set(0, 1, 0).applyQuaternion(gQw);
              gQ.setFromUnitVectors(gCur, want).multiply(gQw);
              b.parent.getWorldQuaternion(gQp).invert();
              b.quaternion.slerp(gQp.multiply(gQ), 0.35);
            }
          }
        }
        // code-made actions: the whole body, then the arms and legs swing out sideways (about the view axis)
        let mv = NONE;
        if (move) {
          const p = (t - move.t0) / move.m.dur;
          if (p >= 1) { if (move.m.land) for (const j of jelly) j.vel.add(new THREE.Vector3(rand(-0.4, 0.4), -1, rand(-0.3, 0.3)).multiplyScalar(0.8 * move.m.land * scale)); move = null; }
          else mv = { ...NONE, ...move.m.f(p) };
        } else if (held) mv = { ...NONE, ...MOVES[held.move].f(held.p) };
        mover.position.set(mv.x * scale, mv.y * scale, 0);
        // a flick sets it spinning (y: left/right flick, x: up/down flick): free spin with friction,
        // then a spring brings it back to facing you (to the nearest whole turn)
        for (const S of [T.spinY, T.spinX]) {
          if (!S.v && !S.a) continue;
          if (Math.abs(S.v) > 3.2) { S.a += S.v * dt; S.v *= Math.exp(-1.3 * dt); }
          else {
            const goal = Math.round(S.a / TAU) * TAU;
            S.v += ((goal - S.a) * 55 - S.v * 9) * dt; S.a += S.v * dt;
            if (Math.abs(goal - S.a) < 0.003 && Math.abs(S.v) < 0.05) { S.a = 0; S.v = 0; if (S.onStop) { const f = S.onStop; S.onStop = null; f(); } }
          }
        }
        mover.rotation.set(mv.rx + T.spinX.a, mv.ry + T.spinY.a, mv.rz);
        // two-finger stretch: springs toward the fingers' stretch, wobbles back when let go
        const PZ = T.pz || (T.pz = { x: 1, y: 1, vx: 0, vy: 0 });
        const tg = T.pinch || { x: 1, y: 1 };
        PZ.vx += ((tg.x - PZ.x) * 240 - PZ.vx * 13) * dt; PZ.x += PZ.vx * dt;
        PZ.vy += ((tg.y - PZ.y) * 240 - PZ.vy * 13) * dt; PZ.y += PZ.vy * dt;
        mover.scale.set(mv.sx * PZ.x, mv.sy * PZ.y, mv.sx * Math.sqrt(PZ.x));
        if (mv !== NONE) {
          root.updateMatrixWorld(true);
          for (const L of limbs) {
            if (T.grab?.L === L) continue;
            const a = L.arm ? (L.side < 0 ? mv.aL : mv.aR) : (L.side < 0 ? mv.lL : mv.lR);
            if (!a) continue;
            L.base.copy(L.b.quaternion); L.off = true;
            // point the limb (its +Y) a angle up from straight down, out to its side; legs also
            // swing forward. Arms rest pointing forward onto the belly, so this is a direction, not a turn.
            const sn = Math.sin(a), cs = Math.cos(a);
            if (L.arm) gT.set(L.side * sn, -cs, 0.3 * Math.max(0, cs)); else gT.set(L.side * sn * 0.5, -cs, sn * 0.9);
            gT.normalize().applyQuaternion(mover.getWorldQuaternion(gQ));
            L.b.getWorldQuaternion(gQw);
            gCur.set(0, 1, 0).applyQuaternion(gQw);
            swing.setFromUnitVectors(gCur, gT);
            swing.slerp(IDQ, 1 - Math.min(1, Math.abs(a) / 0.7));   // small amounts ease in from rest
            b2.copy(swing).multiply(gQw);
            L.b.parent.getWorldQuaternion(gQp).invert();
            L.b.quaternion.copy(gQp.multiply(b2));
          }
        }
        // floating + soft sway
        pivot.position.y = (st.still ? 0 : 1) * (st.asleep ? 0.015 : 0.03) * Math.sin(t * Math.PI * 2 / (st.asleep ? 4.6 : 3.4)) * scale;
        const tgtY = T.lookX || 0;
        pivot.rotation.y += (((st.still ? 0 : 0.18 * Math.sin(t * 0.45)) + tgtY + (st.yaw || 0)) - pivot.rotation.y) * (st.still ? 0.2 : 0.05);
        pivot.rotation.z = st.still ? 0 : 0.03 * Math.sin(t * Math.PI * 2 / 5.3);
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
        if (st.idle && !st.mood && !T.drag && !oneShot && !move && t > (T.nextIdle || 4)) {
          T.nextIdle = t + rand(5, 10);
          if (st.asleep) { /* stay put */ } else if (st.face === 'sad') playOnce(pick(['tired', 'sway']));
          else playOnce(pick(['wave', 'happy', 'bounce', 'dance', 'flap', 'peek', 'stretch', 'kick', 'waveHi', 'spin', 'sway', 'wiggle', 'nod']));
        }
        // the belly ball glows: its colour follows the mood, touches make it brighter for a while
        if (T.belly) {
          const m = Math.max(0, Math.min(1, (st.moodStat ?? 70) / 100));
          T.glow = (T.glow || 0) - Math.sign(T.glow || 0) * Math.min(Math.abs(T.glow || 0), dt * 0.45);
          T.glowShown = (T.glowShown || 0) + (T.glow - (T.glowShown || 0)) * Math.min(1, dt * 6);
          const g = T.glowShown;
          // happy: warm and golden-pink; low: cool and dim; touches tint it rosy
          // what it feels right now (its reaction, else its state) tints the light; it eases from colour to colour
          const base = feelBase.copy(T.belly);
          if (m >= 0.5) base.lerp(WARM, (m - 0.5) * 0.7); else base.lerp(COOL, (0.5 - m) * 1.2);
          const stateCol = st.asleep ? BED : st.face === 'sad' ? HUNGRY_C : st.face === 'yawn' ? TIRED_C : m < 0.35 ? LOW_C : m >= 0.85 ? GOLD_C : null;
          const cur = stateCol ? stateWant.copy(T.belly).lerp(stateCol, st.asleep ? 1 : 0.85) : base;
          // a reaction (touch, shake, love...) tints it for a moment on top of the state colour
          const react = FEEL[st.mood];
          const want = react ? feelWant.copy(cur).lerp(react, 0.6) : cur;
          if (!T.feel) T.feel = want.clone();
          T.feel.lerp(want, Math.min(1, dt * (react ? 4 : 2)));
          gTint.copy(T.feel);
          if (g > 0) gTint.lerp(WHITE, Math.min(0.3, g * 0.2)); else gTint.lerp(COOL, Math.min(0.5, -g * 0.6));
          const breathe = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / (st.asleep ? 4.6 : 3.4));
          const level = Math.max(0.04, (st.asleep ? 0.12 : 0.18 + 0.32 * m) + 0.3 * breathe + 0.9 * g);   // breathes in and out
          T.mats.inner.emissive.copy(gTint);
          T.mats.inner.emissiveIntensity = level;
          T.mats.outer.emissive.copy(gTint).multiplyScalar(Math.max(0, 0.08 + 0.22 * g));
          if (belly) {
            belly.localToWorld(glowAt.copy(bellyCentre));
            const lv = Math.max(0.05, Math.min(1.25, (st.asleep ? 0.3 : 0.45 + 0.4 * m) + 0.35 * breathe + 0.7 * g));
            halo.position.copy(glowAt); core.position.copy(glowAt);
            halo.material.color.copy(gTint); core.material.color.copy(gTint).lerp(WHITE, st.asleep ? 0.08 : 0.25);
            halo.material.opacity = Math.min(1, 0.55 * lv);
            core.material.opacity = Math.min(1, 0.6 * lv);
            const hs = glowSize * (0.6 + 0.2 * breathe + 0.18 * Math.max(0, g)), cs = glowSize * (0.38 + 0.1 * breathe + 0.1 * Math.max(0, g));
            halo.scale.set(hs, hs, 1); core.scale.set(cs, cs, 1);
          }
        }
        // face and blush are drawn over the body (so its curve never cuts into them); hide them from behind
        if (faceMesh) {
          faceMesh.getWorldPosition(fP);
          fN.copy(faceNormal).applyMatrix3(fM.getNormalMatrix(faceMesh.matrixWorld)).normalize();
          const seen = fN.dot(fC.copy(camera.position).sub(fP)) > 0;
          for (const m of faceParts) m.visible = seen;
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
    T.mats.inner.color.copy(belly).lerp(body, 0.3); T.belly = belly; T.body = body;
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
  const glowUp = (k = 0.5) => { const T = three.current; if (T) T.glow = Math.max(-0.7, Math.min(1.4, (T.glow || 0) + k)); };
  // particles (hearts, notes, Z) over the creature, same as the 2D one
  const [pops, setPops] = useState([]);
  const popId = useRef(0), popTimers = useRef([]);
  const emit = (kind, u, v, n = 1) => {
    const made = Array.from({ length: n }, (_, i) => ({ id: ++popId.current, kind, u: u + rand(-0.08, 0.08), v: v + rand(-0.05, 0.05), dx: rand(-0.6, 0.6), delay: i * 0.12 }));
    setPops(list => [...list, ...made]);
    const ids = new Set(made.map(m => m.id));
    popTimers.current.push(setTimeout(() => setPops(list => list.filter(x => !ids.has(x.id))), 2400 + n * 120));
  };
  const emitRef = useRef(emit);
  useEffect(() => { emitRef.current = emit; });
  useEffect(() => () => popTimers.current.forEach(clearTimeout), []);
  const poseKey = pose ? JSON.stringify(pose) : '';
  useEffect(() => { three.current?.setPose(poseKey ? JSON.parse(poseKey) : null); }, [poseKey, ready]);
  const reactRef = useRef(react);
  useEffect(() => { reactRef.current = react; });
  useEffect(() => {
    if (!apiRef) return undefined;
    // map the 2D creature's action names onto the model's animations
    const MAP = { hop: 'bounce', jump: 'jump', spin: 'spin', wiggle: 'wiggle', shake: 'shiver', stagger: 'dizzy', yawn: 'stretch', look: 'glance', sway: 'sway', chomp: 'receive', yum: 'squish', nod: 'nod', no: 'no', dance: 'dance', cheer: 'cheer', flip: 'flip', flap: 'flap', wave: 'waveHi', kick: 'kick' };
    apiRef.current = {
      perform: (name, faces, particle, hold) => {
        glowUp(name === 'stagger' ? -0.6 : 0.6); reactRef.current(MAP[name] || 'bounce', faces, hold);
        if (particle) emitRef.current(particle, 0.5, 0.2, particle === 'note' ? 3 : 4);
      },
      emit: (...a) => emitRef.current(...a),
      snapshot: () => three.current?.snapshot() || null,
      jolt: (k = 1) => { const T = three.current; if (!T) return; for (const j of T.jelly) j.vel.add(new THREE.Vector3(rand(-1, 1), rand(-0.6, 0.6), rand(-0.5, 0.5)).multiplyScalar(0.9 * k * T.scale)); },
      mouth: () => {
        const r = host.current?.getBoundingClientRect(), sr = stage.current?.getBoundingClientRect(), m = three.current?.mouthAt();
        if (!r) return null;
        if (!m || !sr) return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42, w: r.width };
        return { x: sr.left + sr.width * m.x, y: sr.top + sr.height * m.y, w: r.width };
      },
    };
    return () => { apiRef.current = null; };
  }, [apiRef]);

  // ---- touch: tap, stroke the head, drag (jelly pull), shake left-right
  const drag = useRef(null);
  const ndcOf = (e, r) => new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  // ---- two fingers: pull them apart to stretch it (along the way the fingers lie), move them
  // together to carry it somewhere else. The second finger may land anywhere on the screen.
  const two = useRef(null);
  const fingers = useRef(new Map());
  const endTwo = () => {
    const t = two.current; if (!t) return;
    two.current = null;
    const T = three.current; if (T) { T.pinch = null; T.drag = false; }
    const k = t.k || 1;
    if (k > 1.35) { react(pick(['cheer', 'squish', 'jump']), [['laugh', 0], ['happy', 0.6]], 0.6); play('touch'); }
    else if (k < 0.8) { react('squish', [['surprise', 0], ['happy', 0.5]], 0.6); }
    else { clearTimers(); timers.current.push(setTimeout(() => setMood(null), 600)); }
    if (t.moved) glowUp(0.4);
  };
  useEffect(() => {
    const F = fingers.current;
    const wdown = e => {
      if (!F.size) return;                       // only once a finger is already on the creature
      F.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (F.size === 2 && !two.current) {
        const [a, b] = [...F.values()];
        // drop whatever the first finger was doing
        const d = drag.current; drag.current = null; clearTimers();
        const T = three.current;
        if (T) { T.grab = null; T.pull = null; T.drag = true; T.stopOneShot?.(); T.spinY.v = 0; T.spinX.v = 0; }
        void d;
        two.current = { d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, k: 1, moved: false };
        setMood('surprise'); haptic(); glowUp(0.4);
      }
    };
    const wmove = e => {
      if (!F.has(e.pointerId)) return;
      F.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const t = two.current; if (!t || F.size < 2) return;
      const [a, b] = [...F.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const k = Math.max(0.6, Math.min(1.9, dist / t.d0));
      t.k = k;
      const ang = Math.abs(Math.atan2(b.y - a.y, b.x - a.x));
      const horiz = Math.abs(Math.cos(ang)), vert = Math.abs(Math.sin(ang));
      const T = three.current;
      if (T) {
        // stretch along the fingers, a little thinner the other way (keeps its volume roughly)
        const along = k, across = 1 / Math.sqrt(k);
        T.pinch = { x: horiz * along + vert * across, y: vert * along + horiz * across };
      }
      const dx = mx - t.mx, dy = my - t.my; t.mx = mx; t.my = my;
      if (Math.abs(dx) + Math.abs(dy) > 0) { if (!t.moved && Math.hypot(dx, dy) > 0.5) { t.moved = true; setMood('laugh'); } cb.current.onMoveBy?.(dx, dy); }
      if (k > 1.5 && !t.big) { t.big = true; setMood('surprise'); haptic(); }
    };
    const wup = e => {
      if (!F.has(e.pointerId)) return;
      F.delete(e.pointerId);
      if (two.current && F.size < 2) { endTwo(); F.clear(); }
    };
    window.addEventListener('pointerdown', wdown, true);
    window.addEventListener('pointermove', wmove, true);
    window.addEventListener('pointerup', wup, true);
    window.addEventListener('pointercancel', wup, true);
    return () => {
      window.removeEventListener('pointerdown', wdown, true);
      window.removeEventListener('pointermove', wmove, true);
      window.removeEventListener('pointerup', wup, true);
      window.removeEventListener('pointercancel', wup, true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const down = e => {
    if (two.current) return;
    // touched while spinning: catch it (it turns back to face you) instead of pulling a spinning body
    {
      const T = three.current;
      if (T && (Math.abs(T.spinY.v) > 0.4 || Math.abs(T.spinX.v) > 0.4 || Math.abs(T.spinY.a) > 0.05 || Math.abs(T.spinX.a) > 0.05)) {
        T.spinY.v = 0; T.spinX.v = 0; T.pull = null;
        clearTimers(); setMood('surprise'); haptic(); timers.current.push(setTimeout(() => setMood(null), 700));
        return;
      }
    }
    if (!fingers.current.size) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = host.current.getBoundingClientRect(), sr = stage.current.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    // a hand or a foot? hold it
    const T0 = three.current;
    if (T0 && T0.limbHits.length) {
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndcOf(e, sr), T0.camera);
      const hit = ray.intersectObjects(T0.limbHits, false)[0];
      // the part sticking out of the body, or lying just under its skin (the hands rest against the belly)
      const front = hit && T0.body ? ray.intersectObject(T0.body, false)[0] : null;
      const L = hit && !(front && hit.distance - front.distance > 0.1 * T0.scale) && T0.limbs.find(l => l.b === hit.object.parent);
      if (L) {
        try { host.current.setPointerCapture(e.pointerId); } catch { /* gone */ }
        T0.stopOneShot(); T0.drag = true;
        T0.grab = { L, ndc: ndcOf(e, sr), r: sr };
        drag.current = { id: e.pointerId, grab: true, t0: performance.now(), x0: e.clientX, y0: e.clientY, w: r.width, trail: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
        clearTimers(); setMood(L.arm ? pick(['shy', 'happy', 'love']) : pick(['surprise', 'laugh'])); play('touch'); haptic(); glowUp(0.5);
        return;
      }
    }
    if (u < 0.12 || u > 0.88 || v < 0.05 || v > 0.95) return;
    try { host.current.setPointerCapture(e.pointerId); } catch { /* gone */ }
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: e.clientX, t0: performance.now(), head: v < 0.42, w: r.width, accH: 0, flips: 0, sign: 0, moved: false, petted: false, long: false, trail: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    const T = three.current; if (T) { T.drag = true; T.lookX = (u - 0.5) * 0.8; }
    const d = drag.current;
    timers.current.push(setTimeout(() => { if (drag.current === d && !d.moved) { d.long = true; setMood('kiss'); haptic(); glowUp(0.7); cb.current.onPet?.(); } }, 600));
  };
  const move = e => {
    if (two.current) return;
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    if (d.trail) { d.trail.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (d.trail.length > 8) d.trail.shift(); }
    if (d.grab) {
      const T = three.current; if (!T?.grab) return;
      T.grab.ndc = ndcOf(e, T.grab.r);
      // the body leans a little toward the pull
      const mx = e.clientX - d.x0, my = e.clientY - d.y0, len = Math.hypot(mx, my) || 1;
      const soft = Math.min(1, len / d.w / 0.6) * 0.12 * T.scale;
      T.pull = len > 8 ? new THREE.Vector3(mx / len * soft, -my / len * soft, 0) : null;
      if (!d.held && len > d.w * 0.12) { d.held = true; glowUp(0.4); if (T.grab.L.arm) cb.current.onPet?.(); }
      return;
    }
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
    if (d.head && !d.petted && d.accH > d.w * 0.5) { d.petted = true; setMood(pick(['love', 'shy'])); play('touch'); haptic(); glowUp(0.8); emitRef.current('heart', 0.5, 0.2, 3); d.heartAt = performance.now(); cb.current.onPet?.(); }
    // keep stroking the head and little hearts keep floating up from it
    else if (d.head && d.petted && performance.now() - (d.heartAt || 0) > 380) { d.heartAt = performance.now(); emitRef.current('heart', 0.5, 0.2, 1); }
    if (!d.annoyed && !d.head && Math.hypot(mx, my) > d.w * 0.45) { d.annoyed = true; setMood('annoyed'); glowUp(-0.9); cb.current.onAnnoyed?.(); }
  };
  // a fast flick (finger still moving fast when it lets go) spins it that way
  const flickPrev = useRef(null);
  const tryFlick = (d, T) => {
    const now = performance.now(), tr = d.trail.filter(q => now - q.t < 110);
    if ((d.moved || d.held || d.grab) && tr.length >= 2) {
      const a = tr[0], b = tr.at(-1), dt = Math.max(16, b.t - a.t);
      const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, sp = Math.hypot(vx, vy);   // px per ms
      if (sp > 0.9 && now - d.t0 < 700) {
        const horiz = Math.abs(vx) >= Math.abs(vy);
        // one swipe only wobbles it; a second swipe the same way soon after sets it spinning
        const dir = horiz ? (vx > 0 ? 'r' : 'l') : (vy > 0 ? 'd' : 'u');
        const prev = flickPrev.current; flickPrev.current = { dir, t: now };
        if (!prev || prev.dir !== dir || now - prev.t > 1200) {
          for (const j of T.jelly) j.vel.add(new THREE.Vector3(horiz ? Math.sign(vx) : 0, horiz ? 0 : -Math.sign(vy), 0).multiplyScalar(0.35 * T.scale));
          setMood('surprise'); clearTimers(); timers.current.push(setTimeout(() => setMood(null), 700));
          return true;
        }
        flickPrev.current = null;
        const S = horiz ? T.spinY : T.spinX;
        S.v = Math.max(-34, Math.min(34, S.v + (horiz ? vx : vy) * 9 * (720 / d.w)));
        const turns = Math.abs(S.v) / 9;
        clearTimers(); setMood(turns > 2.2 ? 'surprise' : 'laugh'); play('touch'); haptic(); glowUp(0.5);
        for (const j of T.jelly) j.vel.add(new THREE.Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).multiplyScalar(0.5 * Math.min(1, turns / 2) * T.scale));
        S.onStop = () => {
          if (turns > 2.2) { react('dizzy', [['dizzy', 0]], 1); glowUp(-0.4); cb.current.onDizzy?.(); }
          else react(pick(['happy', 'cheer', 'squish']), [['happy', 0]], 0.6);
        };
        return true;
      }
    }
    return false;
  };
  const up = e => {
    if (two.current) return;
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.grab) {
      const T = three.current; if (T) { T.grab = null; T.drag = false; T.pull = null; }
      if (T && performance.now() - d.t0 < 450 && tryFlick(d, T)) return;
      clearTimers();
      if (d.held) react(pick(['happy', 'cheer', 'squish', 'jump']), [['happy', 0]], 0.8);
      else timers.current.push(setTimeout(() => setMood(null), 700));
      if (performance.now() - d.t0 < 300 && !d.held) cb.current.onTap?.();
      return;
    }
    const T = three.current; if (T) { T.drag = false; T.pull = null; T.lookX = 0; }
    if (T && tryFlick(d, T)) return;
    const quick = performance.now() - d.t0 < 300 && !d.moved;
    if (quick) {
      if (state.current.asleep) react('bounce', [['surprise', 0]], 1.2);
      else react(pick(['bounce', 'happy', 'wave', 'jump', 'spin', 'flip', 'cheer', 'squish', 'wiggle', 'flap', 'nod']), pick([[['happy', 0]], [['laugh', 0]], [['wink', 0]], [['star', 0]], [['surprise', 0], ['happy', 0.4]]]));
      play('touch'); haptic(); glowUp(0.4); cb.current.onTap?.();
    } else if (d.flips >= 6) { react('dizzy', 'dizzy', 0.6); glowUp(-0.6); cb.current.onDizzy?.(); }
    else if (d.annoyed) react('bounce', 'annoyed', 0.8);
    else { clearTimers(); timers.current.push(setTimeout(() => setMood(null), d.petted || d.long ? 1200 : 350)); }
  };

  return (
    <div className={`jelly creature3d ${className}`} style={{ width: `${width}rem`, height: `${h}rem`, position: 'relative', ...style }}>
      <div className="jelly-shadow" />
      <div ref={stage} aria-hidden="true" style={{ position: 'absolute', inset: `${-PAD * 100}%`, pointerEvents: 'none' }} />
      <div ref={host} role="button" aria-label="小生物，可以點、摸頭或拖曳" className="jelly-hit"
        style={{ position: 'absolute', inset: 0, touchAction: 'none', pointerEvents: interactive ? undefined : 'none' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {!ready && <img src={art('creature')} alt="" style={{ position: 'absolute', inset: '8% 10%', width: '80%', opacity: 0.5, pointerEvents: 'none' }} />}
      {pops.map(p => <span key={p.id} className={`pop pop-${p.kind}`} style={{ left: `${p.u * 100}%`, top: `${p.v * 100}%`, '--dx': p.dx, animationDelay: `${p.delay}s` }}>{{ heart: '♥', note: '♪', z: 'Z' }[p.kind]}</span>)}
      {say && <div className="speech" style={{ left: '50%', top: '-0.3rem', transform: 'translateX(-50%)' }}>{say}</div>}
    </div>
  );
}
