import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settle, choose, replay } from '../experiments/exile/hf/playback.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { readJourney, exported } from '../experiments/exile/frontier/record.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { timeline } from '../experiments/exile/frontier/story/index.js';
import { context } from '../experiments/exile/frontier/life.js';
import { command } from '../experiments/exile/frontier/simulation.js';

const load=s=>readJourney(exported(s.w,s.record));
const buy=s=>lotQuote(s.w,s.w.players.p1,'camp','grain','buy',1);
test('A 2.0 household still verifies, then starts its price book at the next purchase and exports again',async()=>{
  const s=settle({seed:3170027960,difficulty:'hearth'}),p=s.w.players.p1;
  const id=conversation(s.w,p,'mara',context(s.w,p),'opening').choices.find(q=>q.key==='case').id;
  // Old files recorded a plain purchase command and no per-item averages.
  for(const a of [{kind:'choice',npc:'mara',choice:id},buy(s)]){
    assert.ok(command(s.w,'p1',a).ok);
    s.record.moves.push([0,a,true]);
  }
  delete p.purchases;
  p.story.history[0].text='You lay the papers on the cart bed. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”';
  const restored=await replay(load(s),async()=>{});
  assert.deepEqual(restored.w.players.p1.purchases,undefined);
  assert.match(timeline(restored.w.players.p1.story)[0].text,/as evidence/);
  const second=buy(restored);
  assert((await choose(restored,second)).ok);
  const loaded=await replay(load(restored),async()=>{});
  assert.deepEqual(loaded.w.players.p1.purchases,{grain:{units:1,crowns:second.price}});
  assert.equal(loaded.w.players.p1.bag.grain,5);
  const changed=load(loaded);
  changed.w.players.p1.purchases.grain.crowns++;
  await assert.rejects(replay(changed,async()=>{}),/replay differs/);
  const invented=load(loaded);
  invented.w.players.p1.story.history[0].text='An invented line.';
  await assert.rejects(replay(invented,async()=>{}),/replay differs/);
});
test('Replaying repeated purchases counts each one once, with no contribution from refusals',async()=>{
  const s=settle({seed:35,difficulty:'road'});
  const tooMuch={...buy(s),price:99};
  assert(!(await choose(s,tooMuch)).ok);
  let crowns=0;
  for(let i=0;i<2;i++){
    const q=buy(s);
    assert((await choose(s,q)).ok);crowns+=q.price;
  }
  const restored=await replay(load(s),async()=>{});
  assert.deepEqual(restored.w.players.p1.purchases,{grain:{units:2,crowns}});
});
