// Cosmetic detail grows in deterministic twelve metre plots, on demand.
// The shared geography still chooses every tree, stone and harvest.
import { mulberry32 } from '../../../kit/seed.js';
import { LIMIT, PLACES, BUILDINGS, WEST_FIELD, bank, ground, geography, inFootprint, noise, roadDistance,
  riverX, riverWidth } from '../valley.js';
import { jaySites } from '../nature-sites.js';
import { TAU, tint, mix } from './forms.js';
import { barley } from './barley.js';

const fresh=0x728a4a,pale=0xb7ab58,deep=0x405d33;
function blade(g,x,z,a,h,w,c,low,lean=.481){
  const u=Math.cos(a),v=Math.sin(a);
  const dx=h*v*lean,dz=-h*u*lean;
  const k=g.v(x-w*u,-.112,z-w*v,c,.303);
  g.v(x+w*u,-.112,z+w*v,c,.513);
  if(low){
    g.v(x+dx,h,z+dz,c,1.42);
    g.tri(k,k+1,k+2);return;
  }
  g.v(x+dx*.189+w*u*.571,h*.441,z+dz*.189+w*v*.571,c,1.29);
  g.v(x+dx*.189-w*u*.571,h*.441,z+dz*.189-w*v*.571,c,.897);
  g.v(x+dx-w*u*.371,h,z+dz-w*v*.371,c,1.63);
  g.quad(k,k+1,k+2,k+3);g.tri(k+3,k+2,k+4);
}

export function grass(g,r,low){
  // Blades in a tuft share one point of growth. Splay the older leaves
  // away from upright young ones and put the seed heads above both.
  for(let k=0;k<12;k++){
    const a=k*2.399,radius=Math.sqrt(r())*.97;
    const x=radius*Math.sin(a),z=radius*Math.cos(a);
    const h=(.127+.214*r()**2)*(1.33-.59*radius);
    const color=mix(k%4?fresh:deep,pale,r()*.64);
    const angle=a+.76*r();
    for(let j=0;j<4;j++){
      const u=angle+j*2.44+r()*.259,length=h*(1+.184*r()-.124*j);
      const w=.012+.009*r(),c=tint(color,.887+.376*r());
      if(low&&j>1)continue;
      blade(g,x+.043*Math.sin(u),z+.043*Math.cos(u),u,length,w*(low?1.517:1),c,
        low||j===2,.289+.223*j);
    }
    if(low||k%3!==1)continue;
    const u=Math.cos(angle),v=Math.sin(angle),height=h*1.542;
    const dx=x+v*.139,dz=z-u*.139;
    const p=(t,w,d,b=1)=>[dx+v*d+u*w,height+t,dz-u*d+v*w,b];
    g.face(color,[[x-.01*u,-.103,z-.01*v],[x+.01*u,-.103,z+.01*v],p(.092,0,.037)]);
    g.face(0xd2b26a,[p(-.043,0,-.016,.71),p(.024,-.017,0),p(.143,0,.039,1.32),p(.041,.016,.013)]);
  }
}
function dock(g,x,z,a,h,s){
  const u=Math.sin(a),v=Math.cos(a);
  const pt=(d,w,k)=>[x+s*(u*d+v*w),h+k*s,z+s*(v*d-u*w)];
  const c=mix(0x385339,0x7d9944,.34+.31*Math.cos(a*4));
  const k=g.v(...pt(0,0,-.15),c,.54);
  g.v(...pt(.68,-.24,.26),c,.81);
  g.v(...pt(.64,0,.38),c,1.28);
  g.v(...pt(.68,.24,.29),c,.93);
  g.v(...pt(1,.029,.19),c,1.054);
  g.tri(k,k+1,k+2);g.tri(k,k+2,k+3);
  g.tri(k+2,k+1,k+4);g.tri(k+2,k+4,k+3);
}

