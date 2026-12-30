import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, tick, command } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { interval } from '../experiments/exile/hf/ensemble-cast.js';
import { depth, riverX } from '../experiments/exile/frontier/valley.js';
import { intent, maintain, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { available, gain, SKILLS, skillMilestone, xpAt } from '../experiments/exile/frontier/progress.js';
import { pathTo } from '../experiments/exile/frontier/learning.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';
import { quick } from '../experiments/exile/frontier/wayfinding.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

function valley(difficulty,lived=true){
  const w=openValley({seed:1,difficulty,lived}),p=addPlayer(w,'p1');
  return {w,p};
}
function panel(w,view,section){
  const host={dataset:{},querySelector:()=>null,querySelectorAll:()=>[]};
  const old=globalThis.document;
  globalThis.document={getElementById:()=>host};
  try{
    renderPanel({w,p:w.players.p1,panel:{page:'skills',detail:'veteran',section},settings:{get:()=>view}});
    return host.innerHTML;
  }finally{if(old)globalThis.document=old;else delete globalThis.document;}
}
const study=id=>({kind:'study',id});
const deep=w=>({x:riverX(20,w.seed),z:20});
function pass(w,n,active=0){
  for(let i=0;i<n;i++)tick(w,{p1:{x:i>=active?0:i%20<10?.3:-.3}});
}

test('Swim or take the fishing boat. Only moving in deep river water counts, even across a save.',()=>{
  for(const [difficulty,boat] of [['hearth',0],['winter',1]]){
    const {w,p}=valley(difficulty);
    w.built.boat=boat;
    for(let i=0;i<interval;i++)tick(w,{p1:{block:true,x:-.4}});
    assert.equal(p.training.skills.defence,undefined);
    Object.assign(p,deep(w));
    pass(w,interval);
    assert.ok(p.swimming);
    assert.equal(p.sailing,!!boat);
    assert.equal(p.training.skills.defence,undefined);
    pass(w,50,50);
    const copy=reopen(snapshot(w));
    pass(copy,interval-50,45);
    const q=copy.players.p1;
    assert.equal(q.training.skills.defence.minutes,23);
    assert.equal(q.training.skills.sea,undefined);
    assert.equal(q.health,100);
    assert.match(panel(copy,'tree'),/23 of 24 min/);
    pass(copy,interval,5);
    assert.equal(q.training.skills.defence.minutes,24);
    assert.equal(q.health,100);
    const list=panel(copy,'list');
    assert.match(list,/data-do="readSection" data-value="practice"/);
    const book=panel(copy,'list','practice');
    assert.match(book,/River safety.*24 min.*less wet in rain/);
    assert.doesNotMatch(book,/less stamina to block|Shield wall|Guard/);
    assert.doesNotMatch(list,/less stamina to block|Shield wall|Guard/);
    assert.deepEqual(reopen(snapshot(copy)).players.p1.training,q.training);
  }
});

test('Both skill views, prompts and receipts agree on all three purchases, including the last point',()=>{
  const {w,p}=valley('hearth');
  p.skills=SKILLS.filter(s=>s.path!=='guard').map(s=>s.id);
  gain(p,xpAt(22,p));
  const plan=()=>pathTo(w,p,'skills','veteran');
  const learn=id=>command(w,'p1',study(id));
  assert.equal(available(p),3);
  assert.deepEqual(plan().steps,['parry','draw','veteran']);
  assert.equal(learn('draw').ok,false);
  for(const mode of ['tree','list']){
    const html=panel(w,mode);
    assert.match(html,/River safety/);
    assert.match(html,/Learn Dry clothes · 1 point/);
    assert.match(html,/Strong stroke/);
    assert.match(html,/Sure footing/);
    assert.match(html,/Swim.*fishing boat.*0 of 24 min/);
    assert.doesNotMatch(html,/Riposte|Long draw|Shield wall|Guard|fight/);
  }
  for(const [id,name] of [['parry','Dry clothes'],['draw','Strong stroke']]){
    const result=learn(id);
    assert.equal(result.ok,true);
    assert.equal(actionFeedback(study(id),result,p),'Learned '+name+' · Spent 1 point');
  }
  assert.equal(plan().ready,false);
  assert.equal(available(p),1);
  assert.equal(skillMilestone(p),'');
  assert.doesNotMatch(quick(p,{}),/skillHint/);
  assert.match(learn('veteran').message,/Swim.*fishing boat/);
  for(const mode of ['tree','list'])assert.match(panel(w,mode),/disabled><span>Learn Sure footing · 1 point/);
  Object.assign(p,deep(w));
  pass(w,interval,100);
  assert.equal(plan().ready,true);
  assert.match(quick(p,{}),/skillHint/);
  for(const mode of ['tree','list']){
    const html=panel(w,mode);
    assert.match(html,/learnAction"><span>Learn Sure footing · 1 point/);
    assert.doesNotMatch(html,/Guard|less stamina to block/);
  }
  assert.equal(learn('veteran').ok,true);
  assert.equal(available(p),0);
  assert.deepEqual(plan().steps,[]);
  assert.doesNotMatch(quick(p,{}),/skillHint/);
  const copy=reopen(snapshot(w));
  assert.deepEqual(copy.players.p1.skills,p.skills);
  for(const mode of ['tree','list'])assert.match(panel(copy,mode),/All 21 skills learned/);
});

test('Drying, swimming and wading have separate bounded effects. No extra stamina or rain immunity.',()=>{
  const {w,p}=valley('winter');
  const ford={x:riverX(-111,w.seed),z:-111};
  assert.ok(depth(w,ford.x,ford.z)>0&&depth(w,ford.x,ford.z)<.84);
  const pace=(where,skills,boat=0,mounted=false)=>{
    w.built.boat=boat;
    const q={...structuredClone(p),...where,skills,mounted};
    moveHero(w,q,intent({x:1}));
    return {speed:q.speed,stamina:q.stamina};
  };
  const river=deep(w),dry={x:-15,z:10},first=['parry'],second=[...first,'draw'],third=[...second,'veteran'];
  const change=(where,before,after,boat,mounted)=>Math.round(100*pace(where,after,boat,mounted).speed/pace(where,before,boat,mounted).speed);
  assert.equal(change(river,first,second),110);
  assert.equal(change(river,first,second,1),105);
  assert.equal(change(ford,second,third),110);
  assert.equal(change(ford,second,third,0,true),100);
  assert.equal(change(dry,[],third),100);
  assert.equal(pace(river,[]).stamina,pace(river,third).stamina);
  const wet=(skills,weather,ability)=>{
    const q={...structuredClone(p),...dry,skills,wetness:.5};
    if(ability)q.training.skills.defence={ability,minutes:100};
    maintain({...w,weather},q);
    return Math.round(10000*(q.wetness-.5));
  };
  assert.equal(wet([],'clear'),-220);
  assert.equal(wet(first,'clear'),-275);
  assert.equal(wet(first,'rain'),350);
  const trained=wet(first,'rain',1000);
  assert.ok(trained>=287&&trained<350);
});

test('Older peaceful households and both combat modes retain the original branch',()=>{
  for(const [mode,lived] of [['hearth',false],['winter',false],['road',true],['iron',true]]){
    const {w,p}=valley(mode,lived);
    const html=panel(w,'tree');
    assert.match(html,/Guard/);
    assert.match(html,/Learn Riposte/);
    assert.doesNotMatch(html,/River safety|Sure footing/);
    if(lived)assert.match(html,/Move with your guard up or fight/);
    p.skills=['parry','draw','veteran'];
    Object.assign(p,deep(w));
    moveHero(w,p,intent({x:1}));
    assert.equal(Number(p.speed.toFixed(2)),2.65);
  }
});
