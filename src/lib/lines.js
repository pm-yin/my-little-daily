// What the creature says on its own while you're in the room: by the time of day, and by how it feels.
// Only some of these fire per tick (see Home), so it chats now and then instead of after every tap.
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
};

export function timeOf(hour) {
  if (hour >= 6 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;

// c: { hour, fullness, energy, mood, murmurCount, finished, idleMs }
export function proactiveLine(c) {
  if (c.fullness < HUNGRY_BELOW && chance(0.7)) return pick(LINES.hungry);
  if (c.energy < ENERGY_LOW && chance(0.6)) return pick(LINES.tired);
  if (c.mood < 35 && chance(0.5)) return pick(LINES.sad);
  if (c.mood >= 85 && chance(0.4)) return pick(LINES.happy);
  if (c.idleMs > 15 * 60e3 && chance(0.5)) return pick(LINES.lonely);
  if (!c.finished && c.murmurCount === 0 && c.hour >= 17 && chance(0.5)) return pick(LINES.nudge);
  if (c.finished && c.hour >= 20 && chance(0.4)) return pick(LINES.finished);
  return pick(LINES[timeOf(c.hour)]);
}
