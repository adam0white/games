import { TAU, lerp, mix, sat, tint, weight } from './forms.js';
import { contactTime } from './swing.js';

export const boarData={
  coats:[0x6d5340,0x4a3e38,0x745445,0x524844,0x806449],origin:.587,
  front:[.139,.587,.301,.259,.376,.087,.319],back:[.127,.572,-.394,.271,-.524,.089,-.436],
  neck:[.617,.319],head:[.661,.543],tail:[.619,-.653],tip:[.423,-.743],step:.432,hoof:.049,radius:1.535
};
const black=0x201c1e,ivory=0xe6d5a6,nose=0x6d4842;

function tusk(g,s) {
  // Longer lower canines curve out and up. A short whetter projects from
  // the upper jaw behind each one.
  const curve=[[.102,.352,.798,.031],[.145,.369,.833,.031],[.177,.409,.849,.027],
    [.189,.468,.834,.019],[.181,.514,.793,.011],[.163,.544,.755,.002]];
  g.loft(ivory,curve.map(([x,y,z,r])=>[y,r,r*.94,s*x,z]),8,(v,k)=>{v[3]=.581+.129*k;});
}

function ear(g,s,c,mane) {
  const a=[s*.108,.747,.491],b=[s*.229,.899,.418],d=[s*.182,.949,.471];
  const e=[s*.089,.822,.575],f=[s*.162,.781,.554];
  g.face(c,[a,b,d,e]);g.face(mane,[a,f,b]);g.face(c,[f,e,d,b]);
  g.face(0x925e54,[[s*.158,.805,.554],[s*.108,.836,.571],[s*.184,.924,.485],[s*.211,.897,.453]]);
  g.beam(mane,a,b,.025,.023,5,.418);
}

function bristles(g,j,r,c,mane) {
  g.detail(()=>{
    for(let i=0;i<47;i++){
      const t=i/46,z=-.471+t*.888,u=(r()-.5)*.153;
      const arch=Math.sin(Math.PI*t*.739);
      const h=.748+.214*arch-.471*Math.abs(u);
      const binding=t<.41?j.root:weight(j.front,j.bristles,(t-.41)*1.6);
      const p=[u,h-.048,z,1,binding];
      const q=[u+.023,h-.033,z+.052,1,binding];
      const tip=[u-.019,h+.053+r()*.089,z-.142,.907,binding];
      g.face(tint(mane,.731+r()*.621),[p,q,tip]);
    }
    for(const s of [-1,1])for(let i=0;i<14;i++){
      const x=.167+.068*r(),y=.521+.177*r(),z=.298+.226*r();
      g.face(mix(c,mane,.257+.311*r()),[[s*x,y+.144,z,1,j.front],[s*x,y+.018,z+.057,1,j.front],
        [s*(x+.047),y-.037,z-.118,.671,j.front]]);
    }
  });
}

