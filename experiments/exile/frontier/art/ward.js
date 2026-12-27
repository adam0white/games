// Two forked hazel stakes stand outside the last furrow. Knotted wool and
// salvaged bells hang clear of the row so a person can still walk through.
import { TAU, tint } from './forms.js';
import { brass, cord, dark, iron, linen } from './cloth.js';
import { bark, copper, plank, royal } from './joinery.js';
import { cloth } from './wind.js';

function clatter(g,i,hue){
  const first=g.xyz.length;
  const h=.111+(i%3)*.048;
  g.beam(cord,[0,.058,0],[0,-h,0],.019,.019,5);
  g.oval(hue,0,-h*.48,0,.048,.041,.041,6,4);
  g.face(hue,[[.017,-h*.5,0],[.039,-h*.44,0],[.268,-.261,.021],[.172,-.282,.021]]);
  g.face(tint(hue,.76),[[0,-h*.5,0],[.028,-h*.6,0],[.12,-.319,.059],[.066,-.301,.075]]);
  g.loft(i%2?copper:0xb97532,[[-h-.177,.111,.108],[-h-.103,.067,.068],[-h-.043,.058,.057],
    [-h,.027,.023]],8,(v,k,j)=>{v[3]*=j%3===2?.738:1.164;},false);
  g.loft(brass,[[-h-.183,.117,.113],[-h-.154,.11,.106]],8,null,false);
  g.loft(dark,[[-h-.181,.103,.102],[-h-.147,.084,.087]],8);
  g.beam(iron,[0,-h-.131,0],[0,-h-.218,0],.021,.021,5);
  g.oval(brass,0,-h-.222,0,.037,.043,.037,6,4);
  cloth(g,first,0,.058,h+.243,'standard');
}

export function clatterLine(g,side,height){
  const x=3.018*side;
  const low=height(x,-2.035),high=height(x,2.035);
  const line=u=>[x+.061*side,1.873+low+(high-low)*u-.264*Math.sin(Math.PI*u),4.069*u-2.035];
  for(const s of [-1,1]){
    const z=2.035*s,y=s<0?low:high;
    g.beam(bark,[x,y-.177,z],[x+.061*side,y+1.974,z],.079,.077,7,.75);
    g.beam(plank,[x+.046*side,y+1.66,z],[x+.117*side,y+1.951,z+s*.102],.061,.069,7,.414);
    for(let i=0;i<3;i++)g.beam(i===1?royal:cord,[x+.059*side,y+1.813+i*.028,z],
      [x+.059*side,y+1.839+i*.028,z],.118,.116,7);
  }
  for(let i=0;i<12;i++){
    g.beam(cord,line(i/12),line((i+1)/12),.024,.023,5);
    if(i%2!==1)continue;
    const [u,y,z]=line(i/12);
    g.place(u,y-.037,z,side*TAU*.199,()=>clatter(g,i>>1,i%4===1?royal:linen));
  }
}
