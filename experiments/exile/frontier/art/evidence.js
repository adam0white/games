// The choice at Greywood is visible on each traveller's version of the bank.
// Keep the axle or drying rack on the same footprint as the old wagon.
import { tint } from './forms.js';
import { brass, cord, dark, iron, leather, steel } from './cloth.js';
import { badge } from './gear.js';
import { oak, bark, plank, limestone, shadow, royal, canvas, sack } from './joinery.js';

export function sealedCase(g,x,y,z,yaw=0,scale=1) {
  g.place(x,y,z,yaw,()=>{
    g.box(0x45251e,0,.222,0,.823,.442,.364);
    g.box(leather,0,.383,0,.854,.169,.383);
    g.box(dark,0,.303,.199,.854,.029,.026);
    for(const s of [-1,1]){
      g.box(brass,.343*s,.228,0,.038,.462,.395);
      g.box(0xbb8040,.342*s,.046,0,.123,.079,.397);
      g.box(0xe2b555,.344*s,.426,0,.126,.071,.398);
      g.beam(cord,[0,.202,.205],[.412*s,.437,.206],.023,.022,6);
      g.beam(cord,[0,.202,.205],[.414*s,.017,.203],.021,.022,6);
      g.face(royal,[[.034*s,.196,.217],[.073*s,.214,.222],[.139*s,.044,.219],[.047*s,.059,.222]]);
    }
    g.beam(0x892423,[0,.233,.191],[0,.233,.241],.237,.243,13);
    g.beam(0xce3220,[0,.233,.235],[0,.233,.255],.197,.205,13);
    badge(g,0xffca93,(u,v)=>[u*.079,.252+v*.072,.257]);
    for(const dy of [.181,.201])for(let i=-3;i<3;i++){
      const at=k=>[k*.018,dy+.006*Math.cos(k*2.06),.257];
      g.beam(0xf9a56e,at(i),at(i+1),.006,.005);
    }
    g.beam(leather,[-.124,.494,0],[.124,.494,0],.051,.052,6);
    for(const s of [-1,1])g.box(brass,s*.123,.479,0,.073,.068,.104);
  },scale,scale,scale);
}

export function wetCap(g,x,y,z) {
  g.place(x,y,z,.17,()=>{
    g.loft(0x69332a,[[.003,.201,.179],[.043,.211,.190],[.119,.161,.149,-.021,-.031],
      [.134,.079,.081,-.087,-.042]],11,(p,i,k,u,v)=>{
      p[1]+=.025*Math.sin(k*3.7)*v;p[3]*=k%2?.9:.71;
    });
    g.loft(0x9d4f3b,[[.023,.214,.188],[.048,.215,.194]],11,null,false);
    g.oval(0xc48b58,-.164,.124,-.023,.039,.024,.027,6,4);
    g.face(0x784531,[[.155,.037,.053],[-.155,.037,.053],[-.141,.026,.233],[.097,.006,.282],[.168,.037,.199]]);
  });
}

export function salvage(g,grain,r) {
  for(const s of [-1,1]){
    for(const z of [-1.373,1.196])g.beam(bark,[.707*s,-.163,z],[.593*s,.812,z],.183,.174);
    g.box(oak,.568*s,.563,0,.189,.186,3.21);
  }
  for(let i=0;i<12;i++)g.box(tint(plank,.82+.36*r()),0,.708,(i-5.5)*.269,1.638,.128,.251);
  g.box(0x817660,-.064,.786,.237,1.476,.019,2.613);
  g.face(0x77644f,[[-.802,.786,-1.047],[-.802,.786,1.523],[-.854,.276,1.368],[-.936,.355,-.952]]);
  if(grain){
    for(const s of [-1,1])for(const z of [-.955,-.281])sack(g,s*.366,.809,z,.92,0xb9915d);
    for(let i=0;i<28;i++){
      const x=(r()-.5)*1.149,z=.157+r()*1.311;
      g.beam(tint(0xc39741,.82+.44*r()),[x,.812,z],[x+.081*r(),.841,z+.153],.049,.031,5);
    }
    g.oval(0xe9ba5c,-.013,.815,.813,.508,.094,.583,11,4);
  }else{
    sealedCase(g,.09,.815,.911,-.114,1.14);
    for(let k=0;k<3;k++)g.beam(tint(canvas,.77+.102*k),[-.599,.888+.05*k,-.036-k*.43],[.49,.908,-.061-k*.43],.242,.235,8);
  }
  wetCap(g,-.619,.799,1.334);
  g.beam(hingeColor,[.853,.254,-1.798],[.811,.046,1.118],.093,.111,7);
}

