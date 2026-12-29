import { tint, mix, TAU, weight } from './forms.js';
import { brass, dark, leather, linen, iron, steel, cord, wood } from './cloth.js';
import { punch, selected } from './insignia.js';
import { pole } from './swing.js';
import { cinderWeight } from './fittings.js';

// A pale gull at the fork of the river. The broken chevron repeats on shields,
// cloaks and the keep. The same template can be laid over a curved surface.
export function badge(g, c, at) {
  for (const s of [-1, 1]) {
    g.face(c, [at(0,-.14), at(.20*s,.21), at(.67*s,.41), at(1*s,.30),
      at(.66*s,.27), at(.25*s,.03)]);
    g.face(c, [at(0,-.14), at(.25*s,.03), at(.036*s,-.31), at(.17*s,-.60), at(0,-.47)]);
  }
}

const gripX = .252, h = .806, z0 = .016;
export const hand = [gripX, h, z0];
export const hasBlade=p=>p.weapon==='sword'||p.weapon==='dagger';
export const pommelZ=p=>p.weapon==='dagger'?-.107:p.variant==='longsword'?-.211:-.154;

function blade(g,p,j) {
  const x=-gripX, dagger=p.weapon==='dagger',m=p.maker;
  const river=!dagger&&p.variant==='longsword', sabre=!dagger&&p.variant==='sabre';
  const len=dagger?.459:river?1.21:sabre?1.14:1.046;
  const tang=pommelZ(p);
  const half=dagger?.026:river?.049:sabre?.038:.040;
  const gilded=river||sabre, metal=p.role==='raider'?iron:brass;
  const guard=dagger?.084:river?.173:.142;
  g.beam(m?.cord??dark,[x,h,tang],[x,h,.129],.040,.040,7);
  for(let z=tang+.042;z<.105;z+=.044) {
    g.beam(gilded?cord:leather,[x,h,z],[x,h,z+.015],.044,.044,7);
  }
  g.oval(metal,x,h,tang,.039,.041,.043,8,4);
  g.oval(metal,x,h,.127,.041,half+.019,.039,8,4);
  if(sabre) {
    // Knuckle bow and hooked quillon.
    g.beam(metal,[x,h+.033,.127],[x,h+.103,.173],.043,.038,7,.621);
    g.beam(metal,[x,h-.033,.127],[x,h-.098,.069],.039,.038,7,.741);
    g.beam(metal,[x,h-.098,.069],[x,h-.104,-.066],.031,.033,7);
    g.beam(metal,[x,h-.104,-.066],[x,h,-.153],.031,.033,7);
  } else for(const s of [-1,1]) {
    const end=river?.070:.161;
    g.beam(metal,[x,h,.124],[x,h+s*guard,end],.042,.035,6,.54);
    if(river)g.oval(brass,x,h+s*guard,end,.021,.027,.027,6,4);
  }
  if(gilded||m)for(const s of [-1,1]) {
    g.oval(m?.dye??0x28656f,x+s*.033,h,.127,.015,.026,.026,6,4);
    g.oval(m?.dye??0x28656f,x+s*.033,h,tang,.015,.022,.022,6,4);
  }

  // The fuller follows the curve of the spine, including the upswept tip of
  // the watered steel sabre. Its scabbard uses the same section coordinates.
  const rise=t=>sabre?.191*t*t*t:0;
  const width=t=>half*(sabre?1-.17*t:1-.43*t);
  const along=t=>.149+(len-.149)*t;
  const rows=sabre?[0,.22,.42,.58,.72,.84,.93,1]:[0,.79,1];
  function at(t,side,edge) {
    const w=t===1?0:width(t);
    return [x+side*(t===1?0:.014-.006*t)*(1-Math.abs(edge)),h+rise(t)+w*edge,along(t)];
  }
  for(const s of [-1,1])for(const edge of [-1,1]) {
    for(let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i], last=b===1;
      const col=edge>0?(sabre?0x87abc4:0xddf0f7):(sabre?0xcdedf6:steel);
      const points=[at(a,s,0),at(a,s,edge),at(b,s,edge)];
      if(!last)points.push(at(b,s,0));
      g.face(col,points);
    }
  }
  if(!dagger)for(const s of [-1,1]){
    const fuller=(t,n)=>[x+s*(.015-.006*t),h+rise(t)+.007*n,along(t)];
    for(let i=1;i<rows.length-1;i++) {
      const a=rows[i-1]+(i===1?.039:0),b=rows[i];
      const w=i===rows.length-2?.12:1;
      g.face(river?0x426474:0x617e96,[fuller(a,-1),fuller(a,1),fuller(b,w),fuller(b,-w)]);
    }
    if(gilded||m)for(let k=0;k<(m?p.grade:3);k++){
      const t=.081+k*.061;
      g.face(metal,[fuller(t,0),fuller(t+.024,1.57),fuller(t+.048,0),fuller(t+.024,-1.57)]);
    }
  }
  g.bind=j.sheath;
  const sheath=m?mix(m.cord,leather,.31):sabre?0x442320:river?0x325263:leather;
  // Suspension straps remain attached to both the belt and scabbard
  // through a roll or while mounted. The grip stays free of the leather.
  for(const s of [-1,1]){
    const y=.984,z=-.042+.053*s,t=s>0?.016:.155;
    const strap=k=>[.164*p.build,y,z+k*.019,.93,j.root];
    const hook=k=>[x+.018,h+rise(t)+width(t)*.42,along(t)+.015*k];
    g.face(leather,[strap(-1),strap(1),hook(-1),hook(1)]);
    g.face(tint(leather,.66),[strap(.63),strap(.856),hook(-.856),hook(-.63)]);
  }
  function ring(t,s,d) {
    return [x+s*.023,h+rise(t)+d*(width(t)+.013),along(t)];
  }
  for(let i=1;i<rows.length;i++) {
    const a=rows[i-1],b=rows[i];
    for(const s of [-1,1]){
      g.face(sheath,[ring(a,s,1),ring(b,s,1),ring(b,s,-1),ring(a,s,-1)]);
      g.face(dark,[ring(a,1,s),ring(b,1,s),ring(b,-1,s),ring(a,-1,s)]);
    }
  }
  if(m)for(const side of [-1,1]){
    // The grade is readable on the scabbard even while the blade is stowed.
    punch(g,m,(u,v)=>[x+side*.025,h+rise(.27+v*.064)+u*half*.79,along(.27+v*.064)]);
    for(let k=0;k<p.grade;k++){
      const t=.378+k*.097,z=along(t),y=h+rise(t);
      g.box(k%2?brass:m.bright,x+side*.024,y,z,.006,width(t)*1.76,.014);
    }
  }
  for(const k of (dagger?[.03,.99]:[.016,.155,.923,.994])) {
    const z=along(k),y=h+rise(k);
    g.box(k<.05||k>.98?metal:dark,x,y,z,.054,width(k)*2+.039,dagger?.021:.031);
  }
}

