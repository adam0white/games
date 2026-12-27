// The same horse wears either a riding saddle or the caravan harness.
import { TAU, tint, mix, hash, weight } from './forms.js';
import { brass, leather, dark } from './cloth.js';
import { equineHead } from './equine.js';
import { badge } from './gear.js';

const coal=0x211f1d,cream=0xead4ac;
function reins(g,c,draft) {
  for(const s of [-1,1]){
    if(draft){
      // The free reins continue to the drover's hands in the wagon frame.
      g.box(leather,s*.149,1.777,.996,.037,.138,.106);
      g.box(brass,s*.17,1.785,1.052,.011,.112,.019);
    }else {
      const mid=[s*.241,1.457,.816,c.neck];
      const loop=[s*.283,1.502,.563,weight(c.neck,c['rein'+s],.5)];
      g.beam(dark,[s*.126,1.615,1.287],mid,.019,.025,5);
      g.beam(dark,mid,loop,.019,.025,5);
      g.beam(dark,loop,[s*.092,1.747,.328,c['rein'+s]],.019,.025,5);
      g.bind=c.neck;
      g.oval(brass,s*.241,1.457,.816,.018,.019,.029,6,3);
      g.bind=c.head;
    }
  }
}

function tack(g,o,j) {
  g.bind=j.root;
  const c=o.cloth??0x285869;
  for(const side of [-1,1]) {
    const blanket=(s,t)=>[side*(.194+.242*t),1.479-.482*t, s-.121-.052*t,.839+.121*t];
    for(const [a,b,ink] of [[0,.41,c],[.41,.84,c],[.84,.900,brass],[.9,1,c]]) {
      const lo=t=>-.328-.126*t, hi=t=>.307-.054*t;
      g.face(ink,[blanket(lo(a),a),blanket(hi(a),a),blanket(hi(b),b),blanket(lo(b),b)]);
    }
    g.beam(dark,[side*.172,1.481,.168],[side*.371,1.151,.093],.089,.044);
    g.beam(dark,[side*.371,1.151,.093],[side*.385,.852,.045],.061,.029);
    g.beam(dark,[side*.385,.852,.045],[side*.267,.768,.039],.050,.043);
    const stirrup=side*.398;
    for(const f of [-1,1])g.beam(brass,[stirrup,.947,.036],[stirrup,.801,.039+.119*f],.024,.024,6);
    g.beam(brass,[stirrup,.801,-.082],[stirrup,.801,.157],.031,.063);
    // Pair of rear panniers and brass retainers.
    g.loft(leather,[[.932,.086,.144,side*.382,-.427,.71],[1.009,.106,.174,side*.399,-.427],
      [1.221,.098,.176,side*.377,-.427],[1.301,.061,.156,side*.346,-.427]],8);
    g.box(dark,side*.454,1.201,-.427,.046,.142,.308);
    g.box(brass,side*.489,1.163,-.430,.023,.066,.067);
    g.detail(()=>{
      badge(g,brass,(u,v)=>[side*.478,1.231+.059*v,-.427+.088*u]);
      for(const delta of [-.101,.101]){
        g.beam(leather,[side*.479,1.134,-.427+delta],[side*.492,1.031,-.427+delta],.026,.026);
        g.box(brass,side*.498,1.083,-.427+delta,.011,.032,.043);
      }
      for(let i=-2;i<=2;i++){
        const z=-.141+i*.083;
        g.face(brass,[[side*.403,1.092,z-.031],[side*.422,1.054,z],
          [side*.404,1.092,z+.031],[side*.387,1.129,z]]);
      }
    });
    g.beam(oakwood,[side*.199,1.498,-.344],[side*.231,1.492,.153],.126,.104,8);
  }
  g.oval(dark,0,1.429,-.119,.278,.102,.322,12,6);
  for(const [z,y,w] of [[-.382,1.490,.433],[.169,1.486,.354]])g.beam(leather,[-w/2,y,z],[w/2,y,z],.198,.176,9);
  g.beam(c,[-.323,1.463,-.574],[.323,1.463,-.574],.234,.234,10);
  for(const s of [-1,1])g.beam(dark,[s*.178,1.463,-.574],[s*.226,1.463,-.574],.249,.249,10);
}
function harness(g,o,j) {
  const cloth=o.cloth??0x3f7168;
  // The hames surround the padded collar. Traces attach below the brass
  // bosses at the shoulder. The breeching bears the load on a descent.
  g.bind=j.front;
  const n=16;
  function collar(i,d,z) {
    const u=Math.sin(i*TAU/n),v=Math.cos(i*TAU/n);
    return [u*(.375+d),1.236+v*(.439+d),.591-.279*v+z];
  }
  for(let i=0;i<n;i++){
    g.beam(leather,collar(i,0,0),collar(i+1,0,0),.134,.152,7);
    g.beam(dark,collar(i,.036,.058),collar(i+1,.036,.058),.083,.076,6);
    if(i%2===0)g.beam(brass,collar(i,.04,.068),collar(i+.171,.04,.068),.091,.082,6);
  }
  for(const s of [-1,1]){
    g.oval(brass,s*.422,1.191,.663,.059,.087,.051,8,4);
    g.oval(cloth,s*.468,1.201,.665,.018,.052,.026,7,4);
    g.beam(dark,[s*.341,1.417,.548],[s*.38,1.284,.159,j.root],.044,.053);
    g.beam(leather,[s*.418,1.11,.597],[s*.399,1.051,-.402,j.root],.061,.056);
    g.bind=j.root;
    g.beam(cloth,[s*.118,1.474,.124],[s*.384,1.142,.123],.104,.146);
    g.beam(leather,[s*.385,1.147,.122],[s*.34,.846,.104],.087,.099);
    g.beam(dark,[s*.341,.841,.11],[s*.046,.711,.1],.057,.124);
    g.box(brass,s*.404,1.149,.127,.059,.094,.137);
    g.beam(dark,[s*.362,1.228,.168],[s*.331,1.313,-.546,j.back],.052,.061);
    g.bind=j.back;
    g.beam(leather,[s*.31,1.316,-.537],[s*.351,.972,-.552],.056,.048);
    g.beam(dark,[s*.343,.976,-.549],[s*.223,.985,-.944],.085,.064);
    g.beam(dark,[s*.225,.987,-.942],[0,.984,-.97],.084,.067);
    g.oval(brass,s*.343,.984,-.598,.039,.041,.044,6,4);
    g.bind=j.front;
  }
  g.bind=j.root;
  g.beam(cloth,[-.184,1.452,.112],[.184,1.452,.112],.102,.193);
}
const oakwood=0x5e3520;

