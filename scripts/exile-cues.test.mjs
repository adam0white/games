import assert from 'node:assert/strict';
import test from 'node:test';
import { contactSurface, ear, footfalls, hoofCount, mapHooves } from '../experiments/exile/frontier/cues.js';
import { foley, FOLEY_RATE, renderFoley } from '../experiments/exile/frontier/foley.js';
import { createWorld } from '../experiments/exile/frontier/simulation.js';
import { depth } from '../experiments/exile/frontier/valley.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { animal, animate, person } from '../experiments/exile/frontier/art/index.js';

test('the source stays to the right of a turning camera until it crosses the sightline',()=>{
  const p={x:11,z:-1},east={x:18,z:-1},south={x:11,z:3};
  assert.ok(ear(p,east,0)>0);
  assert.ok(ear(p,east,Math.PI)<0);
  assert.ok(!ear(p,east,Math.PI/2));
  assert.ok(ear(p,south,Math.PI/2)>0);
  assert.ok(ear(p,south,-Math.PI/2)<0);
  assert.equal(ear(p,p,3),0);
});

test('hoof contacts follow the walk, paired trot and gallop through pauses and a change of rider',()=>{
  const horse=animal('horse'),rider=person();
  let time=0;
  function ride(speed,dt,on){
    const frame={speed,dt,time:time+=dt,mounted:on};
    if(on)animate(rider,{...frame,action:'ride'});
    animate(horse,{...frame,rider:on?rider:null});
    const count=horse.userData.hooves;
    assert.equal(hoofCount(horse.userData.hoofFeet),count);
    return count;
  }
  for(const [speed,on] of [[1.3,false],[4.4,true],[11,false]]){
    assert.equal(ride(speed,1/60,on),0);
    for(let i=0;i<60;i++)ride(speed,1/60,on);
    const hits=[],feet=[];
    for(let i=0;i<240;i++){
      const n=ride(speed,1/60,on);
      if(n){hits.push(n);feet.push(horse.userData.hoofFeet);}
      assert.equal(ride(speed,0,on),0);
    }
    const n=hits.reduce((a,b)=>a+b,0);
    if(speed<2)assert.ok(n>=14&&n<=17&&hits.every(x=>x===1));
    else if(on)assert.ok(n>=28&&n<=32&&hits.every(x=>x===2));
    else assert.ok(n>=31&&n<=36&&hits.every(x=>x===1));
    if(on)assert.ok(feet.every(mask=>mask===6||mask===9));
    else assert.deepEqual([...new Set(feet)].sort((a,b)=>a-b),[1,2,4,8]);
    for(let i=0;i<60;i++)assert.equal(ride(0,1/60,on),0);
  }
});


test('contacts follow the actual road, pasture, deck and water depth',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'});
  w.built.bridge=1;
  assert.equal(contactSurface(w,{x:-31,z:10}),'road');
  assert.equal(contactSurface(w,{x:-56,z:12}),'turf');
  assert.equal(contactSurface(w,{x:0,z:0}),'wood');
  assert.equal(contactSurface(w,ISLANDS.roads.dock),'wood');
  assert.equal(contactSurface(w,ISLANDS.roads.goal),'road');
  const ford=Array.from({length:60},(_,i)=>({x:i-30,z:-111})).find(q=>depth(w,q.x,q.z)>.12&&depth(w,q.x,q.z)<.72);
  assert.ok(ford);
  assert.equal(contactSurface(w,ford),'water');
  w.flood=2;
  assert.equal(contactSurface(w,{x:0,z:0}),'water');
});

