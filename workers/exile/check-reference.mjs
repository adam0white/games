// A traveller at the last branch must be able to read and act on a new
// selection without losing the branch. Inspect pixels in both scroll areas.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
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
    // Check whole words even below the scroll boundary. A button can fit
    // and still put the last letter of Rigging on its own line.
    const wholeWords=async()=>{
      const broken=await panel.locator('.studyNode [data-plain]').evaluateAll(labels=>labels.flatMap(label=>{
        const line=parseFloat(getComputedStyle(label).lineHeight),range=document.createRange();
        const node=label.firstChild,parts=[];
        for(const word of node.data.matchAll(/\S+/g)){
          range.setStart(node,word.index);range.setEnd(node,word.index+word[0].length);
          if(range.getBoundingClientRect().height>line*1.5)parts.push(word[0]);
        }
        return parts;
      }));
      assert.deepEqual(broken,[],engine+' '+width+'px · word split in a learning path');
    };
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
    await wholeWords();
    if(width===1280){
      const stone=panel.locator('.studyNode[data-value=mason]');
      await stone.press('Enter');
      assert.equal(await panel.locator('#studyCard:focus h2').count(),1,'Enter should focus the terms');
      assert.match(await panel.locator('#studyCard').getAttribute('aria-label'),/Stoneworker/);
      await page.keyboard.press('Shift+Tab');
      assert(await stone.evaluate(b=>document.activeElement===b),'return to Stoneworker');
      assert.deepEqual(await page.evaluate(()=>__exile.p.skills),[]);
    }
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
    if(width===1280){
      await panel.locator('.studyNode[data-value=kiln]').press('Space');
      assert.equal(await panel.locator('#studyCard:focus').count(),1);
      await page.keyboard.press('Tab');
      assert.equal(await panel.locator('#studyCard .learnAction:focus').count(),1,'one Tab to confirm');
      assert.deepEqual(await page.evaluate(()=>__exile.w.tech),[],'inspection never spends materials');
    }
    await press(panel.locator('.studyNode[data-value=steel]'));
    const start=await layout();
    await wholeWords();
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
      return {key:pick.dataset.value,inView:see(pick,left)&&see(pick,holder)&&see(title,holder)&&see(title,right),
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
    if(width===1280){
      await goods.first().press('Enter');
      assert.equal(await panel.locator('.packItem:focus').count(),1,'read the selected stack');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await goods.first().evaluate(b=>document.activeElement===b),true,'return to the same stack');
    }
    {
      await press(goods.last());
      await press(panel.locator('[data-value="packView|paid"]'));
      const paid=await itemState();
      assert.ok(paid.key===lastKey&&paid.inView,JSON.stringify(paid));
      await press(panel.locator('.supplies [data-value="grain"]'));
      const stack=panel.locator('.packItem');
      assert.match(await stack.locator('h3').innerText(),/Barley × 3/);
      assert.match(await stack.locator('[data-do=compare]').innerText(),/Prices\s+Local bid 1/);
      assert.equal(await stack.getByRole('button',{name:/Eat 1 barley/}).count(),1);
      assert.equal(await stack.getByRole('button',{name:/Feed horse/}).count(),1);
      const clipped=await panel.locator('.packItem .line button,.packTools button,.packTools select').evaluateAll(buttons=>buttons.filter(b=>{
        const item=b.closest('.packItem,.packTools').getBoundingClientRect(),r=b.getBoundingClientRect();
        return r.top<item.top-1||r.bottom>item.bottom+1||r.height<44||r.width<44||
          r.left<item.left-1||r.right>item.right+1||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }).map(b=>b.id||b.innerText||b.title));
      assert.deepEqual(clipped,[],'Keep price and use controls visible after selecting barley');
      const barley=await itemState();
      assert.ok(barley.inView&&barley.columns.every(d=>d<=1)&&barley.right===0,JSON.stringify(barley));
      await shot('barley');
      if(width===390||width===844){
        const horse=width===390;
        if(horse)await press(stack.getByRole('button',{name:/Feed horse/}));
        else await stack.getByRole('button',{name:/Eat 1 barley/}).press('Enter');
        await page.waitForFunction(()=>__exile.p.bag.grain===2);
        assert.equal(await page.evaluate(()=>Math.ceil(__exile.p.hunger)),horse?90:100);
        assert.match(await stack.locator('h3').innerText(),/Barley × 2/);
        if(!horse)assert.equal(await stack.evaluate(card=>document.activeElement===card),true,'read the changed stack');
      }else if(width===320){
        await press(stack.locator('[data-do=recipeLink][data-value=bread]'));
        await panel.locator('.recipeGrid [data-project=bread]').waitFor();
        assert.equal(await page.evaluate(()=>__exile.p.bag.grain),3,'inspecting a recipe spends no barley');
        await press(panel.locator('.subTabs [data-value=pack]'));
      }else if(width===740){
        await press(stack.locator('[data-do=compare]'));
        assert.equal(await panel.locator('#pricedGood').evaluate(b=>b.value),'grain');
        assert.match(await panel.locator('.localQuote').innerText(),/Sell 1/);
        assert.equal(await page.evaluate(()=>__exile.p.bag.grain),3,'reading prices spends no barley');
        await press(panel.locator('.folioNav [data-value=pack]'));
      }
    }
    await press(panel.locator('.subTabs [data-value=craft]'));
    await press(panel.locator('[data-do=goods][data-value=supply]'));
    await press(panel.locator('.toolRow[data-value=salve]'));
    const recipe=panel.locator('.recipeGrid .entry[data-project=salve]');
    await recipe.scrollIntoViewIfNeeded();
    assert.match(await recipe.innerText(),/Makes 1 medicine · 1 in pack/);
    assert.deepEqual(await recipe.locator('.materialCost .short td').allInnerTexts(),['1','2']);
    assert.match(await recipe.locator('.materialCost .short th').innerText(),/Yarrow/);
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
      assert.deepEqual(await rope.locator('.materialCost .short td').allInnerTexts(),['0','2','0','1']);
      assert.deepEqual(await rope.locator('.materialCost tbody th').allInnerTexts(),['Barley','Wool']);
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
