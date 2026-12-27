// Survey coordinates in valley metres. The pass is one continuous walking
// surface. Rails, buttresses and a bed of fallen stone close the sides. The
// opening at Greyspine is the only way in or out, even in a high terrain seed.
const survey=[
  [-53,-149.2,40,1.68],[-60,-153,43,1.69],[-62,-158,46.5,1.72],[-58,-164,50,1.76],
  [-50,-166,53,1.67],[-46,-164,54.2,1.61],[-33,-158,56.8,1.47],[-20,-152,53.5,2.72],
];
export const NEEDLE_ROUTE=Object.freeze(survey.map(([x,z,y,width])=>Object.freeze({x,z,y,width})));
export const NEEDLE_BELL=NEEDLE_ROUTE.at(-1);
export const NEEDLE_PIERS=Object.freeze([
  [-62,-158,4.36,46.5],[-58,-164,4.86,50],[-50,-166,4.96,53],
  [-46,-164,4.41,54.2],[-20,-152,5.82,53.5],
].map(([x,z,r,y])=>Object.freeze({x,z,r,y})));
const entry=NEEDLE_ROUTE[0];
const route=NEEDLE_ROUTE.slice(1).map((b,i)=>{
  const a=NEEDLE_ROUTE[i],length=Math.hypot(b.x-a.x,b.z-a.z);
  return {a,b,length,x:(b.x-a.x)/length,z:(b.z-a.z)/length};
});

// Adjacent flights share a mitred joint. Along a section, d is distance from
// its centre line. Each rail meets the next at the exact same x, y and z.
function bevel(i) {
  const a=route[Math.max(0,i-1)],b=route[Math.min(route.length-1,i)];
  const cos=1+a.x*b.x+a.z*b.z;
  return {x:(a.z+b.z)/cos,z:-(a.x+b.x)/cos};
}
for(let i=0;i<route.length;i++){
  const s=route[i];
  s.left=bevel(i);s.right=bevel(i+1);
  s.start=s.left.x*s.x+s.left.z*s.z;
  s.end=s.right.x*s.x+s.right.z*s.z;
  Object.freeze(s);
}

const blend=(a,b,t)=>a+(b-a)*t;
const bound=(x,z,r)=>x>=-67-r&&x<=-13+r&&z>=-172-r&&z<=-144+r;
const distance2=(x,z,p)=>(x-p.x)**2+(z-p.z)**2;
const last=route.at(-1);
// The sight at Greyspine is trained on the bell, above the landing's centre.
export const NEEDLE_CHIME=Object.freeze({x:NEEDLE_BELL.x+.69*last.x,
  y:NEEDLE_BELL.y+4.72,z:NEEDLE_BELL.z+.69*last.z});

export const NEEDLE_BEACON=Object.freeze({x:-46.7,z:-148.3,angle:-.55,y:40});
export const NEEDLE_SIGHT=Object.freeze({x:.53,z:1.707,h:2.31});

// A standing observer behind the two apertures. The camera convention is
// north at zero, yaw positive east and pitch negative above the horizon.
export function needleView(beacon=NEEDLE_BEACON,elevation=NEEDLE_BEACON.y){
  const {x,z,h}=NEEDLE_SIGHT,c=Math.cos(beacon.angle),s=Math.sin(beacon.angle);
  const X=beacon.x+x*c+z*s,Z=beacon.z+z*c-x*s;
  const dx=NEEDLE_CHIME.x-X,dz=NEEDLE_CHIME.z-Z,dy=NEEDLE_CHIME.y-elevation-h;
  const t=(h-1.66)/dy;
  return {x:X-dx*t,y:elevation+1.66,z:Z-dz*t,
    yaw:Math.atan2(dx,-dz),pitch:-Math.atan2(dy,Math.hypot(dx,dz))};
}

export function needleSection(i,t,u=0) {
  const {a,b,left,right}=route[i];
  const d=u*blend(a.width,b.width,t);
  return {x:blend(a.x+d*left.x,b.x+d*right.x,t),
    z:blend(a.z+d*left.z,b.z+d*right.z,t),y:blend(a.y,b.y,t)};
}

function fraction(s,x,z) {
  const dx=x-s.a.x,dz=z-s.a.z,side=dx*s.z-dz*s.x;
  return (dx*s.x+dz*s.z-side*s.start)/(s.length+side*(s.end-s.start));
}

