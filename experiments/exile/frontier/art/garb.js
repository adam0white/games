import { collar, pouch, seatPin, wearsApron } from './tailoring.js';
import { armShape, legShape, torsoShape } from './figure.js';
import { punch, selected } from './insignia.js';
import { weight, tint, mix, sat, TAU } from './forms.js';
import { brass, dark, iron, leather, linen, steel, cord, wood } from './cloth.js';
import { badge, hand, hasBlade } from './gear.js';
import { handMesh } from './hands.js';
import { brooch } from './pins.js';
import { heronClasp, meridianBadge } from './fittings.js';

function leg(g, p, j, s) {
  const hip = j['hip'+s], knee = j['knee'+s], foot = j['foot'+s];
  const x = .106*s, bulk = p.build, plate = p.armor === 'plate';
  const fabric = mix(p.color, 0x393137, .8);
  const boot = plate ? iron : dark;
  g.bind = hip;
  g.loft(fabric, [
    [.382,.066,.062,x,.010,.72,knee],
    [.454,.073,.078,x,.022,.95,weight(hip,knee,.82)],
    [.491,.079,.086,x,.020,1.05,weight(hip,knee,.42)],
    [.561,.081,.080,x,.016,1.0],
    [.697,.096*bulk,.108,x,.004,.86],
    [.849,.096*bulk,.108,x*.924,-.006,.55],
    [.932,.067*bulk,.088,x*.72,-.012,.40,weight(hip,j.root,.757)]
  ], 10);
  g.bind = knee;
  g.loft(boot, [
    [.081,.061,.065,x,-.022,.61],
    [.142,.068,.080,x,-.023,.76],
    [.183,.064,.066,x,-.025,.93],
    [.337,.079,.083,x,-.009,1.02],
    [.410,.081,.081,x,.004,.86]
  ], 9);
  for(const y of [.170,.38]) {
    const r = y<.2 ? .067 : .084, z = y<.2 ? -.022 : .002;
    g.loft(plate ? brass : leather,[[y-.016,r,.003+r,x,z,.80], [y+.017,r+.005,r+.006,x,z]],9,null,false);
    g.box(p.trim, x+s*(r-.002),y,z+.034,.013,.022,.026);
  }
  if (plate) {
    g.oval(steel,x,.468,.075,.086,.091,.061,8,5);
    g.beam(steel,[x,.178,.044],[x,.415,.100],.056,.024,0,1.41);
  }
  g.bind = foot;
  g.loft(boot, [[.023,.076,.144,x,.042,.66], [.061,.078,.145,x,.043,1.09],
    [.098,.072,.118,x,.020], [.135,.062,.073,x,-.021]], 10, (q,row,k,u,v) => {
    if(v>.3 && row===2) {q[1] -= .014; q[2] += .036;}
    if(v<0) q[0] -= .012*s*Math.abs(u)*v*u*s;
  });
  g.loft(0x261f1a, [[.001,.078,.148,x,.042,.72],[.032,.079,.15,x,.043,.92]], 10);
}

