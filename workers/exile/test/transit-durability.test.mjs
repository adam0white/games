// Drive the real Valley socket handlers, store and HF snapshots. Only the
// Worker bindings, sockets and wall clock are local. Reopen SQLite on each boot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { serialize, deserialize } from 'node:v8';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addPlayer } from '../../../experiments/exile/frontier/simulation.js';
import { cartTicket } from '../../../experiments/exile/frontier/cart.js';
import { siteAt } from '../../../experiments/exile/frontier/valley.js';
import { receiver } from '../../../experiments/exile/frontier/stream.js';
import { wireVersion } from '../../../experiments/exile/frontier/protocol.js';
import { openValley } from '../../../experiments/exile/hf/host.js';
import { prime } from '../../../experiments/exile/hf/kernel.js';

const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true};
  return next(specifier,context);
}});
const { default:worker, Valley }=await import('../src/index.mjs').finally(()=>hook.deregister());

function disk(t){
  const dir=mkdtempSync(join(tmpdir(),'exile-transit-'));
  let db,commits=0;
  t.after(()=>{db?.close();rmSync(dir,{recursive:true,force:true});});
  return {
    get commits(){return commits;},
    open(){
      db?.close();
      db=new DatabaseSync(join(dir,'party.sqlite'));
      db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v BLOB NOT NULL)');
      const read=db.prepare('SELECT v FROM kv WHERE k=?');
      const put=db.prepare('INSERT OR REPLACE INTO kv VALUES (?,?)');
      const remove=db.prepare('DELETE FROM kv WHERE k=?');
      return {
        kv:{
          get(k){const row=read.get(k);return row&&deserialize(row.v);},
          put(k,v){put.run(k,serialize(v));},
          delete(k){remove.run(k);},
        },
        transactionSync(work){
          db.exec('BEGIN');
          try{work();db.exec('COMMIT');commits++;}
          catch(error){db.exec('ROLLBACK');throw error;}
        },
        setAlarm(){},
      };
    },
    failLanding(){
      // Fail the last row after the new world header has already been written.
      // This trigger belongs to this connection only. The next boot can retry.
      db.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON kv WHEN NEW.k='until' BEGIN SELECT RAISE(ABORT,'SQLITE_IOERR'); END");
    },
  };
}

function seat(storage){
  const receive=receiver();
  return {
    readyState:1,count:0,
    serializeAttachment(a){this.saved=structuredClone(a);},
    deserializeAttachment(){return structuredClone(this.saved);},
    send(raw){
      const packet=JSON.parse(raw);
      this.count++;
      if(packet.type==='ack')this.ack={...packet,commits:storage.commits};
      if(['world','state','frame'].includes(packet.type))this.view=receive(packet);
    },
  };
}

