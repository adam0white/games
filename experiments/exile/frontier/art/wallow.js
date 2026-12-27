// The nest, the mud bath and the prints between them are one ground mesh.
// The trail follows the same bends as the returning sounder.
import { Mesh } from '../../../kitchen/vendor/r187/three.module.js';
import { bearing, distance, ground } from '../valley.js';
import { Form, paint, random, TAU, tint, mix, distanceDetail } from './forms.js';

const earth=0x573425,peat=0x271e1b,slip=0x90613d,bark=0x514032,bleach=0xb4945a;
const straw=0xc09c57,litter=0x785638,fern=0x657838,moss=0x859343,reed=0x98974c;

// A succession of irregular rings, outside in, so the soil can turn up at
// the edge and expose a cut bank around a pressed, dark centre.
function patch(g,r,rows,n,wobble){
  const edge=Array.from({length:n},()=>1+(r()-.5)*wobble);
  let last=-1;
  for(const [x,z,h,color,rough] of rows){
    const at=g.xyz.length/3;
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      g.v(Math.sin(a)*x*edge[i],h+(r()-.5)*rough,Math.cos(a)*z*edge[i],color,.79+r()*.36);
    }
    if(last>=0)g.stitch(last,at,n);
    last=at;
  }
  g.cap(last,n,true);
}

// Rushes bow down on the side the sow uses. Sedge seed heads and a few
// torn blades survive where her shoulders do not catch them.
function tuft(g,r,x,z,scale,c,broken){
  const count=broken?6:10;
  for(let i=0;i<count;i++){
    const phi=i*2.4,u=Math.cos(phi),v=Math.sin(phi),k=.64+r()*.34;
    const h=scale*k*(broken?.293:1),w=.024*scale,d=scale*(.12+.27*r());
    const a=[x-v*w,-.077,z+u*w,.42],b=[x+v*w,-.077,z-u*w,.68];
    const p=[x+u*d*.34+v*w*1.23,h*.64,z+v*d*.34-u*w*1.23,1.06];
    const q=[x+u*d*.34-v*w*1.23,h*.64,z+v*d*.34+u*w*1.23,.89];
    const tip=[x+u*d,h,z+v*d,1.29];
    const leaf=tint(c,.836+.49*r());
    g.face(leaf,[a,b,p,q]);g.face(leaf,[q,p,tip]);
  }
  if(!broken&&r()>.55){
    const tip=[x+.079,scale*1.18,z+.114];
    g.beam(reed,[x,-.06,z],tip,.023,.019,4);
    g.beam(0x9b5a27,tip,[x+.117,scale*1.41,z+.141],.089,.073,5,.69);
  }
}

function undergrowth(g,r,bed){
  // Bent stems preserve the entrance. Hazel and old leaves make the
  // opposite bank a hiding place without blocking the route for a visitor.
  for(let i=0;i<33;i++){
    const a=i*TAU/33,u=Math.sin(a),v=Math.cos(a);
    const x=u*((bed?1.8:2.16)+.38*r()),z=v*((bed?1.526:1.826)+.24*r());
    const branch=bed&&v<-.18&&i%2===1;
    const length=branch?.662:.209;
    const h=branch?.327+r()*.422:.052+r()*.086;
    const x1=x-u*length*.38,z1=z-v*length*.49;
    g.beam(bark,[x,-.078,z],[x1,h,z1],branch?.061:.029,.047,5,.49);
    for(let j=0;j<(branch?12:5);j++){
      const t=j*2.399,dx=Math.sin(t),dz=Math.cos(t);
      const f=(.51+.48*Math.sin(j*.51))*(branch?1:.23);
      const d=.109+r()*(branch?.228:.138);
      const px=x+f*(x1-x),pz=z+f*(z1-z),y=branch?.117+h*f:.039;
      const point=(along,side,h)=>[px+d*(dx*along+dz*side),y+h,pz+d*(dz*along-dx*side)];
      const c=branch?mix(moss,fern,r()):mix(litter,bed?reed:earth,r());
      const k=branch?.061+r()*.113:.041;
      g.face(tint(c,.649+.382*r()),[point(0,0,0),point(.46,-.294,k*.717),point(1,0,k)]);
      g.face(tint(c,1.156),[point(0,0,0),point(1,0,k),point(.52,.366,k*.427)]);
    }
  }
}

