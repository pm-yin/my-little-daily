import { useEffect, useState } from 'react';
import { onUpdate, applyUpdate, snoozeUpdate } from '../lib/update';
import { play } from '../lib/sound';
import { art } from '../lib/art';

// Shown in the room when a new version is out: what happens, how to get it, now or later.
export default function UpdatePrompt({ name }) {
  const [latest, setLatest] = useState(null);
  const [going, setGoing] = useState(false);
  useEffect(() => onUpdate(setLatest), []);
  if (!latest) return null;
  const now = () => { play('click'); setGoing(true); setTimeout(applyUpdate, 250); };
  const later = () => { play('back'); snoozeUpdate(); };
  return (
    <div className="update-veil" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <div className="update-card">
        <img src={art('sparkle')} alt="" className="update-spark" />
        <h2 id="update-title">有新版本囉！</h2>
        <p>{name || '小生物'}的房間多了新東西。<br />點「現在更新」會重新載入遊戲，<b>你的日記、花牆和小生物都會留著</b>。</p>
        <ol className="update-steps">
          <li>按下「現在更新」，等畫面重新開好</li>
          <li>如果畫面看起來沒變，把 App 完全關掉（從下往上滑掉）再打開</li>
          <li>還是舊的話，到「設定 → 檢查更新」再按一次</li>
        </ol>
        <div className="update-actions">
          <button className="btn btn-ghost" onClick={later} disabled={going}>等一下再說</button>
          <button className="btn btn-primary" onClick={now} disabled={going}>{going ? '更新中…' : '現在更新'}</button>
        </div>
      </div>
    </div>
  );
}