// A dorsal ridge and overlapping, asymmetric locks. Each lock starts
// inside the crest. Its tip follows the neck or the cheek as the head turns.
function crest(g,j,c,r,sweep){
  g.bind=j.neck;
  sweep(g,c,[[0,1.401,.272,.063,.069,.99,j.front],[0,1.544,.393,.096,.092],
    [0,1.722,.531,.087,.087],[0,1.889,.709,.077,.096],
    [0,1.971,.844,.073,.071,1,weight(j.neck,j.head,.51)],
    [0,1.942,.979,.051,.064,1,j.head]],9);
  for(const side of [-1,1]){
    const n=side>0?14:12;
    let last;
    for(let i=0;i<=n;i++){
      const t=i/n,x=side*(.22-.101*t),z=.32+.541*t;
      const y=1.483+.46*Math.sin(t*1.494),joint=weight(j.neck,j.head,Math.max(0,(t-.673)*2.5));
      const section=[[.026*side,y,z,.62,joint],[x*.746,y-.071,z+.019,.84,joint],
        [x,y-(side>0?.169:.13)-.034*r(),z+.047,.68,joint]];
      if(last)for(let k=0;k<2;k++)g.face(c,[last[k],section[k],section[k+1],last[k+1]]);
      last=section;
    }
    // Taper individual locks over the crest, keeping each tip on the
    // same neck/head blend as its root through the grazing pose.
    g.detail(()=>{
      for(let i=0;i<n;i++){
        const t=(i+.21+.23*r())/n;
        const dy=(.184+.085*r())*(side>0?1:.829),lean=.029+.043*r();
        const lock=tint(c,.784+.498*r());
        const joint=weight(j.neck,j.head,Math.max(0,(t-.673)*2.5));
        let prev;
        for(let row=0;row<5;row++){
          const u=row*.25,w=[.69,.784,.638,.45,.042][row];
          const a=g.xyz.length/3;
          for(let k=-1;k<=1;k++){
            const along=t+k*w/n;
            const x=.024+(.205-.096*along)*Math.sin(u*1.791);
            const y=1.52+.463*Math.sin(1.49*along)-dy*u*u;
            const z=.333+.533*along+u*lean;
            const crest=k===0?.013*(1-u):0;
            g.v(side*(x+crest),y+crest,z,lock,(k===0?1.11:.863)*(1-.309*u),joint);
            if(row&&k>=0)g.quad(prev+k,prev+k+1,a+k+1,a+k);
          }
          prev=a;
        }
      }
    });
  }
}

