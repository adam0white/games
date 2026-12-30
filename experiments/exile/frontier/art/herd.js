import { contactTime } from './swing.js';
import { boar, boarMotion, boarData, braceBoar } from './boar.js';
import { Form, TAU, sat, lerp, tint, mix, random, weight } from './forms.js';
import { brass, linen } from './cloth.js';
import { horse } from './mount.js';
import { rig, motion } from './rig.js';
import { mountCycle, mountStep, mountExpression, holdReins, grazes } from './equitation.js';
import { quadrupedStance } from './footing.js';
import { frameStep, stridePhase, transition } from './gait.js';
import { weathering } from './weathering.js';

const coal=0x211f1d, bone=0xd2b986, cream=0xead4ac;
// The main joints of one side, read from shoulder to fetlock. Hocks and
// carpi bend in opposite directions. Each pair of hooves is solved separately.
const herd = {
  boar:boarData,
  horse: {
    coats:[0x805039,0x743724,0x3e2c28,0xaba99b,0xb17a47,0x613625],
    origin:1.08,front:[.194,1.15,.555,.517,.599,.157,.553],back:[.184,1.175,-.613,.492,-.742,.155,-.668],
    neck:[1.141,.415],head:[1.78,.947],tail:[1.292,-.877],tip:[.915,-1.167],
    step:.79,hoof:.079,radius:2.15
  },
  deer: {
    coats:[0xab6737,0xa2633d,0x995b35,0x804a2f],
    origin:.786,front:[.117,.838,.373,.366,.392,.103,.377],back:[.119,.860,-.422,.383,-.510,.107,-.471],
    neck:[.862,.267],head:[1.387,.551],tail:[.956,-.597],tip:[.895,-.699],
    step:.57,hoof:.061,radius:1.54
  },
  sheep: {
    coats:[0xe9dfbe,0xf0e1bd,0xd4c4a3,0x75635b],
    origin:.551,front:[.131,.548,.279,.231,.312,.090,.294],back:[.131,.579,-.285,.252,-.380,.093,-.314],
    neck:[.563,.221],head:[.836,.441],tail:[.647,-.471],tip:[.563,-.536],
    step:.345,hoof:.04,radius:1.09
  },
  wolf: {
    coats:[0x665953,0x948679,0x463f39,0x7b7167],
    origin:.537,front:[.092,.631,.271,.274,.324,.082,.358],back:[.094,.619,-.289,.266,-.468,.074,-.352],
    neck:[.613,.297],head:[.766,.553],tail:[.603,-.414],tip:[.406,-.679],
    step:.456,hoof:.059,radius:1.32
  }
};

// Sweep an ellipse down a curved centreline in the sagittal plane. Rows:
// x,y,z, lateral radius, profile radius, tint, joint. The same curve draws a
// neck, aligned with the spine, and the bent leg below it.
export function sweep(g,c,rows,n=10,detail) {
  let prev;
  for(let i=0;i<rows.length;i++) {
    const [x,y,z,w,h,f=1,joint]=rows[i], before=rows[Math.max(0,i-1)], after=rows[Math.min(i+1,rows.length-1)];
    const dy=after[1]-before[1], dz=after[2]-before[2], l=Math.hypot(dy,dz)||1;
    const at=g.xyz.length/3;
    for(let k=0;k<n;k++){
      const a=TAU*k/n, u=Math.sin(a),v=Math.cos(a);
      const q=[x+u*w, y-dz/l*v*h, z+dy/l*v*h, f*(1-dz/l*v*.15),joint];
      if(detail)detail(q,i,k,u,v);
      g.v(q[0],q[1],q[2],q[5]??c,q[3],q[4]);
    }
    if(i)g.stitch(prev,at,n);
    else g.cap(at,n,false);
    prev=at;
  }
  g.cap(prev,n,true);
}

