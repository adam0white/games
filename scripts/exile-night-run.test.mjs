import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { geography, roll } from '../experiments/exile/frontier/valley.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { riverVisit } from '../experiments/exile/frontier/art/river.js';

function bank(difficulty='road',time=3000){
  const w=createWorld({seed:7,difficulty}),p=addPlayer(w,'p1');
  const pool=geography(w.seed).nodes.find(q=>q.kind==='fish');
  Object.assign(p,{x:pool.x-2,z:pool.z});
  w.dayTime=w.tick=time;
  return {w,p,key:pool.key};
}
function lights(w,p,reduced){
  let points=0;
  const fx={point(x,y,z,color,opacity){if(opacity>0)points++;},strip(){}};
  riverVisit(w.seed)(w,p,.05,false,reduced,fx);
  return points;
}
const cast=(w,p,key)=>command(w,p.id,{kind:'gather',key});
const label=(w,p,key)=>interactions(w,p).find(q=>q.kind==='gather'&&q.key===key)?.label;

test('rising trout, the cast prompt and the timing agree in each season and weather',()=>{
  for(const [season,weather,time,rising] of [
    ['spring','clear',3000,true],['summer','rain',3000,true],['autumn','mist',3000,true],
    ['winter','clear',3000,false],['winter','snow',3000,false],['summer','storm',3000,false],
    ['spring','clear',0,false],['spring','clear',5316,true],['spring','clear',5317,false],
  ]){
    const {w,p,key}=bank('road',time);
    Object.assign(w,{season,weather});
    assert.equal(lights(w,p,false)>0,rising);
    assert.equal(lights(w,p,true),0);
    assert.equal(label(w,p,key),rising?'Cast into the run':'Cast a line');
    const usual=Math.ceil(HZ*(1.2+roll(w.seed,w.tick,key)*1.54));
    assert.ok(cast(w,p,key).ok);
    const delay=p.work.nibble-w.tick;
    assert.ok(rising?delay>0&&delay<usual:delay===usual);
    assert.equal(p.until-p.work.nibble,Math.round(HZ*(rising?2.8:1.44)));
  }
});

test('a cast just before first light keeps its longer window across reload, with one catch per shoal',()=>{
  const {w,p,key}=bank('road',0),b=addPlayer(w,'p2');
  while(w.tick<5316)tick(w);
  Object.assign(b,{x:p.x,z:p.z});
  const stock=p.bag.fish;
  assert.ok(cast(w,p,key).ok);
  assert.equal(cast(w,b,key).ok,false);
  const deadline=p.work.nibble+Math.round(HZ*2.8);
  const resume=restore(JSON.stringify(w));
  for(const v of [w,resume]){
    while(v.tick<deadline-1)tick(v);
    const q=v.players.p1;
    assert.ok(command(v,q.id,{kind:'reel'}).ok);
    assert.equal(q.bag.fish,stock+2);
    assert.equal(v.regrow[key],v.tick+Math.round(.35*v.dayLength));
    assert.equal(cast(v,v.players.p2,key).ok,false);
  }
  assert.deepEqual(resume.players.p1.work,w.players.p1.work);
});

test('the night window does not stack with Hearth or River keeper and a missed cast releases the shoal',()=>{
  for(const mode of ['hearth','road']){
    const {w,p,key}=bank(mode),b=addPlayer(w,'p2');
    Object.assign(b,{x:p.x,z:p.z});
    if(mode==='road')p.skills.push('angler');
    assert.ok(cast(w,p,key).ok);
    assert.equal(p.until-p.work.nibble,Math.round(HZ*2.8));
    while(w.tick<p.until)tick(w);
    assert.equal(p.work,null);
    assert.equal(command(w,p.id,{kind:'reel'}).ok,false);
    assert.ok(cast(w,b,key).ok);
  }
});
