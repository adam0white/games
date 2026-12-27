// Greyspine. One natural arch, repaired with salt-stained timbers and a few
// pieces of old survey stone. Use the actual walking sections, including the
// bevels on the stairs, for the boards, the posts and the animal ledges.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { ground } from '../valley.js';
import { HZ, light } from '../mechanics.js';
import { NEEDLE_BELL as bell, NEEDLE_CHIME, NEEDLE_PIERS, NEEDLE_ROUTE as route, NEEDLE_SPIRES,
  needleSection as at, needleSpireAt } from '../needle.js';
import { Form, lerp, sat, random, tint, mix, TAU, paint } from './forms.js';
import { own, dispose, motion, animate } from './rig.js';
import { quadruped } from './herd.js';
import { cord, linen, brass, dark } from './cloth.js';
import { oak, bark, plank, split, hinge, royal, pennant } from './joinery.js';
import { badge } from './gear.js';
import { breeze } from './wind.js';

const basalt=0x626875,schist=0x454652,flake=0x85858b,rust=0x895946;
const vein=0xb19071,snow=0xe4e9e6,lichen=0x848053;
const ash=0x8b7159,beam=0x543c31,deck=0xb09773,patina=0x367774,bronze=0xb57c3f;
const end=route[route.length-2],yaw=Math.atan2(bell.x-end.x,bell.z-end.z);
const sn=Math.sin(yaw),cs=Math.cos(yaw);
const point=(q,h=0,s=1)=>[q.x,q.y+h,q.z,s];

function rock(g,r,c,rows,n=7,rough=.221,angle=0){
  const spokes=Array.from({length:n},(_,i)=>[Math.sin(angle+TAU*i/n),Math.cos(angle+TAU*i/n),.81+r()*.32,.84+r()*.264]);
  let last;
  for(let k=0;k<rows.length;k++){
    const {x,y,z,r:radius,tone=1}=rows[k];
    const row=spokes.map(([u,v,f])=>[x+u*radius*f,y+(r()-.5)*rough*radius,z+v*radius*f,tone]);
    if(last)for(let j=0;j<n;j++){
      const next=(j+1)%n;
      const stone=tint(c,spokes[j][3]);
      g.face(stone,[last[j],last[next],row[next],row[j]]);
    }
    last=row;
  }
  g.face(mix(c,snow,.142),last);
}

function column(g,r,p) {
  const {x,y,z,r:w}=p;
  // The top tapers more steeply than the steepest stair. No outcrop should
  // jut through a lower flight on the opposite side of a switchback.
  const profile=[
    {x,y:-.7,z,r:w*.84,tone:.47},
    {x:x-.4,y:y-11,z:z+.21,r:w*.95,tone:.7},
    {x,y:y-7.28,z,r:w*.96,tone:.82},
    {x,y:y-5.15,z,r:w*.81,tone:.97},
    {x,y:y-3.49,z,r:w*.52,tone:1.04},
    {x,y:y-.61,z,r:.21,tone:1.1},
  ];
  rock(g,r,basalt,profile,11,.164,r()*TAU);
  g.detail(()=>{for(let i=0;i<13;i++){
    const a=i*2.399,t=Math.cos(a),s=Math.sin(a);
    const q=w*(.55+.26*r()),h=y-3.77-r()*4.83,f=w*(.155+r()*.113);
    const u=x+q*s,v=z+q*t;
    rock(g,r,i%5?i%2?schist:basalt:rust,[
      {x:x+s*(w-f),y:4,z:z+t*(w-f),r:f,tone:.52},
      {x:u-.35,y:h-5,z:v-.41,r:f*1.12,tone:.91},
      {x:u,y:h-.69,z:v,r:f,tone:1.15},
      {x:u+.24,y:h,z:v-.17,r:f*.54,tone:1.11}
    ],6,.34,a);
  }});
}

function pinnacle(g,r,p,index){
  const {x,y,z,r:w}=p;
  const levels=[0,.33,.38,.77,1].map((t,i)=>({...needleSpireAt(p,t),tone:[.72,.91,.7,1.08,1.16][i]}));
  rock(g,r,index%2?basalt:schist,[{x,y:4,z,r:w*.86,tone:.41},
    {x,y:y-8,z,r:w*.94,tone:.66},...levels],8,.158,index);
  // Shale seams dip across the exposed face. A thin cornice of snow
  // remains here even in summer.
  g.detail(()=>{for(const t of [.21,.351,.749]){
    const a=needleSpireAt(p,t),b=needleSpireAt(p,t+.019);
    rock(g,r,t<.3?rust:t>.6?vein:flake,[{...a,r:a.r*1.098,tone:.72},{...b,r:b.r*1.032}],8,.091,index);
  }
  for(let i=0;i<8;i++){
    const a=i*2.399,u=Math.sin(a),v=Math.cos(a),w0=w*(.22+r()*.126);
    const peak=.295+r()*.61;
    const limb=[0,peak*.72,peak*.951,peak].map((t,j)=>{
      const q=needleSpireAt(p,t),d=Math.max(0,q.r-w0*.42);
      return {x:q.x+u*d,y:q.y-(j?0:3.1),z:q.z+v*d,r:w0*(j===3?.51:1),tone:.8+.14*j};
    });
    rock(g,r,i%3?basalt:flake,limb,5,.73,a);
    const tip=limb[3];
    rock(g,r,snow,[{...limb[2],r:w0*1.052,tone:.84},{...tip,r:w0*.627},
      {...tip,y:tip.y+.171,r:w0*.31}],5,.471,a);
  }});
  const summit=levels.at(-1),a=needleSpireAt(p,.9);
  rock(g,r,snow,[{...a,r:a.r*1.19,tone:.73},{...summit,r:summit.r*1.44},
    {...summit,y:summit.y+.25,r:.02}],7,.42,index);
}

