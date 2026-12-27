// Keep the tall baskets off the path of the horses. The circle is still
// measured from the middle of the square, the same place used by aidTrial.
import { PLACES, floorAt } from './valley.js';

const offsets={hill:[-3.25,1.5],mine:[-3.5,-.75],summit:[1.5,3.25],
  falls:[.75,-3.5],fort:[.75,-3.5],mill:[2.5,-2.5],camp:[-.25,3.5]};
export const basketHeight=2.61;
export function signalPlace(w,id){
  const b=PLACES[id],[dx,dz]=offsets[id];
  const x=b.x+dx,z=b.z+dz;
  return {x,z,y:floorAt(w,x,z)};
}
