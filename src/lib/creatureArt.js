import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS } from './game';
import { art } from './art';

export const CREATURE_W = 690, CREATURE_H = 713;

// Faces from the Unity project, aligned to the faceless body: [left %, top %, width %] of the sprite.
export const FACES = {
  smile: [28.84, 26.95, 42.17],
  happy: [29.1, 31.32, 41.3],
  annoyed: [31.28, 29.98, 37.83],
  sad: [30.49, 31.08, 39.71],
  sleep: [32.96, 37.18, 34.06],
  surprise: [33.5, 35.31, 32.9],
};

// Extra faces drawn in code, in the same style as the Unity ones (colour #983324, round dot eyes).
const INK = '#983324', PINK = '#f27c8f', TONGUE = '#f59aa6', TEAR = '#8fcdf2', GOLD = '#f7c64a';
const EL = [253, 274], ER = [436, 274], MO = [344, 304];
function drawFace(g, name) {
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = INK; g.fillStyle = INK;
  const dot = ([x, y], dx = 0, dy = 0, r = 25) => { g.fillStyle = INK; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); };
  const arc = ([x, y], up, w = 30, h = 22) => {   // closed eye: up = ^ (happy), !up = ∪
    g.beginPath(); g.moveTo(x - w, y + (up ? 8 : -6)); g.quadraticCurveTo(x, y + (up ? -h - 6 : h + 4), x + w, y + (up ? 8 : -6)); g.stroke();
  };
  const line = ([x, y], tilt = 0) => { g.beginPath(); g.moveTo(x - 28, y + tilt); g.lineTo(x + 28, y - tilt); g.stroke(); };
  const heart = ([x, y], r, color) => {
    g.save(); g.translate(x, y); g.scale(r / 16, r / 16); g.fillStyle = color;
    g.beginPath(); g.moveTo(0, 14); g.bezierCurveTo(-22, -2, -14, -20, 0, -8); g.bezierCurveTo(14, -20, 22, -2, 0, 14); g.fill();
    g.restore();
  };
  const star = ([x, y], r) => {
    g.save(); g.fillStyle = GOLD; g.lineWidth = 5; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r; g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  };
  const smile = (w = 34, h = 22) => { g.beginPath(); g.moveTo(MO[0] - w, MO[1] - 6); g.quadraticCurveTo(MO[0], MO[1] + h, MO[0] + w, MO[1] - 6); g.stroke(); };
  const openMouth = (w = 34, h = 36, tongue = true) => {   // D-shaped open smile
    g.beginPath(); g.moveTo(MO[0] - w, MO[1] - 8); g.quadraticCurveTo(MO[0], MO[1] - 2, MO[0] + w, MO[1] - 8);
    g.quadraticCurveTo(MO[0] + w * 0.9, MO[1] + h, MO[0], MO[1] + h); g.quadraticCurveTo(MO[0] - w * 0.9, MO[1] + h, MO[0] - w, MO[1] - 8); g.fill();
    if (tongue) { g.save(); g.clip(); g.fillStyle = TONGUE; g.beginPath(); g.ellipse(MO[0], MO[1] + h, w * 0.6, h * 0.5, 0, 0, 7); g.fill(); g.restore(); }
  };
  const wavy = (w = 32) => { g.lineWidth = 9; g.beginPath(); g.moveTo(MO[0] - w, MO[1]); for (let i = 1; i <= 4; i++) g.quadraticCurveTo(MO[0] - w + (i - 0.5) * w / 2, MO[1] + (i % 2 ? -10 : 10), MO[0] - w + i * w / 2, MO[1]); g.stroke(); g.lineWidth = 12; };
  const blushLines = () => {
    g.save(); g.strokeStyle = PINK; g.lineWidth = 6;
    for (const [x, y] of [[EL[0] - 18, EL[1] + 40], [ER[0] - 2, ER[1] + 40]]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + i * 11, y + 9); g.lineTo(x + i * 11 + 8, y - 5); g.stroke(); }
    g.restore();
  };
  const drop = (x, y, r, color) => { g.save(); g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r * 1.8); g.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); g.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.8); g.fill(); g.restore(); };

  switch (name) {
    case 'wink': arc(EL, true); dot(ER); openMouth(30, 32); break;
    case 'love': heart(EL, 36, '#e8506a'); heart(ER, 36, '#e8506a'); openMouth(32, 34); break;
    case 'star': star(EL, 36); star(ER, 36); openMouth(34, 40); break;
    case 'shy': arc(EL, false, 26, 16); arc(ER, false, 26, 16); blushLines(); wavy(24); break;
    case 'cry':
      arc(EL, false, 28, 18); arc(ER, false, 28, 18);
      g.save(); g.fillStyle = TEAR; g.globalAlpha = 0.9;
      for (const [x] of [EL, ER]) { g.beginPath(); g.ellipse(x, EL[1] + 58, 13, 40, 0, 0, 7); g.fill(); }
      g.restore();
      g.beginPath(); g.moveTo(MO[0] - 32, MO[1] + 18); g.quadraticCurveTo(MO[0], MO[1] - 18, MO[0] + 32, MO[1] + 18); g.closePath(); g.fill();
      break;
    case 'dizzy':
      for (const [x, y] of [EL, ER]) { g.lineWidth = 7; g.beginPath(); for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = 2 + a * 1.9; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } g.stroke(); }
      g.lineWidth = 12; wavy(32); break;
    case 'tongue':
      dot(EL); dot(ER); smile(32, 20);
      g.save(); g.fillStyle = TONGUE; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath();
      g.moveTo(MO[0] + 2, MO[1] + 6); g.lineTo(MO[0] + 34, MO[1] + 6); g.arc(MO[0] + 18, MO[1] + 8, 16, 0, Math.PI); g.closePath(); g.fill(); g.stroke(); g.restore();
      break;
    case 'yawn':
      line(EL, 3); line(ER, -3);
      g.beginPath(); g.ellipse(MO[0], MO[1] + 12, 24, 34, 0, 0, 7); g.fill();
      g.save(); g.fillStyle = TONGUE; g.beginPath(); g.ellipse(MO[0], MO[1] + 34, 15, 10, 0, 0, 7); g.fill(); g.restore();
      drop(ER[0] + 38, ER[1] + 8, 9, TEAR);
      break;
    case 'laugh': arc(EL, true); arc(ER, true); openMouth(42, 46); break;
    case 'kiss':
      arc(EL, false, 26, 16); arc(ER, false, 26, 16);
      g.lineWidth = 10; g.beginPath(); g.moveTo(MO[0] - 8, MO[1] - 18); g.quadraticCurveTo(MO[0] + 16, MO[1] - 13, MO[0], MO[1]); g.quadraticCurveTo(MO[0] + 16, MO[1] + 13, MO[0] - 8, MO[1] + 18); g.stroke();
      heart([MO[0] + 62, MO[1] - 26], 17, '#e8506a');
      break;
    case 'nervous': dot(EL, 0, 0, 20); dot(ER, 0, 0, 20); wavy(28); drop(ER[0] + 58, ER[1] - 60, 12, TEAR); break;
    case 'lookL': dot(EL, -16, -2); dot(ER, -16, -2); smile(24, 14); break;
    case 'lookR': dot(EL, 16, -2); dot(ER, 16, -2); smile(24, 14); break;
    case 'aah':   // mouth wide open, waiting for the food
      dot(EL, 0, -6, 27); dot(ER, 0, -6, 27);
      g.beginPath(); g.ellipse(MO[0], MO[1] + 18, 34, 42, 0, 0, 7); g.fill();
      g.save(); g.clip(); g.fillStyle = TONGUE; g.beginPath(); g.ellipse(MO[0], MO[1] + 52, 24, 18, 0, 0, 7); g.fill(); g.restore();
      break;
    case 'chew':   // munching, two frames
      arc(EL, true); arc(ER, true); wavy(26); break;
    case 'chew2':
      arc(EL, true); arc(ER, true);
      g.beginPath(); g.ellipse(MO[0], MO[1] + 4, 16, 11, 0, 0, 7); g.fill();
      break;
    default: break;
  }
  g.restore();
}
export const DRAWN_FACES = ['wink', 'love', 'star', 'shy', 'cry', 'dizzy', 'tongue', 'yawn', 'laugh', 'kiss', 'nervous', 'lookL', 'lookR', 'aah', 'chew', 'chew2'];

