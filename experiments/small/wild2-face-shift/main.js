import {create, step, DT, LEVELS, starsFor} from './sim.js';
import {createBooth, stepBooth, RUNGS, PARAMS, PART_PARAM, REACH, PHOTO_TIME, NEXT_TIME, MEMORY_TIME, SWING_TIME, ENCORE_LIVES, FACES, FREE_SHOTS, FREE_KNOWN, lookalike, freeShot, swingSide, targetNow, portraitVisible, partAt, likeness, errorOf, tolOf, neutral, CUE_SPOT} from './booth.js';
import {t, lang, setLang, apply} from './words.js';
import {readJson, writeJson} from '../../kit/save.js';
import {sound, musicSwitch} from '../../kit/audio.js';
import {onLeave, isPauseKey, onControl, slowPace} from '../../kit/pause.js';
import {settings} from '../../kit/settings.js';
import {arrow, keyBoard, keyFocus, resultCard, ring} from '../../kit/keys.js';
import {screens} from '../../kit/screens.js';
import {stick} from '../../kit/stick.js';
import {hint} from '../../kit/hint.js';
import {playZoom} from '../../kit/zoom.js';
import {lab} from '../../kit/lab.js';
import {home} from '../../kit/home.js';
import {tomorrow} from '../../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import {dayCard} from '../../kit/daycard.js';
import {dayShare,shareImage} from '../../kit/share.js';
playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $=id=>document.getElementById(id), canvas=$('c'), g=canvas.getContext('2d');
// Save contract (unchanged): the classic four rounds. New state lives under new keys below.
const KEY='wild2-face-shift:save', old=readJson(KEY), save={v:1,best:0,runs:0,stars:[0,0,0,0],sound:true};
if(old && typeof old==='object') {
 for(const k of ['best','runs']) if(Number.isFinite(old[k])&&old[k]>=0)save[k]=old[k];
 if(typeof old.sound==='boolean')save.sound=old.sound;
 if(Array.isArray(old.stars))save.stars=save.stars.map((v,i)=>Math.min(3,Math.max(0,Math.floor(Number(old.stars[i])||0))));
}
// The booth (2026-11-24): {v:1,best,runs,bestStreak,photos}. The daily: {v:1,day,best} for the UTC day.
const BOOTH_KEY='wild2-face-shift:booth', DAILY_KEY='wild2-face-shift:daily';
const nat=v=>Number.isFinite(v)&&v>=0?Math.floor(v):0;
const bo=readJson(BOOTH_KEY), boothSave={v:1,best:nat(bo?.best),runs:nat(bo?.runs),bestStreak:nat(bo?.bestStreak),photos:nat(bo?.photos),...(nat(bo?.encore)?{encore:nat(bo.encore)}:{})};
// Encore (2026-11-26) adds `encore`, the best encore score, to the booth save once there is one.
// The sitter album (2026-12-22), a new key: {v:1,s:{name:[photos,best likeness 0..100]}}. Every write merges with the disk.
const ALBUM_KEY='wild2-face-shift:album',SITTERS=Object.keys(FACES);
function readAlbum(){const d=readJson(ALBUM_KEY),out={};if(d?.v===1&&d.s&&typeof d.s==='object')for(const n of SITTERS){const e=d.s[n];if(Array.isArray(e)&&nat(e[0])>0)out[n]=[nat(e[0]),Math.min(100,nat(e[1]))];}return out;}
let album=readAlbum();
// Adds this run's photos; returns the sitters that are new to the album.
function albumAdd(shots){const disk=readAlbum(),fresh=[];for(const n of SITTERS){const a=album[n],d=disk[n];if(a||d)album[n]=[Math.max(a?.[0]??0,d?.[0]??0),Math.max(a?.[1]??0,d?.[1]??0)];}
 for(const sh of shots){if(sh.missed)continue;const q=Math.round(clamp(sh.quality,0,1)*100);for(const who of [sh.shown??sh.name,sh.name2]){if(!FACES[who])continue;if(!album[who]){album[who]=[0,0];fresh.push(who);}album[who][0]++;album[who][1]=Math.max(album[who][1],q);}} // a swinging sitter is the mood shown at the shutter; twins are both in
 writeJson(ALBUM_KEY,{v:1,s:album});return fresh;}
const query=new URLSearchParams(location.search);
// ?day= must be a real calendar day no later than today (UTC); anything else plays today (review 2026-12-07 F4).
const realDay=()=>new Date().toISOString().slice(0,10);
const today=()=>{const d=query.get('day');if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return realDay();const t=new Date(d+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===d&&d<=realDay()?d:realDay();};
const dailyBest=day=>{const d=readJson(DAILY_KEY);return d?.v===1&&d.day===day&&Number.isFinite(d.best)?d.best:null;};
// A quick river bed under the booth (beads lab-13r); the device-wide Music switch silences it, Sound silences all.
// Another tab may have written since this one loaded (review 2026-12-07 F2): every write merges with the disk first.
// Bests and stars keep the larger, counters add this tab's own increments, and Sound is written only by the tab that changed it.
let soundSet=false;const base={runs:save.runs,boothRuns:boothSave.runs,photos:boothSave.photos};
const natOr=(v,f)=>Number.isFinite(v)&&v>=0?Math.floor(v):f;
function store(){const d=readJson(KEY);if(d&&typeof d==='object'){save.best=Math.max(save.best,natOr(d.best,0));save.runs=natOr(d.runs,base.runs)+save.runs-base.runs;if(Array.isArray(d.stars))save.stars=save.stars.map((v,i)=>Math.max(v,Math.min(3,Math.max(0,Math.floor(Number(d.stars[i])||0)))));if(!soundSet&&typeof d.sound==='boolean'&&d.sound!==save.sound){save.sound=d.sound;soundText();}}
 soundSet=false;base.runs=save.runs;return writeJson(KEY,save);}
function storeBooth(){const d=readJson(BOOTH_KEY);if(d&&typeof d==='object'){for(const k of ['best','bestStreak'])boothSave[k]=Math.max(boothSave[k],nat(d[k]));if(nat(d.encore)||boothSave.encore)boothSave.encore=Math.max(boothSave.encore??0,nat(d.encore));boothSave.runs=natOr(d.runs,base.boothRuns)+boothSave.runs-base.boothRuns;boothSave.photos=natOr(d.photos,base.photos)+boothSave.photos-base.photos;}
 base.boothRuns=boothSave.runs;base.photos=boothSave.photos;return writeJson(BOOTH_KEY,boothSave);}
const snd=sound({on:()=>save.sound,music:{preset:'river',bpm:96,key:4,volume:0.8}});
// Cold open (2026-11-26): the page opens on the first sitter, and the run starts with the first touch on the face.
// ?v=b keeps the old menu-first opening.
const COLD=query.get('v')!=='b';let pending=false;
let mode='menu', game='booth', s=null, b=null, allShots=[], total=0, seed=17, cleared=0, input={x:0,y:0,active:false}, keys=new Set();
let W=0,H=0,top=0,bottom=0,unit=1,cx=0,cy=0,clock=0,last=performance.now(),acc=0,flash=0,shake=0,particles=[],visual={x:0,y:0},lastTone=0;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz=ms=>{try{if(!calm&&save.sound&&navigator.vibrate)navigator.vibrate(ms);}catch{}};
function layout(){W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,2);canvas.width=W*d;canvas.height=H*d;const css=getComputedStyle($('probe'));top=parseFloat(css.paddingTop)||0;bottom=parseFloat(css.paddingBottom)||0;unit=Math.min((W-40)/360,(H-top-bottom-115)/510,1.25);cx=W/2;cy=top+88+230*unit;g.setTransform(d,0,0,d,0,0);boothLayout();}
// Booth geometry (2026-12-22). Upright: the same column as before, with the spare height below the meter spent on a larger
// portrait and on headroom between the sitter's name and your hat. A phone on its side: the portrait and the strip on the
// left, the face on the right. With ?keys=1 everything starts below the key line (lab-kg0r). Classic keeps cx, cy, unit.
let L={},tipEl=null;
function boothLayout(){
 const tip=tipEl,kOff=tip&&tip.classList.contains('assist')&&tip.classList.contains('on')?tip.offsetHeight+8:0,t0=top+kOff;
 const guide=tip&&!tip.classList.contains('assist')?tip.offsetHeight:0;
 if(W>H*1.25&&H<560){
  // The face needs 190 units above its centre (pricked ears on a long head, a bobble hat) and the meter with its lights below.
  const u=Math.min((H-t0-bottom-guide-70)/322,(W*.5-30)/270,1.25),px=Math.max(W*.26,16+150*u),ps=Math.min(1.1,(H-t0-bottom-guide-190)/(132*u));
  L={land:true,u,ps,top:t0,px,py:t0+68+66*u*ps,fx:W*.66,fy:t0+4+190*u,hx:Math.max(16,px-145*u),sx:px,sy:H-bottom-guide-32,stripMax:5,ix:W/2,iy:t0+(H-t0-bottom)*.36,dotMax:Infinity};
 }else{
  // The lights under the meter end 62 px below it and the strip's photos reach 27 px above its line: the face is sized so both fit.
  const stripY=H-bottom-Math.max(48,guide+34),u=Math.min((W-40)/360,(H-t0-bottom-115)/510,(stripY-t0-181)/437,1.25);
  const S=Math.max(0,stripY-31-(t0+150+437*u)),ps=1+Math.min(.3,S/500),grow=(ps-1)*132*u,hd=Math.min(60*u,(S-grow)*.5),off=Math.max(0,S-grow-hd)*.25;
  // Cold open: the strip of words at the foot must not reach the meter's label; give back headroom on a short screen.
  let fy=t0+88+305*u+off+grow+hd;if(pending){const lim=H-$('cold').offsetHeight+14-(132*u+34);if(fy>lim)fy-=Math.min(fy-lim,off+hd);}
  L={land:false,u,ps,top:t0,px:W/2,py:t0+80+70*u+off+grow/2,fx:W/2,fy,hx:W/2-145*u,sx:W/2,sy:stripY,stripMax:7,ix:W/2,iy:fy-75*u,dotMax:W-Math.max(16,(W-500)/2)-64};
 }
}
addEventListener('resize',layout);layout();
const pad=stick(canvas,{when:()=>mode==='play'&&!pad.touch,reach:85,leash:130,dead:0});
// Where the finger first landed: the booth picks the grabbed part from it (the stick's leash may move its centre later).
let down=null;
canvas.addEventListener('pointerdown',e=>{if(mode==='play'&&pad.touch?.id===e.pointerId)down={id:e.pointerId,joy:pad.touch,x:e.clientX,y:e.clientY};});
const show=screens(['menu','paused','end','albumCard'],name=>{mode=name;$('pause').style.display=name==='play'?'block':'none';$('shutter').hidden=!(name==='play'&&game==='free');if(name==='menu')menuText();if(name==='play')keyTip.update();if(name==='paused')timingText();});
const tone=(f=420,d=.09,v=.045,slide=0,type='triangle')=>snd.tone(f,d,v,type,slide);
const tap=()=>{snd.unlock();tone();};
function resetInput(){pad.drop();down=null;input={x:0,y:0,active:false};resetArrows();}
// Play recording for the game lab (kit/lab.js). Classic: one run for each go through the four rounds (unchanged).
// Booth and daily: one run from Play (or Daily face) to the photo strip; event 'rung-cleared' for each rung.
// Opened from the small games' home (?from=small): a way back on the menu and end cards.
const rec=home(lab('wild2-face-shift',{lang}),{back:['#menu .card','#end .card'],lang});let runOpen=false;
slowPace(rec); // ?labPace, agent runs only
// Session-only alternatives. Track the choice without writing a preference into storage.
const timings=['timed','keys','first'];
// pips (2026-12-22): the row of part lights under the meter. On by default; kept under 'wild2-face-shift:set:pips' by the kit.
const options=settings('wild2-face-shift',{patience:{values:timings,def:'timed'},pips:{values:['on','off'],def:'on'}},{rec});
const choices={patience:options.snapshot().patience};let pipsOn=options.get('pips')==='on',pipsDrawn=0;
function pipsText(){$('pipsSet').hidden=game==='classic'||game==='free';$('pipsSet').textContent=t(pipsOn?'pips.on':'pips.off');}
$('pipsSet').onclick=()=>{const from=pipsOn?'on':'off',to=pipsOn?'off':'on',stored=options.get('pips');pipsOn=options.set('pips',to)==='on';if(stored===to)options.track('pips',to,from); // another tab already saved this value: the kit sees no change, so record what this page showed
 pips={id:'',ok:{},at:{}};pipsText();};
