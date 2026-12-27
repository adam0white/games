import { tint, TAU } from './forms.js';
import { brass, cord, linen } from './cloth.js';
import { badge } from './gear.js';
import { cloth } from './wind.js';

export const oak=0x73442c, bark=0x4b3023, plank=0x9f683e, split=0xd7a269;
export const stone=0x948982, limestone=0xbfa98a, plaster=0xead5ad, slate=0x415366;
export const shadow=0x262421, hinge=0x423c39, glass=0x415457, clay=0x98452f, copper=0x3d7771;
export const river=0x286d79, royal=0xa63829, canvas=0xddc49b;

export function pennant(g, x, y, z, h, c, glyph=true) {
  g.beam(bark,[x,y-.08,z],[x,y+h,z],.065,.057,7,.83);
  g.oval(brass,x,y+h+.018,z,.068,.093,.068,6,4);
  const d=h/1.78,first=g.xyz.length;
  let prev;
  for(let i=0;i<7;i++) {
    const t=i/6, u=t*d, v=y+h-.085-.095*Math.sin(t*5), w=z+.14*Math.sin(t*6)*d;
    const a=[x+u,v,w], b=[x+u,v-(.56-.32*t*t)*d,w-.023];
    if(prev) {
      g.face(tint(c,.87+.16*Math.cos(t*8)),[prev[1],b,a,prev[0]]);
      g.face(brass,[prev[0],a,[a[0],a[1]-.032,a[2]+.002],[prev[0][0],prev[0][1]-.032,prev[0][2]+.002]]);
    }
    prev=[a,b];
  }
  if(glyph)badge(g,linen,(u,v)=>{
    const t=.30+.22*u;
    return [x+t*d,y+h-.387+.177*d*v,z+.141*d*Math.sin(6*t)+.016];
  });
  cloth(g,first,x,y,d,'pennant');
}

export function hanging(g, c, w, h, x, y, z) {
  g.beam(bark,[x-w*.64,y,z],[x+w*.64,y,z],.084,.088,7);
  const first=g.xyz.length;
  for(const s of [-1,1]) {
    g.oval(brass,x+s*w*.63,y,z,.057,.061,.060,6,4);
    g.face(c,[[x,y-h,z+.06],[x+s*w*.5,y-h*.80,z],[x+s*w*.5,y-.016,z],[x,y-.014,z+.060]]);
    g.face(brass,[[x,y-h+.040,z+.067],[x+s*w*.5,y-h*.80+.04,z+.006],
      [x+s*w*.5,y-h*.80+.096,z+.006],[x,y-h+.096,z+.067]]);
    g.box(brass,x+s*(w*.5-.023),y-h*.415,z+.012,.046,h*.764,.012);
  }
  badge(g,linen,(u,v)=>[x+u*w*.4,y-h*.40+v*w*.42,z+.068-.046*Math.abs(u)]);
  cloth(g,first,x,y,h,'wall');
}

export function sack(g,x,y,z,s=1,c=0xb9915d,open=false,tie=cord) {
  const grain=0xddad59;
  g.place(x,y,z,.43,()=>{
    const rows=[[0,.245,.221,0,0,.60],[.104,.310,.264,0,0,.79],[.34,.324,.270,-.023,0,1.0],
      [.535,.273,.241,-.018,.027,1.04],[.691,open?.247:.178,open?.221:.154,.024,.014,.88]];
    if(!open) rows.push([.745,.097,.086,.039,0,.75],[.819,.121,.109,.039,0,.92]);
    g.loft(c,rows,10,(q,i,k,u,v)=>{q[3]*=.95+.074*Math.cos(5*k);q[1]+=.018*u*v;},!open);
    g.loft(tint(c,.71),[[.305,.331,.278,-.019,0],[.357,.327,.281,-.018,0]],10,null,false);
    if(open) {
      g.loft(0xd1a972,[[.646,.261,.232,.016,.014],[.705,.266,.235,.023,.014],
        [.705,.228,.204,.023,.014],[.661,.221,.198,.023,.014]],10,null,false);
      g.oval(grain,.022,.674,.017,.224,.082,.199,10,5);
      for(let i=0;i<12;i++) {
        const a=TAU*i/12, r=i%2?.121:.069;
        g.oval(tint(grain,i%3===0?.83:1.19),r*Math.sin(a),.748,.011+r*Math.cos(a),.023,.012,.013,5,3);
      }
    } else {
      g.beam(0x67411f,[.036,.722,0],[.04,.777,0],.222,.198,10);
      g.beam(tie,[.036,.734,0],[.04,.767,0],.239,.211,10);
      if(tie===royal){
        g.beam(tie,[.039,.747,.106],[.093,.589,.222],.028,.021,5);
        g.beam(tie,[.039,.747,.106],[-.067,.617,.227],.031,.023,5);
      }
      g.beam(cord,[.12,.749,.035],[.18,.587,.047],.019,.017,5);
    }
  },s,s,s);
}

