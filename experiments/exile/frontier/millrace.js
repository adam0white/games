// The west spring feeds an overshot wheel and the mill paddocks. Water is
// counted in whole m³ over a game day. Nobody owns the pond. Only the traveller
// who left a sack can pick up its contents. All effects settle together at dawn.
import { capacity as pantrySize, emptyPantry, received } from './road-kitchens.js';
import { siteAt } from './valley.js';
import { event, fail, pass } from './mechanics.js';
import { knows, give, gain } from './progress.js';

export const SLUICES={
  share:['Share','Water the paddocks, then run the wheel. Flush a blocked channel first.'],
  mill:['Grind','Use all available shifts for flatbread. The paddocks get rain only.'],
  field:['Irrigate','Water the paddocks and keep the rest. The mill stands still.'],
  hold:['Store','Hold the spring in the pond. Keep a trickle running downstream.'],
  scour:['Flush','Send water through the bottom gate to lift silt. No milling or irrigation.']
};
export const newRace=()=>({mode:'share',pond:230,snow:0,soil:34,silt:0,turn:0,queued:0,revision:0,last:null});
const gates=w=>1+Math.min(2,w.built.levee);
export const capacity=w=>480+120*(gates(w)-1);
export const perSack=80,perLayer=60;
const limit=3;

export function millPlan(w,mode=w.race.mode){
  const r=w.race,m=w.market.mill,{season,weather}=w,winter=season==='winter';
  const rain=weather==='rain'?240:weather==='storm'?420:weather==='mist'?24:0;
  const powder=weather==='snow'?210:0;
  const thaw=winter?0:Math.min(140,r.snow);
  const spring={spring:200,summer:120,autumn:185,winter:65}[season];
  const inlet=spring+rain+thaw;
  const snow=r.snow+powder-thaw;
  const evaporation=Math.min(r.pond+inlet,season==='summer'?34:winter?6:16);
  let water=r.pond+inlet-evaporation;
  const bypass=Math.min(water,32);
  water-=bypass;
  const dirty=Math.min(4,r.silt+Number(weather==='storm'));
  const scour=mode==='scour'||(mode==='share'&&dirty>=2)?Math.min(water,dirty*perLayer):0;
  water-=scour;
  const silt=dirty-Math.floor(scour/perLayer);
  // Count rainfall directly on the paddocks separately from spring runoff.
  const fieldRain=Math.floor(rain/4);
  const transpired=Math.min(r.soil+fieldRain,winter?8:season==='summer'?40:22);
  const moisture=r.soil+fieldRain-transpired;
  const fieldLimit=winter?0:mode==='field'?160:mode==='share'?72:0;
  const irrigation=Math.min(water,fieldLimit,Math.max(0,180-moisture));
  water-=irrigation;
  const drained=Math.max(0,moisture-180);
  const wet=moisture+irrigation-drained;
  const harvest=winter?0:Math.min(4,Math.floor(wet/40),Math.max(0,48-m.grain));
  const soil=wet-harvest*40;
  const shifts=mode==='share'||mode==='mill'?Math.max(0,3+gates(w)-silt):0;
  // Households keep four sacks. Their ovens need one timber per three sacks.
  const spare=Math.max(0,m.grain+harvest-4);
  const space=Math.max(0,Math.floor((48-m.bread)/2));
  const sacks=Math.min(Math.floor(water/perSack),shifts,m.wood*3,r.queued+Math.min(spare,space));
  const wheel=sacks*perSack,wood=Math.ceil(sacks/3);
  water-=wheel;
  const spill=Math.max(0,water-capacity(w)),pond=water-spill;
  const privateSacks=Math.min(sacks,r.queued),publicSacks=sacks-privateSacks;
  const outlet=wheel+spill+drained+bypass+scour;
  const lost=evaporation+transpired+harvest*40;
  const initial=r.pond+r.snow+r.soil;
  const incoming=spring+rain+powder+fieldRain;
  const sow=w.herds.find(q=>q.id==='sow1');
  const grazed=Number(sow?.visited===w.day&&sow.turned!==w.day);
  return {day:w.day,mode,pond,snow,soil,silt,initial,incoming,inlet,thaw,irrigation,harvest,grazed,
    spill,scour,wheel,outlet,lost,wood,privateSacks,publicSacks};
}

// The six-number cursor, unlike join order or an array index, survives a
// disconnect. Each occupied place receives one turn before a second turn.
export function millDusk(w){
  if(!knows(w,'waterwheel'))return;
  const r=w.race,t=millPlan(w),m=w.market.mill;
  for(let left=t.privateSacks;left>0;left--){
    for(let offset=0;offset<6;offset++){
      const slot=(r.turn+offset)%6;
      const lot=w.players['p'+(slot+1)]?.milling;
      if(!lot?.grain)continue;
      lot.grain--;lot.bread+=2;r.turn=(slot+1)%6;r.queued--;break;
    }
  }
  m.wood-=t.wood;m.grain+=t.harvest-t.publicSacks;m.bread+=t.publicSacks*2;
  r.pond=t.pond;r.snow=t.snow;r.soil=t.soil;r.silt=t.silt;r.last=t;r.revision++;
}

// A sack produces two loaves. A household can collect a baked lot only
// once per day. The next one has to wait for millDusk. Quote both the
// available space and the cumulative deposits to catch a stale pickup.
export function collections(w,p){
  const s=p.story,r=s.secondKey,lot=p.milling;
  if(!r?.deed||!lot?.bread)return [{}];
  const stock=w.kitchens?.stock||0,all=received(w);
  const deed=[s.seed,s.household,s.generation,s.turn,r.deed.keeper,stock,all,lot.bread].join('.');
  const room=stock<pantrySize&&Number.isSafeInteger(all+1);
  const choices=[];
  if(!room||r.deed.keeper==='house')choices.push({deed,give:false});
  if(room)choices.push({deed,give:true});
  return choices;
}

