import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { sat, lerp, random, TAU } from './forms.js';
import { motion } from './rig.js';
import { arms, grip, legs, reach } from './ik.js';
import { occupation } from './chores.js';
import { frameStep, stridePhase } from './gait.js';
import { mountCycle } from './equitation.js';
import { weathering } from './weathering.js';
import { stance, riderStance, stepRate } from './footing.js';
import { beginTransition, finishTransition, drape } from './transitions.js';
import { contactTime, stroke } from './swing.js';
import { fingers } from './hands.js';
import { brace } from './helm.js';
import { packPose } from './packs.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi,x));
const ease = t => sat(t) ** 2 * (3-2*sat(t));
const curve = (t, rise, fall) => ease(t/rise) * ease((1-t)/(1-fall));
const aliases = { dodge:'roll', harvest:'work', chop:'work', mine:'work', dead:'fall', attack:'strike', crouch:'kneel' };
const beats = { strike:.71, bow:1.14, work:1.12, hit:.44, fall:1.04, parry:.44, roll:.72, gather:1.33 };
const quiet = new Set(['sit','sleep','swim','climb','carry','fish','gather','kneel','talk','ride','roll','helm','deck']);
const twoHands = new Set(['pick','hammer','maul']);
const pole = new Set(['staff','spear','rod']);
const offset=new THREE.Euler(0,0,0,'YXZ');
const torso=new THREE.Quaternion();

// Give each person a stable pace, blink interval and favoured side. The
// rhythm follows a successor's identity even if they inherit the same role.
function voice(p){
  const rand=random((p.identity??p.seed)+'/voice');
  return {pace:.873+.279*rand(),force:.82+.18*rand(),period:3.53+1.65*rand(),
    side:Math.sign(p.likeness?.slant)||1,phase:TAU*rand()};
}

