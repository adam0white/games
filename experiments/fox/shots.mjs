// PLAYWRIGHT=/path/to/package.json node shots.mjs URL OUT_DIR SAVE.json
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
let [base,out,file]=process.argv.slice(2);
if(!file||!process.env.PLAYWRIGHT)throw Error('Pass URL, output directory and save. Set PLAYWRIGHT to the module or package path.');
if(statSync(out,{throwIfNoEntry:false})?.isFile())[out,file]=[file,out];
const path=resolve(process.env.PLAYWRIGHT);
const req=createRequire(statSync(path).isDirectory()?join(path,'package.json'):path);
const {chromium}=req(/\.m?js$/.test(path)?path:'playwright');
mkdirSync(out,{recursive:true});
const key='fox:run:v1',save=JSON.parse(readFileSync(file,'utf8'));
const supplied=save[key]?Object.fromEntries(Object.entries(save).filter(([k])=>k.startsWith('fox:'))
  .map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)])):{[key]:typeof save==='string'?save:JSON.stringify(save)};
// Play five hands through the real page listeners. Isolate Node's harness globals.
const checkpoints=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  import {freshHouse,oldSave,reviewSaves} from './fixtures.mjs';
  import {page} from './harness.mjs';
  const cards=[];
  let result;
  const house=await freshHouse(p=>{
    p.idle();
    cards.push(Object.fromEntries(p.store));
    if(!p.get('pocket').hidden&&!p.get('lightWick').hidden)result??=cards.at(-1);
  });
  const miss=await page(320,568);
  miss.click('begin');miss.frame();miss.frames(481);
  for(let n=0;n<2;n++){
    if(n)miss.click('go');
    miss.event('down',160);miss.frames(140);miss.event('up',160);miss.frames(165);
  }
  if(miss.get('scores').hidden)throw Error('Missing low-score meters');
  const meters=Object.fromEntries(miss.store);
  const data=(await page(414,725,JSON.stringify({...oldSave(),at:Date.now()}))).state();
  const c=data.run.company;
  Object.assign(c,{echoes:895000,applause:2,bookings:2,stars:99});
  c.jobs[0].rehearsal.points=30000;
  // A paid repeat switch well above the current reward stays armed.
  c.auto.encore=true;c.orders.encore={when:'gain',value:23000};
  const tied=structuredClone(data),j=tied.run.company.jobs[0];
  tied.run.library[2]=structuredClone(tied.run.library[j.take.id]);
  j.takes[1]={...structuredClone(j.take),id:2};
  const single=structuredClone(tied);
  single.run.company.jobs[0].takes=[single.run.company.jobs[0].take];
  const blocked=structuredClone(data);
  for(const id of ['encore','tour','school'])blocked.run.company[id].gross=0;
  blocked.run.company.jobs[0].rehearsal.points=0;
  console.log(JSON.stringify({result,cards,meters,fresh:Object.fromEntries(house.store),data,blocked,tied,single,review:await reviewSaves()}));
