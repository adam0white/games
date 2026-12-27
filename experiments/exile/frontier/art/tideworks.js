// Working waterfronts. The dock T, bollards and foundations use the
// surveyed collision dimensions in tidewater.js.
import { PIER_HEIGHT } from '../tidewater.js';
import { Form, TAU, tint, lerp, random } from './forms.js';
import { brass, cord, linen } from './cloth.js';
import { door, roof, windowBox } from './homes.js';
import { coastMesh, seasonal } from './coast.js';
import { breeze } from './wind.js';
import { bellrope, dryingRack, landingGoods } from './strand.js';
import { oak,bark,plank,split,stone,limestone,plaster,slate,shadow,hinge,clay,copper,
  river,royal,canvas,lamp,pennant,crate,barrel,sack,hanging } from './joinery.js';

const paint={roads:0x285f83,light:royal,green:0x3c7057,salt:0x9d412e,arch:0x3d5f67};

function landing(g,i,map,rng){
  const h=PIER_HEIGHT,dye=paint[i.id];
  for(let k=0;k<64;k++){
    const z=-5.875+k*.25,w=k>=48?8.46:5.8;
    const start=g.color.length;
    g.box(tint(plank,.862+rng()*.428),0,h-.085,z,w,.17,.239);
    for(let j=start;j<g.color.length;j+=3){
      const f=g.xyz[j+1]<h-.04?.71:g.xyz[j]<0?.962:.872;
      g.color[j]*=f;g.color[j+1]*=f;g.color[j+2]*=f;
    }
    if(k%3===0)g.detail(()=>{
      for(const s of [-1,1])g.oval(hinge,(w*.5-.374)*s,h,z,.027,.018,.027,5,3);
    });
  }
  for(const x of [-2.56,0,2.56])g.box(bark,x,h-.268,2,.232,.282,16);
  for(const side of [-1,1]){
    g.box(oak,side*3.776,h-.267,8,.214,.26,4.031);
    for(const v of [-4,0,4,7,9.58]){
      const x=side*(v<6?2.67:3.93),y=v===7?3.488:1.863;
      g.beam(bark,[x,-4.5,v],[x,y,v],.312,.317,8,.851);
      for(const dy of [-.262,-.201,-.14])g.beam(cord,[x,y+dy,v],[x,y+dy+.047,v],.328,.328,8);
      g.beam(dye,[x,y-.102,v],[x,y+.013,v],.314,.313,8);
      if(v===7){
        g.box(oak,x-side*.251,3.342,v,.681,.101,.109);
        g.place(x-side*.236,3.234,v,side*Math.PI/2,()=>lamp(g,0,0,0,1.13));
        pennant(g,x,y,v,1.61,dye,false);
      }
      if(v===0||v===4){
        g.beam(oak,[x,h-.3,v-3.964],[x,-1.361,v],.182,.184);
        const rope=t=>[x,1.684-.306*Math.sin(t*Math.PI),v-4*t];
        for(let k=0;k<7;k++)g.beam(cord,rope(k/7),rope((k+1)/7),.046,.046,5);
      }
    }
    g.box(dye,side*2.78,h+.028,.032,.211,.084,12.11);
    g.box(dye,side*3.961,h+.028,8,.208,.087,4.03);
  }
  // The outer edge remains open for the gangplank and all six landings.
  for(let n=0;n<8;n++){
    const x=(n-3.5)*.374;
    g.box(n%2?linen:dye,x,h-.053,10,.366,.129,.047);
  }
  landingGoods(g,i,map,dye);
}