function arm(g,p,j,s) {
  const upper=j['arm'+s], lower=j['elbow'+s];
  const x=hand[0]*s, cloth=p.color, battle=p.armor!=='cloth';
  const plate=p.armor==='plate', mail=p.armor==='mail', scale=p.build;
  const sleeve = plate||mail ? iron : cloth;
  const cuff = battle ? (plate ? steel : leather) : linen;
  const rollUp=!battle&&p.role!=='wayfarer'&&p.role!=='farmer'?p.role==='hero'?.059:.044:0;
  g.bind = upper;
  // A rolled sleeve ends above the elbow. The two surfaces used to occupy
  // the joint together and pierced one another whenever a writer bent an arm.
  const edge=battle?[
    [1.072,.064,.070,x,.003,.9,lower],[1.112,.067,.069,x,.001,.84,weight(upper,lower,.82)],
    [1.147,.064,.067,x,.000,.95,weight(upper,lower,.31)]
  ]:[[1.164+rollUp,.067,.072,x,.001,.836]];
  const tailored=!battle||p.role==='smith';
  const fold=(q,i,k,u,v)=>{
    i-=edge.length-1;
    if(i<0)return;
    const turn=u*s,phase=k*2.17+p.phaseOffset*.48;
    const pinch=.5+.5*Math.sin(phase+.48*i);
    if(i>=3){
      // Gather the sleeve into the body side of the seam. A rigid sleeve
      // used to leave a bright ledge at the shoulder when reaching up.
      const attached=[.137,.31,.638,.961,1][i-3]*(i<6?.686-.314*turn:1);
      q[4]=weight(upper,j.chest,attached);
      q[0]-=.011*s*attached;
      q[1]-=.009*Math.abs(v)+(i===5||i===6?.01:.004)*turn;
      q[3]*=.878+.122*turn;
    }
    if(i===1||i===2){
      q[0]+=.006*pinch*u;
      q[2]+=.008*pinch*v;
      q[1]+=.009*(turn-.4*pinch);
    }
    q[3]*=.801+.217*pinch;
  };
  const startSleeve=g.xyz.length/3;
  g.loft(sleeve, [
    ...edge,
    [1.186+rollUp,.069,.078,x,0,1.02],
    [1.289,.077*scale,.081,x,0,.96],
    ...(!tailored?[
      [1.382,.083*scale,.092,x-s*.015,-.007,.75],
      [1.457,.081*scale,.099,x-s*.027,-.010,.91],
      [1.481,.046,.066,x-s*.040,-.008,1.03]
    ]:[
      [1.363,.084*scale,.094,x-s*.014,-.004,.87],
      [1.416,.097*scale,.104,x-s*.026,-.006,.95],
      [1.458,.089*scale,.101,x-s*.047,-.008,1.071],
      [1.479,.068*scale,.086,x-s*.086,-.015,1.11],
      [1.488,.034*scale,.058,x-s*.143,-.017,.912]
    ])
  ], !tailored||p.role==='wayfarer'?9:12, tailored?fold:null);
  if(mail)g.panels.push([startSleeve,g.xyz.length/3,9]);
  if (battle) {
    if (plate || mail || p.role==='hero' || p.role==='raider') {
      const armor = plate||mail ? iron : leather;
      g.loft(armor, [[1.331,.098*scale,.114,x-.004*s,-.006,.67],
        [1.377,.103*scale,.117,x-.004*s,-.006,.94], [1.452,.108*scale,.119,x-.021*s,-.007,1.06],
        [1.499,.078*scale,.097,x-.038*s,-.010,1.23], [1.511,.036,.050,x-.049*s,-.010,1.34]],10);
      g.loft(plate ? brass : (mail ? steel : cord), [[1.331,.100*scale,.116,x-.004*s,-.006,.71],
        [1.348,.103*scale,.118,x-.004*s,-.006]],10,null,false);
      for(const z of [-.046,0,.046]) g.oval(brass, x+s*(.097*scale-.29*Math.abs(z)),1.401,z-.014,.009,.011,.011,5,3);
    }
    if (plate) g.oval(steel,x,1.132,-.027,.077,.076,.075,8,5);
  } else {
    const roll=(q,i,k,u,v)=>{
      const shift=.008*u*s+.004*v-.004*Math.cos(k*2.682);
      q[1]+=shift+rollUp;
      if(k%2)q[3]*=.836;
    };
    const band=mix(linen,sleeve,.138);
    g.loft(band, [[1.154,.065,.069,x,.001,.64],[1.161,.078,.083,x,.002],
      [1.192,.081,.088,x,.002],[1.202,.074,.081,x,.002,.758]], 9, roll, false);
    if(p.role!=='wayfarer')g.detail(()=>{
      g.loft(tint(band,.88),[[1.179,.081,.087,x,.002,.74],
        [1.185,.083,.09,x,.002,1.21],[1.192,.082,.089,x,.002,.97]],9,roll,false);
    });
  }
  if(p.role==='farmer'&&s===-1){
    const flap=(u,t)=>{
      const theta=u*1.397-.796;
      return [x+.081*scale*Math.sin(theta)+t*.004,1.225+.104*t-.012*u,.088*Math.cos(theta)];
    };
    for(let i=0;i<4;i++){
      const u=.047+i*.25;
      g.face(0x536752,[flap(i/4,0),flap((i+1)/4,0),flap((i+1)/4,1),flap(i/4,1)]);
      g.beam(cord,flap(u,.9),flap(u+.064,1.058),.006,.006,4);
      g.beam(cord,flap(u,.064),flap(u+.064,-.049),.006,.006,4);
    }
  }
  g.bind=lower;
  const forearm = battle ? (mail || plate ? iron : dark) : p.skin;
  if(!battle)g.oval(forearm,x,1.127,.001,.058,.054,.061,7,4);
  g.loft(forearm, [[.875,.043,.049,x,.013,.79],[.936,.050,.055,x,.010,.94],
    [1.054,.065,.069,x,.008,1.0], [1.117,.057,.061,x,.002,.855,rollUp?weight(upper,lower,.871):lower],
    [1.141,.059,.061,x,.002,.992,weight(upper,lower,.441)],
    [1.168+rollUp,.056,.059,x,.001,.65,battle?weight(upper,lower,.5):upper]], 9);
  if(p.role==='smith'){
    g.loft(leather,[[1.041,.068,.074,x,.006,.83],[1.062,.071,.074,x,.004],
      [1.084,.069,.072,x,.002,.86,weight(lower,upper,.06)]],9,null,false);
  }
  if (battle || p.role === 'healer' || p.role === 'scribe') {
    g.loft(cuff, [[.897,.049,.057,x,.013,.8],[1.041,.068,.073,x,.005,1.05]],8,null,false);
    for(const y of [.917,1.021]) {
      const r=y<.93 ? .054 : .069;
      g.loft(battle ? (plate ? brass : dark) : p.color, [[y-.010,r,r+.007,x,.010,.75],
        [y+.011,r+.002,r+.009,x,.010]],8,null,false);
    }
  }
  handMesh(g,p,j,s);
}