export function millOrder(w,p,a){
  if(!knows(w,'waterwheel')||siteAt(p)!=='mill')return fail('Visit the working mill.');
  const r=w.race;
  if(a.day!==w.day||a.revision!==r.revision)return fail('The milling order has changed. Check the sluice.');
  let result,portions=0;
  if(a.action==='gate'){
    if(typeof a.mode!=='string'||!Object.hasOwn(SLUICES,a.mode)||r.mode===a.mode)return fail('Choose a different gate setting.');
    r.mode=a.mode;
    const title=SLUICES[r.mode][0];
    event(w,'build',p,p.title+' set the mill gate to '+title+'.');
    result='Mill gate · '+title;
  }else if(a.action==='leave'){
    if(p.milling||!Number.isInteger(a.count)||a.count<1||a.count>limit||p.bag.grain<a.count)return fail('Leave one to three sacks from your pack.');
    p.bag.grain-=a.count;
    p.milling={grain:a.count,bread:0};
    r.queued+=a.count;
    result='Sacks queued. Check the wheel before dawn.';
  }else if(a.action==='take'){
    if(!p.milling)return fail('No sacks or bread to collect.');
    const {grain,bread}=p.milling;
    const choice=collections(w,p).find(q=>q.deed===a.deed&&q.give===a.give);
    if(!choice)return fail('The bread share changed. Check the mill again.');
    if(choice.deed){
      const key=p.story.secondKey;
      const stock=w.kitchens?.stock||0;
      portions=Number(choice.give);
      if(portions){
        const pantry=w.kitchens??=emptyPantry();
        pantry.stock++;pantry.gifts++;
      }
      key.last={day:w.day,bread,stock,gave:choice.give,total:(key.last?.total||0)+portions,served:w.kitchens?.served||0};
    }
    give(p.bag,{grain,bread:bread-portions});r.queued-=grain;p.milling=null;
    if(bread)gain(p,bread,'milling');
    result='Collected '+(bread-portions)+' flatbread'+(grain||!choice.deed?' and '+grain+' barley':'')+'.'+
      (portions?' Gave 1 flatbread to the road kitchens.':'');
  }else if(a.action==='fuel'){
    if(!p.bag.wood||w.market.mill.wood>=6)return fail('Bring timber when the ovens need it.');
    p.bag.wood--;w.market.mill.wood++;
    result='One timber for the ovens.';
  }else return fail('Choose a milling order.');
  r.revision++;
  return portions?pass(result,{portions}):pass(result);
}

// Forecast the present shift only. The almanac is still the source of tomorrow's weather.
let cached;
export function millPower(w){
  if(!knows(w,'waterwheel'))return;
  const r=w.race,m=w.market.mill;
  if(cached&&cached.r===r&&cached.revision===r.revision&&cached.levee===w.built.levee&&
      cached.season===w.season&&cached.weather===w.weather&&
      cached.grain===m.grain&&cached.wood===m.wood&&cached.bread===m.bread)return cached.power;
  const t=millPlan(w),rank=gates(w);
  const power={rank,flow:t.wheel/(perSack*(3+rank)),load:(t.privateSacks+t.publicSacks)/(3+rank),
    gate:Math.min(1,(t.wheel+t.scour+t.irrigation)/400),irrigation:t.irrigation/160,
    spill:Math.min(1,(t.scour+t.spill)/240),pond:r.pond/capacity(w)};
  cached={r,season:w.season,weather:w.weather,revision:r.revision,levee:w.built.levee,grain:m.grain,bread:m.bread,wood:m.wood,power};
  return power;
}

export function validRace(w){
  const r=w.race,integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  if(!r||typeof r.mode!=='string'||!Object.hasOwn(SLUICES,r.mode)||!integer(r.revision)||
    !integer(r.pond,capacity(w))||!integer(r.snow,840)||!integer(r.silt,4)||!integer(r.soil,180)||
    !integer(r.turn,5)||!integer(r.queued,18))return false;
  let count=0;
  for(const p of Object.values(w.players)){
    if(p.milling===null)continue;
    const l=p.milling;
    if(!l||Object.keys(l).length!==2||!integer(l.bread,limit*2)||!integer(l.grain,limit)||
      l.bread%2||l.grain+l.bread/2>limit||l.grain+l.bread===0)return false;
    count+=l.grain;
  }
  if(r.queued!==count)return false;
  if(!knows(w,'waterwheel'))return r.revision===0&&r.last===null&&!count&&Object.values(w.players).every(p=>!p.milling);
  const q=r.last;
  if(q===null)return true;
  const keys=['day','pond','snow','soil','silt','initial','incoming','inlet','thaw','irrigation','harvest',
    'spill','scour','wheel','outlet','lost','wood','privateSacks','publicSacks'];
  return typeof q.mode==='string'&&Object.hasOwn(SLUICES,q.mode)&&keys.every(k=>integer(q[k],k==='day'?w.day:5000))&&
    q.day===w.day-1&&q.pond===r.pond&&q.soil===r.soil&&q.silt===r.silt&&q.snow===r.snow&&
    q.initial+q.incoming===r.pond+r.snow+r.soil+q.lost+q.outlet&&q.harvest<=4&&integer(q.grazed,1)&&
    q.privateSacks+q.publicSacks<=6&&q.wheel===(q.privateSacks+q.publicSacks)*perSack&&
    q.wood===Math.ceil((q.privateSacks+q.publicSacks)/3);
}
