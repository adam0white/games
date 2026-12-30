// Every line follows a receipt, a scheduled journey or a known rule. Do not
// reveal an unearned weather forecast, an unsolved tally or a peer's plans.
import { PLACES,siteAt } from './valley.js';
import { loadSummary } from './economy.js';
import { GOODS, WORKS, workSites, inventions } from './progress.js';
import { atSea } from './tidewater.js';
import { plankEntry, missionPin } from './story/lead.js';
import { CAST, cast } from './story/people.js';
import { ENDINGS } from './story/scenes.js';
import { opening } from './story/flood.js';
import { upcoming } from './story/invitations.js';
import { arrivalTick, arrivalTime, clockAt, roadTime } from './workdays.js';
import { shifts, withdrawal } from './shifts.js';
import { deliveryReport, localErrand, openingWait, wagonReport } from './market-traffic.js';
import { weatherFor } from './survey.js';
import { marker, wayfarer } from './wayfarers.js';
import { bellNews } from './marsh-bell.js';
import { settlementHistory } from './story/treaty.js';
import { gone, unavailable } from './absence.js';
import { capacity, shortage } from './road-kitchens.js';
import { kitchenYear, milestones } from './annals.js';
import { button,icon,esc } from './icons.js';

const place=id=>PLACES[id].name;
const good=id=>GOODS[id].name.toLowerCase();
const destination=site=>({do:'place',id:site,label:place(site)});
const panel=(id,label)=>({do:'panel',id,label});
const stamp=day=>'Year '+(Math.floor((day-1)/16)+1)+' · Day '+day;

function incoming(w,p,c){
  if(!c.trip||c.trip.hire?.bell||c.trip.forage||c.count<=0||!c.key||arrivalTick(c.trip)<=w.tick)return;
  const site=c.trip.to;
  // A kitchen hire is a public dispatch. An ordinary trader's arrival
  // belongs on the receiving stall's board, even if we carry the same goods.
  const close=siteAt(p)===site;
  if(!close&&!c.trip.hire)return;
  const name=wayfarer(w.seed,c.trade).name;
  const item=good(c.key);
  const load=p.tradeSlip;
  const rival=close&&load&&!load.finished&&!load.split&&load.to===site&&load.key===c.key;
  const when=arrivalTime(w,c.trip);
  const headline=name+(c.trip.late?' is waiting at ':' is bound for ')+place(site);
  const change=rival?'Your buyer may lower the bid.':close?'Check the local bid before selling.':'';
  return {
    weight:rival?94:c.trip.hire?74:40,when:when?(c.trip.late?'Delayed until ':'Due ')+when:'Journey paused',title:headline,
    text:c.trip.late?(c.trip.hire?'The kitchen can collect its '+c.count+' '+item+' at the door.':
      (c.count+' '+item+' still unsold. '+change).trim()):
      c.trip.hire?name+' is bringing '+c.count+' '+item+' for the kitchen.':
      (c.count+' '+item+' on board. '+change).trim(),
    target:rival?panel('market','Local stall'):destination(site),
  };
}

const turnedAway=w=>'A kitchen turned someone away '+(w.kitchens.short===w.day?'today.':'yesterday.');
function kitchenLink(w,p){
  return Object.hasOwn(w.market,siteAt(p))?{do:'kitchens',label:'View kitchens'}:panel('market','Find a stall');
}

