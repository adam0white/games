import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roster} from './test-roster.mjs';
import {fingerY,pictureHeight,touchPoint,gripMark} from './hands.js';
import {page,through} from './harness.mjs';
import {radius} from './jobs/moon/theatre.js';
import {windSign} from './signals.js';
import {passage} from './passage.js';
import {firstClock} from './copy.js';

const clock=firstClock({copy:{path:Array(1651),answer:30},current:{peak:550},set:{first:1500,knocks:[1500,1554,1608]}}).slice(44,257);
const jumps=clock.slice(1).map((t,i)=>t-clock[i]);
assert.equal(jumps.filter(n=>n!==1).length,1);
assert.ok(jumps[54]>1 && jumps.slice(-157).every(n=>n===1));
console.log('PASS first telling · real time on both sides of one cut');

// Conservatively extend each box to cover the whole row and everything
// above it. Test fingers with a 20 px radius, only while touching.
function bottom(n,g,w,h) {
  switch(n) {
    case 1:return .37*h+1.56*radius(w,h);
    case 2:return (g.height-g.rise)*h+1.9*Math.min(w*.093,h*.102);
    case 3:return g.head.y*h+2*Math.min(.145*w,.149*h);
    case 4:return g.lead.y*h+36;
    case 5:return .455*h;
    case 6:return g.target.y*h+40;
    case 7:return g.f.y*h+22;
    case 8:return h;
    case 9:return g.head.y*h+Math.min(.18*w,.13*h);
  }
}
const rows=[];
for(const [w,full] of [[320,568],[390,844],[414,725]]) {
  const h=full-94, row={w};
  for(const [n,job] of [...roster].sort(([a],[b])=>a-b)) {
    const options={mode:'take',seed:12,set:n===1?{tale:1,lead:true}:job.sets(12,1),inherit:{}};
    const sim=job.create(options);
    let touches=0,overlap=0,bad=0,contact;
    for(let i=0;i<18000 && !sim.done();i++) {
      const input=job.bots.careful(sim);
      const target=gripMark(job,sim.view());
      if(target) assert.ok(target.x>=0 && target.x<=1 && target.y>=0 && target.y<=1,job.meta.id+' grip '+JSON.stringify(target));
      if(input.down) {
        const edge=bottom(n,sim.view(),w,h*pictureHeight(n));
        const y=h*fingerY(n,input.y??.5,w/h);
        assert.ok(y>0 && y<=h && Number.isFinite(edge),job.meta.id+' '+[edge,y]);
        if(n>=3)assert.ok(y-20>=h*pictureHeight(n),job.meta.id+' finger covers a label');
        touches++;
        if(y-20<edge)overlap++;
        const obscuringTouch=h*(n===1?.37:0);
        if(obscuringTouch-20<edge)bad++;
      }
      // Send the physical contact back through the same projection as
      // pointer input. A safe point that cannot play the job fails too.
      const motion={...input,aspect:w/h};
      if(n>1 && (input.down || contact)){
        contact??={};
        const x=n===5?.5+((input.x??.5)-.5)*Math.min(1,h/w):input.x??.5;
        const y=fingerY(n,input.y??.5,w/h);
        Object.assign(motion,touchPoint(n,x,y,contact));
        if(!input.down)contact=null;
      }
      sim.step(motion);
    }
    assert.ok(sim.done() && sim.result().passed && touches>0);
    assert.ok(overlap/touches<=.1,job.meta.id+' '+overlap+'/'+touches);
    assert.ok(bad/touches>.1);
    row[job.meta.id]=(100*overlap/touches).toFixed(2);
  }
  rows.push(row);
}
console.table(rows);
console.log('PASS occlusion · 9 competent hands × 3 phones, percentage of held samples');
const css=readFileSync(new URL('./style.css',import.meta.url),'utf8');
for(const id of ['caption','line','cues','tip','inheritance','bankGuide','remaining','handle']) {
  assert.match(css,new RegExp(':is\\([^)]*#'+id+'[,)]([^{}]*)\\{pointer-events:none!important'));
}
for(const [w,h] of [[320,568],[414,725]]){
  const p=await page(w,h);
  p.click('begin');through(p);
  const stage=p.get('stage');
  for(const y of [.06,.21,.33,.64,.79,.93]){
    p.event('down',w*.43,stage,h*y);
    p.frames(3);
    assert.equal(stage.held,1);
    p.event('move',w*.59,stage,h*y);
    p.frames(5);
    p.event('cancel',w*.59,stage,h*y);
    assert.equal(stage.held,null);
    assert.ok(p.state().scene.path.length);
    for(const n of [3,4,6,7,9]){
      const start={};
      const from=touchPoint(n,.4,y,start),to=touchPoint(n,.6,y-.04,start);
      assert.ok(to.x>from.x && to.y<from.y);
    }
  }
  p.click('pauseTake');p.click('leave');assert.ok(!p.get('title').hidden);
  p.click('begin');p.frames(310);
  p.click('pauseTake');assert.ok(!p.get('leave').hidden);p.click('back');
}
const moon=roster.get(1),set=tale=>moon.create({mode:'take',seed:12,set:{tale,lead:true}}).view().set;
for(const i of [1,2,3]){
  const s=set(i),g=s.gusts[0];
  assert.ok(g.rise>set(4).gusts[0].rise);
  for(let t=Math.max(1,g.at-36);t<s.gusts[1].at-36;t++)assert.equal(Math.sign(windSign(s,t)),Math.sign(g.size));
}
console.log('PASS caption CSS, six drag heights, pause exit and slow announced gusts');
const bird=roster.get(2),options={mode:'take',seed:12,inherit:{},set:bird.sets(12,1)};
const player=bird.create(options),replay=passage(bird,options),samples=[];
for(let i=0;!player.done() && i<18000;i++){
  const move=bird.bots.still(player);
  player.step(move);
  const g=player.view();replay.log(move,g);samples.push([g.t,g.bird,g.height]);
}
const clip=replay.excerpt();
assert.ok(!player.result().passed && clip.at>=clip.from && clip.at<clip.from+300);
for(let k=0;k<2;k++){
  clip.reset();
  for(let i=0;i<300;i++){
    const g=clip.step();
    assert.deepEqual([g.t,g.bird,g.height],samples[clip.from+i]);
  }
}
console.log('PASS Bird five-second replay twice matches the original 300 poses');
