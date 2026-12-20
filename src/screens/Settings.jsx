import { useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { enableShake } from '../lib/shake';
import { Flow, Sheet } from '../components/ui';
import { ColorPicker } from './Onboarding';
import { play } from '../lib/sound';
import { isNative, platform, scheduleDailyReminder, shareText } from '../lib/platform';
import { buildId, checkNow } from '../lib/update';

const VERSION = '0.1.0';

function Row({ label, children, onClick, hint }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', width: '100%', textAlign: 'left', padding: '0.26rem 0.1rem', borderBottom: '0.02rem solid var(--line)', fontSize: '0.38rem' }}>
      <div style={{ flex: 1 }}>{label}{hint && <div className="muted" style={{ fontSize: '0.3rem' }}>{hint}</div>}</div>
      {children}{onClick && !children && <span className="muted">›</span>}
    </Tag>
  );
}
function Section({ title, children }) {
  return (
    <div style={{ marginBottom: '0.35rem' }}>
      <div className="muted" style={{ fontSize: '0.32rem', margin: '0 0 0.06rem 0.15rem' }}>{title}</div>
      <div className="card" style={{ padding: '0 0.3rem' }}>{children}</div>
    </div>
  );
}
function Toggle({ on, onChange, label }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => { play('switch'); onChange(!on); }}
      style={{ width: '1rem', height: '0.56rem', borderRadius: '0.28rem', background: on ? 'var(--green-dark)' : '#d9cbbd', position: 'relative', transition: 'background .2s', flex: 'none' }}>
      <span style={{ position: 'absolute', top: '0.06rem', left: on ? '0.5rem' : '0.06rem', width: '0.44rem', height: '0.44rem', borderRadius: '50%', background: '#fff', transition: 'left .2s', boxShadow: '0 0.02rem 0.05rem rgba(0,0,0,.2)' }} />
    </button>
  );
}

function screenInfo() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;height:100vh;width:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe), vh = probe.offsetHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const info = `ih ${window.innerHeight}・sh ${window.screen.height}・vh ${Math.round(vh)}・root ${Math.round(document.getElementById('root')?.getBoundingClientRect().height || 0)}・st ${navigator.standalone ? 1 : 0}${window.matchMedia?.('(display-mode: standalone)').matches ? 1 : 0}・safe ${parseFloat(cs.paddingTop)}/${parseFloat(cs.paddingBottom)}`;
  probe.remove();
  return info;
}

