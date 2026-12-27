// The contents of each loading bay belong to its trade. Cargo and the
// narrow handrails occupy the same footprint as the chart's obstacles.
import { PIER_HEIGHT } from '../tidewater.js';
import { TAU, tint } from './forms.js';
import { brass, cord, linen } from './cloth.js';
import { oak,bark,plank,split,hinge,royal,river,canvas,crate,barrel,sack } from './joinery.js';

function basket(g,pears){
  const r=pears?.405:.39,y=pears?.539:.643;
  g.loft(0x765334,[[0,.291,.291],[y,r,r]],11);
  g.detail(()=>{
    for(let k=0;k<=11;k++){
      const h=k*(y/11),width=.314+(r-.292)*k/11;
      g.loft(k%2?0xa67742:0xb98b58,[[h,width,width,0,0,.816],[h+.038,width,width]],13,null,false);
    }
    for(let k=0;k<13;k++){
      const u=Math.sin(k*TAU/13),v=Math.cos(k*TAU/13);
      g.beam(oak,[.304*u,0,.304*v],[r*1.081*u,y+.027,r*1.081*v],.033,.036);
    }
  });
  if(pears){
    for(let k=0;k<14;k++){
      const r=k<10?.289:.118,a=k*TAU/(k<10?10:4);
      const u=r*Math.cos(a),v=r*Math.sin(a),h=y+(k<10?.055:.149)+.023*Math.sin(a*4);
      g.loft(k%3?0xcea33c:0xa9ab40,[[h-.086,.037,.04,u,v],[h,.096,.09,u,v],[h+.126,.044,.028,u+.008,v]],6);
      g.detail(()=>g.beam(bark,[u+.008,h+.114,v],[u-.021,h+.157,v+.009],.016));
    }
    return;
  }
  g.loft(0x463f32,[[y,.381,.381],[y+.13,.098,.098]],11);
  g.detail(()=>{
    for(let k=0;k<14;k++){
      const a=k*TAU/14,u=Math.sin(a),v=Math.cos(a);
      g.beam(cord,[u*r,y+.04,v*r],[u*.087,y+.132,v*.087],.023);
    }
  });
}

function coil(g){
  const cross=k=>{
    const a=k*TAU/12,r=.127+.0028*k;
    return [r*Math.sin(a),.038+.00113*k,r*Math.cos(a)];
  };
  g.loft(0xa07746,[[.002,.362,.362],[.088,.391,.391],[.126,.116,.116]],12);
  for(let k=0;k<9;k++){
    const t=k/8,r=.112+t*.28,h=.139-.071*t;
    g.loft(tint(cord,k%2?.807:1.032),[[h,r,r],[h+.012,r+.025,r+.025]],12,null,false);
  }
  g.beam(0x644931,[.289,.073,-.279],[.378,.051,-.427],.045,.041,5);
  g.beam(cord,[.372,.056,-.416],[.243,.043,-.593],.044,.043,5);
  g.detail(()=>{
    for(let k=0;k<33;k++){
      const a=cross(k),b=cross(k+1);
      a[1]+=.108;b[1]+=.108;
      g.beam(cord,a,b,.041,.043,5);
    }
  });
}

function furled(g,dye){
  for(let i=0;i<3;i++){
    const y=i===2?.454:.174,x=i===2?.023:i?.171:-.17;
    g.beam(i===2?canvas:linen,[x,y,-.341],[x,y,.369],.349,.347,10);
    for(const z of [-.208,.209]){
      g.beam(dye,[x,y,z],[x,y,z+.063],.356,.364,10);
      g.beam(cord,[x,y,z+.021],[x,y,z+.043],.367,.368,10);
    }
  }
}

function net(g){
  g.box(oak,0,.08,0,.81,.156,.726);
  for(let k=0;k<4;k++){
    const y=.211+.119*k,w=.419-.032*k;
    g.loft(k%2?0x39585b:0x587169,[[y-.094,w,w],[y+.054,w*.961,w*.922]],8);
  }
  g.detail(()=>{
    for(let j=-2;j<=2;j++){
      const x=.113*j;
      for(const s of [-1,1]){
        g.beam(0x92815b,[x,.151,.407*s],[x+.077,.639,.31*s],.027);
        g.beam(0x92815b,[x+.077,.642,.31*s],[x-.034,.646,0],.026);
        g.oval(j%2?royal:0xce884f,x,.651,.263*s,.058,.064,.071,6,4);
      }
    }
  });
}

