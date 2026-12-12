// Replay the actual input to the same deterministic job. A rehearsal never
// calls the host's scoring, teaching or settlement path.
export function passage(job,options) {
  const tape=[];
  let worst=-1,at=0;
  function log(input,g) {
    tape.push(input);
    let error=0;
    if(job.meta.number===1) {
      error=Math.abs(g.path.at(-1)?.[3]??0);
      if(g.phase==='drop' && !g.current?.caught) error=20;
    } else if(job.meta.number===2 && g.f) {
      if(g.t===g.f.land) error=3+10*Math.abs(g.bird-g.f.to);
      if(g.f.peck && g.t===g.f.beat+g.limits.ticks && !g.struck)error=12;
    }
    const f=g.feedback;
    if(f && (f.tick??g.tickCount)===g.tickCount) {
      const bad=/miss|lost|late|early|wrong|break|short|hard|wide|slow|fast|drop|missing/.test(f.word??f.kind);
      if(bad) error=Math.max(error,5+Math.abs(f.error??f.dt??0));
    }
    if(g.last?.ok===false) error=Math.max(error,4+Math.abs(g.last.error??0));
    if(error>worst) {worst=error;at=tape.length-1;}
  }
  function excerpt(focus=at) {
    const from=Math.min(Math.max(0,focus-195),Math.max(0,tape.length-300));
    const build=()=>job.create(options);
    const base=build();
    for(let i=0;i<from;i++) base.step(tape[i]);
    // Checkpoints in some jobs intentionally release a held grip.
    // Run the prefix on each pass to keep the exact swing and momentum.
    let sim=base,frame=0;
    function reset() {
      sim=build();
      for(let i=0;i<from;i++)sim.step(tape[i]);
      frame=0;
    }
    return {from,at,reset,view:()=>sim.view(),get frame(){return frame;},
      input:()=>tape[from+frame],
      step(move){
        if(frame>=300)reset();
        const input=move??tape[from+frame];
        if(input && !sim.done())sim.step(input);
        frame++;
        return sim.view();
      }};
  }
  return {log,excerpt};
}
