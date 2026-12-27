// The ground keeps its original mesh and vertex pigments. A small seamless
// relief texture adds stones and turf. A separate world map keeps the
// roads and the edges of the forest fixed when the detail repeats.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { ramp, clamp, waterLevel } from '../valley.js';
import { random, TAU } from './forms.js';
import { terrainMap } from './terrain-map.js';

const N=256;
const at=(x,z)=>(z&255)*N+(x&255);
const byte=x=>Math.round(clamp(x,0,1)*255);
function octave(h,n,k,r){
  const grid=Float32Array.from({length:n*n},()=>k*(r()-.5));
  for(let j=0;j<N;j++){
    const b=j*n/N,z=Math.floor(b),v=ramp(0,1,b-z);
    const a=z*n,c=(z+1)%n*n;
    for(let i=0;i<N;i++){
      const m=i*n/N,x=Math.floor(m),y=(x+1)%n,u=ramp(0,1,m-x);
      const lo=grid[a+x]*(1-u)+grid[a+y]*u;
      const hi=grid[c+x]*(1-u)+grid[c+y]*u;
      h[j*N+i]+=lo*(1-v)+hi*v;
    }
  }
}
function groundTexture(){
  const r=random('Alder · turf, shale and wagon ruts');
  const height=new Float32Array(N*N).fill(.49),fleck=new Float32Array(N*N).fill(.48);
  octave(height,6,.273,r);octave(height,19,.202,r);
  octave(height,44,.128,r);octave(height,96,.11,r);
  // Flat shale, pale quartz and a darker rim. Placement wraps at both
  // edges, including the gradient used for the light-facing side.
  for(let i=0;i<1194;i++){
    const x=N*r(),z=N*r(),angle=TAU*r(),c=Math.cos(angle),s=Math.sin(angle);
    const a=1.26+3.21*r()**4,b=a*(.46+.45*r()),v=.35+.43*r();
    const cut=.09*r();
    for(let j=-5;j<=5;j++)for(let l=-5;l<=5;l++){
      const dx=l+Math.floor(x)-x,dz=j+Math.floor(z)-z;
      const u=(dx*c-dz*s)/a,t=(dx*s+dz*c)/b;
      const d=u*u+t*t+cut*(u-t);
      if(d>1.4)continue;
      const k=at(Math.floor(x)+l,Math.floor(z)+j);
      height[k]+=.169-.225*d;
      fleck[k]=v-.221*d;
    }
  }
  // Fine cut stems read as straw on the road and grass in the pasture.
  for(let i=0;i<5980;i++){
    const x=N*r(),z=N*r(),a=TAU*(r()+.17*Math.cos(.046*x));
    const dx=Math.sin(a),dz=Math.cos(a),tone=r(),n=1+Math.floor(5*r());
    for(let j=0;j<n;j++){
      const k=at(Math.round(x+j*dx),Math.round(z+j*dz));
      fleck[k]=tone;
      height[k]+=(tone-.5)*.109;
    }
  }
  const data=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=j*N+i,p=4*k;
    data[p]=byte(height[k]+(r()-.5)*.117);
    data[p+1]=byte(.5+1.27*(height[at(i-1,j)]-height[at(i+1,j)]));
    data[p+2]=byte(.5+1.27*(height[at(i,j-1)]-height[at(i,j+1)]));
    data[p+3]=byte(fleck[k]);
  }
  const texture=new T.DataTexture(data,N,N);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
  return texture;
}

