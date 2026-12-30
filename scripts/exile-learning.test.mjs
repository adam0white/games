import { strict as assert } from 'node:assert';
import test from 'node:test';
import { pathTo, researchGoal } from '../experiments/exile/frontier/learning.js';
import { tree } from '../experiments/exile/frontier/learning-view.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';
import { addPlayer, createWorld, command, restore } from '../experiments/exile/frontier/simulation.js';
import { TECH, SKILLS, xpAt, available } from '../experiments/exile/frontier/progress.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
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
const details=html=>html.slice(html.indexOf('id="studyCard"')).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');

test('Learning Ropewalk pays for shared knowledge once, leaves the recipe separate and keeps the initial choice',()=>{
  const {w,p}=village();
  Object.assign(p.bag,{stone:0,wood:3,grain:3,wool:1,rope:0});
  const app={w,p,panel:{page:'tech'},settings:{get:()=> 'tree'}};
  const before=structuredClone(p.bag);
  const quote=tree(app);
  assert.match(details(quote),/Learn Ropewalk Spend 3 barley · 1 wool/);
  assert.match(details(quote),/Unlocks .*recipes/);
  assert.deepEqual(p.bag,before);
  const action=research('weaving'),result=command(w,p.id,action);
  assert.ok(result.ok);
  const learned=tree(app);
  assert.match(learned,/data-value="weaving"[^>]+aria-pressed="true"/);
  assert.match(details(learned),/Ropewalk .*Known throughout the valley/);
  assert.match(learned,/data-do="recipeLink" data-value="rope"/);
  assert.doesNotMatch(learned,/data-do="act"/);
  assert.equal(actionFeedback(action,result,p),'Learned Ropewalk · Spent 3 barley · 1 wool');
  assert.deepEqual(p.bag,{...before,grain:0,wool:0});
  assert.equal(p.stats.craft,0);
  unchanged(w,p.id,action);
  assert.match(details(view(w,p,'tech')),/Charcoal kiln/,'a new visit can suggest a different invention');
});

test('A spent point keeps Gleaner selected while the next fresh visit suggests River keeper',()=>{
  const {w,p}=village();
  p.xp=xpAt(2);
  const app={w,p,panel:{page:'skills'},settings:{get:()=> 'tree'}};
  assert.match(details(tree(app)),/Learn Gleaner · 1 point/);
  const action=study('glean'),result=command(w,p.id,action);
  assert.ok(result.ok);
  assert.equal(actionFeedback(action,result,p),'Learned Gleaner · Spent 1 point');
  assert.equal(available(p),0);
  assert.match(details(tree(app)),/Gleaner .*Learned/);
  assert.match(details(view(w,p,'skills')),/River keeper/);
});

test('A shared prerequisite keeps the chosen destination and quotes the next step only',()=>{
  const {w,p,q}=village();
  const app={w,p,panel:{page:'tech',detail:'steel'},settings:{get:()=> 'tree'}};
  assert.match(details(tree(app)),/Learn Charcoal kiln Spend 4 timber · 2 stone/);
  assert.ok(command(w,q.id,research('kiln')).ok);
  const result=command(w,p.id,research('kiln'));
  assert.equal(result.ok,false);
  assert.equal(actionFeedback(research('kiln'),result,p),result.message);
  assert.match(details(tree(app)),/Steelmaking .*Learn Bloomery Spend 2 charcoal · 3 iron · 3 stone/);
});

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
  const hint=researchGoal(w,p,'garden');
  assert.equal(hint.point,p);
  assert.match(hint.text,/white yarrow/);
  const guide=id=>researchGoal(w,p,id,undefined,true);
  const first=guide('garden');
  assert.equal(first.point.kind,'herb');
  assert.equal(first.site,'camp');
  w.regrow[first.point.key]=w.tick+1;
  assert.notEqual(guide('garden').point.key,first.point.key);
  Object.assign(p.bag,{grain:3,wool:0});
  assert.equal(guide('weaving').point.kind,'sheep');
  for(const sheep of w.herds)if(sheep.kind==='sheep')sheep.sheared=w.day+1;
  for(const [site,market] of Object.entries(w.market))market.wool=Number(site==='mill');
  assert.equal(guide('weaving').point,PLACES.mill);
  w.market.mill.wool=0;
  assert.match(guide('weaving').text,/No local stock/);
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

