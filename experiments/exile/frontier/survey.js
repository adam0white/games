// All parties use one set of survey marks. Each traveller can complete the
// ascent and keep a copy. Forecasts use the same weather function as dawn.
import { seeded } from '../../kit/seed.js';
import { PLACES, distance, roll } from './valley.js';
import { NEEDLE_BELL, NEEDLE_ROUTE, needleNext, needleFloor, needleView } from './needle.js';
import { event, fail, pass, perform } from './mechanics.js';
import { gain, give } from './progress.js';

export const SEASONS=['spring','summer','autumn','winter'];
// The strongest of the last three fronts sets today's weather. Each
// has its own strength and a separate draw for the sky. The first
// morning is clear. Day two keeps the opening forecast in every valley.
// A direct forecast needs at most three samples, even after years away.
function sky(w,day){
  if(day<=2||w.version===9&&!w.weatherFronts)return roll(w.seed,'sky',day);
  let strongest=-1,value=0;
  for(let from=Math.max(2,day-2);from<=day;from++){
    const draw=seeded(w.seed+'|sky|'+from),strength=draw();
    if(strength>strongest){
      strongest=strength;
      value=from===2?roll(w.seed,'sky',from):draw();
    }
  }
  return value;
}
export function weatherFor(w,day){
  const season=SEASONS[(Math.floor((day-1)/4)+(w.difficulty==='winter'?3:0))%4];
  const r=sky(w,day);
  const weather=day===1?'clear':r<.18?'storm':r<.37?season==='winter'?'snow':'rain':r<.58?'mist':'clear';
  const naturalFlood=weather==='storm'?.96:weather==='rain'?.52:season==='spring'?.16:.03;
  return {season,weather,naturalFlood};
}
// Stay clear of the summit fire. Guide travellers to the standing lens.
const lens=needleView();
const title='A bell above the rain';
const readings={
  falls:{label:'Read the flood notch',note:'Low on the post, a line of blue wool. Someone measured the river by the height of a child.'},
  summit:{label:'Sight the bell',note:'A notch frames the bronze bell. From there you can see both the beacon and the ford.'},
};
export const onStairs=p=>needleFloor(p.x,p.z,-999)>-999;
export function surveyGoal(w,p){
  const atGate=onStairs(p)||distance(p,NEEDLE_ROUTE[0])<=3;
  const bySummit=distance(p,PLACES.summit)<=12;
  if(!w.marks.falls&&!atGate&&(w.marks.summit||!bySummit)){
    return {title,text:'Read the flood notch at King’s Ford',site:'falls',point:PLACES.falls};
  }
  if(!w.marks.summit)return {title,text:'Take a bearing at the beacon',site:'summit',point:lens};
  const down=p.artifacts.includes('almanac')||!w.marks.falls;
  const close=atGate;
  if(down&&!close)return null;
  const point=down&&(!onStairs(p)||distance(p,NEEDLE_ROUTE[0])<1.3)?lens:needleNext(p,down);
  return {title,site:'summit',point,
    place:down?'Greyspine':close?'Needle Gate':'Greyspine',
    text:down?'Follow the stairs down':!close?'Find the stair above the beacon':point===NEEDLE_BELL?'Ring the survey bell':'Follow the high stair on foot'};
}
export function surveyActions(w,p,add){
  if(w.trial||p.duel||p.swimming||p.mounted)return;
  for(const [id,item] of Object.entries(readings))if(!w.marks[id]&&distance(p,PLACES[id])<4)
    add({kind:'survey',id,label:item.label},PLACES[id],1);
  if(!p.artifacts.includes('almanac')&&distance(p,NEEDLE_BELL)<2.3)add({
    kind:'survey',id:'bell',label:w.marks.falls&&w.marks.summit?'Ring the survey bell':'Read the survey plate'
  },NEEDLE_BELL,6);
}
export function survey(w,p,id){
  if(w.trial||p.duel||p.swimming||p.mounted)return fail('Read the instruments on foot, outside a challenge.');
  if(Object.hasOwn(readings,id)){
    if(w.marks[id]||distance(p,PLACES[id])>=4)return fail('Stand by an unread mark.');
    w.marks[id]={by:p.id,at:w.tick};
    if(id==='summit')perform(w,p,'sight',2.8);else perform(w,p,'gather',1);
    gain(p,7,'survey');
    event(w,'idea',p,p.title+' took a reading at '+PLACES[id].name+'.');
    return pass(readings[id].note);
  }
  if(id!=='bell'||distance(p,NEEDLE_BELL)>=2.3)return fail('Reach the bell at Needle Gate.');
  if(!w.marks.falls||!w.marks.summit)return fail('Plate engraving · First the river at King’s Ford. Then the beacon at Greyspine.');
  if(p.artifacts.includes('almanac'))return fail('Your almanac already has both bearings.');
  if(w.bellAt<0||w.tick-w.bellAt>=60){
    w.bellAt=w.tick;
    event(w,'bell',NEEDLE_BELL,p.title+' rang the bell. The valley now has a two-day forecast.');
  }
  p.artifacts.push('almanac');
  gain(p,24,'survey');
  give(p.bag,{glass:1,coin:6});
  perform(w,p,'gather',1);
  return pass('Survey complete · Meridian orb, almanac, one river glass and six crowns. Fit the orb to a cloak in your pack.');
}