export function boar(g,j,c,o,r,sweep) {
  const young=!!o.juvenile;
  const mane=mix(c,black,young?.238:.632);
  const cheek=mix(c,ivory,.195),dark=mix(c,black,.438);
  const rows=[
    [0,.540,-.674,.088,.114,.89,j.back],[0,.544,-.613,.156,.215,.946,j.back],
    [0,.551,-.462,.213,.259,1,j.back],[0,.556,-.191,.231,.277,.984,weight(j.root,j.back,.26)],
    [0,.583,.046,.246,.31,.911,j.root],[0,.608,.245,.265,.315,1,j.front],
    [0,.602,.376,.236,.273,1,j.front],[0,.588,.449,.174,.227,.97,j.front]
  ];
  g.bind=j.root;
  sweep(g,c,rows,16,(v,i,k,u,t)=>{
    v[3]*=(1-.231*t)*(k%2?.907:1.067);
    if(t>.57)v[5]=mix(c,black,.27);
  });
  if(young)for(const s of [-1,1]){
    for(let i=1;i<rows.length-2;i++){
      const q=(k,n,offset)=>{
        const v=rows[k],phi=n*.532+.061*Math.cos(k*1.858)+offset;
        return [s*(v[3]+.009)*Math.cos(phi),v[1]+v[4]*Math.sin(phi),v[2],1,v[6]];
      };
      for(const band of [-1,0,1])g.face(0xedc181,[q(i,band,0),q(i+1,band,0),q(i+1,band,.154),q(i,band,.154)]);
    }
  }
  if(!young){
    g.bind=j.front;
    sweep(g,mane,[[0,.732,-.432,.047,.059,.714,j.back],[0,.845,-.14,.096,.072,.854,j.root],
      [0,.922,.132,.088,.069,1,weight(j.root,j.bristles,.476)],
      [0,.922,.304,.077,.088,1,j.bristles],[0,.83,.441,.065,.059,.845,j.neck]],8);
    bristles(g,j,r,c,mane);
  }
  g.bind=j.neck;
  sweep(g,c,[[0,.598,.245,.19,.253,1,j.front],[0,.627,.378,.224,.251,1,weight(j.front,j.neck,.591)],
    [0,.646,.492,.189,.213,.963,j.neck],[0,.649,.585,.151,.174,.932,weight(j.neck,j.head,.746)]],12);
  g.bind=j.head;
  sweep(g,c,[[0,.661,.467,.147,.172],[0,.678,.542,.185,.181],
    [0,.633,.659,.172,.169],[0,.56,.747,.14,.129],[0,.478,.811,.116,.103],
    [0,.43,.906,.096,.086],[0,.406,.968,.094,.086]],13,(v,i,k,u,t)=>{if(t<-.4)v[3]*=1.093;});
  sweep(g,dark,[[0,.418,.938,.098,.082],[0,.415,.979,.109,.083],[0,.412,1.009,.104,.077]],11);
  g.oval(nose,0,.407,1.016,.105,.071,.032,11,5);
  for(const s of [-1,1]){
    g.oval(black,s*.049,.417,1.043,.018,.025,.009,7,4);
    g.oval(cheek,s*.122,.517,.695,.063,.094,.125,8,5);
    g.beam(mane,[s*.134,.634,.737],[s*.159,.693,.627],.056,.057,7,1.167);
    g.bind=j.eyes;
    g.oval(dark,s*.145,.653,.707,.046,.032,.043,8,4);
    g.oval(black,s*.158,.652,.717,.028,.023,.031,8,5);
    g.oval(0xb5742d,s*.174,.655,.734,.016,.014,.017,7,4);
    g.oval(black,s*.18,.655,.743,.011,.013,.014,6,4);
    g.oval(ivory,s*.186,.662,.748,.006,.005,.005,5,3);
    g.bind=j.head;
    g.beam(mane,[s*.112,.723,.724],[s*.171,.692,.659],.027,.031,6,1.33);
    g.beam(dark,[s*.112,.401,.839],[s*.094,.374,.941],.013,.012,5);
    for(let k=0;k<5;k++){
      g.beam(tint(cheek,.846+.106*k),[s*.144,.564-.024*k,.716],
        [s*(.184+r()*.029),.518-.033*k,.554],.057,.049,5,.049);
    }
    if(!young&&o.tusks!==false)g.beam(0xbfa879,[s*.134,.46,.766],[s*.169,.401,.781],.053,.047,6,.366);
    g.bind=j['ear'+s];ear(g,s,c,mane);
    g.bind=j.head;
  }
  g.bind=j.jaw;
  sweep(g,dark,[[0,.493,.595,.111,.083],[0,.417,.704,.121,.081],[0,.348,.856,.092,.049],[0,.351,.946,.064,.018]],10);
  if(!young&&o.tusks!==false)for(const s of [-1,1])tusk(g,s);
  g.bind=j.tail;
  sweep(g,dark,[[0,.631,-.632,.037,.039],[0,.571,-.721,.021,.029],[0,.427,-.745,.017,.016,1,weight(j.tail,j.tip,.671)],
    [0,.361,-.722,.011,.012,.878,j.tip]],7);
  g.bind=j.tip;
  g.beam(mane,[0,.385,-.727],[0,.298,-.711],.061,.052,7,.13);
}

// Rest on one flank. Forelegs curl back at the carpus, hind feet tuck
// forward. The roll in the pool starts from the same pose as a sleeper.
function doze(actor,t,rest,bath){
  const {b,legs}=actor;
  const breath=Math.sin(t*(actor.young?3.57:2.37));
  const roll=bath*Math.sin(t*3.65);
  b.front.scale.set(1+rest*(.027+.022*breath),1+rest*(.019+.014*breath),1);
  if(rest<=0)return;
  b.root.position.y+=rest*(.043+.009*breath+.064*Math.abs(roll));
  b.root.rotation.z+=rest*(-.037+.027*Math.cos(t*1.651)+roll*.309);
  b.root.rotation.x+=rest*(.062+.123*roll);
  b.neck.rotation.x=lerp(b.neck.rotation.x,.067+roll*.306,rest);
  b.neck.rotation.y=lerp(b.neck.rotation.y,.016-.033*breath+.103*roll,rest);
  b.head.rotation.set(lerp(b.head.rotation.x,.106-.167*roll,rest),
    lerp(b.head.rotation.y,.056-.05*roll,rest),lerp(b.head.rotation.z,-.024+.131*roll,rest));
  b.jaw.rotation.x=lerp(b.jaw.rotation.x,.012+.013*breath+.072*bath,rest);
  b.tail.rotation.x=lerp(b.tail.rotation.x,-.082+.082*roll,rest);
  for(const leg of legs){
    const front=leg.front?1:-1,kick=bath*Math.sin(t*5.67+leg.s*.779+front*1.86);
    leg.hip.rotation.x=lerp(leg.hip.rotation.x,front*(.644+.191*leg.s)+.351*kick,rest);
    leg.knee.rotation.x=lerp(leg.knee.rotation.x,-front*(1.22+.148*leg.s)-.16*kick,rest);
    leg.foot.rotation.x=lerp(leg.foot.rotation.x,front*.692-.218*kick,rest);
  }
}

