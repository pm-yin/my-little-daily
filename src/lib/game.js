// Game rules and data model. Everything the player owns lives in one JSON save.

export const SAVE_KEY = 'mld.save.v1';
export const SAVE_VERSION = 1;

// Pet colours (from the Unity PetCustomizeManager)
export const BODY_COLORS = ['#F7D0B8', '#FFC2CE', '#FFF2C4', '#D9FFAF', '#C2FFFE', '#F9DBFF'];
export const BELLY_COLORS = ['#F7D0B8', '#FFE5F4', '#FFFA96', '#BDFF96', '#96D0FF', '#CE96FF'];
export const BLUSH_COLORS = ['#F7D0B8', '#F58297', '#FFFA96', '#BDFF96', '#96D0FF', '#CE96FF'];

// Paint palette (the 8 dots on the painting / feeding pages)
export const PAINT_COLORS = ['#FF3B3F', '#FF8C2A', '#FFCC00', '#34C759', '#00C2CF', '#0A84FF', '#C936E0', '#FF2D55', '#6B4433'];

// A day's mood decides the colour its flower starts with.
export const MOODS = {
  開心: { color: '#FFC94D', emoji: '☀️' },
  平靜: { color: '#8FD3B6', emoji: '🍃' },
  疲憊: { color: '#B9A7E8', emoji: '🌙' },
  難過: { color: '#7FB2F0', emoji: '🌧️' },
  煩躁: { color: '#FF8A7A', emoji: '🔥' },
  緊張: { color: '#F3A6C8', emoji: '💭' },
};
export const MOOD_NAMES = Object.keys(MOODS);

// The kinds of flower a day can grow. Each picture is white so the mood colour and the paint show on it.
export const FLOWER_TYPES = [
  { id: 'hydrangea', name: '繡球花' },
  { id: 'peony', name: '牡丹' },
  { id: 'plumeria', name: '雞蛋花' },
  { id: 'cosmos', name: '波斯菊' },
  { id: 'daisy', name: '雛菊' },
  { id: 'tulip', name: '鬱金香' },
  { id: 'sakura', name: '櫻花' },
];
// a day's flower: the one picked when painting; a flower painted before there was a choice stays a
// hydrangea; otherwise each day grows its own kind (always the same one for that day)
export function flowerTypeOf(day) {
  if (day?.flower?.type) return day.flower.type;
  if (day?.flower?.painted) return 'hydrangea';
  const k = String(day?.key || '');
  let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return FLOWER_TYPES[h % FLOWER_TYPES.length].id;
}

export const STAT_KEYS = [
  { key: 'fullness', label: '飽足感', icon: 'st_fullness', color: '#F9C9A4' },
  { key: 'energy', label: '精神', icon: 'st_fatigue', color: '#E3CCF5' },
  { key: 'health', label: '健康度', icon: 'st_health', color: '#D3F2C9' },
  { key: 'mood', label: '心情', icon: 'st_mood', color: '#FBE08E' },
  { key: 'intimacy', label: '親密度', icon: 'st_intimacy', color: '#F8AFA9' },
];

export const FULLNESS_DROP_PER_HOUR = 2;   // Unity used 10/hr, which empties in 7h; 2/hr ≈ 1 meal a day
export const HUNGRY_BELOW = 60;
export const FULL_AT = 90;            // at or above this it is too full to eat more than a nibble

// Feeding can happen any time. Every meal raises affection (more for the first few of the day);
// a full creature takes one small bite and stops.
export function feedOutcome(stats, feedsToday = 0) {
  const full = stats.fullness >= FULL_AT;
  if (full) return { full, bites: 1, fullness: 5, intimacy: 1, mood: 1, health: 0 };
  const fresh = feedsToday < 3;
  return { full, bites: 3, fullness: 40, intimacy: fresh ? 3 : 1, mood: fresh ? 3 : 1, health: 3 };
}

export function newSave() {
  return {
    version: SAVE_VERSION,
    createdAt: Date.now(),
    onboarded: false,
    pet: { name: '', body: 0, belly: 0, blush: 0 },
    stats: { fullness: 66, energy: 80, health: 90, mood: 70, intimacy: 20, updatedAt: Date.now() },
    bond: 0,         // lifetime affection -> level
    seenLevel: 1,    // last level-up shown
    days: {},        // 'YYYY-MM-DD' -> Day
    // The arranged flower wall. x / y: centre as a fraction of the wall, s: width as a fraction of the wall, r: degrees.
    // Array order is stacking order (last = front).
    wall: { items: [] },   // [{ id, key, x, y, s, r }]
    settings: {
      bgm: 0.35, sfx: 0.8,
      reminder: false, reminderTime: '21:30',
      aiConsent: null,          // null = not asked, true = send to AI, false = offline summary only
    },
  };
}

export function newDay(key) {
  return { key, murmurs: [], finished: false, summary: '', message: '', mood: '', flower: null, fedAt: null };
}

// ---- dates
const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const timeLabel = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const headerDate = (d = new Date()) => `${d.getMonth() + 1}/${d.getDate()} ${WEEK[d.getDay()]}`;
export const shortDate = k => { const d = parseKey(k); return `${d.getMonth() + 1}/${d.getDate()}`; };

