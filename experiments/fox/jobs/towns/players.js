// Summary fixtures for the offline demo and tests only. The job has
// no career switch. A real game always supplies its assigned recordings.
export const examples = {
  quiet: {
    bird: { tempo: 0.145, width: 0.39 },
    call: { offset: 2 },
    street: { arrival: 4, corner: 9, spread: 3 },
    answer: { tempo: 0.97, pause: 36, tempo2: 1.03, pause2: 48 },
  },
  quick: {
    bird: { tempo: 0.31, width: 0.84 },
    call: { offset: -9 },
    street: { arrival: -17, corner: -8, spread: 14 },
    answer: { tempo: 1.1, pause: 17, tempo2: 1.13, pause2: 23 },
  },
};

// Delayed hands react to the painted "Tap", including when the lesson
// has stopped the film. Expert hands can anticipate the closing ring.
export function player(delay, scatter = 0, hunt = true, aim = 0) {
  const hands = new WeakMap();
  return (sim) => {
    const g = sim.view();
    let state = hands.get(sim);
    if (!state) hands.set(sim, (state = {}));
    if (g.phase === 'ready') return { x: 0.5, y: 0.3, down: true };
    if (g.offer !== state.f || !!g.lesson !== state.lesson) {
      const lag = delay + Math.round(scatter * Math.sin(1.72 + g.i * 4.91));
      Object.assign(state, { f: g.offer, lesson: !!g.lesson, lag, age: -1, tapped: false });
    }
    if (state.tapped) return {};
    if (g.ready) state.age++;
    const act =
      state.lag < 0 && !g.lesson && g.mode !== 'learn'
        ? g.left <= 1 - state.lag
        : state.age >= Math.max(0, state.lag - 1);
    if (!act) return {};
    state.tapped = true;
    const side = hunt && g.offer.rare ? 1 - g.offer.loop : g.offer.loop;
    return {
      down: true,
      x: 0.25 + 0.5 * side + (aim * Math.sin(3.17 * g.i + 1)) / 414,
      y: 0.78 + (aim * Math.cos(6.27 * g.i + 1)) / 670,
    };
  };
}
// Count actual input polls, even when a practice picture waits.
function periodic(period, aim) {
  const ages = new WeakMap();
  return (sim) => {
    const age = ages.get(sim) ?? 0;
    ages.set(sim, age + 1);
    return { x: aim(sim.view()), y: 0.78, down: age % period < 6 };
  };
}
const expert = player(1, 2, true, 2);
export const bots = {
  careful: expert,
  expert,
  loop: player(1, 2, false, 2),
  retry: player(9, 4, true, 6),
  human250: player(15, 3, true, 6),
  slow600: player(36, 5, false, 10),
  sloppy: player(34, 29, true, 22),
  still: () => ({ x: 0.25, y: 0.77, down: true }),
  repeat: periodic(195, () => 0.25),
  primary: periodic(60, (g) => 0.25 + 0.5 * g.offer.loop),
  humanLoop: player(15, 3, false, 6),
  styles: [player(-10), player(10)],
  isolate: {
    pieces: [player(-65), player(-48)],
    continuity: [player(19), expert],
  },
};
