import { stick } from '../../kit/stick.js';
import { follow } from '../../kit/feel.js';
import { onControl } from '../../kit/pause.js';
import { deltaAngle, bearing, clamp } from './valley.js';
import { canRepeatStrike, recoveryBuffer } from './combat-input.js';
import { pickTarget, trackable, lockReason } from './sight.js';
import { stepNearby } from './field-list.js';
import { roadBearing } from './bearing.js';

export const MAP_SCALES={follow:'Travel',high:'Survey',eyes:'Close'};
export const CAMERAS={follow:'Third person',high:'High trail',eyes:'First person'};
export const BINDINGS=[
  ['Move','W A S D or arrows'],['Look','Drag or move in mouse look'],['Mouse look','Y · Esc to release'],
  ['Interact','E or click the prompt'],['Next interaction','Q · on the map, cycle nearby people and places'],['Choose a reply','Press its number'],['Run','Shift or push the stick to the edge'],
  ['Face your marker','R · hold forward to follow a road'],['Mount or dismount','G'],['Whistle for horse','H'],['Roll','Space'],['Strike or loose an arrow','Left click or J'],
  ['Guard or aim','Right button or K'],['Face a foe','Tab or tap a foe · drag to release'],['Switch sword and bow','F'],
  ['Eat or heal','1 for food · 2 for salve'],['View','C · wheel to zoom'],['Map','M'],['Journal','N'],
  ['Pack','B'],['Craft','V'],['Skills','I'],['Camp','T'],['Party','P'],['Field album','O'],['Pause or back','Esc'],
];
const map={KeyM:'map',KeyB:'pack',KeyN:'journal',KeyV:'craft',KeyI:'skills',KeyT:'camp',KeyP:'party',KeyO:'album',Slash:'help'};
export function controls({canvas,enabled,fire,page,cycle,interact,view,menu,settings,unlock,snapshot,canFire}){
  const down=new Set(),area=document.getElementById('touchArea'),disk=document.getElementById('stick');
  const pad=stick(area,{when:enabled,reach:44,leash:64,dead:.13});
  const held=new Map(),buffer=recoveryBuffer(),road=roadBearing();
  let yaw=.85,pitch=.17,zoom=1,drag=null,lastLook=0,forwardSince=0,target=null;
  const clear=()=>{
    down.clear();held.clear();pad.drop();road.release();drag=null;target=null;forwardSince=0;buffer.clear();
    disk.style.cssText='';disk.firstElementChild.style.transform='';
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  };
  const setYaw=value=>{yaw=deltaAngle(0,value);};
  const moveLook=(dx,dy,touch)=>{
    if(!enabled()||!dx&&!dy)return;
    road.release();target=null;
    const gain=+settings.get('gain')*(touch?.0065:.0043);
    setYaw(yaw+dx*gain);
    pitch=clamp(pitch+dy*gain*(settings.get('invert')==='1'?-1:1),-.72,1.23);
    lastLook=performance.now();
  };
  function lock(tap){
    if(target&&!tap){road.release();target=null;return;}
    const app=snapshot();
    const id=pickTarget(app,yaw,canvas.getBoundingClientRect(),tap);
    if(id){road.release();target=id===target?null:id;}
    else if(!tap)app.notify(lockReason(app,yaw),2550);
  }
  function press(kind){
    road.release();
    if(!canFire())return;
    const {w,p}=snapshot(),angle=kind==='roll'?directionYaw():yaw;
    if(!buffer.press(w,p,kind,angle,performance.now()/1000))fire(kind,angle);
  }
  const active=k=>[...held.values()].includes(k);
  const heldCodes=new Set(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyA','KeyD','KeyS','KeyW','KeyK','KeyJ','ShiftLeft','ShiftRight']);
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(e.code==='Escape'){if(!e.repeat)menu();return;}
    if(onControl(e))return;
    if(!enabled()){
      if(e.repeat||e.shiftKey||e.defaultPrevented||!canFire())return;
      const panel=document.getElementById('panel'),current=snapshot().panel;
      if(!current||current.settling||panel.hidden||e.target!==document.body&&!e.target.closest?.('#panel'))return;
      if(current.page==='map'&&e.code==='KeyQ'){
        if(stepNearby(panel))e.preventDefault();
        return;
      }
      if(panel.dataset.layout==='folio'&&Object.hasOwn(map,e.code)){
        e.preventDefault();
        if(current.page!==map[e.code])page(map[e.code]);
        return;
      }
      if(current.page!=='talk'||!/^[1-9]$/.test(e.key))return;
      const choice=panel.querySelectorAll('.choices button[data-do=act]')[Number(e.key)-1];
      if(choice&&!choice.disabled&&choice.getClientRects().length){
        e.preventDefault();choice.click();
      }
      return;
    }
    if(e.code==='Tab'&&(e.shiftKey||e.target.closest?.('button,a,[role=button]')))return;
    if(e.code==='Tab'||heldCodes.has(e.code)||e.code==='Space')e.preventDefault();
    if(e.repeat)return;
    unlock();
    down.add(e.code);
    if(map[e.code]){page(map[e.code]);return;}
    switch(e.code){
      case 'KeyE':interact();break;
      case 'KeyQ':cycle();break;
      case 'KeyR':fire('orient');break;
      case 'KeyH':fire('whistle');break;
      case 'KeyG':fire('mount');break;
      case 'KeyC':view();break;
      case 'KeyY':canvas.requestPointerLock?.()?.catch(()=>{});break;
      case 'KeyF':fire('switch');break;
      case 'KeyK':buffer.clear();break;
      case 'Space':press('roll');break;
      case 'KeyJ':press('strike');break;
      case 'Digit1':fire('food');break;
      case 'Digit2':fire('salve');break;
      case 'Tab':lock();break;
    }
  });
  window.addEventListener('keyup',e=>{
    down.delete(e.code);
    if((e.code==='KeyW'||e.code==='ArrowUp')&&!down.has('KeyW')&&!down.has('ArrowUp'))road.release();
  });
  window.addEventListener('blur',clear);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{if(enabled()){e.preventDefault();zoom=clamp(zoom+e.deltaY*.0014,.57,1.95);}},{passive:false});
  // A second mouse button changes pointermove.buttons. There is no second
  // pointerdown until both are up. Let the player shoot while holding aim.
  function mouseButtons(e){
    if(e.buttons&2){
      if(!down.has('MouseGuard'))buffer.clear();
      down.add('MouseGuard');
    }else down.delete('MouseGuard');
    if(e.buttons&1){
      if(!drag.left&&(document.pointerLockElement===canvas||down.has('MouseGuard'))){
        down.add('MouseFire');press('strike');
      }
      drag.left=true;
    }else if(drag.left){
      if(!drag.moved&&!down.has('MouseFire'))press('strike');
      down.delete('MouseFire');drag.left=false;
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||drag)return;
    const mouse=e.pointerType==='mouse';
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,mouse,at:performance.now()};
    if(mouse)mouseButtons(e);
    try{canvas.setPointerCapture(e.pointerId);}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id||!enabled())return;
    if(drag.mouse)mouseButtons(e);
    if(document.pointerLockElement===canvas)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<=(drag.mouse?3:5))return;
    drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
    moveLook(dx,dy,!drag.mouse);
  });
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas)moveLook(e.movementX,e.movementY,false);
  });
  function up(e){
    const control=held.get(e.pointerId);
    if(e.type!=='pointerup'&&(control||drag?.id===e.pointerId))buffer.clear();
    if(control)held.delete(e.pointerId);
    if(!drag||e.pointerId!==drag.id)return;
    if(e.type==='pointerup'&&enabled()){
      if(drag.mouse)mouseButtons(e);
      else if(!drag.moved&&performance.now()-drag.at<350&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<=5){
        lock({x:e.clientX,y:e.clientY});
      }
    }
    drag=null;down.delete('MouseFire');down.delete('MouseGuard');
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,up);
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement!==canvas){drag=null;down.delete('MouseFire');down.delete('MouseGuard');}
  });
  const buttons=document.getElementById('touchButtons');
  buttons.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button[data-hold]');if(!b||!enabled())return;
    e.preventDefault();unlock();const action=b.dataset.hold;
    held.set(e.pointerId,action);try{b.setPointerCapture(e.pointerId);}catch{}
    if(action==='strike'||action==='roll')press(action);
    if(action==='guard')buffer.clear();
  });
  function direction(){
    const touch=pad.vector();
    const key=(a,b)=>Number(down.has(a)||down.has(b));
    const x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+touch.x;
    const z=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')+touch.y;
    // Normalize before rotating. Per-axis clipping at admission would change
    // the bearing of a diagonal key press or a stick pushed past full speed.
    const n=Math.max(1,Math.hypot(x,z));
    return {x:x/n,z:z/n};
  }
  function directionYaw(){
    const d=direction();
    return Math.hypot(d.x,d.z)>.05?yaw+Math.atan2(d.x,-d.z):yaw;
  }
  function read(w,p,dt,bow){
    if(!enabled()){buffer.clear();target=null;road.release();return {yaw};}
    const d=direction(),aim=down.has('KeyK')||down.has('MouseGuard')||active('guard');
    const turn=road.steer(d,performance.now(),aim||target||p.aboard||p.health<=0||p.swimming);
    let course;
    if(turn){
      d.x=0;
      if(turn.blocked)snapshot().notify('Deep water · Dismount before swimming.',4800);
      if(turn.stop)d.z=0;
      else{
        // A safe path can change by a few degrees at each update near a
        // wall. Steer precisely, but keep the view still during the first
        // few strides. A sharp turn on the stairs always moves the camera.
        course=bearing(p,turn.point);
        const angle=deltaAngle(yaw,course);
        if(Math.abs(angle)>.15||forwardSince&&performance.now()-forwardSince>450){
          setYaw(yaw+follow(0,angle,dt,10));
        }
      }
    }
    if(p.aboard){
      target=null;
      if(!drag&&performance.now()-lastLook>900&&(Math.abs(d.x)>.08||Math.abs(d.z)>.08||p.speed>.05))
        setYaw(yaw+follow(0,deltaAngle(yaw,p.yaw),dt,7));
    }
    if(target){
      const e=w.enemies.find(q=>q.id===target);
      if(!trackable(w,p,e,yaw))target=null;
      else setYaw(yaw+follow(0,deltaAngle(yaw,bearing(p,e)),dt,16));
    }
    // After a pause the traveller may still face away from a new bearing.
    // Give them time to turn before the camera follows their heading.
    const forward=d.z<-.4&&Math.abs(d.x)<.15;
    if(!forward||p.aboard)forwardSince=0;
    else if(!forwardSince)forwardSince=performance.now();
    if(forward&&!turn&&!target&&!aim&&settings.get('follow')==='1'&&!drag&&performance.now()-Math.max(lastLook,forwardSince)>1100){
      setYaw(yaw+follow(0,deltaAngle(yaw,p.yaw),dt,1.4));
    }
    const touch=pad.touch;
    if(touch){
      disk.style.left=touch.ox+'px';disk.style.top=touch.oy+'px';
      disk.firstElementChild.style.transform='translate('+d.x*29+'px,'+d.z*29+'px)';
    }else if(disk.style.left){disk.style.cssText='';disk.firstElementChild.style.transform='';}
    if(!canFire())buffer.clear();
    const next=buffer.take(w,p,performance.now()/1000);
    if(next)fire(next.kind,next.kind==='roll'?next.yaw:yaw);
    const sprint=down.has('ShiftLeft')||down.has('ShiftRight')||!!touch&&Math.hypot(d.x,d.z)>.98;
    if(p.aboard)return {x:d.x,z:d.z,yaw,block:aim,sprint};
    const repeat=down.has('KeyJ')||down.has('MouseFire')||active('strike');
    const heading=course??yaw;
    return {x:d.x*Math.cos(heading)-d.z*Math.sin(heading),z:d.x*Math.sin(heading)+d.z*Math.cos(heading),yaw,
      sprint,block:aim&&!bow,aim:!!target||aim,attack:repeat&&!next&&canFire()&&canRepeatStrike(w,p)};
  }
  return {read,clear,lock,get yaw(){return yaw;},get pitch(){return pitch;},get zoom(){return zoom;},get target(){return target;},
    align(value){road.release();setYaw(value);pitch=.17;zoom=1;target=null;buffer.clear();},
    focus(point,p,read){road.face(point,read);lastLook=performance.now();setYaw(bearing(p,point));target=null;}};
}
