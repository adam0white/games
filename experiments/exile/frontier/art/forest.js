// Oak, birch, ash, spruce and pine. The near and distant meshes share
// branch positions. A distant tree loses twigs and blades before it loses
// the gaps between branches. Coordinates are metres before instance scale.
import { TAU, random, mix, tint } from './forms.js';
import { frond } from './sprigs.js';

const bark=[0x634531,0xc8bda1,0x655338,0x583f31,0x814934];
const leaf=[0x608035,0x899945,0x46733a,0x23513d,0x34624e];
const dark=0x3a2b21,wood=0xc49058,lichen=0x809049;

// The top ridge of each flared root rises into the bole, while the two
// edges sink into the slope. Avoid a visible cap under the raised side.
function roots(g,c,r,n,size,scar){
  for(let i=0;i<n;i++){
    const a=i*2.399+.23*r(),s=Math.sin(a),t=Math.cos(a);
    const d=(.755+r()*.51)*size,side=.079+r()*.118;
    const v=(k,y,q,light)=>g.v(d*k*s+q*side*t,y,d*k*t-q*side*s,c,light);
    const m=v(.08,scar?.266:.367+.48*r(),0,.91);
    const u=v(.42,.126,0,.738);
    const end=v(1,-.164,.43,.76);
    for(const sign of [-1,1]){
      const x=v(.235,-.227,1.19*sign,.411);
      const y=v(.769,-.304,sign,.523);
      if(sign>0)g.quad(m,u,y,x);else g.quad(m,x,y,u);
      if(sign>0)g.tri(u,end,y);else g.tri(u,y,end);
    }
    if(i%2===1){
      const from=[s*d*.31,.233,t*d*.31];
      const to=[s*d*.639+t*.036,.035,t*d*.639-s*.036];
      g.beam(lichen,from,to,.086,.114,4,.41);
    }
  }
}

export function stump(g){
  roots(g,dark,random('coppice'),7,1,true);
  g.loft(bark[0],[[-.62,.47,.428],[.11,.322,.302],[.319,.281,.264]],11,
    (p,i,k)=>{p[3]*=k%2?.61:.99;if(i===2&&k%3===0)p[1]+=.034;});
  for(let i=0;i<4;i++){
    const q=.229-i*.051,h=.324+i*.0025;
    g.beam(i%2?wood:0xe3bf82,[0,h-.006,0],[0,h,0],2*q,2*q,11);
  }
  g.face(dark,[[.044,.334,.021],[.191,.337,.121],[.2,.337,.071]]);
  g.beam(wood,[-.157,.304,.178],[-.216,.446,.21],.044,.033,4,.1);
}

function trunk(g,i,low,r,cut){
  const narrow=i===1||i===3,c=bark[i],w=narrow?.183:.237;
  const h=i===3?8.11:i===4?7.06:i===1?7.28:6.21;
  if(low){
    g.beam(c,[0,-.717,0],[.091,h,.07],2*w,1.94*w,4,.19);
    return;
  }
  const n=narrow?8:11;
  const rows=[[-.846,.396,.377,0,0,.43],[.018,.337,.303,0,0,.676],
    [.591,w*1.1,w,.013,.023,.861],[1.71,w,w*.92,-.058,.007],
    [2.72,.81*w,w*.79,.018,-.072],[4.16,w*.59,w*.62,.078,-.092],
    [h-.69,w*.23,w*.24,.174,-.048],[h,.025,.029,.091,.07]];
  if(cut)rows.splice(0,2,[.322,w*1.183,w*1.076,.011,.012,.984]);
  g.loft(c,rows,n,(p,k,j,u,v)=>{
    const gouge=j%3===1;
    p[3]*=gouge?.711+.203*r():.931+.15*r();
    const f=(j%2?.17:-.036)*rows[k][1];
    p[0]+=f*u;p[2]+=f*v;
  });
  if(!cut)roots(g,c,r,6,narrow?.866:1,false);
  else g.beam(wood,[.011,.316,.012],[.011,.324,.012],w*2.13,w*1.944,10);
  // Dark horizontal scars on a silver trunk. Other species show a
  // broken branch or a pale line of lichen along an old split.
  if(i===1){
    for(let k=0;k<17;k++){
      const a=TAU*r(),s=Math.sin(a),t=Math.cos(a),y=.39+3.27*r();
      const radius=w*Math.max(.68,1.18-y*.13);
      const x=s*radius-.035,z=t*radius;
      g.face(0x534634,[[x-.119*t,y-.042,z+.119*s],[x,y+.026,z],
        [x+.087*t,y+.009,z-.087*s],[x,y-.052,z]]);
    }
  }else{
    for(const side of [-1,1]){
      const base=[-.041,1.91+.332*side,-.037];
      const tip=[side*.395,base[1]+.294,side*.14];
      g.beam(c,base,tip,.213,.19,6,.57);
      g.oval(wood,...tip,.061,.066,.047,6,3);
    }
    for(let j=1;j<10;j++){
      const a=r()*1.74,x=Math.sin(a),z=Math.cos(a);
      const y=.215+r()*.867,d=w*(1.2-.21*y);
      g.oval(tint(lichen,.74+.47*r()),d*x,y,d*z,.036,.038+r()*.12,.047,5,2);
    }
  }
}

