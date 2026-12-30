import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { clearPath } from '../experiments/exile/frontier/combat.js';
import { firstFight } from '../experiments/exile/frontier/sight.js';
import { today } from '../experiments/exile/frontier/folio.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { bearing, distance, stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';

function valley(){
  const w=createWorld({seed:37,difficulty:'road'}),p=addPlayer(w,'p1');
  const wolf=w.enemies.find(e=>e.kind==='wolf'&&e.x>2000);
  const app={w,p,saves:[],settings:{get:()=>'1'},control:{yaw:0},view:{project:()=>({visible:true})}};
  app.fightTips=firstFight(app,1);
  Object.assign(p,stationPoint('mine',plan(w.seed,'mine').spawn));
  return {app,p,w,wolf,tips:app.fightTips};
}

test('Only a deliberate den route previews pause. No lock hint for an unseen, blocked or stationary foe.',()=>{
  const {app,p,w,wolf,tips}=valley();
  app.control.following=true;
  app.roomMark='worker';
  assert.equal(tips.hint(),'');
  app.roomMark='den';
  assert.match(tips.hint(),/Esc.*Pause/);
  assert.match(today(app),/Retreat.*hold S/);
  app.control.following=false;
  // Around the bend on the way to the glass. Even a moving wolf
  // facing the traveller is behind cover here.
  Object.assign(p,{x:wolf.x-10,z:wolf.z+3});
  assert(!clearPath(w,p,wolf)&&distance(p,wolf)<14);
  app.control.yaw=bearing(p,wolf);
  wolf.speed=4;wolf.yaw=bearing(wolf,p);
  assert.equal(tips.hint(),'');
  Object.assign(p,{x:wolf.x-1,z:wolf.z+12});
  assert(clearPath(w,p,wolf)&&distance(p,wolf)<14);
  app.control.yaw=0;tick(w);
  assert.equal(wolf.speed,0);
  assert.equal(tips.hint(),'');
  Object.assign(p,{x:wolf.x,z:wolf.z+6});tick(w);
  assert.equal(wolf.target,p.id);
  app.view.project=()=>({visible:false});
  assert.equal(tips.hint(),'');
  app.view.project=()=>({visible:true});
  app.control.yaw=Math.PI;
  assert.equal(tips.hint(),'');
  for(let i=0;!wolf.attack&&i<2*HZ;i++)tick(w);
  assert.equal(wolf.attack.target,p.id);
  assert.match(tips.hint(),/Tab.*K.*J.*Esc/);
  app.control.target=wolf.id;
  assert.doesNotMatch(tips.hint(),/Tab/);
  for(let i=0;i<8*HZ;i++)tick(w);
  app.control.yaw=0;
  assert.equal(tips.hint(),'');
  assert.doesNotMatch(today(app),/fightTips/);
});

test('An approaching wolf offers shared field and pause advice before the first blow. Victory clears both.',()=>{
  const {app,p,w,wolf,tips}=valley();
  Object.assign(p,{x:wolf.x,z:wolf.z+6});
  tick(w);
  assert(!wolf.attack);
  app.touch=true;
  assert.match(tips.hint(),/Foe.*Guard.*Strike.*Menu/);
  assert.match(today(app),/Tap Foe.*pull the stick back/);
  p.stats.kills++;
  assert.equal(tips.hint(),'');
  assert.doesNotMatch(today(app),/fightTips/);
});

test('No solo prompt in parties, alternate difficulties, other households or with incompatible controls.',()=>{
  const {app,p,w,tips}=valley();
  app.roomMark='den';app.control.following=true;
  assert(tips.hint());
  for(const difficulty of ['iron','hearth','winter'])
    assert.equal(firstFight({...app,w:{...w,difficulty}},1),null);
  assert.equal(firstFight({...app,room:{}},1),null);
  assert.equal(firstFight({...app,saves:[{slot:2}]},1),null);
  for(const pref of ['warnings','hints']){
    app.settings.get=id=>id===pref?'0':'1';
    assert.equal(tips.hint(),'');
  }
  app.settings.get=()=>'1';
  for(const flag of ['mounted','swimming','aboard','duel','recovering']){
    p[flag]=true;assert.equal(tips.hint(),'');p[flag]=false;
  }
  assert(tips.hint());
  p.worn.hand=p.gear.find(item=>item.type==='bow').id;
  assert.equal(tips.hint(),'');
});
