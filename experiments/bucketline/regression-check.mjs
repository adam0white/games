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
import { goals as ledgerGoals } from './ledger.js';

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

// The way out of the advice is in Pause.
const skipTips=a=>{
  a.click('pause');
  a.click('skip');
  assert.equal(a.doc.body.dataset.screen,'game');
};
const read=d=>restore(d,{tool:'plain'},{tool:gear});
const again=d=>read(JSON.parse(JSON.stringify(d)));
const veteran={unlocked:5,seed:10};
// Played a daily before the village was paced. Sees every part from the start.
const played={best:{'2026-12-20':1}};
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
  menu.click('pause');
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

// The goat's lines name its owner, read from the board.
const goatLine=(t,p,key='goatTip')=>{
  const owner=Number(Object.keys(names).find(i=>p.get('roofs'+i) && texts(p.get('roofs'+i)).includes(t.goat)));
  return fill(t[key],{name:shownNames[owner],own:t['own'+owner]});
};
for(const [lang,t] of Object.entries(tables)) {
  test(lang+' teaches unseen mechanics on a veteran’s first fire',async()=>{
    for(const i of [10,7,13]) {
      seed(veteran);
      const {get,click}=await page(lang);
      click('fire'+i);
      const listed=get('problem').textContent;
      click('play');
      for(const rule of campaign[i].rules) {
        const line=rule==='goat'?goatLine(t,{get}):t[rule+'Tip'];
        assert.ok(listed.includes(line),rule);
        assert.ok(!get('tip').hidden && get('tip').textContent.includes(line),rule);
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
    seed(played);
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    while (!s.outcome) s=send(a,s);
    assert.equal(a.doc.body.dataset.screen,'end');
    // Only a neighbour for whom something changed has a row.
    const moved=sites.some(i=>saved().town.people[i].standing!==2);
    assert.ok(!moved || a.get('changes').children.some(row=>row.children.length===3 && row.children[2].textContent));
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
    // What is earned shows. The rest opens on a tap, and every goal is somewhere.
    for (const [id,copy] of Object.entries(ledgerGoals)) if (id!=='high') assert.ok(all(a.get('panel')).includes(copy[Number(lang==='tr')]),id);
    assert.ok(a.get('panel').children.find(el=>all(el).startsWith(tables[lang].pending)));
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
  seed({...played,seed:10});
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
  a.click('campaign');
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

test('Daily Play leaves both the village and campaign resumable across reloads',async t=>{
  // A day whose fire outlasts two rests. On 2026-12-24 two rests lose it.
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,11,23,12)});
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

test('Resume lays the fire out again, because the phone may have turned while paused',()=>{
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8');
  const resume=main.slice(main.indexOf('function resume()'),main.indexOf("$('pause').onclick=pause"));
  assert.match(resume,/show\('game'\);[\s\S]*renderOrder\(\);/);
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
  // The goals and notes around the rows are gone, so the rows may breathe.
  assert.ok(height>=44 && 6*height+5*4<=330,'six touch targets and gaps in 330px');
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
const setting=(p,row)=>p.get('prefs').children[row].children[1].children[1];

for (const signal of ['reject','release']) test('takeover stops actions and repairs on '+signal,async()=>{
  const locks=webLocks(signal);
  seed({...played,revision:3});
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
  a.click('forward');
  a.click('campaign');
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
    skipTips(a);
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

// Round four review: the fire screen says what is true, and a saved fire is
// only deleted when the player chooses that.
import { answer } from './people.js';
import { council, sites } from './sim.js';
import { threatened } from './aims.js';
import { dryBoard } from './season.js';

const fill=(text,vars)=>text.replace(/\{(\w+)\}/g,(_,k)=>vars[k]);
const texts=el=>typeof el==='string'?[el]:[el.textContent,...(el.children??[]).flatMap(texts)].filter(Boolean);
const shownNames=['Ada','Can','Ece','Ali','Nur','Cem'];
// Rest until the check holds, on the seed that gets there first.
function reach(fireId,holds,moves=()=>[[]]) {
  for (let n=1;n<400;n++) for (const rests of [0,1,2,3,4,5,6,7,8,9]) {
    let s=start({fireId,seed:n,prep:prepared(villageState(),n)});
    for (let i=0;i<rests && !s.outcome;i++) s=play(s,moves(s)[0]);
    if (!s.outcome && holds(s)) return s;
  }
  assert.fail('no board for '+fireId);
}
async function open(s,lang='en',more={}) {
  seed({...veteran,seenRules:['goat','shed','promise','river'],...more,campaignCurrent:save(s)});
  const a=await page(lang);
  a.click('resume');
  assert.equal(a.doc.body.dataset.screen,'game');
  return a;
}
const best=s=>[choose(s)];

for (const [lang,t] of Object.entries(tables)) {
  test(lang+' refusals decline the order, never the offer, and heat is blamed only for heat',()=>{
    const say=(k,v={})=>fill(t[k]??k,v), quotes=new Map();
    // Tired or fresh, wary or close, every flag. The full 0–5 energy sweep takes
    // 25 s and gives the same lines.
    for (let i=0;i<6;i++) for (const energy of [1,3]) for (const trust of [1,2,3])
      for (const job of ['line','shed','river']) for (let f=0;f<64;f++) {
        const [own,danger,post,goat,favour,guard]=[1,2,4,8,16,32].map(bit=>Boolean(f&bit));
        if (favour || guard && own || goat && !own || job==='shed' && !post) continue;
        const reply=answer(i,energy,trust,own,danger,post,job,goat,favour,guard);
        // The stay-home lines say embers are due. HF offers it only then.
        if (reply.action==='watchRoof') assert.ok(guard);
        if (reply.action===reply.plan) continue;
        for (const turn of [0,1]) {
          const {quote,detail}=answerWords(say,reply,turn,{trust});
          assert.ok(!quote.includes('voice') && !/undefined/.test(quote+detail),quote);
          const line=quote.split('“')[1];
          assert.doesNotMatch(line,/Count me out|another pair|hands are busy|Bu kez beni|başka birini|Başkasını/i);
          if (/heat|sıca/i.test(line)) assert.equal(reply.reason,'norm:risk',line);
          if (reply.plan==='shed') assert.doesNotMatch(line,/\bline\b|zincir/i);
          if (reply.action==='watchRoof') {
            assert.ok(detail.includes(t['norm:guard']) && detail.includes(t.earnsSpare),detail);
            assert.equal(detail.includes(t.earnsTrust),trust<3);
          } else assert.ok(!detail.includes(t.earnsTrust));
          quotes.set(line,reply);
        }
      }
    assert.ok(quotes.size>=20);
  });
  test(lang+' nothing on screen claims that staying home protects a roof',async()=>{
    const {memories}=await import('./stories.js');
    const about=[t.watchRoof,t.hitWatchRoof,t.cover,t.rebuild,...Object.keys(t).filter(k=>k.startsWith('voiceguard')).map(k=>t[k]),
      memories.watchRoof[Number(lang==='tr')]];
    assert.equal(about.length,17);
    for (const line of about) assert.doesNotMatch(line,/guard|watch|protect|nöbet|koru(r|du|ma|yor|\s)|bekç/i);
    // The rule itself has not changed: staying home lets the ember in.
    const s=reach('buckets',s=>council(s,hottest(s)).some((r,i)=>r.action==='watchRoof' && s.sparks[s.turn].some(([j])=>j===i)));
    const i=council(s,hottest(s)).findIndex((r,i)=>r.action==='watchRoof' && s.sparks[s.turn].some(([j])=>j===i));
    const other=sites.find(j=>j!==i);
    assert.ok(play(s,[hottest(s),...[i,other].sort((a,b)=>a-b)]).heat[i]>0);
  });
  test(lang+' a saved fire leads with Resume and Play names what it deletes',async()=>{
    const kept=save(play(start({fireId:'oath',seed:3}),[0,0,5,'promise']));
    seed({...veteran,campaignCurrent:kept});
    const a=await page(lang);
    const label=()=>texts(a.get('play'))[0], warned=()=>texts(a.get('play')).slice(1).join(' ');
    for (const i of [4,1]) {
      a.click('fire'+i);
      assert.equal(a.get('resume').className,'primary');
      assert.notEqual(a.get('play').className,'primary');
      assert.equal(label(),i===4?t.startOver:t.play);
      assert.equal(warned(),fill(t.drops,{name:t.oath,n:2}));
    }
    assert.deepEqual(saved().campaignCurrent,kept);
    // The daily has its own slot and nothing in it.
    a.click('daily');
    assert.equal(a.get('play').className,'primary');
    assert.equal(warned(),'');
    assert.notEqual(a.get('resume').className,'primary');
    a.click('play');
    a.click('fill');
    a.click('pause');
    a.click('leave');
    assert.equal(label(),t.startOver);
    assert.equal(warned(),fill(t.drops,{name:saved().dailyCurrent.day,n:2}));
    assert.deepEqual(saved().campaignCurrent,kept);
    a.click('campaign');
    a.click('resume');
    assert.deepEqual(saved().campaignCurrent,kept);
  });
  test(lang+' goals show on the map and count live during the fire',async()=>{
    seed({fires:{buckets:[]}});
    const a=await page(lang);
    a.click('townLink');
    assert.equal(a.get('goals').children.length,3);
    a.click('continue');
    const s=replay(saved().campaignCurrent), rows=()=>a.get('aims').children.map(el=>el.textContent);
    assert.equal(s.fireId,'pasture');
    assert.equal(rows().length,4);
    assert.ok(rows().includes('☆ '+t.aimHeat+': '+fill(t.aimMax,{now:0,max:43})),rows().join());
    a.click('fill');
    const next=play(s,[]);
    assert.ok(next.damage>0);
    assert.ok(rows().includes('☆ '+t.aimHeat+': '+fill(t.aimMax,{now:next.damage,max:43})),rows().join());
    // The village leaves them to the map and to Pause.
    assert.equal(a.get('townGoals'),undefined);
  });
  test(lang+' says how many ember falls remain and that they must run out',async()=>{
    const s=reach('buckets',s=>s.turn>1 && !s.heat.some(h=>h>0 && h<11) && threatened(s)>=0,best);
    const a=await open(s,lang), n=s.sparks.slice(s.turn).filter(w=>w.length).length;
    assert.ok(n>0);
    // The heading counts the turns to hold, so the row with the other count goes.
    const row=new RegExp('^'+t.falls.replace('{n}','\\d+')+'$'), counts=p=>p.get('aims').children.some(el=>row.test(el.textContent));
    assert.match(a.get('title').textContent,/\d/);
    assert.ok(!counts(a),a.get('aims').textContent);
    // While a roof burns the heading has no count, so the row stays.
    const lit=reach('orchard',s=>s.turn>1 && s.heat.some(h=>h>0 && h<11) && s.sparks.slice(s.turn).some(w=>w.length),best);
    const b=await open(lit,lang);
    assert.ok(counts(b));
    assert.doesNotMatch(b.get('title').textContent,/\d turn|\d tur /);
    assert.equal(a.get('effect').textContent,fill(t.prepare,{n,name:shownNames[threatened(s)]}));
  });
  test(lang+' preselects the dry threatened roof and rests when none is',async()=>{
    const out=s=>!s.heat.some(h=>h>0 && h<11);
    const wetFirst=s=>out(s) && s.sparks[s.turn].length>1 && s.wet[s.sparks[s.turn][0][0]] && s.sparks[s.turn].some(([i])=>!s.wet[i]);
    const s=reach('pasture',wetFirst,best);
    const dry=s.sparks[s.turn].find(([i])=>!s.wet[i])[0];
    let a=await open(s,lang);
    assert.equal(a.get('roofs'+dry)['aria-pressed'],'true');
    assert.ok(a.get('effect').textContent.includes(shownNames[dry]));
    const covered=reach('buckets',s=>out(s) && s.sparks[s.turn].length && threatened(s)<0,best);
    a=await open(covered,lang);
    assert.equal(a.get('effect').textContent,fill(t.hold,{n:covered.sparks.slice(covered.turn).filter(w=>w.length).length}));
    // The tip is honest: after that rest the falling embers start no fire.
    assert.ok(out(play(covered,[])));
  });
  test(lang+' the low-water and spare tips match the cards',async()=>{
    const {guide}=await import('./guide.js');
    const coach=guide(), say=(k,v={})=>fill(t[k],v);
    coach.begin({guidance:{step:'evening',seen:[]}});
    const s=start({fireId:'buckets',seed:1});
    // With a dry well only owners can cool, each at home. The tip names them.
    const empty={...s,water:0}, {good:[{move,plan}],kind}=advice(empty);
    assert.equal(kind,'own');
    assert.deepEqual(plan.actions,['home','home']);
    assert.equal(coach.prompt(empty,[],0,[],say),fill(t.guideWater,{a:shownNames[move[1]],b:shownNames[move[2]]}));
    const spare=n=>({...s,water:4,spare:[0,0,0,0,n,0]});
    assert.equal(coach.prompt(spare(2),[],0,[],say),fill(t.helpSpare,{name:'Nur'}));
    assert.equal(coach.prompt(spare(1),[],0,[],say),fill(t.helpSpareLast,{name:'Nur'}));
    // Can and Ada carry nothing here, so at least one sets a bucket aside.
    let board=start({fireId:'buckets',seed:1,prep:prepared(villageState(),1)});
    const post=hottest(board), i=council(board,post).findIndex(r=>r.action!==r.plan);
    board=play(board,[post,...[i,sites.find(j=>j!==i)].sort((x,y)=>x-y)]);
    assert.ok(board.spare[i]);
    const a=await open(board,lang);
    for (const j of sites) {
      assert.equal(texts(a.get('crew'+j)).includes('+'+t.spareMark),Boolean(board.spare[j]));
      assert.equal(a.get('crew'+j)['aria-label'].includes(t.hasSpare),Boolean(board.spare[j]));
    }
  });
  test(lang+' the goat tip says which choice earns the goal, only where it is one',async()=>{
    for (const [i,goal] of [[1,true],[7,false]]) {
      seed(veteran);
      const a=await page(lang);
      a.click('fire'+i);
      assert.equal(a.get('problem').textContent.includes(t.goatGoal),goal);
      a.click('play');
      assert.ok(a.get('tip').textContent.includes(goatLine(t,a)));
      assert.equal(a.get('tip').textContent.includes(t.goatGoal),goal);
    }
  });
  test(lang+' says why a shed stays up',async()=>{
    for (const [reason,text] of [['norm:goat','shedGoat'],['norm:property','shedTrust'],['norm:spent','shedTired']]) {
      let post;
      const s=reach('orchard',s=>(post=sites.find(i=>s.heat[i]!==11 && council(s,i,'shed')[i].reason===reason))!==undefined,best);
      const a=await open(s,lang);
      a.click('roofs'+post);
      a.click('askshed');
      const n=reason==='norm:property'?s.trust[post]:s.energy[post];
      assert.equal(a.get('tip').textContent,fill(t[text],{name:shownNames[post],n}));
      assert.equal(a.get('tip').hidden,false);
    }
    const s=reach('orchard',s=>council(s,hottest(s),'shed')[hottest(s)].action==='shed',best);
    const a=await open(s,lang);
    a.click('roofs'+hottest(s));
    a.click('askshed');
    assert.equal(a.get('tip').textContent,t.shedTip);
  });
  test(lang+' the loss names every home that fell',async()=>{
    let s=reach('buckets',s=>s.heat.includes(11));
    const a=await open(s,lang);
    while (!s.outcome) { a.click('fill'); s=play(s,[]); }
    const lost=sites.filter(i=>s.heat[i]===11);
    assert.ok(lost.length>=2);
    // One row for each, and nothing else says it again.
    const said=a.get('changes').children.map(all).filter(line=>line.includes(t.hitHome));
    assert.equal(said.length,lost.length,said.join());
    for (const i of lost) assert.equal(said.filter(line=>line.includes(shownNames[i])).length,1);
    assert.ok(!a.get('changes').children.some(el=>el.className==='dispatch'));
  });
  test(lang+' the turn stays on one line in a season and a replay',async()=>{
    seed({...veteran});
    const a=await page(lang);
    a.click('townLink');
    a.click('switchMode');
    a.click('continue');
    const short=(text,key)=>{
      const turn=fill(t[key],{n:'\u20071'}).replaceAll(' ','\u00a0');
      assert.ok(text.endsWith(turn),text);
      assert.ok(text.length<=30,text+' '+text.length);
    };
    short(a.get('eyebrow').textContent,'turn');
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    a.click('review');
    short(a.get('eyebrow').textContent,'replayTurn');
  });
  test(lang+' a used favour leaves words, not a gap, and a hot roof is described',async()=>{
    let s=start({fireId:'buckets',seed:1,prep:{...prepared(villageState(),1),favours:[0,1]}});
    const post=hottest(s), call=council(s,post).findIndex((r,i)=>s.favours.includes(i));
    s=play(s,[post,...[call,sites.find(j=>j!==call)].sort((x,y)=>x-y),'line',null,call]);
    const a=await open(s,lang);
    const tags=texts(a.get('crew'+call));
    assert.ok(tags.some(text=>text.startsWith(t.favourUsed)),tags.join());
    const hot=await open(reach('buckets',s=>s.heat.some(h=>h>=6 && h<11)),lang);
    const label=sites.map(i=>hot.get('roofs'+i)['aria-label']).find(text=>text.includes(t.danger));
    assert.ok(label);
    assert.doesNotMatch(t.danger,/threshold|eşiği/i);
  });
  test(lang+' the fifth neighbour is Nur everywhere and still answers as before',async()=>{
    const {stories}=await import('./stories.js');
    const tr=Number(lang==='tr');
    // Her name as a word, or a name with a Turkish suffix. “Su” also opens
    // two sentences about water.
    for (const text of [...stories.flat().map(row=>row[tr+1]),...Object.values(t)])
      assert.doesNotMatch(text,tr?/\bSu’|\bSu (ve|ile|için)\b/:/\bSu\b/,text);
    assert.equal(names[4],'Su');
    const s=start({fireId:'buckets',seed:1,prep:prepared(villageState(),1)});
    assert.equal(council(s,0)[4].name,'Su');
    const a=await open(s,lang);
    a.click('roofs4');
    const seen=[a.get('roofs4')['aria-label'],a.get('crew4')['aria-label'],...texts(a.get('roofs4')),...texts(a.get('crew4')),...texts(a.get('pick'))].join(' | ');
    assert.ok(seen.includes('Nur'));
    assert.doesNotMatch(seen,/\bSu\b/);
    a.click('pause');
    a.click('leave');
    a.click('townLink');
    assert.match(a.get('neighbour4')['aria-label'],/^Nur/);
  });
}

test('the Turkish lines the Turkish player stumbled on are gone',()=>{
  const all=Object.values(tables.tr).join('\n');
  assert.doesNotMatch(all,/Sana uyuyor|Bir çatıyı 7 soğutmak|evini söndür|[İi]tibar|Şu olaydan sonra|aşaması başına/);
  assert.match(tables.tr.lineTip,/ısısını 7 düşürmek/);
});

test('embers end on turn 10 on every board, so “until they run out” is true',()=>{
  const last=s=>assert.equal(s.sparks.findLastIndex(wave=>wave.length),9);
  for (const m of campaign) for (const v of [1,2]) for (let n=1;n<60;n++) last(start({fireId:m.id,seed:n,v}));
  for (let n=1;n<29;n++) last(start({day:'2027-02-'+String(n).padStart(2,'0')}));
  for (const v of [1,2]) for (let fire=0;fire<15;fire++) last(dryBoard(1,fire,villageState(),v));
});

test('the second tap of a double tap on Rest is ignored, a later rest is not',async()=>{
  seed({guidance:{step:'done'}});
  const a=await page();
  a.click('play');
  const tap=(timeStamp,isTrusted=true)=>a.get('fill').onclick({isTrusted,timeStamp});
  const turns=()=>saved().campaignCurrent.moves.length;
  tap(1000); tap(1180); tap(1400);
  assert.equal(turns(),1);
  tap(1700);
  assert.equal(turns(),2);
  // The scripted run clicks a millisecond later and still counts.
  tap(1701,false);
  assert.equal(turns(),3);
});

test('a rest before the first roof does not lose the guide on reload',async()=>{
  seed({});
  const a=await page();
  a.click('play');
  a.click('fill');
  assert.equal(saved().guidance.step,'roof');
  const b=await page();
  b.click('resume');
  const s=replay(saved().campaignCurrent);
  guided(b,fill(tables.en.guideRoof,{name:names[hottest(s)],n:s.heat[hottest(s)]}));
  // Someone who played before the guide existed still gets none.
  seed({campaignCurrent:save(s)});
  const c=await page();
  c.click('resume');
  assert.equal(c.get('guide').hidden,true);
});

test('Try again after an old replay keeps the unfinished fire',async()=>{
  const kept=save(play(start({fireId:'oath',seed:3}),[0,0,5,'promise']));
  const campaignLast=save(run(start({fireId:'pasture',seed:10})));
  seed({...veteran,campaignCurrent:kept,campaignLast});
  const a=await page();
  a.click('pause');
  a.click('watch');
  while (a.doc.body.dataset.screen==='game') a.click('advance');
  a.click('retry');
  assert.equal(a.doc.body.dataset.screen,'menu');
  assert.deepEqual(saved().campaignCurrent,kept);
  assert.equal(a.get('resume').className,'primary');
});

test('moving focus during a fire never scrolls Send away',()=>{
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8');
  assert.doesNotMatch(main.replace("$('take').focus?.()",''),/\.focus\?\.\(\)/);
});

test('live goals agree with the settled goals and a miss is final',async()=>{
  const {aims}=await import('./aims.js'), {earned}=await import('./campaign.js');
  const say=(k,v={})=>fill(tables.en[k],v);
  for (const m of campaign) for (let n=1;n<12;n++) {
    let s=start({fireId:m.id,seed:n,prep:prepared(villageState(),n)});
    const missed=new Set(), done=new Set();
    while (!s.outcome) {
      aims(say,s).forEach(({state},i)=>{ if (state!=='open') (state==='missed'?missed:done).add(m.goals[i]); });
      s=play(s,choose(s));
    }
    if (s.outcome!=='won') continue;
    const got=earned(s);
    for (const goal of missed) assert.ok(!got.includes(goal),m.id+' '+goal);
    for (const goal of done) assert.ok(got.includes(goal),m.id+' '+goal);
  }
});

// Village round. The first visit is one choice, and the page says what each
// evening, number and building really does.
import { firstWatch } from './sim.js';
import { launch, advance, setup } from './brigade.js';
import { spend, report } from './community.js';

const all=el=>texts(el).join(' | ');
// Win campaign fires through the same functions the page uses.
function wins(n,more={}) {
  const d=read({v:1,paced:true,guidance:{step:'done'},...more});
  for (let i=0;i<n;i++) {
    const m=campaign[i];
    let s;
    for (let k=1;k<60;k++) if ((s=run(setup(d,m,k))).outcome==='won') break;
    assert.equal(s.outcome,'won');
    launch(d,start({...save(s)}));
    advance(d,s,false);
  }
  return d;
}
const has=(p,id)=>{ const b=p.get(id); return p.get('tabs').children.includes(b) && !p.get('tabs').hidden; };

for (const [lang,t] of Object.entries(tables)) {
  test(lang+' the first visit is neighbours, one sentence and the next fire, and leads to a called favour',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    while (!s.outcome) s=send(a,s);
    a.click('forward');
    assert.equal(saved().paced,true);
    const panel=()=>a.get('panel').children;
    assert.equal(panel()[0].textContent,t.guideTown);
    assert.equal(panel().filter(el=>el.className==='neighbour').length,6);
    assert.equal(panel().length,7);
    assert.ok(!has(a,'tabworks'));
    // The ledger comes with the first badge, and only then.
    assert.equal(has(a,'tabledger'),saved().ledger.goals.length>0);
    assert.equal(a.get('switchMode').hidden,true);
    assert.equal(a.get('dailyRecord').textContent,'');
    assert.ok(!all(a.get('panel')).includes(t.watchName));
    assert.ok(!all(a.get('panel')).includes('♥'));
    assert.ok(all(a.get('continue')).includes(t.pasture));
    a.click('neighbour2');
    assert.equal(panel().find(el=>el.className==='choice'),a.get('dosit'),'the visit is the first choice');
    assert.ok(all(a.get('dosit')).includes(fill(t.sit,{name:'Ece'})));
    a.click('dosit');
    assert.ok(all(a.get('panel')).includes(fill(t.favourHow,{name:'Ece'})));
    a.click('continue');
    // The promise made in the village holds in the fire.
    assert.ok(a.get('crew2')['aria-label'].includes(t.favour));
    s=replay(saved().campaignCurrent);
    // While Ece frees the goat, no button offers to call Ece away from it.
    const asks=()=>sites.find(i=>s.heat[i]!==11 && !['line','rescue'].includes(council(s,i)[2].action));
    let post=asks();
    for (let k=0;k<8 && (post===undefined || advice(s).goat);k++) {
      const [roof,...who]=advice(s).good[0]?.move ?? [];
      if (roof===undefined) a.click('fill');
      else {
        a.click('roofs'+roof);
        if (advice(s).goat) { a.click('crew2'); assert.ok(!all(a.get('guideCalls')).includes('♥')); a.click('crew2'); }
        for (const i of who.slice(0,2)) a.click('crew'+i);
        a.click('send');
      }
      s=replay(saved().campaignCurrent);
      post=asks();
    }
    assert.notEqual(post,undefined);
    a.click('roofs'+post);
    a.click('crew2');
    a.click('call2');
    assert.equal(a.get('crew2').className,'yes');
  });
  test(lang+' each later win brings one part with one sentence, and used parts stay',async()=>{
    const order=[[2,'newWorks'],[3,'newLedger'],[4,'newWatch'],[5,'newDry']];
    const seen=p=>[has(p,'tabworks'),has(p,'tabledger'),all(p.get('panel')).includes(t.watchName),!p.get('switchMode').hidden];
    for (const [n,key] of order) {
      const d=wins(n);
      // A badge opens the ledger sooner. That has its own test below.
      if (n<3) Object.assign(d.ledger,{goals:[],pending:[]});
      seed(d);
      const a=await page(lang);
      a.click('townLink');
      assert.deepEqual(seen(a),order.map(([k])=>k<=n),n+' wins');
      const said=a.get('panel').children[0].textContent;
      assert.ok(said.startsWith(t[key]),said);
      for (const [,other] of order) if (other!==key) assert.ok(!said.includes(t[other]));
      assert.ok(a.get('panel').children.length<=7);
    }
    // A save from the live build has no mark, so nothing goes away.
    const live=wins(1);
    delete live.paced; delete live.guidance;
    seed(live);
    const b=await page(lang);
    b.click('townLink');
    assert.deepEqual(seen(b),[true,true,true,true]);
    // Nor does a part someone used on the live page in between.
    const used=wins(1);
    used.town.works=['bell'];
    used.ledger.dryBest=2;
    seed(used);
    const c=await page(lang);
    c.click('townLink');
    assert.ok(has(c,'tabworks') && !c.get('switchMode').hidden);
    // Someone who opens the village before any fire gets the short page too.
    seed({});
    const d=await page(lang);
    d.click('townLink');
    assert.deepEqual(seen(d),[false,false,false,false]);
    assert.equal(d.get('panel').children[0].textContent,t.noEvenings);
  });
  test(lang+' the village states each person’s real trust in the next fire',async()=>{
    for (let n=1;n<=12;n++) {
      const standing=[0,1,2,3,4,2];
      const town={evenings:2,helpers:[1],debt:[1,3],favours:[],people:sites.map(i=>({standing:standing[(i+n)%6],events:{line:1},last:'line'}))};
      seed({...veteran,seed:n,town});
      const a=await page(lang);
      a.click('townLink');
      const shownTrust=()=>sites.map(i=>Number(all(a.get('neighbour'+i)).match(/♥ (\d)/)[1]));
      const before=shownTrust();
      a.click('neighbour1');
      assert.ok(all(a.get('dothanks')).includes(t.thanksEffect));
      assert.ok(all(a.get('panel')).includes(fill(t.startTrust,{n:before[1]})));
      a.click('dothanks');
      a.click('neighbour4');
      a.click('dosit');
      a.click('tabpeople');
      const stated=shownTrust();
      // Whoever has first watch says so on their own page, and nobody else does.
      const notes=sites.map(i=>{ a.click('neighbour'+i); const said=all(a.get('panel')); a.click('toPeople'); return said; });
      a.click('continue');
      const s=replay(saved().campaignCurrent), lead=firstWatch(s.seed), note=notes[lead];
      for (const i of sites) if (i!==lead) assert.ok(!notes[i].includes(fill(t.watchClose,{name:shownNames[i]})) && !notes[i].includes(fill(t.watchFar,{name:shownNames[i]})));
      assert.deepEqual(stated,s.trust);
      assert.equal(stated[1],2);
      // The first watch note appears only when it moved that person, and is right.
      const close=note.includes(fill(t.watchClose,{name:shownNames[lead]})), far=note.includes(fill(t.watchFar,{name:shownNames[lead]}));
      if (close) assert.equal(s.trust[lead],2);
      if (far) assert.equal(s.trust[lead],1);
      const level=saved().town.people[lead].standing;
      if (lead!==3 && lead!==1) assert.deepEqual([close,far],[level>2,level<2]);
      else assert.ok(!close && !far);
    }
    seed({...veteran,drySeed:7});
    const a=await page(lang);
    a.click('townLink');
    a.click('switchMode');
    const stated=sites.map(i=>Number(all(a.get('neighbour'+i)).match(/♥ (\d)/)[1]));
    a.click('continue');
    assert.deepEqual(stated,replaySeason(saved().dry).current.trust);
  });
  test(lang+' an order that exhausts someone says it costs closeness before it is sent',async()=>{
    let move;
    const tiring=s=>{
      for (const post of sites) if (s.heat[post]!==11) for (let i=0;i<6;i++) for (let j=i+1;j<6;j++) {
        const next=play(s,[post,i,j]);
        if (s.turn<4 && s.energy[i] && !next.energy[i] && next.energy[j]) { move=[post,i,j]; return true; }
      }
    };
    const s=reach('buckets',tiring,best);
    const warning=fill(t.tires,{name:shownNames[move[1]]});
    const pick=p=>{ p.click('roofs'+move[0]); p.click('crew'+move[1]); assert.ok(!p.get('effect').textContent.includes(warning)); p.click('crew'+move[2]); };
    const a=await open(s,lang);
    pick(a);
    // Second, after the well, so the two visible rows always show it.
    const [well,second]=a.get('effect').textContent.split(' · ');
    assert.ok(well.startsWith(t.water+' '),well);
    assert.equal(second,warning);
    a.click('send');
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    const row=a.get('changes').children.map(all).find(line=>line.includes(t.hitCollapse) && line.includes(shownNames[move[1]]));
    assert.match(row,new RegExp(t.closer.replace('{n}','−\\d')));
    // At 0 there is nothing left to lose.
    const low=await open(s,lang,{town:{people:sites.map(()=>({standing:0}))}});
    pick(low);
    assert.ok(!low.get('effect').textContent.includes(warning));
  });
  test(lang+' a daily never costs closeness and never touches the village',async()=>{
    const d=wins(2);
    spend(d.town,'sit',1);
    seed(d);
    const a=await page(lang);
    a.click('daily');
    assert.ok(a.get('problem').textContent.includes(t.dailyRule));
    // Loading sorts the lists. Compare what they mean.
    const town=villageState(saved().town), townWin=saved().ledger.townWin;
    a.click('play');
    assert.deepEqual(villageState(saved().town),town);
    a.click('fill');
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    assert.deepEqual(villageState(saved().town),town);
    assert.equal(saved().ledger.townWin,townWin);
    assert.ok(!all(a.get('changes')).includes(t.villageChanges));
    assert.ok(saved().last.day);
  });
  test(lang+' evenings: what a visit leaves, and what starting a fire throws away',async()=>{
    seed({...wins(2),tool:'plain'});
    const a=await page(lang);
    const lost=n=>fill(t[n===1 && t['unspent.one']?'unspent.one':'unspent'],{n});
    assert.ok(all(a.get('play')).includes(lost(2)));
    a.click('daily');
    assert.ok(!all(a.get('play')).includes(lost(2)));
    a.click('townLink');
    assert.ok(all(a.get('continue')).includes(lost(2)));
    a.click('neighbour0');
    assert.ok(all(a.get('panel')).includes(t.bothNeeded));
    a.click('dosit');
    assert.ok(all(a.get('continue')).includes(lost(1)));
    a.click('neighbour1');
    assert.ok(!all(a.get('panel')).includes(t.bothNeeded));
    a.click('dosit');
    assert.equal(texts(a.get('continue')).length,1);
    // After a loss Try again starts a fire straight from the result.
    a.click('continue');
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    assert.ok(all(a.get('retry')).includes(lost(2)));
  });
  test(lang+' Works says which building helps next and never shows an idle one as ready',async()=>{
    const at=async(town,more={})=>{ seed({...veteran,...more,town:{evenings:0,...town}}); const a=await page(lang); a.click('townLink'); a.click('tabworks'); return a; };
    const two=await at({works:['well','bell']});
    const on=prepared(villageState({works:['well','bell']}),10).works[0], off=on==='well'?'bell':'well';
    assert.ok(all(two.get('do'+on)).includes(t.activeWork));
    assert.equal(two.get('do'+on).className,'built');
    assert.ok(all(two.get('do'+off)).includes(t.builtWork));
    assert.ok(!all(two.get('do'+off)).includes(t.activeWork));
    assert.notEqual(two.get('do'+off).className,'built');
    assert.doesNotMatch(all(two.get('do'+off)),/✓/);
    assert.ok(all(two.get('panel')).includes(fill(t.workTurns,{name:t[on+'Built']})));
    const full=await at({works:['well'],favours:[0,1]});
    assert.ok(all(full.get('panel')).includes(t.workFull));
    const gearOn=await at({works:['well']},{tool:'tank'});
    assert.ok(all(gearOn.get('panel')).includes(fill(t.workGear,{tool:t.tank})));
    assert.notEqual(gearOn.get('dowell').className,'built');
  });
  test(lang+' thanks and repairs say what they do',async()=>{
    seed({...veteran,town:{evenings:2,helpers:[0,5],people:sites.map(()=>({events:{line:1},last:'line',damage:['shed']}))}});
    const a=await page(lang);
    a.click('townLink');
    a.click('neighbour5');
    assert.ok(all(a.get('dothanks')).includes(t.thanksStory));
    a.click('neighbour0');
    assert.ok(!all(a.get('dothanks')).includes(t.thanksStory));
    assert.ok(all(a.get('dothanks')).includes(t.noEffect));
    assert.ok(all(a.get('dorebuild')).includes(fill(t.rebuild,{name:'Ada'})));
  });
  test(lang+' a Dry season fire is named as one',async()=>{
    seed(veteran);
    const a=await page(lang);
    a.click('townLink');
    a.click('switchMode');
    a.click('continue');
    a.click('fill');
    a.click('pause');
    a.click('leave');
    const label=texts(a.get('continue'))[0];
    assert.equal(label,t.resume+' · '+fill(t.dryFire,{n:1}));
    assert.ok(!label.includes(t.buckets));
    a.click('campaign');
    assert.notEqual(a.get('fire0')['aria-pressed'],'true');
  });
  test(lang+' the menu opens on the fire the player is at',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    while (!s.outcome) s=send(a,s);
    a.click('forward');
    a.click('campaign');
    assert.equal(a.get('fire1')['aria-pressed'],'true');
    seed({...veteran,campaignCurrent:save(play(start({fireId:'orchard',seed:3}),[]))});
    const b=await page(lang);
    assert.equal(b.get('fire2')['aria-pressed'],'true');
  });
  test(lang+' one row of three places, and Settings on every village page',async()=>{
    const row=html.match(/<nav[^>]*id="rooms"[^]*?<\/nav>/)?.[0];
    assert.ok(row);
    assert.deepEqual([...row.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]),['rooms','campaign','townLink','daily']);
    assert.ok(html.indexOf('id="rooms"')<html.indexOf('id="head"'),'nothing above it changes size');
    seed(veteran);
    const a=await page(lang);
    const on=()=>['campaign','townLink','daily'].filter(id=>a.get(id)['aria-pressed']==='true').join();
    for (const id of ['campaign','townLink','daily']) { a.click(id); assert.equal(on(),id); assert.equal(a.get('rooms').hidden,false); }
    a.click('townLink');
    a.click('neighbour3');
    for (const dry of [false,true]) {
      if (dry) a.click('switchMode');
      assert.equal(a.get('pause').textContent,t.options);
      a.click('pause');
      assert.equal(a.doc.body.dataset.screen,'options');
      assert.equal(a.get('leave').hidden,true);
      a.click('return');
      assert.equal(a.doc.body.dataset.screen,'town');
      assert.equal(a.get('title').textContent,t[dry?'season':'town']);
    }
    a.click('townLink');
    assert.equal(a.get('title').textContent,t.town);
    a.click('daily');
    a.click('play');
    assert.equal(a.get('rooms').hidden,true);
  });
  test(lang+' empty stories, locked gear and the next-fire line say what they are',async()=>{
    seed({fires:{buckets:[]},town:{evenings:1,favours:[0]}});
    const a=await page(lang);
    a.click('townLink');
    assert.ok(all(a.get('neighbour0')).includes(t.favour));
    a.click('tabledger');
    assert.ok(all(a.get('panel')).includes(t.noStories));
    a.click('campaign');
    a.click('pause');
    for (const [i,id] of gear.entries()) {
      const b=a.get('pref-tool-'+id);
      assert.equal(Boolean(b.disabled),i>0);
      assert.equal(all(b).includes(fill(t.gearLocked,{n:i*3})),i>0);
    }
  });
}

for (const [lang,t] of Object.entries(tables)) test(lang+' the closeness warning is silent in a daily and after the first time in a fire',async()=>{
  // Order someone out of energy and return the state before that order.
  const find=(s,want)=>{
    const worn=new Set();
    while (!s.outcome) {
      for (const at of sites) if (s.heat[at]!==11) for (let i=0;i<6;i++) for (let j=i+1;j<6;j++) {
        const next=play(s,[at,i,j]);
        const out=sites.filter(k=>s.energy[k] && !next.energy[k]);
        if (out.length && out.every(k=>want==='again'?worn.has(k):true)) return [s,at,i,j,out];
      }
      const next=play(s,choose(s,'careful'));
      for (const k of sites) if (s.energy[k] && !next.energy[k]) worn.add(k);
      s=next;
    }
  };
  const check=async(found,save0,daily)=>{
    assert.ok(found);
    const [,at,i,j]=found;
    seed(save0);
    const a=await page(lang);
    if (daily) a.click('daily');
    a.click('resume');
    a.click('roofs'+at); a.click('crew'+i); a.click('crew'+j);
    assert.ok(a.get('effect').textContent);
    assert.ok(!a.get('effect').textContent.includes(fill(t.tires,{name:''}).trim()));
  };
  const day=new Date().toISOString().slice(0,10);
  const today=find(start({day}));
  await check(today,{...veteran,dailyCurrent:save(today[0])},true);
  let twice;
  for (let k=1;k<200 && !twice;k++) twice=find(start({fireId:'buckets',seed:k}),'again');
  await check(twice,{...veteran,campaignCurrent:save(twice[0])},false);
});

for (const [lang,t] of Object.entries(tables)) test(lang+' closeness waits for the first watch that explains it, and the first visit has one button',async()=>{
  const word=lang==='tr'?/yakınlık/i:/closeness/i;
  for (const n of [1,2,3,4]) {
    const d=wins(n);
    d.town.helpers=[...sites];
    d.town.debt=[];
    for (const p of d.town.people) { p.damage=['shed']; delete p.events.thanks; }
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    const list=all(a.get('panel'))+a.get('neighbour1')['aria-label'];
    a.click('neighbour1');
    const profile=all(a.get('panel'));
    assert.equal(word.test(list+profile),n>=4,n+' wins');
    assert.equal(profile.includes(t.standing2),n>=4 && d.town.people[1].standing===2);
    const thanks=()=>all(a.get('panel')).includes(t.noEffect);
    assert.equal(thanks(),n>=2);
    // Cem's story opens with a thank-you, so his button does something.
    a.click('neighbour5');
    assert.ok(thanks());
  }
});

test('gear unlocks after the fire its lock names',()=>{
  const d=wins(0);
  for (const m of campaign.slice(0,9)) {
    advance(d,run(setup(d,m,1)),false);
    for (let k=2;k<60 && !d.fires[m.id];k++) advance(d,run(setup(d,m,k)),false);
    assert.equal(d.unlocked,Math.floor((m.index+1)/3));
  }
});

test('closeness is one word, and it moves only the first watch',()=>{
  for (const [lang,t] of Object.entries(tables)) for (const [k,text] of Object.entries(t))
    if (!['hitSafe','promiseRule'].includes(k)) assert.doesNotMatch(text,/\bstanding\b/i,lang+' '+k);
  for (let n=1;n<=60;n++) for (const level of [0,1,2,3,4]) {
    const v=villageState();
    v.people.forEach(p=>{p.standing=level;});
    const base=start({fireId:'buckets',seed:n,prep:prepared(villageState(),n)}).trust;
    const now=start({fireId:'buckets',seed:n,prep:prepared(v,n)}).trust, lead=firstWatch(n);
    for (const i of sites) if (i!==lead) assert.equal(now[i],base[i]);
    assert.equal(now[lead],level<2?1:level>2?2:base[lead]);
  }
});

// Calm first fire, and one true sentence at a time.
import { stages } from './guide.js';
import { advice } from './aims.js';
import { moments } from './moments.js';
import { earned } from './campaign.js';

const first=(n,more={})=>start({fireId:'buckets',seed:n,prep:prepared(villageState(),n),...more});
const orders={rest:()=>[],careless:s=>choose(s,'careless'),careful:s=>choose(s,'careful')};
const waits=p=>[p.get('wind').dataset.wait==='true',p.get('lost').dataset.wait==='true',p.get('forecast').dataset.wait==='true',
  !all(p.get('crew0')).includes('⚡'),!all(p.get('crew0')).includes('♥')];

test('the first fire never hides a readout that bears on the next order',()=>{
  let states=0;
  for (let n=1;n<=60;n++) for (const pick of Object.values(orders)) for (let s=first(n);!s.outcome;s=play(s,pick(s))) {
    const {shown}=stages(s,true), rest=play(s,[]), at=[n,s.turn].join();
    const reasons=sites.filter(i=>s.heat[i]!==11).flatMap(i=>council(s,i).map(r=>r.reason));
    const landing=i=>s.sparks[s.turn].filter(([j])=>j===i).reduce((sum,[,h])=>sum+h,0);
    const grows=i=>Number(s.heat[i]>0 && s.heat[i]<11);
    states++;
    assert.ok(shown.has('embers'),at);
    if (s.sparks[s.turn].length) assert.ok(stages(s,false).shown.has('embers'),at);
    if (rest.heat.includes(11)) assert.ok(shown.has('lost'),at);
    if (sites.some(i=>rest.heat[i]!==11 && rest.heat[i]-s.heat[i]>grows(i)+landing(i))) assert.ok(shown.has('spread'),at);
    if (reasons.includes('norm:risk')) assert.ok(shown.has('trust'),at);
    if (reasons.includes('norm:spent')) assert.ok(shown.has('energy'),at);
  }
  assert.ok(states>1000);
});

for (const [lang,t] of Object.entries(tables)) {
  test(lang+' the first fire starts calm, keeps its stage on reload, and a skip shows everything',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    assert.deepEqual(waits(a),[true,true,s.sparks[0].length===0,true,true]);
    assert.ok(!all(a.get('aims')).includes(t.aimHeat));
    // Whoever stays home for an ember has its mark on their roof already.
    for (const [i] of [...s.sparks[0],...s.sparks[1]]) assert.ok(all(a.get('roofs'+i)).includes('+'));
    for (const i of sites) assert.ok(!a.get('crew'+i)['aria-label'].includes(t.earnsTrust));
    a.click('roofs'+hottest(s));
    assert.equal(a.get('forecast').dataset.wait,'false');
    assert.equal(all(a.get('aims')),t.newEmbers);
    const news=new Set();
    while (!s.outcome) {
      s=send(a,s);
      if (s.outcome) break;
      const now=stages(s,false), text=now.news?t['new'+now.news[0].toUpperCase()+now.news.slice(1)]:'';
      assert.equal(all(a.get('aims')),text);
      if (text) { assert.ok(!news.has(text)); news.add(text); }
      assert.ok(all(a.get('guide')) || a.get('prompt').textContent,'a tip on turn '+(s.turn+1));
      const b=await page(lang);
      b.click('resume');
      assert.deepEqual(waits(b),waits(a));
      assert.equal(all(b.get('aims')),text);
    }
    assert.ok(news.size);
    assert.equal(s.outcome,'won');
    assert.ok(all(a.get('results')).includes(t.starsNew));

    seed({});
    const c=await page(lang);
    c.click('play');
    skipTips(c);
    assert.deepEqual(waits(c),[false,false,false,false,false]);
    assert.ok(all(c.get('aims')).includes(t.aimHeat));
    // Dailies, later fires and older saves were never calm.
    for (const [data,id] of [[veteran,'play'],[{},'daily'],[wins(1),'play']]) {
      seed(data);
      const p=await page(lang);
      p.click(id);
      if (p.doc.body.dataset.screen!=='game') p.click('play');
      assert.deepEqual(waits(p),[false,false,false,false,false]);
    }
  });
  test(lang+' a daily, opened or played, leaves the guide on the first campaign fire',async()=>{
    for (const played of [false,true]) {
      seed({});
      const a=await page(lang);
      a.click('daily');
      if (a.doc.body.dataset.screen!=='game') a.click('play');
      assert.equal(a.get('guide').hidden,true);
      if (played) while (a.doc.body.dataset.screen==='game') a.click('fill');
      const b=await page(lang);
      b.click('campaign');
      b.click('play');
      const s=replay(saved().campaignCurrent);
      guided(b,fill(t.guideRoof,{name:shownNames[hottest(s)],n:s.heat[hottest(s)]}));
      assert.equal(b.get('wind').dataset.wait,'true');
    }
  });
  test(lang+' a replay on a fresh page reaches its end and states no village cost',async()=>{
    const drained=s=>{
      for (let q=start(save(s)),k=0;k<s.moves.length;k++) {
        const next=play(q,s.moves[k]);
        if (sites.some(i=>q.energy[i] && !next.energy[i])) return true;
        q=next;
      }
    };
    const step=p=>{
      const seen=[];
      while (p.doc.body.dataset.screen==='game') { seen.push(p.get('effect').textContent); p.click('advance'); }
      assert.equal(p.doc.body.dataset.screen,'end');
      assert.doesNotMatch(seen.join(),/closeness|yakınlık/i);
      return seen.length;
    };
    const s=Array.from({length:60},(_,k)=>run(first(k+1))).find(drained);
    seed({...veteran,campaignLast:save(s)});
    const a=await page(lang);
    a.click('pause');
    a.click('watch');
    assert.ok(step(a)>=s.moves.length);
    // Dry season keeps its last fire in the season.
    const drySeed=Array.from({length:60},(_,k)=>k+1).find(n=>drained(run(dryBoard(n,0,villageState(),2))));
    seed({...veteran,drySeed});
    let b=await page(lang), done;
    b.click('townLink'); b.click('switchMode'); b.click('continue');
    for (done=replaySeason(saved().dry).current;!done.outcome;) done=send(b,done,choose(done,'careful'));
    assert.ok(drained(done),'the season fire tires someone out');
    b=await page(lang);
    b.click('townLink');
    if (b.get('seasonReplay').hidden) b.click('switchMode');
    b.click('seasonReplay');
    assert.ok(step(b)>=done.moves.length);
  });
  test(lang+' a badge opens the ledger, which says so until it is opened',async()=>{
    const d=wins(1);
    d.ledger.goals=['rest'];
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    assert.ok(has(a,'tabledger') && !has(a,'tabworks'));
    assert.ok(all(a.get('milestones')).includes(t.newLedger));
    a.click('tabledger');
    // The closeness goal waits for the word to be explained.
    assert.doesNotMatch(all(a.get('panel')),/closeness|yakınlık/i);
    a.click('tabpeople');
    assert.ok(!all(a.get('milestones')).includes(t.newLedger));
    assert.deepEqual(saved().guidance.seen,['ledger']);
    const b=await page(lang);
    b.click('townLink');
    assert.ok(!all(b.get('milestones')).includes(t.newLedger),'opened stays opened');
  });
  test(lang+' a first win names what people did and no closeness',async()=>{
    const hit=Array.from({length:60},(_,k)=>first(k+1)).find(s=>moments(run(s),k=>k).worn.size && run(s).outcome==='won');
    seed({paced:true,guidance:{step:'done'},campaignCurrent:save(hit)});
    const a=await page(lang);
    a.click('resume');
    let s=hit, tired=false;
    while (!s.outcome) {
      const move=choose(s,'careful');
      if (move.length) {
        if (a.get('roofs'+move[0])['aria-pressed']!=='true') a.click('roofs'+move[0]);
        const [,i,j]=move;
        if (!move[3] || move[3]==='line') {
          a.click('crew'+i); a.click('crew'+j);
          tired||=a.get('effect').textContent.includes(t.tiresOnly.replace('{name}','').trim());
          assert.doesNotMatch(a.get('effect').textContent,/closeness|yakınlık/i);
          a.click('crew'+i); a.click('crew'+j);
        }
      }
      s=send(a,s,move);
    }
    assert.ok(tired);
    assert.doesNotMatch(all(a.get('changes')),/closeness|yakınlık/i);
    for (const row of a.get('changes').children.filter(el=>texts(el).length>1))
      assert.ok(!all(row).endsWith('| '+t.hitCollapse),all(row));
  });
  test(lang+' one bucket for two says who goes without',async()=>{
    const s=[[5,4,5],[0,1,3],[2,2,5],[0,0,1],[3,2,3],[4,3,4]].reduce(play,start({fireId:'buckets',seed:42})), post=1, i=0, j=1;
    assert.equal(s.water,1);
    for (const k of [i,j]) assert.equal(council(s,post)[k].action,'line');
    const a=await open(s,lang);
    if (a.get('roofs'+post)['aria-pressed']!=='true') a.click('roofs'+post);
    a.click('crew'+i); a.click('crew'+j);
    assert.ok(a.get('effect').textContent.includes(fill(t.dryFor,{name:shownNames[j]})),a.get('effect').textContent);
    assert.ok(!a.get('effect').textContent.split(' · ').includes(t.dry));
  });
  test(lang+' the turn says whose roof was left burning, and only when trust fell',()=>{
    const say=(k,v={})=>fill(t[k],v);
    let told=0;
    for (let n=1;n<=40;n++) for (let s=first(n);!s.outcome;) {
      const next=play(s,[]), beat=moments(next,say).beats.find(b=>b.key==='ignored');
      const fell=sites.filter(i=>next.trust[i]<s.trust[i] && s.heat[i]>=6 && s.heat[i]<11 && next.heat[i]!==11);
      assert.equal(Boolean(beat),fell.length>0,n+' '+s.turn);
      if (beat) { told++; for (const i of fell) assert.ok(beat.text.includes(shownNames[i])); }
      s=next;
    }
    assert.ok(told>10);
  });
  test(lang+' the tip and the line above Send never disagree when no roof burns',async()=>{
    const {guide}=await import('./guide.js');
    const coach=guide(), say=(k,v={})=>fill(t[k],v);
    coach.begin({guidance:{step:'evening',seen:[]}});
    let wet=0;
    for (let n=1;n<=60;n++) for (let s=first(n);!s.outcome;s=play(s,choose(s))) {
      if (s.heat.some(h=>h>0 && h<11)) continue;
      const tip=coach.prompt(s,[],0,council(s,0),say), i=threatened(s);
      if (i<0) assert.equal(tip,t.guideHold);
      else {
        // Every dry roof the next catching wave hits, and the turn it lands.
        const wait=[0,1,2].find(k=>s.sparks[s.turn+k]?.some(([j])=>s.heat[j]!==11 && s.wet[j]<=k));
        const dry=s.sparks[s.turn+wait].map(([j])=>j).filter(j=>s.heat[j]!==11 && s.wet[j]<=wait);
        const due=wait<2?t[['thisTurn','nextTurn'][wait]]:fill(t.onTurn,{n:s.turn+wait+1});
        assert.ok(dry.includes(i));
        const kind=advice(s).kind, roof=kind==='wet'?advice(s).roof:i;
        // An ember two turns off can wait. The next turn is soon enough.
        if (kind==='hold') { assert.equal(wait,2); assert.equal(tip,t.guideHold); continue; }
        assert.ok(dry.includes(roof));
        if (kind==='rest') assert.equal(wetBy(s,i),'');
        assert.equal(tip,say(kind==='wet'?'guideWet':'guideRest',{name:shownNames[roof],names:dry.map(j=>shownNames[j]).join(t.and),when:due}));
        const low={...s,water:1};
        if (advice(low).kind==='wet') {
          wet++;
          assert.equal(coach.prompt(low,[],0,council(low,0),say),fill(t.guideWet,{name:shownNames[advice(low).roof],names:dry.map(j=>shownNames[j]).join(t.and),when:due}));
        }
      }
    }
    assert.ok(wet,'one bucket is enough to wet a roof');
    // With an empty well and no spare, never ask anyone to cool.
    for (let n=1;n<=60;n++) for (let s=first(n);!s.outcome;s=play(s,s.turn%2?[]:choose(s,'careless'))) {
      const empty={...s,water:0,spare:sites.map(()=>0)}, {kind,roof}=advice(empty);
      // Some order at the named roof does cool or wet it, without well water.
      const cools=(q,i)=>[...legal(q)].some(m=>m[0]===i && dispatch(q,m,council(q,i)).cool[i]>0);
      if (['cool','wet'].includes(kind)) assert.ok(cools(empty,roof),n+' '+s.turn);
      const hot={...empty,heat:[0,8,0,0,0,0]}, one=advice(hot);
      if (one.kind==='cool') assert.ok(cools(hot,one.roof),n+' '+s.turn);
    }
  });
  test(lang+' the village says what an evening displaces and when a spare will not come',async()=>{
    const d=wins(2);
    Object.assign(d.town,{evenings:1,works:['well'],favours:[5],covers:[],debt:[],drill:false,restored:[]});
    const board=setup(d,campaign[2],d.seed), i=board.heat.findIndex(h=>h>0);
    assert.ok(board.prep.works.length && i>=0 && i<5);
    d.town.people[i].damage=['shed'];
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    a.click('neighbour'+i);
    assert.ok(all(a.get('dosit')).includes(t.displaces));
    assert.ok(all(a.get('dorebuild')).includes(t.spareLate));
    a.click('toPeople');
    assert.ok(a.get('neighbour'+i));
    a.click('neighbour'+board.heat.indexOf(0));
    assert.ok(!all(a.get('panel')).includes(t.spareLate));
    a.click('dosit');
    assert.equal(all(a.get('panel')).includes(t.displaces),false);
  });
  test(lang+' a visit shows its story once, and a full count names no number',async()=>{
    const {stories}=await import('./stories.js');
    const d=wins(1);
    d.town.evenings=2;
    seed(d);
    const a=await page(lang);
    a.click('townLink'); a.click('neighbour1'); a.click('dosit');
    const page1=stories[1].find(([id])=>!id)[lang==='tr'?2:1];
    assert.equal((all(a.get('panel'))+all(a.get('milestones'))).split(page1).length-1,1);
    assert.ok(all(a.get('panel')).includes(t.storyNext1) && all(a.get('panel')).includes(t.storyVisit));
    a.click('toPeople');
    a.click('neighbour1');
    assert.ok(all(a.get('panel')).includes(page1),'it stays on the page afterwards');
    d.town.people[1].events.sit=3;
    seed(d);
    const b=await page(lang);
    b.click('townLink'); b.click('neighbour1');
    assert.ok(!all(b.get('panel')).includes(t.storyVisit),'all three are open');
    assert.ok(all(b.get('panel')).includes(t.hitSit));
    assert.ok(!all(b.get('panel')).includes(fill(t.times,{what:t.hitSit,n:3})));
  });
  test(lang+' behind a firebreak nobody blames the embers',()=>{
    const say=(k,v={})=>fill(t[k],v);
    const reply={name:'Ece',action:'watchRoof',plan:'line',reason:'norm:guard',verdict:'refused'};
    const {quote,detail}=answerWords(say,reply,4,{gap:true,trust:1});
    assert.ok(quote.includes(t.behindGap));
    assert.ok(!detail.includes(t['norm:guard']));
  });
}

// Fire 2 is taught like fire 1, and every line is true.
import { newsText, taught } from './guide.js';
import { wasted } from './town.js';
import { aims, falling, firstRoof, landing, wetBy, goatOwner } from './aims.js';
import { goalText, label } from './words.js';
import { dispatch, legal, valid, jobs as jobsAt } from './sim.js';

// A player whose first fire was on this build, back from it with evenings left.
const learner=(n,town={})=>({...wins(1),guidance:{step:'evening',seen:['helpSpare']},seed:n,town:{evenings:0,...town}});
const second=(n,favours=[])=>start({fireId:'pasture',seed:n,prep:{...prepared(villageState(),n),favours}});
const goatFirst=s=>{
  if (s.goat<0 || !(s.heat[s.goat]>0 && s.heat[s.goat]<11)) return choose(s);
  const post=hottest(s), others=sites.filter(i=>i!==s.goat).map(i=>[post,...[s.goat,i].sort((a,b)=>a-b)]);
  return others.sort((a,b)=>play(s,a).damage-play(s,b).damage)[0];
};

test('the second fire never hides a readout that bears, and tells the goat, the wind and a live favour by turn 9',()=>{
  let states=0, calm=0;
  for (let n=1;n<=60;n++) for (const favours of [[],[1],[0,4]]) for (const pick of [...Object.values(orders),goatFirst]) {
    let k=0;
    const told=new Set();
    for (let s=second(n,favours);!s.outcome;s=play(s,pick(s)),k++) {
      const {shown,news}=stages(s,true), at=[n,favours,s.turn].join(' ');
      states++;
      if (news) { assert.ok(!told.has(news),at+news); told.add(news); }
      // Wind, embers and energy are there from the first turn.
      for (const part of ['embers','energy','spread']) assert.ok(shown.has(part),at+part);
      // Trust is there once it has moved and beside a favour.
      if (news==='favour' || s.trust.some((v,i)=>v!==second(n,favours).trust[i])) assert.ok(shown.has('trust'),at+'trust');
      else if (!favours.length) { assert.ok(!shown.has('trust') || k>0,at); if (!k) calm++; }
      if (s.favours.some(i=>{ const r=council(s,hottest(s))[i]; return r.action!==r.plan && r.action!=='rescue'; })) assert.ok(shown.has('trust'),at);
      if (play(s,[]).heat.includes(11)) assert.ok(shown.has('lost'),at);
      if (!s.heat.some(h=>h>0 && h<11)) assert.ok(shown.has('falls'),at);
      // The other two goals wait for the result.
      assert.ok(!['goalHeat','goalTrust'].some(part=>shown.has(part)),at);
      if (!k) assert.equal(news,'goat',at);
      if (k===8) for (const part of ['spread',...(s.favours.length?['favour']:[])]) assert.ok(told.has(part),at+part);
    }
  }
  assert.ok(states>5000 && calm===240,states+' '+calm);
});

test('sending the goat’s owner first wins and frees it, so the guide may say so',()=>{
  for (let n=1;n<=100;n++) {
    let s=second(n);
    while (!s.outcome) s=play(s,goatFirst(s));
    assert.ok(s.outcome==='won' && s.rescued,String(n));
  }
});

for (const [lang,t] of Object.entries(tables)) {
  const say=(k,v={})=>fill(t[k]??k,v);
  test(lang+' fire 2 opens with the goat, adds one thing a turn, survives a reload and a skip',async()=>{
    seed(learner(2,{favours:[2,4]}));
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    const own=t['own'+s.goat], name=shownNames[s.goat], rows=p=>p.get('aims').children.map(el=>el.textContent);
    assert.equal(s.fireId,'pasture');
    guided(a,fill(t.guideGoat,{name,own:t['own'+advice(s).roof]}));
    assert.equal(a.get('tip').textContent,fill(t.newGoat,{name,own}));
    assert.equal(a.get('tip').hidden,false);
    assert.equal(a.get('effect').hidden,true);
    assert.equal(rows(a).length,1);
    assert.ok(rows(a)[0].includes(fill(t.aimRescue,{own})));
    // The wind and the energy bear on the first order. A fallen home does not.
    // Trust shows beside a favour that can be called.
    assert.deepEqual(waits(a),[false,true,false,false,!stages(s,true).shown.has('trust')]);
    a.click('pause');
    // The village announced three goals, so a pause lists all three and the heat so far.
    assert.equal(all(a.get('progress')).split('☆').length-1,3);
    assert.ok(all(a.get('progress')).includes(fill(t.goalRescue,{own})));
    assert.ok(all(a.get('progress')).includes(fill(t.goalHeat,{n:43})));
    assert.ok(all(a.get('progress')).includes(fill(t.totals,{n:s.damage,used:s.used})));
    a.click('return');
    let before=rows(a).length;
    const told=new Set([a.get('tip').textContent]);
    while (true) {
      s=send(a,s,goatFirst(s));
      if (s.outcome) break;
      const text=a.get('tip').textContent;
      if (text) { assert.ok(!told.has(text),text); told.add(text); }
      assert.ok(rows(a).length<=before+2);
      before=rows(a).length;
      const b=await page(lang);
      b.click('resume');
      assert.deepEqual([rows(b),waits(b),b.get('tip').textContent,b.get('prompt').textContent],[rows(a),waits(a),text,a.get('prompt').textContent]);
    }
    assert.ok(told.has(t.newSpread));
    // The goat and the embers left. The other goals come with the result.
    assert.ok(before<=2);
    const result=all(a.get('results')), got=earned(s);
    assert.ok(result.includes(got.length+'/3'));
    if (!got.includes('heat:43')) assert.ok(result.includes(t.another) && result.includes(fill(t.missHeat,{now:s.damage,n:43})),result);
    if (!got.includes('trust:1')) assert.ok(result.includes(t.another) && result.includes(fill(t.missTrust,{name:'Can',now:s.trust[1]})),result);
    // Won, so the guide is over. Fire 3 brings only the shed.
    assert.equal(taught(saved(),'pasture'),false);
    a.click('forward');
    a.click('continue');
    assert.equal(replay(saved().campaignCurrent).fireId,'orchard');
    assert.equal(a.get('guide').hidden,true);
    assert.equal(a.get('tip').textContent,t.shedTip);
    assert.deepEqual(waits(a),[false,false,false,false,false]);

    seed(learner(2));
    const c=await page(lang);
    c.click('play');
    skipTips(c);
    assert.deepEqual(waits(c),[false,false,false,false,false]);
    assert.equal(rows(c).length,4);
    const d=await page(lang);
    d.click('resume');
    assert.equal(rows(d).length,4);
    assert.equal(d.get('guide').hidden,true);
    // Someone who skipped fire 1, or never had this build's first fire, is not taught.
    for (const more of [{guidance:{step:'done'}},{paced:undefined},{guidance:undefined}]) {
      seed({...learner(2),...more});
      const p=await page(lang);
      p.click('play');
      assert.equal(p.get('guide').hidden,true);
      assert.equal(rows(p).length,4);
    }
  });
  test(lang+' the village after the first fire keeps the guide for fire 2',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    let s=replay(saved().campaignCurrent);
    while (!s.outcome) s=send(a,s);
    a.click('forward');
    a.click('neighbour2');
    a.click('dosit');
    a.click('continue');
    assert.equal(a.get('guide').hidden,false);
    assert.ok(a.get('prompt').textContent.includes(shownNames[replay(saved().campaignCurrent).goat]));
  });
  test(lang+' an order that puts the house out says the goat stays, and the goal says whose it is',async()=>{
    let move;
    const quenches=s=>{
      if (s.goat<0) return false;
      for (const m of sites.flatMap(i=>sites.filter(j=>j>i).map(j=>[s.goat,i,j]))) if (!m.slice(1).includes(s.goat) && s.heat[s.goat]>0 && !play(s,m).heat[s.goat]) { move=m; return true; }
    };
    const s=reach('pasture',quenches,best), own=t['own'+s.goat];
    const a=await open(s,lang), line=fill(t.goatStays,{own});
    a.click('roofs'+move[0]);
    a.click('crew'+move[1]);
    assert.ok(!a.get('effect').textContent.includes(line));
    a.click('crew'+move[2]);
    assert.ok(a.get('effect').textContent.includes(line));
    a.click('send');
    // The fire is out and the goat was not freed. Embers can still give a chance.
    assert.ok(a.get('aims').children.some(el=>el.textContent==='☆ '+fill(t.aimRescue,{own})+': '+t.aimGoatOut));
    a.click('pause');
    assert.ok(all(a.get('progress')).includes(fill(t.goalRescue,{own})));
    // While the house burns the owner goes, whatever roof is chosen.
    for (let n=1;n<=40;n++) for (let q=second(n);!q.outcome && q.goat>=0;q=play(q,choose(q))) {
      assert.equal(goatOwner(q),second(n).goat);
      if (q.heat[q.goat]>0) for (const i of sites) if (q.heat[i]!==11) assert.equal(council(q,i)[q.goat].action,'rescue');
    }
  });
  test(lang+' Can’s page says it needs his own goat and whose goat is next',async()=>{
    for (let n=1;n<=8;n++) {
      const d=wins(1);
      seed({...d,seed:n});
      const a=await page(lang), owner=second(n).goat;
      a.click('townLink');
      a.click('neighbour1');
      assert.ok(all(a.get('panel')).includes(t.storyNext1+' '+fill(t.goatNext,{own:t['own'+owner]})));
    }
  });
  test(lang+' the first menu is one chapter without goals, the first win lists no miss, and a later miss shows the number reached',async()=>{
    const shownFires=p=>campaign.filter(m=>p.get('map').children.includes(p.get('fire'+m.index))).length;
    seed({});
    const a=await page(lang);
    assert.equal(shownFires(a),3);
    assert.ok(all(a.get('map')).includes(t.moreFires));
    assert.equal(a.get('goals').hidden,true);
    a.click('fire2');
    assert.equal(a.get('goals').hidden,false);
    a.click('fire0');
    a.click('townLink');
    a.click('continue');
    a.click('pause');
    assert.equal(a.get('progress').hidden,true);
    a.click('return');
    // Find a win that misses a goal with a number.
    const s=Array.from({length:60},(_,k)=>run(first(k+1))).find(s=>s.outcome==='won' && s.damage>23 && s.trust[0]<3);
    seed({paced:true,guidance:{step:'evening'},campaignCurrent:save({...s,moves:s.moves.slice(0,-1)})});
    const b=await page(lang);
    b.click('resume');
    send(b,replay(saved().campaignCurrent),s.moves.at(-1));
    const got=all(b.get('results')), stars=earned(s).length;
    assert.doesNotMatch(got,/☆|\/3/);
    assert.equal(got.split('★').length-1,stars);
    assert.ok(got.includes(t.starsNew));
    assert.ok(all(b.get('retry')).includes(t.villageFirst));
    // The same win again: now the goals are known, so each miss has its number.
    seed({...saved(),campaignCurrent:save({...s,moves:s.moves.slice(0,-1)})});
    const again=await page(lang);
    again.click('resume');
    send(again,replay(saved().campaignCurrent),s.moves.at(-1));
    const missed=all(again.get('results'));
    assert.ok(missed.includes(stars+'/3'));
    assert.ok(missed.includes(fill(t.missHeat,{now:s.damage,n:23})),missed);
    assert.ok(missed.includes(fill(t.missTrust,{name:'Ada',now:s.trust[0]})),missed);
    b.click('forward');
    b.click('campaign');
    assert.equal(shownFires(b),15);
    assert.equal(b.get('goals').hidden,false);
    // Older saves keep the goals on the menu.
    seed({last:save(run(start({level:0,seed:4})))});
    const c=await page(lang);
    assert.equal(c.get('goals').hidden,false);
    for (const m of campaign) for (const g of m.goals) for (const miss of [true,false])
      assert.doesNotMatch(goalText(say,g,start({fireId:m.id,seed:2}),miss,'x'),/undefined|\{|goal[A-Z]|miss[A-Z]/);
  });
  test(lang+' opening the ledger leaves the first guide alone',async()=>{
    // A daily brought a badge before any campaign fire.
    const d=read({v:1,paced:true});
    d.ledger.goals=['rest'];
    d.best={'2026-12-20':1};
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    a.click('tabledger');
    assert.equal(saved().guidance.step,undefined);
    assert.deepEqual(saved().guidance.seen,['ledger']);
    a.click('campaign');
    a.click('play');
    const s=replay(saved().campaignCurrent);
    guided(a,fill(t.guideRoof,{name:shownNames[hottest(s)],n:s.heat[hottest(s)]}));
    a.click('pause');
    assert.deepEqual(saved().guidance.seen,['ledger']);
  });
  test(lang+' “nobody can wet this roof” is true with a boat, a favour and a shed',async()=>{
    const out=s=>!s.heat.some(h=>h>0 && h<11) && threatened(s)>=0;
    let boat, others=0;
    for (const id of ['ford','orchard','pasture']) for (let n=1;n<=120;n++) for (const favours of [[],[0,3]])
      for (let s=start({fireId:id,seed:n,prep:{...prepared(villageState(),n),favours}});!s.outcome;s=play(s,choose(s))) for (const water of [s.water,0]) {
        const q={...s,water};
        if (!out(q)) continue;
        const i=threatened(q), by=wetBy(q,i);
        // Every order at that roof, tried for real.
        const wets=m=>{ const plan=dispatch(q,m,council(q,m[0],m[3],m[5])); return plan.cool[i]>0 || plan.gap===i; };
        const orders=[...legal(q)].filter(m=>m[0]===i);
        for (const j of q.favours ?? []) for (const k of sites) if (k!==j) {
          const m=[i,Math.min(j,k),Math.max(j,k),'line',null,j];
          if (valid(q,m)) orders.push(m);
        }
        assert.equal(by!=='',orders.some(wets),[id,n,s.turn,water].join(' '));
        if (by==='river' && !water) boat??=q;
        if (by==='favour' || by==='shed') others++;
      }
    assert.ok(boat && others);
    assert.equal(council(boat,threatened(boat)).some(r=>r.action==='screen'),false);
  });
  test(lang+' a finished building is not also called a wasted evening',async()=>{
    const v=more=>villageState({evenings:2,works:['well','tower','bell'],...more});
    assert.equal(wasted(v()),1);
    assert.equal(wasted(v({evenings:1,favours:[1]})),0);
    assert.equal(wasted(v({works:['well'],workEligible:true})),2,'they could still pay for another');
    assert.equal(wasted(v({works:['well'],workEligible:false})),1);
    assert.equal(wasted(v({works:[]})),2);
    const d=wins(2);
    Object.assign(d.town,{evenings:1,works:['well'],favours:[5],covers:[],debt:[],drill:false,restored:[]});
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    assert.equal(texts(a.get('continue')).length,1);
    a.click('neighbour3');
    assert.ok(all(a.get('dosit')).includes(t.displaces));
  });
  test(lang+' a spare that runs out says so once, and a used one does not',()=>{
    let gone=0, used=0;
    for (let n=1;n<=60;n++) for (const pick of [s=>choose(s),s=>s.turn%2?[]:choose(s)]) for (let s=first(n);!s.outcome;) {
      const move=pick(s), next=play(s,move), beat=moments(next,say).beats.find(b=>b.key==='spareGone');
      const plan=dispatch(s,move,move.length?council(s,move[0]):[]);
      const lapsed=sites.filter(i=>s.spare[i] && !next.spare[i] && next.heat[i]!==11 && !plan.brought?.includes(i));
      assert.equal(Boolean(beat),lapsed.length>0);
      if (beat) gone++;
      if (plan.brought?.length) used++;
      s=next;
    }
    assert.ok(gone>5 && used>5);
  });
  test(lang+' the village names only what cost the trust, and a favour that hurts a goal',async()=>{
    const reasons=new Set();
    for (const [facts,key] of [[['override'],'hurtFavour'],[['broken'],'hurtBroken']]) {
      let s;
      for (let n=1;n<80 && !s;n++) {
        let q=start({fireId:key==='hurtFavour'?'pasture':'oath',seed:n,prep:{...prepared(villageState(),n),favours:key==='hurtFavour'?[2]:[]}});
        const posts=sites.filter(i=>q.heat[i]!==11);
        const m=key==='hurtFavour'?posts.map(p=>[p,1,2,'line',null,2]).find(m=>valid(q,m))
          :[...legal(q)].find(m=>m[3]==='promise' && play(q,m).due>=0);
        if (!m) continue;
        q=play(q,m);
        while (!q.outcome) q=play(q,facts[0]==='broken' && q.due>=0?[]:choose(q));
        const f=report(q).facts, who=f.findIndex(e=>e[facts[0]]), other=facts[0]==='broken'?'override':'broken';
        if (who>=0 && !f[who][other]) s={q,who};
      }
      const d={...veteran,campaignLast:save(s.q),town:{evenings:2,debt:[s.who],helpers:[s.who]}};
      seed(d);
      const a=await page(lang);
      a.click('townLink');
      a.click('neighbour'+s.who);
      const text=all(a.get('panel'));
      for (const k of ['hurtFavour','hurtBroken','hurtBoth']) assert.equal(text.includes(t[k]),k===key,k);
      reasons.add(key);
    }
    assert.equal(reasons.size,2);
    // Fire 2 wants Can at 3.
    seed(wins(1));
    const a=await page(lang);
    a.click('townLink');
    a.click('neighbour1');
    assert.ok(all(a.get('dosit')).includes(fill(t.favourGoal,{name:'Can'})));
    a.click('toPeople');
    a.click('neighbour2');
    assert.ok(!all(a.get('dosit')).includes(fill(t.favourGoal,{name:'Ece'})));
  });
}

test('the lines two players misread are gone',()=>{
  const {en,tr}=tables;
  assert.doesNotMatch(Object.values(tr).join('\n'),/ücretsiz|6’dan sonra|baştan gösterir|Tek −2|sıçradığında|yüzünden 1 eksik.*ya da/);
  assert.match(tr.newSpread,/6 ve üstü/);
  assert.match(en.falls,/Turns/);
  assert.doesNotMatch(en.permanent,/kinds of/);
  assert.match(tr.voiceguard00,/Fırıncıyım/);
  assert.match(tr.voicedeferred00,/Fırıncıyım/);
  for (const t of [en,tr]) for (const key of ['rebuild','favourHow','shedTip','newGoat','newFavour','newSpread'])
    assert.ok(t[key].split(/[.!?](?:\s|$)/).filter(Boolean).length<=4,key);
});

test('the drawn well rises and widens with the counter and never hides under its rim',async()=>{
  const {stage}=await import(new URL('./village.js?real',import.meta.url));
  const level=(water,works)=>{
    const s={...start({fireId:'buckets',seed:1,prep:{...prepared(villageState(),1),works}}),water};
    const {scene,draw}=stage(), poles=scene.children.find(m=>m.name==='pole');
    draw(s,0,[],0,0,'dawn');
    // The one flat disc at the well with a radius that is neither rim nor rope.
    for (let i=0;i<poles.count;i++) {
      const m=poles.instanceMatrix.array.slice(i*16,i*16+16);
      if (Math.abs(m[12])<1e-6 && Math.abs(m[14]-4.41)<1e-6 && Math.abs(m[5]-.03)<1e-6) return {top:m[13]+m[5],radius:m[0]};
    }
  };
  const four=level(4,[]), full=level(6,[]), room=level(4,['well']);
  assert.ok(four.top>.35,'four of six is above the dark inside');
  assert.ok(full.top>four.top && full.radius>four.radius);
  assert.ok(room.top>.35 && room.top<four.top,'four of seven is a little lower');
  assert.ok(level(1,[]).top>.35);
});

// Last pass before the merge.
import { goals as badges } from './ledger.js';
import { guide } from './guide.js';

const callable=(s,post)=>(s.favours??[]).flatMap(j=>sites.filter(k=>k!==j).map(k=>[post,Math.min(j,k),Math.max(j,k),'line',null,j])).filter(m=>valid(s,m));
const orderPlan=(s,m)=>dispatch(s,m,m.length?council(s,m[0],m[3],m[5]):[]);
const everyMove=s=>[...legal(s),...sites.filter(i=>s.heat[i]!==11).flatMap(i=>callable(s,i))];

for (const [lang,t] of Object.entries(tables)) {
  const say=(k,v={})=>fill(t[k],v);
  test(lang+' no tip loses a name when a favour is called on any turn',async()=>{
    let told=0;
    const coach=guide();
    for (let n=1;n<=60;n++) for (const favours of [[0],[1],[2,4]]) for (let at=0;at<9;at++)
      for (let s=second(n,favours);!s.outcome;) {
        const {news}=stages(s,true), text=news?newsText(say,news,s):'';
        assert.doesNotMatch(text,/undefined|NaN|\{/,[n,favours,at,s.turn].join(' '));
        // The guide too, before and after a pair is picked, with and without a call.
        const post=firstRoof(s,hottest(s));
        for (const step of ['evening','send']) for (const m of [null,[post,0,1],...callable(s,post).slice(0,2)]) {
          coach.begin({guidance:{step,seen:n%2?['helpSpare']:[]}});
          const asked=council(s,post,'line',m?.[5]);
          assert.doesNotMatch(coach.prompt(s,m?m.slice(1,3):[],0,asked,say,m?orderPlan(s,m):undefined,post),/undefined|NaN|\{/);
        }
        if (news==='favour') { told++; assert.ok(s.favours.some(i=>text.includes(shownNames[i]))); }
        const call=s.turn>=at && callable(s,hottest(s))[0];
        s=play(s,call || choose(s));
      }
    assert.ok(told>100);
    // The board where the last round saw it.
    let s=second(1,[0]);
    for (let k=0;k<4;k++) {
      s=play(s,callable(s,hottest(s))[0] || choose(s));
      seed({...learner(1),campaignCurrent:save(s)});
      const a=await page(lang);
      a.click('resume');
      assert.doesNotMatch(all(a.get('game')),/undefined|NaN/,'turn '+(s.turn+1));
    }
  });
  test(lang+' with every fire out the heading counts the turns to hold',async()=>{
    let seen=0;
    for (const id of ['buckets','pasture','oath']) for (let n=1;n<=12;n++) for (let s=start({fireId:id,seed:n});!s.outcome;s=play(s,choose(s))) {
      if (s.heat.some(h=>h>0 && h<11) || n%4) continue;
      const a=await open(s,lang), left=10-s.turn;
      assert.equal(a.get('title').textContent,fill(t[left===1?'holdOn.one':'holdOn'],{n:left}));
      // That many quiet turns win.
      let q={...s,sparks:s.sparks.map(()=>[])};
      for (let k=0;k<left;k++) { assert.equal(q.outcome,''); q=play(q,[]); }
      assert.equal(q.outcome,'won');
      seen++;
    }
    assert.ok(seen>5);
    const a=await open(start({fireId:'buckets',seed:1}),lang);
    assert.equal(a.get('title').textContent,t.goal);
  });
  test(lang+' a lost fire says once that goals count only on a win, and a goal never passes its number',async()=>{
    for (const id of campaign) for (const g of id.goals) if (g.startsWith('spare')) {
      const n=Number(g.split(':')[1]), row=aims(say,{...start({fireId:id.id,seed:1}),used:n+1}).find(r=>r.goal===g);
      assert.equal(row.text,'★ '+t.aimSpare+': '+t.aimDone);
    }
    // A shed comes down in time, then the player only rests and loses.
    let lost;
    for (let n=1;n<60 && !lost;n++) {
      const s=start({fireId:'orchard',seed:n}), m=[...legal(s)].find(m=>m[3]==='shed' && play(s,m).gap>=0);
      let q=m && play(s,m);
      while (q && !q.outcome) q=play(q,[]);
      if (q?.outcome==='lost') lost=play(s,m);
    }
    const a=await open(lost,lang);
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    const text=all(a.get('results'));
    assert.equal(text.split(t.onlyWins).length-1,1);
    assert.doesNotMatch(text,/\/3|★/);
    assert.ok(text.includes('✓'),text);
  });
  test(lang+' a lost first fire names no goals, because the retry hides them',async()=>{
    seed({});
    const a=await page(lang);
    a.click('play');
    while (a.doc.body.dataset.screen==='game') a.click('fill');
    assert.equal(saved().fires?.buckets,undefined);
    assert.ok(a.get('results').hidden);
  });
  test(lang+' after Skip tips a turn opens where Resume opens it',async()=>{
    // The planner’s roof here is Ece’s, a cold one. Nur’s burns.
    const moves=[[1,1,2],[0,0,3],[3,3,4]];
    let s=start({fireId:'buckets',seed:9});
    for (const m of moves) s=play(s,m);
    assert.notEqual(firstRoof(s,true),firstRoof(s));
    seed({paced:true,guidance:{step:'evening',seen:[]},campaignCurrent:save(moves.slice(0,2).reduce(play,start({fireId:'buckets',seed:9})))});
    const a=await page(lang);
    a.click('resume');
    skipTips(a);
    a.click('roofs3'); a.click('crew3'); a.click('crew4'); a.click('send');
    assert.equal(saved().campaignCurrent.moves.length,3);
    assert.equal(a.get('roofs'+firstRoof(s)).getAttribute('aria-pressed'),'true');
  });
  test(lang+' a banked badge says it was earned earlier',async()=>{
    const d=wins(1), keys=Object.keys(badges).filter(k=>k!=='rest').slice(0,2);
    d.ledger.pending=[keys[0]];
    const s=run(setup(d,campaign[1],3));
    assert.equal(s.outcome,'won');
    seed({...d,campaignCurrent:save({...s,moves:s.moves.slice(0,-1)})});
    const a=await page(lang);
    a.click('resume');
    send(a,replay(saved().campaignCurrent),s.moves.at(-1));
    const line=t.badge+' · '+badges[keys[0]][lang==='tr'?1:0];
    assert.ok(all(a.get('honours')).includes(line+' · '+t.earlier),all(a.get('honours')));
  });
  test(lang+' two evenings left and one unused says why',async()=>{
    const d=wins(3);
    Object.assign(d.town,{evenings:2,works:['well','tower','bell'],favours:[],covers:[],debt:[],drill:false,restored:[]});
    seed(d);
    const a=await page(lang);
    a.click('townLink');
    assert.equal(a.get('budget').textContent,fill(t.nights,{n:2}));
    assert.ok(all(a.get('continue')).includes(fill(t['unspent.one'],{n:1})+' '+t.unspentWork));
  });
  test(lang+' each job keeps its place for the whole fire, and a firebreak carries no ember mark',async()=>{
    let gaps=0;
    for (const m of campaign.filter(m=>m.rules.some(r=>r!=='goat'))) {
      let s=start({fireId:m.id,seed:2}), ids;
      for (;!s.outcome;s=play(s,choose(s))) {
        const a=await open(s,lang), now=a.get('jobs').children.map(b=>b.textContent).join();
        ids??=now;
        assert.equal(now,ids,m.id+' '+s.turn);
        const post=sites.find(i=>a.get('roofs'+i)['aria-pressed']==='true');
        for (const b of a.get('jobs').children) {
          const key=['line','shed','promise','river'].find(k=>label(say,'ask',k)===b.textContent);
          assert.equal(Boolean(b.disabled),!jobsAt(s,post).includes(key),m.id+key);
        }
        assert.ok(jobsAt(s,post).every(key=>a.get('jobs').children.some(b=>b.textContent===label(say,'ask',key))));
        if (s.gap>=0) {
          assert.doesNotMatch(all(a.get('roofs'+s.gap)),/[✦◇]/);
          assert.ok(!texts(a.get('forecast'))[0].includes(shownNames[s.gap]+' +'));
          gaps++;
        }
        // Another roof always starts at the first job.
        for (const key of jobsAt(s,post)) {
          if (a.get('roofs'+post)['aria-pressed']!=='true') a.click('roofs'+post);
          a.click('ask'+key);
          const other=sites.find(i=>i!==post && s.heat[i]!==11);
          a.click('roofs'+other);
          const down=a.get('jobs').children.filter(b=>b['aria-pressed']==='true');
          assert.deepEqual(down.map(b=>[b.textContent,Boolean(b.disabled)]),[[label(say,'ask','line'),false]]);
        }
      }
    }
    assert.ok(gaps>3);
  });
  test(lang+' a roof and a person in one line are told apart',async()=>{
    const s=[[5,4,5],[0,1,3],[2,2,5],[0,0,1],[3,2,3],[4,3,4]].reduce(play,start({fireId:'buckets',seed:42}));
    const a=await open(s,lang);
    if (a.get('roofs1')['aria-pressed']!=='true') a.click('roofs1');
    a.click('crew0'); a.click('crew1');
    assert.ok(a.get('effect').textContent.includes(fill(t.roofCool,{own:t.own1,n:2})),a.get('effect').textContent);
  });
}

// The guide, read by its keys, so one run covers both languages.
const keys=k=>k;
const praises=text=>['guideGo','guideSend','guideFrees','guidePumps','guideLoses'].includes(text);
const coached=()=>{ const c=guide(); c.begin({guidance:{step:'evening',seen:['helpSpare']}}); return c; };
const rests=text=>['guideHold','guideRest','guideTired'].some(k=>text.startsWith(k));
const asks=(coach,s,m)=>coach.prompt(s,m.slice(1,3),0,council(s,m[0],'line',m[5]),keys,orderPlan(s,m),m[0],m[5]);
const pairsAt=(s,post)=>[...[...legal(s)].filter(m=>m[0]===post && m.length===3),...callable(s,post)];

test('a player who only follows the tips wins fires 1 and 2 and frees the goat, whichever praised pair they send',()=>{
  const coach=coached(), heat=s=>(s.outcome?s:play(s,[])).heat.reduce((a,h)=>a+(h<11?h:0),0);
  // Any pair in turn, and the worst ones: least cooling, least water.
  const worst=by=>(s,all)=>all.map(m=>[m,by(play(s,m))]).sort((a,b)=>b[1]-a[1])[0][0];
  const picks={turn:(s,all,n)=>all[(n+s.turn)%all.length],hot:worst(heat),dry:worst(s=>-s.water)};
  const count=50;
  for (const [id,favours] of [['buckets'],['pasture',[]],['pasture',[1]],['pasture',[2,4]]]) for (const [how,pick] of Object.entries(picks)) {
    let won=0, freed=0;
    for (let n=1;n<=count;n++) {
      let s=favours?second(n,favours):first(n);
      while (!s.outcome) {
        const post=firstRoof(s,true), rest=rests(coach.prompt(s,[],0,council(s,post),keys,undefined,post));
        const all=rest?[]:pairsAt(s,post).filter(m=>praises(asks(coach,s,m)));
        assert.ok(rest || all.length,'no praised pair '+[id,n,s.turn]);
        s=play(s,rest?[]:pick(s,all,n));
      }
      won+=s.outcome==='won'; freed+=s.rescued===true;
    }
    assert.ok(won>=count*.95,[id,favours,how,won].join(' '));
    if (favours) assert.ok(freed>=count*.8,[id,favours,how,'goat',freed].join(' '));
  }
});
test('no tip or praise loses more homes than the best order of that turn',()=>{
  const coach=coached();
  let saves=0, forced=0, turns=0;
  const check=(s,n)=>{
    const at=[s.fireId,s.seed,JSON.stringify(s.moves)].join(' '), lost=m=>falling(s,orderPlan(s,m)).length;
    const least=Math.min(...everyMove(s).map(lost)), post=firstRoof(s,true);
    const tip=coach.prompt(s,[],0,council(s,post),keys,undefined,post), rest=rests(tip);
    if (rest) assert.equal(lost([]),least,at);
    if (lost([])>least) { saves++; assert.match(tip,/^guideSave|^guidePair|^guideWater/,at); }
    if (least) forced++;
    // At every roof, not only the advised one.
    const good=everyMove(s).filter(m=>m.length>=3 && m[0]!==undefined && praises(asks(coach,s,m)));
    for (const m of good) {
      assert.equal(lost(m),least,at+' '+m);
      assert.equal(asks(coach,s,m)==='guideLoses',least>0,at+' '+m);
    }
    assert.ok(rest || good.some(m=>m[0]===post),at);
    turns++;
    return rest?[]:good.filter(m=>m[0]===post)[(n+s.turn)%good.filter(m=>m[0]===post).length];
  };
  for (const id of ['buckets','pasture']) for (let n=1;n<=40;n++) for (const favours of id==='pasture'?[[],[1],[2,4]]:[[]]) for (const late of [0,4,6]) {
    let s=id==='buckets'?first(n):second(n,favours);
    // Start behind, as a new player does.
    while (!s.outcome && s.turn<late) s=play(s,choose(s,'careless'));
    while (!s.outcome) s=play(s,check(s,n));
  }
  // Two boards where every order loses a home and the old tip lost two.
  for (const [n,moves] of [[198,[[3,3,5],[3,0,3],[5,0,5],[1,0,1],[1,1,3],[2,0,2],[2,0,2]]],[115,[[4,0,3],[0,0,3],[4,0,4],[1,0,1],[1,0,1],[2,0,2]]]]) {
    const s=moves.reduce(play,second(n)), before=forced;
    check(s,n);
    assert.equal(forced,before+1,'seed '+n);
  }
  assert.ok(saves>50 && forced>5 && turns>2000,[saves,forced,turns].join(' '));
});
test('a tip says a roof can spread only when a dry neighbour is downwind',()=>{
  const coach=coached(), count={guideSpread:0,guideCool:0};
  for (let n=1;n<=60;n++) for (const favours of [undefined,[],[2,4]]) for (const pick of ['careless','careful'])
    for (let s=favours?second(n,favours):first(n);!s.outcome;s=play(s,choose(s,pick))) {
      const post=firstRoof(s,true), tip=coach.prompt(s,[],0,council(s,post),keys,undefined,post);
      if (!(tip.split(' ')[0] in count)) continue;
      count[tip.split(' ')[0]]++;
      const to=[0,1].map(k=>[post%3<2 && 1,post%3>0 && -1,post<3 && 3,post>2 && -3].includes(s.wind[s.turn+k])?post+s.wind[s.turn+k]:-1);
      assert.equal(to.some(i=>i>=0 && s.heat[i]!==11 && !s.wet[i]),tip.startsWith('guideSpread'),[n,favours,JSON.stringify(s.moves)].join(' '));
    }
  assert.ok(count.guideSpread>3 && count.guideCool>0,JSON.stringify(count));
});
for (const [lang,t] of Object.entries(tables)) test(lang+' calling the favour the guide asks for earns its praise',async()=>{
  let asked=0;
  for (let n=1;n<=40 && asked<3;n++) {
    seed(learner(n,{favours:[2,4]}));
    const a=await page(lang);
    a.click('play');
    const s=replay(saved().campaignCurrent), post=firstRoof(s,true);
    for (const m of [...legal(s)].filter(m=>m[0]===post && m.length===3)) {
      const who=[2,4].find(i=>asks(coached(),s,m).endsWith('guideCall') && m.includes(i,1) && advice(s).good.some(o=>o.call===i && o.roof===post && o.move[1]===m[1] && o.move[2]===m[2]));
      if (who===undefined) continue;
      const off=()=>{ for (const i of sites) if (a.get('crew'+i)['aria-pressed']==='true') a.click('crew'+i); };
      off();
      a.click('crew'+m[1]); a.click('crew'+m[2]);
      if (a.get('readAnswer') && !a.get('readAnswer').hidden) a.click('readAnswer');
      const before=a.get('prompt').textContent;
      assert.ok(before.endsWith(fill(t.guideCall,{who:shownNames[who]})),before);
      a.click('call'+who);
      assert.ok([t.guideGo,t.guideSend,t.guideLoses].includes(a.get('prompt').textContent),a.get('prompt').textContent);
      a.click('call'+who);
      assert.equal(a.get('prompt').textContent,before);
      asked++;
      break;
    }
  }
  assert.ok(asked>0);
});
test('praise names what the pair does, and every other pair is led to a praised one in two changes',()=>{
  const coach=coached(), seen=new Set();
  for (let n=1;n<=15;n++) for (const favours of [undefined,[],[2,4]]) for (const pick of ['careless','careful'])
    for (let s=favours?second(n,favours):first(n);!s.outcome;s=play(s,choose(s,pick))) {
      const {roof,good}=advice(s);
      if (good.length) for (const m of pairsAt(s,roof)) {
        let now=m, text=asks(coach,s,now), plan=orderPlan(s,m);
        const at=[n,favours,JSON.stringify(s.moves),m,text].join(' ');
        if (text==='guideGo') assert.ok(plan.actions.every(a=>!['dry','watchRoof'].includes(a)),at);
        if (text==='guideSend') assert.ok(plan.cool.some(Boolean),at);
        if (text==='guidePumps') assert.ok(plan.water+plan.refill>s.water,at);
        if (text==='guideFrees') assert.ok(plan.actions.includes('rescue'),at);
        if (praises(text)) { seen.add(text); continue; }
        for (let k=0;k<2 && !praises(text);k++) {
          const said={};
          coach.prompt(s,now.slice(1,3),0,council(s,roof,'line',now[5]),(key,v={})=>{ said[key]=v; return key; },orderPlan(s,now),roof,now[5]);
          const id=name=>shownNames.indexOf(name);
          if (said.guideFalls) for (const i of falling(s,orderPlan(s,now)).filter(i=>said.guideFalls.homes.includes(shownNames[i]))) assert.ok(i>=0);
          let ids=now.slice(1,3), call=now[5];
          said.guideSwap??=said.guideSwapGoat;
          if (said.guideSwap) { ids=ids.map(i=>i===id(said.guideSwap.out)?id(said.guideSwap.who):i); call=ids.includes(call)?call:undefined; seen.add('swap'); }
          else if (said.guidePair) { ids=[id(said.guidePair.a),id(said.guidePair.b)]; call=ids.includes(call)?call:undefined; seen.add('pair'); }
          else if (said.guideCall) { call=id(said.guideCall.who); seen.add('call'); }
          else if (said.guideKeep) { call=undefined; seen.add('keep'); }
          else assert.fail(at);
          ids.sort((a,b)=>a-b);
          const next=call===undefined?[roof,...ids]:[roof,...ids,'line',null,call];
          assert.ok(valid(s,next),at+' -> '+next);
          now=next;
          text=asks(coach,s,now);
        }
        assert.ok(praises(text),at+' -> '+now+' '+text);
      }
    }
  for (const k of ['guideGo','guideSend','swap','pair','call']) assert.ok(seen.has(k),k);
});

for (const [lang,t] of Object.entries(tables)) test(lang+' the most urgent words come first where a phone cuts the end',async()=>{
  // Above Send: a promise, then the well, then the rest.
  const oath=start({fireId:'oath',seed:3}), a=await open(oath,lang);
  a.click('askpromise');
  a.click('crew0'); a.click('crew5');
  const [first,second]=a.get('effect').textContent.split(' · ');
  assert.ok([...shownNames.map(name=>fill(t.owes,{name})),t.noDeal,t.willBreak].includes(first),first);
  assert.ok(second.startsWith(t.water+' '),second);
  // The mark of a hot roof stands beside its name.
  const hot=reach('orchard',s=>s.heat.some(h=>h>=6 && h<11));
  const b=await open(hot,lang);
  for (const i of sites) assert.equal(texts(b.get('roofs'+i)).some(text=>text===shownNames[i]+' !'),hot.heat[i]>=6 && hot.heat[i]<11);
  // News: what was lost comes before what was gained.
  let mixed;
  const say=(k,v={})=>fill(t[k],v), bad=['lostHome','gone','broken','ignored'];
  for (let n=1;n<200 && !mixed;n++) for (let s=start({fireId:'oath',seed:n,prep:{...prepared(villageState(),n),favours:[0]}});!s.outcome && !mixed;) {
    const move=[1,0,2,'line',null,0], next=play(s,valid(s,move)?move:choose(s,'careless'));
    const {beats}=moments(next,say), order=beats.map(b=>bad.includes(b.key));
    if (!next.outcome && beats.length===3 && order.indexOf(true)>order.indexOf(false)) mixed={next,beats};
    s=next;
  }
  assert.ok(mixed);
  const c=await open(mixed.next,lang), shown=c.get('voice').children.map(el=>all(el));
  assert.equal(shown.length,3);
  const isBad=shown.map(line=>mixed.beats.some(b=>bad.includes(b.key) && line.includes(b.text)));
  assert.deepEqual(isBad,[...isBad].sort((x,y)=>y-x));
  // A neighbour's row starts with what needs doing. Their own page lists every tag.
  seed({...veteran,fires:Object.fromEntries(campaign.slice(0,6).map(m=>[m.id,[]])),
    town:{evenings:4,favours:[0,1],debt:sites,people:sites.map(()=>({standing:3,events:{scorch:1},last:'scorch',damage:['scorch']}))}});
  const d=await page(lang);
  d.click('townLink');
  let full=0;
  for (const i of sites) {
    // One tag is drawn. The row's spoken label has them all.
    const drawn=[t.repairs,t.hurt,t.watchName,t.favour].filter(tag=>all(d.get('neighbour'+i)).includes(tag));
    assert.deepEqual(drawn,[t.repairs]);
    const row=d.get('neighbour'+i)['aria-label'], at=[t.repairs,t.hurt,t.watchName,t.favour].map(tag=>row.indexOf(tag)).filter(k=>k>=0);
    assert.deepEqual(at,[...at].sort((x,y)=>x-y),row);
    assert.equal(at[0],row.indexOf(t.repairs));
    const tags=[t.repairs,t.hurt,t.watchName,t.favour].filter(tag=>row.includes(tag));
    full=Math.max(full,tags.length);
    d.click('neighbour'+i);
    assert.ok(all(d.get('panel')).includes(tags.join(' · ')),all(d.get('panel')));
    d.click('tabpeople');
  }
  assert.ok(full>=3,String(full));
});

for (const [lang,t] of Object.entries(tables)) test(lang+' the hearts of fire 2 come with the first refusal for lack of trust, and a favour names its cost',async()=>{
  const tapped=(p,i)=>{ if (p.get('crew'+i)['aria-pressed']!=='true') p.click('crew'+i); };
  let risk=0, kept=0, called=0;
  for (let n=1;n<=25;n++) for (const favours of [[],[1],[2,4]]) {
    seed(learner(n,{favours}));
    const a=await page(lang);
    a.click('play');
    const s=replay(saved().campaignCurrent), post=firstRoof(s,true), asked=council(s,post);
    if (!stages(s,true).shown.has('trust')) { assert.equal(waits(a)[4],true); assert.ok(!all(a.get('pick')).includes('♥')); kept++; }
    const who=sites.find(i=>asked[i].reason==='norm:risk');
    if (who!==undefined) { tapped(a,who); assert.equal(waits(a)[4],false); assert.ok(all(a.get('pick')).includes(t.statTrust)); risk++; }
    for (const i of favours) {
      tapped(a,i);
      if (asked[i].action===asked[i].plan) continue;
      if (asked[i].action==='rescue' && advice(s).goat) { assert.ok(a.get('guideCalls').children.every(b=>b.id!=='call'+i)); continue; }
      assert.equal(waits(a)[4],false);
      assert.match(all(a.get('guideCalls')),/−1 ♥/);
      called++;
    }
  }
  assert.ok(risk>5 && kept>5 && called>5,[risk,kept,called].join());
});

test('the fire screen’s own lines are one sentence each, in both languages',()=>{
  const lines=/^(goatFirst|starsHere|guide(?!Read|Town)[A-Z]|new(Lost|Spread|Trust|Energy|Embers|Goat|Favour)$|wait[SWR]|(line|goat|shed|promise|river|wind|well|kiln|cape)Tip$|dueNow|owesNext|pickFor|whichRoof|fallsNow|stillFalls|breaksWord|farSparks|helpSpare|say[A-Z]|drySay|goalShort|nightTrack|nightClear)/;
  for (const [lang,t] of Object.entries(tables)) for (const [key,text] of Object.entries(t)) if (lines.test(key) && typeof text==='string')
    assert.ok(!/[.!?]\s/.test(text.replace(/(\d|\{n\})\. /g,'')),lang+' '+key+': '+text);
});

// Two newcomers on the picture, 2026-12-23. What the screen says is what a tap does.
const spoken=p=>all(p.get('say')), inLine=p=>sites.filter(i=>p.get('crew'+i)['aria-pressed']==='true');
async function taught1(s,lang,step='evening') {
  seed({paced:true,guidance:{step,seen:[]},campaignCurrent:save(s)});
  const a=await page(lang);
  a.click('resume');
  return a;
}
async function taught2(s,lang) {
  seed({...wins(1),paced:true,guidance:{step:'evening',seen:[]},campaignCurrent:save(s)});
  const a=await page(lang);
  a.click('resume');
  return a;
}
for (const [lang,t] of Object.entries(tables)) {
  test(lang+' “pick X instead of Y” swaps exactly those two, and X is willing when a willing pair does as well',async()=>{
    let swaps=0;
    for (let n=1;n<=10;n++) for (let s=first(n),k=0;k<6 && !s.outcome;k++,s=play(s,choose(s))) {
      const {roof,good}=advice(s);
      if (!good.length) continue;
      const a=await taught1(s,lang), will=good.some(o=>o.roof===roof && o.plan.actions.every(x=>x==='line'));
      for (const m of pairsAt(s,roof).filter(m=>m.length===3)) for (const [i,j] of [[m[1],m[2]],[m[2],m[1]]]) {
        a.click('roofs'+roof);
        a.click('crew'+i); a.click('crew'+j);
        const text=spoken(a), pairs=sites.flatMap(who=>[i,j].map(out=>({who,out})));
        const swap=pairs.find(({who,out})=>[t.guideSwap,t.guideSwapGoat].some(line=>text===fill(line,{who:shownNames[who],out:shownNames[out]})));
        if (!swap) continue;
        a.click('crew'+swap.who);
        assert.deepEqual(inLine(a),sites.filter(x=>x===swap.who || [i,j].includes(x) && x!==swap.out),[n,k,m,text].join(' '));
        if (will) assert.equal(council(s,roof)[swap.who].action,'line',text);
        swaps++;
      }
    }
    assert.ok(swaps>30,String(swaps));
  });
  test(lang+' the first order is never called ready with someone who will not carry, and a refuser says what they do',async()=>{
    let refused=0;
    for (let n=1;n<=20;n++) {
      const s=first(n), post=firstRoof(s,true), asked=council(s,post), a=await taught1(s,lang,'roof');
      const no=asked.findIndex(r=>r.action!==r.plan), yes=asked.findIndex(r=>r.action===r.plan);
      if (no<0 || yes<0) continue;
      a.click('roofs'+post);
      a.click('crew'+no);
      assert.doesNotMatch(spoken(a),/undefined|\{|say[A-Z]/);
      assert.ok(spoken(a).includes(t[{home:'sayHome',pump:'sayPump',screen:'sayScreen',watchRoof:'sayStay',rescue:'sayRescue'}[asked[no].action]]),spoken(a));
      a.click('crew'+yes);
      assert.notEqual(spoken(a),t.guideSend);
      refused++;
    }
    assert.ok(refused>10,String(refused));
  });
  test(lang+' one bucket for two is said before a guided order goes, and Rest names what the well really gains',async()=>{
    let dry=0;
    for (let n=1;n<=20;n++) for (let q=second(n);!q.outcome;) {
      const roof=hottest(q), up=council(q,roof).flatMap((r,i)=>r.action==='line'?[i]:[]).slice(0,2);
      if (up.length===2 && q.water===1) {
        const c=await taught2(q,lang);
        for (const id of ['roofs'+roof,'crew'+up[0],'crew'+up[1]]) c.click(id);
        assert.ok(![t.guideSend,t.guideGo].includes(spoken(c)),spoken(c));
        if (up.some(i=>spoken(c)===fill(t.drySay,{name:shownNames[i]}))) dry++;
      }
      q=play(q,up.length===2?[roof,...up]:[]);
    }
    assert.ok(dry,'the line about one bucket never came');
    for (const id of ['buckets','crust']) for (let q=start({fireId:id,seed:3});!q.outcome;q=play(q,choose(q))) {
      const b=await open(q,lang), gain=play(q,[]).water-q.water;
      assert.ok(b.get('fill').textContent.startsWith(gain?fill(t.fill,{n:gain}):t.fillFull),b.get('fill').textContent);
    }
  });
}

// The checks above read the hidden guide. This one obeys only the visible
// sentence, and takes the hottest roof when no roof is named.
test('someone who does only what the visible words and the hand say wins fires 1 and 2',async()=>{
  const id=word=>shownNames.indexOf(word), won={};
  for (const [fire,make,done] of [['buckets',first,0],['pasture',second,1]]) for (let n=1;n<=20;n++) {
    let s=make(n);
    seed({...(done?wins(1):{}),paced:true,guidance:{step:'evening',seen:[]},campaignCurrent:save(s)});
    const a=await page();
    a.click('resume');
    while (!s.outcome) {
      const named=l=>sites.find(i=>s.heat[i]<11 && (l.includes(shownNames[i]+'’s') || l.endsWith(shownNames[i]+'.')));
      const line=spoken(a), hot=sites.filter(i=>s.heat[i]>0 && s.heat[i]<11).sort((x,y)=>s.heat[y]-s.heat[x])[0];
      const roof=done && !s.turn?advice(s).roof:named(line) ?? hot;
      if (roof>=0 && !/so rest|^Rest/.test(line)) {
        a.click('roofs'+roof);
        for (let k=0;k<8;k++) {
          const l=spoken(a), pick=i=>inLine(a).includes(i) || a.click('crew'+i);
          const free=/Pick (\w+) to free/.exec(l), swap=/Pick (\w+) instead of/.exec(l), two=/Pick (\w+) and (\w+)/.exec(l);
          if (free && !inLine(a).includes(id(free[1]))) pick(id(free[1]));
          else if (swap) pick(id(swap[1]));
          else if (two) { pick(id(two[1])); pick(id(two[2])); }
          else if (inLine(a).length<2) {
            const next=sites.find(i=>!inLine(a).includes(i) && a.get('crew'+i).className==='yes');
            if (next===undefined) break;
            pick(next);
          } else break;
        }
      }
      a.click(inLine(a).length>1 && !a.get('send').disabled?'send':'fill');
      s=replay(saved().campaignCurrent ?? saved().campaignLast);
    }
    won[fire]=(won[fire] ?? 0)+(s.outcome!=='lost');
  }
  assert.equal(won.buckets,20);
  assert.ok(won.pasture>=16,'fire 2: '+won.pasture+' of 20');
});

for (const lang of ['en','tr']) {
  const t=tables[lang];
  test(lang+' the way out of the advice is in Pause, only while there is advice',async()=>{
    assert.match(html,/<section id="options">[^]*<button id="skip"[^>]* hidden>[^]*<section id="end">/);
    seed({});
    const a=await page(lang);
    a.click('pause');
    assert.equal(a.get('skip').hidden,true);
    a.click('return');
    a.click('play');
    a.click('pause');
    assert.equal(a.get('skip').hidden,false);
    a.click('skip');
    assert.equal(a.doc.body.dataset.screen,'game');
    assert.equal(a.get('guide').hidden,true);
    a.click('pause');
    assert.equal(a.get('skip').hidden,true);
  });
  test(lang+' replays are offered from the map only',async()=>{
    seed({...veteran,campaignLast:save(run(first(1)))});
    const a=await page(lang);
    a.click('pause');
    assert.equal(a.get('replays').hidden,false);
    a.click('return');
    a.click('townLink');
    a.click('pause');
    assert.equal(a.get('replays').hidden,true);
  });
  test(lang+' a village with no evenings left still shows the drill, and the season never sends you to campaign fires',async()=>{
    const all=el=>[el.textContent??'',...(el.children??[]).map(all)].join(' ');
    seed({...veteran,town:{...villageState(),evenings:0}});
    const a=await page(lang);
    a.click('townLink');
    a.click('neighbour1');
    assert.ok(all(a.get('panel')).includes(t.noEvenings));
    a.click('tabworks');
    assert.equal(a.get('dodrill').hidden,false);
    assert.equal(a.get('dodrill').disabled,true);
    a.click('switchMode');
    a.click('tabpeople');
    a.click('neighbour1');
    assert.ok(!all(a.get('panel')).includes(t.noEvenings));
  });
}
test('a result row names a shed pulled down and scorched eaves',async()=>{
  const {changes}=await import('./town.js');
  const a=await page(), t=(k,v={})=>{ const w=tables.en[k]; return w?w[0]!==undefined && Array.isArray(w)?w[0]:fill(w,v):k; };
  const facts=sites.map(()=>({})); facts[2]={shed:1}; facts[3]={scorch:1};
  globalThis.document=a.doc;
  changes(t,{facts,delta:sites.map(i=>i===2?-1:0)},{moods:sites.map(()=>'calm'),beats:[],fallen:[]},false,false);
  assert.equal(a.get('changes').hidden,false);
  assert.equal(a.get('changes').children.filter(row=>row.children?.length===3).length,2);
});

// Two newcomers on the fire screen, 2026-12-23: the goat's first turn, a cut-off bubble, a bucket nobody carries.
for (const [lang,t] of Object.entries(tables)) test(lang+' fire 2 opens on the roof the hand shows and says why',async()=>{
  let other=0;
  for (let n=1;n<=12;n++) {
    seed(learner(n,{favours:[2,4]}));
    const a=await page(lang);
    a.click('play');
    const s=replay(saved().campaignCurrent), {roof,goat}=advice(s);
    if (!goat) continue;
    assert.equal(spoken(a),fill(t.goatFirst,{own:t['own'+s.goat],roof:t['own'+roof]}));
    if (roof!==s.goat) other++;
    a.click('roofs'+roof);
    assert.equal(spoken(a),fill(t.guideGoat,{name:shownNames[s.goat],own:t['own'+roof]}));
  }
  assert.ok(other>0);
});
test('the button does not promise both when one of them will do something else',async()=>{
  const seen=new Set();
  for (let n=1;n<=6;n++) for (let s=start({fireId:'orchard',seed:n});!s.outcome && s.turn<6;s=play(s,choose(s,'careful'))) {
    const post=hottest(s), a=await open(s,'en'), replies=council(s,post);
    a.click('roofs'+post);
    for (const pair of [[0,1],[2,3],[4,5]]) {
      for (const i of inLine(a)) a.click('crew'+i);
      for (const i of pair) a.click('crew'+i);
      if (pair.some(i=>['home','watchRoof','pump','screen'].includes(replies[i].action))) { assert.equal(all(a.get('send')),tables.en.sendAs); seen.add('as'); }
      else if (pair.every(i=>replies[i].action==='rescue' || replies[i].action==='line') && s.water>1) { assert.equal(all(a.get('send')),tables.en.send); seen.add('both'); }
    }
  }
  assert.deepEqual([...seen].sort(),['as','both']);
});
