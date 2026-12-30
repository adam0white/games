// The kit owns consent, delivery and time stamps. Keep the vocabulary here
// closed on the player and in the reader. Never take a control's caption,
// a location, a reason string, a link, a person or an item as an event field.
export const screenNames = [
  'field','pause','journal','history','map','pack','gear','craft','skills','tech','camp','trials','market',
  'prices','offers','party','help','options','talk','family','workshops','mill','quay','crew','album','ferry',
  'lesson','outlook','supplies'
];
export const actions = [
  'rise','reel','whistle','tend','enter','leave','survey','station','trial','aid','contract','choice','help',
  'gather','use','feed','shear','cache','travel','rest','warm','claim','build','marshBell','farm','wild','orchard','research','mill','craft',
  'repair','salvage','study','equip','freight','deal','dropSlip','order','road','fit','list','post','withdraw','accept',
  'passage','course','join','land','tow','hold','offerHelm','helm','straits','quaytrade','packet','sail','duel','provision'
];
export const steps = [
  'pin','route','load','delivered','skillHint','skillVisit','claimLesson','finishLesson','leaveLesson',
  'replayLesson','tradeMap','readNews','followNews','packetInfo','packetBack','saveFailed','saveRecovered','lostSeat','backIn','partyWaiting','partyMoving','autoLighter','autoSharper',
  'unityReady','unityUnavailable','mapFallback','priceCheck','craftHere','caughtWagon','wagonExpired'
];
export const rideStages = Object.freeze(['start','met','mounted','arrived','traded','direct','shortcut','finished','retry','left','failed','skip','offRoad',
  'view-pause','view-journal','view-map','view-pack','view-market','view-prices','view-outlook','view-skills']);
export const BUILD = '2.4.0';
export const rendererName = view => view?.atlas ? 'map' : view?.engine === 'unity' ? 'unity' : 'three';
const fixed = (keys,value) => keys.includes(value) ? value : null;
export const screenKey = name => fixed(screenNames,name);
export const actionKey = kind => fixed(actions,kind);
export const stepKey = step => fixed(steps,step);
export const rideStageKey = stage => fixed(rideStages,stage);

// Mara’s errand can be entered from the title or from a paused household.
// The kit chooses the envelope and checks consent when each event occurs.
// Suppress adjacent duplicates, but allow a stage again after a retry.
export function rideSignals(kit){
  let previous=null;
  return stage=>{
    const key=rideStageKey(stage);
    if(!key||key===previous)return;
    previous=key;
    kit.event('ride',{stage:key});
  };
}

// Accepted commands and finished jobs differ. A build can take several
// parts. A cast can end without a catch. Keep only totals for this seat
// between entering and leaving a run. Never retain the pattern names.
const counters={harvests:'harvest',catches:'fish',worksFinished:'build',batches:'craft'};
export const workKeys=[...Object.keys(counters),'patternsLearned','walksStarted'];
function work(p){
  if(!p?.stats)return;
  const done={patternsLearned:Object.keys(p.patterns??{}).length};
  for(const [name,stat] of Object.entries(counters))done[name]=p.stats[stat];
  // Each permanent orb fitting adds one household craft without making a recipe.
  done.batches-=Object.keys(p.fittings??{}).length;
  return done;
}
export function workReport(values){
  if(!values||!workKeys.every(k=>Number.isSafeInteger(values[k])&&values[k]>=0)||
     values.catches>values.harvests)return {};
  return Object.fromEntries(workKeys.map(k=>[k,values[k]]));
}

// The screen signal changes only on navigation. Repainting prices, stories or
// live invitations must not turn a single view into dozens of visits.
export function playSignals(kit){
  let visible=null,display=null,unavailable=false;
  let opening,walksStarted=0;
  const sent=new Map();
  const once=(key,type,data)=>{
    const now=performance.now();
    if(now-(sent.get(key)??-Infinity)<2000)return;
    sent.set(key,now);
    kit.event(type,data);
  };
  return {
    begin(view,p){
      opening=work(p);walksStarted=0;
      display=view?rendererName(view):null;
      unavailable=false;
      visible='field';
      sent.clear();
    },
    end(p){
      visible=null;sent.clear();
      const before=opening,after=work(p);
      opening=null;
      if(!before||!after)return {};
      for(const k of Object.keys(after))after[k]-=before[k];
      return workReport({...after,walksStarted});
    },
    picture(view,chosenMap=false){
      if(!visible)return;
      const next=rendererName(view);
      if(display!==next){
        if(next==='unity')this.mark('unityReady');
        if(display&&next==='map'&&!chosenMap)this.mark('mapFallback');
        display=next;
      }
      // Never record an engine error, file path, adapter or browser string.
      if(!unavailable&&(view?.unity?.reason||view?.unityUnavailable)){
        unavailable=true;this.mark('unityUnavailable');
      }
    },
    screen(name,resumed=false){
      const key=screenKey(name??'field');
      if(!visible||!key||key===visible)return;
      visible=key;
      kit.event('screen',resumed===true&&key!=='field'?{page:key,resumed:true}:{page:key});
    },
    took(kind,ok,action){
      if(!visible||!actionKey(kind))return;
      if(ok&&kind==='road'&&action==='learn')walksStarted++;
      if(ok)kit.event('action',{kind});
      else once('!'+kind,'refused',{kind});
    },
    mark(step){
      if(visible&&stepKey(step))once(step,'step',{step});
    }
  };
}
