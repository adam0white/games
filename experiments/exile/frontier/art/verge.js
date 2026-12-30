// Meadow and forest-floor clumps in metres. Each clump grows around one
// terrain sample. The stand pitches with the slope, the stems grow upright.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { ground, roadDistance, BUILDINGS, WEST_FIELD, inFootprint, LIMIT } from '../valley.js';
import { needleReserved } from '../needle.js';
import { Form, random, TAU, tint } from './forms.js';
import { windMaterial } from './canopy.js';

const stalk=0x617836,fresh=0x849834;
function flower(g,x,y,z,a,c,spike){
  const u=Math.cos(a),v=Math.sin(a);
  const r=.083,cap=y-.032;
  const base=g.v(x,-.11,z,stalk,.47);
  g.v(x+.029*u,-.11,z+.029*v,stalk,.63);
  g.v(x+.016*u-.113*v,cap,z+.016*v+.113*u,stalk);
  g.v(x-.113*v,cap,z+.113*u,stalk,.91);
  g.quad(base,base+1,base+2,base+3);
  for(const s of [-1,1]){
    const h=cap*(.27+s*.093);
    const p=x-.035*v,q=z+.035*u;
    g.face(fresh,[[p,h,q,.57],[p+s*.083*u+.033*v,h+.032,q+s*.083*v-.033*u,.85],
      [p+s*.152*u-.061*v,h+.126,q+s*.152*v+.061*u,1.14],[p+s*.065*u-.064*v,h+.056,q+s*.065*v+.064*u]]);
  }
  x-=.113*v;z+=.113*u;
  if(spike){
    // A tapering raceme of blue or violet larkspur.
    g.face(stalk,[[x-.013,cap-.038,z],[x+.017,cap-.038,z],[x-.052*v,cap+.247,z+.053*u]]);
    for(let i=0;i<12;i++){
      const t=i/12,h=cap+.24*t,theta=a+2.399*i,o=.067-.029*t;
      const p=x-v*t*.051,q=z+u*t*.051;
      const m=Math.cos(theta)*o,n=Math.sin(theta)*o;
      const k=g.v(p,h-.019,q,c,.55);
      g.v(p+m+.61*n,h,q+n-.61*m,c,.89);
      g.v(p+m*.93,h+.051,q+n*.93,c,1.19);
      g.v(p+m-.58*n,h+.021,q+n+.58*m,0xe6d9fe,1.21);
      g.tri(k,k+1,k+2);g.tri(k,k+2,k+3);
    }
  }else{
    const k=g.v(x,y-.01,z,c,.78);
    for(let i=0;i<10;i++){
      const t=a+i*TAU/10,dx=Math.sin(t)*r,dz=Math.cos(t)*r,s=i%2?.58:1;
      g.v(x+s*dx,y+.31*dx+(i%2?-.014:.014),z+s*dz,c,i%2?.76:1.14);
      g.tri(k,k+1+i,k+1+(i+1)%10);
    }
    g.oval(0xe59b2d,x,y+.012,z,.029,.022,.028,4,2);
  }
}

function litter(g,r){
  const palette=[0xe0a042,0x9a4824,0xc56824,0xeeb33e,0xd7481c,0x865030];
  for(let n=0;n<23;n++){
    const angle=TAU*r(),d=Math.sqrt(r())*.93,x=Math.cos(angle)*d,z=Math.sin(angle)*d;
    const y=.024+r()*.031,h=.12+r()*.101,a=r()*TAU,u=Math.sin(a),v=Math.cos(a);
    const c=palette[n%palette.length];
    for(const s of [-1,1]){
      const dx=v*s*h*.38,dz=-u*s*h*.38;
      g.face(tint(c,s===1?.87:1.07),[[x-u*h*.51,y,z-v*h*.51,.52],
        [x+dx,y+.027,z+dz],[x+dx*.51+u*h*.42,y+.045,z+dz*.51+v*h*.42,1.12],
        [x+u*h*.78,y+.012,z+v*h*.78]]);
    }
  }
  for(let i=0;i<2;i++){
    const x=i*.197,z=i*.129,h=.163-i*.062;
    g.beam(0xdebc82,[x,-.084,z],[x-.02,h,z+.026],.057,.042,3,.54);
    g.loft(i?0xa94719:0xc07425,[[h-.023,h*.87,h*.83,x,z,.41],[h+.024,h*.81,h*.81,x,z],
      [h+.062,h*.37,h*.38,x-.02,z,1.22]],6);
  }
}

function winterberry(g,r){
  // Snow drift, sedge and red haws left high enough to feed the winter birds.
  const ice=0xd3e1ea,bark=0x573a26;
  g.loft(ice,[[-.18,.91,.64,0,0,.64],[.052,.71,.43,-.03,0,.95],[.163,.31,.26,-.18,.085,1.08]],8,
    (p,i)=>{p[0]+=r()*.19-.085;p[1]+=r()*.075-.035;});
  for(let n=0;n<3;n++){
    const t=n*2.399,h=.45+r()*.38,x=Math.sin(t)*.29,z=Math.cos(t)*.34;
    const joint=[x*.4,h*.52,z*.4];
    g.beam(bark,[0,-.034,0],joint,.044,.039,3,.71);
    g.beam(bark,joint,[x,h,z],.028,.023,3,.28);
    g.beam(bark,joint,[x-.089,h-.083,z+.182],.025,.021,3,.34);
    for(let i=0;i<4;i++)g.oval(i?0xd63c25:0xb92619,x+.047*(r()-.5),h-.12+i*.036,z+.06*(r()-.5),.032,.036,.032,4,2);
    g.face(0xf1f3ea,[[x-.087,h-.015,z+.01],[x+.011,h+.048,z-.061],[x+.04,h-.01,z+.056]]);
  }
}

