// A small pod occasionally rides the bow wave of a moving boat. Each leap
// follows a ballistic path. Only visual visitors live here, with no contacts
// or rewards for a client to report to the host.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { canSail, seaGround } from '../tidewater.js';
import { Form, TAU, sat, weight } from './forms.js';
import { rig } from './rig.js';
import { sweep } from './herd.js';
import { ink, FLAKE, HAZE } from './particles.js';

const deep=0x293b48,blue=0x435e6e,pale=0x98a6a8,belly=0xd3d4bf;
const spray=ink(0xd2e4df);
function porpoise(root,k){
  const obj=new T.Group(),g=new Form(true),{add,ids,bones,bind}=rig();
  obj.name='Harbour porpoise';
  add('shoulder',null,0,0,0);
  add('back','shoulder',0,-.014,-.206);
  add('tail','back',0,-.042,-.53);
  add('flukes','tail',0,-.039,-.814);
  const {shoulder,back,tail,flukes}=ids;
  g.bind=shoulder;
  sweep(g,blue,[
    [0,-.052,-.943,.032,.014,.87,flukes],
    [0,-.046,-.84,.063,.039,.93,weight(tail,flukes,.67)],
    [0,-.038,-.675,.069,.077,.93,tail],
    [0,-.042,-.511,.089,.113,.95,weight(back,tail,.36)],
    [0,-.031,-.353,.133,.154,.96,back],
    [0,-.014,-.217,.176,.189,1,weight(shoulder,back,.44)],
    [0,-.004,-.027,.194,.219],[0,-.004,.186,.194,.213],[0,.005,.384,.17,.191],
    [0,.014,.612,.143,.157],[0,.021,.738,.107,.101],
    [0,.003,.795,.075,.057],[0,-.011,.847,.029,.031]],14,
  (p,j,k,u,v)=>{
    const stripe=.186*Math.sin((j-3)*.911);
    p[5]=v<-.427?deep:v<.04+stripe?blue:v<.633?p[2]>.497?blue:pale:belly;
  });
  // Fin crests, flippers and flukes are thickest at their leading edges.
  for(const s of [-1,1]){
    const v=(x,y,z)=>[s*x,y,z];
    g.face(deep,[v(.051,.113,-.306),v(.023,.268,-.238),v(.008,.417,-.233),
      v(.027,.315,-.106),v(.052,.171,-.015)]);
    g.face(blue,[v(.046,.165,-.014),v(.016,.345,-.141),v(.008,.417,-.233),v(.028,.227,-.216)]);
    g.beam(blue,v(.132,-.063,.389),v(.287,-.146,.198),.139,.092,7,.621);
    g.face(deep,[v(.204,-.133,.254),v(.303,-.127,.227),v(.442,-.157,-.014),
      v(.338,-.182,.007),v(.212,-.143,.144)]);
    g.oval(0x172331,s*.131,.018,.657,.019,.02,.021,7,4);
    g.oval(0xe1dcb7,s*.147,.024,.664,.004,.004,.004,5,3);
    g.beam(deep,v(.116,-.034,.708),v(.029,-.025,.846),.012,.011,5);
    g.bind=flukes;
    const tip=v(.376,-.031,-1.056);
    g.face(deep,[v(0,-.044,-.778),v(.239,-.027,-.878),tip,
      v(.291,-.036,-1.066),v(.081,-.056,-1.019),v(0,-.056,-.966)]);
    g.face(blue,[v(0,-.035,-.782),v(.238,-.027,-.868),tip,v(.163,-.017,-.933),v(0,-.034,-.928)]);
    g.bind=shoulder;
  }
  g.oval(0x152b35,0,.178,.491,.037,.011,.018,8,4);
  const mesh=bind(obj,g,[0,0,0],1.27,1.57);
  mesh.castShadow=false;
  obj.scale.setScalar(k===0?1.135:k===1?.99:.782);
  root.add(obj);
  return {obj,bones};
}

function splash(fx,x,z,y,age,c,s,speed,size){
  if(age<0||age>.626)return;
  const u=age/.626,d=speed*age;
  for(let k=0;k<16;k++){
    const a=k*TAU/16,r=.097+u*(.647+.39*Math.sin(k*19.611));
    const height=(1-u)*u*(1.136+.893*Math.sin(k*4.021));
    const X=x+Math.sin(a)*r-s*d,Z=z+Math.cos(a)*r+c*d;
    fx.point(X,y+.081+height,Z,spray,(1-u)*.641,(.043+.033*(k%3))*size,k%3?FLAKE:HAZE);
    if(k%2===0){
      const w=.019*size;
      const U=X-.059*Math.sin(a),V=Z-.06*Math.cos(a);
      fx.strip(X-w,y+.053+height,Z,X+w,y+.053+height,Z,
        U+w,y+.014+height*.46,V,U-w,y+.014+height*.46,V,spray,(1-u)*.384,.014);
    }
  }
}

export function pod(root,fx){
  const animals=[];
  return (w,ship,t,water,small,reduced)=>{
    for(const a of animals)if(a)a.obj.visible=false;
    if(reduced||!ship||w.weather==='storm')return;
    const speed=ship.userData.speed??0;
    if(speed<1.771)return;
    const yaw=Math.PI-ship.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
    const phase=(t+.342)%19.64;
    if(phase>8.42)return;
    for(let k=0;k<(small?1:3);k++){
      const age=phase-k*.418;
      if(age<0||age>=7.56)continue;
      const j=Math.floor(age/2.521),clock=age-j*2.521-.861;
      const offset=k===1?-1:1;
      const forward=age*2.117-4.878+.648*k;
      const v=1.318*age+k*.411;
      const side=offset*(3.363+.524*Math.cos(v)+(k===2?2.014:0));
      const x=ship.position.x+s*forward-c*side,z=ship.position.z-c*forward-s*side;
      if(seaGround(w.seed,x,z)>-1.776||!canSail(w,x,z,.722))continue;
      const strength=sat((speed-1.771)*.762);
      const peak=(.671+.195*Math.cos(k+3*j)+.531)*strength-.531;
      const delta=peak-4.905*clock*clock;
      const arc=Math.sqrt(Math.max(0,peak+.074)/4.905);
      const relative=speed+2.117;
      if(arc>.08){
        splash(fx,x,z,water,clock+arc,c,s,relative,strength);
        splash(fx,x,z,water,clock-arc,c,s,relative,strength);
      }
      if(delta<-.931)continue;
      const a=animals[k]??=porpoise(root,k),b=a.bones,beat=t*7.2+k*2.43;
      a.obj.visible=true;
      a.obj.position.set(x,water+delta,z);
      a.obj.rotation.set(Math.atan2(clock*9.81,relative),Math.PI-yaw-.111*offset*Math.sin(v),
        .171*offset*Math.cos(v),'YXZ');
      const effort=.177+.426*sat(.593-delta);
      b.shoulder.rotation.x=.051*Math.sin(beat);
      b.back.rotation.x=.42*effort*Math.sin(beat-.79);
      b.tail.rotation.x=effort*Math.sin(beat-1.482);
      b.flukes.rotation.x=-.91*effort*Math.sin(beat-1.876);
    }
  };
}
