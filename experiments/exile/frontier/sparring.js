// Borrow a patch of open ground in a throwaway valley. Use the campaign's
// own telegraph, guard, riposte and damage. Guided exchanges wait for input.
// At full speed the same clock never waits.
import { createWorld, addPlayer, tick, command } from './simulation.js';
import { warning, parryAt } from './defence.js';
import { HZ } from './mechanics.js';
import { bearing } from './valley.js';

export function sparring(live=false,look,{firstBlock=false,difficulty='road'}={}){
  const w=createWorld({seed:42,difficulty}),p=addPlayer(w,'p1');
  if(look)p.look={...look};
  // The raider starts in sight, just outside the guard arc. One ordinary
  // swing gives the player an opening even without a last-moment parry.
  Object.assign(p,{x:-89,z:63,yaw:firstBlock?-1.3:0});
  // Keep distinct actor ids when the same renderer moves to parry practice.
  const foe=w.enemies.find(e=>e.kind===(firstBlock?'raider':'captain'));
  w.enemies=[foe];
  foe.home={x:p.x,z:p.z-1.9};
  Object.assign(foe,foe.home);
  foe.cooldown=firstBlock?1:Math.ceil(.7*HZ);
  foe.yaw=bearing(foe,p);
  let stage=firstBlock?'face':'ready',impact=0;
  const finished=()=>['hit','block','landed','late'].includes(stage);
  const waiting=block=>finished()||stage==='face'||stage==='reply'||stage==='blocked'&&block||
    !live&&(stage==='counter'||stage==='guard'&&!block);
  function face(){
    if(stage!=='face')return;
    p.yaw=bearing(p,foe);stage='ready';
    step(false);
  }
  function strike(){
    if(stage!=='counter'&&stage!=='reply')return false;
    if(!command(w,p.id,{kind:'strike',yaw:p.yaw}).ok)return false;
    stage='strike';
    return true;
  }
  function step(block){
    if(waiting(block))return;
    tick(w,{p1:{block,yaw:p.yaw}});
    if(stage==='blocked'){
      stage='reply';
    }else if(stage==='strike'){
      if(foe.health<foe.max)stage='landed';
      else if(!p.attack&&p.until<=w.tick)stage='late';
    }else if(stage==='counter'){
      if(w.tick>=p.counterUntil)stage='late';
    }else if(impact&&w.tick>=impact){
      stage=p.counterUntil>w.tick?'counter':p.health<100?'hit':firstBlock?'blocked':'block';
    }else{
      const cue=warning(w,p);
      if(!cue)return;
      impact=cue.at;
      // Guard starts in the next simulation tick.
      const window=parryAt({...p,guardSince:w.tick+1},impact);
      stage=firstBlock||window?'guard':'watch';
    }
  }
  return {w,p,foe,live,firstBlock,face,step,strike,waiting,get stage(){return stage;},get finished(){return finished();}};
}
