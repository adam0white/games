// A fictional character belongs to one valley. Never read or write the
// cross-game profile, which can contain the player's actual name.
import { rudeName } from '../../kit/names.js';
import { mulberry32 } from '../../kit/seed.js';
import { shapes, traits } from './faces.js';

export const TRAVELLERS=['Rowan','Merryn','Corin','Laurel','Kestrel','Arden','Robin','Ash','Linden','Marin','Finch','Kit'];
export const CLOTH=['#33536b','#9c4131','#4e6a54','#a9732e','#65537e','#76513c'];
export const STYLES=['crop','braid','curls','long','bun','shaved'];
export const FRAMES=['Regular','Slender','Broad'];
export const SCARVES=['#ecd8ac','#ab4234','#33767a','#db973a','#5b446e','#373138'];
export const nameLimit=14;
export function travellerName(value){
  if(typeof value!=='string'||value.length>64||/[\p{C}\p{Default_Ignorable_Code_Point}]/u.test(value))return '';
  const name=value.normalize('NFKC').trim().replace(/ +/g,' ');
  // Reserve digits for the seat suffix. Check accents as well as case
  // boundaries and punctuation with the kit's shared board filter.
  if(name.length>nameLimit||!/^\p{L}[\p{L}\p{M}]*(?:[ '\u2019-]\p{L}[\p{L}\p{M}]*)*$/u.test(name))return '';
  const plain=name.normalize('NFD').replace(/\p{M}/gu,'');
  return rudeName(name)||rudeName(plain)||rudeName(plain.replace(/[ '\u2019-]/g,''))?'':name;
}

// Draw once for a new fitting. Only the resolved choices enter the world,
// so loading, replaying and changing a map seed never roll another face.
export function randomTraveller(seed,previous){
  const random=mulberry32(seed);
  const index=n=>Math.floor(random()*n);
  const pick=items=>items[index(items.length)];
  const sex=pick(['male','female']);
  const look={name:index(TRAVELLERS.length),sex,face:index(shapes.length),
    frame:index(FRAMES.length),skin:index(6),hair:index(7),style:pick(STYLES),
    beard:sex==='male'&&random()<.35,color:pick(CLOTH),scarfDye:pick(SCARVES)};
  for(const [k,[,values]] of Object.entries(traits))look[k]=index(values.length);
  if(previous){
    if(look.name===previous.name)look.name=(look.name+1)%TRAVELLERS.length;
    if(look.pattern===previous.pattern)look.pattern=(look.pattern+1)%traits.pattern[1].length;
    if(previous.alias)look.alias=previous.alias;
  }
  return look;
}
