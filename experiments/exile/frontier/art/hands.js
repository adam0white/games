import { Quaternion, Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { mix, sat, tint, weight } from './forms.js';
import { hand } from './gear.js';
import { iron, leather, steel } from './cloth.js';

// The palm pivots at the grasp. Turning a wrist around a handle does not
// move the blade tip, the bowstring or the end of the oar.
// An independent index lets a speaker point while the little finger
// stays curled. Ring and middle share a flexor and keep separate spans.
const fingersAt=[
  ['little',.060,.798,-.016,.869],['digits',.074,.793,.006,.993],
  ['digits',.081,.792,.029,1.042],['index',.073,.793,.052,.979]
];
export function handJoints(add,s){
  const x=s*hand[0];
  add('palm'+s,'hand'+s,x,hand[1],hand[2]);
  add('thumb'+s,'palm'+s,x,.849,.051);
  add('thumbTip'+s,'thumb'+s,x-s*.021,.816,.073);
  for(const [key,length,y,z] of fingersAt){
    if(key==='digits'&&z>.021)continue;
    add(key+s,'palm'+s,x+s*.024,y,z);
    add(key+'Tip'+s,key+s,x+s*.024,y-length*.516,z);
  }
}

export function handMesh(g,p,j,s){
  const plate=p.armor==='plate',glove=p.armor!=='cloth';
  const skin=glove?plate?iron:leather:p.skin,nail=plate?steel:mix(skin,0xeac5a7,glove?.021:.112);
  const x=s*hand[0],palm=j['palm'+s],wrist=j['hand'+s],forearm=j['elbow'+s];
  const width=glove?.01247:.01141;
  g.bind=palm;
  g.loft(skin,[
    [.782,.012,.033,x+s*.023,.019,.797],
    [.796,.021,.049,x+s*.022,.018,.956],
    [.817,.024,.054,x+s*.018,.016,1.083],
    [.843,.029,.05,x+s*.013,.014,.911,weight(wrist,palm,.829)],
    [.866,.034,.041,x+s*.004,.014,.919,weight(wrist,palm,.379)],
    [.898,.039,.042,x,.013,.891,weight(forearm,wrist,.593)]
  ],8,(q,i,k,u,v)=>{
    if(i<3)q[1]+=.004*(1-v);
    if(i===2||i===3)q[0]-=s*.0061*Math.max(0,v);
    q[3]*=1+.09*u*s;
  });
  for(let k=0;k<4;k++){
    const [key,length,y,z,size]=fingersAt[k];
    const knuckle=j[key+s],tip=j[key+'Tip'+s];
    const w=width*size,at=x+s*.024,spread=.00213*(k-1.5);
    const half=y-length*.52;
    g.loft(skin,[
      [y-length,w*.42,w*.491,at-s*.006,z+spread,.831,tip],
      [y-length+.007,w*.821,w*.912,at-s*.004,z+spread,1.09,tip],
      [half-.012,w*.873,w*.859,at-s*.001,z+spread*.679,.934,tip],
      [half,w*1.045,w,at,z+spread*.56,.901,weight(tip,knuckle,.42)],
      [y-.021,w,w,at,z+spread*.39,1.082,knuckle],
      [y,w*1.11,w,at,z,1.031,weight(knuckle,palm,.11)],
      [y+.016,w*.89,w,at-s*.001,z,.97,palm]
    ],5,(q,row,col,u)=>{
      if(row===1&&u*s>.11)q[5]=nail;
      if(row===5&&u*s>.32&&plate)q[5]=steel;
      if(row===3&&u*s>0)q[0]+=.00191*s;
    },false);
    g.cap(g.xyz.length/3-35,5,false);
  }
  const thumb=j['thumb'+s],tip=j['thumbTip'+s];
  g.loft(skin,[
    [.789,.007,.008,x-s*.026,.075,.93,tip],
    [.797,.012,.013,x-s*.026,.077,1.06,tip],
    [.813,.014,.014,x-s*.024,.072,.91,weight(tip,thumb,.56)],
    [.827,.017,.019,x-s*.016,.065,.948,thumb],
    [.843,.023,.024,x,.052,1.08,weight(palm,thumb,.53)],
    [.856,.019,.019,x+s*.006,.032,.898,weight(wrist,palm,.69)]
  ],6,(q,row,col,u,v)=>{if(row===1&&v>.51)q[5]=nail;});
  if(plate)g.detail(()=>{
    g.beam(tint(steel,.85),[x+s*.044,.806,-.017],[x+s*.044,.805,.058],.008,.009);
  });
}

const rot=new Quaternion(),axis=new Vector3(),fore=new Vector3();
const limit=(v,m)=>Math.max(-m,Math.min(m,v));
function align(b,s,item,vertical,rolling){
  rot.identity();
  for(let at=b['hand'+s];at!==b.root;at=at.parent)rot.premultiply(at.quaternion);
  rot.invert().multiply(item.quaternion);
  axis.set(0,vertical?1:0,vertical?0:1).applyQuaternion(rot);
  if(rolling){
    // Turn the sleeve and wrist around the elbow-to-palm axis. The haft
    // stays level while the body turns over, and the palm stays on it.
    fore.copy(b['hand'+s].position).add(b['palm'+s].position).normalize().negate();
    const twist=Math.atan2(axis.x,axis.z*fore.y-axis.y*fore.z);
    rot.setFromAxisAngle(fore,twist);
    b['elbow'+s].quaternion.multiply(rot);
    axis.applyQuaternion(rot.invert());
  }
  // Follow the directed shaft through extension. Flipping to the nearest
  // symmetric grip at zero projection snaps the wrist mid-swing.
  const yaw=limit(Math.atan2(axis.x,Math.max(.382,axis.z)),1.074);
  const pitch=limit(-Math.asin(limit(axis.y,1)),.84);
  b['palm'+s].rotation.set(pitch,yaw,0);
}

export function fingers(b,s,state,act,t,phase,item,vertical,steady=false,gesture=null){
  let curl=.316+.038*Math.sin(t*2.17+s),index=curl*.694,thumb=curl;
  let turn=0;
  if(item){
    align(b,s,item,vertical,act==='roll'&&item===b.weapon);
    curl=index=thumb=1;
  }else{
    if(steady){
      // A gesture with the other hand should not dislodge this grip.
      curl=thumb=.316;index=.263;
    }else if(act==='talk'&&gesture!=null){
      const open=s<0?gesture:.35*gesture;
      turn=s*(.057+.58*open);
      curl=.318-.236*open;
      thumb=.324-.144*open;
      index=.23-.161*open;
    }else if(act==='talk'){
      const beat=Math.sin(t*2.63+s*1.67);
      turn=s*(.46+.42*beat);
      curl=.201+.146*beat;
      thumb=.19;index=.089-.051*beat;
    }else if(act==='bow'&&s<0){
      curl=index=thumb=.89*sat((.754-phase)*29);
    }else if(act==='feed'&&s===1){
      const hold=sat(phase*8),open=sat((phase-.224)*13),rest=sat((phase-.4)*4);
      curl=index=thumb=.31+.42*hold-.67*open+.25*rest;
      turn=.64*(hold-rest);
    }else if(act==='gather'&&s===-1){
      index=thumb=sat((phase-.23)*7)*sat((1.05-phase)*2.3);
      curl=.45*index;
    }else if(state.freight&&b.pack?.side===s&&state.action!=='doze'){
      turn=-s*.57;
      curl=index=thumb=.894;
    }else if(act==='helm'&&s<0||act==='ride'||state.mounted||state.driving||act==='block'||act==='roll'){
      curl=index=thumb=.865;
    }else if(act==='carry'||act==='swim'||act==='climb'){
      curl=index=thumb=act==='swim'?.019:.135;
    }
    b['palm'+s].rotation.set(0,turn,0);
  }
  const little=curl+.112*(1-curl);
  b['little'+s].rotation.z=-s*little*1.097;
  b['littleTip'+s].rotation.z=-s*little*1.469;
  b['thumb'+s].rotation.set(.582*thumb,0,-s*.206*thumb);
  b['thumbTip'+s].rotation.set(.206*thumb,0,s*(.147+.365*thumb));
  b['digits'+s].rotation.z=-s*curl*1.046;
  b['digitsTip'+s].rotation.z=-s*curl*1.431;
  b['index'+s].rotation.z=-s*index*1.012;
  b['indexTip'+s].rotation.z=-s*index*1.385;
}
