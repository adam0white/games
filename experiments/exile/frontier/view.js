import * as T from '../../kitchen/vendor/r187/three.module.js';
import { atlas } from './atlas.js';
import { unityView, unityFailed } from './unity/display.js';
import { lensPass } from './lens.js';
import { cameraDistance, limitZoom } from './camera-motion.js';
import { travellerModel, featureKeys } from './faces.js';
import { bellAppearance } from './marsh-bell.js';
import { millPower } from './millrace.js';
import { challengeStage } from './challenge-stage.js';
import { person, animal, setGear, animate, dispose, prop } from './art/index.js';
import { motion } from './art/rig.js';
import { feeding } from './art/feeding.js';
import { faceListener } from './art/pose.js';
import { waters, sloop } from './art/waters.js';
import { atSea, seaBlocked, seaFloor, ISLANDS, SLOOP_SEATS, tideLevel } from './tidewater.js';
import { aboard } from './navigation.js';
import { onDuty } from './attendance.js';
import { gone, unavailable } from './absence.js';
import { seaPeople } from './story/straits.js';
import { habitats } from './art/habitats.js';
import { fauna } from './art/fauna.js';
import { effects } from './art/effects.js';
import { interior, cutaway } from './art/interior.js';
import { paint } from './art/forms.js';
import { plan } from './interior.js';
import { activeStations } from './vaults.js';
import { carrierSpot, marker, wayfarer, workshopAsleep } from './wayfarers.js';
import { localCast } from './residents.js';
import { landscape } from './land.js';
import { atmosphere } from './sky.js';
import { NEEDLE_BEACON, needleView, needleOccludes, needleFloor } from './needle.js';
import { needle } from './art/needle.js';
import { jays } from './art/jays.js';
import { seasons } from './art/seasons.js';
import { wilderness } from './wild.js';
import { hallAt, OFFSETS, BUILDINGS, activeBuildings, scaffoldAt, PLACES, DECK, BRIDGE_LENGTH, bearing, blocked, distance, deltaAngle, floorAt, ground, bank, present, waterLevel, inFootprint, clamp, ramp, geography } from './valley.js';
import { CART_PACE, busy, peaceful, players, HZ } from './mechanics.js';
import { odaLamb } from './combat.js';
import { fallen, presentFoe } from './aftermath.js';
import { residentSpot, caravanAt } from './economy.js';
import { hand, carriesShield, armorOf, equipped } from './progress.js';

