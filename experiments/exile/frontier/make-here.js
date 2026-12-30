// A shortcut quotes exactly one unlocked supply recipe. It sends the same
// craft command as the workshop. Nothing here signs a job or hands goods over.
import { button, esc } from './icons.js';
import { RECIPES, formatGoods, recipeQuote } from './progress.js';
import { canSpare } from './economy.js';
import { deliveryNeed } from './supply-route.js';
import { benchLabel } from './life.js';

const supplies=Object.entries(RECIPES).filter(([,r])=>!r.slot);

export function batches(w,p,need,site){
  const offers=[];
  for(const [key,n] of Object.entries(need||{})){
    const short=site?deliveryNeed(p,site,key,n):n-(p.bag[key]||0);
    if(!(short>0))continue;
    // Prefer a batch that covers the shortage without a large surplus.
    // If only smaller batches are possible, offer one and recount afterwards.
    const ready=[];
    for(const [id,recipe] of supplies){
      const amount=recipe.yield[key];
      if(!amount)continue;
      const r=recipeQuote(w,p,id);
      if(r.lock)continue;
      // Leave materials for this project, a tracked load and signed work.
      if(!Object.entries(r.cost).every(([k,units])=>canSpare(p,k,units+(need[k]||0))))continue;
      ready.push({id,amount,cost:r.cost,yield:r.yield});
    }
    ready.sort((a,b)=>Math.min(short,b.amount)-Math.min(short,a.amount)||a.amount-b.amount);
    if(ready.length)offers.push(ready[0]);
  }
  return offers;
}

export function makeHere(w,p,need,site){
  const line=items=>Object.entries(items).map(([k,n])=>esc(formatGoods({[k]:n}))+' · Have '+(p.bag[k]||0)).join('<br>');
  return batches(w,p,need,site).map(r=>button('makeHere',
    '<span>Make '+line(r.yield)+'<small>Uses '+line(r.cost)+benchLabel(w)+'</small></span>',
    {css:'makeHere',icon:'craft',value:JSON.stringify({id:r.id,need,site})})).join('');
}
