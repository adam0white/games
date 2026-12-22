import * as T from '../kitchen/vendor/r187/three.module.js';
import { ids, moment } from './sim.js';
import { seeded } from '../kit/seed.js';

const pi = Math.PI, { sin, cos } = Math;
const ink = 0x332137, cream = 0xfff4d8, gold = 0xffba32, red = 0xf44944, leaf = 0x21816c;
const sphere = new T.SphereGeometry(1, 20, 14), bead = new T.SphereGeometry(1, 10, 8);
const cube = new T.BoxGeometry(2,2,2), ring = new T.TorusGeometry(1,.085,7,32);
const cone = new T.ConeGeometry(1,2,18), drum = new T.CylinderGeometry(1,1,2,24);
const group = (parent, x=0, y=0, z=0) => {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x,y,z);
  return g;
};
// Model parts are joint-local transforms. Batch by shape across the whole
// family so a braid, a necklace and a handful of freckles cost one draw.
function part(geo, parent, color,x,y,z,w,h=w,d=w,tilt=0) {
  const o = group(parent,x,y,z);
  o.scale.set(w,h,d);
  o.rotation.z = tilt;
  o.shape = geo;
  o.tint = new T.Color(color);
  return o;
}
const oval = (...a) => part(a[5] < .12 ? bead : sphere, ...a);
const box = (...a) => part(cube,...a);
const loop = (...a) => part(ring,...a);
const tube = (...a) => part(drum,...a);
const point = (...a) => part(cone,...a);

