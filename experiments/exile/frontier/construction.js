// A job belongs to one traveller. The site holds only fitted materials,
// never a reservation, a private pack, or a previous builder's identity.
import { host } from '../hf/roles.js';
import { buildPrice, buildQuote, buildSeconds, gain, WORKS } from './progress.js';
import { canSpare } from './economy.js';
import { activeBuildings, bearing, depth, findSpace, inFootprint, siteAt } from './valley.js';
import { HZ, event, fail, pass, perform, players } from './mechanics.js';
import { recordChange } from './annals.js';

function obstruction(w,area){
  if(area.build==='bridge'){
    if(players(w).some(q=>Math.abs(q.x)<10&&Math.abs(q.z)<2))return 'Clear the span first.';
  }else if(!area.passable&&!w.built[area.build]&&!w.sites?.[area.build]&&
    players(w).some(q=>inFootprint(q.x,q.z,area,.6)))return 'Leave the building site clear.';
}

const dry=(w,p)=>!p.mounted&&!p.aboard&&!p.swimming&&depth(w,p.x,p.z)<=.84;
export function beginPart(w,p,q,area,{material,amount}){
  if(q.today)return fail('Upgrade after dawn.');
  if(!dry(w,p))return fail('Work on foot on dry ground.');
  const part=q.jobs.find(job=>job.material===material);
  if(!part||part.paid||part.worker||part.amount!==amount)return fail('Check the remaining work in Town.');
  if(!canSpare(p,material,amount))return fail('Bring spare supplies for this job.');
  const reason=obstruction(w,area);
  if(reason)return fail(reason);
  p.yaw=bearing(p,area);p.block=false;p.speed=0;
  perform(w,p,'work',part.seconds);
  p.work={build:area.build,rank:q.rank,material,amount};
  return pass();
}

// The first receipt closes a solid plot. Online travellers must step out
// first. Clear offline occupants, animals and their respawn points once.
function clearPlot(w,area){
  const clear=(q,r)=>{
    if(inFootprint(q.x,q.z,area,r))Object.assign(q,findSpace(w,q.x,q.z,r));
  };
  for(const p of Object.values(w.players)){
    if(p.cart)continue; // A parked cart checks the road again on its next tick.
    if(!p.online)clear(p,p.mounted?.6:.4);
    if(p.mounted)Object.assign(p.horse,{x:p.x,z:p.z});
    else clear(p.horse,.65);
  }
  for(const q of [...w.herds,...w.enemies]){clear(q,.65);clear(q.home,.65);}
}

export function finishPart(w,p){
  if(w.tick<p.until)return;
  const {build:id,rank,material,amount}=p.work;
  p.work=null;
  const area=activeBuildings(w).find(b=>b.build===id),q=buildQuote(w,p,id);
  const reason=obstruction(w,area);
  if(reason||siteAt(p)!==q.site||!dry(w,p)||q.rank!==rank||q.cost[material]!==amount||
      !canSpare(p,material,amount)){
    event(w,'miss',p,reason||'Work stopped. You kept your supplies.',p.id);
    return;
  }
  const sites=w.sites??={},first=!sites[id];
  const site=sites[id]??={rank,done:{}};
  p.bag[material]-=amount;
  site.done[material]=amount;
  if(first&&!rank&&!area.passable)clearPlot(w,area);
  const n=Object.keys(site.done).length,total=q.jobs.length;
  // Split the original 16 XP across the work. Only the last part counts
  // as a completed building in story conditions and in the valley history.
  gain(p,Math.floor(16*n/total)-Math.floor(16*(n-1)/total),'build');
  host(w)?.travellers?.built(p,w.tick-p.since);
  if(n<total){
    event(w,'build',area,q.name+' · '+n+'/'+total+' parts fitted',p.id);
    return;
  }
  delete sites[id];
  if(!Object.keys(sites).length)delete w.sites;
  p.stats.build++;
  w.built[id]++;
  recordChange(w,id,w.built[id]);
  event(w,'build',area,q.name+' · Rank '+w.built[id]+' complete',p.id);
}

const object=q=>q&&typeof q==='object'&&!Array.isArray(q);
export function validSites(w){
  if(w.lived!==1)return w.sites===undefined&&!Object.values(w.players).some(p=>p.work&&Object.hasOwn(p.work,'build'));
  if(w.sites!==undefined&&(!object(w.sites)||!Object.keys(w.sites).length))return false;
  for(const [id,s] of Object.entries(w.sites||{})){
    if(!Object.hasOwn(WORKS,id)||!object(s)||Object.keys(s).length!==2||
       s.rank!==w.built[id]||!object(s.done))return false;
    const paid=Object.entries(s.done),cost=WORKS[id].cost;
    if(!paid.length||paid.length>=Object.keys(cost).length||
      !paid.every(([k,n])=>Object.hasOwn(cost,k)&&
        [false,true].some(artisan=>n===buildPrice(cost[k],s.rank,artisan))))return false;
    const [p]=Object.values(w.players);
    const q=p&&buildQuote(w,p,id);
    if(!q||q.today||q.lock)return false;
  }
  const claimed=new Set();
  for(const p of Object.values(w.players)){
    if(!p.work||!Object.hasOwn(p.work,'build'))continue;
    const {build,rank,material,amount}=p.work;
    if(!object(p.work)||Object.keys(p.work).length!==4||typeof build!=='string'||typeof material!=='string')return false;
    const q=buildQuote(w,p,build);
    if(!q||q.lock||q.today||q.rank!==rank||!Object.hasOwn(q.cost,material)||q.cost[material]!==amount||
       !p.online||p.health<=0||p.mounted||p.aboard||p.motion!=='work'||siteAt(p)!==q.site||
       !Number.isSafeInteger(p.since)||p.since<0||p.since>w.tick||!Number.isSafeInteger(p.until)||p.until<=w.tick)return false;
    // Practice may advance while a job is underway. Accept durations in
    // the attainable range, never a shorter or extended client deadline.
    const duration=p.until-p.since;
    const master={training:{skills:{works:{ability:1000}}}};
    if(duration%2||duration<buildSeconds(master,amount)*HZ||duration>buildSeconds({training:{skills:{}}},amount)*HZ)return false;
    const key=build+'/'+material;
    if(claimed.has(key))return false;
    claimed.add(key);
  }
  return true;
}
