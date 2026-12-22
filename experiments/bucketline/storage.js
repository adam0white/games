import { readJson, writeJson } from '../kit/save.js';
import { prefix, restore } from './progress.js';
import { memories } from './stories.js';

const KEY='bucketline:brigade';
const union=(a=[],b=[])=>[...new Set([...a,...b])];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function mergeTown(a,b,spent) {
  const town={...b,...a,works:union(a.works,b.works)};
  // A stale pre-launch village must not refund the checkpoint's preparations.
  town.drill ||= b.drill && !spent.some(p=>p.drill);
  for (const k of ['favours','covers','restored','debt']) {
    town[k]=union(a[k],b[k].filter(i=>!spent.some(p=>p[k]?.includes(i))));
  }
  town.debt=town.debt.filter(i=>!town.restored.includes(i));
  town.people=a.people.map((p,i)=>{
    const other=b.people[i], events={...other.events,...p.events};
    for (const k of Object.keys(memories)) {
      if (other.events[k]) events[k]=Math.max(p.events[k]??0,other.events[k]);
    }
    return {...other,...p,events,last:p.last||other.last};
  });
  return town;
}

function mergeLedger(a,b) {
  const ledger={...b,...a,dryBest:Math.max(a.dryBest,b.dryBest)};
  for (const k of ['goals','pending','credited','workWins','days']) ledger[k]=union(a[k],b[k]);
  ledger.book=a.book.map((row,i)=>union(row,b.book[i]));
  ledger.visits=a.visits.map((n,i)=>Math.max(n,b.visits[i]));
  return ledger;
}

// A v1 tab writes its entire open-time snapshot. An equal or older revision may still
// contain real moves, but only a matching continuation can replace a checkpoint.
function reconcile(newer,old) {
  const d={...old,...newer};
  if (newer.revision===old.revision) {
    for (const k of ['look','motion','sound','tool']) if (k in old) d[k]=old[k];
  }
  for (const [current,last] of [['current','last'],['dailyCurrent','last'],['campaignCurrent','campaignLast']]) {
    const active=newer[current], incoming=old[current];
    if (active) {
      if (prefix(active,incoming)) d[current]={...incoming,...active,moves:incoming.moves};
      else if (!incoming && prefix(active,old[last]) && !prefix(old[last],newer[last])) {
        d[last]={...old[last],...active,moves:old[last].moves};
        d[current]=null;
      }
    } else if (incoming) {
      d[current]=prefix(incoming,newer[last]) ? null : incoming;
    }
    if (!d[last] && old[last]) d[last]=old[last];
  }
  // An old Resume can remove prep without changing the revision or orders.
  if (newer.revision===old.revision) {
    for (const key of ['campaignCurrent','campaignLast']) {
      const a=d[key], b=old[key];
      if (a && !a.prep && b?.prep && prefix({...a,prep:b.prep},b)) d[key]=b;
    }
  }
  for (const k of ['unlocked','seed','drySeed']) d[k]=Math.max(newer[k],old[k]);
  d.best={...old.best};
  for (const [id,n] of Object.entries(newer.best)) d.best[id]=Math.max(old.best[id]??n,n);
  d.fires={...old.fires,...newer.fires};
  for (const id of Object.keys(newer.fires)) {
    if (Array.isArray(newer.fires[id]) && Array.isArray(old.fires[id]))
      d.fires[id]=union(newer.fires[id],old.fires[id]);
  }
  if (newer.seenRules || old.seenRules) d.seenRules=union(newer.seenRules,old.seenRules);
  const spent=[newer.campaignCurrent,newer.campaignLast].filter(s=>s?.prep?.v===2 &&
    newer.revision>old.revision && !prefix(old.campaignCurrent,s) && !prefix(old.campaignLast,s));
  d.town=mergeTown(newer.town,old.town,spent.map(s=>s.prep));
  d.ledger=mergeLedger(newer.ledger,old.ledger);
  if (newer.revision===old.revision) {
    d.ledger.chapter ??= old.ledger.chapter;
    d.ledger.townWin ??= old.ledger.townWin;
    d.ledger.dryWin=Math.max(newer.ledger.dryWin,old.ledger.dryWin);
  }
  return d;
}

export function openSave(defaults,prefs,auto,onError) {
  const clean=raw=>restore(raw,defaults,prefs);
  const read=()=>clean(readJson(KEY));
  const data=auto?clean(null):read();
  function sync(prior=data) {
    if (auto) return false;
    const disk=read();
    let known=prior.revision>data.revision ? prior : data;
    if (prior!==data && prior.revision===data.revision && !same(prior,data))
      known=clean(reconcile(data,prior));
    const fresh=known.revision>=disk.revision && !same(known,disk)
      ? clean(reconcile(known,disk)) : disk;
    for (const k of Object.keys(data)) if (!(k in fresh)) delete data[k];
    Object.assign(data,fresh);
    return fresh!==disk && !same(fresh,disk);
  }
  function write() {
    data.revision++;
    if (!auto && !writeJson(KEY,data)) onError();
  }
  function refresh(prior) {
    if (sync(prior)) write();
  }
  if (!auto) addEventListener('storage',event=>{
    if (event.key!==KEY || !event.newValue) return;
    let prior;
    try { prior=clean(JSON.parse(event.oldValue)); } catch { prior=data; }
    refresh(prior);
  });
  function update(change) {
    const repair=sync();
    const applied=change(data)!==false;
    if (applied || repair) write();
    return applied;
  }
  return {data,update,refresh};
}
