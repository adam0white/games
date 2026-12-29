// Run from games with node lab/scripts/suite-lock.ts -- node scripts/bench-exile-trials.mjs
// The player has the starting pack. Steering and actions update every 150 ms.
// Add --full for the original resident hosts, or --lived for a new solo household.
// Both use the solo action log and reopen the private clocks at 11 seconds.
// No position writes, time skips, gear grants or commands on behalf of NPCs.
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore, FULL_REVISION } from '../experiments/exile/frontier/simulation.js';
import { trialGoal, TRIALS } from '../experiments/exile/frontier/challenges.js';
import { bearing, blocked, distance, geography, PATHS, PLACES } from '../experiments/exile/frontier/valley.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';

import { buildQuote } from '../experiments/exile/frontier/progress.js';
import { settle, choose, move } from '../experiments/exile/hf/playback.js';
import { forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';

const args=process.argv.slice(2);
const lived=args[0]==='--lived',full=lived||args[0]==='--full';
if(full)args.shift();
const legs=(from,to)=>{
  const i=PATHS.find(path=>path.includes(PLACES[from])&&path.includes(PLACES[to]));
  if(!i)return [PLACES[to]];
  const a=i.indexOf(PLACES[from]),b=i.indexOf(PLACES[to]);
  return a<b?i.slice(a+1,b+1):i.slice(b,a).reverse();
};
function steer(w,p,to,run=true,stop=.15){
  const d=distance(p,to);
  if(d<=stop)return {};
  const yaw=bearing(p,to);
  // Use a short look ahead to steer around stones, trees and buildings.
  const r=p.mounted?.59:.36;
  const length=Math.min(d,p.mounted?3.8:2);
  let best=-1,output={};
  for(const bend of [0,.4,-.4,.78,-.78,1.12,-1.12,1.55,-1.55,1.93,-1.93]){
    const x=Math.sin(yaw+bend),z=-Math.cos(yaw+bend);
    let t=0;
    while(t<length){
      const next=Math.min(t+.35,length);
      if(blocked(w,p.x+x*next,p.z+z*next,r))break;
      t=next;
    }
    const score=t*(1-.32*Math.abs(bend));
    if(score>best){
      best=score;
      const speed=Math.min(1,d/(p.mounted?2.4:1.14));
      output={x:x*speed,z:z*speed,yaw,sprint:run};
    }
    if(t===length)break;
  }
  return output;
}
function courier(){
  let points=[],from='camp',target;
  return async (w,p,act)=>{
    const goal=trialGoal(w,p);
    if(!goal)return {};
    if(target!==goal.site){
      points=legs(from,goal.site);
      target=goal.site;
    }
    if(distance(p,PLACES[target])<4.6&&goal.action){
      const result=await act({kind:'aid',action:goal.action});
      if(result.ok)from=target;
      return {};
    }
    while(points.length>1&&distance(p,points[0])<(p.mounted?1.55:.9))points.shift();
    return steer(w,p,points[0]);
  };
}
async function defend(w,p,act){
  const foes=w.enemies.filter(e=>e.raid&&e.health>0);
  const rank=e=>distance(p,e)-(e.torch?5:0);
  const e=foes.sort((a,b)=>rank(a)-rank(b))[0];
  const cue=warning(w,p);
  const can=p.until<=w.tick;
  if(can&&cue?.facing&&cue.at-w.tick<=5)return {block:true,yaw:cue.yaw};
  if(can&&p.health<=55&&(p.bag.salve||p.bag.herb)){
    await act({kind:'use',key:p.bag.salve?'salve':'herb'});
    return {};
  }
  if(can&&w.trial.integrity<=82&&p.bag.wood&&distance(p,PLACES.camp)<5.5){
    await act({kind:'aid',action:'patch'});
    return {};
  }
  if(!e)return steer(w,p,PLACES.camp,false,2);
  const d=distance(e,p);
  if(can&&d<2.55&&p.stamina>=11&&!e.block)await act({kind:'strike',yaw:bearing(p,e)});
  if(d<2&&(!e.block||!can))return {};
  return steer(w,p,e,d>7&&p.stamina>45);
}
async function run(seed,difficulty,id,policy){
  const game=full?settle({seed,difficulty,lived}):null;
  let w=game?.w??createWorld({seed,difficulty});
  let p=full?w.players.p1:addPlayer(w,'p1');
  const strategy=id==='raid'?defend:courier();
  const step=motion=>full?move(game,1,motion??{}):tick(w,motion?{p1:motion}:{});
  const act=a=>full?choose(game,a):command(w,p.id,a);
  if(full){
    assert.equal(w.version,FULL_REVISION);
    assert.equal(!!w.lived,lived);
    assert.equal(!!p.training,lived);
    assert.deepEqual(Object.keys(w.players),['p1']);
    if(policy==='unavailable'){
      const attempt=await act({kind:'trial',id});
      assert(!attempt.ok&&attempt.message==='That challenge is unavailable.');
      assert(!w.trial&&!p.records[id]);
      return {seed,difficulty,id,policy,full,lived,unavailable:true};
    }
  }
  if(policy==='tower'||policy==='reserve'){
    const to=(at,stop)=>{
      for(let i=0;distance(p,at)>stop&&i<5*HZ;i++)step(steer(w,p,at,false));
      assert(distance(p,at)<=stop,'Could not reach '+JSON.stringify(at));
    };
    const order=async a=>{
      const r=await act(a);
      assert(r.ok,r.message);
      while(w.tick<p.until)step();
    };
    // Two trees and an outcrop on the western side of Greywood.
    const nodes=geography(seed).nodes;
    for(const [x,z] of [[-39,33],[-47,31.5],[-44.7,22.3]]){
      const n=nodes.find(q=>q.x===x&&q.z===z);
      to(n,3.15);
      await order({kind:'gather',key:n.key});
    }
    to({x:-39,z:27},.8);
    // Raid spawns depend on the horn tick. Match preparation time across
    // both strategies and editions, including the two new tower jobs.
    const ready=full?24*HZ:w.tick+2*HZ;
    if(policy==='tower'){
      const jobs=buildQuote(w,p,'tower').jobs??[{}];
      for(const {material,amount} of jobs){
        await order({kind:'build',id:'tower',rank:0,...(material?{material,amount}:{})});
      }
      assert.equal(w.built.tower,1);
    }
    while(w.tick<ready)step();
    assert.equal(w.tick,ready);
  }
  if(policy==='ride'){
    let t=0;
    while(distance(p,p.horse)>4.3&&t++<HZ)step(steer(w,p,p.horse));
    assert((await act({kind:'mount'})).ok);
    while(w.tick<p.until)step();
  }
  assert((await act({kind:'trial',id})).ok);
  const start=w.tick,limit=(w.trial.until-start)/HZ;
  let checkpoint=false,last;
  let falls=0,low=100,wave=0,progress=0,swam=false,motion={};
  while(w.trial){
    if(w.tick-start>limit*HZ+1)throw Error('Trial exceeded deadline');
    if((w.tick-start)%3===0){
      const view=full?forSeat(w,p.id):w;
      motion=policy==='idle'||p.health<=0?{}:await strategy(view,view.players.p1,act);
    }
    last=w.trial;
    wave=w.trial.wave;
    low=Math.min(low,w.trial.integrity);
    progress=id==='relay'?w.trial.step:id==='ferry'?w.trial.saved:p.stats.kills;
    const wasAlive=p.health>0;
    step(motion);
    if(wasAlive&&p.health<=0)falls++;
    if(p.swimming)swam=true;
    if(process.env.TRIAL_TRACE&&w.tick%HZ===0)console.error(w.tick/HZ,p.x.toFixed(1),p.z.toFixed(1),progress,Math.round(p.health),Math.round(p.stamina),Math.round(low));
    if(w.tick-start===11*HZ){
      if(full){
        const saved=JSON.stringify(snapshot(w));
        const image=JSON.parse(saved);
        assert.equal(!!image.travellers,lived);
        if(lived){
          assert.equal(image.travellers.p1.tick,w.tick);
          assert(image.travellers.p1.h.n>0,'The traveller clock never ran');
        }
        game.w=w=reopen(image);
        assert(JSON.stringify(snapshot(w))===saved,'Host checkpoint changed on reopen');
        checkpoint=true;
      }else w=restore(JSON.stringify(w));
      p=w.players.p1;
    }
  }
  assert(p.lastTrial);
  const {won,elapsed,contributed}=p.lastTrial;
  assert.equal(!!p.records[id],won&&contributed);
  if(policy==='idle')assert(!won);
  const row={seed,difficulty,id,policy,start,won,elapsed,limit,progress,wave,low:Math.round(low),falls,swam,end:[Math.round(p.x),Math.round(p.z)]};
  if(!full)return row;
  assert(checkpoint);
  assert.equal(p.lastTrial.id,id);
  assert.equal(elapsed,(w.tick-start)/HZ);
  assert(elapsed<=limit);
  const mark=TRIALS[id].mark??null,flag=!!p.records[id]?.pennant;
  assert.equal(flag,won&&contributed&&(mark?elapsed<=mark:!last.scarred&&last.integrity===100));
  const actions=game.record.moves.filter(m=>m[0]===0);
  return {...row,full,lived,checkpoint,contributed,flag,mark,xp:p.xp,coin:p.bag.coin,
    hp:Math.round(p.health),training:p.training?.skills,actions:actions.length,
    denied:actions.filter(m=>!m[2]).length,reason:p.lastTrial.reason};
}
const [seeds='7,17,31,381,87201,4294967295',difficulty='hearth,road,winter,iron',trials='ferry,relay,raid',strats='ride,run,guard,reserve,tower,idle']=args;
for(const seed of seeds.split(',').map(Number))for(const mode of difficulty.split(','))for(const id of trials.split(',')){
  if(id==='raid'&&['hearth','winter'].includes(mode)){
    if(full)console.log(JSON.stringify(await run(seed,mode,id,'unavailable')));
    continue;
  }
  for(const policy of strats.split(',')){
    if(policy!=='idle'&&(id==='raid')!==['guard','reserve','tower'].includes(policy))continue;
    console.log(JSON.stringify(await run(seed,mode,id,policy)));
  }
}
