// The same local plan drives the collision solver, shell and every station.
// Nothing in this module modifies the plan or reads simulation state directly.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { height } from '../interior.js';
import { Form, glow, paint } from './forms.js';
import { own } from './rig.js';
import { cavern } from './cavern.js';
import { halls } from './halls.js';
import { relics } from './relics.js';
import { chambers } from './chambers.js';
import { hearthRoom } from './hearth.js';
import { atmosphereDetails } from './air.js';

export function cutaway(base,focus) {
  const material=base.clone();
  material.customProgramCacheKey=()=> 'exile-cutaway-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTarget={value:focus};
    shader.vertexShader='varying vec3 vWall;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vWall = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
    `);
    shader.fragmentShader='varying vec3 vWall; uniform vec3 uTarget;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec2 offset = cameraPosition.xz - uTarget.xz;
        float lens = max(.001,length(offset));
        vec2 axis = offset / lens;
        vec2 relative = vWall.xz - uTarget.xz;
        float depth = dot(relative,axis);
        float lateral = abs(dot(relative,vec2(-axis.y,axis.x)));
        if(vWall.y > uTarget.y+.063 && depth > .258 && depth < lens+1.0
           && lateral < .574+depth*.71) discard;
      `);
  };
  return material;
}

// Bake pools of reflected colour once. Only the player's lantern is a moving
// point light. Every static lamp shares one small, soft additive point pass.
function illuminate(form,sources) {
  const a=form.xyz,b=form.color;
  for(const lamp of sources) {
    const {x,y,z,radius,r,g,b:blue}=lamp,range=radius*radius;
    for(let i=0;i<a.length;i+=3){
      const d=(a[i]-x)**2+(a[i+1]-y)**2+(a[i+2]-z)**2;
      if(d>=range)continue;
      const power=(1-d/range)**2*5.067/(1+.448*d);
      b[i]+=(.076+b[i])*power*r;
      b[i+1]+=(.072+b[i+1])*power*g;
      b[i+2]+=(.063+b[i+2])*power*blue;
    }
  }
}

function halos(group,lights) {
  const pos=[],col=[],seeds=[],samples=7,power=new T.BufferAttribute(new Float32Array(lights.length*samples),1);
  for(const s of lights){
    for(let i=0;i<samples;i++){
      const k=(i+1)*14.521+s.x*1.455+s.z*4.786;
      pos.push(s.x+(i?Math.sin(k)*1.211:0),s.y+(i?Math.cos(k*5)*.957:0),s.z+(i?Math.cos(k*7):0));
      col.push(s.r,s.g,s.b);
      seeds.push(i?1+Math.abs(k%13):0);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
  geo.setAttribute('power',power.setUsage(T.DynamicDrawUsage));
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    uniforms:{scale:{value:464},clock:{value:0}},
    vertexShader:`
      attribute float power,seed;
      uniform float clock;
      uniform float scale;
      varying vec4 v;
      void main(){
        vec3 q=position;
        if(seed>0.)q+=vec3(sin(clock*.32+seed),cos(clock*.66+seed),cos(clock*.37+seed*3.))*.268;
        vec4 p=modelViewMatrix*vec4(q,1.);
        float d=max(1.,-p.z);
        v=vec4(color,power*.221*smoothstep(1.1,2.9,d)*smoothstep(0.,1.,(29.-d)/19.));
        gl_Position=projectionMatrix*vec4(p.xyz+(-p.xyz/max(.01,length(p.xyz)))*.192,1.);
        if(seed>0.){
          v.a*=2.8+1.53*sin(clock*.64-seed);
          gl_PointSize=clamp(.021*scale/d,1.,5.);
          return;
        }
        gl_PointSize=clamp(scale/d,1.,243.);
      }`,
    fragmentShader:`
      varying vec4 v;
      void main(){
        float q=max(0.,1.-2.*length(gl_PointCoord-vec2(.5)));
        gl_FragColor=vec4(v.rgb,v.a*q*q);
        #include <colorspace_fragment>
      }`
  });
  const points=new T.Points(geo,material);
  points.name='Lamplight';
  points.onBeforeRender=renderer=>{material.uniforms.scale.value=renderer.domElement.height*1.434;};
  group.add(points);own(points,material);
  return t=>{
    material.uniforms.clock.value=t;
    for(let i=0;i<lights.length;i++){
      const glow=lights[i].power*(.941+.072*Math.sin(t*5.63+i*11));
      power.array.fill(glow,i*samples,(i+1)*samples);
    }
    power.needsUpdate=true;
  };
}

