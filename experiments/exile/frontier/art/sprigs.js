// Four branch shapes occupy the alpha channel of the bark texture. Each
// attached spray has a fixed orientation in the crown. Moving the camera
// reveals gaps between leaves instead of turning cards to face the player.
import { random, sat } from './forms.js';

export function leafStamps(data,n){
  const size=n/2;
  for(let kind=0;kind<4;kind++){
    const r=random('Alder · leaves '+kind);
    const base=(kind&1)*size+(kind>>1)*size*n;
    function stroke(x,y,u,v,w,leaf=false){
      const dx=u-x,dy=v-y,h=Math.hypot(dx,dy);
      const l=Math.max(2,Math.floor(Math.min(x,u)-w-1));
      const a=Math.min(size-3,Math.ceil(Math.max(x,u)+w+1));
      const b=Math.max(2,Math.floor(Math.min(y,v)-w-1));
      const t=Math.min(size-3,Math.ceil(Math.max(y,v)+w+1));
      if(h<.001)return;
      for(let j=b;j<=t;j++)for(let i=l;i<=a;i++){
        const f=((i-x)*dx+(j-y)*dy)/(h*h);
        if(f<0||f>1)continue;
        const dist=Math.abs((i-x)*dy-(j-y)*dx)/h;
        const radius=w*(leaf?4*f*(1-f):1-.38*f);
        if(dist>radius+.63)continue;
        const k=(base+i+j*n)*4+3;
        data[k]=Math.max(data[k],Math.round(255*sat(.57+radius-dist)));
      }
    }
    const middle=size*.5;
    stroke(middle,1,middle,114,kind===3?2.87:2.46);
    const rows=kind===3?7:5;
    for(const sign of [-1,1])for(let k=0;k<rows;k++){
      const y=8+k*(99/rows)+sign*4.27;
      const spread=(43+7*r())*(1-.532*(k/rows)**2);
      const tip=middle+spread*sign;
      const top=y+14+12*r();
      stroke(middle,y,tip,top,1.42);
      const count=kind===3?11:6;
      for(let j=0;j<count;j++){
        const f=(j+.45)/count;
        const a=middle+(tip-middle)*f,b=y+(top-y)*f;
        const h=kind===1?18+9*r():kind===3?14+9*r():14+7*r();
        const yaw=(j%2?.684:2.33)+(r()-.5)*1.02;
        const length=h*(.724+.611*r());
        const width=(kind===0?6.24:kind===3?1.996:4.52)*(.731+.46*r());
        stroke(a,b,a+Math.sin(yaw)*sign*length,b+Math.cos(yaw)*length,width,true);
      }
    }
    stroke(middle,96,middle,126,6.42,true);
  }
}

export function frond(g,kind,c,a,b,d,e){
  const stamp=kind===4?3:kind;
  const verts=g.fronds??=[];
  const k=g.v(...a,c,.641);
  g.v(...b,c,.84);
  g.v(...d,c,1.284);
  g.v(...e,c,1.017);
  g.quad(k,k+1,k+2,k+3);
  verts.push(k,stamp);
}

export function stamps(g,geometry){
  // Wood already uses the three-dimensional projection in the shader, so
  // its ordinary UV attribute can carry these coordinates at no extra cost.
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,-1,0);
  if(!g.fronds)return;
  for(let i=0;i<g.fronds.length;i+=2){
    const k=g.fronds[i],id=g.fronds[i+1];
    const x=(id&1)*.5,y=(id>>1)*.5;
    uv.setXY(k,x,y);uv.setXY(k+1,x+.5,y);
    uv.setXY(k+2,x+.5,y+.5);uv.setXY(k+3,x,y+.5);
  }
}
