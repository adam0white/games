// The close head has a continuous surface from the cheeks into the
// nostrils and mouth. Work in millimetres from the plane at 1.600 m.
import { subdivide } from './subdivision.js';
import { surface } from './sculpture.js';
import { lerp, mix, sat, tint, weight } from './forms.js';

// Cut one opening in the Blender control mesh. Keep the boundary in
// winding order from the point of the chin up the cheek to the bridge.
export function carve({rows,index}){
  const points=[],draw=[],boundary=new Map(),shell=[];
  const compact=[];let n=0;
  for(const row of rows){
    const {x,y,z}=row,h=y-1.609;
    const cut=z>.085&&Math.abs(x/.047)**3+Math.abs(h/.039)**3<1&&x+.58*Math.max(0,h+.004)<.046;
    if(!cut)shell.push(row);
    points.push({cut,x});compact.push(cut?-1:n++);
    if(x){points.push(null);compact.push(cut?-1:n++);}
  }
  for(let i=0;i<index.length;i+=6){
    if(!(points[index[i]].cut||points[index[i+1]].cut||points[index[i+2]].cut)){
      for(let k=0;k<6;k++)draw.push(compact[index[i+k]]);
      continue;
    }
    for(let k=0;k<3;k++){
      const a=index[i+k],b=index[i+(k+1)%3];
      if(!points[a].x&&!points[b].x)continue;
      if(!boundary.delete(b*points.length+a))boundary.set(a*points.length+b,[a,b]);
    }
  }
  const next=new Map(boundary.values()),arc=[];
  let a=[...next.keys()].find(k=>!points[k].x);
  while(a!==undefined&&arc.length<=next.size){
    arc.push(compact[a]);a=next.get(a);
  }
  return {index:new Uint16Array(draw),rows:shell,arc,n};
}

// Counter-clockwise around each naris. The inner edge turns backwards
// and up into the nose. The first and last section share the septum.
// Each sample gives x, y, depth and local shade. The outer edge
// recedes at the alar groove. A broad crest bridges the two lobes.
const root=[
  [0,14.2,122.7,.734],[3,14,122.6,.764],[6,13.8,122.38,.78],[10.3,13.6,121.35,.769],[14.9,14.2,119.85,.833],
  [19.2,15.7,117.13,.721],[22.9,19,116.51,.607],[25.1,23.2,116.45,.691],[24.17,28.4,117.21,.693],[21.4,32,118.94,.725],
  [17.1,35.6,122.9,.859],[11.4,38.71,129.44,.881],[7.21,39.8,134.54,1.072],[0,40.4,135.7,1.139],[0,34,138.55,1.201],
  [0,28.8,139.43,1.099],[0,23.2,137.1,.953],[0,17.35,130.66,.735]
];
const ala=[
  [2.42,17.33,127.39,.883],[4.87,16.54,125.62,.892],[8.2,16.4,124.81,.904],[11.87,16.6,125.23,.957],[15.2,16.87,125.47,1.037],
  [18.6,17.9,124.82,1.061],[21.76,20.38,124.57,1.125],[22.36,23.91,125.02,1.201],[21.42,27.55,126.12,1.229],[19.4,29.17,127.59,1.171],
  [16,30.22,129.31,1.055],[12.72,31.49,131.54,1.009],[11.29,33.72,135.13,1.118],[9.37,34.32,137.33,1.305],[6.09,32.07,138.91,1.405],
  [5.25,28.6,139.21,1.307],[4.11,24.2,137.03,1.156],[3.42,19.36,131.8,.963]
];
const lobe=[
  [3.29,18.5,129.94,.782],[5.09,18.24,127.95,.81],[7.78,18.1,126.99,.791],[11.09,18,127.2,.81],[14.03,18.29,128.06,.948],
  [16.92,19.19,128.5,1.131],[19.05,21.07,129.26,1.294],[19.58,23.74,130.27,1.417],[18.71,25.86,131.21,1.431],[17.06,27.39,131.8,1.362],
  [14.37,27.97,132.12,1.237],[11.89,27.65,133.49,1.197],[10.06,27.81,135.9,1.257],[8.45,27.92,137.64,1.319],[6.76,26.69,137.88,1.307],
  [4.97,24.57,136.65,1.213],[4.32,22.8,134.41,1.121],[3.69,20.37,132.55,.945]
];
// A pear shape seen from below, with its narrow end toward the septum.
const rim=[
  [5.3,19.16,130.9,.682],[6.21,18.84,129.73,.617],[8.29,18.72,128.81,.563],[10.71,18.72,128.5,.579],[12.6,18.91,128.36,.626],
  [14.07,19.28,128.85,.723],[14.92,19.86,129.62,.848],[15,20.48,130.59,.923],[14.48,21.04,131.62,.976],
  [13.4,21.6,132.61,.983],[12.12,22.07,133.46,.986],[10.6,22.64,134.28,.958],[8.91,22.94,134.92,.923],
  [7.43,22.58,135.05,.875],[6.24,22.31,134.71,.829],[5.41,21.56,134.24,.808],[5.06,20.71,133.09,.745],[5,19.97,131.93,.714]
];
const recess=rim.filter((_,i)=>i%2===0).map(([x,y,z])=>[lerp(x,10,.127),lerp(y,21,.167)+1.43,lerp(z,132,.182)-1.34,.331]);
const cavity=rim.filter((_,i)=>i%3===0).map(([x,y,z])=>[lerp(x,10,.461),lerp(y,21,.47)+4.57,lerp(z,132,.386)-4.72,.284]);

