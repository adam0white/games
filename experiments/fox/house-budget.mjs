// Model the reserved tracks independently. shots.mjs measures actual CSS and glyphs.
import assert from 'node:assert/strict';
import {readPage} from './attention.mjs';
import {watch} from './harness.mjs';
import {number,income} from './frame.js';
import {words as W} from './text.js';
import {view,act,step,resetQuote,restore} from './sim.js';
import {list} from './test-roster.mjs';
import {newcomer,ordinary,strong,critic} from './newcomer.mjs';

const sizes=[[320,568],[390,844],[414,725],[1222,883],[1280,720]];
const names=['wicks','cloth','seats'];
const overlap=(a,b)=>a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y+b.h && b.y<a.y+a.h;
function checkBoxes(rects,w,h) {
  const seen=[];
  for(const [name,r] of Object.entries(rects)){
    assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=w && r.y+r.h<=h,name+' clipped');
    for(const [k,b] of seen) assert.ok(!overlap(r,b),name+' overlaps '+k);
    seen.push([name,r]);
  }
}
function tracks([w,h]){
  const width=Math.min(w-12,800),cols=3,header=55;
  const unit=(width-10)/6.1,rects={};
  let x=0;
  for(const [i,scale] of [1.05,1,.95,.95,1.1,1.05].entries()){
    assert.ok(unit*scale>=44);
    rects[i]={x,y:h-51,w:unit*scale,h:46};x+=unit*scale+2;
  }
  for(let i=0;i<4;i++)rects['mark'+i]={x:i*(width+3)/4,y:h-95,w:(width-9)/4,h:44};
  const cell=(width-16-6*(cols-1))/cols;
  for(let i=0;i<9;i++){
    const start=i;
    rects['slot'+i]={x:8+(cell+6)*(start%cols),y:8+16*Math.floor(start/cols),w:cell,h:15};
    assert.ok(rects['slot'+i].y+15<=header+5);
  }
  checkBoxes(rects,w,h);
  return {w,h,lines:Math.ceil(9/cols),header,footer:95,controls:0,words:0};
}
export function budget(){
  const rows=sizes.map(tracks);
  const seen=new Set();
  let frames=0;
  function page(get,paint,observed){
    if(get('returnChart').open || get('theatre').dataset.house!=='stage'||get('house').hidden||!get('paper').hidden||get('sheet').open||get('drawer').open)return;
    frames++;
    const page=observed?.buttons?observed:readPage(get,paint);
    // Four named page marks are buttons as of 0.32.
    const marks=get('marks').hidden?0:get('marks').children.filter(b=>!b.hidden).length;
    assert.ok(marks<=4 && page.buttons.length-marks<=16,page.buttons.join(' '));
    assert.ok(!get('climb').hidden && get('climb').textContent);
    assert.ok(!get('playNext').hidden && get('playNext').classList.contains('primary'));
    for(const row of rows){
      row.controls=Math.max(row.controls,page.buttons.length);
      row.words=Math.max(row.words,page.words);

    }
  }
  let weeks=0;
  const reached=new Set();
  function week(s){
    if(!s.completed)return;
    const v=view(s),split=income(v);
    const total=split.rates.reduce((a,b)=>a+b,0);
    assert.ok(Math.abs(total-v.perSecond)<=Math.max(1e-9,v.perSecond*.01));
    for(let job=1;job<=v.completed;job++){
      weeks++;
      reached.add(job);
      const line=W.frame.income(number(split.rates[0]),number(split.parts),number(total),number(v.multipliers.applause),number(v.multipliers.bookings));
      assert.doesNotMatch(line,/NaN|undefined|Infinity/);
      seen.add(line);
    }
  }
  function report(){
    assert.ok(frames>0 && weeks>0 && reached.size===9);
    const bad={x:0,y:0,w:48,h:46};
    assert.throws(()=>checkBoxes({previous:bad,settings:bad},320,568),/overlaps/);
    console.table(rows);
    console.log('PASS house budget ·',frames,'closed frames,',weeks,'week stage states,',seen.size,'distinct income lines, injected overlap rejected');
  }
  function reportWalk(hand){
    assert.ok(frames>0 && rows.every(r=>r.controls>0));
    console.table(rows);
    console.log('PASS',hand,frames,'closed house frames, five track models');
  }
  return {page,week,report,reportWalk};
}
// Fork at the actual ticket. Measure passive recovery with no orders,
// further resets or new performances. Buy the cheapest whole prop each
// second after tour and school. The first bow needs no purchases.
export function recoveries(){
  const record={};
  return {record,probe(before,after){
    const layer=['encores','tours','schools'].find(k=>after[k]>before[k])??'open';
    if(record[layer])return;
    const resumed=restore(structuredClone(after));
    for(const k of ['followers','founding','rebuild','encores','tours','schools','job'])
      assert.deepEqual(resumed[k],after[k],layer+' reload '+k);
    assert.equal(view(resumed).perSecond,view(after).perSecond,layer+' rate on reload');
    const s=structuredClone(after);
    s.orders={};s.auto={};
    // The harness reads the last checkpoint. Advance it to the click.
    if(after.work>before.work) step(before,after.work-before.work);
    const from=view(before).perSecond, to=view(s).perSecond;
    let seconds=0;
    while(view(s).perSecond<from && seconds<86400){
      step(s,1);
      seconds++;
      if(layer!=='encores'){
        const v=view(s);
        const item=names.toSorted((a,b)=>v.shop[a].price-v.shop[b].price)[0];
        if(v.shop[item].max)assert.ok(act(s,{type:'buy',item}));
      }
    }
    const job=layer==='open'?after.jobs.find(j=>j.rehearsal.openings>before.jobs[j.job-1].rehearsal.openings).job:before.focus;
    const ticket=resetQuote(before,layer==='open'?layer:layer.slice(0,-1),job);
    assert.ok(Math.abs(ticket.after-to)<1e-7,JSON.stringify({ticket,to,layer}));
    if(layer==='tours'||layer==='schools'){
      assert.ok(ticket.play!=null && ticket.play<(layer==='tours'?240:600),JSON.stringify(ticket));
      assert.ok(ticket.rebuilt>1.1*from,JSON.stringify(ticket));
      if(layer==='tours')assert.ok(ticket.wait!=null && ticket.wait<1800,JSON.stringify(ticket));
    }
    record[layer]=[ticket.gain,ticket.play,ticket.wait,from.toFixed(2),to.toFixed(2),view(s).perSecond>=from?seconds:'>24h'];
  }};
}
export async function houseBudget(run){
  const meter=budget(),rows=[],touch={...ordinary,w:414,h:725};
  for(const [label,profile] of [['Newcomer',ordinary],['Touch',touch],['Strong',strong],['Critic',critic]]){
    const {record,probe}=recoveries();
    watch(meter.page);
    let result;
    try{result=await newcomer(false,12,profile,profile===strong || profile===critic,45,probe,profile===critic?300:0);}finally{watch(null);}
    assert.deepEqual(Object.keys(record),['encores','tours','schools','open']);
    console.log('Recovery',label,record);
    const t=result.times;
    assert.ok(t.purchase<t.copy && t.copy<t.encore && t.encore<t.bird && t.bird<t.tour);
    const {copy,wait,encore,bird,tour,bite,school,lamp,passed,opening,check}=result.row;
    rows.push({label,copy,wait,encore,bird,tour,bite,school,lamp,passed,opening,check});
    assert.ok(result.ok,JSON.stringify(rows.at(-1)));
    // 0.36.1 controls from NOTES. Check all three milestones against
    // the immediately preceding build, including the fast hand's school.
    // Critic chooses another Bow at a threshold. Match the old first
    // contact time here. criticRun separately takes the immediate route.
    const reference={Newcomer:[511,1125,1448],Touch:[505,1125,1443],
      Critic:[395,1321,1522],Strong:[336,702,887]}[label];
    for(const [i,id] of ['encore','tour','school'].entries()){
      const seconds=t[id]/60;
      if(i<2)assert.ok(Math.abs(seconds/reference[i]-1)<=.10,label+' '+id+' '+seconds);
      else assert.ok(t.tour<t.school && seconds<=35*60,label+' School '+seconds);
    }
  }
  console.log('First 45 active minutes');
  console.table(rows);
  for(const name of 'abcdef')run(name,name==='a'?7:name==='c'?365:24,0,false,173,false,true,meter.week);
  meter.report();
}
