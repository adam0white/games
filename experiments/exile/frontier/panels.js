import { button as btn, icon, symbol, esc, key } from './icons.js';
import { SITES_LIST, PLACES, siteAt, nearestSite, distance, bearing } from './valley.js';
import { activeSite, currentGoal, missionPin } from './wayfinding.js';
import { surveyGoal, weatherFor } from './survey.js';
import { TRIALS, trialQuote, trialGoal } from './challenges.js';
import { conversation, entries as missions, speaker } from './story/treaty.js';
import { openWork, contractGoal } from './contracts.js';
import { fieldAvailable, bellCost, census } from './sounder.js';
import { CAMPAIGNS, cast, family, timeline, benefits } from './story/index.js';
import { TRADE_SITES, commission, quote, response, caravanAt, deliveryStock, lotQuote, LOAD_LIMIT } from './economy.js';
import { ORBS, orbFor, sales, socketCost } from './orbs.js';
import { packSize, available, GOODS, goods, level, xpAt, equip, skill, hand, itemSpec, originOf, funds, formatGoods, RECIPES, TECH,
  SKILLS, PATHS, WORKS, buildQuote, recipeQuote, skillTreeText, knows } from './progress.js';
import { context, farmState, repairCost, travelCost, nearby } from './life.js';
import { difficulty, peaceful, players, clockText } from './mechanics.js';
import { preferences, fieldGuide } from './front.js';
import { displayCode } from './room.js';
import { GUILDS } from './guilds.js';
import { schedule, marker as tradePin } from './wayfarers.js';
import { appeal } from './errands.js';
import { restStatus, sheltered } from './simulation.js';
import { atSea, seaAt, ISLANDS } from './tidewater.js';
import { courseFor, dockAt, withinLine, meetingAt, aboard, joinable, windAt } from './navigation.js';
import { seaChart } from './sea-chart.js';
import { seaVisit, seaGoal } from './story/straits.js';
import { portLedger } from './coast.js';
import { angle } from './sailing-guide.js';
import { hallAt } from './valley.js';
import { hallChart } from './hall-chart.js';
import { HALLS, peal, markName } from './vaults.js';
import { priceBook, merchantRoutes } from './price-book.js';
import { sluicePage } from './sluice.js';
import { tree, switchView } from './learning-view.js';
import { itinerary } from './roadbook.js';
import { atlas, direction } from './chart.js';
import { photographic, renderField, clearFilm } from './album.js';
import { miniature, paintPeople } from './miniatures.js';

