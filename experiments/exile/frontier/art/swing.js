// Author the contact frame once. Each weapon and difficulty has a different
// wind-up and recovery in the simulation, measured in whole ticks.
export function contactTime(phase,contact,hit=.5) {
  const c=Math.min(.995,Math.max(.005,contact));
  return phase<c ? phase*hit/c : hit+(phase-c)*(1-hit)/(1-c);
}

// Keys are pelvis-local. Hand xyz, haft pitch, yaw, roll, torso yaw, forward
// lean, advance and dip. Shoulder and elbow positions come from arm IK.
const guard=[-.356,.012,.302,.287,-.48,.08,0,.036,0,.015];
const cut=[
  guard,
  [-.636,.652,.082,-.716,-1.49,.35,-.674,-.095,-.038,.054],
  [-.147,.414,.796,.029,.072,1.12,.417,.157,.185,.089],
  [.215,.098,.447,.498,1.684,1.33,.967,.271,.189,.148],
];
const returnCut=[
  guard,
  [.169,.108,.382,.372,1.829,1.19,.925,.192,.074,.111],
  [-.121,.346,.786,-.115,.122,1.40,.476,.185,.159,.086],
  [-.537,.694,.249,-.624,-1.782,.69,-.498,-.094,.043,.043],
];
// A captain changes intent on the first contact frame. Start the return
// from that exact position, carry the blade low past the shield, then
// reverse the hips and lift the point across the target's centre line.
const backhand=[
  cut[2],
  [.199,.058,.416,.46,1.862,1.28,.952,.236,.137,.155],
  returnCut[2],returnCut[3],guard
];
// Release the club at the same point used by defence.brandArc. The pitch
// and closing turn of the wrist continue into the projectile's first turn.
export const RELEASE_PITCH=-.726;
const pitch=[
  [-.393,.086,.238,-1.104,-.293,.057,-.17,.038,0,.019],
  [-.484,.733,-.242,-2.216,-.338,-.081,-.835,-.199,-.102,.091],
  [-.2,.747,.394,RELEASE_PITCH,0,0,.521,.068,.136,.039],
  [.136,.063,.411,.996,.618,.088,1.08,.346,.229,.137],guard
];
const cleave=[
  guard,
  [-.295,.952,.183,-2.065,-.594,.017,-.346,-.266,-.043,.028],
  [-.112,.412,.788,.071,.055,.239,.611,.223,.199,.097],
  [-.053,-.046,.491,.831,.31,.127,.682,.389,.212,.133],
];
// Send the point toward the centre line from outside the elbow. A long
// shaft needs room behind the hand throughout wind-up and recovery.
export const pole = new Set(['staff','spear','rod']);
const thrust=[
  [-.363,.038,.263,.119,-.095,.024,0,.04,0,.016],
  [-.449,.245,-.223,1.337,.222,.104,-.924,-.035,-.063,.141],
  [-.346,.305,.878,1.405,.197,.031,.745,.218,.267,.124],
  [-.362,.353,.739,1.289,.221,.015,.723,.198,.236,.127],
];
const jab=[
  guard,
  [-.368,.307,-.097,-.176,.181,.19,-.705,.08,-.015,.137],
  [-.071,.414,.846,.06,.037,.69,.849,.288,.294,.143],
  [-.161,.286,.674,.31,.203,.466,.783,.278,.253,.141],
];
const hew=[
  [-.179,.082,.328,.487,-.14,.028,.048,.122,.047,.088],
  [-.125,.742,.209,-1.997,.245,.018,-.201,-.283,-.016,.049],
  [-.027,.289,.536,.145,-.051,0,.092,.291,.177,.127],
  [.047,.006,.435,.892,.113,.024,.135,.451,.216,.186],
];

function ease(t){return t*t*(3-2*t);}

// Rest at both ends. A shared tangent across the contact frame keeps the
// blade moving at full speed when it crosses the target.
export function stroke(out,weapon,combo,phase,work,returning=false,brand=false) {
  const heavy=work||weapon==='hammer'||weapon==='pick'||weapon==='maul';
  const path=brand?pitch:heavy?hew:pole.has(weapon)?thrust:returning?backhand:
    weapon==='dagger'&&combo!==2?jab:
    combo===2?returnCut:combo===3||weapon==='axe'?cleave:cut;
  let a=0,b=0,c=0;
  if(phase<.237){
    const t=phase/.237;
    b=returning?t+t*t*(1-t):ease(t);
  }
  else if(phase<=.5) {
    const f=(phase-.237)/.263, slope=.5*f*f*(f-1);
    a=ease(f);b=1-a-slope;c=slope;
  }else if(phase<.763){
    const f=(phase-.5)/.263,slope=.5*f*(1-f)*(1-f);
    a=1-ease(f);b=-slope;c=1-a+slope;
  }else c=1-ease((phase-.763)/.237);
  const rest=1-a-b-c,base=phase>.763&&path[4]||path[0];
  for(let i=0;i<10;i++)out[i]=rest*base[i]+b*path[1][i]+a*path[2][i]+c*path[3][i];
}
