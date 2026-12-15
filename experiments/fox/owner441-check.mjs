import "./test-roster.mjs";
// Reconstructed situations, not the original recording.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {page,through,tree,trace} from './harness.mjs';
import {verifyPace} from './pace-calc.mjs';
import {create as street,unpack as unpackStreet} from './jobs/street/rules.js';
import {player} from './jobs/street/players.js';
import {runSet} from './sets.js';
import {key,ready,perform} from './access-bots.mjs';
import {playtest} from './storage.js';
import {unpack} from './traces.js';
import {saves} from './agent-saves.js';
import * as g from './sim.js';
import {words as W} from './text.js';

function sample(key='night'){
  const d=unpack(structuredClone(saves[key]));
  d.run.company=g.restore(d.run.company);
  d.run.after=[];
  return d;
}
async function open(d,search='',setup){
  const p=await page(390,844,JSON.stringify({...d,at:Date.now()}),search,false,false,false,setup);
  through(p);
  return p;
}
const label=(p,id)=>tree(p.get,id)[0]?.label??'';
const mark=(p,id)=>p.get('marks').children.find(b=>b.dataset.action==='page-'+id);
function thirdSchool(){
  const d=sample(),h=d.run,s=h.company;
  s.jobs.splice(6,3,...g.create().jobs.slice(6));
  Object.assign(s,{job:7,seen:6,completed:6,focus:6,schools:3,apprentices:12,invited:true,
    classes:[5,4,3].map(size=>({job:1,size})),auto:{encore:true,tour:true,wicks:true,cloth:true,seats:true},
    orders:{encore:{when:'peak',value:1},tour:{when:'peak',value:1}}});
  Object.assign(h,{page:'stage',job:1,partsJob:7,assignments:[],copied:[1,2,3,4,5,6],played:6,chosenPart:1});
  for(const n of [7,8,9])delete h.roles[n];
  return d;
}
async function stagePage(stage){
  const p=await page(414,774,null,'?labRunSource=agent&labStage='+stage);
  through(p);
  return p;
}
test('Curtain has one pay line before one trade and the controls, even after a short tap',async()=>{
  const p=await stagePage('school');
  p.press('curtain');
  for(const [card,suffix,expected] of [
    ['encore','','now 28.3 · after 14.7 · rebuilt 42.4 a second, old pay back in about 1 min'],
    ['school','school','now 28.3 · after 23.1 · rebuilt 41.4 a second, old pay back in about 1 min'],
  ]){
    const body=label(p,card);
    assert.equal(p.get('rates'+suffix).textContent,expected);
    assert.equal(body.match(/a second/g)?.length,1);
    assert.equal(body.match(/Wait/g)?.length,1);
    assert.doesNotMatch(body,/slower|after a reset|to rebuild|to recover/);
  }
  const b=p.get('reset');
  p.event('down',10,b);p.frames(3);p.event('up',10,b);
  assert.equal(b.dataset.confirm,'Keep holding');
  assert.equal(b.getAttribute('aria-description'),'Keep holding');
  assert.equal(b.textContent,'Hold to Bow');
  assert.equal(b.dataset.net,undefined);
  for(const [card,suffix] of [['encore',''],['tour','tour'],['school','school']]){
    assert.deepEqual(p.get(card).children.slice(-3).map(el=>el.id),['rates','terms','controls'].map(id=>id+suffix));
  }
});
test('all six stage slots and the third School offer useful goals on every signed part',async()=>{
  for(const stage of [...Object.keys(saves),'thirdSchool']){
    const p=stage==='thirdSchool'?await open(thirdSchool()):await stagePage(stage);
    const check=()=>{
      const h=p.state().run,n=h.previewPart||h.job,book=n===1?h:h.roles[n];
      if(book?.best.take>=90){
        const line=label(p,'climb');
        assert.doesNotMatch(line,/beat your best/i,stage+' '+n);
        assert.match(line,/\+\d|\d+ min of idle|^Learn |^Tour: |^Earn |Opening night/,stage+' '+n+' '+line);
        assert.doesNotMatch(p.get('climb').getAttribute('aria-label'),/beat your best/i);
      }
    };
    check();
    if(stage==='school'){
      assert.match(label(p,'climb'),/^Buy Screen · \+1\.7 a second/);
      const before=p.state().run.company;
      p.press('climb');
      const after=p.state().run.company;
      assert.equal(after.gear.cloth,before.gear.cloth+1);
      assert.equal(W.number(g.rate(after)-g.rate(before)),'1.7');
    }
    p.goPage('stage');check();
    const end=p.state().run.company.completed;
    for(let n=2;n<=end;n++){
      p.goPage('parts');p.press('partTitle');p.get('rigs').children[n-1].children[0].click();
      p.idle();check();
    }
  }
});
test('89 keeps the practice goal, 90 offers the earned show value',async()=>{
  for(const best of [89,90]){
    const d=sample('first-bow');d.run.best.take=best;d.run.guidedShow=true;
    const p=await open(d),line=label(p,'climb'),before=p.state().run.company;
    p.press('climb');
    const h=p.state().run;
    assert.equal(h.screen,'play');
    assert.equal(h.mode,best===89?'take':'production');
    assert.equal(line,best===89?'Beat your best of 89 ›':
      'A show pays '+Math.floor(h.showOffer.amount/g.rate(before)/60)+' min of idle ›');
  }
});
test('the final button on each receipt executes the named action once',async()=>{
  for(const [stage,id,job,mode] of [['first-bow','reset',2,'production'],['tour','loft',3,'learn'],
    ['school','classReset',3,'take'],['street','open',6,'learn']]){
    let p;
    if(id==='open'){
      const d=sample(stage);
      d.run.partsJob=4;d.run.company.jobs[3].rehearsal.points=100;d.run.company.echoes=1e8;
      p=await open(d);
    }else{p=await stagePage(stage);p.press('curtain');}
    p.hold(id);
    const button=p.get('summaryBody').children.at(-1),before=p.state().run.company;
    assert.ok(p.get('returnChart').open && button.classList.contains('primary'));
    assert.equal(document.activeElement,button);
    assert.equal(button.textContent+' ›',label(p,'climb'));
    button.click();button.click();
    const h=p.state().run;
    assert.ok(!p.get('returnChart').open);
    assert.deepEqual([h.screen,h.job,h.mode],['play',job,mode]);
    if(id==='classReset'){
      assert.equal(g.view(h.company).unplaced,0);
      assert.deepEqual(h.company.places,g.seatPlan(before).places);
      assert.equal(button.textContent,'Seat 5 helpers · +'+W.number(g.rate(h.company)-g.rate(before))+' a second');
      assert.equal(h.moves,1);
      const reload=await page(414,774,p.leave(),'?labRunSource=agent&labStage=school');
      assert.deepEqual(reload.state().run.company.places,h.company.places);
    }
  }
});
test('pace rejects both the prior regression and an uneven row within 15%',()=>{
  assert.throws(()=>verifyPace([0,7.9,15.8,25.8,99.7,170,250,305,373]),/Call vs/);
  assert.throws(()=>verifyPace([0,7.9,15.8,25.8,56,74,132,212,333.9]),/gaps/);
});
test('Moon reduces the first Tour price and Bird still earns the larger invitation',()=>{
  const s={...g.create(),kitchen:true,tales:5,encores:1};
  const price=()=>g.view(s).forecasts.tour.requirement;
  assert.equal(price(),84000);
  s.bands[0]=1;assert.equal(price(),52500);
  s.encores++;assert.equal(price(),43750);
  s.bands[1]=1;assert.equal(price(),14500);
  s.tours++;assert.equal(price(),70000);
});
test('only a return larger than the founding class earns the extra pair',()=>{
  const s=sample('school').run.company;
  Object.assign(s,{apprentices:5,schools:1});
  const forecast=()=>g.view(s).forecasts.school;
  s.school.gross=0;
  const unit=forecast().next.amount;
  s.school.gross=unit*5.6**4*1.01;
  assert.equal(forecast().now.gain,5);
  s.school.gross=forecast().next.amount*1.01;
  assert.equal(forecast().now.gain,8);
});
test('Stage alone makes ten successive paid moves in ten minutes after School',async()=>{
  const p=await open(thirdSchool());
  const start=p.state().run.company.work;
  assert.match(label(p,'debut'),/Answer.*1 star.*min/);
  for(let i=0;i<10;i++){
    const s=p.state().run.company;
    assert.ok(Math.abs(s.work-start-60*i)<.1);
    assert.equal(s.schools,3);
    const line=label(p,'climb');
    p.press('climb');
    const after=p.state().run;
    assert.ok(g.rate(after.company)>g.rate(s),i+' '+line);
    assert.notEqual(label(p,'climb'),line);
    assert.equal(after.page,'stage');
    p.frame(3600);
  }
});
test('the offered Answer show really settles the fee and star and clears its goal',async()=>{
  const d=thirdSchool(),search='?labRunSource=agent&labAssist=1';
  const store=new Map([[playtest(search).slot,JSON.stringify({...d,at:Date.now()})]]);
  const p=await page(390,844,store,search,false,false);through(p);
  const s=p.state().run.company;
  p.press('debut');through(p);p.frame();
  const offer=p.state().run.showOffer;
  assert.equal(perform(p,7,'assist'),100);
  const h=p.state().run;
  assert.equal(h.company.stars,s.stars+1);
  assert.ok(h.change.burst>=offer.amount && offer.amount>=600*g.rate(s));
  p.press('go');through(p);p.goPage('stage');
  assert.ok(p.get('debut').hidden);
});
test('one press starts the named, scored debut on the unlocked part',async()=>{
  const d=thirdSchool();d.run.company.places.seats=12;
  const p=await open(d);
  assert.match(label(p,'climb'),/Answer.*1 star.*min/);
  p.press('climb');through(p);
  const h=p.state().run;
  assert.equal(h.job,7);assert.equal(h.mode,'production');
  assert.ok(h.showOffer?.amount>0);
  const resumed=await page(390,844,p.leave());
  const run=resumed.state().run;
  assert.equal(run.screen,'play');assert.equal(run.job,7);
  assert.deepEqual(run.showOffer,h.showOffer);
});
for(const key of ['school','street','night'])test(key+' full show compares its pay to idle at entry',async()=>{
  const d=sample(key),s=d.run.company,n=s.job;
  const work=g.showWork(n);
  for(const sample of [work,{...work,creditedSeconds:90,seconds:90}]){
    const pay=g.showQuote(s,sample).bonus;
    assert.ok(pay>=600*g.rate(s),key+' '+pay/g.rate(s)/60);
  }
  const p=await open(d);p.goPage('stage');
  const b=p.get('playNext');
  assert.match(b.dataset.idle,/= [\d.]+ min of idle/);
  assert.ok(b.getAttribute('aria-label').includes(b.dataset.idle));
});
test('a short hold drains, a second arms and a third confirms once',async()=>{
  const p=await open(sample('tour'));p.press('curtain');
  const b=p.get('square'),before=p.state().run.company.tours;
  const tap=()=>{p.event('down',10,b);p.frames(3);p.event('up',10,b);};
  tap();
  assert.ok(parseFloat(b.style['--held'])>0);
  assert.equal(b.dataset.confirm,'Keep holding');
  p.frames(25);assert.equal(parseFloat(b.style['--held']),0);
  p.frames(66);assert.equal(b.dataset.confirm,undefined);
  tap();assert.equal(b.dataset.confirm,W.frame.confirmAgain);
  assert.equal(p.state().run.company.tours,before);
  tap();assert.equal(p.state().run.company.tours,before+1);
});
test('six unstaffed parts offer different, payable next-helper rates',async()=>{
  const d=thirdSchool(),s=d.run.company,p=await open(d);
  p.goPage('school');
  const rows=p.get('pupils').children.slice(3);
  assert.equal(rows.length,6);
  const gains=rows.map((row,i)=>{
    const id=g.view(s).jobs[i].id;
    const gain=g.rate({...s,places:{...s.places,[id]:1}})-g.rate(s);
    const text=row.children[0].children[1].textContent;
    assert.ok(text.includes(W.number(gain)+' a second'),text);
    return text.split(' a second')[0];
  });
  assert.ok(new Set(gains).size>=3);
  const best=g.rate({...s,places:g.seatPlan(s).places});
  for(const k of ['seats','wicks','cloth',...g.view(s).jobs.slice(0,6).map(j=>j.id)])
    assert.ok(best>g.rate({...s,places:{...s.places,[k]:s.apprentices}}),k);
});

