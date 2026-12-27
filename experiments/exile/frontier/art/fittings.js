// Expedition glass sits in a metal bezel with four claws. It shares
// the skin, shadows and draw call of the piece to which it is fitted.
import { TAU, tint } from './forms.js';
import { brass, iron, steel, dark, linen } from './cloth.js';

const cinder=0xf14110,heron=0xffa511,meridian=0x1286fa;

function set(g,c,r){
  g.beam(dark,[0,0,-r*.51],[0,0,r*.23],r*2.34,r*2.34,10,.95);
  g.beam(brass,[0,0,r*.14],[0,0,r*.343],r*2.38,r*2.38,12,1.051);
  const start=g.sheen?.length;
  g.oval(c,0,0,r*.515,r,r,r,12,7);
  // The top value alone receives glass reflections. Wet steel and gilt
  // fittings stay below that range, even at maximum exposure.
  if(g.sheen)g.sheen.fill(255,start);
  g.detail(()=>{
    for(let i=0;i<4;i++){
      const a=TAU*(i+.5)/4,x=r*Math.sin(a),y=r*Math.cos(a);
      g.beam(brass,[1.08*x,1.08*y,.308*r],[.79*x,.79*y,1.14*r],.211*r,.24*r,5,.72);
    }
  });
}

export function cinderWeight(g,p,x,y,z){
  const shaft=['spear','staff','rod'].includes(p.weapon),bow=p.weapon==='bow';
  if(shaft||bow){
    const side=bow?1:-1,h=y+(bow?-.147:.227);
    const at=bow?-.006:z;
    g.beam(iron,[x,h-.043,at],[x,h+.042,at],.065,.067,8);
    g.place(x+.024*side,h,at,Math.PI*.5*side,()=>set(g,cinder,.03));
  }else{
    const tail=p.variant==='longsword'?-.211:p.weapon==='dagger'?-.107:-.154;
    g.place(x,y,tail-.022,Math.PI,()=>set(g,cinder,.034));
  }
}

export function heronClasp(g,p){
  // A second lining folds out just below the collar. The hooked neck
  // and long bill echo the keeper's seal from the ruined chamber.
  const wool=0xe2caa2,w=p.build;
  g.loft(wool,[[1.393,.154*w,.151,0,-.008,.76],[1.423,.173*w,.156,0,-.013]],12,
    (q,i,k,u,v)=>{q[1]+=.026*u-.031*v;if(k%2)q[3]*=.86;},false);
  g.place(.12*w,1.439,.108,.459,()=>{
    const dye=p.armorer?.dye??0x2c616b;
    g.oval(brass,0,0,0,.052,.048,.019,12,4);
    g.oval(dye,0,.002,.007,.049,.046,.018,12,4);
    g.detail(()=>{
      const a=[.012,.022,.022],b=[.043,.041,.021],c=[.019,.063,.019];
      g.beam(linen,a,b,.013,.013,6);
      g.beam(linen,b,c,.012,.012,6);
      g.oval(linen,.023,.064,.021,.015,.009,.008,7,4);
      g.oval(dark,.025,.066,.029,.0034,.0034,.002,5,3);
      g.face(brass,[[.033,.068,.022],[.071,.059,.018],[.032,.061,.023]]);
      for(let i=0;i<3;i++){
        const y=.023-.013*i;
        g.face(i===1?brass:linen,[[-.022,y+.004,.022],[-.083+.009*i,y-.012,.011],[-.019,y-.009,.023]]);
      }
    });
    g.place(0,0,.024,0,()=>set(g,heron,.029));
  });
}

export function meridianBadge(g,point){
  // Below the carried shield, sewn to the right half of the moving hem.
  const [x,y,z,,joint]=point(.54,.769,.019);
  g.bind=joint;
  g.place(x,y,z,Math.PI-.229,()=>{
    g.oval(iron,0,0,0,.059,.06,.016,13,4);
    g.oval(0x14385b,0,0,.008,.054,.055,.013,13,4);
    for(let i=0;i<8;i++){
      const a=TAU*i/8,needle=i%2?.064:i===0?.091:.079;
      const point=(u,v)=>[Math.sin(a)*v+Math.cos(a)*u,Math.cos(a)*v-Math.sin(a)*u,.014];
      const tip=point(0,needle),heel=point(0,.034);
      g.face(i%2?steel:brass,[heel,point(-.012,.041),tip]);
      g.face(tint(iron,.7),[heel,tip,point(.012,.041)]);
    }
    g.place(0,0,.021,0,()=>set(g,meridian,.037));
  });
}
