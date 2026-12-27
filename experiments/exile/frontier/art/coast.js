// Near and distant shorelines share vertices and pigments. Each island
// has its own bounds so the renderer can cull a whole headland in one test.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { TIDE_X, ISLANDS, coastGround, coastPoint, trailDistance } from '../tidewater.js';
import { Form, TAU, distanceDetail, mix, paint, random, sat, tint } from './forms.js';
import { own } from './rig.js';
import { crown,stack } from './basalt.js';
import { flowerBanks } from './footpaths.js';

export function coastMesh(parent,name,g,range=67){
  const mesh=new T.Mesh(g.geometry(.76),paint);
  mesh.name=name;
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  distanceDetail(mesh,range);
  return mesh;
}

const shoreColours={
  roads:[0xb1b35d,0x797f3e,0xdbc28c,0x89634b],
  light:[0x9cab5d,0x4f6d50,0xaaa594,0x4e5562],
  green:[0xa0bc5b,0x6b873b,0xc6b06a,0x998167],
  salt:[0xe4c58c,0xbdae75,0xece1c1,0xb9836b],
  arch:[0xa0a159,0x6b793c,0xcdb189,0x545057]
};

// Autumn colour in the orchards, salt-burnt turf on the headland, and
// snow only on exposed ledges. Keep the artist's original half-floats
// so a full year returns to exactly the same pigments without a second mesh.
export function seasonal(mesh,site,kind){
  let prior='summer',base;
  const {color,normal,position}=mesh.geometry.attributes;
  const half=T.DataUtils.fromHalfFloat;
  return season=>{
    if(!season||kind==='harbour'&&season!=='winter')season='summer';
    if(prior===season)return;
    prior=season;
    base??=color.array.slice();
    color.array.set(base);
    if(season!=='summer')for(let j=0,k=0;j<color.count;j++,k+=3){
      if(position.getY(j)<.63)continue;
      const r=half(base[k]),g=half(base[k+1]),b=half(base[k+2]);
      const leaf=g>.964*r&&g>1.149*b,needle=r<.971*b;
      if(season==='winter'){
        const vertical=kind==='harbour'?Math.abs(normal.getY(j)):normal.getY(j);
        const exposure=kind==='heath'?.36:sat((vertical-.247)*1.46);
        const frost=(site==='salt'?.219:kind==='grove'?.711:kind==='shore'&&!leaf?.317:.633)*exposure;
        const shade=leaf?.733:1;
        color.setXYZ(j,r*shade*(1-frost)+.724*frost,g*shade*(1-frost)+.777*frost,
          b*(1-frost)+.822*frost);
      }else if(season==='autumn'&&leaf&&!needle){
        const a=kind==='grove'?1.42:1.019;
        color.setXYZ(j,.634*r+.511*g*a,.812*g+.091*r,.84*b+.043*g);
      }else if(season==='spring'&&kind==='grove'&&site==='green'&&r>.452&&g>.117&&b<r*.21){
        color.setXYZ(j,.989,.817,.731);
      }else if(season==='spring'&&leaf){
        color.setXYZ(j,.979*r,1.139*g,b*1.1);
      }
    }
    color.needsUpdate=true;
  };
}

// Wind-scoured flecks, grit and broad washes on one seamless swatch. The
// material uses no shader variants and the same two-sided light as the town.
export function groundPaint(root){
  const n=256,rng=random('squall'),pixels=new Uint8ClampedArray(n*n*4);
  const value=new Float32Array(n*n);
  for(let k=0;k<n*n;k++)value[k]=214+16*rng();
  for(let k=0;k<2740;k++){
    const u=rng()*n|0,v=rng()*n|0;
    const length=k<190?8+rng()*33:1+rng()*5;
    const width=length*(.23+rng()*.38);
    const slope=rng()*.86-.23,shade=(rng()-.5)*(k<190?81:169);
    for(let x=-Math.floor(length);x<=length;x++)for(let y=-Math.floor(width);y<=width;y++){
      const a=(u+x)&255,b=(v+y+Math.round(x*slope))&255;
      const f=sat(1-(x/length)**2-(y/width)**2);
      value[a+n*b]+=shade*f*(.79+rng()*.41);
    }
  }
  for(let k=0;k<n*n;k++){
    const v=Math.max(134,value[k]);
    pixels[4*k]=v;pixels[4*k+1]=v;pixels[4*k+2]=v*.916+19;pixels[4*k+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map});
  own(root,material,map);
  return material;
}