const pages={
  album:['camera','Field album'],mill:['grain','Mill sluice'],prices:['book','Price book'],
  workshops:['craft','Travelling workshops'],crew:['sail','Sailing orders'],quay:['anchor','Boats and freight'],
  pause:['menu','On the road'],map:['map','Alder Valley'],journal:['book','Journal'],family:['health','Household'],history:['clock','Chronicle'],
  pack:['pack','Your pack'],craft:['craft','Craft'],skills:['branch','Skills'],tech:['star','Inventions'],
  camp:['home','Settlement'],trials:['flag','Challenges'],market:['basket','Market'],offers:['coin','Exchange'],
  party:['party','Companions'],options:['settings','Options'],help:['help','Field guide'],talk:['talk','Conversation'],
};
const navs=[['journal','family','history'],['pack','craft','skills','tech'],['camp','trials','market','offers']];
const nav=(id,label,css='',ico=true)=>btn('panel',esc(label||pages[id][1]),{value:id,css,icon:ico?pages[id][0]:''});
const jump=(site,label)=>btn('place',esc(label||PLACES[site].name),{icon:'marker',value:site});
const act=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const heading=text=>'<h3>'+esc(text)+'</h3>';
const row=(title,desc,tools='',css='')=>'<div class="row '+css+'"><div><b>'+esc(title)+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</div><div class="line">'+tools+'</div></div>';
const tokens=(bag,cost)=>'<div class="tokens">'+Object.entries(cost||{}).map(([k,n])=>'<span class="'+((bag[k]||0)<n?'short':'')+'">'+n+' '+esc(GOODS[k]?.name||k)+'</span>').join('')+'</div>';
function top(app){
  const {w,p}=app;
  return '<div class="ribbon"><span>'+esc(p.title)+' · '+skillTreeText(p)+'</span><span>'+icon('coin',16)+' '+p.bag.coin+'</span></div>';
}
function pausePage(app){
  const {w,p,room}=app;
  const here=activeSite(w,p);
  return '<p class="lead">'+esc(p.title)+' · '+esc(here)+'</p>'+
    (p.aboard?nav('crew'):atSea(p.x)&&dockAt(p)?nav('quay'):'')+
    hint(difficulty(w).name+' · Day '+w.day+' · '+w.season+' · '+clockText(w)+' · Seed '+w.seed)+
    '<div class="menuGrid">'+['journal','map','pack','craft','skills','tech','camp','market','trials','party','help','options'].map(n=>nav(n)).join('')+'</div>'+
    (room?hint('Your friends keep playing. Hold the pause button only when you’re safe.'):
      hint('Time is paused. Your household saves on this device.'))+
    '<div class="line">'+btn('close','Resume',{icon:'go',css:'mainBtn'})+nav('album')+
    (!room?btn('save','Save',{icon:'save'})+btn('export','Export',{icon:'book'}):'')+
    btn('exit',room?'Leave party':'Save and return',{icon:'leave'})+'</div>';
}
function insideChart(app,site){
  const {w,p,roomMark}=app,goal=currentGoal(w,p,null,roomMark);
  const h=w.halls[site],story=HALLS[site];
  const mark=(id)=>btn('roomMark',markName(id),{value:id,active:id===roomMark});
  const stages=h?peal(w.seed,site):[];
  const details=h?
    hint(h.rescued?story.person+' · “'+story.words+'”':'Find '+story.person+' in the refuge. Bring bread or salve, or help them walk out.')+
    heading('The bell order')+
    hint(stages.map(id=>markName(id)+(h.lit.includes(id)?' ✓':'')).join(' → ')+'. A false note resets the sequence.')+
    '<div class="line">'+[...stages,'worker','relic'].map(mark).join('')+'</div>'+
    (p.artifacts.includes(site)?hint(story.token+' · '+story.ending):hint('The brass clock holds the record. Sound each bell in turn to open it.'))
    :hint('Visit your household chest, cook by the fire or rest in your own bed.')+
    '<div class="line">'+['rest','storage','craft'].map(mark).join('')+'</div>';
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Floor plan. Tap a mark to follow the route."></canvas></div><div>'+
    '<p class="lead">'+esc(story.subtitle)+'</p>'+hint(goal.text+' · '+Math.round(goal.meters??distance(goal.point,p))+' m')+
    '<div class="line">'+btn('roomMark','Path outside',{value:'exit',icon:'leave',css:'mainBtn'})+
    (roomMark?btn('roomMark','Follow story',{value:''}):'')+'</div>'+details+
    hint('Select a mark to follow it. The red line shows a route. Blue arrow · You. Red arrows · Friends.')+'</div></div>';
}
function crossingPage(app){
  const {w,p,panel}=app,to=ISLANDS[panel.selected]||courseFor(w,p),from=dockAt(p);
  const here=!p.aboard&&seaAt(p.x,p.z);
  const goal=seaGoal(w,p),weather=windAt(w,p);
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Chart of the Straits. Select a quay or choose an island from the list."></canvas></div><div>'+
    '<select aria-label="Choose an island" id="destination">'+Object.values(ISLANDS).map(i=>
      '<option '+(to===i?'selected':'')+' value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select>'+
    '<div><div class="kicker">'+(w.signals.includes(to.id)?'Signal lit':'Signal dark')+' · '+(p.coasts.includes(to.id)?'Visited':'Uncharted')+'</div>'+
    '<h3>'+esc(to.name)+'</h3>'+hint(to.description)+'</div>'+
    (here===to?hint('You are here. Follow the pale trail between the pier and the station.'):
      '<div class="line"><b>Direct bearing · '+angle(bearing(p.aboard?p:here?.launch||p,to.launch))+'</b>'+
      act({kind:'course',id:to.id},'Set course',{icon:'compass',css:'mainBtn'})+'</div>')+
    hint('Wind toward '+angle(weather.yaw)+' · '+weather.wind.toFixed(1)+' m/s. The chart gives sailing distance. Pale water marks shoals.')+
    '<div class="line">'+(p.aboard?nav('crew','Sailing orders'):from?nav('quay','Boats and freight'):'')+nav('journal')+'</div>'+
    '<div><b>'+esc(goal.title)+'</b>'+hint(goal.text)+'</div>'+
    hint('For the valley, catch the packet at South Roads. It sails at all hours.')+'</div></div>';
}
function seaEntry(w,p){
  const goal=seaGoal(w,p);
  return '<article class="entry '+(goal.done?'settled':'')+'"><div class="kicker">'+icon('sail',16)+' The Straits · '+
    p.coasts.length+'/5 islands · '+w.signals.length+' signals</div><h3>'+esc(goal.title)+'</h3><p>'+esc(goal.text)+'</p>'+
    (p.cargo?hint('A sealed crate for '+ISLANDS[p.cargo.to].name+' · '+p.cargo.fee+' crowns on delivery. It passes to your successor.'):'')+
    (atSea(p.x)?'<div class="line">'+nav('map','Chart')+(p.aboard?nav('crew'):dockAt(p)?nav('quay'):'')+'</div>':
      hint('A cutter came back with no salt on board. Five accounts survive. Take the free packet from Long Quay to find out why.')+jump('harbour','Find Long Quay'))+
    '</article>';
}
function joinList(w,p){
  return joinable(w,p).map(b=>row(w.players[b.id].title+' · '+aboard(w,b.id).length+'/6 aboard',
    'Any passenger can row or step ashore at a pier.',
    act({kind:'join',id:b.id},'Board',{icon:'party'}))).join('');
}
function crewPage(app){
  const {w,p}=app,boat=w.ships[p.aboard];
  if(!boat)return hint('Your boat is waiting at a pier.')+nav('map');
  const skipper=w.players[boat.id],helm=skipper===p,people=aboard(w,boat.id);
  const i=withinLine(p),rescuer=ISLANDS[boat.from],q=courseFor(w,p);
  const hintText=helm?'Push forward to set sail. Steer left or right. Pull back to brake, then reverse. Let go to come to rest.':
    'Hold forward to row. You can go ashore at a pier, or ask for a tow back to the departure point.';
  return '<div class="ribbon"><span>'+esc(skipper.title)+' at the helm</span><span>'+people.length+' of 6 aboard</span></div>'+
    heading('Course · '+q.name)+hint(hintText)+
    '<div class="line">'+(i?act({kind:'land',id:i.id},'Land at '+esc(i.name),{icon:'anchor',css:'mainBtn'}):'')+
    nav('map','Chart')+(helm?act({kind:'hold'},'Anchor',{icon:'anchor'}):'')+
    (boat.offer===p.id?act({kind:'helm',id:skipper.id},'Take the helm',{css:'mainBtn',icon:'sail'}):'')+'</div>'+
    hint('A crosswind gives good speed. Use oars against the wind. Keep clear of pale water and aim for the striped piers.')+
    (p.cargo?hint('Crate · '+ISLANDS[p.cargo.to].name+' · '+p.cargo.fee+' crowns due.'):'')+
    (helm?people.slice(1).map(x=>row(x.title,x.health>0?'Crew':'Needs help',
      act({kind:'offerHelm',id:boat.offer===x.id?p.id:x.id},boat.offer===x.id?'Withdraw offer':'Offer helm',{disabled:x.health<=0}))).join(''):'')+
    (people.length===1?joinList(w,p):'')+
    row('Request a tow','Return alone to '+rescuer.name+'. Keep your pack and any sealed cargo.',
      act({kind:'tow',id:rescuer.id},'Return to '+esc(rescuer.name)));
}
function quayPage(app){
  const {w,p}=app,i=dockAt(p);
  if(p.aboard)return crewPage(app);
  if(!i)return hint('Follow the path down to the pier.')+nav('map','Chart');
  const id=i.id,book=portLedger(w,p,id),run=book.run,cargo=book.cargo;
  const order=(method,fields,label,opts)=>act({kind:'quaytrade',id,method,...fields},label,opts);
  const bill=cargo?{day:cargo.day,from:cargo.from}:null;
  const fee=job=>job.fee+' crowns'+(book.bonus?' plus commission':'')+(book.extra?' and a flatbread':'');
  return top(app)+'<h3>'+esc(i.name)+'</h3>'+
    '<div class="line">'+act({kind:'sail',id},'Take the helm',{icon:'sail',css:'mainBtn'})+
    nav('map','Chart')+(id==='roads'?act({kind:'packet',id},'Back to Long Quay',{icon:'anchor'}):'')+'</div>'+
    joinList(w,p)+hint('Hold forward to sail. Crews of up to six share the boat. Take the packet from South Roads to return to the valley.')+
    heading('Freight office')+
    (cargo?row('Crate for '+ISLANDS[cargo.to].name,fee(cargo)+' on delivery',
      id===cargo.to?order('deliver',bill,'Deliver',{css:'mainBtn'}):id===cargo.from?order('return',bill,'Give back'):
      act({kind:'course',id:cargo.to},'Set course')):
      row('To '+ISLANDS[run.to].name,book.open?'A sealed crate of '+GOODS[run.key].name.toLowerCase()+' for '+fee(run)+'. No deposit.':
        'Orders resume when the quay has stock and a buyer.',
        order('load',{day:w.day,to:run.to},'Load',{icon:'pack',disabled:!book.open})))+
    heading('Quayside stall')+book.items.map(item=>row(GOODS[item.key].name+' · '+item.n,item.local?'Local':'Imported',
      order('buy',{key:item.key,price:item.price},'Buy · '+item.price,{icon:'coin',disabled:!item.n||p.bag.coin<item.price}))).join('');
}
function soundingPage(app){
  const {w,p,panel}=app,site=panel.island;
  const d=meetingAt(p)?.id===site&&seaVisit(w,p,site);
  if(!d)return '<h2 id="heading">Follow the path</h2>'+hint('Reach the station to read the account.')+btn('close','Back');
  panel.mood=panel.reply?.ending?'welcome':'attentive';
  const t=panel.reply,head='<div class="dialogTop"><div class="kicker">'+esc(d.speaker)+' · '+esc(ISLANDS[site].name)+'</div>'+symbol('close','x','Leave station')+'</div>';
  if(t)return head+'<h2 id="heading">'+esc(t.title)+'</h2><p class="speech">'+esc(t.message)+'</p>'+
    '<div class="line">'+btn('reply','Continue',{icon:'book'})+nav('map','Chart')+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  const rest=restStatus(w,p);
  return head+'<h2 id="heading">'+esc(d.title)+'</h2><p class="speech">'+esc(d.text)+'</p>'+
    '<div class="choices">'+d.choices.map((c,n)=>act({kind:'straits',id:site,choice:c.id},
      '<span class="ordinal">'+(n+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
      (c.disabled?'<em>'+esc(c.disabled)+'</em>':tokens(p.bag,c.cost))+'</span>',{disabled:!!c.disabled})).join('')+'</div>'+
    restNotice(w,p,rest)+
    '<div class="line">'+nav('map','Chart')+(rest?'':restButton(w,p))+btn('close','Leave',{icon:'go'})+'</div>';
}
function chartPage(app){
  if(atSea(app.p.x))return crossingPage(app);
  const indoors=hallAt(app.p.x);
  if(indoors)return insideChart(app,indoors);
  const {w,p,panel}=app,goal=currentGoal(w,p,app.pin);
  const mark=panel.selected||goal?.site||nearestSite(p).site.id;
  const site=PLACES[mark],fare=travelCost(w,p,mark),route=itinerary(w,p,mark);
  const discovered=p.visited.includes(mark);
  const current=siteAt(p);
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="North-up valley map. Choose a place on the map or from the list."></canvas></div><div>'+
    '<select aria-label="Choose a place" id="destination">'+SITES_LIST.map(q=>'<option '+(q.id===mark?'selected':'')+' value="'+q.id+'">'+esc(q.name)+'</option>').join('')+'</select>'+
    '<p class="lead">'+esc(site.name)+'</p>'+hint(site.description)+
    '<div class="line"><b>'+Math.round(distance(p,site))+' m '+direction(p,site)+'</b>'+
    (discovered?'<span>Visited</span>':'<span>Unexplored</span>')+'</div>'+
    (route?hint('Road · '+Math.round(route.meters)+' m · '+route.note):'')+
    '<div class="line">'+btn('pin','Set bearing',{value:mark,icon:'compass'})+
    (route?btn('pin','Follow road',{value:'road-'+mark,icon:'marker',css:'mainBtn'}):'')+
    (app.pin?btn('pin','Clear',{value:''}):'')+
    (fare&&!w.trial?act({kind:'travel',id:mark},'Travel · '+(fare.coin?fare.coin+' crowns':'free'),{icon:'horse',disabled:!funds(p.bag,fare)}):'')+'</div>'+
    hint(w.trial?'Finish the challenge before travelling.':current&&discovered?current===mark?'You are here.':'Travel by cart between visited sites.':!current?'Reach a named place to hire a cart.':'Visit this place first to open travel.')+
    (['summit','falls'].includes(mark)&&surveyGoal(w,p)?btn('pin','A bell above the rain',{value:'survey',icon:'compass'}):'')+
    (['mine','ruins'].includes(mark)||mark==='camp'&&w.built.house?
      btn('pin',esc(mark==='camp'?'Longhouse door':HALLS[mark].name),{value:'door-'+(mark==='camp'?'inn':mark),icon:'gate'}):'')+
    nav('workshops')+heading('Key')+hint('Green diamonds · Workshops. Blue arrow · You. Red arrows · Friends. Gold ring · Goal. Red dot · Caravan. Empty circle · Unexplored. Dashed line · Road. A red route requires a swim.')+
    hint('Visited '+p.visited.length+' of '+SITES_LIST.length+' · '+p.finds.length+' of 6 marks')+'</div></div>';
}
function forecast(w){
  if(w.bellAt<0)return '';
  return heading('Needle Gate almanac')+[1,2].map(n=>{
    const {season,weather}=weatherFor(w,w.day+n);
    const note=weather==='storm'&&!w.built.levee?(knows(w,'garden')?'The ford may close.':'Guard crops and rig freight at the ford.'):weather==='rain'?'Rain waters the field.':weather==='snow'?'Pack a warm coat.':'';
    return hint('Day '+(w.day+n)+' · '+season+' · '+weather+(note?' · '+note:''));
  }).join('');
}
function surveyPage(w,p){
  const q=surveyGoal(w,p),done=p.artifacts.includes('almanac');
  const reading=(k,site)=>w.marks[k]?site+' · '+w.players[w.marks[k].by].title:site+' · unmeasured';
  return heading('Mountain survey')+
    '<article class="entry '+(done?'settled':'')+'"><div class="kicker">'+(done?'Almanac recovered':'Expedition · Solo or party')+'</div><h3>A bell above the rain</h3>'+
    (done?'<p>The last line in the book reads, “When the bell sounds twice, fetch the children first.” A short blue thread holds the page.</p>':
      '<p>A length of blue wool marks the flood line. The survey crew never made it back. Read the marks at the ford and beacon, then climb the stairs to the bronze bell. Companions can split the work.</p>')+
    hint(esc(reading('falls','Ford')+' · '+reading('summit','Beacon')))+
    (q?btn('pin',esc(q.text),{value:'survey',icon:'compass'}):'')+'</article>'+forecast(w);
}
function fieldBook(w,p){
  const {sites,seen}=census(w,p);
  if(!sites.length)return '';
  const finished=seen===sites.length;
  return heading('Field notes')+
    '<article class="entry '+(finished?'settled':'')+'"><div class="kicker">Sketches · '+seen+' of '+sites.length+'</div><h3>The split hoof</h3>'+
    '<p>'+(finished?'Two toes and two dewclaws. The wide marks next to them belong to small, striped feet. You can braid grass for wind bells in place of wool.':
      'Find the tracks between the barley and the wallow. Watch each resting sow from four to ten metres away. Leave a clear path to her young.')+'</p>'+
    hint('At dusk clap from a distance to save a crop. Hang wind bells before resting to guard it overnight.')+
    '<div class="line">'+sites.map(s=>btn('pin',PLACES[s.site].name+' · '+(p.artifacts.includes('sketch-'+s.id)?'Sketched':'Find trail'),{value:s.id,icon:'compass'})).join('')+'</div></article>';
}
function workPage(w,p,npc){
  const q=p.pact;
  if(!q){
    const offer=npc&&openWork(w,p,npc);
    if(!offer)return '';
    return heading('Day work')+hint('Bring '+formatGoods({[offer.key]:offer.units})+' before dawn on day '+offer.due+'.')+
      act({kind:'contract',npc,action:'read',day:w.day},'Read offer · '+offer.wage+' crowns',{icon:'book'});
  }
  if(npc&&npc!==q.npc)return hint('You have work waiting with '+esc(q.name)+'. See the journal.');
  const job=contractGoal(w,p),present=nearby(w,p,q.npc);
  const order=(action,label,opt={},extra={})=>act({kind:'contract',action,npc:q.npc,id:q.serial,...extra},label,opt);
  const place=present&&!npc?btn('talk','Visit '+esc(q.name),{value:q.npc,icon:'talk'}):
    btn('pin','Track delivery',{value:'agreement',icon:'compass'});
  const collect=q.held?order('deliver','Hand over goods',{icon:'basket',disabled:deliveryStock(p,q.site,q.key)<q.units,css:'mainBtn'}):
    order('sign','Agree · '+q.wage,{icon:'coin',css:'mainBtn'},{price:q.wage})+
    order('raise','Ask for '+q.raise,{icon:'coin'},{price:q.raise});
  return '<article class="entry"><div class="kicker">'+(q.held?'Purse set aside':'Unsigned offer')+
    ' · '+esc(PLACES[q.site].name)+'</div><h3>'+esc(job.title)+'</h3><p>'+
    esc(formatGoods({[q.key]:q.units})+' · Eligible '+deliveryStock(p,q.site,q.key))+' · Before dawn on day '+q.due+'</p>'+
    (p.bought[q.site+'/'+q.key]?hint('Supplies bought at this stall today don’t count. Bring them from elsewhere.'):'')+
    hint(q.held?'The market is holding your pay. Giving notice costs less trust than failing to show.':
      'Asking for more replaces the offer. If they agree, you both commit. If they refuse, the job closes.')+
    '<div class="line">'+(present?collect:place)+order('release',q.held?'Give notice':'Pass',{icon:'x'})+'</div></article>';
}
function journalPage(app){
  const {w,p}=app,ctx=context(w,p),entries=missions(w,p,ctx);
  const sea=atSea(p.x)||siteAt(p)==='harbour';
  return (sea?seaEntry(w,p):'')+heading('Generation '+p.story.generation+' · '+p.stats.charters+' charters settled')+
    nav('album','Field album')+workPage(w,p,null)+(trialGoal(w,p)?nav('trials','Challenge in progress'):'')+
    (!sea?seaEntry(w,p):'')+entries.map(q=>{
      const site=PLACES[q.site],who=q.npc==='home'?'Household':(speaker(w,q.npc)||cast(p.story).find(c=>c.id===q.npc))?.name;
      const target=q.site?btn('pin',esc((who?who+' · ':'')+site.name),{value:missionPin(p,q),icon:'marker',active:app.pin===missionPin(p,q)}):'';
      return '<article class="entry '+(q.done?'settled':'')+'">'+
        (!q.done&&q.npc&&q.npc!=='home'&&who?miniature(q.npc):'')+'<div class="kicker">'+(q.done?icon('check',14)+' Settled':esc(q.campaign||'On the road'))+'</div><h3>'+esc(q.title)+'</h3><p>'+esc(q.text)+'</p>'+
        (!q.done?'<div class="line">'+target+(q.npc&&nearby(w,p,q.npc)?btn('mission','Speak',{value:missionPin(p,q),icon:'talk',css:'mainBtn'}):'')+'</div>':'')+'</article>';
    }).join('')+
    (!entries.some(q=>!q.done&&!q.optional)?'<p class="lead">The charters are settled. Appoint a successor at your household chest or stay and govern.</p>'+jump('camp'):'')+
    surveyPage(w,p)+fieldBook(w,p)+
    heading('Under the valley')+
    ['mine','ruins'].map(site=>{
      const tale=HALLS[site],found=p.artifacts.includes(site),state=w.halls[site];
      return '<article class="entry '+(found&&state.rescued?'settled':'')+'"><div class="kicker">'+esc(tale.name)+'</div>'+
        heading(tale.subtitle)+(state.rescued?'<p>“'+esc(tale.words)+'” — '+tale.person+'</p>'+
        hint(site==='mine'?'Ferrin sends iron to the mine market each dawn.':'Sedge supplies rope to the crossing at dawn.'):hint('The last person down saw '+tale.person+' near the refuge.'))+
        (found?hint(tale.token+' · '+tale.ending):hint('Open the brass clock for a record of the flood.'))+
        (hallAt(p.x)?nav('map','Floor plan'):btn('pin','Find the entrance',{value:'door-'+site,icon:'compass'}))+'</article>';
    }).join('')+
    heading('Life in the valley')+hint('Explore, trade or build at your own pace. You can resolve every charter peacefully.')+
    '<div class="line">'+nav('camp')+nav('trials')+nav('skills')+'</div>';
}
function familyPage(app){
  const {w,p}=app,f=family(p.story);
  const summary=Object.entries(benefits(p.story)).filter(([,n])=>n>0).map(([k,n])=>'+'+n+' '+k).join(' · ');
  return '<p class="lead">'+esc(f.name)+' · '+f.age+' · Generation '+f.generation+' · Household year '+(f.years+1)+'</p>'+
    hint([f.partner?'Married to '+f.partner:f.court?'Courting '+f.court:'',f.heir?'Successor · '+f.heir:'',f.legacy,f.relic].filter(Boolean).join(' · ')||'No successor yet.')+
    (summary?hint(summary):'')+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):jump('camp','Find the chest by the west tent'))+
    (f.table?row(f.table.title,f.table.text,nearby(w,p,f.table.npc)?
      btn('table','Visit',{value:f.table.npc,icon:'talk'}):jump(f.table.site)):'')+
    heading('People')+f.people.map(q=>'<article class="entry resident">'+
      btn('likeness',miniature(q.id),{title:'Portrait of '+q.name,value:q.id,css:'likeness',active:app.panel.person===q.id})+
      '<div><div class="kicker">'+esc(q.role)+' · '+q.age+'</div><h3>'+esc(q.name)+'</h3>'+
      '<small>'+esc(q.relation)+'</small><p>'+esc(q.text)+'</p>'+hint(q.hint)+
      '<div class="line">'+jump(q.site)+(nearby(w,p,q.id)?btn('talk','Visit',{value:q.id}):'')+'</div></div></article>').join('')+
    (f.lineage.length?heading('Lineage')+f.lineage.map(g=>row('Generation '+g.generation,g.name+' ('+g.age+')'+(g.partner?' and '+g.partner+' ('+g.partnerAge+')':'')+' · succeeded by '+g.heir)).join(''):'');
}
function historyPage(app){
  const {p}=app;
  return '<p class="lead">The last twenty-four conversations you chose to remember.</p>'+
    (timeline(p.story).map(q=>'<article class="entry"><div class="kicker">Generation '+q.generation+' · Day '+q.day+' · '+esc(q.speaker)+'</div><h3>'+esc(q.title)+'</h3><p>'+esc(q.text)+'</p></article>').join('')||hint('Meet Mara at the fire to begin.'))+
    (p.lastPact?hint('Last agreement · Day '+p.lastPact.day+' · '+esc(p.lastPact.who)+' · '+
      ({kept:'Delivered for '+p.lastPact.amount+' crowns',declined:'Higher price refused',late:'Delivery missed',withdrawn:'Notice given',unsigned:'Left unsigned'})[p.lastPact.kind]):'')+
    heading('Your work')+'<div class="metrics">'+Object.entries({Harvests:p.stats.harvest,Trout:p.stats.fish,Crafts:p.stats.craft,Trades:p.stats.trade,Orders:p.stats.orders,Works:p.stats.build,Help:p.stats.rescue,Wins:p.stats.wins,Falls:p.stats.falls}).map(([k,v])=>'<div><strong>'+v+'</strong><small>'+k+'</small></div>').join('')+'</div>';
}
// Use the scene actually on screen. A pinned mission can expire, and a
// reply can outlive the topic it resolves. Never infer tone from the text.
const concerns=new Set(['opening','crown','inquest','assembly','assistance','treaty','bowl']);
function expression(topic,reply,p){
  if(topic==='opening'&&reply&&p.story.opening==='cart')return 'welcome';
  if(concerns.has(topic))return 'concern';
  if(reply?.ending||topic==='orchard')return 'welcome';
  return topic==='personal'||topic==='visit'?'personal':'attentive';
}
function talkPage(app){
  if(app.panel.island)return soundingPage(app);
  const {w,p,panel}=app,npc=panel.npc;
  if(!nearby(w,p,npc))return '<p>Return to the speaker to continue.</p>'+btn('close','Return');
  const d=conversation(w,p,npc,context(w,p),panel.topic),r=npc!=='home'?response(w,p,npc):null;
  const office=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
  const t=panel.reply;
  panel.mood=expression(t?.topic||(panel.topic==='assistance'&&r?'assistance':d.topic),t,p);
  const name=esc(d.speaker)+(office?' · '+esc(office.role):'');
  const head='<div class="dialogTop"><div class="kicker">'+name+'</div>'+symbol('close','x','End conversation')+'</div>';
  if(t){
    const reward=t.reward&&formatGoods(t.reward);
    return head+'<h2 id="heading">'+esc(t.title||d.speaker)+'</h2><p class="speech">'+esc(t.message)+'</p>'+
      (reward||t.xp?hint([reward,t.xp?'+'+t.xp+' XP':''].filter(Boolean).join(' · ')):'')+
      '<div class="line">'+btn('reply','Keep talking',{icon:'talk'})+nav('journal','Journal')+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  }
  const help=panel.topic==='assistance'&&r;
  const topics=[...d.topics,...r?[{id:'assistance',label:'Work'}]:[]];
  const tabs=topics.length>1?'<nav class="topic">'+topics.map(q=>btn('topic',esc(q.label),{active:help?q.id==='assistance':d.topic===q.id,value:q.id})).join('')+'</nav>':'';
  if(help){
    if(p.pact?.npc===npc)return head+tabs+'<h2 id="heading">Day work</h2>'+workPage(w,p,npc);
    const call=appeal(w,p,npc);
    if(call){
      const key=call.key,label=call.need.toLowerCase();
      return head+tabs+'<h2 id="heading">A word on the road</h2><p class="speech">'+esc(call.line)+
        ' Have you any '+esc(label)+' to spare?</p>'+hint(call.stock+' at the stall · '+p.bag[key]+' in your pack')+
        '<div class="line">'+act({kind:'help',npc,method:'help',visit:call.at},'Give 1 '+esc(label),{css:'mainBtn',icon:'health',disabled:!p.bag[key]})+
        act({kind:'help',npc,method:'pass',visit:call.at},'I can’t today')+'</div>'+workPage(w,p,npc);
    }
    return head+tabs+'<h2 id="heading">'+esc(r.task)+'</h2>'+hint(r.strain+' · '+r.concern)+
      '<p class="speech">'+esc(r.reason+(r.word?' '+r.word:''))+'</p><div class="line">'+
      act({kind:'help',npc,method:'help'},'Bring 1 '+esc(GOODS[r.need].name.toLowerCase()),{icon:'health',disabled:r.met||p.helped.includes(npc)||!p.bag[r.need]})+
      act({kind:'help',npc,method:'ask'},'Ask for '+esc(GOODS[r.product].name.toLowerCase()),{icon:'talk',disabled:r.met||!r.available,css:r.agrees?'mainBtn':''})+
      nav('market','Trade')+'</div>'+hint('People remember pressure and kindness. Each resident can lend you supplies once a day.')+workPage(w,p,npc);
  }
  return head+tabs+'<h2 id="heading">'+esc(d.title)+'</h2><p class="speech">'+esc(d.text)+'</p>'+
    '<div class="choices">'+d.choices.map((c,i)=>act({kind:'choice',npc,choice:c.id},
      '<span class="ordinal">'+(i+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
        (c.disabled?'<em>'+esc(c.disabled)+'</em>':tokens(p.bag,c.cost))+'</span>',
      {disabled:!!c.disabled})).join('')+'</div>'+
    (!d.choices.length?btn('close','Leave',{icon:'go'}):'');
}
function gearLabel(item){
  const spec=itemSpec(item);
  const perk=item.orb?.key==='ruins'?10:0;
  const effect=spec.slot==='hand'?(spec.damage+item.grade*3)+' damage · '+spec.reach+' m':
    ((spec.protection||0)+(spec.slot==='body'?item.grade:0))+' armour · '+(spec.warmth+perk)+' warmth';
  return effect+' · '+item.wear+'% condition';
}
function saleName(g){
  return g.name+' · '+gearLabel(g)+(g.orb?' · '+ORBS[g.orb.key].name:'')+' · '+originOf(g)+' · '+g.id;
}
function packPage(app){
  const {w,p}=app;
  const listed=packSize(w,p)>p.gear.length;
  return top(app)+heading('Equipment · '+packSize(w,p)+' / 24'+(listed?' · 1 listed':''))+
    p.gear.map(item=>{
      const s=itemSpec(item),worn=p.worn[s.slot]===item.id,cost=repairCost(w,p,siteAt(p),item);
      const socket=orbFor(p,item),orb=item.orb&&ORBS[item.orb.key];
      const trade=TRADE_SITES.includes(siteAt(p));
      return '<article class="entry">'+(worn?'<span class="tag">Equipped</span>':'')+
        '<b>'+esc(item.name)+(item.grade?' '+['','I','II','III','IV'][item.grade]:'')+'</b>'+hint(gearLabel(item))+hint(originOf(item)+' · '+item.id)+
        (orb?hint(orb.name+' fitted on day '+item.orb.day+' · '+orb.text):'')+
        sales(item).map(hint).join('')+
        (socket?hint(ORBS[socket].text+' Fit permanently at Greywood or Cinder Mine for 1 river glass and 1 iron.'):'')+
        '<div class="line">'+act({kind:'equip',id:item.id},worn?'Unequip':'Equip',{disabled:!item.wear,css:worn?'':'accent'})+
        (cost?act({kind:'repair',id:item.id},'Repair · '+formatGoods(cost),{disabled:!funds(p.bag,cost)}):'')+
        (socket?btn('fit','Fit '+esc(ORBS[socket].name),{value:item.id,disabled:!funds(p.bag,socketCost)||!['camp','mine'].includes(siteAt(p))}):'')+
        (!worn&&!orb?btn('salvage','Dismantle',{value:item.id,css:'faint'}):'')+
        (!worn&&app.room&&trade?nav('offers','Exchange'):'')+'</div></article>';
    }).join('')+
    heading('Expedition orbs')+
    Object.entries(ORBS).map(([k,o])=>row(o.name,p.fittings[k]?'Set in '+p.fittings[k]:
      (p.artifacts.includes(k)?'Ready to fit on a '+o.part:'Found at '+o.source)+' · '+o.text)).join('')+
    heading('Provisions and materials')+
    goods.map(k=>{
      const use=['meal','bread','herb','salve','grain'].includes(k);
      return row(GOODS[k].name+' × '+p.bag[k],GOODS[k].hint,use?act({kind:'use',key:k},['salve','herb'].includes(k)?'Heal':'Eat',{disabled:!p.bag[k]}):'');
    }).join('');
}
function recipeCard(p,name,desc,cost,lock,tools){
  return '<article class="entry"><b>'+esc(name)+'</b>'+(desc?hint(desc):'')+
    '<div class="line apart">'+tokens(p.bag,cost)+tools+'</div>'+(lock?'<small>'+esc(lock)+'</small>':'')+'</article>';
}
function workshopsPage({w,p,panel,pin}){
  const focus=panel.trade??(p.trek?.trade||(pin?.startsWith('carrier-')?pin.slice(8):''));
  const roster=w.carriers.map(c=>({c,...schedule(w,c,p)})).sort((a,b)=>
    Number(b.c.trade===focus)-Number(a.c.trade===focus)||distance(p,a.at)-distance(p,b.at));
  const intro='<p class="lead">Walk with a craftsperson to learn their pattern.</p>'+
    hint('Join before the last 28 m. Stay within 12 m for the distance shown and reach the stall together. You can try again the next day.');
  return top({p})+(!focus?intro:'')+roster.map(({c,who,at,lesson,status,need,price,close,canLearn})=>{
    const g=GUILDS[c.trade],known=p.patterns[c.trade],item=RECIPES[g.pattern];
    const active=focus===c.trade;
    const point=btn('pin','Find · '+Math.ceil(distance(p,at))+' m',{value:tradePin(c.trade),icon:'compass'});
    const go=btn('workshop',known?'Pattern':close?'Meet':'Route',{value:c.trade});
    const title=who.name+' · '+g.role;
    if(!active)return row(title,(known?'Learned · ':'')+item.name+' · '+status,go+point);
    const where=c.trip?PLACES[c.site].name+' to '+PLACES[c.trip.to].name:PLACES[c.site].name;
    const intent=(action,label,more={},opts={})=>act({kind:'road',action,id:c.trade,day:w.day,...more},label,opts);
    const record=c.receipt;
    const delivered=record?.units?'At '+PLACES[record.site].name+' I sold '+record.units+' '+GOODS[record.key].name.toLowerCase()+' for '+record.earned+' crowns.':'';
    const walk=lesson?hint(Math.floor(lesson.walked)+' of '+lesson.needed+' m together. Stay within 12 m at the finish.')+
      '<div class="line">'+btn('close','Continue',{css:'mainBtn'})+intent('leave','Part company')+'</div>':
      known?hint('“'+g.teaching+'”')+hint('Learned at '+PLACES[known.site].name+' on day '+known.day+'.')+nav('craft','Use pattern'):
      canLearn?hint('Walk '+need+' m within 12 m and arrive together. Learn the '+item.name.toLowerCase()+' and earn 22 XP.')+
        (close?intent('learn','Walk with '+who.name,{},{css:'mainBtn'}):hint('Come within 6 m to join.')):
      hint(p.trek?'Finish your current walk or part company first.':'The next walk starts after dawn.');
    const offer=c.count?row(c.count+' '+GOODS[c.key].name.toLowerCase(),'From '+PLACES[c.from].name,
      close?intent('buy','Buy 1 · '+price,{price,key:c.key,left:c.count},{icon:'coin',disabled:p.bag.coin<price}):''):'';
    return '<article class="entry"><div class="kicker">'+esc(where)+'</div><h3>'+esc(title)+'</h3>'+
      (close?'<p>“'+esc(delivered||g.life)+'”</p>':'')+hint(status+'.')+
      '<div class="line">'+point+btn('workshop','All trades',{value:''})+'</div>'+offer+
      heading(item.name)+tokens(p.bag,item.cost)+walk+'</article>';
  }).join('');
}
function craftPage(app){
  const {w,p}=app;
  return top(app)+'<div class="line">'+nav('workshops','Learn from a traveller')+'</div>'+hint('A new piece goes straight into use. Repeating a recipe improves the maker’s skill.')+
    Object.keys(RECIPES).map(id=>{
      const r=recipeQuote(w,p,id);
      const desc=r.slot==='hand'?r.damage+' base damage · '+r.speed+' s · '+r.reach+' m':r.slot?((r.protection||0)+' armour · '+r.warmth+' warmth'):'Makes '+formatGoods(r.yield);
      return recipeCard(p,r.name,desc,r.cost,r.lock,act({kind:'craft',id},'Make',{disabled:!!r.lock||!funds(p.bag,r.cost),icon:'craft'}));
    }).join('');
}
function skillsPage(app){
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p}=app,n=available(p);
  return switchView(app,esc(p.title)+' · Level '+level(p))+'<p class="lead">'+(n?n+' unspent '+(n===1?'point':'points'):'Next point in '+(xpAt(level(p)+1)-p.xp)+' XP')+'</p>'+
    Object.entries(PATHS).map(([id,[title]])=>heading(title)+SKILLS.filter(s=>s.path===id).map(s=>{
      const own=skill(p,s.id),locked=s.parent&&!skill(p,s.parent);
      return row(s.name,s.desc,own?icon('check'):act({kind:'study',id:s.id},locked?'Locked':'Learn',{disabled:!!locked||!n}));
    }).join('')).join('');
}
function techPage(app){
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p,w}=app;
  return switchView(app,'Shared inventions')+hint('Everyone in this valley shares discoveries.')+
    Object.entries(TECH).map(([id,s])=>{
      if(knows(w,id))return row(s.name,s.text,icon('check'),'done');
      const lock=atSea(p.x)?'Return to the valley first.':s.parent&&!knows(w,s.parent)?'Learn '+TECH[s.parent].name+' first.':'';
      return recipeCard(p,s.name,s.text,s.cost,lock,act({kind:'research',id},'Learn',{disabled:!!lock||!funds(p.bag,s.cost),icon:'star'}));
    }).join('');
}
function restButton(w,p,label='Rest until dawn'){
  if(!sheltered(w,p))return atSea(p.x)?nav('map','Find a station'):jump('camp','Return to camp');
  return act({kind:'rest'},label,{icon:'bed',disabled:!!w.trial||p.mounted||p.health<=0});
}
function restNotice(w,p,r){
  if(!r)return '';
  const where=atSea(p.x)?'Meet at any island station.':'Find shelter on foot.';
  const note=p.mounted?'Dismount to rest.':!sheltered(w,p)?where:
    p.ready?.until>w.tick?'Resting cancels your challenge request.':'Everyone online must agree to advance to dawn.';
  const agree=!r.mine||r.ids.length===r.total?restButton(w,p,r.mine?'Rest until dawn':'Agree to rest'):'';
  const withdraw=r.mine?act({kind:'rest',cancel:true},'Withdraw',{icon:'x'}):'';
  return row('Rest · '+r.ids.length+'/'+r.total+' · '+r.seconds+'s',note,agree+withdraw);
}
function campPage(app){
  const {p,w}=app,here=siteAt(p),field=farmState(w),rest=restStatus(w,p);
  return top(app)+heading(meetingAt(p)?.name||PLACES[here]?.name||'On the road')+
    restNotice(w,p,rest)+
    (!rest&&p.mounted?hint('Dismount to rest.'):!rest&&p.ready?.until>w.tick?hint('Resting cancels your challenge request.'):'')+
    '<div class="line">'+(rest?'':restButton(w,p))+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):'')+
    (here==='camp'&&w.built.granary?act({kind:'claim'},'Collect grain · '+w.stores.grain,{disabled:p.collected===w.day||!w.stores.grain,icon:'grain'}):'')+
    (here==='camp'&&field?act({kind:'farm',id:field.action},field.label,{disabled:!field.action,icon:'grain'}):'')+'</div>'+
    (here==='camp'&&fieldAvailable(w)?hint(w.crop.rooted?'Sows have flattened the barley. Stand it up before harvest.':'A sow visits ripening grain after dusk. Stay to clap her away or guard the field through harvest.')+
      (w.crop.rooted?'':act({kind:'wild',id:'sow0',action:'hang'},'Hang wind bells · '+formatGoods(bellCost(w,p)),{icon:'grain',disabled:!funds(p.bag,bellCost(w,p))})):'' )+
    (here==='camp'&&w.crop?.warded?hint('The barley is protected until harvest.'):'')+
    (p.wetness>.38?hint('Your clothes are wet. A fire dries them quickly. A woven cloak sheds rain.'):'')+
    (knows(w,'waterwheel')?row('Mill pond',w.race.pond+' m³ · '+w.race.queued+' sacks waiting',nav('mill')):'')+
    forecast(w)+hint('Day '+w.day+' · '+w.season+' · '+w.weather+' · '+clockText(w)+'. A season lasts four days. Resting advances the whole valley.')+
    heading('Public works')+
    Object.keys(WORKS).sort((a,b)=>Number(buildQuote(w,p,b).site===here)-Number(buildQuote(w,p,a).site===here)).map(id=>{
      const q=buildQuote(w,p,id),title=q.name+' · '+q.rank+'/'+q.limit;
      if(q.rank===q.limit)return row(title,q.text,icon('check'),'done');
      return recipeCard(p,title,q.text,q.cost,q.lock,here!==q.site?jump(q.site):act({kind:'build',id,rank:q.rank},q.rank?'Upgrade':'Build',{icon:'hammer',disabled:!!q.lock||!funds(p.bag,q.cost)}));
    }).join('');
}
function trialsPage(app){
  const {w,p}=app,g=trialGoal(w,p),here=siteAt(p)==='camp';
  return (g?row(TRIALS[g.id].name,g.text,jump(g.site)):'')+
    (p.sleepUntil>w.tick?hint('Joining a challenge withdraws your request to rest.'):'')+
    (here?hint('Everyone online must come to Greywood and join within 45 seconds. Earn 25 XP, 14 crowns and a river glass for your first contribution to a win in each challenge each day. Win a pennant to fly it by the campfire.'):jump('camp','Start from Greywood'))+
    Object.keys(TRIALS).filter(id=>id!=='raid'||!peaceful(w)).map(id=>{
      const q=trialQuote(w,p,id),record=p.records[id];
      const mark=q.mark?'Finish in '+q.mark+' seconds':'Keep the cart undamaged';
      const ready=Object.values(w.players).filter(v=>v.online&&v.ready?.id===id&&v.ready.until>w.tick);
      return '<article class="entry"><div class="kicker">'+q.seconds+' seconds · '+q.colour+' pennant'+(record?.pennant?' earned':'')+'</div><h3>'+q.name+'</h3><p>'+esc(q.summary)+'</p>'+
        hint((id==='ferry'?q.need+' sacks · ':'')+mark+(record?.pennant?' again.':' for the pennant.'))+
        (ready.length?hint('Ready · '+ready.map(v=>v.title).join(', ')):'')+
        (id==='ferry'?hint('Volunteers · '+(q.help.map(n=>response(w,p,n).name).join(' and ')||'No volunteers yet. Ask about Work at camp and at the ferry.')):'')+
        (record?hint(record.wins+(record.wins===1?' win':' wins')+' · Best '+record.best.toFixed(1)+' s'+(record.day===w.day?' · Paid today':'')):'')+
        act({kind:'trial',id},app.room?'Ready':'Start',{disabled:!!w.trial||!here,icon:'flag'})+'</article>';
    }).join('')+
    (!window.PORTAL?'<a href="./convoy.html" class="convoy">'+icon('gate')+'Play the original Unity campaign</a>':'');
}
function consumed(q){
  const food=q.food?'The kitchens used one '+GOODS[q.food].name.toLowerCase()+'.':'The kitchens ran out of food.';
  return 'At dawn the '+q.purpose+' took '+q.used+' of '+q.wanted+' '+GOODS[q.key].name.toLowerCase()+'. '+food;
}
function cargoReceipt(app,site){
  const {w,p,loaded}=app;
  if(!loaded||loaded.to!==site)return '';
  const {key,amount,price}=loaded.bill;
  const sale=lotQuote(w,p,site,key,'sell',amount);
  const info=sale?'Paid '+price+' · Current bid '+sale.price+' · '+(sale.price>=price?'Gain '+(sale.price-price):'Loss '+(price-sale.price))+' crowns':
    p.bag[key]<amount?'You no longer carry this much.':'The stall cannot pay for the whole load.';
  return row(amount+' '+GOODS[key].name+' from '+PLACES[loaded.bill.site].name,info,
    (sale?act(sale,'Sell load · '+sale.price,{icon:'coin',css:'mainBtn'}):'')+
    btn('dismissLoad','Dismiss'));
}
function pricePage(app){
  const {w,p,panel}=app,here=siteAt(p),local=TRADE_SITES.includes(here);
  const key=panel.good||'';
  const plan=key?[]:merchantRoutes(w,p);
  const browse='<label class="line">Compare <select id="pricedGood"><option value="">Trade routes</option>'+
    goods.map(k=>'<option value="'+k+'"'+(key===k?' selected':'')+'>'+esc(GOODS[k].name)+'</option>').join('')+
    '</select></label>';
  const go=(site,label)=>btn('pin',label||'Follow road',{value:'road-'+site,icon:'compass'});
  const header=top(app)+'<div class="line">'+browse+nav('market','Market')+'</div>'+cargoReceipt(app,here);
  if(key){
    return header+heading(GOODS[key].name+' · You carry '+p.bag[key])+
      hint('Each price is for one. It changes as the stall fills or empties.')+
      priceBook(w,p,key).map(({site,here,open,bidding,buy,sell,stock})=>{
        const rates=(open?'Buy '+buy:'Sold out')+' · '+(bidding?'Sell '+sell:'No buyer')+' · '+stock+' in stock';
        const buyOne=here&&lotQuote(w,p,site,key,'buy',1);
        const sellOne=here&&lotQuote(w,p,site,key,'sell',1);
        const size=Math.min(LOAD_LIMIT,p.bag[key]);
        const several=here&&size>1&&lotQuote(w,p,site,key,'sell',size);
        return row(PLACES[site].name+(here?' · Here':''),rates,here?
          (buyOne?act(buyOne,'Buy 1'):'')+(sellOne?act(sellOne,'Sell 1'):'')+
          (several?act(several,'Sell '+size+' · '+several.price):''):go(site));
      }).join('');
  }
  if(!local)return header+hint('Choose a good to compare stalls. Visit a market to buy a load.');
  if(!plan.length)return header+hint('No profitable load is available here for your purse. Choose a good to compare stalls.');
  return header+heading('From '+PLACES[here].name)+
    hint('Buying a load sets your route. The other stall may change its bid before you arrive. Open Market there to sell.')+
    plan.map(({bill,to,meters,note,revenue,profit,incoming})=>{
      const traffic=incoming?' Another load is on the way ('+incoming+').':'';
      return '<article class="entry"><div class="kicker">'+esc(PLACES[to].name+' · '+meters+' m')+'</div>'+
        '<h3>'+esc(bill.amount+' '+GOODS[bill.key].name.toLowerCase()+' · +'+profit+(profit===1?' crown':' crowns'))+'</h3>'+
        hint('Cost '+bill.price+' · Current bid '+revenue+'. '+note+'.'+traffic)+
        '<div class="line">'+btn('loadRoute','Buy load · '+bill.price,{value:JSON.stringify({bill,to}),icon:'basket',css:'mainBtn'})+
        go(to,'Route only')+'</div></article>';
    }).join('');
}
function marketPage(app){
  const {w,p}=app,site=siteAt(p),c=caravanAt(w);
  const order=commission(w,p,site);
  if(!order)return nav('prices')+hint('Trade in a settlement. See your bearing and the cost of travel on the map.')+'<div class="line">'+TRADE_SITES.map(s=>jump(s)).join('')+'</div>';
  return top(app)+heading(PLACES[site].name)+
    '<div class="line">'+nav('prices')+nav('workshops')+(site==='mill'&&knows(w,'waterwheel')?nav('mill'):'')+'</div>'+cargoReceipt(app,site)+
    (p.bought[site+'/'+order.key]?hint('Anything you bought here today is excluded. Eligible supplies · '+deliveryStock(p,site,order.key)):'')+
    row('Today’s order · '+order.reward+' crowns',order.amount+' '+GOODS[order.key].name,act({kind:'order',id:order.id},order.done?'Filled':'Deliver',{disabled:order.done||deliveryStock(p,site,order.key)<order.amount}))+
    hint('Stall · '+w.market[site].coin+' crowns. Caravan · '+(w.caravan.arrived?w.caravan.recalled?'turned back at the ford':'arrived':'carrying '+formatGoods({[w.caravan.key]:w.caravan.count})+' to '+PLACES[w.caravan.route.at(-1)].name)+'.')+
    (!w.caravan.arrived?hint(c.returning?'The wagon is returning. Your goods come back when it reaches home.':c.stranded?'High water at King’s Ford. Free the wagon with a rope before 01:00.':
      'Next stop · '+PLACES[c.to].name+'. Meet it to send your own '+GOODS[w.caravan.key].name.toLowerCase()+' for a share of the sale.'):'')+
    (w.consumption[site]?hint(consumed(w.consumption[site])):'')+
    goods.map(k=>{
      const q=quote(w,p,site,k);
      return row(GOODS[k].name,'Stall '+q.stock+' · You '+p.bag[k],
        act({kind:'deal',site,day:w.day,key:k,side:'buy',price:q.buy},'Buy '+q.buy,{disabled:q.stock<1||p.bag.coin<q.buy})+
        act({kind:'deal',site,day:w.day,key:k,side:'sell',price:q.sell},'Sell '+q.sell,{disabled:!p.bag[k]||q.coin<q.sell}));
    }).join('');
}
function offersPage(app){
  const {w,p,room}=app,site=siteAt(p),posted=w.offers.some(o=>o.owner===p.id);
  if(!room)return hint('Start a private party from the title to offer goods to friends.')+nav('market','Trade locally');
  const options=(keys,selected)=>keys.map(k=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+GOODS[k].name+' · '+p.bag[k]+'</option>').join('');
  const trade=TRADE_SITES.includes(site);
  const pieces=p.gear.filter(g=>!Object.values(p.worn).includes(g.id));
  return top(app)+hint('Both sides trade at the same stall. Posted goods stay here until bought, withdrawn or returned after two dawns.')+
    (w.offers.length?w.offers.map(o=>row(w.players[o.owner].title+' · '+PLACES[o.site].name,
      (o.piece?saleName(o.piece):formatGoods({[o.key]:o.count}))+' for '+formatGoods({[o.want]:o.amount}),
      o.owner===p.id?act({kind:'withdraw',id:o.id},'Withdraw'):site!==o.site?jump(o.site):act({kind:'accept',id:o.id},
        o.piece?'Buy · '+o.amount:'Trade',{disabled:p.bag[o.want]<o.amount||o.piece&&packSize(w,p)>=24}))).join(''):hint('No offers yet.'))+
    (!posted&&trade?heading('Post an exchange')+
      '<div class="tradeForm"><label>Give<select id="giveItem">'+options(goods,'wood')+'</select></label><label>Units<input id="giveCount" type="number" value="1" min="1" max="20"></label>'+
      '<label>Receive<select id="wantItem">'+options([...goods,'coin'],'coin')+'</select></label><label>Units<input id="wantCount" type="number" value="4" min="1" max="100"></label></div>'+
      btn('offer','Post at '+esc(PLACES[site].name),{css:'mainBtn'})+
      heading('Sell a piece of equipment')+
      (pieces.length?
        hint('The buyer keeps the maker’s mark, condition, orbs and last four bills of sale. One pack slot stays reserved until sold.')+
        '<div class="tradeForm"><label>Piece<select id="pieceId">'+pieces.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name+' · '+item.wear+'% · '+item.id)+'</option>').join('')+
        '</select></label><label>Crowns<input id="price" type="number" min="1" max="100" value="12"></label></div>'+
        btn('list','List equipment',{css:'accent'}):nav('pack','Unequip a piece first')):!trade?nav('market','Find a market'):'');
}
function partyPage(app){
  const {w,p,room}=app;
  if(!room)return '<p class="lead">This is a solo household.</p>'+hint('Create a private party from the title to meet up to five friends. Campaign decisions stay personal. Inventions, markets and works are shared.')+
    btn('exit','Save and return to title',{icon:'go'});
  return '<div class="partyCode"><span class="kicker">Invite only</span><strong>'+esc(displayCode(room.code))+'</strong>'+btn('share','Copy invite',{icon:'copy'})+'</div>'+
    restNotice(w,p,restStatus(w,p))+
    hint('Send the link only to people you trust. A seat stays on this browser. The server keeps this valley for 30 days after the last visit.')+
    Object.values(w.players).map(q=>{
      const me=q.id===p.id;
      const status=me?'You':!q.online?'Away':q.health<=0?'Needs aid':activeSite(w,q);
      const ready=q.sleepUntil>w.tick?' · Ready to rest':q.ready?.until>w.tick?' · Ready for '+TRIALS[q.ready.id].name:'';
      const following=app.pin===q.id;
      const stop=following?btn('pin','Stop tracking',{value:'',icon:'x'}):'';
      const far=distance(q,p)>6;
      const find=!me&&q.online&&far&&!following?btn('track','Find',{value:q.id,icon:'compass'}):'';
      // Only the invitation requires standing together. Archers can
      // call off a bout while keeping their distance.
      const action=p.duel===q.id?act({kind:'duel',id:'leave'},'End bout'):
        me||!q.online||far||peaceful(w)||w.trial||p.duel||q.duel?'':
        act({kind:'duel',id:q.id},q.invite?.to===p.id&&q.invite.until>w.tick?'Accept bout':'Invite to bout');
      return row(q.title,status+ready,stop+find+action);
    }).join('')+
    '<div class="line">'+nav('trials')+nav('offers')+btn('exit','Leave party',{icon:'leave'})+'</div>';
}
const renderers={pause:pausePage,map:chartPage,pack:packPage,craft:craftPage,skills:skillsPage,tech:techPage,camp:campPage,
  mill:sluicePage,prices:pricePage,market:marketPage,offers:offersPage,party:partyPage,journal:journalPage,history:historyPage,family:familyPage,trials:trialsPage,
  workshops:workshopsPage,crew:crewPage,quay:quayPage,options:preferences,help:fieldGuide,talk:talkPage};
