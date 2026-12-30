import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, connect, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, DAY_LENGTH, busy } from '../experiments/exile/frontier/mechanics.js';
import { response, quote, caravanAt, freightQuote, advanceCaravan, newCaravan, residentSpot } from '../experiments/exile/frontier/economy.js';
import { bearing, distance, PLACES, blocked, depth } from '../experiments/exile/frontier/valley.js';
import { hand, SKILLS, level } from '../experiments/exile/frontier/progress.js';

function game(difficulty='road',seed=1){
  const w=createWorld({seed,difficulty}),p=addPlayer(w,'p1');
  const act=(kind,opts={},id='p1')=>{
    const a=command(w,id,{kind,...opts});
    assert.ok(a.ok,kind+' '+a.message);
    return a;
  };
  const wait=(n=1,input={})=>{for(let i=0;i<n;i++)tick(w,input);};
  return {w,p,act,wait};
}

test('Only mutual, current consent opens a nonlethal bout. Withdrawal stops a pending blow.',()=>{
  const {w,p,act,wait}=game();
  const q=addPlayer(w,'p2'),strike=()=>act('strike',{yaw:bearing(p,q)});
  act('duel',{id:q.id});
  strike();wait(HZ);
  assert.equal(q.health,100);
  act('duel',{id:p.id},q.id);
  wait(HZ*2);
  strike();wait(HZ);
  assert.ok(q.health<100);
  const then=q.health;
  strike();act('duel',{id:'leave'},q.id);
  wait(HZ);
  assert.equal(q.health,then);
  assert.equal(p.duel,'');
  act('duel',{id:q.id});act('duel',{id:p.id},q.id);
  wait(2*HZ);
  for(let i=0;i<10&&p.duel;i++){strike();wait(HZ);}
  assert.equal(q.stats.falls,0);
  assert.equal(p.stats.duels,1);
  assert.equal(q.duel,'');
  assert.ok(q.health>0);
});

test('Day one in Hearth and Long winter can end very differently without a fight',()=>{
  for(const difficulty of ['hearth','winter']){
    const {w,p,wait}=game(difficulty);
    addPlayer(w,'p2');
    assert.equal(w.enemies.length,0);
    for(const a of [{kind:'strike'},{kind:'trial',id:'raid'},{kind:'duel',id:'p2'}])assert.equal(command(w,'p1',a).ok,false);
    Object.assign(p,{x:PLACES.summit.x+9,z:PLACES.summit.z});
    wait(DAY_LENGTH-1);
    assert.equal(p.stats.falls>0,difficulty==='winter');
    assert.equal(p.stats.kills,0);
  }
});

test('An exchange settles once, even across a disconnect. Expiry returns unclaimed goods.',()=>{
  const {w,p,act}=game('hearth'),q=addPlayer(w,'p2');
  const value=k=>p.bag[k]+q.bag[k],wood=value('wood'),coin=value('coin');
  const post=()=>act('post',{key:'wood',want:'coin',count:2,amount:5});
  post();const {id}=w.offers[0];
  assert.equal(value('wood'),wood-2);
  assert.equal(command(w,p.id,{kind:'accept',id}).ok,false);
  connect(w,p.id,false);
  act('accept',{id},q.id);
  assert.equal(command(w,q.id,{kind:'accept',id}).ok,false);
  assert.equal(value('wood'),wood);assert.equal(value('coin'),coin);
  assert.equal(p.bag.coin,20);assert.equal(q.bag.wood,6);
  connect(w,p.id,true);post();
  connect(w,p.id,false);
  act('rest',{},q.id);
  assert.equal(value('wood'),wood-2);
  act('rest',{},q.id);
  assert.equal(value('wood'),wood);
  assert.equal(w.offers.length,0);
});

test('A stall rejects stale quotes and a round trip costs money. Repeated trades do not farm XP.',()=>{
  const {w,p,act}=game();
  const sell=()=>quote(w,p,'camp','wood').sell;
  const initial=p.bag.coin;
  act('deal',{key:'wood',side:'sell',price:sell()});
  const earned=p.xp;
  const q=quote(w,p,'camp','wood');
  assert.equal(command(w,p.id,{kind:'deal',key:'wood',side:'buy',price:q.buy-1}).ok,false);
  act('deal',{key:'wood',side:'buy',price:q.buy});
  assert.ok(p.bag.coin<initial);assert.equal(p.xp,earned);
  assert.equal(w.market.camp.wood,q.stock-1);
});

