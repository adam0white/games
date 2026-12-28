import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, createWorld, FULL_REVISION, restore } from '../experiments/exile/frontier/simulation.js';
import { DAY_LENGTH, HZ, clockText } from '../experiments/exile/frontier/mechanics.js';
import { combatStep } from '../experiments/exile/frontier/combat.js';
import { deltaAngle } from '../experiments/exile/frontier/valley.js';
import { TRADES } from '../experiments/exile/frontier/guilds.js';
import { departureTick, clockAt } from '../experiments/exile/frontier/workdays.js';
import { openRoads, schedule, timetable } from '../experiments/exile/frontier/wayfarers.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { bind } from '../experiments/exile/hf/roles.js';

test('current time and every posted appointment agree through midnight and after years away',()=>{
  const w={dayLength:DAY_LENGTH};
  const pad=n=>String(n).padStart(2,'0');
  // 250 ticks per hour and exactly six minutes in every 25 ticks.
  for(let tick=0;tick<6000;tick++){
    const hour=(8+Math.floor(tick/250))%24;
    const minute=Math.floor(tick%250*6/25);
    const expected=pad(hour)+':'+pad(minute);
    w.dayTime=tick;
    assert.equal(clockText(w),expected,'HUD tick '+tick);
    for(const day of [1,10,1601])assert.equal(clockAt(w,(day-1)*6000+tick),expected);
  }
});

test('workshops keep individual hours across seasons and when dates gain a digit',t=>{
  const n=256,days=32;
  const gaps=Array(days+1).fill(0);
  for(let seed=1;seed<=n;seed++)for(const trade of TRADES){
    const c={trade};
    const opening=(day,version=FULL_REVISION)=>{
      const at=departureTick({seed,version,day,dayLength:DAY_LENGTH},c);
      return (at-(day-1)*DAY_LENGTH)/HZ;
    };
    assert.equal(opening(1),opening(1,9));
    const usual=opening(2);
    assert.equal(usual,opening(2,9));
    let last=usual;
    for(let d=3;d<=days;d++){
      const hour=opening(d);
      assert.ok(Number.isInteger(hour)&&hour>=45&&hour<=82);
      assert.ok(Math.abs(hour-usual)<=4);
      gaps[d]+=Math.abs(hour-last);
      last=hour;
    }
    assert.equal(opening(days),last);
  }
  const mean=d=>gaps[d]/(n*TRADES.length);
  for(let d=3;d<=days;d++)assert.ok(mean(d)>1&&mean(d)<2.5);
  assert.ok(Math.abs(mean(10)-mean(9))<.4);
  t.diagnostic('Mean shift in seconds, days 8–9 and 9–10 · '+[9,10].map(d=>mean(d).toFixed(2)).join(' / '));
});

test('the public departure window, loaded cart and first step use the same clock',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'});
  addPlayer(w,'p1');
  const smith=v=>v.carriers.find(c=>c.trade==='smith');
  const c=smith(w),route=c.trip;
  const read=()=>{
    const v=project(w,'p1');
    return schedule(v,smith(v),v.players.p1);
  };
  // Use one known road on each morning, independent of the decision to load.
  w.version=FULL_REVISION;w.postTraffic={};
  for(const [day,seconds] of [[1,54],[2,55],[3,53],[4,56],[10],[100]]){
    const dawn=(day-1)*DAY_LENGTH;
    w.day=day;w.dayTime=0;w.tick=dawn;c.trip=null;
    const {open,status}=read();
    if(seconds)assert.equal(open,dawn+seconds*HZ);
    assert.ok(status.endsWith('possible departure by '+clockAt(w,open)));
    c.trip={...route,...timetable(w,c,route.meters)};
    assert.equal(open,c.trip.depart);
    w.tick=open-1;w.dayTime=w.tick-dawn;
    assert.equal(read().at.speed,0);
    assert.match(read().status,/Leaves .* in 1\s+s/);
    w.tick++;w.dayTime++;
    const out=read();
    assert.equal(out.waiting,false);
    assert.ok(out.at.speed>0);
    assert.match(out.status,/Walking to/);
  }
});

test('grazing times vary by animal even within the same meadow',t=>{
  const w=createWorld({seed:87201,difficulty:'hearth',full:true});
  const a=w.herds.find(q=>q.id==='a2');
  w.herds=[a];
  const n=512;
  let walking=0,before=0,after=0;
  // Sample different animals at one dry point, just after each four-second
  // boundary. A decimal counter used to make almost every animal continue
  // through the first boundary and change its mind at the next one.
  for(let i=1;i<=n;i++){
    a.id='grazer'+i;
    const moves=[642,720,804].map(tick=>{
      Object.assign(a,a.home,{speed:0,yaw:0});
      w.tick=w.dayTime=tick;
      combatStep(w);
      if(a.speed)walking++;
      return a.speed>0;
    });
    before+=Number(moves[0]!==moves[1]);
    after+=Number(moves[1]!==moves[2]);
  }
  assert.ok(walking>n*3*.35&&walking<n*3*.5);
  for(const changes of [before,after])assert.ok(changes>n*.38&&changes<n*.62);
  t.diagnostic('Changed pace across windows 8–9 and 9–10 · '+before+' / '+after+' of '+n);
});

test('a mid-stride reload preserves the flock, independent turns and a deer fleeing a visitor',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth',full:true});
  const p=addPlayer(w,'p1');
  bind(w,{workshops:true});
  openRoads(w);
  let replay;
  const changes=new Set();
  function step(v,tick){v.tick=v.dayTime=tick;combatStep(v);}
  for(let tick=1;tick<=532;tick++){
    const prior=w.herds.map(a=>({speed:a.speed,yaw:a.yaw}));
    step(w,tick);
    for(const [j,a] of w.herds.entries()){
      if(a.id==='a1'||a.kind==='boar')continue;
      if(prior[j].speed!==a.speed)changes.add(tick%(4*HZ));
      if(a.speed===.65)assert.ok(Math.abs(deltaAngle(prior[j].yaw,a.yaw))<=.721);
    }
    if(tick===213)replay=restore(JSON.stringify(w));
    else if(replay){
      step(replay,tick);
      assert.deepEqual(replay.herds,w.herds);
    }
  }
  assert.ok(changes.size>10);
  const deer=w.herds.find(q=>q.kind==='deer');
  const visitor={x:deer.x+.7,z:deer.z};
  for(const v of [w,replay]){
    Object.assign(v.players[p.id],visitor);
    step(v,533);
    step(v,534);
  }
  assert.ok(deer.speed>6);
  assert.deepEqual(replay.herds,w.herds);
});
