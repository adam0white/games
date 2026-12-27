import { Quaternion } from '../../../kitchen/vendor/r187/three.module.js';
import { SLOOP_SEATS } from '../tidewater.js';
import { arms, reach } from './ik.js';
import { deckStance } from './footing.js';

// A rigid tiller above the transom. Both the rudder mesh and the right
// hand use the same hinge and handle, even when the boat is heeling.
export const hinge=[0,1.18,-3.095],handle=[-.028,.524,1.548];
export const tillerAngle=turn=>Math.max(-1,Math.min(1,turn||0))*.183;
const restingArm=new Quaternion(),restingElbow=new Quaternion();
export function brace(b,state,act,t){
  const steering=act==='helm';
  const a=steering?tillerAngle(state.turn):0;
  const sway=state.reduced?0:Math.sin(t*1.91),heel=state.heel??0;
  const {root,spine,chest,head}=b;
  root.position.set(.764*a+.012*sway,.886,0);
  root.rotation.set(0,0,0);
  spine.rotation.set(.045,-a*.37,.096*a-.037*sway-.49*heel);
  chest.rotation.set(-.012,-.18*a,-.033*sway-.26*heel);
  head.rotation.set(-.046,.166*Math.sin(.698*t)-.63*a,.045*sway+.42*heel);
  deckStance(b);
  for(const side of [-1,1]){
    arms(b,side,.054,-.46-.053*sway,.194+side*.042*sway,-side*.17);
  }
  if(steering){
    const c=Math.cos(a),s=Math.sin(a),seat=SLOOP_SEATS[0];
    reach(b,-1,hinge[0]+c*handle[0]+s*handle[2]-seat[0]-root.position.x,
      hinge[1]+handle[1]-seat[1]-root.position.y,
      hinge[2]+c*handle[2]-s*handle[0]-seat[2],-1,-.43,-.731);
  }else if(!state.reduced&&Math.sin(t*.681)>.43){
    const a=Math.min(1,(Math.sin(t*.681)-.43)*3.17),look=a*a*(3-2*a);
    const arm=b['arm-1'].quaternion,elbow=b['elbow-1'].quaternion;
    restingArm.copy(arm);restingElbow.copy(elbow);
    reach(b,-1,-.127,.786,.219,-1,-.612,.088);
    arm.slerp(restingArm,1-look);elbow.slerp(restingElbow,1-look);
  }
}
