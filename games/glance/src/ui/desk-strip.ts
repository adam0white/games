import { clock, type GameState } from '../sim/dam.ts';
import { TURNS } from '../sim/water.ts';

/** How many level readings the strip keeps in view. */
const KEPT = 3;

/**
 * The gate setting and the last three level readings, as they were reported: the figures a player otherwise writes
 * down by hand. It shows only reports that reached the desk, with the figure and the time the keeper wrote.
 * `unread` is true while the first night's opening greeting is still held back from the Level tile.
 */
export function deskStrip(s: GameState, unread = false): string {
  const gate = s.board.gate;
  const levels = unread
    ? []
    : s.reports.filter((r) => r.gauge === 'level' && !s.held.includes(r)).slice(-KEPT);
  if (!levels.length && !gate) return '';
  const readings = levels.map((r) => `<span><b>${r.value.toFixed(2)}</b> ${clock(r.wrote)}</span>`).join('');
  return `<span class="strip-gate">Gate <b>${gate ? `${gate.value} / ${TURNS}` : 'not read'}</b></span><span class="strip-level">Level ${readings || 'not read'}</span>`;
}