// Dialogue is silent. Estimate the visible mouth shapes from the spelling
// once per line. Positive lip values round the corners, negative spread them.
// Keep the slower phrase accents independent of the jaw's syllable rhythm.
function phrasing(line,p,v){
  const rand=random(p.seed+'/'+line);
  const keys=[],accents=[];
  let time=0,next=0;
  function key(duration,open=0,lip=0){
    time+=duration*v.pace;
    keys.push({time,open,lip});
  }
  key(0);
  key(.096+.057*rand());
  for(const word of line.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*|\d+|[.?!,;:—–…]+/g)||[]){
    if(/^[.?!,;:—–…]/.test(word)){
      key(.09);
      key((/[.?!…]/.test(word)?.312:.151)+.064*rand());
      next=time;
      continue;
    }
    const letters=word.replace(/['’]/g,'').replace(/^y(?=[aeiou])/,'').replace(/([aeiouy][^aeiouy])e$/, '$1');
    const pace=.87+.25*rand();
    for(const unit of letters.match(/[bmp]+|[fv]+|[aeiouy]+|w|[^bmpfvaeiouyw]+/g)){
      if(/^[bmp]/.test(unit)){
        // The lips meet before the next vowel. A short hold reads even at 15 Hz.
        key(.066*pace);key(.052);
      }else if(/^[fv]/.test(unit))key(.084*pace,.119,-.48);
      else if(unit==='w')key(.086*pace,.262,.84);
      else if(/^[aeiouy0-9]/.test(unit)){
        const round=/^[ou]/.test(unit),spread=/^[eiy]/.test(unit);
        const strong=time>=next;
        const pressure=(strong?.912:.691)+.087*rand();
        const open=pressure*(round?.849:spread?.639:1);
        const lip=round?.968:spread?-.875:-.142;
        key(.112*pace,open,lip);
        if(strong){
          accents.push({time,strength:.65+.35*rand()});
          next=time+.629+.586*rand();
        }
        key((strong?.069:.043)*pace,open*.86,lip*.933);
      }else key(.066*pace,.234,-.153);
    }
    key(.059*pace,/[bmp]$/.test(letters)?0:.127);
  }
  key(.102);
  return {keys,accents};
}

// Sample absolute times so a skipped frame or a preview scrub cannot move
// a phrase boundary. No strings are processed in the frame loop.
function after(keys,time){
  let lo=0,hi=keys.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(keys[mid].time<=time)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

function delivery(a,state){
  const {p}=a,v=a.voice??=voice(p);
  const {time=0,start=0,line}=state.utterance??state;
  if(line!==v.line){
    v.line=line;
    v.phrase=typeof line==='string'?phrasing(line,p,v):null;
  }
  v.open=v.lip=v.accent=v.nod=v.blink=v.x=v.y=v.turn=0;
  if(state.reduced)return v;
  if(v.phrase){
    const {keys,accents}=v.phrase,t=time-start;
    const right=after(keys,t);
    if(right&&right<keys.length){
      const u=keys[right-1],w=keys[right],f=ease((t-u.time)/(w.time-u.time));
      v.open=v.force*lerp(u.open,w.open,f);
      v.lip=lerp(u.lip,w.lip,f);
    }
    const beat=accents[after(accents,t+.237)-1];
    if(beat){
      const d=t-beat.time;
      v.accent=beat.strength*ease((d+.237)/.194)*ease((.399-d)/.412);
      v.nod=beat.strength*ease((d+.074)/.219)*ease((.414-d)/.269);
    }
  }
  // The eyes keep their own clock across lines. Vary the fixation and
  // move the eyes first, then the head. Occasionally follow a glance
  // with a second half blink. Always open a conversation with eyes up.
  const cycle=Math.floor(time/v.period),phase=v.phase+cycle*2.39996;
  const local=time-cycle*v.period;
  const blink=local-v.period*(.563+.171*Math.sin(phase));
  const first=1-ease((Math.abs(blink)-.018)/(blink<0?.074:.127));
  const second=Math.cos(phase*1.47)>.774?.728*(1-ease(Math.abs(blink-.294)/.092)):0;
  v.blink=Math.max(first,second);
  const side=Math.cos(phase)<0?-1:1;
  const shift=local-.318-.16*Math.sin(1.317*phase);
  const fix=ease(shift/.083)*ease((.94-shift)/.106);
  const glance=blink+.212,hold=.42+.14*Math.sin(phase*1.937);
  const away=ease(glance/.087)*ease((hold-glance)/.108);
  v.turn=side*ease((glance-.077)/.18)*ease((hold+.098-glance)/.21);
  v.x=side*(.00107*away-.000345*fix);
  v.y=(state.mood==='concern'?-.000764:-.00041)*away+.000132*fix;
  return v;
}

function iris(b,p,x,y){
  b.eyes.position.x=x;
  b.eyes.position.y=y;
  // Follow the slope of the two corneas. A translation alone pushed
  // the far iris below the sclera on a narrow face.
  b.eyes.rotation.y=.304*x/(.034*p.eyes);
}

const sightline=new THREE.Vector3();
// Only the active speaker needs this solve. The actual camera can move
// to either shoulder to clear a wall after the speaker has been posed.
export function faceListener(group,point){
  const a=motion(group),v=a?.voice;
  if(!v)return;
  const {b,p}=a,head=b.head;
  head.rotation.x=v.pitch;
  head.rotation.y=v.yaw;
  const local=head.worldToLocal(sightline.copy(point)).sub(b.socket.position);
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

function outfit(b,p,state,act,move,phase,ride,stroke,t) {
  // The two pouches hang on separate belt loops. Lift each one as its
  // thigh comes forward, including climbing, sitting and riding poses.
  for(const s of [-1,1]){
    const hip=b['hip'+s],bag=b['pouch'+s];
    const lift=Math.min(1.25,Math.max(0,-hip.rotation.x));
    bag.position.set(s*(.154+.036*lift),.053+.036*lift,.183+.018*lift);
    bag.rotation.set(-.862*lift,s*(.163+.213*lift),s*lift*.071);
  }
  const bow=p.weapon==='bow', staff=pole.has(p.weapon);
  const working=act==='strike'||act==='work'||act==='bow'||act==='block'||act==='parry';
  const prone=act==='fall'||act==='sleep';
  const mallet=act==='work'&&p.weapon!=='axe'&&!twoHands.has(p.weapon);
  const rolling=act==='roll';
  const civilian=!!state.task&&p.role!=='shepherd';
  const ready=bow&&state.aiming&&(act==='idle'||act==='walk'||act==='ride'||act==='run');
  const casting=act==='strike'&&state.brand&&b.brand;
  const draw=!casting&&!mallet&&!prone&&!rolling&&!civilian&&(working || ready || (state.drawn ?? !quiet.has(act)));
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
  const scabbard=p.weapon==='sword'||p.weapon==='dagger';
  const sheath=b.sheath;
  // During a rise the pelvis is still near the ground. The scabbard stays
  // nearly level until it can hang without driving its tip through the floor.
  const crouch=sat((.838-b.root.position.y)/.665);
  if(scabbard){
    const tucked=seated||act==='kneel'||act==='gather';
    sheath.position.set(.234*p.build,.063,.036);
    const carry=p.variant==='longsword'?.662:.736;
    sheath.rotation.set(lerp(carry,.139,Math.max(crouch,tucked?1:0)),2.931,-.151);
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
  } else if (staff || bow || twoHands.has(p.weapon)) {
    item.position.set(-.124,.269+(p.variant==='longbow'?.482:.364)*crouch,p.cape?-.331:-.236);
    if (staff||bow) item.rotation.set(-.029,0,-.493);
    else item.rotation.set(2.61,0,-.4);
    if(prone){item.position.set(-.538,.036,.015);item.rotation.set(.01,staff?1.443:0,.018);}
  } else {
    item.position.set(.224*p.build,.041+.083*crouch,.095);
    item.rotation.set(lerp(.71,.037,Math.max(crouch,seated?1:0)),2.966,-.17);
    if (ride) { item.position.set(-.215,.509,-.203); item.rotation.set(1.125,1.81,0); }
  }
  if(rolling) {
    // Keep the haft level while the shoulders roll past it.
    item.position.set(-.438,.015,.046);
    offset.set(staff||bow?1.44:.163,staff||bow?-.093:3.03,0);
    item.quaternion.setFromEuler(offset).premultiply(torso.copy(b.root.quaternion).invert());
    if(scabbard) {
      sheath.position.copy(item.position);
      sheath.quaternion.copy(item.quaternion);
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
    b.quiver.position.set(prone?-.451:-.188,.100,prone?-.037:p.cape?-.326:-.202);
    b.quiver.rotation.y=prone?.31:-.11;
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
      shield.position.set(.715,.119,-.164);
      shield.rotation.set(.01,-Math.PI/2,0);
    } else if(rolling){
      shield.position.set(.433,-.128,.022);
      shield.rotation.set(.091,.045,.124);
    } else {
      // Keep the shield against the upper back, over the wool. It leans
      // with the torso even when the wearer swims, kneels or carries a sack.
      shield.position.set(.01,-.412,p.cape?-.059:-.026);
      shield.rotation.set(.026,Math.PI/2,.147);
      for(let joint=b.cloak;joint!==b.root;joint=joint.parent){
        shield.position.applyQuaternion(joint.quaternion).add(joint.position);
        shield.quaternion.premultiply(joint.quaternion);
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
  const main=casting&&phase<.5?b.brand:mallet?b.tool:draw&&!bow&&p.weapon!=='none'?item:null;
  const off=draw&&bow?item:draw&&p.shield&&act!=='work'?b.shield:
    act==='work'||act==='strike'&&twoHands.has(p.weapon)?main:null;
  fingers(b,-1,state,act,t,phase,b['job-1'].scale.x?b['job-1']:act==='fish'?b.line:main,staff&&main===item);
  fingers(b,1,state,act,t,phase,b.job1.scale.x?b.job1:off,bow);
}

export function pose(a,state) {
  const {p,b}=a;
  const fresh=state.dialogue&&a.frame==null,time=state.time||0,dt=frameStep(a,state);
  const act=state.block&&p.role==='captain'&&state.action!=='fall'?'block':aliases[state.action]||state.action||'idle';
  const quietTalk=state.dialogue&&state.reduced&&act==='talk';
  // Ink portraits cache this idle pose. Face forward with both eyes open.
  const quietIdle=state.reduced&&act==='idle';
  beginTransition(a,act,state,fresh||quietTalk?-1:dt);
  const speed=Math.abs(state.speed??(act==='run'?5.1:act==='walk'?1.85:0));
  const move=sat(speed/1.1), run=sat((speed-2.2)/2.5);
  const ride=act==='ride'||state.mounted===true;
  const cycle=ride?mountCycle(a,state,speed,dt):null;
  a.onReins=ride&&!state.drawn&&!state.aiming&&(act==='ride'||act==='walk'||act==='run'||act==='idle');
  const t=quietIdle?0:quietTalk?1.231+p.timing*.062:time+p.timing;
  const breath=Math.sin(t*2.38), sway=Math.sin(t*1.28);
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
  const speaking=state.dialogue&&(act==='talk'||act==='walk')?delivery(a,state):null;
  if(!speaking&&a.voice){
    a.voice=null;
    b.smile.rotation.z=0;
  }
  const speak=act==='talk'||!!speaking,strain=act==='strike'||act==='hit'||act==='block'||act==='work';
  // Keep an ambient rhythm for street conversations without a written line.
  const voiced=speaking?.phrase;
  const cadence=!speak||speaking&&state.reduced?0:voiced?speaking.accent:
    sat(.616+.495*Math.sin(t*3.31)+.388*Math.cos(t*1.48));
  const word=voiced?speaking.open:cadence?(1+Math.sin(t*21.47))*.5*(.73+.27*Math.cos(t*7.8))*cadence:0;
  const concerned=speak&&state.mood==='concern';
  const familiar=state.tie==='friend'||state.tie==='courting'||state.tie==='married';
  const personal=!state.mood||state.mood==='personal';
  const warm=state.mood==='welcome'||personal&&familiar;
  const listening=speak&&state.tie!=='parted';
  const smile=concerned?-.0024:strain||state.tie==='parted'?-.0021:warm?.0045:
    listening&&personal&&p.role!=='king'&&state.tie!=='declined'?.0014+.0018*sat(.54+.68*sway):0;
  const round=voiced?Math.max(0,speaking.lip):speak?cadence*ease(.42+.61*Math.sin(t*11.42+.61)):0;
  const spread=voiced?Math.max(0,-speaking.lip):word;
  const accent=speaking?.accent||0;
  b.smile.position.y=.036+smile+.00062*breath-.00135*round+accent*(warm?.00057:concerned?-.00039:0);
  b.smile.scale.x=1+smile*9.1-.147*round+.053*spread;
  b.smile.position.z=.093+.0021*round;
  if(speaking)b.smile.rotation.z=speaking.side*accent*(warm?.024:.014);
  b.jaw.rotation.x=speak?.004+.122*word+.019*round:strain?.049:0;
  // The upper lid falls more quickly than it lifts. A second, shallower
  // blink occasionally follows while listening.
  const beat=t%4.79-.18;
  const blink=act==='sleep'?1:quietIdle?0:speaking?speaking.blink:Math.max(1-ease(Math.abs(beat)/(beat<0?.078:.124)),
    p.timing>4&&!state.reduced?.74*(1-ease(Math.abs(beat-.309)/.073)):0);
  const lidTravel=.0107*(p.likeness?.open??p.profile?.open??1)*(1+.158*p.emphasis);
  const lid=(listening?.00051:0)+(speaking?(warm?.00034:-.00027)*accent-.42*speaking.y:0);
  b.lids.position.y=.111-lidTravel*blink-(strain?.0012:0)-lid*(1-blink);
  b.lids.position.z=.095+.00131*blink;
  b.socket.scale.y=1-.97*blink;
  b.socket.position.z=.094-.010*blink;
  if(speaking)iris(b,p,speaking.x,speaking.y);
  else{
    const glance=Math.sin(t*1.436)+.36*Math.sin(t*3.32);
    const x=speak?-.00048+.00092*ease((glance-.73)*5):.00159*Math.tanh(5.94*glance);
    iris(b,p,x,.00026*Math.sin(t*2.168));
  }
  for(const s of [-1,1]){
    const brow=b['brow'+s];
    const emphasis=voiced?accent*(.00261+.00121*s*speaking.side)-.00045*blink:
      speak?cadence*(.00216+.00135*s*Math.sin(t*2.42))+.00167*word:0;
    brow.position.y=.125+(strain?-.0032:emphasis)+s*.00081*sway;
    const lift=voiced?accent:word;
    brow.rotation.z=s*(strain?.23:concerned?-.188-.047*lift:speak?-.087*lift:0);
  }
  b.braid.rotation.set(.23*move,.075*swing,.165*swing);
  for(const s of [-1,1]) {
    stride(b,s,(u+(s===1?.5:0))%1,move,run,span,root.position.y,duty);
    arms(b,s,-s*swing*(.51+.30*run)+.079+.020*breath,-.24-.68*run,
      .124+.038*move+.17*Math.max(p.build-1,0),-s*.048,.034);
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
      reach(b,-1,-.363-.032*run,y,.263+.105*swing,-1,-.71,-.21);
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
    else reach(b,-1,x,y,z,-1,-.69,-.215);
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
    root.position.y=.933-.352*tuck+.101*Math.sin(phase*Math.PI);
    root.position.y+=.122*Math.exp(-((phase-.37)**2)/.0075);
    b.spine.rotation.x=.64*tuck;
    b.chest.rotation.x=.40*tuck;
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
    b.head.rotation.set(.051,.194*Math.sin(t*.618),-.034*sway);
    for(const s of [-1,1]){
      legs(b,s,-1.526,1.382,.024,.18);
      reach(b,s,s*.168,.214+s*rocking,.376+.047*breath,s,-.576,-.166);
    }
  } else if (act==='sit'||act==='kneel'||act==='gather') {
    const sit=act==='sit', pick=act==='gather'?curve(phase,.28,.62):0;
    root.position.y=sit?(p.female?.194:.169):.522-pick*.015;
    b.spine.rotation.set(.061+.50*pick,0,0);
    b.chest.rotation.set(.023+.31*pick,0,0);
    b.head.rotation.set(.084+.22*pick,.089*sway,0);
    for(const s of [-1,1]) {
      if(sit) legs(b,s,-1.94,.84,-.12,.33);
      else if(s===1) legs(b,s,-1.48,1.62,-.125,.28);
      else legs(b,s,.104,1.697,.844,.12);
      if(pick>0&&s===-1)reach(b,s,-.212,.017-.404*pick,.173+.414*pick,-.73,-.13,-.18);
      else arms(b,s,sit?-.49:-.16-.17*pick,sit?-1.14:-.58+.35*pick,.18,-s*.18);
    }
  } else if (act==='carry') {
    b.spine.rotation.x=-.079;
    for(const s of [-1,1]) arms(b,s,-.085,-1.50,.172,-s*.016,.21,.35);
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
    b.chest.rotation.set(-.016+.017*breath,.129*stress,.043*side+.024*sway);
    b.neck.rotation.z=-.011*side;
    const nod=voiced?.046*speaking.nod-.015*accent:.036*Math.sin(t*5.25)*cadence;
    b.head.rotation.x=(concerned?.081:.034)+nod+.013*sway;
    b.head.rotation.y=.579*stress-(state.dialogue?.092:0)+.029*Math.sin(t*1.189)+.028*(speaking?.turn||0);
    b.head.rotation.z=.025*Math.sin(t*2.11)-.052*side;
    arms(b,1,.128-.064*sway,-.718-.27*breath,.146,-.223,.032,.183);
    arms(b,-1,-.042-.16*cadence,-.997-.537*cadence,.125+.069*cadence,.393,.116,.224);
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
  occupation(a,state,act,t);
  if(a.pack)packPose(a,state,act,t,move,swing);
  b.head.rotation.y+=clamp(state.look??0,-.86,.86);
  b.head.rotation.x+=clamp(state.pitch??0,-.52,.53);
  const hung=p.shield&&!(state.drawn??!quiet.has(act))&&act!=='strike'&&act!=='block'&&act!=='parry';
  const sit=act==='sit';
  drape(a,t,dt,move,swing,ride,sit,hung,speed);
  if(act==='fall'||act==='sleep'||act==='roll') {
    const flatten=act==='roll'?curve(phase,.21,.79):act==='sleep'?1:ease(phase/.81);
    b.cloak.rotation.x=lerp(b.cloak.rotation.x,-.143,flatten);
    b.tailL.rotation.x*=1-flatten;b.tailR.rotation.x*=1-flatten;
  }
  finishTransition(a);
  if(state.ground&&act!=='helm'&&act!=='deck'){
    if(ride&&act!=='fall'&&act!=='sleep')riderStance(a,state);
    else stance(a,state,act,u,move,run,duty,span,dt);
  }
  if(speaking){
    speaking.pitch=b.head.rotation.x;
    speaking.yaw=b.head.rotation.y;
  }
  const opening=ease((b.jaw.rotation.x-.025)/.096);
  b.teeth.scale.y=opening;
  b.teeth.position.y=.034-.066*((p.profile?.chin??1)-1)*(1-opening);
  b.teeth.position.z=.1-.007*(1-opening);
  outfit(b,p,state,act,move,phase,ride,a.stroke,t);
  weathering(a,state);
}
