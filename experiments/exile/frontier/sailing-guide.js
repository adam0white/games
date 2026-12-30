// Bearings shown on screen always use true north. A route is advice. The
// helmsman still has to steer and allow for the moving tide.
import { ISLANDS, seaAt, canSail, tideLevel } from './tidewater.js';
import { sailingLead, seaLife, seaRecord } from './story/straits.js';
import { courseFor, dockAt, withinLine, windAt } from './navigation.js';
import { coastClerk, wakeAt } from './attendance.js';
import { unavailable } from './absence.js';
import { clockAt } from './workdays.js';
import { bearing, distance, deltaAngle } from './valley.js';
import { seaRoute } from './sea-chart.js';
import { icon, esc } from './icons.js';

export const angle=yaw=>String(Math.round(180*yaw/Math.PI+360)%360).padStart(3,'0')+'°';
export function seaName(p){
  return p.aboard?withinLine(p)?.name||'The Straits':seaAt(p.x,p.z)?.name||'The shore';
}
// A suggested story stop belongs on the chart. It does not become an
// order when a traveller boards or accepts the helm.
export const markedCourse=p=>ISLANDS[p.course||p.cargo?.to];
export function seaObjective(w,p){
  const entry=sailingLead(w,p),to=courseFor(w,p);
  const here=seaAt(p.x,p.z);
  let point,site,text,title;
  if(p.aboard){
    const helm=p.aboard===p.id,mark=markedCourse(p);
    if(!helm||!mark){
      const title=helm?'Choose a course':w.players[p.aboard].title+' steers';
      const text=helm?'You steer. Mark an island on your chart.':'Hold forward to row';
      if(mark)return {id:'straits',title,text,point:mark.launch,site:mark.id,place:'Your chart · '+mark.name,sea:true};
      // Face points along the bow until the player marks a pier.
      const bow={x:p.x+Math.sin(p.yaw),z:p.z-Math.cos(p.yaw)};
      return {id:'straits',title,text,point:bow,here:true,sea:true};
    }
    const landing=withinLine(p),onCourse=landing===to;
    point=to.launch;site=to.id;
    title=onCourse?'Line ready':p.cargo?.to===site?'Deliver the crate':'Make for '+to.name;
    text=onCourse?'Tie up and step ashore':'Follow the bearing to the pier';
  }else if(here){
    const visited=p.straits?.marks.some(m=>m.site===here.id);
    const book=seaRecord(w,here.id);
    const clerk=coastClerk(here.id),wake=clerk&&wakeAt(w,clerk);
    // Both staffed stations can hear all five accounts. Keep a local
    // hearing in reach even when the chart chose the other landing.
    // An heir seeking the bowl receipts still needs the named island.
    const hearing=clerk&&coastClerk(entry.site)&&!p.straits?.ending&&p.straits?.marks.length===5;
    const leave=entry.course&&to.id!==here.id;
    const need=leave||p.cargo?.to===here.id||entry.done||visited&&!hearing&&entry.site!==here.id;
    point=need?here.dock:here.goal;site=need?to.id:here.id;
    title=need?p.cargo?.to===here.id?'Freight due':'Back to the pier':entry.title;
    text=need?p.cargo?.to===here.id?'Deliver your cargo at the pier':dockAt(p)&&!p.cargo?'Choose a boat or take a crate':'Sail for '+to.name:
      book?'Read '+book:unavailable(w,clerk)?(clerk==='maud'?'Maud':'Soren')+' is resting':
      wake?'Try '+(clerk==='maud'?'Maud':'Soren')+' around '+clockAt(w,wake):
      here.id==='roads'?'Speak to Maud':here.id==='arch'?'Find Soren at the wreck':'Follow the path to the station';
  }else{
    point=to.dock;site=to.id;title=entry.title;text=entry.text;
  }
  return {id:'straits',title,text,site,point,place:p.aboard?to.name:here?.name||to.name,sea:true};
}
export function pilotReading(w,p,ship){
  const to=markedCourse(p);
  let danger=false;
  for(let i=1;i<Math.max(8,ship.speed*2.6);i+=.75){
    const k=ship.speed<0?-i:i;
    if(!canSail(w,ship.x+Math.sin(ship.yaw)*k,ship.z-Math.cos(ship.yaw)*k,1.53,ship.yaw)){
      danger=true;break;
    }
  }
  if(!to)return danger?'Shoal ahead':p.aboard===p.id?'Choose a course':'Hold forward to row';
  const route=seaRoute(w,p,to.id);
  const next=route.find(q=>distance(q,p)>4)??route.at(-1);
  const mark=next&&bearing(p,next);
  if(p.aboard!==p.id){
    if(danger)return 'Shoal ahead';
    return withinLine(p)===to?'Your pier · '+to.name:mark==null?'Check your chart':'Your chart · '+angle(mark);
  }
  if(withinLine(p)===to)return 'Tie up at '+to.name;
  const diff=mark==null?0:deltaAngle(p.yaw,mark);
  return (danger?'Shoal ahead · ':'')+(mark==null?'Back into deep water':
    (Math.abs(diff)<.09?'Steady':diff<0?'Port':'Starboard')+' '+angle(mark));
}
export function windDial(w,p){
  const ship=w.ships[p.aboard];
  if(!ship)return '';
  const a=windAt(w,ship);
  const knots=(m=>Math.abs(m*1.94384).toFixed(1)+' kn');
  const level=tideLevel(w);
  const water=tideLevel({...w,tick:w.tick+1})>level?'Flood':'Ebb';
  const course=seaLife(w,p).beacon?pilotReading(w,p,ship):ship.still?'At anchor':ship.speed<0?'Backing':
    a.drive<.1?'Headwind · oars':ship.sail<.12?'Coasting':w.weather==='storm'||ship.sail<.65?'Reefed':'Full sail';
  const rotate=deltaAngle(p.yaw,a.yaw)*180/Math.PI;
  return '<button aria-label="Sailing orders" class="windDial" data-do="panel" data-value="crew">'+
    '<svg viewBox="0 0 52 52" width="46" height="46" aria-hidden="true">'+
    '<circle cx="26" cy="26" r="23" fill="none" stroke="currentColor" opacity=".58"/>'+
    '<path d="M26 0v7m0 38v7M0 26h7m38 0h7" stroke="currentColor"/>'+
    '<path d="M26 13L32 35 26 32 20 35Z" fill="currentColor"/>'+
    '<path transform="rotate('+rotate+' 26 26)" d="M13 20l4-8 4 8-4-2ZM17 15v22" fill="#a3ecf0" stroke="#a3ecf0" stroke-width="1.7"/></svg>'+
    '<span><b>'+angle(p.yaw)+' · '+knots(ship.speed)+'</b><small>'+esc(course)+'</small><em>'+water+' · wind '+knots(a.wind)+'</em></span></button>';
}
export function seaTip(p,route){
  if(!p.aboard)return route?icon('compass',15)+' R face path · Hold W to walk · M chart':
    icon('map',15)+' M for chart · E to interact · Q for more';
  return p.id===p.aboard?'W sail · A D turn · S brake · K anchor':'W row · E sailing orders';
}
