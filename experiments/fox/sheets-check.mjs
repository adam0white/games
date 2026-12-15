// Traverse the installed page, including generated ticket rows. No layout
// engine here. shots.mjs checks the browser's actual paint and hit boxes.
import assert from 'node:assert/strict';
import {page,tree,through} from './harness.mjs';
import {freshHouse,oldSave} from './fixtures.mjs';
import {act,step,offline,rate,view,awayLimit,WATCH_TOUR,scriptQuality,restore,enrol} from './sim.js';
import {words as W} from './text.js';

import {create as moon,unpack as readMoon} from './jobs/moon/rules.js';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';

const clock=Date.now,old=oldSave();
let now=old.at;
Date.now=()=>now;
async function load(data,w=414,h=774){
  const p=await page(w,h,JSON.stringify(data));
  return p;
}
const company=p=>p.state().run.company;
const hit=(p,id)=>{p.press(id);p.idle();};
const visible=(p,id)=>!p.get(id).hidden;
const controls=(p,id)=>tree(p.get,id).filter(r=>r.control);
const checked=new Set();
function unique(p,root,label){
  const seen=new Map(),errors=[];
  function add(key,where){
    if(seen.has(key)) errors.push(key+' ('+seen.get(key)+' + '+where+')');
    else seen.set(key,where);
  }
  // Read each node's own text once. The harness tree excludes hidden
  // ancestors, closed dialogs and spoken-only labels. Include CSS headings.
  const list=tree(p.get,root);
  assert.ok(list.length,'missing '+label);

  if(root==='card'){
    assert.ok(!visible(p,'house'));
    assert.ok(controls(p,'cardFoot').filter(x=>x.name!=='homeNow').length<=2,'extra result action');
  }
  let setting;
  for(const {el,name} of list){
    if(el.dataset.setting)setting=el.dataset.setting;
    for(const raw of [el.textContent,el.dataset.group,el.dataset.gain,...(el.ink??[])]){
      if(!raw)continue;
      const text=raw.normalize('NFKC').replaceAll('−','-').replace(/[^\S\n]+/g,' ');
      const units=/(-?\d[\d,]*(?:\.\d+)?)([KMBT])?\s*(?:more\s+)?(of 100|(?:echo(?:es)?\s*)?(?:\/(?:min|s)|a (?:second|minute)|per (?:second|minute|telling))|echo(?:es)?|applause|bookings?|(?:brass )?stars?|★|records?|helpers?|pupils?|new (?:hands?|players?)|points?|levels?|tickets?|listeners?|tellings?|plays?|s|seconds?|min|minutes?|hours?|h|%)(?!\w)/giu;
      for(const [,digits,scale,unit] of text.matchAll(units)){
        const n=Number(digits.replaceAll(',',''))*({K:1e3,M:1e6,B:1e9,T:1e12}[scale?.toUpperCase()]??1);
        const u=unit.toLowerCase().replace(/^echo(?:es)?\s*(?=\/|a |per )/,'')
          .replace(/^(?:a |per )/,'/').replace(/^\/second$/,'/s').replace(/^\/minute$/,'/min')
          .replace(/^seconds?$/,'s').replace(/^minutes?$/,'min').replace(/^h$/,'hour').replace(/^(?:★|brass stars?)$/,'star')
          .replace(/^echoes$/,'echo').replace(/(booking|star|record|helper|pupil|point|level|ticket|listener|telling|play|hour)s$/,'$1');
        // Equal multipliers refer to different bases. Still reject a
        // duplicated figure within the same assignment or venue.
        add((name==='receipt' && /Already counted/.test(text)?'earned during play ':'')+(el.dataset.post?el.dataset.post+' ':'')+n+' '+u,name);
      }
      for(const part of text.split(/\n|[.!?]+(?=\s|$)/u)){
        const sentence=part.toLowerCase().replace(/['’]/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim();
        // On and Off answer different settings. Count each in its row.
        const prefix=el.dataset.post?el.dataset.post+' ':el.dataset.value && /^(on|off)$/.test(sentence)?setting+' ':'';
        if(sentence && /\p{L}/u.test(sentence))add('“'+prefix+sentence+'”',name);
      }
    }
  }
  assert.ok(!errors.length,label+' repeats '+errors.join(', '));
  checked.add(label);
}

function arrival(p){
  let presses=0;
  if(p.get('returnChart').open){hit(p,'closeChart');presses++;}
  p.frames(24);
  assert.ok(!p.get('drawer').open && !p.get('returnChart').open && !p.get('sheet').open);
  assert.ok(visible(p,'house') && visible(p,'playNext') && !p.get('playNext').disabled);
  p.goPage('stage');hit(p,'wallet');
  assert.equal(p.get('house').dataset.room,'library');
  hit(p,'close');
  return presses;
}
function leave(p,seconds) {
  document.hidden=true;document.fire('visibilitychange');
  now+=seconds*1000;
  document.hidden=false;document.fire('visibilitychange');p.idle();
}
const a=await load(old),base=a.state();
assert.equal(base.run.company.completed,3);
assert.equal(a.get('house').dataset.room,'');
assert.ok(!visible(a,'earlyReturn'),'a performance settlement is not an absence');
const migrated=arrival(a);
for(const gap of [0,1200,1800,7200]){
  now=old.at+gap*1000;
  const q=await load(old);
  const expected=offline(structuredClone(base.run.company),gap);
  const delta=Math.floor(expected.echoes)-Math.floor(base.run.company.echoes);
  assert.equal(company(q).echoes,expected.echoes);
  assert.equal(q.get('earlyReturn').dataset.credit,gap?String(delta):'');
  if(gap)unique(q,'earlyReturn','welcome '+gap);
  if(gap)assert.equal(q.get('earlyReturn').textContent,W.creditedAway(delta,Math.min(gap/60,30)));
}
now=old.at;
// Returning with cash saved before the update can cost more than the
// whole night's income. Reconcile the report against the two balances.
{
  const prior=structuredClone(base),s=prior.run.company;
  s.version='0.37.0';s.echoes=12000000;
  for(const k of Object.keys(s.gear)){s.auto[k]=true;s.paused[k]=false;}
  prior.at=now-28*60000;
  const p=await load(prior,320,568),after=company(p);
  const earned=after.lifetime-s.lifetime,spent=s.echoes+earned-after.echoes;
  const levels=Object.keys(s.gear).reduce((sum,k)=>sum+after.gear[k]-s.gear[k],0);
  assert.ok(spent>earned && earned>0 && levels>1);
  const line='While you were away, 28 minutes: +'+W.whole(Math.floor(earned))+
    ' echoes earned · Auto bought '+levels+' prop levels for '+W.whole(spent);
  assert.equal(p.get('earlyReturn').textContent,line);
  assert.equal(p.state().run.lastWatch,line);
  assert.equal(+p.get('earlyReturn').dataset.credit,Math.floor(earned));
  console.log('PASS',line);
}
const armed=structuredClone(base);
armed.run.company.paused.wicks=false;
armed.run.company.orders.encore={when:'gain',value:1};
const session=await load(armed);
session.goPage('stage');
assert.ok(visible(session,'wicks'));
const start=company(session);
leave(session,35*60);
const paid=company(session);
assert.ok(Math.abs(paid.work-start.work-1800)<1e-6);
assert.equal(paid.completed,start.completed);
assert.ok(!session.get('drawer').open);
assert.match(session.get('earlyReturn').textContent,/30 minutes/);
const resumed=arrival(session);
console.log('PASS 414×774 dismissals · migrated',migrated,'· after 35 minutes',resumed);
now=old.at;
const reload=structuredClone(base);
reload.run.company.version='0.17.0';
reload.at-=8*3600000;
const capped=await load(reload);
assert.ok(Math.abs(company(capped).work-base.run.company.work-1800)<1e-6);
const again=await load(capped.state());
assert.equal(company(again).work,company(capped).work);
assert.equal(again.get('earlyReturn').dataset.credit,'');
// A tab restored in the background must not cash one absence twice.
const background=await page(414,774,JSON.stringify(reload),'',true);
now+=35*60000;
document.hidden=false;document.fire('visibilitychange');
assert.ok(Math.abs(company(background).work-base.run.company.work-1800)<1e-6);
now=old.at;
assert.equal(WATCH_TOUR,1);
const home=await freshHouse(p=>unique(p,'card','telling '+p.state().run.rounds)),fresh=home.state(),s=fresh.run.company;
function closed(stage) {
  assert.equal(awayLimit(s),0,stage);
  const before=structuredClone(s);
  offline(s,8*3600,assert.fail,assert.fail);
  assert.deepEqual(s,before,stage);
}
step(s,300-s.work);closed('minute five');
for(const seconds of [0,299,300,301]){
  const back=await load({...fresh,at:now-seconds*1000});
  assert.equal(company(back).lifetime,s.lifetime);
  assert.equal(visible(back,'earlyReturn'),seconds>=300);
  if(seconds>=300)assert.equal(back.get('earlyReturn').textContent,W.leaving);
}
const silent=await load({...fresh,at:now-8*3600000});
assert.equal(company(silent).lifetime,s.lifetime);
assert.ok(!silent.get('earlyReturn').dataset.credit);
leave(silent,8*3600);
assert.equal(company(silent).lifetime,s.lifetime);
assert.ok(!silent.get('earlyReturn').dataset.credit);
now=old.at;
while(!view(s).forecasts.encore.canReset && s.work<20000)step(s,30);
assert.ok(act(s,{type:'encore'}));
closed('first bow');
const bird=base.run.company.jobs[1].takes[0];
assert.ok(act(s,{job:2,parts:bird.parts,style:bird.style}));enrol(s.jobs[1]);
assert.ok(act(s,{type:'reveal',job:2}));
while(!view(s).forecasts.tour.canReset && s.work<100000)step(s,60);
assert.ok(view(s).forecasts.tour.canReset);
closed('qualified for the first tour');
// Reuse the real Bird recording to open this exact pre-tour state in the host.
const ticket=structuredClone(fresh);
ticket.run.roles[2]=base.run.roles[2];
ticket.run.copied.push(2);
for(const k of ['forecast','encore','tourChoice','tour','bird'])
  if(!ticket.run.unlocked.includes(k))ticket.run.unlocked.push(k);
const performance=await load({...ticket,at:now-8*3600000});
assert.equal(company(performance).lifetime,s.lifetime);
assert.ok(!performance.get('earlyReturn').dataset.credit);

performance.click('tour');
assert.match(performance.get('termstour').textContent,/Leave.*keep/);
assert.ok(!performance.get('ratestour').hidden);
assert.ok(visible(performance,'square') && visible(performance,'loft'));
performance.hold('loft');
for(let i=0;i<900 && !performance.get('returnChart').open;i++){performance.frame();performance.skipScene();}
assert.equal(company(performance).tours,1);
assert.equal(performance.get('cameBack').textContent,W.frame.resultTitles.tour);
assert.ok(performance.get('returnChart').open);
unique(performance,'returnChart','watchman');
assert.match(tree(performance.get,'returnChart')[0].label,/Booking|Tour/i);
hit(performance,'closeChart');
assert.equal(awayLimit(company(performance)),1800);
assert.ok(act(s,{type:'tour',venue:'loft'}));
assert.equal(awayLimit(s),1800);
const expected=step(structuredClone(s),1800);
offline(s,8*3600);assert.deepEqual(s,expected);
assert.equal(s.completed,2);
assert.ok(!view(s).forecasts.school.canReset);
assert.ok(act(s,{type:'buy',item:'wicks'}));
assert.equal(awayLimit(restore(structuredClone(s))),3600);
console.log('PASS 8 h closed · minute five, first bow, ticket ready 0 s · toured 1800 s · bought Light 3600 s');

// Reproduce the high score with a small leftward miss on the phone.
const result=await page(414,774);
hit(result,'begin');through(result);
const set=moon({mode:'take',seed:12,set:result.state().run.set}).view().set;
let x=207;
result.event('down',x);
for(let t=1;t<=set.third;t++){
  if(result.get('stage').dataset.wait)result.event('down',x);
  x=207+(windowAt(set,t)-wind(set,t))*radius(414,774);
  result.event('move',x);
  result.frame();
}
result.event('up',207);result.frames(82);through(result);
const hand=readMoon(result.state().scene.top);
assert.equal(hand.score,93);
assert.ok(hand.outside && hand.path.at(-1)[3]<0);
assert.equal(result.get('kind').textContent,W.guidedDone);
assert.equal(result.get('payout').textContent,W.guided);
for(const id of ['verdict','advice','scores','high'])assert.ok(!visible(result,id));
unique(result,'card','opening result');
console.log('PASS guided leftward miss remains ungraded on screen');
console.log('PASS',checked.size,'distinct views · no repeated amounts or sentences');
Date.now=clock;
