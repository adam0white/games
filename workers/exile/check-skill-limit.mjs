// Reproduce a returning traveller who kept gaining points after learning
// all 21 personal skills. Stage just one unspent point on loopback. Use
// ordinary buttons for the final purchase, Tree/List switch and save.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:1280,height:760},hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/exile/?debug=1&fixture=1&atlas=1&labRunSource=agent');
  const tap=selector=>page.locator('button'+selector+':visible').first().tap();
  const skills='#quick button[data-value="skills"]';
  const panel=page.locator('#panel');
  await tap('[data-do=new]');await tap('[data-do=title][data-value=world]');await tap('[data-do=begin]');
  await page.locator('#hud:visible').waitFor();
  await page.evaluate(async()=>{
    const {SKILLS,xpAt,gain}=await import('./frontier/progress.js');
    const {p}=__exile;
    p.skills=SKILLS.slice(0,-1).map(s=>s.id);
    p.xp=xpAt(22)-1;gain(p,1);
  });
  await page.locator(skills+'.skillHint').waitFor();
  await page.locator('#alert').filter({hasText:'Level 22'}).waitFor();
  await page.setViewportSize({width:320,height:568});
  await page.locator(skills).tap();
  await panel.getByRole('button',{name:/Learn Caravan master/}).tap();
  await panel.getByText(/All 21 skills learned/).first().waitFor();
  // Selecting the last row used to scroll the point balance and view
  // switch off the short screen, even though both were in the DOM.
  assert(await panel.locator('.planHead').evaluate(head=>{
    const r=head.getBoundingClientRect(),view=head.closest('.treeMap').getBoundingClientRect();
    return r.top>=view.top-1&&r.bottom<=view.bottom+1;
  }),'Keep mastery and Tree/List in view after the last purchase');
  await page.setViewportSize({width:1280,height:760});
  assert.equal(await panel.locator('.pointBadge,.myXp progress').count(),0);
  await tap('[data-value="learning|list"]');
  await panel.getByText(/All 21 skills learned/).first().waitFor();
  assert.doesNotMatch(await panel.innerText(),/unspent|next point|XP to finish/);
  await tap('[data-do=close]');
  await page.evaluate(async()=>{
    const {gain,xpAt}=await import('./frontier/progress.js');
    const {p}=__exile;
    gain(p,xpAt(28)-p.xp);
  });
  await page.waitForFunction(()=>__exile.p.skills.length===21);
  await page.waitForTimeout(520);
  assert.equal(await page.locator(skills+'.skillHint').count(),0);
  assert.match(await page.locator('#hud .who').innerText(),/Level 22/);
  assert.doesNotMatch(await page.locator('#alert').innerText(),/Level 28|Choose a talent/);
  await page.setViewportSize({width:320,height:568});
  await page.locator(skills).tap();
  await tap('[data-value="learning|tree"]');
  await panel.getByText(/All 21 skills learned/).first().waitFor();
  assert.equal(await panel.locator('.studyNode.known').count(),21);
  assert.equal(await panel.locator('.pointBadge').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-skills.png'});
  await tap('[data-do=close]');
  await tap('[data-do=panel][data-value=pause]');
  await tap('[data-do=exit]');
  await page.locator('[data-do=continue]:visible').first().waitFor();
  assert.doesNotMatch(await page.locator('#opening').innerText(),/Level 28/);
  await tap('[data-do=continue]');
  await page.locator('#hud:visible').waitFor();
  assert.equal(await page.evaluate(()=>__exile.p.skills.length),21);
  assert.equal(await page.locator(skills+'.skillHint').count(),0);
  // A survey receipt used to append the raw recovery milestone even
  // after the last point. Trigger the real instrument with the next XP.
  await page.evaluate(async()=>{
    const {PLACES}=await import('./frontier/valley.js');
    const {xpAt}=await import('./frontier/progress.js');
    const {p}=__exile;
    window.receipts=[];
    new MutationObserver(()=>window.receipts.push(document.getElementById('alert').textContent))
      .observe(document.getElementById('alert'),{childList:true,subtree:true,characterData:true});
    if(!p.visited.includes('summit'))p.visited.push('summit');
    Object.assign(p,{x:PLACES.summit.x,z:PLACES.summit.z,xp:xpAt(29)-1});
  });
  await page.waitForFunction(()=>__exile.choices.some(q=>q.kind==='survey'&&q.id==='summit'));
  const use=page.locator('button[data-do=use]:visible').first();
  for(let i=0;i<10&&!/Sight the bell/.test(await use.innerText());i++)await page.keyboard.press('q');
  assert.match(await use.innerText(),/Sight the bell/);
  await use.tap();
  await page.locator('#alert').filter({hasText:/Bell from Greyspine/}).waitFor();
  await page.waitForTimeout(260);
  const read=await page.evaluate(()=>({raw:__exile.p.banner?.title,same:__exile.p.xp===__exile.p.banner?.at,notices:window.receipts}));
  assert.ok(read.same,JSON.stringify(read));
  assert.equal(read.raw,'Level 29');
  assert.match(read.notices.join(' '),/Bell from Greyspine/);
  assert.doesNotMatch(read.notices.join(' '),/Level 29|Skills|Choose a talent/);
  assert.equal(await page.locator(skills+'.skillHint').count(),0);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS last purchase, surplus XP, 21 learned, Tree/List, reload and survey.');
}finally{await browser.close();}
