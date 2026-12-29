// No rolls on purchase. Materials, maker, wear and provenance stay with an object.
// Local gear and shared inventions unlock different ways to live in the valley.
import { GUILDS } from './guilds.js';
import { levelAt, xpFor, share } from '../../kit/econ.js';
import { benefits } from './story/index.js';
import { PLACES, PLOTS, clamp, roll } from './valley.js';

export const GOODS={
  wood:{name:'Timber',price:4,verb:'Cut timber',hint:'Axe or hands',days:5,amount:3},
  grain:{name:'Barley',price:3,verb:'Gather barley',hint:'Pale ears in open pasture',days:2,amount:3},
  stone:{name:'Stone',price:4,verb:'Quarry stone',hint:'Grey outcrops',days:6,amount:3},
  herb:{name:'Yarrow',price:5,verb:'Pick yarrow',hint:'White flower heads in the marsh',days:2,amount:2},
  iron:{name:'Iron',price:8,verb:'Mine iron',hint:'Ochre seams in the hills',days:7,amount:2},
  fish:{name:'Trout',price:5,verb:'Cast a line',hint:'Ripples close to shore',days:1,amount:2},
  bread:{name:'Flatbread',price:7}, salve:{name:'Medicine',price:12}, meal:{name:'Fish stew',price:16},
  rope:{name:'Rope',price:9}, wool:{name:'Wool',price:6}, arrow:{name:'Arrows',price:2},
  coal:{name:'Charcoal',price:7}, glass:{name:'River glass',price:18}, coin:{name:'Crowns'},
};
export const goods=Object.keys(GOODS).filter(k=>k!=='coin');
export const funds=(bag,cost)=>Object.entries(cost).every(([key,n])=>(bag[key]||0)>=n);
export function give(bag,reward,sign=1){
  for(const [key,n] of Object.entries(reward))bag[key]=(bag[key]||0)+sign*n;
}
export const debit=(bag,cost)=>give(bag,cost,-1);
export const formatGoods=price=>Object.entries(price||{}).filter(([,n])=>n).map(([key,n])=>n+' '+(GOODS[key]?.name||key).toLowerCase()).join(' · ');
export const skill=(p,id)=>p.skills.includes(id);
export const knows=(w,id)=>w.tech.includes(id);
// The original XP thresholds also govern recovery. A long-running
// household must replay the same health and milestone fields after the
// last skill. Only thresholds with a real point count as player levels.
const threshold=xp=>1+levelAt(xp,25,1.35);
const skillMessage='Choose a talent in Skills.';
export const level=p=>Math.min(MAX_LEVEL,threshold(p.xp));
export const xpAt=l=>Math.ceil(xpFor(l-1,25,1.35));
export const available=p=>Math.max(0,level(p)-1-p.skills.length);
export function skillMilestone(p){
  const b=p.banner;
  return b?.detail===skillMessage&&available(p)>0&&threshold(b.at)<=MAX_LEVEL?b.title:'';
}
export function milestone(p){
  const b=p.banner;
  if(!b||b.detail===skillMessage&&!skillMilestone(p))return '';
  return b.title+' · '+b.detail;
}
export function gain(p,amount,craft){
  const before=threshold(p.xp);
  p.xp+=amount;
  if(craft)p.practice[craft]=(p.practice[craft]||0)+1;
  const after=threshold(p.xp);
  if(after>before){
    if(p.health>0)p.health=Math.min(100,p.health+18);
    p.banner={title:'Level '+after,detail:skillMessage,at:p.xp};
  }
}
export const PATHS={
  fieldcraft:['Fieldcraft',[
    ['glean','Gleaner','Take another unit from a stand of grain or yarrow.'],
    ['angler','River keeper','Keep the line steady for a longer catch. Land one more trout.'],
    ['orchard','Good earth','Double the yield of a tended field.'],
  ]],
  craft:['Craft',[
    ['mason','Stoneworker','Take more iron and stone from a seam.'],
    ['temper','Tempering','New equipment starts a grade higher.'],
    ['artisan','Master maker','Build with one less of each raw material, down to one.'],
  ]],
  road:['Travel',[
    ['wind','Second wind','Sprinting and swimming cost a third less stamina.'],
    ['rider','Horse whisperer','Ride a quarter faster, call your horse sooner and carry three sacks in the rescue.'],
    ['guide','Ridge guide','Climb and fast travel without a stamina or fare cost.'],
  ]],
  guard:['Guard',[
    ['parry','Riposte','A wider parry window, then a stronger counter.'],
    ['draw','Long draw','Arrows hit harder and fly farther.'],
    ['veteran','Shield wall','Block with less stamina. A roll through a torch puts it out.'],
  ]],
  sea:['Seamanship',[
    ['boatman','Oarsman','Row for twice as long without resting.'],
    ['tiller','Steady hand','Turn more tightly among the shoals.'],
    ['mariner','Master mariner','Gain speed under sail, even against the wind.'],
  ]],
  care:['Care',[
    ['healer','Field medic','Medicine restores more health. Help a fallen companion from farther away.'],
    ['host','Hospitality','Visitors remember the help you give during the day.'],
    ['hearth','Winter stores','Consume food and warmth more slowly on the road.'],
  ]],
  trade:['Trade',[
    ['factor','Factor','Keep one more crown on sales of valuable goods.'],
    ['bargain','Market eye','Buy valuable goods for one less crown.'],
    ['caravan','Caravan master','Earn a second commission for every fulfilled order.'],
  ]],
};
export const SKILLS=Object.entries(PATHS).flatMap(([path,[,entries]])=>entries.map(([id,name,desc],i)=>({
  id,path,name,desc,parent:entries[i-1]?.[0],tier:i+1
})));
export const MAX_LEVEL=1+SKILLS.length;
export function skillSummary(p){
  const n=available(p);
  if(n)return n+' unspent '+(n===1?'point':'points');
  if(p.skills.length===SKILLS.length)return 'All '+SKILLS.length+' skills learned';
  return (xpAt(level(p)+1)-p.xp)+' XP to next point';
}
export function study(p,id){
  const s=SKILLS.find(s=>s.id===id);
  if(!s||skill(p,id)||available(p)<1||s.parent&&!skill(p,s.parent))return 'Choose an available talent.';
  p.skills.push(id);
}
export const TECH={
  kiln:{name:'Charcoal kiln',cost:{wood:4,stone:2},text:'Unlocks the charcoal recipe and the camp smithy.'},
  smith:{name:'Bloomery',parent:'kiln',cost:{coal:2,iron:3,stone:3},text:'Unlocks forge recipes for mail, a sword, a pick and a hammer.'},
  steel:{name:'Steelmaking',parent:'smith',cost:{coal:4,iron:6,glass:1},text:'Unlocks forge recipes for plate armour and a sabre.'},
  bellfounding:{name:'Bellfounding',parent:'steel',cost:{iron:4,coal:3,glass:2},text:'Unlocks the Marsh Bell project. Build it over three days so the clinic can call for food.'},
  weaving:{name:'Ropewalk',cost:{grain:3,wool:1},text:'Unlocks rope and cloak recipes.'},
  rigging:{name:'Rigging',parent:'weaving',cost:{rope:3,wood:4},text:'Speeds up sailing. Unlocks the fishing boat and longbow.'},
  hoist:{name:'Counterweights',parent:'rigging',cost:{iron:3,rope:2,stone:4},text:'Unlocks third-level upgrades for settlement works.'},
  garden:{name:'Kitchen garden',cost:{herb:2,grain:3},text:'Prevents storms and winter from delaying the harvest.'},
  medicine:{name:'Infirmary',parent:'garden',cost:{herb:4,fish:2,wool:1},text:'Unlocks the Marsh clinic and a recipe for 4 medicine.'},
  waterwheel:{name:'Waterwheel',parent:'garden',cost:{iron:2,wood:5,stone:4},text:'Unlocks irrigation, water storage and baking at the mill.'},
  dikes:{name:'River works',parent:'waterwheel',cost:{stone:7,rope:2},text:'Unlocks a levee to reduce peak floodwater.'},
};
export const WORKS={
  house:{name:'Longhouse',cost:{wood:6,stone:2},text:'Sleep warm. Your household gains a permanent hearth.'},
  field:{name:'Barley field',cost:{wood:3,grain:2},text:'Sow, tend and reap at your own field.'},
  granary:{name:'Granary',cost:{wood:5,stone:4},text:'Collect barley at dawn. Supply the camp in a flood.'},
  tower:{name:'Watchtower',cost:{wood:7,stone:5},text:'Attack raiders inside the camp perimeter.'},
  forge:{name:'Smithy',cost:{wood:4,stone:5,iron:2},tech:'kiln',text:'Forge gear at camp. Reduce repair costs.'},
  bridge:{name:'Bell Bridge',cost:{wood:8,stone:3},text:'Cross dry. Open the east bank to caravans.'},
  boat:{name:'Fishing boat',cost:{wood:6,rope:2},tech:'rigging',text:'Sail on deep water. Double the shoal catch.'},
  clinic:{name:'Marsh clinic',cost:{wood:5,stone:3,herb:4},tech:'medicine',text:'Recover more health at dawn. Opens the Marsh Bell project.'},
  levee:{name:'Levee',cost:{stone:8,wood:4,rope:1},tech:'dikes',text:'Reduce high water and protect riverside harvests.'},
};
export function buildQuote(w,p,id) {
  const base=Object.hasOwn(WORKS,id)&&WORKS[id];
  if(!base)return null;
  const site=PLOTS[id][0],rank=w.built[id]||0;
  const cost=Object.fromEntries(Object.entries(base.cost).map(([k,n])=>[k,Math.max(1,Math.ceil(n*(1+.55*rank))-Number(skill(p,'artisan')))]));
  const tech=rank>=2?'hoist':base.tech;
  const limit=['boat','bridge'].includes(id)?1:3;
  return {...base,site,rank,cost,limit,lock:rank>=limit?'Complete':tech&&!knows(w,tech)?'Learn '+TECH[tech].name:''};
}
const recipe=(name,cost,yieldGoods,gate,kit)=>({name,cost,yield:yieldGoods,tech:gate,...kit});
const weapon=(kind,damage,speed,reach)=>({slot:'hand',kind,damage,speed,reach});
const armor=(kind,protection,warmth)=>({slot:'body',kind,protection,warmth});
export const RECIPES={
  bread:recipe('Bake flatbread',{grain:2},{bread:2}),
  salve:recipe('Make medicine',{herb:2},{salve:1}),
  meal:recipe('Cook fish stew',{fish:1,grain:1,herb:1},{meal:2}),
  arrow:recipe('Fletch arrows',{wood:1,stone:1},{arrow:8}),
  axe:recipe('Hewing axe',{wood:2,stone:2},{},null,weapon('axe',22,.73,2.5)),
  spear:recipe('Ash spear',{wood:3,iron:1},{},null,weapon('spear',17,.52,3.5)),
  dagger:recipe('Belt knife',{wood:1,iron:1},{},null,weapon('dagger',14,.32,1.95)),
  bow:recipe('Hunting bow',{wood:3,wool:1},{},null,weapon('bow',23,.77,33)),
  leather:recipe('Quilted coat',{wool:2,herb:1},{},null,armor('leather',5,12)),
  rope:recipe('Twist rope',{grain:2,wool:1},{rope:3},'weaving'),
  cloak:recipe('Shepherd’s cloak',{wool:3,rope:1},{},'weaving',{slot:'back',kind:'cloak',warmth:24}),
  coal:recipe('Burn charcoal',{wood:2},{coal:2},'kiln'),
  pick:recipe('Miners’ pick',{wood:2,iron:2,coal:1},{},'smith',weapon('pick',23,.71,2.5)),
  longsword:recipe('River sword',{iron:3,coal:2,wood:1},{},'smith',weapon('sword',27,.5,2.8)),
  hammer:recipe('Sledgehammer',{wood:2,iron:3,coal:1},{},'smith',weapon('hammer',39,1.05,2.65)),
  mail:recipe('Riveted mail',{iron:4,coal:2,wool:2},{},'smith',armor('mail',10,8)),
  longbow:recipe('Yew longbow',{wood:4,rope:2,iron:1},{},'rigging',weapon('bow',35,.84,51)),
  plate:recipe('Plate harness',{iron:8,coal:4,wool:2},{},'steel',armor('plate',16,6)),
  sabre:recipe('Watered steel sabre',{iron:5,coal:4,glass:1},{},'steel',weapon('sword',39,.52,2.9)),
  tonic:recipe('Distil yarrow',{herb:4,coal:1},{salve:4},'medicine'),
  hingeAxe:recipe('Hinge axe',{wood:3,stone:1,iron:1},{},null,{...weapon('axe',24,.61,2.64),master:'joiner'}),
  stormCape:recipe('One-arm storm cloak',{wool:3,herb:1,rope:1},{},null,{slot:'back',kind:'cloak',warmth:34,master:'tailor'}),
  bellHammer:recipe('Bell hammer',{wood:2,iron:3,coal:2},{},null,{...weapon('hammer',42,.92,2.8),master:'smith'}),
  lashSpear:recipe('Lashed boar spear',{wood:2,iron:1,rope:1},{},null,{...weapon('spear',21,.58,3.95),master:'sailor'}),
  reedCoat:recipe('Reed coat',{wool:3,herb:2,rope:1},{},null,{...armor('leather',7,19),master:'cobbler'}),
  ringBow:recipe('Single-ring bow',{wood:3,wool:2,rope:1},{},null,{...weapon('bow',29,.73,42),master:'bowyer'}),
};
export const BASE_GEAR={sword:{name:'Exile’s sword',...weapon('sword',18,.51,2.6)},coat:{name:'Travel coat',...armor('cloth',1,4)}};
export const itemSpec=item=>RECIPES[item.type]||BASE_GEAR[item.type];
export const equipped=(p,slot)=>p.gear.find(x=>x.id===p.worn[slot]&&x.wear>0);
export const hand=p=> {
  const item=equipped(p,'hand');
  if(!item)return {...weapon('none',6,.47,1.7),name:'Hands'};
  const s=itemSpec(item);
  return {...s,name:item.name,damage:s.damage+item.grade*3};
};
export const carriesShield=weapon=>!['bow','hammer','pick'].includes(weapon);
export const armorOf=p=> {
  const item=equipped(p,'body'),cape=equipped(p,'back');
  const suit=item&&itemSpec(item);
  return {kind:suit?.kind||'cloth',protection:(suit?.protection||0)+(item?.grade||0),warmth:(suit?.warmth||0)+(cape?itemSpec(cape).warmth:0)+(item?.orb?.key==='ruins'?10:0)};
};
const SIGNATURE=['Alder','Beech','Tarn','Bell','Salt','Moss','Hearth','Storm','Sun','Flint','Hart','Quay','Kite','Frost'];
export function makeGear(w,p,type,site,grade=0){
  const spec=RECIPES[type]||BASE_GEAR[type];
  const serial=++w.serial;
  const name=grade?SIGNATURE[Math.floor(roll(w.seed,serial,type)*SIGNATURE.length)]+' · '+spec.name:spec.name;
  const item={id:w.seed.toString(36)+'-'+serial.toString(36),type,name,grade,maker:p.title,site,day:w.day,wear:100};
  p.gear.push(item);return item;
}
export function equip(p,id){
  const item=p.gear.find(x=>x.id===id);
  if(!item)return 'Choose a piece from your pack.';
  const spec=itemSpec(item);
  if(p.worn[spec.slot]===id)delete p.worn[spec.slot];
  else if(item.wear<=0)return 'Repair it before equipping.';
  else p.worn[spec.slot]=id;
}
export function wear(p,slot,amount=1){
  const item=equipped(p,slot);
  if(item?.orb?.key==='mine'){
    const total=amount+Number(!!item.orb.half);
    item.orb.half=!!(total%2);amount=Math.floor(total/2);
  }
  if(item)item.wear=Math.max(0,item.wear-amount);
}
// A listed item still needs its slot in case the listing expires.
export const packSize=(w,p)=>p.gear.length+Number(w.offers.some(o=>o.piece&&o.owner===p.id));
export function recipeQuote(w,p,key) {
  if(!Object.hasOwn(RECIPES,key))return null;
  const r=RECIPES[key];
  // A household can help with a complex piece. It cannot multiply raw goods in a loop.
  const savings = r.slot ? benefits(p.story).craft : 0;
  const cost=Object.fromEntries(Object.entries(r.cost).map(([k,n])=>[k,Math.max(1,n-savings)]));
  return {...r,cost,lock:r.master&&!p.patterns?.[r.master]?'Walk with the '+GUILDS[r.master].role.toLowerCase():r.tech&&!knows(w,r.tech)?'Learn '+TECH[r.tech].name:r.slot&&packSize(w,p)>=24?'Pack full':''};
}
export const needsForge=(w,r,site)=>!!r.slot&&['smith','steel'].includes(r.tech)&&site!=='mine'&&!(site==='camp'&&w.built.forge);
export function craft(w,p,key,site){
  const r=recipeQuote(w,p,key);
  if(!r||r.lock)return r?.lock||'Unknown recipe.';
  if(!funds(p.bag,r.cost))return 'Missing '+formatGoods(r.cost)+'.';
  if(needsForge(w,r,site))return 'Use the forge at Cinder Mine or build a smithy at camp.';
  debit(p.bag,r.cost);
  if(r.slot){
    const familiarity=share(p.practice[key]||0,3);
    const grade=clamp(Math.floor(1+familiarity*2+(skill(p,'temper')?1:0)+roll(w.seed,w.serial,key)),1,4);
    const item=makeGear(w,p,key,site,grade);
    if(r.master)item.teacher=p.patterns[r.master].name;
    p.worn[r.slot]=item.id;
  } else give(p.bag,r.yield);
  p.stats.craft++;gain(p,r.slot?9:3,key);
}
export const skillTreeText=p=>level(p)+' · '+p.xp+(level(p)===MAX_LEVEL?'':' / '+xpAt(level(p)+1))+' XP';
export const originOf=item=>(PLACES[item.site]?.name||'On the road')+' · Day '+item.day+' · '+item.maker+(item.teacher?' · Taught by '+item.teacher:'');