function haft(g, p) {
  const x = -gripX, type = p.weapon, m=p.maker;
  if (pole.has(type)) {
    const size = type === 'staff' ? 1.12 : 1.38;
    const bottom=type==='staff'?.911:.744;
    g.beam(wood,[x,h-bottom+.008,z0],[x,h+size,z0],.042,.042,8,type==='rod' ? .17 : .83);
    g.beam(dark,[x,h-bottom,z0],[x,h-bottom+.094,z0],.046,.046,7);
    g.beam(leather,[x,h-.167,z0],[x,h+.169,z0],.049,.049,8);
    if (type === 'spear') {
      g.beam(iron,[x,h+size-.136,z0],[x,h+size,z0],.055,.055,8);
      const tip = h+size;
      g.loft(steel,[[tip-.020,.026,.026,x,z0],[tip+.056,.055,.026,x,z0],[tip+.275,.001,.001,x,z0]],4);
      g.face(m?.dye??p.color, [[x,h+size-.11,z0],[x-.06,h+size-.16,-.28],[x,h+size-.2,z0]]);
      for(let k=0;k<p.grade;k++){
        const y=h+size-.242-.057*k;
        g.beam(k%2?brass:m?.dye??linen,[x,y,z0],[x,y+.027,z0],.055,.054,7);
      }
    }
    if (type === 'staff') {
      g.beam(wood,[x,h+size,z0],[x,h+size+.068,.101],.036,.036,7);
      g.beam(wood,[x,h+size+.068,.101],[x,h+size+.031,.171],.036,.036,7);
      g.beam(wood,[x,h+size+.031,.171],[x,h+size-.064,.174],.036,.036,7,.67);
    }
    if (type === 'rod') g.beam(linen,[x,h+size,z0],[x,h-.52,z0+.26],.004,.004,3);
    return;
  }
  const tool = type === 'pick' || type === 'hammer' || type === 'maul';
  const end = tool ? .864 : .625;
  g.beam(wood,[x,h,-.157],[x,h,end+.037],.054,.048,8,.82);
  g.beam(leather,[x,h,-.145],[x,h,.126],.058,.052,8);
  g.beam(iron,[x,h,end-.156],[x,h,end+.022],.062,.064,8);
  if(m){
    g.beam(m.dye,[x,h,end-.211],[x,h,end-.131],.063,.064,8);
    for(let k=0;k<p.grade;k++){
      const z=end-.22-.046*k;
      g.beam(k%2?brass:m.bright,[x,h,z],[x,h,z+.019],.064,.063,7);
    }
  }
  if (type === 'pick') {
    for (const s of [-1,1]) {
      g.beam(iron,[x,h,end],[x,h+s*.178,end-.024],.080,.084,0,.56);
      g.beam(steel,[x,h+s*.178,end-.024],[x,h+s*.306,end-.096],.046,.046,0,.08);
    }
  } else if (type === 'hammer' || type === 'maul') {
    const w = type === 'maul' ? .163 : .108, grip = type === 'maul' ? brass : steel;
    g.box(iron,x,h,end,w,w*2,w);
    for (const s of [-1,1]) {
      g.box(grip,x,h+s*w*.95,end,w*1.12,w*.22,w*1.12);
      g.box(steel,x,h+s*w*1.15,end,w*1.03,w*.24,w*1.03);
    }
  } else {
    g.box(iron,x,h+.013,end,.094,.184,.086);
    for (const s of [-1,1]) {
      const spine = [x+s*.041,h-.016,end-.040], neck = [x+s*.041,h-.011,end+.044];
      const toe = [x+s*.010,h-.149,end+.080], heel = [x+s*.010,h-.199,end-.166];
      const mid = [x+s*.011,h-.205,end-.044];
      g.face(iron,[spine,neck,toe,mid,heel]);
      g.face(steel,[heel,mid,toe,[x,h-.196,end+.089],[x,h-.242,end-.047],[x,h-.221,end-.197]]);
    }
  }
}

