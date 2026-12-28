// Explain an idle benchmark's last dawn without advancing the people.
// The destination board is an opportunity, not a forecast of an HF choice.
import assert from 'node:assert/strict';
import { readControls, resumeControl } from './exile-market-copy.mjs';
import { restore } from '../experiments/exile/frontier/simulation.js';
import { plan, travellingWorkshops } from '../experiments/exile/frontier/wayfarers.js';
import { mealRequests, provisions } from '../experiments/exile/frontier/relief-trade.js';

function board(w,c){
  const candidates=plan(w,c,null,true);
  const paid=candidates.filter(q=>q.best&&(q.best.fee||q.best.gain>0));
  return {
    destinations:[...new Set(candidates.map(q=>q.line.to))],
    offers:paid.map(({line:{to},best:b})=>({to,key:b.key,units:b.units,
      ...b.fee?{fee:b.fee}:{expected:Math.round(b.gain*100)/100}})),
  };
}

export function dawnRoutes(w){
  assert.equal(w.dayTime,0);
  assert(w.carriers.every(c=>!c.trip),'Inspect the board before loading');
  const requests=mealRequests(w,true);
  // A quote here only establishes budget and supply. A carrier still has
  // to be present and find a route on the real road network.
  const stalls=Object.fromEntries(Object.entries(w.market).map(([site,m])=>[site,{
    coin:m.coin,grain:m.grain,bread:m.bread,fish:m.fish,meal:m.meal,
    supply:requests.flatMap(to=>{
      const lot=provisions(w,site,to,2);
      return lot?[{to,key:lot.key,units:lot.units,price:lot.spent,fee:lot.fee}]:[];
    }),
  }]));
  const bridge={...w,built:{...w.built,bridge:1}};
  const purse=travellingWorkshops()[0].coin;
  const carriers=Object.fromEntries(w.carriers.map(c=>[c.trade,{
    site:c.site,coin:c.coin,held:c.count,actual:board(w,c),
    // Separate counterfactuals. Never spend either intervention.
    ...w.built.bridge?{}:{withBridge:board(bridge,c)},
    ...c.coin>=purse?{}:{withPurse:board(w,{...c,coin:purse})},
  }]));
  return {day:w.day,weather:w.weather,flood:w.flood,requests,stalls,purse,carriers};
}

if(import.meta.main){
  const [file,...logs]=process.argv.slice(2);
  assert(file&&logs.length,'Supply a synthetic study copy and its logs from day one.');
  const {options}=readControls(logs);
  const {saved,first}=resumeControl(file,logs.at(-1),options);
  const w=restore(saved.world);
  assert.equal(w.day,first);
  const report=dawnRoutes(w);
  assert.equal(JSON.stringify(w)===saved.world,true,'Observation changed the valley');
  console.log(JSON.stringify(report,null,2));
}