// The inner crown remains opaque. Around the outside, sprays arc away
// from it in three dimensions. Birches droop. Pines have a high flat top.
function crown(g,i,low,r,x,y,z,w,h,c){
  const n=low?5:7,shift=TAU*r(),d=w*(.82+r()*.214);
  const base=g.v(x,y-.64*h,z,c,.439);
  const start=base+1,last=low?1:2;
  const sides=Array.from({length:n},()=>.79+.376*r());
  for(let k=0;k<=last;k++){
    for(let j=0;j<n;j++){
      const a=j*TAU/n+shift+.219*k,s=Math.sin(a),t=Math.cos(a);
      const u=sides[j]*(k===2?.491:k===1?.783:.737);
      const b=k===0?-.112:k===1?.314:.621;
      const v=h*(b+.374*(r()-.5));
      const val=(k===0?.643:k===1?1:1.19)*(.69+.483*r());
      g.v(x+s*w*u,y+v,z+t*d*u,c,val);
    }
    const row=start+n*k;
    if(!k){
      for(let j=0;j<n;j++)g.tri(base,row+(j+1)%n,row+j);
    }else g.stitch(row-n,row,n);
  }
  const tip=g.v(x-.17*w,y+.925*h,z+.073*d,c,1.32);
  for(let j=0;j<n;j++)g.tri(tip,tip-n+j,tip-n+(j+1)%n);
  const slender=i===1,pine=i===4;
  const extent=slender?1.32:pine?.951:1.07;
  const count=low?5:13;
  for(let j=0;j<count;j++){
    const a=shift+j*2.399,s=Math.sin(a),t=Math.cos(a);
    const high=j%3===1;
    const reach=high?.81+r()*.197:1.039+r()*.28;
    const wide=.419+.317*r(),roll=(r()-.5)*(pine?.671:.943);
    const lift=high?.577+r()*.356:slender?-.939-r()*.25:pine?-.27+r()*.41:-.481+r()*.388;
    const pt=(q,b)=>{
      const f=(1-q)*(high?.123:.316)+q*reach;
      const u=b*wide*(.749+.251*q),rise=lift*q+u*roll+(high?.341:.083)*(1-q)+.153*q*b;
      return [x+w*(s*f+t*u),y+extent*h*rise,z+d*(t*f-s*u)];
    };
    const col=tint(c,(high?1.024:.834)+.386*r());
    frond(g,i,col,pt(0,-1),pt(0,1),pt(1,1),pt(1,-1));
  }
}
function twigs(g,i,low,tip,a,reach,h){
  const c=bark[i],n=low?3:5;
  for(let j=0;j<n;j++){
    const angle=a+(j-(n-1)/2)*(low?.9:.62);
    const s=Math.sin(angle),t=Math.cos(angle);
    const x=tip[0],y=tip[1],z=tip[2],d=reach*(.61+.19*(j%2));
    const fork=[x+s*d*.74,y+h*(.49+.123*(j%3)),z+t*d*.81];
    const end=[x+s*d+.184*t,y+h*(.81+.19*(j%3)),z+t*d-.184*s];
    if(low){
      g.beam(c,tip,end,.094,.072,3,.14);
      continue;
    }
    g.beam(c,tip,fork,.097,.084,3,.49);
    g.beam(c,fork,end,.059,.048,3,.31);
    g.beam(c,fork,[x+s*d-.291*t,y+h*.964,z+t*d+.291*s],.054,.041,3,.15);
    if(j%3===0)g.beam(dark,end,[end[0]-.311*s,end[1]+.217,end[2]-.219*t],.029,.027,3,.16);
  }
}

