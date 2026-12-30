import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../experiments/exile/telemetry.mjs', import.meta.url));
const at = Date.UTC(2026, 11, 27);
const event = (type, data = {}) => ({ type, data });
const setting = (name, from, to) => event('setting', { name, from, to });
const record = (runId, version, data, extra = {}) => ({
  kind: 'run', game: 'exile', runId, at, player: 'abcdef123456', build: { a: version }, ...extra,
  data: { format: 'kit-lab/1', started: at, ended: at + 60000, outcome: 'left', events: [], ...data },
});

function report(records, ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'exile-report-'));
  try {
    mkdirSync(join(dir, 'linked'));
    const html = join(dir, 'report.html'), csv = join(dir, 'report.csv');
    writeFileSync(join(dir, 'linked', 'test-exile-records.json'), JSON.stringify(records));
    const text = execFileSync(process.execPath, [cli, dir, '--html=' + html, '--csv=' + csv, ...args], { encoding: 'utf8' });
    const sheet = readFileSync(csv, 'utf8'), page = readFileSync(html, 'utf8');
    // The synthetic cells in these tests contain no commas or newlines.
    const [header, ...lines] = sheet.trim().split('\n'), keys = header.split(',');
    const rows = lines.map(line => Object.fromEntries(line.split(',').map((cell, i) => [keys[i], JSON.parse(cell)])));
    return { text, page, rows, all: [text, page, sheet].join('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('Exile distinguishes missing days and incomplete downloads without replacing a good report', t => {
  const dir = mkdtempSync(join(tmpdir(), 'exile-inbox-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const html = join(dir, 'report.html'), stub = join(dir, 'read.mjs');
  const id = 'b'.repeat(32), player = 'a'.repeat(32);
  const saved = record('c'.repeat(32), '2.3.0', {}, { player, session: 'e'.repeat(32) });
  writeFileSync(stub, `
    import { gzipSync } from 'node:zlib';
    const mode = process.env.MODE;
    if (process.argv[5].includes('/linked-index/')) {
      if (mode === 'outage') { console.error('offline'); process.exit(1); }
      if (mode === 'absent') { console.error('NoSuchKey'); process.exit(1); }
      if (mode === 'invalid') { console.log('{'); process.exit(0); }
      console.log(JSON.stringify({records: mode === 'empty' ? [] : [
        { game: 'exile', id: '${id}', player: '${player}' },
        { game: 'fox', id: 'f'.repeat(32), player: '${player}' }
      ]}));
    } else if (mode === 'truncated') {
      process.stdout.write(gzipSync('{"game":'));
    } else if (mode === 'bad-archive') {
      process.stdout.write('incomplete');
    } else if (mode === 'success' && process.argv[5].endsWith('/${id}.json.gz')) {
      process.stdout.write(gzipSync(JSON.stringify(${JSON.stringify(saved)})));
    } else { console.error('NoSuchKey'); process.exit(1); }
  `);
  const run = mode => spawnSync(process.execPath, [cli, dir, '--html=' + html, '--fetch=1'], {
    encoding: 'utf8', env: { PATH: dir, LAB_WRANGLER: process.execPath + ' ' + stub, MODE: mode }
  });
  writeFileSync(html, 'last complete report');
  for (const mode of ['outage', 'invalid', 'missing-record', 'bad-archive', 'truncated']) {
    const result = run(mode);
    assert.equal(result.status, 1, mode);
    assert.match(result.stderr, /incomplete/i);
    assert.doesNotMatch(result.stderr, new RegExp(id + '|' + player));
    assert.equal(readFileSync(html, 'utf8'), 'last complete report');
  }
  assert.match(run('absent').stderr, /no index/);
  const empty = run('empty');
  assert.equal(empty.status, 0, empty.stderr);
  assert.doesNotMatch(empty.stderr, /no index/);
  const good = run('success');
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /2\.3\.0/);
  assert.match(good.stderr, /1 new record/);
  const again = run('cache');
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /2\.3\.0/);
  assert.match(again.stderr, /0 new record/);
  const file = join(dir, 'raw', id + '.json');
  writeFileSync(file, '{"game":');
  const before = readFileSync(html, 'utf8');
  assert.equal(run('missing-record').status, 1);
  assert.equal(readFileSync(html, 'utf8'), before);
  const restored = run('success');
  assert.equal(restored.status, 0, restored.stderr);
  assert.match(restored.stderr, /1 new record/);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), saved);
});

