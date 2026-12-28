import { addPlayer, command, restInSteps, tick } from '../frontier/simulation.js';
import { agrees, input, journey, walking } from '../frontier/record.js';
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
  const result=await decision(session.w,action,pause);
  session.record.moves.push([0,action,!!result.ok]);
  return result;
}

export async function replay({w:target,record},pause){
  const {w}=settle({seed:target.seed,difficulty:target.difficulty,look:record.look});
  let at=0,changes=0;
  const report=async tick=>{await pause(tick,target.tick);at=tick;changes=0;};
  const different=()=>{throw Error('The replay differs from the saved household. No save was replaced.');};
  for(const row of record.moves){
    if(row[0]===0){
      const result=await decision(w,row[1],report);
      if(!!result.ok!==row[2])different();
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
  if(!agrees(JSON.parse(JSON.stringify(w)),target))different();
  return {w,record};
}
