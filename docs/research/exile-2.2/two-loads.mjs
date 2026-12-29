// node docs/research/exile-2.2/two-loads.mjs
// Take two travellers to one stall. Swap purchase order and compare the
// prices of two loads across travel choices and the sequence of sales.
import {marketPage,pricePage} from '../../../experiments/exile/frontier/stall.js';
import {cartButton} from '../../../experiments/exile/frontier/overland.js';
import {interactions} from '../../../experiments/exile/frontier/life.js';
import {restoreRunCopy} from '../../../experiments/exile/hf/engine.js';
import {self} from '../../../experiments/exile/hf/traveller-clock.js';
import {at,unit} from '../../../experiments/exile/hf/ensemble-cast.js';
import assert from 'node:assert/strict';
import {openValley,forSeat,snapshot,reopen} from '../../../experiments/exile/hf/host.js';
import {prime} from '../../../experiments/exile/hf/kernel.js';
import {addPlayer,command,tick} from '../../../experiments/exile/frontier/simulation.js';
import {clockText} from '../../../experiments/exile/frontier/mechanics.js';
import {commission,loadMargin} from '../../../experiments/exile/frontier/economy.js';
import {localPrice,recordedBid} from '../../../experiments/exile/frontier/price-book.js';
import {trailGoal} from '../../../experiments/exile/frontier/roadbook.js';
import {distance,siteAt} from '../../../experiments/exile/frontier/valley.js';

import {observePrices} from '../../../experiments/exile/frontier/seen-prices.js';
import {practiceBook} from '../../../experiments/exile/frontier/practice-book.js';

const again=process.argv.includes('--again');
let ledger;
const [a,b]=['p1','p2'], both=[a,b], site='crossing', key='wood';
const seed=43, room=openValley({seed,difficulty:'hearth',lived:true});
addPlayer(room,a);
prime(room);
addPlayer(room,b);
function act(w,id,cmd){
  const answer=command(w,id,cmd);
  assert(answer.ok,answer.message);
  if(ledger) paid(w,id,cmd);
}
function forward(w,p,to){
  const target=trailGoal(w,p,to).point;
  const d=distance(p,target);
  assert(d>0);
  return {x:(target.x-p.x)/d,z:(target.z-p.z)/d,sprint:true};
}
function walk(w,to,ids=both){
  while(ids.some(id=>siteAt(w.players[id])!==to)){
    const input={};
    for(const id of ids){
      const p=w.players[id];
      if(siteAt(p)!==to) input[id]=forward(w,p,to);
    }
    assert(w.tick<1000);
    tick(w,input);
  }
}
function seat(w,id,fn){
  const v=forSeat(w,id);
  assert.equal(v.tick,w.tick);
  assert.equal(clockText(v),clockText(w));
  const peer=v.players[id===a?b:a];
  assert(!peer.tradeSlip&&!peer.training&&!peer.bag);
  return fn(v,v.players[id]);
}

