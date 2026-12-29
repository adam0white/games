// Staked corners mark work in progress. Only fitted parts survive a stop.
// Keep the gap between the broken bridge decks clear until both jobs land.
import { sizes } from './sizes.js';
import { oak, bark, plank, split, stone, limestone, hinge, pennant, crate, sack } from './joinery.js';

const brass=0xe4a743;
export function scaffold(g,kind,{frame,rank}){
  const [width,depth]=sizes[kind],edge=rank?.14:-.15,u=width/2+edge,v=depth/2+edge;
  if(kind==='bridge'){
    for(const x of [-3.4,3.4])for(const z of [-1.55,1.55]){
      g.box(oak,x,-.2,z,.22,3.2,.22);
      g.box(brass,x,1.27,z,.26,.2,.26);
      if(frame.stone)g.box(limestone,x,-.89,z,.83,2,.83);
      if(frame.wood)g.beam(plank,[x,.74,z],[x*1.6,-.08,z],.18,.14);
    }
    return;
  }
  if(kind==='boat'){
    g.box(oak,0,.06,0,.21,.19,5.3);
    for(const side of [-1,1]){
      for(let j=-2;j<=2;j++)g.beam(plank,[0,0,j],[side*(.98-.13*j*j),.57,j],.13,.1);
      if(frame.wood)g.box(split,side*.72,.48,0,.138,.15,3.46);
      if(frame.rope)g.beam(brass,[0,.74,side*2.37],[.88,.77,side*.7],.07,.07);
    }
    return;
  }
  const field=kind==='field',height=field?.88:kind==='levee'?1.36:rank?3.35:frame.wood?2.97:1.52;
  for(const side of [-1,1]){
    const x=u*side,z=v*side;
    for(const end of [-1,1]){
      const a=v*end;
      g.box(oak,x,height*.5-.19,a,.16,height+.38,.16);
      g.box(brass,x,height-.14,a,.194,.17,.194);
      if(frame.stone)g.box(stone,x,.09,a,.42,.69,.42);
    }
    if(!rank&&frame.stone){
      for(let i=-3;i<=3;i++)g.box(i%2?stone:limestone,u*i/3.5,.085,z,u/3.5-.02,.55,.31);
    }
    if(rank||frame.wood||frame.rope){
      g.box(plank,x,height-.34,0,.14,.13,v*2+.2);
      if(!rank||field)g.box(plank,0,height-.34,z,u*2+.21,.12,.14);
      if(!field)g.beam(split,[x,.11,-v],[x,height-.37,v],.1,.115);
    }else{
      g.beam(split,[x,.77,-v],[x,.77,v],.046,.046);
      g.beam(split,[-u,.77,z],[u,.77,z],.046,.046);
    }
  }
  if(!rank){
    if(frame.herb||frame.grain)sack(g,.44,0,.15,.95);
    if(frame.iron)crate(g,-.58,0,-.35,.92);
    if(frame.wood&&!field&&kind!=='levee')for(const z of [-v,v]){
      for(const side of [-1,1])g.beam(oak,[side*u,height-.27,z],[0,height+1.18,z],.16,.15);
    }
  }
  pennant(g,-u,height-.1,v,1.48,brass,false);
}

// Portable trestle under the mallet, in the builder's local frame.
export function trestle(g,{material}){
  for(const x of [-.48,.48])for(const z of [-1,1]){
    g.beam(oak,[x,-.15,.91+z*.29],[x,.72,.91+z*.077],.084,.078);
  }
  g.box(bark,0,.68,.91,1.35,.12,.42);
  g.box(plank,0,.76,.91,1.46,.058,.45);
  if(material==='grain'||material==='herb')sack(g,0,.79,.91,.53);
  else if(material==='wood'||material==='rope')g.box(split,0,.857,.91,1.62,.135,.21);
  else g.box(material==='stone'?limestone:hinge,0,.89,.91,.62,.2,.31);
}
