// Gravity-fed irrigation. The shared race controls these three paddocks.
// The separate camp plot is hand watered on the other side of the river.
import { Form, TAU, paint, sat, tint } from './forms.js';
import { Joinery } from './surfaces.js';
import { oak, plank, bark, limestone, stone, hinge, copper } from './joinery.js';
import { brass, steel } from './cloth.js';
import { sluiceWater } from './millwater.js';

export function rills(g,o,part,ground){
  const stream=new Form();
  const left=-2.951,right=-2.684,n=20;
  const side=(x,y,z)=>[x,ground(x,z)+y,z];
  const rail=(c,x,width,bottom,top,a,b)=>{
    const l=x-width/2,r=x+width/2;
    const A=side(l,top,a),B=side(r,top,a),C=side(r,top,b),D=side(l,top,b);
    const E=side(l,bottom,a),F=side(r,bottom,a),G=side(r,bottom,b),H=side(l,bottom,b);
    g.face(c,[A,D,C,B]);
    g.face(c,[A,E,H,D]);
    g.face(c,[C,G,F,B]);
    g.face(c,[E,A,B,F]);
    g.face(c,[G,C,D,H]);
  };
  // Follow each plot's actual local slope. Each rail segment rests on the
  // soil even on the eastern edge above the bend in the road.
  for(let i=0;i<n;i++){
    const a=(i-10)*.239,b=a+.239;
    rail(bark,left,.061,-.014,.224,a,b);
    if(i%2===0)rail(plank,right,.057,-.011,.163,i===0?a:a+.05,b+(i===18?.239:.189));
    rail(oak,(left+right)/2,.276,-.018,.077,a,b);
    stream.face(tint(0x478d98,i%3?.901:1.021),
      [side(left,.124,a),side(right,.124,a),side(right,.124,b),side(left,.124,b)]);
    if(i%4===0){
      g.beam(o.power.rank>1?copper:oak,side(left-.056,.181,a),side(right+.053,.181,a),.059,.069);
      g.box(oak,left-.018,.127+ground(left,a),a,.066,.327,.091);
    }
  }
  const first=stream.index.length;
  const steps=12;
  for(let i=0;i<steps;i++){
    for(let j=-4;j<=4;j++){
      const x=right+(2.912-right)*i/steps,z=j*.478,x1=x+(2.912-right)/steps;
      const firstHeight=i===0?.119:.031;
      stream.face(i===0?0x74b4ab:tint(0x386d71,.932+.108*Math.sin(1.41*i+3.21*j)),[side(x,firstHeight,z-.041),side(x1,.031,z-.041),
        side(x1,.031,z+.041),side(x,firstHeight,z+.041)]);
    }
  }
  const wet=part('rills',stream,paint);
  wet.castShadow=false;
  const stride=(stream.index.length-first)/steps;
  return (time,state)=>{
    const q=sat((state.power??o.power).irrigation??0);
    wet.visible=q>0;
    wet.position.y=.007*q;
    wet.geometry.setDrawRange(0,first+stride*Math.ceil(q*steps));
  };
}

function crank(part){
  const handle=new Joinery('levee');
  for(let k=0;k<12;k++){
    const at=i=>[.218*Math.sin(i*TAU/12),.218*Math.cos(i*TAU/12),0];
    handle.beam(hinge,at(k),at(k+1),.041,.041,5);
    if(k%3===0)handle.beam(brass,[0,0,0],at(k),.033,.034,5);
  }
  handle.beam(copper,[0,0,-.171],[0,0,.045],.091,.092,7);
  handle.beam(plank,[.214,0,.01],[.214,0,.076],.062,.051,6);
  const wheel=part('windlass',handle);
  wheel.position.set(-.639,1.041,.916);
  return wheel;
}

export function sluice(g,o,part){
  const rank=o.power.rank;
  for(const s of [-1,1]){
    g.box(limestone,s*.631,.211,0,.252,1.798,1.841);
    g.box(hinge,s*.554,.613,.309,.106,1.486,.148);
    g.box(oak,s*.705,.432,.637,.176,1.721,.179);
    g.box(bark,s*.633,.674,.756,.234,.214,.223);
    g.box(hinge,s*.71,1.187,.641,.188,.069,.214);
    if(rank>=3){
      for(let j=0;j<6;j++)g.box(j%2===0?brass:steel,s*.634,.223+j*.078,.879,j%2?.092:.184,.022,.019);
    }
    for(let j=0;j<5;j++)g.box(tint(stone,.801+.061*j),s*.937,.083+j*.227,.003,.416,.231,1.245);
  }
  g.box(stone,0,.103,-.42,1.322,.421,1.069);
  // The centre is level but the footing follows the steep downhill bank.
  // A covered drain prevents a visible gap under the apron at low water.
  g.box(stone,0,-.365,.547,1.221,.936,.867);
  g.box(stone,0,.146,-.914,1.194,1.577,.132);
  g.box(hinge,0,.12,-.838,.812,1.066,.069);
  g.box(hinge,0,.118,.861,1.182,.073,.261);
  for(let j=-5;j<=5;j++)g.box(steel,.101*j,.151,.862,.044,.052,.248);
  g.beam(stone,[0,.223,.06],[0,.082,.922],1.166,.136);
  g.box(oak,0,1.209,.618,1.626,.138,.178);
  g.box(copper,0,1.237,.715,.247,.089,.034);
  g.beam(hinge,[-.731,1.022,.557],[.736,1.022,.557],.151,.153,8);
  const gate=new Joinery('levee');
  for(let j=0;j<4;j++)gate.box(tint(plank,.821+.099*j),0,.077+j*.151,0,1.121,.149,.127);
  for(const s of [-1,1]){
    gate.box(hinge,s*.39,.304,0,.066,.607,.159);
    gate.box(copper,s*.39,.281,.09,.113,.147,.051);
  }
  gate.box(bark,0,.014,.018,1.143,.073,.171);
  gate.box(rank>=3?brass:steel,0,.474,.076,.211,.141,.069);
  const leaf=part('sluice',gate);
  const wheel=crank(part);
  const water=sluiceWater(part);
  let age=0,last;
  return (time,state)=>{
    const p=state.power??o.power;
    const opening=sat(p.gate??0);
    leaf.position.set(0,.279+.394*opening,.451);
    wheel.rotation.z=-opening*1.66*TAU;
    if(last!=null&&!state.reduced&&!state.paused)age+=Math.max(0,Math.min(.19,time-last));
    if(state.time!=null)last=time;
    water(age,opening,sat(p.spill??0),sat(p.pond??0));
  };
}
