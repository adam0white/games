// A book can cost time in a party. Save only the destination and the
// rider's last position. Never carry a movement key or a stale waypoint.
export function roadBookmark({p,pin},goal){
  if(!goal?.route||!goal.site||goal.here||goal.stop||goal.trial||goal.companion||goal.carrier||
    p.health<=0||p.swimming||p.aboard)return null;
  // On one island the pier and the station can share the same site id.
  const {site,npc,door,landing}=goal;
  const {id,x,z,mounted}=p;
  return {id,x,z,mounted,pin,site,npc,door,landing};
}
export function sameRoad(before,after){
  return !!(before&&after&&before.id===after.id&&before.mounted===after.mounted&&before.pin===after.pin&&
    before.site===after.site&&before.npc===after.npc&&before.door===after.door&&before.landing===after.landing&&
    Math.hypot(before.x-after.x,before.z-after.z)<3);
}

// R only steers while the rider supplies forward input. The next bend can
// change when a road floods, so take a new reading from the accepted world.
// At the end of the route release forward before walking beyond the marker.
export function roadBearing(){
  let resolve=null,arrived=false,next=0,point=null,limit;
  function release(){resolve=null;arrived=false;next=0;point=null;}
  // The rider may stop at a bend. Recheck it on the very next stride.
  function pause(){if(arrived)release();else next=0;}
  function face(first,read){
    release();
    if(read){point=first;resolve=read;}
  }
  function steer(d,now,interrupt=false){
    if(!resolve)return null;
    if(interrupt||Math.abs(d.x)>.22||d.z>0){release();return null;}
    if(d.z>=-.08){
      pause();
      return null;
    }
    let blocked=false;
    if(!arrived&&now>=next){
      const goal=resolve();
      blocked=!!goal?.stop;
      arrived=blocked||!goal?.point||!goal.route||!!goal.here;
      point=arrived?null:goal.point;
      limit=arrived?undefined:goal.limit;
      next=now+90;
    }
    return limit===undefined?{stop:arrived,blocked,point}:{stop:limit===0,blocked,point,limit};
  }
  return {face,pause,release,steer,get active(){return !!resolve&&!arrived;}};
}
