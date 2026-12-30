// Local serving check with six independent admissions and sockets. Measure
// a natural dawn on the real 20 Hz clock, including ordinary HF work,
// SQLite checkpoints, frame delivery and client decoding. No clock overrides.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { newLabel } from '../../experiments/exile/frontier/routing.js';
import { receiver } from '../../experiments/exile/frontier/stream.js';
import { wireVersion } from '../../experiments/exile/frontier/protocol.js';
import { useQuote } from '../../experiments/exile/frontier/life.js';

// These are the player-facing calendar targets, independent of the host code.
const HZ=20,EARLIER_DAY=6000,PARTY_DAY=12000;

const args=process.argv.slice(2);
const earlier=args.includes('--earlier'),both=args.includes('--both');
const lateJoin=args.includes('--late-join'),restAll=args.includes('--rest-all');
const inputMs=Number(args.find(a=>a.startsWith('--input-ms='))?.split('=')[1]??100);
const port=Number(args.find(a=>a.startsWith('--port='))?.split('=')[1]??4829);
const seconds=Number(args.find(a=>a.startsWith('--seconds='))?.split('=')[1]??0);
assert(Number.isSafeInteger(port)&&port>1024&&port<65536);
assert(Number.isFinite(seconds)&&seconds>=0&&seconds<=600);
assert(Number.isSafeInteger(inputMs)&&inputMs>=50&&inputMs<=180);
assert(!earlier||!both,'Both starts with the current authority.');
assert(!lateJoin||seconds>0,'Late admission uses a timed sample after all six arrive.');
// Reserve the address briefly so a test cannot accidentally use another room.
const listener=createServer();
listener.listen(port,'127.0.0.1');
await once(listener,'listening');
await new Promise(resolve=>listener.close(resolve));
const origin='http://127.0.0.1:'+port,api=origin+'/exile-api/';
const state=await mkdtemp(join(tmpdir(),'exile-real-day-'));
const seed=87201;
const round=n=>Math.round(n*100)/100;
const summary=values=>{
  if(!values.length)return {};
  const sorted=values.toSorted((a,b)=>a-b),pct=p=>round(sorted[Math.floor((sorted.length-1)*p)]);
  return {n:sorted.length,median:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1)};
};
// Predeclared comparison: receive gaps ending from one second before
// through two seconds after each nominal twenty-second autosave. The
// admission checkpoint precedes quorum and timer scheduling shifts
// later checkpoints. These windows estimate association, not causation.
function nearSave(elapsed){
  const boundary=Math.floor((elapsed+1000)/20000)*20000;
  return boundary>=20000&&elapsed<=boundary+2000;
}
function gapStats(values){
  return {...summary(values),over150:values.filter(n=>n>150).length,
    over200:values.filter(n=>n>200).length,over275:values.filter(n=>n>275).length,over650:values.filter(n=>n>650).length};
}
function emit(kind,value){console.log(JSON.stringify({kind,...value}));}
let child,cleanup;
async function stop(){
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  const ended=once(child,'exit');
  try{process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')throw e;}
  await ended;await delay(350);
}
function dispose(){
  cleanup??=(async()=>{
    await stop();await rm(state,{recursive:true,force:true,maxRetries:3});
  })();
  return cleanup;
}
for(const [signal,code] of [['SIGINT',130],['SIGTERM',143]])process.once(signal,()=>{
  void dispose().finally(()=>process.exit(code));
});
async function start(legacy){
  assert(!cleanup,'The local check is stopping.');
  child=spawn(process.execPath,['node_modules/wrangler/bin/wrangler.js','dev','--local','--config','workers/exile/wrangler.jsonc',
    '--port',String(port),'--ip','127.0.0.1','--persist-to',state,'--show-interactive-dev-session=false',
    ...(legacy?['--var','EXILE_NEW_ROOMS:2.2']:[])],{
    cwd:new URL('../../',import.meta.url),detached:true,stdio:'ignore',
    env:{...process.env,WRANGLER_SEND_METRICS:'false'},
  });
  await once(child,'spawn');
  for(let n=0;n<200&&child.exitCode===null&&child.signalCode===null;n++){
    let res;
    try{res=await fetch(api+'status',{signal:AbortSignal.timeout(1000)});}catch{}
    if(res?.ok){
      const status=await res.json();
      assert.equal(status.game,'exile');
      assert.equal(status.revision,wireVersion);
      assert.equal(status.newRoomHF,legacy?'5.1.3':'5.3.1');
      assert.equal(status.newRoomRules,legacy?null:24);
      emit('worker',{newRoomHF:status.newRoomHF});return;
    }
    await delay(200);
  }
  throw Error('Disposable local Worker did not start (exit '+child.exitCode+').');
}
async function request(op,body={},cookie){
  const response=await fetch(api+op,{method:'POST',body:JSON.stringify({revision:wireVersion,...body}),
    headers:{Origin:origin,'Content-Type':'application/json',...cookie?{Cookie:cookie}:{}},signal:AbortSignal.timeout(20000)});
  assert(response.ok,'Room '+op+' returned '+response.status);
  const set=response.headers.get('Set-Cookie');
  assert(set?.includes('HttpOnly')&&set.includes('SameSite=Strict'));
  const {id,selector,code,revision}=await response.json();
  assert.equal(revision,wireVersion);
  return {id,selector,code,cookie:set.split(';')[0]};
}
async function until(clients,fn,why,timeout=20000){
  const end=performance.now()+timeout;
  while(performance.now()<end){
    for(const c of clients){if(c.error)throw Error(c.error);assert(!c.closed,'Unexpected socket close '+c.closed);}
    if(fn())return;
    await delay(20);
  }
  throw Error('Timed out waiting for '+why);
}
function residents(w){
  return JSON.stringify([Object.values(w.postTraffic).map(q=>q.action),
    Object.values(w.ensemble).map(q=>[q.action,q.task]),w.carriers.map(q=>q.trip?.to??q.trip?.kind)]);
}
function valid(c,legacy,quorum=false){
  const {w,id}=c;
  assert.equal(w.version,10);assert.equal(w.seed,seed);assert.equal(w.lived,1);
  assert.equal(w.hf??'5.1.3',legacy?'5.1.3':'5.3.1');
  assert.equal(w.rules,legacy?undefined:24);
  assert.equal(w.dayLength,legacy?EARLIER_DAY:PARTY_DAY);
  assert.equal(w.day,Math.floor(w.tick/w.dayLength)+1);
  assert.equal(w.dayTime,w.tick%w.dayLength);
  assert.equal(Object.keys(w.postTraffic).length,8);assert.equal(w.carriers.length,6);
  assert(Object.keys(w.ensemble).length>=7);
  assert(Object.keys(w.players).length>=1&&Object.keys(w.players).length<=6);
  assert.deepEqual(Object.values(w.players).filter(q=>q.training).map(q=>q.id),[id]);
  for(const peer of Object.values(w.players))if(peer.id!==id){
    for(const field of ['bag','training','lastPractice','pendingPractice','practiceWaiting','smithOffer'])
      assert(!Object.hasOwn(peer,field),'Private data on a peer projection');
    for(const field of ['history','ties'])assert(!Object.hasOwn(peer.story,field),'Private journal on a peer projection');
  }
  assert.equal(c.self.training.generation,c.self.story.generation);
  if(quorum){
    assert.equal(Object.values(w.players).filter(q=>q.online).length,6);
    assert(!/alder-people|alder-ensemble|alder-traveller|practicedMs|run-copy|"requests"/.test(JSON.stringify(w)),
      'Opaque actor record in a public projection');
  }
}
const allOnline=clients=>clients.every(c=>c.w&&Object.values(c.w.players).filter(q=>q.online).length===6);
function newMetrics(c,quorum=true,now=performance.now()){
  return {quorum,start:now,startTick:c.w.tick,last:now,lastTick:c.w.tick,position:{x:c.self.x,z:c.self.z},distance:0,
    frames:[],states:[],gaps:[],worst:[],pulse:[],starts:[],stops:[],turns:[],saveGaps:[],otherGaps:[],ticks:{},otherBytes:0,txBytes:0,tx:0,
    residents:new Set([residents(c.w)]),startMisses:0,stopMisses:0,turnMisses:0,night:0};
}
async function session(guest,legacy){
  const socket=new WebSocket(api.replace(/^http/,'ws')+'play',{protocols:[await newLabel(guest.selector)],headers:{Origin:origin,Cookie:guest.cookie}});
  const c={socket,guest,id:guest.id,seq:0,acks:new Map(),worlds:0,first:0,nights:0};
  const decode=receiver();
  socket.onmessage=event=>{
    try{
      const received=performance.now(),size=Buffer.byteLength(event.data),m=c.metrics;
      const msg=JSON.parse(event.data);
      if(['world','state','frame'].includes(msg.type)){
        const previous=c.w?.tick;
        c.w=decode(msg);assert(c.w,'Invalid reference stream');
        c.self=c.w.players[c.id];assert(c.self);
        assert(previous===undefined||c.w.tick>=previous,'Clock moved backwards');
        assert.equal(c.w.day,Math.floor(c.w.tick/c.w.dayLength)+1);
        assert.equal(c.w.dayTime,c.w.tick%c.w.dayLength);
        if(c.nightCheck?.percent>=0)assert.equal(c.w.day,c.nightCheck.day+1,'Unfinished night reached a client');
        if(msg.type==='world'){c.worlds++;c.first=size;}
        if(msg.type!=='frame')valid(c,legacy);
        if(m){
          if(m.quorum)assert.equal(Object.values(c.w.players).filter(q=>q.online).length,6);
          const gap=received-m.last,ticks=c.w.tick-m.lastTick;
          const elapsed=received-m.start,saveWindow=nearSave(elapsed);
          m.gaps.push(gap);(saveWindow?m.saveGaps:m.otherGaps).push(gap);
          m.ticks[ticks]=(m.ticks[ticks]??0)+1;
          if(m.worst.length<12||gap>m.worst.at(-1).ms){
            m.worst.push({ms:round(gap),elapsedMs:round(elapsed),saveWindow,tick:c.w.tick,type:msg.type,size});
            m.worst.sort((a,b)=>b.ms-a.ms);m.worst.length=Math.min(m.worst.length,12);
          }
          m.last=received;m.lastTick=c.w.tick;
          (msg.type==='frame'?m.frames:m.states).push(size);
          m.distance+=Math.hypot(c.self.x-m.position.x,c.self.z-m.position.z);
          m.position={x:c.self.x,z:c.self.z};
          if(c.pendingStart&&Math.hypot(c.self.x-c.pendingStart.x,c.self.z-c.pendingStart.z)>.05){
            m.starts.push(received-c.pendingStart.at);c.pendingStart=null;
          }
          if(c.pendingStop&&c.self.speed===0){m.stops.push(received-c.pendingStop);c.pendingStop=null;}
          if(c.pendingTurn){
            const angle=c.self.yaw-c.pendingTurn.yaw;
            if(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))>.05){
              m.turns.push(received-c.pendingTurn.at);c.pendingTurn=null;
            }
          }
          if(msg.type!=='frame')m.residents.add(residents(c.w));
          if(c.w.day>1&&!m.dawn)m.dawn={tick:c.w.tick,ms:received-m.start};
        }
      }else if(msg.type==='ack')c.acks.set(msg.seq,{result:msg.result,at:received});
      else if(msg.type==='pong'){
        if(m&&c.ping)m.pulse.push(received-c.ping);
        c.ping=null;
      }else if(msg.type==='night'){
        c.nights++;if(m)m.night++;
        if(c.nightCheck){
          assert(Number.isInteger(msg.percent)&&msg.percent>=c.nightCheck.percent&&msg.percent<100);
          c.nightCheck.percent=msg.percent;
        }
      }
      if(m&&!['world','state','frame'].includes(msg.type))m.otherBytes+=size;
    }catch(error){c.error=error.message;}
  };
  socket.onerror=()=>{c.error='WebSocket error';};
  socket.onclose=e=>{c.closed=e.code||1006;};
  c.send=msg=>{
    const data=JSON.stringify(msg);
    socket.send(data);
    if(c.metrics){c.metrics.tx++;c.metrics.txBytes+=Buffer.byteLength(data);}
  };
  c.act=async action=>{
    const seq=++c.seq;
    const start=performance.now();
    c.send({type:'act',seq,action,...action.kind==='rest'?{day:c.w.day}:{}});
    await until([c],()=>c.acks.has(seq),'action response',action.kind==='rest'?45000:20000);
    const {result,at}=c.acks.get(seq);c.acks.delete(seq);
    return {...result,ms:round(at-start)};
  };
  await until([c],()=>c.w,'first snapshot');
  assert(c.self.online);return c;
}
function movement(c,angle,active){
  if(active){
    const x=c.anchor.x+2.8*Math.cos(angle)-c.self.x,z=c.anchor.z+2.8*Math.sin(angle)-c.self.z;
    const length=Math.hypot(x,z);
    c.send({type:'move',input:{x:x/Math.max(1,length),z:z/Math.max(1,length),yaw:angle}});
  }else c.send({type:'move',input:{}});
}
function pack(c){
  return structuredClone({bag:c.self.bag,gear:c.self.gear,generation:c.self.story.generation,
    opening:c.self.story.opening,training:c.self.training});
}
// Let the host walk for a minute, then admit five guests together. This
// includes the join checkpoints and actor initialization while one seat is live.
async function joinWhileHosting(host,guests,clients,legacy){
  host.anchor={x:host.self.x,z:host.self.z};host.metrics=newMetrics(host,false);
  const begin=performance.now(),lag=monitorEventLoopDelay({resolution:20});lag.enable();
  let nextPulse=begin;
  const interval=setInterval(()=>{
    if(host.error||host.closed)return;
    try{
      const now=performance.now();movement(host,(now-begin)/900,true);
      if(now>=nextPulse){host.ping=now;host.send({type:'pulse'});nextPulse=now+4200;}
    }catch{host.error='Host input failed';}
  },inputMs);
  try{
    await delay(60000);await until([host],()=>true,'live host');
    const m=host.metrics,first=m.gaps.length,joinTick=host.w.tick,t=performance.now();
    const timing=[];
    const arrivals=await Promise.all(Array.from({length:5},async(_,i)=>{
      const guest=await request('enter',{code:guests[0].code,look:{name:i+1}});
      const admitted=performance.now()-t;
      const client=await session(guest,legacy);
      timing[i]={admittedMs:round(admitted),firstWorldMs:round(performance.now()-t)};
      return {guest,client};
    }));
    for(const {guest,client} of arrivals){guests.push(guest);clients.push(client);}
    await until(clients,()=>allOnline(clients),'joining quorum');
    const through=performance.now()-t;
    await delay(250);
    emit('admissionBurst',{legacy,hostTickBefore:joinTick,hostTickAfter:host.w.tick,
      quorumMs:round(through),timing,beforeGapMs:summary(m.gaps.slice(0,first)),
      joinGapMs:summary(m.gaps.slice(first)),worst:m.worst,hostDistance:round(m.distance),
      clientLoopDelayMs:{p95:round(lag.percentile(95)/1e6),max:round(lag.max/1e6)}});
  }finally{
    clearInterval(interval);lag.disable();host.metrics=null;
    if(host.socket.readyState===1)host.send({type:'move',input:{}});
  }
}
async function runRoom(legacy){
  const guests=[await request('new',{seed,difficulty:'road',look:{name:0}})];
  const clients=[];
  try{
    if(lateJoin){
      clients.push(await session(guests[0],legacy));
      await joinWhileHosting(clients[0],guests,clients,legacy);
    }else{
      for(let n=1;n<6;n++)guests.push(await request('enter',{code:guests[0].code,look:{name:n}}));
      const ready=await Promise.all(guests.map(g=>session(g,legacy)));clients.push(...ready);
    }
    await until(clients,()=>allOnline(clients),'all six seats');
    assert.equal(new Set(clients.map(c=>c.id)).size,6);
    const begin=performance.now();
    for(const c of clients){
      valid(c,legacy,true);c.anchor={x:c.self.x,z:c.self.z};c.metrics=newMetrics(c,true,begin);
    }
    emit('seats',{legacy,dayLength:clients[0].w.dayLength,tick:clients.map(c=>c.w.tick),
      fullSnapshotBytes:clients.map(c=>c.first),ensemble:Object.keys(clients[0].w.ensemble).length,inputMs});
    const host=clients[0],lag=monitorEventLoopDelay({resolution:20});lag.enable();
    const duration=seconds?seconds*1000:host.w.dayLength/HZ*1000;
    const end=begin+duration+Math.max(30000,duration*.25);
    let next=begin,wasActive=false,lastPulse=begin-4200,nextReport=begin+60000,lastTurn=-1;
    let matchingSamples=0,maxPeerPositionError=0,maxPeerTickSkew=0;
    try{
      while(performance.now()<end){
        await until(clients,()=>true,'active sockets');
        const now=performance.now(),elapsed=now-begin;
        const ticks=clients.map(c=>c.w.tick),skew=Math.max(...ticks)-Math.min(...ticks);
        maxPeerTickSkew=Math.max(skew,maxPeerTickSkew);
        if(!skew){
          matchingSamples++;
          for(const owner of clients)for(const observer of clients){
            const q=observer.w.players[owner.id],p=owner.self;
            maxPeerPositionError=Math.max(maxPeerPositionError,Math.hypot(q.x-p.x,q.z-p.z));
          }
          assert(maxPeerPositionError<=.002,'Peer position discrepancy at tick '+ticks[0]+' ('+maxPeerPositionError+' m)');
        }
        if(seconds?elapsed>=duration:clients.every(c=>c.metrics.dawn))break;
        const active=elapsed%10000<6000;
        const changed=active!==wasActive;
        if(changed){
          for(const c of clients){
            if(active){
              if(c.pendingStop)c.metrics.stopMisses++;
              if(c.pendingTurn)c.metrics.turnMisses++;
              c.pendingStop=null;c.pendingTurn=null;
              c.pendingStart={x:c.self.x,z:c.self.z,at:now};
            }else{
              if(c.pendingStart)c.metrics.startMisses++;
              c.pendingStart=null;c.pendingStop=c.self.speed>.12?now:null;
            }
          }
          wasActive=active;
        }
        // Changed directions follow the selected client cadence. Idle seats
        // send one stop when their movement interval ends.
        for(const [i,c] of clients.entries())if(active||changed)movement(c,elapsed/900+i,active);
        // Turning while stationary separates input response from collision or
        // terrain delays on the walking route. No server pose is overwritten.
        const cycle=Math.floor(elapsed/10000);
        if(!active&&elapsed%10000>=8000&&cycle!==lastTurn){
          lastTurn=cycle;
          for(const c of clients){
            c.pendingTurn={yaw:c.self.yaw,at:performance.now()};
            const target=c.self.yaw+1.5;
            c.send({type:'move',input:{aim:true,yaw:Math.atan2(Math.sin(target),Math.cos(target))}});
          }
        }
        if(now-lastPulse>=4200){
          lastPulse=now;
          for(const c of clients){c.ping=now;c.send({type:'pulse'});}
        }
        if(now>=nextReport){
          emit('minute',{legacy,elapsedMs:Math.round(elapsed),tick:host.w.tick,day:host.w.day,
            maxGapMs:Math.max(...clients.map(c=>c.metrics.worst[0]?.ms??0)),minDistance:round(Math.min(...clients.map(c=>c.metrics.distance))),
            hostSaveWindowGaps:gapStats(host.metrics.saveGaps),hostOutsideSaveGaps:gapStats(host.metrics.otherGaps)});
          nextReport+=60000;
        }
        next+=inputMs;
        if(next<now)next=now+inputMs;
        await delay(Math.max(1,next-performance.now()));
      }
    }finally{lag.disable();}
    if(!seconds)assert(clients.every(c=>c.metrics.dawn&&c.metrics.dawn.tick<=c.w.dayLength+4),'Every seat must receive the natural dawn');
    assert(matchingSamples>0,'At least one common authoritative tick');
    const result=clients.map(c=>{
      const m=c.metrics,ms=m.last-m.start,ticks=m.lastTick-m.startTick;
      assert.equal(m.night,0,'The natural dawn must never use a night skip');
      assert(m.distance>2,'Every traveller needs to walk');
      if(!seconds||seconds>=20)assert(c.self.training.skills.trail?.minutes>0,'Each private HF clock must credit walking');
      if(!seconds)assert(m.residents.size>1,'Resident clocks must change their public schedules');
      if(!seconds||seconds>=10)assert(m.turns.length>0,'Stationary turn did not reach authority');
      valid(c,legacy,true);
      const payload=m.frames.reduce((a,b)=>a+b,0)+m.states.reduce((a,b)=>a+b,0)+m.otherBytes;
      const row={seat:c.id,ticks,ms:round(ms),lostMs:round(ms-ticks/HZ*1000),dawn:m.dawn,
        frameBytes:summary(m.frames),stateBytes:summary(m.states),receivedBytes:payload,receivedBps:round(payload/(ms/1000)),
        sentMessages:m.tx,sentBytes:m.txBytes,sentBps:round(m.txBytes/(ms/1000)),gapMs:summary(m.gaps),gapsOver275:m.gaps.filter(n=>n>275).length,
        gapsOver650:m.gaps.filter(n=>n>650).length,worst:m.worst,tickDeltas:m.ticks,pulseMs:summary(m.pulse),
        startMs:summary(m.starts),stopMs:summary(m.stops),turnMs:summary(m.turns),
        startMisses:m.startMisses,stopMisses:m.stopMisses,turnMisses:m.turnMisses,
        saveWindowGaps:gapStats(m.saveGaps),outsideSaveGaps:gapStats(m.otherGaps),
        distance:round(m.distance),trailMinutes:c.self.training.skills.trail?.minutes??0,
        ...(m.dawn?{dawnLagMs:round(m.dawn.ms-(c.w.dayLength-m.startTick)*1000/HZ)}:{}),
        residentSchedules:m.residents.size};
      c.metrics=null;c.pendingStart=null;c.pendingStop=null;c.pendingTurn=null;c.send({type:'move',input:{}});
      return row;
    });
    emit('measurement',{legacy,partial:!!seconds,matchingSamples,maxPeerPositionError:Math.round(maxPeerPositionError*1e6)/1e6,maxPeerTickSkew,
      clientLoopDelayMs:{p95:round(lag.percentile(95)/1e6),max:round(lag.max/1e6)},result});
    await delay(500);
    const voteDay=host.w.day,voteTick=host.w.tick;
    const votes=await Promise.all(clients.slice(0,5).map(c=>c.act({kind:'rest'})));
    assert(votes.every(v=>v.ok),'Five valid rest votes');
    await until(clients,()=>clients.every(c=>Object.values(c.w.players).filter(p=>p.sleepUntil>c.w.tick).length===5),'five visible votes');
    await delay(1600);
    assert(clients.every(c=>c.w.day===voteDay&&c.w.tick-voteTick<180),'Absent sixth vote must not jump to dawn');
    const cancel=await Promise.all(clients.slice(0,5).map(c=>c.act({kind:'rest',cancel:true})));
    assert(cancel.every(v=>v.ok));
    await until(clients,()=>clients.every(c=>Object.values(c.w.players).every(p=>!(p.sleepUntil>c.w.tick))),'withdrawn votes');
    emit('rest',{legacy,voteMs:votes.map(q=>q.ms),withdrawMs:cancel.map(q=>q.ms),ticks:host.w.tick-voteTick});
    if(restAll){
      const from=host.w.tick,day=host.w.day,counts=clients.map(c=>c.nights),t=performance.now();
      for(const c of clients)c.nightCheck={day,percent:-1};
      const agreed=await Promise.all(clients.map(c=>c.act({kind:'rest'})));
      assert(agreed.every(q=>q.ok),'All six must be able to vote');
      await until(clients,()=>clients.every(c=>c.w.day===day+1),'unanimous rest');
      assert(clients.every((c,i)=>c.nights>counts[i]),'Shared night progress must reach every seat');
      for(const c of clients)c.nightCheck=null;
      emit('night',{legacy,fromTick:from,day:host.w.day,tick:host.w.tick,elapsedMs:round(performance.now()-t),
        progressMessages:clients.map((c,i)=>c.nights-counts[i])});
      // Use the ordinary Pack quote. Observe the changed bag before cold
      // recovery, so persistence includes an accepted, durable expenditure.
      const beforeBread=host.self.bag.bread,meal=useQuote(host.w,host.self,'bread',1);
      assert(meal?.action,'The rested traveller can eat flatbread');
      const eaten=await host.act(meal.action);
      assert(eaten.ok,'The meal must be accepted');
      await until([host],()=>host.self.bag.bread===beforeBread-1,'paid meal in the pack');
      emit('meal',{legacy,beforeBread,afterBread:host.self.bag.bread,ackMs:eaten.ms});
    }
    const inventory=clients.map(pack);
    for(const c of clients.slice(1))c.send({type:'pause'});
    await until([host],()=>Object.values(host.w.players).filter(p=>p.online).length===1,'five paused seats');
    const beforePause=host.w.tick,worlds=host.worlds;
    host.send({type:'pause'});await delay(5000);host.send({type:'pulse'});
    await until([host],()=>host.worlds>worlds,'warm wake');
    const pauseTicks=host.w.tick-beforePause;
    assert(pauseTicks>=0&&pauseTicks<=12,'The empty room must stop its clock');
    host.send({type:'pause'});await delay(1000);
    const beforeRestart=host.w.tick;
    for(const c of clients)c.socket.close();
    await delay(250);await stop();await start(!legacy);
    const t=performance.now();
    const returning=await Promise.all(guests.map(async guest=>session(await request('resume',{},guest.cookie),legacy)));
    clients.push(...returning);
    await until(returning,()=>allOnline(returning),'six returned seats');
    for(const [i,c] of returning.entries()){
      valid(c,legacy,true);
      assert.equal(c.id,guests[i].id);
      const previous=inventory[i],now=pack(c);
      assert.deepEqual({...now,training:undefined},{...previous,training:undefined});
      assert((now.training.skills.trail?.minutes??0)>=(previous.training.skills.trail?.minutes??0));
      assert(c.w.tick>=beforeRestart&&c.w.tick-beforeRestart<=40,'Cold resume lost or ran time');
    }
    emit('return',{legacy,pauseTicks,restartTicks:returning.map(c=>c.w.tick-beforeRestart),
      returnMs:round(performance.now()-t),day:returning[0].w.day,trailMinutes:returning.map(c=>c.self.training.skills.trail?.minutes??0)});
    for(const c of returning)c.send({type:'pause'});
    await delay(800);
  }finally{
    for(const c of clients)if(c.socket.readyState<=1)c.socket.close();
  }
}
try{
  await start(earlier);
  await runRoom(earlier);
  if(both)await runRoom(true);
  emit('pass',{earlier,both,partial:!!seconds,lateJoin,restAll,inputMs});
}finally{
  await dispose();
}
