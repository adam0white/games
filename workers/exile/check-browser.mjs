// Exercise the shipped UI and its real room service. Two independent browser
// contexts. The main test uses only rendered controls. The optional local walk
// also reads the test map and steers the camera, never setting a position.
import assert from 'node:assert/strict';
import { chromium } from './browsers.mjs';
import {gunzipSync} from 'node:zlib';
import { pathToQuay } from './path-to-quay.mjs';
const origin=new URL(process.argv[2]||'http://127.0.0.1:4564').origin;
const sail=process.argv.includes('--sail'),mixed=process.argv.includes('--mixed');
if(sail)assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Use loopback for the steered crossing.');
const host=origin+'/exile/?labRunSource=agent'+(sail?'&debug=1':'');
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']});
const errors=[],reports=[];
async function visit(){
  const page=await browser.newPage({viewport:{width:930,height:614},deviceScaleFactor:1});
  page.setDefaultTimeout(32000);
  page.on('pageerror',e=>errors.push(e.name));
  page.on('response',r=>{if(r.url().startsWith(origin+'/exile-api/')&&!r.ok())errors.push(r.status());});
  // Local Unity modules load from verified blobs. Route only network requests.
  await page.route(/^https?:/,route=>{
    const req=route.request();
    if(req.url().startsWith(origin+'/'))return route.continue();
    if(new URL(req.url()).pathname==='/lab/api/linked'){
      if(req.method()==='POST'){
        try{
          const record=JSON.parse(gunzipSync(req.postDataBuffer()));
          if(record.game==='exile')reports.push({page,record});
        }catch{errors.push('Undecodable play record');}
      }
      return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,
        'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'},body:'{}'});
    }
    return route.fulfill({status:204});
  });
  // Let the kit exercise its recorder on loopback. Every off-site
  // request is intercepted above in this isolated, disposable context.
  if(!sail&&['127.0.0.1','localhost'].includes(new URL(origin).hostname))
    await page.addInitScript(()=>localStorage.setItem('hf-lab-send-localhost','1'));
  return page;
}
const press=(page,id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().click();
const crowns=(page,value)=>page.locator('.myPurse').filter({hasText:new RegExp('^\\s*'+value+'\\s+crowns?\\s*$')}).waitFor();
const modal=(page,id)=>page.locator('#panel[data-page="'+id+'"]:visible').waitFor();
// Read the geometry the renderer actually received. The avatar changes
// pose between frames, so compare positions in the mesh's bind pose.
async function facialSurface(page,id){
  await page.waitForFunction(id=>{
    const {p,view}=window.__exile;
    return view.actors.get(id||p.id)?.children[0]?.isSkinnedMesh;
  },id);
  return page.evaluate(async id=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    const {p,view}=window.__exile,part=view.actors.get(id||p.id).children[0];
    const {position:v,skinIndex:j}=part.geometry.attributes;
    const face=[];
    for(let i=0;i<v.count;i++){
      if(v.getZ(i)<.086||v.getY(i)<1.563||Math.abs(v.getX(i))>.062)continue;
      if(!['head','jaw','eyes','lids','smile'].includes(part.skeleton.bones[j.getX(i)].name))continue;
      face.push(v.getX(i),v.getY(i),v.getZ(i));
    }
    return face;
  },id);
}
async function play(p){
  await p.locator('#hud:visible').waitFor();
  await p.locator('#reconnect').waitFor({state:'hidden'});
}
try{
  const a=await visit(),b=await visit();
  if(mixed)await b.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return kind.startsWith('webgl')?null:get.call(this,kind,...args);
    };
  });
  await a.goto(host);
  await press(a,'title','party');
  await press(a,'host');await a.fill('#travellerName','Rowan');await press(a,'title','world');
  await a.locator('#seed').fill('87201');await press(a,'begin');await modal(a,'party');
  const code=(await a.locator('.partyCode strong').innerText()).replace('–','');
  assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
  assert.ok(!await a.evaluate(()=>document.cookie.includes('exile_party')));
  let fitting;
  await b.goto(host+'#party='+code);
  await b.fill('#travellerName','Merryn Vale');
  if(sail){
    await press(b,'turn','focus');
    if(await b.locator('[data-do=resetFace]').isEnabled())await press(b,'resetFace');
    await press(b,'style','pattern|1');
    await press(b,'style','detailMark|5');
    await press(b,'style','eyeShade|2');
    if(!mixed){
      await b.waitForFunction(async()=>{
        const {motion}=await import('/exile/frontier/art/rig.js');
        const hero=motion(__exile.view.actors.get('p1'));
        return hero?.p.eyeShade===2&&!hero.refit;
      });
      fitting=await facialSurface(b);
      assert.ok(fitting.length>900,'fitted head has a facial surface');
    }
  }
  await press(b,'title','join');
  assert.equal(await b.locator('#code').inputValue(),code);
  assert.equal(new URL(b.url()).hash,'');
  await press(b,'begin');await play(b);
  if(sail){
    const guest=await b.evaluate(()=>({id:__exile.p.id,look:__exile.p.look}));
    assert.equal(guest.look.pattern,1);
    assert.equal(guest.look.detailMark,5);
    assert.equal(guest.look.eyeShade,2);
    await a.waitForFunction(id=>__exile.w.players[id]?.online,guest.id);
    assert.deepEqual(await a.evaluate(id=>__exile.w.players[id].look,guest.id),guest.look);
    if(fitting){
      assert.deepEqual(await facialSurface(b),fitting,'guest kept the fitted face');
      assert.deepEqual(await facialSurface(a,guest.id),fitting,'host sees the guest’s fitted face');
    }
  }
  await press(a,'close');await a.keyboard.press('p');await modal(a,'party');
  await a.locator('#panel .row').filter({hasText:'Merryn'}).waitFor();
  await press(a,'close');
  await press(a,'use');await modal(a,'talk');
  await a.locator('.choices button').first().click();
  await a.locator('[data-do=reply]').waitFor();await press(a,'close');
  await a.locator('#objective button').filter({hasText:'The last sowing'}).waitFor();
  assert.match(await b.locator('#objective').innerText(),/Seven sacks/);
  await a.keyboard.press('p');await press(a,'panel','offers');await modal(a,'offers');
  // Open both catalogues. Editing a request must not post a trade or
  // reset the other visitor's unfinished offer when the stall refreshes.
  const selectGood=async(page,id,key)=>{
    const pick=page.locator('#'+id);
    await pick.click();
    const opts=page.locator('dialog.goodsDialog');
    await opts.locator('button[value="'+key+'"]').click();
    assert.equal(await pick.locator('use').first().getAttribute('href'),'#item-'+key);
    assert.equal(await pick.getAttribute('value'),key);
  };
  await selectGood(a,'giveItem','wood');
  await selectGood(a,'wantItem','coin');
  await b.keyboard.press('p');await press(b,'panel','offers');await modal(b,'offers');
  await selectGood(b,'giveItem','herb');await selectGood(b,'wantItem','rope');
  const draft=page=>page.locator('.tradeForm+output').first();
  await b.locator('#wantCount').fill('2');
  assert.equal(await b.evaluate(()=>document.activeElement.id),'wantCount');
  const barter=await draft(b).innerText();
  assert.match(barter,/You give 1 yarrow.*\nYou get 2 rope/);
  assert.doesNotMatch(barter,/\b(Bad|Good|Best)\b/);
  // The preview was replaced by an input event, before the next snapshot.
  for(const k of ['herb','rope'])assert.equal(await draft(b).locator('use[href="#item-'+k+'"]').count(),1);
  await b.locator('#giveItem').click();
  await a.locator('#wantCount').fill('3');
  const sale=await draft(a).innerText();
  assert.match(sale,/You give 1 timber.*\nYou get 3 crowns if accepted/);
  await press(a,'offer');
  await a.locator('#panel button').filter({hasText:'Withdraw'}).waitFor();
  // The local crossing fixture can also prove that a remote update
  // arrived underneath the open picker. Live pages expose only the UI.
  if(sail)await b.waitForFunction(()=>__exile.w.offers.length===1);
  assert.equal(await b.locator('.goodsDialog[open]').count(),1);
  await b.locator('.goodsDialog [aria-label=Cancel]').click();
  const purchase=b.locator('.peerOffer').getByRole('button',{name:'Buy · 3 crowns',exact:true});
  await purchase.waitFor();
  assert.equal(await b.locator('#giveItem').getAttribute('value'),'herb');
  assert.equal(await b.locator('#wantItem').getAttribute('value'),'rope');
  assert.equal(await b.locator('#wantCount').inputValue(),'2');
  assert.equal(await draft(b).innerText(),barter);
  assert.match(await b.locator('.peerOffer').innerText(),/You give 3 crowns\nYou get 1 timber/);
  assert.match(await a.locator('.peerOffer').innerText(),/You give 1 timber.*\nYou get 3 crowns if accepted/);
  await purchase.click();
  await b.getByText('No offers yet.',{exact:true}).waitFor();
  await crowns(b,12);
  await press(a,'close');await a.keyboard.press('b');await modal(a,'pack');
  await crowns(a,18);
  await press(a,'close');await press(b,'close');
  await b.keyboard.down('d');await b.waitForTimeout(320);await b.keyboard.up('d');
  await a.locator('#pinOverlay .ally').filter({hasText:'Merryn'}).waitFor();
  await a.reload();await press(a,'title','party');await press(a,'resume');await play(a);
  await a.locator('#objective button').filter({hasText:'The last sowing'}).waitFor();
  await a.keyboard.press('b');await modal(a,'pack');
  await crowns(a,18);
  for(const page of [a,b]){
    assert.equal(await page.evaluate(c=>Object.values(localStorage).some(s=>s.includes(c)),code),false,'No invitation in local saves.');
  }
  // The other seat has an unfinished exchange. A new listing must arrive
  // without refreshing the page or discarding the price it was editing.
  await b.keyboard.press('p');await press(b,'panel','offers');
  await b.locator('#wantCount').fill('27');
  await press(a,'close');await a.keyboard.press('p');await press(a,'panel','offers');
  const id=await a.locator('#pieceId').inputValue();
  await a.locator('#price').fill('7');
  assert.match(await a.locator('.tradeForm+output').last().innerText(),/condition.*\nNo previous sale\.\nYou get 7 crowns/);
  a.once('dialog',dialog=>dialog.accept());
  await press(a,'list');
  await a.locator('#panel button').filter({hasText:'Withdraw'}).waitFor();
  const buy=b.getByRole('button',{name:'Buy · 7 crowns',exact:true});
  await buy.waitFor();
  assert.equal(await b.locator('#wantCount').inputValue(),'27');
  assert.match(await b.locator('.peerOffer').innerText(),/You give 7 crowns\nYou get .*condition/);
  await buy.click();
  await a.getByText('No offers yet.',{exact:true}).waitFor();
  await crowns(a,25);
  await press(b,'close');await b.keyboard.press('b');
  await crowns(b,5);
  await press(b,'panel','gear');
  await b.locator('#panel .toolRow[data-value="'+id+'"]').click();
  const gear=b.locator('article').filter({hasText:id});
  await gear.getByText(/Rowan to Merryn Vale for 7 crowns/).waitFor();
  assert.equal(await gear.count(),1);
  if(sail){
    await press(a,'close');await press(b,'close');
    const button=(page,name)=>page.locator('#panel').getByRole('button',{name,exact:true});
    const current=await b.evaluate(()=>window.__exile.w.day);
    await b.keyboard.press('t');await modal(b,'camp');
    await a.keyboard.press('t');await button(a,'Rest until dawn').click();
    await button(b,'Agree to rest').waitFor();
    await a.locator('#hud').getByRole('button',{name:/Rest.*1.*2/}).click();
    await a.locator('#panel').getByText('Waiting for Merryn Vale.').waitFor();
    await b.locator('#panel').getByText('Rowan wants to rest until dawn.').waitFor();
    for(const page of [a,b])await page.locator('#panel').getByText(/At dawn 08:00 · Food .*Health .*sleep/).waitFor();
    await button(a,'Withdraw').click();
    await button(b,'Agree to rest').waitFor({state:'hidden'});
    assert.equal(await b.evaluate(()=>window.__exile.w.day),current);
    await a.keyboard.press('t');await button(a,'Rest until dawn').click();
    await button(b,'Agree to rest').click();
    for(const page of [a,b])await page.waitForFunction(d=>window.__exile.w.day===d+1,current);
    console.log('PASS a withdrawal kept both clocks still, a new request and vote advanced to the next dawn.');
    await Promise.all([quay(a),quay(b)]);
    // B already has the pier and crew sheets open for all three changes.
    await button(a,'Take the helm').click();
    await button(b,'Board').click();
    for(const page of [a,b]){
      await page.locator('#instrument button').click();
      await modal(page,'crew');
    }
    const chart=page=>page.locator('#panel h3').filter({hasText:/^Your chart · /});
    const personal=await chart(a).innerText();
    assert.doesNotMatch(personal,/No course set/);
    assert.equal(await chart(b).innerText(),'Your chart · No course set');
    await button(a,'Offer helm').click();
    await button(b,'Take the helm').waitFor();
    await button(a,'Withdraw offer').click();
    await button(b,'Take the helm').waitFor({state:'hidden'});
    await button(a,'Offer helm').click();
    await button(b,'Take the helm').click();
    await a.locator('#panel').getByText('Merryn Vale at the helm',{exact:true}).waitFor();
    // Accepting returns the new skipper to the controls. Reopen the chart.
    await b.locator('#panel').waitFor({state:'hidden'});
    await b.locator('#instrument button').click();
    await modal(b,'crew');
    await b.locator('#panel').getByText('Merryn Vale at the helm',{exact:true}).waitFor();
    assert.equal(await chart(a).innerText(),personal);
    assert.equal(await chart(b).innerText(),'Your chart · No course set');
    assert.equal(await button(a,'Offer helm').count(),0);
    console.log('PASS two walks to Long Quay, live boarding, helm offer, withdrawal, reoffer and transfer with private charts');
  }
  if(mixed)assert(await b.evaluate(()=>!!document.querySelector('#scene').getContext('2d')));
  if(!sail){
    // Real play mode records on leaving. The steered developer mode does not.
    for(const page of [a,b]){
      await press(page,'close');await page.keyboard.press('Escape');
      const ended=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/lab/api/linked');
      await press(page,'exit');await ended;
      await page.locator('#startPanel [data-do=new]').first().waitFor();
      const seen=reports.filter(r=>r.page===page&&r.record.data?.summary);
      assert.ok(seen.some(({record})=>record.runSource==='agent'&&record.data.start?.mode==='party'),
        'expected a compressed party summary from each visitor');
      const report=seen.find(({record:r})=>r.data.start?.mode==='party').record;
      assert.equal(report.build?.a,'2.3.0');
      for(const view of [report.data.start.renderer,report.data.summary.renderer]){
        assert.ok(['three','unity','map'].includes(view));
        if(mixed&&page===b)assert.equal(view,'map');
      }
      // Only the local continuation needs the resident clocks or control tape.
      assert.doesNotMatch(JSON.stringify(report),/alder-(?:journey|ensemble|host)|hf-run-copy|["]moves["]:|exile_party/);
    }
    console.log('PASS read the actual compressed summaries locally for both party members');
  }
  assert.ok(!reports.some(({record})=>/Rowan|Merryn|Vale\b|travellerName/.test(JSON.stringify(record))),'a character name entered the play report');
  assert.ok(!reports.some(({record})=>JSON.stringify(record).includes(code)),'invitation entered the play report');
  assert.deepEqual(errors,[]);
  console.log('PASS two rendered players, private link, independent choices, goods and equipment, live offers, movement and reload');
}finally{await browser.close();}

