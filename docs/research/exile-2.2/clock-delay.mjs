// node docs/research/exile-2.2/clock-delay.mjs
// All I/O stays inside this process, using locally scheduled frames and actions.
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {registerHooks} from 'node:module';
import {openValley, snapshot, reopen} from '../../../experiments/exile/hf/host.js';
import {prime} from '../../../experiments/exile/hf/kernel.js';
import {addPlayer, tick} from '../../../experiments/exile/frontier/simulation.js';
import {trailGoal} from '../../../experiments/exile/frontier/roadbook.js';
import {distance, siteAt} from '../../../experiments/exile/frontier/valley.js';
import {cartButton} from '../../../experiments/exile/frontier/overland.js';
import {RoomClient} from '../../../experiments/exile/frontier/room.js';
import {passenger,clockText,HZ} from '../../../experiments/exile/frontier/mechanics.js';
import {passageTime} from '../../../experiments/exile/frontier/journey.js';
import {syncPanelReadings} from '../../../experiments/exile/frontier/panels.js';

const hook=registerHooks({resolve(specifier,context,next) {
 return specifier==='cloudflare:workers'
   ? {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true}
   : next(specifier,context);
}});
const {Valley}=await import('../../../workers/exile/src/index.mjs').finally(()=>hook.deregister());

const rider='p1',observer='p2',ids=[rider,observer],to='crossing',start=239;
assert.equal(HZ,20);
const originalWS=globalThis.WebSocket,oldLocation=globalThis.location;
function fixture(){
 const w=openValley({seed:43,difficulty:'hearth',lived:true});
 addPlayer(w,rider);prime(w);addPlayer(w,observer);
 // Establish the departure and destination through normal shared movement.
 for(const id of [to,'camp']){
  while(ids.some(k=>siteAt(w.players[k])!==id)){
   assert(w.tick<start);
   const input={};
   for(const k of ids){
    const p=w.players[k];
    if(siteAt(p)===id)continue;
    const target=trailGoal(w,p,id).point, length=distance(target,p);
    input[k]={x:(target.x-p.x)/length,z:(target.z-p.z)/length,sprint:true};
   }
   tick(w,input);
  }
 }
 while(w.tick<start)tick(w);
 assert.equal(w.dayLength,6000);
 return JSON.stringify(snapshot(w));
}
const opening=fixture();
const at=t=>[(480+Math.floor(t*1440/6000))/60,(480+Math.floor(t*1440/6000))%60]
 .map(n=>String(Math.floor(n)).padStart(2,'0')).join(':');
