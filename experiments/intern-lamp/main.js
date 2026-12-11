import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { readJson, writeJson } from '../kit/save.js';
import { playZoom } from '../kit/zoom.js';
import { isPauseKey, onLeave, onControl } from '../kit/pause.js';
import { W } from './text.js';
import { VERSION, METHODS, SITES, STAMPS, PROOF, EXPOSURE, WATCH, RELIEF, fresh, advance, earn, act,
  supply, demand, streetCount, STREET_GOAL, nightMode, windows, lit, pattern, exceptionLevel, ready, restore } from './sim.js';
import { paint, frameBox, directTool, toolValue, placePins } from './art.js';

const el = id => document.getElementById(id);
const canvas=el('field'), scene=el('scene'), pins=el('pins'), dialog=el('dialog');
const saveKey='intern-lamp:run:v1';
const media=matchMedia('(prefers-reduced-motion: reduce)');
const rec=lab('intern-lamp',{version:VERSION,lang:()=> 'en',trace:false});
const prefs=settings('intern-lamp',{
  sound:{values:['on','off'],def:'on'},
  motion:{values:['full','reduced'],def:()=>media.matches?'reduced':'full',live:true},
  look:{values:['tide','plum'],def:'tide'}
},{rec});
let opts=prefs.snapshot();
const audio=sound({on:()=>opts.sound==='on'});
playZoom({surface:'#scene'});
document.title=W.title;el('brand').textContent=W.guild;
el('settings').setAttribute('aria-label',W.options);el('optionTitle').textContent=W.options;el('close').textContent=W.close;
prefs.panel(el('options'),{label:k=>W.settings[k],name:(_,v)=>W.settingsValues[v],onChange:()=>updatePrefs()});
function updatePrefs(){opts=prefs.snapshot();document.body.classList.toggle('plum',opts.look==='plum');}
updatePrefs();media.addEventListener?.('change',updatePrefs);
const initial=readJson(saveKey,null);
let s=restore(initial?.run) || fresh();
let wall=Date.now(), lastSave=wall, parked=document.hidden;
if(s.hired && Number.isFinite(initial?.at)) earn(s,Math.max(0,(wall-initial.at)/1000));
let inSettings=false, openRecord=false, noticePending=true, saveOK=true, inspect=false, finalSite=null;
let dragging=null, touched=null, routeStart=null, traced=false, fx=null, keyboard=.15;
let finishedDrag=null, inputTool='ruler';
let uiKey='',pinKey='',box=frameBox(scene.clientWidth,scene.clientHeight), lastPaint=0, lastLight='';
const played=()=>s.stage!=='cover' && s.stage!=='end';
function store(){
  if(s.stage==='cover')return;
  saveOK=writeJson(saveKey,{run:s,at:wall});lastSave=wall;
}
function beginRecord(resumed){
  if(openRecord)return;
  const info={version:VERSION,...prefs.snapshot(),resumed};
  rec.start(info);rec.event('start',info);openRecord=true;
}
function noticeSeen(){
  if(!noticePending)return;
  noticePending=false;el('notice').hidden=true;
}
function settle(){
  const now=Date.now(),dt=Math.max(0,(now-wall)/1000);
  wall=Math.max(now,wall);
  if(!dt)return;
  if(parked||inSettings||inspect||!played()){earn(s,dt);return;}
  const event=advance(s,dt);
  if(event){rec.event('audition',{pass:event.pass});cue(event.pass?'seal':'wrong');store();}
}
function cue(kind){
  if(opts.sound!=='on')return;
  if(kind==='cut'){audio.noise(.065,.06,2800);audio.tone(510,.055,.025,'triangle',-140);}
  else if(kind==='pour'){audio.tone(320,.14,.05,'sine',130);audio.tone(515,.22,.024,'sine',-30);}
  else if(kind==='strike'){audio.noise(.09,.06,3900);audio.tone(690,.27,.036,'triangle',130);}
  else if(kind==='seal'){audio.tone(392,.38,.035,'triangle');audio.tone(587,.55,.03,'sine');audio.tone(784,.64,.016);}
  else if(kind==='moon'||kind==='sun'){audio.tone(kind==='sun'?659:440,.42,.06,'sine');}
  else if(kind==='wrong'){audio.tone(174,.17,.045,'triangle',-25);}
  else if(kind==='near'){audio.tone(295,.15,.042,'sine',65);}
  else audio.tone(350,.075,.024,'triangle',40);
}
function spot(clientX,clientY){
  const r=scene.getBoundingClientRect();
  return {x:(clientX-r.left-box.x)/box.k, y:(clientY-r.top-box.y)/box.k, life:1};
}
function doAction(a){
  settle(); const oldStage=s.stage,step=s.craft?.values.length,oldFocus=s.focus;
  if(a.type==='start')beginRecord(false);
  const ok=act(s,a);
  if(a.type!=='move'&&a.type!=='cancel')noticeSeen();
  if(a.type==='move')return ok;
  if(a.type==='cancel')return ok;
  if(!ok){if(a.type!=='down')cue('wrong');uiKey='';render();return false;}
  let sound='touch';
  if(a.type==='up' && oldStage==='bench')sound=['cut','pour','strike'][step];
  if(a.type==='up' && oldStage==='detail')sound=s.response==='mended'?'seal':'wrong';
  if(a.type==='teach'){rec.event('teach',{method:a.id,quality:s.pupil.q,flaw:s.pupil.flaw});sound='seal';}
  if(a.type==='sign'&&s.hired){rec.event('handoff',{stage:'bench',quality:s.pupil.q});sound='seal';}
  if(a.type==='checkpoint'){rec.event('checkpoint',{method:s.pupil.method,quality:s.pupil.q});sound='seal';}
  if(['coast','ship','detail','storm'].includes(oldStage)&&!['down','move','cancel'].includes(a.type)){
    rec.event('decision',{kind:a.type==='up'?'hand':a.type,site:oldFocus,id:a.id??null,watch:s.storm?.watch??null});
  }
  if(a.type==='flash')sound=s.response==='signalRetry'?'wrong':a.id?'sun':'moon';
  if(a.type==='stamp')sound=s.response==='misfire'?'wrong':'seal';
  if(a.type==='bell'||a.type==='night')sound='seal';
  if(a.type==='up'&&s.feedback?.verdict==='near')sound='near';
  if(a.type==='up'&&s.feedback?.verdict==='miss')sound='wrong';
  if(s.stage==='end'){
    rec.event('end',{score:s.result.score,method:s.pupil.method,ships:s.ships});
    rec.end('won',{score:s.result.score,watches:s.storm.watch});openRecord=false;
  }
  cue(sound);
  if(a.type!=='down')store();
  render();return true;
}
function button(label,type,id,more={}){
  return {label,type,id,...more};
}
function flaw(){
  const p=s.pupil,i=p.flaw;
  return Math.abs(p.errors[i])<.008?W.exact:W.habits[i*2+(p.errors[i]>0?1:0)];
}
function screen(){
  let tag=W.stage[s.stage],stat='',eyebrow=tag,head='',hint='',msg='',mapNote='',actions=[];
  const b=button, primary={primary:true};
  if(s.promotion){
    const [title,line]=W.promotion[s.stage];
    return {tag:W.handoff,stat:W.benchPlate(s.pupil.example.id),eyebrow:W.guild,head:title,hint:line,msg:'',
      actions:[b(W.continue,'skipPromotion',null,primary)]};
  }
  if(inspect){
    const batch=supply(s);return {tag:W.wren,stat:W.benchPlate(s.pupil.plates[0]),eyebrow:W.copied,head:W.inspectTitle,
      hint:W.inspectText(s.pupil.q,batch.built,batch.request),msg:flaw(),actions:[b(W.returnWork,'inspect',null,primary)]};
  }
  switch(s.stage){
    case 'cover':
      tag=W.stage.cover;stat=W.version(VERSION);eyebrow=W.trialName;head=W.title;hint=W.coverLine;msg=W.coverBy;
      actions=[b(W.start,'start',null,primary)];break;
    case 'bench':{
      const i=s.craft.values.length;
      tag=W.order[s.round];stat=W[s.method];eyebrow=W.craftTag(s.round,s.serial);
      head=W.craftName[i];hint=W.craftHint[i];msg=s.misses>=3?W.assisted:s.response==='swipe'?W.swipe:W.letter[s.round];break;
    }
    case 'print':{
      tag=W.order[s.round];stat=W.resultScore(s.last.q,s.best);eyebrow=W.benchPlate(s.last.id);
      head=W.resultTitle(s.last.q);hint=s.pieces<2?W.firstPrint:W.pick;
      if(s.pieces>=2)actions=METHODS.filter(m=>s.book.some(x=>x.method===m)).map(m=>
        b(W.teach[m]+' · '+W.benchPlate(s.book.findLast(x=>x.method===m).id),'teach',m,primary));
      actions.push(...METHODS.map(m=>b(W.make[m],'make',m)));break;
    }
    case 'proof':{
      const p=s.proof;stat=W.benchPlate(s.pupil.plates[0]);tag=W.order[s.round];eyebrow=W.stage.proof;
      if(p.elapsed<PROOF){head=W.proofTitle;hint=W.proofHint;msg=W.craftName[Math.min(2,Math.floor(p.elapsed/(PROOF/3)))];actions=[b(W.speed,'speed')];}
      else if(!p.complete){head=W.probe;hint=W.probeHint;msg=flaw();
        actions=METHODS.map(m=>b(W.probeButton[m][p.load[m]]+(p.samples[m]>=EXPOSURE?W.tested:''),'test',m,{selected:p.test===m,disabled:p.samples[m]>=EXPOSURE}));
      }else{
        head=p.pass?W.seal[s.round]:W.proofRetry;hint=p.pass?flaw():W.fails;msg=W.pass(p.q);
        if(p.pass)actions.push(b(W.nextSeal[s.round],'sign',null,primary));
        actions.push(b(W.rework,'make',s.pupil.method));
      }break;
    }
    case 'street':{
      const done=streetCount(s)>=STREET_GOAL;
      tag=W.stage.street;stat=W.streetGoal(streetCount(s));eyebrow=W.wren+' · '+W.benchPlate(s.pupil.example.id);
      head=s.trip?W.routeLive:W.routeTitle;hint=s.trip?W.drawNext:s.trips?W.streetAgain:W.streetHint;
      if(s.trip)msg=W.orderNeed(demand(s,s.trips+1));
      else if(s.route.length)msg=W.sendLoad(supply(s,s.route).built,s.route);
      else msg=s.lastLit===undefined?W.parked:W.litDelivery(s.lastLit);
      actions=[b(W.dispatch,'dispatch',null,{disabled:!s.route.length||!!s.trip,primary:!!s.route.length&&!s.trip}),b(W.clear,'clear',null,{disabled:!s.route.length})];
      if(done){hint=W.streetDone;actions.push(b(W.skip,'checkpoint',null,{primary:!s.route.length,disabled:!!s.trip,wide:true}));}break;
    }
    case 'coast':{
      const done=s.faults.filter((f,i)=>f.handled&&exceptionLevel(s,i)===2).length;
      tag=W.coastLabel;stat=W.ruleCount(s.rules.length);eyebrow=W.stage.coast;head=W.coastTitle;
      if(ready(s))hint=s.ships===3?W.coastFull:W.coastReady;
      else hint=done||s.ships?W.coastWork:W.coastIntro;
      msg=W.coastTodo(done,s.handDone,s.ruleDone,s.ships);actions=SITES.map((_,i)=>b(W.faultWord[i]+(s.faults[i].handled&&exceptionLevel(s,i)===2?W.tested:''),'visit',i));if(ready(s))actions.push(b(W.night,'night',null,{...primary,wide:true}));break;
    }
    case 'detail':{
      const i=s.focus;tag=W.site[i];stat=W.faultWord[i];eyebrow=W.district;head=W.faultTitle[i];hint=W.faultHint[i];
      if(s.tool==='hand'){head=W.fixName[i];hint=W.fixHint[i];}
      else if(s.tool==='rule'){
        head=W.ruleTitle;hint=W.ruleHint;msg=W.ruleCount(s.rules.length);
        actions=STAMPS.filter(k=>s.rules.includes(k)||s.rules.length<2).map(k=>b(W.stamp[k],'stamp',k,{board:true}));
        actions.push(...s.rules.map(k=>b(W.lift(k),'lift',k)));
      }else actions=[b(W.tools.hand,'tool','hand'),b(W.tools.rule,'tool','rule')];
      if(s.response && W[s.response])msg=W[s.response];
      if(s.response==='mended')msg=W.fit[s.faults[i].fit]||W.mended;
      if(s.tool==='hand'&&s.misses>=3)msg=W.assisted;
      actions.push(b(W.back,'back',null,{primary:['mended','sealed'].includes(s.response)}));break;
    }
    case 'ship':
      tag=W.stage.ship;stat=W.shipsCount(s.ships);eyebrow=W.coastLabel;head=s.ships===3?W.allMoored:W.shipTitle;
      hint=s.ships===3?W.mooring:W.shipHint;msg=W[s.response]||W.sailLight;
      if(s.ships<3)actions=W.flag.map((k,i)=>b(k,'flash',i,{board:true,selected:s.misses>=3&&pattern(s)[s.signal.length]===i}));
      actions.push(b(W.back,'back'));break;
    case 'storm':{
      const z=s.storm;tag=W.nightLabel;stat=W.stormBar(lit(windows(s,z.watch,z.crew)),12);eyebrow=W.stage.storm;head=W.watchTitle(z.watch);
      hint=z.elapsed>=WATCH?W.bellHint:z.routing?W.routingHint:z.watch<5&&z.elapsed>=RELIEF?(z.relief===null?W.reliefHint:W.reliefAt(z.relief)):z.crew===null?W.crewHint:W.crewActive(z.crew);
      if(nightMode(s)==='shutter')hint=W.shutterHint;
      if(z.elapsed>=WATCH)actions=[b(z.watch===5?W.dawnBell:W.bell,'bell',null,primary)];
      else{
        msg=z.watch<5&&z.elapsed>=RELIEF?W.nextLights:z.shutter!==null?W.shuttered:W.goal;actions=[b(z.routing?W.toCrew:W.reroute,'routeMode')];
        if(z.routing)actions.push(b(W.dispatch,'dispatch',null,{disabled:!z.stops.length}));
      }break;
    }
    case 'end':
      tag=W.endTitle;stat=W.score(s.result.score);eyebrow='';head=W.end1;hint=W.end2;
      mapNote=finalSite===null?W.endDetail(s.pupil.method,s.result.grid.filter(k=>k===s.pupil.method).length):W.site[finalSite]+' · '+s.result.grid.slice(finalSite*4,finalSite*4+4).map(k=>W.scoreWhy[k]).join(' / ');
      actions=[b(W.replay,'replay')];break;
  }
  let verdict='';
  if(s.feedback && ['bench','print','detail'].includes(s.stage) && s.time-s.feedback.at<2){
    verdict=s.feedback.verdict;
    if(s.stage==='detail' && s.response==='mended')msg=W.fit[verdict]+' · '+s.faults[s.focus].quality+'%';
  }
  if(!saveOK)msg=W.stored;
  return {tag,stat,eyebrow,head,hint,msg,mapNote,actions,verdict};
}
function setText(id,v){if(el(id).textContent!==v)el(id).textContent=v;}
function activate(a){
  if(a.type==='inspect'){settle();inspect=!inspect;uiKey='';cue('touch');render();return;}
  if(a.type==='replay'){
    settle();s=fresh(s.seed);inspect=false;finalSite=null;noticePending=true;el('notice').hidden=false;scene.append(el('notice'));el('notice').className='coverNotice';
    // A new apprenticeship is explicit on the completed card. The new run starts at the actual cover.
    saveOK=writeJson(saveKey,{run:s,at:wall});cue('touch');render();return;
  }
  doAction(a);
}
function panel(data){
  const key=JSON.stringify(data);
  if(key===uiKey)return;uiKey=key;
  el('cabinet').className=s.promotion?'promotion':s.stage+(s.stage==='detail'&&s.tool==='rule'?' rule-panel':'');
  el('liveGrade').dataset.verdict=data.verdict||'';setText('liveGrade',W.verdict[data.verdict]||'');
  for(const [id,v] of Object.entries({sceneTag:data.tag,sceneStat:data.stat,eyebrow:data.eyebrow,heading:data.head,hint:data.hint,message:data.msg,mapNote:data.mapNote||''}))setText(id,v);
  // Preserve focus and a button held down when only a label elsewhere changes.
  for(const [host,actions] of [[el('actions'),data.actions.filter(a=>!a.board)],[el('boardActions'),data.actions.filter(a=>a.board)]]) {
    reconcile(host,actions,(btn,a)=>{
      btn.textContent=a.label;
      btn.classList.toggle('primary',!!a.primary||!!a.selected);btn.classList.toggle('wide',!!a.wide);
      btn.disabled=!!a.disabled;btn.dataset.action=a.type;
      btn.onclick=()=>{audio.unlock();activate(a);};
    });
  }
}
// A pointer may still be down when a timer or route changes a label or enables Send.
function reconcile(host,items,update){
  const existing=new Map([...host.children].map(btn=>[btn.dataset.key,btn]));
  items.forEach((a,i)=>{
    const key=a.type+'|'+(a.id??'');
    const btn=existing.get(key)??document.createElement('button');
    existing.delete(key);btn.type='button';btn.dataset.key=key;update(btn,a);
    if(host.children[i]!==btn)host.insertBefore(btn,host.children[i]??null);
  });
  for(const btn of existing.values())btn.remove();
}
function mapMode(){
  if(inspect||s.promotion)return null;
  if(s.stage==='street')return 'stop';
  if(s.stage==='coast')return 'visit';
  if(s.stage==='end')return 'result';
  if(s.stage==='storm')return nightMode(s);
  return null;
}
function pinAction(type,id){
  if(type==='result'){finalSite=id;cue('touch');return render();}
  if(type==='inspect')return activate({type});
  return doAction({type,id});
}
function pinLayout(){
  box=frameBox(canvas.clientWidth,canvas.clientHeight);
  el('boardActions').style.top=(box.y+box.k*291)+'px';
  el('liveGrade').style.top=(box.y+box.k*147)+'px';
  const locations=placePins(box),mode=mapMode(),items=[];
  if(mode){
    const count=mode==='visit'?4:3;
    for(let i=0;i<count;i++){
      if(mode==='shutter'&&!windows(s,s.storm.watch,s.storm.crew).slice(4*i,4*i+4).includes('out'))continue;
      const selected=(mode==='stop'&&(s.stage==='street'?s.route:s.storm.stops).includes(i))||
        (mode==='crew'&&s.storm.crew===i)||(mode==='relief'&&s.storm.relief===i)||(mode==='result'&&finalSite===i);
      items.push({type:mode,id:i,...locations[i],name:mode==='shutter'?W.shutter+' '+W.site[i]:W.site[i],selected});
    }
  }
  if(s.hired&&!inspect&&!s.promotion&&s.stage!=='end'){
    const close=['detail','ship'].includes(s.stage);
    items.push({type:'inspect',id:-1,x:box.x+(close?49:64)*box.k,y:box.y+(close?70:270)*box.k,name:W.inspectBench,inset:true});
  }
  const key=JSON.stringify(items);if(key===pinKey)return;pinKey=key;
  reconcile(pins,items,(btn,p)=>{
    btn.className='pin'+(p.selected?' chosen':'');
    btn.dataset.pin=p.type;btn.dataset.id=p.id;btn.setAttribute('aria-label',p.name);
    btn.style.left=p.x+'px';btn.style.top=(p.y-(p.inset?0:12)*box.k)+'px';
    btn.style.width=Math.max(48,(p.inset?90:62)*box.k)+'px';btn.style.height=Math.max(44,(p.inset?52:72)*box.k)+'px';
    if(!p.inset && !btn.firstChild){const label=document.createElement('span');label.textContent=p.name;btn.append(label);}
    btn.onclick=()=>{audio.unlock();pinAction(p.type,p.id);};
  });
}
function render(){
  panel(screen());pinLayout();
  const light=s.hired?W.light(s.light):'';if(light!==lastLight){lastLight=light;setText('light',light);el('light').setAttribute('aria-label',W.lightName+' '+Math.floor(s.light));}
  const reduced=opts.motion==='reduced';
  const time=reduced?0:s.time;
  // Inspection magnifies the same demonstration that the small bench is currently repeating.
  let display=s;
  if(inspect){
    const phase=(s.produced%1)*PROOF;
    display={...s,stage:'proof',proof:{...s.proof,elapsed:phase,test:null}};
  }
  paint(canvas,display,{time,plum:opts.look==='plum',feedback:reduced?null:fx});
  canvas.tabIndex=(s.stage==='bench'||(s.stage==='detail'&&s.tool==='hand'))&&!inspect?0:-1;
  canvas.setAttribute('aria-label',canvas.tabIndex===0?W.craftAria:W.sceneAria);
}
function coord(e){
  const r=scene.getBoundingClientRect();
  return toolValue(inputTool,e.clientX-r.left,e.clientY-r.top,box);
}
function stopAt(e){
  const r=scene.getBoundingClientRect(),pts=placePins(box);
  let best=null,dist=Infinity;
  for(let i=0;i<3;i++){const d=Math.hypot(e.clientX-r.left-pts[i].x,e.clientY-r.top-pts[i].y+12*box.k);
    if(d<Math.max(25,32*box.k)&&d<dist){best=i;dist=d;}}
  return best;
}
scene.addEventListener('pointerdown',e=>{
  if(e.target.closest('#notice, #boardActions')||!e.isPrimary||e.button!==0||dragging!==null)return;
  audio.unlock();fx=spot(e.clientX,e.clientY);
  const pin=e.target.closest('[data-pin]');
  traced=false;
  finishedDrag=null;
  if(pin&&pin.dataset.pin!=='stop')return;
  const craft=!inspect&&(s.stage==='bench'||(s.stage==='detail'&&s.tool==='hand'));
  if(!craft&&mapMode()!=='stop'){cue('touch');return;}
  dragging=e.pointerId;touched=null;
  if(craft){
    inputTool=directTool(s,fx.x,fx.y);
    e.preventDefault();scene.setPointerCapture(e.pointerId);doAction({type:'down',v:coord(e)});
  }else routeStart=pin?Number(pin.dataset.id):stopAt(e);
});
scene.addEventListener('pointermove',e=>{
  if(e.pointerId!==dragging)return;
  if(s.hold){doAction({type:'move',v:coord(e)});return;}
  if(mapMode()!=='stop')return;
  const next=stopAt(e);
  if(next===null || next===(traced?touched:routeStart))return;
  if(!traced){
    traced=true;scene.setPointerCapture(e.pointerId);
    if(routeStart!==null)pinAction('stop',routeStart);
  }
  touched=next;pinAction('stop',next);
});
scene.addEventListener('pointerup',e=>{
  if(e.pointerId!==dragging)return;dragging=null;
  if(traced)finishedDrag={pointerId:e.pointerId,at:e.timeStamp};
  if(s.hold)doAction({type:'up',v:coord(e)});
  else if(!traced && mapMode()==='stop' && routeStart!==null && !e.target.closest('[data-pin]'))pinAction('stop',routeStart);
  if(scene.hasPointerCapture(e.pointerId))scene.releasePointerCapture(e.pointerId);
});
scene.addEventListener('click',e=>{
  if(finishedDrag && e.pointerId===finishedDrag.pointerId && e.timeStamp-finishedDrag.at<450){
    e.stopPropagation();finishedDrag=null;
  }
},true);
function cancel(){dragging=null;touched=null;routeStart=null;act(s,{type:'cancel'});}
scene.addEventListener('pointercancel',cancel);
scene.addEventListener('lostpointercapture',e=>{if(e.target===scene)cancel();});
scene.addEventListener('pointerleave',e=>{if(!scene.hasPointerCapture(e.pointerId)&&dragging===e.pointerId)cancel();});
canvas.addEventListener('click',()=>{if(s.promotion)activate({type:'skipPromotion'});else if(!inspect && s.stage==='proof' && s.proof.elapsed<PROOF)activate({type:'speed'});});
canvas.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();keyboard=Math.max(0,Math.min(1,keyboard+(e.key==='ArrowRight'?.035:-.035)));
    if(s.hold)doAction({type:'move',v:keyboard});
  }else if(e.code==='Space'&&!e.repeat){e.preventDefault();audio.unlock();doAction({type:'down',v:keyboard});}
});
canvas.addEventListener('keyup',e=>{if(e.code==='Space'&&s.hold){e.preventDefault();doAction({type:'up',v:keyboard});}});
function openSettings(){settle();cancel();audio.unlock();cue('touch');inSettings=true;dialog.showModal();audio.hold();store();}
el('settings').onclick=openSettings;
dialog.addEventListener('close',()=>{settle();inSettings=false;audio.release();cue('touch');uiKey='';render();});
window.addEventListener('keydown',e=>{
  if(isPauseKey(e)&&!dialog.open&&!onControl(e)){e.preventDefault();openSettings();}
});
function park(){settle();cancel();parked=true;audio.hold();store();}
function wake(){if(document.hidden)return;settle();parked=false;if(!dialog.open)audio.release();render();}
onLeave(park);document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();});
window.addEventListener('focus',wake);window.addEventListener('pageshow',wake);
function frame(now){
  if(!document.hidden&&now-lastPaint>=1000/30){
    const dt=Math.max(0,(now-lastPaint)/1000);lastPaint=now;settle();
    if(fx){fx.life-=dt*2.1;if(fx.life<=0)fx=null;}
    if(!dialog.open)render();if(played()&&wall-lastSave>=5000)store();
  }
  requestAnimationFrame(frame);
}
rec.toggle(el('recording'));
scene.append(el('notice'));
el('notice').className=s.stage==='cover'?'coverNotice':'resumedNotice';
render();rec.notice(el('notice'));
if(played()){
  const dismiss=document.createElement('button');
  dismiss.type='button';dismiss.className='dismissNotice';dismiss.textContent='×';dismiss.setAttribute('aria-label',W.resume);
  dismiss.onclick=()=>{noticeSeen();cue('touch');};
  el('notice').append(dismiss);beginRecord(true);
}
if(s.stage==='end'){el('notice').hidden=true;noticePending=false;}
window.addEventListener('resize',render);
requestAnimationFrame(frame);
