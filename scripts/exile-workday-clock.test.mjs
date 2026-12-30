// Exercise both calendars directly. No host clocks, requests or real wait.
import assert from 'node:assert/strict';
import test from 'node:test';
import { project } from '../experiments/exile/frontier/protocol.js';
import { validDispatches } from '../experiments/exile/frontier/dispatch.js';
import { bind } from '../experiments/exile/hf/roles.js';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { requestHelp, stepPosts } from '../experiments/exile/frontier/economy.js';
import { openFields, validFields } from '../experiments/exile/frontier/village-fields.js';
import { arrivalTick, departureTick, protectTime, roadTime, toMs, visitAfter } from '../experiments/exile/frontier/workdays.js';
import { carrierSpot, moveCarriers, openRoads, timetable, validRoads } from '../experiments/exile/frontier/wayfarers.js';
import { bookedDay, pauseRoad, validPause } from '../experiments/exile/frontier/road-pauses.js';
import { scheduled, stops, validStops } from '../experiments/exile/frontier/road-stops.js';
import { validRoadMemory, workshopLife } from '../experiments/exile/frontier/workshop-life.js';

function dawn(dayLength){
  const w=createWorld({seed:87201,difficulty:'hearth',full:true,lived:true});
  addPlayer(w,'p1');
  return Object.assign(w,{day:2,dayLength,tick:dayLength});
}
function at(w,t){
  w.dayTime=t;
  w.tick=(w.day-1)*w.dayLength+t;
}
for(const length of [6000,12000]){
  const hour=length/24;
  test(length+' ticks · 15 minutes for a handover, posts closed 22:00–06:00, two days for plans',()=>{
    const w=dawn(length),r=w.residents.mara;
    assert.equal(toMs(hour,w),3600000);
    at(w,14*hour-Math.ceil(hour/4));
    assert.equal(visitAfter(w,r),0);
    at(w,w.dayTime+1);
    assert.equal(visitAfter(w,r),length+22*hour);
    assert.equal(roadTime(w,length+22*hour),'06:00');
    assert.equal(roadTime(w,2*length),'Day 3 · 08:00');
    assert(!protectTime(w,'mara',{from:w.tick,until:w.tick+2*length+1}));
    assert(protectTime(w,'mara',{from:w.tick,until:w.tick+2*length}));
  });

  test(length+' ticks · a deferred shift needs three hours, a field walk keeps its speed',()=>{
    const w=dawn(length),r=w.residents.mara,m=w.market.camp;
    Object.assign(w.market.marsh,{grain:0,bread:0,fish:0,meal:0});
    w.consumption.marsh={food:null};
    openFields(w);
    const f=w.residents.ren.field;
    assert.equal(f.depart,length+hour);
    assert.equal(f.at-f.depart,690);
    assert(validFields(w));
    Object.assign(r,{task:'seek',pickup:null,contribution:0});
    m.grain=m.wood=0;
    assert.equal(requestHelp(w,w.players.p1,'mara','help').title,'Gift given');
    at(w,10);stepPosts(w);
    assert.equal(r.finish,w.tick+3*hour);
    assert(!protectTime(w,'mara',{from:w.tick+10,until:w.tick+20}));
    at(w,3*hour);stepPosts(w);
    assert.deepEqual([m.grain,m.wood],[1,0]);
    at(w,3*hour+10);stepPosts(w);stepPosts(w);
    assert.deepEqual([m.grain,m.wood],[0,2]);
  });

  test(length+' ticks · published departures, real walking speed and hourly breaks',()=>{
    const w=dawn(length);
    openRoads(w);
    assert(validRoads(w,false));
    const smith=w.carriers.find(c=>c.trade==='smith'),t=smith.trip;
    assert.equal(t.depart,departureTick(w,smith));
    assert.equal(roadTime(w,t.depart),'12:24');
    const short={depart:0,end:4*hour-1};
    assert(!scheduled(short,w));
    assert(!validStops({...short,rests:true},true,w));
    for(const c of w.carriers)if(scheduled(c.trip,w))c.trip.rests=true;
    assert(validRoads(w,true));
    const path=stops(t,w);
    // Original walking time was 3,375 ticks less three 250-tick rests.
    assert.equal(t.end-t.depart-path.length*hour,2625);
    assert.equal(path.length,length===6000?3:1);
    for(const stop of path){
      assert.equal(stop.until-stop.from,hour);
      assert.equal(carrierSpot(w,smith,stop.from).speed,0);
      assert(carrierSpot(w,smith,stop.until).speed>0);
    }
    const backup=structuredClone(w);
    assert(validRoads(backup,true));
    backup.carriers.find(c=>c.trade==='smith').trip.depart+=20;
    assert(!validRoads(backup,true));
    const last=Math.max(...w.carriers.map(c=>arrivalTick(c.trip)));
    at(w,last-length);moveCarriers(w);
    assert.equal(smith.receipt.day,2);
    assert(validRoadMemory(w,smith,true));
    assert.equal(smith.roadDays.at(-1)[3],t.depart-length);
    assert.equal(smith.roadDays.at(-1)[4],w.dayTime);
    w.day=3;at(w,0);
    assert.equal(workshopLife(w,smith).at,2*86400000);
    smith.roadDays.at(-1)[3]=0;
    assert(!validRoadMemory(w,smith,true));
  });
}

