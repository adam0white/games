// Needle Gate in the same metres as the survey. Paint the fixed rock and
// masonry once. The suspended bell stays upright as the traveller turns.
import { mulberry32 } from '../../kit/seed.js';
import { NEEDLE_ROUTE, NEEDLE_BELL, NEEDLE_PIERS, NEEDLE_SPIRES, needleBlocked, needleSection } from './needle.js';

const ink='#302a28',chalk='#fff1c6',slate='#283540',tau=2*Math.PI;
const X=-68,Z=-173,W=56,H=30,scale=28;

function line(c,a,b,colour,width){
  c.strokeStyle=colour;c.lineWidth=width;c.beginPath();
  c.moveTo(a.x,a.z);c.lineTo(b.x,b.z);c.stroke();
}
function disc(c,x,z,r,colour){
  c.fillStyle=colour;c.beginPath();c.arc(x,z,r,0,tau);c.fill();
}

// The shoulder includes the fallen rock at each pier and a flared gap
// at Greyspine. Sample the solid itself, leaving the gap open even on a
// valley seed where the background terrain is as high as the landing.
function cliffs(c){
  const mask=document.createElement('canvas'),rng=mulberry32(314);
  mask.width=W*scale;mask.height=H*scale;
  const ctx=mask.getContext('2d');
  // Scan in strides narrower than a shoulder. Refine each transition to
  // a single texel, rather than checking all 1.3 million points.
  for(let j=0;j<H*scale;j++){
    const z=Z+(j+.5)/scale;
    let start=null;
    for(let i=8;i<=W*scale;i+=8){
      const solid=needleBlocked(X+i/scale,z,0);
      if(solid===(start!==null))continue;
      let edge=i;
      for(let d=4;d;d>>=1)if(needleBlocked(X+(edge-d)/scale,z,0)===solid)edge-=d;
      if(solid)start=edge;
      else{
        ctx.fillRect(start,j,edge-start,1);
        start=null;
      }
    }
  }
  c.save();
  c.fillStyle=slate;c.fillRect(X,Z,W,H);
  function shard(x,z,r,high){
    const sides=high?8:5,points=[];
    for(let i=0;i<sides;i++){
      const a=tau*(i+rng()*.39)/sides,d=r*(.82+.25*rng());
      points.push({x:x+d*Math.cos(a),z:z+d*Math.sin(a)});
    }
    for(let i=0;i<sides;i++){
      const a=points[i],b=points[(i+1)%sides];
      const lit=a.z+a.x<x+z;
      c.fillStyle=high?(lit?'#8898a2':'#455665'):(lit?'#55616a':'#3c4652');
      c.beginPath();c.moveTo(x-r*.14,z-r*.32);
      c.lineTo(a.x,a.z);c.lineTo(b.x,b.z);c.fill();
      line(c,a,b,slate,.064);
    }
    if(high){
      const tip={x:x-r*.14,z:z-r*.32};
      for(const i of [1,3,5,7])line(c,points[i],tip,i===5?'#d9e1db':'#354754',.055);
      disc(c,tip.x,tip.z,.12,chalk);
    }
  }
  for(const p of NEEDLE_PIERS){
    for(let i=0;i<30;i++){
      const a=tau*i/30;
      shard(p.x+Math.cos(a)*p.r*.75,p.z+Math.sin(a)*p.r*.75,.48+rng()*.95);
    }
  }
  for(let i=0;i<NEEDLE_ROUTE.length-1;i++){
    for(const side of [-1,1])for(let j=0;j<24;j++){
      const q=needleSection(i,j/24,side*(1.19+rng()*.24));
      shard(q.x,q.z,.25+.45*rng());
    }
  }
  for(const p of NEEDLE_SPIRES)shard(p.x,p.z,p.r,true);
  // Composite once. Re-clipping every facet against thousands of scan
  // lines can stall a software canvas on WebKit.
  c.globalCompositeOperation='destination-in';
  c.drawImage(mask,X,Z,W,H);
  c.restore();
}