test('map hooves keep the rig cadence at the authority clock and ignore stale movement',()=>{
  for(const [speed,min,max] of [[1.3,14,17],[4.4,28,32],[11,31,36]]){
    const clock=mapHooves(),point={x:0,z:0},hits=[];
    let now=0;
    for(let i=0;i<300;i++){
      now+=1000/60;
      // Simulation advances at 20 Hz, even on a 60 Hz display.
      if(i%3===0)point.x+=speed*.05;
      const feet=clock.take('p1',point,speed,1/60,now);
      if(i>=60&&feet)hits.push(feet);
    }
    const count=hits.reduce((sum,feet)=>sum+hoofCount(feet),0);
    assert.ok(count>=min&&count<=max,`${speed}: ${count} contacts`);
    if(speed===4.4)assert.ok(hits.every(feet=>feet===6||feet===9));
    else assert.deepEqual([...new Set(hits)].sort((a,b)=>a-b),[1,2,4,8]);
    // Speed may remain in a stale snapshot. Position did not change.
    for(let i=0;i<90;i++){now+=1000/60;assert.equal(clock.take('p1',point,speed,1/60,now),0);}
    point.x+=100;
    assert.equal(clock.take('p1',point,speed,.05,now+=50),0);
    clock.clear();
    assert.equal(clock.take('p1',point,speed,.05,now+=50),0);
    point.x+=speed*.25;
    assert.ok(hoofCount(clock.take('p1',point,speed,.25,now+=250))<=2);
    clock.retain(new Set());
    assert.equal(clock.take('p1',point,speed,.05,now+=50),0);
    assert.equal(clock.take('p1',point,0,.05,now+=50),0);
    assert.equal(clock.take('p1',point,speed,0,now),0);
  }
});

test('a steady walk is softer and slower than a sprint, with varied gaps at either frame rate',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'});
  for(const frames of [20,60])for(const [speed,min,max] of [[4.75,22,27],[7.5525,28,33]]){
    const steps=footfalls(),p={x:-34,z:23,speed},times=[];
    let now=0;
    for(let i=0;i<10*frames;i++){
      now+=1000/frames;
      if(i%(frames/20)===0)p.z+=speed/20;
      const sound=steps.take(w,p,1/frames,now);
      if(!sound)continue;
      times.push(i);
      assert.match(sound.kind,/^foot-/);
      assert.ok(sound.level>0&&sound.level<=(speed<5?.095:.11));
    }
    assert.ok(times.length>=min&&times.length<=max);
    const gaps=times.slice(1).map((t,i)=>Math.round((t-times[i])*1000/frames));
    assert.ok(new Set(gaps).size>=3&&Math.min(...gaps)>=240);
    for(let i=0;i<30;i++)assert.equal(steps.take(w,p,.05,now+=50),undefined);
    p.z+=30;
    assert.equal(steps.take(w,p,.05,now+=50),undefined);
    steps.clear();
    assert.equal(steps.take(w,p,0,now+=1000),undefined);
    p.cart={};
    for(let i=0;i<15;i++){p.z+=speed/20;assert.equal(steps.take(w,p,.05,now+=50),undefined);}
    p.cart=null;
    let late=0;
    for(let i=0;i<12;i++){
      p.z+=speed*.18;
      if(steps.take(w,p,.015,now+=15))late++;
    }
    assert.equal(late,1,'late snapshots should give only one footstep');
  }
});

