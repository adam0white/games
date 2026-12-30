import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPlayer,createWorld} from '../experiments/exile/frontier/simulation.js';
import {training,disciplines,harvestTime,buildTime,workmanship} from '../experiments/exile/frontier/training.js';
import {travelPace} from '../experiments/exile/frontier/mechanics.js';
import {guardCost} from '../experiments/exile/frontier/defence.js';
import {commission,fulfil} from '../experiments/exile/frontier/economy.js';
import {available,xpAt,level,MAX_LEVEL,gain,study,skillMilestone} from '../experiments/exile/frontier/progress.js';
import {tree} from '../experiments/exile/frontier/learning-view.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {impression} from '../experiments/exile/frontier/appraisal.js';
import {practiceBook} from '../experiments/exile/frontier/practice-book.js';

function beginner(){
  const w=createWorld(),p=addPlayer(w,'p1');
  return {w,p};
}
function teach(p,ability=300){
  p.training=training(1);
  for(const id of Object.keys(disciplines))p.training.skills[id]={minutes:80,ability};
}

test('The personal tree, spend button, banner and status agree at every threshold in both rulesets',()=>{
  for(const fresh of [true,false]){
    const {w,p}=beginner();
    if(fresh)p.training=training(1);
    assert.equal(xpAt(2,p),25);
    assert.equal(xpAt(22,p),fresh?2406:1524);
    for(let l=2;l<=MAX_LEVEL;l++){
      gain(p,xpAt(l,p)-p.xp-1);
      assert.equal(level(p),l-1);
      gain(p,1);
      assert.equal(level(p),l);
      assert.equal(skillMilestone(p),'Level '+l);
      assert.equal(available(p),l-1);
    }
    assert.equal(level(p),22);
    const app={w,p,panel:{page:'skills'},settings:{get:()=> 'tree'}};
    const html=tree(app);
    assert.match(html,fresh?/>21 unspent points · 13 usable now</:/>21 unspent points</);
    assert.equal(study(p,app.panel.detail),undefined);
    assert.equal(available(p),20);
  }
});

test('Practice is private and optional. The note names changes, not guessed feelings about another person.',()=>{
  const {p}=beginner();
  assert.equal(practiceBook(p),'');
  p.training=training(1);
  assert.equal(practiceBook(p),'');
  teach(p);
  const html=practiceBook(p);
  assert.match(html,/Practice <span>12 h/);
  for(const name of Object.values(disciplines))assert.ok(html.includes(name));
  assert.doesNotMatch(html,/\bundefined\b|NaN|practicedMs|[0-9]e-[0-9]+/);
  assert.doesNotMatch(html,/<details/);
  assert.match(html,/less stamina to block/);
  assert.match(html,/faster/);
  assert.match(html,/Better odds/);
  assert.match(html,/higher order rate/);
  assert.match(html,/less stamina to row/);
  assert.match(html,/Medicine restores [1-9] more health/);
});

test('Practice and points precede the prerequisite links, even when a point is already available',()=>{
  const {w,p}=beginner();
  p.training=training(1);
  p.training.skills.trail={minutes:6,ability:182};
  const card=()=>tree({w,p,panel:{page:'skills',detail:'rider'},settings:{get:()=> 'tree'}}).split('id="studyCard"')[1];
  assert.match(card(),/2 points.*71 XP.*Walk or ride · 6 of 90 min.*<progress .*value="6" max="90".*First learn/);
  gain(p,xpAt(3,p));
  assert.equal(study(p,'wind'),undefined);
  assert.match(card(),/1 point.*Walk or ride · 6 of 90 min.*disabled/);
  p.training.skills.trail.minutes=90;
  assert.doesNotMatch(card(),/Walk or ride|disabled/);
});

test('At peak competence effort still counts and every extra crown comes from real market cash',()=>{
  const {w,p}=beginner(),strong=structuredClone(p);
  p.training=training(1);teach(strong,1000);
  assert.ok(travelPace(strong,true)>travelPace(p,true)&&travelPace(strong,true)<10.31);
  assert.ok(travelPace(strong,false)>travelPace(p,false)&&travelPace(strong,false)<4.9);
  for(const effort of [buildTime,harvestTime])assert.ok(effort(strong)<effort(p)&&effort(strong)>.84);
  assert.ok(guardCost(strong,20)>14&&guardCost(strong,20)<guardCost(p,20));
  assert.ok(workmanship(strong)<.5&&workmanship(strong)>workmanship(p));
  const offer=commission(w,strong,'camp');
  assert.ok(offer.reward>commission(w,p,'camp').reward);
  const market=w.market.camp;
  strong.bag[offer.key]=offer.amount;
  const money=market.coin+strong.bag.coin;
  assert.equal(fulfil(w,strong,'camp',offer.id),undefined);
  assert.equal(strong.bag[offer.key],0);
  assert.equal(strong.bag.coin+market.coin,money);
  assert.equal(strong.bag.coin,p.bag.coin+offer.reward);
  assert.ok(fulfil(w,strong,'camp',offer.id));
});

test('Open party panels follow a practice update without waiting for an unrelated move or purchase',()=>{
  const {w,p}=beginner();
  teach(p,180);
  const key=page=>panelStateKey(w,p,page);
  const before=key('skills'),posted=key('market'),q=commission(w,p,'camp').reward;
  p.training.skills.trail.minutes+=11;
  assert.notEqual(key('skills'),before);
  assert.equal(key('market'),posted);
  const minutes=key('skills');
  // The stall's price is unchanged. The traveller remembers spending
  // an hour gathering this timber and now finds it harder to replace.
  const acquisitions=new Map([['wood',[{receipt:'w2',kind:'work',at:0,units:1,cash:0,workMs:3600000}]]]);
  const offer=()=>impression({w,p,acquisitions},'wood',{side:'buy',site:'camp',total:4}).personal.value;
  const initial=offer();
  assert.equal(initial,4);
  p.training.feeling='hungry';
  assert.notEqual(key('skills'),minutes);
  assert.ok(offer()>initial);
  assert.equal(commission(w,p,'camp').reward,q);
  const hungry=key('market');
  assert.notEqual(hungry,posted);
  p.training.skills.trade.ability=300;
  assert.ok(commission(w,p,'camp').reward>q);
  assert.notEqual(key('market'),hungry);
});
