import { addPlayer, command, restInSteps, tick } from '../frontier/simulation.js';
import { agrees, input, journey, walking } from '../frontier/record.js';
import { clockText } from '../frontier/mechanics.js';
import { openValley } from './host.js';
import { prime } from './kernel.js';

export function settle(options){
  const w=openValley(options),p=addPlayer(w,'p1',options.look);
  prime(w);
  return {w,record:journey(p.look)};
}

export function move(session,n,raw){
  const row=walking(session.record,n,raw);
  const controls=input(row);
  for(let i=0;i<n;i++)tick(session.w,controls);
}

const decision=(w,action,pause)=>action?.kind==='rest'&&!Object.hasOwn(action,'cancel')
  ?restInSteps(w,'p1',pause):command(w,'p1',action);
export async function choose(session,action,pause){
  const p=session.w.players.p1,book=p.purchases;
  const result=await decision(session.w,action,pause);
  // Mark only the first paid receipt. An older household can start a
  // price book midway through its command history, including after import.
  const saved=!book&&p.purchases?{...action,firstReceipt:true}:
    action?.kind==='whistle'&&result.ok?{...action,horseDetour:true}:action;
  session.record.moves.push([0,saved,!!result.ok]);
  return result;
}

// Compare a copy of the claimed world after replacing only display fields
// with their replayed values. Never transfer a field in the other direction.
function review(target,actual,damage){
  const items=[],p=actual.players.p1,claim=target.players.p1;
  if(damage?.checksum)items.push('file checksum');
  if(damage?.notices||!agrees(target.events,actual.events))items.push('recent notices');
  const checked={...claim};
  if(!agrees(claim.banner,p.banner)){
    checked.banner=p.banner;
    items.push('milestone banner');
  }
  if(claim.lastTrial&&p.lastTrial&&claim.lastTrial.reason!==p.lastTrial.reason){
    checked.lastTrial={...claim.lastTrial,reason:p.lastTrial.reason};
    items.push('challenge message');
  }
  const history=claim.story.history.map((row,i)=>{
    const line=p.story.history[i];
    return line?{...row,title:line.title,text:line.text,speaker:line.speaker}:row;
  });
  if(damage?.wording||!agrees(history,claim.story.history)){
    checked.story={...claim.story,history};
    items.push('journal wording');
  }
  const corrected={...target,events:actual.events,players:{...target.players,p1:checked}};
  if(!agrees(corrected,actual))return null;
  return items;
}

export async function replay({w:target,record,damage},pause,{recover=false}={}){
  const different=reason=>{throw Error((reason||'The replay differs from the saved household.')+' No save was replaced.');};
  if(damage&&!recover)different();
  const {w}=settle({seed:target.seed,difficulty:target.difficulty,look:record.look});
  let at=0,changes=0;
  const report=async tick=>{await pause(tick,target.tick);at=tick;changes=0;};
  for(const row of record.moves){
    if(row[0]===0){
      const p=w.players.p1,book=p.purchases;
      const result=await decision(w,row[1],report);
      if(!!result.ok!==row[2])different(recover&&'A recorded action gave a different result.');
      // Pre-book purchases still transfer exactly their goods and money.
      // They never contribute to the first recorded average. Compare the
      // complete result, including every later receipt, at the end.
      if(!book&&p.purchases&&row[1].firstReceipt!==true)delete p.purchases;
      // Unmarked calls keep their original route, including after a
      // mid-call export. A refused second whistle never changes a route.
      if(result.ok&&row[1].kind==='whistle'&&row[1].horseDetour!==true)delete p.horseDetour;
      changes++;
    }else{
      const controls=input(row);
      for(let i=0;i<row[0];i++){
        tick(w,controls);
        if(w.tick-at>=125)await report(w.tick);
      }
    }
    if(w.tick>target.tick)different();
    if(changes>=32||w.tick-at>=125)await report(w.tick);
  }
  const actual=JSON.parse(JSON.stringify(w));
  if(damage||!agrees(actual,target)){
    if(!recover)different();
    const items=review(target,actual,damage);
    if(!items){
      if(!agrees(actual.players.p1.bag,target.players.p1.bag)||!agrees(actual.market,target.market))
        different('The crowns or goods differ from the replay.');
      different();
    }
    return {w,record,repair:{day:w.day,time:clockText(w),tick:w.tick,items}};
  }
  return {w,record};
}