function leg(g,j,data,c,r,front,s,kind) {
  const [x0,y0,z0,y1,z1,y2,z2]=front?data.front:data.back;
  const x=x0*s, side=(front?'f':'b')+s, upper=j[side], lower=j[side+'k'], foot=j[side+'p'];
  const horse=kind==='horse', deer=kind==='deer'||kind==='ibex', sheep=kind==='sheep';
  const base=front?j.front:j.back;
  const thick=horse?(front?.127:.169):kind==='boar'?(front?.131:.139):deer?.082:sheep?.069:.098;
  const thin=horse?.042:kind==='boar'?.039:deer?.023:.031;
  const h=y0-y1, bend=front?-1:1;
  const coat=sheep?mix(coal,c,.085):c;
  const sock=horse&&r()>.58?0xe7d6b7:kind==='wolf'?mix(c,cream,.55):kind==='dog'?cream:mix(coat,coal,.56);
  g.bind=upper;
  sweep(g,coat,[
    [x*.947,y0+.25*h,z0,thick*.287,thick*.348,.9,weight(base,upper,.66)],
    [x,y0+.127*h,z0,thick*.761,thick*.932,.93,weight(base,upper,.45)],
    [x,y0-.03*h,z0,thick,thick*1.29],
    [x,y0-.37*h,z0+bend*h*.142,thick*.84,thick*1.12,.96],
    [x,y0-.67*h,lerp(z0,z1,.65)+bend*h*.074,thin*1.53,thin*2.04,.87],
    [x,y1+.041,z1,thin*1.26,thin*1.54,.88,weight(upper,lower,.18)],
    [x,y1,z1,thin*1.36,thin*1.52,.85,weight(upper,lower,.5)],
    [x,y1-.029,z1,thin*1.12,thin*1.25,.87,weight(upper,lower,.87)]
  ],8);
  g.bind=lower;
  sweep(g,mix(coat,coal,.24),[[x,y1+.010,z1,thin*1.21,thin*1.34],
    [x,lerp(y1,y2,.64),lerp(z1,z2,.64),thin*.85,thin*.98],
    [x,y2,z2,thin*1.11,thin*1.21,.82,weight(lower,foot,.41)]],7);
  sweep(g,sock,[[x,lerp(y1,y2,.67),lerp(z1,z2,.67),thin*.91,thin*1.08],
    [x,y2,z2,thin*1.146,thin*1.301,.97,weight(lower,foot,.461)],
    [x,y2*.57,z2+data.hoof*.68,thin*1.167,thin*1.184,.93,foot]],7);
  g.bind=foot;
  if(kind==='wolf'||kind==='dog') {
    g.oval(sock,x,.041,z2+.043,.057,.043,.082,8,4);
    for (let k=-1;k<=1;k++)g.oval(tint(sock,.73),x+.027*k,.026,z2+.094,.019,.021,.037,5,3);
  } else if(kind==='boar'){
    for(const side of [-1,1]){
      const u=x+side*.023;
      g.loft(0x322824,[[.003,.023,.056,u,z2+.049],[.027,.026,.051,u,z2+.034],
        [.054,.021,.037,x+side*.019,z2+.008]],7);
      g.beam(0x433631,[u,.105,z2-.014],[u,.064,z2-.057],.021,.024,6,.185);
    }
  } else {
    const w=data.hoof;
    g.loft(mix(coal,stoneHoof,.26),[[.004,w*.892,w*1.14,x,z2+w,.81],
      [y2*.193,w*.916,w*1.091,x,z2+w],[y2*.621,w*.727,w*.795,x,z2+w*.55]],8);
    if(horse)g.detail(()=>{
      g.loft(tint(sock,.682),[[.084,.058,.066,x,z2+.046],[.109,.056,.061,x,z2+.035]],8);
      g.loft(coal,[[.004,.072,.091,x,z2+w],[.019,.073,.089,x,z2+w]],8);
      for(let i=-1;i<=1;i++){
        const u=x+i*.027;
        g.face(sock,[[u-.02,.142,z2-.026],[u+.019,.172,z2-.034],[u,.089,z2-.039]]);
      }
    });
    else g.beam(coal,[x,.006,z2+w*2.147],[x,y2*.529,z2+w*1.419],.006,.008);
  }
}
const stoneHoof=0x715749;

