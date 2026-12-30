import { advanceFit } from './refit.js';
import { mouth } from './mouth.js';
import { follow } from '../../../kit/feel.js';
import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { sat, lerp, TAU } from './forms.js';
import { offer } from './feeding.js';
import { delivery } from './articulation.js';
import { motion } from './rig.js';
import { arms, grip, legs, reach } from './ik.js';
import { occupation } from './chores.js';
import { frameStep, stridePhase } from './gait.js';
import { mountCycle } from './equitation.js';
import { weathering } from './weathering.js';
import { stance, riderStance, stepRate, restFeet, seatPlane } from './footing.js';
import { beginTransition, finishTransition, braceKnees, drape } from './transitions.js';
import { contactTime, pole, stroke } from './swing.js';
import { fingers } from './hands.js';
import { brace } from './helm.js';
import { packPose } from './packs.js';
import { hand, hasBlade, poleAngle, poleLoop, pommelZ, slingFor } from './gear.js';
import { wearsApron } from './tailoring.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi,x));
const ease = t => sat(t) ** 2 * (3-2*sat(t));
const curve = (t, rise, fall) => ease(t/rise) * ease((1-t)/(1-fall));
const aliases = { doze:'sit', dodge:'roll', harvest:'work', chop:'work', mine:'work', dead:'fall', attack:'strike', crouch:'kneel' };
const beats = { strike:.71, bow:1.14, work:1.12, hit:.44, fall:1.04, parry:.44, roll:.72, gather:1.33 };
const quiet = new Set(['sit','doze','sleep','swim','climb','carry','fish','feed','gather','kneel','talk','ride','roll','helm','deck']);
const twoHands = new Set(['pick','hammer','maul']);
const offset=new THREE.Euler(0,0,0,'YXZ');
const torso=new THREE.Quaternion();

function iris(b,p,x,y){
  b.eyes.position.x=x;
  b.eyes.position.y=y;
  // Follow the slope of the two corneas. A translation alone pushed
  // the far iris below the sclera on a narrow face.
  b.eyes.rotation.y=.304*x/(.034*p.eyes);
}

// A passer-by gets one glance. The eyes lead the neck and shoulders,
// then the worker returns to the job even if the visitor stays put.
function attend(a,state,dt,act){
  const {p,b}=a,angle=state.bearing,d=state.distance;
  if(state.snap)a.attention=null;
  const g=a.attention??={elapsed:0,head:0,chest:0,eyes:0,pitch:0,focus:0};
  const seated=act==='sit',talk=state.dialogue;
  const awake=state.action!=='doze'&&(seated||act==='idle'||act==='talk');
  const visible=awake&&d<6.5&&Math.abs(angle)<Math.PI/2;
  g.elapsed=visible?g.elapsed+Math.max(0,dt):0;
  const hold=talk?1:1-ease((g.elapsed-1.51-.35*Math.sin(p.timing))/.83);
  const weight=visible&&!state.reduced?hold*ease((6.5-d)/3)*ease((Math.PI/2-Math.abs(angle))/.55)*ease((d-.25)/.71):0;
  const turn=clamp(angle,-.95,.95)*weight;
  const step=Math.max(0,dt);
  g.eyes=follow(g.eyes,turn,step,17);
  const head=follow(g.head,turn*(talk?.63:seated?.41:.48),step,6.4);
  g.head+=clamp(head-g.head,-2.4*step,2.4*step);
  g.chest=follow(g.chest,turn*(seated?.10:talk?.26:.17),step,3.9);
  g.pitch=follow(g.pitch,seated&&!talk?weight*Math.min(.35,.164+.39/d):0,step,5.9);
  g.yaw=g.chest+g.head;
  b.chest.rotation.y+=g.chest;
  b.head.rotation.y+=g.head;
  b.head.rotation.x-=g.pitch;
  if(!talk&&awake){
    const x=lerp(b.eyes.position.x,.00135*Math.tanh(3*(g.eyes-g.yaw)),Math.min(1,Math.abs(g.eyes)*2));
    iris(b,p,x,b.eyes.position.y+.00138*g.pitch);
  }
  g.focus=follow(g.focus,weight,step,5.1);
}

const sightline=new THREE.Vector3(),eyeCentre=new THREE.Vector3(0,.107,.094);
// Only the active speaker needs this solve. The actual camera can move
// to either shoulder to clear a wall after the speaker has been posed.
export function faceListener(group,point){
  const a=motion(group),v=a?.voice;
  if(!v)return;
  const {b,p}=a,head=b.head;
  head.rotation.x=v.pitch;
  head.rotation.y=v.yaw;
  // Aim from the centre of the resting eye. Closing the lids also tucks
  // the cornea under the skin and must not move the listener's position.
  const local=head.worldToLocal(sightline.copy(point)).sub(eyeCentre);
  const yaw=Math.atan2(local.x,local.z),pitch=Math.atan2(local.y,Math.hypot(local.x,local.z));
  // Let a passing speaker look away naturally as the listener falls behind.
  const follow=ease((1.63-Math.abs(yaw))/.76);
  const turn=clamp(.58*yaw,-.283,.283)*follow;
  const nod=clamp(.47*pitch,-.106,.106)*follow;
  head.rotation.y+=turn;
  head.rotation.x-=nod;
  const x=v.x+.012*(yaw-turn)*follow,y=v.y+.011*(pitch-nod)*follow;
  const limit=Math.max(1,Math.hypot(x/.00157,y/.00097));
  iris(b,p,x/limit,y/limit);
}

// A stance interval moves the ankle backwards at ground speed. During
// recovery the foot clears the ground and returns ahead.
// Solve the hip and knee from the ankle, then counter-rotate the sole.
function stride(b,s,t,move,run,span,y,duty) {
  const contact=t<duty;
  const swing = contact ? 0 : (t-duty)/(1-duty);
  const step = contact ? t/duty : 1-ease(swing);
  const up = .081 + Math.sin(swing*Math.PI)*(.154+.205*run)*move;
  const z = (.5-step)*span - .022;
  const down = y-up, reach = Math.sqrt(z*z+down*down);
  const spread = Math.acos(clamp(reach/.858,.04,1));
  const thigh = -Math.atan2(z,down) - spread+.048;
  const knee = Math.max(0,spread*2-.155);
  const toe = contact ? Math.max(0,step-.77)*move : .72*move*Math.sin(swing*TAU);
  legs(b,s,thigh,knee,toe-thigh-knee,.038+.034*move,.04);
}

