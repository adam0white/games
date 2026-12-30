import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { craft, hand, makeGear } from '../experiments/exile/frontier/progress.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';
import { createWorld, addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { carrierSpot, wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { geography } from '../experiments/exile/frontier/valley.js';

function household(t){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const before=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
  function view(page,options){
    renderPanel({w,p,panel:{page,...options}});
    return host.innerHTML;
  }
  function learn(trade){
    const c=w.carriers.find(q=>q.trade===trade),{x,z}=carrierSpot(w,c);
    Object.assign(p,{x,z});
    p.patterns[trade]={name:wayfarer(w.seed,trade).name,day:1,site:c.site,meters:50};
  }
  return {w,p,view,learn};
}

function target(html,label){
  const button=html.split('<button ').find(s=>s.split('</button>')[0].includes(label));
  assert(button,label);
  const fields=button.split('>')[0];
  assert.match(fields,/data-do="recipeLink"/);
  return fields.match(/data-value="([^"]+)"/)[1];
}
const first=html=>html.split('<div class="recipeGrid">')[1].split('</article>')[0];

test('the workshop and its teacher lead to the same pattern after a lesson',t=>{
  const {w,p,view,learn}=household(t);
  learn('joiner');
  learn('tailor');
  Object.assign(p.bag,{wood:3,stone:1,iron:1,wool:0});
  const known=structuredClone(p);
  const item=target(view('talk',{trade:'tailor',topic:'learn'}),'Craft from pattern');
  assert.equal(item,'stormCape');
  assert.equal(target(view('workshops',{trade:'tailor'}),'Use pattern'),item);
  w.deceased=['carrier-tailor'];
  assert.equal(target(view('workshops',{trade:'tailor'}),'Use pattern'),item);
  // The ready axe must not displace the cloak the traveller asked about.
  const craft=view('craft',{item});
  assert.match(craft,/data-value="master" aria-pressed="true"/);
  assert.match(first(craft),/One-arm storm cloak.*Wool<\/span><\/th><td>0<\/td><td>3<\/td>.*disabled.*Make & equip/);
  const index=view('craft',{category:'master'});
  assert.match(index,/data-do="item" data-value="hingeAxe"/);
  assert.doesNotMatch(index,/data-do="act"/);
  assert.deepEqual(p,known);
});

test('a household sees the same discounted costs in Workshops and Craft',t=>{
  const {p,view,learn}=household(t);
  learn('joiner');
  p.story.endings.river='spans';
  Object.assign(p.bag,{wood:1,stone:1,iron:0});
  const workshop=view('workshops',{trade:'joiner'}).split('Hinge axe')[1].split('</article>')[0];
  const expected=/1 Timber · Have 1.*1 Stone · Have 1.*1 Iron · Have 0/;
  assert.match(workshop,expected);
  const craft=view('craft',{item:'hingeAxe'});
  assert.match(first(craft),/Timber<\/span><\/th><td>1<\/td><td>1<\/td>.*Stone<\/span><\/th><td>1<\/td><td>1<\/td>.*Iron<\/span><\/th><td>0<\/td><td>1<\/td>/);
  assert.match(first(craft),/disabled.*Make & equip/);
  p.bag.iron++;
  const ready=first(view('craft',{item:'hingeAxe'}));
  assert.match(ready,/Hinge axe.*Make & equip/);
  assert.doesNotMatch(ready,/disabled/);
  assert.match(first(view('craft',{item:'rope'})),/Twist rope/);
  assert.match(first(view('craft',{item:'bow'})),/Hunting bow/);
});

test('Craft quotes possible equipped stats and separates pattern familiarity from Craft time',t=>{
  const {w,p,view,learn}=household(t);
  const article=item=>first(view('craft',{item}));
  const key=()=>panelStateKey(w,p,'craft');
  assert.match(article('axe'),/25 damage/);
  assert.match(article('leather'),/6 armour/);
  assert.match(article('cloak'),/24 warmth/);
  assert.doesNotMatch(article('cloak'),/armour/);
  assert.doesNotMatch(article('rope'),/Familiarity|Grade/);
  const initial=key();
  assert.equal(craft(w,p,'axe','camp'),undefined);
  assert.equal(hand(p).damage,25);
  assert.match(article('axe'),/25 or 28 damage.*Familiarity 1/);
  // The pattern bonus can move while the pack stays unchanged.
  const after=key();
  assert.notEqual(after,initial);
  p.practice.axe=3;
  assert.notEqual(key(),after);
  assert.match(article('axe'),/28 damage.*Familiarity 3/);
  p.training={skills:{bench:{ability:180}}};
  assert.match(article('axe'),/28 damage/);
  const novice=key();
  p.training.skills.bench.ability=206;
  assert.notEqual(key(),novice);
  assert.match(article('axe'),/28 or 31 damage/);
  p.skills.push('temper');
  assert.match(article('axe'),/31 or 34 damage/);
  Object.assign(p.bag,{wood:2,stone:2});
  assert.equal(craft(w,p,'axe','camp'),undefined);
  assert.ok([31,34].includes(hand(p).damage));
  learn('joiner');
  p.practice.hingeAxe=1;
  assert.match(article('hingeAxe'),/Hinge axe.*Familiarity 1/);
  assert.doesNotMatch(article('hingeAxe'),/practice/i);
});

test('Craft warns before spending the last trout in a marked load, with a receipt for the split',t=>{
  const {w,p,view}=household(t);
  Object.assign(p.bag,{fish:2,grain:3,herb:3});
  const s=p.tradeSlip={from:'crossing',to:'camp',key:'fish',day:1,amount:1,price:5,estimate:6,sold:0,earned:0,fares:1};
  const meal=()=>first(view('craft',{item:'meal'}));
  const cook=()=>{
    const act={kind:'craft',id:'meal'},result=command(w,p.id,act);
    assert.ok(result.ok,result.message);
    return actionFeedback(act,result,p);
  };
  assert.doesNotMatch(meal(),/Tracking ends/);
  assert.doesNotMatch(cook(),/Tracking ended/);
  assert.equal(p.bag.fish,1);
  assert.match(meal(),/Uses 1 trout from your load\. Tracking ends\./);
  assert.doesNotMatch(first(view('craft',{item:'axe'})),/Tracking ends/);
  assert.match(cook(),/Made 2 fish stew.*Tracking ended/);
  assert.equal(s.split,true);
  assert.match(view('market',{}),/Load split.*Cart fares 1 crown/);
  assert.doesNotMatch(meal(),/Tracking ends/);
});

test('the receipt describes the piece equipped, even when the next craft will be better',t=>{
  const {w,p}=household(t);
  const order={kind:'craft',id:'axe'};
  const result=command(w,p.id,order);
  assert.ok(result.ok,result.message);
  assert.equal(hand(p).damage,25);
  assert.match(actionFeedback(order,result,p),/Equipped .*Hewing axe · 25 damage/);
});

test('Before the lesson, show what an equipped axe adds. Show the pick’s use only at seams.',t=>{
  const {w,p,view}=household(t);
  const joiner=w.carriers.find(c=>c.trade==='joiner'),{x,z}=carrierSpot(w,joiner);
  Object.assign(p,{x,z});
  const axe=/either axe equipped.*faster.*2 more timber per tree/;
  const pick=/pick equipped.*faster.*2 more iron or stone per seam/;
  assert.match(view('workshops',{trade:'joiner'}),axe);
  assert.match(view('talk',{trade:'joiner',topic:'learn'}),axe);
  for(const id of ['axe','hingeAxe','pick']){
    const effect=id==='pick'?pick:axe;
    assert.match(first(view('craft',{item:id})),effect);
    const gear=makeGear(w,p,id,'camp');
    const card=()=>view('gear',{item:gear.id}).split('<article class="kitPiece">')[1].split('</article>')[0];
    assert.match(card(),effect);
    gear.wear=0;
    assert.match(card(),/Broken · After repair/);
    assert.doesNotMatch(card(),effect);
  }
  assert.doesNotMatch(first(view('craft',{item:'hammer'})),/per tree|per seam/);
});

test('The equipped tool adds two to the same harvest, shortens work and wears down',()=>{
  function collect(difficulty,kind,type,state='equipped'){
    const w=createWorld({seed:87201,difficulty}),p=addPlayer(w,'p1');
    const n=geography(w.seed).nodes.find(q=>q.kind===kind);
    Object.assign(p,{x:n.x,z:n.z});
    const gear=makeGear(w,p,type,'camp');
    if(state!=='in pack')assert.ok(command(w,p.id,{kind:'equip',id:gear.id}).ok);
    if(state==='broken')gear.wear=0;
    const start=p.bag[kind];
    const result=command(w,p.id,{kind:'gather',key:n.key});
    assert.ok(result.ok,result.message);
    const time=p.until-w.tick;
    for(let i=0;i<time;i++)tick(w);
    return {yield:p.bag[kind]-start,time,wear:gear.wear};
  }
  for(const [difficulty,kind,tool] of [['hearth','wood','hingeAxe'],['winter','wood','axe'],['road','iron','pick'],['iron','stone','pick']]){
    const ordinary=collect(difficulty,kind,'sword'),equipped=collect(difficulty,kind,tool);
    assert.ok(ordinary.yield>0);
    assert.equal(equipped.yield,ordinary.yield+2);
    assert.ok(equipped.time<ordinary.time);
    assert.equal(equipped.wear,99);
    assert.deepEqual(collect(difficulty,kind,tool,'in pack'),ordinary);
    assert.deepEqual(collect(difficulty,kind,tool,'broken'),{...ordinary,wear:0});
    assert.deepEqual(collect(difficulty,kind,tool==='pick'?'axe':'pick'),ordinary);
  }
});
