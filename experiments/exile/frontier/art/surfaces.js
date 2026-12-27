// Timber, slate, linen and limewash share one repeating four-channel tile
// and one draw. Keep lengthwise grain on a beam even when the framer turns
// it, tilts it or fits it into a second rotated assembly.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { Form, random, sat, TAU } from './forms.js';

const size=256;
const byte=x=>Math.round(255*sat(x));
const wood=1,stone=2,cloth=3,plaster=4;
const fabric=new Set(['tent','banner','cart','sacks','market']);
const snowTop=new Set(['house','cottage','inn','clinic','forge','granary','well','mill','fort',
  'tower','keep','mine','farmstead','ark','market','crane','beacon']);
const weather=new WeakMap(),dry=new T.Vector3(0,0,1);
export function exposure(scene,w,day){
  let v=weather.get(scene);
  if(!v){v=new T.Vector3();weather.set(scene,v);}
  const rain=w.weather==='storm'?1:w.weather==='rain'?.791:0;
  const snow=w.season==='winter'||w.weather==='snow';
  v.set(rain,snow?1-rain*.74:0,day);
}
function tile(){
  const data=new Uint8Array(size*size*4),r=random('Alder workshops');
  const grain=new Float32Array(size*size),lime=new Float32Array(size*size);
  // A dry pass with a worn bristle brush. The shallow flakes along a
  // fracture are also the edges of worn limewash at a larger scale.
  for(let i=0;i<3044;i++){
    const x=r()*size|0,y=r()*size|0,a=r()*TAU,s=Math.sin(a),c=Math.cos(a);
    const d=.7+r()**2*5.53,v=(r()-.48)*.527,w=.58+r()*1.73;
    for(let j=-6;j<=6;j++)for(let k=-6;k<=6;k++){
      const q=(j*c-k*s)/d,h=(j*s+k*c)/w,cut=1-h*h-q*q-.16*h;
      if(cut<=0)continue;
      const p=((y+k)&255)*size+((x+j)&255);
      grain[p]+=v*(.526+.46*cut);
      lime[p]+=v*(cut-.53*h)*.457;
    }
  }
  const knots=[[59,162,16,6],[193,82,23,9],[96,28,14,4]];
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=j*size+i,x=i*TAU/size,y=j*TAU/size;
    let warp=.31*Math.sin(2*x+Math.cos(5*y))+.655*Math.sin(x+2*y);
    let burl=0;
    for(const [u,v,w,h] of knots){
      const a=(i-u)/w,b=(j-v)/h,d=a*a+b*b;
      if(d>12)continue;
      const t=sat(1-d*.083);
      warp+=4.1*b*t*t;
      burl-=.286*sat(1.16-d)+.158*t*t*Math.cos(Math.sqrt(d)*12);
    }
    const arc=y*11+warp;
    const seam=Math.max(0,Math.cos(arc+Math.sin(3*y+x)*.73))**6;
    const pore=r()-.5,chip=grain[k];
    const fibre=.067*Math.sin(4*arc+2.41*x)+.047*Math.cos(7*arc+14*y);
    const wave=Math.sin(4*x+Math.cos(3*y))*.093+.058*Math.cos(8*y+Math.sin(x));
    const weave=((i&1)+(j&1)-1)*.113;
    const bones=.077*Math.sin(3*x+Math.cos(3*y))+.066*Math.cos(11*x+5*y);
    data[k*4]=byte(.537-.176*seam+fibre+burl+.16*pore+.177*chip);
    data[k*4+1]=byte(.494+chip+wave+.183*pore);
    data[k*4+2]=byte(.507+weave+.174*pore+bones*.51+lime[k]);
    data[k*4+3]=byte(.524+lime[k]+.137*pore+wave*.427-.041*Math.cos(y+Math.cos(5*x)));
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true;
  return map;
}

function coating(r,g,b,woven){
  if(r>g*1.74&&g>b*1.56&&r<.517)return wood;
  if(woven)return cloth;
  if(r>g*1.15&&r<g*1.396&&g>b*1.49&&r>.656)return plaster;
  if(r>g*1.286&&r<g*1.404&&g>b*1.53&&r>.312)return cloth;
  if(r>g*1.42&&g>b*1.32||g>1.54*r&&b>g*.86)return cloth;
  if(r<1.422*g&&g<1.579*r&&b<g*1.71)return stone;
  return 0;
}

