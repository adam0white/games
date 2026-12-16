// Mutating, JSON-serializable rules. Jobs are numbered 1..9 throughout.
// Work is measured in company seconds. Only the host knows about wall time.
import { quality as takeQuality, learn, credited, styleFactor, soundFlourish } from './take.js';
import { sections } from './sets.js';
import { cost, bulkCost, maxBuy, share } from '../kit/econ.js';
import { grade, relief, toward } from '../kit/curve.js';
import {
  BEAT,
  jobs,
  rehearsal,
  practice,
  publish,
  helper,
  recordBoost,
  milestones,
  measured,
} from './econ.js';

// Standard programme measured in frames, seed 12, set 1 (show-check).
export const guidedSeconds=[356,742,813,652,484,620,389,754,310].map(t=>t/60);
export const moonIntroSeconds=guidedSeconds[0];
export const showSeconds=[4737,3224,3361,3172,4738,3829,3355,3366,3264].map(t=>t/60);
export const showWork=(job,usual=62)=>({job,usual,seconds:showSeconds[job-1],
  creditedSeconds:job===1?78.6:showSeconds[job-1],banked:18*usual/62,streak:Math.round(3*usual/62)});
export const VERSION = '0.45.0';
const gear = {
  wicks: { base: 300, ratio: 2.4, power: 0.45 },
  cloth: { base: 620, ratio: 2.6, power: 0.7 },
  seats: { base: 1080, ratio: 2.8, power: 1 },
};
const items = Object.keys(gear);
// A second pair of hands recovers more on the parts a helper keeps less of.
// Preserve total pay for one helper on each part at the Night unlock.
const meanEfficiency=jobs.slice(0,8).reduce((a,j)=>a+j.efficiency,0)/8;
const postWeight=Object.fromEntries(jobs.map(j=>[j.id,.46*(1+(meanEfficiency-j.efficiency)/4)]));
// The same occupied posts recur for every forecast purchase.
const postPower=n=>(1-.78**n)/.22;
const weights=Array.from({length:16},(_,n)=>postPower(n));
const contribution=n=>weights[n]??postPower(n);
const balancedScale=weights.map((_,n)=>n?n/3/postPower(n/3):1);
export const sparkGain=n=>.28*.78**(n-1)/(1+.28*contribution(n-1));
function seatScale(s){
  return balancedScale[Math.min(15,s.apprentices)];
}
export const keptLevels=(n,level)=>Math.ceil(n*Math.min(5,level)/5);
export function seatPlan(s){
  const places={...s.places};
  const rows=[...items.filter(k=>s.gear[k]+s.lasting[k]),...jobs.slice(0,s.completed).map(j=>j.id)];
  const free=s.apprentices-Object.values(places).reduce((a,b)=>a+b,0);
  const from=rate(s);
  let best;
  const postPower=Math.max(.45,...items.map(k=>gear[k].power*(effective(s.gear[k])+s.lasting[k])));
  for(let n=0;n<free;n++){
    let next;
    // Row contributions are independent. Compare their marginal power,
    // then quote the actual rate only after the final placement.
    let strongest=0;
    for(const k of rows){
      const power=gear[k]?gear[k].power*(effective(s.gear[k])+s.lasting[k]):postWeight[k]*postPower;
      const increment=power*.78**(places[k]||0);
      if(increment>strongest){next=k;strongest=increment;}
    }
    if(!next || strongest<=.02*postPower)break;
    best??=next;
    places[next]=(places[next]||0)+1;
  }
  return {best,places,free,gain:from?rate({...s,places})/from-1:0};
}
export const prizes = [0, 1, 3, 6];
export const trickMarks = [60,75,90];
export const trickBand = score => trickMarks.filter(mark=>score>=mark).length;
const licenses = { props: 3, wicks: 4, cloth: 7, seats: 7, encore: 6, tour: 12, school: 24 };
const layers = ['encore', 'tour', 'school'];
export const venues = ['loft', 'square'];
const limits = [5760, 26000, 68000];
// A first run can have only a few points. Recognise the first
// sustained sequence once, even across opening nights and reloads.
export function firstStreak(s, job, streak, banked) {
  return job === 1 && banked > 0 && streak >= 3 && s.jobs[0].rehearsal.bestStreak < 3;
}
const later = [31000, 260000, 126000];
const scale = [1.5, 1.6, 5.6];
// A repeat needs twice the debut's sparks for the first record. Keep
// the existing 18, 42, 90 … milestones for longer performances.
const openingPrice = r => r.openings ? 12 : 6;
function openingWorth(s,j,gain) {
  if (!gain) return false;
  const r=j.rehearsal;
  if (!r.openings) return true;
  const delta=(recordBoost(r.record+gain)-recordBoost(r.record))*(1+.2*share(s.gear.cloth,4));
  return gain>=2 && delta>=.01*factors(s).records;
}
export const intervals=[8,4,2,1], speedCosts=[3,3,3];
export const autoSeconds=s=>intervals[s.autoTier??0];
export const rebuilding=s=>s.burstLeft>0;
const periodOf=s=>rebuilding(s)?1:autoSeconds(s);
export const autoProgress=s=>(s.autoElapsed??0)/periodOf(s);
function startBurst(s){
  if(!items.some(k=>s.auto[k]))return;
  // A second reset extends the burst without postponing the next purchase.
  if(!rebuilding(s))s.autoElapsed=0;
  s.burstLeft=60;
}
function spendTime(s,seconds){
  if(!rebuilding(s))return;
  s.burstLeft-=seconds;
  if(s.burstLeft<=1e-8){delete s.burstLeft;s.autoElapsed=0;}
}
// A single outstanding encore per part. A missed attempt never consumes it.
export const encoreDue=(s,j)=>!!j.showBest && s.tours>(j.lastEncore??0);
export const nextStar=s=>5-(s.recordRemainder??0);
function scoreShow(s,j,a){
  if(a.passed!==true || !(a.banked>0 && (a.creditedSeconds??a.seconds)>0) ||
     !Number.isInteger(a.score) || a.score<1 || a.score>100)return;
  if(!j.showBest || encoreDue(s,j) && a.score>=j.showBest){
    s.stars++;j.lastEncore=s.tours;
  }
  j.showBest=Math.max(j.showBest??0,a.score);
}
// Allow frame accumulation error at spending, level and order boundaries.
const budget = (amount) => amount * (1 + 1e-10);
// Intervals must be representable to a microsecond. Never truncate away earnings.
const validSeconds = (seconds) =>
  Number.isFinite(seconds) && seconds > 0 && Number.isSafeInteger(Math.ceil(seconds * 1e6));
const cycle = () => ({ gross: 0, age: 0, peak: 0 });
const levels = () => ({ wicks: 0, cloth: 0, seats: 0 });
const unit = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
const isJob = (n) => Number.isInteger(n) && n >= 1 && n <= jobs.length;

export function create(seed = 1, solo = false) {
  return {
    version: VERSION,
    solo,
    venue: 'kitchen',
    classes: [],
    seed: seed >>> 0,
    work: 0,
    pulse: 0,
    lifetime: 0,
    echoes: 0,
    gear: levels(),
    lasting: levels(),
    stars: 0,
    bands: jobs.map(() => 0),
    auto: {},
    paused: {},
    orders: {},
    encore: cycle(),
    tour: cycle(),
    school: cycle(),
    applause: 0,
    bookings: 0,
    encores: 0,
    tours: 0,
    schools: 0,
    apprentices: 0,
    places: levels(),
    variations: 0,
    spread: 1,
    familiarity: 1,
    guest: 0,
    job: 1,
    completed: 0,
    reveals: [],
    seen: 0,
    focus: 1,
    jobs: jobs.map(({ job }) => ({
      job,
      take: null,
      best: 0,
      takes: [],
      attempts: 0,
      last: null,
      rehearsal: rehearsal(job),
    })),
  };
}

function effective(level) {
  return Math.min(early, level) + Math.max(0, level - early) * 0.4;
}
// The Moon's displayed 40/40/20 score is the target on the retake tag.
// Two-part economy estimates have no Moon score. Keep their quality scale.
export function moonScore(parts) {
  const [steady, release, quiet] = parts;
  return Math.round(40 * steady + 40 * release + 20 * quiet);
}
export function moonFactor(score) {
  return 2 ** (score / 100) + 0.14 * (Math.max(0, score - 90) / 10) ** 2;
}
export function takeFactor(job, take) {
  if (!take) return 1;
  return job === 1 && take.parts.length === 3
    ? moonFactor(moonScore(take.parts)) : 2 ** take.quality;
}
export const hardPay = 1.35;
export const mastered = s => s.jobs[0].mastered || s.jobs[0].takes.some(t => t.parts.length === 3 && moonScore(t.parts) >= 90);
// Until a performer takes the part, bare take quotes are estimates only.
export function earningFactor(j) {
  if (!j.student) return j.pending ? 1 : takeFactor(j.job, j.take);
  // The helper retains everything learned. A weaker chosen script limits
  // what that skill can earn until the player switches back.
  const skill = credited(j.student);
  const chosen = Math.max(j.student.passageTarget??0,
    j.student.sections ? j.student.best : j.take ? scriptQuality(j.job,j.take) : j.student.best);
  const q = j.student.best ? skill * Math.min(1,chosen/j.student.best) : skill;
  return styleFactor(j.student)*(2 ** q + (j.job === 1 ? .14 * (Math.max(0, q - .6) / .3) ** 2 : 0));
}
export const scriptQuality = (job,t) => job===1 && t.parts.length===3 ? moonScore(t.parts)/100 : t.quality;
// Adopt the example at once. Only rehearsal changes the credited skill.
export function visitGain(j) {
  if (!j.take) return 0;
  const example=Math.max(j.student?.passageTarget??0,j.student?.sections?.score ?? scriptQuality(j.job,j.take));
  if (example>=.9) return 0;
  const typical=j.scores?.length===3 ? j.scores.reduce((sum,n)=>sum+n,0)/300 : 1;
  const pay=q=>j.job===1 ? moonFactor(q*100) : 2**q;
  // Round down. Even the displayed whole percent must be attainable.
  const gain=Math.floor(100*(pay(Math.min(1,typical))/pay(example)-1)+1e-10);
  return gain>=5 ? gain : 0;
}
export const skillPercent=h=>h?.best ? Math.round(100*credited(h)/h.best) : 0;
export const settled=j=>j.student?.best>=.8 && credited(j.student)+1e-10>=.9*j.student.best;
export function rememberScore(j,n){
  j.scores=[...(j.scores??[]).slice(-2),n];
}
function assignedStudent(j,take,sections) {
  if(!j.student)return;
  const pupil=structuredClone(j.student);
  const best=sections?.score ?? scriptQuality(j.job,take);
  const previous=pupil.best;
  if(sections)pupil.sections=sections;
  else delete pupil.sections;
  if(best<=previous)return pupil;
  const credit=credited(pupil);
  learn(pupil,[{...take,quality:best}]);
  pupil.start=pupil.quality;
  // A pupil already above the idle ceiling must still have room to learn.
  pupil.practiceTo=sections ? best : Math.max(pupil.passageTarget??0,.70*best,pupil.quality+.70*(best-previous));
  pupil.target=pupil.practiceTo;
  pupil.examples=j.attempts;
  if(pupil.flourishes?.length)pupil.creditStart=credit;
  return pupil;
}
// Score the combined performance by exactly the same rule as a single one.
// Tie-break in favour of the earlier telling, including after a reload.
export function bestSections(j) {
  const parts=[...(j.highs?.parts??[])], ids=[...(j.highs?.ids??[])];
  for(const t of j.takes){
    if(t.miss || t.parts.length!==j.take.parts.length)continue;
    t.parts.forEach((v,i)=>{
      if(parts[i]===undefined || v>parts[i]){parts[i]=v;ids[i]=t.id;}
    });
  }
  if(!parts.length)return;
  return {parts,ids,score:scriptQuality(j.job,{parts,quality:takeQuality(parts)})};
}
export function adoptBest(s) {
  for(const j of s.jobs){
    if(!j.take)continue;
    const pick=j.takes.reduce((a,b)=>!b.miss && (a.miss || scriptQuality(j.job,b)>scriptQuality(j.job,a))?b:a,j.take);
    if(!j.student && j.pending){j.take=pick;enrol(j,false,true);}
    if(!j.student)continue;
    const sections=s.job>=8 && s.mix!==false ? bestSections(j) : undefined;
    if(j.take.id===pick.id && sections?.score===j.student.sections?.score && (!sections || sections.ids.every((id,i)=>id===j.student.sections.ids[i])))continue;
    j.student=assignedStudent(j,pick,sections);
    j.take=pick;
  }
}
// Preserve best move marks independently of the three graph lines. An
// archived move can still be used in Towns after its recording rotates out.
export function trimBook(j){
  if(j.takes.length<=3)return;
  if(j.job===1 && j.takes.some(t=>t.parts.length===3 && moonScore(t.parts)>=90))j.mastered=true;
  j.highs=bestSections(j);
  const best=j.takes.reduce((a,b)=>a.quality>=b.quality?a:b);
  const ids=new Set([j.take.id,best.id,j.takes.at(-1).id]);
  for(let i=j.takes.length-2;ids.size<3 && i>=0;i--)ids.add(j.takes[i].id);
  j.takes=j.takes.filter(t=>ids.has(t.id));
}
export function tellingRate(s,job,take) {
  const j=s.jobs[job-1];
  return rate(s) * earningFactor({...j,take,student:assignedStudent(j,take)}) / earningFactor(j);
}
export function examples(j) {
  return j.takes.map(t=>j.job===1 && t.parts.length===3 ? {...t,quality:moonScore(t.parts)/100} : t);
}
export function enrol(j, returning = false, chosenOnly=false) {
  delete j.pending;
  const h = j.student = learn({ efficiency: jobs[j.job - 1].efficiency, phrase: 0 }, chosenOnly ? examples(j).filter(t=>t.id===j.take.id) : examples(j));
  // Nell heard five kitchen runs. Later arrivals hear just the chosen one.
  if (chosenOnly && j.job>1) h.quality=.25*h.best;
  h.start=h.quality;
  if (returning) learn(h, [], 118);
  return h;
}
// Chronological show sections. A role may already have a mix of best
// score dimensions in student.sections. Keep that independent of time.
export const passageCount=sections;
const validMark=x=>Number.isInteger(x) && x>=0 && x<=100;
const passageLevel=j=>Math.round(100*credited(j.student));
export function passageScores(j){
  // Old recordings contain no time-indexed marks. Use the helper's
  // current level only until we actually see that passage.
  return Array.from({length:sections(j.job)},(_,i)=>j.passages?.[i]??j.passageBase??passageLevel(j));
}
export function teachPassages(s,job,marks,first=0){
  const j=s.jobs[job-1],pupil=j?.student;
  if(!pupil || !Array.isArray(marks) || !marks.length || !marks.every(validMark) ||
    !Number.isInteger(first) || first<0 || first+marks.length>sections(job))return false;
  const before=passageScores(j);
  // Freeze missing marks at first observation. Rehearsing one passage
  // must never lift every other passage on the next review.
  j.passageBase??=passageLevel(j);
  const best=j.passages??=Array(sections(job)).fill(null);
  let better=false;
  marks.forEach((v,i)=>{
    const k=first+i;
    if(v>before[k])better=true;
    if(best[k]===null || v>best[k])best[k]=v;
  });
  if(!better || (marks.length>1 && (s.encores<3 || s.mix===false)))return false;
  combinePassages(j);
  return true;
}
function combinePassages(j){
  const pupil=j.student;
  // Preserve the whole performance's timing and habits. A better passage
  // raises the learning target. Only rehearsal moves the actual skill.
  const average=passageScores(j).reduce((sum,v)=>sum+v,0)/(100*j.passages.length);
  pupil.passageTarget=Math.max(pupil.passageTarget??0,average);
  pupil.best=Math.max(pupil.best,average);
  pupil.practiceTo=pupil.target=Math.max(pupil.target,average);
}
function weakest(j){
  const scores=passageScores(j),score=Math.min(...scores);
  return {job:j.job,index:scores.indexOf(score),score};
}
export function bowReview(s,automatic=false){
  if(automatic || s.encores<3 || s.reviewed===s.encores)return;
  const pick=s.jobs.filter(j=>j.student).map(weakest).sort((a,b)=>a.score-b.score)[0];
  if(!pick || pick.score===100)return;
  const unlock=s.reviewed===undefined;
  s.reviewed=s.encores;
  return {...pick,kind:'review',unlock};
}
// The page advances this clock only during foreground play. Even an
// automatic reset leaves at least two quiet minutes before the next offer.
function resetNight(s){
  if(!s.schools)return;
  s.coverWait=Math.max(s.coverWait??0,120*60);
  delete s.cover;
}
export function playTicks(s,ticks){
  if(s.schools && Number.isSafeInteger(ticks) && ticks>0)
    s.coverWait=Math.max(0,(s.coverWait??120*60)-ticks);
}
export function understudy(s,between){
  if(!between || !s.schools)return;
  if(s.cover && s.coverWait!==0)return s.cover;
  if(s.coverWait!==0)return;
  const cast=s.jobs.filter(j=>j.student);
  if(!cast.length)return;
  const turn=s.coverTurn??0;
  const j=cast[(turn+1)%cast.length];
  s.coverTurn=turn+1;
  s.coverWait=720*60;
  return s.cover={kind:'cover',...weakest(j)};
}
export function validSection(s,offer){
  return !!offer && isJob(offer.job) && !!s.jobs[offer.job-1].student &&
    (offer.kind==='review'?s.encores>=3:offer.kind==='cover' && !!s.schools) &&
    Number.isInteger(offer.index) && offer.index>=0 && offer.index<sections(offer.job) &&
    validMark(offer.score) && (offer.paidScore==null || validMark(offer.paidScore)) && (offer.paid==null || Number.isSafeInteger(offer.paid) && offer.paid>=0);
}
export function sectionPay(s,job,score,start){
  if(!validMark(score) || !score)return 0;
  const work={...showWork(job,score),terms:start,openingRate:start?.rate,streak:0};
  return Math.floor(showQuote(s,work).bonus/sections(job));
}
export function settleSection(s,offer,score,start){
  if(!validSection(s,offer) || !validMark(score))return;
  const {kind,job,index}=offer;
  const due=kind==='cover'?3*sectionPay(s,job,score,start):0;
  // Retrying the same night can earn the difference only.
  const paid=score>(offer.paidScore??0)?Math.max(0,due-(offer.paid??0)):0;
  if(paid){receive(s,paid,true);offer.paid=due;offer.paidScore=score;}
  const j=s.jobs[job-1];
  const improved=score>passageScores(j)[index] && teachPassages(s,job,[score],index);
  return {paid,improved,best:passageScores(j)[index]};
}