// t runs continuously over the two long flights. u is in metres from the
// centre line. The arch has a shelf on the valley face, just below the ropes.
function span(t,u=0){
  const s=t<.5?5:6,f=t*2-(s-5),w=lerp(route[s].width,route[s+1].width,f);
  const q=at(s,f,u/w);
  q.width=w;
  return q;
}
// The last spur has a notch cut for the survey sightline. Narrow the
// animal shelf with the rock so that the kids never stand in empty air.
const notch=t=>sat(1.72-15*Math.abs(t-.827));
function shelf(t) {
  const m=span(t);
  const q=span(t,-m.width-.67+.466*notch(t));
  q.y-=.342+.128*Math.sin(43*t)+.519*notch(t);
  return q;
}
function arch(g,r){
  const segments=37;
  function edge(i,side){
    const t=i/segments,q=span(t),h=q.y;
    const d=Math.abs(2*t-1);
    const y=52.85-13.15*d**2.71-.53*Math.cos(33*t);
    const w=q.width+(side>0?.34:.91-.765*notch(t));
    const shore=o=>span(t,side*o);
    return [point(shore(w),-.41,1.08),
      point(shore(w+.09+r()*.34),-.861-.421*r(),.92),
      point(shore(.84*w+r()*.31),lerp(h-1.33,y,.6)-h,.877),
      point(shore(.67*w+r()*.22),y-h-.61*r(),.583)];
  }
  let left=edge(0,-1),right=edge(0,1);
  for(let i=1;i<=segments;i++){
    const a=edge(i,-1),b=edge(i,1),tone=.86+.246*r();
    g.face(tint(schist,tone),[left[0],right[0],b[0],a[0]]);
    for(const [u,v] of [[left,a],[right,b]])for(let j=0;j<3;j++){
      g.face(tint([flake,basalt,schist][j],tone),[u[j],u[j+1],v[j+1],v[j]]);
      if(j===1){
        const s=u===left?-1:1;
        const band=(p,q,t)=>[lerp(p[0],q[0],t)+s*cs*.039,lerp(p[1],q[1],t),lerp(p[2],q[2],t)-s*sn*.039];
        const color=i%7?vein:rust;
        g.face(color,[band(u[1],u[2],.139),band(v[1],v[2],.14),band(v[1],v[2],.19),band(u[1],u[2],.24)]);
      }
    }
    g.face(tint(schist,.684),[left[3],a[3],b[3],right[3]]);
    left=a;right=b;
  }
  const ledges=23;
  for(let i=0;i<=ledges;i++){
    const t=i/ledges,p=shelf(t),w=(.84+r()*.28)*(1-.487*notch(t));
    rock(g,r,i%3?flake:basalt,[
      {x:p.x+.311,y:p.y-1.483,z:p.z-.671,r:w*.53,tone:.5},
      {...p,y:p.y-.251,r:w,tone:.84},
      {...p,r:w*.84,tone:1.13},
    ],7,.097,i);
    if(i%4===2)rock(g,r,snow,[{...p,y:p.y-.085,r:w*.75,tone:.77},{...p,y:p.y+.021,r:w*.67}],7,.077,i);
  }
}

function mountain(g,r,seed){
  for(const p of NEEDLE_PIERS)column(g,r,p);
  for(let i=0;i<NEEDLE_SPIRES.length;i++)pinnacle(g,r,NEEDLE_SPIRES[i],i);
  arch(g,r);
  // Rubble marks the impassable crevasse. The high stone window is visible
  // from the road but the ravine itself has no second walking surface.
  for(let i=0;i<34;i++){
    const t=.13+.739*(i/34),n=span(t,(r()-.5)*2.7);
    const y=ground(n.x,n.z,seed),w=.79+r()*1.46,h=Math.min(4.87,1+r()*3.9);
    rock(g,r,i%7?i%2?basalt:schist:lichen,[
      {x:n.x,y:y-3,z:n.z,r:w,tone:.46},
      {x:n.x-.221,y:y+.73*h,z:n.z-.21,r:w*.682,tone:.86},
      {x:n.x+.32,y:y+h,z:n.z-.45,r:w*.281}
    ],6,.361,i);
  }
  for(let i=0;i<5;i++)for(const side of [-1,1]){
    const q=at(i,.5,side*.71);
    rock(g,r,basalt,[{...q,y:-.5,r:1.26,tone:.6},{...q,y:q.y-1.92,r:1.45},
      {...q,y:q.y-.68,r:.34}],7,.14,i);
  }
}

function tread(g,c,pts,depth,stone){
  const low=pts.map(v=>[v[0],v[1]-depth,v[2],.54]);
  for(let j=0;j<4;j++){
    const k=(j+1)%4;
    g.face(tint(c,stone?.83:.74),[pts[j],low[j],low[k],pts[k]]);
  }
  g.face(c,pts);
}

