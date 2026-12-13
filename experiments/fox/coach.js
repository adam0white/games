// The example is a separate run. Its samples never reach the contract for
// a take, a payment or a helper. The learner moves the example one stroke
// at a time. Off the path, the picture waits for the learner's hand.
import {words as W} from './text.js';
const C=W.coachWords;
const dist=(a,b,n)=>Math.hypot(a.x-b.x,n===1||n===2?0:a.y-b.y);
const near=(p,q,n)=>dist(p,q,n);
const clip=x=>Math.min(1,Math.max(0,x));
function lessonFilm(job,options){
  const n=job.meta.number;
  const create=()=>job.create({...options,mode:n===1?'take':options.place?'production':'learn'});
  const sim=create(), tape=[], starts=[], lifts=[];
  const initial=sim.view();
  const {first,third}=initial.set??{};
  const hit=initial.d?.hit,lead=initial.d?.lead,close=initial.d?.close;
  let count,brake;
  // Resolve boundaries from this set, including inherited timing.
  while(tape.length<1800 && !sim.done()){
    const t=tape.length,g=sim.view(),p=job.bots.careful(sim);
    if(p.down&&!tape.at(-1)?.down)starts.push(t);
    if(!p.down&&tape.at(-1)?.down)lifts.push(t);
    if(g.phase==='count')count??=t;
    if(n===2&&g.i===0)brake=Math.floor(g.f.land*.71);
    tape.push({...p});
    sim.step(p);
    if([1,2,3,5,6,7,8,9].includes(n) && lifts.length>=(n===5||n===6||n===8?2:1))break;
    if(n===4&&t>=330)break;
  }
  const end=tape.length-1;
  let cuts;
  switch(n){
    case 1:tape[third].down=false;cuts=[[0,170],[first-52,third,true]];break;
    case 2:cuts=[[0,110],[Math.max(0,brake-83),brake+46],[end-95,end,true]];break;
    case 3:cuts=[[0,100],[hit-lead-20,hit+16],[close-44,end,true]];break;
    case 4:cuts=[[0,147],[147,302]];break;
    case 5:cuts=starts.slice(0,2).map((t,i)=>[t-36,lifts[i],true]);break;
    case 6:cuts=options.place?[[0,lifts[1],true]]:[[starts[1]-52,lifts[1],true]];break;
    case 7:cuts=[[0,end,true]];break;
    case 8:cuts=[[0,starts[0],false],[starts[1]-51,starts[1],false]];break;
    case 9:cuts=[[0,count-1],[count,end,true]];break;
  }
  return {create,tape,cuts};
}
export function rehearsal(job,options){
  const n=job.meta.number,{create,tape,cuts}=lessonFilm(job,options);
  let scene,at,end,release,move=0,pass=0,misses=0,stage='show',idle=0;
  let origin,down,held,delay=0,prior,feedback='',waitUp=false,complete=false,started=false;
  function reset(show=false,message=''){
    [at,end,release]=cuts[move];
    scene=create();
    for(let i=0;i<at;i++)scene.step(tape[i]);
    stage=show?'show':pass?'alone':'together';
    feedback=message;
    idle=delay=0;origin=prior=null;down=held=started=false;
  }
  reset(true);
  function retry(message,p){
    misses++;
    waitUp=!!p.down;
    reset(false,message);
  }
  function show(){
    waitUp=false;
    reset(true);
  }
  function advance(){
    scene.step(tape[at]);
    if(at<end){at++;return;}
    if(stage==='show'){
      reset();
      return;
    }
    if(++pass===2){
      pass=0;
      if(++move===cuts.length){complete=true;return;}
    }
    misses=0;
    const lift=held;
    reset(!pass);
    waitUp=lift;
  }
  function aim(){
    const p=tape[at];
    if(p.x!=null)return p;
    for(let j=at+1;j<=end;j++)if(tape[j].down)return tape[j];
    return tape[at-1];
  }
  function step(p){
    if(complete)return;
    const demo=stage==='show';
    if(waitUp){if(!p.down)waitUp=false;else return;}
    const ref=tape[at],target=aim();
    if(demo){
      if(p.down)feedback=C.watch;
      // Slow down the five-frame flick and make the lift visible.
      if((n===5&&ref.down||at===end) && ++delay<(at===end?22:5))return;
      delay=0;
      advance();return;
    }
    if(!prior || !!p.down!==down || p.down&&near(p,prior,n)>.002)idle=0;
    else if(++idle>=360){show();feedback=C.idle;return;}
    const wasDown=down;
    prior={...p};down=!!p.down;
    if(n===8 && p.down && scene.view().ready){
      if((p.x>=.5)!==(scene.view().offer.loop===1))return retry(C.wrongTown,p);
      started=held=true;at=end;return advance();
    }
    if(!started && !ref.down && at!==end){
      if(p.down)return retry(C.early,p);
      if(feedback && ++delay<52)return;
      feedback='';
      advance();return;
    }
    if(at===end&&release){
      if(p.down){
        if(n===5||n===7){
          const final=tape[at-(n===7?1:0)];
          if(near(p,final,n)>.047)return;
        }
        feedback=C.lift;return;
      }
      held=false;
      return advance();
    }
    if(!p.down){
      if(!started && wasDown)return retry(feedback||C.follow,p);
      if(started)return retry(n===1||n===9&&move===1?C.earlyLift:C.dropped,p);
      return;
    }
    const spread=Math.min(.205,(pass?.064:.11)+.024*misses);
    const error=near(p,target,n);
    if(n===8 && ((p.x>=.5)!==(target.x>=.5) || p.y<.55))return retry(C.wrongTown,p);
    if(n!==8 && error>spread){
      feedback=Math.abs(p.x-target.x)>Math.abs(p.y-target.y)||n<=2?
        (p.x<target.x?C.right:C.left):(p.y<target.y?C.down:C.up);
      return;
    }
    started=held=true;
    origin??={...p};
    feedback='';
    // A stationary point inside a wide guide cannot substitute for a
    // slide. Check real displacement in the direction of the stroke.
    const first=tape[cuts[move][0]].down?tape[cuts[move][0]]:tape[at];
    const finish=tape[release?end-1:end];
    if(n===5||n===7){
      const dx=finish.x-.5,dy=finish.y-.72;
      const correct=n===7?p.y-origin.y>.045:
        (p.x-origin.x)*dx+(p.y-origin.y)*dy>.038*Math.hypot(dx,dy);
      if(at===end-1&&!correct){feedback=C.follow;return;}
    }else if(n!==8 && n!==6 && (n!==9||!move) && (n!==3||move!==2)){
      const dx=ref.x-first.x,dy=n<=2?0:ref.y-first.y;
      if(Math.hypot(dx,dy)>.032 && (p.x-origin.x)*dx+(p.y-origin.y)*dy<.009*Math.hypot(dx,dy)){
        feedback=C.follow;return;
      }
    }
    advance();
  }
  return {
    step,show,select(i){move=Math.min(i,cuts.length-1);show();},view:()=>scene.view(),get done(){return complete;},
    get stage(){return stage;},get index(){return move;},
    get stroke(){return at;},get help(){return misses;},
    get message(){return waitUp?C.lift:feedback;},
    get hand(){const target=aim();return {...target,down:!waitUp&&!!tape[at].down};},
    get lift(){return at===end&&release;},
    get alpha(){return stage==='show'?.94:stage==='together'?.78:Math.min(.78,.34+.12*misses);}
  };
}
export function cueIndex(n,g){
  switch(n){
    case 1:return Number(g.t>=g.set.first-60);
    case 2:return g.f?.peck&&!g.struck&&Math.abs(g.t-g.f.beat)<42?2:g.t>=g.f?.land*.52?1:0;
    case 3:return g.t>=g.d.close-1?2:g.t>=g.d.hit-g.d.lead?1:0;
    case 4:return g.i%2;
    case 5:return g.phase==='ready'?2:Math.min(1,g.next?.lane??0);
    case 6:return g.phase==='place'?1:g.phase==='ready'?2:0;
    case 8:return g.phase==='ready'?1:0;
    case 9:return g.phase==='turn'?2:Number(g.phase==='count');
    default:return 0;
  }
}
export function prompt(n,g,i){
  if(n===1&&i && g.phase==='hold'){
    const k=g.set.knocks.filter(t=>t<=g.t).length;
    if(k)return W.count[k-1];
  }
  if(n===2&&i===2 && g.t>=g.f.beat-1)return C.peck;
  if(n===3 && i===2)return g.t>=g.d.close-1?C.lift:C.wait;
  if(n===5 && i!==2)return C.flick[g.next?.lane??0];
  if(n===6 && g.phase==='place')return C.moves[5][1];
  if(n===8 && g.phase!=='ready')return g.ready?C.town[g.offer.loop]:C.moves[7][0];
  if(n===9 && i===1 && g.knocks>=3)return C.lift;
  return C.moves[n-1][i];
}
// Assistance is limited to a nearby moving hand. An untouched control
// never follows the path, starts a flick, taps a town or lets go.
export function guideHand(n,g,p,target,memory){
  if(!p.down || !Number.isFinite(target?.x))return p;
  const d=dist(p,target,n);
  if(memory.last && dist(p,memory.last,n)>.001)memory.moving=24;
  memory.last={...p};
  if(!memory.moving || d>.19)return p;
  memory.moving--;
  const amount=(n===4?.48:.82)*Math.min(1,(.19-d)/.045);
  return {...p,x:clip(p.x+(target.x-p.x)*amount),
    y:clip(p.y+((target.y??p.y)-p.y)*amount)};
}
