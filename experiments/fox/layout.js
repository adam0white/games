// Browser-only assertion for the coordinator. Invoke in each state via
// (await import('./layout.js')).inspectLayout(). No mutation or network.
export function inspectLayout() {
  const check = (condition, area) => { if (!condition) throw Error('Layout: ' + area); };
  const get = id => document.getElementById(id);
  const root = document.querySelector('main').getBoundingClientRect();
  const cap = get('progress').getBoundingClientRect();
  const safe = get('settings').getBoundingClientRect().top;
  const stage = get('stage').dataset.scene;
  const inspecting = !get('inspection').hidden;
  const boxes = {};
  if (!get('paper').hidden || get('sheet').open) {
    const reading=!get('unfold').hidden;
    const id=get('sheet').open ? 'back' : reading ? 'unfold' : 'spot';
    const control=get(id), rect=control.getBoundingClientRect();
    check(rect.width>=44 && rect.height>=44,id+' hit area');
    check(rect.left>=-.5 && rect.right<=root.right+.5 && rect.top>=-.5 && rect.bottom<=root.bottom+.5,id+' bounds');
    check(control.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)),id+' covered');
    if(!get('paper').hidden) {
      check(get('theatre').inert && get('spot').hidden===reading,'paper layers');
      check(get('guideHand').hidden===reading,'hand');
      if(reading) check(control.scrollHeight<=control.clientHeight+1 && control.scrollWidth<=control.clientWidth+1,'card clipped');
    }
    if(!get('book').hidden) for(const item of get('book').children)
      check(item.scrollWidth<=item.clientWidth+1,item.dataset.page+' clipped');
    return {[id]:[rect.x,rect.y,rect.width,rect.height]};
  }
  if (stage==='house' && !inspecting) {
    const film=get('stage').querySelector('canvas').getBoundingClientRect();
    const era=get('theatre').dataset.era;
    const later=era!=='home';
    check(film.height>=root.height*(get('theatre').dataset.house==='opened'?.45:({home:.45,tour:.5,school:1/3,late:.23}[era]))-.01,'stage height');
    const closed=get('theatre').dataset.house==='stage';
    const inside=(r,name)=>{
      check(r.left>=root.left-.5 && r.right<=root.right+.5 && r.top>=root.top-.5 &&
        r.bottom<=root.bottom+.5,name+' outside theatre');
    };
    inside(film,'stage');
    const visible=el=>el.getClientRects().length && getComputedStyle(el).visibility!=='hidden';
    const cards=['rooms','pocket'].map(get).filter(visible);
    for(const card of cards){
      const r=card.getBoundingClientRect();
      inside(r,card.id);
      if(get('house').dataset.room!=='ticket')check(r.top>=film.bottom,card.id+' covers the projection');
      check(card.scrollWidth<=card.clientWidth+1,card.id+' horizontal clipping');
    }
    const entries=[];
    const add=(el,r,control)=>{
      const name=el.id||el.parentElement.id;
      inside(r,name);
      for(const b of entries){
        if((control && el.contains(b.el)) || (b.control && b.el.contains(el)))continue;
        if(r.right<=b.r.left+.5||r.left>=b.r.right-.5||r.bottom<=b.r.top+.5||r.top>=b.r.bottom-.5)continue;
        check(false,name+' overlaps '+b.name);
      }
      entries.push({el,r,control,name});
    };
    const controls=[...get('theatre').querySelectorAll('button,a,input')].filter(visible);
    if(closed)check(controls.length<=16,'house controls '+controls.length);
    for(const el of controls){
      const r=el.getBoundingClientRect();
      check(r.width>=43.99 && r.height>=43.99,el.id+' touch');
      check(el.matches('button,[role=button]') && (el.getAttribute('aria-label')||el.innerText.trim()),el.id+' button name');
      if(cards.some(card=>card.contains(el)))continue;
      add(el,r,true);
      check(el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),el.id+' covered');
      boxes[el.id]=[r.x,r.y,r.width,r.height];
    }
    const walker=document.createTreeWalker(get('theatre'),NodeFilter.SHOW_TEXT);
    let n=0;
    for(let node;node=walker.nextNode();){
      const el=node.parentElement;
      if(!node.data.trim() || !visible(el) || el.closest('#caption,svg,canvas'))continue;
      check(parseFloat(getComputedStyle(el).fontSize)>=13,el.id+' type');
      if(cards.some(card=>card.contains(el)))continue;
      n+=(node.data.match(/[\p{Letter}\d]+(?:[.’']\w+)*/gu)??[]).length;
      const range=document.createRange();
      range.selectNodeContents(node);
      for(const r of range.getClientRects())if(r.width>0)add(el,r,false);
    }
    if(closed)check(n<=(later?42:34),'house words '+n);
    check(document.documentElement.scrollHeight<=root.height+1,'page scroll');
    return {...boxes,words:n,stageHeight:film.height};
  }
  for (const el of document.querySelectorAll(
    '#progress, #thread, #saved, #progress [id], #thread [id], #rail button, #map button, #rail canvas, #inheritance, #habit, #profit, #payoff'
  )) {
    if (!el.getClientRects().length || el.id === 'profit' && !el.textContent) continue;
    const id = el.id || el.dataset.stage || el.closest('button')?.dataset.stage + 'Thumb';
    const r = el.getBoundingClientRect();
    const inRail = el.closest('#rail');
    const control = el.matches('button');
    boxes[id] = [r.x, r.y, r.width, r.height];
    check(r.width > 0 && r.height > 0, id);
    if (control) check(r.width >= 44 && r.height >= 44, id + ' touch');
    if (el.closest('#map') && control) {
      const box = get('map').getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) continue;
    }
    if (inRail && control) {
      for (const label of el.querySelectorAll('span'))
        check(label.scrollWidth <= label.clientWidth + 1 && label.scrollWidth <= r.width + .5 && label.scrollHeight <= (el.dataset.stage==='curtain'? 42 : 17), id + ' label');
      const scroll = get('scroll'), box = scroll.getBoundingClientRect();
      if (el.getAttribute('aria-current') === 'step' && scroll.scrollWidth > scroll.clientWidth && !inspecting)
        check(Math.abs((r.left + r.right - box.left - box.right) / 2) <= 1, id + ' centre on entry');
      if (r.left < box.left - .5 || r.right > box.right + .5) continue;
    }
    if (inRail && (r.left < 0 || r.right > root.width)) {
      check(root.width < 404 && get('scroll').scrollWidth >= 396, id + ' pan');
      continue;
    }
    check(r.left >= -0.5 && r.right <= root.right + 0.5, id + ' width');
    check(r.top >= (el.id === 'progress' ? 0 : safe) && r.bottom <= root.bottom + 0.5, id + ' height');
    if (control && !el.inert) {
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      check(el.contains(top), id + ' covered');
    }
    if (['goal','saved','meter','nextProp','connection','keep','lose','since','opens','where','from','value',
      'habit','profit','threadButton','inheritance','returnControls'].includes(id)) {
      check(el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1, id + ' clipping');
      if (id === 'goal') check(r.height <= parseFloat(getComputedStyle(el).lineHeight) * 2 + 1, 'goal wrap');
      if (id === 'since') check(r.height <= parseFloat(getComputedStyle(el).fontSize) * (el.textContent.includes('\n') ? 4.8 : 1.6) + 12, 'since wrap');
    }
  }
  for(const id of ['begin','fresh','showWay','keepWay','closePay','finishBit','echo','lightWick','hangCloth','addSeats','maxLight','maxScreen','maxSeats','retry','go','slower']) {
    const el=get(id);
    if(!el.getClientRects().length || inspecting) continue;
    const r=el.getBoundingClientRect();
    boxes[id]=[r.x,r.y,r.width,r.height];
    check(r.left>=-.5 && r.right<=root.right+.5 && r.top>=0 && r.bottom<=root.bottom+.5,id+' bounds');
    check(el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),id+' covered');
  }
  if (boxes.saved && boxes.nextProp)
    check(boxes.saved[0]>=boxes.nextProp[0]+boxes.nextProp[2] || boxes.saved[1]>=boxes.nextProp[1]+boxes.nextProp[3],'saved over price');
  if (boxes.meter && boxes.nextProp)
    check(boxes.meter[0]+boxes.meter[2]<=boxes.nextProp[0]+.5,'price over earnings');
  if (stage==='return' && !inspecting && boxes.thread)
    check(get('bill').getBoundingClientRect().top>=boxes.thread[1]+boxes.thread[3],'logo behind thread');
  if(stage==='play' && !inspecting){
    const surface=get('stage'),bounds=surface.getBoundingClientRect();
    for(const id of ['tip','line','remaining','inheritance','bankGuide','caption']){
      const el=get(id),r=el.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      check(getComputedStyle(el).pointerEvents==='none',id+' intercepts touches');
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(y>bounds.top && y<bounds.bottom && x>=bounds.left && x<=bounds.right)
        check(surface.contains(document.elementFromPoint(x,y)),id+' drag misses stage');
    }
  }
  if (stage==='card' && !inspecting) {
    const card=get('card').getBoundingClientRect();
    const primary=get('retry').hidden?boxes.go:boxes.retry;
    check(primary && primary[0]+primary[2]<=card.left+card.width/2,'repeat slot');
  }
  if (!get('progress').hidden) {
  const compact = !get('wallet').hidden || get('goal').hidden || get('counter').dataset.learning==='yes';
  check(document.querySelectorAll('#goal').length === 1 && (compact || boxes.goal), 'one goal');
  if (!compact) {
  if (boxes.meter) check(boxes.goal[1] >= boxes.meter[1] + boxes.meter[3] - 1, 'goal below rate');
  check(boxes.goal[1] + boxes.goal[3] <= cap.bottom, 'goal in header');
  }
  if (+get('stage').dataset.played<2) check(!boxes.thread && !boxes.threadButton, 'single role');
  else if ((!compact && stage === 'house') || stage === 'return' || inspecting)
    check(boxes.thread && get('rail').querySelectorAll('button').length === Number(get('rail').style.getPropertyValue('--stages')), 'strip missing');
  if (!compact && stage === 'house' && !inspecting) {
    check(get('thread').getBoundingClientRect().bottom <= get('house').getBoundingClientRect().top + 1, 'house');
  }
  if (inspecting) {
    check(boxes.resume && (get('opens').hidden || boxes.opens) && boxes.where && boxes.map, 'inspector');
    check(boxes.thread[1] >= cap.bottom - .5, 'goal visible');
    check(boxes.map[1] + boxes.map[3] <= boxes.resume[1], 'fixed close');
  }
  }
  for (const el of document.querySelectorAll('button, a, input, #sheet, main *')) {
    if (!el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (el.matches('button,a,input')) check(r.width >= 43.99 && r.height >= 43.99, el.id + ' touch');
    if (root.width <= 540 && el.textContent && !el.children.length)
      check(parseFloat(getComputedStyle(el).fontSize) >= 13, el.id + ' type');
  }
  if (stage === 'replay') check(boxes.habit && boxes.payoff, 'copy');
  check(document.documentElement.scrollHeight <= root.height + 1, 'page scroll');
  return boxes;
}