const pommel=new THREE.Vector3();
const hipX=p=>.243*p.build+(p.variant==='sabre'?.073:.061);
const beltAngle=2.759;
const carryAngle=p=>p.variant==='longsword'?.662:.736;

function onBack(b,item,joint=b.cloak) {
  for(;joint!==b.root;joint=joint.parent){
    item.position.applyQuaternion(joint.quaternion).add(joint.position);
    item.quaternion.premultiply(joint.quaternion);
  }
}

function outfit(b,p,state,act,move,phase,ride,stroke,t,steady,gesture,seatedWeight) {
  const scabbard=hasBlade(p),width=p.build*p.figure.waist;
  const depth=wearsApron(p)?.19:.166;
  // The two pouches hang on separate belt loops. Lift each one as its
  // thigh comes forward, including climbing, sitting and riding poses.
  for(const s of [-1,1]){
    const hip=b['hip'+s],bag=b['pouch'+s];
    const lift=Math.min(1.25,Math.max(0,-hip.rotation.x));
    bag.scale.setScalar(.864);
    bag.position.set(s*(.132+.051*(width-1)+.003*lift)-(s===1&&scabbard?.011:0),
      .059+.079*lift,depth+.033*lift);
    bag.rotation.set(-.162-.899*lift,s*(.467+.131*lift),s*(.062+.012*lift));
  }
  const bow=p.weapon==='bow', staff=pole.has(p.weapon);
  const working=act==='strike'||act==='work'||act==='bow'||act==='block'||act==='parry';
  const prone=act==='fall'||act==='sleep';
  const mallet=act==='work'&&p.weapon!=='axe'&&!twoHands.has(p.weapon);
  const rolling=act==='roll';
  const civilian=!!state.task&&p.role!=='shepherd';
  const ready=bow&&state.aiming&&(act==='idle'||act==='walk'||act==='ride'||act==='run');
  const casting=act==='strike'&&state.brand&&b.brand;
  const draw=seatedWeight<.22&&!casting&&!mallet&&!prone&&!rolling&&!civilian&&(working || ready || (state.drawn ?? !quiet.has(act)));
  if(b.brand){
    b.brand.scale.setScalar(casting&&phase<.5?1:0);
    if(casting){
      grip(b,b.brand,-1);
      b.brand.rotation.set(stroke[3],stroke[4],stroke[5]);
    }
  }
  b.tool.scale.setScalar(mallet?1:0);
  if(mallet){
    grip(b,b.tool,-1);
    b.tool.rotation.set(stroke[3],stroke[4],stroke[5]);
  }
  const arm=bow?1:-1, item=b.weapon;
  const seated=ride || act==='sit'||act==='sleep';
  const sheath=b.sheath;
  // During a rise the pelvis is still near the ground. The scabbard stays
  // nearly level until it can hang without driving its tip through the floor.
  const crouch=sat((.838-b.root.position.y)/.665);
  if(scabbard){
    const tucked=seated||act==='kneel'||act==='gather'?1:crouch;
    sheath.position.set(hipX(p)+.136*tucked,.063,.036-.176*tucked);
    sheath.rotation.set(lerp(carryAngle(p),.139,tucked),beltAngle+.113*tucked,-.162);
    // The swimmer's rolling shoulders carry the rim past the scabbard.
    if(act==='swim')sheath.rotation.y=2.63;
    if(prone){
      sheath.position.set(.36,.117,-.119);
      sheath.rotation.set(Math.PI/2,Math.PI/2,.017);
    }
    if(ride){
      sheath.position.set(.427,.079,-.216);
      sheath.rotation.set(.618,2.923,-.111);
    }
  }
  if (draw) {
    grip(b,item,arm);
    if ((act==='strike'||act==='work')&&!bow) {
      item.rotation.set(stroke[3]-(ride?.096:0),stroke[4]-(ride?.099:0),stroke[5]);
    } else if (bow && (act==='bow'||ready)) {
      item.rotation.set(0,0,0);
    } else if (staff) {
      item.rotation.set(.131+.272*move,-.16,.104);
    } else if (bow) {
      item.rotation.set(.48,.31,-.35);
    } else if (!working) {
      item.rotation.set(.53-.31*move,-.46-.18*move,.18);
    }
  } else if (scabbard) {
    item.position.copy(sheath.position);
    item.quaternion.copy(sheath.quaternion);
  } else if(staff&&!p.shield&&!prone&&!rolling){
    // A staff on the back travels with the outside of the cloak.
    // Slide it through the sling as the bearer sits or crouches.
    item.position.fromArray(poleLoop(p));
    item.rotation.set(p.cape?(seated?.282:.13):.303*move,0,-poleAngle);
    item.translateY(-.185+.281*crouch+(ride?.144:0));
    onBack(b,item,p.cape?b.cloak:b.chest);
  } else if (staff || bow || twoHands.has(p.weapon)) {
    item.position.set(-.124,.269+(p.variant==='longbow'?.482:.364)*crouch,p.cape?-.331:-.236);
    if(ride&&(staff||bow))item.position.y+=.166;
    if (staff||bow) item.rotation.set(-.029,0,-.493);
    else item.rotation.set(2.61,0,-.4);
    if(prone){
      item.position.set(staff?-.728:-.538,.036,staff?-.145:.015);
      item.rotation.set(.01,staff?1.543:0,.018);
    }
  } else if(prone&&p.weapon==='axe'){
    item.position.set(-.727,-.061,-.151);
    item.rotation.set(-Math.PI/2,0,Math.PI/2);
  } else {
    item.position.set(.224*p.build,.041+.083*crouch,.095);
    item.rotation.set(lerp(.71,.037,Math.max(crouch,seated?1:0)),2.966,-.17);
    if (ride) { item.position.set(.449,-.128,-.121); item.rotation.set(.27,3.024,0); }
  }
  if(rolling) {
    // Swing the empty sheath across the hips under the cloak. Keep the
    // weapon level as the shoulders turn and the hands tuck to either side.
    if(scabbard){
      const tuck=curve(phase,.22,.80);
      sheath.position.set(.313,-.204+.145*tuck,-.249+.049*tuck);
      sheath.rotation.set(-.155,-1.562,-.014);
    }
    if(p.weapon!=='none'){
      reach(b,arm,arm*.502,.076,.16,-.538*arm,-1,-.56);
      grip(b,item,arm);
      offset.set(staff||bow?1.502:-.065,-.032,0);
      item.quaternion.setFromEuler(offset).premultiply(torso.copy(b.root.quaternion).invert());
    }
  }
  b.nock.position.z=-.212;
  const pull=act==='bow'?ease(phase/.518)*(1-ease((phase-.73)/.046)):0;
  b.nock.position.z-=pull*.405;
  if(bow){
    const release=act==='bow'?Math.max(0,phase-.73):0;
    const tension=.158*pull-.042*Math.sin(release*96)*Math.exp(-16*release);
    b['limb1'].rotation.x=-tension;
    b['limb-1'].rotation.x=tension;
    b.quiver.position.set(prone?-.451:-.188,rolling?.034:.100,prone?-.037:p.cape?-.326:-.202);
    b.quiver.rotation.set(rolling?.15:0,prone?.31:-.11,0);
  }
  b.arrow.scale.setScalar(ready||act==='bow'&&phase<.73 ? 1 : 0);
  if(p.shield && !bow) {
    const shield=b.shield;
    if (act==='block'||act==='parry') {
      grip(b,shield,1);
      shield.rotation.set(.021,-1.37,-.050);
    } else if (draw&&act!=='work') {
      grip(b,shield,1);
      shield.rotation.set(.1,-.22,.04);
    } else if(prone) {
      shield.position.set(.821,-.546,-.161);
      shield.rotation.set(.01,-Math.PI/2,0);
    } else if(rolling){
      reach(b,1,.47,-.151,.136,.042,-1,-.51);
      grip(b,shield,1);
      shield.rotation.set(-.296,.015,-.217);
    } else {
      // Keep the shield against the upper back, over the wool. It leans
      // with the torso even when the wearer swims, kneels or carries a sack.
      const lift=p.cape?(seated?1:move*.16):ride?.47:0;
      const hair=p.hat!=='helm'&&(p.style==='braid'||p.style==='long');
      const back=p.cape||hair||ride||act==='swim'?.084+.027*move:.011+.051*move;
      shield.position.set(-.011,-.514+.073*lift,-back-.044*lift);
      shield.rotation.set(.026,Math.PI/2,.147+.014*lift);
      onBack(b,shield);
      const sling=!draw&&slingFor(p.weapon);
      if(sling){
        // Slide a pole up through both loops when the bearer crouches.
        // Hang the axe with the blade facing away from the shield boss.
        const along=staff?.264*crouch-.018:-.261;
        item.position.set(sling.x,sling.y+sling.up*along,sling.z+sling.side*along);
        item.position.applyQuaternion(shield.quaternion).add(shield.position);
        if(staff)item.rotation.set(sling.tilt,0,0);
        else item.rotation.set(sling.tilt-Math.PI/2,0,Math.PI);
        if(p.weapon==='rod')item.rotateY(Math.PI);
        item.quaternion.premultiply(shield.quaternion);
      }
    }
  }
  b.cargo.scale.setScalar(act==='carry' ? 1 : 0);
  b.line.scale.setScalar(act==='fish' ? 1 : 0);
  if(act==='fish') {
    grip(b,b.line,-1);
    const cast=phase<.163?Math.sin(phase*Math.PI/.163):0;
    const pull=state.nibble?.157*Math.sin((state.time||0)*12.34):0;
    b.line.rotation.set(-.205+.036*Math.cos((state.time||0)*3.2)-.868*cast+pull,-.05,0);
  }
  const held=draw||rolling;
  const main=casting&&phase<.5?b.brand:mallet?b.tool:held&&!bow&&p.weapon!=='none'?item:null;
  const off=held&&bow?item:held&&p.shield&&act!=='work'?b.shield:
    act==='work'||act==='strike'&&twoHands.has(p.weapon)?main:null;
  fingers(b,-1,state,act,t,phase,b['job-1'].scale.x?b['job-1']:act==='fish'?b.line:main,staff&&main===item,false,gesture);
  fingers(b,1,state,act,t,phase,b.job1.scale.x?b.job1:off,bow,steady,gesture);
}

