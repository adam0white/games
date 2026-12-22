// The day lock protects play. This shorter lock protects the whole shared save.
import { readJson, writeJson } from '../../kit/save.js';
import { homeResult } from '../../kit/home.js';
import { RUNGS, levelOfRung } from './sim.js';
import { dailyTurn } from './rebound.js';

const KEY = 'pitch:v1';
export const readSave = () => readJson(KEY);
export const defaults = { played: 0, level: 0, lossStreak: 0, wins: 0, sound: true, daily: {}, name: '' };
const homeWins = () => Number(readJson('hub:results')?.pitch?.wins) || 0;

function updatePitch(change) {
  function run(locked) {
    const disk = readSave();
    const data = disk ?? { ...defaults, daily: {} };
    function write(fields) {
      if (!writeJson(KEY, { ...data, ...fields })) return false;
      Object.assign(data, fields);
      return true;
    }
    // The goal and its target win count commit together. If clearing the target
    // fails after homeResult succeeds, the count tells a reload to skip the win.
    function credit(day) {
      if (homeWins() < day.pendingCredit && !homeResult('pitch', 'won')) return false;
      delete day.pendingCredit;
      write({ daily: data.daily });
      return true;
    }
    const pending = Object.values(data.daily ?? {})
      .filter(day => day?.solved === true && Number.isSafeInteger(day.pendingCredit))
      .sort((a, b) => a.pendingCredit - b.pendingCredit);
    const lastTarget = pending.at(-1)?.pendingCredit ?? 0;
    const recovered = pending.every(credit);
    function saveDay(date, record) {
      const win = record.solved && !data.daily?.[date]?.solved;
      const day = win ? { ...record, pendingCredit: Math.max(homeWins(), lastTarget) + 1 } : record;
      if (!write({ daily: { ...data.daily, [date]: day } })) return false;
      if (win && recovered) credit(day);
      return true;
    }
    return change?.({ disk, write, saveDay, locked });
  }
  let locks;
  try { locks = navigator.locks; } catch { /* storage denied */ }
  if (!locks) return run(false);
  let entered = false;
  return locks.request(KEY, () => { entered = true; return run(true); }).catch(error => {
    if (entered) throw error;
    return run(false);
  });
}

export const retryCredit = () => updatePitch();
export const setting = (key, value) => updatePitch(({ write }) => write({ [key]: value }));

// Serialize other Pitch results with pending daily credits, too.
export const report = outcome => updatePitch(() => homeResult('pitch', outcome));

export function match(won, level, done) {
  return updatePitch(({ disk, write }) => {
    const streak = won ? 0 : (disk?.lossStreak ?? 0) + 1;
    const rung = won ? Math.min(RUNGS - 1, level + 1) : Math.max(0, level - Number(streak >= 2));
    const fields = {
      played: (disk?.played ?? 0) + 1, wins: (disk?.wins ?? 0) + Number(won),
      level: levelOfRung(rung), lossStreak: streak >= 2 ? 0 : streak,
    };
    write(fields);
    done?.(fields, rung);
  });
}

export function openDaily(puzzle, owner, options) {
  const run = action => updatePitch(({ disk, saveDay, locked }) =>
    action(() => disk, (_, record) => owner?.active && saveDay(puzzle.date, record), locked));
  return run((read, write, locked) => {
    const turn = dailyTurn(puzzle, read, write, { ...options, locked });
    return {
      resumed: turn.resumed,
      get record() { return turn.record; },
      step: d => run((read, write, locked) => owner?.active ? turn.step(d, read, write, locked) : null),
    };
  });
}