function flower(root,x,y,z,c,s) {
  const g = group(root,x,y,z);
  for(let i=0;i<6;i++){
    const a=i*pi/3;
    oval(g,c,sin(a)*s,cos(a)*s,0,s*.64,s*.92,s*.55,-a);
  }
  oval(g,gold,0,0,s*.44,s*.77);
}
const wardrobe = {
  nene: [0xd68c60,0xeee3d6,0x007978,0x07485a,2.34],
  cem: [0xb76a48,0x43252d,0xe46a23,0x424574,2.61],
  can: [0xc98059,0x4a2d31,0x405a93,0x223456,2.55],
  leyla: [0xf0aa73,0x74332e,0xc82b63,0x592345,2.47],
  ece: [0xd9885d,0x302039,0xffbd32,0x214b65,2.43],
};
function model(root,id) {
  const [skin,hair,shirt,pants,height] = wardrobe[id];
  const g=group(root), torso=group(g,0,height-1,0), head=group(torso,0,1,0);
  const granny=id==='nene', beard=id==='cem', specs=granny||id==='can', curls=id==='leyla';
  const eyes=[], brows=[], arms=[];
  for (const s of [-1,1]) {
    oval(g,pants,.227*s,.62,0,.212,.63,.24);
    oval(g,ink,.23*s,.115,.095,.227,.13,.35);
    oval(g,cream,.23*s,.066,.131,.23,.051,.34);
    const arm=group(torso,.43*s,.105,0);
    arms.push(arm);
    oval(arm,shirt,0,-.255,0,.175,.39,.187);
    tube(arm,granny?gold:pants,0,-.51,0,.133,.052);
    oval(arm,skin,0,-.69,.02,.14,.185,.14);
    oval(arm,skin,-s*.10,-.64,.10,.069,.1,.081);
  }
  oval(torso,shirt,0,-.14,0,.535,.709,.39);
  oval(torso,skin,0,.336,0,.25,.28,.24);
  for(const s of [-1,1]){
    oval(torso,granny?0x54b9ac:cream,s*.164,.224,.29,.19,.092,.048,s*.56);
    oval(head,skin,s*.606,-.065,0,.135,.164,.122);
    if(granny||curls||id==='ece') oval(head,granny?cream:gold,s*.643,-.225,.084,.066);
  }
  if(granny) {
    for(let i=-5;i<=5;i++) oval(torso,cream,i*.076,.216-Math.sqrt(25-i*i)*.059,.39-i*i*.005,.049);
  } else if (beard||id==='ece') {
    for (let i=0;i<3;i++) tube(torso,beard?gold:0xed7c49,0,.035-i*.21,0,[.531,.547,.516][i],.046,[.394,.407,.381][i]);
  } else if(curls) {
    for(let i=-1;i<=1;i++) flower(torso,i*.26,-.099+.08*i,.39-.048*i*i,0xff8f83,.066);
  } else {
    for (const s of [-1,1]) oval(torso,red,s*.1,.12,.395,.13,.095,.05,s*.21);
    oval(torso,0x9e2943,0,.12,.436,.058);
    for(let i=0;i<3;i++) oval(torso,gold,0,-.085-.162*i,.39-i*.02,.032);
  }

  oval(head,skin,0,0,0,.646,.67,.574);
  oval(head,hair,0,.214,-.147,.68,.609,.558);
  if (granny) {
    oval(head,hair,.22,.68,-.22,.364,.329,.342);
    for(const s of [-1,1]) oval(head,hair,s*.33,.467,.265,.382,.206,.245,-s*.54);
  } else if (curls) {
    for(let i=-5;i<=5;i++){
      const a=i*.435;
      oval(head,hair,sin(a)*.614,.082+cos(a)*.56,.024,.253,.24,.342);
    }
    flower(head,-.529,.49,.37,cream,.112);
  } else if (id==='ece') {
    for (const s of [-1,1]) {
      oval(head,hair,.564*s,.485,-.14,.294,.309,.318);
      oval(head,hair,.557*s,.011,.13,.12,.45,.219);
    }
    for(let i=-3;i<=3;i++) oval(head,hair,i*.143,.436,.39-i*i*.016,.154,.185,.13,-.18);
    box(head,red,.486,.332,.446,.108,.027,.027,-.7);
  } else {
    if(beard) {
      oval(head,hair,0,-.365,.091,.574,.426,.441);
      for(let i=-3;i<=3;i++) oval(head,hair,i*.139,-.575+i*i*.018,.3,.121,.167,.106);
    }
    for(let i=-2;i<=2;i++) oval(head,hair,i*.197,.552,.243-i*i*.037,.238,.198,.258,beard?.48:-.26);
    if(!beard) for (const s of [-1,1]) oval(head,0xc5ae9c,s*.577,.235,.108,.104,.202,.15,-s*.42);
  }
  for(const s of [-1,1]) {
    const eye=group(head,s*.242,.014,.529);
    eyes.push(eye);
    oval(eye,ink,0,0,0,.064,.092,.043);
    oval(eye,cream,-.018,.036,.041,.019);
    brows.push(oval(head,granny?0x9b7c76:hair,s*.244,.185,.506,.109,.034,.033,-s*.13));
    oval(head,0xe47061,s*.365,-.133,.464,.104,.052,.028).rotation.y=s*.56;
    if(specs) loop(head,granny?0x792648:ink,s*.248,granny?-.023:.005,.579,.19,.175,.216);
    if(id==='ece') for(let i=0;i<3;i++) oval(head,0x904535,s*(.251+i*.046),-.101-.022*(i%2),.522-i*.024,.014);
  }
  if(specs) box(head,ink,0,.006,.593,.064,.016,.016);
  oval(head,0xd97b55,0,-.092,.589,.097,.081,.088);
  const mouth=group(head,0,beard?-.325:-.255,.538);
  oval(mouth,0x642538,0,-.022,0,.133,.076,.04);
  for(const s of [-1,1]) oval(mouth,0x642538,s*.094,.011,0,.082,.034,.031,s*.63);
  oval(mouth,cream,0,.023,.032,.096,.022,.012);
  oval(mouth,0xff8383,0,-.048,.026,.087,.044,.019);
  if(id==='can'||beard) for(const s of [-1,1]) oval(head,hair,s*.099,-.195,.587,.145,.065,.059,-s*.27);
  // A mug bearing Ece's face, the reason she won't pull another face.
  const mug=group(torso,.355,-.014,.595);
  tube(mug,cream,0,0,0,.204,.223);
  loop(mug,cream,.201,.018,0,.123,.138,.24);
  oval(mug,hair,0,.018,.194,.125,.144,.022);
  oval(mug,skin,0,0,.21,.104,.098,.022);
  for(const s of [-1,1]) {
    oval(mug,hair,.103*s,.11,.195,.049);
    oval(mug,ink,.043*s,.015,.233,.016,.024,.012);
  }
  oval(mug,red,0,-.054,.229,.04,.029,.013);
  const fan=group(torso,.37,.012,.69);
  for(let i=-5;i<=5;i++){
    const a=i*.21;
    oval(fan,i%2?red:0xff8752,sin(a)*.28,cos(a)*.28,i*.003,.083,.314,.027,-a);
    oval(fan,gold,sin(a)*.528,cos(a)*.528,.048,.025);
  }
  oval(fan,gold,0,0,.043,.056);
  const hand=group(torso,.17,-.04,.752);
  oval(hand,skin,0,0,0,.131,.099,.083);
  oval(hand,skin,.064,.049,0,.07,.081,.082);
  return {g,torso,head,arms,eyes,brows,mouth,fan,mug,hand};
}

