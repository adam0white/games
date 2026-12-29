// Each exercise owns its own valley. The only operations that bypass normal
// play are its initial conditions and the cut between the two trading posts.
import { addPlayer, command, createWorld, tick } from './simulation.js';
import { PLACES, geography } from './valley.js';
import { lotQuote, resale } from './economy.js';
import { button, esc, icon } from './icons.js';
import { Household } from './household-client.js';

const titles={
  bread:['Bread for two','Cook','grain'],
  sale:['Your first profit','Trade','coin'],
  ren:['An empty kitchen','Meet Ren','party'],
  barley:['The fifth bundle','Lambing Hill','grain']
};
const names=Object.keys(titles);
const foodGoal=40;
const run=(l,a)=>{
  if(!a||!command(l.w,l.p.id,a).ok)throw new Error('Exercise state changed');
};
const move=(p,to)=>{p.x=to.x;p.z=to.z;};
const yieldFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

// Advance Ren's ordinary work between frames, even on a slow phone.
// Closing the guide cancels the next batch and drops the practice world.
async function advance(l,goal,rest=false){
  const w=l.w;
  if(!Number.isInteger(goal)||goal>w.tick+6000)throw new Error('Invalid exercise time');
  while((rest?w.day:w.tick)<goal){
    const start=performance.now();
    do{
      if(rest)run(l,{kind:'rest'});
      else tick(w);
    }while((rest?w.day:w.tick)<goal&&performance.now()-start<6);
    if(l.pause)await l.pause();
    if(l.cancelled)return;
  }
}

async function begin(l){
  const w=l.w=createWorld({seed:l.id==='ren'?87201:3,difficulty:'hearth'});
  const p=l.p=addPlayer(w,'p1');
  if(l.id==='bread'){
    p.hunger=28;p.bag.grain=2;p.bag.bread=0;
    l.start=p.hunger;
    l.prompt='Raise Food by '+foodGoal+'. You have two barley.';
    l.actions={eat:'Eat 1 barley',bake:'Bake flatbread'};
  }else if(l.id==='sale'){
    l.start=p.bag.coin;p.bag.grain=0;
    l.buy=lotQuote(w,p,'camp','grain','buy',4);
    l.prompt='Buy at Greywood. Find a stall that will pay more.';
    l.actions={buy:'Buy 4 barley · '+l.buy.price+' crowns'};
  }else{
    await advance(l,22,true);
    if(l.cancelled)return;
    l.field=w.residents.ren.field;
    if(!l.field)throw new Error('No trip planned');
    const n=geography(w.seed).nodes[l.field.node];
    move(p,n);l.start=p.bag.grain;
    await advance(l,l.field.depart+10);
    l.prompt='Ren missed breakfast and set out for wild barley. You get there first.';
    l.actions={gather:'Gather the barley',leave:'Leave it for Ren'};
  }
}

async function answer(l,id){
  const {p,w}=l;
  if(l.id==='bread'){
    if(id==='bake'){
      run(l,{kind:'craft',id:'bread'});
      l.prompt='Two flatbreads. Eat one and keep one for the road.';
      l.actions={bread:'Eat 1 flatbread'};
      return;
    }
    run(l,{kind:'use',key:id==='eat'?'grain':'bread'});
    const gain=p.hunger-l.start;
    l.missed=gain<foodGoal;
    l.prompt='Food +'+gain+' ('+l.start+' to '+p.hunger+'). '+
      (l.missed?p.bag.grain+' barley left. Baking needs 2.':p.bag.bread+' flatbread left for later.');
    l.tip='Pack → Craft → Bake flatbread';
  }else if(l.id==='sale'){
    if(id==='buy'){
      run(l,l.buy);
      l.prompt='You paid '+l.buy.price+' crowns. Pick one of these two practice bids for all four. Practice skips the ride.';
      l.actions=Object.fromEntries(['crossing','fort'].map(site=>[site,
        PLACES[site].name+' · '+resale(w,p,site,'grain',4)+' crowns']));
      return;
    }
    move(p,PLACES[id]);
    const sale=lotQuote(w,p,id,'grain','sell',4);
    run(l,sale);
    const profit=p.bag.coin-l.start;
    l.missed=profit<=0;
    const result=profit?'You '+(profit>0?'earned ':'lost ')+Math.abs(profit)+' crowns.':'You broke even.';
    l.prompt='Greywood charged '+l.buy.price+' crowns. '+PLACES[id].name+' paid '+sale.price+'. '+result;
    l.tip='Bids can change on the road. Trade → Trade routes';
  }else{
    if(id==='gather')run(l,{kind:'gather',key:l.field.node});
    await advance(l,l.field.end+1);
    if(l.cancelled)return;
    const {stored}=w.residents.ren.harvest;
    l.prompt=stored?'Ren ate one measure and delivered '+stored+' to the stall at Reed Marsh.':
      'You took '+(p.bag.grain-l.start)+' barley. Ren walked back empty-handed.';
    l.tip='Journal → News';
  }
  l.actions={};l.complete=true;
}

