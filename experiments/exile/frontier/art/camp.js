import { Form, TAU, tint, glow } from './forms.js';
import { WEST_TENT } from '../valley.js';
import { pierRows } from './channel.js';
import { brass, cord, dark, leather, linen } from './cloth.js';
import { badge } from './gear.js';
import { salvage, sealedCase, wetCap } from './evidence.js';
import { oak,bark,plank,split,stone,hinge,river,royal,canvas,sack,wheel,lamp } from './joinery.js';

export function sacks(g,o) {
  if(o.site==='camp'&&(o.opening==='case'||o.opening==='cart')){
    g.box(0x877156,-.091,.045,0,1.422,.083,.914);
    g.beam(oak,[-.688,.173,.176],[.623,.181,.178],.167,.159,7);
    g.beam(bark,[-.546,.161,-.12],[.718,.181,-.133],.146,.172,7);
    for(const x of [-.424,.403])g.beam(cord,[x,.166,-.253],[x,.209,.291],.059,.045,7);
    wetCap(g,-.241,.226,.133);
    return;
  }
  const thread=o.site==='mill'?royal:cord;
  sack(g,-.476,.001,-.238,1.22,0xb9915d,false,thread);
  sack(g,.375,.001,-.115,1.12,0xb9915d,false,thread);
  sack(g,-.041,.002,.247,.91,0xcdaf78,true);
}

export function cart(g,o,r) {
  const camp=o.site==='camp',lost=camp&&(o.opening==='grain'||o.opening==='case');
  if(lost)return salvage(g,o.opening==='grain',r);
  const freight=o.freight&&!camp;
  const broken=camp&&!o.opening,side=o.color??river;
  for(const z of [-1.288,.232]) {
    g.box(oak,0,.501,z,1.944,.152,.159);
    if(!freight)for(const s of [-1,1])wheel(g,s*.875,.505,z,.51,broken&&z>0&&s<0);
  }
  for(const s of [-1,1]) {
    g.beam(oak,[s*.506,.605,-1.785],[s*.423,.601,.914],.121,.157);
    if(!freight){
      g.beam(plank,[s*.441,.602,.781],[s*.312,.222,1.929],.109,.118,0,.71);
      g.beam(hinge,[s*.327,.266,1.80],[s*.309,.211,1.951],.093,.098);
      g.beam(cord,[s*.415,.545,.985],[s*.439,.622,.835],.152,.158,7);
    }
    for(let i=0;i<4;i++) {
      if(broken&&s<0&&i===3){
        g.beam(side,[-.781,1.321,-1.77],[-.842,1.194,-.367],.148,.077);
        g.beam(split,[-.842,1.194,-.367],[-.891,1.178,-.192],.143,.072,0,.09);
        g.beam(side,[-.784,1.31,.677],[-.863,1.442,.082],.148,.073);
        continue;
      }
      g.box(i===3 ? side : tint(plank,.84+.12*i),s*(.662+i*.037),.835+i*.160,-.519,.070,.145,2.52);
    }
    for(const z of [-1.636,-.521,.622]){
      g.beam(bark,[s*.678,.692,z],[s*.838,1.475,z],.089,.115);
      g.box(hinge,s*.833,1.444,z,.098,.082,.126);
      for (const y of [.902,1.321])g.oval(brass,s*(.733+(y-.79)*.21),y,z,.015,.022,.022,6,3);
    }
  }
  for(let i=0;i<7;i++)g.box(tint(plank,i%2?1:.86),(i-3)*.189,.709,-.520,.184,.082,2.50);
  for(let i=0;i<4;i++) {
    const y=.835+i*.160;
    g.box(i===3?side:plank,0,y,-1.75,1.345+i*.066,.14,.078);
    if(i<2)g.box(plank,0,y,.700,1.345+i*.066,.14,.076);
  }
  // Folded canvas and hoops over the rear bed, leaving the sacks visible.
  const hoop=(i,z,r=1)=>[Math.sin(i*Math.PI/10)*.753*r,1.337+Math.cos(i*Math.PI/10)*.801*r,z];
  if(!o.passenger)for(let i=-5;i<5;i++) {
    for(const z of [-1.65,-.821,.242])g.beam(oak,hoop(i,z),hoop(i+1,z),.047,.047,5);
    const paint=i===2||i===-3 ? side : canvas;
    g.face(paint,[hoop(i,-1.73,1.05),hoop(i+1,-1.73,1.05),hoop(i+1,-1.278,.93),hoop(i,-1.278,.93)]);
    g.face(paint,[hoop(i,-1.278,.93),hoop(i+1,-1.278,.93),hoop(i+1,-.778,1.033),hoop(i,-.778,1.033)]);
    g.beam(side,hoop(i,-.769,1.038),hoop(i+1,-.769,1.038),.057,.057,5);
  }
  if(o.cargo!==false&&(!camp||broken)) {
    sack(g,.322,.747,-1.143,1.05);
    sack(g,-.318,.747,-1.144,1.06);
    sack(g,-.232,.747,-.512,.91,0xc09b64);
    sack(g,.356,.747,-.407,.89,0xb89669);
    if(!camp&&!freight)sack(g,.064,.747,.143,.95,0xd0a772,true);
  }
  if(broken){
    sealedCase(g,.128,1.069,.502,-.046,.877);
    wetCap(g,-.473,1.073,.566);
    for(const s of [-1,1]){
      g.beam(cord,[s*.829,1.44,.606],[s*.291,.249,1.816],.049,.048,7);
      g.beam(cord,[s*.291,.249,1.819],[0,.146,2.014],.047,.048,7);
    }
  }else if(!freight){
    g.beam(royal,[-.575,1.078,.534],[.563,1.078,.534],.216,.216,9);
    for(const s of [-1,1])g.beam(bark,[s*.316,1.078,.534],[s*.387,1.078,.534],.236,.236,9);
  }
}

