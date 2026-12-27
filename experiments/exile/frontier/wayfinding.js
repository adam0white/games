import { researchGoal } from './learning.js';
import { saddleDistance } from './horse-path.js';
import { carrierSpot, marker as tradePin, roadGoal, wayfarer } from './wayfarers.js';
import { trailGoal } from './roadbook.js';
import { warning } from './defence.js';
import { appeal } from './errands.js';
import { seaObjective, windDial, seaTip, seaName } from './sailing-guide.js';
import { atSea, seaAt, tideLevel, ISLANDS } from './tidewater.js';
import { restStatus } from './simulation.js';
import { seaPeople } from './story/straits.js';
import { surveyGoal, onStairs } from './survey.js';
import { localCast } from './residents.js';
import { navigate } from './passage.js';
import { HALLS } from './vaults.js';
import { hallAt, DOORS } from './valley.js';
import { entries } from './story/treaty.js';
import { contractGoal } from './contracts.js';
import { fieldGoal, millWatch } from './sounder.js';
import { key, button as btn, symbol, esc, icon } from './icons.js';
import { GRAIN_CART, PLACES, WORKERS, homeFor, siteAt, regionAt, bearing, distance, deltaAngle, clamp, floorAt, geography } from './valley.js';
import { residentSpot } from './economy.js';
import { level, xpAt, available, hand } from './progress.js';
import { context, interactions, lambName } from './life.js';
import { trialGoal, TRIALS } from './challenges.js';
import { HZ, clockText, peaceful, hour } from './mechanics.js';
import { FOE_NAMES, clearPath } from './combat.js';

