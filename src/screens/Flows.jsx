import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { MOODS, PAINT_COLORS, shortDate, newDay, feedOutcome, HUNGRY_BELOW, addAffection, FLOWER_TYPES, flowerTypeOf } from '../lib/game';
import { DrawPad, DrawTools, Flow, Palette } from '../components/ui';
import { art } from '../lib/art';
import { bakeCreature, CREATURE_W, CREATURE_H } from '../lib/creatureArt';
import FeedScene from './FeedScene';
import { identifyFood } from '../lib/recognize';
const Creature3D = lazy(() => import('../components/Creature3D'));
import { play } from '../lib/sound';
import { shareImage, tap } from '../lib/platform';


// ---------------------------------------------------------------- paint a day's flower
export function PaintFlow({ params }) {
  const { save, updateDay, today, back, showToast } = useApp();
  const key = params.key || today;
  const day = save.days[key] || newDay(key);
  const pad = useRef(null);
  const [color, setColor] = useState(PAINT_COLORS[0]);
  const [size, setSize] = useState(26);
  const [opacity, setOpacity] = useState(0.7);
  const [tool, setTool] = useState('pen');
  const base = MOODS[day.mood]?.color;
  // which flower: the day's own, or another one picked here (a new kind starts unpainted)
  const savedType = flowerTypeOf({ ...day, key });
  const [type, setType] = useState(savedType);
  const keepPaint = type === savedType && day.flower?.painted;
  const MASK = art(`flower_${type}`);

  if (!day.finished) {
    return (
      <Flow title="幫花上色" actions={<button className="btn btn-primary" onClick={back}>知道了</button>}>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', textAlign: 'center', padding: '0.6rem' }}>
          <div><img src={art('sprout')} alt="" style={{ width: '2rem' }} /><p>這天的花還沒開，先完成碎碎念吧。</p></div>
        </div>
      </Flow>
    );
  }
  const save_ = () => {
    // painted layer = mood tint + strokes, multiplied over the white flower when shown
    const out = document.createElement('canvas'); out.width = out.height = 512;
    const g = out.getContext('2d');
    if (!keepPaint && base) { g.globalAlpha = 0.75; g.fillStyle = base; g.fillRect(0, 0, 512, 512); g.globalAlpha = 1; }
    g.drawImage(pad.current.canvas, 0, 0, 512, 512);
    const url = out.toDataURL('image/png');
    updateDay(key, (d, s) => { d.flower = { painted: url, paintedAt: Date.now(), type }; s.stats.mood = Math.min(100, s.stats.mood + 5); });
    play('complete'); showToast('花朵種到花牆上了！'); back();
  };
  return (
    <Flow title={`${shortDate(key)} 的花`} sub="在花朵上塗色，空白處不會被畫到"
      actions={<>
        <button className="btn btn-ghost" onClick={back}>取消</button>
        <button className="btn btn-primary" onClick={save_}>完成</button>
      </>}>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
        <div style={{ position: 'relative', width: '8rem', height: `${8 * 945 / 890}rem`, maxHeight: '100%' }}>
          <img src={MASK} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} draggable="false" />
          {base && !keepPaint && <div style={{ position: 'absolute', inset: 0, background: base, opacity: .75, WebkitMask: `url(${MASK}) center / 100% 100% no-repeat`, mask: `url(${MASK}) center / 100% 100% no-repeat`, mixBlendMode: 'multiply' }} />}
          <DrawPad key={type} padRef={pad} color={color} size={size} opacity={opacity} tool={tool} maskUrl={MASK} initial={keepPaint || undefined} style={{ position: 'absolute', inset: 0 }} />
        </div>
      </div>
      <div className="flower-kinds" role="radiogroup" aria-label="花的種類">
        {FLOWER_TYPES.map(f => (
          <button key={f.id} role="radio" aria-checked={type === f.id} className={type === f.id ? 'on' : ''} onClick={() => { play('click'); setType(f.id); }}>
            <img src={art(`flower_${f.id}`)} alt="" draggable="false" /><span>{f.name}</span>
          </button>
        ))}
      </div>
      <div style={{ padding: '0.15rem 0' }}><DrawTools pad={pad} tool={tool} onTool={setTool} colorDot={color} /></div>
      <div style={{ background: 'var(--paper)', borderRadius: '0.6rem 0.6rem 0 0', padding: '0.3rem 0.5rem 0.1rem', boxShadow: '0 -0.04rem 0.15rem rgba(0,0,0,.05)' }}>
        <Palette colors={PAINT_COLORS} value={color} onChange={setColor} />
        <label className="slider" style={{ marginTop: '0.2rem' }}><span>大小</span><input type="range" min="6" max="60" value={size} onChange={e => setSize(+e.target.value)} /><span>{size}</span></label>
        <label className="slider"><span>濃淡</span><input type="range" min="0.1" max="1" step="0.05" value={opacity} onChange={e => setOpacity(+e.target.value)} /><span>{Math.round(opacity * 100)}%</span></label>
      </div>
    </Flow>
  );
}

