// Exercise real IndexedDB and the household worker. Inject a damaged primary
// and unavailable storage. Use a second tab for conflicts and Chromium's
// origin quota for failed writes.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { buffer } from 'node:stream/consumers';
import { fnv1a } from '../../experiments/kit/seed.js';
const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const site=new URL(base);
assert(['127.0.0.1','localhost'].includes(site.hostname));
const link=site.origin+'/exile/?debug=1&atlas=1&labRunSource=agent';
const browser=await pw[engine].launch();
const issues=[];
const button=(page,doit,value)=>page.locator('button[data-do="'+doit+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first();
const click=(page,doit,value)=>button(page,doit,value).click();
const notice=(page,text)=>page.locator('#alert').filter({hasText:text}).waitFor();
const playing=page=>page.waitForFunction(()=>window.__exile?.playing&&__exile.ready);
const step=page=>page.evaluate(()=>__exile.w.tick);
const pause=async page=>{
  await click(page,'panel','pause');
  await page.locator('#panel[data-page=pause] :is(.fileLink,section.gameFile)').waitFor();
  await page.waitForTimeout(180);
};
async function title(context){
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>issues.push(e.message));
  await page.goto(link);
  await page.waitForFunction(()=>window.__exile?.ready);
  return page;
}
// Keep a real reply until the check releases it.
async function delayReply(page,type){
  await page.evaluate(type=>{
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(packet,...args){
      if(packet.type===type){
        Worker.prototype.postMessage=send;
        const dispatch=this.onmessage;
        this.onmessage=event=>{
          if(event.data.id!==packet.id)return dispatch.call(this,event);
          this.onmessage=dispatch;
          window.finishReply=()=>{
            delete window.finishReply;
            dispatch.call(this,event);
            return event.data.world?.tick;
          };
        };
      }
      return send.call(this,packet,...args);
    };
  },type);
}
// A visible solo menu must already agree with the worker and the next save.
async function delayedStop(page){
  await delayReply(page,'advance');
  await page.waitForFunction(()=>typeof window.finishReply==='function');
  const earlier=await step(page);
  await click(page,'panel','pause');
  await page.waitForFunction(()=>__exile.panel==='pause');
  const first=await page.evaluate(()=>{
    const panel=document.getElementById('panel');
    const hud=getComputedStyle(document.getElementById('hud')).visibility;
    return {hud,visible:!panel.hidden,tick:__exile.w.tick,accepted:window.finishReply()};
  });
  assert(first.accepted>earlier);
  assert.equal(first.hud,'hidden','field controls disappear as soon as they stop accepting input');
  assert(!first.visible||first.tick===first.accepted,'the visible menu used a stale tick');
  await page.locator('#panel[data-page=pause] :is(.fileLink,section.gameFile)').waitFor();
  assert.equal(await step(page),first.accepted);
}

