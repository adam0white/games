import { provision } from './provisions.js';
import { GOODS, itemSpec } from './progress.js';
import { distance, hallAt } from './valley.js';
import { cartFare } from './mechanics.js';

// Use the recorded payment. Other recovery events describe a rescue.
export function recoveryText(text){
  const fare=/^Back at camp · (\d+) crowns\. Resting until you move or act\.$/.exec(text);
  if(!fare)return text;
  const lost=Number(fare[1]);
  return 'Back at camp · '+(lost?lost+' crown'+(lost===1?'':'s')+' paid':'No fare');
}

// Quote the cart while the player is down. Once home only show the
// authority's receipt. A rescue or a simultaneous sale can change the bill.
export function warningText({w,p,touch,fall,returnFare,room}){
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
  const heat=p.swimming?'Get ashore':p.bag.meal?'Pack → Fish stew':hallAt(p.x)?'Find a fire':'Descend or find fire';
  const warn=[];
  if(cold)warn.push((p.warmth<12?'Freezing':'Cold')+' · '+heat);
  if(hungry)warn.push((p.hunger<15?'Starving':'Hungry')+' · '+eat);
  return warn.join('  /  ');
}
export function actionFeedback(action,result,p,touch){
  if(!result.ok){
    if(action.kind==='mount'&&result.message==='Press H to call your horse.'){
      return 'Horse · '+Math.ceil(distance(p,p.horse))+' m · '+(touch?'Tap Call':'Press H to call');
    }
    return result.message;
  }
  if(action.kind==='craft'){
    const made=p.gear.find(piece=>piece.type===action.id&&p.worn[itemSpec(piece)?.slot]===piece.id);
    if(made)return 'Made and equipped · '+made.name;
  }
  if(action.kind==='use'){
    const item=provision(p,action.key);
    if(item)return GOODS[action.key].name+' used · '+item.gains.map(g=>g.name+' '+Math.ceil(p[g.key])).join(' · ');
  }
  return result.message;
}
