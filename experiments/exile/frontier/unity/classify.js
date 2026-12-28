// The renderer transports linear colours and the original texture data.
// Keep world-coordinate uniforms in Exile coordinates. The shader converts
// its Unity world position back to that frame before sampling a chart.
export const Kind=Object.freeze({
  actor:0,paint:1,unlit:2,ground:3,peaks:4,workshop:5,woods:6,pasture:7,
  canopy:8,flowers:9,sky:10,river:11,sea:12,cutaway:13,sprites:14,
  lamps:15,splash:16,beacon:17,billboard:18
});
const materials=new WeakMap();
const byKey=new Map([
  ['Alder ground 1',Kind.ground],['Alder · mountain mist',Kind.peaks],
  ['Alder · workshops',Kind.workshop],['Alder · woods 2',Kind.woods],
  ['Alder · pasture 2',Kind.pasture],['seasonal canopy',Kind.canopy],
  ['flower stems',Kind.flowers],['exile-cutaway-v1',Kind.cutaway]
]);
function describe(object,material){
  const key=material.customProgramCacheKey?.()??'';
  if(key.startsWith('exile-finish-'))return {kind:Kind.actor};
  const code=byKey.get(key);
  if(code!==undefined){
    // The authored Lambert materials bind live uniform handles in this
    // hook. Resolve them once, without creating a WebGL context.
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    material.onBeforeCompile(shader);
    return {kind:code,u:shader.uniforms};
  }
  const u=material.uniforms;
  if(u){
    if(u.cloud&&u.sunDir)return {kind:Kind.sky,u};
    if(u.shore&&u.wave)return {kind:Kind.river,u};
    if(u.ripple&&u.depthMap)return {kind:Kind.sea,u};
    if(u.pixels)return {kind:Kind.sprites,u};
    if(u.scale&&u.clock)return {kind:Kind.lamps,u};
    if(u.clock)return {kind:Kind.splash,u};
    if(u.power)return {kind:Kind.beacon,u};
  }
  if(object.isSprite||material.isSpriteMaterial)return {kind:Kind.billboard};
  return {kind:material.isMeshBasicMaterial?Kind.unlit:Kind.paint};
}
function vector(values,index,v){
  if(!v)return;
  values[index]=v.x??v.r;
  values[index+1]=v.y??v.g;
  values[index+2]=v.z??v.b??0;
  values[index+3]=v.w??0;
}

// info is zeroed and reused by the bridge. Only read scalar values here.
// A texture can be shared by many materials and replaces its data in place.
export function classify(object,material,info){
  let meta=materials.get(material);
  if(!meta){meta=describe(object,material);materials.set(material,meta);}
  const {kind,u}=meta;
  info.kind=kind;
  const v=info.values,t=info.textures;
  switch(kind){
    case Kind.actor:return;
    case Kind.paint:
    case Kind.unlit:
    case Kind.billboard:
      t[0]=material.map??null;
      v[0]=material.map?1:0;
      v[1]=material.fog?1:0;
      v[2]=material.alphaTest??0;
      v[3]=material.vertexColors?1:0;
      break;
    case Kind.ground:
      t[0]=u.earth.value;t[1]=u.relief.value;t[2]=u.cloudCover.value;
      v[0]=u.breadth.value;v[1]=u.shoulder.value;v[2]=u.level.value;
      vector(v,4,u.climate.value);vector(v,8,u.glancing.value);
      vector(v,12,u.wetSky.value);vector(v,16,u.cloudMap.value);
      break;
    case Kind.peaks:
      t[0]=u.flakes.value;v[0]=u.iceLevel.value;break;
    case Kind.workshop:
      t[0]=material.map;vector(v,0,u.air.value);break;
    case Kind.woods:
    case Kind.pasture:
      t[0]=u.brushPen.value;
      v[0]=u.clock.value;v[1]=u.gust.value;v[2]=u.shed?.value??0;v[3]=u.rime.value;
      vector(v,4,u.walker.value);vector(v,8,u.pluck.value);vector(v,12,u.sightline?.value);
      break;
    case Kind.canopy:
    case Kind.flowers:
      t[0]=u.fleck?.value??null;
      v[0]=u.stirTime.value;v[1]=u.stirGust.value;vector(v,12,u.sightline?.value);
      break;
    case Kind.sky:
      t[0]=u.cloud.value;v[0]=u.time.value;v[1]=u.day.value;v[2]=u.storm.value;
      vector(v,4,u.zenith.value);vector(v,8,u.horizon.value);
      vector(v,12,u.sunDir.value);vector(v,16,u.moonDir.value);vector(v,20,u.tint.value);
      break;
    case Kind.river:
      t[0]=u.shore.value;t[1]=u.wave.value;
      v[0]=u.age.value;v[1]=u.level.value;v[2]=u.power.value;v[3]=u.rain.value;
      vector(v,4,u.horizon.value);v[7]=u.motion.value;
      vector(v,8,u.zenith.value);v[11]=u.fogDensity.value;
      vector(v,12,u.lightDir.value);v[15]=u.deck.value;
      vector(v,16,u.glint.value);v[19]=u.traces.value;
      vector(v,20,u.tint.value);vector(v,24,u.piers.value);
      for(let i=0;i<u.traces.value;i++)vector(v,28+4*i,u.craft.value[i]);
      break;
    case Kind.sea:
      t[0]=u.depthMap.value;t[1]=u.ripple.value;
      v[0]=u.age.value;v[1]=u.level.value;v[2]=u.power.value;v[3]=u.storm.value;
      vector(v,4,u.horizon.value);v[7]=u.amplitude.value;
      vector(v,8,u.wind.value);v[11]=u.density.value;
      vector(v,12,u.sunDir.value);vector(v,16,u.sunTint.value);v[19]=u.ships.value;
      for(let i=0;i<u.ships.value;i++)vector(v,28+4*i,u.hulls.value[i]);
      break;
    case Kind.cutaway:
      t[0]=material.map;vector(v,0,u.uTarget.value);
      // Window light and wall paint use the same cutaway plane.
      v[3]=material.isMeshBasicMaterial?1:0;break;
    case Kind.sprites:v[0]=u.pixels.value;break;
    case Kind.lamps:v[0]=u.clock.value;v[1]=u.scale.value;break;
    case Kind.splash:v[0]=u.clock.value;break;
    case Kind.beacon:v[0]=u.power.value;break;
  }
}
