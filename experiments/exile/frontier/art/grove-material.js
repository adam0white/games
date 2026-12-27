// One repeating brush for leaf groups, vertical bark furrows and fine
// lichen. The pigment and wind stay attached to instance-local vertices.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { random, sat, TAU } from './forms.js';
import { leafStamps } from './sprigs.js';
import { partBranches } from './sightline.js';

export function brush(){
  const n=256,r=random('Upper Alder · bark and leaves');
  const bytes=new Uint8Array(n*n*4),shade=new Float32Array(n*n).fill(.514);
  for(let i=0;i<3873;i++){
    const x=r()*n,z=r()*n,a=r()*TAU,s=Math.sin(a),c=Math.cos(a);
    const d=1.4+r()*3.64,w=d*(.32+.34*r());
    const hue=.144+.728*r();
    for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++){
      const u=(s*k+c*j)/d,v=(c*k-s*j)/w;
      if(u*u+v*v>1)continue;
      const key=((Math.floor(z)+j)&255)*n+((Math.floor(x)+k)&255);
      shade[key]=hue+.119*v;
    }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(j*n+i)*4,x=i*TAU/n,y=j*TAU/n;
    const spine=14*x+1.68*Math.sin(4*x+.58*Math.sin(y))+.82*Math.sin(3*y+4*x);
    const ridge=.46*Math.sin(spine)+.26*Math.cos(2*spine+2*y)+.17*Math.cos(51*x-2*y);
    const spot=.46+.183*Math.sin(8*x+Math.cos(12*y))+r()*.25;
    bytes[k]=Math.round(255*sat(shade[j*n+i]+.156*(r()-.5)));
    bytes[k+1]=Math.round(255*sat(.53+.39*ridge+.178*(r()-.5)));
    bytes[k+2]=Math.round(255*spot);
  }
  leafStamps(bytes,n);
  const texture=new T.DataTexture(bytes,n,n);
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.needsUpdate=true;
  return texture;
}

const cut=`
  if(stamp.x>=0.&&samples.a<.403)discard;
`;
const bark=`
  vec4 samples=texture2D(brushPen,stamp.x<0.?buds.xy:stamp);
  ${cut}
  if(shed>0.&&samples.r<shed)discard;
  float whorl=mix(.524+.907*samples.g,.426+1.164*samples.r,buds.z);
  diffuseColor.rgb*=whorl*buds.w;
  diffuseColor.rgb*=1.+(samples.b-.56)*mix(vec3(.34,.61,.22),vec3(.55,.263,-.22),buds.z);
`;
const flex=`
  float phase=clock*1.61+anchor.x*.49+anchor.z*.28;
  float wind=.24+.8*sin(phase)+.3*sin(clock*3.3+position.z*4.);
  vec2 sweep=normalize(vec2(instanceMatrix[0].x,instanceMatrix[2].x));
  sweep+=.23*vec2(sweep.y,-sweep.x);
  transformed.xz+=sweep*max(position.y-.05,0.)*gust*wind*.009;
  stamp=uv;
  if(stamp.x>=0.){
    transformed.y+=gust*.023*sin(clock*4.7+position.x*3.62+position.z*1.714);
  }
`;
const trunk=flex+`
  float green=clamp((color.g-.902*color.r)*18.,0.,1.);
  vec2 grain=vec2(position.x+position.z*.713,position.y-position.z*.417);
  float tone=.945+.128*sin(3.13*anchor.x+anchor.z*4.267);
  buds=vec4(grain*mix(vec2(.72,.381),vec2(.195),green),green,tone);
`;

// The same prevailing wind across the stand. Press a small space around
// moving legs without deleting grass, creating tracks or changing harvests.
const grass=`
  float phase=clock*1.87+anchor.x*.64+anchor.z*.24;
  float wind=gust*(.374+.69*sin(phase)+.28*sin(clock*3.81+position.z*7.));
  vec2 local=normalize(vec2(instanceMatrix[0].x,instanceMatrix[2].x));
  mat2 turn=mat2(local.x,local.y,-local.y,local.x);
  vec2 d=(instanceMatrix*vec4(position,1.)).xz-walker.xy;
  float force=clamp(1.-dot(d,d)*1.88,0.,1.)*walker.z;
  vec2 lean=turn*(vec2(.163,-.043)*wind+d*force*1.48);
  vec2 plot=anchor.xz-pluck.xy;
  if(dot(plot,plot)<.012){
    lean+=turn*pluck.zw;
    transformed.y*=1.-.422*length(pluck.zw);
  }
  transformed.xz+=lean*max(position.y-.026,0.);
  transformed.y*=1.-.39*force;
  buds=vec4(0.,0.,1.,.941+.134*sin(3.13*anchor.x+anchor.z*4.267));
`;

export function groveMaterial(vars,wood){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,vars);
    if(wood){
      shader.uniforms.shed=vars.shed??{value:0};
      partBranches(shader,vars.sightline);
    }
    const branch=wood?'varying vec2 stamp;\n':'';
    shader.vertexShader=branch+'uniform float clock, gust; uniform vec3 walker; uniform vec4 pluck; varying vec4 buds;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 anchor=instanceMatrix[3].xyz;
        ${wood?trunk:grass}`);
    shader.fragmentShader=branch+'uniform sampler2D brushPen; uniform float shed,rime; varying vec4 buds;\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+(wood?bark:'diffuseColor.rgb*=buds.w;'))
      .replace('#include <opaque_fragment>',`
        // A small share of diffuse light reaches the shaded face of a
        // blade. Use a fraction of the existing illumination at night.
        #if NUM_DIR_LIGHTS > 0
          float through=max(0.,-dot(normal,directionalLights[0].direction));
          outgoingLight+=.156*through*buds.z*diffuseColor.rgb*directionalLights[0].color*vec3(.916,1.,.491);
        #endif
        #include <opaque_fragment>`);
    if(wood)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        if(rime>0.){
          float up=dot(viewMatrix[1].xyz,normal);
          float settle=rime*buds.z*smoothstep(.221,.91,up+.519*(samples.r-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.672,.764,.849)*(.81+.379*samples.r),settle);
        }`);
  };
  mat.customProgramCacheKey=()=>wood?'Alder · woods 2':'Alder · pasture 2';
  return mat;
}

// A rectangle would cast a solid shadow. Apply the same wind and cut
// in the existing shadow pass as in the colour pass.
export function branchDepth(vars){
  const mat=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  mat.customProgramCacheKey=()=> 'Alder · branch depth';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,vars);
    shader.vertexShader='uniform float clock,gust; varying vec2 stamp;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 anchor=instanceMatrix[3].xyz;
        ${flex}`);
    shader.fragmentShader='uniform sampler2D brushPen; varying vec2 stamp;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        vec4 samples=texture2D(brushPen,stamp);
        ${cut}`);
  };
  return mat;
}
