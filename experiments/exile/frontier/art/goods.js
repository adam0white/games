import { BUILDINGS, ground } from '../valley.js';
import { rootingSpot } from '../boar-sites.js';
import { TAU, tint, sat } from './forms.js';
import { brass, cord, linen, steel } from './cloth.js';
import { badge } from './gear.js';
import { cloth } from './wind.js';
import { floodNotch } from './survey.js';
import { clatterLine } from './ward.js';
import { rowlocks } from './rowing.js';
import { barley } from './barley.js';
import { sluice, rills } from './irrigation.js';
import { oak, bark, plank, split, stone, limestone, slate, shadow, hinge, river, royal, canvas,
  sack, barrel, lamp, fence } from './joinery.js';

export function chest(g,o) {
  g.box(bark,0,.248,0,1.075,.474,.645);
  for (const s of [-1,1]) {
    for(let k=0;k<3;k++)g.box(tint(plank, .81+.127*k),0,.094+k*.145,s*.317,1.074,.133,.046);
    g.box(oak,0,.102,s*.326,1.089,.091,.055);
    g.box(hinge,s*.412,.257,0,.096,.487,.698);
    g.box(hinge,s*.54,.267,0,.023,.064,.178);
    g.box(brass,s*.54,.221,0,.042,.057,.081);
    for (const z of [-.351,.351]) for(const y of [.075,.233,.431])g.oval(brass,s*.411,y,z,.013,.013,.009,5,3);
  }
  g.box(hinge,0,.377,.346,.183,.184,.027);
  g.box(brass,0,.377,.363,.133,.143,.022);
  g.oval(shadow,0,.389,.38,.021,.024,.013,6,4);
  g.face(shadow,[[-.023,.329,.381],[.023,.329,.381],[0,.395,.381]]);
  const start=g.xyz.length;
  for(let k=0;k<8;k++) {
    const point=(x,i,f=0)=>[x,.471+(.202+f)*Math.sin(i*Math.PI/8),(.316+f)*Math.cos(i*Math.PI/8)];
    g.face(tint(plank,.89+.13*(k%2)),[point(-.528,k),point(.528,k),point(.528,k+1),point(-.528,k+1)]);
    for(const s of [-1,1]) {
      g.face(oak,[[s*.528,.469,0],point(s*.528,k),point(s*.528,k+1)]);
      g.face(hinge,[point(s*.363,k,.027),point(s*.461,k,.027),point(s*.461,k+1,.027),point(s*.363,k+1,.027)]);
      if(k%2===0) {
        const [x,y,z]=point(s*.411,k,.032);
        g.oval(brass,x,y,z,.013,.012,.013,5,3);
      }
    }
  }
  if(o.open) {
    for(let i=start;i<g.xyz.length;i+=3) {
      const y=g.xyz[i+1]-.474, z=g.xyz[i+2]+.321;
      g.xyz[i+1]=.474-.19*y+.982*z;
      g.xyz[i+2]=-.321-.982*y-.19*z;
    }
    g.box(shadow,0,.492,0,.938,.02,.532);
    for(let k=0;k<7;k++) {
      const x=(k-3)*.11,z=k%2?.114:-.043,y=.529+.049*Math.cos(k*3);
      g.loft(brass,[[.492,.079,.079,x,z],[Math.max(.507,y),.079,.079,x,z]],8);
    }
  }
}

