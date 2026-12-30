// A reconnect asks the authority for current state. It never resends a purchase,
// speech choice or strike whose acknowledgement might have been lost.
import { newLabel } from './routing.js';
import { receiver } from './stream.js';
import { ROOM_PATTERN, wireVersion } from './protocol.js';
import { intent, moveHero, HZ, passenger, busy } from './mechanics.js';
import { distance, deltaAngle, depth, blocked } from './valley.js';

export function cleanCode(code){return String(code||'').replace(/[-–\s]/g,'').toUpperCase();}
export function inviteCode(href){
  try{
    const value=cleanCode(new URLSearchParams(new URL(href).hash.slice(1)).get('party'));
    return ROOM_PATTERN.test(value)?value:'';
  }catch{return '';}
}
export const displayCode=value=>value.slice(0,5)+'–'+value.slice(5);
export const shareUrl=code=>new URL('#party='+code,location.origin+'/exile/').href;
const endpoint='/exile-api/';
const quickRetries=6;
const versionMessage='Your party uses a different version of Exile.';
export class PartyUpdate extends Error {}
const uncertain=()=>({ok:false,message:'We couldn’t confirm the outcome. Check your pack and journal before retrying.'});
export async function enterRoom(op,options={}){
  const result=await fetch(endpoint+op,{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...options,revision:wireVersion}),
    cache:'no-store',signal:AbortSignal.timeout(11000)});
  const record=await result.json().catch(()=>({error:'The party service is unavailable.'}));
  // Return already identifies a party. A failed first admission has no
  // seat to reopen, and an expired or full party must allow other choices.
  if(op==='resume'&&(result.status===409&&record.error==='Reload Exile for the latest version.'||
    result.ok&&ROOM_PATTERN.test(record.code)&&record.revision!==wireVersion))throw new PartyUpdate(versionMessage);
  if(!result.ok||record.error)throw Error(record.error||'Could not join that party.');
  if(!ROOM_PATTERN.test(record.code)||record.revision!==wireVersion)throw Error('Reload the game for the latest version.');
  return record;
}

