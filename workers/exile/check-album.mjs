// Real controls, renders and downloads. The pressure case fills the unused
// shelves through the storage API in a throwaway context, never the game save.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['webkit','chromium'].includes(engine));
const touch=engine==='webkit';
const browser=await pw[engine].launch(touch?{}:{channel:'chromium',args:['--enable-gpu','--enable-webgl']});
try{
  const page=await browser.newPage({
    acceptDownloads:true,viewport:touch?{width:390,height:844}:{width:1130,height:758},hasTouch:touch,isMobile:touch,deviceScaleFactor:1,
  });
  const errors=[],unexpected=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',route=>{
    const request=route.request();
    if(request.method()!=='GET')unexpected.push([request.method(),new URL(request.url()).pathname]);
    if(request.url().startsWith('blob:'+origin+'/'))return route.continue();
    return request.url().startsWith(origin+'/')?route.continue():route.fulfill({status:204});
  });
  page.setDefaultTimeout(18000);
  const click=async loc=>{const el=loc.filter({visible:true}).first();await (touch?el.tap():el.click());};
  const button=(id,v)=>click(page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')));
  const field=v=>button('field',v);
  const shot=async id=>{
    if(process.env.EXILE_FRAMES)await page.screenshot({path:join(process.env.EXILE_FRAMES,engine+'-album-'+id+'.jpg'),quality:90});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('#panel button')].filter(n=>n.offsetWidth).every(n=>n.getBoundingClientRect().right<=innerWidth+1)),'controls wider than viewport');
  };
  const rows=()=>page.evaluate(async()=>{const {access}=await import('/exile/frontier/plates.js');
    return (await access('list')).map(v=>[v.place,v.day,v.season,v.image.type,v.image.size]);});
  const day=()=>page.evaluate(()=>window.__exile.w.day);
  const album=async()=>{
    if(touch){await button('panel','pause');await button('panel','album');}
    else await page.keyboard.press('o');
    await page.locator('.fieldSeasons').waitFor();
  };
  const take=async i=>{
    await field('finder');
    const before=await page.evaluate(()=>window.__exile.w.tick);
    if(!i){
      await field('more');
      await page.waitForFunction(()=>window.__exile.view.camera.zoom===1.25);
      await field('mode');
      await page.waitForFunction(()=>!window.__exile.view.actors.get(window.__exile.p.id).visible);
      if(!touch){
        const start=await page.evaluate(()=>window.__exile.view.camera.rotation.y);
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(v=>window.__exile.view.camera.rotation.y!==v,start);
      }
      await shot('aim');
    }
    await field('shutter');
    await page.locator('.fieldView img').waitFor();
    // WebKit can resolve decode() before the image is available to a second
    // canvas. Sample the SAME frame until it paints. Never retake the shot.
    await page.locator('.fieldView img').evaluate(image=>image.decode());
    try{
      await page.waitForFunction(()=>{
        const image=document.querySelector('.fieldView img');
        const c=document.createElement('canvas');c.width=48;c.height=32;
        const ctx=c.getContext('2d');ctx.drawImage(image,0,0,48,32);
        return new Set(new Uint32Array(ctx.getImageData(0,0,48,32).data.buffer)).size>120;
      },undefined,{timeout:3200});
    }catch(err){await shot('failure-'+i);throw err;}
    assert.equal(await page.evaluate(()=>window.__exile.w.tick),before,'camera advanced a paused game');
    await page.waitForFunction(()=>window.__exile.view.camera.zoom===1);
    assert.equal((await rows()).length,i,'album stored an unconfirmed frame');
    if(!i)await shot('review');
    await field('keep');
    await page.locator('[data-value="confirm"]').waitFor();
    assert.equal((await rows()).length,i+1);
    await field('album');
    await page.locator('.fieldSeasons').waitFor();
    assert.equal(await page.locator('.fieldSeasons .recorded').count(),i+1);
  };
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent');
  await button('new');await button('title','world');await button('difficulty','hearth');
  await page.locator('#seed').fill('87201');await button('begin');
  await page.waitForFunction(()=>window.__exile.playing);
  for(let season=0;season<4;season++){
    if(season){
      await button('close');
      for(let night=0;night<4;night++){
        const before=await day();
        await button('panel','pause');await button('panel','camp');
        await click(page.getByRole('button',{name:'Rest until dawn'}));
        await page.waitForFunction(x=>window.__exile.w.day===x+1&&window.__exile.panel===null,before);
      }
    }
    await album();await take(season);
  }
  const saved=await rows();
  assert.deepEqual(saved.map(x=>x[1]),[13,9,5,1]);
  assert.deepEqual(saved.map(x=>x[2]),['winter','autumn','summer','spring']);
  assert(saved.every(x=>x[0]==='Greywood Camp'&&x[3]==='image/jpeg'&&x[4]>1000));
  await shot('set');
  await page.reload();await button('continue');
  await page.waitForFunction(()=>window.__exile.playing);
  await album();
  assert.deepEqual(await rows(),saved);
  await field('print.0');
  const size=await page.locator('.fieldView img').evaluate(async img=>{
    await img.decode();return [img.naturalWidth,img.naturalHeight];
  });
  assert.deepEqual(size,touch?[1120,2400]:[1920,1480]);
  await shot('print');
  {
    const [file]=await Promise.all([page.waitForEvent('download'),field('export')]);
    assert.equal(file.suggestedFilename(),'exile-four-seasons.jpg');
    const bytes=readFileSync(await file.path());
    assert.equal(bytes.readUInt16BE(),0xffd8);
    console.log('print',bytes.length,createHash('sha256').update(bytes).digest('hex'));
  }
  await field('album');await field('see.0');
  await field('confirm');await field('cancel');assert.deepEqual(await rows(),saved);
  await field('confirm');await field('remove');
  await page.locator('.fieldSeasons').waitFor();
  assert.equal(await page.locator('[data-value="print.0"]').count(),0);
  assert.deepEqual(await rows(),saved.slice(1));
  // Confirm two tabs writing the final free space cannot replace one another.
  const results=await page.evaluate(async()=>{
    const {LIMIT,access,AlbumFull}=await import('/exile/frontier/plates.js');
    const plates=await access('list');
    const {id,...sample}=plates[0];
    for(let i=plates.length;i<LIMIT-1;i++)await access('keep',sample);
    const writes=await Promise.allSettled([access('keep',sample),access('keep',sample)]);
    const all=await access('list');
    return [writes.filter(w=>w.status==='fulfilled').length,writes.filter(w=>w.reason instanceof AlbumFull).length,
      all.length===LIMIT,all.some(q=>q.id===id)];
  });
  assert.deepEqual(results,[1,1,true,true]);
  await field('finder');await field('shutter');await field('keep');
  await page.locator('#fieldStatus').filter({hasText:'Album full'}).waitFor();
  assert.equal(await page.locator('[data-value=export]').isEnabled(),true);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS Four seasons, 12 overnight stays, lens reset, reload, remove, final-space race, overflow.',saved);
}finally{await browser.close();}
