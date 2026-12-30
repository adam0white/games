import { exchangeText, giftText, useWarning } from './appraisal.js';
import { workPrices } from './work-value.js';
import { CUSTOMS } from './story/customs.js';
import { driverTalk } from './driver.js';
import { walkBar } from './talk-walk.js';
import { recordedLine } from './dialogue-voice.js';
import { button as btn, icon, symbol, esc, key } from './icons.js';
import { INNS, innDoor, PLACES, siteAt, distance, bearing } from './valley.js';
import { activeSite, currentGoal, missionPin, playerGoal } from './wayfinding.js';
import { bindNearby, fieldReading, nearbyList, syncNearby } from './field-list.js';
import { almanac, surveyGoal, surveyReading } from './survey.js';
import { trialLeg, legButtons } from './trial-road.js';
import { TRIALS, trialQuote, trialDuration, trialGoal, trialStart, trialBlock, trialResult, trialTime, prizeLabel, secondsLeft } from './challenges.js';
import { speaker } from './story/treaty.js';
import { conversation, entries as missions } from './story/coat-scenes.js';
import { dawnLoss, leadMission, selected } from './story/lead.js';
import { mends } from './story/coat-work.js';
import { sleeve } from './story/sleeve.js';
import { deliveryTerms, openWork, reviewAction } from './contracts.js';
import { cropWatch, bellCost, census } from './sounder.js';
import { CAMPAIGNS, ENDINGS, cast, family, timeline, benefits, rankEffect } from './story/index.js';
import { tableTerms } from './story/table.js';
import { TRADE_SITES, response, deliveryStock, canSpare, openSlip } from './economy.js';
import { ORBS, orbFor, sales, socketCost } from './orbs.js';
import { researchLock } from './learning.js';
import { packSize, available, GOODS, goods, goodName, skillSummary, equipped, needsForge, skill, hand, itemSpec, originOf, funds, formatGoods, quantity, RECIPES, hasRecipe, inventions,
  talentIndex, pathTitle, PATHS, recipeQuote, knows, bodyArmour, weaponDamage, possibleGrades } from './progress.js';
import { gone, unavailable } from './absence.js';
import { benchLabel, context, farmState, repairCost, nearby, byWorker, byRecord, warmSeat, recoverySeconds, danger } from './life.js';
import { HZ, passenger, peaceful, players, clockText, restReading } from './mechanics.js';
import { settlement } from './settlement.js';
import { newsPage, valleyToday, worldHistory, sharedWorks } from './valley-news.js';
import { dawnLetter } from './dawn-letter.js';
import { frame, pages, nav, today, syncStatus, sectionLink } from './folio.js';
import { packPage, toolUse } from './inventory.js';
import { illustrate, itemIcon } from './goods-art.js';
import { preferences, fieldGuide } from './front.js';
import { displayCode } from './room.js';
import { GUILDS } from './guilds.js';
import { roadTalk, lessonReadings, cargoLine, patternLink, closedWorkshop, sleepingPage, passingTalk, unavailablePage } from './road-talk.js';
import { schedule, marker as tradePin } from './wayfarers.js';
import { appeal } from './errands.js';
import { restStatus, sheltered, granaryShare } from './simulation.js';
import { shareOffer, surplus } from './road-kitchens.js';
import { currentRules, learningRules } from './rules.js';
import { atSea, seaAt, ISLANDS } from './tidewater.js';
import { passageTime } from './journey.js';
import { crossingTicks, courseFor, dockAt, withinLine, meetingAt, aboard, joinable, windAt } from './navigation.js';
import { seaChart } from './sea-chart.js';
import { seaVisit, sailingLead } from './story/straits.js';
import { onDuty, coastClerk, wakeAt, urgentTopics, urgent } from './attendance.js';
import { clockAt } from './workdays.js';
import { openingWait } from './market-traffic.js';
import { shiftNote } from './shifts.js';
import { importTarget, portLedger } from './coast.js';
import { angle, markedCourse } from './sailing-guide.js';
import { hallAt } from './valley.js';
import { hallChart } from './hall-chart.js';
import { HALLS, peal, markName, nearStation, lostWorker, entranceRoute } from './vaults.js';
import { pricePage, marketPage, quayTable } from './stall.js';
import { observePrices } from './seen-prices.js';
import { goodsPickers } from './goods-picker.js';
import { makeHere } from './make-here.js';
import { deliveryNeed, fieldClue, findLink, materials, firstGather, guideOn } from './supply-route.js';
import { sluicePage } from './sluice.js';
import { duration, practiceLock } from './training.js';
import { practiceBook, practiceLink, feelingLine } from './practice-book.js';
import { tree, switchView, learnButton, recipeLinks, learnedInvention } from './learning-view.js';
import { mapReading, overland, cartButton } from './overland.js';
import { atlas } from './chart.js';
import { photographic, renderField, clearFilm } from './album.js';
import { miniature, paintPeople } from './miniatures.js';

