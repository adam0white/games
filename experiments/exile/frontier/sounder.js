// A sow and her litter follow one walkable route. The young stay with their
// mother. The shared authority moves one body and checks the charge against
// every nearby traveller. Players can protect both fields without a weapon.
import { learningRules } from './rules.js';
import { clearPath } from './combat.js';
import { boarSites, boarNext, boarRun } from './boar-sites.js';
import { BOAR_HIT_RADIUS, BOAR_GUARD_COST, boarExposed as exposed,
  boarGuard, acrossPath, inChargePath } from './boar-charge.js';
import { bearing, distance, siteAt, blocked, depth } from './valley.js';
import { gain, funds, debit, formatGoods, armorOf, skill } from './progress.js';
import { HZ, hour, event, fail, pass, perform, peaceful, difficulty, suffer } from './mechanics.js';

const pace=7.5;
const poolHour=16,fieldHour=19.5,leaveHour=2.5;
const warning=Math.round(1.4*HZ);
const studyRange=10;
const name=q=>'sketch-'+q.id;
const living=q=>q.kind==='boar';
const armed=q=>q.motion==='warn'||q.motion==='charge';
const dx=a=>Math.sin(a),dz=a=>-Math.cos(a);
const label=site=>site.site==='mill'?'mill':'camp';
export function newSounders(w){
  for(const {id,home,wallow} of boarSites(w.seed,w))w.herds.push({
    id,kind:'boar',home:{...home},...home,yaw:bearing(home,wallow)+Math.PI/2,speed:0,
    since:w.tick,until:0,motion:'sleep',attack:null,cool:0,turned:0,visited:0,warded:0
  });
}
function transition(w,q,motion,ticks=0){
  if(q.motion!==motion){q.motion=motion;q.since=w.tick;q.until=w.tick+ticks;}
  q.speed=0;
}
function settle(w,q,site,motion){
  // An idle pose belongs to the saved world. Two hosts can round the
  // same bearing differently. Turn on arrival, not on every replay tick.
  if(q.motion!==motion||!learningRules(w))
    q.yaw=motion==='sleep'?bearing(site.home,site.wallow)+Math.PI/2:bearing(site.wallow,site.field);
  transition(w,q,motion);
}
function walk(w,q,p,speed){
  const d=distance(q,p),step=Math.min(d,speed/HZ);
  if(!d){q.speed=0;return true;}
  const x=q.x+(p.x-q.x)*step/d,z=q.z+(p.z-q.z)*step/d;
  if(blocked(w,x,z,.38)){q.speed=0;return false;}
  q.yaw=bearing(q,p);q.speed=step*HZ;q.x=x;q.z=z;
  return step===d;
}
const warded=(w,q)=>q.id==='sow0'?w.crop?.warded:q.warded===w.day;
const ripening=(w,q)=>q.id==='sow0'?w.crop&&w.crop.ready<=w.day+1:w.market.mill.grain>=3;
const threatened=(w,q)=>(hour(w)>=poolHour||hour(w)<leaveHour)&&q.turned!==w.day&&q.visited!==w.day&&ripening(w,q)&&!warded(w,q);
export function guardCrop(w,q){
  if(!learningRules(w)||q.id!=='sow0'||!q.attack||!threatened(w,q))return false;
  // Only the run from the wallow to the barley counts as a defence.
  const site=boarSites(w.seed,w).find(s=>s.id===q.id);
  return !!site&&distance(q.attack,site.field)<=distance(site.wallow,site.field)+.01;
}
function visit(w,q,site){
  if(q.visited===w.day||q.turned===w.day||!ripening(w,q))return;
  q.visited=w.day;
  if(warded(w,q)){
    q.turned=w.day;
    event(w,'bell',site.field,'The bells turned the sow back at the '+label(site)+' field.',q.id);
    return;
  }
  if(site.site==='camp'){
    if(!w.crop.rooted){
      w.crop.rooted=true;
      event(w,'gather',site.field,'Boar tracks in the barley. Stand the stalks up before harvest.');
    }
  }else{
    w.market.mill.grain--;
    event(w,'gather',site.field,'The sow took a measure of grain from the mill field.',q.id);
  }
}
// A delivery can make an empty field worth visiting. Check stationary
// litters at dusk and after each trade step. Use the regular 20 Hz clock
// for every step of a walk, a diversion or a visit to the field.
export function overnightWatch(w){
  const at=h=>Math.ceil((h+16)%24*w.dayLength/24);
  const from=at(poolHour),dusk=at(fieldHour),until=at(leaveHour),party=[];
  let moving=true;
  return ()=>{
    if(w.dayTime<from||w.dayTime>=until||!moving&&w.dayTime!==dusk&&w.tick%HZ)return;
    sounderStep(w,party);
    moving=w.herds.some(q=>q.kind==='boar'&&q.visited!==w.day&&q.turned!==w.day&&q.motion!=='wallow');
  };
}

