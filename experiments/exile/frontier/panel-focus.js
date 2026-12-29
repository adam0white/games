import { keyFocus } from '../../kit/keys.js';

// A quote is part of the command, but a new price does not move the
// keyboard to a different control. Keep the side, lot, site and day.
function buttonValue(button){
  const {do:id,value}=button.dataset;
  if(id!=='act'&&id!=='loadRoute'&&id!=='questCart')return value;
  const a=JSON.parse(value);
  if(id==='loadRoute'){
    delete a.bill.price;delete a.revenue;
  }
  if(a.kind==='deal'||a.kind==='repair'||a.kind==='quaytrade'&&a.method==='buy')delete a.price;
  if(a.kind==='road'&&a.action==='buy'){
    delete a.price;delete a.left;delete a.sales;
  }
  if(id==='questCart'||a.kind==='travel'){delete a.fare;delete a.ticks;}
  if(a.kind==='provision')delete a.received;
  if(a.kind==='mill')delete a.revision;
  return JSON.stringify(a);
}

// Read focus just before the redraw. A player can tab away while the
// household or party handles a command. Never reuse an index in a list.
export function panelFocus(host){
  const active=document.activeElement;
  if(!host.contains(active)||!active.matches('button[data-do]')||!keyFocus(active))return;
  const group=b=>b.closest('.folioNav,.subTabs,.receipt')?.className;
  const owner=group(active),id=active.dataset.do,value=buttonValue(active);
  const gift=active.closest('.kitchenGifts');
  const learning=active.matches('.learnAction')&&active.closest('#studyCard');
  return ()=>{
    if(document.activeElement!==document.body)return;
    const matches=[...host.querySelectorAll('button[data-do]')].filter(b=>
      b.dataset.do===id&&group(b)===owner&&buttonValue(b)===value);
    const same=matches.length===1&&!matches[0].disabled?matches[0]:null;
    const fallback=gift?'[data-fold=kitchens] summary':learning?'#studyCard':'#heading';
    (same||host.querySelector(fallback))?.focus({preventScroll:true});
  };
}
