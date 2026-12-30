// One private valley per SQLite Durable Object. There is no public directory.
// Only the service parses the room cookie. The response contains a public slot
// and an invitation code, never the player's reconnect ticket.
import { DurableObject } from 'cloudflare:workers';
import { openValley, forSeat, fresh, learning } from '../../../experiments/exile/hf/host.js';
import { travellerName } from '../../../experiments/exile/frontier/traveller.js';
import { store } from './store.mjs';
import { prime } from '../../../experiments/exile/hf/kernel.js';
import { addPlayer, connect, command, restInSteps, tick, MAX_PARTY } from '../../../experiments/exile/frontier/simulation.js';
import { DIFFICULTIES, HZ, DAY_LENGTH, PARTY_DAY, intent, pendingWork } from '../../../experiments/exile/frontier/mechanics.js';
import { chooseSeat, currentLabel, valleyName } from '../../../experiments/exile/frontier/routing.js';
import { stateRevision } from '../../../experiments/exile/hf/roles.js';
import { downlink } from '../../../experiments/exile/frontier/stream.js';
import { ROOM_PATTERN, wireVersion } from '../../../experiments/exile/frontier/protocol.js';

const BASE='/exile-api/',DAY=86400000,TTL=DAY*30;
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const key=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>alphabet[b%32]).join('');
const cookie='exile_party';
// An operator can pause adoption without downgrading either reader.
// This choice affects creation only. An existing room names its own rules.
function newRules(env){
  if(env.EXILE_NEW_ROOMS==='2.2')return {lived:true,dayLength:DAY_LENGTH};
  const rules=env.EXILE_NEW_ROOMS==='2.3'?learning:fresh;
  return {...rules,dayLength:PARTY_DAY};
}
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...headers}});
const error=(message,status=400)=>reply({error:message},status);
const noSeat=()=>error('This browser no longer has your seat. A code can give you a new traveller if there’s room.',401);
// A non-secret selector binds a socket to one of this browser's six most
// recent seats. Starting another party in a second tab cannot retarget a retry.
// No invitation code, token or player ID goes into a URL or protocol header.
const selectorPattern=/^valley-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;
const tokenPattern=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{32}$/;
function seats(req){
  const pair=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='));
  if(!pair)return [];
  return pair.slice(cookie.length+1).split('~',6).flatMap(entry=>{
    const [code,token,selector,...extra]=entry.split('.');
    return ROOM_PATTERN.test(code)&&tokenPattern.test(token)&&selectorPattern.test(selector)&&!extra.length
      ?[{code,token,selector}]:[];
  });
}
function setCookie(current,others,url){
  const value=[current,...others.filter(s=>s.code!==current.code)].slice(0,6)
    .map(s=>[s.code,s.token,s.selector].join('.')).join('~');
  return cookie+'='+value+'; Path='+BASE+'; HttpOnly; SameSite=Strict; Max-Age='+(TTL/1000)+(url.protocol==='https:'?'; Secure':'');
}
const noop=()=>{};
async function smallJson(req){
  if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return null;
  const length=Number(req.headers.get('Content-Length')||0);
  if(length>1400)return null;
  const reader=req.body?.getReader();if(!reader)return null;
  const bytes=[];
  for(;;){
    const part=await reader.read();
    if(part.done)break;
    if(bytes.length+part.value.length>1400){reader.cancel().catch(noop);return null;}
    bytes.push(...part.value);
  }
  try{return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes)));}catch{return null;}
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(!url.pathname.startsWith(BASE)||url.search)return error('Unknown route.',404);
    const op=url.pathname.slice(BASE.length);
    if(op==='status'&&request.method==='GET'){
      const {hf,rules,dayLength}=newRules(env);
      return reply({game:'exile',revision:wireVersion,version:env.VERSION?.id||'local',
        newRoomHF:hf??'5.1.3',newRoomRules:rules??null,newRoomDayLength:dayLength});
    }
    if(!['new','enter','play','resume'].includes(op))return error('Unknown route.',404);
    const origin=request.headers.get('Origin');
    if(origin!==url.origin)return error('Open the valley from this site.',403);
    if(op==='play'){
      if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return error('Connect with a WebSocket.',426);
    }else if(request.method!=='POST')return error('Use POST.',405);
    const edge=request.headers.get('CF-Connecting-IP')||'dev';
    if(env.JOIN_LIMIT&&!(await env.JOIN_LIMIT.limit({key:edge})).success)
      return error('Wait a minute before trying again.',429);
    const prior=seats(request);
    if(op==='play'){
      const label=request.headers.get('Sec-WebSocket-Protocol');
      const chosen=await chooseSeat(label,prior);
      if(!chosen)return noSeat();
      // A suspended tab can reconnect without a new admission after a release.
      // Reject it before waking the room or replacing a newer tab. A browser
      // exposes the socket close reason, but not a failed upgrade's status.
      if(!currentLabel(label)){
        const [client,server]=Object.values(new WebSocketPair());
        server.accept();
        server.close(4003,'Reload the game and rejoin the party.');
        return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':label}});
      }
      const headers=new Headers(request.headers);
      // Cloudflare masks Authorization and Cookie in invocation logs. Keep
      // the single ticket on that protected path across the internal hop.
      headers.delete('Cookie');headers.set('Authorization','Bearer '+chosen.token);
      return env.VALLEYS.getByName(await valleyName(chosen.code)).fetch(new Request(request,{headers}));
    }
    const data=await smallJson(request);
    if(!data||typeof data!=='object'||Array.isArray(data))return error('Invalid party request.');
    if(data.revision!==wireVersion)return error('Reload Exile for the latest version.',409);
    const code=op==='new'?key(10):op==='resume'?prior[0]?.code:data.code;
    if(op==='resume'&&!code)return noSeat();
    if(typeof code!=='string'||!ROOM_PATTERN.test(code))return error('Check the ten letters and numbers.');
    const chosen=prior.find(s=>s.code===code);
    const headers={'Content-Type':'application/json'};
    if(chosen)headers.Authorization='Bearer '+chosen.token;
    const answer=await env.VALLEYS.getByName(await valleyName(code)).fetch(url.href,{method:'POST',headers,body:JSON.stringify({
      look:data.look,seed:data.seed,difficulty:data.difficulty
    })});
    if(!answer.ok)return answer;
    const {id,token}=await answer.json();
    if(!tokenPattern.test(token))return error('Please rejoin your party.',409);
    const selector=chosen?.selector||'valley-'+key(12);
    return reply({code,id,selector,revision:wireVersion},answer.status,{'Set-Cookie':setCookie({code,token,selector},prior,url)});
  },
};

