import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { settle, move, choose } from '../experiments/exile/hf/playback.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { distance, geography, PLACES, DOORS, stationPoint } from '../experiments/exile/frontier/valley.js';
import { buildQuote } from '../experiments/exile/frontier/progress.js';
import { restReading, restRecovery } from '../experiments/exile/frontier/mechanics.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { plan } from '../experiments/exile/frontier/interior.js';

test('A first Longhouse tells a winter traveller what the night will cost before the vote', async t => {
  const s = settle({seed:31,lived:true,difficulty:'winter'}), {w} = s, p = w.players.p1;
  const prior = globalThis.document;
  const node = {dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document = {getElementById:()=>node};
  t.after(() => { if(prior) globalThis.document=prior; else delete globalThis.document; });

  const town = detail => {
    renderPanel({w,p,panel:{page:'camp',detail},room:null});
    return node.innerHTML;
  };
  const act = async action => {
    const result = await choose(s,action,async()=>{});
    assert.ok(result.ok,result.message);
    if(p.until>w.tick)move(s,p.until-w.tick,{});
  };
  const walk = (target,within) => {
    for(let i=0;distance(p,target)>within&&i<60;i++){
      const d=distance(p,target);
      move(s,4,{x:(target.x-p.x)/d,z:(target.z-p.z)/d,sprint:true});
    }
    assert.ok(distance(p,target)<=within,'Reached target by walking');
  };
  const gather = async key => {
    walk(geography(w.seed).nodes[key],3.1);
    assert.ok(interactions(w,p).some(a=>a.kind==='gather'&&a.key===key));
    await act({kind:'gather',key});
  };
  const before=town();
  assert.match(before,/Up to 8 h of sleep/);
  assert.doesNotMatch(before,/Shelter broth/);
  const visibleBefore=/At dawn 08:00 · Food 90 → 72 · Health 100 → 100/.test(before);
  assert.match(before,/data-do="siteWork" data-value="house"/);
  const saving=/Rest uses up to 10 Food instead of 18/.test(town('house'));
  const offer=conversation(w,p,'mara',context(w,p)).choices.find(c=>c.key==='grain');
  await act({kind:'choice',npc:'mara',choice:offer.id});
  await gather(1);
  await gather(0);
  for(const material of ['stone','wood']){
    const q=buildQuote(w,p,'house'),job=q.jobs.find(j=>j.material===material);
    await act({kind:'build',id:'house',rank:q.rank,material,amount:job.amount});
  }
  assert.equal(w.built.house,1);
  walk(PLACES.camp,2);
  await act({kind:'craft',id:'meal'});
  const displayed=Math.ceil(p.hunger), health=Math.ceil(p.health);
  const preview=town();
  assert.equal((town('house').match(/Rest uses up to 10 Food instead of 18/g)||[]).length,1);
  assert.match(preview,new RegExp('At dawn 08:00 · Food '+displayed+' → '+(displayed-10)+' · Health '+health+' → 100'));
  await act({kind:'rest'});
  assert.equal(Math.ceil(p.hunger),displayed-10);
  assert.equal(w.day,2);
  assert.equal(w.weather,'storm');
  assert.equal(p.warmth,100);
  assert.equal(p.wetness,0);
  assert.ok(visibleBefore,'The first night costs up to 18 Food.');
  assert.ok(saving,'The Longhouse reduces that cost to 10.');

  // Read the same night at the longhouse's real indoor fire.
  walk({x:-35,z:16},1);
  walk({x:-40,z:16.7},1);
  walk(DOORS.inn,3.6);
  await act({kind:'enter',id:'inn'});
  walk(stationPoint('inn',plan(w.seed,'inn').stations.find(q=>q.id==='rest')),2);
  assert.equal(interactions(w,p).find(q=>q.kind==='rest')?.label,
    'Sleep to dawn · Food '+restReading(w,p).food.join('→'));

  // A shared night is rendered from the viewing traveller's private stats.
  // A projected party fixture exercises a pending vote without a second host.
  const view=structuredClone(w);
  const self=view.players.p1;
  view.players.p2={...self,id:'p2',title:'Guest',sleepUntil:view.tick+500};
  self.hunger=.3;
  self.health=6.2;
  const party=()=>{
    renderPanel({w:view,p:self,panel:{page:'party'},room:{code:'abcdexyz01'}});
    return node.innerHTML;
  };
  assert.match(party(),/At dawn 08:00 · Food 1 → 1 · Health 7 → 45/);
  assert.match(party(),/Shelter broth lasts until dawn/);
  assert.match(party(),/Agree to rest/);
  assert.match(party(),/Guest wants to rest until dawn/);
  const guest=view.players.p2;
  guest.sleepUntil=0;
  self.sleepUntil=view.tick+500;
  assert.match(party(),/Waiting for Guest/);
  guest.online=false;
  assert.match(party(),/Everyone online has voted/);
  guest.online=true;
  guest.sleepUntil=self.sleepUntil;
  self.sleepUntil=0;
  // A remaining guest cannot change my reading. A change in my own
  // perception can leave every other meter untouched in an open menu.
  self.training.feeling='steady';
  const rested=panelStateKey(view,self,'party');
  guest.training={...self.training,feeling:'spent'};
  assert.doesNotMatch(party(),/worn out|could use some sleep/);
  self.training.feeling='tired';
  assert.notEqual(panelStateKey(view,self,'party'),rested);
  assert.match(party(),/I could use some sleep\..*At dawn 08:00/);
  assert.doesNotMatch(party(),/worn out/);
  self.training.feeling='spent';
  self.practiceWaiting=true;
  assert.match(party(),/I’m worn out\. I need sleep\..*skip the remaining practice/);
  delete self.practiceWaiting;
  const lowKey=panelStateKey(view,self,'party');
  self.hunger=23.2;
  assert.notEqual(panelStateKey(view,self,'party'),lowKey);
  assert.match(party(),/At dawn 08:00 · Food 24 → 14 · Health 7 → 45/);
  // A vote at 06:30 can no longer grant eight hours. The earlier
  // reading must change even when health, supplies and votes do not.
  const early=panelStateKey(view,self,'party');
  view.dayTime=view.dayLength*15/16;
  assert.notEqual(panelStateKey(view,self,'party'),early);
  assert.match(party(),/Up to 1 h 30 min of sleep/);
  view.dayTime=view.dayLength-1;
  assert.match(party(),/Less than 30 min to sleep/);
  delete view.lived;
  delete self.training;
  assert.doesNotMatch(party(),/of sleep|min to sleep/);
});

test('Night readings round like the HUD at the survival floor',()=>{
  const w={difficulty:'winter',built:{house:0,clinic:0}};
  const health=50.2;
  for(const [hunger,before,after] of [[0,0,1],[.01,1,1],[1,1,1],[17.99,18,1],[19.01,20,2]]){
    const p={hunger,health};
    assert.deepEqual(restReading(w,p),{food:[before,after],health:[51,77]});
    assert.equal(restRecovery(w,p).hunger,Math.max(1,hunger-18));
  }
  w.built.house=1;
  w.built.clinic=1;
  assert.deepEqual(restReading(w,{hunger:12.1,health}),{food:[13,3],health:[51,97]});
  w.difficulty='hearth';
  assert.deepEqual(restReading(w,{hunger:0,health:99.2}),{food:[0,0],health:[100,100]});
});
