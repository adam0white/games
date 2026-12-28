// Read the public contracts at departure and compare the actual receipts
// next dawn. The observer issues no orders and never edits the world.
import assert from 'node:assert/strict';
import { GUILDS } from '../experiments/exile/frontier/guilds.js';
import { goods } from '../experiments/exile/frontier/progress.js';

const sum=(a,f)=>a.reduce((n,v)=>n+f(v),0);
const average=(a,f)=>sum(a,f)/a.length;
const ratio=(a,b)=>b?100*a/b:0;
const rounded=n=>Math.round(100*n)/100;
const annual=()=>({days:0,stock:0,excess:0,empty:0,full:0,unchanged:0,stalls:0,owners:0,richest:0,
  lowTills:0,zeroTills:0,thinPurses:0,available:0,repeated:0,departures:0,emptyRuns:0,
  own:0,loads:0,receipts:0,kit:0,kitCost:0,chores:0,secondary:0,short:0,margin:0});

export function circulation(daysPerYear){
  const history=[],previous=new Map(),visits=new Map();
  const longest={days:0},poorest={},richest={};
  let row,posted;
  function open(w,margin){
    if(!row||row.days===daysPerYear){row=annual();history.push(row);}
    row.days++;row.margin+=margin;
    for(const [site,m] of Object.entries(w.market)){
      row.stalls+=m.coin;
      row.lowTills+=Number(m.coin<24);
      row.zeroTills+=Number(!m.coin);
      if(poorest.coin===undefined||m.coin<poorest.coin)Object.assign(poorest,{day:w.day,site,coin:m.coin});
      for(const k of goods){
        const id=site+'/'+k,v=m[k],last=previous.get(id);
        // A net balance can stay level despite real turnover. Report only
        // consecutive unchanged dawns above eight full workshop loads.
        const days=v>=24&&last?.v===v?last.days+1:0;
        previous.set(id,{v,days});
        if(days>longest.days)Object.assign(longest,{days,site,key:k,units:v,through:w.day});
        row.unchanged+=Number(days>=daysPerYear);
        row.stock+=v;row.excess+=Math.max(0,v-24);
        row.empty+=Number(v===0);row.full+=Number(v>=46);
      }
    }
    row.richest+=Math.max(...w.carriers.map(c=>c.coin));
    posted=w.carriers.map(c=>{
      row.owners+=c.coin;
      row.thinPurses+=Number(!c.count&&c.coin<4);
      if(richest.coin===undefined||c.coin>richest.coin)Object.assign(richest,{day:w.day,trade:c.trade,coin:c.coin});
      const t=c.trip;
      if(!t)return null;
      row.departures++;
      row.emptyRuns+=Number(!c.count&&!t.forage);
      if(!t.hire){
        row.loads+=c.count;
        if(GUILDS[c.trade].specialty===c.key)row.own+=c.count;
      }
      const id=c.trade+'/'+c.site;
      if(visits.has(id)){
        row.available++;
        row.repeated+=Number(visits.get(id)===t.to);
      }
      visits.set(id,t.to);
      return {trade:c.trade,site:t.to,day:w.day};
    });
  }
  function close(w){
    for(const [i,trip] of posted.entries()){
      if(!trip)continue;
      const c=w.carriers[i],r=c.receipt;
      assert.equal(c.trade,trip.trade);
      assert(r&&r.day===trip.day&&r.site===trip.site,'An announced destination changed in transit.');
      row.receipts++;
      if(r.repair){row.kit++;row.kitCost+=r.repair.price;}
    }
    for(const q of Object.values(w.consumption)){
      const alternate=Number(!!q.second);
      row.chores+=q.wanted;
      row.secondary+=alternate;
      row.short+=q.wanted-q.used-alternate;
      assert(q.wanted>=q.used+alternate);
    }
  }
  return {open,close,finish:()=>({history,longest,poorest,richest})};
}

// Compare equal spans. Stocks are daily means, service and movement are
// annual totals per world. For capital tails use every year in the last half.
export function balance(records){
  const tail=records.flatMap(r=>r.history.slice(-5));
  const half=records.flatMap(r=>r.history.slice(Math.floor(r.history.length/2)));
  const days=sum(tail,r=>r.days);
  const mean=k=>rounded(sum(tail,r=>r[k])/days);
  const yearly=k=>rounded(average(tail,r=>r[k]));
  const share=(a,b)=>rounded(ratio(sum(tail,r=>r[a]),sum(tail,r=>r[b])));
  const purse=half.map(r=>r.richest/r.days).sort((a,b)=>a-b);
  const cash=rows=>average(rows,r=>(r.owners+r.stalls)/r.days);
  const earlier=records.flatMap(r=>r.history.slice(Math.max(0,r.history.length-55),Math.max(0,r.history.length-50)));
  return {
    stock:mean('stock'),excess:mean('excess'),unchanged:mean('unchanged'),empty:mean('empty'),full:mean('full'),
    longest:Math.max(...records.map(r=>r.longest.days)),lowTills:mean('lowTills'),zeroTills:mean('zeroTills'),
    workshopCrowns:mean('owners'),stallCrowns:mean('stalls'),cashDrift:earlier.length?rounded(cash(tail)-cash(earlier)):null,
    thinPurses:yearly('thinPurses'),topShare:share('richest','owners'),
    halfTopShare:rounded(average(half,r=>ratio(r.richest,r.owners))),p95Richest:rounded(purse[Math.ceil(.95*purse.length)-1]),
    emptyRuns:yearly('emptyRuns'),announced:yearly('departures'),arrived:yearly('receipts'),
    sameDestination:share('repeated','available'),specialty:share('own','loads'),
    repairs:yearly('kit'),materialsPaid:yearly('kitCost'),secondary:yearly('secondary'),secondaryShare:share('secondary','chores'),
    unmet:yearly('short'),topMargins:yearly('margin')
  };
}
