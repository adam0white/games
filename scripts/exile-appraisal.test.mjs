import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley } from '../experiments/exile/hf/host.js';
import { geography, PLACES } from '../experiments/exile/frontier/valley.js';
import { canSpare, lotQuote } from '../experiments/exile/frontier/economy.js';
import { localBoard } from '../experiments/exile/frontier/price-book.js';
import { notebook } from '../experiments/exile/frontier/notebook.js';
import { exchangeText, impression, quoteGrade } from '../experiments/exile/frontier/appraisal.js';
import { marketPage, pricePage } from '../experiments/exile/frontier/stall.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { sluicePage } from '../experiments/exile/frontier/sluice.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

function start(){
  const w=openValley({seed:258,difficulty:'winter',...fresh});
  const p=addPlayer(w,'p1');
  const panel={good:'wood',selected:'camp',layer:'trade'};
  return {w,p,panel,...notebook(w,p)};
}
test('One personal sighting distinguishes a price from an offer and expires after a week',()=>{
  const app=start(),{w,seenPrices}=app;
  const q={site:'mill',day:1,buy:8,sell:3};
  seenPrices.set('wood',new Map([['mill',q]]));
  const give=()=>exchangeText(app,'wood',{side:'give',units:2});
  assert.equal(give(),'Last shop price 8 crowns for 1');
  q.buy=0;
  assert.equal(give(),'Buyer offered 3 crowns for 1');
  w.tick=8*w.dayLength;
  assert.equal(give(),'Value unknown');
});

function observe(app,site){
  const {w,p,seenPrices}=app;
  Object.assign(p,{x:PLACES[site].x,z:PLACES[site].z});
  if(!seenPrices.has('wood'))seenPrices.set('wood',new Map());
  seenPrices.get('wood').set(site,localBoard(w,p,'wood'));
}

test('A harvest changes the estimate once, even at patch zero or after reloading mid-cut',()=>{
  const app=start(),{w,p}=app;
  const n=geography(w.seed).nodes[0];
  assert.equal(n.kind,'wood');
  Object.assign(p,{x:n.x,z:n.z+.95});
  const startTick=w.tick;
  assert.ok(command(w,p.id,{kind:'gather',key:n.key}).ok);
  app.observeTrade(w,p);
  const resumed=notebook(w,p);
  assert.equal(app.acquisitions.size,0);
  assert.ok(p.until-w.tick>0&&p.until-w.tick<60);
  const end=p.until;
  while(w.tick<end)tick(w);
  for(const book of [app,resumed]){
    book.observeTrade(w,p);book.observeTrade(w,p);
    const rows=book.acquisitions.get('wood');
    assert.equal(rows?.length,1);
    assert.equal(rows[0].units,1);
    assert.equal(rows[0].cash,0);
    assert.equal(rows[0].workMs,(end-startTick)*14_400);
  }
  assert.equal(impression(app,'wood',{side:'give'}).personal.value,.54);
});

test('The active traveller learns from completed purchases, without counting prior household totals',()=>{
  const {w,p}=start();
  p.bag.coin=100;
  const buy=()=>lotQuote(w,p,'camp','wood','buy',2);
  assert.ok(command(w,p.id,buy()).ok);
  const app={w,p,...notebook(w,p)};
  assert.equal(impression(app,'wood',{side:'receive'}).personal.value,null);
  const offer=buy();
  assert.ok(!command(w,p.id,{...offer,price:offer.price+1}).ok);
  app.observeTrade(w,p);
  assert.equal(app.acquisitions.size,0);
  assert.ok(command(w,p.id,offer).ok);
  app.observeTrade(w,p);app.observeTrade(w,p);
  const [row]=app.acquisitions.get('wood');
  assert.equal(row.cash,offer.price);
  assert.equal(row.units,2);
  assert.equal(impression(app,'wood',{side:'give',units:2}).personal.value,offer.price/2);
  p.story.generation++;
  app.observeTrade(w,p);
  assert.equal(app.acquisitions.size,0);
  assert.equal(exchangeText(app,'wood',{side:'give'}),'Value unknown');
});

test('A local lot uses the changing ask. Other stalls stay private and use only recorded prices',()=>{
  const app=start(),{w,p,panel}=app;
  p.bag.coin=100;
  const terms={side:'give',units:4,here:true};
  assert.equal(lotQuote(w,p,'camp','wood','buy',4).price,17);
  assert.equal(exchangeText(app,'wood',terms),'Stall price 17 crowns');
  assert.equal(exchangeText(app,'wood',{...terms,side:'receive'}),'Stall price 17 crowns');
  assert.equal(app.seenPrices.size,0);
  const initial=JSON.stringify(w);
  assert.doesNotMatch(marketPage(app),/grade(Bad|Good|Best)/);
  assert.equal(JSON.stringify(w),initial);
  for(const site of ['fort','mine','keep','camp'])observe(app,site);
  const label=impression(app,'wood',{side:'buy',site:'camp',total:4}).label;
  assert.match(label,/^(Best|Good)$/);
  const other={w,p,panel,...notebook(w,p)};
  assert.equal(impression(other,'wood',{side:'buy',site:'camp',total:4}).label,null);
  const record=app.seenPrices.get('wood').get('camp');
  assert.equal(quoteGrade(app,'wood',{...record,trade:'wagon'},'buy'),null);
  const read=()=>[marketPage(app),pricePage(app),overland(app,mapReading(w,p,panel,null,app.seenPrices))];
  const screens=read();
  for(const html of screens)assert.match(html,new RegExp('grade'+label));
  for(const site of ['fort','mine','keep'])w.market[site].wood=0;
  assert.deepEqual(read(),screens);
});