function bow(g, p, j) {
  const x=gripX, yew=p.variant==='longbow',m=p.maker;
  for(const s of [-1,1]){
    const tip=j['limb'+s],mid=weight(j.weapon,tip,.56);
    g.bind=j.weapon;
    const a=[x,h,z0],b=[x,h+s*(yew?.41:.33),-.039,mid];
    const c=[x,h+s*(yew?.731:.594),yew?-.130:-.222,tip],d=[x,h+s*(yew?.903:.706),-.194,tip];
    const stave=yew?0x6c3520:wood;
    g.beam(stave,a,b,.046,.055,8,.87);
    g.beam(stave,b,c,.040,.043,8,.64);
    g.beam(yew?0xc18450:brass,c,d,.027,.028,7,.61);
    if(yew) {
      g.bind=mid;
      g.beam(linen,[x,b[1]-.028,-.039],[x,b[1]+.028,-.039],.048,.052,8);
      g.bind=tip;
      g.beam(brass,[x,c[1]-.020,c[2]],[x,c[1]+.020,c[2]],.034,.039,7);
      g.oval(linen,x,d[1],d[2],.018,.023,.018,6,3);
    }
    if(m){
      g.bind=mid;
      g.beam(m.dye,[x,b[1]-.057,b[2]],[x,b[1]+.051,b[2]],.052,.052,8);
      for(let k=0;k<p.grade;k++){
        const y=b[1]-.046+.026*k;
        g.beam(brass,[x,y,b[2]],[x,y+.011,b[2]],.056,.057,7);
      }
    }
    g.beam(linen,d,[x-.034,h+.076,-.196,j.nock],.004,.004,4);
  }
  g.bind=j.weapon;
  g.beam(leather,[x,h-.115,z0],[x,h+.115,z0],.050,.064,8);
  g.beam(iron,[x,h+.066,z0],[x-.042,h+.066,z0],.009,.012,5);
  g.bind = j.arrow;
  g.beam(wood,[x-.034,h+.076,-.196],[x-.034,h+.076,.641],.012,.012,6);
  g.beam(steel,[x-.034,h+.076,.632],[x-.034,h+.076,.717],.037,.037,5,.05);
  for (const s of [-1,1]) g.face(p.trim,[[x-.034,h+.076,-.177],[x-.034,h+.076+s*.025,-.163],
    [x-.034,h+.076+s*.025,-.085],[x-.034,h+.076,-.054]]);
  g.bind = j.quiver;
  g.beam(dark,[-.122,1.01,-.205],[-.255,1.566,-.196],.128,.125,10,1.1);
  g.beam(brass,[-.250,1.539,-.196],[-.255,1.566,-.196],.148,.148,10);
  for(let k=0;k<5;k++) {
    const z = -.217+.026*(k%3), tip = [-.3-.024*(k%3),1.763-(k%2)*.048,z];
    g.beam(wood,[-.234-.015*k,1.515,z],tip,.011,.011,5);
    g.beam(m&&selected(m,k)?m.bright:p.trim,[tip[0]+.021,tip[1]-.072,z],tip,.032,.021,5,.74);
  }
}