function broadleaf(g,i,low,bare){
  const plan=random('crown '+i),r=random('twigs '+i),c=leaf[i];
  const slender=i===1,high=i===4;
  const spread=high?2.01:slender?1.28:1.77,rise=high?4.744:slender?3.058:2.81;
  const count=high?9:8;
  for(let k=0;k<count;k++){
    const u=k/count,angle=k*2.4+plan()*.28;
    const s=Math.sin(angle),t=Math.cos(angle);
    const radial=(spread+plan()*.57)*(1-.46*u*u);
    const x=s*radial,z=t*radial;
    const y=rise+u*(high?2.76:slender?4.1:3.08)+plan()*.41;
    const width=(slender?.897:1.19)+plan()*.337,height=high?.672:slender?1.37:1.097;
    const shade=mix(c,high?0x607638:0xb1a742,.03+plan()*.169);
    const base=[.018,high?3.012+2.84*u:1.49+2.66*u,0];
    const elbow=[x*.56+.184*t,y-(high?.41:.739),z*.56-.184*s];
    const tip=[x,y,z];
    if(low){
      // Crossed tapered struts leave the distant lobes attached.
      const at=(v,d,h)=>[v[0]+d*t,v[1]+h,v[2]-d*s];
      g.face(bark[i],[at(base,.108,0),at(base,-.108,0),at(tip,-.039,0),at(tip,.039,0)]);
      g.face(bark[i],[at(base,0,.111),at(base,0,-.111),at(tip,0,-.04),at(tip,0,.04)]);
    }else{
      g.beam(bark[i],base,elbow,slender?.184:.268,.222,5,.55);
      g.beam(bark[i],elbow,tip,.147,.124,4,.42);
      const spur=[x+.926*t,y-.142,z-.926*s];
      g.beam(bark[i],elbow,spur,.096,.1,4,.23);
      if(!bare&&k%2===0)crown(g,i,false,r,...spur,width*.63,height*.61,tint(shade,.79+.19*r()));
    }
    if(bare)twigs(g,i,low,tip,angle,width,height);
    else crown(g,i,low,r,x,y,z,width,height,shade);
  }
  if(!bare)crown(g,i,low,r,.246,high?7.28:slender?6.93:6.049,-.096,slender?1.28:1.72,high?.966:1.23,tint(c,1.11));
}

function bough(g,r,c,a,origin,y,length,fall,low){
  const s=Math.sin(a),t=Math.cos(a);
  const span=length*(.268+.107*r());
  const point=(d,w,v)=>[origin[0]+d*length*s+w*span*t,y+length*(v-fall*d),origin[2]+d*length*t-w*span*s];
  if(low){
    frond(g,3,c,point(-.037,-1.151,-.068),point(-.037,1.151,.15),
      point(1.123,1.32,.066),point(1.137,-1.32,-.244));
    g.face(c,[point(0,0,0),point(.58,-.218,-.28),point(.976,0,-.086)]);
    return;
  }
  const q=g.v(...point(.027,0,.076),c,.617);
  for(let j=0;j<3;j++){
    const d=[.216,.523,.824][j],wing=[.72,1,.52][j],h=[.08,.036,-.039][j];
    const k=g.v(...point(d,-wing,h-.156),c,.674);
    g.v(...point(d,0,h),c,.92+.133*j);
    g.v(...point(d,wing,h-.14),c,.74+.096*j);
    if(j){
      g.quad(k-3,k,k+1,k-2);g.quad(k-2,k+1,k+2,k-1);
    }else{g.tri(q,k,k+1);g.tri(q,k+1,k+2);}
  }
  const tip=g.v(...point(1.096,0,-.026),c,1.21);
  g.tri(q+7,tip,q+8);g.tri(q+8,tip,q+9);
  for(const side of [-1,1])for(let i=0;i<2;i++){
    const a=.26+.36*i,w=i?1.12:1.384;
    frond(g,3,tint(c,.91+.31*r()),point(a-.19,.12*side,.059),point(a+.276,.16*side,.075),
      point(a+.476,w*side,-.311),point(a-.108,(w+.134)*side,-.233));
  }
  frond(g,3,tint(c,1.142),point(.571,-.66,.026),point(.571,.674,.045),
    point(1.197,.63,-.12),point(1.237,-.67,-.16));
}

