import assert from 'node:assert/strict';
import test from 'node:test';
import { CAST, SITES, createStory, dialogue, journal, timeline } from '../experiments/exile/frontier/story/index.js';
import { conversation, decide, entries, noteMarket, noteWagon, validInquest } from '../experiments/exile/frontier/story/inquest.js';
import { goods, debit, give } from '../experiments/exile/frontier/progress.js';

import { createWorld,addPlayer,command,restore } from '../experiments/exile/frontier/simulation.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { context } from '../experiments/exile/frontier/life.js';
import { quote,residentSpot,freightQuote } from '../experiments/exile/frontier/economy.js';

import { PLACES } from '../experiments/exile/frontier/valley.js';

function fixture() {
  const seed = 47;
  const player = () => {
    const story = createStory({seed, difficulty: 'hearth'});
    story.opening = 'cart';
    return {story, stats:{charters:1}, bag:{grain:2,wool:3,wood:3,coin:13}};
  };
  const market = Object.fromEntries([...Object.keys(SITES), 'harbour'].map(site =>
    [site, Object.fromEntries([...goods,'coin'].map(k => [k, 15]))]));
  return {seed, day:1, players:{p1:player(),p2:player()}, market, built:{}, weather:'clear',
    caravan:{arrived:false, recalled:false, route:['hill','camp','mill'],key:'wool',count:5,consignments:[]}};
}
const here = (w, p, npc) => ({day:w.day, site:CAST.find(c=>c.id===npc).site, bag:p.bag, stats:p.stats});
function see(w,p,npc='mara') {
  const scene = conversation(w,p,npc,here(w,p,npc),'inquest');
  assert.equal(scene.topic,'inquest');
  assert.ok(scene.choices.length <= 4);
  assert.deepEqual(scene,JSON.parse(JSON.stringify(scene)));
  return scene;
}
function act(w,p,npc,match) {
  const scene = see(w,p,npc);
  const offer = scene.choices.find(c => typeof match === 'string' ? c.key===match : match.test(c.label));
  assert.ok(offer,scene.choices.map(c=>c.label).join(' | '));
  const out = decide(w,p,npc,offer.id,here(w,p,npc));
  assert.equal(out.ok,true,out.message);
  for(const key of ['cost','reward','xp']) assert.deepEqual(out[key],offer[key]);
  debit(p.bag,out.cost);
  give(p.bag,out.reward);
  assert.ok(validInquest(JSON.parse(JSON.stringify(w))), 'invalid checkpoint after '+offer.label);
  return out;
}
function reject(w,p,npc,choice,ctx=here(w,p,npc)) {
  const before = structuredClone(w);
  assert.equal(decide(w,p,npc,choice,ctx).ok,false);
  assert.deepEqual(w,before);
}
function load(w) {
  w.market.hill.wool -= 5;
  assert.ok(noteWagon(w));
  assert.equal(noteWagon(w),false);
}
function arrive(w,recalled=false) {
  const c=w.caravan;
  c.consignments=[{id:'p1',price:8},{id:'p2',price:7}];
  c.arrived=true;
  c.recalled=recalled;
  if(recalled) w.market.hill.wool+=5;
  else w.market.mill.wool+=7;
  assert.ok(noteWagon(w));
  c.consignments=[];
  assert.equal(noteWagon(w),false);
}
test('the first charter and a real mark are both necessary. A household chooses its own file',()=>{
  const w=fixture(), {p1,p2}=w.players;
  p1.stats.charters=0;
  const goals=()=>entries(w,p1,here(w,p1,'mara'));
  assert.deepEqual(entries(w,p2,here(w,p2,'mara')),journal(p2.story,here(w,p2,'mara')));
  load(w);
  const ctx=here(w,p1,'mara');
  assert.deepEqual(goals(),journal(p1.story,ctx));
  assert.deepEqual(conversation(w,p1,'mara',ctx),dialogue(p1.story,'mara',ctx));
  reject(w,p1,'mara',see(w,p2).choices[0].id);
  p1.stats.charters++;
  const take=see(w,p1).choices[0];
  assert.equal(goals().at(-1).optional,true);
  reject(w,p1,'mara',take.id,here(w,p1,'ivo'));
  act(w,p1,'mara',take.key);
  reject(w,p1,'mara',take.id);
  assert.equal(goals()[0].npc,'oda');
  assert.equal(p2.inquest,undefined);
  assert.equal(see(w,p1).choices.length,0);
  act(w,p1,'nell','copy');
  assert.equal(goals()[0].npc,'oda');
  assert.equal(see(w,p1,'nell').choices.length,0);
  w.day++;
  w.market.hill.wool=4;
  act(w,p1,'oda','copy');
  assert.equal(goals()[0].npc,'mara');
  assert.match(see(w,p1).text,/stood at 15 .*reads 10/);
  act(w,p1,'mara',/Loaded for the road · 5 out/);
  act(w,p1,'mara','post');
  assert.equal(p1.inquest.solved,1);
  assert.equal(goals().at(-1).done,true);
  assert.equal(see(w,p1).choices.length,0);
  assert.equal(p1.story.history[0].day,2);
});
test('public cargo excludes private parcels on both delivery and return. A copied tally survives changing stock',()=>{
  for(const recall of [false,true]){
    let w=fixture();
    load(w);
    arrive(w,recall);
    const file=see(w,w.players.p1).choices[0];
    act(w,w.players.p1,'mara',file.key);
    w=JSON.parse(JSON.stringify(w));
    const p=w.players.p1;
    act(w,p,'nell','copy');
    act(w,p,'oda','copy');
    const hearing=see(w,p);
    assert.match(hearing.text,/2 private parcels/);
    if(recall)assert.match(hearing.text,/Lambing Hill returned 2 private parcels directly to their owners/);
    assert.match(hearing.text,recall?/reads 15/:/reads 22/);
    const wrong=hearing.choices.find(c=>c.label.endsWith('7 in'));
    act(w,p,'mara',wrong.key);
    assert.equal(p.inquest.stage,'search');
    assert.equal(w.market.hill.coin,15);
    reject(w,p,'mara',wrong.id);
    act(w,p,'mara',recall?/Back from the road · 5 in/:/Delivered to market · 5 in/);
    const market=recall?w.market.hill:w.market.mill;
    const fee=see(w,p).choices.find(c=>c.key==='fee');
    market.coin=1;
    reject(w,p,'mara',fee.id);
    market.coin=15;
    const sum=market.coin+p.bag.coin;
    act(w,p,'mara','fee');
    assert.equal(market.coin+p.bag.coin,sum);
    assert.equal(market.coin,9);
    reject(w,p,'mara',fee.id);
    assert.equal(see(w,p).choices.length,0);
  }
});
test('Medicine inquiries keep the 2.0 item name only in the saved history',()=>{
  for(const outcome of ['post','fee','reserve']){
    const w=fixture(),p=w.players.p1;
    w.market.camp.salve++;
    assert.ok(noteMarket(w,'camp','salve',1,'trade'));
    act(w,p,'mara',/Medicine #1/);
    act(w,p,'tam','copy');
    act(w,p,'sefa','copy');
    act(w,p,'mara',/Counter purchase · 1 in/);
    p.bag.salve=1;
    const result=act(w,p,'mara',outcome);
    assert.match(p.story.history[0].text,/^Day 1 · Greywood Camp · Salve #1\. Counter purchase · 1 in\./);
    assert.equal(result.message,p.story.history[0].text.replace('Salve','Medicine'));
    assert.equal(timeline(p.story)[0].text,result.message);
    assert.ok(see(w,p).text.includes(result.message));
  }
});
test('the storm receipt uses the actual shortfall. Restocking costs goods and appears in the next inquiry',()=>{
  const w=fixture(), {p1,p2}=w.players;
  w.market.mill.grain=0;
  assert.equal(noteMarket(w,'mill','grain',-1,'storm'),false);
  w.weather='storm';
  assert.equal(noteMarket(w,'mill','grain',-1,'storm'),true);
  act(w,p1,'mara',/Barley/);
  act(w,p1,'nell','copy');
  act(w,p1,'sefa','copy');
  assert.match(see(w,p1).text,/stood at 1 .*reads 0/);
  act(w,p1,'mara',/Storm loss · 1 out/);
  const leave=see(w,p1).choices.find(c=>c.key==='reserve');
  p1.bag.grain=0;
  reject(w,p1,'mara',leave.id);
  p1.bag.grain=1;
  const out=act(w,p1,'mara','reserve');
  assert.equal(p1.bag.grain,0);
  assert.equal(w.market.mill.grain,1);
  assert.equal(out.signal.kind,'cargo');
  assert.equal(see(w,p1).choices.length,0);
  const take=see(w,p2).choices[0];
  act(w,p2,'mara',take.key);
  assert.equal(p2.inquest.file.kind,'aid');
  assert.equal(p2.inquest.file.before,0);
  w.day++;
  assert.equal(see(w,p1).choices.length,1);
});
test('a busy market keeps bounded records. Old offers expire but the household copy stays valid',()=>{
  const w=fixture(), {p1,p2}=w.players;
  w.market.harbour.wood--;
  assert.ok(noteMarket(w,'harbour','wood',-1,'trade'));
  const old=see(w,p1).choices[0];
  act(w,p1,'mara',old.key);
  for(let n=0;n<1000;n++){
    w.market.keep.iron++;
    assert.ok(noteMarket(w,'keep','iron',1,'trade'));
    w.market.keep.iron--;
    assert.ok(noteMarket(w,'keep','iron',-1,'trade'));
  }
  reject(w,p2,'mara',old.id);
  assert.equal(w.inquest.records.length,2);
  assert.ok(validInquest(w));
  act(w,p1,'ivo','copy');
  act(w,p1,'sefa','copy');
  act(w,p1,'mara',/Counter sale · 1 out/);
  act(w,p1,'mara','post');
  assert.equal(p1.inquest.file.site,'harbour');
});
test('corrupt records, signatures, future files and duplicated entries are refused',()=>{
  const w=fixture();
  load(w);
  act(w,w.players.p1,'mara',/Wool/);
  for(const spoil of [
    (b,q)=>q.file.day++, (b,q)=>q.file.kind='__proto__', (b,q)=>q.file.before++,
    (b,q)=>q.seen=4, (b,q)=>q.solved=-1, (b,q)=>q.stage='fee', (b,q)=>q.a='unbounded',
    b=>b.records.push(b.records[0]), b=>b.arrived=99, b=>b.records[0].site='toString',
    b=>b.records[0].key='coin', b=>b.records[0].private=7, b=>b.records[0].delta=-7,
    b=>b.records[0].extra='a', b=>b.serial++, b=>b.records=[null],
  ]){
    const copy=structuredClone(w);
    spoil(copy.inquest,copy.players.p1.inquest);
    assert.equal(validInquest(copy),false,String(spoil));
  }
});

test('real charter, market and worker authority allow one local settlement through a cold restore',()=>{
  let w=createWorld({seed:30,difficulty:'hearth'}), p=addPlayer(w,'p1');
  const other=addPlayer(w,'p2');
  const send=(kind,fields={})=>{
    const result=command(w,p.id,{kind,...fields});
    assert.ok(result.ok,result.message);
    return result;
  };
  const move=npc=>{ const {x,z}=residentSpot(w,npc);p.x=x;p.z=z; };
  const select=(topic,key,npc)=>{
    move(npc);
    const scene=conversation(w,p,npc,context(w,p),topic);
    const offer=scene.choices.find(c=>typeof key==='string'?c.key===key:key.test(c.label));
    assert.ok(offer,scene.choices.map(c=>c.label).join(' | '));
    return {choice:offer.id,npc};
  };
  for(const [id,keys] of [['opening','cart'],['bread','loan owed names wheels commons']]){
    for(const key of keys.split(' ')){
      const npc=entries(w,p,context(w,p)).find(row=>row.id===id&&!row.done).npc;
      send('choice',select(id,key,npc));
    }
  }
  assert.equal(p.stats.charters,1);
  move('mara');
  const stock=w.market.camp.wood;
  send('deal',{side:'sell',key:'wood',price:quote(w,p,'camp','wood').sell});
  assert.equal(w.market.camp.wood,stock+1);
  send('choice',select('inquest',/Timber/,'mara'));
  assert.equal(entries(w,p,context(w,p))[0].npc,'tam');
  assert.equal(entries(w,other,context(w,other)).some(row=>row.id==='inquest'),false);
  const smith=select('inquest','copy','tam');
  move('mara');
  assert.equal(command(w,p.id,{kind:'choice',...smith}).ok,false);
  move('tam');
  send('choice',smith);
  const snap=structuredClone(w);
  snap.players.p1.inquest.file.before++;
  assert.throws(()=>restore(JSON.stringify(snap)));
  w=restore(JSON.stringify(w));
  p=w.players.p1;
  send('choice',select('inquest','copy','sefa'));
  send('choice',select('inquest',/Counter purchase · 1 in/,'mara'));
  const settle=select('inquest','reserve','mara'), held=p.bag.wood;
  const claim=send('choice',settle);
  assert.equal(claim.signal.kind,'cargo');
  assert.equal(p.bag.wood,held-1);
  assert.equal(w.market.camp.wood,stock+2);
  assert.equal(command(w,p.id,{kind:'choice',...settle}).ok,false);
  const restored=restore(JSON.stringify(w));
  assert.equal(restored.players.p1.inquest.solved,1);
  assert.equal(restored.players.p2.inquest,undefined);
});

test('a real crossing settles privately held parcels before the next cart replaces it',()=>{
  for(const recalled of [false,true]){
    const w=createWorld({seed:1,difficulty:'hearth'}),p=addPlayer(w,'p1');
    const {x,z}=PLACES.hill;
    p.x=x;p.z=z;
    w.weather=recalled?'storm':'clear';
    w.naturalFlood=w.flood=recalled?.96:.01;
    const cargo=w.caravan.count,job=freightQuote(w,p);
    const before=w.market[recalled?'hill':'mill'].wool;
    assert.ok(command(w,p.id,{kind:'freight',...job}).ok);
    assert.ok(command(w,p.id,{kind:'rest'}).ok);
    assert.equal(w.day,2);
    const receipt=w.inquest.records.find(e=>e.kind===(recalled?'recall':'arrival'));
    assert.equal(receipt.private,1);
    assert.equal(receipt.before,before);
    assert.equal(receipt.delta,cargo+(recalled?0:1));
    assert.equal(p.bag.wool,recalled?1:0);
    // A traveller can shop after the wagon loads. Match the loading slip
    // itself so a later counter receipt cannot stand in for a missing load.
    const load=w.inquest.records.find(e=>e.kind==='load');
    assert.ok(load.id>receipt.id);
    assert.equal(load.day,2);
    assert.equal(load.site,'mill');
    assert.equal(load.site,w.caravan.route[0]);
    assert.equal(load.key,'grain');
    assert.equal(load.delta,-5);
    assert.equal(load.delta,-w.caravan.count);
    assert.equal(load.private,0);
    assert.deepEqual(restore(JSON.stringify(w)).inquest,w.inquest);
  }
});

test('Mara pays for the signed volume on delivery. The other household sees only the public count.',()=>{
  for(const [read,deliver,units,price] of [[3,3,2,10],[2,3,2,10],[3,4,3,26]]){
    let w=createWorld({seed:3,difficulty:'hearth'}),p=addPlayer(w,'p1');
    const send=a=>{
      const out=command(w,p.id,a);
      assert.ok(out.ok,'Day '+w.day+' · '+(a.action||a.kind)+' · '+out.message);
    };
    const restTo=day=>{
      while(w.day<day)send({kind:'rest'});
    };
    restTo(read);
    // A shortage brings a larger offer. Day 3 with ordinary stock is the
    // original two-unit case, directly from a fresh pack and two rests.
    if(units===3)w.market.camp.grain=3;
    const job={kind:'contract',npc:'mara'};
    send({...job,action:'read',day:w.day});
    assert.equal(p.pact.units,units);
    const id=p.pact.serial;
    send({...job,id,action:units===3?'raise':'sign',price});
    assert.equal(p.pact.held,price);
    restTo(deliver);
    w=restore(JSON.stringify(w));p=w.players.p1;
    const peer=addPlayer(w,'p2'),stream=downlink(peer.id),receive=receiver();
    const observe=()=>{
      const wire=JSON.stringify(stream.state(w));
      assert.ok(!wire.includes('Agreement kept · '+price+' crowns'));
      assert.ok(!wire.includes('set aside '+price+' crowns'));
      const observed=receive(JSON.parse(wire));
      assert.deepEqual(observed,JSON.parse(JSON.stringify(project(w,peer.id))));
      assert.equal(observed.players.p1.pact,undefined);
      assert.equal(observed.players.p1.lastPact,undefined);
      return observed.inquest;
    };
    const prior=observe(),before=w.market.camp.grain,balance=p.bag.coin;
    assert.ok(!prior.records.some(mark=>mark.kind==='agreement'));
    const request={...job,id,action:'deliver'};
    send(request);
    assert.equal(w.market.camp.grain,before+units);
    assert.equal(p.bag.coin,balance+price);
    assert.equal(p.lastPact.amount,price);
    const after=observe();
    assert.equal(after.serial,prior.serial+1);
    assert.deepEqual(after.records.at(-1),{
      id:after.serial,day:deliver,kind:'agreement',site:'camp',key:'grain',before,delta:units,private:0,
    });
    assert.deepEqual(restore(JSON.stringify(w)).inquest,after);
    assert.equal(command(w,p.id,request).ok,false);
    assert.deepEqual(w.inquest,after);
  }
});

test('a signed delivery is not the daily commission. Both remain evidence and have different volume rules.',()=>{
  for(const day of [1,2,3,4]){
    const w=fixture();
    w.day=day;
    for(const delta of [-2,0,1,2,3,4]){
      assert.equal(noteMarket(w,'camp','stone',delta,'order'),delta===(day===3?3:2));
      assert.equal(noteMarket(w,'camp','grain',delta,'agreement'),delta===2||delta===3);
      assert.equal(noteMarket(w,'harbour','grain',delta,'agreement'),false);
    }
    assert.equal(w.inquest.records.length,2);
    assert.ok(validInquest(w));
  }
  const w=fixture(),p=w.players.p1;
  w.day=3;
  w.market.camp.grain+=2;
  assert.ok(noteMarket(w,'camp','grain',2,'agreement'));
  const copy=structuredClone(w);
  copy.inquest.records[0].kind='order';
  assert.equal(validInquest(copy),false);
  act(w,p,'mara',/Barley/);
  act(w,p,'tam','copy');
  act(w,p,'sefa','copy');
  assert.match(see(w,p).text,/stood at 15 .*reads 17.*paid on delivery/);
  act(w,p,'mara',/Commission filled · 2 in/);
  assert.equal(p.inquest.stage,'search');
  act(w,p,'mara',/Agreement kept · 2 in/);
  act(w,p,'mara','post');
  assert.equal(p.inquest.solved,1);
});

test('all ten causes survive a cold save, a room snapshot and a delta. The next delivery replaces one mark.',()=>{
  const w=createWorld({seed:1,difficulty:'hearth'}),p=addPlayer(w,'p1');
  for(const flood of [.96,.01]){
    w.weather=flood>.5?'storm':'clear';
    w.naturalFlood=w.flood=flood;
    assert.ok(command(w,p.id,{kind:'rest'}).ok);
  }
  const peer=addPlayer(w,'p2'),stream=downlink(peer.id),receive=receiver();
  const view=()=>receive(JSON.parse(JSON.stringify(stream.state(w)))).inquest;
  view();
  const weather=w.weather;
  w.weather='storm';
  for(const [site,key,n,cause] of [
    ['mill','wood',-1,'storm'],['hill','wool',-1,'trade'],['mill','grain',1,'trade'],
    ['camp','stone',3,'order'],['camp','wood',-1,'gift'],['camp','grain',1,'aid'],['camp','grain',2,'agreement'],
  ]){
    w.market[site][key]+=n;
    assert.ok(noteMarket(w,site,key,n,cause),cause);
  }
  w.weather=weather;
  const kinds=()=>w.inquest.records.map(mark=>mark.kind).sort();
  const expected=['agreement','aid','arrival','grant','load','order','purchase','recall','sale','storm'];
  assert.deepEqual(kinds(),expected);
  assert.deepEqual(restore(JSON.stringify(w)).inquest,w.inquest);
  assert.deepEqual(project(w,peer.id).inquest,w.inquest);
  assert.deepEqual(view(),w.inquest);
  const prior=w.inquest.records.slice(0,-1);
  w.market.camp.grain+=3;
  assert.ok(noteMarket(w,'camp','grain',3,'agreement'));
  assert.deepEqual(kinds(),expected);
  assert.deepEqual(w.inquest.records.slice(0,-1),prior);
  assert.deepEqual(view(),w.inquest);
});