export function midface(g,p,j,first,data,skin,lip,bias,age){
  const {arc}=data;
  const f=p.likeness,shape=f.lips;
  const curve=shape?.curve??.29+.482*f.cupid;
  // Keep the jaw and lip-width controls independent. A broad jaw
  // otherwise stretches the already wider mouth a second time.
  const width=((p.female?13.41:13.97)+p.lipWidth*392+(shape?.span??0))/(1+.51*((p.profile?.jaw??1)-1));
  const side=.861*f.slant+.686*bias;
  const height=1+.619*(p.lipHeight-.977)-.047*age;
  const tilt=f.turn*.76-.79*age-.055;
  const lean=(p.nose-1)*48+(p.female?-.44:.18);
  const oda=p.identity==='oda'&&p.role!=='hero';
  // Keep the vermilion closer in colour to the surrounding skin.
  const rose=oda?tint(mix(skin,lip,.57),.73):mix(skin,lip,(p.female?.892:.847)-.097*age);
  const septum=mix(lip,0x682530,.85);
  const gum=mix(0x652839,rose,.058),scarlet=mix(rose,0x521b25,.336);
  const lining=mix(0x802e39,rose,.134);
  const bright=tint(rose,1.138),upper=mix(rose,scarlet,.578);
  const beryl=mix(skin,lip,oda?.24:.409),cheek=mix(skin,lip,.081);
  // Carry the maxillary arch forward. The centre of the upper lip
  // sits about 10 mm behind the pronasale in a neutral head.
  const ease=x=>sat(x)**2*(3-2*sat(x));
  const dental=6.19+.49*f.mouth-.34*age;
  const arch=x=>dental*ease((30.1-x)/27.6);
  const start=g.xyz.length/3;
  const at=g.index.length;
  {
    function point(x,y,z,ink,shade,bone=j.head,sheen=5,dy=0){
      z+=arch(x)*ease((22-y)/19)*ease((y+34)/23);
      const k=g.v(.001*x,1.6+.001*(y+dy),.001*z,ink,shade,bone);
      if(x)g.v(-.001*x,1.6+.001*(y-dy),.001*z,ink,shade,bone);
      if(g.sheen){
        g.sheen[k]=sheen;
        if(x)g.sheen[k+1]=sheen;
      }
      return k;
    }
    const other=k=>g.xyz[3*k]?k+1:k;
    const tri=(a,b,c)=>{
      g.tri(a,b,c);
      g.tri(other(c),other(b),other(a));
    };
    const row=(a,b,loop=false)=>{
      const n=a.length-1+(loop?1:0),m=b.length-1+(loop?1:0);
      let u=0,v=0;
      while(u<n||v<m){
        if(u<n&&((u+.5)*m<=(v+.5)*n||v>=m)){
          tri(a[u],a[(u+1)%a.length],b[v%b.length]);
          u++;
        }else{
          tri(a[u%a.length],b[(v+1)%b.length],b[v]);
          v++;
        }
      }
    };
    const nose=([x,y,z,d],i)=>{
      const length=sat((z-117)/22);
      const lift=tilt*(.28+.72*length)*sat((46-y)/15)+.51*length;
      const bridge=sat((y-29)/12)*sat((17-x)/13);
      const wing=ease((x-4)/11)*ease((36-y)/9);
      const taper=1-.126*ease((z-114)/11);
      const nostril=i===3?.86:1;
      const X=(10+(x-10)*nostril)*(.146+.866*p.noseWidth)*taper+.73*wing*f.wing;
      const Z=z+lean*length+.72*f.ridge*bridge+.37*f.wing*wing
        -2.31*wing*length-2.98*ease((y-28)/16);
      const inner=i===3?ease((22.45-y)/3.3):0;
      const ink=i===5?gum:i===4?septum:mix(mix(cheek,lip,.146*length+.169*wing),septum,.48*inner);
      const axis=i>=3?.037*(10.02-x)-.15*(y-20.5):0;
      const shade=i===5?.491:i===4?.655:i===3?.796-.437*inner:1;
      // Couple the alar base to the adjacent cheek. Leave the tip,
      // bridge and septum on the skull throughout speech.
      const flare=wing*ease((28-y)/9);
      return point(X,y+lift+axis,Z,ink,d*shade,weight(j.head,j.smile,.073*flare),i===3?1:i>3?0:5);
    };
    const rings=[root,ala,lobe,rim,recess,cavity].map((loop,i)=>loop.map(t=>nose(t,i)));
    for(let i=1;i<rings.length;i++)row(rings[i-1],rings[i],true);
    const cap=nose([9,29,126,.25],5);
    for(let i=0;i<cavity.length;i++)tri(rings[5][i],rings[5][(i+1)%cavity.length],cap);

    // Each loop passes continuously from lower to upper lip through
    // the commissure. The outer loops lie on the cheek and the final
    // loops turn into the mouth, behind the teeth.
    const sections=[0,.108,.213,.318,.427,.553,.687,.809,.913,.966,1];
    const mouth=[];
    for(const top of [false,true]){
      const bands=[];
      for(const u of sections){
        if(top&&u===1)break;
        const wide=u*u,x=width*u;
        const rise=(1-wide)**.89;
        const peak=Math.exp(-((u-.211-.032*curve)**2)/(.06-.022*curve));
        const dip=Math.exp(-wide/(.057-.016*curve));
        const hollow=Math.exp(-((u-.618)**2)/.053);
        const curl=rise*(.536*peak-.777*dip-1.101*hollow)*curve;
        const corner=shape?.corner??.268*f.turn;
        const y=-6.14+curl+(p.smile*246+.258-1.146*age+corner)*wide-.683*u**7;
        // The two lower tubercles carry the highlight. Preserve fullness
        // lateral to them as the lips narrow in a rounded vowel.
        const lobes=Math.exp(-((u-.277)**2)/.066);
        const h=rise*height*(1+(oda?-.12:.139)*hollow);
        const topLip=h*(shape?.upper??1)*(8.14+1.64*peak*f.cupid-.322*dip+.55*hollow-1.641*wide);
        const bottom=h*(shape?.lower??1)*(11.78+.623*f.mouth-3.04*wide+.526*peak-.364*dip);
        const z=119.16-(5.02+.131*(width-27))*wide*(.813+.187*wide);
        const root=top?j.lip:j.lower;
        const sidewall=ease((u-.708)/.292);
        const arc=sat((u-.764)/.236),roll=4*arc*(1-arc);
        const seal=mix(scarlet,0x3f1722,.704+.118*sidewall);
        // Leave the centre free, then roll the two wet margins inwards.
        // Ease the upper peaks down and the lower centre up.
        const rollIn=ease((u-.076)/.54)**2;
        const closure=top?lerp(rollIn,ease(u/.266),.128):rollIn+.079*dip;
        const at=(pad,k,d,ink,shade,sheen=3,pull=1)=>{
          // The lip centres stay broad. The corners move with both
          // margins and taper into the cheeks without a separate slit.
          const smile=lerp(wide,1-(1-wide)**.554,.769);
          const corner=lerp(smile,1,ease((u-.845)/.185));
          const anchor=top?j.head:j.jaw;
          const muscle=weight(root,j.smile,corner);
          const blend=sheen?.87:pad> -1.6?.61:.136;
          const pigment=sidewall?mix(ink,cheek,blend*sidewall):ink;
          const rim=sidewall*sat((pad+1.29)/5.7);
          const outline=top?0:curl*sat(-k*.197);
          const bend=roll*(top?.63:-.612)*Math.max(0,pad+.37);
          const depth=pad< -3?1-wide*wide:rise;
          const crease=sidewall*ease(1-Math.abs(pad-.78)/3.7);
          // Tuck the lower margin under the upper one. Ease the
          // change out above the philtrum and below the labial fold.
          const tuck=oda?rise*ease((4.41-pad)/3)*ease((pad+3.1)/2.1)*(top?1.73:2.48):0;
          const Z=z+d*depth-pad*u*.472-rim*(1.85+.42*wide)-.132*crease-tuck;
          const coat=sheen*(1-sidewall*sat((1.92-pad)/2.43));
          const tone=lerp(shade,sheen?.956:pad> -1.6?.52:.27,.878*sidewall)*(1-.104*wide-.056*rim-.143*crease);
          const index=point(x+u*pad-.796*rim,y+k+bend-outline+.014*pad*sidewall,Z,
            pigment,tone,muscle,sheen?Math.max(1,Math.round(coat)):0,side*wide);
          // Carry lateral compression through the seam and the lining.
          // Outer loops soften into the skull above and the jaw below.
          const wing=top?j.lipWing:j.lowerWing;
          const close=pull===1&&pad>-3?closure*(.112+.888*ease((1.22-pad)/2.34)):0;
          if(pull<1||close>0)for(let i=index;i<=other(index);i++){
            const fixed=Math.round(g.weights[4*i]*(1-pull+close));
            g.weights[4*i]-=fixed;
            g.weights[4*i+2]=fixed;
            g.bones[4*i+2]=close>0?wing:anchor;
          }
          return index;
        };
        const a=top?[
          at(4.41,topLip+3.42*rise,.612+1.61*peak-.679*dip,cheek,.882,5,.243),
          at(2.62,topLip+1.97*rise,2.07+1.48*peak-.411*dip,cheek,1.01,5,.569),
          at(1.51,topLip+.46*rise,3.21+.991*peak+.271*hollow,beryl,1.17,6),
          at(.47,topLip*.831,4.288+.413*peak+.874*hollow,rose,1.205-.331*wide,7),
          at(-.14,topLip*.596,4.44+.583*dip+.81*hollow,upper,.914-.21*wide,5),
          at(-.49,topLip*.346,4.16+.989*dip+.628*hollow,upper,.661-.096*wide,5),
          at(-.81,.708*rise,3.62+.832*dip+.267*hollow,seal,.429),
          at(-1.093,.051*rise,2.53+.311*dip,seal,.504,0),
          at(-1.98,1.41*rise,-3.81,lining,.456,0),
          at(-4.24,6.31*rise,-42.7,gum,.304,0)
        ]:[
          at(4.41,-bottom-4.94*rise,-3.47,cheek,.843,5,.196),
          at(2.62,-bottom-2.14*rise,-2.67,cheek,.798,5,.553),
          at(1.51,-bottom-.21*rise,.048,beryl,.893,6),
          at(.47,-bottom*.833,2.14+.56*lobes-.317*dip,rose,.926-.109*wide,7),
          at(-.14,-bottom*.612,3.27+1.06*lobes-.29*dip,bright,1.16+.351*lobes-.247*wide,12),
          at(-.49,-bottom*.354,3.47+.83*lobes+.304*hollow,rose,1.021+.193*lobes-.162*wide,10),
          at(-.81,-.946*rise,3.075+.23*lobes,rose,.663,5),
          at(-1.093,-.058*rise,2.04+.166*peak,seal,.537,0),
          at(-1.98,-1.87*rise,-5.21,lining,.532,0),
          at(-4.24,-9.1*rise,-42.4,gum,.327,0)
        ];
        for(let k=0;k<a.length;k++)(bands[k]??=[]).push(a[k]);
      }
      for(let k=0;k<bands.length;k++){
        if(top)mouth[k].push(...bands[k].reverse());
        else mouth[k]=bands[k];
      }
    }
    for(let i=1;i<mouth.length;i++)row(mouth[i-1],mouth[i]);
    const back=mouth[mouth.length-1];
    for(let i=0;i<10;i++){
      tri(back[i],back[i+1],back[20-i]);
      if(i<9)tri(back[20-i],back[i+1],back[19-i]);
    }
    const face=(x,y,z,shade,bone)=>point(x,y,z,cheek,shade,bone);
    const lower=(x,y,z,d,w=0)=>point(x,y,z,cheek,d,weight(j.jaw,j.smile,w));
    const chin=.54+f.chin*.619;
    const edge=Math.max(34.5,width+7.81);
    const hollow=1.9*(edge-33)/9;
    // Carve the nasolabial fold into the connected face so it follows
    // the actual commissure through speech and jaw movement.
    const fold=(.052+.99*age)*(p.beard?.46:1);
    const outline=[
      lower(0,-26.4,114.12+chin-(f.cleft??f.mark==='cleft'?2:0),.86),
      lower(5,-26.2,114.29+chin,.88),lower(10,-25.5,114.11+chin,.899),lower(14,-24.1,113.86+chin*.84,.946),
      lower(17.2,-22.6,113.1+chin*.64,.941),lower(22,-20.1,110.9,.956,.18),
      lower(28,-17.6,109.7,.92,.29),lower(edge*.829,-15.1,109.47-hollow,.91,.39),
      lower(edge*.941,-11.9,107.66-hollow,.893,.54),lower(edge*.986,-8.1,106.83-hollow,.872,.639),
      lower(edge-.24,-4.3,106.2-hollow*.78-fold*.41,.924-fold*.121,.73),
      face(edge-.39,1.3,107.1-hollow*.82-fold*1.48,.944-fold*.148,weight(j.head,j.smile,.66)),
      face(edge-3.1,8.1,109.8-hollow*.64-fold*1.54,.98-fold*.179,weight(j.head,j.smile,.43)),
      face(27.7,10.78,113.63-fold*1.86,.994-fold*.197,weight(j.head,j.smile,.24)),
      face(21.8,11.67,115.7,.981,weight(j.head,j.smile,.19)),face(17.5,11.5,117.43,.991,weight(j.head,j.smile,.13)),
      face(13,10.3,119.16,.99),face(8.7,10.84,120.6,1.04),
      face(5.7,10.71,122.67,1.087),face(3.1,10,121.56,.98),face(0,9.9,120.74,.793)
    ];
    row(outline,mouth[0]);
    const n=rings[0];
    const sidewall=[
      ...n.slice(0,6),face(21.28,14.37,116.97,.979),face(24.9,16,114.61-.51*fold,1.028-.13*fold),
      face(29.8,16.4,112.7-.37*fold,1.01)
    ];
    row(outline.slice(12).reverse(),sidewall);
    const line=[
      face(27.38,21.6,115.3-fold*.78,1.044-.137*fold),
      face(25.37,31.7,116.3,1),face(21,37.9,117.8,1.087),
      face(16,40.6,121.1+f.ridge*.1,1.02),
      face(11.5,42.4,122.83+lean*.33+f.ridge*.44,1.03),
      face(7.08,44.4,127.06+lean*.54+f.ridge*.79,1.035),
      face(4.06,45.2,129.06+lean*.71+f.ridge*.94,1.216),
      face(0,45.5,129.67+lean*.77+f.ridge,1.237)
    ];
    tri(sidewall[6],sidewall[7],n[5]);
    tri(sidewall[7],n[6],n[5]);
    tri(sidewall[7],sidewall[8],n[6]);
    tri(sidewall[8],line[0],n[6]);
    tri(line[0],line[1],n[7]);
    tri(line[0],n[7],n[6]);
    row(line.slice(1),n.slice(7,14));
    const border=arc.map(k=>first+k);
    row(border.slice(0,16),outline.slice(0,13));
    row(border.slice(15),[outline[12],sidewall[8],...line]);
  }
  const high=p.quality==='high',offset=high?at-data.index.length:at;
  if(high)subdivide(g,data,first,offset);
  g.tones.push([start,g.xyz.length/3,1]);
  g.midface=[start,g.xyz.length/3];
  const relief=surface(g.index,g.xyz,1.552,.01,20,.07,0,offset)(g.xyz);
  oralCavity(g,p,j,rose,gum,width,arch);
  return relief;
}