function atmosphere(group,site) {
  const home=site==='inn',crypt=site==='ruins';
  const fill=new T.HemisphereLight(home?0xd5e3eb:crypt?0x8cceda:0x85a9c9,home?0x995e43:0x79594d,home?1.433:.981);
  const key=new T.DirectionalLight(home?0xffdfac:0x8bc2da,home?.832:1.437);
  key.position.set(-3,5,-2);
  const torch=new T.PointLight(home?0xffdbad:0xffcb95,12.1,home?8.12:9.46,1.66);
  group.add(fill,key,torch);
  return torch;
}

const none=Object.freeze({});
export function interior(p) {
  const group=new T.Group(),cells=new Map(),sources=[],updates=[],roofs=[],focus=new T.Vector3();
  group.name='Exile · '+p.site;
  const home=p.site==='inn',target=new T.Vector3();
  const stone=cutaway(paint,target),emission=cutaway(glow,target);
  own(group,stone,emission);
  function cell(x,z) {
    const key=home?0:Math.floor((x+8)/16)+32*Math.floor((z+8)/16);
    let section=cells.get(key);
    if(!section){
      section={g:new Form(),f:new Form(),lit:new Form(),roof:new Form()};
      cells.set(key,section);
    }
    return section;
  }
  function light(x,y,z,color,radius) {
    const c=new T.Color(color),s={x,y,z,radius,r:c.r,g:c.g,b:c.b,power:1};
    sources.push(s);
    return s;
  }
  function mesh(form,name,material) {
    const object=new T.Mesh(form.geometry(.733),material);
    object.name=name;
    group.add(object);
    return object;
  }
  function add(form,name,x,y,z,yaw=0,unlit=false) {
    const object=mesh(form,name,unlit?emission:stone);
    object.position.set(x,y,z);
    object.rotation.y=yaw;
    return object;
  }
  const ctx={group,p,cell,add,light,update:fn=>updates.push(fn)};
  const finish=atmosphereDetails(ctx);
  if(home)hearthRoom(ctx);
  else {cavern(p,cell);halls(ctx);relics(ctx);chambers(ctx);}
  for(const {g,f,lit,roof} of cells.values()){
    for(const form of [g,f,roof])illuminate(form,sources);
    if(g.xyz.length)mesh(g,'Walls and furnishings',stone);
    if(f.xyz.length)mesh(f,'Floor',paint);
    if(lit.xyz.length)mesh(lit,'Lights',emission);
    if(roof.xyz.length)roofs.push(mesh(roof,'Vault',paint));
  }
  cells.clear();
  finish();
  // Closed galleries cannot see into the far third of the plan. Bound each
  // batch in world space once. Keep the culling horizon beyond the dense fog.
  const local=[];
  if(!home)for(const child of group.children){
    if(!child.isMesh)continue;
    child.geometry.computeBoundingBox();
    child.updateMatrix();
    local.push({object:child,bounds:child.geometry.boundingBox.clone().applyMatrix4(child.matrix)});
  }
  const shimmer=halos(group,sources);
  const torch=atmosphere(group,p.site);
  group.userData.update=({time=0,x=0,z=0,camera,active,reduced=false}={})=>{
    const y=height(p,x,z),t=reduced?0:time;
    focus.set(x,y,z);
    target.copy(focus).add(group.position);
    for(const item of local)item.object.visible=true;
    const showRoof=!camera||camera.position.y-y<(home?3.81:3.19);
    for(const roof of roofs)roof.visible=showRoof;
    const yaw=camera?.rotation?.y??0;
    torch.position.set(x+1.21*Math.cos(yaw)+.673*Math.sin(yaw),y+2.349,
      z-1.21*Math.sin(yaw)+.673*Math.cos(yaw));
    torch.intensity=home?4.093:7.714+.329*Math.sin(t*7.414)+.263*Math.sin(t*13.77);
    for(const update of updates)update(t,active||none,x,z,reduced);
    for(const item of local)if(item.object.visible&&item.bounds.distanceToPoint(focus)>29)item.object.visible=false;
    shimmer(t);
  };
  group.userData.update();
  return group;
}
