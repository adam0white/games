// Changes owned by one player action. Run inside openSave.update so that an
// evening costs the same even when two tabs still show the old balance.
import { start } from './sim.js';
import { earned, mission } from './campaign.js';
import { prepared, report, returnHome, spend } from './community.js';
import { record, checkpoint } from './progress.js';
import { updateBook, noteFire } from './ledger.js';
import { dryBoard, replaySeason, season } from './season.js';

export const setup=(d,m,seed=d.seed)=>start({fireId:m.id,seed,tool:d.tool,prep:prepared(d.town,seed)});
export function tonight(d,dry) {
  return dry && d.dry ? replaySeason(d.dry) : {village:d.town};
}
export function visit(d,dry,id,i) {
  const {village,over,current}=tonight(d,dry);
  if (dry && (!current?.outcome || over)) return false;
  if (!spend(village,id,i)) return false;
  if (dry) d.dry.fires.at(-1).choices.push(i===undefined?[id]:[id,i]);
  updateBook(d.ledger,village);
  return true;
}
export function launch(d,s) {
  checkpoint(d,s);
  d.town.evenings=0;
  d.town.helpers=[];
  if (s.fireId) d.town.drill=false;
}
export function launchDry(d) {
  if (!d.dry || replaySeason(d.dry).over) {
    d.dry=season(d.drySeed);
    d.drySeed=(d.drySeed+1)>>>0;
  }
  const {village,current,survived}=replaySeason(d.dry);
  if (current && !current.outcome) return current;
  d.dry.fires.push({moves:[],choices:[]});
  return dryBoard(d.dry.seed,survived,village);
}
// Each slot has one writer at a time. A tab that fell behind may resume
// the newer checkpoint. It cannot rewind a turn or settle the fire twice.
export const slot=(d,s,dry)=>dry?d.dry:s.fireId?d.campaignCurrent:d.current;
export const stamp=(d,s,dry)=>JSON.stringify(slot(d,s,dry)??null);

export function advance(d,s,dry) {
  if (s.fireId && s.turn===1)
    d.seenRules=[...new Set([...(d.seenRules??[]),...mission(s.fireId).rules])];
  if (!s.outcome) {
    if (dry) d.dry.fires.at(-1).moves=s.moves;
    else checkpoint(d,s);
    return {};
  }
  const facts=report(s);
  const previous=d.ledger.goals.slice();
  const {village}=tonight(d,dry);
  const drill=village.drill;
  const delta=returnHome(village,facts);
  if (s.day) village.drill=drill;
  let gearWon, survived;
  if (dry) {
    d.dry.fires.at(-1).moves=s.moves;
    survived=d.dry.fires.length-Number(s.outcome==='lost');
  } else gearWon=record(d,s,earned(s));
  const before=d.ledger.book.map(row=>row.length);
  updateBook(d.ledger,village);
  const newStories=before.flatMap((n,i)=>d.ledger.book[i].length>n?[i]:[]);
  noteFire(d,s,facts,survived);
  return {delta,newStories,...facts,gearWon,survived,goals:d.ledger.goals.filter(id=>!previous.includes(id))};
}
