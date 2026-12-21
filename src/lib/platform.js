// Thin wrappers so the same code runs in the browser (dev / PWA) and inside the Capacitor app.
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'web' | 'ios' | 'android'

// ---- key/value storage (Capacitor Preferences on device, localStorage on web)
let prefs = null;
async function getPrefs() {
  if (!isNative) return null;
  if (!prefs) prefs = (await import('@capacitor/preferences')).Preferences;
  return prefs;
}
export async function loadJSON(key, fallback) {
  try {
    const p = await getPrefs();
    const raw = p ? (await p.get({ key })).value : localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
export async function saveJSON(key, value) {
  const raw = JSON.stringify(value);
  const p = await getPrefs();
  if (p) await p.set({ key, value: raw });
  else localStorage.setItem(key, raw);
}
export async function removeKey(key) {
  const p = await getPrefs();
  if (p) await p.remove({ key });
  else localStorage.removeItem(key);
}

// ---- haptics (no-op on web)
export async function tap() {
  if (!isNative) return;
  const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

// ---- Android hardware back button
export async function onHardwareBack(handler) {
  if (!isNative) return () => {};
  const { App } = await import('@capacitor/app');
  const sub = await App.addListener('backButton', () => {
    if (!handler()) App.minimizeApp();
  });
  return () => sub.remove();
}

// ---- share a PNG (data URL) through the system share sheet
export async function shareImage(dataUrl, title) {
  if (isNative) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const name = `my-little-daily-${Date.now()}.png`;
    const saved = await Filesystem.writeFile({ path: name, data: dataUrl.split(',')[1], directory: Directory.Cache });
    await Share.share({ title, files: [saved.uri] });
    return 'shared';
  }
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], 'my-little-daily.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title });
    return 'shared';
  }
  downloadDataUrl(dataUrl, 'my-little-daily.png');
  return 'downloaded';
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export async function shareText(text, filename) {
  if (isNative) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const saved = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ files: [saved.uri] });
    return;
  }
  // web: a Blob (a data: URL of a big backup is too long for some browsers and fails silently)
  const file = new File([text], filename, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if (e.name === 'AbortError') return; }   // closed the share sheet
  }
  const url = URL.createObjectURL(file);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---- daily reminder (local notification, no server needed)
const REMINDER_ID = 1001;
export async function scheduleDailyReminder(enabled, time, petName) {
  if (!isNative) return 'web';
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => {});
  if (!enabled) return 'off';
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return 'denied';
  const [hour, minute] = time.split(':').map(Number);
  await LocalNotifications.schedule({
    notifications: [{
      id: REMINDER_ID,
      title: `${petName}在等你`,
      body: '今天過得怎麼樣？來跟我碎碎念吧～',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
    }],
  });
  return 'on';
}
