import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { readJson, writeJson } from '../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { playZoom } from '../kit/zoom.js';
import { settings } from '../kit/settings.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { family, ids, relative, poses, venues, films, start, brief, arrange, moment, expose, keep, finished, saveRoll, replay, earned } from './sim.js';
import { tables, caption } from './lines.js';
import { cameraRoll } from './portraits.js';
import { score } from './sound.js';
import { filters, names, print, share } from './album.js';

const $=id=>document.getElementById(id);
const camera=$('camera'), controls=$('controls');
const auto=new URLSearchParams(location.search).get('auto')==='1';
const KEY='holdstill:album';
const {t,lang,setLang,apply}=words(tables);
playZoom({surface:'#camera'});
const rec=auto ? null : lab('holdstill',{version:'1',lang,notice:'a'});
rec?.notice($('notice'));
rec?.toggle($('record'));
hubLink('#more',{lang});
hubLink('#moreEnd',{lang});
function warning(key){
  $('warning').hidden=false;
  $('warning').textContent=t(key);
}
const empty=()=>({v:1,rolls:[],stock:['honey'],film:'honey',pace:'normal',sound:'yes'});
const saved=auto?null:readJson(KEY);
const data=saved?.v===1&&Array.isArray(saved.rolls)&&Array.isArray(saved.stock)?saved:empty();
function persist(){
  if(!auto&&!writeJson(KEY,data))warning('storage');
}
// One game key includes preferences. track() records changes without a
// second save. Live defaults make snapshot() read this roll's preferences.
const options=settings('holdstill',Object.fromEntries(Object.entries({
  sound:['yes','off'],pace:['normal','slow'],film:films,
}).map(([key,values])=>[key,{values,live:true,def:()=>data[key]}])),{rec});
const {snd,play,music}=score(()=>!auto&&data.sound==='yes',rec,lang);
const show=screens(['menu','game','book','settings'],name=>{
  document.body.dataset.screen=name;
  window.scrollTo(0,0);
});
const shirts=['#007978','#e46a23','#405a93','#c82b63','#ffbd32'];
const modes=['job','free','daily'];
let render;
try { render=cameraRoll(camera); } catch (error) {
  warning('webgl');
  $('play').disabled=true;
  $('albumOpen').disabled=true;
  console.error(error);
}
let mode='job',venue=0,screen='menu',stage='',run,plan,request,shot,lead,pose,locked;
let ms=0,lens=1,last=0,lit=false,slot=-1,page=0,index=0,book,unlocked=[];
const name=id=>relative(id).name;
const lensText=n=>t(n?'close':'wide');
const takePrint=(s,w)=>print(camera,render,s,w);
const placeName=r=>t(venues[r.venue]);
const covers=new Map();
const developed=new WeakMap();
function element(tag,parent,text,cl) {
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(cl)el.className=cl;
  parent.append(el);
  return el;
}
function button(parent,text,fn,id,pressed,cl) {
  const b=element('button',parent,text,cl);
  if(id)b.id=id;
  if(pressed!==undefined)b.setAttribute('aria-pressed',pressed);
  b.onclick=fn;
  return b;
}
const row=(parent,cl='row')=>element('div',parent,undefined,cl);
function go(where){
  screen=where;
  last=0;
  show(where);
}
function menu(){
  go('menu');
  apply();
  document.title=t('title');
  langLabel($('language'),lang());
  music.draw();
  const preview=start(mode,venue,utcDay());
  $('place').textContent=placeName(preview);
  $('prevPlace').disabled=$('nextPlace').disabled=mode==='daily';
  $('modes').replaceChildren();
  for(const key of modes)button($('modes'),t(key),()=>{mode=key;menu();},key,mode===key);
  $('intro').textContent=mode==='daily'?preview.day+' · UTC':t(mode==='job'?'intro':'freeIntro');
  $('albumOpen').textContent=t('album')+' · '+data.rolls.reduce((n,r)=>n+r.choices.length,0);
  $('poster').replaceChildren();
  if(render){
    const b=brief(preview);
    if(!covers.has(b.seed))covers.set(b.seed,arrange(preview,[b.lead,b.lead==='ece'?'nene':'cem',b.ask]));
    const demo=covers.get(b.seed);
    $('poster').append(takePrint({plan:demo,choice:{ms:moment(demo,0).peak,lens:0,film:data.film}}));
  }
}
$('language').onclick=()=>{setLang(targetOf(lang()));menu();};
$('prevPlace').onclick=()=>{venue=(venue+3)%4;menu();};
$('nextPlace').onclick=()=>{venue=(venue+1)%4;menu();};
function launch(previous=null){
  snd.unlock();
  play('select');
  run=previous??start(mode,venue,utcDay());
  slot=previous?page:-1;
  if(previous){mode=run.mode;venue=run.venue;}
  unlocked=[];
  rec?.start({...options.snapshot(),...music.snapshot(),mode:run.mode,venue:run.venue,day:run.day,lang:lang(),from:run.shots.length});
  go('game');
  next();
}
$('play').onclick=()=>launch();
function goal(){
  const b=brief(run);
  if(b.aim==='free')return t('freeAim');
  const subject=ids.includes(b.aim)?t('together',{name:name(b.aim)}):t(b.aim);
  return subject+' · '+lensText(b.lens);
}
function next(){
  const b=brief(run);
  locked=run.shots.length===0;
  lead=b.lead;
  pose=b.ask;
  lens=1;
  $('number').textContent=placeName(run)+'  /  '+(run.day||((run.shots.length+1)+' · 3'));
  $('task').textContent=goal();
  select();
}
function state(which){
  stage=which;
  controls.replaceChildren();
  $('game').dataset.stage=which;
  $('finder').classList.toggle('frozen',which==='proof');
  $('marks').hidden=which!=='live';
  $('marks').classList.remove('ready');
  camera.style.filter=filters[data.film];
  last=0;
  lit=false;
}
function select(){
  state('choose');
  ms=0;
  plan={id:lead,withId:ids.find(id=>id!==lead),seed:brief(run).seed,venue:run.venue};
  paint();
  if(!locked&&run.mode==='free'){
    const line=row(controls,'row compact');
    for(const id of ids)button(line,name(id),()=>{lead=id;select();},'lead-'+id,id===lead);
    line.setAttribute('aria-label',t('role'));
  }
  if(run.mode==='job'&&run.shots.length===2)element('div',controls,t('hint'+run.venue),'hint');
  element('h3',controls,t('choose',{name:name(lead)}));
  if(locked) element('p',controls,'“'+t('prompt',{name:name(lead),pose:t(pose).toLocaleLowerCase(lang())})+'”','quote');
  else {
    const line=row(controls,'row compact');
    line.setAttribute('aria-label',t('request'));
    for(const key of poses)button(line,t(key),()=>{pose=key;select();},'pose-'+key,key===pose);
  }
  const grid=row(controls,'grid');
  family.forEach(({id},i)=>{
    if(id===lead)return;
    const b=button(grid,'',()=>ask(id),'with-'+id,undefined,'person');
    b.style.setProperty('--shirt',shirts[i]);
    const label=element('span',b,name(id));
    element('small',label,t(id));
  });
}
function ask(id){
  request=[lead,id,pose];
  plan=arrange(run,request);
  locked=false;
  rec?.event('ask',{request,...plan});
  play(plan.verdict==='assented'?'answer':'no');
  live();
}
function live(){
  state('live');
  ms=0;
  const msg=row(controls,'speech');
  msg.id='message';
  element('div',msg,name(plan.id)+'  /  '+t(plan.verdict),'stamp');
  element('p',msg,plan.verdict==='assented'?t('yesLine'):'“'+t(plan.reason)+'”','quote');
  element('div',msg,name(plan.id)+' · '+t(plan.pose)+'   /   '+name(plan.withId)+' · '+t(plan.reply),'answer');
  const bar=row(controls,'row compact');
  button(bar,t('change'),select,'change');
  const zooms=[0,1].map(n=>button(bar,lensText(n),()=>{
    lens=n;
    zooms.forEach((b,i)=>b.setAttribute('aria-pressed',i===lens));
    play('select');
    paint();
  },'lens'+n,lens===n));
  element('div',controls,t('when')).id='timing';
  button(row(controls),t('shoot'),shoot,'shutter',undefined,'primary');
  paint();
}
function paint(){
  render(plan,ms,stage==='choose'?0:lens,stage==='choose');
  if(stage!=='live')return;
  const m=moment(plan,ms);
  const late=run.mode==='job'&&run.shots.length===2;
  const ready=m.alive&&m.clear&&(!late||(m.candid&&m.gesture===brief(run).aim));
  const cue=ready ? (m.candid?'candid':'now') :
    late && m.gesture!==brief(run).aim ? 'wrong' :
    m.gesture&&m.t>m.peak&&m.t<5100 ? 'hold' : late?'second':'when';
  if($('timing').dataset.cue!==cue){
    $('timing').dataset.cue=cue;
    $('timing').textContent=t(cue);
  }
  if(ready!==lit){
    lit=ready;
    $('timing').classList.toggle('lit',lit);
    $('marks').classList.toggle('ready',lit);
    if(lit)play('ready');
  }
}
function loop(now){
  if(screen==='game'&&stage!=='proof'&&(!last||now-last>=30)){
    const dt=last?Math.min(105,now-last):0;
    ms=(ms+Math.round(dt*(data.pace==='slow'?.55:1)))%5600;
    last=now;
    paint();
  }
  requestAnimationFrame(loop);
}
function shoot(){
  if(stage!=='live'||screen!=='game')return;
  shot=expose(run,{request,ms,lens,film:data.film},plan);
  play('shutter');
  rec?.event('shot',{...shot.choice,...shot.result});
  state('proof');
  paint();
  const {subject,framing,alive,clear,perfect}=shot.result;
  const m=moment(plan,ms);
  const review=!subject ? (m.gesture===brief(run).aim?'second':'wrong') :
    !framing?'frame':!clear?'eyes':!alive?(ms<m.peak?'early':'late'):run.mode==='free'?'good':'prize';
  element('div',controls,t(review),perfect?'stamp':'label');
  element('p',controls,caption(shot,lang()),'caption');
  const actions=row(controls);
  button(actions,t('retake'),live,'retry');
  button(actions,t('keep'),save,'keep',undefined,'primary');
  button(controls,t('change'),select,'rearrange');
}
function save(){
  run=keep(run,shot);
  if(slot===-1)slot=data.rolls.length;
  data.rolls[slot]=saveRoll(run);
  developed.set(data.rolls[slot],run);
  const gains=earned([run]);
  if(new Set(data.rolls.map(r=>r.venue)).size>=2)gains.push('rose');
  for(const film of gains)if(!data.stock.includes(film)){unlocked.push(film);data.stock.push(film);}
  persist();
  rec?.event('keep',{...shot.choice,perfect:shot.result.perfect});
  play('print');
  if(!finished(run)){next();return;}
  const hits=run.shots.filter(s=>s.result.perfect).length;
  rec?.end(hits===run.shots.length?'won':'finished',{hits,prints:run.shots.length,unlocked});
  open(slot,0,true);
}
function open(n,i=0,justFinished=false){
  page=n;
  index=i;
  const savedRoll=data.rolls[page];
  book=null;
  if(savedRoll){
    if(!developed.has(savedRoll))developed.set(savedRoll,replay(savedRoll));
    book=developed.get(savedRoll);
  }
  go('book');
  $('result').textContent='';
  const pages=$('pages');
  pages.replaceChildren();
  if(!book){element('p',pages,t('empty'));return;}
  const nav=row(pages);
  button(nav,'‹',()=>open(page-1),'older').disabled=!page;
  $('older').setAttribute('aria-label',t('back'));
  element('small',nav,placeName(book)+' · '+(book.day||((page+1)+' / '+data.rolls.length)));
  button(nav,'›',()=>open(page+1),'newer').disabled=page===data.rolls.length-1;
  $('newer').setAttribute('aria-label',t('next'));
  const selected=book.shots[index];
  const paper=row(pages,'print');
  paper.append(takePrint(selected));
  element('div',paper,names(selected.plan),'stamp');
  element('p',paper,caption(selected,lang()),'caption');
  if(book.shots.length>1){
    const strip=row(pages);
    strip.id='strip';
    book.shots.forEach((s,j)=>{
      const b=button(strip,'',()=>open(page,j,justFinished),'photo'+j,j===index);
      b.setAttribute('aria-label',names(s.plan));
      b.append(takePrint(s,175));
    });
  }
  if(book.mode!=='free')element('div',pages,t('delivery',{
    hits:book.shots.filter(s=>s.result.perfect).length,count:book.shots.length,
  }),'label');
  if(justFinished&&unlocked.length)element('div',pages,t('earned')+' · '+unlocked.map(f=>t(f)).join(' + '),'stamp');
  const line=row(pages);
  button(line,t('share'),()=>send([selected]),'share');
  if(book.shots.length>1)button(line,t('page'),()=>send(book.shots),'page');
  if(justFinished)button(pages,t('again'),()=>launch(),'again');
  if(!finished(book))button(pages,t('resume'),()=>launch(book),'continue');
  tomorrow(pages,{on:book.mode==='daily',day:book.day,lang});
}
async function send(shots){
  const status=await share(book,shots,takePrint,t,lang);
  $('result').textContent=status==='cancelled'?'':t(status);
}
$('albumOpen').onclick=()=>open(data.rolls.length-1);
$('home').onclick=menu;
let resumeTo;
function pause(){
  if(screen!=='game'&&screen!=='menu')return;
  resumeTo=screen;
  go('settings');
  snd.hold();
  $('leave').hidden=resumeTo==='menu';
  $('resume').textContent=t(resumeTo==='menu'?'back':'resume');
  preferences();
}
function preferences(){
  $('prefs').replaceChildren();
  $('stock').replaceChildren();
  for(const [key,values] of Object.entries({sound:['yes','off'],pace:['normal','slow'],film:data.stock})){
    const panel=key==='film'?$('stock'):$('prefs');
    element('h3',panel,t(key));
    const choices=row(panel,'wrap');
    for(const value of values)button(choices,t(value),()=>{
      options.track(key,value,data[key]);
      data[key]=value;
      persist();
      preferences();
    },key+'-'+value,data[key]===value);
  }
  for(const [film,label] of [['cool','earnCool'],['silver','earnSilver'],['rose','earnRose']])
    if(!data.stock.includes(film))element('p',$('stock'),t(film)+' · '+t(label));
}
function resume(){
  snd.release();
  snd.unlock();
  if(resumeTo==='menu')menu();
  else {
    go('game');
    camera.style.filter=filters[stage==='proof'?shot.choice.film:data.film];
    paint();
  }
}
$('options').onclick=$('pause').onclick=pause;
$('resume').onclick=resume;
$('leave').onclick=()=>{
  rec?.end('left',{prints:run.shots.length});
  snd.release();
  menu();
};
onLeave(()=>{if(screen==='game'&&!auto)pause();});
addEventListener('keydown',e=>{
  if(onControl(e))return;
  if(isPauseKey(e)){
    if(screen==='game')pause();
    else if(screen==='settings')resume();
    else if(screen==='book')menu();
  }
  if(screen==='game'&&e.code==='Space'&&!e.repeat){e.preventDefault();shoot();}
});
menu();
requestAnimationFrame(loop);

// Exercise the actual controls without writing an album or sending lab events.
if(auto&&render){
  const wait=delay=>new Promise(resolve=>setTimeout(resolve,delay));
  const press=id=>$(id).click();
  async function demo(){
    await wait(650);
    press('play');
    for(const [id,zoom] of [['cem',1],['cem',0],['can',1]]){
      await wait(800);
      press('with-'+id);
      press('lens'+zoom);
      const stop=performance.now()+18000;
      while(!lit&&performance.now()<stop)await wait(25);
      if(!lit){document.body.dataset.auto='failed';return;}
      press('shutter');
      await wait(950);
      press('keep');
    }
    const replayed=replay(data.rolls[slot]);
    document.body.dataset.auto=screen==='book'&&replayed.shots.length===3&&
      replayed.shots.every(s=>s.result.perfect)?'done':'failed';
  }
  demo();
}