test('A resident remembers today’s aid even when declining, and cannot offer an empty lot',()=>{
  const {w,p,act}=game('hearth',11);
  const other=addPlayer(w,'p2');
  act('rest');act('rest',{},other.id);
  const aid=act('help',{npc:'mara',method:'help'});
  const q=response(w,p,'mara');
  assert.equal(q.agrees,false);
  assert.doesNotMatch(aid.message,/Help me with|I need barley/);
  assert.match(q.reason,/helped|thank/i);
  assert.match(response(w,other,'mara').reason,/I need barley\. I can’t spare timber\./);
  const first=game();
  first.act('help',{npc:'mara',method:'help'});
  assert.equal(response(first.w,first.p,'mara').agrees,true);
  first.w.market.camp.wood=0;
  const empty=response(first.w,first.p,'mara');
  assert.equal(empty.agrees,false);
  assert.match(empty.reason,/none|last|empty/i);
  const before=JSON.stringify(first.w);
  assert.equal(command(first.w,'p1',{kind:'help',npc:'mara',method:'ask'}).ok,false);
  assert.equal(JSON.stringify(first.w),before);
});

test('A resident can decline. Aid changes the decision for this traveller, pressure lowers willingness.',()=>{
  const {w,p,act}=game();
  const q=addPlayer(w,'p2');
  const {x,z}=residentSpot(w,'mara');
  Object.assign(p,{x,z});Object.assign(q,{x,z});
  const ask=(id,method='ask')=>act('help',{npc:'mara',method},id);
  const initial=response(w,p,'mara');
  assert.equal(initial.agrees,false);
  ask(q.id);ask(q.id);
  assert.ok(response(w,q,'mara').margin<initial.margin);
  const wood=p.bag.wood,grain=p.bag.grain;
  ask(p.id,'help');
  assert.equal(response(w,p,'mara').agrees,true);
  assert.equal(response(w,q,'mara').agrees,false);
  ask(p.id);
  assert.ok(p.bag.wood>wood);
  assert.equal(p.bag.grain,grain-1);
  assert.equal(response(w,p,'mara').met,true);
  assert.equal(command(w,p.id,{kind:'help',npc:'mara',method:'ask'}).ok,false);
});

test('A wagon follows a clear road. Flooded outbound and inbound trips either resume or return physically.',()=>{
  for(const day of [1,2])for(const end of ['bridge','levee','rig','return']){
    const {w,p,act}=game('hearth',8172);
    w.day=day;w.weather='storm';w.naturalFlood=w.flood=.96;
    for(const id of Object.keys(w.built))w.built[id]=Number(!['bridge','levee'].includes(id));
    w.built.bridge=Number(end==='bridge');
    w.caravan=newCaravan(w);
    const c=w.caravan,from=w.market[c.route[0]],to=w.market[c.route.at(-1)];
    const before=from.coin+to.coin+p.bag.coin,goods=to[c.key];
    p.x=PLACES[c.route[0]].x;p.z=PLACES[c.route[0]].z;
    p.bag.rope=1;
    const job=freightQuote(w,p),held=p.bag[c.key];
    act('freight',job);
    assert.equal(p.bag[c.key],held-1);
    assert.equal(command(w,p.id,{kind:'freight',...job}).ok,false);
    let stopped=false,previous=caravanAt(w),returning=false;
    for(let t=0;t<DAY_LENGTH;t+=4){
      w.dayTime=t;w.tick=(w.day-1)*DAY_LENGTH+t;
      const position=caravanAt(w);
      assert.ok(distance(previous,position)<.61,'cart jumped '+[day,end,t,previous.t,position.t,distance(previous,position)]);
      assert.ok(!blocked(w,position.x,position.z,.96),'road crosses a building');
      if(end==='bridge')assert.ok(depth(w,position.x,position.z)<.8);
      if(t%HZ===0)advanceCaravan(w);
      if(position.stranded&&!stopped){
        stopped=true;
        if(end==='rig'){
          Object.assign(p,{x:position.x,z:position.z});
          act('freight',freightQuote(w,p));
          assert.equal(p.bag.rope,0);
        }
        if(end==='levee')w.built.levee=1;
      }
      if(position.returning){returning=true;w.built.levee=1;}
      previous=position;
    }
    assert.equal(stopped,end!=='bridge');
    assert.equal(returning,end==='return');
    assert.equal(c.arrived,true);assert.equal(c.recalled,returning);
    assert.ok(distance(previous,PLACES[c.route.at(returning?0:-1)])<.01);
    assert.equal(to[c.key],goods+(returning?0:1+c.count));
    assert.equal(from.coin+to.coin+p.bag.coin,before);
    assert.equal(p.bag[c.key],held-(returning?0:1));
    assert.equal(p.bag.coin,15+(returning?0:job.price));
    assert.equal(c.consignments.length,0);
  }
});

