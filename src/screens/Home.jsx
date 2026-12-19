import { useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { STAT_KEYS, HUNGRY_BELOW, headerDate, todayTasks, newDay } from '../lib/game';
import { Sheet } from '../components/ui';
import JellyCreature from '../components/Jelly';
import Wander from '../components/Wander';
import { art } from '../lib/art';
import { play } from '../lib/sound';

const IDLE_LINES = ['今天也慢慢來就好', '我在這裡陪你喔', '摸摸我～', '要不要一起發呆？', '今天的天氣好舒服'];

export default function Home() {
  const { save, update, today, open, openSheet, goTab } = useApp();
  const [say, setSay] = useState(null);
  const sayTimer = useRef(null);
  const tasks = todayTasks(save);
  const pending = tasks.filter(t => !t.done && !t.locked).length;
  const day = save.days[today] || newDay(today);

  const greeting = useMemo(() => {
    if (save.stats.fullness < HUNGRY_BELOW) return '肚子有點餓了……';
    if (!day.finished && day.murmurs.length === 0) return '今天過得怎麼樣？';
    if (day.finished) return '今天辛苦了，晚安～';
    return '今天也慢慢來就好';
  }, [save.stats.fullness, day.finished, day.murmurs.length]);

  const speak = line => { clearTimeout(sayTimer.current); setSay(line); sayTimer.current = setTimeout(() => setSay(null), 1800); };
  const cheer = n => update(s => { s.stats.intimacy = Math.min(100, s.stats.intimacy + n); s.stats.mood = Math.min(100, s.stats.mood + n); return s; });
  const onTap = () => { speak(IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]); cheer(0.5); };
  const onPet = () => { speak('好舒服～'); cheer(1); };
  const onAnnoyed = () => speak('不要一直拉我啦！');
  const hour = new Date().getHours();
  const face = save.stats.fullness < HUNGRY_BELOW ? 'sad' : (hour >= 23 || hour < 6) ? 'sleep' : null;

  return (
    <section className="screen with-tabs">
      <div className="bg-cover" style={{ backgroundImage: `url(${art('bg_bedroom')})`, backgroundPosition: 'center 30%' }} />
      <header style={{ position: 'relative', padding: 'calc(var(--safe-top) + 0.75rem) 0.55rem 0', display: 'flex', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: '0.38rem', letterSpacing: '0.08em', fontWeight: 600 }}>{headerDate()}</div>
          <div style={{ fontSize: '0.38rem', letterSpacing: '0.12em', marginTop: '0.06rem' }}>{greeting}</div>
          <div style={{ fontSize: '0.46rem', fontWeight: 800, marginTop: '0.06rem' }}>{save.pet.name}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
          <button className="icon-btn" aria-label="設定" onClick={() => { play('switch'); open('settings'); }}><img src={art('icon_settings')} alt="" /></button>
          <button className="icon-btn" aria-label="和小生物拍照" onClick={() => { play('switch'); open('photo'); }}><img src={art('icon_camera')} alt="" /></button>
          <button className="icon-btn" aria-label="做點心餵牠" onClick={() => { play('switch'); open('feed'); }}>
            {/* a cookie in the same brown line style as the other icons */}
            <svg viewBox="0 0 24 24" width="62%" height="62%" aria-hidden="true">
              <path d="M12 2.6a9.4 9.4 0 1 0 9.3 10.8 3 3 0 0 1-3.6-3.3 3 3 0 0 1-3.1-3.6A3 3 0 0 1 12 2.6Z" fill="#f2c48d" stroke="#5a3a2e" strokeWidth="1.6" strokeLinejoin="round" />
              <circle cx="8.4" cy="10" r="1.3" fill="#5a3a2e" /><circle cx="11.6" cy="15.6" r="1.3" fill="#5a3a2e" /><circle cx="7.6" cy="15" r="0.9" fill="#5a3a2e" /><circle cx="15.8" cy="15.8" r="0.9" fill="#5a3a2e" />
            </svg>
          </button>
        </div>
      </header>

      <div style={{ position: 'relative', flex: 1 }}>
        {/* it floats around the room by itself; asleep or hungry it stays in the middle */}
        <div style={{ position: 'absolute', inset: '0 0 1.6rem 0' }}>
          <Wander active={!face}>
            <JellyCreature pet={save.pet} width={7.4} face={face} say={say} onTap={onTap} onPet={onPet} onAnnoyed={onAnnoyed} onDizzy={() => speak('頭好暈……')} />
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
    else { closeSheet(); open(t.go, { key: undefined }); }
  };
  return (
    <Sheet title="今天想和你一起做的事">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem', overflowY: 'auto' }}>
        {tasks.map(t => (
          <div key={t.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', opacity: t.done ? 0.55 : 1, border: '0.03rem solid #c9a487' }}>
            <div style={{ fontSize: '0.6rem', width: '0.8rem', textAlign: 'center' }}>{t.done ? '✅' : t.locked ? '🔒' : '💌'}</div>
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

export function StatusSheet() {
  const { save } = useApp();
  return (
    <Sheet title={`${save.pet.name}的狀態`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', padding: '0 0.1rem 0.1rem' }}>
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
        <p className="muted" style={{ fontSize: '0.3rem', textAlign: 'center', margin: '0.15rem 0 0' }}>寫碎碎念、餵食、摸摸牠，都會讓數值變好喔</p>
      </div>
    </Sheet>
  );
}
