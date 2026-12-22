import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { originModules } from './daily-check.mjs';
import { run } from './measure-check.mjs';
import { start, play, save, replay, score, gear } from './sim.js';
import { available, restore } from './progress.js';
import { campaign } from './campaign.js';
import { tables } from './words.js';

// Exercise the page handlers, translations and kit JSON storage in Node.
// With --origin, load the old page and its dependencies directly from Git.
const origin = process.argv.includes('--origin');
if (origin) originModules();
const doubles = {
  '../kit/lab.js':'export const lab=()=>null',
  '../kit/zoom.js':'export function playZoom(){}',
  '../kit/home.js':'export function hubLink(){}',
  '../kit/tomorrow.js':'export function tomorrow(){}',
  './village.js':'export function village(){} export const colors=[]',
  './sound.js':'export const audio=()=>({cue(){},snd:{hold(){},release(){},unlock(){}},music:{draw(){}}})',
};
registerHooks({
  resolve(id, context, next) {
    return Object.hasOwn(doubles,id) ? {url:'data:text/javascript,'+encodeURIComponent(doubles[id]),shortCircuit:true} : next(id,context);
  },
});
const key='bucketline:brigade', store=new Map();
const saved=()=>JSON.parse(store.get(key));
const seed=data=>store.set(key,JSON.stringify({v:1,...data}));
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
Object.assign(globalThis,{window:{scrollTo(){}},addEventListener(){},requestAnimationFrame(){},matchMedia:()=>({matches:true})});
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
let loads=0;
async function page(lang='en',legacy=false) {
  const elements=new Map();
  function element() {
    return {
      children:[],dataset:{},style:{setProperty(){}},classList:{toggle(){}},parentElement:{},
      set id(id) { elements.set(id,this); },
      setAttribute(k,v) { this[k]=v; },
      replaceChildren(...nodes) { this.children=nodes; },
      append(...nodes) { this.children.push(...nodes); },
      prepend(...nodes) { this.children.unshift(...nodes); },
    };
  }
  const get=id=>elements.get(id);
  for (const [,id] of html.matchAll(/ id="([^"]+)"/g)) element().id=id;
  const labels=[...html.matchAll(/ data-i18n="([^"]+)"/g)].map(([,i18n])=>({...element(),dataset:{i18n}}));
  globalThis.location={search:'?lang='+lang};
  globalThis.document={querySelector:()=>null,body:element(),documentElement:{},addEventListener(){},getElementById:get,createElement:element,querySelectorAll:q=>q==='[data-i18n]'?labels:[]};
  await import((legacy?'baseline:/experiments/bucketline/main.js':'./main.js')+'?load='+ ++loads);
  const click=id=>{
    const b=get(id);
    assert.ok(b?.onclick && !b.disabled && !b.hidden,id);
    b.onclick();
  };
  return {get,click,labels};
}

const read=d=>restore(d,{tool:'plain'},{tool:gear});
const again=d=>read(JSON.parse(JSON.stringify(d)));
const veteran={unlocked:5,seed:10};
for (const [id,index] of [['pasture',1],['oath',4]]) test(id+' keeps v1 resume and replay intact',async()=>{
  const willow=run(start({seed:10}));
  const current={...save(willow),moves:willow.moves.slice(0,1)};
  const last=save(run(start({day:'2027-01-05'})));
  seed({...veteran,current,last});
  const {click}=await page();
  click('fire'+index);
  click('play');
  assert.deepEqual(saved().current,current);
  const move=id==='oath'?[0,0,2,'promise']:[5,2,5];
  click('roofs'+move[0]);
  if (move[3]) click('askpromise');
  click('crew'+move[1]);
  if (!move[3]) click('crew'+move[2]);
  click('send');
  const expected=play(start({fireId:id,seed:10}),move);
  assert.deepEqual(saved().current,current);
  assert.deepEqual(saved().campaignCurrent,save(expected));
  if (origin) {
    const old=await page('en',true);
    old.click('resume');
    assert.equal(document.body.dataset.screen,'game');
    const [roof,a,b]=willow.moves[1];
    for (const button of ['roofs'+roof,'crew'+a,'crew'+b,'send']) old.click(button);
    assert.deepEqual(saved().current,{...current,moves:willow.moves.slice(0,2)});
  }
  const legacy=saved().current;
  const back=await page();
  back.click('resume');
  assert.ok(back.get('eyebrow').textContent.startsWith((index+1)+' · '));
  assert.deepEqual(replay(saved().campaignCurrent),expected);
  for (let i=0;i<14 && document.body.dataset.screen==='game';i++) back.click('fill');
  assert.equal(document.body.dataset.screen,'end');
  assert.equal(saved().campaignCurrent,null);
  assert.deepEqual(saved().current,legacy);
  assert.deepEqual(saved().last,last);
  assert.equal(saved().campaignLast.fireId,id);
  back.click('review');
  assert.ok(back.get('eyebrow').textContent.startsWith((index+1)+' · '));
  const menu=await page();
  menu.click('watchOld');
  assert.ok(menu.get('eyebrow').textContent.startsWith(last.day));
  if (origin) {
    const old=await page('en',true);
    old.click('watch');
    assert.ok(old.get('eyebrow').textContent.startsWith(last.day));
  }
});

