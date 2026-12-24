// Offline is synchronous. Charge this thread for CPU work, excluding time
// the host runs other jobs (Game checks 50981282704). Use fresh companies
// and the median so one cold compilation cannot decide the result.
export function measureWatch(prepare, clock = process) {
  const cpu = [], wall = [];
  for (let i = 0; i < 3; i++) {
    const run = prepare();
    const at = clock.hrtime.bigint(), start = clock.threadCpuUsage();
    run();
    const { user, system } = clock.threadCpuUsage(start);
    cpu.push((user + system) / 1000);
    wall.push(Number(clock.hrtime.bigint() - at) / 1e6);
  }
  return { cpu, wall, median: cpu.toSorted((a, b) => a - b)[1] };
}

// The same fixed work on every machine: numbers, powers, objects and small arrays, as in the offline forecast, and none
// of the game's code, so a slower game cannot raise its own limit.
function reference() {
  let sum = 0;
  for (let i = 1; i <= 60000; i++) {
    const s = { a: i, b: i * 1.07, list: [i, i + 1, i + 2, i + 3] };
    const copy = { ...s, b: Math.pow(s.b, .73) };
    for (const v of copy.list) sum += Math.log1p(v) * copy.b;
    sum += Object.keys(copy).length + copy.list.map(v => v * 2).filter(v => v % 3).length;
  }
  return sum;
}
// REFERENCE_MS is that work's median CPU time on the machine the 200 ms limit was set on (Mac mini, Node 26.12).
// A hosted runner needed 2.1 times the CPU for the watch and for the rest of the Fox checks alike (Game checks
// 51615058329: 247 ms against 116 ms). The limit grows with a slower machine, at most three times, and never shrinks.
export const REFERENCE_MS = 4.63;
export function machineScale(clock = process) {
  const cpu = [];
  for (let i = 0; i < 9; i++) {
    const start = clock.threadCpuUsage();
    reference();
    const { user, system } = clock.threadCpuUsage(start);
    cpu.push((user + system) / 1000);
  }
  return scaleOf(cpu.toSorted((a, b) => a - b)[4]);
}
export const scaleOf = ms => Math.min(3, Math.max(1, ms / REFERENCE_MS));
