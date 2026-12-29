import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { openValley } from '../experiments/exile/hf/host.js';
import { HZ, maintain, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { benefits, dialogue } from '../experiments/exile/frontier/story/index.js';

function valley(difficulty,lived=true) {
  const w=openValley({seed:91,lived,difficulty});
  const p=addPlayer(w,'p1');
  return {w,p};
}

test('Watch and Guest room both help a peaceful traveller. The ordinary clock and original households stay unchanged.',()=>{
  for(const difficulty of ['hearth','winter','road','iron']){
    for(const lived of [true,false]){
      const {w,p}=valley(difficulty,lived);
      const crossing=()=>{
        Object.assign(p,{x:0,z:0,stamina:100});
        for(let i=0;i<HZ;i++){w.tick++;moveHero(w,p);}
        assert.ok(p.swimming&&!p.sailing);
        return Number((100-p.stamina).toFixed(3));
      };
      const warm=()=>{
        Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z,swimming:false,warmth:20});
        const before=p.health;
        maintain(w,p);
        assert.equal(p.health,before);
        return p.warmth-20;
      };
      assert.equal(crossing(),6);
      assert.equal(warm(),4);
      p.story.legacy={rank:'guard'};
      assert.equal(crossing(),lived?5.4:6);
      assert.equal(warm(),4);
      p.story.legacy={rank:'rest'};
      assert.equal(crossing(),6);
      assert.equal(warm(),lived?5:4);
      p.story.endings={bread:'commons',river:'reeds',crown:'reign'};
      assert.equal(benefits(p.story).guard,3);
      assert.equal(crossing(),lived?4.2:6);
      assert.equal(warm(),lived?4+benefits(p.story).rest:4);
      w.built.boat=1;
      Object.assign(p,{x:0,z:0,stamina:50});
      moveHero(w,p);
      assert.ok(p.sailing&&p.stamina>50);
      assert.equal(w.tick,HZ*4);
    }
  }
});

test('Peaceful households see the effects before naming a successor or spending an assembly vote',()=>{
  const {w,p}=valley('hearth');
  const s=p.story,c={lived:w.lived,difficulty:w.difficulty,day:2,site:'camp'};
  Object.assign(s,{day:2,opening:'cart',generation:2,endings:{bread:'seed'},partner:'nell'});
  const read=(topic,key)=>dialogue(s,'home',c,topic).choices.find(q=>q.key===key).detail;
  assert.match(read('home','tenant'),/10% less stamina.*swim/i);
  assert.match(read('home','family'),/25% faster.*fire/i);
  s.council={support:4,day:1,round:1,last:'seed',post:'',result:'Dry fields.'};
  assert.match(read('assembly','guard'),/10% less stamina.*swim/i);
  assert.match(read('assembly','rest'),/25% faster.*fire/i);
  delete c.lived;
  assert.doesNotMatch(read('assembly','rest'),/25% faster/);
});
