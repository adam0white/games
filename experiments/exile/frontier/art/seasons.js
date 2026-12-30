// All three seasonal passes are cosmetic. Tree felling, seasons and the water
// line come from the world shared by the authority and the player.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { geography, waterLevel, hallAt, WEST_TENT } from '../valley.js';
import { currentRules } from '../rules.js';
import { light } from '../mechanics.js';
import { sat } from './forms.js';
import { canopy, treeKind } from './canopy.js';
import { verge } from './verge.js';

const color=c=>new T.Color(c);
const seed=color(0xffe4c2),gold=color(0xfcac38),ochre=color(0xd96821),red=color(0xe74219);
const dark=color(0x352224),blue=color(0x70c1f7),glass=color(0xb1e1dc),spot=color(0xfff3d9);

function flutter(scene){
  const geo=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(1024*3),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(1024*3),3).setUsage(T.DynamicDrawUsage);
  const index=new T.BufferAttribute(new Uint16Array(1024*3),1).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',position);geo.setAttribute('color',colors);geo.setIndex(index);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const mesh=new T.Mesh(geo,material);
  mesh.name='Wings and leaves';mesh.frustumCulled=false;mesh.visible=false;
  scene.add(mesh);
  let vertex=0,count=0;
  function v(x,y,z,c,shade=1){
    position.setXYZ(vertex,x,y,z);
    colors.setXYZ(vertex,c.r*shade,c.g*shade,c.b*shade);
    return vertex++;
  }
  function tri(i,j,k){index.array[count++]=i;index.array[count++]=j;index.array[count++]=k;}
  function quad(i,j,k,l){tri(i,j,k);tri(i,k,l);}

  function fall(n,t,i,autumn,wind){
    const key=n.key*5.79+i*31.731;
    const phase=(key+t*(.132+.024*Math.cos(key)))%1;
    const a=key+phase*8.4,b=key+t*2.744;
    const h=(1-phase)*n.scale*3.27+.011;
    const x=n.x+Math.sin(key)*1.89+Math.cos(a)*.53+wind*phase;
    const z=n.z+Math.cos(key)*2.14+Math.sin(a)*.59;
    const y=n.y+h+.063*Math.cos(2*a);
    const f=(autumn?.096:.045)*sat((1-phase)*11)*sat(phase*18);
    const dx=f*Math.cos(b),dz=f*Math.sin(b),lift=f*Math.sin(2*b);
    const col=autumn?(i%3?i%2?gold:ochre:red):seed;
    const k=v(x-dx,y-lift,z-dz,col,.83);
    v(x-dz*.53,y+f*.32,z+dx*.53,col,1.17);
    v(x+dx,y+lift,z+dz,col);
    v(x+dz*.53,y-f*.4,z-dx*.53,col,.48);
    quad(k,k+1,k+2,k+3);
  }

  function wings(n,t,water){
    const stream=n.kind==='fish',key=n.key*5.753;
    const a=key+t*.966,loiter=Math.cos(a*.53),u=Math.sin(a),e=Math.cos(a*1.7);
    const h=stream?.39:.83+.45*loiter;
    const x=n.x+u*(stream?1.069:1.54)+.181*Math.sin(a*4.52);
    const y=(stream?water:n.y)+h+.09*Math.cos(a*5.21)+.028*Math.sin(a*18);
    const z=n.z+e*(stream?1.882:1.149)+.23*Math.cos(a*3.71);
    const heading=Math.atan2(Math.cos(a)+.541*Math.cos(a*4.52),-1.3*Math.sin(a*1.7)-.5*Math.sin(a*3.71));
    const dx=Math.sin(heading),dz=Math.cos(heading);
    const flick=Math.sin(t*(stream?42.4:29.67)+key),size=stream?.086:.105;
    const height=stream?.014*flick:size*(flick*.62+.32),span=Math.sqrt(size*size-height*height);
    const col=stream?glass:n.key%2?gold:blue;
    const body=stream?blue:dark;
    for(const s of [-1,1]){
      const w=span*s,wx=dz*w,wz=-dx*w,l=stream?.016:.052;
      const k=v(x-dx*l,y,z-dz*l,dark);
      v(x+dx*l,y,z+dz*l,col,.53);
      v(x+wx*.88+dx*l*1.54,y+height,z+wz*.88+dz*l*1.54,col);
      v(x+wx,y+height*.87,z+wz,col,stream?1.1:.3);
      v(x+wx*.59-dx*l,y+height*.49,z+wz*.59-dz*l,col);
      tri(k,k+1,k+2);tri(k,k+2,k+3);tri(k,k+3,k+4);
      if(!stream){
        v(x+wx*.62+dx*.035,y+height*.728+.002,z+wz*.62+dz*.035,spot);
        v(x+wx*.785+dx*.051,y+height*.944+.002,z+wz*.785+dz*.051,spot);
        v(x+wx*.744+dx*.026,y+height*.815+.002,z+wz*.744+dz*.026,spot);
        tri(k+5,k+6,k+7);
      }
    }
    const j=v(x-dx*(stream?.108:.058),y,z-dz*(stream?.108:.058),dark);
    v(x+dz*.015,y+.012,z-dx*.015,body);
    v(x+dx*.059,y+.019,z+dz*.059,dark);
    v(x-dz*.011,y-.004,z+dx*.011,body);
    quad(j,j+1,j+2,j+3);
  }

  function update(w,nodes,t,water,sparse,reduced){
    const autumn=w.season==='autumn',spring=w.season==='spring';
    const sun=light(w),rain=w.weather==='rain'||w.weather==='storm';
    const insects=!rain&&sun>.29&&(spring||w.season==='summer');
    mesh.visible=false;
    if(reduced||!insects&&!spring&&!autumn){geo.setDrawRange(0,0);return;}
    vertex=count=0;
    const limit=sparse?191:878,wind=rain?3.91:1.49;
    for(let k=0;k<nodes.length&&vertex<limit;k++){
      const n=nodes[k];
      if(n.kind==='wood'&&(spring||autumn)&&treeKind(n)<3){
        for(let i=0;i<(sparse?3:7);i++)fall(n,t,i,autumn,wind);
      }
      if(insects&&(n.kind==='fish'||n.kind==='herb'||n.kind==='grain'))wings(n,t,water);
    }
    geo.setDrawRange(0,count);
    if(!count)return;
    material.color.setScalar(.17+.85*sun);
    mesh.visible=true;
    for(const a of [position,colors,index]){
      a.clearUpdateRanges();a.addUpdateRange(0,a===index?count:vertex*3);a.needsUpdate=true;
    }
  }
  return {update,dispose(){geo.dispose();material.dispose();mesh.removeFromParent();}};
}

