/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SAVE_KEY, newSave, newDay, dayKey, decayStats, levelOf } from './game';
import { loadJSON, saveJSON, removeKey, onHardwareBack } from './platform';
import { setVolumes, play } from './sound';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [save, setSave] = useState(null);
  // Navigation: one of four tabs, plus a stack of full-screen flows and an optional sheet on top.
  const [tab, setTab] = useState('home');
  const [flows, setFlows] = useState([]);       // [{ name, params }]
  const [sheet, setSheet] = useState(null);     // { name, params }
  const [toast, setToast] = useState(null);
  const saveRef = useRef(null);

  // ---- load once
  useEffect(() => {
    loadJSON(SAVE_KEY, null).then(s => {
      const base = newSave();
      const loaded = s ? { ...base, ...s, pet: { ...base.pet, ...s.pet }, settings: { ...base.settings, ...s.settings } } : base;
      loaded.stats = decayStats({ ...base.stats, ...loaded.stats });
      // saves from before levels: count the affection already earned
      if (s && s.bond === undefined) { loaded.bond = Math.max(0, (s.stats?.intimacy ?? 20) - 20); loaded.seenLevel = levelOf(loaded.bond); }
      setSave(loaded);
    });
  }, []);

  // ---- stats keep changing while the app is open (and catch up when it comes back)
  useEffect(() => {
    if (!save) return undefined;
    const tick = () => { if (!document.hidden) setSave(s => ({ ...s, stats: decayStats(s.stats) })); };
    const id = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [!!save]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- persist (debounced) + keep sound volumes in sync
  useEffect(() => {
    if (!save) return;
    saveRef.current = save;
    setVolumes({ bgm: save.settings.bgm, sfx: save.settings.sfx });
    const t = setTimeout(() => saveJSON(SAVE_KEY, save), 250);
    return () => clearTimeout(t);
  }, [save]);
  useEffect(() => {
    const flush = () => saveRef.current && saveJSON(SAVE_KEY, saveRef.current);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', flush); };
  }, []);

  const update = useCallback(fn => setSave(s => fn(structuredClone(s)) ?? s), []);
  const updateDay = useCallback((key, fn) => update(s => {
    s.days[key] = s.days[key] || newDay(key);
    fn(s.days[key], s);
    return s;
  }), [update]);

  // ---- navigation
  const open = useCallback((name, params = {}) => { setSheet(null); setFlows(f => [...f, { name, params }]); }, []);
  const openSheet = useCallback((name, params = {}) => setSheet({ name, params }), []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const goTab = useCallback(t => { setSheet(null); setFlows([]); setTab(t); }, []);
  const back = useCallback(() => {
    // returns false when there is nothing to go back to (Android then minimises the app)
    if (sheet) { setSheet(null); play('back'); return true; }
    if (flows.length) { setFlows(f => f.slice(0, -1)); play('back'); return true; }
    if (tab !== 'home') { setTab('home'); play('back'); return true; }
    return false;
  }, [sheet, flows.length, tab]);
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; }, [back]);
  useEffect(() => {
    let off = () => {};
    onHardwareBack(() => backRef.current()).then(fn => { off = fn; });
    return () => off();
  }, []);

  const toastTimer = useRef(null);
  const showToast = useCallback((text, ms = 2200) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  const resetAll = useCallback(async () => {
    await removeKey(SAVE_KEY);
    setFlows([]); setSheet(null); setTab('home');
    setSave(newSave());
  }, []);

  const value = useMemo(() => ({
    save, update, updateDay, today: dayKey(),
    tab, flows, sheet, open, openSheet, closeSheet, goTab, back,
    toast, showToast, resetAll,
  }), [save, update, updateDay, tab, flows, sheet, open, openSheet, closeSheet, goTab, back, toast, showToast, resetAll]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
