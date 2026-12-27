// Overshot mill for the west wall. Coordinates stay inside the surveyed
// eight by six metre foundation. The water, runner and sails can each stop.
import { TAU, tint, sat } from './forms.js';
import { Joinery } from './surfaces.js';
import { brass, cord, steel } from './cloth.js';
import { oak, bark, plank, split, stone, limestone, slate, hinge, copper, canvas, royal } from './joinery.js';
import { millWater } from './millwater.js';

const cx=-3.163,cy=1.475,cz=-.036;
const stepUp=3.875;

function bucketWheel(g,r,rank){
  const count=18;
  const at=(x,angle,rad)=>[x,rad*Math.cos(angle),rad*Math.sin(angle)];
  for(let i=0;i<count;i++){
    const a=i*TAU/count,b=(i+1)*TAU/count;
    const wood=tint(oak,.81+.36*r());
    for(const s of [-1,1]){
      const x=s*.357;
      // Twin felloe rims. Iron straps clamp the staves at every spoke.
      g.beam(wood,at(x,a,1.138),at(x,b,1.138),.119,.198);
      g.beam(bark,at(x,a,1.218),at(x,b,1.218),.136,.071);
      if(i%2===0)g.beam(oak,at(x*.84,a,.109),at(x,a,1.112),.164,.131,0,.67);
      g.detail(()=>{
        const q=x+s*.069;
        if(i%2===0)g.beam(hinge,at(q,a,.924),at(q,a,1.247),.116,.044);
        g.beam(rank>1?brass:steel,at(q-.032*s,a,1.139),at(q+.039*s,a,1.139),.067,.069,6);
        if(rank>2)g.beam(copper,at(q,a,1.215),at(q,b,1.215),.032,.046);
      });
    }
    // A scoop leans back into the stream. The exposed lip catches light
    // while the bottom stays dark even on the ascending side of the wheel.
    g.face(tint(bark,.674),[at(-.362,a,1.071),at(.362,a,1.071),at(.362,b,1.071),at(-.362,b,1.071)]);
    g.face(tint(plank,.723+.33*r()),[at(-.352,a,1.042),at(.352,a,1.042),at(.352,a-.117,1.281),at(-.352,a-.117,1.281)]);
    g.beam(plank,at(-.394,a-.117,1.281),at(.394,a-.117,1.281),.052,.059);
  }
  for(const s of [-1,1]){
    g.beam(oak,[s*.11,0,0],[s*.438,0,0],.483,.483,10,.883);
    g.beam(hinge,[s*.282,0,0],[s*.419,0,0],.494,.494,10);
  }
  g.beam(oak,[-.812,0,0],[1.246,0,0],.258,.261,8);
  for(const x of [.627,.777])g.beam(hinge,[x-.016,0,0],[x+.016,0,0],.646,.646,16);
  g.beam(plank,[.618,0,0],[.791,0,0],.62,.62,16);
  for(let k=0;k<4;k++){
    const a=k*TAU/4;
    g.beam(steel,at(.783,a,.089),at(.783,a,.273),.051,.051);
  }
  g.beam(hinge,[-.818,0,0],[-.714,0,0],.322,.326,8);
  g.box(brass,-.826,0,0,.016,.184,.061);
}