export const gifts = [1, 3, 6, 11, 19];
// The first two guests are already at the window. The new listeners
// a performance wins will hear the *next* telling. Each ten score points
// add one grade. Each prop adds the base again. Credit whole echoes.
export const gradeSteps = Object.freeze([1,10,20,30,40,50,60,70,80,90]);
export const gradeFor = score => gradeSteps.filter(n=>score>=n).length;
export const listeners = s=>s.listeners??2;
export const usualScore = s=>s.recent?.length
  ? Math.round(s.recent.reduce((sum,n)=>sum+n,0)/s.recent.length) : null;
// The legacy lesson flag means a scored Moon telling, never a tutorial.
// The opening and a full show both quote personal credit, apart from
// the helper clock. The standard comparison is a 78 s, 18-work run.
export function tellingQuote(s, work={}) {
  if (work.lesson ?? (s.kitchen && !s.jobs[0].student)) {
    const score=work.quality==null ? usualScore(s)??0 : Math.round(100*work.quality);
    const skill=gradeFor(score), audience=listeners(s);
    const levels=items.reduce((sum,k)=>sum+s.gear[k],0), props=1+levels;
    return {score,skill,audience,levels,props,bonus:skill*audience*props,points:0};
  }
  const {job=1,seconds=78,banked=18,streak=3,openingRate=0,hard=false}=work;
  const r=s.jobs[job-1].rehearsal;
  const classes=s.classes.filter(c=>c.job===job).length;
  const units=job===2?2*banked:job===3?4*Math.log2(Math.max(1,banked)):banked;
  const points=units*(1+.15*r.level)*(1+.1*classes);
  const cheers=firstStreak(s,job,streak,banked);
  const bonus=pay(s,'production',work.creditedSeconds??seconds,points,openingRate,cheers);
  // A complete show's posted fee includes ten minutes of idle income
  // after Tour. A partial bank has no sample or offer. Actual settlement
  // uses showPay's score band and the amount locked at curtain-up.
  const floor=work.usual && s.kitchen && s.tours && points>0 ? 600*(work.idleRate??rate(s)) : 0;
  return {points,bonus:Math.max(floor,bonus*(hard?hardPay:1))};
}
export function telling(s,quality) {
  // Unscored individual echoes also seed the old rehearsal fixtures.
  if(quality===undefined)return receive(s,1,true);
  if(!unit(quality)||quality===0)return;
  const q=tellingQuote(s,{lesson:true,quality});
  if(!q.bonus)return;
  receive(s,q.bonus,true);
  s.recent=[...(s.recent??[]).slice(-2),q.score];
  // The first guest joins after three paid tells. Announce all arrivals
  // on the closing card. Only the next performance can charge them.
  s.listeners=q.audience;
  if(s.tales>=2){
    const extra=s.listeners>=5 ? Number(q.score>=65)+Number(q.score>=90) : 0;
    const guests=q.score<30 ? 0 : s.listeners===2 ? 1 : 2+extra;
    s.listeners=Math.max(s.listeners,Math.min(q.score>=90?9:8,s.listeners+guests));
  }
  s.tales=Math.min(5,(s.tales??0)+1);
  return q;
}
// Infinite upgrades must keep moving the number after the first rows fill.
// One spare earns 2% of the strongest available prop post. The base
// Light level supplies a floor while the theatre rebuilds. Part posts
// increase rehearsal speed and pay less than the strongest prop.
function practicePower(s,spare=false,rig=s.gear){
  let free=s.apprentices, parts=0;
  for(const key in s.places){
    free-=s.places[key];
    if(!items.includes(key))parts+=s.kitchen?postWeight[key]*contribution(s.places[key]):.04*s.places[key];
  }
  let best=.45;
  for(const k of items)best=Math.max(best,gear[k].power*(effective(rig[k])+s.lasting[k]));
  const scale=s.kitchen?seatScale(s):1;
  return .28*best*scale*(.02*free+(spare?0:parts));
}
export function spareRate(s){
  if(!s.apprentices)return 0;
  const copies=items.reduce((sum,k)=>sum+Math.max(0,s.gear[k]-early),0);
  return rate(s)*practicePower(s,true)*1.006**copies/equipmentFor(s);
}
const multipliers=Array.from({length:32},(_,n)=>1.006**Math.max(0,n-4));
function equipmentFor(s,rig=s.gear) {
  let amount=1+(s.converted??0), compound=1;
  if(s.apprentices){
    amount+=practicePower(s,false,rig);
    // Helpers 12 through 15 bring a permanent audience. A bare stage
    // still earns enough for the next Bow without a prop buyer.
    if(s.kitchen)amount+=3.5*Math.max(0,Math.min(4,s.apprentices-11));
  }
  for(const item of items) {
    const n=rig[item];
    if (firstSeason(s)) amount*=(1+boosts[item])**(n+s.lasting[item]);
    else {
      amount+=gear[item].power*(effective(n)+s.lasting[item])*(1+.28*(s.kitchen && s.apprentices?seatScale(s)*contribution(s.places[item]):s.places[item]));
      compound*=multipliers[n]??1.006**Math.max(0,n-4);
    }
  }
  return amount*compound+(s.followers??0);
}
// Only forecast copies have a fixed cast. Never trust a save for these values.
const cast=Symbol();
function factors(s,summary=true,rig=s.gear) {
  let equipment = equipmentFor(s,rig),
    takes = 1,
    records = 1;
  if(s[cast]){
    takes=s[cast].takes;
    records=s[cast].records;
  }else for (const j of s.jobs) {
    if (!j.take) break;
    takes *= earningFactor(j);
    records += recordBoost(j.rehearsal.record);
  }
  if(!s.completed)takes=0;
  records=1+(records-1)*(1+.20*share(rig.cloth,4));
  const applause=s.ovation ?? (1 + 2 * share(s.applause, 3));
  const rebuilding=s.rebuild ? s.rebuild.factor / s.ovation : 1;
  const bookings=1+4*share(s.bookings,5);
  const venue=s.bookings && s.venue==='square' ? 1.2 : 1;
  const guest=1+.1*s.guest;
  // Same multiplication order as the displayed breakdown. The clock
  // needs only the scalar, including when a rebuild starts or ends.
  if(!summary)return equipment*takes*records*applause*rebuilding*bookings*venue*s.spread*s.familiarity*guest;
  return {equipment,takes,records,applause,...(s.rebuild?{rebuilding}:{}),
    bookings,...(venue===1?{}:{venue}),spread:s.spread,familiarity:s.familiarity,guest};
}
function tempo(s) {
  if (!s.kitchen) return 1;
  if (!s.jobs[0].student) return 0;
  // Individual retellings give way to a continuous audience.
  // After two complete rehearsals Nell can fill the kitchen herself.
  // Use the existing company beat so long steps and single ticks agree.
  if (s.listeners && !s.encores)return Math.min(1.46,Math.max(s.work>=2*BEAT-1e-8?1:.18,1.30*audienceRamp(s)));
  if (s.lifetime < 19) return 1 / Math.max(1.1, 8 - .4 * Math.floor(s.lifetime));
  if (!s.encores && !s.jobs[0].rehearsal.you.beats && s.lifetime<300) return .18;
  return !s.schools ? 1.46 : 1;
}
export const rate = (s) => tempo(s) * factors(s,false);

function audience(s) {
  // Twenty towns after the answer. At forty, a larger audience also knows
  // the old variation. Sample at company beats so frame splits never matter.
  if (s.completed >= 7) s.spread = toward(1, 2.5, grade(s.lifetime, 1e12));
  if (s.job >= 8)
    s.familiarity = toward(1, 0.16, relief(grade(s.lifetime, 1e10), { over: 1 + s.variations }));
}
const priceVariation = (s) => cost(1e6, 4, s.variations);
const priceLasting = (s, item) => 4 + 4 * s.lasting[item];

