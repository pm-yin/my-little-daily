import { useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { newDay, timeLabel, MOODS } from '../lib/game';
import { summarizeDay, offlineSummary } from '../lib/ai';
import { Flower, Sheet } from '../components/ui';
import { art } from '../lib/art';
import { play } from '../lib/sound';
import { flowerCount, unlockedAt } from '../lib/decor';
import { addAffection } from '../lib/game';

function SwipeItem({ m, onDelete, onEdit }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);
  const OPEN = -3.1; // rem (two buttons: edit, then delete)
  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  return (
    <div style={{ position: 'relative', margin: '0 0 0.2rem' }}>
      <button aria-label="編輯" onClick={() => { setX(0); onEdit(); }}
        style={{ position: 'absolute', right: '1.5rem', top: 0, bottom: 0, width: '1.5rem', display: 'grid', placeItems: 'center', background: '#f3d9bf', borderRadius: '0.5rem 0 0 0.5rem' }}>
        <svg viewBox="0 0 24 24" width="48%" fill="none" stroke="#986030" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
      </button>
      <button aria-label="刪除" onClick={onDelete}
        style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '1.5rem', display: 'grid', placeItems: 'center' }}>
        <img src={art('icon_trash')} alt="" style={{ width: '0.5rem' }} />
      </button>
      <div className="card"
        style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '0.3rem', borderRadius: '0.5rem', padding: '0.32rem 0.45rem', transform: `translateX(${x}rem)`, transition: dragging ? 'none' : 'transform .2s', touchAction: 'pan-y', border: '0.02rem solid #e5d5c5' }}
        onPointerDown={e => { drag.current = { sx: e.clientX, sy: e.clientY, x0: x, h: null }; }}
        onPointerMove={e => {
          const d = drag.current; if (!d) return;
          const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
          if (d.h == null && Math.hypot(dx, dy) > 8) { d.h = Math.abs(dx) > Math.abs(dy); if (d.h) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } setDragging(true); } }
          if (d.h) setX(Math.min(0, Math.max(OPEN, d.x0 + dx / remPx())));
        }}
        onPointerUp={() => { const d = drag.current; drag.current = null; setDragging(false); if (d && d.h) setX(x < OPEN / 2 ? OPEN : 0); else setX(0); }}
        onPointerCancel={() => { drag.current = null; setDragging(false); setX(0); }}>
        <div style={{ flex: 1, fontSize: '0.38rem', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{m.text}</div>
        <div className="muted" style={{ fontSize: '0.34rem', flex: 'none' }}>{m.time}</div>
      </div>
    </div>
  );
}

