import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { TIDE_X, seaFlow, tideLevel } from '../tidewater.js';
import { SOUNDINGS, soundings } from './depths.js';
import { sat } from './forms.js';
import { waves } from './ripples.js';

// A metre per texel over the chart. Red is the actual seabed height.
// Green records breakwaters, rock and timber. The sampler clamps in deep
// water so the island contours never repeat out on the horizon.
function sounding(map,seed){
  const n=SOUNDINGS,h=n/2,data=new Uint8Array(n*n*4);
  const heights=soundings(map,seed);
  for(const i of map.islands){
    const a=i.x-TIDE_X+h,b=i.z+h;
    for(let v=b-65;v<=b+65;v++)for(let u=a-65;u<=a+65;u++){
      const k=u+n*v;
      data[4*k]=Math.round(255*sat((heights[k]+560)/700));
      if(i.id==='salt')data[4*(u+n*v)+2]=255;
    }
  }
  function mask(x,z,r,intensity){
    const a=x-TIDE_X+h,b=z+h,R=Math.ceil(r+3);
    for(let v=Math.floor(b-R);v<=Math.ceil(b+R);v++)for(let u=Math.floor(a-R);u<=Math.ceil(a+R);u++){
      const dx=u+.5-a,dz=v+.5-b;
      const p=4*(u+n*v)+1;
      data[p]=Math.max(data[p],intensity*sat(.71+(r-Math.sqrt(dx*dx+dz*dz))*.26));
    }
  }
  for(const rock of map.rocks)mask(rock.x,rock.z,rock.radius,255);
  for(const i of map.islands)for(let k=-6;k<=6;k+=2)mask(i.pier.x+k*i.s,i.pier.z+k*i.c,2.614,151);
  const texture=new T.DataTexture(data,n,n);
  texture.magFilter=texture.minFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

const vertexShader=`
uniform float age,amplitude;
varying vec2 chart;
varying vec3 view;
varying vec2 slope;
void main(){
  chart=position.xz+modelMatrix[3].xz-vec2(${TIDE_X}.0,0.);
  float beat=dot(chart,vec2(.68,.414))+age*1.858;
  float swell=dot(chart,vec2(-.249,.563))-age*1.491;
  float rip=dot(chart,vec2(-1.07,.56))+age*2.173;
  vec3 pos=position;
  float scale=amplitude*(1.-smoothstep(28.,109.,length(position.xz)));
  pos.y+=scale*(.064*sin(beat)+.051*sin(swell)+.025*sin(rip));
  slope=scale*(.064*cos(beat)*vec2(.68,.414)+.051*cos(swell)*vec2(-.249,.563)+.025*cos(rip)*vec2(-1.07,.56));
  view=cameraPosition-modelMatrix[3].xyz-pos;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`;

const fragmentShader=`
uniform sampler2D depthMap,ripple;
uniform vec3 sunDir,sunTint,horizon;
uniform vec2 wind;
uniform float age,level,power,density,storm;
uniform bool lightMode;
uniform vec4 hulls[3];
uniform int ships;
varying vec2 chart;
varying vec3 view;
varying vec2 slope;
float cap(float v){return clamp(v,0.,1.);}
void main(){
  vec2 uv=chart/${SOUNDINGS}.+.5;
  vec3 bed=texture2D(depthMap,uv).rgb;
  float depth=level+5.6-7.*bed.r;
  float range=length(view);
  vec3 eye=view/max(.01,range);
  vec2 drift=wind*age;
  vec3 a=texture2D(ripple,chart*vec2(.042,.096)-drift*.0018).rgb;
  vec3 b=texture2D(ripple,chart.yx*vec2(.157,.107)-drift.yx*.0038).rgb;
  float wave=(a.r-.5)*.64+(b.g-.5)*.41+(a.b-.5)*.33;
  vec3 fine=vec3(.5);
  if(range<87.){
    vec2 detailUV=mat2(.843,.362,-.318,.453)*chart+.064*vec2(a.r,b.g)-drift*.022;
    fine=texture2D(ripple,detailUV).gba;
  }
  float chip=fine.r*.51+fine.g*.91+fine.b*.28-.85;
  float fade=1.-smoothstep(20.,126.,range);
  vec2 capillary=vec2(a.g+b.r-1.,a.b+b.g-1.)*(.153+.152*storm)+.146*(fine.xy-.5);
  vec3 normal=normalize(vec3(-slope.x+capillary.x*fade,1.,-slope.y+capillary.y*fade));
  float reflectivity=.029+.513*pow(1.-cap(dot(eye,normal)),3.84);
  float sun=max(0.,dot(normal,normalize(eye+sunDir)));
  float sunUp=smoothstep(.038,.23,sunDir.y);
  vec3 deep=mix(vec3(.009,.096,.136),vec3(.012,.054,.083),storm);
  vec3 reef=mix(vec3(.038,.306,.301),vec3(.045,.207,.241),storm);
  vec3 sand=mix(vec3(.307,.517,.456),vec3(.54,.627,.49),bed.b);
  vec3 body=mix(deep,reef,cap(1.-depth*.182+.114*wave+.52*bed.g));
  body=mix(body,sand,cap(1.-depth*.679+.134*wave)*.826);
  body*=power*(.956+.215*wave+.32*normal.z+.07*chip);
  float dark=bed.g;
  if(!lightMode&&range<125.){
    vec3 wall=texture2D(depthMap,uv-eye.xz*(.009+.014*(1.-eye.y))).rgb;
    dark+=.52*wall.g+.302*smoothstep(.721,.893,wall.r);
  }
  vec3 sky=mix(horizon,vec3(.097,.29,.393)*power,cap(eye.y*1.19));
  vec3 colour=mix(body,sky,reflectivity);
  float glint=pow(sun,63.)*.105+pow(sun,187.)*.602+pow(sun,846.)*2.376;
  colour+=sunTint*(sunUp*(1.-storm*.69)*glint*(.227+.91*fine.g));
  colour*=1.-.32*cap(dark);
  // Narrow wash, a broken breaker line and stone spray.
  float wash=.65*(1.-smoothstep(.031,.31,depth+.19*wave+.103*chip));
  float washLine=abs(fract(depth*.963+wave*.39-age*.166)-.49);
  wash+=cap(.926-depth)*(.21+.649*(1.-smoothstep(.016,.146,washLine)));
  wash+=smoothstep(.398,.687,bed.g+.36*wave+.19*chip)*.829;
  wash+=storm*.62*smoothstep(.229,.532,wave);
  for(int i=0;i<3;i++){
    if(i>=ships)break;
    vec4 ship=hulls[i];
    vec2 d=chart-ship.xy;
    if(dot(d,d)<532.){
      float c=cos(ship.z),s=sin(ship.z);
      vec2 p=vec2(-c*d.x-s*d.y,s*d.x-c*d.y);
      float speed=cap(abs(ship.w)*.191);
      float aft=clamp(-p.y,0.,21.);
      float along=1.-smoothstep(3.1,4.1,abs(p.y));
      float abeam=1.38*(1.-.067*p.y*p.y);
      float beam=abs(p.x);
      float hull=beam-abeam;
      float bow=along*(1.-smoothstep(.067,.511,abs(hull+.26*wave+.21*chip)));
      float foam=abs(beam-1.214-aft*.224-.44*wave-.371*chip);
      float tail=smoothstep(0.,2.7,aft)*(1.-smoothstep(2.,20.,aft));
      float churn=tail*cap(1.-.32*beam)*(.31+.84*b.b+.731*chip);
      float pulse=.843+.157*sin(aft*4.84-age*5.52+beam*1.864);
      wash+=bow*(.14+.91*speed)+speed*tail*pulse*(1.-smoothstep(.04,.526,foam))+speed*churn;
      float stern=cap(1.39-.68*beam-.72*abs(p.y+3.44)+.44*wave);
      colour*=1.-.74*cap(along*(1.-smoothstep(-.59,.666,hull))+stern);
    }
  }
  float bubbles=smoothstep(.202,.683,wash+.663*(b.b-.587)+.181*(a.g-.5)+.94*chip);
  float broken=cap(wash)*(.19+.72*bubbles)*cap(.842+.67*chip);
  colour=mix(colour,vec3(.797,.937,.899)*power,broken);
  float mist=1.-exp(-density*density*range*range);
  gl_FragColor=vec4(mix(colour,horizon,max(mist,smoothstep(233.,383.,range))),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// A non-uniform grid follows the camera. The wave phases, foam and soundings
// stay in world space. Most triangles lie inside the nearest 30 metres.
function grid(n){
  const geometry=new T.PlaneGeometry(2,2,n,n);
  const p=geometry.attributes.position;
  const stretch=q=>q*n*.238+q**5*442;
  for(let i=0;i<p.count;i++)p.setXYZ(i,stretch(p.getX(i)),0,-stretch(p.getY(i)));
  geometry.deleteAttribute('normal');geometry.deleteAttribute('uv');
  return geometry;
}

export function seaSurface(scene,map,seed){
  const depthMap=sounding(map,seed),ripple=waves();
  const large=grid(112),small=grid(64);
  const hulls=Array.from({length:3},()=>new T.Vector4());
  const u={age:{value:0},amplitude:{value:1},storm:{value:0},level:{value:0},power:{value:1},density:{value:.005},
    depthMap:{value:depthMap},ripple:{value:ripple},sunDir:{value:new T.Vector3(.33,.8,-.38).normalize()},
    wind:{value:new T.Vector2()},horizon:{value:new T.Color(0xb5dadb)},sunTint:{value:new T.Color(0xffe2ad)},
    lightMode:{value:false},hulls:{value:hulls},ships:{value:0}};
  const material=new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,side:T.DoubleSide});
  const sea=new T.Mesh(large,material),flow={};
  sea.name='Tidewater · sea';sea.frustumCulled=false;
  scene.add(sea);
  return {
    update(w,p,camera,time,quality,opts){
      const lit=opts.lit,light=quality==='light';
      sea.geometry=light?small:large;
      const level=tideLevel(w),storm=w.weather==='storm'?1:w.weather==='rain'?.45:0;
      sea.position.set(camera.position.x,level,camera.position.z);
      u.level.value=level;u.age.value=opts.reduced?0:time;
      u.storm.value=storm;u.amplitude.value=opts.reduced?0:1+.57*storm;
      u.lightMode.value=light;
      seaFlow(w,p.x,p.z,flow);
      u.wind.value.set(flow.windX,flow.windZ);
      if(lit){
        u.sunDir.value.copy(lit.dir);u.sunTint.value.copy(lit.sun);
        u.horizon.value.copy(lit.fog);u.power.value=lit.power;
      }
      u.density.value=scene.fog?.density??.005;
      let n=0;
      if(opts.actors)for(const obj of opts.actors.values()){
        if(!obj.visible||!obj.userData.sloop)continue;
        hulls[n++].set(obj.position.x-TIDE_X,obj.position.z,Math.PI-obj.rotation.y,obj.userData.speed??0);
        if(n===hulls.length)break;
      }
      u.ships.value=n;
    },
    dispose(){
      sea.removeFromParent();large.dispose();small.dispose();
      material.dispose();ripple.dispose();depthMap.dispose();
    }
  };
}