test('a delayed carrier can hand over at 20:00 in a long day, never at dawn',()=>{
  const w=dawn(12000);
  for(const due of [18000,24000]){
    const c={trip:{depart:14000,end:15000}};
    pauseRoad(c,14100,true,w);
    const up=14100+due-15000;
    pauseRoad(c,up,false,w);
    at(w,up-12000);
    assert.equal(bookedDay(c.trip,w),2);
    assert.equal(arrivalTick(c.trip),due===18000?18000:24020);
    assert(validPause(w,c.trip,true));
    c.trip.end=24000;
    assert(!validPause(w,c.trip,true));
  }
});

test('changing the day keeps moving time on the same road and on a field walk',()=>{
  const short=dawn(6000),long=dawn(12000);
  const working=(w,c,metres)=>{
    const t={...timetable(w,c,metres),rests:true};
    return t.end-t.depart-stops(t,w).reduce((total,s)=>total+s.until-s.from,0);
  };
  for(const c of short.carriers)for(const metres of [30,134,200,310]){
    assert.equal(working(long,c,metres),working(short,c,metres));
    const field=w=>{
      const t=timetable(w,c,metres,true);
      return t.end-t.depart;
    };
    assert.equal(field(long),field(short));
  }
});

test('a delayed kitchen order keeps its original day and dispatch through dawn',()=>{
  const w=dawn(12000);
  w.consumption.marsh={food:null};
  Object.assign(w.market.marsh,{grain:0,bread:0,fish:0,meal:0});
  w.tech=['weaving','rigging','hoist','ledger'];w.built.granary=1;w.annals=[[2,'ledger']];
  openRoads(w);
  for(const c of w.carriers)if(scheduled(c.trip,w))c.trip.rests=true;
  const c=w.carriers.find(c=>c.trip?.hire),t=c.trip;
  at(w,t.depart-w.dayLength);moveCarriers(w);
  assert.equal(t.dispatch.day,2);
  assert(validDispatches(w));
  pauseRoad(c,t.depart,true,w);
  at(w,11980);moveCarriers(w);
  bind(w,{workshops:true});
  w.day=3;at(w,0);openRoads(w);
  at(w,t.depart-w.dayLength);pauseRoad(c,w.tick,false,w);
  assert(validRoads(w,true));
  assert(validDispatches(w));
  const held=c.count,stock=w.market.marsh[c.key];
  at(w,arrivalTick(t)-2*w.dayLength);moveCarriers(w);moveCarriers(w);
  assert.equal(w.market.marsh[c.receipt.key],stock+held);
  assert.equal(c.receipt.hire.ordered,2);
  assert.equal(w.dispatches.marsh.arrived,3);
  assert(validDispatches(w));
  assert(validRoads(w,true));
});

test('all six seats see the same next opening and no private commitment',()=>{
  const w=dawn(12000);
  for(let i=2;i<=6;i++)addPlayer(w,'p'+i);
  at(w,6200);
  assert(protectTime(w,'mara',{from:w.tick,until:18800,priority:'care'}));
  for(const id in w.players){
    const peer=project(w,id),r=peer.residents.mara;
    assert.equal(r.holds,undefined);
    assert.equal(visitAfter(peer,r),18800);
    assert.equal(roadTime(peer,r.callAgain),'21:36');
  }
});
