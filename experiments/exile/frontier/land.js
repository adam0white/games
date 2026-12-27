// Coordinates in metres match the authoritative walk mesh. Ridges beyond the
// playable contour hide the horizon. Only the narrow river ribbon shades water.
import * as T from '../../kitchen/vendor/r187/three.module.js';
import { mulberry32 } from '../../kit/seed.js';
import { PLACES, LIMIT, ramp, bank, ground, noise } from './valley.js';
import { groundTiles } from './art/contours.js';
import { soil } from './art/soil.js';
import { alder } from './art/alder.js';
import { highlands } from './art/highlands.js';

const color=h=>new T.Color(h);
export const LOOKS={
  river:{name:'River light',grass:0x6b9356,deep:0x315948,bright:0xa9b965,road:0xab825e,stone:0x838279,snow:0xd7e4ea,
    zenith:0x2d77b3,haze:0xcbd8db,sky:0xebf3fb,shade:0x81899a,sun:0xffe1b5,water:0x1b6978},
  north:{name:'North wind',grass:0x638168,deep:0x285452,bright:0xa4ab67,road:0xa38c6d,stone:0x878b8c,snow:0xe2eff2,
    zenith:0x2c668d,haze:0xc6dfe4,sky:0xd7f2ff,shade:0x7189a6,sun:0xfff7d3,water:0x19566f},
  ember:{name:'Copper sky',grass:0xa28c48,deep:0x59613c,bright:0xc09845,road:0xb17d56,stone:0x8a7670,snow:0xead5c3,
    zenith:0x71568a,haze:0xf6c59a,sky:0xffecdd,shade:0x9986a7,sun:0xffb669,water:0x525f75},
};
const palette=(look,season)=>{
  const p=Object.fromEntries(Object.entries(LOOKS[look]||LOOKS.river).filter(([key])=>key!=='name').map(([k,c])=>[k,color(c)]));
  if(season==='winter'){
    p.grass.lerp(p.snow,.75);p.bright.lerp(p.snow,.78);p.deep.lerp(p.snow,.48);p.road.lerp(p.snow,.33);
  }else if(season==='autumn'){
    p.grass.lerp(color(0xb7763c),.37);p.bright.lerp(color(0xebaf55),.5);
  }else if(season==='summer'){
    p.bright.lerp(color(0xe7bc59),.31);p.grass.lerp(color(0x96a655),.36);
  }
  return p;
};
// Keep the terrain's weights for an inexpensive season or palette change.
function makeLand(seed){
  const rng=mulberry32(seed+25),span=192,cells=320,step=2*span/cells;
  const geo=new T.PlaneGeometry(span*2,span*2,cells,cells);
  geo.rotateX(-Math.PI/2);
  const xyz=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  const data=new Float32Array(xyz.count*6),attr=new T.BufferAttribute(new Float32Array(xyz.count*3),3);
  const hubs=Object.values(PLACES),earth=soil(seed);
  for(let i=0;i<xyz.count;i++){
    const x=xyz.getX(i)+(rng()-.5)*.34,z=xyz.getZ(i)+(rng()-.5)*.34;
    const shore=bank(x,z,seed);
    const h=ground(x,z,seed),wall=ramp(LIMIT-1,LIMIT+13,Math.max(Math.abs(x),Math.abs(z)));
    const y=h+wall*(5+11*noise(x*.048,z*.048,seed+247));
    xyz.setXYZ(i,x,y,z);
    const meadow=noise(x*.061,z*.061,seed+733),nuance=noise(x*.42,z*.42,seed+33);
    const r=earth.lane(x,z)+.5*(nuance-.5);
    let track=1-ramp(1.02,2.45,r);
    if(shore<2.65)track=Math.max(track,1-ramp(.8,2.65,shore));
    for(const q of hubs){
      if(Math.abs(q.x-x)>9||Math.abs(q.z-z)>9)continue;
      const dr=Math.hypot(q.x-x,q.z-z)+.68*(meadow-.5);
      const radius=q.id==='camp'?4.6:q.radius*.26;
      track=Math.max(track,.87*(1-ramp(radius,radius+2.15,dr)));
    }
    const j=i*6;
    data[j]=ramp(.36,.88,meadow)*.76;
    data[j+1]=ramp(.42,.84,noise(x*.035,z*.035,seed+912))*.76;
    data[j+2]=Math.max(0,track);
    data[j+3]=Math.max(wall,Math.max(ramp(15,31,h+4*meadow),1-ramp(-1,1,shore))*(1-.5*track));
    data[j+4]=ramp(29,41,h+5*(meadow-.5)+1.2*(nuance-.5));
    data[j+5]=(.86+nuance*.21+rng()*.13)*(shore<0?.63:1);
  }
  geo.computeVertexNormals();
  const normal=geo.getAttribute('normal');
  for(let i=0;i<attr.count;i++){
    const j=i*6;
    data[j+3]=Math.max(data[j+3],1-ramp(.42,.82,normal.getY(i)));
    uv.setXY(i,data[j+2],data[j+3]);
  }
  geo.setAttribute('color',attr);
  geo.index.setUsage(T.DynamicDrawUsage);
  const tiles=groundTiles(geo,cells);
  const mesh=new T.Mesh(geo,earth.material);
  mesh.receiveShadow=true;mesh.name='Valley';
  function recolor(p){
    const tmp=new T.Color();
    for(let i=0;i<attr.count;i++){
      const j=i*6;
      tmp.copy(p.grass).lerp(p.deep,data[j]).lerp(p.bright,data[j+1]).lerp(p.road,data[j+2])
        .lerp(p.stone,data[j+3]).lerp(p.snow,data[j+4]).multiplyScalar(data[j+5]);
      tmp.toArray(attr.array,i*3);
    }
    attr.needsUpdate=true;
  }
  return {mesh,recolor,tiles,update:earth.update,dispose(){geo.dispose();earth.dispose();}};
}
export function landscape(scene,seed){
  const land=makeLand(seed),mountains=highlands(seed),water=alder(seed);
  scene.add(land.mesh,mountains.mesh,water.mesh);
  let last='';
  function update(w,time,light,actors){
    const key=w.season+light.look;
    if(key!==last){land.recolor(palette(light.look,w.season));last=key;}
    const density=scene.fog?.density??.009;
    land.tiles(light.camera,density);
    const version=land.update(w,light);
    mountains.update(w,light);
    water.update(w,time,light,density,LOOKS[light.look]||LOOKS.river,actors,version);
  }
  return {update,dispose(){
    land.mesh.removeFromParent();
    land.dispose();water.dispose();mountains.dispose();
  }};
}