export function rushes(g,r){
  for(let k=0;k<27;k++){
    const a=k*2.399,d=.49*Math.sqrt(r()),x=d*Math.sin(a),z=d*Math.cos(a);
    const h=.33+.48*r();
    blade(g,x,z,a+.612,h,.012+.029*r(),k%3?fresh:0xb49f52,k%3===1);
    if(k%7===1){
      const tip=[x+.056,h+.134,z+.03];
      g.beam(0x668241,[x,-.172,z],tip,.019,.018,3,.67);
      g.beam(0x754329,tip,[x+.068,h+.345,z+.035],.068,.073,5,.76);
      g.beam(0xc69951,[x+.068,h+.34,z+.035],[x+.078,h+.452,z+.039],.014,.011,3,.3);
    }
  }
  for(let k=0;k<5;k++)dock(g,0,0,k*2.4,.037,.471);
}

export function flowers(g,r,herb){
  if(herb)for(let i=0;i<13;i++)dock(g,.042,-.034,2.4*i,.123,.31+.321*r());
  const colors=herb?[0xfff2d3,0xffd27a,0xfbfcdb]:[0xd2ba81,0xf9dcc9,0x8976b5,0xb48053];
  for(let i=0;i<(herb?11:6);i++){
    const x=(r()-.5)*.792,z=(r()-.5)*.731,a=i*2.4;
    const h=(herb?.39:.14)+r()*.31;
    const c=colors[i%colors.length],u=x+.131*Math.sin(a),v=z+.131*Math.cos(a);
    g.face(deep,[[x-.014,-.127,z],[x+.017,-.127,z],[u+.003,h,v],[u-.008,h,v]]);
    if(herb){
      dock(g,x,z,a+.591,h*.45,.287);
      const base=[u,h,v];
      g.oval(0xf6a747,...base,.038,.03,.038,6,3);
      for(let k=0;k<6;k++){
        const t=TAU*k/6+i,m=Math.sin(t),n=Math.cos(t);
        const point=(d,w,y)=>[u+d*m+w*n,h+y,v+d*n-w*m];
        g.face(c,[base,point(.076,-.042,.016),point(.112,0,.046),point(.076,.042,.017)]);
      }
    }else{
      blade(g,x,z,a,.224,.029,deep,true);
      const k=g.v(u,h-.015,v,c,.72);
      for(let j=0;j<5;j++){
        const t=TAU*j/5+i;
        g.v(u+.053*Math.sin(t),h+.038*(j%2),v+.053*Math.cos(t),c,1.18);
        g.tri(k,k+1+j,k+1+(j+1)%5);
      }
    }
  }
}

export function grain(g,r){
  const straw=0xbf9a48,awn=0xf1cf77;
  for(let k=0;k<17;k++){
    const a=k*2.399,d=.626*Math.sqrt(r()),x=d*Math.sin(a),z=d*Math.cos(a);
    const h=.59+.411*r(),u=x+.16*r(),v=z-.07;
    const c=tint(straw,.82+.321*r());
    g.beam(c,[x,-.13,z],[u,h,v],.024,.023,3,.69);
    blade(g,x,z,a,h*.67,.037,k%2?fresh:c,false);
    barley(g,u,h,v,.82+a*.058,k%2?awn:c);
  }
}

// Cut stems and basal leaves show which patch has already been gathered.
// They have no collision or reward and retire when the same node regrows.
export function stubble(g,r,barley){
  for(let k=0;k<(barley?24:7);k++){
    const a=k*2.399,d=(barley?.581:.169)*Math.sqrt(r());
    const x=d*Math.sin(a),z=d*Math.cos(a);
    if(!barley){
      dock(g,x,z,a,.027,.104+.078*r());
      continue;
    }
    const h=.067+.121*r(),u=x+.029*r();
    const c=tint(0xbe994e,.82+.341*r());
    g.face(c,[[x-.018,-.156,z],[x+.017,-.156,z],[u+.008,h,z+.017],[u-.009,h,z+.017]]);
    g.face(c,[[x,-.156,z-.013],[x,-.156,z+.016],[u,h,z+.026],[u,h,z+.009]]);
    if(k%3===1)g.face(0xe0c16f,[[u-.009,.017,z],[u+.029,.021,z],[u+.317,.023,z+.122]]);
  }
}

