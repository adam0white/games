// A forked pollard with an open flight lane below its crown. The two
// bare spurs are also the measured foot holds for the jay. All forms
// here are local to the ancient trunk. The three beds stay level even
// when they lie on opposite sides of a shoulder of the hill.
import { ground } from '../valley.js';
import { oakAge, oakWood } from '../nature-jays.js';
import { JAY_REACH } from '../nature-flight.js';
import { Form, random, tint, mix, TAU } from './forms.js';
import { acorn } from './jay.js';

const bark=0x71523a,deep=0x3e3027,silver=0x998460,wood=0xd8a959;
const root=0x514233,heart=0xb8834b,moss=0x748341,leaf=0x67843c;
const shadow=0x334d31,soil=0x4f3322,lichen=0xb7b96d,ice=0xe6eff6;
const pigment={
  spring:[0x739445,0xa9ba46,0x648a36],
  summer:[0x426638,0x738938,0x536d35],
  autumn:[0xb74a27,0xd7902f,0xd46721],
  winter:[0xa68648,0x836244,0x6a6344]
};

export function oakPlan(seed,site,marks){
  const dark=site.id==='dark',r=random(seed+site.id+'crown');
  const y=ground(site.x,site.z,seed),tips=[];
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=i*2.4+.42*side+.14*r(),n=i/5;
    const x=(1.72+.76*Math.cos(a)+.86*(1-n))*side;
    const z=2.14*Math.sin(a)-.38;
    const h=4.25+2.17*n+.69*r()+.47*(side>0?1:0);
    tips.push({base:[side*(.93+n*.47),2.46+n*1.49,-.24],
      elbow:[.89*x,3.54+1.33*n,.68*z],tip:[x,h,z],side,i});
  }
  return {seed,site,y,marks,tips,dark};
}

function stem(g,c,rows,n,furrows){
  g.loft(c,rows,n,(p,i,k,u,v)=>{
    const r=rows[i][1]*(k%3===2?-.084:k%2?.047:.117);
    p[0]+=u*r;p[2]+=v*r;
    p[3]*=furrows&&k%3===2?.53:.83+.28*Math.cos(i*.62+k*4.17);
    if(i&&i<rows.length-1)p[1]+=.032*Math.cos(3.43*k);
  });
}

function bole(g,plan){
  const {dark,site,y,seed}=plan;
  const c=dark?0x5a4136:bark;
  stem(g,c,[
    [-.69,.57,.58,0,0,.58],[.11,.57,.51,-.034,0,.8],[.62,.433,.39,-.051,.02],
    [1.01,.46,.41,.06,.03],[1.32,.53,.373,.025,-.02],[1.56,.37,.21,.01,-.14]
  ],21,true);
  for(const s of [-1,1]){
    stem(g,tint(c,s===1?.93:1.08),[
      [.85,.31,.34,.108*s,-.06,.84],[1.53,.35,.32,.39*s,-.12],
      [2.04,.285,.28,.775*s,-.24],[2.66,.232,.198,.936*s,-.19],
      [3.3,.244,.214,1.18*s,-.36],[3.97,.13,.162,1.39*s,-.23],
      [5.05,.048,.052,1.49*s,-.54]
    ],15,true);
    // Broken inward branches frame sky through the fork.
    const stub=[s*.446,s===1?2.79:3.3,-.23];
    g.beam(c,[s*.947,2.42,-.207],stub,.24,.22,8,.47);
    g.oval(heart,...stub,.057,.038,.049,7,3);
    g.beam(deep,[s*.968,2.25,-.045],[s*1.251,3.25,-.17],.054,.063,5,.42);
  }
  const r=random(seed+'roots'+site.id);
  for(let i=0;i<9;i++){
    const a=i*2.4,u=Math.cos(a),v=Math.sin(a),d=.88+.52*r();
    const rootY=(m)=>ground(site.x+u*m,site.z+v*m,seed)-y;
    const end=[u*d,rootY(d)-.087,v*d];
    const knuckle=[u*.62,rootY(.62)+.084,v*.62];
    g.beam(root,[u*.32,.52+.34*r(),v*.32],knuckle,.219,.254,6,.89);
    g.beam(root,knuckle,end,.222,.185,6,.45);
    g.detail(()=>{
      g.beam(moss,[u*.47,.337,v*.47],[knuckle[0],knuckle[1]+.09,knuckle[2]],.132,.065,5,.45);
      g.beam(silver,knuckle,[end[0]+v*.32,end[1]-.06,end[2]-u*.32],.072,.105,4,.12);
    });
  }
  g.detail(()=>{
    // Torn heartwood, bracket fungi and lichen distinguish old pollards
    // from the straight trunks used for timber along the road.
    g.oval(heart,-.227,.98,.327,.17,.299,.071,9,6);
    g.oval(0x241e1e,-.212,1.001,.362,.139,.252,.064,8,5);
    g.oval(0x151516,-.235,1.037,.399,.103,.188,.033,7,4);
    for(let i=0;i<8;i++){
      const h=.214+.049*i,x=.16+.034*i,z=.431-.032*i;
      const w=.067+.048*r();
      g.oval(0xd6aa72,x,h,z,w,.035,w*.93,7,3);
      g.oval(0x995233,x,h+.013,z,w*.96,.031,w*.91,7,3);
    }
    for(let k=0;k<17;k++){
      const a=TAU*r(),x=Math.sin(a),z=Math.cos(a),h=.62+.64*r();
      const p=[x*.446+.031,h,z*.397+.018];
      g.oval(k%2?lichen:moss,...p,.018+.033*r(),.037+.07*r(),.049,5,3);
    }
  });
}

