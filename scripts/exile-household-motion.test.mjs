import assert from 'node:assert/strict';
import test from 'node:test';
import { Household } from '../experiments/exile/frontier/household-client.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';

function client(t) {
  const queue = [], original = globalThis.Worker;
  globalThis.Worker = class {
    postMessage(message) { queue.push(structuredClone(message)); }
    terminate() {}
  };
  let session;
  try { session = new Household({ update() {}, progress() {} }); }
  finally {
    if (original === undefined) delete globalThis.Worker;
    else globalThis.Worker = original;
  }
  t.after(() => session.close());
  return { session, queue };
}

async function ready(session, queue) {
  assert.deepEqual(queue.map(q => q.type), ['ready']);
  session.worker.onmessage({ data: { id: queue.shift().id, ready: true, householdReplay: 5 } });
  await new Promise(resolve => setImmediate(resolve));
}

for (const householdReplay of [undefined, 3, 4]) test('a cached worker ('+householdReplay+') gets no household or save request', async t => {
  const { session, queue } = client(t);
  const opening = assert.rejects(session.open({ slot: 1, load: true }), /reload/i);
  const saving = session.save();
  assert.deepEqual(queue.map(q => q.type), ['ready']);
  session.worker.onmessage({ data: { id: queue.shift().id, ready: true, householdReplay } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(queue, []);
  await opening;
  assert.equal(await saving, false);
  assert.equal(session.closed, true);
});

test('a lost worker startup times out without ever sending a slot write, even on a late reply', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { session, queue } = client(t);
  const rejected = assert.rejects(session.open({ slot: 1 }), /too long/i);
  t.mock.timers.tick(30000);
  await rejected;
  assert.equal(session.closed, true);
  await ready(session, queue);
  assert.equal(queue.length, 0);
});

test('a delayed worker can replay and commit without a startup deadline', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { session, queue } = client(t);
  let committing = false;
  const opening = session.open({ slot: 1, file: 'journey' }, () => { committing = true; });
  t.mock.timers.tick(3500);
  await ready(session, queue);
  t.mock.timers.tick(600000);
  assert.equal(session.closed, false);
  assert.equal(committing, false);
  assert.deepEqual(queue.map(q => q.type), ['open']);
  session.worker.onmessage({ data: { id: queue.shift().id, prepared: true } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(committing, true);
  assert.deepEqual(queue.map(q => q.type), ['commit']);
  t.mock.timers.tick(600000);
  assert.equal(session.closed, false);
  session.worker.onmessage({ data: { id: queue.shift().id, world: { tick: 77 } } });
  assert.equal((await opening).world.tick, 77);
});

test('The client waits for explicit repair approval and closes without a write on cancel',async t=>{
  for(const answer of [false,undefined,true]){
    const {session,queue}=client(t);
    const repair={items:['file checksum'],day:1,tick:4,time:'08:00'};
    let decide;
    const opening=session.open({slot:1,file:'damaged'},offer=>{
      assert.deepEqual(offer,repair);
      return new Promise(resolve=>{decide=resolve;});
    });
    await ready(session,queue);
    session.worker.onmessage({data:{id:queue.shift().id,prepared:true,repair}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(queue.length,0);
    decide(answer);
    if(!answer){
      await assert.rejects(opening,/cancelled/);
      assert.ok(session.closed);
      assert.equal(queue.length,0);
    }else{
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(queue.length,1);
      assert.equal(queue[0].type,'commit');
      assert.equal(queue[0].data.acceptRepair,true);
      session.worker.onmessage({data:{id:queue.shift().id,world:{tick:4}}});
      assert.equal((await opening).world.tick,4);
    }
  }
});

// Hold a real movement packet until the test chooses to acknowledge it.
// No renderer callback may alter the packet or the last authoritative player.
async function setup(t) {
  const w = createWorld({ seed: 11, difficulty: 'hearth', full: true });
  const p = addPlayer(w, 'p1');
  const { session, queue } = client(t);
  const receive = (world, result) => session.worker.onmessage({ data: { id: queue.shift().id, world, result } });
  const opening = session.open({ slot: 1 });
  await ready(session, queue);
  receive(w);
  await opening;
  return { w, p, session, queue, receive };
}
const right = intent({ x: 1, sprint: true });
const dt = 1 / HZ;
const close = (a, b) => assert(Math.abs(a - b) < 1e-9);

test('the preview uses the recorded direction even when a reverse step rounds to zero on one axis', async t => {
  const { w, p, session } = await setup(t);
  p.yaw = 0;
  session.step({ x: -1e-6, z: 1 }, dt);
  close(session.local(w, p).yaw, Math.PI * .48);
  assert.equal(p.yaw, 0);
});

test('the picture follows a partial step and one late batch without moving the actual player', async t => {
  const { w, p, session, queue } = await setup(t);
  p.mounted = true;
  Object.freeze(p.horse);
  Object.freeze(p);
  const original = JSON.stringify(w), expected = structuredClone(p);
  moveHero(w, expected, right);
  session.step(right, dt / 2);
  assert.equal(queue.length, 0);
  const half = session.local(w, p);
  close(half.x, (p.x + expected.x) / 2);
  assert(half.x > p.x);
  session.step(right, dt / 2);
  close(session.local(w, p).x, expected.x);
  session.step(right, 5 * dt);
  moveHero(w, expected, right);
  const latest = session.local(w, p);
  close(latest.x, expected.x);
  assert.deepEqual(session.local(w, p), latest);
  assert.equal(queue.length, 1);
  assert.deepEqual(queue[0].data, { n: 1, controls: right });
  assert.deepEqual(latest, { ...p, x: expected.x, z: expected.z, yaw: expected.yaw, speed: expected.speed });
  assert.equal(JSON.stringify(w), original);
});

test('a menu or lost picture clears the preview without dropping or replaying a sent step', async t => {
  const { w, p, session, queue, receive } = await setup(t);
  session.step(right, dt);
  assert(session.local(w, p).x > p.x);
  session.clearMotion();
  assert.equal(session.local(w, p), p);
  session.step(right, dt / 3);
  assert.equal(session.local(w, p), p);
  const next = structuredClone(w), q = next.players.p1;
  moveHero(next, q, queue[0].data.controls);
  receive(next);
  await new Promise(resolve => setImmediate(resolve));
  session.step(intent(), 0);
  assert.equal(session.local(next, q), q);
  session.step(intent(), dt / 3);
  assert.equal(session.local(next, q), q);
  assert.equal(queue.length, 0);
  session.step(right, dt / 3);
  assert(session.local(next, q).x > q.x);
  session.close();
  assert.equal(session.local(next, q), q);
});

test('obstacles arrest the estimate and protected poses stay at the last received position', async t => {
  const { w, p, session } = await setup(t);
  const north = intent({ z: -1 });
  for (let n = 0; n < 30; n++) {
    moveHero(w, p, north);
    if (!p.speed) break;
  }
  assert.equal(p.speed, 0);
  session.step(north, dt);
  session.step(north, dt / 2);
  const atWall = session.local(w, p);
  assert.deepEqual([atWall.x, atWall.z, atWall.speed], [p.x, p.z, 0]);
  for (const pose of [{ health: 0 }, { work: {} }, { attack: {} }, { until: 5 },
    { swimming: true }, { sailing: true }, { aboard: 'p1' }]) {
    const stopped = { ...p, ...pose };
    assert.equal(session.local(w, stopped), stopped);
  }
  for (const key of ['aim', 'block']) {
    session.step({ ...right, [key]: true }, dt);
    assert.equal(session.local(w, p), p);
  }
});

test('a pending action hides the estimate while the preceding real movement still settles once', async t => {
  const { w, p, session, queue, receive } = await setup(t);
  session.step(right, dt);
  session.step(right, dt / 2);
  assert(session.local(w, p).x > p.x);
  const resting = session.act({ kind: 'rest' });
  assert.deepEqual(queue.map(q => q.type), ['advance', 'act']);
  assert.equal(session.local(w, p), p);
  const accepted = structuredClone(w), q = accepted.players.p1;
  moveHero(accepted, q, queue[0].data.controls);
  receive(accepted);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.local(accepted, q), q);
  const morning = structuredClone(accepted);
  morning.day++;
  morning.tick += morning.dayLength;
  receive(morning, { ok: true });
  assert((await resting).ok);
  session.step(intent(), 0);
  assert.equal(session.local(morning, morning.players.p1), morning.players.p1);
  assert.deepEqual(queue, []);
});

test('only the latest open menu draws after the last update, without waiting for a later save', async t => {
  const { session, receive } = await setup(t);
  const events = [];
  session.receive.update = world => events.push(world.tick);
  session.step(right, dt);
  const acting = session.act({ kind: 'rest' });
  const saving = session.save();
  session.afterUpdate(() => events.push('closed'));
  session.afterUpdate(() => events.push('visible'));
  assert.deepEqual(events, []);
  receive({ tick: 99 });
  assert.deepEqual(events, [99]);
  receive({ tick: 100 }, { ok: true });
  assert.deepEqual(events, [99, 100, 'visible']);
  session.afterUpdate(() => events.push('immediate'));
  assert.equal(events.at(-1), 'immediate');
  receive();
  assert.equal(await saving, true);
  assert.deepEqual(await acting, { ok: true });
});

test('a rejected action releases the paused menu on the last accepted state', async t => {
  const { session, queue } = await setup(t);
  const result = session.act({ kind: 'rest' });
  let drawn = 0;
  session.afterUpdate(() => drawn++);
  assert.equal(drawn, 0);
  session.worker.onmessage({ data: { id: queue.shift().id, error: 'declined' } });
  assert.equal((await result).ok, false);
  assert.equal(drawn, 1);
});