// Bake local occlusion at the bases of rocks, trees and walls. Soft contact
// shadows still ground each building on devices without a shadow map.
function groundCover(i,map,n,dx,dz){
  const shade=new Float32Array((n+1)**2).fill(1),worn=new Float32Array(shade.length);
  for(const list of [map.rocks,map.trees,map.buildings])for(const b of list){
    if(b.site!==i.id||b.kind==='pillar')continue;
    const x=b.x-i.x,z=b.z-i.z;
    const u=x*i.c-z*i.s,v=x*i.s+z*i.c;
    const tree=list===map.trees,work=list===map.buildings;
    const margin=tree?1.472+b.height*.347:work?1.93:.731+b.radius*.511;
    const count=b.radius+margin+1;
    const jMin=Math.max(0,Math.floor((u-count)/dx+n/2)),jMax=Math.min(n,(u+count)/dx+n/2);
    const kMin=Math.max(0,Math.floor((v-count)/dz+n/2)),kMax=Math.min(n,(v+count)/dz+n/2);
    const c=b.width?b.c*i.c+b.s*i.s:1,s=b.width?b.s*i.c-b.c*i.s:0;
    for(let k=kMin;k<=kMax;k++)for(let j=jMin;j<=jMax;j++){
      const a=(j-n/2)*dx-u,f=(k-n/2)*dz-v,p=k*(n+1)+j;
      const X=a*c-f*s,Z=a*s+f*c;
      const d=b.width?Math.sqrt(Math.max(0,Math.abs(X)-b.width*.5)**2+Math.max(0,Math.abs(Z)-b.depth*.5)**2):
        Math.max(0,Math.sqrt(a*a+f*f)-b.radius);
      const t=sat(1-d/margin);
      const occ=(tree?.352:work?.472:.533)*t*t*(3-2*t);
      shade[p]*=1-occ;
      if(b.width&&Z>b.depth*.5-.23&&b.kind!=='pan'){
        const tread=sat(1.692-.524*Math.sqrt(X*X+(Z-.5*b.depth)**2));
        worn[p]=Math.max(worn[p],tread);
      }
    }
  }
  return {shade,worn};
}