export function outlook(w,p){
  const stories=[];
  const add=(weight,when,title,text,target)=>stories.push({weight,when,title,text,target});
  const camp=panel('camp','Settlement');
  if(shortage(w))stories.push({weight:69,when:'Now',title:'Road kitchens empty',kitchens:true,
    text:turnedAway(w)+' Give food at any valley stall.',target:kitchenLink(w,p)});
  if(p.health<=0)add(120,'Now','Cart to camp',p.downUntil>w.tick?'Pickup at '+roadTime(w,p.downUntil)+'.':'Cart arriving.');
  else if(p.hunger<28||p.warmth<24){
    const cold=p.warmth<24;
    add(108,'Now',cold?'You’re cold':'Your last meal is wearing off',
      cold?'Get dry by a fire. Fish stew warms you up.':'Flatbread or barley will keep you walking.',panel('pack','Supplies'));
  }
  const promise=plankEntry(w,p);
  if(promise){
    // Keep a paid delivery on a tie. An immediate danger still comes first.
    const earlier=p.pact?.held&&promise.due<p.pact.due;
    add(earlier?100:98,'Before dawn · Day '+promise.due,promise.title,promise.text,
      {do:'pin',id:missionPin(p,promise),label:promise.npc==='ivo'?'Find Ivo':'Find Mara'});
  }
  if(p.pact?.held){
    const q=p.pact;
    const paused=unavailable(w,q.npc),away=!paused&&w.postTraffic?.[q.npc]?.point;
    add(99,'Before dawn · Day '+q.due,q.name+(paused?' is resting':away?' is out on an errand':' is expecting you'),
      (away?'Wait for the return. ':'')+q.units+' '+good(q.key)+' at '+place(q.site)+' for '+q.held+' crowns.',
      paused?panel('journal','Day work'):{do:'pin',id:'agreement',label:'Track delivery'});
  }
  for(const q of upcoming(p.story,w.day)){
    if(gone(w,q.npc))continue;
    const paused=q.when==='Today'&&unavailable(w,q.npc);
    add(q.when==='Today'?97:79,q.when,q.title,paused?q.name+' is resting. Try later.':q.name+' has invited you to '+place(q.site)+'.',
      paused?panel('journal','Quests'):{do:'pin',id:'task-'+p.story.generation+'-guest-'+q.npc,label:'Find '+q.name});
  }
  if(w.trial&&p.lastTrial?.at!==w.tick)add(82,'Now','A challenge is underway',
    'Check the objective and time left.',panel('trials','Challenges'));
  const here=siteAt(p);
  const errand=localErrand(w,p,here);
  if(errand?.away&&p.pact?.npc!==errand.id)add(58,'Now',errand.title,errand.text,panel('market','Local stall'));
  const load=p.tradeSlip&&!p.tradeSlip.finished&&!p.tradeSlip.split?p.tradeSlip:null;
  const local=shifts(w,here);
  if(local?.warning){
    const take=withdrawal(w,p,here,local.missing);
    add(88,local.when,local.title,(take?take+' ':'')+local.reason,panel('market','Local stall'));
  }
  else if(local?.until)add(51,'At '+place(here),local.title,local.line,panel('market','Local stall'));
  if(load&&load.to!==here){
    add(69,'Day '+(load.notedDay??load.day)+' bid',place(load.to)+' · '+good(load.key),
      'You noted '+load.estimate+' crowns for '+load.amount+'. Check the new bid on arrival.',panel('prices','View load'));
  }
  const bell=bellNews(w,p);
  if(bell)add(w.marshBell.phase===3?81:52,'Reed Marsh',bell.title,bell.text,here==='marsh'?camp:destination('marsh'));
  const people=cast(p.story);
  for(const c of people){
    const r=w.residents[c.id];
    if(!r||gone(w,c.id)||unavailable(w,c.id))continue;
    const f=r.field;
    if(f&&f.end>w.tick){
      const left=w.tick>=f.depart;
      const when=left?'Due back '+clockAt(w,f.end):'Leaves '+clockAt(w,f.depart);
      add(here===c.site?93:67,when,c.name+' missed breakfast',
        (left?c.name+' went':'A trip is planned')+' for wild barley. '+
        (f.found===0?'The patch was empty.':f.found?'Some is coming back to the stall.':'The first person there gets the crop.'),destination(c.site));
    }
    if(r.finish>w.tick&&c.site===here)add(53,'By '+clockAt(w,r.finish),c.name+' is working a late shift',
      'Output still depends on the supplies left at the stall.',panel('market','Market'));
  }
  for(const c of w.carriers){
    const q=incoming(w,p,c);
    if(q)stories.push(q);
  }
  if(w.crop?.ready&&w.built.field){
    const ready=w.crop.ready<=w.day;
    add(ready?86:57,ready?'Today':'Day '+w.crop.ready,ready?'The barley is ready':'Greywood’s next harvest',
      w.crop.rooted?'Stand the barley back up before reaping it.':ready?'Reap the field at Greywood.':
        w.crop.warded?'Wind bells guard the field.':'Guard the barley after dusk or hang wind bells.',
      here==='camp'?camp:destination('camp'));
  }
  if(w.bellAt>=0){
    const {weather}=weatherFor(w,w.day+1);
    add(weather==='storm'?89:44,'Tomorrow','Needle Gate reports '+weather,
      weather==='storm'?(w.built.levee?'The levee will hold back part of the flood.':'Use a bridge or check the ford before loading up.'):
        weather==='rain'?'Rain will water the field.':weather==='snow'?'Pack a warm coat.':'The second day’s reading is in the settlement book.',camp);
  }
  if(!p.story.opening)add(78,'Greywood','Seven sacks on a cart',gone(w,'mara')?'Read the cart ledger at Greywood Camp.':
    here!=='camp'?'Ask Mara about the wreck at Greywood Camp.':
    openingWait(w,p)||'Mara is waiting by the campfire.',panel('journal','Quests'));
  if(!w.caravan.arrived&&!gone(w,'drover')){
    const q=wagonReport(w,p);
    add(q.weight,'On the road',q.title,q.text,destination(q.site));
  }
  if(!stories.length){
    const tide=atSea(p.x);
    add(10,'Next dawn',tide?'Check the island markets':'Fresh prices at the stalls',
      tide?'A moored vessel can trade.':'The stalls pay for what they lack. Look for a town with few supplies and enough crowns.',
      tide?panel('map','Chart'):panel('prices','Trade routes'));
  }
  return stories.sort((a,b)=>b.weight-a.weight).slice(0,3);
}