// A single strip runs under the rolled scarf and down to the belt.
// Project the seam, buckle and tongue onto the same strip before posing.
function baldric(g,w,j,seam,strap){
  const path=[
    [-.11,1.435,.013,.004,j.chest],[-.119,1.426,.047,.003,j.chest],
    [-.125,1.411,.079,.003,j.chest],[-.11,1.394,.111,.004,j.chest],
    [-.076,1.355,strap===leather?.151:.144,.003,j.chest],[-.042,1.312,.153,.004,j.chest],
    [.009,1.241,.144,-.001,seam],[.074,1.162,.133,-.009,seam],
    [.125,1.088,.105,-.021,j.spine],[.141,1.042,.061,-.03,j.spine],
    [.149,.991,.014,-.031,j.root]
  ];
  const point=(i,t,lift=0)=>{
    const [x,y,z,bend,bone]=path[i];
    const around=Math.min(i*.49,1);
    return [(x+.0233*t)*w,y+.018*around*t,z+bend*t-.005*t*t+lift+(i>=5?(i===10?.012:.021):.009),
      .999-.179*t*t,bone];
  };
  let last;
  for(let i=0;i<path.length;i++){
    const row=g.xyz.length/3;
    let a=0;
    for(const t of [-1,-.77,.77,1]){
      const [x,y,z,shade,bone]=point(i,t);
      g.v(x,y,z,strap,shade,bone);
      if(a&&i)g.quad(last+a-1,last+a,row+a,row+a-1);
      a++;
    }
    last=row;
  }
  const patch=(a,b,v,u,c,lift)=>g.face(c,[point(a,v,lift),point(a,u,lift),point(b,u,lift),point(b,v,lift)]);
  patch(4,5,-1.14,1.14,brass,.0074);
  patch(4,5,-.807,.807,strap,.011);
  g.detail(()=>{
    const thread=mix(strap,cord,.478);
    for(let i=1;i<9;i++){
      for(const s of [-1,1])patch(i,i+1,s*.752,s*.849,thread,.0017);
    }
    for(const i of [4,5]){
      const [x,y,z]=point(i,-1.18,.015),[u,v,t]=point(i,1.18,.015);
      g.beam(brass,[x,y,z],[u,v,t],.009,.011,5);
    }
    const a=point(4,0,.015),b=point(5,0,.015);
    g.beam(brass,a.slice(0,3),[(a[0]+b[0])*.5,(a[1]+b[1])*.5,b[2]],.008,.006,4);
  });
}

