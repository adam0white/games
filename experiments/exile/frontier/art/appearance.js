// Alter the bind pose once. Hair, eyelids, jaw, beard and headwear follow
// the same profile, so changing an expression needs no extra morph targets.
import { hash, lerp, sat } from './forms.js';

// Natural (seeded), oval, square, heart, long, round. Keep slot zero's
// original dimensions. Face and hair choices stay independent.
const profiles=[
  null,
  {brow:.979,cheek:.991,jaw:.931,forehead:1.061,chin:1.068,depth:.979,full:.002,tilt:.079,open:1.042,nose:.967,width:.952,lip:1.018},
  {brow:1.054,cheek:1.049,jaw:1.185,forehead:.958,chin:1.013,depth:1.036,full:-.003,tilt:-.049,open:.924,nose:1.038,width:1.105,lip:1.007},
  {brow:1.086,cheek:1.056,jaw:.881,forehead:1.056,chin:.991,depth:.984,full:.003,tilt:.137,open:1.062,nose:.947,width:.911,lip:1.114},
  {brow:.959,cheek:.938,jaw:.967,forehead:1.088,chin:1.124,depth:1.052,full:-.003,tilt:-.064,open:.962,nose:1.068,width:.959,lip:.917},
  {brow:1.057,cheek:1.094,jaw:1.072,forehead:.983,chin:.912,depth:1.021,full:.008,tilt:.038,open:1.107,nose:.941,width:1.104,lip:1.069}
];

const silhouettes={mara:0,ivo:2,nell:3,tam:2,sefa:5,varric:4,oda:4,ren:0};

export function profile(p){
  const index=p.face??(p.role!=='hero'&&Object.hasOwn(silhouettes,p.identity)?silhouettes[p.identity]:p.identity?1+hash(p.identity)%5:p.role==='hero'?0:hash(p.seed+'-profile')%6);
  const shape=Number.isInteger(index)&&profiles[index];
  if(!shape)return;
  p.profile=shape;
  p.nose*=shape.nose;
  p.noseWidth*=shape.width;
  p.lipWidth*=shape.lip;
}

function smooth(t){
  const u=sat(t);
  return u*u*(3-2*u);
}

export function sculpt(g,first,shape){
  if(!shape)return;
  const v=g.xyz;
  for(let i=first;i<v.length;i+=3){
    const x=v[i],y=v[i+1],z=v[i+2];
    const fall=smooth((y-1.462)/.084);
    if(!fall)continue;
    const lower=smooth((1.65-y)/.082)*(.13+.87*smooth((z+.009)/.069));
    const upper=smooth((y-1.637)/.081);
    const width=lerp(lerp(shape.cheek,shape.jaw,lower),shape.brow,upper);
    const length=y<1.662?shape.chin:shape.forehead;
    const pad=smooth((1.674-y)/.038)*smooth((y-1.59)/.04)*smooth((Math.abs(x)-.019)/.041)*smooth(z/.082);
    v[i]=x*lerp(1,width,fall);
    v[i+1]=y+(y-1.662)*(length-1)*fall;
    v[i+2]=z+(z-.021)*(shape.depth-1)*fall+pad*shape.full*.415;
  }
}

// Deform the central plane and the two sides together, after fitting.
// A slight lean at the bridge, different orbital heights and a displaced
// chin survive a turn to profile. Keep the hairline and collar fixed.
export function balance(g,p,first){
  const v=g.xyz,side=p.likeness.slant,lean=Math.sin(p.phaseOffset);
  const age=smooth((p.age-28)/40);
  const shape=p.role==='wayfarer'?0:(p.female?.00181:.00013)-age*.00224;
  for(let i=first;i<v.length;i+=3){
    const x=v[i],y=v[i+1],z=v[i+2],a=Math.abs(x);
    const jaw=smooth((1.642-y)/.064);
    const mask=smooth((z+.021)/.09)*smooth((1.727-y)/.042);
    if(!mask)continue;
    const orbit=smooth(1-Math.abs(y-1.669)/.036);
    const bridge=smooth(1-Math.abs(y-1.635)/.048)*smooth(1-a/.037);
    const bias=smooth(a/.037)*Math.sign(x);
    v[i]+=mask*(bias*(.00041*jaw-.00144*smooth(1-Math.abs(y-1.611)/.036))+bridge*(side*.00112+lean*.00169)+jaw*.0023*lean);
    v[i+1]+=mask*(side*bias*orbit*.00097+shape*smooth((1.662-y)/.045));
    v[i+2]+=mask*bias*(lean*.0013*orbit-side*.00081*smooth((y-1.589)/.05));
  }
}
