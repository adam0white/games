import { TAU } from './forms.js';
import { brass, iron, linen, steel } from './cloth.js';
import { copper, hinge, oak, plank, shadow } from './joinery.js';

// A counterweight makes the three stations playable by one hand. Bell,
// wheel and reed are the names on the keeper's chart and the visible parts.
export function chime(g,number) {
  if(number===1){
    g.loft(0xc4914b,[[-.581,.352,.352],[-.513,.348,.348],[-.467,.305,.305],
      [-.352,.261,.261],[-.116,.206,.206],[-.062,.143,.143],[-.048,.08,.08]],13,null,false);
    g.loft(brass,[[-.537,.351,.351],[-.511,.354,.354]],13,null,false);
    g.loft(hinge,[[-.574,.336,.336],[-.526,.31,.31]],13);
    g.beam(iron,[0,-.459,0],[0,-.619,0],.06,.061,6);
    g.oval(brass,0,-.631,0,.065,.087,.065,7,4);
    g.oval(brass,0,-.035,0,.086,.07,.086,7,4);
  }else if(number===2) {
    const point=(i,r,z)=>[r*Math.sin(i*TAU/16),r*Math.cos(i*TAU/16),z];
    for(let i=0;i<16;i++){
      g.face(i%2?oak:plank,[point(i,.376,.061),point(i,.311,.061),point(i+1,.311,.061),point(i+1,.376,.061)]);
      g.face(brass,[point(i,.376,.061),point(i+1,.376,.061),point(i+1,.376,-.061),point(i,.376,-.061)]);
      if(i%2===0)g.beam(brass,[0,0,0],point(i,.445,0),.046,.042,6);
    }
    g.beam(hinge,[0,0,-.122],[0,0,.127],.196,.196,8);
    g.oval(copper,0,0,.142,.077,.085,.035,7,4);
  }else {
    for(let i=-2;i<3;i++){
      const x=i*.138,y=.524+(i+2)*.087;
      g.beam(brass,[x,.049,0],[x,y,0],.092,.096,8);
      g.beam(hinge,[x,y-.04,0],[x,y+.011,0],.096,.099,8);
      g.beam(steel,[x,.207,0],[x,.224,0],.097,.102,8);
      g.box(shadow,x,y-.165,.047,.047,.086,.012);
    }
    g.box(copper,0,.049,0,.775,.136,.181);
    g.box(oak,0,.382,-.061,.794,.061,.083);
  }
}

export function socket(g,number) {
  if(number===1){
    for(const s of [-1,1])g.beam(copper,[s*.315,1.143,-.103],[s*.394,2.574,-.069],.069,.072,6);
    g.box(oak,0,2.538,-.069,.982,.135,.145);
    g.beam(hinge,[0,2.632,-.07],[0,2.443,-.07],.046,.047,6);
  }else {
    g.box(copper,0,1.848,-.192,.114,.981,.121);
    if(number===2)g.beam(iron,[0,2.207,-.211],[0,2.207,-.02],.126,.127,8);
  }
}

export function record(g,site) {
  g.oval(0xd7a156,0,0,0,.367,.367,.064,19,4);
  g.oval(0x264f52,0,0,.031,.324,.324,.037,19,4);
  if(site==='mine'){
    g.box(0xac672f,0,0,.076,.492,.218,.024);
    for(let k=0;k<7;k++){
      const x=(k-3)*.061;
      g.beam(k===6?0xd49954:linen,[x-.019,-.073,.093],[x+.016,.076,.093],.011,.011);
    }
    return;
  }
  // Keepers' seal, a heron with a bent leg.
  const at=(u,v)=>[u*.256,v*.256,.077];
  const face=points=>g.face(linen,points.map(p=>at(...p)));
  face([[-.691,.163],[-.194,.368],[.257,.273],[.48,.079],[.164,-.117],[-.316,-.067]]);
  face([[-.369,.223],[-.917,.085],[-.117,.032]]);
  face([[.16,.136],[.489,.217],[.224,.785],[.08,.769],[.248,.412]]);
  face([[.082,.719],[.158,.886],[.399,.904],[.457,.767],[.198,.635]]);
  face([[.39,.879],[.99,.734],[.395,.731]]);
  for(const path of [[[.053,.052],[.121,-.844],[.326,-.89]],[[-.076,.017],[-.382,-.349],[-.034,-.597]]]){
    for(let j=1;j<path.length;j++)g.beam(linen,at(...path[j-1]),at(...path[j]),.016,.016);
  }
  g.oval(0x244b45,.08,.211,.079,.016,.016,.004,6,3);
}

export function brazier(g,lit,x,y,z) {
  g.place(x,y,z,0,()=>{
    for(let i=0;i<3;i++) {
      const a=i*TAU/3,u=Math.cos(a),v=Math.sin(a);
      g.beam(hinge,[u*.203,-.146,v*.203],[u*.126,.461,v*.126],.047,.053,6);
    }
    g.loft(0x614d40,[[.271,.093,.093],[.377,.159,.159],[.511,.246,.246],[.563,.252,.252]],9);
    g.loft(brass,[[.451,.218,.218],[.482,.234,.234]],9,null,false);
    for(let i=0;i<8;i++){
      const a=i*TAU/8,u=Math.cos(a),v=Math.sin(a);
      g.beam(hinge,[u*.225,.512,v*.225],[u*.243,.685,v*.243],.024,.032);
    }
  });
  lit.place(x,y,z,0,()=>{
    lit.oval(0xe56223,0,.561,0,.233,.103,.219,8,4);
    for(let i=0;i<5;i++){
      const a=i*TAU/5;
      lit.beam(i%2?0xffc451:0xff7b29,[.121*Math.cos(a),.574,.122*Math.sin(a)],
        [.094*Math.cos(a)+.052,.876+.126*Math.cos(i*8),.09*Math.sin(a)],.167,.171,6,.034);
    }
  });
}
