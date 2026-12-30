// A sounder has a single authority body. The two young use the same path
// and the same clock as their mother. They cannot be targeted or collide.
import { Group } from '../../../kitchen/vendor/r187/three.module.js';
import { boarSites } from '../boar-sites.js';
import { bearing, clamp, deltaAngle, distance, ground, hallAt } from '../valley.js';
import { HZ } from '../mechanics.js';
import { animal } from './creatures.js';
import { animate, dispose } from './rig.js';
import { sat } from './forms.js';
import { habitatGround } from './wallow.js';

const half=Math.PI*.5;

function nursery(site){
  const runs=[];
  let length=0;
  for(let k=1;k<site.route.length;k++){
    const a=site.route[k-1],b=site.route[k],d=distance(a,b);
    const dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
    runs.push({a,dx,dz,d,start:length,yaw:Math.atan2(dx,dz)});
    length+=d;
  }
  // Distance measured along the actual path, including any detours. On
  // alarm the young keep running up this path, away from the charge.
  function locate(q){
    let best=Infinity,s=0;
    for(const run of runs){
      const {a,dx,dz,d,start}=run,x=q.x-a.x,z=q.z-a.z;
      const u=clamp(x*dx+z*dz,0,d),err=(x-u*dx)**2+(z-u*dz)**2;
      if(err<best){s=start+u;best=err;}
    }
    return s;
  }
  function trail(slot,s,lateral){
    const run=runs.find(e=>s<=e.start+e.d)??runs.at(-1);
    const u=clamp(s-run.start,0,run.d);
    slot.x=run.a.x+run.dx*u+run.dz*lateral;
    slot.z=run.a.z+run.dz*u-run.dx*lateral;
    slot.yaw=run.yaw;
  }
  return {length,locate,trail};
}

function offset(slot,at,yaw,side,ahead){
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  slot.x=at.x+dz*side+dx*ahead;
  slot.z=at.z-dx*side+dz*ahead;
}

function young(slot,q,site,path,at,time,reduced){
  const k=slot.index,s=k?1:-1;
  const beat=(time+3.785*k)%14.53,turn=reduced?0:Math.sin(time*1.486+k*2.49);
  const motion=q.motion,alarm=motion==='warn'||motion==='charge'||motion==='retreat';
  if(motion==='sleep'){
    const yaw=Math.PI-bearing(site.home,site.wallow);
    offset(slot,site.home,yaw,s*.456,.764+.036*turn);
    slot.yaw=yaw+Math.PI+s*.277+.056*turn;
    // One of the striped young stirs and noses the sow's flank.
    slot.motion=beat<9.204?'sleep':beat<13.087?'root':'idle';
  }else if(motion==='wallow'){
    const yaw=Math.PI-bearing(site.wallow,site.field);
    offset(slot,site.wallow,yaw,k?1.063:-.742,k?.61:-.86);
    slot.yaw=yaw+(k?-1.824:.736)+turn*.163;
    slot.motion=!k&&beat<6.841?'wallow':beat<11.291?'root':'idle';
  }else if(motion==='root'){
    path.trail(slot,at-(k?2.37:1.283),s*.315);
    slot.yaw+=s*.291+turn*.128;
    slot.motion=beat<10.361?'root':'idle';
  }else if(alarm){
    if(at<.63){
      // At the nest a path to the rear does not exist. The young scatter
      // sideways into the hedge before the sow crosses her first metre.
      const entry=Math.PI-bearing(site.home,site.wallow);
      const heading=q.attack?Math.PI-q.attack.yaw:entry;
      const flank=Math.cos(entry-heading)<0?-s:s;
      offset(slot,site.home,heading,flank*1.054,-.478);
      slot.yaw=heading-flank*.247;
      slot.motion='idle';
      return;
    }
    const elapsed=time-(q.attack?.at??q.since)/HZ;
    const ahead=motion==='retreat'?5.731:clamp((elapsed+1.32)*3.618,0,5.731);
    const progress=at-ahead-k*.921;
    path.trail(slot,Math.max(.364,progress),s*(progress<.364?.772:.269));
    slot.yaw+=Math.PI;
    const a=q.attack;
    if(a){
      const dx=Math.sin(a.yaw),dz=-Math.cos(a.yaw);
      const x=slot.x-a.x,z=slot.z-a.z;
      const lateral=x*dz-z*dx,forward=x*dx+z*dz;
      if(forward>-.28&&forward<a.reach+.3&&Math.abs(lateral)<1.3){
        const aside=s*(1.332+.079*k)-lateral;
        slot.x+=aside*dz;slot.z-=aside*dx;
      }
    }
    slot.motion='idle';
  }else{
    // Follow in single file. Do not walk through a bend as the sow turns.
    path.trail(slot,at,0);
    const sign=Math.cos(Math.PI-q.yaw-slot.yaw)<0?-1:1;
    const along=at-sign*(1.106+k*.927+.121*turn);
    const atEnd=along<0||along>path.length;
    path.trail(slot,along,s*(atEnd?.584:.151+.039*turn));
    slot.yaw+=sign<0?Math.PI:0;
    slot.motion='idle';
  }
}

