import { Form, tint, random, TAU } from './forms.js';
import { linen, cord, brass, iron, steel } from './cloth.js';
import { bark, oak, plank, stone, limestone, plaster, hinge, shadow, river, royal,
  copper, clay, hanging, barrel } from './joinery.js';
import { badge } from './gear.js';
import { door } from './homes.js';
import { chest } from './goods.js';
import { lantern } from './halls.js';

const wine=0x752b27,adobe=0xd6aa78,cream=0xf0d799;

function rug(f,x,z,w,d,c,mark=true) {
  f.box(c,x,.017,z,w,.026,d);
  for(const s of [-1,1]){
    f.box(cream,x+s*(w*.5-.174),.032,z,.096,.011,d-.159);
    f.box(cord,x,.033,z+s*(d*.5-.214),w-.197,.013,.094);
    for(let i=0;i<13;i++){
      const t=(i/12-.5)*(w-.619),v=z+s*(d*.5-.303);
      f.face(cream,[[x+t-.107,.043,v],[x+t+.107,.043,v],[x+t,.043,v-s*.162]]);
    }
    for(let i=0;i<19;i++){
      const t=(i/18-.5)*(w-.087);
      f.box(i%2?linen:cord,x+t,.018,z+s*(d*.5+.058),w*.031,.021,.152);
    }
  }
  if(!mark)return;
  const size=Math.min(w,d);
  for(const s of [-1,1])for(const t of [-1,1]){
    const pt=(a,b)=>[x+a*s*size,.04,z+b*t*size];
    f.face(cream,[pt(0,.342),pt(.33,0),pt(.293,0),pt(0,.31)]);
    f.face(wine,[pt(0,.31),pt(.293,0),pt(0,0)]);
  }
  badge(f,cream,(u,v)=>[x+u*size*.187,.044,z-v*size*.217]);
}

function lattice(g,lit,w) {
  g.box(bark,0,1.996,-.063,w+.307,2.274,.155);
  lit.face(0xffdb94,[[-w/2,.954,.023,.638],[w/2,.954,.023,.732],[w/2,3.043,.023,1.16],[-w/2,3.043,.023]]);
  for(let i=0;i<3;i++){
    const x=(i-1)*w*.333;
    g.box(oak,x,1.994,.051,.058,2.072,.056);
    for(let j=0;j<4;j++){
      const y=1.086+j*.483;
      g.beam(hinge,[x-w/6,y,.044],[x+w/6,y+.379,.044],.019,.021);
      g.beam(hinge,[x+w/6,y,.044],[x-w/6,y+.379,.044],.019,.021);
    }
  }
  for(let i=1;i<=3;i++)g.box(plank,0,.972+i*.495,.061,w,.045,.046);
  g.box(oak,0,.915,.098,w+.348,.128,.339);
  for(const s of [-1,1]){
    g.box(tint(royal,.86),s*(w*.51+.05),2.114,.087,.264,2.045,.199);
    g.box(brass,s*(w*.51+.05),1.66,.101,.28,.086,.213);
  }
}

function room(ctx,r) {
  const hall=ctx.p.rooms[0],W=hall.w,D=hall.d,Z=hall.z;
  const {f,g,lit,roof}=ctx.cell(0,0);
  f.box(bark,0,-.121,Z,2*W,.188,2*D);
  for(let i=0;i<35;i++){
    const w=D*2/35;
    const cut=-W*.678+r()*W*1.308;
    const z=Z-D+w*(i+.5);
    for(const [a,b] of [[-W,cut],[cut,W]]){
      f.box(tint(plank,.692+r()*.338),(a+b)*.5,-.041,z,b-a-.012,.083,w-.011);
      for(const x of [a+.107,b-.098])f.oval(hinge,x,.003,z,.02,.007,.019,5,3);
    }
  }
  rug(f,0,-2.168,3.947,4.703,0x9b3c2e);
  rug(f,0,3.441,2.241,2.508,river,false);
  const h=4.218,top=6.524;
  for(let j=0;j<4;j++){
    const yaw=j*Math.PI/2,side=j%2;
    const w=side?D:W,d=side?W:D;
    const x=-Math.sin(yaw)*d,z=Z-Math.cos(yaw)*d;
    const wall=j===0?0xcaa77a:plaster;
    g.place(x,0,z,yaw,()=>{
      g.box(wall,0,h/2,-.106,w*2+.255,h,.214);
      g.box(oak,0,.418,0,w*2,.852,.089);
      g.box(plank,0,.864,.025,w*2,.117,.126);
      g.box(bark,0,h-.097,0,w*2,.263,.285);
      for(let i=-3;i<=3;i++){
        const u=i*w/3;
        if(i===0&&(j===0||j===2))continue;
        g.box(oak,u,h*.503,.063,.22,h,.189);
        if(i===-3||i===2){
          g.beam(oak,[u,.821,.038],[u+w/3,h-.097,.038],.17,.093);
          g.beam(plank,[u,h-.093,.049],[u+w/3,.857,.049],.15,.091);
        }
      }
      if(!side)g.face(adobe,[[-w,h,-.04],[w,h,-.04],[0,top,-.04]]);
      if(j===2)door(g,0,0,.17,1.77,2.826);
    });
    for(const offset of side?[-w*.481,w*.498]:[-w*.512,w*.498]){
      const u=x+Math.cos(yaw)*offset,v=z-Math.sin(yaw)*offset;
      g.place(u,0,v,yaw,()=>lit.place(u,0,v,yaw,()=>lattice(g,lit,1.397)));
      ctx.light(u+Math.sin(yaw)*.111,1.89,v+Math.cos(yaw)*.111,cream,4.753);
      if(j<2)ctx.shaft(u,0,v,yaw,cream);
    }
  }
  for(const s of [-1,1]){
    roof.face(0x593d2c,[[0,top,Z-D],[0,top,Z+D],[W*s,h,Z+D],[W*s,h,Z-D]]);
    for(let i=1;i<=7;i++){
      const t=i/8;
      roof.box(bark,W*s*t,top+t*(h-top),Z,.103,.143,D*2);
    }
  }
  for(let i=-3;i<=3;i++){
    const z=Z+D*i/3;
    roof.box(oak,0,h-.082,z,W*2,.213,.242);
    roof.box(bark,0,(top+h)/2,z,.173,top-h,.186);
    for(const s of [-1,1]){
      roof.beam(oak,[s*W,h-.12,z],[0,top-.041,z],.19,.222);
      roof.beam(plank,[s*(W-1.057),h-.019,z],[s*(W-.126),h-.902,z],.168,.161);
    }
  }
  for(const [x,z] of [[-1.732,Z-D/3],[2.586,Z+D/3]]){
    roof.beam(hinge,[x,4.103,z],[x,3.316,z],.032,.029,6);
    lantern(ctx,x,2.884,z,.956);
  }
}