// First four increases are small. Split bulk orders at that same
// boundary so clicks, max buys and automatic purchases cost the same.
const early = 4;
const firstSeason = s => s.kitchen && !s.schools;
const boosts = {wicks:.11, cloth:.10, seats:.08};
const liveBoosts = {wicks:.08, cloth:.13, seats:.16};
const hallBoosts = {wicks:.08, cloth:.10, seats:.12};
// The first five paid hands and the two-ring show buy a few levels each.
// Keep the original prices for older theatres without a listener count.
const kitchenPrices={wicks:[5,10,50,206],cloth:[20,140,430,650],seats:[125,399,600,850]};
const starters={wicks:[5,10,34,206],cloth:[2,12,83,352],seats:[5,30,206,512]};
function rung(s,item,i) {
  const price=firstSeason(s) || s.classRig ? standardRung(s,item,i) : bill(item,i,1);
  return s.tourRate && i<3 ? Math.min(price,Math.max(1,Math.floor(s.tourRate*[24,46,89][i]))) : price;
}
function standardRung(s,item,i) {
  const k=items.indexOf(item);
  if (s.classRig) return Math.round(cost(s.classRig*(1+.1*k),1.7,i));
  if (s.encores) {
    // Successive bows in the same hall need more expensive replacements.
    // Two or more applause on the first bow cover the move to the hall.
    const scale=s.listeners && !s.tours ? (s.encores>1 ? 54 : s.applause===1 ? 2.6 : 1) : 1;
    // One applause in the first hall. Slow the second round of upgrades
    // once all three props have had four levels at the rebuilding price.
    const later=scale===2.6 && i>=4 ? 1.26 : 1;
    return Math.round(cost([48,58,68][k]*scale*later,1.95,i));
  }
  return (s.listeners?kitchenPrices:starters)[item][i] ?? Math.round(cost([s.listeners?400:570,750,950][k],1.8,i-4));
}
function priceOf(s,item,n=1) {
  if (!firstSeason(s) && !s.classRig && !(s.tourRate && s.gear[item]<3)) return bill(item,s.gear[item],n);
  if (n>100) return Infinity;
  let total=0;
  for (let i=0;i<n;i++) total+=rung(s,item,s.gear[item]+i);
  return total;
}
function liveFactor(s) {
  if(!firstSeason(s)) return 1.02**s.gear.cloth*1.05**s.gear.seats;
  const boost=s.listeners && s.encores===1 && !s.tours ? hallBoosts : liveBoosts;
  return items.reduce((v,k)=>v*(s.followers && k==='wicks' ? 1 : (1+boost[k])/(1+boosts[k]))**s.gear[k],s.liveCarry??1);
}
function bill(item, level, count) {
  const { base, ratio } = gear[item];
  const cheap = Math.min(count, Math.max(0, early - level));
  return (
    bulkCost(base, 1.5, level, cheap) +
    bulkCost(cost(base, 1.5, early), ratio, Math.max(0, level - early), count - cheap)
  );
}
function affordable(s, item) {
  if (firstSeason(s) || s.classRig || (s.tourRate && s.gear[item]<3)) {
    let n=0;
    let spent=0;
    while(n<100 && (spent+=rung(s,item,s.gear[item]+n))<=budget(s.echoes)) n++;
    return n;
  }
  const level = s.gear[item],
    wallet = budget(s.echoes);
  const { base, ratio } = gear[item];
  const cheap = Math.min(Math.max(0, early - level), maxBuy(base, 1.5, level, wallet));
  if (level + cheap < early) return cheap;
  return (
    cheap +
    maxBuy(cost(base, 1.5, early), ratio, Math.max(0, level - early), wallet - bill(item, level, cheap))
  );
}
function buy(s, item, count) {
  if (!items.includes(item)) return false;
  const n = count === 'max' ? affordable(s, item) : count;
  if (!Number.isSafeInteger(n) || n < 1) return false;
  const price = priceOf(s,item,n);
  if (budget(s.echoes) < price) return false;
  s.echoes = Math.max(0, s.echoes - price);

  (s.purchases??={...s.gear})[item]+=n;
  if (item==='wicks' && s.tours>=WATCH_TOUR)
    s.watchLights=Math.min(10,(s.watchLights??0)+n);
  s.gear[item] += n;
  return true;
}

// The price of the nth award and its cumulative payout are inverse to the
// integer level search. Spending cannot reduce gross receipts for a reset.
// A well-rehearsed company fills more seats per echo. This smooths
// the last three tuition steps for players who rarely earn live bonuses.
// Each five-minute helper rehearsal advances the same tuition relief
// for everyone. The company clock runs only while helpers earn.
function tuitionRelief(s){
  return 1+Math.min(60,(s.jobs[0].rehearsal.helper.beats/72)**4);
}
const rehearsed=(s,after=1800)=>Math.max(0,s.jobs[0].rehearsal.helper.beats-after);
export function invitations(s) {
  if(!s.kitchen || s.apprentices>12 || s.completed>=7 || s.invited===true) return 8;
  if(s.apprentices<12) return 0;
  return Math.min(8,Math.floor(8*s.school.gross*tuitionRelief(s)/3e6));
}
// The newest trick brings the invitation. No return to Moon is needed.
// It changes only the first tour, never credits a closed theatre.
export const invitedOnTour=s=>firstSeason(s) && !s.tours && s.bands[1]>0;
// Fresh classes, indexed from nine helpers. At fifteen the old
// geometric fallback made a bare stage wait over 17 hours for its Bow.
const classBows=[12000,19000,21000,115000,380000,1500000,1560000];
const classTours=[1300000,2000000,5300000,7000000,35000000,55000000,20000000];
// All receipts in this class count, including the Tour that unlocks School.
const tuition=[100000,110000,120000,150000,8e5,1.7e6,8e6,9.4e7,9e7,2.25e8];
function base(s, target) {
  const i = layers.indexOf(target);
  // Set once at the previous Bow. Later purchases never move the goal.
  if (target==='encore' && s.encore.minimum) return s.encore.minimum;
  if (firstSeason(s)) return [s.tours?16000:!s.tales?2800:s.encores>=2?5300:2100,invitedOnTour(s)?12000:s.tales?64000:76000,s.founding??48000][i];
  if (!s.apprentices && s.pair && target === 'school') return 62000;
  if (!s.apprentices) return s.solo ? [limits[0], 13860, 25500][i] : limits[i];
  // The first School keeps the old audience. Several Bows can grow it
  // quickly. Credit extra helper rehearsals if that audience is smaller.
  if(s.kitchen && target==='school'){
    const beats=Math.floor(s.school.age/BEAT);
    if(s.apprentices<15){
      // After two hours, discount tuition each three rehearsals so a
      // company without shows can still fund the last two classes.
      const catchUp=1+Math.min(s.apprentices===5?3:6,Math.max(0,beats-24)/3);
      return tuition[s.apprentices-5]/(tuitionRelief(s)*catchUp);
    }
    return 510e6/Math.min(150,1+(Math.max(0,beats-10)/6)**3);
  }
  // A first class can bank several awards while a show is running.
  // Price its Bow so the idle repeat cannot outrun a careful show.
  if(s.kitchen && s.apprentices===5 && target==='encore')return 21000/tuitionRelief(s);
  if(s.kitchen && s.apprentices===5 && target==='tour')
    return 50e6/Math.max(tuitionRelief(s),1+Math.min(7,rehearsed(s,4)**3));
  if(s.kitchen && s.apprentices===8 && target!=='school')return target==='encore'?11000:490000;
  if(s.kitchen && s.apprentices>=9 && target!=='school'){
    const row=Math.min(classBows.length-1,s.apprentices-9);
    if(target==='encore')return classBows[row];
    // A long-rehearsed company can reach Night without a single prop.
    // Keep the same rehearsal relief there, limited to a 1.2× divisor.
    const relief=tuitionRelief(s);
    const discount=s.apprentices<15?Math.min(s.apprentices<12?2:7,relief):1+(relief-1)/300;
    // A full Night tour starts at 50M. Each of its first three
    // rehearsals takes 10M off. At half an hour, cut another 10%
    // so a bare stage can book a Tour without buying a prop.
    const beats=Math.floor(s.tour.age/BEAT);
    const price=s.apprentices<15?classTours[row]:
      classTours[row]*(beats>=6?.9:1)+1e7*Math.max(0,3-beats);
    // Long gaps can leave a repeat waiting for several bookings with
    // no affordable upgrades. Credit each half hour after two hours.
    const rehearsals=Math.max(0,Math.floor(s.tour.age/BEAT)-24);
    const catchUp=1+Math.min(row<3?11:1,rehearsals/6);
    return price/(Math.min(discount,row<3?1.35:2)*catchUp);
  }
  if(s.kitchen && s.apprentices>=5 && s.apprentices<15) {
    const n=s.apprentices-5;

    return later[i]*scale[i]**n*(target==='tour'?.14:.34)/tuitionRelief(s);
  }
  if (target !== 'school') return later[i] * scale[i] ** (s.apprentices - 4);
  // Measured Call and Street shows cost more active time than the old estimates.
  const fee = s.apprentices >= 13 ? 75000 : [10, 11].includes(s.apprentices) ? 80000 : later[i];
  const adjustment = s.apprentices < 10 ? 1 : s.apprentices === 10 ? .56 : 2 ** (-.052 * Math.min(8, s.apprentices - 5));

  // Continuous reinvestment reaches the later classes much sooner.
  // Keep tuition for the opening and the first five classes unchanged.
  const tuitionScale=s.apprentices>=13 ? 1.03 : s.apprentices===12 ? Math.max(.6,1.8/(1+(rehearsed(s,3456)/1400)**4)) :
    s.apprentices>=10 ? 1.65 : 1;
  return tuitionScale * fee * (!s.jobs[0].student ? 1 : s.apprentices===10 ? .38 : s.apprentices===11 ? .56 : .865 ** s.completed) * adjustment * scale[i] ** (s.apprentices - 5);
}
// One applause needs a full audience. The second costs more than
// the first, then the usual quadratic schedule applies.
function threshold(target, b, n, s) {
  switch (target) {
    case 'encore':
      if(n===1 && s?.tales && !s.encores && firstSeason(s))return 2950;
      return b * n ** 2;
    case 'tour':
      if(n===1 && invitedOnTour(s))return 14500;
      if(n===1 && firstSeason(s) && s.tales){
        // A Moon medal fills part of the first tour. Bird still brings
        // the larger invitation. Keep the extra Bow discount in either hall.
        const price=s.encores>1?70000:84000;
        return !s.tours && s.bands[0] ? price*5/8 : price;
      }
      return b * n ** 3;
    case 'school':
      return b * scale[2] ** (n - 1);
    case 'open':
      return n===1?b:6 * (2 ** n - 1);
  }
}
function level(target, b, amount,s) {
  amount = budget(amount);
  const x = amount / b;
  let n =
    target === 'encore'
      ? Math.floor(Math.sqrt(x))
      : target === 'tour'
        ? Math.floor(Math.cbrt(x))
        : target === 'school'
          ? x < 1
            ? 0
            : Math.floor(Math.log(x) / Math.log(scale[2])) + 1
          : Math.floor(Math.log2(1 + amount / 6));
  if (n && threshold(target, b, n,s) > amount) n--;
  if (threshold(target, b, n + 1,s) <= amount) n++;
  return n;
}
function award(s, target, n) {
  if (!n) return 0;
  if (target === 'tour') return (n * (n + 1)) / 2;
  if (target === 'school' && !s.apprentices) return 5;
  // Surpassing the founding class in one return earns two extra helpers.
  if (target === 'school' && s.kitchen && s.apprentices===5 && n>5) return n+2;
  return n;
}
function ready(s, target, job) {
  switch (target) {
    case 'encore':
      return s.completed >= 1;
    case 'tour':
      return s.completed >= (s.solo ? 1 : 2) && s.applause > 0;
    case 'school':
      return s.completed >= (s.solo ? 1 : s.pair ? 2 : 3) && s.bookings > 0;
    case 'open':
      return s.apprentices > 0 && job <= s.completed;
  }
}
const perMinute = (gain, age) => (age > 0 ? (60 * gain) / age : 0);

// Freeze the current production rate. Compare cashing out now with each
// future threshold, including elapsed time. Marginal cost per reward rises
// in all four schedules, so stop at the first decline.
function forecast(s, target, speed, job) {
  const open = target === 'open';
  const c = open ? s.jobs[job - 1].rehearsal : s[target];
  const gross = open ? c.points : c.gross,
    b = open ? openingPrice(c) : base(s, target);
  const n = level(target, b, gross,s);
  const at = (k) => {
    const gain = award(s, target, k);
    const amount = k === n ? gross : threshold(target, b, k,s);
    const seconds = k === n ? 0 : speed > 0 ? (amount - gross) / speed : null;
    return { amount, gain, seconds, perMinute: seconds === null ? null : perMinute(gain, c.age + seconds) };
  };
  const now = at(n),
    next = at(n + 1);
  let peak = now.gain && budget(now.perMinute) >= next.perMinute ? now : next;
  if (speed > 0 && peak === next) {
    for (let k = n + 2; ; k++) {
      const candidate = at(k);
      if (candidate.perMinute <= budget(peak.perMinute)) break;
      peak = candidate;
    }
  }
  const eligible = ready(s, target, job);
  return {
    ready: eligible,
    canReset: eligible && now.gain > 0 && (!open || budget(s.echoes)>=partEchoes(s,job)),
    // A missing prerequisite must not turn a funded first Tour into a
    // demand for several bookings.
    requirement:threshold(target,b,target==='tour'&&!eligible?1:Math.max(1,n),s),
    now,
    next,
    peak,
    bestPerMinute: Math.max(c.peak, now.perMinute),
  };
}

