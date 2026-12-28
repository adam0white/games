import { button, esc, icon } from './icons.js';
import { itemIcon } from './goods-art.js';
import { SITES_LIST, PLACES, placeNote, siteAt, nearestSite, distance } from './valley.js';
import { TRADE_SITES, openSlip, lotQuote } from './economy.js';
import { priceBook, merchantRoutes, incomingGoods } from './price-book.js';
import { GOODS, goods, funds } from './progress.js';
import { travelCost } from './life.js';
import { surveyGoal } from './survey.js';
import { HALLS } from './vaults.js';
import { itinerary } from './roadbook.js';
import { travelTime } from './journey.js';
import { direction } from './chart.js';
import { nav } from './folio.js';
import { shifts } from './shifts.js';
import { nearbyList } from './field-list.js';

const markets=new Set(TRADE_SITES);
const metrics={sell:'Sell',buy:'Buy',stock:'Stock'};
const option=(id,label,current)=>'<option value="'+id+'"'+(id===current?' selected':'')+'>'+esc(label)+'</option>';
const cash=n=>n+(n===1?' crown':' crowns');
const set=(name,value)=>button('pin',name,{value,icon:'compass'});
const row=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';

// Resolve the same market and active load for the drawing, the keyboard
// selector and the purchase. A quote does not reserve stock or move anyone.
export function mapReading(w,p,panel,goal){
  const here=siteAt(p),trade=panel.layer==='trade',slip=openSlip(p);
  const loads=!trade||slip||!markets.has(here)?[]:merchantRoutes(w,p,panel.good||'',TRADE_SITES.length);
  const good=trade?(goods.includes(panel.good)?panel.good:slip?.key||
    (!markets.has(here)?goods.find(k=>p.bag[k])||'grain':'')):'';
  const price=good?priceBook(w,p,good):[];
  const mode=good&&Object.hasOwn(metrics,panel.metric)?panel.metric:'sell';
  const leading=mode==='sell'?price.filter(q=>q.bidding):mode==='buy'?price.filter(q=>q.open).sort((a,b)=>a.buy-b.buy):
    price.slice().sort((a,b)=>b.stock-a.stock);
  const focus=trade?(slip?.key===good?slip.to:loads[0]?.to||leading.find(q=>!q.here)?.site||here||TRADE_SITES[0]):goal?.site;
  const sites=trade?SITES_LIST.filter(q=>markets.has(q.id)):SITES_LIST;
  const selected=[panel.selected,focus,nearestSite(p).site.id].find(id=>sites.some(q=>q.id===id))||sites[0].id;
  const route=itinerary(w,p,selected);
  const values={};
  if(good){
    for(const q of price){
      const unavailable=mode==='buy'&&!q.open||mode==='sell'&&!q.bidding;
      values[q.site]=unavailable?'–':String(q[mode]);
    }
  }else if(trade){
    for(const item of loads)values[item.to]='+'+item.profit;
  }
  return {here,trade,good,mode,values,sites,bell:w.marshBell?.phase,selected,route,load:loads.find(item=>item.to===selected),
    quote:price.find(q=>q.site===selected),slip,alternatives:loads.map(q=>q.to)};
}

function tools(m){
  if(!m.trade)return '';
  const choices=(m.slip||!markets.has(m.here)?'':option('','Profitable loads',m.good))+
    goods.map(k=>option(k,GOODS[k].name,m.good)).join('');
  const pick=m.trade?'<label class="mapGood">'+(m.good?itemIcon(m.good):icon('coin'))+
    '<select id="mapGood" aria-label="Goods on map">'+choices+'</select></label>':'';
  const metric=m.trade&&m.good?'<div class="mapTypes" role="group" aria-label="Map values">'+
    Object.entries(metrics).map(([value,text])=>button('mapMetric',text,{value,active:m.mode===value})).join('')+'</div>':'';
  return '<div class="mapSwitch">'+pick+metric+'</div>';
}

