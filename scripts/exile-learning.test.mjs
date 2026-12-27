import { strict as assert } from 'node:assert';
import test from 'node:test';
import { pathTo, researchGoal } from '../experiments/exile/frontier/learning.js';
import { tree } from '../experiments/exile/frontier/learning-view.js';
import { addPlayer, createWorld, command, restore } from '../experiments/exile/frontier/simulation.js';
import { TECH, SKILLS, xpAt, available } from '../experiments/exile/frontier/progress.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';

function village(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  return {w,p,q};
}
function unchanged(w,id,action){
  const before=JSON.stringify(w);
  assert(!command(w,id,action).ok);
  assert.equal(JSON.stringify(w),before);
}
const research=id=>({kind:'research',id});
const study=id=>({kind:'study',id});
const view=(w,p,page,detail)=>tree({w,p,panel:{page,detail},settings:{get:()=> 'tree'}});

test('River works skips the clinic and subtracts completed research, including another traveller’s work',()=>{
  const {w,p,q}=village();
  const read=()=>pathTo(w,p,'tech','dikes');
  const before=JSON.stringify(w);
  const plan=read();
  assert.deepEqual(plan.steps,['garden','waterwheel','dikes']);
  assert.deepEqual(plan.total,{herb:2,grain:3,wood:5,iron:2,stone:11,rope:2});
  assert.match(view(w,p,'tech','dikes'),/Whole path · 3 inventions/);
  assert.equal(JSON.stringify(w),before);
  unchanged(w,p.id,research('dikes'));
  const own=JSON.stringify(p.bag);
  Object.assign(q.bag,{herb:2,grain:3});
  assert.ok(command(w,q.id,research('garden')).ok);
  assert.equal(JSON.stringify(p.bag),own);
  unchanged(w,p.id,research('garden'));
  assert.deepEqual(read().total,{wood:5,iron:2,stone:11,rope:2});
  Object.assign(p.bag,read().total);
  assert(read().ready);
  assert.deepEqual(read().needed,{});
  assert.equal(researchGoal(w,p,'dikes').here,true);
  for(const key of ['waterwheel','dikes'])assert.ok(command(w,p.id,research(key)).ok);
  assert.equal(p.bag.stone,0);
  assert.equal(researchGoal(w,p,'dikes'),null);
  assert.deepEqual(read().steps,[]);
  assert.match(view(w,p,'tech','dikes'),/Known throughout the valley/);
  const next=restore(JSON.stringify(w));
  assert.deepEqual(next.tech,['garden','waterwheel','dikes']);
});

test('The supply bearing abandons depleted sources and changes to stalls when a resource is unavailable',()=>{
  const {w,p}=village();
  Object.assign(p.bag,{grain:3,herb:1});
  const first=researchGoal(w,p,'garden');
  assert.equal(first.point.kind,'herb');
  assert.equal(first.site,'camp');
  w.regrow[first.point.key]=w.tick+1;
  assert.notEqual(researchGoal(w,p,'garden').point.key,first.point.key);
  Object.assign(p.bag,{grain:3,wool:0});
  assert.equal(researchGoal(w,p,'weaving').point.kind,'sheep');
  for(const sheep of w.herds)if(sheep.kind==='sheep')sheep.sheared=w.day+1;
  for(const [site,market] of Object.entries(w.market))market.wool=Number(site==='mill');
  assert.equal(researchGoal(w,p,'weaving').point,PLACES.mill);
  w.market.mill.wool=0;
  assert.match(researchGoal(w,p,'weaving').text,/No local stock/);
});

test('Characters learn independently and only a new level pays for the next talent',()=>{
  const {w,p,q}=village();
  const plan=()=>pathTo(w,p,'skills','mariner');
  assert.deepEqual(plan().steps,['boatman','tiller','mariner']);
  p.xp=xpAt(2)-1;
  unchanged(w,p.id,study('boatman'));
  p.xp++;
  unchanged(w,p.id,study('mariner'));
  assert(command(w,p.id,study('boatman')).ok);
  assert.equal(plan().ready,false);
  assert.deepEqual(q.skills,[]);
  assert.equal(available(p),0);
  assert.match(view(w,p,'skills','mariner'),/2 points/);
  p.xp=xpAt(4);
  for(const id of ['tiller','mariner'])assert(command(w,p.id,study(id)).ok);
  assert.deepEqual(plan().steps,[]);
  assert.equal(available(p),0);
});

test('Both learning pages expose every node exactly once, with one selection even on a stale bearing',()=>{
  const {w,p}=village();
  for(const [page,keys] of [['tech',Object.keys(TECH)],['skills',SKILLS.map(s=>s.id)]]){
    assert.equal(pathTo(w,p,page,'missing'),null);
    const markup=view(w,p,page,'missing');
    const items=[...markup.matchAll(/data-do="inspect" data-value="(.*?)" [^>]*class="studyNode/g)];
    assert.deepEqual(items.map(x=>x[1]).sort(),keys.sort());
    assert.equal(items.filter(x=>x[0].includes('aria-pressed="true"')).length,1);
  }
});
