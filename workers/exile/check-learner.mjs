// Start with Mara's seven sacks in a real household and learn Craft by baking.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const [engine='chromium',base='http://127.0.0.1:4563',width='390',height='844']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
const touch=+width<=740;
const p=await browser.newPage({viewport:{width:+width,height:+height},hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.setDefaultTimeout(12000);
await p.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.fulfill({status:204}));
const press=b=>touch?b.first().tap():b.first().click();
const hit=s=>press(p.locator(s+':visible'));
const waitBag=n=>p.waitForFunction(n=>__exile.p.bag.grain===n,n);
const book=p.locator('details.practiceBook');
// The open book must leave some paths in view. Extra shelves should use
// the height left over from a short skill card on a portrait phone.
async function checkLayout(){
  const layout=await p.locator('.personal .treeMap').evaluate(node=>{
    const {top,bottom}=node.getBoundingClientRect();
    const rows=[...node.querySelectorAll('.studyRow')].filter(row=>{
      const r=row.getBoundingClientRect();
      return r.top>=top-1&&r.bottom<=bottom+1;
    }).length;
    return {rows,excess:Math.max(document.body.scrollWidth-innerWidth,node.scrollWidth-node.clientWidth)};
  });
  assert(layout.excess<=1,JSON.stringify(layout));
  if(+width===390&&+height===844)assert(layout.rows>=3,JSON.stringify(layout));
  if(+width===320&&+height===568)assert(layout.rows>=1,JSON.stringify(layout));
  return layout.rows;
}
async function inspect(phase){
  await hit(phase==='waiting'?'#panel [data-value=skills]':'#quick [data-value=skills]');
  await press(book.locator('summary'));
  const rows=await checkLayout();
  const txt=await book.innerText();
  console.log(phase,rows,'complete branches');
  return txt;
}
try{
  await p.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent'+(touch?'&touch=1':''));
  await hit('[data-do=new]');
  await hit('[data-do=title][data-value=world]');
  await hit('[data-do=difficulty][data-value=hearth]');
  await p.fill('#seed','1');
  await hit('[data-do=begin]');
  await hit('[data-do=use]');
  await hit('#panel [data-do=act][data-value*="mara.rope.grain"]');
  await waitBag(7);
  if(await p.locator('#panel [data-do=close]:visible').count())await hit('#panel [data-do=close]');
  await hit('#quick [data-value=market]');
  for(let i=8;i<=10;i++){
    await hit('#panel [title^="Buy 1 Barley"]');
    await waitBag(i);
  }
  await hit('#panel [data-value=pack]');
  await hit('#panel [data-value=craft]');
  const bake=p.locator('#panel .entry').filter({hasText:'Bake flatbread'}).locator('[data-do=act]');
  for(let i=8;i>=0;i-=2){
    if(i<8)await p.waitForTimeout(390); // Two taps at one point inside 360 ms count once.
    await press(bake);
    await waitBag(i);
  }
  assert.match(await inspect('waiting'),/In progress · Craft, Trade/);
  await hit('#panel [data-do=close]');
  await p.waitForFunction(()=>__exile.p.training.skills.bench?.minutes>=43&&__exile.p.training.skills.trade?.minutes>=9,null,{timeout:23500});
  const paid=await inspect('paid');
  assert.match(paid,/Craft\s+43 min/);
  assert.match(paid,/Trade\s+9 min/);
  assert.doesNotMatch(paid,/In progress/);
  assert.equal(await p.evaluate(()=>__exile.p.bag.bread),12);
  assert.deepEqual(errors,[]);
  console.log(engine,width,'PASS');
}finally{await browser.close();}
