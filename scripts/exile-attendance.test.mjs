// Public deadlines, cues and command paths. These short fixtures change the
// public clocks deliberately. bench-exile-ensemble --vote runs the whole
// final night with the actual private clocks and normal player inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot, lotQuote, restockQuote, deliveryStock, freightQuote, caravanAt, advanceCaravan, response } from '../experiments/exile/frontier/economy.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { urgent, urgentTopics } from '../experiments/exile/frontier/attendance.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { seaGoal, seaVisit, validStraits } from '../experiments/exile/frontier/story/straits.js';
import { seaObjective } from '../experiments/exile/frontier/sailing-guide.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { hallGoal, peal } from '../experiments/exile/frontier/vaults.js';
import { stationPoint } from '../experiments/exile/frontier/valley.js';
import { byWorker, context, interactions, nearby } from '../experiments/exile/frontier/life.js';
import { carrierSpot, schedule } from '../experiments/exile/frontier/wayfarers.js';
import { currentGoal } from '../experiments/exile/frontier/wayfinding.js';
import { shifts } from '../experiments/exile/frontier/shifts.js';
import { clockAt } from '../experiments/exile/frontier/workdays.js';
import { happenings, outlook } from '../experiments/exile/frontier/valley-news.js';
import { overland, mapReading } from '../experiments/exile/frontier/overland.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { playSignals } from '../experiments/exile/frontier/signals.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { stepTrials, trialGoal } from '../experiments/exile/frontier/challenges.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

const place=(p,{x,z})=>Object.assign(p,{x,z});
function visit(t){
  const w=createWorld({difficulty:'hearth',seed:87201}),p=addPlayer(w,'p1');
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const show=(opts,room=null)=>{
    const panel={page:'talk',...opts};
    renderPanel({w,p,panel,room},true);
    return host.innerHTML;
  };
  function act(a,allowed=true){
    const prior=JSON.stringify(w);
    const reply=command(w,p.id,a);
    assert.equal(reply.ok,allowed,a.kind+' · '+reply.message);
    if(!allowed)assert.equal(JSON.stringify(w),prior,'blocked command changed the valley');
    return reply;
  }
  function ask(npc,topic,key){
    place(p,residentSpot(w,npc));
    const d=conversation(w,p,npc,context(w,p),topic);
    const row=d.choices.find(c=>c.key===key);
    assert(row&&!row.disabled,key);
    return {kind:'choice',npc,choice:row.id};
  }
  const nap=id=>{w.postTraffic={[id]:{action:'sleep',retryAt:w.tick+250}};};
  function report(){
    const entry=show({page:'market'}).match(/data-do="readSection" data-value="(board)"[^>]*Stall report/);
    assert(entry,'The local price list must link to the stall report.');
    return show({page:'market',section:entry[1]});
  }
  return {w,p,show,ask,act,nap,report};
}

test('A household visit opens the personal conversation when the resident is ready',t=>{
  const {w,p,show,ask,act,nap}=visit(t);
  const visitAction=npc=>{
    place(p,residentSpot(w,npc));
    const row=show({page:'family'}).match(new RegExp('data-do="(talk|personal)"[^>]*data-value="'+npc+'"'));
    assert.ok(row);
    return row[1];
  };
  assert.equal(visitAction('mara'),'talk');
  act(ask('mara','opening','cart'));
  assert.equal(visitAction('sefa'),'talk');
  act(ask('nell','personal','1'));
  w.day++;
  assert.equal(visitAction('nell'),'personal');
  assert.match(show({npc:'nell',topic:'personal'}),/data-do="act"/);
  nap('nell');
  assert.equal(visitAction('nell'),'talk');
  assert.match(show({npc:'nell'}),/Nell is asleep/);
});

test('An incoming lot stays in News through the last footstep and posts at the advertised minute',t=>{
  const {w,p}=visit(t);
  place(p,PLACES.crossing);
  const board=()=>outlook(w,p).find(q=>q.title==='Tamsin is bound for Bell Ferry');
  const joiner=w.carriers.find(c=>c.trade==='joiner');
  assert.equal(joiner.trip.end,1311);
  assert.equal(board().when,'Due 13:16');
  place(p,PLACES.camp);
  p.tradeSlip={day:1,notedDay:1,from:'camp',to:'crossing',key:'wood',amount:3,price:12,estimate:18,sold:0,earned:0};
  assert.equal(board(),undefined,'a matching load gives no advance sight of a rival');
  assert.match(outlook(w,p).find(q=>q.target?.label==='View load').text,/18 crowns for 3/);
  place(p,PLACES.crossing);
  assert.match(board().text,/buyer may lower the bid/);
  delete p.tradeSlip;
  while(w.tick<1319)tick(w);
  assert.equal(board().when,'Due 13:16');
  const before=w.market.crossing.wood;
  tick(w);
  assert.equal(clockAt(w,w.tick),'13:16');
  assert.equal(w.market.crossing.wood,before+3);
  assert.equal(board(),undefined);
});