const civilianNames={lev:'Lev',dena:'Dena',maud:'Maud',soren:'Soren',ferrin:'Ferrin',sedge:'Sedge',drover:'The drover'};
function publicName(w,p,id){
  if(id.startsWith('carrier-'))return wayfarer(w.seed,id.slice(8)).name;
  return civilianNames[id]||(p?cast(p.story):CAST).find(q=>q.id===id)?.name;
}

// An order or a missed meal should keep its space. Use a spare line for
// a recent choice that belongs to this traveller and still applies.
function recentChoice(s,day){
  const outcomes=Object.values(s.endings).map(key=>ENDINGS[key]);
  for(const [i,q] of s.history.entries()){
    if(q.generation!==s.generation||q.day<day-1)break;
    // Signing records the first entry under the successor's name.
    if(q.npc==='home'&&s.legacy&&s.history[i+1]?.generation===s.generation-1){
      return {day:q.day,when:'Day '+q.day+' · Generation '+s.generation,title:q.title,
        text:'You took the keys from '+s.legacy.from+'. '+s.legacy.letter.from+' left a letter at Greywood Camp.',
        target:panel('history','Your story')};
    }
    const end=outcomes.find(item=>item.title===q.title);
    const first=s.generation===1&&q.npc==='mara'&&q.title===opening().title;
    const text=end?.text||(first&&{
      grain:'You kept four sacks of barley and left three at the camp stall.',
      cart:'You saved the cart. You can ride back to Greywood Camp for free.',
      case:'You kept the king’s order as evidence. The guild took the cart and the barley.',
    }[s.opening]);
    if(text)return {day:q.day,when:'Day '+q.day+(end?' · Your charter':' · Your choice'),
      title:q.title,text,target:panel('history','Your story')};
  }
}