// Retain the canvas while changing the patchwork, rolled bedding and fuel
// set beside it. These stay within the same footprint as the guy ropes.
function campKit(g,s,edge,accent,r) {
  const at=(t,z,off=.046)=>edge(s,t,z,off);
  // A stamped cloth cartouche, following the dip between canvas seams.
  const z=.842;
  const panel=(u,v,off)=>at(.444-.165*v,z+u*.466,off);
  for(const sign of [-1,1]){
    g.face(tint(accent,.86),[panel(0,1,.061),panel(sign,.644,.061),panel(sign,-.451,.061),panel(0,-1,.061)]);
    g.face(0xca9f56,[panel(sign,-.451,.079),panel(sign,-.333,.079),panel(0,-.877,.079),panel(0,-1,.079)]);
  }
  badge(g,linen,(u,v)=>panel(u*.812,.261+.987*v,.087));
  // Backstitch repairs on the side away from the opening.
  const patch=tint(canvas,.832+.111*r());
  g.face(patch,[at(.428,-1.394),at(.413,-.881),at(.539,-.859),at(.566,-1.368)]);
  g.detail(()=>{
    for(let k=0;k<6;k++){
      const a=-1.372+k*.079;
      g.beam(tint(bark,1.31),at(.418,a,.063),at(.437,a+.041,.063),.011);
      g.beam(tint(bark,1.31),at(.547,a,.063),at(.565,a+.041,.063),.011);
    }
    for(const z of [-1.681,-.096,1.653]){
      g.beam(leather,at(.211,z,.055),at(.273,z,.064),.066,.031);
      g.beam(cord,at(.247,z-.065,.074),at(.249,z+.065,.074),.029,.029,6);
      g.beam(leather,at(.72,z,.062),at(.825,z,.091),.059,.041);
    }
    if(s<0){
      // Two bedrolls turned clear of the damp wall.
      for(const k of [0,1]){
        const x=s*(1.744-.163*k),y=.129+.235*k;
        g.beam(k?royal:tint(canvas,.871),[x,y,-1.514],[x,y,-.322],.254,.268,9);
        for(const a of [-1.329,-.483])g.beam(leather,[x,y,a],[x,y,a+.053],.264,.276,9);
        g.beam(cord,[x,y,-.329],[x,y,-.304],.184,.187,8);
      }
    }else{
      for(let k=0;k<8;k++){
        const i=k<4?0:k<7?1:2;
        const x=s*(1.447+(k%4)*.133),y=.074+i*.128;
        const z=.32+r()*.096,sz=.911+r()*.19;
        g.beam(k%2?bark:oak,[x,y,z],[x,y,z+sz],.156,.158,7);
        g.beam(split,[x,y,z+sz],[x,y,z+sz+.013],.124,.128,7);
      }
    }
  });
}

