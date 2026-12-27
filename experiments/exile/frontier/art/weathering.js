// Store the dry paint only while a body is wet, muddy or snow-covered.
// A small number of appearance steps keeps the GPU buffers untouched on
// ordinary frames. Every change starts with the dry colours, never a blend
// of the previous frame. Dyes, metalwork and skin recover exactly.
import { hallAt } from '../valley.js';
import { sat } from './forms.js';

function masks(attributes,kind){
  const {position,normal,color,sheen}=attributes;
  const coat=kind==='boar',horse=kind==='horse';
  const count=position.count;
  const water=new Uint8Array(count),snow=new Uint8Array(count);
  const mud=coat?new Uint8Array(count):null;
  for(let i=0;i<count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i),top=normal.getY(i);
    const gloss=sheen?.array[i]??0,face=gloss===5,hard=gloss>=80;
    const spot=.5+.5*Math.sin(x*43.413+y*27.565+z*18.412)*Math.cos(z*31.702-x*16.083);
    const wet=hard?.068:face?.228:gloss>=12?.396:.557;
    water[i]=Math.round(wet*(.863+.137*spot)*255);
    const exposed=coat?y>.67:horse?y>1.364:y>1.717||y>1.316&&Math.abs(x)>.128||y>.613&&z<-.169;
    if(!face&&exposed)snow[i]=Math.round(255*sat((top-.13)*1.334)*(.173+.694*spot*spot));
    if(mud){
      const line=.531+.157*spot+.124*Math.sin(z*9.831+x*6.324);
      const keep=z>.625&&y>.586?0:1;
      mud[i]=Math.round(206*sat((line-y)*6.96)*(.662+.338*spot)*keep);
    }
  }
  return {water,snow,mud,paint:color.array.slice(),polish:sheen?.array.slice()};
}

export function weathering(actor,state){
  const w=state.ground,mesh=actor.mesh;
  if(!mesh||!w&&state.wetness==null&&!actor.weather)return;
  const sky=w&&!hallAt(mesh.parent.position.x)?w.weather:'';
  const rain=sky==='storm'?.866:sky==='rain'?.614:0;
  const wet=Math.round(10*sat(state.wetness??(state.action==='swim'?1:rain)));
  const soil=actor.kind==='boar'?Math.round(6*sat(state.mud??0)):0;
  const frost=sky==='snow'&&wet<7;
  const stamp=wet+soil*16+(frost?128:0);
  if(stamp===(actor.weather?.stamp??0))return;
  const attrs=mesh.geometry.attributes;
  const {color,sheen}=attrs;
  const map=actor.weather??=masks(attrs,actor.kind);
  map.stamp=stamp;
  const {water,mud,snow,paint,polish}=map;
  if(!stamp){
    color.array.set(paint);
    if(sheen)sheen.array.set(polish);
    actor.weather=null;
  }else{
    const rgb=color.array;
    const melt=frost?(1-wet/8)/255:0,soak=wet/2550,silt=soil/(255*6);
    for(let i=0,j=0;i<color.count;i++,j+=3){
      const ice=snow[i]*melt,clay=mud?mud[i]*silt:0;
      const loss=water[i]*soak;
      const dye=(1-loss)*(1-ice)*(1-clay);
      rgb[j]=paint[j]*dye+.727*ice+.14*clay;
      rgb[j+1]=paint[j+1]*dye+.798*ice+.067*clay;
      rgb[j+2]=paint[j+2]*dye+.864*ice+.029*clay;
      if(sheen)sheen.array[i]=Math.min(255,Math.round(polish[i]+59*loss+9*ice));
    }
  }
  color.needsUpdate=true;
  if(sheen)sheen.needsUpdate=true;
}
