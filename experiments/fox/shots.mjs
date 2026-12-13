// PLAYWRIGHT=/path/to/package.json node shots.mjs URL OUT_DIR [SAVE.json]
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const perf=process.argv.includes('--perf');
let [base,out,file]=process.argv.slice(2).filter(arg=>arg!=='--perf');
if(!out||!process.env.PLAYWRIGHT)throw Error('Pass URL and output directory, optionally a save. Set PLAYWRIGHT to the module or package path.');
if(statSync(out,{throwIfNoEntry:false})?.isFile())[out,file]=[file,out];
const path=resolve(process.env.PLAYWRIGHT);
const req=createRequire(statSync(path).isDirectory()?join(path,'package.json'):path);
const {chromium,firefox}=req(/\.m?js$/.test(path)?path:'playwright');
mkdirSync(out,{recursive:true});
const key='fox:run:v1',save=file?JSON.parse(readFileSync(file,'utf8')):{};
const supplied=save[key]?Object.fromEntries(Object.entries(save).filter(([k])=>k.startsWith('fox:'))
  .map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)])):{[key]:typeof save==='string'?save:JSON.stringify(save)};
// Fixture generation uses the Node page harness. Keep its globals out of Playwright.
const saves=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  import {reviewSaves,oldSave,freshHouse} from './fixtures.mjs';
  const rows=await reviewSaves();
  rows['first-helper']={save:(await freshHouse()).state()};
  rows['legacy']={save:oldSave()};
  console.log(JSON.stringify(rows));