// Carry the same shoulder belt over the mail to the waist. The hook
// under the right shoulder blade takes the top shield handle.
function backStrap(g,j) {
  const path=[[-.124,1.452,-.021,j.chest],[-.119,1.436,-.112,j.chest],
    [-.069,1.385,-.156,j.chest],[.018,1.321,-.169,j.chest],
    [.083,1.268,-.151,j.chest],[.111,1.215,-.14,j.chest],
    [.132,1.13,-.12,j.spine],[.152,1.054,-.097,j.spine],[.153,.991,-.052,j.root]];
  let last;
  for(const [x,y,z,bone] of path){
    const row=g.xyz.length/3;
    for(const u of [-1,-.76,.76,1]){
      g.v(x+.016*u,y+.015*u,z+.124*u*x+.005*u*u,dark,1.23-.531*u*u,bone);
    }
    if(last)for(let i=0;i<3;i++)g.quad(last+i,row+i,row+i+1,last+i+1);
    last=row;
  }
  g.bind=j.chest;
  g.beam(dark,[.102,1.234,-.123],[.112,1.21,-.183],.034,.025);
  g.beam(brass,[.114,1.205,-.183],[.114,1.235,-.187],.041,.017);
}

function apronStrap(g,colour,s,w){
  // Sew the bottom end into the bib and wrap the strap over the shoulder.
  const path=[[.079,1.319,.142],[.084,1.344,.153],[.094,1.37,.143],
    [.13,1.414,.119],[.153,1.452,.077],[.156,1.473,.023],[.137,1.464,-.061]];
  let prev;
  for(let i=0;i<path.length;i++){
    const [x,y,z]=path[i],row=g.xyz.length/3;
    let next=0;
    for(const f of [-1,-.76,.72,1]){
      const u=f*.015;
      g.v(s*(x+u)*w,y-.004*f,z-u*.576-.002*f*f,colour,Math.abs(f)<1?1.12:.66);
      if(i&&next)g.quad(prev+next-1,prev+next,row+next,row+next-1);
      next++;
    }
    prev=row;
  }
  g.oval(brass,s*.082*w,1.343,.154,.009,.009,.006,7,3);
}

