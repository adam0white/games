import { goods } from './progress.js';
import { siteAt } from './valley.js';
import { localPrice } from './price-book.js';

function remember(app,records){
  let changed=false;
  for(const [key,record] of records){
    if(!record)continue;
    const {seenPrices}=app;
    if(!seenPrices.has(key))seenPrices.set(key,new Map());
    const book=seenPrices.get(key),old=book.get(record.site);
    if(old&&old.day===record.day&&old.buy===record.buy&&old.sell===record.sell&&old.stock===record.stock&&
      old.bids.length===record.bids.length&&old.bids.every((n,i)=>n===record.bids[i]))continue;
    book.set(record.site,record);
    changed=true;
  }
  if(changed)app.rememberPrices?.();
}

// Opening a local stall copies its entire posted board, even on a small
// screen. A single comparison records just the local good, once visible.
let observer;
export function observePrices(app,host){
  observer?.disconnect();observer=null;
  const {w,p,seenPrices,panel}=app;
  if(!seenPrices||!host.ownerDocument)return;
  if(panel.page==='market'){
    remember(app,goods.map(key=>[key,localPrice(w,p,key)]));
    return;
  }
  const row=host.querySelector('[data-local-price]');
  if(!row||typeof IntersectionObserver==='undefined')return;
  const key=row.dataset.localPrice,record=localPrice(w,p,key),doc=host.ownerDocument;
  if(!record)return;
  observer=new IntersectionObserver((entries,watch)=>{
    if(!row.isConnected||seenPrices!==app.seenPrices||siteAt(app.p)!==record.site){watch.disconnect();return;}
    if(doc.hidden||host.querySelector('dialog[open]'))return;
    for(const {target,intersectionRatio} of entries){
      if(intersectionRatio<1)continue;
      const {left,right,top,bottom}=target.getBoundingClientRect();
      const clear=[left+3,right-3].every(x=>[top+3,bottom-3].every(y=>
        target.contains(doc.elementFromPoint(x,y))));
      if(!clear)continue;
      remember(app,[[key,record]]);
      watch.disconnect();
    }
  },{root:host.querySelector('.scroll'),threshold:1});
  observer.observe(row);
}