function house(g,b,rng){
  const {width:w,depth:d,kind,site}=b;
  const dye=paint[site],store=kind==='store'||kind==='press',high=kind==='customs';
  const eave=high?4.9:store?3.3:3.793,peak=eave+(high?2.816:2.16);
  const wide=w>d;
  const wall=store?0xbd865c:site==='light'?0xd2ccbb:plaster;
  g.box(stone,0,-1.38,0,w,3.84,d);
  g.box(wall,0,eave*.5+.187,0,w-.19,eave-.37,d-.19);
  for(let side=0;side<4;side++){
    const span=side%2?d:w,z=(side%2?w:d)*.5;
    g.place(0,0,0,side*Math.PI/2,()=>{
      if(!!(side%2)===wide)g.face(wall,[[-span*.49,eave-.074,z-.085],[span*.49,eave-.074,z-.085],[0,peak,z-.085]]);
      for(const h of [.588,eave-.089])g.box(bark,0,h,z-.026,span,.203,.157);
      for(const s of [-1,1])g.box(oak,(span*.5-.116)*s,eave*.499,z-.085,.214,eave,.214);
      const n=Math.floor(span/2.646);
      for(let k=0;k<n;k++){
        const x=span*((k+.5)/n-.5);
        if(!side&&Math.abs(x)<1.991)continue;
        windowBox(g,x,1.939,z-.041,.976,1.204,dye);
      }
      if(side===0||high&&side===2)door(g,0,.156,z+.027,store?1.61:1.29,2.402,high);
      if(high){
        g.box(dye,0,3.203,z,span,.187,.188);
        for(let k=0;k<n;k++){
          const x=span*((k+.5)/n-.5);
          windowBox(g,x,4.001,z-.057,.86,.773,dye,false);
        }
      }
    });
  }
  g.place(0,0,0,wide?Math.PI/2:0,()=>roof(g,(wide?d:w)+.79,(wide?w:d)+.84,eave,peak,
    site==='green'?clay:site==='light'?0x3e444d:slate,rng));
  if(!store){
    const x=-w*.297,z=-d*.244;
    g.box(limestone,x,peak-.73,z,.847,3.35,.884);
    g.box(stone,x,peak+.962,z,.961,.277,.987);
    lamp(g,1.038,2.667,d*.5+.265);
  }
  if(kind==='drying')dryingRack(g,w,d);
  if(high){
    hanging(g,dye,1.216,2.64,-1.451,4.682,d*.5+.29);
    pennant(g,0,peak,0,3.016,dye);
    g.detail(()=>{
      crate(g,-4.99,.053,d*.49,.716);
      sack(g,-4.184,.03,d*.497,.981,canvas,true,royal);
    });
  }
}

function westlight(g){
  const ring=(colour,y,h,a,b=a)=>g.loft(colour,[[y,a,a,0,0,.787],[y+h,b,b]],16,null,true,-Math.PI/16);
  ring(stone,-3.64,4.84,3.495,3.316);
  ring(limestone,1.182,1.568,3.237,2.819);
  for(let k=0;k<5;k++){
    const r=2.814-.217*k;
    ring(k%2?royal:0xe5d9c4,2.741+k*1.821,1.824,r,r-.215);
    g.detail(()=>{
      for(let j=0;j<4;j++)g.place(0,0,0,j*Math.PI/2+k%2*Math.PI/4,()=>{
        const h=3.681+k*1.821;
        g.box(shadow,0,h,r-.143,.437,1.046,.089);
        g.box(0xc38749,0,h,r-.097,.261,.815,.049);
        g.box(limestone,0,h-.577,r-.038,.761,.139,.343);
      });
    });
  }
  door(g,0,.216,3.24,1.42,2.461,true);
  ring(0x655e59,11.813,.518,1.836,2.69);
  ring(0xdeceb5,12.31,.427,2.723);
  ring(hinge,12.735,.243,1.608);
  ring(copper,15.293,.34,2.044);
  ring(copper,15.62,1.35,1.84,.132);
  ring(brass,16.97,.651,.132,.069);
  g.oval(brass,0,17.68,0,.217,.252,.217);
  for(let k=0;k<16;k++){
    const a=TAU*k/16,x=Math.sin(a),z=Math.cos(a);
    const at=(r,y,k=0)=>[r*Math.sin(a+k*TAU/16),y,r*Math.cos(a+k*TAU/16)];
    if(!(k%2))g.beam(hinge,[1.462*x,12.85,1.462*z],[1.462*x,15.433,1.462*z],.142,.141,7);
    g.beam(hinge,at(2.504,12.693),at(2.504,13.615),.068,.068);
    g.beam(hinge,at(2.504,13.615),at(2.504,13.615,1),.079,.079);
    g.beam(hinge,at(2.504,13.208),at(2.504,13.208,1),.046,.046);
  }
  g.loft(0xffba5a,[[12.89,.567,.567],[13.704,.811,.811],[14.601,.612,.612],
    [15.33,.371,.371]],12,(q,k,j)=>{if(j%2)q[3]*=.716;});
}

