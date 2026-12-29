import { travelPace } from './mechanics.js';
import { roadTime } from './workdays.js';

// The host quotes a duration. In a live party the departure keeps moving.
export const passageTime=(w,ticks)=>roadTime(w,w.tick+ticks);

// Use the same unassisted pace as the mover. The estimate excludes sprinting,
// turns, loading, fighting and swimming. Climb and weather can add time.
export const duration=(seconds)=>{
  const s=Math.max(1,Math.ceil(seconds));
  if(s<60)return s+'s';
  return Math.floor(s/60)+'m'+(s%60?' '+s%60+'s':'');
};
export function travelTime(p,meters,riding=false){
  return duration(meters/travelPace(p,riding));
}
export function routeTime(p,meters){
  return Math.ceil(meters)+' m · ~'+travelTime(p,meters)+' walk · ~'+travelTime(p,meters,true)+' ride';
}