export function sign(g,o={}) {
  g.beam(bark,[0,-.432,0],[0,1.948,0],.151,.148);
  g.beam(split,[0,1.94,0],[-.031,2.025,.013],.151,.148,0,.16);
  g.beam(cord,[0,1.812,0],[0,1.906,0],.198,.211,7);
  if(o.site==='falls')floodNotch(g);
  for(const s of [-1,1]) {
    const y=1.424+s*.167;
    g.box(plank,0,y,.087,.988,.241,.084);
    for(const z of [.045,.129])g.face(plank,[[s*.488,y-.12,z],[s*.628,y,z],[s*.488,y+.12,z]]);
    g.face(split,[[s*.488,y+.12,.045],[s*.628,y,.045],[s*.628,y,.129],[s*.488,y+.12,.129]]);
    g.oval(hinge,0,y,.134,.031,.029,.013,5,3);
    g.beam(linen,[s*.121,y,.141],[s*.488,y,.141],.031,.012);
    g.face(linen,[[s*.381,y-.068,.147],[s*.529,y,.147],[s*.381,y+.068,.147]]);
    if(s===1) {
      for(const k of [-1,1])g.box(bark,-.288+k*.115,y-.009,.141,.089,.132,.015);
      g.box(bark,-.288,y-.024,.141,.201,.067,.015);
    } else {
      for(let k=0;k<4;k++){
        const a=k*TAU/4+.489;
        g.beam(linen,[.241,y,.142],[.241+.127*Math.cos(a),y+.107*Math.sin(a),.142],.041,.014);
      }
    }
  }
}

export function banner(g,o) {
  const c=o.color??river;
  g.beam(oak,[0,-.403,0],[0,3.003,0],.105,.089,7,.857);
  g.beam(brass,[0,2.945,0],[0,3.016,0],.157,.157,8);
  g.beam(brass,[0,3.001,0],[0,3.225,0],.166,.166,6,.051);
  g.beam(bark,[-.501,2.815,0],[.501,2.815,0],.076,.079,6);
  for(const s of [-1,1]) {
    g.oval(brass,s*.488,2.815,0,.062,.064,.066,6,4);
    g.beam(cord,[0,3.016,0],[s*.398,2.836,0],.013,.015,5);
  }
  const first=g.xyz.length;
  for(const s of [-1,1]){
    g.face(c,[[0,1.438,.141],[s*.389,1.166,.158],[s*.389,2.843,.047],[0,2.843,.093]]);
    g.face(brass,[[0,1.496,.148],[s*.389,1.218,.163],[s*.389,1.282,.161],[0,1.553,.146]]);
    g.beam(brass,[s*.389,1.166,.164],[s*.389,2.819,.051],.028,.028,5);
  }
  badge(g,linen,(u,v)=>[u*.333,2.156+v*.39,.14-.021*Math.abs(u)]);
  cloth(g,first,0,2.843,1.677,'standard');
  for(const s of [-1,1])g.beam(bark,[0,.811,0],[s*.242,-.093,0],.085);
}