function bath(g,r){
  patch(g,r,[
    [2.244,1.884,-.074,litter,.074],[2.06,1.746,.052,earth,.098],
    [1.739,1.59,.145,slip,.078],[1.477,1.452,.116,earth,.057],
    [1.393,1.322,.071,peat,.019],[1.31,1.209,.082,0x887044,.007],
    [.884,.763,.083,0x6e6247,.004],[.311,.34,.082,0x5c533f,0]
  ],26,.321);
  for(let i=0;i<28;i++){
    const a=i*TAU/28,dx=Math.sin(a),dz=Math.cos(a);
    const x=dx*(1.747+r()*.372),z=dz*(1.331+r()*.341);
    const d=.07+r()*.18;
    g.oval(tint(earth,.84+r()*.678),x,.063,z,d,.506*d,d*1.287,5,3);
    if(i%2===1)tuft(g,r,x*1.133,z*1.191,.37+r()*.543,i%3?fern:reed,Math.abs(dx)<.33);
    if(i%3===2){
      const q=[dx*1.184,.107,dz*1.143];
      g.beam(bleach,[dx*1.587,.153,dz*1.366],q,.019,.022,4,.316);
    }
  }
  g.detail(()=>{
    // Short broken reflections in the puddle. A ring of foam sits inside
    // the lip, never as tall or as bright as the river itself.
    for(let i=0;i<28;i++){
      const a=i*2.399,radius=.576+r()*.438;
      const x=Math.sin(a)*radius,z=Math.cos(a)*radius;
      const length=.047+r()*.141;
      const hue=i%4?0x9a885c:0xb8b89b;
      g.face(hue,[[x-length,.096,z],[x+.025,.097,z+.023],[x+length,.096,z-.003],[x,.096,z-.017]]);
    }
  });
  // A barkless rubbing snag. Fresh ivory scars cut through old dried mud.
  g.place(-1.785,.015,.427,.471,()=>{
    g.loft(bark,[[-.136,.26,.322],[.189,.22,.197,.033,.014],[.594,.159,.178,-.071,.106],
      [.831,.154,.137,-.112,.146]],8,(v,k,i)=>{if(k===3)v[1]+=r()*.393;v[3]*=i%2?.76:1.24;});
    g.face(bleach,[[.23,.216,.018],[.195,.279,.151],[.009,.799,.227],[.046,.671,.132]]);
    for(let i=0;i<4;i++){
      const y=.271+i*.082;
      g.beam(peat,[.224-i*.024,y,.057],[.191-i*.019,y+.017,.149],.027,.024,4,.31);
    }
    g.beam(bark,[-.07,.493,.12],[-.41,.684,.175],.176,.148,6,.463);
    for(let i=0;i<6;i++){
      const x=Math.sin(i*1.047),z=Math.cos(i*1.047);
      g.beam(bark,[x*.103,.463,z*.088],[x*.337,.233,z*.322],.183,.146,5,.692);
      g.beam(bark,[x*.337,.233,z*.322],[x*.631,.033,z*.57],.142,.129,5,.177);
    }
  });
  g.detail(()=>undergrowth(g,r,false));
}

function nest(g,r){
  patch(g,r,[
    [2.066,1.757,-.067,litter,.067],[1.843,1.48,.056,litter,.056],
    [1.488,1.097,.139,straw,.11],[1.247,1.04,.069,litter,.046],
    [.842,.731,.039,0x85703e,.033],[.33,.34,.052,0x644326,0]
  ],25,.367);
  for(let i=0;i<21;i++){
    const angle=TAU*i/21,dx=Math.sin(angle),dz=Math.cos(angle);
    if(dz>.53)continue;
    const x=dx*(1.761+r()*.227),z=dz*(1.287+r()*.193);
    tuft(g,r,x,z,.316+r()*.553,dx>.23?moss:fern,Math.abs(dx)>.786);
  }
  for(let i=0;i<117;i++){
    const a=i*2.399,dx=Math.sin(a),dz=Math.cos(a),scale=.729+r()*.453;
    const x=dx*scale*1.528,z=dz*scale*1.247;
    const d=.092+r()*.308,h=.069+r()*.064+.108*(1-Math.abs(1-scale)*3);
    const c=mix(straw,litter,r());
    g.face(c,[[x-dz*d,h-.107,z+dx*d,.688],[x+.028*dx,h,z+.028*dz],
      [x+dz*d,h-.074,z-dx*d,.946],[x-.054*dx,h-.014,z-.054*dz,1.32]]);
    if(i%7===2)g.beam(i%3?bark:bleach,[x-dz*d,.089,z+dx*d],[x+dz*d,h,z-dx*d],.037,.039,5,.522);
  }
  // A half-rotten branch and beech mast at the uphill side of the scrape.
  g.beam(bark,[-1.375,.074,-1.18],[.94,.191,-1.337],.307,.341,8,.581);
  g.beam(bleach,[.94,.191,-1.337],[1.063,.197,-1.345],.147,.163,8,.49);
  g.beam(bark,[.021,.191,-1.282],[.41,.574,-1.538],.131,.146,6,.226);
  g.detail(()=>{
    undergrowth(g,r,true);
    for(let k=0;k<23;k++){
      const x=-1.4+r()*2.75,z=-1.367-r()*.36;
      const acorn=r()*.024+.023;
      g.oval(k%3?slip:peat,x,.066,z,acorn,.046,acorn,5,3);
    }
  });
}