function family(scene,site,seed){
  const group=new Group(),path=nursery(site);
  group.name=site.id+' · sounder';
  let terrain,sow,previous=-1,between=0;
  const slots=[{index:0},{index:1}];
  scene.add(group);
  function member(key,juvenile,index){
    const obj=animal('boar',{seed:key,juvenile,tusks:!juvenile,
      color:juvenile?(index?0x995127:0xbf7a37):site.site==='camp'?0x645044:0x4e403a});
    if(juvenile)obj.scale.setScalar(index?.877:.949);
    obj.name=key;
    group.add(obj);
    return obj;
  }
  function pose(obj,w,x,z,yaw,speed,motion,phase,time,dt,hard,shadows,isYoung,mud){
    const d=Math.hypot(obj.position.x-x,obj.position.z-z);
    const snap=hard||d>6||motion==='charge';
    const blend=snap?1:1-Math.exp(-dt*(isYoung?7.72:21));
    const step=isYoung?Math.min(blend*d,dt*5.63):blend*d;
    const f=snap||!d?1:step/d;
    if(isYoung){
      speed=snap?speed:dt?step/dt:obj.userData.speed??0;
      if(speed>.248){
        if(!snap)yaw=Math.atan2(x-obj.position.x,z-obj.position.z);
        motion=speed>2.41?'run':'walk';
      }
    }
    obj.userData.speed=speed;
    obj.position.x+=(x-obj.position.x)*f;
    obj.position.z+=(z-obj.position.z)*f;
    obj.position.y=ground(obj.position.x,obj.position.z,w.seed);
    const turn=snap?1:1-Math.exp(-dt*(motion==='warn'?14:9.5));
    obj.rotation.y+=deltaAngle(obj.rotation.y,yaw)*turn;
    animate(obj,{time,dt:snap?undefined:dt,speed,phase,action:motion,ground:w,mud});
    shadows?.add(obj,isYoung?.683:1.287,isYoung?1.147:2.193);
  }
  function update(w,p,dt,sparse,reduced,shadows){
    const q=w.herds.find(a=>a.id===site.id&&a.kind==='boar');
    const bath=distance(site.wallow,p);
    group.visible=!!q&&!hallAt(p.x)&&bath<(sparse?38:64);
    if(!group.visible){previous=-1;return;}
    if(!terrain){terrain=habitatGround(site,seed);group.add(terrain);}
    terrain.visible=bath<(sparse?32:48);
    const active=distance(p,q)<(sparse?23:39);
    if(!active){
      if(sow){
        sow.visible=false;
        for(const s of slots)s.obj.visible=false;
      }
      previous=-1;
      return;
    }
    if(!sow){
      sow=member(q.id,false);
      for(const s of slots)s.obj=member(q.id+' · piglet '+(s.index+1),true,s.index);
    }
    const hard=previous<0||w.tick<previous||w.tick-previous>HZ*2;
    between=w.tick===previous?Math.min(.955,between+dt*HZ):0;
    previous=w.tick;
    const tick=w.tick+between,time=tick/HZ;
    const phase=sat((tick-q.since)/Math.max(1,q.until-q.since));
    const yaw=q.motion==='sleep'?half-bearing(site.home,site.wallow):
      q.motion==='wallow'?Math.PI-bearing(site.wallow,site.field):
      Math.PI-(q.motion==='warn'||q.motion==='charge'?q.attack?.yaw??q.yaw:q.yaw);
    sow.visible=true;
    const rest=reduced&&q.motion==='wallow'?'sleep':q.motion;
    const mud=q.motion==='sleep'?0:q.motion==='wallow'?sat(.27+(tick-q.since)/41):
      q.motion==='root'?.639:sat(1-distance(q,site.wallow)*.077);
    pose(sow,w,q.x,q.z,yaw,q.speed,rest,phase,time,dt,hard,shadows,false,mud);
    const origin=q.attack?.x!=null?q.attack:q;
    const at=path.locate(origin);
    for(const s of slots){
      young(s,q,site,path,at,time,reduced);
      if(reduced&&s.motion==='wallow')s.motion='sleep';
      s.obj.visible=true;
      pose(s.obj,w,s.x,s.z,s.yaw,q.motion==='walk'?q.speed:0,s.motion,0,time,dt,hard,shadows,true,mud*.62);
    }
  }
  return {update,dispose(){dispose(group);}};
}

export function habitats(scene,seed){
  let groups;
  return {
    update(w,p,camera,time,dt,quality,opts={}){
      groups??=boarSites(seed,w).map(site=>family(scene,site,seed));
      const delta=opts.paused?0:clamp(dt,0,.1);
      for(const g of groups)g.update(w,p,delta,quality==='light',opts.reduced,opts.shadows);
    },
    dispose(){for(const g of groups??[])g.dispose();}
  };
}
