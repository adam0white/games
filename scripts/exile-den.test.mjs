import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { playerGoal, roadReader } from '../experiments/exile/frontier/wayfinding.js';
import { hallAt, DOORS, distance, bearing } from '../experiments/exile/frontier/valley.js';
import { nearStation } from '../experiments/exile/frontier/vaults.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';

test('The mine is optional before Mara. Trade and peaceful valleys do not advertise a fight',t=>{
  const host={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='.scroll'?{scrollTop:0}:null};
  const before=globalThis.document;
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
  globalThis.document={getElementById:()=>host};
  for(const difficulty of ['iron','road','hearth','winter']){
    const w=createWorld({seed:42,difficulty}),p=addPlayer(w,'p1');
    const app={w,p,panel:{page:'journal'},room:{},settings:{get:()=>''}};
    const fights=['iron','road'].includes(difficulty);
    host.dataset={};renderPanel(app,true);
    assert.equal(/data-do="readSection" data-value="deep".*Optional fights/.test(host.innerHTML),fights);
    const map=layer=>overland(app,mapReading(w,p,{selected:'mine',layer},playerGoal(app)));
    assert.equal(map('places').includes('Wolf den'),fights);
    assert.doesNotMatch(map('trade'),/Wolf den|door-mine/);
    assert.doesNotMatch(host.innerHTML,/data-value="door-mine"/,'The route is a separate, deliberate action');
    app.panel.section='deep';renderPanel(app,true);
    assert.equal(/data-value="door-mine"/.test(host.innerHTML),fights);
    app.pin='door-mine';
    assert.match(map('places'),/Clear route/);
    assert(!p.story.opening);
  }
});

test('Only a selected indoor mark steers. A changed mark stops the stride. The exit returns both seats',()=>{
  const w=createWorld({seed:42,difficulty:'iron'}),party=['p1','p2'].map(id=>({w,p:addPlayer(w,id)}));
  for(const app of party){
    const {p}=app;
    p.x=DOORS.mine.x;p.z=DOORS.mine.z;
    assert(command(w,p.id,{kind:'enter',id:'mine'}).ok);
    assert.equal(roadReader(app,playerGoal(app)),null);
    app.roomMark='den';
    const goal=playerGoal(app),read=roadReader(app,goal);
    assert.equal(goal.text,'Wolf den');assert(read()?.route);
    app.roomMark='exit';assert.equal(read(),null);
  }
  const wolf=w.enemies.find(e=>hallAt(e.x)==='mine');
  const fight=party.map(a=>({p:a.p,road:roadBearing()}));
  for(const mark of ['den','exit']){
    for(const [i,a] of party.entries()){
      a.roomMark=mark;
      const g=playerGoal(a);
      fight[i].road.face(g.point,roadReader(a,g));
    }
    for(let n=0;n<300;n++){
      const moves={};
      for(const {p,road} of fight){
        if(mark==='den'&&distance(p,wolf)<2.45){
          if(p.until<=w.tick)assert(command(w,p.id,{kind:'strike',yaw:bearing(p,wolf)}).ok);
          continue;
        }
        const turn=road.steer({x:0,z:-1},w.tick*50);
        if(turn.stop)continue;
        const d=distance(p,turn.point)/(turn.limit??1);
        moves[p.id]={x:(turn.point.x-p.x)/d,z:(turn.point.z-p.z)/d,yaw:bearing(p,turn.point)};
      }
      tick(w,moves);
      if(mark==='den'?wolf.health===0:party.every(({p})=>nearStation(w.seed,p,'exit')))break;
    }
    assert.equal(wolf.health,0);
    while(party.some(({p})=>p.until>w.tick))tick(w);
  }
  assert.equal(party.reduce((sum,{p})=>sum+p.bag.wool,0),3);
  for(const {p} of party)assert(command(w,p.id,{kind:'leave'}).ok);
});
