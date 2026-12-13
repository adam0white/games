// Measure first appearances on the live page, independent of save flags.
// One skill includes its instrument and its immediately related readings.
// Count content terms, excluding proper names, numbers and ordinary verbs.
import assert from 'node:assert/strict';
import {words as W} from './text.js';

export function schedule(){
  const rows=Array.from({length:16},(_,minute)=>({minute,lessons:[],terms:[],aims:new Set(),targets:new Set(),guests:[]}));
  const seen=new Set(),met=new Set();
  const people=[...W.guests,...W.moreGuests];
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
    const house=!get('house').hidden && !get('landing').hidden;
    const stage=playing && d.job==='moon';
    const show=stage && d.mode==='production';
    const payout=text('payout') || (result && get('payout').getAttribute('aria-label')) || '';
    on(stage,'Nan’s hand','ring','knock');
    on(result && payout,'scored echoes','echo');
    on(stage && text('line')===W.draught,'wind','draught');
    on(labels.includes(W.axes[1]),'hand graph','steady','let go');
    // Listeners and echoes now appear in the same first receipt. Check
    // the unit on that instrument instead of counting it as a later lesson.
    if(result && payout.includes('listeners')){
      assert.ok(seen.has('scored echoes') && payout.includes('echoes'));
      seen.add('listener receipt');
    }
    on(result && !get('pocket').hidden && page.buttons.includes('lightWick'),'first prop','Light');
    on(page.buttons.includes('hangCloth') || page.buttons.includes('cloth'),'prop choice','Screen','Seats');
    on(result && text('teachHint') || d.scene==='replay','teach Nell','copy');
    on(house && page.buttons.includes('troupe'),'theatre','part');
    on(show && text('line')===W.ride,'ring show');
    on(result && (get('payout').getAttribute('aria-label')||'').includes('for play'),'live pay','streak','level');
    on(show && labels.includes(W.gusts),'gust meter','gust');
    on(show && text('bankGuide'),'stop choice','stop');
    on(result && text('nextAction')===W.challenge,'faster rings','faster');
    on(house && text('tryPart') && d.played==='1','first bow','bow','applause');
    on(playing && d.job==='bird','bird flight','bird','peck');
    on(playing && d.mode==='trick','trick','trick','star');
    on((page.buttons.includes('auto') || page.parts.some(l=>l.includes('Nell buys Light'))),'Nell buys Light');
    on(page.buttons.includes('loft'),'tour','tour','booking');
    on(get('returnChart').dataset.watch==='yes' && (get('returnChart').open || seen.has('tour')),'watchman','watchman');
    on(playing && d.job==='bite','catch','bite');
    on(page.buttons.includes('planOrder'),'standing orders','order');
    on(playing && d.job==='lamp','lamp','lamp');
    if(result && text('joined')){
      const line=text('joined');
      const guest=people.find(name=>line===W.joined([name]) || line===W.lessonFan(name));
      assert.ok(guest,'one named listener at a time: '+line);
      if(!met.has(guest)){
        met.add(guest);row.guests.push(guest);
      }
    }
    const goal=text('resultGoal') || ((text('go')===W.passRod || d.mode==='learn' && W.acts.includes(text('go'))) && text('go')) ||
      (text('nextAction')===W.seeBow && text('nextAction'));
    if(result && goal){
      row.aims.add('result');row.targets.add(goal);
    }
    if(result && seen.has('hand graph'))assert.ok(goal,'missing result goal at '+t);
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
    if(show && !get('setBar').hidden && text('remaining')){
      row.aims.add('rings');row.targets.add(text('remaining'));
    }
    if(result && !seen.has('hand graph')){
      assert.ok(get('advice').hidden && get('factor').hidden && get('pocket').hidden);
      assert.doesNotMatch(page.parts.join(' '),/Light · Level|Screen · Level|Seats · Level/);
    }
    if(stage && d.hold==='hold')assert.ok(get('banner').hidden);
    for(const label of labels)if(/^First knock in/.test(label))assert.ok(+label.match(/\d+/)[0]<=10,label);
  }
  function verify(){
    console.table(rows.map(({minute,lessons,terms,aims,guests})=>({minute,lessons:lessons.join(', '),terms:terms.join(', '),aim:[...aims].join('/'),joined:guests.join(', ')})));
    for(const r of rows){
      assert.ok(r.lessons.length<=3 && r.terms.length<=4,JSON.stringify(r));
      assert.ok(r.aims.size,'no target at minute '+r.minute);
      assert.ok(r.lessons.length || r.targets.size>1,'only one unchanged target at minute '+r.minute);
    }
    assert.ok(met.has('Kitten Boots'),'the first named listener never appeared');
    for(const id of ['Nan’s hand','scored echoes','wind','hand graph','listener receipt','first prop','prop choice','teach Nell','theatre','ring show','live pay','gust meter','stop choice','first bow','bird flight'])assert.ok(seen.has(id),id);
  }
  return {observe,verify};
}
