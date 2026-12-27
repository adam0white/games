import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { paint } from './forms.js';
import { brass, dark, iron, leather, steel } from './cloth.js';

// One extra byte per vertex keeps highlights on metal, waxed leather and
// eyes without turning every scrap of wool into a separate draw call.
export const burnished=new T.MeshPhongMaterial({
  vertexColors:true,side:T.DoubleSide,map:paint.map,shininess:32,specular:0xfff6e2
});
burnished.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float sheen;\nvarying float polish;\n'+shader.vertexShader
    .replace('#include <color_vertex>','#include <color_vertex>\npolish=sheen;');
  shader.fragmentShader='varying float polish;\n'+shader.fragmentShader
    .replace('#include <specularmap_fragment>','float specularStrength=polish;')
    .replace('#include <opaque_fragment>',`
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
burnished.customProgramCacheKey=()=> 'exile-finish-3';

export function finishes(p){
  const swatch=new Map([
    [brass,142],[steel,197],[iron,154],[leather,19],[dark,14],
    [p.hair,13],[p.skin,5],[p.iris,88],[0xc6954d,102],[0x28656f,192],
    [0x87abc4,166],[0xddf0f7,212],[0xcdedf6,209],[0x617e96,126],
  ]);
  for(const source of [p.maker,p.armorer])if(source)swatch.set(source.dye,158);
  return swatch;
}