// A short screen can end exactly between two choices. Count all of them in
// the speaker row while there is more to read, and offer a single jump.
let watchChoices;
function revealChoices(host){
  const list=host.querySelector('.choices'),row=host.querySelector('.dialogTop');
  const count=list?.children.length;
  if(!row||!count)return;
  const control=document.createElement('button'),scroll=host.querySelector('.scroll');
  control.type='button';control.className='choiceIndex';control.hidden=true;
  control.textContent=count+(count===1?' choice ↓':' choices ↓');
  list.id='conversationChoices';
  control.setAttribute('aria-controls',list.id);
  row.lastElementChild.before(control);
  const update=()=>{
    const bottom=list.getBoundingClientRect().bottom,edge=scroll.getBoundingClientRect().bottom;
    control.hidden=bottom<=edge+1;
  };
  control.addEventListener('click',()=>{
    scroll.scrollTop+=list.getBoundingClientRect().top-scroll.getBoundingClientRect().top-7;
    list.tabIndex=-1;
    list.focus({preventScroll:true});
  });
  scroll.addEventListener('scroll',update,{passive:true});
  watchChoices=new ResizeObserver(update);
  watchChoices.observe(scroll);watchChoices.observe(list);
  update();
}
export function renderPanel(app,keep=false){
  const {panel,w,p}=app,host=document.getElementById('panel'),veil=document.getElementById('veil');
  clearFilm();watchChoices?.disconnect();watchChoices=null;
  if(!panel){host.hidden=veil.hidden=true;host.replaceChildren();return;}
  const old=keep?host.querySelector('.scroll')?.scrollTop||0:0;
  const page=panel.page,navsFor=navs.find(t=>t.includes(page)),talk=page==='talk';
  host.hidden=veil.hidden=false;
  host.dataset.page=page;veil.dataset.page=page;
  if(photographic(page))return renderField(app,host);
  const [ic,label]=pages[page],site=hallAt(p.x);
  const title=page==='map'&&atSea(p.x)?'The Straits':page==='map'&&site?HALLS[site].name:label;
  const tabs=navsFor?'<nav class="tabs">'+navsFor.map(n=>btn('panel',esc(pages[n][1]),{value:n,active:n===page})).join('')+'</nav>':'';
  const head=talk?'':'<div class="panelHead">'+(page!=='pause'?symbol('panel','menu','All pages','pause'):icon('compass',26))+
    '<h2 id="heading">'+esc(title)+'</h2>'+symbol('close','x','Close')+'</div>'+tabs;
  host.innerHTML=head+'<div class="scroll">'+renderers[page](app)+'</div>';
  host.querySelector('.scroll').scrollTop=old;
  if(page==='journal'||page==='family')paintPeople(host,w,p);
  if(page==='map'&&site)hallChart(host.querySelector('canvas'),w,p,currentGoal(w,p,null,app.roomMark),id=>{
    app.roomMark=id;
    renderPanel(app,true);
  });
  else if(page==='map'&&atSea(p.x))seaChart(host.querySelector('canvas'),w,p,currentGoal(w,p,app.pin),panel.selected||courseFor(w,p).id,id=>{panel.selected=id;renderPanel(app,true);});
  else if(page==='map')atlas(host.querySelector('canvas'),w,p,currentGoal(w,p,app.pin),panel.selected,id=>{panel.selected=id;renderPanel(app,true);});
  if(!keep)host.querySelector('button')?.focus({preventScroll:true});
  if(talk){
    if(panel.npc&&panel.npc!=='home'){
      const bar=host.querySelector('.dialogTop');
      if(bar){
        const close=(panel.frame??app.settings.get('talkFrame'))==='close';
        bar.lastElementChild.insertAdjacentHTML('beforebegin',
          symbol('lookAt','eye',close?'Show surroundings':'Look closer',close?'medium':'close'));
      }
    }
    panel.line=host.querySelector('.speech')?.textContent||'';
    revealChoices(host);
  }
}
