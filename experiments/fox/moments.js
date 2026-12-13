// A sheet covers the previous pose. The second side picks out a real place
// on stage. Only the player turns a sheet or completes its first gesture.
import { handMark, windowSeat } from './kitchen.js';
import { freeEdge,labelBoxes } from './hands.js';
import { words as W } from './text.js';
import { composition } from './jobs/moon/theatre.js';
import { sheet } from './paper.js';
import { excerpt } from './thread.js';
import * as cast from './cast/index.js';

const targets = {
  result:'verdict', offer:'go', counter:'wallet', thread:'threadButton', production:'playNext',
  retake:'moonTale', flow:'wallet', hard:'settings', wick:'wicks', cloth:'cloth', seats:'seats',
  forecast:'encore', encore:'curtain', factor:'liveHelper', reels:'kept', compare:'kept',
  waiting:'income', trick:'stars', stars:'wallet', buyer:'auto', auto:'auto', tourChoice:'tour',
  tour:'curtain', orders:'encore', order:'climb', class:'school', specialty:'curtain',
  open:'open', opening:'climb', ending:'kind',
};
const hud = ['playStatus','moveCue','homeNow','pauseTake','undoBuy','endCopy','title','progress','thread','card','house','cues','echo','wallet','discovery','exitScene','bank','tip','inheritance',
  'finger','caption','settings','payoff','countIn','flourish','banner','setBar','skip','travel','duo'];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