function timingText(){pipsText();$('timing').hidden=game!=='booth';$('timing').textContent=t('timing.'+choices.patience);}
$('timing').onclick=()=>{
 const from=choices.patience;choices.patience=timings[(timings.indexOf(from)+1)%timings.length];
 options.track('patience',choices.patience,from);timingText();if(choices.patience!=='timed'&&game==='booth'&&b&&b.phase!=='done')assisted=true;
};
let assisted=false; // a Patience help was on at some point in this booth run: it sets no best and adds nothing to the album
const untimed=()=>game==='booth'&&choices.patience==='first'&&b.ri===0;
const pauseOnArrow=()=>game==='booth'&&choices.patience==='keys'&&!pad.touch&&(keys.size>0||presses.length>0);
const mus=musicSwitch({rec,buttons:['music'],words:on=>t(on?'musicOn':'musicOff')}),recStart=info=>rec.start({...mus.snapshot(),...(game==='booth'?choices:{}),...(game==='classic'?{}:{pips:pipsOn?'on':'off'}),...info});
// Share today (kit/daycard.js): each sitter photographed or missed, in order, and the points; never the faces.
const dayButton=dayShare($('shareDay'),()=>{if(game!=='daily'||!b||b.phase!=='done')return '';const marks=b.shots.map(x=>x.missed?'miss':'hit');return dayCard({game:'wild2-face-shift',day:b.day,lang:lang(),marks,score:{n:marks.filter(m=>m==='hit').length,of:marks.length},parts:[{n:b.score,unit:'points'}]});},{lang});
function runEnd(outcome){if(!runOpen)return;runOpen=false;if(game==='classic')rec.end(outcome,{rounds:cleared,round:s?s.level+1:null,score:total,photos:allShots.length,best:save.best,stars:save.stars.reduce((a,n)=>a+n,0)});else rec.end(outcome,{mode:game,rungs:b?b.results.length:0,score:b?b.score:0,photos:b?b.shots.filter(x=>!x.missed).length:0,missed:b?b.missed:0,bestStreak:b?b.bestStreak:0,best:game==='daily'?dailyBest(b?.day)??0:game==='encore'?boothSave.encore??0:boothSave.best});}
function clearFx(){pop=null;flash=0;shake=0;particles=[];acc=0;visual={x:0,y:0};springs=null;pull=null;strip=[];}
function start(kind=game){runEnd('quit');assisted=kind==='booth'&&choices.patience!=='timed';keyUsed=false;resetSelection();pending=false;coldBar(false);game=kind;tap();snd.release();resetInput();clearFx();allShots=[];total=0;cleared=0;
 const requestedSeed=query.get('seed');const given=requestedSeed!==null&&requestedSeed.trim()!==''&&Number.isFinite(Number(requestedSeed));
 if(game==='classic'){seed=given?Number(requestedSeed):17;s=create(seed,0);b=null;show('play');runOpen=true;recStart({mode:'classic',seed});return;}
 s=null;seed=given?Number(requestedSeed):(boothSave.runs*7919+boothSave.photos*31+1);const from=Math.max(0,Math.min(RUNGS.length-1,parseInt(query.get('rung')||'1',10)-1||0));
 b=game==='daily'?createBooth({mode:'daily',day:today()}):game==='encore'?createBooth({mode:'encore',seed}):game==='free'?createBooth({mode:'free',seed}):createBooth({seed,from});show('play');runOpen=true;recStart(game==='daily'?{mode:'daily',day:b.day}:game==='encore'?{mode:'encore',seed}:game==='free'?{mode:'free'}:{mode:'booth',seed,rung:from+1});}
// The mirror booth is a run of its own (mode 'free'), so its taps stay in its own record and never ride into the next
// run's trace (kit/lab.js keeps input between runs for the next start). It ends 'quit': no score, and no win for the home.
// The first sitter, ready before any tap: no sound and no record until the finger lands on the face.
function coldStart(){assisted=choices.patience!=='timed';game='booth';s=null;clearFx();allShots=[];total=0;cleared=0;const requestedSeed=query.get('seed');const given=requestedSeed!==null&&requestedSeed.trim()!==''&&Number.isFinite(Number(requestedSeed));
 seed=given?Number(requestedSeed):(boothSave.runs*7919+boothSave.photos*31+1);const from=Math.max(0,Math.min(RUNGS.length-1,parseInt(query.get('rung')||'1',10)-1||0));
 b=createBooth({seed,from,wait:true});pending={mode:'booth',seed,rung:from+1,cold:true};show('play');coldBar(true);}
function coldBar(on){$('cold').classList.toggle('on',on);}
function pause(){if(mode!=='play')return;resetInput();if(s&&s.phase==='play')s={...s,held:0};if(b&&b.phase==='play')b={...b,held:0,qsum:0,grab:null};snd.hold();show('paused');}
function resume(){tap();snd.release();resetInput();acc=0;show('play');}
const endKeys=resultCard('end',()=>mode==='end'?$('again'):null,{title:['end-title'],text:['end-score','stats','stars','albumLine']}); // kit/keys.js
function end(won){allShots.push(...s.shots);total+=s.score;save.runs++;save.best=Math.max(save.best,total);store();runEnd(won?'won':'lost');resetInput();show('end');endCard(won);endKeys.shown();if(won){burst(cx,cy,65);[523,659,784,1047].forEach((f,i)=>setTimeout(()=>{if(mode==='end')tone(f,.28,.055);},i*100));}else tone(180,.24,.05,-60);}
function success(){cleared++;rec.event('round-cleared',{round:s.level+1,stars:starsFor(s)});save.stars[s.level]=Math.max(save.stars[s.level],starsFor(s));store();if(s.level===LEVELS.length-1){end(true);return;}allShots.push(...s.shots);total+=s.score;s=create(seed,s.level+1);visual={x:0,y:0};tone(660,.2,.06,220);}
let freshNames=[];
function boothEnd(){const photos=b.shots.filter(x=>!x.missed).length;freshNames=game==='free'||assisted?[]:albumAdd(b.shots);if(game==='free'){}else if(game==='daily'){const prev=readJson(DAILY_KEY);const keep=prev?.v===1&&typeof prev.day==='string'&&prev.day>b.day&&prev.day<=realDay()?prev:{v:1,day:b.day,best:Math.max(dailyBest(b.day)??0,b.score)};writeJson(DAILY_KEY,keep);}else if(game==='encore'){boothSave.encore=Math.max(boothSave.encore??0,b.score);boothSave.photos+=photos;storeBooth();}else{boothSave.runs++;if(!assisted){boothSave.best=Math.max(boothSave.best,b.score);boothSave.bestStreak=Math.max(boothSave.bestStreak,b.bestStreak);}boothSave.photos+=photos;storeBooth();}
const won=game==='encore'?b.missed<ENCORE_LIVES:photos>0;runEnd(game==='free'?'quit':won?'won':'lost');resetInput();show('end');endCard(won);endKeys.shown();if(won){burst(cx,cy,65);[523,659,784,1047].forEach((f,i)=>setTimeout(()=>{if(mode==='end')tone(f,.28,.055);},i*100));}}
$('play').onclick=()=>start('booth');$('encore').onclick=()=>start('encore');$('encoreMenu').onclick=()=>start('encore');$('daily').onclick=()=>start('daily');$('classic').onclick=()=>start('classic');$('free').onclick=()=>start('free');$('albumOpen').onclick=()=>{tap();show('albumCard');drawAlbumGrid();};$('albumBack').onclick=()=>{tap();show('menu');};
$('shutter').onclick=()=>{if(mode!=='play'||game!=='free'||b.phase!=='play')return;snd.unlock();pad.drop();down=null;const n=b.shots.length;b=freeShot({...b,grab:null});if(b.shots.length===n)return;
 const shot=b.shots[n],sp=faceSpots()[0];buzz(25);flash=1;shake=calm?0:5;burst(sp.x,sp.y,26);snd.noise(.065,.07,2200);tone(880,.18,.06);strip.push({...shot,at:clock});rec.event('free-snap',{name:shot.name,score:shot.points});};
$('shutter').addEventListener('keydown',e=>{if(e.repeat)e.preventDefault();}); // a held Enter or Space is one photo
// One answer at a time: a share that finishes after another card, or another tap, has come is ignored; a closed sheet sends nothing.
let saveTurn=0,saveTimer=0,cardTurn=0;
$('saveStrip').onclick=async()=>{const turn=++saveTurn,card=cardTurn,from=game,el=$('saveStrip');const how=await shareImage(stripPicture(),{name:'face-shift-strip.png'});if(turn!==saveTurn||card!==cardTurn||mode!=='end')return;
 el.dataset.saved=how;clearTimeout(saveTimer);el.textContent=t(how==='shared'?'stripShared':how==='saved'?'stripSaved':how==='cancelled'?'saveStrip':'stripFailed');saveTimer=setTimeout(()=>{if(card===cardTurn)el.textContent=t('saveStrip');},2000);if(how==='shared'||how==='saved')rec.event('strip-saved',{how,mode:from});};$('again').onclick=()=>start(game==='encore'?'booth':game);$('restart').onclick=()=>start();$('pause').onclick=pause;$('resume').onclick=resume;
for(const id of ['toMenu','endMenu'])$(id).onclick=()=>{runEnd('quit');pending=false;coldBar(false);snd.release();tap();resetInput();show('menu');};
function soundText(){$('sound').textContent=t(save.sound?'soundOn':'soundOff');mus.draw();}
$('sound').onclick=()=>{save.sound=!save.sound;soundSet=true;store();soundText();if(save.sound)tap();};
function menuText(){$('albumOpen').textContent=t('album',{n:Object.keys(album).length,m:SITTERS.length});$('encoreMenu').hidden=!(boothSave.runs>0||boothSave.encore);$('encoreMenu').textContent=t('encore');const best=dailyBest(today());$('dailyLine').textContent=best===null?t('dailyNone'):t('dailyBest',{n:best});}
function endCard(won){cardTurn++;clearTimeout(saveTimer);delete $('saveStrip').dataset.saved;dayButton.show(game==='daily');tomorrow('#end .card',{on:game==='daily',zone:'utc',day:b?.day??'',lang});const booth=game!=='classic';$('stars').classList.toggle('line',booth);$('stars').removeAttribute('role');$('stars').removeAttribute('aria-label');$('end-eyebrow').textContent=t(booth?'strip':'contact');$('end-title').textContent=booth?t(game==='daily'?'dailyDone':game==='encore'?'encoreDone':game==='free'?'freeDone':'boothDone'):t(won?'won':'lost');$('encore').hidden=game==='classic'||game==='daily'||game==='free';$('encore').textContent=t(game==='encore'?'encoreAgain':'encore');$('again').textContent=t(game==='encore'?'boothAgain':'again');
 $('albumLine').textContent=!booth||game==='free'?'':assisted?t('assistedNote'):freshNames.length?t(freshNames.length>3?'albumMore':'albumNew',{names:freshNames.slice(0,3).map(n=>t('face.'+n)).join(', '),n:freshNames.length-3}):t('albumHas',{n:Object.keys(album).length,m:SITTERS.length});$('saveStrip').hidden=!booth||b.shots.every(sh=>sh.missed);$('saveStrip').textContent=t('saveStrip');
 if(game==='free'){$('end-score').textContent='';$('stats').textContent=t('statsFree',{names:b.shots.map(sh=>sh.name?t('face.'+sh.name):'?').join(', ')});$('stars').textContent='';}
 else if(booth){$('end-score').textContent=String(b.score);$('stats').textContent=game==='encore'?t(b.missed<ENCORE_LIVES?'statsEncoreClear':'statsEncore',{n:b.shots.filter(x=>!x.missed).length,b:boothSave.encore??b.score}):t('statsBooth',{n:b.shots.filter(x=>!x.missed).length,miss:b.missed,b:game==='daily'?dailyBest(b.day)??b.score:boothSave.best});$('stars').textContent=t('streak',{n:b.bestStreak});}
 else{$('end-score').textContent=String(total);$('stats').textContent=t('statsClassic',{n:allShots.length,b:save.best});$('stars').textContent=save.stars.map(n=>'★'.repeat(n)+'☆'.repeat(3-n)).join('  ');$('stars').setAttribute('role','img');$('stars').setAttribute('aria-label',t('starsSaid',{list:save.stars.join(', ')}));}
 const empty=booth&&b.shots.every(sh=>sh.missed);
 $('album').style.display=empty?'none':'';
 if(empty)$('stars').textContent=t('noPhotos');
 else drawAlbum();}
