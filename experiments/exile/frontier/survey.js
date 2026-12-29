// All parties use one set of survey marks. Each traveller can complete the
// ascent and keep a copy. Forecasts use the same weather function as dawn.
import { seeded } from '../../kit/seed.js';
import { PLACES, depth, distance, ground, riverX, roll } from './valley.js';
import { NEEDLE_BEACON, NEEDLE_BELL, NEEDLE_CHIME, NEEDLE_ROUTE, NEEDLE_SIGHT, needleNext, needleFloor, needleView } from './needle.js';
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
export function almanac(w){
  return [w.day+1,w.day+2].map(day=>({day,...weatherFor(w,day)}));
}
// Stay clear of the summit fire. Guide travellers to the standing lens.
const lens=needleView();
const title='A bell above the rain';
const readings={falls:'Read the flood notch',summit:'Sight the bell'};
export function surveyReading(w,id){
  const mark=w.marks[id];
  if(!mark)return PLACES[id].name+' · unmeasured';
  if(id==='falls')return PLACES.falls.name+' · '+(mark.cm===undefined?'depth unrecorded':mark.cm+' cm deep midstream');
  // Slant range from the sight's pivot along the fixed axis to the bronze cup.
  const base=ground(NEEDLE_BEACON.x,NEEDLE_BEACON.z,w.seed);
  const {yaw,pitch}=needleView(NEEDLE_BEACON,base);
  const metres=(NEEDLE_CHIME.y-base-NEEDLE_SIGHT.h)/Math.sin(-pitch);
  const degrees=(yaw*180/Math.PI+360)%360;
  return 'Bell from Greyspine · '+degrees.toFixed(1)+'° true · '+Math.round(metres)+' m';
}
export const onStairs=p=>needleFloor(p.x,p.z,-999)>-999;
export function surveyGoal(w,p){
  const atGate=onStairs(p)||distance(p,NEEDLE_ROUTE[0])<=3;
  const bySummit=distance(p,PLACES.summit)<=12;
  if(!w.marks.falls&&!atGate&&(w.marks.summit||!bySummit)){
    return {title,text:'Read the flood notch at King’s Ford',site:'falls',point:PLACES.falls};
  }
  if(!w.marks.summit)return {title,text:'Sight the bell from the beacon',site:'summit',point:lens};
  const down=p.artifacts.includes('almanac')||!w.marks.falls;
  const close=atGate;
  if(down&&!close)return null;
  const point=down&&(!onStairs(p)||distance(p,NEEDLE_ROUTE[0])<1.3)?lens:needleNext(p,down);
  return {title,site:'summit',point,down,
    place:down?'Greyspine':close?'Needle Gate':'Greyspine',
    text:down?'Follow the stairs down':!close?'Find the stair above the beacon':point===NEEDLE_BELL?'Ring the survey bell':'Follow the high stair on foot'};
}
export function surveyActions(w,p,add){
  if(w.trial||p.duel||p.swimming||p.mounted)return;
  for(const [id,label] of Object.entries(readings))if(!w.marks[id]&&distance(p,PLACES[id])<4)
    add({kind:'survey',id,measure:true,label},PLACES[id],1);
  if(!p.artifacts.includes('almanac')&&distance(p,NEEDLE_BELL)<2.3){
    const missing=[];
    if(!w.marks.falls)missing.push('Read the flood notch at King’s Ford.');
    if(!w.marks.summit)missing.push('Sight the bell from the Greyspine beacon.');
    // Reading the plate needs no attempt to ring the bell. A companion
    // taking the last reading changes the interaction on the next frame.
    add(missing.length?{kind:'plate',id:'bell',label:'Read the survey plate',text:missing.join(' ')}:
      {kind:'survey',id:'bell',measure:true,label:'Ring the survey bell'},NEEDLE_BELL,6);
  }
}
// Replaying an older household must reproduce its original mark shape and event text.
export function survey(w,p,id,legacy=false){
  if(w.trial||p.duel||p.swimming||p.mounted)return fail('Read the instruments on foot, outside a challenge.');
  if(Object.hasOwn(readings,id)){
    if(w.marks[id]||distance(p,PLACES[id])>=4)return fail('Stand by an unread mark.');
    w.marks[id]={by:p.id,at:w.tick};
    if(id==='falls'&&!legacy)w.marks.falls.cm=Math.round(100*depth(w,riverX(-111,w.seed),-111));
    if(id==='summit')perform(w,p,'sight',2.8);else perform(w,p,'gather',1);
    gain(p,7,'survey');
    const message=surveyReading(w,id);
    const notice=event(w,'idea',p,legacy?p.title+' took a reading at '+PLACES[id].name+'.':p.title+' · '+message);
    return pass(message,{surveyEvent:notice.seq});
  }
  if(id!=='bell'||distance(p,NEEDLE_BELL)>=2.3)return fail('Reach the bell at Needle Gate.');
  if(!w.marks.falls||!w.marks.summit)return fail('Plate engraving · First the river at King’s Ford. Then the beacon at Greyspine.');
  if(p.artifacts.includes('almanac'))return fail('You already have the almanac. See Map → Town.');
  const forecast=almanac(w).map(({day,weather})=>'Day '+day+' '+weather).join(' · ')+' · Map → Town';
  let notice;
  if(w.bellAt<0||w.tick-w.bellAt>=60){
    w.bellAt=w.tick;
    notice=event(w,'bell',NEEDLE_BELL,p.title+' rang the bell. '+(legacy?'Two-day forecast in Map → Town.':forecast));
  }
  p.artifacts.push('almanac');
  gain(p,24,'survey');
  give(p.bag,{glass:1,coin:6});
  perform(w,p,'gather',1);
  return pass(forecast+'. Meridian orb, 1 river glass and 6 crowns.',notice?{surveyEvent:notice.seq}:{});
}