// ---------------------------------------------------------------- feeding mission
export function FeedFlow({ params = {} }) {
  const { save, update, updateDay, today, back } = useApp();
  // the picture of it by its empty bowl only when you came from its "I'm hungry" bubble
  const [step, setStep] = useState(params.ask ? 'intro' : 'draw'); // (intro ->) draw -> eating -> done
  const [color, setColor] = useState(PAINT_COLORS[1]);
  const [tool, setTool] = useState('pen');
  const [size, setSize] = useState(22);
  const [opacity, setOpacity] = useState(1);
  const [food, setFood] = useState(null);
  const [guess, setGuess] = useState(null);   // what the drawing is, guessed on the phone
  const [outcome] = useState(() => feedOutcome(save.stats, save.days[today]?.feeds || 0));
  const pad = useRef(null);
  const name = save.pet.name;
  const hungry = save.stats.fullness < HUNGRY_BELOW;

  const submit = () => {
    if (pad.current.isEmpty()) return;
    const url = pad.current.toDataURL(256);
    setFood(url); setGuess(identifyFood(url));
    setStep('eating'); play('click'); tap();
  };
  const finished = () => {
    const o = outcome;
    update(s => {
      for (const k of ['fullness', 'mood', 'health']) s.stats[k] = Math.min(100, s.stats[k] + o[k]);
      addAffection(s, o.intimacy);
      return s;
    });
    updateDay(today, d => { d.fedAt = Date.now(); d.feeds = (d.feeds || 0) + 1; });
    setStep('done');
  };

  if (step === 'intro') {
    return (
      <Flow title={hungry ? '今日一點點' : '做點心給牠'} sub={hungry ? `${name}好像有點餓了…` : outcome.full ? `${name}現在很飽，還要餵嗎？` : `${name}嘴饞了，做點好吃的吧`}
        actions={<>
          <button className="btn btn-ghost" onClick={back}>等等再說</button>
          <button className="btn btn-primary" onClick={() => { play('click'); setStep('draw'); }}>做一份食物</button>
        </>}>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '0 0.5rem' }}>
          <img src={art('mission_hungry')} alt="" style={{ width: '100%', borderRadius: '0.3rem', boxShadow: 'var(--shadow)' }} />
        </div>
      </Flow>
    );
  }
  if (step === 'draw') {
    return (
      <Flow title="製作一份食物給牠" sub="畫好輪廓後，用油漆桶把它填滿顏色吧！" onBack={params.ask ? () => setStep('intro') : back}
        actions={<>
          <button className="btn btn-ghost" onClick={() => { play('back'); if (params.ask) setStep('intro'); else back(); }}>{params.ask ? '上一步' : '等等再說'}</button>
          <button className="btn btn-primary" onClick={submit}>送出</button>
        </>}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.16rem', minHeight: 0 }}>
          <DrawPad padRef={pad} color={color} size={size} opacity={opacity} tool={tool} background="#fffaf2" initial={food || undefined}
            style={{ width: '8.8rem', height: '8.8rem', flex: 'none', borderRadius: '0.25rem', boxShadow: 'var(--shadow), inset 0 0 0 0.03rem #ead8c4' }} />
          <DrawTools pad={pad} tool={tool} onTool={setTool} colorDot={color} />
          <Palette colors={PAINT_COLORS} value={color} onChange={setColor} />
          <div style={{ width: '8.8rem' }}>
            <label className="slider"><span>大小</span><input type="range" min="4" max="60" value={size} onChange={e => setSize(+e.target.value)} /><span>{size}</span></label>
            <label className="slider"><span>濃淡</span><input type="range" min="0.1" max="1" step="0.05" value={opacity} onChange={e => setOpacity(+e.target.value)} /><span>{Math.round(opacity * 100)}%</span></label>
          </div>
        </div>
      </Flow>
    );
  }
  return (
    <Flow title={step !== 'done' ? '開動囉～' : outcome.full ? '吃不下了～' : '太棒了！'} sub={step === 'done' ? null : `${name}在等你餵牠`}
      onBack={step === 'done' ? back : () => setStep('draw')}
      actions={step === 'done' && <button className="btn btn-primary" onClick={() => { play('click'); back(); }}>{hungry ? '完成任務' : '回到小屋'}</button>}>
      <FeedScene pet={save.pet} food={food} guess={guess} bites={outcome.bites} full={outcome.full} onFinished={finished} use3d={save.settings.creature3d !== false} mood={save.stats.mood} />
      {step === 'done' && (
        <p style={{ textAlign: 'center', fontSize: '0.4rem', margin: '0.2rem' }}>
          {outcome.full ? `${name}只咬了一小口就飽了。親密度 +${outcome.intimacy}` : `牠很喜歡你做的食物！飽足感 +${outcome.fullness}・親密度 +${outcome.intimacy}`}
        </p>
      )}
    </Flow>
  );
}

