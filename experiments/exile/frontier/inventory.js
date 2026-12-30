import { learningRules } from './rules.js';
import { impression, quoteGrade } from './appraisal.js';
import { button, esc, icon } from './icons.js';
import { benchLabel, canFeedHorse, useQuote, warmMeal } from './life.js';
import { linings } from './story/coat-work.js';
import { itemIcon } from './goods-art.js';
import { GOODS, RECIPES, goods, formatGoods } from './progress.js';
import { provision, goodsIn, visibleGain } from './provisions.js';
import { PLACES, siteAt } from './valley.js';
import { canSpare, openSlip, quote } from './economy.js';
import { averagePaid } from './paid-price.js';
import { findLink, materials, guideOn } from './supply-route.js';

// Both axe patterns give the same harvest. Grade changes weapon damage.
export function toolUse({kind,rough},w){
  if(w&&learningRules(w)){
    if(kind==='axe')return 'Base harvest · 5 timber per tree, 1 by hand.';
    if(kind==='pick')return rough?'Base harvest · 2 iron or 4 stone.':'Base harvest · 4 iron or 5 stone. Faster than a stone pick.';
  }
  if(kind==='axe')return 'With either axe equipped, cut faster and get 2 more timber per tree.';
  if(kind==='pick')return 'With a pick equipped, mine faster and get 2 more iron or stone per seam.';
  return '';
}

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
const fieldSources={wood:'Collect branches or cut timber with an axe.',stone:'Collect loose stone or quarry more with a pick.',
  iron:'Equip a pick at a rusty seam or buy iron at a stall.'};
const categories={all:'All',food:'Food & care',work:'Materials'};
const views={icons:'Icons',list:'List',paid:'Prices paid'};
// A recipe link opens the actual instructions and never spends supplies.
const recipes={wood:'axe',stone:'arrow',iron:'spear',fish:'meal',grain:'bread',herb:'salve',
  wool:'rope',rope:'cloak',coal:'pick',glass:'sabre',arrow:'bow'};
const plural=n=>n===1?' crown':' crowns';
const useLine=g=>g.name+' +'+g.amount;
const gainLine=g=>g.name+' '+Math.ceil(g.before)+(visibleGain(g)?' → '+Math.ceil(g.after):'');

function portions(k,n,max){
  if(max<1||max===1&&n===1)return '';
  const current=n>max?'<option selected disabled value="'+n+'">'+n+'</option>':'';
  const choices=Array.from({length:max},(_,i)=>'<option'+(i+1===n?' selected':'')+'>'+(i+1)+'</option>').join('');
  return '<label class="packAmount"><span>Qty</span> <select id="portion-'+k+'" data-portion="'+k+'" aria-label="Amount of '+
    esc(GOODS[k].name.toLowerCase())+'">'+current+choices+'</select>'+icon('next',14)+'</label>';
}

function priceButton(app,key,site,q){
  const funded=q&&q.coin>=q.sell;
  const grade=funded&&quoteGrade(app,key,{site,day:app.w.day},'sell',1,q.sell);
  const label=grade?'<b class="grade'+grade+'">'+grade+'</b>':'Local';
  const bid=funded?label+' bid '+q.sell+itemIcon('coin'):q?'No bid':'No quote';
  const place=q?PLACES[site].name+(funded?' pays '+q.sell+plural(q.sell)+' for one':' can’t pay for one'):'No local quote';
  return button('compare','<span>Prices'+icon('next',14)+'<small>'+bid+'</small></span>',{
    value:key,title:'Prices · '+place+(grade?' · '+grade:''),css:'packPrice',
  });
}