// HF diagnostics can name input paths. Storage errors can carry a copy of
// the value that failed. Keep source frames and fixed causes for Issues.
const causes=[
  'SQLITE_FULL','SQLITE_IOERR','SQLITE_BUSY','SQLITE_TOOBIG','SQLITE_CORRUPT',
  'Actor record too large.','Actor clock mismatch.','No completed actor checkpoint for this tick.',
  'readout interpolation','limit-exceeded','invalid-admission','invalid-state',
];
function reportFailure(operation,caught){
  const detail=caught instanceof Error&&typeof caught.message==='string'?caught.message:'';
  const cause=causes.find(label=>detail.includes(label));
  const error=new Error(cause?operation+' · '+cause:operation);
  if(caught instanceof Error){
    if(caught instanceof RangeError)error.name='RangeError';
    if(caught instanceof TypeError)error.name='TypeError';
    const header=Error.prototype.toString.call(caught);
    const stack=caught.stack;
    if(typeof stack==='string'&&stack.startsWith(header+'\n    at '))error.stack=String(error)+stack.slice(header.length);
  }
  console.error(error);
}

function abortRoom(ctx,reason,error){
  // A failure while formatting a diagnostic must not leave partial state live.
  try{reportFailure(reason,error);}finally{ctx.abort(reason);}
}