// The price notes belong to the clients. Neither seat needs the other's pack.
const books={};
function button(html,kind,pick=()=>true){
  const candidates=Array.from(html.matchAll(/<button[^>]+?data-do="([^"]+)" data-value="([^"]+)"([^>]*)>/g))
    .filter(m=>m[1]===kind&&!m[3].includes("disabled"))
    .map(m=>JSON.parse(m[2].replaceAll('&quot;','"'))).filter(pick);
  assert.equal(candidates.length,1,JSON.stringify(candidates));
  return candidates[0];
}
function board(w,id){
  return seat(w,id,(v,p)=>marketPage({w:v,p,room:true,panel:{},seenPrices:books[id]}));
}
function hold(w,n){
  while(w.tick<n) tick(w);
  assert.equal(w.tick,n);
}
function read(w,id){
  return seat(w,id,(v,p)=>{
    const html=pricePage({w:v,p,room:true,panel:{},seenPrices:books[id]});
    const {bill,to,revenue}=button(html,'loadRoute');
    assert.equal(to,site);
    assert(recordedBid(books[id],bill,to,revenue,v,p));
    return {...bill,to,estimate:revenue};
  });
}
function sell(w,id,n){
  return button(board(w,id),'act',cmd=>cmd.kind==='deal'&&cmd.side==='sell'&&cmd.key===key&&cmd.amount===(n===1?undefined:n));
}
function order(w,id){
  return button(board(w,id),'act',cmd=>cmd.kind==='order');
}
function reject(w,id,cmd,message){
  const p=w.players[id], m=w.market;
  const before=JSON.stringify([p.bag,p.tradeSlip,p.orders,p.xp,m]);
  const result=command(w,id,cmd);
  assert.equal(result.ok,false);
  assert.equal(result.message,message);
  assert.equal(JSON.stringify([p.bag,p.tradeSlip,p.orders,p.xp,m]),before);
}
walk(room,site);
for(const id of both){
  assert(board(room,id).includes('Board copied'));
  const price=seat(room,id,(w,p)=>localPrice(w,p,key));
  assert.deepEqual([price.day,price.stock,price.bids.slice(0,3)],[1,3,[8,15,22]]);
  books[id]=new Map([[key,new Map([[site,price]])]]);
  if(again)visit(room,id,site);
}
walk(room,'camp');
assert.equal(room.tick,105);
const home=JSON.stringify(snapshot(room));
const other=id=>id===a?b:a;
function buy(lead){
  const w=reopen(JSON.parse(home)),next=other(lead);
  for(const id of both){
    assert.deepEqual([w.players[id].bag.coin,w.players[id].bag.wood],[15,4]);
    const cmd=read(w,id);
    assert.deepEqual([cmd.amount,cmd.estimate,cmd.price],[3,22,12]);
  }
  const old=read(w,next);
  act(w,lead,read(w,lead));
  hold(w,125);
  reject(w,next,old,'The price changed. Read the board again.');
  const cmd=read(w,next);
  assert.deepEqual([cmd.amount,cmd.estimate,cmd.price],[3,22,14]);
  act(w,next,cmd);
  hold(w,250);
  assert.equal(clockText(w),'09:00');
  return JSON.stringify(snapshot(w));
}
function travel(w,id,mode){
  if(mode!=='foot'){
    const html=seat(w,id,(v,p)=>cartButton(v,p,site));
    assert(html.includes('data-arrival="40">09:09'));
    act(w,id,button(html,'act'));
  }
  const reached={}, arrivals={};
  let cut;
  while(w.tick<290){
    const inputs={};
    for(const k of both){
      const p=w.players[k];
      if(!p.cart && siteAt(p)!==site) inputs[k]=forward(w,p,site);
    }
    tick(w,inputs);
    if(mode==='walk' && w.tick===263){
      assert(!siteAt(w.players[id]));
      const stop=seat(w,id,(v,q)=>interactions(v,q)[0]);
      assert.equal(stop.label,'Get off here');
      act(w,id,stop);
      cut=w.tick;
    }
    for(const k of both){
      const p=w.players[k];
      if(siteAt(p)!==site||reached[k])continue;
      if(p.cart){
        if(mode!=='early')continue;
        const stop=seat(w,k,(v,q)=>interactions(v,q).find(o=>o.label==='Get off here'));
        if(!stop)continue;
        act(w,k,stop);
        cut=w.tick;
      }
      assert(!p.cart);
      reached[k]=w.tick;
      arrivals[k]=clockText(w);
      assert.equal(sell(w,k,3).price,22);
    }
  }
  return {reached,arrivals,cut};
}
function skills(w){
  const state=snapshot(w).travellers;
  const log={};
  for(const id of both){
    const {h,copy}=state[id];
    assert.equal(h.at+h.pending*unit,at(w.tick));
    assert.deepEqual(h.work,{});
    assert.deepEqual(h.study,{});
    const {skills}=self(restoreRunCopy(copy).value,id);
    log[id]=Object.fromEntries(skills.filter(r=>r.practicedMs>0).map(r=>[r.id,r.practicedMs]));
  }
  return log;
}
const results=[];
function test(saved,lead,rider,mode,plan){
  const w=reopen(JSON.parse(saved)),runner=other(rider);
  const start=skills(w), xp=Object.fromEntries(both.map(id=>[id,w.players[id].xp]));
  const {reached,arrivals,cut}=travel(w,rider,mode);
  const [arrive,exit,trail]={
    cart:[290,undefined,0],early:[264,264,0],walk:[264,263,14398],foot:[268,undefined,259198]
  }[mode];
  assert.deepEqual([reached[runner],reached[rider],cut],[268,arrive,exit]);
  for(const id of both){
    assert.equal(w.players[id].tradeSlip.estimate,22);
    assert.equal(sell(w,id,3).price,22);
    assert.equal(seat(w,id,(v,p)=>commission(v,p,site).reward),16);
  }
  const moves=[];
  function trade(at,id,kind){
    hold(w,at);
    const p=w.players[id],c=p.bag.coin;
    const cmd=kind==='order'?order(w,id):sell(w,id,kind);
    act(w,id,cmd);
    moves.push({tick:at,id,kind,crowns:p.bag.coin-c});
    if(kind==='order')assert.equal(p.bag.coin-c,16);
  }
  // Whole-load sales get forty ticks to read the board. If both arrive
  // together, process the second a tick later. A failed sale takes twenty
  // more ticks to redo. In the wait control the runner yields to the rider.
  const first=plan==='wait'||arrive<=268?rider:runner,second=other(first);
  const stale=sell(w,second,3);
  if(plan==='both'||plan==='wait'){
    const next=Math.max(reached[first]+41,reached[second]+40);
    trade(reached[first]+40,first,3);
    hold(w,next);
    reject(w,second,stale,'The price changed. Read the board again.');
    trade(next+20,second,3);
  }else{
    for(const [i,op] of ({
      orders:[[first,'order'],[second,'order'],[first,1],[second,1]],
      spare:[[first,1],[second,1],[first,'order'],[second,'order']],
      rescue:[[first,3],[second,'order'],[second,1]],
    }[plan]).entries())trade(310+20*i,...op);
  }
  const expected={both:[22,18],wait:[22,18],rescue:[22,16,6],orders:[16,16,6,6],spare:[8,7,16,16]}[plan];
  assert.deepEqual(moves.map(m=>m.crowns),expected);
  // Let both HF windows close. All expected changes must survive a reopen.
  hold(w,500);
  const restored=reopen(JSON.parse(JSON.stringify(snapshot(w))));
  const end=skills(restored);
  const seats={};
  let net=0;
  for(const id of both){
    const p=restored.players[id];
    assert.deepEqual(p,w.players[id]);
    const s=p.tradeSlip;
    const ordered=moves.some(t=>t.id===id&&t.kind==='order');
    const profit=p.bag.coin-15, fare=(id===rider&&mode!=='foot')?1:0;
    net+=profit;
    assert.deepEqual([p.bag.wood,s.price,s.estimate,s.fares||0,s.sold,s.finished,s.ordered||0,s.earned],
      [4,id===lead?12:14,22,fare,3,1,ordered?2:0,profit+s.price+fare]);
    assert.equal(profit,loadMargin(s));
    assert.equal(commission(restored,p,site).done,ordered);
    assert.equal(p.xp-xp[id],ordered?13:2);
    const walking=end[id].trail-start[id].trail,trade=end[id].trade-start[id].trade;
    assert.equal(walking,id===rider?trail:259198);
    assert((ordered?[604796,604798]:[518396,518398]).includes(trade));
    assert(board(restored,id).includes('Profit '+profit+' crowns'));
    assert.equal(seat(restored,id,(v,p)=>clockText(v)),'10:00');
    seats[id]={at:reached[id],arrival:arrivals[id],paid:s.price,fare,earned:s.earned,net:profit,xp:p.xp-xp[id],walking,trade};
  }
  assert.deepEqual(restored.market,w.market);
  const market=restored.market[site];
  assert.equal(market.wood,9);
  assert.equal(market.coin,220-expected.reduce((a,b)=>a+b));
  assert.equal(net,expected.reduce((a,b)=>a+b)-26-Number(mode!=='foot'));
  results.push({lead,rider:mode==='foot'?undefined:rider,mode,cut,plan,seats,moves,net});
  return restored;
}

