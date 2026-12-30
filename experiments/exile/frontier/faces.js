// A face travels with the character. A seat is assigned only after
// joining and must never decide which face that player ends up wearing.
export const shapes=['Natural','Oval','Square','Heart','Long','Round'];
export const eyeShades=[
  ['Umber',0x48301c],['Amber',0x855524],['Hazel',0x636028],
  ['Green',0x406b51],['Blue',0x39698a],['Grey',0x6c7981]
];
export const traits={
  pattern:['Likeness',Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')+' / 12')],
  browCut:['Brows',['Natural','Full','Level','Arched','Fine']],
  eyeCut:['Lids',['Natural','Hooded','Upturned','Rounded','Downturned']],
  noseCut:['Nose',['Natural','Straight','Upturned','Broad','Convex']],
  lipCut:['Mouth',['Natural','Wide','Full','Fine','Bow']],
  jawCut:['Jaw',['Natural','Square','Tapered','Soft','Cleft']],
  detailMark:['Marks',['Natural','Clear','Freckles','Beauty spot','Brow cut','Cheek scar']],
  eyeShade:['Eyes',eyeShades.map(([name])=>name)]
};
export const featureKeys=Object.keys(traits);

export function featuresOf(source){
  const values={};
  for(const key of featureKeys){
    const n=source[key];
    values[key]=Number.isSafeInteger(n)&&n>=0&&n<traits[key][1].length?n:0;
  }
  return values;
}

export function travellerModel(p){
  const traits=featuresOf(p.look),generation=p.story.generation;
  // Keep the fittings, markings and face shape across a succession.
  // Change the underlying proportions of the next adult.
  const seed='p'+(1+traits.pattern)+(generation>1?'/generation/'+generation:'');
  const {alias,...look}=p.look;
  return {frame:0,scarfDye:null,...look,...traits,seed,seat:p.id,age:p.story.age,role:'hero',generation};
}
