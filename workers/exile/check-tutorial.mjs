// Mara’s errand must never replace or progress a real household. Exercise its
// ordinary UI, with no debug hooks or saved-game fixtures, in a disposable
// context on a local static origin. Chapters skips the walks; separate journey
// checks cover their controls and timing.
// Usage: node workers/exile/check-tutorial.mjs [chromium|webkit] [localhost URL]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {once} from 'node:events';
import {resolve,extname,sep} from 'node:path';
import pw from './browsers.mjs';
import {buffer} from 'node:stream/consumers';

const root=resolve(import.meta.dirname,'../..');
const [engine='chromium',address]=process.argv.slice(2);
assert(['chromium','webkit'].includes(engine));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const base=resolve(root,'experiments');
const server=address?null:createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    assert(['GET','HEAD'].includes(req.method)&&/^\/(exile|kit|kitchen|all)\//.test(pathname));
    const file=resolve(base,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
    assert(file.startsWith(base+sep)&&(await stat(file)).isFile());
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    if(req.method==='HEAD')res.end();
    else createReadStream(file).pipe(res);
  }catch{res.writeHead(404).end();}
});
const residents='exile:alder:residents';

// Observe the actual IndexedDB records, including every compressed resident
// and movement section. Hash binary values from their bytes, not their
// object identity, and keep primary and backup rows separate.
async function snapshot(page){
  return page.evaluate(async()=>{
    const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
      n=>n.toString(16).padStart(2,'0')).join('');
    async function canonical(value){
      if(value===undefined)return ['undefined'];
      if(value instanceof ArrayBuffer||ArrayBuffer.isView(value))return [value.constructor.name,value.byteLength,await digest(value)];
      if(value instanceof Blob)return ['Blob',value.type,value.size,await digest(await value.arrayBuffer())];
      if(value instanceof Date)return ['Date',value.toISOString()];
      if(Array.isArray(value))return Promise.all(value.map(canonical));
      if(value&&typeof value==='object')return Object.fromEntries(await Promise.all(Object.keys(value).sort()
        .map(async key=>[key,await canonical(value[key])])));
      return value;
    }
    const hash=async row=>digest(new TextEncoder().encode(JSON.stringify(await canonical(row))));
    async function read(name){
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open(name);
        request.onupgradeneeded=()=>request.transaction.abort(); // the inspector never creates a database
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>resolve(request.result);
      });
      try{
        const tables=[...db.objectStoreNames];
        if(!tables.length)return {};
        const data=await new Promise((resolve,reject)=>{
          const tx=db.transaction(tables,'readonly'),result={};
          for(const table of tables){
            const rows=result[table]=[];
            const query=tx.objectStore(table).openCursor();
            query.onsuccess=()=>{
              if(!query.result)return;
              rows.push([query.result.key,query.result.value]);
              query.result.continue();
            };
          }
          tx.oncomplete=()=>resolve(result);
          tx.onabort=()=>reject(tx.error);
        });
        return Object.fromEntries(await Promise.all(tables.map(async table=>[table,
          await Promise.all(data[table].map(async([key,row])=>({key,hash:await hash(row),
            ...(table==='households'?{head:row}:{}),
          })))])));
      }finally{db.close();}
    }
    const databases={};
    for(const {name} of await indexedDB.databases()){
      if(name.startsWith('exile:'))databases[name]=await read(name);
    }
    return {databases,local:Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]))};
  });
}

