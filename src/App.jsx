import UpdatePrompt from './components/UpdatePrompt';
import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './lib/store';
import { todayTasks } from './lib/game';
import { TabBar } from './components/ui';
import TouchFx from './components/TouchFx';
import Loading from './components/Loading';
import { unlockAudio, music } from './lib/sound';
import Onboarding from './screens/Onboarding';
import Home, { LetterSheet, StatusSheet, BackgroundSheet } from './screens/Home';
import Murmur, { AIConsentSheet } from './screens/Murmur';
import Diary, { DayFlow } from './screens/Diary';
import Wall, { ArrangeFlow } from './screens/Wall';
import { PaintFlow, FeedFlow, PhotoFlow } from './screens/Flows';
import SettingsFlow from './screens/Settings';

const TABS = { home: Home, murmur: Murmur, diary: Diary, wall: Wall };
const FLOWS = { paint: PaintFlow, feed: FeedFlow, photo: PhotoFlow, settings: SettingsFlow, day: DayFlow, arrange: ArrangeFlow };
const SHEETS = { letter: LetterSheet, status: StatusSheet, aiConsent: AIConsentSheet, background: BackgroundSheet };

function Shell() {
  const { save, tab, flows, sheet, toast } = useApp();
  // the loading screen has the lively song; once you tap into the room, everything (naming the
  // creature included) plays the flower-wall song, which doesn't feel repetitive on a long loop
  const [loading, setLoading] = useState(true);
  // the status bar (notch) takes the colour at the top of whatever is showing: the dark forest while
  // loading, the room's own colour at home, the page colour elsewhere (iOS reads <meta theme-color>)
  const ROOM_TOP = { bedroom: '#f5d1ac', living: '#facfae' };
  const notch = loading ? '#121208'
    : flows.length || !save?.onboarded ? '#fff6ed'
    : tab === 'home' ? ROOM_TOP[save.settings.homeBg || 'bedroom'] || '#fff6ed'
    : tab === 'wall' ? '#f7efe6' : '#fff6ed';
  useEffect(() => {
    let m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
    m.content = notch;
  }, [notch]);
  useEffect(() => { music(loading ? 'bgm_main' : 'bgm_flower'); }, [loading]);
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
      {!loading && <UpdatePrompt name={save.pet.name} />}
      <TouchFx />
      {cover}
    </div>
  );
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>;
}
