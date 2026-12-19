import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { MOODS, PAINT_COLORS, shortDate, newDay } from '../lib/game';
import { Creature, DrawPad, Flow, Palette } from '../components/ui';
import { art } from '../lib/art';
import { bakeCreature } from '../lib/creatureArt';
import { play } from '../lib/sound';
import { shareImage, tap } from '../lib/platform';

const MASK = `${import.meta.env.BASE_URL}art/flower_hydrangea.webp`;

// ---------------------------------------------------------------- paint a day's flower
export function PaintFlow({ params }) {
  const { save, updateDay, today, back, showToast } = useApp();
  const key = params.key || today;
  const day = save.days[key] || newDay(key);
  const pad = useRef(null);
  const [color, setColor] = useState(PAINT_COLORS[0]);
  const [size, setSize] = useState(26);
  const [opacity, setOpacity] = useState(0.7);
  const base = MOODS[day.mood]?.color;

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
    if (!day.flower?.painted && base) { g.globalAlpha = 0.75; g.fillStyle = base; g.fillRect(0, 0, 512, 512); g.globalAlpha = 1; }
    g.drawImage(pad.current.canvas, 0, 0, 512, 512);
    const url = out.toDataURL('image/png');
    updateDay(key, (d, s) => { d.flower = { painted: url, paintedAt: Date.now() }; s.stats.mood = Math.min(100, s.stats.mood + 5); });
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
          <img src={art('flower_hydrangea')} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} draggable="false" />
          {base && !day.flower?.painted && <div style={{ position: 'absolute', inset: 0, background: base, opacity: .75, WebkitMask: `url(${MASK}) center / 100% 100% no-repeat`, mask: `url(${MASK}) center / 100% 100% no-repeat`, mixBlendMode: 'multiply' }} />}
          <DrawPad padRef={pad} color={color} size={size} opacity={opacity} maskUrl={MASK} initial={day.flower?.painted} style={{ position: 'absolute', inset: 0 }} />
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: '0.3rem', padding: '0.15rem 0' }}>
        <button className="square-btn" aria-label="復原" onClick={() => { play('click'); pad.current.undo(); }}>↶</button>
        <button className="square-btn" aria-label="重做" onClick={() => { play('click'); pad.current.redo(); }}>↷</button>
        <button className="square-btn" aria-label="清除" onClick={() => { play('discard'); pad.current.clear(); }}>⟲</button>
      </div>
      <div style={{ background: 'var(--paper)', borderRadius: '0.6rem 0.6rem 0 0', padding: '0.3rem 0.5rem 0.1rem', boxShadow: '0 -0.04rem 0.15rem rgba(0,0,0,.05)' }}>
        <Palette colors={PAINT_COLORS} value={color} onChange={setColor} />
        <label className="slider" style={{ marginTop: '0.2rem' }}><span>大小</span><input type="range" min="6" max="60" value={size} onChange={e => setSize(+e.target.value)} /><span>{size}</span></label>
        <label className="slider"><span>濃淡</span><input type="range" min="0.1" max="1" step="0.05" value={opacity} onChange={e => setOpacity(+e.target.value)} /><span>{Math.round(opacity * 100)}%</span></label>
      </div>
    </Flow>
  );
}

// ---------------------------------------------------------------- feeding mission
export function FeedFlow() {
  const { save, update, updateDay, today, back } = useApp();
  const [step, setStep] = useState('intro'); // intro -> draw -> eating -> done
  const [color, setColor] = useState(PAINT_COLORS[1]);
  const [food, setFood] = useState(null);
  const pad = useRef(null);

  const submit = () => {
    if (pad.current.isEmpty()) return;
    setFood(pad.current.toDataURL(256));
    setStep('eating'); play('eat'); tap();
    setTimeout(() => {
      update(s => { s.stats.fullness = Math.min(100, s.stats.fullness + 40); s.stats.health = Math.min(100, s.stats.health + 3); s.stats.intimacy = Math.min(100, s.stats.intimacy + 3); return s; });
      updateDay(today, d => { d.fedAt = Date.now(); });
      setStep('done'); play('complete');
    }, 2200);
  };

  if (step === 'intro') {
    return (
      <Flow title="今日一點點" sub={`${save.pet.name}好像有點餓了…`}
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
      <Flow title="製作一份食物給牠" sub="在紙上畫下食物吧！" onBack={() => setStep('intro')}
        actions={<>
          <button className="btn btn-ghost" onClick={() => { play('back'); setStep('intro'); }}>上一步</button>
          <button className="btn btn-primary" onClick={submit}>送出</button>
        </>}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', minHeight: 0 }}>
          <DrawPad padRef={pad} color={color} size={22} background="#fffaf2"
            style={{ width: '8.6rem', height: '8.6rem', borderRadius: '0.25rem', boxShadow: 'var(--shadow), inset 0 0 0 0.03rem #ead8c4' }} />
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button className="square-btn" aria-label="復原" onClick={() => pad.current.undo()}>↶</button>
            <button className="square-btn" aria-label="清除" onClick={() => { play('discard'); pad.current.clear(); }}>⟲</button>
          </div>
          <Palette colors={PAINT_COLORS} value={color} onChange={setColor} />
        </div>
      </Flow>
    );
  }
  return (
    <Flow title={step === 'done' ? '太棒了！' : '開動囉～'}
      actions={step === 'done' && <button className="btn btn-primary" onClick={() => { play('click'); back(); }}>完成任務</button>}>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <div className="bg-cover" style={{ backgroundImage: `url(${art('bg_living')})`, opacity: .9 }} />
        <div style={{ position: 'absolute', left: '50%', bottom: '1.2rem', transform: 'translateX(-50%)' }}>
          <Creature pet={save.pet} width={4} className={step === 'eating' ? 'eat' : 'bounce'} say={step === 'done' ? '好好吃！謝謝你～' : null} />
        </div>
        {food && step === 'eating' && <img src={food} alt="" style={{ position: 'absolute', left: '50%', width: '1.8rem', transform: 'translateX(-50%)', animation: 'drop 1.8s ease-in forwards' }} />}
        <style>{`@keyframes drop { 0% { top: 0.5rem; opacity: 1; } 70% { top: 55%; opacity: 1; transform: translateX(-50%) scale(1); } 100% { top: 58%; opacity: 0; transform: translateX(-50%) scale(.3); } }`}</style>
      </div>
      {step === 'done' && <p style={{ textAlign: 'center', fontSize: '0.4rem', margin: '0.2rem' }}>牠很喜歡你做的食物！飽足感 +40</p>}
    </Flow>
  );
}

