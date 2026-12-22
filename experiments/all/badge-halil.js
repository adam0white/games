// Halil keeps only taps. Replay the h2 decisions that affect which taps come next,
// following games/murmur/src/campaign/halil/{rules,view,save}.ts. The room cannot
// import the game's TypeScript. scripts/badge-halil.test.mjs checks against decode().
// Each day lists [thread, gap, alone, separate page when automatic].
const days = [
  [['table', 1, 1], ['plain', 1, 1], ['door', 2, 1], ['table', 1, 1], ['call', 2, 1]],
  [['table', 1, 1], ['plain', 2, 1], ['door', 1, 1], ['walk', 2, 1], ['call', 1, 1]],
  [['table', 1, 1, true], ['walk', 2, 1], ['door', 2, 2, true], ['plain', 1, 1], ['call', 2, 2, true]],
  [['table', 1, 2], ['call', 2, 2], ['door', 1, 1], ['table', 2, 2, true], ['walk', 2, 2]],
  [['table', 1, 2], ['plain', 2, 1], ['walk', 2, 2], ['door', 1, 2], ['call', 2, 2, true]],
];

export function halilEnded(save) {
  if (save?.format !== 'murmur-halil/1' || save.rules !== 'h2' || !Array.isArray(save.inputs)) return false;
  let index = 0, trust = 4, steady = false;
  const tap = () => save.inputs[index++];
  const stage = { table: 0, plain: 0, door: 0, call: 0, walk: 0 };
  for (const [day, cards] of days.entries()) {
    if (tap() !== 'go') return false; // open
    let words = 5 - day, insisted = false, wentWell = false, grouped = false;
    for (const [thread, gap, alone, whole] of cards) {
      const level = stage[thread];
      const ready = level > alone || (level === alone && steady);
      const late = day >= 2 && !(day === 2 && thread === 'walk'); // the clinic always asks
      const auto = late && (!words || ready);
      const choice = auto ? 'quiet' : tap();
      // Consecutive automatic cards share one page unless marked whole.
      if ((!auto || whole || !grouped) && tap() !== 'go') return false;
      grouped = auto && !whole;

      let success;
      if (choice === 'quiet') {
        success = ready;
        if (ready) stage[thread] = Math.min(3, level + 1);
        else if (late && words && level === 1) stage[thread] = 2;
      } else {
        if (!words || level === 3) return false;
        words--;
        if (choice === 'say' || choice === 'say2') {
          success = gap === 1 || trust > 6 || level > 0;
          if (success) stage[thread] = 1;
        } else if (!insisted && (choice === 'insist' || choice === 'insist2')) {
          insisted = true;
          trust = Math.max(2, trust - 2);
          success = false; // insisting gets the task done but never raises trust
        } else return false;
      }
      if (success && !wentWell) {
        trust = Math.min(10, trust + 1);
        wentWell = true;
      }
      if (thread === 'table') steady = success || choice === 'insist' || choice === 'insist2';
    }
    if (tap() !== 'go') return false; // evening
  }
  if (tap() !== 'go') return false; // Eid
  let used = false;
  for (const thread of ['walk', 'table', 'door', 'plain', 'call']) {
    const own = stage[thread] === 3 || (stage[thread] === 2 && steady);
    if (!own && !used) {
      const choice = tap();
      if (choice === 'say') used = true;
      else if (choice !== 'quiet') return false;
    }
    if (tap() !== 'go') return false;
  }
  return index === save.inputs.length;
}