const visible=(page,selector)=>page.locator(selector).filter({visible:true}).first();
const button=(page,id,value)=>visible(page,'button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':''));
const press=(page,id,value)=>button(page,id,value).click();
const ride=(page,value)=>press(page,'ride',value);
const same=async(page,before,message)=>assert.deepEqual(await snapshot(page),before,message);
const landing=page=>button(page,'title','slots').waitFor();
const pause=async page=>{
  await press(page,'panel','pause');
  await visible(page,'#panel[data-page=pause] :is(.fileLink,section.gameFile)').waitFor();
};
async function files(page){
  const files=visible(page,'#panel[data-page=pause] section.gameFile');
  if(!await files.isVisible())await press(page,'files','open');
  await files.waitFor();
}
async function save(page){
  await files(page);await press(page,'save');
  await page.locator('#alert:visible').filter({hasText:'Household saved.'}).waitFor();
}
async function exported(page){
  await files(page);
  const [download]=await Promise.all([page.waitForEvent('download'),press(page,'export')]);
  const raw=await buffer(await download.createReadStream());
  const file=JSON.parse(raw);
  assert.equal(file.format,'alder-journey/1');
  const w=JSON.parse(file.body),p=w.players.p1;
  const player=Object.fromEntries(['title','xp','bag','story','skills','gear','worn','stats','records','artifacts'].map(k=>[k,p[k]]));
  return {hash:createHash('sha256').update(raw).digest('hex'),seed:w.seed,tick:w.tick,player};
}
async function stage(page,expected){
  const found=await page.waitForFunction(want=>{
    const have=document.getElementById('ride')?.dataset.stage;
    return (have===want||['error','lost','blocked'].includes(have))&&have;
  },expected).then(value=>value.jsonValue());
  assert.equal(found,expected);
}
async function enter(page,inGame=false){
  if(inGame)await press(page,'panel','help');
  await ride(page,'start');await stage(page,'walk');
}
async function chapter(page,n){
  await ride(page,'parts');await stage(page,'parts');
  await ride(page,'chapter'+n);
  await stage(page,['walk','call','offer'][n]);
}
async function buy(page){
  await chapter(page,2);
  await ride(page,'five');await stage(page,'choice');
}
async function tryMenus(page){
  await ride(page,'pack');
  await press(page,'setting','packView|list');
  await press(page,'goods','food');
  await press(page,'panel','skills');
  await press(page,'study','wind');
  await press(page,'inspect','rider');
  await press(page,'study','rider');
  await page.keyboard.press('Escape');
  await stage(page,'result');
}
async function complete(page){
  // A rapid second tap at the same spot would be the first purchase again.
  await page.waitForTimeout(350);
  await ride(page,'sell');await stage(page,'result');
  await tryMenus(page);
  await page.waitForTimeout(350);
  await ride(page,'direct');await stage(page,'home');
}
async function keepFive(page){
  await page.waitForTimeout(350);
  await ride(page,'keep');await stage(page,'result');
  await ride(page,'pack');
  assert.equal(await button(page,'ride','feed').count(),0,'Mara has not received her sacks yet');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await ride(page,'direct');
  await stage(page,'home');
  await page.locator('.errandFeed').waitFor();
  // On desktop the link sits on top of the previous Skip ride button.
  await page.waitForTimeout(350);
}
async function exit(page,inGame=false){
  await ride(page,'exit');await page.locator('#ride').waitFor({state:'detached'});
  if(inGame){await visible(page,'#panel[data-page=help]').waitFor();await pause(page);}
  else await landing(page);
}
async function finish(page){
  await ride(page,'finish');
  await page.locator('#ride').waitFor({state:'detached'});
}
async function createHousehold(page,slot){
  if(slot>1)await press(page,'title','slots');
  await press(page,'new',String(slot));await press(page,'title','world');
  await page.locator('#seed').fill(String(320+slot));await press(page,'begin');
  await page.locator('#hud button[data-do=use]').filter({hasText:'Mara'}).waitFor();
  await press(page,'use');await page.getByRole('dialog',{name:'Seven sacks'}).waitFor();
  await visible(page,'#panel .choices button').click();
  await visible(page,'#panel [data-do=reply]').waitFor();
  await press(page,'close');
  // Keep a genuine route companion record as well as a primary and backup.
  await press(page,'panel','map');await page.locator('#destination').selectOption('mill');
  await press(page,'pin','road-mill');
  await page.waitForFunction(slot=>{
    const raw=localStorage.getItem('exile:alder:residents');
    return raw&&JSON.parse(raw).slots[slot]?.pin==='road-mill';
  },slot);
  await pause(page);
  const journey=await exported(page);
  assert.equal(journey.seed,320+slot);assert(journey.player.story.opening);
  await press(page,'exit');await landing(page);
  const kept=await snapshot(page),stored=kept.databases[residents];
  assert.equal(stored.households.length,slot);
  assert(stored.copies.some(row=>row.key===slot)&&stored.copies.some(row=>row.key===-slot));
  assert.equal(JSON.parse(kept.local[residents]).slots[slot].pin,'road-mill');
  assert(kept.local['exile:alder:story'],'a genuine opening earned the story badge');
  assert(JSON.parse(kept.local['hub:results']).exile,'normal play recorded home activity');
}
async function openHousehold(page){
  await press(page,'title','slots');await press(page,'continue','1');
  await visible(page,'#hud').waitFor();await pause(page);await save(page);
}
function otherHouseholds(view){
  return Object.fromEntries(Object.entries(view.databases[residents])
    .map(([store,rows])=>[store,rows.filter(row=>Math.abs(row.key)!==1)]));
}
function activeMetadata(view){
  const {when,revision,...metadata}=view.databases[residents].households.find(row=>row.key===1).head;
  return metadata;
}
function reloadAgrees(before,after){
  // A normal pagehide may resave the active household. It must preserve
  // the actual journey. All unrelated records must remain byte-identical.
  assert.deepEqual(after.local,before.local,'tutorial reload changed local progression');
  assert.deepEqual(otherHouseholds(after),otherHouseholds(before));
  const old=before.databases[residents],next=after.databases[residents];
  assert.deepEqual(activeMetadata(after),activeMetadata(before));
  const copy=(rows,key)=>rows.copies.find(row=>row.key===key);
  assert.deepEqual(copy(next,1),copy(old,1),'tutorial reload changed the active primary');
  const backup=copy(next,-1);
  // Normal periodic backup rotation can copy the unchanged primary.
  assert(backup&&[copy(old,-1).hash,copy(old,1).hash].includes(backup.hash),'tutorial reload changed the active backup');
  const others=view=>Object.fromEntries(Object.entries(view.databases).filter(([key])=>key!==residents));
  assert.deepEqual(others(after),others(before));
}

