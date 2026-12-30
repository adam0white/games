import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { provision,relief } from '../experiments/exile/frontier/provisions.js';
import { goods, hasRecipe, RECIPES } from '../experiments/exile/frontier/progress.js';
import { boardPrice } from '../experiments/exile/frontier/economy.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

function camp(){
  const w=createWorld({seed:87201,difficulty:'hearth'}), p=addPlayer(w,'p1');
  for(const k of goods)p.bag[k]=2;
  const use=key=>command(w,'p1',{kind:'use',key});
  return {w,p,use};
}
test('Mounted riders can tell how to feed a spare measure without offering their promised barley',()=>{
  const {w,p}=camp();
  const select=()=>packPage({w,p,panel:{item:'grain'}});
  p.mounted=true;
  assert.match(select(),/Dismount to feed your horse/);
  assert.doesNotMatch(select(),/Feed horse ·/);
  p.pact={held:22,key:'grain',units:2,site:'fort',name:'Nell'};
  assert.doesNotMatch(select(),/feed your horse/i);
  assert.match(select(),/Review · Eat 1 barley<small>Reserved · 1 left · 0\.5 s/);
  p.pact=null;p.mounted=false;
  assert.doesNotMatch(select(),/Dismount to feed your horse/);
  assert.match(select(),/Feed horse · 1 barley/);
  assert.equal(p.bag.grain,2);
});

test('a full traveller can warm up with stew. Bread, barley and trout would waste a serving',()=>{
  const {w,p,use}=camp();
  Object.assign(p,{hunger:100,warmth:32});
  for(const k of ['bread','grain','fish']){
    const before=JSON.stringify(w);
    assert.equal(use(k).ok,false);
    assert.equal(JSON.stringify(w),before);
  }
  assert.equal(relief(p,'food'),'meal');
  assert.match(packPage({w,p,panel:{item:'meal'}}),/Warmth 32 → 82/);
  assert.equal(use('meal').ok,true);
  assert.equal(p.hunger,100);assert.equal(p.warmth,82);assert.equal(p.bag.meal,1);
  const back=restore(JSON.stringify(w)).players.p1;
  assert.deepEqual(back.bag,p.bag);assert.equal(back.warmth,82);
});
test('every advertised single use agrees with its actual change, including the healer bonus and saturation',()=>{
  for(const [k,stat,gain] of [['herb','health',14],['salve','health',44],['bread','hunger',40],['grain','hunger',12],['meal','hunger',75],['meal','warmth',50]]){
    for(const n of [12,98,100]){
      const {p,use}=camp();
      Object.assign(p,{health:100,hunger:100,warmth:100,[stat]:n});
      const preview=provision(p,k);
      assert.equal(preview.helps,n<100);
      const expected=Math.min(100,n+gain);
      assert.equal(preview.gains.find(g=>g.key===stat).after,expected);
      assert.equal(use(k).ok,n<100);
      assert.equal(p[stat],expected);assert.equal(p.bag[k],n<100?1:2);
    }
  }
  const {p,use}=camp();
  p.health=21;p.skills.push('healer');assert.equal(use('salve').ok,true);assert.equal(p.health,90);
});
test('all pack views show held goods once, exclude money and keep the selection inside the filter',()=>{
  const {w,p}=camp();
  p.tradeSlip={key:'meal',amount:3,sold:1,to:'hill'};
  p.pact={key:'meal',held:20,units:2,name:'A&B'};
  for(const mode of ['list','icons','paid']){
    const screen=category=>packPage({w,p,panel:{item:'meal',category},settings:{get:()=>mode}});
    const items=category=>[...screen(category).matchAll(/data-do="item" data-value="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(items('all'),goods);
    assert.match(screen('food'),/2 on your route to Lambing Hill/);
    assert.match(screen('food'),/2 promised to A&amp;B/);
    assert.doesNotMatch(screen('work'),/data-value="meal"|Fish stew/);
    assert.deepEqual([...items('food'),...items('work')].sort(),[...goods].sort());
    assert.match(screen('all'),new RegExp('supplies '+(mode==='paid'?'list':mode)));
    assert.match(screen('all'),new RegExp('data-value="packView\\|'+mode+'"[^>]*aria-pressed="true"'));
  }
  const stamp=()=>panelStateKey(w,p,'pack');
  const initial=stamp();
  p.warmth--;assert.notEqual(stamp(),initial);
  const next=stamp();
  w.market.camp.coin=0;assert.notEqual(stamp(),next);
  assert.match(packPage({w,p,panel:{item:'meal'}}),/can’t pay/);
});

test('Pack grades only the local funded bid using this player’s observations',()=>{
  const {w,p}=camp(),seenPrices=new Map();
  const view=(item,mode='paid')=>packPage({w,p,seenPrices,panel:{item},settings:{get:()=>mode}});
  p.purchases={grain:{crowns:59,units:4}};
  assert.doesNotMatch(view('grain'),/grade(Bad|Good|Best)|My estimate/);
  for(const key of ['grain','stone']){
    const notes=new Map();
    seenPrices.set(key,notes);
    for(const site of ['mine','fort','keep'])notes.set(site,boardPrice(w,p,site,key));
  }
  const before=structuredClone(seenPrices),grain=view('grain');
  assert.match(grain,/gradeBad">Bad<\/b> bid 1/);
  assert.match(view('stone'),/gradeBest">Best<\/b> bid 6/);
  assert.match(grain,/Avg\. paid · 14\.75 crowns each.*My estimate 7 crowns each.*Household · 59 crowns for 4/);
  for(const mode of ['list','icons'])assert.doesNotMatch(view('grain',mode),/14\.75|My estimate|Household · 59/);
  for(const site of ['mine','fort','keep'])w.market[site].grain=0;
  assert.equal(view('grain'),grain);
  w.market.camp.coin=0;
  assert.match(view('grain'),/No bid/);
  assert.doesNotMatch(view('grain'),/grade(Bad|Good|Best)/);
  Object.assign(p,{x:-62,z:28});
  assert.match(view('grain'),/No quote.*My estimate 7 crowns each/);
  assert.doesNotMatch(view('grain'),/grade(Bad|Good|Best)|Local bid/);
  assert.deepEqual(seenPrices,before);
});

test('Every stack opens its own prices. Recipes use the item or make the bow that fires the arrows.',()=>{
  const {w,p}=camp(),before=JSON.stringify(w);
  for(const item of goods){
    const detail=packPage({w,p,panel:{item}}).split('<article class="packItem"')[1];
    assert.match(detail,new RegExp('data-do="compare" data-value="'+item+'"'));
    const recipe=detail.match(/data-do="recipeLink" data-value="(\w+)"/)?.[1];
    if(provision(p,item)&&!['grain','herb'].includes(item))continue;
    assert.ok(hasRecipe(w,recipe),item);
    assert.ok(RECIPES[recipe].cost[item]||item==='arrow'&&recipe==='bow',item);
  }
  assert.equal(JSON.stringify(w),before);
});
