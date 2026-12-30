import { NEEDLE_BELL, NEEDLE_ROUTE, needleNext } from '../experiments/exile/frontier/needle.js';
import {addPlayer, command, createWorld, tick, restore} from '../experiments/exile/frontier/simulation.js';
import {PLACES, floorAt, DOORS, distance, OFFSETS, blocked, bearing, stationPoint, findSpace, hallAt} from '../experiments/exile/frontier/valley.js';
import {route} from '../experiments/exile/frontier/passage.js';
import {plan} from '../experiments/exile/frontier/interior.js';
import {playerGoal,roadReader} from '../experiments/exile/frontier/wayfinding.js';
import {roadBearing} from '../experiments/exile/frontier/bearing.js';
import {peal,nearStation} from '../experiments/exile/frontier/vaults.js';
import {busy} from '../experiments/exile/frontier/mechanics.js';
import {context, interactions} from '../experiments/exile/frontier/life.js';
import {conversation} from '../experiments/exile/frontier/story/treaty.js';
import {trialGoal} from '../experiments/exile/frontier/challenges.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {project, motion, applyMotion} from '../experiments/exile/frontier/protocol.js';
import {clearPath} from '../experiments/exile/frontier/combat.js';
function world(seed=2,difficulty='hearth'){
  let w=createWorld({seed,difficulty}),p=addPlayer(w,'p1');
  const act=(kind,rest={})=>{
    const reply=command(w,p.id,{kind,...rest});
    assert.ok(reply.ok,kind+' '+JSON.stringify(rest)+' '+reply.message);
    return reply;
  };
  const finish=()=>{while(busy(w,p))tick(w)};
  const walk=(to,r=.28,sprint=false)=>{
    for(let k=0;k<1500;k++){
      const d=distance(p,to);
      if(d<=r)return;
      tick(w,{[p.id]:{x:(to.x-p.x)/d,z:(to.z-p.z)/d,yaw:bearing(p,to),sprint}});
      if(!p.speed)throw Error('Stuck '+p.x+' '+p.z+' at '+JSON.stringify(to));
    }
    throw Error('Timeout '+JSON.stringify(to)+' at '+p.x+' '+p.z);
  };
  const hall=(site,id)=>{
    const layout=plan(seed,site);
    const xy={x:p.x-OFFSETS[site],z:p.z};
    const at=id==='exit'?layout.exit:layout.stations.find(q=>q.id===id);
    const turns=route(layout,xy,at);
    assert.ok(turns.length,'No path to '+id);
    for(const step of turns.slice(1))walk(stationPoint(site,step),.16);
    assert.ok(interactions(w,p).some(q=>q.id===id||id==='exit'&&q.kind==='leave'),'No interaction '+id);
    if(id==='exit')act('leave');else act('station',{id,...(id==='worker'?{method:'guide'}:{})});
    finish();
  };
  return {p,w,act,finish,walk,hall};
}

