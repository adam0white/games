// Dec 28 map playtest. Use the same prompts as E and Q, then ask the real
// dialogue renderer and simulation which choices and transfers are possible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { context, interactions, nearby, travelCost } from '../experiments/exile/frontier/life.js';
import { roadVoice } from '../experiments/exile/frontier/road-voices.js';
import { carrierSpot } from '../experiments/exile/frontier/wayfarers.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { dockAt, meetingAt } from '../experiments/exile/frontier/navigation.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { bearing, blocked, distance, DOORS, PLACES, siteAt } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BELL, NEEDLE_ROUTE } from '../experiments/exile/frontier/needle.js';
import { renderPanel, syncPanelReadings } from '../experiments/exile/frontier/panels.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { travels } from '../experiments/kit/move.js';
import * as guide from '../experiments/exile/frontier/wayfinding.js';
import { crossingTrip } from './exile-timetable.mjs';

const move=(p,{x,z})=>Object.assign(p,{x,z});
const original=globalThis.document;
function session(t,opening='grain',seed=7){
  const w=createWorld({seed,difficulty:'road'}),p=addPlayer(w,'p1');
  const nodes={};
  const node=()=>({style:{},dataset:{},attributes:{'aria-hidden':'true'},
    setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},
    querySelectorAll:()=>[],querySelector:s=>s==='.scroll'?{scrollTop:0}:null});
  globalThis.document={getElementById:id=>nodes[id]??=node()};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const app={w,p,choices:[],cycleIndex:0,settings:{get:()=>'0'},control:{yaw:0},notify(){},
    view:{project:()=>({x:1,y:1,visible:true})}};
  const hud=guide.dashboard(app);
  function draw(pin=app.pin){
    app.pin=pin;hud.draw(0,true);
    return app.choices[app.cycleIndex];
  }
  function act(intent){
    const result=command(w,p.id,intent);
    assert.ok(result.ok,result.message);
  }
  function choose(npc,topic,key){
    if(!nearby(w,p,npc))move(p,residentSpot(w,npc));
    const d=conversation(w,p,npc,context(w,p),topic);
    act({kind:'choice',npc,choice:d.choices.find(q=>q.key===key).id});
  }
  choose('mara','opening',opening);
  return {w,p,app,hud,draw,nodes,act,choose};
}

test('A passing maker can greet the rider once, without interrupting the road or drowning out danger',t=>{
  const {w,p,app,draw,nodes}=session(t,'grain',1);
  const c=w.carriers.find(c=>c.trade==='smith');
  while(w.tick<c.trip.depart+4)tick(w);
  const approach=()=>{
    move(p,carrierSpot(w,c));
    p.z+=11;p.yaw=0;p.speed=8;
    assert.equal(roadVoice(w,p)?.id,c.trade);
  };
  approach();
  app.view.project=()=>({visible:false});
  const original=draw('road-mill');
  assert.equal(nodes.popup.innerHTML,'','maker outside the view');
  app.view.project=()=>({x:1,y:1,visible:true});
  for(let i=0;i<5;i++)tick(w);
  approach();
  const state=JSON.stringify(w);
  assert.equal(draw()?.kind,original?.kind);
  assert.match(nodes.popup.innerHTML,/Charcoal.*flaw in iron/);
  assert.equal(app.pin,'road-mill');
  assert.equal(JSON.stringify(w),state);
  p.warmth=2;
  draw();
  assert.match(nodes.popup.innerHTML,/Freezing/);
  assert.doesNotMatch(nodes.popup.innerHTML,/Charcoal/);
  p.warmth=90;
  for(let i=0;i<HZ*55;i++)tick(w);
  approach();
  draw();
  assert.doesNotMatch(nodes.popup.innerHTML,/Charcoal/);
});

