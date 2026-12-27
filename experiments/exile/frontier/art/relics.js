// The mine was built into the older channel works. The surviving cut stones
// give a way back from the rock galleries to the tide clock.
import { height, outline } from '../interior.js';
import { tint, random, mix, TAU } from './forms.js';
import { iron, brass, cord } from './cloth.js';
import { badge } from './gear.js';
import { bark, oak, plank, split, stone, shadow, limestone, copper, hanging, hinge } from './joinery.js';
import { lantern } from './halls.js';

function tendrils(g,w,h,r) {
  for(let i=0;i<7;i++){
    const x=w*(r()-.5),z=.216+.091*r();
    const length=.516+r()*1.529;
    let prev=[x,h,z];
    const n=Math.ceil(length/.171);
    for(let k=0;k<n;k++) {
      const u=x+.096*Math.sin(k*.87+i),v=h-length*(k+1)/n;
      g.beam(0x585c31,prev,[u,v,z],.023,.022,0,.797);
      const side=k%2?1:-1;
      const s=(.066+r()*.115)*(.98-.5*k/n);
      g.face(mix(0x426348,0x8e9549,r()),[[u,v,z],[u+side*.92*s,v+.16*s,z+.041],
        [u+side*1.483*s,v-s*.827,z+.068],[u+s*.252*side,v-s*.644,z+.033]]);
      prev=[u,v,z];
    }
  }
}

function drain(g,lit,r) {
  // A slotted race admits a little daylight above the old flood line.
  for(const s of [-1,1]) {
    g.box(stone,s*.894,1.461,.084,.287,2.968,.294);
    g.box(limestone,s*.893,.324,.134,.426,.661,.341);
    g.box(copper,s*.893,.712,.119,.438,.061,.352);
    g.box(limestone,s*.893,2.873,.099,.432,.287,.421);
    g.oval(brass,s*.916,2.884,.317,.061,.077,.027,6,3);
  }
  g.box(shadow,0,1.763,.021,1.763,2.929,.106);
  lit.face(0x9fded3,[[-.709,.572,.083,.279],[.709,.572,.083,.279],[.709,2.857,.083,1.043],[-.709,2.857,.083,1.043]]);
  for(let i=-3;i<4;i++)g.box(hinge,i*.205,1.716,.11,.044,2.397,.056);
  for(const y of [.36,.737,1.914,2.641])g.box(copper,0,y,.137,1.603,.083,.074);
  g.box(stone,0,3.103,.086,2.451,.216,.454);
  g.box(limestone,0,3.259,.083,2.718,.103,.476);
  g.box(stone,0,.396,.09,1.697,.217,.413);
  g.place(0,0,.072,0,()=>tendrils(g,2.038,3.297,r));
}

function prayer(g,r) {
  g.box(0x4b514f,0,1.548,.063,1.871,3.126,.219);
  for(const s of [-1,1]){
    g.box(stone,s*.916,1.582,.145,.209,3.297,.197);
    g.box(limestone,s*.915,2.966,.174,.298,.256,.239);
    g.box(copper,s*.915,1.371,.182,.252,.081,.215);
    for(let i=0;i<4;i++)g.oval(brass,s*.918,1.828+i*.246,.258,.037,.048,.019,6,3);
  }
  g.box(limestone,0,3.115,.166,2.29,.211,.324);
  g.box(stone,0,.458,.147,2.13,.291,.238);
  hanging(g,0x356b62,1.156,1.922,0,2.817,.295);
  tendrils(g,1.859,3.193,r);
}

function surveyRack(g,r) {
  for(const s of [-1,1]){
    const x=s*1.039;
    g.beam(oak,[x,-.224,.039],[x+s*.229,3.36,-.156],.186,.174);
    g.beam(plank,[x-s*.68,2.936,.048],[x,2.117,.031],.145,.13);
    for(const h of [.417,1.821,2.288])g.box(hinge,x+h*s*.056,h,.013,.224,.072,.214);
  }
  g.box(oak,0,3.186,.018,2.813,.328,.238);
  g.box(plank,0,2.977,.023,2.717,.111,.153);
  for(let i=-1;i<=1;i++){
    const x=i*.379;
    g.beam(cord,[x+.093,3.242,.171],[x,.613,.184],.031,.027,5);
    g.beam(cord,[x,1.717,.188],[x+.132,.641,.179],.028,.027,5);
    g.loft(hinge,[[.371,.137,.126,x,.161],[.475,.161,.138,x,.165],[.733,.052,.051,x,.163]],7);
    g.loft(brass,[[.442,.17,.152,x,.161],[.507,.143,.132,x,.161]],7);
    g.oval(iron,x,3.058,.153,.148,.148,.078,8,4);
    g.oval(brass,x,3.058,.227,.039,.045,.026,6,3);
  }
  for(let i=0;i<5;i++)g.oval(tint(stone,r()*.46+.604),(r()-.5)*1.334,.063,.166,.157,.114,.147,5,3);
}