test('Exile CLI joins a split journey once, keeps Convoy’s map and limits Alder fields', () => {
  const start = { mode: 'party', difficulty: 'road', camera: 'follow', look: 'river', learning: 'tree', touch: 'auto', name: 'SECRET' };
  const summary = { level: 4, days: 7, places: 9, generation: 2, charters: 3, trades: 8, wins: 1, works: 6, crafts: 12, note: 'SECRET' };
  const first = record('journey', '1.0.0', { part: 0, outcome: null, events: [event('action', { kind: 'SECRET' })] }, { player: 'SECRET-account' });
  const last = record('journey', '1.0.0', { part: 1, final: true, parts: 2, start, summary,
    events: [event('milestone', { outcome: 'charter' }), setting('learning', 'tree', 'list'),
      setting('keyboardRun', 'hold', 'toggle'), setting('keyboardRun', 'SECRET', 'SECRET'), event('error', { msg: 'SECRET' })] },
    { player: 'SECRET-account' });
  const convoy = record('old', '0.6-hf', { start: { build: '0.9.0', touch: true },
    events: [event('snap', { phase: 'Raid', t: 20, path: [2, 5, 8, 9], fps: 40, fpsMin: 25 }), event('raid')] });
  const r = report([last, first, convoy, first]);
  assert.doesNotMatch(r.all, /SECRET|\bperson\b/);
  assert.equal(r.rows.length, 2);
  const journey = r.rows.find(v => v.edition === 'Alder Valley');
  assert.equal(journey.who, 'unattributed');
  assert.equal(journey.actions, 1);
  assert.equal(journey.phase, '');
  for (const k of ['mode', 'camera', 'look', 'learning', 'touch']) assert.equal(journey[k], start[k]);
  for (const k of ['level', 'days', 'places', 'generation', 'charters', 'trades', 'wins', 'works', 'crafts']) assert.equal(journey[k], summary[k]);
  assert.match(journey.settings, /learning.*tree.*list/);
  assert.match(journey.settings, /keyboardRun.*hold.*toggle/);
  const old = r.rows.find(v => v.edition === 'Convoy');
  assert.equal(old.phase, 'Raid');
  assert.equal(old.raid, true);
  assert.equal(old.build, '0.9.0');
  assert.match(r.page, /<polyline/);
  for (const output of [r.text, r.page]) {
    assert.match(output, /Alder Valley/);
    assert.match(output, /Convoy/);
    assert.match(output, /raid began\s+1 \(100%\)/);
    assert.match(output, /learning.*tree.*list/);
  }
});

test('load failures and preference changes survive a day with no runs', () => {
  const between = (...events) => ({ outcome: 'between-runs', events });
  const r = report([
    record('broken', '0.6', between(event('loadFailed'))),
    record('prefs', '1.0.0', between(setting('camera', 'follow', 'eyes'), setting('music', 1, 0), event('SECRET', { what: 'SECRET' }))),
    record('bot', '0.6', between(event('loaded')), { runSource: 'agent' }),
  ]);
  for (const output of [r.text, r.page]) {
    assert.match(output, /0 runs/);
    assert.match(output, /loadFailed\s+1/);
    assert.match(output, /camera.*follow.*eyes/);
    assert.match(output, /music.*1.*0/);
  }
  assert.doesNotMatch(r.all, /SECRET|loaded/);
  assert.ok(r.rows.some(v => v.edition === 'Convoy' && v.event === 'loadFailed'));
  assert.ok(r.rows.some(v => v.edition === 'Alder Valley' && v.setting === 'camera' && v.to === 'eyes'));
});

test('private Notes markers describe a run separately from agent source, never a person or tutorial event', () => {
  const env={known:true,name:'do not publish',tester:'do not publish'};
  const inputs=[
    record('a','2.2.0',{part:0,outcome:null,env}),
    record('a','2.2.0',{part:1,parts:2,final:true,start:{mode:'solo'},events:[event('ride',{stage:'start'})]}),
    record('b','2.2.0',{env:{known:'true'}}),
    record('c','2.2.0',{}),
    record('d','2.2.0',{env},{runSource:'agent'}),
    record('e','2.2.0',{env,outcome:'between-runs',events:[event('loaded')]}),
  ];
  const regular=report(inputs),all=report(inputs,'--agents');
  assert.deepEqual(regular.rows.filter(r=>r.record==='run').map(r=>[r.who,r.notes]),
    [['unattributed','known'],['unattributed',''],['unattributed','']]);
  assert.equal(all.rows.find(r=>r.who==='agent').notes,'known');
  assert(all.rows.filter(r=>r.record!=='run').every(r=>r.notes===''));
  assert.match(regular.text,/private Notes/);
  assert.doesNotMatch(all.all,/do not publish/);
});

