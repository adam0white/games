// A daily try is spent on its first segment. Only an unfinished blue turn can be resumed.
import { apply, clone, legal, target } from './sim.js';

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

// Reconstruct the entire scoring turn or leave the setup untouched.
export function resultBoard(puzzle, record) {
  const board = clone(puzzle.state);
  if (!record.solved || !Array.isArray(record.path)) return board;
  for (const edge of record.path) {
    if (!Array.isArray(edge) || edge.length !== 2 || edge[0] !== board.ball || board.turn !== 0) return clone(puzzle.state);
    const d = legal(board).find(d => target(board, d) === edge[1]);
    if (d === undefined) return clone(puzzle.state);
    apply(board, d);
  }
  return board.winner === 0 && board.how === 'goal' ? board : clone(puzzle.state);
}

// Keep the board's record separate from menu/settings saves. Re-read even when storage events
// haven't arrived. One write replaces the previous prefix with a rebound, a miss or a goal.
export function dailyTurn(puzzle, read, write, { now = utcDay, memory, locked = true } = {}) {
  const day = now(), date = puzzle.date;
  const get = disk => disk?.daily?.[date] ?? { used: 0, solved: false };
  const disk = read();
  let saved = get(disk);
  // With storage disabled Menu and Daily still share this page's progress.
  let record = { solved: false, ...(!disk && memory ? memory : saved) };
  const resumed = locked ? replay(puzzle, record, day) : null;
  if (!resumed && 'chain' in record) {
    delete record.chain;
    if (write(disk, record)) saved = record;
  }
  return {
    resumed,
    get record() { return record; },
    step(d, readCurrent = read, persist = write, canResume = locked) {
      const disk = readCurrent(), current = get(disk);
      if (!Number.isInteger(record.used) || record.used < 0 || record.used > 3 || record.solved !== false) return null;
      if (now() !== day || JSON.stringify(current) !== JSON.stringify(saved)) return null;
      const board = record.chain ? replay(puzzle, record, date) : clone(puzzle.state);
      if (!board || !legal(board).includes(d)) return null;
      const used = record.used + (record.chain ? 0 : 1);
      if (used > 3) return null;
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
      if (!canResume || date !== day) delete persisted.chain;
      const written = persist(disk, persisted);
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
          return new Promise(release => resolve({ active: true, release() { this.active = false; release(); return held; } }));
        });
        held.catch(reject);
      });
    }
  } catch { /* try messaging below */ }
  return channelSeat(name);
}

// Without Web Locks this is advisory only. A late reply can leave two active
// pages, so neither page may persist or resume an unfinished chain.
async function channelSeat(name) {
  let channel;
  try { channel = new BroadcastChannel(name); }
  catch { return { active: true, release() { this.active = false; } }; } // Storage and messaging may both be disabled.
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
  return { get active() { return !taken; }, release() { taken = true; channel.close(); } };
}