function stairs(c){
  const last=NEEDLE_ROUTE.length-2,point=needleSection;
  const deck='#ddc79a',wood='#6a4936';
  // The landing ends with a semicircle, tangent to the last flight.
  const {x,z,width}=NEEDLE_BELL;
  const prev=NEEDLE_ROUTE[last],a=Math.atan2(z-prev.z,x-prev.x);
  c.beginPath();c.arc(x,z,width,a-Math.PI/2,a+Math.PI/2);
  c.fillStyle=deck;c.fill();
  for(const [size,colour] of [[.39,ink],[.23,wood],[.087,chalk]]){
    c.lineWidth=size;c.strokeStyle=colour;c.stroke();
  }
  for(let i=0;i<=last;i++){
    const from=NEEDLE_ROUTE[i],to=NEEDLE_ROUTE[i+1];
    const count=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.56);
    const left=t=>point(i,t,-1),right=t=>point(i,t,1);
    c.beginPath();
    for(const q of [left(0),left(1),right(1),right(0)])c.lineTo(q.x,q.z);
    c.fillStyle=deck;c.fill();
    for(let j=0;j<count;j++){
      const t=j/count;
      line(c,left(t),right(t),'#705041',.137);
      const edge=Math.max(0,t+(to.y>from.y?.17:-.17)/count);
      line(c,left(edge),right(edge),chalk,.087);
      const join=j%2?.31:-.31;
      line(c,point(i,t,join),point(i,(j+1)/count,join),'#aa845f',.041);
    }
    for(const rail of [left,right]){
      const length=Math.ceil(count/4);
      for(const [size,colour] of [[.43,ink],[.27,wood],[.094,chalk]])line(c,rail(0),rail(1),colour,size);
      for(let k=0;k<=length;k++){
        const q=rail(k/length);
        disc(c,q.x,q.z,.238,ink);disc(c,q.x,q.z,.154,'#c48c48');
        disc(c,q.x-.032,q.z-.037,.074,chalk);
      }
    }
  }
  // A brass inlay at the foot and a compass rose beneath the bell.
  for(const q of [NEEDLE_ROUTE[0],NEEDLE_BELL]){
    const r=q===NEEDLE_BELL?1.39:.68;
    disc(c,q.x,q.z,r,ink);disc(c,q.x,q.z,r*.94,'#c38d48');
    disc(c,q.x,q.z,r*.84,'#345063');
    c.beginPath();
    for(let i=0;i<16;i++){
      const a=i*tau/16,d=r*(i%2?.286:i%4?.57:.79);
      c.lineTo(q.x+d*Math.cos(a),q.z+d*Math.sin(a));
    }
    c.fillStyle=chalk;c.fill();
  }
}

export function drawPass(c,p,rx,rz,layer){
  const x=Math.max(X,p.x-rx),z=Math.max(Z,p.z-rz);
  const w=Math.min(X+W,p.x+rx)-x,h=Math.min(Z+H,p.z+rz)-z;
  if(w<=0||h<=0)return layer;
  if(!layer){
    layer=document.createElement('canvas');layer.width=W*scale;layer.height=H*scale;
    const tile=layer.getContext('2d');
    tile.setTransform(scale,0,0,scale,-X*scale,-Z*scale);
    tile.lineCap=tile.lineJoin='round';
    cliffs(tile);stairs(tile);
  }
  c.drawImage(layer,(x-X)*scale,(z-Z)*scale,w*scale,h*scale,x,z,w,h);
  return layer;
}

export function surveyBell(c,shape,oval,at,u,elapsed){
  c.save();c.translate(at.x,at.y);c.scale(u,u);
  c.lineWidth=.076;
  for(const s of [-1,1]){
    const x=s*1.61;
    oval(x,0,.32,.147,'#292a2a75',null);
    shape([x-.12,0,x-.14,-3.68,x+.14,-3.68,x+.12,0],'#935334');
    c.fillStyle='#edb465';c.fillRect(x-.086,-3.55,.055,3.33);
    shape([x-.238,0,x-.225,-.4,x+.225,-.4,x+.238,0],'#75808a');
    shape([x,-2.94,x,-3.22,x-s*.58,-3.77,x-s*.81,-3.77],'#b6753e');
    shape([x,-3.61,x+s*.44,-3.69,x+s*.62,-2.47,x+s*.36,-2.69,x+s*.17,-2.4],'#ae3f2c');
  }
  shape([-2.11,-3.72,0,-4.28,2.11,-3.72,1.84,-3.56,-1.84,-3.56],'#304858');
  shape([-2.09,-3.69,0,-4.29,2.09,-3.69,0,-4.06],'#eed797');
  c.translate(0,-3.56);
  if(elapsed>=0&&elapsed<60)c.rotate(.48*Math.sin(elapsed*.4)*(1-elapsed/60));
  oval(0,.112,.147,.187,'#d4963f');
  oval(0,1.261,.167,.197,'#e8b345');
  c.beginPath();c.moveTo(-.83,1.13);c.bezierCurveTo(-.37,.88,-.75,.23,0,.21);
  c.bezierCurveTo(.75,.23,.37,.88,.83,1.13);c.closePath();
  c.fillStyle='#eda533';c.fill();c.strokeStyle=ink;c.stroke();
  shape([.12,.27,.382,.381,.48,.58,.558,.93,.724,1.08,.31,1.08],'#a95724',null);
  shape([-.37,.894,-.316,.461,-.107,.319,-.163,.91],chalk,null);
  oval(0,1.105,.825,.141,'#ffd76a');oval(0,1.152,.655,.056,'#733a24',null);
  c.restore();
}