function detail(app,k,paid,guide){
  const {w,p,practice}=app;
  const item=GOODS[k],held=p.bag[k],site=siteAt(p),q=quote(w,p,site,k);
  const effect=provision(p,k);
  const selected=app.panel.serving;
  const n=selected?.key===k&&Number.isSafeInteger(selected.amount)?selected.amount:1;
  const portion=!practice&&effect&&useQuote(w,p,k,n);
  const action=portion?.action;
  const description=portion?(portion.gains||effect.gains).map(g=>action?gainLine(g):g.name+' '+Math.ceil(g.before)).join(' · '):
    effect?effect.gains.map(useLine).join(' · '):purpose[k];
  const verb=effect?.heal?'Apply '+n:'Eat '+n+' '+item.name.toLowerCase()+(k==='meal'&&n>1?'s':'');
  const note=action&&(action.claim?'Reserved · ':'')+(held-n)+' left · '+n/2+' s';
  const label=action?'<span data-plain>'+(action.claim?'Review · ':'')+esc(verb)+'<small>'+note+'</small></span>':esc(portion?.reason);
  const use=portion?portions(k,n,portion.max)+button('act',label,{
    value:action?JSON.stringify(action):'',icon:effect.heal?'health':'',disabled:!action,css:action?'mainBtn':'',
  }):'';
  const feed=k==='grain'&&!practice&&canFeedHorse(w,p)?
    button('act','<span data-plain>Feed horse<small>1 barley</small></span>',{
      value:JSON.stringify({kind:'feed',grain:held}),icon:'horse',
      title:'Feed horse · 1 barley'+(p.training?' · Practise Care':''),
    }):'';
  const mounted=!practice&&k==='grain'&&p.mounted&&canSpare(p,k,1);
  const estimate=paid&&!practice&&impression(app,k,{side:'receive'});
  const bought=paid&&p.purchases?.[k];
  const history=bought?'Avg. paid · '+averagePaid(bought):'No recorded purchases.';
  const slip=openSlip(p);
  const promises=[];
  if(practice?.reserved&&k==='grain')promises.push(practice.reserved+' for Mara'+(held>practice.reserved?' · '+(held-practice.reserved)+' spare':''));
  if(slip?.key===k)promises.push((slip.amount-slip.sold)+' on your route to '+PLACES[slip.to].name);
  if(p.pact?.held&&p.pact.key===k)promises.push(p.pact.units+' promised to '+p.pact.name);
  if(promises.length&&portion?.spare)promises.push(portion.spare+' spare');
  const heldFor=promises.length?'<small class="earmarked">'+icon('flag',15)+esc(promises.join(' · '))+'</small>':'';
  const lead=extra=>'<div class="packLead">'+itemIcon(k)+'<div><h3 data-plain>'+esc(item.name)+' <b>× '+held+'</b></h3>'+extra+'</div></div>';
  const summary='<p'+(action?' class="gains"':'')+'>'+esc(description)+'</p>';
  if(practice){
    const trade=practice.opened.has('market');
    const lesson=k==='grain'&&(practice.reserved||practice.feed);
    const ride=k==='grain'&&practice.feed?button('ride','<span>Feed horse · 1 barley</span>',{value:'feed',icon:'horse',css:'mainBtn'}):'';
    return '<article class="packItem" aria-label="Selected item">'+lead(lesson?'':summary)+heldFor+
      (trade?'<div class="line">'+ride+button('compare','Prices',{value:k,icon:'coin'})+'</div>':'')+
      (trade&&q?'<p class="bid">'+esc(PLACES[site].name)+(q.coin>=q.sell?' pays '+q.sell+plural(q.sell)+' for one.':' can’t pay for one right now.')+'</p>':'')+'</article>';
  }
  const recipe=recipes[k];
  const link=recipe?button('recipeLink',esc((GOODS[recipe]||RECIPES[recipe]).name)+' recipe',{value:recipe,icon:'craft'}):'';
  const brief=effect?.gains.length===1;
  return '<article class="packItem" aria-label="'+esc(item.name)+' × '+held+'" data-pane="pack-'+k+(paid?'-paid':'')+'" tabindex="0">'+
    '<div class="line">'+lead(brief?summary:'')+priceButton(app,k,site,q)+
    (use||feed?'<div class="packUses">'+use+feed+'</div>':'')+'</div>'+heldFor+(brief?'':summary)+
    (portion?.slow?'<p class="small">One at a time '+(p.swimming&&!p.sailing?'while swimming.':'in danger.')+'</p>':'')+
    (mounted?'<p class="small">'+icon('horse',16)+' Dismount to feed your horse.</p>':'')+
    (paid?'<p class="bid">'+esc(history)+(estimate.personal.value!==null?'<br>'+esc(estimate.worth)+' each':'')+
      (bought?'<small>Household · '+bought.crowns+plural(bought.crowns)+' for '+bought.units+'</small>':'')+'</p>':'')+
    (effect?'':link)+'<p class="small">'+icon('marker',15)+' '+esc(learningRules(w)&&fieldSources[k]||source[k]||item.hint)+'</p>'+
    (feed&&p.training?'<p class="small">'+icon('horse',16)+' Feed your horse to practise Care.</p>':'')+
    (effect?link:'')+(guide?findLink(k,held+1):'')+'</article>';
}