function deer(g,j,c,o,r) {
  const light=mix(cream,c,.181);
  g.bind=j.root;
  sweep(g,c,[[0,.818,-.650,.074,.103,.91,j.back],[0,.808,-.532,.189,.206,1,j.back],
    [0,.793,-.388,.213,.248,.99,j.back],[0,.761,-.122,.197,.184],
    [0,.757,.147,.198,.223],[0,.792,.344,.182,.254,1,j.front],
    [0,.856,.452,.088,.139,.86,j.front]],12);
  g.bind=j.neck;
  sweep(g,c,[[0,.823,.278,.154,.199,.93,j.front],[0,1.011,.381,.123,.177],
    [0,1.181,.433,.090,.147],[0,1.381,.534,.083,.104,.95,weight(j.neck,j.head,.4)]],10);
  g.beam(light,[0,.956,.517],[0,1.339,.625],.077,.054,6,.771);
  g.bind=j.head;
  sweep(g,c,[[0,1.399,.458,.063,.063],[0,1.382,.550,.111,.119],
    [0,1.359,.645,.092,.088],[0,1.308,.771,.062,.065],[0,1.297,.804,.038,.044]],10);
  g.oval(light,0,1.268,.755,.059,.041,.079,7,4);
  g.oval(coal,0,1.313,.814,.047,.031,.031,8,4);
  for(const s of [-1,1]){
    g.oval(light,s*.086,1.391,.639,.025,.034,.037,6,4);
    g.oval(coal,s*.099,1.394,.649,.019,.022,.028,7,5);
    g.oval(linen,s*.114,1.404,.658,.005,.005,.005,5,3);
    g.beam(c,[s*.061,1.433,.516],[s*.138,1.524,.458],.079,.085,7,1.51);
    g.beam(c,[s*.138,1.524,.458],[s*.193,1.636,.426],.128,.114,7,.089);
    g.face(light,[[s*.087,1.464,.552],[s*.186,1.609,.442],[s*.143,1.522,.519]]);
    if(o.sex!=='female' && o.antlers!==false) {
      g.beam(bone,[s*.062,1.446,.583],[s*.127,1.631,.567],.044,.046,7,.809);
      g.beam(bone,[s*.127,1.631,.567],[s*.205,1.786,.442],.037,.037,6,.61);
      g.beam(bone,[s*.205,1.786,.442],[s*.158,1.917,.437],.025,.025,6,.087);
      g.beam(bone,[s*.116,1.602,.574],[s*.163,1.683,.699],.025,.026,6,.101);
      g.beam(bone,[s*.171,1.719,.501],[s*.291,1.873,.550],.024,.024,6,.104);
    }
  }
  g.bind=j.tail;
  g.beam(light,[0,.971,-.578],[0,.885,-.753],.109,.095,8,.331);
  g.bind=j.back;
  for(const s of [-1,1]) for(let k=0;k<8;k++){
    const z=-.459+r()*.301,y=.812+.113*r();
    const x=.203*Math.sqrt(Math.max(.4,1-((y-.801)/.239)**2));
    g.oval(light,s*(x-.018),y,z,.026,.013,.017,6,3);
  }
}

function sheep(g,j,c,o,r) {
  const black=mix(coal,c,.059);
  g.bind=j.root;
  g.oval(c,0,.532,-.02,.228,.242,.451,12,8);
  // Overlapping facets on the fleece, avoiding dozens of independent meshes.
  for(let i=0;i<6;i++) {
    const t=i/5;
    g.bind=j.fleece;
    for(let k=0;k<7;k++){
      const angle=k*.691-.523+.16*(i%2)+.12*r(), hw=.115+.053*Math.sin(t*Math.PI);
      g.oval(tint(c,.886+.228*r()),hw*Math.cos(angle),.531+.166*Math.sin(angle),t*.717-.371+.041*r(),
        .129,.130,.133,6,4,r());
    }
  }
  g.bind=j.neck;
  g.oval(c,0,.723,.317,.174,.209,.155,8,5);
  g.bind=j.head;
  sweep(g,black,[[0,.863,.357,.094,.090],[0,.843,.435,.128,.129],[0,.808,.515,.121,.096],
    [0,.712,.615,.069,.075],[0,.699,.652,.054,.043]],9);
  g.oval(c,0,.930,.416,.119,.073,.104,8,5);
  g.oval(coal,0,.712,.65,.054,.030,.028,6,4);
  for(const s of [-1,1]){
    g.oval(0xb59857,s*.103,.851,.541,.021,.022,.025,7,4);
    g.oval(coal,s*.119,.850,.551,.011,.007,.019,6,4);
    if(o.blueEar){
      g.oval(coal,s*.11,.852,.561,.015,.014,.011,7,4);
      g.oval(linen,s*.109,.857,.57,.004,.004,.004,5,3);
    }
    g.beam(black,[s*.079,.885,.426],[s*.211,.843,.381],.065,.079,7,1.054);
    g.beam(black,[s*.211,.843,.381],[s*.243,.801,.378],.060,.081,7,.287);
    if(o.horns) {
      const at=t=>[s*(.129+.067*t),.887+.122*Math.cos(t*4.81),.411-.121*Math.sin(t*4.81)];
      for(let k=0;k<7;k++)g.beam(bone,at(k/7),at((k+1)/7),.081-.008*k,.081-.008*k,7,.867);
    }
  }
  if(o.blueEar){
    // Tied to the ear, so she keeps the knot after shearing.
    g.beam(0x195ba8,[.162,.859,.397],[.212,.842,.381],.092,.103,7);
    g.beam(0x216fd4,[.212,.839,.412],[.275,.719,.421],.066,.025,0,.65);
    g.beam(0x369fe9,[.201,.834,.419],[.217,.694,.466],.055,.023,0,.83);
    g.oval(0x459ce3,.212,.856,.422,.042,.041,.042,7,4);
    g.oval(brass,.218,.853,.46,.015,.015,.012,6,4);
  }
  g.bind=j.tail;
  g.beam(c,[0,.668,-.442],[0,.439,-.558],.122,.123,7,.561);
}

