// Drive two fresh games by pointer. The sixth telling uses the retry
// button instead of accepting Nell. Read the card, not the saved quote.
import assert from 'node:assert/strict';
import {mulberry32} from '../kit/seed.js';
import {ordinary,strong,moonHand} from './newcomer.mjs';
import {tree,page,watch,through} from './harness.mjs';
import {rendered} from './schedule.mjs';
import {freshHouse} from './fixtures.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {create} from './jobs/moon/rules.js';
import {checkCard} from './audit.mjs';
import {coinImage} from './icons.js';

const typical=[
  '“She ate it!” 70 of 100 +16 echoes Tell it again',
  'A good telling 68 of 100 · Best 70 +14 echoes Keep your line near the middle. Tell it again',
  'A good telling 67 of 100 · Best 70 Higher grades earn more! Each listener adds another share of pay! 7 Grade × 2 Listeners = 14 Echoes Score 70 for the next grade Two more tellings and someone wants to learn. Tell it again',
  'A good telling 66 of 100 · Best 70 7 Grade × 3 Listeners × 2 Prop levels + 1 = 42 Echoes One more telling and someone wants to learn. Tell it again',
  'A good telling 66 of 100 · Best 70 7 Grade × 5 Listeners × 2 Prop levels + 1 = 70 Echoes Helper Nell copies telling 1. Tell it again Show Helper Nell',
  'A good telling 66 of 100 · Best 70 Tap the line for the chart 7 Grade × 8 Listeners × 2 Prop levels + 1 = 112 Echoes Helper Nell copies telling 1. Tell it again Show Helper Nell'
];
const skilled=[
  '“It knocked back!” 89 of 100 +18 echoes Tell it again',
  'A fine telling 88 of 100 · Best 89 +18 echoes Keep your line near the middle. Tell it again',
  'A fine telling 88 of 100 · Best 89 Higher grades earn more! Each listener adds another share of pay! 9 Grade × 2 Listeners = 18 Echoes Score 90 for the next grade Two more tellings and someone wants to learn. Tell it again',
  'A fine telling 89 of 100 9 Grade × 3 Listeners × 2 Prop levels + 1 = 54 Echoes One more telling and someone wants to learn. Tell it again',
  'A fine telling 88 of 100 · Best 89 9 Grade × 5 Listeners × 2 Prop levels + 1 = 90 Echoes Helper Nell copies telling 1. Tell it again Show Helper Nell',
  'A fine telling 89 of 100 Tap the line for the chart 9 Grade × 8 Listeners × 2 Prop levels + 1 = 144 Echoes Helper Nell copies telling 1. Tell it again Show Helper Nell'
];
function tell(p,profile,random){
  p.frames(profile.lag);
  const hand=moonHand(p,false,random,true,profile);
  for(let j=0;j<4000 && p.get('card').hidden;j++)if(!hand())break;
  for(let j=0;j<200 && p.get('card').hidden;j++)p.frame();
  through(p);
}
// Two complete tellings, then three early releases put the pace offer
// and Nell's invitation on the same card in the reported phone size.
async function freshOpening(){
  const profile={...ordinary,w:414,h:725},random=mulberry32(12^139);
  const p=await page(profile.w,profile.h,new Map()),{get}=p;
  function buttons(root){
    return tree(get,root).filter(v=>v.control&&!v.el.disabled&&!v.el.dataset.to).map(({label,el})=>{
      assert.equal(el.getAttribute('aria-label')??label,[label,el.dataset.detail].filter(Boolean).join(' · '));
      assert.equal(el.dataset.coin,undefined,label);
      return label;
    });
  }
  assert.deepEqual(buttons('title'),['Tell the moon tale']);
  p.press('begin');p.frame();p.frames(480);
  for(let n=1;n<=5;n++){
    if(n<=2)tell(p,profile,random);
    else {
      p.event('down',207);p.frames(140);p.event('up',207);p.frames(165);through(p);
    }
    checkCard(get);
    assert.deepEqual(buttons('card'),n<5?['Tell it again']:['Tell it again','Show Helper Nell']);
    if(n<5)p.press('go');
  }
  p.press('slower');
  assert.deepEqual(buttons('card'),['Tell it again','Show Helper Nell']);
  assert.equal(p.state().run.rounds,5);
  p.press('retry');
  assert.ok(get('card').hidden);
  assert.equal(p.state().scene.pace,'gentler');
  p.event('down',207);p.frames(140);p.event('up',207);p.frames(165);through(p);
  assert.deepEqual(buttons('card'),['Tell it again','Show Helper Nell']);
  p.press('go');
  assert.ok(!get('paper').hidden && !get('unfold').hidden);
  assert.equal(get('what').textContent+' '+get('why').textContent,
    'She copies your moves. She tells the tale while you are here.');
  through(p);
  for(let i=0;i<150 && get('house').hidden;i++)p.frames(6);
  assert.ok(!get('house').hidden && get('paper').hidden);
  for(const [id,mode] of [['moonTale','Practice'],['playNext','Show']]){
    const b=get(id);
    assert.ok(!b.hidden);
    assert.match(b.textContent,mode==='Practice'?/^Practice up to [0-9,]+$/:/^Show the Moon · about [0-9,]+$/);
    assert.equal(b.getAttribute('aria-label'),b.textContent+' · '+b.dataset.detail);
    assert.equal(b.style['--coin'],coinImage(mode.toLowerCase()));
  }
  console.log('PASS fresh 414×725 title, retries, pace choice, Nell and both priced modes');
}
// The exact complaint from the browser session, recreated by a noisy
// pointer. The player can leave while the first light is still on its own.
async function wide(){
  const p=await page(ordinary.w,ordinary.h), random=mulberry32(12^139);
  p.click('begin');p.frame();p.frames(480);
  tell(p,{...ordinary,noise:98},()=>1-random());
  assert.equal(tree(p.get,'card')[0].label,'“The moon fell left of the ring!” 40 of 100 +1 echo Tell it again');
  assert.equal(p.state().run.company.echoes,10);
  const saved=new Map(p.store);
  p.click('go');p.frames(90);
  assert.ok(p.get('card').hidden && p.get('echoLights').hidden);
  assert.equal(p.state().run.company.echoes,10);
  const resumed=await page(320,568,saved);
  through(resumed);resumed.frame();
  assert.equal(tree(resumed.get,'card')[0].label,'“The moon fell left of the ring!” 40 of 100 +10 echoes Tell it again');
  assert.equal(resumed.state().run.company.echoes,10);
}
async function play(profile,expected,totals,words){
  let paint=[],resume;
  watch((get,labels)=>paint=labels);
  const p=await page(profile.w,profile.h,new Map([['fox:set:buying','previewFirst']])), {get}=p;
  const random=mulberry32(12^139);
  const card=()=>tree(get,'card')[0].label;
  p.click('begin');p.frame();p.frames(480);
  for(let i=0;i<6;i++){
    const n=i+1, before=p.state().run.company.echoes;
    tell(p,profile,random);
    assert.equal(p.state().run.company.echoes-before,totals[i]);
    const {change}=p.state().run;
    assert.equal(change.liveEchoes+change.helperEchoes,totals[i]);
    if(n>=3)assert.equal(get('wallet').children[0].children[0].textContent,String(before+totals[i]));
    if(n===1){
      resume=new Map(p.store);
      const seen=new Set();
      for(let j=0;j<54;j++){
        assert.equal(get('payout').getAttribute('aria-label'),'+'+totals[0]+' echoes');
        const lit=get('echoLights').children.filter(l=>l.dataset.lit==='yes').length;
        assert.equal(get('payout').textContent,'+'+lit+(lit===1?' echo':' echoes'));
        seen.add(lit);p.frame();
      }
      assert.deepEqual([...seen],Array.from({length:totals[i]},(_,j)=>j+1));
      assert.deepEqual(tree(get,'card').filter(v=>v.control&&!v.el.disabled&&!v.el.dataset.to).map(v=>v.name),['go']);
    }
    p.frame();
    assert.equal(card(),expected[i]);
    const load=rendered(get,paint);
    assert.deepEqual([load.words,load.elements],[words[i],[6,11,22,22,24,21][i]],load.text);
    assert.deepEqual(paint,n===6?['Knock 3']:n===1?[]:['Steadiness','Time','Knock 3',...n===2?['Your line']:[]]);
    if(n<3)assert.doesNotMatch(load.text,/Grade|Listeners|Light/);
    if(n<4)assert.doesNotMatch(load.text,/Props/);
    if(n<5)assert.doesNotMatch(load.text,/Nell/);
    assert.equal(get('joined').hidden?'':get('joined').textContent,
      n===3?'Listener Kitten Boots joined · → 3 listeners':n===4?'→ 5 listeners':n===5?'Helper Nell asks, “Can I try?” · → 8 listeners':'');
    const steps=tree(get,'card').find(v=>v.el.className==='steps')?.el.children;
    assert.equal(steps?.length??0,n===3?10:0);
    if(n===1){
      // Reproduce the original leak without setting any lesson flags.
      const goal=get('resultGoal'), old=goal.textContent;
      goal.hidden=false;goal.textContent='4 tellings to teach Nell';
      assert.notEqual(card(),expected[i]);
      assert.ok(rendered(get,paint).elements>load.elements);
      goal.hidden=true;goal.textContent=old;
    }
    if(n===3){
      assert.deepEqual(steps.map(el=>el.dataset.lit==='yes'),Array.from({length:10},(_,i)=>i===(profile===ordinary?6:8)));
      get('wallet').children[0].click();p.click('lightWick');p.click('lightWick');
      assert.ok(get('helperLabel').hidden && get('shopNote').hidden);
      assert.match(get('playerGain').textContent,/→/);
      p.click('shutShop');
      assert.equal(card(),expected[i],'buying a prop must not add a quote to the opening');
    }
    if(n<6){p.click(n<5?'go':'retry');through(p);}
  }
  if(profile===ordinary){
    const key='fox:run:v1', older=JSON.parse(resume.get(key));
    older.run.company.version='0.22.0';
    resume.set(key,JSON.stringify(older));
  }
  const reloaded=await page(profile.w,profile.h,resume);
  through(reloaded);reloaded.frame();
  assert.equal(tree(reloaded.get,'card')[0].label,expected[0]);
  assert.equal(reloaded.state().run.company.echoes,totals[0]);
  console.table(expected.map((text,i)=>({telling:i+1,words:words[i],text})));
}
try{
  await freshOpening();
  await wide();
  await play(ordinary,typical,[16,14,14,42,70,112],[12,26,55,37,50,46]);
  await play(strong,skilled,[18,18,18,54,90,144],[12,26,55,35,50,44]);
}finally{watch(null);}
console.log('PASS six rendered results per hand, count-up, grade picture, listener, first prop and reload');