export function tent(g,o,r) {
  const accent=o.color??river;
  // A frame, wet lower edge, reinforced seams, and split entrance.
  const ridge=2.694;
  const edge=(s,t,z,w=0)=>[s*(t*1.603-.098*Math.sin(t*Math.PI)+w),ridge-2.631*t,z,.71+.29*(1-t)];
  const cuts=[0,.10,.18,.21,.457,.69,.78,.813,.927,1];
  for (const s of [-1,1]) {
    for (let k=0;k<cuts.length-1;k++) {
      const a=cuts[k],b=cuts[k+1], cloth=k===2||k===6||k===8 ? accent : canvas;
      for(let i=0;i<4;i++) {
        const z=-1.795+i*.891;
        const drape=(t,l)=>edge(s,t,l,i%2?.018:.013);
        g.face(tint(cloth,i%2?.94:1),[drape(a,z-.008),drape(a,z+.901),drape(b,z+.901),drape(b,z-.008)]);
      }
      for (const z of [-1.772,0,1.765])g.beam(tint(canvas,.85),edge(s,a,z,.024),edge(s,b,z,.024),.023,.023,5);
    }
    if(o.site==='camp')campKit(g,s,edge,accent,r);
    for (const z of [-1.671,0,1.671]) {
      g.beam(oak,[1.898*s,-.103,z],[1.965*s,.355,z],.061,.064,6);
      g.beam(cord,edge(s,.651,z,.043),[1.947*s,.258,z],.024,.024,5);
    }
    g.beam(bark,[.006,ridge+.041,1.732],[1.551*s,-.060,1.732],.113,.096,7);
    g.beam(bark,[s*1.576,-.060,-1.757],[0,ridge+.023,-1.757],.114,.113,7);
    g.face(tint(canvas,.65),[[s*1.609,.041,-1.758],[0,ridge,-1.758],[0,.012,-1.758]]);
    const opening=[s*.756,.011,1.712], tie=[s*.827,.802,1.872];
    // Triangulate this concave flap from hem to tie. A ridge-to-opening
    // diagonal crosses the chest lid when the chest sits in the doorway.
    if(o.plot===WEST_TENT)g.face(canvas,[edge(s,1,1.803),opening,tie,[0,ridge,1.783]]);
    else g.face(canvas,[[0,ridge,1.783],edge(s,1,1.803),opening,tie]);
    g.face(tint(canvas,.83),[[0,2.179,1.789],tie,[0,ridge,1.783]]);
    g.beam(canvas,[0,2.203,1.802],tie,.099,.089,7,1.69);
    g.beam(accent,tie,[s*.973,.184,1.756],.13,.17,7,1.97);
    g.beam(cord,[s*.776,.882,1.865],tie,.182,.192,8);
    g.beam(royal,[s*.879,.803,1.898],[s*.905,.499,1.918],.046,.026);
    g.beam(oak,[0,2.728,s*1.945],[0,2.663,s*1.813],.113,.109,8);
    if(s<0)g.beam(cord,[0,2.686,s*1.864],[s*.483,.179,s*2.170],.024,.024,5);
    if(s<0)g.beam(bark,[s*.492,-.15,s*2.175],[s*.486,.276,s*2.175],.071,.065,6);
  }
  g.beam(oak,[0,ridge,-1.973],[0,ridge,1.959],.109,.107,7);
  g.face(accent,[[-.461,2.151,1.815],[0,2.716,1.814],[.461,2.151,1.815],[0,1.958,1.815]]);
  badge(g,linen,(u,v)=>[u*.271,2.244+v*.234,1.825]);
  // Low bed, woven mat and a little travelling chest.
  g.box(0x6c3727,0,.021,.179,1.808,.035,3.643);
  for (const z of [-1.183,1.774])for(const i of [0,.123])g.box(canvas,0,.041,z-i,1.79,.012,.054);
  g.box(tint(linen,.77),-.492,.139,.001,.654,.187,1.915);
  g.beam(accent,[-.827,.277,-.66],[-.15,.277,-.66],.275,.264,10);
  g.box(oak,.604,.274,-.470,.535,.51,.911);
  g.box(plank,.604,.510,-.470,.565,.093,.936);
  for(const z of [-.116,-.82])g.box(hinge,.604,.510,z,.58,.102,.091);
  g.box(bark,1.12,.390,1.641,.113,1.219,.120);
  g.beam(bark,[1.12,.934,1.644],[1.12,.934,2.002],.079,.079,6);
  lamp(g,1.12,.932,1.979,.839);
}

