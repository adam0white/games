/**
 * The one place that turns a stored amount of grain into the number a player reads. Stored grain takes off tenths
 * (a guest's loaf), so it can hold a value like 14.899999999999999.
 */
export function grainCount(sacks: number): number {
  return Math.max(0, Math.round(sacks * 10) / 10);
}

/** "1 sack", "14.9 sacks". */
export function sackWords(sacks: number): string {
  const n = grainCount(sacks);
  return `${n} ${n === 1 ? 'sack' : 'sacks'}`;
}