async function quay(page){
  const {w,here}=await page.evaluate(()=>{
    const {w,p}=window.__exile;
    return {w:{seed:w.seed,tick:w.tick,regrow:w.regrow,built:w.built,treaty:w.treaty},here:{x:p.x,z:p.z}};
  });
  const path=pathToQuay(w,here).map(({x,z})=>({x,z}));
  await page.evaluate(first=>window.__exile.control.focus(first,window.__exile.p),path[0]);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  try{
    await page.evaluate(async points=>{
      const start=performance.now(),game=window.__exile;
      let last=0,mark=[game.p.x,game.p.z];
      const d=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
      while(performance.now()-start<85000){
        const p=game.p;
        if(!p.swimming&&game.choices.some(q=>q.kind==='passage'))return;
        while(points.length>1&&d(p,points[0])<1.33)points.shift();
        if(performance.now()-start>last+6000){
          if(d(p,{x:mark[0],z:mark[1]})<.08){
            throw Error('Stopped before pier '+JSON.stringify({here:[p.x,p.z],next:points.slice(0,3),
              remaining:points.length,choices:game.choices.map(q=>q.kind),swim:p.swimming,ready:game.ready,panel:game.panel}));
          }
          last=performance.now()-start;mark=[p.x,p.z];
        }
        game.control.focus(points[0],p);
        await new Promise(resolve=>setTimeout(resolve,65));
      }
      throw Error('Could not reach the quay from '+game.p.x+' '+game.p.z);
    },path);
  }finally{
    await page.keyboard.up('w');await page.keyboard.up('Shift');
  }
  const use=page.locator('button[data-do="use"]:visible').first();
  for(let i=0;i<12&&!/Free ferry · South Roads/.test(await use.innerText());i++)await page.keyboard.press('q');
  assert.match(await use.innerText(),/Free ferry · South Roads/);
  await use.click();
  await modal(page,'ferry');
  await page.getByRole('button',{name:'Stay here'}).click();
  await use.filter({hasText:'Free ferry · South Roads'}).click();
  await modal(page,'ferry');
  const board=page.getByRole('button',{name:'Board now'});
  const ticks=await page.evaluate(()=>window.__exile.w.dayLength/48);
  assert([125,250].includes(ticks));
  assert.deepEqual(await board.evaluate(b=>JSON.parse(b.dataset.value)),{kind:'passage',ticks});
  assert.match(await board.innerText(),/30 min/);
  // The next arrival changes while the player reads. Keep the control focused.
  await board.focus();
  const initial=await board.locator('[data-arrival="'+ticks+'"]').innerText();
  assert.match(initial,/\d{2}:\d{2}$/);
  await page.waitForFunction(before=>{
    const arrival=document.querySelector('#panel[data-page=ferry] [data-arrival]');
    return arrival&&arrival.textContent!==before;
  },initial);
  assert.ok(await board.evaluate(b=>document.activeElement===b));
  await board.click();
  await page.locator('#actions .working').filter({hasText:'Ferry'}).waitFor();
  const trip=await page.evaluate(()=>{
    const {w,p}=window.__exile;
    return {motion:p.motion,ticks:p.until-p.since,due:p.until,now:w.tick,landings:p.stats.landings};
  });
  assert.match(await page.locator('#objective').innerText(),/South Roads\s*Arrive (Day \d+ · )?\d{2}:\d{2}/);
  assert.equal(trip.motion,'ferry');
  assert.equal(trip.ticks,ticks);
  assert.ok(trip.now<trip.due&&trip.landings===0);
  await use.filter({hasText:'Boats and freight'}).click();
  await modal(page,'quay');
  assert.ok(await page.evaluate(due=>{
    const {w,p}=window.__exile;
    return p.stats.landings===1&&p.coasts.includes('roads')&&
      w.events.some(e=>e.actor===p.id&&e.kind==='travel'&&e.t===due);
  },trip.due));
  const back=page.getByRole('button',{name:'Free ferry to Long Quay'});
  assert.deepEqual(await back.evaluate(b=>JSON.parse(b.dataset.value)),{kind:'packet',id:'roads',ticks});
}
