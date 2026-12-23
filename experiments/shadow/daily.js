// Which room is the daily on a UTC day. Pure, loads in Node.
import { onDay } from '../kit/daily.js';
import { DAILY, DAILY_STEPS, DAILY_EPOCH } from './rooms.js';

export const dayIndex = day => Math.round((Date.parse(day) - Date.parse(DAILY_EPOCH)) / 86400000);
// A word for how long a room is: up to 9 moves, 10 to 12, more. About a quarter, two fifths and a third of the list.
export const level = room => (room.par <= 10 ? 'easy' : room.par <= 13 ? 'medium' : 'hard');
export function dailyText(day) {
  const list = onDay(DAILY, DAILY_STEPS, day), n = dayIndex(day);
  return list[((n % list.length) + list.length) % list.length];
}
