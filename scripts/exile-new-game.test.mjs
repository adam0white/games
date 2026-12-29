import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, choose, move, replay, newGamePlus } from '../experiments/exile/hf/playback.js';
import { agrees, exported, readJourney } from '../experiments/exile/frontier/record.js';
import { restore } from '../experiments/exile/frontier/simulation.js';

const pause=async()=>{};
const start={seed:44,difficulty:'hearth',lived:true};
const again={seed:23,difficulty:'road',lived:true};

test('Only a finished family account can start a new valley with a custom',async()=>{
  const s=settle({...start,custom:'seam'}),{w}=s;
  assert.equal(w.custom,undefined);
  const before=JSON.stringify(w);
  for(const id of ['seam','tell','bundle','__proto__','vault',null]){
    assert.throws(()=>newGamePlus(s,again,id));
    assert.equal(JSON.stringify(w),before);
  }
  assert.throws(()=>restore(JSON.stringify({...w,custom:'vault'})));
  const f=settle({...start,lived:false});
  assert.throws(()=>restore(JSON.stringify({...f.w,custom:'tell'})));
});

test('A new checksum, invented source or display repair cannot award New Game+',async()=>{
  const source=settle(start),target=settle(again);
  await choose(source,{kind:'mount'},pause);
  move(source,13,{x:.1,z:.2});
  move(target,12,{x:.3,z:.4});
  const w={...target.w,custom:'seam'};
  const boundary=[-1,start.seed,start.difficulty,13,source.record.look,1,'seam'];
  const proof=[...source.record.moves,boundary,...target.record.moves];
  const make=rows=>({...target.record,moves:rows});
  for(const rows of [target.record.moves,proof]){
    for(const recover of [false,true]){
      await assert.rejects(async()=>{
        const forged=exported(w,make(rows));
        await replay(readJourney(forged,{recover}),pause,{recover});
      },/do not agree|No save was replaced|was not earned/);
    }
  }
  // Even a syntactically correct, fully replayable first trip is insufficient.
  await assert.rejects(replay({w,record:make(proof)},pause),/not earned/);
  for(const [key,value] of [[1,-1],[2,'fake'],[3,10],[4,{}],[5,2],[6,'wool']]){
    const copy=structuredClone(proof);
    copy[2][key]=value;
    assert.throws(()=>readJourney(exported(w,make(copy))),/do not agree/);
  }
  const roundtrip=await replay(readJourney(exported(source.w,source.record)),pause);
  assert(agrees(JSON.parse(JSON.stringify(source.w)),JSON.parse(JSON.stringify(roundtrip.w))));
});
