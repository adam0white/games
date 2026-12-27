// Flowing water around the mill. One small indexed mesh holds the headrace,
// water leaving the crown, spill through the buckets, pond and spray.
import { Form, paint, tint, lerp } from './forms.js';

const foam=0xb1d9cf,blue=0x559a9f,silver=0x81bcbc;
const wave=(t,offset)=>Math.sin(t*4.7+offset)*.55+Math.cos(t*7.315-offset*.743)*.45;

function sheet(g,c,n){
  const start=g.xyz.length/3;
  for(let i=0;i<=n;i++){
    const x=i%2?1:.77;
    const a=g.v(-1,0,i,c,x),b=g.v(1,0,i,c,x*.93);
    if(i)g.quad(a-2,a-1,b,a);
  }
  return start;
}

function diamond(g,c){
  const k=g.xyz.length/3;
  g.face(c,[[0,0,-1],[-1,0,0],[0,0,1],[1,0,0]]);
  return k;
}

function partWater(part,name,g){
  const mesh=part(name,g,paint);
  mesh.castShadow=false;
  // All strips have their own prescribed, upward-facing normal. The
  // changing positions fit within a small radius throughout the cycle.
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.boundingSphere.center.set(0,1,0);
  mesh.geometry.boundingSphere.radius=5.73;
  return mesh;
}

function spread(p,k,x,y,z,w){
  p.setXYZ(k,x-w,y,z);
  p.setXYZ(k+1,x+w,y,z);
}

function fleck(p,k,x,y,z,size,dy,dz){
  p.setXYZ(k,x,y-dy,z-dz);
  p.setXYZ(k+1,x-size,y,z);
  p.setXYZ(k+2,x,y+dy,z+dz);
  p.setXYZ(k+3,x+size,y,z);
}

export function sluiceWater(part){
  const g=new Form();
  const lake=sheet(g,0x497c78,7),through=sheet(g,0x649e9d,4);
  const ripples=[];
  for(let i=0;i<13;i++)ripples.push(diamond(g,i%3?foam:silver));
  const mesh=partWater(part,'outlet',g),p=mesh.geometry.attributes.position;
  let lastTime=-1,oldFlow,oldPond;
  return (time,opening,spill,level)=>{
    const flow=Math.min(1,opening+spill);
    if(time===lastTime&&oldFlow===flow&&level===oldPond)return;
    lastTime=time;oldFlow=flow;oldPond=level;
    const surface=.346+.401*level;
    for(let j=0;j<=7;j++)spread(p,lake+2*j,0,surface+.011*wave(time,-j*1.1),-.948+.193*j,.529);
    for(let j=0;j<=4;j++){
      const f=j*.25;
      const top=.247+.223*flow-f*(.049+.139*flow)+.019*wave(time,j)-(j===4?.176:0);
      spread(p,through+2*j,0,Math.min(top,surface),.281+.154*j,.532*Math.sqrt(flow));
    }
    for(let i=0;i<13;i++){
      const f=(time*1.85+i*.367)%1,h=4*f*(1-f);
      const y=.252+.184*flow+h*.113*flow-f*(.103+.153*flow);
      const radius=h*.047*flow;
      fleck(p,ripples[i],(i-6)*.072*Math.sqrt(flow),y,.47+.469*f,radius,-radius*.376,radius*.953);
    }
    p.needsUpdate=true;
  };
}