// Attribute each receipt at the same weights used for the income display.
// Only older saves need an estimate of the historical split.
export function partShares(s){
  const weights=s.jobs.map(j=>j.take?Math.max(0,Math.log(earningFactor(j))):0);
  const sum=weights.reduce((a,b)=>a+b,0);
  return weights.map((w,i)=>sum?w/sum:Number(!i));
}
// Kitchen and returning theatre saves use the same receipt ledger. Bare
// pre-theatre simulations keep their historical control economy.
const tracksReceipts=s=>s.kitchen || s.theatre;
export const partEchoes=(s,job)=>tracksReceipts(s)?Math.ceil((s.jobs[job-1].earnedEchoes??0)*.005):s.echoes*partShares(s)[job-1];
export function openings(s){
  let cost=0,sparks=0,gain=0;
  const ready=[],before=s.perSecond??rate(s);
  const jobs=s.jobs.map(j=>{
    const r=j.rehearsal,n=level('open',openingPrice(r),r.points),price=partEchoes(s,j.job);
    if(!s.apprentices || !j.take || !n || price>budget(s.echoes))return j;
    cost+=price;sparks+=r.points;gain+=n;ready.push(j.job);
    return {...j,rehearsal:{...r,record:r.record+n}};
  });
  return {jobs:ready,cost,sparks,gain,ratio:before?rate({...s,jobs})/before:1,affordable:cost<=budget(s.echoes)};
}
// Price the exact cheapest-first basket on a private wallet. Repeat the
// School marginal rule from an empty plan so occupied posts can compete.
export function gains(s,canBuy,canOpen){
  const before=rate(s),rows=[];
  const add=(to,page,after,plan,n)=>{
    if(after>before*1.000000001)rows.push({to,page,gain:after-before,n,key:JSON.stringify(plan)});
  };
  if(canOpen && s.apprentices){
    const batch=openings(s);
    if(batch.affordable)add('openAll','parts',before*batch.ratio,batch.jobs,batch.jobs.length);
  }
  if(s.apprentices){
    const places=bestPlaces(s);
    add('placeBest','school',rate({...s,places}),places);
  }
  if(canBuy){
    const c={...s,gear:{...s.gear},purchases:{...s.purchases??s.gear}};
    for(let k;(k=cheapest(c)) && buy(c,k,1);){}
    add('buyAll','stage',rate(c),[s.gear,c.gear]);
  }
  return rows.sort((a,b)=>b.gain-a.gain);
}
export const bestPlaces=s=>seatPlan({...s,places:levels()}).places;
export function cheapest(s){
  let item,price=Infinity;
  for(const k of items){
    const cost=priceOf(s,k);
    if(cost<price && cost<=budget(s.echoes)){price=cost;item=k;}
  }
  return item;
}
function reset(s, target, job, venue = s.venue === 'kitchen' ? 'loft' : s.venue, specialty = s.focus) {
  if (target === 'tour' && !venues.includes(venue)) return false;
  if (target === 'school' && (!isJob(specialty) || specialty > s.completed)) return false;
  if (!ready(s, target, job)) return false;
  if (target === 'open') {
    const j = s.jobs[job - 1],
      amount = level('open', openingPrice(j.rehearsal), j.rehearsal.points);
    if (!amount || budget(s.echoes)<partEchoes(s,job)) return false;
    publish(j, amount);
    resetNight(s);
    startBurst(s);
    s.echoes=Math.max(0,s.echoes-partEchoes(s,job));
    return true;
  }
  const gain = award(s, target, level(target, base(s, target), s[target].gross,s));
  if (!gain) return false;
  const earlyReset = firstSeason(s), origin=rate(s), liveBefore=liveFactor(s);
  delete s.classRig;
  delete s.tourRate;
  if (target==='school' && earlyReset) s.classRig=2200;
  s[target + 's']++;
  resetNight(s);
  startBurst(s);
  if(target==='encore' && s.encores===1)s.stars+=2;
  s.echoes = 0;
  // The audience has to learn the new show. Pay the full applause
  // after the first receipts, whether earned by hand or by the company.
  // A small repeat spends some of the invitations saved for the first
  // tour. A double bow keeps them all. Never undo an earned tour.
  if (earlyReset && target==='encore' && s.encores>=3 && !s.tours && gain===1 &&
      s.tour.gross<threshold('tour',base(s,'tour'),1,s)) s.tour.gross-=Math.min(3500,s.tour.gross/4);
  const audienceFactor=s.rebuild?.factor;
  delete s.rebuild;
  delete s.packed;
  if (earlyReset && target==='tour') {
    // Extra bows carry more applause into the tour. Price the school once
    // at departure. A purchase on tour never moves an existing goal.
    const scale=s.listeners ? 2000+125*Math.max(0,Math.min(4,s.encores-1)) : 3500;
    s.founding ??= Math.max(48000,s.school.gross+Math.max(26000,origin*scale));
  }
  if (target==='school') delete s.founding;
  if (target!=='encore') {
    delete s.followers;
    delete s.converted;
    delete s.ovation;
    delete s.liveCarry;
    if (target==='school') delete s.packed;
  } else if (s.kitchen || s.theatre) {
    const previous=factors(s);
    // After school the gear table is additive. Preserve its current
    // contribution once. Multiplying all future purchases by every
    // earlier rig would compound the same equipment repeatedly.
    if (!earlyReset && s.encores<=6) {
      const lasting=factors({...s,converted:0,gear:levels()}).equipment;
      s.converted=Math.max(0,previous.equipment-lasting);
    }
    const retained=factors({...s,gear:levels()}).equipment;
    // Repeated automatic bows during a tour cannot roll an entire
    // multiplicative shop into the next shop at every company beat.
    const transfer=previous.equipment/retained;
    const full=(audienceFactor??previous.applause)*(earlyReset && s.tours ? 1 : transfer);
    const n=s.encores;
    const lift=(n<=2 || earlyReset && s.tales && !s.tours ? .1*Math.min(3,gain) : [.10,.38,.72][Math.min(3,gain)-1]) /
      (1+Math.max(0,n-6)**2);
    if (n<=6) {
      s.ovation=Math.max(1+2*share(s.applause+gain,3),full*(1+lift));
      if (earlyReset) s.liveCarry=Math.min(1.4,liveBefore);
      const factor=full*.72;
      const speed=rate({...s,gear:levels(),ovation:factor});
      s.rebuild={factor, target:speed*(n<3 ? 36+9*n : gain>1 ? 52 : 78)};
    } else if (s.ovation) s.ovation+=2*(share(s.applause+gain,3)-share(s.applause,3));
  }
  s.gear = target==='encore' && s.kitchen
    ? Object.fromEntries(items.map(k=>[k,keptLevels(s.gear[k],s.lasting[k])])) : levels();
  s.encore = cycle();
  if (target === 'encore') {
    s.applause += gain;
    // On tour a full house used to pay for a new Bow in seconds.
    // Price the next +1 in fresh receipts, including live performances.
    if (s.tours) s.encore.minimum=Math.max(base(s,'encore'),Math.ceil(origin*(s.kitchen && s.apprentices===5?360:60)));
    s.job = Math.max(s.job, 2);
  } else {
    s.applause = 0;
    s.tour = cycle();
    if (target === 'tour') {
      if (s.solo || s.pair) s.auto.encore = s.auto.tour = true;
      s.venue = venue;
      s.bookings += gain;
      s.job = Math.max(s.job, 3);
      if(s.kitchen) s.tourRate=rate(s);
    } else {
      s.bookings = 0;
      s.school = cycle();
      s.classes.push({ job: specialty, size: gain });
      s.apprentices += gain;
      for (const j of jobs) if (j.school && s.apprentices >= j.school) s.job = j.job;
      audience(s);
    }
    // The first move of each kind carries a returning audience, additive
    // so it cannot multiply a new rig. Fill the house by earning receipts.
    if(earlyReset && s[target+'s']===1 && origin>0 && rate(s)>0) {
      s.followers=Math.max(0,1.18*origin*(target==='tour' && venue==='square'?1.2:1)/rate(s)-1);
      s.ovation=1;
      s.rebuild={factor:.7,target:rate(s)*.7*160};
    }
  }
  return true;
}

export function bowQuote(s) {
  const q=quote(s,'encore',s.focus,true);
  return q && {...q,target:q.rebuildTarget,seconds:q.rebuildSeconds,applause:q.multiplier,gross:s.encore.gross,bird:s.job===1};
}
function order(s, a) {
  const { target, job, when, value } = a;
  if (target === 'open') {
    if (!isJob(job) || !ready(s, target, job)) return false;
  } else if (target === 'school') {
    if (!s.schools) return false;
  } else if (!['encore', 'tour'].includes(target) || !s.auto[target]) return false;
  const key = target === 'open' ? 'open' + job : target;
  if (when === 'off') {
    delete s.orders[key];
    return true;
  }
  if (!['peak', 'gain', 'fall'].includes(when)) return false;
  if (when === 'gain' && (!Number.isSafeInteger(value) || value < 1)) return false;
  if (when === 'fall' && (!unit(value) || !value)) return false;
  s.orders[key] = { when, value: when === 'peak' ? 1 : value };
  return true;
}

function settle(s, target, c, job, onReset, defer, peak) {
  const open = target === 'open',
    rule = s.orders[open ? 'open' + job : target];
  const gross = open ? c.points : c.gross;
  const gain = award(s, target, level(target, open ? openingPrice(c) : base(s, target), gross,s));
  if (!gain || !ready(s, target, job)) return false;
  const rpm = perMinute(gain, c.age);
  c.peak = Math.max(c.peak, rpm);
  if (!rule) return false;
  if (rule.when === 'gain' && gain < rule.value) return false;
  if (rule.when === 'fall' && rpm > budget(c.peak * rule.value)) return false;
  if (rule.when === 'peak' && !(open ? openingWorth(s,s.jobs[job-1],gain) : peak()===target))return false;
  if (defer?.(target,job)) return true;
  return applyOrder(s,target,job,onReset);
}

// Forecasts share job objects with the caller. Only an actual third Bow
// may teach from the best marks recorded in the first two runs.
function performReset(s,type,job,venue,specialty){
  if(!reset(s,type,job,venue,specialty))return false;
  if(type==='encore' && s.encores===3 && s.mix!==false){
    for(const j of s.jobs)if(j.student && j.passages)combinePassages(j);
  }
  return true;
}

// The trigger was observed on the beat. Recheck eligibility after higher
// priority orders, which may already have spent this balance.
export function applyOrder(s,target,job,onReset) {
  if(!s.orders[target==='open'?'open'+job:target] || !ready(s,target,job))return false;
  if(target!=='open' && s.orders[target].when==='peak' && peakTarget(s)!==target)return false;
  const from=onReset && rate(s), prior=onReset && structuredClone(s);
  const changed=performReset(s, target, job);
  if (changed) onReset?.(s,target,from,job,prior);
  return changed;
}

function closeBeat(s, onReset, defer) {
  audience(s);
  if (s.apprentices) {
    for (const j of s.jobs) {
      if (!j.take) break;
      const r = j.rehearsal;
      settle(s, 'open', r, j.job,onReset,defer);
    }
  }
}

// Pick the smallest price per extra echo/second. Reprice after every level,
// including the effect of the screen on all published records.
function activeBuyer(s,k){return s.auto[k] && !s.paused[k];}
export const buyerOn=s=>items.some(k=>activeBuyer(s,k));
// Hold purchases only for a repeat that would fire within a minute at this
// income. A funded repeat that the pay or rebuild test refuses holds nothing.
const fundedSoon=(s,k,speed)=>s.orders[k]?.when==='peak' && ready(s,k) &&
  budget(s[k].gross+60*speed)>=threshold(k,base(s,k),1,s);