const hingeColor=0x514339;
function tally(g,x,y,z,n) {
  g.box(0xbb8b4b,x,y,z,.317,.113,.023);
  for(let k=0;k<n;k++){
    const a=x+(k-(n-1)*.5)*.037;
    g.beam(shadow,[a-.007,y-.032,z+.015],[a+.011,y+.034,z+.015],.008);
  }
  for(const s of [-1,1])g.oval(brass,x+.129*s,y,z+.022,.013,.013,.009,6,3);
}

// Six tangible witnesses from the old relay route. The cuts on each fitting
// correspond to the order of the strips in story/trail.js.
export function evidence(g,site) {
  switch(site) {
    case 'woods': {
      g.loft(bark,[[-.145,.271,.256,-1.457,1.931],[.142,.241,.219,-1.46,1.935],[.882,.186,.191,-1.47,1.945]],10,
        (q,i,k)=>{q[3]*=k%2?.821:1.12;});
      g.loft(plank,[[.88,.181,.186,-1.47,1.945],[.896,.185,.189,-1.47,1.945]],10);
      g.beam(0x96522c,[-1.47,.702,2.068],[-1.451,.718,2.251],.037,.042,7);
      g.beam(0xd37337,[-1.45,.718,2.223],[-1.449,.719,2.262],.097,.108,8);
      tally(g,-1.459,.578,2.154,1);
      break;
    }
    case 'falls': {
      const x=.973,z=1.329;
      g.loft(0x928c81,[[-.176,.493,.399,x,z],[.148,.449,.407,x,z],[.219,.379,.351,x,z]],8);
      g.loft(limestone,[[.207,.381,.354,x,z],[.236,.379,.357,x,z]],8);
      g.loft(steel,[[.235,.133,.133,x,z],[.269,.131,.131,x,z],[.269,.078,.078,x,z],[.234,.079,.079,x,z]],14,null,false);
      tally(g,x,.117,z+.386,2);
      break;
    }
    case 'summit': {
      g.box(brass,.836,1.301,1.075,.316,.451,.056);
      g.box(0x71533a,.836,1.29,1.104,.246,.361,.018);
      tally(g,.836,1.288,1.127,3);
      for(const y of [1.163,1.422])g.oval(brass,.838,y,1.117,.028,.031,.017,6,3);
      break;
    }
    case 'ruins': {
      g.place(-.733,.785,1.387,.073,()=>{
        g.box(hingeColor,.084,.007,0,.675,.168,.055);
        g.beam(iron,[-.165,-.114,.061],[-.165,.168,.061],.106,.094,8);
        g.box(iron,-.289,.012,.086,.197,.182,.067);
        tally(g,.14,.009,.043,4);
      });
      break;
    }
    case 'hollow': {
      const arc=a=>[-1.095+.471*Math.cos(a),.592+.471*Math.sin(a),.371];
      for(let i=0;i<10;i++){
        const a=-1.902+.431*i;
        g.beam(i%2?oak:plank,arc(a),arc(a+.431),.099,.108);
        if(i%2)g.beam(bark,[-1.091,.585,.371],arc(a),.054,.054,5);
      }
      g.beam(iron,[-1.093,.59,.242],[-1.093,.59,.486],.161,.163,8);
      tally(g,-1.094,.588,.487,5);
      break;
    }
    case 'harbour': {
      g.place(1.135,.583,1.656,-.06,()=>{
        g.box(0x6a4830,0,0,0,1.154,.338,.234);
        g.box(0x42756b,0,.115,.118,1.162,.118,.037);
        for(const x of [-.425,.425])g.oval(0xcb8755,x,.012,.138,.092,.093,.048,8,4);
        tally(g,0,-.014,.128,6);
      });
      break;
    }
  }
}
