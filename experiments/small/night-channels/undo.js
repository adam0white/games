// Undo, one stroke at a time (NOTES.md, 2026-12-24). A mark is the garden as it was when the stroke began: soil, water,
// moisture, growth, cuts and ticks. Going back to it puts all of that back, so what follows is exactly the garden in
// which the stroke was never drawn, and its cuts, best and par stay honest. The same objects are kept: the painted
// hillside and the key ring hold on to them.
const COUNTS = ['remaining', 'ticks', 'won', 'supplied', 'drained'];
export function mark(s) { return { cells: s.cells.map(c => ({ ...c })), ...Object.fromEntries(COUNTS.map(k => [k, s[k]])) }; }
export function back(s, m) { s.cells.forEach((c, i) => Object.assign(c, m.cells[i])); for (const k of COUNTS) s[k] = m[k]; }
