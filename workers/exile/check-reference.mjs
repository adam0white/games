// A traveller at the last branch must be able to read and act on a new
// selection without losing the branch. Inspect pixels in both scroll areas.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch();
try{
  for(const [width,height,scale] of [[1280,660,1],[844,390,1],[740,360,1.18],[568,320,1],[390,844,1.18],[320,568,1.18],[1440,900,1]]){
    const touch=width<=740;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
    const press=b=>touch?b.tap():b.click();
    const shot=tag=>process.env.SHOTS&&page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+width+'-'+tag+'.png'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
      r.continue():r.fulfill({status:204}));
    await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
    await page.locator('button[data-do=new]:visible').first().click();
    await page.locator('button[data-do=title][data-value=world]').click();
    await page.fill('#seed','2');
    await page.locator('button[data-do=begin]').click();
    await page.evaluate(s=>document.documentElement.style.setProperty('--text',s),String(scale));
    await press(page.locator('#quick [data-value=skills]'));
    const panel=page.locator('#panel');
    const layout=()=>panel.evaluate(panel=>{
      const box=el=>el.getBoundingClientRect();
      const bounds=panel.querySelector('.scroll'),tree=panel.querySelector('.treeMap'),card=panel.querySelector('.studyCard');
      const selected=tree.querySelector('.studyNode[aria-pressed=true]');
      const h=card.querySelector('h2');
      const inside=(el,parent)=>box(el).top>=box(parent).top-1&&box(el).bottom<=box(parent).bottom+1;
      return {
        title:h.innerText,readable:inside(h,bounds)&&inside(h,card),
        selected:inside(selected,bounds)&&inside(selected,tree),
        tree:Math.round(box(tree).y),detail:Math.round(box(card).y),
        left:Math.round(tree.scrollTop),right:Math.round(card.scrollTop),
        widths:[bounds,tree,card].map(n=>n.scrollWidth-n.clientWidth),
        heights:[bounds,tree,card].map(n=>[n.clientHeight,n.scrollHeight]),
      };
    });
    if(width===320||width===844){
      await press(panel.locator('.studyNode[data-value=rider]'));
      const terms=await panel.locator('.studyCard').evaluate(card=>{
        const rows=[...card.querySelectorAll('.planCost')],box=card.getBoundingClientRect();
        return rows.filter(n=>n.getBoundingClientRect().top>=box.top&&n.getBoundingClientRect().bottom<=box.bottom)
          .map(n=>n.innerText).join(' ');
      });
      assert.match(terms,/2 points.*71 XP/);
      assert.match(terms,/Walk or ride · 0 of 90 min/);
      const bar=panel.locator('.studyCard progress');
      assert.deepEqual(await bar.evaluate(n=>[n.value,n.max]),[0,90]);
      assert.match(await bar.getAttribute('aria-label'),/Horse whisperer.*in-game minutes/i);
    }
    const last=panel.locator('.studyNode').last();
    await last.scrollIntoViewIfNeeded();
    await press(last);
    const bottom=await layout();console.log(engine,width,'skills',JSON.stringify(bottom));
    await shot('skills');
    assert.ok(bottom.readable&&bottom.selected,'last skill or its description went off screen');
    assert.ok(bottom.widths.every(delta=>delta<=1),'no sideways pan');
    const tab=panel.locator('[data-do=panel][data-value=tech]:visible').first();
    await press(tab);
    await press(panel.locator('.studyNode[data-value=steel]'));
    const start=await layout();
    await shot('metal');
    assert.match(start.title,/steel/i);
    assert.ok(start.readable&&start.selected,JSON.stringify(start));
    await panel.locator('.studyTotal').scrollIntoViewIfNeeded();
    const rolled=await layout();
    assert.equal(rolled.left,start.left);
    assert.equal(rolled.tree,start.tree);
    assert.equal(rolled.detail,start.detail);
    if(start.heights[2][1]>start.heights[2][0]+8)assert.ok(rolled.right>0);
    await press(last);
    const end=await layout();console.log(engine,width,'inventions',JSON.stringify(end));
    await shot('last');
    assert.ok(end.readable&&end.selected,'last invention or its description went off screen');
    assert.equal(end.right,0);
    assert.ok(end.widths.every(delta=>delta<=1),'no sideways pan');
    await press(panel.locator('.folioNav [data-value=pack]'));
    await press(panel.locator('[data-value="packView|list"]'));
    const goods=panel.locator('.supplies [data-do=item]');
    const lastKey=await goods.last().getAttribute('data-value');
    await press(goods.last());await shot('pack');
    const itemState=()=>panel.evaluate(node=>{
      const rect=n=>n.getBoundingClientRect(),holder=node.querySelector('.scroll');
      const left=node.querySelector('.supplies'),right=node.querySelector('.packItem'),title=right.querySelector('h3');
      const pick=left.querySelector('[aria-pressed=true]');
      const see=(n,p)=>rect(n).top>=rect(p).top-1&&rect(n).bottom<=rect(p).bottom+1;
      return {key:pick.dataset.value,inView:see(pick,holder)&&see(title,holder)&&see(title,right),
        columns:[holder,left,right].map(el=>el.scrollWidth-el.clientWidth),
        panel:holder.scrollTop,left:left.scrollTop,right:right.scrollTop};
    });
    const slot=await itemState();
    assert.equal(slot.key,lastKey);
    assert.ok(slot.inView,JSON.stringify(slot));
    assert.ok(slot.columns.every(d=>d<=1));
    await panel.locator('.packItem .small').last().scrollIntoViewIfNeeded();
    const bottomItem=await itemState();
    assert.equal(bottomItem.panel,slot.panel);
    assert.equal(bottomItem.left,slot.left);
    await press(goods.first());
    assert.equal((await itemState()).right,0);
    await press(panel.locator('.subTabs [data-value=craft]'));
    await press(panel.locator('[data-do=goods][data-value=supply]'));
    const recipe=panel.locator('.recipeGrid .entry').filter({hasText:'Make medicine'}).first();
    await recipe.scrollIntoViewIfNeeded();
    assert.match(await recipe.innerText(),/Makes 1 medicine · 1 in pack/);
    assert.match(await recipe.innerText(),/2 [Yy]arrow · Have 1/);
    assert.ok(await recipe.locator('.tokens .short').count());
    await shot('craft');
    if(width===320){
      const skills=panel.locator('.folioNav [data-value=skills]'),card=panel.locator('#studyCard');
      const learn=card.locator('.learnAction'),known=card.locator('.already');
      await press(skills);await press(tab);
      // Put only the top edge of a real learning button on screen.
      await press(panel.locator('.studyNode[data-value=steel]'));
      const tap=await learn.evaluate(button=>{
        const panel=button.closest('#studyCard'),bottom=panel.getBoundingClientRect().bottom;
        panel.scrollTop+=button.getBoundingClientRect().top-bottom+10;
        const r=button.getBoundingClientRect();
        if(r.top>=bottom||r.bottom<=bottom)throw Error('Learning cost was not clipped');
        return [r.left+r.width/2,bottom-5];
      });
      await page.touchscreen.tap(...tap);
      await page.locator('#alert').filter({hasText:'Check the cost'}).waitFor();
      assert.deepEqual(await page.evaluate(()=>__exile.w.tech),[]);
      await press(panel.locator('.studyNode[data-value=kiln]'));
      await press(learn);await known.waitFor();
      await press(skills);await press(tab);
      const start=await layout();
      assert.equal(start.title,'Ropewalk');
      assert.ok(start.selected&&start.readable);
      assert.match(await learn.innerText(),/Spend 3 barley · 1 wool/);
      await shot('learn');await press(learn);await known.waitFor();
      const after=await layout();
      assert.equal(after.title,'Ropewalk');
      assert.equal(after.left,start.left);
      await shot('learned');
      // The recipe replaces Learn under the finger. Use a deliberate tap.
      await page.waitForTimeout(380);
      await press(card.locator('[data-do=recipeLink][data-value=rope]'));
      const rope=panel.locator('.recipeGrid .entry').first();
      assert.match(await rope.innerText(),/Makes 3 rope · 0 in pack/);
      assert.match(await rope.innerText(),/2 [Bb]arley · Have 0/);
      assert.match(await rope.innerText(),/1 [Ww]ool · Have 0/);
      assert.ok(await rope.locator('[data-do=act]').isDisabled());
      await press(skills);
      assert.match(await learn.innerText(),/Learn Gleaner · 1 point/);
      await press(learn);await known.waitFor();
      assert.equal((await layout()).title,'Gleaner');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();}
