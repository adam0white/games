import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dialogueVoice, recordedLine } from '../experiments/exile/frontier/dialogue-voice.js';
import { lines } from '../experiments/exile/frontier/voices/lines.js';
import { delivery } from '../experiments/exile/frontier/art/articulation.js';
import { choose, dialogue, timeline, createStory } from '../experiments/exile/frontier/story/index.js';

const files=new URL('../experiments/exile/frontier/voices/',import.meta.url);
const document=readFileSync(new URL('../docs/exile-voices.md',import.meta.url),'utf8');
const find=id=>lines.find(q=>q.id===id);
const wreck=find('wreck'),ride=find('ride');

test('Only issued recordings ship. The caption, recording and rig all identify the same take',()=>{
  assert.equal(lines.length,12);
  assert.deepEqual(readdirSync(files).sort(),['lines.js',...lines.map(q=>q.id+'.mp3')].sort());
  const script=['story/flood.js','ride-copy.js'].map(name=>readFileSync(new URL('../'+name,files),'utf8')).join('\n');
  for(const q of lines){
    const {id,text,person,duration,cues,gain}=q;
    assert.match(id,/^[a-z]+$/);
    const bytes=readFileSync(new URL(id+'.mp3',files));
    const hash=createHash('sha256').update(bytes).digest('hex');
    assert.ok(document.includes('| '+id+' | '+hash+' |'),id);
    assert.ok(script.includes(text),id);
    assert.equal(recordedLine(person,text),q);
    assert.ok(!recordedLine(person,text+'…'));
    assert.ok(!recordedLine(person==='mara'?'oda':'mara',text));
    assert.ok(duration>1&&duration<23&&gain>0&&gain<=1.5);
    const actor={p:{seed:person}};
    const pose=time=>delivery(actor,{utterance:{line:text,time,start:0,track:q}});
    let last=0,accent=0;
    for(const [time,phone,power] of cues){
      assert.ok(time>last&&time<duration,id+' '+time);
      last=time;
      const frame=pose(time);
      assert.equal(frame.track,q);
      if(['B','P','M'].includes(phone)){
        assert.equal(frame.seal,1,id+' '+phone);
        assert.equal(frame.open,0);
      }
      if(power>.45&&frame.accent>.03)accent++;
    }
    assert.ok(accent>0,id+' follows the recorded emphasis');
    assert.equal(pose(duration+.1).active,false);
  }
});

test('Mara cannot speak from a ledger or send someone to a dead witness. Her words are separate from the saved history.',()=>{
  for(const [key,role,id] of [['case','sefa','letter'],['cart','nell','cart'],['grain','nell','grain']]){
    const play=(over={})=>{
      const s=createStory(),ctx={day:1,site:'camp',...over};
      const opening=dialogue(s,'mara',ctx,'opening');
      const act=opening.choices.find(c=>c.key===key);
      const r=choose(s,'mara',act.id,ctx);
      assert.ok(r.ok,r.message);
      return {r,s,id:recordedLine('mara',opening.text)?.id};
    };
    const spoken=play();
    assert.equal(spoken.id,'wreck');
    assert.equal(recordedLine('mara',spoken.r.speech)?.id,id);
    assert.ok(!timeline(spoken.s)[0].text.includes(spoken.r.speech));
    const silent=play({deceased:[role]});
    assert.ok(!silent.r.speech);
    assert.deepEqual(silent.s,spoken.s);
    for(const ctx of [{deceased:['mara']},{record:true}]){
      const page=play(ctx);
      assert.ok(!page.id);
      assert.ok(!page.r.speech);
    }
  }
});

