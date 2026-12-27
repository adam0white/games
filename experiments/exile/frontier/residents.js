// Both the compass and 3D actors ask for names and appearances every frame.
// The cast changes on succession, testimony and disposition of the crown.
import { settlement } from './story/treaty.js';
import { cast } from './story/index.js';
let last,faces;
export function localCast(s,w){
  const stamp=[s.seed,s.generation,s.endings.crown,!!s.decisions.testimony,w?.day,w?.treaty?.start,w?.treaty?.outcome].join('|');
  if(last!==stamp){
    faces=w?cast(s).concat(settlement(w).speakers):cast(s);last=stamp;
  }
  return faces;
}
