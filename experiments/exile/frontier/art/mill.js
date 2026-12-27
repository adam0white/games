import { Form, TAU, tint } from './forms.js';
import { brass } from './cloth.js';
import { waterwheel } from './waterwheel.js';
import { door, windowBox } from './homes.js';
import { oak,bark,plank,limestone,plaster,stone,slate,hinge,canvas,river,royal,barrel,sack } from './joinery.js';

// A post-mill sail has an asymmetric web and a narrow, open leading edge.
function sail(g,c) {
  g.beam(oak,[0,0,0],[0,3.954,0],.189,.167,0,.55);
  g.beam(bark,[-.124,.728,0],[-.124,3.884,0],.051);
  g.beam(plank,[.642,.926,-.057],[.791,3.893,-.027],.051);
  const strips=9;
  for(let k=0;k<=strips;k++){
    const t=k/strips,y=.90+2.941*t,w=.646+.143*t;
    g.beam(plank,[-.164,y,0],[w+.040,y,-.038],.048,.057);
    if(k<strips){
      const s=y+2.943/strips, shade=k===1||k===8?c:canvas;
      g.face(tint(shade,k%2?.94:1.04),[[.045,y,.042],[w,y,.006],[w+.018,s,.006],[.042,s,.041]]);
      g.beam(bark,[.051,y,.062],[.055,s,.062],.026,.024);
    }
  }
  g.beam(hinge,[-.124,.524,0],[.604,.934,-.037],.056);
  g.beam(hinge,[-.124,3.561,0],[.731,3.871,-.037],.056);
}

export function mill(g,o,r,part) {
  const c=o.color??river, sides=12;
  const wall=(swatch,y0,y1,r0,r1)=>{
    for(let i=0;i<sides;i++) {
      const corner=(i,y,rad)=>[Math.sin((i-.5)*TAU/sides)*rad,y,Math.cos((i-.5)*TAU/sides)*rad];
      g.face(tint(swatch,.91+.12*r()),[corner(i,y0,r0),corner(i+1,y0,r0),corner(i+1,y1,r1),corner(i,y1,r1)]);
    }
  };
  wall(stone,-.912,.377,2.344,2.311);
  wall(limestone,.338,2.688,2.195,2.061);
  wall(bark,2.594,2.864,2.299,2.249);
  wall(plaster,2.859,6.130,1.955,1.558);
  wall(oak,5.967,6.228,1.758,1.758);
  const edge=(i,y,rad)=>[rad*Math.sin(i*TAU/sides),y,rad*Math.cos(i*TAU/sides)];
  for(let i=0;i<sides;i++) {
    g.beam(bark,edge(i+.5,2.848,1.951),edge(i+.5,6.129,1.593),.116,.123);
    g.beam(oak,edge(i+.5,2.21,2.018),edge(i+.5,2.75,2.678),.153,.143);
    g.beam(oak,edge(i+.5,2.86,2.645),edge(i+.5,3.680,2.645),.11,.106);
    for(const y of [3.041,3.568])g.beam(plank,edge(i+.5,y,2.645),edge(i+1.5,y,2.645),.097,.108);
    g.face(plank,[edge(i+.5,2.877,2.79),edge(i+1.5,2.877,2.79),edge(i+1.5,2.877,1.88),edge(i+.5,2.877,1.88)]);
    g.beam(bark,edge(i+.5,2.804,2.70),edge(i+1.5,2.804,2.70),.162,.217);
    g.place(0,0,0,i*TAU/sides,()=>{
      if(i===0)door(g,0,.153,2.116,1.018,2.08);
      else if(i%3===0)windowBox(g,0,1.413,2.090,.457,.754,c,false);
      if(i%2 && i!==1 && i!==11) windowBox(g,0,4.718,1.735,.492,.85,c,false);
      if(i!==0)g.detail(()=>{
        for(let j=0; j<3; j++) {
          const px=(r()-.5)*.65, y=.63+r()*1.72;
          g.box(tint(stone,1+.17*r()),px,y,2.126-y*.053,.271+r()*.124,.14,.081);
        }
      });
    });
  }
  for(let k=0;k<6;k++) {
    const y=6.129+k*.264, a=2.007-.285*k;
    wall(tint(slate,.87+.067*k),y,y+.353,a,a-.388);
    wall(bark,y-.067,y,a-.021,a);
  }
  g.beam(oak,[0,7.43,0],[0,8.707,0],.093,.109,7);
  g.oval(brass,0,8.698,0,.103,.157,.117,7,5);
  g.beam(brass,[-.524,8.409,0],[.525,8.409,0],.048,.077);
  g.face(brass,[[-.486,8.267,0],[-.728,8.409,0],[-.486,8.556,0]]);
  g.face(c,[[.266,8.409,0],[.577,8.566,0],[.577,8.265,0]]);
  // Main shaft and cap. The sail sits forward of the gallery.
  g.beam(oak,[0,5.857,1.441],[0,5.857,2.912],.306,.319,9);
  g.beam(hinge,[0,5.857,2.437],[0,5.857,2.679],.433,.454,10);
  const wheel=new Form();
  for(let k=0;k<4;k++) {
    const start=wheel.xyz.length, a=k*Math.PI/2;
    sail(wheel,c);
    for(let i=start;i<wheel.xyz.length;i+=3){
      const x=wheel.xyz[i],y=wheel.xyz[i+1];
      wheel.xyz[i]=x*Math.cos(a)-y*Math.sin(a);
      wheel.xyz[i+1]=x*Math.sin(a)+y*Math.cos(a);
    }
  }
  wheel.beam(hinge,[0,0,-.122],[0,0,.135],.492,.492,10);
  wheel.beam(plank,[0,0,.114],[0,0,.226],.373,.373,10);
  wheel.beam(brass,[0,0,.221],[0,0,.282],.184,.184,6);
  const sails=part('sails',wheel);
  sails.position.set(0,5.857,2.921);
  sails.rotation.z=.553;
  sack(g,-1.278,.002,2.029,.92,0xb9915d,false,royal);
  sack(g,-1.688,.002,1.612,.812,0xb9915d,false,royal);
  barrel(g,1.441,0,1.956,.934);
  const millrace=o.power?.rank>0?waterwheel(g,o,r,part):null;
  let previous;
  return (time,state)=>{
    // Integrate wind and water separately. A change of load should not
    // throw a running wheel backwards or fast-forward it through a turn.
    const elapsed=state.reduced||state.paused?0:
      previous==null?time:Math.max(0,Math.min(time-previous,.18));
    if(state.time!=null)previous=time;
    if(elapsed)sails.rotation.z=(sails.rotation.z+elapsed*(state.wind??.26))%TAU;
    if(millrace)millrace(elapsed,state.power??o.power,state.reduced);
  };
}
