import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_BODY, RECORD, TURN, encodeBody, decodeBody } from '../experiments/kit/account-sync.js';
import { accountCopy } from '../experiments/exile/frontier/account-copy.js';
import { packHousehold, unpackHousehold } from '../experiments/exile/frontier/account-file.js';
import { exported, readJourney, agrees, input } from '../experiments/exile/frontier/record.js';
import { tick } from '../experiments/exile/frontier/simulation.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { fresh, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { allMoves, fold, unfold } from '../experiments/exile/hf/sections.js';

const pause = async () => {};

for(const [edition,options] of Object.entries({fresh,'2.2':{lived:true},earlier:{}}))
test(edition+' households can transfer a reversal after walking north', async () => {
  const source = settle({ seed: 321, difficulty: 'hearth', ...options });
  // Hold forward, then back. The small westward component rounds to -0.
  // JSON records it as 0. Both controls must choose the same half-turn.
  const yaw = 1e-6, x = Math.sin(yaw), z = -Math.cos(yaw);
  move(source, 55, { x, z, yaw });
  move(source, 1, { x: -x, z: -z, yaw });
  const file = exported(source.w, source.record);
  const account = await unpackHousehold(await packHousehold(file));
  const back = await replay(readJourney(account.file), pause, { recover: true });
  assert.equal(back.repair, undefined);
  assert.equal(exported(back.w, back.record), file);
  assert.deepEqual(snapshot(back.w), snapshot(source.w));
});

// Before 2.3, rounding a slight westward step could send -0 to the host
// but write 0 to the file. Make that exact journey without editing a save.
function oldTurn({lived=true,twice=false}={}){
  const s=settle({seed:321,difficulty:'hearth',lived});
  move(s,55,{z:-1});
  if(twice){
    move(s,1,{z:1});
    move(s,60,{z:-1});
  }
  return oldReversal(s);
}
function oldReversal(s){
  const row=[1,-0,100000,0,0];
  s.record.moves.push(row);
  tick(s.w,input(row));
  return s;
}

test('An ambiguous reversal can replay once, with all checks intact',async()=>{
  for(const options of [{},{lived:false},{twice:true}]){
    const s=oldTurn(options),file=exported(s.w,s.record);
    const record=readJourney(file);
    await assert.rejects(replay(record,pause),/replay differs/);
    const steps=[];
    const back=await replay(record,async(at,total,label)=>{if(label)steps.push([at,total,label]);},{recover:true});
    assert.deepEqual(steps,[[0,s.w.tick,'Checking an earlier turn']]);
    assert.equal(back.repair,undefined);
    assert.equal(exported(back.w,back.record),file);
    assert.deepEqual(snapshot(back.w),snapshot(s.w));
    assert.ok(Object.is(back.record.moves.at(-1)[1],0));
  }
});

test('An earlier turn cannot forgive changes to money, combine with repairs or retry cancellation',async()=>{
  const s=oldTurn(),file=exported(s.w,s.record),options={recover:true};
  let stops=0;
  await assert.rejects(replay(readJourney(file),async()=>{stops++;throw Error('Cancelled');},options),/Cancelled/);
  assert.equal(stops,1);
  const broken=JSON.parse(file);
  broken.sum='broken';
  await assert.rejects(replay(readJourney(JSON.stringify(broken),options),pause,options),/replay differs/);
  s.w.players.p1.bag.coin++;
  const extra=readJourney(exported(s.w,s.record));
  await assert.rejects(replay(extra,pause,options),/crowns or goods differ/);
});

test('A recovered 2.2 dismount survives later reversals, saves and account transfers',async()=>{
  const transfer=async s=>{
    const file=exported(s.w,await allMoves(s.record));
    const copy=await unpackHousehold(await packHousehold(file));
    const next=await replay(readJourney(copy.file),pause,{recover:true});
    assert.equal(next.repair,undefined);
    assert.deepEqual(snapshot(next.w),snapshot(s.w));
    assert.equal(exported(next.w,next.record),file);
    return next;
  };
  const save=async s=>{
    const state=snapshot(s.w),header=JSON.stringify(state);
    const stored=await fold(header,s.record);
    return {w:reopen(state),record:await unfold(header,stored)};
  };
  const rider=settle({seed:321,difficulty:'hearth',lived:true});
  assert.ok((await choose(rider,{kind:'mount'},pause)).ok);
  move(rider,55,{z:-1});
  let here=await save(await transfer(oldReversal(rider)));
  // The dismount leaves the horse on the side chosen by the earlier turn.
  assert.ok((await choose(here,{kind:'mount'},pause)).ok);
  for(let i=0;i<2;i++){
    move(here,65,{z:-1});
    move(here,1,{z:1});
    here=await transfer(await save(here));
  }
  assert.throws(()=>readJourney(exported(here.w,{...here.record,legacyRows:-1})),/do not agree/);
  here.w.players.p1.bag.coin++;
  await assert.rejects(transfer(here),/crowns or goods differ/);
});

