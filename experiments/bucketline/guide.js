import { start, save, play, losses, burning, hottest, RUIN, SPREAD } from './sim.js';
import { advice } from './aims.js';
import { shown as names } from './words.js';

// A pre-guide save with a play history has already learnt the controls.
// A setting change or a look around the map is not play.
export function newcomer(d) {
  return !d.last && !d.campaignLast && !d.current && !d.dailyCurrent && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && !Object.keys(d.best).length &&
    !d.town.people.some(p=>p.last);
}

// Who still needs the guide on the first campaign fire. A daily has no guide
// of its own, so playing one teaches none of this.
const isDay=k=>/^\d{4}-/.test(k);
export function untaught(d) {
  return !(d.last && !d.last.day) && !d.campaignLast && !d.current && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && Object.keys(d.best).every(isDay);
}

// The first fire brings in one readout at a time, in the order they are told.
// Each test holds before the readout can change what the player should do.
const parted={
  lost:s=>losses(s)>0 || play(s,[]).heat.includes(RUIN),
  spread:s=>s.heat.some(h=>burning(h) && h>=SPREAD) || s.heat.filter(h=>burning(h) && h>=SPREAD-1).length>1,
  trust:s=>s.heat.some(h=>burning(h) && h>=SPREAD) || s.trust.filter(n=>n===3).length>1,
  energy:s=>s.energy.some(n=>n<=2),
  embers:(s,asked)=>s.turn>0 || asked || s.sparks[0].length>0,
};
// Rebuilt from the orders, so a reload keeps the stage and the save needs no
// new field. One sentence a turn. The rest wait their turn.
export function stages(final,asked) {
  let s=start(save(final)), news;
  const shown=new Set(), waiting=[], order=Object.keys(parted);
  for (let k=0;;k++) {
    const move=final.moves[k];
    for (const part of order) if (!shown.has(part) && parted[part](s,move?move.length>0:asked)) {
      shown.add(part);
      waiting.push(part);
    }
    waiting.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
    news=waiting.shift();
    if (!move) return {shown,news};
    s=play(s,move);
  }
}

// What the village shows. Someone whose first fire was on this build meets one
// new part per campaign win. Everyone else, and any part already used, stays.
export function parts(d) {
  const wins=Object.keys(d.fires).length;
  // An evening can only come from a fire, so that save is not a new one.
  const paced=d.paced===true || (newcomer(d) && !d.town.evenings);
  const badges=d.ledger.goals.length+d.ledger.pending.length;
  const opened=Array.isArray(d.guidance?.seen) && d.guidance.seen.includes('ledger');
  const from=(n,used)=>!paced || wins>=n || Boolean(used);
  return {
    trust:from(2),
    works:from(2,d.town.works.length || d.town.drill || d.ledger.workWins.length),
    // A badge can come with any win, a daily's too. Show where it went.
    ledger:from(3,badges),
    early:paced && wins<3 && badges>0 && !opened,
    watch:from(4),
    dry:from(5,d.dry || d.ledger.dryBest),
    // Not again when a badge brought the ledger early and it has been opened.
    fresh:paced && !(wins===3 && opened) ? {2:'newWorks',3:'newLedger',4:'newWatch',5:'newDry'}[wins] : undefined,
  };
}

// Draft steps last until the next order or pause. This keeps preview
// clicks out of the writer's revision sequence.
export function guide() {
  let step,seen,dirty=false;
  function begin(d) {
    const saved=d.guidance;
    step=['roof','pick','read','send','evening','done'].includes(saved?.step)
      ? saved.step : untaught(d)?'roof':'done';
    seen=new Set(Array.isArray(saved?.seen)?saved.seen:[]);
    // Save the first step too. A rest is play, so without this a reload
    // would take the player for someone who had already learnt the controls.
    dirty=!saved?.step && step==='roof';
  }
  function set(next) {
    if (next!==step) { step=next; dirty=true; }
  }
  function store(d) {
    if (!dirty) return false;
    d.guidance={step,seen:[...seen]};
    dirty=false;
    return true;
  }
  // Not while water or embers come first. One piece of advice at a time.
  const spareTip=s=>step==='evening' && !seen.has('helpSpare') && s.spare.some(Boolean) && advice(s).kind==='cool';
  function prompt(s,pair,speaker,replies,t) {
    if (step==='roof' && s.heat.some(burning)) {
      const i=hottest(s);
      return t('guideRoof',{name:names[i],n:s.heat[i]});
    }
    if (step==='pick' && pair.length<2)
      return t(replies.filter(r=>r.action===r.plan).length<2?'guideCounter':'guidePick');
    if (step==='read' && pair.length===2) return t('guideRead',{name:names[speaker]});
    if (step==='send' && pair.length===2) return t('guideSend');
    if (step!=='evening') return '';
    if (spareTip(s)) {
      const i=s.spare.findIndex(Boolean);
      return t(s.spare[i]>1?'helpSpare':'helpSpareLast',{name:names[i]});
    }
    const {kind,roof}=advice(s);
    if (kind==='water') return t(replies.some(r=>r.action==='pump')?'guideWater':'guideWaterRest');
    if (kind==='cool' && pair.length===2) return t('guideSend');
    return t({hold:'guideHold',wet:'guideWet',rest:'guideRest',cool:'guideNext'}[kind],{name:names[roof],n:s.heat[roof]});
  }
  return {
    begin,store,prompt,
    get step(){ return step; },
    roof(){ if (step==='roof') set('pick'); },
    // A pause, reload, rest or changed roof drops the pair. Go back to picking.
    picked(ready){
      if (ready && (step==='pick' || step==='roof')) set('read');
      if (!ready && (step==='read' || step==='send')) set('pick');
    },
    read(){ if (step==='read') set('send'); },
    sent(s){
      if (spareTip(s)) { seen.add('helpSpare'); dirty=true; }
      if (step!=='done') set('evening');
    },
    skip(){ set('done'); },
  };
}