export function shore(parent,i,map,seed,material){
  const g=new Form(),n=90,rng=random(i.id+seed);
  const y=new Float32Array((n+1)**2);
  const [light,dark,sand,rock]=shoreColours[i.id];
  const dx=(i.rx+10)*2/n,dz=(i.rz+10)*2/n;
  const {shade,worn}=groundCover(i,map,n,dx,dz);
  for(let k=0;k<=n;k++)for(let j=0;j<=n;j++){
    y[k*(n+1)+j]=coastGround(i,(j-n/2)*dx,(k-n/2)*dz,seed);
  }
  for(let k=0;k<=n;k++)for(let j=0;j<=n;j++){
    const p=k*(n+1)+j,a=(j-n/2)*dx,b=(k-n/2)*dz,h=y[p];
    const grade=(j<n?Math.abs(y[p+1]-h):0)+(k<n?Math.abs(y[p+n+1]-h):0);
    const tone=.41+.31*Math.sin(a*.736+b*.35)+.185*Math.sin(b*.718)+rng()*.236;
    const path=trailDistance(i,a,b);
    const plaza=Math.sqrt(((a-i.gu)*.842)**2+(b-i.gv)**2);
    const tread=sat(Math.max(2.431-path*1.421,worn[p]||-1,2.72-plaza*.691)+.81*(rng()-.5));
    let c=h<.95?sand:mix(light,dark,sat(tone));
    if(grade>.622&&h>.61)c=mix(c,rock,sat((grade-.581)*1.62));
    if(h<.58)c=mix(c,0x5b6c61,.53*sat((.58-h)*1.27));
    if(tread&&h>.591)c=mix(c,sand,.869*tread);
    if(h<-1)c=rock;
    g.v(a,h,b,c,(.916+rng()*.261)*shade[p]);
  }
  const near=g.index,far=[];
  function indices(index,step){
    for(let k=0;k<n;k+=step)for(let j=0;j<n;j+=step){
      const a=k*(n+1)+j,b=a+step,c=a+(n+1)*step,d=c+step;
      if(Math.max(y[a],y[b],y[c],y[d])<-.73)continue;
      if(Math.abs(y[a]-y[d])<Math.abs(y[b]-y[c]))index.push(a,c,d,a,d,b);
      else index.push(a,c,b,b,c,d);
    }
  }
  indices(near,1);indices(far,3);
  const mesh=coastMesh(parent,i.name+' · shore',g),geometry=mesh.geometry;
  mesh.material=material;
  const uv=geometry.attributes.uv;
  for(let k=0;k<=n;k++)for(let j=0;j<=n;j++){
    const p=k*(n+1)+j;
    uv.setXY(p,(j-n/2)*dx*.169,(k-n/2)*dz*.169+y[p]*.089);
  }
  const list=new Uint16Array(near.length+far.length);
  list.set(near);list.set(far,near.length);geometry.setIndex(new T.BufferAttribute(list,1));
  mesh.rotation.y=i.angle;mesh.castShadow=false;
  const closeCount=near.length,distantCount=far.length;
  geometry.setDrawRange(0,closeCount);
  const pigments=seasonal(mesh,i.id,'shore');
  return (close,season)=>{
    pigments(season);
    if(close===!geometry.drawRange.start)return;
    if(close)geometry.setDrawRange(0,closeCount);
    else geometry.setDrawRange(closeCount,distantCount);
  };
}

function tree(g,t,rng){
  const {height:h,kind}=t;
  const trunk=0x604133,bark=0x826549;
  const evergreen=kind==='pine'||kind==='cypress';
  const green=kind==='pear'?0x758635:kind==='cypress'?0x2c513e:kind==='pine'?0x355e46:0x627546;
  const lean=kind==='pine'?.254:kind==='cypress'?.028:.101;
  const crown=.77*h;
  g.loft(trunk,[[-.896,.411,.313],[.064,.322,.287],[h*.42,.184,.155,h*lean*.36,.173],
    [h*.573,.153,.129,h*lean*.54,.086],[crown,.081,.059,h*lean]],7,
    (q,j,k)=>{if(k%2===0)q[5]=bark;});
  if(kind==='cypress'){
    for(let j=0;j<3;j++){
      const y=.136+j*.212,w=.17-j*.031;
      g.loft(tint(green,.79+.16*j),[[h*y,h*w*.65,h*w*.67,.049,.03,.77],
        [h*(y+.102),h*w,h*w,.117,.048,.836],
        [h*(y+.31),h*w*.69,h*w*.73,.169,.047,1.104],
        [h*(y+.474),.089,.079,.234,.08,1.32]],8,(q,j,k)=>{if(k%2)q[3]*=.827;});
    }
    return;
  }
  const n=kind==='tamarisk'?5:7;
  for(let k=0;k<n;k++){
    const a=k*2.399963,r=h*(.266-.032*k),u=Math.sin(a),v=Math.cos(a);
    const y=h*((evergreen?.551:.461)+k*.057+.041*rng());
    const x=lean*h*(.35+.093*k)+u*r,z=v*r;
    const w=(.151+rng()*.103)*h,d=w*(evergreen?.439:.696);
    // Keep the four main limbs in the middle-distance silhouette. Spare
    // twigs and fruit share the same draw when a traveller comes nearer.
    const main=g.index;
    if(k===1||k===4||k===5)g.index=g.details;
    if(k<6)g.beam(bark,[h*.461*lean,y*.62,.084],[x,y,z],.176,.136,5,.531);
    g.loft(tint(green,.814+k*.077),[[y-d*.664,.62*w,.51*w,x-u*.146,z,.56],
      [y-d*.23,w,.94*w,x,z,.971],[y+d*.48,.86*w,.75*w,x+.156,z+.045,1.104],
      [y+d,.293*w,.311*w,x+.209,z+.131,1.18]],7,(q,j,b)=>{
        if(b%2){q[3]*=.881;q[1]+=.123*d;}
      });
    g.index=main;
    if(!evergreen)g.detail(()=>{
      const col=kind==='tamarisk'?0xe8b7ae:kind==='thorn'?0xbc5337:0xe1ad3e;
      for(let j=0;j<2;j++){
        const f=a+(rng()-.5)*1.2;
        const X=x+.936*w*Math.sin(f),Z=z+.866*w*Math.cos(f),Y=y-d*.351;
        const base=g.v(X,Y-.091,Z,col,.748);
        g.v(X-.079,Y-.021,Z,col);g.v(X+.024,Y-.022,Z+.074,col);
        g.v(X+.054,Y-.023,Z-.074,col);g.v(X,Y+.128,Z,col,1.206);
        for(let k=0;k<3;k++){
          const a=base+1+k,b=base+1+(k+1)%3;
          g.tri(base,a,b);g.tri(base+4,b,a);
        }
      }
    });
  }
}

