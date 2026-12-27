// A preview can sample a pose by time without running a clock. A live actor
// advances by elapsed frames, so changing speed never multiplies the whole
// time since the game started. Repeated renders of a paused tick stay still.
export function frameStep(actor,state) {
  if(state.dt==null)return -1;
  const now=state.time;
  if(now!=null&&actor.frame===now)return 0;
  actor.frame=now;
  return Math.max(0,Math.min(.1,state.dt));
}

export function stridePhase(actor,time,step,hz,move) {
  const value=step<0?time*hz:(actor.gait??0)+step*hz*move;
  actor.gait=value-Math.floor(value);
  return actor.gait;
}

export function transition(actor,key,active,step,seconds) {
  const to=active?1:0;
  const f=actor[key]??to;
  const v=step<0?to:Math.max(0,Math.min(1,f+(to?1:-1)*step/seconds));
  actor[key]=v;
  return v*v*(3-2*v);
}
