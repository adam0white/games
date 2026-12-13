// View policy only. The simulation remains the authority on prices and gates.
import {learningStage} from './sim.js';
import {words as W} from './text.js';
export const aids = {
  pay: h=>h.receipts>=3,
  pace: h=>h.shows>=2,
  recovery: h=>h.manual.encore>=1 && h.shows>=2,
  buyer: h=>h.buys>=3 && h.company.bands.some(Boolean),
  trick: h=>h.company.solo?h.company.encores>0:h.company.completed>=2,
  watch: h=>h.company.tours>=1,
  verdict: h=>h.receipts>=1,
  teacher: h=>h.rounds>=5,
  compare: h=>h.company.jobs.some(j=>j.takes.length>1),
  timing: h=>h.shows>=1,
  pupils: h=>h.company.schools>=1,
  best: h=>learningStage(h.company)>=2,
  sections: h=>learningStage(h.company)>=3,
  ...Object.fromEntries(['encore','tour','school','open'].map(id=>['repeat'+id,
    h=>h.company.tours>0 && h.company.completed>=(h.company.solo?1:h.company.pair?2:3) && (id==='open'?(h.manualOpen?.[h.job]??0)>=3:h.manual[id]>=(id==='school'?3:1)) &&
      (id==='school'||id==='open'||h.company.auto[id]||h.company.bands.some(Boolean))]))
};
export function prepare(run) {
  const s=run.company;
  // For old saves use only surviving evidence. Preserve all paid permissions.
  const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  run.receipts=count(run.receipts??(count(run.rounds)+count(run.shows)));
  run.buys=count(run.buys??(Object.values(s.gear).reduce((a,b)=>a+b,0)));
  run.manual=Object.fromEntries(['encore','tour','school','open'].map(id=>[id,
    count(run.manual?.[id]??(id==='school'?0:id==='open'?Number(run.unlocked.includes('opening')):s[id+'s']))]));
  run.manualOpen=Object.fromEntries(s.jobs.map(j=>[j.job,count(run.manualOpen?.[j.job])]));
  run.beats=Array.isArray(run.beats)?run.beats.filter(k=>Object.hasOwn(W.beats,k)):[];
  run.lessonsSeen=Array.isArray(run.lessonsSeen)?run.lessonsSeen.filter(k=>Object.hasOwn(aids,k)):[];
  run.declined=run.declined && typeof run.declined==='object'?run.declined:{};
  run.storyAt=count(run.storyAt);
  run.verse=count(run.verse);
}
export const readyAids=h=>Object.keys(aids).filter(id=>aids[id](h));
export function deal(q){
  if(!q)return null;
  const ratio=q.before>0?q.after/q.before:1;
  const gain=Math.round((ratio-1)*100);
  return {ratio,gain,reward:q.gain,verdict:W.deal(gain,q.sameProps>q.before)};
}
export const improved=(old,next)=>!old || !!next &&
  (next.reward>=old.reward*1.25 || next.ratio>=old.ratio+.1);
export const destinations={
  bowReady:'encore',tourReady:'tour',schoolReady:'school',openReady:'open',
  forecast:'encore',tourChoice:'tour',class:'school',open:'open',encore:'encore',
  wick:'wicks',cloth:'cloth',seats:'seats',buyer:'wicks',auto:'wicks',
  trick:'trick',stars:'trick',needStars:'trick',tricks:'trick',hard:'parts',
  copy:'helper',factor:'helper',pupils:'helper',reels:'tellings',compare:'tellings',
  retake:'practice',retryOffer:'practice',production:'show',invitations:'show',orders:'encore',
  moreSkill:'helper',newJob:'part',passRod:'teach',beatScore:'practice',lesson:'part',
  pay:'parts',pace:'parts',recovery:'encore',best:'helper',sections:'helper',
  repeatencore:'encore',repeattour:'tour',repeatschool:'school',repeatopen:'open',
  bird:'part',teacher:'teach',watch:'helper',timing:'show',verdict:'encore',thread:'parts',shopHelp:'wicks',moon:'practice',counter:'wicks'
};
export const pairs=[
  ['moonTale','playNext','tryPart'],['retake','perform','trick'],['retry','go'],
  ['begin','fresh'],['useJob','resume'],['loft','square'],['keepWay','stretch'],
  ['lightWick','maxLight'],['hangCloth','maxScreen'],['addSeats','maxSeats'],
  ['assign','cancel'],['reset','close'],['route','close'],['spot','skipSpot'],
  ['readNext','back'],['history','audience']
];
// Static sublines. Play buttons and venues add live pay and venue effects.
export const details={
  begin:'begin',fresh:'fresh',useJob:'useJob',resume:'resume',keepWay:'keepWay',stretch:'stretch',
  assign:'assign',cancel:'cancel',spot:'spot',skipSpot:'skipSpot',reset:'reset',route:'route',close:'close',
  trick:'trick',history:'history',audience:'audience',lightWick:'one',hangCloth:'one',addSeats:'one'
};