function boards(g,r,i){
  const a=route[i],b=route[i+1],length=Math.hypot(b.x-a.x,b.z-a.z);
  const n=Math.ceil(Math.max(length/(i<5?.366:.437),Math.abs(b.y-a.y)/.138));
  const step=(b.y-a.y)/n;
  const rock=i===3||i>=5;
  const l=at(i,0,-1),m=at(i,0,1),u=at(i,1,-1),v=at(i,1,1);
  const base=[l,m,v,u].map(q=>point(q,-.108));
  const deep=[l,m,v,u].map(q=>point(q,-.46));
  g.face(rock?basalt:beam,deep);
  for(const j of [1,3])g.face(rock?schist:beam,[base[j],base[(j+1)%4],deep[(j+1)%4],deep[j]]);
  for(let k=0;k<n;k++){
    const current=(k+.5)/n,t0=(k+.014)/n,t1=(k+.986)/n;
    const stone=rock&&(i===3||i===5&&current<.74||i===6&&current>.29);
    const c=stone?(k%3?flake:0xa89983):k%5?ash:deck;
    // The mitred surface is bilinear. A single diagonal across an entire
    // flight leaves deep holes between a few of the upper treads.
    const seam=(j,side)=>point(at(i,j/n,side),-.078);
    g.face(rock?schist:bark,[seam(k,-1),seam(k,1),seam(k+1,1),seam(k+1,-1)]);
    const y=a.y+(k+.5)*step+.01;
    const flat=(t,side,high)=>{
      const p=at(i,t,side);
      return [p.x,i<5?y:p.y+.01+high,p.z];
    };
    const cut=(r()-.5)*.84;
    const stops=stone?[-1.01,cut,1.01]:[-1.01-r()*.06,1.01+r()*.06];
    for(let j=1;j<stops.length;j++){
      const x=stops[j-1]+.002,z=stops[j]-.002;
      const h=(r()-.5)*.018;
      const pts=[flat(t0,x,h),flat(t0,z,h),flat(t1,z,h),flat(t1,x,h)];
      tread(g,tint(c,.855+.281*r()),pts,.136,stone);
      if(!stone&&k%4){
        const t=lerp(t0,t1,.41+r()*.27),side=r()>.5?1:-1;
        const grain=(s,d)=>{const pt=flat(t+d/n,s*side,h);pt[1]+=.002;return pt;};
        g.face(tint(beam,1.14),[grain(.99,-.024),grain(.99,.027),grain(.35+r()*.33,0)]);
      }
    }
    if(!stone&&k%2===0)for(const side of [-1,1]){
      const q=at(i,current,.848*side);
      g.oval(hinge,q.x,y+.011,q.z,.031,.018,.03,5,2);
    }
  }
  for(const side of [-1,1]){
    const first=at(i,0,.883*side),last=at(i,1,.883*side);
    g.beam(beam,point(first,-.271),point(last,-.271),.324,.371);
    if(i<5)g.beam(plank,point(first,-.151),point(last,-.151),.309,.042);
  }
  if(i<5)for(let j=0;j<3;j++){
    const s=at(i,j/3,-1),t=at(i,j/3,1);
    g.beam(beam,point(s,-.367),point(t,-.367),.264,.32);
    for(const q of [s,t]){
      const floor=q.y-(i===0?3.91:6.37);
      g.beam(beam,[q.x,floor,q.z],point(q,-.114),.251,.27,6,.87);
      const next=at(i,(j+1)/3,q===s?-1:1);
      g.beam(oak,[q.x,q.y-2.61,q.z],point(next,-.414),.176,.21);
    }
  }
}

function post(g,p,h,tall){
  const {x,y,z}=p;
  const w=tall?.22:.16;
  g.beam(beam,[x,y-.62,z],[x,y+h,z],w,w,6,.86);
  g.detail(()=>{
  g.beam(ash,[x,y+h-.031,z],[x,y+h+.071,z],w*.88,w*.91,6,.714);
  g.beam(hinge,[x,y+.017,z],[x,y+.186,z],w*1.19,w*1.22,6);
  g.beam(tall?royal:cord,[x,y+h-.313,z],[x,y+h-.108,z],w*1.13,w*1.13,6);
  for(let j=0;j<3;j++)g.beam(j===1?split:cord,[x,y+.872+j*.036,z],[x,y+.909+j*.036,z],w*1.18,w*1.18,7);
  });
}

function cordage(g,a,b,h,dip,w,c){
  const steps=4;
  let start=point(a,h);
  for(let k=1;k<=steps;k++){
    const t=k/steps,y=lerp(a.y,b.y,t)+h-dip*4*t*(1-t);
    const end=[lerp(a.x,b.x,t),y,lerp(a.z,b.z,t)];
    g.beam(c,start,end,w,w,5);
    start=end;
  }
}