function spurs(g,plan){
  const {marks,site,y}=plan;
  const {home,high}=marks;
  const low=[home.x-site.x,home.y-y-.055,home.z-site.z];
  const top=[high.x-site.x,high.y-y-.048,high.z-site.z];
  g.beam(root,[.128,1.246,.12],[-.083,1.847,.687],.34,.31,8,.712);
  g.beam(bark,[-.083,1.827,.687],[low[0],2.129,1.02],.237,.227,8,.74);
  g.beam(bark,[low[0],2.094,1.002],[low[0],low[1],low[2]-.18],.18,.17,7,.71);
  g.beam(silver,[low[0],low[1],low[2]-.219],[low[0],low[1],low[2]+.34],.116,.112,8,.928);
  // A knot in the branch supports the side of the nut under the beak.
  g.oval(bark,low[0],low[1]+.042,low[2]+JAY_REACH,.037,.026,.064,9,4);
  g.beam(heart,[low[0],low[1],low[2]+.338],[low[0],low[1],low[2]+.352],.089,.093,8);
  g.beam(root,[-.943,2.53,-.183],[-1.41,3.194,.17],.24,.21,7,.67);
  g.beam(bark,[-1.41,3.194,.17],[top[0],top[1],top[2]-.23],.163,.143,7,.67);
  g.beam(silver,[top[0],top[1],top[2]-.26],[top[0],top[1],top[2]+.26],.106,.099,8,.716);
  g.detail(()=>{
    g.beam(heart,[.15,2.018,.953],[-.353,2.29,1.128],.078,.091,5,.48);
    g.beam(silver,[-.353,2.29,1.128],[-.624,2.412,1.45],.043,.049,5,.31);
    g.beam(silver,[-.353,2.29,1.128],[-.662,2.55,1.055],.049,.044,5,.26);
    g.beam(heart,[.244,2.221,1.241],[.791,2.174,1.462],.09,.081,5,.47);
    g.beam(silver,[.786,2.178,1.454],[.896,2.323,1.37],.046,.046,5,.29);
    for(const p of [[-.607,2.386,1.443],[-.659,2.517,1.057],[.783,2.157,1.464]])acorn(g,...p);
  });
}

function limb(g,branch){
  const {base,elbow,tip,side,i}=branch;
  g.beam(bark,base,elbow,.263,.21,7,.481);
  g.beam(root,elbow,tip,.136,.108,6,.377);
  const spur=[elbow[0]+.618*side,elbow[1]+.43,elbow[2]-.63];
  g.beam(root,elbow,spur,.116,.093,6,.38);
  g.detail(()=>{
    g.beam(silver,spur,[spur[0]+.376*side,spur[1]+.64,spur[2]+.171],.058,.043,5,.17);
    g.beam(silver,spur,[spur[0]+.124*side,spur[1]+.277,spur[2]-.29],.045,.043,4,.21);
    const twig=[tip[0]+.431*side,tip[1]+.328,tip[2]+.371];
    g.beam(bark,tip,twig,.067,.065,5,.342);
    g.beam(root,twig,[twig[0]+.34,twig[1]+.44,twig[2]],.031,.028,4,.23);
    g.beam(root,twig,[twig[0]-.09,twig[1]+.51,twig[2]+(i%2?.38:-.43)],.027,.023,4,.31);
  });
}

