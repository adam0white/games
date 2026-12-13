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
    const result=!get('card').hidden;
    const house=!get('house').hidden && !get('landing').hidden && get('theatre').dataset.house==='stage' && !get('returnChart').open;
    if(result || house){
      const load=rendered(get,labels,page);
      const peak=row[result?'result':'theatre']??={words:0,elements:0};
      // Keep the launch budget for the theatre. Count every new navigation
      // control and prop status separately, as well as in the combined peak.
      if(house){
        const marks=get('marks').children;
        const items=[...marks,get('previous'),get('following'),get('here'),get('bridge'),
          ...['wicks','cloth','seats'].filter(k=>!get(k).hidden).map(k=>get(k).tileNote)]
          .filter(el=>el && !el.hidden && (el.textContent||el.tag==='button'));
        const additions={elements:items.length,words:items.reduce((n,el)=>
          n+(el.textContent.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length??0),0)};
        const count=label=>label.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length??0;
        const names=marks.flatMap(b=>b.children).concat(get('settingsWord')).filter(c=>!c.hidden && c.textContent);
        const status=['wickPrice','clothPrice','seatPrice'].map((id,i)=>{
          if(get(['wicks','cloth','seats'][i]).hidden)return 0;
          const left=get(id).textContent.split(' · in ')[1];
          return Number(/ \d+$/.test(get('prop'+i).textContent))+(left?1+count(left):0);
        });
        const visibleNames=names.reduce((n,c)=>n+count(c.textContent),0);
        assert.ok(names.length<=marks.length+1 && visibleNames<=2*marks.length+1 && status.every(n=>n<=4));
        const total=row.all??={words:0,elements:0};
        for(const key of ['words','elements']){
          total[key]=Math.max(total[key],load[key]);
          load[key]-=additions[key];
        }
        const effects=items.filter(el=>el.tag==='small').reduce((n,el)=>n+el.textContent.split(/\s+/).length,0);
        assert.ok(marks.length<=12 && additions.elements<=19 && additions.words-effects<=20 && effects<=12);
        load.elements-=names.length;
        load.words-=visibleNames+status.reduce((n,m)=>n+m,0);
        const helper=text('liveHelper');
        if(helper){
          const n=helper.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length??0;
          assert.ok(n<=13 && /^Helper .* tells /.test(helper),helper);
          load.words-=n;load.elements--;
        }
      }
      // First-time captions have their own measured limit. The controls,
      // score, goals and all later receipts keep the original budget.
      if(result){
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
      if(!seen.has('teach Nell') && text('go')!==W.letLearn(W.helpers[0]))
        assert.doesNotMatch(load.text,/\bNell\b/);
    }
    const stage=playing && d.job==='moon';
    const show=stage && d.mode==='production';
    const payout=text('payout') || (result && get('payout').getAttribute('aria-label')) || '';
    on(stage,'Nan’s hand','ring','knock');
    on(result && payout,'scored echoes','echo');
    on(stage && text('line')===W.draught,'wind','draught');
    on(result && !get('plot').hidden,'hand graph','steadiness');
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
    on(result && text('go')===W.letLearn(W.helpers[0]) || d.scene==='replay','teach Nell','copy');
    on(house && page.buttons.includes('troupe'),'theatre','part');
    on(show && text('line')===W.ride,'ring show');
    on(result && d.mode==='production' && text('payout'),'live pay');
    on(show && labels.includes(W.gusts),'gust meter','gust');
    on(show && text('bank'),'stop choice','stop');
    on(house && text('tryPart') && d.played==='1','first bow','bow','applause');
    on(playing && d.job==='bird','bird flight','bird','peck');
    on(playing && d.mode==='trick','trick','trick','star');
    on((page.buttons.includes('auto') || page.parts.some(l=>l.includes('Nell buys Light'))),'Nell buys Light');
    on(page.buttons.includes('loft'),'tour','tour','booking');
    on(get('returnChart').dataset.watch==='yes' && (get('returnChart').open || seen.has('tour')),'watchman','watchman');
    on(playing && d.job==='bite','catch','bite');
    on(page.buttons.includes('planOrder'),'standing orders','order');
    on(playing && d.job==='lamp','lamp','lamp');
    if(house && text('sale').includes(' joined')){
      const line=text('sale');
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
      row.targets.add(text('line') || text('caption'));
      // Later parts paint the current action directly on the stage.
      if(d.job!=='moon')for(const label of labels)if(/[a-z]{3}/i.test(label))row.targets.add(label);
    }
    if(show && !get('setBar').hidden && text('leftCount')){
      row.aims.add('rings');row.targets.add(text('leftCount'));
    }
    if(result && !seen.has('hand graph')){
      assert.ok(get('advice').hidden && get('plot').hidden && get('propOrders').hidden);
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
    assert.ok(rows[0].result.words<=16 && rows[0].result.elements<=9);
    for(const r of rows){
      if(r.result)assert.ok(r.result.words<=45 && r.result.elements<=25,JSON.stringify(r));
      if(r.theatre)assert.ok(r.theatre.words<=41 && r.theatre.elements<=27,JSON.stringify(r));
      assert.ok(r.lessons.length<=3 && r.terms.length<=4,JSON.stringify(r));
      assert.ok(r.aims.size,'no target at minute '+r.minute);
      assert.ok(r.lessons.length || r.targets.size>1,'only one unchanged target at minute '+r.minute);
    }
    assert.ok(met.has('Listener Kitten Boots'),'the first named listener never appeared');
    for(const id of ['Nan’s hand','scored echoes','wind','hand graph','first prop','prop choice','teach Nell','theatre','ring show','live pay','gust meter','stop choice','first bow','bird flight'])assert.ok(seen.has(id),id);
  }
  return {observe,verify,shop};
}