export function boat(g,o) {
  const color=o.color??river;
  const hull=[[-2.831,.102,.94],[-2.536,.481,.721],[-1.75,.867,.532],[-.729,1.042,.473],
    [.761,1.013,.469],[1.639,.812,.542],[2.486,.366,.793],[2.899,.027,1.012]];
  const edges=[[-.384,.424],[-.133,.745],[.177,.914],[.386,.987],[.502,1.012]];
  // A fitted sole above the highest crest even with a loaded skiff heeled
  // over. Each plank follows the changing beam at its own height.
  const sole=.091;
  const beam=(w,h)=>w*(.745+.169*(sole*.502/h+.133)/.31);
  for (let i=0;i<hull.length-1;i++) {
    const [z,w,h]=hull[i], [z2,w2,h2]=hull[i+1];
    g.face(bark,[[-w*.424,-.385,z],[w*.424,-.385,z],[w2*.424,-.385,z2],[-w2*.424,-.385,z2]]);
    const a=beam(w,h),b=beam(w2,h2);
    g.face(bark,[[-a,sole,z],[a,sole,z],[b,sole,z2],[-b,sole,z2]]);
    for(let k=0;k<7;k++){
      const l=2*k/7-.989,r=2*(k+1)/7-1.011;
      g.face(tint(oak,.864+.121*(k%3)),[[a*l,sole+.009,z],[a*r,sole+.009,z],
        [b*r,sole+.009,z2],[b*l,sole+.009,z2]]);
    }
    for(const s of [-1,1]) {
      const corner=(k,sw,sy,sz,widen=0)=>[s*(sw*edges[k][1]+widen),edges[k][0]*sy/.502,sz];
      for(let k=0;k<4;k++) {
        const a=corner(k,w,h,z),b=corner(k,w2,h2,z2),d=corner(k+1,w2,h2,z2),e=corner(k+1,w,h,z);
        g.face([bark,oak,plank,color][k],[a,b,d,e]);
        g.beam(k===3?split:oak,e,d,.043,.051);
      }
      g.beam(bark,[s*w,h,z],[s*w2,h2,z2],.077,.109);
      if(i>0)g.beam(oak,[s*w*.411,-.296,z],[s*w-.041*s,h-.04,z],.075,.064);
    }
  }
  for(const [z,w,h] of [hull[0],hull.at(-1)]) {
    for(let k=1;k<edges.length;k++){
      const ring=(j,s)=>[s*w*edges[j][1],h*edges[j][0]/.502,z];
      g.face(k===4?color:oak,[ring(k-1,-1),ring(k-1,1),ring(k,1),ring(k,-1)]);
    }
    g.beam(bark,[-w,h,z],[w,h,z],.083,.11);
  }
  for(let i=-2;i<=2;i++) {
    const z=i*.73,width=i===0?1.925:Math.abs(i)===1?1.834:1.491;
    g.box(plank,0,.277,z,width,.087,.321);
    for(const s of [-1,1])g.box(bark,s*width*.365,.062,z,.094,.495,.317);
  }
  for(const s of [-1,1]) {
    if(o.row){rowlocks(g,s);continue;}
    g.beam(bark,[s*.646,.587,-1.914],[s*.511,.569,1.441],.057,.061,7);
    g.beam(plank,[s*.512,.569,1.341],[s*.460,.555,2.151],.061,.102,7,1.831);
    g.beam(cord,[s*.637,.585,-1.686],[s*.625,.584,-1.428],.068,.069,7);
  }
  g.beam(bark,[0,.422,-2.484],[0,1.956,-2.484],.081,.081,7);
  g.beam(oak,[0,1.885,-2.484],[.423,1.885,-2.484],.082,.077);
  lamp(g,.315,1.891,-2.46,.772);
  if(o.cargo!==false)sack(g,-.083,.308,-1.342,.856);
}

export function levee(g,o,r,part) {
  const w=Math.max(2,o.length||8);
  const n=Math.round(w/.524);
  const channel=o.site==='mill'&&o.power?.rank>0;
  for(const s of [-1,1]) {
    for(let i=0;i<=n;i++) {
      const x=i*w/n-w*.5;
      if(channel&&Math.abs(x)<.665)continue;
      g.beam(oak,[x,-1.442,s*.801],[x+.02,1.196+.179*r(),s*.604],.124,.151,6);
      if(!i||channel&&Math.abs(x-w/n)<.665)continue;
      for(const y of [.213,.557,.896])g.beam(plank,[x-w/n,y,.786*s-.122*s*y],[x,y,.786*s-.122*s*y],.206,.111);
    }
  }
  if(channel)for(const s of [-1,1])g.box(0x706048,(w*.25+.318)*s,-.254,0,w*.5-.623,2.454,1.284);
  else g.box(0x706048,0,.035,0,w,1.876,1.284);
  for(let k=0;k<n*2;k++){
    const x=(k%n+.5)*w/n-w/2, z=(k<n?.319:-.319);
    if(channel&&Math.abs(x)<.853)continue;
    g.oval(tint(stone,.75+r()*.482),x,.936,z,.302,.204,.369,7,4,r());
  }
  for(const x of [-.29,.29])g.beam(cord,[x*w,1.114,-.687],[x*w,1.138,.688],.057,.063,6);
  if(channel)return sluice(g,o,part);
}