// ---------------------------------------------------------------- photo with the creature
// Camera feed + the creature, posed: pick a face and a pose, rotate / flip / resize with the
// buttons, or drag (one finger) and pinch-rotate (two fingers) on the photo. Falls back to a room
// picture when there is no camera. The result goes to the system share sheet (which also
// offers "Save Image").
const PHOTO_FACES = [
  [null, '原本'], ['happy', '開心'], ['laugh', '大笑'], ['wink', '眨眼'], ['love', '愛心'], ['star', '星星眼'],
  ['shy', '害羞'], ['tongue', '吐舌'], ['kiss', '親親'], ['surprise', '驚訝'], ['sleep', '睡覺'], ['yawn', '哈欠'],
  ['cry', '哭哭'], ['dizzy', '暈暈'], ['annoyed', '生氣'], ['lookL', '看左邊'], ['lookR', '看右邊'],
];
// sx / sy squash and stretch, r adds to the rotation
const POSES = [
  ['stand', '站好', { sx: 1, sy: 1, r: 0 }],
  ['tilt', '歪頭', { sx: 1, sy: 1, r: -16 }],
  ['stretch', '伸懶腰', { sx: 0.86, sy: 1.16, r: 0 }],
  ['squash', '扁扁', { sx: 1.2, sy: 0.82, r: 0 }],
  ['lean', '靠過來', { sx: 0.96, sy: 1.04, r: 28 }],
  ['lie', '躺平', { sx: 1, sy: 1, r: 90 }],
  ['flipover', '倒立', { sx: 1, sy: 1, r: 180 }],
];
// the 3D creature can really pose: p3 = an action held at one moment, or an animation clip paused
const POSES_3D = [
  ['stand', '站好', { sx: 1, sy: 1, r: 0 }],
  ['wave', '揮手', { sx: 1, sy: 1, r: 0, p3: { move: 'waveHi', p: 0.5 } }],
  ['cheer', '歡呼', { sx: 1, sy: 1, r: 0, p3: { move: 'cheer', p: 0.5 } }],
  ['fly', '飛起來', { sx: 1, sy: 1, r: 0, p3: { move: 'flap', p: 0.5 } }],
  ['dance', '跳舞', { sx: 1, sy: 1, r: 0, p3: { move: 'dance', p: 1 / 12 } }],
  ['kick', '踢腳', { sx: 1, sy: 1, r: 0, p3: { move: 'kick', p: 1 / 8 } }],
  ['stretch', '伸懶腰', { sx: 1, sy: 1, r: 0, p3: { move: 'stretch', p: 0.5 } }],
  ['squash', '扁扁', { sx: 1, sy: 1, r: 0, p3: { move: 'squish', p: 0.5 } }],
  ['sit', '坐下', { sx: 1, sy: 1, r: 0, p3: { clip: 'sit', at: 0.98 } }],
  ['tired', '累累', { sx: 1, sy: 1, r: 0, p3: { clip: 'tired', at: 0.5 } }],
  ['tilt', '歪頭', { sx: 1, sy: 1, r: -16 }],
  ['lean', '靠過來', { sx: 0.96, sy: 1.04, r: 28 }],
  ['lie', '躺平', { sx: 1, sy: 1, r: 90 }],
  ['flipover', '倒立', { sx: 1, sy: 1, r: 180 }],
];
const POSE_MAP = Object.fromEntries(POSES.map(([id, , t]) => [id, t]));
const POSE_MAP_3D = Object.fromEntries(POSES_3D.map(([id, , t]) => [id, t]));
const BASE_W = 3.6;   // creature width in rem at 100%
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The baked creature (colours + chosen face) drawn into a canvas.
function PosedCreature({ pet, face, width }) {
  const cv = useRef(null);
  useEffect(() => {
    let alive = true;
    bakeCreature(pet, face).then(img => {
      const c = cv.current;
      if (!alive || !c) return;
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    }).catch(() => {});
    return () => { alive = false; };
  }, [pet, face]);
  return <canvas ref={cv} width={CREATURE_W} height={CREATURE_H} className="posed-creature" style={{ width: `${width}rem`, height: `${width * CREATURE_H / CREATURE_W}rem` }} />;
}

