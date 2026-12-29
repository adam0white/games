import { button, esc, icon } from './icons.js';
import { itemIcon } from './goods-art.js';
import { GOODS, goods } from './progress.js';
import { provision, goodsIn } from './provisions.js';
import { PLACES, siteAt } from './valley.js';
import { openSlip, quote } from './economy.js';

const purpose={
  wood:'Build, repair and make tools.',stone:'Build foundations or mend gear.',
  iron:'Make weapons and armour at a forge.',fish:'Cook with barley and yarrow for two stews.',
  rope:'Rig a boat or free a stranded wagon.',wool:'Weave rope or sew a coat.',
  arrow:'Use a bow to fire arrows.',coal:'Fuel the forge and distil yarrow.',
  glass:'Forge a sabre or fit an expedition orb.',
};
const source={
  wood:'Cut a tree by hand or with an axe.',  bread:'Bake from barley.',meal:'Cook trout, barley and yarrow.',salve:'Make from yarrow.',
  rope:'Twist barley straw and wool.',wool:'Look for a flock on Lambing Hill.',arrow:'Fletch timber and stone.',
  coal:'Burn timber in a kiln.',glass:'Look for traders at Stonemere Keep.',
};
const categories={all:'All',food:'Food & care',work:'Materials'};
const plural=n=>n===1?' crown':' crowns';
const useLine=g=>g.name+' +'+g.amount;
const gainLine=g=>g.name+' '+Math.floor(g.before)+' → '+Math.floor(g.after);

function detail(w,p,k){
  const item=GOODS[k],held=p.bag[k],site=siteAt(p),q=quote(w,p,site,k);
  const effect=provision(p,k);
  const action=effect?.heal?'Apply':'Eat';
  const description=effect?effect.gains.map(effect.helps?gainLine:useLine).join(' · '):purpose[k];
  const use=effect?button('act',effect.helps?action+' 1':effect.heal?'Full health':k==='meal'?'Fed and warm':'Full stomach',{
    value:JSON.stringify({kind:'use',key:k}),icon:effect.heal?'health':'grain',
    disabled:!effect.helps,css:effect.helps?'mainBtn':'',
  }):'';
  const local=q?esc(PLACES[site].name)+(q.coin>=q.sell?' pays '+q.sell+plural(q.sell)+' for one.':' can’t pay for one right now.'):'';
  const slip=openSlip(p);
  const promises=[];
  if(slip?.key===k)promises.push((slip.amount-slip.sold)+' on your route to '+PLACES[slip.to].name);
  if(p.pact?.held&&p.pact.key===k)promises.push(p.pact.units+' promised to '+p.pact.name);
  const heldFor=promises.length?'<small class="earmarked">'+icon('flag',15)+esc(promises.join(' · '))+'</small>':'';
  const result=effect?.helps?' class="gains"':'';
  return '<article class="packItem" aria-label="Selected item">'+
    '<div class="packLead" data-plain>'+itemIcon(k)+'<div><h3>'+esc(item.name)+' <b>× '+held+'</b></h3>'+
    '<p'+result+'>'+esc(description)+'</p></div></div>'+heldFor+
    '<div class="line">'+use+button('compare','Prices',{value:k,icon:'coin'})+'</div>'+
    (local?'<p class="bid">'+local+'</p>':'')+
    '<p class="small">'+icon('marker',15)+' '+esc(source[k]||item.hint)+'</p></article>';
}

export function packPage({w,p,panel,settings,room}){
  const category=panel.category||'all';
  const held=goods.filter(k=>p.bag[k]>0&&goodsIn(k,category,p));
  const mode=settings?.get('packView')==='list'?'list':'icons';
  const current=held.includes(panel.item)?panel.item:held.find(k=>openSlip(p)?.key===k)||
    held.find(k=>p.health<60&&provision(p,k)?.heal)||held.find(k=>p.hunger<60&&provision(p,k)?.heal===false)||held[0];
  const choices=Object.entries(categories).map(([id,name])=>button('goods',name,{active:id===category,value:id})).join('');
  const tools=['icons','list'].map(id=>{
    const title=id==='icons'?'Icons':'List';
    return button('setting','<span>'+title+'</span>',{title,icon:id,active:mode===id,value:'packView|'+id});
  }).join('');
  const head='<div class="packTools"><div role="group" aria-label="Filter supplies">'+choices+'</div>'+
    '<div role="group" aria-label="Inventory view">'+tools+'</div></div>';
  const lesson=!room&&w.day<=3&&p.hunger<60&&settings?.get('hints')==='1'&&['food','all'].includes(category)?
    button('bakeLesson','Practice · Bread for two',{icon:'grain'}):'';
  if(!held.length)return head+lesson+'<div><p class="small">'+(category==='all'?'Your pack is empty. Gather supplies or visit a market.':'Nothing here yet.')+'</p>'+
    button('panel','Find a market',{icon:'basket',value:'market'})+'</div>';
  const tiles=held.map(k=>{
    const item=GOODS[k],n=p.bag[k],brief=provision(p,k);
    const summary=brief?brief.gains.map(useLine).join(' · '):purpose[k];
    return button('item',itemIcon(k)+'<span>'+esc(item.name)+'<small>'+esc(summary)+'</small></span><b>× '+n+'</b>',{
      value:k,active:k===current,title:item.name+' × '+n,
    });
  }).join('');
  return head+'<div class="packLayout"><div class="supplies '+mode+'" role="group" aria-label="Supplies" data-plain>'+tiles+
    '</div>'+detail(w,p,current)+'</div>'+lesson;
}