function firesSoon(s,k,speed){
  if(!fundedSoon(s,k,speed))return false;
  const ahead={...s};
  for(const n of layers)ahead[n]={...s[n],gross:s[n].gross+60*speed,age:s[n].age+60};
  return peakTarget(ahead)===k;
}
export const waitingForBow=(s,speed=rate(s))=>firesSoon(s,'encore',speed);
export function payback(price,delta){return delta>0?price/delta:Infinity;}
function reserve(s){
  let goal=0;
  for(const j of s.jobs)if(j.take && s.apprentices && j.rehearsal.points>=openingPrice(j.rehearsal))
    goal=Math.max(goal,partEchoes(s,j.job));
  if(items.includes(s.propGoal))goal=Math.max(goal,priceOf(s,s.propGoal));
  return goal*.1;
}
function switchDelay(s,k,policy=1){
  if(k==='encore' && s.kitchen && !s.bookings && !s.applause && s.schools)return 240;
  return k==='tour' || k==='encore' && !s.applause && s.bookings ? 120*policy : 0;
}
// Freeze the current income, like the receipt forecasts. Look for the
// first award that passes the same pay and switch tests as advice. During
// recovery, only the price and pay tests matter for the next Auto purchase:
// never project another reset within a reset.
export function resetHorizon(s,speed=rate(s),projecting=false){
  let seconds=Infinity,target;
  for(const k of s.bowFirst?layers:['school','tour','encore']){
    if(!ready(s,k))continue;
    const cycle=s[k],cost=base(s,k),delay=Math.max(0,switchDelay(s,k)-s.encore.age);
    const span=Math.min(7200,seconds);
    const end=level(k,cost,cycle.gross+speed*span,s);
    if(!end || delay>=seconds)continue;
    let n=Math.max(1,level(k,cost,cycle.gross,s));
    const test=i=>{
      const gross=Math.max(cycle.gross,threshold(k,cost,i,s));
      const at={...s,[k]:{...cycle,gross}};
      const job=Math.min(s.completed,s.focus);
      const q=resetTerms(at,k,job);
      const progress=isMilestone(at,k);
      if(!q || q.sameProps<q.before*(progress?1:1.15))return Infinity;
      let t=Math.max(delay,(gross-cycle.gross)/speed);
      if(!projecting && (progress?q.after<q.before:q.after<=q.before)){
        const time=recoverySeconds(q.copy,q.before);
        if(time==null)return Infinity;
        t=Math.max(t,time+1-cycle.age);
      }
      return t;
    };
    // More applause can eliminate a slow rebuild. Compare the time to
    // fund a larger award even when the current one eventually qualifies.
    const funded=i=>Math.max(delay,(threshold(k,cost,i,s)-cycle.gross)/speed);
    let t=test(n);
    if(n<end && t>funded(n+1) && Number.isFinite(test(end))){
      let hi=end;
      while(hi-n>1){
        const mid=Math.floor((hi+n)/2),at=test(mid);
        t=Math.min(t,at);
        if(at<=funded(mid))hi=mid;else n=mid;
      }
      t=Math.min(t,test(hi));
    }
    if(t<seconds && t<=7200){seconds=t;target=k;}
  }
  return {target,seconds,limit:target?Math.max(600,seconds):7200};
}
// Use the same limits and guards to schedule a tick and to spend at it.
function buyer(s,speed,span=0,projecting=false){
  const reserved=s.kitchen?reserve(s):0,wallet=budget(s.echoes+span*speed);
  let best,shortest=Infinity,price=Infinity,horizon,saving,rig;
  for(const k of items){
    if(!activeBuyer(s,k))continue;
    const cost=priceOf(s,k);
    if(cost>wallet)continue;
    if(cost+reserved>wallet){saving??='goal';continue;}
    rig??={...s.gear};
    rig[k]++;
    const to=tempo(s)*factors(s,false,rig),seconds=payback(cost,to-speed);
    rig[k]--;
    if(best && seconds>=shortest && (!span || cost+reserved>=price))continue;
    if(s.kitchen){
      if(seconds>600 && (seconds>7200 || seconds>(horizon??=resetHorizon(s,speed,projecting)).limit)){
        saving=horizon?.target??'slow';continue;
      }
      const blocked=!projecting && ['encore','tour'].find(n=>!fundedSoon(s,n,speed) && firesSoon(s,n,to));
      if(blocked){saving=blocked;continue;}
    }
    price=Math.min(price,cost+reserved);
    if(!best || seconds<shortest){best=k;shortest=seconds;}
  }
  // Keep the 0.44.4 holds. Funding alone never reserves a purchase.
  if(best && !projecting){
    if(waitingForBow(s,speed))return {saving:'encore'};
    if(s.kitchen && firesSoon(s,'tour',speed))return {saving:'tour'};
  }
  return {best,price,saving:best?undefined:saving,seconds:horizon?.seconds};
}
export function autoHold(s){
  const speed=rate(s),{saving,seconds}=buyer(s,speed);
  if(!saving)return;
  if(!layers.includes(saving))return {saving};
  const t=seconds??(threshold(saving,base(s,saving),1,s)-s[saving].gross)/speed;
  return {saving,minutes:Math.max(0,Math.ceil(t/60))};
}
export function buyProps(s,onPurchase,projecting=false){
  const {best}=buyer(s,rate(s),0,projecting);
  if(!best)return false;
  const price=priceOf(s,best);
  if(!buy(s,best,1))return false;
  onPurchase?.(best,s.gear[best],price,s);
  return true;
}
function nextBuy(s,speed,span,projecting){
  const period=periodOf(s), first=period-(s.autoElapsed??0);
  if(span+1e-8<first)return Infinity;
  if(!items.some(k=>activeBuyer(s,k) && priceOf(s,k)<=budget(s.echoes+speed*span)))return Infinity;
  if(span<first+period)return first;
  const {price}=buyer(s,speed,span,projecting);
  if(!Number.isFinite(price)){
    const last=first+period*Math.floor((span-first+1e-8)/period);
    return last>=span-1e-8?last:Infinity;
  }
  const due=price<=budget(s.echoes)?0:(price/(1+1e-10)-s.echoes)/speed;
  return first+period*Math.max(0,Math.ceil((due-first-1e-8)/period));
}
function wind(s,seconds){
  const phase=((s.autoElapsed??0)+seconds)%periodOf(s);
  s.autoElapsed=phase<1e-8 || phase>periodOf(s)-1e-8 ? 0 : phase;
}
function nextOrder(s,speed,span){
  const next=Math.floor(s.pulse)+1-s.pulse;
  if(span+1e-8<next)return Infinity;
  let due=Infinity;
  for(const k of layers)if(s.orders[k]?.when==='peak' && ready(s,k)){
    const cycle=s[k],b=base(s,k),n=level(k,b,cycle.gross,s);
    let target=1;
    // Within one stable span no prop, lesson, audience or rebuild can
    // change. If equal props still lose, only a new award can help.
    // Sample the first eligible second to retain the measured peak.
    if(s.kitchen && span>2 && n && cycle.peak>=perMinute(award(s,k,n),cycle.age)){
      const switchIn=switchDelay(s,k)-s.encore.age;
      if(switchIn>0){due=Math.min(due,switchIn);continue;}
      const q=resetTerms(s,k,Math.min(s.completed,s.focus));
      if(q && q.sameProps<q.before*(isMilestone(s,k)?1:1.15))target=n+1;
      else if(q && q.after<=q.before){
        // An unaffordable rebuild needs another award or a change in pay.
        // A viable one also becomes eligible as the cycle ages.
        const time=recoverySeconds(q.copy,q.before);
        if(time==null || time>=cycle.age){
          target=n+1;
          if(time!=null)due=Math.min(due,time-cycle.age+1e-8);
        }
      }
    }
    due=Math.min(due,(threshold(k,b,target,s)-budget(cycle.gross))/speed);
    if(s.kitchen && k!=='encore')due=Math.min(due,BEAT-cycle.age%BEAT);
  }
  return due>span+1e-8 ? Infinity : next+Math.max(0,Math.ceil(due-next-1e-8));
}
function automate(s,onReset,defer,beat){
  // Legacy custom orders retain their original five-minute sampling.
  const priority=s.bowFirst?layers:['school','tour','encore'];
  // Until one order fires, every candidate sees the same company.
  let choice;
  const peak=()=>choice??=(peakTarget(s)??false);
  for(const target of priority){
    if(!beat && s.orders[target]?.when!=='peak')continue;
    if(settle(s,target,s[target],undefined,onReset,defer,peak))break;
  }
}

function receive(s, income, live = false, debut) {
  if (live) s.personal = (s.personal ?? 0) + income;
  // Before signing there is no share of passive income. Credit a
  // debut to the part that earned it, exactly once.
  if(tracksReceipts(s) && income && debut && !debut.take){
    debut.earnedEchoes=(debut.earnedEchoes??0)+income;
  }else if(tracksReceipts(s) && income){
    const shares=s[cast]?.shares??partShares(s);
    for(let i=0;i<s.completed;i++){
      const j=s.jobs[i];
      j.earnedEchoes=(j.earnedEchoes??0)+income*shares[i];
    }
  }
  s.echoes += income;
  s.lifetime += income;
  for (const name of layers) s[name].gross += income;
  if (s.rebuild && budget(s.encore.gross)>=s.rebuild.target) delete s.rebuild;
}

const noLessons=Object.freeze([]);
// After a Tour the next Bow adds at least 50% at equal equipment.
// Bound the biggest possible audience up to the crossing. With no
// learning or rebuild, prices stay fixed and that bound applies to
// every marginal purchase too. No affordable level can change the rate
// if even that audience cannot repay one by the Bow.
function stalled(s,before,speed,seconds){
  if(!s[cast] || !s.kitchen || !s.schools || !s.bookings || s.applause ||
    s.encores<6 || s.rebuild || s.ovation || !s.tourRate || s.apprentices<9 || s.lifetime<19)return false;
  const upper={...s,lifetime:s.lifetime+seconds*before};
  audience(upper);
  const now={...s};
  audience(now);
  upper.familiarity=Math.max(s.familiarity,now.familiarity);
  if(!s.encore.gross){
    // Bound the price by the fractional gain times the larger of
    // ten minutes of income at the crossing and one Bow.
    // Other props dilute each item's fractional gain, so price it alone.
    const limit=Math.max(600*before,base(s,'encore'));
    upper.gear={...s.gear};
    for(const k of items)if(activeBuyer(s,k)){
      const test={...s,gear:{...levels(),[k]:s.gear[k]}};
      let from=rate(test);
      while(test.gear[k]<100){
        const cost=priceOf(test,k);
        test.gear[k]++;
        const to=rate(test);
        if(cost>budget(limit*(to/from-1)))break;
        from=to;
        upper.gear[k]++;
      }
      if(test.gear[k]>=100)return false;
    }
    return budget(rate(upper))<before;
  }
  const high=rate(upper);
  if(high>=before-1e-8)return false;
  const limit=Math.max(600*high,base(s,'encore')-s.encore.gross);
  for(const k of items)if(activeBuyer(s,k)){
    const to=factors(s,false,{...s.gear,[k]:s.gear[k]+1});
    if(priceOf(s,k)<=budget((to/speed-1)*limit))return false;
  }
  return true;
}
function advance(s, seconds, onPurchase, onReset, defer, manual=false, untilRate, projecting=false) {
  if (!validSeconds(seconds) || !s.completed || (s.kitchen && !s.jobs[0].student)) return s;
  let learners=0;
  for(let i=0;i<s.jobs.length;i++){
    const student=s.jobs[i].student;
    if(student && student.target-student.quality>1e-8)learners|=1<<i;
  }
  while (seconds > 0) {
    const remaining = BEAT - s.pulse;
    const next = learners ? 6 - (s.pulse % 6) : remaining;
    const single = s.kitchen && s.lifetime < 19;
    const crowd = s.kitchen && !s.encores && !s.jobs[0].rehearsal.you.beats && s.lifetime<300;
    const speed=rate(s);
    const edge = single ? (Math.floor(s.lifetime) + 1 - s.lifetime) / speed : crowd ? (300-s.lifetime)/speed : Infinity;
    const rebuilt=s.rebuild ? (s.rebuild.target-s.encore.gross)/speed : Infinity;
    const span=Math.min(seconds,remaining,next,edge,rebuilt,s.burstLeft??Infinity);
    const active=buyerOn(s);
    if(projecting && seconds>BEAT && (!s.encore.gross||!s.burstLeft) && stalled(s,untilRate,speed,seconds))break;
    const purchase=active?nextBuy(s,speed,span,projecting):Infinity;
    const due=manual?Infinity:nextOrder(s,speed,span);
    const dt=Math.min(span,due,purchase);
    if(active)wind(s,dt);
    const closes = dt >= remaining - 1e-8;
    const income = dt * speed;
    s.work += dt;
    s.pulse += dt;
    receive(s, dt === edge ? (single ? Math.floor(s.lifetime)+1 : 300) - s.lifetime : income);
    if (dt >= next - 1e-8 && learners) {
      s.pulse = Math.round(s.pulse / 6) * 6;
      for(let i=0;i<s.jobs.length;i++){
        if(!(learners & (1<<i)))continue;
        const student=s.jobs[i].student;
        if (student.target - student.quality <= 1e-8){learners&=~(1<<i);continue;}
        learn(student, noLessons, 6);
        student.phrase = (student.phrase + 1) % 101;
      }
    }
    for (const name of layers) s[name].age += dt;
    if (s.apprentices) {
      for (const j of s.jobs) {
        if (!j.take) break;
        const placed=s.places[jobs[j.job-1].id]??0;
        practice(j, s.seed, dt, 0, s.kitchen?contribution(placed):placed);
      }
    }
    seconds -= dt;
    if(dt>=purchase-1e-8 && rebuilding(s)){
      while(buyProps(s,onPurchase,projecting)){}
    }else if(dt>=purchase-1e-8)buyProps(s,onPurchase,projecting);
    spendTime(s,dt);
    if (closes) {
      if (seconds < 1e-8) seconds = 0;
      s.pulse = 0;
      closeBeat(s, onReset,defer);
    }else if(dt>=due-1e-8)s.pulse=Math.round(s.pulse);
    if(!manual && (closes || dt>=due-1e-8))automate(s,onReset,defer,closes);
    if(untilRate!=null && rate(s)>untilRate)break;
  }
  return s;
}
export const step = advance;
// During a modelled show the player accepts orders at visit boundaries.
// Keep the normal prop clock and reservation without resampling advice.
export const managedStep=(s,t)=>advance(s,t,undefined,undefined,undefined,true);
// One continuous absence. A page may settle it in more than one piece.
export const WATCH_TOUR = 1;
export function awayLimit(s) {
  if (s.tours < WATCH_TOUR) return 0;
  const lights=s.watchLights??0;
  return 60*[30,60,120,180,240,360,480,600,720,960,1440][lights];
}
export function offline(s, seconds, onPurchase, onReset, defer, coverage=awayLimit(s), clock={}) {
  if (!validSeconds(seconds)) return s;
  // A standing Bow or Tour authorizes the same recommendation while
  // away. School and Opening night still need their visible countdown.
  const saved=s.orders;
  const repeat=k=>k==='encore'||k==='tour';
  s.orders=Object.fromEntries(Object.entries(saved).filter(([k,r])=>repeat(k)||r.when!=='peak'));
  const paid=Math.min(seconds,coverage);
  // Replicate the visible three-second lead time at the same one-second
  // decision points. A quick reload cannot silently accept a pending Bow.
  function wait(k,j){
    if(clock.paused)return true;
    if(!repeat(k)||saved[k]?.when!=='peak')return defer?.(k,j);
    if(clock.pending!==k){clock.pending=k;clock.at=s.work;}
    if(s.work-clock.at<3-1e-8)return true;
    clock.pending=undefined;
    return false;
  }
  try{advance(s,paid,onPurchase,onReset,wait,clock.paused);}
  finally{s.orders=saved;}
  // Outside watch coverage income stops, but the buyer can still spend
  // money already earned. Never award another tick merely for reloading.
  if(seconds>paid){
    let rest=seconds-paid;
    if(rebuilding(s)){
      const elapsed=Math.min(rest,s.burstLeft);
      if(buyerOn(s)){
        if(elapsed+(s.autoElapsed??0)>=1-1e-8)while(buyProps(s,onPurchase)){}
        wind(s,elapsed);
      }
      spendTime(s,elapsed);rest-=elapsed;
    }
    if(!buyerOn(s))return s;
    let count=Math.floor(((s.autoElapsed??0)+rest+1e-8)/autoSeconds(s));
    wind(s,rest);
    while(count-->0 && buyProps(s,onPurchase)){}
  }
  return s;
}

