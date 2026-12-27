// Higher ranks add the actual equipment a settlement has learned to make.
// Every attachment uses the existing floor plan and shares its parent's mesh.
import { TAU, tint } from './forms.js';
import { brass, cord, iron, steel } from './cloth.js';
import { oak,bark,plank,hinge,copper,clay,slate,river,royal,canvas,stone,limestone,
  lamp,sack,hanging } from './joinery.js';

function veranda(g,x,width,col,awning=false) {
  g.place(x,0,0,0,()=>{
    for(const s of [-1,1]) {
      const u=s*(width*.5-.102);
      g.box(oak,u,1.161,.566,.121,2.53,.133);
      g.beam(bark,[u,1.879,.581],[u*.673,2.365,.581],.099,.106);
      g.beam(plank,[u,2.298,.666],[u,2.688,.029],.122,.124);
      g.box(stone,u,.163,.551,.284,.368,.283);
    }
    g.box(oak,0,2.279,.586,width+.198,.141,.151);
    for(let k=0;k<7;k++) {
      const x0=(k-3.5)*(width+.318)/7, x1=x0+(width+.318)/7;
      const shade=awning&&k%2?canvas:tint(col,k%2?.85:1.09);
      g.face(shade,[[x0,2.741,.071],[x1,2.741,.071],[x1,2.348,.718],[x0,2.348,.718]]);
      if(awning)g.face(shade,[[x0,2.348,.718],[x1,2.348,.718],[x1,2.144,.728],[(x1+x0)/2,2.091,.726],[x0,2.144,.728]]);
    }
  });
}

function hall(g,rank) {
  veranda(g,0,2.21,slate);
  for(const s of [-1,1])lamp(g,s*.963,2.218,.793,.731);
  if(rank<3)return;
  g.box(oak,0,2.778,.335,4.11,.121,.633);
  for(let i=-4;i<=4;i++){
    g.box(bark,i*.491,3.074,.639,.089,.711,.091);
    g.oval(brass,i*.491,3.457,.639,.062,.083,.059,6,3);
    if(Math.abs(i)>=3)g.beam(oak,[i*.491,2.138,.078],[i*.491,2.731,.566],.113,.145);
  }
  g.box(plank,0,3.37,.659,4.124,.093,.116);
  for(const s of [-1,1])hanging(g,river,.738,.948,s*1.357,3.393,.741);
}

function seedLoft(g,rank,r) {
  // Raised seed bins and, after the hoist is learned, a working-height tackle.
  for(const x of [.683,1.479]){
    g.box(bark,x,.349,.236,.687,.537,.513);
    g.box(oak,x,.632,.241,.742,.107,.569);
    g.box(hinge,x,.271,.513,.661,.077,.047);
    sack(g,x,.683,.198,.878+r()*.102,0xb6966c,false,royal);
  }
  if(rank<3)return;
  g.box(oak,.738,3.631,.372,.179,.219,1.056);
  g.beam(bark,[.738,2.984,.026],[.738,3.568,.718],.136,.147);
  g.beam(brass,[.613,3.58,.866],[.872,3.58,.866],.198,.201,8);
  for(const z of [.781,.946])g.beam(cord,[.735,3.559,z],[.735,2.53,.855],.039,.039,6);
  g.beam(hinge,[.729,2.586,.857],[.726,2.384,.857],.073,.071,7);
  sack(g,.731,1.853,.846,.756,0xc6a175,false,royal);
  for(const s of [-1,1])g.beam(cord,[.735,2.493,.847],[.737+s*.208,2.061,.838],.027,.024,5);
}

function herbalist(g,rank,r) {
  for(const x of [.774,1.423,2.072]){
    g.box(bark,x,.416,.381,.094,.943,.084);
    g.beam(bark,[x,.524,.384],[x,.857,.093],.079);
  }
  g.box(plank,1.424,.873,.272,1.581,.107,.484);
  const jars=[0x89543d,copper,clay,0x506a67,0x754139,0x8c663f];
  for(let k=0;k<6;k++) {
    const x=.837+k*.235, y=1.061+.139*r(),z=.316;
    g.loft(jars[k],[[.922,.071,.068,x,z],[.967,.096,.091,x,z],[y-.057,.079,.075,x,z],
      [y,.041,.062,x,z],[y+.047,.046,.063,x,z]],7);
    if(k%2)g.beam(cord,[x,y+.046,z],[x,y+.079,z],.079,.093,7);
    else for(const s of [-1,1])for(const f of [-1,1]){
      const c=tint(0x72954d,.637+.449*r());
      g.face(c,[[x,y,z],[x+.071*s,y+.224,z+.057*f],[x+.124*s,y+.239,z+.163*f],
        [x+.107*s,y+.156,z+.112*f]]);
    }
  }
  if(rank<3)return;
  veranda(g,-.736,2.257,copper,true);
  lamp(g,-1.764,2.111,.741,.872);
}

function coals(g,r,x,y,z,scale) {
  g.place(x,y,z,0,()=>{
    g.loft(hinge,[[0,.226,.218],[.151,.268,.256],[.214,.326,.293]],9);
    for(let k=0;k<11;k++){
      const a=k*TAU/11,u=.225*Math.sin(a),v=.202*Math.cos(a);
      g.oval(k%3===0?0xffae3b:0xbb451f,u,.221,v,.082,.057+r()*.041,.094,5,3);
    }
    g.oval(0xffcb39,0,.249,0,.165,.092,.178,7,4);
  },scale,scale,scale);
}

