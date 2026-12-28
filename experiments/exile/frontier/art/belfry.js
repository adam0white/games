// Roof addition on the existing clinic. The reserve never needs a second plot.
import { Joinery } from './surfaces.js';
import { brass, cord, iron } from './cloth.js';
import { oak, bark, plank, copper, pennant, hinge } from './joinery.js';

const yoke=7.13,z=1;
function timber(g){
  for(const side of [-1,1]){
    const x=.76*side,a=z+side*.61;
    g.box(oak,x,5.58,z,.22,.2,1.75);
    g.box(bark,0,5.57,a,2.02,.16,.19);
    g.box(plank,x,7.23,z,.23,.18,1.84);
    g.box(oak,0,7.32,a,1.81,.16,.18);
    for(const end of [-1,1]){
      const b=z+end*.61;
      g.box(oak,x,5.91,b,.171,2.66,.17);
      g.beam(plank,[x,6.8,b],[x*.49,7.27,b],.13,.115);
      g.beam(bark,[x,5.59,b],[x,6.05,z+end*.13],.123,.12);
      g.box(hinge,x,5.78,b,.19,.116,.191);
      g.oval(brass,x,5.78,b+end*.105,.034,.034,.023,5,3);
    }
  }
  g.box(bark,0,yoke,z,1.91,.16,.21);
}

function canopy(g){
  for(const side of [-1,1]){
    const x=side*1.13;
    g.face(copper,[[x,7.36,z-1],[x,7.36,z+1],[0,8.08,z+1],[0,8.08,z-1]]);
    g.box(0x204b49,x,7.31,z,.082,.111,2);
    for(const end of [-1,1]){
      const b=z+end;
      g.beam(plank,[x,7.342,b],[0,8.055,b],.118,.113);
      g.beam(0x7fa892,[x,7.406,b],[0,8.117,b],.061,.066);
    }
    for(const t of [.36,.69]){
      g.box(0x28605d,x*t,8.08-.72*t,z,.067,.074,1.99);
    }
  }
  g.box(0x28605d,0,8.081,z,.127,.12,2.23);
  for(const end of [-1,1])g.oval(brass,0,8.101,z+1.1*end,.089,.12,.084,6,4);
}

function signal(g,flag){
  const x=.966,b=z+.61;
  g.beam(bark,[x,5.53,b],[x,8.79,b],.091,.074);
  g.oval(brass,x,8.79,b,.091,.108,.091,7,4);
  g.beam(cord,[x+.052,8.78,b],[x+.052,5.45,b],.021,.021,5);
  if(flag==='furled')g.box(0xbf462a,x+.091,5.98,b,.114,.57,.149);
  else pennant(g,x,flag==='high'?6.58:4.97,b,2.11,flag==='high'?0xc03a21:0xe1a442,true);
}

export function belfry(g,bell,part){
  timber(g);
  if(bell.phase===1)return;
  const shell=new Joinery('clinic');
  shell.loft(iron,[[-1.03,.47,.47,0,0,.23],[-1.1,.556,.556,0,0,.67],
    [-1.033,.56,.56],[-.9,.445,.445],[-.674,.356,.356],[-.33,.301,.301],
    [-.226,.27,.27],[-.153,.137,.137],[-.02,.1,.1]],16,null,false);
  for(const [y,r] of [[-1.069,.569],[-.398,.327],[-.306,.314]]){
    shell.loft(brass,[[y-.033,r,r],[y+.023,r-.007,r-.007]],16,null,false);
  }
  const body=part('bell',shell);
  body.position.set(0,yoke,z);
  const tongue=new Joinery('clinic');
  tongue.beam(hinge,[0,-.17,0],[0,-1.23,0],.082,.095,7);
  tongue.oval(brass,0,-1.227,0,.109,.148,.109,8,5);
  const clapper=part('clapper',tongue);
  clapper.position.copy(body.position);
  if(bell.phase===2)return;
  canopy(g);signal(g,bell.flag);
  // Both clients see the same damped swing, even joining halfway through it.
  return (_,state)=>{
    const t=state.bellTime??0,swings=bell.ringing&&!state.reduced&&t<7;
    const a=swings?.56*Math.exp(-t*.58):0;
    body.rotation.x=a*Math.sin(4.9*t);
    clapper.rotation.x=a*Math.sin(4.9*t-.52);
  };
}
