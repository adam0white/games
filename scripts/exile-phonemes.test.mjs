import { test } from 'node:test';
import assert from 'node:assert/strict';
import { delivery } from '../experiments/exile/frontier/art/articulation.js';

const line='Me. Four.';
const record={
  duration:1.9,
  cues:[[.22,'M'],[.37,'IY',.95],[.56,'sil'],[1.16,'sil'],[1.33,'F'],[1.53,'AO',.76],[1.7,'R']],
};
function speaker(){
  const who={p:{seed:'oda'}};
  return (t,track=record,reduced=false)=>{
    const {active,seal,bite,open,jaw,lip,accent}=delivery(who,{reduced,utterance:{line,time:5+t,start:5,track}});
    return {active,seal,bite,open,jaw,lip,accent};
  };
}

test('A recorded line holds M shut, pauses for breath and meets the teeth on F',()=>{
  const read=speaker();
  for(const t of [.19,.212,.24]){
    const pose=read(t);
    assert.equal(pose.seal,1);
    assert.equal(pose.jaw,0);
    assert.equal(pose.open,0);
  }
  assert.ok(read(.37).lip<-.55);
  for(const t of [.561,.73,.96,1.12]){
    const {seal,bite,open,jaw,lip}=read(t);
    assert.equal(seal+bite+open+jaw+Math.abs(lip),0);
  }
  assert.equal(read(1.33).bite,1);
  assert.ok(read(1.53).open>.45 && read(1.53).lip>.52);
  assert.equal(read(-.01).active,false);
  assert.equal(read(1.901).active,false);
});

test('A new take of the same words, seeking, listening and reduced motion reset the lower face',()=>{
  const read=speaker(),a=read(1.33);
  const other={duration:1.85,cues:[[.25,'M'],[.35,'IY'],[.78,'F'],[.9,'AO'],[1.2,'sil']]};
  assert.ok(a.bite>.95);
  assert.equal(read(1.33,other).bite,0);
  assert.deepEqual(read(1.33),a);
  assert.equal(read(.37,record,true).jaw,0);
  assert.equal(read(.37,record,true).active,false);
  const direct=speaker();
  let hinge=false;
  for(let i=0;i<215;i++){
    const t=i/100,v=direct(t);
    for(const value of [v.jaw,v.open,v.bite,v.seal,v.accent])assert.ok(value>=0&&value<=1);
    if(v.jaw!==v.open)hinge=true;
    assert.deepEqual(read(t),v);
    if(i%3===0)read(1.5);
  }
  assert.ok(hinge,'jaw and lips should not move in lockstep');
});

test('Bad timings never leave a mouth stuck. Silent dialogue is the reference.',()=>{
  for(const cues of [[[.2,'F'],[.1,'M']],[[0,'F']],[[.1,'ZZ']],[[.5,'AO',NaN]],[[.5,'AO'],[2,'P']],[],[null]]){
    const track={duration:1.7,cues};
    const read=speaker(),silent=speaker();
    for(const t of [.18,.44,.9,1.3,2,5])assert.deepEqual(read(t,track),silent(t,null));
  }
});

test('The tongue advances for th, lifts less for l and retracts before a seal or cut',()=>{
  const a={p:{seed:'oda'}},track={duration:1,cues:[[.1,'TH'],[.27,'IY'],[.45,'L'],[.6,'M']]};
  const at=(time,reduced=false)=>delivery(a,{line:'The elm.',time,track,reduced}).tongue;
  assert.equal(at(.1),1);
  assert.equal(at(.45),.45);
  assert.equal(at(.27)+at(.6)+at(.1,true)+at(1),0);
  let peak=0;
  for(let t=0;t<1;t+=1/30)peak=Math.max(peak,delivery(a,{line:'Fifth.',time:t}).tongue);
  assert.equal(peak,1);
});

test('A recorded question looks up during its last word, even before another sentence',()=>{
  const track={duration:2.5,questions:[.67],
    cues:[[.19,'F'],[.41,'AO'],[.62,'R'],[.75,'sil'],[1.19,'sil'],[1.28,'M'],[1.45,'IY'],[1.7,'sil']]};
  const a={p:{seed:'oda'}};
  const read=(time,reduced=false)=>delivery(a,{reduced,utterance:{line:'Four? Me.',time:4+time,start:4,track}});
  assert.equal(read(.1).ask,0);
  assert.equal(read(.67).ask,1);
  assert.equal(read(.67,true).ask,0);
  assert.ok(read(1.28).seal===1&&read(1.28).ask<.6);
  assert.equal(read(1.9).ask,0);
  assert.equal(read(.67).ask,1,'seeking keeps the question on the clip clock');
});

test('Only explicit, valid question times change a recorded look',()=>{
  const cues=[[.33,'M'],[.56,'IY'],[.8,'sil'],[1.65,'M'],[1.88,'IY']];
  for(const questions of [undefined,null,{},[],[NaN],[0],[2],[.58,.4],[.58,.58],[.58,,1.8],['.58']]){
    const track={duration:2,cues,questions},a={p:{seed:'mara'}};
    const read=time=>delivery(a,{line:'Me? Me?',time,track});
    assert.equal(read(.33).seal,1);
    assert.equal(read(.58).ask,0);
  }
  const track={duration:2,cues,questions:[.58,1.85]},a={p:{seed:'mara'}};
  for(const time of [.58,1.85])assert.equal(delivery(a,{line:'Me? Me?',time,track}).ask,1);
});