// Set the shoulder pitch before solving the legs so the planted hoof stays
// on the ground as the sow lowers her centre of gravity.
export function braceBoar(b,action,phase,gait){
  const brace=action==='warn'?sat(phase*1.68-.23):1;
  const spring=action==='warn'?0:Math.sin(gait*TAU);
  b.root.position.y-=brace*.024+.022*spring;
  b.root.rotation.x+=.057*brace+.086*spring;
  b.front.rotation.x+=.046*brace+.052*spring;
}

// Plant the hind legs, scrape twice with one forefoot, then brace with the
// muzzle down. Use the authority's wind-up duration so pausing or joining
// halfway through never restarts the warning.
function threat(actor,action,phase,gait){
  const b=actor.b,warn=action==='warn';
  const brace=warn?sat(phase*1.68-.23):1;
  const stamp=warn?Math.sin(Math.PI*sat((phase-.131)/.624)*2)**2:0;
  const spring=warn?0:Math.sin(gait*TAU);
  const inhale=warn?Math.sin(Math.PI*sat(phase*2.65)):0;
  b.root.position.z+=warn?-.095*brace:.049;
  b.neck.rotation.set(.216*brace-.345*inhale-.06*spring,stamp*.176,stamp*-.073);
  b.head.rotation.set(.016-.107*stamp-.116*spring,-.261*stamp,.109*stamp);
  b.jaw.rotation.x=.101+.191*inhale+.055*spring;
  b.bristles.rotation.x=.484+.201*brace;
  b.tail.rotation.x=-1.011+.217*spring;
  b.tail.rotation.z=.17*spring;
  if(warn){
    const side=actor.offset>Math.PI?-1:1;
    b['f'+side].rotation.x-=.887*stamp;
    b['f'+side+'k'].rotation.x+=1.256*stamp;
    b['f'+side+'p'].rotation.x+=.241*stamp;
  }
}

export function boarMotion(actor,state,action,t,move,feed,fall,rest,gait) {
  const b=actor.b;
  const attack=action==='strike'||action==='attack';
  const phase=contactTime(sat(state.phase??.5),state.contactPhase??.5);
  const charge=attack?Math.sin(phase*Math.PI)**6:0;
  const windup=attack&&phase<.5?Math.sin(phase*TAU):0;
  const hurt=action==='hit'?Math.sin(Math.PI*sat(state.phase??.5)):0;
  const root=feed*Math.sin(t*5.141);
  b.root.position.z=.268*charge-.109*windup-.061*hurt;
  b.root.position.y+=fall*.122;
  b.neck.rotation.x=lerp(.047+.057*move*Math.cos(t*8.41),.48+.031*Math.cos(5.141*t),feed)
    +.237*windup-.448*charge-.129*hurt;
  b.head.rotation.x=lerp(.031*Math.sin(t*2.096),-.041+.041*root,feed)-.047*charge;
  b.head.rotation.y+=.279*root-.381*hurt;
  b.jaw.rotation.x=.024+.039*feed*(1+Math.sin(t*9.58))+.081*charge;
  b.tail.rotation.x=.108+.162*Math.sin(t*3.61);
  b.tail.rotation.z=.179*Math.sin(t*4.39)+.325*move;
  b.bristles.rotation.x=.184*charge+.052*move+.061*Math.sin(t*1.9);
  const rush=action==='warn'||action==='charge';
  if(rush)threat(actor,action,sat(state.phase??0),gait);
  if(action==='retreat'){
    b.tail.rotation.x=-1.201+.193*Math.sin(gait*TAU);
    b.head.rotation.y=.247*Math.sin(t*3.683);
    b.neck.rotation.x-=.071;
  }
  doze(actor,t,rest,action==='wallow'?1:0);
  const blink=Math.max(0,Math.cos(t*1.793))**229;
  b.eyes.scale.y=lerp(1,.063,Math.max(rush?0:blink,rest));
  for(const s of [-1,1]) {
    const twitch=Math.max(0,Math.cos(t*1.62+s))**14;
    b['ear'+s].rotation.set(-.084+.238*twitch-.512*charge-(rush?.616:0)-.224*rest,
      .107*Math.sin(t*2.89+s),s*(.051+.167*twitch+.317*rest+(rush?.332:0)));
  }
}
