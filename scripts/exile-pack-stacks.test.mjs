import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, rise, suffer } from '../experiments/exile/frontier/mechanics.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { controls } from '../experiments/exile/frontier/input.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { actionFeedback, warningText } from '../experiments/exile/frontier/field-notices.js';
import { saleReview } from '../experiments/exile/frontier/stall.js';
import * as life from '../experiments/exile/frontier/life.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { fresh, forSeat, openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { choose, move, replay, settle } from '../experiments/exile/hf/playback.js';

function camp(){
  const w=createWorld({seed:87201,difficulty:'road'}),p=addPlayer(w,'p1');
  return {w,p,act:a=>command(w,p.id,a)};
}
const detail=(w,p,key,amount=1)=>packPage({w,p,panel:{item:key,serving:{key,amount}}}).split('<article class="packItem"')[1];
function fromPack(w,p,key,n){
  const html=detail(w,p,key,n);
  return JSON.parse(html.match(/data-do="act" data-value="([^"]+)"/)[1].replaceAll('&quot;','"'));
}

test('Two loaves pay for two portions and one second. A stale second press never takes a third.',()=>{
  const {w,p,act}=camp();
  p.hunger=10;p.bag.bread=4;
  const a=fromPack(w,p,'bread',2),paid=act(a);
  assert.ok(paid.ok);
  assert.deepEqual([p.hunger,p.bag.bread,p.until-w.tick],[90,2,HZ]);
  assert.match(actionFeedback(a,paid,p),/Flatbread × 2 used · Food 90 · 2 left/);
  assert.equal(w.events.filter(e=>e.kind==='eat').length,1);
  const loaded=restore(JSON.stringify(w));
  assert.equal(loaded.players.p1.until,p.until);
  assert.ok(!act(a).ok);
  for(let i=0;i<HZ;i++)tick(w);
  assert.ok(!act(a).ok);
  assert.equal(p.bag.bread,2);
});

test('Only the displayed useful amount can be spent. The host rechecks stock, benefit, day and danger.',()=>{
  const {w,p,act}=camp();
  p.bag.grain=8;p.hunger=28;
  const a={kind:'use',key:'grain',stock:8,day:w.day,amount:6,gain:'72'};
  const refused=change=>{
    const before=JSON.stringify(w);
    assert.equal(act({...a,...change}).ok,false,JSON.stringify(change));
    assert.equal(JSON.stringify(w),before);
  };
  for(const amount of [0,-1,7,9,1.5,'6',9e14,NaN])refused({amount});
  for(const change of [{stock:9},{gain:'71'},{day:2},{warmMeal:true},{key:'fish'},{amount:1}])refused(change);
  const stamp=()=>panelStateKey(w,p,'pack'),old=stamp();
  suffer(w,p,4,'a fall');
  assert.notEqual(stamp(),old);
  refused({});
  assert.match(detail(w,p,'grain',6),/Choose a new amount.*in danger/);
  assert.equal(life.useQuote(w,p,'grain').max,1);
  p.hitAt=-400;p.swimming=true;refused({});
  assert.match(detail(w,p,'grain'),/while swimming/);
  p.swimming=false;p.duel='p2';refused({});
  p.duel='';assert.ok(act(a).ok);
  assert.deepEqual([p.hunger,p.bag.grain],[100,2]);
});

test('Food and care have separate limits. Stew can restore warmth alone. Trout leads to its recipe.',()=>{
  for(const [key,meter,start,max] of [['grain','hunger',0,9],['bread','hunger',0,3],['herb','health',1,8],
    ['salve','health',1,3],['meal','warmth',0,2]]){
    const {w,p,act}=camp();
    p.hunger=100;p.warmth=100;p[meter]=start;p.bag[key]=20;
    const card=detail(w,p,key,max);
    assert.match(card,new RegExp('data-portion="'+key+'"'));
    assert.equal(card.match(/<option/g).length,max);
    assert.match(card,new RegExp(start+' → 100'));
    assert.match(card,new RegExp(20-max+' left · '+max/2+' s'));
    assert.ok(act(fromPack(w,p,key,max)).ok);
    assert.deepEqual([p[meter],p.bag[key],p.until],[100,20-max,max*10]);
  }
  const {w,p}=camp();
  p.health=1;p.bag.salve=4;p.skills.push('healer');
  assert.equal(life.useQuote(w,p,'salve').max,2);
  p.health=100;
  Object.assign(p.bag,{grain:0,bread:0,meal:0,fish:1});
  assert.match(detail(w,p,'fish'),/data-do="recipeLink" data-value="meal"/);
  assert.doesNotMatch(detail(w,p,'fish'),/data-do="act"/);
  p.hunger=12;
  p.bag.herb=0;
  assert.equal(life.quickUse(w,p,'food').reason,'Find barley. Stew also needs yarrow.');
  assert.match(warningText({w,p,touch:true}),/Find barley\. Stew also needs yarrow/);
  assert.match(life.quickUse(w,p,'salve').reason,/Full health/);
});

