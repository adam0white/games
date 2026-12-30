// Bearings live on this device. A search is never a purchase, a reservation,
// a new job, or a change to the household replay.
import { afloat, fieldWork, toolPrompt } from './tools.js';
import { learningRules } from './rules.js';
import { button, esc } from './icons.js';
import { GOODS, RECIPES } from './progress.js';
import { PLACES, distance, geography, depth, blocked, siteAt } from './valley.js';
import { TRADE_SITES, canSpare, resale } from './economy.js';
import { collectable, handHarvest } from './life.js';
import { roadStep, trailGoal } from './roadbook.js';
import { clear } from './road-step.js';

export const materials=Object.keys(GOODS).filter(k=>GOODS[k].verb||k==='wool');
export const guideOn=app=>!app.practice&&app.settings?.get('findMaterials')==='1';
// Only the first paid gathering lesson shows a patch by default.
export const firstGather=(w,p)=>w.day<=2&&p.story.generation===1&&p.stats.harvest===0;
const clues={wood:'Look for timber under trees.',grain:'Look for pale barley heads in open fields.',
  herb:'Look for white yarrow flowers in the marsh.',fish:'Look for ripples along the bank.',
  stone:'Look for grey stone outcrops.',iron:'Look for rusty seams in the hills.',wool:'Look for sheep on Lambing Hill.'};
export const fieldClue=(key,w)=>w&&learningRules(w)&&key==='iron'?'Use a pick on rusty seams or buy iron at a stall.':clues[key];
const pages={pack:'Pack',craft:'Craft',camp:'Camp',tech:'Inventions',market:'Market',journal:'Journal',prices:'Trade'};
export const searchPin=(key,target,page='pack',place='')=>materials.includes(key)?
  ['find',key,target,page,...place?[place]:[]].join('-'):'';
export function findLink(key,target,page='pack',place='',label=''){
  const value=searchPin(key,target,page,place);
  if(!value)return '';
  return button('pin',label||'Find '+esc(GOODS[key].name.toLowerCase()),{value,icon:'compass',css:'findMaterial'});
}
export function readSearch(pin){
  if(typeof pin!=='string'||!pin.startsWith('find-'))return null;
  const [,key,count,page,ref,...more]=pin.split('-');
  if(!materials.includes(key)||!/^[1-9]\d{0,8}$/.test(count)||!Object.hasOwn(pages,page)||more.length)return null;
  const site=page==='journal'||page==='market'||page==='prices';
  if(site?!TRADE_SITES.includes(ref):ref!==undefined&&!(page==='craft'&&Object.hasOwn(RECIPES,ref)))return null;
  return {key,target:Number(count),page,site:site?ref:null,recipe:page==='craft'?ref:null};
}

// A tree trunk can be solid, and a shoal can be too deep even when you can
// fish there. Find a reachable stance inside the real interaction radius.
// Try the near bank first. Never route into deep water to reach the other one.
function approach(w,p,node,reach){
  const radius=p.mounted?.57:.34;
  const angle=Math.atan2(p.z-node.z,p.x-node.x);
  let turn;
  for(let i=0;i<16;i++){
    const a=angle+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/8;
    const q={x:node.x+(reach-.42)*Math.cos(a),z:node.z+(reach-.42)*Math.sin(a)};
    if(depth(w,q.x,q.z)>.84||blocked(w,q.x,q.z,radius+.12))continue;
    if(clear(w,p,q,radius,false))return q;
    if(!turn&&distance(p,q)<=25){
      const next=roadStep(w,p,q);
      if(distance(p,next)>.01)turn=next;
    }
  }
  return turn||null;
}

