import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { context } from '../experiments/exile/frontier/life.js';
import { currentGoal, dashboard, missionPin } from '../experiments/exile/frontier/wayfinding.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { fieldGuide } from '../experiments/exile/frontier/front.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { WORKERS, PLACES, placeNote } from '../experiments/exile/frontier/valley.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { deliveryReport, localErrand, wagonReport } from '../experiments/exile/frontier/market-traffic.js';
import { shifts, shiftNote } from '../experiments/exile/frontier/shifts.js';

function start(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  return {w,p};
}

// Keep the same world and dashboard open as a new projection arrives.
function display(t,app){
  const nodes={},document=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{}}};
  t.after(()=>{if(document)globalThis.document=document;else delete globalThis.document;});
  const hud=dashboard(Object.assign(app,{control:{yaw:0},settings:{get:()=>'0'},notify(){},
    view:{project:()=>({x:1,y:1,visible:true})}}));
  let now=0;
  return ()=>{
    hud.draw(now++);
    const text=id=>nodes[id].innerHTML.replace(/<[^>]+>/g,'');
    return {markers:text('pinOverlay'),action:text('actions'),goal:text('objective')};
  };
}

test('a seated raider loses the attack marker, then regains it when standing',t=>{
  const w=createWorld({seed:461,difficulty:'road'}),p=addPlayer(w,'p1');
  const app={w,p},draw=display(t,app);
  const e=w.enemies.find(q=>q.kind==='raider');
  Object.assign(p,{x:e.x,z:e.z+2});
  app.control.target=e.id;
  assert.match(draw().markers,/Toll raider/);
  w.ensemble={[e.id]:{site:'road',unavailable:true,action:'sit',status:'Resting'}};
  assert.match(draw().markers,/Toll raider · Resting/);
  assert.doesNotMatch(document.getElementById('pinOverlay').innerHTML,/foe selected/);
  w.ensemble={};
  assert.doesNotMatch(draw().markers,/Resting/);
  assert.match(document.getElementById('pinOverlay').innerHTML,/foe selected/);
});

test('a pinned opening follows the public record at the desk after a post closes',t=>{
  const app=start(),{w,p}=app,draw=display(t,app);
  const pin=app.pin=missionPin(p,{id:'opening'});
  assert.match(draw().markers,/◆ Mara/);
  assert.match(fieldGuide({...app,panel:{page:'help'},pin:null}),/Meet Mara/);
  w.deceased=['mara'];
  w.postTraffic={mara:{deceased:true}};
  const after=draw();
  assert.equal(app.pin,pin);
  assert.deepEqual(currentGoal(w,p,pin).point,WORKERS.find(q=>q.id==='mara'));
  assert.match(after.action,/Read the record/);
  assert.match(after.markers,/◆ Record/);
  assert.doesNotMatch(after.markers,/Mara/);
  assert.doesNotMatch(after.goal,/Mara · |Talk|Ask|Wait/);
  assert.match(after.goal,/cart ledger/);
  assert.match(fieldGuide({...app,panel:{page:'help'},pin:null}),/Read the record/);
});

test('an active crown pin switches immediately from the king to the court roll',t=>{
  const app=start(),{w,p}=app,draw=display(t,app);
  for(const [npc,key] of [['mara','case'],['sefa','order'],['ivo','ring'],['sefa','bond']]){
    const {x,z}=WORKERS.find(q=>q.id===npc);
    Object.assign(p,{x,z});
    const q=conversation(w,p,npc,context(w,p),npc==='mara'?'opening':'crown');
    const choice=q.choices.find(c=>c.key===key).id;
    assert(command(w,p.id,{kind:'choice',npc,choice}).ok);
  }
  app.pin=missionPin(p,{id:'crown'});
  assert.match(placeNote(w,p,PLACES.keep),/holds court/);
  assert.match(draw().goal,/Varric/);
  w.deceased=['varric'];
  assert.match(draw().goal,/Read the court roll/);
  assert.doesNotMatch(placeNote(w,p,PLACES.keep),/holds court/);
  assert.deepEqual(currentGoal(w,p,app.pin).point,WORKERS.find(n=>n.id==='varric'));
});

test('a closed workshop loses its pin and waypoints without hiding the neighbouring post',t=>{
  const app=start(),{w,p}=app,draw=display(t,app);
  const who=wayfarer(w.seed,'joiner');
  app.pin=who.id;
  assert(draw().markers.includes('◆ '+who.name));
  assert.equal(currentGoal(w,p,app.pin).carrier,who.trade);
  w.deceased=[who.id];
  const after=draw();
  assert.equal(app.pin,null);
  assert(!after.markers.includes(who.name));
  assert(!after.goal.includes(who.name));
  assert.match(after.markers,/◆ Mara/);
  assert.equal(currentGoal(w,p,who.id).id,'opening');
  p.trek={trade:who.trade};
  assert.equal(currentGoal(w,p).id,'opening');
});

