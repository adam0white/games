import assert from 'node:assert/strict';
import test from 'node:test';
import { ear } from '../experiments/exile/frontier/cues.js';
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
    return horse.userData.hooves;
  }
  for(const [speed,on] of [[1.3,false],[4.4,true],[11,false]]){
    assert.equal(ride(speed,1/60,on),0);
    for(let i=0;i<60;i++)ride(speed,1/60,on);
    const hits=[];
    for(let i=0;i<240;i++){
      const n=ride(speed,1/60,on);
      if(n)hits.push(n);
      assert.equal(ride(speed,0,on),0);
    }
    const n=hits.reduce((a,b)=>a+b,0);
    if(speed<2)assert.ok(n>=14&&n<=17&&hits.every(x=>x===1));
    else if(on)assert.ok(n>=28&&n<=32&&hits.every(x=>x===2));
    else assert.ok(n>=31&&n<=36&&hits.every(x=>x===1));
    for(let i=0;i<60;i++)assert.equal(ride(0,1/60,on),0);
  }
});