function arcade(g,z,w,n,y,scale){
  const r=(w/n-.32)*.5,span=w/n;
  for(let i=0;i<=n;i++){
    const x=-w*.5+i*span;
    g.beam(limestone,[x,-.263,z],[x,y,z],.356,.37,8);
    for(const h of [.196,y-.043])g.box(plaster,x,h,z,.512,.284,.527);
    if(i===n)continue;
    const centre=x+span*.5,deep=y<2?0x453736:0x825c45;
    g.box(deep,centre,y*.51,z-.161,span,y,.066);
    const point=(j,R,front)=>[x+span*.5+R*Math.cos(j*Math.PI/9),y+scale*R*Math.sin(j*Math.PI/9),z+front];
    for(let j=0;j<9;j++){
      g.face(j%2===1?limestone:0xedcfab,[point(j,r,.177),point(j,r+.259,.177),
        point(j+1,r+.259,.177),point(j+1,r,.177)]);
      g.face(0x896d59,[point(j,r,.178),point(j+1,r,.178),point(j+1,r,-.141),point(j,r,-.141)]);
      g.face(deep,[[centre,y,z-.125],point(j,r,-.124),point(j+1,r,-.124)]);
    }
    if(y<2){
      g.beam(hinge,[centre,y+.272,z],[centre,y-.059,z],.069,.067);
      g.loft(0xb58541,[[y-.728,.323,.323,centre,z],[y-.637,.286,.286,centre,z],
        [y-.135,.174,.174,centre,z],[y-.037,.048,.048,centre,z]],8);
      g.oval(brass,centre,y-.775,z,.066,.096,.067,6,3);
      continue;
    }
    if(i===(n-1)*.5){
      door(g,centre,.119,z-.062,1.56,2.74);
      continue;
    }
    const dye=i%2?0x436959:0x2c6665;
    g.box(0x304247,centre,1.573,z-.104,span*.606,1.594,.086);
    g.box(0x675138,centre,.541,z+.061,span-.376,1.01,.299);
    g.box(limestone,centre,1.039,z+.108,span-.328,.157,.361);
    g.detail(()=>{
      for(const sign of [-1,1]){
        g.box(dye,centre+sign*span*.253,1.687,z-.027,span*.208,1.277,.096);
        g.box(split,centre+sign*.114,1.637,z-.039,.206,.957,.082);
      }
      g.box(oak,centre,1.671,z+.025,span*.732,.081,.094);
      g.box(oak,centre,1.72,z+.016,.061,1.116,.093);
      for(let k=0;k<5;k++){
        const a=centre+(k-2)*span*.149;
        g.box(dye,a,.523,z+.241,.172,.772,.074);
        const Y=1.107+.069*Math.sin(k*2.364);
        g.oval(k%2?0x5d772f:0x809343,a,Y,z+.282,.296,.199,.154,6,3);
        g.oval(k%3===1?0xf3df98:0xca765c,a-.057,Y+.072,z+.399,.068,.065,.048,5,3);
      }
      const at=t=>[x+.087+(span-.162)*t,2.88-.341*Math.sin(t*Math.PI),z+.286+.137*t];
      for(let j=0;j<8;j++){
        const a=at(j/8),b=at((j+1)/8);
        g.beam(0x4d5729,a,b,.031,.042,5);
        const y=a[1]+.067*Math.sin(j*4);
        g.face(j%2?0x779138:0x5b7a36,[a,[a[0]+.217,y+.031,a[2]+.082],
          [a[0]+.114,y-.296,a[2]+.116],[a[0]-.099,y-.076,a[2]+.094]]);
      }
    });
  }
}