function stewButton(w,p,q){
  if(!q)return '';
  const action=q.cost?q.action:useQuote(w,p,'meal').action;
  if(!action)return '';
  const heat=provision(p,'meal').gains.find(g=>g.key==='warmth');
  const label=q.cost?'Cook '+q.amount+' fish stews'+benchLabel(w):'Eat fish stew';
  const source=q.cost?formatGoods(q.cost):'1 of '+p.bag.meal+' in pack';
  return button('act','<span>'+label+'<small>'+esc(source)+' · '+useLine(heat)+(q.cost?' each':'')+'</small></span>',
    {value:JSON.stringify(action),icon:'fire',css:'warmMeal'});
}

export function packPage(app){
  const {w,p,panel,settings,room,practice}=app;
  const category=panel.category||'all';
  const held=goods.filter(k=>p.bag[k]>0&&goodsIn(k,category,p));
  const view=settings?.get('packView');
  const mode=view==='paid'&&practice?'list':Object.hasOwn(views,view)?view:'icons';
  const paid=mode==='paid';
  const meal=!practice&&category!=='work'?warmMeal(w,p):null;
  // A cook needs the barley and yarrow. Show the raw trout instead of offering to eat an ingredient.
  const suggested=meal&&(meal.cost?'fish':meal.action.key);
  const current=held.includes(panel.item)?panel.item:suggested||
    paid&&held.find(k=>p.purchases?.[k])||held.find(k=>openSlip(p)?.key===k)||
    held.find(k=>p.health<60&&provision(p,k)?.heal)||held.find(k=>p.hunger<60&&provision(p,k)?.heal===false)||held[0];
  const choices=practice?Object.entries(categories).map(([id,name])=>button('goods',name,{active:id===category,value:id})).join(''):
    '<label><select id="packFilter" aria-label="Filter supplies">'+Object.entries(categories).map(([id,name])=>
      '<option value="'+id+'"'+(category===id?' selected':'')+'>'+(id==='all'?'All supplies':esc(name))+'</option>').join('')+'</select>'+icon('next',14)+'</label>';
  const tools=Object.entries(views).map(([id,title])=>id==='paid'&&practice?'':button('setting','<span>'+title+'</span>',{
    title,icon:id==='paid'?'coin':id,active:mode===id,value:'packView|'+id,
  })).join('');
  const find=!guideOn(app)?'':'<select id="packFind" aria-label="Find supplies" data-goods="Find supplies">'+
    '<option value="" hidden selected>Find supplies</option>'+materials.map(k=>'<option value="'+k+'">'+esc(GOODS[k].name)+'</option>').join('')+'</select>';
  const head='<div class="packTools">'+(practice?'<div role="group" aria-label="Filter supplies">'+choices+'</div>':choices)+
    '<div role="group" aria-label="Inventory view">'+tools+'</div></div>';
  const lesson=!practice&&!room&&w.day<=3&&p.hunger<60&&settings?.get('hints')==='1'&&['food','all'].includes(category)?
    button('bakeLesson','Practice · Bread for two',{icon:'grain'}):'';
  if(!held.length)return head+find+lesson+'<div><p class="small">'+(category==='all'?'Your pack is empty. Gather supplies or visit a market.':'Nothing here yet.')+'</p>'+
    (practice&&!practice.opened.has('market')?'':button('panel','Find a market',{icon:'basket',value:'market'}))+'</div>';
  const tiles=held.map(k=>{
    const item=GOODS[k],n=p.bag[k],brief=provision(p,k);
    const bought=p.purchases?.[k];
    const summary=paid?(bought?'Avg. paid '+averagePaid(bought):''):brief?brief.gains.map(useLine).join(' · '):practice?purpose[k]:'';
    return button('item',itemIcon(k)+'<span><span data-plain>'+esc(item.name)+'</span>'+(summary?'<small'+(paid?' data-plain':'')+'>'+esc(summary)+'</small>':'')+'</span><b>× '+n+'</b>',{
      value:k,active:k===current,title:item.name+' × '+n+(paid?' · '+(summary||'No recorded purchases'):''),
    });
  }).join('');
  const stew=stewButton(w,p,meal);
  const lining=practice?'':linings(w,p).map(q=>button('act','<span>'+esc(q.label)+'<small>'+esc(q.detail)+'</small></span>',
    {value:JSON.stringify(q.action),icon:'craft',css:'warmMeal'})).join('');
  return (practice?head:'')+'<div class="packLayout">'+(practice?'':head)+'<div class="supplies '+(paid?'list':mode)+'" role="group" aria-label="'+(paid?'Supplies · Household average paid':'Supplies')+'"'+
    (practice?'':' data-pane="stock-'+category+'-'+mode+'" tabindex="0"')+'>'+stew+lining+find+tiles+lesson+
    '</div>'+detail(app,current,paid,guideOn(app))+'</div>';
}
