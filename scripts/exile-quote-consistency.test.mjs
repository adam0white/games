// The old rendered action must either preserve its terms or leave the
// traveller and stall untouched. Compare the view with actual commands.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, replayCommand, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { settle, choose, move, replay } from '../experiments/exile/hf/playback.js';
import { commission, deliveryStock, lotQuote, residentSpot, response } from '../experiments/exile/frontier/economy.js';
import { openWork, reviewAction } from '../experiments/exile/frontier/contracts.js';
import { quoteGrade } from '../experiments/exile/frontier/appraisal.js';
import { marketPage, pricePage } from '../experiments/exile/frontier/stall.js';
import { localBoard } from '../experiments/exile/frontier/price-book.js';
import { searchGoal } from '../experiments/exile/frontier/supply-route.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { DAY_LENGTH, PARTY_DAY } from '../experiments/exile/frontier/mechanics.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';

const visible=html=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const place=(p,{x,z})=>Object.assign(p,{x,z});
const decode=s=>s.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&');
function action(html,pattern){
  const rows=[...html.matchAll(/<button[^>]*data-do="act" data-value="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  const row=rows.find(([,_,label])=>pattern.test(visible(label)));
  assert.ok(row,pattern);
  return JSON.parse(decode(row[1]));
}
function success(w,p,a){
  const result=command(w,p.id,a);
  assert.ok(result.ok,result.message);
  return result;
}
function refuse(w,p,a,reason){
  const before=JSON.stringify(w);
  const result=command(w,p.id,a);
  assert.equal(result.ok,false,result.message);
  assert.match(result.message,reason);
  assert.equal(JSON.stringify(w),before);
}

test('A seven-day timber quote loses its grade at the first tick after the last dawn',()=>{
  for(const dayLength of [DAY_LENGTH,PARTY_DAY]){
    const w=openValley({seed:37,difficulty:'road',...fresh,dayLength}),p=addPlayer(w,'p1');
    prime(w);
    const board=site=>{place(p,PLACES[site]);return localBoard(w,p,'wood');};
    const old=board('camp');
    w.day=8;w.tick=7*dayLength;w.dayTime=0;
    const rows=[old,...['fort','mine','marsh'].map(board)];
    assert.deepEqual(rows.map(q=>[q.buy,q.sell]),[[4,2],[7,4],[9,5],[7,4]]);
    const seenPrices=new Map([['wood',new Map(rows.map(q=>[q.site,q]))]]);
    place(p,PLACES.mill);
    const panel={page:'prices',good:'wood'},app={w,p,panel,seenPrices};
    const card=()=>visible(pricePage(app)).match(/Greywood Camp Noted Day 1.*?Mark route/)[0];
    assert.match(card(),/Asked 4 Best · Bid 2 Bad/);
    const before=panelStateKey(w,p,'prices',panel);
    w.tick++;w.dayTime++;
    assert.equal(quoteGrade(app,'wood',old,'buy'),null);
    assert.equal(quoteGrade(app,'wood',old,'sell'),null);
    assert.match(card(),/Asked 4 · Bid 2/);
    assert.doesNotMatch(card(),/Best|Good|Bad/);
    assert.notEqual(panelStateKey(w,p,'prices',panel),before,'refresh at the age boundary');
  }
});

test('After crafting with a purchase, the market order and its bearing count the same imports',async()=>{
  const game=settle({seed:87201,difficulty:'road',...fresh}),{w}=game,p=w.players.p1;
  async function act(a){
    const result=await choose(game,a);
    assert.ok(result.ok,result.message);
    if(p.until>w.tick)move(game,p.until-w.tick+1,{});
  }
  await act(lotQuote(w,p,'camp','stone','buy',1));
  await act({kind:'craft',id:'axe'});
  await act({kind:'craft',id:'stonePick'});
  assert.deepEqual([p.bag.stone,p.bought['camp/stone']],[0,1]);
  const card=()=>visible(marketPage({w,p,panel:{},seenPrices:new Map(),settings:{get:()=>'1'}}));
  assert.match(card(),/Give 2 stone · Earn 16 crowns Pack 0 · Need 3 more 0 eligible\. Excludes today’s purchases here/);
  assert.match(searchGoal(w,p,{key:'stone',target:2,site:'camp',page:'market'}).text,/Need 3/);
  await act({kind:'equip',id:p.gear.find(g=>g.type==='sword').id});
  for(const gear of p.gear.filter(g=>['axe','stonePick'].includes(g.type)))await act({kind:'salvage',id:gear.id});
  assert.deepEqual([p.bag.stone,deliveryStock(p,'camp','stone')],[2,1]);
  assert.match(card(),/Pack 2 · Need 1 more 1 eligible/);
  refuse(w,p,{kind:'order',id:commission(w,p,'camp').id},/today/);
});

function party(t,seats){
  const w=openValley({seed:37,difficulty:'road',...fresh,dayLength:PARTY_DAY});
  for(let i=1;i<=seats;i++)addPlayer(w,'p'+i);
  prime(w);
  for(let i=0;i<1120;i++)tick(w);
  for(const p of Object.values(w.players))place(p,residentSpot(w,'oda'));
  const host={dataset:{},querySelectorAll:()=>[],querySelector:k=>k==='.scroll'?{scrollTop:0}:null};
  const original=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  function show(id,reply=null){
    const view=forSeat(w,id);
    renderPanel({w:view,p:view.players[id],panel:{page:'talk',topic:'assistance',npc:'oda',reply},
      seenPrices:new Map(),acquisitions:new Map()},true);
    return host.innerHTML;
  }
  return {w,p:w.players.p1,peer:w.players.p2,show};
}

test('Reviewing a changed offer leaves the day open, and signing preserves the reviewed terms',t=>{
  const {w,p,peer,show}=party(t,2);
  const first=show(p.id);
  assert.match(visible(first),/Bring Oda 3 medicine before dawn on day 3/);
  const old=action(first,/Review job · 78 crowns/);
  assert.deepEqual(old,{kind:'contract',npc:'oda',action:'read',day:1,terms:'oda/Oda/hill/salve/3/78/100/3'});
  const {terms,...bare}=old;
  refuse(w,p,bare,/offer changed/i);
  const parts=terms.split('/');
  for(let i=0;i<parts.length;i++){
    const changed=parts.slice();
    changed[i]+='0';
    refuse(w,p,{...old,terms:changed.join('/')},/offer changed/i);
  }
  refuse(w,p,{...old,day:0},/work available/);
  place(p,PLACES.camp);
  refuse(w,p,old,/in person/);
  place(p,residentSpot(w,'oda'));
  w.unavailable=['oda'];
  refuse(w,p,old,/resting/);
  delete w.unavailable;
  const available=w.market.hill.coin;
  w.market.hill.coin=0;
  refuse(w,p,old,/work available/);
  w.market.hill.coin=available;
  success(w,peer,{kind:'help',npc:'oda',method:'help'});
  assert.equal(w.market.hill.salve,4);
  refuse(w,p,old,/offer changed/i);
  const resumed=reopen(snapshot(w));
  refuse(resumed,resumed.players.p1,old,/offer changed/i);
  const freshView=show(p.id),tap=action(freshView,/Review job · 40 crowns/);
  assert.match(visible(freshView),/Bring Oda 2 medicine before dawn on day 3/);
  const purse=p.bag.coin,till=w.market.hill.coin;
  success(w,p,tap);
  assert.deepEqual([p.pact.units,p.pact.wage,p.pact.raise,p.pact.due,p.pact.held],[2,40,52,3,0]);
  assert.deepEqual([p.bag.coin,w.market.hill.coin],[purse,till]);
  const signed=action(show(p.id),/Accept job · 40 crowns/);
  refuse(w,p,{...signed,price:78},/terms/);
  success(w,p,signed);
  assert.deepEqual([p.pact.held,p.bag.coin,w.market.hill.coin],[40,purse,till-40]);
});

test('Accepted unquoted work in an earlier recording replays with identical serialized state',async()=>{
  const old=settle({seed:37,difficulty:'road',...fresh}),current=settle({seed:37,difficulty:'road',...fresh});
  for(const game of [old,current])move(game,559,{});
  const tap={kind:'contract',npc:'mara',action:'read',day:1};
  assert.ok(replayCommand(old.w,tap).ok);
  old.record.moves.push([0,tap,true]);
  assert.ok((await choose(current,reviewAction(openWork(current.w,current.w.players.p1,'mara'),1))).ok);
  assert.deepEqual(current.w,old.w);
  const raw=exported(old.w,old.record),reopened=await replay(readJourney(raw),async()=>{});
  assert.equal(exported(reopened.w,reopened.record),raw);
});

test('A gift thank-you remains while a depleted stall withdraws the return offer',t=>{
  const {w,p,peer,show}=party(t,3);
  const result=success(w,p,{kind:'help',npc:'oda',method:'help'});
  assert.equal(result.speech,'Thank you. That saves me a long walk to the clinic. I can spare 2 wool. It’s yours to keep.');
  assert.match(visible(show(p.id,result)),/I can spare 2 wool/);
  const take=action(show(p.id),/Take 2 wool/i);
  assert.equal(take.units,2);
  for(const buyer of [peer,w.players.p3]){
    for(const key of ['salve','herb','wood','fish','bread','arrow','stone','grain']){
      const quote=lotQuote(w,buyer,'hill',key,'sell',Math.min(6,buyer.bag[key]));
      if(quote)success(w,buyer,quote);
    }
    while(w.market.hill.wool>3){
      const quote=lotQuote(w,buyer,'hill','wool','buy',1);
      if(!quote)break;
      success(w,buyer,quote);
    }
  }
  assert.equal(w.market.hill.wool,3);
  assert.equal(response(w,p,'oda').agrees,false);
  const receipt=visible(show(p.id,result));
  assert.match(receipt,/You gave Oda 1 medicine.*Thank you\. That saves me a long walk to the clinic/);
  assert.doesNotMatch(receipt,/I can spare|yours to keep/);
  assert.match(visible(show(p.id)),/I need the last 3 for the house/);
  refuse(w,p,take,/offer changed/i);
});
