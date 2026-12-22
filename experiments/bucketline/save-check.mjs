import assert from 'node:assert/strict';
import test from 'node:test';
import { consume, prepared } from './community.js';
import { openSave } from './storage.js';
import { restore, checkpoint, record } from './progress.js';
import { start, play, save } from './sim.js';

const key='bucketline:brigade';
const read=raw=>restore({v:1,...raw},{},{});
const store=raw=>JSON.stringify({v:1,...raw});

// A stale page writes its whole opening snapshot, including any revision
// it inherited. Cover both the storage event and a read before the next write.
function reconcile(newer,stale,notify=true) {
  let disk=store({revision:7,...newer}), onStorage;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>k===key?disk:null,
    setItem(k,value) { assert.equal(k,key); disk=value; },
  }});
  globalThis.addEventListener=(type,fn)=>{ if(type==='storage') onStorage=fn; };
  const {refresh}=openSave({},{},false,assert.fail);
  const oldValue=disk;
  disk=store(stale);
  if (notify) onStorage({key,oldValue,newValue:disk});
  else refresh();
  return JSON.parse(disk);
}

test('a stale Dusk setting cannot replace an active daily with an unrelated village',()=>{
  const daily=save(play(start({day:'2027-01-01'}),[]));
  const village=save(play(start(),[]));
  const d=reconcile({current:daily},{current:village,look:'dusk'});
  assert.deepEqual(d.dailyCurrent,daily);
  assert.deepEqual(d.current,village);
});

const fire=start({fireId:'buckets'}), first=play(fire,[]), second=play(first,[]);
let end=second;
while (!end.outcome) end=play(end,[]);

test('round one may advance a matching checkpoint even without a storage event',()=>{
  const d=reconcile({campaignCurrent:save(first)},{campaignCurrent:save(second)},false);
  assert.deepEqual(d.campaignCurrent,save(second));
  const settled=reconcile(d,{campaignCurrent:null,campaignLast:save(end)});
  assert.deepEqual(settled.campaignLast,save(end));
  assert.equal(settled.campaignCurrent,null);
  assert.equal(reconcile(settled,{campaignCurrent:save(second)}).campaignCurrent,null);
});

test('ignore divergent orders, different missions, preparations and shorter snapshots',()=>{
  const campaignCurrent=save(first);
  const other=play(fire,[0,0,1]);
  const prep={works:['well'],shift:0,ruin:-1,drill:false};
  for (const old of [save(fire),save(play(other,[])),{...save(second),fireId:'pasture'},{...save(second),prep}]) {
    assert.deepEqual(reconcile({campaignCurrent},{campaignCurrent:old}).campaignCurrent,campaignCurrent);
  }
});

test('malformed seeds cannot crash restore or erase valid progress',()=>{
  for (const seed of [{toString:'bad'},'2',-1,1.5,2**32,null]) {
    const d=read({seed,campaignCurrent:save(first)});
    assert.equal(d.seed,1);
    assert.deepEqual(d.campaignCurrent,save(first));
  }
  for (const seed of [0,0xffffffff]) assert.equal(read({seed}).seed,seed);
});

const extra={future:{nested:42}};
test('retain unknown town and person fields while validating known fields',()=>{
  const town={...extra,people:[{...extra,standing:50,events:{...extra,safe:-1}}]};
  const d=read({town});
  assert.deepEqual(d.town.future,extra.future);
  assert.deepEqual(d.town.people[0].future,extra.future);
  assert.deepEqual(d.town.people[0].events,extra);
  assert.equal(d.town.people[0].standing,2);
  assert.deepEqual(read(JSON.parse(JSON.stringify(d))),d);
});

test('retain unknown ledger and chapter fields',()=>{
  const chapter={next:1,kept:false,broken:false,goat:false,...extra};
  const d=read({ledger:{...extra,chapter}});
  assert.deepEqual(d.ledger.future,extra.future);
  assert.deepEqual(d.ledger.chapter,chapter);
});

test('carry checkpoint and preparation extras to the settled replay',()=>{
  const prep={works:['well'],shift:0,ruin:-1,drill:false};
  const opening=start({fireId:'buckets',prep});
  const annotated=s=>({...save(s),...extra,prep:{...s.prep,...extra}});
  const d=read({campaignCurrent:annotated(opening)});
  assert.deepEqual(d.campaignCurrent,annotated(opening));
  let s=play(opening,[]);
  checkpoint(d,s);
  assert.deepEqual(d.campaignCurrent,annotated(s));
  while (!s.outcome) s=play(s,[]);
  record(d,s,[]);
  assert.deepEqual(read(d).campaignLast,annotated(s));
});

test('a copied last replay cannot settle an active retry',()=>{
  const retry={current:save(play(start(),[]))};
  let done=play(start(),[]);
  while (!done.outcome) done=play(done,[]);
  const last=save(done);
  assert.deepEqual(reconcile({...retry,last},{last}).current,retry.current);
});

test('migration keeps the longer matching campaign prefix in either slot',()=>{
  const campaignCurrent=save(first);
  const migrated=read({campaignCurrent,current:save(second)});
  assert.equal(migrated.current,null);
  assert.deepEqual(migrated.campaignCurrent,save(second));
  const later=read({current:save(first),campaignCurrent:save(second)});
  assert.deepEqual(later.campaignCurrent,save(second));
});

