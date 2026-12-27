// sloop({seed}) faces +Z. Set X,Z and bearing before animate(ship,state).
// State uses ground:w, yaw (zero north), time, dt, speed, turn, reefed,
// deployed and reduced. The root takes the tide, heave, pitch and heel.
// Position each standing actor with ship.localToWorld after animating.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { TIDE_X, seaFlow, tideLevel } from '../tidewater.js';
import { Form, TAU, distanceDetail, lerp, mix, paint, random, sat, tint } from './forms.js';
import { brass, cord, dark, linen } from './cloth.js';
import { oak, bark, plank, split, hinge as iron, copper, shadow, river, royal } from './joinery.js';
import { hinge, handle, tillerAngle } from './helm.js';
import { motion } from './rig.js';
import { breeze, cloth } from './wind.js';

const mast=.824,foot=2.917;
const frames=[
  [-3.035,.691,1.133],[-2.71,1.03,1.034],[-2.085,1.235,.972],[-1.34,1.333,.947],
  [-.417,1.388,.949],[.398,1.342,.972],[1.185,1.219,.991],[1.926,.976,1.038],
  [2.552,.657,1.116],[3.097,.327,1.216],[3.468,.072,1.312]
];

function hull(g,rng,dye){
  const rail=(s,k,h=0)=>[s*frames[k][1],frames[k][2]+h,frames[k][0]];
  const planks=[[-.62,.07,bark],[-.39,.535,0x492523],[-.205,.793,0x843e32],
    [.017,.92,0x9d4834],[.103,.958,0xccaf72],[.252,.989,0x1f4446],
    [.438,1,dye],[.617,1.004,dye],[.723,1.007,tint(dye,.59)],[.78,1.009,split],[1,1,dye]];
  const at=(k,j,s)=>{
    const [z,w,edge]=frames[k],[h,f]=planks[j];
    const rise=(edge-1)*(.766+.234*h)+.27*(z/3.48)**4*(1-h);
    return [s*w*f,h+rise,z*(.937+h*.063)];
  };
  for(let k=1;k<frames.length;k++){
    const [z0,x0]=frames[k-1],[z1,x1]=frames[k];
    for(const s of [-1,1]){
      for(let j=1;j<planks.length;j++){
        const shade=tint(planks[j][2],.87+rng()*.201);
        const a=at(k-1,j,s),b=at(k,j,s);
        g.face(shade,[at(k-1,j-1,s),at(k,j-1,s),b,a]);
        if(j>=5&&j<9)g.beam(j===8?brass:bark,a,b,.023,.017);
      }
      g.face(oak,[[s*(x0-.06),.741,z0],rail(s,k-1),rail(s,k),[s*(x1-.06),.741,z1]]);
      g.beam(oak,rail(s,k-1),rail(s,k),.101,.078);
      g.beam(split,rail(s,k-1,.049),rail(s,k,.049),.052,.019);
      if(k<10){
        const p=rail(s,k);
        g.beam(bark,[p[0]-.048*s,.741,p[2]],p,.071,.084);
        g.oval(brass,...rail(s,k,.063),.038,.029,.038,6,4);
      }
    }
    // Full-width transverse oak deck with a dark caulking seam.
    const count=Math.ceil((z1-z0)/.178);
    for(let n=0;n<count;n++){
      const t=n/count,q=(n+1)/count;
      const point=(s,p,y=.76)=>[s*(lerp(x0,x1,p)-.05),y,lerp(z0,z1,p)];
      g.face(tint(plank,1.03+rng()*.32),[point(-1,t),point(-1,q),point(1,q),point(1,t)]);
      g.face(bark,[point(-1,t,.762),point(-1,t+.059/count,.762),point(1,t+.059/count,.762),point(1,t,.762)]);
    }
  }
  for(let n=1;n<planks.length;n++){
    const colour=n>4?dye:bark;
    g.face(colour,[at(0,n-1,-1),at(0,n,-1),at(0,n,1),at(0,n-1,1)]);
  }
  g.beam(oak,rail(-1,0),rail(1,0),.115,.095);
  g.beam(oak,[0,-.473,-2.788],[0,-.636,2.147],.149,.196);
  g.beam(bark,[0,-.621,2.139],[0,1.388,3.493],.156,.163);
  g.beam(split,[0,1.029,2.344],[0,1.55,4.412],.144,.144,8,.35);
  for(const z of [3.315,3.406,3.497])g.beam(cord,[0,1.034+.252*(z-2.344),z],[0,1.046+.252*(z-2.344),z+.051],.143,.143,8);
  // Waterline drains, rubbing strips and stem plates.
  g.detail(()=>{
    for(const s of [-1,1]){
      for(let k=2;k<=6;k++){
        g.box(shadow,s*(frames[k][1]+.012),.825,frames[k][0],.028,.049,.108);
      }
      for(let k=6;k<10;k++){
        const p=at(k,9,s),q=at(k+1,9,s);
        p[1]-=.133;
        q[1]-=.133;
        g.beam(brass,p,q,.018,.018);
      }
    }
  });
  // Belaying pins, rail cleats, companion hatch and a coil of spare line.
  g.box(bark,0,.788,-.506,.562,.082,.956);
  for(let j=-3;j<=3;j++)g.box(plank,0,.841,-.506+j*.121,.534,.046,.104);
  for(const s of [-1,1]){
    g.box(iron,s*.197,.873,-.506,.04,.018,.844);
    for(const k of [1,6,8]){
      const [x,y,z]=rail(s,k);
      g.box(iron,x,y+.089,z,.053,.077,.077);
      g.box(iron,x,y+.14,z,.067,.035,.222);
    }
  }
  g.detail(()=>{
    const loop=t=>[.191*Math.sin(t*TAU)-.657,.798+.028*t,-1.745+.264*Math.cos(t*TAU)];
    for(let j=0;j<44;j++)g.beam(cord,loop(j/14),loop((j+1)/14),.036,.036,5);
  });
}

