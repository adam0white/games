// A pair of wild jays, six places to plant. Only transitions and tending
// change the shared record. The flight path and growth are derived locally.
// Call advanceOrchard every four ticks and at dawn, including after sleep.
import { hour, HZ, fail, pass } from './mechanics.js';
import { roll } from './valley.js';
import { jaySites } from './nature-sites.js';
import { JAY_DROP, JAY_RETURN, JAY_ALARM } from './nature-flight.js';
export { jaySites };
export { jayPose } from './nature-flight.js';

export function createOrchard(seed){
  const orchard={};
  for(const site of jaySites()){
    orchard[site.id]={stage:'roost',since:0,abort:0,
      slot:Math.floor(roll(seed,site.id,'acorn')*3),beds:[null,null,null]};
  }
  return orchard;
}

const raining=w=>w.weather==='rain'||w.weather==='storm';
const sprouted=b=>b.day+(b.wet?1:2);
export const oakAge=(w,b)=>w.day-sprouted(b);
export function oakStage(w,b){
  if(!b)return 'bare';
  const age=oakAge(w,b);
  return age<0?'guarded':age<2?'saplings':'trees';
}
export function oakWood(w,b){
  return oakStage(w,b)==='trees'&&(!b.last||w.day>=b.last+2);
}
export function orchardReport(w){
  const counts={guarded:0,saplings:0,trees:0};
  for(const s of jaySites()){
    const grove=w.orchard?.[s.id];
    if(grove)for(const b of grove.beds)if(b)counts[oakStage(w,b)]++;
  }
  return counts;
}

function change(w,g,stage,abort=0){
  g.stage=stage;
  g.abort=abort;
  g.since=w.tick;
}
const foot=p=>p.online&&p.health>0&&!p.mounted&&!p.swimming&&!p.sailing&&!p.aboard;
const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<=r*r;
function visit(w,site,plot){
  let seen=false;
  for(const id in w.players){
    const p=w.players[id];
    if(!p.online||p.health<=0||!near(p,site,15))continue;
    const loud=p.speed>=5.1||p.mounted||p.attack;
    if(loud&&(near(p,site,11)||near(p,plot,7))||near(p,plot,p.speed>.05?2.5:1.8))return -1;
    if(!loud&&foot(p))seen=true;
  }
  return seen?1:0;
}

export function advanceOrchard(w){
  const h=hour(w),active=h>=5.5&&h<19.75&&w.weather!=='storm';
  for(const site of jaySites()){
    const g=w.orchard[site.id];
    // Rain through the first dawn speeds germination. Dew alone takes
    // two mornings. Later rain cannot change an established tree's age.
    if(raining(w))for(const b of g.beds)if(b&&!b.wet&&w.day<=b.day+1)b.wet=true;
    if(g.stage==='cache'||g.beds[g.slot])continue;
    const elapsed=w.tick-g.since;
    if(g.stage==='alarm'){
      if(elapsed>=JAY_ALARM*HZ)change(w,g,'roost');
      continue;
    }
    if(g.stage==='forage'&&elapsed>=JAY_DROP*HZ){
      if(elapsed>=JAY_RETURN*HZ)change(w,g,'cache');
      continue;
    }
    if(g.stage==='roost'&&(!active||elapsed<2.4*HZ))continue;
    const observer=visit(w,site,site.plots[g.slot]);
    if(g.stage==='roost'){
      if(observer===1)change(w,g,'forage');
      else if(observer===-1)change(w,g,'alarm');
    }else if(!active||observer!==1)change(w,g,'alarm',elapsed);
  }
}

export function jayPrompt(w,p){
  if(!foot(p)||p.until>w.tick||p.block||p.work)return null;
  for(const site of jaySites()){
    if(!near(p,site,9))continue;
    const g=w.orchard?.[site.id];
    if(!g)continue;
    for(let i=0;i<3;i++){
      const plot=site.plots[i];
      if(!near(p,plot,2.1))continue;
      if(g.stage==='cache'&&g.slot===i)
        return {...plot,kind:'guard',label:'Guard the acorn with fallen twigs'};
      if(oakWood(w,g.beds[i]))
        return {...plot,kind:'gather',label:'Gather fallen oak branches'};
    }
  }
  return null;
}

// Validate again at handoff. A second arrival sees the new stage before
// any inventory credit. The caller owns rewards, events and experience.
export function tendOrchard(w,p,id){
  const action=jayPrompt(w,p);
  if(!action||action.id!==id)return fail('Come closer to the disturbed moss or fallen branches on foot.');
  for(const site of jaySites()){
    const slot=site.plots.findIndex(q=>q.id===id);
    if(slot===-1)continue;
    const g=w.orchard[site.id];
    if(action.kind==='gather'){
      g.beds[slot].last=w.day;
      return pass('Fallen oak branches · 2 wood. More may fall in two days.',{reward:'wood',amount:2});
    }
    g.beds[slot]={day:w.day,wet:raining(w),last:0};
    // Advance clockwise. Full groves have no free slot and stay at roost.
    for(let i=1;i<3;i++){
      const next=(slot+i)%3;
      if(!g.beds[next]){g.slot=next;break;}
    }
    change(w,g,'roost');
    return pass('Acorn sheltered · 1 herb from the moss. Rain or two mornings of dew will bring a shoot.',{reward:'herb',amount:1});
  }
  return fail('No acorn here.');
}

const record=(o,n)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===n;
const nat=x=>Number.isSafeInteger(x)&&x>=0;
export function validOrchard(w){
  if(!record(w.orchard,2))return false;
  for(const site of jaySites()){
    const g=w.orchard[site.id];
    if(!record(g,5)||!['roost','forage','cache','alarm'].includes(g.stage)||
       !nat(g.since)||g.since>w.tick||!nat(g.abort)||g.abort>=HZ*JAY_DROP||
       g.stage!=='alarm'&&g.abort!==0||g.abort>g.since||!nat(g.slot)||g.slot>=3||
       !Array.isArray(g.beds)||g.beds.length!==3)return false;
    if(g.beds[g.slot]&&(g.stage!=='roost'||g.beds.includes(null)))return false;
    for(const b of g.beds){
      if(b===null)continue;
      if(!record(b,3)||!nat(b.day)||b.day<1||b.day>w.day||typeof b.wet!=='boolean'||
          !nat(b.last)||b.last>w.day||b.last!==0&&b.last<sprouted(b)+2)return false;
    }
  }
  return true;
}
