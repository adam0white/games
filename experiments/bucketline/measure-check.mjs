import assert from 'node:assert/strict';
import { campaign, earned } from './campaign.js';
import { start, play, losses, council, hottest, legal, valid, replay, save } from './sim.js';
import { choose } from './bots.js';

export function run(s,bot='careful') {
  while (!s.outcome) s = play(s,choose(s,bot));
  return s;
}

const off = {goat:{goat:-1},shed:{axe:false},promise:{promises:false},river:{boat:false}};
const used = {goat:s=>s.rescued, shed:s=>s.gap>=0, promise:s=>s.kept+s.broken>0, river:s=>s.trips>0};

export function measure(m,n=200,repeatSeeds=0,prep) {
  const wins = {careless:0, fire:0, careful:0};
  let damage=0, intact=0, changed=0, uses=0, without=0, perfect=0, witness=0, repeats=0, objections=0;
  const goals = [0,0,0];
  for(let seed=1;seed<=n;seed++) {
    const root=start({fireId:m.id,seed,prep:typeof prep==='function'?prep(seed):prep});
    if (council(root,hottest(root)).some(r=>r.action!=='line')) objections++;
    for (const bot of Object.keys(wins)) {
      const s=run(root,bot);
      const won=s.outcome==='won';
      if(won) wins[bot]++;
      if(seed<=repeatSeeds) assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))),s);
      if(bot!=='careful') continue;
      if (off[m.lesson]) {
        const other=run({...root,...off[m.lesson]});
        assert.ok(!used[m.lesson](other));
        if(other.outcome==='won') without++;
        if(used[m.lesson](s)) uses++;
        if(JSON.stringify(s.moves)!==JSON.stringify(other.moves)) changed++;
      }
      if (!won) continue;
      damage+=s.damage;
      if (!losses(s)) intact++;
      const got=earned(s);
      m.goals.forEach((g,k)=>goals[k]+=Number(got.includes(g)));
      if (got.length===3) {
        if (!perfect) witness=seed;
        perfect++;
        assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))),s);
      }
    }
    if(seed<=repeatSeeds) for (const move of legal(root)) {
      let s=root;
      while (!s.outcome) s=play(s,valid(s,move)?move:[]);
      assert.equal(s.outcome,'lost',m.id+' '+seed+' repeats '+move);
      repeats++;
    }
  }
  const {careless,fire,careful}=wins;
  // Loss rates distinguish failure. Mean accumulated heat on careful wins
  // separates fires with similar completion rates but different margins.
  const heat=damage/careful;
  const difficulty=100*(1-careful/n)+25*(1-fire/n)+heat/5;
  const pct=count=>(count*100/n).toFixed(1);
  console.log('|', [m.id,m.chapter,m.lesson||'–',pct(careless),pct(fire),pct(careful),heat.toFixed(1),difficulty.toFixed(1),witness].join(' | '),'|');
  console.log({goals,perfect,intact,objections,repeats,...(off[m.lesson]?{changed,uses,without}:{})});
  return {m,n,wins,difficulty,goals,perfect,witness,objections,changed,uses,repeats};
}

export function gate(rows,prepared=false) {
  let peak=0;
  for(const {m,n,wins:w,difficulty,goals,perfect,objections,changed,uses} of rows) {
    assert.ok(n>=200,m.id+' sample');
    assert.equal(new Set(m.goals).size,3,m.id+' distinct goals');
    assert.equal(objections,n,m.id+' opening');
    assert.ok(w.careless<=n*.3 && w.careful>=n*.55 && w.careful-w.fire>=n*.2,m.id+' bots');
    if (m.index<3) assert.ok(w.careful>=n*.95,m.id+' teaching');
    if (m.index>=campaign.length-3) assert.ok(w.careful<=n*(prepared ? .80 : .75),m.id+' mastery');
    assert.ok(difficulty>=peak-3,m.id+' reversal');
    peak=Math.max(peak,difficulty);
    assert.ok(perfect && goals.every(g=>g<w.careful),m.id+' goals');
    if (off[m.lesson]) assert.ok(changed>0 && uses>0,m.id+' unused');
  }
}
if(import.meta.main) gate(campaign.map(m=>measure(m,200,200)));