// Only accept a choice that is currently displayed. Older buttons and
// double clicks cannot resolve the following step or target a live game.
export async function practise(app,value,redraw,signals,pause=yieldFrame){
  let l=app.lesson;
  if(value==='list'){
    closeLesson(app,signals);
    signals.screen('help');redraw(false);return;
  }
  const [id,step,action]=value.split('|');
  if(!Object.hasOwn(titles,id))return;
  if(!step){
    if(l&&!l.complete&&!l.error)return;
    signals.mark(l?.id===id?'replayLesson':'claimLesson');
    signals.screen('lesson');
    l=app.lesson={id,pause,step:0};
  }else if(!l||id!==l.id||l.busy||l.complete||l.error||step!==String(l.step)||!Object.hasOwn(l.actions,action))return;
  l.busy=true;
  try{
    if(id==='ren'||id==='barley')redraw(false);
    if(id==='barley'){
      l.worker??=new Household({});
      const {moment}=await l.worker.ask('barley',action);
      Object.assign(l,moment);
      if(l.complete)l.worker.close();
    }else if(step)await answer(l,action);
    else await begin(l);
  }catch{
    l.worker?.close();
    l.error=true;
  }
  if(l!==app.lesson)return;
  l.busy=false;l.step++;
  if(l.complete)signals.mark('finishLesson');
  redraw(false);
}

export function closeLesson(app,signals){
  if(!app.lesson)return;
  if(!app.lesson.complete)signals.mark('leaveLesson');
  app.lesson.worker?.close();
  app.lesson.cancelled=true;app.lesson=null;
}

const practiceButton=(v,label,css='')=>button('practice',label,{value:v,css});
export function practiceView(l,guard=false){
  if(!l)return '<div class="practiceList">'+names.map(id=>{
    const [name,what,sym]=titles[id];
    return practiceButton(id,icon(sym)+'<span>'+name+'<small>'+what+'</small></span>'+icon('next',16));
  }).join('')+(guard?button('ride',icon('shield')+'<span>Guard and strike<small>Practise a parry</small></span>'+icon('next',16),{value:'guard'}):'')+'</div>';
  const name=titles[l.id][0],next=names[names.indexOf(l.id)+1];
  const retryFirst=l.missed||l.error;
  const retry=l.complete||l.error?practiceButton(l.id,'Retry',retryFirst?'mainBtn':''):'';
  const onNext=l.complete&&next?practiceButton(next,'Next · '+titles[next][0],retryFirst?'':'mainBtn'):'';
  const stats=()=>l.stats?l.stats:l.id==='bread'?'Food '+l.p.hunger+' / 100 · '+l.p.bag.grain+' barley · '+l.p.bag.bread+' flatbread':
    l.id==='sale'?l.p.bag.coin+' crowns · '+(l.p.bag.grain)+' barley':'Day '+l.w.day+' · Reed Marsh';
  const body=l.error?'<p role="status">This exercise couldn’t load.</p>':l.busy?'<p role="status">'+(l.id==='barley'?l.step?'Waiting for the stall…':'Walking to Lambing Hill…':'Walking to the marsh…')+'</p>':
    '<b>'+esc(stats())+'</b><p role="status">'+esc(l.prompt)+'</p>'+
    (l.tip?'<p class="small">'+esc(l.tip)+'</p>':'')+'<div class="line">'+Object.entries(l.actions)
      .map(([action,label])=>practiceButton([l.id,l.step,action].join('|'),esc(label))).join('')+'</div>';
  return '<section class="practice"><div class="kicker">Practice · Separate valley</div><h3>'+name+'</h3>'+
    '<div role="group" aria-label="Exercise">'+body+'</div><div class="line">'+
    (retryFirst?retry+onNext:onNext+retry)+practiceButton('list','All lessons')+'</div></section>';
}
