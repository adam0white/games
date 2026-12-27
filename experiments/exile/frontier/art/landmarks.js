// Distinct silhouettes mark the five old stops beside the road. Keep their
// dimensions independent of the world seed so their foundations always fit.
import { Form, TAU, tint, glow } from './forms.js';
import { brass, cord, linen } from './cloth.js';
import { oak,bark,plank,stone,limestone,shadow,hinge,copper,royal,
  crate,barrel,sack,lamp,pennant } from './joinery.js';
import { roof } from './homes.js';
import { flames } from './camp.js';
import { alidade } from './survey.js';

const moss=0x678043, snow=0xe1e5dc, bronze=0xa16c38;

function ivy(g,r,x,y,z,height) {
  const n=Math.ceil(height/.16);
  let dx=0;
  for(let k=0;k<n;k++){
    const t=k/n, s=k%2===0?1:-1, w=.073+.079*r();
    const a=x+dx, b=y-t*height;
    dx+=.104*(r()-.5);
    g.face(tint(moss,.617+.64*r()),[[a,b,z],[a+s*w,b+.038,z+.029],[a+s*w*1.36,b-.063,z+.026],
      [a+s*w*.41,b-.203,z+.082],[a,b-.092,z+.018]]);
    g.face(tint(moss,.872),[[a-.022,b,z],[a+.024,b,z],[x+dx+.031,b-.173,z+.021],[x+dx-.028,b-.173,z+.021]]);
  }
}

function pulley(g,x,y,z,r) {
  const n=10;
  g.beam(bark,[x-r*.53,y,z],[x+r*.53,y,z],r*2,r*2,n);
  g.beam(bronze,[x-r*.613,y,z],[x+r*.613,y,z],r*1.631,r*1.631,n);
  g.beam(hinge,[x-r*.741,y,z],[x+r*.741,y,z],r*.462,r*.462,7);
}

export function crane(g,o,r,part) {
  const ink=o.color??royal;
  // Counterweight and treadwheel, where the ropes come ashore.
  g.box(stone,0,-.369,0,4.378,1.153,4.281);
  for(let i=0;i<10;i++)g.box(tint(plank,.63+.32*r()),0,.247,(i-4.5)*.421,4.389,.18,.405);
  for(const x of [-1.997,1.997])for(const z of [-1.905,1.905]){
    g.beam(bark,[x,-1.321,z],[x,.861,z],.288,.297,8);
    g.beam(hinge,[x,.433,z],[x,.487,z],.306,.308,8);
    g.beam(cord,[x,.559,z],[x,.704,z],.321,.335,8);
  }
  g.beam(hinge,[-1.104,1.964,-.517],[1.804,1.964,-.517],.268,.274,9);
  for(const x of [-.852,.491]) {
    g.box(oak,x,2.633,-.435,.279,4.821,.324);
    g.beam(bark,[x,.306,-1.794],[x,2.973,-.474],.197,.274);
    g.beam(bark,[x,.306,.786],[x,2.701,-.344],.197,.274);
    g.beam(oak,[x,1.983,-1.510],[x,5.818,1.803],.226,.302);
    g.beam(hinge,[x,5.667,1.672],[x,5.867,1.841],.264,.345);
    g.beam(cord,[x,4.828,-.424],[x,5.724,1.701],.048,.056,6);
    g.beam(cord,[x,4.896,-.428],[x,.417,-1.927],.054,.053,6);
    g.beam(bark,[x,1.994,-.421],[x,1.994,.070],.429,.458);
    g.box(hinge,x,2.148,-.455,.332,.273,.381);
  }
  g.box(plank,-.185,4.811,-.424,1.966,.227,.397);
  g.beam(hinge,[-1.044,5.648,1.674],[.703,5.648,1.674],.145,.145,8);
  pennant(g,.501,4.908,-.462,1.633,ink);
  const drum=new Form();
  for(const side of [-1,1]){
    const x=side*.289;
    for(let k=0;k<20;k++) {
      const corner=i=>[x,1.369*Math.sin(TAU*i/20),1.369*Math.cos(TAU*i/20)];
      drum.beam(oak,corner(k),corner(k+1),.135,.124);
      if(side===1) {
        const a=corner(k);
        drum.beam(tint(plank,.805+.229*r()),[-.394,a[1],a[2]],[.394,a[1],a[2]],.109,.129);
      }
    }
    for(let k=0;k<5;k++) {
      const a=k*Math.PI/5;
      drum.beam(oak,[x,-1.319*Math.sin(a),-1.319*Math.cos(a)],[x,1.319*Math.sin(a),1.319*Math.cos(a)],.134,.152);
    }
  }
  drum.beam(cord,[-.459,0,0],[.460,0,0],.428,.444,10);
  drum.beam(hinge,[-.553,0,0],[.563,0,0],.317,.317,9);
  const flywheel=part('treadwheel',drum);
  flywheel.position.set(1.263,1.964,-.517);
  pulley(g,-.184,5.651,1.674,.253);
  g.beam(cord,[.047,1.964,-.572],[-.189,5.831,1.541],.057,.061,6);
  for(const z of [1.487,1.874])g.beam(cord,[-.186,5.671,z],[-.186,2.801,z],.049,.051,6);
  pulley(g,-.186,2.811,1.686,.207);
  const load=new Form();
  crate(load,0,-1.491,0,1.059);
  for(const s of [-1,1])for(const t of [-1,1]){
    load.beam(cord,[0,-.021,0],[s*.481,-.465,t*.484],.048,.048,6);
    load.beam(cord,[s*.481,-.465,t*.484],[s*.493,-1.514,t*.493],.051,.051,6);
  }
  const cargo=part('sling',load);
  cargo.position.set(-.186,2.714,1.686);
  barrel(g,-1.394,.348,-1.307,.922);
  sack(g,-1.298,.341,-.543,.912);
  lamp(g,-.976,3.756,.133,1.121);
  return time=>{
    cargo.rotation.x=.021*Math.sin(time*2.218);
    cargo.rotation.z=.027*Math.sin(time*1.677);
    flywheel.rotation.x=.247+.011*Math.sin(time*2.218);
  };
}

