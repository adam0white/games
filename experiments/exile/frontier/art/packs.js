// Ash carrying frame, trade marks and loads. Changing stock swaps a short
// span of triangle indices. The bearer and the active parcel share one skin,
// one draw call and a single joint for the play in the leather straps.
import { Vector3, DynamicDrawUsage } from '../../../kitchen/vendor/r187/three.module.js';
import { TAU, tint, weight } from './forms.js';
import { brass, dark, leather, linen, cord, steel, wood, iron } from './cloth.js';
import { seal } from './caps.js';
import { reach } from './ik.js';

const hearth=0xa8673c,reed=0xc89a58,flax=0xd4b982,garnet=0xa13332;
const spiral=(a,w,d,y,z=-.38)=>[Math.sin(a)*w,y,z+Math.cos(a)*d];
const cargoHeight=.956, centre=-.382;
const swatch=(q,i,k)=>{q[3]*=k%2?.921:1.046;};

function frame(g,p,j){
  const scale=p.build,smoke=0x543222;
  g.bind=j.chest;
  for(const s of [-1,1]){
    const seam=weight(j.spine,j.chest,.44);
    const path=[[.155*s,1.41,-.181,j.pack],[s*.16*scale,1.504,-.105],
      [.152*scale*s,1.51,.048],[.137*scale*s,1.402,.126],
      [.127*scale*s,1.264,.142],[.169*scale*s,1.121,.067,seam],
      [.19*scale*s,1.071,-.076,j.spine],[s*.151,1.065,-.186,j.pack]];
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      const ribbon=(q,k,d)=>[q[0]+k*.025,q[1]+(i===2?d:0),q[2]+d,.91+.075*k,q[3]];
      g.face(i<3?smoke:leather,[ribbon(a,-1,0),ribbon(a,1,0),ribbon(b,1,0),ribbon(b,-1,0)]);
      if(i>2&&i<6)for(const k of [-1,1])
        g.face(cord,[ribbon(a,k*.86,.002),ribbon(a,k*.72,.002),ribbon(b,k*.72,.002),ribbon(b,k*.86,.002)]);
    }
    g.box(brass,s*.133*scale,1.369,.137,.063,.044,.013);
    g.box(smoke,s*.133*scale,1.369,.142,.043,.022,.01);
    g.box(brass,s*.133*scale,1.365,.15,.009,.023,.008);
  }
  seal(g,p,.122*scale,1.277,.147,.181,.854);
  g.bind=j.pack;
  for(const s of [-1,1]){
    const x=s*.171;
    g.beam(wood,[x,.901,-.205],[x,1.57,-.175],.043,.039,6,.86);
    g.beam(smoke,[x,.932,-.181],[x,.932,-.538],.038,.044);
    g.beam(wood,[x,1.135,-.192],[x,.917,-.497],.023,.03);
    for(const y of [1.011,1.464]){
      const z=-.201+.04*(y-1);
      g.beam(cord,[x,y-.026,z],[x,y+.026,z],.051,.05,6);
      g.beam(dark,[x,y-.002,z],[x,y+.007,z],.053,.052,6);
    }
  }
  for(const y of [1.03,1.34,1.509])g.box(hearth,0,y,-.195,.396,.045,.031);
  for(const z of [-.26,-.346,-.433,-.519])g.box(wood,0,.945,z,.441,.024,.072);
  // An always-visible pouch below the shelf. The left end carries a trade tool.
  g.box(dark,0,.926,-.543,.45,.055,.039);
  g.box(leather,0,.896,-.564,.206,.13,.048);
  g.face(p.color,[[-.1,.96,-.592],[.1,.96,-.592],[.082,.913,-.592],[0,.842,-.596],[-.082,.913,-.592]]);
  seal(g,p,0,.904,-.596,Math.PI,1.013);
  for(const s of [-1,1])g.oval(brass,s*.174,.928,-.564,.009,.009,.01,6,3);
  // Pegged tool roll hangs beyond the stock. The brass ferrule at the
  // upper end identifies the tool even on an empty frame.
  const x=.245,z=-.262;
  g.loft(smoke,[[.97,.044,.056,x,z,.74],[1.245,.061,.066,x,z],[1.259,.062,.066,x,z]],7);
  for(const y of [1.02,1.221])g.box(leather,.199,y,-.248,.18,.034,.117);
  g.beam(cord,[x,1.215,z],[x,1.447,z],.044,.032,7);
  g.beam(brass,[x,1.298,z],[x,1.33,z],.047,.042,7);
  if(p.trade==='joiner'||p.trade==='smith'){
    g.box(p.trade==='smith'?iron:0xb57941,x,1.425,z,p.trade==='smith'?.158:.129,.074,.069);
    g.box(p.trade==='smith'?steel:cord,.169,1.425,z,.019,.076,.071);
  }else if(p.trade==='bowyer'){
    for(let k=0;k<3;k++){
      const u=x+.022*(k-1),h=1.614+.068*k;
      g.beam(wood,[x,1.227,z],[u,h,z+.027*k],.013,.015,5);
      g.face(k===1?linen:garnet,[[u,h,z+.027*k],[u,h-.12,z+.027*k],
        [u+.029,h-.079,z+.027*k],[u+.031,h+.009,z+.027*k]]);
    }
  }else if(p.trade==='tailor'){
    for(const s of [-1,1]){
      g.oval(brass,x+.029*s,1.455,z,.033,.053,.01,8,4);
      g.oval(dark,x+.028*s,1.455,z,.02,.039,.012,8,4);
      g.beam(steel,[x+.027*s,1.414,z],[x-.029*s,1.212,z],.018,.014,4);
    }
  }else if(p.trade==='cobbler'){
    g.beam(steel,[x,1.443,z],[x,1.559,z],.021,.021,6,.04);
    g.oval(hearth,x,1.41,z,.035,.06,.034);
  }else{
    g.loft(wood,[[1.372,.051,.047,x,z],[1.519,.015,.013,x,z],[1.565,.001,.003,x,z]],8);
  }
}

