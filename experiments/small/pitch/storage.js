// The day lock protects play. This shorter lock protects the whole shared save.
import { readJson, writeJson } from '../../kit/save.js';
import { homeResult } from '../../kit/home.js';
import { RUNGS, levelOfRung } from './sim.js';
import { dailyTurn } from './rebound.js';

const KEY = 'pitch:v1';
const loaded = readJson(KEY);
export const save = { played: 0, level: 0, lossStreak: 0, wins: 0, sound: true, name: '', ...loaded, daily: { ...loaded?.daily } };
let unsavedMatch;

function updatePitch(change) {
  function run(locked) {
    const disk = readJson(KEY);
    // A blocked match write leaves this tab's ladder live until a save succeeds.
    const data = { ...(disk ?? save), daily: disk?.daily ?? {}, ...unsavedMatch };
    if (unsavedMatch) for (const k of ['played', 'wins']) data[k] = Math.max(data[k], disk?.[k] ?? 0);
    function write(fields) {
      if (!writeJson(KEY, { ...data, ...fields })) return false;
      unsavedMatch = null;
      return true;
    }
    return change({ disk, data, write, locked });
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

export const setting = (key, value) => updatePitch(({ write }) => write({ [key]: value }));

export function match(won, level, done) {
  return updatePitch(({ data, write }) => {
    const streak = won ? 0 : (data.lossStreak ?? 0) + 1;
    const rung = won ? Math.min(RUNGS - 1, level + 1) : Math.max(0, level - Number(streak >= 2));
    const fields = {
      played: (data.played ?? 0) + 1, wins: (data.wins ?? 0) + Number(won),
      level: levelOfRung(rung), lossStreak: streak >= 2 ? 0 : streak,
    };
    if (!write(fields)) unsavedMatch = fields;
    done?.(fields, rung);
  });
}

export function openDaily(puzzle, owner, options) {
  const run = action => updatePitch(({ disk, write, locked }) => {
    const persist = (_, record) => owner?.active && write({ daily: { ...disk?.daily, [puzzle.date]: record } });
    return action(() => disk, persist, locked);
  });
  return run((read, write, locked) => {
    const turn = dailyTurn(puzzle, read, write, { ...options, locked });
    return {
      resumed: turn.resumed,
      get record() { return turn.record; },
      step: d => run((...args) => {
        if (!owner?.active) return null;
        const move = turn.step(d, ...args);
        if (move?.written && turn.record.solved) homeResult('pitch', 'won');
        return move;
      }),
    };
  });
}
