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

export function profile(p){
  const index=p.face??(p.identity?1+hash(p.identity)%5:p.role==='hero'?0:hash(p.seed+'-profile')%6);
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
    const pad=smooth((1.66-y)/.027)*smooth((y-1.602)/.028)*smooth((Math.abs(x)-.022)/.036)*smooth(z/.074);
    v[i]=x*lerp(1,width,fall);
    v[i+1]=y+(y-1.662)*(length-1)*fall;
    v[i+2]=z+(z-.021)*(shape.depth-1)*fall+pad*shape.full;
  }
}