function standing(g,dye){
  g.beam(oak,[0,.72,mast],[0,7.365,mast],.221,.222,10,.39);
  g.loft(bark,[[.766,.193,.192,0,mast],[.927,.161,.163,0,mast]],10);
  for(const y of [.874,2.72,2.79,2.87,4.86,6.64,6.769,7.22]){
    const d=.259-.0194*y;
    g.beam(y===.874?brass:cord,[0,y,mast],[0,y+.069,mast],d,d,9);
  }
  g.oval(brass,0,7.389,mast,.091,.12,.091,8,4);
  for(const s of [-1,1]){
    const a=[s*1.31,.996,.19],b=[s*1.204,.99,1.298];
    const top=[s*.049,6.66,mast];
    g.beam(dark,a,top,.029,.029,5);
    g.beam(dark,b,top,.031,.031,5);
    g.beam(cord,[s*.71,1.12,-2.952],top,.026,.026,5);
    for(const p of [a,b]){
      const end=p.map((v,i)=>lerp(v,top[i],.061));
      g.beam(oak,p,end,.085,.063,6);
      g.beam(brass,end,[end[0],end[1]+.041,end[2]],.086,.066,6);
    }
    g.detail(()=>{
      for(let i=0;i<8;i++){
        const t=.113+i*.068;
        g.beam(cord,a.map((v,j)=>lerp(v,top[j],t)),b.map((v,j)=>lerp(v,top[j],t)),.027,.027,5);
      }
    });
    // A stern lantern set in a pierced brass cage.
    const x=s*.677,z=-2.978;
    g.beam(bark,[x,.87,z],[x,1.49,z],.074,.071,7);
    g.loft(0xffc763,[[1.298,.098,.098,x,z],[1.578,.124,.124,x,z]],6);
    g.loft(copper,[[1.57,.147,.147,x,z],[1.703,.048,.048,x,z]],6);
    for(let k=0;k<6;k++){
      const a=k*TAU/6;
      g.beam(brass,[x+.098*Math.sin(a),1.297,z+.098*Math.cos(a)],
        [x+.124*Math.sin(a),1.578,z+.124*Math.cos(a)],.016,.016);
    }
    g.beam(dye,[x,1.251,z],[x,1.318,z],.223,.223,6);
  }
  g.beam(dark,[0,6.649,mast],[0,1.479,4.21],.033,.033,5);
  g.beam(cord,[0,1.509,4.21],[0,.53,3.091],.031,.031,5);
}

