import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPlayer,command,restore} from '../experiments/exile/frontier/simulation.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {marketPage} from '../experiments/exile/frontier/stall.js';
import {outlook,happenings,newsPage} from '../experiments/exile/frontier/valley-news.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {emptyPantry,stockKitchens} from '../experiments/exile/frontier/road-kitchens.js';
import {need,relief} from '../experiments/exile/hf/relief.js';
import {openValley} from '../experiments/exile/hf/host.js';

const hungry={alive:true,health:.39,satiety:.05,hydration:.8};
const serve=(w,id='mara',body=hungry)=>relief(w,id,'camp',body);
function setup(){
  const w=openValley({seed:461,difficulty:'hearth'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  const page=p=>marketPage({w:project(w,p.id),p,panel:{}});
  const gift=p=>[...page(p).matchAll(/data-do="act" data-value="([^"]+)"/g)]
    .map(([,s])=>JSON.parse(s.replaceAll('&quot;','"'))).find(a=>a.kind==='provision'&&a.key==='grain');
  return {w,a,b,page,gift};
}

test('The kitchens show where reserves came from, even when some portions have been served',()=>{
  const {w,a,page}=setup();
  w.built.granary=1;
  w.stores.grain=16;
  assert.doesNotMatch(page(a),/Received so far/);
  w.kitchens={...emptyPantry(),gifts:1,stock:1};
  w.day=2;
  const before=panelStateKey(w,a,'camp');
  stockKitchens(w);
  assert.equal(w.kitchens.fromGranary,2);
  assert(serve(w));
  assert.notEqual(panelStateKey(w,a,'camp'),before);
  const view=page(a);
  assert.match(view,/2 in reserve · 1 served/);
  assert.match(view,/Received so far · 2 from the granary · 1 from travellers/);
  assert.doesNotMatch(view,/0 from stalls/);
});

test('A kitchen answers a real request once. The next visitor must see the change before giving food.',()=>{
  const {w,a,b,page,gift}=setup();
  a.bag.grain=b.bag.grain=3;
  const before=panelStateKey(w,a,'market');
  assert.doesNotMatch(page(a),/Road kitchens/);
  assert.equal(command(w,a.id,{kind:'provision',received:0,day:1,site:'camp',key:'grain'}).ok,false);
  assert.equal(serve(w),undefined);
  assert.notEqual(panelStateKey(w,a,'market'),before);
  assert.match(page(a),/Out of food/);
  assert(outlook(w,a).some(n=>n.title.includes('kitchens')));
  const one=gift(a),two=gift(b),coin=a.bag.coin;
  assert.deepEqual(one,two);
  assert.equal(command(w,a.id,{...one,site:'mine'}).ok,false);
  assert.equal(command(w,a.id,{...one,key:'coin'}).ok,false);
  assert.equal(command(w,a.id,one).ok,true);
  assert.equal(a.bag.grain,2);
  assert.equal(a.bag.coin,coin);
  assert.equal(command(w,b.id,two).ok,false);
  assert.deepEqual(serve(w),{food:.76});
  assert.equal(serve(w,'carrier-joiner'),undefined);
  assert.equal(w.kitchens.served,1);
  // The stock is zero again. Accepting this old button would spend a second gift.
  assert.equal(command(w,b.id,two).ok,false);
  assert.equal(b.bag.grain,3);
  assert.equal(command(w,b.id,gift(b)).ok,true);
  assert.equal(b.bag.grain,2);
  assert.match(page(a),/1 in reserve · 1 served/);
  assert(happenings(project(w,b.id),b).some(n=>n.title==='Mara got a meal'));
  const copy=restore(JSON.stringify(w));
  assert.deepEqual(copy.kitchens,w.kitchens);
  for(const change of [{stock:-1},{gifts:1},{privateId:'p1'},{short:2},{last:{id:'p1',day:1,site:'camp'}},
    {last:{...w.kitchens.last,bag:{}}},{fromGranary:1,gifts:1},{served:2,stock:0,last:null}]){
    assert.throws(()=>restore(JSON.stringify({...w,kitchens:{...w.kitchens,...change}})));
  }
});

test('Spare stock pays for meals after local demand. A full kitchen cannot drain a stall or the granary.',()=>{
  const {w}=setup();
  for(const m of Object.values(w.market))Object.assign(m,{grain:4,bread:0,meal:0,fish:1});
  Object.assign(w.market.mill,{grain:6,bread:5});
  w.market.hill.fish=5;
  w.built.granary=1;w.stores.grain=15;
  serve(w);
  w.day=2;
  const total=()=>Object.values(w.market).reduce((s,m)=>s+m.grain+m.fish+m.meal+m.bread,0);
  const start=total();
  stockKitchens(w);
  assert.equal(start-total(),3);
  assert.equal(w.kitchens.stock,4);
  assert.equal(w.kitchens.fromStalls,3);
  assert.equal(w.kitchens.fromGranary,1);
  assert.equal(w.stores.grain,15);
  assert.equal(w.market.camp.grain,4);
  assert.equal(w.market.hill.fish,4);
  w.market.camp.grain=30;
  w.day=4;w.stores.grain=10;
  stockKitchens(w);
  assert.equal(w.market.camp.grain,30);
  Object.assign(w.kitchens,{stock:18,gifts:14,short:3});
  stockKitchens(w);
  assert.equal(w.market.camp.grain,30);
  assert.equal(w.kitchens.stock,18);
});

test('A missed shift cannot spend someone else’s meal. A downed person can receive food and water.',()=>{
  const w={day:8,kitchens:{...emptyPantry(),stock:1,gifts:1}};
  for(const patch of [{alive:false},{health:.8},{health:.65},{trapped:true},{satiety:.5}]){
    assert.equal(serve(w,'ferrin',{...hungry,...patch}),undefined);
  }
  assert.equal(w.kitchens.stock,1);
  assert.equal(need({...hungry,health:.65}),1);
  assert.deepEqual(serve(w,'ivo',{...hungry,satiety:.5,hydration:.11}),{water:.6});
  assert.equal(w.kitchens.stock,1);
  assert.deepEqual(serve(w,'mara',{...hungry,downed:{reason:'health'},satiety:.3,hydration:.11}),
    {food:.76,water:.6});
  assert.equal(w.kitchens.stock,0);
  assert.deepEqual(w.kitchens.last,{id:'mara',site:'camp',day:8});
});

test('Dawn can refill the kitchens without erasing yesterday’s failed request',()=>{
  const {w,a,b,page}=setup();
  const news=p=>{
    const view=project(w,p.id);
    return {next:outlook(view,view.players[p.id]),past:happenings(view,view.players[p.id])};
  };
  // Someone asked when the pot was empty. No one has been served yet.
  serve(w);
  w.day++;
  const empty=news(a).next.find(q=>q.title.includes('kitchens'));
  assert.match(empty.text,/yesterday/);
  for(const m of Object.values(w.market))Object.assign(m,{grain:4,bread:0,meal:0,fish:1});
  w.market.mill.grain=6;
  stockKitchens(w);
  assert.equal(w.kitchens.stock,2);
  const snapshot=JSON.stringify(w);
  const {next,past}=news(b);
  assert(!next.some(q=>q.title.includes('kitchens')));
  const report=past.find(q=>q.day===1&&q.title.includes('kitchens'));
  assert.match(report.text,/2 portions/);
  assert.equal(report.target.do,'kitchens');
  assert.match(page(b),/2 in reserve/);
  assert.equal(JSON.stringify(w),snapshot);
  assert.deepEqual(news(a).past.find(q=>q.target?.do==='kitchens'),report);
  // A busy morning can fill the three slots before any food changes hands.
  w.annals=[[2,'house',1],[2,'kiln',0],[2,'bridge',1]];
  const busy=news(b).past;
  assert.equal(busy.length,3);
  assert.deepEqual(busy.find(q=>q.target?.do==='kitchens'),report);
  // A meal served after restocking is a different fact. Give both in one card.
  serve(w);
  const meal=news(a).past.filter(q=>q.target?.do==='kitchens');
  assert.equal(meal.length,1);
  assert.equal(meal[0].title,'Mara got a meal');
  assert.match(meal[0].text,/yesterday.*1 portion\b/);
  Object.assign(b,{x:150,z:154});
  assert.equal(news(b).past.find(q=>q.title==='Mara got a meal').target.label,'Find a stall');
  w.day++;
  const later=news(a).past.find(q=>q.title==='Mara got a meal');
  assert.doesNotMatch(later.text,/yesterday|turned away|ran out/);
  assert(!later.target);
  w.day++;
  assert(!news(a).past.some(q=>q.title==='Mara got a meal'));
});

test('A full pot can report the shortage but offers no more gifts',()=>{
  const {w,a}=setup();
  w.kitchens={...emptyPantry(),short:1,gifts:18,stock:18};
  const report=happenings(w,a).find(q=>q.title.includes('kitchens'));
  assert.match(report.text,/18 portions/);
  assert(!report.target);
});

test('A hungry traveller sees a missed request even when three more urgent stories fill News',()=>{
  const {w,a,b}=setup();
  w.day=2;
  serve(w);
  w.day++;
  w.built.field=1;
  w.crop={ready:w.day};
  a.hunger=20;
  const read=p=>{
    const v=project(w,p.id),me=v.players[p.id];
    const next=outlook(v,me),past=happenings(v,me);
    const links=list=>list.filter(q=>q.target?.do==='kitchens').length;
    assert.equal(links(next)+links(past),1);
    assert.equal(newsPage({w:v,p:me}).match(/data-do="kitchens"/g)?.length,1);
    assert.equal(next.length,3);
    assert(past.length<=3);
    return {next:links(next),past:links(past)};
  };
  assert.deepEqual(read(a),{next:0,past:1});
  for(const m of Object.values(w.market))Object.assign(m,{grain:4,bread:0,meal:0,fish:1});
  w.market.mill.grain=5;
  stockKitchens(w);
  assert.equal(w.kitchens.stock,1);
  read(a);read(b);
  assert.deepEqual(serve(w),{food:.76});
  assert.equal(w.kitchens.stock,0);
  assert.deepEqual(read(a),{next:0,past:1});
  assert.deepEqual(read(b),{next:1,past:0});
});
