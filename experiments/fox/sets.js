// Group each job's natural rests into windows. A close always goes
// through that job's own bank action, including Bite's choice of pot.
const groups = [null,[3,1],[4,2],[4,2],[3,3],[3,2],[4,3],[4,4],[3,3],[4,4]];
export const windows = job=>groups[job][0];
export function remaining(job,g) {
  const [count,size]=groups[job];
  const i=(g.index ?? g.i ?? 0) + (g.bank && [2,4].includes(job)?1:0);
  return Math.max(0,count-Math.floor(i/size));
}
export function runSet(job,sim) {
  if (job===1) return sim;
  let last, saved;
  const step=input=>{
    sim.step(input);
    const g=sim.view();
    if (!g.bank || sim.done()) return;
    if (!remaining(job,g)) return sim.step({key:'bank'});
    // Snapshot only at a new bankable rest. The host serializes this small
    // receipt so a reload needn't re-run an unfinished gesture to get paid.
    const at=g.i ?? g.index;
    if (at!==last) { last=at;
      const r=sim.result();
      saved={seconds:r.seconds,creditedSeconds:[2,5].includes(job) ? r.creditedSeconds : r.seconds,
        banked:g.work,streak:r.streak}; }
  };
  // Keep the page counter consistent with the actual auto-bank boundary.
  const count=groups[job][0]*groups[job][1];
  const view=()=>({...sim.view(),count,...(job===5?{total:count*4}:{})});
  const result=job===8 ? ()=>sim.result({showLength:count}) : sim.result;
  return {...sim,step,view,result,rest:()=>saved};
}