function rudder(g){
  g.beam(oak,[0,-1.81,0],[0,.101,0],.174,.156,8);
  g.face(bark,[[0,-.29,.061],[0,-.29,-.36],[0,-1.71,-.521],[0,-1.82,.06]]);
  for(const y of [-1.39,-.43,-.072])g.box(iron,0,y,-.064,.172,.082,.348);
  g.beam(oak,[0,.02,0],[0,.46,1.152],.109,.097,8,.71);
  g.beam(split,[0,.454,1.148],[handle[0],handle[1]+.011,handle[2]+.079],.077,.069,8,.68);
  g.oval(brass,handle[0],handle[1]+.012,handle[2]+.089,.048,.048,.055);
}

function panel(g,point,n,m,c,trim){
  let prev;
  for(let j=0;j<=m;j++){
    const row=[];
    for(let i=0;i<=n;i++){
      const [x,y,z]=point(i/n,j/m);
      row.push(g.v(x,y,z,c,.91+.031*(i%2)+.079*j/m));
      if(j&&i)g.quad(prev[i-1],prev[i],row[i],row[i-1]);
      if(j>0&&i%2===0)g.beam(tint(c,.61),point(i/n,(j-1)/m),[x,y,z],.013,.013,4);
      if(i&&(j===0||j===m))g.beam(trim,point((i-1)/n,j/m),[x,y,z],.041,.037,5);
    }
    prev=row;
  }
}
function canvas(g,dye){
  const panelAt=(u,v,side=0)=>[
    .52*Math.sin(u*Math.PI)*(.634+.42*Math.sin(v*Math.PI))+.012*Math.sin(u*TAU*7)+side,
    .117+v*(3.694+.546*u)+.059*Math.sin(u*Math.PI),-.068-(3.153-.386*v)*u
  ];
  panel(g,panelAt,14,8,0xf0d9ad,cord);
  for(let i=0;i<14;i++){
    const a=i/14,b=(i+1)/14;
    for(const side of [-.017,.017]){
      g.face(dye,[panelAt(a,0,side),panelAt(b,0,side),panelAt(b,.061,side),panelAt(a,.061,side)]);
      g.face(royal,[panelAt(a,.076,side),panelAt(b,.076,side),panelAt(b,.091,side),panelAt(a,.091,side)]);
    }
  }
  // Follow the camber panel by panel. A flat decal cuts through the middle
  // of a full sail and disappears from the leeward side.
  for(const side of [-.026,.026])for(const s of [-1,1]){
    const wing=[[0,-.14,-.14],[.2,.21,-.015],[.25,.232,.03],[.45,.316,.147],
      [.66,.406,.27],[.82,.36,.281],[1,.30,.30]];
    const at=(u,v)=>panelAt(.5+u*s*.317,.547+v*.272,side);
    for(let k=1;k<wing.length;k++){
      const [x,a,b]=wing[k-1],[y,c,d]=wing[k];
      g.face(dye,[at(x,a),at(y,c),at(y,d),at(x,b)]);
    }
    g.face(dye,[at(0,-.14),at(.25,.03),at(.036,-.31),at(-.17,-.60)]);
  }
  g.beam(oak,[0,3.814,-.028],[0,4.359,-2.931],.082,.079,7,.67);
  g.beam(cord,[0,4.347,-2.878],[0,.045,-3.281],.021,.021,5);
}
function jib(g){
  const at=(u,v)=>[(.646+.184*Math.sin(Math.PI*u))*(1-u)*(1-v),
    lerp(2.308-.767*u,6.491,v),lerp(1.06+3.07*u,.898,v)];
  panel(g,at,10,8,0xdcc898,royal);
  g.beam(dark,at(0,0),[1.174,1.026,1.318],.028,.028,5);
}

function pennon(g,dye){
  let last;
  for(let k=0;k<=12;k++){
    const u=k/12,x=1.649*u,y=-.041*Math.sin(u*5),z=.124*Math.sin(u*TAU);
    const a=[x,y,z],b=[x,y-.353+.277*u,z];
    if(last){
      g.face(k<4?dye:k===4?linen:royal,[last[0],last[1],b,a]);
      g.beam(brass,last[0],a,.015,.015,4);
    }
    last=[a,b];
  }
  cloth(g,0,0,0,1.65,'pennant');
}