export function paperStage(get,options) {
  const paper=get('paper'), button=get('spot'), stage=get('stage'), hand=get('guideHand');
  let old, anchor, clip, frame, start;
  function hide() {
    for(const k of ['paper','unfold','spot','guideHand','splice','skipSpot']) get(k).hidden=true;
    get('theatre').inert=false;
    paper.dataset.state='';
    if(old) for(const [k,value] of old) get(k).hidden=value;
    old=clip=anchor=null;
    start=undefined;
    stage.dataset.prompt='';
    get('unfold').blur();
    button.blur();
  }
  function read(run) {
    const {id,reason}=run.fold;
    paper.dataset.state='read';
    paper.dataset.rest=String(run.rest);
    paper.dataset.reason=reason;
    paper.hidden=false;
    old=hud.map(k=>[k,get(k).hidden]);
    for(const k of hud) get(k).hidden=true;
    stage.dataset.marks='0';
    get('theatre').inert=true;
    sheet(get,id,options().motion);
  }
  function locate() {
    const {id,n,target}=anchor;
    const w=hand.clientWidth,h=hand.clientHeight;
    const box = stage.getBoundingClientRect?.() ?? {left:0,top:0,width:w,height:h};
    const rect = target!=='stage' && get(target)?.getBoundingClientRect?.();
    let x=box.left+.5*box.width, y=box.top+.42*box.height;
    let width=60,height=48;
    if (clip) {
      const panel=get('splice').getBoundingClientRect?.();
      y=panel ? panel.bottom-45 : h*.69;
      width=190;
    } else if (id.startsWith('face') || id==='groups' || id==='crowd') {
      const house=stage.dataset.scene==='house' || stage.dataset.hold==='result';
      const card=get('card').getBoundingClientRect?.();
      const layout=!house && !get('card').hidden && composition(box.width,box.height,
        card && {width:card.width,left:card.left,right:card.right,top:card.top-box.top});
      const left=layout?.left??0;
      const p=windowSeat(box.width-left,layout?.height??box.height,n,id.startsWith('face')?n-1:Math.min(9,n-1),house);
      x=box.left+left+p.x; y=box.top+p.y;
      width=height=Math.max(44,p.r*3);
      if(house && (id==='groups'||id==='crowd')) {
        x=box.left+box.width*.813;
        width=Math.max(width,10*p.r);
        if (id==='crowd') y=box.top+box.height*.485;
      }
    } else if (rect?.width && rect.height) {
      x=rect.left+rect.width/2; y=rect.top+rect.height/2;
      width=clamp(rect.width+4,44,w-6);height=clamp(rect.height+4,44,104);
    } else if (id==='longWick') {
      x=box.left+box.width*(options().handed==='leftHand'?.292:.18);
    } else if(id==='sharp' || id==='wide') {
      x=box.left+box.width*.50;
      y=box.top+box.height*.35;
      width=box.width*.34;
      height=box.height*.34;
    } else if (id==='copy') {
      x=box.left+box.width*.54; y=box.top+box.height*.8;
    }
    x=clamp(x,width/2+3,w-width/2-3); y=clamp(y,height/2+3,h-height/2-3);
    Object.assign(button.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});
    Object.assign(anchor,{x,y,w,h,width,height});
    anchor.edge=freeEdge({left:x-width/2,top:y-height/2,width,height},w,h,labelBoxes());
  }
  function use(run,n,source) {
    const id=run.fold.id;
    let target=targets[id]??(W.rig[id]?id:'stage');
    if(['encore','tour','school','open'].includes(target) && !get('curtain').hidden)target='curtain';
    anchor={id,n,target};
    const quiet=['settings','threadButton','finger','retry','go','homeNow'].filter(k=>k!==target);
    old=quiet.map(k=>[k,get(k).hidden]);
    for (const k of quiet) get(k).hidden=true;
    paper.hidden=false;
    paper.dataset.state='use';
    get('theatre').inert=true;
    stage.dataset.prompt=id;
    button.dataset.target=target;
    if (target!=='stage') get(target)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    button.dataset.join=source?'yes':'';
    button.textContent=source?W.stitch:W.tapSpot;
    const label = id.startsWith('face') ? W.greet(W.pages[id].name) :
      source ? W.stitch : W.caption([W.pages[id].name,W.tryHere]);
    button.setAttribute('aria-label',label);
    if(source) {
      const {job,link,take}=source;
      get('ends').textContent=W.linkTitle(W.rig[link.source],W.rig[link.to]);
      get('cue').textContent=link.label;
      get('splice').hidden=false;
      clip={job,tape:excerpt(job,take,link.from.tick),tick:link.from.tick};
    }
    button.hidden=hand.hidden=false;
    frame=-1;
    locate();
    button.focus?.({preventScroll:true});
    animate(performance.now());
  }
  function animate(now) {
    if(!anchor) return;
    start??=now;
    const elapsed=Math.max(0,now-start), reduced=options().motion==='reduced';
    if(get('skipSpot').hidden!==(elapsed<2000))get('skipSpot').hidden=elapsed<2000;
    const {x,y,w,h,width,height}=anchor;
    if(clip) {
      const i=reduced ? clamp(clip.tick-clip.tape[0].tick,0,119) : Math.floor(elapsed*.06)%120;
      if(frame!==i) {
        frame=i;
        const c=get('sample').getContext('2d');
        c.clearRect(0,0,360,200);
        clip.job.thumb(c,{x:0,y:0,w:360,h:200},clip.tape[i].pose,cast);
        const at=clip.tick-clip.tape[0].tick;
        cast.line(c,12,189,12+336*i/120,189,'#126552',5);
        cast.star(c,12+336*at/120,189,10,'#8d2818');
      }
    }
    if(hand.width!==w || hand.height!==h) {hand.width=w;hand.height=h;}
    const c=hand.getContext('2d');
    c.clearRect(0,0,w,h);
    // A press, then room for the player's hand. Never wait for the gesture.
    const u=reduced ? 1 : clamp(elapsed/980,0,1);
    const edge=anchor.edge;
    if(!edge)return;
    const d=11+(reduced?0:3*(1+Math.cos(u*Math.PI*3)));
    c.save();c.translate(edge.a+d*edge.dx,edge.b+d*edge.dy);c.rotate(edge.angle);
    handMark(c,0,0,edge.size,u<.64?.94:.94-.58*(u-.64)/.36);
    c.restore();
  }
  return {read,use,hide,animate,resize(){if(anchor) locate();}};
}