// Continue from the restored morning. Read the offer from each personal view.
function visit(w,id,where){
  assert(board(w,id).includes('Board copied'));
  return seat(w,id,(v,p)=>{
    assert.equal(siteAt(p),where);
    const app={w:v,p,panel:{page:'market'},seenPrices:books[id]};
    observePrices(app,{ownerDocument:{}});
    return pricePage(app).replaceAll(/<[^>]*>/g,' ').replaceAll(/\s+/g,' ');
  });
}
const notes=structuredClone(books);
function paid(w,id,cmd){
  const p=w.players[id];
  ledger.push([w.tick,clockText(w),id,cmd.side||cmd.kind,cmd.amount??(cmd.kind==='order'?2:1),p.bag.coin,p.xp]);
}
function readOffers(w,id){
  const order=commission(w,w.players[id],site);
  const message=order.done?'Order filled today':'Give 2 timber · Earn '+order.reward+' crowns';
  assert(board(w,id).replaceAll(/<[^>]*>/g,' ').replaceAll(/\s+/g,' ').includes(message));
  const skill=seat(w,id,(v,p)=>practiceBook(p,true)).replaceAll(/<[^>]*>/g,' ').replaceAll(/\s+/g,' ');
  const [,minutes,bonus]=skill.match(/Trade (\d+) min (\d+)% higher order rate before rounding/);
  return [order.done?null:order.reward,+minutes,+bonus];
}
function receipt(w,past){
  const rows={};
  for(const id of both){
    const p=w.players[id],prior=past.players[id],start={coin:prior.bag.coin,xp:prior.xp};
    let paid=0,earned=0,tillXP=0;
    const entries=[];
    for(const [tick,at,who,side,n,coin,xp] of ledger){
      if(who!==id)continue;
      const delta=coin-start.coin,points=xp-start.xp;
      if(side==='buy')paid-=delta;
      else {earned+=delta;tillXP+=points;}
      entries.push([tick,at,side,n,delta,points]);
      start.coin=coin;start.xp=xp;
    }
    assert.equal(earned-paid,p.bag.coin-prior.bag.coin);
    assert.equal(p.bag.wood,prior.bag.wood);
    assert.equal(start.xp,p.xp);
    rows[id]={paid,earned,net:earned-paid,xp:p.xp-prior.xp,tillXP,entries};
  }
  const m=w.market.crossing,h=w.market.camp;
  return {tick:w.tick,at:clockText(w),seats:rows,total:both.reduce((n,id)=>n+w.players[id].bag.coin-15,0),
    stock:[h.wood,m.wood],till:[h.coin,m.coin],purses:both.map(id=>w.players[id].bag.coin),xp:both.map(id=>w.players[id].xp)};
}
function twoTrips(lead,plan){
  const ids=[lead,other(lead)];
  Object.assign(books,structuredClone(notes));
  ledger=[];
  // Run the published first trip on foot. All initial test assertions still run.
  const session=buy(lead);
  const departure=reopen(JSON.parse(session));
  for(const id of ids)visit(departure,id,'camp');
  const w=test(session,lead,lead,'foot',plan);
  const first=receipt(w,room);
  const earlier=reopen(JSON.parse(JSON.stringify(snapshot(w))));
  ledger=[];
  for(const id of ids){
    assert(visit(w,id,site).includes('Bring timber here'));
    assert.deepEqual(books[id].get('wood').get(site).bids.slice(0,3),[6,11,16]);
  }
  walk(w,'camp');
  assert.equal(w.tick,519);
  for(const id of ids){
    assert(visit(w,id,'camp').includes('Est. +1 crown 1 Timber · Pay 5 here · Day 1 bid 6'));
  }
  // The route recommends one. Instead, use the local stall's Buy 1 three times each.
  hold(w,520);
  for(const id of ids)for(let i=0;i<3;i++){
    visit(w,id,'camp');
    const cmd=button(board(w,id),'act',c=>c.kind==='deal'&&c.side==='buy'&&c.key==='wood'&&!c.amount);
    assert.equal(cmd.price,5);
    act(w,id,cmd);
    hold(w,w.tick+20);
  }
  for(const id of ids)visit(w,id,'camp');
  walk(w,site);
  assert.equal(w.tick,658);
  for(const id of ids)visit(w,id,site);
  const arrive={tick:w.tick,at:clockText(w),offers:Object.fromEntries(both.map(id=>[id,readOffers(w,id)]))};
  hold(w,680);
  // Sell one each. Fill an open order or sell the two remaining logs at today's spot prices.
  for(let i=0;i<(plan==='both'?2:3);i++)for(const id of ids){
    visit(w,id,site);
    const cmd=plan==='both'&&i===1?order(w,id):sell(w,id,1);
    act(w,id,cmd);
    hold(w,w.tick+20);
  }
  hold(w,800);
  const r=reopen(JSON.parse(JSON.stringify(snapshot(w))));
  assert.deepEqual(w.market,r.market);
  const second=receipt(r,earlier);
  for(const id of ids){
    const p=r.players[id];
    assert.deepEqual(p,w.players[id]);
    assert(commission(r,p,site).done);
    assert.equal(p.bag.wood,4);
    assert.equal(p.xp,23);
    assert.equal(second.seats[id].paid,15);
    assert(visit(r,id,site).includes('Your notes show no profitable load'));
  }
  assert.deepEqual(second.stock,[6,15]);
  assert.deepEqual([first.total,second.total,second.till[1]],{
    both:[14,29,135],orders:[18,19,145],spare:[21,22,142]
  }[plan]);
  return {lead,plan,first,arrive,second};
}

if(again){
  const checks=both.flatMap(lead=>['both','orders','spare'].map(plan=>twoTrips(lead,plan)));
  for(let j=0;j<3;j++){
    const m=checks[j],s=checks[j+3];
    for(const k of ['first','second']){
      assert.deepEqual(m[k].seats.p1,s[k].seats.p2);
      assert.deepEqual(m[k].seats.p2,s[k].seats.p1);
      assert.deepEqual(m[k].till,s[k].till);
    }
  }
  console.log(JSON.stringify({seed,checks},null,2));
}else{
  for(const lead of both){
    const saved=buy(lead);
    for(const rider of both){
      test(saved,lead,rider,'cart','both');
      test(saved,lead,rider,'early','both');
    }
    test(saved,lead,lead,'walk','both');
    test(saved,lead,lead,'cart','wait');
    test(saved,lead,lead,'cart','rescue');
    for(const plan of ['both','orders','spare'])test(saved,lead,lead,'foot',plan);
  }
  console.log(JSON.stringify({seed,results},null,2));
}