// Every word on the page and the canvas comes from words.js; switching redraws the card in view.
let keyPart='head',keyFace=0,keyUsed=false,keyHeld=0,keyNote='',keyAt=-1;
const KEY_LETTER={h:'head',b:'brow',e:'eyes',m:'mouth',n:'nose',r:'ears'};
const keyOpen=()=>Object.values(KEY_LETTER).filter(p=>p==='head'||b?.open.includes(PART_PARAM[p]));
const keyTip=keyBoard(canvas,()=>{
 if(game==='classic')return t('keysClassic');
 if(!b?.open.includes('o'))return t('keysWidth');
 const open=keyOpen();
 if(open.length===1)return t('keysHead');
 const parts=Object.keys(KEY_LETTER).filter(k=>open.includes(KEY_LETTER[k])).join(' ').toUpperCase();
 return t(keyPart==='head'?'keysHead':'keysStretch')+' · '+t('keysParts',{parts})+(b.faces.length===2?' · '+t('keysTwins'):'');
});
tipEl=keyTip.el;boothLayout();
function allText(){apply();keyTip.update();timingText();soundText();menuText();for(const id of ['lang','lang2']){$(id).textContent=t('otherLang');$(id).lang=lang()==='en'?'tr':'en';}if(mode==='end')endCard(s?.phase==='won'||game!=='classic');if(mode==='albumCard')drawAlbumGrid();}
for(const id of ['lang','lang2'])$(id).onclick=()=>{setLang(lang()==='en'?'tr':'en');tap();allText();};
allText();
// The recording notice is on the menu card, which the player sees before Play; its switch is on the pause card.
rec.notice($('menu').firstElementChild);if(COLD)rec.notice($('coldNote'));rec.toggle($('paused').firstElementChild);
onLeave(pause);
canvas.addEventListener('pointerdown',()=>{if(mode==='play'){snd.unlock();tone(240,.12,.05,130);}});
canvas.addEventListener('pointerup',()=>{if(mode==='play'){if(game==='classic')tone(280,.09,.035,-80);else boing();}});
const help=hint(canvas,{kind:'stick',key:'wild2-face-shift:hint',when:()=>mode==='play'&&(game==='classic'?s?.phase==='play':b?.phase==='play'),played:save.runs>0||boothSave.runs>0,travel:true,delay:0,bottom:()=>game==='classic'?Math.max(95,H-(cy+150*unit)):Math.max(95,H-(L.fy+75*L.u)),reach:55,left:()=>game==='classic'?W/2:L.fx,label:t('hint')});
// Capture a press even when both keyboard events arrive between two simulation ticks.
const presses=[],partLabel=$('part');
function resetArrows(){keys.clear();presses.length=0;keyHeld=0;}
function resetSelection(){keyPart='head';keyFace=0;keyNote='';keyAt=-1;}
canvas.addEventListener('pointerdown',()=>{if(game!=='classic'){keyUsed=false;resetArrows();}});
addEventListener('keydown',e=>{
 if(isPauseKey(e)){e.preventDefault();if(mode==='play')pause();else if(mode==='paused')resume();return;}
 if(mode!=='play'||onControl(e)||e.altKey||e.ctrlKey||e.metaKey)return;
 const dir=arrow(e);
 if(game==='classic'){
  if(dir||e.key===' '){e.preventDefault();if(!e.repeat)keys.add(e.key);snd.unlock();help.done();}
  return;
 }
 if(b.phase!=='play'||pad.touch)return;
 if(game==='free'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)$('shutter').click();return;}
 const k=e.key.toLowerCase(),open=keyOpen(),part=KEY_LETTER[k];
 const twin=(k==='1'||k==='2')&&b.faces.length===2;
 if(!dir&&!part&&k!=='c'&&!twin)return;
 e.preventDefault();if(e.repeat)return;
 keyUsed=true;keyAt=clock;keyNote='';
 if(dir){
  if(dir[1]&&!b.open.includes('o')){keyNote='↔';return;}
  if(dir[0]&&keyPart!=='head'){keyNote='↕';return;}
  const step=.12; // smaller than even the last booth's tolerance
  presses.push({part:keyPart,face:keyFace,dx:dir[0]*step,dy:dir[1]*step});
  keys.add(e.key);snd.unlock();help.done();
 }else if(twin)keyFace=+k-1;
 else if(part&&!open.includes(part))keyNote=part;
 else{
  keyPart=part||open[(open.indexOf(keyPart)+1)%open.length];
  if(open.length===1)keyNote='only';
  else keyTip.update();
 }
});
addEventListener('keyup',e=>{keys.delete(e.key);if(!keys.size)keyHeld=0;});
function keyRing(){
 const sp=faceSpots()[keyFace],v=springs?.[keyFace]?.p??b.faces[keyFace],{wide,tall}=shapeOf(v);
 const head=keyPart==='head',r=head?sp.r*1.25:Math.max(14,sp.r*.2);
 const [lx,ly]=head?[0,0]:CUE_SPOT[PART_PARAM[keyPart]];
 const x=sp.x+lx*sp.r/100*wide,y=sp.y+ly*sp.r/100*tall;
 ring(g,x,y,r);
 const name=t('part.'+keyPart),note=clock-keyAt<1.5?keyNote:'';
 let label=name;
 if(note==='only')label=t('onlyPart',{part:name});
 else if(note)label+=' · '+(note==='↔'||note==='↕'?note:t('locked',{part:t('part.'+note)}));
 if(partLabel.textContent!==label)partLabel.textContent=label;
 partLabel.classList.toggle('active',clock-keyAt<.25);
 partLabel.style.left=clamp(x,85,W-85)+'px';
 partLabel.style.top=(head?y-r+14:y+r+14)+'px';
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ---- Classic: the four rounds, unchanged rules (sim.js).
function tickClassic(){const pv=pad.vector();if(pad.touch)input={x:clamp(pv.x,-1,1),y:clamp(pv.y,-1,1),active:true};else if(keys.size){input.x=clamp(input.x+((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0))*DT*.8,-1,1);input.y=clamp(input.y+((keys.has('ArrowDown')?1:0)-(keys.has('ArrowUp')?1:0))*DT*.8,-1,1);input.active=true;}else input.active=false;
 const before=s;s=step(s,input,DT);if((pad.touch||keys.size)&&clock-lastTone>.14&&Math.hypot(s.x-before.x,s.y-before.y)>.004){tone(220+(s.x+1)*120+(s.y+1)*60,.09,.022);lastTone=clock;}
 if(s.shots.length>before.shots.length){flash=1;shake=calm?0:5;burst(cx,cy,26);snd.noise(.065,.07,2200);tone(880,.18,.06);}
 if(s.phase==='won')success();else if(s.phase==='lost')end(false);
}

// ---- Booth geometry. One face in the middle, or two (twins) side by side.
const FACE_R=112;
function faceSpots(state=b){const twins=state?.faces.length===2,{fx,fy,u}=L;return twins?[{x:fx-92*u,y:fy,r:FACE_R*.56*u},{x:fx+92*u,y:fy,r:FACE_R*.56*u}]:[{x:fx,y:fy,r:FACE_R*u}];}
const shapeOf=p=>({wide:1+p.w*.3,tall:1-p.w*.2});
// A client point in a face's own frame (the unstretched head is about 100 from centre to cheek).
function local(px,py,spot,p){const {wide,tall}=shapeOf(p);return {x:(px-spot.x)/(spot.r/100)/wide,y:(py-spot.y)/(spot.r/100)/tall};}
// The brow is grabbed where it is drawn: knitted or raised it leaves its fixed band (review 2026-12-07 F7), and the
// visible stroke wins over the eyes or the head under it.
function browNear(q,v){const base=-44-v.o*12-v.b*13,mid=base-3+(v.b<0?-v.b*6:0),ax=Math.abs(q.x);return ax>=12&&ax<=52&&Math.abs(q.y-mid)<=10;}
function grabAt(px,py){const spots=faceSpots();const face=spots.length===2&&px>L.fx?1:0;const v=springs?.[face]?.p??b.faces[face];const q=local(px,py,spots[face],v);const part=b.open.includes('b')&&browNear(q,v)?'brow':partAt(q.x,q.y,b.open);return {face,part};}
const COLD_MOVE=10;let pop=null,pips={id:'',ok:{},at:{}};let grabJoy=null,springs=null,pull=null,lastPart=null,strip=[],laughAt=-9,sneezeAt=-9,swungAt=-9;
function tickBooth(){
 let inp={active:false};
 const pausePatience=untimed()||pauseOnArrow();
 // A press is a new grab even when a release and a press fall between two ticks (review 2026-12-07 F8).
 if(pad.touch!==grabJoy){if(b.grab)b={...b,grab:null};grabJoy=pad.touch;}
 if(pad.touch){if(!down||down.id!==pad.touch.id||down.joy!==pad.touch)down={id:pad.touch.id,joy:pad.touch,x:pad.touch.ox,y:pad.touch.oy};if(!down.grab)down.grab=grabAt(down.x,down.y);inp={active:true,part:down.grab.part,face:down.grab.face,dx:(pad.touch.x-down.x)/REACH,dy:(pad.touch.y-down.y)/REACH};}
 // An arrow moves relative to the current face. Each tap keeps its own part and twin.
 // After the initial step, a held key continues on the existing acceleration curve.
 else if(presses.length||keys.size){
  if(keys.size)keyHeld+=DT;
  const v=keyHeld<.25?0:DT*.8*(.3+.7*Math.min(1,keyHeld/.5));
  const move=presses.shift()??{part:keyPart,face:keyFace,dx:(keys.has('ArrowRight')-keys.has('ArrowLeft'))*v,dy:(keys.has('ArrowDown')-keys.has('ArrowUp'))*v};
  inp={active:true,...move};
  b={...b,grab:null};
 }else down=null;
 if(pausePatience)inp.pausePatience=true;
 // Cold open: a bare tap is not a move. The first sitter waits for a press that travels COLD_MOVE px, or an arrow key.
 if(pending&&inp.active&&pad.touch&&Math.hypot(pad.touch.x-down.x,pad.touch.y-down.y)<COLD_MOVE)inp={active:false};
 if(pending&&inp.active){runOpen=true;recStart(pending);pending=false;}
 const before=b;b=stepBooth(b,inp,DT);
 // Twins to one face (or back): the held finger belonged to a face that is gone, so the gesture ends (review 2026-12-07 F1).
 if(b.faces.length!==before.faces.length){pad.drop();down=null;pull=null;b={...b,grab:null};}
 // A new sitter starts neutral: an arrow still held from the last one lets go, and the next press starts over.
 if(b.index!==before.index||b.ri!==before.ri){resetSelection();resetArrows();keyTip.update();if(!pad.touch)b={...b,grab:null};}
 if(b.grab&&b.phase==='play'&&b.faces.length===before.faces.length){lastPart=b.grab.part;let moved=0;for(const k of PARAMS)moved+=Math.abs(b.faces[b.grab.face][k]-before.faces[b.grab.face][k]);
  if(moved>.004&&clock-lastTone>.07){const stretch=PARAMS.reduce((a,k)=>a+Math.abs(b.faces[b.grab.face][k]),0);tone(260+stretch*90+(b.grab.part==='head'?0:120),.07,.02,40,'sine');lastTone=clock;}}
 const shot=b.shots.length>before.shots.length?b.shots[b.shots.length-1]:null;
 if(!before.sneezed&&b.sneezed&&b.phase==='play'){sneezeAt=clock;shake=calm?0:9;buzz(60);snd.noise(.22,.09,1400);tone(620,.12,.04,-380,'sine');const sp=faceSpots(b);spray(L.px,L.py);rec.event('sneeze',{rung:b.ri+1});}
 if(b.targets[b.index]?.mod==='swing'&&b.phase==='play'&&swingSide(b)!==swingSide(before)&&before.phase==='play'){swungAt=clock;tone(440,.1,.035,-160,'sine');setTimeout(()=>{if(mode==='play')tone(330,.12,.035,140,'sine');},90);}
 if(shot&&!shot.missed){buzz(25);flash=1;shake=calm?0:5;const sp=faceSpots(before);burst(sp[0].x,sp[0].y,26);snd.noise(.065,.07,2200);tone(880,.18,.06);if(b.streak>1)tone(520+b.streak*90,.14,.04,160);if(shot.mod==='laugh'){laughAt=clock;[0,1,2,3].forEach(i=>setTimeout(()=>{if(mode==='play')tone(520-i*30,.08,.05,-60,'square');},i*120));}strip.push({...shot,at:clock});coldBar(false);if(game!=='free'){const q=shot.quality;pop={at:clock,word:t(shot.mod==='laugh'?'gradeLaugh':q>=.75?'grade3':q>=.45?'grade2':'grade1'),points:shot.points,top:shot.mod!=='laugh'&&q>=.75};if(pop.top)setTimeout(()=>{if(mode==='play')tone(1320,.16,.04,180,'sine');},110);if(b.shots.filter(x=>!x.missed).length===1)rec.event('first-photo',{age:shot.age});}}
 if(shot&&shot.missed){coldBar(false);buzz([40,60,40]);tone(330,.16,.045,-120);setTimeout(()=>{if(mode==='play')tone(220,.22,.045,-80);},150);strip.push({...shot,at:clock});}
 if(before.phase==='photo'&&b.phase!=='photo'&&!calm)boing(.7);
 if(b.results.length>before.results.length){const r=b.results[b.results.length-1];rec.event('rung-cleared',{rung:b.ri+1,kind:r.rung,photos:r.photos,of:r.of,score:r.score});}
 if(b.phase==='done')boothEnd();
}
function boing(v=1){if(game==='classic'||mode!=='play')return;tone(180,.22,.05*v,260,'sine');}
function tick(){if(mode!=='play')return;if(game==='classic')tickClassic();else tickBooth();}

// ---- Drawing.
function rounded(q,x,y,w,h,r,fill){q.fillStyle=fill;q.beginPath();q.roundRect(x,y,w,h,r);q.fill();}
function ellipse(q,x,y,rx,ry,fill){q.fillStyle=fill;q.beginPath();q.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,Math.PI*2);q.fill();}
function text(q,str,x,y,size=16,color='#fff6e4',align='center'){q.fillStyle=color;q.font=`800 ${size}px ui-rounded, Trebuchet MS, sans-serif`;q.textAlign=align;q.textBaseline='middle';q.fillText(str,x,y);}
const colors=['#f68e7f','#e9b4f2','#b9db8d','#f8c96d'];
const rungColor=i=>colors[i%4];
// A photo keeps the colour its sitter had: the rung's, or in the daily and the encore (one rung id) the sitter's turn.
const shotColor=sh=>rungColor(sh.rung==='free'?1:sh.rung==='daily'?sh.index:sh.rung==='encore'?sh.ri:Math.max(0,RUNGS.findIndex(r=>r.id===sh.rung)));
// The face. face(q,x,y,r,p,color,o) or the classic face(q,x,y,r,w,o,color,ghost,o). Until 2026-11-26 the options after an object p were
// read from the wrong argument, so the pupils, the rubber pull and the laugh blush never showed in the booth.
// p: the seven numbers (w o b m l n e). o.look: where the pupils look (face frame); o.pull: a part being
// pulled and by how much (rubber: it bulges toward the finger); o.laugh: 0..1 for the laughing sitter.
function face(q,x,y,r,a,bb,color=colors[0],ghost=false,o={}){const p=typeof a==='object'?{...neutral(),...a}:{...neutral(),w:a,o:bb};o=typeof a==='object'?(color&&typeof color==='object'?color:ghost&&typeof ghost==='object'?ghost:{}):o;color=typeof a==='object'?bb||colors[0]:color;
 q.save();q.translate(x,y);q.scale(r/100,r/100);const {wide,tall}=shapeOf(p);const pl=o.pull||null;const off=part=>pl&&pl.part===part?{x:pl.x,y:pl.y}:{x:0,y:0};
 if(pl&&pl.part==='head'){q.transform(1+Math.abs(pl.x)*.004,0,pl.x*.004,1+Math.abs(pl.y)*.004,0,0);}
 q.scale(wide,tall);
 // Ears behind the head: tall and pointed (up), floppy (down), none at zero.
 const ear=off('ears');for(const side of [-1,1]){if(p.e>.04){const hgt=18+p.e*72;q.fillStyle=color;q.beginPath();q.moveTo(side*40,-70);q.quadraticCurveTo(side*(66+ear.x*side*.3),-76-hgt+ear.y,side*(70+p.e*6),-78-hgt+ear.y);q.quadraticCurveTo(side*88,-60,side*82,-30);q.closePath();q.fill();q.fillStyle='#f3a3a8aa';q.beginPath();q.moveTo(side*52,-66);q.quadraticCurveTo(side*66,-70-hgt*.75+ear.y*.8,side*(68+p.e*5),-74-hgt*.85+ear.y*.8);q.quadraticCurveTo(side*78,-56,side*74,-38);q.closePath();q.fill();}
  if(p.e<-.04){const len=24+(-p.e)*70;q.save();q.translate(side*70,-58+ear.y*.3);q.rotate(side*(.35+(-p.e)*.25)+ear.x*.004);ellipse(q,side*10,len*.55,20+(-p.e)*6,len*.6,'#8a5a4f');q.restore();}}
 q.shadowColor='#0b2b3430';q.shadowBlur=16;q.shadowOffsetY=8;
 q.beginPath();q.moveTo(-77,-43);q.bezierCurveTo(-75,-107,68,-110,78,-46);q.bezierCurveTo(113,10,82,89,20,92);q.bezierCurveTo(-33,108,-110,54,-77,-43);q.fillStyle=color;q.fill();q.shadowColor='transparent';
 const grad=q.createRadialGradient(-30,-48,1,0,0,105);grad.addColorStop(0,'#fff8');grad.addColorStop(.55,'#fff0');grad.addColorStop(1,'#932a371b');q.fillStyle=grad;q.fill();
 if(o.dress)dressUnder(q,p,o.dress);
 const blush=(o.laugh||0)*.5;ellipse(q,-47,24,16,9,blush?`rgba(219,91,103,${.22+blush})`:'#db5b6738');ellipse(q,47,24,16,9,blush?`rgba(219,91,103,${.22+blush})`:'#db5b6738');
 const lk=o.look||{x:0,y:-60};const eye=off('eyes'),brow=off('brow');const wideEye=Math.max(0,p.l),lid=Math.max(0,-p.l);
 for(const side of [-1,1]){const ex=side*32+eye.x*.4,ey=-19+p.o*9+eye.y*.4,ew=18*(1+wideEye*.18),eh=(15+p.o*6)*(1+wideEye*.25);ellipse(q,ex,ey,ew,eh,'#fffbef');
  const dx=lk.x-ex,dy=lk.y-ey,d=Math.hypot(dx,dy)||1,look=Math.min(6,d*.08);const pr=6.5*(1-wideEye*.3);ellipse(q,ex+p.w*3+dx/d*look,ey+p.o*2+dy/d*look,pr,(9+p.o*3)*(1-wideEye*.3),'#283641');ellipse(q,ex+p.w*3+dx/d*look-2,ey+dy/d*look-3,2.4,3,'#fff');
  if(lid>.02){q.save();q.beginPath();q.ellipse(ex,ey,ew+1,eh+1,0,0,Math.PI*2);q.clip();q.fillStyle=color;q.fillRect(ex-ew-2,ey-eh-2,ew*2+4,(eh*2+4)*lid*.85);q.strokeStyle='#713d48';q.lineWidth=3;q.beginPath();q.moveTo(ex-ew,ey-eh+(eh*2)*lid*.85);q.lineTo(ex+ew,ey-eh+(eh*2)*lid*.85);q.stroke();q.restore();}
  // Brows: up raises them, down knits them (inner ends drop).
  const base=-44-p.o*12-p.b*13+brow.y*.5,inner=base+(p.b<0?-p.b*12:p.b*3),outer=base+(p.b<0?-p.b*2:0),bx=ex+brow.x*.3;q.strokeStyle='#713d48';q.lineWidth=5+Math.abs(p.b)*1.5;q.lineCap='round';q.beginPath();q.moveTo(bx-side*12,inner);q.quadraticCurveTo(bx,base-7-Math.max(0,p.b)*4,bx+side*12,outer);q.stroke();}
 // Mouth: corners up smile, down frown; open by o; width by w.
 const mo=off('mouth');const mh=8+(p.o+1)*13+(o.laugh||0)*10,mw=25+(p.w+1)*4+p.m*4,my=43+mo.y*.5,mxo=p.w*5+mo.x*.4,corner=my-p.m*14,topC=my-1.5*mh+p.m*22,botC=my+1.5*mh+p.m*22,tm=(corner+topC)/2,bm=(corner+botC)/2;
 q.beginPath();q.moveTo(mxo-mw,corner);q.quadraticCurveTo(mxo,topC,mxo+mw,corner);q.quadraticCurveTo(mxo,botC,mxo-mw,corner);q.closePath();q.fillStyle='#633b4b';q.fill();
 q.save();q.clip();ellipse(q,mxo+4,bm,24,13,'#f37b85');rounded(q,mxo-17,tm-3,34,9,3,'#fff7e7');q.restore();
 // Nose: up shrinks to a button, down grows it long and round; a big one gets nostrils.
 const no=off('nose');const nr=6+(p.n+1)*5,nl=1+Math.max(0,p.n)*.5;ellipse(q,no.x*.5,11+Math.max(0,p.n)*6+no.y*.5,nr,nr*nl*.75,p.n>.55?'#e0525a':'#d66c6a');if(p.n>.3){ellipse(q,no.x*.5-nr*.35,13+p.n*8+no.y*.5,nr*.14,nr*.2,'#7a2f3a');ellipse(q,no.x*.5+nr*.35,13+p.n*8+no.y*.5,nr*.14,nr*.2,'#7a2f3a');}
 if(o.dress)dressOver(q,p,o.dress);q.restore();}

