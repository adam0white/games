// PLAYWRIGHT=/path/to/package.json node shots.mjs URL OUT_DIR [SAVE.json]
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
let [base,out,file]=process.argv.slice(2);
if(!out||!process.env.PLAYWRIGHT)throw Error('Pass URL, output directory and save. Set PLAYWRIGHT to the module or package path.');
if(statSync(out,{throwIfNoEntry:false})?.isFile())[out,file]=[file,out];
const path=resolve(process.env.PLAYWRIGHT);
const req=createRequire(statSync(path).isDirectory()?join(path,'package.json'):path);
const {chromium,firefox}=req(/\.m?js$/.test(path)?path:'playwright');
mkdirSync(out,{recursive:true});
const key='fox:run:v1',save=file?JSON.parse(readFileSync(file,'utf8')):{};
const supplied=save[key]?Object.fromEntries(Object.entries(save).filter(([k])=>k.startsWith('fox:'))
  .map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)])):{[key]:typeof save==='string'?save:JSON.stringify(save)};
// Play five hands through the real page listeners. Isolate Node's harness globals.
const checkpoints=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  import {freshHouse,oldSave} from './fixtures.mjs';
  import {page} from './harness.mjs';
  import {verdictCheck} from './verdict-check.mjs';
  // Ordinary reloads deliberately leave results for the theatre. Preserve
  // the actual end-of-take controls separately for the CSS matrix below.
  const matrix={};
  const html= (await import('node:fs')).readFileSync('index.html','utf8');
  const ids=['theatre','stage','wallet','sale','undoBuy','discovery','progress','settings',
    ...Array.from(html.slice(html.indexOf('<section id="card"'),html.indexOf('<button id="undoBuy"'))
      .matchAll(/ id="(\\w+)"/g),m=>m[1])];
  function node(e){
    const {id,tag,hidden,disabled,attributes,dataset,className,textContent,style,children}=e;
    return {id,tag,hidden,disabled,attributes,dataset,className,textContent,style,children:children.map(node)};
  }
  const review=await verdictCheck((p,name)=>{
    matrix[name]=Object.fromEntries(ids.map(id=>[id,node(p.get(id))]));
  },()=>{});
  const replay=structuredClone(review['bird-tour-ready'].save);
  const moon=replay.run.company.jobs[0];
  Object.assign(replay.run,{screen:'replay',mode:'take',job:1,age:0,fold:null,
    performer:moon.student,copy:replay.run.library[moon.take.id]});
  const bank=structuredClone(review['night-unlocked'].save);
  Object.assign(bank.run,{ringsShown:true,moonShows:2,shows:2,bankAsked:false,bankTaught:false});
  const cards=[];
  let result;
  const house=await freshHouse(p=>{
    p.idle();
    cards.push(Object.fromEntries(p.store));
    if(!p.get('card').hidden)result??=cards.at(-1);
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
  console.log(JSON.stringify({result,cards,meters,fresh:Object.fromEntries(house.store),data,blocked,tied,single,review,replay,bank,matrix}));
`],{cwd:fileURLToPath(new URL('.',import.meta.url)),encoding:'utf8',maxBuffer:32*1024*1024}));
mkdirSync(join(out,'saves'),{recursive:true});
for(const [name,{save}] of Object.entries(checkpoints.review))
  writeFileSync(join(out,'saves',name+'.json'),JSON.stringify(save));
const browser=process.env.FOX_BROWSER==='firefox'?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),report=[];
const url=new URL(base);
if(!url.pathname.endsWith('/')&&!url.pathname.endsWith('.html'))url.pathname+='/';
if(url.pathname==='/')url.pathname='/fox/';
url.searchParams.set('labRunSource','agent');
try{
  const page=await browser.newPage({viewport:{width:414,height:725},hasTouch:true,deviceScaleFactor:1});
  await page.addInitScript(()=>{
    // Count ink, including canvas labels that the DOM walk cannot see.
    const context=CanvasRenderingContext2D.prototype;
    globalThis.foxThumbText=new Set();
    for(const key of ['fillText','strokeText']){
      const draw=context[key];
      context[key]=function(text,x,y,...rest){
        if(this.canvas.closest('#stage[data-scene=play]')){
          const box=this.canvas.getBoundingClientRect(),m=this.getTransform();
          const ink=this.measureText(text);
          const bottom=box.top+(m.b*x+m.d*(y+ink.actualBoundingBoxDescent)+m.f)*box.height/this.canvas.height;
          if(bottom>innerHeight-Math.min(150,innerHeight*150/725)+.5)foxThumbText.add(String(text));
        }
        return draw.call(this,text,x,y,...rest);
      };
    }
  });
  const applause=[];
  page.on('response',response=>{
    if(new URL(response.url()).pathname.endsWith('/fox/audio/applause.mp3'))
      applause.push({status:response.status(),type:response.headers()['content-type']});
  });
  page.on('pageerror',error=>report.push({name:'page',buttons:[],flags:[String(error)]}));
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin&&r.request().method()==='GET'?r.continue():r.abort());
  const visible=sel=>page.locator(sel).first().isVisible();
  const tap=sel=>page.locator(sel).first().tap({timeout:4000});
  async function dismiss(){
    for(let i=0;i<32;i++){
      if(await visible('#scene[open]')){await tap('#sceneSkip');continue;}
      const sel='#closeChart:visible,#unfold:visible,#spot:visible,#skipSpot:visible';
      if(!await visible(sel))return;
      await tap(sel);
    }
    throw Error('Unanswered card');
  }
  const press=async sel=>{await tap(sel);await dismiss();};
  async function capture(name,sweep=true){
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(390);
    const data=await page.evaluate(async()=>{
      const {contrast,sheetFaults}=await import('./layout.js');
      const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
      const modal=document.querySelector('#scene[open]')||document.querySelector('dialog[open]')||document;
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
        const captions=[e,...e.querySelectorAll('span')].filter(visible).map(el=>{
          const after=getComputedStyle(el,'::after');
          return after.display==='none' || after.content==='none'?'':after.content;
        });
        if(!text || e.tagName==='BUTTON' && !/[\p{Letter}\d]/u.test([text,...captions].join(' ')))
          flags.push(id+' missing visible word');
        if(e.matches('#wallet button,#marks button,#crossing button,#settings,#pauseTake') &&
           !/\p{Letter}/u.test([text,...captions].join(' ')))flags.push(id+' icon without word');
        if(e.tagName==='BUTTON'&&(box.width<43.99||box.height<43.99))flags.push(id+' below 44px');
        if(ratio<4.5)flags.push(id+' low contrast');
        const strip=e.closest('#oldTellings,#pupils,#wallet'),pane=e.closest('#contents,#preferences,#book,#resultBody,#summaryBody,#shopBody');
        if(!strip && (box.left<-.5||box.right>innerWidth+.5) || !pane && (box.top<-.5||box.bottom>innerHeight+.5))flags.push(id+' outside viewport');
        return {id,text,box,colour,background,ratio,disabled:!!e.disabled,button:e.tagName==='BUTTON'};
      });
      return {buttons,flags};
    });
    await page.screenshot({path:join(out,name+'.png')});
    data.sizes={};
    if(sweep && await visible('#landing:visible,#rooms:visible,#sheet[open],#returnChart[open],#card:visible,#line:visible,#stage[data-scene=play],#stage[data-scene=replay]')){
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
  await tap('#begin');
  await page.waitForSelector('#scene[open]');
  await capture('moon-intro');
  await dismiss();
  // Optional local copy of v0.25, served under the same origin. Generate
  // its own fresh checkpoint so its save validator sees the right version.
  if(process.env.FOX_BEFORE_URL){
    if(!process.env.FOX_BEFORE_DIR)throw Error('Specify FOX_BEFORE_DIR for the matching baseline fixtures');
    const before=new URL(process.env.FOX_BEFORE_URL,url);
    if(before.origin!==url.origin)throw Error('Serve baseline alongside this version');
    const fresh=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',
      "import {freshHouse} from './fixtures.mjs';console.log(JSON.stringify(Object.fromEntries((await freshHouse()).store)))"],
      {cwd:process.env.FOX_BEFORE_DIR,encoding:'utf8'}));
    await page.goto(before.href);await open(fresh);
    for(const [width,height] of [[320,568],[414,725]]){
      await page.setViewportSize({width,height});
      await page.waitForSelector('#places:visible');
      await page.screenshot({path:join(out,'before-theatre-'+width+'.png')});
    }
    await page.goto(url.href);
  }
  for(const [i,save] of checkpoints.cards.entries()){
    await open(save);await page.waitForSelector('#card:visible');
    await capture('telling-'+(i+1));
  }
  await open(checkpoints.meters);await page.waitForSelector('#scores:visible');await capture('meters');
  await open({...checkpoints.result,'fox:set:buying':'previewFirst'});await capture('result');
  if(await visible('#propOrders'))throw Error('Purchase controls on result');
  const storage=save=>({[key]:JSON.stringify({...save,at:Date.now()})});
  const loaded=checkpoints.review['bird-tour-ready'].save;
  await open(storage(loaded));
  await page.waitForSelector('#climb:visible');
  for(const [width,height] of [[320,568],[414,725]]){
    await page.setViewportSize({width,height});
    await open(storage(checkpoints.review['night-unlocked'].save));
    await tap('#marks [data-stop=moon]');
    await page.mouse.move(width*.79,height*.5);await page.mouse.down();
    await page.mouse.move(width*.36,height*.5,{steps:8});
    const flags=await page.evaluate(async()=>{
      const errors=(await import('./layout.js')).sheetFaults();
      if(document.querySelector('main').dataset.moving!=='slide')errors.push('missing swipe');
      if(document.querySelectorAll('#marks button').length!==12)errors.push('missing marks');
      return errors;
    });
    const name='mid-swipe-'+width;
    await page.screenshot({path:join(out,name+'.png')});
    report.push({name,buttons:[],flags});
    await page.mouse.move(width*.15,height*.5);await page.mouse.up();
    await page.waitForSelector('#marks [data-stop=bird][aria-current=step]');
  }
  await open(storage(loaded));
  const writes=await page.evaluate(async()=>{
    const el=document.querySelector('#flowRate'), changes=[];
    if(!el || !el.closest('#wallet button:first-child'))throw Error('orphan rate');
    const observer=new MutationObserver(()=>changes.push(performance.now()));
    observer.observe(el,{childList:true,characterData:true,subtree:true});
    for(let start=performance.now();performance.now()-start<3300;){
      await new Promise(requestAnimationFrame);
      if(document.querySelector('#flowRate')!==el || !el.getClientRects().length)throw Error('flashing rate');
    }
    observer.disconnect();return changes;
  });
  if(writes.some((t,i)=>i && t-writes[i-1]<980))throw Error('Rapid rate updates '+writes);
  await press('#climb[data-to="tour"]');
  if(!await visible('#marks [data-stop=tour][aria-current=step]') || !await visible('#venues'))throw Error('Tour notice failed');
  await capture('tour-comparison');
  await tap('#square');
  await capture('tour-square');
  await tap('#close');
  await press('#marks [data-stop=tour]');
  if(!await visible('#square[aria-pressed=true]'))throw Error('Venue selection lost');
  await open(storage(loaded));
  await press('#troupe');await press('#trick');
  await page.waitForSelector('#stage[data-scene="play"]');
  await capture('trick-from-parts');
  await open(storage(loaded));
  await press('#spools');await press('#readTale');
  await capture('book-after');
  // Reconstruct the former album content with the same unlocked cards.
  await page.evaluate(async run=>{
    const {album}=await import('./paper.js'),{remembered}=await import('./unlock.js');
    album(document.querySelector('#bookPages'),remembered(run),run.library[run.company.jobs[0].take.id]?.path);
    document.querySelector('#bookPurpose').hidden=document.querySelector('#readNext').hidden=true;
  },loaded.run);
  await page.screenshot({path:join(out,'book-before-reconstructed.png')});
  await open(storage(loaded));await press('#spools');await press('#readTale');
  if(await visible('#bookPages article button')){
    await tap('#bookPages article button');
    await page.waitForSelector('#scene[open]');
    await capture('replay');
    await dismiss();
    if(!await visible('#bookPages'))throw Error('Replay lost the book');
  }
  for(let i=0;i<26 && !await visible('#bookPages article[data-last=yes]');i++)await press('#readNext');
  if(!await visible('#bookPages article[data-last=yes]'))throw Error('Story never ends');
  await capture('book-finished');await press('#readNext');
  for(const item of ['wicks','cloth','seats']){
    const funded=structuredClone(loaded);funded.run.company.echoes+=100000;
    await open({...storage(funded),'fox:set:buying':'previewFirst'});
    const tile=page.locator('#'+item);
    const old=await tile.innerText();
    await capture(item+'-before');await press('#'+item);
    // Avoid spending the five seconds of Undo on six viewport changes.
    await capture(item+'-after',false);
    if(await visible('#rooms') || old===await tile.innerText())throw Error(item+' one tap');
    await press('#undoBuy');await capture(item+'-undo');
    if(await tile.innerText()!==old)throw Error(item+' undo');
  }
  for(const [label,data] of [['fresh',checkpoints.fresh],['saved',file?supplied:checkpoints.data],['repeat',checkpoints.data],['blocked',checkpoints.blocked]]){
    const input=data.run?storage(data):data;
    await open(['repeat','blocked'].includes(label)?{...input,'fox:set:layout':'classic'}:input);
    if(await visible('#stage[data-scene=play]')){
      await tap('#pauseTake');await press('#leave');
    }
    if(!await page.waitForSelector('#places',{state:'visible',timeout:3000}).then(()=>true,()=>false))await press('#exitScene:visible,#homeNow:visible,#go:visible,#skip:visible').catch(async e=>{console.log('STUCK',await page.locator('button:visible').evaluateAll(es=>es.map(b=>b.id+':'+b.innerText.slice(0,30))),(await page.locator('body').innerText()).replace(/\s+/g,' ').slice(0,200));await page.screenshot({path:join(out,'stuck.png')});throw e;});
    await page.waitForSelector('#places:visible');
    await capture(label+'-theatre');
    if(label==='fresh' || label==='repeat'){
      const coin=label==='fresh'?0:1;
      await tap('#wallet button:nth-child('+(coin+1)+')');
      await page.waitForSelector('#discovery:visible',{timeout:3000});
      await capture(label+'-hint');
    }
    if(await page.locator('#places button:visible').count()>4)report.at(-1).flags.push('More than four places');
    const ids=await page.locator('#places button:visible,#props button:visible,#settings:visible').evaluateAll(es=>es.map(e=>e.id));
    for(const id of ids){
      if(label==='blocked' && id!=='curtain')continue;
      const prefix=label+'-'+id;
      await press('#'+id);await capture(prefix);
      if(id==='settings'){
        await press('#advanced');await capture(prefix+'-advanced');
        if(await visible('#audience')){
          await press('#audience');await capture(prefix+'-audience');await press('#back');
        }
        await press('#history');await capture(prefix+'-book');await press('#back');await press('#back');continue;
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
      const close='#dismiss:visible,#close:visible,#cancel:visible';
      if(await visible(close))await press(close);
    }
  }
  for(const label of ['tied','single']){
    await open(storage(checkpoints[label]));
    await press('#spools');
    await capture(label+'-tellings');
  }
  const parts=['moon','bird','bite','lamp','call','street','answer','towns','night'];
  for(const [width,height] of [[320,568],[414,725]]){
    await page.setViewportSize({width,height});
    const visited=new Set();
    for(const {save,part} of Object.values(checkpoints.review)){
      if(visited.has(part))continue;
      await page.setViewportSize({width,height});
      await open(storage(save));
      if(await visible('#tryPart') && save.run.company.completed<part)await press('#tryPart');
      else {
        await press('#troupe');await press('#'+parts[part-1]);
        if(!await visible('#stage[data-scene=play]'))await press(await visible('#playNext')?'#playNext':'#tryPart');
      }
      await page.waitForSelector('#stage[data-scene=play][data-job="'+parts[part-1]+'"]');
      await capture('thumb-'+width+'-'+parts[part-1]);
      visited.add(part);
    }
    if(visited.size!==9)throw Error('Missing thumb zone checks '+[...visited]);
  }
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
    if(ticket){
      await press(ticket==='encore'?'#encore':'#marks [data-stop="'+ticket+'"]');
      await capture(name+'-ticket');
      // tap, not press: press would dismiss the summary this step captures.
      await tap('#reset');
      await page.waitForSelector('#returnChart[open]');
      await capture(name+'-receipt');
      await open(storage(save));
    }
    if(await visible('#tryPart') && save.run.company.completed<part)await press('#tryPart');
    else if(+await page.locator('#playNext').getAttribute('data-part')===part-1)await press('#playNext');
    else {
      await press('#troupe');await press('#'+parts[part-1]);if(!await visible('#stage[data-scene=play]'))await press(await visible('#playNext')?'#playNext':'#tryPart');
    }
    await page.waitForSelector('#stage[data-scene="play"][data-job="'+parts[part-1]+'"]');
    await capture(name+'-scene');
    if(['after-bow','lamp-unlocked'].includes(name)){
      await page.waitForSelector('#skip:visible',{timeout:8000});
      await capture(name+'-skip');
      await press('#skip');
      await page.waitForSelector('#stage[data-scene=play][data-mode=take]');
      await capture(name+'-practice');
    }
  }
  for(const device of ['touch','mouse']){
    await open(storage(checkpoints.review['towns-unlocked'].save));
    await press('#tryPart');
    for(const side of [1,0]){
      await page.waitForSelector('#stage[data-job=towns][data-tap="'+side+'"]',{timeout:12000});
      const film=page.locator('#stage canvas');
      const r=await film.boundingBox(),x=r.x+r.width*(.25+.5*side),y=r.y+r.height*.78;
      if(!await film.evaluate((e,[x,y])=>e.parentElement.contains(document.elementFromPoint(x,y)),[x,y]))
        throw Error('Covered town '+side);
      await page.screenshot({path:join(out,device+'-town-'+side+'.png')});
      if(device==='touch')await page.touchscreen.tap(x,y);
      else await page.mouse.click(x,y);
    }
    await page.waitForSelector('#card:visible',{timeout:4000});
    await dismiss();
    if(!/^Practice/.test(await page.locator('#go').innerText()))throw Error('Towns lesson did not pass by '+device);
    await capture('towns-'+device+'-passed');
    await press('#homeNow');
    await page.waitForSelector('#playNext:visible');
  }
  await open(storage(checkpoints.replay));
  await page.waitForSelector('#replaySpeed:visible');
  await page.waitForSelector('#payoff:visible');
  await capture('copy-controls');
  const moonAction=async (save,action)=>{
    await open(storage(save));await press('#troupe');await press('#moon');
    await press(action);await page.waitForSelector('#stage[data-job=moon][data-scene=play]');
  };
  await moonAction(checkpoints.bank,'#playNext');
  await page.waitForSelector('#playStatus:visible');
  await capture('streak-and-stop');
  await moonAction(loaded,'#moonTale');
  await page.waitForSelector('#stage[data-hold=ready]');
  const board=await page.locator('#stage').boundingBox();
  await page.mouse.move(board.x+board.width/2,board.y+board.height*.8);
  await page.mouse.down();await page.waitForTimeout(2500);await page.mouse.up();
  await page.waitForSelector('#card:visible,#unfold:visible,#spot:visible',{timeout:7000});
  await dismiss();await capture('missed-knock');
  await press('#go');await press('#nell');await page.waitForSelector('#practise:visible');
  await press('#practise');
  const bar=await page.locator('#loopTitle').boundingBox();
  await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();
  await page.waitForFunction(()=>parseFloat(document.querySelector('#loop').style.getPropertyValue('--played'))>15,null,{timeout:5000});
  if(!await page.locator('#loopTitle').evaluate(e=>getComputedStyle(e).backgroundImage.includes('linear-gradient')))
    throw Error('Hold has no visible fill');
  await page.screenshot({path:join(out,'practice-fill.png')});
  await page.mouse.up();await press('#stopLoop');
  // Reflow the controls recorded by the Node page walk. Preserve the real
  // stylesheet, ancestors and wallet. Restore live DOM before the next frame.
  for(const [width,height] of [[320,568],[390,844],[1222,883],[1280,720],[414,725]]){
    await page.setViewportSize({width,height});
    const rows=await page.evaluate(async matrix=>{
      const {sheetFaults}=await import('./layout.js');
      const original=document.querySelector('#theatre');
      const results=[];
      const fill=(el,n)=>{
        if(n.id)el.id=n.id;
        if(el.tagName==='DETAILS')el.open=false;
        el.hidden=!!n.hidden;
        if('disabled' in el)el.disabled=!!n.disabled;
        el.className=n.className;
        for(const [k,v] of Object.entries(n.attributes||{}))el.setAttribute(k,v);
        for(const k of Object.keys(el.dataset))delete el.dataset[k];
        Object.assign(el.dataset,n.dataset);
        for(const [k,v] of Object.entries(n.style))el.style.setProperty(k,v);
        if(n.textContent || n.children.length || !el.children.length)el.textContent=n.textContent;
        for(const child of n.children){
          const c=document.createElement(child.tag);fill(c,child);el.appendChild(c);
        }
      };
      for(const [name,model] of Object.entries(matrix)){
        const copy=original.cloneNode(true);
        original.replaceWith(copy);
        try{
          for(const el of copy.children)if(!(el.id in model))el.hidden=true;
          for(const [id,n] of Object.entries(model)){
            const el=document.getElementById(id);
            if(id==='stage'){Object.assign(el.dataset,n.dataset);continue;}
            if(id==='theatre'){Object.assign(copy.dataset,n.dataset);continue;}
            if(id==='progress'){el.hidden=n.hidden;continue;}
            if(id==='wallet'||id==='scores'||id==='payout'||id==='missedKnocks'||id==='echoLights')el.replaceChildren();
            fill(el,n);
          }
          results.push({name,flags:sheetFaults()});
        }finally{copy.replaceWith(original);}
      }
      return results;
    },checkpoints.matrix);
    for(const row of rows){
      const name=width+'x'+height+'-'+row.name;
      report.push({name,buttons:[],flags:row.flags});
      if(row.flags.length)console.log(name,...row.flags);
    }
  }
  const flags=[];
  if(applause.length)flags.push('Unexpected sound request');
  report.push({name:'applause',buttons:[],flags,applause});
  console.log('applause',applause,...flags);
}finally{
  writeFileSync(join(out,'buttons.json'),JSON.stringify(report,null,2));
  await browser.close();
}
if(report.some(entry=>entry.flags.length))process.exitCode=1;