test('recover misplaced campaign records and finish a village without replacing either',async()=>{
  const current=save(play(start({fireId:'oath',seed:10}),[0,0,2,'promise']));
  const last=save(run(start({fireId:'pasture',seed:10})));
  const migrated=read({v:1,current,last});
  assert.deepEqual(migrated.campaignCurrent,current);
  assert.deepEqual(migrated.campaignLast,last);
  assert.equal(migrated.current,null);
  assert.equal(migrated.last,null);
  assert.deepEqual(again(migrated),migrated);
  const village=save(run(start({seed:10})));
  seed({...migrated,current:{...village,moves:village.moves.slice(0,-1)}});
  const {click}=await page();
  click('resumeOld');
  click('fill');
  assert.equal(saved().current,null);
  assert.deepEqual(saved().last,village);
  assert.deepEqual(saved().campaignCurrent,current);
  assert.deepEqual(saved().campaignLast,last);
});

test('a later village win fills missing credits even with an existing fires map',async()=>{
  const willow=run(start({seed:10}));
  const current={...save(willow),moves:willow.moves.slice(0,-1)};
  seed(read({v:1,current}));
  if (origin) {
    const old=await page('en',true);
    old.click('resume');
    assert.deepEqual(willow.moves.at(-1),[]);
    old.click('fill');
    assert.equal(saved().unlocked,1);
  } else seed({...saved(),unlocked:1,best:{0:score(willow)}});
  const d=read(saved());
  assert.deepEqual(d.fires,{buckets:[]});
  assert.equal(d.best[0],score(willow));
  assert.ok(available(d,campaign[1]));
  assert.deepEqual(again(d),d);
  const later=again({...d,unlocked:3,fires:{buckets:['heat:23'],crust:null}});
  assert.deepEqual(later.fires,{buckets:['heat:23'],pass:[],crust:[]});
  assert.deepEqual(again(later),later);
});

test('campaign chapter wins restore village unlocks and gear, but openers alone do not',()=>{
  const partial={v:1,unlocked:0,fires:{buckets:[],pasture:[]}};
  assert.equal(again(partial).unlocked,0);
  const d=again({...partial,tool:'tank',fires:{...partial.fires,orchard:['early']}});
  assert.equal(d.unlocked,1);
  assert.equal(d.tool,'tank');
  assert.deepEqual(again(d),d);
});

test('Crest charges demolition on the same turn as a kept promise',()=>{
  const s=[[5,1,5],[4,0,3,'promise']].reduce(play,start({fireId:'crest',seed:2}));
  assert.equal(s.trust[3],2);
  for (const trust of [2,3]) {
    const next=play({...s,trust:s.trust.with(3,trust)},[3,1,3,'shed']);
    assert.equal(next.kept,1);
    assert.equal(next.gap,3);
    assert.equal(next.trust[3],trust);
  }
});

for(const [lang,t] of Object.entries(tables)) {
  test(lang+' teaches unseen mechanics on a veteran’s first fire',async()=>{
    for(const i of [10,7,13]) {
      seed(veteran);
      const {get,click}=await page(lang);
      click('fire'+i);
      for(const rule of campaign[i].rules) assert.ok(get('problem').textContent.includes(t[rule+'Tip']),rule);
      click('play');
      for(const rule of campaign[i].rules) {
        assert.ok(!get('tip').hidden && get('tip').textContent.includes(t[rule+'Tip']),rule);
      }
    }
    // Beacon introduced goat, promise and river. Bricks still needs shed.
    const first=await page(lang);
    first.click('resume');
    first.click('fill');
    const next=await page(lang);
    next.click('fire10');
    next.click('play');
    assert.equal(next.get('tip').textContent,t.shedTip);
  });
  test(lang+' settings count the roofs hit on turn 8',async()=>{
    seed(veteran);
    const {get,click,labels}=await page(lang);
    for(const i of [5,7,8,0,10]) {
      click('fire'+i);
      click('pause');
      const n=start({fireId:campaign[i].id}).sparks[7].length;
      const expected=lang==='en'?'Embers strike '+n+' roofs on turn 8':'8. turda '+n+' çatıya kor düşer';
      const rule=get('rule1')??labels.find(el=>el.dataset.i18n==='rule1');
      assert.ok(rule.textContent.includes(expected),rule.textContent);
      click('return');
    }
  });
}

test('the menu survives malformed scores and retains every finite entry',async()=>{
  const valid={0:2011,'2027-01-01':2140,oath:1980};
  const best={...valid,buckets:{toString:'x'},pasture:'90',pass:null,ford:[],crest:true};
  seed({best});
  const {click}=await page();
  click('play');
  assert.deepEqual(saved().best,valid);
  assert.deepEqual(read({v:1,best:{...valid,crest:Infinity,ford:NaN}}).best,valid);
});
