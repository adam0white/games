import {holdFrames,flatMoon} from './harness.mjs';
import {through} from './harness.mjs';
// Observe real kit start/hold and Fox Web Audio graph construction. No
// speakers, timers or browser needed. Ignore phase cancellation entirely.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const oldHouse = JSON.parse(gunzipSync(readFileSync(new URL('./page-040.json.gz', import.meta.url))));
Object.assign(oldHouse.run,{screen:'house',mode:'take',job:1});
oldHouse.at=Date.now();
import { words as W } from './text.js';
import { makeSound } from './sound.js';
import { page, environment } from './harness.mjs';
import { roster } from './test-roster.mjs';
import { performanceCopy } from './copy.js';

let sources, context;
const gainEvents = [];
function node(fields = {}) {
  return { ...fields, connect(n) { this.out = n; return n; }, disconnect() { this.out = null; } };
}
class Context {
  constructor() {
    this.destination = {};
    this.sampleRate = 48000;
    this.currentTime = 0;
    this.state = 'running';
    sources = [];
    context = this;
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  createGain() {
    return node({ gain: {
      value: 1,
      setValueAtTime(...a) { gainEvents.push(['start', ...a]); },
      linearRampToValueAtTime(...a) { gainEvents.push(['ramp', ...a]); },
      setTargetAtTime(...a) { gainEvents.push(['duck', ...a]); },
    } });
  }
  createBuffer(channels, size, hz) {
    const data = new Float32Array(size);
    return { getChannelData: () => data, duration: size / hz };
  }
  createOscillator() { return Object.assign(this.createBufferSource(), { frequency: {} }); }
  createBufferSource() {
    return node({
      start(at) { this.at = at; sources.push(this); },
      stop(at) { if (at == null) this.stopped = true; else this.until = at; },
    });
  }
}
const connected = () => sources.filter(s => s.out?.out?.out === context.destination && !s.stopped);
function silent() {
  assert.equal(context.state, 'suspended');
  assert.equal(connected().length, 0);
  assert.ok(sources.every(s => s.stopped && !s.out));
}
function room() {
  assert.equal(context.state, 'running');
  assert.deepEqual(connected().filter(s => s.frequency || s.loop).map(s => s.frequency.value), [87.3,131.1,132.4]);
}
function bound() {
  const notes = connected();
  for (const s of notes) if (s.buffer) {
    let max = 0;
    for (const x of s.buffer.getChannelData(0)) max = Math.max(max, Math.abs(x));
    assert.ok(max > 0 && max <= 1);
  }
  return Math.max(...notes.map(s => notes.reduce((sum, v) =>
    sum + (v.at <= s.at && s.at < v.at + (v.buffer?.duration ?? Infinity) ? v.out.gain.value : 0), 0)));
}
import {applauseBytes} from './applause.js';
const mp3=readFileSync(new URL('./audio/applause.mp3',import.meta.url));
assert.equal(createHash('sha256').update(mp3).digest('hex'),'8a38d19fdc81d564414203cb4bc0d2c5a35849390ab790cc94a8f3ebf0243c52');
let requests=0, decodes=0, failure='missing';
const bytes=()=>{
  requests++;
  return failure==='missing'?null:applauseBytes();
};
const sample={duration:6.3,getChannelData:()=>[.5,-1]};
Context.prototype.decodeAudioData=async bytes=>{
  decodes++;
  assert.deepEqual(Buffer.from(bytes),mp3);
  if(failure==='decode')throw Error('corrupt audio');
  return sample;
};
environment();
window.AudioContext = Context;
let enabled = true;
const fx = makeSound(() => enabled,undefined,bytes);
assert.equal(requests,0);
fx.start();
fx.start();
assert.equal(requests,0, 'unlock does not read applause');
room();
const local = {lang:'en-GB',localService:true};
const remote = {lang:'en-US',localService:false};
const said = [];
let cuts = 0;
function narrator(available) {
  window.speechSynthesis = {getVoices:()=>available, speak:line=>said.push(line), cancel:()=>cuts++};
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text=text; } };
}
narrator([remote,{lang:'fr',localService:true}]);
fx.tell(W.storyLines[0]);
assert.equal(said.length,0);
narrator([remote,local]);
fx.tell(W.storyLines[0]);
assert.equal(said.pop().voice,local);
fx.cancel();
assert.equal(cuts,1);
const beat = { step:1, first:100, third:180, knocks:[100,140,180] };
fx.rhythm(beat, 99);
fx.rhythm(beat, 99);
assert.equal(connected().length, 6);
for (let i = 0; i < 3; i++) fx.knock(true);
fx.echo();
assert.equal(connected().length, 11, 'three helpers, one echo and the scheduled knock train');
const combined = bound();
assert.ok(combined > 0 && combined < 1);
for(let n=1;n<=20;n++)fx.light(n,n===20);
assert.ok(bound()<1,'counted echoes share the existing peak limit');
for (let k = 0; k < 16; k++) {
  fx.note(k % 4);
  fx.gust();
  fx.prop('wicks');
  fx.prop('seats');
  fx.paper();
  fx.echo();
}
const maximum = bound();
assert.ok(maximum <= .900001);
room();
fx.cancel();
assert.ok(connected().every(s => s.at <= context.currentTime));
fx.stop();
silent();
fx.start();
room();
assert.equal(connected().length, 3, 'no tails after release');
fx.catch();
assert.deepEqual(connected().slice(-3).map(v=>v.at),[0,.063,.126]);
assert.ok(bound()<=.900001);
fx.stop();fx.start();
for (const [weight,count] of [['small',1],['medium',2],['large',4]]) {
  fx.unfold(weight);
  assert.equal(connected().length,3+1+count);
  assert.ok(bound()<=.900001);
  fx.stop(); fx.start();
}
await fx.applaud(true);
assert.equal(requests,1);
const hands=connected().filter(s=>s.buffer);
assert.equal(hands.length,26);
assert.equal(new Set(hands.map(s=>s.buffer)).size,4);
assert.ok(hands.at(-1).at-hands[0].at>1.5);
assert.ok(bound()<=.900001);
fx.stop();silent();fx.start();
console.log('PASS applause uses four voices, 26 claps and stops with the room');
const voices=new Set();
for(let n=1;n<=8;n++) {
  fx.unfold('small',n);
  voices.add(connected().at(-1).buffer);
  fx.stop(); fx.start();
}
assert.equal(voices.size,8);
console.log('PASS one, two and four notes, plus eight distinct visitor voices');
fx.retell(1);
assert.equal(connected().length,5,'one answering knock and one vowel');
assert.ok(connected().at(-1).at > connected().at(-2).at);
assert.ok(bound() <= .900001);
enabled = false;
fx.stop();
fx.start();
fx.paper();
silent();
assert.equal(requests,1);
assert.equal(decodes,0);
for(const mode of ['decode','ok']){
  failure=mode;
  const sound=makeSound(()=>enabled,undefined,bytes);
  const before=requests;
  sound.start();
  assert.equal(requests,before);
  enabled=true;
  sound.start();
  const delayed=sound.applaud();
  sound.stop();sound.start();
  await delayed;
  assert.equal(connected().length,3);
  await sound.applaud(true);
  const recording=connected().filter(n=>n.buffer);
  if(mode==='decode')assert.equal(recording.length,26);
  else {
    assert.equal(recording.length,1);
    assert.equal(recording[0].buffer,sample);
    assert.equal(recording[0].until,undefined);
    sound.stop();silent();sound.start();
    await sound.applaud();
    const cut=connected().at(-1);
    assert.equal(cut.buffer,sample);
    assert.equal(cut.until-cut.at,2.5);
    assert.deepEqual(gainEvents.at(-1),['ramp',0,cut.until]);
    assert.ok(bound()<=.900001);
    enabled=false;
    await sound.applaud(true);
    assert.equal(connected().length,4);
  }
  sound.stop();silent();enabled=false;
  assert.equal(requests,before+1);
}
assert.equal(decodes,2);
console.log('PASS one lazy decode, full Bow, 2.5 s fade, mute and interrupted load, missing and corrupt fallbacks');
// Follow the real Curtain → Bow → confirm listeners. Opening the ticket
// must be silent apart from paper. Only its confirmation plays a full crowd.
{
  const ready=structuredClone(oldHouse);
  Object.assign(ready.run.company,{echoes:895000,applause:2,bookings:2});
  ready.at=Date.now();
  const stage=await page(320,568,JSON.stringify(ready));
  window.AudioContext=Context;
  window.fire('pointerdown');through(stage);
  stage.click('encore');
  assert.equal(connected().filter(s=>s.buffer===sample).length,0);
  stage.click('reset');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!stage.get('drawer').open && stage.get('returnChart').open);
  const crowd=connected().filter(s=>s.buffer===sample);
  assert.equal(crowd.length,1);
  assert.equal(crowd[0].until,undefined);
  assert.ok(crowd[0].out.gain.value>0);
  window.fire('pagehide');silent();
  console.log('PASS Bow confirmation plays the full recording once through the theatre bus');
}
const moon = roster.get(1);
const sim = moon.create({mode:'take',seed:12});
while (!sim.done()) sim.step(moon.bots.careful(sim));
for (const speed of [1,3]) {
  const copy = performanceCopy(moon, sim.result().take);
  let echoes = 0;
  while (!copy.done()) copy.step(speed, { echo() { echoes++; }, knock() {}, note() {} });
  assert.equal(echoes, 1, 'one answer per moon copy');
}

