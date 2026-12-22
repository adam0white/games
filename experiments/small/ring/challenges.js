// Firefly Ring: one challenge for each level of the three nights (2026-12-22). Pure; runs in Node.
// A challenge asks for the level's jars to be full and one more thing that the level's idea makes hard. It changes no
// rule, score, star or night: it is a second goal for a player who already fills the jars. The page keeps the ones
// earned in its own key; bots.mjs measures how often each hand earns each one.
//   const st = blank();  for (const e of s.ev) tally(st, e, s);   // every step of one level
//   earned(night, level, st)                                      // after the level's 'end' event
export const blank = () => ({ best: 0, pure: 0, mixed: 0, snaps: 0, thorns: 0, called: 0, eaten: 0, gold: 0, full: false, left: 0, done: false });
export function tally(st, e, s) {
  if (e.type === 'ring') { st.pure++; if (e.n > st.best) st.best = e.n; if (e.called) st.called++; st.gold += e.gold || 0; }
  else if (e.type === 'mixed' || e.type === 'orbBreak') st.mixed++;
  else if (e.type === 'snap') st.snaps++;
  else if (e.type === 'thorn') st.thorns++;
  else if (e.type === 'eat') st.eaten++;
  else if (e.type === 'end') { st.full = !!e.full; st.left = s.dawnMax ? Math.max(0, s.dawn) / s.dawnMax : 0; st.done = true; }
}
// kind: [words key, what the tally must show]. n is the number in the words.
const KINDS = {
  ring: (st, n) => st.best >= n,          // a ring of n or more
  clean: st => st.mixed === 0,            // no mixed ring
  wicks: st => st.snaps === 0,            // no wick lost
  called: (st, n) => st.called >= n,      // n rings of the called colour
  thorns: st => st.thorns === 0,          // no thorn touched
  early: (st, n) => st.left * 100 >= n,   // jars full with n% of the night left
  few: (st, n) => st.pure <= n,           // jars full in n rings or fewer
  bat: (st, n) => st.eaten <= n,          // the bat eats n at most
  gold: st => st.gold > 0,                // the golden one caught
};
// Chosen from bots.mjs --survey (30 seeds a level, 2026-12-22): each is earned by the careful or the patient hand on
// 30% to 85% of seeds or by the clumsy hand's many small rings, and none by every hand; bots.mjs asserts it stays so.
export const CHALLENGES = [
  [['ring', 8], ['clean'], ['early', 50], ['bat', 2], ['ring', 7], ['early', 50], ['gold'], ['ring', 7]],
  [['ring', 9], ['ring', 10], ['called', 4], ['ring', 8], ['clean'], ['ring', 7], ['ring', 8], ['few', 4]],
  [['ring', 8], ['early', 40], ['bat', 3], ['early', 50], ['clean'], ['ring', 7], ['few', 4], ['ring', 6]],
];
export const challenge = (night, level) => { const c = CHALLENGES[night]?.[level]; return c ? { kind: c[0], n: c[1] || 0, id: `${night + 1}-${level + 1}` } : null; };
export function earned(night, level, st) {
  const c = CHALLENGES[night]?.[level];
  return !!c && st.done && st.full && KINDS[c[0]](st, c[1] || 0);
}
export const TOTAL = CHALLENGES.reduce((n, list) => n + list.length, 0);