`],{cwd:fileURLToPath(new URL('.',import.meta.url)),encoding:'utf8',maxBuffer:32e6}));
if(file)saves.supplied={storage:supplied};
const browser=!perf && process.env.FOX_BROWSER==='firefox'?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),report=[];
const url=new URL(base);
if(!url.pathname.endsWith('/')&&!url.pathname.endsWith('.html'))url.pathname+='/';
if(url.pathname==='/')url.pathname='/fox/';
url.searchParams.set('labRunSource','agent');
if(perf){url.searchParams.set('perf','1');url.searchParams.set('look','c');}
try{
  const page=await browser.newPage({viewport:{width:414,height:725},hasTouch:true,deviceScaleFactor:perf?2.5:1});
  if(!perf)await page.addInitScript(()=>{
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
  const visible=sel=>page.locator(sel).evaluateAll(els=>els.some(el=>
    el.getClientRects().length && getComputedStyle(el).visibility!=='hidden'));
  const tap=sel=>page.locator(sel).first().tap({timeout:4000});
  async function dismiss(){
    for(let i=0;i<32;i++){
      if(await visible('#scene[open]')){
        const b=page.locator('#sceneSkip');
        await b.waitFor({state:'visible',timeout:12000});
        if(!await b.evaluate(el=>{
          const {left,top,width,height}=el.getBoundingClientRect();
          return !el.disabled && document.elementFromPoint(left+width/2,top+height/2)===el;
        }))throw Error('Skip scene is covered');
        await b.tap();
        continue;
      }
      const sel='#closeChart:visible,#unfold:visible,#spot:visible,#skipSpot:visible';
      if(!await visible(sel))return;
      await tap(sel);
    }
    throw Error('Unanswered card');
  }
  const press=async sel=>{await tap(sel);await dismiss();};
  await page.addInitScript(()=>{
    const data=JSON.parse(sessionStorage.getItem('fox-shot')||'{}');
    localStorage.clear();
    localStorage.setItem('hf-lab-recording-off','1');
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);
  });
  async function open(storage){
    await page.evaluate(data=>sessionStorage.setItem('fox-shot',JSON.stringify(data)),storage);
    await page.reload();
    await page.waitForSelector('#stage[data-scene]',{state:'attached'});
    // A queued unlock may start one frame after the previous card closes.
    for(let i=0;i<20;i++){
      await page.waitForTimeout(80);
      if(!await visible('#scene[open],#returnChart[open],#paper'))return;
      await dismiss();
    }
    throw Error('Unlocks did not settle');
  }
  let geometry;
  async function capture(name,checkFrame=false){
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(205);
    const data=await page.evaluate(()=>{
      const $=s=>document.querySelector(s), flags=[];
      const scope=$('dialog[open]#scene')||$('dialog[open]')||$('#theatre');
      const seen=el=>el && !el.closest('style,script,noscript,template,head,[hidden]') &&
        el.getClientRects().length && getComputedStyle(el).visibility==='visible' &&
        (!el.checkVisibility || el.checkVisibility({visibilityProperty:true}));
      const box=el=>{
        const r=el.getBoundingClientRect();
        return [r.x,r.y,r.width,r.height];
      };
      const name=el=>el.id||el.dataset.action||(el.innerText||el.localName).trim().slice(0,35);
      const buttons=[...scope.querySelectorAll('button')].filter(seen);
      const play=scope.id==='theatre' && $('#stage').dataset.scene==='play';
      const gold=buttons.filter(el=>el.matches('.primary'));
      const painted=buttons.filter(el=>{
        const style=getComputedStyle(el);
        return style.backgroundColor==='rgb(255, 208, 120)'||style.backgroundImage.includes('rgb(251, 217, 138)');
      });
      if(!play && (gold.length!==1||painted.length!==1||gold[0]!==painted[0]))
        flags.push('gold '+gold.map(name)+' rendered '+painted.map(name));
      for(const b of buttons){
        const [x,y,w,h]=box(b);
        if(w<43.99||h<43.99)flags.push('target '+name(b)+' '+w+' × '+h);
        if(x<-.5 || x+w>innerWidth+.5)flags.push('outside '+name(b));
        if(b.scrollWidth>b.clientWidth+1 || b.scrollHeight>b.clientHeight+1)flags.push('clipped control '+name(b));
        const clip=b.closest('#middle,#contents,#rigs,#preferences,#book,#resultBody')?.getBoundingClientRect();
        if(gold.includes(b) && y>=(clip?.top??0) && y+h<=(clip?.bottom??innerHeight) && !b.contains(document.elementFromPoint(x+w/2,y+h/2)))
          flags.push('covered '+name(b));
      }
      const walker=document.createTreeWalker(scope,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
        acceptNode:n=>n.nodeType===Node.TEXT_NODE?NodeFilter.FILTER_ACCEPT:
          n.matches('style,script,template,noscript,[hidden],.spoken,#caption')?
            NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP
      });
      for(let t=walker.nextNode();t;t=walker.nextNode()){
        const el=t.parentElement;
        if(!seen(el)||el.closest('style,script,template,#caption,.spoken,[aria-hidden=true] canvas'))continue;
        if(/undefined|NaN|\[object Object\]/.test(t.data))flags.push('missing label '+name(el));
        const range=new Range();
        for(const m of t.data.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu)){
          range.setStart(t,m.index);range.setEnd(t,m.index+m[0].length);
          const rects=[...range.getClientRects()].filter(r=>r.width>.1);
          if(rects.some(r=>Math.abs(r.top-rects[0].top)>2))flags.push('split word '+m[0]);
          for(const r of rects){
            if(r.left<-.7 || r.right>innerWidth+.7)flags.push('outside text '+m[0]);
            // Vertical scrolling is allowed only inside a panel. Horizontal clipping is never allowed.
            let scroll=false;
            for(let a=el;a;a=a.parentElement){
              const cs=getComputedStyle(a), b=a.getBoundingClientRect();
              if(['scroll','auto'].includes(cs.overflowY))scroll=true;
              if(cs.overflowX!=='visible' && (r.left<b.left-1||r.right>b.right+1))flags.push('cut edge '+name(a)+' '+m[0]);
              if(!scroll && ['hidden','clip'].includes(cs.overflowY) && (r.top<b.top-1||r.bottom>b.bottom+1))flags.push('cut line '+name(a)+' '+m[0]);
            }
          }
        }
      }
      if(play && foxThumbText.size)flags.push('thumb covers '+[...foxThumbText]);
      const slots=[...document.querySelectorAll('#wallet [data-slot]')].map(box);
      const bottom=[...document.querySelectorAll('#bottom button')].map(box);
      if(scope.id==='theatre' && $('#stage').dataset.scene==='house'){
        const last=[...$('#wallet').children].findLastIndex(el=>!el.dataset.blank);
        if(new Set(slots.filter(r=>r[2]).map(r=>r[1])).size!==Math.ceil((last+2)/(innerWidth<380?2:3)))flags.push('header row count');
        if(seen($('#landing')) && !seen($('#rigs'))){
          const film=$('#film'),helper=$('#liveHelper'), min=innerHeight<640?190:280;
          if(box(film)[3]<min || box($('#film canvas')??film)[3]<min)flags.push('short picture '+box(film)[3]);
          if(seen(helper) && (box(helper)[1]<box(film)[1]+box(film)[3] || helper.scrollWidth>helper.clientWidth+1))flags.push('helper line');
          // Short viewports scroll inside the theatre. Check actual hit
          // targets after scrolling each control fully into view, then restore.
          const middle=$('#middle'), travel=$('#travel').getBoundingClientRect();
          const panel=middle.getBoundingClientRect(), top=middle.scrollTop;
          if(panel.bottom>travel.top+.5)flags.push('panel under navigation');
          for(const el of [...middle.querySelectorAll('#seats,#openingRow,#open,#playNext,#moonTale,#climb')].filter(seen)){
            el.scrollIntoView({block:'center',behavior:'instant'});
            const r=el.getBoundingClientRect();
            if(r.top<panel.top-.5 || r.bottom>panel.bottom+.5)flags.push('unreachable '+name(el));
            if(el.matches('button:enabled') && !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
              flags.push('covered after scroll '+name(el));
          }
          middle.scrollTop=top;
          if(innerHeight<640 && seen($('#stock'))){
            let end=film.getBoundingClientRect().bottom;
            for(const el of [helper,$('#props'),$('#climb'),$('#actions')].filter(seen)){
              const r=el.getBoundingClientRect();
              if(r.top<end-.5 || r.bottom>panel.top+middle.scrollHeight-middle.scrollTop+1)
                flags.push('Stage order or overlap '+name(el));
              end=r.bottom;
            }
          }
          if(innerHeight<640 && new Set([...document.querySelectorAll('#props button')].filter(seen).map(el=>box(el)[1])).size>1)flags.push('prop rows');
        }
        const notices=[...document.querySelectorAll('#sale,#earlyReturn,#bravo,#undoBuy,#discovery,#alert,#banner,#flourish')].filter(seen);
        if(notices.length>1)flags.push('stacked notices');
        for(const el of notices){
          const r=el.getBoundingClientRect();
          if(r.bottom>$('#house').getBoundingClientRect().top || r.top<$('#wallet').getBoundingClientRect().bottom)flags.push('notice overlap '+name(el));
        }
        if($('#bottom .primary,#bottom [aria-current]'))flags.push('selected footer');
        if(seen($('#landing')) && !$('#film canvas'))flags.push('no film');
      }
      return {slots,bottom,buttons:buttons.map(name),flags:[...new Set(flags)]};
    });
    if(checkFrame){
      const actual=JSON.stringify([data.slots,data.bottom]);
      geometry??=actual;
      if(actual!==geometry)data.flags.push('header or footer moved');
    }
    report.push({name,...data});
    await page.screenshot({path:join(out,name+'.png')});
    console.log(data.flags.length?'FAIL':'PASS',name,...data.flags);
  }
  await page.goto(url.href);
  if(!await page.locator('#theatre').count()&&url.pathname==='/fox/'){
    url.pathname='/experiments/fox/';await page.goto(url.href);
  }
  await page.waitForSelector('#begin:visible');
  if(perf){
    console.log('Desktop headless Chromium, 414×725 DPR 2.5. Comparison only. No phone measurements.');
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const load=await page.evaluate(()=>{
      const cut=performance.getEntriesByName('fox:first-frame')[0]?.startTime??performance.now();
      const files=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
        .filter(e=>e.startTime<=cut && /^https?:/.test(e.name));
      const sum=k=>files.reduce((v,e)=>v+e[k],0);
      return {requests:files.length,transfer:sum('transferSize'),encoded:sum('encodedBodySize'),
        decoded:sum('decodedBodySize'),ms:cut,largest:files.sort((a,b)=>b.transferSize-a.transferSize)
          .slice(0,15).map(e=>[new URL(e.name).pathname,e.transferSize])};
    });
    console.log('First frame, Resource Timing',load);
    await open({[key]:JSON.stringify({...saves['night-unlocked'].save,at:Date.now()})});
    const screen=()=>page.locator('#house').getAttribute('data-page');
    async function go(id){
      for(let i=0;i<4 && await screen()!==id;i++)await press('#following');
      if(await screen()!==id)throw Error('Cannot reach '+id);
    }
    await go('stage');
    await page.waitForFunction(()=>document.querySelector('#film canvas')?.dataset.look==='c' ||
      !document.querySelector('#fallback').hidden,null,{timeout:10000}).catch(()=>{});
    async function sample(name,duration,play){
      const info=await page.evaluate(()=>{
        window.foxPerf?.reset();
        // Also run on the previous release, which lacks phase timers.
        if(!window.foxPerf){
          const data=window.foxIntervals=[];
          let last;
          requestAnimationFrame(function frame(t){
            if(data!==window.foxIntervals)return;
            if(last!=null)data.push(t-last);
            last=t;requestAnimationFrame(frame);
          });
        }
        const canvas=document.querySelector('#film canvas');
        return {look:canvas?.dataset.look,tier:canvas?.dataset.tier};
      });
      const start=performance.now();
      if(play)await play();
      await page.waitForTimeout(Math.max(0,duration-(performance.now()-start)));
      const rows=await page.evaluate(name=>{
        if(window.foxPerf)return window.foxPerf.report();
        const times=window.foxIntervals.sort((a,b)=>a-b);
        window.foxIntervals=null;
        const q=x=>times[Math.ceil(times.length*x)-1];
        return [{screen:name,ms:'interval',n:times.length,p50:q(.5),p95:q(.95),worst:q(1)}];
      },name);
      if(!rows.some(r=>r.screen===name && r.ms==='interval' && r.n))throw Error('No frames for '+name);
      console.log(name,info);console.table(rows);report.push({name,info,rows,load,flags:[]});
    }
    await sample('stage',20000,async()=>{
      for(const prop of ['wicks','cloth','seats']){
        await page.waitForTimeout(3800);
        if(await visible('#'+prop+':enabled'))await tap('#'+prop);
        await dismiss();
      }
    });
    for(const id of ['parts','school','manager','stage']){await go(id);await sample(id,5000);}
    for(const id of ['curtain','stars','library','settings']){
      await tap('#'+id);await sample(id,5000);await tap(id==='settings'?'#back':'#close');
    }
    if(report.some(r=>r.flags.length))throw Error('Page errors during measurement');
  }else{
  for(const [width,height] of [[320,568],[414,725]]){
    await page.setViewportSize({width,height});
    await capture(width+'-title');
  }
  await tap('#begin');
  await page.waitForSelector('#coach:not([hidden])');
  await capture('opening-lesson');
  await page.waitForSelector('#stage[data-scene=play]');
  for(const [width,height] of [[414,725],[320,568],[390,844],[1222,883],[1280,720]]){
    await page.setViewportSize({width,height});
    const rows=width===414||width===320?Object.entries(saves):[['night-unlocked',saves['night-unlocked']]];
    const visited=new Set(),rungs=new Set();
    for(const [keyName,{save,storage}] of rows){
      const prefix=width+'-'+keyName+'-';
      await open(storage??{[key]:JSON.stringify({...save,at:Date.now()})});
      if(!await visible('#house')){
        if(keyName!=='supplied')throw Error(prefix+'did not restore');
        await capture(prefix+'resume');continue;
      }
      const screen=()=>page.locator('#house').getAttribute('data-page');
      async function go(id){
        for(let i=0;i<4 && await screen()!==id;i++)
          await press(await visible('#following')?'#following':'#previous');
        if(await screen()!==id)throw Error('Cannot reach '+id);
      }
      await go('stage');
      const marks=await page.locator('#marks button:visible').allTextContents();
      const names=['stage','parts','school','manager'].slice(0,marks.filter(Boolean).length);
      if(names.length===4){
        for(const i of [1,2,3,0]){
          await press('#marks button:nth-child('+(i+1)+')');
          if(await screen()!==names[i])throw Error(prefix+'mark '+names[i]);
        }
        await press('#following');
        if(await screen()!=='parts')throw Error(prefix+'next arrow');
        await press('#previous');
        if(await screen()!=='stage')throw Error(prefix+'back arrow');
      }
      geometry=null;
      for(const name of names){
        await go(name);visited.add(name);
        await capture(prefix+name,true);
        if(name==='parts'){
          await tap('#partTitle');await capture(prefix+'picker',true);await tap('#partTitle');
        }
      }
      await go('stage');
      if(await visible('#curtain')){
        await tap('#curtain');
        for(const rung of ['encore','tour','school']){
          if(await visible('#'+rung))await tap('#'+rung);
          if(await page.locator('#reset').getAttribute('data-target')!==rung)continue;
          rungs.add(rung);
          await page.locator('#ticket').evaluate(el=>el.scrollIntoView({block:'nearest'}));
          await capture(prefix+(rung==='encore'?'bow':rung==='tour'?'tour':'class'));
        }
        await tap('#close');
      }
      for(const name of ['stars','library','settings']){
        if(!await visible('#'+name))continue;
        await tap('#'+name);
        await capture(prefix+name);
        await tap(name==='settings'?'#back':'#close');
      }
      await dismiss();
      await page.evaluate(()=>foxThumbText.clear());
      await press('#moonTale');
      await page.waitForSelector('#stage[data-scene=play]');
      await capture(prefix+'play');
      // Release a real hand early. Wait for the scored miss, never inject a card.
      await page.mouse.move(width*.51,height*.67);
      // A release in the first 90 ticks restarts practice. A later lift
      // uses the normal grace period and produces a scored result.
      await page.mouse.down();
      await page.waitForSelector('#stage[data-hold=hold]');
      await page.waitForTimeout(3000);
      await page.mouse.up();
      await page.waitForSelector('#card:visible,#paper:visible');
      await dismiss();await page.waitForSelector('#card:visible');
      await capture(prefix+'result');
    }
    if(!rungs.has('encore')||!rungs.has('tour'))throw Error('Incomplete Curtain at '+width);
    if(visited.size!==4)throw Error('Incomplete screen matrix at '+width);
  }
  }
} finally {
  await browser.close();
  writeFileSync(join(out,perf?'perf.json':'audit.json'),JSON.stringify(report,null,2));
}
if(!report.length||report.some(row=>row.flags.length))process.exitCode=1;
