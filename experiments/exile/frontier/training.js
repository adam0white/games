// A player sees only their own practice. The actor, private receipts and
// elapsed time belong to the host. Old households use their original rules.
import { grade, toward } from '../../kit/curve.js';

export const disciplines = {
  trail: 'Walking', saddle: 'Riding', field: 'Gathering', bench: 'Craft',
  works: 'Building', trade: 'Trade', defence: 'Guard', sea: 'Sailing', care: 'Care',
};
export const novice = 180; // competence in thousandths
export const benchTicks = 36;
export function training(generation) {
  return { generation, skills: {}, feeling: 'steady' };
}

const progress = (p, key, half) => grade(Math.max(0, (p.training?.skills[key]?.ability || 0) - novice), half);
export function stride(p, riding) {
  if (!p.training) return 1;
  return toward(riding ? .86 : .91, 1.03, progress(p, riding ? 'saddle' : 'trail', 68));
}
export const harvestTime = p => p.training ? toward(1.36, .92, progress(p, 'field', 29)) : 1;
export const buildTime = p => p.training ? toward(1.18, .85, progress(p, 'works', 34)) : 1;
export const workmanship = p => p.training ? toward(0, .48, progress(p, 'bench', 26)) : 0;
// The most practised carrier still fits the original maximum bid.
// No new money. The stall closes an order it cannot afford.
export const orderRate = p => p.training ? toward(.87, 1, progress(p, 'trade', 15)) : 1;
// Same slots on the private clock and in the family record. Only a new
// peaceful household learns river crossings in place of combat.
export const riverSafety = p => !!p?.training && (p.story?.difficulty === 'hearth' || p.story?.difficulty === 'winter');
export const safetyName = 'River safety';
const protection = p => toward(1, .82, progress(p, 'defence', 25));
export const guardCost = p => p.training && !riverSafety(p) ? protection(p) : 1;
export const rainRate = p => riverSafety(p) ? protection(p) : 1;

export const oarCost = p => p.training ? toward(1, .86, progress(p, 'sea', 38)) : 1;
export const healing = p => p.training ? Math.round(toward(0, 9, progress(p, 'care', 21))) : 0;

// Only time HF has credited to the current adult counts. Every path
// has a way forward for a solo player on Hearth.
const practice = {
  rider:  [90, 'Walk or ride', 'trail', 'saddle'],
  guide:  [360, 'Walk or ride', 'trail', 'saddle'],
  orchard:[45, 'Gather, fish or farm', 'field'],
  artisan:[36, 'Craft or build', 'bench', 'works'],
  veteran:[24, 'Move with your guard up or fight', 'defence'],
  mariner:[60, 'Steer or row', 'sea'],
  hearth: [15, 'Feed your horse, give food to a kitchen or treat wounds', 'care'],
  caravan:[18, 'Trade at stalls or fill orders', 'trade'],
};
export const duration=n=>n<60?n+' min':Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':'');
export function practiceNeeded(p,id){
  if(!p.training||!Object.hasOwn(practice,id))return null;
  const [goal,task,...keys]=practice[id];
  const action=id==='veteran'&&riverSafety(p)?'Swim or take the fishing boat along the river':task;
  const now=keys.reduce((sum,k)=>sum+(p.training.skills[k]?.minutes||0),0);
  return now>=goal?null:{now,goal,disciplines:keys.join('+'),label:action+' · '+now+' of '+goal+' min'};
}
export function practiceLock(p,id){
  const requirement=practiceNeeded(p,id);
  return requirement?requirement.label+' in the valley':'';
}

export function validTraining(p, lived) {
  const v = p.training;
  if (!lived) return v === undefined;
  return v?.generation === p.story.generation && ['steady', 'tired', 'spent', 'hungry'].includes(v.feeling) &&
    !!v.skills && !Array.isArray(v.skills) && typeof v.skills === 'object' &&
    Object.entries(v.skills).every(([k, r]) => Object.hasOwn(disciplines, k) &&
      Number.isSafeInteger(r?.minutes) && r.minutes >= 0 &&
      Number.isInteger(r.ability) && r.ability >= 0 && r.ability <= 1000);
}
