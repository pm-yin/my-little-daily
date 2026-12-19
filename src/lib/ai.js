// Turns a day's murmurs into { summary, message, mood }.
// The API key lives on the backend, never in the app. The backend should return JSON;
// the old "summary|||message" text reply is still understood.
import { MOOD_NAMES } from './game';

export const AI_ENDPOINT = import.meta.env.VITE_AI_ENDPOINT || 'https://unity-gpt-backend.onrender.com/chat';

function buildPrompt(murmurs, petName) {
  const lines = murmurs.map(m => `[${m.time}] ${m.text}`).join('\n');
  return `你是一隻叫「${petName}」的療癒小生物。這是主人今天的碎碎念紀錄：
${lines}

請只回傳 JSON，不要其他文字：
{"summary": "用第三人稱寫約 50 字的心情摘要", "message": "用小生物溫暖的語氣給主人 50 字內的回饋", "mood": "從 ${MOOD_NAMES.join('、')} 選一個最接近今天的心情"}`;
}

function parseReply(reply) {
  const text = String(reply || '').trim();
  const json = text.match(/\{[\s\S]*\}/);
  if (json) {
    try {
      const o = JSON.parse(json[0]);
      if (o.summary && o.message) return { summary: o.summary, message: o.message, mood: MOOD_NAMES.includes(o.mood) ? o.mood : guessMood(o.summary) };
    } catch { /* fall through */ }
  }
  const parts = text.split('|||');
  if (parts.length >= 2) return { summary: parts[0].trim(), message: parts[1].trim(), mood: guessMood(text) };
  return { summary: '今天順利完成了碎碎念紀錄。', message: text, mood: guessMood(text) };
}

// Small keyword guess so offline mode (and old-format replies) still get a mood.
const KEYWORDS = {
  開心: ['開心', '好吃', '快樂', '棒', '讚', '喜歡', '哈哈', '成功', '好玩'],
  疲憊: ['累', '睏', '想睡', '加班', '疲', '沒力'],
  難過: ['難過', '哭', '失望', '傷心', '孤單', '想念'],
  煩躁: ['煩', '生氣', '氣死', '討厭', '吵'],
  緊張: ['緊張', '擔心', '焦慮', '考試', '報告', '壓力'],
};
export function guessMood(text) {
  let best = '平靜', score = 0;
  for (const [mood, words] of Object.entries(KEYWORDS)) {
    const s = words.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);
    if (s > score) { best = mood; score = s; }
  }
  return best;
}

export function offlineSummary(murmurs, petName) {
  const all = murmurs.map(m => m.text).join('，');
  const mood = guessMood(all);
  const lines = {
    開心: ['主人今天心情很不錯，說起話來輕快又有精神。', '看到你開心，我也跟著開心起來了！明天也要這樣喔～'],
    平靜: ['主人今天過得平穩，把日常一點一點記了下來。', '平平淡淡的一天也很珍貴，謝謝你跟我分享。'],
    疲憊: ['主人今天似乎有點累，忙了好多事情。', '辛苦了！今天早點休息，我會在這裡陪你。'],
    難過: ['主人今天有些低落，心裡好像有點沉沉的。', '想哭也沒關係，我一直都在，抱抱你。'],
    煩躁: ['主人今天遇到了讓人煩心的事，有點不耐煩。', '深呼吸～把煩惱交給我保管，你先好好休息。'],
    緊張: ['主人今天心裡掛著一些事，有點緊張。', '你已經準備很多了，我相信你一定可以的！'],
  }[mood];
  return { summary: lines[0], message: `${lines[1]}（${petName}）`, mood, offline: true };
}

export async function summarizeDay(murmurs, petName, { useAI }) {
  if (!useAI) return offlineSummary(murmurs, petName);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000);   // free hosting can take ~1 min to wake up
  try {
    const res = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: buildPrompt(murmurs, petName) }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    return parseReply(data.reply ?? data.message ?? data);
  } finally {
    clearTimeout(timer);
  }
}