// Within a workshop's normal search radius, guide the traveller to a real
// patch. Elsewhere point to familiar ground, without reading its live stock.
const range=35;
// A stall knows which crops grow in its district, not who has picked them.
export function fieldBid(w,p){
  const site=siteAt(p);
  if(!learningRules(w)||!TRADE_SITES.includes(site)||w.trial)return;
  const at=PLACES[site],district=geography(w.seed).near(at.x,at.z,range);
  const offers=[];
  for(const key of ['grain','herb','wood','stone']){
    const job=handHarvest(w,p,key);
    if(!job||!canSpare(p,key,0)||p.pact?.held&&p.pact.key===key)continue;
    const price=resale(w,p,site,key,job.amount);
    if(price)offers.push({...job,site,key,price,side:'sell'});
  }
  // Test the walk with every tree in place, even after another traveller cuts it.
  const terrain={...w,regrow:{}};
  return offers.sort((a,b)=>b.price-a.price).find(bid=>district.some(n=>
    n.kind===bid.key&&distance(at,n)<=range&&(distance(at,n)<=3.45||approach(terrain,at,n,3.45))));
}
export function nearbySource(w,p,key){
  if(!materials.includes(key))return null;
  const sheep=key==='wool',reach=sheep?3.5:key==='fish'?4.5:3.45;
  const nodes=sheep?w.herds.filter(a=>a.kind==='sheep'&&a.sheared<=w.day&&distance(p,a)<=range):
    geography(w.seed).near(p.x,p.z,range).filter(n=>n.kind===key&&distance(p,n)<=range&&
      !(w.regrow[n.key]>w.tick)&&!Object.values(w.players).some(a=>a!==p&&a.work?.key===n.key));
  nodes.sort((a,b)=>distance(p,a)-distance(p,b));
  for(const node of nodes){
    const here=sheep?distance(p,node)<=reach:!!collectable(w,p,node.key);
    const point=here?node:approach(w,p,node,reach);
    if(point)return {point,node,here,route:!here,meters:distance(p,node)};
  }
  return null;
}

const country={wood:'woods',grain:'mill',herb:'marsh',fish:'crossing',stone:'mine',iron:'mine',wool:'hill'};
export function gatherGoal(w,p,key,short,back,reason){
  if(!materials.includes(key)||!(short>0))return null;
  const item=GOODS[key],job=fieldWork(w,p,key),supply=key;
  const title='Find '+item.name.toLowerCase()+(job?.blocked?' · Pick required':'');
  const source=nearbySource(w,p,key);
  const need='Need '+short+(reason?' · '+reason:'');
  if(source){
    const {here}=source,option=job&&toolPrompt(w,p,key);
    const ready=job?.blocked||option?.kind==='equip';
    const verb=job&&afloat(w,p)?'Step ashore':ready?option.label:job?.label||item.verb||'Shear sheep';
    const text=here&&p.mounted?'Dismount · '+need:need;
    return {...source,supply,back,title:here?verb:title,place:need,text};
  }
  // Directions to a habitat are public. They make no promise of supply.
  const site=country[key];
  if(distance(p,PLACES[site])<=range)return {point:p,here:true,title:'No '+item.name.toLowerCase()+' nearby',text:'Check Trade',supply,back:'market'};
  const road=trailGoal(w,p,site);
  return {...road,site,supply,back,title,place:'Look near '+PLACES[site].name,text:road.stop?road.text:need};
}

// Selling back or dawn clears the exclusion. Eating or crafting does
// not, so a traveller can need more imports than the size of the job.
export const deliveryNeed=(p,site,key,units)=>Math.max(0,units+(p.bought[site+'/'+key]||0)-p.bag[key]);

export function searchGoal(w,p,{key,target,site,page}){
  const back=page,short=site&&page!=='prices'?deliveryNeed(p,site,key,target):target-p.bag[key];
  const name=GOODS[key].name;
  if(short>0)return gatherGoal(w,p,key,short,back,pages[page]);
  if(site){
    const here=siteAt(p)===site;
    const title=page==='prices'?'Check bid':page==='market'?'Check order':'Check work';
    const where=PLACES[site].name;
    if(!here)return {...trailGoal(w,p,site),site,title,place:where,text:name+' ready · Return to '+where,supply:key,back};
    return {point:p,here:true,title,text:where+' · '+name+' ready',supply:key,back};
  }
  return {point:p,here:true,title:name+' ready',text:'Open '+pages[page],supply:key,back};
}
