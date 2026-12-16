import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {act,create,enrol,rate,restore,settled,spareRate,step,visitGain,view} from './sim.js';
import {words as W} from './text.js';
import {reviewSaves} from './fixtures.mjs';
import {page,through,tree,watch} from './harness.mjs';
import {handFor} from './page-bot.mjs';
import {newcomer,ordinary} from './newcomer.mjs';
import {newestWalk} from './bots.mjs';
import {compact,unpack} from './traces.js';
import {lines,rows} from './compact.js';
import {library,key} from './storage.js';
import {list} from './test-roster.mjs';
import {partRows} from './frame.js';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
// Pin the original policy without depending on any other game's files.
const policy=read('_headers').replace(/^#.*\n/gm,'');
assert.equal(createHash('sha256').update(policy).digest('hex'),'40b118b66bb355f6530de3ab8b78cc526840bcd0e12f9675e13e0c39ace0708d');
const css=read('style.css');
assert.match(css,/#picture\{[^}]*flex:1 0 224px/);
assert.match(css,/#props button\{[^}]*width:72px;height:48px;flex:none/);
assert.match(css,/grid-template-rows:var\(--ht\) minmax\(0,1fr\)/);
assert.match(read('shots.mjs'),/closest\('style,script,template/);
assert.doesNotMatch(read('index.html'),/learnLine|pickBest|onclick=|<script(?![^>]*src=)/);
assert.ok(read('index.html').includes('</div>\n              <div id="liveHelper">'));
assert.equal(W.afterPlay.length,9);
const script=[];
let job=0;
for(const [id,[title,...panels]] of Object.entries(W.chapters)){
  script.push('### '+title,'',...panels,'');
  if(!list.includes(id))continue;
  assert.equal(id,list[job]);
  const moves=job?W.taleMoves[job]:W.storyLines,results=W.afterPlay[job];
  assert.equal(moves.length,[5,3,3,3,8,5,2,2,2][job]);
  assert.ok(moves.at(-1).includes(W.helpers[job].split(' ').at(-1)));
  assert.equal(results.length,3);
  for(const line of [...moves,...results])assert.ok(line.split(/\s+/).length<=12,line);
  for(const line of results)assert.doesNotMatch(line,/helper|Nell|Pip|Moss|Kit|Fern|Ash|Rue|Bea|Sol/);
  script.push('**Nan**','',...moves,'','**Results**','',...results,'','**First copy**','',...W.beats['helper'+(job+1)],'');
  job++;
}
assert.equal(job,9);assert.equal(Object.keys(W.chapters).length,13);
assert.ok(read('NOTES.md').includes(script.join('\n')));
const s=create(12);
const tell=q=>assert.ok(act(s,{job:1,style:[0],parts:[q,q,q]}));
tell(.75);enrol(s.jobs[0]);step(s,200);
const moon=s.jobs[0],earned=moon.student.quality;
for(const n of [.95,.96,.97,.98]){tell(n);assert.equal(visitGain(moon),0);}
assert.equal(moon.student.quality,earned);
assert.equal(s.stars,1);
assert.equal(moon.take.id,5);
tell(.4);assert.equal(moon.take.id,5);
assert.equal(moon.takes.length,3);
assert.equal(moon.takes.at(-1).id,6);
assert.equal(restore(s).stars,1);
const bird={job:2,take:{quality:.7},scores:[80,88,90],student:{best:.7,quality:.49}};
assert.equal(visitGain(bird),Math.floor(100*(2**.16-1)));
bird.scores=[0,30,90];assert.equal(visitGain(bird),0);
bird.scores=[60];assert.equal(visitGain(bird),Math.floor(100*(2**.30-1)));
for(let score=0;score<=100;score++){
  bird.take.quality=score/100;
  assert.ok(visitGain(bird)<=100*(2**(1-score/100)-1)+1e-9);
  if(score>=90)assert.equal(visitGain(bird),0);
}
bird.student={quality:.719,best:.8};assert.ok(!settled(bird));
bird.student.quality=.72;assert.ok(settled(bird));
bird.student={quality:.75,best:.79};assert.ok(!settled(bird));
console.log('PASS script, automatic examples, one record star, visit ceiling and settled boundary');
newestWalk();

const seen=new Set();
watch(get=>{
  if(!get('beatStory').hidden)seen.add(get('beatStory').textContent.split(' · ').at(-1));
});
const stages=await reviewSaves((p,label)=>{
  const [id,mode]=label.split(' ');
  if(mode==='take'){
    assert.equal(p.get('verse').textContent,W.afterPlay[list.indexOf(id)][0]);
    assert.doesNotMatch(tree(p.get,'card')[0].label.replace(W.frame.watch,''),/helper|learn this/i);
  }
});
// The last fixture ends just before the ninth lesson.
{
  const p=await page(414,725,JSON.stringify(stages['night-unlocked'].save));
  through(p);p.click('night');through(p);
  const hand=handFor(p.state(),414,725,p.event);
  for(let k=0;k<20000 && p.get('card').hidden;k++){hand();p.frame();through(p);}
  watch(null);
  for(const moves of W.taleMoves.slice(1))assert.ok(seen.has(moves[0]),moves[0]);
}
async function load(file){
  const p=await page(320,568,JSON.stringify(file));
  for(let i=0;i<4;i++){through(p);p.frames(24);}
  through(p);return p;
}
const sizes=[];
function measure(stage,file,ceiling=16000){
  const bytes=Buffer.byteLength(JSON.stringify(file));
  sizes.push({stage,bytes,ceiling});assert.ok(bytes<ceiling,stage+' '+bytes);
}
for(const [id,{save}] of Object.entries(stages)){
  const file=compact(save),recovered=unpack(file);
  measure(id,file);
  assert.deepEqual(recovered.run.company.jobs,save.run.company.jobs);
  assert.equal(JSON.stringify(compact(recovered)),JSON.stringify(file),'stable save '+id);
  const p=await load(file);
  assert.equal(p.state().run.company.completed,save.run.company.completed,id);
  const slots=p.get('wallet').children;
  assert.deepEqual(slots.filter(el=>!el.hidden).map(el=>el.dataset.slot),['echoes','rate','listeners','applause','bookings','helpers','stars','records','sparks']);
  assert.match(slots[1].children[1].textContent,/a second/);
  assert.ok(!p.get('library').hidden);
  assert.equal(p.get('liveHelper').textContent.split('\n').length,1);
  p.click('library');
  const records=p.get('archive').children.filter(el=>el.children[0]?.children[0]?.textContent.endsWith('+1 star'));
  assert.equal(records.length,save.run.company.completed);
  p.click('close');
}
const late=stages['night-unlocked'].save;
{
  const p=await load(compact(late));p.goPage('school');
  assert.match(p.get('spares').textContent,/spare · \+[0-9]/);
  const c=p.state().run.company;
  assert.ok(spareRate(c)>0);
  for(const row of p.get('pupils').children){
    const [detail,,plus]=row.children;
    const msg=detail.children[1].textContent;
    assert.doesNotMatch(msg,/\+([\d.]+[KMBTQ]?) → \+\1 a second/);
    if(plus.disabled)assert.ok(row.hidden||detail.children[0].textContent.length>0);
  }
  const t={...c,places:{wicks:0,cloth:0,seats:0},gear:{wicks:10,cloth:0,seats:0}};
  const placed=rate({...t,places:{...t.places,wicks:1}})-rate(t);
  const alone=spareRate(t)/t.apprentices;
  assert.ok(Math.abs(alone/(placed+alone)-.02)<1e-7);
  assert.ok(rate({...t,places:{...t.places,moon:1}})>rate(t));
  const rows=partRows(view(c),9,Array(9).fill(1),2,()=>{});
  assert.equal(rows.length,9);
  p.goPage('parts');p.press('partTitle');p.get('rigs').children[1].children[0].click();p.idle();
  assert.ok(p.get('oldTellings').children.some(el=>el.textContent.endsWith('example')));
  // The newly seated class or a stocked wallet can outrank the next lesson.
  for(let i=0;i<5 && ['placeBest','openAll','buyAll'].includes(p.get('climb').dataset.to);i++){
    const before=rate(p.state().run.company);
    p.press('climb');
    if(p.get('returnChart').open)p.press('closeChart');
    assert.ok(rate(p.state().run.company)>before);
  }
  assert.equal(p.get('climb').dataset.to,'part');
  p.press('climb');assert.equal(p.get('partTitle').dataset.job,'9');
}
{
  const p=await load(compact(stages['after-bow'].save));
  p.click('encore');
  assert.equal(p.get('ruling').textContent,'Not yet');
  assert.ok(!p.get('terms').hidden);
  for(const id of ['rates','planOrder'])assert.ok(p.get(id).hidden,id);
  assert.equal(p.get('rates').children.length,0);
}
{
  const old=structuredClone(stages['after-bow'].save);
  old.run.company.version='0.29.0';old.run.company.pickBest=false;
  const id=old.run.company.jobs[0].take.id;
  const k='fox:take:v1:prior',take=old.run.library[id];
  old.files=[k];old.run.library[id]=k;
  const book=library(),loaded=book.load(old,name=>name===k?take:null);
  assert.ok(loaded && !loaded.files);
  loaded.run.company=restore(loaded.run.company);
  assert.equal(loaded.run.company.stars,old.run.company.stars*2+1);
  localStorage.setItem(k,JSON.stringify(take));
  assert.ok(book.save(loaded));
  assert.equal(localStorage.getItem(k),null);
  const file=JSON.parse(localStorage.getItem(key));
  assert.equal(file.format,2);
  assert.equal(book.load({...file,sum:-1}),null);
}
for(const width of [1,2,3,5]){
  const hand=Array.from({length:1401},(_,i)=>Array.from({length:width},(_,j)=>Math.round(1000*Math.sin(i/7+j))));
  assert.deepEqual(rows(lines(hand)),hand);
}
const hour=await newcomer(false,12,ordinary,false,60);
assert.ok(hour.ok);
const file=JSON.parse(hour.save);
const end=unpack(file);
// Price an interrupted hand separately from a house save. The extra bytes
// are its dense input recording. Preserve both original byte budgets.
if(end.scene){
  measure('ordinary 60 min with hand',file);
  measure('ordinary 60 min house',compact({...end,scene:null,run:{...end.run,screen:'house'}}),8000);
}else measure('ordinary 60 min',file,8000);
assert.equal(unpack(file).run.company.completed,4);
const final=await page(ordinary.w,ordinary.h,hour.save);
assert.equal(final.state().run.screen,end.run.screen==='play' && end.run.mode==='production'?'play':'house');
// A new timeline can end at a receipt. Also capture a mid-show hand.
const before=unpack(JSON.parse(hour.interrupted));
assert.equal(before.run.company.completed,4);
assert.ok(before.scene.path.length>0);
const resume=await page(ordinary.w,ordinary.h,hour.interrupted);
// An interrupted production reconstructs the hand without a partial payout.
assert.deepEqual(unpack(compact(before)).scene.path,before.scene.path);
const resumed=resume.state();
assert.equal(resumed.run.screen,'play');
assert.deepEqual(resumed.scene.path,before.scene.path);
assert.equal(resumed.scene.attempts,before.scene.attempts);
assert.equal(resumed.run.company.completed,before.run.company.completed);
assert.ok(resumed.run.company.lifetime>=before.run.company.lifetime);
const again=await page(ordinary.w,ordinary.h,JSON.stringify(resumed));
assert.equal(again.state().run.company.jobs[0].rehearsal.you.beats,resumed.run.company.jobs[0].rehearsal.you.beats);
console.table(sizes);
console.log('PASS full fixtures, migration, corruption, one-hour hand and graph data');
