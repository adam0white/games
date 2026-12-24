import {LOOKS,ROWS,TRAY,ALIAS,localDay,validDay,load,count,counts,picked,addStar,place,member,demo,celebration,species} from './sim.js';
import {hint} from '../../kit/hint.js';
import * as sky from './sky.js';import * as lamps from './lamps.js';import * as garden from './garden.js';
import {t,lang,setLang,apply} from './words.js';
import {memory,visible,grove,moon,light,notePlace,noteRoom,signs} from './back.js';import {diary} from './diary.js';import {settings} from '../../kit/settings.js';
import {readJson,writeJson} from '../../kit/save.js';import {sound} from '../../kit/audio.js';import {onLeave,onControl} from '../../kit/pause.js';import {keyBoard,keyFocus,arrow,nearest,ring} from '../../kit/keys.js';import {playZoom} from '../../kit/zoom.js';import {screens} from '../../kit/screens.js';import {lab,agentRun} from '../../kit/lab.js';import {home} from '../../kit/home.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),override=query.get('day'),isDemo=query.has('demo'),KEY='thankful:v1';
let today=validDay(override)?override:localDay(),state=isDemo?demo(today,Number(query.get('demo'))||0):load(readJson(KEY)),W=0,H=0,dpr=1,pan=0,drag=null,hits=[],flight=null,bloom=0,shoot=0,paused=false,card='',labelTimer,lookFade=0;
if(isDemo)state.sound=load(readJson(KEY)).sound; // a demo keeps the player's Sound switch (it saves nothing)
if(LOOKS.includes(query.get('look')))state.look=query.get('look');
// Variants (2026-11-26) for the owner to compare: a (default) adds today's dug bed with its seeds, the tray's invitation,
// a first-time hint, the flower's name and a burst of petals as it opens, butterflies for completed days and tomorrow's
// flowers; b is the page as it was before them.
const V=query.get('v')==='b'?'b':'a',extras=V==='a';let caption=null,petals=null,arrive=0,bedAt=null,flying=0;
let pad=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,renderers={sky,lamps,garden},cv=$('c'),g=cv.getContext('2d'),snd=sound({on:()=>state.sound,setup:ac=>{pad=ac.createGain();pad.gain.value=0;pad.connect(ac.destination);for(const f of [130.815,196]){const o=ac.createOscillator();o.frequency.value=f;o.connect(pad);o.start();}}}),cards=screens(['settingsCard','confirm','words','back']);
playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const keyTip=keyBoard(cv,()=>t('keys'));
// Play recording for the game lab. One run is the day's thanks: it starts with the first thank given in this
// visit and ends 'won' with the third. Record only the count, with no input trace.
// Opened from the small games' home (?from=small): a way back on the settings card and under the tray, and a finished day reported there.
const rec=home(lab('thankful',{lang,trace:false,notice:'b',also:()=>t('notRecorded')}),{back:['#settingsCard .card','#ritual'],lang});let running=false;
// Options (owner, 2026-11-27: choices ship as settings with a default, and the record says who changed what).
// hours: the garden's sky is always night (the default, as it always was) or follows the phone's clock.
const set=settings('thankful',{hours:{values:['night','clock'],def:'night'}},{rec});let backs=0; // backs: times the diary was opened this visit (a count; never what was read)
Object.assign(rec.notice($('ritual'))?.style??{},{position:'static',transform:'none',margin:'4px auto',maxWidth:'100%'}); // pinned, it covered the site's mark; its buttons reach 4 px below it, and a card that overflows hides the mark
rec.toggle($('settingsCard').firstElementChild);
// A day that ends unfinished (the garden cleared, or midnight passed) ends its run as a quit, so one run never holds two days.
function recQuit(){if(running){running=false;rec.end('quit',{look:state.look});}}
function recGive(n){if(isDemo)return;if(!running){running=true;rec.start({...set.snapshot(),day:today===localDay()?'today':'set',look:state.look,already:n-1,lang:lang()});}rec.event('thanks',{n});if(n===3){running=false;rec.event('daily-finished',{look:state.look});rec.end('won',{thanks:3,look:state.look,back:backs});}}

