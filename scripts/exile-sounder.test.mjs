import { test } from 'node:test';
import { openValley, fresh, forSeat } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { windups } from '../experiments/exile/frontier/cues.js';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, restore, tick, command } from '../experiments/exile/frontier/simulation.js';
import { bearing, PLACES, depth, distance, blocked } from '../experiments/exile/frontier/valley.js';
import { HZ, DAY_LENGTH } from '../experiments/exile/frontier/mechanics.js';
import { boarSites } from '../experiments/exile/frontier/boar-sites.js';
import { fieldGoal, bellCost, trailActions } from '../experiments/exile/frontier/sounder.js';
import { farmState } from '../experiments/exile/frontier/life.js';

function valley(difficulty='road',seed=87201){
  const w=createWorld({seed,difficulty}),p=addPlayer(w,'p1');
  const site=boarSites(seed).find(a=>a.id==='sow0'),q=w.herds.find(e=>e.id===site.id);
  const yaw=bearing(q,site.wallow);
  const act=(kind,id,action)=>command(w,p.id,action?{kind,id,action}:id?{kind,id}:{kind});
  const approach=(d=2.94)=>Object.assign(p,{x:q.x+Math.sin(yaw)*d,z:q.z-Math.cos(yaw)*d});
  return {w,p,site,q,yaw,act,approach};
}
function advance(w,steps,input){
  for(let i=0;i<steps;i++)tick(w,input?{p1:input}:undefined);
}
function copy(w){return restore(JSON.stringify(w));}
function ok(result){assert.ok(result.ok,result.message);}

function closeCall(current=true){
  const w=openValley({seed:87201,difficulty:'road',...current?fresh:{lived:true}});
  const p=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  prime(w);
  const site=boarSites(w.seed,w).find(a=>a.id==='sow0');
  const q=w.herds.find(e=>e.id===site.id);
  const yaw=bearing(q,site.wallow),front=yaw+Math.PI;
  const right={x:Math.cos(front),z:Math.sin(front),yaw:front};
  Object.assign(p,{x:q.x+1.2*Math.sin(yaw),z:q.z-1.2*Math.cos(yaw),yaw:front});
  Object.assign(other,{x:p.x+right.x*2,z:p.z+right.z*2});
  advance(w,3);
  assert.equal(q.motion,'warn');
  return {w,p,other,q,front,right};
}

test('A sow warns only the player in her path. Sidestepping ends the cue and the same warning stays quiet.',()=>{
  const {w,p,q,other,right}=closeCall();
  const incoming=windups(),screen=()=>{
    const projected=forSeat(w,p.id);
    return warning(projected,projected.players[p.id]);
  };
  assert.equal(screen()?.actor,q.id);
  assert.equal(screen().at-w.tick,28);
  assert.equal(warning(w,other),null);
  assert.equal(incoming.take(w,p)?.actor,q.id);
  advance(w,1);assert.equal(incoming.take(w,p),null);
  advance(w,6,right);assert.equal(screen(),null);
  advance(w,6,{...right,x:-right.x,z:-right.z});
  assert.equal(screen()?.actor,q.id);
  assert.equal(incoming.take(w,p),null);
  advance(w,17,right);
  assert.equal(screen(),null);
  assert.equal(p.health,100);
});

test('The boar cue uses the same facing and fifteen stamina as the block',()=>{
  const {w,p,front}=closeCall();
  p.block=true;
  p.stamina=14.95;
  assert.equal(warning(w,p)?.lowStamina,true);
  p.stamina=15;
  assert.equal(warning(w,p)?.covered,true);
  p.yaw=front+1.16;
  assert.equal(warning(w,p)?.covered,false);
});

test('Running straight through a charging sow is not a dodge. Previous households keep their path.',()=>{
  for(const fresh of [true,false]){
    const {w,p,q,front}=closeCall(fresh);
    const run={x:Math.sin(front),z:-Math.cos(front),yaw:front,sprint:true};
    let nearest=Infinity;
    for(let i=0;i<27;i++){
      tick(w,{p1:run});
      nearest=Math.min(nearest,distance(q,p));
    }
    assert.equal(nearest>=.85,fresh);
    advance(w,8,run);
    assert.equal(p.health<100,fresh);
  }
});

test('One warning fixes the direction. Restoring the warning, charge and retreat preserves the result exactly.',()=>{
  const {w,p,q,approach}=valley();
  approach();
  advance(w,3);
  assert.equal(q.motion,'warn');
  const warning=copy(w);
  advance(w,27);
  assert.equal(p.health,100);
  assert.equal(q.motion,'warn');
  advance(w,3);
  assert.equal(q.motion,'charge');
  const mid=copy(w);
  advance(w,4);
  assert.equal(q.motion,'retreat');
  assert.ok(p.health<100);
  const retreat=copy(w),health=p.health;
  advance(w,90);
  assert.equal(p.health,health);
  assert.equal(q.motion,'sleep');
  for(const other of [warning,mid,retreat]){
    advance(other,w.tick-other.tick);
    assert.equal(JSON.stringify(other),JSON.stringify(w));
  }
  q.motion='charge';
  assert.throws(()=>copy(w));
});

