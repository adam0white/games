import { readJson, writeJson } from '../kit/save.js';
import { prefix, restore } from './progress.js';
import { campaign } from './campaign.js';

const KEY='bucketline:brigade';
// A v1 tab writes its entire open-time snapshot. A lower revision may still
// contain real moves, but only a matching continuation can replace a checkpoint.
function reconcile(newer,old) {
  const d={...old,...newer};
  for (const [current,last] of [['current','last'],['campaignCurrent','campaignLast']]) {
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
  for (const k of ['unlocked','seed']) d[k]=Math.max(newer[k],old[k]);
  d.best={...old.best};
  for (const [id,n] of Object.entries(newer.best)) d.best[id]=Math.max(old.best[id]??n,n);
  d.fires={...old.fires,...newer.fires};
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
