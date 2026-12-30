import assert from 'node:assert/strict';
import test from 'node:test';
import * as prior from '../experiments/exile/hf/engine.js';
import * as workshop from '../experiments/exile/hf/engine-5.2.js';
import * as today from '../experiments/exile/hf/engine-5.3.1.js';
import { fresh, learning, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { settle, choose, move, replay } from '../experiments/exile/hf/playback.js';
import { interval, unit } from '../experiments/exile/hf/ensemble-cast.js';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { exported, readJourney, passages } from '../experiments/exile/frontier/record.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { practiceBook } from '../experiments/exile/frontier/practice-book.js';
import { finish, founder } from './exile-coat-fixture.mjs';

const view=w=>forSeat(w,'p1').players.p1;
const controls={x:.1};
const idle=async()=>{};
function assertClock(w,version){
  const {post,extra,travellers}=snapshot(w);
  for(const row of [post,extra.civilians,extra.road,...Object.values(travellers)]){
    assert.equal(row.copy.engine.package,'@adam0white/human-framework@'+version);
  }
}

test('A 2.2 household and a 2.3 household keep every private clock on their own build',()=>{
  assert.deepEqual(prior.DEFAULT_NORMS,workshop.DEFAULT_NORMS);
  assert.deepEqual(workshop.DEFAULT_NORMS,today.DEFAULT_NORMS);
  const earlier=settle({seed:4,lived:true}),current=settle({seed:4,...learning});
  const a=snapshot(earlier.w),b=snapshot(current.w);
  assert.equal(a.format,'alder-host/1+travellers');
  assert.equal(b.format,'alder-host/1+learning');
  assert.throws(()=>reopen({...a,format:b.format}),/original traveller records/);
  for(const key of ['post','extra','travellers']){
    assert.throws(()=>reopen({...a,[key]:b[key]}),/unsupported-archive/);
    assert.throws(()=>reopen({...b,[key]:a[key]}),/unsupported-archive/);
  }
  assert.throws(()=>restore(JSON.stringify({...earlier.w,hf:'future'})));
  for(const game of [current,earlier]){
    game.w=reopen(snapshot(game.w));
    move(game,interval,controls);
  }
  assertClock(earlier.w,'5.1.3');
  assertClock(current.w,'5.2.0');
  assert.equal(view(earlier.w).lastPractice,undefined);
  assert.deepEqual(view(current.w).lastPractice,{trail:30});
  assert.doesNotMatch(practiceBook(view(current.w)),/last gain/,'the first lesson repeats the totals');
});

test('Only settled work contributes minutes. Opening a file or a partial window cannot repeat the lesson',async()=>{
  const s=settle({seed:258,difficulty:'hearth',...fresh}),w=s.w;
  assert.ok((await choose(s,{kind:'feed',grain:3})).ok);
  move(s,interval-1,controls);
  assert.equal(view(w).lastPractice,undefined);
  const restored=reopen(snapshot(w));
  move(s,1,controls);
  tick(restored,{p1:{...controls,z:0,yaw:0}});
  assert.deepEqual(snapshot(restored),snapshot(w));
  const row=snapshot(w).travellers.p1;
  const actor=today.restoreRunCopy(row.copy).value;
  const enquiry=today.inspect(actor,{perspective:{kind:'person',observer:'p1'},people:['p1'],select:['skills']});
  const work=enquiry.value.people[0].parts[0].value.filter(r=>r.practicedMs);
  assert.deepEqual(row.h.lesson,Object.fromEntries(work.map(r=>[r.id,r.practicedMs])));
  assert.deepEqual(view(w).lastPractice,{care:16,trail:14});
  move(s,interval,controls);
  const paid=view(w);
  assert.deepEqual(paid.lastPractice,{trail:30});
  assert.equal(paid.training.skills.trail.minutes,44);
  assert.match(practiceBook(paid),/Walking<\/b><span>44 min<span class="lastPractice"> · last gain 30 min/);
  move(s,interval,{});
  const raw=exported(w,s.record);
  assert.doesNotMatch(raw,/lastPractice|practicedMsDelta|hf-run-copy/);
  const back=await replay(readJourney(raw),idle);
  assert.deepEqual(snapshot(back.w),snapshot(w));
  assert.deepEqual(view(back.w).lastPractice,paid.lastPractice);
  const falseClaim=snapshot(w);
  falseClaim.travellers.p1.h.lesson={trail:interval*unit,care:1};
  assert.throws(()=>reopen(falseClaim),/traveller practice/);
  falseClaim.travellers.p1.h.lesson={sea:1};
  assert.throws(()=>reopen(falseClaim),/traveller practice/);
  const forged=JSON.parse(falseClaim.world);
  forged.players.p1.lastPractice={trade:30};
  assert.throws(()=>restore(JSON.stringify(forged)));
});

test('The owner sees a receipt once, the companion sees none, a successor starts without one',()=>{
  const s=settle({seed:258,difficulty:'hearth',...fresh}),w=s.w,p=w.players.p1;
  addPlayer(w,'p2');
  const stream=downlink('p2',forSeat),receive=receiver();
  receive(stream.state(w));
  move(s,interval,controls);
  const update=stream.state(w);
  assert.doesNotMatch(JSON.stringify(update),/lastPractice|practicedMsDelta|evidenceId/);
  assert.equal(receive(update).players.p1.lastPractice,undefined);
  assert.deepEqual(view(w).lastPractice,{trail:30});
  const prior=view(w);
  prior.lastPractice.trail=99;
  assert.deepEqual(view(w).lastPractice,{trail:30},'the display cannot change the lesson');
  founder(w,p);
  finish(w,p,'home','apprentice plan sign');
  assert.equal(p.story.generation,2);
  assert.equal(view(w).lastPractice,undefined);
  assert.deepEqual(p.training.skills,{});
  assert.equal(snapshot(w).travellers.p1.copy.engine.package,'@adam0white/human-framework@5.3.1');
});

test('An inherited file can cross the 5.2 boundary once. It cannot reverse or choose an unknown engine',()=>{
  const child=settle({seed:77,...learning});
  const old=[-1,2,'road',1,child.record.look,1,'seam'];
  const current=[...old,'5.2.0'];
  const read=(rows,hf='5.2.0')=>passages({...child.w,hf,custom:'seam'},{
    ...child.record,moves:rows.flatMap(row=>[[1,0,0,0,0],row]),
  });
  assert.deepEqual(read([old,current]).parts.map(part=>part.hf),[undefined,'5.2.0','5.2.0']);
  assert.throws(()=>read([current,old]));
  assert.throws(()=>read([current],null));
  assert.throws(()=>read([[...old,'future']]));
  assert.throws(()=>read([[...current,'extra']]));
});
