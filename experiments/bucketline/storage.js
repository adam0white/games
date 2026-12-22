import { readJson, writeJson } from '../kit/save.js';
import { prefix, restore } from './progress.js';
import { replay } from './sim.js';
import { memories } from './stories.js';

const KEY='bucketline:brigade';
const union=(a=[],b=[])=>[...new Set([...a,...b])];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function mergeTown(a,b,spent) {
  const town={...b,...a,works:union(a.works,b.works)};
  town.drill ||= b.drill && !spent.some(p=>p.drill);
  for (const k of ['favours','covers','restored','debt'])
    town[k]=union(a[k],b[k].filter(i=>!spent.some(p=>p[k]?.includes(i))));
  town.debt=town.debt.filter(i=>!town.restored.includes(i));
  town.people=a.people.map((p,i)=>{
    const other=b.people[i], events={...other.events,...p.events};
    for (const k of Object.keys(memories))
      if (other.events[k]) events[k]=Math.max(p.events[k]??0,other.events[k]);
    return {...other,...p,events,last:p.last||other.last};
  });
  return town;
}

// Round one omits prep on Resume. Restore it only on the same line of
// play, and check that every added order is legal with the original rules.
function extension(a,b,finished=false) {
  if (!a || !b) return;
  if (a.prep && !b.prep) {
    b={...b,prep:a.prep};
    try {
      const state=replay(b);
      if (finished && !state.outcome) return;
    } catch { return; }
  }
  if (!a.prep && b.prep) a={...a,prep:b.prep};
  if (prefix(a,b)) return {...b,...a,moves:b.moves};
}

// Only the writer can spend. Older snapshots can add earnings, but never
// refund a launch or a purchase. First-build and round-one pages don't
// increment revision, even when they play additional turns.
function reconcile(a,b) {
  const d={...b,...a,revision:Math.max(a.revision,b.revision)};
  for (const [current,last] of [['current','last'],['dailyCurrent','last'],['campaignCurrent','campaignLast']]) {
    d[last]??=b[last];
    const active=a[current], incoming=b[current];
    if (incoming) {
      if (active) d[current]=extension(active,incoming)??active;
      else d[current]=extension(incoming,a[last],true) ? null : incoming;
    } else if (active && !prefix(b[last],a[last])) {
      const end=extension(active,b[last],true);
      if (end) { d[last]=end; d[current]=null; }
    }
  }
  for (const k of ['unlocked','seed','drySeed']) d[k]=Math.max(a[k],b[k]);
  d.best={...b.best};
  for (const [id,n] of Object.entries(a.best)) d.best[id]=Math.max(b.best[id]??n,n);
  d.fires={...b.fires,...a.fires};
  for (const [id,row] of Object.entries(a.fires))
    if (Array.isArray(row) && Array.isArray(b.fires[id])) d.fires[id]=union(row,b.fires[id]);
  if (a.seenRules || b.seenRules) d.seenRules=union(a.seenRules,b.seenRules);
  const spent=[a.campaignCurrent,a.campaignLast].filter(s=>s?.prep?.v===2 &&
    a.revision>b.revision && !prefix(b.campaignCurrent,s) && !prefix(b.campaignLast,s));
  d.town=mergeTown(a.town,b.town,spent.map(s=>s.prep));
  const l=d.ledger={...b.ledger,...a.ledger,dryBest:Math.max(a.ledger.dryBest,b.ledger.dryBest)};
  for (const k of ['goals','pending','credited','workWins','days']) l[k]=union(l[k],b.ledger[k]);
  l.book=l.book.map((row,i)=>union(row,b.ledger.book[i]));
  l.visits=l.visits.map((n,i)=>Math.max(n,b.ledger.visits[i]));
  if (b.revision>=a.revision) {
    d.town.evenings=Math.max(a.town.evenings,b.town.evenings);
    d.town.helpers=union(a.town.helpers,b.town.helpers);
    for (const k of ['look','motion','sound','tool']) if (k in b) d[k]=b[k];
    l.chapter ??= b.ledger.chapter;
    l.townWin ??= b.ledger.townWin;
    l.dryWin=Math.max(l.dryWin,b.ledger.dryWin);
  }
  return d;
}

export function openSave(defaults,prefs,auto,onError,owner) {
  const clean=raw=>restore(raw,defaults,prefs);
  const read=()=>clean(auto ? null : readJson(KEY));
  const data=owner.active?read():clean(null);
  function replace(next) {
    for (const k of Object.keys(data)) delete data[k];
    Object.assign(data,next);
  }
  function update(change) {
    if (!owner.active) return false;
    const disk=auto?null:read();
    let repair=false;
    if (disk && !same(data,disk)) {
      // Without either API another current page can still spend.
      const fresh=!owner.exclusive && disk.revision>data.revision ? disk : clean(reconcile(data,disk));
      repair=!same(fresh,disk);
      replace(fresh);
    }
    const applied=change && change(data)!==false;
    if (owner.active && (applied || repair)) {
      data.revision++;
      if (!auto && !writeJson(KEY,data)) onError();
    }
    return applied;
  }
  const refresh=()=>update();
  if (!auto) addEventListener('storage',event=>{ if (event.key===KEY && event.newValue) refresh(); });
  return {data,update,refresh,reload:()=>replace(read())};
}