function rails(g,r){
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const a=route[i],b=route[i+1],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2.61);
      for(let j=0;j<n;j++){
        const first=at(i,j/n,side),last=at(i,(j+1)/n,side);
        const tall=j===0&&[0,3,5].includes(i);
        const h=tall?1.779:1.039+r()*.16;
        post(g,first,h,tall);
        if(tall){
          const height=i===0?2.06:i===3?1.25:1.71;
          pennant(g,first.x,first.y+h,first.z,height,side===1?royal:patina,i!==3);
        }
        if(i<4){
          g.beam(plank,point(first,.95),point(last,.95),.11,.12,6);
          g.beam(split,point(first,1.014),point(last,1.014),.065,.046,4);
        }else{
          cordage(g,first,last,.957,.135,.076,cord);
          if(j%3===1){
            const p=at(i,(j+.29)/n,side);
            g.beam(royal,point(p,.568),point(p,.879),.063,.045);
            g.beam(linen,point(p,.54),point(p,.601),.069,.064);
          }
        }
        if((j+i)%4!==2)g.detail(()=>cordage(g,first,last,.543,.113,.044,ash));
      }
    }
  }
  const a=route[0];
  const left=at(0,0,-1);
  const top=[left.x,1.81+a.y,left.z];
  for(let i=0;i<6;i++){
    const y=a.y+.31+i*.189;
    g.beam(i===4?brass:linen,[top[0],y,top[2]],[top[0],y+.041,top[2]],.256,.26,6);
  }
}

function surveyDeck(g,r){
  const radius=bell.width;
  for(let i=0;i<20;i++){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
    const edge=(t,h,s=1)=>[Math.cos(t)*radius*s,h,Math.sin(t)*radius*s];
    g.face(tint(ash,i%2?.94:1.03),[[0,.013,0],edge(a,.013),edge(b,.013)]);
    g.face(tint(basalt,.79+r()*.29),[edge(a,.011),edge(b,.011),edge(b,-.819,.926),edge(a,-.819,.926)]);
    g.face(schist,[edge(a,-.81,.926),edge(b,-.81,.926),[0,-1.46,0]]);
    for(const [u,v,c] of [[.92,.963,beam],[.86,.88,brass]]){
      g.face(c,[edge(a,.022,u),edge(a,.022,v),edge(b,.022,v),edge(b,.022,u)]);
    }
  }
  for(let i=0;i<=8;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    const end={x:radius*Math.cos(a),y:0,z:radius*Math.sin(a)};
    post(g,end,1.12,false);
    if(i<8){
      const q={x:radius*Math.cos(b),y:0,z:radius*Math.sin(b)};
      g.beam(ash,point(end,.84),point(q,.84),.138,.145);
      g.beam(hinge,point(end,.711),point(q,.711),.057,.059);
    }
  }
  const depth=.947;
  g.loft(patina,[[.014,1.03,1.03,0,depth],[.034,1.04,1.04,0,depth]],24);
  for(let k=0;k<24;k++){
    const a=k*TAU/24-yaw,d=k%3===0?.89:.636;
    const at=(u,v)=>[Math.cos(a)*u+Math.sin(a)*v,.039,depth+Math.sin(a)*u-Math.cos(a)*v];
    g.face(k%3?bronze:brass,[at(.18,0),at(.39,.094),at(d,0),at(.39,-.094)]);
    g.face(linen,[at(.938,.013),at(1,.013),at(1,-.013),at(.938,-.013)]);
  }
  badge(g,linen,(u,v)=>[u*.333,.042,depth+v*.333]);
}

function bellFrame(g,r){
  surveyDeck(g,r);
  for(const side of [-1,1]){
    const x=side*2.715,z=.69;
    // The post feet stand beyond the edge of the walkable semicircle.
    g.loft(0x73695b,[[-1.74,.31,.39,x*.83,z,.45],[-.31,.48,.41,x,z,.71],
      [.24,.414,.39,x,z,.9],[.45,.31,.31,x,z]],8);
    g.beam(beam,[x-.024,0,z],[x,5.944,z],.412,.409,8,.827);
    for(const [y,c,h] of [[.35,hinge,.44],[1.14,royal,.39],[1.59,cord,.112],[4.07,patina,.451],
      [4.61,brass,.118],[5.08,hinge,.442],[5.63,bronze,.37]]){
      g.beam(c,[x,y,z],[x,y+h,z],.457,.45,8);
      g.oval(brass,x,y+h*.451,z-.226,.073,.075,.048,7,4);
    }
    g.beam(ash,[x,3.97,z],[side*1.28,5.446,z],.264,.261);
    g.beam(plank,[x,4.622,z],[side*3.38,5.435,z],.261,.266);
    g.beam(patina,[side*3.33,5.611,z],[side*.26,6.621,z],.31,.338);
    g.beam(brass,[side*3.384,5.738,z-.088],[side*.21,6.768,z-.088],.065,.15);
    g.beam(bronze,[side*3.026,5.63,z],[side*3.41,6.051,z],.177,.178,7,.32);
    g.oval(brass,side*3.426,6.067,z,.079,.17,.076,7,4);
    const u=side*2.442;
    g.beam(cord,[u,1.12,z],[u,5.213,z],.052,.054,5);
    g.beam(cord,[u,5.203,z],[side*.92,5.164,z],.049,.056,5);
    g.beam(0x2869bf,[u,.947,z],[u,1.467,z],.119,.116,7);
    g.oval(brass,u,1.947,z,.112,.154,.102,7,4);
    for(let i=0;i<4;i++)g.beam(royal,[u,.958,z],[u+.143*Math.cos(i*1.57),.669,z+.14*Math.sin(i*1.57)],.067,.079,5,.61);
  }
  g.beam(beam,[-3.52,5.511,.69],[3.52,5.511,.69],.419,.411);
  g.beam(hinge,[-2.681,5.197,.69],[2.681,5.197,.69],.116,.117,10);
  for(let i=-2;i<=2;i++){
    const x=i*.723;
    g.beam(ash,[x,5.63,.69],[x,6.63-.343*Math.abs(x),.69],.108,.109,6);
  }
  g.loft(patina,[[5.84,.431,.281,0,.69,.68],[6.169,.548,.321,0,.69],[6.723,.25,.247,0,.69],
    [6.979,.084,.07,0,.69,1.21]],8);
  badge(g,brass,(u,v)=>[u*.56,6.31+v*.613,.35]);
  pennant(g,0,6.75,.69,1.799,royal);
}