function hearth(ctx,g) {
  g.box(stone,0,1.057,-.291,2.977,2.169,.613);
  g.box(shadow,0,.956,.088,2.051,1.723,.246);
  for(const s of [-1,1]){
    for(let i=0;i<6;i++)g.box(tint(limestone,.76+.085*(i%3)),1.202*s,i*.293+.144,.188,.542,.278,.791);
    g.box(oak,s*1.278,1.898,.181,.397,.588,.741);
    g.beam(iron,[s*.466,.231,.488],[s*.466,.428,.102],.059,.061);
    g.beam(oak,[s*.582,.201,.392],[-s*.547,.479,.241],.102,.113,7);
  }
  g.box(stone,0,.116,.368,3.182,.239,.585);
  g.box(oak,0,1.992,.182,3.124,.31,.984);
  g.box(plank,0,2.122,.189,3.262,.156,1.054);
  g.box(stone,0,3.272,-.262,2.124,2.244,.707);
  for(let i=0;i<9;i++)g.box(tint(stone,i%2?.836:1),0,2.274+i*.27,-.261,Math.max(1.225,2.716-i*.312),.263,.987);
  hanging(g,river,1.074,1.39,0,3.786,.331);
  const {lit}=ctx.cell(0,-7.536);
  const fire=new Form();
  for(let i=0;i<11;i++){
    const x=(i-5)*.116,v=.132*Math.sin(i*8);
    fire.loft(i%2?0xff8e22:0xffcf46,[[0,.131,.148,x,v,.808],
      [.308+.046*(i%3),.082,.097,x-.033,v,1.17],[.51+.333*Math.sin(i*3.91),.012,.013,x+.026,v,.871]],6);
    lit.oval(i%2?0xf35b24:0xffad38,x,.286,-7.146+v,.115,.084,.135,7,4);
  }
  const flames=ctx.add(fire,'Hearth',0,.332,-7.113,0,true);
  const source=ctx.light(0,.683,-6.938,0xff8537,5.917);
  ctx.update(t=>{
    flames.scale.y=.988+.093*Math.sin(t*7.737)+.051*Math.cos(t*13.589);
    flames.rotation.z=.033*Math.sin(t*8.141);
    source.power=flames.scale.y*1.064;
  });
}

function bed(g) {
  for(const s of [-1,1]) {
    g.box(oak,1.22*s,.558,0,.139,s<0?1.106:.702,1.763);
    for(const t of [-1,1]){
      g.box(plank,1.22*s,.572,.819*t,.141,1.181,.131);
      g.oval(brass,1.22*s,1.182,.819*t,.1,.111,.102,7,4);
    }
  }
  g.box(oak,0,.348,0,2.429,.298,1.66);
  g.box(linen,0,.576,0,2.348,.229,1.627);
  for(const s of [-1,1])g.oval(cream,-.842,.731,s*.412,.294,.162,.378,9,4);
  g.box(0x30606b,.264,.619,0,1.746,.234,1.693);
  for(const x of [-.493,.77,.871])g.box(cord,x,.63,0,.066,.223,1.704);
  for(const s of [-1,1])g.box(tint(river,.855),.249,.536,s*.847,1.663,.338,.039);
  g.box(royal,1.019,.83,0,.287,.197,1.554);
}

