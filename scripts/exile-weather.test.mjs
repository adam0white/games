import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherFor } from '../experiments/exile/frontier/survey.js';
import { addPlayer, command, createWorld, FULL_REVISION, restore } from '../experiments/exile/frontier/simulation.js';

const valley=(seed,version=FULL_REVISION)=>({seed,version,difficulty:'hearth'});
const skies=(w,count)=>Array.from({length:count},(_,i)=>weatherFor(w,i+1).weather);

test('a new traveller sees the same opening and first forecast. Each later front can cross a season',()=>{
  for(let seed=1;seed<=256;seed++){
    const w=valley(seed);
    assert.equal(weatherFor(w,1).weather,'clear');
    assert.deepEqual(weatherFor(w,2),weatherFor(valley(seed,9),2));
  }
  const cases=[
    [1,['clear','storm','storm','clear']],
    [11,['clear','storm','storm','storm']],
    [258,['clear','clear','storm','storm']],
    [321,['clear','clear','rain','rain']],
    [87201,['clear','clear','clear','clear','rain']],
  ];
  for(const [seed,first] of cases)assert.deepEqual(skies(valley(seed),first.length),first);
  const w=valley(321);
  assert.equal(weatherFor({...w,difficulty:'winter'},3).weather,'snow');
  assert.equal(weatherFor(w,3).naturalFlood,.52);
  assert.equal(weatherFor({...w,difficulty:'winter'},3).naturalFlood,.03);
  assert.deepEqual(skies(valley(1,9),4),['clear','storm','storm','storm']);
});

test('two-day forecasts agree with later dawns after rest, a save and out-of-order visits',()=>{
  // Run the faster control under the same fronts as the room.
  let w=createWorld({seed:258,difficulty:'hearth'});
  addPlayer(w,'p1');
  w.weatherFronts=true;
  const expected=Array.from({length:17},(_,i)=>weatherFor(valley(258),i+1));
  for(let day=1;day<=16;day++){
    const raw=JSON.stringify(w);
    const ahead=weatherFor(w,day+2);
    const tomorrow=weatherFor(w,day+1);
    assert.deepEqual(tomorrow,expected[day]);
    assert.equal(JSON.stringify(w),raw);
    assert(command(w,'p1',{kind:'rest'}).ok);
    w=restore(JSON.stringify(w));
    assert.equal(w.day,day+1);
    assert.deepEqual({weather:w.weather,season:w.season,naturalFlood:w.naturalFlood},tomorrow);
    assert.deepEqual(weatherFor(w,w.day+1),ahead);
  }
});

test('weather varies across four years without an abrupt reset on day ten',t=>{
  const n=1024,days=64,counts={storm:0,rain:0,snow:0,mist:0,clear:0};
  const stay=new Array(days).fill(0),storms=[],legacy=[];
  let fixed=0,oldFixed=0,oldStormDays=0;
  const sameWeek=a=>a.slice(1,9).every(x=>x===a[1]);
  for(let seed=1;seed<=n;seed++){
    const forecast=skies(valley(seed),days);
    fixed+=Number(sameWeek(forecast));
    const prior=skies(valley(seed,9),days);
    oldFixed+=Number(sameWeek(prior));
    let run=0,previous=0;
    for(let i=1;i<days;i++){
      const sky=forecast[i];
      counts[sky]++;
      stay[i]+=Number(forecast[i-1]===sky);
      if(sky==='storm')run++;
      else if(run){storms.push(run);run=0;}
      if(prior[i]==='storm'){previous++;oldStormDays++;}
      else if(previous){legacy.push(previous);previous=0;}
    }
    if(run)storms.push(run);
    if(previous)legacy.push(previous);
  }
  const total=n*(days-1);
  for(const [seen,target] of [[counts.storm,.18],[counts.rain+counts.snow,.19],
    [counts.mist,.21],[counts.clear,.42]])assert(Math.abs(seen/total-target)<.02);
  // The historical schedule frequently repeated all eight days, then
  // jumped on the first two-digit day regardless of the season.
  assert(oldFixed>.7*n);
  assert(fixed<.1*n);
  for(const i of [8,9,19,29,39,49,59])assert(stay[i]>.5*n&&stay[i]<.75*n);
  const mean=counts.storm/storms.length;
  const at95=values=>values.sort((a,b)=>a-b)[Math.floor(.95*values.length)];
  const p95=at95(storms);
  assert(mean>1.8&&mean<3);
  assert(p95>=3&&p95<=7);
  t.diagnostic(n+' valleys · '+days+' days · '+counts.storm+' storm days · mean run '+
    (oldStormDays/legacy.length).toFixed(2)+' → '+mean.toFixed(2)+' · p95 '+at95(legacy)+' → '+p95+
    ' · days 2–9 unchanged '+oldFixed+' → '+fixed+' · same weather 8–9 and 9–10 · '+stay[8]+' / '+stay[9]);
});
