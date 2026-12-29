import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { PLACES, depth, ground, riverX } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BEACON, NEEDLE_BELL, NEEDLE_CHIME, NEEDLE_SIGHT } from '../experiments/exile/frontier/needle.js';
import { survey, surveyActions, surveyReading } from '../experiments/exile/frontier/survey.js';

function start(){
  const w=createWorld({seed:31}),p=addPlayer(w,'p1');
  w.weatherFronts=true;
  const read=(id,who=p,old=false)=>{
    const {x,z}=id==='bell'?NEEDLE_BELL:PLACES[id];
    Object.assign(who,{x,z});
    const actions=[];
    surveyActions(w,who,a=>actions.push(a));
    const a=actions.find(a=>a.id===id);
    assert.equal(a?.measure,true);
    const result=old?survey(w,who,id,true):command(w,who.id,a);
    assert.ok(result.ok,result.message);
    w.tick=w.dayTime=who.until;
    return result;
  };
  return {w,p,read};
}

test('The flood notch records the deepest water across King’s Ford even when the river falls later',()=>{
  const {w,read}=start();
  w.flood=.96;
  const cross=riverX(-111,w.seed);
  const section=Array.from({length:81},(_,i)=>depth(w,cross-10+i/4,-111));
  const r=read('falls');
  assert.equal(w.marks.falls.cm,Math.round(100*Math.max(...section)));
  assert.match(r.message,/130 cm/);
  w.flood=.16;
  assert.equal(surveyReading(restore(JSON.stringify(w)),'falls'),r.message);
  read('summit');
  for(const [id,cm] of [['falls',38],['falls',135],['falls',54.1],['falls','54'],['falls',null],['summit',54]]){
    const bad=structuredClone(w);
    bad.marks[id].cm=cm;
    assert.throws(()=>restore(JSON.stringify(bad)));
  }
});

test('The sight reports true azimuth and slant range from the alidade to the cup',()=>{
  const {w,read}=start();
  const {x,z,angle}=NEEDLE_BEACON,s=NEEDLE_SIGHT,c=NEEDLE_CHIME;
  const east=c.x-(x+s.x*Math.cos(angle)+s.z*Math.sin(angle));
  const north=z+s.z*Math.cos(angle)-s.x*Math.sin(angle)-c.z;
  const up=c.y-ground(x,z,w.seed)-s.h;
  const azimuth=(Math.atan2(east,north)*180/Math.PI).toFixed(1);
  const range=Math.round(Math.hypot(east,north,up));
  const r=read('summit');
  assert.ok(r.message.includes(azimuth+'° true · '+range+' m'));
  assert.ok(w.events.find(e=>e.seq===r.surveyEvent).text.includes(r.message));
});

test('The bell gives the public forecast and private payment even if a friend claims their copy during the same peal',()=>{
  const {w,p,read}=start(),q=addPlayer(w,'p2');
  read('falls',q);read('summit');
  const {coin,glass}=p.bag;
  const first=read('bell'),second=read('bell',q);
  const peal=w.events.find(e=>e.seq===first.surveyEvent);
  assert.equal(peal.kind,'bell');
  assert.equal(second.surveyEvent,undefined);
  for(const text of [first.message,second.message,peal.text])assert.match(text,/Day 2 storm · Day 3 clear · Map → Town/);
  assert.doesNotMatch(peal.text,/Meridian|crowns/);
  assert.match(first.message,/Meridian orb.*1 river glass.*6 crowns/);
  assert.equal(p.bag.coin,coin+6);
  assert.equal(p.bag.glass,glass+1);
  assert.equal(command(w,p.id,{kind:'survey',id:'bell'}).ok,false);
  assert.equal(p.bag.coin,coin+6);
});

test('Replaying earlier survey commands preserves their event text and never infers a historical depth',()=>{
  const {w,read}=start();
  for(const id of ['falls','summit','bell'])read(id,undefined,true);
  const previous=restore(JSON.stringify(w));
  assert.deepEqual(previous.marks.falls,{by:'p1',at:0});
  assert.match(surveyReading(previous,'falls'),/depth unrecorded/);
  assert.deepEqual(previous.events.slice(-3).map(e=>e.text),[
    'Rowan took a reading at King’s Ford.',
    'Rowan took a reading at Greyspine.',
    'Rowan rang the bell. Two-day forecast in Map → Town.',
  ]);
});

test('the survey plate names only missing marks and never bills a failed command',()=>{
  const {w,p}=start();
  Object.assign(p,{x:NEEDLE_BELL.x,z:NEEDLE_BELL.z});
  const read=()=>{
    const before=JSON.stringify(w),actions=[];
    surveyActions(w,p,a=>actions.push(a));
    assert.equal(JSON.stringify(w),before);
    return actions.find(a=>a.id==='bell');
  };
  const mark={by:p.id,at:0};
  assert.equal(read().kind,'plate');
  assert.match(read().text,/King’s Ford.*Greyspine/);
  w.marks.summit=mark;
  assert.equal(read().kind,'plate');
  assert.match(read().text,/King’s Ford/);
  assert.doesNotMatch(read().text,/Greyspine/);
  delete w.marks.summit;w.marks.falls=mark;
  assert.match(read().text,/Greyspine/);
  assert.doesNotMatch(read().text,/King’s Ford/);
  w.marks.summit=mark;
  assert.equal(read().kind,'survey');
  assert.equal(read().label,'Ring the survey bell');
});
