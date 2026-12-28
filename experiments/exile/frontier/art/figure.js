// The shoulder socket, chest and waist widths, arm, calf and neck radii,
// boot last, and the distance between the ankles at rest. Keep them with
// the resident. A new generation gets its own build.
const figures={
  mara:[.195,.986,.918,1.071,.928,.912,.872,.883,.278],
  ivo:[.221,1.026,.943,1.018,1.012,.945,.981,.957,.326],
  nell:[.178,.941,.819,1.097,.789,.836,.823,.821,.227],
  tam:[.236,1.077,1.108,1.033,1.071,1.032,1.066,.987,.359],
  sefa:[.174,.932,.835,1.035,.792,.843,.794,.822,.216],
  varric:[.218,1.056,.917,.943,.954,.915,.923,.951,.288],
  oda:[.186,.911,1.014,1.116,.799,.861,.924,.893,.293],
  ren:[.192,.904,.85,.928,.819,.868,.902,.902,.262]
};

export function figure(p){
  const female=p.female,heavy=p.role==='captain'||p.role==='smith';
  const volume=p.build-(heavy?1.16:female?.94:1);
  const known=p.role!=='hero'&&Object.hasOwn(figures,p.identity);
  const [shoulder,chest,waist,hip,arm,calf,neck,boot,stance]=known?figures[p.identity]:[
    (heavy?.226:female?.182:.206)+volume*.122,heavy?1.032:female?.962:.991,
    (heavy?.989:female?.83:.915)+volume*.37,(female?1.095:.976)+volume*.23,
    (heavy?1.039:female?.804:.917)+volume*.39,(heavy?.993:female?.84:.889)+volume*.43,
    heavy?1.051:female?.803:.905,female?.842:.922,(female?.258:.296)+volume*.42
  ];
  return {shoulder,chest,waist,hip,arm,calf,neck,boot,stance};
}

function smooth(t){
  return t<=0?0:t>=1?1:t*t*(3-2*t);
}
const mix=(a,b,t)=>a+(b-a)*t;

// Move the socket itself in the rig. The sleeve continues to share the
// shoulder seam with the chest. Keep the grasp and weapon pivot fixed.
export function armShape(g,p,start,s){
  const {arm}=p.figure,plate=p.armor==='plate';
  const v=g.xyz;
  for(let i=start;i<v.length;i+=3){
    const y=v[i+1],x=v[i]*s-.252,z=v[i+2];
    const palm=smooth((.925-y)/.126),upper=smooth((y-1.28)/.174);
    const muscle=smooth(1-Math.abs(y-1.047)/.119);
    const radius=(arm+(.041*muscle-.047)*(.92-.41*upper))*(plate?1.041:1);
    const size=mix(radius,.913+.064*palm,palm);
    v[i]=s*(.252+x*size-.005*upper);
    v[i+1]-=upper*(.008+.011*smooth((.02+x)/.096));
    v[i+2]=.009+(z-.009)*size;
  }
}

export function legShape(g,p,start,s){
  const {calf,boot}=p.figure;
  const v=g.xyz;
  for(let i=start;i<v.length;i+=3){
    const y=v[i+1],x=v[i]*s-.106,z=v[i+2];
    const last=smooth((.153-y)/.086),ankle=smooth(1-Math.abs(y-.163)/.132);
    const knee=smooth(1-Math.abs(y-.486)/.101);
    const size=mix(calf-.076*ankle-.026*knee,boot,last);
    const toe=last*smooth((z-.055)/.136);
    v[i]=s*(.106+x*(size-.132*toe)-.008*toe);
    v[i+1]+=.009*toe*toe*smooth(y/.03);
    v[i+2]=z*mix(size,1,last)-.006*ankle;
  }
}

export function torsoShape(g,p,start){
  const {chest,waist,hip,neck}=p.figure,v=g.xyz;
  for(let i=start;i<v.length;i+=3){
    const x=v[i],y=v[i+1],z=v[i+2];
    const flare=smooth((.987-y)/.168),bust=smooth((y-1.052)/.275);
    const collar=smooth((y-1.433)/.067);
    const throat=collar*smooth((.116-Math.abs(x))/.041)*smooth((.107-Math.abs(z))/.028);
    const width=mix(mix(waist,hip,flare),chest,bust);
    const volume=mix(mix(.664+.294*waist,.914+.083*hip,flare),.783+.225*chest,bust);
    v[i]=x*mix(width,neck,throat);
    v[i+2]=z*mix(volume,neck,throat);
  }
}