function priory(g,b,rng){
  const w=b.width,d=b.depth,cloister=b.kind==='cloister',h=cloister?3.735:5.68;
  g.box(stone,0,-1.72,0,w,3.964,d);
  g.box(0xd9ad82,0,h*.5,0,w-.121,h,d-.121);
  if(cloister){
    for(const s of [-1,1])g.place(0,0,0,s*Math.PI/2,()=>arcade(g,w/2+.179,d-.584,4,2.316,.811));
    roof(g,w+.681,d+.512,h,h+1.438,clay,rng);
    return;
  }
  for(const s of [-1,1])g.place(0,0,0,s===1?0:Math.PI,()=>{
    arcade(g,d*.5+.169,w-.477,5,2.336,.794);
    for(let i=-2;i<=2;i++)windowBox(g,i*2.81,4.56,d*.5+.024,1.016,1.429,copper,false);
    g.box(limestone,0,3.644,d*.5+.152,w,.279,.408);
  });
  g.place(0,0,0,Math.PI/2,()=>roof(g,d+.631,w+.541,h,h+2.251,clay,rng));
  g.place(w*.317,0,1.17,0,()=>{
    g.box(0xe5c193,0,7.631,0,3.512,5.736,3.419);
    for(let j=0;j<4;j++)g.place(0,8.35,0,j*Math.PI/2,()=>arcade(g,1.927,2.884,2,1.334,.856));
    g.box(limestone,0,10.535,0,4.03,.411,4.126);
    g.loft(0x7a4c32,[[10.692,3.014,3.014],[10.899,2.831,2.831],[13.19,.083,.083]],4,null,true,Math.PI/4);
    g.oval(brass,0,13.26,0,.177,.277,.177);
  });
}

function pump(g){
  g.loft(plaster,[[-1.5,2.666,2.666],[1.6,2.599,2.599],[6.81,1.91,1.91]],12);
  g.loft(clay,[[6.731,2.247,2.247],[7.46,2.046,2.046],[8.74,.17,.17]],12);
  for(const y of [4.81,4.993])g.loft(royal,[[y,2.261,2.261],[y+.093,2.267,2.267]],12,null,false);
  door(g,0,.161,2.553,1.341,2.35);
  g.beam(oak,[0,6.393,1],[0,6.393,3.47],.382,.372,8);
}

function vanes(g){
  for(let k=0;k<8;k++){
    const s=Math.sin(k*TAU/8),c=Math.cos(k*TAU/8);
    const at=(x,y,z=0)=>[x*c+y*s,y*c-x*s,z];
    g.beam(oak,[0,0,0],at(0,5.329),.157,.141,6,.61);
    g.beam(cord,at(0,5.21),at(3.708,3.708),.04,.04,5);
    const colour=k%2?canvas:0xe1cfb4;
    g.face(colour,[at(0,1.22),at(0,5.194),at(1.17,4.458,-.335),at(.531,2.39,-.261)]);
    g.face(royal,[at(.168,4.798,.006),at(.071,5.117,.01),at(1.158,4.416,-.302),at(1.041,4.141,-.312)]);
    g.beam(cord,at(1.16,4.398,-.331),at(0,1.47),.038,.034,5);
  }
  g.beam(ironColour,[0,0,-.079],[0,0,.519],.632,.635,12);
}
const ironColour=0x554437;

function saltBed(g,b,rng){
  const {width:w,depth:d}=b;
  const c=[0x829f94,0xcea494,0xa5bbb0,0xaa8280][Math.floor(rng()*4)];
  g.box(0xe0d8bf,0,-.71,0,w,1.741,d);
  g.box(c,0,.178,0,w-.296,.054,d-.316);
  for(const s of [-1,1]){
    g.box(limestone,0,.217,s*(d*.5-.133),w,.377,.246);
    g.box(limestone,s*(w*.5-.133),.217,0,.251,.375,d);
  }
  for(let k=0;k<8;k++){
    const x=(rng()-.5)*(w-1.964),z=(rng()-.5)*(d-1.547);
    g.loft(0xf4eedb,[[.192,.717,.718,x,z,.834],[.714+.423*rng(),.047,.046,x,z]],8);
  }
}