test('Sleeping through the crossing settles a shipment exactly once',()=>{
  const {w,p,act}=game('hearth');
  const {x,z}=PLACES.hill;
  Object.assign(p,{x,z});
  const job=freightQuote(w,p);
  act('freight',job);
  act('rest');act('rest');
  assert.equal(p.bag.coin,15+job.price);
  assert.equal(p.stats.passiveTrade,1);
});

test('People learn talents in order. Shared inventions have one resource cost. A broken weapon stays in the pack.',()=>{
  const {w,p,act,wait}=game(),q=addPlayer(w,'p2');
  assert.equal(level(p),1);
  assert.equal(command(w,p.id,{kind:'study',id:SKILLS[0].id}).ok,false);
  p.xp=75;
  assert.equal(command(w,p.id,{kind:'study',id:SKILLS[1].id}).ok,false);
  act('study',{id:SKILLS[0].id});
  assert.equal(command(w,p.id,{kind:'study',id:SKILLS[0].id}).ok,false);
  act('research',{id:'kiln'});
  assert.equal(p.bag.wood,0);
  assert.equal(command(w,q.id,{kind:'research',id:'kiln'}).ok,false);
  assert.equal(q.bag.wood,4);
  assert.notEqual(p.gear[0].id,q.gear[0].id);
  wait(HZ*3);
  const bow=p.gear.find(g=>g.type==='bow');
  bow.wear=1;act('equip',{id:bow.id});
  act('strike');wait(HZ*2);
  assert.equal(p.bag.arrow,11);
  assert.equal(hand(p).kind,'none');
  assert.equal(p.gear.find(g=>g.id===bow.id).wear,0);
});

test('Mid-action restore and uninterrupted play reach identical worlds. Invalid input cannot change the world.',()=>{
  const {w,p,act}=game('iron',0xffffffff);
  const initial=JSON.stringify(w);
  for(const a of [null,[],{kind:'gather',key:[]},{kind:'post',count:-2},{kind:'study',id:'constructor'},
    {kind:'craft',id:'__proto__'},{kind:'travel',id:'constructor'},{kind:'strike',yaw:Infinity}]){
    assert.equal(command(w,p.id,a).ok,false);
    assert.equal(JSON.stringify(w),initial);
  }
  act('roll',{yaw:1});
  tick(w);assert.ok(busy(w,p));
  const other=restore(JSON.stringify(w));
  for(let i=0;i<256;i++){
    const controls={p1:{x:1,z:-1,yaw:1.8,sprint:true}};
    tick(w,controls);tick(other,controls);
  }
  assert.equal(JSON.stringify(other),JSON.stringify(w));
});

test('a returning cart cannot spread word of sharing to a distant mill',()=>{
  for(const arrived of [true,false]){
    const {w,p}=game('hearth',3);
    w.residents.oda.grants.push('p1');
    w.residents.mara.grants.push('p1');
    const before=response(w,p,'nell');
    w.weather=arrived?'clear':'storm';
    w.dayTime=w.dayLength-1;
    w.tick=w.dayTime;
    const uninvolved=response(w,p,'ren');
    const waiting=response(w,p,'nell');
    assert.equal(before.word,'');
    advanceCaravan(w);
    assert.equal(w.caravan.recalled,!arrived);
    const heard=response(w,p,'nell');
    if(arrived){
      assert.match(heard.word,/The other houses are sharing too/);
      assert.doesNotMatch(heard.word,/lend|loan/);
      assert.ok(heard.margin>waiting.margin);
    }else assert.deepEqual(heard,waiting);
    assert.deepEqual(response(w,p,'ren'),uninvolved);
  }
});