async function start(page){
  await click(page,'new');await click(page,'title','world');
  await page.locator('#seed').fill('321');
  await click(page,'begin');
  await playing(page);
  await page.waitForFunction(()=>__exile.w.tick>5);
}
const exportData=async page=>{
  const [file]=await Promise.all([page.waitForEvent('download'),click(page,'export')]);
  return JSON.parse(await buffer(await file.createReadStream()));
};
const storage=async(page,damage=false)=>page.evaluate(damage=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('exile:alder:residents');
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
    const db=request.result;
    const tx=db.transaction(['households','copies'],damage?'readwrite':'readonly');
    const head=tx.objectStore('households').get(1);
    const copies=tx.objectStore('copies'),main=copies.get(1),backup=copies.get(-1);
    if(damage)main.onsuccess=()=>{
      const row=main.result;
      const bytes=new Uint8Array(row.runs[0].body);
      bytes[bytes.length-8]^=1; // damage the gzip CRC, leaving header and size intact
      copies.put(row,1);
    };
    tx.oncomplete=()=>{
      db.close();
      const tick=row=>row?JSON.parse(JSON.parse(row.header).world).tick:null;
      resolve({revision:head.result.revision,primary:tick(main.result),backup:tick(backup.result),
        bytes:main.result.runs.reduce((n,r)=>n+(r.body.byteLength??r.body.length),0)});
    };
    tx.onabort=()=>reject(tx.error);
  };
}),damage);
async function clean(failure=''){
  const context=await browser.newContext({viewport:{width:1140,height:760},acceptDownloads:true});
  const deny=failure==='denied';
  let interrupt=failure==='once';
  if(deny)await context.addInitScript(()=>Object.defineProperty(self,'indexedDB',{value:undefined}));
  await context.route('**/*',async route=>{
    if(!route.request().url().startsWith(site.origin+'/'))return route.fulfill({status:204});
    if((deny||interrupt)&&route.request().url().endsWith('/exile/hf/solo.js')){
      interrupt=false;
      const response=await route.fetch();
      const fault=deny?'Object.defineProperty(self,"indexedDB",{value:undefined});':
        'const openDB=IDBFactory.prototype.open; IDBFactory.prototype.open=function(){'+
        'IDBFactory.prototype.open=openDB; throw new DOMException("Interrupted","UnknownError");};';
      return route.fulfill({response,body:fault+'\n'+await response.text()});
    }
    await route.continue();
  });
  return context;
}
// A choice made on the title can go stale while a worker is opening.
// The old edition writes localStorage, beyond the worker’s IndexedDB transaction.
async function staleNewHousehold(){
  const context=await clean();
  const page=await title(context),other=await title(context);
  await click(page,'new','1');
  await click(page,'title','world');
  await delayReply(page,'ready');
  await click(page,'begin');
  await page.waitForFunction(()=>!!window.finishReply);
  const revision=await other.evaluate(async()=>{
    const {createWorld,addPlayer}=await import('./frontier/simulation.js');
    const {loadSlot,newSave}=await import('./frontier/archive.js');
    const w=createWorld({seed:91,difficulty:'hearth'});
    addPlayer(w,'p1');
    const error=newSave(1)(w);
    if(error)throw Error(error);
    return loadSlot(1).revision;
  });
  await page.evaluate(()=>window.finishReply());
  await page.waitForFunction(()=>__exile.playing||document.querySelector('#opening[data-step=slots]'));
  const active=await page.evaluate(async()=>{
    const {households}=await import('./frontier/households.js');
    const {loadSlot}=await import('./frontier/archive.js');
    return {full:(await households()).length,revision:loadSlot(1).revision};
  });
  assert.deepEqual(active,{full:0,revision},'a stale title hid a household from the earlier edition');
  await notice(page,'Household 1 changed');
  await button(page,'continue','1').filter({hasText:'Early edition'}).waitFor();
  await context.close();
}

