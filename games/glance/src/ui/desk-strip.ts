import { clock, type GameState } from '../sim/dam.ts';
import { TURNS } from '../sim/water.ts';

/** How many level readings the strip keeps in view. */
const KEPT = 3;

/**
 * The gate setting and the last three level readings, as they were reported: the figures a player otherwise writes
 * down by hand. It shows only reports that reached the desk, with the figure and the time the keeper wrote.
 * With fewer than two level readings it would only repeat the tiles, so it stays empty.
 */
export function deskStrip(s: GameState): string {
  const gate = s.board.gate;
  const levels = s.reports.filter((r) => r.gauge === 'level' && !s.held.includes(r)).slice(-KEPT);
  if (levels.length < 2) return '';
  const readings = levels.map((r) => `<span><b>${r.value.toFixed(2)}</b> ${clock(r.wrote)}</span>`).join('');
  return `<span class="strip-gate">Gate <b>${gate ? `${gate.value} / ${TURNS}` : 'not read'}</b></span><span class="strip-level">Level ${readings}</span>`;
}