test('The claim waits for Mara at camp even when she stops on the road',t=>{
  const {w,p,show,nap}=visit(t);
  const pages=['outlook','journal','history','help'];
  const before=pages.map(page=>panelStateKey(w,p,page));
  const claim=()=>outlook(w,p).find(q=>q.title==='Seven sacks on a cart').text;
  assert.match(claim(),/waiting by the campfire/);
  w.postTraffic={mara:{action:'rest',point:{...PLACES.mill},label:'To Barley Mill'}};
  const old=JSON.stringify(w);
  assert(!nearby(w,p,'mara'));
  for(const [i,page] of pages.entries()){
    assert.notEqual(panelStateKey(w,p,page),before[i]);
    assert.match(show({page}),/Ask Mara about the wreck when she returns/);
  }
  assert.equal(JSON.stringify(w),old);
  assert.match(show({page:'outlook'}),/Mara is still away/);
  w.postTraffic.mara.action='sleep';
  assert.match(claim(),/when she returns/);
  place(p,PLACES.hill);
  const distant=claim();
  assert.doesNotMatch(distant,/Barley Mill|waiting|away|asleep|returns/);
  delete w.postTraffic;
  assert.equal(claim(),distant);
  place(p,PLACES.camp);
  assert.match(claim(),/waiting by the campfire/);
  nap('mara');assert.match(claim(),/Mara is asleep/);
  w.unavailable=['mara'];assert.match(claim(),/Mara is resting/);
  w.deceased=['mara'];assert.match(claim(),/Read the cart ledger/);
});

test('A sleeping post gives a return time in the conversation, journal and pinned goal',t=>{
  const {w,p,show,act,nap,ask}=visit(t);
  const request=ask('mara','opening','cart');
  const before=panelStateKey(w,p,'talk');
  nap('mara');
  assert.notEqual(panelStateKey(w,p,'talk'),before);
  const panel=show({npc:'mara',topic:'opening'});
  assert.match(panel,/Mara is asleep.*Try around 09:00.*Choose Leave to let time pass\..*>Leave</);
  assert.doesNotMatch(panel,/class="speech"|data-do="act"/);
  assert.doesNotMatch(show({npc:'mara'},{code:'room'}),/Close this page|Choose Leave to let time pass/);
  const log=show({page:'journal'});
  assert.match(log,/Mara is asleep.*Try around 09:00/);
  assert.doesNotMatch(log,/Speak to Mara/);
  assert.match(currentGoal(w,p).text,/Asleep · Try around 09:00/);
  act(request,false);
  act({kind:'help',npc:'mara',method:'ask'},false);
  act({kind:'contract',npc:'mara',action:'read',day:w.day},false);
  delete w.postTraffic;
  assert.equal(panelStateKey(w,p,'talk'),before);
  assert.match(show({npc:'mara'}),/class="speech"/);
  act(request);
});

test('Only the last morning delivery can interrupt sleep. A receipt or notice is never a spoken reply',t=>{
  for(const action of ['release','deliver']){
    const {w,p,show,act,nap}=visit(t);
    const offer={kind:'contract',npc:'mara',action:'read',day:w.day};
    place(p,residentSpot(w,'mara'));
    act(offer);
    const job={...offer,id:p.pact.serial};
    act({...job,action:'sign',price:p.pact.wage});
    const delivery={...job,action:'deliver'},notice={...job,action:'release'};
    const talk={npc:'mara',topic:'assistance'};
    nap('mara');
    assert(!urgent(w,p,'mara',delivery));
    assert.doesNotMatch(show(talk),/Hand over goods/);
    act(delivery,false);
    delete w.postTraffic;
    act({kind:'rest'});
    assert.equal(p.pact.due,w.day+1);
    place(p,residentSpot(w,'mara'));nap('mara');
    const stake=p.pact.held,old=p.bag.coin;
    assert(urgent(w,p,'mara',delivery));
    assert(!urgent(w,p,'mara',notice));
    assert(!urgent(w,p,'mara',{...delivery,id:delivery.id+1}));
    const panel=show(talk);
    assert.match(panel,/Hand over goods.*Give notice/);
    assert.doesNotMatch(panel,/class="speech"|Ask for /);
    const reply=act(action==='deliver'?delivery:notice);
    assert.equal(p.bag.coin,old+(action==='deliver'?stake:0));
    assert.equal(reply.receipt,true);
    const text=show({...talk,reply});
    assert.match(text,action==='deliver'?/Delivery received/:/Notice given/);
    assert.doesNotMatch(text,/class="speech"|Keep talking/);
    delete w.postTraffic;
    assert.doesNotMatch(show({...talk,reply}),/class="speech"/);
    act(delivery,false);act(notice,false);
  }
});

