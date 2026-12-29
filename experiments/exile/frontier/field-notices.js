import { provision } from './provisions.js';
import { GOODS, RECIPES, SKILLS, TECH, itemSpec, formatGoods } from './progress.js';
import { distance, hallAt, INNS, siteAt } from './valley.js';
import { warmMeal } from './life.js';
import { cartFare } from './mechanics.js';
import { atSea, seaAt } from './tidewater.js';

// Use the recorded payment. Other recovery events describe a rescue.
export function recoveryText(text){
  const fare=/^Back at camp · (\d+) crowns\. Resting until you move or act\.$/.exec(text);
  if(!fare)return text;
  const lost=Number(fare[1]);
  return 'Back at camp · '+(lost?lost+' crown'+(lost===1?'':'s')+' paid':'No fare');
}

// Quote the cart while the player is down. Once home only show the
// authority's receipt. A rescue or a simultaneous sale can change the bill.
export function warningText({w,p,touch,fall,returnFare,room,practice}){
  if(p.health<=0){
    const cause=fall||'Fallen';
    const n=cartFare(w,p);
    const fare=n?'Cart · '+n+' crown'+(n===1?'':'s'):'Free cart';
    return cause+' '+fare+(room?' · Help is free':'');
  }
  if(p.recovering)return (returnFare?returnFare.text+' · ':'')+'Sheltered until you move or act';
  const cold=p.warmth<34,hungry=p.hunger<34;
  if(!cold&&!hungry)return returnFare?.until>w.tick?returnFare.text:'';
  const food=touch?'Tap Eat':'1 to eat';
  const eat=(p.bag.bread||p.bag.grain||p.bag.meal)?food:'Find food';
  const island=atSea(p.x)&&!p.aboard&&seaAt(p.x,p.z);
  const meal=cold&&!practice&&warmMeal(w,p);
  const heat=p.swimming?'Get ashore':
    meal?meal.cost?'Pack → Cook fish stew':'Pack → Fish stew':p.aboard?'Land and find fire':
    INNS[siteAt(p)]?p.mounted?'Dismount at the inn':'Find the inn door':
    island&&distance(p,island.goal)<5?'Warming by the fire':island||hallAt(p.x)?'Find a fire':'Descend or find fire';
  const warn=[];
  if(cold)warn.push(p.motion==='warm'?'Warming at the inn':(p.warmth<12?'Freezing':'Cold')+' · '+heat);
  if(hungry)warn.push((p.hunger<15?'Starving':'Hungry')+' · '+eat);
  return warn.join('  /  ');
}
export const horseStatus=(p,meters=Math.ceil(distance(p,p.horse)))=>
  (p.horse.speed>0?'Horse approaching':'Horse called')+' · '+meters+' m';
export const mountHint=touch=>'Your horse is here · '+(touch?'Tap Mount':'Press G to mount');

export function actionFeedback(action,result,p,touch){
  if(!result.ok){
    if(action.kind==='whistle'&&result.message==='Your horse is beside you. Mount when ready.')return mountHint(touch);
    if(action.kind==='mount'&&result.message==='Press H to call your horse.'){
      return 'Horse · '+Math.ceil(distance(p,p.horse))+' m · '+(touch?'Tap Call':'Press H to call');
    }
    return result.message;
  }
  if(action.kind==='research'){
    const invention=TECH[action.id];
    return 'Learned '+invention.name+' · Spent '+formatGoods(invention.cost);
  }
  if(action.kind==='study')return 'Learned '+SKILLS.find(s=>s.id===action.id).name+' · Spent 1 point';
  if(action.kind==='craft'){
    const made=p.gear.find(piece=>piece.type===action.id&&p.worn[itemSpec(piece)?.slot]===piece.id);
    if(made)return 'Made and equipped · '+made.name;
    const batch=RECIPES[action.id]?.yield;
    if(batch&&Object.keys(batch).length)return 'Made '+formatGoods(batch)+' · '+p.bag[Object.keys(batch)[0]]+' in pack';
  }
  if(action.kind==='use'){
    const item=provision(p,action.key);
    if(item)return GOODS[action.key].name+' used · '+item.gains.map(g=>g.name+' '+Math.ceil(p[g.key])).join(' · ');
  }
  return result.message;
}
