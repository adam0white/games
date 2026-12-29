import { CUSTOMS } from './story/customs.js';
import { driverTalk } from './driver.js';
import { button as btn, icon, symbol, esc, key } from './icons.js';
import { INNS, innDoor, PLACES, siteAt, distance, bearing } from './valley.js';
import { activeSite, currentGoal, missionPin, playerGoal } from './wayfinding.js';
import { fieldReading, nearbyList, syncNearby } from './field-list.js';
import { almanac, surveyGoal, surveyReading } from './survey.js';
import { trialLeg, legButtons } from './trial-road.js';
import { TRIALS, trialQuote, trialGoal, trialStart, trialBlock, secondsLeft } from './challenges.js';
import { speaker } from './story/treaty.js';
import { conversation, entries as missions } from './story/coat-scenes.js';
import { leadMission, selected } from './story/lead.js';
import { mends } from './story/coat-work.js';
import { sleeve } from './story/sleeve.js';
import { openWork } from './contracts.js';
import { fieldAvailable, bellCost, census } from './sounder.js';
import { CAMPAIGNS, cast, family, timeline, benefits, rankEffect } from './story/index.js';
import { tableTerms } from './story/table.js';
import { TRADE_SITES, response, deliveryStock, canSpare, openSlip } from './economy.js';
import { ORBS, orbFor, sales, socketCost } from './orbs.js';
import { researchLock } from './learning.js';
import { packSize, available, GOODS, goods, skillSummary, equipped, needsForge, skill, hand, itemSpec, originOf, funds, formatGoods, quantity, RECIPES, inventions,
  talentIndex, pathTitle, PATHS, WORKS, buildQuote, recipeQuote, knows, bodyArmour, weaponDamage, possibleGrades } from './progress.js';
import { gone, unavailable } from './absence.js';
import { context, farmState, repairCost, nearby, byWorker, byRecord, warmSeat, recoverySeconds } from './life.js';
import { HZ, passenger, peaceful, players, clockText, restReading, restFood } from './mechanics.js';
import { marshBellPanel } from './bell-house.js';
import { newsPage, worldHistory } from './valley-news.js';
import { dawnLetter } from './dawn-letter.js';
import { frame, pages, nav, today } from './folio.js';
import { packPage } from './inventory.js';
import { illustrate } from './goods-art.js';
import { preferences, fieldGuide } from './front.js';
import { displayCode } from './room.js';
import { GUILDS } from './guilds.js';
import { roadTalk, cargoLine, patternLink, closedWorkshop, sleepingPage, passingTalk, unavailablePage } from './road-talk.js';
import { schedule, marker as tradePin } from './wayfarers.js';
import { appeal } from './errands.js';
import { FULL_REVISION, restStatus, sheltered, granaryShare } from './simulation.js';
import { atSea, seaAt, ISLANDS } from './tidewater.js';
import { passageTime } from './journey.js';
import { CROSSING_TICKS, courseFor, dockAt, withinLine, meetingAt, aboard, joinable, windAt } from './navigation.js';
import { seaChart } from './sea-chart.js';
import { seaVisit, sailingLead } from './story/straits.js';
import { onDuty, coastClerk, wakeAt, urgentTopics, urgent } from './attendance.js';
import { clockAt } from './workdays.js';
import { shiftNote } from './shifts.js';
import { portLedger } from './coast.js';
import { angle } from './sailing-guide.js';
import { hallAt } from './valley.js';
import { hallChart } from './hall-chart.js';
import { HALLS, peal, markName, nearStation, lostWorker } from './vaults.js';
import { pricePage, marketPage } from './stall.js';
import { observePrices } from './seen-prices.js';
import { goodsPickers } from './goods-picker.js';
import { makeHere } from './make-here.js';
import { sluicePage } from './sluice.js';
import { duration, practiceLock } from './training.js';
import { practiceBook, feelingLine } from './practice-book.js';
import { tree, switchView, learnButton, recipeLinks, learnedInvention } from './learning-view.js';
import { mapReading, overland, cartButton, workLeft } from './overland.js';
import { atlas } from './chart.js';
import { photographic, renderField, clearFilm } from './album.js';
import { miniature, paintPeople } from './miniatures.js';

