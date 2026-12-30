// The residents' jobs come from the same plans that change market stock.
// Their tools are bound to the palms, including the two ends of Ivo's net.
import { Quaternion, Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { TAU, sat, weight, tint } from './forms.js';
import { brass, cord, dark, leather, linen, iron, steel, wood } from './cloth.js';
import { hand } from './gear.js';
import { arms, grip, reach } from './ik.js';
import { oar, rowing } from './rowing.js';

const posts={
  carter:'haul',ferryman:'fish',miller:'mill',smith:'smelt',scribe:'fletch',
  king:'trade',brother:'trade',steward:'trade',shepherd:'shear',healer:'gather',
  boatwright:'build',farmer:'sow',keeper:'register',pilot:'sound'
};
const green=0x62804e,berry=0x9c5148;
function tool(g,j,s,make) {
  g.bind=j['job'+s];
  g.place(s*hand[0],hand[1],hand[2],0,make);
}

function cordage(g,j) {
  tool(g,j,1,()=>{
    for(let n=0;n<3;n++)for(let k=0;k<14;k++){
      const at=i=>[.141*Math.sin(TAU*i/14),-.191+.172*Math.cos(TAU*i/14),.014+n*.026];
      g.beam(n===0?0x8a5a32:cord,at(k),at(k+1),.032,.032,4);
    }
    g.beam(dark,[.062,-.031,-.023],[.068,-.031,.093],.063,.054,6);
    g.beam(cord,[.124,-.141,.042],[.14,-.429,.067],.028,.028,5);
    g.beam(cord,[.14,-.429,.067],[.079,-.483,.069],.029,.029,5);
  });
}

function net(g,j) {
  const a=j['job-1'],b=j.job1;
  const point=(i,k)=>{
    const u=i/8, sag=.058*Math.sin(Math.PI*u);
    return [(u*2-1)*hand[0],hand[1]-.073*k-sag,hand[2]+.053+.012*k,weight(a,b,u)];
  };
  g.beam(cord,point(0,0),point(4,0),.021,.017,5);
  g.beam(cord,point(4,0),point(8,0),.021,.017,5);
  g.detail(()=>{
    for(let k=0;k<4;k++)for(let i=0;i<8;i++){
      const odd=(i+k)%2;
      const q=point(i,k+odd),p=point(i+1,k+1-odd);
      g.beam(0xb09a77,q,p,.009,.007,3);
    }
  });
  for(let i=0;i<=8;i+=2){
    const p=point(i,0);
    g.bind=p[3];
    g.oval(i%4?berry:wood,p[0],p[1],p[2],.029,.023,.031,6,3);
  }
}

function sieve(g,j) {
  tool(g,j,1,()=>{
    g.loft(wood,[[-.068,.191,.186,-.202],[.032,.237,.216,-.202],[.038,.211,.198,-.202]],10,null,false);
    g.loft(0xc39052,[[-.069,.199,.188,-.202],[-.041,.212,.191,-.202]],10);
    g.oval(0xd5a252,-.207,-.012,.017,.188,.051,.177,9,4);
    g.detail(()=>{
      for(let k=0;k<10;k++){
        const t=k*TAU/10;
        g.oval(0xeed08c,-.201+.111*Math.cos(t),.031,.1*Math.sin(t),.019,.012,.014,5,3);
      }
    });
  });
}

function tongs(g,j) {
  tool(g,j,1,()=>{
    for(const s of [-1,1]){
      g.beam(iron,[.063,0,s*.046],[-.174,0,-s*.019],.021,.024);
      g.beam(iron,[-.175,0,-s*.018],[-.265,0,-s*.044],.026,.022);
    }
    g.box(0x90432b,-.278,.021,.019,.156,.058,.076);
    g.box(0xd76e31,-.293,.044,.022,.128,.029,.056);
  });
  tool(g,j,-1,()=>{
    g.beam(wood,[0,0,-.083],[0,0,.342],.037,.036,7);
    g.box(iron,0,0,.308,.083,.168,.076);
    g.box(steel,0,-.091,.308,.093,.037,.087);
  });
}

function fletching(g,j) {
  tool(g,j,1,()=>{
    g.beam(wood,[-.435,.016,.035],[.308,.016,.035],.017,.017,6);
    g.beam(iron,[.291,.016,.035],[.388,.016,.035],.047,.047,5,.038);
    for(const s of [-1,1])g.face(linen,[[-.424,.016,.034],[-.363,.016+s*.032,.034],
      [-.277,.016+s*.027,.034],[-.211,.016,.034]]);
  });
  // Thread stays tied between the spool and the shaft as the wrists turn.
  g.beam(linen,[-hand[0]+.021,hand[1],hand[2]+.015,j['job-1']],
    [hand[0]-.298,hand[1]+.016,hand[2]+.035,j.job1],.009,.008,4);
  tool(g,j,-1,()=>{
    g.beam(leather,[.021,-.043,.016],[.021,.052,.014],.062,.061,7);
    g.beam(linen,[.021,-.017,.016],[.021,.029,.014],.071,.066,7);
  });
}

function ledger(g,j) {
  tool(g,j,1,()=>{
    g.box(leather,-.119,.045,.039,.272,.081,.281);
    g.box(linen,-.117,.081,.042,.254,.044,.265);
    for(let k=0;k<6;k++)g.box(0x806045,-.113,.104,-.031+.029*k,.184-(k%3)*.031,.003,.006);
    g.box(berry,-.023,.105,.166,.014,.008,.137);
    g.box(brass,-.036,.082,.181,.051,.041,.026);
  });
}

// Fourteen squares, one for each person aboard. A visitor can see the count
// on Maud's page even before they have asked about the passenger roll.
function roll(g,j){
  tool(g,j,1,()=>{
    g.box(0x4f4058,-.119,.039,.031,.362,.074,.297);
    g.box(linen,-.119,.082,.031,.347,.041,.277);
    g.box(0x985639,-.119,.106,.034,.011,.011,.312);
    g.box(brass,.052,.039,.037,.032,.037,.046);
    g.detail(()=>{
      for(const s of [-1,1])for(let k=0;k<7;k++){
        const x=-.119+s*.072,z=-.076+.034*k;
        g.box(0x674237,x-.052,.104,z,.023,.003,.021);
        g.box(linen,x-.052,.106,z,.014,.003,.013);
        g.box(0x907459,x+.012,.104,z,.066+.01*(k%3),.003,.004);
      }
    });
  });
  tool(g,j,-1,()=>{
    g.beam(dark,[.063,-.091,.01],[-.138,.193,.032],.008,.012,5,1.461);
    g.beam(brass,[.033,-.051,.012],[.051,-.074,.011],.014,.013,5,.623);
    g.face(0xdecead,[[-.033,.044,.019],[-.121,.093,.026],[-.176,.231,.037],
      [-.096,.173,.036],[-.042,.106,.028]]);
    g.beam(0xa1906a,[-.043,.061,.023],[-.157,.208,.037],.007,.008,4,.287);
  });
}

function soundingLine(g,j){
  tool(g,j,1,()=>{
    for(let n=0;n<3;n++){
      const at=k=>[.112*Math.sin(TAU*k/15),-.137+.17*Math.cos(TAU*k/15),-.014+.021*n];
      for(let k=0;k<15;k++)g.beam(n===0?0x875835:cord,at(k),at(k+1),.024,.024,5);
    }
    g.beam(berry,[-.104,-.192,-.029],[-.104,-.192,.06],.046,.04,6);
  });
  tool(g,j,-1,()=>{
    g.beam(cord,[0,.053,.027],[0,-.303,.018],.015,.016,6);
    g.beam(berry,[0,-.114,.026],[0,-.15,.026],.028,.029,6);
    g.loft(iron,[[-.473,.038,.038,0,.018],[-.447,.043,.043,0,.018],[-.302,.021,.021,0,.018]],7);
    g.beam(brass,[0,-.31,.018],[0,-.342,.018],.059,.058,7);
  });
  const line=u=>[(2*u-1)*hand[0],hand[1]+.031-.129*Math.sin(Math.PI*u),
    hand[2]+.042,weight(j['job-1'],j.job1,u)];
  for(let k=0;k<9;k++)g.beam(k===3?linen:cord,line(k/9),line((k+1)/9),.018,.017,5);
}

function skein(g,j) {
  tool(g,j,1,()=>{
    // Lay two sets of strands across the ball. Tuck each end into the wool.
    const x=.017,y=.093,z=.058,wool=0xf6e7ce;
    g.oval(linen,x,y,z,.067,.073,.058,8,5);
    g.detail(()=>{
      for(const s of [-1,1])for(const row of [-.02,0,.02]){
        for(let i=0;i<=5;i++){
          const a=(i/5-.5)*Math.PI;
          for(const edge of [-.01,.01]){
            const v=row+edge,r=Math.sqrt(1-(v/.066)**2);
            const u=(i===0||i===5 ? .059 : .069)*r*Math.sin(a);
            const d=(s>0?.064:.072)*r*Math.cos(a);
            const k=g.v(x+.76*u-.64*s*v,y+.69*s*u+.79*v,z+d,wool,edge<0?.39:1.22);
            if(i&&edge>0)g.quad(k-3,k-1,k,k-2);
          }
        }
      }
    });
    // One surface keeps the thread, spindle and whorl connected at a distance.
    g.loft(wood,[[-.35,.006,.006],[-.302,.011,.011],[-.286,.045,.045],
      [-.266,.049,.049],[-.252,.014,.014],[-.245,.026,.026],
      [-.224,.023,.023],[-.148,.004,.004],[.075,.004,.004]],6,(v,i)=>{
      v[0]+=.036;
      v[2]+=.075;
      if(i===2)v[5]=leather;
      if(i>4)v[5]=wool;
    });
  });
}

function healingHerbs(g,j) {
  tool(g,j,1,()=>{
    for(let i=0;i<7;i++){
      const a=TAU*i/7,x=Math.cos(a)*.139,z=.059+Math.sin(a)*.133,y=.246+.044*(i%3);
      g.beam(green,[0,-.144,.037],[x,y,z],.013,.014,4);
      g.face(tint(green,1+.22*(i%3)),[[x*.44,y*.42,z*.61],[x*1.12,y*.68,z+.028],
        [x*1.63,y*.91,z*1.24],[x*1.32,y*.611,z*.89]]);
      g.oval(i%2?berry:linen,x,y,z,.037,.036,.043,6,3);
    }
    g.beam(cord,[0,-.099,.025],[0,-.071,.029],.074,.074,7);
  });
}

function joiner(g,j){
  // A short hardwood mallet and a copper-fastened rib. The arc is bent
  // across the opposite palm so the blows meet one specific rove.
  tool(g,j,-1,()=>{
    g.beam(wood,[0,0,-.084],[0,0,.338],.031,.032,7,1.11);
    g.beam(0xb8844b,[0,-.085,.294],[0,.091,.294],.109,.112,9);
    for(const s of [-1,1])g.beam(dark,[0,s*.062,.294],[0,s*.074,.294],.112,.114,9);
  });
  tool(g,j,1,()=>{
    const point=i=>[.096-i*.079,.008*(i-2)**2,0];
    for(let i=0;i<6;i++)g.beam(0xb98046,point(i),point(i+1),.073,.049);
    for(const i of [2,4,5]){
      const [x,y]=point(i);
      g.oval(brass,x,y+.029,0,.014,.012,.016,6,4);
    }
  });
}

function seedBag(g,j){
  tool(g,j,1,()=>{
    g.loft(0xc59862,[[-.274,.104,.096,-.064,0,.631],[-.178,.166,.134,-.068,.022],
      [-.076,.151,.133,-.068,.031],[-.002,.118,.104,-.059,.037]],11,(v,k,i)=>{
      if(i%2)v[3]*=.866;
    },false);
    g.loft(leather,[[-.043,.147,.132,-.064,.038],[-.019,.142,.131,-.063,.032],
      [.016,.119,.109,-.062,.034],[.009,.104,.094,-.062,.034]],11);
    g.loft(0x845b3e,[[-.209,.158,.123,-.068,.018],[-.187,.173,.142,-.068,.022]],11,null,false);
    g.loft(0x9f4935,[[-.061,.146,.143,-.068,.034],[-.045,.148,.139,-.067,.036]],11,null,false);
    for(let i=0;i<5;i++){
      const x=-.164+i*.041;
      const z=.169-(x+.06)**2*2.35;
      g.beam(linen,[x,-.064,z],[x+.009,-.044,z],.007,.006,4);
    }
    g.beam(dark,[-.191,-.052,.037],[-.076,.032,-.011],.028,.031,5);
    g.oval(0xddac54,-.062,.014,.034,.107,.029,.091,9,4);
    g.detail(()=>{
      for(let k=0;k<13;k++){
        const a=k*2.4;
        g.oval(k%3?0xffcf69:0xd7ab5e,-.064+.067*Math.cos(a),.038,.033+.062*Math.sin(a),.011,.008,.016,5,2);
      }
    });
  });
}

const tools={haul:cordage,fish:net,mill:sieve,smelt:tongs,fletch:fletching,trade:ledger,shear:skein,gather:healingHerbs,
  build:joiner,sow:seedBag,register:roll,sound:soundingLine};
export function handTools(g,j,role) {
  if(role==='hero')for(const s of [-1,1])tool(g,j,s,()=>oar(g));
  else tools[posts[role]]?.(g,j);
}

function carryTool(b,s,pitch=0,yaw=0,roll=0) {
  const item=b['job'+s];
  grip(b,item,s);
  item.rotation.set(pitch,yaw,roll);
  item.scale.setScalar(1);
}

// At rest the elbow hangs closer to the ribs. Keep the same point of
// contact on the object so a hammer or a net stays between both hands.
function relaxedGrip(b,s,x,y,z,px,py,pz){
  reach(b,s,x,y,z,.334*px,py-.421,pz-.31);
}

// Lift the free hand from its current work. Both the wave and the
// return to the tool need a continuous path for the elbow as well.
const arm=new Quaternion(),forearm=new Quaternion(),wrist=new Quaternion();
function liftHand(b,amount,x,y,z,px,py,pz){
  if(!amount)return;
  const upper=b['arm-1'].quaternion,lower=b['elbow-1'].quaternion,palm=b['hand-1'].quaternion;
  arm.copy(upper);forearm.copy(lower);wrist.copy(palm);
  reach(b,-1,x,y,z,px,py,pz);
  upper.slerp(arm,1-amount);lower.slerp(forearm,1-amount);palm.slerp(wrist,1-amount);
}

function greeting(a,state,t) {
  const {b,p}=a,d=state.distance??20;
  const companion=state.tie==='friend'||state.tie==='courting'||state.tie==='married';
  const cool=state.tie==='parted';
  if(d>7)a.greets=false;
  if(d<=5.2&&!a.greets&&(a.attention?.focus??1)>.15){
    a.greets=true;
    a.welcomed=t;
  }
  const beat=t-(a.welcomed??-100);
  const wave=companion&&beat>=0&&beat<1.49?Math.sin(beat*Math.PI/1.49):0;
  const nod=beat>=0&&beat<.88?Math.sin(beat*Math.PI/.88):0;
  b.head.rotation.x+=nod*(cool?.066:.126);
  if(cool)b.head.rotation.y+=.16*Math.cos(t*.91);
  if(companion)b.head.rotation.z+=.082*Math.cos(t*.83);
  if(wave&&p.role!=='shepherd'&&!b['job-1'].scale.x){
    const u=sat(wave/.76);
    liftHand(b,u*u*(3-2*u),-.461,.41+.317*wave,.194+.091*Math.cos(beat*10.6),-1,-.199,-.289);
  }
}

const palm=new Vector3(),elbow=new Vector3();
function carter(b,gesture){
  // The buckle moves with the chest. Follow it while listening, then
  // turn the palm out as the hand leaves the strap. reach is pelvis-local.
  const rest=1-gesture;
  palm.set(-.097,.079,.278)
    .applyQuaternion(b.chest.quaternion).add(b.chest.position)
    .applyQuaternion(b.spine.quaternion).add(b.spine.position);
  elbow.set(-.32,-1,.322).applyQuaternion(b.chest.quaternion).applyQuaternion(b.spine.quaternion);
  reach(b,-1,palm.x*rest-.255*gesture,palm.y*rest+.211*gesture,palm.z*rest+.408*gesture,
    elbow.x*rest-.28*gesture,elbow.y*rest-gesture,elbow.z*rest-.08*gesture);
  b['hand-1'].rotation.set(-.12*rest,-.489+1.119*rest,.65*rest);
}

export function occupation(a,state,act,t) {
  const {b,p}=a;
  b['job-1'].scale.setScalar(0);b.job1.scale.setScalar(0);
  if(p.role==='hero'){
    if(state.sailing&&act==='sit')rowing(b,state,t,carryTool);
    return;
  }
  const trade=posts[a.opts.handToolRole??p.role];
  const job=state.task??(p.role==='keeper'||p.role==='pilot'?trade:null);
  if(!trade||!job||act!=='idle'&&act!=='talk')return;
  const speaking=act==='talk';
  const hold=speaking?relaxedGrip:reach;
  const attention=a.attention?.focus;
  const distant=attention==null?sat(((state.distance??10)-2.21)/3.71):1-attention;
  const busy=speaking?0:distant*(.65+.35*Math.sin(t*.833));
  // Hold the net, spindle or fletching low while listening. A speaker
  // can lift it on a phrase without resuming the whole work cycle.
  const breath=Math.sin(t*2.031);
  const work=speaking?.163*breath+.46*(a.voice?.gesture??0):Math.sin(t*4.219);
  b.root.position.x+=(speaking?.006:.019)*Math.sin(t*1.412);
  b.head.rotation.x+=.381*busy+.027*breath;
  if(!speaking)b.head.rotation.y+=.136*Math.sin(t*1.271)*distant;
  b.spine.rotation.x+=.046*busy;
  if(job==='seek'){
    b.head.rotation.y+=.264*Math.sin(t*1.84)*distant;
    reach(b,1,.194,.068,.143,1,-.072,-.417);
  }else if(job===trade){
    switch(job){
      case 'haul':
        if(speaking)reach(b,1,.291,.102+.019*breath,.282,.27,-1,-.95);
        else reach(b,1,.283,.228+.027*breath,.314,1,-.616,-.372);
        carryTool(b,1,.069,-.181,.021);
        if(speaking&&a.voice?.phrase)carter(b,a.voice.gesture);
        else if(speaking){
          const beat=sat(.247+.837*Math.sin(1.683*t-.56));
          const gesture=state.reduced?0:beat*beat*(3-2*beat);
          reach(b,-1,-.081-.174*gesture,.384-.173*gesture+.021*breath,
            .199+.209*gesture,-.28,-1,-.08);
          b['hand-1'].rotation.y=-.22-.269*gesture;
        }
        else{
          arms(b,-1,-.216-.111*breath,-.926,.164,.114);
          liftHand(b,distant,.154,.186+work*.054,.331,-1,-.496,-.213);
        }
        break;
      case 'fish':
        for(const s of [-1,1]){
          hold(b,s,s*(.224+work*.043),.319+.063*s*work,.431-.031*breath,s,-.46,-.05);
          carryTool(b,s);
        }
        break;
      case 'mill':
        hold(b,1,.209+work*.037*busy,.248,.413,1,-.663,-.264);
        carryTool(b,1,.093*work*busy,0,.054*breath);
        if(!speaking)reach(b,-1,-.058,.337+.032*work,.405+.096*Math.sin(t*3.3),-1,-.231,-.202);
        break;
      case 'smelt': {
        const strike=busy*sat(.5+.55*Math.sin(t*4.871));
        const drop=speaking?.073:0;
        hold(b,1,.188,.221-drop,.456,1,-.712,-.064);
        carryTool(b,1);
        hold(b,-1,-.155,.366+.228*strike-drop,.128,-1,-.53,-.063);
        carryTool(b,-1,-.98*strike,.174,0);
        break;
      }
      case 'build': {
        const lift=(.5+.5*Math.cos(t*4.819))**.603;
        const beat=distant*(speaking?0:1);
        hold(b,1,.188,.133,.426,1,-.791,-.306);
        carryTool(b,1);
        hold(b,-1,-.255+.198*beat,.146+(.143+.136*lift)*beat,.134,-1,-.53,-.063);
        carryTool(b,-1,.713*(1-beat)-.92*lift*beat,.039*beat,0);
        break;
      }
      case 'sow': {
        const scoop=.5+.5*Math.cos(t*2.414),lift=Math.sin(t*2.414);
        hold(b,1,.207,.219+.02*breath,.367,1,-.79,-.242);
        carryTool(b,1,.064,.115,.047*breath);
        if(!speaking)reach(b,-1,.127-.521*scoop,.261+.156*lift+.059*scoop,
          .411+.134*scoop,-1,-.471,-.106);
        break;
      }
      case 'fletch':
        hold(b,1,.161,.219,.391,1,-.54,-.27);
        carryTool(b,1,0,-.061,.089);
        // Keep the thread above the arrow as it crosses the feathers.
        hold(b,-1,-.173,.312+.042*work,.316+.026*breath,-1,-.33,-.297);
        carryTool(b,-1,speaking?.123*work:.271*Math.cos(t*4.219),0,0);
        break;
      case 'trade':
        hold(b,1,.227,.144+.016*breath,.327,1,-.746,-.142);
        carryTool(b,1,.061,-.096,.042);
        if(!speaking)reach(b,-1,.059,.303+.029*work,.34+.061*breath,-1,-.663,-.196);
        break;
      case 'register':{
        const y=.164+.015*breath;
        hold(b,1,.226,y,.335,1,-.729,-.093);
        carryTool(b,1);
        const show=speaking?1:sat((.43-busy)*4);
        hold(b,-1,.051-.211*show+.036*work,y+.197+.096*show+.002*breath,
          .366+.09*Math.sin(1.249*t),-1,-.314,-.134);
        carryTool(b,-1,.038*work,.134*breath,show*.211);
        break;
      }
      case 'sound':{
        const listen=state.reduced?0:sat(.391+.631*Math.sin(t*1.086));
        const pull=state.reduced?0:(1-listen)*Math.sin(t*3.113);
        b.head.rotation.z-=.162*listen;
        b.head.rotation.y+=.371*listen;
        b.head.rotation.x-=.156*listen;
        hold(b,1,.31+.036*pull,.219-.081*pull+.036*listen,.359,1,-.68,-.153);
        hold(b,-1,-.212-.068*pull,.29+.133*pull+.112*listen,.438,-1,-.608,-.093);
        carryTool(b,1,.041,.017,.024*pull);
        carryTool(b,-1,-.033,.019,.081*pull);
        break;
      }
      case 'shear':
        if(speaking&&a.voice?.phrase&&p.identity==='oda'){
          // Support the skein by the ribs. The thread hangs below it.
          const stroke=a.voice.gesture;
          hold(b,1,.259-.033*stroke,.158+.008*breath+.031*stroke,.33+.028*stroke,1,-.71,-.014);
          carryTool(b,1,.016,-.079,.021*breath);
        }else{
          hold(b,1,.339,.298+.087*work,.371,1,-.71,-.014);
          carryTool(b,1,.06,-.079,.126*breath);
        }
        break;
      case 'gather':
        hold(b,1,.17,.161,.346,1,-.716,-.115);
        carryTool(b,1,.011,-.041,.138*breath);
        if(!speaking)reach(b,-1,.051,.354+.089*breath,.49+.036*work,-1,-.395,-.113);
        break;
    }
  }
  if(!speaking)greeting(a,state,t);
}
