// Optional from the repo root, to import by hand in an empty local slot
// node workers/exile/dispatch-journey.mjs > /tmp/exile-dispatch.json
// check-dispatch.mjs uses the same export in memory. No grants or position edits.
import assert from 'node:assert/strict';
import { choose, move, settle } from '../../experiments/exile/hf/playback.js';
import { context } from '../../experiments/exile/frontier/life.js';
import { conversation } from '../../experiments/exile/frontier/story/treaty.js';
import { itinerary } from '../../experiments/exile/frontier/roadbook.js';
import { bearing, distance, geography, siteAt } from '../../experiments/exile/frontier/valley.js';
import { lotQuote } from '../../experiments/exile/frontier/economy.js';
import { exported } from '../../experiments/exile/frontier/record.js';

export async function dispatchJourney(){
  const game=settle({seed:1,difficulty:'hearth',lived:true}),{w}=game,p=w.players.p1;
  async function act(a){
    const result=await choose(game,a);
    assert.ok(result.ok,result.message);
    if(p.until>w.tick)move(game,p.until-w.tick,{yaw:p.yaw});
  }
  function trade(side,key,n){
    const bill=lotQuote(w,p,'camp',key,side,n);
    assert.ok(bill,side+' '+n+' '+key);
    return act(bill);
  }
  function go(target,arrived){
    const limit=w.tick+800;
    while(!arrived()){
      assert.ok(w.tick<limit,'Lost the way to '+JSON.stringify(target()));
      const yaw=bearing(p,target());
      move(game,2,{yaw,x:Math.sin(yaw),z:-Math.cos(yaw),sprint:true});
    }
  }
  const grain=conversation(w,p,'mara',context(w,p),'opening').choices.find(q=>q.key==='grain');
  await act({kind:'choice',npc:'mara',choice:grain.id});
  await act({kind:'research',id:'weaving'});
  await trade('sell','salve',1);
  await trade('sell','bread',2);
  await act({kind:'study',id:'mason'});
  await trade('sell','arrow',6);
  await trade('sell','arrow',6);
  await trade('sell','fish',1);
  await trade('buy','wool',2);
  for(let i=0;i<2;i++)await act({kind:'craft',id:'rope'});
  // Near Greywood on seed 1. Gather the patches before buying the shortfall.
  for(const key of [6,8,9,0,1,10]){
    const node=geography(w.seed).nodes[key];
    go(()=>node,()=>distance(p,node)<3.3);
    await act({kind:'gather',key});
  }
  await trade('sell','herb',3);
  await trade('buy','wood',2);
  await trade('buy','iron',2);
  for(const id of ['rigging','hoist'])await act({kind:'research',id});
  for(const [material,amount] of [['stone',4],['wood',5]])
    await act({kind:'build',id:'granary',rank:0,material,amount});
  await act({kind:'research',id:'ledger'});
  go(()=>p.horse,()=>distance(p,p.horse)<2.5);
  await act({kind:'mount'});
  go(()=>itinerary(w,p,'marsh').step,()=>siteAt(p)==='marsh');

  // Wait for Minta's physical handover. The household has never visited the buyer.
  assert.ok(w.tick<1979);
  move(game,1979-w.tick,{yaw:p.yaw});
  assert.equal(w.dispatches?.marsh,undefined);
  move(game,1,{yaw:p.yaw});
  assert.equal(w.dispatches?.marsh?.trade,'sailor');
  assert.deepEqual(p.visited,['camp','marsh']);
  return exported(w,game.record);
}

if(import.meta.main)process.stdout.write(await dispatchJourney());