// Visits during sleep run on the same clock as arrivals. Reset the
// sounders only after the rooting window and never take a second share.
export function soundersAtRest(w){
  for(const site of boarSites(w.seed,w)){
    const q=w.herds.find(a=>a.id===site.id);
    if(!q)continue;
    q.attack=null;
    Object.assign(q,site.home);
    settle(w,q,site,'sleep');
  }
}
function retreat(w,q){
  transition(w,q,'retreat');
  q.cool=w.tick+HZ*32;
}
// A repair the next morning must not recall a sow or pay for another turn.
export function clearBarley(w){
  if(!learningRules(w))return;
  const q=w.herds.find(q=>q.id==='sow0');
  if(q?.motion==='root'&&!q.attack){
    q.turned=w.day;
    retreat(w,q);
  }
}
// Never launch at someone under shelter, someone in a bout, or a bystander
// outside the line after the warning. A retreat can't deal a second blow.
function warn(w,q,party){
  if(peaceful(w)||w.trial||w.tick<q.cool||q.turned===w.day)return false;
  let focus,near=3.25;
  for(const p of party){
    if(Math.abs(p.x-q.x)>near||Math.abs(p.z-q.z)>near)continue;
    const d=distance(q,p);
    if(d>=near||!exposed(w,p))continue;
    if(boarRun(w,q,bearing(q,p),d)<d-.05)continue;
    focus=p;near=d;
  }
  if(!focus)return false;
  const yaw=bearing(q,focus),reach=boarRun(w,q,yaw);
  if(reach<.7){
    // Earlier worlds wrote the attempted turn even without a clear run.
    if(!learningRules(w))q.yaw=yaw;
    return false;
  }
  q.yaw=yaw;
  transition(w,q,'warn',warning);
  q.attack={x:q.x,z:q.z,yaw:q.yaw,reach,at:w.tick+warning};
  event(w,'windup',q,'Sow guarding her young · Step sideways or back away.',q.id);
  return true;
}
function challenge(w,q,party){
  const a=q.attack;
  if(q.motion==='retreat'){
    if(a&&!walk(w,q,a,3.9))return;
    q.attack=null;
    return;
  }
  if(peaceful(w)||w.trial){if(q.motion==='warn')q.attack=null;retreat(w,q);return;}
  if(q.motion==='warn'){
    if(w.tick<a.at)return;
    if(!party.some(p=>inChargePath(w,q,p))){
      retreat(w,q);return;
    }
    transition(w,q,'charge',Math.ceil(a.reach/pace*HZ));
  }
  const d=distance(q,a),step=Math.min(pace/HZ,a.reach-d);
  const x=q.x+dx(a.yaw)*step,z=q.z+dz(a.yaw)*step;
  if(step<=0||blocked(w,x,z,.42)){retreat(w,q);return;}
  q.x=x;q.z=z;q.speed=pace;
  for(const p of party){
    if(distance(p,q)>BOAR_HIT_RADIUS||!exposed(w,p))continue;
    if(boarGuard(p,a.yaw)&&p.stamina>=BOAR_GUARD_COST){
      p.stamina-=BOAR_GUARD_COST;
      const saved=guardCrop(w,q);
      if(saved)q.turned=w.day;
      event(w,'block',p,saved?'The sow turned at your shield. The barley is safe tonight.':'The sow turned at your shield.',p.id);
    }else{
      const harm=15*difficulty(w).damage-armorOf(p).protection;
      suffer(w,p,Math.max(5,Math.round(harm)),'a protective sow');
    }
    retreat(w,q);return;
  }
  if(d+step>=a.reach-.001)retreat(w,q);
}
function dest(w,q,time){
  if(q.turned===w.day||w.tick<q.cool)return 'home';
  if(time>=fieldHour||time<leaveHour)return ripening(w,q)?'field':'wallow';
  if(time>=poolHour&&time<fieldHour||time>=leaveHour&&time<5)return 'wallow';
  return 'home';
}
export function sounderStep(w,party){
  const time=hour(w);
  for(const site of boarSites(w.seed,w)){
    const q=w.herds.find(a=>a.id===site.id);
    if(!q)continue;
    if(q.attack){challenge(w,q,party);continue;}
    if(w.tick%3===0&&warn(w,q,party))continue;
    const key=dest(w,q,time),target=site[key];
    if(Math.abs(q.x-target.x)>.015||Math.abs(q.z-target.z)>.015){
      const fleeing=q.motion==='retreat'||w.tick<q.cool&&key==='home';
      transition(w,q,fleeing?'retreat':'walk');
      walk(w,q,boarNext(w.seed,q,key,site),fleeing?3.7:1.55);
      continue;
    }
    if(key==='field'){
      transition(w,q,'root');
      if(w.tick-q.since>=4*HZ||warded(w,q))visit(w,q,site);
    }else settle(w,q,site,key==='wallow'?'wallow':'sleep');
  }
}
export function chargeNear(w,p){
  return w.herds.some(q=>living(q)&&armed(q)&&distance(q,p)<11);
}
// Guide a hiker to an observation spot. A pin on the sow herself would send
// an approaching player through the charge threshold. Cache the sight line only
// while the resting place, flood and settlement are unchanged.
const overlooks=new WeakMap();
function overlook(w,q,site){
  const destKey=dest(w,q,hour(w)),target=site[destKey];
  const key=destKey+'-'+w.flood+'-'+w.treaty?.outcome;
  const last=overlooks.get(site);
  if(last?.key===key)return last.point;
  const start=bearing(target,destKey==='field'?site.wallow:site.field);
  for(const d of [6.8,5,8.6]){
    for(let i=0;i<24;i++){
      const angle=start+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12;
      const point={id:q.id,x:target.x+d*dx(angle),z:target.z+d*dz(angle)};
      if(blocked(w,point.x,point.z,.5)||depth(w,point.x,point.z)>.3||!clearPath(w,target,point))continue;
      overlooks.set(site,{key,point});
      return point;
    }
  }
  return {id:q.id,...site.wallow};
}
export function fieldGoal(w,p,choose){
  const sites=boarSites(w.seed,w);
  const site=sites.find(s=>s.id===choose)||sites.find(s=>!p.artifacts.includes(name(s)));
  if(!site)return null;
  const q=w.herds.find(a=>a.id===site.id);
  if(!q)return null;
  const seen=p.artifacts.includes(name(q));
  const title='The split hoof';
  let text=seen?'Protect the '+label(site)+' field at dusk':'Study the sow from 4–10 metres away';
  if(armed(q))text='Move aside. Leave the litter a clear path.';
  return {title,site:site.site,place:'Boar trail',text,point:seen?{id:q.id,...site.field}:overlook(w,q,site)};
}
export function census(w,p){
  const sites=boarSites(w.seed,w);
  return {sites,seen:sites.filter(s=>p.artifacts.includes(name(s))).length};
}
export function bellCost(w,p){
  const {sites,seen}=census(w,p);
  return skill(p,'orchard')||seen&&seen===sites.length?{wood:1}:{wood:1,wool:1};
}
export function fieldAvailable(w){
  return w.crop&&!w.crop.warded&&w.herds.some(q=>q.id==='sow0');
}
function canStudy(w,q,p){
  const d=distance(q,p);
  return !p.artifacts.includes(name(q))&&!q.attack&&q.speed===0&&d>=4&&d<=studyRange&&clearPath(w,p,q);
}
function canDrive(w,q,p){
  const d=distance(q,p);
  // Inside camp the sow cannot charge. A grower beside the rows can
  // still clap during the four seconds before she flattens the stems.
  return threatened(w,q)&&!q.attack&&d<=11&&['walk','root','wallow'].includes(q.motion)&&
    (d>3.35||learningRules(w)&&q.id==='sow0'&&siteAt(p)==='camp')&&clearPath(w,p,q);
}
const onFoot=(w,p)=>!w.trial&&!p.duel&&!p.mounted&&!p.swimming;
export function cropWatch(w,p){
  if(!fieldAvailable(w))return;
  const q=w.herds.find(a=>a.id==='sow0');
  if(w.crop.rooted)return {text:'Lift the flattened stalks for free. The full harvest is still yours.'};
  if(q.turned===w.day)return {text:'The sow has turned back. The barley is safe tonight.'};
  if(canDrive(w,q,p)){
    if(p.mounted)return {text:'Dismount to clap the sow away.'};
    if(onFoot(w,p)&&!p.work&&p.health>0&&p.until<=w.tick)return {clap:true,text:'Clap now to protect the barley tonight. Wind bells last through harvest.'};
  }
  const guard=learningRules(w)&&!peaceful(w)?' Outside camp, face a charge and hold Guard to turn her away.':'';
  const range=learningRules(w)?'within 11 m':'4–11 m away';
  return {text:'As barley ripens, clap after 16:00 with the sow in sight '+range+'. Wind bells last through harvest.'+guard};
}
export function millWatch(w){
  const q=w.herds.find(a=>a.id==='sow1');
  if(!q)return null;
  if(q.turned===w.day||warded(w,q))return {safe:true,text:'The mill field is protected until dawn.'};
  if(q.visited===w.day)return {safe:true,text:'A sow took one barley before milling.'};
  if(hour(w)>=2.5&&hour(w)<8||!ripening(w,q))return null;
  const site=boarSites(w.seed,w).find(site=>site.id===q.id);
  return site?{site:'mill',title:'Protect the barley',place:'Mill paddock',point:site.field,
    text:'Hang wind bells or clap the sow away at dusk.'}:null;
}
const atField=(p,s)=>distance(p,s.field)<5.2||s.site==='camp'&&siteAt(p)==='camp';
export function trailActions(w,p,add){
  if(!onFoot(w,p))return;
  for(const s of boarSites(w.seed,w)){
    const q=w.herds.find(a=>a.id===s.id);
    if(!q)continue;
    if(canDrive(w,q,p))add({kind:'wild',id:s.id,action:'turn',label:'Clap the sow away'},q,8);
    if(canStudy(w,q,p))add({kind:'wild',id:s.id,action:'watch',label:'Sketch the boar family'},q,2);
    if(distance(p,s.field)<5.2&&(s.site==='camp'?w.crop&&!w.crop.rooted:millWatch(w)?.point)&&!warded(w,q))
      add({kind:'wild',id:s.id,action:'hang',label:'Hang wind bells · '+formatGoods(bellCost(w,p))},s.field,.8);
  }
}
export function trailWork(w,p,{id,action}){
  if(!onFoot(w,p))return fail('Walk the trail on foot, outside a challenge.');
  const site=boarSites(w.seed,w).find(s=>s.id===id),q=w.herds.find(a=>a.id===id);
  if(!site||!q||!living(q))return fail('There is no trail here.');
  if(action==='watch'){
    if(!canStudy(w,q,p))return fail('Stay four to ten metres from a resting sow.');
    p.artifacts.push(name(q));gain(p,14,'tracking');
    p.yaw=bearing(p,q);perform(w,p,'gather',1.35);
    event(w,'idea',p,'',p.id);
    const {seen,sites}=census(w,p);
    return pass(seen===sites.length?'Field notes complete. Braid grass in place of wool when hanging wind bells.':
      'Two wide toes in front, the little dewclaws behind. A pair of striped young follows her.');
  }
  if(action==='turn'){
    if(!canDrive(w,q,p)){
      if(!learningRules(w))return fail('Use a wide berth. Turn her back before she feeds.');
      if(id==='sow0'&&w.crop?.rooted)return fail('Lift the flattened barley in Town to save the harvest.');
      if(q.turned===w.day||warded(w,q))return fail('The field is already protected.');
      return fail('Stand 4–11 m away with a clear view. Clap before the sow feeds.');
    }
    q.turned=w.day;retreat(w,q);
    p.yaw=bearing(p,q);perform(w,p,'work',.7);
    gain(p,7,'tracking');
    event(w,'cheer',p,p.title+' turned the sow back from the '+label(site)+' field.');
    return pass('The litter heads uphill. The field is safe tonight.');
  }
  if(action!=='hang'||!atField(p,site)||warded(w,q)||!(id==='sow0'?w.crop&&!w.crop.rooted:millWatch(w)?.point))
    return fail('Find an unguarded field with a standing crop.');
  const cost=bellCost(w,p);
  if(!funds(p.bag,cost))return fail(cost.wool?'Bring one timber and one wool.':'Bring one timber.');
  debit(p.bag,cost);
  if(id==='sow0')w.crop.warded=true;
  else q.warded=w.day;
  perform(w,p,'work',1);
  event(w,'bell',site.field,p.title+' hung bells over the '+label(site)+' field.');
  return pass(id==='sow0'?'Protected until harvest.':'Protected until dawn.');
}

