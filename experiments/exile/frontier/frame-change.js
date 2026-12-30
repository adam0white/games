// Keep the last *displayed* transform. A reply, a new camera mode, or a
// second tap mid-turn must start there, including the off-axis projection.
// Changes of world space are handled separately before drawing a new scene.
const bound=(x,r)=>Math.max(-r,Math.min(r,x));
const difference=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);

export function frameChange(camera){
  let prior=null,from=null,elapsed=0,duration=0;
  const desired=camera.position.clone();
  const start=desired.clone(),end=desired.clone(),anchor=desired.clone(),offset=desired.clone();
  const rotation=camera.quaternion.clone(),angles=camera.rotation.clone();
  // Describe a shot by the subject's position on screen and its depth.
  // An orbit in these coordinates keeps a speaker in view even if the
  // conversation starts from the opposite side of the road.
  function relative(out,at,point,shot){
    rotation.setFromEuler(angles.set(shot.pitch,shot.yaw,0,'YXZ'));
    out.subVectors(at,point).applyQuaternion(rotation.invert());
    if(out.z<=.25)return false;
    const scale=out.z*Math.tan(shot.fov*Math.PI/360)/shot.zoom;
    out.x/=scale;out.y/=scale;
    return Math.abs(out.x)<1.5&&Math.abs(out.y)<1.5;
  }
  // Take the shorter path around the traveller's shoulder. Keep the
  // chosen side as the speaker turns, adjusting the arc to clear it.
  function shoulder(shot){
    if(!shot.approach)return 0;
    return shot.side*Math.min(.61,Math.max(0,.45-.5*shot.side*shot.approach*shot.turn));
  }
  function reset(){prior=from=null;}
  function apply(key,dt,width,height,reduced,subject,closeup,pivot){
    const v=camera.view;
    let x=v?.enabled?v.offsetX/width:0,y=v?.enabled?v.offsetY/height:0;
    let yaw=camera.rotation.y,pitch=camera.rotation.x,fov=camera.fov,zoom=camera.zoom;
    const position=camera.position;
    const next={key,width,height,x,y,yaw,pitch,fov,zoom,portrait:Number(!!subject),closeup:Number(!!closeup)};
    if(!prior||prior.width!==width||prior.height!==height||reduced){
      prior={...next,at:position.clone(),subject:subject?.clone(),pivot:pivot?.clone()};from=null;return;
    }
    const step=Math.min(.05,dt);
    if(prior.key!==key){
      from={...prior,at:prior.at.clone(),turn:difference(prior.yaw,yaw)};elapsed=0;
      const angle=Math.hypot(from.turn,pitch-from.pitch);
      // Smoothstep peaks at 1.5 times its mean speed. Allow more time
      // for an orbit or a long climb than for changing speaking distance.
      duration=Math.max(.22,1.5*angle/4.8,1.5*Math.abs(from.fov-fov)/100,
        Math.min(.85,.17+.036*from.at.distanceTo(position)),1.5*Math.hypot(x-from.x,y-from.y)/1.54);
      if(subject||prior.subject){
        from.point=(prior.subject||subject).clone();
        from.orbit=relative(start,from.at,from.point,from)&&relative(end,position,subject||from.point,next);
        if(from.orbit){
          from.approach=from.key==='follow'?1:key==='follow'?-1:0;
          from.side=from.approach*from.turn<-.32?-1:1;
          const depthTime=1.5*Math.abs(Math.log(end.z/start.z))/4.2;
          duration=Math.max(duration,1.5*angle/4,depthTime,1.24*Math.abs(shoulder(from)));
          // On a long orbit move close first and pull back last.
          // This takes the traveller out of the frame even in landscape.
          from.dolly=from.approach?Math.min(duration,Math.max(.62,depthTime)):duration;
        }
      }
    }
    if(from)elapsed+=step;
    const t=from?ease(Math.min(1,elapsed/duration)):1;
    if(from?.orbit)from.orbit=relative(end,position,subject||from.point,next);
    if(t<1){
      if(!from.orbit)position.lerpVectors(from.at,desired.copy(position),t);
      from.turn+=difference(from.turn,yaw-from.yaw);
      yaw=from.yaw+from.turn*t;
      if(from.orbit)yaw+=shoulder(from)*Math.sin(Math.PI*t);
      pitch=mix(from.pitch,pitch,t);
      x=mix(from.x,x,t);y=mix(from.y,y,t);
      fov=mix(from.fov,fov,t);zoom=mix(from.zoom,zoom,t);
    }
    const angle=difference(prior.yaw,yaw);
    const aim=Math.hypot(angle,pitch-prior.pitch);
    const factor=aim>0?Math.min(1,Math.min(.23,step*6.5)/aim):1;
    if(factor<1){
      yaw=prior.yaw+angle*factor;pitch=mix(prior.pitch,pitch,factor);
    }
    // A drag while leaving a conversation can extend the turn. Keep
    // the position and bearing together until the camera catches up.
    if(t===1&&(factor===1||!from?.orbit))from=null;
    fov=prior.fov+bound(fov-prior.fov,step*100);
    zoom=prior.zoom+bound(zoom-prior.zoom,step*3);
    x=prior.x+bound(x-prior.x,step*1.7);
    y=prior.y+bound(y-prior.y,step*1.7);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    let travel=t;
    if(from?.orbit){
      const wait=from.approach<0?duration-from.dolly:0;
      travel=ease(Math.max(0,Math.min(1,(elapsed-wait)/from.dolly)));
      const depth=start.z*(end.z/start.z)**travel,scale=depth*Math.tan(fov*Math.PI/360)/zoom;
      anchor.lerpVectors(from.point,subject||from.point,t);
      offset.set(mix(start.x,end.x,t)*scale,mix(start.y,end.y,t)*scale,depth);
      position.copy(anchor).add(offset.applyQuaternion(camera.quaternion));
    }
    const portrait=from?mix(from.portrait,next.portrait,travel):next.portrait;
    const close=from?mix(from.closeup,next.closeup,travel):next.closeup;
    // Limit translation in the traveller’s rotating frame. Clipping the arc
    // as a straight line pushes them out of view on a wide orbit.
    if(pivot&&!from&&angle)prior.at.sub(pivot).applyAxisAngle(camera.up,angle*factor).add(pivot);
    const delta=prior.at.distanceTo(position);
    // The fastest cart crosses 2.4 m in a 10 Hz draw. Follow the visible
    // movement, keeping the ordinary pan limit for a jump or a still shot.
    let limit=step*39;
    if(delta>limit&&pivot&&prior.pivot&&!from){
      const shift=pivot.distanceTo(prior.pivot);
      if(shift<=27*.105)limit=Math.max(limit,Math.min(shift*1.1,27*Math.min(.105,dt)));
    }
    if(delta>limit)position.lerpVectors(prior.at,desired.copy(position),limit/delta);
    const adjust=camera.fov!==fov||camera.zoom!==zoom;
    camera.fov=fov;camera.zoom=zoom;
    if(x!==next.x||y!==next.y){
      if(x||y)camera.setViewOffset(width,height,width*x,height*y,width,height);
      else camera.clearViewOffset();
    }else if(adjust)camera.updateProjectionMatrix();
    Object.assign(prior,{key,x,y,yaw,pitch,fov,zoom,portrait,closeup:close});
    prior.at.copy(position);
    prior.pivot=pivot?(prior.pivot||pivot.clone()).copy(pivot):null;
    prior.subject=subject?(prior.subject||subject.clone()).copy(subject):null;
  }
  return {apply,reset,get moving(){return !!from;},get focus(){return from?.orbit?anchor:null;},
    get portrait(){return prior?.portrait||0;},get closeup(){return prior?.closeup||0;}};
}