test('A 2.2 dismount and a later turn on foot can disagree independently before the first transfer',async()=>{
  for(const sign of [1,-1]){
    const game=settle({seed:321,difficulty:'hearth',lived:true});
    assert.ok((await choose(game,{kind:'mount'},pause)).ok);
    move(game,55,{z:-1});
    oldReversal(game);
    assert.ok((await choose(game,{kind:'mount'},pause)).ok);
    move(game,65,{z:-1});
    if(sign===1)move(game,1,{z:1});else oldReversal(game);
    const file=exported(game.w,game.record);
    await assert.rejects(replay(readJourney(file),pause),/replay differs/);
    const copy=await unpackHousehold(await packHousehold(file));
    let attempts=0;
    const back=await replay(readJourney(copy.file),async(t,n,label)=>{if(!t&&label)attempts++;},{recover:true});
    assert.equal(attempts,1);
    assert.equal(back.repair,undefined);
    assert.equal(exported(back.w,back.record),file);
    assert.deepEqual(snapshot(back.w),snapshot(game.w));
    const changed=()=>replay(readJourney(exported(game.w,game.record)),pause,{recover:true});
    game.w.players.p1.horse.x+=.1;
    await assert.rejects(changed(),/replay differs/);
    game.w.players.p1.bag.coin++;
    await assert.rejects(changed(),/crowns or goods differ/);
  }
});

test('A refused 2.2 parting at South Roads replays before a successful one', async()=>{
  // The 2.2 page at e96ff9a4 offered Part company abroad. Its dispatcher
  // refused it. The next save kept that refusal alongside the receipt.
  const s=settle({seed:87201,difficulty:'hearth',lived:true});
  const act=async a=>assert.ok((await choose(s,a,pause)).ok);
  move(s,545,{x:.5,z:1,sprint:true});
  const road={kind:'road',id:'sailor',day:1};
  await act({...road,action:'buy',price:12,key:'rope',left:2,sales:0});
  await act({...road,action:'learn'});
  await act({kind:'passage',ticks:125});
  move(s,125,{});
  const leave={kind:'road',action:'leave',id:'sailor',day:1};
  assert.equal((await choose(s,leave,pause)).ok,false);
  const file=exported(s.w,s.record);
  const account=await unpackHousehold(await packHousehold(file));
  assert.equal(account.file,file);
  const restored=await replay(readJourney(account.file),pause,{recover:true});
  assert.equal(restored.repair,undefined);
  assert.equal(exported(restored.w,restored.record),file);
  const p=restored.w.players.p1;
  assert.equal(p.trek.trade,'sailor');
  assert.ok((await choose(restored,{...leave,fromSea:true},pause)).ok);
  const again=await replay(readJourney(exported(restored.w,restored.record)),pause);
  const q=again.w.players.p1;
  assert.equal(q.trek,null);
  assert.deepEqual([q.bag.coin,q.bag.rope,q.purchases.rope],[3,1,{units:1,crowns:12}]);
  assert.deepEqual(again.record.moves.slice(0,-1),s.record.moves);
});

test('a turning rider and a decision survive the smaller transfer byte for byte, including replayed HF', async () => {
  const source = settle({ seed: 321, difficulty: 'hearth', lived: true });
  for (let i = 0; i < 200; i++) {
    if (i === 90) await choose(source, { kind: 'whistle' }, pause);
    move(source, 1, { x: Math.cos(i / 95), z: Math.sin(i / 95), yaw: i / 107, sprint: i < 50 });
  }
  const file = exported(source.w, source.record), normal = await packHousehold(file);
  const compact = await packHousehold(file, normal.length - 1);
  for (const [text, key] of [[normal, 'journey'], [compact, 'second']]) {
    const packet = await decodeBody(text);
    assert.deepEqual(Object.keys(packet.localStorage), [key]);
    assert.deepEqual(packet.indexedDB, {});
    const read = await unpackHousehold(text);
    assert.ok(read.file === file && !read.damaged);
  }
  const restored = await replay(readJourney((await unpackHousehold(compact)).file), pause);
  assert.ok(agrees(snapshot(restored.w), snapshot(source.w)));
  await assert.rejects(packHousehold(file, compact.length - 1), /Use Export/);
  // A valid checksum cannot award an extra crown.
  source.w.players.p1.bag.coin++;
  const changed = await unpackHousehold(await packHousehold(exported(source.w, source.record)));
  await assert.rejects(replay(readJourney(changed.file), pause, { recover: true }), /No save was replaced/);
});