function bowl(g,plan,i){
  const {center}=plan.marks.beds[i],r=random(plan.seed+plan.site.id+'bowl'+i);
  const {x,y,z}=center;
  g.place(x-plan.site.x,y-plan.y,z-plan.site.z,0,()=>{
    g.loft(soil,[[-.42,.318,.308,0,0,.58],[-.041,.347,.332],[0,.29,.28]],11,
      (p,k)=>{if(k===2)p[5]=tint(moss,.78+r()*.46);});
    for(let k=0;k<10;k++){
      const a=TAU*k/10+.073*r(),u=Math.sin(a)*.33,v=Math.cos(a)*.33;
      const base=ground(x+u,z+v,plan.seed)-y,q=.033+r()*.06;
      const c=mix(0x605745,0xb1a78b,r());
      g.place(u,0,v,a,()=>{
        g.loft(c,[[base-.091,.11,.09,0,0,.62],[-.019,.112,.091],[q,.082,.056,-.013,-.013]],
          5,(p,j)=>{p[0]+=(r()-.5)*.034;if(j===2&&r()>.55)p[5]=leaf;});
        g.detail(()=>{
          g.oval(moss,.022,q-.012,-.014,.051,.023,.037,5,3);
          if(k%2===1)g.beam(heart,[.061,.025,.012],[.117,.062,.075],.012,.012,4,.43);
        });
      });
    }
  });
}

export function ancientOak(plan){
  const g=new Form();
  bole(g,plan);spurs(g,plan);
  for(const branch of plan.tips)limb(g,branch);
  for(let i=0;i<3;i++)g.detail(()=>bowl(g,plan,i));
  return g;
}

function lobe(g,r,c,x,y,z,w,h,d,n=7){
  const cut=Array.from({length:n},()=>.83+.31*r());
  g.loft(c,[
    [y-.73*h,.37*w,.34*d,x,z,.58],[y-.256*h,w,d,x,z,.83],
    [y+.49*h,.93*w,.81*d,x,z,1.08],[y+.91*h,.45*w,.38*d,x-.19*w,z,1.29]
  ],n,(p,i,k)=>{
    p[0]=x+(p[0]-x)*cut[k];p[2]=z+(p[2]-z)*cut[k];
    p[1]+=(r()-.5)*h*.49;p[3]*=.83+.33*r();
  });
}

// Curled, lobed leaves. The underside runs darker along the midrib.
function blade(g,c,x,y,z,a,l,pitch){
  const u=Math.sin(a)*l,v=Math.cos(a)*l;
  const pt=(t,w)=>[x+u*t+v*w,y+l*(Math.sin(t*Math.PI)*.17+t*pitch-Math.abs(w)*.32),z+v*t-u*w];
  for(const s of [-1,1]){
    const shade=tint(c,s===1?1.19:.79);
    const widths=[.033,.247,.158,.317,.172,.275,0];
    let prev=pt(0,s*widths[0]);
    for(let k=1;k<widths.length;k++){
      const q=pt(k/6,widths[k]*s);
      g.face(shade,[pt((k-1)/6,0),prev,q,pt(k/6,0)]);prev=q;
    }
  }
}

export function oakLeaves(plan,season){
  const g=new Form(),r=random(plan.seed+plan.site.id+'shade');
  const colors=pigment[season]??pigment.summer;
  const bare=season==='winter';
  for(const {tip,elbow,side,i} of plan.tips){
    const [x,y,z]=tip;
    const c=colors[(i+(side===1?1:0))%3];
    if(bare){
      g.beam(ice,[elbow[0],elbow[1]+.056,elbow[2]],[x,y+.021,z],.11,.088,6,.362);
      g.oval(ice,x,y+.045,z,.261,.076,.172,6,3);
      if(i%3===0)lobe(g,r,c,x,y,z,.62,.39,.68,6);
      continue;
    }
    lobe(g,r,c,x,y,z,1.23+.34*r(),1.03+.27*r(),1.52,8);
    g.detail(()=>{
      for(let k=0;k<3;k++){
        const a=2.4*k+i;
        const u=Math.sin(a),v=Math.cos(a);
        lobe(g,r,tint(c,.86+.58*r()),x+1.12*u,y-.23+.68*r(),z+1.16*v,.742,.651,.67,6);
      }
    });
  }
  if(!bare){
    lobe(g,r,colors[0],-.227,6.72,-.34,2.21,1.083,1.83,9);
    g.detail(()=>{
      let i=0;
      for(const p of [[-.61,2.421,1.449],[-.669,2.55,1.06],[.79,2.187,1.476],[.886,2.33,1.367]]){
        for(let k=0;k<4;k++)blade(g,colors[(i++)%3],...p,k*1.644+.33,.18+.087*r(),.53-.78*r());
      }
    });
  }
  return g;
}

function guard(g,r,age){
  const grown=age>=2,height=grown?.196:.406;
  const sticks=[];
  for(let i=0;i<6;i++){
    const a=TAU*i/6,x=.241*Math.sin(a),z=.241*Math.cos(a);
    const h=height+r()*.092;
    sticks.push([x,h,z]);
    g.beam(i%2?bark:heart,[x,-.044,z],[x,h,z],.038,.035,6,.75);
    g.oval(wood,x,h,z,.015,.008,.016,5,3);
  }
  for(let i=0;i<6;i++){
    const a=sticks[i],b=sticks[(i+1)%6];
    for(let k=0;k<(grown?1:3);k++){
      const u=k%2===i%2?.83:.95;
      g.beam(k%2?silver:root,[u*a[0],a[1]*(.31+.23*k),u*a[2]],
        [(1.78-u)*b[0],b[1]*(.31+.23*k),(1.78-u)*b[2]],.029,.023,5,.79);
    }
  }
  // A length of blue thread survives as a record on the fence post.
  const [x,y,z]=sticks[0];
  for(let i=0;i<3;i++)g.oval(i===1?0x296fbc:0x69c8ee,x,y-.051-.014*i,z,.024,.012,.023,6,3);
  g.face(0x3799de,[[x,y-.042,z],[x,y-.079,z],[x+.106,y-.131,z+.081],[x+.096,y-.083,z+.064]]);
}

