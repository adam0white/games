// A traveller can take several seconds between Q presses while looking
// for the dog. The visitor stays local to the view, including in a party.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { dashboard } from '../experiments/exile/frontier/wayfinding.js';
import { fauna } from '../experiments/exile/frontier/art/fauna.js';

function camp(t){
  const w=createWorld({seed:586122443,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),view=fauna(scene,w.seed);
  t.after(()=>view.dispose());
  let time=0;
  function frames(count,opts={}){
    for(let i=0;i<count;i++){
      if(!opts.paused)time+=.05;
      view.update(w,p,null,time,.05,'light',{yaw:.85,...opts});
    }
  }
  frames(60);
  const dog=scene.children.find(m=>m.name==='Exile · dog');
  return {w,p,view,frames,dog,joint:name=>dog.getObjectByName(name)};
}

test('The camp dog waits at the end of Q without taking a rescue, contact or stale tap',t=>{
  const {w,p,view,frames}=camp(t);
  const nodes={},old=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[]}};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const app={w,p,view,choices:[],cycleIndex:0,control:{yaw:.85},settings:{get:()=>'0'},notify(){}};
  const hud=dashboard(app);
  const offered=()=>{hud.refresh();return app.choices.at(-1)?.kind==='greetDog';};
  view.project=()=>({visible:false});
  assert.equal(offered(),false);
  view.project=()=>({visible:true});
  assert.ok(offered());
  assert.equal(hud.selected().npc,'mara');
  const before=structuredClone(w);
  hud.draw(0,true);
  assert.match(nodes.actions.innerHTML,/Previous action · Greet the dog/);
  hud.cycle(-1);
  assert.equal(hud.selected().kind,'greetDog');
  hud.cycle();
  assert.equal(hud.selected().npc,'mara');
  for(let i=0;i<app.choices.length-1;i++){hud.cycle();frames(90);}
  assert.equal(hud.selected().label,'Greet the dog');
  assert.deepEqual(w,before);
  view.project=()=>({visible:false});
  assert.equal(hud.selected(),null);
  assert.equal(hud.selected(),null,'a second tap cannot open Mara');
  view.project=()=>({visible:true});
  p.story.ties.oda={state:'known',first:0,day:1};
  assert.ok(offered());
  assert.equal(app.choices.at(-1).label,'Say “gate” to the dog');
  for(let i=0;i<app.choices.length-1;i++)hud.cycle();
  const friend=addPlayer(w,'p2');
  Object.assign(friend,{x:p.x,z:p.z,health:0});
  hud.refresh();
  assert.equal(hud.selected().kind,'tend');
  p.hitAt=w.tick;
  assert.equal(offered(),false);
  p.hitAt=-500;
  frames(1,{practice:true});
  assert.equal(offered(),false);
  app.view={atlas:true};
  assert.equal(offered(),false);
});

test('The dog bows with planted paws, listens for gate and resumes patrol without writing the world',t=>{
  const {w,p,view,frames,dog,joint}=camp(t);
  const before=structuredClone(w);
  const y=name=>joint(name).getWorldPosition(new Vector3()).y-dog.position.y;
  frames(20);
  let replies=0;
  const greet=()=>replies++;
  view.dog.greet(false,greet);
  assert.equal(replies,0,'wait for the bow');
  frames(28);
  assert.equal(replies,1);
  assert.ok(y('head')<.5);
  for(const foot of ['f1p','f-1p','b1p','b-1p'])assert.ok(Math.abs(y(foot)-.08)<.012);
  const height=y('head');
  frames(30,{paused:true});
  assert.equal(y('head'),height);
  view.dog.greet(false,greet);
  frames(21);
  assert.equal(replies,1,'another tap cannot restart the same greeting');
  assert.ok(y('head')>.7&&joint('head').rotation.z<-.35);
  frames(52);
  view.dog.greet(true);
  frames(32);
  assert.ok(joint('ear1').rotation.z>.35&&joint('ear-1').rotation.z<-.35);
  assert.ok(joint('head').rotation.z>.25);
  const at=dog.position.clone();
  frames(96);
  assert.ok(dog.position.distanceTo(at)>.65);
  assert.deepEqual(w,before);
  Object.assign(p,{x:dog.position.x-1,z:dog.position.z});
  const start=dog.position.clone();
  view.dog.greet(true,greet);
  frames(24,{reduced:true});
  assert.equal(replies,2,'the still pose can answer too');
  assert.deepEqual(dog.position,start);
  assert.ok(joint('ear1').rotation.z>.35&&joint('ear-1').rotation.z<-.35);
});