const checkpointOnly=new Set(['strike','roll','cancel','mount','reel']);
const STEP=1000/HZ;
const MAX_SILENCE=25_000;
function rememberSocket(ws,id,seq,active){
  ws.serializeAttachment({revision:wireVersion,id,seq,active});
}
export class Valley extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.ctx=ctx;
    this.kv=ctx.storage.kv;
    this.w=null;this.keys={};
    this.sessions=new Map();
    this.timer=null;this.pending=false;
    this.change=0;this.sentSeq=0;this.sentRevision=0;this.lastSave=0;this.lastFrame=0;
    this.until=this.kv.get('until')||0;
    this.store=store(ctx.storage);
    this.newRules=newRules(env);
    this.w=this.store.load();
    this.retired=!this.w&&!!this.kv.get('save');
    this.night=null;
    if(this.w){
      this.keys=this.kv.get('keys')||{};
      // Distinguish hibernated sockets from lost peers. Lost peers release
      // the helm, leave duels and cancel unfinished actions exactly as on close.
      // A socket can survive a Worker restart. Do not let an older
      // page keep time running or finish a choice before it learns
      // that the new host speaks a different revision.
      const attached=[];
      for(const ws of ctx.getWebSockets()){
        const saved=ws.deserializeAttachment();
        if(saved?.revision===wireVersion&&this.w.players[saved.id])attached.push([ws,saved]);
        else if(ws.readyState===1)ws.close(4003,'Reload the game and rejoin the party.');
      }
      const present=new Set(attached.flatMap(([,s])=>s.active!==false?[s.id]:[]));
      for(const q of Object.values(this.w.players)){
        if(!present.has(q.id))connect(this.w,q.id,false);
        else {q.speed=0;q.block=false;}
      }
      for(const [ws,saved] of attached){
        this.open(ws,saved.id,saved.seq||0,saved.active!==false);
      }
    }
  }
  save(refresh=false){
    if(!this.w)return;
    const now=Date.now();
    // A visit can extend the expiry while another socket awaits a state
    // update. Only a full broadcast can clear that pending update.
    const extend=refresh||this.until-now<TTL-DAY;
    const until=extend?now+TTL:this.until;
    try{this.store.save(this.w,this.keys,until);}
    catch(error){
      // The SQLite transaction leaves the old checkpoint whole. Discard
      // the uncommitted in-memory change before any other seat can see it.
      return abortRoom(this.ctx,'Could not save the valley.',error);
    }
    this.lastSave=now;
    if(extend){
      this.until=until;
      this.ctx.storage.setAlarm(this.until);
    }
  }
  async fetch(request){
    if(this.retired)return error('That party belongs to the previous edition. Start a new valley.',409);
    while(this.night)await this.night;
    const url=new URL(request.url),op=url.pathname.slice(BASE.length);
    const prior=request.headers.get('Authorization')?.slice(7);
    const id=prior&&Object.entries(this.keys).find(([,t])=>t===prior)?.[0];
    if(this.w&&Date.now()>this.until)return error('This party has expired.',410);
    if(op==='play'||op==='resume'){
      if(!id||!this.w)return noSeat();
      if(op==='resume'){
        this.save(true);
        return reply({id,token:prior});
      }
      const [client,server]=Object.values(new WebSocketPair());
      // One active connection per traveller. A stale close cannot log out the
      // new tab. Old actions cannot arrive after the replacement takes over.
      for(const [ws,s] of this.sessions)if(s.id===id){
        this.sessions.delete(ws);ws.close(4001,'Opened in another tab.');
      }
      this.ctx.acceptWebSocket(server);
      this.open(server,id,0,true);
      return new Response(null,{status:101,webSocket:client,
        headers:{'Sec-WebSocket-Protocol':request.headers.get('Sec-WebSocket-Protocol')}});
    }
    const {look,seed,difficulty}=await request.json();
    // Validate before creating the world or consuming a seat. A returning
    // player keeps their original character regardless of the new preview.
    if(!id&&look&&Object.hasOwn(look,'alias')&&!travellerName(look.alias))
      return error('Choose a different traveller name.');
    while(this.night)await this.night;
    if(op==='new'){
      if(this.w)return error('Please try again.',409);
      if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||typeof difficulty!=='string'||!Object.hasOwn(DIFFICULTIES,difficulty))
        return error('Check the map and difficulty.');
      this.w=openValley({seed,difficulty,...this.newRules});
    }
    if(!this.w)return error('No party with that code.',404);
    let slot=id;
    if(!slot){
      for(let n=1;n<=MAX_PARTY;n++)if(!this.w.players['p'+n]){slot='p'+n;break;}
      if(!slot)return error('This valley has six travellers already.',409);
      const q=addPlayer(this.w,slot,look);
      if(op==='new')prime(this.w);
      q.online=false;this.w.events.pop();
      this.keys[slot]=key(32);this.save(true);
    }
    if(id)this.save(true);
    return reply({id:slot,token:this.keys[slot]},{new:201,enter:200}[op]);
  }
  open(ws,id,seq,active){
    const now=Date.now();
    rememberSocket(ws,id,seq,active);
    const s={id,seq,stream:downlink(id,forSeat),last:now,epoch:now,count:0,actions:0,input:null,movedAt:0,active};
    this.sessions.set(ws,s);
    if(!active)return;
    connect(this.w,id,true);this.pending=true;
    this.send(ws,{...s.stream.state(this.w,true),type:'world',id,revision:wireVersion,seq});
    if(this.sessions.has(ws))this.wake();
  }
  send(ws,value){
    if(ws.readyState!==1)return;
    try{ws.send(JSON.stringify(value));}catch{this.leave(ws);}
  }
  wake(){
    if(this.timer!=null)return;
    this.clock=Date.now();this.lastFrame=0;
    this.timer=setInterval(()=>this.pump(),STEP);
  }
  leave(ws){
    if(this.night)return this.night.then(()=>this.leave(ws));
    const s=this.sessions.get(ws);
    if(!s)return;
    this.sessions.delete(ws);this.deactivate(s.id);
  }
  deactivate(id){
    const p=this.w.players[id],voted=p.sleepUntil>this.w.tick,building=!!p.work?.build;
    connect(this.w,id,false);this.pending=true;
    if(!Array.from(this.sessions.values()).some(v=>v.active))this.stop();
    // A fast resume can leave this socket attached across a restart.
    // Its earlier vote or construction job must not reappear on wake.
    else if(voted||building)this.save();
  }
  stop(){
    if(this.timer!=null)clearInterval(this.timer);
    this.timer=null;this.save(true);
  }
  async webSocketClose(ws,code,reason,clean){
    await this.leave(ws);
    if(ws.readyState!==3)ws.close(1000,'Disconnected.');
  }
  async webSocketError(ws){
    await this.leave(ws);
    try{ws.close(1011,'Reconnect to the valley.');}catch{}
  }
  async webSocketMessage(ws,raw){
    const s=this.sessions.get(ws);
    if(!s)return;
    const now=Date.now();
    if(now-s.epoch>=1000){s.count=0;s.actions=0;s.epoch=now;}
    if(typeof raw!=='string'||raw.length>768||++s.count>55){
      this.leave(ws);ws.close(1008,'Invalid input stream.');return;
    }
    let msg;
    try{msg=JSON.parse(raw);}catch{return;}
    if(!msg||typeof msg!=='object')return;
    // A second vote can wait behind the first all the way to dawn. For
    // earlier clients, capture the day on arrival before yielding.
    const rest=msg.type==='act'&&msg.action?.kind==='rest';
    const day=rest?(msg.day??this.w.day):null;
    if(this.night){
      // Don't leak an intermediate night through a sync or a late movement.
      // Drop movement instead of playing it out while the user is asleep.
      if(msg.type==='move')return;
      // A pulse can be the wake request for a pause queued at the same
      // yield. Report progress now, then apply both messages in order at
      // dawn so the returning tab gets the required full snapshot.
      if(msg.type==='pulse'){
        s.waking=true;s.last=now;
        this.send(ws,this.progress??{type:'night',percent:0});
      }
      while(this.night)await this.night;
      if(this.sessions.get(ws)!==s)return;
      if(msg.type==='pulse')s.waking=false;
    }
    if(msg.type==='pause'){
      if(!s.active)return;
      s.input=null;s.active=false;rememberSocket(ws,s.id,s.seq,false);
      this.deactivate(s.id);
      return;
    }
    if(!['pulse','move','act','sync'].includes(msg.type))return;
    s.last=Date.now();
    if(!s.active){
      s.active=true;rememberSocket(ws,s.id,s.seq,true);connect(this.w,s.id,true);this.pending=true;
      this.send(ws,{...s.stream.state(this.w,true),type:'world',id:s.id,revision:wireVersion,seq:s.seq});
    }
    this.wake();
    if(msg.type==='move'){
      s.input=intent(msg.input);s.movedAt=now;
    }else if(msg.type==='act'){
      if(!Number.isSafeInteger(msg.seq)||msg.seq!==s.seq+1){
        this.send(ws,{type:'sequence',seq:s.seq});return;
      }
      s.seq=msg.seq;rememberSocket(ws,s.id,s.seq,true);
      if(++s.actions<=16&&rest&&day===this.w.day&&Object.keys(msg.action).length===1){
        // No other callback observes the partial clock. Rest votes and dawn
        // enter storage before the acknowledgement, like any other action.
        this.night=Promise.resolve().then(()=>this.sleep(ws,s)).finally(()=>{this.night=null;});
        await this.night;
        return;
      }
      const building=!!this.w.players[s.id].work?.build;
      const result=s.actions>16?{ok:false,message:'Slow down.'}:
        rest&&day!==this.w.day?{ok:false,message:'The day changed. Check the party’s rest requests.'}:
        rest&&!Object.hasOwn(msg.action,'cancel')?{ok:false,message:'Choose rest again.'}:
        command(this.w,s.id,msg.action);
      if(result.ok&&(!checkpointOnly.has(msg.action.kind)||building&&!this.w.players[s.id].work?.build))this.save();
      this.pending=true;
      this.send(ws,{type:'ack',seq:s.seq,result});
    }else if(msg.type==='sync'&&s.count<8){
      this.send(ws,s.stream.state(this.w,true));
    }
    else if(msg.type==='pulse')this.send(ws,{type:'pong',tick:this.w.tick});
  }
  async sleep(ws,s){
    const w=this.w,start=w.tick;
    let last=0,result;
    this.progress={type:'night',percent:0};
    try{
      result=await restInSteps(w,s.id,async(tick,end)=>{
        const now=Date.now();
        if(!last||now-last>=240){
          this.progress={type:'night',percent:Math.floor((tick-start)*100/(end-start))};
          for(const [peer,seat] of this.sessions)if(seat.active||seat.waking)this.send(peer,this.progress);
          last=now;
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      });
      if(last){
        this.clock=Date.now();
        for(const seat of this.sessions.values()){
          seat.input=null;seat.last=this.clock;
        }
      }
    }catch(error){
      // Rejoin from the last transaction, never a partial night.
      return abortRoom(this.ctx,'The valley could not finish the night.',error);
    }
    // A failed commit aborts in save(). Do not report it again as a failed simulation.
    if(result.ok)this.save();
    this.pending=true;
    this.send(ws,{type:'ack',seq:s.seq,result});
  }
  pump(){
    if(this.night)return;
    const now=Date.now(),inputs={};
    let online=0;
    for(const [ws,s] of this.sessions){
      if(!s.active)continue;
      if(now-s.last>MAX_SILENCE){
        this.leave(ws);ws.close(4002,'Connection went quiet.');continue;
      }
      online++;
      if(s.input&&now-s.movedAt<420)inputs[s.id]=s.input;
    }
    if(!online){if(this.timer!=null)this.stop();return;}
    // Bound catch-up after an isolate pause. No wall time passes in an empty valley.
    const count=Math.min(5,Math.max(0,Math.floor((now-this.clock)/STEP)));
    for(let i=0;i<count;i++){
      const trial=this.w.trial,seats=Object.values(this.w.players),pending=seats.map(p=>pendingWork(p,this.w));
      tick(this.w,inputs);
      // Commit each journey, fitting, lesson or pickup before broadcasting it.
      // A fall during a ride can end one and start another on the same tick.
      // A challenge can pay out on the tick after the last command.
      if((trial&&!this.w.trial)||pending.some((job,index)=>job&&job!==pendingWork(seats[index],this.w)))this.save();
      // A short fall and recovery can fit in one catch-up batch.
      if(i+1<count){
        const revision=stateRevision(this.w);
        if(this.sentRevision!==revision){
          this.broadcast(now,revision);
          // A failed send can remove the last active seat and save this tick.
          if(this.timer==null)return;
        }
      }
    }
    this.clock=now-this.clock>=STEP*6?now:this.clock+count*STEP;
    const revision=stateRevision(this.w);
    const dirty=this.pending||this.sentSeq!==this.w.seq||this.sentRevision!==revision;
    if(now-this.lastSave>=20_000)this.save();
    if(now-this.lastFrame<100&&!dirty)return;
    this.broadcast(now,dirty||now-this.change>2500?revision:undefined);
  }
  broadcast(now,revision){
    const full=revision!==undefined;
    for(const [ws,s] of this.sessions)if(s.active){
      this.send(ws,full?s.stream.state(this.w):s.stream.frame(this.w));
    }
    if(full){this.change=now;this.sentSeq=this.w.seq;this.sentRevision=revision;this.pending=false;}
    this.lastFrame=now;
  }
  async alarm(){
    while(this.night)await this.night;
    if(this.until>Date.now()){await this.ctx.storage.setAlarm(this.until);return;}
    if(Array.from(this.sessions.values()).some(s=>s.active)){this.save(true);return;}
    for(const ws of this.sessions.keys())ws.close(4003,'This valley has expired.');
    this.sessions.clear();
    this.w=null;this.keys={};this.until=0;
    await this.ctx.storage.deleteAll();
  }
}
