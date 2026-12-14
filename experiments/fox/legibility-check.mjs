import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {page,through} from './harness.mjs';
import {oldSave} from './fixtures.mjs';
import {boxFaults,firstScreenFaults,contrast} from './layout.js';
import {words as W} from './text.js';
import {act,resetQuote,view,awayLimit} from './sim.js';
import {BEAT} from './econ.js';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const css=read('style.css');
const reject=(fn,pattern)=>assert.throws(fn,pattern);
// Both gradient stops must work. Check the named surfaces under each
// enabled, muted, disabled and highlighted foreground in the new frame.
function paint(source){
  const color=k=>source.match(new RegExp('--'+k+':(#[0-9a-f]{6})'))[1];
  const pair=(a,b)=>assert.ok(contrast(a,b)>=4.5,'contrast '+a+' over '+b);
  const frame=source.split('@layer controlsFrame {').at(-1);
  const normal=color(frame.match(/--fg,var\(--(\w+)\)/)[1]);
  const disabled=color(source.match(/button:disabled[^{}]*\{[^}]*color:var\(--(\w+)\)/)[1]);
  for(const bg of ['wine','panel','plum']){
    for(const fg of [normal,disabled,...['vellum','muted','gold','mint'].map(color)])pair(fg,color(bg));
  }
  const [,text,a,b]=frame.match(/color:(#[a-f0-9]{6})!important;background:linear-gradient\((#[a-f0-9]{6}),(#[a-f0-9]{6})\)/);
  pair(text,a);pair(text,b);
  const [,ready]=frame.match(/status\[data-worth=yes\]\{color:var\(--(\w+)\)\}/);
  const [,bg]=frame.match(/\.sheet\{[^}]*background:var\(--(\w+)\)/);
  pair(color(ready),color(bg));
}
paint(css);
reject(()=>paint(css.replace('color:#341a0e!important','color:#eab452!important')),/contrast/);
reject(()=>paint(css.replace('--panel:#45212f','--panel:#f7e8d2')),/contrast/);
function words(w){
  for(const [verb,keys] of [['Tell it again','again repeat showMove telling actAgain retake'],['Below bronze','noBand'],
    ['Close','close closeBit closePay back'],['‹ Theatre','backStage leave homeNow goHome']])
    for(const key of keys.split(' '))assert.equal(w[key],verb,key+' inconsistent verb');
  assert.doesNotMatch(read('text.js'),/\b(?:again|retry|practice|back):\s*['"](?:Back|Retry|Resume|Go back|Try again)['"]/);
}
words(W);
assert.equal(W.stars(1),'+1 star');
assert.equal(W.forecast('Now',5,0,W.prizes.open),'Now\n+5 records');
for(const id of ['back','retake','goHome'])reject(()=>words({...W,[id]:'Again'}),/inconsistent verb/);

const rect=(x,y,w,h)=>({left:x,right:x+w,top:y,bottom:y+h});
const faults=(b,entries)=>assert.deepEqual(boxFaults(b,entries),[]);
const venue={name:'loft canvas',box:rect(18,435,30,30)};
faults(rect(12,426,145,70),[venue]);
reject(()=>faults(rect(12,426,145,70),[{...venue,box:rect(8,166,30,30)}]),/loft canvas clipped/);
const testBox={name:'Buy',control:true,label:'Buy',box:rect(0,0,55,44)};
for(const [extra,pattern] of [[{label:''},/blank/],[{box:rect(0,15,55,44)},/clipped/],[{},/overlaps/]])
  reject(()=>faults(rect(0,0,56,44),[testBox,{...testBox,...extra}]),pattern);
for(const [w,h] of [[320,568],[414,725]]){
  const pane=rect(6,110,w-12,h-180);
  const item={name:'decision',box:rect(14,120,w-28,h-190)};
  assert.deepEqual(firstScreenFaults(pane,[item]),[]);
  const below={...item,box:rect(14,120,w-28,h-185)};
  faults({...pane,bottom:h+140},[below]);
  assert.deepEqual(firstScreenFaults(pane,[below]),['first screen decision clipped']);
  assert.deepEqual(firstScreenFaults(pane,[]),['missing decision']);
}
const wallet=s=>[s.applause,s.bookings,s.apprentices,s.jobs.map(j=>j.rehearsal.record),s.echoes];
const unchanged=(before,s,id)=>assert.deepEqual(wallet(s),before,id+' first press changed funds');
const matchRate=(name,x,y)=>assert.ok(Math.abs(x-y)<=.03*y,name+' '+x+' vs '+y);
const price=(pill,heading)=>assert.equal(heading.split(' · then ')[0].split(' · ').at(-1),pill,'price mismatch');
function credit(p,from){
  const delta=Math.floor(p.state().run.company.echoes)-Math.floor(from);
  const el=p.get('earlyReturn');
  assert.equal(+el.dataset.credit,delta,'wrong welcome credit');
  assert.ok(!el.hidden && el.textContent.includes('+'+W.whole(delta)+' echoes'),'wrong welcome credit '+delta+' '+el.textContent);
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
  assert.equal(q.recommended,target==='open'?view(s).jobs[0].rehearsal.forecast.recommended:q.sameProps>=1.15*q.before && q.rebuildSeconds!=null && q.rebuildSeconds<s[target].age);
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
Date.now=()=>at+2*awayLimit(armed.run.company)*1000;
const away=await load(armed);
credit(away,migrated.run.company.echoes);
assert.match(away.get('earlyReturn').textContent,/30 minutes/);
reject(()=>credit(away,migrated.run.company.echoes+1),/wrong welcome/);
assert.equal(away.state().run.company.encores,armed.run.company.encores);
assert.deepEqual(away.state().run.company.gear,armed.run.company.gear);
Date.now=()=>at;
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

  if(target==='wicks') {
    manual.click('auto');
    for(const k of ['wicks','cloth','seats'])assert.equal(manual.state().run.company.paused[k],false);
  } else {
    manual.click(target);
    unchanged(wallet(s),manual.state().run.company,'repeat preview');
    assert.deepEqual(manual.state().run.company.orders,{});
    manual.click('planOrder');
    assert.equal(manual.state().run.company.orders.encore.when,'peak');
  }
  const p=await load(manual.state());
  const r=p.state().run.company;
  if(target==='wicks'){
    assert.equal(r.paused.wicks,false);
    p.frames(600);
    const bought=p.state().run.company.gear;
    assert.equal(Object.keys(bought).reduce((n,k)=>n+bought[k]-s.gear[k],0),1);
  }else assert.equal(r.orders.encore.when,'peak');
}
Date.now=clock;
console.log('PASS frame colors, clipping faults, migrated licences paused until enabled, reload, first automatic purchase');
