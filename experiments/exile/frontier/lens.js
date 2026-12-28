// High only. One linear-light colour buffer and its depth texture. The lens
// is applied to the scene, before the DOM. A resize never resamples the UI.
import * as T from '../../kitchen/vendor/r187/three.module.js';

const vertexShader=`
varying vec2 st;
void main(){
  st=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
}`;
const fragmentShader=`
varying vec2 st;
uniform sampler2D colour,depth;
uniform vec2 planes,pixel;
uniform vec4 inverseLens;
uniform float focus,blur,contact,veil;
const vec3 lumaWeights=vec3(.2126,.7152,.0722);
float rangeAt(vec2 q){
  float d=texture2D(depth,q).r;
  return (planes.x*planes.y)/mix(planes.y,planes.x,d);
}
vec3 positionAt(vec2 q){
  float z=rangeAt(q);
  return vec3(((2.*q-1.)+inverseLens.zw)*inverseLens.xy*z,-z);
}
// Reconstruct a tangent on this surface, including near a depth break.
// The inverse lens retains the off-axis shift in portraits and dialogue.
vec3 tangentAt(vec2 axis,vec3 p){
  vec3 a=positionAt(st+axis)-p;
  vec3 b=p-positionAt(st-axis);
  return abs(a.z)<abs(b.z)?a:b;
}
// A small world-space hemisphere at each visible point. Occlusion fades
// beyond the radius so distant walls never darken a nearby silhouette.
float obscurance(vec3 p,float phase){
  float z=-p.z;
  if(z>58.)return 0.;
  vec3 n=cross(tangentAt(vec2(pixel.x,0.),p),tangentAt(vec2(0.,pixel.y),p));
  n*=inversesqrt(max(dot(n,n),1e-22));
  float radius=clamp(z*.083,.095,.98);
  vec2 extent=radius*.5/(inverseLens.xy*z);
  float sum=0.;
  vec2 dir=vec2(cos(phase),sin(phase));
  for(int i=0;i<16;i++){
    float len=(float(i)+.58)/16.;
    vec2 sampleAt=st+dir*len*extent;
    vec3 v=positionAt(sampleAt)-p;
    float d2=dot(v,v);
    float weight=max(0.,1.-d2/(radius*radius));
    float facing=max(0.,(dot(n,v)-.00068*z)*inversesqrt(d2+1e-7)-.062);
    sum+=weight*weight*facing;
    dir=mat2(-.7373688,.6754903,-.6754903,-.7373688)*dir;
  }
  return min(.54,sum*.23)*(1.-smoothstep(18.,58.,z));
}
vec3 aperture(vec3 base,float z,float phase){
  // Preserve the whole face and the work in the speaker's hands. Defocus
  // only the far background. Reject foreground taps at hair and fingers.
  if(focus<=0.||z<focus*1.42)return base;
  float amount=smoothstep(1.42,4.2,z/focus);
  vec2 radius=pixel*(1.+blur*amount);
  vec2 v=vec2(cos(phase),sin(phase));
  vec3 total=base;
  float count=1.;
  for(int i=0;i<14;i++){
    vec2 q=st+v*sqrt((float(i)+.5)/14.)*radius;
    float ok=smoothstep(1.28,1.82,rangeAt(q)/focus);
    total+=texture2D(colour,q).rgb*ok;
    count+=ok;
    v=mat2(-.7373688,.6754903,-.6754903,-.7373688)*v;
  }
  return mix(base,total/count,clamp(amount*3.,0.,1.));
}
void main(){
  vec3 p=positionAt(st);
  vec3 source=texture2D(colour,st).rgb;
  float phase=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float cavity=obscurance(p,phase)*contact;
  vec3 lit=aperture(source,-p.z,phase);
  float y=dot(lit,lumaWeights);
  lit*=1.-cavity*mix(1.,.38,smoothstep(.21,.91,y));
  // Bright skylight and flame scatter very slightly outside their cores.
  vec3 wide=textureLod(colour,st,4.).rgb;
  vec3 nearLight=textureLod(colour,st,2.).rgb;
  lit+=veil*(wide*smoothstep(.28,.94,dot(wide,lumaWeights))+.54*nearLight*smoothstep(.38,1.04,dot(nearLight,lumaWeights)));
  // A soft shoulder retains warm colours above diffuse white.
  vec3 spill=max(lit-.64,vec3(0.));
  lit=min(lit,vec3(.64))+.36*spill/(.36+spill);
  gl_FragColor=vec4(lit,1.);
  #include <colorspace_fragment>
}`;

export function lensPass(renderer){
  const half=renderer.extensions.has('EXT_color_buffer_float');
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const scene=new T.Scene(),size=new T.Vector2();
  const u={
    colour:{value:null},depth:{value:null},pixel:{value:new T.Vector2()},
    planes:{value:new T.Vector2()},inverseLens:{value:new T.Vector4()},
    focus:{value:0},blur:{value:0},contact:{value:1.04},veil:{value:.073},
  };
  const material=new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,
    depthTest:false,depthWrite:false,toneMapped:false});
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const face=new T.Mesh(geo,material);
  face.frustumCulled=false;
  scene.add(face);
  let target;
  function surface(x,y){
    if(target&&target.width===x&&target.height===y)return;
    target?.dispose();
    target=new T.WebGLRenderTarget(x,y,{
      depthTexture:new T.DepthTexture(x,y,T.UnsignedIntType),
      type:half?T.HalfFloatType:T.UnsignedByteType,
      minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,
      samples:x*y<=2304000?Math.min(4,renderer.capabilities.maxSamples):0,
    });
    u.colour.value=target.texture;u.depth.value=target.depthTexture;
    u.pixel.value.set(1/x,1/y);u.blur.value=Math.min(5.1,y*.0045);
  }
  function render(world,view,distance){
    renderer.getDrawingBufferSize(size);
    surface(size.x,size.y);
    const p=view.projectionMatrix.elements;
    u.planes.value.set(view.near,view.far);u.inverseLens.value.set(1/p[0],1/p[5],p[8],p[9]);
    u.focus.value=distance;
    const original=renderer.getRenderTarget(),reset=renderer.info.autoReset;
    try{
      renderer.setRenderTarget(target);
      renderer.render(world,view);
      renderer.info.autoReset=false;
      renderer.setRenderTarget(original);
      renderer.render(scene,camera);
    }finally{
      renderer.info.autoReset=reset;
      renderer.setRenderTarget(original);
    }
  }
  return {render,dispose(){target?.dispose();geo.dispose();material.dispose();}};
}
