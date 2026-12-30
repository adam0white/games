import { TRAVELLERS, randomTraveller, travellerName, nameLimit } from './traveller.js';
import { reservedName } from './story/people.js';
import { follow } from '../../kit/feel.js';
import { featuresOf } from './faces.js';

// Keep unfinished input inside this editor. Opening an invite or a new
// game must never reuse a character name from another household.
export function newFitting(t,seed){
  t.look=randomTraveller(seed);
  t.draft=null;t.beforeReset=null;t.dye='color';t.angle=0;t.detail=false;
}

export function shuffle(t,seed){
  const next=randomTraveller(seed,t.look);
  if(t.detail)t.look={...t.look,...featuresOf(next),face:next.face};
  else{
    if(t.draft!=null&&!travellerName(t.draft))t.draft=null;
    t.look=next;
  }
  t.beforeReset=null;
}

export function readName(t,input,report=false){
  const raw=input.value,name=travellerName(raw);
  t.draft=raw;
  const note=input.ownerDocument.getElementById('nameHint');
  if(!name){
    input.setAttribute('aria-invalid','true');
    note.textContent=raw.length>nameLimit?'Use up to '+nameLimit+' characters.':
      'Try another name or use the arrows.';
    if(report)input.focus();
    return false;
  }
  note.textContent=reservedName(name.toLowerCase())?
    'A seat number will follow this name.':note.dataset.hint;
  input.removeAttribute('aria-invalid');
  if(report){
    const chosen=TRAVELLERS.indexOf(name);
    if(chosen<0)t.look.alias=name;
    else{delete t.look.alias;t.look.name=chosen;}
    t.draft=null;
  }
  return true;
}

// Use one continuous turn and crop in the 3D view and the live map. Dragging
// tracks the finger, even if it interrupts a turn started with the arrows.
export function preview(){
  let angle=0,zoom=0;
  const ease=u=>u*u*(3-2*u);
  return {
    get angle(){return angle;},
    drag(value){angle=value;},
    reset(t){angle=t.angle;zoom=Number(t.detail);},
    frame(t,dt,reduced){
      const delta=Math.atan2(Math.sin(t.angle-angle),Math.cos(t.angle-angle));
      const step=Math.min(.06,dt);
      angle=reduced||Math.abs(delta)<.002?t.angle:follow(angle,angle+delta,step,14);
      zoom=reduced?Number(t.detail):Math.max(0,Math.min(1,zoom+(t.detail?1:-1)*step/.38));
      return {angle,detail:t.detail,detailMix:ease(zoom)};
    }
  };
}