function scored({ parts, style }) {
  return (
    Array.isArray(parts) &&
    [2, 3].includes(parts.length) &&
    Array.from(parts).every(unit) &&
    Array.isArray(style) &&
    style.length >= 1 &&
    style.length <= 4 &&
    Array.from(style).every((x) => Number.isFinite(x) && Math.abs(x) <= 1)
  );
}

function record(s, a) {
  const { job, parts, style } = a;
  if (!isJob(job) || (job===7 && invitations(s)<8) || job > Math.min(s.job, s.completed + 1) || !scored(a)) return false;
  const j = s.jobs[job - 1];
  const low = Math.min(...parts);
  const taught = !s.completed && job === 1 && a.taught === true;
  const quality = low || taught || a.archive && j.take ? takeQuality(parts) : 0;
  const take = { id: ++j.attempts, parts: [...parts], style: [...style], quality };
  j.last = take;
  if(!a.scoredByPage)rememberScore(j,Math.round(100*scriptQuality(job,take)));
  if(a.archive && j.take){
    take.source=a.archive;
    if(a.miss)take.miss=true;
  }
  if (!quality && !taught && !take.source) return true; // A valid scored miss. Never replace a take or start the next job.
  if(job===1 && parts.length===3 && moonScore(parts)>=90)j.mastered=true;
  j.takes.push(take);
  j.best = Math.max(quality, j.best);
  if (!j.take) {
    if(tracksReceipts(s))j.earnedEchoes??=0;
    j.take = take;
    // Each part adds exactly one personal record row to the Book.
    s.stars++;
    if(a.pending && job>1)j.pending=true;
    s.completed = job;
    s.focus = job;
    s.reveals.push(job);
    audience(s);
  }
  adoptBest(s);
  trimBook(j);
  return true;
}

function spend(s, item) {
  if (item==='props' || !Object.hasOwn(licenses, item) || s.auto[item] || s.stars < licenses[item]) return false;
  if (item==='encore' ? !s.encores : layers.includes(item) && !s.tours) return false;
  s.stars -= licenses[item];
  s.auto[item] = true;
  if(layers.includes(item))order(s,{target:item,when:'peak'});
  return true;
}

// Fix the price of a live second at curtain-up. The kitchen's first few
// individual listeners have the same live value as the full audience.
// Fraction of the full house reached by each size of window audience.
const reachBySize=[0,0,.05,.08,.12,.18,.25,.34,.45,.76,1.25,1.66,2.12];
const audienceRamp=s=>reachBySize[listeners(s)];
export function liveReach(s){
  if(!s.kitchen || !s.listeners || s.tours || s.schools)return 1;
  if(s.encores>1)return .40;
  // A staffed first hall gets a fixed minimum audience instead of
  // charging today for purchases the buyer might make during the show.
  return s.encores ? Math.max(buyerOn(s)?1.28:.84,audienceRamp(s)) : audienceRamp(s);
}
// No orders in a projection. Copy the clocks, stocks, learning and wallet
// mutated by step and production. Recordings and choreography stay read-only.
function projection(s){
  const out={...s,orders:{},gear:{...s.gear},jobs:s.jobs.map(j=>{
    const r=j.rehearsal;
    return {...j,student:j.student&&{...j.student,style:{...j.student.style}},
      rehearsal:{...r,helper:{...r.helper},you:{...r.you},stocks:{...r.stocks}}};
  })};
  if(s.purchases)out.purchases={...s.purchases};
  for(const k of layers)out[k]={...s[k]};
  return out;
}
export function liveUnit(s,mode='production') {
  // Keep the original audience on the first bow. Once a class is
  // teaching, its live audience can use the settled applause immediately.
  const show=mode==='production' && s.kitchen;
  const keep=show && s.encores===1 && s.rebuild && firstSeason(s);
  // Lock the same rig for both multipliers. Projecting Auto's next 78 s
  // priced future gear at today's live factor and could penalize buying now.
  const audience=rate(show && s.schools && s.rebuild ? {...s,rebuild:undefined} : s);
  const unit=audience*liveFactor(s)/(keep ? .72 : 1);
  if(show && s.listeners && !s.tours && !s.schools && unit){
    // Applause guarantees a minimum house after the first bow.
    // Repeated bows fill the same hall until the first tour.
    return unit*liveReach(s)*1.46/tempo(s);
  }
  if(mode!=='production' || !firstSeason(s) || s.encores || !unit) return unit;
  return unit*1.51*1.46/tempo(s);
}
// Price the work, never a menu, a pause, a slow release or time away.
// Use the same quote for the prop and the receipt. The cheapest upgrade
// contributes at most one more second of income per scored second.
// Use actual idle earnings where the host has them. A simulation or a
// button estimate with no elapsed interval uses the current rate.
// Only these inputs can change the value of the same performance.
// The company itself keeps earning and learning during the take.
// One middle-score show every two minutes. Project the actual tuition
// schedule, including relief at each five-minute boundary.
export function schoolPace(s,v){
  const speed=v.perSecond+showQuote(s,showWork(Math.max(1,s.completed),75)).bonus/120;
  const school={...s.school},future={...s,school};
  let seconds=0;
  for(let n=0;n<=45;n++){
    school.age=s.school.age+seconds;
    const due=(base(future,'school')-school.gross)/speed;
    const next=(Math.floor(school.age/BEAT)+1)*BEAT-s.school.age;
    if(due<=next || n===45){seconds=Math.max(seconds,due);break;}
    seconds=next;
  }
  const tours=Math.ceil(Math.max(0,seconds*speed-s.tour.gross)/Math.max(1,base(s,'tour')));
  return {minutes:Math.max(1,Math.ceil(seconds/60)),tours:Math.max(s.bookings?0:1,tours)};
}
export function trickFee(s,job){
  return Math.ceil(showQuote(s,showWork(job)).bonus/5);
}
export function terms(s,job,mode){
  return {...(mode==='trick'?{fee:trickFee(s,job)}:{}),gear:{...s.gear},level:s.jobs[job-1].rehearsal.level,
    rate:mode==='production'?liveUnit(s):mode==='trick'?liveUnit(s,'trick'):rate(s)};
}
export function atStart(s,job,t){
  if(!t || !items.every(k=>Number.isSafeInteger(t.gear?.[k]) && t.gear[k]>=0 && t.gear[k]<=100) ||
     !Number.isInteger(t.level) || t.level<0 || t.level>milestones.length ||
     !Number.isFinite(t.rate) || t.rate<0 || t.rate>Number.MAX_SAFE_INTEGER)return s;
  const jobs=s.jobs.slice(),j=jobs[job-1];
  jobs[job-1]={...j,rehearsal:{...j.rehearsal,level:t.level}};
  return {...s,gear:t.gear,jobs};
}
export function practiceQuote(s,seconds,quality,idle=rate(s)*seconds) {
  const base=tellingQuote(s,{lesson:true,quality});
  const floor=base.skill ? Math.ceil(idle*(.5+base.score/100)) : 0;
  return {...base,floor,bonus:Math.max(base.bonus,floor)};
}
export function pay(s, mode, seconds, value, openingRate = 0, cheers = false) {
  if (!(value > 0) || !validSeconds(seconds)) return 0;
  if(mode==='take')return practiceQuote(s,seconds,value).bonus;
  const speed = openingRate>0 ? openingRate : liveUnit(s,mode);
  const price = Math.min(...items.map((key) => priceOf(s,key)));
  if (mode !== 'production') return speed * seconds * (2 + 2 * value);
  const multiple = 4.45 + 2.65 * share(value, 30) + (s.kitchen ? 0 : share(price, speed * 300));
  // Until the first bow it is the child's live show that fills the room.
  return speed * (Math.min(300, seconds) * multiple + (cheers ? 48 : 0));
}

// Invalid actions return false and leave the previous show intact.
// The hand game supplies score parts. It must give a missed requirement zero.
export function productionQuote(s, job, seconds, work, streak, openingRate, hard = false) {
  return showQuote(s,{job,seconds,banked:work,streak,openingRate,hard});
}

// Quote a sample, completed sections or a full performance at the same prices.
// Only a completed show supplies an offer. Never include helper income.
export function showQuote(s,work){
  const {job,terms,offer,score}=work;
  const {points,bonus:natural}=tellingQuote(atStart(s,job,terms),{...work,lesson:false});
  const bonus=showPay(natural,job,offer,score);
  return {points,natural,bonus,whole:Math.floor(s.echoes+bonus)-Math.floor(s.echoes)};
}

// A full show earns at least the posted amount in the posted band.
// Work above the floor still pays. A manual bank uses earned work only.
export function showPay(earned,job,offer,score){
  if(!(earned>0) || offer?.job!==job || !Number.isSafeInteger(offer.amount) ||
    !(offer.amount>0 && offer.usual>0 && offer.usual<=100 && score>0 && score<=100))return earned;
  return Math.max(earned,Math.floor(offer.amount*Math.min(1,gradeFor(score)/gradeFor(offer.usual))));
}

// A guided show earns a normal 60-point fee at curtain-up prices. Only
// the wallet changes. The host consumes the once-per-part tutorial flag.
export function guidedPay(s,job,start,idleRate) {
  const work={...showWork(job,60),lesson:false,openingRate:start?.rate,idleRate};
  return Math.ceil(tellingQuote(atStart(s,job,start),work).bonus);
}

const playable=(s,n)=>isJob(n) && n<=Math.min(s.job,s.completed+1) && (n!==7 || invitations(s)===8);
export function act(s, a) {
  if (!a || typeof a !== 'object') return false;
  const { job, item, trick, band } = a;
  const j = isJob(job) && s.jobs[job - 1];
  const type = a.type ?? (a.parts ? 'take' : a.banked != null ? 'production' : trick != null ? 'trick' : '');
  switch (type) {
    case 'take':
      return record(s, a);
    case 'assign': {
      const take = j && j.takes.find((t) => t.id === a.id);
      if (!take) return false;
      if(a.teach || j.student)return false;
      j.take = take;
      return true;
    }
    case 'reveal':
      if (!isJob(job) || job !== s.reveals[0]) return false;
      s.seen = s.reveals.shift();
      return true;
    case 'consolation':
      if(job!==2 || s.job<2 || !s.jobs[0].take)return false;
      receive(s,1,true);
      return true;
    case 'performance': {
      // A scored attempt at the next part can earn echoes before it has a
      // signed take. It must never sign a recording or advance the story.
      const debut = a.mode==='take' && a.partial===true && s.completed>0 &&
        job===s.completed+1 && job<=s.job && (job!==7 || invitations(s)>=8);
      if ((!j?.take && !debut) || !unit(a.quality) || !validSeconds(a.seconds) || !['take', 'trick'].includes(a.mode))
        return false;
      if (a.mode==='take') {
        if(a.idle!==undefined && (!Number.isFinite(a.idle) || a.idle<0))return false;
        receive(s,practiceQuote(atStart(s,job,a.terms),a.seconds,a.quality,a.idle).bonus,true);
        return true;
      }
      if (a.mode==='trick' && (s.kitchen || s.bands[job-1]===3) && !s.jobs[job-1].medalDue) return true;
      if (a.mode==='trick') delete j.medalDue;
      receive(
        s,
        pay(s, a.mode, Math.min(a.seconds,24), a.quality, atStart(s,job,a.terms)===s?0:a.terms.rate), true
      );
      return true;
    }
    case 'guided': {
      if(!j || job>s.job || !s.completed || job>s.completed+1)return false;
      if(a.idle!==undefined && (!Number.isFinite(a.idle) || a.idle<0))return false;
      receive(s,guidedPay(s,job,a.terms,a.idle),true);
      return true;
    }
    case 'production': {
      if (
        (!j?.take && !(a.debut===true && s.completed && job===s.completed+1 && job<=s.job &&
          (job!==7 || invitations(s)>=8))) ||
        !validSeconds(a.seconds) ||
        (a.creditedSeconds !== undefined &&
          (!Number.isFinite(a.creditedSeconds) || a.creditedSeconds < 0 || a.creditedSeconds > a.seconds)) ||
        (a.openingRate !== undefined &&
          (!Number.isFinite(a.openingRate) ||
            a.openingRate < 0 ||
            a.openingRate > Number.MAX_SAFE_INTEGER)) ||
        !Number.isFinite(a.banked) ||
        a.banked < 0 ||
        a.banked > 1e6 ||
        !Number.isSafeInteger(a.streak) ||
        a.streak < 0
      )
        return false;
      const r = j.rehearsal;
      if (a.hard && (job !== 1 || !mastered(s))) return false;
      const {points,bonus}=showQuote(s,a);
      receive(s,bonus,true,j);
      scoreShow(s,j,a);
      if(s.listeners && s.listeners<12 && bonus){
        // A full phrase brings a listener. Short banks can add up too.
        s.appeal=(s.appeal??0)+a.banked;
        if(s.appeal>=6){
          s.listeners=Math.min(12,s.listeners+1);
          s.appeal=0;
        }
      }
      r.points += points;
      r.level = milestones.filter((x) => r.points >= x).length;
      r.you.beats += a.seconds / BEAT;
      r.you.points += points;
      r.bestStreak = Math.max(r.bestStreak, a.streak);
      s.focus = job;
      return true;
    }
    case 'strategy':
      if (!j?.take || !s.schools || !jobs[job - 1].moves.includes(a.move)) return false;
      j.rehearsal.move = a.move;
      s.focus = job;
      return true;
    case 'buy':
      return buy(s, item, a.count ?? 1);
    case 'encore':
    case 'tour':
    case 'school':
      return performReset(s, type, job, a.venue, a.specialty);
    case 'open': {
      if(!isJob(job))return false;
      const before=j.rehearsal.record;
      if(!reset(s,type,job))return false;
      // Count records, including jumps across more than one multiple.
      // Automatic orders and forecasts use reset() directly.
      const earned=(s.recordRemainder??0)+j.rehearsal.record-before;
      s.stars+=Math.floor(earned/5);
      s.recordRemainder=earned%5;
      return true;
    }
    case 'place': {
      if (!s.apprentices || !a.places) return false;
      const places = levels();
      let total = 0;
      for (const key of items) {
        const n = a.places[key] ?? 0;
        if (!Number.isSafeInteger(n) || n < 0) return false;
        places[key] = n;
        total += n;
      }
      for (const { id } of jobs.slice(0, s.completed)) {
        const n = a.places[id] ?? 0;
        if (!Number.isSafeInteger(n) || n < 0) return false;
        if (n) places[id] = n;
        total += n;
      }
      if (Object.keys(a.places).some(k => !items.includes(k) && !jobs.slice(0, s.completed).some(j => j.id === k))) return false;
      if (total > s.apprentices) return false;
      s.places = places;
      return true;
    }
    case 'attempt': {
      if(!s.encores || !playable(s,job) || s.tried)return false;
      s.tried=true;
      s.stars++;
      return true;
    }
    case 'trick': {
      if (
        !s.encores ||
        !playable(s,trick) ||
        !Number.isInteger(band) ||
        band < 1 ||
        band > 3
      )
        return false;
      const old = s.bands[trick - 1];
      if (band <= old) return false;
      s.stars += prizes[band] - prizes[old];
      s.bands[trick - 1] = band;
      if(s.kitchen){
        const fee=a.terms?.fee;
        receive(s,Number.isSafeInteger(fee)&&fee>0?fee:trickFee(s,trick),true);
        delete s.jobs[trick-1].medalDue;
      }else if(band===3)s.jobs[trick-1].medalDue=true;
      return true;
    }
    case 'faster': {
      const tier=s.autoTier??0, price=speedCosts[tier];
      if(!items.some(k=>s.auto[k]) || price==null || s.stars<price)return false;
      const fraction=autoProgress(s);
      s.stars-=price;
      s.autoTier=tier+1;
      s.autoElapsed=fraction*periodOf(s);
      return true;
    }
    case 'props':
      if(!s.encores || items.every(k=>s.auto[k]))return false;
      if(!items.some(k=>s.auto[k])){
        if(s.stars<licenses.props)return false;
        s.stars-=licenses.props;
      }
      for(const k of items){s.auto[k]=true;s.paused[k]=false;}
      return true;
    case 'license':
      if(item==='school' && s.schools<3)return false;
      return spend(s, item);
    case 'buyer':
      if (!items.includes(item) || !s.auto[item] || typeof a.enabled !== 'boolean') return false;
      s.paused[item] = !a.enabled;
      return true;
    case 'lasting': {
      if (!items.includes(item) || s.lasting[item]>=100 || s.stars < priceLasting(s, item)) return false;
      s.stars -= priceLasting(s, item);
      s.lasting[item]++;
      return true;
    }
    case 'order':
      return order(s, a);
    case 'variation':
      if (s.job < 8 || budget(s.echoes) < priceVariation(s)) return false;
      s.echoes = Math.max(0, s.echoes - priceVariation(s));
      s.variations++;
      audience(s);
      return true;
    case 'guest':
      if (!s.schools || !unit(a.strength)) return false;
      s.guest = a.strength;
      return true;
    default:
      return false;
  }
}