function bench(){
  const b={active:true,now:0,loads:0,starts:[],stops:0,wire:0,duration:wreck.duration};
  const ctx=b.ctx={
    state:'running',currentTime:8,destination:{},
    decodeAudioData:async()=>({duration:b.duration}),
    createBufferSource:()=>({
      connect(){b.wire++},disconnect(){b.wire--},
      start(t){b.starts.push(t);b.source=this;},stop(){b.stops++}
    }),
    createGain:()=>({gain:{},connect(){b.wire++},disconnect(){b.wire--}})
  };
  const voice=dialogueVoice({
    context:()=>ctx,enabled:()=>b.active,now:()=>b.now,
    request:(href,opts)=>{b.loads++;b.signal=opts.signal;return b.download??{ok:true,arrayBuffer:()=>new ArrayBuffer(4)};}
  });
  return Object.assign(b,voice,{say:(q=wreck,cover=false)=>voice.read(q.person,q.text,cover)});
}
test('Native output time drives speech, even after dropped frames. A redrawn line does not restart',async()=>{
  const b=bench();
  b.say();await settle();
  assert.equal(b.loads,1);assert.equal(b.wire,2);
  assert.deepEqual(b.starts,[8.045]);
  b.now=8900;b.ctx.currentTime=8.045+3;
  b.ctx.getOutputTimestamp=()=>({contextTime:8.045+2.94});
  assert.ok(Math.abs(b.say().time-2.94)<1e-8);
  b.ctx.getOutputTimestamp=()=>({contextTime:2});
  assert.ok(Math.abs(b.say().time-2.94)<1e-8,'an output timestamp cannot rewind a word');
  b.ctx.currentTime=8.045+wreck.duration+7;
  b.source.onended();
  assert.equal(b.wire,0);assert.ok(b.say().time>wreck.duration);
  assert.deepEqual(b.starts,[8.045]);
  b.stop();b.say();await settle();
  assert.equal(b.starts.length,2);assert.equal(b.loads,1);
  b.read();
  assert.equal(b.stops,1);assert.equal(b.wire,0);
});

test('A book, background tab or lost consent silences the current speaker. Replay is explicit',async()=>{
  for(const off of [b=>b.say(wreck,true),b=>b.hold(),b=>{b.active=false;b.say();}]){
    const b=bench();
    b.say();await settle();off(b);
    assert.equal(b.wire,0);assert.equal(b.stops,1);
    b.active=true;
    assert.ok(b.say().time>wreck.duration);
    assert.equal(b.starts.length,1);
    b.stop();b.say();await settle();
    assert.equal(b.starts.length,2);
    b.duration=ride.duration;b.say(ride);await settle();
    assert.equal(b.stops,2);assert.equal(b.starts.length,3);
  }
  const muted=bench();muted.active=false;
  assert.equal(muted.say(),undefined);
  assert.equal(muted.loads,0);
});

test('A late download or decode can never play over a reply, an empty scene or an expired line',async()=>{
  for(const fetch of [false,true]){
    for(const cancel of [b=>b.read(),b=>b.hold(),b=>{b.now=1501;b.say()},b=>b.read('oda',wreck.text)]){
      const b=bench(),delayed=Promise.withResolvers();
      if(fetch)b.download=delayed.promise;
      else b.ctx.decodeAudioData=()=>delayed.promise;
      b.say();await settle();cancel(b);
      delayed.resolve(fetch?{ok:true,arrayBuffer:()=>new ArrayBuffer(4)}:{duration:wreck.duration});
      await settle();
      if(fetch)assert.ok(b.signal.aborted);
      assert.equal(b.starts.length,0);assert.equal(b.wire,0);
    }
  }
});

test('A failed request, incompatible clip or suspended context falls back quietly without a request loop',async()=>{
  for(const fault of [b=>b.download={ok:false},b=>b.duration+=.9,b=>b.ctx.state='suspended',
    b=>b.ctx.decodeAudioData=async()=>{throw Error('bad mp3')}]){
    const b=bench();fault(b);
    b.say();await settle();
    b.now=1700;assert.equal(b.say(),undefined);
    b.ctx.state='running';
    for(let i=0;i<100;i++)assert.equal(b.say(),undefined);
    assert.ok(b.loads<=1);assert.equal(b.wire,0);
    b.stop();b.ctx.decodeAudioData=async()=>({duration:wreck.duration});b.download=null;
    b.say();await settle();
    assert.equal(b.starts.length,1);
  }
});
