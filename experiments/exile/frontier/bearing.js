// R only steers while the rider supplies forward input. The next bend can
// change when a road floods, so take a new reading from the accepted world.
// At the end of the route release forward before walking beyond the marker.
export function roadBearing(){
  let resolve=null,moving=false,arrived=false,next=0,point=null;
  function release(){resolve=null;moving=arrived=false;next=0;point=null;}
  function face(first,read){
    release();
    if(read){point=first;resolve=read;}
  }
  function steer(d,now,interrupt=false){
    if(!resolve)return null;
    if(interrupt||Math.abs(d.x)>.22||d.z>0){release();return null;}
    if(d.z>=-.08){
      if(moving)release();
      return null;
    }
    moving=true;
    let blocked=false;
    if(!arrived&&now>=next){
      const goal=resolve();
      blocked=!!goal?.stop;
      arrived=blocked||!goal?.point||!goal.route||!!goal.here;
      point=arrived?null:goal.point;
      next=now+90;
    }
    return {stop:arrived,blocked,point};
  }
  return {face,release,steer};
}