const validTime=n=>Number.isSafeInteger(n)&&n>=0;
const actions=['walk','root','wallow','sleep','warn','charge','retreat'];
function nearTrail(site,p){
  return site.route.some((end,i)=>{
    if(!i)return false;
    const start=site.route[i-1],x=end.x-start.x,z=end.z-start.z;
    const t=Math.min(1,Math.max(0,((p.x-start.x)*x+(p.z-start.z)*z)/(x*x+z*z)));
    return (p.x-start.x-x*t)**2+(p.z-start.z-z*t)**2<.42**2;
  });
}
export function validSounders(w){
  if(w.crop!==null&&(!w.crop||!w.built.field||!validTime(w.crop.ready)||typeof w.crop.tended!=='boolean'||
    ['rooted','warded'].some(k=>Object.hasOwn(w.crop,k)&&typeof w.crop[k]!=='boolean')))return false;
  const sites=boarSites(w.seed,w),mothers=w.herds.filter(living);
  if(mothers.length!==sites.length||new Set(w.herds.map(q=>q.id)).size!==w.herds.length)return false;
  return sites.every(site=>{
    const q=mothers.find(q=>q.id===site.id);
    if(!q||distance(site.home,q.home)>1e-6||!actions.includes(q.motion)||
       !Number.isFinite(q.yaw)||!Number.isFinite(q.speed)||q.speed<0||q.speed>pace||
       ![q.since,q.until,q.cool,q.turned,q.visited,q.warded].every(validTime)||
       q.since>w.tick||Math.max(q.visited,q.turned,q.warded)>w.day)return false;
    const a=q.attack;
    if(a===null)return !armed(q)&&nearTrail(site,q);
    if(!a||peaceful(w)||!armed(q)&&q.motion!=='retreat'||!validTime(a.at)||
      ![a.x,a.z,a.yaw,a.reach].every(Number.isFinite)||a.reach<.7||a.reach>7.201||
      !nearTrail(site,a)||distance(a,q)>a.reach+.001||acrossPath(a,q)>.001)return false;
    if(q.motion==='warn')return a.at===q.until&&a.at===q.since+warning&&a.at>w.tick&&q.yaw===a.yaw&&distance(q,a)<.001;
    return a.at<=w.tick&&(!armed(q)||q.yaw===a.yaw);
  });
}
