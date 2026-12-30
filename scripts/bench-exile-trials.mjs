// Run from games with node lab/scripts/suite-lock.ts -- node scripts/bench-exile-trials.mjs
// The player has the starting pack. Steering and actions update every 150 ms.
// --full uses the original resident hosts, --lived the 2.2 travellers and
// --current a new household. All reopen the private clocks at 11 seconds.
// A fifth argument after seeds, modes, trials and preparations compares
// raid tactics, e.g. --current 87201 road raid guard classic,reach,circle,bow.
// No position writes, time skips, gear grants or commands on behalf of NPCs.
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore, FULL_REVISION } from '../experiments/exile/frontier/simulation.js';
import { trialGoal, TRIALS } from '../experiments/exile/frontier/challenges.js';
import { bearing, blocked, distance, geography, PATHS, PLACES } from '../experiments/exile/frontier/valley.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';

import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { clearPath, strikeCost } from '../experiments/exile/frontier/combat.js';
import { roadStep } from '../experiments/exile/frontier/road-step.js';
import { buildQuote, hand, itemSpec } from '../experiments/exile/frontier/progress.js';
import { settle, choose, move } from '../experiments/exile/hf/playback.js';
import { forSeat, snapshot, reopen, fresh } from '../experiments/exile/hf/host.js';