export function boulder(g,b,rng){
  const {height:h,radius:r,kind}=b;
  const river=b.site==='roads'||b.site==='green';
  if(kind==='cliff'||kind==='pillar'||kind==='reef')return stack(g,b,rng);
  const colour=b.site==='salt'?0xc69c7b:river?0x83766a:0x76716e;
  const shades=tint(colour,.79+.368*rng()),tip=mix(shades,0xd9bb8f,.128);
  const shape=6;
  g.loft(shades,[[-Math.max(2,1.36*r),r,r*.89,0,0,.468],[.037*h,r,r*.93,0,0,.63],
    [.49*h,.926*r,.898*r,r*.05,r*.068,.823],
    [.873*h,.81*r,.714*r,r*.092,r*.064],[h,.483*r,.671*r,r*.096,r*.077,1.14]],
  shape,(q,j,k,u,v)=>{
    q[0]*=1+.114*Math.sin(7*k+1);
    q[1]+=v*(j>2?.073*h:.012*h);
    if(k%2)q[3]*=.862;
    if(j===4)q[5]=tip;
  });
}

// Keep a distant silhouette in the same indexed mesh. A fruit tree across
// the channel needs its trunk, canopy and lean, not individual twigs.
function distantTree(g,t){
  const h=t.height,cypress=t.kind==='cypress',pine=t.kind==='pine';
  const c=pine?0x355e46:cypress?0x2c513e:t.kind==='pear'?0x758635:0x627546;
  const bend=(cypress?.028:pine?.254:.101)*h,r=h*(cypress?.164:pine?.419:.376);
  g.beam(0x6b4e38,[0,-1.06,0],[bend*.714,h*.67,.087],.477,.463,4,.714);
  g.loft(c,[[h*(cypress?.14:pine?.441:.338),r*.581,r*.681,bend*.584,.05,.706],
    [h*(cypress?.381:.627),r,r,bend*.714,.088,.929],
    [h*(cypress?.78:.816),r*.784,r*.84,bend*.829,.044,1.059],
    [h*(cypress?1.053:1.01),r*.19,r*.264,bend,.065,1.124]],6,
  (p,k,j)=>{if(j%2){p[1]-=h*.053;p[3]*=.833;}});
}
function distantStone(g,b){
  const r=b.radius,h=b.height,c=b.kind==='cliff'?0x545664:b.site==='salt'?0xbf9b74:0x766b61;
  g.loft(c,[[-1.9*r,r,r,0,0,.551],[.296*h,r,.961*r,0,0,.762],
    [h,.649*r,.671*r,.163*r,.036*r,1.204]],6,(p,k,j,u,v)=>{if(k>1)p[1]-=.094*v*h;});
}
function append(target,source,start){
  for(let k=start;k<source.length;k++)target.push(source[k]);
}

