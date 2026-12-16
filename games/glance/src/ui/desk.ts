/**
 * What the desk shows while a night runs: three small tiles, the radio, and the people to call. Pure markup from the
 * game's state, so a test can read it. It shows only what reached the desk.
 */

import { CAST } from '../sim/cast.ts';
import {
  clock,
  type GameState,
  type Gauge,
  INN_CALLS,
  type Job,
  keeperAsleep,
  keeperOf,
  planOf,
  type Report,
  type Said,
  walkMinutes,
  watchFrom,
} from '../sim/dam.ts';
import { type KeeperId, NAMES } from '../sim/keepers.ts';
import { LIP, TURNS } from '../sim/water.ts';

export const esc = (x: string) =>
  x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export const readerName = (r: Report): string => (r.who === 'nerys' ? 'Nerys' : NAMES[r.who]);

/** A figure as the desk writes it. */
export function printed(r: Report | null, g: Gauge): string {
  if (!r) return '—';
  if (g === 'level') return r.value.toFixed(1);
  if (g === 'weir') return r.value.toFixed(2);
  if (g === 'gate') return `${r.value} of ${TURNS}`;
  return r.value >= 6 ? 'square' : r.value === 5 ? 'lane' : `step ${r.value}`;
}

/** The three tiles. Each one has a name, a figure, and who read it when. Nothing else fits on a phone. */
export function tiles(s: GameState, pressed: Gauge | null): string {
  const shown: { id: Gauge; label: string }[] = [
    { id: 'level', label: 'Level' },
    { id: 'gate', label: 'Gate' },
  ];
  if (planOf(s).inn) shown.push({ id: 'bridge', label: 'River' });
  return shown
    .map(({ id, label }) => {
      const r = s.board[id];
      const high = r && ((id === 'level' && r.value >= LIP) || (id === 'bridge' && r.value >= 4));
      return `<button class="gauge${r ? '' : ' unread'}${high ? ' high' : ''}" data-g="${id}" aria-pressed="${pressed === id}" style="--fade:${r && id !== 'gate' ? Math.max(0.55, 1 - (s.minute - r.at) / 240).toFixed(2) : r ? 1 : 0.6}"><span class="lab">${label}</span> <span class="num">${printed(r, id)}</span> <span class="by">${r ? `${readerName(r)} ${clock(r.wrote)}` : 'not read'}</span></button>`;
    })
    .join('');
}

const BUSY: Record<Job, string> = {
  level: 'reading the level',
  weir: 'at the weir',
  gate: 'at the wheel',
  stove: 'by the stove',
  nap: 'asleep, as you asked',
  clear: 'clearing the screen',
};
const READY: Partial<Record<Job, number>> = { level: 3, weir: 3 };

/** A few words on what he is doing, from what the desk knows: what he agreed to, and whether he answers. */
export function doing(s: GameState, id: KeeperId): string {
  const k = keeperOf(s, id);
  const napping = k.job?.job === 'nap';
  if (s.radioOut) return 'no radio';
  if (keeperAsleep(s, id) && !napping) return 'not answering';
  if (k.pending) return 'called';
  const j = k.job;
  if (!j) return 'in the hut';
  const settle = READY[j.job];
  if (settle === undefined) return BUSY[j.job];
  // What the desk expects. It cannot know that he only copies a figure from the book.
  const there = walkMinutes(j.from, j.job === 'weir' ? 'weir' : 'staff');
  const back = j.startedAt + there + settle;
  return back > s.minute ? `${BUSY[j.job]}, back ${clock(back)}` : BUSY[j.job];
}

export function innDoing(s: GameState): string {
  if (s.nerys.ringing !== null) return 'at the steps';
  // The desk learns that the phone is off the hook only by ringing it.
  if (s.nerys.phoneOff && s.nerys.calls > 0) return 'phone off the hook';
  if (s.nerys.calls > INN_CALLS) return 'gone to bed';
  return 'at the inn';
}

export function people(s: GameState, open: string | null): string {
  const chip = (attr: string, id: string, name: string, words: string, quiet: boolean) =>
    `<button class="chip${quiet ? ' quiet' : ''}" ${attr} aria-pressed="${open === id}"><b>${name}</b> <span>${esc(words)}</span></button>`;
  const keepers = planOf(s).keepers.map((id) => {
    const words = doing(s, id);
    return chip(`data-k="${id}"`, id, NAMES[id], words, words === 'not answering');
  });
  const inn = innDoing(s);
  if (planOf(s).inn)
    keepers.push(chip('data-inn="1"', 'inn', 'Nerys', inn, inn !== 'at the inn' && inn !== 'at the steps'));
  return keepers.join('');
}

/** The tree on the screen, with what clearing it costs. Shown on the desk itself, because nothing else will fix it. */
export function treeRow(s: GameState): string {
  if (!s.treeKnown || !s.water.blocked || s.phase !== 'watch') return '';
  const at = planOf(s).keepers.find((id) => keeperOf(s, id).job?.job === 'clear');
  if (at) return `<p class="tree-row">${NAMES[at]} is clearing the tree off the screen.</p>`;
  return `<div class="tree-row"><p>A tree blocks the screen. Less than half the water gets through the gate. Clearing it takes one man about 25 minutes.</p><div>${planOf(
    s,
  )
    .keepers.map((id) => `<button data-clear="${id}">Send ${NAMES[id]}</button>`)
    .join('')}</div></div>`;
}

/** Tonight's radio log, oldest first. A line never stands above an earlier one. */
export const feedLines = (s: GameState): Said[] =>
  s.said.filter((x) => x.at >= watchFrom(s.night) - 1 && x.at <= s.minute);

export function speaker(x: Said): string {
  if (x.who === 'narrator') return '';
  if (x.who === 'radio') return '';
  if (x.who === 'morgan') return 'Morgan';
  return CAST[x.who].name;
}
