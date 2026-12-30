// Local synthetic room study. Isolate the evening-to-dawn changes on
// disposable copies. Do not insert events or additional actors in the run.
import assert from 'node:assert/strict';
import { bind } from '../experiments/exile/hf/roles.js';
import { attend } from '../experiments/exile/frontier/attendance.js';
import { dawnMarkets, TRADE_SITES } from '../experiments/exile/frontier/economy.js';
import { meals } from '../experiments/exile/frontier/marsh-bell.js';

const entries=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]));
const shelves=w=>entries(TRADE_SITES,site=>meals.map(k=>w.market[site][k]));
const total=a=>a.reduce((x,y)=>x+y,0);
const diff=(a,b)=>a.map((n,i)=>n-b[i]);

// Run just the actual dawn rule, with no player deals or deliveries.
// A full host schedules the named workers separately after the morning
// accounts. Register only that distinction on the disposable market.
function accounts(w,before,levee,pantry){
  const draft={
    day:w.day,season:w.season,weather:w.weather,lived:w.lived,hf:w.hf,market:structuredClone(before.market),
    // Storm shelter consumes a dated household order. Replay the same
    // evening orders separately in every branch, including the dry one.
    rules:w.rules,players:structuredClone(before.players),
    offers:[],consumption:{},built:{...w.built,levee},stores:{...before.stores},
    kitchens:pantry&&before.kitchens?structuredClone(before.kitchens):undefined,
  };
  bind(draft,{});
  attend(draft,{view:()=>undefined});
  dawnMarkets(draft);
  // Count the wagon separately. It is an internal transfer, not spoilage.
  const cart=draft.caravan;
  draft.market[cart.route[0]][cart.key]+=cart.count;
  return draft;
}

export function watchFood(w){
  assert.equal(w.version,10);
  let open=shelves(w),before;
  return {
    close(w){
      assert(w.dayTime===w.dayLength-1&&!before);
      const players=entries(Object.keys(w.players),id=>({story:w.players[id].story}));
      before=structuredClone({day:w.day,market:w.market,stores:w.stores,kitchens:w.kitchens,players});
    },
    dawn(w){
      assert(w.dayTime===0&&before.day+1===w.day);
      const dry=accounts(w,before,1,false);
      const unpooled=accounts(w,before,w.built.levee,false);
      const full=accounts(w,before,w.built.levee,true);
      const [close,protectedStock,weathered,shared,next]=[before,dry,unpooled,full,w].map(shelves);
      const cart=w.caravan;
      const result=entries(TRADE_SITES,site=>{
        const q=dry.consumption[site];
        const food=meals.map(k=>Number(q.food===k)),work=meals.map(k=>q.key===k?q.used:0);
        const gathered=diff(protectedStock[site],close[site]).map((n,i)=>n+food[i]+work[i]);
        const storm=diff(protectedStock[site],weathered[site]);
        const pooled=diff(weathered[site],shared[site]);
        const loaded=meals.map(k=>!cart.arrived&&cart.route[0]===site&&cart.key===k?cart.count:0);
        // HF can finish a job on the boundary tick. Preserve any difference
        // instead of silently assigning it to production or consumption.
        const boundary=diff(next[site],shared[site]).map((n,i)=>n+loaded[i]);
        const high=Object.fromEntries(Object.entries(before.market[site]).filter(([k,n])=>k!=='coin'&&n>=12));
        return {open:open[site],close:close[site],next:next[site],gathered,food,work,storm,pooled,loaded,boundary,high};
      });
      open=next;
      before=undefined;
      return result;
    },
  };
}

const reasons=['gathered','food','work','storm','pooled','loaded','boundary'];
const empty=()=>({first:0,last:0,daytime:0,...entries(reasons,()=>0),boundaryAbsolute:0});
export function foodYear(rows){
  const samples=rows.filter(r=>r.food);
  if(!samples.length)return {};
  const all=empty(),sites=entries(TRADE_SITES,empty),goods=entries(meals,empty);
  const carry={};
  for(const {day,market,food} of samples){
    for(const site of TRADE_SITES){
      const row=food[site],label='Day '+day+' at '+site;
      assert.equal(total(row.close),market.shelves[site].food,label+' before dawn');
      const breakfast=Number(!market.missed.includes(site));
      assert.equal(total(row.food),breakfast,label+' breakfast');
      if(carry[site]?.day===day)assert.deepEqual(row.open,carry[site].stock,label+' carried stock');
      carry[site]={day:day+1,stock:row.next};
      for(const [i,k] of meals.entries()){
        const delta=row.gathered[i]-row.food[i]-row.work[i]-row.storm[i]-row.pooled[i]-row.loaded[i];
        assert.equal(row.close[i]+delta+row.boundary[i],row.next[i],label+' '+k);
        for(const part of [all,sites[site],goods[k]]){
          if(day===samples[0].day)part.first+=row.open[i];
          if(day===samples.at(-1).day)part.last+=row.next[i];
          part.daytime+=row.close[i]-row.open[i];
          for(const reason of reasons)part[reason]+=row[reason][i];
          part.boundaryAbsolute+=Math.abs(row.boundary[i]);
        }
      }
    }
  }
  const surplus=[];
  for(const site of TRADE_SITES){
    for(const k of Object.keys(samples[0].food[site].high)){
      const minimum=Math.min(...samples.map(r=>r.food[site].high[k]??0));
      if(minimum)surplus.push({site,key:k,minimum});
    }
  }
  return {food:{observations:samples.length,all,sites,goods,surplus}};
}
