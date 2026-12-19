import { useState } from 'react';
import { useApp } from '../lib/store';
import { addDays, dayKey, parseKey, shortDate, MOODS } from '../lib/game';
import { Flower, Flow, Sheet } from '../components/ui';
import { art } from '../lib/art';
import { play } from '../lib/sound';

export function MonthGrid({ month, setMonth, days, selected, onPick, renderDay }) {
  const [y, m] = month;
  const first = new Date(y, m, 1).getDay(), count = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const todayK = dayKey();
  const shift = n => { const d = new Date(y, m + n, 1); setMonth([d.getFullYear(), d.getMonth()]); play('switch'); };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.15rem' }}>
        <button className="square-btn" style={{ width: '0.9rem', height: '0.9rem' }} aria-label="上個月" onClick={() => shift(-1)}>‹</button>
        <div style={{ fontWeight: 800, fontSize: '0.44rem' }}>{y} 年 {m + 1} 月</div>
        <button className="square-btn" style={{ width: '0.9rem', height: '0.9rem' }} aria-label="下個月" onClick={() => shift(1)}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.08rem', textAlign: 'center' }}>
        {['日', '一', '二', '三', '四', '五', '六'].map(w => <div key={w} className="muted" style={{ fontSize: '0.3rem' }}>{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={'e' + i} />;
          const k = dayKey(new Date(y, m, d));
          const future = k > todayK;
          return (
            <button key={k} disabled={future} onClick={() => onPick(k)}
              style={{ position: 'relative', aspectRatio: renderDay ? '0.8' : '1', borderRadius: '0.2rem', opacity: future ? 0.3 : 1,
                background: k === selected ? '#f3cfb4' : k === todayK ? '#fde9d6' : 'transparent', fontSize: '0.36rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              {renderDay ? renderDay(k, d) : (
                <>
                  {d}
                  {days[k]?.mood && <span style={{ width: '0.14rem', height: '0.14rem', borderRadius: '50%', background: MOODS[days[k].mood]?.color, marginTop: '0.03rem' }} />}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DiaryView({ k, setK }) {
  const { save, open, goTab, today } = useApp();
  const [cal, setCal] = useState(false);
  const [month, setMonth] = useState(() => { const d = parseKey(k); return [d.getFullYear(), d.getMonth()]; });
  const day = save.days[k];
  const isToday = k === today;
  const mood = day?.mood && MOODS[day.mood];
  return (
    <>
      <div style={{ margin: '0 0.48rem', background: '#f6ebe0', borderRadius: '0.5rem', height: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0.15rem', flex: 'none', boxShadow: 'inset 0 0 0 0.02rem #e8d6c3' }}>
        <button className="square-btn" style={{ width: '0.8rem', height: '0.8rem', boxShadow: 'none', background: 'transparent' }} aria-label="前一天" onClick={() => { play('switch'); setK(addDays(k, -1)); }}>‹</button>
        <button style={{ fontWeight: 700, fontSize: '0.4rem' }} onClick={() => { play('click'); const d = parseKey(k); setMonth([d.getFullYear(), d.getMonth()]); setCal(true); }}>
          {isToday ? '今日 ' : ''}{shortDate(k)} ▾
        </button>
        <button className="square-btn" style={{ width: '0.8rem', height: '0.8rem', boxShadow: 'none', background: 'transparent' }} aria-label="後一天" disabled={isToday}
          onClick={() => { play('switch'); setK(addDays(k, 1)); }}>{isToday ? '' : '›'}</button>
      </div>
      <div className="scroll" style={{ padding: '0.3rem 0.48rem 0.3rem' }}>
        {!day || !day.finished ? (
          <div className="card" style={{ textAlign: 'center', padding: '0.6rem 0.4rem' }}>
            <img src={art('sprout')} alt="" style={{ width: '1.4rem' }} />
            <p className="muted" style={{ fontSize: '0.38rem' }}>{day?.murmurs?.length ? '這天的碎碎念還沒整理成日記喔' : '這天沒有留下碎碎念紀錄哦...'}</p>
            {isToday && <button className="btn btn-primary btn-sm" onClick={() => { play('click'); goTab('murmur'); }}>去寫碎碎念</button>}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.25rem' }}>
              <Flower day={day} size={1.9} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: '0.42rem' }}>{mood ? `${mood.emoji} ${day.mood}的一天` : '這一天'}</div>
                <button className="btn btn-primary btn-sm" style={{ marginTop: '0.12rem' }} onClick={() => { play('click'); open('paint', { key: k }); }}>
                  {day.flower?.painted ? '重新上色' : '幫這朵花上色'}
                </button>
              </div>
            </div>
            <div className="muted" style={{ fontSize: '0.36rem', margin: '0 0 0.1rem 0.1rem' }}>心情摘要</div>
            <div className="card" style={{ fontSize: '0.38rem', lineHeight: 1.6, marginBottom: '0.25rem' }}>{day.summary}</div>
            <div className="muted" style={{ fontSize: '0.36rem', margin: '0 0 0.1rem 0.1rem' }}>{save.pet.name}想對你說</div>
            <div className="card" style={{ fontSize: '0.38rem', lineHeight: 1.6, position: 'relative', paddingRight: '1.6rem', minHeight: '1.8rem', marginBottom: '0.25rem' }}>
              {day.message}
              <img src={art('creature_star')} alt="" style={{ position: 'absolute', right: '0.2rem', bottom: '0.15rem', width: '1.1rem' }} />
            </div>
          </>
        )}
        {day?.murmurs?.length > 0 && (
          <details style={{ fontSize: '0.36rem' }}>
            <summary className="muted" style={{ marginLeft: '0.1rem', cursor: 'pointer' }}>當天的碎碎念（{day.murmurs.length}）</summary>
            {day.murmurs.map(m => (
              <div key={m.id} style={{ display: 'flex', gap: '0.2rem', padding: '0.12rem 0.1rem', borderBottom: '0.02rem dashed var(--line)' }}>
                <span className="muted">{m.time}</span><span style={{ flex: 1 }}>{m.text}</span>
              </div>
            ))}
          </details>
        )}
      </div>
      {cal && (
        <Sheet title="選擇日期" onClose={() => setCal(false)}>
          <MonthGrid month={month} setMonth={setMonth} days={save.days} selected={k} onPick={nk => { play('click'); setK(nk); setCal(false); }} />
        </Sheet>
      )}
    </>
  );
}

export default function Diary() {
  const { today } = useApp();
  const [k, setK] = useState(today);
  return (
    <section className="screen with-tabs">
      <div className="page-head"><h1 className="page-title">日記</h1></div>
      <DiaryView k={k} setK={setK} />
    </section>
  );
}

// Opened from the flower wall: the same diary page, as a flow with back.
export function DayFlow({ params }) {
  const [k, setK] = useState(params.key);
  const { back } = useApp();
  return (
    <Flow title="日記" actions={<button className="btn btn-ghost" onClick={back}>返回</button>}>
      <DiaryView k={k} setK={setK} />
    </Flow>
  );
}