export function PhotoFlow() {
  const { save, back, showToast } = useApp();
  const video = useRef(null);
  const stage = useRef(null);
  const body = useRef(null);
  const [live, setLive] = useState(false);
  const [pos, setPos] = useState({ x: 0.5, y: 0.62 });
  const [scale, setScale] = useState(1);
  const [rot, setRot] = useState(0);
  const [flip, setFlip] = useState(false);
  const [face, setFace] = useState(null);
  const [pose, setPose] = useState('stand');
  const [tab, setTab] = useState('face');
  const [shot, setShot] = useState(null);
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);   // finger on the photo: no easing, follow the finger
  const ptrs = useRef(new Map());
  const gest = useRef(null);
  const pet = save.pet;
  const [no3d, setNo3d] = useState(false);
  const use3d = save.settings.creature3d !== false && !no3d;
  const [yaw, setYaw] = useState(0);
  const api3d = useRef(null);
  const poses = use3d ? POSES_3D : POSES;

  useEffect(() => {
    let stream;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(s => { stream = s; if (video.current) { video.current.srcObject = s; setLive(true); } })
      .catch(() => setLive(false));
    return () => stream && stream.getTracks().forEach(t => t.stop());
  }, []);

  const P = (use3d ? POSE_MAP_3D : POSE_MAP)[pose] || POSE_MAP.stand;
  const angle = rot + P.r;
  const sx = scale * P.sx * (flip ? -1 : 1), sy = scale * P.sy;

  // one finger moves, two fingers scale + rotate
  const restart = () => {
    const p = [...ptrs.current.values()].slice(0, 2).map(q => ({ ...q }));
    gest.current = p.length ? { p, pos, scale, rot } : null;
  };
  const handlers = {
    onPointerDown: e => {
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      setBusy(true); restart();
    },
    onPointerMove: e => {
      if (!ptrs.current.has(e.pointerId)) return;
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const g = gest.current, p = [...ptrs.current.values()].slice(0, 2);
      if (!g || g.p.length !== p.length) return;
      const r = stage.current.getBoundingClientRect();
      if (p.length === 1) {
        setPos({ x: clampN(g.pos.x + (p[0].x - g.p[0].x) / r.width, 0, 1), y: clampN(g.pos.y + (p[0].y - g.p[0].y) / r.height, 0.05, 1) });
        return;
      }
      const [a0, b0] = g.p, [a1, b1] = p;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
      const turn = (Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * 180 / Math.PI;
      const mx = ((a1.x + b1.x) - (a0.x + b0.x)) / 2, my = ((a1.y + b1.y) - (a0.y + b0.y)) / 2;
      setScale(clampN(g.scale * d1 / d0, 0.4, 2.4));
      setRot(g.rot + turn);
      setPos({ x: clampN(g.pos.x + mx / r.width, 0, 1), y: clampN(g.pos.y + my / r.height, 0.05, 1) });
    },
    onPointerUp: e => { ptrs.current.delete(e.pointerId); restart(); if (!ptrs.current.size) setBusy(false); },
    onPointerCancel: e => { ptrs.current.delete(e.pointerId); restart(); if (!ptrs.current.size) setBusy(false); },
  };

  const take = async () => {
    play('shutter'); setFlash(true); setTimeout(() => setFlash(false), 180);
    const r = stage.current.getBoundingClientRect();
    const W = 1080, H = Math.round(1080 * r.height / r.width);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const cover = (src, sw, sh) => { const k = Math.max(W / sw, H / sh); g.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k); };
    if (live && video.current.videoWidth) cover(video.current, video.current.videoWidth, video.current.videoHeight);
    else { const im = await loadImg(art('room_photo')); cover(im, im.naturalWidth, im.naturalHeight); }
    // creature: same baked image as on screen, with the same move / rotate / scale
    const k = W / r.width;
    const bw = body.current.offsetWidth * k, bh = body.current.offsetHeight * k;
    g.save();
    g.translate(pos.x * W, pos.y * H);
    g.rotate(angle * Math.PI / 180);
    g.scale(sx, sy);
    const snap = use3d && api3d.current?.snapshot();
    const cvs = use3d && body.current.querySelector('canvas');
    if (snap && cvs) {
      // the 3D canvas reaches past the creature's box on every side; draw it at its laid-out size
      const cw = cvs.offsetWidth * k, ch = cvs.offsetHeight * k;
      g.drawImage(snap, -cw / 2, -ch / 2, cw, ch);
    } else g.drawImage(await bakeCreature(pet, face), -bw / 2, -bh / 2, bw, bh);
    g.restore();
    g.font = `600 ${W * 0.035}px "PingFang TC","Noto Sans TC",sans-serif`; g.fillStyle = 'rgba(255,255,255,.9)';
    g.textAlign = 'right'; g.fillText(`${new Date().toLocaleDateString('zh-TW')} · 每天一點點`, W * 0.95, H * 0.96);
    setShot(c.toDataURL('image/png'));
  };
  const reset = () => { play('back'); setPos({ x: 0.5, y: 0.62 }); setScale(1); setRot(0); setFlip(false); setFace(null); setPose('stand'); setYaw(0); };

  if (shot) {
    return (
      <Flow title="拍好了！"
        actions={<>
          <button className="btn btn-ghost" onClick={() => { play('back'); setShot(null); }}>重拍</button>
          <button className="btn btn-primary" onClick={async () => { play('save'); try { const r = await shareImage(shot, '和小生物的合照'); if (r === 'downloaded') showToast('照片已下載'); } catch { /* cancelled */ } }}>分享 / 儲存</button>
        </>}>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '0 0.5rem', minHeight: 0 }}>
          <img src={shot} alt="合照" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: '0.3rem', boxShadow: 'var(--shadow)' }} />
        </div>
      </Flow>
    );
  }
  const chips = tab === 'face'
    ? PHOTO_FACES.map(([id, label]) => <button key={label} className={face === id ? 'on' : ''} onClick={() => { play('click'); setFace(id); }}>{label}</button>)
    : poses.map(([id, label]) => <button key={id} className={pose === id ? 'on' : ''} onClick={() => { play('click'); setPose(id); }}>{label}</button>);
  return (
    <Flow title="和小生物拍照" sub={live ? '拖曳移動・兩指縮放旋轉' : '沒有相機權限，先用房間背景・兩指縮放旋轉'}
      actions={<>
        <button className="btn btn-ghost" style={{ flex: '0 0 2.4rem' }} onClick={back}>取消</button>
        <button className="btn btn-primary" onClick={take}>◉ 拍照</button>
      </>}>
      <div ref={stage} className="photo-stage" style={{ background: `#333 url(${art('room_photo')}) center / cover` }} {...handlers}>
        <video ref={video} autoPlay playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: live ? 'block' : 'none' }} />
        <div ref={body} className="posed" style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transform: `translate(-50%, -50%) rotate(${angle}deg) scale(${sx}, ${sy})`, transition: busy ? 'none' : undefined }}>
          {use3d
            ? <Suspense fallback={<PosedCreature pet={pet} face={face} width={BASE_W} />}>
                <Creature3D className="posed-creature" pet={pet} mood={save.stats.mood} width={BASE_W * 1.3} face={face} apiRef={api3d}
                  interactive={false} still idle={false} yaw={yaw} pose={P.p3 || null} onFail={() => setNo3d(true)} />
              </Suspense>
            : <PosedCreature pet={pet} face={face} width={BASE_W} />}
        </div>
        {flash && <div style={{ position: 'absolute', inset: 0, background: '#fff', animation: 'fade .18s reverse' }} />}
      </div>
      <div className="pose-tools">
        <button className="square-btn tool" aria-label="縮小" onClick={() => { play('click'); setScale(v => clampN(v / 1.12, 0.4, 2.4)); }}>−</button>
        <button className="square-btn tool" aria-label="放大" onClick={() => { play('click'); setScale(v => clampN(v * 1.12, 0.4, 2.4)); }}>＋</button>
        <button className="square-btn tool" aria-label="向左轉" onClick={() => { play('click'); setRot(v => v - 15); }}>⟲</button>
        <button className="square-btn tool" aria-label="向右轉" onClick={() => { play('click'); setRot(v => v + 15); }}>⟳</button>
        {use3d
          ? <>
              <button className="square-btn tool" aria-label="轉身向左" onClick={() => { play('click'); setYaw(v => v - Math.PI / 6); }} style={{ fontSize: '0.28rem', fontWeight: 700 }}>轉左</button>
              <button className="square-btn tool" aria-label="轉身向右" onClick={() => { play('click'); setYaw(v => v + Math.PI / 6); }} style={{ fontSize: '0.28rem', fontWeight: 700 }}>轉右</button>
            </>
          : <button className="square-btn tool" aria-label="左右翻轉" onClick={() => { play('click'); setFlip(v => !v); }}>⇋</button>}
        <button className="square-btn tool" aria-label="還原" onClick={reset} style={{ fontSize: '0.3rem', fontWeight: 700 }}>還原</button>
      </div>
      <div className="panel" style={{ marginTop: '0.08rem' }}>
        <div className="panel-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'face'} className={tab === 'face' ? 'on' : ''} onClick={() => { play('switch'); setTab('face'); }}>表情</button>
          <button role="tab" aria-selected={tab === 'pose'} className={tab === 'pose' ? 'on' : ''} onClick={() => { play('switch'); setTab('pose'); }}>姿勢</button>
        </div>
        <div className="pose-chips">{chips}</div>
      </div>
    </Flow>
  );
}

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
