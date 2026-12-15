import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkCard,collect} from './audit.mjs';
import {startLabel,startModes} from './receipt.js';
import {coinFor,coinImage} from './balances.js';
import {words as W} from './text.js';
assert.equal(new Set(W.coins.map((word,i)=>coinImage(i))).size,6);
W.coins.forEach((word,i)=>assert.deepEqual(coinFor(word),[i]));
assert.deepEqual(coinFor(W.restart),[]);
assert.deepEqual(coinFor(W.theatreHelp.recordings),[4,11]);
assert.deepEqual(coinFor(W.newTrick(2)+' · 60 echoes'),[0,2]);
import {page} from './harness.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const keys=new Map();
for(const [intro,table] of Object.entries(JSON.parse(read('labels.json'))))
  for(const [id,forms] of Object.entries(table))
    for(const form of forms) keys.set(id+'|'+form,intro);
function checkLabel(key){
  assert.doesNotMatch(key,/=>|\[object Object\]|\b(?:NaN|undefined|null)\b/);
  assert.ok(keys.get(key),'Unintroduced label '+key);
}
function checkModes(labelFor){
  const activities=new Map();
  for(const [id,modes] of Object.entries(startModes))for(const mode of modes){
    for(let part=1;part<=9;part++)for(const price of [null,0,20,2500,12000]){
      const label=labelFor(mode,part,price,id==='perform',id==='retry');
      if(activities.has(label))assert.equal(mode,activities.get(label),'ambiguous '+id+' label '+label);
      activities.set(label,mode);
    }
  }
}
checkModes(startLabel);
assert.throws(()=>checkModes(()=>W.again),/ambiguous/);
console.log('PASS distinct starts across nine parts, including a rejected duplicate label');
const labels=new Map();
function name(action,label){
  if(!labels.has(action))labels.set(action,label);
  assert.equal(label,labels.get(action),'Two labels for '+action);
}
// Amounts, subjects, the stage currently selected and the content of a
// linked announcement are data. Check their full text against the table
// as well as checking the verb shared by all entrances to that action.
function checkAction(id,label,el) {
  label=label.replace(/#(?:K|M|B|T)\b/g,'#');
  if(['climb','resultGoal','sale','joined','teachHint','flourish'].includes(id))
    return name(id+' '+el.dataset.to+' '+label,label);
  if(id==='wallet')return name(id,label.split(/ echo(?:es)?\b/)[0]);
  if(id==='partTitle')return name('choose part',label.split(' of ')[1].replace(/[▾▴]/g,''));
  if(id==='button')return name(el.dataset.action||label,label.split(' ').at(0));
  if(id==='previous'||id==='following')return name(id,label.split(' ').find(s=>s==='‹'||s==='›'));
  if(id==='encore'||id==='tour'||id==='school')return name(id,label.split(' ')[0]);
  if(id==='playNext')return name('perform',label);
  if(id==='moonTale')return name(label===W.frame.lessonButton?'Learn':'Practice',label);
  if(label===W.frame.show)return name('perform',label);
  if(id==='go'&&label===W.frame.watch)return name('watch',label);
  if(id==='go'&&label===W.frame.backStage)return name('back to stage',label);
  if(id==='retry'&&label===W.frame.practiceAgain)return name('practice again',label);
  if(id==='go'&&label.startsWith('Watch Helper '))return name('watch',label.split(' ').slice(0,2).join(' '));
  if(id==='begin')return name('begin',label);
  if((id==='go'||id==='retry') && label===W.again)return name('tell again',label);
  if(['retry','retake','perform','playNext','moonTale','go','tryPart','nextAction'].includes(id)){
    const activity=label.match(/^(Show|Practice)(?: the \w+)?(?: · about #| up to #)?$/);
    if(activity)return name(activity[1],activity[1]);
    if(label===W.repeatLesson)return name('repeat lesson',label);
    if(label.endsWith(' lesson'))return name('lesson',label.replace(/^\w+ lesson$/,'lesson'));
    if(label===W.repeatTrick)return name('repeat trick',label);
    if(id==='retake')return name('Practice',label);
  }
  if(id==='homeNow')return name('back to '+label,label);
  if(id==='undoBuy')return name('undo',label.split(' · ')[0]);
  if(id==='marklocked')return name(id+label,label);
  if(id.startsWith('mark'))return name(id,label.split(' · ')[0]);
  if(id==='close' && label===W.goHome)return name('return from room',label);
  if(['dismiss','close','shutShop'].includes(id))return name('close',label);
  if(id==='go' && /^Let .+ learn this one$/.test(label))return name('teach pupil',label.replace(/^Let .+ learn/,'Let helper learn'));
  if(id==='go' && label.startsWith('Show '))return name('teach',label.split(' ')[0]);
  if(id==='exitScene' && label===W.backTitleShort)return name('back to title',label);
  if((id==='go'||id==='exitScene') && label===W.backStage)return name('return',label);
  if(id==='reset'){
    // The amount of time lost is quote data. Validate the complete warning
    // and the common action independently.
    const [verb,warning,...other]=label.split(' · ');
    assert.ok(!other.length);
    if(warning)assert.match(warning,/^You will be slower for (?:about|over) # min$/);
    return name('confirm '+el.dataset.target,verb);
  }
  if(id==='auto' && /^(Pause |Resume |Win )/.test(label))return name(label.split(' ')[0]+' auto',label);
  if(id==='nextAction')return name(el.dataset.action,label);
  if(id==='stretch')return name('lesson',label);
  if(id==='encore'||id==='playNext'&&el.dataset.target==='encore')return name('preview bow',label);
  if(id==='playNext' && ['tour','school','open'].includes(el.dataset.target))return name('preview '+el.dataset.target,label);
  if(['go','perform','playNext'].includes(id))return name(label.includes('bird')?'fly':label.startsWith('Catch')?'catch':'tell',label);
  if(id==='threadButton'||id==='mapKey')return name('map',label===W.traceParts?W.thread:label.replace(/ (Bird|Moon|Bite)$/,''));
  if(id==='starterProp')return name((label.startsWith('Undo')?'undo ':'buy ')+el.dataset.item,label.split(' a show pays')[0]);
  if(id==='echo'||id==='counter')return name('balance',label.replace(/^# echo(?:es)?\b.*/,'echoes'));
  if(['lightWick','hangCloth','addSeats'].includes(id) && label.includes('next telling pays'))return name('offer '+id,label);
  if(['lightWick','hangCloth','addSeats'].includes(id))return name(el.disabled?'short':label.startsWith('Preview')?'preview':'buy',el.disabled?label.split(' ').at(-1):label.split(' ')[0]);
  if(id==='laterShow')return name('play for more',label.replace(/(applause|bookings?|records?|pupils?)\b/,'reward').replace(/more (echoes|points)$/,'more currency'));
  if(id.startsWith('max'))return name(el.disabled?'need two':'buy many',label.replace(/#(?:K|M|B|T)/g,'#'));
  if(Object.hasOwn(W.rig,id))return name(id,label.split(' Best ')[0].split(' First try')[0].replace(/ #$/,''));
  if(id==='auto')return name('buyer '+label.split(' · ')[0],label.split(' · ')[0]);
  if(['wicks','cloth','seats'].includes(id))return name(id,label.replace(/^✓ /,'').replace(/(?: ·)? #$/,''));
  if(id==='tryPart')return name('try',label.replace(/the .+$/,'the part'));
  if(id==='bank')return name('bank',label.split(' ')[0]);
  if(id==='connection'||id==='banner'||id==='nell'||id.startsWith('currency') || id.startsWith('ticket'))return name(id+' '+label,label);
  return name(id,label);
}
function target(tag,el,visible,w,h) {
  assert.ok(tag==='button'||el.getAttribute('role')==='button','button role');
  assert.ok(visible?.trim(),'visible label');
  assert.ok(el.getAttribute('aria-label')?.trim() || visible.trim(),'accessible name');
  assert.ok(el.handlers?.has('click') || el.handlers?.has('pointerdown') && el.handlers?.has('keydown'),'button without handler');
  assert.ok(w>=44 && h>=44,'small button');
}
const html=read('index.html'),css=read('style.css');
const {get}=await page(320,568);
get('card').hidden=false;
get('go').textContent=get('retry').textContent='Practice ~2';
assert.throws(()=>checkCard(get),/Duplicate button label "Practice ~2"/);
get('retry').hidden=true;
checkCard(get);
get('card').hidden=true;
console.log('PASS duplicate buttons rejected on the same visible result card');
const house=html.slice(html.indexOf('<section id="house"'),html.indexOf('<section id="card"'));
for(const [,id] of house.matchAll(/ id="(\w+)"/g)){
  const el=get(id),handlers=[...el.handlers??[]];
  if(el.tag==='button')assert.ok(handlers.includes('click'),id+' has no handler');
  if(!['loop','middle'].includes(id) && handlers.some(h=>/^pointer|^click/.test(h)))assert.equal(el.tag,'button',id);
}
for(const [,attrs] of html.matchAll(/<\w+([^>]*class="[^"]*\bbutton\b[^"]*"[^>]*)>/g)){
  assert.ok(get(attrs.match(/id="(\w+)"/)?.[1])?.handlers?.has('click'));
}
assert.match(css,/\.frame button\{[^}]*min-width:44px!important;min-height:44px!important/);
const reached=new Set(),buttons=new Set(),templates=new Set();
const frames=await collect(({key,id,label,button,el,place,get})=>{
  if(!reached.has(key)){checkLabel(key);reached.add(key);}
  if(!button)return;
  templates.add(key);
  checkAction(id,label,el);
  if(!get('house').hidden && get('paper').hidden && !get('scene').open){
    buttons.add(id);
    const box=k=>parseFloat(el.style['--floor-'+k])||44;
    target(el.tag,el,label,box('w'),box('h'));
    assert.notEqual(el.getAttribute('aria-label'),'');
    if(place==='theatre')assert.ok(get('saved').hidden);
  }
});
console.log({frames,labels:reached.size,buttons:buttons.size});
assert.ok(frames>=54000 && reached.size>=350 && buttons.size>=18);
assert.throws(()=>checkLabel('go|Unfamiliar term'),/Unintroduced/);
assert.throws(()=>checkLabel('verdict|New best · (n) => n'),assert.AssertionError);
assert.throws(()=>checkAction('retake','Try it',{}),/Two labels/);
const b=get('partTitle');
assert.throws(()=>target('div',b,'Parts',44,44),/role/);
assert.throws(()=>target('button',b,'',44,44),/visible/);
assert.throws(()=>target('button',b,'Parts',43,44),/small/);
assert.throws(()=>target('button',get('house'),'Parts',44,44),/handler/);
console.log('PASS first-run label audit ·',frames,'frames,',reached.size,'label templates,',templates.size,'button templates,',labels.size,'actions');
console.log('PASS tap target is a button ·',buttons.size,'observed theatre buttons plus static wiring and negative cases');