test('hidden sofar progress stays partial and bot flags apply to whole runs', () => {
  const sofar = { start: { mode: 'solo', camera: 'eyes', look: 'SECRET', difficulty: 'SECRET' },
    events: [event('milestone', { outcome: 'challenge', level: 5, days: 3, trades: 'SECRET' }), setting('SECRET', 'SECRET', 'SECRET')] };
  const inputs = [
    record('open', undefined, { outcome: null, part: 0, sofar }),
    record('agent', '1.0.0', { part: 0, outcome: null }, { runSource: 'agent' }),
    record('agent', '1.0.0', { part: 1, parts: 2, final: true, start: { mode: 'party' } }),
    record('autoplay', undefined, { start: { bot: true, build: '0.4' } }),
  ];
  const r = report(inputs);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].level, 5);
  assert.equal(r.rows[0].complete, false);
  assert.doesNotMatch(r.all, /SECRET|\bCamp\b|<svg/);
  const included = report(inputs, '--agents');
  assert.equal(included.rows.filter(v => v.who === 'agent').length, 2);
});

test('older exports without build tags retain the right metrics and camera settings', () => {
  const r = report([
    record('village', undefined, { start: { camera: 'eyes', look: 'river', touch: 'off' },
      summary: { generation: 3, days: 9 }, outcome: 'SECRET' }, { player: 'SECRET-account' }),
    record('keep', undefined, { events: [event('snap', { phase: 'Free', t: 30 }), setting('camera', 'mouse', 'fixed')] }),
  ]);
  assert.doesNotMatch(r.all, /SECRET/);
  assert.equal(r.rows.find(v => v.edition === 'Alder Valley').generation, 3);
  const convoy = r.rows.find(v => v.edition === 'Convoy');
  assert.equal(convoy.phase, 'Free');
  assert.match(convoy.settings, /camera.*mouse.*fixed/);
  assert.match(r.text, /camera.*mouse.*fixed/);
});

test('Exile measures visible reading across a long absence and duplicate parts, never treats absence as play', () => {
  const screen = (t, page) => ({ type: 'screen', t, data: { page, caption: 'SECRET' } });
  const first = record('read', '1.1.0', {
    part: 0, trace: [[-6, 'show'], [3200, 'hide']], outcome: null,
    events: [screen(200, 'pause'), screen(2400, 'market')],
  });
  const final = record('read', '1.1.0', {
    part: 1, final: true, parts: 2, start: { screens: 1, mode: 'solo' },
    trace: [[51200, 'show'], [52100, 'err', 'SECRET']],
    events: [screen(52000, 'field'), screen(54000, 'market'), screen(54010, 'market'),
      { type: 'refused', t: 55100, data: { kind: 'deal', player: 'SECRET' } },
      { type: 'step', t: 55500, data: { step: 'pin', destination: 'SECRET' } },
      { type: 'step', t: 55600, data: { step: 'SECRET' } },
      { type: 'refused', t: 55650, data: { kind: 'constructor' } },
      screen(55700, 'SECRET'), screen(58000, 'field')],
  });
  const r = report([final, first, first]);
  assert.equal(r.rows.length, 1);
  const [row] = r.rows;
  assert.equal(row.minutes, 1);
  assert.equal(row.visibleMinutes, 0.2);
  assert.equal(row.menuMinutes, 0.1);
  assert.equal(row.visits, 3);
  assert.equal(row.refused, 1);
  assert.equal(row.errors, 1);
  for (const s of [r.text, r.page]) {
    assert.match(s, /market\s+1\s+2\s+1\s+1\s+2\s+1\s+6\b/);
    assert.match(s, /deal\s+1\s+1\b/);
  }
  assert.doesNotMatch(r.all, /SECRET|abcdef|constructor/);
  const missing = report([final]);
  assert.equal(missing.rows[0].visibleMinutes, '');
  assert.equal(missing.rows[0].menuMinutes, '');
  const truncated = report([first,{ ...final, data: {...final.data, truncated: true}}]);
  assert.equal(truncated.rows[0].visibleMinutes, '');
  assert.equal(truncated.rows[0].menuMinutes, '');
  const reversed = report([first,{ ...final, data: {...final.data, trace: [[2, 'show']]}}]);
  assert.equal(reversed.rows[0].visibleMinutes, '');
  const old = report([record('old', '1.0.0', { trace: [[12000,'hide']] })]);
  assert.equal(old.rows[0].visibleMinutes, 0.2);
  assert.equal(old.rows[0].visits, '');
  assert.equal(old.rows[0].menuMinutes, '');
  assert.equal(old.rows[0].refused, '');
});

