// What the creature says on its own while you're in the room: by how it feels, by the time of day,
// and now and then a joke, a bit of care for you, a question, or something you wrote earlier.
// Home picks one now and then (not after every tap), so it chats rather than repeats itself.
import { HUNGRY_BELOW, ENERGY_LOW } from './game';

const LINES = {
  morning: ['早安～今天也一起開心吧', '早上的光好溫暖呢', '睡得好嗎？我睡得超香的', '今天想先寫點什麼呢？'],
  day: ['中午要好好吃飯喔', '發呆一下也很好', '今天的天氣好舒服～', '要不要伸個懶腰？'],
  evening: ['今天辛苦了', '晚餐吃了什麼呀？', '黃昏的光好漂亮', '要不要寫點今天的碎碎念？'],
  night: ['夜深了，要早點休息喔', '今天也謝謝你陪我', '嗯……差點就睡著了'],
  hungry: ['肚子好空喔……', '好想吃點東西……', '可以做點心餵我嗎？'],
  tired: ['有點想睡了……', '打哈欠～慢慢來就好', '我們今天可以安靜一點'],
  sad: ['有點悶悶的……', '抱抱我好嗎？', '今天的心情有點低喔'],
  happy: ['今天超有精神的！', '心情好好喔～', '跟你在一起最開心了'],
  lonely: ['你好久沒來找我了……', '我在這裡發呆等你喔', '有你在就好'],
  nudge: ['今天想跟我說些什麼呢？', '寫一句碎碎念給我聽吧'],
  finished: ['今天的花有開嗎？', '今天的日記我很喜歡喔', '明天也要來看我喔'],
  joke: [
    '為什麼雞蛋不敢講笑話？因為怕被打破～',
    '冰箱為什麼很安靜？因為它很冷靜。',
    '我跟花講了一個笑話，它笑到開得更大朵了！',
    '為什麼書會很累？因為它一直被翻來翻去！',
    '我今天滾了一圈，是不是變得更圓了？',
    '你知道我最怕什麼嗎？怕下雨天沒有人陪我看窗外。',
  ],
  care: [
    '你今天有喝水嗎？記得喝一杯喔',
    '坐太久了吧？起來伸個懶腰～',
    '看一下遠方吧，讓眼睛休息一下',
    '今天有好好吃飯嗎？不可以餓肚子喔',
    '如果有煩心的事，可以跟我說喔',
    '你已經很努力了，我都看在眼裡',
    '手冷嗎？要不要喝杯熱的？',
  ],
  talk: [
    '你最近有想去的地方嗎？',
    '如果可以養一隻小動物，你想養什麼？',
    '今天有聽到什麼好聽的歌嗎？',
    '下雨天你最喜歡做什麼呀？',
    '最近有看什麼好看的書或影集嗎？',
  ],
  praise: ['你今天也很棒喔', '能跟你一起待著，我好開心', '你畫的東西我都好喜歡'],
};

// lines that bring back something you wrote in your murmurs
const MEMORY = [
  [/累|睏|疲/, '你之前說有點累，今天也要好好休息喔'],
  [/難過|哭|傷心/, '你之前說有點難過，現在好一點了嗎？'],
  [/開心|好玩|棒/, '你說過的開心事，我也跟著開心！'],
  [/考試|報告|工作/, '那件事還順利嗎？我在這裡幫你加油'],
];

export function timeOf(hour) {
  if (hour >= 6 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;

// the line to pick for a pet, a tap or a hello: its own pool, so it isn't always the same words
export const PET_LINES = ['好舒服～', '嘿嘿，再摸一下', '好害羞啦～', '頭頂被摸到好幸福'];
export const HELLO_LINES = ['嗨！你回來啦～', '我等你好久了喔', '又見到你了，好開心'];

// c: { hour, fullness, energy, mood, murmurCount, finished, idleMs, murmurText }
export function proactiveLine(c) {
  // how it feels right now comes first
  if (c.fullness < HUNGRY_BELOW && chance(0.7)) return pick(LINES.hungry);
  if (c.energy < ENERGY_LOW && chance(0.6)) return pick(LINES.tired);
  if (c.mood < 35 && chance(0.5)) return pick(LINES.sad);
  if (c.mood >= 85 && chance(0.4)) return pick(LINES.happy);
  if (c.idleMs > 15 * 60e3 && chance(0.5)) return pick(LINES.lonely);
  if (!c.finished && c.murmurCount === 0 && c.hour >= 17 && chance(0.5)) return pick(LINES.nudge);
  if (c.finished && c.hour >= 20 && chance(0.4)) return pick(LINES.finished);
  // something you wrote earlier today
  if (c.murmurText) {
    for (const [re, line] of MEMORY) if (re.test(c.murmurText) && chance(0.35)) return line;
  }
  // otherwise: a bit of variety
  const r = Math.random();
  if (r < 0.24) return pick(LINES[timeOf(c.hour)]);
  if (r < 0.44) return pick(LINES.joke);
  if (r < 0.62) return pick(LINES.care);
  if (r < 0.8) return pick(LINES.talk);
  return pick(LINES.praise);
}
