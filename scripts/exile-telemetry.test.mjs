import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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
