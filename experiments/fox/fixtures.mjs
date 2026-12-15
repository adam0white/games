// Recorded desktop checkpoint, preserved byte-for-byte in page-040.json.gz.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {page,through} from './harness.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {create} from './jobs/moon/rules.js';

export const oldSave=()=>JSON.parse(gunzipSync(readFileSync(new URL('page-040.json.gz',import.meta.url))));
// Match the surviving evidence in the 0.34.0 and mid23 checkpoints:
// a kept telling and a best per played part, zero counted shows, no flags.
export function beforeGuidance(save){
  const file=structuredClone(save),h=file.run;
  h.company.version='0.34.0';
  h.shows=0;
  delete h.moonShows;
  for(const book of [h,...Object.values(h.roles)]){
    for(const k of ['guidedPlay','guidedShow','readings','lastShow','samples'])delete book[k];
    delete book.best.show;
  }
  for(const j of h.company.jobs){delete j.showBest;delete j.lastEncore;}
  return file;
}
export async function freshHouse(onResult=()=>{},prefs=new Map()) {
  // Make the checkpoint by playing the opening. No unlocks or direct grants.
  const p=await page(414,725,prefs);
  p.click('begin');through(p);
  for(let n=1;n<=6 && p.get('house').hidden;n++){
    const set=create({mode:'take',set:p.state().run.set,seed:12}).view().set;
    p.event('down',207);
    for(let i=1;i<=set.third;i++){
      if(p.get('stage').dataset.wait){
        p.event('up',207);
        p.event('down',207+(windowAt(set,i-1)-wind(set,i-1))*radius(414,725));
      }
      p.event('move',207+(windowAt(set,i)-wind(set,i))*radius(414,725));
      p.frame();
    }
    p.event('up',207);p.frames(82);through(p);
    if(!p.get('card').hidden){
      onResult(p);
      p.click('go');through(p);
    }
    for(let i=0;i<100 && p.get('stage').dataset.scene==='replay';i++){p.frames(60);through(p);}
  }
  if(p.get('house').hidden)throw Error('Opening did not reach the theatre');
  p.idle();
  return p;
}

import assert from 'node:assert/strict';
import {list} from './test-roster.mjs';
import {handFor} from './page-bot.mjs';
import {act,step,view,invitations} from './sim.js';

// The only acceleration here is company time. A real hand still has to
// teach every earlier part, or the page would reject the recordings.
export async function reviewSaves(onResult=()=>{}){
  const saves={};
  let p=await freshHouse();
  p.click('wicks');through(p);
  let data=p.state(), s=data.run.company;
  function fund(target) {
    const quote=()=>target==='open'?view(s).jobs[data.run.job-1].rehearsal.forecast:view(s).forecasts[target];
    for(let i=0;!quote().canReset && i<500;i++){
      for(const item of ['wicks','cloth','seats'])act(s,{type:'buy',item,count:'max'});
      // Tour and School prices fall with rehearsals. Reprice each beat,
      // before a long jump at the old price skips several whole classes.
      const limit=s.apprentices ? 300 : 300000;
      step(s,Math.min(limit,(quote().next.seconds??300)+.1));
    }
    assert.ok(quote().canReset,target);
  }
  async function load(name,part,ticket){
    data.at=Date.now();
    p=await page(414,725,JSON.stringify(data));
    if(name==='watchman'){assert.equal(s.tours,1);assert.ok(!data.run.watchPending);assert.notEqual(p.get('returnChart').dataset.watch,'yes');}
    const restored=p.state();
    assert.equal(restored.run.company.completed,s.completed,name);
    assert.equal(restored.run.screen,'house',name);
    if(name)saves[name]={save:restored,part,ticket};
    through(p);p.frame();through(p);
    if(ticket && ticket!=='open'){p.click(ticket);assert.equal(p.get(ticket).dataset.ready,'yes',name);p.click('close');}
    if(ticket==='open')assert.ok(!p.get('open').disabled && !p.get('openingRow').hidden,name);
    if(part>s.completed)assert.ok(p.state().run.unlocked.includes(list[part-1]),name);
  }
  function resume(){data=p.state();s=data.run.company;}
  for(let n=2;n<=9;n++){
    if(n===2){
      fund('encore');await load('bow-ready',1,'encore');
      p.click('encore');through(p);p.click('reset');through(p);resume();
      await load('after-bow',2);
    }else if(n===3){
      fund('tour');await load('bird-tour-ready',2,'tour');
      p.click('tour');through(p);p.click('loft');resume();
      await load('watchman',3);
      if(p.get('returnChart').open)p.click('closeChart');
      resume();
    }else{
      for(let i=0;s.job<n && i<20;i++){
        if(!s.bookings){
          if(!s.applause){fund('encore');assert.ok(act(s,{type:'encore'}));}
          fund('tour');assert.ok(act(s,{type:'tour',venue:'loft'}));
        }
        fund('school');
        if(!s.schools)await load('school-ready',3,'school');
        assert.ok(act(s,{type:'school',specialty:1}));
      }
      if(n===7)for(let i=0;invitations(s)<8 && i<365;i++)step(s,86400);
    }
    if(n>=3)await load(list[n-1]+'-unlocked',n);
    if(n===9)break;
    p.click(list[n-1]);through(p);
    for(const mode of ['learn','guided','take']){
      const hand=handFor(p.state(),414,725,p.event);
      for(let i=0;i<24000 && p.get('card').hidden;i++){hand();p.frame();through(p);}
      assert.ok(p.state().result?.passed,list[n-1]+' '+mode+' '+JSON.stringify([p.get('stage').dataset,p.get('actionCue').textContent,p.get('finger').tip]));
      if(mode==='guided'){
        assert.equal(p.state().run.company.completed,n-1);p.click('retry');through(p);continue;
      }
      onResult(p,list[n-1]+' '+mode);
      p.click('go');through(p);
    }
    for(let i=0;i<100 && p.get('stage').dataset.scene==='replay';i++){p.frames(60);through(p);}
    resume();
    if(n===4){fund('open');await load('opening-night-ready',4,'open');}
  }
  return saves;
}
