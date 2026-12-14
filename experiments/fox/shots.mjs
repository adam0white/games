// PLAYWRIGHT=/path/to/package.json node shots.mjs URL OUT_DIR [SAVE.json]
import {createRequire} from 'node:module';
import {library} from './storage.js';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const perf=process.argv.includes('--perf'), pointers=process.argv.includes('--pointers');
let [base,out,file]=process.argv.slice(2).filter(arg=>arg!=='--perf' && arg!=='--pointers');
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
    // Read the first painted translation after a clear, as in harness.mjs.
    // Playwright still has to hit the real stage through every DOM layer.
    const clear=context.clearRect,translate=context.translate;
    context.clearRect=function(...args){
      if(this.canvas.id==='finger')globalThis.foxTip=null;
      return clear.apply(this,args);
    };
    context.translate=function(x,y){
      if(this.canvas.id==='finger' && !globalThis.foxTip){
        const c=this.canvas,r=c.getBoundingClientRect();
        globalThis.foxTip={x:r.left+x*r.width/c.width,y:r.top+y*r.height/c.height};
      }
      return translate.call(this,x,y);
    };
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
    const seed=sessionStorage.getItem('fox-shot');
    if(!seed)return;
    sessionStorage.removeItem('fox-shot');
    const data=JSON.parse(seed);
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
      for(const grid of scope.querySelectorAll('[data-grid]')){
        if(!seen(grid))continue;
        const cols=new Map();
        for(const [i,cell] of [...grid.children].filter(el=>!el.hidden).entries()){
          if(!seen(cell))continue;
          const col=i%3, r=cell.getBoundingClientRect();
          const centre=grid.dataset.grid==='centre';
          const x=centre?r.x+r.width/2:r.x;
          if(Math.abs(x-(cols.get(col)??x))>1)flags.push(grid.id+' column '+col);
          cols.set(col,x);
          if(!centre)for(const [j,line] of [...cell.children].entries()){
            const edge=line.getBoundingClientRect().left,key=col+'-'+j;
            if(Math.abs(edge-(cols.get(key)??edge))>1)flags.push(grid.id+' misaligned '+key);
            cols.set(key,edge);
          }
          if(centre)for(const line of cell.children){
            const range=document.createRange();range.selectNodeContents(line);
            for(const ink of range.getClientRects())if(ink.width && Math.abs(ink.x+ink.width/2-x)>1)
              flags.push(grid.id+' off-centre '+line.textContent);
          }
        }
      }
      const buttons=[...scope.querySelectorAll('button')].filter(seen);
      const play=scope.id==='theatre' && $('#stage').dataset.scene==='play';
      const gold=buttons.filter(el=>el.matches('.primary'));
      const painted=buttons.filter(el=>{
        const style=getComputedStyle(el);
        return style.backgroundColor==='rgb(255, 208, 120)'||style.backgroundImage.includes('rgb(251, 217, 138)');
      });
      const ghost=gold.length===1&&gold[0].closest('.sheetHead');
      if(!play && (gold.length!==1|| (ghost?painted.length!==0:painted.length!==1||gold[0]!==painted[0])))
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
        if(t.data.trim() && ![12,14,17,24].includes(parseFloat(getComputedStyle(el).fontSize)))
          flags.push('type scale '+name(el));
        const range=new Range();
        for(const m of t.data.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu)){
          range.setStart(t,m.index);range.setEnd(t,m.index+m[0].length);
          const rects=[...range.getClientRects()].filter(r=>r.width>.1);
          if(rects.some(r=>Math.abs(r.top-rects[0].top)>2))flags.push('split word '+m[0]);
          for(const r of rects){
            const tabs=el.closest('#marks');
            if(r.left<-.7 || r.right>innerWidth+.7)flags.push('outside text '+m[0]);
            // Vertical scrolling is allowed only inside a panel. Horizontal clipping is never allowed.
            let scroll=false;
            for(let a=el;a;a=a.parentElement){
              const cs=getComputedStyle(a), b=a.getBoundingClientRect();
              if(['scroll','auto'].includes(cs.overflowY))scroll=true;
              if(cs.overflowX!=='visible' && (r.left<b.left-1||r.right>b.right+1))flags.push('cut edge '+name(a)+' '+m[0]);
              if(!scroll && ['hidden','clip'].includes(cs.overflowY) && (r.top<b.top-1||r.bottom>b.bottom+1))flags.push('cut line '+name(a)+' '+m[0]);
              // The absolutely positioned theatre does not size body.
              // Stop at the audited box, including its own clipping.
              if(a===scope || a===tabs)break;
            }
          }
        }
      }
      const notice=$('#notice .lab-notice-b');
      if(seen(notice) && notice.dataset.open!=='1'){
        const rows=new Set([...notice.querySelectorAll('button')].map(b=>box(b)[1]));
        if(rows.size!==1 || notice.scrollWidth>notice.clientWidth+1)flags.push('notice overflow');
      }
      if(play && seen($('#version')))flags.push('version during play');
      if(seen($('#arrival'))){
        const a=$('#arrival').getBoundingClientRect(),card=$('#card').getBoundingClientRect();
        if(a.height<120 || a.bottom>card.top+.5)flags.push('helper covered');
        for(const el of [$('#practiceLine'),$('#showLine')]){
          const r=el.getBoundingClientRect();
          if(!seen(el) || r.height>parseFloat(getComputedStyle(el).lineHeight)+1 ||
             r.bottom>$('#cardFoot').getBoundingClientRect().top)flags.push('lesson choice '+el.id);
        }
      }
      if(play && foxThumbText.size)flags.push('thumb covers '+[...foxThumbText]);
      if(innerWidth===414 && innerHeight===774){
        if(seen($('#choices'))){
          const rows=[...document.querySelectorAll('#choices [data-setting]')].filter(seen);
          const view=$('#preferences').getBoundingClientRect();
          if(rows.length!==5 || rows.some(row=>{
            const r=row.getBoundingClientRect();
            return r.top<view.top-.5 || r.bottom>view.bottom+.5;
          }))flags.push('five visible settings');
        }
        // Replace the numeric text only for a synchronous layout pass.
        // Restore it before the game can update or the image is captured.
        for(const row of scope.querySelectorAll('#wallet>span,#props button,[id^=rates],#wares .row,#pupils .row,#rules .row,#tricks .row')){
          if(!seen(row))continue;
          const edits=[],walk=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
          for(let t=walk.nextNode();t;t=walk.nextNode())if(/\d/.test(t.data))edits.push([t,t.data]);
          const height=box(row)[3];
          try{
            for(const [t,value] of edits)t.data=value.replace(/\d+(?:[.,]\d+)?[KMBTQ]?/g,'999K');
            if(Math.abs(height-box(row)[3])>.5)flags.push('number moved row '+name(row));
          }finally{for(const [t,value] of edits)t.data=value;}
        }
      }
      const slots=[...document.querySelectorAll('#wallet [data-slot]')].map(box);
      const bottom=[...document.querySelectorAll('#bottom button')].map(el=>{
        const b=box(el);
        if(b[2] && el.closest('#marks'))b[0]+=$('#marks').scrollLeft;
        return b;
      });
      if(scope.id==='theatre' && $('#stage').dataset.scene==='house'){
        for(const slot of $('#wallet').children)if(slot.dataset.blank && seen(slot))flags.push('locked counter');
        if($('#wallet').scrollWidth>$('#wallet').clientWidth+1)flags.push('wallet overflow');
        const rows=new Set(slots.filter(r=>r[2]).map(r=>r[1])).size;
        if(rows!==2||slots.filter(r=>r[2]).length!==6)flags.push('header row count');
        if(seen($('#landing')) && !seen($('#rigs'))){
          const film=$('#film'),helper=$('#liveHelper'), min=innerHeight<640?144:$('#house').dataset.page==='parts'?192:224;
          if(box(film)[3]<min || box($('#film canvas')??film)[3]<min)flags.push('short picture '+box(film)[3]);
          if(seen(helper) && (box(helper)[1]<box(film)[1] || box(helper)[1]+box(helper)[3]>box(film)[1]+box(film)[3] || helper.scrollWidth>helper.clientWidth+1))flags.push('helper line');
          // Short viewports scroll inside the theatre. Check actual hit
          // targets after scrolling each control fully into view, then restore.
          const middle=$('#middle'), travel=$('#travel').getBoundingClientRect();
          const panel=middle.getBoundingClientRect(), top=middle.scrollTop;
          if(panel.bottom>travel.top+.5)flags.push('panel under navigation');
          if(innerHeight===568 && innerWidth===320 && seen($('#actions'))){
            // Inspect first paint, before the reachability checks scroll.
            for(const id of ['moonTale','playNext']){
              const b=$('#'+id),r=b.getBoundingClientRect();
              if(!seen(b) || r.top<panel.top-.5 || r.bottom>panel.bottom+.5 ||
                r.bottom>travel.top || id==='playNext'&&(!b.dataset.detail || getComputedStyle(b,'::after').content==='none'))
                flags.push('play button or caption below fold '+id);
              if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-3)))flags.push('covered caption '+id);
            }
          }
          for(const el of [...middle.querySelectorAll('#seats,#openingRow,#open,#playNext,#moonTale,#climb')].filter(seen)){
            el.scrollIntoView({block:'center',behavior:'instant'});
            const r=el.getBoundingClientRect();
            if(r.top<panel.top-.5 || r.bottom>panel.bottom+.5)flags.push('unreachable '+name(el));
            if(el.matches('button:enabled') && !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
              flags.push('covered after scroll '+name(el));
          }
          middle.scrollTop=top;
          if(seen($('#stock'))){
            let end=film.getBoundingClientRect().bottom;
            for(const el of [$('#props'),$('#propEffect'),$('#climb'),$('#actions')].filter(seen)){
              const r=el.getBoundingClientRect();
              if(r.top<end-.5 || r.bottom>panel.top+middle.scrollHeight-middle.scrollTop+1)
                flags.push('Stage order or overlap '+name(el));
              end=r.bottom;
            }
            const effect=$('#propEffect');
            if(seen(effect) && (!effect.textContent||box(effect)[3]>parseFloat(getComputedStyle(effect).lineHeight)+1))
              flags.push('prop effect line');
            const props=[...document.querySelectorAll('#props button')].filter(seen);
            if(new Set(props.map(el=>box(el)[1])).size>1)flags.push('prop rows');
            for(const el of props){
              const price=el.querySelector('span'),ink=getComputedStyle(price);
              if(!/\d/.test(el.querySelector('b').textContent)||!price.dataset.short||
                price.textContent!==price.dataset.short||parseFloat(ink.fontSize)<12||box(el)[2]!== (innerWidth<352?60:72))flags.push('prop label '+name(el));
            }
          }
          if(seen($('#stock')) && Math.abs($('#buyAll').getBoundingClientRect().right-$('#stock').getBoundingClientRect().right)>.5)
            flags.push('Buy all unpinned');
        }
        const notices=[...document.querySelectorAll('#sale,#earlyReturn,#bravo,#undoBuy,#discovery,#alert,#banner,#flourish')].filter(seen);
        if(!notices.length && ['parts','school'].includes($('#house').dataset.page) &&
          box($('#house'))[1]-$('#wallet').getBoundingClientRect().bottom>11)flags.push('empty notice row');
        if(notices.length>1)flags.push('stacked notices');
        for(const el of notices){
          const r=el.getBoundingClientRect();
          if(r.bottom>$('#house').getBoundingClientRect().top+56 || r.top<$('#wallet').getBoundingClientRect().bottom)flags.push('notice overlap '+name(el));
        }
        if($('#bottom .primary') || seen($('#marks')) && $('#marks [aria-current=page]')?.dataset.action!=='page-'+$('#house').dataset.page)
          flags.push('wrong selected tab');
        const tabs=$('#marks'),stack=innerWidth<359 && seen($('[data-action="page-manager"]'));
        if(box($('#travel'))[3]!== (stack?88:52) || new Set(bottom.filter(r=>r[2]).map(r=>r[1])).size!==(stack?2:1))
          flags.push('footer rows');
        if(tabs.scrollWidth>tabs.clientWidth+1)flags.push('clipped tabs');
        for(const el of [...document.querySelectorAll('#bottom button')].filter(seen)){
          const r=el.getBoundingClientRect(),icon=getComputedStyle(el,'::before');
          if(!el.textContent.trim() || icon.content==='none' || !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            flags.push('missing or unreachable tab '+name(el));
        }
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
  if(pointers){
    await page.setViewportSize({width:414,height:774});
    const data=structuredClone(saves['night-unlocked'].save);
    data.run.roles[9]={...data.run.roles[9],n:0,best:{production:0,trick:0,take:0},library:{},trained:true};
    const inspect=async name=>{
      const count=await page.evaluate(()=>{
        const canvas=document.querySelector('#stage[data-scene=play][data-mode=production] canvas');
        const r=canvas.getBoundingClientRect();
        if(r.width<300 || r.height<240 || r.top<0 || r.bottom>innerHeight+.01)throw Error('Picture bounds '+JSON.stringify(r));
        let points=0;
        for(let y=Math.ceil(r.top);y<r.bottom;y++)for(let x=Math.ceil(r.left);x<r.right;x++){
          const el=document.elementFromPoint(x,y);
          if(el!==canvas)throw Error('Picture blocked at '+x+','+y+' by '+(el?.id||el?.nodeName));
          points++;
        }
        return points;
      });
      report.push({name,points:count,flags:[]});
      console.log('PASS',name,count,'CSS pixels');
    };
    for(const [i,id] of ['moon','bird','bite','lamp','call','street','answer','towns','night'].entries()){
      await open({[key]:JSON.stringify({...data,at:Date.now()})});
      const tab=i?'parts':'stage';
      if(await page.locator('#house').getAttribute('data-page')!==tab)
        await press('[data-action="page-'+tab+'"]');
      if(i){
        await tap('#partTitle');
        await press('[data-action="part-'+(i+1)+'"]');
      }
      await press('#playNext[data-job="'+(i+1)+'"]');
      await page.waitForFunction(id=>window.__foxCue?.part===id && __foxCue.mode==='show' && __foxCue.want!=='none',id,{timeout:6000});
      await inspect(id);
      if(id==='street'){
        const x=414*.367,y=774*.48;
        await page.mouse.move(x,y);await page.mouse.down();
        await page.mouse.move(x+24,y,{steps:6});await page.mouse.up();
        const run=await page.evaluate(()=>window.__foxCue);
        if(run.want!=='tap')throw Error('Missing Run');
        await page.touchscreen.tap(run.x,run.y);
        await page.waitForFunction(x=>__foxCue.want==='tap' && Math.abs(__foxCue.x-x)>10,run.x,{timeout:3000});
        await inspect('street after Run');
        // The pagehide checkpoint is independent of the pointer probe.
        await page.reload();
        const raw=await page.evaluate(key=>localStorage.getItem(key),key);
        const scene=library().load(JSON.parse(raw))?.scene;
        if(!scene?.placed || scene.lamps?.[1]<=400 || scene.moves?.length!==0)
          throw Error('Street missed the drag or moved before the opening press');
        console.log('PASS Street lamp moved at 48% height and Run is still waiting');
      }
    }
  }else if(perf){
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
      if(await screen()!==id)await press('[data-action="page-'+id+'"]');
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
    if(width===320){
      await open({});
      await capture('320-recording-off');
    }
  }
  await tap('#begin');
  await page.waitForSelector('#coach:not([hidden])');
  await capture('opening-lesson');
  await page.waitForSelector('#stage[data-scene=play]');
  // Resize the same running page as the browser bar appears and retracts.
  await page.setViewportSize({width:414,height:774});
  const full=structuredClone(saves['night-unlocked'].save);
  Object.assign(full.run.company.auto,{encore:true,tour:true});
  await open({[key]:JSON.stringify({...full,at:Date.now()})});
  for(const tab of ['stage','parts','school','manager']){
    await press('[data-action="page-'+tab+'"]');
    for(const [width,height] of [[414,774],[414,718],[414,700],[390,664],[360,640],[414,774]]){
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      const fault=await page.evaluate(()=>{
        const bottom=document.querySelector('#travel').getBoundingClientRect();
        const panel=document.querySelector('#middle');
        panel.scrollTop=0;
        if(document.querySelector('#house').dataset.page==='stage'){
          const row=document.querySelector('#openingRow').getBoundingClientRect();
          if(!row.height||row.bottom>panel.getBoundingClientRect().bottom+.5)return true;
        }
        panel.scrollTop=panel.scrollHeight;
        const limit=visualViewport.height;
        return scrollY || document.documentElement.scrollHeight!==Math.round(limit) ||
          bottom.bottom>limit+1 || bottom.bottom<limit-40 || panel.getBoundingClientRect().bottom>bottom.top;
      });
      if(fault)throw Error('Viewport or bar overlap '+tab+' '+height);
    }
  }
  await page.setViewportSize({width:414,height:774});
  const earned=structuredClone(saves['bow-ready'].save);
  earned.run.manual.encore=5;
  await open({[key]:JSON.stringify({...earned,at:Date.now()})});
  await tap('#curtain');
  if(!await visible('#rates')||!await visible('#terms'))throw Error('Missing earned rate grid');
  await capture('414x774-earned-rates');
  const three=structuredClone(full), company=three.run.company;
  Object.assign(company,{applause:10,bookings:4,orders:{}});
  three.run.after=[];three.run.holdHint=true;
  for(const k of ['encore','tour','school']){
    three.run.manual[k]=5;company.auto[k]=true;
    company[k].gross=Math.max(company[k].gross,(await import('./sim.js')).view(company).forecasts[k].next.amount);
  }
  for(const [width,height] of [[360,640],[390,664],[414,774]]){
    await page.setViewportSize({width,height});
    await open({[key]:JSON.stringify({...three,at:Date.now()})});
    await tap('#curtain');
    await capture(width+'x'+height+'-three-rungs');
    const errors=await page.evaluate(()=>{
      const $=s=>document.querySelector(s),issues=[];
      const rungs=[...document.querySelectorAll('#ladder .rung')];
      const heights=rungs.map(el=>el.getBoundingClientRect().height);
      if(rungs.length!==3||Math.max(...heights)-Math.min(...heights)>1)issues.push('unequal rungs '+heights);
      for(const el of rungs){
        if(el.dataset.locked || !el.querySelector('.controls').offsetHeight || !el.querySelector('.delta')?.offsetHeight)
          issues.push('unexpanded '+el.id);
      }
      if($('#contents').scrollHeight>$('#contents').clientHeight+1 || scrollY)issues.push('Curtain scrolls');
      const r=$('#drawer').getBoundingClientRect();
      if(r.top<$('#wallet').getBoundingClientRect().bottom || r.bottom>$('#travel').getBoundingClientRect().top)
        issues.push('sheet covers bars');
      return issues;
    });
    if(errors.length)throw Error(width+' '+errors.join(', '));
    await tap('#close');await tap('#settings');await capture(width+'x'+height+'-settings');
    if(await page.locator('#preferences').evaluate(el=>el.scrollHeight>el.clientHeight+1 || !!scrollY))
      throw Error('Settings overflow at '+width);
    await tap('#back');
  }
  const timer=structuredClone(full);
  Object.assign(timer.run.company.auto,{wicks:true,cloth:true,seats:true});
  Object.assign(timer.run.company,{paused:{},orders:{},echoes:1e7,autoElapsed:0});
  timer.run.after=[];
  await open({[key]:JSON.stringify({...timer,at:Date.now()})});
  await press('[data-action="page-stage"]');
  const fill=()=>page.locator('#autoRing').evaluate(el=>getComputedStyle(el).getPropertyValue('--fill'));
  const place=await page.locator('#buyAll').boundingBox(),start=await fill();
  if(!place || !start || !await visible('#autoRing'))throw Error('Missing Auto ring or Buy all');
  // Reduced motion advances in eighths. At the initial speed that is a full second.
  await page.waitForFunction(initial=>getComputedStyle(document.querySelector('#autoRing'))
    .getPropertyValue('--fill')!==initial,start,{timeout:2000});
  await capture('414x774-auto');
  await tap('#auto');
  if(await visible('#autoRing') || JSON.stringify(place)!==JSON.stringify(await page.locator('#buyAll').boundingBox()))
    throw Error('Buy all moved when Auto stopped');
  await capture('414x774-manual');
  // Cross both a price and six sparks without input. Compare with the
  // initial box, so a series of individually small shifts fails too.
  for(const tab of ['school','stage','parts']){
    const data=structuredClone(full),h=data.run,s=h.company;
    h.autoHint=h.bowHint=h.helperHint=true;
    h.buys=h.moves=h.shows=5;h.manual.open=5;h.page=tab;h.after=[];h.partsJob=2;h.job=tab==='parts'?2:1;
    s.orders={};s.echoes=0;s.places={wicks:0,cloth:0,seats:0};
    h.assignments=Array(s.apprentices).fill(null);
    Object.assign(s.gear,{wicks:10,cloth:10,seats:10});
    Object.assign(s.jobs[0].rehearsal,{points:5.999,openings:0,idle:290});
    const {step,rate,view}=await import('./sim.js');
    // Pick a funded boundary after the first paint but before second 20.
    while(view(s).shop.wicks.price<8*rate(s))s.gear.wicks++;
    s.echoes=view(s).shop.wicks.price-8*rate(s);
    const end=structuredClone(s);step(end,20);
    if(end.jobs[0].rehearsal.points<6 || !view(end).shop.wicks.max)throw Error('transition fixture');
    await open({[key]:JSON.stringify({...data,at:Date.now()})});
    await page.waitForTimeout(400);
    const errors=await page.evaluate(async tab=>{
      const root=document.querySelector('#theatre'),errors=new Set();
      if(document.querySelector('#house').dataset.page!==tab)throw Error('wrong tab '+tab);
      const snap=()=>{
        const map=new Map();
        for(const el of [root,...root.querySelectorAll('*')]){
          const r=el.getBoundingClientRect();
          if(!r.width&&!r.height)continue;
          let key='',p=el;
          while(!p.id){key='/'+[...p.parentNode.children].indexOf(p)+key;p=p.parentNode;}
          map.set(p.id+key,[r.x,r.y,r.width,r.height]);
        }
        return map;
      };
      const before=snap(),cash=document.querySelector('#wallet').innerText;
      const checkReady=expected=>{
        if(tab!=='stage')return;
        const open=document.querySelector('#open');
        if(!open.getClientRects().length||open.disabled===expected||
          (document.querySelector('#wicks').dataset.ready==='yes')!==expected)errors.add('expected ready '+expected);
      };
      checkReady(false);
      for(let i=1;i<=20;i++){
        await new Promise(r=>setTimeout(r,1000));
        const now=snap();
        for(const k of new Set([...before.keys(),...now.keys()])){
          const a=before.get(k),b=now.get(k);
          if(!a||!b||a.some((v,j)=>Math.abs(v-b[j])>.5))errors.add(k+' '+a+' → '+b);
        }
      }
      checkReady(true);
      if(document.querySelector('#wallet').innerText===cash)errors.add('no tick');
      return [...errors];
    },tab);
    if(errors.length)throw Error(tab+' tick movement '+errors.join('\n'));
  }
  for(const [width,height] of [[414,774],[414,725],[320,568],[390,844],[1222,883],[1280,720]]){
    await page.setViewportSize({width,height});
    const prefixFor=id=>width+'x'+height+'-'+id+'-';
    const rows=width===414||width===320?Object.entries(saves):[['night-unlocked',saves['night-unlocked']]];
    const visited=new Set(),rungs=new Set();
    for(const [keyName,{save,storage}] of rows){
      const prefix=prefixFor(keyName);
      await open(storage??{[key]:JSON.stringify({...save,at:Date.now()})});
      if(!await visible('#house')){
        if(keyName!=='supplied')throw Error(prefix+'did not restore');
        await capture(prefix+'resume');continue;
      }
      if(width===320 && keyName!=='supplied'){
        // Exercise persisted storage. The init script consumes its seed once.
        const raw=await page.evaluate(key=>localStorage.getItem(key),key);
        const seen=library().load(JSON.parse(raw)).run.chapters??[];
        await page.reload();
        await page.waitForSelector('#stage[data-scene]',{state:'attached'});
        await dismiss();
        await page.waitForTimeout(1100);
        const id=await page.locator('#scene').getAttribute('data-chapter');
        if(id && seen.includes(id))throw Error(prefix+'replayed '+id);
        await dismiss();
      }
      const screen=()=>page.locator('#house').getAttribute('data-page');
      async function go(id){
        if(await screen()!==id)await press('[data-action="page-'+id+'"]');
        if(await screen()!==id)throw Error('Cannot reach '+id);
      }
      await go('stage');
      // The single-screen theatre has no tabs. Stage is always present.
      const names=await page.locator('#marks button:visible').evaluateAll(buttons=>
        ['stage',...buttons.map(b=>b.dataset.action.slice(5)).filter(id=>id!=='stage')]);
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
          if(await visible('#'+rung+' .controls'))rungs.add(rung);
        }
        await capture(prefix+'curtain');
        await tap('#close');
      }
      for(const name of ['stars','library','settings']){
        if(!await visible('#'+name))continue;
        await tap('#'+name);
        await capture(prefix+name);
        if(name==='library'){
          await page.keyboard.press('Escape');
          await page.locator('#drawer').waitFor({state:'hidden'});
          await page.waitForFunction(()=>!history.state?.foxSheet);
          await tap('#library');
          await page.waitForFunction(()=>history.state?.foxSheet);
          await page.goBack();
          await page.locator('#drawer').waitFor({state:'hidden',timeout:4000});
        }else await tap(name==='settings'?'#back':'#close');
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
    if(width===320)for(const id of ['bow-ready','first-helper']){
      const name=prefixFor(id)+'stage';
      if(report.some(row=>row.name===name) && statSync(join(out,name+'.png'),{throwIfNoEntry:false})?.size)continue;
      const flags=['Missing Stage for '+id];
      report.push({name,buttons:[],flags});
      console.log('FAIL',name,...flags);
    }
  }
  for(const [width,height] of [[320,568],[1222,883]]){
    await page.setViewportSize({width,height});
    await open({[key]:JSON.stringify({...saves['lamp-unlocked'].save,at:Date.now()})});
    if(await page.locator('#house').getAttribute('data-page')!=='parts')await press('[data-action="page-parts"]');
    await tap('#partTitle');await tap('[data-action="part-4"]');
    await press(await visible('#climb[data-to="lesson"]')?'#climb':'#moonTale');
    await page.waitForSelector('#stage[data-guide=wait]');
    await capture(width+'-lamp-press');
    for(const move of [0,1]){
      await page.waitForSelector('#stage[data-guide=wait][data-move="'+move+'"]');
      const tip=await page.evaluate(()=>foxTip);
      await page.mouse.move(tip.x,tip.y);
      await page.mouse.down();
      try{
        await page.waitForSelector('#stage[data-guide=try]',{timeout:1500});
        const deadline=Date.now()+9000;
        while(Date.now()<deadline){
          const point=await page.evaluate(()=>document.querySelector('#finger').dataset.press==='yes'?foxTip:null);
          if(!point)break;
          await page.mouse.move(point.x,point.y);
          await page.waitForTimeout(32);
        }
        if(Date.now()>=deadline)throw Error(width+' Lamp hold stalled at '+move);
      } finally {await page.mouse.up();}
    }
    await page.waitForSelector('#arrival:visible',{timeout:3000});
    await page.waitForTimeout(950);
    await capture(width+'-lamp-complete');
  }
  }
} finally {
  await browser.close();
  writeFileSync(join(out,perf?'perf.json':'audit.json'),JSON.stringify(report,null,2));
}
if(!report.length||report.some(row=>row.flags.length))process.exitCode=1;