const visible=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
test('Donations show replacement value, warn about promises and never copy a board',()=>{
  const app=start(),{w,p}=app;
  w.built.granary=1;
  p.bag.grain=2;
  p.pact={serial:2,held:8,key:'grain',units:2,name:'Mara',site:'camp'};
  const ask=lotQuote(w,p,'camp','grain','buy',1).price;
  assert.match(marketPage(app),/data-do="readSection" data-value="kitchens"/);
  const gifts=()=>visible(marketPage({...app,panel:{section:'kitchens'}}));
  assert.match(gifts(),new RegExp('Give 1 Barley 2 in pack Stall price '+ask+' crown.*agreement','i'));
  p.bag.grain++;
  assert.doesNotMatch(gifts(),/agreement/);
  assert.equal(app.seenPrices.size,0);
  assert.equal(app.acquisitions.size,0);
});

test('Pack and prices explain estimates. Never count local purchases twice when they can travel in a load.',()=>{
  const app=start(),{w,p}=app;
  p.bag.wood=4;
  for(const site of ['fort','mine','camp'])observe(app,site);
  app.settings={get:()=>'paid'};app.panel.item='wood';
  assert.match(visible(packPage(app)),/My estimate [\d.]+ crown/);
  assert.match(pricePage(app),/data-do="readSection" data-value="value"/);
  assert.match(visible(pricePage({...app,panel:{...app.panel,section:'value'}})),/How I judge prices.*two other stalls/i);
  p.pact={held:8,key:'wood',site:'camp',units:2};
  p.bought['camp/wood']=2;
  p.tradeSlip={key:'wood',to:'fort',amount:2,sold:0};
  for(const site of [undefined,'camp','fort'])for(let held=3;held<=7;held++)for(const units of [1,2]){
    p.bag.wood=held;
    const {personal}=impression(app,'wood',{side:site?'sell':'give',total:site?50:undefined,site,units});
    const load=site==='fort'?2-units:2,local=site==='camp'?2-units:2;
    const enough=held-units-load>=2&&held-units-local>=2;
    assert.equal(canSpare(p,'wood',units,site),enough);
    assert.equal(personal.reason==='reserved',!enough,[site,held,units].join('/'));
  }
});

test('The mill shows the local lot for leaving and collecting barley, and for fuelling the ovens',()=>{
  const app=start(),{w,p}=app;
  w.tech.push('waterwheel');
  Object.assign(p,{x:PLACES.mill.x,z:PLACES.mill.z});
  p.bag.grain=3;p.bag.wood=2;w.market.mill.wood=1;
  const price=lotQuote(w,p,'mill','grain','buy',2).price;
  const read=()=>visible(sluicePage(app));
  assert.match(read(),new RegExp('Leave 2 barley Stall price '+price+' crown'));
  assert.match(read(),/Give 1 timber Stall price [\d.]+ crown/);
  const before=panelStateKey(w,p,'mill');
  p.bag.wood=0;
  assert.notEqual(before,panelStateKey(w,p,'mill'));
  assert.ok(command(w,p.id,{kind:'mill',day:w.day,revision:w.race.revision,action:'leave',count:2}).ok);
  assert.match(read(),new RegExp('Collect all Stall price '+price+' crown'));
  assert.equal(app.seenPrices.size,0);
});

test('Only a ready order can endorse a sale. One unit left on the route does not qualify as a whole load.',()=>{
  const app=start(),{p}=app;
  app.seenPrices.set('stone',new Map(['mine','mill'].map(site=>[site,{site,day:1,buy:4,sell:2,bids:[2,4]}])));
  const request=()=>visible(marketPage(app).split('class="request"')[1].split('</strong>')[0]);
  p.bag.stone=0;
  assert.doesNotMatch(request(),/Best|Good/);
  p.bag.stone=2;
  assert.match(request(),/Best/);
  p.bought['camp/stone']=1;
  assert.doesNotMatch(request(),/Best|Good/);
  p.bought['camp/stone']=0;
  p.tradeSlip={from:'mine',to:'camp',key:'stone',day:1,amount:2,sold:1,earned:4,price:7,estimate:10};
  assert.doesNotMatch(request(),/Best|Good/);
  p.tradeSlip.sold=0;p.tradeSlip.earned=0;
  assert.match(request(),/Best/);
});