function wolf(g,j,c) {
  const under=mix(c,cream,.669), guard=mix(c,coal,.447);
  g.bind=j.root;
  sweep(g,c,[[0,.543,-.435,.062,.105,.77,j.back],[0,.532,-.305,.143,.174,1,j.back],
    [0,.536,-.127,.143,.143],[0,.529,.053,.159,.184],[0,.531,.185,.177,.225,1,j.front],
    [0,.576,.304,.152,.207,.95,j.front],[0,.599,.375,.101,.113,.95,j.front]],11);
  g.bind=j.neck;
  sweep(g,c,[[0,.543,.166,.144,.171,.96,j.front],[0,.622,.287,.191,.233],
    [0,.711,.366,.176,.209],[0,.781,.495,.111,.122,1,weight(j.neck,j.head,.433)]],10);
  g.beam(guard,[0,.776,.300],[0,.676,-.043,j.root],.132,.087,7,.415);
  for (const s of [-1,1]) {
    for(let k=0;k<4;k++) {
      g.beam(tint(guard,1.08+k*.114),[s*.071,.824-.082*k,.384],[s*(.169+.016*k),.787-.129*k,.256],
        .156,.139,6,.077);
    }
    g.beam(under,[s*.055,.735,.523],[s*.037,.372,.318],.132,.128,7,.381);
  }
  g.bind=j.head;
  sweep(g,c,[[0,.804,.405,.095,.087],[0,.803,.486,.145,.156],[0,.784,.589,.138,.125],
    [0,.732,.668,.083,.077],[0,.701,.794,.056,.048]],10);
  g.bind=j.jaw;
  g.oval(under,0,.673,.675,.072,.051,.124,8,4);
  g.bind=j.head;
  g.oval(coal,0,.718,.794,.059,.037,.043,7,4);
  for(const s of [-1,1]){
    g.loft(guard,[[.829,.071,.056,s*.099,.505],[.922,.057,.044,s*.111,.469],
      [1.024,.006,.005,s*.128,.429]],7);
    g.face(mix(c,0x9e5647,.538),[[s*.078,.883,.548],[s*.122,.988,.465],[s*.153,.893,.535]]);
    g.beam(under,[s*.076,.725,.664],[s*.167,.735,.521],.101,.116,7,.62);
    g.beam(under,[s*.169,.735,.524],[s*.189,.678,.442],.059,.063,6,.134);
    g.oval(coal,s*.076,.807,.659,.031,.022,.021,7,4);
    g.oval(0xefad48,s*.077,.808,.673,.016,.013,.012,7,4);
    g.oval(coal,s*.078,.809,.682,.008,.009,.006,5,3);
    g.beam(guard,[s*.043,.826,.672],[s*.113,.844,.613],.023,.032,6,1.28);
  }
  g.bind=j.tail;
  sweep(g,guard,[[0,.611,-.403,.052,.047],[0,.527,-.613,.087,.092],
    [0,.312,-.753,.079,.087,1,weight(j.tail,j.tip,.664)],[0,.229,-.848,.035,.028,.91,j.tip],
    [0,.211,-.893,.003,.004,.85,j.tip]],8);
}