export function spring(g,o,r,part) {
  const c=0x908877;
  g.box(tint(c,.77),0,-.392,0,3.715,1.518,2.323);
  g.box(c,0,.903,-.678,3.223,1.699,.716);
  g.box(limestone,0,1.748,-.687,3.362,.249,.962);
  // The old king's high-water scale runs up the taller, unbroken stele.
  for(const s of [-1,1]){
    const h=s===1?4.266:3.098;
    g.box(tint(c,.891),s*1.463,h/2,-.706,.544,h,.678);
    g.box(limestone,s*1.463,h-.094,-.706,.707,.261,.872);
    g.beam(stone,[s*1.463,h,-.706],[s*1.463,h+.346,-.706],.642,.776,0,.195);
    g.box(tint(c,.626),s*1.463,h*.506,-.355,.324,h*.779,.034);
    for(let k=0;k<(s===1?14:9);k++)g.box(k===7?brass:limestone,s*1.494,.608+.217*k,-.321,k%3?.143:.291,.034,.016);
    g.box(c,s*1.517,.612,.432,.283,.713,1.428);
    g.box(limestone,s*1.521,.914,.432,.337,.122,1.449);
  }
  g.box(tint(c,.769),0,.601,1.039,3.132,.643,.257);
  g.box(limestone,0,.903,1.037,3.382,.147,.329);
  g.box(0x4a8b87,0,.872,.283,2.933,.023,1.288);
  // Relieved arch around a weathered bronze spout.
  const n=11, arch=(i,r,z)=>[r*Math.cos(i*Math.PI/n),1.741+r*Math.sin(i*Math.PI/n),z];
  for(let i=0;i<n;i++){
    const outer=i===5?1.582:1.339;
    const v=i===5?-.017:-.131;
    g.face(tint(limestone,.782+.278*r()),[arch(i,1.03,v),arch(i,outer,v),arch(i+1,outer,v),arch(i+1,1.03,v)]);
    g.face(c,[arch(i,outer,v),arch(i,outer,-.944),arch(i+1,outer,-.944),arch(i+1,outer,v)]);
    g.face(0x675f54,[[0,1.741,-.257],arch(i,1.045,-.257),arch(i+1,1.045,-.257)]);
  }
  g.oval(copper,0,1.767,-.102,.643,.669,.364,11,7);
  for(const s of [-1,1]){
    g.beam(0x3d655c,[s*.109,1.979,.133],[s*.516,2.352,.092],.184,.229,6,.423);
    g.beam(0x3d655c,[s*.516,2.352,.092],[s*.651,2.526,-.088],.121,.132,6,.077);
    g.beam(bronze,[s*.047,1.903,.234],[s*.471,2.071,.124],.146,.145,7,.659);
    g.oval(shadow,s*.231,1.85,.218,.096,.058,.048,7,4);
    g.oval(brass,s*.221,1.856,.253,.048,.041,.030,6,4);
  }
  g.beam(copper,[0,1.529,.068],[0,1.529,.423],.299,.291,10);
  g.beam(bronze,[0,1.529,.369],[0,1.529,.449],.339,.339,10);
  g.beam(shadow,[0,1.529,.449],[0,1.529,.466],.221,.221,10);
  for(let k=0;k<6;k++)ivy(g,r,-1.44+.172*k,2.089+.536*k/6,-.134,.237+r()*.67);
  const stream=new Form();
  for(let k=0;k<7;k++){
    const v=t=>[0,1.48-.621*t*t,.449+.324*t];
    stream.beam(k%2===0?0x8acecc:0x9cd4ca,v(k/7),v((k+1)/7),.134-.009*k,.107,7,.93);
  }
  const foam=new Form();
  for(let k=0;k<13;k++)foam.oval(0xc5e7da,(r()-.5)*.42,r()*.061,(r()-.5)*.211,.043,.049,.047,5,3);
  const water=part('water',stream,glow), splash=part('foam',foam,glow);
  water.castShadow=splash.castShadow=false;
  splash.position.set(0,.875,.744);
  return time=>{
    splash.position.y=.881+.026*Math.cos(time*13.97);
    splash.rotation.y=Math.sin(time*5.083)*.171;
  };
}