test('A personal invitation on its day allows only the choices the traveller has received',t=>{
  const {w,p,show,ask,act,nap}=visit(t);
  act(ask('mara','opening','cart'));
  p.story.invitations={tam:{day:w.day}};
  const choice=ask('tam','invitation','door');
  nap('tam');
  assert.deepEqual(urgentTopics(w,p,'tam'),['invitation']);
  assert(urgent(w,p,'tam',choice));
  const panel=show({npc:'tam'});
  assert.match(panel,/Put one on the door.*Keep the clutch together/);
  assert.doesNotMatch(panel,/class="speech"|Work<|Personal</);
  for(const other of ['','door.extra','fake','ribbon']){
    const a={...choice,choice:[p.story.turn,'tam','visit',other].join('.')};
    assert(!urgent(w,p,'tam',a));act(a,false);
  }
  act(choice);
  assert(!urgent(w,p,'tam',choice));
  act(choice,false);
});

test('Meet a worker away from home without moving the home stall. Give notice anywhere or deliver after the return.',t=>{
  const {w,p,show,ask,act}=visit(t);
  act(ask('mara','opening','cart'));
  const npc='ivo';
  place(p,residentSpot(w,npc));
  act({kind:'contract',npc,action:'read',day:w.day});
  const job={kind:'contract',npc,id:p.pact.serial};
  act({...job,action:'sign',price:p.pact.wage});
  const delivery={...job,action:'deliver'};
  const home=w.market.crossing.wood;
  place(p,PLACES.camp);
  const point={id:npc,site:'camp',x:p.x,z:p.z,speed:2,yaw:.8};
  w.postTraffic={ivo:{point,action:'seek',label:'To Greywood Camp'}};
  const talk=()=>show({npc,topic:'assistance'});
  assert.equal(conversation(w,p,npc,context(w,p),'assistance'),null);
  assert(byWorker(w,p,npc));assert(!nearby(w,p,npc));
  assert.equal(interactions(w,p).filter(q=>q.npc===npc).length,1);
  assert.match(talk(),/To Greywood Camp.*The landing needs timber\. I’m on my way to see what the other stall can spare\..*Meet at Bell Ferry/);
  assert.doesNotMatch(talk(),/data-do="act"|Hand over goods/);
  const waiting=show({page:'journal'});
  assert.match(waiting,/Ivo is away.*Wait at Bell Ferry/);
  assert.doesNotMatch(waiting,/Hand over goods/);
  const goal=currentGoal(w,p,'agreement');
  assert.equal(goal.point.site,'crossing');
  assert.match(goal.text,/Wait at Bell Ferry/);
  act(delivery,false);
  act({kind:'help',npc,method:'help'},false);
  const remote=structuredClone(w);
  assert(command(remote,p.id,{...job,action:'release'}).ok);
  assert.equal(remote.players.p1.pact,null);
  const before=panelStateKey(w,p,'talk');
  Object.assign(w.postTraffic.ivo,{action:'bring',label:'Carrying timber'});
  point.freight='wood';
  assert.notEqual(panelStateKey(w,p,'talk'),before);
  assert.match(talk(),/I’ve got the timber/);
  const together=panelStateKey(w,p,'talk');
  point.x+=.3;
  assert.equal(panelStateKey(w,p,'talk'),together);
  point.x+=5;
  assert.notEqual(panelStateKey(w,p,'talk'),together);
  assert.match(talk(),/Ivo has moved on/);
  assert.doesNotMatch(talk(),/class="speech"/);
  delete w.postTraffic;
  act(delivery,false);
  place(p,residentSpot(w,npc));
  assert.match(talk(),/Hand over goods/);
  const units=p.pact.units;
  act(delivery);
  assert.equal(w.market.crossing.wood,home+units);
});

test('A vote belongs to one player household. A second player and the host keep their own turns',t=>{
  const {w,p,show,ask,act,nap}=visit(t);
  act(ask('mara','opening','cart'));
  act(ask('oda','treaty','farm'));
  act(ask('oda','treaty','bread'));
  for(let i=0;i<3;i++)act({kind:'rest'});
  const second=addPlayer(w,'p2');
  second.story.opening='cart';
  place(second,residentSpot(w,'oda'));
  const row=conversation(w,second,'oda',context(w,second),'treaty').choices.find(q=>q.key==='quay');
  assert(command(w,second.id,{kind:'choice',npc:'oda',choice:row.id}).ok);
  const vote=ask('oda','treaty','road'),peer=structuredClone(w.treaty.members.p2);
  nap('oda');
  const panel=show({npc:'oda',topic:'treaty'});
  assert.match(panel,/Your household’s vote.*One vote per household/);
  assert.doesNotMatch(panel,/class="speech"/);
  assert(urgent(w,p,'oda',vote));
  assert.match(act(vote).message,/Your household chose/);
  assert.equal(w.treaty.members.p1.vote,'road');
  assert.deepEqual(w.treaty.members.p2,peer);
  assert.equal(w.treaty.members.oda,undefined);
  act(vote,false);
});

