// Read only a confirmed loss. Private HF clocks can be ahead of the
// presented tick. A quiet post, an empty purse and sleep are not death.
import { host } from '../hf/roles.js';
import { onDuty } from './attendance.js';

// The common case on a projected frame is no loss at all. Check the
// private roster only when the authoritative storytelling code needs it.
export function lostPosts(w){
  const service=host(w);
  if(!service?.deceased)return w.deceased||[];
  return Object.keys(w.residents).filter(id=>service.deceased(id));
}

export function gone(w,id){
  if(!id)return false;
  return !!(w.deceased?.includes(id)||host(w)?.deceased?.(id)||onDuty(w,id)?.deceased);
}

// A temporary pause affects only work that needs a person now. It never
// opens a memorial record, closes a contract or changes a household.
export function unavailable(w,id){
  if(!id)return false;
  return !!(w.unavailable?.includes(id)||host(w)?.unavailable?.(id)||onDuty(w,id)?.unavailable);
}
