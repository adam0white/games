import { height, outline } from '../interior.js';
import { tint, mix, random, TAU } from './forms.js';
import { iron, steel, brass } from './cloth.js';
import { bark, oak, plank, split, stone, limestone, copper, hanging, river, royal, hinge } from './joinery.js';

const flint=0x626769,frost=0xbdd9ce;

// All lamp positions use the centre of the light, including the baked pool.
export function lantern(ctx,x,y,z,s=1,color=0xffc472) {
  const {g,lit}=ctx.cell(x,z);
  g.place(x,y,z,0,()=>{
    g.loft(hinge,[[-.356,.064,.064],[-.294,.132,.132],[-.265,.19,.19],[-.231,.187,.187]],8);
    g.loft(0x63554a,[[.203,.218,.218],[.26,.19,.19],[.347,.087,.087],[.355,.046,.046]],8);
    for(let i=0;i<8;i++){
      const a=TAU*(i+.5)/8;
      g.beam(hinge,[Math.cos(a)*.171,-.263,Math.sin(a)*.171],[Math.cos(a)*.206,.223,Math.sin(a)*.206],.025,.023,5);
    }
    for(const a of [-1,1])g.beam(brass,[a*.114,.288,0],[0,.472,0],.028,.026,5);
    g.loft(brass,[[.165,.204,.204],[.193,.207,.207]],8,null,false);
  },s,s,s);
  lit.place(x,y,z,0,()=>{
    lit.loft(color,[[-.252,.166,.166,0,0,.68],[-.069,.173,.173,0,0,1.37],[.217,.192,.192]],8);
  },s,s,s);
  ctx.light(x,y,z,color,4.43*s);
}

function beamFrame(g,r,j) {
  for(const sx of [-1,1]){
    const x=sx*(r-.036);
    g.beam(tint(oak,j%2?.904:1.193),[x,-.43,0],[x-sx*.227,3.273,0],.235,.274);
    g.beam(plank,[x-sx*.16,2.143,0],[x-sx*1.103,3.172,0],.162,.167);
    for(const h of [.26,.498,2.088,2.212]){
      g.box(hinge,x-sx*.066*h,h,0,.267,.063,.309);
      g.oval(iron,x-sx*.066*h,h,.157,.024,.024,.018,5,3);
    }
    for(let k of [-1,1])g.beam(split,[x-sx*.036,.493,k*.117],[x-sx*.116,1.417,k*.117],.047,.028,0,.034);
  }
  g.box(bark,0,3.494,0,r*2+.27,.51,.361);
  g.box(plank,0,3.214,0,r*2+.061,.197,.373);
  for(const s of [-1,1]){
    g.box(hinge,s*(r-.32),3.276,0,.083,.325,.417);
    g.oval(iron,s*(r-.317),3.253,.207,.032,.034,.026,6,3);
  }
}

function voussoirs(g,r,spring,depth) {
  const count=13;
  for(let i=0;i<count;i++){
    const a=i*Math.PI/count+.002,b=(i+1)*Math.PI/count-.002;
    const key=i===6;
    const c=key?limestone:tint(stone,.886+(i%3)*.136);
    const width=key?depth+.178:depth;
    const point=(alpha,t,z)=>[(r+t)*Math.cos(alpha),spring+(1.414+t)*Math.sin(alpha),z*width];
    for(const s of [-1,1]){
      g.face(c,[point(a,0,s),point(b,0,s),point(b,.427,s),point(a,.427,s)]);
      g.face(tint(c,.691),[point(a,.062,s*1.013),point(b,.062,s*1.013),point(b,.108,s*1.013),point(a,.108,s*1.013)]);
    }
    g.face(tint(c,.772),[point(a,0,-1),point(b,0,-1),point(b,0,1),point(a,0,1)]);
    g.face(tint(c,.73),[point(a,.427,-1),point(b,.427,-1),point(b,.427,1),point(a,.427,1)]);
    if(key)for(const s of [-1,1])g.oval(brass,0,spring+1.617,s*(width+.013),.118,.174,.059,7,4);
  }
}

function arcade(g,r) {
  for(const s of [-1,1]){
    const x=s*(r+.047);
    g.box(flint,x,1.33,0,.471,3.468,.630);
    for(let i=0;i<7;i++)g.box(tint(stone,.933+.094*(i%3)),x,i*.351+.12,0,.486,.333,.652);
    g.box(limestone,x,2.417,0,.713,.157,.848);
    g.box(flint,x,2.587,0,.644,.196,.791);
    g.box(copper,x,2.647,0,.65,.068,.794);
  }
  voussoirs(g,r-.196,2.583,.318);
}

function rails(p,f,path) {
  const L=Math.sqrt(1/path.inverse);
  function at(t,u,h){
    const x=path.x+t*path.dx+u*path.dz/L,z=path.z+t*path.dz-u*path.dx/L;
    return [x,height(p,x,z)+h,z];
  }
  const n=Math.max(1,Math.round(L/.74));
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n;
    f.beam(tint(oak,i%2?.839:1),at(a,-.796,.009),at(a,.77,.009),.073,.181);
    for(const s of [-1,1]) {
      const u=s*.51;
      f.beam(hinge,at(a,u,.061),at(b,u,.061),.071,.072);
      f.beam(iron,at(a,u,.097),at(b,u,.097),.057,.024);
      f.oval(steel,...at(a,u+s*.081,.066),.031,.028,.034,5,3);
    }
  }
}

