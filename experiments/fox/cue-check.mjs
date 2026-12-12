// Sample the displayed prompts, guide geometry and knock at 60 Hz. Do not
// use a precomputed solution for any release or read the scored events.
import assert from 'node:assert/strict';
import {roster} from './test-roster.mjs';
import {wind} from './jobs/moon/lesson.js';
import {words as B} from './jobs/bird/text.js';
import {words as T} from './jobs/bite/text.js';
import {player as jaw} from './jobs/bite/hands.js';
import {arrows} from './jobs/call/score.js';
import {words as S} from './jobs/street/text.js';
import {primary} from './jobs/street/street.js';
import {guide} from './jobs/answer/score.js';
import {words as H} from './jobs/towns/text.js';
import {player as follow} from './jobs/night/players.js';
import {words as N} from './jobs/night/text.js';
const lead = follow(0,0,0), move = jaw(18,0);
const bots={
 moon:(s,g)=>({x:.5-wind(g.set,g.t+1)/10,down:g.t<g.set.third}),
 bird:(s,g,c)=>({x:g.lead,down:c.line!==B.lift}),
 bite:(s,g,c)=>({...move(s),down:!g.requireUp&&g.lift===null&&c.flag!==T.lift}),
 lamp:(s,g)=>({...g.lead,down:true}),
 call:(s,g)=>g.phase==='ready'?{key:'start'}:g.next?.when===g.tickCount?{key:arrows[g.next.lane]}:{},
 street:(s,g,c)=>g.phase==='ready'?{...primary(g),down:true}:{...g.target,down:c.hand===S.press||g.grip&&c.hand!==S.lift},
 answer:(s,g)=>{const a=guide(g);return a?.sweep?{x:a.x,y:a.light,down:true}:{}},
 towns:(s,g,c)=>g.phase==='ready'?{down:true}:c.leftCue===H.tap||c.rightCue===H.tap?{x:c.leftCue===H.tap?.25:.75,y:.78,down:true}:{},
 night:(s,g,c)=>g.phase==='count'?{...g.hand,down:c.hint!==N.lift}:lead(s)
};
const measures=['release','rhythm','close','framing','entrances','pace','timing','continuity','timing'];
const rows=[];
for(const seed of [12,37,103])for(let n=1;n<=9;n++){
 const j=roster.get(n),id=j.meta.id,s=j.create({seed,set:n===1?{tale:2}:j.sets(seed,1),mode:'take'});
 for(let k=0;k<18000&&!s.done();k++){const g=s.view();s.step(bots[id](s,g,j.captions?.(g)))}
 const r=s.result(), measure=measures[n-1];
 rows.push({seed,id,measure,score:Math.round(100*r.parts[measure]),seconds:Math.round(r.seconds),passed:r.passed});
}
// Archived observation from this driver on 0.10.0, before changing
// either timing path. Collect the worst of the same three seeds now.
const baseline=[100,82,98,98,98,92,100,100,97];
console.table(measures.map((measure,i)=>{
 const id=roster.get(i+1).meta.id;
 const samples=rows.filter(r=>r.id===id);
 return {id,measure,before:baseline[i],after:Math.min(...samples.map(r=>r.score)),
   seconds:samples.map(r=>r.seconds).join('/')};
}));
assert.ok(rows.every(r=>r.passed && r.score>=90));
