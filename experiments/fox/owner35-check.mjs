// 0.35.0 and 0.36.0 phone play, 2026-12-14. Use actual signed takes and the host handlers.
// Collect independent failures so the old page demonstrates each regression.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bestPlaces,resetHorizon,managedStep,act,step,offline,view,rate,advice,autoSeconds,autoProgress,resetQuote,trickBand,buyProps,restore,invitations} from './sim.js';
import {rungState,items,nextReset} from './frame.js';
import {page,through,tree,environment} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {mulberry32} from '../kit/seed.js';
import {queue,restoreQueue} from './performance.js';
import {words as W} from './text.js';
import {paintHouse} from './house.js';
import {automationWalk} from './bots.mjs';
import {rehearsal} from './coach.js';
import {handFor} from './page-bot.mjs';
import * as street from './jobs/street/rules.js';
import * as call from './jobs/call/rules.js';
const cases=[];
const test=(name,run)=>cases.push({name,run});
const saves=await reviewSaves();
const save=(name='answer-unlocked')=>structuredClone(saves[name].save);
const company=name=>save(name).run.company;
async function load(raw,w=414,h=725){
  const p=await page(w,h,JSON.stringify({...raw,at:Date.now()}));
  through(p);p.frame();return p;
}
function auto(s){
  for(const item of items){s.auto[item]=true;s.paused[item]=false;}
  s.orders={};s.pulse=0;s.autoElapsed=0;
}
const affordable=s=>Object.values(view(s).shop).reduce((n,o)=>n+o.max,0);
// Model the invitation boundary exactly. Current prices can train two
// helpers in one class and jump straight from 11 to 13.
function invitationBoundary(){
  const raw=save(),s=raw.run.company;
  s.classes.at(-1).size-=s.apprentices-12;
  s.apprentices=12;s.job=7;raw.run.assignments.length=12;
  delete s.invited;
  assert.equal(restore(s).apprentices,12);
  return raw;
}
test('0.34 keeps earned invitations, medals and repeat permission',()=>{
  const s=invitationBoundary().run.company;
  assert.equal(s.apprentices,12);
  s.version='0.34.0';s.school.gross=1.55e9;
  s.bands[0]=3;s.auto.encore=true;
  assert.ok(act(s,{type:'order',target:'encore',when:'peak'}));
  const loaded=restore(s);
  assert.equal(invitations(loaded),8);
  assert.equal(loaded.bands[0],3);
  assert.equal(loaded.orders.encore.when,'peak');
});
test('0.35 retains first milestones, stars and earned invitations',()=>{
  const s=invitationBoundary().run.company;s.version='0.35.0';s.stars=13;
  s.school.gross=5e9;delete s.invited;
  const resumed=restore(s);
  assert.equal(invitations(resumed),8);assert.equal(resumed.stars,13);
  assert.equal(restore({...s,autoElapsed:99,autoTier:4}).autoElapsed,undefined);
  s.school.gross=1.55e6;s.jobs[0].rehearsal.helper.beats=0;
  assert.ok(invitations(restore(s))<8);
});
test('A1 + A3 timed controls',automationWalk);
test('A +3 Bow does not recommend a Tour against the temporary dip',()=>{
  const s=company('call-unlocked');
  // Keep the original eleven helpers and a +3 award on the new prices.
  s.classes.at(-1).size+=11-s.apprentices;s.apprentices=11;
  auto(s);
  s.encore.age=s.tour.age=5000;
  s.tour.gross=view(s).forecasts.tour.requirement*1.1;
  s.encore.gross=0;
  s.encore.gross=9*view(s).forecasts.encore.requirement;
  for(const target of ['encore','tour']){
    s.auto[target]=true;
    assert.ok(act(s,{type:'order',target,when:'peak'}));
  }
  const next=()=>nextReset(Object.fromEntries(keys.map(k=>[k,rungState(s,view(s),k,s.focus)])));
  assert.equal(next().to,'encore');
  step(s,4);
  assert.ok(s.applause===3 && !s.bookings && s.echoes>10 && s.echoes<20);
  const q=resetQuote(s,'tour');
  assert.ok(q.gain===1 && q.sameProps>=q.before*1.15 && q.rebuildSeconds<s.tour.age);
  assert.ok(!q.recommended && !next());
  step(s,117);
  const settled=resetQuote(s,'tour');
  assert.ok(!s.rebuild && settled.sameProps<settled.before && !settled.recommended);
  assert.ok(!s.bookings && !next());
});
test('Auto resumes mid-turn and credits the same purchases after time away',()=>{
  const s=company();auto(s);s.echoes=10000;s.stars=9;
  step(s,4);assert.equal(autoProgress(s),.5);
  assert.ok(act(s,{type:'faster'}));assert.equal(s.stars,6);
  assert.equal(autoSeconds(s),4);assert.equal(autoProgress(s),.5);
  const slept=restore(s),a=[],b=[];
  for(let i=0;i<1800;i++)step(s,1,k=>a.push([i+1,k]));
  let t=slept.work;
  offline(slept,1800,(k,n,c,state)=>b.push([Math.round(state.work-t),k]));
  assert.ok(a.length>1);assert.equal(a[0][0],2);assert.deepEqual(b,a);
  assert.ok(Math.abs(s.echoes-slept.echoes)<1e-6);
  assert.ok(act(s,{type:'faster'}));assert.equal(s.stars,3);assert.equal(autoSeconds(s),2);
  assert.ok(act(s,{type:'faster'}));assert.equal(s.stars,0);
  assert.equal(autoSeconds(s),1);assert.equal(act(s,{type:'faster'}),false);
  const idle=company('after-bow');auto(idle);idle.echoes=10000;
  const buys=[];offline(idle,7,k=>buys.push(k));assert.equal(buys.length,0);
  offline(idle,1,k=>buys.push(k));assert.equal(buys.length,1);
});
test('A1 reprices after each level, gross stays spendable',()=>{
  const s=company(),buyer=structuredClone(s);
  auto(buyer);s.echoes=buyer.echoes=500000;
  const path=[],bought=[],initial={...buyer.gear};
  while(affordable(s)){
    const choices=items.filter(k=>view(s).shop[k].max).map(item=>{
      const next=structuredClone(s);
      assert.ok(act(next,{type:'buy',item}));
      return {item,cost:(s.echoes-next.echoes)/(rate(next)-rate(s))};
    }).sort((a,b)=>a.cost-b.cost);
    if(choices[0].cost>resetHorizon(s).limit)break;
    path.push(choices[0].item);
    assert.ok(act(s,{type:'buy',item:path.at(-1)}));
  }
  while(buyProps(buyer,k=>bought.push(k)))assert.equal(bought.length,items.reduce((n,k)=>n+buyer.gear[k]-initial[k],0));
  assert.ok(path.length>3);
  assert.deepEqual(bought,path);
  assert.deepEqual(buyer.encore,s.encore);
});
test('A1 all tabs and both drawers',async()=>{
  for(const id of ['stage','parts','manager','school','stars','library','curtain','settings']){
    const raw=save('night-unlocked'),s=raw.run.company;
    auto(s);s.auto.encore=true;s.echoes=0;raw.run.after=[];
    for(const j of s.jobs)j.rehearsal.points=0;raw.run.chapters=Object.keys(W.chapters);
    for(const k of items)s.gear[k]=0;
    s.echoes=view(s).shop.wicks.price-1;
    const p=await load(raw);
    if(['stars','library','curtain','settings'].includes(id))p.press(id);
    else p.goPage(id);
    const first=p.state().run.company;
    p.frames(480);
    const after=p.state().run.company;
    assert.ok(items.some(k=>after.gear[k]>first.gear[k]),
      JSON.stringify([id,first.pulse,after.pulse,first.gear,after.gear,first.echoes,after.echoes]));
    assert.equal(items.reduce((n,k)=>n+after.gear[k]-first.gear[k],0),1,id);
  }
});
test('A2 Auto and Buy all coexist',async()=>{
  for(const on of [true,false]){
    const raw=save(),s=raw.run.company;auto(s);s.echoes=1e7;
    const p=await load(raw,414,774);p.goPage('stage');
    if(!on)p.press('auto');
    assert.equal(p.get('autoRing').hidden,!on);
    assert.ok(!p.get('buyAll').hidden && !p.get('buyAll').disabled);
    assert.equal(p.get('buyAll').textContent,'Buy all');
    assert.equal(p.get('autoReason'),undefined);
    if(on){
      assert.equal(p.get('auto').getAttribute('aria-label'),'Auto buys one level every 8 s');
      p.frames(122);assert.ok(parseFloat(p.get('autoRing').style['--fill'])>=20);
    }
    through(p);p.press('buyAll');assert.equal(affordable(p.state().run.company),0);
    assert.ok(!p.get('buyAll').hidden && p.get('buyAll').disabled);
  }
});
test('Stars sells three upgrades in one row',async()=>{
  const raw=save(),s=raw.run.company;auto(s);s.stars=9;
  const p=await load(raw,414,774);p.press('stars');
  const buttons=()=>p.get('wares').children.flatMap(row=>row.children).filter(b=>b.dataset.action?.startsWith('faster-'));
  for(const [index,stars,period] of [[0,6,4],[0,3,2],[0,0,1]]){
    const b=buttons()[index];assert.ok(!b.disabled);b.click();
    const {company}=p.state().run;
    assert.equal(company.stars,stars);assert.equal(autoSeconds(company),period);
  }
});
const keys=['encore','tour','school'];
function armed(k){
  const raw=save(),s=raw.run.company;
  auto(s);s.auto[k]=true;s.applause=k==='tour'?1:0;s.bookings=k==='school'?1:0;
  delete s.rebuild;s.ovation=k==='school'?.4:1;
  for(const item of items)s.gear[item]=0;
  for(const key of keys)s[key].gross=0;
  s.encore.age=s[k].age=10000;s[k].gross=view(s).forecasts[k].next.amount*1.01;
  assert.equal(advice(s).best,k);
  assert.ok(act(s,{type:'order',target:k,when:'peak'}));
  return raw;
}
for(const k of ['encore','tour','school']){
  test('A3 '+k+' in Book, cancel, repeat',async()=>{
    const raw=armed(k),n=raw.run.company[k+'s'];
    const p=await load(raw);p.goPage('stage');p.press('library');p.frames(320);
    assert.ok(p.get('cancelOrder').hidden);p.press('close');p.frames(20);
    assert.equal(p.get('cancelOrder')?.hidden,false);
    p.press('cancelOrder');p.frames(240);
    assert.equal(p.state().run.company[k+'s'],n);
    assert.ok(!p.state().run.company.orders[k]);
    const r=await load(raw);r.goPage('stage');r.press('library');r.frames(120);
    assert.equal(r.state().run.company[k+'s'],n);
    r.frames(180);
    assert.equal(r.state().run.company[k+'s'],n);
    assert.ok(r.get('drawer').open);
    r.press('close');r.frame();r.frames(180);
    assert.equal(r.state().run.company[k+'s'],n+1);
  });
}
test('2,000 companies × three recommendations, actual one-second order dispatch',()=>{
  const random=mulberry32(36),observed={encore:0,tour:0,school:0,wait:0};
  const templates=keys.map(k=>armed(k).run.company);
  for(let i=0;i<2000;i++){
    const s=structuredClone(templates[i%3]);
    s.bowFirst=random()<.25;
    s.orders={};
    if(i%4){
      s.applause=Math.floor(random()*6);
      s.bookings=Math.floor(random()*4);
      s.ovation=.7+random()*2;
      for(const item of items)s.gear[item]=Math.floor(5*random());
    }
    for(const k of keys){
      s.auto[k]=true;
      assert.ok(act(s,{type:'order',target:k,when:'peak'}));
      s[k].age=i%10===0?0:random()*3500;
      s[k].gross=i%4?s[k].gross:0;
    }
    const initial=view(s);
    for(const k of keys)if(i%4||keys[i%3]===k)
      s[k].gross=initial.forecasts[k].next.amount*(i%5===0?.5:1+random()*12);
    // Compare the real scheduler to the *text* each surface emits on a
    // parallel clock. No direct calls to the recommendation in this oracle.
    const dry=structuredClone(s);managedStep(dry,1);
    const requests=[];step(s,1,null,null,k=>{requests.push(k);return true;});
    const v=view(dry),rows=Object.fromEntries(keys.map(k=>[k,rungState(dry,v,k,dry.focus)]));
    const next=nextReset(rows);
    assert.deepEqual(requests,next?[next.to]:[],'sample '+i);
    observed[next?.to??'wait']++;
    for(const k of keys){
      const action={encore:'Bow for +'+v.forecasts.encore.now.gain+' applause',tour:'Go on Tour',school:'Train helpers at School'};
      const says=next?.to===k && (next.line===action[k]||next.line===W.frame.advance[k]);
      assert.equal(rows[k].label.startsWith('Worth it now')||rows[k].label.startsWith(W.frame.advance[k]),says,k+' NEXT '+i);
      assert.equal(requests.includes(k),says,k+' order '+i);
      if(!says)continue;
      const q=rows[k].q;
      assert.ok(v.forecasts[k].canReset && (q.progress ? (k==='school'||!dry.bookings && (k==='tour'?dry.applause:!dry.applause)) : q.sameProps>=q.before*1.15 && q.rebuildSeconds!=null && q.rebuildSeconds<dry[k].age));
    }
  }
  assert.ok(Object.values(observed).every(n=>n>10),JSON.stringify(observed));
  console.table(observed);
});
test('Hold any funded rung early, even with Repeat enabled',async()=>{
  for(const key of keys){
    const raw=armed(key),s=raw.run.company;
    s[key].age=0;s.ovation=3;s.applause=20;s[key].gross=view(s).forecasts[key].requirement*1.1;
    if(key==='tour'){s.bookings=10;s.tour.gross=view(s).forecasts.tour.requirement*1.1;}
    const p=await load(raw,414,774);p.click(key);
    assert.doesNotMatch(p.get('ruling'+(key==='encore'?'':key)).textContent,/Worth it now/);
    assert.ok(p.state().run.company.orders[key]);
    for(const id of key==='tour'?['loft','square']:[key==='school'?'classReset':'reset']){
      assert.ok(!p.get(id).hidden && !p.get(id).disabled);
    }
    if(key==='tour')p.click('loft');else p.hold('reset');
    assert.equal(p.state().run.company[key+'s'],s[key+'s']+1);
  }
});
test('Only fresh receipts pay for another Bow or Opening night',()=>{
  const s=armed('encore').run.company;s.orders={};
  const floor=rate(s)*60;
  assert.ok(act(s,{type:'encore'}));
  assert.equal(act(s,{type:'encore'}),false);
  const f=view(s).forecasts.encore;
  assert.equal(f.now.gain,0);assert.ok(f.next.amount>=floor);
  assert.match(rungState(s,view(s),'encore',1).label,/Next \+1 applause/);
  const r=s.jobs[0].rehearsal;
  r.openings=r.record=0;r.points=6;s.echoes=s.lifetime;
  const open=()=>view(s).jobs[0].rehearsal.forecast;
  assert.ok(open().recommended);
  assert.ok(act(s,{type:'open',job:1}));
  assert.equal(act(s,{type:'open',job:1}),false);
  assert.equal(open().now.gain,0);
  r.points=open().next.amount;
  assert.ok(open().canReset && !open().recommended);
  r.points=open().next.amount;
  assert.ok(open().recommended);
  r.record=500;
  assert.ok(open().canReset && !open().recommended);
});
test('New parts lead reset explanations and tips across reload',()=>{
  const run={};queue(run,'moment','auto');queue(run,'story','tour');
  queue(run,'story','bite');queue(run,'story','bite');
  restoreQueue(run,()=>true);
  assert.deepEqual(run.after.map(m=>m.id),['bite','tour','auto']);
});
test('Five settings, saved defaults and explicit look hook',async()=>{
  const saved=new Map(Object.entries({windows:'natural',look:'b',explanations:'cards',buying:'previewFirst',sound:'off',narration:'available'})
    .map(([k,v])=>['fox:set:'+k,v]));
  const p=await page(414,774,saved);p.press('settings');
  assert.deepEqual(p.get('choices').children.map(c=>c.dataset.setting),['sound','motion','haptics','handed','tapHold','pace']);
  for(const [k,value] of Object.entries({look:'c',windows:'hard',explanations:'inScene',buying:'quickBuy',narration:'off'}))
    assert.equal(p.store.get('fox:set:'+k),value);
  assert.ok(!p.get('advanced') && !p.get('recording').hidden && !p.get('restart').hidden);
});
test('A3 a funded repeat pauses the buyer and waits for the result',async()=>{
  const raw=armed('encore'),n=raw.run.company.encores;
  raw.run.company.autoElapsed=7;raw.run.company.echoes=1e6;
  const p=await load(raw);p.click('street');through(p);p.click('perform');through(p);
  const hand=handFor(p.state(),414,725,p.event);
  for(let i=0;i<6000 && p.get('card').hidden;i++){
    hand();p.frame();
    if(i===121){
      const h=p.state().run;
      assert.equal(h.screen,'play');
      assert.equal(items.reduce((n,k)=>n+h.company.gear[k],0),0);
      assert.ok(h.after.some(m=>m.kind==='encore'));
      assert.ok(p.get('cancelOrder').hidden);
    }
  }
  assert.ok(!p.get('card').hidden);
  assert.equal(p.state().run.company.encores,n);
  assert.ok(p.get('cancelOrder').hidden);p.frames(240);
  assert.equal(p.state().run.company.encores,n);p.press('go');through(p);p.goPage('stage');p.frames(190);
  assert.equal(p.state().run.company.encores,n+1);
});
test('A4 Curtain lists permanent levels',async()=>{
  const raw=save();raw.run.company.lasting.seats=3;
  const p=await load(raw);p.click('encore');
  assert.match(p.get('terms').textContent,/keep .*Seats 3/);
});
test('A4 lasting levels earn before School and survive all three resets',()=>{
  for(const item of items){
    const s=company('school-ready');s.stars=50;
    const before=rate(s);
    for(let i=1;i<=3;i++)assert.ok(act(s,{type:'lasting',item}));
    assert.ok(rate(s)>before,item);
    for(const type of ['encore','tour','school']){
      s[type].gross=view(s).forecasts[type].next.amount;
      assert.ok(act(s,{type,specialty:1}));
      assert.equal(s.lasting[item],3);
      assert.ok(rate(s)>rate({...s,lasting:{...s.lasting,[item]:0}}));
    }
  }
});
test('B small gain, young cycle, no unrelated threshold',()=>{
  const s=company();s.encores=30;s.apprentices=15;s.tour.gross=s.school.gross=0;s.applause=90;s.ovation=3;delete s.rebuild;
  s.encore.gross=view(s).forecasts.encore.next.amount;s.encore.age=900;
  const q=resetQuote(s,'encore',1,false);
  assert.ok(q.sameProps>q.before && q.sameProps<1.15*q.before);
  const r=rungState(s,view(s),'encore',1);
  assert.ok(r.q && !r.worth);
  assert.equal(r.label,W.frame.smallWait);
  assert.match(r.label,/Wait.*15%.*rebuilding/);
  assert.doesNotMatch(r.label,/Next|against|\+\d/);
  assert.doesNotMatch(r.label,/([\d.]+[KMBTQ]?) against \1 a second/);
  const young=company('bow-ready');young.encore.age=0;
  assert.equal(rungState(young,view(young),'encore',1).worth,false);
});
test('B available Bow remains takeable',async()=>{
  const raw=save('after-bow'),s=raw.run.company;
  delete s.rebuild;
  s.encore.gross=view(s).forecasts.encore.next.amount;s.applause=10;
  const p=await load(raw);p.click('encore');
  assert.ok(!p.get('reset').disabled && !p.get('reset').hidden);
  p.hold('reset');
  assert.equal(p.state().run.company.encores,s.encores+1);
});
test('B Tour holds remain enabled beside Bow advice',async()=>{
  const raw=save('bird-tour-ready'),s=raw.run.company;
  raw.run.manual.tour=5;s.bowFirst=true;s.encore.age=1200;s.encore.gross=1e6;delete s.rebuild;
  const p=await load(raw);p.click('tour');
  assert.match(p.get('rulingtour').textContent,/Bow first|Wait/);
  for(const venue of ['loft','square'])assert.ok(!p.get(venue).hidden && !p.get(venue).disabled);
  p.click('square');
  assert.equal(p.state().run.company.tours,s.tours+1);
});
test('late career saves never send a 90+ hand back to beat its own best',async()=>{
  for(const key of ['opening-night-ready','call-unlocked','street-unlocked','answer-unlocked','towns-unlocked','night-unlocked']){
    const raw=save(key);
    for(const book of [raw.run,...Object.values(raw.run.roles)])book.guidedShow=true;
    const p=await load(raw,414,774);
    for(let n=1;n<=raw.run.company.completed;n++){
      if(n===1)p.goPage('stage');
      else{p.goPage('parts');p.press('partTitle');p.get('rigs').children[n-1].children[0].click();p.idle();}
      const h=p.state().run;
      if((n===1?h:h.roles[n]).best.take<90)continue;
      const goal=p.get('climb');
      assert.doesNotMatch(goal.textContent,/beat your best/i,key+' '+n);
      assert.match(goal.textContent,/\+\d|\d+ min of idle|^Learn |^Tour: |^Earn |Opening night/,key+' '+n+' '+goal.textContent);
    }
  }
});
test('C NEXT destinations, including ready and unfunded rungs',async()=>{
  for(const [key,n,to,target,edit] of [
    ['after-bow',1,'show',2],['after-bow',1,'show',2,s=>s.stars=0],
    ['bow-ready',1,'encore'],['bird-tour-ready',2,'tour',0,s=>s.tour.gross=s.encore.gross=0],
    ['school-ready',3,'school'],['bird-tour-ready',2,'buyAll',0,s=>{s.tour.age=s.encore.age=0;s.encore.gross=0;}],
    ['watchman',2,'part',3],['after-bow',2,'lesson'],
    ['opening-night-ready',2,'open',4,s=>s.encore.gross=0],['opening-night-ready',4,'open',4,s=>s.encore.gross=0],
    ['opening-night-ready',1,'open',1,s=>{auto(s);s.encore.gross=0;s.jobs[0].rehearsal.points=6;}],
    ['opening-night-ready',1,'helper',0,s=>{
      auto(s);s.encore.gross=0;
      for(const j of s.jobs){j.rehearsal.points=0;if(j.take)j.scores=[50,50,50];}
    }]
  ]){
    const raw=save(key);edit?.(raw.run.company);
    const s=raw.run.company;
    if(to==='open'){
      s.echoes=s.lifetime;s.places=bestPlaces(s);
      for(const j of s.jobs){
        if(j.job!==target)j.rehearsal.points=0;
        j.rehearsal.record=100;
      }
      s.echoes=Math.ceil(s.jobs[target-1].earnedEchoes*.005);
    }else if(to==='buyAll')raw.run.roles[n].guidedShow=true;
    else s.echoes=0;
    if(n>1 && to!=='lesson')s.jobs[n-1].showBest=85;
    if(to==='helper')s.jobs[s.job-1].showBest=85;
    raw.run.manual={encore:5,tour:5,school:5,open:5};raw.run.shows=raw.run.buys=5;
    const p=await load(raw);
    if(n===1)p.goPage('stage');
    else{p.goPage('parts');p.press('partTitle');p.get('rigs').children[n-1].children[0].click();p.idle();}
    if(n===1 && to==='open'){
      // A funded opening stays actionable alongside the new debut.
      assert.equal(p.get('climb').dataset.to,'show');
      assert.ok(!p.get('openingRow').hidden);
      const before=p.state().run.company.jobs[0].rehearsal.record;
      p.press('open');
      assert.ok(p.state().run.company.jobs[0].rehearsal.record>before);
      continue;
    }
    if(to==='helper')assert.equal(p.get('climb').dataset.to,'placeBest');
    else assert.equal(p.get('climb').dataset.to,to,key+' '+n+' '+p.get('climb').textContent);
    p.press('climb');
    const h=p.state().run;
    if(to==='show'){
      assert.equal(h.job,target);assert.equal(h.mode,'production');assert.ok(h.showOffer.amount>0);
      continue;
    }
    if(to==='buyAll'){
      assert.ok(h.company.gear.seats>s.gear.seats);
      assert.ok(rate(h.company)>rate(s));
    }
    if(to!=='lesson' && to!=='part')assert.ok(h.screen!=='play',to);
    if(['buyer','trick'].includes(to)){
      const row=p.get(to==='buyer'?'wares':'tricks').children[0];
      assert.equal(row.children[1].dataset.next,'yes');
    }
    if(to==='part'){
      assert.equal(h.job,target);
      assert.equal(h.screen,'play');assert.equal(h.mode,'learn');
    }
    if(to==='lesson'){through(p);assert.equal(p.state().run.mode,'learn');}
    if(['trick','buyer'].includes(to))assert.ok(p.get('drawer').open && !p.get('starShop').hidden);
    if(['encore','tour','school'].includes(to))assert.equal(p.get(({encore:'reset',tour:'loft',school:'classReset'})[to]).dataset.target,to);
    if(to==='helper'){
      assert.equal(p.get('house').dataset.page,'stage');
      assert.ok(rate(h.company)>rate(s));
    }
    if(target>1)assert.equal(+p.get('partTitle').dataset.job,target);
    if(to==='open'){
      assert.ok(!p.get('drawer').open && !p.get('openingRow').hidden);
      assert.equal(p.get('openingRow').dataset.current,'yes');
      const before=h.company.jobs[target-1].rehearsal.record;
      p.press('open');
      assert.ok(p.state().run.company.jobs[target-1].rehearsal.record>before);
    }
  }
});
test('C Street NEXT before 6 sparks',async()=>{
  const raw=invitationBoundary(),s=raw.run.company;
  raw.run.manual.open=5;raw.run.shows=5;s.places=bestPlaces(s);s.echoes=0;s.jobs[5].showBest=85;
  for(const j of s.jobs)j.rehearsal.points=0;
  for(const key of ['encore','tour','school'])s[key].gross=0;
  const p=await load(raw,320,568);p.click('street');
  assert.match(p.get('climb').textContent,/Opening night/);
  p.press('climb');
  assert.equal(p.state().run.screen,'house');
  assert.equal(p.get('house').dataset.page,'parts');
  assert.equal(p.get('openingRow').dataset.current,'yes');
  assert.match(p.get('openingName').textContent,/^Opening night: 6 more sparks · about \d+ shows?$/);
  assert.ok(!p.get('sparks'));
  assert.ok(p.get('open').disabled && !p.get('open').hidden);
  p.press('library');
  assert.match(tree(p.get,'archive')[0].label,/Street sparks · ~[\d.]+ a show (?:at a fair telling|at \d+\/100).*record.*\+[\d.]+% income/i);
});
test('D Run waits for a new lamp press beyond the former 2.45 second end',()=>{
  const sim=street.create({mode:'production',seed:22,set:street.sets(22,8,'loft')});
  sim.step({...street.primary(sim.view()),down:true});
  for(let i=0;i<180 && !sim.done();i++)sim.step({down:false});
  assert.ok(!sim.done() && sim.view().phase==='ready' && !sim.view().tickCount);
});
for(const job of ['street','lamp','bite','call'])test('D '+job+' stray pointer',async()=>{
  const p=await load(save());p.click(job);through(p);p.click('perform');through(p);
  const tap=el=>{p.event('down',207,el,673);p.frame();p.event('up',207,el,673);};
  tap(document.body);tap(p.get('stage'));p.frames(320);
  assert.equal(p.state().run.screen,'play');
  assert.ok(!p.state().result);
  assert.equal(p.get('stage').dataset.armed,'yes');
  if(job==='street'){
    const samples=p.state().run.company.jobs[5].scores;
    tap(p.get('stage'));p.frames(240);
    assert.equal(p.state().run.screen,'play');
    assert.equal(p.state().scene.moves.length,0);
    assert.deepEqual(p.state().run.company.jobs[5].scores,samples);
    assert.ok(!p.state().result);
  }
});
test('E 60 / 75 / 90',()=>assert.deepEqual([55,59,60,74,75,89,90,100].map(trickBand),[0,0,1,1,2,2,3,3]));
test('E gold is replay only',async()=>{
  const raw=save(),s=raw.run.company;
  s.bands.fill(3,0,s.completed+1);
  const p=await load(raw);p.press('stars');
  assert.equal(p.get('stars').dataset.pays,'yes'); // First shows still pay.
  for(const r of p.get('tricks').children)assert.match(r.children.at(-1).getAttribute('aria-label'),/replay/i);
});
test('F ten purchases ease together',()=>{
  const frame={c:environment()('stage').getContext('2d'),w:320,h:200,hud:1};
  let width;
  const scene={job:2,heard:{},thumb:(_,b)=>width=b.w,reels:false,plan:{deck:160,top:25}};
  const s=company();s.gear.cloth=0;
  function draw(t,motion='full'){
    paintHouse(frame,s,{},t,{look:'a',motion},'',0,null,scene);
    return width;
  }
  const a=draw(0);
  for(let n=1;n<=10;n++){s.gear.cloth=n;assert.equal(draw(.01),a);}
  const b=draw(.21), c=draw(.41);
  assert.ok(a<b && b<c);assert.equal(draw(.8),c);
  s.gear.cloth=0;assert.equal(draw(.81,'reduced'),a);
});
test('F visible viewport and G inner reach',()=>{
  const css=readFileSync(new URL('style.css',import.meta.url),'utf8');
  assert.ok(/#theatre\s*\{[^}]*position:\s*fixed[^}]*100dvh/.test(css));
  assert.match(css,/#openingRow\s*\{[^}]*scroll-margin/);
});
test('G Call direction and correction',()=>{
  const guide=rehearsal(call,{seed:12,set:call.sets(12,1)});
  for(let i=0;i<150;i++)guide.step({down:false});
  assert.match(guide.message,/Your turn\. Flick (left|right|up|down)\./);
  const p={...guide.hand,down:true}, d=guide.message.match(/Flick (\w+)/)[1];
  guide.step(p);guide.step({down:false,x:p.x+({left:.2,right:-.2}[d]??0),y:p.y+({up:.2,down:-.2}[d]??0)});
  assert.match(guide.message,/wrong direction/i);
  assert.ok(guide.message.includes(d));
});
test('0.36.0 keeps the existing company and rates',()=>{
  const s=company();
  assert.deepEqual(restore({...s,version:'0.36.0'}),restore(s));
});
test('Opening night quotes the current six records once, with one action',async()=>{
  const raw=save('opening-night-ready');
  // With no Screen bonus the unrounded gain is 1.0629508…
  raw.run.company.gear.cloth=0;
  raw.run.manual.open=3;raw.run.company.jobs[3].rehearsal.points=751;
  const p=await load(raw,414,774);
  assert.match(p.get('openingName').textContent,/^Opening night · \+6\.3% income$/);
  assert.ok(!p.get('sparks'));
  assert.match(p.get('open').textContent,/Open · .+ echoes · 751 sparks/);
  assert.equal(tree(p.get,'openingRow').filter(x=>x.control).length,1);
  assert.equal(parseFloat(p.get('openingRow').style['--fill']),100);
  assert.ok(!p.get('open').disabled);
});
test('School needs a level, warns on lost pay and suppresses equal rounded rates',async()=>{
  const raw=save(),s=raw.run.company;
  raw.run.moves=3;s.gear={wicks:1,cloth:0,seats:60};
  s.places={wicks:0,cloth:0,seats:0};
  const p=await load(raw);p.goPage('school');
  const [light,screen,seats]=p.get('pupils').children;
  const detail=row=>row.children[0].children[1];
  assert.ok(screen.hidden);assert.match(p.get('lockedPosts').textContent,/Screen/);
  assert.ok(screen.children[1].disabled && screen.children[2].disabled);
  assert.ok(rate({...s,places:{...s.places,wicks:1}})<rate(s));
  assert.match(detail(light).textContent,/^−[\d.]+ a second$/);
  assert.ok(detail(light).classList.contains('loss') && light.children[2].disabled);
  assert.match(detail(seats).textContent,/^\+[\d.]+ a second$/);
  assert.ok(!detail(seats).classList.contains('loss') && !seats.children[2].disabled);
  assert.equal(W.frame.loss(17.3-17.26),'+1: −0.04 a second');
  assert.equal(W.frame.plusRate(W.number(17.3),W.number(17.26)),'+1: no change yet');
});
test('Rebuilding a cleared prop restores access to its assigned helpers',async()=>{
  const raw=save(),s=raw.run.company;
  s.places={wicks:0,cloth:s.apprentices,seats:0};
  for(const level of [null,'gear','lasting']){
    s.gear.cloth=+(level==='gear');s.lasting.cloth=+(level==='lasting');
    const p=await load(raw);p.goPage('school');
    const [,minus,plus]=p.get('pupils').children[1].children;
    assert.equal(p.state().run.company.places.cloth,s.apprentices);
    assert.equal(minus.disabled,false);
    assert.ok(plus.disabled);
  }
});
for(const {name,run} of cases){
  try{await run();console.log('PASS',name);}
  catch(e){console.error('FAIL',name,e.message.slice(0,220),e.stack.split('\n').find(line=>line.includes('owner35-check')));process.exitCode=1;}
}
