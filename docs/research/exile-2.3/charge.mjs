// Run from the games checkout. Only the starting position is staged.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const engine=path=>import(pathToFileURL(resolve('experiments/exile',path+'.js')));
const {openValley,fresh,snapshot,reopen}=await engine('hf/host');
const {prime}=await engine('hf/kernel');
const {tick,command,addPlayer}=await engine('frontier/simulation');
const {bearing,distance,blocked,depth,siteAt}=await engine('frontier/valley');
const {boarSites}=await engine('frontier/boar-sites');
const {rollAway}=await engine('frontier/combat');
const {sounderStep}=await engine('frontier/sounder');
const {HZ,moveHero,intent}=await engine('frontier/mechanics');
assert.equal(HZ,20);
const guard='guard',foot=['left','right','back'],responses=[...foot,guard,'roll'];
const dir=yaw=>({x:Math.sin(yaw),z:-Math.cos(yaw),yaw});
const sow=w=>w.herds.find(a=>a.id==='sow0');
function state(seed,d){
  const setup={seed,difficulty:'road',...fresh};
  const w=openValley(setup);
  const p=addPlayer(w,'p1');
  prime(w);
  const site=boarSites(seed,w).find(a=>a.id==='sow0');
  const q=sow(w),angle=bearing(q,site.wallow);
  Object.assign(p,{x:q.x+d*Math.sin(angle),z:q.z-d*Math.cos(angle),yaw:angle+Math.PI});
  if(blocked(w,p.x,p.z,.34)||siteAt(p)||depth(w,p.x,p.z)>.84)return {skip:'blocked, sheltered or swimming'};
  for(let i=0;i<6&&!q.attack;i++)tick(w);
  const warn=w.events.find(e=>e.kind==='windup'&&e.actor===q.id);
  if(!warn||!q.attack||q.motion!=='warn')return {skip:'no warning'};
  assert.equal(warn.t,w.tick);
  return {w,at:w.tick,actual:distance(q,p),lead:q.attack.at-w.tick,notice:warn.text};
}
function play(w,move,delay,full=false){
  const p=w.players.p1,q=sow(w),away=q.attack.yaw,toward=away+Math.PI;
  const horizontal=toward+Math.PI/2;
  const walk={left:dir(toward-Math.PI/2),right:dir(horizontal),back:dir(away),forward:dir(toward),
    guard:{block:true,aim:true,yaw:toward},wrong:{block:true,aim:true,yaw:away}};
  let wound=null,refused=false;
  const hp=p.health;
  for(let i=0;i<42;i++){
    if(i===delay&&move==='roll'){
      const action={kind:'roll',yaw:horizontal};
      refused=!(full?command(w,p.id,action):rollAway(w,p,action)).ok;
    }
    const input=i>=delay?walk[move]:null;
    if(full)tick(w,input?{p1:input}:{});
    else{
      w.tick++;w.dayTime++;
      moveHero(w,p,input?intent(input):null);
      sounderStep(w,[p]);
    }
    if(wound===null&&p.health<hp)wound=i+1;
  }
  const block=w.events.some(e=>e.kind==='block'&&e.actor===p.id);
  return {safe:wound===null&&!refused&&(move!==guard||block),wound,refused,block,hp:Math.round(p.health)};
}
// 400 ms transit and scheduling plus 600 ms for the person.
// This is a chosen design target. No human reaction times were measured.
const budget=HZ;
const rows=[];
for(const seed of (process.argv.includes('--smoke')?[87201]:[87201,2,23047,81283,20261229,41])){
  for(const d of [2.94,1.2]){
    const {w,...q}=state(seed,d);
    const r={seed,d,...q};
    rows.push(r);
    if(!w)continue;
    // Never let a branch mutate another one. The broad sweep uses the
    // two authority steps in isolation. Check the same controls and the
    // last success and first failure against actual restored households.
    const saved=snapshot(w);
    const run=(m,t)=>play(JSON.parse(saved.world),m,t);
    const compare=[87201,23047].includes(seed);
    const check=(m,t,known)=>{
      const actual=play(reopen(structuredClone(saved)),m,t,true);
      assert.deepEqual(actual,known,JSON.stringify({seed,d,m,t,actual,known}));
      r.confirmed=(r.confirmed||0)+1;
    };
    r.controls=Object.fromEntries(['idle','wrong','forward'].map(m=>[m,run(m,0)]));
    if(compare)for(const [m,outcome] of Object.entries(r.controls))check(m,0,outcome);
    r.moves={};
    for(const m of responses){
      const outcomes=Array.from({length:37},(_,t)=>run(m,t));
      const fail=outcomes.findIndex(q=>!q.safe);
      const last=fail<0?36:fail-1;
      if(compare)for(const i of new Set([0,last,last+1]))if(outcomes[i])check(m,i,outcomes[i]);
      r.moves[m]={last,censored:fail<0,later:outcomes.slice(last+1).filter(q=>q.safe).length,refusals:outcomes.filter(q=>q.refused).length};
    }
  }
}
console.log(JSON.stringify(rows));
for(const r of rows){
  const label=r.seed+' at '+r.d+' m';
  assert(!r.skip,label+' / '+r.skip);
  assert(Math.abs(r.actual-r.d)<.01,label+' / displacement');
  assert(r.lead>budget,label+' / too little notice');
  for(const [k,c] of Object.entries(r.controls))
    assert(c.wound!==null&&!c.safe&&!c.refused,label+' / no wound for '+k);
  for(const [m,o] of Object.entries(r.moves)){
    assert(!o.refusals&&o.last>=0,label+' / unavailable '+m);
    assert(!o.censored&&!o.later,label+' / check timing for '+m);
  }
  // The instruction names a sidestep. Either direction must work.
  for(const side of ['left','right'])assert(r.moves[side].last>=budget,label+' / late '+side);
  const ways=[Math.min(r.moves.left.last,r.moves.right.last),r.moves.back.last,
    r.moves.guard.last,r.moves.roll.last];
  assert(ways.filter(n=>n>=budget).length>=2,label+' / no second defence');
}
