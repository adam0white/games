import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseSkill, practiceTraveller, rideSkills } from '../experiments/exile/frontier/ride-skills.js';
import { available } from '../experiments/exile/frontier/progress.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { practicePath } from '../experiments/exile/frontier/ride-path.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';
import { bearing, PLACES } from '../experiments/exile/frontier/valley.js';

function lesson(){
  const w=createWorld({seed:258,difficulty:'hearth'}),p=addPlayer(w,'p1');
  Object.assign(p,{x:PLACES.hill.x,z:PLACES.hill.z});
  return {w,p,panel:{page:'skills'},practice:{}};
}

test('Practice points require the Travel prerequisite and never reach the traveller or another attempt',()=>{
  const app=lesson(),{p,w,practice}=app,before=JSON.stringify(w);
  const preview=()=>practiceTraveller(p,practice);
  assert.equal(available(preview()),2);
  assert.match(rideSkills(app),/2 practice points/);
  assert.deepEqual(practice,{});
  assert(!chooseSkill(app,'inspect','healer'));
  assert(!chooseSkill(app,'study','mason'));
  assert(!chooseSkill({...app,panel:{page:'pack'}},'study','wind'));
  assert(chooseSkill(app,'inspect','rider'));
  assert.match(rideSkills(app),/First learn Second wind/);
  assert.doesNotMatch(rideSkills(app),/data-do="study"/);
  assert(!chooseSkill(app,'study','rider'));
  assert(!chooseSkill(app,'study','wind'),'a stale button cannot spend a point');
  assert.equal(available(preview()),2);
  assert(chooseSkill(app,'inspect','wind'));
  assert(chooseSkill(app,'study','wind'));
  assert(!chooseSkill(app,'study','wind'));
  assert.equal(available(preview()),1);
  assert(chooseSkill(app,'inspect','rider'));
  assert.match(rideSkills(app),/Learn Horse whisperer · 1 point/);
  assert.match(rideSkills(app),/new household.*walk or ride for 90 in-game minutes/i);
  assert(chooseSkill(app,'study','rider'));
  assert(!chooseSkill(app,'study','rider'));
  assert.equal(available(preview()),0);
  assert.doesNotMatch(rideSkills(app),/data-do="study"/);
  preview().skills.pop();
  assert.deepEqual(preview().skills,['wind','rider']);
  assert.deepEqual(practiceTraveller(p,{}).skills,[]);
  assert.equal(JSON.stringify(w),before);
});

// Time actual steering and movement over the hill road, independent of the
// speed shown in the skill card. The stall's clock stays put on both rides.
function rideHome({w,p,practice}){
  const path=practicePath(structuredClone(w),'homeward'),road=roadBearing();
  path.p.skills=practiceTraveller(p,practice).skills;
  road.face(path.goal().point,path.goal);
  let n=0;
  while(n<500&&path.stage==='homeward'){
    const target=road.steer({x:0,z:-1},n*50),yaw=bearing(path.p,target.point);
    path.step({x:Math.sin(yaw),z:-Math.cos(yaw),yaw},.05);
    n++;
  }
  assert.equal(path.stage,'handoff');
  assert.equal(path.w.tick,w.tick);
  return n;
}

test('Horse whisperer shortens the ride home and still stops the rider at Mara',()=>{
  const app=lesson(),baseline=rideHome(app);
  assert(chooseSkill(app,'study','wind'));
  assert.equal(rideHome(app),baseline);
  assert(chooseSkill(app,'inspect','rider'));
  assert(chooseSkill(app,'study','rider'));
  assert.match(rideSkills(app),/25% faster/);
  assert(rideHome(app)<baseline*.85);
});
