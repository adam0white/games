import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { paint, random } from './forms.js';
import { brass, dark, iron, leather, steel } from './cloth.js';

// One extra byte identifies skin, cornea and hair. Reuse the ordinary
// brush UVs everywhere except on a lock, where the grain follows the comb.
export function glaze(geometry,g){
  const {position,uv}=geometry.attributes;
  const finish=new Uint8Array(position.count);
  for(let i=g.outfitStart;i<g.outfitEnd;i++){
    const gloss=g.sheen[i];
    finish[i]=gloss===5?1:gloss>=80?8:gloss>=12?7:6;
  }
  for(const [start,end,layer] of g.panels)finish.fill(layer,start,end);
  for(let i=g.outfitEnd;i<g.tones[0][0];i++){
    if(g.sheen[i]===5&&g.xyz[3*i+1]>1.44&&Math.abs(g.xyz[i*3])<.094)finish[i]=1;
  }
  for(const [start,end,layer] of g.tones)finish.fill(layer,start,end);
  let phase=0;
  for(const [start,width,rows,scale,closed] of g.locks){
    phase=(phase+.381966)%1;
    for(let i=0,k=start;i<rows;i++)for(let j=0;j<width;j++,k++){
      const t=closed?Math.min(j,width-j)/(width/2):j/(width-1);
      uv.setXY(k,phase+t*scale,i/(rows-1)*.816+phase);
    }
  }
  const normals=geometry.attributes.normal.array;
  const mask=g.blends;
  for(let k=0;k<mask.length;k+=9){
    const id=mask[k],a=mask[k+1],b=mask[k+2],c=mask[k+3],t=mask[k+7],sign=mask[k+8];
    for(let i=0;i<3;i++){
      const value=normals[a+i]*mask[k+4]+normals[b+i]*mask[k+5]+normals[c+i]*mask[k+6];
      normals[id+i]=Math.round((1-t)*normals[id+i]+t*value*sign);
    }
  }
  geometry.setAttribute('portrait',new T.BufferAttribute(finish,1));
}

