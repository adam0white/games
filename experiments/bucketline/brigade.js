// Changes owned by one player action. Run inside openSave.update so that an
// evening costs the same even when two tabs still show the old balance.
import { start, works } from './sim.js';
import { earned, mission } from './campaign.js';
import { consume, prepared, report, returnHome, spend } from './community.js';
import { record, checkpoint, checkpointKey } from './progress.js';
import { updateBook, noteFire } from './ledger.js';
import { dryBoard, replaySeason, season } from './season.js';

export const setup=(d,m,seed=d.seed)=>start({fireId:m.id,seed,tool:d.tool,prep:prepared(d.town,seed)});
export function tonight(d,dry) {
  return dry && d.dry ? replaySeason(d.dry) : {village:d.town};
}
export function visit(d,dry,id,i) {
  const {village,over,current}=tonight(d,dry);
  if (dry && (!current?.outcome || over)) return false;
  if (!spend(village,id,i,dry && d.dry.v!==2)) return false;
  if (!dry && works.includes(id) && d.ledger.townWin) {
    d.ledger.workWins.push(d.ledger.townWin);
    village.workEligible=false;
  }
  if (dry) d.dry.fires.at(-1).choices.push(i===undefined?[id]:[id,i]);
  updateBook(d.ledger,village,dry);
  return true;
}
export function launch(d,s) {
  checkpoint(d,s);
  // A daily is played apart from the village. It costs and earns nothing there.
  if (s.day) return;
  d.town.evenings=0;
  d.town.helpers=[];
  if (s.fireId) consume(d.town);
}
export function launchDry(d) {
  if (!d.dry || replaySeason(d.dry).over) {
    d.dry=season(d.drySeed);
    d.drySeed=(d.drySeed+1)>>>0;
  }
  const {village,current,survived}=replaySeason(d.dry);
  if (current && !current.outcome) return current;
  d.dry.fires.push({moves:[],choices:[]});
  return dryBoard(d.dry.seed,survived,village,d.dry.v??1);
}
// Each slot has one writer at a time. A tab that fell behind may resume
// the newer checkpoint. It cannot rewind a turn or settle the fire twice.
export const slot=(d,s,dry)=>dry?d.dry:d[checkpointKey(s)];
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
  const gained=()=>d.ledger.goals.filter(id=>!previous.includes(id));
  if (s.day) {
    // Keep the campaign win that pays for the next building.
    const {townWin}=d.ledger;
    record(d,s,earned(s));
    noteFire(d,s,facts);
    d.ledger.townWin=townWin;
    return {newStories:[],...facts,goals:gained()};
  }
  const {village}=tonight(d,dry);
  const delta=returnHome(village,facts,dry && d.dry.v!==2);
  let gearWon, survived;
  if (dry) {
    d.dry.fires.at(-1).moves=s.moves;
    survived=d.dry.fires.length-Number(s.outcome==='lost');
  } else gearWon=record(d,s,earned(s));
  noteFire(d,s,facts,survived);
  if (!dry && d.ledger.workWins.includes(d.ledger.townWin)) village.workEligible=false;
  const before=d.ledger.book.map(row=>row.length);
  updateBook(d.ledger,village,dry);
  const newStories=before.flatMap((n,i)=>d.ledger.book[i].length>n?[i]:[]);
  return {delta,newStories,...facts,gearWon,survived,goals:gained()};
}