// The road from Lambing Hill is straight for 33 m. Leave the centre
// clear for riders. Ease back before the bend and inside the village.
// Use the same line for every viewer, even when time is paused.
export function hillWagon(cart){
  if(!cart.speed||cart.to!=='hill'&&cart.to!=='camp')return cart;
  const d=distance(cart,PLACES.hill);
  if(d>31)return cart;
  const lane=m=>1.56*ramp(5,15,m)*ramp(28,18,m);
  const shift=lane(d),lead=lane(d+(cart.to==='hill'?-2.85:2.85));
  if(!shift&&!lead)return cart;
  // Aim the shafts at the draft horse's section of the same curve.
  return {x:cart.x-Math.cos(cart.angle)*shift,z:cart.z+Math.sin(cart.angle)*shift,
    angle:cart.angle-Math.atan2(lead-shift,2.85)};
}
const ease=(k,dt)=>1-Math.exp(-k*dt);
const stationPose=duty=>duty?.action==='sleep'?'doze':duty?.action;
const actionOf=(w,p)=>{
  if(!p.health)return 'fall';
  if(busy(w,p))return p.motion==='sight'?'gather':p.motion;
  if(p.sailing||p.motion==='warm')return 'sit';
  if(p.swimming)return 'swim';
  if(p.mounted)return 'ride';
  if(p.block)return 'block';
  if(p.climb&&p.speed>0)return 'climb';
  if(w.trial?.carrying[p.id])return 'carry';
  return p.speed>4?'run':p.speed>.2?'walk':'idle';
};
// The view checks this key at frame rate. The look is replaced as
// a unit, so build its feature stamp only on a fitting or a new snapshot.
const stamps=new WeakMap();
function featureStamp(look){
  if(!stamps.has(look))stamps.set(look,featureKeys.map(k=>look[k]||0).join('/'));
  return stamps.get(look);
}
function gear(p){
  const kit=equipped(p,'hand'),body=armorOf(p),weapon=hand(p).kind;
  return {...travellerModel(p),weapon,variant:kit?.type||'none',
    handMark:kit?.id||'',bodyMark:equipped(p,'body')?.id||'',cloakMark:equipped(p,'back')?.id||'',
    handOrb:!!kit?.orb,coatOrb:!!equipped(p,'body')?.orb,capeOrb:!!equipped(p,'back')?.orb,
    handGrade:kit?.grade||0,
    armor:body.kind,shield:carriesShield(weapon),hat:body.kind==='plate'?'helm':'none',
    cape:!!equipped(p,'back')||body.kind==='cloth'};
}
function actorHeight(w,p){
  const y=floorAt(w,p.x,p.z);
  if(p.sailing)return waterLevel(w)+.40;
  if(p.swimming)return waterLevel(w)-.51;
  return y;
}
// Grounded contact even with dynamic shadows disabled.
function contacts(scene){
  const n=64,buf=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const d=Math.hypot(i%n-31.5,(i/n|0)-31.5)/32;
    buf[i*4+3]=Math.max(0,(1-d)*198);
  }
  const tex=new T.DataTexture(buf,n,n);tex.needsUpdate=true;tex.magFilter=T.LinearFilter;
  const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const mesh=new T.InstancedMesh(geo,mat,156),dummy=new T.Object3D();
  mesh.frustumCulled=false;scene.add(mesh);
  // Keep local contact under each planted boot, three millimetres above the ground.
  const stamp=new T.Matrix4(),patch=new T.Matrix4(),feet=['foot-1','foot1'];
  const heel=new T.Vector3();
  let nearby=0;
  function area(position,angle,x,z,lift){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    dummy.position.copy(position);dummy.position.y+=lift;
    dummy.rotation.y=angle;dummy.scale.set(x,1,z);dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++,dummy.matrix);mesh.instanceMatrix.needsUpdate=true;
  }
  function sole(foot,z,width,length){
    stamp.makeScale(width,1,length).setPosition(0,-.077,z);
    patch.multiplyMatrices(foot.matrixWorld,stamp);
    mesh.setMatrixAt(mesh.count++,patch);
  }
  return {
    reset(){mesh.count=0;nearby=0;},
    boots(obj,linear){
      if(mesh.count+(linear?8:4)>mesh.instanceMatrix.count)return;
      const {b,fade}=motion(obj);
      if(fade)return;
      for(const name of feet){
        const foot=b[name];
        foot.updateWorldMatrix(true,false);
        sole(foot,-.003,.28,.345);
        sole(foot,.145,.28,.345);
        // Linear blending leaves a paler edge than direct canvas blending.
        // Add the smaller contact area under each heel and toe.
        if(linear){
          sole(foot,-.027,.239,.257);
          sole(foot,.159,.239,.257);
        }
      }
      mesh.instanceMatrix.needsUpdate=true;
    },
    add(obj,x=1.39,z=1.24){area(obj.position,obj.rotation.y,x,z,.035);},
    resident(obj,d,w,linear){
      this.add(obj);
      // Share the traveller's contact patches with nearby people. Reserve
      // room in the same batch for distant actors, horses and the cart.
      if(d>7||nearby>=4)return;
      const {last,b,fade}=motion(obj);
      if(fade)return;
      if(last==='idle'||last==='talk'){
        nearby++;
        this.boots(obj,linear);
      }else if(last==='sit'){
        nearby++;
        this.add(obj,.72,.61);
        // The toes point up. Only the heels rest on the ground.
        for(const name of feet){
          b[name].localToWorld(heel.set(0,-.08,-.077));
          const y=floorAt(w,heel.x,heel.z);
          if(Math.abs(y-heel.y)>.065)continue;
          heel.y=y;
          area(heel,obj.rotation.y,.28,.31,.008);
          if(linear)area(heel,obj.rotation.y,.212,.227,.008);
        }
      }
    },
    dispose(){mesh.removeFromParent();mesh.dispose();geo.dispose();tex.dispose();mat.dispose();}
  };
}
// A passable object can still obscure a face. Check its footprint against
// the segment from the conversation camera to the speaker, never beyond it.
function inShot(camera,focus,point,radius){
  const x=focus.x-camera.x,z=focus.z-camera.z;
  const dx=point.x-camera.x,dz=point.z-camera.z;
  const t=clamp((dx*x+dz*z)/(x*x+z*z||1),0,1);
  const h=camera.y+t*(focus.y-camera.y)-point.y;
  return h>-.24&&h<2.75&&(dx-t*x)**2+(dz-t*z)**2<radius*radius;
}
function settlements(scene,seed){
  const buildings=new Map();
  const target=new T.Vector3(),section=cutaway(paint,target),restore=new Map();
  let span=0;
  const fires=[],banners=[];
  for(const b of BUILDINGS){
    const y=b.kind==='bridge'?DECK:ground(b.x,b.z,seed);
    if(b.kind==='campfire')fires.push(new T.Vector3(b.x,y,b.z));
    if(b.kind==='banner')banners.push(b.id);
  }
  let nearest=null;
  function update(w,p,time,quality,opening,reduced,dt){
    // Recheck every frame, including turns in place and camera changes.
    for(const [mesh,material] of restore)mesh.material=material;
    restore.clear();span=0;
    target.y=p.y+.32;
    nearest=null;let min=11;
    for(const q of fires){
      const d=distance(p,q);
      if(d<min){min=d;nearest=q;}
    }
    for(const b of activeBuildings(w)){
      const d=distance(p,b),far=['keep','mill','fort','tower','ruins'].includes(b.kind)?179:quality==='light'?64:106;
      let obj=buildings.get(b.id);
      const rank=b.build?w.built[b.build]:1;
      const frame=scaffoldAt(w,b),open=frame||present(w,b);
      if(!open||d>far){
        if(obj)obj.visible=false;
        continue;
      }
      const evidence=b.site==='camp'&&(b.kind==='cart'||b.kind==='sacks')?opening:'';
      const stage=b.site==='camp'&&b.kind==='field'?(!w.crop?'bare':w.crop.ready<=w.day?'ripe':w.crop.tended?'tended':'green'):undefined;
      const crop=b.kind==='field'&&(b.build==='field'?w.crop:
        b.site==='mill'&&b.x===69?w.herds.find(q=>q.id==='sow1'):null);
      const rooted=!!crop&&(b.build?!!crop.rooted:crop.motion==='root'&&crop.visited===w.day);
      const warded=!!crop&&(b.build?!!crop.warded:crop.warded===w.day);
      const power=b.site==='mill'&&(b.kind==='mill'||b.kind==='field'||b.kind==='levee')?millPower(w):undefined;
      const bell=b.build==='clinic'?bellAppearance(w):undefined;
      const variant=[rank,stage,evidence,rooted,warded,b.families,b.split,power?.rank||0,bell?.stamp,frame&&'site'+Object.keys(frame)].join(':');
      if(!obj||obj.userData.variant!==variant){
        if(obj)dispose(obj);
        obj=prop(b.kind,{seed:b.id,terrainSeed:w.seed,site:b.site,rank,stage,rooted,warded,power,bell,frame,families:b.families,split:b.split,opening:evidence,length:b.kind==='bridge'?BRIDGE_LENGTH:undefined,broken:b.kind==='bridge'&&!rank});
        obj.userData.variant=variant;
        const y=b.kind==='bridge'?DECK:ground(b.x,b.z,seed);
        obj.position.set(b.x,y,b.z);obj.rotation.y=b.angle;
        buildings.set(b.id,obj);scene.add(obj);
        obj.traverse(o=>{if(o.isMesh)o.castShadow=d<46;});
      }
      if(b.kind==='ark')obj.position.y=waterLevel(w);
      if(b.kind==='boat'&&bank(b.x,b.z,seed)<.45){
        obj.position.y=waterLevel(w)+.05+(reduced?0:Math.cos(time*1.3)*.042);
        obj.rotation.z=reduced?0:Math.sin(time*1.34)*.034;
      }
      if((d<46)!==obj.userData.near){
        obj.userData.near=d<46;
        obj.traverse(o=>{if(o.isMesh)o.castShadow=d<46;});
      }
      obj.visible=true;
      if(d<90||b.kind==='mill')animate(obj,{time,dt,weather:w.weather,reduced,power,bellTime:w.dayTime/HZ});
    }
    return nearest;
  }
  function clearBanners(camera,focus){
    for(const id of banners){
      const flag=buildings.get(id);
      if(flag?.visible&&inShot(camera,focus,flag.position,.68))flag.visible=false;
    }
  }
  function reveal(b,focus,candidate){
    // The indoor shader opens a wedge with half-width .574 + .71*depth.
    // Extend it past the traveller until the whole footprint fits inside
    // the wedge, leaving the foundation and its shadow instead of roof slivers.
    const reach=2.5*Math.hypot(b.width,b.depth);
    if(reach>span){
      span=reach;
      const t=span/distance(focus,candidate);
      target.x=focus.x+(focus.x-candidate.x)*t;
      target.z=focus.z+(focus.z-candidate.z)*t;
    }
    buildings.get(b.id)?.traverse(o=>{
      if(!o.isMesh)return;
      restore.set(o,o.material);
      o.material=section;
    });
  }
  return {update,reveal,clearBanners,dispose(){section.dispose();for(const b of buildings.values())dispose(b);}};
}
// A level shoulder camera can look through the higher rail at a bend.
// Take the steeper downhill grade on either side of the traveller, with
// a metre of run in the direction of view. Ignore open air off the stair.
function descentAngle(p,yaw){
  const h=needleFloor(p.x,p.z,NaN);
  if(!Number.isFinite(h))return 0;
  const dx=Math.sin(yaw),dz=-Math.cos(yaw);
  const ahead=needleFloor(p.x+dx,p.z+dz,h),behind=needleFloor(p.x-dx,p.z-dz,h);
  return Math.atan(Math.max(0,h-ahead,behind-h));
}
// At shoulder height a level view stretches to the horizon. Looking
// down, let the view widen to include the path around the traveller.
export function trailDistance(mounted,portrait,pitch,zoom){
  return ((mounted?6.4:4.82)+3.9*ramp(.42,1.23,pitch))*(portrait?1.33:1)*zoom;
}
const trunkRadius=q=>.39*q.scale+.21;
const trunkAt=(q,point)=>point.y<q.y+8.3*q.scale&&distance(q,point)<trunkRadius(q);
const insideTree=(w,point)=>geography(w.seed).near(point.x,point.z,2).some(q=>
  q.kind==='wood'&&!(w.regrow[q.key]>w.tick)&&trunkAt(q,point));
