// Traverse the installed page, including generated ticket rows. No layout
// engine here. shots.mjs checks the browser's actual paint and hit boxes.
import assert from 'node:assert/strict';
import {classicPage as page,tree,trace,through} from './harness.mjs';
import {freshHouse,oldSave,reviewSaves} from './fixtures.mjs';
import {act,step,offline,rate,view,awayLimit,WATCH_TOUR,scriptQuality,restore,enrol} from './sim.js';
import {words as W} from './text.js';

import {create as moon} from './jobs/moon/rules.js';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';

const clock=Date.now,old=oldSave();
let now=old.at;
Date.now=()=>now;
async function load(data,w=414,h=774){
  const p=await page(w,h,JSON.stringify(data));
  // A repaint replaces earlier ink, even during animation.
  const canvas=p.get('trade'),ctx=canvas.getContext('2d'),ink=[];
  canvas.getContext=()=>Object.assign(Object.create(ctx),{
    clearRect(...args){ink.length=0;ctx.clearRect(...args);},
    fillText(text,...args){ink.push(text);ctx.fillText(text,...args);}
  });
  canvas.ink=ink;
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
  if(root==='rooms' && visible(p,'bench'))list.push(...tree(p.get,'props'));
  if(root==='card'){
    assert.ok(!visible(p,'propOrders'));
    assert.ok(controls(p,'cardFoot').filter(x=>x.name!=='homeNow').length<=2,'extra result action');
  }
  if(!['sheet','returnChart'].includes(root)){
    for(const {el} of tree(p.get,'wallet').filter(r=>r.control)){
      const [balance,rate]=(el.textContent || el.children[0].textContent).split('\n');
      const word=el.dataset.word || W.coins[el.dataset.coin];
      list.push({el:{textContent:[word?balance+' '+word:balance,rate].filter(Boolean).join('\n'),dataset:{}},name:'wallet'});
    }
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
function checkSheet(p,root,label){
  unique(p,root,label);
  if(root!=='rooms' || !visible(p,'ticket'))return;
  const ink=p.get('trade').ink;
  assert.ok(ink.includes('Keep') && ink.includes('Leave') && visible(p,'trade'),label);
  if(!p.get('reset').disabled){
    const opening=p.get('reset').dataset.target==='open';
    const rates=p.get('rates').textContent;
    if(opening && !ink.includes('Now'))assert.equal(rates,W.recordHelpLine);
    else{
      for(const name of W.chart.slice(0,opening?2:3))assert.ok(ink.some(t=>t.includes(name)),name+' missing in '+label);
      assert.match(rates,/old rate|rate rises/i);
    }
    assert.ok(!ink.some(line=>/Same as now|<1/.test(line)));
  }
  if(label==='encore'){
    const bar=ink.find(t=>t.endsWith(' a second'));
    assert.ok(bar,bar);
    const rates=p.get('rates'),original=rates.textContent;
    rates.textContent='Now '+parseFloat(bar.replaceAll(",",""))+'/s.';
    assert.throws(()=>unique(p,root,label),/\/s \(trade \+ rates\)/);
    rates.textContent=original+'.  '+original.toUpperCase()+'!';
    assert.throws(()=>unique(p,root,label),/“old rate|“your rate rises/);
    rates.textContent=original;
    const wallet=p.get('wallet').children[0],balance=wallet.textContent;
    wallet.textContent+='\n+'+parseFloat(bar.replaceAll(",",""))+'/s';
    assert.throws(()=>unique(p,root,label),/\/s \(trade \+ wallet\)/);
    wallet.textContent=balance;
  }
}
function arrival(p) {
  let presses=0;
  for(;;){
    const id=p.get('returnChart').open?'closeChart':p.get('sheet').open?'back':
      visible(p,'paper')?(visible(p,'unfold')?'unfold':'spot'):
      visible(p,'inspection')?'resume':visible(p,'rooms')?(visible(p,'close')?'close':'dismiss'):
      null;
    if(id) {
      assert.ok(++presses<=1,'stacked arrival at '+id);
      hit(p,id);
    } else if(!presses) {
      p.frames(24);
      if(visible(p,'paper') || p.get('returnChart').open || visible(p,'rooms'))continue;
      break;
    } else break;
    p.frames(24);
  }
  assert.ok(visible(p,'house') && visible(p,'playNext') && !p.get('playNext').disabled);
  assert.ok(controls(p,'places').length<=4);
  hit(p,'nell');
  assert.equal(p.get('house').dataset.room,'company');
  hit(p,'dismiss');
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
  if(gap)assert.equal(q.get('earlyReturn').textContent,W.creditedAway('+'+W.whole(delta),Math.min(gap/60,30)));
}
now=old.at;
const armed=structuredClone(base);
armed.run.company.paused.wicks=false;
armed.run.company.orders.encore={when:'gain',value:1};
const session=await load(armed);
hit(session,'troupe');hit(session,'inspectLight');
assert.ok(visible(session,'propOrders'));
const start=company(session);
leave(session,35*60);
const paid=company(session);
assert.ok(Math.abs(paid.work-start.work-1800)<1e-6);
assert.equal(paid.completed,start.completed);
assert.ok(!visible(session,'rooms')&&!visible(session,'propOrders'));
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
const lines=trace(()=>performance.click('tour'));
unique(performance,'rooms','first tour');
assert.ok(visible(performance,'trade'));
const loftStamp=performance.get('trade').dataset.stamp;
const previous=company(performance).echoes;
hit(performance,'square');
const squareStamp=performance.get('trade').dataset.stamp;
assert.ok(Math.abs(+squareStamp.split('/')[2]/+loftStamp.split('/')[2]-1.2)<1e-9);
assert.equal(company(performance).echoes,previous);
for(const place of ['loft','square']){
  const button=performance.get(place);
  assert.equal(button.children.length,4);
  assert.match(button.children[3].textContent,/echoes per show$/);
  assert.equal(button.children[0].dataset.icon,place+'false');
  assert.equal(button.children[2].textContent,W.venues[place]);
}
hit(performance,'loft');
assert.equal(performance.get('trade').dataset.stamp,loftStamp);
assert.doesNotMatch(performance.get('rates').textContent,/waiting/i);
assert.doesNotMatch(lines.filter(([op])=>op==='fillText').map(x=>x[1]).join(' '),/waiting/i);
hit(performance,'loft');hit(performance,'reset');
assert.equal(performance.get('cameBack').textContent,W.watchTitle);
assert.ok(performance.get('returnChart').open);
unique(performance,'returnChart','watchman');
assert.match(tree(performance.get,'returnChart')[0].label,/30 minutes/);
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

const data=structuredClone(base),c=data.run.company;
Object.assign(c,{echoes:895000,applause:2,bookings:2});
c.jobs[0].rehearsal.points=30000;
const audited=new Set();
const footFor={rooms:'roomFoot',sheet:'prefFoot',returnChart:'summaryFoot'};
function audit(p,root,label) {
  const rows=tree(p.get,root);
  assert.ok(rows.length,'missing '+label);
  const foot=controls(p,footFor[root]).filter(r=>!r.el.disabled);
  assert.ok(!(foot.some(x=>x.name==='cancel') && foot.some(x=>x.name==='dismiss')),'Keep and Close both discard');
  assert.ok(foot.length && foot.length<=2,'pinned commands '+foot.map(x=>x.name));
  for(const {el,name} of rows){
    for(const line of [el.textContent,el.getAttribute('aria-label'),...el.ink??[]].filter(Boolean)){
      assert.doesNotMatch(line,/^(?:more|less|details)\s*$/i);
      assert.doesNotMatch(line,/undefined|NaN/);
    }
    const current=el.tag==='select'?el.children.find(o=>o.value===el.value)?.textContent:null;
    if(el.tag==='select')assert.ok(current && el.getAttribute('aria-label'),'missing selected threshold');
    for(const line of [el.textContent,current,...el.ink??[]].filter(Boolean)){
      for(const m of line.matchAll(/\d+(?:[.,]\d+)*(?:[KMBT]|e[+-]?\d+)?/g)){
        const before=line.slice(0,m.index),after=line.slice(m.index+m[0].length);
        const unit=/^\s*(?:of 100|(?:more )?(?:Sparks|echoes|echo|levels?|stars?|brass stars?|applause|bookings?|records?|helpers?|pupils?|new (?:hands?|players?)|listeners?|points?|s|hours?|min|minutes?|a second|a minute|times)\b|★|%)/i;
        const pair={helperGain:'helperLabel',playerGain:'playerLabel'}[name];
        assert.ok(name==='lessonNews' && before.endsWith('#') || name==='orderHelp' && /after 3 (classes|openings here) by hand · [0-3] of 3$/.test(line) || unit.test(after) || m[0]==='100' && /\d of $/.test(before) ||
          /(?:(?:Level|Best|Telling|Pupil|Target|Page) |(?:Light|Screen|Seats) ×)$/.test(before) || el.dataset.coin!=null || name==='bookPurpose' && /Page [0-9]+ of [0-9]+/.test(line) ||
          pair && rows.some(r=>r.name===pair && /echoes/.test(r.label)), 'bare number '+name+' '+line);
      }
    }
  }
  audited.add(label);
}
const destinations=['encore','tour','school','open','troupe','nell','spools','curtain','wicks','cloth','seats','settings','history'];
const owners=new Map();
for(const [width,height] of [[320,568],[414,725]])for(const id of destinations){
  const p=await load(data,width,height);
  if(id==='history'){hit(p,'settings');hit(p,'advanced');}
  const gear=['wicks','cloth','seats'].indexOf(id);
  if(gear>=0){p.click('troupe');p.click(['inspectLight','inspectScreen','inspectSeats'][gear]);}else p.click(id);
  const root=p.get('sheet').open?'sheet':'rooms';
  audit(p,root,id);
  checkSheet(p,root,id);
  const rows=tree(p.get,root);
  const requireId=name=>assert.ok(rows.some(r=>r.name===name),id+' missing '+name);
  if(id==='curtain'){
    for(const k of destinations.slice(0,4)){
      requireId(k);
      const b=p.get('curtains').children.find(el=>el.dataset.ticket===k);
      assert.ok(b.children[4].style['--fill'].endsWith('%') && b.children[3].textContent);
    }
    assert.doesNotMatch(rows[0].label,/tickets? ready/i);
  }
  if(id==='troupe'){
    for(const name of ['rigs','perform','trick','retake'])requireId(name);
    assert.match(rows[0].label,/Moon Best \d+ about [\d.]+/);
  }
  if(id==='nell')for(const name of ['helperScore','bestScore','stretch','pupils'])requireId(name);
  if(id==='spools')for(const name of ['usedCard','newCard','oldTellings'])requireId(name);
  if(['wicks','cloth','seats'].includes(id))for(const name of ['propArt','playerGain','helperGain','propPrice','shopPrice'])requireId(name);
  if(id==='settings')for(const name of ['advanced','choices','recording'])requireId(name);
  if(id==='history')requireId('bookPages');
  if(id!=='spools')assert.doesNotMatch(rows[0].label,/compare takes/i);
  // One control owns each command. Reset and buyer commands carry an
  // object argument. Navigation is common to all sheets.
  for(const {el,name} of rows.filter(r=>r.control && r.el.id)){
    if(['close','dismiss','shutShop','back','closeBook'].includes(name))continue;
    const key=['reset','auto','planOrder'].includes(name)?name+'/'+id:name;
    assert.equal(owners.get(key)??(gear>=0?'troupe':id),gear>=0?'troupe':id,'two entrances for '+key);
    owners.set(key,gear>=0?"troupe":id);
  }
  if(id==='settings' && visible(p,'audience')){
    hit(p,'advanced');hit(p,'audience');audit(p,'sheet','audience');unique(p,'sheet','audience');
  }
  if(id==='nell'){
    p.get('pupils').children[0].click();p.idle();
    audit(p,root,'placement');
    unique(p,root,'selected pupil');
    assert.equal(p.get(p.state().run.assignments[0]).dataset.selected,'yes');
    hit(p,'bird');
    p.click('nell');p.get('pupils').children[0].click();p.idle();
    assert.equal(p.get('bird').dataset.selected,'yes');
    unique(p,root,'pupil on Bird');
    assert.deepEqual(controls(p,'rigs').map(item=>item.el).filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.id),['bird']);
    hit(p,'dismiss');hit(p,'nell');
    assert.ok(p.get('pupils').children.every(b=>b.getAttribute('aria-pressed')==='false'));
  }
  if(id==='troupe'){
    const extra=document.createElement('button');extra.textContent='Another action';
    p.get('roomFoot').append(extra);
    assert.throws(()=>audit(p,root,id),/pinned commands/);
    extra.hidden=true;
    for(const label of ['More','Less','Details']){
      p.get('roomName').textContent=label;
      assert.throws(()=>audit(p,root,id),/not match/);
    }
    p.get('roomName').textContent='Moon 77';
    assert.throws(()=>audit(p,root,id),/bare number/);
  }
}
for(const id of ['encore','tour','school','open']){
  const waiting=structuredClone(data),s=waiting.run.company;
  if(id==='open')s.jobs[0].rehearsal.points=0;
  else s[id].gross=0;
  const p=await load(waiting);p.click(id);
  assert.ok(p.get('reset').disabled);
  audit(p,'rooms',id+' blocked');
  checkSheet(p,'rooms',id+' blocked');
  assert.equal(p.get('reset').textContent,W.confirm[id]);
  const need=id==='open'?'sparks':'required';
  assert.ok(visible(p,need) && p.get(need).textContent && visible(p,'route'));
  assert.ok(!p.get('route').disabled && visible(p,'close'));
  const before=company(p);
  p.get('reset').click();
  assert.equal(company(p).echoes,before.echoes);
  hit(p,'route');through(p);
  assert.equal(p.get('stage').dataset.scene,'play',id);
}
assert.equal(W.chartRate(253.79),'254 a second');
assert.equal(W.chartRate(10),'10 a second');
assert.equal(W.chartRate(3.45),'3.5 a second');
for(const [label,{save,ticket}] of Object.entries(await reviewSaves((p,name)=>unique(p,'card',name)))){
  const p=await load(save);
  through(p);
  if(label==='night-unlocked'){
    hit(p,'troupe');
    audit(p,'rooms','nine parts');
    assert.equal(controls(p,'rigs').length,9);
    hit(p,'dismiss');hit(p,'nell');
    assert.ok(p.get('pupils').children.length>10);
    audit(p,'rooms','late cast');
    unique(p,'rooms','late cast');
    p.get('pupils').children.at(-1).click();p.idle();
    audit(p,'rooms','last pupil');
    hit(p,'dismiss');
  }
  if(p.get('curtain').hidden)continue;
  p.click(ticket??'curtain');through(p);
  checkSheet(p,'rooms',label);
  if(ticket){
    assert.equal(p.get('reset').textContent,W.confirm[ticket]);
    assert.ok(!visible(p,'route'));
    if(ticket==='open'){
      assert.match(p.get('trade').getAttribute('aria-label'),/Leave · Keep prop levels and prices. · Echoes · Sparks · Keep/);
      assert.ok(visible(p,'rehearsalHelp'));
    }
    if(ticket==='tour')hit(p,'loft');
    hit(p,'reset');
    audit(p,'returnChart',label+' receipt');
    unique(p,'returnChart',label+' receipt');
  }
  if(label==='night-unlocked'){
    hit(p,'dismiss');p.click('settings');hit(p,'advanced');hit(p,'history');
    unique(p,'sheet','late book');
  }
}
for(const id of ['tour','encore']){
  const ready=structuredClone(data);
  ready.run.company.stars=99;
  ready.run.company.auto[id]=true;
  ready.run.company.orders[id]={when:'gain',value:23};
  const legacy={...structuredClone(ready.run.company),version:'0.19.0'};
  assert.deepEqual(restore(legacy),ready.run.company);
  const p=await load(ready);
  p.click(id);
  audit(p,'rooms',id+' scheduled');
  checkSheet(p,'rooms',id+' scheduled');
  assert.equal(p.get('planOrder').getAttribute('aria-checked'),'true');
  assert.equal(p.get('threshold').value,'23');
  hit(p,'planOrder');
  assert.ok(!company(p).orders[id]);
}
for(const w of [320,414]){
  const tied=structuredClone(data),r=tied.run,j=r.company.jobs[0],last=j.takes.at(-1);
  r.library[2]=structuredClone(r.library[last.id]);
  j.takes[1]={...structuredClone(last),id:2};
  const p=await load(tied,w,w===320?568:725);hit(p,'spools');
  assert.equal(p.get('cancel').textContent,W.close);
  assert.equal(p.get('newScore').textContent,W.tie);
  assert.equal(p.get('newRate').textContent,W.samePay);
  assert.ok(!p.get('newMark').textContent && !p.get('usedMark').textContent);
  assert.deepEqual(controls(p,'roomFoot').map(b=>b.name),['assign','cancel']);
  audit(p,'rooms','equal takes');unique(p,'rooms','equal takes');
  hit(p,'cancel');
  assert.equal(company(p).jobs[0].take.id,last.id);
  j.takes=[last];
  const single=await load(tied,w,w===320?568:725);hit(single,'spools');
  assert.ok(!visible(single,'audition') && visible(single,'roomPay'));
  audit(single,'rooms','one telling');unique(single,'rooms','one telling');
}
for(const give of [false,true]){
  const copy=structuredClone(data),j=copy.run.company.jobs[0];
  if(give)assert.ok(act(copy.run.company,{type:'assign',job:1,id:j.takes[0].id}));
  const p=await load(copy);
  hit(p,'nell');
  const helperScore=p.get('helperScore').textContent.match(/\d+ of 100/)[0];
  hit(p,'dismiss');
  const draw=trace(()=>hit(p,'spools'));
  assert.equal(parseInt(helperScore),Math.round(company(p).jobs[0].student.quality*100));
  assert.equal(parseInt(p.get('usedScore').textContent),Math.round(scriptQuality(1,j.take)*100));
  assert.ok(draw.filter(([op])=>op==='lineTo').length>=600);
  const text=id=>p.get(id).textContent;
  audit(p,'rooms','comparison');
  checkSheet(p,'rooms','comparison '+give);
  assert.equal(text('roomHelp'),W.nanCompare);
  assert.equal(text('usedName'),'Helper Nell uses this');
  assert.equal(text(give?'newMark':'usedMark'),'Better');
  assert.ok(visible(p,'assign') && visible(p,'cancel'));
  assert.equal(p.get('assign').classList.contains('primary'),give);
  assert.ok(!visible(p,'dismiss'));
  if(give)assert.equal(text('newName'),'Your new one');
  const best=j.takes.toSorted((a,b)=>scriptQuality(1,b)-scriptQuality(1,a))[0];
  const shown=text(give?'newRate':'usedRate'),price=Number.parseFloat(shown);
  assert.ok(price>Number.parseFloat(text(give?'usedRate':'newRate')));
  assert.ok(!p.get('oldTellings').hidden);assert.equal(p.get('oldTellings').children.length,1);
  hit(p,give?'assign':'cancel');
  assert.equal(company(p).jobs[0].take.id,best.id);
  assert.equal(W.echoRate(rate(company(p))),shown);
  const q=await load(p.state());
  assert.equal(company(q).jobs[0].take.id,best.id);
  q.click('spools');assert.equal(q.get('roomHelp').textContent,W.compareHelp);
  const seen=q.get('pair').dataset.pair;
  q.get('oldTellings').children[0].click();q.idle();
  assert.notEqual(q.get('pair').dataset.pair,seen);
  assert.ok(!q.get('oldTellings').hidden);
  assert.equal(q.get('newName').textContent,W.older);
  audit(q,'rooms','earlier telling');
  checkSheet(q,'rooms','earlier telling '+give);
  hit(q,visible(q,'cancel')?'cancel':'dismiss');
  assert.equal(company(q).jobs[0].take.id,best.id);
  assert.equal(q.get('house').dataset.room,'');
}
console.log('PASS higher and lower comparisons, Nan once, two hand lines, correct rate and saved choice');
// Reproduce the high score with a small leftward miss on the phone.
const result=await page(414,774);
hit(result,'begin');through(result);
const set=moon({mode:'take',seed:12,set:result.state().run.set}).view().set;
result.event('down',207);
for(let t=1;t<=set.third;t++){
  result.event('move',207+(windowAt(set,t)-wind(set,t))*radius(414,774));
  result.frame();
}
result.event('up',207);result.frames(82);through(result);
assert.match(result.get('verdict').textContent,/^93 of 100/);
assert.equal(result.get('kind').textContent,'“The moon fell left of the ring!”');
assert.match(result.get('kind').textContent,/left of the ring/i);
assert.ok(visible(result,'kind') && !visible(result,'advice') && !visible(result,'scores'));
unique(result,'card','opening result');
console.log('PASS 93 of 100 · one story verdict for the leftward miss');
// The Moon uses the score screen, other jobs use the separate result
// screen. Exercise the live Moon path so an old result cannot select it.
const redo=await load(base);
const original=company(redo).jobs[0].take.id;
redo.click('retake');through(redo);
const route=moon({mode:'take',seed:12,set:redo.state().run.set}).view().set;
const x=t=>207+(windowAt(route,t)-wind(route,t))*radius(414,774);
redo.event('down',207);
for(let t=1;t<=route.third;t++){redo.event('move',x(t));redo.frame();}
redo.event('up',x(route.third));redo.frames(82);through(redo);
assert.equal(company(redo).jobs[0].take.id,original);
assert.match(redo.get('verdict').textContent,/^100 of 100/);
unique(redo,'card','retake result');
assert.doesNotMatch(tree(redo.get,'card')[0].label,/compare takes/i);
hit(redo,visible(redo,'homeNow')?'homeNow':'go');through(redo);
hit(redo,'spools');
audit(redo,'rooms','live retake');
checkSheet(redo,'rooms','live retake');
assert.equal(redo.get('newName').textContent,'Your new one');
assert.ok(rate(company(redo))>=rate(base.run.company));
assert.equal(redo.get('usedRate').textContent,W.echoRate(rate(company(redo))));
const promised=redo.get('newRate').textContent===W.samePay?redo.get('usedRate').textContent:redo.get('newRate').textContent;
const priorRate=rate(company(redo));
hit(redo,'assign');
assert.ok(visible(redo,'sale'));
assert.equal(redo.get('sale').textContent,W.helpers[0]+' · '+W.changedRate(...W.ratePair(priorRate,rate(company(redo)))));
assert.equal(W.echoRate(rate(company(redo))),promised);
assert.equal(company(redo).jobs[0].student.best,1);
assert.notEqual(company(redo).jobs[0].take.id,original);
console.log('PASS played 100 of 100 → Compare → Give Nell · quoted rate paid');
console.log('PASS',checked.size,'distinct views · no repeated amounts or sentences');
console.log('PASS',audited.size,'sheet states ·',owners.size,'command owners · third pinned action, disclosures and bare number rejected');
Date.now=clock;
