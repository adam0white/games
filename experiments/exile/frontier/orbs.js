// Expeditions yield real fittings. A household can set each one once.
// The fitting and the last four bills of sale stay with the physical object.
import { itemSpec, funds, debit } from './progress.js';
import { siteAt, PLACES } from './valley.js';

export const ORBS={
  mine:{name:'Cinder orb',slot:'hand',part:'grip',text:'The counterweight halves wear on a tool or weapon.',source:'Cinder Deep'},
  ruins:{name:'Heron orb',slot:'body',part:'coat',text:'The clasp holds a second lining. Adds 10 warmth.',source:'Under Eastwatch'},
  almanac:{name:'Meridian orb',slot:'back',part:'cloak',text:'The survey badge reduces each coach fare by one crown.',source:'Needle Gate'},
};
export const socketCost={glass:1,iron:1};
export function orbFor(p,g){
  if(g.orb)return null;
  const slot=itemSpec(g).slot;
  return Object.keys(ORBS).find(k=>ORBS[k].slot===slot&&p.artifacts.includes(k)&&!p.fittings[k])||null;
}
export function fit(w,p,id,key){
  const item=p.gear.find(g=>g.id===id);
  if(!item||!Object.hasOwn(ORBS,key)||orbFor(p,item)!==key)return 'That fitting is unavailable.';
  const site=siteAt(p);
  if(!['mine','camp'].includes(site))return 'Take the piece to Greywood or Cinder Mine.';
  if(!funds(p.bag,socketCost))return 'Bring one river glass and one iron.';
  debit(p.bag,socketCost);
  item.orb={key,day:w.day,by:p.id};
  p.fittings[key]=id;
  p.stats.craft++;
}
export function sales(item){
  return (item.bills||[]).map(b=>'Day '+b.day+' · '+PLACES[b.site].name+' · '+b.seller+' to '+b.buyer+' for '+b.coin+' crowns');
}
export function transfer(w,item,p,seller,offer){
  const log=item.bills??=[];
  log.unshift({day:w.day,site:offer.site,seller:seller.title,buyer:p.title,coin:offer.amount});
  if(log.length>4)log.pop();
  p.gear.push(item);
}
export function validLedger(w,sites){
  const used=new Map();
  const party=Object.values(w.players);
  for(const p of party){
    if(!p.fittings||typeof p.fittings!=='object'||Array.isArray(p.fittings))return false;
    const items=p.gear.slice();
    for(const o of w.offers)if(o.owner===p.id&&o.piece)items.push(o.piece);
    if(items.length>24)return false;
    for(const item of items){
      if(used.has(item.id))return false;
      used.set(item.id,item);
      let day=w.day;
      if(item.bills!==undefined){
        if(!Array.isArray(item.bills)||item.bills.length>4)return false;
        for(const bill of item.bills){
          if(typeof bill?.seller!=='string'||typeof bill.buyer!=='string'||!sites.includes(bill.site)||
            !Number.isInteger(bill.day)||bill.day>day||bill.day<item.day||
            !Number.isInteger(bill.coin)||bill.coin<1||bill.coin>100)return false;
          day=bill.day;
        }
      }
      const orb=item.orb;
      if(orb!==undefined){
        if(!orb||typeof orb.by!=='string'||!Object.hasOwn(w.players,orb.by)||typeof orb.key!=='string'||!Object.hasOwn(ORBS,orb.key)||
          ORBS[orb.key].slot!==itemSpec(item).slot||w.players[orb.by].fittings?.[orb.key]!==item.id||
          !Number.isSafeInteger(orb.day)||orb.day<item.day||orb.day>w.day)return false;
        if(orb.half!==undefined&&(orb.key!=='mine'||typeof orb.half!=='boolean'))return false;
      }
    }
  }
  return party.every(p=>Object.entries(p.fittings).every(([key,id])=>{
    const orb=used.get(id)?.orb;
    return orb?.by===p.id&&orb.key===key&&p.artifacts.includes(key);
  }));
}