const pigments=`
varying vec4 land;
varying vec2 pathMask;
uniform sampler2D earth, relief, cloudCover;
uniform vec4 cloudMap;
uniform vec2 climate;
uniform vec3 glancing, wetSky;
uniform float breadth, shoulder, level;
vec3 earthColour(vec3 base,out float glaze) {
  vec2 loc=land.xz;
  vec2 uv=loc/breadth+.5;
  vec4 chart=texture2D(earth,uv);
  vec2 sun=glancing.xy;
  vec4 shadow=texture2D(earth,uv+sun/breadth);
  vec2 bearing=vec2(.846,.533);
  vec2 wide=vec2(dot(loc,bearing),dot(loc,bearing.yx*vec2(-1.,1.)));
  vec4 low=texture2D(relief,wide*.023);
  vec4 high=texture2D(relief,loc*.159+.049*(low.ra-.5));
  vec4 grain=texture2D(relief,wide*.418);
  float stone=pathMask.y;
  float road=max(pathMask.x,.78*chart.a);
  float dirt=max(road,stone);
  float rough=.674*(high.r-.5)+.231*(grain.r-.5);
  float facet=dot(high.gb-.5,normalize(sun+vec2(.001)));
  float turf=high.a-.5+.43*(grain.a-.5);
  float tone=1.+rough+.674*facet+.479*turf+.512*(low.r-.5);
  vec3 col=base*max(.24,tone);
  col*=1.+(1.-dirt)*(low.r-.49)*vec3(.72,.22,-.27);
  // Distance width tracks the lens. Narrow wheel marks gradually merge
  // with the walkable road when they would occupy less than a pixel.
  float abeam=chart.r*shoulder;
  float width=min(.44,.5*fwidth(abeam));
  float rut=abs(abeam-.765+.28*(low.r-.52)+.168*(high.r-.49));
  float pair=1.-smoothstep(.051,.248+width,rut);
  float rim=(1.-smoothstep(.131,.346+width,rut))*(1.-pair);
  float roadScale=1.-smoothstep(24.,62.,distance(cameraPosition,land.xyz));
  pair*=roadScale;
  rim*=roadScale;
  float ridge=(1.-smoothstep(.27,.63,abeam))*clamp(.83+.92*(low.r-.5),0.,1.);
  col*=vec3(1.)+vec3(.107,.104,.085)*rim-vec3(.341,.383,.374)*pair;
  col*=1.-vec3(.265,.105,.201)*ridge*(1.-climate.y*.81);
  // Roof edges, contact under rocks and tree roots, and a cooler patch
  // under the projected canopy survive with the shadow atlas disabled.
  float shade=clamp(shadow.b*(.91+.49*(low.r-.5)+.76*(high.r-.5))+.83*shadow.a,0.,1.);
  float sunshade=smoothstep(.442,.69,texture2D(cloudCover,loc*.00181+cloudMap.xy).r);
  // The directional light already carries the cloud overhead. Apply only
  // the difference to the more distant mountains and fields.
  col*=1.-(sunshade-cloudMap.w)*cloudMap.z*vec3(1.,.92,.71);
  col*=1.-vec3(.674,.627,.57)*chart.g;
  col*=1.-vec3(.478,.383,.237)*glancing.z*shade;
  col*=1.-vec3(.362,.262,.251)*chart.b*(.92+.46*rough);
  float water=1.-smoothstep(.012,.26,land.y-level+.14*rough);
  float wet=max(water,climate.x*(.82+.17*road));
  float pool=smoothstep(.48,.64,1.-low.r+rough*.66+pair*.115);
  col*=1.-vec3(.358,.319,.283)*wet;
  vec3 eye=normalize(cameraPosition-land.xyz);
  float fresnel=pow(1.-abs(eye.y),3.);
  glaze=wet*pool*land.w*(.108+.892*fresnel)*(.15+.31*dirt+.25*pair+.12*water);
  glaze*=1.-.69*shade;
  return col;
}`;

export function soil(seed){
  const chart=terrainMap(seed),relief=groundTexture();
  const uniform={
    earth:{value:chart.texture},relief:{value:relief},cloudCover:{value:relief},cloudMap:{value:new T.Vector4()},
    breadth:{value:chart.span},shoulder:{value:chart.reach},level:{value:0},
    climate:{value:new T.Vector2()},glancing:{value:new T.Vector3()},wetSky:{value:new T.Color()}
  };
  const material=new T.MeshLambertMaterial({vertexColors:true});
  material.customProgramCacheKey=()=> 'Alder ground 1';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniform);
    shader.vertexShader='varying vec4 land; varying vec2 pathMask;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        land=vec4(position,clamp((normal.y-.73)*4.,0.,1.));
        pathMask=uv;`);
    shader.fragmentShader=pigments+'\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float wetReflection;
        diffuseColor.rgb=earthColour(diffuseColor.rgb,wetReflection);`)
      .replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,wetSky,wetReflection);
        #include <opaque_fragment>`);
  };
  function update(w,lit){
    chart.update(w);
    const rain=w.weather==='rain'?.811:w.weather==='storm'?1:0;
    uniform.climate.value.set(rain,w.season==='winter'?1:0);
    uniform.level.value=waterLevel(w);
    uniform.wetSky.value.copy(lit.fog).multiplyScalar(lit.power*.774);
    const sun=lit.shadeDirection??lit.dir,d=3.81/Math.max(.516,Math.abs(sun.y));
    uniform.cloudCover.value=lit.clouds??relief;
    if(lit.cloudMap)uniform.cloudMap.value.copy(lit.cloudMap);
    const strength=(lit.quality==='light'?.97:.46)*lit.power;
    uniform.glancing.value.set(d*sun.x,d*sun.z,strength*(1-.43*rain));
    return chart.texture.version;
  }
  return {material,lane:chart.lane,update,dispose(){
    chart.texture.dispose();relief.dispose();material.dispose();
  }};
}