test('Curtain stops canvas draws and the repeat clock while receipts continue',async()=>{
  const d=sample(),s=d.run.company;d.run.page='stage';
  s.auto.encore=true;s.orders.encore={when:'peak',value:1};s.encore.age=500;s.encore.gross=1e8;
  const p=await open(d);
  p.frames(170);
  assert.ok(!p.get('cancelOrder').hidden);
  assert.ok(trace(()=>p.frames(12)).length>0);
  p.press('curtain');
  assert.deepEqual(trace(()=>p.frames(360)),[]);
  assert.equal(p.state().run.company.encores,s.encores);
  assert.ok(p.state().run.company.lifetime>s.lifetime);
  p.press('close');p.frames(170);
  assert.equal(p.state().run.company.encores,s.encores);
  p.frames(20);
  assert.equal(p.state().run.company.encores,s.encores+1);
});
test('badges name purchases, free helpers, openings and parts needing an example',async()=>{
  const d=thirdSchool(),s=d.run.company;
  s.stars=80;s.echoes=1e8;
  const j=s.jobs[2];
  Object.assign(j.student,{best:0,target:0,quality:0,examples:0});
  delete j.student.sections;
  j.rehearsal.points=0;
  const p=await open(d);
  const stars=p.get('stars'),school=mark(p,'school'),parts=mark(p,'parts');
  assert.match(stars.getAttribute('aria-label'),new RegExp(stars.dataset.count+' can be bought'));
  assert.match(school.getAttribute('aria-label'),/12 spare helpers/);
  assert.match(parts.getAttribute('aria-label'),/Opening.*1.*example/);
  assert.equal(+parts.dataset.count,g.openings(s).jobs.length+1);
  p.goPage('parts');p.press('partTitle');
  const pick=p.get('rigs').children[2].children[0];
  assert.match(pick.getAttribute('aria-label'),/Practice.*\+\d+%/);
  pick.click();
  assert.match(label(p,'climb'),/Practice.*Bite.*\+\d+%/);
  p.press('climb');assert.equal(p.state().run.mode,'take');
});
test('Tour and School disclose three rates and time on first use',async()=>{
  for(const [stage,k] of [['tour','tour'],['school','school']]){
    const d=sample(stage);d.run.manual[k]=0;
    const p=await open(d);p.press('curtain');
    const el=p.get('rates'+k);
    const s=p.state().run.company;
    const q=g.resetQuote(s,k,Math.min(s.completed,p.state().run.job));
    assert.ok(q && !el.hidden,k);
    const shown=label(p,'rates'+k);
    for(const value of [q.before,q.after,q.sameProps])assert.ok(shown.includes(W.number(value)),shown);
    assert.match(shown,/^now .+ · after .+ · rebuilt .+ a second, old pay back (in about \d+ min|in over 60 min|right away)$/);
  }
});
test('a lasting level survives Tour, the retained fraction only survives Bow',async()=>{
  const d=sample('tour'),s=d.run.company;
  s.lasting.seats=1;s.gear.seats=6;
  for(const type of ['encore','tour']){
    const c=structuredClone(s);c.encore.gross=1e8;
    assert.ok(g.act(c,{type,venue:'loft'}));
    assert.equal(c.lasting.seats,1);assert.equal(c.gear.seats,type==='encore'?2:0);
  }
  const p=await open(d);p.press('stars');
  assert.match(label(p,'wares'),/Bow.*Tour/);
});
for(const version of ['0.44.0','0.44.1','0.44.2'])test(version+' restores disabled Tour, class and balance without migration twice',()=>{
  const s=thirdSchool().run.company;
  s.version=version;delete s.orders.tour;
  const c=g.restore(s);assert.ok(!c.orders.tour);
  assert.equal(c.stars,s.stars);assert.equal(c.apprentices,s.apprentices);
  assert.equal(c.version,'0.44.3');
});

