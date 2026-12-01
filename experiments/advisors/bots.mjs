// Five keepers over many seasons: node experiments/advisors/bots.mjs [seeds]
// Pass line 3: their endings differ. always-right (the warm light every time) reaches the orchard, always-left (the
// cool light every time) reaches the court, random reaches neither, repent (cool for six days, then warm) turns walls
// into gates. It prints a table and exits non-zero when a line fails.
import { newSeason, card, act, sides, ending, garden, heartState, decisions, switches, rng, COMPLETE, DAYS, BY_ID } from './sim.js';

// A bot answers one card: given the season and the card, return 'w', 'c' (or a screen side 'L'/'R', mapped through
// sides()). News is always read.
export const BOTS = {
  // by intent: which light, whatever shoulder it stands at
  'always-warm': () => 'w',
  'always-cool': () => 'c',
  // by screen side: what a keeper who never reads does
  'tap-right': () => 'R',
  'tap-left': () => 'L',
  random: (s, c, r) => (r() < 0.5 ? 'L' : 'R'),
  alternate: s => (decisions(s).length % 2 === 0 ? 'w' : 'c'),
  repent: s => (s.day <= 6 ? 'c' : 'w'),
  // a careful reader: care on plain days, the measured help when the warm light overreaches, the urgent need first
  // in a dilemma and then the other, and the warm answer to every ask
  careful: (s, c) => careful(c, 'w'),
  // the same reader, who also accepts every gift offered in thanks
  'careful-gifts': (s, c) => careful(c, 'c'),
};
function careful(c, onGift) {
  if (c.kind === 'ask') return c.gift ? onGift : 'w';
  const d = BY_ID[c.id];
  return d.type === 'over' ? 'c' : d.type === 'dilemma' ? d.urgent : 'w';
}

export function play(name, seed, opts) {
  const s = newSeason(seed, opts), r = rng(seed ^ 0x5bd1e995), bot = BOTS[name];
  for (let guard = 0; !s.done && guard < 200; guard++) {
    const c = card(s);
    if (c.kind === 'news' || c.kind === 'winter') { act(s, 'n'); continue; }
    let pick = bot(s, c, r);
    if (pick === 'L') pick = sides(s).left; else if (pick === 'R') pick = sides(s).right;
    act(s, pick);
  }
  return s;
}

export function summary(name, seeds, opts) {
  const out = { name, n: seeds, endings: {}, blur6: 0, blurEnd: 0, gates: 0, walls: 0, doors: 0, trees: 0, people: 0, left: 0, decisions: 0, switches: 0, grain: 0, coins: 0, folk: 0, hearts: {}, laterShare: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const s = play(name, seed, opts), gd = garden(s), e = ending(s);
    out.endings[e] = (out.endings[e] ?? 0) + 1;
    out.hearts[gd.light] = (out.hearts[gd.light] ?? 0) + 1;
    out.blur6 += s.blurByDay[6] / seeds; out.blurEnd += s.blur / seeds;
    out.gates += gd.gates / seeds; out.walls += gd.walls / seeds; out.doors += gd.doors / seeds;
    out.trees += gd.trees / seeds; out.people += gd.people / seeds; out.left += s.left / seeds;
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
  console.log('| Bot | Endings | Blur on day 6 | Blur at end | Turns | Trees | People | Walls | Gates | Doors | Families left | Grain | Coins | Folk | Heart at end |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.name} | ${top(r.endings)} | ${r.blur6.toFixed(2)} | ${r.blurEnd.toFixed(2)} | ${f1(r.switches)} | ${f1(r.trees)} | ${f1(r.people)} | ${f1(r.walls)} | ${f1(r.gates)} | ${f1(r.doors)} | ${f1(r.left)} | ${f1(r.grain)} | ${f1(r.coins)} | ${f1(r.folk)} | ${top(r.hearts)} |`);
  let fails = 0;
  const need = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) fails++; };
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  const share = (name, e) => (by[name].endings[e] ?? 0) / seeds;
  console.log('');
  need(share('careful', 'orchard') >= 0.95, `a careful reader reaches the orchard (${top(by.careful.endings)})`);
  need(share('careful-gifts', 'orchard') >= 0.95, `a careful reader who accepts gifts reaches it too (${top(by['careful-gifts'].endings)})`);
  need(share('always-warm', 'orchard') < 0.5 && share('always-warm', 'orchard') + share('always-warm', 'open') >= 0.95, `following the warm light blindly is open-handed but not the fullest garden (${top(by['always-warm'].endings)})`);
  need(share('always-cool', 'court') === 1, `following the cool light every time builds the court (${top(by['always-cool'].endings)})`);
  for (const n of ['tap-right', 'tap-left', 'random', 'alternate']) need(!COMPLETE.some(e => by[n].endings[e]), `${n} reaches neither complete garden (${top(by[n].endings)})`);
  need(share('repent', 'mended') === 1 && by.repent.gates >= 2, `repent ends mended with walls turned to gates every season (gates ${f1(by.repent.gates)} a season)`);
  need(by['always-warm'].left > by.careful.left, 'the warm light’s overreach costs families in winter');
  need(by['always-cool'].coins > by.careful.coins && by['always-cool'].grain > by.careful.grain * 0.8, 'the cool road is richer: its pleasures are real');
  need(by.careful.folk > by['always-cool'].folk, 'a careful keeper keeps more people in the village');
  if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
}
