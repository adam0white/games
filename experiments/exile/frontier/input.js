import { stick } from '../../kit/stick.js';
import { deltaAngle, bearing, distance, clamp } from './valley.js';
import { busy, peaceful } from './mechanics.js';

export const MAP_SCALES={follow:'Travel',high:'Survey',eyes:'Close'};
export const CAMERAS={follow:'Third person',high:'High trail',eyes:'First person'};
export const BINDINGS=[
  ['Move','W A S D or arrows'],['Look','Drag or move in mouse look'],['Mouse look','Y · Esc to release'],
  ['Interact','E or click the prompt'],['Next interaction','Q'],['Run','Shift or push the stick to the edge'],
  ['Face your marker','R'],['Mount or dismount','G'],['Whistle for horse','H'],['Roll','Space'],['Strike or loose an arrow','Left click or J'],
  ['Guard or aim','Right button or K'],['Lock a target','Tab'],['Switch sword and bow','F'],
  ['Eat or heal','1 for food · 2 for salve'],['View','C · wheel to zoom'],['Map','M'],['Journal','N'],
  ['Pack','B'],['Craft','V'],['Skills','I'],['Camp','T'],['Party','P'],['Field album','O'],['Pause or back','Esc'],
];
const map={KeyM:'map',KeyB:'pack',KeyN:'journal',KeyV:'craft',KeyI:'skills',KeyT:'camp',KeyP:'party',KeyO:'album',Slash:'help'};
export function controls({canvas,enabled,fire,page,cycle,interact,view,menu,settings,unlock}){
  const down=new Set(),area=document.getElementById('touchArea'),disk=document.getElementById('stick');
  const pad=stick(area,{when:enabled,reach:44,leash:64,dead:.13});
  const held=new Map();
  let yaw=.85,pitch=.17,zoom=1,drag=null,lastLook=0,target=null;
  const clear=()=>{
    down.clear();held.clear();pad.drop();drag=null;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  };
  const setYaw=value=>{yaw=deltaAngle(0,value);};
  const moveLook=(dx,dy,touch)=>{
    if(!enabled())return;
    const gain=+settings.get('gain')*(touch?.0065:.0043);
    setYaw(yaw+dx*gain);
    pitch=clamp(pitch+dy*gain*(settings.get('invert')==='1'?-1:1),-.72,1.23);
    lastLook=performance.now();
  };
  const active=k=>[...held.values()].includes(k);
  const heldCodes=new Set(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyA','KeyD','KeyS','KeyW','KeyK','KeyJ','ShiftLeft','ShiftRight']);
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(e.code==='Escape'){if(!e.repeat)menu();return;}
    if(!enabled()||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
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
      case 'Space':fire('roll',directionYaw());break;
      case 'KeyJ':fire('strike',yaw);break;
      case 'Digit1':fire('food');break;
      case 'Digit2':fire('salve');break;
      case 'Tab':target=target?null:'closest';break;
    }
  });
  window.addEventListener('keyup',e=>down.delete(e.code));
  window.addEventListener('blur',clear);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{if(enabled()){e.preventDefault();zoom=clamp(zoom+e.deltaY*.0014,.57,1.95);}},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||drag)return;
    const mouse=e.pointerType==='mouse';
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0,mouse,button:e.button};
    if(mouse&&e.button===2)down.add('MouseGuard');
    if(document.pointerLockElement===canvas&&mouse&&e.button===0){down.add('MouseFire');fire('strike',yaw);}
    try{canvas.setPointerCapture(e.pointerId);}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(document.pointerLockElement===canvas)return;
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
    if(drag.moved>3){target=null;moveLook(dx,dy,!drag.mouse);}
  });
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas)moveLook(e.movementX,e.movementY,false);
  });
  function up(e){
    const control=held.get(e.pointerId);
    if(control)held.delete(e.pointerId);
    if(!drag||e.pointerId!==drag.id)return;
    if(e.type==='pointerup'&&drag.mouse&&drag.button===0&&drag.moved<5&&!down.has('MouseFire')&&enabled())fire('strike',yaw);
    drag=null;down.delete('MouseFire');down.delete('MouseGuard');
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,up);
  const buttons=document.getElementById('touchButtons');
  buttons.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button[data-hold]');if(!b||!enabled())return;
    e.preventDefault();unlock();const action=b.dataset.hold;
    held.set(e.pointerId,action);try{b.setPointerCapture(e.pointerId);}catch{}
    if(action==='strike')fire(action,yaw);
    if(action==='roll')fire(action,directionYaw());
  });
  function direction(){
    const touch=pad.vector();
    const key=(a,b)=>Number(down.has(a)||down.has(b));
    return {x:key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+touch.x,
      z:key('KeyS','ArrowDown')-key('KeyW','ArrowUp')+touch.y};
  }
  function directionYaw(){
    const d=direction();
    return Math.hypot(d.x,d.z)>.05?yaw+Math.atan2(d.x,-d.z):yaw;
  }
  function read(w,p,dt,bow){
    if(!enabled())return {yaw};
    const d=direction(),aim=down.has('KeyK')||down.has('MouseGuard')||active('guard');
    if(p.aboard){
      target=null;
      if(!drag&&performance.now()-lastLook>900&&(Math.abs(d.x)>.08||Math.abs(d.z)>.08||p.speed>.05))
        setYaw(yaw+deltaAngle(yaw,p.yaw)*(1-Math.exp(-7*dt)));
    }
    const locked=!!target;
    if(locked){
      const e=target==='closest'?w.enemies.filter(e=>e.health>0).sort((a,b)=>distance(a,p)-distance(b,p))[0]:w.enemies.find(q=>q.id===target);
      if(!e||e.health<=0||distance(e,p)>32)target=null;
      else{target=e.id;setYaw(yaw+deltaAngle(yaw,bearing(p,e))*(1-Math.exp(-16*dt)));}
    }
    if(!locked&&!aim&&settings.get('follow')==='1'&&!drag&&performance.now()-lastLook>1100&&d.z<-.4&&Math.abs(d.x)<.15){
      setYaw(yaw+deltaAngle(yaw,p.yaw)*(1-Math.exp(-1.4*dt)));
    }
    const touch=pad.touch;
    if(touch){
      disk.style.left=touch.ox+'px';disk.style.top=touch.oy+'px';
      disk.firstElementChild.style.transform='translate('+d.x*29+'px,'+d.z*29+'px)';
    }else{disk.style.cssText='';disk.firstElementChild.style.transform='';}
    if(p.aboard)return {x:d.x,z:d.z,yaw,block:aim,
      sprint:down.has('ShiftLeft')||down.has('ShiftRight')||!!touch&&Math.hypot(d.x,d.z)>.98};
    return {x:d.x*Math.cos(yaw)-d.z*Math.sin(yaw),z:d.x*Math.sin(yaw)+d.z*Math.cos(yaw),yaw,
      sprint:down.has('ShiftLeft')||down.has('ShiftRight')||!!touch&&Math.hypot(d.x,d.z)>.98,
      block:aim&&!bow,aim:!!target||aim,attack:(down.has('KeyJ')||down.has('MouseFire')||active('strike'))&&!busy(w,p)&&!peaceful(w)};
  }
  return {read,clear,get yaw(){return yaw;},get pitch(){return pitch;},get zoom(){return zoom;},get target(){return target;},
    align(value){setYaw(value);pitch=.17;zoom=1;target=null;},focus(point,p){lastLook=performance.now();setYaw(bearing(p,point));target=null;}};
}
