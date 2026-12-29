// Recalculate every published table cell from the 256 aggregate observations.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {derive} from './derive.mjs';

const read = name => readFileSync(join(import.meta.dirname,name),'utf8');
const sha = text => createHash('sha256').update(text).digest('hex');
const [directory,...extra] = process.argv.slice(2);
assert(!extra.length,'Use node check.mjs [original-synthetic-directory]');
const csv = read('dawns.csv');
if (directory) assert.equal(derive(directory),csv,'Original projection differs');
assert.equal(sha(csv),'b6e0970aa262ef748a24e2eae672e859c98e0c0180cb3755e823be6b09fa7467');
assert.equal(sha(read('sources.sha256')),'dcbdd9f08af1c162c7f2e7cc8472ce83802d081ef6e234d2f78b50a2529a3e8e');
assert.equal(sha(read('surplus.patch')),'cc62094b84f1686f6e83391793c97c9fc263dc42975e7d0728f02feb07b2c89b');
const [header,...lines] = csv.trimEnd().split('\n');
const keys = header.split(',');
const rows = lines.map(line => {
  const cells = line.split(',');
  assert.equal(cells.length,keys.length);
  return Object.fromEntries(keys.map((key,i) => [key,
    key === 'misses' ? cells[i].split('+').filter(Boolean) : Number(cells[i])]));
});
assert.equal(rows.length,256);
const sites = ['camp','crossing','mill','mine','fort','keep','hill','marsh','harbour'];
const arms = [1,6].flatMap(seats => [0,1].map(trial => {
  const arm = rows.filter(r => r.seats === seats && r.trial === trial);
  assert.equal(arm.length,64);
  let reserve = 0;
  for (const [i,r] of arm.entries()) {
    assert.equal(r.dawn,4+i);
    assert(r.misses.every(id => sites.includes(id)));
    assert.equal(new Set(r.misses).size,r.misses.length);
    assert.equal(r.claim,seats === 1 ? 0 : 5);
    assert.equal(reserve+6,r.reserve+r.claim+r.kitchen+r.surplus);
    reserve = Math.min(16,reserve+6)-r.claim;
    assert.equal(r.reserve,reserve);
    assert(r.shelf >= 0 && r.shelf <= Math.min(r.surplus,2*trial));
    assert(r.orders <= r.stops && r.stops <= r.trips && r.trips <= 6);
  }
  return arm;
}));
const count = (arm,key) => arm.reduce((sum,r) => sum+r[key],0);
const misses = (arm,site) => arm.filter(r => r.misses.includes(site)).length;
function longest(arm,site) {
  let run = 0, best = 0;
  for (const r of arm) {
    run = r.misses.includes(site) ? run+1 : 0;
    best = Math.max(best,run);
  }
  return best;
}

const report = read('README.md').split('\n');
function verify(...cells) {
  const line = '| '+cells.join(' | ')+' |';
  console.log(line);
  assert(report.includes(line),'Missing or incorrect table row in README');
}
const metrics = {
  'Barley to road kitchens':'kitchen','Barley to Camp':'shelf',
  'Camp orders filled':'orders','Barley delivered on those orders':'units',
  'Completed trips':'trips','Stops with deliveries':'stops','Net workshop earnings':'net',
  'Low satiety':'hungry','Urgent need':'urgent','Workshop low satiety':'workshopHungry',
  'Workshop urgent need':'workshopUrgent'
};
for (const [label,key] of Object.entries(metrics)) verify(label,...arms.map(arm => count(arm,key)));
verify('Missed breakfasts',...arms.map(arm => arm.reduce((sum,r) => sum+r.misses.length,0)));
for (const [site,label] of Object.entries({mine:'Cinder Mine',fort:'Toll Fort',keep:'Keep',marsh:'Reed Marsh'}))
  verify(label,...arms.map(arm => misses(arm,site)+' / '+longest(arm,site)));
for (const site of ['camp','crossing','mill','hill','harbour']) assert(arms.every(arm => !misses(arm,site)));

for (const [base,test] of [arms.slice(0,2),arms.slice(2)]) {
  const seats = base[0].seats;
  assert.deepEqual(base.slice(0,14).map(r => ({...r,trial:1})),test.slice(0,14));
  assert.equal(test.find(r => r.shelf).dawn,18);
  const paired = fn => test.filter((t,i) => fn(base[i],t)).length;
  const both = fn => paired((b,t) => b.stock && t.stock && fn(b,t));
  verify(seats,paired((b,t) => !b.stock && t.stock),paired((b,t) => b.stock && !t.stock),
    both((b,t) => t.buy < b.buy),both((b,t) => t.buy > b.buy),
    both((b,t) => t.bid < b.bid),both((b,t) => t.bid > b.bid));
  const violations = [];
  for (let i=0;i<64;i+=16) for (const site of sites) {
    const delta = misses(test.slice(i,i+16),site)-misses(base.slice(i,i+16),site);
    if (delta > 1) violations.push([site,test[i+15].dawn,delta]);
  }
  assert.equal(violations.length,6);
  assert.deepEqual(violations[0],['keep',35,6]);
  console.log('Seats',seats,'failed limits [site, window end, additional misses]',violations);
}

// Trades happened the day before the breakfast indexed by each row.
const [base,test] = arms.slice(2);
const range = (arm,from,to) => arm.filter(r => from <= r.dawn && r.dawn <= to);
const when = (arm,dawn) => arm.find(r => r.dawn === dawn);
assert.deepEqual([base,test].map(a => when(a,20).stock),[4,7]);
for (const arm of [base,test]) {
  const control = arm === base;
  const mine = when(arm,21);
  assert.deepEqual([mine.bowyerMine,mine.campMine,mine.misses.includes('mine')],
    control ? [0,0,true] : [1,1,false]);
  assert(range(arm,25,30).every(r => r.smithKeep === (control ? 2 : 0) && r.keepFood === r.smithKeep));
  assert.equal(misses(range(arm,25,31),'keep'),control ? 0 : 7);
  assert.equal(count(arm,'smithNet'),control ? 338 : 159);
  const end = range(arm,52,67);
  assert.equal(count(end,'marshFood'),control ? 8 : 0);
  assert.equal(misses(end,'marsh'),control ? 9 : 16);
}
