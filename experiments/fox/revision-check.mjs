import assert from 'node:assert/strict';
import {page,through} from './harness.mjs';
import {oldSave} from './fixtures.mjs';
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

try {
  await previews();
  climb();
  monotonic();
} finally {Date.now=clock;}
