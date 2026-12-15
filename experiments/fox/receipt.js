import { words as W, plural } from './text.js';
import { gradeSteps } from './sim.js';
import { markCoin } from './icons.js';

// One naming model for the theatre, Parts, retries and lesson handoffs.
export function startLabel(mode,job,amount,part=false,retry=false){
  if(mode==='learn')return retry?W.repeatLesson:W.tryPart(job);
  if(mode==='trick')return retry?W.repeatTrick:W.trick;
  const name=mode==='take'?W.glossary.practice:W.glossary.show;
  return W.activity(name,amount,part?W.stageNames[job-1]:'');
}
// Controls can change activity when a lesson ends. The button label
// must always identify the activity, even after the price is added.
export const startModes={
  moonTale:['take'], playNext:['production'], tryPart:['learn','take'],
  retake:['take'], perform:['learn','take','production'], go:['take'],
  turn:['take','production'], route:['learn','production'],
  retry:['learn','take','production','trick']
};
export const practiceSeconds=[21,75,79,72,74,82,79,58,53];
export function receipt(row,q,firstKey,make=tag=>document.createElement(tag)){
  row.textContent='';
  row.dataset.equation='yes';
  const factors=[['grade',q.skill],['listeners',q.audience]];
  if(q.props>1)factors.push(['props',q.props]);
  const hint=firstKey?W.gradeKey(gradeSteps[q.skill]):'';
  row.setAttribute('aria-label',[W.sum(factors,q.bonus),firstKey && W.gradeStep(q.skill),hint].filter(Boolean).join(' · '));
  markCoin(row,null);
  for(const [id,n] of [...factors,['echoes',q.bonus]]){
    if(row.children.length){
      const op=make('i');
      op.textContent=id==='echoes'?'=':'×';
      row.append(op);
    }
    const col=make('span'), amount=make('b'), word=make('small');
    col.dataset.factor=id;
    amount.textContent=W.number(n);
    if(id!=='grade')markCoin(amount,id);
    word.textContent=id==='props'?W.propFactor:plural(amount.textContent,W.glossary[id]);
    col.append(amount,word); row.append(col);
  }
  if(hint){
    const key=make('small');
    const stairs=make('span');
    stairs.className='steps';
    stairs.setAttribute('aria-hidden','true');
    for(let i=1;i<=gradeSteps.length;i++){
      const step=make('i');
      step.dataset.lit=i===q.skill?'yes':'';
      step.style.setProperty('--rise',3+i*1.5+'px');
      stairs.append(step);
    }
    const label=make('span');
    label.textContent=hint;
    key.append(stairs,label);
    row.append(key);
  }
}