function band(g,y,w,d,color=cord,size=.023,z=centre){
  g.loft(color,[[y-size/2,w,d,0,z,.756],[y+size/2,w,d,0,z]],12,swatch,false);
}

function logs(g){
  const logPiles=[[-.126,-.294,.052,.688],[0,-.289,.067,.848],[.122,-.297,.054,.722],
    [-.076,-.407,.071,.758],[.068,-.413,.069,.637],[0,-.505,.048,.713]];
  for(const [x,z,r,h] of logPiles){
    const tip=[x*1.17,cargoHeight+h,z-.035];
    g.beam(x<0?0x805339:0x674334,[x,cargoHeight,z],tip,2*r,2*r,7,.92);
    g.beam(flax,tip,[tip[0],tip[1]+.004,tip[2]],r*1.64,r*1.64,7);
    g.detail(()=>{
      g.oval(hearth,tip[0]-.006,tip[1]+.005,tip[2],r*.48,.003,r*.4,7,3);
      for(const a of [3.476,3.861]){
        g.face(smudge,[[x+Math.sin(a)*r,cargoHeight+.04,z+Math.cos(a)*r],
          [tip[0]+Math.sin(a)*r,tip[1]-.057,tip[2]+Math.cos(a)*r],
          [tip[0]+Math.sin(a+.18)*r,tip[1]-.16,tip[2]+Math.cos(a+.18)*r]]);
      }
    });
  }
  for(const y of [1.062,1.478]){
    band(g,y,.206,.178,cord,.033,-.393);
    band(g,y+.028,.207,.18,linen,.017,-.393);
  }
}
const smudge=0x462f24;

function bale(g,p){
  const rolls=[[-.095,1.075,.121,linen],[.119,1.066,.114,flax],
    [.014,1.266,.132,p.color],[0,1.481,.099,0xe8d3b6]];
  for(const [x,y,r,c] of rolls){
    g.beam(c,[x,y,-.211],[x,y,centre-.168],2*r,2*r,10);
    g.detail(()=>{
      const line=(a,w)=>[x+Math.sin(a)*w,y+Math.cos(a)*w,centre-.171];
      for(let i=0;i<24;i++){
        const t=i/24,r1=.916*r*(1-t),r2=r1-.916*r/24,k=i*TAU/11;
        g.face(tint(c,.53),[line(k,r1),line(k,r1-.011),line(k+TAU/11,r2-.011),line(k+TAU/11,r2)]);
      }
    });
  }
  for(const s of [-1,1])g.beam(leather,[s*.216,.955,-.42],[s*.08,1.562,-.42],.046,.024);
  g.box(leather,0,1.566,-.421,.188,.016,.047);
  for(const z of [-.258,-.5])band(g,1.143,.232,.045,cord,.033,z);
}

function hawser(g,p){
  // Coils lashed over the frame's top strut.
  for(let j=0;j<4;j++){
    const end=a=>[Math.sin(a)*(.207-.039*j),1.229+Math.cos(a)*(.269-.039*j),-.366-.034*j];
    for(let i=0;i<16;i++){
      const a=i*TAU/16;
      const ring=(t,u)=>[Math.sin(t)*(.207-.039*j+.025*u),1.229+Math.cos(t)*(.269-.039*j+.025*u),-.365-.034*j];
      g.face(i%2?reed:flax,[ring(a,-1),ring(a+TAU/16,-1),ring(a+TAU/16,1),ring(a,1)]);
      if(j===0)g.beam(reed,end(a),end(a+TAU/16),.075,.186,6);
    }
  }
  for(const y of [1.073,1.391])for(const s of [-1,1])g.beam(dark,[s*.201,y+.041,-.293],[s*.063,y-.044,-.478],.044,.036);
  band(g,1.035,.224,.163,p.color,.04);
  g.box(leather,0,1.441,-.32,.053,.145,.269);
}