function housing(g,r,rank){
  // Masonry around the hill spring, canted cap tiles and the feed launder.
  g.box(stone,cx,1.369,-2.339,1.267,4.197,1.052);
  for(let j=0;j<9;j++){
    const y=.199+j*.39;
    for(let i=0;i<2;i++){
      g.box(tint(limestone,.676+.418*r()),cx-.292+i*.611,y,-1.816,.588,.378,.111);
      for(const s of [-1,1]){
        g.box(tint(stone,.856+.357*r()),cx+.616*s,y,-2.652+i*.522+(j%2)*.08,.122,.381,.504);
      }
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x1=cx+s*(.766-i*.239),x2=x1-s*.29,y=3.675+i*.132;
      g.face(tint(slate,1+.129*i),[[x1,y,-2.984],[x1,y,-1.703],[x2,y+.154,-1.703],[x2,y+.154,-2.984]]);
      g.box(hinge,x1,y-.018,-2.361,.041,.049,1.249);
    }
    const x=cx+.611*s;
    g.beam(oak,[x,3.194,-1.877],[x,3.71,-1.877],.113);
    g.beam(bark,[x,3.625,-1.766],[cx,4.021,-1.766],.134);
    g.face(plank,[[cx,4.028,-1.783],[cx,3.726,-1.783],[x,3.647,-1.783]]);
    g.face(plank,[[cx,4.028,-2.869],[cx,3.594,-2.869],[x,3.591,-2.869]]);
    g.box(bark,x,3.492,-2.349,.134,.391,1.148);
    g.box(oak,cx+s*.322,3.131,-.837,.078,.236,2.183);
    g.box(hinge,cx+s*.312,3.145,.086,.114,.251,.085);
    g.beam(oak,[cx+s*.312,1.681,-1.841],[cx+s*.312,3.104,-.711],.133);
    g.box(hinge,cx+s*.314,3.296,-1.493,.084,.592,.09);
    g.box(bark,cx+s*.423,3.129,-1.707,.153,.712,.139);
    for(const z of [-1.45,-.198])g.beam(hinge,[cx+s*.308,3.052,z],[cx+s*.346,3.263,z+.14],.048);
  }
  g.box(bark,cx,3.729,-1.818,1.357,.149,.132);
  g.beam(copper,[cx-.72,2.272,-2.354],[cx-.655,2.272,-2.354],.651,.651,12);
  g.beam(hinge,[cx-.726,2.272,-2.354],[cx-.707,2.272,-2.354],.538,.538,12);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    g.beam(brass,[cx-.735,2.272,-2.354],[cx-.735,2.272+.219*Math.cos(a),-2.354+.219*Math.sin(a)],.058,.043,5,.24);
  }
  g.oval(brass,cx-.739,2.272,-2.354,.052,.079,.077,7,4);
  g.box(hinge,cx,3.251,-1.733,.721,.472,.095);
  g.box(oak,cx,3.004,-.831,.706,.136,2.11);
  g.box(copper,cx,3.049,.166,.713,.064,.157);
  // Overflow returns to the tailrace without turning the wheel.
  g.beam(hinge,[cx-.315,1.218,-1.848],[cx-.315,1.184,-1.613],.289,.292,8);
  g.beam(copper,[cx-.315,1.191,-1.641],[cx-.315,1.184,-1.59],.324,.324,8);
  g.beam(0x1e3136,[cx-.315,1.187,-1.621],[cx-.315,1.183,-1.581],.216,.216,8);
  if(rank>=2){
    g.beam(oak,[cx-.535,3.557,-1.51],[cx+.525,3.557,-1.51],.097,.102,8);
    for(const s of [-1,1]) {
      g.beam(hinge,[cx+s*.2,3.077,-1.51],[cx+s*.2,3.595,-1.51],.041,.041,5);
      g.beam(brass,[cx-.571,3.557,-1.51],[cx-.571,3.557+s*.176,-1.47],.043,.041,6);
    }
    g.box(copper,cx,3.536,-1.702,1.272,.121,.084);
  }
  // Low stone revetment and outboard shaft bearing.
  g.box(stone,cx,-.172,-.121,1.475,.487,3.468);
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      g.box(tint(stone,.772+r()*.541),cx+.665*s,.051,-1.61+i*.491,.192,.412+.057*r(),.484);
    }
    g.beam(bark,[cx-.593,.109,cz+.841*s],[cx-.611,1.421,cz+.061*s],.138,.161);
  }
  g.box(oak,cx-.606,1.316,cz,.261,.177,.803);
  g.box(oak,cx-.609,.652,cz,.252,1.427,.281);
  g.box(hinge,cx-.594,1.479,cz,.211,.36,.41);
  for(let i=0;i<3;i++)g.box(steel,cx-.755,1.306,cz+.253*(i-1),.059,.069,.063);
  if(rank>1){
    for(const z of [-.627,.533])g.box(copper,cx-.668,.255,z,.211,.099,.151);
    g.box(brass,cx-.715,.832,cz,.059,.116,.298);
  }
}

