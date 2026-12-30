// Movement packets mutate the current view. Save the small set of values behind
// open controls instead of comparing two references to the same world. A moving
// ship refreshes its controls when it enters or leaves a pier, not every frame.
import { currentRules } from './rules.js';
import { appeal } from './errands.js';
import { joinable, withinLine, dockAt } from './navigation.js';
import { distance, hallAt, INNS, siteAt } from './valley.js';
import { FULL_REVISION, restStatus, sheltered } from './simulation.js';
import { supplyHint } from './shifts.js';
import { carrierSpot, schedule } from './wayfarers.js';
import { trialStart, trialQuote, secondsLeft } from './challenges.js';
import { trialLeg } from './trial-road.js';
import { HZ, players, restReading, passenger } from './mechanics.js';
import { arrivalTick, openDeparture } from './workdays.js';
import { coastClerk, onDuty } from './attendance.js';
import { byWorker, canFeedHorse, danger, recoverySeconds, warmSeat, cartWait } from './life.js';
import { openingWait, wagonKey } from './market-traffic.js';
import { bellBooking } from './marsh-bell.js';
import { atSea, seaAt } from './tidewater.js';
import { needsDrying } from './story/shelf.js';
import { canLine } from './story/coat-work.js';

export function panelStateKey(w,p,page,panel={}){
  if(panel.wagon){
    const site=siteAt(p),key=panel.wagon.key||'rope';
    return JSON.stringify([w.day,wagonKey(w,p),p.bag,p.tradeSlip,p.pact,w.tech,site,w.market[site],
      p.training?.feeling,p.training?.skills.field?.ability,
      key==='rope'||w.market[w.caravan.route.at(-1)].coin>=panel.wagon.price]);
  }
  const seats=()=>Object.values(w.players).map(q=>[q.id,q.title,q.online,q.health>0,q.aboard,
    q.duel,q.ready?.until>w.tick?q.ready.id:null,q.invite?.until>w.tick?q.invite.to:null]);
  const posts=()=>w.offers.map(q=>q.id);
  const loads=()=>w.carriers.map(c=>[c.trip?.to,c.key,c.count,c.trip?.hire?.bell,c.trip?.stoppedAt,c.trip?.end,c.trip?.late,c.receipt?.handoff]);
  const bell=()=>{
    const t=w.carriers.find(c=>c.trip?.hire?.bell)?.trip;
    return [bellBooking(w),t?.late,t?.stoppedAt,t?.end];
  };
  const workshops=()=>w.carriers.map(c=>{
    const selected=panel.trade===c.trade;
    const q=selected?schedule(w,c,p):null;
    const at=q?.at||carrierSpot(w,c);
    // The roster tracks journeys. Only a nearby traveller can share their
    // receipts or quote a price. A distant sale should not move a control.
    const close=distance(p,at)<=6;
    // Keep a lesson offer under the same finger during a countdown.
    // The clock and qualifying metres update in syncPanelReadings.
    const reading=page==='talk'&&q?.canLearn&&close&&!q.forage&&
      (panel.topic==='learn'||!q.waiting&&(panel.topic??'hello')==='hello');
    return [close&&[c.count,c.sales,c.key,c.receipt,q?.price],w.mending===c.trade,c.site,c.trip?.to,c.trip?.depart>w.tick,
      c.trip?.late,c.trip?.resume,at.stopped,c.receipt?.handoff,selected?at.resting:null,page==='workshops'||selected?openDeparture(w,c):null,
      q?.canLearn,q?.forage?.state,!reading&&selected&&c.trip&&c.trip.stoppedAt===undefined?secondsLeft(w,arrivalTick(c.trip)):null];
  });
  const rest=()=>[restStatus(w,p),p.pact?.held&&p.pact.due===w.day+1?p.pact.name:null,sheltered(w,p)&&[danger(w,p),recoverySeconds(w,p)],p.practiceWaiting,p.training?.feeling,sheltered(w,p),p.mounted,p.ready?.until>w.tick,sheltered(w,p)?restReading(w,p):null,
    INNS[siteAt(p)]?[recoverySeconds(w,p),!!warmSeat(w,p),p.motion==='warm']:null];
  const shift=id=>{
    const r=onDuty(w,id);
    return r?.finished||r?.until||r?.ready||r?.missed?[r.site,r.status,r.action,r.until,r.missed,r.ready,r.supper]:null;
  };
  const work=()=>['dena','lev','ferrin','sedge'].map(shift);
  const reports=()=>Object.values(w.postTraffic??{}).map(r=>
    [r.drew,r.paid,r.supplied,r.report,r.point?r.action:null,r.point?.freight]);
  const visits=()=>Object.entries(w.postTraffic??{}).flatMap(([id,r])=>r.point?
    [[id,r.action,r.label,r.point.freight,byWorker(w,p,id),r.retryAt]]:r.action==='sleep'?[[id,r.retryAt]]:[]);
  const leg=()=>{const g=trialLeg({w,p});return g&&[g.key,g.site,g.ready,g.text];};
  let key;
  switch(page){
    case 'crew':case 'quay':
      key=[seats(),w.ships[p.aboard]?.offer,withinLine(p)?.id,dockAt(p)?.id,
        joinable(w,p).map(b=>b.id),page==='quay'?[w.ports[dockAt(p)?.id],p.bag,p.cargo,p.pact,p.tradeSlip,
          p.bought,p.purchases,p.skills,p.manifests,shift(coastClerk(dockAt(p)?.id))]:null];break;
    case 'party':
      key=[seats(),rest(),Object.values(w.players).map(q=>[
        distance(q,p)>6,q.online&&passenger(q)?[q.motion,q.until]:siteAt(q),
      ])];break;
    case 'workshops':case 'journal':case 'talk':
      key=[page==='workshops'?null:visits(),
        p.story.pledge?.goods&&page!=='workshops'?[p.story.turn,p.tradeSlip,p.stats.harvest,p.stats.trade,p.stats.passiveTrade,p.stats.craft,p.stats.build]:null,
        p.story.coat&&page!=='workshops'?[p.story.turn,p.story.coat.loan?.result,p.tradeSlip,p.bought,
          panel.island&&w.signals]:null,
        page==='talk'&&panel.npc==='tam'?p.smithOffer:null,
        page==='talk'&&panel.npc==='oda'&&p.story.shelf?[p.story.turn,p.skills,p.tradeSlip,needsDrying(p)]:null,
        page==='talk'?Object.values(w.postTraffic??{}).map(r=>r.memory?.title):null,
        page==='talk'&&panel.topic==='notch'?[w.kitchens?.stock,w.kitchens?.served,w.market.camp.grain,p.tradeSlip]:
          page==='journal'&&p.story.notch?.kind==='kitchens'?w.kitchens?.served:null,
        w.sleeping,w.workshopWake,p.pact,page==='talk'?['dena','lev','maud','soren'].map(shift):
        page==='journal'?[cartWait(w,p),work(),w.halls.mine.rescued,w.halls.ruins.rescued,p.artifacts]:null,
        // A repeat win can earn a new flag without earning XP.
        page==='journal'?[p.story.turn,Object.keys(p.patterns).length,p.records]:[p.trek,p.patterns,p.workshopTales,workshops(),
          page==='workshops'&&w.carriers.some(c=>c.trip)?Math.floor(w.tick/HZ):null],
        p.bag,page==='talk'&&(atSea(p.x)||INNS[siteAt(p)])?rest():null,w.treaty,w.built,w.tech,w.trial?.id,w.inquest?.serial,w.market[siteAt(p)],w.marks,w.bellAt,
        Object.values(w.players).map(q=>[q.id,q.title,q.story.generation])];break;
    case 'outlook':case 'pause':
      key=[work(),reports(),visits(),w.kitchens,w.market[siteAt(p)],p.pact,p.tradeSlip,w.marshBell,bell(),w.annals?.length,w.crop,wagonKey(w,p),w.trial?.id,w.bellAt,p.health<=0,p.hunger<28,p.warmth<24,
        loads(),Object.values(w.residents).map(r=>[r.finish,r.field?.end,r.field?.depart>w.tick,r.field?.found,r.harvest?.day])];break;
    case 'history':key=[visits(),w.annals?.length,w.marshBell?.phase,w.halls.mine.rescued,w.halls.ruins.rescued];break;
    case 'trials':
      key=[seats(),players(w).map(q=>[trialStart(q),secondsLeft(w,q.ready?.until||0)]),
        p.sleepUntil>w.tick,leg(),w.trial?.id,w.trial?.saved,w.trial?.wave,w.trial?.step,w.trial?.integrity,w.trial?.scarred,
        w.trial&&secondsLeft(w,w.trial.until),w.built.bridge,w.built.boat,p.records,p.lastTrial,w.relief,visits(),
        !w.trial&&(!panel.detail||panel.detail==='ferry')&&trialQuote(w,p,'ferry').help];break;
    case 'camp':case 'craft':case 'tech':
      key=[p.bag,page==='camp'?[rest(),p.collected,w.kitchens,w.race.revision,p.wetness>.38,w.bellAt>=0]:null,w.tech,w.built,w.crop,w.stores,w.marshBell,bell(),w.trial?.id];
      if(page==='craft')key.push(p.smithOffer,p.practice,p.training?.skills.bench?.ability,p.skills,p.patterns,p.pact,p.tradeSlip,
        p.gear.map(g=>g.type),posts());
      if(page==='camp'&&w.tech.includes('bellfounding')&&w.built.clinic&&w.marshBell?.phase!==3&&siteAt(p)==='marsh')
        key.push(w.market.marsh,p.pact,p.tradeSlip,p.bought);
      if(page==='camp'&&w.lived===1)key.push(w.sites,p.pact,p.tradeSlip,p.training?.skills.works,p.swimming,p.skills,p.bought,
        players(w).filter(q=>q.work?.build).map(q=>[q.id,q.work,secondsLeft(w,q.until)]));
      break;
    case 'mill':
      key=[w.race.revision,w.built.levee,w.market.mill,p.milling,p.bag,p.pact,p.bought,p.tradeSlip];break;
    case 'map':{
      const hall=hallAt(p.x);
      const worker=hall==='mine'?'ferrin':hall==='ruins'?'sedge':null;
      key=hall?[hall,w.halls[hall],p.artifacts,worker&&shift(worker),seats()]:atSea(p.x)?
        [seats(),p.course,p.cargo,w.signals,p.coasts,p.straits,dockAt(p)?.id,!p.aboard&&seaAt(p.x,p.z)?.id]:
        [cartWait(w,p),work(),w.built.bridge,w.marshBell,w.flood,w.marks,w.bellAt,w.trial?.id,leg(),p.visited,p.tradeSlip,panel.layer==='trade'&&p.purchases,w.market[siteAt(p)],panel.layer!=='trade'&&loads(),seats()];
      break;
    }
    case 'prices':key=[p.tradeSlip,p.pact,p.bought,p.bag,p.purchases?.[panel.good],w.market[siteAt(p)],w.built.bridge,
      w.version===FULL_REVISION&&supplyHint(w,siteAt(p),panel.good)];break;
    case 'market':key=[p.training?.skills.trade?.ability,p.story.coat&&p.story.turn,work(),reports(),w.kitchens,w.built.granary,p.pact,p.tradeSlip,p.bag,p.bought,p.purchases,w.market[siteAt(p)],wagonKey(w,p),posts(),
      siteAt(p)==='camp'&&w.consumption.camp?.road?.shift&&[w.mending,w.dayTime>w.dayLength/3]];break;
    case 'pack':key=[p.training?.skills.care?.ability,p.bag,p.purchases,canFeedHorse(w,p),p.pact?.serial,p.pact?.held,p.tradeSlip,w.market[siteAt(p)],
      Math.ceil(p.health),Math.ceil(p.hunger),Math.ceil(p.warmth),p.warmth<34,
      p.until>w.tick,danger(w,p),p.recovering,p.swimming,p.sailing,
      canLine(p)&&[p.story.turn,p.worn.body,p.gear.find(g=>g.id===p.worn.body)?.wear]];break;
    case 'offers':key=[p.bag,p.gear,p.worn,p.pact,p.tradeSlip,p.bought,p.purchases,
      w.market[siteAt(p)],posts()];break;
    case 'gear':key=[(p.story.coat||w.custom)&&[p.story.turn,p.pact,p.tradeSlip,canLine(p)],p.bag,p.gear,p.worn,p.fittings,p.artifacts,w.built.forge,posts()];break;
    case 'family':key=[visits(),w.sleeping];break;
    case 'skills':key=[p.skills,p.training,p.pendingPractice,p.lastPractice];break;
    case 'help':key=openingWait(w,p);break;
    case 'options':case 'ferry':key=[];break;
    default:return '';
  }
  if(w.lived===1&&(page==='history'||page==='pause'||page==='map'&&!hallAt(p.x)&&!atSea(p.x)&&panel.layer!=='trade')){
    const builders=players(w).filter(q=>q.work?.build).map(q=>[q.work.build,q.work.material]);
    if(w.sites||builders.length){
      key.push(w.sites,builders);
      if(page!=='history')key.push(p.bag,p.skills,p.training?.skills.works,p.pact,p.bought);
    }
  }
  if(page==='tech'&&w.lived===1)key.push(p.pact,p.tradeSlip);
  if((page==='map'&&panel.layer==='trade'||page==='prices'||page==='market')&&w.dispatches)
    key.push(w.dispatches[siteAt(p)]);
  if(p.story.secondKey?.deed&&['mill','journal'].includes(page))
    key.push(p.story.turn,p.story.secondKey,w.kitchens?.served,page==='mill'&&w.kitchens?.stock,p.milling);
  // These screens can show the cost of replacing a good. A new perceived
  // condition or practice reading changes that estimate without a trade.
  // A seven-day price note expires on the first tick after its last dawn.
  if(page==='camp'&&w.built.granary)key.push(w.market[siteAt(p)],p.pact,p.bought,p.tradeSlip);
  if(w.ferryPromise)key.push(w.ferryPromise);
  if(page==='talk'&&(panel.topic==='assistance'||panel.reply?.giftUnits)){
    const post=w.postTraffic?.[panel.npc];
    key.push(post?.action,post?.retryAt,appeal(w,p,panel.npc)?.at);
  }
  if(page==='talk'&&currentRules(w))key.push(w.postTraffic?.[panel.npc]?.plank,w.ensemble?.[panel.npc]?.stall);
  if(page==='talk'||page==='journal')key.push(p.tradeSlip,p.bought);
  if(page==='pack'||page==='map'&&panel.layer==='trade')key.push(p.bought,p.pact);
  if(['market','offers','prices','talk','journal','quay','mill','pack','camp'].includes(page)||page==='map'&&panel.layer==='trade')
    key.push(p.training?.feeling,p.training?.skills.field?.ability,w.day>=8&&w.dayTime===0);
  const losses=w.ensemble&&Object.keys(w.ensemble).filter(id=>w.ensemble[id]?.deceased);
  const pauses=w.ensemble&&Object.keys(w.ensemble).filter(id=>w.ensemble[id]?.unavailable);
  return JSON.stringify([w.day,passenger(p),w.deceased,losses,w.unavailable,pauses,siteAt(p),p.title,p.xp,p.bag.coin,players(w).length,key]);
}