test('A map pin keeps the job visible without changing the bearing',t=>{
  const {w,p,draw,nodes}=session(t,'grain',87201);
  draw('mill');
  assert.match(nodes.objective.innerHTML,/The last sowing/);
  assert.match(nodes.objective.innerHTML,/Nell/);
  assert.match(nodes.objective.innerHTML,/Barley Mill · Direct/);
  assert.equal(guide.currentGoal(w,p,'mill').point,PLACES.mill);
  assert.equal(guide.bearingGoal(w,p,'mill').label,'Barley Mill');
  draw('road-mill');
  assert.match(nodes.objective.innerHTML,/The last sowing/);
  assert.match(nodes.objective.innerHTML,/shallow crossing/);
  assert.equal(guide.currentGoal(w,p,'road-mill').route,true);
  draw('hill');
  assert.doesNotMatch(nodes.objective.innerHTML,/The last sowing/);
});

test('arriving on horseback at Long Quay opens the ferry terms without booking',t=>{
  const {p,nodes,draw}=session(t);
  p.mounted=true;
  move(p,PLACES.harbour);
  assert.equal(draw('road-harbour').label,'Dismount for ferry');
  assert.match(nodes.objective.innerHTML,/data-value="ferry".*Ferry to South Roads.*30 min.*Dismount/);
  p.mounted=false;
  draw();
  assert.doesNotMatch(nodes.objective.innerHTML,/Open journal|Dismount/);
  assert.match(nodes.objective.innerHTML,/data-value="ferry"/);
});

