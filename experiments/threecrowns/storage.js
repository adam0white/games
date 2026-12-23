import { LEVELS, N, TURNS, replay } from './sim.js';
import { puzzles } from './puzzles.js';

export const books = ['stars', 'solved', 'tries', 'ideas', 'taught', 'met'];
export const slots = ['current', 'dailyRun', 'puzzleRun', 'won', 'lastRun', 'lost'];
const whole = n => Number.isInteger(n) && n > 0 && n < 0x7fffffff ? n : 0;
const validDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

// Never pass arbitrary rule overrides into start's deal loop. Keep only page data.
function slot(run, key) {
  const { level, seed, over } = run?.setup || {};
  if (run?.v !== 1 || !Number.isInteger(level) || !LEVELS[level] || over !== undefined ||
      !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !Array.isArray(run.moves) || run.moves.length > TURNS) return null;
  const { day, puzzle } = run;
  const p = puzzles.find(q => q.id === puzzle);
  if (day && (!validDay(day) || puzzle) || puzzle && (!p || p.setup.level !== level || p.setup.seed !== seed)) return null;
  if (key === 'dailyRun' && !day || key === 'puzzleRun' && !p || key === 'current' && p || key === 'lost' && (day || p)) return null;
  const moves = [];
  for (const m of run.moves) {
    if (!Array.isArray(m?.line) || m.line.length > N || !m.line.every(c => Number.isInteger(c) && c >= 0 && c < N) ||
        !['', 'stop', 'theirs', 'mend', 'promise'].includes(m.reply)) return null;
    moves.push({ line: m.line, reply: m.reply });
  }
  if (p && JSON.stringify(moves.slice(0, p.moves.length)) !== JSON.stringify(p.moves)) return null;
  const people = list => Array.isArray(list) ? [...new Set(list.filter(k => typeof k === 'string' && /^(home[0-8]|hall[0-2])$/.test(k)))] : [];
  const met = people(run.met), doubt = people(run.doubt).filter(k => met.includes(k));
  return { v: 1, setup: { level, seed }, moves, met, doubt, ...(day && { day }), ...(p && { puzzle }), ...(run.back === 1 && { back: 1 }) };
}

export function tidy(raw, prefs, defaults) {
  const d = raw?.v === 1 ? raw : {};
  const clean = { v: 1, unlocked: Math.min(whole(d.unlocked), LEVELS.length), ...defaults };
  for (const [key, values] of Object.entries(prefs)) if (values.includes(d[key])) clean[key] = d[key];
  for (const key of books) {
    const items = d[key] && typeof d[key] === 'object' ? Object.entries(d[key]) : [];
    clean[key] = Object.fromEntries(items.filter(([k, n]) => /^[a-zA-Z0-9-]{1,32}$/.test(k) && whole(n) && (key !== 'stars' || n <= 7)));
  }
  for (const key of slots) clean[key] = slot(d[key], key);
  if (clean.current?.day) { clean.dailyRun ||= clean.current; clean.current = null; }
  if (slots.slice(0, 3).includes(d.at)) clean.at = d.at;
  return clean;
}

export function restore(run, expected = '') {
  const s = replay(run);
  if (s.out !== expected) throw Error('Unexpected supper result');
  return s;
}