function trim(a,state){
  const {ship,tiller,boom,main,jib,flag,bundle,flow}=a,world=state.ground??a.world;
  const yaw=state.yaw??Math.PI-ship.rotation.y,x=ship.position.x-TIDE_X,z=ship.position.z;
  const time=state.reduced?0:state.time??0;
  const speed=state.speed||0,s=Math.sin(yaw),c=Math.cos(yaw);
  seaFlow(world,ship.position.x,z,flow);
  const forward=flow.windX*s-flow.windZ*c-speed,cross=-flow.windX*c-flow.windZ*s;
  const wind=Math.max(.1,Math.hypot(forward,cross));
  const sheet=(.149+.949*sat(.5+forward*.5/wind));
  const target=Math.tanh(cross*1.14);
  const paused=state.time!=null&&a.last===state.time;
  const f=state.dt==null||a.tack==null||state.reduced?1:paused?0:1-Math.exp(-8.31*Math.max(0,state.dt));
  a.last=state.time;
  const tack=a.tack=lerp(a.tack??target,target,f);
  const set=state.deployed!==false,reef=state.reefed===true;
  const strength=state.reduced?0:world.weather==='storm'?1.57:world.weather==='rain'?1.2565:1;
  const beat=.68*x+.414*z+time*1.858,swell=-.249*x+.563*z-time*1.491;
  const tilt=state.reduced?0:(set?.087:.011)*tack*sat(wind*.153)*(reef?.54:1);
  // The hull averages the short ripples. Project the two long wave slopes
  // onto its own axes so a crest rolls an abeam boat and lifts a facing bow.
  const wave=.064*strength*Math.cos(beat),rise=.051*strength*Math.cos(swell);
  const dx=.68*wave-.249*rise,dz=.414*wave+.563*rise;
  ship.position.y=tideLevel(world)+strength*(.064*Math.sin(beat)+.051*Math.sin(swell));
  ship.rotation.set(.782*(dz*c-dx*s),Math.PI-yaw,-.894*(dx*c+dz*s)-tilt,'YXZ');
  ship.userData.speed=speed;
  tiller.rotation.y=tillerAngle(state.turn);
  boom.rotation.y=set?-tack*sheet:0;
  main.visible=set;bundle.visible=!set;
  main.scale.set((tack<0?-1:1)*(.014+sat(Math.abs(tack)*1.3)*.972),reef?.67:1,1);
  jib.visible=set&&!reef;
  jib.scale.x=(tack<0?-1:1)*(.016+.968*Math.abs(tack));
  flag.rotation.y=Math.atan2(-forward,cross);
  a.stream(time,state);
}

export function sloop({seed=0}={}){
  const ship=new T.Group(),rng=random('sloop/'+seed);
  ship.name='Tidewater · sloop';
  ship.userData.sloop=true;
  const dye=mix(river,[0x284046,0x225044,0x305885][Math.floor(rng()*3)],.47);
  function part(name,build,parent=ship){
    const g=new Form();
    build(g);
    const mesh=new T.Mesh(g.geometry(),paint);
    mesh.name=name;mesh.receiveShadow=mesh.castShadow=true;
    distanceDetail(mesh,34);
    parent.add(mesh);
    if(g.wind)mesh.userData.stream=breeze(mesh,g,seed);
    return mesh;
  }
  part('Hull',g=>{hull(g,rng,dye);standing(g,dye);});
  const tiller=part('Tiller',rudder);tiller.position.set(...hinge);
  const boom=part('Boom',g=>{
    g.beam(oak,[0,0,.03],[0,0,-3.357],.117,.117,8,.71);
    for(const z of [-.156,-.764,-1.704,-2.784,-3.29])g.beam(cord,[0,0,z],[0,0,z+.058],.132,.132,7);
  });
  boom.position.set(0,foot,mast);
  const main=part('Mainsail',g=>canvas(g,dye),boom);
  const bundle=part('Furled sail',g=>{
    g.beam(linen,[0,.136,0],[0,.136,-3.111],.261,.227,9,.76);
    for(let k=0;k<7;k++)g.beam(oak,[0,.125,-.069-k*.486],[0,.125,-.111-k*.486],.273,.25,8);
  },boom);
  const headsail=part('Jib',jib);
  const flag=part('Mast pennon',g=>pennon(g,dye));flag.position.set(0,7.301,mast);
  const actor={ship,tiller,boom,main,bundle,jib:headsail,flag,stream:flag.userData.stream,
    flow:{},world:{seed,tick:0},update:trim};
  motion(ship,actor);
  trim(actor,{yaw:Math.PI});
  actor.tack=null;
  return ship;
}
