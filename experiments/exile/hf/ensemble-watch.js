// Combat keeps the authority's geometry, wind-up and collision. Feed only
// witnessed events to the guard's own run, with no player IDs. Bound the
// mailbox to one dose of movement, strokes and injury per observation.
import { interval,source,witness } from './ensemble-cast.js';

// Like a blow or a wind-up, combat observations use elapsed play ticks.
export const watchTicks=interval;

export function effort(w,r,kind,n){
  if(kind==='stride')r.strides=Math.min(watchTicks,(r.strides??0)+n);
  if(kind==='strike')r.blows=(r.blows??0)+1;
  if(kind==='hit')r.harm=Math.min(1,(r.harm??0)+n);
  if(kind!=='stride'){
    if(!(r.alertUntil>w.tick)){
      r.alarm=true;
      if(r.active?.action==='sleep'||r.asleep)r.rising=w.tick+9;
    }
    r.alertUntil=w.tick+2*watchTicks;
  }
}

export function notice(w,c,r,time){
  const e=w.enemies.find(e=>e.id===c.id);
  const person=c.id,batch=[];
  function add(label,receipt){
    const evidenceId=[label,person,time].join(':');
    batch.push({id:evidenceId,source,at:time,kind:'body.received',payload:{person,evidenceId,receipt}});
  }
  if(r.strides||r.blows){
    const charge=Math.min(.5,(r.strides??0)*.001+(r.blows??0)*.085);
    add('effort',{type:'exerted',actionReceipt:'effort:'+time,costs:{exertion:charge,sleepPressure:charge*.28}});
    r.strides=r.blows=0;
  }
  if(r.harm){
    add('injury',{type:'injured',injury:{part:'torso',severity:Math.min(.44,r.harm*.48),
      healRatePerDay:.46,affects:{moving:.25}}});
    r.harm=0;
  }
  if(r.alarm){
    const evidenceId='alarm:'+person+':'+time;
    batch.push({id:evidenceId,source,at:time,kind:'observation.received',payload:{person,evidenceId,percepts:[
      witness(evidenceId,time,'alarm','heard',-.5,'Someone is at my post.'),
    ]}});
    r.alarm=false;
  }
  const down=e.health<=0;
  if(down&&!r.down)add('fall',{type:'fallen',cause:'A blow on the road'});
  if(!down&&r.down)add('stand',{type:'stood',actionReceipt:'return:'+time});
  r.down=down;
  r.alert=!down&&r.alertUntil>w.tick;
  return batch;
}

export function stance(w,r,raid){
  const alert=r.alertUntil>w.tick;
  const sleeping=r.active?.action==='sleep'||r.asleep;
  const asleep=!raid&&!alert&&sleeping;
  const resting=r.active?.action==='rest',rest=!alert&&resting;
  const spent=r.strain>=.58;
  // Pressed raiders take a short breather. A sleeper still needs a moment
  // to rise after the footstep or hit that roused them.
  const rising=r.rising>w.tick||sleeping&&alert;
  const pause=rising||resting&&(raid||alert);
  const range=asleep?3.25:rest?9:spent?13:18;
  const load=Math.max(0,r.strain-.24);
  return {pause,rising,asleep,rest,spent,range,pace:1-Math.min(.3,load*.41),recovery:1+Math.min(.52,load*.71)};
}