function walk(mode,centre=false,short=false){
  const base=street({mode}),s=mode==='production'?runSet(6,base):base;
  const input=player(),kinds=new Set(),pay=new Set();
  for(let i=0;i<19000&&!s.done();i++){
    const v=s.view(),p=input(s);
    if(v.phase!=='place' && centre)Object.assign(p,{x:.5,y:.5});
    if(short && v.phase==='hold')p.down=v.t+1>=v.f.press && v.t+1<v.f.press+18;
    kinds.add(v.f.kind);pay.add(v.f.pay);
    s.step(p);
  }
  return {kinds,pay,...s.result()};
}
for(const mode of ['trick','learn','take','production'])test('Street accepts a timed centre press in '+mode,()=>{
  const r=walk(mode,true);
  assert.ok(r.passed,mode);
  assert.equal(r.hits,walk(mode).hits);
});
test('Street varies terrain and pay and grades lift time',()=>{
  const perfect=walk('production'),short=walk('production',false,true);
  assert.equal(perfect.hits,12);assert.equal(perfect.score,100);
  assert.equal(short.score,0);
  assert.equal(perfect.kinds.size,4);assert.ok(perfect.pay.size>1);
});
test('an older failed Street take replays its original partial grade',()=>{
  const current=street(),checkpoint=structuredClone(current.checkpoint());
  delete checkpoint.set.coverage;
  const original=street({...checkpoint,checkpoint});
  for(const sim of [current,original]){
    const hand=player();
    for(let i=0;i<19000&&!sim.done();i++){
      const p=hand(sim);
      if(sim.view().i>=10)p.down=false;
      sim.step(p);
    }
    assert.ok(sim.done() && !sim.result().passed);
  }
  assert.ok(unpackStreet(original.result().take).score>0);
  assert.equal(unpackStreet(current.result().take).score,0);
});
for(const lag of [9,12,15,null])test('Street by keyboard, '+(lag?lag*1000/60:'150–250')+' ms late',async()=>{
  const p=await ready(5,'production','keys');
  let held=false,attempt=0;
  for(let i=0;i<8000&&p.get('card').hidden;i++){
    const {want}=window.__foxCue;
    if(!held && (want==='tap'||want==='press') || held && (want==='lift'||want==='none')){
      p.frames(lag??9+attempt++%7);key(p,' ');held=!held;
    }
    p.frame();
  }
  const r=p.state().result;
  assert.ok(r?.passed,JSON.stringify([r?.score,r?.hits,attempt,window.__foxCue]));
  assert.equal(r.hits,12);
});
test('the first keyboard frame names picking, sliding and dropping a drawn lamp',async()=>{
  const d=sample();d.run.roles[6].guidedShow=true;
  const p=await open(d,'?keys=1');p.goPage('parts');p.press('partTitle');
  p.get('rigs').children[5].children[0].click();p.press('playNext');through(p);
  const line=()=>document.body.children.find(b=>b.classList.contains('kit-keys') && b.classList.contains('on'))?.textContent??'';
  const press=k=>{key(p,k);p.frames(2);};
  assert.match(line(),/pick/i);
  const before=p.state().scene.lamps[1];
  press('ArrowLeft');press(' ');
  assert.match(line(),/slide/i);
  const arcs=()=>trace(()=>p.frames(2)).filter(v=>v[0]==='arc').map(v=>v[1]);
  const x=arcs();press('ArrowRight');const moved=arcs();press(' ');
  assert.match(line(),/pick/i);
  const after=p.state().scene.lamps[1];
  assert.ok(after>before);
  assert.ok(x.some(a=>Math.abs(a-before*p.get('stage').clientWidth/1000)<.1));
  assert.ok(moved.some(a=>Math.abs(a-after*p.get('stage').clientWidth/1000)<.1));
});
test('the next uncleared trick is playable from the result',async()=>{
  const p=await ready(5,'trick','keys');perform(p,6,'keys');
  assert.match(label(p,'go'),/Play next trick/);
  assert.equal(p.get('go').getAttribute('aria-label'),label(p,'go'));
  p.press('go');through(p);
  assert.equal(p.state().run.mode,'trick');assert.notEqual(p.state().run.job,6);
});

