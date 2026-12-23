import { utcDay } from '../kit/daily.js';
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
  high:['End a chapter with all six at closeness 3 or more','Bölüm sonunda altı komşuyla da yakınlığın en az 3 olsun'],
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
const triggers=stories.map(rows=>rows.find(([id])=>id)[0]);
const validWin=id=>!!mission(id) || validDay(id) || (Number.isSafeInteger(id) && id>0);
const unique=(list,valid)=>Array.isArray(list)?[...new Set(list.filter(valid))]:[];
export function ledgerState(raw) {
  const c=raw?.chapter;
  const chapter=Number.isInteger(c?.next) && campaign[c.next] && c.next%3 &&
    ['kept','broken','goat'].every(k=>typeof c[k]==='boolean')
    ? {...c} : null;
  const earned=subset(raw?.goals,Object.keys(goals));
  return { ...(raw && typeof raw==='object' && !Array.isArray(raw)?raw:{}),
    goals:earned, chapter, dryBest:count(raw?.dryBest),
    credited:unique(raw?.credited,validWin),
    workWins:unique(raw?.workWins,id=>typeof id==='string' && validWin(id)),
    pending:unique(raw?.pending,k=>typeof k==='string' && Object.hasOwn(goals,k) && !earned.includes(k)),
    townWin:typeof raw?.townWin==='string' && validWin(raw.townWin)?raw.townWin:null,
    dryWin:count(raw?.dryWin),
    days:unique(raw?.days,validDay).sort(),
    book:sites.map(i=>unique(raw?.book?.[i],id=>id==='thanks' || id===triggers[i])),
    visits:sites.map(i=>count(raw?.visits?.[i],3)) };
}
export function streak(l,today=utcDay()) {
  let best=0, current=0, last;
  for (const d of l.days) {
    if (d>today) break;
    const day=Date.parse(d)/86400000;
    current=day===last+1 ? current+1 : 1;
    best=Math.max(best,current);
    last=day;
  }
  return {best,current:Date.parse(today)/86400000-last>1?0:current};
}
// One badge per campaign id, UTC date or Dry season ordinal. Keep completed
// goals in order so winning several together never discards a later one.
function complete(l,key,ok) {
  if (ok && !l.goals.includes(key) && !l.pending.includes(key)) l.pending.push(key);
}
function award(l,win) {
  if (!win || !l.pending.length || l.credited.includes(win)) return;
  l.goals.push(l.pending.shift());
  l.credited.push(win);
}
export function updateBook(l,v,dry=false) {
  const win=dry?l.dryWin:l.townWin;
  for (const [i,p] of v.people.entries()) {
    const trigger=triggers[i];
    for (const id of [trigger,'thanks']) if (p.events[id] && !l.book[i].includes(id)) l.book[i].push(id);
    l.visits[i]=Math.max(l.visits[i],p.events.sit||0);
    complete(l,'stories',win && l.visits[i]===3 && l.book[i].includes(trigger));
  }
  complete(l,'thanks',win && l.book.every(ids=>ids.includes('thanks')));
  complete(l,'built',win && v.works.length===works.length);
  award(l,win);
}
export function creditStars(data,win) {
  const l=data.ledger;
  if (l.goals.includes('stars') || l.pending.includes('stars')) return;
  if (campaign.reduce((n,m)=>n+(data.fires[m.id]?.length||0),0)<30) return;
  complete(l,'stars',true);
  // A save from before the ledger already has ten or more campaign wins.
  if (win===undefined) award(l,campaign.find(m=>data.fires[m.id] && !l.credited.includes(m.id))?.id);
}
export function noteFire(data,s,{facts,refused},survived) {
  const l=data.ledger, won=s.outcome==='won', dry=survived!==undefined;
  const m=mission(s.fireId);
  if (dry) l.dryWin=won ? survived : 0;
  else l.townWin=won ? s.day || m?.id || campaign.find(f=>f.level===s.level)?.id || null : null;
  const win=dry ? l.dryWin : l.townWin;
  if (!won) {
    if (!dry && m) l.chapter=null;
    return;
  }
  const any=id=>facts.some(f=>f[id]);
  if (dry) {
    l.dryBest=Math.max(l.dryBest,survived);
    complete(l,'dry',l.dryBest>=8);
  } else if (s.day) {
    if (!l.days.includes(s.day)) {
      l.days.push(s.day);
      l.days.sort();
    }
    complete(l,'streak',streak(l).best>=3);
  } else if (m) {
    creditStars(data,win);
    // Only a complete ordered chapter counts. A skipped fire ends the attempt.
    if (m.index%3===0) l.chapter={next:m.index,kept:false,broken:false,goat:false};
    if (l.chapter?.next!==m.index) l.chapter=null;
    const c=l.chapter;
    if (c) {
      c.next++;
      for (const id of ['kept','broken','goat']) c[id] ||= any(id);
      if (c.next%3===0) {
        complete(l,'word',c.kept && !c.broken);
        complete(l,'goats',!c.goat);
        complete(l,'high',data.town.people.every(p=>p.standing>=HIGH));
        l.chapter=null;
      }
    }
  }
  complete(l,'full',s.trips && !losses(s));
  complete(l,'assent',!refused);
  complete(l,'rest',!any('collapse'));
  award(l,win);
}
