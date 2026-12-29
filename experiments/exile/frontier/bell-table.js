import { onControl } from '../../kit/pause.js';
import { panelKeys } from './input.js';
import { esc, icon } from './icons.js';
import { itemIcon } from './goods-art.js';
import { GOODS } from './progress.js';
import { guardRideExit } from './ride-exit.js';
import { advance, bestWithThree, cheapest, localBoard, options, ready, sacks, startShift, stock } from './bell-shift.js';

const crowns=n=>n+(n===1?' crown':' crowns');
const label=key=>GOODS[key].name.toLowerCase();
const sack=n=>n+(n===1?' sack':' sacks');
const turns=n=>n+(n===1?' turn':' turns');
const cost=n=>itemIcon('coin')+crowns(n);
const entry=(id,body,attributes='')=>'<button type="button" data-turn="'+id+'" '+attributes+'>'+body+'</button>';

// Four chalk outlines on the bed mark the minimum load. Extra sacks
// stack above them. The dawn light advances with decisions, never time.
function cart(s){
  const x=98+(5-s.turns)*46;
  const load=Array.from({length:Math.max(4,sacks(s))},(_,i)=>{
    const mark=i<sacks(s);
    return '<g transform="translate('+(i<4?144+i*35:161+(i-4)*35)+' '+(i<4?78:51)+')">'+
      '<path d="M-13 0Q-20-8-5-25L-9-31Q-3-34 1-31L8-33 5-24Q20-6 13 0Q0 4-13 0Z" '+
      (mark?'fill="#dbad65" stroke="#5d3926"':'fill="#25323c66" stroke="#f1dfa8" stroke-dasharray="3 3"')+'/>'+
      (mark?'<path d="M-11-8Q-10-16-4-21M-6-31L-3-26" stroke="#fee9a7" stroke-width="3" fill="none"/>'+
        '<path d="M-7-24h14M-6-20h10m2 6-2 9" stroke="#854f30" stroke-width="2"/>':'')+'</g>';
  }).join('');
  return '<svg class="bellView" aria-hidden="true" viewBox="0 0 420 118" preserveAspectRatio="xMidYMid slice">'+
    '<defs><linearGradient id="bellSky" x2="0" y2="1"><stop stop-color="#719aab"/><stop offset=".49" stop-color="#fbc486"/><stop offset="1" stop-color="#df8d73"/></linearGradient>'+
    '<g id="bellFir" fill="currentColor"><path d="M0 0-7 17-4 15-11 29-6 27-14 41H14L6 27 11 29 4 15 7 17Z"/></g>'+
    '<g id="bellWheel" fill="none" stroke="#34232a"><circle r="15" fill="#493536" stroke-width="3"/><circle r="12" stroke="#b17747" stroke-width="3"/>'+
    '<path d="M-11 0h22M0-11v22M-8-8 8 8M8-8-8 8" stroke-width="2" stroke="#c08848"/><circle r="3" fill="#ffd88e"/></g></defs>'+
    '<rect width="420" height="118" fill="url(#bellSky)"/><circle cx="'+x+'" cy="'+(40-s.turns*2)+'" r="22" fill="#fff3bb"/>'+
    '<path d="M0 40 40 19 93 52 125 38 153 47 221 14 248 25 285 14 343 36 370 18 420 41V90H0" fill="#a47269"/>'+
    '<path d="m184 32 37-18 26 12-21-4-8 5-8-3Zm79-10 23-8 19 8-22-3-8 4Z" fill="#e7b698"/>'+
    '<path d="M0 55Q65 32 124 49T259 41Q340 22 420 48V100H0" fill="#536e70"/>'+
    [0,20,43,86,97,122,275,302,319,333,391,406].map((n,i)=>'<use href="#bellFir" transform="translate('+n+' '+(24+i%3*9)+') scale('+(i%2?1.2:.91)+')" color="#2b5559"/>').join('')+
    '<path d="M0 58Q110 70 200 56T420 58V118H0Z" fill="#71826a"/>'+
    '<g stroke="#433235" stroke-width="2"><path d="M10 48H71V87H10Z" fill="#d29660"/>'+
    '<path d="M18 48v39m47-39v39M7 45l21-23h35l15 23Z" fill="#55383b"/><path d="M10 49h62L59 31H26Z" fill="#993f32"/>'+
    '<path d="M19 50h10l10-19h-9ZM42 50h10l-3-19h-6ZM61 50h8l-10-19h-5Z" stroke="none" fill="#f4c17c"/>'+
    '<path d="M22 55h39v18H22Z" fill="#4c3440"/><path d="M4 72h73v15H4Z" fill="#9b5c40"/>'+
    '<path d="M345 36h37v55h-37Z" fill="#c99366"/><path d="M340 37l23-31 24 31Z" fill="#693f3a"/>'+
    '<path d="M353 61V48q10-13 20 0v13Z" fill="#29303a"/><path d="M355 57q3-3 3-8 5-6 10 0 0 5 3 8Z" fill="#ffcf64"/>'+
    '<path d="M358 90V76q6-10 12 0v14" fill="#53383b"/></g>'+
    '<path d="M0 88Q150 79 420 92V118H0Z" fill="#46534b"/><path d="M0 104 420 91V109L0 116Z" fill="#b99363"/>'+
    '<ellipse cx="205" cy="109" rx="125" ry="6" fill="#3f333390"/>'+load+
    '<path d="M70 88L119 78H277V91H117Z" fill="#a86c42" stroke="#473033" stroke-width="3"/>'+
    '<path d="M122 82H274" stroke="#f1b86b" stroke-width="2"/><use href="#bellWheel" x="155" y="96"/><use href="#bellWheel" x="249" y="96"/></svg>';
}

