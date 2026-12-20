import { levelOf } from './game';
// Wall decorations and wall themes. `need` = number of flowers (organised days) required to unlock;
// `lv` = the creature's level required instead (affection).
// ratio = height / width, s = default width as a fraction of the wall.
export const DECOS = [
  { id: 'frame', name: '木相框', ratio: 1.25, s: 0.26, need: 0 },
  { id: 'heart', name: '愛心', ratio: 0.9, s: 0.14, need: 0 },
  { id: 'star', name: '星星', ratio: 1, s: 0.13, need: 0 },
  { id: 'plant', name: '小盆栽', ratio: 1.2, s: 0.2, need: 0 },
  { id: 'pet', name: '小生物', ratio: 713 / 690, s: 0.24, need: 0 },
  { id: 'cloud', name: '雲朵', ratio: 0.6, s: 0.26, need: 1 },
  { id: 'bunting', name: '三角旗', ratio: 0.32, s: 0.7, need: 1 },
  { id: 'shelf', name: '小木架', ratio: 0.22, s: 0.46, need: 2 },
  { id: 'lights', name: '小燈串', ratio: 0.28, s: 0.75, lv: 2 },
  { id: 'hanging', name: '吊掛植物', ratio: 1.6, s: 0.2, need: 4 },
  { id: 'clock', name: '時鐘', ratio: 1, s: 0.18, lv: 3 },
  { id: 'moon', name: '月亮', ratio: 1, s: 0.17, lv: 5 },
  { id: 'window', name: '拱形小窗', ratio: 1.2, s: 0.3, lv: 7 },
];
export const DECO_MAP = Object.fromEntries(DECOS.map(d => [d.id, d]));

const WOOD_RAIL = 'linear-gradient(#d8bf9f 0, #caa983 8%, #eadbc5 8%, #e2cfb5 100%)';
export const THEMES = [
  {
    id: 'cream', name: '奶油', need: 0, rail: WOOD_RAIL,
    bg: 'radial-gradient(ellipse 55% 35% at 12% 8%, rgba(255,233,196,.75), transparent 70%), radial-gradient(ellipse 50% 30% at 92% 0%, rgba(255,244,226,.8), transparent 70%), linear-gradient(#f8efe3, #f1e4d3)',
  },
  {
    id: 'mint', name: '薄荷條紋', need: 2, rail: WOOD_RAIL,
    bg: 'linear-gradient(rgba(255,255,255,.35), transparent 60%), repeating-linear-gradient(90deg, #eaf3e6 0 6%, #deebd9 6% 12%)',
  },
  {
    id: 'dots', name: '粉色點點', lv: 4, rail: 'linear-gradient(#e6c3bb 0, #d6a89d 8%, #f4e1dc 8%, #ecd2cb 100%)',
    bg: 'radial-gradient(circle, #f2c6c0 16%, transparent 19%) 0 0 / 10% 7.5%, radial-gradient(circle, #f2c6c0 16%, transparent 19%) 5% 3.75% / 10% 7.5%, #fcece8',
  },
  {
    id: 'wood', name: '木板牆', need: 6, rail: 'linear-gradient(#b48a62 0, #9c734c 8%, #d9bb95 8%, #cfae86 100%)',
    bg: 'linear-gradient(rgba(255,240,215,.35), transparent 70%), repeating-linear-gradient(90deg, #ecd3b3 0 15.5%, #d6b58c 15.5% 16.6%)',
  },
  {
    id: 'night', name: '夜空', lv: 9, rail: 'linear-gradient(#6b5a7a 0, #5b4b6a 8%, #474f78 8%, #3e456b 100%)',
    bg: 'radial-gradient(circle, rgba(255,246,214,.9) 0.6%, transparent 1.2%) 0 0 / 23% 17%, radial-gradient(circle, rgba(255,246,214,.6) 0.5%, transparent 1%) 11% 8% / 31% 23%, linear-gradient(#323b5e, #56608c)',
  },
];
export const THEME_MAP = Object.fromEntries(THEMES.map(t => [t.id, t]));

export const flowerCount = save => Object.values(save.days).filter(d => d.finished).length;

// Is it locked for this save, and what does it still need?
export function lockInfo(item, save) {
  if (item.lv) { const lv = levelOf(save.bond || 0); return item.lv > lv ? { locked: true, label: `Lv.${item.lv}`, hint: `小生物升到 Lv.${item.lv} 解鎖` } : { locked: false }; }
  const count = flowerCount(save), need = item.need || 0;
  return need > count ? { locked: true, label: `${need} 朵`, hint: `再開 ${need - count} 朵花解鎖` } : { locked: false };
}

// Unlockables (decorations and walls) that open exactly at `count` flowers / at level `lv`.
export const unlockedAt = count => [...DECOS, ...THEMES].filter(d => !d.lv && d.need === count && count > 0);
export const unlockedAtLevel = lv => [...DECOS, ...THEMES].filter(d => d.lv === lv);

// The next thing to unlock by flowers, for the "再開 N 朵花" hint.
export function nextUnlock(count) {
  const next = [...DECOS, ...THEMES].filter(d => !d.lv && d.need > count).sort((a, b) => a.need - b.need)[0];
  return next ? { ...next, left: next.need - count } : null;
}
