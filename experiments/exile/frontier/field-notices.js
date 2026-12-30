import { canSpare, loadResult } from './economy.js';
import { provision, visibleGain } from './provisions.js';
import { GOODS, RECIPES, bodyArmour, weaponDamage, talentIndex, LIVED_TECH as TECH, itemSpec, formatGoods } from './progress.js';
import { distance, hallAt, INNS, siteAt } from './valley.js';
import { quickUse, warmMeal } from './life.js';
import { linings } from './story/coat-work.js';
import { cartFare, crossing } from './mechanics.js';
import { atSea, seaAt, ISLANDS } from './tidewater.js';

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
  if(crossing(p))return cold?'Cold · Landing soon':'Hungry · Landing soon';
  if(p.cart)return (cold?'Cold':'Hungry')+' · Get off to '+(cold?'warm up':'eat');
  const portion=hungry&&!cold&&!practice&&quickUse(w,p,'food');
  const food=(touch?'Tap Eat':'1 to eat')+(portion?.action?
    ' · '+GOODS[portion.action.key].name+' +'+visibleGain(portion.gains[0]):'');
  const eat=['bread','grain','meal'].some(k=>p.bag[k]&&canSpare(p,k,1))?food:
    p.bag.bread||p.bag.grain||p.bag.meal?'Reserved food in Pack':p.bag.fish?'Cook trout in Craft':'Find food';
  const island=atSea(p.x)&&!p.aboard&&seaAt(p.x,p.z);
  const meal=cold&&!practice&&warmMeal(w,p);
  const heat=p.swimming?'Get ashore':
    meal?meal.cost?'Pack → Cook fish stew':'Pack → Fish stew':
    cold&&!practice&&linings(w,p).length?'Pack → Line coat':p.aboard?'Land and find fire':
    INNS[siteAt(p)]?p.mounted?'Dismount at the inn':'Find the inn door':
    island&&distance(p,island.goal)<5?'Warming by the fire':island||hallAt(p.x)?'Find a fire':'Descend or find fire';
  const warn=[];
  if(cold)warn.push(p.motion==='warm'?'Warming at the inn':(p.warmth<12?'Freezing':'Cold')+' · '+heat);
  if(hungry)warn.push((p.hunger<15?'Starving':'Hungry')+' · '+eat);
  return warn.join('  /  ');
}
export const horseStatus=(p,meters=Math.ceil(distance(p,p.horse)))=>
  (p.horse.speed>0?'Horse approaching':'Horse called')+' · '+meters+' m';
// This bonus belongs to one pattern, separate from elapsed Craft time.
// Translate the legacy event at display time, including on an old household.
const patternBonus=text=>text.replace(/\+1 practice with ([^.]+)\./,'$1 familiarity +1.');
export const lessonNotice=text=>patternBonus(text).replace(/ Open Craft to make it\.$/,' Pack → Craft → Patterns.');

export const mountHint=touch=>'Your horse is here · '+(touch?'Tap Mount':'Press G to mount');

// A party snapshot can arrive while the hammer is still being made, or
// even before the reply to Make. Keep that result with its own receipt.
export function forgeNotice(events,id,after,work){
  const e=events.find(q=>q.seq>after&&q.kind==='forgeLesson'&&q.actor===id);
  if(!e)return;
  if(!work?.smith)return e.text;
  work.receipt=[work.receipt,e.text].filter(Boolean).join('\n');
}

export function actionFeedback(action,result,p,touch){
  const text=feedback(action,result,p,touch);
  return [text,result.loadSplit&&'Tracking ended for your load.',result.restWithdrawn,result.practiceFull&&'Practice full. Let time pass to earn more.']
    .filter(Boolean).join(' · ');
}
function feedback(action,result,p,touch){
  if(!result.ok){
    if(action.kind==='whistle'&&result.message==='Your horse is beside you. Mount when ready.')return mountHint(touch);
    if(action.kind==='mount'&&result.message==='Press H to call your horse.'){
      return 'Horse · '+Math.ceil(distance(p,p.horse))+' m · '+(touch?'Tap Call':'Press H to call');
    }
    return result.message;
  }
  if(action.kind==='course'&&p.aboard)return 'Your chart · '+ISLANDS[action.id].name;
  if(action.kind==='road'&&action.action==='answer'&&result.message)return patternBonus(result.message);
  if(action.kind==='road'&&action.action==='learn')return touch?
    'Tap Face and hold the stick forward to follow.':'Press R and hold W to follow.';
  if(action.kind==='feed'&&p.training&&!result.practiceFull)
    return 'Horse fed. With Care practice, medicine restores more health.';
  if((action.kind==='order'||action.kind==='deal')&&Number.isFinite(result.margin)&&p.tradeSlip?.finished){
    const {key,earned,fares}=p.tradeSlip;
    const summary=fares?loadResult(result.margin):'Load total '+earned+(earned===1?' crown':' crowns');
    return summary+' · '+p.bag[key]+' '+GOODS[key].name.toLowerCase()+' left';
  }
  if(action.kind==='research'){
    const invention=TECH[action.id];
    return 'Learned '+invention.name+' · Spent '+formatGoods(invention.cost);
  }
  if(action.kind==='study')return 'Learned '+talentIndex(p)[action.id].name+' · Spent 1 point';
  if(action.kind==='craft'){
    const made=p.gear.find(piece=>piece.type===action.id&&p.worn[itemSpec(piece)?.slot]===piece.id);
    if(made){
      const spec=itemSpec(made);
      const effect=spec.slot==='hand'?weaponDamage(spec,made.grade)+' damage':
        spec.slot==='body'?bodyArmour(spec,made.grade)+' armour':spec.warmth+' warmth';
      return 'Equipped · '+made.name+' · '+effect;
    }
    const batch=RECIPES[action.id]?.yield;
    if(batch&&Object.keys(batch).length)return 'Made '+formatGoods(batch)+' · '+p.bag[Object.keys(batch)[0]]+' in pack';
  }
  if(action.kind==='use'&&action.amount===undefined){
    const item=provision(p,action.key);
    if(item)return GOODS[action.key].name+' used · '+item.gains.map(g=>g.name+' '+Math.ceil(p[g.key])).join(' · ');
  }
  return result.message;
}
