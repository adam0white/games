// Use projected room states and the real menu renderer. No server, login,
// local player files or external requests. Live-network timing is separate.
import { crossingTrip } from './exile-timetable.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { homeFor, PLACES } from '../experiments/exile/frontier/valley.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { context } from '../experiments/exile/frontier/life.js';
import { dialogue, journal } from '../experiments/exile/frontier/story/index.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { carrierSpot } from '../experiments/exile/frontier/wayfarers.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||root+'lab','package.json'))('playwright');
const engine=process.argv[2]??'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const w=createWorld({seed:87201,difficulty:'hearth'});
const p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
function act(me,a){
  const r=command(w,me.id,a);
  assert(r.ok,r.message);
}
const view=me=>structuredClone(project(w,me.id));
const [offer]=merchantRoutes(w,p);
act(p,{...offer.bill,to:offer.to,estimate:offer.revenue});
p.gear[0].wear=0;
for(const me of [p,q]){
  Object.assign(me,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  crossingTrip(w,me,{kind:'passage'});
}
act(p,{kind:'sail',id:'roads'});act(q,{kind:'join',id:p.id});
const start=view(q),load=view(p);
for(let i=0;i<190;i++)tick(w,{p1:{x:0,z:-1}});
const finish=view(q);
const camp=createWorld({seed:87201,difficulty:'road'}),walker=addPlayer(camp,'p1');
addPlayer(camp,'p2');
Object.assign(camp.built,{house:2,clinic:1,levee:2,granary:1,field:1,tower:2,forge:1});
camp.stores.grain=16;
const {x,z}=carrierSpot(camp,camp.carriers.find(c=>c.trade==='joiner'));
Object.assign(walker,{x,z});
const land=project(camp,walker.id);
function handover(){
  const w=createWorld({seed:1909849131,difficulty:'hearth'}),p=addPlayer(w,'p1');
  let reply;
  for(const [topic,steps] of [
    ['opening','cart'],['bread','loan owed names wheels commons'],['river','light wood three lease mix ferries'],
    ['crown','grain scrap ring petition hour assembly'],['home','apprentice plan'],
  ])for(const key of steps.split(' ')){
    const npc=topic==='home'?'home':journal(p.story,context(w,p)).find(q=>q.id===topic&&!q.done).npc;
    const {x,z}=npc==='home'?homeFor(npc):residentSpot(w,npc);
    Object.assign(p,{x,z});
    const choice=dialogue(p.story,npc,context(w,p),topic).choices.find(q=>q.key===key);
    reply=command(w,p.id,{kind:'choice',npc,choice:choice.id});
    assert(reply.ok,reply.message);
  }
  return {w:project(w,p.id),panel:{page:'talk',npc:'home',topic:'home',reply}};
}
const pagePath='/experiments/exile/';
const body='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
  ['style','learning','folio','hud'].map(k=>'<link rel="stylesheet" href="./frontier/'+k+'.css">').join('')+
  '<div id="veil"></div><section id="panel" role="dialog"></section>';
const browser=await pw[engine].launch({headless:true});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url()),path=url.pathname;
    if(url.origin!=='http://127.0.0.1')return r.abort();
    if(path===pagePath)return r.fulfill({contentType:'text/html',body});
    if(!/^\/experiments\/(exile|kitchen|kit)\//.test(path))return r.abort();
    return r.fulfill({path:root+path.slice(1),contentType:path.endsWith('.js')?'application/javascript':undefined});
  });
  await page.goto('http://127.0.0.1'+pagePath);
  await page.evaluate(async()=>{
    (await import('./frontier/goods-art.js')).installGoods();
    window.menus=await import('./frontier/panels.js');
  });
  for(const [width,height] of [[320,568],[375,667],[390,844],[844,390],[1365,768]]){
    await page.setViewportSize({width,height});
    const checked=await page.evaluate(async({start,finish,land,load})=>{
      const {renderPanel,syncPanelReadings}=window.menus;
      const host=document.querySelector('#panel'),scroll=()=>host.querySelector('.scroll');
      const app={room:{code:'2222222222'},settings:{get:()=> 'medium'}};
      const check=(ok,msg)=>{if(!ok)throw Error(app.panel.page+' · '+msg);};
      let count=0;
      async function show(w,id,page,text,more={}){
        Object.assign(app,{w,p:w.players[id],panel:{page,...more}});
        renderPanel(app);
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        check(getComputedStyle(host).display===(page==='talk'?'flex':'grid'),'wrong layout');
        check(scroll().innerText.replace(/\s+/g,' ').includes(text),'missing '+text);
        for(const n of [scroll(),...scroll().querySelectorAll('button,p,h2,h3,summary')]){
          if(n.clientWidth&&getComputedStyle(n).textOverflow!=='ellipsis')check(n.scrollWidth<=n.clientWidth+2,'overflow '+n.innerText.slice(0,64));
        }
        count++;
      }
      await show(load,'p1','prices','Chart South Roads');
      await show(load,'p1','gear','Repair at a valley market',{category:'hand',item:load.players.p1.worn.hand});
      await show(start,'p2','map','Direct bearing · 000°',{selected:'roads'});
      const select=host.querySelector('#destination'),chart=host.querySelector('canvas');
      select.focus();scroll().scrollTop=130;
      const top=scroll().scrollTop,before=chart.getAttribute('aria-label');
      Object.assign(app,{w:finish,p:finish.players.p2});
      syncPanelReadings(app,host);
      check(document.activeElement===select&&select.value==='roads'&&scroll().scrollTop===top,'selection or scroll lost');
      check(chart===host.querySelector('canvas')&&chart.getAttribute('aria-label')!==before,'chart did not move');
      check(host.querySelector('[data-bearing]').textContent==='Direct bearing · 226°','wrong bearing');
      check(host.querySelector('[data-location]').textContent==='The Straits','still at pier');
      await show(land,'p1','camp','Collect 3 barley');
      await show(land,'p1','workshops','Joiner',{trade:'joiner'});
      await show(land,'p1','talk','Buy 1',{trade:'joiner',npc:'carrier-joiner',topic:'goods'});
      await show(land,'p1','journal','Mara');
      check(document.activeElement===host.querySelector('#heading'),'keyboard focus lost');
      scroll().scrollTop=73;
      const offset=scroll().scrollTop;
      renderPanel(app,true);
      check(scroll().scrollTop===offset,'reading position lost');
      return count;
    },{start,finish,land,load});
    console.log(engine,width,height,checked+' layouts');
  }
  // A second click in the same spot can land on the signature. Cancel must
  // keep the action out of the document's delegated command handler.
  const plan=handover(),{name,heir}=plan.w.players.p1.story;
  await page.evaluate(({w,panel})=>{
    window.menus.renderPanel({w,p:w.players.p1,panel});
    window.sent=[];
    document.addEventListener('click',e=>{
      const button=e.target.closest('button[data-do=act]');
      if(button)window.sent.push(JSON.parse(button.dataset.value));
    });
  },plan);
  const sign=page.locator('#panel .choices button').filter({hasText:heir.name});
  assert.equal(await sign.count(),1,'Review must show the irreversible action and the option to wait');
  assert.match(await page.locator('#panel').innerText(),/Keep playing this household/);
  const prompts=[];
  page.on('dialog',d=>{
    prompts.push(d.message());
    return prompts.length===1?d.dismiss():d.accept();
  });
  await sign.click();
  assert.deepEqual(await page.evaluate(()=>window.sent),[]);
  assert(prompts[0].includes(name)&&prompts[0].includes(heir.name)&&prompts[0].includes('22 years'));
  assert.match(prompts[0],/cannot undo.*Cancel/);
  await sign.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter'); // key repeat before the authority responds
  await page.keyboard.up('Enter');
  assert.equal(prompts.length,2);
  const sent=await page.evaluate(()=>window.sent);
  assert.equal(sent.length,1);
  assert.match(sent[0].choice,/\.home\.confirm\.sign$/);
  await page.getByRole('button',{name:/Keep playing this household/}).click();
  assert.equal(prompts.length,2);
  assert.match(await page.evaluate(()=>window.sent[1].choice),/\.home\.confirm\.wait$/);
  assert.deepEqual(errors,[]);
  console.log(engine,'household transfer · cancel, held Enter and wait');
}finally{await browser.close();}
