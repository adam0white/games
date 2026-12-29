// Read only synthetic studies from repeat.mjs. Print aggregate observations.
import assert from 'node:assert/strict';
import { readControls, resumeControl } from '../../../scripts/exile-market-copy.mjs';
import { years } from '../../../scripts/exile-market-month.mjs';

const args = process.argv.slice(2);
assert(args[8] === '--with' && [13, 17].includes(args.length),
  'compare.mjs CONTROL-PREFIX × 8 --with TRIAL-PREFIX × 4 or 8');
const first = args.length === 13 ? 64 : 0;
const control = args.slice(0, 8);
const trial = [...control.slice(0, first / 16), ...args.slice(9)];

function study(inputs) {
  const { rows, options, trace } = readControls(inputs.map(path => path + '.ndjson'));
  assert.equal(rows.length, 128);
  assert.equal(options.seats, 6);
  assert.equal(options.difficulty, 'road');
  assert.equal(options.ticksPerDay, 6000);
  assert.equal(rows[0].build, 'bad8c4a2d849');
  for (const [i, path] of inputs.entries()) {
    const receipt = resumeControl(path + '.gz', path + '.ndjson', options);
    assert.equal(receipt.first, 16 * (i + 1) + 1, 'Expected a full year per batch');
  }
  const annual = years(rows); // Reconcile stock, workshop payments and public ledgers.
  const sites = Object.keys(rows[0].market.shelves);
  assert.equal(sites.length, 9);
  const active = rows.slice(first);
  const sum = key => active.reduce((n, row) => n + row.market[key], 0);
  const missed = span => Object.fromEntries(sites.map(site =>
    [site, span.filter(row => row.market.missed.includes(site)).length]));
  const misses = missed(active);
  const end = annual.at(-1).lives;
  const checks = annual.slice(-3).map(({ lives }) => {
    assert.equal(lives.total, 27);
    return { dawn: lives.lastDawn, alive: lives.alive, standing: lives.alive - lives.downed,
      ownersCritical: rows[lives.lastDawn - 2].lives.workshops.critical };
  });
  const perYear = annual.map((_, i) => missed(rows.slice(i * 16, i * 16 + 16)));
  const report = { trace, firstLossDawn: end.firstLossDawn, checks,
    missed: Object.values(misses).reduce((a, b) => a + b), misses,
    gathered: sum('gathered'), paid: sum('paid') };
  return { seed: options.seed, weather: rows.map(r => [r.market.season, r.market.weather]), perYear, report };
}

const a = study(control), b = study(trial);
assert.equal(a.seed, b.seed, 'Different valleys');
assert.deepEqual(a.weather, b.weather, 'Different weather');
const setbacks = [];
for (let i = first / 16; i < 8; i++) {
  for (const [site, count] of Object.entries(b.perYear[i])) {
    const extra = count - a.perYear[i][site];
    if (extra > 1) setbacks.push({ year: i + 1, site, extra });
  }
}
console.log(JSON.stringify({ seed: a.seed, fromDawn: first + 2, throughDawn: 129,
  control: a.report, trial: b.report, setbacks }, null, 2));