function ribs(g,b,rng){
  const w=b.width*.436,d=b.depth*.448,n=b.kind==='rib'?5:14;
  g.beam(bark,[0,.314,-d],[0,.176,d],.381,.397);
  const rib=(j,s,k)=>{
    const t=j/n,span=.24+.76*Math.sin(Math.PI*t),a=k*.501;
    return [s*w*span*Math.sin(a),.297+w*(1-Math.cos(a))*.877+.461*(1-span),lerp(-d,d,t)];
  };
  for(let j=0;j<=n;j++)for(const s of [-1,1]){
    const count=rng()<.29?2:3;
    for(let k=0;k<count;k++){
      g.beam(k===2?plank:oak,rib(j,s,k),rib(j,s,k+1),.277,.234);
      if(j&&k<=1&&rng()<.687)g.face(tint(plank,.723+.28*rng()),[rib(j,s,k),rib(j-1,s,k),rib(j-1,s,k+1),rib(j,s,k+1)]);
    }
    const tip=rib(j,s,count);
    g.beam(split,tip,[tip[0]+s*.058,tip[1]+.46*rng(),tip[2]+.061],.174,.178,0,.097);
  }
  g.beam(oak,[0,.29,-d],[0,3.87,-d-.461],.388,.376,7,.716);
  g.beam(oak,[0,.287,d],[0,3.052,d+.268],.348,.419,7,.761);
  if(n>5){
    g.beam(oak,[0,.36,.79],[-.278,5.163,.035],.397,.366,8,.626);
    g.beam(cord,[-.268,4.41,.132],[.48,1.662,d],.057,.057,5);
    g.beam(cord,[-.268,4.41,.132],[0,2.714,-d],.057,.057,5);
    barrel(g,.326,.273,-1.433,.911);
  }
}

function derrick(g){
  g.box(limestone,0,-.619,0,3.173,1.883,3.173);
  for(const s of [-1,1]){
    g.box(bark,s*.696,3.271,0,.307,6.449,.362);
    g.beam(oak,[s*.697,1.173,-1.336],[s*.696,5.647,4.061],.294,.32);
    g.beam(cord,[s*.697,6.133,0],[s*.696,5.661,4.031],.096,.096,6);
    g.beam(hinge,[s*.701,5.611,4.008],[0,5.611,4.008],.136,.154,7);
  }
  g.beam(cord,[0,5.618,4.014],[0,3.736,4.014],.096,.096,6);
  crate(g,-.082,.374,.779,.891);
  g.beam(plank,[-1.4,2.161,0],[1.398,2.161,0],.794,.794,10);
  g.beam(cord,[-.391,2.164,0],[.396,2.164,0],.879,.88,10);
  pennant(g,-.692,6.36,0,2.019,river);
}

export function structures(parent,i,map,seed){
  const g=new Form(),rng=random(seed+'wharves'+i.id);
  g.place(i.rz*i.s,0,i.rz*i.c,i.angle,()=>landing(g,i,map,rng));
  if(i.id==='light')bellrope(g,i,map);
  let pumpHead=null;
  for(const b of map.buildings){
    if(b.site!==i.id||b.kind==='signal')continue;
    const x=b.x-i.x,z=b.z-i.z;
    g.place(x,b.y,z,b.angle,()=>{
      switch(b.kind){
        case 'pharos':westlight(g);break;
        case 'priory':case 'cloister':priory(g,b,rng);break;
        case 'pump':pump(g);break;
        case 'pan':saltBed(g,b,rng);break;
        case 'rib':case 'wreck':ribs(g,b,rng);break;
        case 'crane':derrick(g);break;
        default:house(g,b,rng);
      }
    });
    if(b.kind==='pump'){
      const rotor=new Form();vanes(rotor);
      pumpHead=coastMesh(parent,'Salt Pans · wind pump',rotor);
      pumpHead.position.set(x+b.s*3.226,b.y+6.393,z+b.c*3.226);
      pumpHead.rotation.order='YXZ';pumpHead.rotation.y=b.angle;
    }
  }
  const buildings=coastMesh(parent,i.name+' · harbour',g,56);
  const flags=breeze(buildings,g,i.id),snow=seasonal(buildings,i.id,'harbour');
  return (time,opts,close)=>{
    snow(opts.season);
    buildings.castShadow=close;
    if(pumpHead){
      pumpHead.castShadow=close;
      pumpHead.rotation.z=opts.reduced?0:time*.658+.076*Math.sin(time*.417);
    }
    if(close)flags?.(time,opts);
  };
}
