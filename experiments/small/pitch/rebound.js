// A daily try is spent on its first segment. Only an unfinished blue turn can be resumed.
import { apply, clone, legal } from './sim.js';

export const utcDay = () => new Date().toISOString().slice(0, 10);

export function replay(puzzle, record, day = utcDay()) {
  const c = record?.chain;
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 3 ||
      puzzle.date !== day || c.day !== day || record.solved !== false ||
      !Number.isInteger(c.try) || c.try < 1 || c.try > 3 || c.try !== record.used ||
      !Array.isArray(c.dirs) || !c.dirs.length || c.dirs.length > puzzle.state.g.n * 4) return null;
  // At most eight incident edges per point, each edge used once and counted at both ends.
  const board = clone(puzzle.state);
  for (const d of c.dirs) {
    if (!legal(board).includes(d)) return null;
    apply(board, d);
    if (board.winner >= 0 || board.turn !== 0) return null;
  }
  return board;
}

// Keep the board's record separate from menu/settings saves. Re-read even when storage events
// haven't arrived. One write replaces the previous prefix with a rebound, a miss or a goal.
export function dailyTurn(puzzle, read, write, { now = utcDay, memory } = {}) {
  const day = now(), date = puzzle.date;
  const get = disk => disk?.daily?.[date] ?? { used: 0, solved: false };
  const disk = read();
  let saved = get(disk);
  // With storage disabled Menu and Daily still share this page's progress.
  let record = { ...(!disk && memory ? memory : saved) };
  const resumed = replay(puzzle, record, day);
  if (!resumed && 'chain' in record) {
    delete record.chain;
    if (write(disk, record)) saved = record;
  }
  return {
    resumed,
    get record() { return record; },
    step(d) {
      const disk = read(), current = get(disk);
      if (now() !== day || JSON.stringify(current) !== JSON.stringify(saved) || record.solved) return null;
      const board = record.chain ? replay(puzzle, record, date) : clone(puzzle.state);
      if (!board || !legal(board).includes(d)) return null;
      const used = record.used + (record.chain ? 0 : 1);
      if (!Number.isInteger(used) || used < 1 || used > 3) return null;
      apply(board, d);
      const next = { ...record, used };
      delete next.chain;
      if (board.winner === 0 && board.how === 'goal') {
        next.solved = true;
        next.path = board.log.slice(puzzle.state.log.length).map(([from, to]) => [from, to]);
      } else if (board.winner < 0 && board.turn === 0) {
        next.chain = { day: date, try: used, dirs: [...(record.chain?.dirs ?? []), d] };
      }
      // A date override is a test board. Never resume one outside its UTC day.
      const persisted = { ...next };
      if (date !== day) delete persisted.chain;
      const written = write(disk, persisted);
      if (!written && disk) return { retry: true };
      if (written) saved = persisted;
      record = next;
      return { board, written };
    },
  };
}

// Hold the seat through pause. A reload or leaving Daily releases it, without a saved tab id.
export async function dailySeat(date, browser = navigator) {
  const name = 'Paper Pitch ' + date;
  try {
    const locks = browser.locks; // even this getter can throw when storage is blocked
    if (locks) {
      return await new Promise((resolve, reject) => {
        const held = locks.request(name, { ifAvailable: true }, lock => {
          if (!lock) return resolve(null);
          return new Promise(release => resolve({ active: true, release() { release(); return held; } }));
        });
        held.catch(reject);
      });
    }
  } catch { /* try messaging below */ }
  return channelSeat(name);
}

// Older browsers without Web Locks. An incumbent answers newcomers; simultaneous
// entrants break ties by id. The disk comparison in step still guards delayed messages.
async function channelSeat(name) {
  let channel;
  try { channel = new BroadcastChannel(name); }
  catch { return { active: true, release() {} }; } // Storage and messaging may both be disabled.
  const id = Math.random();
  let owner = false, taken = false;
  channel.onmessage = ({ data }) => {
    if (data.taken === id || (!owner && data.ask < id)) taken = true;
    if (data.ask && (owner || id < data.ask)) channel.postMessage({ taken: data.ask });
  };
  channel.postMessage({ ask: id });
  await new Promise(resolve => setTimeout(resolve, 100));
  if (taken) { channel.close(); return null; }
  owner = true;
  // A suspended owner may answer late. Disable input as soon as that reply arrives.
  return { get active() { return !taken; }, release() { channel.close(); } };
}
