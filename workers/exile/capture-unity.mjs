// Record what the game sends to Unity. Stub only the consumer. The three
// default shots use normal play. Optional locations use the local fixture
// host so we can stage the traveller without changing a real household.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { FORMAT } from '../../experiments/exile/frontier/unity/bridge.js';

const [address, folder, frames='2', ...selected]=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname),'Use a local Pocket Picnic server');
assert(folder,'Specify a new destination folder');
assert(Number.isInteger(+frames)&&+frames>=1&&+frames<=120,'Choose 1–120 frames per shot');
const standard=['camp','conversation','outfit'];
const locations=['night','ferry','sail','storm','hearth','mine','ruins','marsh','winter','grove','wetroad','craft',
  'guard','guard-ride','guard-block','guard-strike'];
const shots=selected.length?selected:standard;
const quality=process.env.EXILE_CAPTURE_QUALITY||'auto';
assert(['auto','light','full','high'].includes(quality));
assert(shots.every(s=>standard.includes(s)||locations.includes(s))&&new Set(shots).size===shots.length);

// The fixture still runs the game's animation, steering, weather and clock.
async function place(shot){
  const {w,p,control,view}=__exile;
  const {OFFSETS,bearing}=await import('/exile/frontier/valley.js');
  const hour=h=>w.dayTime=Math.round((h-8)*w.dayLength/24);
  const look=(x,z,a,b)=>Object.assign(p,{x,z,yaw:bearing({x,z},{x:a,z:b})});
  if(['marsh','storm','wetroad'].includes(shot)){
    w.weather='storm';w.flood=w.naturalFlood=.96;
  }
  if(shot==='night')hour(22);
  if(shot==='winter'){w.season='winter';w.weather='snow';hour(16.4);}
  if(shot==='marsh')Object.assign(p,{x:79.86,z:95.96,yaw:-1.297});
  if(shot==='ferry')look(-8.8,2.4,1,-.5);
  if(shot==='grove')look(-44.69,34.27,-47,31.5);
  if(shot==='craft')look(-39.64,24.4,-38.65,22.7);
  if(shot.startsWith('guard')){
    // Equip the traveller through the normal gear path. The spear brings
    // a shield with it. Let the game handle drawing and stowing both.
    const {makeGear,equip}=await import('/exile/frontier/progress.js');
    for(const type of ['mail','spear'])equip(p,makeGear(w,p,type,'fort').id);
  }
  if(shot==='sail'||shot==='storm'){
    const {ISLANDS}=await import('/exile/frontier/tidewater.js');
    const {navigate}=await import('/exile/frontier/navigation.js');
    const port=ISLANDS.roads;
    Object.assign(p,port.landings[0]);
    const launch=navigate(w,p,{kind:'sail',id:port.id});
    if(!p.aboard)throw Error(launch.message);
    const ship=w.ships[p.id],heading=ship.yaw+Math.PI-.25;
    ship.x+=18*Math.sin(ship.yaw);ship.z-=18*Math.cos(ship.yaw);
    ship.yaw=Math.atan2(Math.sin(heading),Math.cos(heading));
    Object.assign(ship,{speed:7.6,sail:1,turn:.12,still:false});
    Object.assign(p,{x:ship.x,z:ship.z,yaw:ship.yaw,speed:ship.speed});
  }
  if(shot==='hearth'||shot==='mine'||shot==='ruins'){
    const {plan}=await import('/exile/frontier/interior.js');
    const site=shot==='hearth'?'inn':shot,spawn=plan(w.seed,site).spawn;
    Object.assign(p,spawn,{x:OFFSETS[site]+spawn.x});
  }
  control.align(p.yaw);view.reset();
}
await mkdir(folder); // never mix in a previous recording
const project=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url);
const browser=await project('playwright').chromium.launch({channel:'chromium',args:['--enable-gpu','--enable-webgl']});
try{
  for(const shot of shots){
    const page=await browser.newPage({viewport:{width:1200,height:740},deviceScaleFactor:1,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    let begin;
    const waiting=new Promise(ok=>{begin=ok;});
    // Preserve the real loader and file integrity checks. Only replace its
    // entry point after the browser has loaded the matching script.
    await page.addInitScript(()=>document.addEventListener('load',e=>{
      if(e.target instanceof HTMLScriptElement&&e.target.src.endsWith('/Alder/Alder.loader.js')){
        window.createUnityInstance=async canvas=>{window.receiver=canvas.alder;return {};};
      }
    },true));
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.protocol==='blob:')return r.continue();
      if(url.origin!==origin)return r.abort();
      if(url.pathname==='/exile/Alder/Alder.loader.js')await waiting;
      return r.continue();
    });
    let index=0, size=0, parts=[];
    await page.exposeFunction('recordAlder',async(chunk,last)=>{
      const part=Buffer.from(chunk,'base64');
      size+=part.length;
      assert(size<=96*1024*1024);
      parts.push(part);
      if(!last)return;
      const packet=Buffer.concat(parts);
      assert.equal(packet.readUInt32LE(),FORMAT);
      assert.equal(packet.readUInt32LE(8),index+1);
      await writeFile(join(folder,shot+'-'+index+'.bin'),packet,{flag:'wx'});
      console.log(shot,index++,size,'bytes');
      size=0;parts=[];
    });
    const use=async(action,value)=>page.locator('[data-do="'+action+'"]'+(value?'[data-value="'+value+'"]':''))
      .filter({visible:true}).first().click();
    try{
      const stage=locations.includes(shot),eyes=['grove','wetroad','craft'].includes(shot);
      const fixture=stage?'&fixture=1':'';
      await page.goto(origin+'/exile/?debug=1&labRunSource=agent&renderer=unity'+fixture,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__exile?.ready);
      if(quality!=='auto'||eyes){
        await use('title','options');
        if(quality!=='auto')await use('setting','quality|'+quality);
        if(eyes)await use('setting','camera|eyes');
        await use('title','landing');
      }
      await use('new');
      if(shot!=='outfit'){
        const seed=stage?(shot==='marsh'?'11':'87201'):'321';
        await use('title','world');await page.fill('#seed',seed);await use('begin');
        await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).waitFor();
        if(stage){
          await page.evaluate(place,shot);
          if(shot.startsWith('guard')){
            if(shot==='guard-ride'){
              await page.keyboard.press('g');
              await page.waitForFunction(()=>__exile.p.mounted);
            }
            await page.mouse.move(600,370);
            await page.mouse.wheel(0,-255);
          }
          const tilt={ferry:44,sail:46,storm:46,grove:-130,wetroad:80,craft:67}[shot];
          if(tilt){
            await page.mouse.move(600,370);await page.mouse.down();
            await page.mouse.move(600,370+tilt);await page.mouse.up();
          }
        }
        if(shot==='conversation'){
          await use('use');
          await page.waitForFunction(()=>__exile.view.talking);
        }
      }
      await page.waitForTimeout(600);
      begin();
      await page.waitForFunction(()=>window.receiver?.take);
      if(shot==='guard-block'){
        await page.keyboard.down('k');
        await page.waitForFunction(()=>__exile.p.block);
      }
      if(shot==='guard-strike'){
        await page.keyboard.down('j');
        await page.waitForFunction(()=>__exile.p.attack?.weapon==='spear'&&__exile.w.tick>__exile.p.since);
      }
      await page.evaluate(async count=>{
        const tick=()=>new Promise(requestAnimationFrame);
        for(let i=0;i<count;i++){
          const end=performance.now()+4500;
          let bytes;
          while(!(bytes=window.receiver.take())){
            if(performance.now()>end)throw Error('No frame received');
            await tick();
          }
          for(let j=0;j<bytes.length;j+=1000000){
            const part=bytes.subarray(j,j+1000000);
            let text='';
            for(let k=0;k<part.length;k+=32768)text+=String.fromCharCode(...part.subarray(k,k+32768));
            await window.recordAlder(btoa(text),j+part.length===bytes.length);
          }
          await tick();
        }
      },+frames);
      assert.equal(index,+frames);
      assert.deepEqual(errors,[]);
    }finally{begin();await page.close();}
  }
}finally{await browser.close();}