// Broad clefts, rounded toes and a pair of small, outlying dewclaws.
// These stay on the habitual path. Tracks from a charge fade with weather.
function hoof(g,r,x,z,yaw,s){
  g.place(x,0,z,yaw,()=>{
    for(const side of [-1,1]){
      g.place(side*.046,.021,0,side*.183,()=>{
        g.face(earth,[[-.046,.027,-.077],[.043,.024,-.079],[.041,.026,.036],
          [.019,.028,.099],[-.021,.028,.092],[-.044,.022,.007]]);
        g.face(peat,[[-.033,.031,-.055],[.032,.031,-.053],[.029,.034,.008],
          [.009,.034,.067],[-.021,.035,.036]]);
        g.face(slip,[[-.029,.029,.057],[.022,.026,.103],[.024,.01,.139],[-.021,.006,.113]]);
      });
      const u=side*.089;
      g.face(earth,[[u-.023,.052,-.13],[u+.014,.052,-.151],[u+.021,.055,-.096],[u-.012,.054,-.094]]);
    }
    if(r()>.33)g.oval(tint(slip,.578+r()*.43),.034,.041,.113,.059,.029,.026,5,2);
  },s,1,s);
}

function trail(g,a,b,r){
  const len=distance(a,b),yaw=Math.PI-bearing(a,b),dx=Math.sin(yaw),dz=Math.cos(yaw);
  for(let i=0,u=1.891;u<len-1.484;i++,u+=.401+r()*.194){
    const side=(i%2?1:-1)*(.119+.073*r())+.177*Math.cos(u*.853);
    const x=a.x+u*dx+side*dz,z=a.z+u*dz-side*dx;
    hoof(g,r,x,z,yaw+(r()-.5)*.294,.922+r()*.334);
    if(i%4===3)hoof(g,r,x+dz*.431,z-dx*.431,yaw+.132,.591);
  }
}

export function habitatGround(site,seed){
  const g=new Form(),r=random(seed+'-'+site.id);
  const {home,wallow,field,route}=site;
  g.place(home.x,0,home.z,Math.PI-bearing(home,wallow),()=>nest(g,r));
  g.place(wallow.x,0,wallow.z,Math.PI-bearing(wallow,field),()=>bath(g,r));
  g.detail(()=>{
    for(let i=1;i<route.length;i++)trail(g,route[i-1],route[i],r);
  });
  // Interpolate one quarter-metre elevation grid per clearing. Shared edges
  // and split hoofprints stay together even where the bank starts to roll.
  const heights=new Map();
  function sample(x,z){
    const key=x*4096+z;
    if(!heights.has(key))heights.set(key,ground(x*.25,z*.25,seed));
    return heights.get(key);
  }
  const y=ground(wallow.x,wallow.z,seed);
  for(let i=0;i<g.xyz.length;i+=3){
    const u=g.xyz[i]*4,v=g.xyz[i+2]*4,x=Math.floor(u),z=Math.floor(v),a=u-x,b=v-z;
    const h=(1-b)*((1-a)*sample(x,z)+a*sample(x+1,z))+b*((1-a)*sample(x,z+1)+a*sample(x+1,z+1));
    g.xyz[i]-=wallow.x;g.xyz[i+1]+=h-y;g.xyz[i+2]-=wallow.z;
  }
  const mesh=new Mesh(g.geometry(1.13),paint);
  mesh.name=site.id+' · bed and wallow';
  mesh.position.set(wallow.x,y,wallow.z);
  mesh.receiveShadow=true;
  distanceDetail(mesh,29);
  return mesh;
}
