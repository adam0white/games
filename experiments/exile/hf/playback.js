import { addPlayer, command, replayCommand, restInSteps, tick } from '../frontier/simulation.js';
import { customs } from '../frontier/story/coat.js';
import { agrees, input, journey, walking, passages } from '../frontier/record.js';
import { deltaAngle } from '../frontier/valley.js';
import { clockText } from '../frontier/mechanics.js';
import { replayPetition } from '../frontier/story/bowl.js';
import { openValley } from './host.js';
import { prime } from './kernel.js';
import { prepareEarlier } from './runtime.js';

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

const decision=(w,action,pause,acceptedHistory=false)=>action?.kind==='rest'&&!Object.hasOwn(action,'cancel')
  ?restInSteps(w,'p1',pause):acceptedHistory?replayCommand(w,action):command(w,'p1',action);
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
  if(claim.lastTrial&&p.lastTrial&&(claim.lastTrial.reason!==p.lastTrial.reason||
      !agrees(claim.lastTrial.finish,p.lastTrial.finish))){
    checked.lastTrial={...claim.lastTrial,reason:p.lastTrial.reason};
    if(p.lastTrial.finish)checked.lastTrial.finish=p.lastTrial.finish;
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

// Source is the independently opened cabinet at its displayed revision.
// A new game never writes its parent. An imported branch has to play
// through every earlier decision before it can benefit from a custom.
export function newGamePlus(source,options,custom){
  const {w,record}=source;
  const p=w.players.p1;
  if(!options.lived||w.hf&&!options.hf||w.rules&&options.rules!==w.rules||Object.keys(w.players).length!==1||!customs(w,p).includes(custom))
    throw Error('That custom was not earned. No save was replaced.');
  const next=settle(options);
  next.w.custom=custom;
  // The compressed prefix is immutable. Later saves seal only the new tail.
  if(record.past)next.record.past=record.past.slice();
  if(record.legacyRows!==undefined)next.record.legacyRows=record.legacyRows;
  const chapter=[-1,w.seed,w.difficulty,w.tick,record.look,w.lived||0,custom];
  if(w.hf)chapter.push(w.hf);
  if(w.rules)chapter.push(w.rules);
  next.record.moves=[...record.moves,chapter];
  return next;
}

async function playPart(w,record,part,pause,different,recover,turn){
  let at=0,changes=0;
  const legacyRows=record.legacyRows??part.end;
  const report=async tick=>{await pause(tick);at=tick;changes=0;};
  for(let i=part.from;i<part.end;i++){
    const row=record.moves[i];
    if(row[0]===0){
      const p=w.players.p1,book=p.purchases;
      let result=await decision(w,row[1],report,row[2]===true);
      // Rebuild only a previously accepted, unsigned petition action.
      // No client flag selects this path. The whole replay must agree.
      if(!result.ok&&row[2])result=replayPetition(p.story,row[1],()=>command(w,'p1',row[1]))??result;
      if(!!result.ok!==row[2])different(recover&&'A recorded action gave a different result.');
      // Dismounting immediately after a reversal leaves a second trace
      // of the rider's heading. Only use it while that horse stays put.
      if(turn?.last&&result.ok&&row[1].kind==='mount'&&!p.mounted&&turn.last===record.moves[i-1])
        turn.parked={row:turn.last,horse:p.horse,x:p.horse.x,z:p.horse.z};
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
      if(turn&&!part.hf&&i<legacyRows&&Object.is(row[1],0)&&row[2]>0&&row[4]<2){
        if(turn.retry===row||turn.dismount===row)controls.p1.x=-0;
        else if(!turn.retry){
          const yaw=w.players.p1.yaw;
          if(Math.abs(deltaAngle(yaw,Math.PI)-deltaAngle(yaw,-Math.PI))>Math.PI)turn.last=row;
        }
      }
      for(let i=0;i<row[0];i++){
        tick(w,controls);
        if(w.tick-at>=125)await report(w.tick);
      }
    }
    if(w.tick>part.tick)different();
    if(changes>=32||w.tick-at>=125)await report(w.tick);
  }
  if(w.tick!==part.tick)different();
}

// Old controls could round westward motion to -0. JSON lost the sign.
// On a clean import, retry the last ambiguous reversal once. A parked
// horse can independently identify a turn before dismounting. Never
// retry a cancelled read or repair fields on this second pass.
class ReplayDifference extends Error {}
export async function replay(file,pause,{recover=false}={}){
  const turn=recover&&!file.damage?{}:null;
  try{return await playFile(file,pause,recover,turn);}
  catch(error){
    if(!(error instanceof ReplayDifference)||!turn?.last)throw error;
    const checking=(at,total)=>pause(at,total,'Checking an earlier turn');
    try{return await playFile(file,checking,false,{retry:turn.last,dismount:turn.dismount});}
    catch(second){throw second instanceof ReplayDifference?error:second;}
  }
}
async function playFile({w:target,record,damage},pause,recover,turn){
  const different=reason=>{throw new ReplayDifference((reason||'The replay differs from the saved household.')+' No save was replaced.');};
  if(damage&&!recover)different();
  const {parts,total}=passages(target,record);
  if(turn?.retry)await pause(0,total);
  for(const hf of new Set(parts.map(part=>part.hf)))await prepareEarlier(hf);
  let elapsed=0,w,custom;
  for(const part of parts){
    w=settle(part).w;
    if(custom)w.custom=custom;
    await playPart(w,record,part,tick=>pause(elapsed+tick,total),different,recover,turn);
    if(part.custom&&!customs(w,w.players.p1).includes(part.custom))
      different('That custom was not earned.');
    custom=part.custom;
    elapsed+=w.tick;
  }
  const actual=JSON.parse(JSON.stringify(w));
  if(damage||!agrees(actual,target)){
    if(!recover)different();
    const items=review(target,actual,damage);
    if(!items){
      const park=turn?.parked,p=w.players.p1,claim=target.players.p1;
      if(park&&!p.mounted&&p.horse===park.horse&&p.horse.x===park.x&&p.horse.z===park.z&&
          (!agrees(p.horse.x,claim.horse.x)||!agrees(p.horse.z,claim.horse.z))){
        if(agrees(p.yaw,claim.yaw))turn.last=park.row;
        else turn.dismount=park.row;
      }
      if(!agrees(actual.players.p1.bag,target.players.p1.bag)||!agrees(actual.market,target.market))
        different('The crowns or goods differ from the replay.');
      different();
    }
    return {w,record,repair:{day:w.day,time:clockText(w),tick:w.tick,items}};
  }
  // Only the original history could have lost a sign. Later reversals
  // must never displace the turn that just passed a full replay.
  if(turn?.retry&&!w.hf&&record.legacyRows===undefined)record={...record,legacyRows:record.moves.length};
  return {w,record};
}