function bloomery(g,rank,r) {
  g.box(stone,1.73,.266,.233,.507,.561,.431);
  coals(g,r,1.728,.541,.234,.945);
  if(rank<2)return;
  g.place(2.135,0,-2.835,Math.PI/2,()=>{
    g.box(0x78665a,0,.554,.283,1.541,1.173,.667);
    g.box(bark,0,1.353,.489,1.122,1.017,.135);
    for(const s of [-1,1]){
      g.box(stone,.601*s,1.349,.357,.213,.984,.467);
      g.box(limestone,.611*s,.987,.367,.301,.168,.545);
    }
    g.loft(0x644e44,[[1.681,.974,.442,0,.303],[1.872,.954,.438,0,.309],
      [2.647,.333,.236,0,.314],[3.071,.303,.198,0,.301]],8);
    coals(g,r,0,1.049,.511,1.108);
    if(rank===3)for(let i=0;i<4;i++){
      const x=.704+i*.242;
      g.beam(oak,[x,.461,.219],[x+.018,1.432,.276],.047,.044,7);
      g.beam(i%2?steel:iron,[x-.094,1.381,.281],[x+.11,1.391,.278],.137,.118);
    }
    if(rank===3){
      g.box(plank,1.174,.932,.312,.938,.112,.132);
      g.box(bark,1.174,.531,.319,.941,.102,.146);
    }
  });
}

function watch(g,rank) {
  if(rank<2)return;
  for(let i=0;i<10;i++){
    const a=i*TAU/10,b=(i+1)*TAU/10;
    const edge=(u,h,r)=>[r*Math.sin(u),h,r*Math.cos(u)];
    g.face(plank,[edge(a,4.69,1.423),edge(a,4.69,1.914),edge(b,4.69,1.914),edge(b,4.69,1.423)]);
    g.beam(bark,edge(a,4.61,1.915),edge(b,4.61,1.915),.168,.191);
    g.beam(oak,edge(a,3.996,1.486),edge(a,4.612,1.889),.155,.148);
    if(i>0&&i<9){
      g.beam(oak,edge(a,4.59,1.833),edge(a,5.422,1.833),.107,.091);
      g.beam(oak,edge(a,5.371,1.839),edge(b,5.371,1.839),.124,.106);
    }
  }
  if(rank<3)return;
  g.box(bark,0,5.074,1.742,.239,.808,.202);
  g.beam(oak,[0,5.438,1.381],[0,5.581,2.109],.157,.139);
  g.beam(iron,[0,5.632,1.456],[0,5.763,2.229],.044,.042,6);
  g.beam(steel,[0,5.761,2.183],[0,5.796,2.367],.134,.133,5,.051);
  for(const s of [-1,1]){
    g.beam(plank,[0,5.536,1.88],[s*.552,5.536,1.827],.124,.167);
    g.beam(steel,[s*.55,5.536,1.822],[s*.862,5.521,1.619],.114,.124,6,.574);
    g.beam(cord,[s*.86,5.519,1.617],[0,5.581,1.429],.022,.022,5);
    hanging(g,royal,.637,1.247,s*.61,4.681,1.916);
  }
}

function dike(g,rank,length,channel) {
  if(rank<2)return;
  for(const s of [-1,1]){
    for(const h of [.331,.817]){
      if(channel)for(const side of [-1,1]){
        g.box(bark,side*(length*.25+.397),h,s*(.916-h*.133),length*.5-.711,.142,.117);
      }else g.box(bark,0,h,s*(.916-h*.133),length+.091,.142,.117);
    }
    for(let k=-3;k<=3;k++){
      if(channel&&k===0)continue;
      const x=k*length/7;
      g.beam(oak,[x-.261,-.073,s*.984],[x+.313,1.188,s*.717],.122,.162);
    }
  }
  if(rank<3||channel)return;
  for(const x of [-.511,.511])g.box(hinge,x,.663,.931,.136,1.49,.117);
  g.box(plank,0,.722,.906,.932,1.354,.146);
  for(let k=0;k<4;k++)g.box(hinge,0,.134+.342*k,.982,.984,.061,.071);
  for(let k=0;k<10;k++) {
    const at=i=>[.323*Math.sin(i*TAU/10),.693+.323*Math.cos(i*TAU/10),1.094];
    g.beam(iron,at(k),at(k+1),.072,.069,6);
    if(k%2)g.beam(brass,[0,.693,1.096],at(k),.049,.041,6);
  }
  g.beam(hinge,[0,.69,.979],[0,.69,1.183],.151,.159,8);
}

export function improvements(g,kind,o,r) {
  const rank=o.rank??1;
  if(kind==='forge')g.place(0,0,2.179,0,()=>bloomery(g,rank,r));
  if(rank<2)return;
  if(kind==='house')g.place(0,0,2.179,0,()=>hall(g,rank));
  if(kind==='clinic')g.place(0,0,2.179,0,()=>herbalist(g,rank,r));
  if(kind==='granary')g.place(0,0,2.179,0,()=>seedLoft(g,rank,r));
  if(kind==='tower')watch(g,rank);
  if(kind==='levee')dike(g,rank,o.length||8,o.site==='mill'&&o.power?.rank>0);
}