// Fault injection runs on a separate page after its ordinary checks. No
// saved-game or gameplay hooks. Shift elapsed time only inside the guide.
async function recovery(page,link){
  await page.addInitScript(()=>{
    const now=performance.now.bind(performance),frame=requestAnimationFrame.bind(window);
    let elapsed=0,failFirst=true;
    window.advanceGuideTime=()=>elapsed+=30000;
    performance.now=()=>now()+elapsed;
    window.requestAnimationFrame=callback=>frame(t=>callback(t+elapsed));
    let live;
    window.campaignActions=[];window.feedAttempts=0;
    window.Worker=class extends Worker{
      constructor(url,options){
        super(url,options);
        if(!String(url).endsWith('/hf/solo.js'))return;
        if(failFirst){
          failFirst=false;
          queueMicrotask(()=>this.dispatchEvent(new Event('error')));
        }
      }
      postMessage(message,...args){
        if(message.type==='errand'&&message.data==='feed'&&++window.feedAttempts===1){
          queueMicrotask(()=>this.dispatchEvent(new Event('error')));
          return;
        }
        if(message.type==='open')live=this;
        if(this===live&&message.type==='act')window.campaignActions.push(message.data.kind);
        return super.postMessage(message,...args);
      }
    };
    window.failCampaign=()=>live.dispatchEvent(new Event('error'));
  });
  await page.goto(link);await landing(page);
  await ride(page,'start');await stage(page,'error');
  await ride(page,'chapter0');await stage(page,'walk');
  await buy(page);await keepFive(page);
  // A second touch may arrive on the new page before the player can read
  // the cost. Send the same coordinates to both targets in a single frame.
  const repeats=await page.evaluate(()=>{
    const click=selector=>document.querySelector(selector).dispatchEvent(new MouseEvent('click',
      {bubbles:true,detail:1,clientX:204,clientY:237}));
    click('.errandFeed');
    click('#rideBook [data-value=feed]');
    return window.feedAttempts;
  });
  assert.equal(repeats,0,'opening Pack also spent the last sack');
  await page.waitForTimeout(350);
  await ride(page,'feed');
  await page.locator('#ride[data-stage=home] .errandCard:not(:has(.errandFeed))').waitFor();
  assert(await page.locator('#ride .rideNarrative').filter({hasText:/You kept the barley\./}).isVisible(),
    'A failed feed must leave the player with the barley and explain that in the narration');
  assert.equal(await page.locator('#ride .speech').count(),0,'do not give Mara the narrator’s line');
  assert.equal(await page.evaluate(()=>window.feedAttempts),1);
  assert.equal(await page.locator('.errandFeed').count(),0);
  assert(await button(page,'ride','finish').isEnabled(),'optional feeding failure blocked the exit');
  await buy(page);await keepFive(page);
  await page.locator('.errandFeed').click();
  await ride(page,'feed');
  await page.locator('#ride .speech').filter({hasText:/sixth/}).waitFor();
  assert.equal(await page.evaluate(()=>window.feedAttempts),2);
  await exit(page);
  await press(page,'new','1');await press(page,'title','world');
  await page.locator('#seed').fill('321');await press(page,'begin');
  await page.locator('#hud button[data-do=use]').filter({hasText:'Mara'}).waitFor();
  await press(page,'use');await visible(page,'#panel .choices button').click();
  await visible(page,'#panel [data-do=reply]').waitFor();await press(page,'close');
  const clock=page.locator('#location [data-do=flow]:visible');
  const initial=await clock.innerText();
  const guide=async()=>{
    await page.keyboard.press('/');await visible(page,'#panel[data-page=help]').waitFor();
    await ride(page,'start');await stage(page,'walk');
  };
  await guide();await page.evaluate(()=>window.advanceGuideTime());
  await page.waitForTimeout(150);
  // Here the second click lands on the backdrop that closes the guide.
  await button(page,'ride','exit').dblclick({delay:30});
  assert(await visible(page,'#panel[data-page=help]').isVisible(),'double Exit also closed the guide');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  assert.equal(await clock.innerText({timeout:2000}),initial,'practice consumed the first task reading time');
  // The return button covers the live field. A second click there can
  // reach the campaign as a strike before a click handler sees it.
  await guide();await chapter(page,2);await page.keyboard.press('1');await stage(page,'result');
  await ride(page,'direct');await stage(page,'home');await page.waitForTimeout(350);
  const finish=button(page,'ride','finish'),box=await finish.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const actions=await page.evaluate(()=>window.campaignActions.length);
  await page.mouse.dblclick(x,y,{delay:30});
  await page.locator('#ride').waitFor({state:'detached'});
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(n=>window.campaignActions.slice(n),actions),[],
    'a second click on Return to game reached live play');
  assert.equal(await clock.innerText({timeout:2000}),initial);
  await page.mouse.click(x,y);
  await page.waitForFunction(n=>window.campaignActions.length>n,actions);
  assert.equal(await page.evaluate(n=>window.campaignActions[n],actions),'strike');
  await clock.waitFor({state:'hidden'});
  await guide();await page.evaluate(()=>window.failCampaign());
  await page.locator('#ride').waitFor({state:'detached'});
  await landing(page);await press(page,'continue','1');
  await visible(page,'#hud').waitFor();
  await page.locator('#objective').filter({hasText:'The last sowing'}).waitFor();
}

