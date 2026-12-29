import test from 'node:test';
import assert from 'node:assert/strict';
import {addPlayer,command,createWorld,tick} from '../experiments/exile/frontier/simulation.js';
import {settle,choose,move,replay} from '../experiments/exile/hf/playback.js';
import {exported,readJourney} from '../experiments/exile/frontier/record.js';
import {playerGoal,roadReader} from '../experiments/exile/frontier/wayfinding.js';
import {roadBearing} from '../experiments/exile/frontier/bearing.js';
import {context,interactions} from '../experiments/exile/frontier/life.js';
import {conversation} from '../experiments/exile/frontier/story/treaty.js';
import {PLACES,siteAt,bearing,distance} from '../experiments/exile/frontier/valley.js';
import {chooseLeg,legButtons,trialLeg} from '../experiments/exile/frontier/trial-road.js';
import {mapReading,overland} from '../experiments/exile/frontier/overland.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {HZ} from '../experiments/exile/frontier/mechanics.js';

function control(app,mode,site){
  const buttons=legButtons(trialLeg(app),app.p,site);
  const data=buttons.matchAll(/data-value="([^"]+)"/g);
  return [...data].find(m=>m[1].startsWith(mode+'|'))?.[1];
}
const forward={x:0,z:-1};
const settings={seed:87201,difficulty:'hearth'};
for(const [id,stops] of [
  ['relay',['hill','mine','summit','falls','fort','mill','camp']],
  ['ferry',['crossing','camp','crossing','camp','crossing','camp','crossing','camp']],
])test(id+' on horseback needs forward input and a separate action at every stop',async()=>{
  const game=settle(settings),{w}=game,p=w.players.p1;
  const act=async a=>assert((await choose(game,a)).ok);
  const claim=conversation(w,p,'mara',context(w,p),'opening').choices.find(q=>q.key==='grain');
  await act({kind:'choice',npc:'mara',choice:claim.id});
  const app={w,p,pin:'task-1-bread'};
  await act({kind:'mount'});await act({kind:'trial',id});
  assert(!playerGoal(app).route);
  assert.equal(chooseLeg(app,control(app,'road')),'road');
  for(const [i,site] of stops.entries()){
    const goal=playerGoal(app),read=roadReader(app,goal),bearingNow=roadBearing();
    assert.equal(goal.site,site);
    assert.equal(typeof read,'function');
    bearingNow.face(goal.point,read);
    assert.equal(bearingNow.steer({x:0,z:0},0),null);
    let crossed=false;
    for(let n=0;n<600;n++){
      const turn=bearingNow.steer(forward,w.tick*1000/HZ);
      if(turn.stop)break;
      if(siteAt(p)===site&&distance(p,PLACES[site])>=5.5)crossed=true;
      const yaw=bearing(p,turn.point);
      move(game,1,{x:Math.sin(yaw),z:-Math.cos(yaw),yaw,sprint:true});
    }
    assert(crossed,'cross the town boundary before stopping at '+site);
    assert(distance(p,PLACES[site])<5.5);
    assert(!bearingNow.active);
    assert(!read().route);
    const aid=interactions(w,p).find(a=>a.kind==='aid');
    assert.equal(aid.action,id==='relay'?'beacon':i%2?'unload':'load');
    if(id==='ferry'&&i===7)assert.equal(aid.label,'Unload 1 sack');
    await act({kind:'aid',action:aid.action});
    move(game,1,{});
    assert.equal(read(),null,'the old bearing cannot steer the next leg');
  }
  assert.equal(w.trial,null);
  assert(p.lastTrial.won&&p.lastTrial.contributed);
  assert.equal(p.records[id].wins,1);
  assert.equal(app.pin,'task-1-bread');
  assert.equal(playerGoal(app).title,'The last sowing');
  const file=exported(w,game.record);
  assert(!file.includes('trialWay'));
  const copy=await replay(readJourney(file),async()=>{});
  assert.equal(exported(copy.w,copy.record),file);
});

test('a companion moves the relay while the map is open or forward is held',()=>{
  const w=createWorld(settings),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  for(const p of [a,b])assert(command(w,p.id,{kind:'trial',id:'relay'}).ok);
  const app={pin:'road-mill'};
  const refresh=()=>{app.w=structuredClone(project(w,a.id));app.p=app.w.players[a.id];};
  refresh();
  const reading=selected=>mapReading(app.w,app.p,{selected},playerGoal(app));
  assert.equal(reading().selected,'hill');
  const first=control(app,'road','hill');
  const before=panelStateKey(app.w,app.p,'map');
  assert.equal(chooseLeg(app,first),'road');
  const goal=playerGoal(app),read=roadReader(app,goal),r=roadBearing();
  r.face(goal.point,read);
  assert(!r.steer(forward,0).stop);
  assert(!command(w,a.id,{kind:'aid',action:'beacon'}).ok,'a route grants no interaction from camp');
  b.x=PLACES.hill.x;b.z=PLACES.hill.z;
  assert(command(w,b.id,{kind:'aid',action:'beacon'}).ok);
  refresh();
  assert.notEqual(panelStateKey(app.w,app.p,'map'),before);
  assert.equal(chooseLeg(app,first),false);
  assert(r.steer(forward,120).stop);
  assert.equal(playerGoal(app).site,'mine');
  assert.equal(reading().selected,'mine');
  assert.equal(reading('fort').selected,'fort');
  assert.doesNotMatch(overland(app,reading()),/door-mine|Cart now/);
  assert.doesNotMatch(overland(app,reading('summit')),/Follow survey/);
  assert.equal(app.pin,'road-mill');
  assert.equal(w.trial.points[a.id],0);
  assert.equal(w.trial.points[b.id],1);
});

test('direct, detour, cancel and a new run never commandeer the saved route',()=>{
  const w=createWorld(settings),p=addPlayer(w,'p1'),app={w,p,pin:'road-mill'};
  assert(command(w,p.id,{kind:'trial',id:'relay'}).ok);
  const before=JSON.stringify(w);
  assert.equal(chooseLeg(app,control(app,'road','fort')),'road');
  assert.equal(playerGoal(app).site,'fort');
  assert(playerGoal(app).route);
  assert.equal(chooseLeg(app,control(app,'direct','fort')),'direct');
  assert(!playerGoal(app).route);
  assert.equal(playerGoal(app).point,PLACES.fort);
  assert.equal(chooseLeg(app,control(app,'clear','fort')),'clear');
  assert.equal(playerGoal(app).site,'hill');
  assert(!playerGoal(app).route);
  const road=control(app,'road');
  assert(chooseLeg(app,road));
  assert.equal(JSON.stringify(w),before);
  w.trial.until=w.tick+1;tick(w);
  assert.equal(playerGoal(app).site,'mill');
  assert(command(w,p.id,{kind:'trial',id:'relay'}).ok);
  assert.equal(chooseLeg(app,road),false);
  assert(!playerGoal(app).route);
  assert.equal(app.pin,'road-mill');
});