function surveyBell(){
  const frame=new T.Group(),g=new Form(),clapper=new Form();
  frame.position.set(NEEDLE_CHIME.x,bell.y+5.197,NEEDLE_CHIME.z);
  frame.rotation.y=yaw;frame.name='Survey bell';
  g.loft(bronze,[[-1.629,1.015,1.015,0,0,.4],[-1.557,1.066,1.066,0,0,.97],
    [-1.381,.866,.866],[-1.197,.748,.748],[-.624,.676,.676,0,0,.85],[-.417,.604,.604],
    [-.255,.437,.437],[-.192,.318,.318]],24,(v,k,j)=>{v[3]*=.917+.091*Math.cos(j*8.277);},false);
  g.loft(0x3c3529,[[-1.625,.92,.92,0,0,.84],[-1.38,.77,.77],[-.51,.52,.52,0,0,.48]],24,null,false);
  g.loft(brass,[[-1.635,.92,.92],[-1.628,1.024,1.024]],24,null,false);
  for(const [h,w,d,c] of [[-1.544,1.074,.061,brass],[-1.355,.867,.079,patina],
    [-1.207,.768,.044,brass],[-.651,.709,.051,patina],[-.567,.694,.042,brass],[-.336,.531,.061,brass]]){
    g.loft(c,[[h,w,w,0,0,.73],[h+d*.43,w+.024,w+.024],[h+d,w-.028,w-.028]],24,null,false);
  }
  g.loft(patina,[[-.284,.469,.469],[-.227,.436,.436],[-.129,.316,.32]],12);
  for(let j=0;j<12;j++){
    g.place(0,0,0,j*TAU/12,()=>{
      g.oval(brass,0,-1.255,.785,.057,.071,.058,6,3);
      if(j%3===0)badge(g,brass,(u,v)=>[u*.383,-.888+v*.383,Math.sqrt((.728-v*.045)**2-(u*.383)**2)+.022]);
      else g.beam(patina,[0,-1.201,.76],[0,-.617,.685],.067,.061,6);
    });
  }
  for(const x of [-.214,.214]){
    g.beam(hinge,[x,-.197,0],[x,.106,0],.109,.113,7);
    g.beam(ash,[x-.115,0,0],[x+.114,0,0],.205,.21,9);
  }
  clapper.beam(hinge,[0,-.165,0],[0,-1.738,0],.101,.098,7);
  clapper.oval(0x47392b,0,-1.551,0,.206,.213,.203,11,7);
  clapper.beam(brass,[0,-1.83,0],[0,-1.74,0],.098,.119,7);
  const cup=new T.Mesh(g.geometry(.74),paint),weight=new T.Mesh(clapper.geometry(),paint);
  cup.name='Weathered bronze';weight.name='Striker';
  cup.castShadow=cup.receiveShadow=weight.castShadow=true;
  frame.add(cup,weight);
  function update(elapsed,time,reduced) {
    const age=elapsed>=0?elapsed:999;
    const pulse=Math.exp(-age*.413)*(reduced?.12:1);
    cup.rotation.x=.534*pulse*Math.sin(age*4.357)+(reduced?0:.014*Math.sin(time*1.42));
    weight.rotation.x=.853*pulse*Math.sin(age*4.357-.672)*sat(age*6.23);
  }
  return {frame,update};
}