// A synchronous render only writes derived job and rehearsal fields.
// Public snapshots still own every nested object.
export function view(s,detach=true) {
  const multipliers = factors(s),
    perSecond = rate(s);
  const forecasts = Object.fromEntries(layers.map((t) => [t, forecast(s, t, perSecond)]));
  const shop = {};
  for (const key of items) {
    const next={...s,gear:{...s.gear,[key]:s.gear[key]+1}};
    const gain=equipmentFor(next)/multipliers.equipment*
      (key==='cloth'?factors(next).records/multipliers.records:1)-1;
    const power=gain*multipliers.equipment;
    const count=affordable(s,key);
    shop[key] = {
      price: priceOf(s,key),
      max:count, bulk:priceOf(s,key,count),
      lasting: priceLasting(s, key),
      power, gain, liveGain:(1+gain)*liveFactor(next)/liveFactor(s)-1,
    };
  }
  const flags = {
    knock: s.completed > 0,
    copy: s.completed > 0,
    counter: s.lifetime > 0,
    forecast: budget(s.lifetime) >= (firstSeason(s)?2800:limits[0]) * 0.75,
    tricks: s.encores > 0,
    orders: !!s.auto.encore,
    rehearsals: s.schools > 0,
    ending: s.completed >= 7,
    dawn: s.completed === 9,
  };
  const snapshot=detach?structuredClone(s):{...s,jobs:s.jobs.map(j=>({...j,rehearsal:{...j.rehearsal}}))};
  for (const j of snapshot.jobs) {
    const { id, audience, efficiency, school, moves } = jobs[j.job - 1];
    const r = j.rehearsal;
    Object.assign(j, {
      id,
      audience,
      efficiency,
      school,
      output: helper(j),
      unlocked: j.job <= s.job,
      playable: playable(s,j.job),
      requires: j.job === 1 ? null : j.job === 2 ? 'encore' : j.job === 3 ? 'tour' : 'school',
    });
    Object.assign(r, {
      moves: [...moves],
      milestones: [...milestones],
      boost: recordBoost(r.record),
      playedRate: measured(r.you),
      helperRate: measured(r.helper),
      forecast: forecast(s, 'open', measured(r.helper), j.job),
    });
    r.forecast.recommended=r.forecast.canReset && openingWorth(s,j,r.forecast.now.gain);
  }
  return {
    ...snapshot,
    flags, invitations:invitations(s),
    forecasts,
    shop,
    licenses: { ...licenses },
    perSecond,
    multipliers,
    nextVariation: priceVariation(s),
    beatSeconds: BEAT,
    unplaced: s.apprentices - Object.values(s.places).reduce((a, b) => a + b, 0),
  };
}

// The host owns storage. Accept a decoded JSON save, never the derived view.
// Use the initial state's shape for fixed counters and each stage's stocks.
function matches(value, example) {
  if (typeof example === 'boolean') return typeof value === 'boolean';
  if (typeof example === 'number')
    return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
  if (typeof example === 'string') return typeof value === 'string';
  if (example === null) return true;
  if (!value || typeof value !== 'object' || Array.isArray(example) !== Array.isArray(value)) return false;
  if (Array.isArray(example) && example.length && example.length !== value.length) return false;
  return Object.keys(example).every((key) => matches(value[key], example[key]));
}

export function restore(raw, seed = 1) {
  const migrateTour=![VERSION,'0.44.4','0.44.3','0.44.2','0.44.1','0.44.0'].includes(raw?.version) && raw?.auto?.tour && !raw?.orders?.tour;
  if(['0.44.4','0.44.3','0.44.2','0.44.1','0.44.0','0.43.1','0.43.0','0.42.0','0.41.0','0.40.1','0.40.0','0.39.2','0.39.1','0.39.0','0.38.0'].includes(raw?.version))raw={...raw,version:VERSION};
  if(['0.37.1','0.37.0','0.36.1','0.36.0'].includes(raw?.version))
    raw={...raw,version:VERSION,...(raw.autoTier===2?{autoTier:3}:{})};
  const fresh = create(seed, raw?.solo === true);
  if (
    !['0.1.0', '0.2.0', '0.3.0', '0.4.0', '0.5.0', '0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0','0.19.0','0.20.0','0.21.0','0.22.0','0.23.0','0.24.0','0.25.0','0.26.0','0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0',VERSION].includes(raw?.version) ||
    !matches(raw, fresh) ||
    raw.flags ||
    !isJob(raw.job) ||
    !isJob(raw.focus) ||
    !Number.isInteger(raw.completed) ||
    raw.completed > raw.job ||
    !Number.isInteger(raw.seen) ||
    raw.seen > raw.completed ||
    raw.pulse >= BEAT ||
    raw.reveals.length !== raw.completed - raw.seen ||
    raw.reveals.some((n, i) => n !== raw.seen + i + 1) ||
    !['kitchen', ...venues].includes(raw.venue) ||
    raw.classes.length !== raw.schools ||
    raw.classes.some(
      (c) => !isJob(c?.job) || c.job > raw.completed || !Number.isInteger(c.size) || c.size < 1
    ) ||
    raw.classes.reduce((n, c) => n + c.size, 0) !== raw.apprentices ||
    raw.apprentices > (raw.kitchen ? 10000 : 100) ||
    !Number.isInteger(raw.apprentices) ||
    items.some((key) => raw.gear[key] > 100 || raw.lasting[key] > 100) ||
    raw.variations > 100 ||
    raw.bands.some((n) => !Number.isInteger(n) || n > 3)
  )
    return fresh;
  for (const [i, j] of raw.jobs.entries()) {
    const r = j.rehearsal;
    if (
      j.job !== i + 1 ||
      !jobs[i].moves.includes(r.move) ||
      r.live >= BEAT ||
      r.idle >= BEAT ||
      !unit(j.best) ||
      (j.takes.length > 8 && !j.takes.some(t=>t?.source)) ||
      Boolean(j.take) !== i < raw.completed ||
      (j.take && !j.takes.some((t) => t?.id === j.take.id))
    )
      return fresh;
    for (const t of [j.take, j.last, ...j.takes]) {
      if (t !== null && (!scored(t) || !unit(t.quality) || !Number.isSafeInteger(t.id))) return fresh;
    }
    if (j.takes.includes(null)) return fresh;
  }
  const state = structuredClone(raw);
  for(const j of state.jobs){
    if(!Number.isInteger(j.showBest)||j.showBest<1||j.showBest>100)delete j.showBest;
    if(!j.showBest||!Number.isSafeInteger(j.lastEncore)||j.lastEncore<0||j.lastEncore>state.tours)delete j.lastEncore;
  }
  if(!Number.isInteger(state.recordRemainder)||state.recordRemainder<0||state.recordRemainder>=5)delete state.recordRemainder;
  if(!Number.isFinite(state.burstLeft)||state.burstLeft<=0||state.burstLeft>60)delete state.burstLeft;
  if(![0,1,2,3].includes(state.autoTier??0))delete state.autoTier;
  if(!Number.isFinite(state.autoElapsed) || state.autoElapsed<0 || state.autoElapsed>=periodOf(state))delete state.autoElapsed;
  if(!Number.isFinite(state.encore.minimum) || state.encore.minimum<=0)delete state.encore.minimum;
  delete state.choices;delete state.pickBest;
  if(!Number.isSafeInteger(state.coverWait) || state.coverWait<0 || state.coverWait>720*60)delete state.coverWait;
  if(!Number.isSafeInteger(state.coverTurn) || state.coverTurn<0)delete state.coverTurn;
  if(!validSection(state,state.cover) || state.cover.kind!=='cover')delete state.cover;
  if(!Number.isSafeInteger(state.reviewed) || state.reviewed<3 || state.reviewed>state.encores)delete state.reviewed;
  for(const key of ['mix','bowFirst'])if(typeof state[key]!=='boolean')delete state[key];
  if(![VERSION,'0.35.0','0.34.0','0.33.0','0.32.0','0.31.0','0.30.0'].includes(raw.version))state.stars=2*state.stars+state.completed;
  if (raw.lastUnit!==undefined && (!Number.isFinite(raw.lastUnit) || raw.lastUnit<=0))return fresh;
  if ([raw.tales,raw.liveShows].some(n=>n!==undefined && (!Number.isInteger(n)||n<0||n>10)))return fresh;
  if(raw.listeners!==undefined && (!Number.isInteger(raw.listeners)||raw.listeners<2||raw.listeners>12) ||
    raw.recent!==undefined && (!Array.isArray(raw.recent)||raw.recent.length>3 ||
      raw.recent.some(n=>!Number.isInteger(n)||n<1||n>100)) ||
    raw.appeal!==undefined && (!(raw.appeal>=0 && raw.appeal<6)||!Number.isFinite(raw.appeal)))return fresh;
  if (raw.watchLights!=null && (!Number.isSafeInteger(raw.watchLights) || raw.watchLights<0 || raw.watchLights>10 || raw.tours<WATCH_TOUR)) return fresh;
  if (raw.purchases && items.some(k=>!Number.isSafeInteger(raw.purchases[k]) || raw.purchases[k]<0)) return fresh;
  if (raw.paid !== undefined) {
    // Refund old deposits exactly once. They already counted toward gross.
    if (raw.version!=='0.10.0' || !raw.paid || typeof raw.paid!=='object' || Array.isArray(raw.paid)) return fresh;
    for (const [key,n] of Object.entries(raw.paid)) {
      if (!items.includes(key) || !Number.isSafeInteger(n) || n<1) return fresh;
      const starter = raw.kitchen && !raw.encores ? {wicks:[1,2,5],cloth:[1,3,8],seats:[]}[key] : [];
      const level = raw.gear[key];
      if (n >= (starter[level] ?? bill(key,level-starter.length,1))) return fresh;
      state.echoes+=n;
    }
    delete state.paid;
  }
  // Pre-kitchen saves also use additive gear, even before school.
  if(raw.followers!==undefined && (!(raw.tours||raw.schools) || !Number.isFinite(raw.followers) || raw.followers<0))return fresh;
  if (raw.converted!==undefined && (firstSeason(raw) || !(raw.schools || raw.theatre===true) ||
      !raw.ovation || !Number.isFinite(raw.converted) || raw.converted<0 || raw.converted>1e6)) return fresh;
  if (raw.founding!==undefined && (!Number.isFinite(raw.founding)||raw.founding<48000||!raw.tours||raw.schools)) return fresh;
  if (raw.rebuild && (!(raw.kitchen || raw.theatre===true) || !raw.ovation ||
    !Number.isFinite(raw.rebuild.factor) || !(raw.rebuild.factor>0 && raw.rebuild.factor<raw.ovation) ||
    !Number.isFinite(raw.rebuild.target) || raw.rebuild.target<=raw.encore.gross)) return fresh;
  if (raw.classRig!==undefined && (raw.schools!==1 || !Number.isInteger(raw.classRig) ||
      raw.classRig<2200 || raw.classRig>4800)) return fresh;
  if (raw.packed!==undefined && (!Number.isSafeInteger(raw.packed)||raw.packed<0||raw.packed>300) ||
      [raw.liveCarry, raw.ovation, raw.tourRate].some(x=>x!==undefined && (!Number.isFinite(x)||x<=0||x>1e12))) return fresh;
  if (!act(state, { type: 'place', places: raw.places }) &&
      (state.apprentices || Object.values(raw.places).some(Boolean))) return fresh;
  for (const j of state.jobs) {
    if(!Array.isArray(j.passages) || j.passages.length!==sections(j.job) ||
      !j.passages.every(n=>n===null || validMark(n)))delete j.passages;
    if(!j.passages || !validMark(j.passageBase))delete j.passageBase;
    if(j.student && (!unit(j.student.passageTarget) || j.student.passageTarget>j.student.best))delete j.student.passageTarget;
    if(j.scores!==undefined && (!Array.isArray(j.scores) || j.scores.length>3 ||
        j.scores.some(n=>!Number.isInteger(n)||n<0||n>100)))return fresh;
    if (!j.take) continue;
    if(j.highs && (!Array.isArray(j.highs.parts)||!Array.isArray(j.highs.ids)||
        j.highs.parts.length!==j.take.parts.length||!j.highs.parts.every(unit)||
        j.highs.ids.length!==j.highs.parts.length||!j.highs.ids.every(id=>Number.isSafeInteger(id)&&id>0&&id<=j.attempts)))return fresh;
    if(![VERSION,'0.35.0','0.34.0','0.33.0','0.32.0','0.31.0','0.30.0'].includes(raw.version))j.scores??=j.takes.slice(-3).map(t=>Math.round(100*scriptQuality(j.job,t)));
    if (!['0.7.0','0.8.0','0.9.0','0.10.0','0.11.0','0.12.0','0.13.0','0.14.0','0.15.0','0.16.0','0.17.0','0.18.0','0.19.0','0.20.0','0.21.0','0.22.0','0.23.0','0.24.0','0.25.0','0.26.0','0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0',VERSION].includes(raw.version)) enrol(j, true);
    const h = j.student;
    const kept=h?.flourishes;
    if (kept!==undefined && (!Array.isArray(kept) || kept.length>3 || !kept.every(soundFlourish) ||
        new Set(kept.map(f=>f.n)).size!==kept.length)) return fresh;
    if (h?.stretch && (!Number.isInteger(h.stretch.start) ||
        !Array.isArray(h.stretch.hand) || h.stretch.hand.length>240 ||
        !h.stretch.hand.every(x=>Number.isFinite(x) && Math.abs(x)<=5))) return fresh;
    if (h && (!unit(h.quality) || !unit(h.best) || !unit(h.target) || h.target > h.best ||
      h.quality > h.target || (h.practiceTo!=null && (!unit(h.practiceTo) || h.practiceTo>h.best)) ||
      (h.sections && (!Array.isArray(h.sections.ids) || !unit(h.sections.score) ||
        h.sections.ids.some(id=>!j.takes.some(t=>t.id===id) && !j.highs?.ids.includes(id)))) || h.efficiency !== jobs[j.job-1].efficiency ||
      !Number.isInteger(h.phrase) || !h.style || !h.habits ||
      ![...Object.values(h.style), ...Object.values(h.habits)].every(Number.isFinite))) return fresh;
  }
  for (const j of state.jobs) if (j.student && !['0.9.0','0.10.0','0.11.0','0.12.0','0.13.0','0.14.0','0.15.0','0.16.0','0.17.0','0.18.0','0.19.0','0.20.0','0.21.0','0.22.0','0.23.0','0.24.0','0.25.0','0.26.0','0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0',VERSION].includes(raw.version)) {
    const h = j.student;
    h.best = Math.max(...examples(j).map(t=>t.quality));
    learn(h,[],0);
  }
  // Keep Answer open if the player already reached it under the old rules.
  if (!['0.14.0','0.15.0','0.16.0','0.17.0','0.18.0','0.19.0','0.20.0','0.21.0','0.22.0','0.23.0','0.24.0','0.25.0','0.26.0','0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0',VERSION].includes(raw.version) && raw.job>=7 && raw.completed>=6) state.invited=true;
  // Preserve Answer for companies that met the earlier invitation price,
  // including players who had not started Answer's first lesson yet.
  if(raw.version==='0.35.0' && state.apprentices===12 && state.completed===6 &&
    budget(state.school.gross*(1+(rehearsed(state,1600)/1070)**4))>=5e9)state.invited=true;
  if(![VERSION,'0.35.0'].includes(raw.version) && state.apprentices===12 && state.completed===6 &&
    budget(state.school.gross*(1+(rehearsed(state)/1070)**4))>=1.55e9)state.invited=true;
  state.version = VERSION;
  for (const [key, rule] of Object.entries(raw.orders)) {
    const open = key.startsWith('open');
    if (!rule || !order(state, { target: open ? 'open' : key, job: +key.slice(4), ...rule })) return fresh;
  }
  // A licence survives migration. Permission to use it does not.
  if (!['0.15.0','0.16.0','0.17.0','0.18.0','0.19.0','0.20.0','0.21.0','0.22.0','0.23.0','0.24.0','0.25.0','0.26.0','0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0',VERSION].includes(raw.version)) {
    state.orders = {};
    for (const item of items) if (state.auto[item]) state.paused[item] = true;
  }
  if(![VERSION,'0.35.0','0.34.0','0.33.0','0.32.0','0.31.0','0.30.0'].includes(raw.version)){
    adoptBest(state);
    for(const j of state.jobs)trimBook(j);
  }
  if(tracksReceipts(state)){
    const shares=partShares(state);
    for(const [i,j] of state.jobs.entries()){
      if(j.earnedEchoes==null && i<state.completed)j.earnedEchoes=state.lifetime*shares[i];
      if(j.earnedEchoes!=null && !(Number.isFinite(j.earnedEchoes)&&j.earnedEchoes>=0))return fresh;
    }
    if(!Number.isFinite(state.school.firstTour)||state.school.firstTour<0)delete state.school.firstTour;
  }
  if(migrateTour && state.auto.tour){
    order(state,{target:'tour',when:'peak'});
    state.tourNotice=true;
  }
  return state;
}

