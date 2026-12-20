// Keeps the web / home-screen version current. iOS home-screen apps hold on to the page they
// loaded (and the HTTP cache keeps index.html for ~10 min), so closing and reopening often shows
// the old build. On start and whenever the app comes back to the front, fetch index.html past
// every cache and compare its script name with ours; if a new build is out, load it.
// The native apps carry their own files and skip this.
//
// A new build is not loaded behind the player's back: the app is told (onUpdate) and asks them in a
// popup once they are in the room; they pick 現在更新 (applyUpdate) or 等一下 (snoozeUpdate).
// Once they have said yes, later retries reload by themselves.
//
// GitHub Pages' CDN ignores the query string, so right after a deploy some servers still hand out
// the old index.html for up to ~10 minutes. A reload can land on one of those, so instead of one
// try per build, try again at most every 90 seconds until the new build is running.

const current = () => document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src');
const idOf = src => src?.match(/index-([^.]+)/)?.[1] || '';
const KEY = 'mld.updateTried';
const RETRY_MS = 90 * 1000;

export const buildId = () => idOf(current()) || 'dev';

async function latestBuild() {
  const res = await fetch(`${import.meta.env.BASE_URL}?check=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return (await res.text()).match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1] || null;
}

function reloadTo(latest) {
  localStorage.setItem(KEY, JSON.stringify({ to: latest, at: Date.now() }));
  // a fresh address goes around the phone's cached copy of index.html
  location.replace(`${import.meta.env.BASE_URL}?v=${idOf(latest)}-${Date.now().toString(36)}`);
}

let pending = null, snoozedUntil = 0;
const listeners = new Set();
const tell = () => { for (const f of listeners) f(pending && Date.now() >= snoozedUntil ? pending : null); };
// cb(latestScript | null) whenever an update becomes available (and isn't snoozed); returns unsubscribe
export function onUpdate(cb) { listeners.add(cb); cb(pending && Date.now() >= snoozedUntil ? pending : null); return () => listeners.delete(cb); }
export function applyUpdate() { if (pending) reloadTo(pending); else location.reload(); }
export function snoozeUpdate(ms = 30 * 60 * 1000) { snoozedUntil = Date.now() + ms; tell(); setTimeout(tell, ms + 500); }

async function check() {
  const mine = current();
  if (!mine || document.hidden) return;
  try {
    const latest = await latestBuild();
    if (!latest || latest === mine) return;
    let tried = null;
    try { tried = JSON.parse(localStorage.getItem(KEY)); } catch { /* old format */ }
    if (tried && tried.to === latest) {
      // they already said yes to this build; the server just handed out the old page: try again quietly
      if (Date.now() - tried.at < RETRY_MS) return;
      if (Date.now() - tried.at < 30 * 60 * 1000) { reloadTo(latest); return; }
    }
    if (pending !== latest) { pending = latest; tell(); }
  } catch { /* offline: keep what we have */ }
}

// for trying the popup out during development: __fakeUpdate() in the console
if (import.meta.env.DEV) window.__fakeUpdate = () => { pending = '/assets/index-NEWBUILD.js'; snoozedUntil = 0; tell(); };

// "check for updates" in Settings: returns 'latest' | 'updating' | 'offline'
export async function checkNow() {
  try {
    const latest = await latestBuild();
    if (!latest) return 'offline';
    if (latest === current()) return 'latest';
    reloadTo(latest);
    return 'updating';
  } catch { return 'offline'; }
}

export function watchForUpdates() {
  const native = window.Capacitor?.isNativePlatform?.();
  if (import.meta.env.DEV || native) return;
  check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
  window.addEventListener('focus', check);
  setInterval(check, 5 * 60 * 1000);   // left open: pick a new build up within a few minutes
}
