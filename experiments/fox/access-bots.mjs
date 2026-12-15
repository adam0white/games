// Run the page, including its published visual cue and the player's ring.
// No labAssist for the two latched hands. Neither calls a job or writes a pose.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {page,tree} from './harness.mjs';
import {playtest} from './storage.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {list,roster} from './test-roster.mjs';
import {reviewSaves} from './fixtures.mjs';
import {radius} from './jobs/moon/theatre.js';
import {quality} from './take.js';
import {unpack as moon} from './jobs/moon/rules.js';

// EventTarget lacks browser default actions. Deliver capture, then emulate
// unconsumed Tab and native button activation. The game still owns focus.
export function key(p,key,type='both',shiftKey=false){
  const active=document.activeElement??document.body;
  const emit=kind=>{
    const e=new Event(kind,{cancelable:true});
    Object.defineProperty(e,'target',{value:active});
    Object.assign(e,{key,shiftKey});
    window.dispatchEvent(e);
    return e.defaultPrevented;
  };
  if(type!=='up' && !emit('keydown')){
    if(key==='Tab'){
      const root=['scene','sheet','drawer','returnChart'].find(k=>p.get(k).open)??
        (p.get('paper').hidden?'theatre':'paper');
      const order=tree(p.get,root).map(o=>o.el).filter(b=>!b.disabled&&!b.inert&&(b.tag==='button'||b.tabIndex===0));
      const i=order.indexOf(active);
      order[(i+1)%order.length]?.focus();
    }else if((key==='Enter'||key===' ') && active.tag==='button')active.fire('click',{detail:0});
  }
  if(type!=='down')emit('keyup');
}
export function controls(p,touch){
  const {get}=p;
  function press(el){
    if(typeof el==='string')el=get(el);
    assert.ok(el && !el.hidden && !el.disabled,el?.id);
    if(touch)el.click();
    else{
      for(let i=0;i<100 && document.activeElement!==el;i++)key(p,'Tab');
      assert.equal(document.activeElement?.id??document.activeElement,el.id??el,'Tab to '+(el.id||el.dataset.action));
      key(p,'Enter');
    }
    p.idle();
  }
  function clear(){
    for(let i=0;i<24;i++){
      if(get('scene').open||get('returnChart').open){
        if(touch)press(get('scene').open?'sceneSkip':'closeChart');
        else key(p,'Escape');
      }else if(!get('paper').hidden)press(get('unfold').hidden?'spot':'unfold');
      else return;
      p.idle();
    }
    assert.fail('blocked');
  }
  return {press,clear};
}
let career;
export async function ready(i,mode,method){
  const touch=method!=='keys',learn=mode==='learn',assist=method==='assist';
  const query='?labRunSource=agent'+(assist?'&labAssist=1':'');
  if(learn && i)career??=await reviewSaves();
  const file=!learn?unpack(structuredClone(saves.night)):i?career[i===1?'after-bow':list[i]+'-unlocked'].save:null;
  if(!learn)for(const book of [file.run,...Object.values(file.run.roles)])Object.assign(book,{guidedShow:true,guidedPlay:true,trained:true,shown:true});
  const store=new Map();
  if(file)store.set(playtest(query).slot,JSON.stringify({...file,at:Date.now()}));
  if(method==='tap')store.set('fox:set:tapHold','on');
  const p=await page(touch?390:1222,touch?844:883,store,query,false,false),{get}=p;
  const {press,clear}=controls(p,touch);
  clear();p.frames(32);clear();
  // Omit only the expensive background painting. The real host still
  // paints the hand, cues and kit ring and drives the real simulation.
  const job=roster.get(i+1),mount=job.mount;
  job.mount=()=>({draw(){},resize(){},dispose(){}});
  try{
  if(!file)press('begin');
  else{
    const dest=i?'parts':'stage';
    if(get('house').dataset.page!==dest)press(get('marks').children.find(b=>b.dataset.action==='page-'+dest));
    if(i){
      press('partTitle');
      press(get('rigs').children.find(c=>c.children[0].dataset.action==='part-'+(i+1)).children[0]);
    }
    clear();
    if(mode==='trick'){press('stars');press(get('tricks').children[i].children[1]);}
    else press(learn?'climb':mode==='take'?'moonTale':'playNext');
  }
  }finally{job.mount=mount;}
  clear();p.frame();
  assert.equal(get('stage').dataset.mode,mode);
  assert.equal(get('stage').dataset.job,list[i]);
  if(!touch){
    assert.equal(document.activeElement?.id,'stage');
    const tip=document.body.children.find(el=>el.classList.contains('kit-keys'));
    assert.ok(tip?.classList.contains('on') && tip.textContent.includes('Space'),list[i]+' first keyboard frame');
  }
  return p;
}
export function perform(p,n,method){
  const {get}=p, stage=get('stage'),touch=method!=='keys',assist=method==='assist';
  const w=stage.clientWidth,h=stage.clientHeight;
  const lesson=stage.dataset.mode==='learn';
  const tap=()=>{p.event('down',w*.54);p.event('up',w*.54);};
  const toggle=touch?tap:()=>key(p,' ');
  const move=dir=>{
    if(touch){const b=get('nudge'+dir);p.event('down',22,b);p.event('up',22,b);}
    else key(p,'Arrow'+dir);
  };
  let last='',lastMove=0,steps=0;
  for(;steps<11000 && get('card').hidden;){
    const {x,y,want}=window.__foxCue,ring=get('finger').ring;
    const held=get('latch').getAttribute('aria-pressed')==='true';
    if(assist){
      if(/^(press|tap|flick)/.test(want)||stage.dataset.wait)tap();
      steps+=5;p.frames(5);continue;
    }
    if(stage.dataset.wait || !held && /^(press|hold|drag|tap|flick)/.test(want)){
      if(n===8 && want==='tap' && x!==w*.5)move(x>w*.5?'Right':'Left');
      if(n===9 && want==='tap')for(let j=1;j<Math.round(x/w*5);j++)move('Right');
      toggle();lastMove=steps;
    }else if(held && want.startsWith('flick-')){
      const dir=want[6].toUpperCase()+want.slice(7);
      move(dir);if(!lesson)move(dir);toggle();
    }else if(held && (want==='lift'||want==='none'||want==='tap'))toggle();
    else if(held && ring && (want==='drag'||want==='hold')){
      const dx=x-ring.x,dy=y-ring.y;
      const step=[0,.012,.019,.017,.018,.09,.025,.024,.025,.012][n];
      const unit=n===1?10*radius(w,h):w;
      const scale=lesson||w<=600?.275:1;
      if(Math.abs(dx)>step*unit*.56)move(dx>0?'Right':'Left');
      if(n>2 && Math.abs(dy)>step*h*scale*.56)move(dy>0?'Down':'Up');
    }
    if(process.env.TRACE && (last!==want || steps%120===0)){
      console.log(steps,want,held,stage.dataset.hold,stage.dataset.wait,stage.dataset.stroke,Math.round(x),Math.round(y),ring);
      last=want;
    }
    steps++;p.frame();
  }
  assert.ok(!get('card').hidden,JSON.stringify([stage.dataset,window.__foxCue,get('finger').ring,lastMove]));
  if(!touch)p.frames(73);
  if(!touch)assert.ok(document.activeElement?.classList.contains('primary'),'focus result '+document.activeElement?.id);
  const {result,scene}=p.state();
  if(lesson){assert.ok(result.passed);return 'complete';}
  return result?(result.score??Math.round(100*quality(result.parts))):moon(scene.top).score;
}
export async function accessBots(filter='',modes=['learn','take','production','trick'],methods=['keys','tap','assist']){
  // The Node module cache keeps each simulated page alive. Release the
  // page graphs every three parts, even when called from the week bot.
  if(!filter){
    for(let i=0;i<list.length;i+=3)execFileSync(process.execPath,[
      fileURLToPath(import.meta.url),list.slice(i,i+3).join(','),modes.join(','),methods.join(',')
    ],{stdio:'inherit'});
    return;
  }
  let failures=0;
  const rows=[];
  for(const [i,id] of list.entries()){
    if(filter && !filter.split(',').includes(id))continue;
    const row={part:id,check:'PASS'};
    for(const method of methods)for(const mode of modes){
      if(method==='assist'&&mode==='trick'&&id!=='street')continue;
      const score=perform(await ready(i,mode,method),i+1,method);
      row[method+' '+mode]=score;
      if(score!=='complete' && score<(method==='assist'?1:60)){failures++;row.check='FAIL';}
    }
    rows.push(row);
    console.log(row.check,id,Object.values(row).slice(2).join(' '));
  }
  console.table(rows);
  assert.equal(failures,0);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  await accessBots(process.argv[2],process.argv[3]?.split(','),process.argv[4]?.split(','));
