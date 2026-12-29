import assert from 'node:assert/strict';
import test from 'node:test';
import { practise, practiceView } from '../experiments/exile/frontier/lessons.js';
import { barleyPractice } from '../experiments/exile/hf/barley.js';

function session(){
  const app={},events=[];
  const signals={mark:name=>events.push(name),screen:()=>{}};
  const tap=value=>practise(app,value,()=>{},signals,null);
  const choose=action=>tap([app.lesson.id,app.lesson.step,action].join('|'));
  return {app,events,tap,choose};
}

function buttons(html){
  return [...html.matchAll(/<button[^>]*data-value="([^"]*)" class="([^"]*)">([^<]*)<\/button>/g)]
    .map(([,value,css,label])=>({value,css,label}));
}

const retry=(id,css='')=>({value:id,css,label:'Retry'});
const next=(id,label,css='')=>({value:id,css,label:'Next · '+label});
const all={value:'list',css:'',label:'All lessons'};

test('Eating raw barley falls short, explains why, and leaves Retry and Next available',async()=>{
  const s=session();
  await s.tap('bread');await s.choose('eat');
  const html=practiceView(s.app.lesson);
  assert.equal(s.app.lesson.p.hunger,40);
  assert.equal(s.app.lesson.p.bag.grain,1);
  assert.match(html,/Food \+12 \(28 to 40\)\. 1 barley left\. Baking needs 2\./);
  assert.deepEqual(buttons(html),[retry('bread','mainBtn'),next('sale','Your first profit'),all]);
  // The suggested retry is optional. The next lesson remains executable.
  await s.tap('sale');
  assert.equal(s.app.lesson.id,'sale');
  assert(!s.app.lesson.complete);
});

test('Retry resets the food exercise, ignores a second tap and rewards baking',async()=>{
  const s=session();
  await s.tap('bread');await s.choose('eat');
  await Promise.all([s.tap('bread'),s.tap('bread')]);
  assert.equal(s.events.filter(event=>event==='replayLesson').length,1);
  assert.equal(s.app.lesson.p.hunger,28);
  assert.equal(s.app.lesson.p.bag.grain,2);
  await s.choose('bake');await s.choose('bread');
  const html=practiceView(s.app.lesson);
  assert.equal(s.app.lesson.p.hunger,68);
  assert.equal(s.app.lesson.p.bag.bread,1);
  assert.match(html,/Food \+40 \(28 to 68\)\. 1 flatbread left for later\./);
  assert.deepEqual(buttons(html),[next('sale','Your first profit','mainBtn'),retry('bread'),all]);
});

test('A loss and a profit show both trade amounts and guide the next action',async()=>{
  const s=session();
  await s.tap('sale');await s.choose('buy');await s.choose('crossing');
  assert.equal(s.app.lesson.p.bag.coin,13);
  const loss=practiceView(s.app.lesson);
  assert.match(loss,/Greywood charged 12 crowns\. Bell Ferry paid 10\. You lost 2 crowns\./);
  assert.deepEqual(buttons(loss),[retry('sale','mainBtn'),next('ren','An empty kitchen'),all]);

  await s.tap('sale');await s.choose('buy');await s.choose('fort');
  assert.equal(s.app.lesson.p.bag.coin,19);
  const profit=practiceView(s.app.lesson);
  assert.match(profit,/Greywood charged 12 crowns\. Toll Fort paid 16\. You earned 4 crowns\./);
  assert.deepEqual(buttons(profit),[next('ren','An empty kitchen','mainBtn'),retry('sale'),all]);
});

test('Both decisions about Ren show their consequences without judging the player',async()=>{
  for(const [action,outcome] of [
    ['gather',/You took 3 barley\. Ren walked back empty-handed\./],
    ['leave',/Ren ate one measure and delivered 2 to the stall at Reed Marsh\./],
  ]){
    const s=session();
    await s.tap('ren');await s.choose(action);
    const html=practiceView(s.app.lesson);
    assert.match(html,outcome);
    assert.deepEqual(buttons(html),[next('barley','The fifth bundle','mainBtn'),retry('ren'),all]);
  }
});

test('Both fifth-bundle outcomes remain neutral and replayable',()=>{
  for(const [choice,outcome] of [
    ['five',/Dena stopped.*Lev supplied 2 flatbread/],
    ['four',/Dena supplied 3 rope\. Lev supplied 2 flatbread/],
  ]){
    const act=barleyPractice();
    act();act(choice);
    const moment=act('keep');
    assert(moment.complete);
    const html=practiceView({id:'barley',step:3,...moment});
    assert.match(html,outcome);
    assert.deepEqual(buttons(html),[retry('barley'),all]);
  }
});

test('Live announcements contain the current prompt and exclude interactive controls',async()=>{
  const s=session();
  await s.tap('bread');await s.choose('bake');
  const html=practiceView(s.app.lesson);
  assert.match(html,/<p role="status">Two flatbreads\. Eat one and keep one for the road\.<\/p>/);
  assert.doesNotMatch(html,/<div role="status">/);
  assert.match(html,/data-value="bread\|2\|bread"[^>]*>Eat 1 flatbread<\/button>/);
});
