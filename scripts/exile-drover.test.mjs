import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { caravanAt, newCaravan, residentSpot, advanceCaravan, freight, freightQuote } from '../experiments/exile/frontier/economy.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { wagonKey, wagonReport } from '../experiments/exile/frontier/market-traffic.js';
import { distance, PLACES } from '../experiments/exile/frontier/valley.js';
import { HZ, clockText } from '../experiments/exile/frontier/mechanics.js';

function road(day=1,full=true,bridge=false){
  const w=createWorld({seed:1,difficulty:'hearth',full});
  if(day!==1||bridge){
    w.day=day;
    if(bridge)w.built.bridge=1;
    w.caravan=newCaravan(w);
  }
  w.weather='clear';
  addPlayer(w,'p1');
  return w;
}
function at(w,t){
  w.tick=(w.day-1)*w.dayLength+t;
  w.dayTime=t;
  return caravanAt(w);
}
const place=(p,{x,z})=>Object.assign(p,{x,z});
const park=2500,depart=4750,deliver=5280;

test('Long roads stop on the last leg. Both ways respect pace, arrive on time and keep the booked road.',()=>{
  for(const [day,site] of [[1,'fort'],[2,'camp']]){
    const w=road(day);
    assert.deepEqual(caravanAt(w).halt,{site,from:park,until:depart,now:false});
    let prev=at(w,0);
    for(let t=1;t<=deliver;t++){
      if(t===600)w.built.bridge=1;
      const q=at(w,t);
      assert(distance(prev,q)*HZ<3&&q.speed<3&&q.travel>=prev.travel);
      if(t>=park&&t<=depart){
        assert(distance(q,PLACES[site])<.001);
        assert.equal(q.speed,0);
        assert(q.halt.now);
      }else if(t>390&&t<deliver)assert(q.speed>0);
      prev=q;
    }
    assert.equal(clockText(w),'05:07');
    assert.equal(prev.t,1);
    assert(advanceCaravan(w));
    assert(!w.caravan.recalled);
  }
  for(const w of [road(1,false),road(2,true,true)]){
    const q=at(w,park);
    assert(!q.halt);
    assert(q.speed>0);
    assert(advanceCaravanAtEnd(w,w.version===9?deliver:3520));
  }
});
function advanceCaravanAtEnd(w,t){
  at(w,t);
  return advanceCaravan(w);
}

test('The stop appears in the forecast and on foot. A shipment appears only for its sender and pays once.',()=>{
  const w=road(),p=w.players.p1;
  addPlayer(w,'p2');
  assert.match(wagonReport(w,p).text,/Toll Fort 18:00–03:00/);
  at(w,park-1);
  const before=wagonKey(w,p);
  place(p,at(w,park));
  assert.notDeepEqual(before,wagonKey(w,p));
  const offer=freightQuote(w,p);
  assert.match(offer.label,/leaves 03:00/);
  const cash=p.bag.coin;
  assert.equal(freight(w,p,offer),undefined);
  assert.equal(freightQuote(w,p),null);
  assert.match(interactions(w,p).find(a=>a.page==='market').label,/wagon leaves at 03:00/);
  const report=wagonReport(w,p);
  assert.equal(report.title,'Wagon stopped at Toll Fort');
  assert.match(report.text,/You sent 1 wool.*Leaves at 03:00 for Barley Mill/);
  for(const id of ['p1','p2']){
    const packet=JSON.parse(JSON.stringify(project(w,id)));
    const seen=wagonReport(packet,packet.players[id]);
    if(id==='p1')assert.deepEqual(seen,report);
    else{
      assert.equal(seen.title,report.title);
      assert.doesNotMatch(seen.text,/You sent|crowns/);
      assert.match(seen.text,/Leaves at 03:00/);
    }
  }
  const key=wagonKey(w,p);
  at(w,depart);
  assert.equal(clockText(w),'03:00');
  assert(at(w,depart+1).speed>0);
  assert.notDeepEqual(key,wagonKey(w,p));
  assert.equal(advanceCaravanAtEnd(w,deliver-20),undefined);
  assert(advanceCaravanAtEnd(w,deliver));
  assert.equal(advanceCaravan(w),undefined);
  assert.equal(p.bag.coin,cash+offer.price);
  assert.deepEqual(p.wagonReceipt,{day:1,key:'wool',paid:offer.price});
});

test('A flooded ford overrides the ordinary stop. A rope or levee leaves time to wake before crossing.',()=>{
  for(const how of ['recall','rope','levee','last rope']){
    const w=road(),p=w.players.p1;
    w.weather='storm';
    const quote=freightQuote(w,Object.assign(p,{x:PLACES.hill.x,z:PLACES.hill.z}));
    const cash=p.bag.coin,wool=p.bag.wool;
    assert.equal(freight(w,p,quote),undefined);
    place(p,at(w,park));
    assert.equal(advanceCaravan(w),undefined);
    assert.equal(caravanAt(w).stranded,true);
    assert(!caravanAt(w).halt);
    const t=how==='last rope'?4249:3500;
    const stranded=at(w,t);
    if(how==='levee'){
      w.built.levee=1;
      advanceCaravan(w);
    }else if(how!=='recall'){
      p.bag.rope++;
      assert.equal(freight(w,p,freightQuote(w,p)),undefined);
      assert.equal(p.bag.rope,0);
    }
    if(how!=='recall'){
      const q=caravanAt(w);
      assert.equal(q.securing,Math.min(t+125,4250));
      assert.equal(q.speed,0);
    }
    let prev=stranded;
    for(let j=t+1;j<=5880;j++){
      const q=at(w,j);
      assert(!q.halt&&distance(q,prev)*HZ<3&&q.speed<3);
      prev=q;
    }
    assert(advanceCaravan(w));
    assert.equal(w.caravan.recalled,how==='recall');
    assert.equal(p.bag.coin,cash+(how==='recall'?0:quote.price));
    assert.equal(p.bag.wool,wool-(how==='recall'?0:1));
  }
});

test('The team turns clear of the scribe without moving the departure or the freight offer',()=>{
  for(const day of [1,2]){
    const w=createWorld({seed:347,lived:true,full:true,hf:'5.3.1',rules:24}),p=addPlayer(w,'p1');
    if(day===2){w.day=day;w.caravan=newCaravan(w);}
    w.weather='clear';
    const {x,z}=PLACES.fort;
    Object.assign(p,{x,z});
    const first=day===1?2426:805,last=day===1?4821:951;
    let prev=at(w,first);
    for(let t=first+1;t<=last;t++){
      const q=at(w,t),s=residentSpot(w,'sefa'),dx=s.x-q.x,dz=s.z-q.z;
      const d=dx*Math.sin(q.angle)+dz*Math.cos(q.angle);
      const side=Math.abs(dx*Math.cos(q.angle)-dz*Math.sin(q.angle));
      if(d>-2.58&&d<5.17)assert(side>1.54,'cart or shafts over the scribe at '+t);
      assert(Math.abs(q.angle-prev.angle)<.02,'sharp turn at '+t);
      assert(Math.abs(q.travel-prev.travel-distance(q,prev))<.00001,'wheel slip at '+t);
      if(day===1&&t>=park&&t<=depart){
        assert.equal(q.speed,0);
        assert(q.halt.now);
        if(t===park||t===depart){
          assert.equal(freightQuote(w,p).method,'ship');
          assert.deepEqual(caravanAt(project(w,p.id)),q);
        }
      }else assert(q.speed>0&&q.speed<3);
      prev=q;
    }
  }
});