// ---- stats over time
// Run on every start and once a minute while the app is open. Simulated hour by hour so a long
// absence goes through nights and days properly.
//  飽足感 fullness  -2/h always (≈ one meal a day keeps it above "hungry")
//  精神   energy    -2.5/h awake (07–23), +10/h while it sleeps at night
//  心情   mood      hungry -1.5/h, starving (<25) -3/h, exhausted (<20) -1/h, otherwise drifts back to 70 (floor 15)
//  健康度 health    starving (<20) -1.5/h (floor 20), fed (>50) +0.5/h
//  親密度 intimacy  only fades when you stay away: -2 a day after the first two days
export const ENERGY_LOW = 25;
export function decayStats(stats, now = Date.now()) {
  const from = stats.updatedAt || now;
  let hours = Math.max(0, (now - from) / 3600000);
  if (hours < 1 / 120) return stats;
  hours = Math.min(hours, 24 * 30);
  const c = v => Math.max(0, Math.min(100, v));
  const s = { ...stats };
  let t = from, left = hours;
  while (left > 0) {
    const h = Math.min(1, left);
    const hour = new Date(t).getHours();
    const night = hour >= 23 || hour < 7;
    s.fullness = c(s.fullness - FULLNESS_DROP_PER_HOUR * h);
    s.energy = c(s.energy + (night ? 10 : -2.5) * h);
    let dm = 0;
    if (s.fullness < 25) dm -= 3; else if (s.fullness < HUNGRY_BELOW) dm -= 1.5;
    if (s.energy < 20) dm -= 1;
    if (dm === 0) dm = Math.sign(70 - s.mood) * Math.min(1, Math.abs(70 - s.mood));
    s.mood = Math.max(Math.min(s.mood, 15), c(s.mood + dm * h));   // a cozy app: never below 15 by neglect alone
    if (s.fullness < 20) s.health = Math.max(Math.min(s.health, 20), c(s.health - 1.5 * h)); else if (s.fullness > 50) s.health = c(s.health + 0.5 * h);
    t += h * 3600000; left -= h;
  }
  if (hours > 48) s.intimacy = c(s.intimacy - (hours - 48) / 24 * 2);
  s.updatedAt = now;
  return s;
}

// ---- affection and levels
// 親密度 (0–100) is how close it feels right now; every point earned also goes into `bond`, which
// never goes down and sets the level. Petting and tapping count for at most PET_CAP a day.
export const LEVELS = [0, 8, 20, 35, 55, 80, 110, 145, 185, 230];   // bond needed for Lv.1 … Lv.10
export const PET_CAP = 4;
export const levelOf = bond => { let l = 1; LEVELS.forEach((need, i) => { if (bond >= need) l = i + 1; }); return l; };
export function levelProgress(bond = 0) {
  const lv = levelOf(bond), cur = LEVELS[lv - 1], next = LEVELS[lv];
  return { lv, max: next === undefined, into: bond - cur, need: next === undefined ? 0 : next - cur, pct: next === undefined ? 1 : (bond - cur) / (next - cur) };
}
// add affection to a save (mutates); source 'pet' is capped per day
export function addAffection(s, n, source) {
  if (source === 'pet') {
    const k = dayKey();
    s.petToday = s.petToday?.day === k ? s.petToday : { day: k, n: 0 };
    n = Math.max(0, Math.min(n, PET_CAP - s.petToday.n));
    s.petToday.n += n;
  }
  if (n <= 0) return 0;
  s.stats.intimacy = Math.min(100, s.stats.intimacy + n);
  s.bond = (s.bond || 0) + n;
  return n;
}

// ---- today's tasks (the letter on the home screen)
export function todayTasks(save) {
  const day = save.days[dayKey()] || newDay(dayKey());
  return [
    { id: 'murmur', title: '跟我說說今天', desc: '寫下幾句碎碎念，晚上我幫你整理成日記。', done: day.finished, go: 'murmur' },
    { id: 'feed', title: '今天一起吃點東西吧！', desc: '肚子有點空空的……畫一份食物給我好嗎？', done: !!day.fedAt || save.stats.fullness >= HUNGRY_BELOW, go: 'feed' },
    { id: 'paint', title: '幫今天的花上色', desc: day.finished ? '今天的心情長成一朵花了，幫它塗上顏色吧！' : '先完成今天的碎碎念，花才會長出來喔。', done: !!(day.flower && day.flower.painted), go: 'paint', locked: !day.finished },
    { id: 'pet', title: '摸摸牠三次', desc: '輕輕摸摸頭頂，牠會開心到冒出小愛心。', done: (day.pets || 0) >= 3, go: null },
    { id: 'tap', title: '戳戳牠五下', desc: '點一點牠，看看會有什麼反應。', done: (day.taps || 0) >= 5, go: null },
    { id: 'wall', title: '去花牆看看', desc: '看看你的花朵們都長得怎麼樣。', done: !!day.wallVisited, go: 'wall' },
  ];
}