// ---- Sitters' looks (2026-11-26, drawing only: the rules never see them). Each named sitter has a hat, hair,
// glasses or a skin of its own, worn by the portrait and by your face while you copy it, from the very first sitter.
// Nothing covers a part you have to read: glasses are rims, hats sit above the brows, whiskers stay off the mouth.
const LOOKS={wide:{hat:'bowler'},long:{hat:'beanie',tint:'#5b8bd6'},gasp:{hair:'curls'},hush:{hair:'bun'},grin:{hat:'cap'},pinch:{specs:'round'},
 yawn:{hat:'nightcap'},squash:{tache:1},surprised:{bow:1,hair:'bob'},angry:{hair:'spikes'},happy:{flower:1,hair:'bob'},sour:{specs:'mono',tache:1},
 sleepy:{hat:'nightcap',tint:'#5aa7a0'},startled:{hair:'spikes',tint:'#f0c04a'},clown:{hair:'clown',skin:'#fbefe0'},snooty:{hat:'top'},smug:{hat:'beret',tache:1},
 cat:{skin:'#f2b25c',whiskers:1,marks:'tabby'},dog:{skin:'#c99367',marks:'patch'},bunny:{skin:'#efe6f2',whiskers:1},pig:{skin:'#f6a7b8',marks:'snout'},
 owl:{skin:'#b58b63',specs:'round',marks:'feathers'},mouse:{skin:'#b8bcc6',whiskers:1},frog:{skin:'#8fd16a',marks:'frog'},grumpy:{hat:'beanie',tint:'#7d8691',marks:'stubble'},
 baby:{hair:'curl',skin:'#ffd9c4',bow:1},goblin:{skin:'#9fbf5a',earring:1,marks:'warts'}};
