import type { Sport } from '../games/events';
import type { Game } from '../../../server/rink.mjs';
export const games = {
  hockey: 'Frost Hockey',
  rush: 'Star Rush',
  Bowling: 'Bowling',
  Archery: 'Archery',
  Skiing: 'Skiing',
};
export const targets = { hockey: 3, rush: 65, Bowling: 55, Archery: 85, Skiing: 450 };
type Event = Game | Sport;
export function festival(date = new Date()) {
  return date >= new Date(2026, 11, 31) && date < new Date(2027, 0, 5);
}
type RecordBook = Partial<Record<Event, number>>;
const fallback: RecordBook = {};
const key = 'nest_northstar_personal_v1';
export function book() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    if (saved && typeof saved === 'object') {
      for (const id of Object.keys(games) as Event[]) {
        if (Number.isFinite(saved[id]) && saved[id] > (fallback[id] || 0)) fallback[id] = saved[id];
      }
    }
  } catch {}
  const has = (id: Event) => (fallback[id] || 0) >= targets[id];
  const count = (Object.keys(games) as Event[]).filter(has).length;
  return { has, count, best: (id: Event) => fallback[id] || 0 };
}
export function record(id: Event, score: number) {
  const previous = book();
  if (score <= previous.best(id)) return '';
  const medal = !previous.has(id) && score >= targets[id];
  fallback[id] = score;
  try {
    localStorage.setItem(key, JSON.stringify(fallback));
  } catch {}
  if (!medal) return 'Personal best';
  return previous.count === 2
    ? 'Gold crown unlocked!'
    : previous.count === 4
      ? 'Cup complete!'
      : 'Cup star earned!';
}

// Each date is local to the player. Progress in the five sports carries on
// after the festival. The extra timber is paid once per day on this device.
const schedule = [
  ['hockey', 1, 'Score a goal in Frost Hockey'],
  ['rush', 40, 'Get 40 points in Star Rush'],
  ['Skiing', 250, 'Ski 250 m in one run'],
  ['Archery', 40, 'Score 40 points in Archery'],
  ['Bowling', 35, 'Bowl a 35-point game'],
] as const;
const paid = new Set<string>();
export function daily(date = new Date()) {
  if (!festival(date)) return;
  const day = date.getMonth() === 11 ? 0 : date.getDate();
  const [id, target, label] = schedule[day];
  const key = 'nest_2027_bonus_' + day;
  try {
    if (localStorage.getItem(key) === 'yes') paid.add(key);
  } catch {}
  return { id, target, label, done: paid.has(key), key };
}
export function dailyReward(id: Event, score: number, date = new Date()) {
  const task = daily(date);
  if (!task || task.done || task.id !== id || score < task.target) return 0;
  paid.add(task.key);
  try {
    localStorage.setItem(task.key, 'yes');
  } catch {}
  return 7;
}