// A trunk alongside the horse can enter the foliage cutaway without
// blocking the rider. Pass it on the rider's side, keeping the full arm.
export function treeShift(w,p,yaw,trail,side,previous,dt){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const trees=side&&trail>0?geography(w.seed).near(p.x,p.z,trail+8):[];
  let shift=0;
  for(const n of trees){
    if(n.kind!=='wood'||w.regrow[n.key]>w.tick)continue;
    const x=n.x-p.x,z=n.z-p.z,across=x*c+z*s,back=z*c-x*s;
    const gap=Math.abs(across),sign=Math.sign(across);
    if(gap<.65||back< -7||back>trail+1)continue;
    // Match the sightline shader's radius and shoulder weight at the
    // trunk's depth. Leave space for the bark and broken branches.
    const u=1-clamp(back/trail,0,1);
    const edge=(gap-(1.431-.563*u)-.52*n.scale)/(1-.71*u);
    const near=ramp(-7,0,back)*ramp(-1,0,trail-back)*ramp(.65,1.1,gap);
    const need=near*clamp(sign*side-edge,0,sign*side+1.1);
    if(need>Math.abs(shift))shift=sign*need;
  }
  // A fast turn can take the trunk across the entire frame at once.
  const step=3.6*Math.min(dt,.05);
  return previous+clamp(shift-previous,-step,step);
}
// Pull the lens in along the view ray. Trees stay planted during harvesting.
export function clearance(w,focus,candidate,traveller,reveal,reach=0){
  // The candidate is over the shoulder. Retract toward the body so
  // the side offset shrinks with distance, keeping the traveller in frame.
  // Use this same origin for the collision test and the camera lerp.
  if(traveller){focus.x=traveller.x;focus.z=traveller.z;}
  const dx=candidate.x-focus.x,dy=candidate.y-focus.y,dz=candidate.z-focus.z;
  const length=Math.hypot(dx,dy,dz);
  const steep=traveller&&dy>length*.55;
  const nearby=activeBuildings(w).filter(b=>!b.passable&&(present(w,b)||w.sites?.[b.build])&&distance(b,focus)<length+13);
  // Use the cutaway when turning past a tree already inside the orbit.
  // A lens approaching a trunk from either side still stops short of it.
  const trees=geography(w.seed).near(focus.x,focus.z,length+3).filter(q=>{
    if(q.kind!=='wood'||w.regrow[q.key]>w.tick)return false;
    if(!traveller||trunkAt(q,candidate))return true;
    const d=distance(q,focus);
    return !steep&&d>2.4&&d>reach;
  });
  const steps=Math.ceil(length/.29);
  for(let i=2;i<=steps;i++){
    const u=i/steps;
    const x=focus.x+dx*u,y=focus.y+dy*u,z=focus.z+dz*u;
    if(floorAt(w,x,z)+.26>y||needleOccludes(x,y,z))return Math.max(.08,(i-1)/steps);
    for(let j=nearby.length-1;j>=0;j--){
      const b=nearby[j];
      if(!inFootprint(x,z,b,.33)||y>=ground(b.x,b.z,w.seed)+b.height+.18)continue;
      if(!reveal)return Math.max(.08,(i-1)/steps);
      reveal(b,focus,candidate);
      nearby.splice(j,1);
    }
    for(const tree of trees){
      const d2=(tree.x-x)**2+(tree.z-z)**2;
      const localY=(y-tree.y)/tree.scale;
      // The foliage shader parts branches in front of the player. A
      // crown can span the entire road at saddle height. Keep the trunk.
      const collision=!traveller&&localY>1.87&&localY<7.5?2.67:.39;
      const radius=collision*tree.scale+.21;
      if(localY>=8.3||d2>=radius*radius)continue;
      if(!traveller)return Math.max(.08,(i-1)/steps);
      // Use the near intersection with the trunk. Rounding back to a
      // sample would jitter as the zoom changes the sample spacing.
      const run=dx*dx+dz*dz,tx=tree.x-focus.x,tz=tree.z-focus.z;
      const edge=Math.sqrt(Math.max(0,radius*radius*run-(tx*dz-tz*dx)**2));
      return Math.max(.08,(tx*dx+tz*dz-edge)/Math.max(run,.001)-.01/length);
    }
  }
  return 1;
}
function coastClearance(w,a,b){
  const n=Math.ceil(a.distanceTo(b)/.24);
  for(let j=3;j<=n;j++){
    const u=j/n,x=a.x+u*(b.x-a.x),z=a.z+u*(b.z-a.z),y=a.y+u*(b.y-a.y);
    const floor=seaFloor(w.seed,x,z);
    if(y<floor+.18||y<floor+6&&seaBlocked(w.seed,x,z,.23))return Math.max(.1,(j-1)/n);
  }
  return 1;
}
const normalYaw=yaw=>Math.PI-yaw;
export function makeView(canvas,seed,{quality='full',map=false,engine='three'}={}){
  const attributes={antialias:quality!=='light',alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false};
  let graphics;
  if(!map)try{graphics=canvas.getContext('webgl2',{...attributes,alpha:true});}catch{}
  if(!graphics||graphics.isContextLost?.()){
    // A chosen map must also leave an unused input canvas free for a
    // later switch to 3D. A browser without WebGL can draw on it directly.
    // Once a canvas owns a WebGL context it can never provide a 2D one,
    // even after loss. Keep the original input surface for gestures and
    // keyboard focus and paint the map on a separate non-interactive layer.
    if(!map&&canvas.getContext('2d',{alpha:false}))return atlas(canvas,gear);
    const surface=document.createElement('canvas');
    surface.id='mapCanvas';
    surface.setAttribute('aria-hidden','true');
    canvas.after(surface);
    const chart=atlas(surface,gear);
    return {...chart,capture:callback=>callback(surface),dispose(){chart.dispose();surface.remove();}};
  }
  // Release GPU objects while they still refer to the lost context. A
  // restored WebKit context cannot even delete the old depth attachments.
  let live=buildView(canvas,seed,quality,attributes,engine);
  const lose=e=>{e.preventDefault();live?.dispose();live=null;};
  const restore=()=>{live??=buildView(canvas,seed,quality,attributes,engine);};
  canvas.addEventListener('webglcontextlost',lose);
  canvas.addEventListener('webglcontextrestored',restore);
  return {
    get talking(){return live?.talking??false;},
    get dog(){return live?.dog;},
    get unity(){return live?.unity;},
    get unityUnavailable(){return engine!=='three'&&unityFailed();},
    get engine(){return live?.unity?.active?'unity':'three';},
    capture(callback){if(live?.unity?.active)live.unity.capture(callback);else callback(canvas);},
    get renderer(){return live?.renderer;},get camera(){return live?.camera;},get actors(){return live?.actors;},
    frame(w,p,opts){live?.frame(w,p,opts);},
    project(x,y,z){return live?.project(x,y,z)??{x:0,y:0,visible:false};},
    reset(){live?.reset();},
    dispose(){
      canvas.removeEventListener('webglcontextlost',lose);
      canvas.removeEventListener('webglcontextrestored',restore);
      live?.dispose();live=null;
    },
  };
}