test('Only a completed supply run reaches the stall ledger. A worker can come back empty-handed.',t=>{
  const {w,p,report}=visit(t),site='crossing';
  place(p,PLACES[site]);
  const recent=()=>happenings(w,p).map(q=>q.text).join(' ');
  const next=()=>outlook(w,p).map(q=>q.text).join(' ');
  const post={action:'seek',label:'To Greywood Camp',point:{...PLACES.camp}};
  w.postTraffic={ivo:post};
  assert.match(next(),/Ivo went to fetch timber/);
  assert.doesNotMatch(recent(),/Ivo/);
  const key=panelStateKey(w,p,'market');
  post.action='bring';post.point.freight='wood';
  assert.notEqual(panelStateKey(w,p,'market'),key);
  assert.match(report(),/Ivo is bringing back timber/);
  assert.doesNotMatch(recent(),/Ivo/);
  delete post.point;
  post.action='rest';post.supplied='camp';
  assert.match(recent(),/Ivo brought 1 timber from Greywood Camp/);
  assert.match(response(w,p,'ivo').word,/1 timber back from Greywood Camp/);
  assert.doesNotMatch(next(),/Ivo/);
  const crew=w.consumption[site]={purpose:'drying racks',key:'fish',used:2,wanted:2,food:'bread',local:12};
  assert.match(report(),/Local households paid the stall 12 crowns/);
  crew.local=-1;
  assert.match(report(),/The stall paid local hands 1 crown\./);
  delete post.supplied;
  post.action='glean';post.point={...PLACES.camp};
  assert.match(next(),/Ivo went to gather barley/);
  delete post.point;
  post.action='rest';post.report='Another pair of hands got to the barley first.';
  assert.match(recent(),/Ivo said “Another pair of hands/);
  place(p,PLACES.camp);
  assert.doesNotMatch(report()+recent(),/Ivo said/);
});

test('News and the stall follow a flooded wagon. Only the sender expects payment or returned goods.',t=>{
  const {w,p,report:board,act}=visit(t),peer=addPlayer(w,'p2');
  w.weather='storm';
  const q=w.caravan;
  place(p,PLACES[q.route[0]]);
  place(peer,p);
  p.bag[q.key]++;
  const held=p.bag[q.key],budget=p.bag.coin;
  const status=()=>panelStateKey(w,p,'market');
  const news=id=>{
    const v=project(w,id);
    return outlook(v,v.players[id]).find(item=>/wagon/i.test(item.title));
  };
  const request=freightQuote(w,p);
  act({kind:'freight',...request});
  const amount=request.price+' crowns on delivery';
  assert(news(p.id).text.includes(amount));
  assert(!news(peer.id)?.text.includes(amount));
  const departure=status();
  function move(at){
    w.dayTime=w.tick=at;
    advanceCaravan(w);
  }
  move(20);
  assert.equal(status(),departure);
  do move(w.tick+20);while(!caravanAt(w).stranded&&w.tick<4240);
  assert(caravanAt(w).stranded);
  const stuck=status();
  assert.notEqual(stuck,departure);
  assert.equal(news(p.id).target.id,'falls');
  assert.match(board(),/King’s Ford.*Bring 1 rope.*before 01:00/);
  move(4260);
  assert.notEqual(status(),stuck);
  assert.match(board(),/Wagon returning.*back in your pack/);
  assert.match(news(p.id).text,/No payment/);
  assert.doesNotMatch(news(peer.id).text,/your pack|No payment|crowns/i);
  assert.equal(news(p.id).target.id,q.route[0]);
  assert.equal(p.bag[q.key],held-1);
  move(5900);
  assert(q.recalled&&q.arrived);
  assert.equal(p.bag[q.key],held);
  assert.equal(p.bag.coin,budget);
  assert.equal(news(p.id),undefined);
  assert.match(board(),/The wagon turned back/);
  assert.doesNotMatch(board(),/No payment|on delivery/);
});

test('A sleeping keeper or traveller ignores stale controls. The same visit works after waking',t=>{
  const {w,p,show,act}=visit(t);
  const c=w.carriers.find(c=>c.trip?.meters>=28);
  place(p,carrierSpot(w,c));
  const lesson={kind:'road',id:c.trade,action:'learn',day:w.day};
  const key=panelStateKey(w,p,'workshops');
  assert(schedule(w,c,p).canLearn);
  w.sleeping=[c.trade];w.workshopWake={[c.trade]:250};
  assert.notEqual(panelStateKey(w,p,'workshops'),key);
  assert(!schedule(w,c,p).canLearn);
  const wait=show({trade:c.trade,topic:'learn'});
  assert.match(wait,/is asleep.*Try around 09:00/);
  assert.doesNotMatch(wait,/class="speech"|Walk with |Buy goods/);
  act(lesson,false);
  w.sleeping=[];
  act(lesson);act({...lesson,action:'leave'});
  place(p,ISLANDS.roads.goal);p.coasts.push('roads');
  const q=seaVisit(w,p,'roads').choices.find(q=>!q.disabled);
  const read={kind:'straits',id:'roads',choice:q.id};
  w.ensemble={maud:{site:'roads',action:'sleep',until:500}};
  assert.match(interactions(w,p).find(q=>q.kind==='sound').label,/Maud · sleeping/);
  assert.equal(seaObjective(w,p).text,'Try Maud around 10:00');
  assert.match(show({island:'roads',npc:'maud'}),/Maud is asleep.*Try around 10:00/);
  act(read,false);
  const prior=panelStateKey(w,p,'talk');
  w.ensemble.maud={site:'roads',action:'sit',status:'Resting',unavailable:true};
  assert.notEqual(panelStateKey(w,p,'talk'),prior);
  const quiet=show({island:'roads',npc:'maud'});
  assert.match(quiet,/Maud is resting/);
  assert.doesNotMatch(quiet,/class="speech"|survivors|died|Take a copy/);
  act(read,false);
  delete w.ensemble;
  act(read);
});