function seedling(g,r,age){
  const h=age===0?.54:1.163,k=age===0?.025:.042;
  g.beam(0x70642e,[0,0,0],[-.04,.57*h,.022],k,k,5,.75);
  g.beam(leaf,[-.04,.57*h,.022],[.018,h,.037],k*.81,k*.79,5,.31);
  for(let j=0;j<5;j++){
    const t=.52+j*.119;
    blade(g,tint(0xa3c73d,.81+.53*r()),-.031+.047*(t-.51),h*t,.024,j*2.397,.169+.126*r(),r()*.61);
  }
}

function tree(g,r,age,season){
  const h=2.86+.249*Math.min(6,age-2),w=.109+.015*Math.min(6,age-2);
  const colors=pigment[season]??pigment.summer;
  const bare=season==='winter';
  stem(g,bark,[[-.23,1.34*w,1.47*w],[h*.21,w,w,.062,-.038],
    [h*.51,.84*w,.83*w,-.086,.005],[h*.72,.41*w,.59*w,.142,-.032],[h*.91,.034,.046,.052,.13]],8,true);
  for(let i=0;i<5;i++){
    const a=i*2.394,d=h*(.22+.098*r());
    const v=[d*Math.sin(a),h*(.724+i*.046),d*Math.cos(a)];
    g.beam(root,[-.027,h*(.46+.043*i),0],v,.146,.123,6,.312);
    const spur=[v[0]+.212,v[1]+.363,v[2]+.191];
    g.beam(bark,v,spur,.058,.046,5,.36);
    if(bare)g.beam(ice,[v[0],v[1]+.023,v[2]],spur,.039,.043,4,.218);
    else{
      lobe(g,r,colors[i%3],...v,h*.224,h*.183,h*.227,6);
      if(i===0||i===2)acorn(g,v[0]*.83,v[1]-.184*h,v[2]*.83);
    }
  }
  if(!bare)lobe(g,r,colors[1],0,h*.988,0,.32*h,.178*h,.35*h,7);
}

function fallen(g){
  for(let k=0;k<3;k++){
    const x=.27-k*.083,y=.092+k*.041,z=.194+k*.034;
    const a=[x-.436,y,z-.131],b=[x+.113,y+.026,z+.076];
    const w=.057+.018*(k%2);
    g.beam(k===1?bark:root,a,b,w,w*.962,7,.771);
    g.beam(silver,[x-.142,y+.01,z],[x-.09,y+.142,z+.046],w*.59,w*.51,6,.231);
    g.oval(wood,...b,.026,.027,.029,6,3);
  }
}

export function nursery(w,plan,garden){
  const g=new Form();
  for(let i=0;i<3;i++){
    const bed=garden.beds[i],p=plan.marks.beds[i].center;
    const r=random(plan.seed+plan.site.id+i+'marker');
    g.place(p.x-plan.site.x,p.y-plan.y,p.z-plan.site.z,0,()=>{
      if(!bed){
        g.detail(()=>{
          // The herb grows at the edge, away from the jay's feet.
          const x=p.yaw>0?.192:-.192;
          for(let k=0;k<4;k++)blade(g,leaf,x,.007,.041,k*1.6,.123,.49);
          g.beam(shadow,[x,.016,.041],[x,.198,.071],.014,.014,4,.53);
          for(let j=0;j<4;j++)g.oval(j%2?0xad87dc:0xdcc7eb,x+.013*Math.sin(j*2),.127+.022*j,.065,.028,.025,.022,5,3);
          for(let k=0;k<4;k++){
            const a=k*1.62,x=.196*Math.sin(a),z=.196*Math.cos(a);
            g.beam(k%2?heart:silver,[x,.031,z],[x+Math.cos(a)*.144,.046,z-Math.sin(a)*.131],.019,.021,5,.65);
          }
        });
        return;
      }
      const age=oakAge(w,bed);
      g.detail(()=>guard(g,r,age));
      if(age<0)return;
      if(age<2)seedling(g,r,age);
      else tree(g,r,age,w.season);
      if(oakWood(w,bed))g.detail(()=>fallen(g));
    });
  }
  return g;
}