const lookOf=name=>LOOKS[name]||null;
const skinOf=(name,fallback)=>LOOKS[name]?.skin||fallback;
function dressUnder(q,p,d){const m=d.marks;
 if(m==='frog'){for(const [x,y,r] of [[-48,-62,9],[38,-70,7],[60,-40,6],[-66,0,6],[0,-80,5]])ellipse(q,x,y,r,r*.8,'#5fa548');}
 else if(m==='patch'){ellipse(q,34,-22,30,27,'#8a5a3f');}
 else if(m==='tabby'){q.strokeStyle='#c9803a';q.lineWidth=5;q.lineCap='round';for(const x of [-14,0,14]){q.beginPath();q.moveTo(x,-92);q.lineTo(x*.8,-70);q.stroke();}}
 else if(m==='feathers'){q.strokeStyle='#8e6a48';q.lineWidth=3;for(let i=0;i<5;i++){q.beginPath();q.arc(-40+i*20,60,10,0,Math.PI);q.stroke();}}
 else if(m==='stubble'){q.fillStyle='#5b4a4a55';for(let i=0;i<26;i++){const a=Math.PI*(.15+.7*(i/25)),r=70+(i*13)%14;q.beginPath();q.arc(Math.cos(a)*r*.9,Math.sin(a)*r*.95+8,1.8,0,Math.PI*2);q.fill();}}
 else if(m==='warts'){ellipse(q,-58,8,5,5,'#7d9c3f');ellipse(q,30,-74,4,4,'#7d9c3f');}
 else if(m==='snout'){}}
function dressOver(q,p,d){const ink='#2d2a33';q.lineCap='round';q.lineJoin='round';
 const ey=-19+p.o*9,er=Math.max(18*(1+Math.max(0,p.l)*.18),(15+p.o*6)*(1+Math.max(0,p.l)*.25))+6;
 if(d.specs==='round'){q.strokeStyle=ink;q.lineWidth=4;for(const side of [-1,1]){q.beginPath();q.arc(side*32,ey,er,0,Math.PI*2);q.stroke();}q.beginPath();q.moveTo(-32+er,ey);q.quadraticCurveTo(0,ey-8,32-er,ey);q.stroke();}
 if(d.specs==='mono'){q.strokeStyle='#c9a13b';q.lineWidth=4;q.beginPath();q.arc(32,ey,er,0,Math.PI*2);q.stroke();q.lineWidth=2;q.beginPath();q.moveTo(32+er*.7,ey+er*.7);q.quadraticCurveTo(52,ey+40,40,ey+70);q.stroke();}
 if(d.whiskers){q.strokeStyle='#3b3540aa';q.lineWidth=2;for(const side of [-1,1])for(const k of [-1,0,1]){q.beginPath();q.moveTo(side*24,20+k*5);q.quadraticCurveTo(side*55,16+k*9,side*84,12+k*16);q.stroke();}}
 if(d.marks==='snout'){const nr=6+(p.n+1)*5;ellipse(q,0,11+Math.max(0,p.n)*6,nr*1.25,nr*.95,'#ee8ea3');ellipse(q,-nr*.4,12+Math.max(0,p.n)*6,nr*.2,nr*.3,'#9c4a5c');ellipse(q,nr*.4,12+Math.max(0,p.n)*6,nr*.2,nr*.3,'#9c4a5c');}
 if(d.tache){const y=28+Math.max(0,p.n)*8;q.fillStyle='#4a3030';for(const side of [-1,1]){q.beginPath();q.moveTo(0,y);q.quadraticCurveTo(side*18,y-9,side*34,y+2);q.quadraticCurveTo(side*20,y+5,0,y+4);q.fill();}}
 if(d.earring){ q.strokeStyle='#e8c34a';q.lineWidth=3;q.beginPath();q.arc(80,-24,6,0,Math.PI*2);q.stroke();}
 const tint=d.tint;
 if(d.hair==='curls'){for(let i=0;i<9;i++){const a=Math.PI*(1.08+i*.105);ellipse(q,Math.cos(a)*76,Math.sin(a)*70-22,17,15,i%2?'#6b3f2a':'#7d4b33');}}
 if(d.hair==='bob'){q.fillStyle='#4a2f2a';q.beginPath();q.moveTo(-80,-30);q.bezierCurveTo(-86,-118,86,-120,80,-30);q.bezierCurveTo(60,-112,-60,-112,-80,-30);q.fill();}
 if(d.hair==='bun'){q.fillStyle='#3d2a26';q.beginPath();q.moveTo(-74,-50);q.bezierCurveTo(-64,-110,64,-110,74,-50);q.bezierCurveTo(40,-100,-40,-100,-74,-50);q.fill();ellipse(q,0,-108,22,19,'#3d2a26');rounded(q,-14,-94,28,6,3,'#e05a6a');}
 if(d.hair==='spikes'){q.fillStyle=d.tint||'#3a2b2b';q.beginPath();q.moveTo(-72,-66);for(let i=0;i<=8;i++){const x=-72+i*18;q.lineTo(x-9,i%2?-92:-128+Math.abs(i-4)*7);}q.lineTo(72,-66);q.quadraticCurveTo(0,-100,-72,-66);q.fill();}
 if(d.hair==='clown'){for(const side of [-1,1])for(let i=0;i<4;i++)ellipse(q,side*(84+i%2*10),-60+i*16,18,16,['#f68e7f','#8fd1f0','#f8c96d','#b9db8d'][i]);}
 if(d.hair==='curl'){q.strokeStyle='#8a5a3a';q.lineWidth=5;q.beginPath();q.moveTo(0,-90);q.bezierCurveTo(-4,-118,22,-120,20,-104);q.bezierCurveTo(18,-94,6,-98,8,-104);q.stroke();}
 if(d.hat==='bowler'){ellipse(q,0,-90,66,10,ink);q.fillStyle=ink;q.beginPath();q.ellipse(0,-92,46,38,0,Math.PI,0);q.fill();rounded(q,-46,-100,92,8,2,'#7a3a44');}
 if(d.hat==='top'){ellipse(q,0,-90,62,10,ink);rounded(q,-36,-144,72,54,4,ink);rounded(q,-36,-104,72,10,2,'#b0384a');}
 if(d.hat==='beanie'){const c=tint||'#5b8bd6';q.fillStyle=c;q.beginPath();q.ellipse(0,-86,74,54,0,Math.PI,0);q.fill();rounded(q,-76,-102,152,20,10,'#00000022');ellipse(q,0,-136,13,12,'#f8eedb');}
 if(d.hat==='cap'){q.fillStyle='#e0525a';q.beginPath();q.ellipse(0,-86,72,46,0,Math.PI,0);q.fill();q.beginPath();q.ellipse(60,-87,52,9,-.08,0,Math.PI*2);q.fill();ellipse(q,0,-131,7,5,'#a8323d');}
 if(d.hat==='nightcap'){const c=tint||'#7c6fd0';q.fillStyle=c;q.beginPath();q.moveTo(-72,-88);q.quadraticCurveTo(-30,-144,40,-136);q.quadraticCurveTo(92,-128,100,-96);q.quadraticCurveTo(60,-114,72,-88);q.closePath();q.fill();rounded(q,-76,-98,152,16,8,'#f8eedb');ellipse(q,100,-92,12,12,'#f8eedb');}
 if(d.hat==='beret'){q.save();q.rotate(-.18);ellipse(q,0,-96,70,18,'#c84b5a');rounded(q,-4,-122,8,14,3,'#c84b5a');q.restore();}
 if(d.bow){q.fillStyle='#e05a8a';q.save();q.translate(-56,-84);q.rotate(-.3);q.beginPath();q.moveTo(0,0);q.lineTo(-22,-14);q.lineTo(-22,14);q.closePath();q.moveTo(0,0);q.lineTo(22,-14);q.lineTo(22,14);q.closePath();q.fill();ellipse(q,0,0,6,6,'#b83a6a');q.restore();}
 if(d.flower){q.save();q.translate(58,-80);for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ellipse(q,Math.cos(a)*10,Math.sin(a)*10,9,9,'#fff6e4');}ellipse(q,0,0,7,7,'#f8c96d');q.restore();}
}
function photo(q,x,y,w,h,target,color,rotation=0){q.save();q.translate(x,y);q.rotate(rotation);q.shadowColor='#081f3940';q.shadowBlur=16;q.shadowOffsetY=8;rounded(q,-w/2,-h/2,w,h,5,'#fff9eb');q.shadowColor='transparent';rounded(q,-w/2+8,-h/2+8,w-16,h-33,3,'#d5e4d4');
 const fr=Math.min(w*.40,(h-35)*.43);if(target.p)face(q,0,-9+fr*.08,fr*.86,target.p,color,target.dress?{dress:target.dress}:{});else face(q,0,-9,fr,target.x,target.y,color);q.strokeStyle='#cabfa9';q.lineWidth=2;q.beginPath();q.moveTo(-w*.2,h/2-13);q.lineTo(w*.2,h/2-13);q.stroke();q.restore();}
// A sneeze: a spray of fine droplets from the portrait.
function spray(x,y){if(calm)return;for(let i=0;i<22;i++){const a=Math.PI/2+(i/21-.5)*1.6;particles.push({x,y,vx:Math.cos(a)*(120+(i*37)%90),vy:Math.sin(a)*(90+(i*53)%80),life:.7,rot:a,color:'#d6f2ff',dot:true});}}
function heart(q,x,y,c){q.fillStyle=c;q.beginPath();q.moveTo(x,y+7);q.bezierCurveTo(x-12,y-2,x-6,y-11,x,y-4);q.bezierCurveTo(x+6,y-11,x+12,y-2,x,y+7);q.fill();}
function burst(x,y,n){if(calm)return;for(let i=0;i<n;i++){const a=i*2.399;particles.push({x,y,vx:Math.cos(a)*(60+i*3),vy:Math.sin(a)*(60+i*3)-80,life:1,rot:a,color:['#d9f681','#f68e7f','#f8eedb'][i%3]});}}
function background(){g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);g.clearRect(0,0,W,H);g.fillStyle='#173a42';g.fillRect(0,0,W,H);const bg=g.createRadialGradient(cx,H*.4,20,cx,H*.4,H*.7);bg.addColorStop(0,'#2e5960');bg.addColorStop(1,'#102e36');g.fillStyle=bg;g.fillRect(0,0,W,H);
 g.strokeStyle='#ffffff05';g.lineWidth=1;for(let x=0;x<W;x+=32){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke();}for(let y=0;y<H;y+=32){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();}}