function bucket(g,x,y,z) {
  g.loft(plank,[[y,.15,.15,x,z],[y+.361,.198,.198,x,z],[y+.355,.174,.174,x,z],[y+.189,.141,.141,x,z]],9,null,false);
  for(const dy of [.037,.282]) {
    const radius=.165+dy*.136;
    g.loft(hinge,[[y+dy,radius,radius,x,z],[y+dy+.043,radius+.008,radius+.008,x,z]],9,null,false);
  }
  g.oval(0x365f60,x,y+.212,z,.156,.023,.156,8,4);
  for(const s of [-1,1])g.beam(hinge,[x+s*.204,y+.309,z],[x,y+.583,z],.027,.027,6);
}

export function well(g,o,r) {
  const n=11;
  const point=(a,t,y)=>[Math.sin(a)*t,y,Math.cos(a)*t];
  for(let i=0;i<3;i++)for(let k=0;k<n;k++) {
    const a=(k+i*.5)*TAU/n+.008, b=a+TAU/n-.016, c=tint(i===2?limestone:stone,.87+r()*.326);
    const top=.29+i*.282, bottom=i===0?-.589:top-.273;
    const outer=i===2?.99:.937;
    g.face(c,[point(a,outer,bottom),point(b,outer,bottom),point(b,outer,top),point(a,outer,top)]);
    g.face(tint(c,.537),[point(a,.627,bottom),point(b,.627,bottom),point(b,.627,top),point(a,.627,top)]);
    g.face(c,[point(a,outer,top),point(b,outer,top),point(b,.627,top),point(a,.627,top)]);
  }
  g.oval(0x31545a,0,.271,0,.636,.01,.636,11,3);
  for(const s of [-1,1]) {
    g.box(oak,s*.812,1.762,0,.19,1.893,.171);
    g.beam(oak,[s*.815,2.184,0],[0,3.277,0],.142,.147);
    for (const z of [-.833,.833])g.beam(bark,[s*1.064,2.522,z],[0,3.312,z],.138,.14);
    g.face(o.roof??slate,[[s*1.09,2.583,-.91],[s*1.09,2.584,.905],[0,3.374,.905],[0,3.374,-.91]]);
    g.box(bark,s*1.058,2.529,0,.117,.118,1.882);
    for(let i=1;i<4;i++)g.box(tint(slate,.73),s*1.09*i/4,3.374-.788*i/4,0,.051,.048,1.872);
  }
  g.beam(oak,[-.946,2.081,0],[1.006,2.081,0],.158,.152,8);
  g.beam(hinge,[1.02,2.081,0],[1.02,1.783,.235],.078,.073);
  g.beam(plank,[.99,1.783,.235],[1.242,1.783,.235],.075,.071,7);
  for(let i=-3;i<=3;i++)g.beam(cord,[i*.048-.021,2.081,0],[i*.048+.021,2.081,0],.249,.245,10);
  g.beam(cord,[0,2.07,.128],[0,1.527,.128],.032,.032,6);
  bucket(g,0,.946,.131);
}

function basket(g,x,y,z,c,r) {
  g.loft(0xb17b49,[[y,.228,.217,x,z,.71],[y+.161,.278,.267,x,z],[y+.227,.292,.285,x,z]],9);
  g.loft(0x8a5934,[[y+.177,.297,.281,x,z],[y+.210,.302,.288,x,z]],9,null,false);
  for(let k=0;k<12;k++) {
    const a=k*TAU/8, d=k<8?.182:.078;
    g.oval(tint(c,.876+.298*r()),x+d*Math.sin(a),y+.248+(k>=8?.063:0),z+d*Math.cos(a),.074,.079,.078,6,4);
  }
}