function scenery(parent,venue) {
  const g=group(parent), rand=seeded('stage'+venue);
  const sky=[0xf8b381,0x84d8ee,0xffcd9a,0x495485][venue];
  box(g,sky,0,3,-8,10,6,.08);
  box(g,[0xad5850,0x4c929f,0x719c63,0xe4ecff][venue],0,-1.01,-4,8,1.55,.1);
  // Raised step for the back row. The patterned runner bridges the
  // perspective gap between the family and the lower edge of the print.
  box(g,0x78414b,0,.545,-1.29,1.21,.556,.135);
  box(g,0xc6764c,0,1.064,-1.24,1.27,.057,.25);
  for(const x of [-2.56,2.56]){
    box(g,0x7d4c47,x,.084,-1.09,.61,.111,.2);
    oval(g,ink,x,.204,-.85,.553,.046,.032);
  }
  for(const x of [-.87,.87]) oval(g,0x643649,x,-.011,-.28,.563,.065,.042);
  for (let i=-13;i<=13;i++) box(g,venue===3?0x9baacf:0xf9ac75,i*.31,-.499,-3,.061,.061,.026,.786);
  if(venue===0) {
    for (let i=-12;i<=12;i++) box(g,0xf5a074,i*.42,2.84,-7,.076,3,.02);
    for(const s of [-1,1]) {
      for(let i=0;i<3;i++){
        const x=s*(1.53+i*.77), y=3.27+(i%2)*1.13;
        box(g,cream,x,y-1.22,-4,.009,1.24,.015,-s*.043);
        oval(g,[red,0x299ea5,gold][i],x,y,-3.9,.47,.63,.43,s*.25);
        oval(g,cream,x-.18,y+.264,-3.54,.076,.116,.028,-.57);
      }
    }
    const cake=group(g,0,.42,1);
    tube(cake,0x5a8594,0,-.16,0,.8,.056);
    tube(cake,0xe67965,0,.092,0,.67,.232);
    tube(cake,cream,0,.299,0,.686,.093);
    for(let i=-4;i<=4;i++) oval(cake,cream,i*.149,.235,.67-i*i*.019,.084,.121,.084);
    for (let i=-2;i<=2;i++) {
      tube(cake,i%2?leaf:red,i*.202,.536,0,.035,.154);
      oval(cake,gold,i*.202,.777,0,.051,.10,.051);
    }
  }
  if(venue===1){
    box(g,0x369bbc,0,1,-6,7,1.24,.04);
    for(let i=-10;i<=10;i++) {
      const h=rand()*.68+.19;
      box(g,0x7288a8,i*.46,2.19+h/2,-6.2,.224,h/2,.11);
      if(i%4===0) point(g,0x975763,i*.46,2.3+h,-6.1,.26,.21);
      box(g,cream,i*.41,1+rand()*1.05,-5.6,.22,.015,.02);
    }
    for (const s of [-1,1]) {
      for(let i=0;i<3;i++) oval(g,cream,s*(2.5+i*.39),4.18+sin(i*2)*.134,-6,.528,.199,.16);
      for(const side of [-1,1]) oval(g,ink,s*1.5+side*.19,3.62,-5,.238,.044,.059,side*.4);
      const buoy=group(g,s*3.15,.964,1);
      for(let i=0;i<32;i++) oval(buoy,Math.floor(i/4)%2?cream:red,cos(i*pi/16)*.444,sin(i*pi/16)*.444,0,.133);
    }
    for (const y of [.7,1.44]) box(g,cream,0,y,-2.5,5,.068,.087);
    for(let i=-5;i<=5;i++) box(g,cream,i,.79,-2.57,.05,.69,.06);
  }
  if(venue===2){
    oval(g,0xffecaa,1.18,3.7,-7,.96);
    for(let i=-8;i<=8;i++) {
      oval(g,leaf,i*.61,1.45,-5,1,rand()*1.4+.9,.57);
      for(let j=0;j<3;j++) flower(g,i*.59,rand()*1.63+.67,-4,rand()<.5?red:cream,.079);
    }
    for(let i=0;i<=32;i++){
      const a=i*pi/32, x=cos(a)*3.34,y=sin(a)*2.66+2.104;
      oval(g,leaf,x,y,-3,.363,.193,.145,a);
      flower(g,x,y,-2.7,i%3?cream:0xf9867a,.124);
    }
    for (const s of [-1,1]) for (let i=0;i<8;i++) flower(g,s*(1.37+rand()*2.34),.58+rand()*.56,1.1,i%2?cream:red,.112);
  }
  if(venue===3){
    oval(g,cream,1.633,3.66,-6,.532);
    for(let i=-6;i<=6;i++) {
      const h=1.19+rand()*2.32;
      for(let j=0;j<3;j++){
        point(g,0x174f56,i*.72,h-j*.493,-5+j*.03,.596+j*.13,.99);
        point(g,0xdfefff,i*.72,h+.32-j*.493,-5+j*.03,.457+j*.102,.724);
      }
    }
    for(let i=0;i<104;i++) oval(g,cream,rand()*9-4.5,rand()*5.6,-2,rand()*.031+.014);
    for(const s of [-1,1]) oval(g,cream,s*2,-.18,1.1,2.28,.57,.36);
  }
  for(let i=-12;i<=12;i++){
    const x=i*.353, y=4.2+.067*x*x;
    oval(g,ink,x,y,-1.7,.22,.022,.021,x*.13);
    if (venue===0 || venue===1) point(g,[red,cream,leaf,gold][(i+12)%4],x,y-.139,-1.65,.149,.176,.033,pi+x*.13);
    else oval(g,gold,x,y-.063,-1.6,.078,.102,.078);
  }
  return g;
}