const p = await page(414,725,JSON.stringify(oldHouse));
window.AudioContext = Context;
const session = navigator.audioSession;
navigator.audioSession = Object.assign(new EventTarget(), { state: 'active' });
window.fire('pointerdown');
room();
assert.equal(navigator.audioSession.type, 'ambient');
assert.deepEqual(gainEvents.slice(-2), [['start', 0, 0], ['ramp', 1, .012]]);
navigator.audioSession.state = 'interrupted';
navigator.audioSession.dispatchEvent(new Event('statechange'));
assert.deepEqual(gainEvents.at(-1), ['duck', .2, 0, .025]);
navigator.audioSession.state = 'active';
navigator.audioSession.dispatchEvent(new Event('statechange'));
assert.deepEqual(gainEvents.at(-1), ['duck', 1, 0, .025]);
navigator.audioSession = session;
through(p); p.click('begin'); through(p);
room();
p.click('retake');
p.event('down',200);
p.frames(12);
assert.ok(connected().length > 3);
p.click('pauseTake');
silent();
function sound(value) {
  const row = p.get('choices').children.find(el => el.dataset.setting === 'sound');
  row.children.find(el => el.dataset.value === value).click();
}
sound('off');
p.click('back');
silent();
p.click('pauseTake');
sound('on');
silent();
p.click('back');
room();
assert.ok(p.get('threadButton').hidden);
p.click('pauseTake');
silent();
p.click('back');
room();
window.fire('blur');
silent();
window.fire('focus');
silent();p.click('back');room();
document.hidden = true;
document.fire('visibilitychange');
silent();
window.fire('pagehide');
silent();
console.log('PASS one bed, single Moon echo, pause/inspector/blur/hide/mute cut tails and scheduled cues');
console.log('PASS 3 helpers + show + wood ≤',combined.toFixed(3),'· stress ≤',maximum.toFixed(3));

for (const [setting,lines] of [['on',5],['off',0]]) {
  const scene=await page(414,725,new Map([['fox:set:sound',setting],['fox:set:narration',lines?'off':'available']]));
  window.AudioContext=Context;
  narrator([remote,local]);
  window.fire('pointerdown');
  scene.click('begin');
  assert.equal(said.length,0);
  scene.event('down',207);
  holdFrames(scene,207,1319);
  assert.deepEqual(said.map(x=>x.text),W.storyLines.slice(0,lines).map(x=>x.slice(1,-1)));
  scene.frames(2);
  const before=sources.length;
  scene.frames(248);
  assert.equal(sources.length,before,'there is no fourth knock while waiting for release');
  assert.deepEqual(said.slice(lines).map(x=>x.text), lines?[W.prompt,W.prompt,W.prompt]:[]);
  assert.ok(said.every(x=>x.voice===local));
  window.fire('pagehide');
  said.length=0;
}
console.log('PASS five guided lines, local English only, cancellation and captions alone');


