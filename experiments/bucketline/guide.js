import { burning, hottest } from './sim.js';
import { shown as names } from './words.js';

// A pre-guide save with a play history has already learnt the controls.
// A setting change or a look around the map is not play.
export function newcomer(d) {
  return !d.last && !d.campaignLast && !d.current && !d.dailyCurrent && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && !Object.keys(d.best).length &&
    !d.town.people.some(p=>p.last);
}

// What the village shows. Someone whose first fire was on this build meets one
// new part per campaign win. Everyone else, and any part already used, stays.
export function parts(d) {
  const wins=Object.keys(d.fires).length;
  // An evening can only come from a fire, so that save is not a new one.
  const paced=d.paced===true || (newcomer(d) && !d.town.evenings);
  const from=(n,used)=>!paced || wins>=n || Boolean(used);
  return {
    trust:from(2),
    works:from(2,d.town.works.length || d.town.drill || d.ledger.workWins.length),
    ledger:from(3),
    watch:from(4),
    dry:from(5,d.dry || d.ledger.dryBest),
    fresh:paced ? {2:'newWorks',3:'newLedger',4:'newWatch',5:'newDry'}[wins] : undefined,
  };
}

// Draft steps last until the next order or pause. This keeps preview
// clicks out of the writer's revision sequence.
export function guide() {
  let step,seen,dirty=false;
  function begin(d) {
    const saved=d.guidance;
    step=['roof','pick','read','send','evening','done'].includes(saved?.step)
      ? saved.step : newcomer(d)?'roof':'done';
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
  function hint(s) {
    if (step!=='evening') return;
    if (!seen.has('guideWater') && s.water<2) return 'guideWater';
    if (!seen.has('helpSpare') && s.spare.some(Boolean)) return 'helpSpare';
    if (!seen.has('guideEmber') && s.sparks[s.turn]?.some(([i])=>!s.heat[i] && !s.wet[i])) return 'guideEmber';
  }
  function prompt(s,pair,speaker,replies,t) {
    if (step==='roof' && s.heat.some(burning)) {
      const i=hottest(s);
      return t('guideRoof',{name:names[i],n:s.heat[i]});
    }
    if (step==='pick' && pair.length<2)
      return t(replies.filter(r=>r.action===r.plan).length<2?'guideCounter':'guidePick');
    if (step==='read' && pair.length===2) return t('guideRead',{name:names[speaker]});
    if (step==='send' && pair.length===2) return t('guideSend');
    const key=hint(s);
    if (key==='guideWater') return t(replies.some(r=>r.action==='pump')?key:'guideWaterRest');
    if (key==='helpSpare') {
      const i=s.spare.findIndex(Boolean);
      return t(s.spare[i]>1?key:'helpSpareLast',{name:names[i]});
    }
    return key?t(key):'';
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
      const key=hint(s);
      if (key) { seen.add(key); dirty=true; }
      if (step!=='done') set('evening');
    },
    skip(){ set('done'); },
  };
}