export function flames(r,part) {
  const fire=new Form(), ribbons=[], sparks=[];
  for(let i=0;i<12;i++){
    const phase=r()*TAU, rad=i<4?r()*.14:.27+.06*r(), x=rad*Math.cos(phase), z=rad*Math.sin(phase);
    const h=i<4?.948+r()*.11:.340+r()*.28;
    const start=fire.xyz.length;
    for(const [f,t,c] of [[0,.185,0xffdb62],[.27,.133,0xffac28],[.72,.069,0xff6324],[1,.003,0xc93f18]]) {
      const at=fire.xyz.length/3;
      for(let k=0;k<5;k++) {
        const a=k*TAU/5;
        fire.v(x+t*Math.cos(a),.219+h*f,z+t*Math.sin(a),c);
      }
      if(f)fire.stitch(at-5,at,5);
    }
    ribbons.push({start,end:fire.xyz.length,phase});
  }
  for(let k=0;k<18;k++) {
    const start=fire.xyz.length;
    fire.oval(0xffc84c,0,0,0,.013,.024,.012,4,3);
    sparks.push({start,end:fire.xyz.length,phase:r(),rise:.69+.35*r()});
  }
  const mesh=part('flame',fire,glow);
  mesh.castShadow=mesh.receiveShadow=false;
  mesh.frustumCulled=true;
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.boundingSphere.radius=1.85;
  const pos=mesh.geometry.attributes.position, a=pos.array, rest=a.slice();
  pos.setUsage(35048); // DYNAMIC_DRAW
  return time=>{
    for(const ribbon of ribbons) {
      const t=time*8+ribbon.phase;
      const bend=.141+.097*Math.sin(t), lift=.858+.149*Math.sin(t*1.37), cross=.114*Math.cos(t*.78);
      for(let k=ribbon.start;k<ribbon.end;k+=3) {
        const y=rest[k+1]-.219;
        a[k]=rest[k]+bend*y*y;
        a[k+1]=.219+y*lift;
        a[k+2]=rest[k+2]+cross*y;
      }
    }
    for(const spark of sparks) {
      const f=(time*spark.rise+spark.phase)%1;
      const y=.37+1.2*f, x=.46*f+.24*Math.sin(spark.phase*19+2*f), z=.241*Math.cos(spark.phase*19+4*f);
      for(let k=spark.start;k<spark.end;k+=3) {
        a[k]=x+rest[k]*(1-f);a[k+1]=y+rest[k+1]*(1-f);a[k+2]=z+rest[k+2]*(1-f);
      }
    }
    pos.needsUpdate=true;
  };
}