// Reapply backing scale each frame; initial WebKit painting can lose it.
function draw(){background();
 if((mode==='play'||mode==='paused')&&game==='classic'&&s)drawClassic();
 if((mode==='play'||mode==='paused')&&game!=='classic'&&b)drawBooth();
 partLabel.hidden=!(mode==='play'&&game!=='classic'&&b?.phase==='play'&&(keyFocus(canvas)||keyUsed));
 if(!partLabel.hidden)keyRing();
 for(const p of particles){g.save();g.globalAlpha=Math.min(1,p.life);g.translate(p.x,p.y);if(p.dot)ellipse(g,0,0,3,3,p.color);else{g.rotate(p.rot+clock*3);rounded(g,-3,-5,6,10,2,p.color);}g.restore();}if(flash>0&&!calm){g.fillStyle=`rgba(255,249,224,${flash*.6})`;g.fillRect(0,0,W,H);}/* reduced motion: no full-screen shutter flash; the photo strip shows the shot */
}
function drawClassic(){const config=LEVELS[s.level],target=s.targets[Math.min(s.index,s.targets.length-1)];text(g,t('round',{n:s.level+1}),cx-145*unit,top+36,14,'#bcd4cf','left');text(g,t.count('photos',allShots.length+s.shots.length),cx-145*unit,top+58,14,'#8daeb0','left');
 const time=clamp(1-s.elapsed/config.limit,0,1);rounded(g,cx-145*unit,top+76,290*unit,4,2,'#ffffff15');rounded(g,cx-145*unit,top+76,290*unit*time,4,2,time<.2?'#f68e7f':'#d9f681');
 const py=top+88+68*unit;photo(g,cx,py,110*unit,130*unit,target,colors[s.level],-.045);text(g,t('copy'),cx+89*unit,py,14,'#c2d8d1');
 g.save();g.translate(cx,cy+75*unit);g.scale(unit,unit);if(shake)g.translate(Math.sin(clock*80)*shake,Math.cos(clock*70)*shake);ellipse(g,0,125,108,13,'#061d2830');
 const err=Math.max(Math.abs(s.x-target.x),Math.abs(s.y-target.y));const near=err<=config.tolerance;const meter=clamp(Math.min(s.held/config.hold,s.age/3),0,1);g.strokeStyle=near?'#d9f681':'#ffffff17';g.lineWidth=3;g.beginPath();g.arc(0,0,137,0,Math.PI*2);g.stroke();if(meter){g.lineWidth=7;g.strokeStyle='#d9f681';g.beginPath();g.arc(0,0,137,-Math.PI/2,-Math.PI/2+Math.PI*2*meter);g.stroke();}
 visual.x+=(s.x-visual.x)*(calm?1:.25);visual.y+=(s.y-visual.y)*(calm?1:.25);face(g,0,0,112,visual.x,visual.y,colors[s.level]);if(s.level===0&&s.index===0&&!input.active&&s.age<5){g.strokeStyle='#fff6e477';g.lineWidth=3;for(const side of [-1,1]){g.beginPath();g.moveTo(side*136,-6);g.lineTo(side*146,0);g.lineTo(side*136,6);g.stroke();}}
 g.restore();const under=cy+237*unit;text(g,near?(s.phase==='photo'?t('gotIt'):t('holdIt')):'',cx,under,16,'#d9f681');
 for(let i=0;i<config.count;i++){const dx=cx+(i-(config.count-1)/2)*23;ellipse(g,dx,under+32,4.5,4.5,i<s.shots.length?'#d9f681':i===s.index?'#fff6e4':'#ffffff22');}
 if(pad.touch){const p=pad.touch;g.strokeStyle='#fff5';g.lineWidth=2;g.beginPath();g.arc(p.ox,p.oy,30,0,Math.PI*2);g.stroke();g.beginPath();g.moveTo(p.ox,p.oy);g.lineTo(p.x,p.y);g.stroke();ellipse(g,p.x,p.y,12,12,'#fff8');}
}
// Springs give the rubber its wobble: the drawn face chases the rules' face and overshoots. Drawing only.
function springStep(dt){const n=Math.max(1,Math.ceil(dt*60-1e-9));for(let i=0;i<n;i++)springSub(dt/n);} // steps of at most 1/60 s (review 2026-12-07 F3)
function springSub(dt){if(!b)return;if(!springs||springs.length!==b.faces.length)springs=b.faces.map(f=>({p:{...f},v:neutral()}));
 springs.forEach((sp,i)=>{for(const k of PARAMS){const goal=b.faces[i][k];if(calm){sp.p[k]=goal;sp.v[k]=0;continue;}const a=(goal-sp.p[k])*190-sp.v[k]*11;sp.v[k]+=a*dt;sp.p[k]+=sp.v[k]*dt;}});
 // The grabbed part bulges toward the finger and springs back with a wobble when let go.
 const grabbing=b.grab&&pad.touch&&down?.grab;if(!pull)pull={part:null,x:0,y:0,vx:0,vy:0,face:0};
 if(grabbing){const sp=faceSpots()[down.grab.face];const k=100/sp.r;const tx=clamp((pad.touch.x-down.x)*k*.22,-16,16),ty=clamp((pad.touch.y-down.y)*k*.22,-16,16);pull.part=b.grab.part;pull.face=down.grab.face;pull.x+=(tx-pull.x)*(calm?1:.35);pull.y+=(ty-pull.y)*(calm?1:.35);pull.vx=0;pull.vy=0;}
 else if(calm){pull.x=pull.y=0;}else{pull.vx+=(-pull.x*260-pull.vx*9)*dt;pull.vy+=(-pull.y*260-pull.vy*9)*dt;pull.x+=pull.vx*dt;pull.y+=pull.vy*dt;}}
