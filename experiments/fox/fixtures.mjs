// Recorded desktop checkpoint, preserved byte-for-byte in page-040.json.gz.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {page,through} from './harness.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind} from './jobs/moon/lesson.js';
import {create} from './jobs/moon/rules.js';

export const oldSave=()=>JSON.parse(gunzipSync(readFileSync(new URL('page-040.json.gz',import.meta.url))));
export async function freshHouse(onResult=()=>{}) {
  // Make the checkpoint by playing the opening. No unlocks or direct grants.
  const p=await page(414,725);
  p.click('begin');through(p);
  for(let n=1;n<=6 && p.get('house').hidden;n++){
    const set=create({mode:'take',set:p.state().run.set,seed:12}).view().set;
    p.event('down',207);
    for(let i=1;i<=set.third;i++){
      p.event('move',207-wind(set,i)*radius(414,725));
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