test('on foot, take both routes to the clock, find the missing worker and walk back to each door',()=>{
  for(const [site,seed] of [['mine',87201],['ruins',17]]){
    const {w,p,act,hall}=world(seed);
    const d=DOORS[site];
    assert.equal(command(w,p.id,{kind:'enter',id:site}).ok,false);
    // Start the hike on the exterior doorstep. No position edits after entry.
    p.x=d.x;p.z=d.z;
    assert.ok(!blocked(w,p.x,p.z));
    act('enter',{id:site});
    assert.equal(hallAt(p.x),site);
    assert.equal(command(w,p.id,{kind:'station',id:'relic'}).ok,false);
    assert.equal(command(w,p.id,{kind:'mount'}).ok,false);
    assert.equal(command(w,p.id,{kind:'leave'}).ok,false);
    assert.equal(w.enemies.length,0);
    for(const id of ['worker',...peal(seed,site),'relic','exit'])hall(site,id);
    assert.equal(w.halls[site].rescued,true);
    assert.equal(p.stats.rescue,1);
    assert.deepEqual(p.artifacts,[site]);
    assert.ok(p.bag.glass>=2);
    assert.equal(hallAt(p.x),'');
    assert.ok(distance(d,p)<1);
    assert.deepEqual(restore(JSON.stringify(w)),w);
  }
});
test('floor-plan routes clear cave walls and stop in reach of the chosen mark',()=>{
  for(const [seed,site,start,finish] of [
    [37,'mine','switch2','relic'],[37,'mine','den','relic'],[20,'mine','relic','exit'],
    [0,'mine','exit','worker'],[2,'mine','switch2','switch1'],[0,'ruins','worker','ore2']
  ]){
    const {w,p}=world(seed),layout=plan(seed,site);
    const find=id=>id==='exit'?layout.exit:layout.stations.find(q=>q.id===id);
    Object.assign(p,stationPoint(site,find(start)));
    const app={w,p,roomMark:finish},goal=playerGoal(app),road=roadBearing();
    const trip=site+' '+seed+' '+start+' to '+finish;
    assert.ok(goal.trail.length>=2,trip+' has no route');
    assert.ok(distance(stationPoint(site,goal.trail.at(-1)),stationPoint(site,find(finish)))<.001,trip);
    // Verify the line shown on the map against the same collider as walking,
    // with closer samples than a half-metre grid or a single stride.
    for(let i=1;i<goal.trail.length;i++){
      const a=stationPoint(site,goal.trail[i-1]),b=stationPoint(site,goal.trail[i]);
      const n=Math.ceil(distance(a,b)/.04);
      for(let j=1;j<=n;j++)assert.ok(!blocked(w,a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n,.34),trip+' crosses a wall');
    }
    road.face(goal.point,roadReader(app,goal));
    for(let i=0;i<600;i++){
      const step=road.steer({x:0,z:-1},w.tick*50);
      if(step.stop)break;
      const yaw=bearing(p,step.point),speed=step.limit??1;
      tick(w,{p1:{x:Math.sin(yaw)*speed,z:-Math.cos(yaw)*speed,yaw}});
    }
    assert.ok(nearStation(seed,p,finish),trip+' stopped short');
    assert.ok(!road.active,trip+' did not stop');
  }
});

test('an isolated pocket cannot arm steering through rock. Retry from open floor',()=>{
  const {w,p}=world(37),layout=plan(w.seed,'mine'),app={w,p,roomMark:'relic'};
  Object.assign(p,stationPoint('mine',{x:17.024,z:-41.86}));
  assert.ok(!blocked(w,p.x,p.z,.34));
  const goal=playerGoal(app);
  assert.deepEqual(goal.trail,[]);
  assert.equal(roadReader(app,goal),null);
  Object.assign(p,stationPoint('mine',layout.stations.find(q=>q.id==='ore2')));
  assert.ok(roadReader(app,playerGoal(app))()?.route);
});

