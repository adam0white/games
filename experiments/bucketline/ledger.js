import { campaign, mission } from './campaign.js';
import { sites, works, losses } from './sim.js';
import { HIGH, subset, count } from './community.js';
import { stories } from './stories.js';

export const ranks=[
  [0,'Bucket hand','Kovacı'],[3,'Pump keeper','Kuyucu'],[6,'Watch leader','Nöbetçi başı'],
  [9,'Brigade captain','İtfaiye kaptanı'],[12,'Village chief','Köy reisi'],
];
export const rank=l=>ranks.findLast(([n])=>l.goals.length>=n);
export const goals={
  assent:['Win with no refused orders','Hiçbir emrin reddedilmeden kazan'],
  word:['Keep a promise and break none in a chapter','Bir bölümde söz ver ve her sözünü tut'],
  goats:['Lose no goat in a chapter with goats','Keçili bir bölümde hiç keçi kaybetme'],
  high:['End a chapter with all six at 3 or more','Bölüm sonunda altı komşunun da güveni en az 3 olsun'],
  streak:['Win three daily fires in a row','Üç gün üst üste günün yangınını kazan'],
  dry:['Survive eight fires in Dry season','Kurak mevsimde sekiz yangın atlat'],
  thanks:['Thank all six neighbours','Altı komşuya da teşekkür et'],
  stories:['Hear all four parts of one story','Bir öykünün dört parçasını da dinle'],
  built:['Finish all three village works together','Aynı köyde üç işi de bitir'],
  rest:['Win without anyone running out of energy','Kimsenin gücü tükenmeden kazan'],
  full:['Win a river relay and save all six homes in the same fire','Aynı yangında nehir zincirini tamamla ve altı evi de kurtar'],
  stars:['Earn 30 campaign stars','Yangınlarda 30 yıldız kazan'],
};
const validDay=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
export function ledgerState(raw) {
  const c=raw?.chapter;
  const chapter=Number.isInteger(c?.next) && campaign[c.next] && c.next%3 &&
    ['kept','broken','goat'].every(k=>typeof c[k]==='boolean')
    ? {next:c.next,kept:c.kept,broken:c.broken,goat:c.goat} : null;
  return { goals:subset(raw?.goals,Object.keys(goals)), chapter, dryBest:count(raw?.dryBest),
    days:Array.isArray(raw?.days)?[...new Set(raw.days.filter(validDay))].sort():[],
    book:sites.map(i=>subset(raw?.book?.[i],['thanks',...stories[i].map(([key])=>key).filter(Boolean)])),
    visits:sites.map(i=>count(raw?.visits?.[i],3)) };
}
export function streak(l,today) {
  let best=0, current=0, last;
  for (const d of l.days) {
    const day=Date.parse(d)/86400000;
    current=day===last+1 ? current+1 : 1;
    best=Math.max(best,current);
    last=day;
  }
  return {best,current:Date.parse(today)/86400000-last>1?0:current};
}
function grant(l,key,ok) {
  if (ok && !l.goals.includes(key)) l.goals.push(key);
}
export function updateBook(l,v) {
  for (const [i,p] of v.people.entries()) {
    const trigger=stories[i].find(([id])=>id)[0];
    for (const id of [trigger,'thanks']) if (p.events[id] && !l.book[i].includes(id)) l.book[i].push(id);
    l.visits[i]=Math.max(l.visits[i],p.events.sit||0);
    grant(l,'stories',l.visits[i]===3 && l.book[i].includes(trigger));
  }
  grant(l,'thanks',l.book.every(ids=>ids.includes('thanks')));
  grant(l,'built',v.works.length===works.length);
}
export function creditStars(data) {
  grant(data.ledger,'stars',campaign.reduce((n,m)=>n+(data.fires[m.id]?.length||0),0)>=30);
}
export function noteFire(data,s,{facts,refused},survived) {
  const l=data.ledger, won=s.outcome==='won';
  const any=id=>facts.some(f=>f[id]);
  grant(l,'assent',won && !refused);
  grant(l,'rest',won && !any('collapse'));
  grant(l,'full',won && s.trips && !losses(s));
  creditStars(data);
  if (survived!==undefined) {
    l.dryBest=Math.max(l.dryBest,survived);
    grant(l,'dry',l.dryBest>=8);
    return;
  }
  if (s.day && won && !l.days.includes(s.day)) {
    l.days.push(s.day);
    l.days.sort();
    grant(l,'streak',streak(l,s.day).best>=3);
  }
  const m=mission(s.fireId);
  if (!m) return;
  // Only a complete ordered chapter counts. A loss or a skipped fire ends the attempt.
  if (!won || m.index%3 && l.chapter?.next!==m.index) { l.chapter=null; return; }
  if (m.index%3===0) l.chapter={kept:false,broken:false,goat:false};
  const c=l.chapter;
  c.next=m.index+1;
  for (const id of ['kept','broken','goat']) c[id] ||= any(id);
  if (c.next%3===0) {
    grant(l,'word',c.kept && !c.broken);
    grant(l,'goats',!c.goat);
    grant(l,'high',data.town.people.every(p=>p.standing>=HIGH));
    l.chapter=null;
  }
}
