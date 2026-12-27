// Shared by the chart and the water shader. One sample per square metre
// at cell centres, stored in centimetres. Physics uses the continuous field.
import { TIDE_X, coastGround } from '../tidewater.js';

const surveys=new WeakMap();
export const SOUNDINGS=512;
export function soundings(map,seed){
  if(surveys.has(map))return surveys.get(map);
  const h=SOUNDINGS/2,data=new Int16Array(SOUNDINGS*SOUNDINGS).fill(-560);
  for(const i of map.islands){
    const a=i.x-TIDE_X+h,b=i.z+h;
    for(let v=b-65;v<=b+65;v++)for(let u=a-65;u<=a+65;u++){
      const dx=u+.5-a,dz=v+.5-b;
      data[u+SOUNDINGS*v]=Math.round(100*coastGround(i,dx*i.c-dz*i.s,dx*i.s+dz*i.c,seed));
    }
  }
  surveys.set(map,data);
  return data;
}
