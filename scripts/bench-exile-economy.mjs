// Acceptance and sampling plan in experiments/exile/TRADE.md.
// Run with node lab/scripts/suite-lock.ts -- node scripts/bench-exile-economy.mjs
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createWorld, addPlayer, command, restore } from '../experiments/exile/frontier/simulation.js';
import { response, lotQuote } from '../experiments/exile/frontier/economy.js';
import { nearby } from '../experiments/exile/frontier/life.js';

const days=90;
const modes=['hearth','road','winter'];
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const party=['p1','p2','p3','p4','p5','p6'];
const count=()=>({work:0,rest:0,seek:0,pickups:0,agreements:0,directBefore:0,helps:0,immediate:0,asked:0,gifts:0});
function run(seed,difficulty,index){
  let w=createWorld({seed,difficulty});
  for(const id of party)addPlayer(w,id);
  const cast=Object.keys(w.residents);
  assert.equal(cast.length,8);
  const c=count(),digests=[];
  const distinct=new Set();
  for(let day=1;day<=days;day++){
    for(const id of party)assert(command(w,id,{kind:'rest'}).ok);
    assert.equal(w.day,day+1);assert.equal(w.dayTime,0);assert.equal(w.tick,day*w.dayLength);
    for(const [j,id] of cast.entries()){
      const r=w.residents[id],reader=party[(index+j+day)%party.length];
      const q=response(w,w.players[reader],id);
      if(r.task==='rest'||r.task==='seek')c[r.task]++;
      else{
        assert(r.contribution>0);
        c.work++;
        distinct.add(id);
      }
      if(r.pickup)c.pickups++;
      if(q.agrees)c.agreements++;
    }
    const id=party[(index+day)%4],p=w.players[id];
    if(nearby(w,p,'mara')){
      const method=p.bag.grain>0&&day%2===1?'help':'ask';
      if(response(w,p,'mara').agrees)c.directBefore++;
      const before=p.bag.wood;
      const reply=command(w,id,{kind:'help',npc:'mara',method});
      if(method==='help'){
        assert(reply.ok);c.helps++;
        if(response(w,p,'mara').agrees)c.immediate++;
      }else{
        c.asked++;
        const received=p.bag.wood>before;
        assert.equal(w.residents.mara.grants.includes(id),received);
        if(received)c.gifts++;
      }
    }
    const saved=JSON.stringify(w);
    w=restore(saved);
    assert.equal(JSON.stringify(w),saved);
    digests.push(hash(w));
  }
  assert.equal(c.work+c.rest+c.seek,days*cast.length);
  const sales=w.carriers.reduce((n,q)=>n+q.sales,0);
  const productive=c.work/(days*cast.length);
  return {seed,difficulty,...c,workers:distinct.size,sales,hash:hash(digests),
    pass:productive>=.25&&productive<=.95&&c.pickups>0&&sales>0};
}
const study=[87201,3,11].map((seed,i)=>run(seed,modes[i],i));
const holdout=[20261227,20261228,20261229].flatMap((seed,i)=>modes.map(mode=>run(seed,mode,i)));
function yard(seed,difficulty,give){
  let w=createWorld({seed,difficulty});
  const players=party.slice(0,2);
  for(const id of players)addPlayer(w,id);
  const act=(id,a)=>{
    const result=command(w,id,a);
    assert.ok(result.ok,result.message);
  };
  const id=players[0];
  let accepted=0,logs=0,paid=0,absent=0;
  for(let day=1;day<=10;day++){
    const p=w.players[id];
    assert.equal(w.day,day);
    if(day<3&&give){
      if(!p.bag.grain){
        const q=lotQuote(w,p,'camp','grain','buy',1);
        act(id,q);paid+=q.price;
      }
      act(id,{kind:'help',npc:'mara',method:'help'});
    }
    if(day>=3){
      if(!nearby(w,p,'mara'))absent++;
      else{
        const wood=p.bag.wood,stall=w.market.camp.wood;
        const result=command(w,id,{kind:'help',npc:'mara',method:'ask'});
        if(stall)assert.ok(result.ok,result.message);
        const received=p.bag.wood-wood;
        assert.equal(stall-w.market.camp.wood,received);
        if(received)assert(w.market.camp.wood>=(w.season==='winter'?4:3));
        accepted+=Number(received>0);logs+=received;
      }
    }
    for(const traveller of players)act(traveller,{kind:'rest'});
    const saved=JSON.stringify(w);
    w=restore(saved);assert.equal(JSON.stringify(w),saved);
  }
  return {accepted,logs,absent,paid,refused:8-accepted-absent};
}
const compare=seeds=>seeds.flatMap(seed=>modes.map(difficulty=>({
  seed,difficulty,kept:yard(seed,difficulty,false),gave:yard(seed,difficulty,true)
})));
const pairs=compare([271828,314159,161803]);
const reference='e26d24ee387fd476a3ca9b9e7e5f9f2d28b37ecae930386860073ecaf54981db';
const fresh=compare(reference.match(/.{8}/g).slice(0,6).map(s=>Number.parseInt(s,16)));
console.log(JSON.stringify({days,study,holdout,pairs,fresh}));
for(const set of [pairs,fresh])for(const mode of modes){
  const subset=set.filter(row=>row.difficulty===mode);
  const total=subset.reduce((n,r)=>n+r.gave.accepted-r.kept.accepted,0);
  assert.ok(total>=1,mode+' did not gain a transfer');
  assert.ok(subset.some(r=>r.gave.refused>0),mode+' did not refuse a helper');
}
assert(holdout.every(r=>r.pass),'See failing holdout rows above');
