import * as T from '../../kitchen/vendor/r187/three.module.js';
import { mulberry32 } from '../../kit/seed.js';
import { hour, light } from './mechanics.js';
import { clamp, ramp, noise } from './valley.js';
import { LOOKS } from './land.js';
import { exposure } from './art/surfaces.js';

// Sample each noise row once. Interpolate between those rows to close the
// vertical seam. The valley and the sea upload separate textures from the
// same immutable sky, so neither has to regenerate it on a scene change.
const n=256;
let skyData;
function skyTexture(){
  skyData??=paintSky();
  const tex=new T.DataTexture(skyData,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}

function paintSky(){
  const data=new Uint8Array(n*n*4),rng=mulberry32(97173);
  const finest=72;
  const band=new Float64Array(n*n),rows=new Float64Array((2*finest+1)*n);
  function layer(f,seed,weight){
    for(let j=-f;j<=f;j++)for(let x=0;x<n;x++){
      const u=x/n;
      rows[(j+f)*n+x]=noise(u*f,j,seed)*(1-u)+noise(u*f-f,j,seed)*u;
    }
    for(let y=0;y<n;y++){
      const v=y/n,j=Math.floor(v*f),a=ramp(0,1,v*f-j),lo=j*n,hi=lo+f*n;
      for(let x=0;x<n;x++){
        const top=rows[hi+x]*(1-a)+rows[hi+n+x]*a;
        const bottom=rows[lo+x]*(1-a)+rows[lo+n+x]*a;
        band[y*n+x]+=weight*(top*(1-v)+bottom*v);
      }
    }
  }
  layer(9,121,.53);layer(18,54,.27);layer(36,41,.14);layer(finest,98,.06);
  for(let i=0;i<n*n;i++) {
    data[i*4]=255*band[i];
    data[i*4+1]=rng()<.018?Math.floor(255*rng()):0;
    data[i*4+3]=255;
  }
  band.fill(0);layer(5,73,1);
  for(let i=0;i<n*n;i++)data[i*4+2]=255*band[i];
  return data;
}
const vertexShader=`
varying vec3 dir;
void main(){
 dir=position;
 vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
 gl_Position=clip.xyww;
}`;
const fragmentShader=`
varying vec3 dir;
uniform sampler2D cloud;
uniform float time,day,storm;
uniform vec3 zenith,horizon,sunDir,moonDir,tint;
void main(){
 vec3 n=normalize(dir);
 float h=max(0.,n.y);
 float angle=max(0.,dot(n,sunDir));
 float luna=max(0.,dot(n,moonDir));
 float up=pow(smoothstep(.0,.916,h),.339);
 vec3 c=mix(horizon,zenith,up);
 // Warm forward scattering close to the disc. Keep the rim readable
 // through high thin cloud, but let the thicker cloud hide it.
 float disc=smoothstep(.99956,.99973,angle);
 float glare=.093*pow(angle,8.)+.316*pow(angle,54.)+.486*pow(angle,371.);
 float dusk=smoothstep(-.28,.17,sunDir.y);
 c+=tint*(glare+disc*1.57)*dusk*(1.-.69*storm);
 if(day<.64){
   float stars=texture2D(cloud,n.xz/(.61+h)*1.387).g;
   c+=vec3(.946,.899,.838)*stars*stars*(1.-smoothstep(.14,.571,day))*smoothstep(.11,.49,h);
   float glow=.056*pow(luna,57.)+.103*pow(luna,426.);
   if(luna>.99951){
     // Project the Sun onto the visible lunar hemisphere. The lit side
     // of the crescent always points towards it as the phase changes.
     vec3 radial=(n-moonDir*luna)/.024;
     float radius=dot(radial,radial);
     vec3 face=radial-moonDir*sqrt(max(0.,1.-radius));
     float lit=smoothstep(-.087,.063,dot(face,sunDir));
     glow+=(.071+.852*lit)*(1.-smoothstep(.887,1.094,radius));
   }
   c+=vec3(.624,.741,.981)*glow*(1.-day);
 }
 vec2 coord=n.xz/max(.16,h+.085);
 vec2 drift=vec2(-time*.00131,time*.0003);
 vec2 uv=coord*.147+drift;
 vec3 a=texture2D(cloud,uv).rgb;
 vec3 b=texture2D(cloud,coord*.59+vec2(time*.00061,.0)).rgb;
 float cloudiness=a.r+.223*(b.r-.459)+.18*(a.b-.44)+.255*storm;
 float opacity=smoothstep(.49,.732,cloudiness)*smoothstep(.037,.236,h);
 float sunward=texture2D(cloud,uv+sunDir.xz*.022).r;
 float ridge=clamp(.47+2.81*(a.r-sunward)+.384*(b.r-.51),0.,1.);
 vec3 base=mix(zenith,horizon,.591)*(.699+.156*day);
 vec3 white=mix(mix(horizon,tint,.201+angle*.312),vec3(1.,.987,.951),day*.369)*(.56+.47*day);
 vec3 puff=mix(base,white,ridge);
 float silver=pow(angle,26.)*(1.-smoothstep(.49,.661,cloudiness))*2.76;
 puff+=tint*silver*dusk;
 puff*=mix(vec3(1.),vec3(.56,.594,.693),storm);
 c=mix(c,puff,opacity*.953);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

function shadowAt(texture,x,z){
  const {width,data}=texture.image;
  x=x*width-.5;z=z*width-.5;
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,mask=width-1;
  const a=(j&mask)*width,b=((j+1)&mask)*width,l=i&mask,r=(i+1)&mask;
  const lo=data[(a+l)*4]*(1-u)+data[(a+r)*4]*u;
  const hi=data[(b+l)*4]*(1-u)+data[(b+r)*4]*u;
  return ramp(.442,.69,((1-v)*lo+v*hi)/255);
}
export function atmosphere(scene,seed){
  const clouds=skyTexture();
  const uniforms={
    cloud:{value:clouds},time:{value:0},day:{value:0},storm:{value:0},
    zenith:{value:new T.Color()},horizon:{value:new T.Color()},sunDir:{value:new T.Vector3()},
    moonDir:{value:new T.Vector3()},tint:{value:new T.Color()}
  };
  const sky=new T.Mesh(new T.SphereGeometry(430,32,16),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,depthTest:true,vertexShader,fragmentShader,
  }));
  sky.renderOrder=6;
  const hemi=new T.HemisphereLight(0xfbefd9,0x6a6a74,1.6);
  const sun=new T.DirectionalLight(0xffe2bf,2.2);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  const sc=sun.shadow.camera;
  Object.assign(sc,{left:-26,right:26,top:26,bottom:-26,near:1,far:157});
  sc.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.033;sun.shadow.radius=2.2;
  const fire=new T.PointLight(0xff8b38,12,12,2);
  const torch=new T.PointLight(0xffbc70,0,10,2);
  const fog=scene.fog=new T.FogExp2(0xeac797,.0095);
  scene.add(sky,sun,hemi,sun.target,fire,torch);
  const night=new T.Color(0x101d39),twilight=new T.Color(0xffbc81),darkFog=new T.Color(0x3a5071),temp=new T.Color();
  const cloudMap=new T.Vector4(),shadeDirection=new T.Vector3(),east=new T.Vector3(),north=new T.Vector3();
  const result={sun:sun.color,dir:uniforms.sunDir.value,fog:fog.color,zenith:uniforms.zenith.value,
    clouds,cloudMap,shadeDirection,look:'river',power:1};
  function update(w,p,camera,time,look,quality,byFire,portrait,reduced=false,movement){
    const detailed=quality==='high';
    sun.castShadow=quality!=='light';
    const resolution=detailed?2048:1024;
    if(resolution!==sun.shadow.mapSize.x||!sun.castShadow&&sun.shadow.map){
      sun.shadow.map?.dispose();
      sun.shadow.map=null;
      sun.shadow.mapSize.set(resolution,resolution);
      sun.shadow.normalBias=detailed?.017:.033;
      sun.shadow.radius=detailed?3.8:2.2;
    }
    const set=LOOKS[look]||LOOKS.river;
    const h=hour(w),t=(h-6)/12*Math.PI,day=light(w),power=day*.82+.18;
    exposure(scene,w,power);
    const storm=w.weather==='storm'?1:w.weather==='snow'||w.weather==='rain'?.67:0;
    const lowSun=1-ramp(.04,.62,Math.abs(Math.sin(t)));
    const season=w.season==='winter'?-.107:w.season==='summer'?.107:0;
    const dir=result.dir.set(Math.cos(t)*.88,Math.sin(t)+season,-.34-.23*Math.sin(t)).normalize();
    const moonAngle=t+Math.PI-((w.day??1)+w.dayTime/w.dayLength)*2*Math.PI/29.53;
    const moon=uniforms.moonDir.value.set(Math.cos(moonAngle),Math.sin(moonAngle),-.286+season).normalize();
    const moonlight=clamp(.5-.5*dir.dot(moon),0,1)*ramp(-.05,.27,moon.y);
    const nightFactor=1-ramp(.03,.43,day);
    const haze=w.weather==='mist'?.005:0;
    fog.density=(quality==='light'?.0094:.0058)+haze+storm*.007+nightFactor*.004;
    fog.color.set(set.haze).lerp(twilight,lowSun*.54).lerp(temp.set(0x838a9a),storm*.8).lerp(darkFog,nightFactor);
    sky.position.copy(camera.position);
    uniforms.time.value=reduced?0:time;uniforms.day.value=power;uniforms.storm.value=storm;
    uniforms.zenith.value.set(set.zenith).lerp(temp.set(0x665f7b),storm*.52).lerp(night,nightFactor);
    uniforms.horizon.value.copy(fog.color);
    uniforms.tint.value.set(set.sun).lerp(twilight,lowSun*.5).lerp(temp.set(0x8da0c4),nightFactor);
    hemi.color.set(set.sky).lerp(uniforms.zenith.value,.076).lerp(temp.set(0x90a5ce),nightFactor);
    hemi.groundColor.set(set.shade).lerp(temp.set(0x536080),nightFactor);
    hemi.intensity=(1.32+day*.523)*(1-storm*.16);
    sun.color.set(set.sun).lerp(twilight,lowSun*.46).lerp(temp.set(0x789bde),nightFactor);
    const high=ramp(-.08,.148,dir.y),timeOfDay=uniforms.time.value;
    const drift=.147/Math.max(.16,dir.y+.085);
    const u=dir.x*drift-timeOfDay*.00131,v=dir.z*drift+timeOfDay*.0003;
    const veil=shadowAt(clouds,p.x*.00181+u,p.z*.00181+v);
    cloudMap.set(u,v,.294*(1-storm)*high,veil);
    const beam=(1.35+day*1.96)*high*(1-.36*veil)*(1-storm*.654);
    sun.intensity=beam+nightFactor*(.416+.613*moonlight);
    if(detailed){
      const gain=day*(1.-.73*storm);
      hemi.groundColor.lerp(temp.set(0xb4916c),gain*.32);
      hemi.intensity*=1.-gain*.14;
      sun.intensity*=1.+gain*.27;
    }
    // The same atlas serves sunlight and moonlight. Switch directions
    // during blue hour, while direct illumination is near zero.
    shadeDirection.copy(high<.021?moon:dir);
    shadeDirection.y=Math.max(.357,shadeDirection.y);
    shadeDirection.normalize();
    // Keep the directional shadow grid fixed in light space while walking.
    east.set(shadeDirection.z,0,-shadeDirection.x).normalize();
    north.crossVectors(shadeDirection,east);
    const target=sun.target.position.set(p.x,p.y||0,p.z),cell=52/sun.shadow.mapSize.x;
    const a=target.dot(east),b=target.dot(north);
    target.addScaledVector(east,Math.round(a/cell)*cell-a);
    target.addScaledVector(north,Math.round(b/cell)*cell-b);
    sun.position.copy(target).addScaledVector(shadeDirection,69);
    if(byFire){
      fire.position.copy(byFire);fire.position.y+=1.05;
      fire.intensity=(13+Math.sin(timeOfDay*16)+Math.sin(timeOfDay*5)*.8)*(1-.39*day);
    }else fire.intensity=0;
    if(portrait){
      // Soft reflected light keeps eyes visible underneath a hood or hat.
      torch.position.copy(camera.position);
      const distance=camera.userData.speakerDistance;
      const close=movement?.closeup??Number(!!distance);
      torch.position.y+=.43-.151*close;
      if(portrait!=='talk'){
        // Broad daylight from one side retains the form of a turned face.
        const axis=camera.matrixWorld.elements;
        torch.position.x-=.47*axis[0];torch.position.z-=.47*axis[2];
      }
      // Keep the reflected exposure stable as a wall brings the camera in.
      const fill=close?1-close+close*clamp((distance-.11)/2.14,.171,1.13)**2*(.944-.247*day):1;
      torch.color.set(0xffecd7);
      torch.intensity=(portrait==='talk'?15.5*fill:5.8-.32*day)*(movement?.portrait??1);
    }else{
      torch.position.set(p.x,(p.y||0)+1.62,p.z);torch.color.set(0xffbc70);torch.intensity=nightFactor*6.35;
    }
    Object.assign(result,{look,power:power*(1-storm*.31),camera,quality,reduced});
    return result;
  }
  return {update,sun,dispose(){
    for(const obj of [sky,hemi,sun,sun.target,fire,torch])obj.removeFromParent();
    sky.geometry.dispose();sky.material.dispose();clouds.dispose();sun.shadow.dispose();
  }};
}