function spruce(g,low){
  const plan=random('spruce whorls'),r=random('needlework'),c=leaf[3];
  // A narrow core screens the joints. Sky shows between branches farther
  // out. Branches sweep past the next whorl, then lift at their tips.
  g.loft(tint(c,.76),[[1.097,.36,.3],[1.82,.773,.693],[6.8,.44,.39,.1,0],[8.684,.009,.02,.07,.072]],low?5:8);
  for(let k=0;k<10;k++){
    const u=k/10,y=1.908+6.18*u;
    const radius=2.266*(1-u*.831);
    const a=k*2.399+.26*plan();
    const n=k<5?8:7;
    for(let j=0;j<n;j++){
      const angle=a+(j+.28*plan())*TAU/n;
      const reach=radius*(.77+.32*plan()),h=y+.291*plan(),drop=.21+.144*plan()-.057*u;
      const color=mix(tint(c,.69+.49*u),0x66804e,plan()*.217);
      const core=[.124*u,h,-.093+.086*u];
      bough(g,r,color,angle,core,h,reach,drop,low);
      if(!low&&j%3===0&&k<7){
        const v=reach*.84;
        g.beam(dark,core,[core[0]+v*Math.sin(angle),h-v*(drop+.097),core[2]+v*Math.cos(angle)],.072,.071,3,.41);
      }
    }
  }
}

export function woodland(g,kind,low,bare=false,cut=false){
  trunk(g,kind,low,random('trunk '+kind),cut);
  if(kind===3)spruce(g,low);
  else broadleaf(g,kind,low,bare);
}

// Across the valley the shadow of the full crown would be smaller than
// one texel. Keep the trunk, outer profile and gaps between forked tips.
// These tiered forms still have volume seen from above or from a boat.
export function skyline(g,kind){
  const pine=kind===3,bare=kind===5;
  const color=bare?bark[0]:bark[kind],c=leaf[kind];
  const tip=pine?7.87:kind===1?6.68:5.48;
  g.face(color,[[-.233,-.47,0],[.233,-.47,0],[.071,tip,.072],[-.045,tip,.072]]);
  g.face(color,[[0,-.47,-.233],[0,-.47,.233],[.021,tip,.082],[.021,tip,-.071]]);
  const r=random('distant Alder '+kind);
  if(bare){
    for(let i=0;i<10;i++){
      const a=i*2.399,s=Math.sin(a),t=Math.cos(a),h=1.49+.29*i;
      const d=1.66+r(),y=h+1.078+r();
      g.face(color,[[-t*.139,h,s*.139],[t*.139,h,-s*.139],
        [d*s,y,d*t],[(d-.12)*s,y+.104,(d-.12)*t]]);
      g.face(bark[2],[[d*s,y,d*t],[(d-.348)*s,y-.143,(d-.348)*t],
        [(d+.231)*s,y+1.533,(d+.231)*t]]);
    }
    return;
  }
  const lobe=(x,y,z,w,h,n,k)=>{
    const lo=g.v(x,y-.31*h,z,c,.438*k);
    const hi=g.v(x+.176,y+h,z-.12,c,1.413*k);
    for(let i=0;i<n;i++){
      const a=TAU*i/n+y,u=w*(.764+.368*r());
      g.v(x+Math.sin(a)*u,y+h*(.214-.41*r()),z+Math.cos(a)*u,c,(.76+.231*r())*k);
    }
    for(let i=0;i<n;i++){
      g.tri(lo,hi+1+(i+1)%n,hi+1+i);
      g.tri(hi,hi+1+i,hi+1+(i+1)%n);
    }
  };
  if(pine){
    for(let i=0;i<4;i++)lobe(0,1.739+i*1.64,0,2.34-i*.478,2.82-i*.214,6,.76+.143*i);
    return;
  }
  const width=kind===1?.817:1,base=kind===4?4.4:2.944;
  for(let i=0;i<4;i++){
    const a=i*2.399;
    lobe(1.66*width*Math.sin(a),base+.646*i,1.66*width*Math.cos(a),1.943*width,kind===4?1.13:1.87,5,.81+.114*i);
  }
  lobe(.271,base+2.797,0,2.321*width,kind===1?2.29:1.284,6,1.17);
}
