// Exercise the installed listeners. Node EventTarget rethrows on the next turn.
import assert from 'node:assert/strict';
import {classicPage as page,through,trace} from './harness.mjs';
const previewHouse=cb=>freshHouse(cb,new Map([['fox:set:buying','previewFirst']]));
import {freshHouse,oldSave} from './fixtures.mjs';
import {handFor} from './page-bot.mjs';
import {readPage} from './attention.mjs';
import * as bird from './jobs/bird/rules.js';
import * as moon from './jobs/moon/rules.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {player} from './jobs/bird/players.js';
import {words as W} from './text.js';
import {breeze} from './jobs/bird/flight.js';
import {quality} from './take.js';
import {opening} from './opening-route.mjs';
import {act,rate,step,telling,purchaseQuote,resetQuote,liveUnit} from './sim.js';

const old=oldSave(), clock=Date.now;
Date.now=()=>old.at;
const load=async data=>{
  const p=await page(414,725,data instanceof Map?new Map(data):JSON.stringify(data));
  through(p);p.idle();
  return p;
};
function buttons(p){
  const found=new Map();
  readPage(p.get,[],(el,tag,id)=>{
    if(tag==='button'&&!el.disabled && (!p.get('sheet').open || ['advanced','readNext','audience','history','restart','closeBook','back','leave'].includes(id) || !id && el.dataset.coin==null))
      found.set(id || el.dataset.ticket || (el.dataset.coin!=null?'coin'+el.dataset.coin:el.dataset.index?'pupil'+el.dataset.index:'button'+found.size),el);
  });
  return found;
}
const press=(p,id)=>{
  const el=buttons(p).get(id);
  assert.ok(el,'missing '+id+' among '+[...buttons(p).keys()]);
  el.click();p.idle();
};
async function listeners(){
  const errors=[],onError=e=>errors.push(e);
  process.on('uncaughtException',onError);
  process.on('unhandledRejection',onError);
  const check=async()=>{
    await new Promise(resolve=>setImmediate(resolve));
    if(errors.length)throw errors[0];
  };
  try{
    const p=await load(old);
    for(const post of ['bird','seats']){
      for(const id of ['nell','pupil1',post])press(p,id);
      await check();
      assert.equal(p.state().run.assignments[0],post);
      assert.match(p.get('sale').textContent,/Echoes · .+ → .+ · Bird · Sparks (?:100% → 128%|128% → 100%)/);
      assert.ok(!p.get('sale').hidden);
      assert.ok(p.state().run.company.places[post]>0);
    }
    press(p,'spools');
    const oldScore=parseInt(p.get('usedScore').textContent), newScore=parseInt(p.get('newScore').textContent);
    assert.equal(p.get('assign').classList.contains('primary'),newScore>oldScore);
    assert.equal(p.get('cancel').classList.contains('primary'),newScore<=oldScore);
    const oldId=p.state().run.company.jobs[0].take.id;
    press(p,newScore>oldScore?'assign':'cancel');
    await check();
    assert.equal(p.state().run.company.jobs[0].take.id===oldId,newScore<=oldScore);
    const migrated=(await load(old)).state();
    Object.assign(migrated.run.company,{echoes:89500000,applause:2,bookings:2,stars:999});
    // Spendable echoes alone do not qualify a company for the Tour.
    for(const id of ['encore','tour','school'])migrated.run.company[id].gross=89500000;
    migrated.run.company.jobs[0].rehearsal.points=30000;
    migrated.run.company.auto.encore=true;
    migrated.run.company.orders.encore={when:'gain',value:9999};
    migrated.run.company.classes[0].size++;
    migrated.run.company.apprentices++;
    migrated.run.assignments.push(null);
    const fresh=await previewHouse();
    fresh.frames(360);
    assert.ok(fresh.get('troupe').hidden);
    fresh.press('nell');fresh.press('dismiss');fresh.frame();
    assert.ok(!fresh.get('troupe').hidden);
    const paths=['','troupe','nell','spools','nell pupil1','troupe moon','troupe bird','wicks','cloth','seats',
      'settings','settings advanced','settings advanced history','settings advanced audience','curtain',
      ...['encore','tour','school','open'].map(k=>'curtain '+k)];
    for(const [name,data] of [['fresh',fresh.store],['migrated',migrated]]){
      let count=0;
      const visited=new Set();
      for(const path of paths){
        const enter=async()=>{
          const q=await load(data);
          if(name==='fresh'){q.frames(180);through(q);}
          globalThis.confirm=()=>false;
          for(const id of path.split(' ').filter(Boolean)){
            if(!buttons(q).has(id))return;
            press(q,id);through(q);
          }
          return q;
        };
        const base=await enter();
        if(!base)continue;
        for(const id of buttons(base).keys()){
          // Repeat controls with a different target exercise different code.
          if(visited.has(id) && !(path.startsWith('curtain ') && ['reset','planOrder'].includes(id))
            && !(path.startsWith('troupe ') && id==='perform')
            && !(path.endsWith('nell pupil1') && ['moon','bird','bite','wicks','cloth','seats'].includes(id)))continue;
          visited.add(id);
          const q=await enter();
          press(q,id);q.frame();await check();count++;
        }
      }
      // One-press buying exposes separate preview controls inside Parts.
      const source=await load(data);
      const quick=new Map(source.store);
      quick.set('fox:set:buying','quickBuy');
      for(const id of ['inspectLight','inspectScreen','inspectSeats']){
        const q=await load(quick);
        if(name==='fresh'){q.frames(360);through(q);}
        press(q,'troupe');
        if(!buttons(q).has(id))continue;
        press(q,id);q.frame();await check();
        assert.ok(!q.get('pocket').hidden);
        visited.add(id);count++;
      }
      console.log('PASS listener walk',name,count,[...visited].join(' '));
      for(const id of ['perform','lightWick','dismiss','history',...(name==='migrated'?
        ['cancel','pupil1','inspectLight','inspectScreen','inspectSeats','trick','loft','square','planOrder','reset','maxLight']:[])])assert.ok(visited.has(id),id);
    }
  }finally{
    process.off('uncaughtException',onError);process.off('unhandledRejection',onError);
  }
}
function monotonic(){
  function fly(release,wobble,arc,options){
    const sim=bird.create(options),hand=player(0,0,{stop:true,release,wobble,arc});
    let pushes=0;
    while(!sim.done()){
      sim.step(hand(sim));
      const g=sim.view();
      if(g.t===g.f.land+48)pushes+=g.pumps;
    }
    const r=sim.result();
    return {...r.parts,pushes,hits:r.hits,score:Math.round(100*quality(r.parts))};
  }
  const a=fly(5,.022,.01),b=fly(9,.020,-.01);
  assert.ok(a.landing>=b.landing && a.rhythm>b.rhythm && a.pushes<b.pushes && a.hits>=b.hits,JSON.stringify([a,b]));
  assert.ok(a.score>=b.score,'clean '+a.score+' below sloppy '+b.score);
  const lesson={mode:'learn',set:{...bird.sets(12,1),weather:true}};
  const c=fly(2,.022,.01,lesson),d=fly(2,.022,-.01,lesson);
  assert.equal(c.landing,d.landing);
  assert.equal(c.rhythm,d.rhythm);
  assert.ok(c.pushes<d.pushes && c.hits===d.hits && c.score>d.score,JSON.stringify([c,d]));
  const sim=bird.create(lesson),hand=player(0,0,{stop:true}),g=sim.view(),f=g.f;
  while(g.t<f.onset-60)sim.step(hand(sim));
  assert.equal(g.warning,Math.sign(f.squall));
  assert.ok(g.warning);
  while(g.t<f.onset+50)sim.step(hand(sim));
  assert.ok(Math.abs(g.air-breeze({...f,squall:0},g.t))>=.03);
  const other=bird.create({...lesson,set:{...bird.sets(12,2),weather:true}});
  assert.notEqual(f.to,other.view().f.to);
  const schedule=(seed,sky)=>{
    const flight=bird.create({mode:'learn',seed,set:{...bird.sets(seed,1),weather:true,sky}});
    const {wind,onset,squall,beat}=flight.view().f;
    return JSON.stringify([wind,onset,squall,beat]);
  };
  assert.equal(schedule(12,1),schedule(12,1));
  assert.notEqual(schedule(12,1),schedule(12,2));
  assert.equal(new Set([11,12,13].map(seed=>schedule(seed,1))).size,3);
  // No movement at the first push, 60 ticks into the flight.
  const stuck=bird.create(lesson);
  for(let i=0;i<60+720 && !stuck.done();i++)stuck.step({x:0,down:true});
  assert.ok(stuck.done() && !stuck.result().passed && stuck.result().tip==='stalled');
  console.log('PASS bird',a,b,c,d);
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<=.03*Math.abs(y)+1e-8,x+' preview vs '+y+' credited');
// Drive the real ring route. Miss two pictures per passage and retain
// a small tracking error on the other five. Do not round the work for pay.
function referenceShow(n){
  const sim=moon.create({mode:'production',set:moon.sets(12,n)});
  for(let t=0;t<8000 && !sim.done();t++){
    const {set,t:tick}=sim.view(), next=tick+1;
    const miss=set.gusts.some(({peak},i)=>[3,6].includes(i) && next>=peak-7 && next<peak+33);
    const shift=windowAt(set,next)-wind(set,next)+(miss?1.18:.303);
    sim.step({x:.5+shift/10,down:tick<set.third-13});
  }
  assert.ok(sim.done());
  const r=sim.result();
  assert.ok(r.passed && r.hits===15 && r.streak===3);
  assert.equal(r.creditedSeconds,78);
  assert.ok(Math.abs(r.banked-18)<.01);
  assert.equal(Math.round(100*quality(r.parts)),62);
  return r;
}
async function previews(){
  const shows=[1,2,3,4,5].map(referenceShow);
  const {states}=opening();
  states.push((await load(old)).state().run.company);
  assert.equal(states.length,5);
  for(const state of states){
    for(const item of ['wicks','cloth','seats']){
      const q=purchaseQuote(state,item), [helper,own]=q.rows;
      assert.ok(own.delta>0 || helper.delta>0,'empty offer '+item);
      for(const side of ['from','to']){
        const s=structuredClone(state);
        if(side==='to'){s.echoes+=q.cost;assert.ok(act(s,{type:'buy',item}));}
        const copy=structuredClone(s),wallet=copy.echoes;
        step(copy,.1);near(helper[side],(copy.echoes-wallet)*10);
        const unit=liveUnit(s), prior=s.personal??0;
        if(!s.jobs[0].student)telling(s,.8);
        else {
          const {seconds,creditedSeconds,banked,streak}=shows[(s.liveShows??0)%shows.length];
          step(s,seconds);
          assert.ok(act(s,{type:'production',job:1,seconds,creditedSeconds,banked,streak,openingRate:unit}));
        }
        near(own[side],s.personal-prior);
      }
    }
  }
  console.log('PASS five payout states × three props before and after');
}
function climb(){
  const {states}=opening(), s=states[2],q=resetQuote(s,'encore',1);
  assert.ok(q && q.purchases?.length,'bow has no repurchase path');
  assert.ok(act(s,{type:'encore'}));
  let t=0;
  const check=structuredClone(s);
  while(rate(check)<=q.before && t<90){step(check,1);t++;}
  assert.ok(rate(check)>q.before);
  assert.ok(q.rebuildSeconds>0 && q.rebuildSeconds<=90);
  for(let elapsed=0;elapsed<q.rebuildSeconds;elapsed+=60){
    const openingRate=liveUnit(s);
    step(s,60);
    assert.ok(act(s,{type:'production',job:1,seconds:60,streak:3,banked:12,openingRate}));
  }
  for(const {item,count} of q.purchases){
    assert.ok(act(s,{type:'buy',item,count}));
  }
  assert.ok(rate(s)>=q.sameProps*.999);
  console.log('PASS first offered bow passes prior rate after',t,'seconds');
}
async function stage(){
  const p=await page(320,568);
  p.click('begin');through(p);p.frame();
  p.frames(225);
  assert.equal(p.get('line').textContent,W.nanRule);
  assert.deepEqual(trace(p.frame).filter(([op,t])=>op==='fillText' && W.numbers.includes(t)).map(o=>o[1]),W.numbers);
  p.frames(256);
  assert.equal(p.get('stage').dataset.example,'');
  p.event('down',160);p.frames(80);p.event('up',160);p.frames(4);
  assert.equal(p.get('line').textContent,W.keepHolding);
  assert.equal(p.state().run.rounds,0);
  assert.ok(p.get('card').hidden);
  p.event('down',160);p.frames(140);p.event('up',160);p.frames(165);through(p);
  assert.ok(p.get('scores').hidden && p.get('missedKnocks').hidden && p.get('resultGoal').hidden);
  assert.equal(p.get('payout').textContent,'No echoes.');
  p.click('go');p.event('down',160);p.frames(140);p.event('up',160);p.frames(165);through(p);
  assert.ok(!p.get('missedKnocks').hidden && p.get('missedKnocks').children.length===3);
  assert.equal(p.get('scores').hidden,false);
  assert.deepEqual(p.get('scores').children.map(el=>[el.textContent,el.getAttribute('role')]),
    [['Smooth hold','meter'],['Release timing','meter']]);
  for(const el of p.get('scores').children){
    assert.equal(el.children[0].tag,'i');
    assert.equal(el.children[0].style['--fill'],el.getAttribute('aria-valuenow')+'%');
  }
  const miss=await page(320,568);
  miss.click('begin');through(miss);miss.frames(481);
  miss.event('down',160);miss.event('move',319);miss.frames(1250);
  miss.event('up',319);miss.frames(180);through(miss);
  assert.match(miss.get('verdict').textContent,/^0 of 100/);
  assert.ok(!miss.get('payout').dataset.equation);
  assert.equal(miss.get('payout').textContent,'No echoes.');
  assert.match(miss.get('kind').textContent,/right of the ring|Too soon/);
  const product=/^(\d+) grade × (\d+) listeners(?: × (\d+(?:\.5)?) Prop levels \+ 1)? = (\d+) echoes(?: · Step (10|[1-9]) of 10 · (?:Score \d+ for the next grade|Top grade!))?$/;
  let start;
  await previewHouse(page=>{
    const payout=page.get('payout');
    const {rounds,change,company}=page.state().run;
    assert.doesNotMatch(payout.getAttribute('aria-label'),/1 · 12 · 40 · 65 · 80/);
    assert.equal(page.get('verdict').textContent.includes('Best 93'),rounds>1);
    if(!page.get('pocket').hidden && !page.get('lightWick').hidden){
      assert.ok(company.echoes>=5);
      assert.equal(page.get('lightWick').textContent,'Light · 5 echoes · next telling pays +100%');
    }
    if(rounds<3){
      assert.ok(!payout.dataset.equation && !payout.hidden);
      assert.equal(payout.getAttribute('aria-label'),'+'+change.lesson.bonus+' echoes');
      return;
    }
    const match=payout.getAttribute('aria-label').match(product);
    assert.ok(match && !payout.hidden && payout.dataset.equation==='yes');
    const score=parseInt(page.get('verdict').textContent);
    const factor=Math.min(10,1+Math.floor(score/10));
    assert.equal(Number(match[1]),factor);
    assert.equal(+payout.children[0].children[0].textContent,factor);
    assert.equal(match[5],rounds===3?String(factor):undefined);
    assert.equal(+match[2],change.beforeAudience);
    assert.equal(Number(match[3]??1),1+change.levels);
    assert.equal(+match[4],factor*match[2]*(match[3]??1));
    assert.equal(+match[4],change.lesson.bonus);
    assert.ok(page.get('advice').hidden);
    start=new Map(page.store);
  });
  // Independent receipt oracle. Read the painted audience, score and shop
  // level. A consistent but wrong duplicate of the saved quote must fail.
  let lamps=0, checked=0;
  await previewHouse(p=>{
    const line=p.get('payout').getAttribute('aria-label');
    const sum=line.match(product);
    if(sum){
      // Count window frames painted by kitchen.windowFaces, independent
      // of the payment text. There must be no second numeric caption.
      const paint=trace(p.frame);
      assert.ok(!paint.some(([op,label])=>op==='fillText' && /^\d+ listeners?$/.test(label)));
      const count=paint.filter(([op,x,y,w,h])=>op==='fillRect' && x<0 && w===-2*x &&
        Math.abs(h/w-3.35/2.38)<1e-8).length;
      const score=parseInt(p.get('verdict').textContent);
      assert.equal(count,+sum[2]);
      const rank=Math.min(10,1+Math.floor(score/10));
      assert.equal(rank,+sum[1]);
      assert.equal(Number(sum[3]??1),1+lamps);
      assert.equal(+sum[4],(1+lamps)*rank*count);
      if(lamps)checked++;
    }
    if(!lamps && !p.get('pocket').hidden && !p.get('lightWick').hidden){
      p.click('lightWick');p.click('lightWick');
      lamps=+p.get('lightWick').dataset.level;
      assert.equal(lamps,1);
      p.click('shutShop');through(p);
    }
  });
  assert.ok(checked>0);
  const example=await load(start);
  const run=example.state();
  Object.assign(run.run.company,{recent:[35,40,60],listeners:5});
  const shop=await page(320,568,JSON.stringify(run));
  shop.click('begin');through(shop);shop.click('lightWick');shop.frame();
  assert.equal(shop.get('shopPrice').textContent,'5 echoes');
  assert.equal(shop.get('propPrice').textContent,'then 10 echoes');
  assert.ok(!shop.get('playerGain').hidden);
  assert.match(shop.get('playerGain').textContent,/^25 → 50$/);
  const floor=await load(start);
  floor.click('begin');through(floor);
  assert.equal(floor.get('go').textContent,W.passRod);
  assert.ok(floor.get('go').classList.contains('primary') && !floor.get('teachHint').hidden);
  floor.click('go');through(floor);
  const captions=new Map();
  for(let n=0;floor.get('stage').dataset.scene==='replay';n++){
    assert.ok(n<800);
    const line=floor.get('habit').textContent;
    captions.set(line,(captions.get(line)??0)+1);
    // The glad listener face has its own tilt, distinct from the hand.
    if(n===419)assert.ok(trace(floor.frame).some(([op,a])=>op==='rotate' && a===-.09),'Nell missing');
    else floor.frame();
    through(floor);
  }
  assert.deepEqual([...captions.keys()],[W.nervous,W.copiedWind,W.copiedEnd,W.stumble]);
  assert.ok([...captions.values()].every(t=>t>=150));
  assert.equal([...captions.values()].reduce((a,b)=>a+b),780);
  floor.frames(360);
  floor.click('wicks');floor.click('lightWick');through(floor);
  const data=floor.state();
  data.run.pause=true;
  // The first bow can already be ahead in a small room. Fill a hall
  // like the critic's, where the rate initially falls.
  data.run.company.listeners=11;
  data.run.company.encore.gross=data.run.company.lifetime=3400;
  const dip=resetQuote(data.run.company,'encore',1);
  assert.ok(dip.before>dip.after);
  const theatre=await load(floor.store);
  theatre.click('playNext');through(theatre);
  theatre.frame();
  assert.equal(theatre.get('line').textContent,W.ride);
  assert.ok(theatre.get('setBar').hidden);
  const actions=new Set();
  for(let frame=0;frame<295;frame++){
    actions.add(theatre.get('line').textContent);
    theatre.frame();
  }
  assert.deepEqual([...actions],[W.ride]);
  assert.equal(theatre.get('stage').dataset.example,'rings');
  theatre.frames(6);
  assert.equal(theatre.get('stage').dataset.example,'');
  const q=await load(data);
  q.frames(360);through(q);
  assert.match(q.get('playNext').textContent,/^Show the Moon · about [0-9]/);
  q.click('encore');through(q);q.click('reset');through(q);q.frames(180);through(q);
  if(q.get('returnChart').open)q.click('closeChart');
  q.frame();
  assert.match(q.get('playNext').textContent,/^Show the Moon · about [0-9]/);
  assert.equal(q.get('tryPart').textContent,'Bird lesson');
  assert.ok(!q.get('tryPart').hidden && !q.get('moonTale').hidden);
  assert.ok(!q.get('climb').hidden,q.get('climb').textContent);
  assert.equal(q.get('climb').textContent,W.catchHelp);
  q.frames(421);
  assert.match(q.get('climb').textContent,/Catching up · \d+%/);
  assert.equal(q.get('climb').dataset.catching,'yes');
  q.click('troupe');q.press('moon');
  assert.ok(q.get('rooms').hidden);q.frame();
  assert.match(q.get('playNext').textContent,/^Show the Moon · about [0-9]/);
  assert.ok(!q.get('playNext').dataset.fresh);
  const saved=q.state();
  q.click('troupe');q.press('moon');q.press('troupe');
  assert.match(q.get('perform').textContent,/^Show the Moon · about [0-9]/);
  q.click('dismiss');q.click('troupe');q.press('bird');through(q);
  assert.equal(q.get('stage').dataset.scene,'play');
  assert.equal(q.get('stage').dataset.job,'bird');
  assert.ok(q.state().run.chapters.includes('bird'));
  for(let i=0;i<500 && q.get('stage').dataset.guide==='show';i++)q.frame();
  q.frames(210);
  q.frame();assert.ok(W.moves[1].includes(q.get('moveCue').textContent));
  assert.ok(q.get('showFlight').hidden);
  q.frames(100);
  assert.ok(!q.get('showFlight').hidden);
  q.press('showFlight');q.frame();
  assert.equal(q.get('stage').dataset.guide,'show');
  q.frames(900);through(q);
  assert.equal(q.get('stage').dataset.scene,'card');
  assert.equal(q.get('go').textContent,W.goHome);
  assert.ok(!q.get('retry').hidden && !q.get('payout').hidden);
  assert.equal(q.state().result.passed,false);
  assert.equal(q.state().result.tip,'stalled');
  assert.equal(q.state().run.change.liveEchoes,0);
  assert.equal(q.get('payout').textContent,'Your lesson · no pay');
  assert.equal(q.get('retry').textContent,'Repeat the lesson');
  assert.equal(q.get('practise').textContent,'Try that bit');
  q.press('practise');q.frame();
  assert.equal(q.get('loop').dataset.drill,'yes');
  q.press('stopLoop');q.frame();
  q.press('go');through(q);
  assert.equal(q.get('stage').dataset.scene,'house');
  assert.equal(q.get('tryPart').textContent,'Bird lesson');
  assert.match(q.get('playNext').textContent,/^Show the Moon · about /);
  const sky=q.state().run.set.sky;
  q.press('tryPart');through(q);
  assert.notEqual(q.state().run.set.sky,sky);
  const back=await load(saved);
  back.frames(10);through(back);
  assert.match(back.get('playNext').textContent,/^Show the Moon · about [0-9]/);
  assert.equal(back.get('climb').dataset.catching,'yes');
  for(let i=0;i<100 && back.get('climb').dataset.catching==='yes';i++){
    assert.ok(!back.get('climb').hidden);
    back.frames(60);through(back);
  }
  assert.ok(!back.get('climb').dataset.catching);
  console.log('PASS Nan, short press, three marks, Nell, rings, Parts, bird hint, ghost, timeout, receipt and exit');
}
async function receipts(){
  const data=(await previewHouse()).state();
  const s=data.run.company;
  s.encore.gross=s.lifetime=3400;s.listeners=8;
  const p=await load(data),{get}=p;
  const tap=id=>{p.press(id);through(p);};
  p.frames(360);through(p);p.click('encore');through(p);p.click('reset');through(p);
  p.frames(180);through(p);
  if(get('returnChart').open)tap('closeChart');
  p.frame();
  function play(){
    const hand=handFor(p.state(),414,725,p.event);
    for(let i=0;get('card').hidden && i<14000;i++){hand();p.frame();through(p);}
    assert.ok(!get('card').hidden);
    return p.state().run.change;
  }
  tap('tryPart');
  for(let i=0;i<2;i++){
    assert.equal(play().liveEchoes,0);
    assert.equal(get('payout').hidden,i===1);
    if(!i)assert.equal(get('payout').textContent,'Your lesson · no pay');
    assert.equal(get('retry').textContent,'Repeat the lesson');
    assert.match(get('go').textContent,/^Practice up to /);
    tap(i?'go':'retry');
  }
  const practice=play(),best=parseInt(get('verdict').textContent,10);
  assert.equal(p.state().run.company.jobs[1].student,undefined);
  assert.equal(get('go').textContent,W.teachHelper('Helper Pip'));
  assert.match(get('receipt').textContent,/^Helper Nell earned .*Already counted\.$/);
  assert.equal(get('go').textContent,'Let Helper Pip watch this one');
  assert.ok(practice.liveEchoes>=practice.waiting*(.5+best/100));
  tap('go');
  for(let i=0;i<100 && get('stage').dataset.scene==='replay';i++){p.frames(60);through(p);}
  p.click('troupe');p.press('bird');p.press('troupe');
  assert.equal(get('bird').getAttribute('aria-label'),
    'Bird · Best '+best+' · '+W.actionPay(get('perform').textContent.split(' ').at(-1)));
  tap('perform');
  for(let i=0;i<6;i++){
    const c=play();
    assert.equal(c.bill.count,Math.min(8+i,12));
    assert.equal(c.bill.reach,[.84,.84,1.25,1.66,2.12,2.12][i]);
    assert.ok(get('factor').textContent.startsWith(c.bill.count+' listeners ×'+c.bill.reach+' · Level '));
    assert.equal(c.liveEchoes,c.bill.total);
    assert.match(get('retry').textContent,/^Show · about /);
    assert.ok(get('verdict').textContent.endsWith('Best '+best));
    if(i<5)tap('retry');
  }
  console.log('PASS two Bird lessons, first helper, shared Best, equal forecasts and six Show receipts');
}
try{
  for(const test of [listeners,previews,climb,monotonic,stage,receipts]){
    if(process.argv[2]&&process.argv[2]!==test.name)continue;
    await test();
  }
}finally{Date.now=clock;}
