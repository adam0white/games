import assert from 'node:assert/strict';
import {act,create,enrol,liveUnit,step,telling,view,purchaseQuote} from './sim.js';

// Five complete kitchen tellings, Nell, then full three-passage shows.
// Allow time for inspecting results and choosing a single affordable prop.
export function opening(bulk=false,scores=[80,80,80,80,80]){
  const s={...create(12),kitchen:true},states=[],rows=[];
  let elapsed=8;
  for(let n=1;elapsed<600;n++){
    const before=s.personal??0;
    let receipt;
    const audience=s.listeners??2,props=(n<=5?2:1)+Object.values(s.gear).reduce((a,b)=>a+b,0);
    if(n<=5){
      elapsed+=n===1?24:21;
      receipt=telling(s,scores[n-1]/100);
      if(n===1)states.push(structuredClone(s));
    }else{
      const unit=liveUnit(s);
      step(s,78);elapsed+=78;
      assert.ok(act(s,{type:'production',job:1,seconds:78,banked:18,streak:3,openingRate:unit}));
    }
    const earned=s.personal-before;
    const choices=['wicks','cloth','seats'].slice(0,n<2?1:n<4?2:3);
    const item=choices.sort((a,b)=>view(s).shop[a].price-view(s).shop[b].price)[0];
    const q=purchaseQuote(s,item);
    const bought=act(s,{type:'buy',item});
    rows.push({n,elapsed,score:receipt?.score??62,audience,props,earned,price:q.cost,item,bought,gain:q.rows[1].gain});
    if(bulk){
      while(choices.some(k=>view(s).shop[k].max)){
        const next=choices.sort((a,b)=>view(s).shop[a].price-view(s).shop[b].price)[0];
        assert.ok(act(s,{type:'buy',item:next,count:bulk==='max'?'max':1}));
      }
    }
    if(n===5){
      const best=Math.max(...scores)/100;
      assert.ok(act(s,{job:1,parts:[best,best,best],style:[0]}));enrol(s.jobs[0]);
      step(s,13);elapsed+=18; // debut, then five seconds watching the rings
      states.push(structuredClone(s));
    }
    if(!s.encores && view(s).forecasts.encore.canReset){
      states.push(structuredClone(s));
      assert.ok(act(s,{type:'encore'}));states.push(structuredClone(s));
    }
    step(s,8);elapsed+=8;
  }
  return {rows,states};
}
export function checkOpening(){
  const {rows,states}=opening();
  console.table(rows);
  assert.equal(states.length,4);
  assert.equal(rows.length,10);
  assert.ok(rows.at(-1).elapsed<=600);
  for(const [i,r] of rows.entries()){
    if(!i)continue;
    const ratio=r.earned/rows[i-1].earned;
    assert.ok(ratio<=5,'cliff '+ratio);
    assert.ok(ratio>=1.3 && ratio<=3,'telling '+r.n+' grew '+ratio+'x');
    assert.ok(r.bought && r.gain>0,'no useful purchase on '+r.n);
  }
  for(const scores of [[35,40,45,52,60],[80,81,85,90,95],[70,75,80,85,90],[85,88,90,92,95],[35,38,41,44,48]]){
    for(const style of [false,'all','max']){
      const run=opening(style,scores).rows;
      if(!style)console.table(run.map(({n,score,audience,props,earned})=>({n,score,audience,props,earned})));
      const jumps=run.slice(1).map((r,i)=>r.earned/run[i].earned);
      assert.ok(Math.max(...jumps)<=5 && Math.min(...jumps)>1,JSON.stringify({scores,style,jumps}));
    }
  }
  for(const style of ['all','max']){
    const bulk=opening(style).rows;
    const jumps=bulk.slice(1).map((r,i)=>r.earned/bulk[i].earned);
    console.log(style,jumps.map(n=>n.toFixed(2)));
    assert.ok(Math.max(...jumps)<=5,'bulk purchase cliff '+style);
  }
}
