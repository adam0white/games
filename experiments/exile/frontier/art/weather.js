// Rain and snow share the same fixed particle budgets in the valley and
// at sea. The coast integrates wind displacement separately so a gust can
// change the fall angle without moving every existing drop at once.
import { TAU } from './forms.js';
import { ink, FLAKE, SPARK } from './particles.js';

const snow=ink(0xe9f6fa),rain=ink(0xcadce3),dusk=ink(0xffe486),ivory=ink(0xfff5cc);
const wrap=(t,size)=>t-size*Math.floor(t/size+.5);

export function weather(fx,r) {
  // Wrap a world-space volume around the lens, never a screen-space overlay.
  const flakes=Array.from({length:720},()=>({x:r()*24,y:r()*16,z:r()*24,phase:r()*TAU,s:r()}));
  return (w,cam,t,sparse,reduced,night,flow)=>{
    const c=cam.position, rainy=w.weather==='storm'||w.weather==='rain', cold=w.weather==='snow';
    const wind=flow?.windX??(w.weather==='storm'?4.1:1.901),across=flow?.windZ??-.735;
    const dx=flow?.driftX??t*wind,dz=flow?.driftZ??t*across;
    const density=(sparse?.42:1)*(reduced?.21:1);
    const n=Math.ceil((cold?397:w.weather==='storm'?708:rainy?451:0)*density);
    const right=cam.matrixWorld.elements;
    for(let i=0;i<n;i++){
      const q=flakes[i], tilt=q.s*.257;
      const fall=cold?1.181+tilt:12.337+tilt*10;
      const y=c.y+wrap(q.y-t*fall-c.y,16);
      const x=c.x+wrap(q.x+dx*(cold?.34:1)-c.x+(cold?.584*Math.sin(t+q.phase):0),24);
      const z=c.z+wrap(q.z-c.z+dz,24);
      const d2=(c.x-x)**2+(c.z-z)**2;
      if(d2<.834 || d2>144)continue;
      const fade=1-d2/144;
      if(cold)fx.point(x,y,z,snow,fade*.758,.043+q.s*.041,FLAKE);
      else {
        const width=.009+q.s*.006, x0=x-right[0]*width,z0=z-right[2]*width, x1=x+right[0]*width,z1=z+right[2]*width;
        const h=(.073+tilt)*(reduced?.45:1), drift=h*wind/fall,slide=h*across/fall;
        fx.strip(x0,y,z0,x1,y,z1,x1-drift,y+h,z1-slide,x0-drift,y+h,z0-slide,rain,fade*.373,0);
      }
    }
    if (flow||rainy||cold||w.season==='winter'||reduced)return;
    // Insect motes at the edge of the verge, strongest at dusk.
    const count=sparse?15:38;
    for(let i=0;i<count;i++) {
      const q=flakes[71+i], s=q.phase;
      const x=c.x+wrap(q.x+.934*Math.sin(t*.38+s)-c.x,17);
      const z=c.z+wrap(q.z+.785*Math.cos(t*.472+s)-c.z,17);
      const y=c.y+wrap(q.y+.381*Math.sin(t*.957+s)-c.y,6.6);
      const pulse=.43+.381*Math.sin(t*(1.1+q.s)+s);
      fx.point(x,y,z,night>.42?dusk:ivory,(.48+.442*night)*pulse,.032+.061*night,SPARK);
    }
  };
}