test('manual data cannot apply general storage or expand without a bound', async () => {
  const group = { localStorage: { journey: 'x'.repeat(100000) }, indexedDB: {} };
  const plain = 'j' + Buffer.from(JSON.stringify(group)).toString('base64url');
  for (const text of [plain, await encodeBody(group)]) {
    await assert.rejects(decodeBody(text, { maxBytes: 1024 }), RangeError);
    const exact = await decodeBody(text, { maxBytes: Buffer.byteLength(JSON.stringify(group)) });
    assert.ok(exact.localStorage.journey === group.localStorage.journey);
  }
  await assert.rejects(unpackHousehold(await encodeBody({ ...group, indexedDB: { private: {} } })));
  await assert.rejects(unpackHousehold(await encodeBody({ localStorage: { journey: '{}', setting: 'off' } })));
  await assert.rejects(unpackHousehold(await encodeBody({ localStorage: { second: '{}' } })));
  await assert.rejects(unpackHousehold('z' + 'a'.repeat(MAX_BODY)));
  await assert.rejects(packHousehold('{"format":"exile-alder"}'));
});

const first = 'abcde123abcde123', other = '123abcde123abcde';
function local() {
  const map = new Map();
  return {
    getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key), sign: account => map.set(RECORD, JSON.stringify({ account, groups: {} })),
  };
}

test('a guest never requests a copy. Switching accounts before or during a read invalidates review', async () => {
  const storage = local();
  let calls = 0;
  const request = async () => {
    calls++; storage.sign(other);
    return Response.json({ version: 1, body: 'zTEST' });
  };
  assert.throws(() => accountCopy({ storage, request }), /sign in/);
  storage.sign(first);
  const view = accountCopy({ storage, request });
  storage.sign(other);
  await assert.rejects(view.read(), /changed/);
  assert.equal(calls, 0);
  storage.sign(first);
  await assert.rejects(view.read(), /changed/);
  await assert.rejects(view.save(1, 'zNEW'), /changed/);
  await assert.rejects(view.remove(1), /changed/);
  assert.equal(calls, 1);
  assert.equal(storage.getItem(TURN), null);
});

test('commit checks the account and the version after replay. Loss of the turn prevents the write', async () => {
  const storage = local(); storage.sign(first);
  let version = 2, tag = first, supersede = false, writes = 0;
  const request = async (path, init) => {
    assert.equal(path, '/account-api/state');
    assert.equal(init.method, 'GET');
    assert.equal(init.headers['X-Account'], first);
    if (supersede) storage.setItem(TURN, 'a different turn');
    return Response.json({ account: tag, householdVersion: version });
  };
  const view = accountCopy({ storage, request });
  const accept = () => view.commit(2, () => { assert.ok(storage.getItem(TURN)); writes++; });
  tag = other;
  await assert.rejects(accept(), /changed/);
  tag = first; version++;
  await assert.rejects(accept(), /changed/);
  version--; supersede = true;
  await assert.rejects(accept(), /another tab/i);
  assert.equal(writes, 0);
  supersede = false;
  await accept();
  assert.equal(writes, 1);
  // Another tab can start a pass after the final check while the worker
  // is persisting the local slot. Report the actual transaction result.
  const written = { head: { slot: 1 } };
  assert.equal(await view.commit(2, async () => {
    storage.setItem(TURN, 'another pass');
    return written;
  }), written);
  assert.equal(storage.getItem(TURN), 'another pass');
  await assert.rejects(view.commit(2, async () => { throw Error('local write failed'); }), /local write failed/);
});

test('a household upload checks the slot inside its turn, then rechecks the turn and account', async () => {
  const storage = local(); storage.sign(first);
  let sent = 0;
  const view = accountCopy({ storage, request: async () => {
    sent++;
    return Response.json({ ok: true, version: 2 });
  } });
  const copy = check => view.save(1, 'zNEW', check);
  await assert.rejects(copy(async () => {
    assert.ok(storage.getItem(TURN));
    throw Error('slot changed');
  }), /slot changed/);
  await assert.rejects(copy(async () => storage.setItem(TURN, 'lost')), /another tab/i);
  await assert.rejects(copy(async () => storage.sign(other)), /changed/);
  assert.equal(sent, 0);
  storage.sign(first);
  await copy(async () => assert.ok(storage.getItem(TURN)));
  assert.equal(sent, 1);
});

test('quota, throttling, expired sessions and lost answers never retry a write', async () => {
  const storage = local(); storage.sign(first);
  const calls = [];
  let status = 413;
  const request = async (path, init) => {
    assert.equal(path, '/account-api/household');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.headers['X-Account'], first);
    calls.push(init.method);
    if (!status) throw Error('connection lost');
    return Response.json({ ok: true, version: 3, body: 'zRECHECK' }, { status });
  };
  const view = accountCopy({ storage, request });
  await assert.rejects(view.save(2, 'z' + 'a'.repeat(MAX_BODY)), /Use Export/);
  assert.equal(calls.length, 0);
  for (const [code, expected] of [[413, /No room/], [429, /minute/], [401, /sign in/], [409, /changed/], [0, /No confirmation/]]) {
    status = code;
    await assert.rejects(view.save(2, 'zNEW'), expected);
  }
  status = 200;
  assert.equal((await view.read()).version, 3);
  assert.deepEqual(calls, ['PUT', 'PUT', 'PUT', 'PUT', 'PUT', 'GET']);
});