test('a level-28 return can finish the tree once and gets no extra points or XP target',async()=>{
  const {level,gain}=await import('../experiments/exile/frontier/progress.js');
  const {quick}=await import('../experiments/exile/frontier/wayfinding.js');
  const {frame,today}=await import('../experiments/exile/frontier/folio.js');
  const {w,p}=village();
  p.xp=xpAt(28);
  assert.equal(SKILLS.length,21);
  assert.equal(level(p),22);
  assert.equal(available(p),21);
  for(const s of SKILLS.slice(0,-1))assert.ok(command(w,p.id,study(s.id)).ok);
  assert.equal(available(p),1);
  assert.match(quick(p,{}),/1 point to spend/);
  assert.ok(command(w,p.id,study(SKILLS.at(-1).id)).ok);
  unchanged(w,p.id,study('glean'));
  p.health=50;
  gain(p,xpAt(29)-p.xp,'craft');
  assert.equal(p.xp,xpAt(29));
  assert.equal(p.health,68,'a saved recovery at this amount of XP still replays');
  assert.equal(level(p),22);
  assert.equal(available(p),0);
  const app={p,w,panel:{page:'skills'},settings:{get:()=> 'tree'}};
  const markup=quick(p,app)+frame(app,'Skills',view(w,p,'skills'))+today(app);
  assert.match(markup,/All 21 skills learned/);
  assert.match(markup,/Level 22/);
  assert.doesNotMatch(markup,/skillHint|pointBadge|to spend|free point|next point|Level (28|29)|\d+ \/ \d+ XP|Earn a point/);
  assert.deepEqual(restore(JSON.stringify(w)).players.p1.skills,p.skills);
});

test('notify for the last usable point, suppress repeats, keep a story at the same XP',async()=>{
  const {gain,milestone}=await import('../experiments/exile/frontier/progress.js');
  const {p}=village();
  p.xp=xpAt(22)-1;p.skills=SKILLS.slice(0,-1).map(s=>s.id);
  gain(p,1);
  assert.equal(milestone(p),'Level 22 · Choose a talent in Skills.');
  gain(p,xpAt(23)-p.xp);
  assert.equal(available(p),1,'the last point can wait');
  assert.equal(milestone(p),'','nothing new was unlocked');
  p.skills.push(SKILLS.at(-1).id);
  assert.equal(milestone(p),'');
  p.banner={title:'The Last Sounding',detail:'Visit the quay.',at:p.xp};
  assert.equal(milestone(p),'The Last Sounding · Visit the quay.');
  p.skills=[];p.xp=0;
  assert.equal(available(p),0);
  gain(p,25);
  assert.equal(available(p),1);
});

test('An island permits personal study but only the valley can learn a shared invention',()=>{
  const {w,p}=village();
  Object.assign(p,ISLANDS.roads.dock);
  Object.assign(p.bag,{wood:4,stone:2});
  p.xp=xpAt(2);
  const book=view(w,p,'tech','kiln');
  assert.doesNotMatch(book,/studyNode ready|Ready to learn/);
  assert.match(book,/Charcoal kiln · Return to the valley first/);
  unchanged(w,p.id,research('kiln'));
  assert.match(view(w,p,'skills','wind'),/Second wind · Ready to learn/);
  assert.ok(command(w,p.id,study('wind')).ok);
  Object.assign(p,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  assert.match(view(w,p,'tech','kiln'),/Charcoal kiln · Ready to learn/);
  assert.ok(command(w,p.id,research('kiln')).ok);
  Object.assign(p,ISLANDS.roads.dock);
  assert.match(view(w,p,'tech','kiln'),/Charcoal kiln · Learned/);
});