// Repeated tones in the hair follow each lock from root to tip. Filter
// the fine fibres away before they break up at conversation distance.
function strands(){
  const n=256,m=128,data=new Uint8Array(n*m*4),rand=random('canvas flecks');
  for(let y=0;y<m;y++)for(let x=0;x<n;x++){
    const u=x/n*Math.PI*2,v=y/m*Math.PI*2;
    const bend=u+.041*Math.sin(v+.32*Math.cos(u))+.024*Math.sin(v+3*u);
    const shade=158+35*Math.sin(3*bend+v)+23*Math.sin(7*bend+.272*Math.cos(v))+
      26*Math.sin(11*bend+1.8*Math.sin(u+v))+28*Math.sin(17*bend+.84*Math.cos(v-u))+
      22*Math.cos(31*bend+.46*Math.sin(2*v));
    const at=4*(y*n+x),fleck=rand();
    data[at]=Math.min(255,Math.max(0,shade));
    data[at+1]=fleck*256;
    // A broken twill on the same repeat. Mipmaps average the threads
    // at a distance, retaining the broader variations in the dye.
    const twill=Math.sin(62*u+24*v+.361*Math.cos(7*u+v));
    const fold=Math.sin(14*u-5*v+1.39*Math.sin(3*v))+.61*Math.sin(27*u+v);
    data[at+2]=134+53*twill+42*fold+28*(fleck-.5);
    // Two staggered rows of iron links. Only a plate or mail insert
    // samples this channel. Store the light and dark sides of the wire.
    let steel=62;
    for(let k=0;k<2;k++){
      const a=2*((x+8*k)%16-8)/16,b=2*((y+8*k)%16-8)/16;
      const r=Math.hypot(a*1.39,b*1.02);
      const link=Math.max(0,1-Math.abs(r-.842)/.294);
      if(link>0)steel=steel*(1-link)+link*(178-67*b-19*a);
    }
    data[at+3]=steel;
  }
  const texture=new T.DataTexture(data,n,m,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}
const fibres=strands();

// One extra byte per vertex keeps highlights on metal, waxed leather and
// eyes without turning every scrap of wool into a separate draw call.
export const burnished=new T.MeshPhongMaterial({
  vertexColors:true,side:T.DoubleSide,map:paint.map,shininess:32,specular:0xfff6e2
});
burnished.onBeforeCompile=shader=>{
  shader.uniforms.fibres={value:fibres};
  // At conversation distance a lash, eyelid or tooth can occupy a
  // single MSAA sample. The pixel centre may be outside its triangle.
  // Read vertex colour at a covered point to prevent bright extrapolated
  // values from lighting the adjacent cheek through the lens pass.
  const covered=source=>source.replace('varying vec4 vColor','centroid varying vec4 vColor');
  shader.vertexShader='attribute float sheen;\nattribute float portrait;\nvarying float surface;\nvarying float polish;\n'+shader.vertexShader
    .replace('#include <color_pars_vertex>',covered(T.ShaderChunk.color_pars_vertex))
    .replace('#include <color_vertex>','#include <color_vertex>\npolish=sheen; surface=portrait;');
  shader.fragmentShader='uniform sampler2D fibres;\nvarying float surface;\nvarying float polish;\n'+shader.fragmentShader
    .replace('#include <color_pars_fragment>',covered(T.ShaderChunk.color_pars_fragment))
    .replace('#include <specularmap_fragment>','float specularStrength=surface>.5?polish*.37:polish;')
    .replace('#include <opaque_fragment>',`
      if(surface>.5){
        vec3 eye=normalize(vViewPosition);
        float exposure=clamp(dot(outgoingLight,vec3(.343,.552,.105)) /
          max(.014,dot(diffuseColor.rgb,vec3(.343,.552,.105))),.0,1.64);
        float rim=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
        float face=dot(normal,vec3(-.694,.543,.491));
        float soft=smoothstep(-.459,.974,face);
        float light=clamp(dot(normal,vec3(-.397,.441,.805)),0.,1.);
        if(surface>5.5){
          float edge=max(0.,dot(normal,vec3(.754,.591,-.284)));
          vec3 sky=vec3(.476,.727,1.)*(.018+.179*edge)*rim;
          vec3 sun=vec3(1.,.891,.751);
          if(surface>7.5){
            float plate=clamp(dot(normal,vec3(.03,.981,.183))*.5+.5,0.,1.);
            float arc=smoothstep(.534,.594,plate)-smoothstep(.614,.949,plate);
            vec3 tint=mix(vec3(.593,.529,.493),vec3(.839,.974,1.123),plate);
            float highlight=pow(light,24.);
            if(surface>8.5){
              float wire=texture2D(fibres,vMapUv*vec2(1.48,2.28)).a;
              outgoingLight=outgoingLight*(.43+1.599*wire)*(.617+.417*soft);
              outgoingLight+=exposure*(sky*.56+vec3(.161*wire*wire));
            }else{
              outgoingLight=outgoingLight*tint*(.441+.372*soft+.424*arc);
              outgoingLight+=exposure*(sky*1.43+sun*(.024*arc+.202*highlight));
            }
          }else if(surface>6.5){
            float hide=texture2D(fibres,vMapUv*.843).g-.5;
            float gloss=.034*pow(light,17.)+.014*pow(light,4.);
            outgoingLight=outgoingLight*(.486+.721*soft+.179*hide)+exposure*(sun*gloss+sky*.579);
          }else{
            float wool=texture2D(fibres,vMapUv*.691).b-.524;
            vec3 tint=mix(vec3(.53,.603,.713),vec3(1.269,1.247,1.182),soft);
            outgoingLight=outgoingLight*tint*(1.+.326*wool)+exposure*sky*.446;
          }
        }else if(surface>4.5){
          vec2 uv=vMapUv;
          float weft=texture2D(fibres,uv.yx*vec2(2.4,1.)).r-.62;
          float warp=texture2D(fibres,uv).r-.62;
          outgoingLight*=1.+.489*weft+.239*warp;
        }else if(surface<1.5||surface>3.5){
          // Broad warm reflected light and cool sky along the silhouette.
          // Scale both with the illumination already reaching the actor.
          vec3 key=mix(vec3(.518,.541,.607),vec3(1.369,1.371,1.316),soft);
          vec3 bloom=vec3(1.,.923,.857)*(.042*pow(light,23.));
          float edge=dot(normal,vec3(.764,.534,-.349));
          vec3 sky=vec3(.53,.779,1.)*(.022+.392*max(0.,edge))*rim;
          // The inner nostrils and lip corners receive little direct sky.
          if(surface<1.5)sky*=smoothstep(.002,.0194,polish);
          float grain=texture2D(fibres,vMapUv*1.481).g-.5;
          outgoingLight=outgoingLight*(key+grain*.139)+exposure*(bloom+sky)*(surface>3.5?.094:1.);
        }else if(surface<2.5){
          // Small reflections and an amber crescent below the pupil.
          outgoingLight*=mix(.793,1.181,soft);
        }else{
          float locks=texture2D(fibres,vMapUv).r-.62;
          float band=pow(max(0.,1.-abs(normal.y-.32)),6.);
          float gloss=(.023+.137*max(0.,locks))*band;
          vec3 pearl=vec3(1.,.895,.782);
          vec3 edge=vec3(.65,.804,.937)*rim*(.048+.123*max(0.,normal.x));
          outgoingLight=outgoingLight*(.457+.649*soft+1.079*locks)+exposure*
            (pearl*gloss*(.363+.591*soft)+edge);
        }
      }
      // A soft sky reflection and a pool of refracted colour under the
      // highlight. Use the lighting already calculated for the wearer.
      if(polish>.98){
        vec3 eye=normalize(vViewPosition);
        vec3 ray=reflect(-eye,normal);
        float sky=smoothstep(.13,.84,ray.y);
        float rim=pow(1.-clamp(dot(normal,eye),0.,1.),2.);
        float caustic=pow(max(0.,dot(normal,vec3(.21,-.54,.815))),17.);
        float light=clamp(dot(outgoingLight,vec3(.61,.63,.64)),.076,1.);
        outgoingLight=outgoingLight*.73+light*(diffuseColor.rgb*(.137+.931*caustic)+
          vec3(.59,.83,1.)*(.109*sky+.31*rim)+
          vec3(1.,.968,.86)*pow(max(0.,dot(ray,vec3(-.38,.51,.77))),46.));
      }
      // Smooth the shoulder of the response for cloth and skin. A flat
      // clamp on the red channel erased the nose and cheek in sun.
      if(polish<.20){
        vec3 excess=max(outgoingLight-.52,vec3(0.));
        vec3 rolloff=min(vec3(.52),outgoingLight)+.48*excess/(excess+.48);
        float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        float rolled=max(max(rolloff.r,rolloff.g),rolloff.b);
        outgoingLight=mix(rolloff,outgoingLight*(rolled/max(.0001,peak)),.24);
      }
      #include <opaque_fragment>`);
};
burnished.customProgramCacheKey=()=> 'exile-finish-base-10';

export function finishes(p){
  const swatch=new Map([
    [brass,142],[steel,197],[iron,154],[leather,19],[dark,14],
    [p.hair,13],[p.skin,5],[p.iris,88],[0xc6954d,102],[0x28656f,192],
    [0x87abc4,166],[0xddf0f7,212],[0xcdedf6,209],[0x617e96,126],
  ]);
  for(const source of [p.maker,p.armorer])if(source)swatch.set(source.dye,158);
  return swatch;
}
