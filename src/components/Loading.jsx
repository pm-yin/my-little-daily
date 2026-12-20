import { useEffect, useRef, useState } from 'react';
import { art } from '../lib/art';
import { play, unlockAudio } from '../lib/sound';

// The opening loading screen: the forest picture from the Unity project (02_Loading), and a bar that
// fills along the thin line under its "Loading..." text while the pictures, the 3D model and the
// screens' code load. It stays at least a moment so it doesn't just flash, and never longer than
// MAX_MS even if something is slow (the app keeps loading the rest behind it).

const BASE = import.meta.env.BASE_URL;
const IMAGES = ['loading_clean', 'bg_bedroom', 'bg_living', 'creature', 'creature_blank', 'creature_noblush', 'creature_blank_noblush', 'face_smile', 'face_happy',
  'tab_home', 'tab_murmur', 'tab_diary', 'tab_wall', 'mail', 'icon_settings', 'icon_camera', 'status_pill', 'wall_room'];
const MIN_MS = 1200, MAX_MS = 9000;

const image = name => new Promise(res => { const im = new Image(); im.onload = im.onerror = res; im.src = art(name); });
const file = path => fetch(`${BASE}${path}`).then(r => r.arrayBuffer()).catch(() => {});

export default function Loading({ ready, onDone }) {
  const [target, setTarget] = useState(0);
  const [shown, setShown] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const t0 = useRef(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  // load everything, counting what has finished
  useEffect(() => {
    t0.current = performance.now();
    const jobs = [
      ...IMAGES.map(image),
      file('models/creature.glb'), file('models/creature_anims.glb'),
      import('./Creature3D').catch(() => {}),
    ];
    let n = 0;
    jobs.forEach(j => j.then(() => setTarget(++n / jobs.length)));
  }, []);

  // the bar eases toward what has loaded (and toward the end once time is up)
  useEffect(() => {
    let raf;
    const tick = () => {
      const el = performance.now() - t0.current;
      const goal = el > MAX_MS ? 1 : Math.min(target, ready ? 1 : 0.92);
      setShown(s => {
        const next = s + (goal - s) * 0.08 + (goal > s ? 0.002 : 0);
        return Math.min(goal, next);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ready]);

  // once everything is in (and it has shown for a moment), wait for a tap to go into the room
  // the bar and its text fade away first, then the button comes in
  const [barGone, setBarGone] = useState(false);
  const [canEnter, setCanEnter] = useState(false);
  useEffect(() => {
    if (barGone || shown < 0.999 || !ready) return undefined;
    const wait = Math.max(0, MIN_MS - (performance.now() - t0.current)) + 150;
    const a = setTimeout(() => setBarGone(true), wait);
    return () => clearTimeout(a);
  }, [shown, ready, barGone]);
  useEffect(() => {
    if (!barGone) return undefined;
    const b = setTimeout(() => setCanEnter(true), 450);
    return () => clearTimeout(b);
  }, [barGone]);
  const enter = () => {
    if (!canEnter || leaving) return;
    unlockAudio(); play('click');
    setLeaving(true);
    setTimeout(() => done.current?.(), 500);
  };

  return (
    // a touch anywhere starts the music (phones only allow sound after a touch)
    <div className={`loading ${leaving ? 'out' : ''} ${canEnter ? 'ready' : ''}`} onPointerDown={unlockAudio} onClick={enter}>
      <div className="loading-art" style={{ backgroundImage: `url(${art('loading_clean')})` }}>
        <div className={`loading-progress ${barGone ? 'gone' : ''}`}>
          <div className="loading-text">Loading...</div>
          <div className="loading-bar" role="progressbar" aria-label="載入中" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown * 100)}>
            <div style={{ width: `${shown * 100}%` }} />
          </div>
        </div>
        {canEnter && <button className="loading-enter" onClick={e => { e.stopPropagation(); enter(); }}>點一下，進入房間</button>}
      </div>
    </div>
  );
}