function shafts(g,p){
  g.loft(leather,[[.956,.103,.125,0,centre,.72],[1.395,.149,.14,0,centre],
    [1.43,.17,.155,0,centre]],9);
  for(const y of [1.013,1.421])band(g,y,y<1.1?.118:.166,y<1.1?.133:.157,brass);
  for(let i=0;i<10;i++){
    const a=i*2.41,rx=.036*Math.sqrt(i+1);
    const x=Math.sin(a)*rx,z=centre+Math.cos(a)*rx;
    const h=1.732+.11*Math.sin(i+.15);
    g.beam(wood,[x*.677,1.373,z],[x,h,z],.02,.016,4);
    for(const s of [-1,1])g.face(i%3?p.color:linen,[[x,h,z],[x,h-.122,z],
      [x+s*.025,h-.096,z+.014*s],[x+s*.025,h-.015,z+.014*s]]);
  }
}

function creel(g){
  g.loft(0xa36736,[[.954,.162,.13,0,centre,.69],[1.066,.219,.164,0,centre],
    [1.303,.241,.186,0,centre],[1.329,.222,.166,0,centre,.776]],12,swatch);
  for(let i=0;i<6;i++){
    const b=i/6;
    band(g,1.073+.258*b,.225+.029*b,.17+.026*b,i===5?flax:reed,i===5?.038:.017);
  }
  for(let i=0;i<12;i++){
    const a=TAU*i/12;
    g.beam(wood,spiral(a,.166,.138,.965),spiral(a,.25,.19,1.334),.011,.012,4);
  }
}

function plants(g,barley){
  const stem=barley?0xb77e32:0x486430,tip=barley?0xf0bf61:linen;
  for(let i=0;i<18;i++){
    const a=i*2.41,r=Math.sqrt((i+1)/18);
    const x=Math.sin(a)*.261*r,z=centre+Math.cos(a)*.185*r;
    const h=1.491+.163*(1-r)+.102*Math.cos(i*9.56);
    const root=[x*.33,1.266,centre];
    g.beam(stem,root,[x,h,z],.008,.009,4);
    if(barley){
      g.beam(tip,[x,h-.088,z],[x*1.066,h+.037,z],.029,.023,5,.516);
      for(const s of [-1,1]){
        g.face(flax,[[x-.013*s,h-.066,z],[x+.008*s,h+.146,z],[x+.009*s,h-.013,z]]);
      }
    }else{
      g.face(0x738439,[root,[x+.086,h,z-.04],[x+.03,h-.099,z]]);
      g.oval(tip,x,h,z,.041,.023,.039,5,3);
    }
  }
  band(g,1.397,.157,.107,garnet,.026);
}

function trout(g){
  for(const s of [-1,1]){
    const x=s*.093;
    g.loft(0x60959c,[[1.313,.073,.058,x,centre],[1.447,.044,.041,x*1.355,centre],
      [1.525,.019,.022,x*1.593,centre],[1.597,.095,.014,x*1.773,centre]],7,
      (q,i,k,u,v)=>{q[3]*=1-.85*u;if(i===3)q[1]+=.055*Math.abs(u);});
    g.face(0xc48a56,[[x,1.428,centre-.057],[x*1.61,1.531,centre-.048],[x*1.25,1.411,centre-.043]]);
    g.oval(0xb6c7b4,x*.31,1.397,centre-.011,.057,.073,.061,8,4);
    g.oval(dark,x*.399,1.406,centre-.07,.014,.014,.013,7,3);
  }
}

