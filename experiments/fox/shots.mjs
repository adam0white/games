// PLAYWRIGHT=/path/to/package.json node shots.mjs URL OUT_DIR [SAVE.json]
import {createRequire} from 'node:module';
import {schoolHint} from './frame.js';
import {saves as stageSaves} from './agent-saves.js';
import {unpack} from './traces.js';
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
const {oldParts,...saves}=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  import {reviewSaves,oldSave,freshHouse,beforeGuidance} from './fixtures.mjs';
  const rows=await reviewSaves();
  rows.oldParts=beforeGuidance(rows['answer-unlocked'].save);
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
  async function capture(name,checkFrame=false,expected={}){
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(205);
    const data=await page.evaluate(expected=>{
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
      const rect=el=>el.getBoundingClientRect();
      const visibleRows=parent=>[...parent.children].filter(seen);
      function packed(parent){
        const rows=visibleRows(parent);
        for(let i=1;i<rows.length;i++){
          const gap=rect(rows[i]).top-rect(rows[i-1]).bottom;
          if(gap>16 || gap<-.5 || parent.matches('.rung') && Math.abs(gap-(innerHeight<=700?2:4))>.5)
            flags.push(name(parent)+' row gap '+gap+' before '+name(rows[i]));
        }
        return rows;
      }
      const ink=el=>{
        const range=document.createRange();range.selectNodeContents(el);
        return [...range.getClientRects()].filter(r=>r.width>.1);
      };
      function singleLine(el){
        const lines=ink(el),bounds=rect(el);
        if(!lines.length || lines.some(r=>Math.abs(r.top-lines[0].top)>2 ||
          r.left<bounds.left-1 || r.right>bounds.right+1))flags.push('wrapped or clipped '+name(el));
      }
      for(const el of scope.querySelectorAll('#archive,#choices,#rules,#rigs,#resultBody,#lessonChoices,#coach,#tricks,#wares,#pupils,#people')){
        if(seen(el))packed(el);
      }
      for(const el of scope.querySelectorAll('.status,.guests span,#tricks .offer,#sparks,#playStatus span,#lessonChoices p,#earnings span,#high,#beatStory,#scoreRule')){
        if(!seen(el))continue;
        const style=getComputedStyle(el);
        if(el.closest('button,[role=button]') || parseFloat(style.borderTopWidth) ||
          parseFloat(style.borderRadius)>0 && style.backgroundColor!=='rgba(0, 0, 0, 0)')
          flags.push('button-shaped detail '+name(el));
      }
      for(const el of scope.querySelectorAll('#playStatus span,#tricks small,#wares .row:not(.levels,.repeats,.speeds)>button,#owned')){
        if(!seen(el)||!el.textContent)continue;
        if(el.id!=='earned'){singleLine(el);continue;}
        // A labelled exact total may use the second and third lines of the 44 px strip.
        const area=rect($('#playStatus')),lines=ink(el);
        if(!lines.length || lines.length>2 || lines.some(r=>r.top<area.top-1 || r.bottom>area.bottom+1 ||
          r.left<area.left-1 || r.right>area.right+1))flags.push('clipped show total');
      }
      for(const el of scope.querySelectorAll('#wares .speeds>button')){
        if(seen(el) && (el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1))
          flags.push('clipped speed '+name(el));
      }
      for(const el of scope.querySelectorAll('.sheetHead .notice')){
        if(!seen(el))continue;
        const r=rect(el);
        if(r.left<rect(el.previousElementSibling).right || r.right>rect(el.nextElementSibling).left ||
          el.scrollHeight>el.clientHeight || el.scrollWidth>el.clientWidth)flags.push('overlapping sheet notice');
      }
      if(expected.hint!=null && !seen($('#ladder')))flags.push('missing Curtain');
      if(seen($('#ladder'))){
        for(const rung of packed($('#ladder'))){
          const rows=packed(rung);
          if(!rows.length || rect(rows[0]).top-rect(rung).top>9 || rect(rung).bottom-rect(rows.at(-1)).bottom>9.5)
            flags.push('extra space inside '+rung.id);
          const title=rect(rung.querySelector('.row'));
          if(title.left-rect(rung).left<8 || rect(rung).right-title.right<8)
            flags.push('missing Curtain padding '+rung.id);
          if(expected.schoolCurtain)for(const el of rung.querySelectorAll('[id^=rates],[id^=terms]'))
            if(seen(el))singleLine(el);
        }
        if(expected.schoolCurtain){
          const body=$('#contents');
          const below=[...body.querySelectorAll('button')].filter(b=>seen(b)&&rect(b).bottom>rect(body).bottom+.5);
          if(body.scrollTop || (innerHeight===774 ? body.scrollHeight>body.clientHeight+1 : below.length>1))
            flags.push('School Curtain overflow '+below.map(name));
        }
        if(expected.hint!=null && (!!seen($('#drawerNotice'))!==expected.hint ||
          expected.hint && (!$('#drawerNotice').textContent.includes('0.6 s') ||
            rect($('#drawerNotice')).bottom>rect($('#ladder')).top+.5)))flags.push('hold hint visibility or overlap');
      }
      if((expected.debut||expected.seven||expected.nine) && !seen($('#starShop')))flags.push('missing Stars');
      if(seen($('#starShop'))){
        const body=$('#contents'),tricks=visibleRows($('#tricks'));
        if(expected.nine && tricks.length!==9)flags.push('missing unlocked Night trick');
        if(expected.seven && tricks.length!==7)flags.push('missing unlocked Answer trick');
        const fit=tricks.length<=9 && innerWidth>=360 && innerHeight>=640;
        if(fit && (body.scrollHeight>body.clientHeight || body.scrollTop || $('#drawer').scrollHeight>$('#drawer').clientHeight))
          flags.push('Stars scrolls '+(body.scrollHeight-body.clientHeight)+'px');
        for(const r of tricks){
          const awards=r.querySelector('.medals');
          if(!seen(awards)||rect(awards).bottom>rect(r).bottom+.5||rect(awards).top<rect(r.querySelector('strong')).bottom-.5)
            flags.push('missing or clipped medal rule '+name(r));
          const title=r.querySelector('strong'),detail=r.querySelector('small'),play=r.querySelector('button');
          if(r.querySelectorAll('button').length!==1 || play.textContent!=='Play' || !detail ||
            rect(r).height!==44 || !/[○●]{3}$/.test(title.textContent) ||
            rect(title).right>rect(play).left || detail.textContent && (Math.abs(rect(detail).bottom-rect(title).bottom)>4 ||
              rect(detail).left<rect(title).right || rect(detail).right>rect(play).left))
            flags.push('Stars detail placement '+name(r));
        }
        const offers=[...document.querySelectorAll('#wares strong')].filter(el=>/Auto/.test(el.textContent));
        if(offers.length!==1 || offers[0].textContent!=='Auto for props')flags.push('progressive Auto row');
        if(expected.owned && (!seen($('#owned')) || $('#owned').textContent!=='Owned: Bow when it peaks · Tour when it peaks' ||
          !$('#wares').textContent.includes('every 1 s · full')))flags.push('missing carried purchases');
        const tiles=[...document.querySelectorAll('#wares .levels button')];
        if(tiles.length!==3 || seen($('#wares .levels small')))flags.push('lasting level heading');
        for(const tile of tiles){
          const lines=ink(tile);
          if(fit && (rect(tile).bottom>rect(body).bottom || rect(tile).top<rect(body).top ||
            rect(tile).left<rect(body).left || rect(tile).right>rect(body).right))flags.push('tile outside sheet '+name(tile));
          if(!/^(Light|Screen|Seats)\nlevel (\d+ · \d+ stars|100 ✓)$/.test(tile.textContent) ||
              lines.length!==2 || lines[1].top<=lines[0].top || lines.some(r=>r.left<rect(tile).left || r.right>rect(tile).right))
            flags.push('level tile '+name(tile));
        }
        if(expected.debut && ![...document.querySelectorAll('#tricks small')].some(el=>seen(el)&&/60 to 90 · up to \+6 stars · .*echoes · First try \+1/.test(el.textContent)))
          flags.push('missing first try detail');
      }
      if(seen($('#schoolPanel'))&&scope.id==='theatre'){
        if($('#lessonRates') || /copies .*skill/.test($('#people').innerText))flags.push('permanent School hint');
        for(const row of [...visibleRows($('#pupils')),...visibleRows($('#people'))]){
          if(rect(row).height!==44)flags.push('School row height '+name(row));
          if(row.closest('#people'))continue;
          const title=ink(row.querySelector('strong'))[0],effect=row.querySelector('small'),r=ink(effect)[0];
          if(!seen(effect)||r.right>rect(row.querySelector('button')).left ||
            r.top<title.bottom-1 && (r.left<title.right || Math.abs(r.bottom-title.bottom)>4))
            flags.push('School effect position '+name(row));
          singleLine(effect);
        }
      }
      const show=$('#playNext');
      if(expected.paid){
        const caption=getComputedStyle(show,'::after'),label=ink(show)[0];
        if(!seen(show) || show.dataset.job!==String(expected.paid) ||
           !/^about [\d.]+[KMBTQ]?(?: · best \d+| at a fair telling)$/.test(show.dataset.detail) ||
           !caption.content.includes(show.dataset.detail) || !label ||
           label.bottom+parseFloat(caption.lineHeight)>rect(show).bottom+1 ||
           $('#moonTale').dataset.detail)flags.push('missing paid subtitle for '+expected.paid);
      }
      if(seen($('#kept')) || expected.kept){
        const rows=packed($('#oldTellings'));
        if(!rows.length || expected.kept && rows.length!==expected.kept || $('#kept canvas:not(.row canvas)') ||
          rect(rows[0]).top-rect($('#keptTitle')).bottom>8)flags.push('missing or empty telling rows');
        for(const r of rows){
          const trace=r.querySelector('canvas');
          if(!r.dataset.take || !/^(Practice|SHOW) \d+/.test(r.textContent) || rect(r).height>32 ||
            parseFloat(getComputedStyle(r).borderBottomWidth)>0 ||
            (trace && (rect(trace).height>rect(r).height || rect(trace).width>96 || rect(trace).left<ink(r)[0].right)))
            flags.push('telling size '+name(r));
        }
      }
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
            if(grid.id==='wallet' && j===1){
              const count=cell.children[0],gap=rect(line).left-rect(count).right;
              singleLine(count);singleLine(line);
              if(gap<2 || gap>6 || rect(line).right>r.right+1 ||
                Math.abs(rect(count).left-r.left-parseFloat(getComputedStyle(cell,'::before').width)-4)>.5)
                flags.push('wallet '+cell.dataset.slot+' gap '+gap);
              continue;
            }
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
      const paused=scope.id==='sheet' && scope.dataset.pause==='yes';
      if(paused && (buttons.length!==2 || gold[0]?.id!=='back' || !seen($('#leave')) ||
        !getComputedStyle($('#leave'),'::after').content.includes($('#leave').dataset.detail) ||
        seen($('#preferences'))))flags.push('pause actions');
      const ghost=!paused && gold.length===1 && gold[0].closest('.sheetHead');
      if(!play && (gold.length!==1|| (ghost?painted.length!==0:painted.length!==1||gold[0]!==painted[0])))
        flags.push('gold '+gold.map(name)+' rendered '+painted.map(name));
      for(const b of buttons){
        const label=b.getAttribute('aria-label')||b.innerText;
        if(/[a-z][A-Z]/.test(label))flags.push('joined words '+name(b)+' '+label);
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
        const sizes=el.closest('#bottom')?[10,11,12]:[12,14,17,24];
        if(t.data.trim() && !sizes.includes(parseFloat(getComputedStyle(el).fontSize)))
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
        if(seen($('#partTitle')) && rect(notice).top<rect($('#partTitle')).bottom)
          flags.push('recording notice covers part selector');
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
          for(let t=walk.nextNode();t;t=walk.nextNode())if(/\d/.test(t.data) && !t.parentElement.closest('.medals'))edits.push([t,t.data]);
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
        if(rows!==3||slots.filter(r=>r[2]).length!==9)flags.push('header row count');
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
        const nav=[...document.querySelectorAll('#bottom button')].filter(seen);
        if(expected.manager && nav.length!==8)flags.push('missing Manager');
        if(nav.length===8 && new Set(nav.map(el=>getComputedStyle(el).fontSize)).size!==1)flags.push('uneven tab type');
        for(const el of nav){
          const r=el.getBoundingClientRect(),icon=getComputedStyle(el,'::before');
          if(nav.length===8){
            const label=ink(el);
            if(!label.length || label.some(t=>t.left<r.left+4 || t.right>r.right-4) ||
              getComputedStyle(el).textOverflow==='ellipsis')flags.push('tab inset '+name(el));
          }
          if(!el.textContent.trim() || icon.content==='none' || !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            flags.push('missing or unreachable tab '+name(el));
        }
        if(seen($('#landing')) && !$('#film canvas'))flags.push('no film');
      }
      return {slots,bottom,buttons:buttons.map(name),flags:[...new Set(flags)]};
    },expected);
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
    const sampleSave=structuredClone(saves['night-unlocked'].save);
    sampleSave.run.company.auto.encore=true;
    await open({[key]:JSON.stringify({...sampleSave,at:Date.now()})});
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
  const resumedParts=structuredClone(full);
  Object.assign(resumedParts.run,{page:'parts',job:6,after:[]});
  await open({[key]:JSON.stringify({...resumedParts,at:Date.now()})});
  await page.locator('#partTitle').waitFor({state:'visible'});
  await capture('414-resumed-parts');
  await tap('#partTitle');await tap('#partTitle');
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
  // Observe the real notice until expiry. Also toggle it synchronously at
  // fixed game time, to isolate layout changes from a changing echo count.
  async function stationary(id,message){
    await page.locator('#'+id).waitFor({state:'visible',timeout:4000});
    await page.evaluate(async ({id,message})=>{
      const el=document.getElementById(id),root=el.closest('dialog,main');
      if(el.textContent!==message)throw Error('Wrong notice '+el.textContent);
      const box=node=>{
        const {x,y,width,height}=node.getBoundingClientRect();
        return [x,y,width,height].join('/');
      };
      const first=box(el),siblings=[root,...root.querySelectorAll('*')].filter(e=>!el.contains(e));
      const snapshot=()=>siblings.map(box);
      const before=snapshot();
      el.hidden=true;
      const hidden=snapshot();
      el.hidden=false;
      const shown=snapshot();
      const moved=before.findIndex((v,i)=>v!==hidden[i]||v!==shown[i]);
      if(moved!==-1)throw Error(id+' moved '+(siblings[moved].id||siblings[moved].tagName));
      const deadline=performance.now()+6500;
      let frames=0;
      while(!el.hidden){
        if(el.textContent!==message || box(el)!==first || !el.offsetHeight ||
           el.scrollHeight>el.clientHeight || el.scrollWidth>el.clientWidth)
          throw Error(id+' notice moved or clipped '+first+' → '+box(el));
        if(performance.now()>deadline)throw Error(id+' never expired');
        await new Promise(requestAnimationFrame);
        frames++;
      }
      if(frames<2)throw Error(id+' did not stay visible');
    },{id,message});
  }
  for(const [width,height] of [[360,640],[414,700],[414,725],[414,774]]){
    await page.setViewportSize({width,height});
    const prefix=width+'x'+height+'-';
    if(height<=700){
      const first=structuredClone(saves['bow-ready'].save);
      Object.assign(first.run,{page:'stage',after:[],helperHint:true});
      for(const k of ['holdHint','heldReset','bowHint'])delete first.run[k];
      await open({[key]:JSON.stringify({...first,at:Date.now()})});
      await stationary('sale','A Bow clears echoes and props.');
      await tap('#curtain');await capture(prefix+'first-hold',false,{hint:true});
      await stationary('drawerNotice','Hold for 0.6 s or press Space. Escape cancels.');
      await tap('#close');await tap('#curtain');
      await capture(prefix+'curtain-reopened',false,{hint:false});await tap('#close');
      const school=structuredClone(saves['answer-unlocked'].save);
      Object.assign(school.run,{after:[],page:'school',moves:0,assignments:[]});
      delete school.run.schoolHint;
      Object.assign(school.run.company,{auto:{},orders:{},gear:{wicks:2,cloth:2,seats:1},
        places:{wicks:0,cloth:0,seats:0}});
      await open({[key]:JSON.stringify({...school,at:Date.now()})});
      await stationary('sale',schoolHint(school.run.company));
      await capture(prefix+'school-after-hint');
    }
    if(height<=700){
      const night=structuredClone(saves['night-unlocked'].save);
      Object.assign(night.run,{after:[],page:'stage'});
      Object.assign(night.run.company,{stars:24,orders:{},auto:{},gear:{wicks:28,cloth:22,seats:17}});
      await open({[key]:JSON.stringify({...night,at:Date.now()})});
      await tap('#stars');
      await capture(prefix+'stars-night',false,{nine:true});
      await tap('#close');
    }
    for(const owned of [false,true]){
      const data=structuredClone(saves['answer-unlocked'].save),h=data.run,s=h.company;
      Object.assign(h,{after:[],page:'stage',moves:5});
      for(const k of ['holdHint','heldReset','bowHint','autoHint','helperHint','schoolHint'])delete h[k];
      Object.assign(h.manual,{encore:5,school:3});
      Object.assign(s,{version:'0.37.1',encores:29,orders:{},stars:40,gear:{wicks:2,cloth:2,seats:1},
        auto:owned?{wicks:true,cloth:true,seats:true,encore:true,tour:true}:{},autoTier:owned?2:0});
      s.encore.gross=2e7;
      await open({[key]:JSON.stringify({...data,at:Date.now()})});
      if(owned){
        await capture(prefix+'manager-bar',false,{manager:true});
        await tap('#curtain');
        if(!await visible('#rates')||!await visible('#terms'))throw Error('Missing earned rate grid');
        await capture(prefix+'earned-rates',false,{hint:false});await tap('#close');
        await press('[data-action="page-school"]');
        await capture(prefix+'school-effects',false,{manager:true});
      }
      await tap('#stars');
      await capture(prefix+(owned?'stars-owned':'stars-for-sale'),false,{seven:true,owned});
      await tap('#close');
    }
  }
  await page.setViewportSize({width:414,height:774});
  // Old saves have a score even where both guidance flags and counts are absent.
  // Exercise both the missing trace and a second, recorded hand on one part.
  const street=oldParts.run.company.jobs[5];
  const {act}=await import('./sim.js');
  if(!act(oldParts.run.company,{type:'take',job:6,parts:[.45,.55],style:[0],archive:'take'}))
    throw Error('Missing second Street telling');
  oldParts.run.roles[6].trails={[street.last.id]:[120,240,300,280,620,900]};
  async function paidParts(storage,id,kept){
    await open(storage);
    await press('[data-action="page-stage"]');
    await capture('414x774-'+id+'-stage',false,{paid:1});
    await press('[data-action="page-parts"]');await tap('#partTitle');await press('[data-action="part-6"]');
    await capture('414x774-'+id+'-street',false,{paid:6,kept});
  }
  if(file){
    const input=library().load(JSON.parse(supplied[key]))?.run;
    if(['0.23.0','0.34.0'].includes(input?.company?.version) && input.screen==='house' && input.company.completed>=6)
      await paidParts(supplied,'carried',input.company.jobs[5].takes.length);
  }
  await paidParts({[key]:JSON.stringify({...oldParts,at:Date.now()})},'034',street.takes.length);
  if(await page.locator('#oldTellings canvas').count()!==1)throw Error('Expected only the stored hand trace');
  await tap('#stars');await capture('414x774-034-stars',false,{debut:true});await tap('#close');
  await press('#playNext');
  await page.waitForSelector('#stage[data-mode=production]');
  await page.waitForSelector('#leftCount:not(:empty)');
  await capture('414x774-034-show');
  for(const [width,height] of [[360,640],[414,774]]){
    await page.setViewportSize({width,height});
    const school=unpack(structuredClone(stageSaves.school));
    await open({[key]:JSON.stringify({...school,at:Date.now()})});
    await tap('#curtain');
    await capture(width+'x'+height+'-school-curtain',false,{schoolCurtain:true});
    await tap('#reset');
    const hint=await page.locator('#reset').evaluate(b=>getComputedStyle(b,'::after').content);
    if(hint!=='"Keep holding"')throw Error('Unexpected short tap answer '+hint);
    await page.locator('#classReset').press('Space');
    const next=page.locator('#returnChart[open] #summaryNext');
    await next.waitFor({state:'visible',timeout:3000});
    await capture(width+'x'+height+'-school-opened');
    if(!await next.evaluate(b=>b===document.activeElement && /^Seat 5 helpers · \+/.test(b.textContent) &&
      b.getBoundingClientRect().bottom<=b.closest('dialog').getBoundingClientRect().bottom &&
      b.closest('dialog').offsetHeight<innerHeight/2))throw Error('School next step or sheet size');
    await page.keyboard.press('Enter');
    await page.locator('#returnChart[open]').waitFor({state:'hidden',timeout:1500});
  }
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
      if(rungs.length!==3)issues.push('missing rungs');
      for(const el of rungs){
        if(el.dataset.locked || !el.querySelector('.controls').offsetHeight || !el.querySelector('.delta')?.offsetHeight)
          issues.push('unexpanded '+el.id);
      }
      const body=$('#contents'),top=body.scrollTop;
      if(body.scrollHeight>body.clientHeight+1)issues.push('Curtain scrolls');
      for(const button of body.querySelectorAll('.controls button:not([hidden])')){
        button.scrollIntoView({block:'nearest',behavior:'instant'});
        const b=button.getBoundingClientRect(),panel=body.getBoundingClientRect();
        if(b.top<panel.top-.5 || b.bottom>panel.bottom+.5 || !button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))
          issues.push('unreachable Curtain control '+button.id);
      }
      body.scrollTop=top;
      if(scrollY)issues.push('page scrolls');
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
          // Counts grow in place. The unit follows the ink, the grid stays fixed.
          if(el.matches('#wallet [data-slot]>b'))map.set(p.id+key,[r.x,r.y,r.height]);
          else if(el.matches('#wallet [data-slot]>span')){
            const gap=r.left-el.previousElementSibling.getBoundingClientRect().right;
            if(r.width && (gap<2 || gap>6))errors.add('wallet tick gap '+gap);
            map.set(p.id+key,[gap,r.y,r.width,r.height]);
          }else map.set(p.id+key,[r.x,r.y,r.width,r.height]);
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
      // The late fixture needs a purchased Bow to exercise all four pages.
      const fixture=keyName==='night-unlocked'?full:save;
      await open(storage??{[key]:JSON.stringify({...fixture,at:Date.now()})});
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
      // Interrupt a real hand three times, then let a stationary hand
      // finish by regripping after every missed picture.
      await page.mouse.move(width*.51,height*.67);
      for(let i=0;i<3;i++){
        await page.mouse.down();
        await page.waitForSelector('#stage[data-hold=hold]');
        await page.waitForTimeout(95);
        await page.mouse.up();
        await page.waitForSelector('#stage[data-wait=lift]');
      }
      await page.waitForTimeout(1400);
      if(!await visible('#stage[data-wait=lift]') || await visible('#card'))throw Error('Surprise ending');
      if(keyName==='night-unlocked'){
        await capture(prefix+'lift');
        await tap('#pauseTake');
        await capture(prefix+'pause');
        await tap('#back');
      }
      for(let i=0;i<16;i++){
        await page.mouse.move(width*.51,height*.67);
        await page.mouse.down();
        await page.waitForFunction(()=>document.querySelector('#stage').dataset.wait ||
          window.__foxCue?.want==='lift' || !document.querySelector('#card').hidden ||
          !document.querySelector('#paper').hidden,{},{timeout:30000});
        await page.mouse.up();
        if(!await visible('#stage[data-wait]:not([data-wait=""])'))break;
      }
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