function flight(x,z,r) {
  for(let i=0;i<route.length;i++){
    const s=route[i],dx=x-s.a.x,dz=z-s.a.z,d=dx*s.z-dz*s.x;
    if(Math.abs(d)>Math.max(s.a.width,s.b.width)-r)continue;
    const t=(dx*s.x+dz*s.z-d*s.start)/(s.length+d*(s.end-s.start));
    if(t>=-1e-9&&t<=1+1e-9&&Math.abs(d)<=blend(s.a.width,s.b.width,t)-r+1e-8)return i;
  }
  const along=(x-NEEDLE_BELL.x)*last.x+(z-NEEDLE_BELL.z)*last.z;
  const rad=NEEDLE_BELL.width-r;
  if(rad>0&&along>=0&&distance2(x,z,NEEDLE_BELL)<=rad*rad)return route.length;
  return -1;
}

function shoulder(x,z,r) {
  for(const p of NEEDLE_PIERS)if(distance2(x,z,p)<(p.r+r)**2)return true;
  for(const s of route){
    const dx=x-s.a.x,dz=z-s.a.z;
    const t=Math.min(s.length,Math.max(0,dx*s.x+dz*s.z));
    const w=.681+Math.max(s.a.width,s.b.width)+r;
    if((dx-s.x*t)**2+(dz-s.z*t)**2<w*w)return true;
  }
  return false;
}

export function needleFloor(x,z,groundY) {
  if(!bound(x,z,0))return groundY;
  const i=flight(x,z,0);
  if(i<0)return groundY;
  if(i===route.length)return NEEDLE_BELL.y;
  const s=route[i];
  return blend(s.a.y,s.b.y,fraction(s,x,z));
}

export function needleBlocked(x,z,r=.35) {
  if(!bound(x,z,r)||!shoulder(x,z,r))return false;
  const dx=x-entry.x,dz=z-entry.z,a=route[0];
  const along=dx*a.x+dz*a.z;
  if(along<0&&along>=-4-r&&Math.abs(dx*a.z-dz*a.x)<entry.width-r-.6*along)return false;
  return flight(x,z,r)<0;
}

export function needleReserved(x,z,r=0) {
  return bound(x,z,r)&&(shoulder(x,z,r)||distance2(x,z,entry)<(4+r)**2);
}

// At bends advance the marker shortly before the mitre. This lets a runner
// round the corner instead of chasing a point directly under their feet.
export function needleNext(point,returning=false) {
  const {x,z}=point;
  const i=flight(x,z,0);
  if(i<0)return !returning&&distance2(x,z,entry)<1.18?route[0].b:entry;
  if(i===route.length)return returning?last.a:NEEDLE_BELL;
  if(returning)return NEEDLE_ROUTE[Math.max(0,i-(distance2(x,z,route[i].a)<1.18?1:0))];
  return NEEDLE_ROUTE[Math.min(route.length,i+(distance2(x,z,route[i].b)<1.18?2:1))];
}

// Crags lean away from the stairs. Shared sections keep the third-person lens
// out of the rock without shortening it every time the player passes a rail.
export const NEEDLE_SPIRES=Object.freeze([
  [-64.94,-158.59,1.07,43.7,-66.11,-158.89,54.34],
  [-61.27,-166.83,1.36,47.2,-59.91,-168.19,58.14],
  [-51.26,-169.48,1.32,49.4,-49.23,-170.91,63.56],
  [-48.09,-169.03,1.82,49.7,-43.62,-170.42,72.05],
  [-18.58,-156.69,1.83,50.9,-22.39,-158.42,68.73],
  [-16.31,-153.82,1.16,50.2,-17.52,-154.96,62.09],
].map(([x,z,r,y,tx,tz,h])=>Object.freeze({x,z,r,y,tx,tz,h})));

export function needleSpireAt(p,t){
  return {x:blend(p.x,p.tx,t),z:blend(p.z,p.tz,t),r:p.r*(1-.918*t*t),y:blend(p.y,p.h,t)};
}

export function needleOccludes(x,y,z){
  if(x< -68||x> -13||z< -173||z> -144||y>73)return false;
  for(const p of NEEDLE_SPIRES){
    if(y>p.h+.24)continue;
    const t=Math.max(0,(y-p.y)/(p.h-p.y));
    if((x-blend(p.x,p.tx,t))**2+(z-blend(p.z,p.tz,t))**2<(p.r*(1-.918*t*t)+.28)**2)return true;
  }
  for(const p of NEEDLE_PIERS){
    const q=(p.y-y-.27)*1.07;
    if(q>0&&distance2(x,z,p)<Math.min(p.r+.17,q)**2)return true;
  }
  const dx=x-NEEDLE_BELL.x,dz=z-NEEDLE_BELL.z,dy=y-NEEDLE_BELL.y;
  const side=Math.abs(dx*last.z-dz*last.x);
  const forward=dx*last.x+dz*last.z-.69;
  if(dy<-.3||dy>7.1||side>3.211||Math.abs(forward)>1.46)return false;
  if(dy>4.74)return true;
  return dy>3.05&&side<1.44||Math.abs(side-2.715)<.405&&Math.abs(forward)<.59;
}
