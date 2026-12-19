// BGM + sound effects from the Unity project (public/sfx).
const SFX = {
  click: 'ui_click_pop', touch: 'touch2', switch: 'ui_switch', back: 'ui_back_2', save: 'ui_save',
  discard: 'ui_discard', letter: 'open_letter', complete: 'complete', eat: 'eating',
  wall: 'show_flower_wall', brush: 'brush', sparkle: 'twinkle_sparkle', shutter: 'camera_shutter',
};
let volumes = { bgm: 0.35, sfx: 0.8 };
let bgm = null, bgmTrack = 'bgm_main', unlocked = false;

export function setVolumes(v) {
  volumes = { ...volumes, ...v };
  if (bgm) bgm.volume = volumes.bgm;
  if (bgm && volumes.bgm === 0) bgm.pause();
  else if (bgm && unlocked && bgm.paused) bgm.play().catch(() => {});
}

export function play(name) {
  if (!volumes.sfx || !SFX[name]) return;
  const a = new Audio(`${import.meta.env.BASE_URL}sfx/${SFX[name]}.mp3`);
  a.volume = volumes.sfx;
  a.play().catch(() => {});
}

export function music(track) {
  bgmTrack = track;
  if (!bgm) { bgm = new Audio(); bgm.loop = true; }
  const src = `${import.meta.env.BASE_URL}sfx/${track}.mp3`;
  if (!bgm.src.endsWith(src)) { bgm.src = src; bgm.volume = volumes.bgm; }
  if (unlocked && volumes.bgm > 0 && !document.hidden) bgm.play().catch(() => {});
}

// Browsers only allow audio after the first touch.
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  music(bgmTrack);
}

// Leaving the app (home screen, app switcher, locked phone) pauses the music; coming back resumes it.
// iOS home-screen web apps otherwise keep playing in the background.
function onVisibility() {
  if (!bgm) return;
  if (document.hidden) bgm.pause();
  else if (unlocked && volumes.bgm > 0) bgm.play().catch(() => {});
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => bgm?.pause());
  window.addEventListener('pageshow', onVisibility);
}
