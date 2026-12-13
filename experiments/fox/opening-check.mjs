// Drive two fresh games by pointer. The sixth telling uses the retry
// button instead of accepting Nell. Read the card, not the saved quote.
import assert from 'node:assert/strict';
import {mulberry32} from '../kit/seed.js';
import {ordinary,strong,moonHand} from './newcomer.mjs';
import {tree,page,watch,through} from './harness.mjs';
import {rendered} from './schedule.mjs';

const typical=[
  '“She ate it!” 70 of 100 +16 echoes Tell it again',
  'A good telling 68 of 100 · Best 70 +24 echoes Keep your line near the middle. Tell it again',
  'A good telling 67 of 100 · Best 70 8 Grade × 4 Listeners = 32 Echoes 80 for the next step Two more tellings and someone wants to learn. Tell it again',
  'A good telling 66 of 100 · Best 70 8 Grade × 6 Listeners × 1.5 Props = 72 Echoes One more telling and someone wants to learn. Tell it again',
  'A good telling 66 of 100 · Best 70 8 Grade × 8 Listeners × 1.5 Props = 96 Echoes Nell will copy telling 1. Tell it again Show Nell'
];
const skilled=[
  '“It knocked back!” 89 of 100 +20 echoes Tell it again',
  'A fine telling 88 of 100 · Best 89 +30 echoes Keep your line near the middle. Tell it again',
  'A fine telling 88 of 100 · Best 89 10 Grade × 4 Listeners = 40 Echoes Top step! Two more tellings and someone wants to learn. Tell it again',
  'A fine telling 89 of 100 10 Grade × 6 Listeners × 1.5 Props = 90 Echoes One more telling and someone wants to learn. Tell it again',
  'A fine telling 88 of 100 · Best 89 10 Grade × 8 Listeners × 1.5 Props = 120 Echoes Nell will copy telling 1. Tell it again Show Nell',
  'A fine telling 89 of 100 10 Grade × 8 Listeners × 1.5 Props = 120 Echoes Nell will copy telling 1. Tell it again Show Nell'
];
function tell(p,profile,random){
  p.frames(profile.lag);
  const hand=moonHand(p,false,random,true,profile);
  for(let j=0;j<4000 && p.get('card').hidden;j++)if(!hand())break;
  for(let j=0;j<200 && p.get('card').hidden;j++)p.frame();
  through(p);
}
// The exact complaint from the browser session, recreated by a noisy
// pointer. The player can leave while the first light is still on its own.
async function wide(){
  const p=await page(ordinary.w,ordinary.h), random=mulberry32(12^139);
  p.click('begin');p.frame();p.frames(480);
  tell(p,{...ordinary,noise:98},()=>1-random());
  assert.equal(tree(p.get,'card')[0].label,'“The moon fell left of the ring!” 40 of 100 +1 echo Tell it again');
  assert.equal(p.state().run.company.echoes,12);
  const saved=new Map(p.store);
  p.click('go');p.frames(90);
  assert.ok(p.get('card').hidden && p.get('echoLights').hidden);
  assert.equal(p.state().run.company.echoes,12);
  const resumed=await page(320,568,saved);
  through(resumed);resumed.frame();
  assert.equal(tree(resumed.get,'card')[0].label,'“The moon fell left of the ring!” 40 of 100 +12 echoes Tell it again');
  assert.equal(resumed.state().run.company.echoes,12);
}
async function play(profile,expected,totals,words){
  let paint=[],resume;
  watch((get,labels)=>paint=labels);
  const p=await page(profile.w,profile.h), {get}=p;
  const random=mulberry32(12^139);
  const card=()=>tree(get,'card')[0].label;
  p.click('begin');p.frame();p.frames(480);
  for(let i=0;i<6;i++){
    const n=i+1, before=p.state().run.company.echoes;
    tell(p,profile,random);
    assert.equal(p.state().run.company.echoes-before,totals[i]);
    if(n===1){
      resume=new Map(p.store);
      const seen=new Set();
      for(let j=0;j<126;j++){
        const lit=get('echoLights').children.filter(l=>l.dataset.lit==='yes').length;
        assert.equal(get('payout').textContent,'+'+lit+(lit===1?' echo':' echoes'));
        seen.add(lit);p.frame();
      }
      assert.deepEqual([...seen],Array.from({length:totals[i]},(_,j)=>j+1));
      assert.deepEqual(tree(get,'card').filter(v=>v.control).map(v=>v.name),['go']);
    }
    p.frame();
    assert.equal(card(),expected[i]);
    const load=rendered(get,paint);
    assert.deepEqual([load.words,load.elements],[words[i],[6,11,21,21,24,23][i]],load.text);
    assert.deepEqual(paint,n===1?[]:['Steadiness','Time','Knock 3',...n===2?['Your line']:[]]);
    if(n<3)assert.doesNotMatch(load.text,/Grade|Listeners|Light/);
    if(n<4)assert.doesNotMatch(load.text,/Props/);
    if(n<5)assert.doesNotMatch(load.text,/Nell/);
    assert.equal(get('joined').hidden?'':get('joined').textContent,
      n===3?'Kitten Boots joined':n===5?'Nell asks, “Can I try?”':'');
    const steps=tree(get,'card').find(v=>v.el.className==='steps')?.el.children;
    assert.equal(steps?.length??0,n===3?5:0);
    if(n===1){
      // Reproduce the original leak without setting any lesson flags.
      const goal=get('resultGoal'), old=goal.textContent;
      goal.hidden=false;goal.textContent='4 tellings to teach Nell';
      assert.notEqual(card(),expected[i]);
      assert.ok(rendered(get,paint).elements>load.elements);
      goal.hidden=true;goal.textContent=old;
    }
    if(n===3){
      assert.deepEqual(steps.map(el=>el.dataset.lit==='yes'),[false,false,false,profile===ordinary,profile===strong]);
      get('wallet').children[0].click();p.click('lightWick');p.click('lightWick');
      assert.ok(get('helperLabel').hidden && !get('shopNote').hidden);
      assert.equal(get('shopNote').textContent,'First prop! Next telling pays +50%');
      p.click('shutShop');
      assert.equal(card(),expected[i],'buying must not rewrite a paid receipt');
    }
    if(n<6){p.click(n<5?'go':'retry');through(p);}
  }
  if(profile===ordinary){
    const key='fox:run:v1', older=JSON.parse(resume.get(key));
    older.run.company.version='0.21.0';
    resume.set(key,JSON.stringify(older));
  }
  const reloaded=await page(profile.w,profile.h,resume);
  through(reloaded);reloaded.frame();
  assert.equal(tree(reloaded.get,'card')[0].label,expected[0]);
  assert.equal(reloaded.state().run.company.echoes,totals[0]);
  console.table(expected.map((text,i)=>({telling:i+1,words:words[i],text})));
}
try{
  await wide();
  await play(ordinary,[...typical,typical[4]],[16,24,32,72,96,96],[12,26,40,33,44,39]);
  await play(strong,skilled,[20,30,40,90,120,120],[12,26,37,31,44,37]);
}finally{watch(null);}
console.log('PASS six rendered results per hand, count-up, grade picture, listener, first prop and reload');
