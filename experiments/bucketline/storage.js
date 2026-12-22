import { readJson, writeJson } from '../kit/save.js';
import { restore } from './progress.js';
import { campaign } from './campaign.js';

const KEY='bucketline:brigade';
// A v1 tab writes its entire open-time snapshot, including stale copies of
// fields it knows nothing about. Its current/last belong to the old game.
// Keep the newer campaign and merge earned records from either direction.
function prefix(a,b) {
  return a && b && a.seed===b.seed && a.day===b.day && a.level===b.level && a.tool===b.tool &&
    a.moves.length<=b.moves.length && a.moves.every((m,i)=>JSON.stringify(m)===JSON.stringify(b.moves[i]));
}
function reconcile(newer,old) {
  const d={...old,...newer};
  if (old.last && (!newer.last || prefix(newer.current,old.last))) d.last=old.last;
  if (old.current && !prefix(old.current,newer.current) && !prefix(old.current,newer.last)) d.current=old.current;
  if (!old.current && prefix(newer.current,old.last)) d.current=null;
  for (const k of ['unlocked','seed']) d[k]=Math.max(newer[k],old[k]);
  d.best={...old.best};
  for (const [id,n] of Object.entries(newer.best)) d.best[id]=Math.max(old.best[id]??n,n);
  d.fires={...old.fires};
  for (const {id} of campaign) if (newer.fires[id]) {
    d.fires[id]=[...new Set([...newer.fires[id],...old.fires[id]??[]])];
  }
  d.seenRules=[...new Set([...(old.seenRules||[]),...(newer.seenRules||[])])];
  return d;
}

export function openSave(defaults,prefs,auto,onError) {
  const clean=raw=>restore(raw,defaults,prefs);
  const read=()=>clean(readJson(KEY));
  const data=auto?clean(null):read();
  function refresh(prior=data) {
    if (auto) return;
    const disk=read();
    const latest=prior.revision>data.revision ? prior : data;
    const stale=latest.revision>disk.revision;
    const fresh=stale ? clean(reconcile(latest,disk)) : disk;
    for (const k of Object.keys(data)) if (!(k in fresh)) delete data[k];
    Object.assign(data,fresh);
    return stale;
  }
  function write() {
    data.revision++;
    if (!auto && !writeJson(KEY,data)) onError();
  }
  if (!auto) addEventListener('storage',event=>{
    if (event.key!==KEY || !event.newValue) return;
    let prior;
    try { prior=clean(JSON.parse(event.oldValue)); } catch { prior=data; }
    if (refresh(prior)) write();
  });
  function update(change) {
    const repair=refresh();
    const applied=change(data)!==false;
    if (applied || repair) write();
    return applied;
  }
  return {data,update,refresh};
}
