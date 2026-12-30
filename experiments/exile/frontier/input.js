import { stick } from '../../kit/stick.js';
import { follow } from '../../kit/feel.js';
import { onControl } from '../../kit/pause.js';
import { deltaAngle, bearing, clamp } from './valley.js';
import { canRepeatStrike, recoveryBuffer } from './combat-input.js';
import { pickTarget, trackable, clearFoe, lockReason, turnThreat } from './sight.js';
import { stepNearby } from './field-list.js';
import { roadBearing } from './bearing.js';
import { peaceful, passenger } from './mechanics.js';
import { limitZoom } from './camera-motion.js';

export const MAP_SCALES={follow:'Travel',high:'Survey',eyes:'Close'};
export const CAMERAS={follow:'Third person',high:'High trail',eyes:'First person'};
const turnKeys='Hold comma or period';
export const BINDINGS=[
  ['Move','W A S D or arrows'],['Look','Drag to turn'],['Turn left or right',turnKeys],['Mouse look','In 3D, tap Alt or Y to toggle · Esc to release'],
  ['Interact','E or click the prompt'],['Next interaction','Q · also in Nearby on the map'],
  ['Previous interaction','Shift+Q · also in Nearby on the map'],['Choose a reply','Press its number'],['Run','Hold Shift or push the stick to the edge'],
  ['Face your marker','R · hold forward to follow a road'],['Mount or dismount','G'],['Whistle for horse','H'],['Roll','Space'],['Strike or loose an arrow','Left click or J'],
  ['Guard or aim','Right button or K'],['Face a foe','Tab or tap a foe · turn to release'],['Switch sword and bow','F'],
  ['Eat or heal','1 for food · 2 for medicine'],['View','C'],['Zoom','Pinch, wheel or + / − · 0 resets · Fixed in first person'],['Map','M'],['Journal','N'],
  ['Pack','B'],['Craft','V'],['Skills','I'],['Camp','T'],['Party','P'],['Field album','O'],['Pause or back','Esc'],
];
const map={KeyM:'map',KeyB:'pack',KeyN:'journal',KeyV:'craft',KeyI:'skills',KeyT:'camp',KeyP:'party',KeyO:'album',Slash:'help'};
const turnRadiansPerSecond=Math.PI;
export function panelKeys(e){
  if(e.key!=='Tab')return;
  if(e.shiftKey&&e.target.matches('.packItem')){
    const selected=e.currentTarget.querySelector('.supplies [data-do=item][aria-pressed=true]');
    if(selected){e.preventDefault();selected.focus({focusVisible:true});return;}
  }
  if(e.shiftKey&&e.target.id==='studyCard'){
    const selected=e.currentTarget.querySelector('.treeMap [data-do=inspect][aria-pressed=true]');
    if(selected){e.preventDefault();selected.focus({focusVisible:true});return;}
  }
  // The closed Nearby picker still contains enabled buttons.
  const active=[...e.currentTarget.querySelectorAll('button:enabled,a[href],select:enabled,input:enabled,textarea:enabled,[tabindex]')]
    .filter(n=>n.tabIndex>=0&&!n.closest('[inert],[hidden]')&&(n.checkVisibility?.({visibilityProperty:true})??n.getClientRects().length));
  if(!active.length)return;
  const from=e.shiftKey?active[0]:active.at(-1);
  if(from===e.target){e.preventDefault();(e.shiftKey?active.at(-1):active[0]).focus({focusVisible:true});}
}

