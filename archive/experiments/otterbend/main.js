import '../kit/took.js';
import { screens } from '../kit/screens.js';
import { playZoom } from '../kit/zoom.js';
import { langLabel, langAsk } from '../kit/lang.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { read, readJson, writeJson } from '../kit/save.js';
import { settings } from '../kit/settings.js';
import { lab } from '../kit/lab.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { t, lang, setLang, say as l } from './text.js';
import { start, play, save, replay, forecast, parks, unlocked, won } from './sim.js';
import { river } from './scene.js';
import { soundtrack } from './sound.js';
import { bot } from './bot.js';
import { button, ledger, stats, panel } from './views.js';

const $ = id => document.getElementById(id);
const auto = new URLSearchParams(location.search).get('auto') === '1';
const KEY = 'otterbend:v1';
const blank = () => ({ slots: {}, completed: 0, earned: 0, sound: 'on', light: 'sun', best: {} });
const store = auto || read(KEY)===null ? blank() : readJson(KEY);
const record = obj => obj && typeof obj==='object' && !Array.isArray(obj);
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
let damaged = !record(store?.slots) || !record(store.best) || ![0,1,2,3].includes(store.completed) ||
  ![0,1,2].includes(store.earned) || !Object.values(store.best).every(Number.isSafeInteger);
const book = damaged ? blank() : store;
let failed = false;
function persist() {
  if (!auto && !damaged) failed = !writeJson(KEY,book);
}
const show = screens(['menu','office','play','records','end']);
let screen = 'menu', back = 'menu', s = null, map = false, running = false;
const rec = lab('otterbend', { lang, notice:'a', version:'1' });
const prefs = settings('otterbend', {
  light: { values:['sun','dusk'], def:'sun' }, sound: { values:['on','off'], def:'on' },
}, { rec });
const { audio, music, cue } = soundtrack(rec,lang,()=>book.sound==='on'&&!auto,()=>screen==='play');
playZoom({ surface:null });
langAsk($('lang'), { lang });
show('menu');
rec.notice($('notice'));
rec.toggle($('toggle'));
hubLink($('links'), { lang });
hubLink($('return'), { lang });

const view = $('river').getContext('webgl2', { antialias:true }) ? river($('river')) : null;
if (!view) $('river').parentElement.classList.add('plain');
const preview = start();
const slot = state => state.mode==='campaign'?'park'+state.park:state.mode==='daily'?state.date:'sandbox';
const week = n => l('Week ','Hafta ')+n;
const latest = () => 'park'+Math.min(2,book.completed);
const wide = (id,title,detail='',style='') => button(id,title,detail,'wide '+style);