test('A rapid field shortcut spends one spare serving, ignores held or modified keys and never queues a heal',t=>{
  const {w,p,act}=camp();
  p.hunger=17;p.health=88;
  assert.match(warningText({w,p,touch:true}),/Tap Eat · Flatbread [+]40/);
  const sent=[],reasons=[],surface=Object.assign(new EventTarget(),{style:{},firstElementChild:{style:{}}});
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>surface});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  controls({canvas:surface,enabled:()=>true,unlock(){},settings:{get:()=>''},snapshot:()=>({w,p}),
    fire:kind=>{
      const q=life.quickUse(w,p,kind);
      if(!q.action)return reasons.push(q.reason);
      sent.push(q.action.key);assert.ok(act(q.action).ok);
    }});
  const key=(code,extra)=>window.dispatchEvent(Object.assign(new Event('keydown'),{code,...extra}));
  key('Digit1',{repeat:true});key('Digit2',{ctrlKey:true});
  assert.deepEqual(sent,[]);
  key('Digit1');key('Digit1');key('Digit2');
  assert.deepEqual(sent,['bread']);
  assert.deepEqual(reasons,['Ready in 0.5 s.','Ready in 0.5 s.']);
  for(let i=0;i<10;i++)tick(w);
  assert.equal(p.health,88);
  key('Digit2');
  assert.deepEqual(sent,['bread','herb']);
  assert.deepEqual([p.health,p.hunger,p.bag.herb,p.bag.salve],[100,57,0,1]);
});

test('Marked freight, local purchases and a signed job leave only the spare portions. The last needs a review.',()=>{
  const {w,p,act}=camp();
  p.hunger=9;p.bag.grain=6;p.bag.bread=0;
  const stale=fromPack(w,p,'grain',3);
  p.pact={held:20,key:'grain',units:2,site:'camp',name:'Mara',serial:9};
  p.tradeSlip={key:'grain',from:'mill',to:'hill',amount:3,sold:1};
  p.bought['camp/grain']=1;
  assert.ok(!act(stale).ok);
  assert.match(detail(w,p,'grain',2),/2 promised to Mara · 2 spare/);
  assert.equal(life.useQuote(w,p,'grain').max,2);
  p.bought['camp/grain']=3;
  assert.equal(life.useQuote(w,p,'grain').max,1);
  p.bag.grain=4;
  assert.match(life.quickUse(w,p,'food').reason,/reserved/);
  assert.match(warningText({w,p,touch:true}),/Reserved food in Pack/);
  assert.doesNotMatch(detail(w,p,'grain'),/data-portion/);
  const single=fromPack(w,p,'grain');
  assert.match(saleReview(w,p,single),/agreement/);
  p.pact.serial++;assert.ok(!act(single).ok);
  p.bag.grain=2;
  const split=fromPack(w,p,'grain');
  assert.match(saleReview(w,p,split),/Tracking ends/);
  assert.equal(act(split).loadSplit,true);
  assert.deepEqual([p.tradeSlip.split,p.bag.grain],[true,1]);
});

test('Do not spend a loaf on a fraction of a point or leave recovery by accident. Old single actions still replay.',()=>{
  const {w,p,act}=camp();
  p.hunger=99.9;p.warmth=89;p.bag.meal=1;
  assert.match(detail(w,p,'meal'),/Warmth 89 → 100/);
  assert.match(life.quickUse(w,p,'food').reason,/Full stomach/);
  assert.equal(p.bag.bread,2);
  assert.ok(act({kind:'use',key:'bread'}).ok);
  assert.equal(p.bag.bread,1);
  suffer(w,p,200,'the cold');
  assert.match(life.quickUse(w,p,'salve').reason,/Wait for help/);
  rise(w,p);
  assert.match(life.quickUse(w,p,'salve').reason,/Sheltered/);
  const consent=fromPack(w,p,'salve');
  assert.match(saleReview(w,p,consent),/ends your shelter/);
  assert.ok(p.recovering&&act(consent).ok);
  assert.ok(!p.recovering);
});

test('Six seats can each use their own supplies. HF records one paid action and only the food that fits.',()=>{
  const w=openValley({...fresh,seed:258,difficulty:'road'});
  for(let i=1;i<=6;i++)addPlayer(w,'p'+i);
  for(const p of Object.values(w.players)){
    const key=p.id==='p1'?'herb':'bread';
    p.bag[key]=4;
    if(key==='herb')p.health=1;else p.hunger=30;
    const own=forSeat(w,p.id),a=fromPack(own,own.players[p.id],key,2);
    assert.ok(command(w,p.id,a).ok);
    assert.ok(!command(w,p.id,a).ok);
  }
  const saved=snapshot(w),loaded=reopen(saved);
  assert.deepEqual(saved.travellers.p1.h.study,{care:24});
  const other=forSeat(w,'p1');
  assert.equal(other.players.p2.bag,undefined);
  assert.deepEqual(other.events.filter(e=>e.kind==='eat').map(e=>e.actor),['p1']);
  for(const p of Object.values(loaded.players)){
    const care=p.id==='p1';
    assert.equal(p.bag[care?'herb':'bread'],2);
    assert.equal(p.until,HZ);
    if(!care){
      assert.equal(saved.travellers[p.id].h.food,100);
      assert.deepEqual(saved.travellers[p.id].h.study,{});
    }
  }
});

test('An early Road journey can replay a real batch, a busy refusal and a legacy serving exactly',async()=>{
  const s=settle({...fresh,seed:258,difficulty:'road'}),p=s.w.players.p1;
  move(s,620,{});
  const gain=fromPack(s.w,p,'grain',2);
  assert.equal(gain.amount,2);
  assert.ok((await choose(s,gain)).ok);
  assert.ok(!(await choose(s,gain)).ok);
  move(s,20,{});
  assert.ok((await choose(s,{kind:'use',key:'bread'})).ok);
  const file=readJourney(exported(s.w,s.record));
  const replayed=await replay(file,async()=>{});
  assert.equal(JSON.stringify(replayed.w),JSON.stringify(s.w));
});
