import { useEffect, useState } from 'react';
import { art } from '../lib/art';
import { play } from '../lib/sound';

// Every touch anywhere drops a little flower that grows and fades (Unity: TouchEffectSpawner +
// TouchEffectAnimation: sprites touch_1..4 in turn, scale 0.6 -> 1.4 over 0.6 s while fading out).
// Off a button it also makes the touch sound; buttons have their own sounds.
const SPRITES = 4;
const LIFE_MS = 600;
const QUIET = 'button, [role="button"], a, input, textarea, select, label, canvas';
let next = 0, uid = 0;

export default function TouchFx() {
  const [fx, setFx] = useState([]);
  useEffect(() => {
    const down = e => {
      if (e.button > 0) return;   // right / middle mouse button
      const item = { id: ++uid, x: e.clientX, y: e.clientY, img: `touch_${(next % SPRITES) + 1}` };
      next++;
      setFx(list => [...list.slice(-11), item]);
      setTimeout(() => setFx(list => list.filter(f => f.id !== item.id)), LIFE_MS + 50);
      if (!e.target.closest?.(QUIET)) play('touch');
    };
    // capture phase, so gestures that stop propagation (wall, drawing, creature) still show it
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, []);
  return (
    <div className="touch-fx" aria-hidden="true">
      {fx.map(f => <img key={f.id} src={art(f.img)} alt="" style={{ left: f.x, top: f.y }} />)}
    </div>
  );
}