export default function Murmur() {
  const { save, updateDay, today, open, goTab, showToast, openSheet } = useApp();
  const day = save.days[today] || newDay(today);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState('');

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    play('click');
    updateDay(today, d => { d.murmurs.push({ id: Date.now(), time: timeLabel(), text: t }); });
    setText('');
  };

  const saveEdit = () => {
    const t = editText.trim();
    if (!t || !editing) return;
    play('click');
    updateDay(today, d => { const it = d.murmurs.find(x => x.id === editing.id); if (it) it.text = t; });
    setEditing(null);
  };

  const organize = async (useAI) => {
    setBusy(true); play('click');
    let result;
    try {
      result = await summarizeDay(day.murmurs, save.pet.name, { useAI });
    } catch {
      result = offlineSummary(day.murmurs, save.pet.name);
      showToast('連不上小生物的大腦，先用離線整理');
    }
    const firstTime = !day.finished;
    updateDay(today, (d, s) => {
      Object.assign(d, { finished: true, summary: result.summary, message: result.message, mood: result.mood });
      d.flower = d.flower || { painted: null };
      if (firstTime) { s.stats.mood = Math.min(100, s.stats.mood + 10); addAffection(s, 5); }
    });
    setBusy(false); setAdding(false); play('sparkle');
    if (firstTime) {
      const fresh = unlockedAt(flowerCount(save) + 1);
      if (fresh.length) setTimeout(() => showToast(`花牆解鎖：${fresh.map(x => x.name).join('、')}`, 3200), 900);
    }
  };
  const finish = () => {
    if (!day.murmurs.length) { showToast('今天還沒寫任何碎碎念喔'); return; }
    if (save.settings.aiConsent == null) { openSheet('aiConsent', { then: organize }); return; }
    organize(save.settings.aiConsent);
  };

  // ---- waiting for the AI
  if (busy) {
    return (
      <section className="screen with-tabs" style={{ alignItems: 'center', justifyContent: 'center', padding: '0.6rem 0.6rem calc(0.6rem + var(--tab-overlap))' }}>
        <img src={art('murmur_thinking')} alt="" style={{ width: '8.4rem', borderRadius: '0.4rem', boxShadow: 'var(--shadow)', animation: 'breathe 2.6s ease-in-out infinite' }} />
        <p style={{ fontSize: '0.42rem', marginTop: '0.4rem' }}>{save.pet.name}正在聆聽你的碎碎念<span className="dots" /></p>
        <style>{`.dots::after { content: ''; animation: dots 1.4s steps(4) infinite; } @keyframes dots { 0% { content: ''; } 25% { content: '.'; } 50% { content: '..'; } 75% { content: '...'; } }`}</style>
      </section>
    );
  }

  // ---- the day is organised: show its flower and the summary
  if (day.finished && !adding) {
    const mood = MOODS[day.mood];
    return (
      <section className="screen with-tabs">
        <div className="page-head"><h1 className="page-title">今日碎碎念</h1></div>
        <div className="scroll" style={{ padding: '0 0.5rem 0.4rem', textAlign: 'center' }}>
          <div style={{ fontSize: '0.4rem', marginTop: '0.1rem' }}>今天的心情長成了一朵花</div>
          <Flower day={day} size={4.4} style={{ margin: '0.15rem auto 0', animation: 'pop .6s' }} />
          {mood && <div style={{ display: 'inline-block', marginTop: '0.1rem', padding: '0.08rem 0.3rem', borderRadius: '0.3rem', background: mood.color + '55', fontWeight: 700 }}>{mood.emoji} {day.mood}</div>}
          <div className="card" style={{ textAlign: 'left', marginTop: '0.3rem' }}>
            <div className="muted" style={{ fontSize: '0.32rem' }}>心情摘要</div>
            <div style={{ fontSize: '0.38rem', marginTop: '0.06rem' }}>{day.summary}</div>
            <div className="muted" style={{ fontSize: '0.32rem', marginTop: '0.22rem' }}>{save.pet.name}想對你說</div>
            <div style={{ fontSize: '0.38rem', marginTop: '0.06rem' }}>{day.message}</div>
          </div>
        </div>
        <div className="actions" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" onClick={() => { play('click'); setAdding(true); }}>還有話想說</button>
          <button className="btn btn-primary" onClick={() => { play('click'); day.flower?.painted ? goTab('wall') : open('paint', { key: today }); }}>
            {day.flower?.painted ? '去花牆看看' : '幫今天的花上色'}
          </button>
        </div>
      </section>
    );
  }

  // ---- writing
  return (
    <section className="screen with-tabs">
      <div className="page-head"><h1 className="page-title">今日碎碎念</h1></div>
      <div style={{ margin: '0.1rem 0.48rem 0', background: '#fde6d4', borderRadius: '0.3rem', padding: '0.25rem', display: 'flex', gap: '0.2rem', alignItems: 'stretch', flex: 'none' }}>
        <img src={art('murmur_pencil')} alt="" style={{ width: '2.6rem', objectFit: 'contain', alignSelf: 'flex-end' }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder="想說什麼都可以" maxLength={200}
            style={{ flex: 1, minHeight: '2.2rem', resize: 'none', borderRadius: '0.25rem', border: '0.02rem solid #e6cdb8', padding: '0.18rem', fontSize: '0.38rem', outline: 'none', background: '#fff' }} />
          <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }} disabled={!text.trim()} onClick={submit}>送出</button>
        </div>
      </div>
      <div style={{ textAlign: 'center', fontSize: '0.38rem', margin: '0.3rem 0 0.15rem' }}>~ 碎碎念紀錄 ~</div>
      <div className="scroll" style={{ padding: '0 0.48rem' }}>
        {day.murmurs.length === 0 && <p className="muted" style={{ textAlign: 'center', fontSize: '0.34rem', marginTop: '0.4rem' }}>今天還沒有紀錄，隨手寫一句吧</p>}
        {day.murmurs.map(m => <SwipeItem key={m.id} m={m} onDelete={() => { play('click'); setConfirm(m); }} onEdit={() => { play('click'); setEditText(m.text); setEditing(m); }} />)}
        {day.murmurs.length > 0 && <p className="muted" style={{ textAlign: 'center', fontSize: '0.3rem' }}>← 往左滑可以編輯或刪除</p>}
      </div>
      <div className="actions">
        {adding && <button className="btn btn-ghost" onClick={() => { play('back'); setAdding(false); }}>取消</button>}
        <button className="btn btn-primary" disabled={!day.murmurs.length} onClick={finish}>{adding ? '重新整理今天' : '今天碎碎念完了'}</button>
      </div>
      {confirm && (
        <Sheet title="要刪掉這則碎碎念嗎？" onClose={() => setConfirm(null)}>
          <div className="card" style={{ marginBottom: '0.35rem', fontSize: '0.38rem' }}>{confirm.text}</div>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button className="btn btn-ghost" onClick={() => { play('back'); setConfirm(null); }}>取消</button>
            <button className="btn btn-peach" onClick={() => { play('discard'); updateDay(today, d => { d.murmurs = d.murmurs.filter(x => x.id !== confirm.id); }); setConfirm(null); }}>刪除</button>
          </div>
        </Sheet>
      )}
      {editing && (
        <Sheet title="修改這則碎碎念" onClose={() => setEditing(null)}>
          <textarea value={editText} onChange={e => setEditText(e.target.value)} maxLength={200}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: '2.2rem', resize: 'none', borderRadius: '0.25rem', border: '0.02rem solid #e6cdb8', padding: '0.18rem', fontSize: '0.38rem', outline: 'none', background: '#fff', marginBottom: '0.3rem' }} />
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button className="btn btn-ghost" onClick={() => { play('back'); setEditing(null); }}>取消</button>
            <button className="btn btn-primary" disabled={!editText.trim()} onClick={saveEdit}>儲存</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

export function AIConsentSheet({ then }) {
  const { update, closeSheet } = useApp();
  const choose = v => { update(s => { s.settings.aiConsent = v; return s; }); closeSheet(); then && then(v); };
  return (
    <Sheet title="讓小生物用 AI 整理日記？">
      <p style={{ fontSize: '0.36rem', lineHeight: 1.6, margin: '0 0 0.3rem' }}>
        按下「同意」後，今天的碎碎念文字會傳送到我們的伺服器，再交給第三方 AI 服務產生心情摘要與回饋。內容只用來產生這次的日記。
        <br />選「先不要」也能使用，小生物會在手機上做簡單的整理。之後可以在設定裡更改。
      </p>
      <div style={{ display: 'flex', gap: '0.25rem' }}>
        <button className="btn btn-ghost" onClick={() => choose(false)}>先不要</button>
        <button className="btn btn-primary" onClick={() => choose(true)}>同意</button>
      </div>
    </Sheet>
  );
}
