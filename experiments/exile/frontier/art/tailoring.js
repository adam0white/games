import { lerp, mix, tint, weight } from './forms.js';
import { brass, dark, leather, linen } from './cloth.js';

const dyes={
  mara:0xf2d79e,ivo:0xbad4b8,nell:0xefdebd,tam:0x593025,
  sefa:0x52365f,oda:0x769752,ren:0x477668,varric:0x8d273a
};

// The collar rises behind the neck. At the shoulder carrying the pin
// one end crosses the other and falls in front of the upper chest.
export function collar(g,p,j){
  const w=p.build,covered=p.cape||p.armor!=='cloth',cloak=p.cape&&p.armor==='cloth';
  const base=covered?mix(p.color,0x1d2536,.211):linen;
  const scarf=p.scarfDye??p.scarf??(p.role==='pilot'?0x26495b:dyes[p.identity]??base);
  const warm=p.identity==='oda'||p.identity==='ren'||p.identity==='ivo'||p.role==='hero';
  const width=cloak?.207:covered?.165:warm?.189:.18;
  const corner=weight(j.chest,j.neck,.29);
  const fold=(q,i,k,u,v)=>{
    const t=Math.min(1,i/6);
    const twist=.014*u-.011*v-.011*v*v*(1-t);
    const pinch=Math.sin(k*1.93+1.48*t+p.phaseOffset);
    const drop=Math.max(0,v)*Math.max(0,v)*(.019+.059*(1-t));
    q[0]+=.007*u*pinch*(1-t);
    q[1]+=twist-drop+(warm?.006:.004)*pinch;
    // Follow the rising shoulder seam. A pauldron covers the end of
    // the scarf, while the cloth sleeve tucks beneath it.
    const shoulder=[1.461,1.477,1.483,1.488,1.5,1.519,1.536,1.541,1.502][i];
    const arch=Math.pow(Math.abs(u),2.7);
    q[1]+=arch*(shoulder-q[1]-(covered&&!cloak?.036*(1-t):0));
    q[2]+=.004*v*pinch*(1-t)-.009*v*(1-t);
    q[3]*=.894+.106*pinch;
    if(i===1)q[5]=p.scarf?p.pin.enamel:mix(p.trim,scarf,.391);
  };
  // The darker outer edges frame the rolled top. The inner ring meets
  // the neck without relying on the position of the jaw.
  const count=p.role==='wayfarer'?10:20;
  g.loft(scarf,[
    [1.434,width*.89*w,.171,0,-.009,.48],
    [1.444,width*w,.181,0,-.009,1.031],
    [1.451,width*.998*w,.177,0,-.011,1.183],
    [1.462,width*.928*w,.165,0,-.009,.767],
    [1.496,.154*w,.147,0,-.011,1.041],
    [1.52,.128*w,.132,0,-.012,.648,corner],
    [1.536,.108,.105,0,-.011,1.119,corner],
    [1.541,.091,.099,0,-.014,1.394,corner],
    [1.502,.072,.083,0,-.013,.479,corner]
  ],count,fold,false);
  if(p.role==='wayfarer')return;
  const thread=p.scarf?p.pin.enamel:p.identity==='mara'?0x34726c:
    p.identity==='sefa'?0xbb9250:mix(scarf,p.trim,covered?.69:.472);
  g.detail(()=>{
    const silhouette=cloak?1.079:warm?1.02:.972;
    const knots=[
      [-.099,1.466,-.051,.006],[-.138,1.478,.017,.011],[-.144,1.462,.077,.019],
      [-.13,1.432,.119,.021],[-.088,1.403,.151,.025],[-.042,1.396,.166,.031],
      [.004,1.401,.168,.033],[.053,1.416,.155,.037],[.094,1.44,.128,.034],
      [.118,1.464,.103,.022],[.124,1.478,.068,.009]
    ];
    let before;
    for(let i=0;i<knots.length;i++){
      const [x,y,z,width]=knots[i];
      const row=g.xyz.length/3;
      let a=0;
      for(const [v,pad,value] of [[-1,-.007,.474],[-.863,.002,.868],[-.677,.005,1.18],
        [-.41,.008,.882],[.342,.012,1.194],[1,-.006,.589]]){
        const d=v*width;
        const colour=a===1?thread:scarf;
        g.v(x*w*silhouette-d*(i<5?-.13:.267),y+d,z+pad-.014*v,colour,value,j.chest);
        if(i&&a)g.quad(before+a-1,before+a,row+a,row+a-1);
        a++;
      }
      before=row;
    }
  });
}

export const wearsApron=p=>p.role==='smith'||p.role==='miller'||p.role==='healer'||p.role==='boatwright';

export function pouch(g){
  const x=.146;
  const leatherEdge=tint(leather,.617);
  // A flap folds over the mouth of the purse. The two lower rings
  // turn in at the side seams. Keep the brass fastener on the flap.
  g.loft(leather,[
    [.843,.038,.021,x,.109,.572],[.865,.061,.035,x,.111,.799],
    [.939,.064,.04,x,.106,.94],[.974,.055,.027,x,.104,.766]
  ],8,(q,i,k,u,v)=>{
    q[1]+=.009*u+.004*v;
    if(Math.abs(u)>.89)q[3]*=.616;
  });
  let old;
  for(const [i,[y,z,h]] of [[.90,.152,.754],[.908,.153,1.23],[.949,.15,1.11],[.981,.122,.878],[.968,.079,.766]].entries()){
    const row=g.xyz.length/3;
    for(let k=0;k<=4;k++){
      const u=k*.5-1;
      const value=i<2?.024:.002;
      g.v(x+.062*u,y+.006*u+value*Math.abs(u),z-.018*u*u,i?leather:leatherEdge,h-.244*u*u);
      if(i&&k)g.quad(old+k-1,old+k,row+k,row+k-1);
    }
    old=row;
  }
  g.oval(brass,x,.921,.156,.013,.013,.008,6,3);
}

// Place the pin on the slope of the folded scarf. The button and its
// inlay share a rigid frame at the point where the two edges cross.
export function seatPin(g,p,first,centre){
  const v=g.xyz;
  const turn=centre?0:.574,tilt=centre?.149:.347;
  const c=Math.cos(turn),s=Math.sin(turn),a=Math.cos(tilt),b=Math.sin(tilt);
  const x=centre?0:.099*p.build;
  for(let i=first;i<v.length;i+=3){
    const u=v[i],h=v[i+1],d=v[i+2];
    const z=a*d-b*h;
    v[i]=x+c*u+s*z;
    v[i+1]=(centre?1.403:1.44)+a*h+b*d;
    v[i+2]=(centre?.18:.14)-s*u+c*z;
  }
}