test('preparation key order does not split a matching campaign',()=>{
  const a={shift:0,drill:false,works:['well'],ruin:-1};
  const b={works:['well'],ruin:-1,drill:false,shift:0};
  const d=reconcile({campaignCurrent:{...save(first),prep:a}},{campaignCurrent:{...save(second),prep:b}});
  assert.deepEqual(d.campaignCurrent.moves,second.moves);
});

test('a malformed fire id cannot move a daily into the campaign slot',()=>{
  const current=save(start({day:'2027-01-01'}));
  const d=read({current:{...current,fireId:'buckets'}});
  assert.ok(!d.campaignCurrent);
  assert.deepEqual(d.dailyCurrent,current);
  assert.equal(d.current,null);
});

for (const notify of [true,false]) test('round one strips drill and well at revision 2 on '+(notify?'storage':'refresh'),()=>{
  const prep={v:2,shift:1,works:['well'],drill:true,ruin:-1,favours:[],covers:[],debt:[],restored:[]};
  const campaignCurrent=save(play(start({fireId:'oath',seed:3,prep}),[0,0,5,'promise']));
  const {prep:removed,...stripped}=campaignCurrent;
  const known={revision:2,campaignCurrent,town:{works:['well']}};
  const repaired=reconcile(known,{...known,campaignCurrent:stripped},notify);
  assert.deepEqual(repaired.campaignCurrent,campaignCurrent);
  assert.equal(repaired.revision,3);
});

for (const revision of [6,7]) test('merge progress in both directions at revision '+revision,()=>{
  const newer={unlocked:2,best:{oath:2300},fires:{oath:['kept']},
    town:{works:['well'],drill:true,people:[{events:{sit:2,spare:1}}]},
    ledger:{goals:['assent'],credited:['oath'],pending:['word'],days:['2027-01-02'],book:[['spare']],visits:[2]}};
  const old={revision,unlocked:1,best:{oath:2200,pass:2100},fires:{oath:['trust:2']},
    town:{works:['tower'],covers:[3],people:[{events:{sit:1,thanks:1}}]},
    ledger:{goals:['rest'],credited:['pass'],pending:['assent'],dryBest:8,days:['2027-01-01'],book:[['thanks']],visits:[1,3]}};
  const d=reconcile(newer,old);
  assert.equal(d.unlocked,2);
  assert.deepEqual(d.best,{oath:2300,pass:2100});
  assert.deepEqual(d.fires.oath,['kept','trust:2']);
  assert.deepEqual(d.town.works,['well','tower']);
  assert.ok(d.town.drill);
  assert.deepEqual(d.town.covers,[3]);
  assert.deepEqual(d.town.people[0].events,{sit:2,spare:1,thanks:1});
  assert.deepEqual(new Set(d.ledger.goals),new Set(['assent','rest']));
  assert.deepEqual(new Set(d.ledger.credited),new Set(['oath','pass']));
  assert.deepEqual(d.ledger.pending,['word']);
  assert.equal(d.ledger.dryBest,8);
  assert.deepEqual(d.ledger.days,['2027-01-01','2027-01-02']);
  assert.deepEqual(new Set(d.ledger.book[0]),new Set(['spare','thanks']));
  assert.deepEqual(d.ledger.visits.slice(0,2),[2,3]);
});

test('a merge preserves excess commitments without exceeding two per launch',()=>{
  const d=reconcile({town:{covers:[2,4]}},{revision:7,town:{drill:true,favours:[3]}});
  const first=prepared(d.town,1);
  assert.ok(first.drill);
  assert.deepEqual(first.favours,[3]);
  assert.deepEqual(first.covers,[]);
  consume(d.town);
  const next=prepared(read(d).town,2);
  assert.deepEqual(next.covers,[2,4]);
  assert.ok(!next.drill);
  assert.deepEqual(next.favours,[]);
});

test('an old village cannot refund a spent drill or discard a separate repair',()=>{
  const prep={v:2,shift:0,works:[],drill:true,ruin:-1,favours:[],covers:[],debt:[],restored:[]};
  const campaignCurrent=save(start({fireId:'buckets',prep}));
  const d=reconcile({campaignCurrent},{revision:6,town:{drill:true,covers:[3]}});
  assert.equal(d.town.drill,false);
  assert.deepEqual(d.town.covers,[3]);
});

test('a preference alone does not trigger a write at an equal revision',()=>{
  const d=reconcile({look:'dawn'},{revision:7,look:'dusk'});
  assert.equal(d.revision,7);
  assert.equal(d.look,'dusk');
});

test('an equal-revision disk copy may carry the only prepared checkpoint',()=>{
  const ready=save(start({fireId:'buckets',prep:{drill:true,works:['well']}}));
  const {prep,...stripped}=ready;
  const d=reconcile({campaignCurrent:stripped},{revision:7,campaignCurrent:ready});
  assert.deepEqual(d.campaignCurrent,ready);
});

test('an equal-revision merge also retains chapter progress and dry records',()=>{
  const chapter={next:2,kept:true,broken:false,goat:false};
  const dry={v:2,seed:1,fires:[{moves:[[]],choices:[]}]};
  const d=reconcile({ledger:{days:['2027-02-01']}},{revision:7,ledger:{chapter,dryWin:4,townWin:'oath'},dry,drySeed:2});
  assert.deepEqual(d.ledger.chapter,chapter);
  assert.equal(d.ledger.dryWin,4);
  assert.equal(d.ledger.townWin,'oath');
  assert.deepEqual(d.dry,dry);
  assert.equal(d.drySeed,2);
});