// The ibex share the hoof solver with the herds. They never enter the
// player's path and are visitors only. The young follow the nanny's track.
const ibex={
  origin:.682,front:[.132,.702,.304,.309,.335,.095,.304],back:[.131,.727,-.338,.325,-.442,.089,-.371],
  neck:[.74,.253],head:[1.067,.493],tail:[.793,-.503],tip:[.851,-.619],
  radius:1.38,step:.462,hoof:.052,draw:drawIbex,
};
function drawIbex(g,j,c,o,r,sweep) {
  const coal=0x292527,cream=0xf2ddbb,cap=mix(c,dark,.56);
  g.bind=j.root;
  sweep(g,c,[[0,.69,-.55,.102,.123,1,j.back],[0,.682,-.408,.177,.218,1,j.back],
    [0,.678,-.239,.197,.225,1,j.back],[0,.669,.011,.216,.244],[0,.689,.223,.19,.241,1,j.front],
    [0,.683,.375,.146,.204,1,j.front]],11,(v,i,k,u,t)=>{
    if(t>.51)v[5]=cream;
    if(t<-.84)v[5]=cap;
    v[3]*=1-.157*t;
  });
  g.bind=j.neck;
  sweep(g,c,[[0,.668,.193,.139,.18,1,j.front],[0,.732,.287,.17,.194],
    [0,.891,.372,.131,.157],[0,1.048,.484,.122,.115,1,j.head]],10);
  g.bind=j.head;
  sweep(g,mix(c,cream,.27),[[0,1.06,.399,.109,.126],[0,1.078,.515,.127,.159],
    [0,1.031,.608,.111,.138],[0,.956,.701,.086,.09],[0,.916,.764,.08,.082]],11);
  sweep(g,cap,[[0,.93,.729,.077,.066],[0,.918,.787,.081,.058],[0,.901,.821,.058,.037]],8);
  for(const s of [-1,1]){
    g.oval(coal,s*.048,.939,.804,.014,.011,.016,6,3);
    g.oval(cap,s*.113,1.066,.575,.031,.026,.069,6,4);
    g.oval(0xbb8a4d,s*.133,1.066,.607,.019,.017,.025,6,4);
    g.oval(coal,s*.147,1.065,.607,.009,.006,.017,6,3);
    g.beam(cream,[s*.089,1.109,.634],[s*.139,1.13,.51],.049,.038,5,.93);
    const a=[s*.081,1.114,.477],b=[s*.243,1.219,.38],d=[s*.157,1.213,.499];
    g.face(cap,[a,b,d]);g.face(cream,[a,b,[s*.231,1.146,.435],d]);
    g.face(0x99665b,[[s*.129,1.144,.497],[s*.233,1.208,.414],[s*.212,1.158,.458]]);
    const f=o.kid?.31:1;
    const horn=[];
    for(let i=0;i<=10;i++){
      const t=i/10,w=(.063-.056*t)*(i%2?.873:1);
      horn.push([s*(.073+.164*t*f),1.172+f*(.611*t-.285*t*t),.511-f*(.106*t+.338*t*t),w,w*.95,i%2?.71:1.13]);
    }
    sweep(g,0x644735,horn,7);
  }
  g.bind=j.jaw;
  sweep(g,cream,[[0,.961,.579,.092,.067],[0,.911,.702,.079,.05],[0,.884,.78,.063,.046]],8);
  if(!o.kid)for(let i=0;i<8;i++){
    const x=(r()-.5)*.099,z=.676+.047*r();
    g.face(cap,[[x-.022,.899,z],[x+.021,.87,z+.02],[x-.016,.707+.091*r(),z-.067]]);
  }
  g.bind=j.tail;
  sweep(g,cream,[[0,.784,-.489,.067,.062],[0,.824,-.578,.077,.086],
    [0,.882,-.617,.051,.047,1,j.tip],[0,.966,-.61,.009,.01,1,j.tip]],7);
}

const smooth=f=>{f=sat(f);return f*f*(3-2*f);};
function cliffGoats(group) {
  const animals=[];
  for(let i=0;i<3;i++){
    const kid=i!==0,obj=new T.Group(),color=[0xab794c,0xe5c799,0x9b7650][i];
    obj.name=kid?'Ibex kid '+i:'Ibex nanny';
    const scale=[1,.693,.598][i];
    quadruped(obj,'ibex',{seed:'Salt '+i,kid,color},ibex);
    obj.scale.setScalar(scale);obj.rotation.order='YXZ';
    animals.push({obj,b:motion(obj).b,legs:motion(obj).legs,scale});
    group.add(obj);
  }
  const path=Array.from({length:156},(_,i)=>shelf(i/155));
  const forward=t=>smooth((t-.076)/.335);
  const backward=t=>smooth((t-.563)/.34);
  const location=t=>.253+.636*(forward(t)-backward(t));
  return (time,p,ring,dt,quality,opts)=>{
    const phase=(time%46)/46;
    const velocity=(location(phase+.002)-location(phase-.002))*28.64/(.004*46);
    const facing=smooth((phase-.474)*17)-smooth((phase-.934)*17);
    const look=sat(1-ring*.27)*sat(ring*6);
    for(let i=0;i<animals.length;i++){
      const {obj,b,legs,scale}=animals[i];
      const u=location(phase)-.072*i;
      const h=u*155,n=Math.floor(h),s=h-n,a=path[n],q=path[n+1];
      const x=lerp(a.x,q.x,s),z=lerp(a.z,q.z,s);
      const d=(x-p.x)**2+(z-p.z)**2;
      obj.visible=d<(quality==='light'?23:49)**2;
      if(!obj.visible)continue;
      const speed=Math.abs(velocity);
      const leap=Math.min(Math.abs(u-.408),Math.abs(u-.632))*28.64;
      const air=opts.reduced||speed<.52?0:sat(1-(leap/(speed*.327))**2);
      const crouch=air?0:sat(1-Math.abs(leap-speed*.327)*5.818)*sat(speed);
      const angle=-Math.atan2(q.y-a.y,Math.hypot(q.x-a.x,q.z-a.z));
      const tilt=angle*Math.cos(facing*Math.PI);
      obj.position.set(x,lerp(a.y,q.y,s)+.522*air-.069*crouch,z);
      obj.rotation.set(tilt,yaw+facing*Math.PI,0);
      animate(obj,{time,dt,speed:speed/scale});
      b.head.rotation.y+=.92*look*(1-2*facing);
      b.neck.rotation.x+=.17*crouch-.14*air-.11*look;
      b.tail.rotation.x+=.21*air;
      for(const leg of legs){
        const flex=air*(leg.front?-1:1);
        leg.hip.rotation.x+=flex*.39;
        leg.knee.rotation.x-=flex*1.07;
        leg.foot.rotation.x+=flex*.81;
      }
      if(!air)opts.shadows?.add(obj,scale*1.037,scale*1.42);
    }
  };
}