// Eastwatch lost its east face to the flood. The bronze mirror on the
// gallery still points to Greyspine. Its second mounting fork is empty.
export function ruins(g,o,r) {
  const n=17;
  const top=[1.041,2.421,2.887,1.872,3.091,4.722,5.374,6.256,7.511,7.964,6.809,4.938,4.125,3.819,2.578,1.973,1.071];
  const at=(k,radius,y)=>[radius*Math.sin(k*TAU/n),y,radius*Math.cos(k*TAU/n)];
  for(let i=0;i<n;i++) {
    const h=top[i];
    const count=Math.round(h/.571);
    for(let k=0;k<count;k++){
      const v=k!==0?k*h/count:-.964,u=(k+1)*h/count;
      const radius=2.012+.07*r()+(k<2?.159:0);
      const shift=k&&!((i+k)%3)?-.033:0;
      const color=tint(k===0?stone:limestone,.656+r()*.442);
      g.face(color,[at(i,radius,v),at(i+1,radius,v),at(i+1,radius,u+shift),at(i,radius,u)]);
      g.face(tint(color,.724),[at(i,1.566,v),at(i+1,1.566,v),at(i+1,1.566,u),at(i,1.566,u)]);
      g.face(tint(color,.875),[at(i,radius,v),at(i,1.566,v),at(i,1.566,u),at(i,radius,u)]);
      g.face(tint(color,.765),[at(i+1,radius,v),at(i+1,1.566,v),at(i+1,1.566,u),at(i+1,radius,u+shift)]);
      g.face(tint(color,1.092),[at(i,radius,u),at(i+1,radius,u+shift),at(i+1,1.566,u),at(i,1.566,u)]);
      if(k===count-1 && i%2)g.oval(stone,...at(i+.438,1.782,h+.079),.326,.266,.328,6,4,r());
    }
    if(i%3===1)g.place(0,0,0,(i+.5)*TAU/n,()=>ivy(g,r,0,h,2.096,Math.min(h-.28,1.91)));
  }
  // The exposed stair piers follow the surviving crescent of the tower.
  for(let k=0;k<12;k++) {
    const a=2.261+k*.294;
    g.place(0,0,0,a,()=>g.box(tint(stone,.863+r()*.381),0,.275+k*.301,1.04,.631,.252,.941));
  }
  g.box(bark,0,4.713,-.814,3.206,.229,.872);
  for(const s of [-1,1]) {
    g.beam(oak,[s*1.328,3.672,-1.062],[s*.721,4.792,-.544],.181,.157);
    g.box(0x577067,s*.887,5.396,-.544,.121,1.333,.125);
    g.oval(bronze,s*.887,6.043,-.544,.115,.114,.121,7,4);
  }
  g.place(0,5.994,-.57,-.573,()=>{
    g.beam(0x477c73,[0,0,-.098],[0,0,.031],1.819,1.819,14);
    g.beam(bronze,[0,0,.022],[0,0,.078],1.746,1.746,14);
    g.beam(0xb4a16d,[0,0,.079],[0,0,.100],1.509,1.509,14);
    g.oval(0xdcc58e,0,0,.074,.385,.383,.151,10,6);
    g.face(0x665237,[[-.526,.547,.12],[-.182,.325,.12],[-.311,.298,.12],[-.013,.103,.17],[-.333,.335,.12]]);
    g.beam(bronze,[-1.119,0,0],[1.119,0,0],.102,.113,7);
  });
  for(let k=0;k<13;k++)g.oval(tint(stone,.63+.519*r()),(r()-.5)*3.652,.074+r()*.435,1.248+.612*r(),
    .277+.217*r(),.252+.216*r(),.249+.231*r(),5,4,r());
  g.beam(oak,[-1.331,.863,1.181],[1.687,.315,1.544],.191,.211);
}