function coat(g,p,j) {
  const w=p.build, battle=p.armor!=='cloth', plated=p.armor==='plate';
  const fabric=p.color, vest=plated ? iron : p.armor==='mail' ? 0x55626c : battle ? leather : fabric;
  const hem=p.role==='scribe'||p.role==='keeper'?.438:p.role==='shepherd'?.392:
    p.role==='miller'||p.role==='healer'?.463:p.role==='smith'?.564:
    p.role==='carter'?.526:p.role==='ferryman'?.635:p.female?.581:.626;
  // A split riding tunic overlaps in front and behind. Each half rides its
  // own thigh. The cut below the belt opens during a stride or while seated.
  // Blending the two legs into a single hem pulled it through the raised knee.
  const panel=[[-.062,.167],[.013,.179],[.095,.171],[.162,.151],[.213,.101],[.229,.016],
    [.221,-.091],[.18,-.147],[.113,-.183],[.022,-.191],[-.066,-.176]];
  for(const s of [-1,1]){
    const hip=j['hip'+s];
    const row=(y,t,c,shade,bone)=>{
      const first=g.xyz.length/3;
      for(let i=0;i<panel.length;i++){
        const [x,z]=panel[i],side=i<3||i>=8,fold=i%3===0;
        // Ease the cloth into the waistband, keeping both edges of the
        // split underneath the leather as the wearer turns.
        const angle=Math.atan2(x/.229,z/.186);
        const fullness=1+(.68-hem)*.715*sat((.882-y)/(.882-hem));
        const taper=sat((y-.768)/.203)**1.974;
        const width=(x+.019*(.5-x))*(1-.074*t);
        const edge=s<0&&side?1:.964;
        const lift=(1-t)*(.013*Math.sin(i*Math.PI/10)+.003*(i===0||i===10?1:0)+.012*s);
        const wave=Math.cos(2.47*i+4*t+p.phaseOffset);
        const x0=s*(width*(.551+.449*w)+(fold?.003:-.004))*fullness+.006*wave;
        const z0=z*edge*(1.03-.085*t)+(fold?.011:-.003)+.006*wave;
        const x1=s*.161*w*Math.sin(angle),z1=.141*Math.cos(angle)-.004;
        g.v(x0+taper*(x1-x0),y+lift+.0053*wave*(1-t),z0+taper*(z1-z0),
          c,shade*(fold?1.102:.849)+.094*wave,bone);
        if(i&&first>base){
          const k=first+i,n=panel.length;
          if(s>0)g.quad(k-n-1,k-n,k,k-1);
          else g.quad(k-n,k-n-1,k-1,k);
        }
      }
    };
    let base=g.xyz.length/3;
    row(hem,0,tint(fabric,.531),.821,hip);
    row(hem+.009,0,p.trim,.852,hip);
    row(hem+.021,0,p.trim,1.075,hip);
    row(hem+.029,0,tint(fabric,.696),.846,hip);
    base=g.xyz.length/3;
    row(hem+.029,0,fabric,1.091,hip);
    row((hem+.82)*.5,.064,fabric,1.064,hip);
    row(.829,.14,fabric,.907,hip);
    row(.911,.32,fabric,.792,weight(hip,j.root,.652));
    row(.971,.958,fabric,.741,j.root);
  }
  g.bind=j.spine;
  const seam=weight(j.spine,j.chest,.51);
  const startVest=g.xyz.length/3;
  g.loft(vest, [
    [.936,.161*w,.137,0,-.004,.47,j.root],[1.032,.16*w,.136,0,-.005,.74,j.root],
    [1.102,.171*w,.132,0,-.010,.94],[1.197,.18*w,.144,0,-.011,1.01,seam],
    [1.309,.205*w,.144,0,-.005,1.02,j.chest], [1.381,.225*w,.143,0,-.012,.97,j.chest],
    [1.442,.240*w,.112,0,-.020,.80,j.chest], [1.490,.120*w,.090,0,-.011,.67,j.chest]
  ], 12, (q,i,k,u,v)=>{
    if (i===4 && v>0) q[2]+=.009*v;
    if(plated && k%2) q[3]*=.85;
    if((!battle||p.role==='smith')&&i>1&&i<7){
      const turn=Math.cos(k*2.914+i*.799+p.phaseOffset);
      if(i>=4&&Math.abs(u)>.65)q[0]*=.841;
      const ripple=1.27-.64*Math.min(1,Math.abs(i-1)/4);
      q[0]+=.013*u*turn*ripple;
      q[1]+=.017*turn;
      q[2]+=.009*v*turn*ripple;
      q[3]*=.897+.229*turn;
    }
  });
  if(p.armor==='mail')g.panels.push([startVest,g.xyz.length/3,9]);
  if(plated) {
    for (let i=0;i<3;i++) {
      const y=1.056+i*.063, r=(.173+i*.007)*w;
      g.loft(steel,[[y,r,.148+i*.004,0,-.008,.75],
        [y+.046,r-.009,.145+i*.003,0,-.008,1.03,seam]],12,null,false);
    }
  }
  g.bind=j.chest;
  if (battle&&p.role!=='smith'||p.role==='hero'||p.role==='carter'||p.role==='shepherd') {
    baldric(g,w,j,seam,battle?dark:leather);
    if(p.shield&&!p.cape&&p.weapon!=='bow')backStrap(g,j);
  }
  if (wearsApron(p)) {
    const apron=p.role==='smith'?0x764632:p.role==='boatwright'?0x875b39:linen;
    for(const s of [-1,1])apronStrap(g,apron,s,w);
    const rows=[[hem-.029,.166,.231,j.root],[hem+.134,.178,.224,j.root],[.814,.17,.22,j.root],[.973,.147,.168,j.root],[1.027,.133,.159,j.root],
      [1.211,.117,.154,seam],[1.351,.101,.174,j.chest]];
    let prev=[];
    for (const [y,r,z,bone] of rows) {
      const row=[];
      for(let i=-2;i<=2;i++) {
        const t=i/2;
        row.push(g.v(r*w*t,y+.013*Math.abs(t),z-.023*t*t,apron,i%2 ? .99 : .87,
          y<.85?weight(j['hip-1'],j.hip1,.5+.5*t):bone));
      }
      if(prev.length) for(let i=0;i<4;i++) g.quad(prev[i],prev[i+1],row[i+1],row[i]);
      prev=row;
    }
    if(p.role==='boatwright'){
      g.bind=j.root;
      g.face(0x68432e,[[-.115,.786,.194],[.019,.779,.209],[.033,.918,.189],[-.101,.927,.178]]);
      g.beam(cord,[-.107,.911,.18],[.035,.901,.19],.011,.008,4);
      for(let i=0;i<3;i++){
        const x=-.086+i*.037;
        g.beam(iron,[x,.922,.176],[x+.01,.97-i*.014,.171],.009,.011,5);
      }
    }
  }
  if(p.role==='farmer'){
    g.bind=j['hip-1'];
    const q=(x,y)=>[x*w,y,.182+.358*x-.175*(y-.794)];
    g.face(0x776142,[q(-.164,.727),q(-.061,.713),q(-.047,.834),q(-.153,.857)]);
    for(let i=0;i<6;i++){
      const x=-.149+.017*i;
      g.beam(cord,q(x,.849),q(x+.006,.828),.006,.006,4);
    }
  }
  // Neck, rolled collar and an asymmetric knot.
  g.bind=j.neck;
  g.loft(p.skin, [[1.452,.087,.081,0,-.006,.65,j.chest],
    [1.51,.072,.075,0,-.003,.786,weight(j.chest,j.neck,.71)],
    [1.55,.061,.068,0,.003,.846],[1.573,.064,.067,0,.004,.617],
    [1.632,.068,.070,0,.007,.48,j.head]],12,(q,i,k,u,v)=>{
      if(v>.45&&i>0&&i<4){
        const tendon=Math.abs(u)*.58+.063*i;
        q[2]+=.008*tendon;
        q[3]*=.89+tendon*.196;
      }
    });
  g.bind=j.chest;
  collar(g,p,j);
  if(p.role==='keeper'||p.role==='pilot'){
    const office=p.role==='keeper',blue=0x26495b;
    // Folded linen on the keeper, a dark sailor's collar on the pilot.
    for(const s of [-1,1]){
      const col=office?linen:blue;
      g.face(col,[[s*.11*w,1.498,.049],[s*.212*w,1.427,.056],[s*.16*w,1.362,.138],
        [s*.071*w,1.401,.153]]);
      g.face(col,[[s*.071*w,1.401,.153],[s*.16*w,1.362,.138],[0,1.232,.173],
        [0,1.413,.153]]);
      g.face(col,[[s*.117*w,1.493,-.064],[s*.211*w,1.411,-.058],
        [s*.193*w,1.249,-.146],[0,1.19,-.157],[0,1.435,-.151]]);
      g.beam(office?0xa48c53:linen,[s*.158*w,1.367,.142],[s*.016*w,1.258,.173],.017,.01);
      g.beam(office?0xa48c53:linen,[s*.196*w,1.267,-.149],[0,1.211,-.161],.018,.012);
    }
    g.oval(brass,0,1.262,.177,.031,.031,.014,9,4);
    g.oval(office?0x704158:blue,0,1.262,.192,.021,.021,.011,8,4);
    if(!office){
      g.beam(cord,[0,1.235,.179],[-.017,1.16,.177],.012,.013,5);
      g.beam(brass,[-.017,1.187,.176],[-.022,1.114,.174],.033,.037,7,1.41);
      g.box(dark,-.017,1.153,.192,.014,.008,.011);
    }
  }
  if(p.coatOrb){heronClasp(g,p);return;}
  const pinStart=g.xyz.length;
  if(p.pin&&!p.armorer){
    brooch(g,p,brass);
    const centre=p.style==='long'||p.style==='braid'&&p.hat==='hat'||p.role==='smith'||p.role==='miller';
    seatPin(g,p,pinStart,centre);
    return;
  }
  g.oval(brass,0,0,0,.039,.039,.018,10,5);
  g.oval(p.armorer?.dye??p.color,0,0,.016,.024,.024,.011,8,5);
  if(p.armorer)g.detail(()=>{
    punch(g,p.armorer,(x,y)=>[x*.021,y*.022,.03]);
  });
  seatPin(g,p,pinStart,false);
}