test('a lever order is shared. A seam pays once, a record once per traveller. Pillars stop blows.',()=>{
  const {w,p,act,finish}=world(4,'road');
  const q=addPlayer(w,'p2');
  const site='ruins',h=plan(w.seed,site);
  const at=id=>stationPoint(site,h.stations.find(s=>s.id===id));
  const touch=(id)=>{for(const a of [p,q])Object.assign(a,at(id));};
  const use=(a,id)=>command(w,a.id,{kind:'station',id});
  touch('relic');assert.equal(use(p,'relic').ok,false);
  const sequence=peal(w.seed,site);
  touch(sequence[0]);act('station',{id:sequence[0]});finish();
  touch(sequence[2]);act('station',{id:sequence[2]});finish();
  assert.deepEqual(w.halls.ruins.lit,[]);
  for(const [i,id] of sequence.entries()){
    touch(id);assert.ok(use(i===1?q:p,id).ok);
    while(busy(w,p)||busy(w,q))tick(w);
  }
  touch('relic');
  assert.ok(use(p,'relic').ok);assert.ok(use(q,'relic').ok);finish();
  const xp=p.xp;
  assert.equal(use(p,'relic').ok,false);assert.equal(p.xp,xp);
  touch('ore1');
  assert.ok(use(p,'ore1').ok);assert.equal(use(q,'ore1').ok,false);
  assert.ok(p.bag.iron>0&&q.bag.iron===0);
  // Opposite sides of the same pillar are closer than sword reach.
  const rock=h.solids.find(s=>s.kind==='pillar');
  const center=stationPoint(site,rock);
  assert.equal(clearPath(w,{...center,x:center.x-1},{...center,x:center.x+1}),false);
  assert.ok(w.enemies.some(e=>hallAt(e.x)==='ruins'));
  assert.equal(w.enemies.filter(e=>hallAt(e.x)==='inn').length,0);
});
test('a built longhouse opens the bed and chest. The household can sleep with a companion outside',()=>{
  const {w,p,act,finish}=world(41);
  const q=addPlayer(w,'p2');
  const choice=(npc,key)=>({npc,choice:conversation(w,p,npc,context(w,p)).choices.find(c=>c.key===key).id});
  act('choice',choice('mara','cart'));
  const enter={kind:'enter',id:'inn'},door=DOORS.inn;
  p.x=door.x;p.z=door.z;
  assert.equal(command(w,p.id,enter).ok,false);
  act('build',{id:'house',rank:0});finish();
  act('enter',{id:'inn'});
  assert.equal(command(w,p.id,{kind:'rest'}).ok,false);
  const house=plan(w.seed,'inn');
  const walkTo=id=>Object.assign(p,stationPoint('inn',house.stations.find(x=>x.id===id)));
  walkTo('storage');
  assert.ok(interactions(w,p).some(a=>a.kind==='talk'&&a.npc==='home'));
  act('choice',choice('home','apprentice'));
  assert.equal(p.story.heir.age,42);
  assert.deepEqual(restore(JSON.stringify(w)).players.p1.story.heir,p.story.heir);
  const change=choice('home','change');
  walkTo('rest');
  assert.equal(command(w,p.id,{kind:'choice',...change}).ok,false);
  assert.equal(p.story.heir.age,42);
  act('rest');assert.equal(w.day,1);
  assert.ok(command(w,q.id,{kind:'rest'}).ok);assert.equal(w.day,2);
  assert.equal(hallAt(p.x),'inn');
  const seen=project(w,q.id);
  assert.equal(seen.players.p1.artifacts,undefined);
  assert.equal(seen.players.p1.bag,undefined);
  assert.equal(seen.players.p1.story.history,undefined);
  const client=structuredClone(seen);
  tick(w,{p1:{x:.9,z:.4,yaw:.9}});applyMotion(client,motion(w,q.id));
  assert.ok(distance(p,client.players.p1)<.002);
});
test('save the grain on foot using the path around the cart. A late run can fail and be retried',()=>{
  for(const difficulty of ['hearth','road','winter','iron']){
    const {w,p,act,walk}=world(17,difficulty);
    act('trial',{id:'ferry'});
    for(let step=0;step<10&&w.trial;step++){
      const goal=trialGoal(w,p);
      const path=[{x:-34,z:24},{x:-28,z:24},{x:-24,z:13},{x:-12,z:0}];
      for(const pt of goal.site==='crossing'?path:path.reverse())walk(pt,.91,true);
      if(!w.trial)break;
      act('aid',{action:goal.action});tick(w);
    }
    assert.equal(p.lastTrial?.won,difficulty!=='iron');
    if(!p.lastTrial.won){
      assert.equal(p.records.ferry,undefined);
      assert.equal(p.lastTrial.reason,'Time ran out. You can try again at camp.');
      act('trial',{id:'ferry'});assert.equal(w.trial.saved,0);
    }else assert.equal(p.records.ferry.wins,1);
  }
});
test('Greyspine to the survey bell and back. Steering alone clears every bend on a continuous floor.',()=>{
  for(const seed of [0,87201,0xffffffff]){
    const {p,w}=world(seed);
    p.x=PLACES.summit.x;p.z=PLACES.summit.z;
    let high=0;
    for(const returning of [false,true]){
      const end=returning?NEEDLE_ROUTE[0]:NEEDLE_BELL;
      for(let k=0;k<500&&distance(p,end)>.5;k++){
        const old=floorAt(w,p.x,p.z);
        const a=bearing(p,needleNext(p,returning));
        tick(w,{p1:{x:Math.sin(a),z:-Math.cos(a),yaw:a}});
        const y=floorAt(w,p.x,p.z);
        assert.ok(Math.abs(old-y)<.24);
        high=Math.max(high,y);
      }
      assert.ok(distance(p,end)<=.5);
      assert.ok(high>=56.6);
    }
  }
});