function shoring(g,r) {
  for(let i=0;i<7;i++) {
    const y=.147+i*.317;
    g.beam(tint(oak,.87+.211*r()),[-.998,y,.038],[1.009,y-.086,.027],.25,.068);
    if(i%2===0)g.oval(iron,-.703,y,.094,.032,.03,.017,5,3);
  }
  for(const s of [-1,1])g.beam(plank,[s*.834,-.117,.138],[s*.981,2.664,.188],.15,.161);
  g.beam(split,[-.883,.209,.216],[.899,1.941,.243],.083,.063);
  g.beam(oak,[.845,.427,.232],[-.921,2.165,.232],.114,.072);
  g.box(bark,0,2.593,.161,2.486,.246,.26);
  g.box(hinge,0,2.546,.268,.114,.086,.454);
}

function rosette(p,f,room,base,fill,scale) {
  const point=(i,r,h=0)=>{
    const a=i*TAU/32;
    const x=room.x+r*scale*Math.cos(a),z=room.z+r*scale*Math.sin(a);
    return [x,height(p,x,z)+.031+h,z];
  };
  for(let i=0;i<32;i++){
    const c=i%2?base:fill;
    f.face(tint(c,.785+.285*Math.cos(i*2.323)),[point(i,.804),point(i+.912,.804),point(i+.946,.931),point(i,.93)]);
    f.face(tint(base,.729),[point(i,.977),point(i+1,.977),point(i+1,1),point(i,1)]);
    if(i%2===0)f.face(c,[point(i,.758),point(i+1,.758),point(i+.5,i%4?.578:.393)]);
  }
  badge(f,base,(u,v)=>{
    const x=room.x+u*.392*scale,z=room.z-v*.521*scale;
    return [x,height(p,x,z)+.042,z];
  });
}

function panel(ctx,room,dx,dz,id,r) {
  const p=ctx.p,mine=p.site==='mine';
  const yaw=mine?Math.atan2(-dx,-dz):dz?Math.atan2(0,-dz):Math.atan2(-dx,0);
  const u=Math.cos(yaw),v=Math.sin(yaw);
  const reach=mine?room.w:Math.min(dx?Math.abs(room.w/dx):Infinity,dz?Math.abs(room.d/dz):Infinity);
  const x=room.x+dx*(reach-(mine?.143:.084)),z=room.z+dz*(reach-(mine?.143:.084));
  const y=height(p,x,z);
  for(const s of [-1,0,1])if(outline(p,x+s*1.117*u,z-s*1.117*v)>.429)return;
  if(p.solids.some(a=>(x-a.x)**2+(z-a.z)**2<(a.r+1.421)**2))return;
  const {g,lit}=ctx.cell(x,z);
  if(mine) {
    g.place(x,y,z,yaw,()=>{
      if(id%2===0)surveyRack(g,r);
      else shoring(g,r);
    });
    if(id%2)lantern(ctx,x+.461*v,y+2.173,z+.461*u,.786);
  }else if(id%2===0) {
    // Place both the stone frame and the lit slit in one local coordinate system.
    g.place(x,y,z,yaw,()=>lit.place(x,y,z,yaw,()=>drain(g,lit,r)));
    ctx.light(x+.249*v,y+2.055,z+.249*u,0x8ee1d8,5.715);
    ctx.shaft(x,y,z,yaw,0x8ee1d8);
  }else g.place(x,y,z,yaw,()=>prayer(g,r));
}

export function relics(ctx) {
  const p=ctx.p,r=random('reaches-'+p.seed),mine=p.site==='mine';
  for(let j=0;j<p.rooms.length;j++){
    const room=p.rooms[j],{x,z}=room;
    if(!mine&&['entry','hall','bell','shrine'].includes(room.id)) {
      rosette(p,ctx.cell(x,z).f,room,copper,brass,room.id==='shrine'?2.691:2.13);
    }
    if(mine){
      for(const s of [-1,1]) {
        const a=(j?1.97:.761)*s+(j?.221*r():0);
        panel(ctx,room,Math.sin(a),-Math.cos(a),j+(s>0?1:0),r);
      }
    }else {
      for(const s of [-1,1]){
        if(j===0||j===9)panel(ctx,room,s*.66,-1,s>0?1:0,r);
        panel(ctx,room,s,0,j+(s>0?1:0),r);
      }
    }
  }
}
