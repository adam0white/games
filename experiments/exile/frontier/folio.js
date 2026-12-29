import { button as btn, icon, symbol, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { activeSite, currentGoal } from './wayfinding.js';
import { atSea } from './tidewater.js';
import { hallAt } from './valley.js';
import { spendable, level, xpAt, MAX_LEVEL } from './progress.js';
import { busy, clockText, difficulty, HZ, passenger, players } from './mechanics.js';
import { screenButton } from './screen.js';
import { outlook } from './valley-news.js';
import { dawnLetter } from './dawn-letter.js';
import { valleyStamp } from './panorama.js';

export const pages={
  ferry:['sail','Free ferry'],album:['camera','Field album'],mill:['grain','Mill sluice'],prices:['compass','Trade routes'],
  workshops:['craft','Workshops'],crew:['sail','Sailing orders'],quay:['anchor','Boats and freight'],
  pause:['home','Overview'],map:['map','Map'],journal:['book','Quests'],outlook:['clock','News'],family:['party','Household'],history:['clock','History'],
  pack:['pack','Supplies'],gear:['shield','Equipment'],craft:['craft','Craft'],skills:['branch','Skills'],tech:['star','Inventions'],
  camp:['fire','Settlement'],trials:['flag','Challenges'],market:['basket','Market'],offers:['coin','Player trade'],
  party:['party','Party'],options:['settings','Options'],help:['help','Field guide'],talk:['talk','Conversation'],
};
const sections=[
  ['Today','pause','family','party'],
  ['Journal','journal','outlook','history'],
  ['Pack','pack','gear','craft'],
  ['Skills','skills','tech','workshops'],
  ['Trade','market','prices','offers'],
  ['Map','map','camp','trials'],
];
const game=['Game','options','help'];
// Use the Party tab's space to keep the solo guide above the fold.
const soloSections=[['Today','pause','family','help'],...sections.slice(1)];
export const nav=(id,label,css='',ico=true)=>btn('panel',esc(label||pages[id][1]),{value:id,css,icon:ico?pages[id][0]:''});
const pointsHint=n=>n+' skill point'+(n===1?'':'s')+' to spend';
const capital=s=>s[0].toUpperCase()+s.slice(1);

function identity({p,w,room,practice}){
  const current=level(p),next=xpAt(current+1,p),start=xpAt(current,p);
  const xp=current===MAX_LEVEL?'Max level · '+p.xp+' XP':
    p.xp+' / '+next+' XP<progress max="'+(next-start)+'" value="'+(p.xp-start)+'"></progress>';
  return '<header class="folioStatus" data-plain>'+
    '<img src="./frontier/mark.svg" alt="">'+
    '<div class="myLevel"><strong>'+esc(p.title)+'</strong> <span>'+(practice?'Practice':'Level '+current)+'</span></div>'+
    '<div class="myXp">'+xp+'</div>'+
    '<div class="mode">'+(room?'<b class="liveDot"></b> Multiplayer · '+players(w).length+'/6':'Paused')+'</div>'+
    '<strong class="myPurse">'+itemIcon('coin')+p.bag.coin+' <span>crown'+(p.bag.coin===1?'':'s')+'</span></strong>'+
    symbol('close','x','Close')+'</header>';
}
// A paused solo world cannot finish a job on its own. Offer to see
// the last stroke through before choosing another command.
export function finishingWork({w,p,practice,room}){
  return !practice&&!room&&p.health>0&&['work','feed','gather','kneel'].includes(p.motion)&&(!p.work||!!p.work.build)&&busy(w,p);
}
function resumeTrip({w,p,room}){
  return !room&&passenger(p)?'Resume '+p.motion+' · '+Math.ceil((p.until-w.tick)/HZ)+'s':'';
}
export function frame(app,title,body){
  const page=app.panel.page,n=spendable(app.p);
  const visible=app.practice?.sections||(app.room?sections:soloSections);
  const group=visible.find(g=>g.includes(page))||(game.includes(page)?game:null);
  const navs=visible.map(list=>{
    const [label,link]=list;
    const earned=link==='skills'&&n;
    return btn('panel','<span>'+label+'</span>'+(earned?'<b class="pointBadge">'+n+'</b>':''),
      {value:link,icon:pages[link][0],active:group===list,title:earned?'Skills · '+pointsHint(n):''});
  }).join('');
  const valley=group?.[0]==='Map'&&!hallAt(app.p.x)&&!atSea(app.p.x);
  const sub=valley?(app.practice?['places','trade']:['places','trade','camp','trials']):group?.slice(1).filter(id=>app.room||id!=='offers');
  const mapNames={places:'Places',trade:'Trade map',camp:'Town',trials:'Trials'};
  const tabs=sub?'<nav class="subTabs" aria-label="'+group[0]+'">'+sub.map(id=>{
    if(valley&&(id==='trade'||id==='places'))return btn('mapLayer',mapNames[id],{
      value:id,active:page==='map'&&id===(app.panel.layer||'places'),
    });
    const mail=id==='history'&&dawnLetter(app.w,app.p);
    if(mail)return btn('panel','History',{value:id,active:page===id,icon:'letter',size:16,css:'hasLetter',
      title:'History · Letter from '+mail.name});
    const shared=id==='offers'||id==='party';
    return btn('panel',esc(valley?mapNames[id]:pages[id][1]),{
      value:id,active:page===id,icon:shared?'party':null,title:shared?'Multiplayer · '+pages[id][1]:'',
    });
  }).join('')+'</nav>':'<div class="subTitle">'+symbol('panel','back','All pages','pause')+esc(title)+'</div>';
  const live=app.room?'<span class="clockLive">Multiplayer · Time is running</span>':'';
  const at=activeSite(app.w,app.p);
  const trip=resumeTrip(app);
  const time=trip?btn('close',trip,{css:'mainBtn'}):
    finishingWork(app)?btn('finishWork',(app.p.motion==='feed'?'Finish feeding':'Finish work')+' · '+((app.p.until-app.w.tick)/HZ).toFixed(1)+' s',{css:'mainBtn'}):
    '<span>Day '+app.w.day+' · <time data-clock>'+clockText(app.w)+'</time></span>'+live;
  const here='<footer class="where">'+icon('marker',17)+'<span data-location>'+esc(at)+'</span>'+time+'</footer>';
  return identity(app)+'<nav class="folioNav" aria-label="Game">'+navs+'</nav><div class="folioBody">'+
    '<h2 id="'+(app.practice?'rideBookHeading':'heading')+'" tabindex="-1" class="a11y">'+esc(title)+'</h2>'+tabs+'<div class="scroll">'+body+'</div>'+
    (page==='pause'&&!trip?'':here)+'</div>';
}

const featured=(page,ico,label,title,detail)=>btn('panel',
  '<span class="featureMark">'+icon(ico,24)+'</span><span><small>'+esc(label)+'</small><b>'+esc(title)+'</b>'+
  (detail?'<span>'+esc(detail)+'</span>':'')+'</span>'+icon('next',17),{value:page,css:'feature'});

export function today(app){
  const {w,p,room}=app;
  const here=activeSite(w,p),first=outlook(w,p)[0];
  const year=1+Math.floor((w.day-1)/16);
  const goal=currentGoal(w,p,app.pin,app.roomMark,app.seenPrices);
  const n=spendable(p);
  const current=goal?featured(goal.trade&&goal.here?'market':goal.companion?'party':goal.route&&!goal.npc||goal.sea||goal.indoor?'map':goal.trial?'trials':goal.carrier?'workshops':goal.tech?'tech':'journal',
    'star',!p.stats.charters&&!w.built.bridge&&w.day<=3?'Rebuild the bridge and decide who rules':'Following',goal.title,goal.text):'';
  const spot=p.aboard?nav('crew'):nav('camp');
  const warning=app.solo?.problem;
  const back=room?'Leave party':warning?'Quit…':'Save & quit';
  return '<div class="vista">'+valleyStamp(w)+'<div><small>'+esc(capital(w.season))+' · Year '+year+'</small>'+
    '<h3 data-location>'+esc(here)+'</h3><p>Day '+w.day+' · <time data-clock>'+clockText(w)+'</time> · '+esc(capital(w.weather))+'</p></div></div>'+
    (room?'<div class="tipLive">Multiplayer · The valley keeps moving while you read.</div>':'')+
    '<div class="todayList">'+current+
    (n?featured('skills','branch','Skills',pointsHint(n),''):'')+
    (p.story.opening?featured('outlook','clock','News · '+first.when,first.title,''):'')+'</div>'+
    '<div class="nearby">'+spot+nav('album','Photos')+nav(room?'help':'options')+'</div>'+
    '<div class="todayTools">'+screenButton(app.touch)+(room?nav('options'):'')+
    btn('exit',back,{icon:'leave'})+(resumeTrip(app)?'':btn('close','Resume',{icon:'go',css:'mainBtn'}))+'</div>'+
    '<details class="gameFile"'+(warning?' open':'')+'><summary>'+esc(difficulty(w).name)+(room?' · World details':app.solo?' · Household files':' · Save files & account')+'</summary>'+
    '<p>Day starts at 08:00 · 4 days per season</p><p>Valley seed '+w.seed+'. '+(warning?esc(warning):room?'The server keeps this private party for 30 days. Return on this browser.':
      'This household saves on this device. Export a copy to keep a separate backup.')+'</p>'+
    (!room?'<div class="line">'+btn('save','Save now',{icon:'save'})+btn('export','Export file',{icon:'book'})+
      (!app.solo&&!globalThis.window?.PORTAL?'<a href="/you/" target="_blank" rel="noopener">Account saves ↗</a>':'')+'</div>':'')+'</details>';
}