export function landingGoods(g,i,map,dye){
  const h=PIER_HEIGHT;
  for(const p of map.posts)if(p.site===i.id&&Number.isFinite(p.u)){
    g.place(p.u,h,p.v,p.u<0?.081:-.062,()=>{
      switch(p.kind){
        case 'cask':barrel(g,0,0,0,.944);break;
        case 'net':net(g);break;
        case 'crate':crate(g,0,0,0,.814);break;
        case 'sack':case 'salt':
          sack(g,0,0,0,1.061,p.kind==='salt'?0xe1d5ae:canvas,false,p.kind==='salt'?royal:river);break;
        case 'pears':case 'pot':basket(g,p.kind==='pears');break;
        case 'sail':furled(g,dye);break;
      }
    });
  }
  // Spare line outboard of the usable landing pads. No rope crosses the gangway.
  g.detail(()=>{
    for(const s of [-1,1]){
      g.place(s*3.304,h,8.457,s*.368,()=>coil(g));
      for(let j=0;j<2;j++){
        const z=j?9.273:6.628;
        g.box(hinge,s*2.846,h+.049,z,.317,.094,.372);
        g.box(hinge,s*2.846,h+.156,z,.107,.218,.164);
        g.box(brass,s*2.846,h+.252,z,.112,.084,.512);
      }
    }
  });
}

export function bellrope(g,i,map){
  let last;
  function span(x,y,z){
    if(last){
      const at=q=>[x+(last[0]-x)*q,y+(last[1]-y)*q-.144*Math.sin(q*Math.PI),z+(last[2]-z)*q];
      for(let k=0;k<5;k++)g.beam(cord,at(k/5),at((k+1)/5),.036,.037,5);
    }
    last=[x,y,z];
  }
  for(const p of map.posts)if(p.kind==='bellrope'){
    const x=p.x-i.x,z=p.z-i.z,y=p.y;
    g.beam(oak,[x,y-.391,z],[x,y+1.331,z],.19,.179,7,.891);
    g.beam(linen,[x,y+.86,z],[x,y+1.058,z],.198,.201,7);
    g.beam(royal,[x,y+1.038,z],[x,y+1.131,z],.201,.203,7);
    g.oval(hinge,x,y+1.311,z,.129,.113,.129,8,4);
    if(!last){
      const a=x+.461*i.s,b=z+.461*i.c;
      g.beam(cord,[x,y+1.389,z],[a,y+.616,b],.043,.043,6);
      g.beam(brass,[a-.194*i.c,y+.606,b+.194*i.s],[a+.194*i.c,y+.606,b-.194*i.s],.079,.083,7);
      g.beam(royal,[a,y+.686,b],[a+.152*i.c,y+.819,b-.152*i.s],.118,.026);
    }
    span(x,y+1.387,z);
  }
  span(i.signal.x-i.x,i.h+2.239,i.signal.z-i.z);
}

// The two closed sides of the salt house face the pans. Keep the racks
// against the stone footing, away from the approach to the ledger.
export function dryingRack(g,w,d){
  for(const s of [-1,1]){
    g.place(2.567*s,0,d*.5+.09,0,()=>{
      g.box(bark,0,.332,0,2.192,.661,.674);
      g.box(plank,0,.712,0,2.346,.151,.857);
      for(let k=-1;k<=1;k++)sack(g,k*.688,.763,.041,k?.906:1.139,linen,false,royal);
      for(const side of [-1,1]){
        g.box(oak,side*1.087,1.331,.357,.084,2.647,.08);
        g.beam(oak,[side*1.087,1.989,.359],[side*1.087,2.673,-.106],.083);
      }
      for(let k=0;k<7;k++){
        const x=(k-3)*.341;
        g.face(k%2?0xe2bd87:0xe7d39d,[[x-.169,2.83,-.177],[x+.173,2.83,-.177],
          [x+.173,2.571,.748],[x-.169,2.571,.748]]);
        g.face(k%2?royal:canvas,[[x-.169,2.572,.749],[x+.173,2.572,.749],
          [x+.173,2.423,.776],[x,2.353,.77],[x-.169,2.423,.776]]);
      }
      g.detail(()=>{
        for(let k=-3;k<=3;k++)g.box(split,k*.303,.369,.367,.266,.614,.087);
      });
    });
  }
}
