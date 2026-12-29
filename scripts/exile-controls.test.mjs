import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import { addPlayer, command, createWorld, restore, tick, FULL_REVISION } from '../experiments/exile/frontier/simulation.js';
import { project, applyMotion, motion } from '../experiments/exile/frontier/protocol.js';
import { PLACES, distance, siteAt, stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { peal } from '../experiments/exile/frontier/vaults.js';
import { NEEDLE_BELL } from '../experiments/exile/frontier/needle.js';
import { clockText, HZ } from '../experiments/exile/frontier/mechanics.js';
import { clockAt, departureTick } from '../experiments/exile/frontier/workdays.js';
import { carrierSpot } from '../experiments/exile/frontier/wayfarers.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel, syncPanelReadings } from '../experiments/exile/frontier/panels.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';

// Send the commands rendered on the public copy back to the authoritative
// world. Mutations between quote and click model a second traveller acting.
function game(t,difficulty='hearth'){
  const w=createWorld({seed:87201,difficulty}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  const host={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='.scroll'?{scrollTop:0}:null};
  const old=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  function open(page,opts={},viewer=p){
    const v=structuredClone(project(w,viewer.id));
    const app={w:v,p:v.players[viewer.id],panel:{page,...opts},room:{code:'2222222222'},settings:{get:()=>'tree'}};
    const html=()=>{renderPanel(app,true);return host.innerHTML;};
    const key=()=>panelStateKey(app.w,app.p,page,app.panel);
    const update=()=>applyMotion(v,structuredClone(motion(w,viewer.id)));
    return {app,html,key,update};
  }
  function act(a,who=p){
    const r=command(w,who.id,a);
    assert.equal(r.ok,true,r.message);return r;
  }
  return {w,p,q,open,act};
}
function actions(html,kind){
  return [...html.matchAll(/<button[^>]*data-do="act" data-value="([^"]+)"([^>]*)>/g)]
    .filter(([, ,attrs])=>!attrs.includes('disabled'))
    .map(([,value])=>JSON.parse(value.replaceAll('&quot;','"')))
    .filter(a=>a.kind===kind);
}
const place=(p,{x,z})=>Object.assign(p,{x,z});
const ship=(w,p)=>{place(p,PLACES.harbour);crossingTrip(w,p,{kind:'passage'});};

test('Sleeping Nell points toward the inn. Only a traveller at its door can warm up and wait',t=>{
  const {w,p,open,act}=game(t,'winter');
  w.tick=w.dayTime=4340;
  w.postTraffic={nell:{action:'sleep',retryAt:5250}};
  place(p,PLACES.mill);
  Object.assign(p,{warmth:0,hitAt:w.tick,health:98.4});
  const visit=()=>open('talk',{npc:'nell'});
  const away=visit().html();
  assert.match(away,/Nell is asleep.*05:00.*Face inn door/);
  assert.deepEqual(actions(away,'warm'),[]);
  place(p,{x:45.25,z:-23.63});
  const at=visit(),before=at.key(),text=at.html();
  assert.match(text,/Warm up and wait.*08:00 · Food 90 → 72 · Health 99 → 100/);
  assert.deepEqual(actions(text,'rest'),[]);
  const [sit]=actions(text,'warm');
  assert.deepEqual(sit,{kind:'warm',id:'mill'});
  act(sit);
  at.update();
  assert.notEqual(at.key(),before);
  const seated=at.key();
  for(let i=0;i<3*HZ;i++)tick(w);
  at.update();
  assert.notEqual(at.key(),seated);
  const after=at.html();
  assert.match(after,/Warming at the inn/);
  assert.deepEqual(actions(after,'rest'),[{kind:'rest'}]);
  act(actions(after,'rest')[0]);
  assert.match(visit().html(),/Rest · 1\/2.*Withdraw/);
  assert.equal(w.day,1);
});

test('the floor plan and journal notice a friend’s bell and rescue before another shift starts',t=>{
  const {w,p,q,open,act}=game(t);
  p.story.opening='cart';
  const site='mine';
  const point=id=>stationPoint(site,plan(w.seed,site).stations.find(k=>k.id===id));
  place(p,point('worker'));
  const pages=()=>['map','journal'].map(name=>open(name).key());
  const before=pages();
  assert.match(open('journal').html(),/last person down saw Ferrin/);
  w.market.hill.grain--;
  assert.equal(pages()[0],before[0],'an unrelated market sale should not redraw the cellar');
  const id=peal(w.seed,site)[0];
  place(q,point(id));
  act({kind:'station',id},q);
  const rung=pages();
  assert.notEqual(rung[0],before[0]);
  while(q.until>w.tick)tick(w);
  place(q,point('worker'));
  const nearby=pages();
  act({kind:'station',id:'worker',method:'guide'},q);
  const out=pages();
  assert.notEqual(out[0],nearby[0]);
  assert.notEqual(out[1],nearby[1]);
  assert.match(open('journal').html(),/Seven lamps came up/);
  assert.equal(p.stats.rescue,0);
  assert.equal(q.stats.rescue,1);
});

test('a companion rings Needle Gate. Camp shows both forecasts and each matches the later dawn',t=>{
  const {w,q,open,act}=game(t);
  w.weatherFronts=true;
  for(const id of ['falls','summit']){
    place(q,PLACES[id]);
    act({kind:'survey',id},q);
    while(q.until>w.tick)tick(w);
  }
  place(q,NEEDLE_BELL);
  const camp=open('camp');
  assert.doesNotMatch(camp.html(),/Needle Gate almanac/);
  act({kind:'survey',id:'bell'},q);
  assert.notEqual(open('camp').key(),camp.key());
  while(q.until>w.tick)tick(w);
  place(q,PLACES.camp);
  const reports=new Map();
  let notices=0;
  for(let day=1;day<=16;day++){
    const html=open('camp').html();
    assert.match(html,/Needle Gate almanac/);
    const readings=[...html.matchAll(/Day (\d+) · (\w+) · (\w+)/g)];
    assert.deepEqual(readings.map(([,date])=>+date),[day+1,day+2]);
    for(const [,date,season,weather] of readings){
      if(reports.has(+date))assert.deepEqual(reports.get(+date),{season,weather});
      reports.set(+date,{season,weather});
    }
    const news=open('outlook').html().match(/Needle Gate reports (\w+)/);
    if(news){
      notices++;
      assert.equal(news[1],reports.get(day+1).weather);
    }
    act({kind:'rest'},q);act({kind:'rest'});
    Object.assign(w,restore(JSON.stringify(w)));
    assert.equal(w.day,day+1);
    assert.deepEqual({season:w.season,weather:w.weather},reports.get(w.day));
  }
  assert.ok(notices>0);
  assert.equal(new Set([...reports.values()].map(q=>q.season)).size,4);
});

test('a passenger keeps the island selector while bearing, wind and ship position change',t=>{
  const {w,p,q,open,act}=game(t);
  ship(w,p);ship(w,q);
  act({kind:'sail',id:'roads'});act({kind:'join',id:p.id},q);
  const chart=open('map',{selected:'roads'},q);
  const before=chart.html(),stamp=chart.key(),origin={...q};
  const bearing={},wind={},clock={},place={};
  const host={querySelector:s=>({'[data-bearing]':bearing,'[data-wind]':wind,'time[data-clock]':clock,'[data-location]':place})[s]};
  for(let i=0;i<190;i++)tick(w,{p1:{x:0,z:-1}});
  chart.update();
  assert.ok(distance(q,origin)>75);
  assert.equal(chart.key(),stamp,'ordinary motion must not rebuild the island picker');
  syncPanelReadings(chart.app,host);
  assert.match(before,/Direct bearing · 000°/);
  // Two separate crossings put the launch at tick 250. The return bearing at 440 is 225.695°.
  assert.equal(bearing.textContent,'Direct bearing · 226°');
  assert.equal(clock.textContent,clockText(w));
  assert.equal(place.textContent,'The Straits');
  assert.equal(chart.app.panel.chartTick,w.tick);
  assert.equal(chart.app.panel.selected,'roads');
  const fresh=open('map',{selected:'roads'},q).html();
  assert.ok(fresh.includes(bearing.textContent));
  assert.ok(fresh.includes(wind.textContent));
});

test('quiet room pages update time in place and refresh their shared traveller header',t=>{
  const {w,p,q,open}=game(t);
  for(const page of ['skills','family','market','trials','gear']){
    const view=open(page),key=view.key(),time={textContent:clockText(w)};
    assert.ok(view.html().includes('<time data-clock>'+time.textContent));
    for(let i=0;i<HZ;i++)tick(w);
    view.update();
    assert.equal(view.key(),key,page);
    syncPanelReadings(view.app,{querySelector:s=>s==='time[data-clock]'?time:null});
    assert.equal(time.textContent,clockText(w));
    view.app.p.bag.coin++;assert.notEqual(view.key(),key,page);view.app.p.bag.coin--;
    view.app.p.xp++;assert.notEqual(view.key(),key,page);view.app.p.xp--;
    view.app.w.players[q.id].online=false;
    assert.notEqual(view.key(),key,page);
    assert.match(view.html(),/Multiplayer · 1\/6/);
  }
  assert.equal(p.bag.coin,15);
});

test('the workshop list follows a real departure without changing the order under the player’s hand',t=>{
  const {w,p,open}=game(t);
  const c=w.carriers.find(c=>c.trade==='joiner');
  place(p,PLACES.fort);
  while(w.tick<c.trip.depart-2*HZ)tick(w);
  const view=open('workshops',{trade:'joiner'}),key=view.key();
  assert.match(view.html(),/Leaves Greywood Camp in 2\s?s/);
  const order=[...view.app.panel.roster];
  for(let i=0;i<90;i++)tick(w);
  view.update();
  assert.notEqual(view.key(),key);
  assert.match(view.html(),/Walking to Bell Ferry/);
  assert.deepEqual(view.app.panel.roster,order);
});

test('workshop receipts stay with the traveller. The roster can still give directions',t=>{
  const {p,open}=game(t);
  place(p,PLACES.fort);
  const trade='joiner',view=open('workshops',{trade});
  const {w,p:me}=view.app,c=w.carriers.find(q=>q.trade===trade);
  c.receipt={day:1,site:'crossing',key:'wood',units:3,earned:18,lodging:2,
    repair:{price:7,key:'iron'},supper:{price:5,key:'grain'}};
  const privateDetails=/I sold|for a bed|hinge pin|supper cost/;
  const before=view.html(),key=view.key();
  assert.match(before,/Find · /);
  assert.doesNotMatch(before,privateDetails);
  c.sales++;c.receipt.earned++;
  assert.equal(view.key(),key,'a distant sale cannot force a refresh');
  assert.equal(view.html(),before);
  const at=carrierSpot(w,c);
  place(me,at);
  const nearby=view.key();
  assert.notEqual(nearby,key);
  assert.match(view.html(),/I sold 3 timber at Bell Ferry for 19 crowns.*for a bed.*hinge pin.*supper cost 5 crowns/);
  c.receipt.supper.price++;
  assert.notEqual(view.key(),nearby);
  assert.match(view.html(),/supper cost 6 crowns/);
  place(me,{x:at.x+6.1,z:at.z});
  assert.doesNotMatch(view.html(),privateDetails);
});

test('an open workshop quote refreshes if a fresh load has the same price and quantity',t=>{
  const {w,p,open}=game(t),trade='joiner';
  const carrier=world=>world.carriers.find(c=>c.trade===trade);
  place(p,carrierSpot(w,carrier(w)));
  const opts={trade,npc:'carrier-'+trade,topic:'goods'};
  for(const page of ['workshops','talk']){
    const view=open(page,opts),before=view.key();
    const offer=()=>actions(view.html(),'road').find(a=>a.action==='buy');
    const old=page==='talk'?offer():null;
    // The old lot sold and the same merchant reloaded between packets.
    carrier(view.app.w).sales+=carrier(w).count;
    assert.notEqual(view.key(),before,page);
    if(page==='talk'){
      assert.equal(old.sales,carrier(w).sales);
      assert.deepEqual(offer(),{...old,sales:old.sales+old.left});
    }
  }
});

test('a pending morning job never sends a prospective apprentice away for an entire day',t=>{
  const {w,p,open}=game(t),trade='joiner';
  const c=w.carriers.find(q=>q.trade===trade);
  // Public projection of a full workshop before accepting a job.
  w.postTraffic={};c.trip=null;
  const due=departureTick(w,c);
  place(p,carrierSpot(w,c));
  const opts={trade,npc:'carrier-'+trade,topic:'learn'};
  for(const page of ['workshops','talk']){
    const view=open(page,opts),early=view.key();
    const html=view.html();
    assert.ok(html.includes('possible departure by '+clockAt(w,due)));
    assert.match(html,/No route yet/);assert.doesNotMatch(html,/Ask again after dawn/);
    view.app.w.tick=due;view.app.w.dayTime=due;
    assert.notEqual(view.key(),early);
    assert.match(view.html(),/Ask again after dawn/);
  }
});

test('a broken worn sword can be taken off at sea. Only a local market can repair it at the quoted rate',t=>{
  const {w,p,open,act}=game(t);
  const sword=p.gear.find(g=>g.id===p.worn.hand);
  sword.wear=0;p.bag.stone=2;
  const before={...p.bag},gear=()=>open('gear',{category:'hand'}).html();
  const [offer]=actions(gear(),'repair');
  assert.equal(offer.price,7);
  place(p,{x:141,z:-52});assert.equal(siteAt(p),'');
  assert.match(gear(),/Nearest markets/);
  assert.deepEqual(actions(gear(),'repair'),[]);
  ship(w,p);act({kind:'sail',id:'roads'});
  const atSea=gear();
  assert.match(atSea,/Chart South Roads/);assert.match(atSea,/Broken · After repair/);
  assert.deepEqual(actions(atSea,'repair'),[]);
  assert.match(command(w,p.id,offer).message,/valley market/);
  const [unwear]=actions(atSea,'equip');
  act(unwear);assert.equal(p.worn.hand,undefined);
  assert.ok(!actions(gear(),'equip').some(a=>a.id===sword.id));
  assert.equal(command(w,p.id,unwear).ok,false);
  act({kind:'land',id:'roads'});crossingTrip(w,p,{kind:'packet',id:'roads'});
  place(p,PLACES.camp);
  const stamp=open('gear').key();
  w.built.forge=2;
  assert.notEqual(open('gear').key(),stamp);
  assert.match(command(w,p.id,offer).message,/quote changed/);
  assert.deepEqual(p.bag,before);assert.equal(sword.wear,0);
  const [newOffer]=actions(gear(),'repair');
  const till=w.market.camp.coin;
  act(newOffer);assert.equal(sword.wear,100);
  assert.equal(command(w,p.id,newOffer).ok,false);
  assert.equal(p.bag.coin,before.coin-5);assert.equal(w.market.camp.coin,till+5);
  assert.equal(p.bag.stone,before.stone-1);
  act(actions(gear(),'equip')[0]);assert.equal(p.worn.hand,sword.id);
});

test('the store shows the actual share. Another traveller can reduce it before a click',t=>{
  const {w,p,q,open,act}=game(t);
  w.built.granary=1;w.stores.grain=16;
  const store=()=>open('camp').html();
  assert.match(store(),/16 barley in store/);assert.match(store(),/Collect 3 barley/);
  w.stores.grain=4;
  const [a]=actions(store(),'claim'),before=p.bag.grain;
  act(actions(open('camp',{},q).html(),'claim')[0],q);
  assert.equal(w.stores.grain,1);
  assert.match(command(w,p.id,a).message,/share changed/);
  assert.equal(p.bag.grain,before);
  assert.match(store(),/Collect 1 barley/);
  act(actions(store(),'claim')[0]);
  assert.equal(p.bag.grain,before+1);assert.equal(w.stores.grain,0);
  assert.match(store(),/Collected today/);assert.deepEqual(actions(store(),'claim'),[]);
  assert.match(open('camp').html(),/At rank 2 · Store 4 barley each dawn, up to 16. Take up to 4 a day/);
});

test('Town explains granary overflow and counts only what the kitchens accepted',t=>{
  const {w,open}=game(t);
  assert.doesNotMatch(open('camp').html(),/Road kitchens/);
  w.version=FULL_REVISION;
  assert.match(open('camp').html(),/Road kitchens can take the surplus/);
  w.built.granary=1;
  w.stores.grain=16;
  assert.doesNotMatch(open('camp').html(),/sent to the road kitchens/);
  w.kitchens={stock:5,served:4,short:1,fromStalls:4,fromGranary:3,gifts:2};
  assert.match(open('camp').html(),/3 barley sent to the road kitchens so far/);
});

test('a ranked public work gives a measurable reason to upgrade and a route to its invention',t=>{
  const {w,p,open,act}=game(t,'road');
  assert.match(open('camp').html(),/Includes a bed and household chest/);
  Object.assign(w.built,{field:1,house:1,clinic:1,levee:2,tower:2,forge:2});
  const panel=open('camp').html();
  for(const text of ['Rest heals 24 extra health','Rest heals 16 extra health','Harvest 6 barley, or 8',
    'Cut natural floodwater by 65%','within 22 m for 12 damage every 0.5 s','up to 3 crowns less here'])
    assert.ok(panel.includes(text),text);
  assert.match(panel,/data-do="researchLink" data-value="hoist"/);
  p.bag.wood=30;p.bag.grain=30;
  act(actions(open('camp').html(),'build').find(a=>a.id==='field'));
  while(p.until>w.tick)tick(w);
  w.crop={tended:true,ready:w.day};
  const stock=p.bag.grain;
  act(actions(open('camp').html(),'farm')[0]);
  assert.equal(p.bag.grain,stock+8);
});

test('Ready uses the same 18 m circle as the server and shows the remaining online vote',t=>{
  const {w,p,q,open,act}=game(t);
  const view=()=>open('trials');
  place(p,{x:PLACES.camp.x-19,z:PLACES.camp.z});
  assert.equal(siteAt(p),'camp');
  const outside=view();
  assert.match(outside.html(),/within 18 m/);
  assert.deepEqual(actions(outside.html(),'trial'),[]);
  assert.match(command(w,p.id,{kind:'trial',id:'ferry'}).message,/within 18 m/);
  p.x++;assert.notEqual(outside.key(),view().key());
  act(actions(view().html(),'trial').find(a=>a.id==='ferry'));
  assert.equal(w.trial,null);
  const peer=open('trials',{},q),before=peer.key();
  assert.match(peer.html(),/Ready · Rowan 45 s/);
  for(let i=0;i<HZ;i++)tick(w);
  peer.update();assert.notEqual(peer.key(),before);
  assert.match(peer.html(),/Ready · Rowan 44 s/);
  act(actions(peer.html(),'trial').find(a=>a.id==='ferry'),q);
  assert.equal(w.trial.id,'ferry');
});

test('a land sale note can be cleared on a ship without losing the load or changing the course',t=>{
  const {w,p,open,act}=game(t);
  const [{bill,to,revenue}]=merchantRoutes(w,p);
  act({...bill,to,estimate:revenue});assert.ok(p.tradeSlip);
  ship(w,p);act({kind:'sail',id:'roads'});
  const before={...p.bag},course=p.course;
  for(const page of ['prices','market']){
    const html=open(page).html();
    assert.match(html,/Chart South Roads/);
    assert.match(html,/Stop tracking/);assert.doesNotMatch(html,/Follow road|Set route/);
  }
  act({kind:'dropSlip'});
  assert.equal(p.tradeSlip,undefined);assert.deepEqual(p.bag,before);
  assert.equal(p.course,course);assert.equal(command(w,p.id,{kind:'dropSlip'}).ok,false);
});