function dog(g,j,c) {
  const cream=0xf0dfbe, tan=0xc0844c;
  g.bind=j.root;
  sweep(g,c,[[0,.502,-.411,.068,.091,.85,j.back],[0,.509,-.292,.152,.167,1,j.back],
    [0,.499,-.066,.149,.169],[0,.519,.161,.167,.207,.88,j.front],
    [0,.552,.292,.127,.159,.94,j.front]],10);
  g.bind=j.neck;
  sweep(g,cream,[[0,.494,.169,.142,.175,.89,j.front],[0,.554,.272,.169,.194],
    [0,.692,.337,.128,.142],[0,.737,.393,.105,.117]],10);
  g.beam(0x924733,[0,.649,.325],[0,.713,.372],.305,.329,10,.919);
  g.oval(brass,0,.559,.472,.033,.044,.012,6,4);
  g.bind=j.head;
  sweep(g,c,[[0,.759,.327,.068,.061],[0,.779,.426,.145,.133],
    [0,.759,.516,.133,.132],[0,.713,.613,.077,.067]],10);
  g.oval(cream,0,.710,.601,.073,.058,.117,9,5);
  g.oval(coal,0,.717,.694,.048,.029,.036,8,4);
  g.face(cream,[[0,.918,.437],[-.033,.814,.583],[-.018,.721,.638],[.029,.724,.638],[.043,.814,.577]]);
  for(const s of [-1,1]){
    g.oval(tan,s*.084,.712,.582,.049,.047,.036,8,4);
    g.oval(coal,s*.073,.779,.607,.026,.024,.019,8,5);
    g.oval(0x925835,s*.073,.777,.619,.018,.018,.012,7,4);
    g.oval(coal,s*.071,.778,.628,.012,.013,.011,7,4);
    g.oval(cream,s*.075,.784,.633,.006,.006,.007,5,3);
    g.beam(tan,[s*.061,.822,.592],[s*.094,.824,.564],.022,.023,6);
    g.bind=j['ear'+s];
    g.beam(c,[s*.083,.852,.426],[s*.146,.959,.398],.117,.124,7,.54);
    g.beam(c,[s*.143,.953,.401],[s*.17,.843,.496],.084,.113,7,.231);
    g.bind=j.head;
  }
  g.bind=j.jaw;
  g.oval(cream,0,.652,.599,.061,.036,.086,8,4);
  g.oval(0xc4736c,0,.674,.688,.038,.023,.062,8,4);
  g.bind=j.tail;
  sweep(g,c,[[0,.549,-.354,.048,.063],[0,.508,-.521,.061,.068],[0,.491,-.698,.059,.061,.98,j.tip]],8);
  g.bind=j.tip;
  g.beam(cream,[0,.486,-.671],[0,.537,-.839],.134,.122,7,.205);
}
herd.dog={coats:[0x302928,0x342e2d,0x382c27],origin:.506,
  front:[.087,.559,.226,.233,.285,.082,.319],back:[.081,.557,-.228,.259,-.361,.078,-.308],
  neck:[.504,.196],head:[.745,.429],tail:[.549,-.354],tip:[.508,-.521],step:.433,hoof:.058,radius:1.18};
const build={horse,deer,sheep,wolf,dog,boar};