// Cheap simulation snapshot. A purchase can only change the wallet, gear
// and purchase counters. Do not copy any recorded paths on a render tick.
export function purchaseQuote(s,item,count=1,work) {
  if (!items.includes(item)) return null;
  const n=count==='max'?affordable(s,item):count;
  if (!n) return null;
  const cost=priceOf(s,item,n);
  const copy={...s,gear:{...s.gear},purchases:{...s.purchases},echoes:Math.max(cost,s.echoes)};
  if(!s.purchases) delete copy.purchases;
  const compare=state=>[rate(state),tellingQuote(state,work).bonus];
  if(!buy(copy,item,n)) return null;
  const before=compare(s),after=compare(copy);
  return {n,cost,next:priceOf(copy,item),rows:before.map((from,i)=>({from,to:after[i],delta:after[i]-from,
    gain:from?after[i]/from-1:0}))};
}

// Compare the first crossing, not the time to replace the old rig. Step
// between actual economic events with this Auto clock and these students.
// Price one reset in isolation. Carry over the hired buyers, pauses,
// posts and teaching, with no later orders or reservations for them.
export function recoverySeconds(after,before){
  if(rate(after)>before)return 0;
  if(!after.rebuild && !buyerOn(after) && after.completed<7 && after.encores &&
     !after.jobs.some(j=>j.student && j.student.target-j.student.quality>1e-8))return null;
  const c=projection(after);
  // In a projection there are no later openings. Once learning stops
  // every candidate level shares the same cast and opening records.
  if(!c.jobs.some(j=>j.student && j.student.target-j.student.quality>1e-8)){
    let records=1;
    for(const j of c.jobs){if(!j.take)break;records+=recordBoost(j.rehearsal.record);}
    c[cast]={takes:factors(c).takes,records,shares:partShares(c)};
  }
  advance(c,7200,undefined,undefined,undefined,true,before,true);
  return rate(c)>before?Math.ceil(c.work-after.work-1e-8):null;
}
function resetTerms(s,target,job,venue) {
  // An ordinary reset only mutates the top level, the class list and
  // Tour receipts. Deep-copy the rehearsal only for an Opening night.
  const copy=target==='open'?structuredClone(s):{...s,tour:{...s.tour},classes:[...s.classes],auto:{...s.auto}};
  const before=rate(s);
  if(target==='encore' && s.encores===2)copy.jobs=projection(s).jobs;
  if (!performReset(copy,target,job,venue,job)) return null;
  const after=rate(copy);
  // Compare equal rigs at the same skill. Buying props doesn't advance the
  // clock. The initial audience discount ends once the house fills again.
  const settled={...copy,rebuild:undefined};
  const sameProps=target==='open' ? after : rate({...settled,gear:s.gear});
  return {copy,before,after,sameProps};
}
// Orders and the purchase clock only need rates. Build the price lists
// and the receipt on demand for the page.
function quote(s,target,job,estimateTime,venue) {
  const terms=resetTerms(s,target,job,venue);
  if(!terms)return null;
  const {copy,before,after,sameProps}=terms;
  const m=factors(copy);
  const multiplier=target==='open'?after/before:target==='school' ? 1+.1*copy.classes.filter(c=>c.job===job).length :
    m[{encore:'applause',tour:'bookings',open:'records'}[target]];
  const purchases=target==='open'?[]:items.flatMap(item=>{
    const count=s.gear[item]-copy.gear[item];
    return count?[{item,count,cost:priceOf(copy,item,count)}]:[];
  });
  const snapshot=estimateTime && {...projection(copy),paused:{...copy.paused},lasting:{...copy.lasting}};
  let seconds;
  const prices=items.map(item=>[priceOf(s,item),priceOf(copy,item)].map(Math.ceil));
  const previous=target==='open'?s.jobs[job-1].rehearsal.record:
    target==='tour'?s.bookings:target==='school'?s.apprentices:s.applause;
  return {target,job,previous,rebuildTarget:copy.rebuild?.target??0,multiplier,before,after,sameProps,purchases,prices,
    get rebuildSeconds(){
      if(seconds===undefined)seconds=snapshot?recoverySeconds(snapshot,before):null;
      return seconds;
    },
    rebuilt:rate({...copy,rebuild:undefined}),
    gain:target==='open'?copy.jobs[job-1].rehearsal.record-s.jobs[job-1].rehearsal.record:
      target==='tour'?copy.bookings-s.bookings:target==='school'?copy.apprentices-s.apprentices:copy.applause-s.applause,
    tourCost:target==='encore'?s.tour.gross-copy.tour.gross:0};
}

// A single public recommendation for NEXT, Curtain and standing orders.
// Only compare funded resets. Never let a menu selection change the verdict.
function isMilestone(s,k,policy=1){
  const needed=!s.applause&&!s.bookings?'encore':!s.bookings?'tour':'school';
  return s.kitchen && (s.schools || k==='school') && k===needed && s[k].gross>=base(s,k)*policy;
}
export function advice(s,policy=1,armed=false) {
  const quotes={};
  let best, milestone;
  for(const k of s.bowFirst?layers:['school','tour','encore']){
    if(armed && best)break;
    if(armed && (s.orders[k]?.when!=='peak' || s.encore.age<switchDelay(s,k,policy)))continue;
    if(!ready(s,k) || budget(s[k].gross)<threshold(k,base(s,k),1,s))continue;
    const progress=isMilestone(s,k,policy);
    const job=Math.min(s.completed,s.focus);
    const q=armed?resetTerms(s,k,job):quote(s,k,job,true);
    if(!q)continue;
    q.minimumPayGain=progress?0:15*policy;
    quotes[k]=q;
    if(s.encore.age<switchDelay(s,k,policy)){q.reason='switch';continue;}
    if(k==='encore' && q.sameProps<q.before){q.reason='small';continue;}
    // A player can accept a lasting loss to advance the story. Never
    // authorize that trade on their behalf, even for a funded class.
    const tooSlow=()=>{
      const time=armed?recoverySeconds(q.copy,q.before):q.rebuildSeconds;
      return time===null || time*policy>=s[k].age;
    };
    if(progress){
      milestone=k;
      if(q.sameProps<q.before){q.reason='small';continue;}
      if(q.after<q.before && tooSlow()){
        q.reason='rebuild';continue;
      }
      q.progress=true;
      best??=k;
      continue;
    }
    if(q.sameProps<(1+.15*policy)*q.before){q.reason='small';continue;}
    if(tooSlow()){q.reason='rebuild';continue;}
    best??=k;
  }
  // Quotes retain priority order. A manual recommendation can be off
  // in Manager, so show only enabled repeats in the firing order.
  const automatic=Object.keys(quotes).find(k=>!quotes[k].reason && s.orders[k]?.when==='peak');
  return {quotes,best,milestone,automatic};
}
export function peakTarget(s){
  // An unowned or paused order cannot hold up another enabled repeat.
  return advice(s,1,true).best;
}
export function resetQuote(s,target,job=s.focus,estimateTime=true,venue) {
  const q=quote(s,target,job,estimateTime,venue);
  if(q && estimateTime)q.recommended=target==='open'?openingWorth(s,s.jobs[job-1],q.gain):advice(s).best===target;
  return q;
}