test('A missed ferry shift never advances the other person’s cart or pays for an absent driver',t=>{
  const {w,p,act}=visit(t);
  act({kind:'trial',id:'ferry'});
  const crew=['mara','ivo'];
  w.trial.crew=crew;
  w.trial.carts=crew.map((who,i)=>({who,at:(20+7*i)*HZ}));
  w.unavailable=['mara'];
  assert.match(trialGoal(w,p).text,/1 on the road/);
  for(const tick of [20*HZ,27*HZ-1]){
    w.tick=w.dayTime=tick;
    stepTrials(w);
    assert.equal(w.trial.saved,0);
    assert.deepEqual(w.trial.carts,[{who:'ivo',at:27*HZ}]);
    delete w.unavailable;
  }
  w.tick=w.dayTime=27*HZ;
  stepTrials(w);
  assert.equal(w.trial.saved,2);
  assert.deepEqual(w.trial.carts,[]);
});

test('The pier and the keeper describe the same pending work. Another delivery can spend the berth premium.',t=>{
  const {w,p,show}=visit(t);
  p.coasts=['roads'];
  w.ensemble={maud:{site:'roads',action:'idle',task:'register',until:375,status:'Mending a net · 1 rope for supper',supper:true,ready:true}};
  const talk={island:'roads',npc:'maud'};
  for(const [where,panel] of [['dock',{page:'quay'}],['goal',talk]]){
    place(p,ISLANDS.roads[where]);
    const text=show(panel).replace(/<[^>]*>/g,'');
    assert.match(text,/Mending a net .*1 rope for supper by 09:30/);
    assert.match(text,/Berth ready/);
  }
  const prior=panelStateKey(w,p,'talk');
  delete w.ensemble.maud.ready;
  assert.notEqual(prior,panelStateKey(w,p,'talk'));
  assert.doesNotMatch(show(talk),/Berth ready/);
  assert.match(show(talk),/Mending a net/);
});

test('Both island records carry the inquiry through a lost speaker. An oral quote expires and a bond returns once.',t=>{
  const {w,p,show,act}=visit(t);
  const atQuay=()=>{
    place(p,PLACES.harbour);
    return ['journal','ferry'].map(page=>show({page}).replace(/<[^>]*>/g,' '));
  };
  for(const text of atQuay()){
    assert.match(text,/Tern never returned.*fourteen people as missing/i);
    assert.match(text,/South Roads/);
  }
  p.coasts=['roads','arch','light','green','salt'];
  const original=p.bag.coin;
  const read=(id,key)=>{
    const q=seaVisit(w,p,id).choices.find(r=>r.key===key);
    assert(q&&!q.disabled,id+' · '+key);
    return {kind:'straits',id,choice:q.id};
  };
  const flags={};
  for(const [id,npc,key,book] of [['roads','maud','bond','customs roll'],['arch','soren','crew','pilot’s log']]){
    place(p,ISLANDS[id].goal);
    const quote=read(id,key),before=panelStateKey(w,p,'talk');
    flags[npc]={site:id,deceased:true};
    w.ensemble=flags;
    assert.notEqual(before,panelStateKey(w,p,'talk'));
    act(quote,false);
    assert.equal(interactions(w,p).find(q=>q.kind==='sound').label,'Read the '+book);
    const html=show({island:id,npc});
    assert.doesNotMatch(html,/class="speech"|Ask Soren|Speak to|Maud returns/);
    assert(html.includes(book));
    if(id==='roads')assert.equal(seaObjective(w,p).text,'Read the '+book);
    assert.doesNotMatch(act(read(id,key)).message,/Maud puts|Soren backs|He taps/);
  }
  assert(p.bag.coin<original);
  for(const [id,key] of [['light','order'],['green','voices'],['salt','weight']]){
    place(p,ISLANDS[id].goal);act(read(id,key));
  }
  assert.doesNotMatch(seaGoal(w,p).text,/Maud|Soren/);
  place(p,ISLANDS.arch.goal);
  assert.equal(seaGoal(w,p).site,'roads');
  assert.equal(seaObjective(w,p).point,ISLANDS.arch.goal,'the nearby pilot’s log can settle the call');
  assert.equal(seaObjective(w,p).text,'Read the pilot’s log');
  assert.equal(seaObjective(w,{...p,cargo:{to:'arch'}}).point,ISLANDS.arch.dock);
  assert.doesNotMatch(act(read('arch','guide')).message,/Maud|Soren/);
  place(p,ISLANDS.roads.goal);
  const sign=read('roads','pilot');
  assert.doesNotMatch(act(sign).message,/Maud|Soren/);
  assert.equal(p.bag.coin,original);
  act(sign,false);
  assert(validStraits(w,p));
  assert.equal(p.straits.ending.ending,'pilot');
  for(const text of atQuay()){
    assert.doesNotMatch(text,/fourteen people as missing|cutter returned|came back with no salt/i);
    assert(text.includes(seaGoal(w,p).title));
  }
});