// A bare fruit tree has a forked leader, pruned laterals and fine shoots.
// The district's winter draw range includes these branches and omits all
// deciduous leaves and fruit. Evergreen needles and stones reuse their mesh.
function dormant(g,t,near,far){
  const high=g.index,start=near.length,h=t.height,c=0x644834;
  g.index=near;
  g.beam(c,[0,-.76,0],[.06*h,.513*h,.111],.472,.413,6,.631);
  const n=t.kind==='tamarisk'?5:7;
  for(let k=0;k<n;k++){
    const a=k*2.39996,r=h*(.303-.022*k);
    const b=[.051*h,.376*h+k*.014*h,.087];
    const tip=[.088*h+r*Math.cos(a),h*(.594+k*.044),r*Math.sin(a)];
    g.beam(c,b,tip,.154,.147,4,.486);
  }
  append(far,near,start);
  for(let k=0;k<n;k++){
    const a=k*2.39996,r=h*(.303-.022*k),x=.088*h+r*Math.cos(a),y=h*(.594+k*.044),z=r*Math.sin(a);
    for(const side of [-1,1]){
      const tip=[x+side*h*.134*Math.sin(a+.27),y+h*(.169+.04*side),z+side*h*.132*Math.cos(a-.17)];
      g.beam(c,[x,y,z],tip,.078,.067,4,.273);
      g.face(0x76543f,[[x,y,z],[x+.027,y+.042,z+.036],[x+.12*side,y+.192*h,z-.096]]);
    }
  }
  g.index=high;
}

export function grove(parent,i,map,seed){
  const g=new Form(),rng=random('orchard/'+i.id+seed),bare=[],mist=[];
  const evergreen=t=>t.kind==='pine'||t.kind==='cypress';
  for(const t of map.trees)if(t.site===i.id)g.place(t.x-i.x,t.y,t.z-i.z,t.angle,()=>{
    const start=g.index.length;
    tree(g,t,rng);
    if(evergreen(t))append(bare,g.index,start);
    else dormant(g,t,bare,mist);
  });
  const rocks=g.index.length;
  for(const b of map.rocks)if(b.site===i.id&&b.kind!=='pillar')g.place(b.x-i.x,b.y,b.z-i.z,b.angle,()=>boulder(g,b,rng));
  append(bare,g.index,rocks);
  const middle=g.index.length;
  g.index=g.index.concat(g.details);g.details=[];
  const high=g.index.length;
  for(const t of map.trees)if(t.site===i.id)g.place(t.x-i.x,t.y,t.z-i.z,t.angle,()=>{
    const start=g.index.length;
    distantTree(g,t);
    if(evergreen(t))append(mist,g.index,start);
  });
  const skerries=g.index.length;
  for(const b of map.rocks)if(b.site===i.id&&b.kind!=='pillar')g.place(b.x-i.x,b.y,b.z-i.z,b.angle,()=>distantStone(g,b));
  append(mist,g.index,skerries);
  const low=g.index.length-high;
  const bareCount=bare.length,mistCount=mist.length,winter=high+low,fog=winter+bareCount;
  g.index=g.index.concat(bare,mist);
  const mesh=coastMesh(parent,i.name+' · grove',g);
  const pigments=seasonal(mesh,i.id,'grove');
  return (distance,light,season)=>{
    pigments(season);
    const far=distance>(light?90:116)**2;
    if(season==='winter')mesh.geometry.setDrawRange(far?fog:winter,far?mistCount:bareCount);
    else mesh.geometry.setDrawRange(far?high:0,far?low:distance>(light?21:55)**2?middle:high);
    mesh.castShadow=distance<80**2&&!light;
  };
}

