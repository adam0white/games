// A resident always appears with the face and clothes from the current
// generation. Cache small paintings, never the mesh, rig or household.
import { paintedPortrait } from './ink-portrait.js';
import { localCast } from './residents.js';
import { esc } from './icons.js';

export function miniature(id){
  return '<canvas width="320" height="320" data-person="'+esc(id)+'" aria-hidden="true"></canvas>';
}

const cache=new Map();
let refresh=0;
export function paintPeople(host,w,p){
  if(refresh)cancelAnimationFrame(refresh);
  const portraits=host.querySelectorAll('canvas[data-person]');
  if(!portraits.length)return;
  const cast=localCast(p.story,w);
  const pending=new Map();
  function show(canvas,image){
    const ctx=canvas.getContext('2d');
    if(ctx){ctx.drawImage(image,0,0);canvas.classList.add('painted');}
  }
  for(const canvas of portraits){
    const person=cast.find(q=>q.id===canvas.dataset.person);
    if(!person)continue;
    const key=JSON.stringify(person);
    const image=cache.get(key);
    if(image){show(canvas,image);continue;}
    if(!pending.has(key))pending.set(key,{person,targets:[]});
    pending.get(key).targets.push(canvas);
  }
  // Yield between uncached faces. A panel may have closed or changed
  // generations while an earlier page was still drawing.
  function next(){
    const key=pending.keys().next().value;
    if(!key)return;
    const {person,targets}=pending.get(key);
    pending.delete(key);
    if(targets[0].isConnected){
      const image=document.createElement('canvas');
      image.width=image.height=320;
      const painter=paintedPortrait(image.width);
      try{
        painter.draw(image.getContext('2d'),{...person,seed:person.seed??person.id},0,'bust',160,160,320);
      }finally{painter.dispose();}
      for(const canvas of targets)show(canvas,image);
      if(cache.size>=12)cache.delete(cache.keys().next().value);
      cache.set(key,image);
    }
    if(pending.size)refresh=requestAnimationFrame(next);
  }
  if(pending.size)refresh=requestAnimationFrame(next);
}