// ---------------------------------------------------------------- photo with the creature
// Camera feed + the creature sticker (drag to move, slider to resize). Falls back to a room
// picture when there is no camera. The result goes to the system share sheet (which also
// offers "Save Image").
export function PhotoFlow() {
  const { save, back, showToast } = useApp();
  const video = useRef(null);
  const stage = useRef(null);
  const [live, setLive] = useState(false);
  const [pos, setPos] = useState({ x: 0.5, y: 0.62 });
  const [scale, setScale] = useState(1);
  const [shot, setShot] = useState(null);
  const [flash, setFlash] = useState(false);
  const drag = useRef(null);

  useEffect(() => {
    let stream;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(s => { stream = s; if (video.current) { video.current.srcObject = s; setLive(true); } })
      .catch(() => setLive(false));
    return () => stream && stream.getTracks().forEach(t => t.stop());
  }, []);

  const take = async () => {
    play('shutter'); setFlash(true); setTimeout(() => setFlash(false), 180);
    const r = stage.current.getBoundingClientRect();
    const W = 1080, H = Math.round(1080 * r.height / r.width);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const cover = (src, sw, sh) => { const k = Math.max(W / sw, H / sh); g.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k); };
    if (live && video.current.videoWidth) cover(video.current, video.current.videoWidth, video.current.videoHeight);
    else { const im = await loadImg(art('room_photo')); cover(im, im.naturalWidth, im.naturalHeight); }
    // creature: the same baked image (body, belly, blush) the home screen uses
    const el = stage.current.querySelector('.creature');
    const cr = el.getBoundingClientRect();
    const k = W / r.width;
    g.drawImage(await bakeCreature(save.pet), (cr.left - r.left) * k, (cr.top - r.top) * k, cr.width * k, cr.height * k);
    g.font = `600 ${W * 0.035}px "PingFang TC","Noto Sans TC",sans-serif`; g.fillStyle = 'rgba(255,255,255,.9)';
    g.textAlign = 'right'; g.fillText(`${new Date().toLocaleDateString('zh-TW')} · 每天一點點`, W * 0.95, H * 0.96);
    setShot(c.toDataURL('image/png'));
  };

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
  return (
    <Flow title="和小生物拍照" sub={live ? '拖曳小生物調整位置' : '沒有相機權限，先用房間背景'}
      actions={<>
        <button className="btn btn-ghost" style={{ flex: '0 0 2.4rem' }} onClick={back}>取消</button>
        <button className="btn btn-primary" onClick={take}>◉ 拍照</button>
      </>}>
      <div ref={stage} style={{ flex: 1, position: 'relative', margin: '0.1rem 0.4rem', borderRadius: '0.35rem', overflow: 'hidden', background: `#333 url(${art('room_photo')}) center / cover`, touchAction: 'none' }}
        onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, p: pos }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }}
        onPointerMove={e => {
          if (!drag.current) return;
          const r = stage.current.getBoundingClientRect(), d = drag.current;
          setPos({ x: Math.min(1, Math.max(0, d.p.x + (e.clientX - d.x) / r.width)), y: Math.min(1, Math.max(0.1, d.p.y + (e.clientY - d.y) / r.height)) });
        }}
        onPointerUp={() => { drag.current = null; }}>
        <video ref={video} autoPlay playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: live ? 'block' : 'none' }} />
        <div style={{ position: 'absolute', left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transform: `translate(-50%, -50%) scale(${scale})` }}>
          <Creature pet={save.pet} width={3.6} />
        </div>
        {flash && <div style={{ position: 'absolute', inset: 0, background: '#fff', animation: 'fade .18s reverse' }} />}
      </div>
      <label className="slider" style={{ padding: '0.15rem 0.6rem 0' }}><span>大小</span>
        <input type="range" min="0.4" max="1.8" step="0.05" value={scale} onChange={e => setScale(+e.target.value)} /><span>{Math.round(scale * 100)}%</span>
      </label>
    </Flow>
  );
}

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
