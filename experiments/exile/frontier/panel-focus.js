import { keyFocus } from '../../kit/keys.js';

// A quote is part of the command, but a new price does not move the
// keyboard to a different control. Keep the side, lot, site and day.
function buttonValue(button){
  const {do:id,value}=button.dataset;
  if(!value||id!=='act'&&id!=='loadRoute'&&id!=='questCart')return value;
  const a=JSON.parse(value);
  if(id==='loadRoute'){
    delete a.bill.price;delete a.revenue;
  }
  if(a.kind==='deal'||a.kind==='repair')delete a.price;
  if(a.kind==='quaytrade'&&(a.method==='buy'||a.method==='sell')){
    delete a.price;delete a.stock;
  }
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
export function panelFocus(host,press){
  const active=document.activeElement;
  if(active.matches('.packItem,.supplies')&&host.contains(active)&&keyFocus(active))
    return ()=>host.querySelector(active.matches('.packItem')?'.packItem':'.supplies');
  if(active.id==='studyCard'&&host.contains(active)&&keyFocus(active))return ()=>host.querySelector('#studyCard');
  if(active.matches('[data-tool-heading]')&&host.contains(active)&&keyFocus(active))return ()=>host.querySelector('[data-tool-heading]');
  if(active.id==='residentProfile'&&host.contains(active)&&keyFocus(active))return ()=>host.querySelector('#residentProfile');
  const keyboard=host.contains(active)&&active.matches('button[data-do]')&&keyFocus(active);
  const item=b=>b.closest('.recipeGrid [data-project]')?.dataset.project;
  const recipe=keyboard||active.matches('.recipeGrid [data-project]')?item(active):press?.project;
  // A vanished lesson can leave an enabled ordinary action in its place.
  const card=()=>recipe&&host.querySelector('.recipeGrid [data-project="'+recipe+'"]');
  if(!keyboard)return recipe&&card;
  const group=b=>item(b)||b.closest('.folioNav,.subTabs,.receipt')?.className;
  const owner=group(active),id=active.dataset.do,value=buttonValue(active);
  const gift=active.closest('.kitchenGifts');
  const learning=active.matches('.learnAction')&&active.closest('#studyCard');
  return ()=>{
    const matches=[...host.querySelectorAll('button[data-do]')].filter(b=>
      b.dataset.do===id&&group(b)===owner&&buttonValue(b)===value);
    const same=matches.length===1&&!matches[0].disabled?matches[0]:null;
    if(active.closest('.packItem'))return same||host.querySelector('.packItem')||host.querySelector('#packFilter');
    const fallback=gift?'#kitchenTitle':learning?'#studyCard':active.closest('.kitPiece')?'[data-tool-heading]':'#heading';
    return same||card()||host.querySelector(fallback);
  };
}