const jump=(site,label)=>btn('place',esc(label||PLACES[site].name),{icon:'marker',value:site});
const act=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const heading=text=>'<h3>'+esc(text)+'</h3>';
const row=(title,desc,tools='',css='',plainTitle=false)=>'<div class="row '+css+'"><div><b'+(plainTitle?' data-plain':'')+'>'+esc(title)+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</div><div class="line">'+tools+'</div></div>';
const tokens=(bag,cost)=>'<div class="tokens">'+Object.entries(cost||{}).map(([k,n])=>'<span class="'+((bag[k]||0)<n?'short':'')+'">'+n+' '+esc(GOODS[k]?.name||k)+' · Have '+(bag[k]||0)+'</span>').join('')+'</div>';
function insideChart(app,site){
  const {w,p,roomMark}=app,goal=currentGoal(w,p,null,roomMark);
  const h=w.halls[site],story=HALLS[site];
  const mark=(id)=>btn('roomMark',markName(id,site),{value:id,active:id===roomMark});
  const stages=h?peal(w.seed,site):[];
  const line=h&&onDuty(w,site==='mine'?'ferrin':'sedge')?.task==='fish';
  const lost=h&&lostWorker(w,site);
  const details=h?
    hint(lost&&!h.rescued?story.person+' died in the refuge. The bells still open the archive.':
      h.rescued&&unavailable(w,site==='mine'?'ferrin':'sedge')?story.person+' is resting after the rescue.':
      h.rescued?story.person+' · “'+story.words+'”':
      (line?story.person+' is checking the eel line in the refuge drain.':'Find '+story.person+' in the refuge.')+
      ' Give 1 flatbread, use 1 medicine or guide them out for 32 stamina.')+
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
function drawLand(app,host,goal,reading){
  const {w,p,panel}=app;
  panel.chartTick=w.tick;
  atlas(host.querySelector('canvas'),w,p,goal,reading,id=>{
    panel.selected=id;renderPanel(app,true);
    const option=host.querySelector('.mapDeal button,.mapWays button,#destination:only-child')||host.querySelector('#destination');
    if(option&&option.getBoundingClientRect().bottom>host.querySelector('.scroll').getBoundingClientRect().bottom)
      option.scrollIntoView({block:'nearest'});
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
  for(const time of host.querySelectorAll?.('[data-arrival]')||[]){
    const value=passageTime(w,Number(time.dataset.arrival));
    const previous=time.textContent;
    if(previous===value)continue;
    time.textContent=value;
    const button=time.closest?.('button');
    if(button&&previous)for(const field of ['title','aria-label']){
      const label=button.getAttribute(field);
      if(label?.includes(previous))button.setAttribute(field,label.replace(previous,value));
    }
  }
  if(atSea(p.x)||p.cart)set('[data-location]',activeSite(w,p));
  if(panel.page!=='map')return;
  if(panel.nearbyTick==null||w.tick<panel.nearbyTick||w.tick-panel.nearbyTick>=HZ/4){
    panel.nearbyTick=w.tick;
    syncNearby(w,p,host);
  }
  if(p.cart&&w.tick-panel.chartTick>=HZ/2){
    const goal=playerGoal(app),reading=mapReading(w,p,panel,goal,app.seenPrices);
    set('[data-cart-left]',Math.ceil(goal.meters)+' m');
    drawLand(app,host,goal,reading);
  }
  if(!atSea(p.x)||w.tick-panel.chartTick<HZ/2)return;
  set('[data-bearing]',courseLine(p,ISLANDS[panel.selected]||courseFor(w,p)));
  set('[data-wind]',windLine(w,p));
  drawSea(app,host);
}
function crossingPage(app){
  const {w,p,panel}=app,to=ISLANDS[panel.selected]||courseFor(w,p),from=dockAt(p);
  const here=!p.aboard&&seaAt(p.x,p.z);
  const goal=sailingLead(w,p);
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
function sailingText(p,goal){
  const first=goal.id==='straits'&&!goal.course&&!p.straits;
  return (first?'The Tern never returned. Customs lists fourteen people as missing. ':'')+esc(goal.text);
}
function seaEntry(w,p){
  const goal=sailingLead(w,p);
  return '<article class="entry '+(goal.done?'settled':'')+'"><div class="kicker">'+icon('sail',16)+' The Straits · '+
    p.coasts.length+'/5 islands · '+w.signals.length+' signals</div><h3>'+esc(goal.title)+'</h3><p>'+sailingText(p,goal)+'</p>'+
    (p.cargo?hint('A sealed crate for '+ISLANDS[p.cargo.to].name+' · '+p.cargo.fee+' crowns reserved. It passes to your successor.'):'')+
    (atSea(p.x)?'<div class="line">'+nav('map','Chart')+(p.aboard?nav('crew'):dockAt(p)?nav('quay'):'')+'</div>':
      hint('Take the free ferry from Long Quay.')+jump('harbour','Find Long Quay'))+
    '</article>';
}
function joinList(w,p){
  return joinable(w,p).map(b=>row(w.players[b.id].title+' · '+aboard(w,b.id).length+'/6 aboard',
    'Any passenger can row or step ashore at a pier.',
    act({kind:'join',id:b.id},'Board',{icon:'party'}))).join('');
}
function passageButton(w,order,label,opts){
  const ticks=CROSSING_TICKS;
  return act({...order,ticks},label+' · 30 min · Arrive <span data-arrival="'+ticks+'">'+esc(passageTime(w,ticks))+'</span>',opts);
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
      passageButton(w,{kind:'tow',id:rescuer.id},'Return to '+esc(rescuer.name)));
}
function ferryPage({w,p,room}){
  if(siteAt(p)!=='harbour')return hint('Meet the packet boat at Long Quay.')+jump('harbour');
  const goal=sailingLead(w,p);
  return '<section class="ferry"><div class="kicker">Across the Straits</div><h3>Long Quay to South Roads</h3>'+
    '<p>Take your pack on the free ferry. The crossing takes 30 game minutes.</p>'+
    (room?hint('Each player boards separately.'):'')+
    hint('For the free return trip, open Boats and freight at the same pier in South Roads.')+
    '<div class="line">'+passageButton(w,{kind:'passage'},'Board now',{icon:'sail',css:'mainBtn'})+btn('close','Stay here')+'</div></section>'+
    '<article class="entry"><div class="kicker">Beyond the pier</div><h3>'+esc(goal.title)+'</h3>'+
    '<p>'+sailingText(p,goal)+'</p></article>';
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
    nav('map','Chart')+(id==='roads'?passageButton(w,{kind:'packet',id},'Free ferry to Long Quay',{icon:'anchor'}):'')+'</div>'+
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
      restNotice(w,p,rest)+(!rest?restPreview(w,p):'')+'<div class="line">'+nav('map','Chart')+(rest?'':restButton(w,p))+btn('close','Leave')+'</div>';
  }
  const wake=wakeAt(w,coastClerk(site));
  if(wake&&!panel.reply)return sleepingPage(app,d.speaker,wake,nav('map','Chart'));
  const paper=gone(w,coastClerk(site));
  if(paper)panel.npc=null;
  panel.mood=panel.reply?.ending?'welcome':'attentive';
  const t=panel.reply,head='<div class="dialogTop"><div class="kicker">'+esc(d.speaker)+' · '+esc(ISLANDS[site].name)+'</div>'+symbol('close','x','Leave station')+'</div>';
  if(t)return head+'<h2 id="heading">'+esc(t.title)+'</h2><p>'+esc(t.message)+'</p>'+
    '<div class="line">'+(wake?'':btn('reply','Continue',{icon:'book'}))+nav('map','Chart')+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  const rest=restStatus(w,p);
  return head+'<h2 id="heading">'+esc(d.title)+'</h2>'+(paper?'<p>':'<p class="speech">')+esc(d.text)+'</p>'+shiftLine(w,coastClerk(site))+
    '<div class="choices">'+d.choices.map((c,n)=>act({kind:'straits',id:site,choice:c.id},
      '<span class="ordinal">'+(n+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
      choiceTerms(p,c)+'</span>',{disabled:!!c.disabled})+makeHere(w,p,c.cost)).join('')+'</div>'+
    (d.coat?'<details class="coatStop" data-fold="coatStop"><summary>The Borrowed Coat</summary><div class="choices">'+
      act({kind:'straits',id:site,choice:d.coat.id},'<span><b>'+esc(d.coat.label)+'</b><small>'+esc(d.coat.detail)+'</small></span>')+
      '</div></details>':'')+
    restNotice(w,p,rest)+(!rest?restPreview(w,p):'')+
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
  return heading('Needle Gate almanac')+almanac(w).map(({day,season,weather})=>{
    const note=weather==='storm'&&!w.built.levee?(knows(w,'garden')?'The ford may close.':'Guard crops and rig freight at the ford.'):weather==='rain'?'Rain waters the field.':weather==='snow'?'Pack a warm coat.':'';
    return hint('Day '+day+' · '+season+' · '+weather+(note?' · '+note:''));
  }).join('');
}
function surveyPage(w,p){
  const q=surveyGoal(w,p),done=p.artifacts.includes('almanac');
  const reading=id=>hint(esc(surveyReading(w,id)+(w.marks[id]?' · '+w.players[w.marks[id].by].title:'')));
  return heading('Mountain survey')+
    '<article class="entry '+(done?'settled':'')+'"><div class="kicker">'+(done?'Almanac recovered':'Expedition · Solo or party')+'</div><h3>A bell above the rain</h3>'+
    (done?'<p>The last line in the book reads, “When the bell sounds twice, fetch the children first.” A short blue thread holds the page.</p>':
      '<p>A length of blue wool marks the flood line. The survey crew never made it back. Read the marks at the ford and beacon, then climb the stairs to the bronze bell. Companions can split the work.</p>')+
    reading('falls')+reading('summit')+
    (done?hint('Fit the Meridian orb to a cloak in Pack to save 1 crown per coach ride.'):'')+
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
// A pack count can include goods just bought at the hiring stall. Quote
// availability with exactly the same exclusion as the delivery command.
function jobStock(w,p,q){
  const own=p.bag[q.key],usable=deliveryStock(p,q.site,q.key);
  const short=Math.max(0,q.units-usable),excluded=usable<own;
  const detail=excluded?(usable===1?'1 counts. ':usable+' count. '):'';
  return '<p class="jobStock">In your pack · '+esc(quantity(q.key,own??0))+
    '<small>'+detail+(short?'You need '+short+' more.':'Ready to deliver.')+
    (excluded?' Goods bought '+(siteAt(p)===q.site?'here':'at '+esc(PLACES[q.site].name))+' today don’t count.':'')+'</small></p>'+
    makeHere(w,p,{[q.key]:q.units},q.site);
}
function workPage(w,p,npc,offer=npc&&openWork(w,p,npc)){
  const q=p.pact;
  if(!q){
    if(!offer)return '';
    return '<section class="paidWork">'+heading('Paid delivery')+
      '<p>Bring '+esc(offer.name)+' '+esc(formatGoods({[offer.key]:offer.units}))+' before dawn on day '+offer.due+'.</p>'+
      jobStock(w,p,offer)+
      act({kind:'contract',npc,action:'read',day:w.day},'Review job · '+offer.wage+' crowns',{icon:'book'})+
      '</section>';
  }
  if(npc&&npc!==q.npc)return hint('You have work waiting with '+esc(q.name)+'. See the journal.');
  const present=nearby(w,p,q.npc);
  const wait=present&&(!q.held||q.due!==w.day+1)&&wakeAt(w,q.npc);
  const paused=unavailable(w,q.npc);
  const order=(action,label,opt={},extra={})=>act({kind:'contract',action,npc:q.npc,id:q.serial,...extra},label,opt);
  const place=present&&!npc?btn('talk','Visit '+esc(q.name),{value:q.npc,icon:'talk'}):
    btn('pin','Track delivery',{value:'agreement',icon:'compass'});
  const collect=q.held?order('deliver','Hand over goods',{icon:'basket',disabled:deliveryStock(p,q.site,q.key)<q.units,css:'mainBtn'}):
    order('sign','Accept job · '+q.wage+' crowns',{icon:'coin',css:'mainBtn'},{price:q.wage})+
    order('raise','Ask for '+q.raise+' crowns',{icon:'coin'},{price:q.raise});
  return '<article class="entry jobTerms"><div class="kicker">'+(q.held?'Agreed':'Unsigned offer')+
    ' · '+esc(PLACES[q.site].name)+'</div><h3>'+esc(formatGoods({[q.key]:q.units}))+' for '+(q.held||q.wage)+' crowns</h3>'+
    '<p>Deliver to '+esc(q.name)+' before dawn on day '+q.due+'.</p>'+jobStock(w,p,q)+
    (!paused&&w.postTraffic?.[q.npc]?.point?hint(q.name+' is away. Wait at '+PLACES[q.site].name+'.'):'')+
    hint(paused&&q.held?'No penalty if '+q.name+' is still resting at the deadline. Giving notice costs trust.':
      q.held?'Your pay is set aside. Giving notice costs less trust than missing the deadline.':
      'If '+q.name+' accepts your higher price, you commit. If they refuse, the offer ends.')+
    '<div class="line">'+(paused?hint(q.name+' is resting. Try again later.'):wait?hint(q.name+' is asleep. Try around '+clockAt(w,wait)+'.'):present?collect:place)+order('release',q.held?'Give notice':'Pass',{icon:'x'})+'</div></article>';
}
const fold=(id,title,body,open=false)=>body?'<details class="notebook" data-fold="'+id+'"'+(open?' open':'')+
  '><summary>'+esc(title)+'</summary>'+body+'</details>':'';

const availableTrials=w=>Object.keys(TRIALS).filter(id=>id!=='raid'||!peaceful(w));

// Each generation has its own three charters. The household keeps its work.
// A closed workshop can no longer teach, but never erases a learned pattern.
function householdProgress(w,p,active){
  const {generation,endings}=p.story;
  const settled=CAMPAIGNS.filter(c=>endings[c.id]).length;
  if(generation===1&&!settled)return '';
  const next=active.find(q=>CAMPAIGNS.some(c=>c.id===q.id));
  const missingPatterns=w.carriers.filter(c=>!p.patterns[c.trade]);
  const teachers=missingPatterns.filter(c=>!gone(w,tradePin(c.trade)));
  const learned=w.carriers.length-missingPatterns.length,closed=missingPatterns.length-teachers.length;
  const patterns=[learned+' learned',teachers.length&&teachers.length+' to learn',closed&&closed+' no longer taught'].filter(Boolean);
  const tree=inventions(w),plans=Object.keys(tree),pending=plans.filter(id=>!knows(w,id));
  const plan=pending.find(id=>!tree[id].parent||knows(w,tree[id].parent));
  const {sites,seen}=census(w,p);
  const trail=sites.find(s=>!p.artifacts.includes('sketch-'+s.id));
  const trials=availableTrials(w),missing=trials.filter(id=>!p.records[id]?.pennant);
  const flags=missing.map(id=>TRIALS[id].colour).join(', ');
  return fold('progress','Household progress',
    row('Generation '+generation,settled+' of '+CAMPAIGNS.length+' charters settled',
      next?btn('pin','Track '+esc(next.campaign||next.title),{value:missionPin(p,next),icon:'compass'}):nav('history','Review choices'))+
    row('Workshop patterns',patterns.join(' · '),teachers.length===1?
      btn('workshop','View teacher',{value:teachers[0].trade,icon:'craft'}):nav('workshops',teachers.length?'Find teachers':'View workshops'))+
    row('Valley research',(plans.length-pending.length)+' of '+plans.length+' inventions',plan?
      btn('researchLink','Plan '+esc(tree[plan].name),{value:plan,icon:'branch'}):nav('tech','Review plans'))+
    (sites.length?row('Wildlife',seen+' of '+sites.length+' sketches',
      trail?btn('pin','Find next trail',{value:trail.id,icon:'compass'}):''):'')+
    row('Challenges',(trials.length-missing.length)+' of '+trials.length+' flags',flags?hint('Still to win · '+flags):''));
}

function journalPage(app){
  const {w,p}=app,entries=missions(w,p,context(w,p));
  const sea=atSea(p.x)||siteAt(p)==='harbour';
  const active=entries.filter(q=>!q.done);
  const local=q=>q.id==='coatReturn'?siteAt(p)===q.site:!!q.npc&&(q.record?byRecord(w,p,q.npc):nearby(w,p,q.npc));
  const chosen=selected(p,active,app.pin);
  const lead=leadMission(p,active,app.pin);
  function entry(q){
    const site=PLACES[q.site],who=q.npc==='home'?'Household':(speaker(w,q.npc)||cast(p.story).find(c=>c.id===q.npc))?.name;
    const here=local(q);
    const pin=missionPin(p,q),stop=site&&((who&&!q.record?who+' · ':'')+site.name);
    const cart=site&&!q.done&&!here&&q.npc?cartButton(w,p,q.site,{pin,npc:q.npc,record:!!q.record}):'';
    const way=q.record?'Track':'Set route';
    const target=site&&!(here&&q.id==='coatReturn')?btn('pin',here?'Follow':cart?'<span>'+way+'<small>'+esc(who&&q.text.includes(who)?site.name:stop)+'</small></span>':esc(stop),
      {value:pin,icon:'marker',active:app.pin===pin,title:cart?way+' · '+stop:''}):'';
    const wake=here&&wakeAt(w,q.npc);
    const call=wake&&urgentTopics(w,p,q.npc).includes(q.topic||q.id);
    const speak=!here?'':q.id==='coatReturn'?nav('market','Return at the stall'):unavailable(w,q.npc)?hint(esc(who)+' is resting. Try again later.'):wake&&!call?hint(esc(who)+' is asleep. Try around '+clockAt(w,wake)+'.'):
      btn('mission',q.record?'Read the record':q.npc==='home'?'Open chest':(call?'Call ':'Speak to ')+esc(who),{value:missionPin(p,q),icon:q.record?'book':'talk',css:'mainBtn'});
    return '<article class="entry '+(q.done?'settled':q===lead?'leadQuest':'')+'">'+
      (!q.done&&!q.record&&q.npc&&q.npc!=='home'&&who?miniature(q.npc):'')+'<div class="kicker">'+
      (q.done?icon('check',14)+' Settled':q===chosen?'Following':q.campaign&&q.campaign!==q.title?esc(q.campaign):'On the road')+'</div>'+
      '<h3>'+esc(q.title)+'</h3><p>'+esc(q.text)+'</p>'+(q.needs?makeHere(w,p,q.needs):'')+(!q.done?'<div class="line'+(cart?' questTrip':'')+'">'+speak+target+cart+'</div>':'')+'</article>';
  }
  const inherited=CUSTOMS[w.custom];
  const family=app.solo&&p.story.coat?.end?'<p class="tip">New Game+ is ready in Households.</p>':
    inherited?'<p class="tip">'+inherited.name+' · '+inherited.detail+'</p>':'';
  const head=family+(trialGoal(w,p)?nav('trials','Challenge in progress'):'')+workPage(w,p,null)+
    (sea?seaEntry(w,p):'')+(lead?entry(lead):'');
  const ridge=()=>fold('ridge','Mountain survey',surveyPage(w,p),app.pin==='survey');
  if(!p.story.opening&&!sea)return head+(w.marks.falls||w.marks.summit?ridge():'')+
    '<div class="line">'+nav('help','Field guide')+nav('outlook','Valley news')+'</div>';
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
    (!active.some(q=>!q.optional||q.id==='keys')?row('Charters settled','Keep governing or name a successor at the chest.',nav('family','Household')):'')+
    fold('elsewhere','More quests · '+(main.slice(2).length+optional.length),main.slice(2).concat(optional).map(entry).join(''))+
    (sea?'':fold('sail','The Straits · Five islands',seaEntry(w,p)))+
    ridge()+
    fold('deep','Below the valley',below,!!hallAt(p.x))+
    fold('prints','Wildlife',fieldBook(w,p),!!app.pin?.startsWith('sow'))+
    fold('settled','Settled · '+settled.length,settled.map(entry).join(''))+
    householdProgress(w,p,active)+
    '<div class="line">'+nav('album','Field album')+nav('trials')+'</div>';
}
function familyPage(app){
  const {w,p}=app,f=family(p.story);
  const visitor=f.people.find(q=>q.id===app.panel.fromTalk);
  const together=visitor&&f.table?.npc===visitor.id;
  const active=Object.entries(benefits(p.story)).filter(([,n])=>n>0);
  const summary=active.map(([k,n])=>'+'+n+' '+k).join(' · ');
  const details=summary&&w.lived?'<details class="guide" data-fold="bonuses"><summary>'+esc(summary)+'</summary>'+
    active.map(([k,n])=>hint('+'+n+' '+k+' · '+rankEffect(k,n)+
      (k==='guard'&&!peaceful(w)?'. Take up to '+n+' less damage per hit.':
        k==='rest'&&w.difficulty!=='hearth'?'. Recover '+n+' more health per second while resting.':''))).join('')+'</details>':'';
  const profile='<p class="lead">'+esc(f.name)+' · '+f.age+' years old'+(f.generation>1?' · Generation '+f.generation:'')+'</p>'+
    hint([f.partner?(gone(w,p.story.partner)?'Late spouse · ':'Married to ')+f.partner:f.court&&!gone(w,p.story.court)?'Courting '+f.court:'',f.heir?'Nominated · '+f.heir:'',f.legacy,f.relic].filter(Boolean).join(' · ')||'You play as '+f.name+'. Your neighbours choose their own work.')+
    (details||(summary?hint(summary):''))+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):jump('camp','Find the chest by the west tent'));
  const table=f.table&&!gone(w,f.table.npc)?row(f.table.title,f.table.text,nearby(w,p,f.table.npc)&&!unavailable(w,f.table.npc)?
    btn('table','Visit',{value:f.table.npc,icon:'talk'}):jump(f.table.site)):'';
  function visit(q){
    if(unavailable(w,q.id))return hint('Resting · try later');
    if(!nearby(w,p,q.id))return '';
    if(!wakeAt(w,q.id)&&conversation(w,p,q.id,context(w,p),'personal')?.topic==='personal')
      return btn('personal','Personal',{value:q.id});
    return btn('talk','Visit',{value:q.id});
  }
  const person=q=>gone(w,q.id)?
      '<article class="entry"><b>'+esc(q.name)+'</b> · '+esc(q.role)+hint(q.relation==='Late spouse'?'In memory · Late spouse':'In memory')+'</article>':'<article class="entry resident">'+
      btn('likeness',miniature(q.id),{title:'Portrait of '+q.name,value:q.id,css:'likeness',active:app.panel.person===q.id})+
      '<div><div class="kicker">'+esc(q.role)+' · '+q.age+'</div><h3>'+esc(q.name)+'</h3>'+
      '<small>'+esc(q.relation)+'</small><p>'+esc(q.text)+'</p>'+hint(q.hint)+
      '<div class="line">'+jump(q.site)+visit(q)+'</div></div></article>';
  return (together?table:'')+(visitor?person(visitor):'')+profile+(together?'':table)+
    heading(visitor?'Other people':'People')+f.people.filter(q=>q!==visitor).map(person).join('')+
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
      (p.story.generation>1?'Generation '+q.generation+' · ':'')+'Day '+q.day+' · '+esc(q.speaker)+'</span>'+esc(q.title)+'</summary><p>'+esc(q.text)+'</p>'+
      (q.detail?hint(q.detail):'')+'</details>').join('')||hint(gone(app.w,'mara')?'Read the cart ledger by the fire.':'Meet Mara at the fire to begin.'))+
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
// A price is still relevant when the choice is unavailable. Keep a
// relationship, quest or timing restriction alongside the pack count.
function choiceTerms(p,c){
  const costs=Object.entries(c.promise||c.cost||{}).filter(([,n])=>n>0);
  const price=costs.length?'<span class="tokens">'+(c.promise?'Due later · ':'')+costs.map(([k,n])=>{
    const own=p.bag[k]||0;
    return '<span class="'+(own<n?'short':'')+'">'+n+' '+esc(GOODS[k]?.name||k)+' · You have '+own+'</span>';
  }).join('')+'</span>':'';
  const lock=c.disabled&&(!costs.some(([k,n])=>(p.bag[k]||0)<n)||!c.disabled.startsWith('Need '));
  return price+(lock?'<em>'+esc(c.disabled)+'</em>':'');
}
function followUp(app,t){
  const {w,p,panel,pin}=app;
  if(!t.campaign&&!['coat','home','notch','treaty','bowl','inquest','letter','assembly','trail'].includes(t.topic))return '';
  if(pin&&!pin.startsWith('task-')||w.trial)return '';
  const rows=missions(w,p,context(w,p)),q=leadMission(p,rows,pin);
  if(!q?.site||!PLACES[q.site]||q.npc===panel.npc&&t.topic===(q.topic||q.id))return '';
  const who=q.npc==='home'?'Home':(speaker(w,q.npc)||cast(p.story).find(c=>c.id===q.npc))?.name;
  const label=q.record?'Track record':who?'Track '+who:'Track '+q.title;
  const action=panel.npc===q.npc?btn('mission',esc(q.title),{value:missionPin(p,q),icon:'book'}):
    btn('pin',esc(label+' · '+PLACES[q.site].name),{value:missionPin(p,q),icon:'compass'});
  return '<div class="nextContact">'+action+'</div>';
}
function sleepingVisit(app,name,wake){
  const {w,p}=app;
  const text=sleepingPage(app,name,wake,nav('journal','Journal'));
  if(!INNS[siteAt(p)])return text;
  const rest=restStatus(w,p);
  return text+innWait(w,p)+(rest?restNotice(w,p,rest):p.mounted?'':restPreview(w,p)+restButton(w,p));
}
function talkPage(app){
  if(app.panel.wagon)return driverTalk(app);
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
        '<span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+choiceTerms(p,c)+'</span>',
        {disabled:!!c.disabled})+makeHere(w,p,c.cost)).join('')+'</div>';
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
  if(allowed&&!allowed.length)return sleepingVisit(app,d.speaker,wake);
  const office=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
  // Reviewing the papers opens the terms directly. Signing is a separate action.
  const t=panel.reply?.topic==='home'&&p.story.handover?null:panel.reply;
  panel.mood=expression(t?.topic||(topic==='assistance'&&r?'assistance':d.topic),t,p);
  const name=esc(d.speaker)+(office?' · '+esc(office.role):'');
  const head='<div class="dialogTop"><div class="kicker">'+name+'</div>'+symbol('close','x','End conversation')+'</div>';
  if(t){
    const reward=t.reward&&formatGoods(t.reward);
    const terms=t.topic==='table'&&p.story.table?.post===npc?tableTerms(p.story):'';
    const more=t.topic==='opening'?nav('help','Field guide'):
      terms||t.topic==='personal'||t.topic==='favour'?nav('family'):nav('journal','Journal');
    const next=t.topic==='coat'&&t.sleeve==='count'?'Choose the ending':t.topic==='home'?(p.story.legacy?.letter?.open?'Read letter':'Household book'):'Keep talking';
    // The result describes what happened. Only a separately attributed
    // reply belongs to the person on screen, even when a record quotes them.
    return head+'<h2 id="heading">'+esc(t.title||d.speaker)+'</h2>'+sleeve(panel,t.sleeve)+'<p>'+esc(t.message)+'</p>'+
      (t.speech&&!wake?'<p class="speech">'+esc(t.speech)+'</p>':'')+
      (terms?hint(terms):'')+
      (reward||t.xp?hint([reward?'Received '+reward:'',t.xp?'+'+t.xp+' XP':''].filter(Boolean).join(' · ')):'')+
      followUp(app,t)+
      '<div class="line">'+(wake?'':btn('reply',next,{icon:t.topic==='home'?'book':'talk'}))+more+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  }
  const help=topic==='assistance'&&r;
  const topics=[...d.topics,...r?[{id:'assistance',label:'Work'}]:[]].filter(q=>!allowed||allowed.includes(q.id));
  const choices=allowed?d.choices.filter(c=>urgent(w,p,npc,{kind:'choice',npc,choice:c.id})):d.choices;
  if(allowed&&!help&&!choices.length)return sleepingVisit(app,d.speaker,wake);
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
        act({kind:'help',npc,method:'pass',visit:call.at},'I can’t today')+'</div>'+
        makeHere(w,p,{[key]:1})+workPage(w,p,npc);
    }
    const need=GOODS[r.need].name.toLowerCase(),given=p.helped.includes(npc),take=r.agrees&&!r.retryAt;
    const request=take?'Take '+formatGoods({[r.product]:r.units}):'Ask for '+GOODS[r.product].name.toLowerCase();
    const warning=given?'You gave '+r.name+' 1 '+need+' today.':r.asked&&!take?'Asking again can cost trust.':'';
    const offer=openWork(w,p,npc);
    const inPack=offer?'':'In your pack · '+p.bag[r.need]+' '+need;
    const actions=r.met?'':'<div class="line giftActions">'+
      act({kind:'help',npc,method:'help'},'Give 1 '+esc(need),{disabled:given||!p.bag[r.need]})+
      act({kind:'help',npc,method:'ask',units:take?r.units:undefined},esc(request),{disabled:!r.available||r.retryAt,css:take?'mainBtn':''})+
      '</div>'+(warning||inPack?hint([warning,inPack].filter(Boolean).join(' ')):'');
    const gift=!given&&actions&&!offer?makeHere(w,p,{[r.need]:1}):'';
    return head+tabs+'<div class="giftTitle"><h2 id="heading">Gifts</h2>'+hint(r.task+' · '+r.strain+' · '+r.concern)+'</div>'+
      '<p class="speech">'+esc(r.reason+(r.word?' '+r.word:''))+'</p>'+actions+gift+workPage(w,p,npc,offer);
  }
  const sceneHeading=namedBy?'':'<h2 id="heading">'+esc(title)+'</h2>';
  const deposit=d.returnSite?siteAt(p)===d.returnSite?nav('market','See returns at this stall'):
    btn('pin','Find '+esc(PLACES[d.returnSite].name),{value:missionPin(p,{id:'coatReturn'}),icon:'marker'}):'';
  return head+tabs+sceneHeading+(wake||npc==='home'||d.topic==='coat'||d.topic==='assembly'?'<p>':'<p class="speech">')+esc(d.text)+'</p>'+shiftLine(w,npc)+deposit+
    (d.delivery?.canCraft?makeHere(w,p,d.delivery.goods):'')+
    '<div class="choices">'+choices.map((c,i)=>act({kind:'choice',npc,choice:c.id},
      '<span class="ordinal">'+(i+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
        (d.delivery?'':choiceTerms(p,c))+'</span>',
      {disabled:!!c.disabled,css:d.topic==='home'&&c.key==='sign'?'signTransfer':''})+(d.delivery?'':makeHere(w,p,c.cost))).join('')+'</div>'+
    (!choices.length?btn('close','Leave',{icon:'go'}):'');
}
function gearLabel(item){
  const spec=itemSpec(item);
  const perk=item.orb?.key==='ruins'?10:0;
  const effect=spec.slot==='hand'?weaponDamage(spec,item.grade)+' damage · '+spec.reach+' m':
    (spec.slot==='body'?bodyArmour(spec,item.grade)+' armour · ':'')+(spec.warmth+perk)+' warmth';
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
    const stitch=worn&&s.slot==='body'?mends(w,p):[];
    const needle=stitch.map(q=>act(q.action,'<span><b>'+esc(q.label)+'</b><small>'+esc(q.detail)+
      (q.disabled?' · '+esc(q.disabled):'')+'</small></span>',{css:'mend',disabled:!!q.disabled})).join('');
    const other=equipped(p,s.slot);
    const compare=worn||!other?'':hint('Wearing '+other.name+' · '+gearLabel(other));
    const short=cost&&Object.fromEntries(Object.entries(cost).filter(([k,n])=>p.bag[k]<n).map(([k,n])=>[k,n-p.bag[k]]));
    const place=cost?act({kind:'repair',id:item.id,site:siteAt(p),price:cost.coin},'Repair · '+formatGoods(cost),{disabled:!funds(p.bag,cost)}):
      item.wear>=100?'':atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):nav('market','Nearest markets');
    const history=sales(item);
    const more=hint(originOf(item)+' · '+item.id)+history.map(hint).join('')+
      (short&&Object.keys(short).length?hint('Still need '+formatGoods(short)+'.'):'')+
      (item.wear<100&&!trade&&!needle?hint('Repair at a valley market.'+(atSea(p.x)?' Take the free ferry from South Roads.':'')):'')+
      (orb?hint(orb.name+' fitted on day '+item.orb.day+' · '+orb.text):'')+
      (socket?hint(ORBS[socket].text+' Fit permanently at Greywood or Cinder Mine for 1 river glass and 1 iron.'):'')+
      '<div class="line">'+needle+place+
      (socket?btn('fit','Fit '+esc(ORBS[socket].name),{value:item.id,disabled:!funds(p.bag,socketCost)||!['camp','mine'].includes(siteAt(p))}):'')+
      (!worn&&!orb?btn('salvage','Dismantle · +1 stone',{value:item.id,css:'faint'}):'')+
      (!worn&&app.room&&trade?nav('offers','Exchange'):'')+'</div>';
    return '<article class="kitPiece"><div class="line apart"><div><div class="kicker">'+icon(s.slot==='hand'?'sword':'shield',14)+' '+
      filters[s.slot]+(worn?' · Equipped':'')+'</div><b>'+esc(item.name)+(item.grade?' '+gradeLabels[item.grade]:'')+'</b></div>'+
      act({kind:'equip',id:item.id},worn?'Unequip':!item.wear?'Broken':'Equip',{disabled:!worn&&!item.wear,css:worn?'':'accent'})+
      '</div>'+hint(gearLabel(item))+compare+
      fold('piece-'+item.id,item.wear<100?'Repair & history':socket?'Fit orb & history':history.length?'Trade history':'Details',more,
        !!history.length||!!socket||!!needle||!item.wear)+'</article>';
  });
  const showOrbs=Object.keys(ORBS).some(k=>p.artifacts.includes(k)||p.fittings[k]);
  return '<div class="stockFilters" role="group" aria-label="Equipment">'+Object.entries(filters).map(([id,name])=>
    btn('goods',name,{value:id,active:category===id})).join('')+'</div>'+
    hint(packSize(w,p)+' / 24 pieces'+(listed?' · 1 listed':''))+
    (rows.join('')||row('Nothing here','Make a piece or learn a pattern.',nav('craft')))+
    (showOrbs?fold('orbs','Expedition orbs',Object.entries(ORBS).map(([k,o])=>row(o.name,p.fittings[k]?'Set in '+p.fittings[k]:
      (p.artifacts.includes(k)?'Ready to fit on a '+o.part:'Found at '+o.source)+' · '+o.text)).join('')):'');
}
const gradeLabels=['','I','II','III','IV'];
function recipeEffect(p,id,r){
  if(!r.slot)return 'Makes '+formatGoods(r.yield);
  const grades=possibleGrades(p,id);
  const result=r.slot==='hand'?grades.map(g=>weaponDamage(r,g)).join(' or ')+' damage · '+r.speed+' s · '+r.reach+' m':
    r.slot==='body'?grades.map(g=>bodyArmour(r,g)).join(' or ')+' armour · '+r.warmth+' warmth':
    grades.map(g=>'Grade '+gradeLabels[g]).join(' or ')+' · '+r.warmth+' warmth';
  return result+(p.practice[id]?' · Familiarity '+p.practice[id]:'');
}
function recipeCard(w,p,name,desc,cost,lock,tools,project){
  return '<article class="entry"'+(project?' data-project="'+esc(project)+'"':'')+'><b>'+esc(name)+'</b>'+(desc?hint(desc):'')+
    '<div class="line apart">'+tokens(p.bag,cost)+tools+'</div>'+(lock?'<small>'+esc(lock)+'</small>':makeHere(w,p,cost))+'</article>';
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
  return (roster.some(q=>!q.closed)?hint('Meet a craftsperson and walk to their next stall together. Each teaches one pattern.'):'')+
    roster.map(({c,who,at,lesson,status,need,close,canLearn,sleeping,open,paused,closed})=>{
      const g=GUILDS[c.trade],known=p.patterns[c.trade],item=RECIPES[g.pattern];
      const active=focus===c.trade;
      const title=who.name+' · '+g.role;
      if(closed)return closedWorkshop(w,p,c.trade);
      const talk=paused||sleeping?'':btn('meet','Talk',{value:c.trade,icon:'talk',css:'mainBtn'});
      const point=btn('pin','Find · '+Math.ceil(distance(p,at))+' m',{value:tradePin(c.trade),icon:'compass'});
      const expand=btn('workshop','Details',{value:c.trade});
      if(!active)return row(title,(known?'Learned · ':'')+item.name+' · '+status,expand+(close?talk:point));
      const description=paused?(lesson?'Lesson paused. Your distance so far still counts.':'Try again later.'):
        sleeping&&lesson?'Your lesson continues when '+who.name+' wakes. Stay nearby.':
        sleeping?'Come back when '+who.name+' is awake.':lesson?Math.floor(lesson.walked)+' of '+lesson.needed+' m together. Stay within 12 m through arrival.':
        known?'Learned at '+PLACES[known.site].name+' on day '+known.day+'.':
        canLearn?'Walk '+need+' m together. Stay within 12 m until arrival. Join before the last 28 m.':
        p.trek?'Finish the current lesson first.':open?'No route yet. '+(room?'A job may still come up today.':'Close the menu to resume time.'):'Ask again after dawn.';
      const account=close&&!paused&&!sleeping&&cargoLine(c);
      return '<article class="entry"><div class="kicker">'+esc(status)+'</div><h3>'+esc(title)+'</h3>'+
        (account?hint(who.name+' · “'+account+'”'):'')+
        '<b>'+esc(item.name)+'</b> · To craft'+tokens(p.bag,recipeQuote(w,p,g.pattern).cost)+hint(description)+
        '<div class="line">'+(close?talk:point)+(known?patternLink(g):'')+
        (lesson?act({kind:'road',action:'leave',id:c.trade,day:w.day},'Part company'):'')+
        btn('workshop','Collapse',{value:''})+'</div></article>';
    }).join('');
}
function craftWarning(p,cost){
  const s=openSlip(p);
  if(s&&cost[s.key]){
    const used=s.amount-s.sold-(p.bag[s.key]-cost[s.key]);
    if(used>0)return 'Uses '+quantity(s.key,used)+' from your load. Tracking ends.';
  }
  const job=p.pact;
  if(job?.held&&cost[job.key]&&!canSpare(p,job.key,cost[job.key]))
    return 'You may need more '+GOODS[job.key].name.toLowerCase()+' for your agreement.';
  return '';
}
function craftPage(app){
  const {w,p,panel}=app;
  const place=nearStation(w.seed,p,'craft')?'camp':siteAt(p);
  const plans=Object.keys(RECIPES).map(id=>{
    const r=recipeQuote(w,p,id);
    const forge=needsForge(w,r,place);
    return {id,r,forge,ready:!r.lock&&!forge&&funds(p.bag,r.cost)};
  });
  // A recipe opened from Inventions or a teacher stays first even without supplies.
  // Changing categories clears panel.item and restores the usual order.
  const focus=RECIPES[panel.item];
  const category=panel.category||(!focus?'ready':focus.master?'master':focus.slot?'kit':'supply');
  const filters={ready:'Ready',supply:'Supplies',kit:'Gear',master:'Patterns'};
  const match=({r,ready})=>category==='ready'?ready:category==='master'?!!r.master:!r.master&&(category==='kit'?!!r.slot:!r.slot);
  const list=plans.filter(match).sort((a,b)=>Number(b.id===panel.item)-Number(a.id===panel.item)||Number(b.ready)-Number(a.ready));
  const cards=list.map(({id,r,forge,ready})=>{
    const desc=recipeEffect(p,id,r);
    const lesson=r.master&&!p.patterns?.[r.master];
    if(lesson&&gone(w,tradePin(r.master)))return closedWorkshop(w,p,r.master);
    const reason=r.lock||(forge?'Requires a forge at Cinder Mine or a camp smithy.':'');
    const tools=lesson?btn('workshop','Find teacher',{value:r.master,icon:'compass'}):
      r.lock&&r.tech&&!knows(w,r.tech)?btn('researchLink','Inventions',{value:r.tech,icon:'branch'}):
      !r.lock&&forge?jump('mine','Find forge'):act({kind:'craft',id},r.slot?'Make & equip':'Make',{disabled:!ready,icon:'craft'});
    const held=r.slot?p.gear.filter(piece=>piece.type===id).length:p.bag[Object.keys(r.yield)[0]];
    const warning=ready?craftWarning(p,r.cost):'';
    const description=desc+' · '+held+' in pack'+(warning?' · '+warning:'');
    return recipeCard(w,p,r.name,description,r.cost,reason,tools);
  });
  return '<div class="stockFilters" role="group" aria-label="Recipes">'+Object.entries(filters).map(([id,name])=>
    btn('goods',name,{active:category===id,value:id})).join('')+'</div>'+
    (cards.length?'<div class="recipeGrid">'+cards.join('')+'</div>':row('Missing supplies','Choose a recipe to see what you need.',
      btn('goods','See supplies',{value:'supply'})))+
    (category==='master'?nav('workshops','Travelling teachers'):'');
}
function skillsPage(app){
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p}=app,n=available(p),talents=talentIndex(p);
  return switchView(app,'Personal skills')+practiceBook(p,app.room)+'<p class="lead">'+skillSummary(p)+'</p>'+
    Object.keys(PATHS).map(id=>heading(pathTitle(p,id))+Object.values(talents).filter(s=>s.path===id).map(s=>{
      const own=skill(p,s.id),locked=s.parent&&!skill(p,s.parent);
      const pending=own?'':practiceLock(p,s.id);
      const desc=s.desc+(locked?' Requires '+talents[s.parent].name+'.':'')+(pending?' '+pending+'.':'');
      return row(s.name,desc,own?icon('check')+'Learned':learnButton(s.id,p,!!locked||!!pending||!n));
    }).join('')).join('');
}
function techPage(app){
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p,w}=app,TECH=inventions(w);
  return switchView(app,'Shared inventions')+hint('Everyone in this valley shares discoveries.')+
    Object.entries(TECH).map(([id,s])=>{
      if(knows(w,id))return '<article class="entry done" data-project="'+id+'"><b>'+esc(s.name)+'</b>'+hint(s.text)+
        learnedInvention(s)+'<div class="line">'+recipeLinks(id)+'</div></article>';
      const lock=atSea(p.x)?'Return to the valley first.':s.parent&&!knows(w,s.parent)?'Learn '+TECH[s.parent].name+' first.':researchLock(w,p,id);
      return recipeCard(w,p,s.name,s.text,s.cost,lock,learnButton(id,false,!!lock||!funds(p.bag,s.cost),atSea(p.x))+recipeLinks(id),id);
    }).join('');
}
function innWait(w,p){
  const seat=warmSeat(w,p),sitting=p.motion==='warm';
  const delay=recoverySeconds(w,p);
  const wait=sitting?'Warming at the inn. Move to stand up.':
    seat?'Sit here to warm up while you wait.':
    (p.mounted?'Dismount':'Stand')+' at the door under the tankard sign to warm up.';
  const button=seat&&!sitting?act({kind:'warm',id:seat.site},'Warm up and wait',{icon:'fire'}):
    !innDoor(p)?btn('faceNearby','Face inn door',{value:'inn-'+siteAt(p),icon:'compass'}):'';
  return row('Inn',wait,button)+(delay?hint('Stay clear of harm for '+delay+'s in play before resting.'):'');
}
function restPreview(w,p){
  if(!sheltered(w,p)||p.health<=0)return '';
  const {food,health,sleep}=restReading(w,p);
  const feeling=feelingLine(p);
  return hint((feeling?feeling+' ':'')+'At dawn 08:00 · Food '+food.join(' → ')+' · Health '+health.join(' → ')+
    ' · Warmth and stamina 100 · Dry clothes.'+
    (sleep===undefined?'':sleep?' Up to '+duration(sleep)+' of sleep.':' Less than 30 min to sleep.')+
    (w.lived===1&&food[1]<15?' Shelter broth lasts until dawn.':'')+
    (p.practiceWaiting?' Rest now and you’ll skip the remaining practice.':''));
}
function restButton(w,p,label='Rest until dawn'){
  if(!sheltered(w,p)){
    const hall=hallAt(p.x);
    if(hall==='inn')return btn('roomMark','Find bed',{value:'rest',icon:'bed'});
    if(hall)return btn('roomMark','Path outside',{value:'exit',icon:'leave'});
    return atSea(p.x)?nav('map','Find a station'):jump('camp','Show camp on map');
  }
  return act({kind:'rest'},label,{icon:'bed',disabled:!!w.trial||p.mounted||p.health<=0||INNS[siteAt(p)]&&recoverySeconds(w,p)>0});
}
function restVotes(w,r){
  const waiting=players(w).filter(q=>!r.ids.includes(q.id));
  if(!waiting.length)return 'Everyone online has voted. Confirm when all are sheltered.';
  if(r.mine)return 'Waiting for '+(waiting.length===1?waiting[0].title:waiting.length+' companions')+'.';
  if(r.ids.length===1)return w.players[r.ids[0]].title+' wants to rest until dawn.';
  return 'Everyone online must agree to rest.';
}
function restNotice(w,p,r){
  if(!r)return '';
  const hall=hallAt(p.x);
  const where=hall==='inn'?'Stand by the bed.':hall?'Find shelter outside.':
    atSea(p.x)?'Meet at any island station.':'Find shelter on foot.';
  const note=p.mounted?'Dismount to rest.':!sheltered(w,p)?where:
    p.ready?.until>w.tick?'Resting cancels your challenge request.':restVotes(w,r);
  const agree=!r.mine||r.ids.length===r.total?restButton(w,p,r.mine?'Rest until dawn':'Agree to rest'):'';
  const withdraw=r.mine?act({kind:'rest',cancel:true},'Withdraw',{icon:'x'}):'';
  return restPreview(w,p)+row('Rest · '+r.ids.length+'/'+r.total+' · '+r.seconds+'s',note,agree+withdraw);
}
function campPage(app){
  const {p,w}=app,here=siteAt(p),field=farmState(w),rest=restStatus(w,p);
  const amount=granaryShare(w,p),plot=here==='camp'&&field&&fieldReading(p);
  return heading(meetingAt(p)?.name||PLACES[here]?.name||'On the road')+
    (INNS[here]?innWait(w,p):'')+
    restNotice(w,p,rest)+(!rest?restPreview(w,p):'')+
    (!rest&&p.mounted?hint('Dismount to rest.'):!rest&&p.ready?.until>w.tick?hint('Resting cancels your challenge request.'):'')+
    '<div class="line">'+(rest?'':restButton(w,p))+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):'')+'</div>'+
    (plot?row('Barley field · '+plot.place,plot.here?'':'You can work the field from anywhere in camp.',
      (plot.here?'':btn('faceNearby','Find field',{value:plot.id,icon:'compass'}))+
      act({kind:'farm',id:field.action},field.label,
        {disabled:!field.action||field.action==='sow'&&!p.bag.grain,icon:field.label.includes('barley')?'':'grain'})):'')+
    (here==='camp'&&w.built.granary?row('Granary · '+w.stores.grain+' barley in store',
      'One share per traveller per day.'+(w.kitchens?.fromGranary?' '+w.kitchens.fromGranary+' barley sent to the road kitchens so far.':''),
      act({kind:'claim',day:w.day,amount},amount?'Collect '+amount+' barley':p.collected===w.day?'Collected today':'Empty until dawn',
        {disabled:!amount})):'')+
    (here==='camp'&&fieldAvailable(w)?hint(w.crop.rooted?'Sows have flattened the barley. Stand it up before harvest.':'A sow visits ripening barley after dusk. Stay to clap her away or guard the field through harvest.')+
      (w.crop.rooted?'':act({kind:'wild',id:'sow0',action:'hang'},'Hang wind bells · '+formatGoods(bellCost(w,p)),{icon:'grain',disabled:!funds(p.bag,bellCost(w,p))})+makeHere(w,p,bellCost(w,p))):'' )+
    (here==='camp'&&w.crop?.warded?hint('The barley is protected until harvest.'):'')+
    (p.wetness>.38?hint('Your clothes are wet. A fire dries them quickly. A woven cloak sheds rain.'):'')+
    (knows(w,'waterwheel')?row('Mill pond',w.race.pond+' m³ · '+w.race.queued+' sacks waiting',nav('mill')):'')+
    hint(w.season[0].toUpperCase()+w.season.slice(1)+' · '+w.weather+
      (rest?'':app.room?' · Everyone online must agree to rest.':' · Rest advances the whole valley.'))+forecast(w)+
    publicWorks(app,here);
}
function workEffect(w,p,q){
  const rank=Math.min(q.limit,q.rank+1);
  const next=q.rank<q.limit&&q.rank?'At rank '+rank+' · ':'';
  switch(q.id){
    case 'house':return next+'Rest heals '+12*rank+' extra health.'+
      (!q.rank?' Includes a bed and household chest.':'')+(rank===1&&restFood(w,0)>restFood(w,1)?' Rest uses up to '+restFood(w,1)+' Food instead of '+restFood(w,0)+'.':'');
    case 'clinic':return next+'Rest heals '+8*rank+' extra health.'+(!q.rank?' Opens the Marsh Bell project.':'');
    case 'field':return (q.rank?next:'Sow 1 more barley after building. ')+'Harvest '+(2+2*rank)+' barley, or '+((4+2*rank)*(skill(p,'orchard')?2:1))+' if you tend it.';
    case 'granary':return next+'Store '+2*rank+' barley each dawn, up to 16. Take up to '+(2+rank)+' a day.'+
      (w.version===FULL_REVISION?' Road kitchens can take the surplus.':'');
    case 'tower':return peaceful(w)?'No raiders in this valley. The tower will stand idle.':
      next+'Hit one enemy within '+(16+2*rank)+' m for 12 damage every '+Math.ceil(30/rank)/HZ+' s.';
    case 'forge':return next+'Forge gear at camp. Repairs cost up to '+rank+' crown'+(rank>1?'s':'')+' less here.';
    case 'levee':return next+'Cut natural floodwater by '+Math.round(100*(1-1/(1+.62*rank)))+'%. Mill pond holds '+(480+120*Math.min(2,rank))+' m³.';
    default:return q.text;
  }
}
function siteCard(app,q,title,effect,costLeft){
  const {p,w}=app;
  const done=q.jobs.filter(j=>j.paid).length;
  const line=done?' · '+done+'/'+q.jobs.length+' fitted':'';
  const cost=job=>formatGoods({[job.material]:job.amount});
  const jobs=q.jobs.map(job=>{
    const {material,amount,paid,worker,seconds,label}=job;
    if(paid)return '<span class="fitted">'+icon('check')+' '+label+'<small>'+cost(job)+' fitted</small></span>';
    if(worker){
      const who=w.players[worker],left=Math.ceil((who.until-w.tick)/HZ);
      return '<span>'+label+'<small>'+esc(who.title)+' · '+left+' s left</small></span>';
    }
    const spare=canSpare(p,material,amount);
    const note=!spare&&p.bag[material]>=amount?'Reserved':'Have '+p.bag[material];
    const action={kind:'build',id:q.id,rank:q.rank,material,amount};
    return act(action,label+' · '+seconds+' s<small>'+cost(job)+' · '+note+'</small>',
      {disabled:p.mounted||p.swimming||!spare||!!p.work});
  }).join('');
  const wait=p.mounted?'Dismount to work.':p.swimming?'Stand on dry ground.':'';
  return '<article class="entry" data-project="'+q.id+'"><b>'+esc(title+line)+'</b>'+hint(effect)+
    '<div class="workParts">'+jobs+'</div>'+(wait?hint(wait):makeHere(w,p,costLeft))+'</article>';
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
    const progress=w.lived===1?(q.rank?' · Rank '+q.rank:''):' · '+q.rank+'/'+q.limit;
    const first=w.lived===1&&q.rank&&w.annals?.find(([,id])=>id===q.id);
    const year=first&&Math.ceil(first[0]/16);
    const age=year&&year<Math.ceil(w.day/16)?' · Built in Year '+year:'';
    const title=q.name+progress+age,effect=workEffect(w,p,q);
    const {cost,note}=workLeft(q);
    if(w.lived===1&&(q.rank===q.limit||q.today)){
      const info=workEffect(w,p,{...q,limit:q.rank});
      const next=q.today?fold('upgrade-'+q.id,'Upgrade after dawn',
        hint(effect)+tokens(p.bag,q.cost)+hint((q.lock?q.lock+' · ':'')+note)):'';
      return '<div data-project="'+q.id+'">'+row(title,info,icon('check'),'done')+next+'</div>';
    }
    if(q.rank===q.limit)return row(title,effect,icon('check'),'done');
    if(q.jobs&&!q.lock&&site===here)return siteCard(app,q,title,effect,cost);
    const control=q.lock?btn('researchLink','Inventions',{value:q.rank>=2?'hoist':q.tech,icon:'branch'}):
      site!==here?jump(site):act({kind:'build',id:q.id,rank:q.rank},q.rank?'Upgrade':'Build',
      {icon:'hammer',disabled:!!q.lock||!funds(p.bag,q.cost)});
    return recipeCard(w,p,title,effect+(note?' · '+note:''),cost,q.lock,control,q.id);
  }).join('')+(site==='marsh'&&!w.built.clinic?bell:'');
  const note=w.lived===1&&app.room?hint('Fit different parts together. Move to stop.'):'';
  const local=sites.has(here)?heading('Build here')+note+cards(here):'';
  return local+heading(local?'Elsewhere':'Public works')+[...sites.keys()].filter(k=>k!==here).map(site=>{
    const list=sites.get(site).map(q=>{
      if(w.lived!==1)return q.name;
      if(q.jobs?.some(j=>j.worker))return q.name+' (building)';
      const fitted=q.jobs?.filter(j=>j.paid).length;
      return q.name+(fitted?' ('+fitted+'/'+q.jobs.length+' fitted)':q.rank===q.limit?' ✓':'');
    });
    if(site==='marsh'&&bell)list.push('Marsh Bell');
    return '<details class="guide" data-fold="works-'+site+'"><summary>'+esc(PLACES[site].name)+
      '<small>'+esc(list.join(' · '))+'</small></summary>'+cards(site)+'</details>';
  }).join('');
}
function trialsPage(app){
  const {w,p}=app,g=trialGoal(w,p),block=trialBlock(w,p);
  if(g){
    const q=TRIALS[g.id],leg=trialLeg(app),record=p.records[g.id];
    const action=leg?leg.label:g.action?g.label:'Guard the cart';
    const progress=leg?.text||g.text;
    const advice=g.id==='relay'?(leg.mode==='road'&&!leg.detour?
      'After each beacon, '+(app.touch?'tap Face and push forward.':'press R and hold W.'):
      'Set a route to the beacons. A companion can ride ahead.'):q.summary;
    const mark=q.mark?'Finish in '+q.mark+' seconds':'Keep the cart undamaged';
    const back=leg?legButtons(leg,p):btn('close','Back to field',{icon:'flag'});
    return '<article class="entry leadQuest"><div class="kicker">'+esc(q.name)+'</div>'+
      '<h3>'+esc(PLACES[g.site].name)+' · '+g.time+'s</h3><p>'+esc(action)+' · '+esc(progress)+'</p>'+
      '<div class="line">'+back+(leg?.detour?jump(g.site,'Map'):nav('map','Map'))+'</div></article>'+
      '<p>'+esc(advice)+'</p>'+hint(mark+' for the '+q.colour.toLowerCase()+' flag.')+
      (record?hint('Best '+record.best.toFixed(1)+' s'+(record.day===w.day?' · Paid today':'')):'');
  }
  const start=atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):jump('camp','Show Greywood on map');
  return (p.sleepUntil>w.tick?hint('Joining a challenge withdraws your request to rest.'):'')+
    (block?hint(block)+(!trialStart(p)?start:''):hint((players(w).length>1?'Everyone online must join here within 45 seconds. ':'')+
      'Earn 25 XP, 14 crowns and a river glass for your first contribution to a win in each challenge each day. Win a flag to fly by the campfire.'))+
    availableTrials(w).map(id=>{
      const q=trialQuote(w,p,id),record=p.records[id];
      const mark=q.mark?'Finish in '+q.mark+' seconds':'Keep the cart undamaged';
      const ready=Object.values(w.players).filter(v=>v.online&&v.ready?.id===id&&v.ready.until>w.tick);
      return '<article class="entry"><div class="kicker">'+q.seconds+' seconds · '+q.colour+' flag'+(record?.pennant?' earned':'')+'</div><h3>'+q.name+'</h3><p>'+esc(q.summary)+'</p>'+
        hint((id==='ferry'?q.need+' sacks · ':'')+mark+(record?.pennant?' again.':' for the flag.'))+
        (ready.length?hint('Ready · '+ready.map(v=>v.title+' '+secondsLeft(w,v.ready.until)+' s'+(trialStart(v)?'':' · away from camp')).join(', ')):'')+
        (id==='ferry'?hint('Volunteers · '+(q.help.map(n=>response(w,p,n).name).join(' and ')||'No volunteers yet. Ask about Work at camp and at the ferry.')):'')+
        (record?hint(record.wins+(record.wins===1?' win':' wins')+' · Best '+record.best.toFixed(1)+' s'+(record.day===w.day?' · Paid today':'')):'')+
        (q.risk?hint(q.risk):'')+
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
        o.piece?'Buy · '+quantity('coin',o.amount):'Accept offer',{disabled:p.bag[o.want]<o.amount||o.piece&&packSize(w,p)>=24})+makeHere(w,p,{[o.want]:o.amount}))).join(''):hint('No offers yet.'))+
    (!posted&&trade?heading('Post an exchange')+
      '<div class="tradeForm"><label>Give<select id="giveItem" data-goods="Give">'+options(goods,app.panel.giveItem||'wood')+'</select></label><label>Units<input id="giveCount" type="number" value="1" min="1" max="20"></label>'+
      '<label>Receive<select id="wantItem" data-goods="Receive">'+options([...goods,'coin'],app.panel.wantItem||'coin')+'</select></label><label>Units<input id="wantCount" type="number" value="4" min="1" max="100"></label></div>'+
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
    (w.lived===1?'':hint('Earlier rules · Start a new party for practice and building in stages.'))+
    hint('Keep the link private. Open it in this browser to return. The valley closes after 30 days without a visit.')+
    Object.values(w.players).map(q=>{
      const me=q.id===p.id;
      const trip=q.online&&passenger(q);
      const mode=trip&&(q.motion==='cart'?'Cart':q.motion==='ferry'?'Ferry':'Tow');
      const status=trip?(me?'You · ':'')+mode+' · Arrive '+passageTime(w,q.until-w.tick):
        me?'You':!q.online?'Away':q.health<=0?'Needs aid':activeSite(w,q);
      const ready=q.sleepUntil>w.tick?' · Ready to rest':q.ready?.until>w.tick?' · Ready for '+TRIALS[q.ready.id].name:'';
      const following=app.pin===q.id;
      const stop=following?btn('pin','Stop tracking',{value:'',icon:'x'}):'';
      const far=distance(q,p)>6;
      const find=!me&&q.online&&far&&!following?btn('track','Find',{value:q.id,icon:'compass'}):'';
      // Only the invitation requires standing together. Archers can
      // call off a bout while keeping their distance.
      const action=p.duel===q.id?act({kind:'duel',id:'leave'},'End bout'):
        me||!q.online||far||trip||passenger(p)||peaceful(w)||w.trial||p.duel||q.duel?'':
        act({kind:'duel',id:q.id},q.invite?.to===p.id&&q.invite.until>w.tick?'Accept bout':'Invite to bout');
      return row(q.title,status+ready,stop+find+action,'',true);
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
  const count=list?.querySelectorAll('button[data-do=act]').length;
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
const foldKey=n=>n.dataset.fold||n.className+'|'+n.querySelector('summary')?.textContent;
// Capture reading position only. After the world advances, re-price every
// offer and draw new controls. Never restore a pending click or a bill.
export function readingPlace(host,project){
  const top=host.querySelector('.scroll')?.scrollTop||0;
  const folds=new Map(),positions=new Map();
  for(const node of host.querySelectorAll('details'))folds.set(foldKey(node),node.open);
  for(const node of host.querySelectorAll('[data-pane]'))positions.set(node.dataset.pane,node.scrollTop);
  const anchor=project&&host.querySelector('[data-project="'+project+'"]');
  return {top,folds,positions,project,y:anchor?.getBoundingClientRect().top};
}
function putBack(host,place){
  if(!place)return;
  const {top,folds,positions,project,y}=place;
  for(const node of host.querySelectorAll('details')){
    const key=foldKey(node);
    if(folds.has(key))node.open=folds.get(key);
  }
  const scroll=host.querySelector('.scroll');
  scroll.scrollTop=top;
  const anchor=project&&host.querySelector('[data-project="'+project+'"]');
  if(anchor&&Number.isFinite(y)){
    let shift=anchor.getBoundingClientRect().top-y;
    // Adding “1/2 fitted” can wrap the cost onto another line. Move only
    // as far as needed to keep the title and both parts visible together.
    const parts=anchor.querySelector('.workParts');
    if(parts){
      const view=scroll.getBoundingClientRect();
      const min=parts.getBoundingClientRect().bottom-view.bottom+3;
      const max=anchor.querySelector('b').getBoundingClientRect().top-view.top-3;
      if(min<=max)shift=Math.max(min,Math.min(shift,max));
    }
    scroll.scrollTop+=shift;
  }
  if(positions.size)for(const node of host.querySelectorAll('[data-pane]')){
    if(positions.has(node.dataset.pane))node.scrollTop=positions.get(node.dataset.pane);
  }
}
export function renderPanel(app,keep=false){
  const {panel,w,p}=app,host=document.getElementById('panel'),veil=document.getElementById('veil');
  clearFilm();watchChoices?.disconnect();watchChoices=null;
  if(!panel){host.hidden=veil.hidden=true;host.replaceChildren();return;}
  const place=panel.afterWork||(keep&&host.dataset.page===panel.page?readingPlace(host):null);
  delete panel.afterWork;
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
  const goal=land?playerGoal(app):null;
  const reading=land?mapReading(w,p,panel,goal,app.seenPrices):null;
  // Follow a companion's handoff until the rider picks a place. Trade
  // selections stay fixed so a changing bid cannot redirect a purchase.
  if(reading&&(reading.trade||!goal?.trial))panel.selected=reading.selected;
  const body=renderers[page](app,reading);
  host.innerHTML=talk?'<div class="scroll">'+body+'</div>':frame(app,title,body);
  const resume=host.querySelector('[data-do=finishWork]');
  if(resume||passenger(p))for(const action of host.querySelectorAll(
    '[data-do=act],[data-do=makeHere],[data-do=loadRoute],[data-do=dismissLoad],[data-do=salvage],[data-do=fit]'
  ))action.disabled=true;
  goodsPickers(host);
  illustrate(host);
  putBack(host,place);
  if((page==='tech'||page==='skills')&&!place?.positions.has('paths')){
    const selected=host.querySelector('.studyNode[aria-pressed=true]');
    if(selected)selected.scrollIntoView({block:'nearest'});
    else if(!place&&page==='tech'&&panel.detail&&Object.hasOwn(inventions(w),panel.detail))
      host.querySelector('[data-project="'+panel.detail+'"]')?.scrollIntoView({block:'start'});
  }
  if(!passenger(p))observePrices(app,host);
  if(page==='journal'||page==='family')paintPeople(host,w,p);
  if(page==='map'&&site)hallChart(host.querySelector('canvas'),w,p,currentGoal(w,p,null,app.roomMark),id=>{
    app.roomMark=id;
    renderPanel(app,true);
  });
  else if(page==='map'&&atSea(p.x))drawSea(app,host);
  else if(reading)drawLand(app,host,goal,reading);
  if(!keep)(resume||host.querySelector(talk?'button':'#heading'))?.focus({preventScroll:true});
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