function buildView(canvas,seed,quality,attributes,engine){
  function three(){
    const renderer=new T.WebGLRenderer({canvas,...attributes});
    renderer.shadowMap.enabled=quality!=='light';renderer.shadowMap.type=T.PCFShadowMap;
    renderer.outputColorSpace=T.SRGBColorSpace;
    return renderer;
  }
  let renderer=three();
  // In Auto the host checks the first few frames before starting Unity.
  let unity=engine==='auto'?null:unityView(canvas,T,quality,engine);
  let lastQuality=engine==='auto'?null:quality;
  // A slow connection at startup can recover without any settings change.
  // Recheck on the next eligible frame, never from a background event.
  const connection=engine==='auto'?navigator.connection:null;
  const reconsider=()=>{lastQuality=null;};
  connection?.addEventListener?.('change',reconsider);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.075,510);
  camera.rotation.order='YXZ';
  const sky=atmosphere(scene,seed),land=landscape(scene,seed),wild=wilderness(scene,seed);
  const sight=needleView(NEEDLE_BEACON,ground(NEEDLE_BEACON.x,NEEDLE_BEACON.z,seed));
  const year=seasons(scene,seed),birds=jays(scene,seed),pass=needle(scene,seed),trails=habitats(scene,seed);
  const course=challengeStage(scene);
  const buildings=settlements(scene,seed),outsideShadows=contacts(scene),fx=effects(scene,seed),visitors=fauna(scene,seed),actors=new Map();
  let hall='',shell=null,under=null,indoorShadows,indoorFx,stage=scene,shadows=outsideShadows;
  let sound=null,seaSky=null,seaShadows=null,ports=null;
  function switchStage(site){
    if(site===hall)return;
    snapped=false;lens=1;
    if(shell){dispose(shell);shell=null;}
    hall=site;
    if(!site){stage=scene;shadows=outsideShadows;return;}
    if(site==='sea'){
      if(!sound){
        sound=new T.Scene();seaSky=atmosphere(sound,seed);
        seaShadows=contacts(sound);ports=waters(sound,seed);
      }
      stage=sound;shadows=seaShadows;return;
    }
    if(!under){
      under=new T.Scene();
      indoorShadows=contacts(under);indoorFx=effects(under,seed);
    }
    shadows=indoorShadows;stage=under;
    stage.background=new T.Color(site==='inn'?0x38281f:site==='mine'?0x142331:0x223439);
    stage.fog=new T.FogExp2(stage.background,site==='inn'?.018:.045);
    shell=interior(plan(seed,site));
    shell.position.x=OFFSETS[site];stage.add(shell);
  }
  const temp=new T.Vector3(),focus=new T.Vector3(),candidate=new T.Vector3();
  const ready=new Set();
  let glass=null;
  let width=0,height=0,ratio=0,lens=1,bowPull=0,meleePan=0,descent=0,worldTime=0,clock=0,snapped=false;
  let lastMode='',lastZoom=1,arm=0,slide=0;
  let speaker=null,speechTime=0,talking=false;
  const utterance={line:null,start:0,time:0};
  function resize(quality,scale,portraitDetail){
    const x=canvas.clientWidth||1,y=canvas.clientHeight||1;
    // Solo dialogue targets 30 fps during speech and 15 between lines.
    // The fitting targets 24. Spend some of that headroom on eyes and hair.
    // Leave manual settings, live parties and adaptive downscaling alone.
    const base=quality==='light'?1.15:quality==='high'?Math.min(2.25,Math.sqrt(3960000/(x*y))):1.85;
    const cap=portraitDetail?Math.max(base,Math.min(1.85,Math.sqrt(880000/(x*y)))):base;
    const dpr=Math.min(devicePixelRatio,cap)*scale;
    if(x===width&&y===height&&ratio===dpr)return;
    width=x;height=y;ratio=dpr;
    renderer?.setPixelRatio(dpr);renderer?.setSize(width,height,false);
    unity?.resize(Math.floor(width*dpr),Math.floor(height*dpr));
    camera.aspect=width/height;camera.updateProjectionMatrix();
  }
  function subject(key,make,identity=key){
    let actor=actors.get(key);
    if(actor&&actor.userData.identity!==identity){
      dispose(actor);actors.delete(key);actor=null;
    }
    if(!actor){
      actor=make();actor.userData.identity=identity;actor.userData.new=true;actors.set(key,actor);
    }
    if(actor.parent!==stage)stage.add(actor);
    ready.add(key);
    actor.userData.seen=clock;
    actor.visible=true;return actor;
  }
  function pose(obj,pt,y,yaw,dt,hard=false){
    const factor=hard||obj.userData.new||distance(obj.position,pt)>4?1:ease(21,dt);
    temp.set(pt.x,y,pt.z);obj.position.lerp(temp,factor);
    obj.rotation.y+=deltaAngle(obj.rotation.y,yaw)*factor;
    obj.userData.new=false;
  }
  function vessel(w,ship,dt,opts){
    const id='sloop-'+ship.id;
    const boat=subject(id,()=>sloop({seed:w.seed+Number(ship.id[1])}));
    const fresh=!snapped||boat.userData.new||distance(boat.position,ship)>4;
    const yaw=fresh?ship.yaw:Math.PI-boat.rotation.y;
    const turn=deltaAngle(yaw,ship.yaw);
    pose(boat,ship,tideLevel(w),normalYaw(ship.yaw),dt,fresh);
    animate(boat,{ground:w,time:worldTime,dt,yaw:yaw+turn*(fresh?1:ease(20,dt)),speed:ship.speed,
      turn:ship.turn,reefed:ship.sail<.65||w.weather==='storm',deployed:ship.sail>.09,reduced:opts.reduced});
    boat.userData.crew=aboard(w,ship.id).map(q=>q.id);
  }
  function placeCart(w,p,hero,dt,opts){
    const cart=subject('cart-'+p.id,()=>prop('cart',{seed:p.id,freight:true,cargo:false,passenger:true,color:parseInt(p.look.color.slice(1),16)}));
    const y=floorAt(w,p.x,p.z);
    pose(cart,p,y,normalYaw(p.yaw),dt,!snapped||!hero.userData.onDeck);
    const x=p.x+2.85*Math.sin(cart.rotation.y),z=p.z+2.85*Math.cos(cart.rotation.y);
    const grade=clamp(Math.atan2(floorAt(w,x,z)-y,2.85),-.48,.48);
    animate(cart,{time:worldTime,dt,reduced:opts.reduced,grade,speed:CART_PACE,travel:(w.tick-p.since)*CART_PACE/HZ});
    shadows.add(cart,2.8,4.4);
    shadows.add(cart.userData.hoofprint,1.72,3.16);
    const {bed,horse}=motion(cart);
    if(!opts.paused&&horse.userData.hooves&&opts.hoof)
      opts.hoof(w,opts.origin,cart.userData.hoofprint.position,opts.yaw,horse.userData.hooves,horse.userData.hoofFeet);
    bed.localToWorld(hero.position.set(0,1.18,-1.284));
    bed.getWorldQuaternion(hero.quaternion);
    hero.userData.onDeck=true;hero.userData.meal=null;
    animate(hero,{time:worldTime,dt,speed:0,action:'sit',drawn:false,reduced:opts.reduced,health:p.health,wetness:p.wetness});
    return hero;
  }
  function placeHero(w,p,dt,local,opts){
    const subjectId=p.id+'|'+p.look.face+'|'+p.look.sex+'|'+p.story.generation;
    const hero=subject(p.id,()=>person({...gear(p),quality:opts.quality}),subjectId+opts.model);
    const stamp=subjectId+'|'+featureStamp(p.look)+'|'+p.story.age+'|'+p.worn.hand+'|'+p.worn.body+'|'+p.worn.back+'|'+hand(p).kind+'|'+armorOf(p).kind+'|'+p.look.style+'|'+p.look.hair+'|'+p.look.skin+'|'+p.look.beard+'|'+p.look.sex+'|'+p.look.color+
      '|'+(equipped(p,'hand')?.orb?.key||'')+'|'+(equipped(p,'body')?.orb?.key||'')+'|'+(equipped(p,'back')?.orb?.key||'');
    if(hero.userData.gear!==stamp){setGear(hero,gear(p));hero.userData.gear=stamp;}
    if(p.motion==='cart')return placeCart(w,p,hero,dt,opts);
    const hull=p.aboard&&actors.get('sloop-'+p.aboard);
    if(hull&&ready.has('sloop-'+p.aboard)){
      const seat=hull.userData.crew.indexOf(p.id);
      hull.localToWorld(hero.position.set(...(SLOOP_SEATS[seat]||SLOOP_SEATS[0])));
      hero.quaternion.copy(hull.quaternion);
      hero.userData.onDeck=true;hero.userData.meal=null;
      animate(hero,{ground:w,time:worldTime,dt,speed:0,action:!p.health?'fall':seat===0?'helm':'deck',
         turn:w.ships[p.aboard].turn,heel:hull.rotation.z,drawn:false,sailing:true,reduced:opts.reduced,health:p.health,wetness:p.wetness});
      return hero;
    }
    if(hero.userData.onDeck){
      hero.rotation.set(0,normalYaw(p.yaw),0);hero.userData.onDeck=false;hero.userData.new=true;
    }
    const turning=local&&opts.portrait;
    const lesson=local&&Number.isFinite(opts.feeding);
    const motion=actionOf(w,p);
    const elapsed=lesson?opts.feeding*HZ:w.tick-p.since;
    const phase=clamp(elapsed/(p.health>0?p.until-p.since||1:18),0,1);
    let meal=null;
    if(motion==='feed'){
      const prior=hero.userData.meal;
      const start=prior&&prior.since===p.since?prior.facing:actors.get('horse'+p.id)?.userData.facing;
      meal=feeding(p,phase,lesson,opts.reduced,start);
    }
    hero.userData.meal=meal;
    const still=meal&&opts.reduced;
    const time=still?0:lesson?worldTime+opts.feeding:worldTime;
    const orientation=normalYaw(meal?.yaw??p.yaw)+(turning?opts.angle||0:0);
    pose(hero,p,actorHeight(w,p),orientation,dt,turning||lesson||still||!snapped);
    const step=still?undefined:dt;
    const job=motion==='work'&&p.work?.build;
    if(job){
      const bench=subject('bench-'+p.id,()=>prop('trestle',{material:p.work.material}),p.work.material);
      bench.position.copy(hero.position);bench.rotation.y=hero.rotation.y;
    }
    const beat=job&&!opts.reduced?(phase*Math.round((p.until-p.since)/HZ))%1:phase;
    animate(hero,{ground:w,time,dt:step,speed:p.speed,action:motion,phase:meal?.t??beat,mounted:p.mounted,reduced:opts.reduced,
      fitting:turning?(opts.detail?'head':'body'):null,
      drawn:!meal&&(p.block||!!p.attack||!!p.duel||!!(local&&opts.aim)),combo:p.combo,contactPhase:p.contactPhase,
      health:p.health,stamina:p.stamina,warmth:p.warmth,wetness:p.wetness,sailing:p.sailing,nibble:p.work?.nibble<=w.tick,aiming:!!(local&&opts.aim)});
    if(!p.mounted&&!p.swimming){
      shadows.add(hero);
      if(local&&(motion==='idle'||meal))shadows.boots(hero,unity?.active);
    }
    if(distance(p.horse,opts.origin)<50){
      const mount=subject('horse'+p.id,()=>animal('horse',{seed:p.id}));
      // Stay facing the grain until the horse next travels. A dismounted
      // horse has no saved yaw to return to when the action ends.
      if(meal)mount.userData.facing=meal.horse;
      else if(p.mounted||p.horseDue||distance(mount.position,p.horse)>.1)mount.userData.facing=undefined;
      if(p.mounted){mount.position.copy(hero.position);mount.rotation.y=hero.rotation.y;}
      else {
        const yaw=normalYaw(mount.userData.facing??p.horse.yaw??Math.PI-2.16);
        pose(mount,p.horse,Math.max(floorAt(w,p.horse.x,p.horse.z),waterLevel(w)-.97),yaw,dt,lesson||still);
      }
      animate(mount,{ground:w,time,dt:step,action:meal?.action,
        speed:p.mounted?p.speed:p.horseDue?p.horse.speed||0:meal?.pace||0,
        mounted:p.mounted,rider:p.mounted?hero:null,reduced:opts.reduced});
      if(!meal&&mount.userData.hooves&&opts.hoof)opts.hoof(w,opts.origin,mount.position,opts.yaw,mount.userData.hooves,mount.userData.hoofFeet);
      shadows.add(mount,2.1,3.66);
    }
    if(p.sailing){
      const boat=subject('boat'+p.id,()=>prop('boat',{seed:p.id,row:true,cargo:false}));
      boat.position.copy(hero.position);boat.position.y=waterLevel(w)+.08;
      boat.rotation.set(0,hero.rotation.y,opts.reduced?0:Math.sin(worldTime*2)*.038);
    }
    return hero;
  }
  function worldActors(w,p,dt,opts){
    const party=players(w);
    for(const q of party){
      if(p.id!==q.id&&distance(p,q)<64)placeHero(w,q,dt,false,opts);
    }
    if(hall==='sea'){
      for(const c of seaPeople){
        if(gone(w,c.id))continue;
        const pt=ISLANDS[c.site].keeper,d=distance(p,pt);
        if(d>65)continue;
        const npc=subject(c.id,()=>person({...c,quality:opts.quality}),c.seed+opts.model);
        npc.userData.bystander=true;
        const duty=onDuty(w,c.id),awake=!duty?.unavailable&&duty?.action!=='sleep';
        const dialogue=awake&&speaker===c.id,facing=d<6&&awake;
        pose(npc,pt,floorAt(w,pt.x,pt.z),normalYaw(facing?bearing(pt,p):pt.yaw),dt);
        animate(npc,{ground:w,reduced:opts.reduced,time:dialogue?speechTime:worldTime,dt,dialogue,
          mood:dialogue?opts.mood:null,utterance:dialogue?utterance:null,action:dialogue?'talk':stationPose(duty)??'idle',
          task:duty?.task??(c.site==='roads'?'register':'sound'),distance:d,speed:0});
        shadows.resident(npc,d,w,unity?.active);
      }
      return;
    }
    if(!hall)for(const c of w.carriers){
      const id=marker(c.trade);
      if(gone(w,id))continue;
      const spot=carrierSpot(w,c),d=distance(p,spot);
      if(d>54)continue;
      const npc=subject(id,()=>person({...wayfarer(w.seed,c.trade),quality:opts.quality}),id+opts.model);
      npc.userData.bystander=true;
      const sleeping=!spot.speed&&workshopAsleep(w,c.trade);
      const dialogue=!sleeping&&!unavailable(w,id)&&speaker===id&&d<=6;
      const speed=dialogue&&opts.paused?0:spot.speed;
      pose(npc,spot,floorAt(w,spot.x,spot.z),normalYaw(speed?spot.yaw:d<7&&!sleeping?bearing(spot,p):2.5),dt,dialogue&&opts.paused);
      animate(npc,{ground:w,reduced:opts.reduced,time:dialogue?speechTime:worldTime,dt,speed,distance:d,freight:c.key,
        dialogue,mood:dialogue?opts.mood:null,utterance:dialogue?utterance:null,
        phase:spot.gathering&&!dialogue?(w.tick-c.trip.forage.at)/(c.trip.forage.finish-c.trip.forage.at):undefined,
        action:speed?'walk':dialogue?'talk':spot.gathering?'gather':sleeping?'doze':spot.stopped||spot.resting||c.trip?.late?'sit':'idle'});
      shadows.resident(npc,d,w,unity?.active);
    }
    if(!hall)for(const c of localCast(p.story,w)){
      if(gone(w,c.id))continue;
      const spot=residentSpot(w,c.id),d=distance(p,spot);
      if(d>48)continue;
      const seed=c.seed??c.id,duty=onDuty(w,c.id)??(w.postTraffic?.[c.id]?.action==='sleep'?{action:'sleep',task:''}:null);
      const handToolRole=duty&&(c.id==='dena'?'carter':c.id==='lev'?'miller':null);
      const npc=subject(c.id,()=>person({...c,seed,handToolRole,quality:opts.quality}),
        (c.identity??c.id)+'|'+c.role+(handToolRole??'')+opts.model);
      npc.userData.bystander=true;
      const role=p.story.generation+'|'+c.role+'|'+c.age; if(npc.userData.gen!==role){
        setGear(npc,{...c,seed});npc.userData.gen=role;
      }
      const dialogue=speaker===c.id&&duty?.action!=='sleep'&&opts.line!=='';
      const speed=dialogue&&opts.paused?0:spot.speed||0;
      const facing=d<7&&(dialogue||duty?.action!=='sleep');
      pose(npc,spot,floorAt(w,spot.x,spot.z),normalYaw(speed>.01?spot.yaw:facing?bearing(spot,p):2.5),dt,dialogue&&opts.paused);
      const task=duty?.task??(w.residents[c.id]?.task||c.task);
      const action=speed>.01?'walk':dialogue||spot.calling&&duty?.action!=='sleep'?'talk':spot.gathering?'gather':stationPose(duty)??(task==='rest'?'sit':c.action||'idle');
      animate(npc,{ground:w,reduced:opts.reduced,action,time:dialogue?speechTime:worldTime,dt,dialogue,
        mood:dialogue?opts.mood:null,utterance:dialogue?utterance:null,speed,task:speed?undefined:task,
        phase:action==='gather'?spot.phase:undefined,freight:spot.freight,
        distance:d,tie:p.story.ties?.[c.id]?.state});
      shadows.resident(npc,d,w,unity?.active);
    }
    for(const e of w.enemies){
      if(distance(p,e)>55||!presentFoe(w,e))continue;
      const obj=subject(e.id,()=>e.kind==='wolf'?animal('wolf',{seed:e.id}):person({seed:e.id,role:e.kind,quality:opts.quality}),e.kind==='wolf'?e.id:e.id+opts.model);
      pose(obj,e,floorAt(w,e.x,e.z),normalYaw(e.yaw),dt);
      const motion=actionOf(w,e),duty=motion==='idle'?onDuty(w,e.id):null;
      const action=stationPose(duty)??motion;
      const phase=e.health?clamp((w.tick-e.since)/(e.until-e.since||1),0,1):fallen(w,e,opts.reduced);
      animate(obj,{action,reduced:opts.reduced,speed:e.speed,drawn:action!=='doze'&&action!=='sit'&&duty?.task!=='rise',phase,contactPhase:e.contactPhase,time:e.health?worldTime:e.since/HZ+phase,dt,
        returning:!!e.returning,paired:!!e.paired,brand:!!e.brand,block:!!e.block});shadows.add(obj);
    }
    if(hall)return;
    for(const a of w.herds){
      if(a.kind==='boar'||distance(p,a)>47)continue;
      const obj=subject(a.id,()=>animal(a.kind,{seed:a.id,horns:a.id==='a0',blueEar:odaLamb(a),antlers:a.id==='a3'}));
      pose(obj,a,floorAt(w,a.x,a.z),normalYaw(a.yaw),dt);
      const greet=odaLamb(a)&&!a.speed&&party.some(q=>q.health>0&&!q.mounted&&distance(q,a)<1.15&&Math.abs(deltaAngle(a.yaw,bearing(a,q)))<.6);
      animate(obj,{time:worldTime,dt,reduced:opts.reduced,speed:a.speed,action:a.speed?(a.speed>4?'run':'walk'):greet?'nuzzle':'graze',sheared:a.sheared>w.day});
      shadows.add(obj,1.35,2.2);
    }
    // The practice valley waits at dawn until the rider reaches Oda.
    // The departing wagon would stand over her stall for that entire ride.
    if(opts.practice||w.caravan.arrived||gone(w,'drover'))return;
    const caravan=caravanAt(w);
    if(distance(caravan,p)<75){
      const cart=subject('caravan',()=>prop('cart',{seed:'auger',freight:true}));
      const line=hillWagon(caravan),y=floorAt(w,line.x,line.z);
      pose(cart,line,y,line.angle,dt);
      const x=line.x+2.85*Math.sin(cart.rotation.y),z=line.z+2.85*Math.cos(cart.rotation.y);
      const grade=clamp(Math.atan2(floorAt(w,x,z)-y,2.85),-.48,.48);
      const driver=onDuty(w,'drover');
      const talk=speaker==='caravan';
      animate(cart,{time:worldTime,dt,reduced:opts.reduced,grade,speed:caravan.speed,
        dialogue:talk,voiceTime:speechTime,utterance:talk?utterance:null,
        travel:caravan.travel,action:stationPose(driver),checking:driver?.task==='lash'});
      shadows.add(cart,2.8,4.4);
      shadows.add(cart.userData.hoofprint,1.72,3.16);
    }
  }
  function frame(w,p,options){
    if(options.quality!==lastQuality&&options.allowUnity!==false){
      lastQuality=options.quality;
      if(unity)unity.reconsider();
      else{
        unity=unityView(canvas,T,lastQuality,engine);
        if(unity)ratio=0;
      }
    }
    const dt=clamp(options.dt??.016,0,.105),opts={quality,look:'river',yaw:p.yaw,pitch:.24,zoom:1,mode:'follow',scale:1,...options,origin:p};
    if(opts.wagon)opts.speaker='caravan';
    const sparse=opts.quality==='light';
    opts.model=opts.quality==='high'?'|high':'';
    resize(opts.quality,opts.scale,opts.portraitDetail);
    const sea=atSea(p.x),afloat=!!p.aboard;
    switchStage(sea?'sea':hallAt(p.x));
    const cast=!sparse&&(!hall||sea);
    clock+=dt;
    if(!opts.paused||opts.intro)worldTime+=dt;
    // The solo menu pauses the simulation, including the speaker's
    // journey. Only their expression and gestures continue while reading.
    if(!opts.paused||speaker!==opts.speaker||opts.reduced)speechTime=worldTime;
    // Retain eye contact across replies. Restart the mouth only when the
    // words change, even if the same conversation panel is redrawn.
    if(opts.speaker){
      if(speaker!==opts.speaker)utterance.time=0;
      else if(!opts.reduced)utterance.time+=dt;
      if(speaker!==opts.speaker||utterance.line!==opts.line)utterance.start=utterance.time;
      utterance.line=opts.line;
    }else if(speaker)utterance.line=null;
    speaker=opts.speaker;
    if(speaker&&opts.paused&&!opts.reduced)speechTime+=dt;
    ready.clear();shadows.reset();
    if(sea)for(const ship of Object.values(w.ships)){
      if(w.players[ship.id]?.online&&distance(ship,p)<126)vessel(w,ship,dt,opts);
    }
    const hero=placeHero(w,p,dt,true,opts);
    const hp=hero.position;
    const byFire=!hall&&buildings.update(w,hp,worldTime,opts.quality,p.story.opening,opts.reduced,opts.paused?0:dt);
    worldActors(w,p,dt,opts);
    for(const [key,obj] of actors){
      if(ready.has(key))continue;
      obj.visible=false;
      if(clock-obj.userData.seen>24){dispose(obj);actors.delete(key);}
    }
    const portrait=width<height;
    const mealShot=hero.userData.meal?.lesson;
    const selfie=opts.portrait,conversation=opts.speaker&&ready.has(opts.speaker)?actors.get(opts.speaker):null;
    // Match the reading pane's breakpoints. Narrow portrait phones leave
    // the top 28% clear. On wider screens the speaker sits beside the text.
    // The drover sits inside the rig. Keep the horse and wheels on world
    // time while the drover speaks, even when reading pauses solo play.
    const driver=conversation&&opts.wagon?motion(conversation)?.driver:null;
    talking=!!(conversation&&motion(driver||conversation)?.voice?.active);
    const close=conversation&&opts.talkFrame==='close';
    const stacked=width<=height&&width<=680;
    const mediumPhone=conversation&&stacked&&!close;
    const inspect=selfie&&opts.detail;
    // Use an off-axis projection for the traveller as for a speaker. A
    // zoomed camera stays on the same side of the trees while turning.
    const portraitDistance=inspect?(stacked?2.29:Math.max(1.36,1.119*height/width)):2.85;
    const portraitHeight=inspect?(stacked?1.637:1.524):(stacked?1.439:.801);
    const shift=stacked?0:close||portrait?(width<=840||height<=500?.307:width<=1040||height<=630?.284:.251):width<840?.30:.245;
    const stature=close||mediumPhone?conversation.children[0]?.scale.y||1:1;
    const pane=height/(width*(.5-shift));
    const talkDistance=close?stature*(stacked?2.363:Math.max(1.43,.427*pane)):
      stacked?2.38:Math.max(2.25,.604*pane);
    const overhead=!conversation&&opts.mode==='high',eyes=!conversation&&opts.mode==='eyes';
    const usingSight=p.motion==='sight'&&busy(w,p)&&!conversation&&!selfie&&p.health>0&&!hall;
    const travel=!opts.worksite&&!mealShot&&!conversation&&!selfie&&!opts.intro&&!eyes&&!usingSight;
    const moving=travel&&snapped&&lastMode===opts.mode;
    lastMode=travel?opts.mode:'';
    let yaw=driver?-conversation.rotation.y+.51:close?-conversation.rotation.y+.127:conversation?bearing(p,conversation.position)+.12:selfie?p.yaw+Math.PI+.22:opts.yaw;
    let pitch=close?.031:conversation?.055:overhead?.96:selfie?.07:portrait&&opts.intro?.29:opts.pitch;
    // Guarding and strafing share the aim input. Keep both flanks in view.
    // Bow users with reduced motion keep the sight at their chosen zoom.
    const canZoom=!opts.reduced&&!conversation&&!selfie&&!overhead&&!sea&&!p.swimming&&p.health>0;
    const aiming=canZoom&&!!opts.aim&&!peaceful(w)&&hand(p).kind==='bow';
    const following=!mealShot&&opts.mode==='follow'&&!conversation&&!selfie&&!opts.intro&&!aiming;
    // Frame both people on the final approach without steering the horse.
    // Look over the other shoulder for Oda, left of the caravan horse.
    const approach=following&&p.mounted&&opts.approach&&!opts.reduced?
      (1-ramp(5,15,distance(hp,opts.approach)))*Math.max(0,Math.cos(bearing(hp,opts.approach)-yaw)):0;
    const left=opts.approach?.id==='oda';
    yaw+=(left?.42:-.42)*approach;
    const angle=following?descentAngle(hp,yaw):0;
    descent=following&&snapped&&!opts.reduced?descent+(angle-descent)*ease(10,dt):angle;
    // Preserve deliberate looks up or straight down and the aiming axis.
    if(descent>.001)pitch+=descent*clamp(1-Math.abs(pitch-.17),0,1);
    bowPull=canZoom&&snapped?bowPull+(Number(aiming)-bowPull)*ease(14,dt):Number(aiming);
    // Swing the camera beside the two fighters at arm’s reach. Facing,
    // movement and the guard arc still use the traveller’s actual bearing.
    const onFoot=opts.mode==='follow'&&!conversation&&!selfie&&!opts.intro&&!p.mounted&&!p.aboard&&!p.swimming&&p.health>0;
    const foe=onFoot&&opts.locked&&ready.has(opts.locked)&&hand(p).kind!=='bow'&&actors.get(opts.locked);
    const pan=foe?clamp((4.8-distance(hp,foe.position))/2.3,0,1):0;
    meleePan=onFoot&&snapped&&!opts.reduced&&!aiming?meleePan+(pan-meleePan)*ease(12,dt):pan;
    if(meleePan>.001){
      const compact=portrait&&height<620;
      yaw-=meleePan*(compact?.49:portrait?.42:.22);
      pitch+=meleePan*Math.max(0,(compact?.27:portrait?.45:.32)-pitch);
    }
    const lookDown=following&&!hall&&!p.swimming&&!opts.practice;
    // A flick can cross the whole orbit in one frame. Leave normal drags,
    // aim and the authoritative direction of travel alone.
    if(moving&&!aiming&&!opts.locked&&!opts.practice&&!opts.reduced){
      const turn=Math.min(.24,dt*8),previous=-camera.rotation.y;
      const delta=deltaAngle(previous,yaw);
      if(Math.abs(delta)>turn)yaw=previous+Math.sign(delta)*turn;
      pitch=clamp(pitch,-camera.rotation.x-turn,-camera.rotation.x+turn);
    }
    const zoom=limitZoom(opts.zoom,portrait,opts.mode);
    const normal=hall&&!sea?3.81*(portrait?1.33:1)*zoom:
      trailDistance(p.mounted||!!p.cart,portrait,lookDown?pitch:0,zoom);
    const shoulder=normal+Math.min(0,(portrait?4.28:3.14)-normal)*bowPull;
    // Only the practice epilogue cuts to the side. Use the room above
    // the card on a phone or to its left on a wide screen.
    if(mealShot){yaw=.127;pitch=.254;}
    const desired=mealShot?6.2:conversation?talkDistance:overhead?(afloat?27:15)*zoom:eyes?.035:selfie?portraitDistance:afloat?(portrait?15.4:11.8)*zoom:shoulder;
    const previous=arm*lens;
    // Match the live map for deliberate zooms with reduced motion.
    // Keep obstacle recovery gradual while travelling at constant zoom.
    const easeDistance=moving&&(!opts.reduced||lastZoom===zoom);
    lastZoom=zoom;
    const targetDist=arm=easeDistance?cameraDistance(arm,desired,dt):desired;
    const trail=targetDist*Math.cos(pitch);
    const body=p.cart?(eyes?-.56:-.32):p.mounted?1.01:p.swimming&&!p.sailing?.52:0;
    const center=eyes?1.66:selfie?portraitHeight:overhead?.2:afloat?1.64:1.39;
    const side=(portrait?.63:hall&&!sea?1.18:.95)*(left?1-2*approach:1);
    const offset=eyes||overhead&&afloat?0:afloat?(portrait?1.17:1.56):selfie?0:opts.intro?(portrait?-.23:-1.35):side+(.62-side)*bowPull;
    // Give the arrival shot priority once it crosses to Oda's shoulder.
    slide=following&&!p.cart&&p.mounted&&!sea&&!hall&&!usingSight?treeShift(w,hp,yaw,trail,approach>=.5?0:offset,slide,dt):0;
    focus.set(hp.x+(offset-slide)*Math.cos(yaw),hp.y+center+body,hp.z+(offset-slide)*Math.sin(yaw));
    if(p.swimming&&!p.sailing)focus.y=waterLevel(w)+.52;
    if(mealShot)focus.set(hp.x-1.21,hp.y+.96,hp.z-.22);
    if(conversation){
      focus.copy(conversation.position);
      const eye=(driver||close||mediumPhone)&&(driver||conversation).getObjectByName('socket');
      // A fixed chest height cut the hair off taller speakers on phones.
      // Leave headroom for a crown and space below for hands and tools.
      if(driver&&eye){
        eye.getWorldPosition(focus);
        focus.y-=stacked?.19:.278;
      }else if(eye)focus.y=eye.getWorldPosition(temp).y-(mediumPhone?.336:stacked?0:.154)*stature;
      // A resting resident can stand to talk before the next shift starts.
      else focus.y+=motion(conversation)?.last==='sit'?1.18:1.42;
    }
    candidate.set(focus.x-trail*Math.sin(yaw),focus.y+targetDist*Math.sin(pitch),focus.z+trail*Math.cos(yaw));
    const highTrail=overhead&&!selfie&&!mealShot&&!opts.intro;
    const reveal=highTrail||following&&(!p.mounted||!opts.practice);
    let limit=eyes||opts.worksite?1:sea?coastClearance(w,focus,candidate):hall?1:
      clearance(w,focus,candidate,following||highTrail?hp:null,reveal?buildings.reveal:null,moving?previous*Math.cos(pitch):0);
    if((close||driver)&&limit<.82){
      // Try the other shoulder before moving the camera into the face.
      const initial=yaw;
      for(const turn of [-.34,.38,-.74,.69]){
        const angle=initial+turn;
        temp.set(focus.x-trail*Math.sin(angle),candidate.y,focus.z+trail*Math.cos(angle));
        const room=sea?coastClearance(w,focus,temp):clearance(w,focus,temp);
        if(room>limit){yaw=angle;limit=room;candidate.copy(temp);}
        if(limit>=.82)break;
      }
    }
    // A solid obstacle must stop the camera immediately. As it clears,
    // the combined zoom and recovery travel at the same bounded rate.
    lens=easeDistance&&previous<targetDist*limit?
      Math.min(limit,cameraDistance(previous,Math.max(targetDist,desired)*limit,dt)/targetDist):limit;
    camera.position.lerpVectors(focus,candidate,lens);
    // A clear destination can still put an intermediate frame inside
    // a trunk when springing back from a wall or a low angle.
    if(!hall&&(following||highTrail)){
      while(limit-lens>.001&&insideTree(w,camera.position)){
        // Cross only the obstructing trunk, never jump to full extension.
        lens=Math.min(limit,lens+.12/targetDist);
        camera.position.lerpVectors(focus,candidate,lens);
      }
    }
    camera.position.y=Math.max(camera.position.y,sea?tideLevel(w)+.28:hall?-Infinity:waterLevel(w)+.26,floorAt(w,camera.position.x,camera.position.z)+.23);
    if(conversation){
      faceListener(driver||conversation,camera.position);
      if(!hall)buildings.clearBanners(camera.position,focus);
    }
    camera.userData.surveying=usingSight;
    const freeWidth=stacked?1:width<=840||height<=570?.40:clamp(.96-520/width,.45,.58);
    const aperture=mealShot?Math.max(2.54,2.91*height/(width*freeWidth))/targetDist:close?Math.tan(19*Math.PI/180):mediumPhone?Math.tan(32*Math.PI/180)*stature:0;
    const goalFov=aperture?360/Math.PI*Math.atan(aperture/Math.max(.61,lens)):
      usingSight?33:aiming?(portrait?50:42):conversation?42:selfie?38:portrait?63:overhead?49:57;
    const focal=selfie&&!inspect?(stacked?.59:height<=450?.744:.804):Number.isFinite(opts.focal)?clamp(opts.focal,1,2.8):1;
    if(Math.abs(camera.fov-goalFov)>.03||camera.zoom!==focal){
      camera.zoom=focal;
      camera.fov+=(goalFov-camera.fov)*(snapped&&!opts.reduced&&!conversation&&!usingSight&&!mealShot?ease(12,dt):1);
      camera.updateProjectionMatrix();
    }
    // Shift the frustum so the actor stays undistorted beside the words.
    if(mealShot)camera.setViewOffset(width,height,width*(1-freeWidth)/2,stacked?124:0,width,height);
    else if(conversation)camera.setViewOffset(width,height,width*shift,stacked?height*(close?.346:.294):0,width,height);
    else if(selfie)camera.setViewOffset(width,height,stacked?0:-width*.265,stacked?height*.34:0,width,height);
    // Project the saddle to its usual spot while the lens passes a tree.
    // Retraction scales both the slide and the distance by the same factor.
    else if(slide)camera.setViewOffset(width,height,.5*height*camera.projectionMatrix.elements[5]*slide/targetDist,0,width,height);
    else if(camera.view?.enabled)camera.clearViewOffset();
    camera.rotation.set(-pitch,yaw*-1,0,'YXZ');
    camera.userData.speakerDistance=close?targetDist*lens:0;
    hero.visible=!eyes&&!conversation&&targetDist*lens>.69;
    if(opts.worksite){
      // Frame the workbench and the changing roofline through the last
      // stroke. No movement, zoom setting or saved bearing is changed.
      const b=opts.worksite,d=distance(hp,b),a=bearing(hp,b),angle=1.13;
      const arm=Math.max(13,d*(portrait?2.8:2.03),10*height/width);
      const y=b.kind==='bridge'?DECK:ground(b.x,b.z,seed),run=arm*Math.cos(angle);
      focus.set(.44*hp.x+.56*b.x,.44*hp.y+.56*y+1,.44*hp.z+.56*b.z);
      camera.position.set(focus.x-run*Math.sin(a),focus.y+arm*Math.sin(angle),focus.z+run*Math.cos(a));
      camera.rotation.set(-angle,-a,0,'YXZ');
      hero.visible=true;
    }
    if(usingSight){
      camera.position.set(sight.x,sight.y,sight.z);
      camera.rotation.set(-sight.pitch,-sight.yaw,0,'YXZ');
      hero.visible=false;
      for(const key of ready){
        const obj=actors.get(key);
        if(distance(obj.position,sight)<4)obj.visible=false;
      }
    }
    // The camera can pass through the shoulder of a bystander. Keep the
    // speaker in view and restore any hidden bystander on the next frame.
    for(const key of ready){
      const npc=actors.get(key);
      if(conversation&&npc!==conversation){
        if(key==='caravan'){
          // Hide the whole rig if the horse, reins or driver cross the face.
          // Clipping at the near plane left loose reins hanging in mid-air.
          const horse=npc.userData.hoofprint.position;
          if(inShot(camera.position,focus,npc.position,1.08)||inShot(camera.position,focus,horse,1.08)||
            inShot(camera.position,focus,temp.lerpVectors(npc.position,horse,.5),1.08))npc.visible=false;
        }else if((npc.userData.bystander||w.players[key]||typeof key==='string'&&key.startsWith('horse'))&&
          inShot(camera.position,focus,npc.position,.59))npc.visible=false;
      }
      if(!npc.userData.bystander||npc===conversation)continue;
      const h=camera.position.y-npc.position.y;
      if(h>-.12&&h<2.1&&distance(npc.position,camera.position)<.66)npc.visible=false;
    }
    camera.updateMatrixWorld();
    opts.shadows=shadows;opts.actors=actors;
    if(sea){
      opts.lit=seaSky.update(w,hp,camera,worldTime,opts.look,opts.quality,null,conversation?'talk':selfie,opts.reduced);
      opts.signals=w.signals;
      ports.update(w,p,camera,worldTime,opts.paused?0:dt,opts.quality,opts);
    }else if(hall){
      shell.userData.update({time:worldTime,x:hp.x-OFFSETS[hall],z:hp.z,camera,active:activeStations(w,p,hall),reduced:opts.reduced});
      indoorFx.update(w,p,camera,worldTime,dt,opts.quality,opts);
    }else{
      const lit=sky.update(w,hp,camera,worldTime,opts.look,opts.quality,byFire,conversation?'talk':selfie,opts.reduced);
      land.update(w,worldTime,lit,actors);wild.update(w,p,camera,worldTime,opts.quality,opts.look,opts.reduced);
      year.update(w,p,camera,worldTime,dt,opts.quality,opts);
      birds.update(w,p,camera,worldTime,opts.paused?0:dt,opts.quality,opts);
      pass.update(w,p,camera,worldTime,dt,opts.quality,opts);
      trails.update(w,p,camera,worldTime,dt,opts.quality,opts);
      visitors.update(w,p,camera,worldTime,dt,opts.quality,opts);
      course.update(w,p,actors);
      fx.update(w,p,camera,worldTime,dt,opts.quality,opts);
    }
    camera.userData.focusDistance=selfie||conversation?targetDist*lens:0;
    if(unity?.submit(stage,camera,opts.quality,cast,!opts.intro&&!opts.paused)){
      if(renderer){
        glass?.dispose();glass=null;
        renderer.dispose();renderer=null;
        canvas.width=canvas.height=2;
      }
      snapped=true;return;
    }
    if(!renderer){
      renderer=three();renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
    }
    renderer.shadowMap.enabled=cast;
    if(opts.quality==='high'){
      glass??=lensPass(renderer);
      glass.render(stage,camera,selfie||conversation?targetDist*lens:0);
    }else{
      if(glass){glass.dispose();glass=null;}
      renderer.render(stage,camera);
    }
    snapped=true;
  }
  function project(x,y,z){
    temp.set(x,y,z).project(camera);
    return {x:(temp.x+1)*width*.5,y:(1-temp.y)*height*.5,visible:temp.z>=-1&&temp.z<=1&&Math.abs(temp.x)<1&&Math.abs(temp.y)<1};
  }
  function empty(){
    connection?.removeEventListener?.('change',reconsider);
    for(const actor of actors.values())dispose(actor);
    actors.clear();
    if(shell)dispose(shell);
    for(const system of [ports,seaSky,seaShadows,year,birds,pass,trails,visitors,course,fx,outsideShadows,buildings,wild,land,sky,indoorFx,indoorShadows])system?.dispose();
    glass?.dispose();renderer?.dispose();unity?.dispose();
  }
  return {frame,project,get dog(){return hall?null:visitors.dog;},get talking(){return talking;},dispose:empty,get renderer(){return renderer;},get unity(){return unity;},camera,actors,reset(){snapped=false;lens=1;speaker=null;utterance.line=null;}};
}
