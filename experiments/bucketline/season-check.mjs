import assert from 'node:assert/strict';
import { test } from 'node:test';
import { villageState, report } from './community.js';
import { dryBoard, replaySeason, season } from './season.js';
import { save, replay, score, RUIN } from './sim.js';
import { run } from './measure-check.mjs';

const board=(seed,n)=>dryBoard(seed,n,villageState());

test('consecutive seasons do not replay each other one fire later',()=>{
  for (let n=7;n<=40;n++) {
    const a=board(1,n+1), b=board(2,n);
    assert.notDeepEqual([a.heat,a.wind],[b.heat,b.wind]);
  }
});

test('each fire beyond eight adds late heat, preserved in single-fire replay',()=>{
  const pressure=s=>s.sparks.slice(6).flat().reduce((sum,[,h])=>sum+h,0);
  const eighth=pressure(board(1,7));
  for (let n=8;n<=60;n++) {
    const s=board(1,n);
    assert.equal(pressure(s),eighth+n-7);
    assert.ok(s.sparks.flat().every(([,h])=>h>0 && h<RUIN));
    assert.ok(s.sparks.slice(10).every(wave=>!wave.length));
    assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))),s);
  }
  const last=run(board(3,10));
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(last)))),last);
  assert.doesNotThrow(()=>report(last));
});

test('new seasons identify their rules, unknown versions cannot be misplayed',()=>{
  assert.equal(season(1).v,2);
  assert.throws(()=>replaySeason({seed:1,v:3,fires:[]}));
});

test('the season spends one-shot preparations on launch',()=>{
  const log=season(1);
  log.fires.push({moves:run(board(1,0)).moves,choices:[['sit',0],['drill']]});
  assert.deepEqual(replaySeason(log).village.favours,[0]);
  log.fires.push({moves:[],choices:[]});
  const {village,current}=replaySeason(log);
  assert.deepEqual(village.favours,[]);
  assert.equal(village.drill,false);
  assert.equal(current.prep.drill,true);
});

// Captured on round two before the rules changed. All works plus a drill.
test('unversioned seasons still replay with original boards and purchases',()=>{
  const log={seed:1,fires:[
    {moves:[[1,1,2],[5,0,5],[4,3,4],[3,0,2],[0,0,1],[2,0,3],[1,0,2],[4,1,4],[5,3,5],[]],choices:[['well']]},
    {moves:[[1,2,3],[0,0,1],[4,4,5],[3,2,3],[2,0,2],[5,1,2],[4,3,4,'shed'],[0,0,5],[1,1,2],[]],choices:[['tower']]},
    {moves:[[5,3,5],[0,1,4],[4,0,4],[3,2,3],[2,1,2],[1,0,2],[2,3,5],[5,1,4],[0,0,2],[]],choices:[['bell']]},
    {moves:[[3,1,4,'promise'],[1,1,3],[4,3,4],[0,0,2],[2,1,2],[5,3,5],[0,1,3],[1,0,3],[3,1,2],[2,2,4]],choices:[['drill'],['sit',0]]},
    {moves:[[5,1,5],[4,1,3],[3,0,1,'river',3],[0,0,1],[1,0,3,'promise'],[2,2,3],[3,4,5],[0,1,3],[5,0,5],[4,1,2],[1,1,3],[1,1,4]],choices:[]},
  ]};
  const {current,survived}=replaySeason(log);
  assert.equal(survived,5);
  assert.equal(current.seed,5);
  assert.equal(score(current),2214);
});