export function market(g,o,r) {
  const c=o.color??royal;
  for(const x of [-1.689,1.689])for(const z of [-1.018,.981]) {
    const h=z<0?2.896:2.417;
    g.box(oak,x,h*.5-.147,z,.122,h+.294,.125);
    g.beam(cord,[x,h-.273,z],[x,h-.137,z],.185,.181,7);
    g.beam(bark,[x,h-.606,z],[x*.662,h-.141,z],.091);
  }
  g.box(oak,0,2.793,-1.011,3.81,.112,.122);
  g.box(oak,0,2.298,1.016,3.822,.132,.118);
  g.box(plank,0,.411,.542,3.334,.850,.952);
  g.box(bark,0,.816,.531,3.558,.103,1.133);
  for(let i=-4;i<=4;i++) {
    const swatch=i%2===0?c:canvas, x=i*.424;
    const at=(s,y,z,v=1)=>[x+s*.212,y,z,v];
    const edge=[[-1.267,2.736],[-.966,2.92],[.168,2.555],[1.059,2.439],[1.313,2.327]];
    for(let k=1;k<edge.length;k++) {
      const [a,h]=edge[k-1], [b,t]=edge[k];
      g.face(swatch,[at(-1,h,a,.901),at(1,h,a,.96),at(1,t,b),at(-1,t,b,.91)]);
    }
    g.face(swatch,[at(-1,2.327,1.313),at(1,2.327,1.313),at(1,2.116,1.326),at(0,2.031,1.334),at(-1,2.116,1.326)]);
    g.box(tint(plank,i%2?.92:1.097),i*.366,.412,1.024,.346,.76,.039);
  }
  for(const dy of [.164,.704])g.box(oak,0,dy,1.055,3.371,.092,.084);
  for(let j=0;j<4;j++)basket(g,-1.238+j*.611,.867,.788,[0xc9442b,0xe9ad38,0x92a13a,0x754457][j],r);
  sack(g,1.221,.865,.519,.823,0xb68d53,true);
  barrel(g,-1.228,0,-.591,.86);
  sack(g,-.643,.003,-.558,.845);
  lamp(g,1.362,2.675,-.729,.83);
}

export function fold(g,{plot}={}) {
  // The hill cart passes a narrow holding pen in new valleys. Cut shorter
  // rails, keeping the posts, gate opening and high-water signal readable.
  const narrow=plot?.width===4;
  const end=narrow?1.832:3.359,front=narrow?.53:2.306;
  const side=narrow?1.048:4.598,rail=narrow?1.09:2.406;
  for(const s of [-1,1]) {
    g.place(s*end,0,0,s*Math.PI/2,()=>fence(g,side));
    g.place(s*(narrow?1.279:2.131),0,front,0,()=>fence(g,rail));
  }
  g.place(0,0,narrow?-.524:-2.302,0,()=>fence(g,narrow?3.664:6.722));
  const trough=()=>{
    g.box(oak,-1.229,.31,-1.773,1.879,.414,.606);
    g.box(0x40636a,-1.229,.515,-1.773,1.692,.028,.503);
    for(const x of [-1.996,-.458])g.box(bark,x,.206,-1.773,.157,.628,.682);
  };
  if(narrow)g.place(-.263,0,1.103,0,trough,.642,1,.735);
  else trough();
  // Three pennants on the fold mean high water in the valley.
  const pole=()=>{
    g.beam(oak,[-2.981,.326,2.311],[-2.981,2.713,2.311],.074,.074,7);
    g.oval(brass,-2.98,2.729,2.311,.071,.097,.068,7,3);
    for(let k=0;k<3;k++){
      const y=2.659-k*.351;
      g.face([royal,canvas,river][k],[[-2.981,y,2.311],[-2.691,y-.038,2.392],[-2.121,y-.286,2.326],[-2.676,y-.267,2.392],[-2.981,y-.227,2.311]]);
    }
  };
  if(narrow)g.place(1.498,0,-1.778,0,pole);
  else pole();
}