function shores(ctx,r) {
  const {p,cell}=ctx,mine=p.site==='mine';
  const placed=[];
  let count=0;
  for(let i=0;i<p.paths.length;i++){
    const path=p.paths[i],yaw=Math.atan2(path.dx,path.dz);
    const length=Math.sqrt(1/path.inverse),n=Math.ceil(length/3.16);
    if(mine&&i<4)rails(p,cell(path.x,path.z).f,path);
    for(let j=0;j<n;j++){
      const t=(j+.474)/n;
      const x=path.x+t*path.dx,z=path.z+t*path.dz,y=height(p,x,z);
      const breadth=outline(p,x,z);
      if(breadth>path.r+.26||placed.some(a=>(a.x-x)**2+(a.z-z)**2<7.42))continue;
      // Skip corner supports and cross passages. Do not put an arch across an
      // opening that the authority considers walkable.
      const u=path.dz/length,v=-path.dx/length;
      if([-1,1].some(s=>outline(p,x+s*u*path.r,z+s*v*path.r)>.308))continue;
      placed.push({x,z});
      const {g}=cell(x,z);
      const post=path.r*(mine?.791:.776)*(r()>.5?1:-1);
      const h=mine?2.36:2.729;
      g.place(x,y,z,yaw,()=>{
        if(mine)beamFrame(g,path.r,count);
        else arcade(g,path.r);
        if(count%2===0||i<2)g.beam(hinge,[post,h+.42,.343],[post,mine?3.34:3.518,.143],.044,.046,5);
      });
      if(count%2===0||i<2){
        lantern(ctx,x+u*post-v*.343,y+h,z+v*post+u*.343,mine?1:.95,mine?0xffb651:0x9ce4e0);
      }
      count++;
    }
  }
}

function columns(ctx,r) {
  const {p,cell}=ctx;
  for(const item of p.solids) {
    const {x,z,r:radius}=item;
    if(item.kind!=='rock'&&item.kind!=='pillar')continue;
    const y=height(p,x,z);
    const {g,f}=cell(x,z);
    f.oval(0x3d3938,x,y+.016,z,radius*1.067,.023,radius*1.034,9,3);
    if(item.kind==='rock') {
      const h=.858+3.976*r()**1.893;
      const c=mix(0x756362,0x566575,r());
      g.place(x,y,z,r()*TAU,()=>{
        g.loft(c,[[-.225,1,1,0,0,.47],[h*.29,.944,.906,.037,-.051,.77],
          [h*.71,.806,.668,-.061,.14,1],[h,.457,.491,-.198,.132,.98]],7,
          (v,j,k)=>{v[0]+=(r()-.5)*.266;v[2]+=(r()-.5)*.254;v[1]+=r()*.15;v[3]*=.817+r()*.377;});
        g.oval(tint(c,.794),-.676,.165,.349,.388,.516,.474,6,3);
        g.oval(tint(c,.931),.586,-.085,.472,.564,.615,.477,7,4);
      },radius,1,radius);
    }else {
      const broken=r()<.164;
      const top=broken?1.154+r()*1.131:4.344;
      g.place(x,y,z,0,()=>{
        g.box(flint,0,.147,0,.899,.334,.899);
        g.loft(limestone,[[.261,.544,.544],[.366,.548,.548],[.457,.397,.397],
          [.546,.363,.363],[.63,.385,.385]],10);
        g.loft(stone,[[.591,.365,.365,0,0,.813],[top-.17,.298,.298],[top,.321,.321]],16,
          (q,j,k)=>{q[3]*=k%2?.767:1.28;if(j===2&&broken)q[1]+=r()*.21;});
        g.loft(copper,[[.525,.393,.393],[.578,.397,.397]],12);
        if(broken)return;
        g.loft(limestone,[[4.271,.36,.36],[4.379,.402,.402],[4.462,.461,.461]],10);
        g.box(stone,0,4.511,0,1.044,.14,1.044);
        g.box(flint,0,4.936,0,1.177,.728,1.177);
        for(const s of [-1,1])g.oval(copper,.334*s,4.304,.142,.128,.156,.133,7,4);
      });
    }
  }
}

function passage(ctx) {
  const {p,cell}=ctx,mine=p.site==='mine';
  const z=mine?5.307:5.354,y=height(p,0,z);
  const {g,lit,f}=cell(0,z);
  g.place(0,y,z,Math.PI,()=>{
    if(mine)beamFrame(g,1.66,3);
    else arcade(g,1.676);
    hanging(g,mine?royal:river,.725,1.292,1.744,2.856,.445);
  });
  // Daylight at the top of the entry stair ties the ground marker to a door.
  lit.place(0,y,z,Math.PI,()=>{
    lit.face(frost,[[-1.465,-.162,.084,.477],[1.465,-.162,.084,.477],[1.465,2.618,.084,1.13],[-1.465,2.618,.084,1.13]]);
    if(!mine)lit.face(frost,Array.from({length:12},(_,i)=>[1.475*Math.cos(i*Math.PI/11),2.603+1.406*Math.sin(i*Math.PI/11),.074]));
    else lit.box(frost,0,2.865,.074,2.954,.581,.034);
  });
  for(let i=0;i<6;i++){
    const v=z-.205-.437*i;
    f.box(tint(limestone,1.012-.073*i),0,height(p,0,v)-.038,v,2.815,.188,.426);
  }
  for(const s of [-1,1])f.beam(brass,[0,height(p,0,2.59)+.082,2.59],[s*.564,height(p,s*.564,2.08)+.077,2.08],.108,.043);
  ctx.light(0,y+1.623,z-.508,frost,5.757);
}

export function halls(ctx) {
  const r=random('passages-'+ctx.p.seed);
  shores(ctx,r);
  columns(ctx,r);
  passage(ctx);
}