const images = new Map();
export function loadImage(src) {
  if (!images.has(src)) {
    images.set(src, new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
    }));
  }
  return images.get(src);
}

const canvas = () => { const c = document.createElement('canvas'); c.width = CREATURE_W; c.height = CREATURE_H; return c; };

// Soft radial ellipse (same maths as the CSS radial-gradient overlays).
function ellipse(g, cx, cy, rx, ry, stops) {
  g.save();
  g.translate(cx * CREATURE_W, cy * CREATURE_H);
  g.scale(rx * CREATURE_W, ry * CREATURE_H);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  stops.forEach(([o, c]) => grad.addColorStop(o, c));
  g.fillStyle = grad;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

const baked = new Map();
// The creature with its colours and (optionally) a face, drawn into a canvas at native size.
// face = null keeps the original painted face.
export function bakeCreature(pet, face = null) {
  const key = `${pet.body}-${pet.belly}-${pet.blush}-${face || ''}`;
  if (baked.has(key)) return baked.get(key);
  const job = (async () => {
    const name = face ? 'creature_blank' : 'creature';
    // A chosen blush colour replaces the painted blush: start from the art with it removed,
    // then repaint the original blush shape (blush_mask) in the chosen colour.
    const [base, paint, mask] = await Promise.all([
      loadImage(art(name)),
      loadImage(art(pet.blush ? `${name}_noblush` : name)),
      pet.blush ? loadImage(art('blush_mask')) : null,
    ]);
    const faceImg = face && FACES[face] ? await loadImage(art(`face_${face}`)) : null;
    const c = canvas(), g = c.getContext('2d');
    g.drawImage(paint, 0, 0);
    const layer = (paint, op, alpha) => {
      const o = canvas(), og = o.getContext('2d');
      paint(og);
      og.globalCompositeOperation = 'destination-in';
      og.drawImage(base, 0, 0);
      g.save(); g.globalCompositeOperation = op; g.globalAlpha = alpha; g.drawImage(o, 0, 0); g.restore();
    };
    const body = pet.body ? BODY_COLORS[pet.body] : null;
    const belly = pet.belly ? BELLY_COLORS[pet.belly] : null;
    const blush = pet.blush ? BLUSH_COLORS[pet.blush] : null;
    if (body) layer(og => { og.fillStyle = body; og.fillRect(0, 0, CREATURE_W, CREATURE_H); }, 'multiply', 0.65);
    if (belly) layer(og => ellipse(og, 0.5, 0.64, 0.22, 0.17, [[0, belly], [0.55, `${belly}cc`], [1, `${belly}00`]]), 'source-over', 0.8);
    if (blush && mask) {
      const o = canvas(), og = o.getContext('2d');
      og.drawImage(mask, 0, 0);
      og.globalCompositeOperation = 'source-in';
      og.fillStyle = blush; og.fillRect(0, 0, CREATURE_W, CREATURE_H);
      g.save(); g.globalAlpha = 0.9; g.drawImage(o, 0, 0); g.restore();
    }
    if (face && !faceImg) drawFace(g, face);
    if (faceImg) {
      const [l, t, w] = FACES[face];
      const fw = w / 100 * CREATURE_W;
      g.drawImage(faceImg, l / 100 * CREATURE_W, t / 100 * CREATURE_H, fw, fw * faceImg.height / faceImg.width);
    }
    return c;
  })();
  baked.set(key, job);
  job.catch(() => baked.delete(key));
  return job;
}

// Alpha of the plain sprite, for hit-testing taps against the body shape.
let alphaJob = null;
export function creatureAlpha() {
  if (!alphaJob) {
    alphaJob = loadImage(art('creature')).then(im => {
      const c = canvas(), g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, CREATURE_W, CREATURE_H).data;
      return (u, v) => {
        const x = Math.floor(u * CREATURE_W), y = Math.floor(v * CREATURE_H);
        if (x < 0 || y < 0 || x >= CREATURE_W || y >= CREATURE_H) return 0;
        return d[(y * CREATURE_W + x) * 4 + 3];
      };
    });
  }
  return alphaJob;
}

// Just the face (no body), cropped around the eyes and mouth, for the 3D creature's face plane.
// FACE_BOX = [x, y, w, h] of the 690 x 713 sprite.
export const FACE_BOX = [172, 196, 345, 190];
const facesBaked = new Map();
export function bakeFace(face = 'smile') {
  const name = face || 'smile';
  if (facesBaked.has(name)) return facesBaked.get(name);
  const job = (async () => {
    const full = canvas(), g = full.getContext('2d');
    if (FACES[name]) {
      const img = await loadImage(art(`face_${name}`));
      const [l, t, w] = FACES[name];
      const fw = w / 100 * CREATURE_W;
      g.drawImage(img, l / 100 * CREATURE_W, t / 100 * CREATURE_H, fw, fw * img.height / img.width);
    } else drawFace(g, name);
    const [x, y, w, h] = FACE_BOX;
    const c = document.createElement('canvas'); c.width = w * 1.5; c.height = h * 1.5;
    c.getContext('2d').drawImage(full, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  })();
  facesBaked.set(name, job);
  job.catch(() => facesBaked.delete(name));
  return job;
}