test('A recipe counts once per batch and a permanent orb fitting counts only in household crafts',async()=>{
  const {playSignals}=await import('../experiments/exile/frontier/signals.js');
  const {createWorld,addPlayer,command}=await import('../experiments/exile/frontier/simulation.js');
  const w=createWorld({difficulty:'winter'}),p=addPlayer(w,'p1');
  const signals=playSignals({event(){}});
  p.artifacts.push('mine');
  p.bag.glass=p.bag.iron=1;
  signals.begin(null,p);
  assert.ok(command(w,p.id,{kind:'fit',key:'mine',id:p.worn.hand}).ok);
  assert.equal(p.stats.craft,1);
  assert.equal(signals.end(p).batches,0);
  signals.begin(null,p);
  assert.ok(command(w,p.id,{kind:'craft',id:'meal'}).ok);
  assert.equal(p.bag.meal,2);
  assert.ok(command(w,p.id,{kind:'craft',id:'axe'}).ok);
  assert.equal(p.stats.craft,3);
  assert.equal(signals.end(p).batches,2);
});

test('One Marsh Bell stage earns a work credit before the project is complete',async()=>{
  const {playSignals}=await import('../experiments/exile/frontier/signals.js');
  const {createWorld,addPlayer,command}=await import('../experiments/exile/frontier/simulation.js');
  const {PLACES}=await import('../experiments/exile/frontier/valley.js');
  const w=createWorld(),p=addPlayer(w,'p1'),signals=playSignals({event(){}});
  w.tech.push('bellfounding');w.built.clinic=1;
  Object.assign(p,{x:PLACES.marsh.x,z:PLACES.marsh.z});
  Object.assign(p.bag,{wood:6,stone:3});
  signals.begin(null,p);
  assert.ok(command(w,p.id,{kind:'marshBell',phase:0,day:w.day}).ok);
  assert.equal(w.marshBell.phase,1);
  const summary=signals.end(p);
  assert.equal(summary.worksFinished,1);
  assert.match(report([record('bell','2.3.0',{summary})]).text,/each Marsh Bell stage/);
});

test('Only completed work in this visit counts, independent of accepted commands',async()=>{
  const {playSignals}=await import('../experiments/exile/frontier/signals.js');
  const events=[],signals=playSignals({event:(type,data)=>events.push(event(type,data))});
  const p={title:'SECRET',stats:{harvest:42,fish:4,build:12,craft:26},patterns:{SECRET:{day:4}}};
  signals.begin(null,p);
  signals.took('build',true);
  signals.took('build',true);
  signals.took('gather',true);
  signals.took('gather',true);
  signals.took('road',false,'learn');
  signals.took('road',true,'learn');
  signals.took('road',true,'SECRET');
  p.stats.build++;
  const end={...p,stats:{...p.stats,harvest:43,fish:5},patterns:{...p.patterns,second:{name:'SECRET'}}};
  const summary=signals.end(end);
  assert.deepEqual(summary,{harvests:1,catches:1,worksFinished:1,batches:0,patternsLearned:1,walksStarted:1});
  assert.deepEqual(signals.end(end),{});
  signals.begin(null,end);
  assert.deepEqual(signals.end(end),{harvests:0,catches:0,worksFinished:0,batches:0,patternsLearned:0,walksStarted:0});
  signals.begin(null,end);
  assert.deepEqual(signals.end(p),{},'a counter reset is missing evidence');
  const r=report([record('new','2.3.0',{summary,events}),record('old','2.2.0',{}),
    record('incomplete','2.3.0',{outcome:null,events:[event('milestone',summary)]}),
    record('damaged','2.3.0',{summary:{...summary,harvests:'SECRET',irrelevant:'SECRET'}})]);
  assert.doesNotMatch(r.all,/SECRET/);
  for(const [name,n] of Object.entries(summary)){
    assert.equal(r.rows[0][name],n);
    for(const row of r.rows.slice(1))assert.equal(row[name],'');
  }
  assert.match(r.text,/Harvests include catches/);
});