function belt(g,p,j) {
  g.bind=j.root;
  const w=p.build;
  g.loft(dark, [[.954,.181*w,.161,0,-.004,.74],[1.026,.174*w,.153,0,-.004]],12,null,false);
  if(wearsApron(p)){
    const tie=p.role==='smith'||p.role==='boatwright'?leather:cord;
    g.loft(tie,[[1.007,.193*w,.185,0,0,.746],[1.028,.192*w,.181,0,0]],16,null,false);
    g.oval(tie,-.127*w,1.017,.137,.017,.019,.016,7,4);
    g.beam(tie,[-.127*w,1.017,.139],[-.093*w,.889,.184],.014,.013,5,.61);
    g.beam(tie,[-.127*w,1.017,.139],[-.156*w,.938,.141],.014,.013,5,.72);
  }else{
    g.box(brass,0,.991,.160,.098,.061,.017);
    g.box(leather,0,.991,.173,.067,.035,.014);
    g.box(brass,.023,.993,.183,.033,.009,.010);
  }
  if(p.armorer)for(let i=0;i<4;i++)if(selected(p.armorer,i)){
    g.box(p.armorer.bright,(-.029+i*.019)*w,.998,.184,.006,.012,.008);
  }
}

// Keep the leather goods rigid. Stretch only the tab that connects
// each one to the belt as the thigh lifts.
function accessories(g,p,j) {
  const w=p.build*p.figure.waist;
  for(const s of [-1,1]){
    if(s<0&&p.role==='wayfarer')continue;
    g.beam(dark,[s*.119*w,1.016,.101,j.root],[s*.146,.967,.115,j['pouch'+s]],.031,.018);
  }
  g.bind=j.pouch1;
  pouch(g);
  if(p.role==='wayfarer')return;
  g.bind=j['pouch-1'];
  if (p.role==='scribe') {
    g.beam(wood,[-.141,.842,.131],[-.142,1.121,.147],.044,.044,8);
    g.beam(linen,[-.141,.858,.132],[-.142,1.107,.146],.068,.068,8);
    g.beam(leather,[-.141,.959,.137],[-.142,1.013,.141],.077,.077,8);
  } else if (p.role==='healer') {
    g.oval(0x428678,-.152,.89,.119,.047,.056,.041,8,5);
    g.beam(brass,[-.152,.934,.119],[-.152,.973,.119],.050,.050,7);
  } else if(p.role==='keeper'){
    g.beam(leather,[-.15*w,1.009,.111],[-.141*w,.919,.154],.048,.026);
    g.detail(()=>{
      const center=-.142*w;
      const at=k=>[center+.041*Math.sin(TAU*k/12),.913+.039*Math.cos(TAU*k/12),.161];
      for(let k=0;k<12;k++)g.beam(brass,at(k),at(k+1),.009,.012,5);
      for(let k=-1;k<=1;k++){
        const x=center+.028*k,y=.752+.024*Math.abs(k);
        g.oval(brass,x,.881,.168,.016,.021,.008,7,4);
        g.beam(brass,[x,.879,.17],[x+.011*k,y,.173],.011,.013,5);
        g.box(brass,x+.011*k+.009,y+.019,.176,.022,.019,.013);
      }
    });
  } else if (p.role==='ferryman') {
    for(let i=0;i<3;i++) {
      const n=12, at=k=>[-.188*w-.047*Math.cos(k*TAU/n),.884+.120*Math.sin(k*TAU/n),.079+i*.017];
      for(let k=0;k<n;k++)g.beam(cord,at(k),at(k+1),.019,.019,5);
    }
  } else {
    g.loft(leather, [[.83,.054,.056,-.143,.106,.76],[.901,.071,.061,-.143,.106],
      [.952,.045,.039,-.147,.102,.81],[.988,.049,.041,-.149,.100]],8);
    g.beam(cord,[-.147,.943,.102],[-.147,.961,.103],.097,.086,8);
  }
}