export function millWater(part,x,y,z,r){
  const g=new Form();
  const pond=sheet(g,0x357779,8),head=sheet(g,blue,5);
  const bypass=sheet(g,blue,8);
  const left=sheet(g,blue,8),right=sheet(g,blue,8);
  const dripLeft=sheet(g,blue,4),dripRight=sheet(g,blue,4);
  const ribbons=[],drops=[];
  for(let i=0;i<8;i++){
    const origin=x+(i-3.5)*.066;
    ribbons.push({x:origin,k:sheet(g,tint(i%3===1?silver:blue,.891+.473*r()),8),
      tail:sheet(g,tint(i%2?blue:silver,.73+.394*r()),4)});
  }
  for(let i=0;i<49;i++){
    drops.push({k:diamond(g,i<40?foam:0xffdf99),start:r(),x:(r()-.5)*.628,
      lift:.062+.313*r(),length:.136+r()*.317,n:.007+r()*.023});
  }
  const mesh=partWater(part,'millrace',g);
  const p=mesh.geometry.attributes.position;
  let lastTime=-1,oldFlow,oldLoad,oldSpill,oldPond,oldReduced;
  return (time,flow,load,spill,stored,reduced)=>{
    if(time===lastTime&&flow===oldFlow&&load===oldLoad&&oldSpill===spill&&stored===oldPond&&reduced===oldReduced)return;
    lastTime=time;oldFlow=flow;oldLoad=load;oldSpill=spill;oldPond=stored;oldReduced=reduced;
    const width=Math.sqrt(flow),drain=flow*.864,level=.103+.096*stored;
    const ripple=time+width*.172;
    for(let i=0;i<9;i++)spread(p,pond+2*i,x,level+.019*wave(ripple,-i*1.17),-1.796+.421*i,.613);
    for(let i=0;i<6;i++)spread(p,head+2*i,x,3.089+.081*flow+.014*wave(ripple,-i*.742),-1.731+.376*i,.277*width);
    for(let j=0;j<=8;j++){
      const t=j*.125;
      spread(p,bypass+j*2,x-.315,1.155-1.092*t*t,-1.618+.462*t,
        spill*(.106-.047*t+.012*wave(time,j)));
    }
    for(let i=0;i<8;i++){
      const band=ribbons[i],shift=(band.x-x)*width;
      for(let j=0;j<9;j++){
        const t=j*.125;
        // The flow is horizontal at the brass lip, then leaves the chute
        // ballistically. Ribbons close against the inside of each bucket.
        const distance=t*(.363+.096*flow),drop=t*t*(.499+.048*wave(time,i*.745));
        const height=3.081+.085*flow-drop+.019*wave(time,i*.523-j*.477);
        spread(p,band.k+j*2,x+shift*(1-.114*t),height,.116+distance,.037*width);
        if(!i||i===7){
          const u=x+shift*(1-.114*t)+(i?.037:-.037)*width,k=(i?right:left)+j*2;
          p.setXYZ(k,u,height,.116+distance);
          p.setXYZ(k+1,u,height-.069*width*(1-t),.116+distance-.073*t*width);
        }
      }
      for(let j=0;j<5;j++){
        const t=j*.25,drip=.017*wave(time,i+j);
        const depth=lerp(1.113+drip,1.241+drip*3,t);
        const height=y-.531-.306*t*t-.452*t+(1-i%3)*.057;
        spread(p,band.tail+j*2,x+(band.x-x)*drain,height,depth+z,.041*drain);
        if(!i||i===7){
          const u=x+(band.x-x+(i?.041:-.041))*drain,k=(i?dripRight:dripLeft)+j*2;
          p.setXYZ(k,u,height,depth+z);
          p.setXYZ(k+1,u,height,depth+z-.061*drain);
        }
      }
    }
    for(let i=0;i<drops.length;i++){
      const d=drops[i],dust=i>=40,top=i<16;
      const s=(time*(dust?.945:2.57)+d.start)%1,h=4*s*(1-s);
      const strength=dust?flow*load:top?width:drain;
      const radius=reduced?0:d.n*h*strength;
      if(dust)fleck(p,d.k,-2.829+d.x*s,1.279-s*.154,2.261+d.x*.112,radius*.57,radius,radius*.65);
      else {
        const base=top?2.606:level;
        const x0=x+d.x*(.761+s),z0=(top?.456:1.059)+s*d.length;
        fleck(p,d.k,x0,base+h*d.lift*strength,z0,radius,radius*(1-2*s)*2.36,radius*1.617);
      }
    }
    p.needsUpdate=true;
  };
}
