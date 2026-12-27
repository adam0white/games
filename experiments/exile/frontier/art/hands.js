import { Quaternion, Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { mix, sat, tint, weight } from './forms.js';
import { hand } from './gear.js';
import { iron, leather, steel } from './cloth.js';

// The palm pivots at the grasp. Turning a wrist around a handle does not
// move the blade tip, the bowstring or the end of the oar.
export function handJoints(add,s){
  const x=s*hand[0];
  add('palm'+s,'hand'+s,x,hand[1],hand[2]);
  add('thumb'+s,'palm'+s,x, .849,.051);
  for(const key of ['index','digits']){
    const z=key==='index'?.052:.006;
    add(key+s,'palm'+s,x+s*.024,.793,z);
    add(key+'Tip'+s,key+s,x+s*.024,.752,z);
  }
}

export function handMesh(g,p,j,s){
  const plate=p.armor==='plate',glove=p.armor!=='cloth';
  const skin=glove?plate?iron:leather:p.skin, nail=plate?steel:mix(skin,0xeacaa2,glove?.023:.18);
  const x=s*hand[0],palm=j['palm'+s],wrist=j['hand'+s],forearm=j['elbow'+s];
  const width=glove?.0127:.0116;
  g.bind=palm;
  g.loft(skin,[[.784,.011,.034,x+s*.024,.019,.77],
    [.798,.018,.050,x+s*.023,.018,.95],
    [.831,.023,.055,x+s*.019,.015,1.03],
    [.861,.032,.048,x+s*.006,.014,.94,weight(wrist,palm,.43)],
    [.895,.041,.044,x,.014,.8,weight(forearm,wrist,.61)]],9);
  for(let k=0;k<4;k++){
    // The index can unfold while the other three fingers keep a grip.
    const key=k===3?'index':'digits',knuckle=j[key+s],tip=j[key+'Tip'+s];
    const length=[.068,.081,.085,.077][k];
    const w=k===0?width*.88:width,z=.052+(k-3)*.023;
    const at=x+s*.024,spread=.0026*(k-1.5);
    g.loft(skin,[[.793-length,w*.58,w*.62,at-s*.006,z+spread,.77,tip],
      [.802-length,w*.88,w*.91,at-s*.003,z+spread,1.03,tip],
      [.749,w*.97,w,at,z+spread*.56,.92,weight(tip,knuckle,.42)],
      [.769,w,w,at,z+spread*.39,1.02,knuckle],
      [.793,w*1.09,w,at,z,1.04,weight(knuckle,palm,.18)],
      [.806,w*.86,w,at,z,.93,palm]],5,(q,row,col,u)=>{
        if(row===1&&u*s>.11)q[5]=nail;
        if(row===4&&u*s>.32&&plate)q[5]=steel;
      });
  }
  const thumb=j['thumb'+s];
  g.loft(skin,[[.788,.009,.009,x-s*.028,.078,.94,thumb],
    [.798,.014,.013,x-s*.027,.077,1.06,thumb],
    [.825,.016,.017,x-s*.017,.068,.96,thumb],
    [.846,.021,.022,x,.052,1.09,weight(palm,thumb,.53)],
    [.863,.015,.015,x+s*.005,.032,.89,weight(wrist,palm,.52)]],7,(q,row,col,u,v)=>{
      if(row===1&&v>.51)q[5]=nail;
    });
  if(plate)g.detail(()=>{
    g.beam(tint(steel,.85),[x+s*.044,.806,-.017],[x+s*.044,.805,.058],.008,.009);
  });
}

const rot=new Quaternion(),axis=new Vector3();
const limit=(v,m)=>Math.max(-m,Math.min(m,v));
function align(b,s,item,vertical){
  rot.identity();
  for(let at=b['hand'+s];at!==b.root;at=at.parent)rot.premultiply(at.quaternion);
  rot.invert().multiply(item.quaternion);
  axis.set(0,vertical?1:0,vertical?0:1).applyQuaternion(rot);
  // Follow the directed shaft through extension. Flipping to the nearest
  // symmetric grip at zero projection snaps the wrist mid-swing.
  const yaw=limit(Math.atan2(axis.x,Math.max(.382,axis.z)),1.074);
  const pitch=limit(-Math.asin(limit(axis.y,1)),.84);
  b['palm'+s].rotation.set(pitch,yaw,0);
}

export function fingers(b,s,state,act,t,phase,item,vertical){
  let curl=.217+.048*Math.sin(t*2.17+s),index=curl*.72,thumb=curl;
  let turn=0;
  if(item){
    align(b,s,item,vertical);
    curl=index=thumb=1;
  }else{
    if(act==='talk'){
      const beat=Math.sin(t*2.63+s*1.67);
      turn=s*(.46+.42*beat);
      curl=.25+.21*beat;
      thumb=.19;index=.089-.051*beat;
    }else if(act==='bow'&&s<0){
      curl=index=thumb=.89*sat((.754-phase)*29);
    }else if(act==='gather'&&s===-1){
      index=thumb=sat((phase-.23)*7)*sat((1.05-phase)*2.3);
      curl=.45*index;
    }else if(state.freight&&b.pack?.side===s){
      turn=-s*.57;
      curl=index=thumb=.894;
    }else if(act==='helm'&&s<0||act==='ride'||state.mounted||state.driving||act==='block'||act==='roll'){
      curl=index=thumb=.865;
    }else if(act==='carry'||act==='swim'||act==='climb'){
      curl=index=thumb=act==='swim'?.019:.135;
    }
    b['palm'+s].rotation.set(0,turn,0);
  }
  b['thumb'+s].rotation.set(.684*thumb,0,-s*.216*thumb);
  b['digits'+s].rotation.z=-s*curl*1.046;
  b['digitsTip'+s].rotation.z=-s*curl*1.431;
  b['index'+s].rotation.z=-s*index*1.012;
  b['indexTip'+s].rotation.z=-s*index*1.385;
}
