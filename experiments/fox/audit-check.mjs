import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collect} from './audit.mjs';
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
  if(['begin','retry','retake','perform','playNext','go','nextAction'].includes(id)){
    if(label===W.acts[1])return name('fly',label);
    if(label===W.acts[0])return name('retry',label);
  }
  if(id==='retake')return name('record',label);
  if(id==='retry' || id==='go'&&label===W.again || id==='nextAction'&&el.dataset.action==='actAgain')return name('retry',label);
  if(['dismiss','close','shutShop'].includes(id))return name('close',label);
  if(id==='go' && label.startsWith('Show '))return name('teach',label.split(' ')[0]);
  if(id==='exitScene' && label===W.backArrow)return name('back to title',label);
  if((id==='go'||id==='exitScene') && label===W.backStage)return name('return',label);
  if(id==='reset')return name('confirm '+el.dataset.target,label);
  if(id==='auto' && /^(Pause |Resume |Win )/.test(label))return name(label.split(' ')[0]+' auto',label);
  if(id==='nextAction')return name(el.dataset.action,label);
  if(id==='stretch')return name('lesson',label);
  if(id==='encore'||id==='playNext'&&el.dataset.target==='encore')return name('preview bow',label);
  if(id==='playNext' && ['tour','school','open'].includes(el.dataset.target))return name('preview '+el.dataset.target,label);
  if(['begin','go','perform','playNext'].includes(id))return name(label.includes('bird')?'fly':label.startsWith('Catch')?'catch':'tell',label);
  if(id==='threadButton'||id==='mapKey')return name('map',label===W.traceParts?W.thread:label.replace(/ (Bird|Moon|Bite)$/,''));
  if(id==='echo'||id==='counter')return name('balance',label.replace(/^# echo(?:es)?\b.*/,'echoes'));
  if(['lightWick','hangCloth','addSeats'].includes(id) && label.includes('next telling pays'))return name('offer '+id,label);
  if(['lightWick','hangCloth','addSeats'].includes(id))return name(el.disabled?'short':label.startsWith('Preview')?'preview':'buy',el.disabled?label.split(' ').at(-1):label.split(' ')[0]);
  if(id==='laterShow')return name('play for more',label.replace(/(applause|bookings?|records?|pupils?)\b/,'reward').replace(/more (echoes|points)$/,'more currency'));
  if(id.startsWith('max'))return name('buy many',label.replace(/#(?:K|M|B|T)/g,'#'));
  if(Object.hasOwn(W.rig,id))return name(id,label.split(' Best ')[0].split(' First try')[0].replace(/ #$/,''));
  if(id==='auto')return name('buyer '+label.split(' · ')[0],label.split(' · ')[0]);
  if(['wicks','cloth','seats'].includes(id))return name(id,label.replace(/ #$/,''));
  if(id==='tryPart')return name('try',label.replace(/the .+$/,'the part'));
  if(id==='bank')return name('bank',label.split(' ')[0]);
  if(id==='connection'||id==='banner'||id==='nell'||id.startsWith('currency') || id.startsWith('ticket'))return name(id+' '+label,label);
  return name(id,label);
}
function target(tag,el,visible,w,h) {
  assert.ok(tag==='button'||el.getAttribute('role')==='button','button role');
  assert.ok(visible?.trim(),'visible label');
  assert.ok(el.getAttribute('aria-label')?.trim() || visible.trim(),'accessible name');
  assert.ok(el.handlers?.has('click'),'button without handler');
  assert.ok(w>=44 && h>=44,'small button');
}
const html=read('index.html'),css=read('style.css');
const {get}=await page(320,568);
const house=html.slice(html.indexOf('<section id="house"'),html.indexOf('<section id="card"'));
for(const [,id] of house.matchAll(/ id="(\w+)"/g)){
  const el=get(id),handlers=[...el.handlers??[]];
  if(el.tag==='button')assert.ok(handlers.includes('click'),id+' has no handler');
  if(handlers.some(h=>/^pointer|^click/.test(h)))assert.equal(el.tag,'button',id);
}
for(const [,attrs] of html.matchAll(/<\w+([^>]*class="[^"]*\bbutton\b[^"]*"[^>]*)>/g)){
  assert.ok(get(attrs.match(/id="(\w+)"/)?.[1])?.handlers?.has('click'));
}
assert.match(css,/#theatre button\s*\{min-height:44px;min-width:44px/);
const reached=new Set(),buttons=new Set(),templates=new Set();
const frames=await collect(({key,id,label,button,el,place,get})=>{
  if(!reached.has(key)){checkLabel(key);reached.add(key);}
  if(!button)return;
  templates.add(key);
  checkAction(id,label,el);
  if(!get('house').hidden && get('paper').hidden){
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
const b=get('troupe');
assert.throws(()=>target('div',b,'Parts',44,44),/role/);
assert.throws(()=>target('button',b,'',44,44),/visible/);
assert.throws(()=>target('button',b,'Parts',43,44),/small/);
assert.throws(()=>target('button',get('house'),'Parts',44,44),/handler/);
console.log('PASS first-run label audit ·',frames,'frames,',reached.size,'label templates,',templates.size,'button templates,',labels.size,'actions');
console.log('PASS tap target is a button ·',buttons.size,'observed theatre buttons plus static wiring and negative cases');