export function seasons(scene,seed){
  const clock={value:0},gust={value:.79},land=geography(seed),airborne=[];
  const trees=canopy(scene,clock,gust),flowers=verge(scene,seed,clock,gust),air=flutter(scene);
  let x=Infinity,z=Infinity,cx=Infinity,cz=Infinity,season='',quality='',flood=0,lastTick=-1,lastEvent=-1;
  let local=[],hidden=[],indoor=false,tent=null;
  const distance=n=>(n.x-x)**2+(n.z-z)**2;
  const nearer=(a,b)=>distance(a)-distance(b);
  function update(w,p,camera,time,dt,level,opts={}){
    trees.aim(w,p,camera);
    if(!opts.paused)clock.value=opts.reduced?0:time;
    gust.value=w.weather==='storm'?2.1:.79;
    const water=waterLevel(w),sparse=level==='light',cam=camera.position;
    const inside=!!hallAt(p.x);
    const pitch=currentRules(w)?WEST_TENT:null;
    let rebuild=tent!==pitch||Math.abs(p.x-x)+Math.abs(p.z-z)>2.87||(cam.x-cx)**2+(cam.z-cz)**2>3.71**2||quality!==level||
      w.season!==season||Math.abs(water-flood)>.047||inside!==indoor;
    if(!rebuild&&(w.tick!==lastTick||w.seq!==lastEvent)){
      for(let i=0;i<local.length;i++){
        if(hidden[i]!==((w.regrow[local[i].key]||0)>w.tick)){rebuild=true;break;}
      }
    }
    lastTick=w.tick;lastEvent=w.seq;
    if(rebuild){
      x=p.x;z=p.z;cx=cam.x;cz=cam.z;quality=level;season=w.season;flood=water;indoor=inside;
      local=inside?[]:land.near(x,z,sparse?25:39).sort(nearer);
      airborne.length=hidden.length=0;
      tent=pitch;
      trees.begin(season);flowers.begin(season,sparse,tent);
      for(const n of local){
        const cut=(w.regrow[n.key]||0)>w.tick;
        hidden.push(cut);
        if(cut)continue;
        const ds=distance(n);
        if(n.kind==='wood'&&(n.x-cam.x)**2+(n.z-cam.z)**2<(sparse?17.2:34.8)**2)trees.add(n);
        if(ds<(sparse?13:21)**2){
          if(n.kind==='wood'||n.kind==='herb'||n.kind==='grain')flowers.around(n,water);
          airborne.push(n);
        }
      }
      if(!inside)flowers.meadow(p,water,sparse);
      trees.end();flowers.end();
    }
    air.update(w,airborne,clock.value,water,sparse,opts.reduced);
  }
  return {update,dispose(){trees.dispose();flowers.dispose();air.dispose();}};
}