// Two continuous arches. An incisor's bevel shares the edge of its
// neighbour. The teeth at the side recede into the cheek. Root and
// canine tones stay dimmer than the central cutting edges.
function oralCavity(g,p,j,rose,gum,width,arch){
  const enamel=mix(0xc0a68e,0xfff4d8,p.age>47?.453:.814);
  const neck=mix(gum,enamel,.129),edgeTint=mix(gum,enamel,.829);
  const scale=width/28,high=p.quality==='high';
  g.incisor=g.xyz.length;
  for(const lower of [false,true]){
    g.bind=lower?j.jaw:j.teeth;
    const span=lower?[0,5.3,11.13,16.2]:[0,7.81,14.47,19.96,24.1];
    for(const s of [-1,1]){
      let prev;
      const steps=high?[0,.21,.736,1]:[0,.5,1];
      for(let i=0;i<span.length-(high?1:2);i++){
        for(const u of steps){
          if(i&&u===0)continue;
          const x=lerp(span[i],span[i+1],u)*scale;
          const bevel=u===0||u===1;
          const side=sat(1-(x/(scale*24.1))**3);
          const shade=(lower?.102:.438)*(.996-.137*i)*(.14+.86*side*side)*(bevel?.739:1);
          const z=.001*(113.87+arch(x)-.0241*x*x-.000027*x**4-(lower?3.66:0)-(bevel?.347:0));
          const exposure=p.likeness.lips?.edge??p.likeness.slant*.146;
          const length=(lower?.00667:.00893+exposure*.001*(1-.17*i))-i*.00063-(bevel?.00049:0);
          const y=lower?1.584:1.6002;
          const edge=y+(lower?1:-1)*length;
          const row=[
            g.v(s*.001*x,y,z-.00129,neck,shade*.656),
            g.v(s*.001*x,lerp(y,edge,.611),z,edgeTint,shade*.846),
            g.v(s*.001*x,edge,z-.00036,enamel,shade)
          ];
          if(high)row.push(g.v(s*.001*x,edge,z-.00232,edgeTint,shade*.396));
          if(prev)for(let k=0;k<row.length-1;k++){
            if(lower===(s>0))g.quad(prev[k],row[k],row[k+1],prev[k+1]);
            else g.quad(row[k],prev[k],prev[k+1],row[k+1]);
          }
          prev=row;
        }
      }
    }
  }
  // Keep the root on the jaw. The middle of the blade lifts ahead
  // of its sides and its underside curls back behind the lower teeth.
  const red=mix(gum,rose,.329),n=high?6:3;
  let prev;
  // Upper and lower surfaces share the same path, width and weights.
  // Rolling the thickness off to zero brings them together at the sides.
  const sections=[
    [85,1.58,.006,18,0,-.0016,.237,.141],
    [98,1.58924,.0042,18.4,.49,.0011,.359,.398],
    [108,1.58646,.00116,14,.831,.00197,.667,.781],
    [112,1.5856,0,11.5,1,.0021,.615,.615]
  ];
  const edges=[];
  for(let ring=0;ring<7;ring++){
    const [z,h,d,w,reach,arc,t,b]=sections[ring<=3?ring:6-ring];
    const row=[];
    for(let i=0;i<=n*2;i++){
      const u=i/n-1,v=u*u;
      const blade=weight(j.jaw,j.tongue,reach*(1-.089*v));
      const groove=Math.exp(-v/.051);
      const y=h+arc*v+(ring>3?-1:1)*d*Math.sqrt(1-v)-.00031*groove;
      const Z=.001*z-(ring===3?.0096:.012)*v;
      const shade=(ring>3?b:t)*(1-.801*v-.112*groove);
      row.push(ring>3&&v===1?edges[6-ring][i]:g.v(.001*w*u,y,Z,red,shade,blade));
      if(prev&&i)g.quad(prev[i-1],row[i-1],row[i],prev[i]);
    }
    if(ring<3)edges.push(row);
    prev=row;
  }
  g.bind=j.head;
}