test('A project returning to Town is visible time and never a second personal choice', async () => {
  const { playSignals } = await import('../experiments/exile/frontier/signals.js');
  const events=[];
  const obs=playSignals({event:(type,data)=>events.push({type,data,t:events.length*1000})});
  obs.begin();
  obs.screen('camp','SECRET');
  obs.took('build',true);
  obs.screen(null,true);
  obs.screen('camp',true);
  obs.screen('camp',true);
  obs.screen(null);
  obs.screen('pack'); obs.screen(null); obs.screen('pack');
  obs.mark('priceCheck'); obs.mark('craftHere'); obs.mark('caughtWagon'); obs.mark('wagonExpired');
  obs.mark('SECRET');obs.screen(null);
  obs.end();
  assert.deepEqual(events.slice(0,5).map(e=>e.data),[
    {page:'camp'},{kind:'build'},{page:'field'},{page:'camp',resumed:true},{page:'field'},
  ]);
  assert.deepEqual(events.filter(e=>e.type==='step').map(e=>e.data.step),['priceCheck','craftHere','caughtWagon','wagonExpired']);
  const r=report([record('returned','2.1.0',{start:{screens:1},events,trace:[]})]);
  for(const s of [r.text,r.page]){
    assert.match(s,/camp\s+1\s+2\s+0\s+1\s+2\s+1\s+3\s+1\b/);
    assert.match(s,/pack\s+1\s+2\s+1\s+0\s+2\s+1\s+6\s+0\b/);
    assert.match(s,/wagonExpired\s+1\s+1\b/);
  }
  assert.doesNotMatch(r.all,/SECRET/);
});

test('screen and outcome reporting rejects raw control labels and never emits outside a run', async () => {
  const { playSignals } = await import('../experiments/exile/frontier/signals.js');
  const events = [];
  const obs = playSignals({event:(type,data) => events.push([type,data])});
  obs.screen('pause'); obs.took('study', true);
  obs.begin();
  obs.screen(null); obs.screen('talk'); obs.screen('talk');
  obs.screen('SECRET'); obs.mark('sell item SECRET'); obs.took('SECRET', true);
  obs.took('constructor', false); obs.took('toString', true); obs.took(['deal'], true);
  obs.took('choice', true); obs.took('contract', false); obs.took('contract', false);
  obs.screen('skills'); obs.mark('skillVisit'); obs.took('study', true); obs.screen(null); obs.end();
  obs.screen('party'); obs.mark('skillHint'); obs.took('contract', false);
  assert.deepEqual(events, [
    ['screen',{page:'talk'}],['action',{kind:'choice'}],['refused',{kind:'contract'}],
    ['screen',{page:'skills'}], ['step',{step:'skillVisit'}],['action',{kind:'study'}], ['screen',{page:'field'}]
  ]);
  obs.begin(); obs.took('contract', false);
  assert.equal(events.length, 8);
  obs.took('provision',true);
  obs.took('provision SECRET',false);
  obs.took({kind:'provision',key:'SECRET',site:'SECRET'},true);
  assert.deepEqual(events.slice(8), [['action',{kind:'provision'}]]);
});

test('version two records stay in Alder, including a partial run with no starting state',()=>{
  const {rows,all}=report([
    record('partial','2.0.0',{part:0,outcome:null}),
    record('return','2.0.0',{start:{renderer:'three'},summary:{renderer:'unity'}}),
    record('denied','2.0.1',{start:{renderer:'SECRET'},summary:{renderer:'SECRET'}})
  ]);
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>r.edition==='Alder Valley'));
  assert.deepEqual(rows.map(r=>r.build).sort(),['2.0.0','2.0.0','2.0.1']);
  assert.equal(rows.find(r=>r.firstRenderer==='three').lastRenderer,'unity');
  assert.doesNotMatch(all,/SECRET/);
});