export function happenings(w,p,headlines){
  const results=[],delivery=deliveryReport(w,p),receipts=delivery?[delivery]:[];
  const here=siteAt(p),local=shifts(w,here),errand=localErrand(w,p,here);
  // A refill or three more urgent stories can hide the live warning.
  // Keep the missed request with the last meal in a single entry.
  const {last,short,stock}=w.kitchens??{};
  const served=last?.day>=w.day-1;
  const missed=short>0&&short>=w.day-1&&
    (stock>0||!(headlines??outlook(w,p)).some(q=>q.kitchens));
  if(served||missed){
    const title=served?publicName(w,p,last.id)+' got a meal':'The kitchens turned someone away';
    const reserve=stock+(stock===1?' portion':' portions');
    let text='Road kitchens · '+reserve+' left.';
    if(missed)text=(served?turnedAway(w)+' ':'')+(stock?reserve+' in reserve now.':'No portions left.');
    const target=missed&&stock<capacity?kitchenLink(w,p):undefined;
    // Keep a missed request alongside the two private receipts even
    // when several buildings finish on the morning of the refill.
    const entries=missed?receipts:results;
    entries.push({day:served?last.day:short,title,text,target});
  }
  if(errand&&!errand.away)results.push({day:w.day,title:errand.title,text:errand.text});
  for(const c of cast(p.story)){
    if(errand&&!errand.away&&errand.id===c.id)continue;
    const r=w.residents[c.id];
    if(r?.harvest){
      const {stored,day}=r.harvest;
      results.push({day,title:c.name+' returned to '+place(c.site),
        text:stored?'One measure of barley eaten, '+stored+' delivered to the stall.':'The trip for barley came up empty.'});
    }
    if(r?.pickup)results.push({day:w.day,title:place(c.site)+' found a supplier',
      text:c.name+' brought supplies from '+place(r.pickup)+'.'});
  }
  if(local?.receipt){
    const text=[withdrawal(w,p,here),local.receipt].filter(Boolean).join(' ');
    results.push({day:w.day,title:'At '+place(here),text});
  }
  if(w.consumption?.[here]?.food==='meal'){
    const left=w.market[here].meal;
    results.push({day:w.day,title:place(here)+' served fish stew',
      text:'There was no barley at breakfast. '+(left?left+(left===1?' portion remains':' portions remain')+' at the stall.':'The stall has none left.')});
  }
  if(w.caravan.arrived&&!gone(w,'drover')&&delivery?.day!==w.day)results.push({day:w.day,...wagonReport(w,p)});
  if(p.tradeSlip?.finished>=w.day-1){
    const {finished,price,earned,key,to,amount,fares}=p.tradeSlip;
    const net=(fares?'Cart fares '+fares+(fares===1?' crown. ':' crowns. '):'')+loadSummary(w,p.tradeSlip)+'.';
    const delivered=p.tradeSlip.ordered===amount;
    receipts.push({day:finished,title:(delivered?'You delivered ':'You sold ')+amount+' '+good(key)+' at '+place(to),
      text:'Paid '+price+(delivered?' crowns. Delivered for ':' crowns. Sold for ')+earned+'. '+net});
  }
  results.push(...milestones(w).filter(q=>q.day>=w.day-1));
  if(receipts.length+results.length<3){
    const recent=recentChoice(p.story,w.day);
    if(recent)results.push(recent);
  }
  results.sort((a,b)=>b.day-a.day);
  return receipts.sort((a,b)=>b.day-a.day).concat(results).slice(0,3);
}

