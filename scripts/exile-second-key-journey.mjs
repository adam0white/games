// A strictly replayable route through all six charters, two voluntary
// transfers and the first shared loaf. Optional output is the household
// just before pickup. Use a new path and import into a local test game.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { move, replay } from '../experiments/exile/hf/playback.js';
import { snapshot } from '../experiments/exile/hf/host.js';
import { exported, readJourney, agrees } from '../experiments/exile/frontier/record.js';
import { bearing, distance } from '../experiments/exile/frontier/valley.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { charterRoute } from './exile-charter-route.mjs';
import { gatherGoal } from '../experiments/exile/frontier/supply-route.js';
import { collections } from '../experiments/exile/frontier/millrace.js';

const pause = async () => {};
const { source, w, p, record, command, path, deliver, stock } = charterRoute();

async function gather(key,n){
  if(p.mounted)await command({kind:'mount'});
  for(let i=0; p.bag[key]<n;i++){
    const q=gatherGoal(w,p,key,n-p.bag[key]);
    assert.ok(i<150 && q.node, key);
    if(q.here){
      await command({kind:'gather',key:q.node.key});
      move(source,p.until-w.tick,{});
    }else{
      const at=q.point,d=distance(p,at)||1;
      move(source,Math.max(1,Math.min(8,Math.floor(d*2))),
        {x:(at.x-p.x)/d,z:(at.z-p.z)/d,yaw:bearing(p,at),sprint:p.stamina>25});
    }
  }
}

await path('opening','cart');
await path('bread','loan owed names wheels');
await deliver();
await path('crown','grain scrap ring');
await deliver();
await path('river','riders path three plots ferries');
await path('bread','commons');
await path('crown','petition hour assembly');
await path('secondKey','house');
await path('home','tenant plan sign');
await path('river','high');
await stock('fish',2);
await path('river','crew crew');
await deliver();
await stock('iron',3);
await path('river','ferries');
await path('crown','family vote');
if(p.mounted)await command({kind:'mount'});
await command({kind:'rest'});
await path('crown','assembly');
await path('bread','pool benches late commons');
await path('secondKey','steps');
await stock('grain',4);
for(const [k,n] of [['wood',5],['stone',4],['herb',2]])await gather(k,n);
await path('home','tenant plan sign');
await path('secondKey','ferry sign');
await command({kind:'research',id:'garden'});
await command({kind:'research',id:'waterwheel'});
await command(lotQuote(w,p,'crossing','herb','sell',2));
const ticket=cartTicket(w,p,'mill');
await command(ticket);
move(source,ticket.ticks,{});
if(p.mounted)await command({kind:'mount'});
const mill=(action,o={})=>command({kind:'mill',action,day:w.day,revision:w.race.revision,...o});
if(!w.market.mill.wood)await mill('fuel');
await mill('leave',{count:1});
await command({kind:'rest'});
assert.deepEqual(p.story.lineage.map(t=>t.generation),[2,1]);
assert.equal(p.stats.charters,6);
assert.equal(p.story.secondKey.deed.keeper,'ferry');
const pickup=exported(w,record);
const before=p.bag.bread;
const [order]=collections(w,p);
assert.equal(order.give,true);
assert.equal((await mill('take',order)).portions,1);
assert.equal(p.bag.bread,before+1);
assert.equal(w.kitchens.gifts,1);
assert.equal(p.story.secondKey.last.total,1);
console.log(w.tick,record.moves.length,p.story.secondKey);
const raw=exported(w,record);
const verified=await replay(readJourney(raw),pause);
assert.ok(agrees(snapshot(w),snapshot(verified.w)));
const bad=readJourney(raw);
bad.record.moves.at(-1)[1].give=false;
await assert.rejects(replay(bad,pause),/No save was replaced/);
console.log('Strict replay matched. Changing the gift failed replay.');
if (process.argv[2]) writeFileSync(process.argv[2],pickup,{flag:'wx'});
