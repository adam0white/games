// A skiff is positioned .08 m above the water, a seated traveller .40 m.
// The two oars belong to the actor, but pivot at the actual gunwales.
import { sat } from './forms.js';
import { reach } from './ik.js';
import { brass, cord, dark, iron, wood } from './cloth.js';

const x=1.019,y=.566,z=.278,inboard=.864;
export const tip=2.423;
export function rowlocks(g,side){
  const u=x*side;
  g.box(iron,u,y-.082,z,.086,.026,.216);
  for(const s of [-1,1]){
    g.beam(iron,[u,y-.083,z+s*.074],[u,y+.078,z+s*.083],.028,.027,7,.79);
    g.oval(brass,u,y+.078,z+s*.083,.017,.021,.019,6,3);
  }
  g.beam(dark,[u,y-.038,z-.086],[u,y-.038,z+.086],.035,.035,6);
  g.beam(cord,[u,y+.041,z-.078],[u,y+.041,z+.078],.016,.017,6);
}
export function oar(g){
  g.beam(wood,[0,0,-.12],[0,0,1.91],.054,.046,8,.891);
  g.beam(cord,[0,0,-.108],[0,0,.112],.057,.055,8);
  g.beam(dark,[0,0,inboard-.106],[0,0,inboard+.105],.063,.064,7);
  for(const end of [-.113,.104])g.beam(cord,[0,0,inboard+end],[0,0,inboard+end+.019],.066,.067,7);
  g.beam(wood,[0,0,1.855],[0,0,2.311],.047,.086,0,1.919);
  g.beam(0xb58855,[0,0,2.302],[0,0,tip],.089,.164,0,.784);
  g.beam(0x34777a,[0,0,2.283],[0,0,2.316],.093,.167);
}

export function rowing(b,state,t,hold){
  const effort=state.reduced?0:sat((state.speed??0)/2);
  const angle=t*3.941,drive=Math.sin(angle)*effort,power=Math.cos(angle)*effort;
  const pitch=.154+.173*effort+.211*power,sweep=.352*drive;
  const heel=state.reduced?0:Math.sin((state.time??0)*2)*.038,c=Math.cos(heel),s=Math.sin(heel);
  const sideArm=inboard*Math.cos(pitch)*Math.cos(sweep);
  const rise=inboard*Math.sin(pitch);
  const fore=inboard*Math.cos(pitch)*Math.sin(sweep);
  b.root.position.set(0,.183,0);
  b.root.rotation.set(0,0,0);
  b.spine.rotation.set(.061+.207*drive,0,heel*.68);
  b.chest.rotation.set(.018+.084*drive,0,0);
  b.neck.rotation.set(-.023,0,0);
  b.head.rotation.x=-.051-.159*drive;
  for(const side of [-1,1]){
    // Transform the lock, then subtract the inboard length of the rotated
    // shaft. At the catch the lower blade enters the water. During the
    // return the wrist turns the flat of the blade towards the surface.
    const a=side*(x*c-sideArm)-y*s,h=x*side*s+y*c-.32-b.root.position.y+rise;
    reach(b,side,a,h,z+fore,side*.962,-1,-.181);
    hold(b,side,pitch,side*(Math.PI/2+sweep),side*1.431*(1-sat(power+.53)));
  }
}