const fieldNotes=[
  'When a handcart arrives with the same goods as yours, the stall can lower its bid before you sell.',
  'The stalls pay less for each extra unit. The first price on the board is for one.',
  'A field left without wind bells can attract a sow after dusk.',
  'A bridge gives the wagons a shorter route. It also saves work at the stalls.',
  'Residents can bring barley back to an empty stall. Harvest their patch first and they go home empty-handed.',
  'Each travelling workshop teaches one pattern. Walk beside the teacher until you arrive.',
  'Measure both mountain posts and ring the bell for two days of weather reports.',
  'Gear remembers its maker. A buyer can read the history of a second-hand blade.',
  'A recipe gets better with practice. Try making the same tool again.',
  'A market can run short of crowns. A full stall can still turn you away.',
];
export const fieldNote=w=>fieldNotes[(w.seed+w.day-1)%fieldNotes.length];

function dispatch(q){
  const target=q.target;
  return '<article class="dispatch"><div class="kicker">'+esc(q.when||'Day '+q.day)+'</div><h3>'+esc(q.title)+
    '</h3><p>'+esc(q.text)+'</p>'+(target?button(target.do,esc(target.label),{value:target.id,
      icon:target.do==='panel'||target.do==='kitchens'?'next':'compass',css:'newsLink'}):'')+'</article>';
}

export function newsPage({w,p}){
  const list=outlook(w,p),past=happenings(w,p,list);
  return '<div class="newsHead"><h3>Alder Valley</h3><small>'+stamp(w.day)+'</small></div>'+
    '<div class="newsDeck">'+list.map(dispatch).join('')+'</div>'+
    '<aside class="fieldNote">'+icon('book',21)+'<div><b>Field note · Day '+w.day+'</b><p>'+esc(fieldNote(w))+'</p></div></aside>'+
    (past.length?'<h3>Just happened</h3><div class="recent">'+past.map(dispatch).join('')+'</div>':'');
}

function kitchenReport(row){
  const q=kitchenYear(row);
  if(!q)return '';
  const item=(label,n)=>'<dt>'+label+'</dt><dd>'+n+'</dd>';
  const day=16*(row.year-1)+row.mornings+Number(row.year===1);
  const headline=q.served?q.served+(q.served===1?' meal':' meals')+' served':q.left+' in reserve';
  return '<section data-section="reserve-'+row.year+'"><h4>Road kitchens · '+headline+
    '</h4><dl aria-label="Kitchen portions">'+
    item('At the start',q.start)+(q.bins?item('From the granary','+'+q.bins):'')+
    (q.stalls?item('From stalls','+'+q.stalls):'')+(q.gifts?item('From travellers','+'+q.gifts):'')+
    (q.served?item('Served','−'+q.served):'')+item('Left after Day '+day,q.left)+'</dl></section>';
}

function annualReport(row){
  const {mornings,turns,storms}=row;
  const [worst,...others]=Object.entries(row.missed).sort((a,b)=>b[1]-a[1]);
  const meals=worst?esc(place(worst[0])+(mornings===1?' missed breakfast.':' missed '+worst[1]+' of '+mornings+' breakfasts.')):
    mornings===1?'Every stall served breakfast.':mornings?'Every stall served breakfast for '+mornings+' mornings.':'';
  const road=turns?turns+' wagon'+(turns===1?'':'s')+' turned back.':'';
  const weather=storms?storms+' storm day'+(storms===1?'':'s')+'.':'';
  const conditions=esc([road,weather].filter(Boolean).join(' '));
  if(!others.length)return [meals,conditions].filter(Boolean).join(' ');
  return '<section data-section="meals-'+row.year+'"><h4>'+meals+' '+others.length+' other stall'+(others.length===1?'':'s')+
    '</h4><dl aria-label="Missed breakfasts">'+others.map(([site,count])=>
      '<dt>'+esc(place(site))+'</dt><dd>'+count+' of '+mornings+'</dd>').join('')+'</dl></section>'+conditions;
}

