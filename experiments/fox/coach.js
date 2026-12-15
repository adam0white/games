// The example is a separate run. Its samples never reach the contract for
// a take, a payment or a helper. The learner moves the example one stroke
// at a time. Off the path, the picture waits for the learner's hand.
import {words as W} from './text.js';
const C=W.coachWords;
const dist=(a,b,n)=>Math.hypot(a.x-b.x,n===1||n===2?0:a.y-b.y);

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
    case 5:cuts=starts.slice(0,2).map((t,i)=>[t-36,lifts[i]]);break;
    case 6:cuts=options.place?[[0,lifts[1],true]]:[[starts[1]-52,lifts[1],true]];break;
    case 7:cuts=[[0,end]];break;
    case 8:cuts=[[0,starts[0],false],[starts[1]-51,starts[1],false]];break;
    case 9:cuts=[[0,count-1],[count,end,true]];break;
  }
  return {create,tape,cuts};
}
export function rehearsal(job,options){
  const n=job.meta.number,{create,tape,cuts}=lessonFilm(job,options);
  let scene,at,end,start,press,move=0,misses=0,stage,age,origin,complete=false;
  let timed,rest,held=0,wrong=false,moved=false,assisted=false,hint='',feedback='';
  // Only the demonstration has a clock. Stop the example at contact so
  // the lane, town or moving light cannot go by before the player starts.
  function seek(t){
    while(at<t)scene.step(tape[at++]);
  }
  function reset(show){
    [start,end,timed]=cuts[move];
    press=start;
    while(press<end && !tape[press].down)press++;
    scene=create();at=0;
    seek(show?start:press);
    stage=show?'show':'wait';
    rest=origin=null;age=held=0;wrong=moved=assisted=false;hint=feedback='';
  }
  function show(){reset(true);}
  show();
  function finish(){
    if(++move===cuts.length){complete=true;return;}
    misses=0;
    show();
    feedback=C.goodMove;
  }
  const last=()=>tape[end].down?end:end-1;
  const aim=()=>tape[Math.max(press,Math.min(last(),at))];
  const flick=n===5||n===7;
  function direction(){
    const dx=tape[last()].x-tape[press].x,dy=tape[last()].y-tape[press].y;
    return C.directions[Math.abs(dx)>Math.abs(dy)?(dx<0?0:1):(dy<0?2:3)];
  }
  function correction(p){
    if(wrong)return C.chooseAgain;
    if(timed)return C.keepHolding;
    if(flick && origin)return C.sweep[n===7?2:move];
    const target=aim();
    const dx=target.x-p.x,dy=n<=2?0:target.y-p.y;
    return C.slide(dx,dy,!!origin);
  }
  function missed(){
    if(wrong)return C.missedTown;
    if(!origin)return C.missedMark;
    const g=scene.view();
    if(n===1 && timed)return C.heldKnocks[g.set.knocks.filter(t=>t<=g.t).length];
    if(n===9 && timed)return C.heldFlashes[g.knocks];
    return timed?C.earlyLift:flick?C.missedSweep:C.shortSlide;
  }
  function swept(p){
    const target=tape[last()];
    const dx=target.x-tape[press].x,dy=target.y-tape[press].y;
    return (p.x-origin.x)*dx+(p.y-origin.y)*dy>.038*Math.hypot(dx,dy);
  }
  function step(p){
    if(complete)return;
    if(stage==='show'){
      if(!p.down){
        // 2.5 seconds, including a readable contact and release. Execute
        // every underlying sample even for a long three-knock sequence.
        if(++age>=150)return reset(false);
        if(age<=42)seek(start+Math.floor((press-start)*age/42));
        else seek(press+Math.floor((end-press)*Math.min(1,(age-42)/90)));
        return;
      }
      reset(false);
    }
    if(stage==='wait'){
      if(!p.down){if(++age>=480)show();return;}
      stage='try';
      feedback='';
      if(n===8)wrong=p.y<.55 || (p.x>=.5)!==(aim().x>=.5);
    }
    if(!p.down){
      // A quick flick can finish between animation frames. For holds,
      // allow the last 400 ms at 60 Hz, never an untouched tap.
      if(n===5 && origin && dist(origin,p,n)>.038 && !swept(p)){
        const reason=C.wrongFlick(direction());
        misses++;reset(false);feedback=reason;return;
      }
      if(origin && !wrong && (at===end || (flick?swept(p):at>=end-24)))return finish();
      const reason=missed();
      misses++;reset(false);feedback=reason;return;
    }
    held++;
    if(held===180 && !(origin && at===end))hint=correction(p);
    if(wrong || origin && at===end)return;
    // A timed cut teaches only the release, even off the mark.
    if(timed){
      origin??={...p};
      seek(at+1);
      return;
    }
    // Holding still after the hint plays out the remaining stroke, even
    // if the hand stopped halfway. A valid start and lift are still needed.
    if(hint && origin && !assisted){
      if(!rest || dist(p,rest,n)>.025)rest={...p,since:held};
      assisted=held-rest.since>=90;
    }
    if(assisted)return seek(at+1);
    const target=aim(),spread=Math.min(.205,.11+.024*misses);
    if(n!==8 && dist(p,target,n)>spread)return;
    origin??={...p};
    if(n===8)return;
    if(flick){
      if(swept(p))seek(end);
      else seek(Math.min(at+1,last()));
      return;
    }
    // An over-wide tolerance must not turn a slide into holding still.
    // Once a stroke has moved, crossing its origin on the return leg
    // must not strand the player at a target already under the bar.
    moved ||= dist(p,origin,n)>=.009;
    if(!moved && dist(target,tape[press],n)>.032)return;
    seek(Math.min(at+1,end));
  }
  function message(){
    const i=n-1;
    if(stage==='show')return feedback+C.watch(C.lesson[i][move]);
    if(stage==='wait' && feedback && age<120)return feedback;
    if(stage==='wait')return n===8?C.tapHere(scene.view().offer.loop):n===5?C.flickHere(direction()):C.yourTurn;
    if(origin && at===end && held>90)return C.lift;
    if(hint)return hint;
    if(n===8)return wrong?C.wrongTown:C.tapTown;
    return C.lesson[i][move];
  }
  return {
    step,show,select(i){move=Math.min(i,cuts.length-1);show();},view:()=>scene.view(),get done(){return complete;},
    get stage(){return stage;},get index(){return move;},
    get start(){return tape[press];},
    get stroke(){return at;},get help(){return misses;},
    get message(){return message();},
    get hand(){
      const down=stage==='show'?age>=42 && age<132:stage==='wait'||!wrong && !(origin && at===end);
      return {...aim(),down};
    },
    get want(){
      if (stage==='show') return 'none';
      if (this.lift || wrong) return 'lift';
      if (n===8) return 'tap';
      if (n===5) {
        const dx=tape[last()].x-tape[press].x,dy=tape[last()].y-tape[press].y;
        return Math.abs(dx)>Math.abs(dy)?dx<0?'flick-left':'flick-right':dy<0?'flick-up':'flick-down';
      }
      return stage==='wait'?'press':timed?'hold':'drag';
    },
    get lift(){return stage==='try' && !!origin && at===end;},
    get dots(){
      if(move!==1)return;
      const g=scene.view();
      if(n===1)return g.set.knocks.filter(t=>t<=g.t).length;
      if(n===9)return g.knocks;
    }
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
