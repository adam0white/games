// Two elevations of each bank, painted from the shared terrain and the
// buildings and trees that are actually there. A reflected ray samples
// the near and far strips separately for parallax. This costs one small
// texture instead of a second render of the valley every frame.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { activeBuildings, present, geography, riverX, riverWidth, bank, ground, noise } from '../valley.js';

const span=384,height=32,n=1024,rows=64;
const east=1,west=0;
const metre=n/span,dy=rows/height;
const column=z=>Math.floor(n*.5+metre*z);
const meadow=[.284,.344,.154],spruce=[.034,.082,.061],wood=[.194,.095,.054],stone=[.263,.237,.21];
const tiled=[.361,.146,.061],plaster=[.584,.501,.357],roof=[.107,.132,.149];
const spring=[.141,.242,.074],willow=[.188,.219,.088],ochre=[.41,.184,.061],snow=[.53,.638,.681];
const skip=new Set(['field','sacks','crate','chest','campfire','bridge','boat','well','sign','banner','barrel']);

function slopes(seed){
  const base=new Float32Array(n*4);
  for(let i=0;i<n;i++){
    const z=(i+.5)/metre-span*.5,x=riverX(z,seed),w=riverWidth(z,seed);
    for(const side of [-1,1]){
      const from=d=>ground(x+side*(w+d),z,seed);
      const k=i+(side>0?east:west)*n;
      base[k]=Math.max(from(2.1),from(7),from(11)*.79);
      base[k+2*n]=Math.max(from(17),from(24),from(35)*.81,from(48)*.74);
    }
  }
  return base;
}

export function banks(seed){
  const data=new Uint8Array(n*4*rows*4),texture=new T.DataTexture(data,n,rows*4);
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  let land,version=-1,season='';
  const grove=geography(seed).nodes.filter(q=>q.kind==='wood'&&bank(q.x,q.z,seed)<47);
  function paint(i,panel,bottom,top,color,value){
    if(i<0||i>=n)return;
    const k=Math.max(0,Math.floor(dy*bottom)),end=Math.min(rows,Math.ceil(dy*top));
    let a=(i+(panel*rows+k)*n)*4;
    const r=255*color[0]*value,g=255*color[1]*value,b=255*color[2]*value;
    for(let j=k;j<end;j++,a+=n*4){
      const slope=.79+.21*((j-k)/(end-k));
      data[a]=r*slope;
      data[a+1]=g*slope;
      data[a+2]=b*slope;
      data[a+3]=255;
    }
  }
  function timber(item,winter,autumn){
    const {x,y,z,scale}=item,dist=bank(x,z,seed);
    const panel=(x>riverX(z,seed)?east:west)+(dist>14?2:0);
    const conifer=item.z< -78||item.y>19||item.variant>=3;
    const h=scale*(conifer?8.07:6.88),r=scale*(conifer?2.29:3.013);
    const base=y+(conifer?1.7:2.37)*scale;
    paint(column(z),panel,y,y+h*.737,wood,.71);
    const leaves=conifer?spruce:autumn?ochre:item.variant===1?willow:spring;
    for(let i=column(z-r);i<=column(z+r);i++){
      const u=Math.abs(((i+.5)/metre-span*.5-z)/r);
      const t=.79+.16*Math.sin(i*3.171+z)+.121*Math.cos(x*i);
      const tip=y+h*(conifer?1.018-.653*u:1.031-.287*u*u)-.741+.84*t;
      if(winter&&!conifer&&i%2===1)continue;
      paint(i,panel,base+.437*t,tip,winter&&!conifer?wood:leaves,t+.081);
      if(winter)paint(i,panel,tip-.41,tip+.07,snow,.814);
    }
  }
  function shelter(item,winter){
    const {kind,x,z,width,depth,angle}=item;
    const dist=bank(x,z,seed);
    if(dist>56||skip.has(kind))return;
    const panel=(x>riverX(z,seed)?east:west)+(dist>14?2:0);
    const fort=kind==='keep'||kind==='fort'||kind==='ruins'||kind==='tower';
    const y=kind==='ark'?0:ground(x,z,seed),h=item.height;
    const size=.5*(Math.abs(width*Math.sin(angle))+Math.abs(depth*Math.cos(angle)));
    const eave=y+h*(fort?.839:.618);
    for(let i=column(z-size);i<=column(z+size);i++){
      const u=Math.abs(((i+.5)/metre-span*.5-z)/size);
      const beam=kind==='crane'||kind==='market'||kind==='fence'||i%7===0;
      const color=beam?wood:fort?stone:plaster;
      paint(i,panel,0,eave,color,.863);
      const top=y+h*(fort?.966-.088*(i%2):1-.34*u);
      paint(i,panel,eave,top,winter?snow:fort?roof:tiled,.79+.223*u);
    }
  }
  function update(w,next){
    if(next===version&&w.season===season)return;
    version=next;season=w.season;
    const winter=season==='winter',autumn=season==='autumn';
    land??=slopes(seed);
    data.fill(0);
    for(let i=0;i<n;i++)for(let panel=0;panel<4;panel++){
      const h=land[i+panel*n];
      const k=noise(i*.043,panel,seed);
      paint(i,panel,0,h,winter?snow:h>16?stone:autumn?willow:meadow,.719+.44*k);
      if(panel<2&&k>.43)paint(i,panel,.1,.31+.91*k,winter?stone:spring,.624);
    }
    for(const q of grove)if(!(w.regrow[q.key]>w.tick))timber(q,winter,autumn);
    for(const b of activeBuildings(w))if(present(w,b))shelter(b,winter);
    texture.needsUpdate=true;
  }
  return {texture,update,dispose(){texture.dispose();}};
}