function bowls(s,who){
  return '<div class="bellBowls" role="group" aria-label="Choose who eats">'+['you','mate'].map((id,i)=>{
    const food=s[id],name=i?'Workmate':'You';
    return entry(id,'<span class="bellBowl">'+(food?itemIcon(food.key):'')+'</span><span><b>'+name+'</b><small>'+
      (food?'Fed':id===who?'Next bowl':'Hungry')+'</small></span>',
    food?'disabled':'aria-pressed="'+(id===who)+'"');
  }).join('')+'</div>';
}

function actions(s,who){
  const final=ready(s),lot=cheapest(s);
  const rows=options(s).map((q,i)=>{
    const t=turns(q.time);
    const [pic,title,detail]=q.id==='buy'?
      [lot?itemIcon(lot.key):icon('basket'),lot?'Buy '+label(lot.key):'Stall empty',
        lot?cost(lot.price)+' · '+lot.left+' left':'No food for sale']:
      q.id==='bread'?[itemIcon('bread'),'Packed flatbread',s.packed?'One from home':'Already eaten']:
      q.id==='wash'?[itemIcon('meal'),'Wash pans',q.enabled?'Earn a bowl':'Need two turns']:
      [icon('go'),'Load together',lot?.price<=3?'Porter pays '+crowns(lot.price):'Porter goes hungry'];
    return entry(q.id,'<span class="bellFood">'+pic+'</span><span><b>'+title+'</b><small>'+detail+'</small></span>'+
      '<span class="bellCost">'+(final&&q.enabled?sack(q.total):t)+(final&&q.enabled&&q.time?'<small>'+t+'</small>':'')+'</span>',
      'aria-keyshortcuts="'+(i+1)+'"'+(q.enabled?'':' disabled'));
  });
  return '<div class="bellActions" aria-label="'+(final?'Finish the shift':who==='you'?'Feed yourself':'Feed your workmate')+'">'+rows.join('')+'</div>';
}

function outcome(s,last){
  const total=sacks(s),won=total>=4;
  const title=!won?'The cart left short':s.late?'Three breakfasts':'Two breakfasts';
  const late=!s.late?'The late porter went hungry.':s.late.source==='haul'?'The late porter paid '+crowns(s.late.price)+'.':
    s.late.source==='wash'?'You washed pans for the late porter.':s.late.source==='buy'?'You paid for the late porter.':'You shared your packed lunch.';
  const best=bestWithThree(startShift(s.board));
  const reason=!won?'Feed your workmate early. They can lift while you wash.':
    !s.late||total<best?'Can you feed all three and load '+sack(best)+'?':'Best load with all three fed.';
  return '<div class="bellReceipt"><h3>'+title+'</h3><p>You lifted '+sack(s.carried)+'. Your workmate lifted '+s.help+'. '+late+'</p>'+
    '<p>All stall meals '+(stock(s)+s.sold.length)+' → '+stock(s)+' · Your purse 6 → '+crowns(s.coins)+'</p>'+
    '<p>'+reason+'</p>'+(last?'<small>Previous try · '+sack(sacks(last))+' · '+(last.late?3:2)+' fed</small>':'')+'</div>'+
    '<div class="bellAgain">'+entry('retry','Try again','class="mainBtn"')+entry('exit','Back to market')+'</div>';
}

