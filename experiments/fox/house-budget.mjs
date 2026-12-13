// Run the same controls and text through each portrait floor plan. This
// checks assigned boxes, not glyph rasterisation. layout.js checks real DOM
// ranges in a browser. Keep this test independent of the game's word counts.
import assert from 'node:assert/strict';
import {readPage} from './attention.mjs';
import {watch} from './harness.mjs';
import {floorPlan, actionRow, bill, hitBox, eraFor, wings} from './auditorium.js';
import {words as W} from './text.js';
import {view,act,step,resetQuote,restore} from './sim.js';
import {list} from './test-roster.mjs';
import {newcomer,ordinary,strong,critic} from './newcomer.mjs';

const sizes=[[320,568],[390,844],[414,725],[1222,883],[1280,720]];
const places=['curtain','troupe','nell','spools','encore','tour','school','open'];
const names=['wicks','cloth','seats'];
const slots=['wickPrice','clothPrice','seatPrice'];
const notices=['climb','discovery','earlyReturn','bravo','banner','flourish','sale','undoBuy','alert'];
const words=t=>(t.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)??[]).length;
const overlap=(a,b)=>a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y+b.h && b.y<a.y+a.h;
function checkBoxes(rects,w,h) {
  const seen=[];
  for(const [name,r] of Object.entries(rects)){
    assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=w && r.y+r.h<=h,name+' clipped');
    for(const [k,b] of seen) assert.ok(!overlap(r,b),name+' overlaps '+k);
    seen.push([name,r]);
  }
}
// Conservative advances for numbers, punctuation and English UI labels.
function width(t,em) {
  return [...t].reduce((n,c)=>n+em*(' .·,ilI/'.includes(c)?.32:'WMm✓'.includes(c)?.96:/[A-Z]/.test(c)?.78:.62),0);
}
export function budget(){
  const rows=sizes.map(([w,h])=>({w,h,stage:floorPlan(w,h).stage.h,controls:0,words:0,minFont:Infinity,overlaps:0,clipped:0}));
  const seen=new Set();
  function measure(buttons,labels,total,era){
    const advanced=era!=='home';
    const key=era+buttons.join()+JSON.stringify(labels);
    if(seen.has(key))return;
    seen.add(key);
    assert.ok(buttons.length<=16,buttons.join(' '));
    assert.ok(total<=(advanced?42:34),total+' words '+JSON.stringify(labels));
    for(const row of rows){
      const {w,h}=row,p=floorPlan(w,h,false,8,8,6,era);
      assert.ok(p.stage.h>=({home:.45,tour:.5,school:1/3,late:.23}[era])*h && floorPlan(w,h,true).stage.h>=.45*h);
      Object.assign(p,actionRow(p,buttons.includes('moonTale'),buttons.includes('tryPart')));
      const rects={ledger:p.ledger};
      assert.deepEqual(p.stage,floorPlan(w,h,true,8,8,6,era).stage);
      const cells=buttons.filter(id=>places.includes(id));
      assert.ok(cells.length<=4,cells.join(' '));
      const cols=Math.max(3,cells.length),rows=Math.ceil(cells.length/cols);
      const cw=(p.places.w+3)/cols,ch=Math.min(84,(p.places.h+3)/rows);
      cells.forEach((id,i)=>p[id]={x:p.places.x+(i%cols)*cw,y:p.places.y+Math.floor(i/cols)*ch,w:cw-3,h:ch-3});
      for(const id of buttons){
        const r=id==='climb'?p.climb:notices.includes(id)?p.notice:hitBox(p,id);
        assert.ok(r && r.w>=44 && r.h>=44,id+' touch');
        rects[id]=r;
      }
      for(const [id,t] of Object.entries(labels)){
        if(!t)continue;
        if(notices.includes(id))rects[id]=id==='climb'?p.climb:p.notice;
        const r=rects[id];
        const split=buttons.includes('moonTale') && ['tryPart','playNext','moonTale'].includes(id);
        const em=split?14:id==='playNext'?Math.min(20,Math.max(18,w*.046)):id==='ledger'?Math.min(18,Math.max(14,w*.038)):
          names.includes(id)?Math.min(15,Math.max(13,w*.0345)):
          id.endsWith('Wing')?Math.min(18,Math.max(13,w*.032)):13;
        row.minFont=Math.min(row.minFont,em);
        const space=r.w-(names.includes(id)?6:id==='landmark'?14:0);
        const lines=id==='nell'?2:names.includes(id)?3:split?3:notices.includes(id)?2:t.split('\n').length;
        const span=id==='nell'?Math.max(...t.split(' ').map(a=>width(a,13))):names.includes(id)?Math.max(...t.split(/ · |\n/).map(a=>width(a,13)*.84)):split?Math.max(...t.split(' ').map(a=>width(a,em)),width(t,em)/3):notices.includes(id)?width(t,em)/2:Math.max(...t.split('\n').map(line=>width(line,em)));
        assert.ok(em>=13 && span<=space && (names.includes(id)?16:em*1.2)*lines<=r.h,id+' '+t+' @ '+w);
      }
      checkBoxes(rects,w,h);
      row.controls=Math.max(row.controls,buttons.length);
      row.words=Math.max(row.words,total);
    }
  }
  let frames=0;
  function page(get,paint,observed){
    if(get('returnChart').open || get('theatre').dataset.house!=='stage'||get('house').hidden||!get('paper').hidden||get('sheet').open)return;
    frames++;
    const page=observed?.buttons ? observed : readPage(get,paint), labels={};
    for(const id of ['saved','ledger','playNext','moonTale','tryPart','leftWing','rightWing',...notices])if(!get(id).hidden)
      labels[id]=get(id==='banner'?'bannerText':id).textContent;
    if(!get('landmark').hidden)labels.landmark=get('badge').textContent;
    for(const id of places) if(page.buttons.includes(id)){
      const key={spools:'rollName',troupe:'companyName'}[id];
      labels[id]=key?get(key).textContent:get(id).children[1].textContent;
    }
    names.forEach((id,i)=>{if(!get(id).hidden)labels[id]=get('prop'+i).textContent+'\n'+get(slots[i]).textContent;});
    const strip=get('marks').children;
    const navWords=words(get('here').textContent)+words(get('bridge').textContent)+strip.reduce((a,b)=>a+words(b.textContent),0);
    const named=strip.reduce((a,b)=>a+b.children.reduce((n,c)=>n+words(c.textContent),0),0)+
      ['previous','following','settingsWord'].reduce((n,id)=>n+(get(id).hidden?0:words(get(id).textContent)),0);
    assert.ok(named<=strip.length*2+3);
    assert.ok(strip.length<=12 && navWords<=16);
    const levels=names.filter(id=>labels[id] && / \d+\n/.test(labels[id])).length;
    const eta=names.reduce((n,id)=>n+words(labels[id]?.split(' · in ')[1]??'')+Number(labels[id]?.includes(' · in ')||false),0);
    assert.ok(eta<=9);
    const notes=names.reduce((a,k)=>a+(!get(k).hidden && get(k).tileNote && !get(k).tileNote.hidden?words(get(k).tileNote.textContent):0),0);
    assert.ok(notes<=12);
    const live=get('liveHelper').hidden?'':get('liveHelper').textContent;
    assert.ok(words(live)<=13 && width(live,13)<2*(320-36),live);
    assert.equal(page.words,named+navWords+notes+words(live)+Object.values(labels).reduce((n,t)=>n+words(t),0)+get('wallet').children.filter(e=>!e.hidden).reduce((n,e)=>n+words(e.textContent)+e.children.filter(c=>!c.hidden).reduce((a,c)=>a+words(c.textContent),0),0),page.parts.join('|'));
    // The portrait and the role now have an independent, two-line label.
    const roles=Object.values(labels).join(' ').match(/\b(?:Helper:?|Listener|Assistant)\b/g)?.length??0;
    assert.ok(roles<=4,'too many roles '+roles);
    const attribution=labels.bravo?.includes('applauds!')?1:0;
    measure(page.buttons.filter(key=>key && !['previous','following'].includes(key)),labels,page.words-levels-eta-named-navWords-notes-words(live)-roles-attribution,get('theatre').dataset.era);
  }
  const unlocked=['flow','forecast','tourChoice','class','open','pupils','wick','cloth','seats','opening',...list];
  let weeks=0;
  const reached=new Set();
  function week(s){
    if(!s.completed)return;
    const v=view(s);
    // Exercise every reached foreground stage with the full complement
    // of props, including the frame when a save is acknowledged.
    for(let job=1;job<=v.completed;job++){
      weeks++;
      reached.add(job);
      const model=bill(v,{unlocked,job,assignments:Array(s.apprentices-v.unplaced).fill(true)},9);
      const labels={ledger:model.balance,troupe:W.company,playNext:model.target==='perform'?W.acts[job-1]:model.label,
        nell:W.helpers[job-1],spools:W.takes,curtain:W.curtain};
      for(const id of names)labels[id]=W.propLevel(W[id],s.gear[id])+'\n'+W.echoPrice(model.prices[id]);
      measure(['settings',...Object.keys(labels).slice(1)],labels,Object.values(labels).reduce((n,t)=>n+words(t),0),eraFor(v));
    }
  }
  function report(){
    assert.ok(frames>0 && weeks>0 && reached.size===9);
    const bad=floorPlan(320,568);
    assert.throws(()=>checkBoxes({saved:bad.settings,settings:bad.settings},320,568),/overlaps/);
    console.table(rows);
    console.log('PASS house budget ·',frames,'closed frames,',weeks,'week stage states,',seen.size,'distinct bills, injected overlap rejected');
  }
  function reportWalk(hand){
    assert.ok(frames>0 && rows.every(r=>r.controls>0 && Number.isFinite(r.minFont)));
    console.table(rows);
    console.log('PASS',hand,frames,'closed house frames across five sizes');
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
    try{result=await newcomer(false,12,profile,profile===strong || profile===critic,45,probe);}finally{watch(null);}
    assert.deepEqual(Object.keys(record),['encores','tours','schools','open']);
    console.log('Recovery',label,record);
    const {demos}=result;
    assert.ok(demos.every(([t,id],i)=>(!i || t-demos[i-1][0]>=3600) && W.lessons[id].split(/\s+/).length<=8));
    console.log('Demonstrations',label,demos.map(([t,id])=>Math.floor(t/60)+'s '+id).join(', '));
    const {copy,wait,encore,bird,tour,bite,school,lamp,passed,opening,check}=result.row;
    rows.push({label,copy,wait,encore,bird,tour,bite,school,lamp,passed,opening,check});
    assert.ok(result.ok,JSON.stringify(rows.at(-1)));
    if(profile!==strong){
      assert.ok(result.times.tour>=19*3600 && result.times.tour<=24*3600);
      assert.ok(result.times.school>=25*3600 && result.times.school<=30*3600);
    }
  }
  console.log('First 45 active minutes');
  console.table(rows);
  for(const name of 'abcdef')run(name,name==='a'?7:name==='c'?365:24,0,false,173,false,true,meter.week);
  meter.report();
}
