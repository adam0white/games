// Start with Mara's seven sacks in a real household and learn Craft by baking.
import pw from './browsers.mjs';
import assert from 'node:assert/strict';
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
const book=p.locator('#studyCard .practiceBook');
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
  if(+width>=375&&+width<=430&&+height>=812){
    assert.equal(await checkLayout(),7,'Trade should sit in view below Care before opening Practice');
    const small=await p.locator('.personal .treeMap .studyNode').evaluateAll(nodes=>
      nodes.filter(n=>n.getBoundingClientRect().height<44).map(n=>n.textContent));
    assert.deepEqual(small,[]);
  }
  await press(p.locator('.treeMap [data-do=inspect][data-value=practice]'));
  await book.waitFor();
  assert.equal(await p.locator('.planning details').count(),0);
  const excess=await p.locator('#studyCard').evaluate(card=>card.scrollWidth-card.clientWidth);
  assert(excess<=1,'Practice fits its separate pane');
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
  // Three independent purchases earn three credits. A rapid second
  // tap on the replaced quote is intentionally ignored.
  for(let i=8;i<=10;i++){
    if(i>8)await p.waitForTimeout(390);
    await hit('#panel [title^="Buy 1 Barley"]');
    await waitBag(i);
  }
  await hit('#panel [data-value=pack]');
  await hit('#panel [data-value=craft]');
  await hit('#panel .toolRow[data-value=bread]');
  const bake=p.locator('#panel [data-project=bread] .recipeActions [data-do=act]');
  for(let i=8;i>=0;i-=2){
    await press(bake);
    await waitBag(i);
    await p.waitForFunction(()=>__exile.panel==='craft'&&__exile.p.until<=__exile.w.tick);
  }
  const waiting=await inspect('waiting');
  // The first window settles the time spent baking. Purchases must wait
  // for ticks that the cook did not spend at the bench.
  assert.match(waiting,/In progress · Craft, Trade/);
  assert.match(waiting,/Craft\s+\d+ min/);
  assert.doesNotMatch(waiting,/Trade\s+9 min/);
  await hit('#panel [data-do=close]');
  await p.waitForFunction(()=>__exile.p.training.skills.bench?.minutes>=43&&__exile.p.training.skills.trade?.minutes>=9,null,{timeout:23500});
  const paid=await inspect('paid');
  assert.match(paid,/Craft\s+43 min/);
  assert.match(paid,/Trade\s+9 min/);
  assert.doesNotMatch(paid,/In progress/);
  // Practice is a selection beside other paths. Returning from List's
  // practice page must keep all the lessons and the original focus.
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/practice-'+engine+'-'+width+'.png'});
  await p.locator('#studyCard').focus();
  await p.keyboard.press('Shift+Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.value),'practice');
  const lesson=p.locator('.treeMap .studyNode').last();
  const title=await lesson.locator('[data-plain]').innerText();
  await press(lesson);
  assert.equal(await book.count(),0);
  assert.equal(await p.locator('#studyCard h2').innerText(),title);
  await hit('#panel [data-value="learning|list"]');
  const link=p.locator('#panel [data-do=readSection][data-value=practice]');
  await link.press('Enter');
  const record=p.locator('#panel .practiceBook');
  await record.waitFor();
  assert.equal(await record.innerText(),paid);
  await p.locator('#panel [data-do=backPanel]').press('Enter');
  await link.waitFor();
  assert.ok(await link.evaluate(n=>document.activeElement===n),'return focus to the practice link');
  assert.equal(await p.evaluate(()=>__exile.p.bag.bread),12);
  assert.deepEqual(errors,[]);
  console.log(engine,width,'PASS');
}finally{await browser.close();}