export class Joinery extends Form {
  constructor(kind){
    super();
    this.grain=[];
    this.fabric=fabric.has(kind);
    this.frost=snowTop.has(kind)?1.92:kind==='tent'?.57:
      kind==='bridge'||kind==='ruins'||kind==='levee'?-.17:Infinity;
  }
  beam(c,a,b,...args){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const d=Math.max(.001,Math.hypot(x,y,z));
    this.axis=[x/d,y/d,z/d];
    super.beam(c,a,b,...args);
    this.axis=null;
  }
  box(c,x,y,z,w,h,d){
    this.axis=w>h&&w>d?[1,0,0]:h>d?[0,1,0]:[0,0,1];
    super.box(c,x,y,z,w,h,d);
    this.axis=null;
  }
  v(x,y,z,c,shade,joint){
    const id=super.v(x,y,z,c,shade,joint);
    if(this.axis){
      const a=this.axis,k=id*3,col=this.color;
      if(coating(col[k],col[k+1],col[k+2],this.fabric)===wood){
        const u=x*a[0]+y*a[1]+z*a[2];
        const v=(y*a[2]-z*a[1])+.789*(z*a[0]-x*a[2])+.713*(x*a[1]-y*a[0]);
        this.grain.push(id,.691*u,1.74*v);
      }
    }
    return id;
  }
}

export function finishSurface(g,geo,rock=false){
  const slot=new Uint8Array(geo.attributes.position.count);
  if(rock)slot.fill(stone+8);
  else{
    const c=g.color;
    for(let i=0;i<slot.length;i++){
      const frost=g.xyz[i*3+1]>g.frost?8:0;
      slot[i]=frost+coating(c[i*3],c[i*3+1],c[i*3+2],g.fabric);
    }
    if(g.grain){
      const uv=geo.attributes.uv,q=g.grain;
      for(let k=0;k<q.length;k+=3)uv.setXY(q[k],q[k+1],q[k+2]);
    }
  }
  geo.setAttribute('coating',new T.BufferAttribute(slot,1));
  return geo;
}

const pigment=`
 float surface=finishClass.x;
 vec4 pigment=texture2D(map,vMapUv);
 float tone=.918+.103*pigment.a;
 if(surface>.5&&surface<1.5){
   tone=.381+1.169*pigment.r;
 }else if(surface>1.5&&surface<2.5){
   tone=.511+.89*pigment.g;
 }else if(surface>2.5&&surface<3.5){
   tone=.401+1.09*pigment.b;
 }else if(surface>3.5){
   tone=.312+1.197*pigment.a;
 }
 diffuseColor.rgb*=tone;
`;

const climate=`
 // Top faces catch snow. The thin flakes on the upper edge of a
 // steep pitch melt first. Roof finish and ore remain visible beneath.
 float upper=clamp(dot(viewMatrix[1].xyz,normal),0.,1.);
 float wet=air.x*(.371+.629*upper);
 float snow=air.y*finishClass.y*smoothstep(.539,.927,upper+.51*(pigment.g-.54));
 diffuseColor.rgb*=1.-wet*vec3(.376,.292,.249);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.776,.849,.921)*(.754+.391*pigment.a),snow*.827);
`;
const light=`
 if(air.x>0.){
   vec3 eye=normalize(vViewPosition);
   float rim=1.-clamp(dot(eye,normal),0.,1.);
   float sheen=wet*air.z*(.012+.103*rim*rim)*(.341+pigment.g);
   outgoingLight+=sheen*vec3(.706,.819,.931);
 }
`;

let finish;
export function workshop(){
  if(finish)return finish;
  const air={value:new T.Vector3()};
  finish=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:tile()});
  finish.customProgramCacheKey=()=> 'Alder · workshops';
  finish.onBeforeRender=(_renderer,scene)=>air.value.copy(weather.get(scene)??dry);
  finish.onBeforeCompile=shader=>{
    shader.uniforms.air=air;
    shader.vertexShader='attribute float coating; varying vec2 finishClass;\n'+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\n finishClass=vec2(mod(coating,8.),step(8.,coating));');
    shader.fragmentShader='uniform vec3 air; varying vec2 finishClass;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',pigment)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n'+climate)
      .replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>');
  };
  return finish;
}
