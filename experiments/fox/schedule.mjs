// Measure first appearances on the live page, independent of save flags.
// Tally every visible word and reading independently of the lesson list.
import assert from 'node:assert/strict';
import {words as W} from './text.js';
import {readPage} from './attention.mjs';

// readPage includes visible dynamic descendants, controls and canvas text.
// Also count generated labels and non-text instruments once per group.
export function rendered(get,labels,page=readPage(get,labels)){
  const ink=[];
  // Settings now has visible text. readPage counts it once.
  if(!get('wallet').hidden)for(const b of get('wallet').children)
    if(!b.hidden && b.dataset.word)ink.push(b.dataset.word);
  const visible=id=>!get('card').hidden && !get(id).hidden;
  const meters=visible('scores')?get('scores').children.filter(el=>el.getAttribute('role')==='meter'):[];
  const stairs=visible('payout') && get('payout').children.some(el=>el.children[0]?.className==='steps');
  const pictures=meters.length+Number(stairs)+Number(visible('plot'));
  return {words:page.words+ink.reduce((n,s)=>n+(s?.match(/[\p{Letter}\d]+/gu)?.length??0),0),
    // Count one balance button, not the same button plus its two spans.
    elements:page.n+pictures-(get('wallet').hidden?0:get('wallet').children.filter(b=>!b.hidden).reduce((a,b)=>a+b.children.filter(c=>!c.hidden).length,0)), text:[...page.parts,...ink].filter(Boolean).join(' ')};
}