for(const [site,id,name] of [['mine','ferrin','Ferrin'],['ruins','sedge','Sedge']]){
  test('No rescue, expenditure or award after losing '+name+'. The bell order still opens the archive.',t=>{
    const {w,p,show,act}=visit(t);
    p.story.opening='cart';
    const approach=key=>place(p,stationPoint(site,plan(w.seed,site).stations.find(q=>q.id===key)));
    approach('worker');
    const before=panelStateKey(w,p,'map');
    assert(interactions(w,p).some(q=>q.id==='worker'));
    w.ensemble={[id]:{site,deceased:true}};
    assert.notEqual(panelStateKey(w,p,'map'),before);
    assert(!interactions(w,p).some(q=>q.id==='worker'));
    assert.match(hallGoal(w,p).text,/Sound/);
    for(const method of ['guide','bread','salve'])act({kind:'station',id:'worker',method},false);
    const journal=show({page:'journal'});
    assert(journal.includes(name+' died in the refuge.'));
    assert(!journal.includes('saw '+name));
    for(const key of [...peal(w.seed,site),'relic']){
      approach(key);
      act({kind:'station',id:key});
      w.tick=p.until;
    }
    assert.deepEqual(p.artifacts,[site]);
    assert(!w.halls[site].rescued);
    assert.equal(p.stats.rescue,0);
  });
}

test('Local news follows a public purchase, two competing shifts and new stock. Remote charts omit live work and withdrawals.',t=>{
  const {w,p,show,report}=visit(t);
  place(p,PLACES.hill);
  const site='hill',m=w.market[site];
  Object.assign(m,{grain:10,wool:3,rope:4,bread:3});
  w.ensemble={dena:{site,action:'idle',task:'haul',until:505},lev:{site,action:'idle',task:'mill',until:505}};
  const market=()=>show({page:'market'});
  const map=good=>overland({w,p},mapReading(w,p,{layer:'trade',good,selected:site}));
  const news=()=>outlook(w,p).map(q=>q.title+' '+q.text).join(' ');
  const results=()=>happenings(w,p).map(q=>q.text).join(' ');
  assert.match(market(),/3 rope and 2 flatbread if supplies last/);
  assert.match(map('grain'),/Dena and Lev may use 4 barley/);
  assert.doesNotMatch(map('iron'),/Dena|Lev/);
  const key=panelStateKey(w,p,'market');
  w.postTraffic={oda:{drew:'grain'}};
  assert.notEqual(panelStateKey(w,p,'market'),key);
  m.grain--;
  assert.match(news(),/Dena and Lev need 1 more barley.*Oda took 1 barley.*Enough for one shift/);
  assert.match(market(),/Dena and Lev need 1 more barley/);
  assert.match(report(),/Oda took 1 barley.*barley straw and wool.*4 barley and 1 wool.*6 barley and 2 wool/);
  assert.match(map('rope'),/Dena and Lev need 1 more barley/);
  assert.doesNotMatch(map('grain'),/Oda took/);
  assert.doesNotMatch(results(),/Dena supplied|Lev supplied/);
  m.grain++;
  assert(!shifts(w,site).warning);
  assert.doesNotMatch(news(),/need 1 more|Enough for one shift/);
  m.wool--;
  assert.match(news(),/Dena needs 1 more wool/);
  assert.doesNotMatch(news(),/Oda took/);
  m.rope=6;
  assert.doesNotMatch(market(),/Dena needs 1 more wool/);
  assert.match(report(),/Dena may stop/);
  Object.assign(m,{grain:7,wool:3,rope:4,bread:5});
  w.ensemble.dena={site,action:'idle',task:'',missed:'grain'};
  w.ensemble.lev={site,action:'idle',task:'',finished:true};
  assert.match(results(),/Oda took 1 barley.*Dena stopped.*Lev supplied 2 flatbread/);
  assert.match(report(),/Dena needs a stall with 8 barley and 3 wool/);
  assert.match(map('grain'),/Dena stopped/);
  place(p,PLACES.camp);
  assert.doesNotMatch(results()+market()+report(),/Oda took|Dena stopped/);
  assert.doesNotMatch(map('grain'),/Oda took|Dena stopped/);
});