test('new party settings affect creation only, including after a change of Worker defaults',async t=>{
  const origin='https://example.invalid',api=origin+'/exile-api/';
  for(const [setting,next,hf,rules,length,format] of [
    [undefined,'2.3','5.3.1',24,12000,'alder-host/1+24-long-day'],
    ['2.3','2.2','5.2.0',undefined,12000,'alder-host/1+long-day'],
    ['2.2',undefined,undefined,undefined,6000,'alder-host/1+travellers'],
  ]){
    const storage=disk(t);
    const boot=env=>new Valley({storage:storage.open(),getWebSockets:()=>[],abort:why=>{throw Error(why);}},env);
    const env={EXILE_NEW_ROOMS:setting};
    let valley=boot(env);
    env.VALLEYS={getByName:()=>({fetch:(url,init)=>valley.fetch(new Request(url,init))})};
    const status=await (await worker.fetch(new Request(api+'status'),env)).json();
    assert.equal(status.newRoomHF,hf??'5.1.3');
    assert.equal(status.newRoomRules,rules??null);
    assert.equal(status.newRoomDayLength,length);
    // A page can choose its seed and difficulty. The Worker decides the rules.
    const post=(op,extra={})=>worker.fetch(new Request(api+op,{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify({revision:wireVersion,seed:81283,difficulty:'road',rules:99,dayLength:99,hf:'unknown',...extra}),
    }),env);
    const stale=await post('new',{revision:12});
    assert.equal(stale.status,409);
    assert.equal(stale.headers.has('Set-Cookie'),false);
    assert.equal(storage.commits,0);
    const created=await post('new');
    assert.equal(created.status,201);
    const {code}=await created.json();
    const saved=valley.kv.get('valley');
    assert.equal(saved.format,format);
    const check=()=>{
      assert.equal(valley.w.lived,1);
      assert.equal(valley.w.hf,hf);
      assert.equal(valley.w.rules,rules);
      assert.equal(valley.w.dayLength,length);
      assert.equal(valley.kv.get('valley').format,saved.format);
    };
    check();
    env.EXILE_NEW_ROOMS=next;
    valley=boot(env);
    check();
    assert.equal((await post('enter',{code})).status,200);
    assert.equal(Object.keys(valley.w.players).length,2);
    check();
  }
});

for(const lived of [false,true])test((lived?'Current':'Earlier')+' party retries a failed cart arrival without charging twice',async t=>{
  let now=1000;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(Valley.prototype,'wake',function(){this.clock??=now;});
  const storage=disk(t),rider=seat(storage),witness=seat(storage),sockets=[rider,witness];
  const boot=()=>new Valley({storage:storage.open(),getWebSockets:()=>sockets,abort:why=>{throw Error(why);}}, {});
  let v=boot();
  v.w=openValley({seed:4,difficulty:'hearth',lived});
  addPlayer(v.w,'p1').visited.push('mill');
  addPlayer(v.w,'p2');
  prime(v.w);
  v.open(rider,'p1',0,true);
  v.open(witness,'p2',0,true);
  v.save(true);

  const send=(ws,type,fields={})=>v.webSocketMessage(ws,JSON.stringify({type,...fields}));
  const step=()=>{now+=50;v.pump();};
  const arrivals=()=>v.w.events.filter(e=>e.kind==='travel'&&e.actor==='p1').map(e=>e.t);
  v=boot();
  assert.equal(!!v.w.lived,lived);
  const ticket=cartTicket(rider.view,rider.view.players.p1,'mill');
  assert.ok(ticket?.fare>0&&ticket.ticks>1);
  const coins=rider.view.players.p1.bag.coin-ticket.fare;
  const till=v.w.market.camp.coin,until=v.w.tick+ticket.ticks,before=storage.commits;
  await send(rider,'act',{seq:1,action:ticket});
  assert.ok(rider.ack?.result.ok,rider.ack?.result.message);
  assert.equal(rider.ack.commits,before+1,'the fare is durable before the acknowledgement');
  v=boot();
  assert.equal(v.w.players.p1.bag.coin,coins);
  assert.equal(v.w.market.camp.coin,till,'the stall has not earned the fare yet');
  assert.equal(v.w.players.p1.until,until);
  assert.equal(siteAt(v.w.players.p1),'camp');
  for(let i=1;i<ticket.ticks;i++)step();
  assert.equal(v.w.tick,until-1);
  assert.deepEqual(arrivals(),[]);
  assert.equal(witness.view.players.p1.motion,'cart');

  // Pausing the last seat gives us a real checkpoint one tick before arrival.
  for(const ws of sockets)await send(ws,'pause');
  v=boot();
  for(const ws of sockets)await send(ws,'pulse');
  const pending=storage.commits,held=v.w.market.camp.coin;
  const sent=sockets.map(ws=>ws.count);
  const errors=[];
  t.mock.method(console,'error',error=>errors.push(error.message));
  storage.failLanding();
  assert.throws(step,/Could not save the valley/);
  assert.equal(errors.length,1);
  assert.match(errors[0],/SQLITE_IOERR/);
  assert.equal(storage.commits,pending);
  assert.deepEqual(sockets.map(ws=>ws.count),sent,'neither seat saw an uncommitted arrival');

  v=boot();
  assert.equal(v.w.tick,until-1);
  assert.equal(v.w.players.p1.cart.id,'mill');
  assert.equal(v.w.players.p1.bag.coin,coins);
  assert.equal(v.w.market.camp.coin,held);
  assert.deepEqual(arrivals(),[]);
  step();
  assert.equal(storage.commits,pending+1);
  assert.equal(rider.view.tick,until);
  assert.equal(witness.view.tick,until);
  assert.notEqual(witness.view.players.p1.motion,'cart');
  assert.equal(siteAt(witness.view.players.p1),'mill');
  v=boot();
  assert.equal(v.w.tick,until);
  assert.equal(v.w.players.p1.cart,undefined);
  assert.equal(siteAt(v.w.players.p1),'mill');
  assert.equal(v.w.players.p1.bag.coin,coins);
  assert.equal(v.w.market.camp.coin,held+ticket.fare);
  assert.deepEqual(arrivals(),[until]);
  step();
  assert.deepEqual(arrivals(),[until]);
  assert.equal(storage.commits,pending+1,'a reboot after the retry cannot settle the fare again');
  assert.ok(now<20_000,'a periodic save must not mask a missing arrival commit');
});

