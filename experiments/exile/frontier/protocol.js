// Wire state is an allow-list. A companion can see a worn sword and a horse,
// but has no reason to receive a journal, family history, pack or a player's
// relationships. Room credentials are never part of the world.
import { trialDuration } from './challenges.js';
import { HZ } from './mechanics.js';
import { visitAfter, workTime } from './workdays.js';
import { treatyView } from './story/treaty.js';
import { siteAt } from './valley.js';
import { equipped } from './progress.js';
export const ROOM_PATTERN=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/;
// World revision 10 persists. Earlier pages cannot quote a joint shift,
// read personal practice credits or show the time spent making an item.
export const wireVersion=12;
const viewFields=['id','title','look','x','z','yaw','speed','online','wetness','health','block','swimming','sailing','climb','aboard',
 'mounted','horse','horseDue','motion','since','until','attack','duel','combo','protectedUntil','ready','hitAt','downUntil'];
export function publicPlayer(q,viewer,tick=0){
  if(q.id===viewer)return q;
  const out={};
  for(const k of viewFields)out[k]=q[k]??null;
  if(q.online&&Number.isSafeInteger(q.sleepUntil)&&q.sleepUntil>tick)out.sleepUntil=q.sleepUntil;
  if(q.work?.build)out.work={build:q.work.build,material:q.work.material};
  out.story={age:q.story.age,generation:q.story.generation};
  out.invite=q.invite?.to===viewer?q.invite:null;
  out.gear=['body','back','hand'].map(k=>equipped(q,k)).filter(Boolean).map(({id,type,name,wear,grade,orb})=>({id,type,name,wear,grade,...orb?{orb:{key:orb.key}}:{}}));
  out.worn=Object.fromEntries(Object.entries(q.worn).filter(([,v])=>out.gear.some(g=>g.id===v)));
  return out;
}
// Actorless announcements (waves, requests and public works) belong to the
// party. A personal cue needs an explicit entry here before a peer can hear it.
// An enemy's attack and the wildlife have no private player account.
const sharedCues=new Set(['arrive','depart','mount','dismount','whistle','roll','swing','hit',
  'loose','block','parry','catch','fall','build','victory']);
function publicEvents(w,id){
  const list=[];
  for(const e of w.events){
    const {seq,t,kind,x,z,text,actor}=e;
    if(!actor||actor===id||!Object.hasOwn(w.players,actor)){list.push(e);continue;}
    if(!sharedCues.has(kind))continue;
    const row={seq,t,kind,x,z,text,actor};
    if(kind==='hit')row.amount=e.amount;
    if(kind==='swing')row.combo=e.combo;
    list.push(row);
  }
  return list;
}
function availability(w,id,publicPost){
  const person=w.residents[id];
  if(!person.holds)return {};
  const result={},again=visitAfter(w,person);
  if(again!==visitAfter(w,publicPost))result.callAgain=again;
  if(id==='mara'||id==='ivo'){
    const span=trialDuration(w,'ferry')*HZ;
    if(workTime(w,person,w.tick,span,w.tick+span,true).next!==w.tick&&
      workTime(w,publicPost,w.tick,span,w.tick+span,true).next===w.tick)result.cannotFerry=true;
  }
  return result;
}
function localBoard(w,id){
  if(!w.dispatches||!w.players[id])return;
  const here=siteAt(w.players[id]),r=w.dispatches[here];
  if(r)return {[here]:r};
}
export function project(w,id){
  const party=Object.fromEntries(Object.entries(w.players).map(([k,p])=>[k,publicPlayer(p,id,w.tick)]));
  const carriers=w.carriers.map(({roadDays,holds,...publicTrip})=>{
    if(publicTrip.trip?.dispatch){
      const {dispatch,...trip}=publicTrip.trip;
      publicTrip.trip=trip;
    }
    return publicTrip;
  });
  const residents=Object.fromEntries(Object.entries(w.residents).map(([k,{holds,...r}])=>[k,{...r,
    ...availability(w,k,r),
    life:{...r.life,encounters:r.life.encounters.filter(e=>e.other===id)},
    pressed:r.pressed.filter(x=>x===id),grants:r.grants.filter(x=>x===id)}]));
  const caravan={...w.caravan,consignments:w.caravan.consignments.filter(o=>o.id===id)};
  const view={...w,players:party,residents,carriers,caravan,treaty:treatyView(w,id),events:publicEvents(w,id)};
  if(w.dispatches){
    const board=localBoard(w,id);
    if(board)view.dispatches=board;
    else delete view.dispatches;
  }
  return view;
}
// Movement must obey the same visibility rules as the full snapshot.
// The socket layer makes sparse changes relative to its previous rows.
// Append private guard timing last so older readers stop at the same bit.
const motionKeys=['x','z','yaw','speed','health','stamina','block','swimming','sailing','climb','aboard','mounted','horse','motion','since','until','attack','counterUntil','hitAt','sheared','contactPhase','wetness','paired','returning','brand','guardSince'];
const indexKeys=Object.fromEntries(motionKeys.map((k,i)=>[k,i]));
const rounded=n=>Math.round(n*1000)/1000;
const publicMotion=new Set(viewFields);
function movement(o,peer=false){
  let mask=0;
  const values=[o.id];
  for(const k of motionKeys){
    if(peer&&!publicMotion.has(k))continue;
    const value=o[k];
    if(value===undefined)continue;
    mask|=1<<indexKeys[k];
    values.push(typeof value==='number'?rounded(value):value);
  }
  values.splice(1,0,mask);
  return values;
}
export function motion(w,id){
  const p=w.players[id];
  const awake=q=>Math.abs(q.x-p.x)<66&&Math.abs(q.z-p.z)<66;
  const rows=[];
  for(const q of Object.values(w.players))if(q.online)rows.push(movement(q,q.id!==id));
  for(const e of w.enemies)if(awake(e)&&(e.target||e.speed||e.attack||e.hitAt>w.tick-6))rows.push(movement(e));
  for(const a of w.herds)if(awake(a))rows.push(movement(a));
  const msg={type:'frame',ships:Object.keys(w.ships).length?w.ships:undefined,tick:w.tick,time:w.dayTime,flood:w.flood,rows,shots:w.shots};
  if(w.dispatches)msg.dispatches=localBoard(w,id)??null;
  return msg;
}
export function applyMotion(w,msg){
  if(!w||msg.tick<w.tick)return;
  if(msg.dispatches)w.dispatches=msg.dispatches;
  else if(msg.dispatches===null)delete w.dispatches;
  w.ships=msg.ships||{};
  w.tick=msg.tick;w.dayTime=msg.time;w.flood=msg.flood;w.shots=msg.shots;
  const party=Object.values(w.players);
  for(const [id,mask,...values] of msg.rows){
    const q=party.find(p=>p.id===id)||w.enemies.find(e=>e.id===id)||w.herds.find(e=>e.id===id);
    if(!q)continue;
    let i=0;
    for(let j=0;j<motionKeys.length;j++)if(mask&(1<<j))q[motionKeys[j]]=values[i++];
  }
}
