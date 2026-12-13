import {words as W} from './text.js';
// Browser-only assertion for the coordinator. Invoke in each state via
// (await import('./layout.js')).inspectLayout(). Restores the wallet scroll offset after testing every chip.
export function inspectLayout() {
  const check = (condition, area) => { if (!condition) throw Error('Layout: ' + area); };
  const faults=sheetFaults();
  check(!faults.length,faults.join(', '));
  if(document.getElementById('returnChart').open)return {summary:true};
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
    const cards=['rooms'].map(get).filter(visible);
    for(const card of cards){
      const r=card.getBoundingClientRect();
      inside(r,card.id);
      if(get('house').dataset.room==='bench')for(const prop of get('props').querySelectorAll('button'))
        if(visible(prop))check(r.top>=prop.getBoundingClientRect().bottom,card.id+' covers '+prop.id);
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
    const wallet=get('wallet');
    if(visible(wallet))add(wallet,wallet.getBoundingClientRect(),true);
    const controls=[...get('theatre').querySelectorAll('button,a,input')].filter(visible);
    const actions=controls.filter(el=>el.getAttribute('role')!=='status' && !el.closest('#travel'));
    if(closed)check(actions.length<=16,'house controls '+actions.length);
    for(const el of controls){
      const r=el.getBoundingClientRect();
      check(r.width>=43.99 && r.height>=43.99,el.id+' touch');
      check(el.matches('button,[role=button]') && (el.getAttribute('aria-label')||el.innerText.trim()),el.id+' button name');
      if(cards.some(card=>card.contains(el)) || wallet.contains(el))continue;
      add(el,r,true);
      if(el.disabled && el.getAttribute('role')==='status')continue;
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
      if(!el.closest('#travel,#liveHelper'))n+=(node.data.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)??[]).length;
      if(wallet.contains(el))continue;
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
  for(const id of ['begin','fresh','keepWay','finishBit','echo','lightWick','hangCloth','addSeats','maxLight','maxScreen','maxSeats','retry','go']) {
    const el=get(id);
    if(!el.getClientRects().length || inspecting || getComputedStyle(el).visibility==='hidden') continue;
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
    check(primary && primary[2]>=.4*card.width,'repeat slot');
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

// Use the same bounds and occlusion checks on DOMRects in Chromium and on
// the small-screen grid model in the Node regression suite.
export function boxFaults(bounds, entries) {
  const faults=[], controls=[];
  for(const {name,control,label,box:r} of entries){
    if(r.left<bounds.left-1 || r.right>bounds.right+1 || r.top<bounds.top-1 || r.bottom>bounds.bottom+1)
      faults.push(name+' clipped');
    if(!control)continue;
    if(!label?.trim())faults.push(name+' blank');
    if(r.right-r.left<43.99 || r.bottom-r.top<43.99)faults.push(name+' too small');
    for(const [id,b] of controls)if(Math.min(r.right,b.right)>Math.max(r.left,b.left)+.5 &&
      Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)+.5)faults.push(name+' overlaps '+id);
    controls.push([name,r]);
  }
  return faults;
}
export const sheets={
  rooms:['sheetHead quote','contents','roomFoot'],
  sheet:['prefHead','book preferences','prefFoot'],returnChart:['cameBack','summaryBody','summaryFoot'],
  card:['','resultBody','cardFoot']
};
// The whole decision fits without scrolling. Additional settings, pages
// and the rest of the horizontal collections stay reachable by scrolling.
const firstView={
  contents:'#roomPay,#company,#bench,#rigs,#partsActions,#partsActions button,#curtains,#audition,#ticket',
  shopBody:'#shopRows,#prices,#auto',
  preferences:'#reading,[data-setting=look],[data-setting=motion],[data-setting=sound]',
  book:'#bookPurpose,#bookPages > :first-child',
  summaryBody:':scope > :first-child, :scope > h3:first-of-type, :scope > div:nth-of-type(-n+3)',
  resultBody:'#headline,#earnings,#advice,#plot,#teachNow'
};
export function firstScreenFaults(bounds,entries){
  if(!entries.length)return ['missing decision'];
  return boxFaults(bounds,entries).map(error=>'first screen '+error);
}
// A sticky balance leaves the other five currencies in a horizontal strip.
// Check each actual touch target, including chips initially outside the clip.
function walletFaults(wallet){
  const errors=[], offset=wallet.scrollLeft, bounds=wallet.getBoundingClientRect();
  if(bounds.left<-.5 || bounds.right>innerWidth+.5 || bounds.top<-.5 || bounds.bottom>innerHeight+.5)
    errors.push('Wallet outside theatre');
  if(wallet.scrollWidth>wallet.clientWidth+1 && !['auto','scroll'].includes(getComputedStyle(wallet).overflowX))
    errors.push('Wallet cannot scroll');
  try{
    for(const b of wallet.children){
      if(!b.getClientRects().length)continue;
      const name=b.getAttribute('aria-label');
      wallet.scrollLeft+=b.getBoundingClientRect().right-bounds.right;
      const r=b.getBoundingClientRect(), left=b===wallet.firstElementChild?bounds.left:wallet.firstElementChild.getBoundingClientRect().right;
      if(r.left<left-1 || r.right>bounds.right+1 || r.top<bounds.top-1 || r.bottom>bounds.bottom+1 ||
         r.width<43.99 || r.height<43.99 || b.scrollHeight>b.clientHeight+1 || b.scrollWidth>b.clientWidth+1)
        errors.push('Wallet clipped '+name);
      if(!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))errors.push('Wallet covered '+name);
    }
  }finally{wallet.scrollLeft=offset;}
  return errors;
}
export function sheetFaults(){
  const errors=[],visible=e=>e?.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
  const entry=e=>({name:e.id||e.parentElement.id,control:e.matches('button,select'),label:e.matches('select')?e.selectedOptions[0]?.textContent:e.innerText,box:e.getBoundingClientRect()});
  const modal=document.querySelector('dialog[open]');
  const prefs=document.getElementById('preferences'), wallet=document.getElementById('wallet');
  if(!modal && visible(wallet) && document.getElementById('theatre').dataset.house==='stage' &&
     document.getElementById('paper').hidden)errors.push(...walletFaults(wallet));
  if(visible(prefs) && innerWidth===414 && innerHeight===725 && prefs.scrollHeight>prefs.clientHeight+1)
    errors.push('Settings scrolls at 414 × 725');
  for(const b of document.querySelectorAll('button[data-to]:enabled,#landing button')){
    if(modal || !visible(b))continue;
    const r=b.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if(!b.contains(hit) || getComputedStyle(b).pointerEvents==='none')errors.push(b.id+' unreachable');
    if(r.height<43.99||r.width<43.99)errors.push(b.id+' small');
    if(b.scrollHeight>b.clientHeight+1 || b.scrollWidth>b.clientWidth+1)errors.push(b.id+' clipped');
  }
  const get=id=>document.getElementById(id);
  const rect=id=>get(id).getBoundingClientRect();
  const surface=get('stage'), scene=surface.dataset.scene, film=surface.querySelector('canvas');
  const separate=(x,y)=>{
    if(!visible(get(x)) || !visible(get(y)))return;
    const a=rect(x),b=rect(y);
    if(a.right>b.left+.5 && b.right>a.left+.5 && a.bottom>b.top+.5 && b.bottom>a.top+.5)
      errors.push(x+' overlaps '+y);
  };
  if(!modal && scene==='house' && visible(get('travel')) && get('paper').hidden){
    if(visible(get('rooms')))separate('travel','rooms');
    const primary=[...document.querySelectorAll('#landing button.primary:enabled,#roomFoot button.primary:enabled')].filter(visible);
    if(primary.length!==1)errors.push('primary action count '+primary.length);
    const buttons=[...get('travel').querySelectorAll('button')];
    for(const b of buttons){
      if(!/\p{L}/u.test(b.innerText))errors.push('unnamed stop '+b.dataset.stop);
      if(b.dataset.locked==='yes' && (b.innerText===W.lock || !/\s/.test(b.innerText.trim())))
        errors.push('missing lock condition '+b.dataset.stop);
    }
    if(buttons.length>14 || get('marks').querySelectorAll('[aria-current=step]').length!==1)
      errors.push('bad strip state');
    if(visible(get('liveHelper'))){
      for(const id of ['climb','travel','places','wicks','seats'])separate('liveHelper',id);
      const helper=rect('liveHelper');
      if(helper.left<0 || helper.right>innerWidth || helper.height>46)errors.push('helper attribution clipped');
    }
    const fixed=[...buttons,get('location'),get('wallet'),get('settings'),get('climb'),
      ...document.querySelectorAll('#places button,#props button,#tryPart,#playNext,#moonTale')].filter(visible);
    const bounds={left:0,top:0,right:innerWidth,bottom:innerHeight};
    errors.push(...boxFaults(bounds,fixed.map(el=>({...entry(el),control:true,
      label:el.getAttribute('aria-label')||el.innerText||el.id,name:el.id||el.dataset.stop}))));
    for(const el of fixed){
      if(el!==wallet && (el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1))
        errors.push((el.id||el.dataset.stop)+' cropped');
      if(el.matches('button:enabled')){
        const b=el.getBoundingClientRect();
        if(!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))errors.push((el.id||el.dataset.stop)+' covered');
      }
    }
    if(get('theatre').dataset.moving==='slide'){
      const [a,b]=[rect('stage'),rect('neighbour')].sort((a,b)=>a.x-b.x);
      if(Math.abs(a.right-b.left)>1 || a.top!==b.top || a.bottom!==b.bottom ||
        a.left>0 || b.right<innerWidth || a.width!==b.width || a.top<0 || a.bottom>innerHeight)
        errors.push('swipe seam or clipped film');
    }
  }
  if(get('returnChart').open && (visible(get('ticket')) || visible(get('rooms'))))
    errors.push('reset sheet behind receipt');
  if(!modal && scene==='house' && get('paper').hidden){
    const notices=['undoBuy','discovery','earlyReturn','banner','sale','alert','flourish','bravo'];
    for(const toast of notices.map(get).filter(visible)){
      if(toast.scrollHeight>toast.clientHeight+1 || toast.scrollWidth>toast.clientWidth+1)
        errors.push(toast.id+' cropped notice');
    }
    for(const [i,id] of notices.entries())for(const other of [
      'climb','travel','wallet','settings','places','playNext','moonTale','tryPart',...notices.slice(0,i)
    ])separate(id,other);
  }
  if(get('returnChart').open && !get('paper').hidden)errors.push('two reset modals');
  if(!modal && get('paper').hidden && get('inspection').hidden){
    separate('replaySpeed','payoff');
    separate('bankGuide','part');
    if(scene==='play'){
      const cutoff=innerHeight-Math.min(150,innerHeight*150/725);
      const walker=document.createTreeWalker(get('theatre'),NodeFilter.SHOW_TEXT);
      for(let n;n=walker.nextNode();){
        if(!n.data.trim() || !visible(n.parentElement) || n.parentElement.closest('#caption,[hidden]'))continue;
        const r=document.createRange();r.selectNodeContents(n);
        if([...r.getClientRects()].some(b=>b.bottom>cutoff+.5 && b.top<innerHeight))
          errors.push('thumb zone text '+n.parentElement.id);
      }
      if(globalThis.foxThumbText?.size)errors.push('canvas text in thumb zone '+[...globalThis.foxThumbText].join(', '));
      for(const id of ['settings','threadButton','flourish','banner','sale','undoBuy','discovery','alert','earlyReturn'])
        if(visible(get(id)))errors.push('interrupts play '+id);
      for(const id of ['pauseTake','skip','bank','showFlight']){
        for(const cue of ['line','moveCue','playStatus'])separate(cue,id);
        if(visible(get(id)) && rect(id).bottom>cutoff)errors.push('control in thumb zone '+id);
      }
      const cues=[get('line'),get('moveCue')].filter(visible);
      if(cues.length>1)errors.push('two instructions');
      for(const el of [...cues,get('playStatus')].filter(visible)){
        const r=el.getBoundingClientRect();
        if(!surface.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          errors.push(el.id+' catches input');
        if(el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1)errors.push(el.id+' text clipped');
      }
      for(const x of [.1,.5,.9])if(!surface.contains(document.elementFromPoint(x*innerWidth,(innerHeight+cutoff)/2)))
        errors.push('thumb input blocked at '+x);
    }
    if(scene==='card' && visible(get('card'))){
      const card=get('card'), children=[...card.querySelectorAll('*')].filter(visible);
      const rows=[...get('resultBody').children].filter(visible).length+
        new Set([...get('cardFoot').children].filter(visible).map(el=>Math.round(el.getBoundingClientRect().top))).size;
      if(rows>6)errors.push('result rows '+rows);
      for(const el of children){
        errors.push(...boxFaults(rect('card'),[entry(el)]));
        if(el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)errors.push((el.id||el.tagName)+' clipped');
      }
      for(const id of ['resultBody','cardFoot','scores','earnings','plot','headline']){
        const peers=[...get(id).children].filter(visible).map(entry);
        errors.push(...boxFaults(rect(id),peers));
        for(const [i,{name,box:a}] of peers.entries())for(const {name:other,box:b} of peers.slice(i+1)){
          if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+.5 &&
             Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.5)errors.push(name+' overlaps '+other);
        }
      }
      for(const id of ['wallet','propOrders','sale','undoBuy','flourish','banner','discovery','flight','earlyReturn'])
        if(visible(get(id)))errors.push('outside result '+id);
      const back=[get('go'),get('homeNow')].find(el=>visible(el) && !el.disabled && !el.classList.contains('primary') &&
        [W.goHome,W.backTitleShort].includes(el.textContent));
      if(!back)errors.push('missing way back');
    }
    const row=get('pupils');
    if(visible(row) && row.scrollWidth>row.clientWidth+1){
      if(!visible(get('pupilScroll')) || !get('pupilScroll').textContent)errors.push('missing helper scroll hint');
      else errors.push(...firstScreenFaults(rect('contents'),[entry(get('pupilScroll'))]));
      const left=row.scrollLeft;
      row.scrollLeft=row.scrollWidth;
      const last=row.lastElementChild.getBoundingClientRect();
      if(last.right>rect('pupils').right+1)errors.push('last helper unreachable');
      row.scrollLeft=left;
    }
  }
  const active=modal || ['paper','inspection','rooms','card','title','landing'].map(get).find(visible);
  if(active){
    const buttons=[...active.querySelectorAll('button')].filter(visible);
    const gold=buttons.filter(el=>getComputedStyle(el).backgroundColor==='rgb(255, 208, 120)');
    if(buttons.some(el=>el.classList.contains('primary')!==gold.includes(el)))errors.push(active.id+' wrong gold style');
    if(gold.length!==1)errors.push(active.id+' primary count '+gold.length);
    if(active.id==='rooms' && visible(get('reset')) && !get('reset').disabled && gold[0]!==get('reset'))errors.push('reset not primary');
    if(active.id==='landing' && visible(get('playNext')) && gold[0]!==get('playNext'))errors.push('Show not primary');
  }
  const rate=document.getElementById('flowRate');
  if(visible(rate) && rate.scrollWidth>rate.parentElement.clientWidth+1)errors.push('Rate outside wallet');
  for(const id of ['line','bankGuide','climb','payout']){
    const el=document.getElementById(id);
    if(!visible(el) || !el.textContent)continue;
    if(el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1)errors.push(id+' clipped');
    if(id!=='line')continue;
    const r=el.getBoundingClientRect();
    for(const name of ['threadButton','exitScene','settings']){
      const key=document.getElementById(name);
      if(!visible(key))continue;
      const b=key.getBoundingClientRect();
      if(r.right>b.left && b.right>r.left && r.top<b.bottom && b.top<r.bottom)errors.push(id+' under '+name);
    }
  }
  for(const meter of document.querySelectorAll('#scores [role=meter]')){
    if(!visible(meter))continue;
    const track=meter.querySelector('i');
    if(!visible(track) || track.offsetHeight<4 || track.offsetWidth<40)
      errors.push(meter.innerText+' missing meter');
  }
  for(const [name,groups] of Object.entries(sheets)){
    const sheet=document.getElementById(name);
    if(!visible(sheet))continue;
    // A picture can be inside the sheet and still float over its title.
    for(const canvas of sheet.querySelectorAll('canvas')){
      if(!visible(canvas))continue;
      const owner=canvas.parentElement;
      const label=canvas.id||owner.id||owner.dataset.ticket||name;
      errors.push(...boxFaults(owner.getBoundingClientRect(),[{...entry(canvas),name:label+' canvas'}]));
    }
    const frame=entry(sheet), parts=[];
    errors.push(...boxFaults({left:0,top:0,right:innerWidth,bottom:innerHeight},[frame]));
    for(const [i,ids] of groups.entries()){
      if(!ids)continue;
      const part=ids.split(' ').map(id=>document.getElementById(id)).find(visible);
      if(!part){errors.push(name+' missing track '+i);continue;}
      const b=entry(part),bounds={...b.box.toJSON()};
      if(parts.length && parts.at(-1).box.bottom>b.box.top+1)errors.push(part.id+' overlaps previous track');
      parts.push(b);
      if(i===1){
        if(name!=='card' && !['scroll','auto'].includes(getComputedStyle(part).overflowY))errors.push(part.id+' cannot scroll');
        if(firstView[part.id]){
          const needed=[...part.querySelectorAll(firstView[part.id])].filter(visible);
          // Dedicated screens keep the full decision above the fold. The
          // recovery note and standing order scroll below on short phones.
          if(part.id==='contents' && visible(get('roomExtras')) &&
            (!get('house').dataset.destination || innerHeight>=670))needed.push(get('roomExtras'));
          errors.push(...firstScreenFaults(b.box,needed.map(entry)));
        }
        bounds.top-=part.scrollTop;
        bounds.bottom=bounds.top+part.scrollHeight;
      }
      if(part.scrollWidth>part.clientWidth+1)errors.push(part.id+' horizontal overflow');
      const children=[...part.querySelectorAll('*')].filter(e=>visible(e)&&!e.matches('svg *'));
      const controls=children.filter(e=>e.matches('button,select'));
      const actions=controls.filter(el=>!el.disabled);
      if(i===2 && (actions.length<1 || actions.length>(name==='card'?3:2)))errors.push(name+' pinned commands '+actions.length);
      for(const el of controls)if(/^(more|less|details)$/i.test(el.innerText.trim()) ||
        /^(more|less|details)$/i.test(el.getAttribute('aria-label')))errors.push(name+' disclosure');
      const strip='#pupils,#oldTellings';
      // The strip itself must fit. Its items must fit the full scroll
      // extent horizontally and the visible strip height vertically.
      errors.push(...boxFaults(bounds,children.filter(e=>!e.parentElement.closest(strip)).map(entry)));
      for(const row of children.filter(e=>e.matches(strip))){
        const rect=row.getBoundingClientRect(),left=rect.left-row.scrollLeft;
        if(row.scrollWidth>row.clientWidth && !['auto','scroll'].includes(getComputedStyle(row).overflowX))
          errors.push(row.id+' cannot scroll');
        errors.push(...boxFaults({left,right:left+row.scrollWidth,top:rect.top,bottom:rect.top+row.clientHeight},
          children.filter(e=>row!==e && row.contains(e)).map(entry)));
      }
      for(const el of children)if(el.matches('button') && (el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1))
        errors.push((el.id||part.id)+' cropped label');
    }
    errors.push(...boxFaults(frame.box,parts));
  }
  return errors;
}

export function contrast(a,b){
  const lum=c=>{
    const rgb=c.startsWith('#')?c.slice(1).match(/../g).map(n=>parseInt(n,16)):c.match(/[\d.]+/g).map(Number);
    const [r,g,b]=rgb.map(x=>x/255<=.04045?x/3294.6:((x/255+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  const x=lum(a),y=lum(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
