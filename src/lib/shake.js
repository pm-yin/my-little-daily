// Phone shake detection. A "shake" is several hard jolts in a short time, measured from the
// accelerometer (gravity included, so it works on every phone). iOS only hands out motion data
// after DeviceMotionEvent.requestPermission(), which must be called from a tap; Android and
// desktop browsers need nothing.

const JOLT = 14;          // m/s² change between samples that counts as a jolt
const WINDOW = 700;       // ms
const NEEDED = 3;         // jolts in WINDOW = a shake
const COOLDOWN = 900;     // ms between shakes

export const shakeSupported = () => typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
export const needsPermission = () => shakeSupported() && typeof DeviceMotionEvent.requestPermission === 'function';

let granted = !needsPermission();
// call from a tap; resolves true when motion data is available
export async function enableShake() {
  if (!shakeSupported()) return false;
  if (granted) return true;
  try { granted = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch { granted = false; }
  // tilting uses the orientation sensor, which iOS asks about separately (same dialog wording)
  try { if (granted && typeof DeviceOrientationEvent?.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch { /* tilt just won't work */ }
  return granted;
}

// cb(gamma) with the phone's left/right tilt in degrees (-90 left side down … +90 right side down)
export function onTilt(cb) {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return () => {};
  const h = e => { if (e.gamma != null) cb(e.gamma); };
  window.addEventListener('deviceorientation', h);
  return () => window.removeEventListener('deviceorientation', h);
}
export const shakeEnabled = () => granted;

// cb({ strength }) on each shake; strength ≈ 1 for an ordinary shake, more for a hard one
export function onShake(cb) {
  if (!shakeSupported()) return () => {};
  let prev = null, jolts = [], lastShake = 0;
  const h = e => {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || a.x == null) return;
    const cur = { x: a.x, y: a.y, z: a.z || 0 };
    if (prev) {
      const d = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
      const t = performance.now();
      if (d > JOLT) {
        jolts = jolts.filter(j => t - j.t < WINDOW);
        jolts.push({ t, d });
        if (jolts.length >= NEEDED && t - lastShake > COOLDOWN) {
          lastShake = t;
          const strength = jolts.reduce((m, j) => m + j.d, 0) / jolts.length / (JOLT * 1.6);
          jolts = [];
          cb({ strength: Math.min(2.5, Math.max(0.6, strength)) });
        }
      }
    }
    prev = cur;
  };
  window.addEventListener('devicemotion', h);
  return () => window.removeEventListener('devicemotion', h);
}