export function quadruped(group,kind,o,data=herd[kind]) {
  if(!data) throw new Error('Unknown Exile animal: '+kind);
  const r=random(o.seed??kind), young=kind==='boar'&&o.juvenile;
  const c=o.color??(young?0xb4773e:data.coats[Math.floor(r()*data.coats.length)]);
  const g=new Form(true), {add,ids:j,bones,bind}=rig(), legs=[];
  add('root',null,0,data.origin,0);
  add('front','root',0,data.front[1],data.front[2]);
  add('back','root',0,data.back[1],data.back[2]);
  add('neck','front',0,...data.neck);
  add('head','neck',0,...data.head);
  add('jaw','head',0,...data.head);
  if(kind==='horse')for(const s of [-1,1]){
    add('ear'+s,'head',s*.078,1.905,.924);
    add('eye'+s,'head',s*.139,1.797,1.099);
    if(o.saddled!==false&&!o.draft)add('rein'+s,'front',s*.092,1.747,.328);
  }
  if(kind==='sheep')add('fleece','root',0,data.origin,0);
  if(kind==='boar') {
    add('bristles','front',0,.872,.262);
    add('eyes','head',0,.654,.714);
    for(const s of [-1,1])add('ear'+s,'head',s*.108,.747,.491);
  }
  if(kind==='dog')for(const s of [-1,1])add('ear'+s,'head',s*.083,.852,.426);
  add('tail','back',0,...data.tail);
  add('tip','tail',0,...data.tip);
  if(kind==='horse')add('switch','tip',0,.582,-1.167);
  for(const front of [true,false])for(const s of [-1,1]){
    const [x,y,z,k,l,f,h]=front?data.front:data.back, key=(front?'f':'b')+s;
    add(key,front?'front':'back',s*x,y,z);
    add(key+'k',key,s*x,k,l);
    add(key+'p',key+'k',s*x,f,h);
    const a=Math.hypot(y-k,l-z), b=Math.hypot(k-f,h-l);
    legs.push({front,s,y,z,f,h,a,b,hip:bones[key],knee:bones[key+'k'],foot:bones[key+'p'],
      u:Math.atan2(l-z,y-k),v:Math.atan2(h-l,k-f)});
    leg(g,j,data,c,r,front,s,kind);
  }
  const draw=data.draw??build[kind];
  draw(g,j,c,o,r,sweep);
  const mesh=bind(group,g,[0,data.origin,0],data.radius,1.77);
  if(young)mesh.scale.set(.584,.603,.526);
  const animal={update:moveHerd,group,mesh,kind,b:bones,data,legs,young,offset:r()*TAU,sheared:o.sheared,draft:o.draft};
  motion(group,animal);
  moveHerd(animal,{});
}

function stepLeg(leg,span,lift,duty,phase,dy) {
  const {y,z,f,h}=leg;
  const contact=phase<=duty, swing=contact?0:(phase-duty)/(1-duty);
  const reach=contact?phase/duty:swing*swing*(2*swing-3)+1;
  const dz=h-z+span*(.50-reach), down=y-f+dy-lift*Math.sin(swing*Math.PI);
  solveLeg(leg,dz,down,.291*Math.min(1,lift*6)*Math.sin(swing*TAU));
}

function solveLeg(leg,dz,down,toe) {
  const {front,hip,knee,foot,a,b,u,v}=leg;
  const d=Math.min(a+b,Math.max(Math.abs(a-b)+.001,Math.hypot(down,dz)));
  const theta=Math.atan2(dz,down);
  const delta=Math.acos(Math.max(-1,Math.min(1,(d*d+a*a-b*b)/(2*d*a))))*(front?1:-1);
  const flex=Math.acos(Math.max(-1,Math.min(1,(d*d+b*b-a*a)/(2*d*b))))*(front?-1:1);
  hip.rotation.x=u-theta-delta;
  knee.rotation.x=v-theta-flex-hip.rotation.x;
  foot.rotation.x=toe-hip.rotation.x-knee.rotation.x;
}