// Snowmelt comes through the seam below the arch. A small ribbon of coloured
// vertices follows the drop. Its lower end breaks up over the scree, and its
// upper end freezes into a rake of icicles in winter.
function meltwater(group,seed){
  const source=shelf(.167),geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(512*3),3).setUsage(T.DynamicDrawUsage);
  const cols=new T.BufferAttribute(new Float32Array(512*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('color',cols);
  const index=[];
  for(let i=0;i<128;i++){
    const j=i*4;
    index.push(j,j+1,j+2,j,j+2,j+3);
  }
  geo.setIndex(index);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
  const mesh=new T.Mesh(geo,material);
  mesh.name='Snowmelt';mesh.frustumCulled=false;mesh.renderOrder=1;
  own(mesh,material);group.add(mesh);
  const y0=source.y-.289,bottom=ground(source.x-.94,source.z+1.97,seed)+1.373,drop=y0-bottom;
  const ice=new T.Color(0x91bed7),blue=new T.Color(0x74abbc),foam=new T.Color(0xf1f8fa);
  let cursor=0;
  function vertex(x,y,z,c,v,alpha){
    pos.setXYZ(cursor,x,y,z);cols.setXYZW(cursor,c.r*v,c.g*v,c.b*v,alpha);
    cursor++;
  }
  function strip(x,y,z,X,Y,Z,c,w,h,b,a){
    vertex(x-sn*w,y,z-cs*w,c,b,a);
    vertex(x+sn*w,y,z+cs*w,c,b,a);
    vertex(X+sn*h,Y,Z+cs*h,c,b,a*.74);
    vertex(X-sn*h,Y,Z-cs*h,c,b,a*.86);
  }
  function update(w,time,sparse,reduced){
    const frozen=w.season==='winter',t=frozen||reduced?0:time;
    const force=w.weather==='storm'||w.season==='spring'?1.33:w.season==='summer'?.79:1;
    const count=sparse?4:7,steps=sparse?8:12;
    cursor=0;
    material.color.setScalar(.21+.823*light(w));
    for(let i=0;i<count;i++){
      const phase=i*13.669;
      const dx=(i/count-.5)*.87;
      const h=drop*(frozen?.25+.17*Math.cos(phase):1);
      const speed=frozen?.64:2.21+.42*Math.sin(phase);
      const width=(i===1?.21:.061+.039*Math.sin(phase))*force;
      let x=source.x+sn*dx,y=y0,z=source.z+cs*dx,rad=width;
      for(let j=1;j<=steps;j++){
        const u=j/steps,slip=u*speed,twist=t*7.311+phase-u*6.311;
        const weave=u*.19*Math.cos(twist);
        const X=source.x+sn*(dx+weave)-cs*slip;
        const Z=source.z+cs*(dx+weave)+sn*slip;
        const Y=y0-h*u*u,D=frozen?width*(1-u):width*(1.11+.59*Math.sin(twist));
        const opacity=frozen?.89:Math.min(.87,.41+.31*Math.cos(phase+u*16.34-t*8.22));
        strip(x,y,z,X,Y,Z,frozen?ice:i%3?foam:blue,rad,D,.81+.2*Math.cos(twist),opacity);
        x=X;y=Y;z=Z;rad=D;
      }
    }
    if(!reduced)for(let i=0;i<(sparse?17:39);i++){
      const u=(.771*i+time*(frozen?.271:.69))%1;
      const f=Math.sin(u*Math.PI),d=i*16.781;
      const x=(frozen?-46:source.x-.87)+u*(frozen?19:3.31)+Math.cos(d)*1.32;
      const z=(frozen?-164:source.z+1.61)+Math.sin(d)*1.11+u*(frozen?8.17:2.4);
      const y=(frozen?55.8:bottom)+2.149*f+Math.sin(2*d)*1.31;
      const width=f*(frozen?.152:.317),v=frozen?.161:.348;
      strip(x,y,z,x+.143,y+width,z+.044,foam,width,width*.68,.97,f*v);
    }
    for(const attr of [pos,cols]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,cursor*attr.itemSize);attr.needsUpdate=true;
    }
    geo.setDrawRange(0,cursor*1.5);
  }
  return {mesh,update};
}

function solid(root,name,g,scale){
  const mesh=new T.Mesh(g.geometry(scale),paint);
  mesh.name=name;mesh.receiveShadow=true;
  root.add(mesh);
  return mesh;
}