test('a sleeping guest keeps a marker until a confirmed loss, with the other guest still visible',t=>{
  const app=start(),{w,p}=app,draw=display(t,app);
  const {x,z}=residentSpot(w,'lev');
  Object.assign(p,{x,z});
  w.ensemble={lev:{site:'hill',action:'sleep'},dena:{site:'hill',action:'idle'}};
  assert.match(draw().markers,/Lev/);
  w.ensemble.lev={site:'hill',deceased:true};
  const after=draw();
  assert.doesNotMatch(after.markers,/Lev/);
  assert.match(after.markers,/Dena/);
});

test('The model counts only eligible shipments. An unseen stall never promises a delivery on the trade map.',()=>{
  const {w,p}=start();
  const {bill,to}=merchantRoutes(w,p)[0],key=bill.key;
  const panel={layer:'trade',selected:to,good:key};
  const check=n=>{
    const route=merchantRoutes(w,p).find(q=>q.bill.key===key&&q.to===to);
    assert.equal(route.incoming,n);
    const html=overland({w,p},mapReading(w,p,panel));
    assert.match(html,/No price noted/);
    assert.doesNotMatch(html,/mapArrival| arriving|loadRoute/);
  };
  const [first,second,bell]=w.carriers;
  Object.assign(first,{trip:{to},key,count:2});
  Object.assign(second,{trip:{to},key,count:1});
  Object.assign(bell,{trip:{to,hire:{bell:true}},key,count:3});
  check(3);
  w.deceased=['carrier-'+first.trade];
  check(1);
  w.deceased.push('carrier-'+second.trade);
  check(0);
});

test('a lost worker makes no supply promise. Historical recalls keep their actual cause',()=>{
  const {w,p}=start();
  w.postTraffic={mara:{point:{x:0,z:0},action:'seek'}};
  w.ensemble={lev:{site:'mill',task:'mill',until:w.tick+80},drover:{site:'caravan',action:'drive'}};
  Object.assign(w.market.mill,{bread:0,grain:25});
  assert.match(localErrand(w,p,'camp').text,/Mara/);
  assert.match(shiftNote(w,'lev'),/Lev/);
  assert.match(shifts(w,'mill','bread').line,/flatbread/i);
  assert(wagonReport(w,p).site);
  p.wagonReceipt={day:w.day,key:'wool',paid:0};
  const recalled=deliveryReport(w,p);
  w.deceased=['mara'];
  w.ensemble.lev.deceased=w.ensemble.drover.deceased=true;
  assert.equal(localErrand(w,p,'camp'),undefined);
  assert.equal(shiftNote(w,'lev'),'');
  assert.equal(shifts(w,'mill','bread'),undefined);
  assert.equal(wagonReport(w,p).site,undefined);
  assert.deepEqual(deliveryReport(w,p),recalled);
  p.wagonReceipt.closed=true;
  const lost=deliveryReport(w,p);
  assert.match(lost.text,/drover died/);
  assert.match(lost.text,/1 wool.*pack.*No payment/);
});

test('the watch oath at the keep shows the actual vote and appointment stakes',()=>{
  const {w,p}=start();
  p.story.endings.crown='reign';
  const note=()=>placeNote(w,p,PLACES.keep);
  assert.match(note(),/support 2\/4.*appoint an adviser/);
  for(const [support,post,reading] of [[4,'',/Choose an adviser at home/],
    [4,'guard',/Your adviser serves/],[1,'guard',/Your adviser serves/],[0,'',/Win all four votes/]]){
    p.story.council={support,post};
    assert(note().includes('support '+support+'/4'));
    assert.match(note(),reading);
    assert.doesNotMatch(note(),/recall/);
  }
});

test('the keep names the current authority after the king returns the seal',()=>{
  const {w,p}=start();
  for(const crown of ['compact','reign','assembly']){
    p.story.endings.crown=crown;
    const note=placeNote(w,p,PLACES.keep);
    assert.equal(note.includes('holds court'),crown==='compact');
    if(crown==='reign')assert.match(note,/oath/);
    if(crown==='assembly')assert.match(note,/speakers/);
  }
  p.story.generation++;
  p.story.endings={};
  assert.doesNotMatch(placeNote(w,p,PLACES.keep),/brother/);
});

test('a closed workshop cannot teach a pattern or take back one already learned',t=>{
  const {w,p}=start();
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  function cloak(){
    renderPanel({w,p,panel:{page:'craft',category:'master',item:'stormCape'}});
    return host.innerHTML.split('<div class="recipeGrid">')[1].split('</article>')[0];
  }
  assert.match(cloak(),/Walk with the tailor.*Find teacher/);
  w.unavailable=['carrier-tailor'];
  assert.match(cloak(),/Find teacher/);
  delete w.unavailable;
  w.deceased=['carrier-tailor'];
  assert.match(cloak(),/Workshop closed/);
  assert.doesNotMatch(cloak(),/Find teacher|Walk with|data-do="makeHere"/);
  p.patterns.tailor={name:wayfarer(w.seed,'tailor').name,day:1,site:'hill',meters:50};
  assert.doesNotMatch(cloak(),/Workshop closed|Find teacher|Walk with/);
  assert.match(cloak(),/Make & equip/);
});
