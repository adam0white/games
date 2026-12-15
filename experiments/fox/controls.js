// The same hand moves by discrete steps and by continuous drag. A tap
// changes the position once. A held direction repeats on the game clock,
// independently of OS key repeat and the display frame rate.
import {arrow} from '../kit/keys.js';
const clamp = v => Math.min(1,Math.max(0,v));
export function directions(move) {
  const held=new Map();
  return {
    down(key,fine=false){
      const dir=arrow({key});
      if(!dir || held.has(key))return;
      held.set(key,{dir,fine,t:0});
      move(dir,fine,1);
    },
    tick(){
      for(const item of held.values()){
        const t=++item.t;
        if(t>=12 && !(t%3))move(item.dir,item.fine,Math.min(3,1+(t-12)/18));
      }
    },
    up(key){held.delete(key);},
    clear(){held.clear();}
  };
}
// Only choices with distinct places snap. For Street the middle stop
// starts the run. On the last night Down selects the split.
export function places(n,g) {
  if(n===6 && g.phase==='place')return [
    {x:g.lamps[1]/1000,y:.63},{x:.5,y:.867},{x:g.lamps[2]/1000,y:.63}
  ];
  if(n===8 && g.phase!=='ready')return [{x:.25,y:.78},{x:.75,y:.78}];
  if(n===9 && g.phase==='turn')return [
    ...[1,2,3,4].map(i=>({x:i*.2,y:.54})),{x:.5,y:.725}
  ];
}
export function nudge(n,g,p,held,dir,fine,speed) {
  const [dx,dy]=dir, stops=places(n,g);
  if(stops && (!held || n===8)){
    const i=stops.reduce((a,v,k)=>Math.hypot(v.x-p.x,v.y-p.y)<Math.hypot(stops[a].x-p.x,stops[a].y-p.y)?k:a,0);
    const next=n===9 && dy?dy>0?4:Math.min(3,i):i+(dx||dy);
    return stops[Math.max(0,Math.min(stops.length-1,next))];
  }
  // A Call is thrown on release. A second step in the same direction
  // makes it long. The canvas aspect ratio must not change its strength.
  if(n===5){
    const d=(fine?.045:.09)*speed;
    const x=dx?Math.max(-.18,Math.min(.18,p.x-.5+d*dx)):0;
    const y=dy?Math.max(-.18,Math.min(.18,p.y-.72+d*dy)):0;
    return {x:.5+x,y:.72+y};
  }
  const step=([0,.012,.019,.017,.018,0,.025,.024,.025,.012][n])*speed*(fine?.25:1);
  return {x:clamp(p.x+dx*step),y:clamp(p.y+dy*step)};
}
