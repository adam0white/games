// The tutorial has its own folio. Read the same map, prices and supplies
// as the campaign, without handing a button to the live command dispatcher.
import { panelKeys } from './input.js';
import { frame, pages, nav } from './folio.js';
import { button, esc, icon } from './icons.js';
import { illustrate, itemIcon } from './goods-art.js';
import { packPage } from './inventory.js';
import { stallChoices, rideMenu } from './ride-copy.js';
import { atlas } from './chart.js';
import { mapReading } from './overland.js';
import { localPrice, priceBook } from './price-book.js';
import { loadResult } from './economy.js';
import { clockAt } from './mechanics.js';
import { GOODS, goods } from './progress.js';
import { PLACES, siteAt } from './valley.js';
import { shifts, reserve } from './shifts.js';
import { rideSkills, chooseSkill, practiceTraveller } from './ride-skills.js';

const sections=[
  ['Today','pause'],['Journal','journal','outlook'],['Pack','pack'],
  ['Skills','skills'],['Trade','market','prices'],['Map','map'],
];
const stops=['camp','hill'];
const keyFor={KeyM:'map',KeyB:'pack',KeyN:'journal',KeyI:'skills'};
const extra={outlook:'journal',prices:'market'};
const buttonFor=(id,label,ico,css)=>button('ride',label,{icon:ico,value:id,css});
const back=label=>button('close',label,{icon:'back',css:'mainBtn'});
const title=(place,label)=>'<div class="locationTitle"><h3>'+esc(place)+'</h3><span>'+esc(label)+'</span></div>';
const text=line=>'<p>'+esc(line)+'</p>';
const coins=n=>'<span data-plain>'+itemIcon('coin')+n+' <span class="coinUnit">'+(n===1?'crown':'crowns')+'</span></span>';
const quoteRow=(key,n)=>'<div><dt>'+key+'</dt><dd>'+n+'</dd></div>';

// The order of first use differs from the fixed positions on the HUD.
// A chapter jump catches up. A replay keeps familiar tools available.
export const discovery={walk:'pause',mara:'journal',call:'map',face:'pack',market:'market',result:'skills'};
export function reveal(stage,opened){
  const page=discovery[stage==='offer'?'market':stage];
  if(!page)return;
  for(const key of Object.values(discovery)){
    opened.add(key);
    if(key===page)return;
  }
}

function quest({stage,m,practice}){
  const home=m.stage==='home',packed=m.carried>=4,atStall=['market','offer'].includes(stage);
  if(['walk','talk'].includes(stage))return title('Mara’s errand','Following')+text('Meet Mara by the campfire.');
  const next=home?'Delivered to Mara':stage==='choice'?'Decide on the fifth sack':packed?'Return to Mara at Greywood Camp':
    atStall?'Buy 4 barley from Oda':'Ride to Lambing Hill';
  const action=home?nav('outlook','Read the news'):
    packed?nav('pack','See supplies'):atStall?nav('market','See the stall'):
    practice.opened.has('map')?nav('map','Show on map'):'';
  return title('Mara’s errand',home?'Complete':'Following')+
    '<article class="mapDeal"><h3>'+icon(home?'check':'flag')+next+'</h3>'+
    text(home?'The mare has her feed.':'Mara promised to buy four sacks of barley from Oda for her mare. Keep the change.')+
    (action?'<div class="line">'+action+'</div>':'')+'</article>';
}

function news({w,m}){
  const report=shifts(w,'hill','grain');
  const line=report?.receipt||m.withdrawal||'Lev bakes flatbread. Dena twists rope from barley straw and wool.';
  const stock=w.market.hill.grain+' barley left at the stall.';
  const rule='Workers leave '+reserve('grain')+' for the kitchen. Buyers can take the last sack.';
  return title('Lambing Hill',report?.receipt?'End of shift':'This morning')+
    text(line)+text(stock)+(report?.receipt?text(rule):'');
}

// Take a copy at each stop. The practice clock can advance at the stall
// while the kitchen back at camp keeps working out of sight.
export function noteStop(prices,w){
  const p=w.players.p1;
  for(const key of goods){
    const q=localPrice(w,p,key);
    if(!q)continue;
    if(!prices.has(key))prices.set(key,new Map());
    prices.get(key).set(q.site,{...q,time:clockAt(w,w.tick)});
  }
}

