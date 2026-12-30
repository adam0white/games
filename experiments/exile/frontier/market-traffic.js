// Both the stall and News read the same public trip. A consignment is
// visible only to its sender, even on a host with the other seats present.
import { caravanAt } from './economy.js';
import { clockAt } from './mechanics.js';
import { PLACES, siteAt } from './valley.js';
import { GOODS } from './progress.js';
import { cast } from './story/people.js';
import { gone, unavailable } from './absence.js';
import { wakeAt } from './attendance.js';

const place=site=>PLACES[site].name;
const good=key=>GOODS[key].name.toLowerCase();
const ticket=(w,p)=>w.caravan.consignments.find(o=>o.id===p.id);

export function wagonKey(w,p){
  if(gone(w,'drover'))return ['closed'];
  const c=w.caravan;
  if(c.resting)return ['resting'];
  if(c.arrived)return ['arrived',c.recalled];
  const {to,returning,stranded,halt,securing}=caravanAt(w);
  return [to,returning,stranded,halt?.now,securing,ticket(w,p)?.price];
}

export function deliveryReport(w,p){
  const r=p.wagonReceipt;
  if(!r||r.day<w.day-1)return;
  if(r.closed)return {day:r.day,title:'Wagon service closed',
    text:'The drover died. You have 1 '+good(r.key)+' back in your pack. No payment.'};
  if(r.resting)return {day:r.day,title:'Wagon trip cancelled',
    text:'The drover had to stop. You have 1 '+good(r.key)+' back in your pack. No payment.'};
  const to=r.key==='wool'?'mill':'hill';
  return {day:r.day,title:r.paid?'Your wagon reached '+place(to):'Your wagon turned back',
    text:r.paid?'You received '+r.paid+' crowns for 1 '+good(r.key)+'.':
      'The driver put 1 '+good(r.key)+' back in your pack. No payment.'};
}

export function wagonReport(w,p){
  if(gone(w,'drover'))return {title:'Wagon service closed',text:'The drover died.'};
  const q=w.caravan,from=q.route[0],to=q.route.at(-1);
  if(q.resting)return {title:'Wagon trip cancelled',text:'The drover had to stop. Check again at dawn.'};
  const load=q.count+' '+good(q.key);
  if(q.arrived)return q.recalled?
    {title:'The wagon turned back',text:'The ford closed. The wagon returned to '+place(from)+'.'}:
    {title:'A wagon reached '+place(to),text:q.count?load+' from '+place(from)+'.':'It came from '+place(from)+'.'};
  const pos=caravanAt(w),sent=ticket(w,p);
  if(pos.returning)return {
    title:'Wagon returning to '+place(from),site:from,weight:sent?89:33,
    text:sent?'You get 1 '+good(q.key)+' back in your pack on arrival. No payment.':
      'The ford closed. The driver is taking the load home.',
  };
  const pay=sent?'You sent 1 '+good(q.key)+' for '+sent.price+' crowns on delivery. ':'';
  if(pos.stranded)return {
    title:'Wagon stuck at King’s Ford',site:'falls',weight:sent?95:66,
    text:pay+'Bring 1 rope to the wagon before 01:00 or it will turn back.',
  };
  const cargo=q.count?load+' from '+place(from)+'. ':'';
  const {halt,securing}=pos;
  if(halt?.now||securing){
    const site=securing?'falls':halt.site;
    return {title:'Wagon stopped at '+place(site),site,weight:sent?79:33,
      text:(pay||cargo)+'Leaves at '+clockAt(w,securing??halt.until)+' for '+place(to)+'.'};
  }
  const plan=halt?'Rest at '+place(halt.site)+' '+clockAt(w,halt.from)+'–'+clockAt(w,halt.until)+'.':'';
  return {
    title:'A wagon for '+place(to),site:to,weight:sent?79:33,
    text:(pay||cargo)+(halt?.site===pos.to?plan:'Next stop · '+place(pos.to)+'.'+(plan?' '+plan:'')),
  };
}

// Only the camp can report whether the cart claim has to wait. A worker
// can stop to sleep or rest on the road without returning to the post.
export function openingWait(w,p){
  if(p.story.opening||siteAt(p)!=='camp'||gone(w,'mara'))return '';
  if(unavailable(w,'mara'))return 'Mara is resting. Visit the campfire later.';
  if(w.postTraffic?.mara?.point)return 'Ask Mara about the wreck when she returns.';
  return wakeAt(w,'mara')?'Mara is asleep. Visit the campfire later.':'';
}

export function localErrand(w,p,site){
  if(!site||!w.postTraffic)return;
  const worker=cast(p.story).find(c=>c.site===site);
  const q=worker&&w.postTraffic[worker.id];
  if(!q||gone(w,worker.id))return;
  const {name,id}=worker,need=good(w.residents[id].need);
  if(q.point){
    const item=q.point.freight;
    const text=q.action==='seek'?name+' went to fetch '+need+'.':
      q.action==='glean'?name+' went to gather barley. Someone else may reach the patch first.':
      q.action==='bring'?name+(item?' is bringing back '+good(item)+'.':' is coming back empty-handed.'):
      name+' is still away.';
    return {id,away:true,title:'Supply run for '+place(site),text};
  }
  if(!q.supplied&&!q.report)return;
  return {id,title:name+' returned to '+place(site),
    text:q.supplied?name+' brought 1 '+need+' from '+place(q.supplied)+'.':name+' said “'+q.report+'”'};
}