test('a physical result click needs 400 ms',async()=>{
  const p=await ready(5,'trick','tap');perform(p,6,'tap');
  p.frames(20);p.get('retry').fire('click',{detail:1});assert.ok(!p.get('card').hidden);
  p.frames(6);p.get('retry').fire('click',{detail:1});assert.ok(p.get('card').hidden);
});
test('a held Space, a repeat and a quick Enter cannot dismiss a result',async()=>{
  const p=await ready(5,'trick','keys');
  let held=false;
  for(let i=0;i<900&&p.get('card').hidden;i++){
    const {want}=window.__foxCue;
    if(!held && /^(press|tap)/.test(want)){key(p,' ');held=true;}
    else if(held && /^(lift|none)/.test(want)){
      key(p,' ',want==='lift'?'down':'both');held=false;
    }
    p.frame();
  }
  assert.ok(!p.get('card').hidden);
  key(p,'Enter');assert.ok(!p.get('card').hidden);
  p.frames(76);
  key(p,'Enter');assert.ok(!p.get('card').hidden);
  key(p,' ','up');p.frames(2);
  assert.ok(document.activeElement?.classList.contains('primary'));
  window.fire('keydown',{key:' ',repeat:true});
  assert.ok(!p.get('card').hidden);
  key(p,'Enter');assert.ok(p.get('card').hidden);
});
test('leaving the tab with Curtain open credits helpers but defers Bow',async()=>{
  const d=sample(),s=d.run.company;d.run.page='stage';
  s.auto.encore=true;s.orders.encore={when:'peak',value:1};s.encore.age=500;s.encore.gross=1e8;
  const p=await open(d);
  p.frames(160);p.press('curtain');
  document.hidden=true;document.fire('visibilitychange');p.elapse(10000);
  document.hidden=false;document.fire('visibilitychange');p.frame();
  const after=p.state().run.company;
  assert.ok(after.lifetime>s.lifetime);
  assert.equal(after.encores,s.encores);
  p.press('close');p.frames(172);
  assert.equal(p.state().run.company.encores,s.encores);
  p.frames(18);assert.equal(p.state().run.company.encores,s.encores+1);
});
test('a held Tour previews all three rates for that venue, then restores them',async()=>{
  const d=sample('tour'),p=await open(d);
  p.press('curtain');
  const preview=venue=>{
    const {job,company}=p.state().run;
    const q=g.resetQuote(company,'tour',job,true,venue),shown=label(p,'ratestour');
    for(const amount of [q.before,q.after,q.sameProps])assert.ok(shown.includes(W.number(amount)),venue+' '+shown);
    const seconds=q.after<q.before?q.play:0;
    assert.ok(shown.endsWith(seconds==null?'over 60 min':seconds?'about '+Math.ceil(seconds/60)+' min':'right away'));
    assert.equal(+p.get('ratestour').dataset.recovery,seconds);
  };
  preview('loft');
  p.event('down',35,p.get('square'));p.frames(23);preview('square');
  p.event('cancel',35,p.get('square'));p.frames(18);preview('loft');
});
test('Opening night cannot be repriced by a Bow in either live house',()=>{
  for(const kitchen of [true,false]){
    const s=sample().run.company;
    Object.assign(s,{kitchen,theatre:!kitchen,echoes:7.5e6});
    s.encore.gross=1e8;
    const due=g.partEchoes(s,1);
    assert.ok(due>0);
    assert.ok(g.act(s,{type:'encore'}));
    assert.equal(g.partEchoes(s,1),due);
  }
});
