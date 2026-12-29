// A five-turn story. Take only the prices on this board and the next
// two asks for each food. Never hold the household or issue a command.
import { quote, TRADE_SITES } from './economy.js';
import { meals } from './marsh-bell.js';
import { PLACES, siteAt } from './valley.js';

export function localBoard({w,p,room,practice,panel}){
  if(room||practice||panel?.page!=='market'||panel.settling)return;
  const site=siteAt(p);
  if(!TRADE_SITES.includes(site))return;
  const shelf=meals.map(key=>{
    const stock=w.market[site][key];
    const prices=Array.from({length:Math.min(3,stock)},(_,i)=>quote(w,p,site,key,-i).buy);
    return {key,stock,prices};
  });
  return {place:PLACES[site].name,day:w.day,shelf};
}

export const startShift=board=>({board,turns:5,coins:6,packed:true,carried:0,help:0,sold:[],
  you:null,mate:null,late:null,done:false});
export const ready=s=>!!(s.you&&s.mate);
export const sacks=s=>s.carried+s.help;
export const stock=s=>s.board.shelf.reduce((n,q)=>n+q.stock,0)-s.sold.length;

export function cheapest(s){
  let best;
  for(const {key,stock,prices} of s.board.shelf){
    const used=s.sold.filter(k=>k===key).length;
    if(stock>used&&prices[used]!==undefined&&(!best||prices[used]<best.price))
      best={key,left:stock-used,price:prices[used]};
  }
  return best;
}

export function options(s){
  if(s.done)return [];
  const lot=cheapest(s);
  const rows=[
    {id:'buy',time:1,lot,enabled:!!lot&&s.coins>=lot.price},
    {id:'bread',time:1,enabled:s.packed},
    {id:'wash',time:2,enabled:s.turns>=2}
  ];
  if(ready(s)){
    rows.unshift({id:'haul',time:0,enabled:true});
    for(const q of rows)q.total=sacks(s)+2*s.turns-q.time;
  }
  return rows;
}

// The mate lifts one sack per turn *after* eating. Both porters use
// every remaining turn to haul once the late porter's choice is made.
export function advance(s,who,id){
  const choice=options(s).find(q=>q.id===id&&q.enabled);
  if(!choice||s[who]||!(ready(s)?who==='late':who==='you'||who==='mate'))return s;
  const t=choice.time,lot=cheapest(s),next={...s,turns:s.turns-t};
  if(s.mate)next.help+=t;
  if(id==='buy'||id==='haul'&&lot&&lot.price<=3){
    next.sold=[...s.sold,lot.key];
    if(id==='buy')next.coins-=lot.price;
    next[who]={source:id,key:lot.key,price:lot.price};
  }else if(id==='bread'){
    next.packed=false;
    next[who]={source:id,key:'bread'};
  }else if(id==='wash')next[who]={source:id,key:'meal'};
  if(who==='late'){
    next.help+=next.turns;
    next.carried=next.turns;
    next.turns=0;
    next.done=true;
  }
  return next;
}

// Before offering a retry, check what this exact board permits.
export function bestWithThree(s){
  if(s.done)return s.late?sacks(s):0;
  const people=ready(s)?['late']:['you','mate'].filter(id=>!s[id]);
  return Math.max(...people.flatMap(id=>options(s).filter(o=>o.enabled)
    .map(o=>bestWithThree(advance(s,id,o.id)))));
}