function menu() {
  const day=utcDay(), current=latest();
  const earlier=Object.keys(book.slots).filter(id=>dayPattern.test(id)&&id!==day).sort().reverse();
  const resume = id => book.slots[id];
  const label = id => resume(id)?l('Resume','Devam et'):l('Play','Oyna');
  $('modes').innerHTML=wide(current,label(current)+'  →',t(parks[+current.at(-1)])+' · '+l('14 weekends','14 hafta sonu'),'primary')+
    '<div class="grid">'+button('daily',t('daily'),t.day(day)+' UTC'+(resume(day)?' · '+label(day):'')+
      (book.best[day]?l(' · best ',' · rekor ')+book.best[day]:''),'soft')+
    button('sandbox',t('sandbox'),resume('sandbox')?label('sandbox'):l('Free building','Ücretsiz inşaat'),'soft')+'</div>'+
    (earlier.length?'<details><summary>'+l('Unfinished dailies','Yarım kalan oyunlar')+'</summary>'+
      earlier.map(date=>wide(date,t.day(date)+' UTC')).join('')+'</details>':'')+
    (book.last?wide('last',l('Last season’s album & accounts','Son sezonun albümü ve hesapları')):'')+
    '<details><summary>'+t('campaign')+' · '+book.completed+'/3</summary>'+
    parks.map((id,i)=>button('park'+i,t(id)+(i<book.completed?' ✓':''),t(id+'Note'),'wide',i>book.completed)).join('')+
    '</details>';
}
function draw() {
  const state=s||preview, f=forecast(state);
  const playing=screen==='play', home=screen==='menu';
  document.body.dataset.screen=screen;
  document.body.dataset.phase=s?.phase||'';
  show(screen);
  $('place').textContent=home?l('Riverside zoo','Nehir kıyısında hayvanat bahçesi'):
    s?t(parks[s.park])+' · '+week(s.week)+(s.mode==='sandbox'?'':'/'+s.weeks):'Otterbend';
  $('nav').textContent=home||playing?l('Menu','Menü'):screen==='end'?l('Parks','Parklar'):l('‹ Back','‹ Geri');
  $('title').hidden=!home;
  $('title').querySelector('span').textContent=l('Four residents • Three parks','Dört sakin • Üç park');
  $('weather').textContent=playing?t(f.weather)+(f.festival?l(' · Festival',' · Şenlik'):''):'';
  $('angle').hidden=!view||!playing||!s.focus||s.phase==='found';
  $('angle').textContent=map?l('Resident','Yakından'):l('Park view','Tüm park');
  $('warning').textContent=damaged ? l('Save unreadable. Playing in memory only.','Kayıt okunamıyor. Oyun yalnızca bellekte.') :
    failed ? l('Storage unavailable. Keep this tab open.','Kayıt yapılamıyor. Sekmeyi açık tut.') :
    !view?l('3D unavailable. The park still runs.','3B kullanılamıyor. Oyun devam ediyor.'):'';
  langLabel($('lang'),lang());
  music.draw();
  if(home) menu();
  if(playing) {
    $('stats').innerHTML=stats(s);
    $('decision').innerHTML=panel(s);
  }
  if(screen==='office') {
    $('desk').innerHTML=wide('close',s?l('Resume','Devam et'):l('Back','Geri'),'','primary')+
      (s?wide('ledger',l('Album & accounts','Albüm ve hesaplar'))+
        wide('home',l('Save and leave','Kaydet ve çık'))+
        '<details><summary>'+l('Restart this park','Parkı yeniden başlat')+'</summary>'+
        wide('restart',l('Replace this run','Bu oyunu sil ve başla'))+'</details>':'')+
      wide('light',book.light==='sun'?l('Light · Day','Işık · Gündüz'):l('Light · Sunset','Işık · Gün batımı'),
        l('Change lighting','Işığı değiştir'));
    $('sound').textContent=book.sound==='on'?l('Sound on','Ses açık'):l('Sound off','Ses kapalı');
    $('sound').setAttribute('aria-pressed',book.sound==='on');
  }
  if(screen==='records') $('records').innerHTML=ledger(s);
  if(screen==='end') $('end').innerHTML=panel(s);
  view?.(state,home?'otter':map?null:state.focus,book.light==='dusk');
}