export function barrel(g,x=0,y=0,z=0,s=1) {
  g.place(x,y,z,0,()=>{
    const rows=[[0,.343,.343,0,0,.66],[.194,.394,.394,0,0,.82],[.485,.418,.418],[.809,.397,.397],[.984,.349,.349]];
    g.loft(plank,rows,14,(q,i,k)=>{q[3]*=k%2?.73:1.16;});
    for(const [dy,r] of [[.061,.37],[.242,.412],[.726,.419],[.910,.375]]) {
      g.loft(hinge,[[dy,r,r,0,0,.76],[dy+.049,r+(dy<.5?.011:-.011),r+(dy<.5?.011:-.011)]],14,null,false);
    }
    for(let i=0;i<7;i++) {
      const a=i*TAU/7;
      g.oval(0x908570,.413*Math.sin(a),.265,.413*Math.cos(a),.015,.016,.015,5,3);
    }
    g.loft(oak,[[.986,.352,.352],[1,.355,.355],[1,.314,.314],[.975,.314,.314]],14,null,false);
    for(let i=-1;i<=1;i++) {
      const m=Math.sqrt(.31**2-(i*.154)**2);
      g.beam(oak,[i*.154,.985,-m],[i*.154,.985,m],.009,.009);
    }
  },s,s,s);
}

export function crate(g,x=0,y=0,z=0,s=1) {
  g.place(x,y,z,0,()=>{
    g.box(oak,0,.50,0,.91,.943,.91);
    for(let side=0;side<4;side++) g.place(0,0,0,side*Math.PI/2,()=>{
      for(let j=0;j<5;j++)g.box(tint(plank,.91+.095*(j%3)),(j-2)*.167,.50,.451,.153,.78,.030);
      for(const k of [-1,1])g.box(split,0,.50+.426*k,.459,.978,.128,.080);
      g.box(plank,-.431,.5,.446,.102,.77,.117);
      g.beam(split,[-.364,.149,.469],[.359,.851,.469],.112,.045);
      for(const k of [-1,1])g.oval(hinge,.407*k,.923,.5,.025,.025,.012,5,3);
    });
    for(let i=-2;i<=2;i++)g.box(plank,i*.156,.976,0,.148,.045,.809);
  },s,s,s);
}

export function lamp(g,x,y,z,s=1) {
  g.place(x,y,z,0,()=>{
    g.box(hinge,0,0,-.155,.055,.06,.315);
    g.beam(hinge,[0,-.155,0],[0,.034,0],.034,.034,5);
    g.loft(hinge,[[-.234,.173,.173],[-.126,.034,.034]],6);
    g.loft(0xffbe57,[[-.524,.096,.096],[-.228,.122,.122]],6);
    for(let k=0;k<6;k++) {
      const a=k*TAU/6,u=Math.cos(a),v=Math.sin(a);
      g.beam(hinge,[u*.10,-.527,v*.10],[u*.124,-.224,v*.124],.019);
    }
    g.loft(hinge,[[-.557,.061,.061],[-.511,.136,.136]],6);
  },s,s,s);
}

export function fence(g,length=3,gate=false) {
  const sections=Math.round(length/2.6)||1;
  const span=length/sections;
  for(let i=0;i<=sections;i++) {
    const x=i*span-length/2;
    g.box(oak,x,.427,0,.155,1.428,.145);
    g.beam(split,[x,1.139,0],[x+.024,1.226,0],.155,.144,0,.33);
    if(!i || (gate&&i===Math.ceil(sections/2)))continue;
    for(const y of [.433,.912]) {
      g.beam(plank,[x-span-.037,y,.076],[x+.038,y-.035,.076],.166,.088);
      g.oval(hinge,x,y-.039,.121,.022,.021,.014,5,3);
    }
    if(i%2)g.beam(oak,[x-span+.04,.323,-.078],[x-.041,.996,-.078],.129,.064);
  }
}

export function wheel(g,x,y,z,r,broken=false) {
  g.place(x,y,z,0,()=>{
    const n=14;
    for (let k=0;k<n;k++) {
      if(broken&&(k===0||k===1))continue;
      const point=(angle,d,offset)=>[offset,d*Math.sin(angle),d*Math.cos(angle)];
      const a=k*TAU/n,b=(k+1)*TAU/n;
      for(const side of [-1,1]) {
        g.face(tint(plank,k%2?.84:1),[point(a,.82,side*.13),point(b,.82,side*.13),
          point(b,.98,side*.13),point(a,.98,side*.13)]);
        g.face(hinge,[point(a,.965,side*.144),point(b,.965,side*.144),
          point(b,1,side*.144),point(a,1,side*.144)]);
      }
      for(const d of [.82,1])g.face(d===1?hinge:bark,[point(a,d,-.144),point(b,d,-.144),point(b,d,.144),point(a,d,.144)]);
    }
    for(let k=0;k<5;k++) {
      const a=k*Math.PI/5;
      const size=broken&&k===2?.333:.85;
      g.beam(plank,[0,-.85*Math.cos(a),-.85*Math.sin(a)],[0,size*Math.cos(a),size*Math.sin(a)],.094,.078,6);
    }
    g.beam(oak,[-.243,0,0],[.243,0,0],.404,.404,10);
    g.beam(hinge,[-.27,0,0],[.27,0,0],.306,.306,10);
    g.beam(split,[-.293,0,0],[.293,0,0],.176,.176,8);
  },r,r,r);
}