// Each pair of leather loops shares its centreline with the weapon.
// Allow for the axe head and its metal bindings above the upper loop.
function harness(x,z,tilt,loops) {
  return {x,y:.199,z,tilt,up:Math.cos(tilt),side:Math.sin(tilt),loops};
}
const longSling=harness(.198,-.238,.526,[-.086,.127]);
const shortSling=harness(.224,-.216,.483,[-.145,.001]);
export const slingFor=weapon=>weapon==='axe'?shortSling:pole.has(weapon)?longSling:null;

// The leather keeper stays on the coat when the pole is in use.
// Pose the pole through this same centre, even when lifting it to sit.
const cloakLoop=[-.006,-.164,-.107],braidedCloak=[-.103,-.164,-.203];
const coatLoop=[-.006,.057,-.192],braidedCoat=[-.103,.057,-.263];
export const poleAngle=.699;
export function poleLoop(p){
  const long=p.hat!=='helm'&&(p.style==='braid'||p.style==='long');
  return p.cape?(long?braidedCloak:cloakLoop):(long?braidedCoat:coatLoop);
}

function keeper(g,p,j) {
  const [x,y,z]=poleLoop(p),c=Math.cos(poleAngle),s=Math.sin(poleAngle);
  g.bind=p.cape?j.cloak:j.chest;
  const lift=(p.cape?1.459:1.231)+y,back=(p.cape?-.157:-.008)+z;
  // The heel runs through the outer folds. The band arches over the
  // leather grip and has room for the shaft to tilt through a stride.
  const at=(t,u,d)=>[x+s*t+c*u,lift+c*t-s*u,back+.103*t-d];
  const heel=(p.cape?-.148:-.066)-back;
  let edge;
  for(const [u,d] of [[-.048,-heel],[-.041,.009],[-.026,.034],[0,.042],
    [.026,.034],[.041,.009],[.048,-heel]]){
    const next=[at(-.027,u,d),at(.027,u,d)];
    if(edge)g.face(Math.abs(u)>.035?dark:leather,[...edge,next[1],next[0]]);
    edge=next;
  }
  g.detail(()=>g.oval(brass,...at(0,0,.043),.011,.011,.004,6,3));
}

function straps(g,{x,y,z,up,side,loops}) {
  const at=(along,across,depth)=>[gripX+depth,h+y+up*along-side*across,z0+z+side*along+up*across];
  for(const along of loops){
    let edge=[at(along-.014,-.035,.092),at(along+.014,-.035,.092)];
    for(let i=0;i<=7;i++){
      const a=Math.PI*(i/6-.5),w=i===7?.035:.032*Math.sin(a),d=i===7?.092:x+.032*Math.cos(a);
      const next=[at(along-.014,w,d),at(along+.014,w,d)];
      g.face(i===3||i===4?cord:dark,[...edge,next[1],next[0]]);
      edge=next;
    }
    g.detail(()=>g.oval(brass,...at(along,0,x+.034),.005,.009,.009,6,3));
  }
}