function open(name) {
  screen=name;
  if (screen==='office'||screen==='records') audio.hold();
  else audio.release();
  draw();
  window.scrollTo(0,0);
  if(name==='play') $('decision').focus({preventScroll:true});
}
function begin(id, fresh=false) {
  if (id==='daily') id=utcDay();
  const options=id.startsWith('park')?{park:+id.at(-1),earned:book.earned}:
    id==='sandbox'?{mode:'sandbox'}:{mode:'daily',date:id};
  const data=book.slots[id];
  const resume=!fresh && data;
  try {
    s=resume?replay(data):start(options);
    if(slot(s)!==id||s.phase==='end') throw Error('Mismatched save');
  }
  catch { damaged=true; s=start({...options,earned:0}); }
  map=false;
  running=true;
  if(!auto) rec.start({ ...prefs.snapshot(), ...music.snapshot(), light:book.light,sound:book.sound,
    mode:s.mode,park:s.park,date:s.date,earned:s.earned,week:s.week,lang:lang(),resume:!!resume });
  audio.unlock();
  open('play');
  cue(s);
}
function stop(outcome) {
  if(running&&!auto) rec.end(outcome,{week:s.week,visitors:s.visitors,cash:s.cash,album:s.album.length});
  running=false;
}
function act(move) {
  const before=s.phase;
  s=play(s,move);
  const answer=before==='tickets'?s.guest:['plan','found'].includes(before)?s.keeper:null;
  if(!auto) rec.event('move',{week:s.week,phase:before,move,...(answer||{})});
  if(s.mode==='campaign') book.earned=Math.max(book.earned,unlocked(s));
  const done=s.phase==='end';
  if(done) {
    delete book.slots[slot(s)];
    book.last=save(s);
    if(s.mode==='campaign'&&won(s)) book.completed=Math.max(book.completed,s.park+1);
    if(s.mode==='daily') book.best[s.date]=Math.max(s.visitors,book.best[s.date]||0);
    stop(s.mode==='sandbox'?'finished':won(s)?'won':'lost');
  } else book.slots[slot(s)]=save(s);
  persist();
  map=['invest','plan','grant'].includes(s.phase);
  open(done?'end':'play');
  cue(s);
}
function office() {
  if(!['menu','play'].includes(screen)) return;
  back=screen;
  open('office');
}
function navigate(id) {
  if(id.startsWith('do:')) return act(id.slice(3));
  if(id==='home') { stop('left'); s=null; open('menu'); }
  else if(id==='last') {
    try {
      const prior=replay(book.last);
      if(prior.phase!=='end') throw Error('Unfinished save');
      s=prior;
      back='end';
      open('records');
    } catch { damaged=true; draw(); }
  }
  else if(id==='ledger') { back=s.phase==='end'?'end':'play';open('records'); }
  else if(id==='close') open(back);
  else if(id==='retry') begin(slot(s));
  else if(id==='restart') {
    stop('restart');
    delete book.slots[slot(s)];
    persist();
    begin(slot(s),true);
  } else if(id==='sound'||id==='light') {
    const from=book[id];
    book[id]=id==='sound'?(from==='on'?'off':'on'):(from==='sun'?'dusk':'sun');
    prefs.track(id,book[id],from);
    persist();
    draw();
  } else begin(id);
}
$('lang').onclick=()=>{setLang(lang()==='tr'?'en':'tr');draw();rec.retext();};
$('nav').onclick=()=>screen==='end'?navigate('home'):['records','office'].includes(screen)?navigate('close'):office();
$('stats').onclick=()=>navigate('ledger');
$('angle').onclick=()=>{map=!map;draw();};
$('sound').onclick=()=>navigate('sound');
$('book').addEventListener('click',e=>{
  const el=e.target.closest('[data-id]');
  if(el&&!el.disabled) navigate(el.dataset.id);
});
onLeave(()=>{if(screen==='play'&&!auto) office();});
addEventListener('keydown',e=>{
  if(!onControl(e)&&isPauseKey(e)&&!document.querySelector('dialog[open]')) $('nav').click();
});
addEventListener('pageshow',()=>{ if(screen==='menu') menu(); });
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&screen==='menu') menu();});
draw();
if(auto) {
  const step=()=>{
    if(screen==='end') {
      document.body.dataset.auto=won(s)?'won':'lost';
      return;
    }
    if(screen==='menu'||screen==='play') {
      const id=screen==='menu'?'park0':'do:'+bot(s);
      const target=document.querySelector(`section.on [data-id="${id}"]`);
      if(!target || target.disabled) throw Error('Script could not find '+id);
      target.click();
    }
    setTimeout(step,s?.phase==='counter'?1500:440);
  };
  setTimeout(step,500);
}
