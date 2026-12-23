import { burning, hottest } from './sim.js';
import { names } from './people.js';

// A pre-guide save with a play history has already learnt the controls.
// A setting change or a look around the map is not play.
export function newcomer(d) {
  return !d.last && !d.campaignLast && !d.current && !d.dailyCurrent && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && !Object.keys(d.best).length &&
    !d.town.people.some(p=>p.last);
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
    dirty=false;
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
