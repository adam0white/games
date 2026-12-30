import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { recipeQuote } from '../experiments/exile/frontier/progress.js';

// Two renderings of the same day, with only this household’s private ledger.
// No simulation, hidden clocks, other travellers’ records or commands.
function fixture(t,room=false){
  const p={id:'p2',title:'Merryn',x:-111,z:-83,online:true,health:63,skills:[],xp:0,
    story:{generation:1,endings:{},lineage:[]},bag:{wood:4,stone:2,iron:1,coin:1},gear:[],patterns:{},practice:{}};
  const w={seed:20261229,day:104,tick:619791,dayTime:1791,dayLength:6000,regrow:{},flood:0,
    carriers:[{trade:'joiner',site:'mine',trip:null}],tech:[],market:{mine:{}},built:{},offers:[],players:{p2:p},
    deceased:['carrier-joiner']};
  const host={dataset:{},querySelectorAll:()=>[],querySelector:()=>null},prior=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  function show(page,fields={}){
    const copy=structuredClone(w);
    renderPanel({w,p,room,panel:{page,...fields}});
    assert.deepEqual(w,copy);
    return host.innerHTML;
  }
  return {w,p,show};
}
const first=html=>html.split('<div class="recipeGrid">')[1].split('</article>')[0];
const recipe=html=>html.match(/data-do="recipeLink" data-value="([^"]+)"/)?.[1];

test('a closed workshop leads to a different recipe without charging the learner',t=>{
  const {w,p,show}=fixture(t);
  for(const html of [show('workshops'),first(show('craft',{item:'hingeAxe'})),show('talk',{trade:'joiner'})]){
    assert.match(html,/Hinge axe.*Workshop closed.*Cora died/);
    assert.match(html,/View Hewing axe recipe/);
    assert.doesNotMatch(html,/Make &amp; equip|Make & equip|data-do="act"|materialCost|Find teacher|Meet a craftsperson|Use pattern/);
    assert.equal(recipe(html),'axe');
    const other=first(show('craft',{item:recipe(html)}));
    assert.match(other,/Hewing axe.*Timber<\/span><\/th><td>4<\/td><td>2<\/td>.*Stone<\/span><\/th><td>2<\/td><td>2<\/td>.*Make & equip/);
    assert.doesNotMatch(other,/Hinge axe|Iron|disabled/);
  }
  assert.ok(recipeQuote(w,p,'hingeAxe').lock);
});

test('all six alternatives open the matching gear recipe with its usual requirements',t=>{
  const {w,show}=fixture(t);
  for(const [trade,item,ordinary,gate] of [
    ['joiner','hingeAxe','axe'],['tailor','stormCape','cloak','Learn Ropewalk'],
    ['smith','bellHammer','hammer','Learn Bloomery'],['sailor','lashSpear','spear'],
    ['cobbler','reedCoat','leather'],['bowyer','ringBow','bow'],
  ]){
    w.carriers[0].trade=trade;
    w.deceased=['carrier-'+trade];
    const card=first(show('craft',{item}));
    assert.equal(recipe(card),ordinary,trade);
    assert.equal(recipe(show('workshops')),ordinary);
    const next=show('craft',{item:recipe(card)});
    assert.match(next,/data-value="kit" aria-pressed="true"/);
    if(gate)assert(first(next).includes(gate));
  }
});

test('an heir sees their own lesson, with the place and day, but an axe alone does not teach it',t=>{
  const {w,p,show}=fixture(t);
  p.story.generation=2;
  p.gear=[{type:'hingeAxe',maker:'Rowan',teacher:'Cora'}];
  p.workshopTales={joiner:{reply:'cart',day:57}};
  assert.equal(recipe(show('workshops')),'axe');
  assert.match(show('workshops'),/1 in pack/);
  assert.doesNotMatch(show('workshops'),/Use pattern|I swung the post|After the lesson/);
  p.patterns.joiner={name:'Cora',day:66,site:'crossing',meters:34};
  const page=show('workshops');
  assert.match(page,/Hinge axe.*Cora.*household.*Bell Ferry.*day 66.*Use pattern/);
  assert.equal(recipe(page),'hingeAxe');
  assert.equal(recipeQuote(w,p,'hingeAxe').lock,'');
  assert.match(first(show('craft',{item:recipe(page)})),/Hinge axe.*Make & equip/);
});

test('a temporary rest keeps the teacher available and a confirmed closure refreshes both pages',t=>{
  const {w,p,show}=fixture(t);
  w.deceased=[];
  w.unavailable=['carrier-joiner'];
  const then=page=>panelStateKey(w,p,page);
  assert.match(first(show('craft',{item:'hingeAxe'})),/Find teacher/);
  assert.doesNotMatch(show('workshops'),/died|Workshop closed|Hewing axe/);
  w.unavailable=[];
  w.sleeping=['joiner'];
  assert.doesNotMatch(show('workshops'),/died|Workshop closed|Hewing axe/);
  w.sleeping=[];
  const keys=['craft','workshops'].map(then);
  w.deceased=['carrier-joiner'];
  for(const [i,page] of ['craft','workshops'].entries())assert.notEqual(then(page),keys[i]);
  assert.equal(recipe(show('workshops')),'axe');
});

test('a companion’s visible axe proves nothing about this household’s lesson',t=>{
  const {w,show}=fixture(t,true);
  w.players.p1={id:'p1',title:'Rowan',online:true,health:63,story:{age:31,generation:2},
    gear:[{id:'axe1',type:'hingeAxe',name:'Hinge axe',grade:2,wear:96}],worn:{hand:'axe1'}};
  w.carriers.push({trade:'tailor',site:'hill',trip:null});
  const row=show('workshops',{trade:'joiner'});
  assert.match(row,/Meet a craftsperson.*Cora died.*Tailor/);
  assert.doesNotMatch(row,/in pack|Rowan|Use pattern|carrier-joiner/);
  assert.equal(recipe(row),'axe');
  assert.equal(recipe(first(show('craft',{item:'hingeAxe'}))),'axe');
});