test('Face follows all five island paths from each berth and stops within reach at either end',()=>{
  const w=createWorld({seed:2419740339,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const app={w,p};
  function follow(island,stop){
    const first=guide.playerGoal(app),road=roadBearing();
    assert.ok(first.route,island.name+' '+first.text);
    road.face(first.point,guide.roadReader(app,first));
    for(let i=0;i<600;i++){
      const next=road.steer({x:0,z:-1},i*1000/HZ);
      if(next.stop){
        assert.equal(stop(p)?.id,island.id);
        return;
      }
      const yaw=bearing(p,next.point);
      moveHero(w,p,intent({yaw,x:Math.sin(yaw),z:-Math.cos(yaw)}));
    }
    assert.fail(island.name+' · '+first.title+' stalled at '+[p.x,p.z]);
  }
  for(const island of Object.values(ISLANDS))for(const berth of island.landings){
    move(p,berth);
    p.course=island.id;
    follow(island,meetingAt);
    // In pre-traveller saves a course to South Roads also means
    // “follow the main story”. Pick a different island for the return.
    p.course=island.id==='light'?'arch':'light';
    follow(island,dockAt);
  }
});

test('Barley Mill hands the road to Nell before she comes within speaking distance',t=>{
  const {w,p,draw,nodes}=session(t);
  move(p,{x:49,z:-13});
  assert.equal(siteAt(p),'mill');
  const nell=residentSpot(w,'nell');
  assert.ok(distance(p,nell)>5.2);
  for(const pin of ['road-mill','mill']){
    const goal=guide.currentGoal(w,p,pin);
    assert.equal(goal.npc,'nell');
    assert.ok(!goal.here);
    assert.equal(goal.title,'The last sowing');
    assert.match(draw(pin).label,/Face Nell/);
    assert.match(nodes.objective.innerHTML,/Nell.*\d+ m/);
    assert.doesNotMatch(nodes.objective.innerHTML,/Open journal|buy timber/);
    assert.match(nodes.pinOverlay.innerHTML,/◆ Nell/);
  }
  w.postTraffic={nell:{action:'sleep',retryAt:w.tick+500}};
  draw('mill');
  assert.match(nodes.objective.innerHTML,/Try around/);
  move(p,nell);
  const asleep=draw('road-mill');
  assert.match(asleep.label,/Nell · sleeping/);
  assert.match(nodes.objective.innerHTML,/Try around/);
  delete w.postTraffic;
  assert.equal(draw().topic,'bread');
  assert.match(nodes.objective.innerHTML,/The last sowing/);
  assert.doesNotMatch(nodes.objective.innerHTML,/Open journal/);
});

// Keep forward held once, exactly as the keyboard controller does. The first
// turn, the settlement edge and the final obstruction are one continuous trip.
function walkToContact({w,p,draw},pin,npc,pauseEvery=0){
  const read=()=>guide.currentGoal(w,p,pin);
  const steering=roadBearing(),first=read(),rider=p.mounted;
  assert.ok(first.route);
  steering.face(first.point,read);
  assert.equal(steering.steer({x:0,z:0},0),null,'facing the marker alone never moves the traveller');
  const limit=(first.meters/(rider?5:2)+10)*HZ;
  for(let i=0;i<limit;i++){
    if(pauseEvery&&i&&i%pauseEvery===0){
      assert.equal(steering.steer({x:0,z:0},(i-.5)*1000/HZ),null);
      assert.equal(steering.active,true);
    }
    const next=steering.steer({x:0,z:-1},i*1000/HZ);
    if(next.stop){
      assert.ok(nearby(w,p,npc),'stopped at '+[p.x,p.z]+' before reaching '+npc);
      assert.equal(draw(pin).npc,npc);
      return;
    }
    const yaw=bearing(p,next.point);
    moveHero(w,p,intent({yaw,x:Math.sin(yaw),z:-Math.cos(yaw)}));
    assert.equal(p.swimming,false);
    assert.equal(p.mounted,rider);
    assert.ok(!blocked(w,p.x,p.z,rider?.57:.34));
  }
  assert.fail('did not finish the approach to '+npc+' at '+[p.x,p.z]+' in seed '+w.seed);
}
test('Mara names what goes into the pack, stays at camp and changes the return fare',()=>{
  for(const key of ['grain','cart']){
    const w=createWorld({seed:7,difficulty:'road'}),p=addPlayer(w,'p1');
    const {grain,wood,coin}=p.bag,camp=w.market.camp.grain;
    const q=conversation(w,p,'mara',context(w,p),'opening').choices.find(c=>c.key===key);
    assert.ok(command(w,p.id,{kind:'choice',npc:'mara',choice:q.id}).ok);
    const gains=[p.bag.grain-grain,w.market.camp.grain-camp,p.bag.coin-coin,p.bag.wood-wood];
    if(key==='cart'){
      assert.match(q.detail,/3 crowns and 2 timber\. Ride free to camp on cart routes you’ve found\./);
      assert.deepEqual(gains,[0,0,3,2]);
    }else{
      assert.equal(q.label,'Split the seven sacks');
      assert.match(q.detail,/4 barley to eat, sow or sell\. Give 3 to the camp stall\./);
      assert.deepEqual(gains,[4,3,0,0]);
    }
    for(const site of ['hill','mill','fort','marsh']){
      move(p,PLACES[site]);
      assert.equal(travelCost(w,p,'camp'),null);
      tick(w);
      assert.ok(p.visited.includes(site));
      assert.equal(travelCost(w,p,'camp').coin===0,key==='cart');
    }
  }
});

test('All three replies to Mara offer a road to the next contact and keep the journal openable',t=>{
  for(const opening of ['cart','grain','case'])for(const riding of [false,true]){
    const run=session(t,opening),{nodes,act,draw}=run;
    if(riding)act({kind:'mount'});
    draw(null);
    assert.match(nodes.objective.innerHTML,/data-value="journal"/);
    assert.match(nodes.objective.innerHTML,opening==='case'?/A charge in red ink/:/The last sowing/);
    walkToContact(run,null,opening==='case'?'sefa':'nell');
  }
});
test('A rider can stop and resume at the ford without losing the road to Safiye',t=>{
  for(const seed of [3104153668,4125105482]){
    const run=session(t,'case',seed);
    run.act({kind:'mount'});
    walkToContact(run,null,'sefa',17);
  }
});

test('The final stretch to Nell clears the inn and mill by road and by tracked quest',t=>{
  const angle=19*Math.PI/12;
  const starts=[[39,-15,7],[66,-27,3],[49+17*Math.cos(angle),-27+17*Math.sin(angle),7]];
  for(const [x,z,seed] of starts)for(const riding of [false,true]){
    const run=session(t,'grain',seed),{p}=run;
    move(p,{x,z});
    p.mounted=riding;
    const pin=riding?'road-mill':guide.missionPin(p,{id:'bread'});
    walkToContact(run,pin,'nell');
  }
});

test('The selected story, an explicit Q choice and a rescue each keep their priority',t=>{
  const {w,p,app,hud,draw,choose}=session(t);
  choose('nell','bread','seed');
  move(p,residentSpot(w,'oda'));
  const task=guide.missionPin(p,{id:'treaty'});
  assert.equal(draw(task).topic,'treaty');
  assert.equal(draw('road-hill').topic,'bread');
  const count=app.choices.length;
  for(let i=0;i<count&&app.choices[app.cycleIndex].page!=='market';i++)hud.cycle();
  assert.equal(app.choices[app.cycleIndex].page,'market');
  move(p.horse,p);
  assert.ok(interactions(w,p).some(a=>a.kind==='mount'));
  assert.equal(draw().page,'market','a new action must not reset Q');
  app.solo={problem:'Storage full.'};
  assert.equal(draw().page,'market','a save failure must not reset Q');
  app.solo.problem='';
  assert.equal(draw().page,'market','a retry must not reset Q');
  const friend=addPlayer(w,'p2');
  move(friend,p);friend.health=0;
  assert.equal(draw().kind,'tend');
});

test('A quest giver doing a supply run does not interrupt the trip or unlock the home conversation',t=>{
  const {w,p,app,draw}=session(t);
  const pin=guide.missionPin(p,{id:'bread'});
  w.postTraffic={nell:{point:{...PLACES.camp,id:'nell',site:'camp'},action:'seek'}};
  const goal=guide.currentGoal(w,p,pin);
  assert.equal(goal.route,true);
  assert.match(goal.text,/Nell is on an errand/);
  assert.equal(goal.place,'Wait at Barley Mill');
  draw(pin);
  assert.ok(!app.choices.some(a=>a.npc==='nell'&&a.topic==='bread'));
  move(p,PLACES.mill);draw(pin);
  assert.ok(!app.choices.some(a=>a.npc==='nell'));
  delete w.postTraffic;
  assert.equal(draw(pin).topic,'bread');
});

test('Route hints respect the player setting, touch controls and the reading pause',t=>{
  const {app,draw,nodes}=session(t);
  draw();
  assert.doesNotMatch(nodes.actions.innerHTML,/to follow/);
  app.settings.get=key=>key==='hints'?'1':'0';
  draw();
  assert.match(nodes.actions.innerHTML,/R.*Hold.*W.*to follow/);
  app.touch=true;draw();
  assert.doesNotMatch(nodes.actions.innerHTML,/to follow/);
  app.clockHeld=true;draw();
  assert.match(nodes.objective.innerHTML,/Tap Face/);
  assert.match(nodes.location.innerHTML,/Paused/);
  app.touch=false;draw();
  assert.match(nodes.objective.innerHTML,/R.*Hold W/);
  assert.doesNotMatch(nodes.actions.innerHTML,/to follow/);
});

test('Facing the first road leaves only the forward instruction until steering is cancelled',t=>{
  const {w,p,app,draw,nodes}=session(t);
  const road=roadBearing(),read=()=>guide.currentGoal(w,p,null);
  app.control={yaw:0,get following(){return road.active;}};
  app.settings.get=k=>k==='hints'?'1':'0';
  app.clockHeld=true;
  app.reading={};
  road.face(read().point,read);
  app.touch=true;draw();
  assert.match(nodes.objective.innerHTML,/Push the stick up/);
  assert.doesNotMatch(nodes.objective.innerHTML,/Tap Face/);
  assert.match(nodes.objective.innerHTML,/data-value="journal".*Barley Mill/);
  assert.match(nodes.location.innerHTML,/Paused/);
  app.touch=false;draw();
  assert.match(nodes.objective.innerHTML,/Hold W to follow/);
  assert.doesNotMatch(nodes.objective.innerHTML,/Press R/);
  app.clockHeld=false;draw();
  assert.doesNotMatch(nodes.actions.innerHTML,/Face marker/);
  assert.match(nodes.actions.innerHTML,/Hold.*W.*to follow/);
  p.warmth=2;draw();
  assert.match(nodes.popup.innerHTML,/Freezing/);
  assert.doesNotMatch(nodes.actions.innerHTML,/to follow/);
  p.warmth=90;
  road.steer({x:1,z:0},0);
  draw();
  assert.match(nodes.actions.innerHTML,/Face marker/);
  road.face(read().point,read);
  app.room={};app.reading=null;p.sleepUntil=w.tick+30*HZ;draw();
  assert.match(nodes.location.innerHTML,/Rest 1\/1/);
  assert.match(nodes.actions.innerHTML,/Face marker/);
});

test('Cinder Deep is named, prompts dismount first, then entry, without losing Tam',t=>{
  const {w,p,app,draw,act}=session(t);
  move(p,DOORS.mine);p.mounted=true;
  assert.ok(interactions(w,p).some(a=>a.npc==='tam'));
  assert.match(draw('door-mine').label,/Dismount.*Cinder Deep/);
  assert.ok(!app.choices.some(a=>a.kind==='enter'));
  act({kind:'mount'});
  const door=draw();
  assert.equal(door.kind,'enter');
  assert.equal(door.id,'mine');
  assert.ok(app.choices.some(a=>a.npc==='tam'));
  const mark=guide.bearingGoal(w,p,'door-mine');
  assert.equal(mark.label,'Cinder Deep');
  assert.equal(guide.bearingGoal(w,p,'door-missing'),null);
  assert.equal(guide.bearingGoal(w,p,''),null);
  act({kind:'enter',id:door.id});
  assert.equal(guide.pinAfterStop(p,'door-mine','enter'),null);
});

function visit({w,p}){
  move(p,residentSpot(w,'nell'));
  const {x,z}=p;
  p.bag.herb=2;
  w.visits.nell={x,z,start:{x,z},to:p.id,at:w.tick,duration:1,leave:w.tick+400,need:'herb'};
}
test('An appeal opens Work. Giving one yarrow is a separate, explicit decision',t=>{
  const run=session(t),{w,p,app,hud,draw,nodes,act,choose}=run;
  choose('nell','bread','seed');
  visit(run);
  const offer=draw('road-hill');
  assert.match(offer.label,/Ask Nell about yarrow/);
  const a=hud.selected();
  assert.equal(a.topic,'assistance');
  renderPanel({...app,panel:{page:'talk',npc:a.npc,topic:a.topic}},true);
  assert.match(nodes.panel.innerHTML,/Have you any yarrow to spare.*Give 1 yarrow.*I can’t today/);
  assert.equal(p.bag.herb,2);
  act({kind:'help',npc:a.npc,method:'help',visit:w.visits.nell.at});
  assert.equal(p.bag.herb,1);
});
test('A caller’s countdown advances in a party without replacing the buttons. Expiry retires the request.',t=>{
  const run=session(t),{w,p,app,choose,nodes}=run;
  choose('nell','bread','seed');
  visit(run);
  app.panel={page:'talk',npc:'nell',topic:'assistance'};
  const key=()=>panelStateKey(w,p,'talk',app.panel);
  renderPanel(app,true);
  assert.doesNotMatch(nodes.panel.innerHTML,/data-appeal-left/,'Ordinary solo stays paused');
  app.room={};
  renderPanel(app,true);
  assert.match(nodes.panel.innerHTML,/data-appeal-left>20s left/);
  const opened=key(),clock={textContent:''},host={querySelector:s=>s==='[data-appeal-left]'?clock:null};
  const call=w.visits.nell;
  w.tick=call.leave-1;
  syncPanelReadings(app,host);
  assert.equal(clock.textContent,'1s left');
  assert.equal(key(),opened);
  w.tick++;
  assert.notEqual(key(),opened);
  renderPanel(app,true);
  assert.doesNotMatch(nodes.panel.innerHTML,/data-appeal-left|I can’t today/);
  assert.equal(command(w,p.id,{kind:'help',npc:'nell',method:'help',visit:call.at}).ok,false);
  assert.equal(p.bag.herb,2);
});

test('A simultaneous request for yarrow stays available on Q behind the pinned story',t=>{
  const run=session(t),{p,app,hud,draw}=run;
  visit(run);
  assert.equal(draw(guide.missionPin(p,{id:'bread'})).topic,'bread');
  assert.equal(app.choices.filter(a=>a.npc==='nell').length,2);
  hud.cycle();
  assert.equal(hud.selected().topic,'assistance');
});
test('If an appeal ends between the last frame and E, never open a different conversation',t=>{
  const run=session(t),{w,hud,draw,choose}=run;
  choose('nell','bread','seed');
  visit(run);
  assert.equal(draw('road-hill').topic,'assistance');
  delete w.visits.nell;
  assert.equal(hud.selected(),null);
  assert.equal(hud.selected().npc,'nell');
});

test('A pinned survey faces the instrument after dismount. Q still offers the horse until the rider walks away',t=>{
  const {w,p,app,hud,draw,nodes,act}=session(t,'grain',41580450);
  app.settings.get=k=>k==='hints'?'1':'0';
  for(const [site,x,z,target] of [['falls',-19,-106,'flood notch'],['summit',-56,-141,'beacon']]){
    move(p,{x,z});p.mounted=true;
    assert.equal(draw('survey').label,'Dismount · Survey');
    act({kind:'mount'});
    assert.equal(draw().label,'Face the '+target);
    assert.match(nodes.actions.innerHTML,/Hold.*W.*to walk/);
    assert.doesNotMatch(nodes.actions.innerHTML,/Mount/);
    assert.equal(command(w,p.id,{kind:'survey',id:site}).ok,false,'too far to read');
    hud.cycle();
    assert.equal(hud.selected().label,'Mount horse');
    hud.cycle();
    assert.equal(hud.selected().kind,'orient');
    move(p,PLACES[site]);
    assert.equal(hud.selected(),null,'a stale Face tap cannot take a reading');
    assert.equal(hud.selected().id,site);
    act({kind:'survey',id:site});
    while(w.tick<p.until)tick(w);
  }
  assert.equal(draw().label,'Face the stair');
  hud.cycle();
  assert.equal(hud.selected().kind,'cache');
  const q=addPlayer(w,'p2');
  move(q,p);q.health=0;
  assert.equal(draw().kind,'tend');
});

test('A flood reading cannot take a chosen route or displace a marked load',t=>{
  const {w,p,draw}=session(t);
  move(p,PLACES.falls);
  for(const pin of ['road-hill','hill','door-mine','task-1-bread','agreement','carrier-joiner','survey']){
    assert.equal(guide.pinAfterStop(p,pin,'survey'),pin);
  }
  assert.equal(guide.pinAfterStop(p,null,'survey'),'survey');
  p.tradeSlip={key:'grain',to:'mill',amount:2,sold:0};
  move(p,PLACES.mill);
  const g=guide.currentGoal(w,p,'road-mill');
  assert.ok(g.here&&g.trade);
  assert.equal(draw('road-mill').page,'market');
});

test('The survey guides the return from the bell. A direct pin warns of the drop',t=>{
  const {w,p}=session(t);
  move(p,NEEDLE_BELL);
  w.marks={falls:true,summit:true};p.artifacts.push('almanac');
  const step=guide.currentGoal(w,p,'survey');
  assert.ok(step.route);
  assert.match(step.text,/stairs down/i);
  assert.ok(distance(step.point,NEEDLE_ROUTE.at(-2))<distance(p,NEEDLE_ROUTE.at(-2)));
  const direct=guide.currentGoal(w,p,'camp');
  assert.equal(direct.point,PLACES.camp);
  assert.equal(direct.place,'Steep drop','landscape keeps the warning when the body is folded');
  assert.match(direct.text,/stairs/i);
});

test('The road arrow turns with the view even when the next bend is behind the camera',t=>{
  const {app,p,draw,nodes}=session(t,'case',87201);
  // The surveyed road north of Bell Ferry runs due north. Toll Fort is
  // northeast of here. The arrow must use the road, even with no projection.
  move(p,{x:-27,z:-27});
  app.view.project=()=>({visible:false});
  for(const degrees of [0,45,-45,90,-90,165,-165]){
    app.control.yaw=-degrees*Math.PI/180;
    draw('road-fort');
    assert.match(nodes.compass.innerHTML,/class="roadArrow"/);
    assert.ok(nodes.compass.innerHTML.includes('rotate('+degrees+' '));
    assert.match(nodes.compass.attributes['aria-label'],/Next marker north\./);
  }
});

test('A road marker disappears at the town boundary and resumes on exit without a turn',t=>{
  for(const mounted of [false,true]){
    const {p,act,draw,hud,nodes,app}=session(t,'case',87201);
    if(mounted)act({kind:'mount'});
    move(p,{x:-12,z:-10.001});
    draw('road-fort');
    assert.match(nodes.compass.innerHTML,/roadArrow/);
    assert.doesNotMatch(nodes.pinOverlay.innerHTML,/waypoint/);
    // Cross the boundary between ordinary HUD updates. The bearing rounds
    // to the same value on both sides and cannot invalidate the cache.
    p.z=-9.999;hud.draw(1);
    assert.equal(siteAt(p),'crossing');
    assert.doesNotMatch(nodes.compass.innerHTML,/roadArrow|<b /);
    p.z=-10.001;hud.draw(2);
    assert.match(nodes.compass.innerHTML,/roadArrow/);
    assert.equal(app.pin,'road-fort');
    assert.equal(p.mounted,mounted);
  }
});

test('Road guidance keeps real contacts, direct pins and the dismount warning',t=>{
  const {w,p,draw,nodes,act}=session(t,'grain',87201);
  act({kind:'mount'});
  draw('road-mill');
  assert.doesNotMatch(nodes.compass.innerHTML,/roadArrow|<b /);
  assert.doesNotMatch(nodes.pinOverlay.innerHTML,/waypoint/);
  draw('mill');
  assert.match(nodes.pinOverlay.innerHTML,/waypoint/);
  move(p,{x:49,z:-13});
  draw('road-mill');
  assert.doesNotMatch(nodes.compass.innerHTML,/roadArrow/);
  assert.match(nodes.pinOverlay.innerHTML,/◆ Nell/);
  move(p,PLACES.falls);
  draw('road-fort');
  assert.match(nodes.compass.innerHTML,/roadArrow/);
  w.flood=.96;
  assert.match(draw().label,/Dismount · Deep water/);
  assert.doesNotMatch(nodes.compass.innerHTML,/roadArrow/);
});

test('The compass exposes one heading and one bearing, with east and west on the right sides',t=>{
  const {app,p,draw,nodes}=session(t);
  move(p,{x:0,z:0});
  app.control.yaw=-Math.PI/4;
  draw('keep');
  const compass=nodes.compass;
  assert.equal(compass.attributes['aria-hidden'],undefined);
  assert.equal(compass.attributes.role,'img');
  assert.match(compass.attributes['aria-label'],/northwest.*northeast/i);
  assert.match(compass.innerHTML,/left:50.00%[^>]*>NW</);
  assert.doesNotMatch(compass.innerHTML,/<(?:span|i|b) (?![^>]*aria-hidden="true")/);
  app.control.yaw=Math.PI/4;
  draw('mine');
  assert.match(compass.attributes['aria-label'],/northeast.*northwest/i);
});

test('Tracking paid work abroad leads to the ferry. The job survives both crossings',t=>{
  const {w,p,app,act,draw,nodes}=session(t);
  const npc='mara';
  move(p,residentSpot(w,npc));
  act({kind:'contract',npc,action:'read',day:w.day});
  const id=p.pact.serial,price=p.pact.wage;
  act({kind:'contract',npc,id,action:'sign',price});
  const label='Mara · '+price+' crowns';
  assert.equal(guide.chooseMarker(app,'agreement').label,label);
  move(p,PLACES.harbour);
  crossingTrip(w,p,{kind:'passage'});
  assert.equal(guide.playerGoal(app).id,'straits','going exploring does not immediately point back');
  const local=guide.chooseMarker(app,'agreement');
  assert.equal(local.label,label);
  assert.equal(local.point,ISLANDS.roads.dock);
  assert.equal(local.here,true);
  assert.match(guide.playerGoal(app).text,/free ferry/i);
  assert.equal(draw().kind,'quay');
  assert.match(nodes.objective.innerHTML,/Mara.*ferry/i);
  assert.doesNotMatch(nodes.objective.innerHTML,/Maud/);
  assert.doesNotMatch(nodes.objective.innerHTML,/\b0 m\b/);
  const position={x:p.x,z:p.z};
  move(p,ISLANDS.roads.goal);
  const first=guide.playerGoal(app);
  assert.equal(first.landing,ISLANDS.roads.dock);
  assert.equal(first.route,true);
  const follow=guide.roadReader(app,first);
  assert.ok(follow().meters>15);
  move(p,ISLANDS.green.goal);
  assert.equal(follow(),null,'the change of map must release steering');
  const other=guide.playerGoal(app);
  assert.equal(other.landing,ISLANDS.green.dock);
  assert.match(other.text,/South Roads/);
  move(p,position);
  crossingTrip(w,p,{kind:'packet',id:'roads'});
  const home=guide.playerGoal(app);
  assert.equal(home.title,label);
  assert.equal(home.site,'camp');
  assert.equal(p.pact.serial,id);
  assert.equal(p.pact.held,price);
  draw();
  assert.equal(app.ferryPin,null);
  assert.ok(app.choices.some(a=>a.kind==='passage'));
});

test('Continue restores only the chosen household and leaves unknown local data untouched',t=>{
  const {app,w,p,draw,hud}=session(t);
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const store=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)}});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;});
  draw('road-mill');
  assert.equal(store.size,0,'private parties have no local slot');
  app.pinSlot=1;draw('road-hill');
  assert.equal(guide.restorePin(w,p,1),'road-hill');
  assert.equal(guide.restorePin(w,p,2),null);
  app.solo={problem:'Another tab saved this household.'};
  draw('road-fort');
  assert.equal(app.pin,'road-fort');
  assert.equal(guide.restorePin(w,p,1),'road-hill');
  draw(null);
  assert.equal(guide.restorePin(w,p,1),'road-hill');
  app.solo.problem='Storage full.';
  draw('road-mill');
  assert.equal(guide.restorePin(w,p,1),'road-hill');
  app.solo.problem='';draw();
  assert.equal(guide.restorePin(w,p,1),'road-mill');
  draw('road-hill');
  assert.equal(guide.restorePin({...w,seed:42},p,1),null);
  assert.equal(guide.restorePin(w,{...p,story:{...p.story,generation:p.story.generation+1}},1),null);
  app.pinSlot=2;hud.reset();draw('door-mine');
  assert.equal(guide.restorePin(w,p,1),'road-hill');
  assert.equal(guide.restorePin(w,p,2),'door-mine');
  draw(null);
  assert.equal(guide.restorePin(w,p,2),null);
  assert.equal(store.size,1);
  const [key]=store.keys();
  for(const mode of ['same-browser','another-device'])assert.equal(travels(key,mode),false);
  for(const value of ['{','null','false','{}','{"format":"another app"}','{"format":"alder-routes/1","slots":{"1":42}}']){
    store.set(key,value);hud.reset();draw('road-fort');
    assert.equal(guide.restorePin(w,p,2),null);
    assert.equal(store.get(key),value);
  }
});

test('a selected room destination stays visible when the HUD hides its second line',t=>{
  const {w,p,app,draw,nodes,act}=session(t);
  w.built.house=1;
  Object.assign(p,{x:DOORS.inn.x,z:DOORS.inn.z});
  act({kind:'enter',id:'inn'});
  const title=()=>{draw();return nodes.objective.innerHTML.match(/<b(?: [^>]*)?>([^<]+)<\/b>/)?.[1];};
  assert.equal(title(),'A table under your own roof');
  for(const [id,name] of [['rest','Bed'],['storage','Chest'],['craft','Kitchen'],['exit','Back to the valley']]){
    app.roomMark=id;
    assert.equal(title(),name);
  }
  app.roomMark=null;
  assert.equal(title(),'A table under your own roof');
});
