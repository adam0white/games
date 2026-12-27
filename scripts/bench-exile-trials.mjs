// Run from games with node lab/scripts/suite-lock.ts -- node scripts/bench-exile-trials.mjs
// The player has the starting pack. Steering and actions update every 150 ms.
// No position writes, time skips, gear grants or commands on behalf of NPCs.
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore } from '../experiments/exile/frontier/simulation.js';
import { trialGoal } from '../experiments/exile/frontier/challenges.js';
import { bearing, blocked, distance, geography, PATHS, PLACES } from '../experiments/exile/frontier/valley.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';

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
  return (w,p)=>{
    const goal=trialGoal(w,p);
    if(!goal)return {};
    if(target!==goal.site){
      points=legs(from,goal.site);
      target=goal.site;
    }
    if(distance(p,PLACES[target])<4.6&&goal.action){
      const result=command(w,p.id,{kind:'aid',action:goal.action});
      if(result.ok)from=target;
      return {};
    }
    while(points.length>1&&distance(p,points[0])<(p.mounted?1.55:.9))points.shift();
    return steer(w,p,points[0]);
  };
}
function defend(w,p){
  const foes=w.enemies.filter(e=>e.raid&&e.health>0);
  const rank=e=>distance(p,e)-(e.torch?5:0);
  const e=foes.sort((a,b)=>rank(a)-rank(b))[0];
  const cue=warning(w,p);
  const can=p.until<=w.tick;
  if(can&&cue?.facing&&cue.at-w.tick<=5)return {block:true,yaw:cue.yaw};
  if(can&&p.health<=55&&(p.bag.salve||p.bag.herb)){
    command(w,p.id,{kind:'use',key:p.bag.salve?'salve':'herb'});
    return {};
  }
  if(can&&w.trial.integrity<=82&&p.bag.wood&&distance(p,PLACES.camp)<5.5){
    command(w,p.id,{kind:'aid',action:'patch'});
    return {};
  }
  if(!e)return steer(w,p,PLACES.camp,false,2);
  const d=distance(e,p);
  if(can&&d<2.55&&p.stamina>=11&&!e.block)command(w,p.id,{kind:'strike',yaw:bearing(p,e)});
  if(d<2&&(!e.block||!can))return {};
  return steer(w,p,e,d>7&&p.stamina>45);
}
function run(seed,difficulty,id,policy){
  let w=createWorld({seed,difficulty});
  let p=addPlayer(w,'p1');
  const choose=id==='raid'?defend:courier();
  if(policy==='tower'||policy==='reserve'){
    const to=(at,stop)=>{
      for(let i=0;distance(p,at)>stop&&i<5*HZ;i++)tick(w,{p1:steer(w,p,at,false)});
      assert(distance(p,at)<=stop,'Could not reach '+JSON.stringify(at));
    };
    const order=a=>{
      const r=command(w,p.id,a);
      assert(r.ok,r.message);
      while(w.tick<p.until)tick(w);
    };
    // Two trees and an outcrop on the western side of Greywood.
    const nodes=geography(seed).nodes;
    for(const [x,z] of [[-39,33],[-47,31.5],[-44.7,22.3]]){
      const n=nodes.find(q=>q.x===x&&q.z===z);
      to(n,3.15);
      order({kind:'gather',key:n.key});
    }
    to({x:-39,z:27},.8);
    const ready=w.tick+2*HZ;
    if(policy==='tower')order({kind:'build',id:'tower',rank:0});
    while(w.tick<ready)tick(w);
    assert.equal(w.tick,ready);
  }
  if(policy==='ride'){
    let t=0;
    while(distance(p,p.horse)>4.3&&t++<HZ)tick(w,{p1:steer(w,p,p.horse)});
    assert(command(w,p.id,{kind:'mount'}).ok);
    while(w.tick<p.until)tick(w);
  }
  assert(command(w,p.id,{kind:'trial',id}).ok);
  const start=w.tick,limit=(w.trial.until-start)/HZ;
  let falls=0,low=100,wave=0,progress=0,swam=false,motion={};
  while(w.trial){
    if(w.tick-start>limit*HZ+1)throw Error('Trial exceeded deadline');
    if((w.tick-start)%3===0)motion=policy==='idle'||p.health<=0?{}:choose(w,p);
    wave=w.trial.wave;
    low=Math.min(low,w.trial.integrity);
    progress=id==='relay'?w.trial.step:id==='ferry'?w.trial.saved:p.stats.kills;
    const wasAlive=p.health>0;
    tick(w,{p1:motion});
    if(wasAlive&&p.health<=0)falls++;
    if(p.swimming)swam=true;
    if(process.env.TRIAL_TRACE&&w.tick%HZ===0)console.error(w.tick/HZ,p.x.toFixed(1),p.z.toFixed(1),progress,Math.round(p.health),Math.round(p.stamina),Math.round(low));
    if(w.tick-start===11*HZ){
      w=restore(JSON.stringify(w));
      p=w.players.p1;
    }
  }
  assert(p.lastTrial);
  const {won,elapsed,contributed}=p.lastTrial;
  assert.equal(!!p.records[id],won&&contributed);
  if(policy==='idle')assert(!won);
  return {seed,difficulty,id,policy,start,won,elapsed,limit,progress,wave,low:Math.round(low),falls,swam,end:[Math.round(p.x),Math.round(p.z)]};
}
const [seeds='7,17,31,381,87201,4294967295',difficulty='hearth,road,winter,iron',trials='ferry,relay,raid',strats='ride,run,guard,reserve,tower,idle']=process.argv.slice(2);
for(const seed of seeds.split(',').map(Number))for(const mode of difficulty.split(','))for(const id of trials.split(',')){
  if(id==='raid'&&['hearth','winter'].includes(mode))continue;
  for(const policy of strats.split(',')){
    if(policy!=='idle'&&(id==='raid')!==['guard','reserve','tower'].includes(policy))continue;
    console.log(JSON.stringify(run(seed,mode,id,policy)));
  }
}
