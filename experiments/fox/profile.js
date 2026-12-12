// ?debug=1 adds User Timing entries to the browser trace. No player data.
const enabled = new URLSearchParams(globalThis.location?.search).get('debug') === '1';
export function mark(name) {
  if (enabled) performance.mark?.('fox:' + name);
}
export function end(name) {
  if (!enabled || !performance.measure) return;
  const label = 'fox:' + name;
  performance.measure(label, label);
  performance.clearMarks(label);
  performance.clearMeasures(label);
}