function scale(p,m){
  if(m.trade){
    const legend=!m.good?'Estimated profit':m.mode==='stock'?'Units in stock':m.mode==='sell'?'You receive per unit':'You pay per unit';
    return '<span class="mapUnits">'+(m.mode!=='stock'||!m.good?itemIcon('coin'):'')+legend+'</span>';
  }
  return '<span class="mapUnits">'+p.visited.length+' / '+SITES_LIST.length+' visited</span>';
}
function journey(p,{here,selected,route}){
  if(!route)return '<p class="mapHere">'+icon('marker',16)+(here===selected?'You are here':'Off the road')+'</p>';
  const feet=travelTime(p,route.meters),ride=travelTime(p,route.meters,true);
  return '<dl class="roadLength">'+row('By road',Math.ceil(route.meters)+' m')+row('Walk','~'+feet)+row('Ride','~'+ride)+'</dl>'+
    (route.note&&route.note!=='Follow the road'?'<small class="crossingNote">'+esc(route.note)+'</small>':'');
}
function mapButtons(w,p,pin,m){
  const {route,selected:id}=m;
  const fare=travelCost(w,p,id);
  const fast=fare&&!w.trial?button('act','Cart now · '+(fare.coin?cash(fare.coin):'free'),{
    value:JSON.stringify({kind:'travel',id}),icon:'horse',disabled:!funds(p.bag,fare)}):'';
  const road=route&&pin!=='road-'+id?button('pin','Follow road',{value:'road-'+id,icon:'compass',css:m.load?'':'mainBtn'}):'';
  const pointer=pin===id||pin==='road-'+id?set('Clear route',''):'';
  const stall=m.here===id&&markets.has(id)?nav('market','Open stall'):'';
  const straight=route&&!m.trade&&pin!==id?set('Direct · '+Math.ceil(distance(p,PLACES[id]))+' m '+direction(p,PLACES[id]),id):'';
  const extras=!m.trade?(['summit','falls'].includes(id)&&surveyGoal(w,p)?set('A bell above the rain','survey'):'')+
    (['mine','ruins'].includes(id)||id==='camp'&&w.built.house?
      button('pin',esc(id==='camp'?'Longhouse door':HALLS[id].name),{value:'door-'+(id==='camp'?'inn':id),icon:'gate'}):''):'';
  const all=road+pointer+stall+fast+straight+extras;
  return all?'<div class="mapWays">'+all+'</div>':'';
}

function goodsDetail(w,p,m){
  const {load,good,quote:q,slip,selected}=m;
  const outstanding=slip?.key===good;
  let content='';
  if(q){
    const open=q.open?cash(q.buy):'Sold out';
    const bid=q.bidding?cash(q.sell):'No funds';
    content='<dl class="mapQuotes">'+row('Buy',open)+row('Sell',bid)+row('Stock',q.stock)+'</dl>';
    if(outstanding&&slip.to===selected){
      const left=slip.amount-slip.sold;
      const sell=lotQuote(w,p,selected,good,'sell',left);
      content+='<p class="mapReceipt">'+left+' '+esc(GOODS[good].name)+' packed · '+
        (sell?'Bid '+cash(sell.price):'No full bid')+'</p>';
    }
  }
  if(load){
    const {bill,to,revenue,profit}=load;
    content+='<div class="mapDeal">'+
      '<h3><span>'+bill.amount+' '+esc(GOODS[bill.key].name)+'</span><strong>Est. +'+cash(profit)+'</strong></h3>'+
      '<p>'+esc(PLACES[bill.site].name)+' → '+esc(PLACES[to].name)+'</p>'+
      '<p>Buy for '+cash(bill.price)+' · Sell for '+cash(revenue)+'</p>'+
      button('loadRoute','Buy & mark · '+cash(bill.price),{value:JSON.stringify({bill,to,revenue}),icon:'basket',css:'mainBtn'})+
      '</div>';
  }else if(!good){
    content+='<p class="small">'+(!m.alternatives.length?'No profitable load fits your purse.':m.here===selected?'Choose a buyer.':'No profitable load here.')+'</p>';
  }
  const key=good||load?.bill.key;
  const count=key&&incomingGoods(w,selected,key);
  if(count){
    content+='<p class="mapArrival">'+icon('basket',16)+' '+count+' '+esc(GOODS[key].name)+' arriving</p>';
  }
  const work=key&&shifts(w,selected,key);
  if(work)content+='<p class="mapReceipt">'+esc(work.line)+'</p>';
  return content;
}

export function overland({w,p,pin},m){
  const {trade,selected,good}=m;
  const site=PLACES[selected];
  const label=trade?(good?'Market':'Destination'):'Place';
  const destination='<label class="mapPlace">'+icon('marker',19)+'<select aria-label="'+label+'" id="destination">'+
    m.sites.map(s=>option(s.id,s.name,selected)).join('')+'</select></label>';
  const lead=!trade?'<p class="siteNote">'+esc(selected==='marsh'&&m.bell?(m.bell===3?'Marsh Bell · The clinic can order food.':'Marsh Bell · Stage '+m.bell+' of 3.'):placeNote(w,p,site))+'</p>':'';
  const footer=trade?button('compare','Price list',{value:good,icon:'list'}):
    '<details class="mapLegend"><summary>Map key</summary><div>'+
    '<span><i class="arrowSelf"></i>You</span><span><i class="diamond"></i>Workshop</span>'+
    '<span><i class="wagon"></i>Caravan</span><span><i class="mapGoal"></i>Goal</span>'+
    (Object.keys(w.players).length>1?'<span><i class="arrowFriend"></i>Companion</span>':'')+
    '</div>'+nav('workshops')+'</details>';
  return '<div class="landMap"><div class="mapPlate">'+
    '<canvas id="atlas" aria-label="Alder Valley, north up. Select a place here or from the list."></canvas>'+
    '<div class="mapKey"><span>50 m · '+travelTime(p,50)+' on foot</span>'+scale(p,m)+'</div></div>'+
    '<article class="mapStop">'+tools(m)+destination+journey(p,m)+lead+(trade?goodsDetail(w,p,m):'')+
    mapButtons(w,p,pin,m)+(trade?'':nearbyList(w,p))+footer+'</article></div>';
}