function buckler(g,p) {
  const x=gripX+.102,y=1.005,paint=p.color,n=24,m=p.armorer;
  const black=0x242b31, pale=0xefe4c4;
  const enriched=p.armor==='plate'||p.armor==='mail';
  const rim=enriched?brass:0xc6954d;
  const width=.341,height=enriched?.397:.356;
  // Smooth convex linden board. A weighted rim and split brass binding keep
  // the shield readable both on an arm and on the traveller's back.
  function at(u,v,d=0) {
    const taper=enriched?1-.16*Math.max(0,-v)**2:1;
    return [x+.059*(1-u*u-v*v)+d,y+height*v,-width*u*taper];
  }
  function ring(angle,r,d=0){return at(r*Math.sin(angle),r*Math.cos(angle),d);}
  const tones=[tint(paint,.56),tint(paint,.78),tint(paint,1.07),paint,tint(paint,.727)];
  let previous;
  for(const [index,t] of [.074,.304,.481,.722,.964].entries()) {
    const first=g.xyz.length/3;
    for(let i=0;i<n;i++) {
      const v=ring(i*TAU/n,t);
      g.v(...v,tones[index],.962+.049*Math.sin(i*3));
    }
    if(previous!==undefined)g.stitch(previous,first,n);
    previous=first;
  }
  function band(a,b,lo,hi,d1,d2,c) {
    g.face(c,[ring(a,lo,d1),ring(b,lo,d1),ring(b,hi,d2),ring(a,hi,d2)]);
  }
  for(let k=0;k<n;k++) {
    const a=TAU*k/n,b=TAU*(k+1)/n;
    band(a,b,.905,.931,.012,.018,black);
    const accent=m&&selected(m,k)&&k%m.step===0;
    band(a,b,.927,1,.018,.009,accent?m.dye:tint(rim,k%6===3?.74:1));
    if(m&&k%4===0)band(a,b,.709,.802,.014,.01,m.bright);
    if(k>=9&&k<9+p.tallies)band(a+.063,b-.063,.851,.909,.012,.018,pale);
    band(a,b,1,1,.009,-.044,leather);
    g.face(wood,[[x-.045,y,0],ring(b,1,-.044),ring(a,1,-.044)]);
    g.detail(()=>{
      band(a,b,.825,.844,.009,.009,pale);
      if(k%2===1){
        const v=ring(a,.958,.016);
        g.oval(steel,...v,.012,.012,.012,5,3);
      }
    });
  }
  // Forged boss, studded collar and an enamel inset.
  g.oval(black,x+.057,y,0,.022,.116,.116,14,4);
  g.oval(rim,x+.071,y,0,.031,.105,.105,14,4);
  g.oval(iron,x+.088,y,0,.054,.084,.084,12,5);
  g.oval(brass,x+.132,y,0,.022,.043,.043,8,5);
  if(enriched||m)g.oval(m?.dye??0x234c53,x+.15,y,0,.007,.023,.023,8,5);
  badge(g,p.trim,(u,v)=>at(u*.57,.558+.319*v,.016));
  for(const s of [-1,1]){
    if(m){
      g.face(m.dye,[at(.319*s,0,.014),at(.544*s,.21,.014),at(.784*s,0,.014),at(.544*s,-.21,.014)]);
      punch(g,m,(u,v)=>at((.55+.193*u)*s,.152*v,.022),m.bright);
    }else g.face(rim,[at(.373*s,0,.013),at(.523*s,.064,.013),at(.754*s,0,.013),at(.523*s,-.064,.013)]);
    g.detail(()=>{
      if(!m)g.face(pale,[at(.484*s,0,.018),at(.534*s,.119,.017),at(.584*s,0,.018),at(.534*s,-.119,.017)]);
    });
  }
  // Two channels of pale water echo the bird above the central boss.
  for(let row=0;row<2;row++)for(let k=-5;k<5;k++) {
    const uv=(i,d)=>{
      const u=i*(row?.081:.108);
      return at(u,-.468-row*.168+.037*Math.cos(Math.PI*u*6.92)+d,.011);
    };
    g.face(row?rim:pale,[uv(k,0),uv(k,.057),uv(k+1,.057),uv(k+1,0)]);
  }
  for(const s of [-1,1]){
    const z=s*.141;
    g.beam(dark,[x-.041,y+.103,z],[x-.119,y+.047,z],.047,.039);
    g.beam(leather,[x-.119,y+.047,z],[x-.102,h,z],.047,.032);
    g.beam(dark,[x-.102,h,z],[x-.041,h-.038,z],.047,.036);
    g.box(rim,x-.057,y+.099,z,.045,.046,.059);
  }
  g.beam(dark,[x-.102,h,-.136],[x-.102,h,.136],.044,.044,7);
}

export function equipment(g, p, j) {
  if (p.weapon !== 'none') {
    g.bind = j.weapon;
    if (p.weapon === 'sword' || p.weapon === 'dagger') blade(g,p,j);
    else if (p.weapon === 'bow') bow(g,p,j);
    else haft(g,p);
    if(p.handOrb){
      g.bind=j.weapon;
      cinderWeight(g,p,p.weapon==='bow'?gripX:-gripX,h,z0);
    }
  }
  if (p.shield && p.weapon !== 'bow') {
    g.bind = j.shield;
    buckler(g,p);
    const sling=slingFor(p.weapon);
    if(sling)straps(g,sling);
  }else if(pole.has(p.weapon))keeper(g,p,j);
}