function brush(g,j,c,r,sweep){
  g.bind=j.tail;
  const shaft=weight(j.tail,j.tip,.66),end=weight(j.tip,j.switch,.62);
  const rows=[[0,1.341,-.831,.062,.068,.834],[0,1.288,-.98,.094,.089],
    [0,1.132,-1.069,.076,.076],[0,.954,-1.119,.083,.079,.831,shaft],
    [0,.758,-1.133,.108,.091,.93,j.tip],[0,.551,-1.151,.097,.098,1,end],
    [.021,.366,-1.153,.057,.081,.862,j.switch],[.043,.243,-1.192,.014,.016,.647,j.switch]];
  sweep(g,c,rows,9);
  for(let i=0;i<10;i++){
    const shade=tint(c,.681+.846*r()),angle=i*TAU/10;
    const drop=.153*r();
    let left,right;
    for(let k=1;k<rows.length;k++){
      const [x,y,z,w,h,f=1,bone]=rows[k];
      const a=angle+.28*Math.sin(k*.897);
      const curl=k<6?1:k===6?1.63:4.41;
      const d=k===7?.012:.285;
      const point=(s,light)=>[x+w*1.12*curl*Math.sin(a+d*s),
        y-(k===7?.069-drop:0),z+h*1.14*curl*Math.cos(a+d*s),f*light,bone];
      const u=point(-1,1.12),v=point(1,.843);
      if(left)g.face(shade,[left,right,v,u]);
      left=u;right=v;
    }
  }
}

export function horse(g,j,c,o,r,sweep) {
  const mark=hash(o.seed??c)%4;
  const mane=mix(c,coal,c===0xaba99b?.587:.919);
  g.bind=j.root;
  sweep(g,c,[
    [0,1.095,-.929,.123,.134,.85,j.back],[0,1.103,-.845,.274,.279,1,j.back],
    [0,1.074,-.635,.341,.361,1,j.back],[0,1.078,-.423,.337,.344,.96,weight(j.back,j.root,.47)],
    [0,1.032,-.129,.368,.354,1,j.root],[0,1.041,.197,.36,.373],
    [0,1.082,.447,.342,.391,1,j.front],[0,1.102,.658,.287,.343,.99,j.front],
    [0,1.088,.770,.185,.248,.88,j.front],[0,1.081,.828,.087,.115,.89,j.front],[0,1.076,.839,.029,.063,.89,j.front]
  ],14,(q,i,k,u,v)=>{
    // A softer, paler muzzle and belly, with a darker dorsal line.
    if(v>.531)q[5]=mix(c,cream,.114*(v-.531)*2);
    if(v<-.721)q[3]*=.71;
    if(i<4&&mark===2)q[3]*=.924+.087*Math.cos(k*4.671+i*1.34);
  });
  g.bind=j.neck;
  sweep(g,c,[
    [0,1.124,.473,.277,.299,.78,j.front],[0,1.325,.561,.237,.303,.89,weight(j.front,j.neck,.43)],
    [0,1.483,.665,.194,.258,.94],[0,1.672,.781,.153,.224],[0,1.809,.879,.124,.155,1,weight(j.neck,j.head,.22)],
    [0,1.869,.981,.094,.121,1,j.head]
  ],12);
  crest(g,j,mane,r,sweep);
  g.bind=j.head;
  // A distant silhouette keeps only the skull and muzzle. At close
  // range the fully skinned Blender topology replaces both surfaces.
  g.distant(()=>{
    sweep(g,c,[
      [0,1.843,.827,.084,.091],[0,1.806,.938,.153,.162],
      [0,1.761,1.055,.142,.153],[0,1.714,1.142,.116,.118],
      [0,1.646,1.232,.096,.103],[0,1.583,1.306,.105,.096]
    ],10);
    sweep(g,mix(c,coal,.62),[[0,1.613,1.272,.099,.088],[0,1.569,1.341,.114,.089],[0,1.537,1.387,.071,.064]],8);
  });
  g.detail(()=>equineHead(g,j,c,mark,o.saddled!==false||o.draft,mane));
  for(const s of [-1,1]){
    g.bind=j['ear'+s];
    g.loft(c,[[1.885,.037,.052,s*.074,.925,.89],
      [1.961,.052,.045,s*.086,.921,.936],[2.004,.043,.033,s*.102,.931],
      [2.067,.024,.021,s*.121,.955],[2.098,.006,.008,s*.129,.976,.79]],
    8,(q,i,k,u,v)=>{
      if(i===0||i===4)return;
      if(v>.5){
        q[2]-=v>.89?.018:.002;
        q[5]=v>.89?mane:tint(c,.895);
      }
    });
    g.bind=j.head;
  }
  if(o.saddled!==false||o.draft) {
    reins(g,j,o.draft);
    if(o.draft)harness(g,o,j);else tack(g,o,j);
  }
  brush(g,j,mane,r,sweep);
}
