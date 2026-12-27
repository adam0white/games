import { tint } from './forms.js';

// Six alternating rows taper toward the tip. Fine bristles project beyond
// the outline. A stand keeps its grain colour when viewed across the river.
export function barley(g,x,y,z,angle,c,sparse=false){
  const a=Math.cos(angle),b=Math.sin(angle);
  const at=(u,h,v,t=1)=>[x+a*u+b*v+b*h*.347,y+h,z+b*u-a*v-a*h*.347,t];
  const grain=(u,h,v,col,t)=>{
    const p=at(u,h,v);
    return g.v(p[0],p[1],p[2],col,t);
  };
  g.face(c,[at(-.012,-.013,0,.54),at(.019,-.011,0,.71),at(.023,.093,0),
    at(.004,.209,0,1.227),at(-.029,.124,0)]);
  g.face(c,[at(0,-.014,-.02,.63),at(0,-.008,.022),at(0,.213,0,1.159)]);
  g.detail(()=>{
    for(let j=0;j<(sparse?5:10);j++){
      const h=(sparse?.033:.016)*j,d=(j%2?-1:1)*(.041-.104*h);
      const yaw=j*2.4,u=d*Math.sin(yaw),v=d*Math.cos(yaw);
      const light=tint(c,.917+.173*(j%3));
      if(!sparse){
        const k=grain(0,h,0,c,.736);
        grain(u,h+.041,v,c,1.036);
        grain(u*.79,h+.072,v*.79,light,1.232);
        grain(v*.53,h+.038,-u*.53,light,.849);
        grain(-v*.59,h+.041,u*.59,light,.74);
        g.tri(k,k+1,k+3);g.tri(k+1,k+2,k+3);g.tri(k,k+4,k+1);g.tri(k+4,k+2,k+1);
      }
      const f=sparse?.57:.36;
      g.face(light,[at(u-v*f,h+.017,v+u*f,.83),at(u+v*f,h+.021,v-u*f),
        at(u*2.276,.174+h*.892,v*2.276,1.29)]);
    }
  });
}