// Sound and motion for every action. Each kind has its own note (a pentatonic scale), so a day is a little chord.
const PENT=[0,2,4,7,9,12,14,16,19,21,24,26],note=k=>392*2**(PENT[Math.max(0,TRAY.indexOf(ALIAS[k]||k))]/12);
const sfx={
  tick:()=>snd.tone(660,.06,.025,'sine'),
  open:()=>{snd.tone(523.25,.18,.03,'sine');snd.tone(784,.22,.02,'sine');},
  close:()=>snd.tone(392,.14,.025,'sine',-60),
  look:()=>{snd.tone(587.33,.5,.035,'triangle');setTimeout(()=>snd.tone(880,.6,.025,'sine'),90);},
  flower:k=>snd.tone(note(k)*2,.45,.04,'triangle'),
  rustle:()=>snd.noise(.18,.05,2600),
  clear:()=>{snd.tone(330,.5,.04,'sine',-120);snd.noise(.3,.04,900);},
  share:()=>{for(const [i,f] of [523.25,659.25,783.99,1046.5].entries())setTimeout(()=>snd.tone(f,.5,.03,'sine'),i*70);},
};
function pulse(el){if(!el||reduced)return;el.classList.remove('pulse');void el.offsetWidth;el.classList.add('pulse');}
for(const b of document.querySelectorAll('button'))b.addEventListener('pointerdown',()=>pulse(b));

