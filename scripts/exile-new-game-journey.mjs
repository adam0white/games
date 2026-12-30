// Run directly for a positive New Game+ regression. Optional arguments
// are two new paths for the original and branched household exports.
// All movement, trading, conversations and decisions use the solo clock.
// By default inherit a 2.2 custom. Add --learning for 2.3 or --current for a 2.4 parent.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { move, choose, newGamePlus, replay } from '../experiments/exile/hf/playback.js';
import { fresh, learning, snapshot } from '../experiments/exile/hf/host.js';
import { exported, readJourney, agrees } from '../experiments/exile/frontier/record.js';
import { balance, customs } from '../experiments/exile/frontier/story/coat.js';
import { charterRoute } from './exile-charter-route.mjs';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { mends } from '../experiments/exile/frontier/story/coat-work.js';
import { distance, bearing } from '../experiments/exile/frontier/valley.js';
import { roadStep } from '../experiments/exile/frontier/road-step.js';
import { presentFoe } from '../experiments/exile/frontier/aftermath.js';

const pause = async () => {};
const args = process.argv.slice(2);
const current = args.includes('--current');
const taught = args.includes('--learning');
assert(!(current && taught), 'Choose one parent edition.');
const [sourcePath, branchPath] = args.filter(a => a !== '--current' && a !== '--learning');
const { source, w, p, record, money, command, path, deliver, stock } = charterRoute({current, rules: taught ? learning : undefined});

await path('opening', 'cart');
await path('bread', 'loan owed names wheels');
await deliver(); // Barley at Toll Fort.
await path('crown', 'grain scrap ring');
await deliver(); // Timber at Bell Ferry.
await path('coat', 'open');
await path('river', 'riders');
await path('coat', 'borrow');
await path('river', 'path three plots ferries');
await path('bread', 'commons');
await path('crown', 'petition hour assembly');
await path('home', 'apprentice plan');
await stock('wood', 3);
await stock('stone', 2);
await command({ kind: 'craft', id: 'axe' });
if (p.until > w.tick) move(source, p.until - w.tick, {});
await path('home', 'leave-axe unpinPage leave-axe sign');
assert.equal(balance(p.story.coat), 2);

await path('coat', 'ask hand');
await path('river', 'high');
await stock('fish', 2);
await path('river', 'crew');
await command(deposits(w, p)[0].action);
await path('river', 'crew');
await deliver(); // Trout at Cinder Mine.
await path('river', 'ferries');
await path('crown', 'family vote');
if (p.mounted) await command({ kind: 'mount' });
await command({ kind: 'rest' });
await path('crown', 'assembly');
await path('bread', 'pool benches late commons');
await path('home', 'tenant plan leave-wool sign');
await path('coat', 'wear seam');
assert.equal(balance(p.story.coat), 0);
assert.deepEqual(p.story.lineage.map(g => g.keepsake), ['wool', 'axe']);
assert.deepEqual(customs(w, p), ['seam', 'tell']);
const original = exported(w, record);
console.log(w.tick, record.moves.length, 'rows', p.bag.coin, 'crowns', money);

const start = { seed: 259, difficulty: 'road', ...fresh };
assert.throws(() => newGamePlus(source, start, 'bundle'), /not earned/);
const next = newGamePlus(source, start, 'seam');
const q = next.w.players.p1;
const passage = next.record.moves.at(-1);
assert.equal(passage[0], -1);
assert.equal(passage.length, current ? 9 : taught ? 8 : 7);
assert.equal(passage[8], current ? 24 : undefined);
assert.equal(passage[7], w.hf);
assert.equal(next.w.hf, '5.3.1');
assert.equal(next.w.rules, 24);
assert.equal(snapshot(w).post.copy.engine.package, '@adam0white/human-framework@'+(current?'5.3.1':taught?'5.2.0':'5.1.3'));
assert.equal(q.story.generation, 1);
assert.deepEqual(q.story.lineage, []);
assert.deepEqual(customs(next.w, q), []);
assert.equal(next.w.custom, 'seam');
assert.equal(next.w.tick, 0);
const coat = () => q.gear.find(g => g.id === q.worn.body);
assert.equal(coat().wear, 100);
assert.deepEqual(mends(next.w, q), []);

// This known pasture northwest of camp has a wolf on the Road seed.
// Walk there and let it land one hit before using the inherited stitch.
const pasture = { x: -74, z: -20 };
for (let i = 0; i < 150 && coat().wear === 100; i++) {
  const wolf = next.w.enemies.find(e => e.kind === 'wolf' && distance(e, q) < 14 && presentFoe(next.w, e));
  const at = roadStep(next.w, q, wolf || pasture), d = distance(at, q) || 1;
  move(next, 6, wolf && distance(q, wolf) <= 1.5 ? {} :
    { x: (at.x-q.x)/d, z: (at.z-q.z)/d, yaw: bearing(q, at), sprint: true });
}
assert.equal(coat().wear, 98);
const before = { ...q.bag }, [offer] = mends(next.w, q);
assert.ok(!offer.disabled, offer.disabled);
const reply = await choose(next, offer.action, pause);
assert.ok(reply.ok, reply.message);
assert.deepEqual(q.bag, { ...before, wool: before.wool-1, herb: before.herb-1 });
assert.equal(coat().wear, 100);
assert.equal(exported(w, record), original);

const branch = exported(next.w, next.record);
const restored = await replay(readJourney(branch), pause);
assert.ok(agrees(snapshot(next.w), snapshot(restored.w)));
assert.equal(restored.w.custom, 'seam');
assert.deepEqual(customs(restored.w, restored.w.players.p1), []);
assert.equal(snapshot(restored.w).travellers.p1.copy.engine.package,'@adam0white/human-framework@5.3.1');
console.log(next.w.tick, next.record.moves.length, 'rows', reply.message, 'Both histories verified.', w.hf??'5.1.3', '→', next.w.hf);
if (sourcePath) writeFileSync(sourcePath, original, { flag: 'wx' });
if (branchPath) writeFileSync(branchPath, branch, { flag: 'wx' });
