// Both local room checks navigate the public map. Each jump in this plan
// becomes movement input. The Worker still owns contact and speed.
import { PLACES, blocked, distance } from '../../experiments/exile/frontier/valley.js';

export function pathToQuay(w,here){
  const quay=PLACES.harbour;
  const queue=[{x:here.x,z:here.z,rank:0}],visited=new Set();
  for(let budget=7000;queue.length&&budget--;){
    queue.sort((a,b)=>b.rank-a.rank);
    const p=queue.pop();
    if(distance(p,quay)<4.5){
      const path=[];
      for(let s=p;s.parent;s=s.parent)path.push(s);
      return path.reverse();
    }
    for(let i=0;i<8;i++){
      const dx=Math.round(Math.sin(i*Math.PI/4)),dz=Math.round(Math.cos(i*Math.PI/4));
      const q={x:p.x+dx,z:p.z+dz,parent:p},key=Math.round(q.x)+'/'+Math.round(q.z);
      if(visited.has(key)||blocked(w,q.x,q.z,.91)||blocked(w,p.x+dx*.5,p.z+dz*.5,.82))continue;
      visited.add(key);q.rank=distance(q,quay);queue.push(q);
    }
  }
  throw Error('No clear route to Long Quay');
}