// The tray: each button shows the flower that kind grows today, which is the same for everyone that day.
const kindName=k=>t(ALIAS[k]||k);
for(const k of TRAY){const b=document.createElement('button');b.dataset.kind=k;b.innerHTML='<canvas width="64" height="64" aria-hidden="true"></canvas><span></span>';b.onclick=()=>{launchFrom=b.getBoundingClientRect();if(k==='spark'){sfx.open();return show('words');}return give(k);};$('tray').append(b);}
function drawTray(){for(const b of $('tray').children){const k=b.dataset.kind,c=b.querySelector('canvas'),x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,64,64);garden.flower(x,species(today,k),32,32,64,0,1.3);b.querySelector('span').textContent=kindName(k);b.setAttribute('aria-label',`${kindName(k)}: ${t(species(today,k))}`);}}
const lookButton=document.createElement('button');lookButton.id='look';
lookButton.onclick=()=>{
  sync();state.look=LOOKS[(LOOKS.indexOf(state.look)+1)%LOOKS.length];
  // Show every saved star on the first sky frame, even mid-planting.
  if(state.look==='sky'){lookFade=0;flight=null;}
  else lookFade=performance.now();
  sfx.look();persist();update();
};
$('looks').append(lookButton);
let launchFrom=null;
const NAME={sky:'Sky',lamps:'Lamps',garden:'Garden'};
// The finger points at a real choice (the tray button nearest the middle, not Something else), with the planting words as
// its still label, and goes away only once a thank is planted: opening Something else and going back keeps it.
const hintTarget=()=>{let best=null,d=Infinity;for(const b of $('tray').children){if(b.dataset.kind==='spark')continue;const r=b.getBoundingClientRect(),x=Math.abs(r.left+r.width/2-innerWidth/2);if(x<d){d=x;best=r;}}return best;};
const help=extras&&!isDemo?hint($('tray'),{kind:'tap',key:'thankful:hint',label:t('firstTap'),manual:true,when:()=>!card&&count(state,today)===0,played:Object.keys(state.days).length>0,delay:3500,left:()=>{const r=hintTarget();return r?r.left+r.width/2:null;},bottom:()=>{const r=hintTarget()||$('tray').getBoundingClientRect();return Math.max(60,innerHeight-r.top-r.height*.45);}}):null;
// Another tab may have changed the save since this one read it: read the days again before every change, so a change here
// never writes back thanks that were cleared there or drops thanks planted there (review 2026-12-07).
function sync(){if(isDemo)return;const raw=readJson(KEY);if(raw)state.days=load(raw).days;} // nothing saved (storage blocked or emptied): keep what is on screen
addEventListener('storage',e=>{if(e.key!==KEY&&e.key!==null||isDemo)return;const s=load(readJson(KEY));state.days=s.days;state.sound=s.sound;update();});
function persist(){if(!isDemo&&!writeJson(KEY,state))$('status').textContent=t('noSave');}
// A card is modal: the page behind it is inert (no hidden tray tap plants a thank), focus goes into it, and back to the
// button that opened it on close (on Clear everything? focus starts on Keep it). A draft left in the words form is dropped when the form closes without planting.
let opener=null;
function show(name=''){if(card==='words'&&name!=='words'){$('word').value='';$('word').setCustomValidity('');}if(!card&&name)opener=document.activeElement;if(name){$('label').hidden=true;clearTimeout(labelTimer);}card=name;cards(name);const el=name&&$(name);for(const x of document.body.children)if(x.tagName!=='SCRIPT')x.inert=!!el&&x!==el&&!x.contains(el);if(name==='words')setTimeout(()=>$('word').focus(),50);else if(el)setTimeout(()=>el.querySelector(name==='confirm'?'.close':'button,input')?.focus(),50);else if(opener){const o=opener;opener=null;if(o.isConnected&&!o.disabled)o.focus();}}
// Tomorrow's flowers for the kinds given today: a reason to come back, drawn small under the finished day.
const nextDay=day=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+1);return localDay(d);};
function drawTomorrow(on){const T=$('tomorrow');T.hidden=!on;if(!on)return;const next=nextDay(today),kinds=[...new Set((state.days[today]||[]).map(i=>ALIAS[i.k]||i.k))];T.querySelector('b').textContent=t('tomorrow');const row=T.querySelector('span');row.textContent='';for(const k of kinds){const f=species(next,k),el=document.createElement('i'),c=document.createElement('canvas');c.width=c.height=56;garden.flower(c.getContext('2d'),f,28,28,56,0,1.3);el.append(c,document.createTextNode(t(f)));el.title=kindName(k);row.append(el);}}
function update(){
  const given=count(state,today),done=given===3,L=NAME[state.look];
  apply();keyTip.update();
  if(card==='words')$('word').setCustomValidity(''); // midnight or another tab may have cleared the duplicate
  $('line').textContent=done?t('done'+L):t('line',{n:given,left:3-given});
  const n=counts(state),fresh=extras&&!isDemo&&n.days===0;
  // "New flowers tomorrow" and tomorrow's flowers belong to the garden; the sky and the lamps grow none (lab-92i0).
  const flowers=state.look==='garden';
  $('info').textContent=done?(!flowers?t('infoPlain',{n:n.days,f:n.lights}):n.days===1&&n.lights===3?t('info1'):t('info',{n:n.days,f:n.lights})):fresh?t('firstTap'):'';
  $('tray').classList.toggle('invite',extras&&given===0);drawTomorrow(done&&extras&&flowers);drawMemory(done);
  $('back').lang=lang();if(card==='back')book.redraw();drawOptions();
  $('name').textContent=t('name'+L);document.title=t('name'+L);
  $('ritual').classList.toggle('done',done);$('picture').hidden=!done;
  for(const b of $('tray').children){
    const k=b.dataset.kind,chosen=picked(state,today,k);
    b.disabled=done;
    b.setAttribute('aria-pressed',chosen);
    // Keep keyboard focus on a picked button. addStar rejects repeats after syncing other tabs.
    b.setAttribute('aria-disabled',done||(chosen&&k!=='spark'));
  }
  lookButton.textContent=t('look'+L);lookButton.setAttribute('aria-label',t('changeLook',{look:t('look'+L)}));
  $('sound').textContent=state.sound?t('soundOn'):t('soundOff');$('word').placeholder=t('fewWords');$('lang').lang=lang()==='tr'?'en':'tr';drawTray();
}
// Coming back: one earlier day, by its flowers and how long ago it was (never how long the player was away). It opens the
// diary on that day, where its words can be read. Once today is done the same place holds a plain Look back button.
function drawMemory(done){const M=$('memory'),B=$('lookBack'),m=extras?memory(state.days,today):null;B.hidden=!done||!extras||!Object.keys(state.days).length;$('lookBack2').hidden=!extras||!Object.keys(state.days).length;M.hidden=done||!m;if(!m||done)return;
  // A short screen has no room above the tray (the garden would lose it): there the button takes the place of the drag hint under the tray, at no cost in height.
  const low=innerHeight<700;if(M.classList.contains('low')!==low||!M.isConnected){M.classList.toggle('low',low);(low?$('tray'):$('info')).after(M);}
  M.dataset.day=m.day;M.textContent='';const items=state.days[m.day],c=document.createElement('canvas');c.width=48*items.length;c.height=48;c.style.width=24*items.length+'px';c.setAttribute('aria-hidden','true');
  items.forEach((item,i)=>garden.flower(c.getContext('2d'),species(m.day,item.k),24+i*48,24,46));const s=document.createElement('span');s.textContent=t('ago_'+m.why);M.append(s,c);M.setAttribute('aria-label',t('agoOpen',{when:t('ago_'+m.why)}));}
function openBack(day=''){backs++;sfx.open();book.open(day);show('back');}
// Show a day in the garden: bring its place to the middle, ring it and read its note, as a tap on it does.
function goTo(day){const i=days().indexOf(day);show();if(i<0)return;const lc=lastCol(),anchor=Math.min(W-46,W/2+lc*COL*zoom/2);pan=Math.max(0,Math.min(maxPan(),W/2-anchor-(place(i).x-lc-.5)*COL*zoom));keySel={day,index:0};
  setTimeout(()=>{const p=hits.find(p=>p.day===day);if(p){label(p);sfx.flower(p.k);garden.poke(p.day,p.index,performance.now());}},reduced?60:160);}