// Barley climbs out of the level ground around the mill. Survey the soil
// along each furrow, then move the plant as a whole to keep its stem upright.
const flat=()=>0;
function plotHeight(b,seed){
  if(!b||!Number.isInteger(seed))return flat;
  const c=Math.cos(b.angle),s=Math.sin(b.angle),base=ground(b.x,b.z,seed);
  return (x,z)=>ground(b.x+c*x+s*z,b.z+c*z-s*x,seed)-base;
}

function furrow(g,z,tended,height){
  const soil=tended?0x513222:0x6d4932;
  if(height===flat){
    g.box(soil,0,-.071,z,5.957,.181,.428);
    if(tended)g.box(0x396263,0,.019,z+.222,5.914,.013,.057);
    return;
  }
  let top,bottom;
  for(let i=0;i<=12;i++){
    const x=(i/12-.5)*5.957;
    const a=[x,height(x,z-.214)+.034,z-.214];
    const b=[x,height(x,z+.214)+.034,z+.214];
    const c=[a[0],a[1]-.157,a[2],.57],d=[b[0],b[1]-.157,b[2],.57];
    if(i){
      g.face(soil,[top[0],top[1],b,a]);
      g.face(soil,[top[1],bottom[1],d,b]);
      g.face(soil,[bottom[0],top[0],a,c]);
      if(tended)g.face(0x396263,[top[1],b,[x,b[1]-.014,b[2]+.057],[top[1][0],top[1][1]-.014,b[2]+.057]]);
    }
    if(i===0||i===12)g.face(soil,[a,b,d,c]);
    top=[a,b];bottom=[c,d];
  }
}

// A painted ear on both faces of the marker. Clear the irrigation
// channel and the two stakes that carry the bells along the west edge.
function fieldSign(g,height){
  g.place(-.78,height(-.78,2.51),2.51,-2.18,()=>{
    const straw=0xffda72;
    g.beam(bark,[0,-.17,0],[0,1.45,0],.135,.134,6,.86);
    g.box(oak,0,1.735,0,.84,1.02,.114);
    g.box(plank,0,2.246,0,.921,.081,.182);
    for(const angle of [0,Math.PI])g.place(0,1.735,0,angle,()=>{
      g.face(0x184e69,[[-.382,-.396,.059],[-.304,-.476,.059],[.304,-.476,.059],
        [.382,-.396,.059],[.382,.461,.059],[-.382,.461,.059]]);
      const z=.063;
      g.face(straw,[[-.025,-.39,z],[.026,-.39,z],[.015,.236,z],[-.014,.236,z]]);
      g.face(straw,[[0,.163,z],[-.071,.268,z],[0,.393,z],[.073,.268,z]]);
      for(const s of [-1,1]){
        for(let i=0;i<3;i++){
          const y=-.264+i*.157;
          g.face(straw,[[s*.029,y,z],[s*.198,y+.069,z],[s*.24,y+.193,z],[s*.078,y+.132,z]]);
        }
        g.box(brass,s*.32,.392,.066,.041,.041,.014);
      }
    });
  });
}

