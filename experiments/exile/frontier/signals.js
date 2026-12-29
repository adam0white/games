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
  'gather','use','shear','cache','travel','rest','claim','build','marshBell','farm','wild','orchard','research','mill','craft',
  'repair','salvage','study','equip','freight','deal','dropSlip','order','road','fit','list','post','withdraw','accept',
  'passage','course','join','land','tow','hold','offerHelm','helm','straits','quaytrade','packet','sail','duel','provision'
];
export const steps = [
  'pin','route','load','delivered','skillHint','skillVisit','claimLesson','finishLesson','leaveLesson',
  'replayLesson','tradeMap','readNews','followNews','packetInfo','packetBack','saveFailed','saveRecovered','lostSeat','backIn',
  'unityReady','unityUnavailable','mapFallback'
];
export const BUILD = '2.0.1';
export const rendererName = view => view?.atlas ? 'map' : view?.engine === 'unity' ? 'unity' : 'three';
const fixed = (keys,value) => keys.includes(value) ? value : null;
export const screenKey = name => fixed(screenNames,name);
export const actionKey = kind => fixed(actions,kind);
export const stepKey = step => fixed(steps,step);

// The screen signal changes only on navigation. Repainting prices, stories or
// live invitations must not turn a single view into dozens of visits.
export function playSignals(kit){
  let visible=null,display=null,unavailable=false;
  const sent=new Map();
  const once=(key,type,data)=>{
    const now=performance.now();
    if(now-(sent.get(key)??-Infinity)<2000)return;
    sent.set(key,now);
    kit.event(type,data);
  };
  return {
    begin(view){
      display=view?rendererName(view):null;
      unavailable=false;
      visible='field';
      sent.clear();
    },
    end(){visible=null;sent.clear();},
    picture(view){
      if(!visible)return;
      const next=rendererName(view);
      if(display!==next){
        if(next==='unity')this.mark('unityReady');
        if(display&&next==='map')this.mark('mapFallback');
        display=next;
      }
      // Never record an engine error, file path, adapter or browser string.
      if(!unavailable&&view?.unity?.reason){
        unavailable=true;this.mark('unityUnavailable');
      }
    },
    screen(name){
      const key=screenKey(name??'field');
      if(!visible||!key||key===visible)return;
      visible=key;
      kit.event('screen',{page:key});
    },
    took(kind,ok){
      if(!visible||!actionKey(kind))return;
      if(ok)kit.event('action',{kind});
      else once('!'+kind,'refused',{kind});
    },
    mark(step){
      if(visible&&stepKey(step))once(step,'step',{step});
    }
  };
}