// The previous page had neither of the two layout sheets nor a way
// to interrupt a slow import. Test an old document with the new scripts.
async function previousPage(){
  const context=await clean();
  let removed=0;
  await context.route(link,async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace(/<button id="stopImport"[^>]*>.*?<\/button>|<link rel="stylesheet" href="\.\/frontier\/(?:folio|hud)\.css">/g,()=>{
      removed++;
      return '';
    });
    await route.fulfill({response,body});
  });
  const page=await title(context);
  assert.equal(removed,3);
  await start(page);
  assert.equal(await page.locator('#stopImport').count(),1);
  await page.waitForFunction(()=>[...document.styleSheets].filter(s=>/\/(folio|hud)\.css$/.test(s.href)).length===2);
  assert.equal(await page.locator('#opening').evaluate(n=>n.inert),false);
  assert((await storage(page)).bytes>10000);
  await context.close();
}
async function retryStorage(competing){
  const context=await clean('once'),page=await title(context);
  await start(page);await pause(page);
  const files=page.locator('section.gameFile:visible');
  assert.match(await files.innerText(),/Storage unavailable/);
  if(competing){
    // Another tab claims the empty slot before the first worker can save.
    const other=await title(context);
    await start(other);await pause(other);
    const winner=await storage(other);
    await click(page,'save');await notice(page,'Another tab saved');
    assert.match(await files.innerText(),/Another tab saved/);
    assert.deepEqual(await storage(other),winner);
    assert.equal(JSON.parse((await exportData(page)).body).tick,await step(page));
  }else{
    if(engine==='chromium'){
      const session=await context.newCDPSession(page);
      const quota=quotaSize=>session.send('Storage.overrideQuotaForOrigin',{origin:site.origin,quotaSize});
      await quota(35000);
      await click(page,'save');await notice(page,'Storage full');
      assert.match(await files.innerText(),/Storage full/);
      await quota(undefined);
    }
    await button(page,'save').focus();
    await page.keyboard.press('Enter');await notice(page,'Household saved');
    assert.doesNotMatch(await files.innerText(),/Storage unavailable|Storage full/);
    assert.match(await button(page,'exit').innerText(),/Save & quit/);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.do),'save');
    assert.equal((await storage(page)).primary,await step(page));
  }
  await context.close();
}
async function interruptedRead(){
  const context=await clean(),page=await title(context);
  await start(page);await pause(page);
  await click(page,'exit');await button(page,'continue').waitFor();
  const before=await storage(page);
  assert(before.primary>before.backup&&before.backup!==null);
  // Simulate a stale script cache on Continue. The old ready reply is
  // enough to identify this worker. No household may be opened with it.
  await context.route('**/exile/hf/solo.js',route=>route.fulfill({
    contentType:'application/javascript',
    body:"onmessage=({data})=>postMessage(data.type==='ready'?{id:data.id,ready:true}:{id:data.id,error:'Stale worker received '+data.type});",
  }),{times:1});
  await click(page,'continue');await notice(page,'Reload Exile');
  assert.equal(await page.evaluate(()=>__exile.playing),false);
  assert.deepEqual(await storage(page),before);
  let persistent=true;
  await context.route('**/exile/hf/solo.js',async route=>{
    const response=await route.fetch();
    // Chromium can also report a corrupt stream as a generic TypeError.
    // Neither these errors nor a failed retry prove which bytes are bad.
    const fault=persistent?
      'Response.prototype.text=()=>Promise.reject(new TypeError("Failed to fetch"));':
      'const text=Response.prototype.text; Response.prototype.text=function(){'+
      'Response.prototype.text=text; return Promise.reject(new DOMException("Interrupted","AbortError"));};';
    await route.fulfill({response,body:fault+'\n'+await response.text()});
  });
  await click(page,'continue');await notice(page,'No save was changed');
  assert.equal(await page.evaluate(()=>__exile.playing),false);
  assert.deepEqual(await storage(page),before);
  persistent=false;
  await click(page,'continue','1');await playing(page);await pause(page);
  assert(await step(page)>=before.primary);
  assert.deepEqual(await storage(page),before,'a transient read must never rotate the backup');
  await context.close();
}
// The page can fail to list households while its Worker still has write access.
async function missingList(){
  const context=await clean();
  try{
    const page=await title(context);
    await page.setViewportSize({width:320,height:568});
    await page.evaluate(async()=>{
      const {cabinet}=await import('./hf/cabinet.js');
      const {settle}=await import('./hf/playback.js');
      const {createWorld,addPlayer}=await import('./frontier/simulation.js');
      const {newSave}=await import('./frontier/archive.js');
      await (await cabinet(2)).save(settle({seed:721,difficulty:'hearth'}));
      const old=createWorld({seed:299});
      addPlayer(old,'p1');
      if(newSave(2)(old))throw Error('Could not stage the early edition');
    });
    const versions=()=>page.evaluate(async()=>{
      const {households}=await import('./frontier/households.js');
      const {loadSlot}=await import('./frontier/archive.js');
      return [loadSlot(2).revision,...(await households()).map(h=>h.revision)];
    });
    const before=await versions();
    await page.addInitScript(()=>{
      const getAll=IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll=function(...args){
        if(this.name==='households'&&this.transaction.db.name==='exile:alder:residents'){
          IDBObjectStore.prototype.getAll=getAll;
          throw new DOMException('Read interrupted','UnknownError');
        }
        return getAll.apply(this,args);
      };
    });
    await page.goto(link+'&households=1');
    await page.waitForFunction(()=>window.__exile?.ready);
    const titleText=()=>page.locator('#startPanel').innerText();
    assert.doesNotMatch(await titleText(),/Empty household|Replace|Import household/);
    assert.equal(await button(page,'continue').count(),0);
    await click(page,'retrySlots');
    await button(page,'continue','2').waitFor();
    assert.equal(await button(page,'exportEarly','2').count(),1);
    assert.deepEqual(await versions(),before);
    await page.goto(link);
    await page.waitForFunction(()=>window.__exile?.ready);
    assert.doesNotMatch(await titleText(),/Continue|New household/);
    assert.match(await titleText(),/temporary game/i);
    await start(page);
    await pause(page);
    assert.equal(await button(page,'save').count(),0);
    assert.equal(JSON.parse((await exportData(page)).body).seed,321);
    page.once('dialog',d=>d.accept());
    await click(page,'exit');
    await button(page,'continue','2').waitFor();
    assert.deepEqual(await versions(),before,'The temporary game must never claim a household');
  }finally{await context.close();}
}
try{
  await missingList();
  await staleNewHousehold();
  await previousPage();
  await retryStorage(false);
  await retryStorage(true);
  await interruptedRead();
  const context=await clean(),a=await title(context);
  await start(a);
  const fresh=await storage(a);
  assert.equal(fresh.primary,0);
  assert(fresh.bytes>10000);
  await a.keyboard.down('w');await a.waitForTimeout(310);await a.keyboard.up('w');
  await a.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await a.waitForTimeout(250);
  const frozen=await step(a);
  await a.waitForTimeout(380);
  assert.equal(await step(a),frozen);
  const asleep=await storage(a);
  assert.equal(asleep.primary,frozen);
  assert.equal(asleep.backup,0);
  await a.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await a.waitForFunction(t=>__exile.w.tick>t+5,frozen);
  await delayedStop(a);
  const here=await step(a);
  await a.waitForTimeout(260);
  assert.equal(await step(a),here);
  await click(a,'exit');
  await button(a,'continue').waitFor();
  const kept=await storage(a);
  assert.equal(kept.primary,here);
  // Local size probe only. Retain every HF section and the actual backup.
  const sizes=await a.evaluate(async()=>{
    const {readDatabase}=await import('../kit/save-export.js');
    const {encodeBody,decodeBody,databaseGroup,MAX_BODY}=await import('../kit/account-sync.js');
    const db='exile:alder:residents';
    const stored=await readDatabase(db);
    const packed=await encodeBody({indexedDB:{[db]:stored}});
    return {chars:packed.length,cap:MAX_BODY,excluded:databaseGroup(db)===null,
      recovered:JSON.stringify((await decodeBody(packed)).indexedDB[db])===JSON.stringify(stored)};
  });
  assert(sizes.excluded&&sizes.recovered);
  console.log(engine,'one new household via generic account codec (excluded)',sizes.chars,'of',sizes.cap,'characters. Backup present',kept.backup!==null);
  const account=await context.newPage();
  await account.setViewportSize({width:320,height:568});
  await account.goto(site.origin+'/you/?labRunSource=agent');
  const local=account.locator('#local-games [data-slug="exile-households"]');
  // The count, empty message and retry are all hidden until the list settles.
  await account.locator('#local-count:visible,#no-local-saves:visible,#local-retry:visible').first().waitFor();
  assert(await local.isVisible(),'Account finished listing saves without the Exile household');
  assert.match(await local.innerText(),/Exile · Households/);
  assert.equal(await local.locator('a').innerText(),'Export in Exile');
  assert.equal(await local.locator('a').getAttribute('href'),'/exile/?households=1');
  assert.equal(await local.locator('button').count(),0);
  assert(await account.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await local.locator('a').click();
  await button(account,'exportSlot','1').waitFor();
  assert(await account.evaluate(()=>document.querySelector('#openingBody').scrollWidth<=innerWidth));
  const [portable]=await Promise.all([account.waitForEvent('download'),click(account,'exportSlot','1')]);
  const copy=JSON.parse(await buffer(await portable.createReadStream()));
  assert.equal(JSON.parse(copy.body).tick,here,'exporting from Account cannot advance the household');
  assert.deepEqual(await storage(a),kept);
  await account.close();
  await a.reload();
  await click(a,'continue');
  await playing(a);
  assert(await step(a)>=here);
  await pause(a);
  const b=await title(context);
  await click(b,'continue');await playing(b);
  await b.waitForFunction(t=>__exile.w.tick>t+3,here);
  await pause(b);
  for(const p of [a,b])await p.locator('button.fileLink').click();
  await click(b,'save');await notice(b,'Household saved');
  const won=await storage(b);
  assert.notEqual(won.revision,kept.revision);
  await click(a,'save');await notice(a,'Another tab saved');
  assert.deepEqual(await storage(b),won);
  const file=await exportData(a);
  assert.equal(file.format,'alder-journey/1');
  assert.equal(JSON.parse(file.body).seed,321);
  await a.close();
  // Reloading a live slot flushes the worker's known-good copy on pagehide.
  // Damage the cold slot at the title so the flush cannot repair our fixture.
  await b.reload();
  await button(b,'continue').waitFor();
  const cold=await storage(b,true);
  assert.equal(cold.primary,won.primary);
  assert.equal(cold.backup,won.backup);
  await b.reload();
  await click(b,'continue');await playing(b);
  await notice(b,'Recovered the last readable backup');
  const recovered=await storage(b);
  assert.equal(recovered.primary,won.backup);
  assert.notEqual(recovered.revision,won.revision);
  await pause(b);await click(b,'exit');
  await click(b,'title','slots');
  const original=await storage(b);
  await delayReply(b,'ready');
  await click(b,'continue','1');
  await b.waitForFunction(()=>typeof window.finishReply==='function');
  const cancel=b.locator('#stopImport');
  assert.equal(await cancel.innerText(),'Back');
  await cancel.click();
  await b.waitForFunction(()=>__exile.ready&&!__exile.playing&&!document.getElementById('opening').inert);
  await b.evaluate(()=>window.finishReply());
  assert.deepEqual(await storage(b),original);
  // Let the next worker finish replay. The slot must remain unchanged
  // even if the player cancels just before the client sees "prepared".
  await delayReply(b,'open');
  await b.setInputFiles('#householdFile',{name:'original.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await click(b,'adopt','1');
  await b.waitForFunction(()=>typeof window.finishReply==='function');
  assert.equal(await cancel.innerText(),'Cancel import');
  await cancel.click();
  await b.evaluate(()=>window.finishReply());
  await notice(b,'Import cancelled');
  assert.deepEqual(await storage(b),original);
  // A valid checksum alone cannot prove this household earned its coins.
  const forged=JSON.parse(file.body);forged.players.p1.bag.coin+=1;
  file.body=JSON.stringify(forged);
  file.sum=fnv1a(file.body+'\n'+file.steps).toString(16);
  const before=await storage(b);
  await b.setInputFiles('#householdFile',{name:'edited.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await click(b,'adopt','1');
  await notice(b,'crowns or goods differ from the replay');
  assert.deepEqual(await storage(b),before);
  await context.close();

  const noStorage=await clean('denied'),guest=await title(noStorage);
  await start(guest);
  await notice(guest,'Storage unavailable');
  await pause(guest);
  assert(await guest.locator('section.gameFile:visible').isVisible());
  assert.equal(JSON.parse((await exportData(guest)).body).seed,321);
  guest.once('dialog',d=>d.dismiss());
  await click(guest,'exit');
  await playing(guest);
  await noStorage.close();
  assert.deepEqual(issues,[]);
  console.log(engine,'PASS previous page, interrupted startup, storage retry, stale tab, paused, restarted, corrupt primary, cancelled import, invalid replay, export without storage, compressed resident bytes',fresh.bytes);
}finally{await browser.close();}
