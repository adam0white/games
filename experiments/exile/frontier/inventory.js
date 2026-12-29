import { button, esc, icon } from './icons.js';
import { canFeedHorse, warmMeal } from './life.js';
import { linings } from './story/coat-work.js';
import { itemIcon } from './goods-art.js';
import { GOODS, goods, formatGoods } from './progress.js';
import { provision, goodsIn } from './provisions.js';
import { PLACES, siteAt } from './valley.js';
import { canSpare, openSlip, quote } from './economy.js';
import { averagePaid } from './paid-price.js';

const purpose={
  wood:'Build, repair and make tools.',stone:'Build foundations or mend gear.',
  iron:'Make weapons and armour at a forge.',fish:'Cook with barley and yarrow for two fish stews.',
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
const views={icons:'Icons',list:'List',paid:'Prices paid'};
const plural=n=>n===1?' crown':' crowns';
const useLine=g=>g.name+' +'+g.amount;
const gainLine=g=>g.name+' '+Math.floor(g.before)+' → '+Math.floor(g.after);

function detail(w,p,k,practice,paid){
  const item=GOODS[k],held=p.bag[k],site=siteAt(p),q=quote(w,p,site,k);
  const effect=provision(p,k);
  const action=effect?.heal?'Apply':'Eat';
  const description=effect?effect.gains.map(effect.helps&&!practice?gainLine:useLine).join(' · '):purpose[k];
  const use=effect&&!practice?button('act',effect.helps?action+' 1':effect.heal?'Full health':k==='meal'?'Fed and warm':'Full stomach',{
    value:JSON.stringify({kind:'use',key:k}),icon:effect.heal?'health':'grain',
    disabled:!effect.helps,css:effect.helps?'mainBtn':'',
  }):'';
  const feed=k==='grain'&&(practice?practice.feed:canFeedHorse(w,p))?
    button(practice?'ride':'act','<span>Feed horse · 1 barley</span>',{value:practice?'feed':JSON.stringify({kind:'feed',grain:held}),
      icon:'horse',css:practice?'mainBtn':''}):'';
  const mounted=!practice&&k==='grain'&&p.mounted&&canSpare(p,k,1);
  const trade=!practice||practice.opened.has('market');
  const local=q&&trade?esc(PLACES[site].name)+(q.coin>=q.sell?' pays '+q.sell+plural(q.sell)+' for one.':' can’t pay for one right now.'):'';
  const bought=paid&&p.purchases?.[k];
  const history=bought?'Paid '+bought.crowns+plural(bought.crowns)+' for '+bought.units+' · '+averagePaid(bought):'No recorded purchases for this item.';
  const slip=openSlip(p);
  const promises=[];
  if(practice?.reserved&&k==='grain')promises.push(practice.reserved+' for Mara'+(held>practice.reserved?' · '+(held-practice.reserved)+' spare':''));
  if(slip?.key===k)promises.push((slip.amount-slip.sold)+' on your route to '+PLACES[slip.to].name);
  if(p.pact?.held&&p.pact.key===k)promises.push(p.pact.units+' promised to '+p.pact.name);
  const heldFor=promises.length?'<small class="earmarked">'+icon('flag',15)+esc(promises.join(' · '))+'</small>':'';
  const result=effect?.helps&&!practice?' class="gains"':'';
  const detail=practice&&k==='grain'&&(practice.reserved||practice.feed)?'':'<p'+result+'>'+esc(description)+'</p>';
  return '<article class="packItem" aria-label="Selected item"'+(practice?'':' data-pane="pack-'+k+'" tabindex="0"')+'>'+
    '<div class="packLead">'+itemIcon(k)+'<div><h3 data-plain>'+esc(item.name)+' <b>× '+held+'</b></h3>'+
    detail+'</div></div>'+heldFor+
    (trade?'<div class="line">'+use+feed+button('compare','Prices',{value:k,icon:'coin'})+'</div>':'')+
    (mounted?'<p class="small">'+icon('horse',16)+' Dismount to feed your horse.</p>':'')+
    (paid?'<p class="bid">'+esc(history)+'</p>':'')+
    (local?'<p class="bid">'+local+'</p>':'')+
    (practice?'':'<p class="small">'+icon('marker',15)+' '+esc(source[k]||item.hint)+'</p>')+'</article>';
}

function stewButton(w,p){
  const q=warmMeal(w,p);
  if(!q)return '';
  const heat=provision(p,'meal').gains.find(g=>g.key==='warmth');
  const label=q.cost?'Cook '+q.amount+' fish stews':'Eat fish stew';
  const source=q.cost?formatGoods(q.cost):'1 of '+p.bag.meal+' in pack';
  return button('act','<span>'+label+'<small>'+esc(source)+' · '+useLine(heat)+(q.cost?' each':'')+'</small></span>',
    {value:JSON.stringify(q.action),icon:'fire',css:'warmMeal'});
}

export function packPage({w,p,panel,settings,room,practice}){
  const category=panel.category||'all';
  const held=goods.filter(k=>p.bag[k]>0&&goodsIn(k,category,p));
  const view=settings?.get('packView');
  const mode=view==='paid'&&practice?'list':Object.hasOwn(views,view)?view:'icons';
  const paid=mode==='paid';
  const current=held.includes(panel.item)?panel.item:paid&&held.find(k=>p.purchases?.[k])||held.find(k=>openSlip(p)?.key===k)||
    held.find(k=>p.health<60&&provision(p,k)?.heal)||held.find(k=>p.hunger<60&&provision(p,k)?.heal===false)||held[0];
  const choices=Object.entries(categories).map(([id,name])=>button('goods',name,{active:id===category,value:id})).join('');
  const tools=Object.entries(views).map(([id,title])=>id==='paid'&&practice?'':button('setting','<span>'+title+'</span>',{
    title,icon:id==='paid'?'coin':id,active:mode===id,value:'packView|'+id,
  })).join('');
  const head='<div class="packTools"><div role="group" aria-label="Filter supplies">'+choices+'</div>'+
    '<div role="group" aria-label="Inventory view">'+tools+'</div></div>';
  const lesson=!practice&&!room&&w.day<=3&&p.hunger<60&&settings?.get('hints')==='1'&&['food','all'].includes(category)?
    button('bakeLesson','Practice · Bread for two',{icon:'grain'}):'';
  if(!held.length)return head+lesson+'<div><p class="small">'+(category==='all'?'Your pack is empty. Gather supplies or visit a market.':'Nothing here yet.')+'</p>'+
    (practice&&!practice.opened.has('market')?'':button('panel','Find a market',{icon:'basket',value:'market'}))+'</div>';
  const tiles=held.map(k=>{
    const item=GOODS[k],n=p.bag[k],brief=provision(p,k);
    const bought=p.purchases?.[k];
    const summary=paid?(bought?averagePaid(bought):''):brief?brief.gains.map(useLine).join(' · '):purpose[k];
    return button('item',itemIcon(k)+'<span><span data-plain>'+esc(item.name)+'</span>'+(summary?'<small>'+esc(summary)+'</small>':'')+'</span><b>× '+n+'</b>',{
      value:k,active:k===current,title:item.name+' × '+n+(paid?' · '+(summary||'No recorded purchases'):''),
    });
  }).join('');
  const scope=paid?'<p class="small">Household average · Recorded purchases</p>':'';
  const stew=!practice&&category!=='work'?stewButton(w,p):'';
  const lining=practice?'':linings(w,p).map(q=>button('act','<span>'+esc(q.label)+'<small>'+esc(q.detail)+'</small></span>',
    {value:JSON.stringify(q.action),icon:'craft',css:'warmMeal'})).join('');
  return head+'<div class="packLayout"><div class="supplies '+(paid?'list':mode)+'" role="group" aria-label="Supplies"'+
    (practice?'':' data-pane="stock-'+category+'-'+mode+'" tabindex="0"')+'>'+stew+lining+scope+tiles+lesson+
    '</div>'+detail(w,p,current,practice,paid)+'</div>';
}