function marmalade(root) {
  const g=group(root);
  oval(g,0xf18a34,0,0,0,.416,.35,.327);
  for(const s of [-1,1]){
    point(g,0xe4762e,s*.249,.296,0,.163,.211,.134,-s*.31);
    point(g,0xffb5a1,s*.256,.312,.066,.084,.116,.097,-s*.31);
    oval(g,ink,s*.169,0,.299,.044,.064,.037);
    oval(g,cream,s*.063,-.114,.315,.092,.069,.047);
    oval(g,cream,s*.298,-.354,.109,.115,.154,.132);
    for(let i=0;i<2;i++) box(g,ink,s*.32,-.107-i*.059,.32,.137,.008,.01,s*(.158-i*.32));
  }
  oval(g,0x823d42,0,-.077,.369,.047,.035,.036);
  for(let i=-1;i<=1;i++) oval(g,0xa94b22,i*.1,.244,.235,.03,.079,.031);
  return g;
}
export function studio() {
  const root=new T.Group();
  const cast=Object.fromEntries(ids.map(id=>[id,model(root,id)]));
  const stages=[0,1,2,3].map(v=>scenery(root,v));
  const cat=marmalade(root);
  const confetti=Array.from({length:32},(_,i)=>box(root,[gold,cream,red,leaf][i%4],0,0,0,.032,.061,.016));
  const camera=new T.OrthographicCamera(-2,2,1.6,-1.6,.1,40);
  function pose(plan,ms,lens,waiting=false) {
    const { t, blink, strength, gesture, candidStrength }=moment(plan,ms);
    const f=waiting?0:strength;
    const phase=t*pi/2800, wide=!lens;
    const order=[plan.id,plan.withId,...ids.filter(id=>id!==plan.id&&id!==plan.withId)];
    camera.zoom=wide?.535:1;
    camera.position.set(0,wide?2.295:2.387,12);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stages.forEach((s,i)=>s.visible=plan.venue===i);
    order.forEach((id,i)=>{
      const {g,head,torso,arms,eyes,brows,mouth,fan,mug,hand}=cast[id];
      const front=i<2;
      const spots=[-.872,.872,-2.56,2.56,0];
      const dir=waiting||front ? [1,-1,1,-1,1][i] :
        Math.sign(spots[order.indexOf(plan.back[id].withId)]-spots[i]);
      g.visible=front||wide;
      const wave=sin(phase*2+i*1.6), bob=sin(phase*3+i);
      const act=waiting?'formal':front?(i===0?plan.pose:plan.reply):plan.back[id].pose;
      const whisper=act==='secret', silly=act==='joke';
      const close=whisper?.15:silly?.046:.091;
      const tilt=(whisper?.25:silly?-.32:.091)*dir*f;
      g.position.set(spots[i]+dir*close*f,
        (i===4?1.114:front?0:.204)+.024*wave+(silly?.098*f:0),front?0:i===4?-1.5:-1.04);
      g.rotation.y=.105*dir;
      torso.rotation.z=-dir*(.02*wave+f*.044);
      head.rotation.set(.016*bob-(silly?.16:0)*f,dir*((whisper?.59:silly?-.21:.236)*f+.046*wave),tilt+.049*wave);
      for(let j=0;j<2;j++){
        const s=j?1:-1, inside=s===dir;
        eyes[j].scale.y=blink[i]?.085:1-(silly&&inside?.87*f:0);
        brows[j].position.y=.18+f*(silly&&inside?.115:.044);
        brows[j].rotation.z=s*(silly?.26*f:-.144);
        const raised=silly&&!inside?2.52:whisper&&inside?2.27:inside?1.23:.44;
        arms[j].rotation.set(-(.15+(whisper&&inside?.87:.41)*f),0,s*(.13+.092*wave+f*raised));
      }
      // The invitation is over. Only the settled pair shares this gesture.
      const after = front && !waiting ? candidStrength : 0;
      if (after) {
        const inward = dir * after;
        const insideArm = arms[i === 0 ? 1 : 0];
        if (gesture === 'cheek') {
          g.position.x += inward * .21;
          torso.rotation.z -= inward * .13;
          head.rotation.z -= inward * .32;
          head.rotation.y += inward * .43;
          insideArm.rotation.z += inward * 1.32;
          insideArm.rotation.x -= after * .48;
        } else if (gesture === 'dance') {
          const sway = sin((t - 4450) / 170) * after;
          g.position.x += inward * .16 + sway * .09;
          g.rotation.y += inward * .41;
          torso.rotation.z += sway * .13;
          insideArm.rotation.set(-.64 * after, 0, inward * 2.32);
          head.rotation.y += inward * .29;
        } else {
          const outerArm = arms[i === 0 ? 0 : 1];
          outerArm.rotation.z -= inward * 2.72;
          head.rotation.z += inward * .30;
          brows[i === 0 ? 0 : 1].position.y += after * .13;
          g.rotation.y -= inward * .19;
        }
      }
      mouth.scale.set(.72+(whisper?-.32:.37)*f+after*.43,.383+f*(silly?.86:.48)+after*.63,1);
      fan.visible=i===0&&plan.reason==='norm:school'&&f>.01;
      fan.scale.setScalar(f);
      fan.rotation.z=-.31+.18*bob;
      mug.visible=i===0&&plan.reason==='norm:tease'&&f>.01;
      mug.position.y=-.49+.57*f;
      hand.visible=mug.visible||fan.visible;
      hand.position.set(mug.visible?.196:.354,mug.visible?mug.position.y-.128:.035,.762);
      if(hand.visible) arms[1].rotation.set(-1.44,0,-.177);
    });
    const leap=Math.max(0,1-((t-4100)/818)**2);
    cat.position.set((wide?1.6:.98)*cos(phase+plan.venue), (wide?-1.28:.22)+leap*1.58,2.2);
    cat.rotation.z=.22*sin(phase*2);
    confetti.forEach((c,i)=>{
      const x=((i*71)%101)/101;
      c.visible=plan.venue!==1;
      c.position.set((x-.5)*8+.136*sin(i+phase),5.4-6*((i*.378+t/5600)%1),i%3?-1.22:1.71);
      c.rotation.set(i+phase,0,phase*2+i);
      c.tint.setHex(plan.venue===3?cream:[gold,cream,red,0x3aafa1][i%4]);
    });
    root.updateMatrixWorld();
  }
  return {root,camera,pose};
}