export function beacon(g,o,r,part) {
  alidade(g);
  const n=7;
  for(let i=0;i<n;i++) {
    const a=TAU*i/n;
    const x=1.173*Math.cos(a), z=1.185*Math.sin(a);
    g.oval(tint(stone,.657+.393*r()),x,.130,z,.614,.506,.591,6,4,r());
    g.oval(snow,x,.392,z,.575,.286,.517,7,4,r());
  }
  for(const s of [-1,1])for (const f of [-1,1]) {
    g.beam(bark,[s*1.004,-.736,f*1.093],[s*.513,4.491,f*.536],.327,.263,8,.703);
    g.beam(bronze,[s*.657,2.824,f*.704],[s*.633,3.034,f*.681],.312,.313,8);
    g.beam(oak,[s*.773,1.462,f*.834],[s*.096,3.628,f*.636],.147,.143);
    g.beam(hinge,[s*.686,4.293,f*.686],[s*.957,5.751,f*.952],.107,.118,7,.531);
  }
  for(const y of [3.501,4.122]) {
    g.box(bark,0,y,0,1.646,.184,1.639);
    g.box(snow,0,y+.128,0,1.708,.111,1.661);
  }
  g.beam(hinge,[0,2.861,0],[0,3.661,0],.136,.135,7);
  g.loft(bronze,[[1.798,.543,.543],[1.871,.546,.546],[1.966,.426,.426],[2.696,.269,.269],[2.899,.147,.147]],11);
  g.oval(hinge,0,1.738,0,.119,.183,.133,7,4);
  g.beam(cord,[0,1.696,0],[.09,.487,.428],.033,.034,6);
  g.loft(hinge,[[4.201,.703,.703],[4.571,1.147,1.147],[4.902,1.197,1.197]],12);
  g.loft(bronze,[[4.846,1.235,1.235],[4.974,1.245,1.245]],12,null,false);
  for(let i=0;i<12;i++) {
    const a=TAU*i/12,x=Math.sin(a),z=Math.cos(a);
    g.beam(hinge,[1.111*x,4.482,1.111*z],[1.263*x,5.318,1.263*z],.076,.091,6);
    g.beam(bark,[.421*x,4.931,.421*z],[.74*z,5.114,.74*x],.125,.116,6);
  }
  for(let i=0;i<6;i++)g.beam(oak,[.866,1.011+i*.416,-.567],[.866,1.011+i*.416,.565],.088,.093);
  if(o.lit===false)return;
  return flames(r,(name,shape,mat)=>{
    const flare=part(name,shape,mat);
    flare.position.y=4.733;
    flare.scale.set(1.86,1.42,1.86);
    return flare;
  });
}

