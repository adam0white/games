// The last walkable ridges stand below a forested shelf and an older
// range. Build a continuous ring of spurs. Shared crest coordinates let
// the same gully turn through several rows instead of repeating a cone.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { mulberry32 } from '../../../kit/seed.js';
import { ground, noise, ramp } from '../valley.js';
import { TAU, lerp } from './forms.js';

function geology(seed){
  const rng=mulberry32(seed+2337),pos=[],cols=[],tri=[],n=296;
  const floor=new T.Color(0x3d5652),rock=new T.Color(0x596776),flint=new T.Color(0x9a9587),c=new T.Color();
  const rise=[0,8,18,32,47,61,76,91,105,119,134,151,168];
  const edge=new Float32Array(n);
  for(let i=0;i<n;i++){
    const t=TAU*i/n,dx=Math.cos(t),dz=Math.sin(t);
    const d=183/Math.max(Math.abs(dx),Math.abs(dz));
    edge[i]=ground(dx*d,dz*d,seed);
  }
  for(let row=0;row<rise.length;row++)for(let i=0;i<n;i++){
    const f=row/(rise.length-1);
    const t=TAU*(i+.42*(rng()-.5))/n,dx=Math.cos(t),dz=Math.sin(t);
    const radius=(182+.36*rng())/Math.max(Math.abs(dx),Math.abs(dz))+rise[row]+3*rng();
    const u=dx+.071*(1-f),v=dz-.036*(1-f);
    const mass=noise(u*4.3,v*4.3,seed+512);
    const ridge=1-2*Math.abs(noise(u*8.35,v*8.35,seed+98)-.5);
    const shoulder=noise(u*13,v*13,seed+463);
    const crag=2*Math.abs(noise(u*21,v*21,seed+67)-.5);
    const north=Math.max(0,-dz);
    const spine=16+36*mass+18*ridge*ridge+16*shoulder+11*crag+13*north;
    const crest=5.92+2.28*mass+2.11*shoulder;
    const faces=1-ramp(0,7.03,Math.abs(row-crest));
    const mid=edge[i]+(row===0?-11:row===1?5:11)+13.7*shoulder+6.2*mass;
    const high=Math.max(spine,edge[i]+18);
    const foot=lerp(edge[i]-5,mid,ramp(.26,3,row));
    const y=lerp(foot,high,faces)+(.5-rng())*(1+6.48*faces)+
      ramp(10,12,row)*(9+23*noise(dx*7,dz*7,seed+83));
    pos.push(dx*radius,y,dz*radius);
    c.copy(floor).lerp(rock,ramp(23,46,y)).lerp(flint,.283*shoulder)
      .multiplyScalar(.674+.263*rng()+.326*crag).toArray(cols,cols.length);
    if(row){
      const a=(row-1)*n+i,b=(row-1)*n+(i+1)%n;
      if(rng()<.5)tri.push(a,b,a+n,b,b+n,a+n);
      else tri.push(a,b,b+n,a,b+n,a+n);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  geo.setIndex(tri);geo.computeVertexNormals();
  return geo;
}

const strata=`
  // Snow settles on rock shelves but leaves near-vertical faces clear.
  vec3 facet=normalize(cross(dFdx(peak),dFdy(peak)));
  vec2 u=vec2(dot(peak.xz,vec2(.81,.578))+.115*peak.y,peak.y);
  float t=texture2D(flakes,u*vec2(.052,.021)).r;
  float b=texture2D(flakes,peak.xz*.019).b;
  float snowline=peak.y-iceLevel+24.*(t-.5)+15.*(b-.4);
  float snow=smoothstep(-9.,6.,snowline)*smoothstep(.37,.911,abs(facet.y)+.527*(t-.5));
  float line=sin(peak.y*.491+dot(peak.xz,vec2(.147,.237))+5.*b);
  float seam=.937+.077*line+.67*(t-.49);
  diffuseColor.rgb=mix(diffuseColor.rgb*seam,vec3(.858,.898,.918)*(.791+.33*t),snow);
`;
const mist=`
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float high=smoothstep(17.,89.,peak.y);
    float m=vFogDepth*fogDensity*(1.-high*.598);
    float distanceFade=smoothstep(367.,503.,vFogDepth);
    // The crown draws over the sky. At great distances reveal the sky
    // itself, including the cloud behind the summit. A solid fog-coloured
    // peak would remain conspicuous on a completely misted-in morning.
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-m*m));
    gl_FragColor.a=(1.-distanceFade)*(1.-smoothstep(1.12,2.47,m));
  #else
    #include <fog_fragment>
  #endif
`;

export function highlands(seed){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,
    transparent:true,forceSinglePass:true,depthWrite:true});
  const flakes={value:null},iceLevel={value:51};
  mat.customProgramCacheKey=()=> 'Alder · mountain mist';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{flakes,iceLevel});
    shader.vertexShader='varying vec3 peak;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n peak=position;');
    shader.fragmentShader='uniform sampler2D flakes; uniform float iceLevel; varying vec3 peak;\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+strata)
      .replace('#include <fog_fragment>',mist);
  };
  const mesh=new T.Mesh(geology(seed),mat);
  mesh.name='Outer mountains';mesh.renderOrder=-2;
  function update(w,light){
    flakes.value=light.clouds;
    iceLevel.value=w.season==='winter'?29:w.season==='summer'?59:49;
  }
  return {mesh,update,dispose(){
    mesh.removeFromParent();mesh.geometry.dispose();mat.dispose();
  }};
}
