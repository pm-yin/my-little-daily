// Keeps the web / home-screen version current. iOS home-screen apps hold on to the page they
// loaded (and the HTTP cache keeps index.html for ~10 min), so closing and reopening often shows
// the old build. On start and whenever the app comes back to the front, fetch index.html past
// every cache and compare its script name with ours; if a new build is out, load it.
// The native apps carry their own files and skip this.

const current = () => document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src');

async function check() {
  const mine = current();
  if (!mine || document.hidden) return;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}?check=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const latest = (await res.text()).match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
    if (!latest || latest === mine) return;
    // one try per new build, so a stubborn cache cannot cause a reload loop
    if (sessionStorage.getItem('mld.updateTried') === latest) return;
    sessionStorage.setItem('mld.updateTried', latest);
    // a fresh address goes around the cached copy of index.html
    location.replace(`${import.meta.env.BASE_URL}?v=${latest.match(/index-([^.]+)/)[1]}`);
  } catch { /* offline: keep what we have */ }
}

export function watchForUpdates() {
  const native = window.Capacitor?.isNativePlatform?.();
  if (import.meta.env.DEV || native) return;
  check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
}
