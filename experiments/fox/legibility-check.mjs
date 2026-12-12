import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {page,through,environment} from './harness.mjs';
import {freshHouse,oldSave} from './fixtures.mjs';
import {boxFaults,contrast,sheets} from './layout.js';
import {words as W} from './text.js';
import {act,resetQuote,view,awayLimit} from './sim.js';
import {BEAT} from './econ.js';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const css=read('style.css'), html=read('index.html');
const children=new Map(),stack=[],ids=[];
for(const [tag,end,name,attrs] of html.matchAll(/<(\/?)(\w+)([^>]*)>/g)){
  if(end){stack.pop();continue;}
  const id=attrs.match(/ id="(\w+)"/)?.[1],parent=stack.findLast(Boolean);
  if(id){
    ids.push(id);
    if(!children.has(parent))children.set(parent,[]);
    children.get(parent).push(id);
  }
  if(!tag.endsWith('/>') && !['link','meta','br'].includes(name))stack.push(id);
}
function tree(get,root){
  const list=[];
  function visit(el){
    if(el.hidden || el.tag==='dialog'&&!el.open || el.className==='spoken')return '';
    const item={el,control:el.tag==='button',name:el.id||el.dataset.ticket||el.tag};
    list.push(item);
    const text=[el.textContent,...(children.get(el.id)??[]).filter(()=>el.id).map(k=>visit(get(k))),
      ...el.children.filter(c=>c.tag).map(visit)].filter(Boolean).join(' ');
    return item.label=text || (el.id==='settings'?el.getAttribute('aria-label'):'');
  }
  visit(get(root));return list;
}
const reject=(fn,pattern)=>assert.throws(fn,pattern);
// Important declarations in the first layer win over all unlayered
// declarations. Reject gradients, opacity, missing paint or unmodelled
// selectors instead of silently sampling the colour below a gradient.
function paint(source){
  const from=source.indexOf('@layer controls {');
  assert.ok(from>=0 && source.indexOf('@layer')===from,'missing control layer');
  const rules=[];
  for(const [,selector,body] of source.slice(from+17,source.indexOf('\n}',from)).matchAll(/([^{}]+)\{([^}]+)\}/g)){
    const attrs={};
    for(const [,k,v] of body.matchAll(/([\w-]+):([^;!]+)\s*!important/g))attrs[k]=v.trim();
    for(const k of selector.trim().split(','))rules.push([k,attrs]);
  }
  const palette=sel=>Object.assign({},...rules.filter(([key])=>sel.includes(key)).map(([,a])=>a));
  let minimum=Infinity;
  const verify=(name,sel,parent)=>{
    const a=palette(sel),fg=a.color==='inherit'?parent?.color:a.color,bg=a.background==='none'?parent?.background:a.background;
    assert.match(fg??'',/^#[a-f\d]{6}$/i,name+' text');
    assert.match(bg??'',/^#[a-f\d]{6}$/i,name+' fill');
    const ratio=contrast(fg,bg);
    minimum=Math.min(minimum,ratio);
    assert.ok(ratio>=4.5,name+' contrast '+ratio.toFixed(2));
    return {color:fg,background:bg};
  };
  const get=environment();
  let total=0;
  for(const id of ids){
    const el=get(id);
    if(el.tag==='button'){
      for(const primary of [true,false])for(const state of ['enabled','hover','active','disabled']){
        el.classList.toggle('primary',primary);el.disabled=state==='disabled';
        const matches=['button'];
        if(el.classList.contains('primary'))matches.push('button.primary');
        if(el.disabled)matches.push('button:disabled');
        if(['hover','active'].includes(state))matches.push('button:enabled:hover');
        if(state==='active')matches.push('button:enabled:active',...(primary?['button.primary:enabled:active']:[]));
        const a=palette(matches);
        assert.equal(a.opacity,'1');assert.equal(a.filter,'none');
        if(el.disabled)assert.equal(a['box-shadow'],'none');
        const c=verify(id+' '+state,matches);
        for(const child of ['span','b','em','div','small','strong'])verify(id+' '+child,['button '+child],c);
        total++;
      }
    }
    if(el.classList.contains('sheetTitle')){
      const c=verify(id,['.sheetTitle']);
      for(const k of children.get(id)??[])if(get(k).tag!=='canvas')verify(k,['.sheetTitle '+get(k).tag],c);
    }
  }
  verify('book',['#book article']);verify('Skills',['#book [data-group]::before']);
  console.log('PASS',total,'button states, nested text and titles, minimum',minimum.toFixed(2));
}
paint(css);
reject(()=>paint(css.replace('#351424 !important','#ffe8ae !important')),/contrast/);
reject(()=>paint(css.replace('background:#421b2b !important','background:#ffe8b5 !important')),/contrast/);
function words(w){
  for(const [verb,keys] of [['Tell it again','again repeat showMove telling actAgain retake'],['No star this time','noBand'],
    ['Close','close closeBit closePay back'],['‹ Theatre','backStage leave homeNow goHome']])
    for(const key of keys.split(' '))assert.equal(w[key],verb,key+' inconsistent verb');
  assert.doesNotMatch(read('text.js'),/\b(?:again|retry|practice|back):\s*['"](?:Back|Retry|Resume|Go back|Try again)['"]/);
}
words(W);
assert.equal(W.stars(1),'+1 brass star');
assert.equal(W.forecast('Now',5,0,W.prizes.open),'Now\n+5 records');
for(const id of ['back','retake','goHome'])reject(()=>words({...W,[id]:'Again'}),/inconsistent verb/);

const rect=(x,y,w,h)=>({left:x,right:x+w,top:y,bottom:y+h});
const faults=(b,entries)=>assert.deepEqual(boxFaults(b,entries),[]);
const testBox={name:'Buy',control:true,label:'Buy',box:rect(0,0,55,44)};
for(const [extra,pattern] of [[{label:''},/blank/],[{box:rect(0,15,55,44)},/clipped/],[{},/overlaps/]])
  reject(()=>faults(rect(0,0,56,44),[testBox,{...testBox,...extra}]),pattern);
function grid(source){
  const grid=source.slice(source.indexOf('/* A sheet has three tracks'));
  assert.match(grid,/grid-template-rows:auto minmax\(0,1fr\) auto/);
  const scroll=grid.match(/#theatre #contents,[^{]*\{([^}]+)\}/)?.[1]??'';
  assert.match(scroll,/overflow-y:auto/);assert.match(scroll,/min-height:0/);
  const footer=grid.match(/#theatre #roomFoot,[^{]*\{([^}]+)\}/)[1];
  assert.match(footer,/justify-content:flex-end/);
  return {gap:+footer.match(/gap:(\d+)px/)[1],pad:+footer.match(/padding:(\d+)px/)[1],
    body:+scroll.match(/padding:(\d+)px/)[1],min:+source.match(/min-height:(\d+)px !important/)[1]};
}
const spec=grid(css);
reject(()=>grid(css.replace('overflow-y:auto;overflow-x:hidden;\n  overscroll-behavior','overflow-y:hidden;overflow-x:hidden;\n  overscroll-behavior')),/overflow-y:auto/);
let layouts=0;
// A conservative wrap estimate for the three tracks. Flow children can
// extend below the fold, provided they fit the scroll extent. Real DOM
// rectangles are tested separately by sheetFaults in the screenshot walk.
function measure(p,name,w,h){
  const {get}=p,[title,body,foot]=sheets[name],{pad,gap,min}=spec;
  const group=ids=>ids.split(' ').flatMap(k=>k?tree(get,k):[]);
  const head=group(title),contents=group(body),actions=group(foot).filter(i=>i.control);
  assert.ok(contents.length && actions.length,name+' missing rows');
  if(name!=='card')assert.ok(head[0]?.label.trim() && actions.at(-1).label===W.close,name+' title or Close');
  const width=Math.min(w-14,508),height=name==='card'?Math.floor(.52*h)-16:
    name==='rooms' && ['bench','audition'].includes(get('house').dataset.room)?parseFloat(get('rooms').style['--floor-h'])-2:
    Math.min(h-68,name==='rooms' && get('house').dataset.room!=='ticket'?398:name==='pocket'?463:758);
  const lines=(x,width)=>x.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length*8/width)),0);
  const cap=head.length?Math.max(61,18+20*lines(head[0].label,width-78)):0;
  const space=width-2*pad, count=actions.length-1, col=(space-78-gap*count)/Math.max(1,count);
  const buttons=actions.map(({label})=>Math.max(min,12+17*lines(label,name==='card'?space-18:Math.max(34,col-16))));
  const row=name==='card'?buttons.reduce((a,b)=>a+b,0)+gap*count:Math.max(...buttons);
  const y=height-row-2*pad;
  assert.ok(y>=cap+44,name+' body covered by footer '+[w,h,y,cap]);
  const frame=rect(0,0,width,height);
  faults(frame,[{name:title,box:rect(0,0,width,cap)},{name:body,box:rect(0,cap,width,y-cap)},{name:foot,box:rect(0,y,width,height-y)}]);
  let cursor=y+pad;
  faults(rect(0,y,width,height-y),actions.map((item,i)=>{
    const box=name==='card'?rect(pad,cursor,space,buttons[i]):rect(pad+(i===count?space-78:i*(col+gap)),cursor,i===count?78:col,row);
    if(name==='card')cursor+=buttons[i]+gap;
    return {...item,box};
  }));
  const inner=width-2*spec.body;
  let top=spec.body;
  const boxes=contents.slice(1).map(item=>{
    const size=Math.max(item.control?min:0,18*lines(item.label,inner-18)+14);
    const box=rect(spec.body,top,inner,size);top+=size+gap;
    return {...item,box};
  });
  faults(rect(0,0,width,Math.max(y-cap,top+spec.body)),boxes);
  layouts++;
}

const wallet=s=>[s.applause,s.bookings,s.apprentices,s.jobs.map(j=>j.rehearsal.record),s.echoes];
const unchanged=(before,s,id)=>assert.deepEqual(wallet(s),before,id+' first press changed funds');
const matchRate=(name,x,y)=>assert.ok(Math.abs(x-y)<=.03*y,name+' '+x+' vs '+y);
const price=(pill,heading)=>assert.equal(heading.split(' · then ')[0].split(' · ').at(-1),pill+(pill==='1'?' echo':' echoes'),'price mismatch');
function credit(p,from){
  const delta=Math.floor(p.state().run.company.echoes)-Math.floor(from);
  const el=p.get('earlyReturn');
  assert.ok(!el.hidden && el.textContent.includes('+'+delta.toLocaleString('en')+' echoes'),'wrong welcome credit '+delta+' '+el.textContent);
}
const clock=Date.now,old=oldSave(),at=old.at;
Date.now=()=>at;
const load=async(data,w=414,h=725)=>{
  const p=await page(w,h,data instanceof Map?new Map(data):JSON.stringify(data));
  through(p);p.idle();
  return p;
};
const initial=await load(old);
const migrated=initial.state();
assert.equal(migrated.run.company.completed,3);
assert.ok(migrated.run.company.paused.wicks);
assert.deepEqual(migrated.run.company.orders,{});
const base=structuredClone(migrated),company=base.run.company;
company.echoes=895000;
company.applause=company.bookings=2;
company.jobs[0].rehearsal.points=30000;
assert.equal((await load(base)).state().run.company.echoes,company.echoes);
const resetIds=['encore','tour','school','open'];
for(const target of resetIds){
  const s=structuredClone(company),gear={...s.gear},q=resetQuote(s,target,1);
  matchRate('Now',q.before,view(s).perSecond);
  assert.equal(q.recommended,q.sameProps>q.before);
  assert.ok(act(s,{type:target,job:1,venue:'loft',specialty:1}));
  matchRate('Dip',q.after,view(s).perSecond);
  // Supply the same rig at the same skill. Settle shows through actual
  // production receipts without advancing the independent learning clock.
  for(let n=0;s.rebuild && n<20;n++)assert.ok(act(s,{type:'production',job:1,seconds:60,banked:12,streak:3}));
  assert.ok(!s.rebuild);
  s.echoes=1e9;
  for(const [item,level] of Object.entries(gear))
    for(let n=s.gear[item];n<level;n++)assert.ok(act(s,{type:'buy',item}));
  matchRate('After',q.sameProps,view(s).perSecond);
  console.log('PASS',target,'Now, Dip, After',...[q.before,q.after,q.sameProps].map(n=>n.toFixed(3)));
}
reject(()=>matchRate('After',65.814,82.423),/After/);
reject(()=>price('50.4K','Light 9 · 50,389 echoes'),/price mismatch/);
reject(()=>unchanged(wallet(company),{...company,echoes:0},'Bow'),/first press/);
const armed=structuredClone(old);
armed.run.company.paused.wicks=false;
armed.run.company.orders.encore={when:'gain',value:1};
Date.now=()=>at+2*awayLimit*1000;
const away=await load(armed);
credit(away,armed.run.company.echoes);
assert.match(away.get('earlyReturn').textContent,/24 hours/);
reject(()=>credit(away,armed.run.company.echoes+1),/wrong welcome/);
assert.equal(away.state().run.company.encores,armed.run.company.encores);
assert.deepEqual(away.state().run.company.gear,armed.run.company.gear);
Date.now=()=>at;
let freshResult;
const home=await freshHouse(p=>{
  if(!p.get('pocket').hidden && !p.get('lightWick').hidden && !freshResult)freshResult=new Map(p.store);
});
assert.ok(freshResult);
const fresh=new Map(home.store);
const sizes=[[320,568],[390,844],[414,725]];
const shops=['wicks','cloth','seats'];
for(const [w,h] of sizes){
  let p=await load(freshResult,w,h);
  measure(p,'card',w,h);
  p.click('lightWick');measure(p,'pocket',w,h);
  for(const id of ['troupe','spools','nell','brass','classroom','curtain','settings',...shops,...resetIds]){
    p=await load(base,w,h);
    const get=p.get,pill=get(['wickPrice','clothPrice','seatPrice'][shops.indexOf(id)])?.textContent;
    p.click(id);
    if(id==='settings'){
      measure(p,'sheet',w,h);p.click('history');measure(p,'sheet',w,h);
    }else if(shops.includes(id)){
      price(pill,get('propPrice').textContent);assert.match(get('propPrice').textContent,/ · then [0-9]/);measure(p,'pocket',w,h);
    }else{
      measure(p,'rooms',w,h);
      if(id==='troupe'){
        p.click('moon');assert.ok(!get('backstage').hidden);assert.match(get('roomName').textContent,/Moon/);
      }
      if(id==='spools'&&!get('tape').hidden){p.click('tape');measure(p,'rooms',w,h);}
      if(!resetIds.includes(id))continue;
      const q=resetQuote(company,id,1);
      assert.equal(get('worth').hidden,q.recommended);
      assert.equal(get(id==='tour'?'loft':'reset').classList.contains('primary'),q.recommended);
      const [,now,dip,after]=get('trade').dataset.stamp.split('/');
      assert.deepEqual([+now,+dip,+after],[q.before,q.after,q.sameProps]);
      p.click('numbers');measure(p,'rooms',w,h);
      if(!get('planOrder').hidden&&!get('planOrder').disabled){p.click('planOrder');measure(p,'rooms',w,h);}
      p.click(id==='tour'?'loft':'reset');
      assert.ok(get('returnChart').open);
      measure(p,'returnChart',w,h);
    }
  }
  for(const id of ['tour','school']){
    p=await load(migrated,w,h);p.click(id);
    const get=p.get;
    assert.ok(get('reset').disabled && get('reset').textContent && get('loft').hidden && get('square').hidden);
    assert.doesNotMatch(get('quote').textContent,/\+|×/);
    measure(p,'rooms',w,h);
  }
}
console.log('PASS',layouts,'sheet models, 3 sizes, disabled reasons, prices, blocked tickets and capped welcome');
let tested=0;
const targets=p=>tree(p.get,'theatre').filter(b=>b.control&&!b.el.disabled);
for(const [name,data] of [['title',null],['result',freshResult],['fresh',fresh],['legacy',armed],['funded',base]]){
  const p=await load(data);
  const list=targets(p);
  if(name==='fresh'||name==='legacy'||name==='funded'){
    assert.ok(!p.get('house').hidden);
    assert.ok(tree(p.get,'places').filter(b=>b.control).length<=6);
  }
  if(name==='result')assert.ok(list.some(b=>b.name==='lightWick'));
  for(const [i,{name:id}] of list.entries()){
    const page=await load(data);
    const start=page.state()?.run.company;
    globalThis.confirm=()=>false;
    const button=targets(page)[i];
    assert.equal(button.name,id);
    assert.ok(button.label?.trim(),name+' blank '+id);
    button.el.click();page.idle();
    if(start)unchanged(wallet(start),page.state().run.company,name+' '+id);
    tested++;
  }
  if(!p.get('curtain').hidden && !p.get('house').hidden){
    for(const id of resetIds){
      const page=await load(data),start=wallet(page.state().run.company);
      page.press('curtain');
      const row=page.get('curtains').children.find(b=>b.dataset.ticket===id);
      if(!row)continue;
      row.click();page.idle();
      unchanged(start,page.state().run.company,id);
      tested++;
    }
  }
}
// A paid licence may survive migration. Only choosing it again can run
// the buyer or the repeat. Cross the next beat and read the actual receipt.
for(const target of ['encore','wicks']){
  const v14=structuredClone(migrated);
  const s=v14.run.company;
  s.version='0.14.0';s.pulse=BEAT-.1;s.echoes=895000;
  s.orders.encore={when:'gain',value:1};
  s.paused.wicks=false;
  const idle=await load(v14);idle.frames(15);
  document.fire('visibilitychange');
  assert.equal(idle.get('returnChart').open,false);
  assert.ok(idle.state().run.company.paused.wicks);
  assert.deepEqual(idle.state().run.company.orders,{});
  const manual=await load(v14);
  manual.click(target);
  if(target==='encore'){
    manual.click('planOrder');
    unchanged(wallet(s),manual.state().run.company,'repeat preview');
    assert.deepEqual(manual.state().run.company.orders,{});
    manual.click('gain1');
    assert.equal(manual.state().run.company.orders.encore.value,1);
  }else{
    manual.click('auto');
    assert.equal(manual.state().run.company.paused.wicks,false);
  }
  const p=await load(manual.state());
  p.frames(15);
  const message=[p.get('sale').hidden?'':p.get('sale').textContent,
    ...p.get('summaryBody').children.map(c=>c.textContent)].join(' ');
  assert.match(message,target==='encore'?/Auto bow · \+3/:/Auto bought Light 11/);
  if(target==='encore'){
    assert.ok(p.get('returnChart').open);
    for(const phrase of ['Now','Right after','After buying back','by playing','by waiting'])assert.ok(message.includes(phrase),message);
  }
}
const instant=await load(new Map([...freshResult,['fox:set:buying','quickBuy']]));
const before=instant.state().run.company.echoes;
instant.click('lightWick');
assert.equal(instant.state().run.company.echoes,before-1);
console.log('PASS v0.14 licences paused, v0.15 confirmation survives reload, Auto bow, Auto bought Light 11, first Light in one-press mode');
Date.now=clock;
console.log('PASS',tested,'first presses, migration, one close, one back and one retry verb');