function provisions(g,key){
  if(key==='bread')for(let i=0;i<5;i++){
    const x=(i-2)*.073;
    g.oval(i%2?0xd08932:0xe8ab58,x,1.345,centre,.041,.105+.007*i,.112,8,5);
    g.beam(linen,[x-.023,1.399,centre-.03],[x+.009,1.429,centre+.045],.009,.009,4);
  }else{
    const meal=key==='meal',glaze=key==='glass'?0x57adb8:meal?0xbc6735:0x546634;
    const n=meal?1:3;
    for(let i=0;i<n;i++){
      const x=meal?0:(i-1)*.127,h=meal?1.488:1.481-.068*(i%2);
      const d=meal?.142:.064;
      g.loft(glaze,[[1.31,d,d,x,centre],[1.369,d*1.13,d*1.13,x,centre],
        [h-.056,d*.671,d*.671,x,centre],[h,d*.684,d*.684,x,centre]],8,swatch);
      g.beam(wood,[x,h,centre],[x,h+.022,centre],1.459*d,1.459*d,8);
      g.beam(steel,[x,h-.044,centre],[x,h-.026,centre],1.41*d,1.41*d,8);
      if(meal)g.oval(dark,x,h+.026,centre,.036,.027,.036);
      if(key==='glass')g.beam(0xcdffff,[x-.029,1.384,centre-.06],[x-.016,h-.041,centre-.049],.013,.013,4);
    }
  }
}

function load(g,p,key){
  if(key==='wood')return logs(g);
  if(key==='wool')return bale(g,p);
  if(key==='rope')return hawser(g,p);
  if(key==='arrow')return shafts(g,p);
  if(key==='creel')return creel(g);
  if(key==='grain'||key==='herb')plants(g,key==='grain');
  else if(key==='fish')trout(g);
  else if(key==='stone'||key==='iron'||key==='coal'){
    const color=key==='stone'?0x9a9a8c:key==='iron'?0xac5433:0x382f31;
    for(let k=0;k<7;k++){
      const x=.143*Math.sin(4.71*k),z=centre+.106*Math.cos(5.883*k);
      g.oval(tint(color,.689+.332*(k%3)),x,1.351+.019*k,z,.083,.071,.066,5,3);
      if(key==='iron')g.beam(iron,[x-.058,1.355+.019*k,z-.057],[x+.061,1.357+.019*k,z-.041],.036,.021);
    }
  }else provisions(g,key);
}

const bundled=['wood','rope','wool','arrow'];
const stock=[...bundled,'grain','stone','herb','iron','fish','bread','salve','meal','coal','glass'];

export function packs(g,p,j){
  frame(g,p,j);
  const base=g.index.length,trim=g.details.length,shapes=new Map();
  for(const key of ['creel',...stock]){
    const a=g.index.length-base,d=g.details.length;
    load(g,p,key);
    shapes.set(key,{a,count:g.index.length-base-a,d,trim:g.details.length-d,basket:!bundled.includes(key)});
  }
  const side=p.trade==='tailor'||p.trade==='sailor'||p.trade==='bowyer'?1:-1;
  return {base,trim,shapes,side,coarse:g.index.length-base};
}

function display(a,freight){
  const kit=a.pack;
  if(kit.showing===freight)return;
  const {base,trim,coarse}=kit;
  const g=a.mesh.geometry,idx=g.index;
  const prefix=g.userData.nearStart??0;
  if(!kit.source){
    idx.setUsage(DynamicDrawUsage);
    kit.source=idx.array.slice(prefix+base);
  }
  kit.showing=freight;
  const item=kit.shapes.get(freight);
  const body=item?.basket?kit.shapes.get('creel'):null;
  let n=prefix+base;
  const select=(start,length)=>{
    idx.array.set(kit.source.subarray(start,start+length),n);
    n+=length;
  };
  if(body)select(body.a,body.count);
  if(item)select(item.a,item.count);
  g.userData.silhouette=n;
  select(coarse,trim);
  if(body)select(coarse+body.d,body.trim);
  if(item)select(coarse+item.d,item.trim);
  g.userData.activeCount=n-prefix;
  g.setDrawRange(prefix,n-prefix);
  idx.clearUpdateRanges();
  idx.addUpdateRange(prefix+base,n-prefix-base);
  idx.needsUpdate=true;
}

const knot=new Vector3();

export function packPose(a,state,act,t,move,swing){
  const {b,p}=a,key=state.freight||null;
  display(a,key);
  if(state.action==='doze'){
    b.pack.rotation.set(0,0,0);
    return;
  }
  const heavy=key==='wood'||key==='iron'||key==='stone';
  const lean=key?(heavy?.173:.114):.026;
  b.spine.rotation.x+=lean;
  b.neck.rotation.x-=lean*.806;
  b.chest.rotation.y*=key?.63:.933;
  b.pack.rotation.set(-.011+.014*move*Math.sin(2*TAU*a.gait+.1),.028*swing,.026*swing+.009*Math.sin(t*2.3));
  if(!key||act==='talk')return;
  const side=a.pack.side;
  knot.set(side*.129*p.build,(side<0?1.302:1.336)-1.231,.167+.008)
    .applyQuaternion(b.chest.quaternion).add(b.chest.position)
    .applyQuaternion(b.spine.quaternion).add(b.spine.position);
  reach(b,side,knot.x,knot.y,knot.z,side*.38,-1,.079);
}