export function cameraRoll(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setSize(900,720,false);
  const scene=new T.Scene(), material=new T.MeshLambertMaterial();
  const {root,camera,pose}=studio();
  const batches=new Map();
  root.traverse(o=>{
    if(!o.shape)return;
    if(!batches.has(o.shape))batches.set(o.shape,[]);
    batches.get(o.shape).push(o);
  });
  for(const [geo,objects] of batches){
    const mesh=new T.InstancedMesh(geo,material,objects.length);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    objects.forEach((o,i)=>mesh.setColorAt(i,o.tint));
    batches.set(geo,mesh);
    scene.add(mesh);
  }
  scene.add(new T.HemisphereLight(0xfff7e4,0xffcab8,1.81));
  const sun=new T.DirectionalLight(0xfff4e4,2.02), bounce=new T.DirectionalLight(0xffeac4,1.39);
  sun.position.set(-4,6,4);
  bounce.position.set(3,4,-3);
  scene.add(sun,bounce);
  return (plan,ms,lens,waiting=false)=>{
    pose(plan,ms,lens,waiting);
    for(const mesh of batches.values())mesh.count=0;
    root.traverseVisible(o=>{
      if(!o.shape)return;
      const mesh=batches.get(o.shape), slot=mesh.count++;
      mesh.setMatrixAt(slot,o.matrixWorld);
      mesh.setColorAt(slot,o.tint);
    });
    for(const mesh of batches.values()){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
    renderer.render(scene,camera);
  };
}