test('A second seller cannot fill a gap twice, even at an unchanged price. A normal sale stays available.',t=>{
  for(const key of ['grain','wool']){
    const {w,p,show,act}=visit(t),other=addPlayer(w,'p2'),site='hill';
    const m=w.market[site];
    Object.assign(m,{grain:10,wool:3,rope:4,bread:3});
    m[key]--;
    for(const player of [p,other]){place(player,PLACES.hill);player.bag[key]=1;}
    w.ensemble={dena:{site,action:'idle',task:'haul',until:505},lev:{site,action:'idle',task:'mill',until:505}};
    const markup=()=>show({page:'market'});
    const q=restockQuote(w,p,site);
    assert.deepEqual(q,{...lotQuote(w,p,site,key,'sell',1),shift:505});
    const field=markup().match(/data-value="([^"]+)" class="">Sell 1 (barley|wool) for (\d+) crowns/);
    assert(field);
    assert.equal(Number(field[3]),q.price);
    const shown=JSON.parse(field[1].replaceAll('&quot;','"'));
    assert.deepEqual(shown,q);
    assert(Object.keys(shown).length<=12&&JSON.stringify(shown).length<700);
    act({...q,shift:506},false);
    act({...q,side:'buy',price:lotQuote(w,p,site,key,'buy',1).price},false);
    const before=[m.coin,m[key],other.bag.coin];
    assert(command(w,other.id,restockQuote(w,other,site)).ok);
    assert.deepEqual([m.coin,m[key],other.bag.coin,other.bag[key]],[before[0]-q.price,before[1]+1,before[2]+q.price,0]);
    const regular=lotQuote(w,p,site,key,'sell',1);
    assert.equal(regular.price===q.price,key==='grain');
    assert.match(act(shown,false).message,key==='grain'?/shift changed/:/price changed/);
    assert(!restockQuote(w,p,site));
    assert.doesNotMatch(markup(),/>Sell 1 (barley|wool) for/);
    act(regular);
    const sent=[],signals=playSignals({event:(...args)=>sent.push(args)});
    signals.begin();signals.took(shown.kind,false);signals.took(shown.kind,true);signals.took('shift',true);
    assert.deepEqual(sent,[['refused',{kind:'deal'}],['action',{kind:'deal'}]]);
  }
});

test('With staggered work, the next deadline belongs to the first shift that would run short',t=>{
  const {w,p,show}=visit(t),site='hill',m=w.market.hill;
  place(p,PLACES[site]);p.bag.grain=4;
  Object.assign(m,{grain:9,wool:3,rope:4,bread:3});
  w.ensemble={dena:{site,task:'haul',until:755},lev:{site,task:'mill',until:505}};
  const stall=()=>show({page:'market'});
  const headline=()=>outlook(w,p).find(q=>q.title.startsWith('Dena and Lev'));
  assert.equal(restockQuote(w,p,site).shift,755,'the first shift can finish with what it has');
  assert.match(stall(),/1 more barley for both shifts by 11:01/);
  assert.equal(headline().when,'By 11:01');
  m.grain=7;
  assert.equal(restockQuote(w,p,site).shift,505);
  assert.equal(restockQuote(w,p,site).amount,3,'the shortcut offers the whole deficit');
  assert.match(stall(),/3 more barley for both shifts\. 1 barley by 10:01, the rest by 11:01/);
  assert.equal(headline().when,'1 barley by 10:01');
  m.wool=0;
  assert.equal(headline().when,'1 barley by 10:01','Lev has no deadline for wool');
  assert(!restockQuote(w,p,site));
});

test('One barley can cover an earlier shift even when the stall or seller cannot cover both',t=>{
  const {w,p,show,act}=visit(t),site='hill',m=w.market.hill;
  place(p,PLACES[site]);
  Object.assign(m,{grain:7,wool:3,rope:4,bread:3});
  w.ensemble={dena:{site,task:'haul',until:755},lev:{site,task:'mill',until:505}};
  const offer=()=>restockQuote(w,p,site);
  p.bag.grain=1;
  const q=offer();
  assert.deepEqual(q,{...lotQuote(w,p,site,'grain','sell',1),shift:505,later:755});
  assert.match(show({page:'market'}),/Sell 1 barley for \d+ crowns/);
  assert(Object.keys(q).length<=12&&JSON.stringify(q).length<700);
  // Another seat can supply the last two or cancel the second shift's
  // demand. The price is still correct, but this is no longer a part sale.
  m.rope=6;
  assert.deepEqual(offer(),{...lotQuote(w,p,site,'grain','sell',1),shift:505});
  assert.match(act(q,false).message,/shift changed/);
  m.rope=4;
  p.pact={key:'grain',units:1,held:8,site:'mill'};
  assert(!offer());act(q,false);
  p.bag.grain=2;
  assert.deepEqual(offer(),q);
  p.pact=null;
  p.bag.grain=3;
  assert.equal(offer().amount,3);
  act(q,false);
  m.coin=q.price-1;
  assert(!offer());
  m.coin=q.price;
  assert.deepEqual(offer(),q);
  act(offer());
  assert.equal(m.grain,8);assert.equal(m.coin,0);assert.equal(p.bag.grain,2);
  assert.match(show({page:'market'}),/2 more barley for both shifts by 11:01/);
  assert(!offer());
  m.coin=40;
  assert.deepEqual(offer(),{...lotQuote(w,p,site,'grain','sell',2),shift:755});
  act(q,false);
  act(offer());
  assert.equal(m.grain,10);
  assert(!shifts(w,site).warning);assert(!offer());
});