export function campfire(g,o,r,part) {
  const ash=0x43362d;
  g.loft(ash,[[-.13,.677,.645],[.070,.641,.619]],12);
  for(let i=0;i<13;i++){
    const a=TAU*i/13;
    g.oval(tint(stone,.51+r()*.53),.578*Math.cos(a),.054,.567*Math.sin(a),.148+r()*.051,
      .111+r()*.099,.151+r()*.054,6,4,r());
  }
  for(let i=0;i<7;i++) {
    const a=TAU*i/7, u=Math.cos(a),v=Math.sin(a);
    g.beam(0x493024,[u*.475,.167,v*.475],[u*-.12,.356+i*.011,v*-.12],.143,.142,7,.83);
    g.beam(plank,[u*.489,.162,v*.489],[u*.469,.171,v*.469],.128,.124,7);
    g.beam(dark,[u*.491,.159,v*.491],[u*.471,.174,v*.471],.073,.073,7);
  }
  if(o.lit!==false)return flames(r,part);
}

export function bridge(g,o,r) {
  const length=Math.max(4,o.length??16),broken=o.broken===true;
  const {half,gap,span,count,spacing:d,rail}=pierRows(length,broken);
  const n=Math.ceil(length/.358), step=length/n;
  for(let i=0;i<n;i++) {
    const x=-half+(i+.5)*step;
    if(Math.abs(x)<gap)continue;
    const damaged=broken&&Math.abs(x)<gap+step*1.4;
    const shade=tint(plank,.72+r()*.45), h=damaged?-.06-r()*.25:-.063;
    if(damaged){
      const side=r()>.5?1:-1;
      g.beam(shade,[x,h,side*1.675],[x+.11,h-r()*.32,-side*.38],step-.024,.147);
      g.beam(tint(shade,.89),[x-.06,h,-side*1.674],[x+.056,h-.304,-side*.476],step-.032,.144);
    } else {
      g.box(shade,x,h,0,step-.017,.126,3.418-r()*.072);
      for (const s of [-1,1])g.box(hinge,x,-.002,s*1.138,.044,.019,.044);
      if(i%3===0)g.face(bark,[[x-.065,-.002,.143],[x-.013,-.002,.27],[x-.028,-.002,1.338]]);
    }
  }
  for(const side of [-1,1]) {
    for (const z of [-rail,rail]) {
      g.box(bark,side*(gap+span/2),-.282,z*.738,span,.324,.283);
      for(let i=0; i<=count; i++) {
        if(!broken && !i && side<0)continue;
        const x=side*(gap+i*d);
        const height=broken&&!i?.48+r()*.36:1.19;
        g.beam(bark,[x,-3.22,z],[x,height,z],.238,.244,8,.78);
        g.detail(()=>{
          g.beam(oak,[x,-.53,z],[x,height-.08,z],.238,.244,8,.88);
          g.beam(cord,[x,height-.36,z],[x,height-.234,z],.246,.258,8);
          g.beam(split,[x,height-.027,z],[x,height+.039,z],.206,.219,8,.73);
        });
        if(!i)continue;
        const prev=x-side*d;
        for (const y of [.435,.935]) {
          if (broken && i===1) {
            g.beam(oak,[x,y,z],[prev+.31*side,y-.335,z+.078],.134,.146,0,.79);
            g.beam(split,[prev+.324*side,y-.331,z+.076],[prev+.171*side,y-.417,z+.143],.107,.106,0,.20);
          }else g.box(oak,(prev+x)/2,y,z,d,.128,.124);
        }
        g.beam(oak,[x,-1.678,z],[prev,-.237,z],.221,.213);
        g.beam(oak,[prev,-1.678,z],[x,-.237,z],.221,.213);
      }
      if(broken) {
        g.beam(bark,[side*(gap+.18),-.29,z*.738],[side*(gap-.625),-.608,z*.738],.243,.204,0,.61);
        g.beam(split,[side*(gap-.619),-.608,z*.738],[side*(gap-.826),-.735,z*.738],.146,.148,0,.09);
        g.beam(cord,[side*gap,.41,z],[side*(gap-.44),-.076,z+.061],.043,.043,6);
        g.beam(cord,[side*(gap-.44),-.076,z+.061],[side*(gap-.48),-1.146,z+.10],.043,.043,6);
      }
    }
    g.box(stone,side*(half-.146),-.662,0,.597,1.012,3.58);
  }
}