export const activeSite=(w,p)=>atSea(p.x)?seaName(p):HALLS[hallAt(p.x)]?.name||(onStairs(p)?'Needle Gate':'')||PLACES[siteAt(p)]?.name||regionAt(p.x,p.z,w.seed);
// Keep the chosen story when another job sends you to the same speaker.
// A successor can take up the new household's own account under the same name.
export const missionPin=(p,q)=>'task-'+p.story.generation+'-'+q.id;
export function pinnedMission(w,p,pin){
  if(!pin?.startsWith('task-'))return null;
  return entries(w,p,context(w,p)).find(q=>!q.done&&missionPin(p,q)===pin)||null;
}
// Find follows a person. The chart and pilot still use the skipper's course.
// A packet crossing is a change of map, so point at its near end first.
function seaRendezvous(w,p,q){
  if(!q?.online||q===p||p.aboard&&p.aboard===q.aboard)return seaObjective(w,p);
  const here=seaAt(p.x,p.z),companion=q.id,title=q.title;
  if(!atSea(q.x)){
    const roads=ISLANDS.roads;
    const point=p.aboard?roads.launch:(here||roads).dock;
    const text=p.aboard||here===roads?'Take the packet at South Roads':'Sail to South Roads for the packet';
    return {companion,title,text,point,site:roads.id,place:roads.name,sea:true};
  }
  const there=seaAt(q.x,q.z);
  const text=q.aboard?(p.aboard?'Meet on the water':'Take a boat at the pier'):
    p.aboard?'Tie up at their pier':here===there?'Meet on foot':'Sail to their island';
  return {companion,title,text,point:q,site:there?.id,place:seaName(q),sea:true};
}
export function currentGoal(w,p,pin,marker){
  if(atSea(p.x))return seaRendezvous(w,p,w.players[pin]);
  if(hallAt(p.x))return navigate(w,p,marker);
  if(pin?.startsWith('door-')){
    const door=DOORS[pin.slice(5)];
    if(door)return {site:door.site,title:HALLS[door.id].subtitle,text:'Enter '+HALLS[door.id].name,point:door};
  }
  const trial=trialGoal(w,p);
  if(trial?.site){
    const road=pin==='road-'+trial.site?trailGoal(w,p,trial.site):null;
    return {...trial,point:road?.point||(trial.id==='raid'?GRAIN_CART:PLACES[trial.site]),
      meters:road?.meters,place:road?.route?road.text:null,title:TRIALS[trial.id].name,trial:true};
  }
  if(pin==='paddock'){
    const g=millWatch(w);if(g?.point)return {...g,mill:true};
    pin=null;
  }
  if(pin?.startsWith('learn-')){
    const next=researchGoal(w,p,pin.slice(6));
    if(next)return next;
    pin=null;
  }
  if(!pin&&p.trek)pin=tradePin(p.trek.trade);
  if(pin?.startsWith('carrier-'))return roadGoal(w,p,pin);
  if(pin?.startsWith('road-'))return trailGoal(w,p,pin.slice(5));
  if(pin?.startsWith('sow')){const g=fieldGoal(w,p,pin);if(g)return g;}
  if(pin==='agreement'){const route=contractGoal(w,p);if(route)return route;pin=null;}
  if(pin==='survey'){const route=surveyGoal(w,p);if(route)return route;}
  if(pin&&w.players[pin]?.online){
    const q=w.players[pin],door=DOORS[hallAt(q.x)];
    if(atSea(q.x))return {companion:q.id,title:q.title,text:'Take the packet at Long Quay',point:PLACES.harbour,site:'harbour'};
    if(door)return {companion:q.id,title:q.title,text:'Meet inside '+HALLS[door.id].name,point:door,site:door.site};
    return {companion:q.id,title:q.title,text:'Meet your companion',point:q,site:siteAt(q)};
  }
  if(pin&&PLACES[pin])return {site:pin,title:PLACES[pin].name,text:PLACES[pin].description,point:PLACES[pin]};
  const q=pinnedMission(w,p,pin)||entries(w,p,context(w,p)).find(q=>!q.done);
  if(q){
    const point=q.npc==='home'?homeFor('home'):q.npc?residentSpot(w,q.npc):PLACES[q.site];
    return {...q,point};
  }
  return null;
}
function compass(p,yaw,goal){
  const slots=['N','NE','E','SE','S','SW','W','NW'];
  const items=[];
  for(let i=0;i<32;i++){
    const angle=deltaAngle(yaw,Math.PI*i/16);
    if(Math.abs(angle)>1.46)continue;
    items.push('<span style="left:'+((.5+angle/2.94)*100).toFixed(2)+'%">'+(i%4?'ˈ':slots[i/4])+'</span>');
  }
  if(goal&&!goal.here){
    const n=deltaAngle(yaw,bearing(p,goal.point));
    const percent=clamp(.5+n/2.94,.018,.982);
    items.push('<b style="left:'+(percent*100).toFixed(2)+'%">'+(n< -1.46?'‹':n>1.46?'›':'◆')+'</b>');
  }
  return '<i></i>'+items.join('');
}
const rounded=n=>Math.max(0,Math.ceil(n));
const meter=(cls,n,id,label)=>'<div class="meter '+cls+'" aria-label="'+label+' '+rounded(n)+' of 100">'+icon(id,14)+'<div><i style="width:'+clamp(n,0,100)+'%"></i></div><span>'+rounded(n)+'</span></div>';
function attackCue(w,p,yaw){
  const threat=warning(w,p);
  if(!threat)return '';
  const angle=Math.round(deltaAngle(yaw,threat.yaw)*180/Math.PI/5)*5;
  const time=(Math.max(1,Math.ceil((threat.at-w.tick)*10/HZ))/10).toFixed(1);
  return '<div class="threat'+(threat.covered?' covered':'')+'"><span><b>'+esc(threat.title)+'</b>'+
    (threat.covered?'Guard · ':'')+time+' s</span><i style="transform:rotate('+angle+'deg)">↑</i></div>';
}
function vital(p){
  const low=p.hunger<34||p.warmth<34;
  const worn=hand(p);
  return '<div class="crest"><img src="./frontier/mark.svg" alt=""><b>'+level(p)+'</b></div>'+
    '<div><div class="who"><b>'+esc(p.title)+'</b><small>'+(p.wetness>.6?'Wet · ':'')+esc(worn.kind==='bow'?worn.name+' × '+p.bag.arrow:worn.name)+'</small></div>'+
    meter('health',p.health,'health','Health')+meter('wind',p.stamina,'stamina','Stamina')+
    '<div class="needs '+(low?'low':'')+'">'+meter('food',p.hunger,'grain','Food')+meter('heat',p.warmth,'fire','Warmth')+'</div></div>';
}
function quick(p,app){
  const dot=available(p)>0;
  return symbol('panel','map','Map · M','map')+symbol('panel','book','Journal · N','journal')+
    symbol('panel','pack','Pack · B','pack')+symbol('panel','menu','Menu · Esc','pause','glyph'+(dot?' earned':''));
}
function panelActions(app){
  const {choices,p,w}=app;
  let label='';
  if(p.work&&geography(w.seed).nodes[p.work.key]?.kind!=='fish'){
    const f=Math.min(1,(w.tick-p.since)/(p.until-p.since));
    label='<div class="working"><span style="width:'+(100*f)+'%"></span>Gathering</div>';
  }else{
    const a=choices[app.cycleIndex]||choices[0];
    if(a){
      const text=p.health<=0?'Return to camp · '+Math.ceil((p.downUntil-w.tick)/HZ)+'s':a.label;
      label=btn('use',key('E')+esc(text),{css:'prompt'+(a.ready?' nibble':'')})+
        (choices.length>1?btn('cycle',key('Q')+icon('next',14),{title:'Next action',css:'cycle'}):'');
    }else if(p.counterUntil>w.tick)label='<div class="working">Strike now</div>';
  }
  return label;
}
function guideHTML(app){
  const {w,p}=app;
  if(app.settings.get('hints')!=='1')return '';
  if(p.health<=0)return '<div class="tips">A companion can help you up.</div>';
  if(atSea(p.x))return '<div class="tips">'+seaTip(p)+'</div>';
  if(hallAt(p.x))return '<div class="tips">'+key('M')+' Floor plan <i>·</i> '+key('E')+' Interact <i>·</i> '+key('Q')+' Other actions</div>';
  const close=p.mounted||distance(p,p.horse)<=saddleDistance;
  if(p.horseDue)return '<div class="tips">Horse approaching · '+Math.ceil(distance(p,p.horse))+' m</div>';
  if(w.tick>130*HZ&&p.story.opening)return '';
  return '<div class="tips">'+key('WASD')+' Move <i>·</i> Drag to look <i>·</i> '+key(close?'G':'H')+' '+(p.mounted?'Dismount':close?'Mount':'Whistle')+' <i>·</i> '+key('C')+' View</div>';
}
const touchBtn=(name,ic,title)=>'<button data-hold="'+name+'" aria-label="'+esc(title)+'">'+icon(ic,25)+'</button>';
function touchButtons(w,p){
  if(atSea(p.x))return '<div class="smallKeys">'+symbol('camera','camera','View')+
    symbol('fire','health','Use salve','salve')+'</div><div class="combatKeys">'+
    (p.aboard?symbol('panel','sail','Sailing orders','crew')+(p.id===p.aboard?symbol('act','anchor','Anchor',JSON.stringify({kind:'hold'})):''):
    symbol('panel','map','Open chart','map'))+'</div>';
  const bow=hand(p).kind==='bow';
  const close=p.mounted||distance(p,p.horse)<=saddleDistance;
  return '<div class="smallKeys">'+symbol('fire','horse',p.mounted?'Dismount':close?'Mount horse':'Whistle for horse',close?'mount':'whistle')+
    symbol('camera','camera','View')+
    symbol('fire','health','Use salve','salve')+'</div><div class="combatKeys">'+
    (peaceful(w)?symbol('panel','craft','Craft','craft'):touchBtn('guard',bow?'eye':'shield',bow?'Aim':'Block'))+
    touchBtn('roll','roll','Roll')+
    (peaceful(w)?symbol('panel','home','Settlement','camp'):touchBtn('strike','sword','Strike'))+'</div>';
}
export function dashboard(app){
  const names=['hud','location','compass','instrument','status','quick','objective','actions','pinOverlay','hurt','touchButtons','cursor'];
  const dom=Object.fromEntries(names.map(id=>[id,document.getElementById(id)]));
  const prior={};
  const put=(id,s)=>{
    if(prior[id]===s)return;
    prior[id]=s;dom[id].innerHTML=s;
  };
  let next=0,goal=null,lastKey='',lastSeq=-1,lastChoices='',lastBanner=0,lastTrial=-1;
  const floats=[];
  function refresh(){
    const {w,p}=app;
    app.choices=interactions(w,p);
    const signature=app.choices.map(q=>q.kind+(q.id||q.key||q.npc||q.page||'')+(q.method||'')).join('|');
    if(signature!==lastChoices){lastChoices=signature;app.cycleIndex=0;}
  }
  function draw(now,force=false){
    const {w,p,view,control}=app;
    if(!w||!p||!view)return;
    if(force||now>=next||lastSeq!==w.seq){
      next=now+125;lastSeq=w.seq;
      refresh();
      if(app.pin?.startsWith('task-')&&!pinnedMission(w,p,app.pin))app.pin=null;
      goal=currentGoal(w,p,app.pin,app.roomMark);
      const night=hour(w)<5||hour(w)>19;
      const time=clockText(w);
      const at=activeSite(w,p);
      const rest=app.room&&restStatus(w,p);
      put('location',rest?btn('panel','<span>Rest '+rest.ids.length+'/'+rest.total+' · '+rest.seconds+'s</span>',{value:'party'}):
        '<span>'+icon(w.weather==='storm'||w.weather==='rain'?'cloud':night?'moon':'sun',17)+' Day '+w.day+' · '+time+'</span><b>'+esc(at)+'</b>');
      put('instrument',p.aboard?windDial(w,p):app.settings.get('warnings')==='1'&&!peaceful(w)?attackCue(w,p,control.yaw):'');
      put('status',vital(p));
      put('quick',quick(p,app));
      const d=goal?Math.round(goal.meters??distance(goal.point,p)):0;
      const title=goal?.trial?goal.title+' · '+goal.time+'s':goal?.title;
      const detail=goal?.trial?goal.text:goal?.text;
      const point=goal?.place||(goal?.site?PLACES[goal.site].name:'');
      put('objective',goal?btn('panel','<i>'+icon(goal.trial?'flag':'star',18)+'</i><span><b>'+esc(title)+'</b>'+
        '<small>'+esc(detail)+'</small>'+(goal.here?'':'<em>'+esc(point)+(point?' · ':'')+d+' m</em>')+'</span>',{value:goal.companion?'party':goal.mill?'mill':goal.tech?'tech':goal.trial?'trials':goal.carrier?'workshops':goal.indoor||goal.sea||goal.route?'map':'journal'}):'');
      put('actions','<div class="promptRow">'+panelActions(app)+'</div>'+guideHTML(app));
      put('touchButtons',touchButtons(w,p));
      dom.cursor.hidden=!(app.aim&&p.health>0);
      if(!app.panel&&p.banner&&p.banner.at>lastBanner){
        lastBanner=p.banner.at;app.notify(p.banner.title+' · '+p.banner.detail,4200);
      }
      if(p.lastTrial&&lastTrial!==p.lastTrial.at&&w.tick-p.lastTrial.at<4*HZ){
        lastTrial=p.lastTrial.at;app.notify(TRIALS[p.lastTrial.id].name+' · '+p.lastTrial.reason,4500);
      }
    }
    const k=control.yaw.toFixed(2)+(goal?bearing(p,goal.point).toFixed(2):'');
    if(k!==lastKey){put('compass',compass(p,control.yaw,goal));lastKey=k;}
    dom.hurt.style.opacity=String(clamp((p.hitAt+10-w.tick)/12,0,.75));
    const out=[];
    function tag(q,height,text,css,dy=0){
      const floor=floorAt(w,q.x,q.z);
      const pt=view.project(q.x,(atSea(q.x)?Math.max(floor,tideLevel(w)):floor)+height,q.z);
      if(!pt.visible)return;
      out.push('<span class="marker '+css+'" style="left:'+Math.round(pt.x)+'px;top:'+Math.round(pt.y-dy)+'px">'+text+'</span>');
    }
    if(atSea(p.x))for(const c of seaPeople){
      const q=ISLANDS[c.site].keeper;
      if(distance(p,q)<17)tag(q,2.14,esc(c.name),'person');
    }
    const people=hallAt(p.x)||atSea(p.x)?[]:localCast(p.story,w);
    for(const c of people){
      const q=residentSpot(w,c.id),d=distance(p,q),goalNPC=goal?.npc===c.id;
      if(d>(goalNPC?42:12))continue;
      const call=appeal(w,p,c.id);
      tag(q,2.22,(goalNPC||call?'<i>◆</i> ':'')+esc(c.name)+(call?' · '+esc(call.need):''),goalNPC||call?'quest':'person');
    }
    if(!hallAt(p.x)&&!atSea(p.x))for(const c of w.carriers){
      const q=carrierSpot(w,c),active=goal?.carrier===c.trade;
      if(distance(p,q)<(active?42:10))tag(q,2.28,(active?'<i>◆</i> ':'')+esc(wayfarer(w.seed,c.trade).name),active?'quest':'person');
    }
    const ally=goal?.companion&&goal.point.id===goal.companion?goal.companion:null;
    if(goal&&!goal.here&&(!ally||distance(p,goal.point)>38)&&(!goal.carrier||distance(p,goal.point)>=42)&&(!goal.npc||goal.npc==='home'||distance(p,goal.point)>42)){
      const d=distance(p,goal.point);
      if(goal.route)tag(goal.point,1.12,'◆','waypoint');
      else tag(goal.point,goal.npc==='home'?1.36:2.3,'◆ '+(d>7?Math.round(d)+' m':''),'waypoint');
    }
    for(const q of Object.values(w.players)){
      if(q.id===p.id||!q.online||p.aboard&&q.aboard===p.aboard||distance(p,q)>38)continue;
      tag(q,q.mounted?3.36:2.24,(q.id===ally?'◆ ':'')+(q.health>0?'':'Help · ')+esc(q.title),'ally');
    }
    if(!p.mounted&&p.horseDue)tag(p.horse,2.6,'Horse · '+Math.ceil(distance(p,p.horse))+' m','horse');
    else if(!app.touch&&!p.mounted&&distance(p,p.horse)<=saddleDistance&&w.tick<HZ*27)tag(p.horse,2.5,'Horse · G','horse');
    for(const e of w.enemies){
      if(e.health<=0||distance(p,e)>24)continue;
      const label=e.block?'Guard up':e.torch?'Torch bearer':FOE_NAMES[e.kind];
      tag(e,e.kind==='wolf'?1.4:2.35,esc(label)+'<i><b style="width:'+(100*e.health/e.max)+'%"></b></i>',e.id===control.target?'foe selected':'foe');
    }
    for(const q of w.herds)if(q.kind==='boar'&&distance(p,q)<14){
      if(q.motion==='warn')tag(q,1.65,'Step aside · '+Math.max(0,(q.until-w.tick)/HZ).toFixed(1)+' s','foe');
      else if(q.motion==='charge')tag(q,1.65,'Charging','foe');
    }else if(q.kind==='sheep'&&distance(p,q)<8){
      const name=lambName(p,q);
      if(name&&clearPath(w,p,q))tag(q,1.28,esc(name),'person');
    }
    const action=app.choices[app.cycleIndex];
    if(action?.kind==='enter')tag(action.point,1.45,'◆','quest');
    if(action?.kind==='gather'&&action.point)tag(action.point,action.point.kind==='wood'?1.75:1.26,'✧','patch');
    for(let i=floats.length-1;i>=0;i--){
      const f=floats[i],t=now-f.at;
      if(t>960){floats.splice(i,1);continue;}
      tag(f.e,2.21,'−'+f.e.amount,'damage',t*.066);
    }
    put('pinOverlay',out.join(''));
  }
  return {draw,refresh,hit(e){if(floats.length<14)floats.push({e,at:performance.now()});},
    reset(){lastSeq=-1;lastBanner=app.p?.banner?.at||0;lastTrial=app.p?.lastTrial?.at??-1;lastChoices=lastKey='';goal=null;floats.length=0;}};
}