export function heath(parent,i,map,seed){
  const rng=random('flowers/'+seed+i.id),g=new Form();
  const [green,,sand]=shoreColours[i.id];
  const flowers=i.id==='light'?[0xbb6880,0xe4cee7]:i.id==='green'?[0xeacf56,0xfbf2d1]:[0x909cca,0xc96d45];
  for(let k=0;k<1160;k++){
    const x=(rng()*2-1)*i.rx,z=(rng()*2-1)*i.rz;
    const py=coastGround(i,x,z,seed);
    if(py<.44||trailDistance(i,x,z)<1.531||Math.hypot(x-i.gu,z-i.gv)<2.41)continue;
    const rock=rng()<.117||py<.811;
    const c=tint(rock?sand:green,.577+rng()*.439);
    if(rock){
      const w=.067+rng()*.214;
      g.oval(c,x,py,z,w,w*.435,w*.678,5,3);
      continue;
    }
    const size=.178+rng()*.45,flower=rng()<.212;
    for(let j=0;j<5;j++){
      const a=j*2.36,u=Math.sin(a),v=Math.cos(a),r=size*(.12+rng()*.31);
      const X=x+r*u,Z=z+r*v,Y=py+size*(.413+.564*rng());
      const sx=X+.39*size*u,sz=Z+.34*size*v;
      g.face(c,[[X,py-.117,Z,.689],[sx,Y,sz,1.13],[X+.086*v,py-.117,Z-.086*u,.869]]);
      if(flower&&j<2)g.face(flowers[k%2],[[sx-.074,Y-.014,sz],[sx,Y-.047,sz+.044],
        [sx+.067,Y+.014,sz],[sx,Y+.039,sz-.052]]);
    }
  }
  flowerBanks(g,i,seed,map,rng);
  const mesh=coastMesh(parent,i.name+' · heath',g);
  mesh.castShadow=false;mesh.rotation.y=i.angle;
  const pigments=seasonal(mesh,i.id,'heath');
  return (close,season)=>{
    mesh.visible=close;
    if(close)pigments(season);
  };
}

export function outcrops(parent,map,seed){
  const g=new Form(),rng=random('reefs/'+seed);
  for(const b of map.rocks){
    if(b.kind!=='pillar'&&b.kind!=='reef')continue;
    g.place(b.x-TIDE_X,b.y,b.z,b.angle,()=>{
      if(b.kind==='reef'&&b.height<6.19)distantStone(g,b);
      else boulder(g,b,rng);
    });
  }
  const i=ISLANDS.arch,at=coastPoint(i,0,74);
  g.place(at.x-TIDE_X,0,at.z,i.angle,()=>crown(g,rng));
  const reefs=coastMesh(parent,'Crown Arch and outer skerries',g);
  reefs.position.x=TIDE_X;
  return reefs;
}

export function headlands(parent,seed){
  const rng=random('channel/'+seed),g=new Form();
  // Break the horizon into low headlands. Open reaches between them let
  // a sailor see the water meet the sky even near the chart boundary.
  for(const a of [-2.44,-1.911,-.838,-.39,.129,.98,1.361,2.793]){
    const d=359+rng()*58;
    const n=18+Math.floor(rng()*16),width=87+rng()*111,h=17+rng()*32;
    g.place(Math.sin(a)*d,0,Math.cos(a)*d,a,()=>{
      let last;
      for(let k=0;k<=n;k++){
        const u=k/n,x=width*(u-.5),shape=Math.sin(u*Math.PI)**.68;
        const y=h*shape*(.69+.18*Math.cos(u*19)+.264*rng());
        const v=-15+rng()*18;
        const row=[[x,-3,v-7],[x+2,y*.31,v-5,.671],[x-2,y*.81,v,.871],[x-4,y,v+18]];
        if(last)for(let j=0;j<3;j++){
          const colour=tint(j===2?0x627679:0x48606a,.733+.266*rng());
          g.face(colour,[last[j],last[j+1],row[j+1],row[j]]);
        }
        last=row;
      }
    });
  }
  const mesh=coastMesh(parent,'Distant headlands',g);
  mesh.castShadow=mesh.receiveShadow=false;
  mesh.position.x=TIDE_X;
  return mesh;
}
