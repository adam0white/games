// Read the two channels rendered by the browser. Mirror the effect nodes
// immediately before the speakers, leaving their original outputs connected.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
try{
  const page=await browser.newPage();
  await page.route(origin+'/listen',r=>r.fulfill({contentType:'text/html',body:'<button>Hear the valley</button>'}));
  await page.goto(origin+'/listen');
  await page.evaluate(async()=>{
    localStorage.setItem('kit:music','0');
    const {cues}=await import('/exile/frontier/cues.js');
    const {createWorld}=await import('/exile/frontier/simulation.js');
    const w=createWorld({seed:87201,difficulty:'hearth'});
    const p={id:'p1',x:-34,z:23},h={x:-28,z:23};
    const values={stereo:'1',sound:'1'};
    const audio=cues({get:id=>values[id]});
    document.querySelector('button').onclick=()=>{
      audio.unlock();
      const ctx=window.kitAudio.at(-1).ctx;
      const tap=ctx.createGain();
      tap.channelCount=2;tap.channelCountMode='explicit';
      const split=ctx.createChannelSplitter(2);
      tap.connect(split);
      const ears=[0,1].map(i=>{
        const analyser=ctx.createAnalyser();
        analyser.fftSize=4096;split.connect(analyser,i,0);
        return analyser;
      });
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(to,...args){
        if(to===ctx.destination)connect.call(this,tap);
        return connect.call(this,to,...args);
      };
      const samples=new Float32Array(4096);
      window.measure=async(yaw,stereo,sound='1')=>{
        values.stereo=stereo;values.sound=sound;
        const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        await delay(340);
        const max=[0,0];
        audio.hoof(w,p,h,yaw,1);
        for(let n=0;n<16;n++){
          await delay(12);
          for(let k=0;k<2;k++){
            ears[k].getFloatTimeDomainData(samples);
            let peak=0;
            for(const x of samples)peak=Math.max(peak,Math.abs(x));
            max[k]=Math.max(max[k],peak);
          }
        }
        return max;
      };
    };
  });
  await page.click('button');
  await page.waitForFunction(()=>window.kitAudio.at(-1).ctx.state==='running');
  const [right,left,centred,muted]=await page.evaluate(async()=>[
    await window.measure(0,'1'),await window.measure(Math.PI,'1'),
    await window.measure(0,'0'),await window.measure(0,'1','0')
  ]);
  console.log(JSON.stringify({engine,right,left,centred,muted}));
  assert.ok(right[1]>.002&&right[1]>right[0]*3);
  assert.ok(left[0]>.002&&left[0]>left[1]*3);
  assert.ok(centred[0]>.002&&Math.abs(centred[0]-centred[1])<1e-6);
  assert.deepEqual(muted,[0,0]);
}finally{await browser.close();}
