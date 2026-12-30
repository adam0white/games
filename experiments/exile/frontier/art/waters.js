// waters(scene,seed) owns only the maritime exterior. Run the stage's sky
// first, then update(w,p,camera,time,dt,quality,{lit,actors,signals,reduced}).
// Actors is the renderer's Map. Signals is an array of active island IDs.
// dispose() removes and releases the stage. See sloop.js for vessel control.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { seaMap } from '../tidewater.js';
import { groundPaint, shore, grove, heath, outcrops, headlands } from './coast.js';
import { structures } from './tideworks.js';
import { seaSurface } from './sea-surface.js';
import { seaAir } from './sea-air.js';
import { signals } from './soundings.js';
import { dispose, own } from './rig.js';
import { paint } from './forms.js';
import { cutaway } from './interior.js';

export { sloop } from './sloop.js';

function district(root,i,map,seed,material){
  const group=new T.Group();
  group.name=i.name;
  group.position.set(i.x,0,i.z);
  root.add(group);
  const detail=shore(group,i,map,seed,material),plants=grove(group,i,map,seed);
  const port=structures(group,i,map,seed);
  let grass=null;
  return (camera,time,lightMode,weather,reach)=>{
    const d=(camera.position.x-i.x)**2+(camera.position.z-i.z)**2;
    group.visible=d<(reach+i.radius+12)**2;
    if(!group.visible)return;
    const close=d<(lightMode?76:99)**2;
    detail(close,weather.season);
    plants(d/Math.max(1,(camera.projectionMatrix.elements[5]*.543)**2),lightMode,weather.season);
    port(time,weather,close);
    if(close&&!grass)grass=heath(group,i,map,seed);
    if(grass)grass(close,weather.season);
  };
}

export function waters(scene,seed){
  const root=new T.Group(),map=seaMap(seed);
  root.name='Tidewater';
  scene.add(root);
  const sea=seaSurface(scene,map,seed);
  const air=seaAir(root,map,seed);
  const station=signals(root,map);
  const material=groundPaint(root);
  const districts=map.islands.map(i=>district(root,i,map,seed,material));
  // The harbour, signal and grove use paint. Skip instanced birds,
  // water and ground. Keep the original materials on unobstructed shots.
  const target=new T.Vector3(),section=cutaway(paint,target),solids=[];
  own(root,section);
  root.traverse(obj=>{if(obj.material===paint&&!obj.isInstancedMesh)solids.push(obj);});
  let open=false;
  headlands(root,seed);outcrops(root,map,seed);
  const weather={};
  return {
    update(w,p,camera,time,dt,quality,opts={}){
      weather.reduced=!!opts.reduced;weather.weather=w.weather;weather.season=w.season;
      if(open!==!!opts.cutaway){
        open=!!opts.cutaway;
        for(const obj of solids)obj.material=open?section:paint;
      }
      if(opts.cutaway)target.copy(opts.cutaway);
      station(time,opts,camera.position);
      const reach=2.168/Math.max(.001,scene.fog?.density??.005);
      for(const place of districts)place(camera,time,quality==='light',weather,reach);
      sea.update(w,p,camera,time,quality,opts);
      air.update(w,p,camera,time,dt,quality,opts);
    },
    dispose(){air.dispose();sea.dispose();dispose(root);}
  };
}