const jump=(site,label)=>btn('place',esc(label||PLACES[site].name),{icon:'marker',value:site});
const act=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const heading=text=>'<h3>'+esc(text)+'</h3>';
const row=(title,desc,tools='',css='',plainTitle=false)=>'<div class="row '+css+'"><div><b'+(plainTitle?' data-plain':'')+'>'+esc(title)+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</div><div class="line">'+tools+'</div></div>';
const tokens=(bag,cost,page,id='')=>'<div class="tokens">'+Object.entries(cost||{}).map(([k,n])=>{
  const count=bag[k]||0,short=count<n;
  const text=n+' '+esc(goodName(k,n))+' · Have '+count;
  if(page&&short&&materials.includes(k))return findLink(k,n,page,id,'<span>Find · '+text+'</span>');
  return '<span class="'+(short?'short':'')+'">'+text+'</span>';
}).join('')+'</div>';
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
      (line?story.person+' is checking the eel line in the refuge drain.':!roomMark?'Rescue options.':'Find '+story.person+' in the refuge.')+
      ' Give 1 flatbread, use 1 medicine or guide them out for 32 stamina.')+
    heading('The bell order')+
    hint(stages.map(id=>markName(id)+(h.lit.includes(id)?' ✓':'')).join(' → ')+'. A false note resets the sequence.')+
    '<div class="line">'+[...stages,...lost&&!h.rescued?[]:['worker'],'relic'].map(mark).join('')+'</div>'+
    (p.artifacts.includes(site)?hint(story.token+' · '+story.ending):hint('Read the brass clock in the archive for 8 crowns and 2 river glass. Once per traveller.'))
    :hint('Visit your household chest, cook by the fire or rest in your own bed.')+
    '<div class="line">'+['rest','storage','craft'].map(mark).join('')+'</div>';
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Floor plan. Tap a mark to follow the route."></canvas></div><div>'+
    '<p class="lead">'+esc(story.subtitle)+'</p>'+hint(goal.text+' · '+(goal.trail.length?
      Math.round(goal.meters??distance(goal.point,p))+' m':'No clear route. Step back into the passage and select the mark again.'))+
    '<div class="line">'+btn('roomMark','Path outside',{value:'exit',icon:'leave',css:'mainBtn'})+
    (h&&!peaceful(w)?mark('den'):'')+
    (roomMark?btn('roomMark','Follow story',{value:''}):'')+'</div>'+details+
    hint((h&&roomMark&&goal.trail.length?(app.touch?'Tap Face, then push forward.':'Press R, then hold W.'):'Select a mark to follow it.')+
      ' Red line · Route. Blue arrow · You. Red arrows · Friends.')+'</div></div>';
}
const courseLine=(p,to)=>'Direct bearing · '+angle(bearing(p.aboard?p:seaAt(p.x,p.z)?.launch||p,to.launch));
function windLine(w,p){
  const weather=windAt(w,p);
  return 'Wind toward '+angle(weather.yaw)+' · '+weather.wind.toFixed(1)+' m/s.';
}
function chartTarget({w,p,panel,ferryPin}){
  return ISLANDS[panel.selected]||(!p.aboard&&ferryPin?ISLANDS.roads:courseFor(w,p));
}
function drawSea(app,host){
  const {w,p,panel}=app;
  panel.chartTick=w.tick;
  seaChart(host.querySelector('canvas'),w,p,playerGoal(app),chartTarget(app).id,id=>{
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
  syncStatus(w,p,host);
  if(panel.page==='pause'&&app.room)set('time[data-party-clock]',clockText(w));
  if(panel.page==='talk'&&panel.topic==='assistance'&&app.room){
    const call=appeal(w,p,panel.npc);
    if(call)set('[data-appeal-left]',call.seconds+'s left');
  }
  if(panel.page==='talk'&&panel.topic==='learn'&&panel.trade&&host.querySelector('[data-lesson-when]')){
    const c=w.carriers.find(row=>row.trade===panel.trade);
    if(c){
      const q=schedule(w,c,p);
      if(q.canLearn&&q.close&&!q.forage){
        const {when,goal}=lessonReadings(w,c,q);
        set('[data-lesson-when]',when);
        set('[data-lesson-goal]',goal);
      }
    }
  }
  if(panel.page==='options'&&app.room){
    const sheet=host.ownerDocument?.querySelector('dialog.pictureTry[open]');
    if(sheet)syncStatus(w,p,sheet);
  }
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
  set('[data-bearing]',courseLine(p,chartTarget(app)));
  set('[data-wind]',windLine(w,p));
  drawSea(app,host);
}
function crossingPage(app){
  const {w,p}=app,to=chartTarget(app),from=dockAt(p);
  const here=!p.aboard&&seaAt(p.x,p.z);
  const goal=app.ferryPin?playerGoal(app):sailingLead(w,p);
  const returning=goal?.viaFerry&&to===ISLANDS.roads;
  const board=returning&&here===to&&from===to;
  return '<div class="mapBody"><div class="paper"><canvas id="atlas" aria-label="Chart of the Straits. Select a quay or choose an island from the list."></canvas></div><div>'+
    '<select aria-label="Choose an island" id="destination">'+Object.values(ISLANDS).map(i=>
      '<option '+(to===i?'selected':'')+' value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select>'+
    (returning?'<div><b>'+esc(goal.title)+'</b>'+(board?
      passageButton(w,{kind:'packet',id:to.id},'Free ferry to Long Quay',{icon:'anchor',css:'mainBtn'}):hint(goal.text))+'</div>':
      '<div><div class="kicker">'+(w.signals.includes(to.id)?'Signal lit':'Signal dark')+' · '+(p.coasts.includes(to.id)?'Visited':'Uncharted')+'</div>'+
      '<h3>'+esc(to.name)+'</h3>'+hint(to.description)+'</div>')+
    (here===to?(returning?'':hint('You are here. Follow the pale trail between the pier and the station.')):
      '<div class="line"><b data-bearing>'+courseLine(p,to)+'</b>'+
      act({kind:'course',id:to.id},p.aboard?'Set my course':'Set course',{icon:'compass',css:'mainBtn'})+'</div>')+
    '<p class="small"><span data-wind>'+windLine(w,p)+'</span> The chart gives sailing distance. Pale water marks shoals.</p>'+
    '<div class="line">'+(p.aboard?nav('crew','Sailing orders'):from?nav('quay','Boats and freight'):'')+nav('journal')+'</div>'+
    (returning?'':'<div><b>'+esc(goal.title)+'</b>'+hint(goal.text)+'</div>')+
    (goal.viaFerry?'':hint('For the valley, take the free ferry from South Roads. It sails at all hours.'))+'</div></div>';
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
function deliveryFee(app,book,job){
  const receipt=book.payout?[book.payout+' crowns',book.bonus?'1 commission':'',book.berth?'1 for the prepared berth':''].filter(Boolean):[];
  const price=receipt.length?receipt[0]+(receipt.length>1?' including '+receipt.slice(1).join(' and '):''):
    job.fee+' crowns'+(book.bonus?' plus possible commission':'');
  if(!book.extra)return price;
  const bread=exchangeText(app,'bread',{side:'receive',unknown:''});
  return price+' and 1 flatbread'+(bread?' ('+bread+')':'');
}
function crateTerms(app,book){
  const {cargo,id,items}=book;
  const line=quantity(cargo.key,cargo.count)+' · '+deliveryFee(app,book,cargo)+' on delivery.';
  // Unloading adds to this stall's stock. Quote only a sale possible here now.
  const offer=id===cargo.to&&items.find(i=>i.key===cargo.key);
  if(!offer?.funded||!offer.spare)return line;
  const effect=offer.n+cargo.count>=importTarget?'ends':'may lower';
  return line+' Unloading '+effect+' the bid of '+offer.bid+' crowns for your '+GOODS[cargo.key].name.toLowerCase()+'.';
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
  const ticks=crossingTicks(w);
  return act({...order,ticks},label+' · 30 min · Arrive <span data-arrival="'+ticks+'">'+esc(passageTime(w,ticks))+'</span>',opts);
}
function crewPage(app){
  const {w,p}=app,boat=w.ships[p.aboard];
  if(!boat)return hint('Your boat is waiting at a pier.')+nav('map');
  const skipper=w.players[boat.id],helm=skipper===p,people=aboard(w,boat.id);
  const i=withinLine(p),rescuer=ISLANDS[boat.from],q=markedCourse(p);
  const hintText=helm?'Push forward to set sail. Steer left or right. Pull back to brake, then reverse. Let go to come to rest.':
    'Hold forward to row. You can go ashore at a pier, or ask for a tow back to the departure point.';
  return '<div class="ribbon"><span>'+esc(skipper.title)+' at the helm</span><span>'+people.length+' of 6 aboard</span></div>'+
    heading(q?'Your chart · '+q.name:'Your chart · No course set')+hint(hintText)+
    (people.length>1?hint('Only the skipper steers. Your course stays on your chart.'):'')+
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
    '<p>Take your pack on the free ferry. The crossing takes 30 game minutes ('+crossingTicks(w)/HZ+'s of play).</p>'+
    (room?hint('Each player boards separately.'):'')+
    hint('For the free return trip, open Boats and freight at the same pier in South Roads.')+
    '<div class="line">'+(p.mounted?act({kind:'mount'},'Dismount for ferry',{icon:'horse'}):
      passageButton(w,{kind:'passage'},'Board now',{icon:'sail',css:'mainBtn'}))+btn('close','Stay here')+'</div></section>'+
    '<article class="entry"><div class="kicker">Beyond the pier</div><h3>'+esc(goal.title)+'</h3>'+
    '<p>'+sailingText(p,goal)+'</p></article>';
}
function quayPage(app){
  const {w,p}=app,i=dockAt(p);
  if(p.aboard)return crewPage(app);
  if(!i)return hint('Follow the path down to the pier.')+nav('map','Chart');
  const id=i.id,book=portLedger(w,p,id),run=book.run,cargo=book.cargo;
  const returnTrip=id==='roads'&&app.ferryPin;
  const order=(method,fields,label,opts)=>act({kind:'quaytrade',id,method,...fields},label,opts);
  const bill=cargo?{day:cargo.day,from:cargo.from}:null;
  return '<h3>'+esc(i.name)+'</h3>'+
    '<div class="line">'+act({kind:'sail',id},'Take the helm',{icon:'sail',css:returnTrip?'':'mainBtn'})+
    nav('map','Chart')+(id==='roads'?passageButton(w,{kind:'packet',id},'Free ferry to Long Quay',{icon:'anchor',css:returnTrip?'mainBtn':''}):'')+'</div>'+
    joinList(w,p)+hint('Hold forward to sail.'+(app.room?' Up to six can share a boat.':'')+
      (id==='roads'?'':' The ferry home leaves from South Roads.'))+
    heading('Freight office')+
    (cargo?row('Crate for '+ISLANDS[cargo.to].name,crateTerms(app,book),
      id===cargo.to?order('deliver',{...bill,price:book.payout},'Deliver',{css:'mainBtn'}):id===cargo.from?order('return',bill,'Return crate · no pay'):
      act({kind:'course',id:cargo.to},'Set course')):
      row('To '+ISLANDS[run.to].name,book.open?'Deliver '+quantity(run.key,run.count)+' for '+deliveryFee(app,book,run)+'. No deposit.':
        'Orders resume when the quay has stock and a buyer.',
        order('load',{day:w.day,to:run.to},'Load crate',{icon:'pack',disabled:!book.open})))+
    heading('Quayside stall')+(onDuty(w,coastClerk(id))?.supper?shiftLine(w,coastClerk(id)):'')+
    quayTable(app,book);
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
      choiceTerms(app,c)+'</span>',{disabled:!!c.disabled})+makeHere(w,p,c.cost)).join('')+'</div>'+
    (d.coat?'<section class="coatStop"><h3>The Borrowed Coat</h3>'+
      act({kind:'straits',id:site,choice:d.coat.id},'<span><b>'+esc(d.coat.label)+'</b><small>'+esc(d.coat.detail)+'</small></span>',{icon:'book'})+
      '</section>':'')+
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
// A signed purse is in escrow. An unsigned offer can lose its backing,
// but the traveller cannot inspect a distant stall's current balance.
function unfunded(w,p,q){
  return !q.held&&siteAt(p)===q.site&&w.market[q.site].coin<q.wage;
}
// A pack count can include goods just bought at the hiring stall. Quote
// availability with exactly the same exclusion as the delivery command.
function jobStock(app,q,conversation){
  const {w,p}=app;
  const own=p.bag[q.key],usable=deliveryStock(p,q.site,q.key);
  const short=deliveryNeed(p,q.site,q.key,q.units),excluded=usable<own||short>q.units;
  const detail=excluded?(usable===1?'1 counts. ':usable+' count. '):'';
  const make=makeHere(w,p,{[q.key]:q.units},q.site);
  // Keep the basic recipe visible before the traveller has enough to make it.
  const recipe=short&&!make&&recipeQuote(w,p,q.key);
  const link=recipe?.yield?.[q.key]?btn('recipeLink','<span>View recipe<br>'+esc(formatGoods(recipe.cost)+' → '+formatGoods(recipe.yield))+'</span>',
    {value:q.key,css:'nextContact'}):'';
  const find=short&&materials.includes(q.key)&&(guideOn(app)||q.held&&firstGather(w,p))?q.held?
    btn('pin','Find '+esc(GOODS[q.key].name.toLowerCase()),{value:'agreement',icon:'compass',css:'findMaterial'}):
    findLink(q.key,q.units,'journal',q.site):'';
  // Delivering fulfils this agreement. Even at a load’s destination the
  // buyer does not credit it as a sale of that load.
  const here=siteAt(p)===q.site,other={...p,pact:null};
  const warning=!short&&useWarning(other,{[q.key]:q.units});
  return '<p class="jobStock">In your pack · '+esc(quantity(q.key,own??0))+
    (conversation&&p.pact===q?' · '+esc(quantity('coin',p.bag.coin)):'')+
    ' <small>'+detail+(short?'You need '+short+(excluded?' more today.':' more.'):'Ready to deliver.')+
    (excluded?' Goods bought '+(here?'here':'at '+esc(PLACES[q.site].name))+' today don’t count.':'')+'</small>'+workPrices(app,q,short,conversation)+
    (warning?'<small class="short">'+esc(warning)+'</small>':'')+'</p>'+
    (make||link||find||(short&&materials.includes(q.key)?hint(fieldClue(q.key,w)):''));
}
// Journal replaces the job for two days. History keeps only the dated terms.
function lastAgreement(p,today){
  const q=p.lastPact;
  if(!q)return '';
  const {day,who,kind,key,units,amount}=q;
  const cancelled=kind==='closed'&&amount;
  if(today&&(!cancelled||day<today-1))return '';
  if(cancelled){
    const left=p.bag[key]??0;
    return row('Day '+day+' · '+who+' died',
      'You no longer owe '+quantity(key,units)+'. The '+amount+' crowns went back to the stall.'+
        (today?' In your pack now · '+quantity(key,left):''),
      today&&left&&canSpare(p,key,1)?btn('compare','Check prices',{value:key,title:'Check prices · '+goodName(key,1)}):'');
  }
  const note={kept:'You delivered '+quantity(key,units)+' and earned '+amount+' crowns',
    declined:'Higher price refused',late:'Delivery missed',withdrawn:'Notice given',unsigned:'Left unsigned',
    closed:'Unsigned offer closed',interrupted:'Buyer was resting at dawn · no trust lost'};
  return hint('Last agreement · Day '+day+' · '+who+' · '+note[kind]);
}
function workPage(app,npc,offer=npc&&openWork(app.w,app.p,npc),first=false){
  const {w,p}=app,q=p.pact;
  if(!q){
    if(!offer)return npc?'':lastAgreement(p,w.day);
    const {key,site}=offer;
    const canGive=p.bag[key]&&!p.helped.includes(npc)&&!w.residents[npc].grants.includes(p.id);
    const after=canGive&&deliveryTerms(key,w.market[site][key]+1);
    const change=after&&after.units!==offer.units?hint('A gift lowers the offer to '+quantity(key,after.units)+' for '+after.wage+' crowns.'):'';
    return '<section class="paidWork"><h3'+(first?' id="heading"':'')+'>Paid delivery · '+offer.wage+' crowns</h3>'+
      '<p>Bring '+esc(offer.name)+' '+esc(formatGoods({[key]:offer.units}))+' before dawn on day '+offer.due+'.</p>'+change+
      jobStock(app,offer,true)+
      act(reviewAction(offer,w.day),'Review job · '+offer.wage+' crowns',{icon:'book',css:'mainBtn'})+
      '</section>';
  }
  if(npc&&npc!==q.npc)return hint('You have work waiting with '+esc(q.name)+'. See the journal.');
  const present=nearby(w,p,q.npc);
  const wait=present&&(!q.held||q.due!==w.day+1)&&wakeAt(w,q.npc);
  const paused=unavailable(w,q.npc);
  const order=(action,label,opt={},extra={})=>act({kind:'contract',action,npc:q.npc,id:q.serial,...extra},label,opt);
  const seeking=q.held&&(guideOn(app)||firstGather(w,p))&&materials.includes(q.key)&&deliveryStock(p,q.site,q.key)<q.units;
  const place=seeking?'':present&&!npc?btn('talk','Visit '+esc(q.name),{value:q.npc,icon:'talk'}):
    btn('pin','Track delivery',{value:'agreement',icon:'compass'});
  const empty=unfunded(w,p,q);
  const collect=q.held?order('deliver','Hand over goods',{icon:'basket',disabled:deliveryStock(p,q.site,q.key)<q.units,css:'mainBtn'}):
    order('sign','Accept job · '+q.wage+' crowns',{icon:'coin',css:'mainBtn',disabled:empty},{price:q.wage})+
    order('raise','Ask for '+q.raise+' crowns',{icon:'coin',disabled:empty},{price:q.raise});
  const goods=esc(quantity(q.key,q.units)),pay=(q.held||q.wage)+' crowns';
  return '<article class="entry jobTerms"><div class="kicker">'+(q.held?'Agreed':'Unsigned offer')+
    ' · '+esc(PLACES[q.site].name)+'</div><h3'+(npc?' id="heading"':'')+'>'+
    (npc?'<span>You give '+goods+'.</span> <span>'+esc(q.name)+' pays '+pay+'.</span>':goods+' for '+pay)+'</h3>'+
    '<p>Deliver'+(npc?'':' to '+esc(q.name))+' before dawn on day '+q.due+'.</p>'+jobStock(app,q,!!npc)+
    (!paused&&w.postTraffic?.[q.npc]?.point?hint(q.name+' is away. Wait at '+PLACES[q.site].name+'.'):'')+
    hint(empty?'The stall can’t cover the pay right now. Try again before the deadline.':
      paused&&q.held?'No penalty if '+q.name+' is still resting at the deadline. Giving notice costs trust.':
      q.held?'Your pay is set aside. Giving notice costs less trust than missing the deadline.':
      'If '+q.name+' accepts your higher price, you commit. If they refuse, the offer ends.')+
    '<div class="line">'+(paused?hint(q.name+' is resting. Try again later.'):wait?hint(q.name+' is asleep. Try around '+clockAt(w,wait)+'.'):present?collect:place)+order('release',q.held?'Give notice':'Pass',{icon:'x'})+'</div></article>';
}
function belowValley(w,p,fights,party){
  const below=['mine','ruins'].map(site=>{
    const tale=HALLS[site],found=p.artifacts.includes(site),state=w.halls[site];
    const id=site==='mine'?'ferrin':'sedge',duty=onDuty(w,id);
    const lost=lostWorker(w,site);
    const work=shiftNote(w,id)||(site==='mine'?'Ferrin can send 1 iron to Cinder Mine after a shift.':'Sedge can send 1 rope to Bell Ferry after a shift.');
    return '<article class="entry '+(found&&(state.rescued||lost)?'settled':'')+'"><div class="kicker">'+esc(tale.name)+'</div>'+
      heading(tale.subtitle)+(fights?hint(site==='mine'?
        'Wolf den in the middle tunnel. Last hit earns 1 wool. Side tunnels bypass the den.':
        'A harder fight. Watch for the captain’s second swing at the guard post.'):'')+
      (lost&&!state.rescued?hint(tale.person+' died in the refuge.'):
      state.rescued&&unavailable(w,id)?hint(tale.person+' is resting after the rescue.'):
      state.rescued?'<p>“'+esc(tale.words)+'” — '+tale.person+'</p>'+
      hint(lost?tale.person+' died after the rescue.':duty?work:site==='mine'?'Ferrin sends iron to the mine market each dawn.':'Sedge supplies rope to the crossing at dawn.'):
      hint(hallAt(p.x)===site&&duty?.task==='fish'?tale.person+' is fishing the refuge drain for supper. You can still help.':
        (site==='mine'?'Six miners signed out. Seven lamps came up. ':'')+'The last person down saw '+tale.person+' near the refuge.'))+
      (hallAt(p.x)===site?nav('map','Floor plan'):w.trial||p.duel?hint('Finish the challenge before entering.'):
        btn('pin',esc(entranceRoute(site)),{value:'door-'+site,icon:'compass'}))+
      (found?hint(tale.token+' · '+tale.ending):hint((party?'Ring the bells together. ':'Ring the bells. ')+
        'Each reader gets 8 crowns and 2 river glass from the archive once.'))+'</article>';
  }).join('');
  return hint('Enter on foot. Choose Path outside on the floor plan to return.')+below;
}
function notebookPage(id,title,body){
  return '<section class="notebook readingPage" data-section="'+id+'"><h3>'+esc(title)+'</h3>'+body+'</section>';
}

const availableTrials=w=>Object.keys(TRIALS).filter(id=>id!=='raid'||!peaceful(w));

// Other quests can continue after this generation settles its three charters.
const chartersSettled=s=>CAMPAIGNS.every(c=>s.endings[c.id]);
const afterCharters='Choose a successor at the household chest. You keep playing until you sign.';
function charterSummary(s,settledCount){
  const titles=CAMPAIGNS.map(c=>ENDINGS[s.endings[c.id]].title).join(' · ');
  return '<section class="entry"><h3>Three charters settled</h3><p>'+esc(titles)+'</p>'+hint(afterCharters)+
    '<div class="line">'+btn('readSection','Outcomes · '+settledCount,{value:'settled',icon:'book'})+
    nav('family','Household')+'</div></section>';
}
function charterReply(p,t){
  return Object.hasOwn(ENDINGS,t.ending)&&chartersSettled(p.story)?hint('Three charters settled. '+afterCharters):'';
}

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
  return row('Generation '+generation,settled+' of '+CAMPAIGNS.length+' charters settled',
      next?btn('pin','Track '+esc(next.campaign||next.title),{value:missionPin(p,next),icon:'compass'}):nav('history','Review choices'))+
    row('Workshop patterns',patterns.join(' · '),teachers.length===1?
      btn('workshop','View teacher',{value:teachers[0].trade,icon:'craft'}):nav('workshops',teachers.length?'Find teachers':'View workshops'))+
    row('Valley research',(plans.length-pending.length)+' of '+plans.length+' inventions',plan?
      btn('researchLink','Plan '+esc(tree[plan].name),{value:plan,icon:'branch'}):nav('tech','Review plans'))+
    (sites.length?row('Wildlife',seen+' of '+sites.length+' sketches',
      trail?btn('pin','Find next trail',{value:trail.id,icon:'compass'}):''):'')+
    row('Challenges',(trials.length-missing.length)+' of '+trials.length+' flags',flags?hint('Still to win · '+flags):'');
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
    const wait=q.id==='opening'&&!here&&!q.record&&openingWait(w,p);
    const board=q.id==='plank'&&q.npc==='ivo'?hint('You have '+quantity('wood',p.bag.wood)+
      (p.bag.wood&&!canSpare(p,'wood',1)?' · Reserved':'')+' · Gift, no pay'):'';
    const wake=here&&wakeAt(w,q.npc);
    const call=wake&&urgentTopics(w,p,q.npc).includes(q.topic||q.id);
    const speak=!here?'':q.id==='coatReturn'?nav('market','Return at the stall'):unavailable(w,q.npc)?hint(esc(who)+' is resting. Try again later.'):wake&&!call?hint(esc(who)+' is asleep. Try around '+clockAt(w,wake)+'.'):
      btn('mission',q.record?'Read the record':q.npc==='home'?'Open chest':(call?'Call ':'Speak to ')+esc(who),{value:missionPin(p,q),icon:q.record?'book':'talk',css:'mainBtn'});
    return '<article class="entry '+(q.done?'settled':q===lead?'leadQuest':'')+'">'+
      (!q.done&&!q.record&&q.npc&&q.npc!=='home'&&who?miniature(q.npc):'')+'<div class="kicker">'+
      (q.done?icon('check',14)+' Settled':q===chosen?'Following':q.campaign&&q.campaign!==q.title?esc(q.campaign):'On the road')+'</div>'+
      '<h3>'+esc(q.title)+'</h3><p>'+esc(wait||q.text)+'</p>'+board+(q.needs?makeHere(w,p,q.needs):'')+(!q.done?'<div class="line'+(cart?' questTrip':'')+'">'+speak+target+cart+'</div>':'')+'</article>';
  }
  const answered=p.story.opening||sea;
  const fights=!peaceful(w);
  const ridge=answered||w.marks.falls||w.marks.summit;
  const deep=answered||fights&&!w.trial;
  const dungeon=fights?'Cinder Mine & Eastwatch':'Below the valley';
  const progress=answered&&(p.story.generation>1||CAMPAIGNS.some(c=>p.story.endings[c.id]));
  const complete=chartersSettled(p.story);
  // Rebuild each section from current entries. A quest can expire while
  // a player browses the journal in a party.
  const section=app.panel?.section;
  if(section==='deep'&&deep)return notebookPage('deep',dungeon,belowValley(w,p,fights,app.room));
  if(section==='ridge'&&ridge)return surveyPage(w,p);
  if(section==='sail'&&answered)return seaEntry(w,p);
  if(section==='prints'&&answered)return notebookPage('prints','Wildlife',fieldBook(w,p));
  if(section==='progress'&&progress)return notebookPage('progress','Household progress',householdProgress(w,p,active));
  const settled=entries.filter(q=>q.done);
  if(section==='settled'&&answered)return notebookPage('settled','Settled',settled.map(entry).join('')||hint('Nothing settled yet.'));
  // Keep someone within speaking distance ahead of a distant task.
  const sooner=active.find(q=>q.id==='plank'&&(!p.pact?.held||q.due<p.pact.due));
  const following=active.filter(q=>q!==lead&&q!==sooner);
  const nearbyEntries=following.filter(local);
  const distant=following.filter(q=>!local(q));
  // A pinned quest keeps the lead. Keep today’s promise on the first page.
  const main=[...nearbyEntries,...distant.filter(q=>!q.optional)];
  const due=main.findIndex(q=>q.id==='plank');
  if(due>1)main.unshift(...main.splice(due,1));
  const more=main.slice(2).concat(distant.filter(q=>q.optional));
  if(section==='elsewhere'&&answered)return notebookPage('elsewhere','More quests',more.map(entry).join('')||hint('See your current work in Quests.'));
  const inherited=CUSTOMS[w.custom];
  const family=app.solo&&p.story.coat?.end?
    (app.solo.temporary||app.solo.problem?
      '<p class="tip">New Game+ · Export before leaving. Import the file where saves work.</p>'+btn('export','Export file',{icon:'book'}):
      '<p class="tip">New Game+ · Save, then open Households.</p>'):
    inherited?'<p class="tip">'+inherited.name+' · '+inherited.detail+'</p>':'';
  const head=(complete?charterSummary(p.story,settled.length):'')+family+(trialGoal(w,p)?nav('trials','Challenge in progress'):'')+
    (sooner?entry(sooner):'')+workPage(app,null)+(sea?seaEntry(w,p):'')+(lead&&lead!==sooner?entry(lead):'');
  const openHall=!!w.halls[hallAt(p.x)];
  const showTrail=!!app.pin?.startsWith('sow');
  const visits=(deep&&!openHall?sectionLink('deep',dungeon,fights?'shield':'marker',fights?'Optional fights':'Refuges and bells'):'')+
    (ridge&&app.pin!=='survey'?sectionLink('ridge','Mountain survey','compass'):'');
  if(!answered)return head+(visits?'<nav class="readingList">'+visits+'</nav>':'')+
    (deep&&openHall?belowValley(w,p,fights,app.room):'')+(ridge&&app.pin==='survey'?surveyPage(w,p):'')+
    '<div class="line">'+nav('help','Field guide')+nav('outlook','Valley news')+'</div>';
  return head+(openHall?belowValley(w,p,fights,app.room):'')+
    (app.pin==='survey'?surveyPage(w,p):'')+(showTrail?fieldBook(w,p):'')+
    main.slice(0,2).map(entry).join('')+
    '<nav class="readingList" aria-label="More in Quests">'+
    (more.length?sectionLink('elsewhere','More quests · '+more.length,'book',more[0].title):'')+
    (progress?sectionLink('progress','Household progress','branch'):'')+
    (sea?'':sectionLink('sail','The Straits','sail',p.coasts.length+' of 5 islands'))+
    visits+(showTrail?'':sectionLink('prints','Wildlife','camera'))+
    (settled.length&&!complete?sectionLink('settled','Settled · '+settled.length,'check'):'')+'</nav>'+
    '<div class="line">'+nav('album','Field album')+nav('trials')+'</div>';
}
function familyPage(app){
  const {w,p,panel}=app,f=family(p.story);
  const visitor=f.people.find(q=>q.id===panel.fromTalk);
  const together=visitor&&f.table?.npc===visitor.id;
  // Pick once. On a room update keep the same person, even if they leave or die.
  const selected=f.people.find(q=>q.id===panel.resident)||visitor||
    f.people.find(q=>nearby(w,p,q.id))||f.people.find(q=>!gone(w,q.id))||f.people[0];
  panel.resident=selected.id;
  const active=Object.entries(benefits(p.story)).filter(([,n])=>n>0);
  const summary=active.map(([k,n])=>'+'+n+' '+k).join(' · ');
  const details=summary&&w.lived?active.map(([k,n])=>hint('+'+n+' '+k+' · '+rankEffect(k,n)+
    (k==='guard'&&!peaceful(w)?'. Take up to '+n+' less damage per hit.':
      k==='rest'&&w.difficulty!=='hearth'?'. Recover '+n+' more health per second while resting.':''))).join(''):'';
  const profile='<div class="household"><p class="lead">'+esc(f.name)+' <span>'+f.age+' years old'+
    (f.generation>1?' · Generation '+f.generation:'')+'</span></p>'+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):jump('camp','Chest by the west tent'))+
    hint([f.partner?(gone(w,p.story.partner)?'Late spouse · ':'Married to ')+f.partner:f.court&&!gone(w,p.story.court)?'Courting '+f.court:'',f.heir?'Nominated · '+f.heir:'',f.legacy,f.relic].filter(Boolean).join(' · ')||'Your neighbours choose their own work.')+
    (summary&&!details?hint(summary):'')+'</div>';
  const table=f.table&&!gone(w,f.table.npc)?row(f.table.title,f.table.text,nearby(w,p,f.table.npc)&&!unavailable(w,f.table.npc)?
    btn('table','Long table',{value:f.table.npc,icon:'talk'}):jump(f.table.site)):'';
  function visit(q){
    if(unavailable(w,q.id))return hint('Resting · try later');
    if(!nearby(w,p,q.id))return '';
    if(!wakeAt(w,q.id)&&conversation(w,p,q.id,context(w,p),'personal')?.topic==='personal')
      return btn('personal','Personal · '+esc(q.name),{value:q.id,css:'mainBtn'});
    return btn('talk','Visit '+esc(q.name),{value:q.id,css:'mainBtn'});
  }
  const roster='<div class="residents" role="group" aria-label="People">'+f.people.map(q=>{
    const lost=gone(w,q.id);
    const status=lost?'In memory':unavailable(w,q.id)?'Resting':wakeAt(w,q.id)?'Asleep':
      q.relation==='Neighbour'?q.role:
      q.relation==='Acquaintance'?'Met':q.relation;
    return btn('resident',(lost?icon('branch'):miniature(q.id))+esc(q.name)+'<small>'+esc(status)+'</small>',
      {value:q.id,css:'resident',title:q.name+' · '+status,active:q===selected});
  }).join('')+'</div>';
  function person(q){
    const memory=q.relation==='Late spouse'?'In memory · Late spouse':'In memory';
    return '<article id="residentProfile" aria-label="'+esc(q.name)+'" tabindex="-1">'+
      (gone(w,q.id)?'<h3>'+esc(q.name)+'</h3>'+hint(q.role+' · '+memory):
        btn('likeness',miniature(q.id),{title:'Portrait of '+q.name,value:q.id,css:'likeness',active:panel.person===q.id})+
        '<div><h3>'+esc(q.name)+'</h3><small>'+esc(q.role)+' · '+q.age+' · '+esc(q.relation)+'</small>'+
        '<p>'+esc(q.text)+'</p>'+hint(q.hint)+
        '<div class="line">'+visit(q)+jump(q.site)+'</div></div>')+'</article>';
  }
  const people='<div class="neighbours">'+roster+person(selected)+'</div>';
  return (together?table:'')+(visitor?people:'')+profile+(together?'':table)+(visitor?'':people)+
    (details?'<section class="household">'+heading('Household benefits')+details+'</section>':'')+
    (f.lineage.length?heading('Lineage')+f.lineage.map(g=>row('Generation '+g.generation,g.name+' ('+g.age+')'+(g.partner?(g.late?' and the late ':' and ')+g.partner+' ('+g.partnerAge+')':'')+' · succeeded by '+g.heir)).join(''):'');
}
function morningPost(app){
  const {w,p}=app,note=dawnLetter(w,p);
  if(!note)return '';
  const {day,npc,name,site,subject,body}=note;
  // Opening the letter clears just the Today shortcut for this play session.
  app.openedLetter={day,seat:p.id};
  const visit=nearby(w,p,npc)
    ? btn('personal','Talk to '+esc(name)+' · Personal',{icon:'talk',value:npc})
    : jump(site,'Find '+name+' at '+PLACES[site].name+' · Personal');
  return '<article class="remember letter"><h4><span>'+
    icon('letter',16)+' Day '+day+' · From '+esc(name)+'</span><b>'+esc(subject)+'</b></h4><p>'+
    esc(body)+'</p><div class="line">'+visit+'</div></article>';
}
// Inheritance advances the household alone, even in a solo valley.
function storyHead(w,p){
  const {legacy,name,handover,generation}=p.story;
  if(!legacy)return heading('Your story');
  const note=legacy.letter,waiting=note&&!note.answer&&!note.carry&&!handover;
  const action=!waiting?'':nearby(w,p,'home')?
    btn('talk','Household chest',{value:'home',icon:'home'}):jump('camp','Greywood Camp · West tent');
  const span=(generation-1)+(generation===2?' handover':' handovers')+' in '+family(p.story).years;
  return '<section><div class="newsHead"><h3>Your story</h3><small data-plain>'+esc(legacy.from+' → '+name)+'</small></div>'+
    hint(span+' years. The valley keeps its own calendar.'+(waiting?' A letter from '+note.from+' waits in the chest.':''))+
    action+'</section>';
}
function historyPage(app){
  const {w,p,panel}=app;
  if(panel.section==='valley')return worldHistory(w,p);
  const list=timeline(p.story);
  const entry=q=>'<article class="remember"><h4><span>'+
    (p.story.generation>1?'Generation '+q.generation+' · ':'')+'Day '+q.day+' · '+esc(q.speaker)+'</span>'+esc(q.title)+'</h4><p>'+esc(q.text)+'</p>'+
    (q.detail?hint(q.detail):'')+'</article>';
  if(panel.section==='story')return storyHead(w,p)+list.map(entry).join('')+lastAgreement(p);
  if(panel.section==='work'){
    const metrics={Harvests:p.stats.harvest,Trout:p.stats.fish,Crafts:p.stats.craft,Trades:p.stats.trade,Orders:p.stats.orders,
      [w.marshBell?.phase?'Builds & bell stages':'Builds finished']:p.stats.build,Help:p.stats.rescue,Wins:p.stats.wins,Falls:p.stats.falls};
    return heading('Your work')+'<div class="metrics">'+Object.entries(metrics).map(([k,v])=>
      '<div><strong>'+v+'</strong><small>'+esc(k)+'</small></div>').join('')+'</div>'+sharedWorks(w);
  }
  const first=list[0]?entry(list[0]):hint(gone(w,'mara')?'Read the cart ledger by the fire.':openingWait(w,p)||'Meet Mara at the fire to begin.');
  return morningPost(app)+'<section class="worldBook">'+valleyToday(w)+'</section>'+storyHead(w,p)+first+
    lastAgreement(p)+'<nav class="readingList" aria-label="Records">'+
    sectionLink('valley','Valley records','book','Works, harvests and road kitchens')+
    (list.length>1?sectionLink('story','All decisions · '+list.length,'clock'):'')+
    sectionLink('work','Your work','craft')+'</nav>';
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
function choiceTerms(app,c){
  const {p}=app;
  const costs=Object.entries(c.promise||c.cost||{}).filter(([,n])=>n>0);
  const received=Object.entries(c.reward||{}).filter(([k,n])=>goods.includes(k)&&n>0);
  // A reward may be the return of a deposit or pay for a service. Only
  // explicit trades get a price grade. Show the value of each item here.
  const price=costs.length?'<span class="tokens">'+(c.promise?'Due later · ':'')+costs.map(([k,n])=>{
    const own=p.bag[k]||0;
    const value=goods.includes(k)?exchangeText(app,k,{side:'give',units:n,here:true}):'';
    return '<span class="'+(own<n?'short':'')+'">'+(received.length&&!c.promise?'Give ':'')+n+' '+esc(goodName(k,n))+' · You have '+own+
      (value?' · '+esc(value):'')+'</span>';
  }).join('')+'</span>':'';
  const lock=c.disabled&&(!costs.some(([k,n])=>(p.bag[k]||0)<n)||!c.disabled.startsWith('Need '));
  const result=received.map(([k,n])=>{
    const value=exchangeText(app,k,{side:'receive',units:n,here:true});
    return '<small class="itemWorth">'+(costs.length?'Get ':'')+esc(quantity(k,n))+' · '+esc(value)+'</small>';
  }).join('');
  // A future pledge moves no goods today. A return of the same item
  // can leave a load intact, since the host reconciles after both legs.
  const used=Object.fromEntries(costs.map(([k,n])=>[k,Math.max(0,n-(c.reward?.[k]||0))]));
  const warning=!c.disabled&&!c.promise&&costs.length&&useWarning(p,used);
  return price+result+(lock||warning?'<em>'+esc(lock?c.disabled:warning)+'</em>':'');
}
function followUp(app,t){
  const {w,p,panel,pin}=app;
  const promise=w.ferryPromise&&t.topic==='assistance'&&['mara','ivo'].includes(panel.npc);
  if(!promise&&!t.campaign&&!['coat','home','notch','treaty','bowl','inquest','letter','assembly','trail'].includes(t.topic))return '';
  // This link continues the conversation. Leave the road pin alone until
  // the player actually chooses to track this story.
  const rows=missions(w,p,context(w,p));
  const q=t.topic==='opening'||t.ending?leadMission(p,rows,pin):
    rows.find(r=>!r.done&&(promise?r.id==='plank':(r.topic||r.id)===t.topic));
  const step=t.changedCrew&&q?hint(q.text):'';
  if(!q?.site||!PLACES[q.site]||q.npc===panel.npc&&t.topic===(q.topic||q.id)||
    pin&&!pin.startsWith('task-')||w.trial)return step;
  const who=q.npc==='home'?'Home':(speaker(w,q.npc)||cast(p.story).find(c=>c.id===q.npc))?.name;
  const label=q.record?'Track record':who?'Track '+who:'Track '+q.title;
  const action=panel.npc===q.npc?btn('mission',esc(q.title),{value:missionPin(p,q),icon:'book'}):
    btn('pin',esc(label+' · '+PLACES[q.site].name),{value:missionPin(p,q),icon:'compass'});
  return step+'<div class="nextContact">'+action+'</div>';
}
function sleepingVisit(app,name,wake){
  const {w,p}=app;
  const text=sleepingPage(app,name,wake,nav('journal','Journal'));
  if(!INNS[siteAt(p)])return text;
  const rest=restStatus(w,p);
  return text+innWait(w,p)+(rest?restNotice(w,p,rest):p.mounted?'':restPreview(w,p)+restButton(w,p));
}
const giftLabel=(app,key,label,ask)=>'<span>Give 1 '+esc(label)+(ask?' and ask about the plank':'')+'<small>Gift · no pay</small>'+
  '<small class="itemWorth">'+esc(giftText(app,key))+'</small></span>';
// The signed receipt has a day. Gifts have only a recipient. Remember a
// witnessed handoff for this seat while the game is open, never in the world.
const storyInputs={mara:'grain',nell:'herb'};
export function rememberHandoff(app,action){
  const {w,p,panel,handoffs}=app,id=action.npc,q=p.lastPact;
  if(!handoffs||!Object.hasOwn(storyInputs,id)||p.story.generation!==1)return;
  const need=storyInputs[id];
  if(w.residents[id].need!==need)return;
  const gift=action.kind==='help'&&action.method==='help'&&p.helped.includes(id);
  const paid=action.kind==='contract'&&action.action==='deliver'&&q?.kind==='kept'&&q.day===w.day&&q.key===need&&
    q.who===cast(p.story).find(c=>c.id===id).name;
  if(!(gift||paid)||!nearby(w,p,id))return;
  if(handoffs[id]?.day!==w.day||handoffs[id].seat!==p.id)
    handoffs[id]={day:w.day,seat:p.id,before:w.residents[id].contribution===0};
  if(panel?.npc===id)panel.waitForReturn=true;
}
const plankAction=(npc,{day,step},word)=>({kind:'help',npc,method:'plank',day,step,word});
function plankStory(npc,q){
  const option=(word,label,detail)=>({plank:plankAction(npc,q,word),label,detail});
  const choices=q.step==='offer'?[
    option('yes','I’ll ask him','Give Ivo 1 timber before dawn. No pay. Return today or tomorrow.'),
    option('no','I can’t today','No promise.')]:
    q.step==='report'?[option('tell','“Third plank. From the boat.”','Tell Mara what Ivo said.')]:
    q.step==='miss'?[option('sorry','“I didn’t find out.”','Tell Mara what happened.')]:[];
  return {title:q.step==='today'?'My mare':'The loose plank',text:q.text,choices};
}
function workStory({w,p,panel,handoffs},r){
  if(panel.waitForReturn||panel.shiftDay!==undefined&&panel.shiftDay!==w.day)return;
  const stall=currentRules(w)&&w.ensemble?.[panel.npc]?.stall;
  if(stall?.day===w.day-1){
    panel.shiftDay=w.day;
    const place=PLACES[stall.site].name;
    return panel.npc==='dena'?{title:'Lev’s flatbread',stall:stall.site,
      text:'I saw my brother Lev bring two flatbreads to the '+place+' stall yesterday. He burns the edges for me.'}:
      {title:'Dena’s rope',stall:stall.site,
      text:'Yesterday I watched my sister Dena leave three coils of rope at the '+place+' stall. I still tie mine the way she taught me.'};
  }
  if(!r||p.story.generation!==1||r.need!==w.residents[r.id].need)return;
  if(currentRules(w)&&(r.id==='mara'||r.id==='ivo')){
    panel.shiftDay=w.day;
    const q=w.postTraffic?.[r.id]?.plank;
    if(q?.day===w.day&&q.text)return plankStory(r.id,q);
    if(r.id==='ivo'||handoffs?.mara?.day!==w.day)return;
  }
  if(r.need!==storyInputs[r.id])return;
  const note=handoffs?.[r.id],q=p.lastPact;
  // A finished shift may predate a same-day handoff. After reload we can
  // establish the order only from yesterday’s signed delivery.
  const yesterday=q?.kind==='kept'&&q.day===w.day-1&&q.who===r.name&&q.key===r.need;
  const witnessed=note?.seat===p.id&&(note.day===w.day-1||note.day===w.day&&note.before);
  if(!yesterday&&!witnessed)return;
  // Both clocks credit two units on completion, plus one for any built bridge.
  const output=w.residents[r.id].contribution;
  if(output!==2&&output!==3){panel.waitForReturn=true;return;} // Wait for a fresh conversation.
  panel.shiftDay=w.day;
  const count=output===2?'two':'three';
  return r.id==='mara'?{title:'My mare',text:'I hauled '+count+' lengths of timber today. You brought the barley. Guess which of us my mare likes better.'}:
    {title:'The millstones',text:'I put '+count+' sacks of barley through the mill today. My hands still smell of the yarrow you brought.'};
}
function endWorkStory(panel){
  panel.mood=null;panel.waitForReturn=true;
  return '<h2 id="heading">Conversation ended</h2>'+btn('close','Leave',{icon:'go'});
}
function talkPage(app){
  if(app.panel.wagon)return driverTalk(app);
  if(app.panel.trade)return roadTalk(app);
  if(app.panel.island)return soundingPage(app);
  const {w,p,panel}=app,npc=panel.npc;
  // A party update must never replace an open story with live quest choices.
  if(panel.topic==='workday'&&(!nearby(w,p,npc)||unavailable(w,npc)||wakeAt(w,npc)))return endWorkStory(panel);
  if(gone(w,npc)){
    const who=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
    const top='<div class="dialogTop"><div class="kicker">Valley records</div>'+symbol('close','x','Close record')+'</div>';
    const exit=nav('journal','Quests')+btn('close','Leave',{icon:'go'});
    const t=panel.reply;
    if(t?.paper)return top+heading(t.title)+hint(t.message)+charterReply(p,t)+'<div class="line">'+exit+'</div>';
    const q=byRecord(w,p,npc)&&conversation(w,p,npc,context(w,p),panel.topic);
    if(!q)return top+heading((who?.name||'The resident')+' died')+exit;
    return top+'<h2 id="heading">'+esc(q.title)+'</h2>'+hint(who.name+' died. From the record at '+PLACES[who.site].name+'.')+
      '<p>'+esc(q.text).replace('\n\n','</p><p>')+'</p>'+
      (q.topics.length>1?'<nav class="topic">'+q.topics.map(a=>btn('topic',esc(a.label),{value:a.id,active:q.topic===a.id})).join('')+'</nav>':'')+
      '<div class="choices">'+q.choices.map(c=>act({kind:'choice',npc,choice:c.id},
        '<span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+choiceTerms(app,c)+'</span>',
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
  const base=conversation(w,p,npc,context(w,p),topic==='workday'?null:topic),r=npc!=='home'?response(w,p,npc):null;
  if(!base)return '<p>Return to the speaker to continue.</p>'+btn('close','Return');
  const story=!wake&&!panel.reply&&workStory(app,r);
  if(topic==='workday'&&!story)return endWorkStory(panel);
  const d=story&&topic==='workday'?{...story,topic,speaker:base.speaker,topics:base.topics,choices:story.choices??[]}:base;
  if(allowed&&!allowed.length)return sleepingVisit(app,d.speaker,wake);
  const office=speaker(w,npc)||cast(p.story).find(c=>c.id===npc);
  // Reviewing the papers opens the terms directly. Signing is a separate action.
  const t=panel.reply?.topic==='home'&&p.story.handover?null:panel.reply;
  panel.mood=expression(t?.topic||(topic==='assistance'&&r?'assistance':d.topic),t,p);
  const name=esc(d.speaker)+(office?' · '+esc(office.role):'');
  const heading=d.transfer&&!t?'<h2 id="heading">'+esc(p.story.heir.name+', age '+p.story.heir.age)+'</h2>':
    '<div class="kicker">'+name+'</div>';
  const head='<div class="dialogTop">'+heading+symbol('close','x','End conversation')+'</div>';
  if(t){
    const reward=t.reward&&formatGoods(t.reward);
    // A party can deplete the stall while the traveller is reading.
    const offered=t.giftUnits&&r?.agrees&&!r.retryAt&&r.units===t.giftUnits;
    const speech=t.giftUnits?[t.giftThanks,offered&&r.reason].filter(Boolean).join(' '):t.speech;
    if(offered&&!wake)panel.mood='welcome';
    const terms=t.topic==='table'&&p.story.table?.post===npc?tableTerms(p.story):'';
    const more=t.topic==='opening'?nav('help','Field guide'):
      terms||t.topic==='personal'||t.topic==='favour'?nav('family'):nav('journal','Journal');
    const review=offered&&topic==='assistance';
    const supper=t.topic==='treaty'&&d.topic==='treaty'&&d.choices.some(c=>c.key==='barley');
    const next=supper?'Choose food':t.topic==='coat'&&t.sleeve==='count'?'Choose the ending':t.topic==='home'?(p.story.legacy?.letter?.open?'Read letter':'Household book'):'Keep talking';
    // The result describes what happened. Only a separately attributed
    // reply belongs to the person on screen, even when a record quotes them.
    return head+'<h2 id="heading">'+esc(t.title||d.speaker)+'</h2>'+sleeve(panel,t.sleeve)+'<p>'+esc(t.message)+'</p>'+
      (speech&&!wake?'<p class="speech">'+esc(speech)+'</p>':'')+
      (offered&&!wake?'<div class="giftOffer"><span class="small">Gift offer · '+esc(quantity(r.product,r.units))+' · You have '+p.bag[r.product]+
        '<span class="itemWorth">'+esc(exchangeText(app,r.product,{side:'receive',units:r.units,here:true}))+'</span></span>'+
        (review?btn('reply','Review gift'):'')+'</div>':'')+
      (terms?hint(terms):'')+
      (reward||t.xp?hint([reward?'Received '+reward:'',t.xp?'+'+t.xp+' XP':''].filter(Boolean).join(' · ')):'')+
      charterReply(p,t)+followUp(app,t)+
      '<div class="line">'+(wake||review?'':btn('reply',next,{icon:t.topic==='home'?'book':'talk'}))+more+btn('close','Leave',{css:'mainBtn',icon:'go'})+'</div>';
  }
  const help=topic==='assistance'&&r;
  const offer=r&&openWork(w,p,npc);
  const job=p.pact?.npc===npc?p.pact:offer;
  const note=w.postTraffic?.[npc]?.plank;
  const ask=currentRules(w)&&npc==='ivo'&&note?.day===w.day&&note.step==='give';
  const label=ask?'Work · Loose plank':job?'Work · '+(job.held||job.wage)+' crowns':'Work';
  const topics=[...d.topics,...r?[{id:'assistance',label}]:[],
    ...story?[{id:'workday',label:story.title}]:[]].filter(q=>!allowed||allowed.includes(q.id));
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
    const forge=npc==='tam'&&p.smithOffer!==undefined?
      '<p class="speech">I’ll hold the hammer steady. You drive the wedge in.</p>'+
      btn('recipeLink',knows(w,'smith')?'See sledgehammer recipe':'See recipe · Needs Bloomery',{value:'hammer',icon:'craft'}):'';
    if(p.pact?.npc===npc)return head+tabs+forge+workPage(app,npc);
    const call=appeal(w,p,npc);
    const give=ask?plankAction(npc,note,'ask'):{kind:'help',npc,method:'help'};
    if(call){
      const key=call.key,label=call.need.toLowerCase();
      return head+tabs+'<h2 id="heading">A word on the road</h2><p class="speech">'+esc(call.line)+
        ' Have you any '+esc(label)+' to spare?</p>'+
        '<p class="small">'+esc(call.stock+' at the stall · '+p.bag[key]+' in your pack')+
        (app.room?' · <time data-appeal-left>'+call.seconds+'s left</time>':'')+'</p>'+
        '<div class="line">'+act({...give,visit:call.at},giftLabel(app,key,label,ask),{css:'mainBtn',icon:'health',disabled:!p.bag[key]})+
        act({kind:'help',npc,method:'pass',visit:call.at},'I can’t today')+'</div>'+
        makeHere(w,p,{[key]:1})+workPage(app,npc,offer);
    }
    const need=GOODS[r.need].name.toLowerCase(),given=p.helped.includes(npc),take=r.agrees&&!r.retryAt;
    const request=take?'Take '+formatGoods({[r.product]:r.units}):'Ask for '+GOODS[r.product].name.toLowerCase();
    const worth=exchangeText(app,r.product,{side:'receive',units:take?r.units:1,here:true});
    const warning=given?'You gave '+r.name+' 1 '+need+' today.':r.asked&&!take?'Asking again can cost trust.':'';
    // Honour an outstanding favour or story request before introducing new work.
    const first=offer&&!ask&&!forge&&!take&&!given&&!r.asked;
    const inPack='In your pack · '+quantity(r.need,p.bag[r.need])+' · '+quantity(r.product,p.bag[r.product]);
    const terms=take?(ask?'You won’t learn which plank.':'Gift · no debt'):'Gift request';
    const actions=r.met?'':'<div class="line giftActions">'+
      act(give,giftLabel(app,r.need,need,ask),{disabled:given||!p.bag[r.need]})+
      act({kind:'help',npc,method:'ask',units:take?r.units:undefined},'<span>'+esc(request)+'<small>'+terms+'</small><small class="itemWorth">'+esc(worth)+'</small></span>',{disabled:!r.available||r.retryAt,css:take&&!ask?'mainBtn':''})+
      '</div>'+hint([warning,inPack].filter(Boolean).join(' '));
    const gift=!given&&actions&&!offer?makeHere(w,p,{[r.need]:1}):'';
    const paid=workPage(app,npc,offer,first);
    const gifts='<div class="giftTitle"><h2'+(first?'':' id="heading"')+'>Gifts</h2>'+hint(r.task+' · '+r.strain+' · '+r.concern)+'</div>'+
      '<p class="speech">'+esc(r.reason+(r.word?' '+r.word:''))+'</p>'+actions+gift;
    return head+tabs+forge+(first?paid+gifts:gifts+paid);
  }
  const sceneHeading=namedBy||d.transfer?'':'<h2 id="heading">'+esc(title)+'</h2>';
  const words=d.transfer?'<div class="transferTerms">'+d.transfer.map(([label,text])=>
    '<p>'+(label?'<b>'+esc(label)+'</b> ':'')+esc(text)+'</p>').join('')+'</div>':
    (wake||npc==='home'||d.topic==='coat'||d.topic==='assembly'?'<p>':'<p class="speech">')+esc(d.text)+'</p>';
  const deposit=d.returnSite?siteAt(p)===d.returnSite?nav('market','See returns at this stall'):
    btn('pin','Find '+esc(PLACES[d.returnSite].name),{value:missionPin(p,{id:'coatReturn'}),icon:'marker'}):'';
  let shift=shiftLine(w,npc);
  if(d.stall){
    const key=npc==='dena'?'bread':'rope';
    shift=siteAt(p)===d.stall?
      btn('compare','Check '+GOODS[key].name.toLowerCase()+' prices',{value:key,icon:'basket'}):
      w.trial?'':btn('pin','Mark '+esc(PLACES[d.stall].name),{value:'road-'+d.stall,icon:'compass'});
  }
  return head+tabs+sceneHeading+words+shift+deposit+
    (d.delivery?.canCraft?makeHere(w,p,d.delivery.goods):'')+
    '<div class="choices">'+choices.map((c,i)=>act(c.plank??{kind:'choice',npc,choice:c.id},
      '<span class="ordinal">'+(i+1)+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(c.detail)+'</small>'+
        (d.delivery?Object.entries(c.cost||{}).filter(([k,n])=>goods.includes(k)&&n>0).map(([k,n])=>
          '<small>'+esc(quantity(k,n))+' · '+esc(exchangeText(app,k,{side:'give',units:n,here:true}))+'</small>').join(''):choiceTerms(app,c))+'</span>',
      {disabled:!!c.disabled,css:d.topic==='home'&&c.key==='sign'?'signTransfer':''})+(d.delivery?'':makeHere(w,p,c.cost))).join('')+
      (d.shelfLink?btn('topic',esc(d.shelfLink),{value:'shelf',icon:'book'}):'')+'</div>'+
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
const gearGroups={all:'All',hand:'Hand',body:'Coat',back:'Cloak'};
const kitIcon=s=>icon(s.kind==='bow'?'bow':s.kind==='hammer'?'hammer':
  s.slot==='hand'?(s.kind==='sword'||s.kind==='dagger'?'sword':'craft'):'shield',24);

function toolFilters(filters,category,label,capacity=''){
  return '<div class="stockFilters toolFilters" role="group" aria-label="'+label+'">'+Object.entries(filters).map(([id,name])=>
    btn('goods',name,{active:category===id,value:id})).join('')+capacity+'</div>';
}
function toolRow(id,name,image,summary,state,selected){
  return btn('item',image+'<span><b>'+name+'</b><small>'+esc(summary)+
    (state?' · <span class="toolState'+(state==='Ready'||state==='Equipped'?' positive':'')+'">'+esc(state)+'</span>':'')+'</small></span>'+icon('next',14),
    {value:id,css:'toolRow',active:id===selected});
}
function toolPage(filters,index,detail,kind,selected){
  return '<div class="toolPage'+(detail?' hasDetail':'')+'" data-tool-item="'+esc(selected||'')+'">'+filters+
    '<div class="toolIndex '+kind+'Index" data-pane="tool-index" role="region" tabindex="0" aria-label="'+(kind==='kit'?'Equipment':'Recipes')+'">'+index+'</div>'+
    (detail?'<div class="toolDetail" role="region" tabindex="-1" aria-label="'+(kind==='kit'?'Selected equipment':'Selected recipe')+'">'+
      btn('item',kind==='kit'?'Equipment':'Recipes',{value:'',css:'toolBack',icon:'back'})+detail+'</div>':'')+'</div>';
}
// Each amount is a quote for one action against the present pack. A shortage
// can retain the existing gathering action without changing the recipe.
function materialCost(app,cost,project){
  const {p}=app;
  return '<table class="materialCost"><thead><tr><th scope="col">Materials</th><th scope="col">Have</th><th scope="col">Need</th></tr></thead><tbody>'+
    Object.entries(cost).map(([key,amount])=>{
      const held=p.bag[key]||0,short=held<amount;
      const label=itemIcon(key)+esc(goodName(key,amount));
      const find=project&&short&&materials.includes(key)&&guideOn(app);
      return '<tr'+(short?' class="short"':'')+'><th scope="row">'+(find?
        findLink(key,amount,'craft',project,'<span data-plain>'+label+' · Find</span>'):'<span data-plain>'+label+'</span>')+
        '</th><td>'+held+'</td><td>'+amount+'</td></tr>';
    }).join('')+'</tbody></table>';
}
function gearDetail(app,item){
  const {w,p}=app,s=itemSpec(item),slot=s.slot,worn=p.worn[slot]===item.id;
  const cost=repairCost(w,p,siteAt(p),item);
  const socket=orbFor(p,item),orb=item.orb&&ORBS[item.orb.key];
  const trade=TRADE_SITES.includes(siteAt(p)),stitch=worn&&slot==='body'?mends(w,p):[];
  const needle=stitch.map(q=>act(q.action,'<span><b>'+esc(q.label)+'</b><small>'+esc(q.detail)+
    (q.disabled?' · '+esc(q.disabled):'')+'</small></span>',{css:'mend',disabled:!!q.disabled})).join('');
  const other=equipped(p,slot),use=toolUse(s,w);
  const compare=worn||!other?'':'<div class="kitCompare"><small>Wearing</small><b>'+esc(other.name)+'</b>'+hint(gearLabel(other))+'</div>';
  const repair=cost?materialCost(app,cost)+act({kind:'repair',id:item.id,site:siteAt(p),price:cost.coin},'Repair · '+formatGoods(cost),{disabled:!funds(p.bag,cost)}):
    item.wear>=100?'':(atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):nav('market','Nearest markets'))+
    (!trade&&!needle?hint('Repair at a valley market.'+(atSea(p.x)?' Free ferry from South Roads.':'')):'');
  const history=sales(item);
  const fit=socket?'<section class="toolSection"><h3>'+esc(ORBS[socket].name)+'</h3>'+hint(ORBS[socket].text)+
    hint('Permanent fitting · Greywood or Cinder Mine')+materialCost(app,socketCost)+
    btn('fit','Fit '+esc(ORBS[socket].name),{value:item.id,disabled:!funds(p.bag,socketCost)||!['camp','mine'].includes(siteAt(p))})+'</section>':'';
  const otherActions=(!worn&&!orb?btn('salvage','Dismantle · +1 stone',{value:item.id,css:'faint'}):'')+
    (!worn&&app.room&&trade?nav('offers','Exchange'):'');
  return '<article class="kitPiece"><header class="toolTitle">'+kitIcon(s)+
    '<div><small>'+gearGroups[slot]+(worn?' · Equipped':'')+'</small><h3 data-tool-heading tabindex="-1">'+esc(item.name)+(item.grade?' '+gradeLabels[item.grade]:'')+'</h3></div></header>'+
    '<div class="kitStats">'+hint(gearLabel(item))+(item.wear&&use?hint(use):'')+'</div>'+compare+
    act({kind:'equip',id:item.id},worn?'Unequip':!item.wear?'Broken':'Equip',{disabled:!worn&&!item.wear,css:worn?'kitEquip':'kitEquip mainBtn'})+
    (repair||needle?'<section class="toolSection"><h3>Repair</h3>'+repair+needle+'</section>':'')+fit+
    (orb?'<section class="toolSection"><h3>'+esc(orb.name)+'</h3>'+hint('Fitted on day '+item.orb.day+' · '+orb.text)+'</section>':'')+
    (otherActions?'<div class="line">'+otherActions+'</div>':'')+
    '<section class="toolSection"><h3>History</h3>'+hint(originOf(item)+' · '+item.id)+history.map(hint).join('')+'</section></article>';
}
function gearPage(app){
  const {w,p,panel}=app;
  const listed=packSize(w,p)>p.gear.length,category=panel.category||'all';
  const pieces=p.gear.filter(q=>category==='all'||itemSpec(q).slot===category);
  const slots=Object.keys(gearGroups).filter(slot=>slot!=='all'&&(category==='all'||slot===category));
  const showOrbs=Object.keys(ORBS).some(k=>p.artifacts.includes(k)||p.fittings[k]);
  const selected=pieces.find(item=>item.id===panel.item);
  const orbPage=showOrbs&&panel.item==='orbs';
  const detail=selected?gearDetail(app,selected):orbPage?'<article class="kitPiece"><h3 data-tool-heading tabindex="-1">Expedition orbs</h3>'+
    Object.entries(ORBS).map(([k,o])=>row(o.name,p.fittings[k]?'Set in '+p.fittings[k]:
      (p.artifacts.includes(k)?'Ready to fit on a '+o.part:'Found at '+o.source)+' · '+o.text)).join('')+'</article>':'';
  const capacity='<span class="toolCapacity">'+packSize(w,p)+' / 24 pieces'+(listed?' · 1 listed':'')+'</span>';
  const index=slots.map(slot=>{
    const group=pieces.filter(q=>itemSpec(q).slot===slot);
    const rows=group.map(item=>{
      const spec=itemSpec(item),worn=p.worn[slot]===item.id;
      return toolRow(item.id,'<span data-plain>'+esc(item.name)+(item.grade?' '+gradeLabels[item.grade]:'')+'</span>',kitIcon(spec),
        item.wear+'% condition',worn?(item.wear?'Equipped':'Equipped · Broken'):item.wear?'':'Broken',panel.item);
    }).join('');
    return '<section class="kitGroup"><h3>'+gearGroups[slot]+(!p.worn[slot]?' · Empty':'')+'</h3>'+
      (rows||nav('craft'))+'</section>';
  }).join('')+(showOrbs?toolRow('orbs','Expedition orbs',icon('star',24),'Fittings','',panel.item):'');
  if(!detail)panel.item=null;
  return toolPage(toolFilters(gearGroups,category,'Equipment',capacity),index,detail,'kit',panel.item);
}
const gradeLabels=['','I','II','III','IV'];
function recipeEffect(w,p,id,r){
  if(!r.slot)return 'Makes '+formatGoods(r.yield);
  const grades=possibleGrades(p,id);
  const result=r.slot==='hand'?grades.map(g=>weaponDamage(r,g)).join(' or ')+' damage · '+r.speed+' s · '+r.reach+' m':
    r.slot==='body'?grades.map(g=>bodyArmour(r,g)).join(' or ')+' armour · '+r.warmth+' warmth':
    grades.map(g=>'Grade '+gradeLabels[g]).join(' or ')+' · '+r.warmth+' warmth';
  const use=toolUse(r,w);
  return (use?use+' ':'')+result+(p.practice[id]?' · Familiarity '+p.practice[id]:'');
}
function recipeCard(app,name,desc,cost,lock,tools,project,lesson='',page='craft'){
  const {w,p}=app;
  return '<article class="entry"'+(project?' data-project="'+esc(project)+'"':'')+'><b>'+esc(name)+'</b>'+(desc?hint(desc):'')+
    '<div class="line apart">'+tokens(p.bag,cost,guideOn(app)&&page,page==='craft'?project:'')+tools+'</div>'+(lock?'<small>'+esc(lock)+'</small>':makeHere(w,p,cost))+lesson+'</article>';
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
      const account=close&&!paused&&!sleeping&&cargoLine(c),use=toolUse(item,w);
      return '<article class="entry"><div class="kicker">'+esc(status)+'</div><h3>'+esc(title)+'</h3>'+
        (account?hint(who.name+' · “'+account+'”'):'')+
        '<b>'+esc(item.name)+'</b> · To craft'+tokens(p.bag,recipeQuote(w,p,g.pattern).cost)+(use?hint(use):'')+hint(description)+
        '<div class="line">'+(close?talk:point)+(known?patternLink(g):'')+
        (lesson?act({kind:'road',action:'leave',id:c.trade,day:w.day,...atSea(p.x)?{fromSea:true}:{}},'Part company'):'')+
        btn('workshop','Collapse',{value:''})+'</div></article>';
    }).join('');
}
function craftPage(app){
  const {w,p,panel}=app;
  const place=nearStation(w.seed,p,'craft')?'camp':siteAt(p);
  const plans=Object.keys(RECIPES).filter(id=>hasRecipe(w,id)).map(id=>{
    const r=recipeQuote(w,p,id);
    const forge=needsForge(w,r,place);
    const lesson=r.master&&!p.patterns?.[r.master];
    const closed=lesson&&gone(w,tradePin(r.master));
    return {id,r,forge,lesson,closed,ready:!r.lock&&!forge&&funds(p.bag,r.cost)};
  });
  const group=r=>r.master?'master':r.slot?'kit':'supply';
  const focus=plans.find(q=>q.id===panel.item);
  let category=panel.category||(focus?group(focus.r):'ready');
  // A recipe remains selected when work spends its last affordable batch or
  // when a live party update changes its availability.
  if(category==='ready'&&focus&&!focus.ready)category=group(focus.r);
  panel.category=category;
  const filters={ready:'Ready',supply:'Supplies',kit:'Gear',master:'Patterns'};
  const list=plans.filter(({r,ready})=>category==='ready'?ready:group(r)===category);
  const selected=list.find(q=>q.id===panel.item);
  const held=(id,r)=>r.slot?p.gear.filter(piece=>piece.type===id).length:p.bag[Object.keys(r.yield)[0]];
  const summary=({id,r})=>r.slot?held(id,r)+' in pack':'Makes '+formatGoods(r.yield)+' · '+held(id,r)+' in pack';
  const index=list.map(q=>{
    const {id,r,closed,ready,forge}=q;
    const state=closed?'Workshop closed':r.lock||(forge?'Needs forge':ready?'Ready':'Missing supplies');
    const key=Object.keys(r.yield)[0];
    const product=r.slot?kitIcon(r):itemIcon(key);
    // The product is already pictured. The distilling recipe names a
    // different ingredient, so keep its separate yarrow symbol.
    const name=id==='tonic'?esc(r.name):'<span data-plain>'+esc(r.name)+'</span>';
    const text=r.slot||id==='tonic'?summary(q):r.yield[key]+' per batch · '+held(id,r)+' in pack';
    return toolRow(id,name,product,text,category==='ready'?'':state,panel.item);
  }).join('')||row('Missing supplies','Choose a recipe to see what you need.',btn('goods','See supplies',{value:'supply'}));
  let detail='';
  if(selected){
    const {id,r,forge,ready,closed,lesson}=selected;
    if(closed)detail=closedWorkshop(w,p,r.master);
    else{
      const reason=r.lock||(forge?'Requires a forge at Cinder Mine or a camp smithy.':'');
      const tools=lesson?btn('workshop','Find teacher',{value:r.master,icon:'compass'}):
        r.lock&&r.tech&&!knows(w,r.tech)?btn('researchLink','Inventions',{value:r.tech,icon:'branch'}):
        !r.lock&&forge?jump('mine','Find forge'):act({kind:'craft',id},r.slot?'Make & equip':'Make',{disabled:!ready,icon:'craft',css:ready?'mainBtn':''});
      const warning=ready?useWarning(p,r.cost):'';
      const description=(r.slot?recipeEffect(w,p,id,r)+' · ':'')+summary(selected)+benchLabel(w).replace(' · ',' · Craft ');
      const smith=id==='hammer'&&!reason&&p.smithOffer!==undefined&&cast(p.story).find(q=>q.id==='tam');
      const terms='Same materials, spent now. If the lesson ends early, you keep the hammer. Finish together for better odds of fine gear later. One Craft lesson per traveller.';
      const label=smith&&'Make & equip with '+smith.name;
      const guided=smith?hint(terms)+act({kind:'craft',id,smithAt:p.smithOffer},esc(label),
        {disabled:!ready,icon:'craft',title:label+' · '+terms}):'';
      const backToJob=panel.fromTalk&&nearby(w,p,panel.fromTalk)?
        btn('jobReturn','Back to Work',{value:panel.fromTalk,icon:'back'}):'';
      detail='<article class="entry" data-project="'+id+'" tabindex="-1"><h3 data-tool-heading tabindex="-1">'+esc(r.name)+'</h3>'+
        '<div class="recipeTerms">'+hint(description)+(reason?hint(reason):'')+(warning?hint(warning):'')+'</div>'+materialCost(app,r.cost,id)+
        '<div class="line recipeActions">'+tools+backToJob+'</div>'+
        (reason?'':makeHere(w,p,r.cost))+(guided?'<section class="toolSection">'+guided+'</section>':'')+'</article>';
    }
    detail='<div class="recipeGrid">'+detail+'</div>';
  }
  if(!selected)panel.item=null;
  return toolPage(toolFilters(filters,category,'Recipes'),index+
    (category==='master'?nav('workshops','Travelling teachers'):''),detail,'recipe',panel.item);
}
function skillsPage(app){
  if(app.panel.section==='practice')return practiceBook(app.p,app.room);
  if(app.settings.get('learning')==='tree')return tree(app);
  const {p}=app,n=available(p),talents=talentIndex(p);
  return switchView(app,'Personal skills')+practiceLink(p)+'<p class="lead">'+skillSummary(p)+'</p>'+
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
      return recipeCard(app,s.name,s.text,s.cost,lock,learnButton(id,false,!!lock||!funds(p.bag,s.cost),atSea(p.x))+recipeLinks(id),id,'','tech');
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
  const loss=dawnLoss(w,p);
  const feeling=feelingLine(p);
  const time=sleep===undefined?'':sleep?'Up to '+duration(sleep)+' of sleep':'Less than 30 min to sleep';
  const note=(w.lived===1&&food[1]<15?' Shelter broth lasts until dawn.':'')+
    (p.practiceWaiting?' Rest now and you’ll skip the remaining practice.':'');
  return '<p class="small restReading">'+(feeling?esc(feeling)+' ':'')+
    '<span>At dawn 08:00 · Food '+food.join(' → ')+' · Health '+health.join(' → ')+'</span> '+
    'Warmth and stamina 100 · Dry clothes'+(time?'<span>'+time+'</span>':'')+note+
    (loss?' <span><strong>'+esc(loss)+'</strong></span>':'')+'</p>';
}
function restBlock(w,p){
  if(p.mounted)return 'Dismount to rest.';
  if(w.trial)return 'Finish the challenge before resting.';
  if(!sheltered(w,p))return '';
  if(recoverySeconds(w,p))return 'Return to play for '+recoverySeconds(w,p)+'s before resting.';
  if(danger(w,p))return 'Get clear of danger to rest.';
  return '';
}
function restButton(w,p,label='Rest until dawn'){
  if(!sheltered(w,p)){
    const hall=hallAt(p.x);
    if(hall==='inn')return btn('roomMark','Find bed',{value:'rest',icon:'bed'});
    if(hall)return btn('roomMark','Path outside',{value:'exit',icon:'leave'});
    return atSea(p.x)?nav('map','Find a station'):jump('camp','Show camp on map');
  }
  return act({kind:'rest'},label,{icon:'bed',disabled:p.health<=0||!!restBlock(w,p)});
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
  const note=restBlock(w,p)||(!sheltered(w,p)?where:
    p.ready?.until>w.tick?'Resting cancels your challenge request.':restVotes(w,r));
  const agree=!r.mine||r.ids.length===r.total?restButton(w,p,r.mine?'Rest until dawn':'Agree to rest'):'';
  const withdraw=r.mine?act({kind:'rest',cancel:true},'Withdraw',{icon:'x'}):'';
  const votes=players(w).map(q=>(q===p?'You':q.title)+(r.ids.includes(q.id)?' · Yes':' · Waiting'));
  return restPreview(w,p)+row('Rest · '+r.ids.length+'/'+r.total+' · '+r.seconds+'s',note,agree+withdraw)+
    '<div class="townVotes">'+votes.map(v=>'<small>'+esc(v)+'</small>').join('')+'</div>';
}
function granary(app){
  const {w,p}=app;
  const amount=granaryShare(w,p),offer=shareOffer(w,amount);
  const spare=surplus(w),left=surplus(w,amount),sent=w.kitchens?.fromGranary,used=p.collected===w.day;
  const note=amount&&spare&&w.kitchens&&learningRules(w)?
    'At dawn, kitchens can take up to '+spare+' barley if you leave your share, '+(left?'up to '+left:'none')+' if you collect.':
    'One share per traveller per day.'+(sent?' '+sent+' barley sent to the road kitchens so far.':'');
  const label=amount?'Collect '+amount+' barley':used?(learningRules(w)?'Share used today':'Collected today'):'Empty until dawn';
  const claim=amount?'Today’s share · '+amount+' barley · '+exchangeText(app,'grain',{side:'receive',units:amount,here:true})+'. ':'';
  return row('Granary · '+w.stores.grain+' barley in store',claim+note,
    act({kind:'claim',day:w.day,amount},label,{disabled:!amount})+
    (offer?act(offer,'Give '+amount+' barley to road kitchens'):''));
}
function campPage(app){
  const {p,w}=app,here=siteAt(p),field=farmState(w),rest=restStatus(w,p);
  const plot=here==='camp'&&field&&fieldReading(p,w),watch=plot&&cropWatch(w,p);
  const place=meetingAt(p)?.name||activeSite(w,p)||'On the road';
  const caution=restBlock(w,p)||(p.ready?.until>w.tick?'Resting cancels your challenge request.':'');
  const preview=rest?restNotice(w,p,rest):restPreview(w,p)+(caution?hint(caution):'');
  const tools='<div class="townTools">'+(rest?'':restButton(w,p))+
    (TRADE_SITES.includes(here)?nav('market'):'')+
    (nearby(w,p,'home')?btn('talk','Household chest',{value:'home',icon:'home'}):'')+'</div>';
  const service=(INNS[here]?innWait(w,p):'')+(!rest&&sheltered(w,p)&&app.room?
    hint('Everyone online must agree to rest.'):'');
  const farm=
    (plot?row('Barley field · '+plot.place,plot.here?'':'You can work the field from anywhere in camp.',
      (plot.here?'':btn('faceNearby','Find field',{value:plot.id,icon:'compass'}))+
      act({kind:'farm',id:field.action},field.label,
        {disabled:!field.action||field.action==='sow'&&!p.bag.grain,icon:field.label.includes('barley')?'':'grain'})):'')+
    (watch?hint(watch.text)+
      (watch.clap?act({kind:'wild',id:'sow0',action:'turn'},'Clap the sow away',{icon:'grain'}):'')+
      (w.crop.rooted?'':act({kind:'wild',id:'sow0',action:'hang'},'Hang wind bells · '+formatGoods(bellCost(w,p)),{icon:'grain',disabled:!funds(p.bag,bellCost(w,p))})+makeHere(w,p,bellCost(w,p))):'' )+
    (here==='camp'&&w.crop?.warded?hint('The barley is protected until harvest.'):'');
  const share=here==='camp'&&w.built.granary?granary(app):'';
  const more=
    (p.wetness>.38?hint('Your clothes are wet. A fire dries them quickly. A woven cloak sheds rain.'):'')+
    (knows(w,'waterwheel')?row('Mill pond',w.race.pond+' m³ · '+w.race.queued+' sacks waiting',nav('mill')):'')+
    forecast(w);
  return settlement(app,{place,rest:preview+tools,service,farm,share,more});
}
function sprintCue({touch,settings}){
  if(touch)return 'Push the stick to the top edge.';
  return settings?.ids?.includes('keyboardRun')&&settings.get('keyboardRun')==='toggle'?
    'Tap Shift to select Run, then hold W.':'Hold Shift + W to sprint.';
}
function relayBrief(app,party,last,record){
  const {p,w}=app;
  if(!last||record?.pennant)return 'Mount before the horn.'+(party?' A companion can ride ahead.':' '+sprintCue(app));
  // Hint at terrain only after reaching it. A mount upgrade is optional.
  const lit=p.lastTrial.finish.count;
  if(lit<3)return 'Mount before the horn. '+sprintCue(app);
  if(lit<6)return 'Ride downhill from Greyspine straight to King’s Ford.';
  const crossing=w.built.bridge?'Take the bridge':w.built.boat?'Use the boat':'Swim';
  return 'Ride downhill from Greyspine. '+crossing+' at Bell Ferry on the way home.';
}
function relayAdvice(app,leg){
  const {w,p,touch}=app;
  if(leg.ready)return '';
  if(leg.detour&&leg.detour!==leg.site)return 'Your marker points to '+PLACES[leg.detour].name+
    '. Choose Set route for '+PLACES[leg.site].name+'.';
  const run=sprintCue(app);
  if(leg.mode==='direct')return 'Direct points at the beacon. Steer around obstacles. '+run;
  const turn=leg.mode==='road'?(touch?'Tap Face':'Press R')+' for each leg. ':'Set route follows roads. ';
  const tip=leg.site==='falls'&&siteAt(p)==='summit'?' Steer straight downhill for a shorter ride to King’s Ford.':
    leg.site==='camp'&&!w.built.bridge&&!w.built.boat?' King’s Ford avoids the swim at Bell Ferry.':'';
  return turn+run+tip;
}
const catchTorch='Stand between the thrower and the cart. Face the thrower and hold Guard with a shield.';
function trialsPage(app){
  const {w,p}=app,g=trialGoal(w,p),block=trialBlock(w,p);
  if(g){
    const q=TRIALS[g.id],leg=trialLeg(app),record=p.records[g.id];
    const action=leg?leg.label:g.action?g.label:'Defeat every attacker';
    const progress=leg?.text||g.text;
    const advice=g.id==='relay'?relayAdvice(app,leg):g.id==='raid'?catchTorch+' Repair by the campfire with one timber.':q.summary;
    const mark=q.mark?'Finish in '+q.mark+' seconds':'Keep the cart undamaged';
    const flag=g.id==='raid'&&w.trial.scarred?'No red flag this run. You can still win by clearing all three waves.':
      mark+' for the '+q.colour.toLowerCase()+' flag.';
    const back=leg?legButtons(leg,p):btn('close','Back to field',{icon:'flag'});
    return '<article class="entry leadQuest"><div class="kicker">'+esc(q.name)+'</div>'+
      '<h3>'+esc(PLACES[g.site].name)+' · '+g.time+'s</h3><p>'+esc(action)+' · '+esc(progress)+'</p>'+
      '<div class="line">'+back+(leg?.detour?jump(g.site,'Map'):nav('map','Map'))+'</div></article>'+
      (advice?'<p>'+esc(advice)+'</p>':'')+hint(flag)+
      (record?hint('Best '+trialTime(record.best)+(record.day===w.day?' · Paid today':'')):'');
  }
  const ids=availableTrials(w),team=players(w),party=team.length>1;
  const ready=id=>team.filter(v=>v.ready?.id===id&&v.ready.until>w.tick);
  // Reopen on your request or last result. A live vote must never switch
  // the challenge beneath a player's hand while they read the terms.
  const id=[app.panel.detail,p.ready?.until>w.tick&&p.ready.id,p.lastTrial?.id].find(k=>ids.includes(k))||ids[0];
  app.panel.detail=id;
  const names={ferry:'Bell Ferry',relay:'Signal fires',raid:'Hold the road'};
  const choices=ids.map(k=>{
    const votes=ready(k).length;
    return btn('briefing',names[k]+'<small>'+trialDuration(w,k)+' s'+(votes?' · '+votes+' ready':'')+'</small>',
      {value:k,active:k===id});
  }).join('');
  const q=trialQuote(w,p,id),record=p.records[id],votes=ready(id);
  const last=id===p.lastTrial?.id&&trialResult(p.lastTrial);
  const flag=q.colour+' flag'+(record?.pennant?' earned':'')+' · '+(q.mark?'Finish in '+q.mark+' s':'Keep the cart undamaged');
  const goal=id==='ferry'?'Haul '+q.need+' sacks of grain to camp in '+q.seconds+' s.':
    id==='relay'?'Light seven beacons in order from Lambing Hill to Greywood Camp in '+q.seconds+' s.':
    'Defeat all three waves in '+q.seconds+' s. Keep the cart above 0%.';
  const help=q.help.map(n=>response(w,p,n).name).join(' and ');
  const volunteers=help?'Volunteers · '+help:'No volunteers. Ask about Work at camp or the ferry.';
  const share=id==='ferry'?'Unload a sack':id==='relay'?'Light a beacon':'Fight a raider or repair the cart';
  const advice=id==='ferry'?'Carry 2 (3 with Horse whisperer or the bridge). Only today’s best load goes to market.':
    id==='relay'?relayBrief(app,party,last,record):
    catchTorch+' Build a watchtower first or keep timber for repairs.';
  const start=atSea(p.x)?jump('roads','Chart South Roads'):hallAt(p.x)?nav('map','Show the exit'):jump('camp','Show Greywood on map');
  const label=party?'Ready':'Start';
  return '<div class="trialPicker"><div class="trialChoices" role="group" aria-label="Choose a challenge">'+choices+'</div>'+
    '<article class="trialBrief" aria-labelledby="trialName"><header><h3 id="trialName">'+q.name+'</h3>'+
    '<span class="small">'+icon('flag',16)+flag+'</span></header><p>'+goal+'</p>'+
    hint(advice)+(id==='ferry'?hint(volunteers):'')+
    (party?hint('Everyone online must join at camp within 45 seconds. '+share+' to earn a share.'):'')+
    (votes.length?hint('Ready · '+votes.map(v=>v.title+' '+secondsLeft(w,v.ready.until)+' s'+(trialStart(v)?'':' · away from camp')).join(', ')):'')+
    (p.sleepUntil>w.tick?hint('Joining a challenge withdraws your request to rest.'):'')+
    (block?hint(block)+(!trialStart(p)?start:''):'')+
    '<div class="trialTerms"><div>'+hint((record?.day===w.day?'Paid today · ':'Help win this trial once a day for ')+prizeLabel+'.')+
    (q.risk?hint(q.risk):'')+'</div>'+
    act({kind:'trial',id},label,{disabled:!!block,icon:'flag',css:'mainBtn',title:label+' · '+q.name})+'</div>'+
    (last?'<div class="lastRun"><b>Last run · Day '+last.day+'</b> '+esc(last.result)+(last.effects?hint(last.effects):'')+'</div>':'')+
    (record?hint(record.wins+(record.wins===1?' win':' wins')+' · Best '+trialTime(record.best)+(record.pennant?' · Flag by the campfire':'')):'')+
    '</article></div>';
}
// Only the viewer's pack and price book can value a posted lot. Escrow
// already removed the owner's goods, so reconstruct their pre-sale count.
function offerTerms(app,{owner,piece,key,count,want='coin',amount},here=true){
  const {w,p}=app,posted=owner===p.id,seller=!owner||posted;
  const out=seller?key:want,units=seller?count:amount;
  const short=out&&!posted&&p.bag[out]<units;
  const full=piece&&!seller&&packSize(w,p)>=24;
  const warning=short?'You have '+quantity(out,p.bag[out])+'.':full?'Your pack is full.':
    !posted&&out&&out!=='coin'?useWarning(p,{[out]:units}):'';
  const cash=want==='coin';
  let lot;
  if(piece){
    const last=piece.bills?.[0];
    lot=saleName(piece)+'\n'+(last?'Last sold for '+quantity('coin',last.coin)+' on day '+last.day+'.':'No previous sale.');
  }else{
    const side=cash?(seller?'sell':'buy'):(seller?'give':'receive');
    lot=quantity(key,count)+' · '+exchangeText(app,key,{side,units:count,here,
      held:p.bag[key]+(posted?count:0),total:cash?amount:undefined,available:here&&!passenger(p)&&!warning});
  }
  const payment=quantity(want,amount)+(seller?' if accepted':'')+(cash?'':' · '+exchangeText(app,want,{side:seller?'receive':'give',units:amount,here}));
  return 'You give '+(seller?lot:payment)+'\nYou get '+(seller?payment:lot)+(warning?'\n'+warning:'');
}
function draftTerms(app,equipment){
  const {giveItem='wood',giveCount=1,wantItem='coin',wantCount=4,pieceId,price=12}=app.panel;
  const amount=Number(equipment?price:wantCount);
  if(!Number.isInteger(amount)||amount<1||amount>100)return equipment?'Set a price of 1–100 crowns.':'Ask for 1–100 units.';
  if(equipment){
    const piece=app.p.gear.find(g=>g.id===pieceId);
    return piece?offerTerms(app,{piece,amount}):'Choose a piece to list.';
  }
  const count=Number(giveCount);
  if(!Number.isInteger(count)||count<1||count>20)return 'Give 1–20 units.';
  if(giveItem===wantItem)return 'Choose two different goods.';
  return offerTerms(app,{key:giveItem,count,want:wantItem,amount});
}
function listenForDrafts(app,host){
  // Keep the controls in place while typing. A new party snapshot can
  // redraw this page between keystrokes, including while a field is empty.
  for(const form of host.querySelectorAll('.tradeForm')){
    const equipment=!!form.querySelector('#pieceId'),terms=form.nextElementSibling;
    for(const field of form.querySelectorAll('input,select,.goodsPick')){
      field.addEventListener(field.tagName==='INPUT'?'input':'change',()=>{
        app.panel[field.id]=field.value;
        terms.textContent=draftTerms(app,equipment);
        illustrate(terms);
      });
    }
  }
}
function offersPage(app){
  const {w,p,room,panel}=app,site=siteAt(p),posted=w.offers.some(o=>o.owner===p.id);
  if(!room)return hint('Start a private party from the title to offer goods to friends.')+nav('market','Trade locally');
  const options=(keys,selected)=>keys.map(k=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+GOODS[k].name+' · '+p.bag[k]+'</option>').join('');
  const trade=TRADE_SITES.includes(site);
  const pieces=p.gear.filter(g=>!Object.values(p.worn).includes(g.id));
  if(!pieces.some(g=>g.id===panel.pieceId))panel.pieceId=pieces[0]?.id;
  const preview=equipment=>'<output class="small" aria-live="polite" for="'+
    (equipment?'pieceId price':'giveItem giveCount wantItem wantCount')+'">'+esc(draftTerms(app,equipment))+'</output>';
  return hint('Trade at the same stall. Posted goods stay here until bought, withdrawn or returned after two dawns. Estimates are yours alone.')+
    (w.offers.length?w.offers.map(o=>row(w.players[o.owner].title+' · '+PLACES[o.site].name,
      offerTerms(app,o,site===o.site),
      o.owner===p.id?act({kind:'withdraw',id:o.id},'Withdraw'):site!==o.site?jump(o.site):act({kind:'accept',id:o.id},
        (o.want==='coin'?'Buy · ':'Pay · ')+quantity(o.want,o.amount),
        {disabled:p.bag[o.want]<o.amount||o.piece&&packSize(w,p)>=24})+makeHere(w,p,{[o.want]:o.amount}),'peerOffer')).join(''):hint('No offers yet.'))+
    (!posted&&trade?heading('Post an exchange')+
      '<div class="tradeForm"><label>Give<select id="giveItem" data-goods="Give">'+options(goods,panel.giveItem||'wood')+'</select></label><label>Units<input id="giveCount" aria-label="Units to give" type="number" value="'+esc(panel.giveCount??1)+'" min="1" max="20"></label>'+
      '<label>Receive<select id="wantItem" data-goods="Receive">'+options([...goods,'coin'],panel.wantItem||'coin')+'</select></label><label>Units<input id="wantCount" aria-label="Units to receive" type="number" value="'+esc(panel.wantCount??4)+'" min="1" max="100"></label></div>'+
      preview(false)+btn('offer','Post at '+esc(PLACES[site].name),{css:'mainBtn'})+
      heading('Sell a piece of equipment')+
      (pieces.length?
        hint('The buyer keeps the maker’s mark, condition, orbs and last four bills of sale. One pack slot stays reserved until sold.')+
        '<div class="tradeForm"><label>Piece<select id="pieceId">'+pieces.map(item=>'<option value="'+esc(item.id)+'"'+(item.id===panel.pieceId?' selected':'')+'>'+esc(item.name+' · '+item.wear+'% · '+item.id)+'</option>').join('')+
        '</select></label><label>Crowns<input id="price" type="number" min="1" max="100" value="'+esc(panel.price??12)+'"></label></div>'+
        preview(true)+btn('list','List equipment',{css:'accent'}):nav('gear','Unequip a piece first')):!trade?nav('market','Find a market'):'');
}
function partyPage(app){
  const {w,p,room}=app;
  if(!room)return '<p class="lead">This is a solo household.</p>'+hint('Create a private party from the title to meet up to five friends. Campaign decisions stay personal. Inventions, markets and works are shared.')+
    btn('exit','Save and return to title',{icon:'go'});
  return '<div class="partyCode"><span class="kicker">Invite only</span><strong>'+esc(displayCode(room.code))+'</strong>'+btn('share','Copy invite',{icon:'copy'})+'</div>'+
    restNotice(w,p,restStatus(w,p))+
    (w.lived!==1?hint('Earlier rules · Start a new party for practice and building in stages.'):
      w.hf===undefined?hint('2.2 rules · No smith lessons or bids for imports at the piers.'):'')+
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
// Capture reading position only. After the world advances, re-price every
// offer and draw new controls. Never restore a pending click or a bill.
export function readingPlace(host,project){
  const top=host.querySelector('.scroll')?.scrollTop||0;
  const positions=new Map();
  for(const node of host.querySelectorAll('[data-pane]'))positions.set(node.dataset.pane,node.scrollTop);
  if(host.dataset.page==='craft'){
    const active=document.activeElement;
    if(host.contains(active)&&active.matches('button:focus-visible,.recipeGrid [data-project]'))
      project=active.closest('.recipeGrid [data-project]')?.dataset.project;
  }
  const anchor=project&&host.querySelector('[data-project="'+project+'"]');
  const rect=anchor?.getBoundingClientRect();
  if(rect&&host.dataset.page==='craft'){
    const view=host.querySelector('.scroll').getBoundingClientRect();
    if(rect.top>=view.bottom||rect.bottom<=view.top)return {top,positions};
  }
  return {top,positions,project:anchor?.dataset.project,y:rect?.top};
}
function putBack(host,place){
  if(!place)return;
  const {top,positions,project,y}=place;
  const scroll=host.querySelector('.scroll');
  scroll.scrollTop=top;
  const anchor=project&&host.querySelector('[data-project="'+project+'"]');
  if(anchor&&Number.isFinite(y)){
    const card=anchor.getBoundingClientRect(),grid=anchor.closest('.recipeGrid');
    let shift=card.top-y;
    if(grid){
      anchor.tabIndex=-1;
      const view=scroll.getBoundingClientRect();
      if(card.height<=view.height)shift=Math.max(card.bottom-view.bottom,Math.min(shift,card.top-view.top));
      // Losing the last card’s lesson can put the ordinary button where
      // the guided button used to be. Leave enough room to keep its top.
      // A shorter quote can fit along with its Back button. If the
      // previous heading was off screen, reveal both on the first draw.
      if(scroll.scrollHeight===scroll.clientHeight&&y<view.top)shift=0;
      // scrollHeight is at least the viewport height, even with blank
      // space below the grid. Measure the real end of its contents.
      if(scroll.scrollTop+shift>scroll.scrollHeight-scroll.clientHeight){
        const extra=Math.ceil(view.bottom+shift-grid.getBoundingClientRect().bottom);
        if(extra>0)grid.style.paddingBottom=extra+'px';
      }
    }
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
  const place=panel.returnPlace||panel.afterWork||(keep&&host.dataset.page===panel.page?readingPlace(host,panel.recipePress?.project):null);
  delete panel.afterWork;delete panel.returnPlace;
  const page=panel.page,talk=page==='talk';
  const tools=page==='gear'||page==='craft';
  const oldTool=tools&&keep&&host.dataset.page===page?host.querySelector('.toolPage')?.dataset.toolItem:undefined;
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
  const body=renderers[page](app,reading,place);
  // Dialogue hides both the HUD and the folio. Keep these live readings
  // outside the scrolling choices and update them with syncPanelReadings.
  const clock=talk&&app.room?'<div class="talkClock"><span>Live · Day '+w.day+' · <time data-clock>'+clockText(w)+'</time></span>'+
    '<span>Food <b data-vital="hunger">'+Math.ceil(p.hunger)+'</b></span></div>':'';
  host.innerHTML=talk?clock+'<div class="scroll">'+body+'</div>':frame(app,title,body);
  const resume=host.querySelector('[data-do=finishWork]');
  if(resume||passenger(p))for(const action of host.querySelectorAll(
    '[data-do=act],[data-do=makeHere],[data-do=loadRoute],[data-do=dismissLoad],[data-do=salvage],[data-do=fit]'
  ))action.disabled=true;
  goodsPickers(host);
  if(page==='offers')listenForDrafts(app,host);
  illustrate(host);
  if(page==='map')bindNearby(host);
  // The warning changes the height of both panes. Reattach it or return
  // keyboard focus before restoring scroll and revealing the selection.
  if(app.survival)app.updateWarning?.();
  putBack(host,place);
  if(tools&&oldTool!==undefined){
    const selected=host.querySelector('.toolPage')?.dataset.toolItem;
    if(selected!==oldTool){
      const scroll=host.querySelector('.scroll');
      const index=host.querySelector('.toolIndex');
      if(selected){
        // Keep the list's position while inspecting details on a narrow
        // phone; wide screens keep it as a separate reading surface.
        if(!oldTool)panel.listTop=place?.top||0;
        scroll.scrollTop=0;
        if(index&&!oldTool)index.scrollTop=panel.listTop;
        const entry=index?.querySelector('[aria-pressed=true]');
        if(index?.clientHeight&&entry){
          const box=index.getBoundingClientRect(),target=entry.getBoundingClientRect();
          if(target.top<box.top)index.scrollTop+=target.top-box.top;
          else if(target.bottom>box.bottom)index.scrollTop+=target.bottom-box.bottom;
        }
        (host.querySelector('[data-tool-heading]')||host.querySelector('.toolDetail'))?.focus({preventScroll:true});
      }else{
        scroll.scrollTop=place?.positions.get('tool-index')||panel.listTop||0;
        const previous=[...host.querySelectorAll('.toolRow')].find(b=>b.dataset.value===oldTool);
        const next=previous||host.querySelector('.toolFilters [aria-pressed=true]');
        next?.focus({preventScroll:true});
        next?.scrollIntoView({block:'nearest'});
      }
    }
  }
  // Reveal a new selection or view. Keep the player's scroll on live updates.
  if(page==='pack'){
    const stock=host.querySelector('.supplies[data-pane]');
    const item=host.querySelector('.packItem[data-pane]');
    if(stock&&item&&(!place?.positions.has(stock.dataset.pane)||!place.positions.has(item.dataset.pane)))
      stock.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  if((page==='tech'||page==='skills')&&!place?.positions.has('paths')){
    const selected=host.querySelector('.treeMap [data-do=inspect][aria-pressed=true]');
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
  const project=page==='camp'&&panel.detail&&host.querySelector('.siteBrief>b, .townElsewhere button, .townProject .entry h3');
  if(!keep)(resume||place?.focus?.()||project||(tools&&host.querySelector('[data-tool-heading]'))||host.querySelector(talk?'button':'#heading'))?.focus({preventScroll:true});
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
    if(panel.wagon||panel.trade||w.postTraffic?.[panel.npc]?.point)walkBar(app,host);
    panel.line=host.querySelector('.speech')?.textContent||'';
    if(recordedLine(panel.npc,panel.line)&&app.settings?.get('sound')==='1'&&app.settings.get('voices')==='1'){
      const top=host.querySelector('.dialogTop');
      top?.querySelector('button')?.insertAdjacentHTML('beforebegin',symbol('replayLine','sound','Replay voice'));
    }
    // Reveal the terms and decision together on a short phone. A live
    // update must leave a reader free to scroll through the story.
    if(!keep&&panel.trade&&panel.topic==='learn')
      host.querySelector('.patternTerms [data-do=act].mainBtn')?.scrollIntoView({block:'nearest'});
    if(!keep&&!place&&panel.topic==='assistance')
      host.querySelector('.topic+.paidWork>button.mainBtn,.jobTerms,.giftActions')?.scrollIntoView({block:'nearest'});
    revealChoices(host);
  }
}