// Crossing a doorway, boarding another map or returning to a new
// position has no continuous line through this scene. Keep the old frame
// until the view is covered. Never fly the camera through the terrain.
// The simulation and controls do not wait for presentation.
export function sceneBridge(surface){
  let old=null,cover,level=0,closing=false,opening=false;
  function reset(){
    old=null;closing=opening=false;level=0;
    cover?.remove();cover=null;
  }
  function show(){
    if(!cover){
      cover=surface.ownerDocument.createElement('div');
      cover.dataset.sceneBridge='';
      cover.setAttribute('aria-hidden','true');
      cover.style.cssText='position:fixed;inset:0;background:#152932;pointer-events:none';
      const top=surface.ownerDocument.getElementById('alderCanvas')||surface;
      top.after(cover);
    }
    cover.style.opacity=String(ease(level));
  }
  function next(p,stage,dt,reduced){
    if(!closing&&old&&(old.stage!==stage||Math.hypot(p.x-old.x,p.z-old.z)>9)){
      closing=true;opening=false;
    }
    if(closing){
      level=Math.min(1,level+Math.min(dt,.05)/(reduced ? .095 : .145));
      show();
      if(level<1)return 'hold';
      closing=false;opening=true;
      old={x:p.x,z:p.z,stage};
      return 'cross';
    }
    old={x:p.x,z:p.z,stage};
    if(opening){
      level=Math.max(0,level-Math.min(dt,.05)/(reduced ? .12 : .215));
      if(level)show();
      else{opening=false;cover.remove();cover=null;}
    }
    return 'draw';
  }
  return {next,reset};
}