function example(list,good){
  const homeward=good==='grain';
  const [from,to]=homeward?[list[1],list[0]]:list;
  const next=good==='salve'?'grain':'salve';
  const compare=button('compare','Compare '+GOODS[next].name.toLowerCase(),{value:next});
  if(!from?.buy||!to?.sell)return compare;
  const gain=to.sell-from.buy;
  const trip=homeward?'Buy 1 at Lambing Hill → Sell at camp':'Buy 1 at camp → Sell at Lambing Hill';
  return '<div class="rideMargin"><span>'+trip+'</span>'+
    '<b>'+loadResult(gain,true)+'</b>'+
    '<small>Estimate before fares</small></div>'+compare;
}

function market({w,p,stage,m,panel,practice}){
  const all=panel.page==='prices',good=all?panel.good||'grain':'grain',here=siteAt(p);
  const rates=priceBook(w,p,good,practice.prices);
  const list=stops.map(id=>rates.find(q=>q.site===id)).filter(q=>q&&!q.unknown&&(all||q.here));
  const section=all?title(GOODS[good].name,'Practice prices'):title(PLACES[here]?.name||'On the road',here?'Local stall':'');
  const stalls=list.map(q=>'<article class="mapDeal"><h3>'+esc(all?PLACES[q.site].name:GOODS[good].name)+
    (all?'<strong>'+(q.here?'Here':'Seen '+esc(q.time))+'</strong>':'')+'</h3><dl class="mapQuotes">'+
    quoteRow('Stock',q.stock)+quoteRow('Buy 1',q.open?coins(q.buy):'Sold out')+quoteRow('Sell 1',q.bidding?coins(q.sell):'No funds')+
    '</dl></article>').join('');
  const note=here==='hill'&&!all?(stage==='choice'?'Kitchen 6 · Lev 2 · Dena 2':
    m.stage==='offer'||stage==='market'?'The next sack can cost more.':''):'';
  const route=buttonFor('stock','Trade map','map');
  const deals=!all&&stallChoices(stage,m,true);
  const tools=deals?'<div class="errandAnswers">'+deals+'</div>':
    !all&&stage==='market'?buttonFor('arrive','Talk to Oda','talk','mainBtn'):'';
  const board=section+'<div class="rideQuotes">'+(stalls||text('Trade at a village stall.'))+'</div>';
  if(all)return board+'<div class="line">'+example(list,good)+route+'</div>';
  return '<div class="rideStall"><div>'+board+(note?text(note):'')+
    '</div><div>'+tools+route+'</div></div>';
}

function mapPage(app,goal,canFollow){
  const {w,p,panel,practice}=app;
  const reading=mapReading(w,p,panel,{site:goal},practice.prices);
  reading.sites=stops.map(id=>PLACES[id]);
  const [camp,hill]=reading.sites;
  reading.inset={x:(camp.x+hill.x)/2,z:(camp.z+hill.z)/2,span:168};
  const {trade,selected,values,route,here}=reading;
  const choosing=panel.chooseStop&&selected!==goal;
  const markers=stops.map(id=>button('ride','<span>'+esc(PLACES[id].name)+'</span>'+
    (trade?'<b>'+values[id]+'</b>':id===here?'<small>Here</small>':panel.chooseStop&&id===goal?'<small>Mara</small>':''),
    {value:id,active:id===selected,icon:id===goal?'flag':'marker'})).join('');
  const key=trade?esc(GOODS[reading.good].name)+' · Last seen stock':'<i class="arrowSelf"></i> You';
  const length=choosing?'Choose Mara’s stop':route?Math.ceil(route.meters)+' m by road':'You are here';
  const handle=choosing?'':canFollow&&selected===goal?buttonFor('follow','Set route','compass','mainBtn'):
    selected!==goal?buttonFor(goal,'Show route','compass'):back('Resume');
  return {reading,html:'<div class="landMap"><div class="mapPlate"><canvas aria-label="Practice route between Greywood Camp and Lambing Hill"></canvas></div>'+
    '<div class="mapStop"><p class="mapHere">'+key+'</p>'+markers+
    '<div class="rideRoute">'+(trade?'':text(length))+handle+'</div></div></div>'};
}