async function keep(blob,name){let file,canShare=false;try{file=new File([blob],name,{type:'image/png'});canShare=!!(navigator.canShare&&navigator.share&&navigator.canShare({files:[file]}));}catch{}if(canShare){try{await navigator.share({files:[file]});return;}catch(e){if(e?.name==='AbortError')return;}}/* no file sharing, or it failed: save the picture instead */const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const book=diary({days:()=>state.days,onEmpty:()=>{if(card==='back')show();},onDay:goTo,onTurn:()=>sfx.rustle(),onKeep:(blob,name)=>{sfx.share();keep(blob,name);}});
$('memory').onclick=()=>openBack($('memory').dataset.day);addEventListener('resize',()=>drawMemory(count(state,today)===3));$('lookBack').onclick=$('lookBack2').onclick=()=>openBack(count(state,today)?today:'');
// The option in use, read when it changes (here or in another tab), not from storage every frame.
let hoursNow=set.get('hours'),drawOptions=()=>{};drawOptions=set.panel($('options'),{label:()=>t('hours'),name:(id,v)=>t('hours_'+v),what:()=>t('hoursNote'),onChange:()=>{hoursNow=set.get('hours');sfx.tick();}});
addEventListener('storage',()=>{hoursNow=set.get('hours');});
function refreshDay(){const day=validDay(override)?override:localDay();if(day!==today){recQuit();today=day;pan=0;update();}}
setInterval(refreshDay,20000); // a page left open over midnight shows the new day's flowers and tray without a tap
function give(k,text=''){refreshDay();sync();if(!addStar(state,today,k,text)){update();return false;}tallyV=null;const ac=snd.unlock();if(ac&&pad)pad.gain.setTargetAtTime(.006,ac.currentTime,2);const n=count(state,today);if(!reduced)flight={start:performance.now(),index:n-1,x:launchFrom?launchFrom.x+launchFrom.width/2:W*.5,y:launchFrom?launchFrom.y:H*.8};snd.tone([261.63,329.63,392][n-1],1.5,.055,'sine');snd.tone(note(k),.9,.025,'triangle');help?.done();recGive(n);if(extras){caption={start:performance.now()+(reduced?0:1000),index:n-1,k};try{navigator.vibrate?.(n===3?[16,70,28]:12);}catch{}}if(n===3){bloom=performance.now();if(extras)arrive=performance.now()+1200;if(celebration(state))shoot=performance.now();}pan=0;persist();update();return true;}
$('settings').onclick=()=>{sfx.open();show('settingsCard');};for(const b of document.querySelectorAll('.close'))b.onclick=()=>{sfx.close();show();};$('sound').onclick=()=>{sync();state.sound=!state.sound;persist();update();if(state.sound){snd.release();snd.unlock();sfx.open();}else snd.hold();};$('reset').onclick=()=>{sfx.close();show('confirm');};$('clear').onclick=()=>{sfx.clear();recQuit();state=load(null);$('word').value='';$('label').hidden=true;clearTimeout(labelTimer);snd.release();persist();pan=0;show();update();};
$('word').oninput=()=>$('word').setCustomValidity('');
$('wordForm').onsubmit=e=>{
  e.preventDefault();
  const word=$('word');
  if(!give('spark',word.value)&&count(state,today)<3){
    word.setCustomValidity(t('duplicate'));word.reportValidity();return;
  }
  show();
};
$('lang').onclick=()=>{setLang(lang()==='tr'?'en':'tr');sfx.tick();update();};
onLeave(()=>{paused=true;snd.hold();drag=null;});document.addEventListener('visibilitychange',()=>{if(!document.hidden){paused=false;snd.release();refreshDay();}});addEventListener('focus',()=>{paused=false;snd.release();refreshDay();});
// Where the words begin: the garden stops above them, so no flower stands behind the text.
let lineTop=0;function measure(){lineTop=$('line').getBoundingClientRect().top;}
function resize(){W=innerWidth;H=innerHeight;dpr=Math.min(2,devicePixelRatio||1);cv.width=W*dpr;cv.height=H*dpr;measure();}addEventListener('resize',resize);resize();
// The days in order, kept until a day is added, the save is read again or the date changes: a garden of years would
// otherwise sort its whole history once per day drawn, every frame (review 2026-12-07).
let dayList=null,dayOf=null,dayCount=-1,dayToday='';
const days=()=>{const n=Object.keys(state.days).length;if(dayOf!==state.days||dayCount!==n||dayToday!==today){dayOf=state.days;dayCount=n;dayToday=today;dayList=[...new Set([...Object.keys(state.days),today])].sort();}return dayList;};
// The counts, kept until the days change: a year of days would otherwise be counted twice a frame.
let tallyOf=null,tallyV=null;const tally=()=>{if(tallyOf!==state.days||!tallyV){tallyOf=state.days;tallyV=counts(state);}return tallyV;};
let cull=true,lastTime=0,ambient=null;
// The month signs' words, kept until the days or the language change (one per column: back.js signs).
let signOf=null,signLang='',signList=[];
const signTexts=()=>{const all=days();if(signOf!==all||signLang!==lang()){signOf=all;signLang=lang();const loc=signLang==='tr'?'tr-TR':'en-GB';signList=signs(all).map(s=>({col:s.col,text:s.parts.map(p=>new Date(p.ym+'-15T12:00:00').toLocaleDateString(loc,p.year?{month:'short',year:'numeric'}:{month:'short'}).toLocaleUpperCase(signLang)).join(' · ')}));}return signList;};
const COL=66;
const lastCol=()=>Math.floor((days().length-1)/ROWS);
// A young garden is drawn larger and in the middle; from about four columns on it is the full field, anchored right.
const zoomFor=w=>Math.max(1,Math.min(2.1,(w-92)/((lastCol()+1)*COL)));
// With more than one day, a column holds several days one above another: grow them only as far as the rows allow,
// so a day's flowers (two radii plus a head, 20 px at zoom 1) never reach into the next day's.
const rowCap=(z,bandH)=>days().length<2?z:Math.max(1,Math.min(z,bandH*.9/(ROWS+.5)*.95/(2*Math.min(17,bandH/ROWS*.3)+20)));
// On the screen the garden gives way to the words below it, down to 60 px tall (a short phone with today's three done, tomorrow's
// flowers and the way to more games); the kept picture keeps its 150.
function band(h,bottom,floor=150){const top=(state.look==='sky'?84:128);return {top,bottom:Math.max(top+floor,bottom)};}
let zoom=zoomFor(innerWidth),bottomNow=0;
const maxPan=()=>Math.max(0,lastCol()*COL*zoom-W+92);
function points(day,i,time,bd,w,offset,z,items=state.days[day]||[]){const q=place(i),lc=lastCol(),col=COL*z,radius=Math.min(17,(bd.bottom-bd.top)/ROWS*.3)*z,anchor=Math.min(w-46,w/2+lc*col/2),cx=anchor+(q.x-lc-.5)*col+offset,cy=bd.top+q.y*(bd.bottom-bd.top),drift=reduced?0:Math.sin(time/2600+i)*2;return items.map((item,n)=>{const p=member(day,n);return {...p,x:cx+p.dx*radius,y:cy+p.dy*radius+drift,cx,cy,item,day,k:item.k,species:species(day,item.k),index:n,radius};});}
function scene(ctx,w,h,offset,time,bottom,z,animate=false){const r=renderers[state.look],bd=band(h,bottom,animate?60:150),t=reduced?0:time;const all=days(),lc=lastCol();
// What the garden has grown into and the light it stands in: trees for the days with thanks, and, when the player chose it, the hour and the moon.
if(state.look==='garden'){const now=new Date();ambient={trees:extras?grove(tally().days):0,light:hoursNow==='clock'?light(now.getHours()+now.getMinutes()/60):null,moon:moon(today)};}else ambient=null;
r.background(ctx,w,h,t,bd,offset,ambient);const found=[];let mine=null;const garden_=extras&&state.look==='garden',left=3-count(state,today);if(animate){bedAt=null;flying=0;}
if(garden_&&left>0){const i=all.indexOf(today),full=points(today,i,t,bd,w,offset,z,[{k:'spark'},{k:'spark'},{k:'spark'}]);const p0=full[0],depth=p0?.82+.36*(p0.cy-bd.top)/Math.max(1,bd.bottom-bd.top):1,root=p0&&{x:full.reduce((n,p)=>n+p.x,0)/3,y:Math.max(...full.map(p=>p.y))+p0.radius*1.05*depth};
// Only where it is clear of the words below the garden (a short screen leaves the garden little room).
if(root&&p0.cx>-60&&p0.cx<w+60&&(!animate||root.y<lineTop-p0.radius*.6)){garden.bed(ctx,root,left,t,p0.radius,z,reduced||!animate);if(animate)bedAt={...root,seeds:left};}}
// Only the days whose places can be on the screen are worked out (back.js visible).
const [i0,i1]=cull?visible(all.length,lc,Math.min(w-46,w/2+lc*COL*z/2),COL*z,offset,w):[0,all.length];
// A long garden names its months: a small sign above the first day of each, so a drag through a year has landmarks.
if(animate&&all.length>ROWS*5){ctx.textAlign='center';ctx.font='500 10px system-ui, sans-serif';ctx.fillStyle='rgba(249,238,214,.5)';const c0=Math.floor(i0/ROWS),c1=Math.floor((i1-1)/ROWS);for(const s of signTexts())if(s.col>=c0&&s.col<=c1)ctx.fillText(s.text,Math.min(w-46,w/2+lc*COL*z/2)+(s.col-lc)*COL*z+offset,bd.top-13);}
for(let i=i0;i<i1;i++){const day=all[i],ps=points(day,i,t,bd,w,offset,z);if(!ps.length||ps[0].cx< -60||ps[0].cx>w+60)continue;const shown=animate&&flight&&day===today?ps.filter(p=>p.index!==flight.index):ps;if(day===today)mine=ps;if(shown.length)r.cluster(ctx,shown,t,{today:day===today,band:bd,radius:ps[0].radius,zoom:z});found.push(...shown);}
if(garden_&&animate)flying=found.length?Math.min(7,tally().complete):0;if(garden_)garden.visitors(ctx,Math.min(7,tally().complete),t,found,w,h,animate&&!reduced?arrive:0,reduced||!animate,z);
return {found,mine};}
function draw(time){requestAnimationFrame(draw);if(paused)return;lastTime=time;g.setTransform(dpr,0,0,dpr,0,0);measure();
const foot=state.look==='garden'?44:26,room=(lineTop-8-band(H,0).top-150)/foot,zt0=Math.max(1,Math.min(zoomFor(W),room)),zt=rowCap(zt0,lineTop-foot*zt0-8-band(H,0).top);zoom+=(zt-zoom)*(reduced?1:.05);const target=lineTop-foot*zoom-8;bottomNow=bottomNow?bottomNow+(target-bottomNow)*(reduced?1:.05):target;
const result=scene(g,W,H,pan,time,bottomNow,zoom,true),mine=result.mine;hits=result.found;
if(lookFade&&!reduced){const u=Math.max(0,(time-lookFade)/600);if(u>1)lookFade=0;else{g.fillStyle=`rgba(7,21,40,${1-u})`;g.fillRect(0,0,W,H);}}
if(flight){const u=(time-flight.start)/1100;const p=mine&&mine[flight.index];if(u>1&&p&&extras&&state.look==='garden'){const sp=garden.SPECIES[p.species]||garden.SPECIES.starflower;petals={start:time,x:p.x,y:p.y,hue:sp[1],z:Math.sqrt(zoom)};}if(u>1||!p)flight=null;else{const e=1-(1-u)**3,x=flight.x+(p.x-flight.x)*e,y=flight.y+(p.y-flight.y)*e-Math.sin(u*Math.PI)*40;g.globalCompositeOperation='lighter';for(let k=0;k<9;k++){const v=Math.max(0,u-k*.025),ev=1-(1-v)**3;g.fillStyle=`rgba(255,238,190,${.5-k*.05})`;g.beginPath();g.arc(flight.x+(p.x-flight.x)*ev,flight.y+(p.y-flight.y)*ev-Math.sin(v*Math.PI)*40,4-k*.35,0,7);g.fill();}g.globalCompositeOperation='source-over';}}
if(bloom&&mine&&mine[0]){const u=(time-bloom)/2400;if(u>1)bloom=0;else{const c=mine[0];g.globalCompositeOperation='lighter';const R=reduced?90:40+u*Math.max(W,H)*.7,gr=g.createRadialGradient(c.cx,c.cy,R*.55,c.cx,c.cy,R);gr.addColorStop(0,'rgba(255,232,180,0)');gr.addColorStop(.8,`rgba(255,232,180,${(1-u)*.22})`);gr.addColorStop(1,'rgba(255,232,180,0)');g.fillStyle=gr;g.beginPath();g.arc(c.cx,c.cy,R,0,7);g.fill();g.globalCompositeOperation='source-over';}}
if(shoot&&!reduced){const u=(time-shoot-900)/1300;if(u>1)shoot=0;else if(u>0){const x=W*(.05+u*.9),y=H*(.08+u*.14),gr=g.createLinearGradient(x-90,y-22,x,y);gr.addColorStop(0,'rgba(255,240,200,0)');gr.addColorStop(1,'rgba(255,240,200,.9)');g.strokeStyle=gr;g.lineWidth=2;g.beginPath();g.moveTo(x-90,y-22);g.lineTo(x,y);g.stroke();}}
if(petals&&!reduced&&!garden.burst(g,petals,time))petals=null;
if(caption&&mine&&mine[caption.index]){const u=(time-caption.start)/1000,p=mine[caption.index];if(u>3.2)caption=null;else if(u>0){const a=Math.min(1,u/.3)*Math.min(1,(3.2-u)/.6),x=Math.max(70,Math.min(W-70,p.x)),y=p.y-24*Math.sqrt(zoom)-14-(reduced?0:u*6);g.textAlign='center';g.fillStyle=`rgba(255,246,222,${a})`;g.font='italic 16px Georgia, serif';g.fillText(t(p.species),x,y);g.font='12px system-ui, sans-serif';g.fillStyle=`rgba(255,246,222,${a*.7})`;g.fillText(p.item.t||kindName(p.k),x,y+16);}}
{const kh=keyFocus(cv)&&keyHit();if(kh)ring(g,kh.x,kh.y,Math.max(16,18*Math.sqrt(zoom)));}
$('older').style.visibility=maxPan()>0&&!flight?'visible':'hidden';
}
const fmt=day=>new Date(`${day}T12:00:00`).toLocaleDateString(lang()==='tr'?'tr-TR':'en-GB',{weekday:'short',day:'numeric',month:'short'}).replaceAll(',','');
function countLine(n){return n.lights===1?t('countOne'):n.days===1?t('count1',{n:n.lights}):t('count',{n:n.lights,d:n.days});}
// The picture to keep or share: the garden as it is, and below it today's three flowers by name, which are
// the same flowers everyone could grow today.
function pictureBlob(){return new Promise((resolve,reject)=>{try{const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext('2d');ctx.scale(2.5,2.5);
const z0=Math.max(1,Math.min(2.1,(432-92)/((lastCol()+1)*COL))),top=band(540,0).top,pb=z=>Math.min(350,410-65*z),z=rowCap(z0,pb(z0)-top);scene(ctx,432,540,0,0,pb(z),z);
const fade=ctx.createLinearGradient(0,350,0,420);fade.addColorStop(0,'rgba(8,20,26,0)');fade.addColorStop(1,'rgba(8,20,26,.92)');ctx.fillStyle=fade;ctx.fillRect(0,350,432,190);
const n=counts(state),items=state.days[today]||[];ctx.textAlign='center';ctx.fillStyle='rgba(255,248,230,.95)';ctx.font='500 13px system-ui, sans-serif';ctx.fillText(t('name'+NAME[state.look]).toLocaleUpperCase(lang()),216,402);
ctx.font='11px system-ui, sans-serif';ctx.fillStyle='rgba(255,248,230,.7)';ctx.fillText(`${fmt(today)} · ${t('dayN',{n:n.days})}`,216,420);
items.forEach((item,i)=>{const x=216+(i-1)*118;ctx.fillStyle='rgba(255,255,255,.06)';ctx.beginPath();ctx.arc(x,458,26,0,7);ctx.fill();garden.flower(ctx,species(today,item.k),x,458,46,0,1.3);ctx.fillStyle='rgba(255,248,230,.9)';ctx.font='11px system-ui, sans-serif';ctx.fillText(item.t||t(species(today,item.k)),x,500,110);ctx.fillStyle='rgba(255,248,230,.55)';ctx.font='9px system-ui, sans-serif';ctx.fillText(item.t?t(species(today,item.k)):kindName(item.k),x,513,110);});
ctx.fillStyle='rgba(255,248,230,.6)';ctx.font='10px system-ui, sans-serif';ctx.fillText(countLine(n),216,532);
canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Picture unavailable')),'image/png');}catch(error){reject(error);}});}
async function picture(){const blob=await pictureBlob();return {width:1080,height:1350,bytes:blob.size};}
$('picture').onclick=async()=>{refreshDay();if(count(state,today)<3)return;sfx.share();try{await keep(await pictureBlob(),'thankful.png');}catch{}};
function label(p){const L=$('label');L.textContent='';const c=document.createElement('canvas');c.width=c.height=88;garden.flower(c.getContext('2d'),p.species,44,44,88,0,1.3);const date=document.createElement('p');date.textContent=fmt(p.day)+(p.day.slice(0,4)===today.slice(0,4)?'':' '+p.day.slice(0,4));const text=document.createElement('p');text.textContent=p.item.t||(p.item.k==='spark'?t('sparkLabel'):kindName(p.item.k));const fl=document.createElement('p');fl.className='flower';fl.textContent=t(p.species);L.append(c,date,text,fl);
// The rest of that day, so one tap reads the whole day; and the note stands clear of the flower it is about.
const rest=(state.days[p.day]||[]).filter((x,i)=>i!==p.index).map(x=>x.t||(x.k==='spark'?t('sparkLabel'):kindName(x.k)));if(rest.length){const also=document.createElement('p');also.className='also';also.textContent=t('alsoDay',{list:rest.join(' · ')});L.append(also);}
L.style.maxWidth='';L.hidden=false;const room=Math.floor(noteRoom(p,W))-1;if(L.offsetWidth>room)L.style.maxWidth=room+'px';const at=notePlace(p,W,L.offsetWidth,L.offsetHeight,lineTop);L.style.left=at.left+'px';L.style.top=at.top+'px';pulse(L);clearTimeout(labelTimer);labelTimer=setTimeout(()=>L.hidden=true,5000);}
cv.onpointerdown=e=>{refreshDay();$('label').hidden=true;drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan,moved:false};cv.setPointerCapture(e.pointerId);};cv.onpointermove=e=>{if(!drag||e.pointerId!==drag.id)return;const delta=e.clientX-drag.x;if(Math.abs(delta)>7)drag.moved=true;pan=Math.max(0,Math.min(maxPan(),drag.pan+delta));};cv.onpointerup=e=>{if(!drag)return;if(drag.moved)sfx.rustle();else{const p=[...hits].sort((a,b)=>Math.hypot(a.x-e.clientX,a.y-e.clientY)-Math.hypot(b.x-e.clientX,b.y-e.clientY)).find(p=>Math.hypot(p.x-e.clientX,p.y-e.clientY)<26*Math.max(1,zoom*.8));if(p){label(p);sfx.flower(p.k);garden.poke(p.day,p.index,performance.now());}}drag=null;};cv.onpointercancel=()=>drag=null;
if(agentRun())window.__thankful={picture,get state(){return state;},give,get today(){return today;},get look(){return state.look;},get lights(){return hits;},get zoom(){return zoom;},get variant(){return V;},get bed(){return bedAt;},get visitors(){return flying;},get lineTop(){return lineTop;},get bottom(){return bottomNow;},get pan(){return pan;},get maxPan(){return maxPan();},get ambient(){return ambient;},get book(){return {month:book.month,months:book.months};},goTo,
 // For the check: the lights as they would be with every day worked out, at the same moment as `lights`.
 reference(){const c=document.createElement('canvas');c.width=W;c.height=H;const keep=[bedAt,flying];cull=false;try{return scene(c.getContext('2d'),W,H,pan,lastTime,bottomNow,zoom,true).found.map(p=>[p.day,p.index,p.x,p.y]);}finally{cull=true;[bedAt,flying]=keep;}}};$('demo').hidden=!isDemo;update();requestAnimationFrame(draw);

addEventListener('pointerdown',()=>{const ac=snd.unlock();if(ac&&pad)pad.gain.setTargetAtTime(.006,ac.currentTime,2);},{once:true});

addEventListener('keydown',e=>{if(e.key==='Escape'&&card){show();$('settings').focus();}});
// Keys on the garden: arrows move a ring from flower to flower (Left past the oldest one in view visits older days, Right
// comes back), Enter or Space reads that flower's note and date as a tap on it does, Escape puts the note away.
let keySel=null;const keyHit=()=>keySel&&hits.find(p=>p.day===keySel.day&&p.index===keySel.index);
addEventListener('keydown',e=>{if(onControl(e)||e.target!==cv||card||e.altKey||e.ctrlKey||e.metaKey)return;const k=arrow(e),cur=keyHit();
 if(k){e.preventDefault();refreshDay();const n=cur?nearest(hits,hits.indexOf(cur),k):hits.length-1;if(n>=0){keySel={day:hits[n].day,index:hits[n].index};sfx.tick();}else if(k[0])pan=Math.max(0,Math.min(maxPan(),pan-k[0]*COL*zoom));return;}
 if((e.key==='Enter'||e.key===' ')&&cur){e.preventDefault();if(e.repeat)return;label(cur);sfx.flower(cur.k);garden.poke(cur.day,cur.index,performance.now());}
 else if(e.key==='Escape'&&!$('label').hidden){$('label').hidden=true;}});
