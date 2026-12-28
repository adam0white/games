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
const root=[
  [0,13.1,121.3,.896],[3,13.2,121.7,.979],[6,13.1,122.4,1],[10.3,13.6,121.5,.985],[14.9,14.2,119.6,.973],
  [19.2,15.7,117.9,.997],[22.9,19,117.08,.965],[25.1,23.2,117.11,.95],[24.17,28.4,117.85,.953],
  [21.4,32,119.25,.964],[17.1,35.6,122.91,.981],[10.4,38.71,129.11,1.013],[5,39.8,133.9,1.018],
  [0,40.4,135.7,1.032],[0,34,138.55,1.102],[0,28.8,139.54,1.108],[0,23.5,137.1,.997],[0,17.8,128.5,.884]
];
const ala=[
  [2.42,16.7,126.6,.875],[4.87,16.7,125.4,.931],[8.2,16.4,124.47,.951],[11.87,16.6,124.23,.976],[15.2,16.87,123.92,.993],
  [18.6,17.9,123.27,1.005],[21.76,20.38,123.23,1.008],[22.36,23.91,123.79,1.026],[21.42,27.55,124.76,1.027],
  [19.4,29.17,126.61,1.024],[16,30.22,128.57,1.009],[12.7,31.49,131.07,1.014],[10.5,33.72,134.81,1.059],
  [7.37,34.32,136.8,1.071],[4,32.07,138.81,1.097],[3.37,28.6,139.27,1.104],[3.3,24,136.66,1.014],[2.63,19.73,131.1,.902]
];
const lobe=[
  [3.29,18.5,129.94,.757],[5.09,18.24,127.94,.791],[7.78,18.1,126.91,.776],[11.09,18,126.94,.788],[14.03,18.29,127.33,.851],
  [16.92,19.19,127.71,.976],[19.05,21.07,128.47,1.037],[19.58,23.74,129.48,1.094],[18.71,25.86,130.42,1.105],
  [17.06,27.39,131.04,1.067],[14.37,27.97,131.48,1.014],[11.77,27.65,133.14,1.008],[9.28,27.81,135.77,1.064],
  [7.29,27.92,137.58,1.091],[5.83,26.69,137.86,1.088],[4.59,24.57,136.65,1.013],[3.81,22.95,134.76,.923],[3.46,20.42,132.42,.839]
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
  const f=p.likeness;
  const width=Math.min(31.6,(p.female?8.37:9.98)+p.lipWidth*586),side=1.37*f.slant+1.14*bias;
  const height=p.lipHeight*(p.female?1.024:.893)*(1-.175*age);
  const tilt=f.turn*.76-.79*age-.055;
  const lean=(p.nose-1)*48+(p.female?-.44:.18);
  const rose=mix(skin,lip,p.female?.884:.634),septum=mix(lip,0x2f131e,.88);
  const gum=mix(0x331623,lip,.039),scarlet=mix(lip,0x631d2b,.261);
  const bright=tint(rose,1.108),upper=mix(rose,scarlet,.352);
  const beryl=mix(skin,lip,.29),cheek=mix(skin,lip,.081);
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
      const wing=sat((x-4)/10)*sat((36-y)/7);
      const taper=1-.143*ease((z-114)/11);
      const X=x*(.146+.866*p.noseWidth)*taper+.73*wing*f.wing;
      const Z=z+lean*length+.72*f.ridge*bridge+.37*f.wing*wing
        -2.31*wing*length-2.98*ease((y-28)/16);
      const rootLift=i===0&&x>20?1.18:0;
      const inner=i===3?sat((22.45-y)/3.3):0;
      const ink=i===5?gum:i===4?septum:mix(mix(cheek,lip,.146*length+.169*wing),septum,.48*inner);
      const axis=i>=3?.101*(10.02-x):0;
      const shade=i>3?.647:i===3?.98-.326*inner:i===2?1.023:i===1?1.012:1;
      return point(X,y+lift+axis,Z+rootLift,ink,d*shade,j.head,i>2?0:5);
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
        const rise=(1-wide)**.756;
        const peak=Math.exp(-((u-.249)**2)/.028);
        const dip=Math.exp(-wide/.043);
        const smile=p.smile*468+1.13-.954*age;
        const hollow=Math.exp(-((u-.64)**2)/.085);
        const curl=rise*(.623*peak-.421*dip-1.09*hollow);
        const y=-6.39+curl+(smile+.862)*wide-1.53*u**9;
        const h=rise*height;
        const topLip=h*(6.01+1.83*peak*f.cupid-.31*dip-1.02*wide);
        const bottom=h*(8.66+.39*f.mouth-3.35*wide);
        const z=119.66-(9.55+.248*(width-29))*wide*(.864+.136*wide);
        const root=top?(j.lip??j.head):(j.lower??j.jaw);
        const sidewall=sat((u-.598)/.411);
        const seal=mix(scarlet,gum,.689-.117*hollow);
        const at=(pad,k,d,ink,shade,sheen=3,pull=1)=>{
          const smileWeight=wide*(.852+.148*wide);
          const anchor=top?j.head:j.jaw;
          const muscle=pull<1&&u<.55?weight(anchor,root,pull*.83):weight(root,j.smile,smileWeight*pull);
          const tint=sidewall?mix(ink,cheek,.73*sidewall):ink;
          const retreat=sidewall*sidewall*sat((pad+1.34)/1.241);
          const outline=top?0:curl*sat(-k*.23);
          return point(x+u*pad,y+k-outline-.196*pad*sidewall,z+d*rise-pad*u*.487-.36*retreat,
            tint,lerp(shade,.799,Math.max(0,.67*sidewall-.147*retreat))*(1-.087*wide-.091*retreat),muscle,Math.round(sheen*(1-retreat)),side*wide);
        };
        const a=top?[
          at(4.41,topLip+4.35*rise,.344+.82*peak,cheek,.976,5,.42),
          at(2.62,topLip+1.82*rise,1.82+1.08*peak,beryl,1.014,5,.69),
          at(1.51,topLip+.42*rise,3.24+.61*peak,beryl,1.073,5),
          at(.47,topLip*.918,3.95,rose,.967,6),
          at(-.14,topLip*.667,4.13,upper,.891,6),
          at(-.49,topLip*.371,3.47,upper,.76,6),
          at(-.81,.721*rise,2.57,scarlet,.612),
          at(-1.093,.078*rise,.917,seal,.544,0),
          at(-1.98,.771*rise,-3.61,gum,.432,0),
          at(-4.24,2.97*rise,-15.4,gum,.362,0)
        ]:[
          at(4.41,-bottom-6.28*rise,-4.08,cheek,.88,5,.42),
          at(2.62,-bottom-2.49*rise,-3.18,cheek,.858,5,.69),
          at(1.51,-bottom-.28*rise,-.41,beryl,.888,6),
          at(.47,-bottom*.788,1.65,rose,1.011,9),
          at(-.14,-bottom*.531,2.33,bright,1.063,14),
          at(-.49,-bottom*.323,2.21,rose,1.026,11),
          at(-.81,-.721*rise,1.43,rose,.808,7),
          at(-1.093,-.071*rise,.342,seal,.573,0),
          at(-1.98,-1.141*rise,-3.12,gum,.612,0),
          at(-4.24,-3.91*rise,-15.4,gum,.382,0)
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
    const chin=f.chin*.569;
    const edge=Math.max(34.5,width+7.81);
    const hollow=1.9*(edge-33)/9;
    const fold=age*(p.beard?.38:1);
    const outline=[
      lower(0,-23.6,114.12+chin-(f.cleft??f.mark==='cleft'?2:0),.86),
      lower(5,-23.6,114.29+chin,.88),lower(10,-23,114.11+chin,.899),lower(14,-22,113.86+chin*.84,.946),
      lower(17.2,-21,113.1+chin*.64,.941),lower(22,-20,110.9,.956,.18),
      lower(28,-17.6,109.7,.92,.29),lower(edge*.829,-15.1,109.47-hollow,.91,.39),
      lower(edge*.941,-11.9,107.66-hollow,.893,.54),lower(edge*.986,-8.1,106.83-hollow,.872,.639),
      lower(edge-.24,-4.3,106.2-hollow*.78-fold*.41,.924-fold*.121,.73),
      face(edge-.39,1.3,107.1-hollow*.82-fold*1.34,.934-fold*.112,weight(j.head,j.smile,.66)),
      face(edge-3.1,9,109.8-hollow*.64-fold*1.4,.98-fold*.104,weight(j.head,j.smile,.43)),
      face(27.7,10.78,113.63-fold*1.86,.994-fold*.197,weight(j.head,j.smile,.24)),
      face(21.8,11.67,115.7,.981),face(17.5,11.5,117.43,.991),
      face(13,10.3,119.16,.99),face(8.7,10.84,120.6,1.04),
      face(5.7,10.71,122.27,1.041),face(3.1,10,121.76,1.012),face(0,9.9,120.94,.975)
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
      face(6.4,44.4,126.37+lean*.54+f.ridge*.79,1.07),
      face(3.4,45.2,128.56+lean*.71+f.ridge*.94,1.09),
      face(0,45.5,129.67+lean*.77+f.ridge,1.11)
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
  const relief=surface(g.index,g.xyz,1.552,.01,20,.07,0,offset)(g.xyz);
  const enamel=mix(0xc0a68e,0xfff6da,p.age>47?.52:.876);
  g.incisor=g.xyz.length;
  g.bind=j.teeth;
  for(const sign of [-1,1]){
    const xs=[0,7.78,14.11,19.3];
    for(let i=0;i<3;i++){
      const left=xs[i]*width/29,right=xs[i+1]*width/29;
      const edge=(u,v)=>{
        const x=lerp(left,right,u),drop=[7.58,7.22,6.92][i];
        return [sign*.001*x,1.59752-.001*drop*v,.11427+.001*arch(x)-.0000162*x*x,.093+.57*v-.058*i];
      };
      g.face(enamel,[edge(0,0),edge(.014,.81),edge(.077,1),
        edge(.86,1),edge(.98,.83),edge(1,0)]);
    }
  }
  if(j.tongue!=null){
    g.bind=j.tongue;
    const red=mix(gum,rose,.53);
    g.loft(red,[[1.578,.011,.007,0,.111,.274],[1.583,.017,.008,0,.111,.482],
      [1.587,.014,.006,0,.112,.73],[1.589,.006,.004,0,.113,.615]],8);
  }
  g.bind=j.head;
  return relief;
}