export function rideBook(node,{close,follow,mark}){
  const practice={opened:new Set(['pause'])};
  let app;
  const allowed=page=>practice.opened.has(extra[page]||page);
  const key=code=>allowed(keyFor[code])?keyFor[code]:null;
  const traveller=p=>allowed('skills')?practiceTraveller(p,practice):p;
  node.addEventListener('keydown',panelKeys);
  function show(page,context,details={}){
    if(!allowed(page))return;
    if(context)app={...context,practice,settings:{get:name=>practice[name]}};
    app.panel={page,...details};
    if(page==='pack')app.panel.item='grain';
    if(page==='map')openMap();
    draw(details.chooseStop?{do:'ride',value:'camp'}:null);mark('view-'+page);
  }
  function openMap(){
    const {panel,m}=app;
    panel.selected||=m.stage==='result'||m.stage==='home'?'camp':'hill';
    panel.good||='grain';panel.metric='stock';
  }
  function draw(focus){
    const {panel,stage,m}=app,{page}=panel;
    practice.sections=sections.filter(g=>allowed(g[1]));
    practice.feed=m.stage==='home'&&m.carried===1&&!m.missed;
    practice.reserved=m.stage!=='home'&&m.carried>=4?4:0;
    const goal=m.stage==='result'||m.stage==='home'?'camp':'hill';
    const canFollow=['face','ride','homeward'].includes(stage);
    const map=page==='map'?mapPage(app,goal,canFollow):null;
    const body=map?map.html:page==='pause'?rideMenu(app):page==='journal'?quest(app):page==='outlook'?news(app):
      page==='pack'?packPage(app):page==='skills'?rideSkills(app):market(app);
    node.hidden=false;node.dataset.page=page;
    node.parentElement.dataset.stage=page==='pause'?'parts':stage;
    node.innerHTML=frame(app,pages[page][1],body);
    illustrate(node);
    if(map)atlas(node.querySelector('canvas'),app.w,app.p,{site:goal},map.reading,place);
    const target=focus&&Array.from(node.querySelectorAll('button')).find(b=>b.dataset.do===focus.do&&b.dataset.value===focus.value);
    (target||node.querySelector('h2')).focus({preventScroll:true});
    if(target)target.scrollIntoView({block:'nearest'});
  }
  function place(value){
    if(!stops.includes(value))return;
    app.panel.selected=value;
    draw({do:'ride',value:app.panel.chooseStop&&value==='camp'?'follow':value});
  }
  function reset(){
    for(const k of Object.keys(practice))if(k!=='opened')delete practice[k];
    hide();
  }
  function hide(){app=null;node.hidden=true;node.replaceChildren();}
  function shortcut(page,{stage,m,w,settings,chapter,fromGuide,inGame,chooseStop}){
    if(!practice.packView)practice.packView=settings.get('packView');
    const p=w.players.p1;
    show(page,{stage,m,w,chapter,fromGuide,inGame,p:traveller(p)},chooseStop?{selected:'hill',chooseStop}:{});
  }
  node.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!app||!b||b.disabled)return;
    const {do:id,value}=b.dataset,{panel}=app;
    // Only campaign-equivalent actions leave the book. Everything else
    // stays in this view, including filters and practice skills.
    if(id==='ride'&&['pause','market'].includes(panel.page)&&value!=='stock')return;
    if(id==='ride'&&panel.page==='pack'&&value==='feed')return;
    e.stopPropagation();
    if(id==='close')return close();
    if(id==='panel')return show(value);
    if(id==='compare')return show('prices',null,{good:value});
    if(id==='mapLayer')return show('map',null,{layer:value,good:panel.good,selected:panel.selected});
    if(id==='ride'){
      if(value==='stock')return show('map',null,{layer:'trade',good:panel.good});
      if(value==='follow')return follow();
      return place(value);
    }
    if(id==='item')panel.item=value;
    else if(id==='goods'){panel.category=value;panel.item=null;}
    else if(id==='setting'&&['packView|list','packView|icons'].includes(value))practice.packView=value.split('|')[1];
    else if(id==='inspect'||id==='study'){
      chooseSkill(app,id,value);
      app.p=practiceTraveller(app.p,practice);
    }else return;
    draw(b.dataset);
  });
  return {key,shortcut,allowed,traveller,reset,hide,opened:practice.opened,
    visit(w){noteStop(practice.prices??=new Map(),w);},
    get visible(){return !!app;},get page(){return app?.panel.page;},
    prepareRider(p){if(allowed('skills'))p.skills=practiceTraveller(p,practice).skills;}};
}