export function valleyToday(w){
  const what=gone(w,'drover')?'The wagon service has closed.':w.built.bridge?'Wagons cross Bell Bridge.':'Wagons take the ford.';
  const news=w.marshBell?.phase===3?' The Marsh Bell calls carriers to the clinic.':w.built.levee?' The levee reduces high water.':w.halls.mine.rescued&&!gone(w,'ferrin')?' Ferrin is free to work at Cinder Mine.':
    w.halls.ruins.rescued&&!gone(w,'sedge')?' Sedge is free to work at Bell Ferry.':'';
  const publicStory=[what+news,settlementHistory(w)].filter(Boolean).join(' ');
  return '<div class="newsHead"><h3>The valley</h3><small>'+stamp(w.day)+'</small></div><p>'+esc(publicStory)+'</p>';
}

export function sharedWorks(w){
  const sites=workSites(w);
  return !sites.length?'':'<section><h4>Shared work in progress</h4><nav class="readingList" aria-label="Shared work">'+
    sites.map(q=>button('siteWork','<span data-plain>'+esc(q.title)+'<small>'+esc(place(q.site)+' · '+q.progress)+
      '</small></span>'+icon('next',15),{icon:'hammer',value:q.id,css:'readLink'})).join('')+'</nav></section>';
}
export function worldHistory(w,p){
  const posts=Object.keys(w.residents);
  const lost=[...posts,...(w.carriers||[]).map(c=>marker(c.trade)),...Object.keys(civilianNames)].filter(id=>gone(w,id));
  const memorial=lost.length?'<section data-section="memory"><h4>In memory · '+lost.length+'</h4><p>'+
    esc(lost.map(id=>publicName(w,p,id)).join(' · '))+'</p></section>':'';
  const built=Object.keys(WORKS).filter(id=>w.built[id]);
  const people=posts.filter(id=>!lost.includes(id)).length;
  const record=milestones(w);
  const years=new Map();
  for(const q of record){
    const year=Math.ceil(q.day/16);
    const list=years.get(year)||[];
    list.push(q.title);years.set(year,list);
  }
  const reports=new Map();
  for(const row of w.years||[]){
    const report=annualReport(row)+kitchenReport(row);
    if(!report)continue;
    if(!years.has(row.year))years.set(row.year,[]);
    reports.set(row.year,report);
  }
  const visible=[...years].sort(([a],[b])=>b-a).slice(0,3);
  const oldest=visible.at(-1)?.[0];
  // Keep the original year by the building name once it leaves the three
  // reports. An upgrade alone cannot date the first building.
  const dated=(id,name)=>{
    const first=record.find(q=>q.id===id&&q.rank<=1);
    const year=first&&Math.ceil(first.day/16);
    return year&&year<oldest?name+' (Year '+year+')':name;
  };
  const pending=sharedWorks(w);
  const works=built.length?built.map(id=>dated(id,WORKS[id].name)).join(' · '):pending?'':'No public works yet';
  const progress=w.tech.map(id=>dated(id,inventions(w)[id].name)).join(' · ');
  const sent=w.built.granary&&w.kitchens?.fromGranary;
  const supply=sent?'<p>The granary has sent '+sent+(sent===1?' portion':' portions')+' to the road kitchens.</p>':'';
  return '<section class="worldBook">'+valleyToday(w)+memorial+
    '<section data-section="works"><h4>'+people+(people===1?' post':' posts')+' · '+built.length+(built.length===1?' work':' works')+(pending?' finished':'')+
    ' · '+w.tech.length+(w.tech.length===1?' invention':' inventions')+'</h4>'+(works?'<p>'+esc(works)+'</p>':'')+supply+(progress?'<p>'+esc(progress)+'</p>':'')+'</section>'+
    pending+(years.size?'<ol>'+visible.map(([year,changes])=>{
      const report=reports.get(year),details=esc(changes.join(' · '));
      return '<li><b>Year '+year+'</b> '+details+(report?(details?'<div>'+report+'</div>':report):'')+'</li>';
    }).join('')+'</ol>':'')+'</section>';
}
