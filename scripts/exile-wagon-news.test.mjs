import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, learning, openValley, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { host } from '../experiments/exile/hf/roles.js';
import { rememberExperience, practiceConsensus } from '../experiments/exile/hf/residents.js';

const models=s=>s.practices.find(q=>q.action==='share')?.examples.map(e=>e.model)??[];
const sharing=s=>practiceConsensus(s,'share').standing;
const pending=w=>Object.values(snapshot(w).post.h.inbox);

for(const pair of [['mara','ivo'],['ivo','mara']])test('A wagon carries both examples from '+pair.join(' and '),()=>{
  for(const rules of [learning,fresh]){
    const w=openValley({...rules,seed:2,difficulty:'hearth'});
    addPlayer(w,'p1');
    let summary=w.residents.nell.life;
    for(const [n,model] of pair.entries()){
      const report={kind:'example',action:'share',model,endorsement:1,credibility:.8};
      // The wagon assigns increasing evidence numbers, in encounter order.
      const source='nell-'+(51+n);
      summary=rememberExperience(summary,0,source,report);
      host(w).hear('nell',source,report);
      host(w).hear('nell',source,report);
    }
    const q=reopen(snapshot(w));
    const expected=rules===learning?pair.slice(-1):pair;
    assert.deepEqual(models(summary),pair);
    assert.deepEqual(pending(q).map(row=>row.experience.model),expected);
    assert.doesNotMatch(JSON.stringify(forSeat(q,'p1')),/nell-5[12]|evidenceId/);
    for(const room of [w,q]){
      tick(room);
      const {people}=JSON.parse(snapshot(room).post.copy.body).current;
      const memory=people.nell.experience;
      assert.deepEqual(models(memory),expected);
      assert.equal(sharing(memory),rules===learning?'individual':sharing(summary));
      assert.deepEqual(models(people.ren.experience),[]);
      assert.deepEqual(pending(room),[]);
    }
    assert.deepEqual(snapshot(w),snapshot(q));
  }
});