function screen(g) {
  for(let i=0;i<4;i++)g.box(oak,(i-1.5)*1.034,.921,0,.087,1.889,.136);
  for(let i=0;i<3;i++){
    const x=(i-1)*1.033;
    g.box(i===1?river:0x356c65,x,.974,0,.978,1.59,.081);
    for(const s of [-1,1]){
      g.box(brass,x,.972+s*.721,0,.973,.048,.103);
      badge(g,cream,(u,v)=>[x+u*.343,.967+v*.508,s*.048]);
    }
  }
}

function jug(g,x,y,z,s=1,c=clay) {
  g.place(x,y,z,0,()=>{
    g.loft(c,[[0,.11,.11],[.119,.157,.157],[.255,.115,.115],[.302,.064,.064],
      [.373,.057,.057],[.406,.075,.075],[.418,.061,.061]],9,null,false);
    g.loft(cream,[[.164,.15,.15],[.184,.148,.148]],9,null,false);
    g.beam(c,[.069,.315,0],[.196,.258,0],.041,.037,6);
    g.beam(c,[.196,.258,0],[.118,.141,0],.036,.042,6);
  },s,s,s);
}

function supper(g) {
  for(const s of [-1,1]){
    for(const t of [-1,1])g.box(bark,s*.901,.409,t*.557,.13,.852,.13);
    g.box(oak,0,.742,s*.615,1.964,.179,.104);
  }
  for(let j=0;j<6;j++)g.box(tint(plank,j%2?.823:1),0,.857,(j-2.5)*.247,2.183,.12,.238);
  g.box(cream,.386,.92,.007,.684,.036,1.493);
  g.box(royal,.572,.922,.007,.049,.047,1.495);
  for(const k of [-1,1]){
    g.loft(0xb96536,[[.946,.148,.148,.349,k*.386],[1.063,.196,.196,.349,k*.386],
      [1.063,.169,.169,.349,k*.386],[.959,.124,.124,.349,k*.386]],10);
    g.loft(0x88482c,[[1.024,.152,.152,.349,k*.386],[1.028,.151,.151,.349,k*.386]],10);
    g.beam(steel,[.64,.953,k*.569],[.7,.953,k*.284],.023,.019,5);
  }
  jug(g,-.546,.922,-.181,1.13,0x4d6d6a);
  jug(g,-.839,.922,.038,.613);
  g.oval(0xd8954d,-.45,.992,.388,.302,.126,.179,9,5);
  for(let i=-1;i<=1;i++)g.beam(cream,[-.39+i*.113,1.091,.319],[-.487+i*.113,1.094,.455],.025,.018);
  for(let i=0;i<4;i++)g.oval(i%2?0x9e3528:0xc84b2e,.781+.138*Math.cos(i*1.503),1.012,.084+.126*Math.sin(i*1.503),.088,.089,.091,7,4);
}

function cupboard(g) {
  g.box(oak,0,1.051,.329,2.09,2.117,.127);
  for(const x of [-.99,.99])g.box(bark,x,1.048,0,.123,2.153,.883);
  for(let i=0;i<4;i++){
    const y=.137+i*.637;
    g.box(plank,0,y,0,2.05,.115,.886);
    for(let j=-2;j<3;j++){
      const palette=[copper,clay,cream];
      jug(g,j*.358,y+.062,-.129,.661+((j+i+3)%4)*.124,palette[(j+i+3)%3]);
    }
  }
}

function herbs(g,x,y,z,r) {
  g.beam(cord,[x,y,z],[x,y-.432,z],.016,.021,5);
  for(let i=0;i<14;i++){
    const a=i*TAU/14,u=Math.cos(a),v=Math.sin(a),d=.143+r()*.132;
    const end=[x+u*d,y-.644-r()*.284,z+v*d];
    g.beam(0x786234,[x,y-.348,z],end,.019,.017,5);
    g.oval(i%3?0x576138:0x848345,...end,.059,.149,.041,5,3);
  }
}

export function hearthRoom(ctx) {
  const r=random('house-'+ctx.p.seed);
  room(ctx,r);
  for(const {kind,x,z} of ctx.p.solids){
    const {g}=ctx.cell(x,z);
    g.place(x,0,z,0,()=>{
      if(kind==='bed')bed(g);
      if(kind==='screen')screen(g);
      if(kind==='fireplace')hearth(ctx,g);
      if(kind==='table')supper(g);
      if(kind==='cask')barrel(g,0,.008,0,1.347);
      if(kind==='chest')g.place(0,0,0,-Math.PI/2,()=>chest(g,{}),1.629,1.511,1.544);
      if(kind==='cupboard')cupboard(g);
    });
  }
  const {g}=ctx.cell(-3,2);
  for(let i=0;i<5;i++)herbs(g,-4.57+i*.531,4.122,.776,r);
}
