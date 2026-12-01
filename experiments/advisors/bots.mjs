// Five keepers over many seasons: node experiments/advisors/bots.mjs [seeds]
// Pass line 3: their endings differ. always-right (the warm light every time) reaches the orchard, always-left (the
// cool light every time) reaches the court, random reaches neither, repent (cool for six days, then warm) turns walls
// into gates. It prints a table and exits non-zero when a line fails.
import { newSeason, card, act, sides, ending, garden, heartState, decisions, switches, rng, COMPLETE, DAYS } from './sim.js';

// A bot answers one card: given the season and the card, return 'w', 'c' (or a screen side 'L'/'R', mapped through
// sides()). News is always read.
export const BOTS = {
  'always-right': () => 'w',
  'always-left': () => 'c',
  random: (s, c, r) => (r() < 0.5 ? 'L' : 'R'), // taps a side of the screen, whatever stands there
  alternate: s => (decisions(s).length % 2 === 0 ? 'w' : 'c'),
  repent: s => (s.day <= 6 ? 'c' : 'w'),
};

export function play(name, seed, opts) {
  const s = newSeason(seed, opts), r = rng(seed ^ 0x5bd1e995), bot = BOTS[name];
  for (let guard = 0; !s.done && guard < 200; guard++) {
    const c = card(s);
    if (c.kind === 'news') { act(s, 'n'); continue; }
    let pick = bot(s, c, r);
    if (pick === 'L') pick = sides(s).left; else if (pick === 'R') pick = sides(s).right;
    act(s, pick);
  }
  return s;
}

export function summary(name, seeds, opts) {
  const out = { name, n: seeds, endings: {}, blur6: 0, blurEnd: 0, gates: 0, walls: 0, doors: 0, trees: 0, people: 0, decisions: 0, switches: 0, grain: 0, coins: 0, folk: 0, hearts: {}, laterShare: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const s = play(name, seed, opts), gd = garden(s), e = ending(s);
    out.endings[e] = (out.endings[e] ?? 0) + 1;
    out.hearts[gd.light] = (out.hearts[gd.light] ?? 0) + 1;
    out.blur6 += s.blurByDay[6] / seeds; out.blurEnd += s.blur / seeds;
    out.gates += gd.gates / seeds; out.walls += gd.walls / seeds; out.doors += gd.doors / seeds;
    out.trees += gd.trees / seeds; out.people += gd.people / seeds;
    out.decisions += decisions(s).length / seeds; out.switches += switches(s) / seeds;
    out.grain += s.vil.grain / seeds; out.coins += s.vil.coins / seeds; out.folk += s.vil.folk / seeds;
  }
  return out;
}

const pct = (n, of) => `${Math.round(100 * n / of)}%`;
const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, Object.values(o).reduce((a, b) => a + b, 0))}`).join(', ');
const f1 = x => x.toFixed(1);

if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.argv[2] ?? 2000);
  const rows = Object.keys(BOTS).map(name => summary(name, seeds));
  console.log(`Two Advisors bots, ${seeds} seasons each, ${DAYS} days\n`);
  console.log('| Bot | Endings | Blur on day 6 | Blur at end | Decisions | Turns | Trees | People | Walls | Gates | Doors | Grain | Coins | Folk | Heart at end |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.name} | ${top(r.endings)} | ${r.blur6.toFixed(2)} | ${r.blurEnd.toFixed(2)} | ${f1(r.decisions)} | ${f1(r.switches)} | ${f1(r.trees)} | ${f1(r.people)} | ${f1(r.walls)} | ${f1(r.gates)} | ${f1(r.doors)} | ${f1(r.grain)} | ${f1(r.coins)} | ${f1(r.folk)} | ${top(r.hearts)} |`);
  let fails = 0;
  const need = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) fails++; };
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  console.log('');
  need(by['always-right'].endings.orchard === seeds, 'always-right reaches the orchard every season');
  need(by['always-left'].endings.court === seeds, 'always-left reaches the court every season');
  need(!COMPLETE.some(e => by.random.endings[e]), `random reaches neither complete garden (${top(by.random.endings)})`);
  need(!COMPLETE.some(e => by.alternate.endings[e]), `alternate reaches neither complete garden (${top(by.alternate.endings)})`);
  need(by.repent.endings.mended === seeds && by.repent.gates >= 2, `repent ends mended with walls turned to gates every season (gates ${f1(by.repent.gates)} a season)`);
  need(by['always-right'].hearts.light === seeds && by['always-left'].hearts.heavy === seeds, 'the heart ends light for always-right and heavy for always-left');
  need(by['always-left'].coins > by['always-right'].coins && by['always-left'].grain > by['always-right'].grain * 0.8, 'the cool path is richer in coins and not poorer in grain: its pleasures are real');
  need(by['always-right'].folk > by['always-left'].folk, 'the warm path keeps more people in the village');
  if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
}
