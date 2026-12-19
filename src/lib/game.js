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

// ---- stats decay since the last visit
export function decayStats(stats, now = Date.now()) {
  const hours = Math.max(0, (now - (stats.updatedAt || now)) / 3600000);
  if (hours < 0.01) return stats;
  const clamp = v => Math.max(0, Math.min(100, v));
  return {
    ...stats,
    fullness: clamp(stats.fullness - hours * FULLNESS_DROP_PER_HOUR),
    energy: clamp(stats.energy + hours * 1.5),
    updatedAt: now,
  };
}

// ---- today's tasks (the letter on the home screen)
export function todayTasks(save) {
  const day = save.days[dayKey()] || newDay(dayKey());
  return [
    { id: 'murmur', title: '跟我說說今天', desc: '寫下幾句碎碎念，晚上我幫你整理成日記。', done: day.finished, go: 'murmur' },
    { id: 'feed', title: '今天一起吃點東西吧！', desc: '肚子有點空空的……畫一份食物給我好嗎？', done: !!day.fedAt || save.stats.fullness >= HUNGRY_BELOW, go: 'feed' },
    { id: 'paint', title: '幫今天的花上色', desc: day.finished ? '今天的心情長成一朵花了，幫它塗上顏色吧！' : '先完成今天的碎碎念，花才會長出來喔。', done: !!(day.flower && day.flower.painted), go: 'paint', locked: !day.finished },
  ];
}
