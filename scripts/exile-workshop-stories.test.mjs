import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, connect, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { carrierSpot, moveCarriers, schedule, wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { workshopTalk, roadWords } from '../experiments/exile/frontier/story/workshops.js';
import { pauseRoad, bookedDay } from '../experiments/exile/frontier/road-pauses.js';
import { actionFeedback, lessonNotice } from '../experiments/exile/frontier/field-notices.js';
import { GUILDS, TRADES } from '../experiments/exile/frontier/guilds.js';
import { RECIPES } from '../experiments/exile/frontier/progress.js';
import { distance } from '../experiments/exile/frontier/valley.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

const tools={joiner:'axe',tailor:'cloak',smith:'hammer',sailor:'spear',cobbler:'leather',bowyer:'bow'};
const road=(w,c,action)=>({kind:'road',id:c.trade,day:w.day,action});
const answer=(w,c,reply)=>({...road(w,c,'answer'),reply});
function start(trade='joiner',seed=87201){
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  return {w,p,c:w.carriers.find(a=>a.trade===trade)};
}
function atWorkshop(w,c,p){
  const pos=carrierSpot(w,c);
  p.x=pos.x;p.z=pos.z;
}
function reject(w,p,a){
  const raw=JSON.stringify(w);
  assert.equal(command(w,p.id,a).ok,false);
  assert.equal(JSON.stringify(w),raw);
}
function follow(p,goal){
  const d=distance(p,goal);
  return d<.8?{}:{x:(goal.x-p.x)/d,z:(goal.z-p.z)/d,sprint:d>4};
}
function reload(w){
  const raw=JSON.stringify(w);
  const copy=restore(raw);
  assert.equal(JSON.stringify(copy),raw);
  return copy;
}

test('A clinic load can cross a dawn. The walking lesson describes the order without promising today’s breakfast.',()=>{
  const {w,c,p}=start('sailor');
  const t=c.trip;
  t.hire={price:12,fee:7,bell:true};
  t.to='marsh';c.count=3;
  pauseRoad(c,t.depart,true);
  pauseRoad(c,t.depart+w.dayLength,false);
  w.day++;w.tick=t.depart+3*HZ;
  assert.equal(bookedDay(t),w.day-1);
  p.trek={trade:c.trade,day:w.day,walked:5,needed:64};
  const words=roadWords(w,p,c,4);
  assert.doesNotMatch(words,/today|tomorrow|Hear the bell/i);
  assert.match(words,/three portions.*clinic/i);
  assert.equal(roadWords(w,p,c,5),'');
});

test('All six workshops remember two different endings. Advice after an old lesson grants exactly the stated practice.',()=>{
  const openings=new Set(),endings=new Set();
  for(const trade of TRADES){
    const {w,p,c}=start(trade);
    atWorkshop(w,c,p);
    // A previously learned pattern in the original v9 shape.
    p.patterns[trade]={name:wayfarer(w.seed,trade).name,day:1,site:c.site,meters:34};
    const before=JSON.stringify(w),talk=workshopTalk(w,p,c);
    assert.equal(JSON.stringify(w),before);
    openings.add(talk.line);
    assert.equal(talk.thread.choices.length,2);
    for(const [i,option] of talk.thread.choices.entries()){
      const world=reload(w),player=world.players.p1;
      const skill=i?tools[trade]:GUILDS[trade].pattern;
      assert(option.detail.includes(RECIPES[skill].name)&&option.detail.includes('Now'));
      const request=answer(world,c,option.reply),result=command(world,player.id,request);
      assert(result.ok,result.message);
      assert.deepEqual(player.practice,{[skill]:1});
      assert.equal(player.xp,p.xp);
      assert.deepEqual(player.bag,p.bag);
      assert.deepEqual(player.stats,p.stats);
      assert.deepEqual(world.market,w.market);
      assert.deepEqual(world.carriers,w.carriers);
      const immediate=workshopTalk(world,player,c);
      assert(result.message.includes(immediate.line));
      assert.deepEqual(immediate.thread.choices,[]);
      reject(world,player,request);
      while(world.day===1)tick(world);
      const next=reload(world),visitor=next.players.p1;
      const later=workshopTalk(next,visitor,next.carriers.find(a=>a.trade===trade));
      assert.notEqual(later.line,immediate.line);
      assert(later.thread.text.includes(option.label));
      endings.add(later.line);
      reject(next,visitor,answer(next,c,talk.thread.choices[1-i].reply));
    }
  }
  assert.equal(openings.size,6);
  assert.equal(endings.size,12);
});

test('Range, day and speaker are authoritative. Leaving does not pay. Pending advice survives a failed lesson.',()=>{
  const {w,p,c}=start(),action=answer(w,c,'halves');
  assert(!schedule(w,c,p).close);
  reject(w,p,action);
  atWorkshop(w,c,p);
  for(const bad of [{day:0},{reply:'bell'},{reply:'__proto__'},{reply:4},{id:'tailor'}])reject(w,p,{...action,...bad});
  assert(command(w,p.id,action).ok);
  assert(command(w,p.id,road(w,c,'learn')).ok);
  assert(command(w,p.id,road(w,c,'leave')).ok);
  reject(w,p,action);
  assert.deepEqual(p.practice,{});
  assert.equal(workshopTalk(w,p,c).thread.choices.length,0);
  const copy=reload(w),player=copy.players.p1;
  assert(command(copy,p.id,road(copy,c,'learn')).ok);
  assert(command(copy,p.id,{kind:'rest'}).ok);
  assert.equal(player.trek,null);
  assert.deepEqual(player.patterns,{});
  assert.deepEqual(player.practice,{});
  assert(workshopTalk(copy,player,c).thread.text.includes('After the lesson'));
  reload(copy);
});

test('Two travellers answer on the same tick. Only distance together earns dialogue, including after lost contact.',()=>{
  const {w,p,c}=start('bowyer'),b=addPlayer(w,'p2'),observer=addPlayer(w,'p3');
  const party=[p,b],members=[...party,observer];
  const streams=members.map(q=>({send:downlink(q.id),read:receiver()}));
  const sync=()=>streams.map(({send,read})=>read(JSON.parse(JSON.stringify(send.state(w)))));
  const hear=player=>w.events.filter(e=>e.kind==='lesson'&&e.actor===player.id&&e.text);
  const step=()=>{
    const point=carrierSpot(w,c);
    tick(w,{p1:follow(p,point),p2:follow(b,point)});
  };
  for(const q of party)atWorkshop(w,c,q);
  sync();
  for(const [i,q] of party.entries()){
    assert(command(w,q.id,road(w,c,'learn')).ok);
    const choice=workshopTalk(w,q,c).thread.choices[i];
    assert(choice.detail.includes('After the lesson'));
    assert(command(w,q.id,answer(w,c,choice.reply)).ok);
  }
  assert.equal(w.tick,0);
  const privateViews=sync();
  for(const [i,view] of privateViews.entries()){
    for(const q of party){
      const fields=view.players[q.id];
      if(q.id===members[i].id)assert.deepEqual(fields.workshopTales,q.workshopTales);
      else assert(!fields.workshopTales&&!fields.trek&&!fields.practice&&!fields.patterns);
    }
  }
  const finish=c.trip.end;
  while(w.tick<c.trip.depart+6*HZ)step();
  assert.equal(hear(p).length,1);
  assert.equal(hear(b).length,1);
  const walked=b.trek.walked;
  connect(w,b.id,false);
  for(let i=0;i<3*HZ;i++)step();
  assert.equal(b.trek.walked,walked);
  assert(!b.trek.near);
  connect(w,b.id,true);
  for(let i=0;i<HZ;i++)step();
  assert(b.trek.near);
  assert.equal(b.trek.walked,walked);
  for(let i=0;i<HZ;i++)step();
  assert(b.trek.walked>walked);
  reload(w);
  while(w.tick<=finish+HZ)step();
  const views=sync();
  assert.equal(hear(p).length,3);
  assert.equal(hear(b).length,3);
  assert.notEqual(hear(p)[1].text,hear(b)[1].text);
  assert.equal(hear(p).at(-1).t,hear(b).at(-1).t);
  for(const [i,view] of views.entries()){
    assert.deepEqual(view.events.filter(e=>e.kind==='lesson'&&e.text),hear(members[i]));
  }
  assert.deepEqual(p.practice,{travel:2,apprentice:1,ringBow:1});
  assert.deepEqual(b.practice,{travel:2,apprentice:1,bow:1});
  const settled=JSON.stringify(w);
  moveCarriers(w);
  assert.equal(JSON.stringify(w),settled);
  reload(w);
});

function pairedAxes(seed){
  const {w,p,c}=start('joiner',seed);
  for(let i=0;i<4*HZ&&distance(p,carrierSpot(w,c))>2;i++)tick(w,{p1:follow(p,carrierSpot(w,c))});
  assert(command(w,p.id,road(w,c,'learn')).ok);
  const finish=c.trip.end;
  while(w.tick<=finish+HZ)tick(w,{p1:follow(p,carrierSpot(w,c))});
  assert(p.patterns.joiner);
  assert(!p.workshopTales);
  const make=reply=>{
    const branch=reload(w),maker=branch.players.p1;
    assert(command(branch,p.id,answer(branch,c,reply)).ok);
    assert(command(branch,p.id,{kind:'craft',id:'axe'}).ok);
    const item=maker.gear.at(-1);
    reload(branch);
    return {item,bag:maker.bag,xp:maker.xp};
  };
  const kept=make('cart'),split=make('halves');
  assert.deepEqual(kept.bag,split.bag);
  assert.equal(kept.xp,split.xp);
  assert.equal(kept.item.id,split.item.id);
  return [kept.item.grade,split.item.grade];
}

test('One real walk and the same starter materials. Practice can raise an axe grade without guaranteeing it.',()=>{
  assert.deepEqual(pairedAxes(87201),[1,1]);
  assert.deepEqual(pairedAxes(7),[1,2]);
});

test('Invalid or impossible advice fails the ordinary save check',()=>{
  const {w,p,c}=start();
  atWorkshop(w,c,p);
  assert(command(w,p.id,answer(w,c,'halves')).ok);
  reload(w);
  for(const mutate of [
    q=>{q.workshopTales=null;},q=>{q.workshopTales={bogus:{day:1,reply:'halves'}};},
    q=>{q.workshopTales.joiner.reply='bell';},q=>{q.workshopTales.joiner.day=2;},
    q=>{q.workshopTales.joiner.day=0;},q=>{q.workshopTales.joiner.text='stale';},
    q=>{q.patterns.joiner={name:wayfarer(w.seed,'joiner').name,day:1,site:c.site,meters:34};}
  ]){
    const copy=structuredClone(w);
    mutate(copy.players.p1);
    assert.throws(()=>restore(JSON.stringify(copy)));
  }
});


test('The joiner previews a shared cart while preserving the recorded advice and receipt',()=>{
  const {w,p,c}=start('joiner');
  atWorkshop(w,c,p);
  const option=workshopTalk(w,p,c).thread.choices.find(x=>x.reply==='cart');
  assert.equal(option.label,'Mount it on the cart for both sisters');
  const receipt=command(w,p.id,answer(w,c,'cart'));
  assert.equal(receipt.message,'A folding post. I can put it up at either door.');
  assert.deepEqual(p.workshopTales.joiner,{reply:'cart',day:1});
  assert.match(workshopTalk(w,p,c).thread.text,/Mount it on the cart for both sisters/);
});

test('advice names the specific pattern, and saved announcements keep their original text',()=>{
  const {w,p,c}=start('joiner');
  atWorkshop(w,c,p);
  const describe=()=>workshopTalk(w,p,c).thread;
  assert.match(describe().choices[0].detail,/After the lesson.*Hinge axe familiarity \+1.*quality/);
  p.patterns.joiner={name:wayfarer(w.seed,'joiner').name,day:1,site:c.site,meters:34};
  const action=answer(w,c,'cart'),r=command(w,p.id,action);
  assert.equal(r.ok,true);
  assert.match(r.message,/\+1 practice with Hinge axe\./);
  assert.match(describe().text,/Hinge axe familiarity \+1/);
  assert.match(actionFeedback(action,r,p),/Hinge axe familiarity \+1/);
  assert.equal(lessonNotice('Senna taught you the hinge axe. +1 practice with Hewing axe. Open Craft to make it.'),
    'Senna taught you the hinge axe. Hewing axe familiarity +1. Pack → Craft → Patterns.');
  assert.equal(lessonNotice('Meet again to try another walk.'),'Meet again to try another walk.');
});
