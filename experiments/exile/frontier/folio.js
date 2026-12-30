import { learningRules } from './rules.js';
import { button as btn, icon, symbol, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { activeSite, routeGoal } from './wayfinding.js';
import { atSea } from './tidewater.js';
import { hallAt, siteAt } from './valley.js';
import { canSpare } from './economy.js';
import { workSites, buildQuote, spendable, level, xpAt, MAX_LEVEL } from './progress.js';
import { busy, clockText, difficulty, HZ, passenger, players } from './mechanics.js';
import { screenButton } from './screen.js';
import { missionPin } from './story/lead.js';
import { outlook } from './valley-news.js';
import { dawnLetter } from './dawn-letter.js';
import { valleyStamp } from './panorama.js';

const settingSections={picture:'Picture',controls:'Controls',access:'Access',sound:'Sound'};
export function settingNav(page){
  const active=page.optionGroup||'picture';
  return '<nav class="subTabs optionNav" aria-label="Options">'+
    Object.entries(settingSections).map(([value,name])=>btn('optionGroup',name,{value,active:value===active})).join('')+'</nav>';
}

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
export const sectionLink=(value,name,mark='book',note='')=>btn('readSection',
  icon(mark,19)+'<span>'+esc(name)+(note?'<small>'+esc(note)+'</small>':'')+'</span>'+icon('next',15),
  {value,css:'readLink'});
export const nav=(id,label,css='',ico=true)=>btn('panel',esc(label||pages[id][1]),{value:id,css,icon:ico?pages[id][0]:''});
const pointsHint=n=>n+' skill point'+(n===1?'':'s')+' to spend';
const capital=s=>s[0].toUpperCase()+s.slice(1);

const whole=v=>Math.max(0,Math.ceil(v??100));
export function vitals(p){
  const reading=(field,name,mark)=>'<span title="'+name+'">'+icon(mark,16)+
    '<span class="needName">'+name+'</span><b data-vital="'+field+'">'+whole(p[field])+'</b></span>';
  return '<div class="vitalSigns">'+reading('health','Health','health')+
    reading('hunger','Food','grain')+reading('warmth','Warmth','fire')+'</div>';
}

export function syncStatus(w,p,host){
  const clock=host.querySelector('time[data-clock]');
  if(clock){
    const now=clockText(w);
    if(clock.textContent!==now)clock.textContent=now;
  }
  for(const node of host.querySelectorAll?.('[data-vital]')||[]){
    const n=String(whole(p[node.dataset.vital]));
    if(node.textContent!==n)node.textContent=n;
  }
}

function identity({p,w,room,practice,panel}){
  const previous=!practice&&panel?.previous?.at(-1)?.page;
  const back=previous?btn('backPanel','<span>Back</span>',{icon:'back',
    title:'Back to '+(previous==='pause'?'Today':pages[previous][1]),css:'returnLink'}):'';
  const current=level(p),next=xpAt(current+1,p),start=xpAt(current,p);
  const xp=current===MAX_LEVEL?'Max level · '+p.xp+' XP':
    p.xp+' / '+next+' XP<progress max="'+(next-start)+'" value="'+(p.xp-start)+'"></progress>';
  return '<header class="folioStatus" data-plain>'+
    (back||'<img src="./frontier/mark.svg" alt="">')+
    '<div class="myLevel"><strong>'+esc(p.title)+'</strong> <span>'+(practice?'Practice':'Level '+current)+'</span></div>'+
    '<div class="myXp">'+xp+'</div>'+(practice?'':vitals(p))+
    '<div class="mode">'+(room?'<b class="liveDot"></b> Multiplayer · '+players(w).length+'/6':'Paused')+'</div>'+
    '<strong class="myPurse">'+itemIcon('coin')+p.bag.coin+' <span>crown'+(p.bag.coin===1?'':'s')+'</span></strong>'+
    symbol('close','x','Close')+'</header>';
}
// A paused solo world cannot finish a job on its own. Offer to see
// the last stroke through before choosing another command.
export function finishingWork({w,p,practice,room}){
  return !practice&&!room&&p.health>0&&['work','feed','gather','kneel'].includes(p.motion)&&(!p.work||!!p.work.build||learningRules(w))&&busy(w,p);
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
  const tabs=page==='options'?settingNav(app.panel):page==='pause'&&app.panel.files?'<div class="subTitle">'+
    btn('files','Back',{icon:'back',value:'back'})+esc(tripTitle(app))+'</div>':sub?'<nav class="subTabs" aria-label="'+group[0]+'">'+sub.map(id=>{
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
    (page==='pause'&&!app.practice?sessionActions(app):'')+(page==='pause'&&!trip?'':here)+'</div>';
}

const featured=(page,ico,label,title,detail,action='panel')=>btn(action,
  '<span class="featureMark">'+icon(ico,24)+'</span><span><small>'+esc(label)+'</small><b>'+esc(title)+'</b>'+
  (detail?'<span>'+esc(detail)+'</span>':'')+'</span>'+icon('next',17),{value:page,css:'feature'});

function tripTitle(app){
  return app.room?'World details':app.solo?'Household files':'Save files & account';
}

function sessionActions(app){
  const warning=app.solo?.problem;
  const back=app.room?'Leave party':warning?'Quit…':'Save & quit';
  const clock=app.room&&!app.panel.files?'<span class="liveClock"><b class="liveDot"></b> <time aria-label="Party time" data-party-clock>'+clockText(app.w)+'</time></span>':'';
  return '<div class="todayTools">'+screenButton(app.touch)+clock+
    btn('exit',back,{icon:'leave'})+(resumeTrip(app)?'':btn('close','Resume',{icon:'go',css:'mainBtn'}))+'</div>';
}

function documents(app){
  const {w,room,solo}=app;
  const warning=solo?.problem;
  return '<section class="gameFile" aria-label="'+tripTitle(app)+'"><h3>'+esc(difficulty(w).name)+'</h3>'+
    '<p>Valley seed '+w.seed+' · 4 days per season · Dawn at 08:00</p>'+
    (warning?'<p role="alert" class="saveFault">'+esc(warning)+'</p>':
      room?'<p>The server keeps this private party for 30 days. Return on this browser.</p>':
      '<p>This household saves on this device. Export a copy to keep a separate backup.</p>')+
    (!room?'<div class="line">'+(solo?.temporary?'':btn('save','Save now',{icon:'save'}))+btn('export','Export file',{icon:'book'})+
      (!solo&&!globalThis.window?.PORTAL?'<a href="/you/" target="_blank" rel="noopener">Account saves ↗</a>':'')+'</div>':'')+'</section>';
}

function vista(w,p,room){
  const year=1+Math.floor((w.day-1)/16);
  const live=room?'<b class="liveDot"></b> Multiplayer · Time is running':'Paused';
  return '<div class="vista">'+valleyStamp(w)+'<div><small>'+esc(capital(w.season))+' · Year '+year+'</small>'+
    '<h3 data-location>'+esc(activeSite(w,p))+'</h3><p>Day '+w.day+'<span class="vistaTime"> · <time data-clock>'+clockText(w)+'</time></span> · '+esc(capital(w.weather))+'</p>'+
    '<p class="vistaMode">'+live+'</p></div></div>';
}

function roadCard(app,goal){
  const {p,w}=app;
  if(!goal)return '';
  const to=goal.trade&&goal.here?'market':goal.companion?'party':goal.route&&!goal.npc||goal.sea||goal.indoor?'map':
    goal.trial?'trials':goal.carrier?'workshops':goal.tech?'tech':'journal';
  return featured(to,'star',goal.id==='plank'?goal.campaign:!p.stats.charters&&!w.built.bridge&&w.day<=3?
    'Rebuild the bridge and decide who rules':'Following',goal.title,goal.text);
}

function combatTips({touch,fightTips}){
  if(!fightTips?.active)return '';
  const face=touch?'Tap Foe':'Press Tab';
  const guard=touch?'Guard':'K',strike=touch?'Strike':'J to strike';
  const back=touch?'pull the stick back':'hold S';
  return '<div class="fightTips"><b>Turn</b> Stop moving. '+face+' to face a visible foe or a recent attacker.'+
    '<br><b>Fight</b> Hold '+guard+' to block. Once the attack ends, release it and hold '+strike+' up close.'+
    '<br><b>Retreat</b> '+face+' again to release the foe, then '+back+'.</div>';
}

// Keep the current route and the warning. Skills still have a badge.
function projectCard({w,p,practice}){
  if(practice||w.trial||passenger(p)||p.health<=0)return '';
  const here=siteAt(p),sites=workSites(w).filter(q=>q.site===here);
  if(!sites.length)return '';
  const ready=q=>buildQuote(w,p,q.id).jobs.some(j=>!j.paid&&!j.worker&&canSpare(p,j.material,j.amount));
  const q=sites.find(q=>q.id===p.work?.build)||sites.find(ready)||sites[0];
  return featured(q.id,'hammer','Town · '+q.progress,q.title,'','siteWork');
}

export function today(app){
  const {w,p,room}=app;
  if(app.panel?.files)return documents(app);
  const n=spendable(p);
  const goal=routeGoal(app);
  const first=p.story.opening&&outlook(w,p).find(q=>goal?.id!=='plank'||q.target?.id!==missionPin(p,goal));
  // Only an ordinary wagon (33) or the fallback trade tip (10) can wait.
  // A consignment, local supply change or warning keeps its place.
  const opened=app.openedLetter?.day===w.day&&app.openedLetter.seat===p.id;
  const note=first&&first.weight<=33&&!opened&&dawnLetter(w,p);
  const file=btn('files',room?'World':'Saves',{icon:'save',title:tripTitle(app),value:'open',css:'fileLink'});
  const project=projectCard(app);
  // On short screens give an ordinary prompt less space. Keep selected
  // routes, promises, blocked roads and waiting instructions intact.
  const brief=project&&!app.pin&&goal&&!goal.due&&!goal.stop&&!goal.waiting&&!p.pact&&!p.trek;
  const layout=(project?' hasSite':'')+(brief?' workSummary':'')+
    (project&&goal&&first&&!app.fightTips?.active?' threeTasks':'');
  return '<div class="dayDesk'+layout+'">'+vista(w,p,room)+
    '<div class="todayList">'+combatTips(app)+roadCard(app,goal)+
    (project||(n?featured('skills','branch','Skills',pointsHint(n),''):''))+
    (note?featured('history','letter','Letter from '+note.name,note.subject,''):
      first?featured('outlook','clock',first.when,first.title,''):'')+'</div>'+
    '<div class="nearby">'+(p.aboard?nav('crew','Sailing'):nav('camp','Town'))+
    nav('album','Photos')+nav('options')+file+(room?nav('help'):'')+'</div></div>';
}