function carving(g) {
  const fur=0xc85830, soot=0x452b24;
  g.oval(fur,0,.056,.092,.264,.352,.234,8,6);
  g.oval(linen,0,.122,.237,.164,.234,.113,8,5);
  g.oval(fur,0,.431,.133,.354,.259,.235,8,5);
  for(const s of [-1,1]){
    g.beam(fur,[s*.221,.541,.128],[s*.317,.963,.087],.228,.206,5,.087);
    g.face(soot,[[s*.161,.643,.226],[s*.301,.897,.113],[s*.292,.600,.223]]);
    g.face(linen,[[s*.417,.479,.193],[s*.177,.249,.326],[0,.255,.504],[s*.082,.384,.379]]);
    g.oval(soot,s*.166,.487,.337,.056,.041,.051,6,4);
    g.oval(brass,s*.151,.498,.371,.017,.016,.018,5,3);
  }
  g.oval(soot,0,.302,.488,.069,.061,.048,7,4);
  g.beam(fur,[-.151,-.124,.126],[-.578,-.044,.115],.174,.226,7,1.27);
  g.beam(fur,[-.564,-.054,.106],[-.822,.277,.139],.244,.283,7,.898);
  g.beam(linen,[-.821,.251,.136],[-.633,.574,.089],.216,.269,7,.016);
}

export function fox(g,o,r) {
  // Votive from the old relay company, deliberately off-centre. A courier's
  // second satchel and seal remain behind the bench.
  g.box(tint(stone,.864),0,-.19,0,4.005,.677,2.499);
  for(const s of [-1,1])for(const t of [-1,1]) {
    g.box(tint(limestone,.839),s*1.677,.504,t*.957,.483,.804,.493);
    g.box(oak,s*1.677,1.467,t*.957,.234,1.739,.259);
    g.beam(oak,[s*1.677,1.503,t*.957],[s*1.096,2.221,t*.957],.154,.122);
  }
  g.box(bark,0,2.209,.959,3.794,.181,.249);
  g.box(bark,0,2.209,-.959,3.794,.181,.249);
  g.box(oak,-.162,.689,-.41,2.817,.16,.633);
  for(const s of [-1,1])g.box(bark,s*1.147,.382,-.416,.121,.604,.483);
  g.box(tint(oak,.67),0,.921,-.933,3.251,1.384,.143);
  for(let i=-3;i<=3;i++)g.box(plank,i*.448,1.227,-.905,.389,2.086,.128);
  roof(g,4.019,2.403,2.271,2.892,0x4c6353,r);
  g.place(0,2.562,.908,0,()=>carving(g));
  g.box(oak,1.287,2.664,.197,.147,1.971,.131);
  for(const s of [-1,1]) {
    g.box(tint(0xb6572d,s===1?1:.77),1.211,3.212+s*.107,.222,.83,.183,.109);
    g.face(0xb6572d,[[1.211+s*.408,3.212+s*.107-.094,.283],[1.211+s*.607,3.212+s*.107,.283],
      [1.211+s*.408,3.212+s*.107+.094,.283]]);
  }
  g.box(0x6e3a28,-.767,.973,-.163,.507,.417,.156);
  g.box(0x98593a,-.767,1.071,-.069,.526,.198,.062);
  g.oval(brass,-.767,.989,-.039,.037,.047,.039,7,4);
  lamp(g,1.432,2.112,1.101,.949);
  for(let k=0;k<5;k++)ivy(g,r,-1.778+.172*k,2.437,1.273,.266+.573*r());
}