function cloak(g,p,j) {
  const w=p.build, m=p.weaver, paint=p.color;
  const blade=hasBlade(p);
  // Curve both the embroidered motif and the seams over the same pleats.
  function point(u, t, offset=0) {
    // Fold one edge under the belt, clear of the scabbard.
    const tuck=blade?sat((t-.27)*3.68)*Math.max(0,u)**2:0;
    const x = -.048*tuck+u*w*(.247+t*.098)+.013*t*t*Math.sin(u*3.87+2);
    const split=Math.max(0,1-Math.abs(u)*4.75);
    const y = 1.468 - t*(p.role==='king' ? 1.10 : .925) + .131*Math.abs(u)*t
      - .04*Math.abs(u)*(1-t)+t*t*(.154*split-.028*u);
    const z = -.024*tuck-.160 - t*.126 + .10*u*u - .027*Math.cos(u*4*Math.PI)*(.45+.55*t)-offset;
    const b = t<.56 ? weight(j.chest,j.cloak,Math.min(1,t*3.5)) :
      weight(j.cloak,u<0 ? j.tailR : j.tailL,Math.min(1,(t-.56)*3.26)*Math.min(1,.802+1.34*Math.abs(u)));
    return [x,y,z,.89+.13*Math.cos(u*4*Math.PI)+.16*(1-t),b];
  }
  const n=20;
  const levels = [0,.087,.18,.32,.43,.56,.66,.82,.928,.953,.972,1];
  let prev;
  for(let r=0;r<levels.length;r++) {
    const row=[];
    for(let k=0;k<=n;k++) {
      const t=levels[r], u=k*2/n-1, a=point(u,t);
      const welt=k===0||k===n||r===9;
      row.push(g.v(a[0],a[1],a[2],welt?tint(p.trim,.54):paint,a[3]*(t>.92 ? .74:1),a[4]));
    }
    if(prev) for(let k=0;k<n;k++)g.quad(prev[k],prev[k+1],row[k+1],row[k]);
    prev=row;
  }
  badge(g,p.trim,(u,v)=>point(u*.54,.312-v*.194,.022));
  if(p.capeOrb)meridianBadge(g,point);
  const trim=tint(p.trim,.96);
  function piping(lo,hi,c){
    for(let k=0;k<n;k++){
      const a=k*2/n-1,b=(k+1)*2/n-1;
      g.face(c,[point(a,lo,.005),point(b,lo,.005),point(b,hi,.005),point(a,hi,.005)]);
    }
  }
  piping(.942,.964,trim);
  if(m){
    piping(.736,.843,m.cord);
    piping(.729,.745,m.bright);
    piping(.822,.842,m.dye);
    for(let k=-4;k<=4;k++){
      const u=k*.212;
      punch(g,m,(dx,dy)=>point(u+dx*.099,.787-dy*.04,.019),selected(m,k+4)?m.bright:p.trim);
    }
  }
  for(let k=0;k<p.tallies;k++){
    const u=-.823+k*.12;
    g.face(linen,[point(u,.697,.016),point(u+.042,.676,.016),point(u+.053,.703,.016),point(u+.014,.722,.016)]);
  }
  g.detail(()=>{
    piping(.852,.861,trim);
    for(let k=1;k<n-1;k++){
      const u=(k+.5)*2/n-1;
      g.face(k%2?p.trim:tint(p.trim,.63),[point(u-.042,.901,.011),point(u,.866,.011),
        point(u+.042,.901,.011),point(u,.929,.011)]);
    }
    for(const s of [-1,1])for(let i=1;i<levels.length;i++){
      const a=levels[i-1],b=levels[i];
      g.face(trim,[point(s*.965,a,.008),point(s*.995,a,.008),point(s*.995,b,.008),point(s*.965,b,.008)]);
    }
  });
  for(const s of [-1,1]){
    const a=point(s*.94,0),b=point(s,.084);
    g.bind=j.chest;
    g.face(paint,[a,b,[s*.204*w,1.449,-.021],[s*.158*w,1.467,.012],[s*.113*w,1.481,-.023]]);
  }
}

export function clothes(g,p,j) {
  for(const s of [-1,1]) {
    let start=g.xyz.length;
    leg(g,p,j,s);
    legShape(g,p,start,s);
    start=g.xyz.length;
    arm(g,p,j,s);
    armShape(g,p,start,s);
  }
  const start=g.xyz.length;
  coat(g,p,j);
  belt(g,p,j);
  torsoShape(g,p,start);
  accessories(g,p,j);
  if(p.cape) cloak(g,p,j);
}