function quern(g,part,rank){
  const x=-2.829,z=2.261;
  g.box(stone,x,-.139,z,1.817,.534,1.364);
  for(const s of [-1,1]){
    for(const side of [-1,1])g.box(oak,x+side*.77,.614,z+s*.46,.103,1.225,.106);
    g.box(oak,x,.827,z+.468*s,1.726,.153,.129);
    g.box(bark,x+.772*s,1.081,z,.135,.142,1.058);
    g.beam(plank,[x+.608*s,.226,z+.471],[x+.147*s,.808,z+.471],.11,.09);
    g.beam(plank,[x+s*.773,1.111,z+.16],[x+s*.313,1.728,z+.16],.086);
  }
  g.loft(limestone,[[.744,.56,.56,x,z],[.959,.56,.56,x,z],[.976,.546,.546,x,z]],14);
  const runner=new Joinery('mill');
  // A quarter-turn belt takes power from the horizontal waterwheel shaft to
  // the vertical spindle. Belt speed is the same at both pitch diameters.
  const half=.31/stepUp,height=.447;
  runner.beam(hinge,[0,-.856,0],[0,.217,0],.095,.094,8);
  runner.beam(oak,[0,height-.991-.077,0],[0,height-.991+.077,0],2*half,2*half,10);
  for(const s of [-1,1]){
    const dy=.279*s,dz=.137*s;
    const u=[cx+.704,cy+dy,cz+dz],v=[x+half*s,height,z];
    const q=(p,a,b)=>[p[0]+a,p[1]+b,p[2]];
    // Two panels meet partway along the twist. Avoid a diagonal crease.
    const mid=[u[0]*.5+v[0]*.5,u[1]*.5+v[1]*.5,u[2]*.5+v[2]*.5];
    const a=q(mid,-.029,.032*s),b=q(mid,.029,-.032*s);
    g.face(bark,[q(u,-.052,0),q(u,.052,0),b,a]);
    g.face(bark,[a,b,q(v,0,-.052*s),q(v,0,.052*s)]);
  }
  runner.loft(stone,[[0,.55,.55],[.166,.56,.56],[.19,.538,.538],[.191,.112,.112],[.123,.095,.095]],14,null,false);
  for(let k=0;k<14;k++){
    const a=TAU*k/14;
    runner.place(0,0,0,a,()=>{
      runner.beam(tint(slate,.89),[.019,.193,.099],[.113,.193,.495],.016,.009);
      if(k%2===0)runner.box(k===0?royal:limestone,0,.095,.546,.131,.118,.024);
    });
  }
  const wheel=part('runner',runner);
  wheel.position.set(x,.991,z);
  g.loft(oak,[[1.283,.109,.109,x,z],[1.646,.476,.41,x,z],[1.659,.439,.375,x,z],[1.364,.132,.105,x,z]],4,null,false,Math.PI*.25);
  g.box(bark,x,1.643,z,.712,.075,.608);
  if(rank>=2){
    g.box(hinge,x,1.471,z,.471,.053,.414);
    g.box(brass,x,1.489,z+.223,.098,.139,.041);
    g.loft(canvas,[[1.676,.315,.253,x,z],[1.736,.189,.114,x,z],[1.755,.048,.034,x,z]],8);
  }
  if(rank>=3){
    // Sloping shelter with a bright split end grain over the feed hopper.
    for(const s of [-1,1]){
      g.box(bark,x+s*.766,1.632,z-.47,.136,1.619,.128);
      g.beam(oak,[x+.777*s,2.361,z-.512],[x+.777*s,2.079,z+.652],.129);
      g.beam(bark,[x+.772*s,1.467,z-.459],[x+.772*s,2.116,z+.426],.093);
    }
    for(let j=0;j<4;j++){
      const y=2.411-j*.079,q=z-.638+.307*j;
      g.face(tint(slate,1+.163*(j%2)),[[x-.927,y,q],[x+.927,y,q],[x+.927,y-.081,q+.363],[x-.927,y-.081,q+.363]]);
      g.box(oak,x,y-.095,q+.356,1.863,.064,.046);
    }
    g.box(split,x,2.079,z+.642,1.863,.072,.054);
  }
  g.beam(cord,[x+.261,1.446,z+.127],[x+.782,1.137,z+.197],.021,.022,5);
  return wheel;
}

export function waterwheel(g,o,r,part){
  const rank=o.power.rank;
  housing(g,r,rank);
  const wheel=new Joinery('mill');
  bucketWheel(wheel,r,rank);
  const rotor=part('waterwheel',wheel);
  rotor.position.set(cx,cy,cz);
  const runner=quern(g,part,rank);
  const water=millWater(part,cx,cy,cz,r);
  let age=0;
  return (dt,power,reduced)=>{
    const flow=sat(power.flow??0),load=sat(power.load??0);
    const turn=dt*flow*(1.472-.633*load);
    if(turn){
      rotor.rotation.x=(rotor.rotation.x+turn)%TAU;
      runner.rotation.y=(runner.rotation.y-turn*stepUp)%TAU;
    }
    age+=dt;
    water(age,flow,load,sat(power.spill??0),sat(power.pond??0),reduced);
  };
}
