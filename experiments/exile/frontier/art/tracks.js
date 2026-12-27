// Local, fading impressions in soft surfaces. Draw after projectiles and
// warnings so a large herd can never use the space needed for a combat cue.
import { bank, ground, onBridge, waterLevel } from '../valley.js';
import { needleFloor } from '../needle.js';
import { HZ } from '../mechanics.js';
import { sat } from './forms.js';
import { ink } from './particles.js';

const blue=ink(0x536b7c),silt=ink(0x483626),lip=ink(0xe7f0f4);

export function tracks(fx){
  const capacity=52,prints=Array.from({length:capacity},()=>({life:0}));
  let cursor=0;
  function stamp(w,q,x,y,z,c,s,damp){
    const snow=w.season==='winter'||y>35;
    const mud=w.weather==='rain'||w.weather==='storm'||bank(x,z,w.seed)<1.74;
    if(!snow&&!mud&&!damp||y<waterLevel(w)+.036||needleFloor(x,z,-999)>-999||onBridge(w,x,z))return;
    // Cache a tiny tangent plane at contact. No terrain queries on redraw.
    const dx=(ground(x+.17,z,w.seed)-y)/.17;
    const dz=(ground(x,z+.17,w.seed)-y)/.17;
    if(dx*dx+dz*dz>.59)return;
    const a=prints[cursor];
    cursor=(cursor+1)%capacity;
    a.type=q.mounted?'shoe':q.kind==='boar'?'boar':q.kind==='deer'||q.kind==='sheep'?'split':q.kind==='wolf'?'paw':'boot';
    a.x=x;a.y=y+.029;a.z=z;a.c=c;a.s=s;
    a.side=c*dx+s*dz;a.forward=s*dx-c*dz;
    a.cold=snow;a.born=w.tick;a.life=(snow?27:mud?9:4.5)*HZ;
  }
  function strip(a,from,to,d,w1,w2,color,alpha){
    const {x,y,z,c,s,side,forward:f}=a,l=d-w1,r=d+w1,q=d+w2,k=d-w2;
    fx.strip(x+c*l+s*from,y+side*l+f*from,z+s*l-c*from,
      x+c*r+s*from,y+side*r+f*from,z+s*r-c*from,
      x+c*q+s*to,y+side*q+f*to,z+s*q-c*to,
      x+c*k+s*to,y+side*k+f*to,z+s*k-c*to,color,alpha,alpha*.79);
  }
  function update(w,p,sparse){
    const count=sparse?18:capacity,max=sparse?9*9:17*17,water=waterLevel(w);
    for(let j=0;j<count;j++){
      const a=prints[(cursor+capacity-1-j)%capacity],age=w.tick-a.born;
      if(!a.life||age<0||age>=a.life)continue;
      if(a.y<=water||a.cold!==(w.season==='winter'||a.y-.029>35)){a.life=0;continue;}
      const d=(p.x-a.x)**2+(p.z-a.z)**2;
      if(d>max)continue;
      const c=a.cold?blue:silt,alpha=.571*sat((1-age/a.life)*2.68)*sat((1-d/max)*2.14);
      if(a.type==='boot'){
        strip(a,-.133,-.061,0,.045,.057,c,alpha);
        strip(a,-.032,.091,0,.051,.069,c,alpha);
        strip(a,.091,.144,0,.069,.033,c,alpha);
        if(a.cold)strip(a,.144,.163,0,.033,.047,lip,alpha*.68);
      }else if(a.type==='shoe'){
        for(const s of [-1,1])strip(a,-.101,.058,.077*s,.014,.021,c,alpha);
        strip(a,.058,.103,0,.094,.048,c,alpha);
      }else if(a.type==='paw'){
        strip(a,-.065,.013,0,.033,.061,c,alpha);
        for(let s=-1;s<=1;s++)strip(a,.014,.079-Math.abs(s)*.027,.053*s,.018,.015,c,alpha);
      }else if(a.type==='boar'){
        for(const s of [-1,1]){
          strip(a,-.069,.014,.043*s,.037,.041,c,alpha);
          strip(a,.014,.096,.045*s,.041,.024,c,alpha);
          strip(a,-.142,-.098,.084*s,.017,.023,c,alpha);
          if(a.cold)strip(a,.096,.115,.049*s,.024,.032,lip,alpha*.548);
        }
      }else{
        for(const s of [-1,1])strip(a,-.079,.082,.031*s,.027,.009,c,alpha);
      }
    }
  }
  return {stamp,update,clear(){for(const a of prints)a.life=0;}};
}