test('a fall on the road and the later trip home each settle one fare before players see it',async t=>{
  let now=1000;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(Valley.prototype,'wake',function(){this.clock??=now;});
  const storage=disk(t),rider=seat(storage),witness=seat(storage);
  const boot=()=>new Valley({storage:storage.open(),getWebSockets:()=>[rider,witness],abort:why=>{throw Error(why);}}, {});
  let v=boot();
  v.w=openValley({seed:258,difficulty:'road',lived:true});
  const p=addPlayer(v.w,'p1');
  p.visited.push('mill');
  p.bag.coin=100;
  p.health=1;p.hunger=0;
  addPlayer(v.w,'p2');
  prime(v.w);
  v.open(rider,'p1',0,true);
  v.open(witness,'p2',0,true);
  v.save(true);
  const play=async(seq,action)=>{
    await v.webSocketMessage(rider,JSON.stringify({type:'act',seq,action}));
    assert.ok(rider.ack?.result.ok,rider.ack?.result.message);
  };
  const advance=n=>{for(let i=0;i<n;i++){now+=50;v.pump();}};
  const till=v.w.market.camp.coin;
  await play(1,cartTicket(rider.view,rider.view.players.p1,'mill'));
  const departure=storage.commits;
  advance(20);
  assert.equal(witness.view.players.p1.health,0);
  assert.equal(rider.view.players.p1.bag.coin,99);
  assert.equal(storage.commits,departure+1,'the fall settles the unfinished journey');
  v=boot();
  assert.equal(v.w.tick,20);
  assert.equal(v.w.market.camp.coin,till+1);
  await play(2,{kind:'rise',since:rider.view.players.p1.since});
  const called=storage.commits;
  v=boot();
  advance(19);
  assert.equal(v.w.players.p1.health,0);
  assert.equal(v.w.players.p1.bag.coin,99);
  assert.equal(storage.commits,called);
  advance(1);
  assert.equal(storage.commits,called+1);
  assert.equal(witness.view.players.p1.health,63);
  assert.equal(rider.view.players.p1.bag.coin,94);
  v=boot();
  assert.equal(v.w.tick,40);
  assert.equal(v.w.players.p1.bag.coin,94);
  assert.equal(v.w.market.camp.coin,till+6);
  assert.equal(siteAt(v.w.players.p1),'camp');
  assert.equal(v.w.events.filter(e=>e.actor==='p1'&&e.kind==='recover').length,1);
});
