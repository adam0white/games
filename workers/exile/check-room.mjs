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
import { atSea } from '../../experiments/exile/frontier/tidewater.js';
import { dialogue } from '../../experiments/exile/frontier/story/index.js';

export async function checkRooms(url,{restart,sail=false,party=false}={}){
  const origin=new URL(url).origin;
  const api=origin+'/exile-api/';
  const clients=[];
  async function request(op,body,cookie){
    const response=await fetch(api+op,{method:'POST',body:JSON.stringify({revision:wireVersion,...body}),
      headers:{Origin:origin,'Content-Type':'application/json',...cookie?{Cookie:cookie}:{}},signal:AbortSignal.timeout(12000)});
    const data=await response.json();
    assert.ok(response.ok,'Room '+op+' returned '+response.status+' '+(data.error??''));
    const set=response.headers.get('Set-Cookie');
    if(set)assert.ok(set.includes('HttpOnly')&&set.includes('SameSite=Strict')&&set.includes('Path=/exile-api/'));
    assert.ok(!response.headers.has('X-Valley-Seat')&&!('token' in data));
    assert.match(data.selector,/^valley-[A-Z0-9]{12}$/);
    return {id:data.id,code:data.code,selector:data.selector,cookie:set?.split(';')[0]||cookie};
  }
  async function until(fn,why){
    for(let n=0;n<240;n++){
      if(fn())return;
      await delay(35);
    }
    throw Error('No '+why);
  }
  async function session(guest){
    const socket=new WebSocket(api.replace(/^http/,'ws')+'play',{protocols:[await newLabel(guest.selector)],headers:{Origin:origin,Cookie:guest.cookie}});
    const c={socket,guest,acks:{},seq:0,id:guest.id};
    clients.push(c);
    const receive=receiver();
    socket.onmessage=event=>{
      c.bytes=(c.bytes||0)+Buffer.byteLength(event.data);
      const msg=JSON.parse(event.data);
      if(msg.type==='world'||msg.type==='state'){
        if(msg.type==='state'&&msg.world)c.full=(c.full||0)+1;
        c.w=receive(msg);assert.ok(c.w,'continuous state stream');c.self=c.w.players[c.id];c.states=(c.states||0)+1;
      }else if(msg.type==='frame'){
        assert.equal(receive(msg),c.w);c.frames=(c.frames||0)+1;
      }else if(msg.type==='ack')c.acks[msg.seq]=msg.result;
      else if(msg.type==='sequence')c.expected=msg.seq;
    };
    socket.onerror=()=>{c.error=true;};
    c.send=value=>socket.send(JSON.stringify(value));
    c.act=async action=>{
      const seq=++c.seq;c.send({type:'act',seq,action});
      await until(()=>c.acks[seq],'acknowledgement for '+action.kind);
      return c.acks[seq];
    };
    await until(()=>c.w||c.error,'first state');
    assert.ok(!c.error&&c.self?.online,'Room socket did not reach the world');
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
    assert.ok(!Object.hasOwn(b.w.players[a.id].story,'history'));
    const full=b.full||0;
    b.send({type:'sync'});
    await until(()=>b.full>full,'complete replacement snapshot');
    const p=a.self,grain=p.bag.grain;
    const option=dialogue(p.story,'mara',context(a.w,p)).choices.find(c=>c.key==='grain');
    const action={kind:'choice',npc:'mara',choice:option.id};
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
    }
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
    const second=await request('new',{seed:138,difficulty:'hearth'},again.cookie);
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
      for(const b of bidders)b.socket.close();
      console.log('PASS six simultaneous sessions · capacity · five buyers · one receipt · conserved crowns');
    }
    if(sail){
      first.socket.close();
      await cruise(next,second,member);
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
      assert.equal(c.socket.readyState,1,'Lost the room while walking to Long Quay');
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
  async function cruise(a,host,guest){
    let b=await session(await request('enter',{code:host.code},guest.cookie));
    const since=Date.now();
    const act=async(c,kind,id,fields={})=>{
      const r=await c.act(id?{kind,id,...fields}:{kind});
      assert.ok(r.ok,kind+' '+r.message);
    };
    await Promise.all([hike(a),hike(b)]);
    await Promise.all([act(a,'passage'),act(b,'passage')]);
    await until(()=>atSea(a.self.x)&&atSea(b.self.x),'both on the pier');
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
    await act(back,'tow','roads');await act(a,'tow','roads');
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