// Share the nod and folded arms. The wagon bench and the ground need
// different seats, foot positions and hand grips.
function doze(b,breath,sway){
  b.spine.rotation.x=.304+.014*breath;
  b.chest.rotation.x=.126+.018*breath;
  b.head.rotation.set(.411+.03*breath,.095,.14+.021*sway);
  for(const s of [-1,1]){
    reach(b,s,.153*s,.275,.397,s,-.72,-.17);
    b['hand'+s].rotation.y=-1.28*s;
  }
}

export function pose(a,state) {
  const {p,b}=a;
  if(a.refit)advanceFit(a,state);
  const fresh=state.snap||state.dialogue&&a.frame==null,time=state.time||0,dt=frameStep(a,state);
  const act=state.block&&p.role==='captain'&&state.action!=='fall'?'block':aliases[state.action]||state.action||'idle';
  const dozing=state.action==='doze'&&act==='sit';
  const quietTalk=state.dialogue&&state.reduced&&(act==='talk'||act==='sit'&&!state.driving);
  // Ink portraits cache this idle pose. Face forward with both eyes open.
  const quietIdle=state.reduced&&act==='idle';
  beginTransition(a,act,state,fresh||quietTalk?-1:dt);
  const speed=Math.abs(state.speed??(act==='run'?5.1:act==='walk'?1.85:0));
  const move=sat(speed/1.1), run=sat((speed-2.2)/2.5);
  const ride=act==='ride'||state.mounted===true;
  const cycle=ride?mountCycle(a,state,speed,dt):null;
  a.onReins=ride&&!state.drawn&&!state.aiming&&(act==='ride'||act==='walk'||act==='run'||act==='idle');
  // Changing likeness must not move the blink, breath or supporting leg.
  const timing=state.fitting?0:p.timing;
  const t=quietIdle?0:quietTalk?1.231+p.timing*.062:time+timing;
  const breath=Math.sin(t*(dozing?1.33:2.38)), sway=Math.sin(t*1.28);
  const hz=(.70+.37*Math.min(2.45,speed)+.115*Math.max(speed-2.45,0))*stepRate(a,state,act);
  if (a.last !== act) { a.started=time; a.last=act; }
  stridePhase(a,time,dt,hz,move);
  const duration=beats[act]||1.1;
  let phase=sat(state.phase??(act==='fall' ? (time-a.started)/duration : (time/duration)%1));
  if(act==='strike')phase=contactTime(phase,state.contactPhase??.40);
  if(act==='bow')phase=contactTime(phase,state.contactPhase??.68,.73);
  const u=state.stride??cycle?.phase??a.gait, swing=Math.cos(TAU*u)*move;
  const duty=.61-.26*run;
  // A captain gives ground facing the challenger. A grounded foot
  // travels forward relative to the pelvis throughout that guard.
  const backpedal=p.role==='captain'&&act==='block';
  const span=Math.min(.79+.15*run,speed*duty/hz)*move*(backpedal?-1:1);
  const bounce=Math.cos(TAU*2*(u-.04));
  const root=b.root;
  root.position.set(.017*swing+.006*sway*(1-move),.932-(.055+.027*bounce)*move+.003*breath,0);
  root.rotation.set(.038*move,.135*swing,0);
  b.spine.rotation.set(.012+.097*move+.085*run,-.15*swing,.016*swing+.008*sway);
  b.chest.rotation.set(-.023+.016*breath,-.20*swing,.018*swing);
  b.neck.rotation.set(-.017-.10*move,.018*sway,.004*breath);
  b.head.rotation.set(.020+.022*sway-.10*run,.070*Math.sin(t*.70)*(1-move)+.134*swing,.025*Math.sin(t*.92));
  const speaking=state.dialogue&&(act==='talk'||act==='walk'||act==='sit'&&!dozing)?delivery(a,state):null;
  if(!speaking&&a.voice){
    a.voice=null;
    b.smile.rotation.z=0;
  }
  const speak=act==='talk'||!!speaking,strain=act==='strike'||act==='hit'||act==='block'||act==='work';
  // Keep an ambient rhythm for street conversations without a written line.
  const voiced=speaking?.phrase;
  const gesture=voiced?speaking.gesture:null;
  const ask=speaking?.ask||0;
  const cadence=!speak||speaking&&state.reduced?0:voiced?speaking.accent:
    sat(.616+.495*Math.sin(t*3.31)+.388*Math.cos(t*1.48));
  const word=voiced?speaking.open:cadence?(1+Math.sin(t*21.47))*.5*(.73+.27*Math.cos(t*7.8))*cadence:0;
  const concerned=speak&&state.mood==='concern';
  const familiar=state.tie==='friend'||state.tie==='courting'||state.tie==='married';
  const personal=!state.mood||state.mood==='personal';
  const warm=state.mood==='welcome'||personal&&familiar;
  const listening=speak&&state.tie!=='parted';
  const oda=p.identity==='oda'&&p.role!=='hero';
  const smile=concerned?-.00342:strain||state.tie==='parted'?-.0036:warm?.00427*(p.likeness.lips?.warm??1):
    listening&&personal&&p.role!=='king'&&state.tie!=='declined'?.0014+.0018*sat(.54+.68*sway):0;
  const round=voiced?Math.max(0,speaking.lip):speak?cadence*ease(.42+.61*Math.sin(t*11.42+.61)):0;
  const spread=voiced?Math.max(0,-speaking.lip):word;
  const accent=speaking?.accent||0;
  mouth(b,speaking,smile,word,round,spread,accent,breath,warm,concerned,strain,p.profile,oda);
  const shepherd=oda&&!!voiced;
  const gestureWeight=gesture??0;
  if(shepherd){
    // One corner follows the cheek as she acknowledges the listener.
    b.smile.rotation.z-=(.022*gestureWeight+.024*ask+(warm?.033:0))*(1-round);
  }
  // The upper lid falls more quickly than it lifts. A second, shallower
  // blink occasionally follows while listening.
  const beat=t%4.79-.18;
  const blink=dozing||act==='sleep'?1:quietIdle?0:speaking?speaking.blink:Math.max(1-ease(Math.abs(beat)/(beat<0?.078:.124)),
    timing>4&&!state.reduced?.74*(1-ease(Math.abs(beat-.309)/.073)):0);
  const lidTravel=p.eyeHeight*(p.profile?.forehead??1)+.00007;
  const squint=strain?.00147:warm?.00143*(.751+.249*accent):concerned?-.00012:0;
  const lift=squint+.00051*spread-.00052*word+.00046*accent+
    (shepherd?.0008*speaking.nod+.00068*spread+(warm?.00046:0):0);
  b.cheek.position.y=.08+lift+.00129*blink;
  b.cheek.position.z=.092+.546*lift-.00038*round;
  b.cheek.rotation.z=speaking?.side*accent*.0089||0;
  const lid=.348*squint+(listening?.00014:0)+(speaking?(warm?.00021:-.00042)*accent-.42*speaking.y:0);
  const settle=shepherd?.00104*(1-ask)+.00041*speaking.nod:0;
  b.lids.position.y=.111-lidTravel*blink-(strain?.0012:0)-(lid+settle)*(1-blink);
  b.lids.position.z=.095+.00131*blink;
  // Occlude a round pupil as the upper lid falls and the lower one
  // rises. Only tuck the cornea away once the lids nearly meet.
  const covered=ease((blink-.814)/.173);
  b.socket.scale.y=1-.97*covered;
  b.socket.position.y=eyeCentre.y-covered*.321*lidTravel;
  b.socket.position.z=eyeCentre.z-.0056*covered*covered;
  if(speaking)iris(b,p,speaking.x,speaking.y);
  else{
    const glance=Math.sin(t*1.436)+.36*Math.sin(t*3.32);
    const x=speak?-.00048+.00092*ease((glance-.73)*5):.00159*Math.tanh(5.94*glance);
    iris(b,p,x,.00026*Math.sin(t*2.168));
  }
  for(const s of [-1,1]){
    const brow=b['brow'+s];
    const emphasis=voiced?accent*(.00211+.00164*s*speaking.side)-.00051*blink+
      ask*(.00287+.00171*s*speaking.side):
      speak?cadence*(.00216+.00135*s*Math.sin(t*2.42))+.00167*word:0;
    brow.position.y=.125+(strain?-.0032:emphasis)+s*.000879*sway+(concerned?.00081:warm?.00031:0);
    if(shepherd)brow.position.y-=(.00158+.00049*s)*(1-ask)+.001*speaking.nod;
    const lift=voiced?accent:word;
    brow.rotation.z=s*(strain?.23:concerned?-.164-.054*lift:speak?-.061*lift:0);
  }
  b.braid.rotation.set(.23*move,.075*swing,.165*swing);
  for(const s of [-1,1]) {
    stride(b,s,(u+(s===1?.5:0))%1,move,run,span,root.position.y,duty);
    arms(b,s,-s*swing*(.51+.30*run)+.079+.020*breath,-.24-.68*run,
      .124+.038*move+.156*run*(1-swing*swing)+.17*Math.max(p.build-1,0),-s*.048,.034);
  }

  const free=!ride&&!move&&!state.sailing&&!state.drawn;
  const lead=!state.fitting&&p.phaseOffset>Math.PI?1:-1;
  if(free&&act==='idle'){
    root.position.x+=lead*.033;
    root.position.y=.922+.00137*breath;
    root.rotation.z=.017*lead;
    root.rotation.y=-.101*lead;
    b.spine.rotation.z-=.072*lead;
    b.spine.rotation.y+=.062*lead;
    b.chest.rotation.z+=.032*lead;
    b.chest.rotation.y+=.133*lead;
    b.head.rotation.y-=.053*lead;
    b.head.rotation.z+=.027*lead;
    for(const s of [-1,1]){
      const support=s===lead;
      const wide=(.242-p.figure.shoulder)*.74+(p.female?.031:0);
      arms(b,s,(support?.163:.098)+.018*breath,support?-.371:-.278,
        .153+wide+.241*Math.max(0,p.figure.arm-.9),-s*.116,support?.094:.063,support?.091:.081);
    }
  }

  if(ride) {
    const gallop=cycle.gallop;
    const surge=state.reduced?0:cycle.move*lerp(.036*bounce,.105*Math.sin(u*TAU-.794),gallop);
    root.position.set(0,(1.494+cycle.y)/p.height+.064,-.11);
    root.rotation.set(.067*move-.23*surge,.033*swing,0);
    b.spine.rotation.set(.084+.159*gallop+surge,0,0);
    b.chest.rotation.set(-.038+.020*breath-.37*surge,0,.021*swing);
    b.head.rotation.x-=.479*surge+.031*gallop;
    for(const s of [-1,1]) {
      legs(b,s,-.494,.818,-.29,.739,.69);
      if(a.onReins)reach(b,s,s*.116,.193+surge*.15,.435+.066*gallop+surge*.416,s*.73,-1,-.36);
      else arms(b,s,-.47,-1.04,.13,-s*.33,.25,.21);
    }
  }
  else if((state.drawn??true)&&(act==='walk'||act==='idle'||act==='run')){
    if(pole.has(p.weapon)){
      const y=(p.weapon==='staff'?-.029:.038)+.094*move+.028*Math.max(0,swing);
      reach(b,-1,-.363-.032*run,y,.263+.105*swing,-.397,-.767,-.618);
    }else if(p.weapon==='bow'){
      reach(b,1,.373,.136+.043*swing,.282-.116*swing,1,-.72,-.31);
    }
  }
  if (act==='strike'||act==='work') {
    const work=act==='work', heavy=twoHands.has(p.weapon)||work;
    const casting=!!(state.brand&&b.brand&&!work);
    const returning=!!state.returning&&!work;
    const f=a.stroke;
    stroke(f,p.weapon,state.combo,phase,work,returning,casting);
    let x=f[0]-(ride?.228:0),y=f[1]+(ride?.112:0),z=f[2]-(ride?.067:0);
    if(casting){
      // Correct for the thrower's height and breathing at release.
      const toward=curve(phase,.5,.5),scale=1/p.height-1;
      x+=toward*(-.2*scale-root.position.x);
      y+=toward*(1.64*scale-.003*breath);
      z+=toward*.53*scale;
    }
    const turn=f[6],lean=f[7],drive=f[8],dip=f[9];
    if(!ride){
      root.position.z=drive;
      root.position.y-=dip;
      root.rotation.set(0,.092*swing,0);
      if(move<.15)for(const s of [-1,1]){
        const reach=s<0?drive*1.68:-.042;
        const h=root.position.y-.081, d=reach-drive-.022;
        const spread=Math.acos(clamp(Math.hypot(h,d)/.854,.04,1));
        const thigh=-Math.atan2(d,h)-spread+.047, knee=Math.max(0,2*spread-.155);
        legs(b,s,thigh,knee,-thigh-knee,.117,.046);
      }
    }
    b.spine.rotation.set(lean*.68,turn*.46,-turn*.05);
    b.chest.rotation.set(lean*.32,turn*.54,turn*.031);
    b.head.rotation.set(-lean*.57,-turn*.74,turn*.039);
    if(casting)reach(b,-1,x,y,z,-1,.125,-.64);
    else if(!work&&pole.has(p.weapon)){
      // Raise the elbow over the shaft. Give the shepherd's longer heel
      // a little more room to pass the cape during recovery.
      reach(b,-1,x-(p.weapon==='staff'?.046:0),y,z,-1,.54,-.215);
    }else reach(b,-1,x,y,z,-1,-.69,-.215);
    // Pronate into the far side of a cut. Otherwise the blade crosses
    // the back of the hand during follow-through or the return wind-up.
    if(!casting&&!heavy&&!pole.has(p.weapon)){
      const reverse=returning||state.combo===2;
      const lateral=reverse||p.weapon!=='axe'&&p.weapon!=='dagger'&&state.combo!==3;
      if(lateral){
        const turnOver=reverse?ease(phase/.169)*(1-ease((phase-.28)/.17)):
          ease((phase-.503)/.171)*(1-ease((phase-.775)/.158));
        b['elbow-1'].rotateY(1.66*turnOver);
      }
    }
    if(casting){
      const sight=curve(phase,.218,.284)*(1-ease((phase-.287)/.237));
      reach(b,1,.36-.25*sight,.114+.45*sight,.187+.425*sight-.158*turn,1,-.72,.086);
      b.head.rotation.x-=.16*sight;
    }else if (heavy) {
      const along=.181*Math.cos(f[3]);
      reach(b,1,x+along*Math.sin(f[4]),y-.181*Math.sin(f[3]),z+along*Math.cos(f[4]),1,-.72,.056);
    } else {
      const lift=.153+.07*Math.cos(phase*TAU)-(returning?.14*(1-ease(phase/.23)):0);
      reach(b,1,.421,lift,.15-.16*turn,1,-.41,-.12);
    }
  } else if(act==='bow'||(state.aiming&&p.weapon==='bow'&&(act==='idle'||act==='walk'||act==='run'||act==='ride'))) {
    const pull=act==='bow'?curve(phase,.518,.73):0;
    b.spine.rotation.set(0,-.43,0);
    b.chest.rotation.set(0,-.63,0);
    b.neck.rotation.y=.35;
    b.head.rotation.set(.042,.69,.039);
    const z=.509+.244*pull;
    reach(b,1,.04,.511,z,1,-.5,0);
    reach(b,-1,.006,.587,z-.212-.405*pull,-1,.041,-.78);
  } else if(act==='block'||act==='parry') {
    const push=act==='parry'?curve(phase,.34,.51):0;
    root.position.y-=.074*(1-push);
    b.spine.rotation.set(.162-.26*push,-.23,.073);
    b.chest.rotation.set(.055,-.19+.55*push,0);
    b.head.rotation.set(-.105,.32-.42*push,0);
    reach(b,1,.096,.213,.422+.068*push,1,-1,-.2);
    arms(b,-1,-.15-1.42*push,-1.27+.71*push,.44,.27,.24);
  } else if(act==='roll') {
    const tuck=curve(phase,.22,.80);
    root.rotation.set(ease(phase)*TAU,0,.41*tuck);
    // Let the feet lift before dropping the hips. The crown of the head
    // passes closest to the ground before the middle of the roll.
    const crest=p.hat==='helm'&&p.role==='captain';
    const high=p.hat==='crown'||p.hat==='hat'||p.hat==='kerchief'||p.style==='bun';
    const rise=crest?.309:high?.214:.16;
    root.position.y=.933-tuck*(.132+.22*tuck)+.101*Math.sin(phase*Math.PI);
    root.position.y+=rise*Math.exp(-((phase-.39)**2)/.0075);
    b.spine.rotation.set(.64*tuck,0,0);
    b.chest.rotation.set(.40*tuck,0,0);
    b.head.rotation.x=.45*tuck;
    for(const s of [-1,1]) {
      legs(b,s,-2.04*tuck,2.17*tuck,-.21*tuck,.16);
      arms(b,s,-1.11*tuck,-1.43*tuck,.14);
    }
  } else if (act==='hit') {
    const kick=curve(phase,.24,.37);
    b.chest.rotation.x-=.36*kick;
    b.head.rotation.x-=.29*kick;
    b.spine.rotation.y+=.38*kick;
    root.position.y-=.13*kick;
  } else if(act==='fall'||act==='sleep') {
    const down=act==='sleep'?1:ease(phase/.80);
    root.position.set(0,lerp(.923,.207,down),-.19*down);
    root.rotation.set(-1.58*down,0,.08*down);
    b.chest.rotation.set(-.004*down,0,0);
    b.spine.rotation.set(-.008*down,0,0);
    b.head.rotation.set(.018,.70*down,-.05);
    for(const s of [-1,1]) {
      arms(b,s,.093*down,-.24,.17+down*(s===1?.85:.34));
      legs(b,s,-.12*down,.19*down,-.11,.17*down);
    }
  } else if (act==='sit'&&state.driving) {
    const rocking=Math.sin(t*4.4)*.014;
    root.position.y=.144;
    root.rotation.set(.024+rocking,.02*Math.sin(t),0);
    b.spine.rotation.set(.075,0,0);
    b.chest.rotation.set(.021+rocking,.046*Math.sin(t*.7),0);
    b.head.rotation.set(.051+.024*accent,speaking?-.18+.024*(speaking.turn||0):.194*Math.sin(t*.618),-.034*sway);
    for(const s of [-1,1]){
      legs(b,s,-1.526,1.382,.024,.18);
      if(state.checking&&s===1){
        b.spine.rotation.y=.49;
        b.head.rotation.set(.398,.83,.03);
        reach(b,s,.38,.064,-.118+.09*breath,1,-.7,.27);
      }else reach(b,s,s*.168,.214+s*rocking,.376+.047*breath,s,-.576,-.166);
    }
    if(dozing)doze(b,breath,sway);
  } else if (act==='sit'||act==='kneel'||act==='gather') {
    const sit=act==='sit', pick=act==='gather'?curve(phase,.28,.62):0;
    root.position.y=sit?(p.female?.194:.169):.522-pick*.015;
    const grounded=sit&&!state.sailing&&!state.fixedSeat;
    if(grounded){
      const slope=seatPlane(a,state)?.front??0;
      root.position.set(0,root.position.y-.30*slope,-.30);
    }
    const pack=pick>0&&state.task==='mend';
    b.spine.rotation.set(.061+(pack?.97:.50)*pick,0,pack?.21*pick:0);
    b.chest.rotation.set(.023+(pack?.36:.31)*pick,0,0);
    b.head.rotation.set(.084+.22*pick,.089*sway,0);
    for(const s of [-1,1]) {
      if(sit) legs(b,s,-1.94,.84,-.12,.33);
      else if(s===1) legs(b,s,-1.48,1.62,-.125,.28);
      else legs(b,s,.104,1.697,.844,.12);
      if(pack&&s===-1)reach(b,s,-.287,-.384,.418,-.73,-.13,-.18);
      else if(pack)reach(b,s,.271,.062,.421,1,-.25,-.11);
      else if(pick>0&&s===-1)reach(b,s,-.212,.017-.404*pick,.173+.414*pick,-.73,-.13,-.18);
      else if(grounded){
        const lift=s===-1?gesture??0:0;
        reach(b,s,s*(.149+.044*lift),.303+.068*lift,.422+.046*lift,s*.51,-.69,-.29);
        b['hand'+s].rotation.set(.21,-.67*s,-.11*s);
      }else if(sit)arms(b,s,-.49,-1.14,.18,-s*.18);
      else arms(b,s,-.16-.17*pick,-.58+.35*pick,.18,-s*.18);
    }
    if(dozing)doze(b,breath,sway);
    else if(sit&&speaking){
      b.head.rotation.x=-.084+.046*speaking.nod-.015*accent-.075*ask;
      b.head.rotation.y=.029*Math.sin(t*1.189)+.028*speaking.turn;
      b.head.rotation.z=.025*Math.sin(t*2.11)+.072*speaking.side*ask;
    }else if(sit&&state.checkingLine){
      const lift=.5+.5*Math.sin(6.8*t);
      b.spine.rotation.set(.08,.061,0);
      b.chest.rotation.set(.087,.19,-.035);
      b.head.rotation.set(.443,.473,.021);
      reach(b,1,.359,.24+.024*lift,.155,.91,-.23,-.84);
    }
    else if(sit&&state.calling){
      b.head.rotation.x=-.184;
      b.head.rotation.y=.13;
      reach(b,1,.191,.51,.209,.92,-.62,.034);
      b.jaw.rotation.x+=.08+.069*breath;
    }
  } else if(act==='feed'){
    offer(b,phase);
  } else if (act==='carry') {
    b.spine.rotation.x=-.079;
    // The load sits against the pelvis. Solve the shoulders against the
    // same reference frame so the grip survives a full walking stride.
    for(const s of [-1,1])reach(b,s,s*.197,.139,.321,s*.66,-.97,-.433);
  } else if(act==='climb') {
    root.position.y=.906;
    root.rotation.set(.054,.042*swing,0);
    for (const s of [-1,1]) {
      const limb=Math.cos(time*4.9)*s;
      legs(b,s,-.69-.61*limb,1.07+.83*limb,-.38,.13);
      arms(b,s,-1.94+.75*limb,-.57,.21,s*.09);
    }
  } else if(act==='swim') {
    root.position.y=.211;
    root.rotation.set(1.19,0,.15*Math.sin(time*3));
    b.spine.rotation.x=-.20;
    b.head.rotation.x=-.73;
    for (const s of [-1,1]) {
      legs(b,s,-.052+.27*s*Math.sin(time*8),.25,.55,.10);
      arms(b,s,-1.71+.88*Math.cos(time*3.7+s*1.57),-.47,1.09+.55*Math.sin(time*3.7+s*1.57));
    }
  } else if(act==='fish') {
    const tug=state.nibble?.122*Math.sin(t*12.34):0;
    b.spine.rotation.x+=.047+tug*.472;
    arms(b,-1,-.41+tug,-1.10,.078,.15);
    arms(b,1,-.25,-1.49+tug,.16,-.63);
    b.head.rotation.x=.19+tug*.61;
  } else if(act==='helm'||act==='deck'){
    brace(b,state,act,t);
  } else if(act==='talk') {
    // Stand on one leg, turn the shoulders toward the listener, and let
    // the gaze lead the next gesture. A held object can occupy either hand.
    const side=p.role==='scribe'||p.role==='healer'||p.role==='pilot'?-1:1;
    const stress=side*(.166+.053*sway);
    root.position.x+=.026*side;
    root.rotation.y=-stress;
    root.rotation.z=.018*side;
    b.spine.rotation.set(.016+.025*breath,.292*stress,-.056*side);
    b.chest.rotation.set(-.016+.017*breath+.046*ask,.129*stress,.043*side+.024*sway);
    b.neck.rotation.z=-.011*side;
    const nod=voiced?.046*speaking.nod-.015*accent:.036*Math.sin(t*5.25)*cadence;
    b.head.rotation.x=(concerned?.081:.034)+nod+.013*sway-.075*ask;
    b.head.rotation.y=.579*stress-(state.dialogue?.092:0)+.029*Math.sin(t*1.189)+.028*(speaking?.turn||0);
    b.head.rotation.z=.025*Math.sin(t*2.11)-.052*side+.072*(speaking?.side||0)*ask;
    // The relaxed hand clears the belt. Begin a gesture outside the
    // purse, then turn the palm toward the listener above the hip.
    const emphasis=gesture??cadence;
    if(shepherd){
      // The chest comes forward on the phrase. The chin follows
      // the stress and the eyes stay with the listener.
      b.spine.rotation.x+=.033+.033*gestureWeight+.046*ask;
      b.chest.rotation.y+=.034+.126*gestureWeight;
      b.head.rotation.y-=.034+.126*gestureWeight-.074*speaking.turn;
      b.head.rotation.x-=.052+.03*gestureWeight-.066*speaking.nod+.038*ask;
      b.head.rotation.z+=.02-.092*gestureWeight;
    }
    const width=.218+.331*p.figure.shoulder;
    const arc=4*emphasis*(1-emphasis);
    const lift=concerned?.257:.314;
    reach(b,1,width,-.091+.011*breath+.068*emphasis,.09+.08*emphasis,.32,-1,-.727);
    if(shepherd){
      // Rest the free hand above the belt. Turn out the palm on a stress.
      reach(b,-1,-.069-.116*emphasis,.214+.011*breath+.097*emphasis,
        .208+.189*emphasis,-.36,-1,-.18);
      b['hand-1'].rotation.set(.079+.146*emphasis,.162-.411*emphasis,.139-.36*emphasis);
    }else{
      reach(b,-1,-width-.026*arc+.048*emphasis,-.087+.013*breath+lift*emphasis,
        .097+.044*arc+.303*emphasis,-.337,-1,-.742);
      b['hand-1'].rotation.set(.051+.23*emphasis,-.149*emphasis,-.154*emphasis);
    }
  } else if(act==='idle'&&p.role==='hero'&&!state.drawn) {
    const winded=sat((36-(state.stamina??100))/31),hurt=sat((41-(state.health??100))/31);
    const chilled=sat((34-(state.warmth??100))/29),stiff=.035*chilled*Math.sin(t*27.5);
    b.spine.rotation.x+=.158*winded+.071*hurt;
    b.chest.rotation.x+=winded*(.061+.055*Math.sin(t*5.11))+stiff;
    b.chest.rotation.z+=stiff-.038*hurt;
    b.head.rotation.x+=.061*winded+.087*hurt-stiff;
    b.jaw.rotation.x+=winded*(.054+.029*breath);
    b.head.rotation.y+=.291*Math.sin(t*.827)*sat(1.81*Math.sin(t*.656));
    if(chilled>.18||hurt>.17){
      reach(b,-1,.103,.127+.213*chilled,.186,-1,-.54,-.168);
      if(chilled>.18)reach(b,1,-.162,.224,.199,1,-.527,-.311);
    }
  }
  if(free&&act==='talk')root.position.y=.918+.00101*breath;
  const stowed=!(state.drawn??!quiet.has(act));
  const travelling=act==='walk'||act==='run'||act==='talk'||act==='idle';
  const freeHand=!ride&&!state.task&&!state.freight&&!state.sailing&&hasBlade(p);
  const steady=freeHand&&stowed&&travelling&&(act!=='idle'||(state.health??100)>41&&(state.warmth??100)>34);
  if(!stowed&&p.shield&&p.weapon!=='bow'&&(travelling||act==='gather'||act==='ride')){
    // Carry the shield ahead of the belt. Keeping the arm on its
    // ordinary stride would swing the rim through the shoulder.
    const blade=hasBlade(p)&&!ride;
    const height=ride?.083:blade?.16:-.054+.039*move;
    reach(b,1,.37,height+.018*swing,(ride?.252:blade?.23:.177)+.041*swing,blade?1:.274,-.673,-.735);
  }else if(steady){
    // The off hand steadies the pommel while the blade is sheathed.
    pommel.set(0,0,pommelZ(p)-hand[2]).applyEuler(offset.set(carryAngle(p),beltAngle,0));
    reach(b,1,hipX(p)+pommel.x+.043,.063+pommel.y+.026,.036+pommel.z+.018,.68,-.61,-1);
    b.hand1.rotation.x+=.224;
  }
  if(state.fitting&&quietIdle){
    b.head.rotation.x+=state.fitting==='body'?.157:.051;
    iris(b,p,0,state.fitting==='body'?-.00068:-.00021);
  }
  if(state.bearing!=null)attend(a,state,dt,act);
  occupation(a,state,act,t);
  if(free&&(act==='idle'||act==='talk'||act==='feed'))restFeet(a,lead);
  if(a.pack)packPose(a,state,act,t,move,swing);
  b.head.rotation.y+=clamp(state.look??0,-.86,.86);
  b.head.rotation.x+=clamp(state.pitch??0,-.52,.53);
  const hung=p.shield&&stowed&&act!=='strike'&&act!=='block'&&act!=='parry';
  const sit=act==='sit';
  const poleOnBack=p.cape&&stowed&&pole.has(p.weapon);
  drape(a,t,dt,move,swing,ride,sit,hung||poleOnBack,speed);
  if(p.cape&&hasBlade(p)){
    // The sheath holds back the loose hem when a turn leads into a step.
    // A slung shield already limits the swing of the cloth.
    if(travelling&&!ride&&!hung)b.cloak.rotation.z-=.198*Math.max(0,a.turn);
    if(act==='strike'||act==='work'||act==='block'||act==='parry'){
      // The shoulder turns above the belt. Keep the lower edge inside the scabbard.
      b.cloak.rotation.z+=.34*(b.spine.rotation.y+b.chest.rotation.y);
    }
  }
  // The bedroll props up the cloak. At a gallop the rider already leans forward.
  if(ride)b.cloak.rotation.x+=p.cape?.235-.129*cycle.gallop:.116;
  if(p.cape&&hung&&(ride||sit)){
    // The lower rim holds down the pleats as they fan over the saddle.
    b.tailL.rotation.x*=.78;
    b.tailR.rotation.x*=.78;
  }
  if(act==='fall'||act==='sleep'||act==='roll') {
    const flatten=act==='roll'?curve(phase,.21,.79):act==='sleep'?1:ease(phase/.81);
    if(act==='roll'&&hasBlade(p))b.cloak.rotation.x=Math.max(.397,b.cloak.rotation.x);
    b.cloak.rotation.x=lerp(b.cloak.rotation.x,-.143,flatten);
    b.tailL.rotation.x*=1-flatten;b.tailR.rotation.x*=1-flatten;
  }
  finishTransition(a);
  if(a.seat>0){
    restFeet(a,lead,state);
    braceKnees(b,a.seat);
  }else if(state.ground&&act!=='helm'&&act!=='deck'){
    if(ride&&act!=='fall'&&act!=='sleep')riderStance(a,state);
    else stance(a,state,act,u,move,run,duty,span,dt);
  }
  if(speaking){
    speaking.pitch=b.head.rotation.x;
    speaking.yaw=b.head.rotation.y;
  }
  const opening=Math.max(ease((b.jaw.rotation.x-.011)/.038),speaking?.bite||0,.77*(speaking?.tongue||0));
  b.teeth.scale.y=opening;
  b.teeth.position.y=.034+((p.incisor??.034)-.034)*(1-opening);
  b.teeth.position.z=.1-.00175*(1-opening)**3;
  outfit(b,p,state,act,move,phase,ride,a.stroke,t,steady,gesture,a.seat);
  if(a.tools){
    const geo=a.mesh.geometry;
    const active=b.cargo.scale.x||b.line.scale.x||b.tool.scale.x||b.job1.scale.x||b['job-1'].scale.x;
    const start=a.first+(active?0:a.tools);
    if(start!==geo.userData.nearStart){
      geo.userData.nearStart=start;
      if(geo.drawRange.start)geo.setDrawRange(start,geo.index.count-start);
    }
  }
  weathering(a,state);
}