export default function SettingsFlow() {
  const { save, update, showToast, resetAll, back } = useApp();
  const [panel, setPanel] = useState(null);
  const [name, setName] = useState(save.pet.name);
  // bring back a backup made with 匯出我的資料 (e.g. after re-adding the app to the home screen)
  const importFile = useRef(null);
  const importBackup = async e => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object' || !data.pet || !data.days) throw new Error('not a backup');
      if (!window.confirm(`要用這份備份（${data.pet.name || '小生物'}，${Object.keys(data.days).length} 天的紀錄）取代現在的資料嗎？`)) return;
      update(() => data); play('save'); showToast('備份已匯入');
    } catch { showToast('這不是「每天一點點」的備份檔'); }
  };
  const set = (k, v) => update(s => { s.settings[k] = v; return s; });

  const reminder = async (enabled, time = save.settings.reminderTime) => {
    set('reminder', enabled); set('reminderTime', time);
    const r = await scheduleDailyReminder(enabled, time, save.pet.name);
    if (r === 'denied') { set('reminder', false); showToast('請到手機設定開啟通知權限'); }
    if (r === 'web' && enabled) showToast('提醒會在 App 版生效');
  };

  return (
    <Flow title="設定" actions={<button className="btn btn-ghost" onClick={back}>完成</button>}>
      <div className="scroll" style={{ padding: '0.15rem 0.45rem 0.5rem' }}>
        <Section title="小生物">
          <Row label="名字" hint={save.pet.name} onClick={() => { setName(save.pet.name); setPanel('name'); }} />
          <Row label="外觀顏色" onClick={() => setPanel('look')} />
        </Section>
        <Section title="聲音">
          <Row label="背景音樂"><input type="range" min="0" max="1" step="0.05" value={save.settings.bgm} onChange={e => set('bgm', +e.target.value)} style={{ width: '3.4rem', accentColor: '#a36b3f' }} aria-label="背景音樂音量" /></Row>
          <Row label="音效"><input type="range" min="0" max="1" step="0.05" value={save.settings.sfx} onChange={e => set('sfx', +e.target.value)} style={{ width: '3.4rem', accentColor: '#a36b3f' }} aria-label="音效音量" /></Row>
        </Section>
        <Section title="每日提醒">
          <Row label="3D 小生物" hint="關掉會改用平面的小生物，比較省電"><Toggle label="3D 小生物" on={save.settings.creature3d !== false} onChange={v => set('creature3d', v)} /></Row>
          <Row label="搖手機跟牠玩" hint="搖一搖手機，小生物會跟著晃"><Toggle label="搖手機互動" on={save.settings.shake !== false} onChange={async v => { set('shake', v); if (v && !(await enableShake())) showToast('需要允許「動作與方向」才能偵測搖晃'); }} /></Row>
          <Row label="提醒我寫碎碎念"><Toggle label="每日提醒" on={save.settings.reminder} onChange={v => reminder(v)} /></Row>
          {save.settings.reminder && <Row label="提醒時間"><input type="time" value={save.settings.reminderTime} onChange={e => reminder(true, e.target.value)} style={{ border: 0, background: 'transparent', fontSize: '0.38rem' }} /></Row>}
        </Section>
        <Section title="隱私與資料">
          <Row label="用 AI 整理日記" hint={save.settings.aiConsent ? '碎碎念會傳送到 AI 服務整理' : '只在手機上做簡單整理'}>
            <Toggle label="用 AI 整理日記" on={!!save.settings.aiConsent} onChange={v => set('aiConsent', v)} />
          </Row>
          <Row label="匯出我的資料" hint="下載一份 JSON 備份" onClick={async () => { play('click'); await shareText(JSON.stringify(save, null, 2), `my-little-daily-${new Date().toISOString().slice(0, 10)}.json`); }} />
          <Row label="匯入備份" hint="選一份之前匯出的 JSON 檔" onClick={() => { play('click'); importFile.current?.click(); }} />
          <input ref={importFile} type="file" accept="application/json,.json" hidden onChange={importBackup} />
          <Row label="隱私權政策" onClick={() => setPanel('privacy')} />
          <Row label={<span style={{ color: '#c0453a' }}>刪除所有資料</span>} hint="名字、日記、花牆都會清空，無法復原" onClick={() => { play('click'); setPanel('delete'); }} />
        </Section>
        <Section title="關於">
          <Row label="版本"><span className="muted">{VERSION}・{buildId()}（{isNative ? platform : 'web'}）</span></Row>
          {/* screen-size readout, to sort out layout gaps on phones */}
          <div className="muted" style={{ fontSize: '0.26rem', textAlign: 'center', padding: '0.1rem' }}>{screenInfo()}</div>
          {!isNative && <Row label="檢查更新" hint="剛推出的新版本，最多約 10 分鐘後才收得到" onClick={async () => {
            play('click'); showToast('檢查中……');
            const r = await checkNow();
            if (r === 'latest') showToast('已經是最新版本了');
            else if (r === 'offline') showToast('連不上網路，等等再試');
          }} />}
          <Row label="聯絡我們" onClick={() => { window.location.href = 'mailto:support@example.com?subject=每天一點點 意見回饋'; }} hint="意見回饋、問題回報" />
        </Section>
      </div>

      {panel === 'name' && (
        <Sheet title="幫小生物改名字" onClose={() => setPanel(null)}>
          <input value={name} maxLength={10} onChange={e => setName(e.target.value)} autoFocus
            style={{ height: '1.2rem', borderRadius: '0.6rem', border: '0.03rem solid #e6d3c1', padding: '0 0.4rem', fontSize: '0.42rem', marginBottom: '0.3rem', outline: 'none' }} />
          <button className="btn btn-primary" style={{ flex: 'none' }} disabled={!name.trim()} onClick={() => { update(s => { s.pet.name = name.trim(); return s; }); play('save'); setPanel(null); }}>儲存</button>
        </Sheet>
      )}
      {panel === 'look' && (
        <Sheet title="外觀顏色" onClose={() => setPanel(null)}>
          <ColorPicker pet={save.pet} onChange={p => update(s => { s.pet = { ...s.pet, ...p }; return s; })} />
          <button className="btn btn-primary" style={{ flex: 'none', marginTop: '0.3rem' }} onClick={() => { play('save'); setPanel(null); }}>好了</button>
        </Sheet>
      )}
      {panel === 'privacy' && (
        <Sheet title="隱私權政策（草稿）" onClose={() => setPanel(null)}>
          <div style={{ overflowY: 'auto', fontSize: '0.34rem', lineHeight: 1.7 }}>
            <p>「每天一點點」把你的名字設定、碎碎念、日記與花朵畫作儲存在這台裝置上。</p>
            <p>開啟「用 AI 整理日記」時，當天的碎碎念文字會傳送到我們的伺服器並交給第三方 AI 服務產生摘要，不會用於其他用途。關閉後不會傳送任何文字。</p>
            <p>相機只在拍照頁面使用，照片不會上傳，只有你按下分享時才會交給你選擇的 App。</p>
            <p>你可以隨時在設定中匯出或刪除所有資料。</p>
            <p className="muted">※ 上架前請換成正式版本並放在公開網址，商店需要填寫這個連結。</p>
          </div>
        </Sheet>
      )}
      {panel === 'delete' && (
        <Sheet title="確定要刪除所有資料嗎？" onClose={() => setPanel(null)}>
          <p style={{ fontSize: '0.36rem', textAlign: 'center', margin: '0 0 0.3rem' }}>{save.pet.name}、所有日記和花牆都會消失，<b>無法復原</b>。</p>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button className="btn btn-ghost" onClick={() => setPanel(null)}>取消</button>
            <button className="btn btn-peach" style={{ background: '#d9574b' }} onClick={async () => { play('discard'); await scheduleDailyReminder(false, '00:00', ''); await resetAll(); }}>刪除</button>
          </div>
        </Sheet>
      )}
    </Flow>
  );
}
