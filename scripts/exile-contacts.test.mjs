import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { context, nearby } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { dashboard, missionPin } from '../experiments/exile/frontier/wayfinding.js';

const move=(p,{x,z})=>Object.assign(p,{x,z});
function approach(t,npc){
  const w=createWorld({seed:7,difficulty:'road'}),p=addPlayer(w,'p1');
  function answer(npc,topic,key){
    const d=conversation(w,p,npc,context(w,p),topic);
    const choice=d.choices.find(q=>q.key===key).id;
    return command(w,p.id,{kind:'choice',npc,choice});
  }
  assert.ok(answer('mara','opening',npc==='sefa'?'case':'grain').ok);
  if(npc==='oda'){
    move(p,residentSpot(w,'nell'));
    assert.ok(answer('nell','bread','seed').ok);
    p.mounted=true;
  }
  const nodes={},original=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[]}};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const pin=missionPin(p,{id:npc==='ivo'?'river':npc==='sefa'?'crown':'bread'});
  const app={w,p,pin,touch:true,choices:[],cycleIndex:0,control:{yaw:0},settings:{get:()=>'0'},
    view:{project:()=>({visible:false})}};
  const hud=dashboard(app);
  return {w,p,app,hud,answer,nodes};
}

test('The loft route keeps facing Oda past Lev and offers the loft only within reach',t=>{
  const {w,p,app,hud,answer,nodes}=approach(t,'oda');
  move(p,{x:-93,z:53});
  assert.ok(nearby(w,p,'lev')&&!nearby(w,p,'oda'));
  hud.draw(0,true);
  assert.match(nodes.actions.innerHTML,/Face Oda/);
  w.ensemble={lev:{action:'sleep',until:w.tick+500}};
  assert.equal(hud.selected().label,'Face Oda','sleeping Lev leaves the route in front');
  assert.ok(!app.choices.some(a=>a.kind==='talk'&&a.npc==='oda'));
  assert.equal(answer('oda','bread','loft').ok,false);
  move(p,{x:-94,z:53});
  assert.equal(hud.selected(),null,'a tap on Face cannot open a conversation');
  const a=hud.selected();
  assert.equal(a.label,'Talk to Oda');
  assert.equal(a.topic,'bread');
  assert.ok(answer(a.npc,a.topic,'loft').ok);
});

test('The arrival frame shows Talk instead of the last bend before the next HUD interval',t=>{
  const {p,app,hud,nodes}=approach(t,'oda');
  move(p,{x:-93,z:53});
  app.control.following=true;
  hud.draw(100,true);
  assert.match(nodes.actions.innerHTML,/Face Oda/);
  move(p,{x:-94,z:53});
  app.control.following=false;
  hud.draw(117);
  assert.match(nodes.actions.innerHTML,/Talk to Oda/);
  assert.equal(hud.selected().kind,'talk');
});

test('Choosing Lev survives arrival, then a rescue takes priority and Oda can sleep',t=>{
  const {w,p,app,hud}=approach(t,'oda');
  move(p,{x:-93,z:53});
  hud.refresh();
  hud.cycle();
  assert.equal(hud.selected().npc,'lev');
  move(p,{x:-94,z:53});
  assert.equal(hud.selected().npc,'lev');
  const friend=addPlayer(w,'p2');
  move(friend,p);friend.health=0;
  hud.refresh();
  assert.equal(hud.selected().kind,'tend');
  friend.health=50;
  w.postTraffic={oda:{action:'sleep',retryAt:w.tick+500}};
  hud.refresh();
  assert.equal(hud.selected().label,'Oda · sleeping');
  assert.ok(app.choices.some(a=>a.npc==='lev'));
});

for(const [npc,name,site,x,z] of [
  ['ivo','Ivo','crossing',-8,1],['nell','Nell','mill',52,-30],['sefa','Safiye','fort',33,-84]
])test('A workshop on the approach to '+name+' stays available on Next',t=>{
  const {w,p,app,hud}=approach(t,npc);
  // The bowyer starts at Bell Ferry. Stage a visiting joiner at the other stalls.
  if(npc!=='ivo')Object.assign(w.carriers.find(c=>c.trade==='joiner'),{site,trip:null});
  move(p,{x,z});
  hud.refresh();
  assert.equal(hud.selected().label,'Face '+name);
  assert.equal(app.choices[1].kind,'workshop');
  move(p,residentSpot(w,npc));
  hud.refresh();
  assert.equal(hud.selected().label,'Talk to '+name);
});
