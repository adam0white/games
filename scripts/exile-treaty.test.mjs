import test from 'node:test';
import { crossingTrip, ride } from './exile-timetable.mjs';
import { cartOffer } from '../experiments/exile/frontier/cart.js';
import { worldHistory } from '../experiments/exile/frontier/valley-news.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import assert from 'node:assert/strict';
import { storyText } from '../experiments/exile/frontier/story/flood.js';
import { CAST, createStory, family, journal, timeline, validHousehold } from '../experiments/exile/frontier/story/index.js';
import { conversation, decide, entries, settlement, speaker, treatyDawn, validTreaty } from '../experiments/exile/frontier/story/treaty.js';
import { command, connect, createWorld, addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { openWork } from '../experiments/exile/frontier/contracts.js';
import { quote, residentSpot } from '../experiments/exile/frontier/economy.js';
import { blocked, bearing, deltaAngle, distance, homeFor, PLACES, siteAt } from '../experiments/exile/frontier/valley.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { seaRoute } from '../experiments/exile/frontier/sea-chart.js';
import { seaLife, seaVisit } from '../experiments/exile/frontier/story/straits.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { context, interactions, nearby, travelCost } from '../experiments/exile/frontier/life.js';
import { available, debit, give } from '../experiments/exile/frontier/progress.js';

function valley() {
  const make = (id, title) => {
    const story = createStory({ difficulty: 'hearth' });
    story.opening = 'cart';
    return { id, title, story, stats: { charters: 0 }, visited: ['camp'],
      bag: { grain: 3, bread: 1, wood: 4, iron: 1, rope: 1, fish: 1, herb: 1, coin: 15 } };
  };
  return {
    day: 5, season: 'summer', weather: 'clear', built: {},
    market: { hill: { coin: 40, grain: 3 }, mill: { coin: 40 }, camp: { rope: 3 }, harbour: { fish: 7, rope: 1 } },
    players: { p1: make('p1','Art'), p2: make('p2','North'), p3: make('p3','Ash') },
  };
}
const here = (w, p, npc) => ({ day: w.day, bag: p.bag, stats: p.stats, site: speaker(w,npc)?.site ?? CAST.find(c=>c.id===npc)?.site });
function offers(w, p, npc) {
  const d = conversation(w,p,npc,here(w,p,npc),'treaty');
  assert.equal(d.topic,'treaty');
  assert.ok(d.choices.length <= 4);
  assert.deepEqual(JSON.parse(JSON.stringify(d)),d);
  return d.choices;
}
function offer(w, p, npc, key) {
  const list = offers(w,p,npc);
  const row = list.find(c=>c.key===key);
  assert.ok(row, npc+' has no '+key+' in '+list.map(c=>c.key).join(', '));
  return { npc, ...row };
}
function commit(w, p, quote) {
  const out=decide(w,p,quote.npc,quote.id,here(w,p,quote.npc));
  assert.equal(out.ok,true,quote.npc+' '+quote.key+' · '+out.message);
  for(const field of ['cost','reward','xp']) assert.deepEqual(out[field],quote[field]);
  debit(p.bag,out.cost);
  give(p.bag,out.reward);
  assert.ok(validTreaty(JSON.parse(JSON.stringify(w))),quote.npc+' '+quote.key);
  return out;
}
const act = (w,p,npc,key) => commit(w,p,offer(w,p,npc,key));
function refused(w,p,order,ctx=here(w,p,order.npc)) {
  const before=structuredClone(w);
  assert.equal(decide(w,p,order.npc,order.id,ctx).ok,false);
  assert.deepEqual(w,before);
}
function dawn(w,weather='clear') {
  w.day++;
  w.weather=weather;
  const signal=treatyDawn(w);
  const before=structuredClone(w);
  assert.equal(treatyDawn(w),null);
  assert.deepEqual(w,before);
  assert.ok(validTreaty(w),'integrity at Day '+w.day);
  return signal;
}
function completeCrews() {
  const w=valley(), {p1,p2,p3}=w.players;
  act(w,p1,'oda','farm');
  act(w,p2,'dena','quay');
  act(w,p3,'lev','both');
  act(w,p3,'oda','bread');
  act(w,p3,'lev','key');
  act(w,p3,'dena','key');
  dawn(w);
  const workshop=offer(w,p1,'dena','sill'),bed=offer(w,p2,'lev','tray');
  commit(w,p2,bed);
  commit(w,p1,workshop);
  const total=p1.bag.coin+w.market.hill.coin;
  act(w,p1,'nell','rent');
  assert.equal(p1.bag.coin+w.market.hill.coin,total);
  act(w,p2,'ivo','rope');
  const before=structuredClone(p3.bag);
  act(w,p3,'sefa','oars');
  assert.deepEqual(p3.bag,before);
  dawn(w);
  dawn(w);
  return w;
}

test('Thirteen Keys still points to a surviving sibling, then keeps that household’s account',()=>{
  const start=completeCrews();
  for(const [choice,host,other,site] of [
    ['farm','lev','dena','hill'],['quay','dena','lev','harbour'],
    ['both','lev','dena','harbour'],['road','dena','lev','camp']
  ]){
    const w=structuredClone(start),p=w.players.p2;
    act(w,p,'oda',choice);
    dawn(w);
    const row=(q=p)=>entries(w,q,here(w,q,'mara')).find(a=>a.id==='treaty');
    assert.equal(row().npc,host);
    const letter=offer(w,p,other,'letter'),stale=offer(w,p,host,'letter');
    w.ensemble={[host]:{unavailable:true}};
    assert.equal(row().npc,host);
    w.ensemble[host]={deceased:true};
    const before=structuredClone(w),q=row();
    assert.equal(q?.npc,other,choice);
    assert.equal(q.site,site);
    assert.equal(q.done,false);
    assert.ok(q.text.includes(speaker(w,other).name));
    assert.ok(!q.text.includes(speaker(w,host).name));
    if(choice==='road')assert.doesNotMatch(conversation(w,p,'oda',here(w,p,'oda'),'treaty').text,/Dena and Lev return/);
    assert.deepEqual(w,before);
    refused(w,p,stale);
    const current=offer(w,p,other,'letter');
    assert.equal(current.id,letter.id);
    assert.equal(current.xp,28);
    assert.doesNotMatch(current.detail,/Both siblings/);
    const receipt=commit(w,p,current);
    refused(w,p,current);
    assert.equal(row().done,true);
    assert.equal(row(w.players.p1).done,false);
    p.story.history=[]; // The 24 most recent replies no longer include the letter.
    w.ensemble[other]={deceased:true};
    assert.ok(row().text.includes(receipt.message));
    assert.ok(row().text.includes(speaker(w,other).name+'’s account'));
    const peer=row(w.players.p1);
    assert.ok(peer.done&&!peer.npc);
    assert.ok(!peer.text.includes(receipt.message));
    assert.equal(w.treaty.members.p1.letter,null);
    assert.ok(validTreaty(w));
  }
});

test('The first morning on two shores remembers a sibling lost before the vote took effect',()=>{
  for(const [writer,lost] of [['dena','lev'],['lev','dena']]){
    const w=completeCrews(),p=w.players.p2;
    act(w,p,'oda','both');
    w.ensemble={[lost]:{deceased:true}};
    dawn(w);
    const heard=conversation(w,p,writer,here(w,p,writer),'treaty').text;
    const {message}=act(w,p,writer,'letter');
    assert.ok(heard.includes(message));
    assert.match(message,writer==='dena'?/Lev used to/ : /I used to.*Dena/);
    assert.doesNotMatch(message,/Every seventh morning I put|Dena signs/);
    assert.equal(timeline(p.story)[0].text,message);
    p.story.history=[];
    w.ensemble[writer]={deceased:true};
    const row=entries(w,p,here(w,p,'mara')).find(q=>q.id==='treaty');
    assert.ok(row.text.includes(message));
  }
});

test('The road notice and the surviving writer’s account agree after a loss on the last night',()=>{
  const start=completeCrews();
  for(const [lost,writer] of [['dena','lev'],['lev','dena']]){
    const w=structuredClone(start),p=w.players.p2;
    act(w,p,'oda','road');
    w.ensemble={[lost]:{deceased:true}};
    const notice=dawn(w);
    assert.equal(notice.text,'The families take paid work downriver. Dena and Lev return with the carts.');
    assert.doesNotMatch(storyText(notice.text),/Dena|Lev/);
    const row=()=>entries(w,p,here(w,p,'mara')).find(q=>q.id==='treaty');
    assert.equal(row().npc,writer);
    const heard=conversation(w,p,writer,here(w,p,writer),'treaty').text;
    const reply=act(w,p,writer,'letter');
    assert.ok(heard.includes(reply.message));
    if(writer==='dena')assert.match(reply.message,/Lev taught me/);
    assert.equal(timeline(JSON.parse(JSON.stringify(p.story)))[0].text,reply.message);
    p.story.history=[];
    w.ensemble[writer]={deceased:true};
    assert.ok(row().text.includes(reply.message));
  }
});

test('the opening stays personal. The four-day clock starts with an explicit household commitment',()=>{
  const w=valley(),p=w.players.p1;
  p.story.opening=null;
  assert.deepEqual(entries(w,p,here(w,p,'mara')),journal(p.story,here(w,p,'mara')));
  assert.equal(conversation(w,p,'oda',here(w,p,'oda')).topics.some(t=>t.id==='treaty'),false);
  assert.equal(speaker(w,'__proto__'),null);
  assert.equal(speaker(w,'dena').site,'hill');
  assert.equal(settlement(w).stage,'waiting');
  assert.equal(treatyDawn(w),null);
  p.story.opening='cart';
  const start=offer(w,p,'oda','quay');
  refused(w,p,start,here(w,p,'ivo'));
  refused(w,w.players.p2,start);
  commit(w,p,start);
  refused(w,p,start);
  assert.equal(w.treaty.start,5);
  assert.equal(settlement(w).until,9);
  assert.equal(entries(w,w.players.p2,here(w,p,'mara')).at(-1).optional,true);
  const old=offer(w,p,'dena','key');
  dawn(w);
  assert.deepEqual(settlement(w).speakers.map(a=>a.site),['harbour','mill']);
  refused(w,p,old);
  assert.equal(conversation(w,p,'dena',{...here(w,p,'dena'),site:'hill'}),null);
  dawn(w);
  assert.deepEqual(settlement(w).speakers.map(a=>a.site),['harbour','hill']);
  dawn(w);
  assert.equal(settlement(w).stage,'vote');
  assert.ok(settlement(w).speakers.every(a=>a.site==='hill'));
  assert.equal(offers(w,p,'oda').filter(c=>!c.disabled).length,1);
  dawn(w);
  assert.equal(settlement(w).outcome,'road');
  assert.ok(settlement(w).speakers.every(a=>a.site==='camp'));
});

test('one receipt is enough for a crew. The same job cannot spend a second household’s goods',()=>{
  const w=valley(),{p1,p2}=w.players;
  act(w,p1,'oda','farm');
  act(w,p2,'dena','both');
  const fish=offer(w,p1,'oda','fish'),bread=offer(w,p2,'mara','bread');
  const before=structuredClone(p2.bag);
  assert.equal(commit(w,p1,fish).signal.kind,'smoke');
  refused(w,p2,bread);
  assert.deepEqual(p2.bag,before);
  dawn(w);
  const wood=offer(w,p2,'dena','sill');
  p2.bag.wood=0;
  refused(w,p2,wood);
  const both=offer(w,p2,'sefa','oars');
  refused(w,p2,both);
  act(w,p2,'dena','key');
  assert.ok(offer(w,p2,'sefa','oars').disabled);
  act(w,p2,'lev','key');
  assert.equal(offer(w,p2,'sefa','oars').disabled,'');
  assert.ok(offer(w,p1,'sefa','oars').disabled);
  assert.equal(w.treaty.jobs.table.by,p1.id);
});

test('a flooded quay points the other household to an available mooring, or confirms the first crew’s work held',()=>{
  const start=valley(),{p1,p2}=start.players;
  act(start,p1,'oda','quay');
  act(start,p2,'dena','quay');
  act(start,p1,'oda','bread');
  dawn(start);
  act(start,p2,'lev','tray');
  const lead=w=>entries(w,w.players.p2,here(w,w.players.p2,'mara')).find(q=>q.id==='treaty');
  assert.match(lead(start).text,/Long Quay/);
  assert.doesNotMatch(lead(start).text,/boat/);
  for(const method of [null,'rope','boat']){
    const w=structuredClone(start),{p1,p2}=w.players;
    if(method==='boat')w.built.boat=1;
    if(method)act(w,p1,'ivo',method);
    const signal=dawn(w,'storm');
    const next=lead(w);
    if(!method){
      assert.equal(next.npc,'ivo');
      assert.doesNotMatch(next.text,/visit|Long Quay|boat/);
      assert.match(signal.text,/two timber/);
      w.built.boat=1;
      assert.match(lead(w).text,/boat/);
      assert.deepEqual(offers(w,p2,'ivo').filter(q=>!q.disabled).map(q=>q.key).sort(),['boat','piles','rope']);
      act(w,p2,'ivo','piles');
    }else{
      assert.match(signal.text,method==='rope'?/double mooring held/:/chain held/);
      assert.equal(next.npc,'oda');
      assert.equal(offers(w,p2,'ivo').length,0);
    }
    dawn(w);
    act(w,p2,'oda','quay');
    dawn(w);
    assert.equal(settlement(w).outcome,'quay');
  }
});

test('a storm can erase the surveyed mark. A repair restores the choice, and another day cannot count it twice',()=>{
  const w=valley(),p=w.players.p1;
  act(w,p,'oda','quay');
  act(w,p,'oda','barley');
  dawn(w);
  refused(w,p,offer(w,p,'ivo','visit'));
  p.visited.push('harbour');
  act(w,p,'ivo','visit');
  act(w,p,'lev','mix');
  w.built.boat=1;
  const storm=dawn(w,'storm');
  assert.equal(storm.kind,'rain');
  assert.doesNotMatch(storm.text,/boat/);
  assert.match(storm.text,/two timber/);
  assert.deepEqual(offers(w,p,'ivo').filter(q=>!q.disabled).map(q=>q.key).sort(),['piles','rope']);
  assert.match(entries(w,p,here(w,p,'mara'))[0].text,/washed/);
  const noVisit=structuredClone(w);
  noVisit.players.p1.visited=['camp'];
  assert.equal(validTreaty(noVisit),false);
  const levee=structuredClone(w);
  levee.built.levee=1;
  assert.match(entries(levee,levee.players.p1,here(levee,levee.players.p1,'ivo'))[0].text,/levee/);
  act(levee,levee.players.p1,'ivo','levee');
  levee.built.levee=0;
  assert.equal(validTreaty(levee),false);
  dawn(w);
  refused(w,p,offer(w,p,'oda','quay'));
  act(w,p,'ivo','piles');
  act(w,p,'oda','quay');
  assert.equal(dawn(w,'storm').site,'harbour');
  assert.deepEqual(w.treaty.stock,{grain:0,fish:2,rope:-1});
  assert.equal(w.market.harbour.rope,0);
  const fish=w.market.harbour.fish;
  dawn(w,'storm');
  assert.equal(w.market.harbour.fish,fish);
  w.built.levee=1;
  dawn(w,'storm');
  assert.equal(w.market.harbour.fish,fish+2);
});

const denaRecords={
  farm:'Lev gave me a door with a lock on it. First evening I just sat inside and listened to the rain stay out.',
  quay:'My old bench came up in the net. I cut it into thirteen doorsteps. Lev says I should have made fourteen and kept one.',
  both:'Every seventh morning I put a new edge on Lev’s sickle. He doesn’t need it done that often. I like to see him.',
  road:'The southern yard pays a fair wage. I asked for a bench by the door. When Lev comes through with the team I can hear the bells.',
};

test('the same work enables four different decisions, stock changes and family accounts',()=>{
  const before=completeCrews();
  for(const [choice,hill,harbour,grain,fish,rope] of [
    ['farm',13,0,2,0,0],['quay',0,13,0,2,0],['both',7,6,1,1,0],['road',0,0,0,0,1],
  ]){
    const w=JSON.parse(JSON.stringify(before)),p=w.players.p2;
    act(w,p,'oda',choice);
    dawn(w);
    const outcome=settlement(w);
    assert.equal(outcome.outcome,choice);
    assert.equal(outcome.hill,hill);
    assert.equal(outcome.harbour,harbour);
    assert.deepEqual(outcome.stock,{grain,fish,rope});
    assert.equal(w.market.hill.grain,before.market.hill.grain+grain);
    assert.equal(w.market.harbour.fish,before.market.harbour.fish+fish);
    assert.equal(w.market.camp.rope,before.market.camp.rope+rope);
    const letter=offer(w,p,'dena','letter');
    const out=commit(w,p,letter);
    refused(w,p,letter);
    assert.equal(p.story.history[0].text,denaRecords[choice]);
    assert.notEqual(out.message,denaRecords[choice]);
    assert.equal(timeline(p.story)[0].text,out.message);
    assert.equal(p.story.history[0].speaker,'Dena');
    assert.equal(offers(w,p,'lev').length,0);
    assert.equal(w.treaty.members.p1.letter,null);
    assert.equal(entries(w,p,here(w,p,'mara')).at(-1).done,true);
    w.market.hill.grain=54;w.market.harbour.fish=52;w.market.camp.rope=49;
    dawn(w);
    assert.deepEqual([w.market.hill.grain,w.market.harbour.fish,w.market.camp.rope],[54,52,49]);
  }
});

test('concurrent ballots are independent and a revised vote replaces the old one. The families decide ties',()=>{
  const w=completeCrews(),{p1,p2,p3}=w.players;
  const a=offer(w,p1,'oda','farm'),b=offer(w,p2,'oda','quay');
  commit(w,p1,a);commit(w,p2,b);
  refused(w,p1,a);
  p1.online=false;
  const tied=structuredClone(w);
  dawn(tied);
  assert.equal(tied.treaty.outcome,'farm');
  const three=structuredClone(w);
  act(three,three.players.p3,'oda','both');
  dawn(three);
  assert.equal(three.treaty.outcome,'both');
  act(w,p3,'oda','farm');
  act(w,p3,'oda','quay');
  const late=offer(w,p3,'oda','both');
  dawn(w);
  assert.equal(w.treaty.outcome,'quay');
  refused(w,p3,late);
});

test('the barn empties at the vote. A traveller can finish the seed errand after the households leave.',()=>{
  const base=completeCrews();
  const scene=(w,npc,topic='bread')=>conversation(w,w.players.p1,npc,here(w,w.players.p1,npc),topic);
  function choose(w,npc,key,topic){
    const option=scene(w,npc,topic).choices.find(o=>o.key===key);
    assert.ok(option&& !option.disabled, npc+' · '+key);
    commit(w,w.players.p1,{npc,...option});
  }
  choose(base,'nell','seed');
  const barn=scene(base,'oda');
  assert.match(barn.text,/thirteen families/i);
  const old={npc:'oda',...barn.choices.find(o=>o.key==='meal')};
  const doors=new Set(),voices=new Set();
  for(const route of ['farm','quay','both','road']){
    const w=structuredClone(base),p=w.players.p1;
    act(w,w.players.p2,'oda',route);
    dawn(w);
    refused(w,p,old);
    const dry=scene(w,'oda');
    assert.ok(!dry.text.includes('under that roof'));
    assert.deepEqual(dry.choices.map(o=>o.cost),barn.choices.map(o=>o.cost));
    voices.add(dry.text);
    const row=entries(w,p,here(w,p,'oda')).find(q=>q.id==='bread');
    assert.equal(row.title,dry.title);
    choose(w,'oda','meal');
    doors.add(scene(w,'mara').text);
    choose(w,'mara','names');
    choose(w,'sefa','wheels');
    choose(w,'nell','commons');
    assert.equal(p.story.endings.bread,'commons');
    choose(w,'ivo','light','river');
    choose(w,'ren','wood','river');
    choose(w,'ivo','three','river');
    assert.ok(!scene(w,'oda','river').text.includes('thirteen houses'));
  }
  assert.equal(voices.size,4);
  assert.equal(doors.size,4);
});

test('each crew can rely on the public works. A missing building invalidates the corresponding receipt.',()=>{
  const w=valley(),p=w.players.p1;
  act(w,p,'oda','both');
  act(w,p,'oda','bread');
  dawn(w);
  for(const [npc,method] of [['nell','field'],['ivo','boat'],['dena','forge'],['lev','granary'],['sefa','bridge']]){
    refused(w,p,offer(w,p,npc,method));
    w.built[method]=1;
    act(w,p,npc,method);
    const absent=structuredClone(w);
    absent.built[method]=0;
    assert.equal(validTreaty(absent),false,method);
  }
  dawn(w);dawn(w);
  act(w,p,'oda','both');
  dawn(w);
  assert.equal(w.treaty.outcome,'both');
});

test('restore checks the actual jobs, day of consent, household identities, ballot and settlement',()=>{
  const w=completeCrews();
  act(w,w.players.p1,'oda','both');
  dawn(w);
  for(const corrupt of [
    t=>t.outcome='farm', t=>t.start--, t=>t.last++, t=>t.gale=-1,
    t=>t.members.p4=t.members.p1, t=>t.members.p1.joined=t.last,
    t=>t.members.p3.heard=1,t=>t.members.p2.vote='toString',t=>t.members.p2.letter='oda',
    t=>t.stock.grain=2,t=>t.stock.unknown=3,t=>t.jobs.extra={},t=>t.jobs.berth.by='p9',
    t=>t.jobs.table.generation=0,t=>t.jobs.seeds.generation=2,
    t=>delete t.jobs.field,t=>t.jobs.seeds.method='fence',t=>t.jobs.seeds.day=t.start,t=>t.jobs.table=null,
  ]){
    const copy=structuredClone(w);
    corrupt(copy.treaty);
    assert.equal(validTreaty(copy),false,String(corrupt));
  }
});

// Follow a short route over the real walkable surface. Only normal movement
// intents reach the authority. No coordinates, supplies or counters are set.
function walk(w,p,npc) {
  const close=()=>npc==='harbour'?siteAt(p)==='harbour'&&!p.swimming:nearby(w,p,npc);
  if (close()) return;
  const goal=npc==='harbour'?PLACES.harbour:npc==="home"?homeFor(npc):residentSpot(w,npc);
  const queue=[{x:p.x,z:p.z,steps:0,rank:0}], seen=new Set();
  let path;
  for(let count=0;queue.length&&count<6000;count++){
    queue.sort((a,b)=>b.rank-a.rank);
    const here=queue.pop();
    if(distance(here,goal)<2.5){path=here;break}
    for(const dx of [-1,0,1]) for(const dz of [-1,0,1]){
      if(!dx&&!dz)continue;
      const x=here.x+dx,z=here.z+dz,key=Math.round(x)+':'+Math.round(z);
      if(seen.has(key)||blocked(w,x,z,.67)||blocked(w,x-dx*.5,z-dz*.5,.6))continue;
      seen.add(key);
      const steps=here.steps+Math.hypot(dx,dz);
      queue.push({x,z,steps,rank:steps+distance({x,z},goal)*1.4,previous:here});
    }
  }
  assert.ok(path,'no route to '+npc);
  const steps=[];
  for(let point=path;point.previous;point=point.previous)steps.push(point);
  for(const point of steps.reverse()){
    for(let t=0;t<80&&distance(p,point)>.27;t++){
      if(close())return;
      tick(w,{[p.id]:{x:point.x-p.x,z:point.z-p.z,sprint:true}});
    }
    assert.ok(distance(p,point)<=.27,'blocked on the way to '+npc + ' on day ' + w.day);
  }
  assert.ok(close(),'could not reach '+npc);
}

test('one traveller walks the whole season from a fresh pack, sleeps four times and can choose every outcome',()=>{
  let w=createWorld({seed:1,difficulty:'hearth'}), p=addPlayer(w,'p1');
  const send=(kind,data={})=>{
    const out=command(w,p.id,{kind,...data});
    assert.ok(out.ok,kind+' · '+out.message);
    return out;
  };
  function sign(npc,key,topic='treaty'){
    walk(w,p,npc);
    assert.ok(interactions(w,p).some(i=>i.kind==='talk'&&i.npc===npc),'missing interaction with '+npc);
    const d=conversation(w,p,npc,context(w,p),topic);
    const option=d.choices.find(c=>c.key===key);
    assert.ok(option,npc+' '+key+' · '+d.choices.map(c=>c.key).join(', '));
    return send('choice',{npc,choice:option.id});
  }
  function rest(){
    const day=w.day;
    send('rest');
    assert.equal(w.day,day+1);
    w=restore(JSON.stringify(w));p=w.players.p1;
  }
  sign('mara','cart','opening');
  sign('oda','both');
  sign('oda','bread');
  sign('dena','key');
  sign('lev','key');
  rest();
  const cold=structuredClone(w);
  cold.treaty.members.p1.heard=12;
  assert.throws(()=>restore(JSON.stringify(cold)));
  sign('dena','sill');
  sign('lev','tray');
  sign('nell','rent');
  sign('ivo',w.treaty.gale?'piles':'visit');
  sign('sefa','oars');
  // The river has flooded the fort road. Walk back to camp for the hill cart.
  assert.equal(cartOffer(w,p,'hill')?.wait,'Flooded road');
  walk(w,p,'mara');
  assert.equal(siteAt(p),'camp');
  ride(w,p,'hill');
  rest();rest();
  assert.equal(w.day,4);
  const snapshot=JSON.stringify(w);
  for(const route of ['farm','quay','both','road']){
    w=restore(snapshot);p=w.players.p1;
    sign('oda',route);
    rest();
    assert.equal(w.treaty.outcome,route);
    const summary=worldHistory(w);
    assert.match(summary,{farm:/Thirteen families farm/,quay:/Thirteen families live/,
      both:/Seven households stay high/,road:/families take paid work/}[route]);
    assert.equal(worldHistory(project(w,'p1')),summary,'the history reports the decision without private ballots');
    assert.equal(p.stats.kills,0);
    assert.equal(p.stats.duels,0);
    const note=sign('dena','letter');
    assert.equal(note.xp,28);
    const restored=restore(JSON.stringify(w)).players.p1.story;
    assert.equal(restored.history[0].text,p.story.history[0].text);
    assert.equal(timeline(restored)[0].text,note.message);
    assert.equal(restored.history[0].text,denaRecords[route]);
    assert.equal(note.message,storyText(denaRecords[route]));
    if(route==='road')assert.match(note.message,/Lev taught me/);
  }
});

test('two households can work on different shores. A signed vote survives departure, settlement and reconnect',()=>{
  let w=createWorld({seed:4,difficulty:'hearth'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  const send=(p,kind,fields={})=>{
    const out=command(w,p.id,{kind,...fields});
    assert.ok(out.ok,kind+' · '+out.message);
    return out;
  };
  function ask(p,npc,key,topic='treaty'){
    walk(w,p,npc);
    const d=conversation(w,p,npc,context(w,p),topic);
    const option=d.choices.find(c=>c.key===key);
    assert.ok(option,npc+' '+key);
    return {npc,choice:option.id};
  }
  const sign=(p,npc,key,topic)=>send(p,'choice',ask(p,npc,key,topic));
  function together(){
    const today=w.day;
    send(a,'rest');
    assert.equal(w.day,today);
    send(b,'rest');
    assert.equal(w.day,today+1);
  }
  for(const p of [a,b])sign(p,'mara','cart','opening');
  sign(a,'oda','farm'); sign(b,'oda','quay');
  const bread=ask(a,'oda','bread'),fish=ask(b,'oda','fish');
  const held=b.bag.fish;
  send(a,'choice',bread);
  assert.equal(command(w,b.id,{kind:'choice',...fish}).ok,false);
  assert.equal(b.bag.fish,held);
  sign(b,'lev','key');sign(b,'dena','key');
  together();
  const bench=ask(a,'dena','sill'), beds=ask(b,'lev','tray');
  assert.equal(w.day,2);
  send(b,'choice',beds);send(a,'choice',bench);
  sign(a,'ivo','visit');
  sign(b,'nell','rent');
  sign(b,'sefa','oars');
  for(const p of [a,b]) ride(w,p,'hill');
  together();together();
  const stream=downlink(a.id),decode=receiver();
  const packet=(force=false)=>JSON.parse(JSON.stringify(stream.state(w,force)));
  function checkBoard(tally,force=false){
    const update=packet(force);
    if(!force)assert.ok(update.update);
    const view=decode(update),first=view.players.p1;
    assert.deepEqual(view.treaty,project(w,a.id).treaty);
    assert.deepEqual(view.treaty.members.p1,w.treaty.members.p1);
    assert.deepEqual(view.treaty.members.p2,{plan:'quay'});
    assert.deepEqual(view.treaty.jobs,w.treaty.jobs);
    assert.deepEqual(view.treaty.tally,tally);
    const reverse=project(w,b.id).treaty;
    assert.deepEqual(reverse.members.p1,{plan:'farm'});
    assert.deepEqual(reverse.members.p2,w.treaty.members.p2);
    assert.deepEqual(reverse.tally,tally);
    const scene=(world,player)=>conversation(world,player,'oda',context(world,player),'treaty');
    const publicHearing=scene(view,first),privateHearing=scene(w,w.players.p1);
    assert.equal(publicHearing.topic,'treaty');
    assert.deepEqual(publicHearing,privateHearing);
    assert.ok(publicHearing.text.includes('The high farms '+tally.farm));
    assert.ok(publicHearing.text.includes('Two shores '+tally.both));
    assert.ok(!Object.hasOwn(w.treaty,'tally'));
  }
  const tie={farm:1,quay:0,both:1,road:0};
  checkBoard({farm:0,quay:0,both:0,road:0},true);
  const high=ask(a,'oda','farm'),split=ask(b,'oda','both');
  send(a,'choice',high);
  checkBoard({...tie,both:0});
  send(b,'choice',split);
  checkBoard(tie);
  const withTally=structuredClone(w);
  withTally.treaty.tally={...tie,road:99};
  assert.throws(()=>restore(JSON.stringify(withTally)));
  sign(b,'oda','farm');
  packet(); // Drop the interim change. The next delta must ask for a fresh snapshot.
  sign(b,'oda','both');
  assert.equal(decode(packet()),null);
  checkBoard(tie,true);
  assert.ok(connect(w,b.id,false));
  send(a,'rest');
  assert.equal(w.day,5);
  w=restore(JSON.stringify(w));
  assert.equal(w.treaty.outcome,'both');
  assert.equal(w.treaty.jobs.bench.by,a.id);
  assert.equal(w.treaty.jobs.seeds.by,b.id);
  assert.ok(connect(w,b.id,true));
  sign(w.players.p1,'lev','letter');
  sign(w.players.p2,'dena','letter');
  assert.equal(w.players.p1.story.history[0].speaker,'Lev');
  assert.equal(w.players.p2.story.history[0].speaker,'Dena');
  assert.equal(restore(JSON.stringify(w)).treaty.outcome,'both');
  checkBoard(tie,true);
});

function speak(w,p,topic,key,npc){
  walk(w,p,npc);
  const ctx=context(w,p);
  const d=conversation(w,p,npc,ctx,topic);
  assert.equal(d.topic,topic);
  assert.ok(d.topics.some(row=>row.id===topic));
  const selected=d.choices.find(c=>c.key===key);
  assert.ok(selected,topic+' · '+key);
  const result=command(w,p.id,{kind:'choice',npc,choice:selected.id});
  assert.equal(result.ok,true,topic+' · '+key+' · '+result.message);
}
function follow(w,p,id,sequence){
  for(const key of sequence.split(' ')){
    const quest=entries(w,p,context(w,p)).find(row=>row.id===id&&!row.done);
    assert.ok(quest,id+' unavailable');
    speak(w,p,id,key,quest.npc);
  }
}

test('the three peaceful charters and a private succession stay playable while the room hosts two public cases',()=>{
  let w=createWorld({seed:4,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const pick=(...args)=>speak(w,p,...args);
  const path=(...args)=>follow(w,p,...args);
  path('opening','cart');
  const founder=p.title;
  pick('treaty','farm','oda');
  pick('treaty','bread','oda');
  path('bread','loan owed names wheels commons');
  walk(w,p,'mara');
  const file=conversation(w,p,'mara',context(w,p),'inquest').choices[0];
  assert.ok(file);
  pick('inquest',file.key,'mara');
  path('river','light wood three lease mix ferries');
  path('crown','grain scrap ring petition hour assembly');
  assert.equal(p.stats.charters,3);
  const shared=structuredClone(w.treaty),caseFile=structuredClone(p.inquest);
  for(const key of ['apprentice','plan'])pick('home',key,'home');
  // A fresh agreement may arrive after a player has been shown the signature.
  // Both a quoted job and a signed purse survive save/restore and block it.
  const ready=JSON.stringify(w);
  const job=CAST.map(({id})=>openWork(w,p,id)).find(Boolean);
  assert.ok(job);
  const signature=conversation(w,p,'home',context(w,p),'home').choices.find(c=>c.key==='sign').id;
  for(const signed of [false,true]){
    w=restore(ready);p=w.players.p1;
    const npc=job.npc;
    walk(w,p,npc);
    const send=(action,fields)=>command(w,p.id,{kind:'contract',npc,action,...fields});
    assert.ok(send('read',{day:w.day}).ok);
    const id=p.pact.serial;
    if(signed)assert.ok(send('sign',{id,price:p.pact.wage}).ok);
    walk(w,p,'home');
    w=restore(JSON.stringify(w));p=w.players.p1;
    const before=structuredClone(p.story);
    const denied=command(w,p.id,{kind:'choice',npc:'home',choice:signature});
    assert.ok(!denied.ok);
    assert.match(denied.message,/delivery agreement/);
    assert.deepEqual(p.story,before);
    assert.ok(send('release',{id}).ok);
    assert.ok(command(w,p.id,{kind:'choice',npc:'home',choice:signature}).ok);
  }
  w=restore(ready);p=w.players.p1;
  pick('home','sign','home');
  w=restore(JSON.stringify(w));p=w.players.p1;
  assert.equal(p.story.generation,2);
  assert.deepEqual(w.treaty,shared);
  assert.deepEqual(p.inquest,caseFile);
  assert.equal(p.stats.kills,0);
  assert.equal(speaker(w,'dena').age,38);
  assert.equal(speaker(w,'lev').age,32);
  walk(w,p,'mara');
  const report=conversation(w,p,'mara',context(w,p),'treaty');
  assert.notEqual(p.title,founder);
  assert.ok(report.text.includes(founder+' provided supper.'),report.text);
  assert.equal(report.text.includes(p.title+' provided supper.'),false);
  const other=structuredClone(w), neighbour=addPlayer(other,'p2');
  speak(other,neighbour,'opening','cart','mara');
  speak(other,neighbour,'treaty','farm','mara');
  const peer=project(other,neighbour.id);
  assert.ok(!peer.players.p1.story.lineage);
  const projected=conversation(peer,peer.players.p2,'mara',context(peer,peer.players.p2),'treaty');
  assert.ok(projected.text.includes('An earlier household provided supper.'));
  pick('home','letter','home');
  pick('home','carry','home');
  w=restore(JSON.stringify(w));p=w.players.p1;
  const note=entries(w,p,context(w,p)).find(row=>row.id==='letter');
  assert.ok(note);
  pick('letter','work',note.npc);
  assert.equal(restore(JSON.stringify(w)).players.p1.story.legacy.letter.answer,'work');
  assert.equal(p.story.generation,2);
});

test('Mara returns after 22 years. Only the active heir earns the new fare and can sell at the better price.',()=>{
  let w=createWorld({seed:4,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const tell=(topic,key,id='mara')=>speak(w,p,topic,key,id);
  const act=(who,kind,fields={})=>{
    const response=command(w,who.id,{kind,...fields});
    assert.ok(response.ok,kind+' · '+response.message);
  };
  const buy=key=>act(p,'deal',{key,side:'buy',price:quote(w,p,'camp',key).buy});
  tell('opening','cart');
  tell('personal','0');
  act(p,'rest');
  tell('personal','1');
  buy('wood');buy('wood');
  tell('favour','help');
  tell('table','open');
  follow(w,p,'bread','loan owed names wheels commons');
  follow(w,p,'river','light wood three lease mix ferries');
  follow(w,p,'crown','grain scrap ring petition hour assembly');
  for(const key of ['apprentice','plan','sign'])tell('home',key,'home');
  w=restore(JSON.stringify(w));p=w.players.p1;
  assert.equal(family(p.story).table.npc,'home');
  assert.match(conversation(w,p,'home',context(w,p),'table').text,/Mara, now 61/);
  follow(w,p,'table','joint');
  const neighbour=addPlayer(w,'p2');
  const ids=conversation(w,p,'mara',context(w,p),'table').choices;
  const accepted=ids.find(q=>q.key==='share');
  assert.ok(accepted.disabled);
  act(p,'post',{key:'wood',count:1,want:'grain',amount:1});
  act(neighbour,'accept',{id:w.offers[0].id});
  assert.equal(p.stats.passiveTrade,1);
  walk(w,p,'mara');
  const share={kind:'choice',npc:'mara',choice:accepted.id};
  assert.equal(command(w,p.id,share).ok,false);
  buy('grain');
  const baseline=quote(w,neighbour,'camp','salve').sell;
  assert.equal(quote(w,p,'camp','salve').sell,baseline);
  assert.ok(command(w,p.id,share).ok);
  assert.equal(command(w,p.id,share).ok,false);
  assert.equal(quote(w,p,'camp','salve').sell,baseline+1);
  assert.equal(quote(w,neighbour,'camp','salve').sell,baseline);
  assert.equal(family(neighbour.story).table,null);
  const before=p.bag.coin;
  act(p,'deal',{side:'sell',key:'salve',price:baseline+1});
  assert.equal(p.bag.coin,before+baseline+1);
  const seen=restore(JSON.stringify(w)).players.p1.story;
  assert.match(family(seen).table.text,/Rowan and Mara left us a blue ticket/);
  assert.match(family(seen).table.text,/geese/);
  const faked=structuredClone(w);
  faked.players.p1.story.lineage[0].table.mark+=2;
  assert.throws(()=>restore(JSON.stringify(faked)));
});

test('Long winter permits six charters in two generations through travel, stew, rest and trade',()=>{
  let w=createWorld({seed:4,difficulty:'winter'}),p=addPlayer(w,'p1');
  assert.ok(command(w,p.id,{kind:'craft',id:'meal'}).ok);
  function pick(id,key,npc='home'){
    for(const id of ['wind','rider','guide'])if(available(p)&&!p.skills.includes(id)){
      assert.ok(command(w,p.id,{kind:'study',id}).ok);
    }
    const site=npc==='home'?'camp':CAST.find(c=>c.id===npc).site;
    // A first visit means walking. Leave camp with enough warmth for the longer leg.
    const firstVisit=!p.visited.includes(site);
    if(p.warmth<(firstVisit?75:45)&&p.skills.includes('guide')){
      if(travelCost(w,p,'camp'))ride(w,p,'camp');
      for(let i=0;i<600&&p.warmth<95;i++)tick(w);
      assert.ok(p.warmth>=95,'The hearth should warm the traveller');
    }
    if(travelCost(w,p,site))ride(w,p,site);
    if(p.warmth<65&&p.bag.meal)assert.ok(command(w,p.id,{kind:'use',key:'meal'}).ok);
    for(let i=0;i<60&&p.until>w.tick;i++)tick(w);
    walk(w,p,npc);
    if(p.hunger<65&&p.bag.bread)assert.ok(command(w,p.id,{kind:'use',key:'bread'}).ok);
    for(let i=0;i<60&&p.until>w.tick;i++)tick(w);
    const scene=conversation(w,p,npc,context(w,p),id);
    assert.equal(scene.topic,id);
    const choice=scene.choices.find(c=>c.key===key);
    assert.ok(choice,npc+' · '+id+' · '+key);
    const answer=command(w,p.id,{kind:'choice',npc,choice:choice.id});
    assert.ok(answer.ok,w.day+' · '+key+' · '+answer.message);
  }
  function path(id,keys) {
    for(const key of keys.split(' ')){
      const entry=entries(w,p,context(w,p)).find(q=>q.id===id&&!q.done);
      assert.ok(entry);
      pick(id,key,entry.npc);
    }
  }
  path('opening','cart');
  path('bread','loan owed names wheels commons');
  path('crown','grain scrap ring petition hour charter assembly');
  path('river','riders scout three lease back beds ferries');
  assert.equal(p.stats.charters,3);
  for(const action of ['tenant','plan','sign','letter','carry'])pick('home',action);
  w=restore(JSON.stringify(w));p=w.players.p1;
  const note=entries(w,p,context(w,p)).find(q=>q.id==='letter');
  pick('letter','work',note.npc);
  assert.equal(p.story.generation,2);
  if(travelCost(w,p,'camp'))ride(w,p,'camp');
  assert.ok(command(w,p.id,{kind:'rest'}).ok);
  for(const [key,need] of [['wood',2],['grain',3]]){
    for(let i=p.bag[key];i<need;i++){
      const price=quote(w,p,'camp',key).buy;
      const sale=command(w,p.id,{kind:'deal',side:'buy',key,price});
      assert.ok(sale.ok,sale.message);
    }
  }
  path('bread','pool benches return commons');
  path('crown','family vote food assembly');
  path('river','high crew crew ferries');
  assert.equal(p.stats.charters,6);
  pick('assembly','2');
  const shifts=p.stats.harvest+p.stats.trade-p.stats.passiveTrade+p.stats.craft+p.stats.build;
  assert.equal(p.story.pledge.work,shifts);
  w=restore(JSON.stringify(w));p=w.players.p1;
  const future=structuredClone(w);
  future.players.p1.story.pledge.work++;
  assert.equal(validHousehold(future.players.p1.story),true);
  assert.equal(validHousehold(future.players.p1.story,future.players.p1),false);
  assert.throws(()=>restore(JSON.stringify(future)));
  pick('assembly','withdraw');
  assert.equal(restore(JSON.stringify(w)).players.p1.story.council.support,1);
  assert.equal(p.stats.falls,0);
  assert.equal(p.stats.kills,0);
  assert.equal(p.stats.duels,0);
  assert.equal(w.enemies.length,0);
});

// Start at the camp and return to it between voyages. All inventory, time,
// positions, discoveries, charters and ages come from the room authority.
test('An heir carries a sealed crate through a second survey and trades a real import discount for daily bread',()=>{
  let w=createWorld({seed:4,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const reopen=()=>{w=restore(JSON.stringify(w));p=w.players.p1;};
  function act(kind,fields={}){
    const r=command(w,p.id,{kind,...fields});
    assert.ok(r.ok,kind+' · '+(fields.id||'')+' · '+r.message);
    return r;
  }
  follow(w,p,'opening','cart');
  follow(w,p,'bread','loan owed names wheels commons');
  follow(w,p,'river','light wood three lease mix ferries');
  follow(w,p,'crown','grain scrap ring petition hour assembly');
  for(const id of ['wind','rider','guide'])act('study',{id});
  ride(w,p,'camp');
  walk(w,p,'harbour');
  crossingTrip(w,p,{kind:'passage'});

  let site='roads';
  function foot(inland){
    const route=[...ISLANDS[site].trail];
    if(!inland)route.reverse();
    for(const point of route){
      for(let i=0;distance(p,point)>.38;i++){
        assert.ok(i<160,'The path is blocked at '+site);
        tick(w,{p1:{x:point.x-p.x,z:point.z-p.z,sprint:true}});
      }
    }
  }
  function cross(to){
    act('course',{id:to});
    act('sail',{id:site});
    const route=seaRoute(w,p,to);
    assert.ok(route.length>=2,'No sailing route from '+site+' to '+to);
    for(const mark of route.slice(1)){
      const approach=mark===route.at(-1)?7:2;
      for(let i=0;distance(p,mark)>approach;i++){
        assert.ok(i<1800,'The course is blocked from '+site+' to '+to);
        const turn=deltaAngle(p.yaw,bearing(p,mark));
        const trim=Math.abs(turn)<.46?Math.min(1,distance(p,mark)/9):0;
        tick(w,{p1:{x:2.5*turn,z:-trim,sprint:true}});
      }
    }
    act('land',{id:to});
    site=to;
  }
  function hear(key){
    const choice=seaVisit(w,p,site).choices.find(c=>c.key===key);
    assert.ok(choice,site+' · '+key);
    return act('straits',{id:site,choice:choice.id});
  }
  const ledger=()=>portLedger(w,p,site);
  function load(){
    const {run}=ledger();
    act('quaytrade',{id:site,method:'load',to:run.to,day:run.day});
  }
  function deliver(extra){
    const docket=p.cargo;
    const {bread,coin}=p.bag;
    cross(docket.to);
    act('quaytrade',{id:site,method:'deliver',from:docket.from,day:docket.day});
    assert.equal(p.bag.coin,coin+docket.fee);
    assert.equal(p.bag.bread,bread+extra);
    assert.equal(p.cargo,null);
  }
  function survey(stops,ending,priceChange){
    foot(true);
    if(ending==='charter')hear('raise');
    else {
      hear('renew');
      assert.equal(seaLife(w,p).ending,'charter');
      assert.match(seaVisit(w,p,'roads').text,/Your household/);
    }
    hear('roll');
    foot(false);
    for(const [to,key] of Object.entries(stops)){
      cross(to);
      foot(true);
      hear(key);
      foot(false);
    }
    cross('roads');
    foot(true);
    hear('guide');
    const before=ledger().items;
    assert.equal(hear(ending).ending,ending);
    const after=ledger().items;
    for(const row of before){
      const fresh=after.find(i=>i.key===row.key);
      assert.equal(fresh.price-row.price,row.local?0:priceChange,row.key);
    }
    assert.equal(seaLife(w,p).ending,ending);
  }

  survey({green:'voices',light:'order',arch:'log',salt:'weight'},'charter',-1);
  foot(false);
  const item=ledger().items.find(i=>!i.local&&i.n&&i.price<=p.bag.coin);
  assert.ok(item,'The quay should still have an affordable import');
  const {coin}=p.bag,trades=p.stats.trade;
  act('quaytrade',{id:site,method:'buy',key:item.key,price:item.price});
  assert.equal(p.bag.coin,coin-item.price);
  assert.equal(p.stats.trade,trades+1);
  load();
  const crate=structuredClone(p.cargo);
  crossingTrip(w,p,{kind:'packet',id:site});
  ride(w,p,'camp');
  for(const key of ['tenant','plan','sign'])speak(w,p,'home',key,'home');
  reopen();
  assert.equal(p.story.generation,2);
  assert.deepEqual(p.cargo,crate);
  assert.deepEqual(w.signals,['roads']);
  assert.equal(seaLife(w,p).fare,1);
  ride(w,p,'harbour');
  crossingTrip(w,p,{kind:'passage'});
  survey({salt:'gauge',arch:'crew',light:'rope',green:'marks'},'commons',1);
  assert.equal(p.stats.landings,5);
  assert.equal(seaLife(w,p).fare,0);
  act('rest');
  reopen();
  assert.deepEqual(p.cargo,crate);
  const morning=w.day;
  foot(false);
  deliver(1);
  load();
  deliver(0);
  assert.equal(w.day,morning);
  foot(true);
  act('rest');
  foot(false);
  load();
  deliver(1);
  reopen();
  assert.equal(p.stats.shipments,3);
  assert.equal(p.stats.kills+p.stats.falls+p.stats.duels,0);
});

test('staking dry plots gives the families a choice of land, not a settled tenancy',()=>{
  const w=valley(),p=w.players.p1;
  const ask=()=>conversation(w,p,'oda',here(w,p,'oda'),'treaty');
  const row=(id,who=p)=>entries(w,who,here(w,who,'oda')).find(q=>q.id===id);
  const original=ask().text;
  for(const [npc,key] of [['ivo','light'],['ren','wood'],['ivo','three'],['oda','plots'],['ivo','reeds']]){
    const option=conversation(w,p,npc,here(w,p,npc),'river').choices.find(o=>o.key===key);
    assert.ok(option&&!option.disabled,npc+' · '+key);
    commit(w,p,{npc,...option});
    if(key==='plots')assert.match(ask().text,/stakes/);
  }
  assert.match(row('river').text,/plots/);
  assert.match(row('treaty').text,/plots/);
  assert.doesNotMatch(row('treaty',w.players.p2).text,/plots/);
  assert.notEqual(ask().text,original);
  assert.equal(settlement(w).stage,'waiting');
  act(w,p,'oda','farm');
  assert.equal(w.treaty.start,w.day);
  assert.match(row('treaty').text,/Feed/);
});

test('An unfinished post closes, but the household still has its ballot',()=>{
  const w=valley(),p=w.players.p1;
  const row=()=>entries(w,p,here(w,p,'mara')).find(q=>q.id==='treaty');
  act(w,p,'oda','farm');
  act(w,p,'oda','bread');
  const lost=structuredClone(w);
  lost.ensemble={dena:{deceased:true}};
  const visit=()=>entries(lost,lost.players.p1,here(lost,lost.players.p1,'mara')).find(q=>q.id==='treaty');
  assert.equal(visit()?.npc,'lev');
  act(lost,lost.players.p1,'lev','key');
  assert.doesNotMatch(visit().text,/offered to run a ferry/);
  dawn(w);
  act(w,p,'nell','rent');
  w.ensemble={dena:{unavailable:true}};
  assert.equal(row().npc,'dena');
  w.ensemble.dena={deceased:true};
  assert.equal(row()?.npc,'oda');
  assert.match(row().text,/Workshop.*closed/);
  assert.ok(offer(w,p,'oda','crew-quay'));
  act(w,p,'ivo','rope');
  act(w,p,'lev','tray');
  dawn(w);dawn(w);
  assert.equal(row()?.npc,'oda');
  assert.match(row().text,/before dawn/);
  assert.match(offer(w,p,'oda','farm').disabled,/Workshop.*closed/);
  act(w,p,'oda','quay');
  dawn(w);
  assert.equal(w.treaty.outcome,'quay');
  assert.equal(row().npc,'lev');
});

test('The key questions distinguish a free crossing from a story after the passage is paid',()=>{
  const w=valley(),{p1,p2}=w.players;
  for(const p of [p1,p2])act(w,p,'oda','both');
  act(w,p1,'oda','bread');
  assert.match(offer(w,p1,'dena','key').detail,/first of two offers/);
  act(w,p1,'dena','key');
  assert.match(offer(w,p1,'lev','key').detail,/second offer/);
  assert.match(act(w,p1,'lev','key').message,/toll clerk/);
  dawn(w);
  const say=npc=>conversation(w,p2,npc,here(w,p2,npc),'treaty').text;
  assert.match(say('dena'),/Six families/);
  assert.match(say('lev'),/seven farming families/);
  act(w,p1,'sefa','line');
  for(const npc of ['dena','lev']){
    assert.doesNotMatch(offer(w,p2,npc,'key').detail,/free weekly crossing/);
    assert.doesNotMatch(act(w,p2,npc,'key').message,/toll clerk/);
  }
});

test('A ferry offer can outlive its signer, but the clerk cannot send you for a missing one',()=>{
  const w=valley(),{p1,p2}=w.players;
  act(w,p1,'oda','both');
  act(w,p2,'oda','both');
  act(w,p1,'oda','bread');
  act(w,p1,'dena','key');
  w.ensemble={dena:{deceased:true}};
  dawn(w);
  assert.equal(offer(w,p1,'sefa','oars').disabled,'Ask Lev about the other key.');
  assert.match(offer(w,p1,'lev','key').detail,/second offer/);
  assert.doesNotMatch(offer(w,p2,'lev','key').detail,/free weekly crossing/);
  assert.match(act(w,p1,'lev','key').message,/for her.*toll clerk/);
  assert.doesNotMatch(act(w,p2,'lev','key').message,/toll clerk/);
  const missing=offer(w,p2,'sefa','oars');
  assert.match(missing.disabled,/missing offer/);
  refused(w,p2,missing);
  const before={...p1.bag};
  const grant=act(w,p1,'sefa','oars');
  assert.deepEqual(p1.bag,before);
  assert.doesNotMatch(grant.message,/Dena will/);
  assert.equal(w.treaty.jobs.passage.method,'oars');
});