test('divide the readings, ring the bell once and use the almanac to plan for actual dawn',async()=>{
  const {surveyGoal,weatherFor}=await import('../experiments/exile/frontier/survey.js');
  const {p,w,act,finish}=world(333);
  const q=addPlayer(w,'p2');
  const mark=(id)=>({kind:'survey',id});
  const visit=(q,site)=>{q.x=site.x;q.z=site.z;};
  assert.equal(surveyGoal(w,p).site,'falls');
  assert.equal(command(w,p.id,mark('summit')).ok,false);
  visit(p,NEEDLE_BELL);
  assert.equal(command(w,p.id,mark('bell')).ok,false);
  visit(q,PLACES.falls);
  assert.equal(interactions(w,q).some(a=>a.kind==='survey'&&a.id==='falls'),true);
  assert.ok(command(w,q.id,mark('falls')).ok);
  assert.equal(surveyGoal(w,p).site,'summit');
  const lens=surveyGoal(w,p).point;
  assert.ok(distance(lens,PLACES.summit)>1.5);
  assert.ok(!blocked(w,lens.x,lens.z,.6));
  visit(p,lens);
  act('survey',{id:'summit'});finish();
  assert.equal(w.marks.falls.by,'p2');
  assert.equal(w.marks.summit.by,'p1');
  for(let i=0;i<500&&distance(p,NEEDLE_BELL)>.6;i++){
    const a=bearing(p,surveyGoal(w,p).point);
    tick(w,{p1:{x:Math.sin(a),z:-Math.cos(a),yaw:a}});
  }
  assert.ok(distance(p,NEEDLE_BELL)<.7);
  act('survey',{id:'bell'});
  const time=w.tick,credited=p.bag.coin;
  assert.equal(project(w,q.id).bellAt,time);
  assert.equal(project(w,q.id).players.p1.artifacts,undefined);
  finish();
  assert.equal(command(w,p.id,mark('bell')).ok,false);
  assert.equal(p.bag.coin,credited);
  const saved=JSON.stringify(w);
  assert.deepEqual(restore(saved),w);
  const future=JSON.parse(saved);
  future.marks.falls.at=w.tick+1;
  assert.throws(()=>restore(JSON.stringify(future)));
  for(let i=0;i<500&&distance(p,PLACES.summit)>4;i++){
    const a=bearing(p,surveyGoal(w,p).point);
    tick(w,{p1:{x:Math.sin(a),z:-Math.cos(a),yaw:a}});
  }
  assert.ok(distance(p,PLACES.summit)<=4);
  visit(p,PLACES.camp);visit(q,PLACES.camp);
  const expected=[weatherFor(w,2),weatherFor(w,3)];
  for(const forecast of expected){
    assert.ok(command(w,q.id,{kind:'rest'}).ok);
    act('rest');
    assert.deepEqual({season:w.season,weather:w.weather,naturalFlood:w.naturalFlood},forecast);
  }
});