function moveHerd(actor,state) {
  const {kind,data,b,offset,legs}=actor;
  const action=state.action??'idle', time=state.time??0, t=time+offset;
  const speed=Math.abs(state.speed??(action==='walk'?1.57:action==='run'?5.77:0));
  const horse=kind==='horse';
  const graze=action==='graze'||action==='eat'||action==='root'||horse&&action==='idle'&&grazes(actor,state,t,speed);
  const down=action==='fall'||action==='dead'||action==='sleep';
  const move=sat(speed/1.07), gallop=sat((speed-3)/3);
  const rate=1.05+gallop*.365,duty=.60-.254*gallop;
  const pace=kind==='boar'?
    Math.min(4.38,Math.max(1.42,speed*duty/.559))*(actor.young?1.263:1):rate*Math.sqrt(.79/data.step);
  const span=Math.min(data.step*1.32,speed/pace*duty*(actor.young?1.73:1));
  const dt=frameStep(actor,state),rider=horse&&state.rider?motion(state.rider):null;
  // A rider halfway down can still hold the reins after the horse
  // resumes advancing its own stride.
  const shared=state.advanceStride?null:rider?.horseStride;
  const cycle=horse?(shared??mountCycle(actor,state,speed,dt)):null;
  const phase=cycle?.phase??stridePhase(actor,time,dt,pace,move);
  const y=cycle?.y??Math.cos(phase*TAU*2)*move*.059*data.origin;
  const rest=kind==='boar'?transition(actor,'rest',action==='sleep'||action==='wallow',dt,.536):0;
  const fall=down&&!(kind==='boar'&&action==='sleep')?sat(state.phase??1):rest;
  b.root.position.y=data.origin+y-.754*fall*data.origin;
  b.root.rotation.set(0,0,1.52*fall);
  b.front.rotation.x=horse?0:.024*move*Math.sin(phase*TAU);
  b.back.rotation.x=-b.front.rotation.x;
  b.neck.rotation.set(.028*Math.sin(t*2)+.094*move*Math.cos(phase*TAU*2),.144*Math.sin(t*.915)*(1-move),.015*Math.sin(t*2));
  b.head.rotation.set(.041*Math.sin(t*1.735),.098*Math.sin(t*1.238),.063*Math.sin(t*.97));
  b.jaw.rotation.x=.039+.031*Math.sin(t*6.343);
  b.tail.rotation.set(.046+.112*Math.sin(t*3.21)+.159*move,.286*Math.sin(t*2.56),.113*Math.sin(t*2.361));
  b.tip.rotation.set(.167+.147*Math.sin(t*3.21+.71),.27*Math.sin(t*2.71+.9),.013*Math.sin(t*2.93));
  b.neck.position.y=data.neck[0]-data.front[1];
  b.neck.position.z=data.neck[1]-data.front[2];
  const feed=transition(actor,'feed',graze,dt,.581);
  if(horse)mountExpression(actor,state,cycle,t,feed,fall);
  else if(feed>0&&kind!=='boar') {
    const deer=kind==='deer', sheep=kind==='sheep';
    b.neck.position.z+=feed*(deer?.166:sheep?.070:0);
    b.neck.position.y-=feed*(deer?.032:sheep?.022:0);
    b.neck.rotation.x=lerp(b.neck.rotation.x,(deer?2.087:sheep?1.732:1.687)+.016*Math.sin(t*2.494),feed);
    b.head.rotation.x=lerp(b.head.rotation.x,(deer?-.904:sheep?-.835:-.651)+.043*Math.sin(t*4.71),feed);
  }
  if(kind==='sheep'){
    b.fleece.scale.setScalar((state.sheared??actor.sheared)?0:1);
    const greet=transition(actor,'greet',action==='nuzzle',dt,.36);
    b.neck.rotation.x-=greet*.31;
    b.head.rotation.x-=greet*(.44+(state.reduced?0:.1*Math.sin(t*4)));
    b.head.rotation.z+=greet*.22;
  }
  if(action==='strike'||action==='attack') {
    const f=contactTime(state.phase??.5,state.contactPhase??.5);
    const lunge=Math.sin(Math.PI*f)**4;
    b.neck.rotation.x+=.328*lunge;
    b.head.rotation.x-=.262*lunge;
    b.jaw.rotation.x+=.37*lunge;
    b.root.position.z=.125*lunge;
  } else b.root.position.z=0;
  const rushing=kind==='boar'&&(action==='warn'||action==='charge');
  if(rushing)braceBoar(b,action,sat(state.phase??0),phase);
  let contacts=0,feet=0;
  for (const leg of legs) {
    if(horse){
      const step=mountStep(leg,cycle,solveLeg);
      // Phase wraps to zero when the sole lands. Switching from the free
      // horse to the rider's clock must not create an extra footfall.
      if(dt>0&&speed>.35&&cycle===leg.lastStride&&leg.lastStep-step>.5){
        contacts++;feet|=1<<((leg.front?0:2)+(leg.s>0?1:0));
      }
      leg.lastStride=cycle;leg.lastStep=step;
      continue;
    }
    const stagger=leg.front ? 0 : .238+.139*gallop;
    const beat=(phase+stagger+(leg.s===1?.5-.227*gallop:0))%1;
    const dy=rushing?b.root.position.y-data.origin-b.root.rotation.x*leg.h:y;
    stepLeg(leg,span,move*data.step*(.166+.211*gallop),duty,beat,dy);
  }
  if(kind==='boar')boarMotion(actor,state,action,t,move,feed,fall,rest,phase);
  if((kind==='horse'&&!down||kind==='boar')&&state.ground)quadrupedStance(actor,state);
  if(horse){actor.group.userData.hooves=contacts;actor.group.userData.hoofFeet=feet;holdReins(actor,state,rider);}
  if(kind==='horse'||kind==='boar')weathering(actor,state);
  if(kind==='dog') {
    const listening=action==='listen'||action==='gate';
    const bow=transition(actor,'bow',action==='bow',dt,.28);
    const ears=transition(actor,'ears',listening,dt,.3);
    const gate=transition(actor,'gate',action==='gate',dt,.21);
    const sniff=transition(actor,'sniff',action==='sniff',dt,.31);
    const seat=transition(actor,'seat',action==='sit'||listening,dt,.338);
    const bark=transition(actor,'bark',action==='bark',dt,.176);
    const wag=lerp(Math.sin(t*8.642),Math.sin(t*15.5),bark);
    b.tail.rotation.set(lerp(.321+.159*Math.sin(t*8),.688,seat),.79*wag,0);
    b.tip.rotation.y=.214*Math.sin(t*9.652);
    b.jaw.rotation.x=lerp(lerp(.136+.089*Math.sin(t*7.981),.003,sniff),.254*(1+Math.sin(t*13)),bark);
    b.head.rotation.z=.141*Math.sin(t*1.631)+.24*seat;
    for(const s of [-1,1])b['ear'+s].rotation.set(.117*Math.sin(t*4.116+s),0,.31*Math.sin(t*2.74+s));
    b.neck.rotation.x=lerp(b.neck.rotation.x,1.486+.029*Math.sin(t*7.713),sniff);
    b.head.rotation.x=lerp(b.head.rotation.x,-.626,sniff);
    b.head.rotation.y=lerp(b.head.rotation.y,.489*Math.sin(t*3.264),sniff);
    b.neck.position.z+=.104*sniff;
    b.neck.rotation.x=lerp(b.neck.rotation.x,-.17-.11*Math.sin(t*13),bark);
    if(bow>0) {
      // Play bow. Keep the hind paws planted and reach forward with
      // both front paws as the shoulders drop.
      const pitch=.53*bow,c=Math.cos(pitch),s=Math.sin(pitch);
      b.root.position.y-=.112*bow;
      b.root.rotation.x=pitch;
      b.head.rotation.x-=.7*bow;
      b.tail.rotation.y=lerp(b.tail.rotation.y,1.04*Math.sin(t*16),bow);
      for(const leg of legs){
        const z=leg.z*c+(leg.y-data.origin)*s;
        const y=b.root.position.y+(leg.y-data.origin)*c-leg.z*s;
        solveLeg(leg,leg.h+(leg.front?.27*bow:0)-z,y-leg.f,0);
        leg.hip.rotation.x-=pitch;
      }
    }
    if(seat>0) {
      b.root.position.y=lerp(b.root.position.y,.347,seat);
      b.root.rotation.x=lerp(b.root.rotation.x,-.705,seat);
      b.neck.rotation.x=lerp(b.neck.rotation.x,.52,seat);
      b.head.rotation.x=lerp(b.head.rotation.x,.175,seat);
      for(const leg of legs) {
        leg.hip.rotation.x=lerp(leg.hip.rotation.x,leg.front?.50:1.398,seat);
        leg.knee.rotation.x=lerp(leg.knee.rotation.x,leg.front?0:-1.913,seat);
        leg.foot.rotation.x=lerp(leg.foot.rotation.x,leg.front?.205:1.220,seat);
      }
    }
    if(ears>0){
      b.head.rotation.x-=.43*ears;
      b.head.rotation.z=lerp(b.head.rotation.z,-.51+.87*gate,ears);
      b.jaw.rotation.x=lerp(b.jaw.rotation.x,.24*(1-gate),ears);
      for(const side of [-1,1]){
        const ear=b['ear'+side];
        const perk=side===1?ears:gate;
        ear.rotation.z=lerp(ear.rotation.z,side*(perk*.99-.54),ears);
        ear.rotation.x=lerp(ear.rotation.x,-.41,ears);
      }
    }
  }
}