test('procedural samples have bounded peaks, varied takes and two distinct float dips',()=>{
  const kinds=['hoof-road-front','hoof-road-hind','hoof-turf-front','hoof-turf-hind','hoof-wood-front',
    'hoof-wood-hind','hoof-water-front','hoof-water-hind','foot-road','foot-turf','foot-wood','foot-water',
    'page','coin','equip','swing','roll','hit','splash','creak',
    'chop','timber','cut-grain','grain','nibble','fish'];
  const rms=data=>Math.sqrt(data.reduce((sum,x)=>sum+x*x,0)/data.length);
  for(const kind of kinds){
    const first=renderFoley(kind,4823);
    assert.deepEqual(first,renderFoley(kind,4823));
    assert.notDeepEqual(first,renderFoley(kind,4824));
    for(let seed=4823;seed<4831;seed++){
      const data=renderFoley(kind,seed);
      assert.ok(data.length>0&&data.length<FOLEY_RATE*.7);
      assert.ok(data.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
      assert.ok(rms(data)>.012,kind);
      assert.ok(Math.abs(data.at(-1))<.003,kind);
    }
  }
  for(let seed=4823;seed<4831;seed++){
    const dip=renderFoley('nibble',seed),energy=(a,b)=>rms(dip.slice(a*FOLEY_RATE,b*FOLEY_RATE));
    const quiet=energy(.07,.094);
    assert.ok(energy(0,.065)>quiet*6);
    assert.ok(energy(.11,.21)>quiet*6);
    assert.ok(energy(.26,.36)<quiet);
  }
});

test('animal calls wait for the audio device and never arrive late or repeat on tapping',async()=>{
  const shots=[],fakeFile=new ArrayBuffer(80);
  const ctx={state:'running',currentTime:0,
    async decodeAudioData(bytes){assert.equal(bytes.byteLength,80);return {duration:.8};},
    createBufferSource(){return {playbackRate:{},connect(g){return g;},start(at){shots.push([this.buffer.duration,at]);},stop(){},disconnect(){}};},
    createGain(){return {gain:{},connect(){},disconnect(){}};}};
  let on=true,release;
  const wait=new Promise(ok=>{release=ok;});
  const player=foley({context:()=>ctx,destination:()=>null,enabled:()=>on});
  const pending=player.loadCalls(ctx,async url=>{
    if(url.pathname.endsWith('/hound.wav'))throw Error('Offline');
    await wait;
    return {ok:true,arrayBuffer:async()=>fakeFile};
  });
  player.play('nicker',.2);
  release();await pending;
  assert.deepEqual(shots,[],'late effects must not play after the interaction');
  player.play('hound',.2);
  on=false;
  player.play('nicker',.2);
  assert.deepEqual(shots,[]);
  on=true;
  player.play('nicker',.2);
  ctx.currentTime=2;
  player.play('nicker',.2);
  assert.deepEqual(shots,[[.8,0]]);
  ctx.currentTime=12;
  player.play('nicker',.2);
  assert.deepEqual(shots,[[.8,0],[.8,12]]);
  player.stop();
});

test('foley uses the unlocked audio context, bounded buffers and the assigned stereo lane',()=>{
  const sources=[],gains=[];
  let made=0,enabled=true,context=null;
  const lane={id:'left'},destination={id:'master'};
  function node(){
    return {connected:null,disconnected:false,connect(next){this.connected=next;return next;},disconnect(){this.disconnected=true;}};
  }
  const ctx={state:'running',currentTime:3,destination,
    createBuffer(channels,length,rate){made++;assert.equal(channels,1);assert.equal(rate,FOLEY_RATE);return {getChannelData:()=>new Float32Array(length)};},
    createBufferSource(){const source={...node(),playbackRate:{},start(at){this.at=at;},stop(){this.stopped=true;}};sources.push(source);return source;},
    createGain(){const gain={...node(),gain:{}};gains.push(gain);return gain;}
  };
  const player=foley({context:()=>context,destination:()=>lane,enabled:()=>enabled});
  player.play('hoof-road-front',.25);
  assert.equal(sources.length,0);
  context=ctx;ctx.state='suspended';player.play('hoof-road-front',.25);
  assert.equal(sources.length,0);
  ctx.state='running';enabled=false;player.play('hoof-road-front',.25);
  assert.equal(sources.length,0);
  enabled=true;
  for(let i=0;i<40;i++)player.play('hoof-road-front',.25,i%2?.012:0);
  assert.equal(sources.length,40);assert.ok(made>1&&made<=8);
  for(let i=4;i<sources.length;i++)
    assert.equal(new Set(sources.slice(i-4,i+1).map(s=>s.buffer)).size,5,'a take repeated within four contacts');
  assert.ok(sources.every((source,i)=>source.connected===gains[i]&&gains[i].connected===lane));
  assert.ok(sources.every((source,i)=>source.at===3+(i%2?.012:0)));
  sources[0].onended();
  assert.ok(sources[0].disconnected&&gains[0].disconnected);
  player.stop();
  assert.ok(sources.slice(1).every(source=>source.stopped&&source.disconnected));
  assert.ok(gains.every(gain=>gain.disconnected));
  // A queued onended notification after stop is harmless.
  sources[1].onended();
  assert.equal(sources.length,40);
});
