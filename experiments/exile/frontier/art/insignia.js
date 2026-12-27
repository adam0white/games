// Dyes, enamel and a maker's punch derive from a piece's existing serial.
// Passing an item to someone else preserves the decoration. Tallies on the
// rim belong to the wearer and record each household succession separately.
import { hash, mix, tint } from './forms.js';

const enamels=[0x296f75,0x943b33,0x526630,0x254568,0x845069,0xb47426,0x374d57,0x985524];
const threads=[0xe1cb83,0xf0b588,0xd0ca8c,0xa3d5d8,0xebcbd2,0xf4de96,0xe1e6c7,0xefd7be];
export function maker(id){
  if(!id)return null;
  const n=hash('maker '+id),i=(n>>>9)%enamels.length;
  const dye=enamels[i];
  return {n,dye,bright:threads[i],cord:mix(dye,0x30191a,.47),device:(n>>>20)%3,step:2+(n>>>16)%4};
}
export const selected=(m,i)=>!!(m.n&(1<<((i+4)%29)));
export function punch(g,m,at,lining=m.bright){
  // Thin, convex facets sit above the binding. Use the same local map for
  // a curved scabbard, a pleated hem and a domed shield.
  switch(m.device){
    case 0:
      for(const s of [-1,1]){
        g.face(lining,[at(0,-.81),at(s*.98,.33),at(s*.58,.47),at(0,-.24)]);
        g.face(m.dye,[at(0,-.14),at(s*.51,.57),at(0,.9)]);
      }
      break;
    case 1:
      for(const s of [-1,1]){
        g.face(lining,[at(s*.11,-.92),at(s*.71,-.31),at(s*.9,.71),at(s*.32,.18)]);
        g.face(m.dye,[at(s*.16,-.21),at(s*.28,.57),at(0,.96),at(0,.16)]);
      }
      break;
    default:
      for(const s of [-1,1]){
        g.face(lining,[at(0,1),at(s*.31,.24),at(s,.02),at(0,-.17)]);
        g.face(tint(lining,.79),[at(0,-.17),at(s,.02),at(s*.29,-.32),at(0,-.93)]);
      }
  }
}
