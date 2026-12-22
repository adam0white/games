// Headless checks only. A built scene is not a rendered frame.
import assert from 'node:assert/strict';
import { build } from './scene.js';
import { ledger, panel } from './views.js';
import { t, setLang } from './text.js';
import { start, play, choices, species } from './sim.js';
import { bot } from './bot.js';

let screens = 0, scenes = 0;
function geometry(s,focus,dusk) {
  const {root,tick} = build(s,focus,dusk);
  for (const time of [0,1.1,4]) {
    tick.forEach(fn=>fn(time));
    root.updateMatrixWorld();
    root.traverse(item=>{
      assert(item.matrixWorld.elements.every(Number.isFinite));
      if (item.isInstancedMesh) {
        assert(item.instanceMatrix.array.every(Number.isFinite));
        assert(item.instanceColor.array.every(Number.isFinite));
      }
    });
  }
  root.traverse(item=>{if(item.isInstancedMesh) item.dispose()});
  scenes++;
}
for (const lang of ['en','tr']) {
  setLang(lang);
  for (const options of [{}, {park:1, earned:1}, {park:2, earned:2}, {mode:'daily',date:'2026-12-22'}, {mode:'sandbox'}]) {
    let s=start(options);
    while(true) {
      const html=panel(s);
      assert.doesNotMatch(html,/undefined|NaN|\[object |norm:|need:|curiosity:/);
      const buttons=[...html.matchAll(/<button data-id="do:([^"]+)"[^>]*>/g)]
        .filter(m=>!m[0].includes('disabled')).map(m=>m[1]);
      assert.deepEqual(buttons.sort(),choices(s).sort());
      if(s.moves.length===1) {
        assert(html.includes(t('norm:settling')));
        assert(html.includes(t(s.keeper.action)));
      }
      screens++;
      if(lang==='en' && ['found','report'].includes(s.phase)) {
        geometry(s,s.focus,false);
        geometry(s,null,true);
      }
      if(s.phase==='end') break;
      s=play(s,bot(s));
    }
    assert.doesNotMatch(ledger(s),/undefined|NaN|norm:|need:|curiosity:/);
    if(!options.mode && !options.park) for(const id of species) assert(s.sites[id]);
  }
}
console.log({screens,scenes});
