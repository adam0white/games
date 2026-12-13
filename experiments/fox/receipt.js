import { words as W } from './text.js';
import { gradeSteps } from './sim.js';
import { markCoin } from './icons.js';

// Each factor is a column. The grade itself is a count of filled steps.
// The receipt uses the audience and props at payment, even after a purchase.
export function receipt(row,q,firstKey,make=tag=>document.createElement(tag)){
  row.textContent='';
  row.dataset.equation='yes';
  row.setAttribute('aria-label',W.sum(q));
  markCoin(row,null);
  for(const [id,n] of [['grade',q.skill],['listeners',q.audience],['props',q.props],['echoes',q.bonus]]){
    if(n===1 && id!=='echoes')continue;
    if(row.children.length){
      const op=make('i');
      op.textContent=id==='echoes'?'=':'×';
      row.append(op);
    }
    const col=make('span'), amount=make('b'), word=make('small');
    col.dataset.factor=id;
    amount.textContent=id==='grade'?W.gradeBar(n):W.whole(n);
    if(id!=='grade')markCoin(amount,id);
    word.textContent=W.glossary[id];
    col.append(amount,word); row.append(col);
  }
  if(firstKey){
    const key=make('small');
    key.textContent=W.gradeKey(gradeSteps);
    row.append(key);
  }
}
