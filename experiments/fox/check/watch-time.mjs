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