export function field(g,o,r,part) {
  const stage=o.stage??(o.ripe===false?'green':'ripe');
  const ready=stage==='ripe',tended=stage==='tended',rank=o.rank??1;
  const hue=ready?0xcd9b41:0x789742;
  const plot=o.plot??BUILDINGS.find(b=>b.kind==='field'&&
    (b.id===o.seed||b.build==='field'&&(o.site==='camp'||!o.site)));
  const root=o.rooted&&stage!=='bare'&&plot&&rootingSpot(plot);
  const surface=plotHeight(plot,o.terrainSeed);
  const irrigated=o.site==='mill'&&o.power?.rank>0;
  if(o.site==='camp')fieldSign(g,surface);
  if(o.warded)clatterLine(g,o.site==='mill'?1:-1,surface);
  if(rank>=2&&!irrigated){
    for(const x of [-2.932,-2.738])g.box(plank,x,.117,0,.069,.242,4.903);
    g.box(0x40636a,-2.837,.146,0,.144,.037,4.811);
    for(let k=-2;k<=2;k++)g.box(bark,-2.838,.213,k*1.131,.314,.073,.107);
  }
  if(rank>=3)for(const s of [-1,1]) {
    g.beam(oak,[2.792,.006,s*2.341],[2.788,1.141,s*2.339],.049,.048,6);
    g.face(royal,[[2.788,1.128,s*2.339],[2.361,1.033,s*2.193],[2.783,.811,s*2.341]]);
    g.oval(steel,2.781,.743,s*2.338,.053,.082,.056,6,4);
  }
  for(let j=0;j<10;j++) {
    const z=(j-4.5)*.478;
    furrow(g,z,tended&&!irrigated,surface);
    if(stage==='bare'){
      for(let k=0;k<8;k++){
        const x=-2.486+k*.716;
        g.box(tint(0x8e593b,.8+.31*r()),x,.036+surface(x,z),z,.338+r()*.311,.086,.155+r()*.13);
      }
      continue;
    }
    for(let k=0;k<21;k++) {
      if(k===0&&(rank>=2||irrigated))continue;
      const x=(k-10)*.276+(r()-.5)*.162, v=z+(r()-.5)*.285;
      const height=(ready?.759:tended?.471:.163)+r()*(ready?.226:.141), t=x+.08*r();
      const first=g.xyz.length;
      const leaf=tint(ready ? 0x98893b : 0x73913a,.732+.511*r());
      g.face(leaf,[[x-.033,0,v,.531],[x+.034,0,v,.672],[t,height,v+.073]]);
      g.face(leaf,[[x,0,v-.038,.541],[x,0,v+.038,.658],[t,height,v+.063]]);
      g.detail(()=>{
        for(const s of [-1,1]) {
          g.face(leaf,[[x,0,v,.677],[x+s*.069,height*.523,v+s*.069],[x+s*.201,height*.726,v+s*.109],[x+s*.116,height*.441,v+s*.068]]);
        }
      });
      if(ready){
        const grain=tint(hue,.753+.606*r());
        barley(g,t,height-.174,v+.063,1.759+.57*Math.cos(k+j),grain,true);
      }
      if(root){
        // The sow enters from the outer short edge. Bend real stalks out of
        // her furrow. Leave the rest exactly as the grower last saw them.
        const side=Math.sign(root.x),d=Math.max(0,(root.x-x)*side);
        const centre=root.z+.155*Math.sin(x*3.217);
        const bend=sat(2.8*(1.307-Math.hypot(d*.71,v-centre)));
        const tilt=bend*(1.358+.141*Math.cos(x*13.13+v*9.54));
        const forward=Math.cos(tilt),fall=Math.sin(tilt);
        for(let i=first;i<g.xyz.length;i+=3){
          const h=g.xyz[i+1];
          g.xyz[i]-=side*.39*fall*h;
          g.xyz[i+1]=h*forward+.029*bend;
          g.xyz[i+2]+=Math.sign(v-centre)*.92*fall*h;
        }
      }
      const h=surface(x,v);
      if(h)for(let i=first+1;i<g.xyz.length;i+=3)g.xyz[i]+=h;
    }
  }
  if(root)for(let i=0;i<33;i++){
    const x=root.x+Math.sign(root.x)*(r()*2.39-1.13),v=root.z+(r()-.5)*1.34;
    const size=.041+r()*.126,h=surface(x,v);
    g.oval(tint(0x52311c,.592+r()*.918),x,h+.024,v,size*1.531,size*.71,size,5,3);
    if(i%3===1)g.beam(0xcfaf73,[x,h+.063,v],[x+.107,h+size+.091,v+.122],.023,.017,4,.17);
  }
  if(irrigated)return rills(g,o,part,surface);
}