const interval=3;
const args=process.argv.slice(2);
const current=args[0]==='--current',lived=current||args[0]==='--lived',full=lived||args[0]==='--full';
if(args[0]?.startsWith('--')&&!full)throw Error('Choose --full, --lived or --current.');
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
// Only change course if a strike would hit cover, or neither fighter
// moves over a full steering interval despite a direct approach.
async function detour(w,p,e,act,plan){
  const item=hand(p),can=p.until<=w.tick;
  const d=e&&distance(p,e),same=e&&plan.target===e.id;
  if(item.kind==='bow'){
    if(!can)return {};
    if(!same||!p.bag.arrow||d>item.reach||!clearPath(w,p,e)){
      await act({kind:'equip',id:plan.sword});
      plan.target=null;
    }else if(p.stamina>=strikeCost(item)){
      if((await act({kind:'strike',yaw:bearing(p,e)})).ok)plan.shots++;
    }
    return {};
  }
  const last=plan.walk;
  plan.walk=null;
  if(!e||e.block||d<=item.reach&&clearPath(w,p,e)){
    plan.target=null;
    return;
  }
  if(!same){
    if(!can)return;
    if(d>item.reach){
      plan.walk={id:e.id,tick:w.tick,x:p.x,z:p.z,foe:{x:e.x,z:e.z}};
      if(!last||last.id!==e.id||last.tick!==w.tick-interval||distance(p,last)>.01||
        distance(e,last.foe)>.01||clearPath(w,p,e,.34))return;
    }
    const clear=clearPath(w,p,e);
    const bow=plan.tactic==='bow'&&clear&&p.bag.arrow>0&&
      p.gear.find(g=>g.wear>0&&itemSpec(g).kind==='bow'&&d<=itemSpec(g).reach);
    plan.stops.push({second:(w.tick-w.trial.start)/HZ,wave:w.trial.wave,foe:e.kind,distance:d,clear,action:bow?'bow':'circle'});
    plan.target=e.id;
    if(bow){
      plan.sword=p.worn.hand;
      await act({kind:'equip',id:bow.id});
      return {};
    }
  }
  // The local road finder can point back out of a corner. Walk each
  // bearing at normal speed and stop circling as soon as a strike fits.
  const next=roadStep(w,p,e);
  const yaw=distance(p,next)>.05?bearing(p,next):bearing(p,e)+Math.PI;
  return {x:Math.sin(yaw),z:-Math.cos(yaw),yaw};
}
async function defend(w,p,act,plan){
  const foes=w.enemies.filter(e=>e.raid&&e.health>0);
  const rank=e=>distance(p,e)-(e.torch?5:0);
  const e=foes.sort((a,b)=>rank(a)-rank(b))[0];
  // Hold guard timing fixed across all four tactics.
  const cue=warning(w,p,{predictTorch:false});
  const can=p.until<=w.tick;
  if(can&&cue?.facing&&cue.at-w.tick<=5&&(!plan||hand(p).kind!=='bow'))return {block:true,yaw:cue.yaw};
  if(can&&p.health<=55&&(p.bag.salve||p.bag.herb)){
    await act({kind:'use',key:p.bag.salve?'salve':'herb'});
    return {};
  }
  if(can&&w.trial.integrity<=82&&p.bag.wood&&distance(p,PLACES.camp)<5.5){
    await act({kind:'aid',action:'patch'});
    return {};
  }
  if(plan&&plan.tactic!=='reach'){
    const motion=await detour(w,p,e,act,plan);
    if(motion)return motion;
  }
  if(!e)return steer(w,p,PLACES.camp,false,2);
  const d=distance(e,p);
  if(can&&(plan?d<=hand(p).reach:d<2.55)&&p.stamina>=11&&!e.block)await act({kind:'strike',yaw:bearing(p,e)});
  if(d<2&&(!e.block||!can))return {};
  return steer(w,p,e,d>7&&p.stamina>45);
}
async function run(seed,difficulty,id,policy,tactic='classic'){
  const game=full?settle({seed,difficulty,...(current?fresh:{lived})}):null;
  let w=game?.w??createWorld({seed,difficulty});
  let p=full?w.players.p1:addPlayer(w,'p1');
  const plan=tactic==='classic'?null:{tactic,stops:[],shots:0};
  const strategy=id==='raid'?(w,p,act)=>defend(w,p,act,plan):courier();
  const step=motion=>full?move(game,1,motion??{}):tick(w,motion?{p1:motion}:{});
  const act=a=>full?choose(game,a):command(w,p.id,a);
  if(full){
    assert.equal(w.version,FULL_REVISION);
    assert.equal(w.hf,current?fresh.hf:undefined);
    assert.equal(!!w.lived,lived);
    assert.equal(!!p.training,lived);
    assert.deepEqual(Object.keys(w.players),['p1']);
    if(policy==='unavailable'){
      const attempt=await act({kind:'trial',id});
      assert(!attempt.ok&&attempt.message==='That challenge is unavailable.');
      assert(!w.trial&&!p.records[id]);
      return {seed,difficulty,id,policy,full,lived,hf:w.hf,unavailable:true};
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
    // Match the preparation in both arms. A new Iron oath traveller
    // buys the last timber for the tools. Keep the original sword for combat.
    const nodes=geography(seed).nodes,sword=p.worn.hand;
    const gather=async(x,z)=>{
      const n=nodes.find(q=>q.x===x&&q.z===z);
      to(n,3.15);
      await order({kind:'gather',key:n.key});
    };
    if(current){
      if(p.bag.wood<3)await order(lotQuote(w,p,'camp','wood','buy',1));
      await order({kind:'craft',id:'stonePick'});
    }
    await gather(-39,33);
    if(current){
      await gather(-41,33);
      await order({kind:'craft',id:'axe'});
    }
    await gather(-47,31.5);
    await gather(-44.7,22.3);
    if(current)await order({kind:'equip',id:sword});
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
    if((w.tick-start)%interval===0){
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
        assert.equal(w.hf,current?fresh.hf:undefined);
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
  if(plan)Object.assign(row,{tactic,stops:plan.stops,shots:plan.shots,arrows:p.bag.arrow,
    kills:p.stats.kills,cart:last.integrity,scarred:last.scarred});
  if(!full)return row;
  assert(checkpoint);
  assert.equal(p.lastTrial.id,id);
  assert.equal(elapsed,(w.tick-start)/HZ);
  assert(elapsed<=limit);
  const mark=TRIALS[id].mark??null,flag=!!p.records[id]?.pennant;
  assert.equal(flag,won&&contributed&&(mark?elapsed<=mark:!last.scarred&&last.integrity===100));
  const actions=game.record.moves.filter(m=>m[0]===0);
  return {...row,full,lived,hf:w.hf,checkpoint,contributed,flag,mark,xp:p.xp,coin:p.bag.coin,
    hp:Math.round(p.health),training:p.training?.skills,actions:actions.length,
    denied:actions.filter(m=>!m[2]).length,reason:p.lastTrial.reason};
}
const [seeds='7,17,31,381,87201,4294967295',difficulty='hearth,road,winter,iron',trials='ferry,relay,raid',strats='ride,run,guard,reserve,tower,idle',tactics='classic']=args;
const plans=tactics.split(',');
for(const name of plans)assert(['classic','reach','circle','bow'].includes(name),'Unknown raid tactic: '+name);
for(const seed of seeds.split(',').map(Number))for(const mode of difficulty.split(','))for(const id of trials.split(',')){
  if(id==='raid'&&['hearth','winter'].includes(mode)){
    if(full)console.log(JSON.stringify(await run(seed,mode,id,'unavailable')));
    continue;
  }
  for(const policy of strats.split(',')){
    if(policy!=='idle'&&(id==='raid')!==['guard','reserve','tower'].includes(policy))continue;
    for(const tactic of id==='raid'&&policy!=='idle'?plans:['classic'])
      console.log(JSON.stringify(await run(seed,mode,id,policy,tactic)));
  }
}
