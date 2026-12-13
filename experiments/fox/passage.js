// Replay the actual input to the same deterministic job. A rehearsal never
// calls the host's scoring, teaching or settlement path.
export function passage(job,options) {
  // The host mutates one command. Retain its numeric channels, never the
  // command itself. Reconstruct commands only when a five-second clip opens.
  const chunks=[], keys=[];
  const block=1024, width=5;
  let size=0;
  function reserve(){
    chunks.push(new Float64Array(block*width));
    keys.push(new Array(block));
  }
  reserve();
  const badCue=/miss|lost|late|early|wrong|break|short|hard|wide|slow|fast|drop|missing/;
  let worst=-1,at=0;
  function log(input,g) {
    const i=Math.floor(size/block), k=size%block, offset=k*width;
    if(!chunks[i])reserve();
    const data=chunks[i];
    data[offset]=input.x??NaN;data[offset+1]=input.y??NaN;
    data[offset+2]=+!!input.down;data[offset+3]=input.aspect;data[offset+4]=+!!input.firm;
    keys[i][k]=input.key;
    size++;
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
      const bad=badCue.test(f.word??f.kind);
      if(bad) error=Math.max(error,5+Math.abs(f.error??f.dt??0));
    }
    if(g.last?.ok===false) error=Math.max(error,4+Math.abs(g.last.error??0));
    if(error>worst) {worst=error;at=size-1;}
  }
  function excerpt(focus=at) {
    const from=Math.min(Math.max(0,focus-195),Math.max(0,size-300));
    const tape=Array.from({length:Math.min(size,from+300)},(_,n)=>{
      const i=Math.floor(n/block), k=n%block, data=chunks[i], offset=k*width;
      return {x:Number.isNaN(data[offset])?undefined:data[offset],y:Number.isNaN(data[offset+1])?undefined:data[offset+1],down:!!data[offset+2],key:keys[i][k],
        aspect:data[offset+3],firm:!!data[offset+4]};
    });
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