test('Every forecast agrees with handing the shelves to the baker and boatwright in time order',()=>{
  const w=createWorld({difficulty:'hearth',seed:258}),p=addPlayer(w,'p1');
  const site='hill',stall=w.market[site];
  Object.assign(p.bag,{grain:10,wool:10});place(p,PLACES[site]);
  // Independent replay of the published recipes. The test does not call
  // the planner or its eligibility check when deciding who can finish.
  for(const [bake,twist] of [[505,505],[505,755],[755,505]]){
    w.ensemble={dena:{site,task:'haul',until:twist},lev:{site,task:'mill',until:bake}};
    for(const bread of [3,5])for(const rope of [4,6]){
      const jobs=[];
      if(bread<5)jobs.push({at:bake,wool:0});
      if(rope<6)jobs.push({at:twist,wool:1});
      jobs.sort((a,b)=>a.at-b.at);
      for(let grain=0;grain<=12;grain++)for(let wool=0;wool<=5;wool++){
        Object.assign(stall,{bread,rope,grain,wool});
        const missingAt=(barley=grain,fleece=wool)=>{
          for(const job of jobs){
            if(barley<8||job.wool&&fleece<3)return job.at;
            barley-=2;fleece-=job.wool;
          }
        };
        const when=missingAt(),r=shifts(w,site),q=restockQuote(w,p,site,r);
        assert.equal(!!r?.warning,!!when);
        if(!when){assert(!q);continue;}
        assert.equal(r.until,clockAt(w,when));
        let repair;
        for(let n=1;n<=6&&!repair;n++){
          if(!missingAt(grain+n,wool))repair=['grain',n];
          if(!missingAt(grain,wool+n))repair=['wool',n];
        }
        // A load holds six. A smaller trip is useful only when it
        // completely funds the earlier shift and barley is the only gap.
        if(!repair&&wool>=3){
          for(let n=1;n<=6&&!repair;n++){
            const next=missingAt(grain+n,wool);
            if(next>when)repair=['grain',n];
          }
          if(repair)assert.equal(q?.later,Math.max(bake,twist));
        }
        assert.deepEqual(q&&[q.key,q.amount],repair);
      }
    }
  }
});

test('The shortcut requires a complete fix, spare goods, time and a solvent stall',t=>{
  const {w,p,act}=visit(t),site='hill',m=w.market[site];
  place(p,PLACES.hill);p.bag.grain=2;
  Object.assign(m,{grain:8,wool:2,rope:4,bread:3});
  w.ensemble={dena:{site,action:'idle',task:'haul',until:505},lev:{site,action:'idle',task:'mill',until:505}};
  const button=()=>restockQuote(w,p,site);
  assert(!button());
  assert.match(shifts(w,site).line,/2 more barley and 1 more wool/);
  m.wool++;
  const old=button();
  assert.equal(old.amount,2);
  p.bag.grain=1;assert(!button());p.bag.grain++;
  p.pact={key:'grain',units:1,held:8};assert(!button());p.pact=null;
  p.tradeSlip={key:'grain',amount:2,sold:0,to:'fort'};assert(!button());delete p.tradeSlip;
  m.coin=old.price-1;assert(!button());m.coin++;
  assert.deepEqual(button(),old);
  w.tick=w.dayTime=505;
  assert(!button());act(old,false);
});

test('The shortage shortcut cannot count the same stock for a signed job and a tracked load',t=>{
  const {w,p,act}=visit(t),site='hill';
  place(p,PLACES[site]);
  Object.assign(w.market[site],{grain:9,wool:3,rope:4,bread:3});
  w.ensemble={dena:{site,task:'haul',until:505},lev:{site,task:'mill',until:505}};
  const offer=()=>restockQuote(w,p,site);
  p.pact={site:'mill',key:'grain',units:2,held:8};
  p.tradeSlip={key:'grain',from:'camp',to:'fort',amount:2,sold:0,earned:0,day:1,price:4,estimate:7};
  p.bag.grain=5;
  const price=offer();
  assert.equal(price.amount,1);
  p.bag.grain--;
  assert(!offer(),'two unassigned units cannot cover both commitments');
  act(price,false);
  p.tradeSlip.to=site;
  assert(offer(),'a delivery to this stall also counts against the tracked load');
  p.tradeSlip.to='fort';
  p.bag.grain++;
  p.bought['mill/grain']=3;
  assert.equal(deliveryStock(p,'mill','grain'),2);
  assert(!offer(),'only the grain promised to the mill could be sold');
  act(price,false);
  delete p.bought['mill/grain'];
  p.pact.site=site;
  p.bought['hill/grain']=3;
  assert(offer(),'selling back a local purchase keeps the outside grain eligible');
  act(offer());
  assert.equal(deliveryStock(p,site,'grain'),2);
  assert.equal(p.bag.grain,4);
  assert.equal(p.tradeSlip.split,undefined);
});