function table(s,who,last){
  const n=sacks(s),final=ready(s),lot=cheapest(s);
  const before=cheapest(startShift(s.board));
  const ask=!lot?'The stall is empty.':before.price<lot.price?'The cheapest meal rose from '+before.price+' to '+crowns(lot.price)+'.':
    'A meal costs '+crowns(lot.price)+'.';
  const instruction=final?'The late porter has 3 crowns. '+ask+' Each turn you help costs one sack.':
    s.mate?'Your workmate is loading one sack per turn. Choose your breakfast.':
    s.you?'Choose your workmate’s breakfast. They can start loading next turn.':
    'Choose who eats first. Load 4 sacks. Your workmate lifts one per turn after eating.';
  return cart(s)+'<div class="bellTally"><span>'+(s.done?sack(n):n+' / 4 sacks')+'</span><span>'+turns(s.turns)+' left</span><span>'+cost(s.coins)+'</span></div>'+
    (s.done?outcome(s,last):'<div class="bellOrders">'+(final?'<h3>One more at the gate</h3>':'')+
      '<p>'+instruction+'</p>'+(final?'':bowls(s,who))+'</div>'+actions(s,who))+
    '<p class="bellFoot" id="bellFacts">Stock and prices come from this stall. Your household stays unchanged.</p>';
}

export function playShift(app,trigger,click){
  const board=localBoard(app);
  if(board)showShift(board,trigger,click);
}

export function showShift(board,trigger,click){
  const host=trigger?.closest('#panel');
  if(!board||!host||!trigger.isConnected||host.querySelector('dialog[open]'))return;
  const modal=document.createElement('dialog');
  modal.className='bellTable';
  modal.setAttribute('aria-labelledby','bellTitle');
  modal.setAttribute('aria-describedby','bellFacts');
  modal.setAttribute('data-plain','');
  modal.innerHTML='<header><div><small>Imagined · '+esc(board.place)+' · Day '+board.day+'</small><h2 id="bellTitle">Before the bell</h2></div>'+
    entry('exit',icon('x'),'aria-label="Back to market"')+'</header><div class="bellBody"></div><div class="a11y" role="status"></div>';
  host.append(modal);
  const body=modal.querySelector('.bellBody'),status=modal.lastElementChild;
  let s=startShift(board),who='you',last;
  function paint(){
    body.innerHTML=table(s,who,last);
    const next=body.querySelector('[aria-pressed="true"],.bellActions button:enabled,.bellAgain button');
    const cue=body.querySelector('.bellOrders,.bellReceipt');
    status.textContent=turns(s.turns)+' left. '+sack(sacks(s))+'. '+crowns(s.coins)+'. '+cue.querySelector('p').textContent;
    modal.scrollTop=0;
    next?.focus({preventScroll:true});
  }
  function finish(e){
    guardRideExit(e);
    modal.close();modal.remove();
    if(trigger.isConnected)trigger.focus({preventScroll:true});
  }
  function choose(key,e){
    if(key==='exit'){finish(e);return;}
    if(key==='retry'){last=s;s=startShift(board);who='you';}
    else if(key==='you'||key==='mate'){
      if(s[key])return;
      who=key;
    }else{
      const next=advance(s,who,key);
      if(s===next)return;
      s=next;
      who=ready(s)?'late':s.you?'mate':'you';
    }
    if(key!=='you'&&key!=='mate')guardRideExit(e);
    paint();
  }
  modal.addEventListener('click',e=>{
    e.stopPropagation();
    const button=e.target.closest('button[data-turn]');
    if(button?.isConnected&&!button.disabled)choose(button.dataset.turn,e);
  });
  modal.addEventListener('cancel',e=>{e.preventDefault();finish();});
  modal.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(e.key==='Tab'){panelKeys(e);return;}
    if(e.repeat&&['Enter',' ','Escape'].includes(e.key)){e.preventDefault();return;}
    if(e.key==='Escape'){e.preventDefault();finish();return;}
    if(e.repeat||onControl(e))return;
    if(!s.you&&!s.mate&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();choose(e.key==='ArrowLeft'?'you':'mate');return;
    }
    if(/^[1-4]$/.test(e.key)){
      e.preventDefault();body.querySelectorAll('.bellActions button')[Number(e.key)-1]?.click();
    }
  });
  guardRideExit(click);
  modal.showModal();paint();
}
