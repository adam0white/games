// Borrow a patch of open ground in a throwaway valley. Use the campaign's
// own telegraph, captain, guard, riposte and damage. The guided exchange
// stops time twice. At full speed the same clock never waits for input.
import { createWorld, addPlayer, tick, command } from './simulation.js';
import { spawnFoe } from './combat.js';
import { warning, parryAt } from './defence.js';
import { HZ } from './mechanics.js';

export function sparring(live=false,look){
  const w=createWorld({seed:42,difficulty:'road'}),p=addPlayer(w,'p1');
  if(look)p.look={...look};
  Object.assign(p,{x:-89,z:63,yaw:0});
  w.enemies=[];
  const foe=spawnFoe(w,'captain',p.x,p.z-1.9);
  foe.cooldown=Math.ceil(.7*HZ);
  let stage='ready',impact=0;
  const finished=()=>['hit','block','landed','late'].includes(stage);
  function strike(){
    if(stage!=='counter'||!command(w,p.id,{kind:'strike',yaw:p.yaw}).ok)return false;
    stage='strike';
    return true;
  }
  function step(block){
    if(finished()||!live&&(stage==='counter'||stage==='guard'&&!block))return;
    tick(w,{p1:{block,yaw:p.yaw}});
    if(stage==='strike'){
      if(foe.health<foe.max)stage='landed';
      else if(!p.attack&&p.until<=w.tick)stage='late';
    }else if(stage==='counter'){
      if(w.tick>=p.counterUntil)stage='late';
    }else if(impact&&w.tick>=impact){
      stage=p.counterUntil>w.tick?'counter':p.health<100?'hit':'block';
    }else{
      const cue=warning(w,p);
      if(!cue)return;
      impact=cue.at;
      // Guard starts in the next simulation tick.
      const window=parryAt({...p,guardSince:w.tick+1},impact);
      stage=window?'guard':'watch';
    }
  }
  return {w,p,foe,live,step,strike,get stage(){return stage;},get finished(){return finished();}};
}