`],{cwd:fileURLToPath(new URL('.',import.meta.url)),encoding:'utf8',maxBuffer:32*1024*1024}));
mkdirSync(join(out,'saves'),{recursive:true});
for(const [name,{save}] of Object.entries(checkpoints.review))
  writeFileSync(join(out,'saves',name+'.json'),JSON.stringify(save));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),report=[];
const url=new URL(base);
if(!url.pathname.endsWith('/')&&!url.pathname.endsWith('.html'))url.pathname+='/';
if(url.pathname==='/')url.pathname='/fox/';
url.searchParams.set('labRunSource','agent');
try{
  const page=await browser.newPage({viewport:{width:414,height:725},hasTouch:true,deviceScaleFactor:1});
  const applause=[];
  page.on('response',response=>{
    if(new URL(response.url()).pathname.endsWith('/fox/audio/applause.mp3'))
      applause.push({status:response.status(),type:response.headers()['content-type']});
  });
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin&&r.request().method()==='GET'?r.continue():r.abort());
  const visible=sel=>page.locator(sel).first().isVisible();
  const tap=sel=>page.locator(sel).first().tap({timeout:4000});
  async function dismiss(){
    for(let i=0;i<32;i++){
      const sel='#closeChart:visible,#unfold:visible,#spot:visible,#skipSpot:visible';
      if(!await visible(sel))return;
      await tap(sel);
    }
    throw Error('Unanswered card');
  }
  const press=async sel=>{await tap(sel);await dismiss();};
  async function capture(name){
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(390);
    const data=await page.evaluate(async()=>{
      const {contrast,sheetFaults}=await import('./layout.js');
      const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
      const modal=document.querySelector('dialog[open]')||document;
      const flags=sheetFaults();
      for(const el of modal.querySelectorAll('button,summary,[aria-label]')){
        if(visible(el) && [el.innerText,el.getAttribute('aria-label')].some(t=>/^(more|less|details)$/i.test(t?.trim())))
          flags.push(el.id+' disclosure');
      }
      const buttons=[...modal.querySelectorAll('button,.sheetTitle,#book [data-group]')].filter(visible).map(e=>{
        const title=e.matches('[data-group]'),style=getComputedStyle(e,title?'::before':null);
        const text=title?e.dataset.group:[e.innerText.trim(),e.dataset.gain].filter(Boolean).join(' ')||getComputedStyle(e,'::after').content.replace(/^none$|"/g,'');
        const id=e.id||e.dataset.ticket||text,box=e.getBoundingClientRect().toJSON();
        const colour=style.color,background=style.backgroundColor;
        let ratio=contrast(colour,background);
        for(const node of e.querySelectorAll('b,span,em,strong,small,div,h2'))if(visible(node)&&node.innerText.trim()){
          const s=getComputedStyle(node);
          ratio=Math.min(ratio,contrast(s.color,s.backgroundColor==='rgba(0, 0, 0, 0)'?background:s.backgroundColor));
        }
        if(!text)flags.push(id+' blank');
        if(e.tagName==='BUTTON'&&(box.width<43.99||box.height<43.99))flags.push(id+' below 44px');
        if(ratio<4.5)flags.push(id+' low contrast');
        const strip=e.closest('#oldTellings,#pupils'),pane=e.closest('#contents,#preferences,#book,#resultBody,#summaryBody,#shopBody');
        if(!strip && (box.left<-.5||box.right>innerWidth+.5) || !pane && (box.top<-.5||box.bottom>innerHeight+.5))flags.push(id+' outside viewport');
        return {id,text,box,colour,background,ratio,disabled:!!e.disabled,button:e.tagName==='BUTTON'};
      });
      return {buttons,flags};
    });
    await page.screenshot({path:join(out,name+'.png')});
    data.sizes={};
    if(await visible('#rooms:visible,#pocket:visible,#sheet[open],#returnChart[open],#card:visible,#line:visible')){
      for(const [width,height] of [[320,568],[390,844],[414,774],[1222,883],[1280,720],[414,725]]){
        await page.setViewportSize({width,height});
        const errors=await page.evaluate(async()=>{
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          return (await import('./layout.js')).sheetFaults();
        });
        if(width===320)await page.screenshot({path:join(out,name+'-320.png')});
        data.sizes[width+'x'+height]=errors;
        data.flags.push(...errors.map(e=>width+' '+e));
      }
    }
    report.push({name,...data});console.log(name,...data.flags);
  }
  // Apply a checkpoint after the previous document's pagehide save.
  await page.addInitScript(()=>{
    const data=JSON.parse(sessionStorage.getItem('fox-shot')||'{}');
    localStorage.clear();localStorage.setItem('hf-lab-recording-off','1');
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);
  });
  async function open(storage,watch=false){
    await page.evaluate(data=>sessionStorage.setItem('fox-shot',JSON.stringify(data)),storage);
    await page.reload();
    await page.waitForSelector('#stage[data-scene]');
    if(!watch)await dismiss();
  }
  await page.goto(url.href);
  if(!await page.locator('#theatre').count()&&url.pathname==='/fox/'){
    url.pathname='/experiments/fox/';await page.goto(url.href);
  }
  await page.waitForSelector('#begin:visible');await capture('title');
  for(const [i,save] of checkpoints.cards.entries()){
    await open(save);await page.waitForSelector('#card:visible');
    await capture('telling-'+(i+1));
  }
  await open(checkpoints.meters);await page.waitForSelector('#scores:visible');await capture('meters');
  await open(checkpoints.result);await capture('result');
  await press('#lightWick');await capture('result-preview');
  const storage=save=>({[key]:JSON.stringify({...save,at:Date.now()})});
  for(const [label,data] of [['fresh',checkpoints.fresh],['saved',supplied],['repeat',checkpoints.data],['blocked',checkpoints.blocked]]){
    await open(data.run?storage(data):data);
    if(!await page.waitForSelector('#places',{state:'visible',timeout:3000}).then(()=>true,()=>false))await press('#exitScene:visible,#homeNow:visible,#go:visible,#skip:visible').catch(async e=>{console.log('STUCK',await page.locator('button:visible').evaluateAll(es=>es.map(b=>b.id+':'+b.innerText.slice(0,30))),(await page.locator('body').innerText()).replace(/\s+/g,' ').slice(0,200));await page.screenshot({path:join(out,'stuck.png')});throw e;});
    await page.waitForSelector('#places:visible');
    await capture(label+'-theatre');
    if(await page.locator('#places button:visible').count()>4)report.at(-1).flags.push('More than four places');
    const ids=await page.locator('#places button:visible,#props button:visible,#settings:visible').evaluateAll(es=>es.map(e=>e.id));
    for(const id of ids){
      if(label==='blocked' && id!=='curtain')continue;
      const prefix=label+'-'+id;
      await press('#'+id);await capture(prefix);
      if(id==='settings'){
        if(await visible('#audience')){
          await press('#audience');await capture(prefix+'-audience');await press('#back');
        }
        await press('#history');await capture(prefix+'-book');await press('#closeBook');continue;
      }
      if(id==='curtain'){
        const tickets=await page.locator('[data-ticket]:visible').evaluateAll(es=>es.map(e=>e.dataset.ticket));
        for(const ticket of tickets){
          if(!await visible('#curtains'))await press('#curtain');
          await press('[data-ticket="'+ticket+'"]');await capture(label+'-'+ticket);
          await press('#close');
        }
        continue;
      }
      if(id==='nell'&&await visible('#pupils button')){
        await press('#pupils button');await capture(prefix+'-placement');
      }
      if(id==='spools'&&await visible('#oldTellings button')){
        await press('#oldTellings button');await capture(prefix+'-earlier');
      }
      const close='#dismiss:visible,#close:visible,#shutShop:visible,#cancel:visible';
      if(await visible(close))await press(close);
    }
  }
  for(const label of ['tied','single']){
    await open(storage(checkpoints[label]));
    await press('#spools');
    await capture(label+'-tellings');
  }
  const parts=['moon','bird','bite','lamp','call','street','answer','towns','night'];
  for(const [name,{save,part,ticket}] of Object.entries(checkpoints.review)){
    await open({[key]:JSON.stringify({...save,at:Date.now()})},name==='watchman');
    if(name==='watchman'){
      await page.waitForSelector('#returnChart[open]');
      await capture(name+'-arrival');await dismiss();
    }
    await page.waitForSelector('#playNext:visible');
    await capture(name+'-theatre');
    if(name==='night-unlocked'){
      for(const id of ['troupe','nell','spools']){
        if(!await visible('#'+id))continue;
        await press('#'+id);await capture(name+'-'+id);
        if(id==='nell'&&await visible('#pupils button')){
          await press('#pupils button');await capture(name+'-placement');
        }
        await press('#dismiss:visible,#cancel:visible');
      }
    }
    if(await visible('#curtain')){
      await press('#curtain');
      if(ticket){
        const sel='[data-ticket="'+ticket+'"]';
        await press(sel);
      }
      await capture(name+(ticket?'-ticket':'-curtain'));
      if(ticket){
        // tap, not press: press would dismiss the summary this step captures.
        await tap('#reset');
        await page.waitForSelector('#returnChart[open]');
        await capture(name+'-receipt');
        await open(storage(save));
      }else await press('#dismiss');
    }
    if(await visible('#tryPart') && save.run.company.completed<part)await press('#tryPart');
    else if(+await page.locator('#playNext').getAttribute('data-part')===part-1)await press('#playNext');
    else {
      await press('#troupe');await press('#'+parts[part-1]);await press('#perform');
    }
    await page.waitForSelector('#stage[data-scene="play"][data-job="'+parts[part-1]+'"]');
    await capture(name+'-scene');
  }
  const flags=[];
  if(!applause.length)flags.push('No applause response after touch');
  if(applause.some(r=>r.status!==200 || !/^audio\/mpeg(?:;|$)/i.test(r.type)))flags.push('Expected audio/mpeg and HTTP 200');
  report.push({name:'applause',buttons:[],flags,applause});
  console.log('applause',applause,...flags);
}finally{
  writeFileSync(join(out,'buttons.json'),JSON.stringify(report,null,2));
  await browser.close();
}
if(report.some(entry=>entry.flags.length))process.exitCode=1;
