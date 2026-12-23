import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { originModules } from './daily-check.mjs';
import { run } from './measure-check.mjs';
import { start, play, save, replay, score, gear } from './sim.js';
import { available, restore } from './progress.js';
import { villageState, prepared } from './community.js';
import { campaign } from './campaign.js';
import { tables } from './words.js';

// Exercise the page handlers, translations and kit JSON storage in Node.
// With --origin, load the old page and its dependencies directly from Git.
const origin = process.argv.includes('--origin');
// Earliest Bucket Line page. origin/main~40 predates the game here.
const roundOne=process.argv.includes('--round-one');
if (origin) originModules('d121db7a');
else if (roundOne) originModules('eed9ea0b');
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
async function page(lang='en',legacy=false,auto=false,coordination={}) {
  globalThis.window={scrollTo(){},...coordination};
  const elements=new Map();
  function element() {
    return {
      children:[],dataset:{},style:{setProperty(){}},classList:{toggle(){}},parentElement:{},
      set id(id) { elements.set(id,this); },
      getAttribute(k) { return this[k]; },
      click() { if (!this.disabled) this.onclick(); },
      setAttribute(k,v) { this[k]=v; },
      replaceChildren(...nodes) { this.children=nodes; },
      append(...nodes) { this.children.push(...nodes); },
      prepend(...nodes) { this.children.unshift(...nodes); },
    };
  }
  const get=id=>elements.get(id);
  for (const [,id] of html.matchAll(/ id="([^"]+)"/g)) element().id=id;
  const labels=[...html.matchAll(/ data-i18n="([^"]+)"/g)].map(([,i18n])=>({...element(),dataset:{i18n}}));
  globalThis.location={search:'?lang='+lang+(auto?'&auto=1':'')};
  let storage;
  globalThis.addEventListener=(name,fn)=>{ if (name==='storage') storage=fn; };
  globalThis.requestAnimationFrame=fn=>{ if (auto && fn.name!=='animate') queueMicrotask(fn); };
  globalThis.document={querySelector:()=>null,body:element(),documentElement:{},addEventListener(){},getElementById:get,createElement:element,querySelectorAll:q=>q==='[data-i18n]'?labels:[]};
  const doc=document;
  await import((legacy?'baseline:/experiments/bucketline/main.js':'./main.js')+'?load='+ ++loads);
  const click=id=>{
    globalThis.document=doc;
    const b=get(id);
    assert.ok(b?.onclick && !b.disabled && !b.hidden,id);
    return b.onclick();
  };
  return {get,click,labels,doc,notify:oldValue=>storage({key,oldValue,newValue:store.get(key)})};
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
  const expected=play(start({fireId:id,seed:10,prep:prepared(villageState(),10)}),move);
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

for(const v of [1,2]) test('Crest charges demolition on the same turn as a kept promise v'+v,()=>{
  const s=[[5,1,5],[4,0,3,'promise']].reduce(play,start({v,fireId:'crest',seed:2}));
  assert.equal(s.trust[3],2);
  for (const trust of [2,3]) {
    const next=play({...s,trust:s.trust.with(3,trust)},[3,v===1?1:2,3,'shed']);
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

import { crew, required } from './sim.js';
import { replaySeason } from './season.js';
import { choose } from './bots.js';

function send(page,s,move=choose(s)) {
  const [post,,,job='line']=move;
  if (!move.length) page.click('fill');
  else {
    page.click('roofs'+post);
    if (job!=='line') page.click('ask'+job);
    for (const i of crew(move)) if (i!==required(s,post,job)) page.click('crew'+i);
    if (move.length===6) page.click('call'+move[5]);
    page.click('send');
  }
  return play(s,move);
}

for (const lang of ['en','tr']) {
  test(lang+' auto wins the opener without saving',async()=>{
    seed(veteran);
    const before=store.get(key);
    const a=await page(lang,false,true);
    assert.equal(a.doc.body.dataset.auto,'won');
    assert.equal(store.get(key),before);
  });
  test(lang+' village, stories, season, resume and replay',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    while (!s.outcome) s=send(a,s);
    assert.equal(a.doc.body.dataset.screen,'end');
    assert.ok(a.get('changes').children.length>=2);
    a.click('forward');
    assert.equal(a.doc.body.dataset.screen,'town');
    for(let i=0;i<6;i++) assert.ok(a.get('neighbour'+i)['aria-label']);
    const i=saved().town.helpers[0];
    a.click('neighbour'+i);
    a.click('dothanks');
    a.click('dosit');
    assert.equal(saved().town.people[i].events.thanks,1);
    assert.equal(saved().town.people[i].events.sit,1);
    a.click('tabworks');
    assert.ok(a.get('dowell').disabled);
    a.click('dodrill');
    a.click('tabledger');
    assert.ok(a.get('panel').children.length>=15);
    a.click('continue');
    assert.equal(saved().campaignCurrent.fireId,'pasture');
    assert.ok(saved().campaignCurrent.prep.drill);
    assert.equal(saved().town.drill,false);
    const before=saved();
    const b=await page(lang);
    b.click('townLink');
    b.click('switchMode');
    b.click('continue');
    s=send(b,replaySeason(saved().dry).current);
    const c=await page(lang);
    c.click('townLink');
    c.click('switchMode');
    c.click('continue');
    while (!s.outcome) s=send(c,s);
    assert.equal(saved().ledger.dryBest,1);
    const log=saved().dry;
    c.click('review');
    for (const move of s.moves) c.click('advance');
    assert.deepEqual(saved().dry,log);
    c.click('forward');
    c.click('tabworks');
    c.click('dowell');
    c.click('continue');
    assert.equal(replaySeason(saved().dry).current.water,7);
    assert.deepEqual(saved().campaignCurrent,before.campaignCurrent);
    assert.deepEqual(saved().town,before.town);
    while (c.doc.body.dataset.screen==='game') c.click('fill');
    assert.ok(replaySeason(saved().dry).over);
    c.click('forward');
    c.click('continue');
    assert.equal(saved().dry.seed,2);
    assert.equal(saved().ledger.dryBest,1);
  });
}

test('without either ownership API stale clicks cannot double-spend or rewind a resumed fire',async()=>{
  seed({town:{evenings:2}});
  const a=await page(), b=await page();
  for(const p of [a,b]) {p.click('townLink');p.click('tabworks');}
  a.click('dowell');
  b.click('dotower');
  assert.deepEqual(saved().town.works,['well']);
  assert.equal(saved().town.evenings,0);
  b.click('continue');
  const c=await page();
  c.click('resume');
  b.click('fill');
  const before=saved();
  c.click('fill');
  assert.deepEqual(saved(),before);
  assert.equal(c.doc.body.dataset.screen,'menu');
});

test('a stale v1 write cannot rewind a matching daily checkpoint',async()=>{
  const s=start({day:'2027-01-02'});
  seed({current:save(s)});
  const a=await page();
  a.click('resume');
  a.click('fill');
  const before=store.get(key);
  seed({current:save(s)});
  a.notify(before);
  assert.deepEqual(saved().dailyCurrent,save(play(s,[])));
});

if (origin) test('first build and new page alternate writes from two open tabs',async()=>{
  seed({seed:10});
  const old=await page('en',true), a=await page();
  a.click('play');
  let s=replay(saved().campaignCurrent);
  while (!s.outcome) s=send(a,s);
  a.click('forward');
  a.click('neighbour0');
  a.click('dosit');
  const prior=store.get(key);
  old.click('play');
  // Negative control. The actual old writer erased both maps.
  assert.equal(saved().fires,undefined);
  a.notify(prior);
  assert.deepEqual(saved().campaignLast,save(s));
  assert.equal(saved().town.people[0].events.sit,1);
  a.click('tabworks');
  a.click('dodrill');
  a.click('continue');
  let willow=start({seed:10});
  for (let i=0;i<2;i++) {
    // Without a storage event the next new write still reads both copies.
    willow=send(old,willow);
    a.click('fill');
    assert.deepEqual(saved().current,save(willow));
    assert.equal(saved().campaignCurrent.moves.length,i+1);
    assert.ok(saved().campaignCurrent.prep.drill);
  }
  while (!willow.outcome) {
    const before=store.get(key);
    willow=send(old,willow);
    a.notify(before);
  }
  assert.deepEqual(saved().campaignLast,save(s));
  assert.deepEqual(saved().last,save(willow));
  assert.equal(saved().current,null);
  assert.equal(saved().best[0],score(willow));
  assert.equal(saved().unlocked,1);
  assert.equal(saved().town.people[0].events.sit,1);
});

for(const lang of ['en','tr']) test(lang+' call a marked favour, cancel, send, resume and replay', async()=>{
  seed({seed:3,unlocked:5,town:{evenings:2}});
  const a=await page(lang);
  a.click('townLink');
  a.click('neighbour0');
  a.click('dosit');
  a.click('tabpeople');
  const t=tables[lang];
  assert.ok(a.get('neighbour0')['aria-label'].includes(t.favour));
  a.click('townMap');
  a.click('fire12');
  a.click('play');
  a.click('roofs1');
  a.click('crew0');
  a.click('crew1');
  assert.ok(a.get('crew0')['aria-label'].includes(t.favour));
  a.click('call0');
  assert.ok(a.get('voice').textContent.includes(t.agree));
  a.click('call0');
  a.click('call0');
  a.click('send');
  assert.equal(saved().campaignCurrent.moves[0][5],0);
  const b=await page(lang);
  b.click('resume');
  assert.ok(!b.get('crew0')['aria-label'].includes(t.favour));
  while(b.doc.body.dataset.screen==='game') b.click('fill');
  b.click('review');
  assert.ok(b.get('voice').textContent.includes(t.agree));
});

test('Daily Play leaves both the village and campaign resumable across reloads',async()=>{
  const current=save(play(start({seed:10}),[]));
  const campaignCurrent=save(play(start({fireId:'oath',seed:3}),[0,0,5,'promise']));
  seed({current,campaignCurrent});
  const a=await page();
  a.click('daily');
  a.click('play');
  a.click('fill');
  assert.deepEqual(saved().current,current);
  assert.deepEqual(saved().campaignCurrent,campaignCurrent);
  const daily=saved().dailyCurrent;
  assert.ok(daily.day);
  assert.deepEqual(daily.moves,[[]]);
  for (const [mode,id,key] of [['campaign','resume','campaignCurrent'],['campaign','resumeOld','current'],['daily','resume','dailyCurrent']]) {
    const b=await page();
    b.click(mode);
    const before=saved();
    b.click(id);
    b.click('fill');
    assert.deepEqual(saved()[key],save(play(replay(before[key]),[])));
    for (const other of ['current','dailyCurrent','campaignCurrent']) if (other!==key)
      assert.deepEqual(saved()[other],before[other]);
  }
  const c=await page();
  c.click('daily');
  c.click('resume');
  while (c.doc.body.dataset.screen==='game') c.click('fill');
  assert.equal(saved().dailyCurrent,null);
  assert.ok(saved().current && saved().campaignCurrent);
});

test('six compact neighbour rows keep Continue above the list in both languages',async()=>{
  const css=readFileSync(new URL('./style.css',import.meta.url),'utf8');
  assert.ok(html.indexOf('id="continue"')<html.indexOf('id="panel"'));
  for (const lang of ['en','tr']) {
    seed({town:{evenings:2,helpers:[0],debt:[0],favours:[0],people:Array.from({length:6},
      ()=>({events:{kept:1},last:'kept',damage:['shed']}))}});
    const a=await page(lang);
    a.click('townLink');
    const rows=a.get('panel').children.filter(el=>el.className==='neighbour');
    assert.equal(rows.length,6);
    for (const row of rows) assert.ok(row['aria-label'].includes(tables[lang].repairs));
    assert.ok(a.get('neighbour0')['aria-label'].includes(tables[lang].hurt));
    assert.ok(a.get('panel').children.length<=7,'at most one short hint above the six rows');
  }
  const rule=css.match(/\.neighbour\{([^}]+)\}/)[1];
  const height=Number(rule.match(/(?:^|;)height:(\d+)px/)?.[1]);
  assert.ok(height>=43 && 6*height+5*5<=300,'six touch targets and gaps in 300px');
  assert.match(css,/\.neighbour span\{[^}]*white-space:nowrap/);
});

if (roundOne) test('round-one Resume at revision 2 loses the well and drill until the storage event',async()=>{
  seed({town:{works:['well'],evenings:2}});
  const a=await page();
  for (const id of ['townLink','tabworks','dodrill','continue']) a.click(id);
  const prior=store.get(key), before=saved();
  assert.equal(before.revision,2);
  assert.deepEqual(before.campaignCurrent.prep.works,['well']);
  assert.ok(before.campaignCurrent.prep.drill);
  const old=await page('en',true);
  old.click('resume');
  assert.equal(saved().revision,2);
  assert.equal(saved().campaignCurrent.prep,undefined);
  a.notify(prior);
  assert.deepEqual(saved().campaignCurrent,before.campaignCurrent);
  assert.equal(saved().revision,3);
  a.notify(prior);
  assert.equal(saved().revision,3);
  old.click('fill');
  assert.equal(saved().campaignCurrent.prep,undefined);
  const rest=play(replay(before.campaignCurrent),[]);
  a.notify(prior);
  assert.deepEqual(saved().campaignCurrent,save(rest));
  a.click('pause');
  a.click('leave');
  a.click('resume');
  a.click('fill');
  assert.deepEqual(saved().campaignCurrent,save(play(rest,[])));
});

// Hold the request until the callback returns, or simulate either loss signal
// independently. Never transfer save data through the fake lock manager.
function webLocks(signal='reject') {
  let owner, saves=Promise.resolve();
  const requests=[];
  function request(name,options,callback) {
    assert.equal(options.mode,'exclusive');
    if (name==='bucketline:save') {
      assert.ok(!options.steal);
      saves=saves.then(()=>callback({name}));
      return saves;
    }
    assert.equal(name,'bucketline:writer');
    assert.equal(!!options.ifAvailable,!options.steal);
    requests.push(options.steal);
    if (owner && !options.steal) return Promise.resolve(callback(null));
    if (owner) setImmediate(owner.lose); // The grant precedes notification in the old tab.
    const pending=Promise.withResolvers(), released=Promise.withResolvers();
    const token=owner={lose:signal==='reject' ? ()=>pending.reject(Error('stolen')) : released.resolve};
    const held=callback({name,released:released.promise});
    assert.ok(held instanceof Promise);
    held.then(()=>{
      if (owner===token) owner=null;
      pending.resolve();
    });
    return pending.promise;
  }
  return {navigator:{locks:{request}},requests};
}

function blocked(p,lang) {
  assert.equal(p.get('app').hidden,true);
  assert.equal(p.get('elsewhere').hidden,false);
  assert.equal(p.get('busy').textContent,tables[lang].busy);
  assert.equal(p.get('take').textContent,tables[lang].take);
}
function winnings() {
  const d=saved();
  assert.equal(d.best.buckets,2305);
  assert.deepEqual(d.fires.buckets,['trust:0','spare:1']);
  assert.deepEqual(d.ledger.goals,['rest']);
  assert.equal(d.town.evenings,2);
  assert.deepEqual(d.town.helpers.toSorted(),[0,1,2,3,4,5]);
}
const setting=(p,row)=>p.get('prefs').children[row].children[3];

for (const signal of ['reject','release']) test('takeover stops actions and repairs on '+signal,async()=>{
  const locks=webLocks(signal);
  seed({revision:3});
  const a=await page('en',false,false,locks);
  a.click('play');
  let s=replay(saved().campaignCurrent);
  while (s.turn<9) s=send(a,s);
  assert.equal(saved().revision,13);
  const b=await page('tr',false,false,locks);
  blocked(b,'tr');
  const prior=store.get(key);
  b.notify(null);
  assert.equal(store.get(key),prior);
  a.click('pause');
  const preference=setting(a,0);
  a.click('return');
  send(a,s);
  assert.equal(saved().revision,14);
  winnings();
  const taking=b.click('take');
  await Promise.resolve();
  blocked(b,'tr'); // A has yet to receive its loss signal.
  await taking;
  blocked(a,'en');
  assert.equal(b.doc.body.dataset.screen,'menu');
  assert.equal(b.get('fire1').getAttribute('aria-pressed'),'true');
  b.click('townLink');
  b.click('tabworks');
  b.click('dowell');
  const spent=store.get(key);
  assert.deepEqual(saved().town.works,['well']);
  assert.equal(saved().town.evenings,0);
  preference.click();
  a.notify(prior);
  assert.equal(store.get(key),spent);
  await a.click('take');
  blocked(b,'tr');
  assert.equal(store.get(key),spent);
  assert.deepEqual(locks.requests,[false,false,true,true]);
});

test('a preference at revision 13 and a win must run in order',async()=>{
  const locks=webLocks();
  const win=run(start({fireId:'buckets'}));
  seed({revision:13,campaignCurrent:{...save(win),moves:win.moves.slice(0,-1)}});
  const a=await page('en',false,false,locks), b=await page('en',false,false,locks);
  blocked(b,'en');
  a.click('pause');
  setting(a,0).click();
  assert.equal(saved().revision,14);
  await b.click('take');
  b.click('resume');
  send(b,replay(saved().campaignCurrent),win.moves.at(-1));
  assert.equal(saved().look,'dusk');
  winnings();
  const before=store.get(key);
  setting(a,1).click();
  assert.equal(store.get(key),before);
});

test('a second page cannot advance a legacy overwrite past a pending win',async()=>{
  const locks=webLocks();
  seed({revision:3});
  const a=await page('en',false,false,locks);
  a.click('play');
  let s=replay(saved().campaignCurrent);
  while (s.turn<9) s=send(a,s);
  const stale=saved();
  send(a,s);
  winnings();
  a.click('home');
  a.click('pause');
  seed({...stale,best:{pass:2001}});
  assert.equal(saved().best.buckets,undefined);
  const b=await page('en',false,false,locks);
  blocked(b,'en');
  assert.equal(saved().revision,13);
  // No storage event or menu refresh. The preference write must repair it.
  setting(a,0).click();
  setting(a,1).click();
  winnings();
  assert.equal(saved().best.pass,2001);
  assert.equal(saved().look,'dusk');
  assert.equal(saved().sound,'off');
  await b.click('take');
  winnings();
});

test('auto runs beside a player without taking play or touching the save',async()=>{
  const locks=webLocks();
  seed(veteran);
  const a=await page('en',false,false,locks);
  const before=store.get(key);
  const b=await page('en',false,true,locks);
  assert.equal(a.get('elsewhere').hidden,true);
  assert.equal(a.get('app').hidden,false);
  assert.equal(b.doc.body.dataset.auto,'won');
  assert.equal(b.get('elsewhere').hidden,true);
  assert.equal(store.get(key),before);
  assert.equal(locks.requests.includes(true),false);
});


// Round three review: what the first fire says must match what is on screen.
import { hottest } from './sim.js';
import { names } from './people.js';
import { answerWords } from './words.js';

const said=p=>[p.get('voice').textContent,p.get('reason').textContent].join(' ');
const agreeing=p=>names.filter((_,i)=>p.get('crew'+i).className==='yes');
const guided=(p,prompt)=>{
  assert.equal(p.get('guide').hidden,false);
  assert.equal(p.get('prompt').textContent,prompt);
};

for (const [lang,t] of Object.entries(tables)) {
  test(lang+' the pick prompt follows the offers on screen',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    a.click('roofs'+hottest(s));
    assert.ok(agreeing(a).length>=2);
    guided(a,t.guidePick);
    a.click('fill');
    s=play(s,[]);
    a.click('roofs'+hottest(s));
    assert.deepEqual(agreeing(a),['Can']);
    guided(a,t.guideCounter);
    // The prompt asks for a counter-offer, so that pair can go.
    a.click('crew1');
    guided(a,t.guideCounter);
    a.click('crew0');
    assert.equal(a.get('game').dataset.step,'read');
    a.click('readAnswer');
    a.click('send');
    assert.equal(saved().campaignCurrent.moves.length,2);
  });
  test(lang+' nobody refuses before the player asks on the first fire',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    const neutral=()=>{
      assert.equal(a.get('reply').dataset.kind,'neutral');
      assert.equal(a.get('voice').textContent,t.unasked);
      assert.equal(a.get('reason').textContent,'');
    };
    neutral();
    a.click('skip');
    neutral();
    a.click('roofs'+hottest(replay(saved().campaignCurrent)));
    assert.equal(a.get('reply').dataset.kind,'refused');
    // Ada is watching for embers. She must say so.
    assert.equal(a.get('voice').textContent,'Ada “'+t.voiceguard00+'”');
    assert.ok(a.get('reason').textContent.includes(t['norm:guard']));
  });
  test(lang+' every guard refusal has its own line',()=>{
    const say=k=>t[k]??k;
    for (const name of names) for (const turn of [0,1]) {
      const reply={name,verdict:'refused',action:'watchRoof',plan:'line'};
      const guard=answerWords(say,{...reply,reason:'norm:guard'},turn).quote;
      const tired=answerWords(say,{...reply,action:'pump',reason:'norm:spent'},turn).quote;
      assert.notEqual(guard,tired);
      assert.ok(!guard.includes('voice'),guard);
    }
  });
  test(lang+' live and replay give the same order the same speaker',async()=>{
    const spoken=[];
    for (const taps of [[1,2],[2,1]]) {
      seed({});
      const a=await page(lang);
      a.click('play');
      a.click('roofs'+hottest(replay(saved().campaignCurrent)));
      for (const i of taps) a.click('crew'+i);
      spoken.push(said(a));
      a.click('send');
      while (a.doc.body.dataset.screen==='game') a.click('fill');
      a.click('review');
      spoken.push(said(a));
    }
    assert.ok(spoken[0].startsWith('Can'),spoken[0]);
    assert.deepEqual(new Set(spoken).size,1,spoken.join('\n'));
  });
  test(lang+' an interrupted selection resumes at the pick step',async()=>{
    const picking=p=>{
      guided(p,t.guidePick);
      assert.equal(p.get('game').dataset.step,'pick');
      assert.equal(p.get('readAnswer').hidden,true);
      assert.equal(p.get('skip').disabled,false);
    };
    for (const step of ['read','send']) for (const reload of [true,false]) {
      seed({});
      const a=await page(lang);
      a.click('play');
      a.click('roofs'+hottest(replay(saved().campaignCurrent)));
      a.click('crew1');
      a.click('crew2');
      if (step==='send') a.click('readAnswer');
      assert.equal(a.get('game').dataset.step,step);
      a.click('pause');
      let b=a;
      if (reload) b=await page(lang);
      else a.click('leave');
      b.click('resume');
      picking(b);
      // Taking a neighbour back out is the same unfinished selection.
      b.click('crew1');
      b.click('crew2');
      assert.equal(b.get('game').dataset.step,'read');
      b.click('crew2');
      picking(b);
    }
    // Resting with a pair chosen drops the pair too.
    seed({});
    const a=await page(lang);
    a.click('play');
    a.click('crew1');
    a.click('crew2');
    a.click('fill');
    assert.equal(a.get('game').dataset.step,'pick');
    assert.equal(a.get('guide').hidden,false);
  });
}