async function sixPaid(){
  const p=await freshHouse();
  const {get}=p;
  const hud=()=>Number(get('wallet').children[0].children[0].textContent.replaceAll(',',''));
  let balance=hud(),income=0,paid=0;
  for(let n=0;n<6;n++){
    p.press(n?'retry':'moonTale');through(p);
    const set=create({mode:'take',set:p.state().run.set,seed:12}).view().set;
    p.event('down',207);
    for(let i=1;i<=set.third;i++){
      p.event('move',207+(windowAt(set,i)-wind(set,i))*radius(414,725));
      p.frame();
    }
    p.event('up',207);
    for(let i=0;get('card').hidden && i<200;i++){p.frame();through(p);}
    assert.ok(!get('card').hidden);
    const {change:c}=p.state().run;
    assert.ok(c.training && c.helperEchoes>0 && c.liveEchoes>0);
    const credit=Number(get('payout').getAttribute('aria-label').match(/(?:= |\+)([\d,]+) echoes/)[1].replaceAll(',',''));
    const idle=Number(get('receipt').textContent.match(/[\d,]+/)[0].replaceAll(',',''));
    assert.equal(credit,c.liveEchoes);
    assert.equal(idle,c.helperEchoes);
    income+=idle;paid+=credit;
    assert.equal(hud(),balance+income+paid,'HUD after Practice '+(n+1));
  }
  console.log('PASS six consecutive Practice receipts and helper earnings',balance,paid,income,hud());
}
await sixPaid();