test('a renderer change records one fixed label and never the graphics exception',async()=>{
  const {playSignals}=await import('../experiments/exile/frontier/signals.js');
  const events=[],s=playSignals({event:(type,data)=>events.push([type,data])});
  const web={engine:'three'},unity={engine:'unity'},lost={engine:'three',unity:{reason:'SECRET'}};
  s.picture(unity);s.begin(web);
  s.picture({atlas:true},true);s.picture(web);
  assert.deepEqual(events,[],'a deliberate display choice is not a renderer failure');
  for(const view of [unity,unity,lost,lost,{atlas:true},{atlas:true}])s.picture(view);
  s.end();s.picture(unity);
  // A failed loader on the title leaves no Unity object in the new scene.
  const recovered={engine:'three',unityUnavailable:true};
  s.begin(recovered);s.picture(recovered);s.picture(recovered);s.end();
  assert.deepEqual(events,[
    ['step',{step:'unityReady'}],['step',{step:'unityUnavailable'}],['step',{step:'mapFallback'}],
    ['step',{step:'unityUnavailable'}],
  ]);
});

test('a stalled party, detail changes and an unknown display cannot enter a stable window',()=>{
  const start={mode:'party',renderer:'unity',screens:1};
  const trace=Array.from({length:12},(_,i)=>[10000*(i+1),'fps',15+i,23+i,50+i,540]);
  const step=(t,name)=>({type:'step',t,data:{step:name}});
  const events=[
    step(10600,'autoLighter'),step(20290,'partyWaiting'),step(40500,'partyMoving'),
    step(51000,'autoSharper'),{type:'setting',t:62200,data:{name:'quality',to:'auto'}},
    {type:'setting',t:81110,data:{name:'display',to:'map'}},
    {type:'setting',t:102200,data:{name:'display',to:'auto'}},
  ];
  const r=report([record('field','2.3.0',{start,trace,events,ended:at+120000})]);
  for(const s of [r.text,r.page]){
    assert.match(s,/party\s+unity\s+1\s+2\s+22\s+30\s+57/);
    assert.match(s,/party\s+map\s+1\s+1\s+24\s+32\s+59/);
    assert.doesNotMatch(s,/party\s+three\s+1/);
  }
});

test('renderer timings keep complete, stable, visible field intervals separate from interactions',()=>{
  const start={mode:'party',renderer:'three',screens:1};
  const samples=[10000,20000,30000,40000,50000,60000].map((t,i)=>[t,'fps',15+i,23+i,50+i,540]);
  samples.splice(4,0,[42000,'hide'],[48000,'show']);
  const events=[
    {type:'screen',t:10300,data:{page:'market'}},
    {type:'step',t:10600,data:{step:'unityReady'}},
    {type:'screen',t:11200,data:{page:'field'}},
    {type:'step',t:31600,data:{step:'mapFallback'}},
  ];
  const data={start,summary:{renderer:'map'},trace:samples,events};
  const r=report([record('field','2.0.0',data),record('dropped','2.0.0',{...data,truncated:true})]);
  for(const s of [r.text,r.page]){
    assert.match(s,/market\s+2\s+2\s+0\s+0\s+1\s+1/);
    assert.match(s,/party\s+three\s+1\s+1\s+15\s+23\s+50/);
    assert.match(s,/party\s+unity\s+1\s+1\s+17\s+25\s+52/);
    assert.match(s,/party\s+map\s+1\s+1\s+20\s+28\s+55/);
  }
  const bad=report([record('damaged','2.0.0',{start,trace:[
    [10000,'fps',21,18,90,300],[20000,'fps',1,1,'SECRET',15],[30000,'fps',4,7,89,-200],
  ]})]);
  assert.doesNotMatch(bad.all,/SECRET|Stable field intervals/);
});

test('Alder reports fixed picture settings separately from the detail preset and drops unknown values', () => {
  const expected = { resolution: '65', dynamic: '0', distant: '1' };
  const good = record('fine', '2.3.0', {
    start: { quality: 'full', ...expected },
    events: [setting('resolution', 100, 95), setting('dynamic', 1, 0), setting('distant', '0', '1')],
  });
  const bad = record('other', '2.3.0', {
    start: { quality: 'high', resolution: '67', dynamic: '2', distant: 'SECRET' },
    events: [setting('resolution', 'SECRET', '64'), setting('dynamic', 'SECRET', 'SECRET')],
  });
  const r = report([good, bad]);
  assert.doesNotMatch(r.all, /SECRET/);
  const full = r.rows.find(row => row.quality === 'full');
  const high = r.rows.find(row => row.quality === 'high');
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(full[key], value);
    assert.equal(high[key], '');
  }
  assert.match(full.settings, /resolution 100 → 95/);
  assert.match(full.settings, /dynamic 1 → 0/);
  assert.match(full.settings, /distant 0 → 1/);
  assert.doesNotMatch(high.settings, /64/);
});