function screen(w,id){
 // Original journal clock formatter with minimal, detached text nodes.
 const el={textContent:''};
 syncPanelReadings({w,p:w.players[id],panel:{page:'party'}},{
  querySelector:k=>k==='time[data-clock]'?el:null
 });
 assert.equal(el.textContent,at(w.tick));
 return el.textContent;
}
function offer(w){
 const html=cartButton(w,w.players[rider],to);
 const action=JSON.parse(html.match(/data-do="act" data-value="([^"]+)"/)[1].replaceAll('&quot;','"'));
 const due=html.match(/data-arrival="40">([^<]+)</)[1];
 assert.deepEqual([action.kind,action.fare,action.ticks,due],['travel',1,40,at(w.tick+40)]);
 return {action,due};
}
async function scenario(riderDelay,observerDelay,suspended){
 const origin=100_000,ms=()=>Date.now()-origin,events=[],sockets=[],database=new Map();
 mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:origin});
 mock.method(performance,'now',()=>Date.now());
 const ctx={
  storage:{kv:{
    get:k=>structuredClone(database.get(k)), put:(k,v)=>database.set(k,structuredClone(v)), delete:k=>database.delete(k)
   },setAlarm(){},transactionSync:work=>work()},
  abort:why=>assert.fail(why),getWebSockets:()=>sockets.filter(s=>s.readyState===1).map(s=>s.peer)
 };
 const server=new Valley(ctx,{});
 server.w=reopen(JSON.parse(opening));server.save(true);
 const w=server.w,p=w.players[rider],q=w.players[observer];
 const seen={},first={},clients={},samples={},publications=new Map(),readings={p1:new Map(),p2:new Map()};
 let sends=0,tap,accepted,landing,promise,charge,receipt,pause;
 const peakLag=[0,0],emissions=new Map([[start,0]]);
 const skew={maxTicks:0,maxMinutes:0,serverToScreenMinutes:[0,0]};
 const capture=(world,id)=>{
  if(!world)return null;
  const r=world.players[rider],t=world.tick,display=id?screen(world,id):clockText(world);
  assert.equal(display,at(t));
  return {tick:t,display,ride:passenger(r),due:passenger(r)?passageTime(world,r.until-t):null};
 };
 const sample=label=>samples[label]={ms:ms(),server:capture(w),rider:capture(clients.p1.space,rider),friend:capture(clients.p2.space,observer)};
 const persist=(when,ride)=>{
  const copy=server.store.load(),a=copy.players[rider],b=copy.players[observer];
  assert.equal(copy.tick,w.tick,when);
  assert.deepEqual([a.bag.coin,b.bag.coin,passenger(a)],[14,15,ride],when);
 };
 const schedule=(cost,fn)=>events.push({at:ms()+cost,fn});
 const deliver=async()=>{
  while(true){
   const i=events.findIndex(e=>e.at===ms());
   if(i<0)break;
   const [e]=events.splice(i,1);
   await e.fn();
  }
 };
 globalThis.location=new URL('https://example.invalid/exile/');
 globalThis.WebSocket=class {
  static CONNECTING=0; static OPEN=1; readyState=1;
  constructor(){
   this.id=ids[sockets.length];this.delay=[riderDelay,observerDelay][sockets.length];sockets.push(this);
   const browser=this;
   this.peer={
    get readyState(){return browser.readyState;},
    send:raw=>schedule(this.delay,()=>this.onmessage({data:raw})),
    serializeAttachment:v=>{this.saved=structuredClone(v);},deserializeAttachment:()=>structuredClone(this.saved),
    close:code=>this.close(code)
   };
  }
  send(raw){
   sends++;
   schedule(this.delay,async()=>{
    await server.webSocketMessage(this.peer,raw);
    if(passenger(p)&&!accepted){
     accepted={ms:ms(),since:p.since,until:p.until,due:passageTime(w,p.until-w.tick)};
     assert.equal(p.since,w.tick);assert.equal(p.until-p.since,40);
     persist('after acceptance',true);sample('accepted');
    }
   });
  }
  close(code){
   if(this.readyState===3)return;
   this.readyState=3;
   server.webSocketClose(this.peer);this.onclose({code});
  }
 };
 for(const id of ids){
  const observe=world=>{
   const view=capture(world,id);
   assert.equal(ms(),emissions.get(view.tick)+(id===rider?riderDelay:observerDelay));
   assert(view.tick<=w.tick);
   assert(view.tick>=(seen[id]??-1));seen[id]=view.tick;
   assert.equal(world.players[id===rider?observer:rider].bag,undefined);
   readings[id].set(view.tick,{ms:ms(),...view});
   const displayed=world.players[id].bag.coin;
   assert.equal(displayed,id===rider&&accepted&&view.tick>accepted.since?14:15);
   if(view.ride){
    assert.equal(view.due,accepted.due);
    if(first[id]===undefined)first[id]={boardSeen:ms(),due:view.due,tick:view.tick};
   }else if(first[id]&&first[id].landSeen===undefined){
    first[id].landSeen=ms();first[id].end=view.tick;
    assert.equal(siteAt(world.players[rider]),to);
   }
  };
  const c=clients[id]=new RoomClient({id,selector:'fixture'},{ready:observe,update:observe,lost:why=>assert.fail(why),broken:why=>assert.fail(why)});
  await c.connect();
  const socket=sockets.at(-1);socket.onopen();
  server.open(socket.peer,id,0,true);
 }
 // Run the actual pump on our schedule so one callback can be delayed.
 clearInterval(server.timer);
 assert.deepEqual([w.tick,p.bag.coin,q.bag.coin],[start,15,15]);
 let lastPump=0;
 async function instant(pumping){
  if(pumping&&ms()%50===0&&ms()>0&&!(suspended&&ms()>1500&&ms()<2000)){
   const previous=w.tick;
   server.pump();
   if(ms()-lastPump>50){
    pause={from:lastPump,to:ms(),before:previous,after:w.tick};
    assert.deepEqual([ms()-lastPump,w.tick-previous],[500,5]);
   }else assert.equal(w.tick-previous,1);
   lastPump=ms();
   publications.set(w.tick,capture(w));
   if(server.lastFrame===Date.now())emissions.set(w.tick,ms());
   if(accepted&&!passenger(p)&&!landing){
    landing={ms:ms(),tick:w.tick,clock:clockText(w),site:siteAt(p)};
    assert.equal(w.tick,accepted.until);
    persist('after landing',false);
   }
  }
  await deliver();
  if(!tap&&clients.p1.space?.tick>=250){
   const c=clients.p1, quote=offer(c.space);
   tap={ms:ms(),quote:quote.due,reading:c.space.tick};
   assert.equal(c.space.tick,250);
   sample('tap');
   promise=c.act(quote.action).then(result=>{assert(result.ok);receipt=ms();return result;});
   await deliver();
  }
  if(p.bag.coin!==15&&!charge)charge={ms:ms(),tick:w.tick};
  assert.equal(p.bag.coin,accepted?14:15);assert.equal(q.bag.coin,15);
  if(accepted&&w.tick<accepted.until)assert(passenger(p));
  if(landing)assert(!passenger(p));
  if(ms()===1250)sample('rolling');
  if(ms()===1990&&suspended)sample('beforeResumedPump');
  if(ms()===2000&&suspended)sample('afterResumedPump');
  if(landing&&ms()===landing.ms)sample('landed');
  if(landing&&ms()===landing.ms+130)sample('bothSawLanding');
  if(ms()>=500&&pumping)for(const [i,k] of ids.entries()){
   const lag=w.tick-clients[k].space.tick;
   assert(lag>=0);peakLag[i]=Math.max(peakLag[i],lag);
   const m=t=>Math.floor(1440*t/6000);
   skew.serverToScreenMinutes[i]=Math.max(skew.serverToScreenMinutes[i],m(w.tick)-m(clients[k].space.tick));
   skew.maxTicks=Math.max(skew.maxTicks,Math.abs(clients.p1.space.tick-clients.p2.space.tick));
   skew.maxMinutes=Math.max(skew.maxMinutes,Math.abs(m(clients.p1.space.tick)-m(clients.p2.space.tick)));
  }
 }
 for(;;){
  assert(ms()<5000);
  await instant(true);
  if(landing&&ms()>=landing.ms+300&&server.lastFrame===Date.now())break;
  mock.timers.tick(10);
 }
 // End the sample at a published frame, then drain just its pending messages.
 const terminal=ms();
 while(events.length){
  mock.timers.tick(10);
  await instant(false);
  assert(ms()-terminal<=Math.max(riderDelay,observerDelay));
 }
 sample('drained');assert.equal(sends,1);assert(receipt);await promise;
 assert.deepEqual(charge,{ms:accepted.ms,tick:accepted.since});
 assert.equal(tap.ms,550+riderDelay);
 assert.equal(accepted.ms,550+riderDelay*2);
 assert.equal(accepted.since,250+Math.floor(2*riderDelay/50));
 assert.equal(accepted.due,at(accepted.since+40));
 assert.equal(landing.clock,accepted.due);
 assert.equal(landing.site,to);
 const baseline=(landing.tick-start)*50;
 assert.equal(landing.ms,baseline+(suspended?250:0));
 for(const [id,delay] of [[rider,riderDelay],[observer,observerDelay]]){
  const records=readings[id];
  assert.equal(first[id].landSeen,landing.ms+delay);
  assert.equal(first[id].end,landing.tick);
  assert.deepEqual(samples.drained[id===rider?'rider':'friend'],samples.drained.server);
  for(const [tick,screen] of records){
   const {ms:stamp,...reading}=screen;
   if(tick===start)continue;
   assert.deepEqual(reading,publications.get(tick));
  }
 }
 for(const id of ids)assert.deepEqual([...readings[id].keys()],[...emissions.keys()]);
 assert.equal(first.p1.boardSeen,receipt);assert.equal(first.p1.boardSeen-first.p2.boardSeen,riderDelay-observerDelay);
 assert.deepEqual([samples.rolling.rider.due,samples.rolling.friend.due],[accepted.due,accepted.due]);
 assert.deepEqual([samples.bothSawLanding.rider.ride,samples.bothSawLanding.friend.ride],[false,false]);
 for(const id of ids)clients[id].close();
 mock.reset();globalThis.WebSocket=originalWS;
 if(!oldLocation)delete globalThis.location;else globalThis.location=oldLocation;
 return {oneWayMs:[riderDelay,observerDelay],suspended,tap,accepted,receipt,charge,landing,first,pause,peakLag,skew,comparedFrames:readings.p1.size,terminal,samples};
}
const rows=[];
for(const [r,o,p] of [[0,0,false],[20,120,false],[120,20,false],[120,20,true]])rows.push(await scenario(r,o,p));
// Controls compare what a traveller could infer from the display to the
// booked trip. A quote at 09:00 doesn't reserve a world tick.
assert.deepEqual(rows.map(r=>[r.tap.quote,r.landing.clock]),[
 ['09:09','09:09'],['09:09','09:09'],['09:09','09:10'],['09:09','09:10']
]);
assert.equal(rows[2].samples.rolling.rider.display,'09:02');
assert.equal(rows[2].samples.rolling.friend.display,'09:03');
assert.equal(rows[3].landing.ms-rows[2].landing.ms,250);
assert.equal(rows[3].first.p1.end,rows[2].first.p1.end);
console.log(JSON.stringify(rows,null,2));
