import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { pathTo } from '../experiments/exile/frontier/learning.js';
import { tree } from '../experiments/exile/frontier/learning-view.js';
import { quick } from '../experiments/exile/frontier/wayfinding.js';
import { training } from '../experiments/exile/frontier/training.js';
import { available, gain, SKILLS, skillMilestone, skillSummary, study } from '../experiments/exile/frontier/progress.js';

function fullBook(fresh=true){
  const w=createWorld({seed:318}),p=addPlayer(w,'p1');
  if(fresh)p.training=training(1);
  gain(p,2406);
  return {w,p};
}
const detail=(w,p,id)=>tree({w,p,panel:{page:'skills',detail:id},settings:{get:()=> 'tree'}}).split('id="studyCard"')[1];
const learned=(p,id)=>assert.equal(study(p,id),undefined,id);
const exercise=(p,id,minutes)=>p.training.skills[id]={minutes,ability:220};

test('A fresh traveller cannot buy free rides with XP alone. Walks and rides count together.',()=>{
  const {w,p}=fullBook();
  learned(p,'wind');
  exercise(p,'saddle',61);
  exercise(p,'trail',28);
  assert.equal(pathTo(w,p,'skills','guide').ready,false);
  const next=detail(w,p,'guide');
  assert.match(next,/Learn Horse whisperer/);
  assert.match(next,/Walk or ride · 89 of 360 min/);
  assert.match(next,/Horse whisperer at 90 min/);
  assert.equal((next.match(/Walk or ride/g)||[]).length,1);
  assert.match(next,/<progress .*value="89" max="360"/);
  assert.match(next,/disabled/);
  const before=structuredClone(p);
  const reply=command(w,p.id,{kind:'study',id:'rider'});
  assert.equal(reply.ok,false);
  assert.match(reply.message,/Walk or ride/);
  assert.deepEqual(p,before);
  exercise(p,'trail',29);
  assert.equal(pathTo(w,p,'skills','guide').ready,true);
  learned(p,'rider');
  assert.match(detail(w,p,'guide'),/Walk or ride · 90 of 360 min/);
  exercise(p,'trail',298);
  assert.match(study(p,'guide'),/Walk or ride/);
  exercise(p,'trail',299);
  assert.doesNotMatch(detail(w,p,'guide'),/disabled/);
  learned(p,'guide');
});

test('No prompts for blocked points. Completing the required practice reopens just the relevant talent.',()=>{
  const {w,p}=fullBook(), advanced=['rider','guide','orchard','artisan','veteran','mariner','hearth','caravan'];
  for(const {id} of SKILLS)if(!advanced.includes(id))learned(p,id);
  assert.equal(available(p),8);
  assert.match(skillSummary(p),/8 unspent points.*[Pp]ractice/);
  assert.equal(skillMilestone(p),'');
  assert.doesNotMatch(quick(p,{}),/skillHint|to spend/);
  exercise(p,'saddle',90);
  assert.match(quick(p,{}),/1 point to spend/);
  assert.match(skillSummary(p),/8 unspent points · 1 usable now/);
  // One initial choice, but enough practice to buy both steps in sequence.
  exercise(p,'saddle',480);
  assert.match(quick(p,{}),/skillHint/);
  assert.match(quick(p,{}),/2 points to spend/);
  learned(p,'rider');
  assert.match(quick(p,{}),/1 point to spend/);
  learned(p,'guide');
  assert.doesNotMatch(quick(p,{}),/skillHint/);
  for(const [id,key] of Object.entries({orchard:'field', artisan:'works', veteran:'defence', mariner:'sea', hearth:'care', caravan:'trade'})){
    assert.equal(pathTo(w,p,'skills',id).ready,false,id);
    assert.match(detail(w,p,id),/disabled/);
    assert.ok(study(p,id));
    exercise(p,key,80);
    assert.equal(pathTo(w,p,'skills',id).ready,true,id);
    learned(p,id);
  }
  assert.equal(available(p),0);
  assert.match(skillSummary(p),/All 21 skills learned/);
  assert.doesNotMatch(quick(p,{}),/skillHint/);
});

test('Earlier households can replay every talent without a practice clock',()=>{
  const {p}=fullBook(false);
  for(const {id} of SKILLS)learned(p,id);
  assert.equal(available(p),0);
});
