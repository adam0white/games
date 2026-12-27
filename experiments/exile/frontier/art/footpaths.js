// Detail within walking distance. Sample both ends of each board from the
// same graded trail as a boot so the path holds together on the steep reach.
import { coastGround, coastPoint } from '../tidewater.js';
import { TAU, lerp, tint } from './forms.js';

const flowers={
  roads:[0xd79237,0xe7c645],green:[0xf2e3c8,0xd8be43],
  light:[0xbf6382,0xd399be],salt:[0xd19d61,0xd4c392],arch:[0x99709a,0xe3ba65]
};

function bed(g,i,seed,x,z,rng){
  const salt=i.id==='salt',light=i.id==='light';
  const hue=flowers[i.id][rng()<.62?0:1],green=salt?0x978443:light?0x596638:0x638537;
  const size=salt?.37:.285+.319*rng(),n=salt?5:9;
  for(let k=0;k<n;k++){
    const a=k*2.39996,r=.121+rng()*.589,u=x+r*Math.sin(a),v=z+r*Math.cos(a);
    const y=coastGround(i,u,v,seed);
    const h=size*(.711+.441*rng()),b=a+.186;
    const mid=[u+.051,y+h*.573,v+.016],top=[u+.146,y+h,v+.022];
    const leaf=tint(green,.723+.417*rng());
    const p=[u,y-.143,v,.6];
    for(let j=0;j<4;j++){
      const a=b+1.61*j,t=Math.sin(a),s=Math.cos(a),l=h*(.519+.069*j);
      const X=u+t*l,Y=y+h*(.247+.131*j),Z=v+s*l;
      const w=.054+.089*l,front=[X+.181*t,Y-.113,Z+.181*s,1.07];
      const tip=[X,Y+.039,Z,1.26],start=[u+w*s,y-.081,v-w*t,.582];
      g.face(leaf,[p,[X-w*s,Y,Z+w*t],tip,front]);
      g.face(leaf,[start,[X+w*s,Y,Z-w*t],tip,p]);
    }
    if(k%3!==2){
      g.face(leaf,[p,top,[u-.029,y-.067,v-.019,.71]]);
      g.face(leaf,[mid,[u+.174,y+h-.033,v+.054],top]);
      if(salt){
        g.face(hue,[[u+.119,y+h-.143,v+.008],top,[u+.233,y+h+.148,v+.051],
          [u+.208,y+h+.023,v+.044]]);
      }else{
        const [U,Y,V]=top;
        for(let j=0;j<5;j++){
          const angle=j*TAU/5,u=Math.sin(angle),v=Math.cos(angle);
          g.face(hue,[top,[U+.061*u+.032*v,Y+.049,V+.061*v-.032*u],
            [U+.086*u,Y+.032,V+.086*v],[U+.061*u-.032*v,Y+.043,V+.061*v+.032*u]]);
        }
        g.face(0xecbd43,[[U-.037,Y+.027,V-.009],[U+.019,Y+.033,V+.026],[U+.021,Y+.023,V-.034]]);
      }
    }
  }
}

function sleeper(g,i,seed,u,v,rng){
  // The planks at the wreck are shorter and salvaged from different strakes.
  const timber=i.id==='arch',c=timber?0x886449:0xa08a75;
  const width=timber?.526+.545*rng():.951+.264*rng();
  const x=u+(rng()-.5)*(timber?.38:.16);
  const z=v+(rng()-.5)*.106,depth=timber?.122:.147;
  const s=.072*(rng()-.5);
  const at=(u,v,y)=>[u,coastGround(i,u,v,seed)+y,v];
  const a=at(x-width,z-depth,.034),b=at(x+width,z-depth+s,.033);
  const d=at(x-width,z+depth,.034),e=at(x+width,z+depth+s,.034);
  g.face(tint(c,.792+.441*rng()),[a,d,e,b]);
  g.face(tint(c,.537),[d,at(d[0],d[2],-.091),at(e[0],e[2],-.091),e]);
  for(const end of [-1,1]){
    const X=x+end*(width-.097),Z=z+.043;
    const y=coastGround(i,X,Z,seed)+.038;
    g.face(timber?0x665046:0xc5ac8c,[[X-.041,y,Z-.087],[X-.013,y+.037,Z-.077],
      [X+.032,y+.027,Z+.089],[X-.035,y,Z+.082]]);
  }
}

function flags(g,i,seed,u,v,rng){
  const x=u+rng()*2.421-1.197,y=coastGround(i,x,v,seed);
  const w=.098+rng()*.264,d=w*.683;
  const c=tint(i.id==='green'?0xab9874:i.id==='salt'?0xeee6cb:0xaa8462,.743+.361*rng());
  const center=g.v(x,y+.052,v,c,1.12);
  for(let k=0;k<6;k++){
    const a=k*TAU/6;
    const X=x+w*Math.sin(a),Z=v+d*Math.cos(a);
    const Y=coastGround(i,X,Z,seed)-.041;
    g.v(X,Y,Z,c,k%2?.816:1.027);
  }
  for(let k=0;k<6;k++)g.tri(center,center+1+k,center+1+(k+1)%6);
}

export function flowerBanks(g,i,seed,map,rng){
  for(let k=1;k<i.trail.length-1;k++){
    const a=i.trail[k],b=i.trail[k+1];
    const from=(a.x-i.x)*i.c-(a.z-i.z)*i.s,to=(b.x-i.x)*i.c-(b.z-i.z)*i.s;
    const z0=(a.x-i.x)*i.s+(a.z-i.z)*i.c,z1=(b.x-i.x)*i.s+(b.z-i.z)*i.c;
    const count=i.id==='light'?3:i.id==='green'?7:4;
    for(let j=0;j<count;j++){
      const t=(j+rng()*.35)/count,x=lerp(from,to,t),z=lerp(z0,z1,t);
      if(k<15&&(i.id==='light'&&k>1||i.id==='arch'&&k<6&&rng()>.267))sleeper(g,i,seed,x,z,rng);
      else if(rng()>.304)flags(g,i,seed,x,z,rng);
    }
    for(let side=-1;side<=1;side+=2){
      const t=rng(),z=lerp(z0,z1,t),x=lerp(from,to,t)+side*(2.397+rng()*2.197);
      const p=coastPoint(i,x,z);
      if(map.occupied(p.x,p.z,.81))continue;
      bed(g,i,seed,x,z,rng);
    }
  }
}