const SIZE=12;
function generate(seed,i,j,clearings){
  const r=mulberry32(seed^Math.imul(i,36456167)^Math.imul(j,91287313));
  const all=[],x0=i*SIZE,z0=j*SIZE;
  const houses=clearings.filter(b=>{
    const reach=(SIZE+b.width+b.depth)*.5+.524;
    return Math.abs(b.x-x0-SIZE*.5)<reach&&Math.abs(b.z-z0-SIZE*.5)<reach;
  });
  function plant(x,z,kind){
    if(Math.abs(x)>LIMIT||Math.abs(z)>LIMIT)return;
    if(kind!=='pebbles'&&houses.some(b=>inFootprint(x,z,b,.261)))return;
    for(const tree of jaySites())for(const q of tree.plots)if((q.x-x)**2+(q.z-z)**2<1.39**2)return;
    const y=ground(x,z,seed);
    if(y>32&&kind!=='pebbles')return;
    const dx=(ground(x+.44,z,seed)-y)/.44,dz=(ground(x,z+.44,seed)-y)/.44;
    if(dx*dx+dz*dz>1.054)return;
    const size=kind==='grass'?.691+r()*.871:.52+r()*.93;
    const item={x,y,z,dx,dz,angle:r()*TAU,scale:size,kind};
    // Keep blades outside the sectioned hill storehouse. Consume the same
    // random values first, so later decorative placements do not move.
    if(kind!=='pebbles'&&houses.some(b=>b.site==='hill'&&b.kind==='granary'&&inFootprint(x,z,b,2.0)))return;
    all.push(item);
  }
  for(let k=0;k<57;k++){
    const x=x0+r()*SIZE,z=z0+r()*SIZE;
    const edge=bank(x,z,seed);
    if(edge<-.21)continue;
    const road=roadDistance(x,z);
    if(road<2.012||Math.hypot(x-PLACES.camp.x,z-PLACES.camp.z)<4.61){
      if(r()<.21)plant(x,z,'pebbles');
    }else if(edge<1.21)plant(x,z,'rush');
    else{
      const mass=noise(.121*x,.11*z,seed+432);
      if(mass<.306&&r()>.167)continue;
      plant(x,z,r()<.093&&mass>.43?'wildflower':'grass');
    }
  }
  // Small stands follow the water between the ford and the river bend.
  // Seed their positions by row so the edge of a plot cannot split one.
  if(x0<=36&&x0>=-36)for(const side of [-1,1]){
    const bankRng=mulberry32(seed+Math.imul(j,942337)+side);
    for(let k=0;k<9;k++){
      const z=z0+SIZE*(k+bankRng())/9,u=bankRng();
      if(noise(z*.147,side,seed)<.36||Math.abs(z)<3.8)continue;
      const x=riverX(z,seed)+side*(riverWidth(z,seed)+u*.94-.22);
      if(x>=x0&&x<x0+SIZE&&roadDistance(x,z)>2.8)plant(x,z,'rush');
    }
  }
  return all;
}

export function meadow(seed){
  const plots=new Map(),clearings=BUILDINGS.concat(WEST_FIELD,geography(seed).keys.all);
  return (p,camera,dir,water,winter,sparse,add,planes,tent)=>{
    const r=sparse?23:42,near=sparse?11.2:20;
    const eye=camera.position;
    const x0=Math.floor((p.x-r)/SIZE),x1=Math.floor((p.x+r)/SIZE);
    const z0=Math.floor((p.z-r)/SIZE),z1=Math.floor((p.z+r)/SIZE);
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const key=(i+32)*128+j+32;
      let plot=plots.get(key);
      if(!plot){
        plot=generate(seed,i,j,clearings);
        plots.set(key,plot);
      }
      plant:for(const q of plot){
        const dx=q.x-eye.x,dz=q.z-eye.z,d=dx*dx+dz*dz;
        if(d>r*r||dx*dir.x+dz*dir.z< -5||q.y<water-.23)continue;
        if(d>8*8){
          const pad=2.13+q.scale*1.36+.174*Math.sqrt(d);
          for(let k=0;k<4;k++)if(planes[k].distanceToPoint(q)< -pad)continue plant;
        }
        // Filter after sampling to keep all other plants in place.
        if(tent&&inFootprint(q.x,q.z,tent,.261))continue;
        const grass=q.kind==='grass';
        if(winter&&(q.kind==='wildflower'||grass&&Math.sin(q.x*43+q.z*33)<.46))continue;
        const kind=grass&&d>near*near?'grassL':q.kind;
        add(kind,q,q.scale*(winter?.746:1));
      }
    }
  };
}