function patch(season){
  const r=random('River verge '+season),g=new Form();
  if(season==='autumn')litter(g,r);
  else if(season==='winter')winterberry(g,r);
  else{
    const spring=season==='spring',colors=spring?[0x7972d3,0xe6d9fe,0xffedd0,0xe7cb75]:[0x8179bd,0xe7a424,0xfff8ec,0xdc492d];
    for(let i=0;i<7;i++){
      const t=2.399*i,d=i?.25+r()*.4:0,h=(spring?.24:.42)+r()*.21;
      const spike=(i===0||spring&&i===2);
      flower(g,Math.sin(t)*d,h,Math.cos(t)*d,t+.257,colors[spike?0:1+i%3],spike);
    }
  }
  return g.geometry();
}

function sample(seed,x,z,angle,scale){
  if(Math.max(Math.abs(x),Math.abs(z))>LIMIT||roadDistance(x,z)<1.59||
    needleReserved(x,z,1.27)||inFootprint(x,z,WEST_FIELD,.21)||BUILDINGS.some(b=>inFootprint(x,z,b,.21)))return null;
  const y=ground(x,z,seed);
  if(y<.17)return null;
  const dx=(ground(x+.32,z,seed)-ground(x-.32,z,seed))/.64;
  const dz=(ground(x,z+.32,seed)-ground(x,z-.32,seed))/.64;
  if(dx*dx+dz*dz>.49)return null;
  return {x,y,z,angle,scale,dx,dz};
}

export function verge(scene,seed,clock,gust){
  const cap=112,cache=new Map(),q=new T.Matrix4(),shade=new T.Color();
  const material=windMaterial(clock,gust);
  let mesh,season='',allowed=0,tent;
  function begin(next,sparse,pitch){
    tent=pitch;
    if(season!==next){
      if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
      mesh=new T.InstancedMesh(patch(next),material,cap);
      mesh.name='River verge';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);
      season=next;
    }
    allowed=sparse?34:cap;
    mesh.count=0;
  }
  function add(n,water) {
    if(!n||n.y<water+.084||mesh.count>=allowed||season!=='winter'&&n.y>31)return;
    if(tent&&inFootprint(n.x,n.z,tent,.21))return;
    const f=n.scale,c=f*Math.cos(n.angle),s=f*Math.sin(n.angle);
    // Shearing the foot plane leaves all upward axes vertical.
    q.set(c,0,s,n.x,
      c*n.dx-s*n.dz,f,s*n.dx+c*n.dz,n.y,
      -s,0,c,n.z,
      0,0,0,1);
    const tone=.875+.161*Math.cos(n.x+n.z);
    shade.setRGB(tone+.043*Math.sin(n.z*.42),tone,tone+.08*Math.sin(n.x*.61));
    mesh.setMatrixAt(mesh.count,q);mesh.setColorAt(mesh.count++,shade);
  }
  function around(n,water){
    let block=cache.get(n.key);
    if(!block){
      const r=random(seed+' stand '+n.key),d=n.kind==='wood'?1.82:.89;
      block=[];
      for(let k=0;k<(n.kind==='wood'?5:1);k++){
        const a=n.angle+2.399*k,radius=(.51+r())*d;
        block.push(sample(seed,n.x+Math.sin(a)*radius,n.z+Math.cos(a)*radius,TAU*r(),.71+.65*r()));
      }
      cache.set(n.key,block);
    }
    for(let j=0;j<block.length;j++){
      if(j>1&&season!=='autumn')break;
      add(block[j],water);
    }
  }
  function meadow(p,water,sparse){
    if(season==='autumn')return;
    const h=sparse?13:22,size=5.25;
    for(let i=Math.floor((p.x-h)/size);i<=(p.x+h)/size;i++){
      for(let j=Math.floor((p.z-h)/size);j<=(p.z+h)/size;j++){
        const id=(i+128)*256+j+128+10000;
        let n=cache.get(id);
        if(n===undefined){
          const r=random(seed+' wild '+id);
          n=sample(seed,(i+r())*size,(j+r())*size,TAU*r(),.74+r()*.74);
          cache.set(id,n);
        }
        if(n&&(n.x-p.x)**2+(n.z-p.z)**2<h*h)add(n,water);
      }
    }
  }
  function end(){
    mesh.visible=mesh.count>0;
    if(!mesh.count)return;
    for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
      a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;
    }
  }
  return {begin,around,meadow,end,dispose(){
    if(mesh){mesh.geometry.dispose();mesh.dispose();mesh.removeFromParent();}
    material.dispose();cache.clear();
  }};
}