let browser;
try{
  if(server){server.listen(0,'127.0.0.1');await once(server,'listening');}
  const site=new URL(address||'http://127.0.0.1:'+server.address().port);
  assert(['127.0.0.1','localhost'].includes(site.hostname));
  const link=site.origin+'/exile/?atlas=1&labRunSource=agent';
  browser=await pw[engine].launch();
  const errors=[],requests=[];
  async function isolated(){
    const context=await browser.newContext({viewport:{width:1140,height:760},acceptDownloads:true,serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===site.origin&&['GET','HEAD'].includes(request.method())&&!url.pathname.startsWith('/exile-api/'))return route.continue();
      requests.push([request.method(),url.pathname]);
      return route.abort();
    });
    await context.routeWebSocket('**/*',ws=>{requests.push(['WEBSOCKET',new URL(ws.url()).pathname]);ws.close();});
    return page;
  }
  const page=await isolated();
  await page.goto(link);await landing(page);
  const empty=await snapshot(page);
  assert.equal(empty.databases[residents]?.households?.length??0,0);
  assert.equal(empty.local['exile:alder:story'],undefined);
  assert.equal(empty.local['exile:alder:lastParty'],undefined);
  assert.equal(JSON.parse(empty.local['hub:results']||'{}').exile,undefined);

  await enter(page);await buy(page);await same(page,empty,'partial tutorial created storage');
  await complete(page);await same(page,empty,'completed tutorial created storage');
  await chapter(page,0);await buy(page);await same(page,empty,'Chapter replay created storage');
  await page.reload();await landing(page);await same(page,empty,'title reload created storage');
  await enter(page);
  await button(page,'ride','exit').focus();
  await page.keyboard.down('Enter');
  try{
    await landing(page);
    await page.keyboard.down('Enter');
    assert.equal(await page.locator('#ride').count(),0,'holding Enter reopened the tutorial');
  }finally{await page.keyboard.up('Enter');}

  await page.goto(link+'&lesson=ride');await stage(page,'walk');
  await buy(page);await page.reload();await stage(page,'walk');
  await same(page,empty,'direct link/reload changed storage');
  await buy(page);await complete(page);await finish(page);
  // A fresh tutorial can lead to appearance selection. Only ordinary
  // confirmation of the new valley is allowed to create a household.
  await button(page,'title','world').waitFor();await press(page,'title','landing');
  await same(page,empty,'completion offered unearned household progression');
  await page.goto(link);await landing(page);
  console.log(engine,'fresh title, chapter replay and direct-link reload: identical storage');

  for(const slot of [1,2,3])await createHousehold(page,slot);
  const saved=await snapshot(page);
  await enter(page);await buy(page);await complete(page);await finish(page);await landing(page);
  await same(page,saved,'title completion changed an occupied household');
  await enter(page);await buy(page);await exit(page);await same(page,saved,'title exit changed storage');
  await enter(page);await buy(page);await page.reload();await landing(page);
  await same(page,saved,'title reload changed an occupied household');
  console.log(engine,'three occupied households, primaries, backups and routes: identical storage');

  await openHousehold(page);
  const before=await snapshot(page),journey=await exported(page);
  await enter(page,true);await buy(page);await same(page,before,'tutorial choice changed the active save');
  await complete(page);await same(page,before,'tutorial completion changed the active save');
  await chapter(page,0);await buy(page);await same(page,before,'tutorial replay changed the active save');
  await keepFive(page);await page.locator('.errandFeed').click();await ride(page,'feed');
  await page.locator('#ride .speech').filter({hasText:/sixth/}).waitFor();
  await same(page,before,'feeding a practice horse changed the active save');
  await exit(page,true);
  assert.deepEqual(await exported(page),journey,'live household changed while practising');
  await same(page,before,'leaving tutorial changed local progression');
  await enter(page,true);await buy(page);await page.reload();await landing(page);
  reloadAgrees(before,await snapshot(page));
  console.log(engine,'in-game exit and reload: identical live journey and saved bodies');

  await openHousehold(page);
  const resumed=await snapshot(page),prior=await exported(page);
  await enter(page,true);await buy(page);await complete(page);
  await same(page,resumed,'completed tutorial wrote a household');
  await finish(page);await visible(page,'#hud').waitFor();await pause(page);
  const live=await exported(page),returned=await snapshot(page);
  assert.equal(live.seed,prior.seed);assert(live.tick>=prior.tick);
  assert.deepEqual(live.player,prior.player,'completion carried tutorial progression into ordinary play');
  assert.deepEqual(returned.local,resumed.local);
  assert.deepEqual(otherHouseholds(returned),otherHouseholds(resumed));
  assert.deepEqual(activeMetadata(returned),activeMetadata(resumed));
  assert.equal(returned.databases[residents].households.length,3);

  await page.context().close();
  const faults=await isolated();
  await recovery(faults,link);
  await faults.context().close();
  console.log(engine,'practice retry, interrupted feeding, reading pause, double clicks and campaign failure recovery passed');
  assert.deepEqual(requests.filter(([method,path])=>!['GET','HEAD'].includes(method)||path.startsWith('/exile-api/')),[]);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS return to game, no unearned progress, no party or recording requests, no browser errors');
}finally{
  await browser?.close();
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