export class RoomClient {
  constructor(joined,handlers){
    this.id=joined.id;this.code=joined.code;this.selector=joined.selector;this.handlers=handlers;
    this.n=0;this.acks=new Map();this.held=[];this.online=false;this.done=false;
    this.retry=0;this.retryAt=0;this.firstLoss=0;this.nextPulse=0;this.last=0;
    this.active=true;this.arrived=null;this.roundTrip=null;this.ping=null;
    this.input=intent();this.prediction=null;this.space=null;
  }
  waitForWorld(ws){
    clearTimeout(this.handshake);
    this.handshake=setTimeout(()=>{
      if(this.socket===ws&&!this.done&&this.active&&!this.online)ws.close(4000,'Retry');
    },9000);
  }
  versionChanged(){
    this.close();
    this.handlers.broken(versionMessage, 'version');
  }
  async connect(){
    if(this.done||this.connecting||!this.active||this.socket)return;
    const wait=this.retryAt-performance.now();
    if(wait>0){
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>this.connect(),Math.ceil(wait));
      return;
    }
    this.retryAt=0;this.connecting=true;
    const url=new URL(endpoint+'play',location.href);
    url.protocol=url.protocol==='https:'?'wss:':'ws:';
    const receive=receiver();
    let ws;
    try{
      const label=await newLabel(this.selector);
      if(this.done||!this.active)return;
      ws=this.socket=new WebSocket(url,label);
      this.pulses=0;this.ping=null;
    }catch{
      this.close();this.handlers.broken('Open the party in a secure browser window.');return;
    }finally{this.connecting=false;}
    this.waitForWorld(ws);
    ws.onopen=()=>{this.last=performance.now();};
    ws.onmessage=event=>{
      if(this.socket!==ws||this.done)return;
      let msg;
      try{msg=JSON.parse(event.data);}catch{return;}
      this.last=performance.now();
      if(msg.type==='world'){
        if(msg.revision!==wireVersion)return this.versionChanged();
        if(msg.id!==this.id){
          this.close();this.handlers.broken('This traveller changed. Return to the title.');return;
        }
        // A wake snapshot may precede the very action that woke the room.
        // Keep later requests in flight without ever resending them.
        clearTimeout(this.handshake);this.retry=0;this.firstLoss=0;this.online=this.active;this.nextPulse=0;
        this.n=Math.max(msg.seq,...this.acks.keys());
        this.resting=false;this.previous=null;this.prediction=null;this.space=receive(msg);
        this.input=intent();this.nextMove=0;this.ping=this.roundTrip=null;this.observeMotion(this.last);
        this.handlers.ready(msg.world,this.id);
        for(const {result,resolve} of this.held.splice(0))resolve(result);
        this.receipts(msg.seq);
        // An earlier wake can reach the page before the reply. Allow the
        // outstanding request its usual timeout after the world returns.
        for(const entry of this.acks.values())entry.at=this.last;
        if(!this.active)this.send({type:'pause'});
      }else if(msg.type==='pong'&&this.pulses){
        this.pulses--;
        if(this.ping!=null)this.roundTrip=Math.max(0,this.last-this.ping);
        this.ping=null;
      }else if(msg.type==='night'){
        if(this.active&&!this.online)this.waitForWorld(ws);
        for(const request of this.acks.values())request.at=this.last;
        this.ping=null;this.waitingForMotion(false);
        this.resting=true;
        this.handlers.night?.(msg.percent);
      }else if(msg.type==='ack'){
        const answer=this.acks.get(msg.seq);
        if(answer)answer.result=msg.result;
      }else if(msg.type==='frame'||msg.type==='state'){
        if(!this.space)return;
        const received=receive(msg);
        if(!received){ws.close(4000,'New snapshot');return;}
        this.space=received;
        this.observeMotion(this.last);
        this.handlers.update(this.space);
        if(msg.type==='state'){
          if(this.resting){this.resting=false;this.handlers.night?.(null);}
          this.receipts();
        }
      }else if(msg.type==='sequence')ws.close(4000,'Refresh');
    };
    ws.onerror=()=>{};
    ws.onclose=({code,reason})=>{
      if(this.socket!==ws||this.done)return;
      clearTimeout(this.handshake);this.online=false;this.socket=null;
      if(code===4003&&reason==='Reload the game and rejoin the party.')return this.versionChanged();
      if([1008,4001,4003].includes(code)||this.retry>quickRetries){
        this.close();
        this.handlers.broken(code===4001?'You opened this traveller in another tab.':
          code===4003&&reason==='This valley has expired.'?'This valley has expired.':
          'Couldn’t reconnect. Check your connection, then choose Return to party.');
        return;
      }
      this.endRequests(true);
      // A browser does not expose the HTTP status of a failed upgrade.
      // One last attempt lets a shared network clear its one-minute limit.
      const now=performance.now();
      if(!this.retry)this.firstLoss=now;
      if(this.retry===quickRetries)this.retryAt=Math.max(this.firstLoss+61000,now+1000);
      this.handlers.lost(this.retryAt||undefined);
      if(this.done)return;
      const delay=this.retryAt?this.retryAt-now:Math.min(8000,420*2**this.retry)+Math.random()*490;
      this.retry++;
      if(!this.active)return;
      this.timer=setTimeout(()=>this.connect(),Math.ceil(delay));
    };
  }
  send(value){
    if(this.socket?.readyState!==WebSocket.OPEN)return false;
    // The frame stamp can precede the send by a whole draw. Replies
    // have no sequence number, so skip overlapping samples. Count a
    // wake request until its reply, even after the world arrives.
    if(value.type==='pulse')this.ping=++this.pulses===1&&this.online&&!this.resting?performance.now():null;
    this.socket.send(JSON.stringify(value));return true;
  }
  act(action){
    if(this.late&&this.online&&this.active&&!this.resting)return Promise.resolve({ok:false,message:'Waiting for the party. Try again in a moment.'});
    if(!this.online||!this.active)return Promise.resolve({ok:false,message:'Waiting for the party.'});
    return new Promise(resolve=>{
      this.acks.set(++this.n,{resolve,at:performance.now()});
      const packet={type:'act',seq:this.n,action};
      if(action?.kind==='rest')packet.day=this.space.day;
      if(!this.send(packet))this.endRequests();
    });
  }
  pause(value){
    const active=!value;
    if(this.done||this.active===active)return;
    this.active=active;this.online=false;
    this.input=intent();this.prediction=null;this.ping=null;this.arrived=null;this.late=false;
    clearTimeout(this.timer);clearTimeout(this.handshake);
    if(!active){
      // A connecting socket cannot send a pause. The browser may suspend
      // the page before its first message, leaving a whole empty room awake.
      const pending=this.socket;
      if(pending?.readyState===WebSocket.CONNECTING){
        this.socket=null;
        pending.close(1000,'Paused');
      }else this.send({type:'pause'});
      return;
    }
    // Paused sockets have no heartbeat. Wait for the replacement snapshot
    // before accepting movement or purchases against the old world.
    if(!this.socket)return this.connect();
    this.waitForWorld(this.socket);
    this.send({type:'pulse'});
  }
  step(input,now){
    if(!this.active||!this.online)return;
    this.input=intent(input);
    this.waitingForMotion(!this.resting&&this.arrived!=null&&now-this.arrived>=650);
    if(this.late)this.input=intent();
    const stuck=[...this.acks.values()].some(a=>now-a.at>4200);
    if(now-this.last>7200||stuck){this.socket.close(4000,'Refresh');return;}
    if(now>=this.nextPulse){this.nextPulse=now+4200;this.send({type:'pulse'});}
    const move=this.input.x||this.input.z||this.input.block||this.input.aim;
    const encoded=move?JSON.stringify(this.input):'';
    if((encoded!==this.previous&&now>=(this.nextMove||0))||(move&&now>=this.renew)){
      this.send({type:'move',input:this.input});
      this.previous=encoded;this.nextMove=now+50;this.renew=now+180;
    }
  }
  // Timing is local. Only an actual world packet resumes prediction.
  observeMotion(now){
    this.arrived=now;
    this.waitingForMotion(false);
    const p=this.space.players[this.id],q=this.prediction;
    if(q&&(q.mounted!==p.mounted||p.health<=0||distance(p,q)>Math.max(2.8,p.speed*.26)))this.prediction=null;
  }
  waitingForMotion(late){
    if(!!this.late===late)return;
    this.late=late;
    this.handlers.waiting?.(late);
  }
  // Predict only the pose. The projected world remains the source of
  // truth for movement, collisions, inventory and actions.
  local(dt,now=performance.now()){
    const w=this.space,p=w?.players[this.id];
    if(!p||!this.online||!this.active||p.health<=0||passenger(p)||busy(w,p)||p.aboard||p.swimming){
      this.prediction=null;return p;
    }
    const age=Math.max(0,(now-(this.arrived??now))/1000);
    const prior=this.prediction,input=this.input;
    const moving=input.x||input.z;
    if(!moving&&!input.block&&!input.aim&&!prior)return p;
    if(age>.275)return prior?{...p,...prior,speed:0}:p;
    // Move by the elapsed fraction of a 20 Hz tick, including the very
    // first frame. One long callback cannot run through a collision.
    const q={...p,...prior,horse:{...p.horse}};
    for(let left=Math.min(dt,.105)*HZ;left>0;left--){
      const {x,z,yaw}=q;
      moveHero(w,q,input);
      if(q.swimming||q.mounted!==p.mounted){this.prediction=null;return p;}
      if(left<1){
        q.x=x+(q.x-x)*left;q.z=z+(q.z-z)*left;
        q.yaw=yaw+deltaAngle(yaw,q.yaw)*left;
      }
    }
    // A room sends positions at 10 Hz. Pulling toward an old position on
    // every tick makes a steady walk speed up and slow down ten times a
    // second. Correct the portion outside the distance still in flight.
    const lag=Math.min(.32,.035+age+Math.min(210,this.roundTrip??90)*.001);
    const allowance=Math.max(p.speed,q.speed)*lag;
    const drift=distance(p,q);
    if(drift>allowance){
      const k=(1-allowance/drift)*(1-Math.exp(-16*dt));
      q.x+=(p.x-q.x)*k;q.z+=(p.z-q.z)*k;
    }
    if((!moving&&!input.block&&!input.aim&&!p.speed&&drift<.002)||
       depth(w,q.x,q.z)>.84||blocked(w,q.x,q.z,p.mounted?.57:.34)){
      this.prediction=null;return p;
    }
    this.prediction={x:q.x,z:q.z,yaw:q.yaw,speed:q.speed,mounted:p.mounted};
    return {...p,...this.prediction};
  }
  receipts(through){
    for(const [id,entry] of this.acks){
      // A full world confirms processing through a sequence. Only an
      // actual receipt can report success to the caller.
      if(through===undefined?!entry.result:id>through)continue;
      this.acks.delete(id);entry.resolve(entry.result||uncertain());
    }
  }
  endRequests(rejoining=false){
    // A replacement connection starts a new sequence. Keep known replies
    // separate until its world arrives. Never send the actions a second time.
    if(!rejoining)for(const {resolve} of this.held.splice(0))resolve(uncertain());
    for(const entry of this.acks.values()){
      if(rejoining&&entry.result)this.held.push(entry);
      else entry.resolve(uncertain());
    }
    this.acks.clear();
  }
  close(){
    this.done=true;this.online=false;clearTimeout(this.timer);clearTimeout(this.handshake);
    this.endRequests();
    this.socket?.close();
  }
}