// From the hills across the valley only the silhouette survives the haze.
// Do not build the ropes, walking surface, flock or water until an approach.
function skyline(root,seed){
  const g=new Form(),r=random(seed+' skyline');
  for(const p of NEEDLE_PIERS){
    rock(g,r,basalt,[{...p,y:0,tone:.62},{...p,y:p.y-4,tone:.91},{...p,r:p.r*.39}],6,.31,p.x);
  }
  for(const p of NEEDLE_SPIRES){
    const tip=needleSpireAt(p,1);
    rock(g,r,schist,[{...p,y:0},p,needleSpireAt(p,.67),tip],5,.23,p.x);
    rock(g,r,snow,[{...needleSpireAt(p,.89),r:p.r*.34},tip],5,.35,p.x);
  }
  for(let i=0;i<5;i++){
    const a=at(i,0,-1),b=at(i,0,1),c=at(i,1,1),d=at(i,1,-1);
    g.face(beam,[point(a),point(b),point(c),point(d)]);
    g.face(ash,[point(a,-.67),point(a),point(d),point(d,-.67)]);
    g.face(ash,[point(b,-.67),point(b),point(c),point(c,-.67)]);
  }
  function cross(t,s){
    const d=Math.abs(2*t-1),q=span(t);
    const u=span(t,s*(q.width+.53));
    return [point(u),[u.x,52.85-13.15*d**2.71,u.z,.56]];
  }
  for(let i=0;i<11;i++){
    const t=i/11,k=(i+1)/11;
    const a=cross(t,-1),b=cross(t,1),c=cross(k,1),d=cross(k,-1);
    g.face(ash,[a[0],b[0],c[0],d[0]]);
    g.face(basalt,[a[0],d[0],d[1],a[1]]);
    g.face(basalt,[b[0],b[1],c[1],c[0]]);
    g.face(schist,[a[1],d[1],c[1],b[1]]);
  }
  g.place(bell.x,bell.y,bell.z,yaw,()=>{
    for(const s of [-1,1]){
      g.box(beam,s*2.72,2.47,.69,.43,6.21,.41);
      g.beam(patina,[s*3.33,5.611,.69],[0,6.66,.69],.31,.338);
    }
    g.box(ash,0,5.51,.69,6.91,.42,.43);
    g.loft(bronze,[[3.52,1.08,1.08,0,.69],[4.14,.74,.74,0,.69],[5.06,.46,.46,0,.69]],8);
    pennant(g,0,6.64,.69,1.89,royal,false);
  });
  return solid(root,'Needle skyline',g,.26);
}

function lod(mesh,near){
  const geo=mesh.geometry,count=near?geo.index.count:geo.userData.silhouette||geo.index.count;
  if(geo.drawRange.count!==count)geo.setDrawRange(0,count);
}

export function needle(scene,seed) {
  const root=new T.Group(),nearby=new T.Group();
  root.name='Needle Gate';root.add(nearby);scene.add(root);
  let distant,stone,deck,bowl,flags,visitors,spray,buttress;
  let clock=0,age=999,lastTick=-1,stir=0;
  const clothState={weather:'clear',reduced:false};
  function ridge(){
    const g=new Form();
    mountain(g,random('fold '+seed),seed);
    stone=solid(nearby,'Greyspine',g,.23);
  }
  function survey(){
    const g=new Form();
    g.place(bell.x,bell.y,bell.z,yaw,()=>bellFrame(g,random('bell '+seed)));
    buttress=solid(nearby,'Survey platform',g,.69);
    flags=breeze(buttress,g,seed);
    bowl=surveyBell();nearby.add(bowl.frame);
  }
  function stairs(){
    const g=new Form(),r=random('stairs '+seed);
    for(let i=0;i<7;i++)boards(g,r,i);
    rails(g,r);
    deck=solid(nearby,'Needle stair',g,.82);
    const current=flags,lines=breeze(deck,g,seed+1);
    flags=(t,w)=>{current(t,w);lines(t,w);};
  }
  function close(){
    visitors=cliffGoats(nearby);
    spray=meltwater(nearby,seed);
  }
  function update(w,p,camera,time,dt,quality,opts={}){
    const sparse=quality==='light',reduced=!!opts.reduced;
    const ds=(p.x+42)**2+(p.z+158)**2;
    root.visible=ds<(sparse?122:177)**2;
    if(!root.visible)return;
    const near=ds<(sparse?37:57)**2,mid=ds<(sparse?61:92)**2;
    if(!mid&&!distant)distant=skyline(root,seed);
    if(distant)distant.visible=!mid;
    nearby.visible=mid;
    if(!stone&&ds<(sparse?71:103)**2)ridge();
    if(!buttress&&ds<(sparse?67:98)**2)survey();
    if(!mid)return;
    if(!opts.paused){
      clock=reduced?0:time;
      stir=lastTick===w.tick?Math.min(stir+(dt||0),.95/HZ):0;
      lastTick=w.tick;
      age=w.bellAt>=0?Math.max(0,w.tick-w.bellAt)/HZ+stir:999;
    }
    if(!deck)stairs();
    if(!visitors&&ds<(sparse?41:65)**2)close();
    stone.castShadow=buttress.castShadow=deck.castShadow=near&&!sparse;
    lod(stone,near);lod(deck,near);lod(buttress,near);
    clothState.weather=w.weather;clothState.reduced=reduced;
    flags(clock,clothState);
    bowl.update(age,clock,reduced);
    if(visitors){
      visitors(clock,p,age,opts.paused?0:dt,quality,opts);
      spray.mesh.visible=near;
      if(near)spray.update(w,clock,sparse,reduced);
    }
  }
  return {update,dispose(){dispose(root);}};
}
