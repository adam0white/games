import { words as W } from './text.js';
import { gradeSteps } from './sim.js';
import { markCoin } from './icons.js';

// The moon and fox are part of the starting pay. Keep the grade's value
// constant after a purchase. One Light raises the prop multiplier to 1.5.
export function receipt(row,q,firstKey,make=tag=>document.createElement(tag)){
  row.textContent='';
  row.dataset.equation='yes';
  const factors=[['grade',2*q.skill],['listeners',q.audience]];
  if(q.props>2)factors.push(['props',q.props/2]);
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
    word.textContent=W.glossary[id];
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
      step.style.setProperty('--rise',3+i*3+'px');
      stairs.append(step);
    }
    const label=make('span');
    label.textContent=hint;
    key.append(stairs,label);
    row.append(key);
  }
}
