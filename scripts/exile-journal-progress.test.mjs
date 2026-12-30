import assert from 'node:assert/strict';
import test from 'node:test';
import {addPlayer,command,createWorld} from '../experiments/exile/frontier/simulation.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {renderPanel} from '../experiments/exile/frontier/panels.js';
import {conversation} from '../experiments/exile/frontier/story/coat-scenes.js';
import {journal} from '../experiments/exile/frontier/story/index.js';
import {context} from '../experiments/exile/frontier/life.js';
import {WORKERS} from '../experiments/exile/frontier/valley.js';
import {pinnedMission} from '../experiments/exile/frontier/wayfinding.js';
import {act,ask,atMill} from './exile-coat-fixture.mjs';
import {census} from '../experiments/exile/frontier/sounder.js';

function read(w,id='p1',solo){
  const copy=project(w,id),p=copy.players[id];
  const before=JSON.stringify(copy),host={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  const original=globalThis.document;
  globalThis.document={getElementById:()=>host};
  let journal,summary;
  try{
    renderPanel({w:copy,p,solo,panel:{page:'journal'}});
    journal=host.innerHTML;
    assert.doesNotMatch(journal,/data-section="progress"/,'Keep the counters off the quest list');
    renderPanel({w:copy,p,solo,panel:{page:'journal',section:'progress'}});
    summary=host.innerHTML.match(/<section [^>]*data-section="progress"[^>]*>[\s\S]*?<\/section>/)?.[0]||'';
    assert.equal(!!summary,journal.includes('data-do="readSection" data-value="progress"'),'A locked record cannot be opened directly');
  }finally{if(original)globalThis.document=original;else delete globalThis.document;}
  assert.equal(JSON.stringify(copy),before,'Reading progress must not alter the world');
  return {journal,html:summary,text:summary.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()};
}

test('a first charter unlocks a separate record for its household only',()=>{
  const w=createWorld({seed:229,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const peer=addPlayer(w,'p2');
  peer.story.opening='cart';
  for(const key of ['cart','loan','owed','names','wheels','commons']){
    assert.equal(read(w).html,'');
    const {npc,id}=journal(p.story,context(w,p)).find(q=>q.id==='opening'||q.id==='bread');
    const {x,z}=WORKERS.find(q=>q.id===npc);
    Object.assign(p,{x,z});
    const choice=conversation(w,p,npc,context(w,p),id).choices.find(q=>q.key===key).id;
    const result=command(w,p.id,{kind:'choice',npc,choice});
    assert.ok(result.ok,result.message);
  }
  const {html,text}=read(w);
  assert.match(html,/data-section="progress"><h3>Household progress<\/h3>/);
  assert.match(text,/Generation 1.*1 of 3 charters/);
  assert.equal(read(w,'p2').html,'');
  const target=html.match(/data-do="pin" data-value="(task-[^"]+)"/)[1];
  assert.equal(pinnedMission(w,p,target).done,false);
  assert.doesNotMatch(html,/data-do="act"|signTransfer|The Borrowed Coat/);
});

test('the journal marks the completed generation even with further quests available',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth',full:true,lived:true}),p=addPlayer(w,'p1');
  const peer=addPlayer(w,'p2');
  p.story.opening=peer.story.opening='cart';
  p.story.endings={bread:'commons',river:'ferries'};
  assert.doesNotMatch(read(w).journal,/Three charters settled/);
  p.story.endings.crown='assembly';
  const {journal}=read(w);
  assert.match(journal,/Three charters settled/);
  assert.match(journal,/The village oven · A fleet of six · Thirteen chairs/);
  assert.match(journal,/data-do="readSection" data-value="settled"/);
  assert.match(journal,/Outcomes · 3/);
  assert.match(journal,/Choose a successor at the household chest\. You keep playing until you sign/);
  assert.match(journal,/data-do="panel" data-value="family"/);
  assert.match(journal,/Thirteen Keys/);
  assert.doesNotMatch(read(w,'p2').journal,/Three charters settled/);
  p.story.generation=2;p.story.legacy={endings:p.story.endings,rank:'craft',from:'Rowan'};
  p.stats.charters=3;p.story.endings={};
  assert.doesNotMatch(read(w).journal,/Three charters settled/);
});

test('the next generation keeps patterns and flags, while charters start again',()=>{
  const w=createWorld({seed:87201,difficulty:'winter',full:true,lived:true}),p=addPlayer(w,'p1');
  p.story.opening='cart';p.story.generation=2;p.stats.charters=3;
  p.story.legacy={endings:{bread:'commons',river:'reeds',crown:'reign'},rank:'craft',from:'Rowan'};
  p.patterns.joiner={name:'Cora',day:1,site:'camp',meters:50};
  w.deceased=['carrier-joiner','carrier-tailor'];
  w.unavailable=['carrier-bowyer'];
  p.records.ferry={wins:2,day:1,best:30,pennant:false};
  p.records.relay={wins:1,day:1,best:40,pennant:true};
  const {sites}=census(w,p);
  assert.equal(sites.length,2);
  p.artifacts.push('sketch-'+sites[0].id);
  const {html,text}=read(w);
  assert.match(text,/Generation 2.*0 of 3 charters/);
  assert.match(html,/data-value="task-2-/);
  assert.match(text,/1 learned · 4 to learn · 1 no longer taught/);
  assert.doesNotMatch(text,/Cora|died|death|Hold the road|Red/);
  assert.match(text,/1 of 2 flags/);
  assert.match(text,/1 of 2 sketches/);
  assert(html.includes('data-do="pin" data-value="'+sites[1].id+'"'));
  assert(!html.includes('data-value="'+sites[0].id+'"'));
  assert.match(text,/0 of 12 inventions/);
  const key=()=>panelStateKey(w,p,'journal');
  let previous=key();
  p.records.ferry.pennant=true;
  assert.notEqual(key(),previous);previous=key();
  p.patterns.smith={name:'Edric',day:1,site:'mine',meters:50};
  assert.notEqual(key(),previous);
  assert.match(read(w).text,/2 learned · 3 to learn · 1 no longer taught.*2 of 2 flags/);
});

test('a road household keeps the older tree and sees no dead ends',()=>{
  const w=createWorld({seed:87201,difficulty:'road'}),p=addPlayer(w,'p1');
  p.story.opening='cart';p.story.endings={bread:'commons',river:'reeds',crown:'reign'};
  p.artifacts=census(w,p).sites.map(q=>'sketch-'+q.id);
  w.deceased=w.carriers.map(c=>'carrier-'+c.trade);
  w.tech.push('kiln');
  const {html,text}=read(w);
  assert.match(text,/3 of 3 charters/);
  assert.match(text,/0 learned · 6 no longer taught/);
  assert.match(text,/1 of 11 inventions/);
  assert.match(text,/0 of 3 flags/);
  assert.doesNotMatch(html,/data-do="pin"|Find teacher|Find trail|to learn/);
});

test('the final lesson and invention point to their own pages without starting either',()=>{
  const w=createWorld({seed:87201,difficulty:'iron',full:true,lived:true}),p=addPlayer(w,'p1');
  p.story.opening='cart';p.story.endings.bread='commons';
  for(const trade of ['joiner','smith','tailor','cobbler'])p.patterns[trade]={day:1};
  w.deceased=['carrier-sailor'];
  w.tech=['kiln','smith','steel','bellfounding','weaving','rigging','hoist','garden','medicine','waterwheel','dikes'];
  const {html,text}=read(w);
  assert.match(text,/4 learned · 1 to learn · 1 no longer taught/);
  assert.match(html,/data-do="workshop" data-value="bowyer"/);
  assert.match(html,/data-do="researchLink" data-value="ledger"/);
  assert.match(text,/11 of 12 inventions Plan Dispatch ledger/);
  assert.doesNotMatch(html,/data-do="act"/);
  p.patterns.bowyer={day:2};
  w.tech.push('ledger');
  const done=read(w);
  assert.match(done.text,/5 learned · 1 no longer taught.*12 of 12 inventions/);
  assert.doesNotMatch(done.html,/data-do="workshop"|data-do="researchLink"/);
});

test('A temporary or unsaved household can export an earned custom before leaving',()=>{
  const {w,p}=atMill();
  const journal=solo=>read(w,p.id,solo).journal;
  assert.doesNotMatch(journal({temporary:true}),/New Game\+|data-do="export"/);
  act(w,p,ask(w,p,'nell','seam'));
  assert.doesNotMatch(journal(null),/New Game\+|data-do="export"/);
  for(const solo of [{temporary:true},{problem:'Storage full.'}]){
    assert.match(journal(solo),/New Game\+.*Export before leaving.*data-do="export"/);
    assert.doesNotMatch(journal(solo),/Households/);
  }
  assert.match(journal({}),/New Game\+.*Households/);
  assert.doesNotMatch(journal({}),/data-do="export"/);
});
