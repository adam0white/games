// One blue thread ties together the flood post, the alidade and the bell pull.
import { BUILDINGS, PLACES } from '../valley.js';
import { NEEDLE_SIGHT, needleView } from '../needle.js';
import { TAU, tint } from './forms.js';
import { brass, cord, linen, steel } from './cloth.js';
import { bark, oak, plank, split, hinge, shadow } from './joinery.js';
import { cloth } from './wind.js';

const wool=0x2869bf,edge=0x9fcfea,night=0x14365a,bronze=0x97602f;
function ribbon(g,x,y,z,h){
  const first=g.xyz.length;
  for(const s of [-1,1]){
    const point=(j,k)=>{
      const f=j/7,u=f*Math.PI;
      const sag=h*f*(s>0?.84:1);
      return [x+s*(.064+f*.133+.048*Math.sin(1.64*u))+k*.044,
        y-sag+k*.025*Math.sin(u)+.015*k*f,
        z+.077*Math.sin(u+.28*s)+.027*Math.cos(4*u+s+k),.86+.171*Math.cos(u*3.1+s)];
    };
    for(let j=0;j<7;j++){
      g.face(wool,[point(j,-1),point(j+1,-1),point(j+1,1),point(j,1)]);
      g.face(edge,[point(j,-1.03),point(j+1,-1.03),point(j+1,-.69),point(j,-.69)]);
    }
    for(let k=0;k<4;k++){
      const a=point(7,k*.45-.88),b=point(7,k*.45-.59);
      g.face(k%2?edge:night,[a,b,[a[0]+.012*s,a[1]-.059-.024*(k%3),a[2]+.064]]);
    }
  }
  cloth(g,first,x,y,h,'wall');
}

export function floodNotch(g){
  const y=.784;
  g.box(plank,0,.644,.017,.223,1.044,.18);
  for(let i=0;i<13;i++){
    const h=.186+.075*i,w=i%4?.071:.163;
    g.face(shadow,[[-.107,h,.108],[-.109+w,h+.006,.11],[-.107,h+.024,.111]]);
    g.face(split,[[-.107,h+.024,.111],[-.109+w,h+.006,.11],[-.107,h+.033,.112]]);
    if(i%4===0)g.oval(0xc88547,.086,h+.015,.115,.015,.014,.009,5,3);
  }
  for(let j=0;j<5;j++){
    const h=y-.059+j*.03;
    g.beam([night,wool,edge,wool,night][j],[0,h,0],[0,h+.034,0],.322,.318,10);
  }
  g.oval(wool,.075,y,.136,.078,.079,.059,8,5);
  for(const s of [-1,1]){
    g.beam(wool,[.071,y,.167],[.079+s*.194,y+.105,.159],.075,.053,7,.721);
    g.beam(tint(wool,.84),[.086+s*.194,y+.101,.154],[.079+s*.151,y,.158],.049,.048,7);
    g.beam(wool,[.079+s*.151,y,.158],[.08,y-.031,.164],.047,.053,7);
  }
  ribbon(g,.076,y,.17,.415);
}

// The sight pivots on the tripod. Both apertures and the upper rim of the
// bronze cup share one axis, clear of the fire basket and the stair.
export function alidade(g){
  const origin=BUILDINGS.find(b=>b.kind==='beacon');
  const {x,z,h}=NEEDLE_SIGHT,view=needleView(origin,PLACES.summit.elevation);
  const yaw=Math.PI-view.yaw-origin.angle,pitch=-view.pitch;
  const u=Math.cos(pitch),v=Math.sin(pitch);
  g.place(x,0,z,yaw,()=>{
    for(let i=0;i<3;i++){
      const a=i*TAU/3,d=.399;
      g.beam(i===0?oak:bark,[d*Math.sin(a),.27,d*Math.cos(a)],[.033*Math.sin(a),1.778,.032*Math.cos(a)],.105,.116,6,.73);
    }
    g.beam(hinge,[0,1.51,0],[0,1.897,0],.187,.173,7);
    g.beam(brass,[0,1.73,0],[0,1.792,0],.278,.271,12);
    g.beam(wool,[0,1.523,0],[0,1.668,0],.227,.225,9);
    ribbon(g,-.077,1.623,-.041,.481);
    const pt=(x,y,z)=>[x,h+y*u+z*v,z*u-y*v];
    for(const side of [-1,1]){
      const x=side*.121;
      g.beam(bronze,[x,1.746,0],pt(x,-.23,.059),.119,.112,7);
      g.beam(brass,pt(x,-.28,-.527),pt(x,-.28,.616),.064,.064,7);
      g.beam(hinge,pt(x,-.294,-.551),pt(x,-.294,.64),.04,.078);
      g.oval(brass,...pt(x*1.38,-.258,.026),.057,.067,.066,8,4);
    }
    // Copper crosshairs leave a clear aperture to the bell at Needle Gate.
    for(const distance of [-.495,.572]){
      const r=distance<0?.156:.239;
      const rim=(i,k,lift=0)=>pt(Math.sin(TAU*i/20)*r*k,Math.cos(TAU*i/20)*r*k,distance-lift);
      for(let i=0;i<20;i++){
        const a=i,b=i+1;
        g.face(i%4?brass:bronze,[rim(a,1),rim(b,1),rim(b,.831),rim(a,.831)]);
        g.face(bronze,[rim(a,1),rim(a,1,-.035),rim(b,1,-.035),rim(b,1)]);
        g.face(tint(bronze,.71),[rim(a,1,-.035),rim(a,.72,-.035),rim(b,.72,-.035),rim(b,1,-.035)]);
        g.face(wool,[rim(a,.72),rim(b,.72),rim(b,.72,-.035),rim(a,.72,-.035)]);
        g.face(hinge,[rim(a,.831),rim(b,.831),rim(b,.72),rim(a,.72)]);
        g.face(distance<0?bronze:wool,[rim(a,.902,.002),rim(b,.902,.002),rim(b,.864,.002),rim(a,.864,.002)]);
        g.face(i%5===0?linen:bronze,[rim(a+.013,1,.004),rim(a+.173,1,.004),rim(a+.094,.916,.004)]);
        if(i%5===0)g.oval(brass,...rim(a,.928,.009),.006,.006,.006,5,3);
        if(i%5===0)g.beam(brass,rim(a,.82),rim(a,.217),.013,.013,4);
      }
      g.beam(hinge,pt(0,-.28,distance),pt(0,-r*.91,distance),.073,.082,6);
      g.beam(oak,pt(-.166,-.28,distance),pt(.166,-.28,distance),.061,.101,6);
    }
    g.detail(()=>{
      const centre=pt(.186,-.284,.07);
      const sweep=(i,k)=>[centre[0],centre[1]-.346*k*Math.cos(i*.109),centre[2]+.346*k*Math.sin(i*.109)];
      for(let i=-8;i<8;i++){
        g.face(i%2?brass:bronze,[sweep(i,.849),sweep(i+1,.849),sweep(i+1,1),sweep(i,1)]);
        if(i%3===0)g.beam(bronze,centre,sweep(i,.931),.018,.017,4);
      }
      const tip=[centre[0]+.021,centre[1]-.41,centre[2]];
      g.beam(linen,centre,tip,.011,.011,4);
      g.oval(steel,...tip,.029,.063,.027,7,4);
      g.beam(cord,pt(-.174,-.28,-.533),pt(-.174,-.28,-.41),.084,.082,7);
    });
  });
}
