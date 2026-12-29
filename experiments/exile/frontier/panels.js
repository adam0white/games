import { button as btn, icon, symbol, esc, key } from './icons.js';
import { PLACES, siteAt, distance, bearing } from './valley.js';
import { activeSite, currentGoal, missionPin } from './wayfinding.js';
import { nearbyList, syncNearby } from './field-list.js';
import { surveyGoal, weatherFor } from './survey.js';
import { TRIALS, trialQuote, trialGoal, trialStart, trialBlock, secondsLeft } from './challenges.js';
import { conversation, entries as missions, speaker } from './story/treaty.js';
import { openWork, contractGoal } from './contracts.js';
import { fieldAvailable, bellCost, census } from './sounder.js';
import { CAMPAIGNS, cast, family, timeline, benefits } from './story/index.js';
import { TRADE_SITES, response, deliveryStock } from './economy.js';
import { ORBS, orbFor, sales, socketCost } from './orbs.js';
import { packSize, available, GOODS, goods, level, xpAt, equipped, needsForge, skill, hand, itemSpec, originOf, funds, formatGoods, RECIPES, TECH,
  SKILLS, PATHS, WORKS, buildQuote, recipeQuote, knows } from './progress.js';
import { gone, unavailable } from './absence.js';
import { context, farmState, repairCost, nearby, byWorker, byRecord } from './life.js';
import { HZ, peaceful, players, clockText } from './mechanics.js';
import { marshBellPanel } from './bell-house.js';
import { newsPage, worldHistory } from './valley-news.js';
import { dawnLetter } from './dawn-letter.js';
import { frame, pages, nav, today } from './folio.js';
import { packPage } from './inventory.js';
import { illustrate } from './goods-art.js';
import { preferences, fieldGuide } from './front.js';
import { displayCode } from './room.js';
import { GUILDS } from './guilds.js';
import { roadTalk, cargoLine, sleepingPage, passingTalk, unavailablePage } from './road-talk.js';
import { schedule, marker as tradePin } from './wayfarers.js';
import { appeal } from './errands.js';
import { restStatus, sheltered, granaryShare } from './simulation.js';
import { atSea, seaAt, ISLANDS } from './tidewater.js';
import { courseFor, dockAt, withinLine, meetingAt, aboard, joinable, windAt } from './navigation.js';
import { seaChart } from './sea-chart.js';
import { seaVisit, seaGoal } from './story/straits.js';
import { onDuty, coastClerk, wakeAt, urgentTopics, urgent } from './attendance.js';
import { clockAt } from './workdays.js';
import { shiftNote } from './shifts.js';
import { portLedger } from './coast.js';
import { angle } from './sailing-guide.js';
import { hallAt } from './valley.js';
import { hallChart } from './hall-chart.js';
import { HALLS, peal, markName, nearStation, lostWorker } from './vaults.js';
import { pricePage, marketPage } from './stall.js';
import { sluicePage } from './sluice.js';
import { tree, switchView } from './learning-view.js';
import { mapReading, overland } from './overland.js';
import { atlas } from './chart.js';
import { photographic, renderField, clearFilm } from './album.js';
import { miniature, paintPeople } from './miniatures.js';