test('Stepping across the line, rolling and facing the charge with a guard all work. Facing away does not.',()=>{
  for(const move of ['step','roll','guard','away']){
    const {p,w,q,approach,yaw}=valley();
    approach();advance(w,4);
    assert.equal(q.motion,'warn');
    if(move==='roll')ok(command(w,p.id,{kind:'roll',yaw:yaw+Math.PI/2}));
    if(move==='step')advance(w,11,{x:Math.cos(yaw),z:Math.sin(yaw),yaw});
    advance(w,49,{yaw:yaw+(move==='guard'?Math.PI:0),block:move==='guard'||move==='away'});
    assert.equal(p.health===100,move!=='away',move);
    assert.equal(w.events.some(e=>e.kind==='block'&&e.actor===p.id),move==='guard',move);
  }
  for(const style of ['hearth','winter']){
    const {p,w,q,approach}=valley(style);
    approach();advance(w,70);
    assert.equal(q.motion,'sleep');
    assert.equal(p.health,100);
  }
});

test('Two observation points lead to distinct sketches on foot, pay once and replace wool in wind bells.',()=>{
  for(const seed of [87201,1,0,186,2507,0xffffffff]){
    const {w,p,act}=valley('road',seed);
    assert.deepEqual(bellCost(w,p),{wood:1,wool:1});
    const sites=boarSites(seed);
    assert.equal(sites.length,2);
    for(const s of sites){
      const {point}=fieldGoal(w,p);
      const q=w.herds.find(e=>e.id===s.id);
      assert.equal(point.id,s.id);
      assert.ok(distance(point,q)>=4&&distance(point,q)<=10);
      assert.ok(!blocked(w,point.x,point.z)&&depth(w,point.x,point.z)<.5);
      p.x=point.x;p.z=point.z;
      const offers=[];
      trailActions(w,p,a=>offers.push(a));
      assert.ok(offers.some(a=>a.action==='watch'&&a.id===s.id));
      ok(act('wild',s.id,'watch'));
      advance(w,28);
      assert.equal(act('wild',s.id,'watch').ok,false);
      assert.equal(q.motion,'sleep');
    }
    assert.equal(fieldGoal(w,p),null);
    assert.deepEqual(bellCost(w,p),{wood:1});
    assert.deepEqual(copy(w).players.p1.artifacts,['sketch-sow0','sketch-sow1']);
  }
});

function barley(){
  const ctx=valley('hearth');
  const {w,act}=ctx;
  w.built.field=1;
  ok(act('farm','sow'));advance(w,22);
  ok(act('farm','water'));advance(w,22);
  assert.equal(w.crop.ready,w.day+1);
  return ctx;
}
test('Sleep and the full night expose the same crop. Lift trampled barley or pay one timber and one wool before bed.',()=>{
  for(const rest of [false,true])for(const bells of [false,true]){
    const {w,p,act}=barley();
    if(bells){
      ok(act('wild','sow0','hang'));advance(w,HZ);
      assert.equal(act('wild','sow0','hang').ok,false);
      assert.equal(p.bag.wood,3);
      assert.equal(p.bag.wool,0);
    }
    if(rest)ok(act('rest'));else advance(w,DAY_LENGTH-w.dayTime);
    assert.equal(w.day,2);
    assert.equal(!!w.crop.rooted,!bells);
    if(!bells){
      assert.equal(act('farm','reap').ok,false);
      assert.equal(farmState(w).action,'lift');
      ok(act('farm','lift'));advance(w,45);
    }
    assert.equal(copy(w).crop.warded,true);
    ok(act('farm','reap'));
    assert.equal(p.bag.grain,8);
    assert.equal(w.crop,null);
  }
});
test('The evening watch can deter the litter for free. A second clap cannot pay again.',()=>{
  const {w,act,p,q,site}=barley();
  assert.equal(act('wild',q.id,'turn').ok,false);
  advance(w,Math.round(w.dayLength*10/24)-w.dayTime);
  assert.equal(q.motion,'wallow');
  p.x=site.field.x;p.z=site.field.z;
  ok(act('wild',q.id,'turn'));advance(w,16);
  assert.equal(act('wild',q.id,'turn').ok,false);
  ok(act('rest'));
  assert.equal(q.turned,1);
  assert.ok(!w.crop.rooted);
  assert.equal(p.bag.wool,1);
  assert.equal(p.bag.wood,4);
  assert.equal(farmState(w).action,'reap');
});

test('A swim leaves clothes wet after leaving the river. Boat passengers stay dry, a fire dries in six seconds.',()=>{
  for(const boat of [0,1]){
    const {w,p,act}=valley('winter');
    w.built.boat=boat;
    const at=Array.from({length:140},(_,i)=>i-70).find(x=>depth(w,x,8)>1&&!blocked(w,x,8));
    assert.ok(at!==undefined);
    p.x=at;p.z=8;
    tick(w);
    assert.ok(p.swimming);
    assert.equal(p.wetness,boat?0:1);
    p.x=PLACES.camp.x;p.z=PLACES.camp.z;
    tick(w);
    assert.equal(p.wetness,boat?0:1);
    advance(w,HZ*5);
    if(!boat)assert.ok(p.wetness>0&&p.wetness<.2);
    advance(w,HZ);
    assert.equal(p.wetness,0);
    ok(act('rest'));
    assert.equal(copy(w).players.p1.wetness,0);
    p.wetness=1.01;
    assert.throws(()=>copy(w));
  }
});
