// Exercise an actual Worker and two independent WebSockets. No test routes or
// state overrides. The same check can run after a staged deployment.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { newLabel } from '../../experiments/exile/frontier/routing.js';
import { receiver } from '../../experiments/exile/frontier/stream.js';
import { ROOM_PATTERN, wireVersion } from '../../experiments/exile/frontier/protocol.js';
import { context } from '../../experiments/exile/frontier/life.js';
import { pathToQuay } from './path-to-quay.mjs';
import { distance, siteAt } from '../../experiments/exile/frontier/valley.js';
import { dockAt } from '../../experiments/exile/frontier/navigation.js';
import { HZ } from '../../experiments/exile/frontier/mechanics.js';
import { dialogue } from '../../experiments/exile/frontier/story/index.js';

export async function checkRooms(url,{restart,sail=false,party=false,roadNights=0}={}){
  const origin=new URL(url).origin;
  const api=origin+'/exile-api/';
  const clients=[];
  async function request(op,body,cookie){
    const response=await fetch(api+op,{method:'POST',body:JSON.stringify({revision:wireVersion,...body}),
      headers:{Origin:origin,'Content-Type':'application/json',...cookie?{Cookie:cookie}:{}},signal:AbortSignal.timeout(12000)});
    const data=await response.json();
    assert.ok(response.ok,'Room '+op+' returned '+response.status+' '+(data.error??''));
    assert.equal(data.revision,wireVersion);
    const set=response.headers.get('Set-Cookie');
    if(set)assert.ok(set.includes('HttpOnly')&&set.includes('SameSite=Strict')&&set.includes('Path=/exile-api/'));
    assert.ok(!response.headers.has('X-Valley-Seat')&&!('token' in data));
    assert.match(data.selector,/^valley-[A-Z0-9]{12}$/);
    return {id:data.id,code:data.code,selector:data.selector,cookie:set?.split(';')[0]||cookie};
  }
  const interval=35,usual=240;
  async function until(fn,why,steps=usual){
    for(let n=0;n<steps;n++){
      if(fn())return;
      await delay(interval);
    }
    throw Error('No '+why);
  }
  async function ride(all){
    const walked=c=>c.self.training.skills.trail?.minutes??0;
    const start=performance.now(),initial=all.map(c=>({x:c.self.x,z:c.self.z,tick:c.w.tick,bytes:c.bytes,minutes:walked(c)}));
    for(const c of all){c.dist=0;c.intervals=[];c.lastFrame=start;}
    // Each traveller follows a different loop around camp. All stay within
    // a shelter so the party can vote immediately afterwards.
    const beats=160;
    for(let n=0;n<beats;n++){
      for(const [i,c] of all.entries()){
        const angle=(n%32)*Math.PI/16+i;
        c.send({type:'move',input:{x:Math.sin(angle),z:Math.cos(angle),yaw:angle}});
        c.dist=Math.max(c.dist,Math.hypot(c.self.x-initial[i].x,c.self.z-initial[i].z));
      }
      await delay(Math.max(5,start+50*(n+1)-performance.now()));
    }
    const end=performance.now(),elapsed=end-start;
    const intervals=all.flatMap(c=>c.intervals).sort((a,b)=>a-b);
    const p=n=>Math.round(intervals[Math.floor((intervals.length-1)*n)]);
    const kb=all.map((c,i)=>(c.bytes-initial[i].bytes)/elapsed);
    console.log('Road sample',Math.round(elapsed)+' ms',p(.5)+' / '+p(.95)+' / '+p(1)+' ms frame intervals',
      Math.max(...kb).toFixed(1)+' kB/s highest seat',all[0].w.tick-initial[0].tick,'ticks');
    for(const [i,c] of all.entries()){
      assert.ok(!c.error&&c.self.online&&c.dist>1&&c.intervals.length>=52,'active stream for every seat');
      assert.ok(c.w.tick-initial[i].tick>=beats*.8,'room clock remains near real time');
      c.send({type:'move',input:{}});
    }
    await delay(350);
    // The movement sample lasts eight seconds. A half-hour practice window
    // can take 12.5 seconds. A prior trip's credit cannot pay for this walk.
    await until(()=>all.every((c,i)=>walked(c)>initial[i].minutes),
      'new walking practice for every traveller before the vote',450);
  }
  async function night(all,buyer){
    const lead=all[0],total=roadNights||1,cast=roadNights?13:7;
    for(const {w,id} of all){
      assert.equal(w.version,10);
      assert.equal(w.lived,1);
      assert.deepEqual(Object.keys(w.players).filter(k=>w.players[k].training),[id]);
      assert.equal(Object.keys(w.postTraffic).length,8);
      assert.equal(Object.keys(w.ensemble).length,cast);
      assert.equal(w.carriers.length,6);
      assert.doesNotMatch(JSON.stringify(w),/alder-people|alder-ensemble|alder-traveller|practicedMs|run-copy|"requests"|"digest"/);
    }
    if(roadNights)await ride(all);
    const elapsed=[];
    for(let day=1;day<=total;day++){
      for(const c of all){c.nights=[];c.days=[];}
      const dawn=lead.w.dayLength*day;
      const rest={kind:'rest'};
      for(const c of all.slice(1))assert.ok((await c.act(rest)).ok);
      await until(()=>all.every(c=>Object.values(c.w.players).filter(p=>p.sleepUntil>c.w.tick).length===5),'all rest votes');
      const start=Date.now(),from=lead.w.tick;
      const completed=lead.act(rest);
      await until(()=>all.every(c=>c.nights.length),'shared night progress');
      // A state request during the yield must not expose an uncommitted dawn.
      buyer.send({type:'sync'});
      // A tab hides and returns while the same night is pending. Its
      // wake pulse must follow its pause. No reconnect should be needed.
      const visitor=all.at(-1),snapshots=visitor.worlds;
      visitor.send({type:'pause'});
      visitor.send({type:'pulse'});
      assert.ok((await completed).ok);
      await until(()=>visitor.worlds>snapshots&&visitor.self.online,'the returning seat after a night');
      await until(()=>all.every(c=>c.w.day===day+1),'one completed dawn for all travellers');
      elapsed.push(Date.now()-start);
      if(day%16===0)console.log('Reached day',day+1,'after',day,'night votes per seat. Last night',elapsed.at(-1),'ms.');
      for(const c of all){
        assert.ok(c.days.every(([d,t])=>d===day?t<=from+20:d===day+1&&t>=dawn),'an unfinished night was published');
        assert.ok(c.nights.every((n,i)=>n>=0&&n<100&&(!i||n>=c.nights[i-1])));
        assert.equal(c.self.sleepUntil,0);
        assert.equal(c.self.bag.coin,c===lead?22:c===buyer?8:15);
        assert.ok(Object.values(c.w.ensemble).every(q=>!('body' in q)&&!('h' in q)));
      }
    }
    const inventory=c=>({bag:c.self.bag,gear:c.self.gear,opening:c.self.story.opening,skills:c.self.training.skills});
    const packs=new Map(all.map(c=>[c.id,structuredClone(inventory(c))]));
    for(const c of all)c.send({type:'pause'});
    const when=lead.w.tick;
    await delay(1200);
    lead.send({type:'pulse'});
    await until(()=>lead.w.tick>when,'first returning player');
    assert.ok(lead.w.tick-when<10,'empty valley advanced in real time');
    lead.send({type:'pause'});
    await delay(420);
    const before=lead.w.tick;
    await restart();
    const start=performance.now();
    const again=await session(lead.guest);
    const cold=performance.now()-start;
    assert.equal(again.w.day,total+1);
    assert.ok(again.w.tick>=before&&again.w.tick-before<10,'restart must resume the frozen day');
    assert.equal(again.self.bag.coin,22);
    assert.equal(again.w.carriers.length,6);
    assert.equal(Object.keys(again.w.ensemble).length,cast);
    assert.equal(Object.values(again.w.players).filter(p=>p.online).length,1);
    const joined=await session(buyer.guest);
    assert.equal(joined.self.bag.coin,8);
    await until(()=>again.w.players[joined.id].online,'companions reunited after a full night');
    for(const c of [again,joined])assert.deepEqual(inventory(c),packs.get(c.id),'settled inventory after a cold restart');
    if(total>=16){
      const others=await Promise.all(all.filter(c=>c!==lead&&c!==buyer).map(c=>session(c.guest)));
      const returned=[again,joined,...others];
      await until(()=>returned.every(c=>Object.values(c.w.players).filter(p=>p.online).length===6),'six seats back after a year');
      for(const c of returned){
        assert.equal(c.w.day,total+1);
        assert.deepEqual(inventory(c),packs.get(c.id),'a year-old household was restored to its owner');
        assert.equal(Object.values(c.w.players).filter(q=>q.bag).length,1,'only the returning traveller can inspect the pack');
      }
      console.log('Cold restart after',total,'days. First world',Math.round(cold),'ms. Six seats',Math.round(performance.now()-start),'ms.');
      await ride(returned);
      for(const c of others)c.socket.close();
    }
    console.log('PASS '+(14+cast)+' live HF residents · 6 votes · '+elapsed.join(', ')+' ms to dawn · frozen return · unclean restart');
    return [again,joined];
  }
  async function session(guest){
    const socket=new WebSocket(api.replace(/^http/,'ws')+'play',{protocols:[await newLabel(guest.selector)],headers:{Origin:origin,Cookie:guest.cookie}});
    const c={socket,guest,acks:{},seq:0,id:guest.id,nights:[],days:[],worlds:0};
    clients.push(c);
    const receive=receiver();
    socket.onmessage=event=>{
      c.bytes=(c.bytes||0)+Buffer.byteLength(event.data);
      const msg=JSON.parse(event.data);
      if(c.intervals&&['frame','state'].includes(msg.type)){
        const now=performance.now();
        c.intervals.push(now-c.lastFrame);c.lastFrame=now;
      }
      if(msg.type==='world'||msg.type==='state'){
        if(msg.type==='world')c.worlds++;
        if(msg.type==='state'&&msg.world)c.full=(c.full||0)+1;
        c.w=receive(msg);assert.ok(c.w,'continuous state stream');c.self=c.w.players[c.id];c.states=(c.states||0)+1;
        c.days.push([c.w.day,c.w.tick]);
      }else if(msg.type==='frame'){
        assert.equal(receive(msg),c.w);c.frames=(c.frames||0)+1;
      }else if(msg.type==='night')c.nights.push(msg.percent);
      else if(msg.type==='ack')c.acks[msg.seq]=msg.result;
      else if(msg.type==='sequence')c.expected=msg.seq;
    };
    socket.onerror=()=>{c.error=true;};
    socket.onclose=e=>{c.closed=e.code;};
    c.send=value=>socket.send(JSON.stringify(value));
    c.act=async action=>{
      const seq=++c.seq;c.send({type:'act',seq,action});
      await until(()=>c.acks[seq],'acknowledgement for '+action.kind,action.kind==='rest'?1080:240);
      return c.acks[seq];
    };
    await until(()=>c.w||c.error,'first state');
    assert.ok(!c.error&&c.self?.online,'Room socket did not reach the world for '+c.id+
      ' (socket '+socket.readyState+', received '+(c.states||0)+' states, close '+(c.closed??'pending')+')');
    return c;
  }
  try{
    const leader=await request('new',{seed:8314,difficulty:'road',look:{name:2}});
    assert.ok(ROOM_PATTERN.test(leader.code));
    let a=await session(leader);
    const member=await request('enter',{code:leader.code,look:{name:4}});
    assert.equal(member.id,'p2');assert.notEqual(leader.id,member.id);
    let b=await session(member);
    await until(()=>a.w.players[b.id]?.online,'companion arriving');
    assert.ok(!Object.hasOwn(a.w.players[b.id],'bag'));
    assert.equal(a.w.lived,1);
    assert.equal(a.self.training.generation,a.self.story.generation);
    assert.equal(b.w.players[a.id].training,undefined);
    assert.ok(!Object.hasOwn(b.w.players[a.id].story,'history'));
    const full=b.full||0;
    b.send({type:'sync'});
    await until(()=>b.full>full,'complete replacement snapshot');
    const p=a.self,grain=p.bag.grain;
    const option=dialogue(p.story,'mara',context(a.w,p)).choices.find(c=>c.key==='grain');
    const action={kind:'choice',npc:'mara',choice:option.id};
    if(restart&&new URL(origin).hostname==='127.0.0.1'){
      // This branch only runs inside the local SQLite restart fixture.
      // The same sockets must continue into the conversation and sale below.
      const tick=b.w.tick,other={...b.self.bag};
      const rejected=await a.act({...action,npc:'missing-post'});
      assert.equal(rejected.ok,false);
      assert.equal(rejected.message,'Choose a speaker.');
      await until(()=>b.w.tick>tick,'other player still receives updates');
      assert.equal(a.self.bag.grain,grain);
      assert.equal(a.self.story.opening,null);
      assert.deepEqual(b.self.bag,other);
      assert.equal(b.self.story.opening,null);
    }
    assert.equal((await a.act(action)).ok,true);
    await until(()=>a.self.bag.grain===grain+4,'opening reward');
    assert.equal((await a.act(action)).ok,false);
    assert.equal(b.self.story.opening,null);
    const previous=b.self.bag.wood,coin=b.self.bag.coin;
    assert.equal((await a.act({kind:'post',key:'wood',want:'coin',count:1,amount:2})).ok,true);
    await until(()=>b.w.offers.length===1,'escrow post');
    const offer={kind:'accept',id:b.w.offers[0].id};
    assert.equal((await b.act(offer)).ok,true);
    b.send({type:'act',seq:b.seq,action:offer});
    await until(()=>b.expected===b.seq&&b.self.bag.wood===previous+1&&a.self.bag.coin===17,'one atomic settlement');
    assert.equal(b.self.bag.coin,coin-2);
    if(restart){
      // No graceful pause or close. The acceptance receipt crossed the socket.
      // Restart from the same SQLite files and check both sides before any move.
      await restart();
      a=await session(leader);b=await session(member);
      assert.equal(a.self.bag.coin,17);
      assert.equal(a.self.bag.grain,grain+4);
      assert.equal(a.self.story.opening,'grain');
      assert.equal(b.self.bag.wood,previous+1);
      assert.equal(b.self.bag.coin,coin-2);
      assert.equal(b.w.offers.length,0);
      assert.equal((await b.act(offer)).ok,false);
      assert.equal((await a.act(action)).ok,false);

      // No further commands or orderly disconnect after the builder finishes.
      // A second traveller sees the work before the 20-second checkpoint.
      const stone=a.self.bag.stone;
      const result=await a.act({kind:'build',id:'house',rank:0,material:'stone',amount:2});
      assert.ok(result.ok,result.message);
      await until(()=>b.w.sites?.house?.done.stone===2,'fitted footings');
      await restart();
      a=await session(leader);b=await session(member);
      assert.equal(b.w.sites?.house?.done.stone,2,'fitted materials must survive a restart');
      assert.equal(a.self.bag.stone,stone-2);
      assert.equal(a.self.work,null);
    }
    // The prior vote covered the baker's pack before the new work.
    const rest={kind:'rest'},day=b.w.day,barley=b.self.bag.grain;
    assert.ok((await b.act(rest)).ok);
    await until(()=>a.w.players[b.id].sleepUntil>a.w.tick,'baker ready for bed');
    const baked=await b.act({kind:'craft',id:'bread'});
    assert.ok(baked.ok,baked.message);
    assert.equal(baked.restWithdrawn,'Rest request withdrawn.');
    await until(()=>b.self.bag.grain===barley-2&&!b.self.sleepUntil&&!a.w.players[b.id].sleepUntil,'new work withdraws the vote');
    assert.equal(a.w.players[b.id].practiceWaiting,undefined);
    assert.doesNotMatch(JSON.stringify(a.w),/Rest request withdrawn/);
    assert.ok((await a.act(rest)).ok);
    await until(()=>b.w.players[a.id].sleepUntil>b.w.tick,'only one vote after baking');
    assert.equal(b.w.day,day);
    assert.ok((await a.act({...rest,cancel:true})).ok);
    await until(()=>b.self.training.skills.bench?.minutes>0,'new craft practice settles before dawn',450);
    console.log('PASS private practice notice · new work withdraws only the baker’s rest vote');
    const start=b.self.x;
    b.send({type:'move',input:{x:1,z:0,yaw:1.57}});
    await until(()=>b.self.x>start+.3&&a.w.players[b.id].x>start+.25,'remote motion');
    b.send({type:'move',input:{x:0,z:0,yaw:1.57}});
    await until(()=>b.frames>0,'compact motion');
    assert.ok(!('stamina' in a.w.players[b.id])&&!('counterUntil' in b.w.players[a.id]));
    b.send({type:'pause'});
    await until(()=>!a.w.players[b.id].online,'a paused companion');
    b.send({type:'pulse'});await until(()=>a.w.players[b.id].online,'resuming');
    b.socket.close();a.socket.close();
    await until(()=>b.socket.readyState===3&&a.socket.readyState===3,'clean disconnect');
    const again=await request('resume',{},leader.cookie);
    assert.ok(again.code===leader.code&&again.id===leader.id);
    const returned=await session(again);
    assert.equal(returned.self.bag.grain,grain+4);assert.equal(returned.self.bag.coin,17);
    assert.equal(returned.self.story.opening,'grain');assert.equal(returned.w.offers.length,0);
    assert.equal(returned.w.players[member.id].online,false);
    const second=await request('new',{seed:138,difficulty:roadNights?'road':'hearth'},again.cookie);
    assert.notEqual(second.selector,again.selector);
    returned.socket.close();
    await until(()=>returned.socket.readyState===3,'closing first valley');
    const first=await session({...again,cookie:second.cookie});
    assert.equal(first.w.seed,8314,'Opening a second valley must not retarget the first tab.');
    assert.equal(first.self.story.opening,'grain');
    const original=await request('enter',{code:leader.code},second.cookie);
    assert.equal(original.id,leader.id,'A returning traveller uses the original seat.');
    assert.equal(original.selector,again.selector);
    const next=await session({...second,cookie:original.cookie});
    assert.equal(next.w.seed,138);
    assert.equal(next.self.story.opening,null);
    let crew;
    if(party){
      assert.ok(origin.startsWith('http://127.0.0.1:'),'The capacity probe uses local test storage only.');
      const codes=Array.from({length:5},(_,i)=>({code:second.code,look:{name:6+i}}));
      const group=await Promise.all(codes.map(fields=>request('enter',fields)));
      const all=[next,...await Promise.all(group.map(session))];
      assert.equal(new Set(all.map(q=>q.id)).size,6);
      await until(()=>all.every(c=>Object.values(c.w.players).filter(p=>p.online).length===6),'all six visible');
      const overflow=await fetch(api+'enter',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
        body:JSON.stringify({code:second.code,revision:wireVersion})});
      assert.equal(overflow.status,409);
      assert.ok(!overflow.headers.has('Set-Cookie'));
      await overflow.body.cancel();
      const lot=next.self.gear.find(g=>g.type==='bow');
      assert.equal((await next.act({kind:'list',id:lot.id,amount:7})).ok,true);
      await until(()=>all.every(c=>c.w.offers.length===1),'equipment consignment');
      const id=next.w.offers[0].id,bidders=all.slice(1);
      const answers=await Promise.all(bidders.map(c=>c.act({kind:'accept',id})));
      assert.equal(answers.filter(r=>r.ok).length,1,'A single buyer settles the invoice.');
      await until(()=>all.every(c=>c.w.offers.length===0),'sale across the room');
      assert.equal(all.filter(c=>c.self.gear.some(g=>g.id===lot.id)).length,1);
      assert.equal(all.reduce((n,c)=>n+c.self.bag.coin,0),6*15);
      const buyer=bidders[answers.findIndex(r=>r.ok)];
      assert.equal(buyer.self.bag.coin,8);assert.equal(next.self.bag.coin,22);
      assert.ok(!next.w.players[buyer.id].gear.some(g=>g.id===lot.id),'No public access to a purchased, unworn piece.');
      if(restart){
        first.socket.close();
        crew=await night(all,buyer);
      }
      for(const b of bidders)b.socket.close();
      console.log('PASS six simultaneous sessions · capacity · five buyers · one receipt · conserved crowns');
    }
    if(sail){
      if(!crew){
        first.socket.close();
        crew=[next,await session(await request('enter',{code:second.code},member.cookie))];
      }
      await cruise(...crew);
    }
    console.log('PASS two travellers · private journal · stale choice refused · escrow exactly once · motion · pause · rejoin with saved progress · distinct valleys');
  }finally{
    for(const c of clients)if(c.socket.readyState<2)c.socket.close();
  }

  // Optional slower acceptance path. The route planner sees the same map as the
  // browser. It steers using small directions and actual position updates.
  async function hike(c){
    const path=pathToQuay(c.w,c.self);
    let tick=c.w.tick,seen=Date.now();
    for(let n=0;n<1000;n++){
      assert.equal(c.socket.readyState,1,'Lost the room while walking to Long Quay at tick '+c.w.tick+' (close '+c.closed+')');
      if(c.w.tick!==tick){tick=c.w.tick;seen=Date.now();}
      assert.ok(Date.now()-seen<5000,'Lost the world clock while walking to Long Quay');
      const p=c.self;
      if(siteAt(p)==='harbour'&&!p.swimming){
        c.send({type:'move',input:{}});
        return;
      }
      while(path.length>1&&distance(p,path[0])<1.15)path.shift();
      const q=path[0],r=distance(p,q);
      const scale=1/Math.max(1.6,r);
      c.send({type:'move',input:{x:(q.x-p.x)*scale,z:(q.z-p.z)*scale,sprint:r>1.3}});
      await delay(77);
    }
    throw Error('Walk stalled at '+c.self.x.toFixed(2)+', '+c.self.z.toFixed(2)+' toward '+path[0].x.toFixed(1)+', '+path[0].z.toFixed(1)+' on tick '+c.w.tick);
  }
  async function cruise(a,b){
    const host=a.guest;
    const since=Date.now();
    const act=async(c,kind,id,fields={})=>{
      const r=await c.act({kind,...(id?{id}:{}),...fields});
      assert.ok(r.ok,kind+' '+r.message);
    };
    // Network frames can skip ticks. Read the exact landing from the
    // traveller's own receipt, with one crossing added to the usual wait.
    async function cross(c,kind){
      const tow=kind==='tow',mode=tow?'tow':'ferry',start=c.w.tick;
      assert([6000,12000].includes(c.w.dayLength));
      const ticks=c.w.dayLength/48;
      await act(c,kind,tow?'roads':null,{ticks});
      let due;
      await until(()=>{
        const p=c.self;
        if(due===undefined){
          if(p.motion!==mode)return false;
          assert.ok(p.since>=start&&p.since<=c.w.tick);
          assert.equal(p.until-p.since,ticks);
          due=p.until;
        }
        if(c.w.tick<due){
          assert.equal(p.motion,mode);
          assert.ok(tow?p.aboard===p.id:siteAt(p)==='harbour');
          return false;
        }
        return p.motion!==mode&&!p.aboard&&dockAt(p)?.id==='roads'&&
          c.w.events.some(e=>e.kind==='travel'&&e.actor===p.id&&e.t===due);
      },mode+' landing for '+c.id,usual+Math.ceil(1000*ticks/HZ/interval));
    }
    await Promise.all([hike(a),hike(b)]);
    await Promise.all([cross(a,'passage'),cross(b,'passage')]);
    await act(a,'sail','roads');
    await until(()=>b.w.ships[a.id],'other skipper visible');
    await act(b,'join',a.id);
    await until(()=>a.w.players[b.id].aboard===a.id,'shared boat');
    const start={x:a.self.x,z:a.self.z};
    for(let n=0;n<26;n++){
      for(const c of [a,b])c.send({type:'move',input:{z:-1}});
      await delay(125);
    }
    for(const c of [a,b])c.send({type:'move',input:{}});
    await act(a,'hold');await act(a,'offerHelm',b.id);
    await until(()=>b.w.ships[a.id]?.offer===b.id,'offer reaching the crew');
    await act(b,'helm',a.id);
    await until(()=>a.self.aboard===b.id&&b.self.aboard===b.id,'helm transfer');
    assert.ok(distance(a.self,start)>11);
    assert.ok(distance(a.self,b.self)<.01);
    const bytes=a.bytes;
    if(restart){
      const guest=b.guest;
      // Kill the authority with both people at sea, after the transfer receipt.
      // Rejoin the passenger first. Nobody stays aboard a missing skipper.
      await restart();
      a=await session(host);
      assert.equal(a.self.aboard,a.id);assert.equal(a.w.ships[a.id].still,true);
      assert.ok(!a.w.players[guest.id].online);
      b=await session(guest);
      assert.equal(b.self.aboard,b.id);
      await act(a,'join',b.id);
      await until(()=>b.w.players[a.id].aboard===b.id,'reuniting after restart');
    }
    b.socket.close();
    await until(()=>a.self.aboard===a.id&&!a.w.players[b.id].online,'automatic succession');
    const back=await session(b.guest);
    await until(()=>back.self.aboard===b.id&&a.w.players[b.id].online,'returning to a separate vessel');
    await act(back,'join',a.id);
    await until(()=>a.w.players[b.id].aboard===a.id,'boarding again');
    await Promise.all([cross(back,'tow'),cross(a,'tow')]);
    await until(()=>!Object.keys(a.w.ships).length,'clearing the vessel');
    assert.ok(!('straits' in a.w.players[b.id]));
    const elapsed=(Date.now()-since)/1000;
    console.log('PASS public controls · two arrivals · crew · helm transfer · recovery · rejoin · tow',
      Math.round(elapsed)+'s',Math.round((a.bytes+(restart?bytes:0))/elapsed/1024)+' KiB/s per client');
  }
}

if(import.meta.main){
  const url=process.argv.slice(2).find(x=>!x.startsWith('--'))||'http://127.0.0.1:8796';
  await checkRooms(url,{sail:process.argv.includes('--sail')});
}
