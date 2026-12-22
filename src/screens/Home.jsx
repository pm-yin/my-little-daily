import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { STAT_KEYS, HUNGRY_BELOW, ENERGY_LOW, headerDate, todayTasks, newDay, addAffection, levelProgress } from '../lib/game';
import { Sheet } from '../components/ui';
import { TaskIcon } from '../components/Icons';
import { HOME_BGS, getPhoto, savePhoto } from '../lib/background';
import JellyCreature from '../components/Jelly';
import Wander from '../components/Wander';
const Creature3D = lazy(() => import('../components/Creature3D'));
import { enableShake, onShake, onTilt } from '../lib/shake';
import { art } from '../lib/art';
import { unlockedAtLevel, DECOS, THEMES } from '../lib/decor';
import { play } from '../lib/sound';
import { tap } from '../lib/platform';
import { proactiveLine, timeOf, PET_LINES, HELLO_LINES } from '../lib/lines';

const IDLE_LINES = ['今天也慢慢來就好', '我在這裡陪你喔', '摸摸我～', '要不要一起發呆？', '今天的天氣好舒服'];

export default function Home() {
  const { save, update, updateDay, today, open, openSheet, goTab } = useApp();
  const [say, setSay] = useState(null);
  const sayTimer = useRef(null);
  const lastSpoke = useRef(0);      // when it last said something
  const lastTouch = useRef(0);   // when you last touched it or the room (set on the first touch)
  const tasks = todayTasks(save);
  const pending = tasks.filter(t => !t.done && !t.locked).length;
  const day = save.days[today] || newDay(today);

  // the greeting follows the clock too: no goodnight in the morning
  const hourNow = new Date().getHours();
  const greeting = useMemo(() => {
    if (save.stats.fullness < HUNGRY_BELOW) return '肚子有點餓了……';
    if (save.stats.energy < ENERGY_LOW) return '有點睏了……';
    if (!day.finished && day.murmurs.length === 0) return '今天過得怎麼樣？';
    if (day.finished) {
      const t = timeOf(hourNow);
      if (t === 'night') return '夜深了，今天辛苦了，晚安～';
      if (t === 'evening') return '今天辛苦了，晚上好好休息喔';
      return '今天的花開好了，謝謝你！';
    }
    return '今天也慢慢來就好';
  }, [save.stats.fullness, save.stats.energy, day.finished, day.murmurs.length, hourNow]);

  const speak = (line, ms = 1800) => { clearTimeout(sayTimer.current); setSay(line); lastSpoke.current = performance.now(); sayTimer.current = setTimeout(() => setSay(null), ms); };
  const cheer = n => update(s => { addAffection(s, n, 'pet'); s.stats.mood = Math.min(100, s.stats.mood + n); return s; });
  const hour = new Date().getHours();
  const night = hour >= 23 || hour < 6;
  const face = save.stats.fullness < HUNGRY_BELOW ? 'sad' : night ? 'sleep' : save.stats.energy < ENERGY_LOW ? 'yawn' : null;
  // shake the phone: it sloshes about; keep going and it gets dizzy
  const jelly = useRef(null);
  const [no3d, setNo3d] = useState(false);
  const use3d = save.settings.creature3d !== false && !no3d;
  const shakes = useRef([]);
  const shakeOn = save.settings.shake !== false;
  useEffect(() => {
    if (!shakeOn) return undefined;
    return onShake(({ strength }) => {
      const api = jelly.current; if (!api) return;
      const t = performance.now();
      shakes.current = [...shakes.current.filter(x => t - x < 6000), t];
      api.jolt(strength);
      tap();
      if (shakes.current.length >= 3) {
        shakes.current = [];
        api.perform('stagger', 'dizzy', null, 1.2); play('discard');
        speak('頭好暈……不要再搖了啦');
        update(s => { s.stats.mood = Math.max(0, s.stats.mood - 2); return s; });
      } else if (face === 'sleep') {
        api.perform('hop', [['surprise', 0]], null, 1.2); speak('嗯……？誰在搖我');
      } else {
        api.perform('wiggle', [['surprise', 0], ['laugh', 0.5]], 'note', 0.6); play('touch');
        speak(['哇！地震了嗎？', '咻咻咻～好好玩', '晃來晃去～'][Math.floor(Math.random() * 3)]);
      }
    });
  }, [shakeOn, face]); // eslint-disable-line react-hooks/exhaustive-deps
  const hungry = save.stats.fullness < HUNGRY_BELOW;
  const askShake = () => { if (shakeOn) enableShake(); };   // iOS: motion permission needs a tap

  // tip the phone hard to one side, or keep tapping the room on one side of it: it zooms off that
  // way, smacks into the wall and falls over
  const wander = useRef(null);
  const dash = side => {
    if (face === 'sleep' || !wander.current?.dash(side)) return;
    jelly.current?.perform('flap', [['surprise', 0]], null, 1.2);
    speak(side < 0 ? '哇哇哇——往左滑了！' : '哇哇哇——往右滑了！');
  };
  const dashRef = useRef(dash);
  useEffect(() => { dashRef.current = dash; });
  useEffect(() => {
    if (!shakeOn) return undefined;
    let since = 0, sideNow = 0, last = 0;
    return onTilt(g => {
      wander.current?.setLevel(g);   // a slight tilt: it stays upright against the ground
      // only a firm, held tilt counts as a dash (a lazy lean does not)
      const side = g > 50 ? 1 : g < -50 ? -1 : 0, t = performance.now();
      if (side !== sideNow) { sideNow = side; since = t; return; }
      if (side && t - since > 1200 && t - last > 8000 && !wander.current?.busy()) { last = t; since = t; dashRef.current(side); }
    });
  }, [shakeOn]);
  const taps = useRef([]);
  const roomTap = e => {
    lastTouch.current = performance.now();
    if (e.target.closest('button, .jelly, .creature3d, .tabbar, .speech, .sheet')) return;
    const side = wander.current?.side(e.clientX); if (!side) return;
    const t = performance.now();
    taps.current = [...taps.current.filter(x => t - x.t < 1600 && x.side === side), { t, side }];
    if (taps.current.length >= 3) { taps.current = []; dash(side); }
  };
  const onBonk = () => {
    play('discard'); tap();
    jelly.current?.jolt(2.2);
    jelly.current?.perform('stagger', [['surprise', 0], ['dizzy', 0.3]], null, 2.4);
    speak('哎呦！');
    update(s => { s.stats.mood = Math.max(0, s.stats.mood - 1); return s; });
  };
  const onUp = () => { jelly.current?.perform('wiggle', [['cry', 0], ['happy', 1.2]], null, 0.6); speak('好痛……下次小心一點'); };

  const onTap = () => { lastTouch.current = performance.now(); askShake(); updateDay(today, d => { d.taps = (d.taps || 0) + 1; }); speak(IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]); cheer(0.5); };
  const onPet = () => { lastTouch.current = performance.now(); askShake(); updateDay(today, d => { d.pets = (d.pets || 0) + 1; }); speak(PET_LINES[Math.floor(Math.random() * PET_LINES.length)]); cheer(1); };
  const onAnnoyed = () => speak('不要一直拉我啦！');
  const prog = levelProgress(save.bond || 0);

  // now and then it talks on its own (time of day, how it feels), not only when touched
  const ctxRef = useRef(null), sayRef = useRef(''), speakRef = useRef(null);
  useEffect(() => {
    ctxRef.current = { hour: new Date().getHours(), fullness: save.stats.fullness, energy: save.stats.energy, mood: save.stats.mood, murmurCount: day.murmurs.length, finished: day.finished, asleep: face === 'sleep', murmurText: day.murmurs.map(m => m.text).join(' ') };
    sayRef.current = say; speakRef.current = speak;
  });
  useEffect(() => {
    const id = setInterval(() => {
      const c = ctxRef.current, now = performance.now();
      if (!c || c.asleep || document.hidden || sayRef.current || wander.current?.busy()) return;
      if (now - lastSpoke.current < 12000 || Math.random() > 0.75) return;
      speakRef.current(proactiveLine({ ...c, idleMs: now - lastTouch.current }), 4200);
    }, 10000);
    return () => clearInterval(id);
  }, []);
  // a hello when you come in (and a line from its own mood a moment later)
  useEffect(() => {
    const t = setTimeout(() => {
      const c = ctxRef.current; if (!c || c.asleep) return;
      speakRef.current(Math.random() < 0.5 ? HELLO_LINES[Math.floor(Math.random() * HELLO_LINES.length)] : proactiveLine(c), 4200);
    }, 2500);
    return () => clearTimeout(t);
  }, []);
  // level up: shown until dismissed (seenLevel catches up then)
  const seen = save.seenLevel || 1;
  const levelUp = prog.lv > seen ? { lv: prog.lv, items: Array.from({ length: prog.lv - seen }, (_, i) => unlockedAtLevel(seen + 1 + i)).flat() } : null;
  const shownLevel = useRef(seen);
  const upLv = levelUp?.lv;
  useEffect(() => { if (upLv && shownLevel.current !== upLv) { shownLevel.current = upLv; play('complete'); } }, [upLv]);
  const closeLevelUp = () => { play('click'); update(s => { s.seenLevel = prog.lv; return s; }); };

  return (
    <section className="screen with-tabs" onPointerDown={roomTap}>
      <HomeBackground mode={save.settings.homeBg || 'bedroom'} />
      <header style={{ position: 'relative', padding: 'calc(var(--safe-top) + 0.75rem) 0.55rem 0', display: 'flex', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: '0.38rem', letterSpacing: '0.08em', fontWeight: 600 }}>{headerDate()}</div>
          <div style={{ fontSize: '0.38rem', letterSpacing: '0.12em', marginTop: '0.06rem' }}>{greeting}</div>
          <div style={{ fontSize: '0.46rem', fontWeight: 800, marginTop: '0.06rem', display: 'flex', alignItems: 'center', gap: '0.14rem' }}>
            {save.pet.name}
            <button className="lv-badge" aria-label={`等級 ${prog.lv}`} onClick={() => { play('switch'); openSheet('status'); }}>Lv.{prog.lv}</button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
          <button className="icon-btn" aria-label="設定" onClick={() => { play('switch'); open('settings'); }}><img src={art('icon_settings')} alt="" /></button>
          <button className="icon-btn" aria-label="和小生物拍照" onClick={() => { play('switch'); open('photo'); }}><img src={art('icon_camera')} alt="" /></button>
          <button className="icon-btn" aria-label="換背景" onClick={() => { play('switch'); openSheet('background'); }}>
            {/* a little framed landscape, brown line only */}
            <svg viewBox="0 0 24 24" width="58%" height="58%" aria-hidden="true" fill="none" stroke="#986030" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4.5" width="18" height="15" rx="3" />
              <path d="m3.5 16.5 5-5 4 4 2.5-2.5 5.5 5.5" />
              <circle cx="15.8" cy="9" r="1.6" />
            </svg>
          </button>
          <button className="icon-btn" aria-label="做點心餵牠" onClick={() => { play('switch'); open('feed'); }}>
            {/* a bitten cookie, brown line only, like the other icons */}
            <svg viewBox="0 0 24 24" width="58%" height="58%" aria-hidden="true" fill="none" stroke="#986030" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a9 9 0 1 0 9 9.6 2.6 2.6 0 0 1-3.2-2.8 2.6 2.6 0 0 1-2.9-3.1A2.6 2.6 0 0 1 12 3Z" />
              <path d="M8.3 9.6h.01M11.5 15.6h.01M7.7 14.8h.01M15.6 15.4h.01M12.4 11.4h.01" strokeWidth="2.4" />
            </svg>
          </button>
        </div>
      </header>

      <div style={{ position: 'relative', flex: 1 }}>
        {/* it floats around the room by itself; asleep or hungry it stays in the middle */}
        <div style={{ position: 'absolute', inset: '0 0 1.6rem 0' }}>
          <Wander active={!face} apiRef={wander} onBonk={onBonk} onUp={onUp}>
            {hungry && (
              <button className="hungry-bubble" onClick={e => { e.stopPropagation(); play('switch'); open('feed', { ask: true }); }}>
                <span>肚子餓了……</span>
                <span className="hungry-cta">點一下餵牠 ›</span>
              </button>
            )}
            {use3d
              ? <Suspense fallback={<div style={{ width: '7.4rem', height: '8.3rem' }} />}>
                  <Creature3D onMoveBy={(dx, dy) => wander.current?.moveBy(dx, dy)} apiRef={jelly} pet={save.pet} mood={save.stats.mood} width={7.4} face={face} say={say} onTap={onTap} onPet={onPet} onAnnoyed={onAnnoyed} onDizzy={() => speak('頭好暈……')} onFail={() => setNo3d(true)} />
                </Suspense>
              : <JellyCreature apiRef={jelly} pet={save.pet} width={7.4} face={face} say={say} onTap={onTap} onPet={onPet} onAnnoyed={onAnnoyed} onDizzy={() => speak('頭好暈……')} />}
          </Wander>
        </div>
      </div>

      {/* thumb zone: letter + status on the right, above the tab bar */}
      <div style={{ position: 'absolute', right: '0.35rem', bottom: 'calc(0.35rem + var(--tab-overlap))', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.12rem' }}>
        <button aria-label={`今日任務，${pending} 個未完成`} onClick={() => { play('letter'); openSheet('letter'); }}
          style={{ position: 'relative', filter: pending ? 'none' : 'grayscale(.6)', animation: pending ? 'wiggle 2.4s ease-in-out infinite' : 'none' }}>
          <img src={art('mail')} alt="" style={{ width: '1.7rem', display: 'block' }} />
        </button>
        <button aria-label="小生物狀態" onClick={() => { play('switch'); openSheet('status'); }}>
          <img src={art('status_pill')} alt="" style={{ width: '3rem', display: 'block' }} />
        </button>
      </div>
      {!day.finished && (
        <button className="btn btn-primary btn-sm" style={{ position: 'absolute', left: '0.4rem', bottom: 'calc(0.5rem + var(--tab-overlap))' }} onClick={() => { play('click'); goTab('murmur'); }}>
          ✎ 跟{save.pet.name}說說今天
        </button>
      )}
      {levelUp && (
        <div className="levelup" onClick={closeLevelUp}>
          <div className="levelup-card" onClick={e => e.stopPropagation()}>
            <div className="levelup-lv">Lv.{levelUp.lv}</div>
            <h2>{save.pet.name}跟你更親近了！</h2>
            {levelUp.items.length > 0
              ? <p>花牆解鎖了：<b>{levelUp.items.map(x => x.name).join('、')}</b></p>
              : <p>繼續陪牠說話、餵牠吃東西，會解鎖更多裝飾喔</p>}
            <button className="btn btn-primary" onClick={closeLevelUp}>好耶！</button>
          </div>
        </div>
      )}
      <style>{`@keyframes wiggle { 0%,80%,100% { transform: rotate(0); } 85% { transform: rotate(-8deg); } 90% { transform: rotate(7deg); } 95% { transform: rotate(-4deg); } }`}</style>
    </section>
  );
}

export function LetterSheet() {
  const { save, goTab, open, closeSheet, showToast } = useApp();
  const tasks = todayTasks(save);
  const go = t => {
    play('click');
    if (t.locked) { showToast('先完成今天的碎碎念喔'); return; }
    if (t.go === 'murmur') goTab('murmur');
    else if (t.go === 'wall') goTab('wall');
    else if (!t.go) closeSheet();   // stays in the room
    else { closeSheet(); open(t.go, { key: undefined }); }
  };
  return (
    <Sheet title="今天想和你一起做的事">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem', overflowY: 'auto' }}>
        {tasks.map(t => (
          <div key={t.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', opacity: t.done ? 0.55 : 1, border: '0.03rem solid #c9a487' }}>
            <TaskIcon id={t.id} done={t.done} locked={t.locked} size="1.15rem" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: '0.4rem' }}>{t.title}</div>
              <div className="muted" style={{ fontSize: '0.32rem', marginTop: '0.04rem' }}>{t.desc}</div>
            </div>
            {!t.done && <button className="btn btn-primary btn-sm" disabled={t.locked} onClick={() => go(t)}>去完成</button>}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

// ---- the home background: a room, the live camera, or the player's own photo
function HomeBackground({ mode }) {
  const { update, showToast } = useApp();
  const video = useRef(null);
  const photo = mode === 'photo' ? getPhoto() : null;   // read each time: it may just have been replaced
  useEffect(() => {
    if (mode !== 'camera') return undefined;
    let stream, alive = true;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(s => { stream = s; if (alive && video.current) video.current.srcObject = s; else s.getTracks().forEach(t => t.stop()); })
      .catch(() => { if (!alive) return; showToast('沒有相機權限，先換回臥室'); update(s => { s.settings.homeBg = 'bedroom'; return s; }); });
    return () => { alive = false; stream?.getTracks().forEach(t => t.stop()); };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (mode === 'camera') return <video ref={video} className="bg-cover" autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#3a3029' }} />;
  const room = HOME_BGS.find(b => b.id === mode && b.art) || HOME_BGS[0];
  const url = mode === 'photo' && photo ? photo : art(room.art);
  return <div className="bg-cover" style={{ backgroundImage: `url(${url})`, backgroundPosition: mode === 'photo' ? 'center' : room.pos }} />;
}

export function BackgroundSheet() {
  const { save, update, closeSheet, showToast } = useApp();
  const file = useRef(null);
  const now = save.settings.homeBg || 'bedroom';
  const [photo, setPhoto] = useState(getPhoto);
  const choose = id => {
    play('click');
    if (id === 'photo' && !photo) { file.current?.click(); return; }
    update(s => { s.settings.homeBg = id; return s; });
    closeSheet();
  };
  const picked = async e => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      setPhoto(await savePhoto(f));
      update(s => { s.settings.homeBg = 'photo'; return s; });
      play('save'); closeSheet();
    } catch { showToast('這張照片放不進來，換一張試試'); }
  };
  return (
    <Sheet title="換個背景">
      <div className="bg-choices">
        {HOME_BGS.map(b => (
          <button key={b.id} className={`bg-choice ${now === b.id ? 'on' : ''}`} onClick={() => choose(b.id)} aria-pressed={now === b.id}>
            <div className="bg-thumb" style={b.art ? { backgroundImage: `url(${art(b.art)})`, backgroundPosition: b.pos } : b.id === 'photo' && photo ? { backgroundImage: `url(${photo})` } : undefined}>
              {b.id === 'camera' && <svg viewBox="0 0 24 24" width="40%" fill="none" stroke="#8a6450" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z" /><circle cx="12" cy="13" r="3.4" /></svg>}
              {b.id === 'photo' && !photo && <svg viewBox="0 0 24 24" width="40%" fill="none" stroke="#8a6450" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>}
            </div>
            <span>{b.name}</span>
          </button>
        ))}
      </div>
      {photo && <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'center', marginTop: '0.2rem' }} onClick={() => { play('click'); file.current?.click(); }}>換一張照片</button>}
      <input ref={file} type="file" accept="image/*" hidden onChange={picked} />
    </Sheet>
  );
}

export function StatusSheet() {
  const { save } = useApp();
  return (
    <Sheet title={`${save.pet.name}的狀態`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', padding: '0 0.1rem 0.1rem' }}>
        <LevelBlock save={save} />
        {STAT_KEYS.map(s => {
          const v = Math.round(save.stats[s.key]);
          return (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <img src={art(s.icon)} alt="" style={{ width: '1.05rem' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.36rem', marginBottom: '0.06rem' }}>{s.label}</div>
                <div style={{ height: '0.3rem', borderRadius: '0.15rem', border: '0.03rem solid #a3826d', background: '#fff', overflow: 'hidden' }}>
                  <div style={{ width: `${v}%`, height: '100%', background: s.color, transition: 'width .6s' }} />
                </div>
              </div>
              <div style={{ width: '0.9rem', textAlign: 'right', fontSize: '0.34rem' }}>{v}%</div>
            </div>
          );
        })}
        <p className="muted" style={{ fontSize: '0.3rem', textAlign: 'center', margin: '0.15rem 0 0' }}>飽足感會隨時間下降，晚上睡覺會恢復精神。寫碎碎念、餵食、摸摸牠會增加親密度並升級。</p>
      </div>
    </Sheet>
  );
}

function LevelBlock({ save }) {
  const p = levelProgress(save.bond || 0);
  const next = [...DECOS, ...THEMES].filter(d => d.lv > p.lv).sort((a, b) => a.lv - b.lv)[0];
  return (
    <div className="level-block">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <b style={{ fontSize: '0.42rem' }}>Lv.{p.lv}</b>
        <span className="muted" style={{ fontSize: '0.28rem' }}>{p.max ? '已經是最高等級了！' : `再 ${Math.ceil(p.need - p.into)} 點親密升級`}</span>
      </div>
      <div className="level-bar"><div style={{ width: `${Math.round(p.pct * 100)}%` }} /></div>
      {next && <div className="muted" style={{ fontSize: '0.28rem', marginTop: '0.06rem' }}>Lv.{next.lv} 解鎖：{next.name}</div>}
    </div>
  );
}