export function schedule(){
  const rows=Array.from({length:16},(_,minute)=>({minute,lessons:[],terms:[],aims:new Set(),targets:new Set(),guests:[]}));
  const seen=new Set(),met=new Set();
  const people=[...W.guests,...W.moreGuests];
  function shop(t,get){
    const row=rows[Math.floor(t/3600)];
    if(!row || (get('house').hidden || get('wicks').hidden) && get('starterProp').hidden || seen.has('first prop'))return;
    assert.match(get(get('starterProp').hidden?'prop0':'starterProp').textContent,/Light/);
    seen.add('first prop');row.lessons.push('first prop');row.terms.push('Light');
  }
  function observe(t,get,labels,page){
    const m=Math.floor(t/3600), row=rows[m];
    if(!row)return;
    const d=get('stage').dataset, playing=d.scene==='play';
    const text=id=>get(id).hidden?'':get(id).textContent;
    const on=(test,name,...terms)=>{
      if(!test || seen.has(name))return;
      seen.add(name);row.lessons.push(name);row.terms.push(...terms);
    };
    const training=!get('card').hidden && d.mode==='learn';
    if(training){
      assert.equal(text('kind'),W.coachWords.complete);
      assert.ok(get('plot').hidden && text('verse').includes('will learn'));
      return;
    }
    const result=!get('card').hidden;
    const house=!get('house').hidden && !get('landing').hidden && get('theatre').dataset.house==='stage' && !get('returnChart').open && !get('drawer').open;
    if(result || house){
      const load=rendered(get,labels,page);
      const peak=row[result?'result':'theatre']??={words:0,elements:0};
      const count=label=>label.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length??0;
      const total=row.all??={words:0,elements:0};
      for(const key of ['words','elements'])total[key]=Math.max(total[key],load[key]);
      const slots=get('wallet').children;
      assert.equal(slots.length,9);

      const frame=slots.filter(b=>!b.hidden).flatMap(b=>b.children).filter(c=>c.textContent);
      const controls=['settingsWord','library','curtain','stars'].filter(k=>text(k)).length;
      const names=get('marks').hidden?0:get('marks').children.filter(c=>c.textContent).length;
      assert.ok(controls<=6 && names<=4 && frame.length<=18);
      load.words-=frame.reduce((a,b)=>a+count(b.textContent),0)+page.extras.frame+Number(!get('settings').hidden);
      load.elements=page.n-frame.length-controls-names;
      if(house){
        assert.ok(!get('clearWarning')&&!get('income'),'no permanent warning or formula');
        if(!get('stock').hidden && !get('propEffect').hidden){
          const effect=get('propEffect').children.map(el=>el.textContent).join('');
          assert.match(effect,/^Next (Light|Screen|Seats) · (?:.+ → .+|\+[\d.,]+% (?:a second|per show)|Teach a helper first)$/);
          assert.ok(count(effect)<=7);
          load.words-=count(effect);load.elements--;
          for(const [i,id] of ['wicks','cloth','seats'].entries()){
            if(get(id).hidden)continue;
            assert.ok(get('effect'+i).hidden);
            const preview=get('effect'+i).textContent;
            assert.match(preview,/^(?:a show pays .+ → .+|\+[\d.,]+% (?:a second|per show)|Teach a helper first)$/);
            assert.ok(get(id).getAttribute('aria-label').includes(preview));
          }
        }
        const helper=text('liveHelper');
        if(helper){
          assert.ok(count(helper)<=6 && /^Nell \+.* a second$/.test(helper),helper);
          load.words-=count(helper);load.elements--;
        }
      }
      // First-time captions have their own measured limit. The controls,
      // score, goals and all later receipts keep the original budget.
      if(result){
        if(text('payout')===W.guided){
          assert.ok(get('plot').hidden && get('high').hidden && get('verdict').hidden);
          assert.equal(page.extras.teaching,count(W.guided));
          assert.equal(get('scores').children.length,0);
        }else if(m===0){
          const marks=get('scores').children;
          assert.equal(marks.length,2);
          const scoreWords=page.extras.graph+count(text('high'));
          const timing=labels.find(s=>/^(?:Just |On knock |\d+ s )/.test(s));
          if(timing){assert.ok(count(timing)<=3);load.words-=count(timing);load.elements--;}
          assert.ok(scoreWords<=14 && count(text('high'))===2);
          load.words-=scoreWords;load.elements-=marks.length+1;
        }
        // The single story line has its own budget. It is still included
        // in the total word and element peaks above.
        if(page.extras.story){
          assert.ok(page.extras.story<=12 && !get('verse').hidden);
          load.words-=page.extras.story;load.elements--;
        }
        const additions=page.extras.teaching+
          (text('advice')===W.rhythmTip?page.extras.lesson:0)+
          (text('kind').includes('’s skill')?3:0)+
          (load.text.match(/\b(Helper|Listener)\b/g)?.length??0)+
          (load.text.includes(W.propFactor)?2:0);
        assert.ok(additions<=24 && load.words<=64,load.text);
        if(additions)row.withCaptions=Math.max(row.withCaptions??0,load.words);
        load.words-=additions;
      }
      for(const key of ['words','elements'])peak[key]=Math.max(peak[key],load[key]);
      if(result)assert.doesNotMatch(load.text.replace(W.frame.watch,''),/\b(?:Helper|Nell|Pip|Moss|Kit|Fern|Ash|Rue|Bea|Sol)\b/);
    }
    const stage=playing && d.job==='moon';
    const show=stage && d.mode==='production';
    const payout=text('payout') || (result && get('payout').getAttribute('aria-label')) || '';
    on(stage,'Nan’s hand','ring','knock');
    on(result && payout,'scored echoes','echo');
    on(stage && text('line')===W.draught,'wind','draught');
    // The graph and score first appear together as one reading.
    if(result && !get('plot').hidden && !seen.has('hand graph')){
      assert.ok(seen.has('scored echoes'));seen.add('hand graph');
      assert.ok(get('scores').children.every(c=>c.getAttribute('role')==='meter'));
    }
    const equation=result && page.parts.includes('Listeners');
    if(equation)assert.ok(page.parts.includes('Grade') && page.parts.includes('Echoes'));
    on(equation,'listener receipt','grade','listeners');
    shop(t,get);
    // A price on a second tile completes the same purchase lesson.
    if(page.buttons.includes('cloth') && !seen.has('prop choice')){
      seen.add('prop choice');row.terms.push('Screen');
    }
    if(page.buttons.includes('seats') && !seen.has('Seats')){
      seen.add('Seats');row.terms.push('Seats');
    }
    on(result && text('go')===W.frame.watch || d.scene==='replay','watch the copy','copy');
    on(house && page.buttons.includes('playNext'),'theatre','part');
    on(show && text('actionCue')===W.coachWords.startHold,'ring show');
    // A fixed fee for a guided telling introduces no scoring rule.
    on(result && d.mode==='production' && !get('verdict').hidden && text('payout'),'live pay');
    on(show && labels.includes(W.gusts),'gust meter','gust');
    if(show)assert.ok(get('bank').hidden);
    // The warning completes the same two-ring lesson.
    if(show && [W.coachWords.lastPractice,W.coachWords.noWait].includes(text('beatStory'))){
      assert.ok(seen.has('ring show'));
      seen.add('last guided ring');
    }
    on(house && page.buttons.includes('curtain') && d.played==='1','first bow','bow','applause');
    on(playing && d.job==='bird','bird flight','bird','peck');
    on(playing && d.mode==='trick','trick','trick','star');
    on((page.buttons.includes('auto') || page.parts.some(l=>l.includes('Nell buys Light'))),'Nell buys Light');
    on(page.buttons.includes('loft'),'tour','tour','booking');
    on(get('returnChart').dataset.watch==='yes' && (get('returnChart').open || seen.has('tour')),'watchman','watchman');
    on(playing && d.job==='bite','catch','bite');
    on(page.buttons.includes('planOrder'),'standing orders','order');
    on(playing && d.job==='lamp','lamp','lamp');
    if(house && [text('showTitle'),text('sale')].some(line=>line.includes(' joined'))){
      const line=[text('showTitle'),text('sale')].find(line=>line.includes(' joined'));
      const intro=line.replace(/(?: · )?→ \d+ listeners$/,'');
      const guest=people.find(name=>intro===W.joined([name]) || intro===W.lessonFan(name));
      assert.ok(!intro || intro===W.meetNell || guest,'one named listener at a time: '+line);
      if(guest && !met.has(guest)){
        met.add(guest);row.guests.push(guest);
      }
    }
    const goal=text('retry') || text('go');
    if(result && goal){
      row.aims.add('result');row.targets.add(goal);
    }
    if(result && seen.has('hand graph'))assert.ok(goal,'missing result goal at '+t+' '+page.parts.join('|'));
    if(house && page.buttons.includes('playNext')){
      assert.ok(text('climb'),'missing theatre goal at '+t);
      row.aims.add('theatre');row.targets.add(text('climb'));
    }
    if(playing && (text('line') || text('caption'))){
      row.aims.add(d.job);
      row.targets.add(text('actionCue') || text('line') || text('caption'));
      // Later parts paint the current action directly on the stage.
      if(d.job!=='moon')for(const label of labels)if(/[a-z]{3}/i.test(label))row.targets.add(label);
    }
    if(show && !get('setBar').hidden && text('leftCount')){
      row.aims.add('rings');row.targets.add(text('leftCount'));
    }
    if(result && !seen.has('hand graph')){
      assert.ok(get('advice').hidden && get('plot').hidden);
      assert.doesNotMatch(page.parts.join(' '),/Light · Level|Screen · Level|Seats · Level/);
    }
    if(stage && d.hold==='hold')assert.ok(get('banner').hidden);
    for(const label of labels)if(/^First knock in/.test(label))assert.ok(+label.match(/\d+/)[0]<=10,label);
  }
  function verify(){
    const count=p=>p?p.words+'/'+p.elements:'—';
    console.table(rows.map(({minute,lessons,terms,aims,guests,result,theatre,all})=>({minute,lessons:lessons.join(', '),terms:terms.join(', '),aim:[...aims].join('/'),joined:guests.join(', '),result:count(result),theatre:count(theatre),all:count(all)})));
    assert.ok(rows.some(r=>r.theatre?.words && r.theatre.elements));
    assert.ok(rows.some(r=>r.result?.words && r.result.elements));
    assert.ok(rows[0].result.words<=16 && rows[0].result.elements<=9,JSON.stringify(rows[0]));
    for(const r of rows){
      if(r.result)assert.ok(r.result.words<=45 && r.result.elements<=25,JSON.stringify(r));
      if(r.theatre)assert.ok(r.theatre.words<=41 && r.theatre.elements<=27,JSON.stringify(r));
      assert.ok(r.lessons.length<=3 && r.terms.length<=4,JSON.stringify(r));
      assert.ok(r.aims.size,'no target at minute '+r.minute);
      assert.ok(r.lessons.length || r.targets.size>1,'only one unchanged target at minute '+r.minute);
    }
    assert.ok(met.has('Listener Kitten Boots'),'the first named listener never appeared');
    for(const id of ['Nan’s hand','scored echoes','wind','hand graph','first prop','prop choice','watch the copy','theatre','ring show','live pay','gust meter','last guided ring','first bow','bird flight'])assert.ok(seen.has(id),id);
  }
  return {observe,verify,shop};
}