export function controls({canvas,enabled,fire,page,cycle,interact,view,menu,settings,unlock,snapshot,canFire,notify=()=>{},ride=()=>null,takeControl=()=>{}}){
  const down=new Set(),area=document.getElementById('touchArea'),disk=document.getElementById('stick');
  const pad=stick(area,{when:enabled,reach:44,leash:64,dead:.13});
  let runStatus,tappingShift=null,runSelected=false,tappingAlt=null,pendingLook=null;
  const toggleRun=()=>settings.ids?.includes('keyboardRun')&&settings.get('keyboardRun')==='toggle';
  const fieldFocus=e=>(e.target===canvas||e.target===document.body||e.target===document.documentElement||
    e.target.closest?.('#hud,#ride'))&&!onControl(e);
  const clearRun=()=>{
    tappingAlt=null;tappingShift=null;runSelected=false;
    if(runStatus?.textContent)runStatus.textContent='';
  };
  area?.addEventListener('pointerdown',()=>{if(enabled()){clearRun();takeControl();}});
  const held=new Map(),buffer=recoveryBuffer(),road=roadBearing();
  let pinnedRoad=false;
  let yaw=.85,pitches={},ranges={},drag=null,lastLook=0,forwardSince=0,target=null,turnUntil=0;
  const lens=()=>ride()?'follow':snapshot?.().view?.atlas?'map':settings.get('camera');
  const portrait=id=>id!=='map'&&canvas.clientWidth<canvas.clientHeight;
  const zoom=id=>limitZoom(ranges[id]??1,portrait(id),id);
  const setZoom=(id,value)=>{if(id!=='eyes')ranges[id]=limitZoom(value,portrait(id),id);};
  const releaseActions=()=>{
    tappingAlt=tappingShift=null;
    for(const code of ['MouseFire','MouseGuard','KeyJ','KeyK'])down.delete(code);
    held.clear();taps.clear();drag=null;target=null;buffer.clear();
    if(pendingLook)pendingLook.cancelled=true;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  };
  const clear=()=>{
    releaseActions();clearRun();down.clear();pad.drop();road.release();forwardSince=0;
    disk.style.cssText='';disk.firstElementChild.style.transform='';
  };
  const setYaw=value=>{yaw=deltaAngle(0,value);};
  // A marker sets the command and compass immediately. Only the picture
  // turns over time. Keep the last drawn bearing for a second Face or drag.
  let shown,framing=false;
  const visibleYaw=()=>framing?shown:yaw;
  const canPan=()=>shown!=null&&settings.get('motion')!=='reduced';
  function frameYaw(dt){
    if((framing||road.active)&&!target&&canPan()){
      const gap=deltaAngle(shown,yaw),step=Math.min(.2,dt*6);
      if(Math.abs(gap)>step||framing&&Math.abs(gap)>.001){
        framing=true;
        return shown=deltaAngle(0,shown+clamp(follow(0,gap,dt,20),-step,step));
      }
    }
    framing=false;
    return shown=yaw;
  }
  const manualTurn=angle=>{
    road.release();target=null;
    // The first manual delta belongs to the image under the pointer.
    setYaw(visibleYaw()+angle);
    framing=false;
    lastLook=performance.now();
  };
  const moveLook=(dx,dy,touch)=>{
    if(!enabled()||!dx&&!dy)return;
    // High trail has fixed tilt. A vertical stroke here must not silently
    // tilt the next view or release the active road.
    const id=lens();
    if(id==='high'&&!dx)return;
    const gain=+settings.get('gain')*(touch?.0065:.0043);
    manualTurn(dx*gain);
    if(id!=='high'&&dy)pitches[id]=clamp((pitches[id]??.17)+dy*gain*(settings.get('invert')==='1'?-1:1),-.72,1.23);
  };
  function lock(tap,turnHint){
    if(ride())return;
    if(target&&!tap){road.release();target=null;return;}
    const app=snapshot(),angle=visibleYaw();
    const id=pickTarget(app,angle,canvas.getBoundingClientRect(),tap);
    if(!id&&tap)return;
    const foe=!id&&turnThreat(app.w,app.p);
    if(!id&&!foe){app.notify(lockReason(app,angle,turnHint),2550);return;}
    // Only a successful lock interrupts the pan. A command bearing can
    // already point the other way while the attacker is still in view.
    road.release();yaw=angle;framing=false;
    if(id){target=id===target?null:id;turnUntil=0;return;}
    target=foe.id;
    lastLook=performance.now();turnUntil=lastLook+2100;
  }
  function press(kind){
    road.release();
    if(!canFire())return;
    const {w,p}=snapshot(),angle=kind==='roll'?directionYaw():yaw;
    if(!buffer.press(w,p,kind,angle,performance.now()/1000))fire(kind,angle);
  }
  const active=k=>[...held.values()].includes(k);
  const heldCodes=new Set(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyA','KeyD','KeyS','KeyW','Comma','Period','KeyK','KeyJ','ShiftLeft','ShiftRight']);
  const canLook=()=>enabled()&&!ride()&&lens()!=='map'&&!document.hidden;
  function refusedLook(request){
    if(!request||pendingLook!==request)return;
    pendingLook=null;
    if(!request.cancelled&&canLook())notify('Mouse look unavailable · Drag or hold comma or period to turn');
  }
  function toggleLook(){
    if(document.pointerLockElement===canvas){document.exitPointerLock();return;}
    if(pendingLook){pendingLook.cancelled=true;return;}
    if(!canLook())return;
    const request=pendingLook={};
    try{canvas.requestPointerLock()?.catch(()=>refusedLook(request));}
    catch{refusedLook(request);}
  }
  const alt=e=>e.code==='AltLeft'||e.code==='AltRight';
  const alone=e=>!drag&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.getModifierState?.('AltGraph')&&
    !e.isComposing&&!e.defaultPrevented&&fieldFocus(e)&&canLook();
  window.addEventListener('keydown',e=>{
    // Wait for the release. A browser shortcut or Alt+Tab is not a tap.
    if(tappingAlt&&e.code!==tappingAlt&&!e.repeat)tappingAlt=null;
    if(alt(e)){
      tappingShift=null;
      if(!e.repeat)tappingAlt=alone(e)&&!tappingAlt?e.code:null;
      return;
    }
    // Only an unchorded Shift release changes the selected pace. Shift+Q,
    // Shift+Tab and browser shortcuts keep their existing meanings.
    if(tappingShift&&e.code!==tappingShift&&!e.repeat)tappingShift=null;
    if((e.code==='ShiftLeft'||e.code==='ShiftRight')&&toggleRun()){
      if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||!enabled()||!fieldFocus(e)||e.defaultPrevented)return;
      if(!down.has('ShiftLeft')&&!down.has('ShiftRight'))tappingShift=e.code;
      down.add(e.code);
      return;
    }
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    // One press can close a panel and put focus on the button underneath.
    if(e.repeat&&e.key==='Enter'&&e.target.closest?.('button')){
      e.preventDefault();return;
    }
    if(ride()){
      if(onControl(e)||document.hidden)return;
      if(!heldCodes.has(e.code)||['KeyJ','KeyK'].includes(e.code)){
        if(e.code!=='Tab'&&!['Enter','Space'].includes(e.code))e.preventDefault();
        if(!e.repeat)unlock();
        ride().key(e);return;
      }
      if(!enabled())return;
    }
    if(e.code==='Escape'){if(!e.repeat)menu();return;}
    if(onControl(e))return;
    if(!enabled()){
      if(e.repeat||e.defaultPrevented||!canFire())return;
      const panel=document.getElementById('panel'),current=snapshot().panel;
      if(!current||current.settling||panel.hidden||e.target!==document.body&&!e.target.closest?.('#panel'))return;
      if(current.page==='map'&&e.code==='KeyQ'){
        if(stepNearby(panel,e.shiftKey?-1:1))e.preventDefault();
        return;
      }
      if(e.shiftKey)return;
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
    if(e.code==='KeyY'&&(!fieldFocus(e)||e.defaultPrevented||e.getModifierState?.('AltGraph')))return;
    // Hearth and Long winter have no foes. Tab reaches the field controls.
    if(e.code==='Tab'&&(e.shiftKey||e.target.closest?.('button,a,[role=button]')||peaceful(snapshot().w)))return;
    if(['Minus','Equal','Digit0','NumpadSubtract','NumpadAdd','Numpad0'].includes(e.code)){
      const id=lens();
      if(id==='eyes')return;
      e.preventDefault();
      if(!e.repeat)setZoom(id,e.code.endsWith('0')?1:zoom(id)*(e.code==='Minus'||e.code==='NumpadSubtract'?1.2:1/1.2));
      return;
    }
    if(e.code==='Tab'||heldCodes.has(e.code)||e.code==='Space'||e.code==='Comma'||e.code==='Period')e.preventDefault();
    if(e.repeat)return;
    unlock();
    // A quick movement tap can end between two animation frames.
    if(heldCodes.has(e.code)&&!e.code.startsWith('Shift'))takeControl();
    down.add(e.code);
    if(map[e.code]){page(map[e.code]);return;}
    switch(e.code){
      case 'KeyE':interact();break;
      case 'KeyQ':cycle(e.shiftKey?-1:1);break;
      case 'KeyR':fire('orient');break;
      case 'KeyH':fire('whistle');break;
      case 'KeyG':fire('mount');break;
      case 'KeyC':view();break;
      case 'KeyY':toggleLook();break;
      case 'KeyF':fire('switch');break;
      case 'KeyK':buffer.clear();break;
      case 'Space':press('roll');break;
      case 'KeyJ':press('strike');break;
      case 'Digit1':fire('food');break;
      case 'Digit2':fire('salve');break;
      case 'Tab':lock(null,turnKeys);break;
    }
  });
  window.addEventListener('keyup',e=>{
    down.delete(e.code);
    if(alt(e)){
      const tap=tappingAlt===e.code;tappingAlt=null;
      if(tap&&alone(e)){e.preventDefault();toggleLook();}
      return;
    }
    if(tappingShift===e.code){
      tappingShift=null;
      if(toggleRun()&&enabled()&&fieldFocus(e)&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing){
        runSelected=!runSelected;
        if(!runStatus){
          runStatus=document.createElement('div');
          runStatus.id='runMode';runStatus.setAttribute('role','status');
        }
        const statusHost=document.getElementById(ride()?'ride':'actions');
        if(runStatus.parentElement!==statusHost)statusHost.append(runStatus);
        runStatus.textContent=runSelected?'Run selected · Tap Shift to walk':'Walk selected · Tap Shift to run';
      }
    }
    if((e.code==='KeyW'||e.code==='ArrowUp')&&!down.has('KeyW')&&!down.has('ArrowUp'))road.pause();
  });
  window.addEventListener('blur',clear);
  window.addEventListener('pagehide',clearRun);
  document.addEventListener('focusin',e=>{
    // A text field can take focus without a window blur or opening a menu.
    if(fieldFocus(e))return;
    if(enabled())clear();else clearRun();
  });
  window.addEventListener('pointerdown',()=>{tappingAlt=null;tappingShift=null;},true);
  window.addEventListener('wheel',()=>{tappingAlt=null;tappingShift=null;},true);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{
    if(!enabled())return;
    e.preventDefault();
    const id=lens();
    if(id==='eyes')return;
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    setZoom(id,zoom(id)+pixels*.0014);
  },{passive:false});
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
    if(!enabled())return;
    if(drag){
      // Both fingers must start on the scene. Stick and combat touches
      // have their own capture and never become part of the pinch.
      if(!drag.touch||drag.pinch||e.pointerType!=='touch')return;
      if(lens()==='eyes'){drag=null;return;}
      drag.moved=true;
      drag.pinch={lens:lens(),id:e.pointerId,x:e.clientX,y:e.clientY,span:Math.max(24,Math.hypot(drag.x-e.clientX,drag.y-e.clientY))};
    }else{
      const mouse=e.pointerType==='mouse';
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,mouse,touch:e.pointerType==='touch',at:performance.now()};
      if(mouse)mouseButtons(e);
    }
    try{canvas.setPointerCapture(e.pointerId);}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||!enabled())return;
    if(drag.pinch){
      const other=drag.pinch,point=e.pointerId===drag.id?drag:e.pointerId===other.id?other:null;
      if(!point)return;
      point.x=e.clientX;point.y=e.clientY;
      const span=Math.max(24,Math.hypot(drag.x-other.x,drag.y-other.y));
      if(other.lens!==lens()){drag=null;return;}
      setZoom(other.lens,zoom(other.lens)*other.span/span);
      other.span=span;lastLook=performance.now();
      return;
    }
    if(e.pointerId!==drag.id)return;
    if(drag.mouse)mouseButtons(e);
    if(document.pointerLockElement===canvas)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<=(drag.mouse?3:5))return;
    drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
    moveLook(dx,dy,!drag.mouse);
  });
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas&&canLook())moveLook(e.movementX,e.movementY,false);
  });
  function up(e){
    const control=held.get(e.pointerId);
    if(e.type!=='pointerup'&&(control||drag?.id===e.pointerId))buffer.clear();
    if(control)held.delete(e.pointerId);
    if(drag?.pinch&&(drag.id===e.pointerId||drag.pinch.id===e.pointerId)){drag=null;return;}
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
  document.addEventListener('pointerlockerror',()=>refusedLook(pendingLook));
  document.addEventListener('pointerlockchange',()=>{
    const request=pendingLook;pendingLook=null;drag=null;
    down.delete('MouseFire');down.delete('MouseGuard');buffer.clear();
    if(document.pointerLockElement!==canvas)return;
    if(request?.cancelled||!canLook()){document.exitPointerLock();return;}
    notify('Mouse look · Alt, Y or Esc to release',1600);
  });
  const buttons=document.getElementById('touchButtons');
  // Browsers can omit click on both thumbs when one holds the stick.
  // Own a tap only when we can cancel its native click. Mouse, keyboard
  // and pointer-only browsers keep the normal button activation.
  const taps=new Map();
  for(const bar of [buttons,document.getElementById('actions')]){
    bar.addEventListener('pointerdown',e=>{
      if(e.pointerType!=='touch'||!enabled())return;
      const button=e.target.closest('button[data-do]');
      if(button&&!button.disabled)taps.set(e.pointerId,{button,x:e.clientX,y:e.clientY});
    });
    bar.addEventListener('touchstart',e=>{
      if(!e.cancelable)return;
      for(const [id,tap] of taps)if(tap.button.contains(e.target)){
        e.preventDefault();tap.bar=bar;
        try{bar.setPointerCapture(id);}catch{}
      }
    },{passive:false});
  }
  function finishTap(e){
    const tap=taps.get(e.pointerId);
    if(!tap)return;
    const {bar,button,x,y}=tap,{clientX,clientY}=e;
    const moved=Math.hypot(clientX-x,clientY-y)>12;
    if(!moved&&e.type==='pointermove')return;
    taps.delete(e.pointerId);
    if(e.type!=='pointerup'||!bar||moved||!enabled())return;
    const end=document.elementFromPoint(clientX,clientY)?.closest('button[data-do]');
    if(!end||end.disabled||!bar.contains(end))return;
    // Call changing to Mount rebuilds the whole group. Keep View or
    // Face working, but never transfer a press to another command.
    if(end!==button&&(bar!==buttons||end.dataset.do!==button.dataset.do||end.dataset.value!==button.dataset.value))return;
    end.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX,clientY}));
  }
  for(const type of ['pointermove','pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type,finishTap);
  buttons.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button[data-hold]');if(!b||!enabled())return;
    e.preventDefault();unlock();const action=b.dataset.hold;
    // Call changes to Mount when the horse arrives. The buttons are
    // replaced together, so keep capture on their persistent parent.
    held.set(e.pointerId,action);try{buttons.setPointerCapture(e.pointerId);}catch{}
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
    if(!enabled()){clearRun();buffer.clear();target=null;road.release();return {yaw};}
    const pan=Number(down.has('Period'))-Number(down.has('Comma'));
    if(pan)manualTurn(pan*turnRadiansPerSecond*dt*settings.get('gain'));
    if(passenger(p)){
      clearRun();buffer.clear();target=null;road.release();
      if(settings.get('motion')!=='reduced'&&settings.get('follow')==='1'&&!drag&&performance.now()-lastLook>900)
        setYaw(yaw+follow(0,deltaAngle(yaw,p.yaw),dt,2.3));
      return {yaw};
    }
    const d=direction(),aim=down.has('KeyK')||down.has('MouseGuard')||active('guard');
    const turn=road.steer(d,performance.now(),aim||target||p.aboard||p.health<=0||p.swimming);
    let course;
    if(turn){
      // A thumb at the rim can be slightly off-axis. Redirect its whole
      // reach so accepting a bend never drops a gallop to a walk.
      d.z=-Math.min(turn.limit??1,Math.hypot(d.x,d.z));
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
      if(turnUntil?performance.now()>turnUntil||!clearFoe(w,p,e):!trackable(w,p,e,yaw))target=null;
      else{
        // The first turn can span half a circle. Keep both the rate and
        // the largest step bounded. No aim assist until we face the foe.
        const angle=deltaAngle(yaw,bearing(p,e));
        const rate=settings.get('motion')==='reduced'?3.6:6;
        const limit=Math.min(.20,dt*rate);
        const step=clamp(follow(0,angle,dt,16),-limit,limit);
        setYaw(yaw+step);
        if(Math.abs(angle-step)<.18)turnUntil=0;
      }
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
    const shift=down.has('ShiftLeft')||down.has('ShiftRight');
    const keyboardSprint=runSelected?!touch&&Math.hypot(d.x,d.z)>.05:shift&&!toggleRun();
    const sprint=turn?.limit===undefined&&(keyboardSprint||!!touch&&Math.hypot(d.x,d.z)>.98);
    if(p.aboard)return {x:d.x,z:d.z,yaw,block:aim,sprint};
    const repeat=down.has('KeyJ')||down.has('MouseFire')||active('strike');
    const heading=course??yaw;
    return {x:d.x*Math.cos(heading)-d.z*Math.sin(heading),z:d.x*Math.sin(heading)+d.z*Math.cos(heading),yaw,
      sprint,block:aim&&!bow,aim:!!target&&!turnUntil||aim,attack:repeat&&!next&&canFire()&&canRepeatStrike(w,p)};
  }
  return {read,clear,releaseActions,lock,frameYaw,get yaw(){return yaw;},get pitch(){return pitches[lens()]??.17;},get zoom(){return zoom(lens());},get target(){return turnUntil?null:target;},get turning(){return !!target&&!!turnUntil;},
    get visibleYaw(){return visibleYaw();},
    get following(){return road.active;},
    get followingRoad(){return pinnedRoad&&road.active;},
    borrow(){
      const before={yaw,shown,framing,pitches:{...pitches},ranges:{...ranges}};
      clear();
      return ()=>{clear();({yaw,shown,framing,pitches,ranges}=before);};
    },
    align(value,turn=false){
      clearRun();road.release();setYaw(value);pitches={};ranges={};target=null;buffer.clear();
      if(!turn)shown=undefined;
      framing=turn&&canPan();
    },
    focus(point,p,read,fromMarker=false){
      // Only routes to the HUD marker can be recovered from that marker.
      // Nearby landmarks can borrow steering without changing the quest.
      pinnedRoad=fromMarker;
      framing=canPan();
      road.face(point,read);lastLook=performance.now();setYaw(bearing(p,point));target=null;
    }};
}