function drawBooth(){const unit=L.u,top=L.top,cx=L.px,fxc=L.fx,hx=L.hx;const state=b,ri=state.ri,rung=state.rung,color=rungColor(ri+(game==='daily'?state.index:0)),target=state.targets[Math.min(state.index,state.targets.length-1)],twins=state.faces.length===2;
 if(game==='free'){drawFree(state);return;}
 const hud=game==='daily'?t('dailyHud',{d:state.day}):game==='encore'?t('encoreHud',{n:ri+1}):t('booth',{n:ri+1,m:state.rungs.length});
 if(game==='encore')for(let i=0;i<ENCORE_LIVES;i++){const lost=ENCORE_LIVES-1-i<state.missed;heart(g,hx+124+i*20,top+30,lost?'#ffffff26':'#f68e7f');}text(g,hud,hx,top+30,14,'#bcd4cf','left');text(g,String(state.score),hx,top+54,20,'#fff6e4','left');
 if(state.streak>1){const sx=hx+g.measureText(String(state.score)).width+14;rounded(g,sx,top+43,46,22,11,'#d9f681');text(g,`×${(1+.25*Math.min(state.streak,4)).toFixed(2).replace(/0$/,'').replace(/\.0$/,'')}`,sx+23,top+54,13,'#19343b');}
 // Sitter dots: taken, missed, now, to come.
 for(let i=0;i<state.targets.length;i++){const r0=state.shots.filter(x=>x.ri===state.ri&&x.rung===rung.id&&x.index===i);const sh=r0[r0.length-1];const dx=Math.min(hx+205*unit,L.dotMax-(state.targets.length-1)*16)+i*16;ellipse(g,dx,top+54,5,5,sh?(sh.missed?'#f68e7f':'#d9f681'):i===state.index?'#fff6e4':'#ffffff22');}
 const py=L.py,pw=(twins?92:112)*unit*L.ps,ph=(twins?110:132)*unit*L.ps;
 const patience=state.phase==='play'?clamp(1-(state.patienceAge??state.age)/rung.patience,0,1):1;const fidget=patience<.35&&!calm?Math.sin(clock*18)*.04*(1-patience/.35):0;
 if(state.phase==='next'){drawIntro(state);return;}
 // The portrait(s).
 const visible=portraitVisible(state),leaving=state.phase==='leave'?state.phaseTime/.8:0;
 const swing=target.mod==='swing',side=swing?swingSide(state):0;
 const portraits=twins?[{x:cx-62*unit*L.ps,p:targetNow(state,0),name:target.name,look:target.name},{x:cx+62*unit*L.ps,p:targetNow(state,1),name:target.name2,look:target.name2}]:[{x:cx,p:targetNow(state,0),name:swing&&side?target.nameAlt:target.name,look:target.name}];
 // Sneeze: the sitter winds up while you hold the match (ah… ah…), then jolts.
 const sneezing=target.mod==='sneeze'&&state.phase==='play';const windup=sneezing&&!state.sneezed?clamp(state.held/(rung.hold*.5),0,1):0;const achoo=clock-sneezeAt<.9;
 // Swing: the other mood peeks out behind, and the pair flips when the mood changes.
 const toSwing=swing&&state.phase==='play'?SWING_TIME-(state.age%SWING_TIME):9;const flip=swing&&!calm?clamp((clock-swungAt)/.25,0,1):1;
 for(const pt of portraits){g.save();g.translate(pt.x+leaving*W*(L.land?-.6:.7),py);g.rotate(-.045+fidget);const skin=skinOf(pt.look,color),dr=lookOf(pt.look);
  if(swing&&visible){g.save();g.translate(pw*.22,-ph*.06);g.rotate(.12+(toSwing<.7&&!calm?Math.sin(clock*30)*.03:0));photo(g,0,0,pw*.86,ph*.86,{p:side?target.p:target.pAlt,dress:dr},skin);g.fillStyle='#102a3255';g.fillRect(-pw*.43,-ph*.43,pw*.86,ph*.86);g.restore();g.scale(.4+.6*flip,1);}
  if(state.phase==='photo'&&!calm)g.translate(0,-Math.sin(Math.min(1,state.phaseTime/.3)*Math.PI)*9*unit);
  if(achoo&&!calm)g.translate(Math.sin(clock*90)*6*(1-(clock-sneezeAt)/.9),-8*(1-(clock-sneezeAt)/.9));else if(windup>0&&!calm)g.translate(0,-windup*5);
  if(target.mod==='laugh'){photo(g,0,0,pw,ph,{p:{...neutral(),m:.6+.4*Math.min(1,state.laugh),o:-.2+state.laugh*1.1,l:state.laugh>.7?-.6:0},dress:{hat:'top'}},color);}
  else if(!visible){rounded(g,-pw/2,-ph/2,pw,ph,6,'#f6d98f');g.strokeStyle='#d3b264';g.lineWidth=3;for(let i=-4;i<=4;i++){g.beginPath();g.moveTo(-pw/2+8,i*ph/10);g.lineTo(pw/2-8,i*ph/10+ph/6);g.stroke();}text(g,'?',0,0,48*unit,'#a9692c');}
  else if(target.mod==='spoon'){g.save();g.fillStyle='#c9d3d6';g.beginPath();g.ellipse(0,-6,pw*.46,ph*.5,0,0,Math.PI*2);g.fill();g.fillStyle='#e9f0f1';g.beginPath();g.ellipse(-8,-16,pw*.36,ph*.4,0,0,Math.PI*2);g.fill();rounded(g,-6,ph*.4,12,ph*.16,6,'#c9d3d6');g.beginPath();g.ellipse(0,-6,pw*.42,ph*.46,0,0,Math.PI*2);g.clip();g.rotate(Math.PI);g.scale(1.3,.72);face(g,0,4,Math.min(pw,ph)*.4,pt.p,skin,{dress:dr});g.restore();}
  else photo(g,0,0,pw,ph,{p:pt.p,dress:dr},skin);
  g.restore();
  }
 if(windup>.15)text(g,windup>.6?t('ahAh'):t('ah'),cx+pw*.62,py-ph*.42,15+windup*6,'#d6f2ff');
 if(achoo){g.save();g.font=`800 ${30*unit}px ui-rounded, Trebuchet MS, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=6;g.strokeStyle='#102a32';g.lineJoin='round';g.strokeText(t('achoo'),cx,py-ph*.2);g.restore();text(g,t('achoo'),cx,py-ph*.2,30*unit,'#d6f2ff');}
 if(swing&&state.phase==='play'){const u=1-toSwing/SWING_TIME;const sr=11+(toSwing<.9&&!calm?Math.sin(clock*22)*2:0),sxw=cx-pw/2-18*unit,syw=py-ph/2+8;ellipse(g,sxw,syw,sr+4,sr+4,'#102a32c8');g.strokeStyle='#f8c96d44';g.lineWidth=5;g.beginPath();g.arc(sxw,syw,sr,0,Math.PI*2);g.stroke();g.strokeStyle='#f8c96d';g.beginPath();g.arc(sxw,syw,sr,-Math.PI/2,-Math.PI/2+Math.PI*2*u);g.stroke();}
 if(target.mod==='mirror'){g.strokeStyle='#cfe6ef55';g.lineWidth=2;for(const side of [-1,1]){g.beginPath();g.moveTo(cx+side*(pw/2+22*unit),py-30);g.lineTo(cx+side*(pw/2+30*unit),py);g.lineTo(cx+side*(pw/2+22*unit),py+30);g.stroke();}}
 // Patience: the bar under the portrait drains; the sitter fidgets when it is low; at zero the sitter leaves.
 // It and the mood's name are drawn after the faces: a tall hat covered both (2026-12-15 playtest).
 const names=()=>{if(target.mod!=='laugh'&&leaving===0)for(const pt of portraits){const nm=t('face.'+pt.name).toLocaleUpperCase(lang());g.font='800 12px ui-rounded, Trebuchet MS, sans-serif';const nw=g.measureText(nm).width+16;rounded(g,pt.x-nw/2,py+ph/2+14*unit-9,nw,18,9,'#102a32c8');text(g,nm,pt.x,py+ph/2+14*unit,12,'#c2d8d1');}
 const barY=py+ph/2+(target.mod==='laugh'?30:28)*unit;
 if(state.phase==='leave')return;
 if(untimed()){text(g,t('untimed'),cx,barY+3,12,'#f8c96d');return;}
 rounded(g,cx-60*unit-3,barY-3,120*unit+6,11,6,'#102a32c8');rounded(g,cx-60*unit,barY,120*unit,5,3,'#ffffff18');rounded(g,cx-60*unit,barY,120*unit*patience,5,3,patience<.35?'#f68e7f':'#f8c96d');
 // The bar is named until two runs have been finished on this device (2026-12-14 playtest: nothing said it was a timer).
 if(pauseOnArrow()&&state.phase==='play')text(g,t('stopped'),cx+66*unit,barY+3,11,'#f8c96d','left');
 else if((save.runs||0)+(boothSave.runs||0)<2&&state.phase==='play')text(g,t('patience'),cx+66*unit,barY+3,11,'#ffffffaa','left');};
 if(state.phase==='leave'){rounded(g,cx-78,py-20,156,40,12,'#102a32');text(g,t('timedOut'),cx,py,20,'#f68e7f');}
 // The face(s).
 const spots=faceSpots(state),lk=likeness(state),tol=tolOf(state),err=errorOf(state);const near=target.mod!=='laugh'&&err<=tol;
 spots.forEach((sp,i)=>{g.save();g.translate(sp.x,sp.y);g.scale(sp.r/100,sp.r/100);if(shake)g.translate(Math.sin(clock*80)*shake,Math.cos(clock*70)*shake);ellipse(g,0,112,96,12,'#061d2830');
  const ring=target.mod==='laugh'?Math.min(1,state.laugh):clamp(state.held/rung.hold,0,1);g.strokeStyle=near?'#d9f681':'#ffffff17';g.lineWidth=3;g.beginPath();g.arc(0,0,122,0,Math.PI*2);g.stroke();if(ring>0){g.lineWidth=7;g.strokeStyle='#d9f681';g.beginPath();g.arc(0,0,122,-Math.PI/2,-Math.PI/2+Math.PI*2*ring);g.stroke();}
  const v=springs?.[i]?.p??state.faces[i];let look={x:0,y:-120};if(pad.touch){const q=local(pad.touch.x,pad.touch.y,sp,v);look=q;}
  const laughNow=clock-laughAt<1.4?1:0;const mine=i===1?target.name2:target.name;face(g,0,0,100,v,skinOf(mine,color),{dress:lookOf(mine),look,pull:pull&&pull.face===i&&pull.part?{part:pull.part,x:pull.x,y:pull.y}:null,laugh:laughNow});
  // Show the booth's grab cue immediately. Keep memory faces, Daily and Encore on their original schedule.
  const cueNow=game==='booth'&&target.mod!=='memory';
  if(state.phase==='play'&&target.mod!=='laugh'&&(cueNow||state.age>2.5||state.sneezed)&&!near&&visible){const goal=targetNow(state,i);let worst=null,size=0;for(const k of PARAMS){const e=Math.abs(state.faces[i][k]-goal[k]);if(e>size){size=e;worst=k;}}if(worst&&size>tol)drawCue(worst,goal[worst]-state.faces[i][worst],v,target.mod==='mirror');}
  // A part that just opened pulses for the first sitter of its rung.
  if(state.phase==='play'&&state.index===0&&state.age<3&&rung.unlock.length&&rung.unlock[0]!=='w'&&rung.unlock[0]!=='o'){const k=rung.unlock[0];drawCue(k,0,v,false,true);}
  g.restore();});
 names();
 // Likeness meter: how close, with the line a photo needs.
 const my=spots[0].y+(twins?82:132)*unit,mw=200*unit;rounded(g,fxc-mw/2,my,mw,10,5,'#ffffff18');rounded(g,fxc-mw/2,my,mw*lk,10,5,near||target.mod==='laugh'&&lk>.9?'#d9f681':lk>.5?'#f8c96d':'#f68e7f');if(target.mod!=='laugh'){g.fillStyle='#fff6e4';g.fillRect(fxc-mw/2+mw*2/3-1,my-4,2,18);}
 text(g,target.mod==='laugh'?t('pullFaces'):`${t('likeness')} ${Math.round(lk*100)}%`,fxc-mw/2,my+24,11,'#bcd4cf','left');text(g,near?(state.phase==='photo'?t('gotIt'):t('holdIt')):state.phase==='photo'?t('gotIt'):'',fxc+mw/2,my+24,13,'#d9f681','right');
 // Keep the strip above the keyboard guide, including after a first miss.
 // One pip per open part: lime when that part is inside the tolerance, amber when it is within twice it. The meter reads
 // only the worst part, so two parts of four set exactly used to show 0%. Not for a portrait turned face down.
 pipsDrawn=0;
 if(pipsOn&&target.mod!=='laugh'&&visible&&state.phase!=='leave'&&state.open.length>1){pipsDrawn=state.open.length;const ks=PARAMS.filter(k=>state.open.includes(k)),gap=Math.min(31,(mw+56)/ks.length),id=state.ri+':'+state.index;if(pips.id!==id)pips={id,ok:{},at:{}};
  ks.forEach((k,i)=>{let e=0;state.faces.forEach((f,fi)=>{e=Math.max(e,Math.abs(f[k]-targetNow(state,fi)[k]));});const ok=e<=tol,warm=e<=tol*2,x=fxc+(i-(ks.length-1)/2)*gap,y=my+47;
   if(ok&&!pips.ok[k]&&state.phase==='play'&&(pad.touch||keys.size||presses.length)){pips.at[k]=clock;if(mode==='play')tone(760+i*70,.05,.022,90,'sine');}pips.ok[k]=ok;
   const age=clock-(pips.at[k]??-9),r=11+(age<.25&&!calm?Math.sin(age/.25*Math.PI)*4:0);ellipse(g,x,y,r,r,ok?'#d9f681':warm?'#f8c96d':'#ffffff1c');partGlyph(k,x,y,ok||warm?'#19343b':'#bcd4cf');});}
 // The word for the photo just taken, with its points.
 if(pop&&clock-pop.at<1.15){const a=clock-pop.at,up=calm?1:Math.min(1,a/.25),y0=spots[0].y-spots[0].r*.15-34*up,al=a>.9?1-(a-.9)/.25:1;g.save();g.globalAlpha=Math.max(0,al);g.font=`800 ${pop.top?26:21}px ui-rounded, Trebuchet MS, sans-serif`;const ww=Math.min(W-24,g.measureText(pop.word).width+28);rounded(g,fxc-ww/2,y0-19,ww,38,14,'#102a32e6');fit(pop.word,fxc,y0,pop.top?26:21,pop.top?'#d9f681':'#fff6e4',ww-16);text(g,'+'+pop.points,fxc,y0+34,17,'#f8c96d');g.restore();}
 drawStrip(spots);
}
function drawStrip(spots){
 const sy=L.sy,shown=pending?[]:strip.slice(-L.stripMax);
 shown.forEach((sh,i)=>{
  const age=clock-sh.at,fly=calm?1:clamp(age/.45,0,1);
  const x=L.sx+(i-(shown.length-1)/2)*48+(1-fly)*(spots[0].x-L.sx),y=sy+(1-fly)*(spots[0].y-sy);
  g.save();g.translate(x,y);g.rotate((i%2?1:-1)*.06);
  rounded(g,-20,-25,40,50,3,sh.missed?'#f68e7f':'#fff9eb');
  if(sh.missed){text(g,'×',0,-6,26,'#102a32');text(g,t('missed'),0,13,11,'#102a32');}
  else{rounded(g,-16,-21,32,32,2,'#d5e4d4');face(g,0,-5,12,sh.faces[0],skinOf(sh.name,shotColor(sh)),{dress:lookOf(sh.name)});text(g,sh.mod==='free'?'':String(sh.points),0,18,9,'#5a6b6b');}
  g.restore();
 });
 if(pad.touch&&!calm){const p=pad.touch;ellipse(g,p.x,p.y,10,10,'#fff6');}
}
// A part's small sign for its pip: arrows for the head's two numbers, then brow, mouth, lid, nose, ear.
function partGlyph(k,x,y,c){g.save();g.translate(x,y);g.strokeStyle=c;g.fillStyle=c;g.lineWidth=2;g.lineCap='round';g.lineJoin='round';g.beginPath();
 if(k==='w'){g.moveTo(-6,0);g.lineTo(6,0);g.moveTo(-3,-3);g.lineTo(-6,0);g.lineTo(-3,3);g.moveTo(3,-3);g.lineTo(6,0);g.lineTo(3,3);g.stroke();}
 else if(k==='o'){g.moveTo(0,-6);g.lineTo(0,6);g.moveTo(-3,-3);g.lineTo(0,-6);g.lineTo(3,-3);g.moveTo(-3,3);g.lineTo(0,6);g.lineTo(3,3);g.stroke();}
 else if(k==='b'){g.moveTo(-6,2);g.quadraticCurveTo(0,-6,6,2);g.stroke();}
 else if(k==='m'){g.moveTo(-6,-2);g.quadraticCurveTo(0,7,6,-2);g.stroke();}
 else if(k==='l'){g.ellipse(0,1,6,4,0,0,Math.PI*2);g.stroke();g.beginPath();g.arc(0,1,1.8,0,Math.PI*2);g.fill();}
 else if(k==='n'){g.arc(0,1,3.6,0,Math.PI*2);g.fill();}
 else{g.moveTo(-5,5);g.lineTo(-1,-7);g.lineTo(5,5);g.closePath();g.stroke();}
 g.restore();}
// The mirror booth (wildcard, 2026-12-22): no sitter. The card shows the sitter your face is nearest to, and your face wears its look.
function drawFree(state){const unit=L.u,top=L.top,cx=L.px,hx=L.hx,who=lookalike(state.faces[0]),known=who.score>=FREE_KNOWN,name=known?who.name:null;
 text(g,t('freeHud',{n:Math.min(FREE_SHOTS,state.shots.length+(state.phase==='photo'?0:1)),m:FREE_SHOTS}),hx,top+30,14,'#bcd4cf','left');
 const py=L.py,pw=112*unit*L.ps,ph=132*unit*L.ps,col=colors[1];
 g.save();g.translate(cx,py);g.rotate(-.045);if(name)photo(g,0,0,pw,ph,{p:FACES[name],dress:lookOf(name)},skinOf(name,col));else{rounded(g,-pw/2,-ph/2,pw,ph,6,'#f6d98f');text(g,'?',0,0,48*unit,'#a9692c');}g.restore();
 const line=name?t('freeLooks',{name:t('face.'+name),n:Math.round(who.score*100)}):t('freeNobody');g.font='800 13px ui-rounded, Trebuchet MS, sans-serif';const nw=Math.min(W-16,g.measureText(line).width+18);rounded(g,cx-nw/2,py+ph/2+16*unit-10,nw,20,10,'#102a32c8');fit(line,cx,py+ph/2+16*unit,13,name?'#d9f681':'#c2d8d1',nw-12);
 const spots=faceSpots(state);spots.forEach((sp,i)=>{g.save();g.translate(sp.x,sp.y);g.scale(sp.r/100,sp.r/100);if(shake)g.translate(Math.sin(clock*80)*shake,Math.cos(clock*70)*shake);ellipse(g,0,112,96,12,'#061d2830');
  const v=springs?.[i]?.p??state.faces[i];let look={x:0,y:-120};if(pad.touch)look=local(pad.touch.x,pad.touch.y,sp,v);
  face(g,0,0,100,v,skinOf(name,col),{dress:lookOf(name),look,pull:pull&&pull.part?{part:pull.part,x:pull.x,y:pull.y}:null});g.restore();});
 drawStrip(spots);}
// A ring on a part and an arrow for the way to pull it (part directions as in booth.js; mirror flips them).
const CUE=CUE_SPOT;
function drawCue(k,need,v,mirror,pulse=false){const [x,y,axis]=CUE[k];const pa=pulse?.5+.5*Math.sin(clock*8):.5+.5*Math.sin(clock*6);g.strokeStyle=`rgba(217,246,129,${.45+.45*pa})`;g.lineWidth=4;g.beginPath();g.arc(x*(1+v.w*.3),y*(1-v.w*.2),18+pa*5,0,Math.PI*2);g.stroke();
 if(pulse||Math.abs(need)<1e-6)return;let dir=Math.sign(need)*(axis.startsWith('-')?-1:1)*(mirror?-1:1);const ax=x*(1+v.w*.3)+(axis.endsWith('x')?dir*34:0),ay=y*(1-v.w*.2)+(axis.endsWith('y')?dir*34:0);const bx=x*(1+v.w*.3)+(axis.endsWith('x')?dir*54:0),by=y*(1-v.w*.2)+(axis.endsWith('y')?dir*54:0);
 g.beginPath();g.moveTo(ax,ay);g.lineTo(bx,by);g.stroke();const ang=Math.atan2(by-ay,bx-ax);g.beginPath();g.moveTo(bx,by);g.lineTo(bx-Math.cos(ang-.6)*10,by-Math.sin(ang-.6)*10);g.moveTo(bx,by);g.lineTo(bx-Math.cos(ang+.6)*10,by-Math.sin(ang+.6)*10);g.stroke();}
// Between rungs: the next rung's name, with what is new shown on a small face.
// Text that must fit the screen: the size comes down until it does (the mirror rung's title was cut off at 390 px).
function fit(str,x,y,size,color,max=W-28){let px=size;g.font=`800 ${px}px ui-rounded, Trebuchet MS, sans-serif`;const w=g.measureText(str).width;if(w>max)px=Math.max(11,px*max/w);text(g,str,x,y,px,color);}
function drawIntro(state){const cx=L.ix,cy=L.iy,unit=L.u;const nextI=state.ri+1;const done=nextI>=state.rungs.length;const r=done?null:state.rungs[nextI];const u=clamp(state.phaseTime/.25,0,1);const res=state.results[state.results.length-1];
 g.save();g.globalAlpha=u;const title=done?t('rung.done'):r.id==='encore'?t('encoreHud',{n:r.n}):t('rung.'+r.id);fit(title,cx,cy-10*unit,28*unit,'#fff6e4');if(r&&r.id==='encore')text(g,t(r.mod?'rung.'+r.mod:'encorePlain'),cx,cy+56*unit,18,'#f8c96d');
 if(res&&game==='booth'){
  rounded(g,cx-142,cy+28*unit-16,284,32,12,'#102a32');
  fit(t('result',{n:state.ri+1,...res}),cx,cy+28*unit,16,res.photos?'#d9f681':'#f68e7f',268);
 }else if(res)text(g,`${res.photos} / ${res.of} · +${res.score}`,cx,cy+28*unit,16,'#d9f681');
 if(r&&!done){const demo={...neutral()};const ph=Math.sin(state.phaseTime*5);const k=r.unlock[0];if(k){demo[k]=ph*.8;}else if(r.mod==='mirror'){demo.w=ph*.7;}else if(r.mod==='twins'){demo.o=ph*.6;}g.save();g.translate(cx+(r.mod==='twins'?-50*unit:0),cy+120*unit);g.scale(.62*unit,.62*unit);face(g,0,0,100,demo,rungColor(nextI));if(k&&k!=='w'&&k!=='o')drawCue(k,0,demo,false,true);g.restore();if(r.mod==='twins'){g.save();g.translate(cx+50*unit,cy+120*unit);g.scale(.62*unit,.62*unit);face(g,0,0,100,{...demo,o:-demo.o},rungColor(nextI+1));g.restore();}}
 g.restore();}
function drawHero(){const c=$('hero'),q=c.getContext('2d');c.width=600;c.height=320;photo(q,120,165,150,190,{p:{w:-.6,o:.5,e:.9,n:-.5,m:.3},dress:LOOKS.bunny},LOOKS.bunny.skin,-.17);photo(q,465,166,150,190,{p:{w:.6,o:-.5,b:-.8,m:-.6},dress:LOOKS.grumpy},colors[1],.16);photo(q,300,150,170,218,{p:{w:.2,o:.8,b:.8,l:.6},dress:LOOKS.surprised},colors[0],-.035);}
function drawAlbum(){const c=$('album'),q=c.getContext('2d');c.width=640;c.height=380;c.style.height=game==='classic'?'150px':'';q.clearRect(0,0,640,380);
 if(game==='classic'){c.height=280;const photos=[...new Map(allShots.map(p=>[p.level,p])).values()];if(!photos.length){rounded(q,215,78,210,135,24,'#d6ddce');rounded(q,250,53,72,40,10,'#d6ddce');ellipse(q,320,146,48,48,'#29474b');ellipse(q,320,146,31,31,'#82a7a3');ellipse(q,310,135,10,10,'#e8efdf');rounded(q,375,96,26,13,4,'#fff9eb');}photos.forEach((p,i)=>photo(q,105+i*143,139,137,180,p,colors[p.level],(i%2?1:-1)*.07));return;}
 // The booth strip: the best photos of the session, in order, each with its points (the sitter is the small inset).
 const taken=b.shots.filter(x=>!x.missed);const pick=taken.length<=8?taken:[...taken].sort((a,b2)=>b2.points-a.points).slice(0,8).sort((a,b2)=>b.shots.indexOf(a)-b.shots.indexOf(b2));
 if(pick.length<=4){c.height=190;c.style.height='95px';}
 pick.forEach((sh,i)=>{const col=i%4,row=Math.floor(i/4);const x=85+col*157+(pick.length<4?(4-pick.length)*78.5:0),y=95+row*190;q.save();q.translate(x,y);q.rotate(((i*7)%5-2)*.025);q.shadowColor='#081f3940';q.shadowBlur=12;q.shadowOffsetY=6;rounded(q,-68,-85,136,170,5,'#fff9eb');q.shadowColor='transparent';rounded(q,-60,-77,120,120,3,'#d5e4d4');const col0=shotColor(sh);face(q,sh.faces.length===2?-24:0,-14,sh.faces.length===2?26:44,sh.faces[0],skinOf(sh.name,col0),{dress:lookOf(sh.name)});if(sh.faces.length===2)face(q,24,-14,26,sh.faces[1],col0);
  if(sh.target){q.fillStyle='#fff9eb';q.beginPath();q.roundRect(26,-80,40,46,3);q.fill();face(q,46,-58,14,sh.target,skinOf(sh.name,col0),{dress:lookOf(sh.name)});}
  if(sh.mod==='free'){let nm=sh.name?t('face.'+sh.name):'?',px=20;q.font=`800 ${px}px ui-rounded, Trebuchet MS, sans-serif`;const w=q.measureText(nm).width;if(w>124)px=px*124/w;text(q,nm,0,64,px,'#d35f51');}else text(q,String(sh.points),0,64,22,'#d35f51');q.restore();});}
// The picture the Save button shares: the end card's photos on cream paper with the score. No name, mark or link on it.
function stripPicture(){const a=$('album'),c=document.createElement('canvas'),q=c.getContext('2d');c.width=640;c.height=a.height+(game==='free'?24:96);q.fillStyle='#f8eedb';q.fillRect(0,0,c.width,c.height);q.drawImage(a,0,12);if(game!=='free')text(q,String(b.score),320,a.height+50,54,'#d35f51');return c;}
// The album card: every sitter, in the order they were added to the game; a sitter not yet photographed is a blank back.
function drawAlbumGrid(){const c=$('albumGrid'),q=c.getContext('2d'),cols=4,cw=160,ch=186,rows=Math.ceil(SITTERS.length/cols);c.width=640;c.height=rows*ch+8;q.clearRect(0,0,c.width,c.height);
 $('albumCount').textContent=t('albumCount',{n:Object.keys(album).length,m:SITTERS.length});
 SITTERS.forEach((name,i)=>{const x=cw/2+(i%cols)*cw,y=ch/2+Math.floor(i/cols)*ch+2,e=album[name];q.save();q.translate(x,y);q.rotate(((i*7)%5-2)*.02);
  if(e){photo(q,0,-14,128,138,{p:FACES[name],dress:lookOf(name)},skinOf(name,colors[i%4]));const stars=e[1]>=75?3:e[1]>=45?2:1;text(q,'★'.repeat(stars)+'☆'.repeat(3-stars),0,61,22,'#a9692c');let nm=t('face.'+name),px=23;q.font=`800 ${px}px ui-rounded, Trebuchet MS, sans-serif`;const w=q.measureText(nm).width;if(w>150)px=px*150/w;text(q,nm,0,83,px,'#263b40');}
  else{rounded(q,-64,-83,128,138,5,'#e3d7c2');text(q,'?',0,-14,54,'#bfae92');}
  q.restore();});}
// Paint after the first surface is ready, including a fresh WebKit context.
requestAnimationFrame(drawHero);
// A first visit by a daily link opens on the menu with the daily chosen (below), not on the cold-start booth (lab-7rr).
const firstDaily=query.get('daily')==='1'&&!(save.runs>0||boothSave.runs>0);
if(COLD&&!firstDaily)coldStart();
function frame(now){boothLayout();const dt=Math.min((now-last)/1000,.1);last=now;if(mode==='play'){clock+=dt;acc+=dt;while(acc>=DT){tick();acc-=DT;}}if(game!=='classic')springStep(dt);flash=Math.max(0,flash-dt*3.5);shake=Math.max(0,shake-dt*20);particles=particles.filter(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=190*dt;return p.life>0;});draw();requestAnimationFrame(frame);}requestAnimationFrame(frame);
// Read-only snapshots for browser assertions; no state setters or shortcuts. In the booth, `state.x`/`state.y` are
// the head's width and opening (the first face) and `state.elapsed` its play clock, as in the classic rounds.
function boothView(){if(!b)return null;const v=structuredClone(b);delete v.rungs;return {...v,x:b.faces[0].w,y:b.faces[0].o,elapsed:b.elapsed,likeness:likeness(b),target:targetNow(b,0),visible:portraitVisible(b)};}
window.faceShiftState=()=>({mode,game,state:game==='classic'?(s?structuredClone(s):null):boothView(),score:game==='classic'?total:b?.score??0,cleared,shots:game==='classic'?allShots.length:b?.shots.filter(x=>!x.missed).length??0,reach:85,center:game==='classic'?{x:cx,y:cy+75*unit}:{x:L.fx,y:L.fy},layout:{...L},pips:{...pips.ok},pipsOn,pipsDrawn,album:readJson(ALBUM_KEY),strip:strip.length,assisted,faces:b?faceSpots().map(f=>({...f})):null,dragging:!!pad.touch,effects:{flash,shake,particles:particles.length},hint:help.shown,audio:!!snd.ctx,saved:structuredClone(save),booth:structuredClone(boothSave),daily:readJson(DAILY_KEY),lang:lang(),day:today()});
// A daily link starts the daily at once only for a player who has played here. A first visit stays on the menu with the
// daily chosen, the switch beside the notice, and the Daily button as its Start (lab-7rr, as Seed Sling since PR 703).
if(firstDaily){rec.toggle($('menu').firstElementChild);$('daily').focus({preventScroll:true});}else if(query.get('daily')==='1')$('daily').click();
