import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './lib/store';
import { todayTasks } from './lib/game';
import { TabBar } from './components/ui';
import TouchFx from './components/TouchFx';
import Loading from './components/Loading';
import { unlockAudio, music } from './lib/sound';
import Onboarding from './screens/Onboarding';
import Home, { LetterSheet, StatusSheet } from './screens/Home';
import Murmur, { AIConsentSheet } from './screens/Murmur';
import Diary, { DayFlow } from './screens/Diary';
import Wall, { ArrangeFlow } from './screens/Wall';
import { PaintFlow, FeedFlow, PhotoFlow } from './screens/Flows';
import SettingsFlow from './screens/Settings';

const TABS = { home: Home, murmur: Murmur, diary: Diary, wall: Wall };
const FLOWS = { paint: PaintFlow, feed: FeedFlow, photo: PhotoFlow, settings: SettingsFlow, day: DayFlow, arrange: ArrangeFlow };
const SHEETS = { letter: LetterSheet, status: StatusSheet, aiConsent: AIConsentSheet };

function Shell() {
  const { save, tab, flows, sheet, toast } = useApp();
  // the opening (welcome / naming / loading) has its own song; the whole game after that plays the
  // flower-wall song, which doesn't feel repetitive when it loops for a long time
  const onboarded = !!save?.onboarded;
  const [loading, setLoading] = useState(true);
  useEffect(() => { music(loading || !onboarded ? 'bgm_main' : 'bgm_flower'); }, [onboarded, loading]);
  const cover = loading && <Loading ready={!!save} onDone={() => setLoading(false)} />;
  if (!save) return <div className="app" onPointerDown={unlockAudio}>{cover}</div>;
  if (!save.onboarded) return <div className="app" onPointerDown={unlockAudio}><Onboarding /><TouchFx />{cover}</div>;

  const Tab = TABS[tab];
  const Top = sheet && SHEETS[sheet.name];
  const tasks = todayTasks(save);
  const dots = { murmur: !tasks[0].done, home: tasks.some(t => !t.done && !t.locked) && tab !== 'home' };
  return (
    <div className="app" onPointerDown={unlockAudio}>
      <Tab />
      <TabBar dots={dots} />
      {flows.map((f, i) => { const F = FLOWS[f.name]; return <F key={i + f.name} params={f.params} />; })}
      {Top && <Top {...sheet.params} />}
      {toast && <div className="toast">{toast}</div>}
      <TouchFx />
      {cover}
    </div>
  );
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>;
}
