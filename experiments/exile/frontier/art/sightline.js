// Branches are wider than their collision cylinders. When the lens slips
// inside a crown, part only the foliage between it and the traveller. Keep
// distant trees, shadows and the collision model intact.
import { Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { floorAt, waterLevel } from '../valley.js';
import { NEEDLE_CHIME } from '../needle.js';

export function sightline(){
  const value=new Vector3(0,0,.66);
  return {value,update(w,p,camera){
    if(camera.userData.surveying){
      value.set(0,0,camera.position.distanceTo(NEEDLE_CHIME));
      return;
    }
    const feet=p.swimming?waterLevel(w)-.44:floorAt(w,p.x,p.z);
    const y=feet+(p.mounted?1.91:1.124);
    value.set(p.x,y,p.z).applyMatrix4(camera.matrixWorldInverse).negate();
    // Keep some room for the shoulder camera's lateral offset. The player
    // stands a little to the side, leaving the centre open for a target.
    value.x*=.71;value.y*=.74;
    // The far end of a steep, zoomed-out view can pass through a crown
    // more than 15 m from the camera. Stop just short of the player.
    value.z=Math.max(.66,value.z-.073);
  }};
}

export function partBranches(shader,line){
  shader.uniforms.sightline=line;
  shader.fragmentShader='uniform vec3 sightline;\n'+shader.fragmentShader
    .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
       if(vViewPosition.z<sightline.z){
          float u=vViewPosition.z/sightline.z;
          vec2 d=(vViewPosition.xy-sightline.xy*u)*vec2(1.,.754);
          float r=1.431-.563*u;
          if(vViewPosition.z<.613||dot(d,d)<r*r)discard;
       }`);
}
