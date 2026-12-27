// One batch for soft particles, one for surface ribbons and projectiles.
// Both have fixed capacity. A long storm or a crowded raid cannot leave new
// meshes, timers or unbounded trails in the scene.
import * as T from '../../../kitchen/vendor/r187/three.module.js';

export const ink = hex => new T.Color(hex);
export const HAZE=0, SPARK=1, FLAKE=2, FIRE=3;

const vertexShader=`
  uniform float pixels;
  attribute vec4 shade;
  attribute vec2 sprite;
  varying vec4 vTint;
  varying float shape;
  void main(){
    vec4 eye=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*eye;
    float size=clamp(sprite.x*pixels/max(.02,-eye.z),1.25,174.);
    gl_PointSize=size;
    shape=sprite.y;
    vTint=vec4(shade.rgb,shade.a*smoothstep(.07,.78,-eye.z));
  }
`;
const fragmentShader=`
  varying vec4 vTint;
  varying float shape;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float d=dot(q,q);
    float alpha=1.-smoothstep(.08,1.,d);
    vec3 c=vTint.rgb;
    if(shape<.5) {
      float n=sin(q.x*9.+q.y*3.)*cos(q.y*7.-q.x*4.);
      alpha=pow(max(0.,1.-d),2.)*(.83+.17*n);
    } else if(shape<1.5) {
      alpha=.54*alpha+.46*(1.-smoothstep(.042,.14,d));
    } else if(shape<2.5) {
      alpha=1.-smoothstep(.26,.92,d);
    } else {
      float a=(q.x+.094*sin(q.y*5.))*(1.53-.67*q.y);
      d=a*a+q.y*q.y;
      alpha=1.-smoothstep(.03,.83,d);
      c=mix(c,vec3(1.,.80,.176),smoothstep(-.36,.46,q.y));
    }
    gl_FragColor=vec4(c,alpha*vTint.a);
    #include <colorspace_fragment>
  }
`;

function attribute(geo,key,n,size) {
  const a=new T.BufferAttribute(new Float32Array(n*size),size);
  a.setUsage(T.DynamicDrawUsage);
  geo.setAttribute(key,a);
  return a;
}
function batch(root,n,sprites) {
  const geo=new T.BufferGeometry();
  const pos=attribute(geo,'position',n,3), col=attribute(geo,sprites?'shade':'color',n,4);
  const detail=sprites?attribute(geo,'sprite',n,2):null;
  const material=sprites ?
    new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{pixels:{value:640}},transparent:true,depthWrite:false}) :
    new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
  const mesh=sprites?new T.Points(geo,material):new T.Mesh(geo,material);
  mesh.name=sprites?'Exile · air':'Exile · marks';
  mesh.frustumCulled=false;
  mesh.renderOrder=sprites?17:16;
  mesh.visible=false;
  if(sprites){
    const viewport=new T.Vector2();
    mesh.onBeforeRender=(renderer,scene,camera)=>{
      material.uniforms.pixels.value=.5*renderer.getDrawingBufferSize(viewport).y*camera.projectionMatrix.elements[5];
    };
  }
  root.add(mesh);
  let count=0;
  function push(x,y,z,c,alpha,size,kind){
    pos.setXYZ(count,x,y,z);
    col.setXYZW(count,c.r,c.g,c.b,alpha);
    if(sprites)detail.setXY(count,size,kind);
    count++;
  }
  function point(x,y,z,c,opacity,size,kind=HAZE) {
    if(count<n && opacity>.001 && size>0)push(x,y,z,c,opacity,size,kind);
  }
  function strip(x1,y1,z1,x2,y2,z2,x3,y3,z3,x4,y4,z4,c,a,b=a) {
    if(count+6>n)return;
    push(x1,y1,z1,c,a);push(x2,y2,z2,c,a);push(x3,y3,z3,c,b);
    push(x1,y1,z1,c,a);push(x3,y3,z3,c,b);push(x4,y4,z4,c,b);
  }
  const attrs=detail?[pos,col,detail]:[pos,col];
  function draw(){
    mesh.visible=count>0;
    geo.setDrawRange(0,count);
    if(count)for(const a of attrs){
      a.clearUpdateRanges();
      a.addUpdateRange(0,count*a.itemSize);
      a.needsUpdate=true;
    }
    count=0;
  }
  return {point,strip,draw,dispose(){mesh.removeFromParent();geo.dispose();material.dispose();}};
}

export function particles(scene,random){
  const air=batch(scene,1440,true), marks=batch(scene,12288,false);
  const pool=Array.from({length:264},()=>({age:0,life:0}));
  let cursor=0;
  function spawn(x,y,z,vx,vy,vz,gravity,c,opacity,size,grow,life,kind=HAZE) {
    const q=pool[cursor];
    cursor=(cursor+1)%pool.length;
    q.x=x;q.y=y;q.z=z;q.vx=vx;q.vy=vy;q.vz=vz;q.gravity=gravity;
    q.c=c;q.a=opacity;q.size=size;q.grow=grow;q.life=life;q.kind=kind;q.age=0;
  }
  function burst(x,y,z,c,count,speed,kind=SPARK) {
    const soft=kind===HAZE;
    for(let i=0;i<count;i++) {
      const a=random()*Math.PI*2,v=(.31+random()*.69)*speed;
      spawn(x,y,z,Math.sin(a)*v,(.3+random()*.86)*v,Math.cos(a)*v,
        soft?.296:9.8,c,soft?.41:.96,soft?.214:.077+random()*.084,soft?.42:-.043,
        (soft?.541:.201)+random()*.271,kind);
    }
  }
  function advance(dt) {
    for(const q of pool) {
      if(q.age>=q.life)continue;
      q.age+=dt;
      const t=Math.min(1,q.age/q.life);
      q.x+=q.vx*dt;
      q.y+=(q.vy-q.gravity*dt*.5)*dt;
      q.z+=q.vz*dt;
      q.vy-=q.gravity*dt;
      air.point(q.x,q.y,q.z,q.c,q.a*(1-t*t),q.size+q.grow*t,q.kind);
    }
  }
  function clear(){for(const q of pool)q.life=0;}
  return {
    point:air.point,strip:marks.strip,spawn,burst,clear,
    draw(dt){advance(dt);marks.draw();air.draw();},
    dispose(){marks.dispose();air.dispose();}
  };
}