const jump=(site,label)=>btn('place',esc(label||PLACES[site].name),{icon:'marker',value:site});
const act=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const heading=text=>'<h3>'+esc(text)+'</h3>';
const row=(title,desc,tools='',css='')=>'<div class="row '+css+'"><div><b>'+esc(title)+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</div><div class="line">'+tools+'</div></div>';
const tokens=(bag,cost)=>'<div class="tokens">'+Object.entries(cost||{}).map(([k,n])=>'<span class="'+((bag[k]||0)<n?'short':'')+'">'+n+' '+esc(GOODS[k]?.name||k)+'</span>').join('')+'</div>';
function insideChart(app,site){
  const {w,p,roomMark}=app,goal=currentGoal(w,p,null,roomMark);
  const h=w.halls[site],story=HALLS[site];
  const mark=(id)=>btn('roomMark',markName(id),{value:id,active:id===roomMark});
  const stages=h?peal(w.seed,site):[];
  const line=h&&onDuty(w,site==='mine'?'ferrin':'sedge')?.task==='fish';
  const lost=h&&lostWorker(w,site);
  const details=h?
    hint(lost&&!h.rescued?story.person+' died in the refuge. The bells still open the archive.':
      h.rescued&&unavailable(w,site==='mine'?'ferrin':'sedge')?story.person+' is resting after the rescue.':
      h.rescued?story.person+' · “'+story.words+'”':
      (line?story.person+' is checking the eel line in the refuge drain.':'Find '+story.person+' in the refuge.')+
      ' Give 1 flatbread, use 1 salve or guide them out for 32 stamina.')+
    heading('The bell order')+
    hint(stages.map(id=>markName(id)+(h.lit.includes(id)?' ✓':'')).join(' → ')+'. A false note resets the sequence.')+
    '<div class="line">'+[...stages,...lost&&!h.rescued?[]:['worker'],'relic'].map(mark).join('')+'</div>'+
    (p.artifacts.includes(site)?hint(story.token+' · '+story.ending):hint('The brass clock holds the record. Sound each bell in turn to open it.'))
    :hint('Visit your household chest, cook by the fire or rest in your own bed.')+
    '<div class="line">'+['rest','storage','craft'].map(mark).join('')+'</div>';
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Floor plan. Tap a mark to follow the route."></canvas></div><div>'+
    '<p class="lead">'+esc(story.subtitle)+'</p>'+hint(goal.text+' · '+Math.round(goal.meters??distance(goal.point,p))+' m')+
    '<div class="line">'+btn('roomMark','Path outside',{value:'exit',icon:'leave',css:'mainBtn'})+
    (roomMark?btn('roomMark','Follow story',{value:''}):'')+'</div>'+details+
    hint('Select a mark to follow it. The red line shows a route. Blue arrow · You. Red arrows · Friends.')+'</div></div>';
}
const courseLine=(p,to)=>'Direct bearing · '+angle(bearing(p.aboard?p:seaAt(p.x,p.z)?.launch||p,to.launch));
function windLine(w,p){
  const weather=windAt(w,p);
  return 'Wind toward '+angle(weather.yaw)+' · '+weather.wind.toFixed(1)+' m/s.';
}
function drawSea(app,host){
  const {w,p,panel}=app;
  panel.chartTick=w.tick;
  seaChart(host.querySelector('canvas'),w,p,currentGoal(w,p,app.pin),panel.selected||courseFor(w,p).id,id=>{
    panel.selected=id;renderPanel(app,true);
  });
}
// A room keeps moving while its menus are open. Touch only the readings so
// a passenger can choose an island while the helm is turning the boat.
export function syncPanelReadings(app,host){
  const {w,p,panel}=app;
  const set=(selector,text)=>{
    const el=host.querySelector(selector);
    if(el&&el.textContent!==text)el.textContent=text;
  };
  set('time[data-clock]',clockText(w));
  if(atSea(p.x))set('[data-location]',activeSite(w,p));
  if(panel.page!=='map')return;
  if(panel.nearbyTick==null||w.tick<panel.nearbyTick||w.tick-panel.nearbyTick>=HZ/4){
    panel.nearbyTick=w.tick;
    syncNearby(w,p,host);
  }
  if(!atSea(p.x)||w.tick-panel.chartTick<HZ/2)return;
  set('[data-bearing]',courseLine(p,ISLANDS[panel.selected]||courseFor(w,p)));
  set('[data-wind]',windLine(w,p));
  drawSea(app,host);
}
function crossingPage(app){
  const {w,p,panel}=app,to=ISLANDS[panel.selected]||courseFor(w,p),from=dockAt(p);
  const here=!p.aboard&&seaAt(p.x,p.z);
  const goal=seaGoal(w,p);
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Chart of the Straits. Select a quay or choose an island from the list."></canvas></div><div>'+
    '<select aria-label="Choose an island" id="destination">'+Object.values(ISLANDS).map(i=>
      '<option '+(to===i?'selected':'')+' value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select>'+
    '<div><div class="kicker">'+(w.signals.includes(to.id)?'Signal lit':'Signal dark')+' · '+(p.coasts.includes(to.id)?'Visited':'Uncharted')+'</div>'+
    '<h3>'+esc(to.name)+'</h3>'+hint(to.description)+'</div>'+
    (here===to?hint('You are here. Follow the pale trail between the pier and the station.'):
      '<div class="line"><b data-bearing>'+courseLine(p,to)+'</b>'+
      act({kind:'course',id:to.id},'Set course',{icon:'compass',css:'mainBtn'})+'</div>')+
    '<p class="small"><span data-wind>'+windLine(w,p)+'</span> The chart gives sailing distance. Pale water marks shoals.</p>'+
    '<div class="line">'+(p.aboard?nav('crew','Sailing orders'):from?nav('quay','Boats and freight'):'')+nav('journal')+'</div>'+
    '<div><b>'+esc(goal.title)+'</b>'+hint(goal.text)+'</div>'+
    hint('For the valley, take the free ferry from South Roads. It sails at all hours.')+'</div></div>';
}
function shiftLine(w,id){
  const r=onDuty(w,id);
  if(r?.deceased)return '';
  if(r?.supper)return hint(r.status+' by '+clockAt(w,r.until)+'.'+(r.ready?' Berth ready · +1 crown on the next delivery here.':''));
  if(r?.ready)return hint('Berth ready · +1 crown on the next delivery here.');
  const note=shiftNote(w,id);
  if(note)return hint(note);
  return r?.task||r?.finished?hint(r.status):'';
}
function deliveryFee(book,job){
  const receipt=book.payout?[book.payout+' crowns',book.bonus?'1 commission':'',book.berth?'1 for the prepared berth':''].filter(Boolean):[];
  const price=receipt.length?receipt[0]+(receipt.length>1?' including '+receipt.slice(1).join(' and '):''):
    job.fee+' crowns reserved'+(book.bonus?' plus possible commission':'');
  return price+(book.extra?' and a flatbread':'');
}
function seaEntry(w,p){
  const goal=seaGoal(w,p);
  return '<article class="entry '+(goal.done?'settled':'')+'"><div class="kicker">'+icon('sail',16)+' The Straits · '+
    p.coasts.length+'/5 islands · '+w.signals.length+' signals</div><h3>'+esc(goal.title)+'</h3><p>'+esc(goal.text)+'</p>'+
    (p.cargo?hint('A sealed crate for '+ISLANDS[p.cargo.to].name+' · '+p.cargo.fee+' crowns reserved. It passes to your successor.'):'')+
    (atSea(p.x)?'<div class="line">'+nav('map','Chart')+(p.aboard?nav('crew'):dockAt(p)?nav('quay'):'')+'</div>':
      hint('A cutter came back with no salt on board. Five accounts survive. Take the free ferry from Long Quay to find out why.')+jump('harbour','Find Long Quay'))+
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
    (p.cargo?hint('Crate · '+ISLANDS[p.cargo.to].name+' · '+p.cargo.fee+' crowns reserved.'):'')+
    (helm?people.slice(1).map(x=>row(x.title,x.health>0?'Crew':'Needs help',
      act({kind:'offerHelm',id:boat.offer===x.id?p.id:x.id},boat.offer===x.id?'Withdraw offer':'Offer helm',{disabled:x.health<=0}))).join(''):'')+
    (people.length===1?joinList(w,p):'')+
    row('Request a tow','Return alone to '+rescuer.name+'. Keep your pack and any sealed cargo.',
      act({kind:'tow',id:rescuer.id},'Return to '+esc(rescuer.name)));
}
function ferryPage({w,p,room}){
  if(siteAt(p)!=='harbour')return hint('Meet the packet boat at Long Quay.')+jump('harbour');
  return '<section class="ferry"><div class="kicker">Across the Straits</div><h3>Long Quay to South Roads</h3>'+
    '<p>The packet boat takes you to the islands for free. You arrive at once with your pack.</p>'+
    (room?hint('Each player boards separately.'):'')+
    hint('For the free return trip, open Boats and freight at the same pier in South Roads.')+
    '<div class="line">'+act({kind:'passage'},'Board now',{icon:'sail',css:'mainBtn'})+btn('close','Stay here')+'</div></section>'+
    '<article class="entry"><div class="kicker">Beyond the pier</div><h3>The Last Sounding</h3>'+
    '<p>A cutter returned empty. Five island records trace the missing salt. Start with the customs roll at South Roads.</p></article>';
}
function quayPage(app){
  const {w,p}=app,i=dockAt(p);
  if(p.aboard)return crewPage(app);
  if(!i)return hint('Follow the path down to the pier.')+nav('map','Chart');
  const id=i.id,book=portLedger(w,p,id),run=book.run,cargo=book.cargo;
  const order=(method,fields,label,opts)=>act({kind:'quaytrade',id,method,...fields},label,opts);
  const bill=cargo?{day:cargo.day,from:cargo.from}:null;
  const fee=job=>deliveryFee(book,job);
  return '<h3>'+esc(i.name)+'</h3>'+
    '<div class="line">'+act({kind:'sail',id},'Take the helm',{icon:'sail',css:'mainBtn'})+
    nav('map','Chart')+(id==='roads'?act({kind:'packet',id},'Free ferry to Long Quay · instant',{icon:'anchor'}):'')+'</div>'+
    joinList(w,p)+hint('Hold forward to sail. Crews of up to six share the boat. Take the ferry from South Roads to return to the valley.')+
    heading('Freight office')+
    (cargo?row('Crate for '+ISLANDS[cargo.to].name,fee(cargo)+' on delivery',
      id===cargo.to?order('deliver',{...bill,price:book.payout},'Deliver',{css:'mainBtn'}):id===cargo.from?order('return',bill,'Give back'):
      act({kind:'course',id:cargo.to},'Set course')):
      row('To '+ISLANDS[run.to].name,book.open?'A sealed crate of '+GOODS[run.key].name.toLowerCase()+' for '+fee(run)+'. No deposit.':
        'Orders resume when the quay has stock and a buyer.',
        order('load',{day:w.day,to:run.to},'Load',{icon:'pack',disabled:!book.open})))+
    heading('Quayside stall')+(onDuty(w,coastClerk(id))?.supper?shiftLine(w,coastClerk(id)):'')+
    book.items.map(item=>row(GOODS[item.key].name+' · '+item.n,item.local?'Local':'Imported',
      order('buy',{key:item.key,price:item.price},'Buy · '+item.price,{icon:'coin',disabled:!item.n||p.bag.coin<item.price}))).join('');
}
function soundingPage(app){
  const {w,p,panel}=app,site=panel.island;
  const d=meetingAt(p)?.id===site&&seaVisit(w,p,site);
  if(!d)return '<h2 id="heading">Follow the path</h2>'+hint('Reach the station to read the account.')+btn('close','Back');
  if(unavailable(w,coastClerk(site))){
    const rest=restStatus(w,p);
    return '<h2 id="heading">'+esc(d.speaker)+' is resting</h2>'+hint('Try again later. You can still use the pier.')+
      restNotice(w,p,rest)+'<div class="line">'+nav('map','Chart')+(rest?'':restButton(w,p))+btn('close','Leave')+'</div>';
  }
  const wake=wakeAt(w,coastClerk(site));
  if(wake&&!panel.reply)return sleepingPage(app,d.speaker,wake,nav('map','Chart'));
  const paper=gone(w,coastClerk(site));
  if(paper)panel.npc=null;
  panel.mood=panel.reply?.ending?'welcome':'attentive';
  const t=panel.reply,head='<div class="dialogTop"><div class="kicker">'+esc(d.speaker)+' · '+esc(ISLANDS[site].name)+'</div>'+symbol('close','x','Leave station')+'</div>';
  if(t)return head+'<h2 id="heading">'+esc(t.title)+'</h2>'+(wake||paper?'<p>':'<p class="speech">')+esc(t.message)+'</p>'+
    '<div class="line">'+(wake?'':btn('reply','Continue',{icon:'book'}))+nav('map','Chart')+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  const rest=restStatus(w,p);
  return head+'<h2 id="heading">'+esc(d.title)+'</h2>'+(paper?'<p>':'<p class="speech">')+esc(d.text)+'</p>'+shiftLine(w,coastClerk(site))+
    '<div class="choices">'+d.choices.map((c,n)=>act({kind:'straits',id:site,choice:c.id},
      '<span class="ordinal">'+(n+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
      (c.disabled?'<em>'+esc(c.disabled)+'</em>':tokens(p.bag,c.cost))+'</span>',{disabled:!!c.disabled})).join('')+'</div>'+
    restNotice(w,p,rest)+
    '<div class="line">'+nav('map','Chart')+(rest?'':restButton(w,p))+btn('close','Leave',{icon:'go'})+'</div>';
}
function chartPage(app,reading){
  if(atSea(app.p.x))return crossingPage(app)+nearbyList(app.w,app.p);
  const indoors=hallAt(app.p.x);
  if(indoors)return insideChart(app,indoors)+nearbyList(app.w,app.p);
  return overland(app,reading);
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
  const wait=present&&(!q.held||q.due!==w.day+1)&&wakeAt(w,q.npc);
  const paused=unavailable(w,q.npc);
  const order=(action,label,opt={},extra={})=>act({kind:'contract',action,npc:q.npc,id:q.serial,...extra},label,opt);
  const place=present&&!npc?btn('talk','Visit '+esc(q.name),{value:q.npc,icon:'talk'}):
    btn('pin','Track delivery',{value:'agreement',icon:'compass'});
  const collect=q.held?order('deliver','Hand over goods',{icon:'basket',disabled:deliveryStock(p,q.site,q.key)<q.units,css:'mainBtn'}):
    order('sign','Agree · '+q.wage,{icon:'coin',css:'mainBtn'},{price:q.wage})+
    order('raise','Ask for '+q.raise,{icon:'coin'},{price:q.raise});
  return '<article class="entry"><div class="kicker">'+(q.held?'Purse set aside':'Unsigned offer')+
    ' · '+esc(PLACES[q.site].name)+'</div><h3>'+esc(job.title)+'</h3><p>'+
    esc(formatGoods({[q.key]:q.units})+' · Eligible '+deliveryStock(p,q.site,q.key))+' · Before dawn on day '+q.due+'</p>'+
    (!paused&&w.postTraffic?.[q.npc]?.point?hint(q.name+' is away. Wait at '+PLACES[q.site].name+'.'):'')+
    (p.bought[q.site+'/'+q.key]?hint('Supplies bought at this stall today don’t count. Bring them from elsewhere.'):'')+
    hint(paused&&q.held?'No penalty if '+q.name+' is still resting at the deadline. Giving notice costs trust.':
      q.held?'The market is holding your pay. Giving notice costs less trust than failing to show.':
      'Asking for more replaces the offer. If they agree, you both commit. If they refuse, the job closes.')+
    '<div class="line">'+(paused?hint(q.name+' is resting. Try again later.'):wait?hint(q.name+' is asleep. Try around '+clockAt(w,wait)+'.'):present?collect:place)+order('release',q.held?'Give notice':'Pass',{icon:'x'})+'</div></article>';
}
const fold=(id,title,body,open=false)=>body?'<details class="notebook" data-fold="'+id+'"'+(open?' open':'')+
  '><summary>'+esc(title)+'</summary>'+body+'</details>':'';

function journalPage(app){
  const {w,p}=app,entries=missions(w,p,context(w,p));
  const sea=atSea(p.x)||siteAt(p)==='harbour';
  const active=entries.filter(q=>!q.done);
  const local=q=>!!q.npc&&(q.record?byRecord(w,p,q.npc):nearby(w,p,q.npc));
  const chosen=active.find(q=>missionPin(p,q)===app.pin);
  const lead=chosen||active.find(q=>!q.optional)||active[0];
  function entry(q){
    const site=PLACES[q.site],who=q.npc==='home'?'Household':(speaker(w,q.npc)||cast(p.story).find(c=>c.id===q.npc))?.name;
    const here=local(q);
    const target=q.site?btn('pin',here?'Follow':esc((who&&!q.record?who+' · ':'')+site.name),{value:missionPin(p,q),icon:'marker',active:app.pin===missionPin(p,q)}):'';
    const wake=here&&wakeAt(w,q.npc);
    const call=wake&&urgentTopics(w,p,q.npc).includes(q.topic||q.id);
    const speak=!here?'':unavailable(w,q.npc)?hint(esc(who)+' is resting. Try again later.'):wake&&!call?hint(esc(who)+' is asleep. Try around '+clockAt(w,wake)+'.'):
      btn('mission',q.record?'Read the record':q.npc==='home'?'Open chest':(call?'Call ':'Speak to ')+esc(who),{value:missionPin(p,q),icon:q.record?'book':'talk',css:'mainBtn'});
    return '<article class="entry '+(q.done?'settled':q===lead?'leadQuest':'')+'">'+
      (!q.done&&!q.record&&q.npc&&q.npc!=='home'&&who?miniature(q.npc):'')+'<div class="kicker">'+
      (q.done?icon('check',14)+' Settled':q===chosen?'Following':q.campaign&&q.campaign!==q.title?esc(q.campaign):'On the road')+'</div>'+
      '<h3>'+esc(q.title)+'</h3><p>'+esc(q.text)+'</p>'+(!q.done?'<div class="line">'+speak+target+'</div>':'')+'</article>';
  }
  const head=(trialGoal(w,p)?nav('trials','Challenge in progress'):'')+workPage(w,p,null)+
    (sea?seaEntry(w,p):'')+(lead?entry(lead):'');
  if(!p.story.opening&&!sea)return head+'<div class="line">'+nav('help','How to play')+nav('outlook','Valley news')+'</div>';
  // Put someone standing in front of you above a distant main quest.
  const following=active.filter(q=>q!==lead);
  const nearbyEntries=following.filter(local);
  const distant=following.filter(q=>!local(q));
  const main=[...nearbyEntries,...distant.filter(q=>!q.optional)];
  const optional=distant.filter(q=>q.optional);
  const settled=entries.filter(q=>q.done);
  const below=['mine','ruins'].map(site=>{
    const tale=HALLS[site],found=p.artifacts.includes(site),state=w.halls[site];
    const id=site==='mine'?'ferrin':'sedge',duty=onDuty(w,id);
    const lost=lostWorker(w,site);
    const work=shiftNote(w,id)||(site==='mine'?'Ferrin can send 1 iron to Cinder Mine after a shift.':'Sedge can send 1 rope to Bell Ferry after a shift.');
    return '<article class="entry '+(found&&(state.rescued||lost)?'settled':'')+'"><div class="kicker">'+esc(tale.name)+'</div>'+
      heading(tale.subtitle)+(lost&&!state.rescued?hint(tale.person+' died in the refuge.'):
      state.rescued&&unavailable(w,id)?hint(tale.person+' is resting after the rescue.'):
      state.rescued?'<p>“'+esc(tale.words)+'” — '+tale.person+'</p>'+
      hint(lost?tale.person+' died after the rescue.':duty?work:site==='mine'?'Ferrin sends iron to the mine market each dawn.':'Sedge supplies rope to the crossing at dawn.'):
      hint(hallAt(p.x)===site&&duty?.task==='fish'?tale.person+' is fishing the refuge drain for supper. You can still help.':
        'The last person down saw '+tale.person+' near the refuge.'))+
      (found?hint(tale.token+' · '+tale.ending):hint('Open the brass clock for a record of the flood.'))+
      (hallAt(p.x)?nav('map','Floor plan'):btn('pin','Find the entrance',{value:'door-'+site,icon:'compass'}))+'</article>';
  }).join('');
  return head+main.slice(0,2).map(entry).join('')+
    (!active.some(q=>!q.optional)?row('Charters settled','Keep governing or name a successor at the chest.',nav('family','Household')):'')+
    fold('elsewhere','More quests · '+(main.slice(2).length+optional.length),main.slice(2).concat(optional).map(entry).join(''))+
    (sea?'':fold('sail','The Straits · Five islands',seaEntry(w,p)))+
    fold('ridge','Mountain survey',surveyPage(w,p),app.pin==='survey')+
    fold('deep','Below the valley',below,!!hallAt(p.x))+
    fold('prints','Wildlife',fieldBook(w,p),!!app.pin?.startsWith('sow'))+
    fold('settled','Settled · '+settled.length,settled.map(entry).join(''))+
    '<div class="line">'+nav('album','Field album')+nav('trials')+'</div>';
}
function familyPage(app){
  const {w,p}=app,f=family(p.story);
  const summary=Object.entries(benefits(p.story)).filter(([,n])=>n>0).map(([k,n])=>'+'+n+' '+k).join(' · ');
  return '<p class="lead">'+esc(f.name)+' · '+f.age+' years old'+(f.generation>1?' · Generation '+f.generation:'')+'</p>'+
    hint([f.partner?(gone(w,p.story.partner)?'Late spouse · ':'Married to ')+f.partner:f.court&&!gone(w,p.story.court)?'Courting '+f.court:'',f.heir?'Nominated · '+f.heir:'',f.legacy,f.relic].filter(Boolean).join(' · ')||'You play as '+f.name+'. Your neighbours choose their own work.')+
    (summary?hint(summary):'')+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):jump('camp','Find the chest by the west tent'))+
    (f.table&&!gone(w,f.table.npc)?row(f.table.title,f.table.text,nearby(w,p,f.table.npc)&&!unavailable(w,f.table.npc)?
      btn('table','Visit',{value:f.table.npc,icon:'talk'}):jump(f.table.site)):'')+
    heading('People')+f.people.map(q=>gone(w,q.id)?
      '<article class="entry"><b>'+esc(q.name)+'</b> · '+esc(q.role)+hint(q.relation==='Late spouse'?'In memory · Late spouse':'In memory')+'</article>':'<article class="entry resident">'+
      btn('likeness',miniature(q.id),{title:'Portrait of '+q.name,value:q.id,css:'likeness',active:app.panel.person===q.id})+
      '<div><div class="kicker">'+esc(q.role)+' · '+q.age+'</div><h3>'+esc(q.name)+'</h3>'+
      '<small>'+esc(q.relation)+'</small><p>'+esc(q.text)+'</p>'+hint(q.hint)+
      '<div class="line">'+jump(q.site)+(unavailable(w,q.id)?hint('Resting · try later'):nearby(w,p,q.id)?btn('talk','Visit',{value:q.id}):'')+'</div></div></article>').join('')+
    (f.lineage.length?heading('Lineage')+f.lineage.map(g=>row('Generation '+g.generation,g.name+' ('+g.age+')'+(g.partner?(g.late?' and the late ':' and ')+g.partner+' ('+g.partnerAge+')':'')+' · succeeded by '+g.heir)).join(''):'');
}
function morningPost(w,p){
  const note=dawnLetter(w,p);
  if(!note)return '';
  const {day,npc,name,site,subject,body}=note;
  const visit=nearby(w,p,npc)
    ? btn('personal','Talk to '+esc(name)+' · Personal',{icon:'talk',value:npc})
    : jump(site,'Find '+name+' at '+PLACES[site].name+' · Personal');
  return '<details class="remember letter" data-fold="letter-'+day+'-'+esc(npc)+'"><summary><span>'+
    icon('letter',16)+' Day '+day+' · From '+esc(name)+'</span><b>'+esc(subject)+'</b></summary><p>'+
    esc(body)+'</p><div class="line">'+visit+'</div></details>';
}
function historyPage(app){
  const {w,p}=app;
  return morningPost(w,p)+worldHistory(w,p)+'<h3>Your story</h3>'+
    (timeline(p.story).map((q,i)=>'<details class="remember" data-fold="memory-'+i+'"'+(i===0?' open':'')+'><summary><span>'+
      (p.story.generation>1?'Generation '+q.generation+' · ':'')+'Day '+q.day+' · '+esc(q.speaker)+'</span>'+esc(q.title)+'</summary><p>'+esc(q.text)+'</p></details>').join('')||hint(gone(app.w,'mara')?'Read the cart ledger by the fire.':'Meet Mara at the fire to begin.'))+
    (p.lastPact?hint('Last agreement · Day '+p.lastPact.day+' · '+esc(p.lastPact.who)+' · '+
      ({kept:'Delivered for '+p.lastPact.amount+' crowns',declined:'Higher price refused',late:'Delivery missed',withdrawn:'Notice given',unsigned:'Left unsigned',closed:'Post closed · no debt',interrupted:'Buyer resting · no trust lost'})[p.lastPact.kind]):'')+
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
  if(app.panel.trade)return roadTalk(app);
  if(app.panel.island)return soundingPage(app);
  const {w,p,panel}=app,npc=panel.npc;
  if(gone(w,npc)){
    const who=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
    const top='<div class="dialogTop"><div class="kicker">Valley records</div>'+symbol('close','x','Close record')+'</div>';
    const exit=nav('journal','Quests')+btn('close','Leave',{icon:'go'});
    const t=panel.reply;
    if(t?.paper)return top+heading(t.title)+hint(t.message)+'<div class="line">'+exit+'</div>';
    const q=byRecord(w,p,npc)&&conversation(w,p,npc,context(w,p),panel.topic);
    if(!q)return top+heading((who?.name||'The resident')+' died')+exit;
    return top+'<h2 id="heading">'+esc(q.title)+'</h2>'+hint(who.name+' died. From the record at '+PLACES[who.site].name+'.')+
      '<p>'+esc(q.text).replace('\n\n','</p><p>')+'</p>'+
      (q.topics.length>1?'<nav class="topic">'+q.topics.map(a=>btn('topic',esc(a.label),{value:a.id,active:q.topic===a.id})).join('')+'</nav>':'')+
      '<div class="choices">'+q.choices.map(c=>act({kind:'choice',npc,choice:c.id},
        '<span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+(c.disabled?'<em>'+esc(c.disabled)+'</em>':tokens(p.bag,c.cost))+'</span>',
        {disabled:!!c.disabled})).join('')+'</div>';
  }
  if(unavailable(w,npc)){
    const who=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
    return unavailablePage(app,who?.name||'The speaker',nav('journal','Journal'));
  }
  if(w.postTraffic?.[npc]?.point){
    const who=cast(p.story).find(c=>c.id===npc);
    if(who)return passingTalk(app,who,byWorker(w,p,npc));
  }
  if(!nearby(w,p,npc))return '<p>Return to the speaker to continue.</p>'+btn('close','Return');
  const wake=wakeAt(w,npc),allowed=wake&&!panel.reply?urgentTopics(w,p,npc):null;
  const topic=allowed&&!allowed.includes(panel.topic)?allowed[0]:panel.topic;
  const d=conversation(w,p,npc,context(w,p),topic),r=npc!=='home'?response(w,p,npc):null;
  if(!d)return '<p>Return to the speaker to continue.</p>'+btn('close','Return');
  if(allowed&&!allowed.length)return sleepingPage(app,d.speaker,wake,nav('journal','Journal'));
  const office=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
  // Reviewing the papers opens the terms directly. Signing is a separate action.
  const t=panel.reply?.topic==='home'&&p.story.handover?null:panel.reply;
  panel.mood=expression(t?.topic||(topic==='assistance'&&r?'assistance':d.topic),t,p);
  const name=esc(d.speaker)+(office?' · '+esc(office.role):'');
  const head='<div class="dialogTop"><div class="kicker">'+name+'</div>'+symbol('close','x','End conversation')+'</div>';
  if(t){
    const reward=t.reward&&formatGoods(t.reward);
    const next=t.topic==='home'?(p.story.legacy?.letter?.open?'Read letter':'Household book'):'Keep talking';
    return head+'<h2 id="heading">'+esc(t.title||d.speaker)+'</h2>'+(wake||t.receipt?'<p>':'<p class="speech">')+esc(t.message)+'</p>'+
      (reward||t.xp?hint([reward,t.xp?'+'+t.xp+' XP':''].filter(Boolean).join(' · ')):'')+
      '<div class="line">'+(wake?'':btn('reply',next,{icon:t.topic==='home'?'book':'talk'}))+(t.topic==='opening'?nav('help','How to play'):nav('journal','Journal'))+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  }
  const help=topic==='assistance'&&r;
  const topics=[...d.topics,...r?[{id:'assistance',label:'Work'}]:[]].filter(q=>!allowed||allowed.includes(q.id));
  const choices=allowed?d.choices.filter(c=>urgent(w,p,npc,{kind:'choice',npc,choice:c.id})):d.choices;
  if(allowed&&!help&&!choices.length)return sleepingPage(app,d.speaker,wake,nav('journal','Journal'));
  const voting=d.topic==='treaty'&&npc==='oda'&&w.treaty?.members[p.id]&&!w.treaty.outcome&&w.day===w.treaty.start+3;
  const title=voting?'Your household’s vote':d.title;
  // A tab can name the dialogue itself. Keep distinct scene titles and
  // the vote heading, even when there are several topics.
  const namedBy=!help&&topics.length>1&&topics.find(q=>q.id===d.topic&&q.label===title);
  const tabs=topics.length>1?'<nav class="topic">'+topics.map(q=>{
    const label=q===namedBy?'<span id="heading">'+esc(q.label)+'</span>':esc(q.label);
    return btn('topic',label,{active:help?q.id==='assistance':d.topic===q.id,value:q.id});
  }).join('')+'</nav>':'';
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
      act({kind:'help',npc,method:'ask'},'Ask for '+esc(GOODS[r.product].name.toLowerCase()),{icon:'talk',disabled:r.met||!r.available||r.retryAt,css:r.agrees?'mainBtn':''})+
      '</div>'+(r.retryAt?'':hint('One loan per person each day.'))+workPage(w,p,npc);
  }
  const sceneHeading=namedBy?'':'<h2 id="heading">'+esc(title)+'</h2>';
  return head+tabs+sceneHeading+(wake?'<p>':'<p class="speech">')+esc(d.text)+'</p>'+shiftLine(w,npc)+
    '<div class="choices">'+choices.map((c,i)=>act({kind:'choice',npc,choice:c.id},
      '<span class="ordinal">'+(i+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
        (c.disabled?'<em>'+esc(c.disabled)+'</em>':tokens(p.bag,c.cost))+'</span>',
      {disabled:!!c.disabled,css:d.topic==='home'&&c.key==='sign'?'signTransfer':''})).join('')+'</div>'+
    (!choices.length?btn('close','Leave',{icon:'go'}):'');
}
function gearLabel(item){
  const spec=itemSpec(item);
  const perk=item.orb?.key==='ruins'?10:0;
  const effect=spec.slot==='hand'?(spec.damage+item.grade*3)+' damage · '+spec.reach+' m':
    ((spec.protection||0)+(spec.slot==='body'?item.grade:0))+' armour · '+(spec.warmth+perk)+' warmth';
  return item.wear?effect+' · '+item.wear+'% condition':'Broken · After repair · '+effect;
}
function saleName(g){
  return g.name+' · '+gearLabel(g)+(g.orb?' · '+ORBS[g.orb.key].name:'')+' · '+originOf(g)+' · '+g.id;
}
function gearPage(app){
  const {w,p,panel}=app;
  const listed=packSize(w,p)>p.gear.length;
  const category=panel.category||'all';
  const filters={all:'All',hand:'Hand',body:'Coat',back:'Cloak'};
  const pieces=p.gear.filter(q=>category==='all'||itemSpec(q).slot===category);
  const rows=pieces.map(item=>{
    const s=itemSpec(item),worn=p.worn[s.slot]===item.id,cost=repairCost(w,p,siteAt(p),item);
    const socket=orbFor(p,item),orb=item.orb&&ORBS[item.orb.key];
    const trade=TRADE_SITES.includes(siteAt(p));
    const other=equipped(p,s.slot);
    const compare=worn||!other?'':hint('Wearing '+other.name+' · '+gearLabel(other));
    const short=cost&&Object.fromEntries(Object.entries(cost).filter(([k,n])=>p.bag[k]<n).map(([k,n])=>[k,n-p.bag[k]]));
    const place=cost?act({kind:'repair',id:item.id,site:siteAt(p),price:cost.coin},'Repair · '+formatGoods(cost),{disabled:!funds(p.bag,cost)}):
      item.wear>=100?'':atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):nav('market','Nearest markets');
    const history=sales(item);
    const more=hint(originOf(item)+' · '+item.id)+history.map(hint).join('')+
      (short&&Object.keys(short).length?hint('Still need '+formatGoods(short)+'.'):'')+
      (item.wear<100&&!trade?hint('Repair at a valley market.'+(atSea(p.x)?' Take the free ferry from South Roads.':'')):'')+
      (orb?hint(orb.name+' fitted on day '+item.orb.day+' · '+orb.text):'')+
      (socket?hint(ORBS[socket].text+' Fit permanently at Greywood or Cinder Mine for 1 river glass and 1 iron.'):'')+
      '<div class="line">'+place+
      (socket?btn('fit','Fit '+esc(ORBS[socket].name),{value:item.id,disabled:!funds(p.bag,socketCost)||!['camp','mine'].includes(siteAt(p))}):'')+
      (!worn&&!orb?btn('salvage','Dismantle · +1 stone',{value:item.id,css:'faint'}):'')+
      (!worn&&app.room&&trade?nav('offers','Exchange'):'')+'</div>';
    return '<article class="kitPiece"><div class="line apart"><div><div class="kicker">'+icon(s.slot==='hand'?'sword':'shield',14)+' '+
      filters[s.slot]+(worn?' · Equipped':'')+'</div><b>'+esc(item.name)+(item.grade?' '+['','I','II','III','IV'][item.grade]:'')+'</b></div>'+
      act({kind:'equip',id:item.id},worn?'Unequip':!item.wear?'Broken':'Equip',{disabled:!worn&&!item.wear,css:worn?'':'accent'})+
      '</div>'+hint(gearLabel(item))+compare+
      fold('piece-'+item.id,item.wear<100?'Repair & history':socket?'Fit orb & history':history.length?'Trade history':'Details',more,
        !!history.length||!!socket||!item.wear)+'</article>';
  });
  const showOrbs=Object.keys(ORBS).some(k=>p.artifacts.includes(k)||p.fittings[k]);
  return '<div class="stockFilters" role="group" aria-label="Equipment">'+Object.entries(filters).map(([id,name])=>
    btn('goods',name,{value:id,active:category===id})).join('')+'</div>'+
    hint(packSize(w,p)+' / 24 pieces'+(listed?' · 1 listed':''))+
    (rows.join('')||row('Nothing here','Make a piece or learn a pattern.',nav('craft')))+
    (showOrbs?fold('orbs','Expedition orbs',Object.entries(ORBS).map(([k,o])=>row(o.name,p.fittings[k]?'Set in '+p.fittings[k]:
      (p.artifacts.includes(k)?'Ready to fit on a '+o.part:'Found at '+o.source)+' · '+o.text)).join('')):'');
}
function recipeCard(p,name,desc,cost,lock,tools){
  return '<article class="entry"><b>'+esc(name)+'</b>'+(desc?hint(desc):'')+
    '<div class="line apart">'+tokens(p.bag,cost)+tools+'</div>'+(lock?'<small>'+esc(lock)+'</small>':'')+'</article>';
}
function workshopsPage({w,p,panel,pin,room}){
  const focus=panel.trade??(p.trek?.trade||(pin?.startsWith('carrier-')?pin.slice(8):''));
  const roster=w.carriers.map(c=>({c,...schedule(w,c,p)}));
  // Two workshops can pass one another online. Keep each button in its row
  // until this page is closed or the traveller chooses a new focus.
  if(panel.roster)roster.sort((a,b)=>panel.roster.indexOf(a.c.trade)-panel.roster.indexOf(b.c.trade));
  else{
    roster.sort((a,b)=>Number(b.c.trade===focus)-Number(a.c.trade===focus)||distance(p,a.at)-distance(p,b.at));
    panel.roster=roster.map(q=>q.c.trade);
  }
  return hint('Meet a craftsperson and walk to their next stall together. Each teaches one pattern.')+
    roster.map(({c,who,at,lesson,status,need,close,canLearn,sleeping,open,paused})=>{
      const g=GUILDS[c.trade],known=p.patterns[c.trade],item=RECIPES[g.pattern];
      const active=focus===c.trade;
      const title=who.name+' · '+g.role;
      if(gone(w,who.id))return row(title,'Workshop closed · '+(known?'Pattern learned':'No lessons'),known?nav('craft','Use pattern'):'');
      const talk=paused||sleeping?'':btn('meet','Talk',{value:c.trade,icon:'talk',css:'mainBtn'});
      const point=btn('pin','Find · '+Math.ceil(distance(p,at))+' m',{value:tradePin(c.trade),icon:'compass'});
      const expand=btn('workshop','Details',{value:c.trade});
      if(!active)return row(title,(known?'Learned · ':'')+item.name+' · '+status,expand+(close?talk:point));
      const description=paused?(lesson?'Lesson paused. Your distance so far still counts.':'Try again later.'):
        sleeping&&lesson?'Your lesson continues when '+who.name+' wakes. Stay nearby.':
        sleeping?'Come back when '+who.name+' is awake.':lesson?Math.floor(lesson.walked)+' of '+lesson.needed+' m together. Stay within 12 m through arrival.':
        known?'Learned at '+PLACES[known.site].name+' on day '+known.day+'.':
        canLearn?'Walk '+need+' m together. Stay within 12 m until arrival. Join before the last 28 m.':
        p.trek?'Finish the current lesson first.':open?'No route yet. '+(room?'A job may still come up today.':'Close this page to let time pass.'):'Ask again after dawn.';
      return '<article class="entry"><div class="kicker">'+esc(status)+'</div><h3>'+esc(title)+'</h3>'+
        (!paused&&!sleeping&&cargoLine(c)?hint(who.name+' · “'+cargoLine(c)+'”'):'')+
        '<b>'+esc(item.name)+'</b> · To craft'+tokens(p.bag,item.cost)+hint(description)+
        '<div class="line">'+(close?talk:point)+(known?nav('craft','Use pattern'):'')+
        (lesson?act({kind:'road',action:'leave',id:c.trade,day:w.day},'Part company'):'')+
        btn('workshop','Collapse',{value:''})+'</div></article>';
    }).join('');
}
function craftPage(app){
  const {w,p,panel}=app;
  const place=nearStation(w.seed,p,'craft')?'camp':siteAt(p);
  const plans=Object.keys(RECIPES).map(id=>{
    const r=recipeQuote(w,p,id);
    const forge=needsForge(w,r,place);
    return {id,r,forge,ready:!r.lock&&!forge&&funds(p.bag,r.cost)};
  });
  const category=panel.category||'ready',filters={ready:'Ready',supply:'Supplies',kit:'Gear',master:'Patterns'};
  const match=({r,ready})=>category==='ready'?ready:category==='master'?!!r.master:!r.master&&(category==='kit'?!!r.slot:!r.slot);
  const list=plans.filter(match).sort((a,b)=>Number(b.ready)-Number(a.ready));
  const cards=list.map(({id,r,forge,ready})=>{
    const desc=r.slot==='hand'?r.damage+' damage · '+r.speed+' s · '+r.reach+' m':r.slot?((r.protection||0)+' armour · '+r.warmth+' warmth'):'Makes '+formatGoods(r.yield);
    const reason=r.lock||(forge?'Requires a forge at Cinder Mine or a camp smithy.':'');
    const tools=r.lock&&r.master&&!p.patterns?.[r.master]?gone(w,tradePin(r.master))?hint('Workshop closed'):btn('workshop','Find teacher',{value:r.master,icon:'compass'}):
      r.lock&&r.tech&&!knows(w,r.tech)?btn('researchLink','Inventions',{value:r.tech,icon:'branch'}):
      !r.lock&&forge?jump('mine','Find forge'):act({kind:'craft',id},r.slot?'Make & equip':'Make',{disabled:!ready,icon:'craft'});
    return recipeCard(p,r.name,desc,r.cost,reason,tools);
  });
  return '<div class="stockFilters" role="group" aria-label="Recipes">'+Object.entries(filters).map(([id,name])=>
    btn('goods',name,{active:category===id,value:id})).join('')+'</div>'+
    (cards.length?'<div class="recipeGrid">'+cards.join('')+'</div>':row('Missing supplies','Choose a recipe to see what you need.',
      btn('goods','See supplies',{value:'supply'})))+
    (category==='master'?nav('workshops','Travelling teachers'):'');
}
function skillsPage(app){
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p}=app,n=available(p);
  return switchView(app,'Personal skills')+'<p class="lead">'+(n?n+' unspent '+(n===1?'point':'points'):'Next point in '+(xpAt(level(p)+1)-p.xp)+' XP')+'</p>'+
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
  if(!sheltered(w,p))return atSea(p.x)?nav('map','Find a station'):jump('camp','Show camp on map');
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
  const amount=granaryShare(w,p);
  return heading(meetingAt(p)?.name||PLACES[here]?.name||'On the road')+
    restNotice(w,p,rest)+
    (!rest&&p.mounted?hint('Dismount to rest.'):!rest&&p.ready?.until>w.tick?hint('Resting cancels your challenge request.'):'')+
    '<div class="line">'+(rest?'':restButton(w,p))+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):'')+
    (here==='camp'&&field?act({kind:'farm',id:field.action},field.label,
      {disabled:!field.action||field.action==='sow'&&!p.bag.grain,icon:field.label.includes('barley')?'':'grain'}):'')+'</div>'+
    (here==='camp'&&w.built.granary?row('Granary · '+w.stores.grain+' barley in store','One share per traveller per day.',
      act({kind:'claim',day:w.day,amount},amount?'Collect '+amount+' barley':p.collected===w.day?'Collected today':'Empty until dawn',
        {disabled:!amount})):'')+
    (here==='camp'&&fieldAvailable(w)?hint(w.crop.rooted?'Sows have flattened the barley. Stand it up before harvest.':'A sow visits ripening grain after dusk. Stay to clap her away or guard the field through harvest.')+
      (w.crop.rooted?'':act({kind:'wild',id:'sow0',action:'hang'},'Hang wind bells · '+formatGoods(bellCost(w,p)),{icon:'grain',disabled:!funds(p.bag,bellCost(w,p))})):'' )+
    (here==='camp'&&w.crop?.warded?hint('The barley is protected until harvest.'):'')+
    (p.wetness>.38?hint('Your clothes are wet. A fire dries them quickly. A woven cloak sheds rain.'):'')+
    (knows(w,'waterwheel')?row('Mill pond',w.race.pond+' m³ · '+w.race.queued+' sacks waiting',nav('mill')):'')+
    forecast(w)+hint(w.season+' · '+w.weather+' · '+(app.room?'Everyone online must agree to rest.':'Rest advances the whole valley.'))+
    publicWorks(app,here);
}
function workEffect(w,p,q){
  const rank=Math.min(q.limit,q.rank+1);
  const next=q.rank<q.limit&&q.rank?'At rank '+rank+' · ':'';
  switch(q.id){
    case 'house':return next+'Rest heals '+12*rank+' extra health.'+(!q.rank?' Opens the longhouse.':'');
    case 'clinic':return next+'Rest heals '+8*rank+' extra health.'+(!q.rank?' Opens the Marsh Bell project.':'');
    case 'field':return next+'Harvest '+(2+2*rank)+' barley, or '+((4+2*rank)*(skill(p,'orchard')?2:1))+' if you tend it.';
    case 'granary':return next+'Store '+2*rank+' barley each dawn, up to 16. Take up to '+(2+rank)+' a day.';
    case 'tower':return peaceful(w)?'No raiders in this valley. The tower will stand idle.':
      next+'Hit one enemy within '+(16+2*rank)+' m for 12 damage every '+Math.ceil(30/rank)/HZ+' s.';
    case 'forge':return next+'Forge gear at camp. Repairs cost up to '+rank+' crown'+(rank>1?'s':'')+' less here.';
    case 'levee':return next+'Cut natural floodwater by '+Math.round(100*(1-1/(1+.62*rank)))+'%. Mill pond holds '+(480+120*Math.min(2,rank))+' m³.';
    default:return q.text;
  }
}
function publicWorks(app,here){
  const {w,p}=app;
  const sites=new Map();
  for(const id of Object.keys(WORKS)){
    const q=buildQuote(w,p,id);
    if(!sites.has(q.site))sites.set(q.site,[]);
    sites.get(q.site).push({id,...q});
  }
  const bell=marshBellPanel(app);
  const cards=site=>(site==='marsh'&&w.built.clinic?bell:'')+sites.get(site).map(q=>{
    const title=q.name+' · '+q.rank+'/'+q.limit,effect=workEffect(w,p,q);
    if(q.rank===q.limit)return row(title,effect,icon('check'),'done');
    const control=q.lock?btn('researchLink','Inventions',{value:q.rank>=2?'hoist':q.tech,icon:'branch'}):
      site!==here?jump(site):act({kind:'build',id:q.id,rank:q.rank},q.rank?'Upgrade':'Build',
      {icon:'hammer',disabled:!!q.lock||!funds(p.bag,q.cost)});
    return recipeCard(p,title,effect,q.cost,q.lock,control);
  }).join('')+(site==='marsh'&&!w.built.clinic?bell:'');
  const local=sites.has(here)?heading('Build here')+cards(here):'';
  return local+heading(local?'Elsewhere':'Public works')+[...sites.keys()].filter(k=>k!==here).map(site=>{
    const list=sites.get(site).map(q=>q.name);
    if(site==='marsh'&&bell)list.push('Marsh Bell');
    return '<details class="guide" data-fold="works-'+site+'"><summary>'+esc(PLACES[site].name)+
      '<small>'+esc(list.join(' · '))+'</small></summary>'+cards(site)+'</details>';
  }).join('');
}
function trialsPage(app){
  const {w,p}=app,g=trialGoal(w,p),block=trialBlock(w,p);
  const start=atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):jump('camp','Show Greywood on map');
  return (g?row(TRIALS[g.id].name,g.text,jump(g.site)):'')+
    (p.sleepUntil>w.tick?hint('Joining a challenge withdraws your request to rest.'):'')+
    (block?hint(block)+(!trialStart(p)?start:''):hint((players(w).length>1?'Everyone online must join here within 45 seconds. ':'')+
      'Earn 25 XP, 14 crowns and a river glass for your first contribution to a win in each challenge each day. Win a pennant to fly it by the campfire.'))+
    Object.keys(TRIALS).filter(id=>id!=='raid'||!peaceful(w)).map(id=>{
      const q=trialQuote(w,p,id),record=p.records[id];
      const mark=q.mark?'Finish in '+q.mark+' seconds':'Keep the cart undamaged';
      const ready=Object.values(w.players).filter(v=>v.online&&v.ready?.id===id&&v.ready.until>w.tick);
      return '<article class="entry"><div class="kicker">'+q.seconds+' seconds · '+q.colour+' pennant'+(record?.pennant?' earned':'')+'</div><h3>'+q.name+'</h3><p>'+esc(q.summary)+'</p>'+
        hint((id==='ferry'?q.need+' sacks · ':'')+mark+(record?.pennant?' again.':' for the pennant.'))+
        (ready.length?hint('Ready · '+ready.map(v=>v.title+' '+secondsLeft(w,v.ready.until)+' s'+(trialStart(v)?'':' · away from camp')).join(', ')):'')+
        (id==='ferry'?hint('Volunteers · '+(q.help.map(n=>response(w,p,n).name).join(' and ')||'No volunteers yet. Ask about Work at camp and at the ferry.')):'')+
        (record?hint(record.wins+(record.wins===1?' win':' wins')+' · Best '+record.best.toFixed(1)+' s'+(record.day===w.day?' · Paid today':'')):'')+
        act({kind:'trial',id},players(w).length>1?'Ready':'Start',{disabled:!!block,icon:'flag'})+'</article>';
    }).join('');
}
function offersPage(app){
  const {w,p,room}=app,site=siteAt(p),posted=w.offers.some(o=>o.owner===p.id);
  if(!room)return hint('Start a private party from the title to offer goods to friends.')+nav('market','Trade locally');
  const options=(keys,selected)=>keys.map(k=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+GOODS[k].name+' · '+p.bag[k]+'</option>').join('');
  const trade=TRADE_SITES.includes(site);
  const pieces=p.gear.filter(g=>!Object.values(p.worn).includes(g.id));
  return hint('Both sides trade at the same stall. Posted goods stay here until bought, withdrawn or returned after two dawns.')+
    (w.offers.length?w.offers.map(o=>row(w.players[o.owner].title+' · '+PLACES[o.site].name,
      (o.piece?saleName(o.piece):formatGoods({[o.key]:o.count}))+' for '+formatGoods({[o.want]:o.amount}),
      o.owner===p.id?act({kind:'withdraw',id:o.id},'Withdraw'):site!==o.site?jump(o.site):act({kind:'accept',id:o.id},
        o.piece?'Buy · '+o.amount+' crowns':'Accept offer',{disabled:p.bag[o.want]<o.amount||o.piece&&packSize(w,p)>=24}))).join(''):hint('No offers yet.'))+
    (!posted&&trade?heading('Post an exchange')+
      '<div class="tradeForm"><label>Give<select id="giveItem">'+options(goods,'wood')+'</select></label><label>Units<input id="giveCount" type="number" value="1" min="1" max="20"></label>'+
      '<label>Receive<select id="wantItem">'+options([...goods,'coin'],'coin')+'</select></label><label>Units<input id="wantCount" type="number" value="4" min="1" max="100"></label></div>'+
      btn('offer','Post at '+esc(PLACES[site].name),{css:'mainBtn'})+
      heading('Sell a piece of equipment')+
      (pieces.length?
        hint('The buyer keeps the maker’s mark, condition, orbs and last four bills of sale. One pack slot stays reserved until sold.')+
        '<div class="tradeForm"><label>Piece<select id="pieceId">'+pieces.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name+' · '+item.wear+'% · '+item.id)+'</option>').join('')+
        '</select></label><label>Crowns<input id="price" type="number" min="1" max="100" value="12"></label></div>'+
        btn('list','List equipment',{css:'accent'}):nav('gear','Unequip a piece first')):!trade?nav('market','Find a market'):'');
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
const renderers={pause:today,map:chartPage,pack:packPage,gear:gearPage,craft:craftPage,skills:skillsPage,tech:techPage,camp:campPage,
  mill:sluicePage,prices:pricePage,market:marketPage,offers:offersPage,party:partyPage,journal:journalPage,outlook:newsPage,history:historyPage,family:familyPage,trials:trialsPage,
  workshops:workshopsPage,crew:crewPage,ferry:ferryPage,quay:quayPage,options:preferences,help:fieldGuide,talk:talkPage};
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
  const foldKey=n=>n.dataset.fold||n.className+'|'+n.querySelector('summary')?.textContent;
  const folds=new Map();
  if(keep&&host.dataset.page===panel.page){
    for(const node of host.querySelectorAll('details'))folds.set(foldKey(node),node.open);
  }
  const page=panel.page,talk=page==='talk';
  host.hidden=veil.hidden=false;
  host.dataset.page=page;veil.dataset.page=page;
  // WebKit can keep the previous :has(>.folioStatus) grid after replacing
  // the children. A dialogue would then occupy only the sidebar column.
  host.dataset.layout=talk?'talk':photographic(page)?'photo':'folio';
  if(photographic(page))return renderField(app,host);
  const [ic,label]=pages[page],site=hallAt(p.x);
  const title=page==='map'&&atSea(p.x)?'The Straits':page==='map'&&site?HALLS[site].name:label;
  const land=page==='map'&&!site&&!atSea(p.x);
  const goal=land?currentGoal(w,p,app.pin):null;
  const reading=land?mapReading(w,p,panel,goal):null;
  if(reading)panel.selected=reading.selected; // a changing bid must never redirect a purchase
  const body=renderers[page](app,reading);
  host.innerHTML=talk?'<div class="scroll">'+body+'</div>':frame(app,title,body);
  illustrate(host);
  for(const node of host.querySelectorAll('details')){
    const key=foldKey(node);
    if(folds.has(key))node.open=folds.get(key);
  }
  host.querySelector('.scroll').scrollTop=old;
  if(page==='journal'||page==='family')paintPeople(host,w,p);
  if(page==='map'&&site)hallChart(host.querySelector('canvas'),w,p,currentGoal(w,p,null,app.roomMark),id=>{
    app.roomMark=id;
    renderPanel(app,true);
  });
  else if(page==='map'&&atSea(p.x))drawSea(app,host);
  else if(reading)atlas(host.querySelector('canvas'),w,p,goal,reading,id=>{
    panel.selected=id;renderPanel(app,true);
    const option=host.querySelector('.mapDeal button,.mapWays button,#destination:only-child')||host.querySelector('#destination');
    if(option&&option.getBoundingClientRect().bottom>host.querySelector('.scroll').getBoundingClientRect().bottom)
      option.scrollIntoView({block:'nearest'});
  });
  if(!keep)host.querySelector(talk?'button':'#heading')?.focus({preventScroll:true});
  if(talk){
    // The signature can land under a double click on Review. Confirm on
    // the button before either a tap or a numbered choice reaches main.
    const sign=host.querySelector('.signTransfer');
    if(sign){
      const {name,heir}=p.story;
      sign.addEventListener('keydown',e=>{if(e.repeat&&e.key==='Enter')e.preventDefault();});
      sign.addEventListener('click',e=>{
        if(!confirm('Advance your household 22 years and play as '+heir.name+', age '+heir.age+'? You cannot undo this. Cancel to keep playing as '+name+'.'))
          e.stopPropagation();
      });
    }
    if(panel.npc&&panel.npc!=='home'&&!gone(w,panel.npc)&&!unavailable(w,panel.npc)&&!wakeAt(w,panel.npc)){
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
