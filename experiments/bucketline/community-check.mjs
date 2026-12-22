import assert from 'node:assert/strict';
import { campaign } from './campaign.js';
import { villageState, returnHome, prepared, report, spend, chapters } from './community.js';
import { rank, streak, noteFire, ledgerState } from './ledger.js';
import { stories, memories } from './stories.js';
import { advance, setup, visit } from './brigade.js';
import { restore } from './progress.js';
import { start, save, replay, play, sites, firstWatch, RUIN } from './sim.js';
import { dryBoard, replaySeason } from './season.js';
import { run } from './measure-check.mjs';

const fresh=raw=>restore({v:1,...raw},{},{});
const veteran=fresh({fires:Object.fromEntries(campaign.slice(0,10).map(m=>[m.id,m.goals]))});
assert.deepEqual(veteran.ledger.goals,['stars']);
assert.equal(veteran.town.evenings,0);
const v=villageState();
const freshFire=start({fireId:'pasture',seed:5});
let lost=freshFire;
while (!lost.outcome) lost=play(lost,[]);
const result=report(lost);
assert.equal(result.refused,0);
assert.deepEqual(result.facts[2],{home:1,goat:1});
assert.deepEqual(result.helpers,[]);
assert.deepEqual(returnHome(v,result),[0,0,-2,0,0,-2]);
assert.equal(spend(v,'thanks',2),false);
assert.equal(spend(v,'rebuild',2),true);
assert.equal(v.people[2].standing,2);
assert.equal(spend(v,'rebuild',2),false);
assert.equal(spend(v,'well'),false);
assert.equal(spend(v,'drill'),true);
assert.equal(spend(v,'sit',2),false);
assert.equal(dryBoard(1,1,v).heat[5],RUIN);
assert.equal(v.people[2].events.goat,1);

// Ali both lost a home and had a promise honoured on this recorded win.
const orders=[[5,0,1,'river',5],[2,2,4,'shed'],[4,3,4,'promise'],[1,0,1],[3,4,5],
  [0,2,3,'promise'],[0,3,4],[5,0,5],[1,0,1],[4,2,4]];
const fire=orders.reduce(play,start({v:1,fireId:'squall',seed:6}));
assert.equal(fire.outcome,'won');
const d=fresh();
const card=advance(d,fire,false);
assert.deepEqual(card.facts[3],{line:2,broken:1,barrel:1,kept:1,home:1});
assert.equal(card.facts[2].shed,1);
assert.equal(card.facts[4].rescue,1);
assert.equal(card.facts[0].collapse,2);
assert.deepEqual(chapters(d.town.people[3],3),[stories[3][3]]);
assert.equal(visit(d,false,'thanks',5),true);
assert.equal(visit(d,false,'thanks',0),false);
assert.equal(d.town.evenings,2);
assert.ok(visit(d,false,'sit',3));
assert.ok(!visit(d,false,'sit',3));
assert.equal(chapters(d.town.people[3],3).length,2);
const reload=fresh(JSON.parse(JSON.stringify(d)));
assert.deepEqual(reload.town.people[3].events,d.town.people[3].events);
assert.deepEqual(replay(reload.campaignLast),fire);
for (const story of stories) {
  assert.equal(story.length,4);
  for (const [id,en,tr] of story) assert.ok((!id || memories[id]) && en && tr && en!==tr);
}

for (const standing of [0,2,4]) for (let seed=1;seed<=6;seed++) {
  const d=fresh();
  const i=firstWatch(seed);
  d.town.people[i].standing=standing;
  const a=start({fireId:'crest',seed}), b=setup(d,campaign[5],seed);
  const expected=standing===2?a.trust:a.trust.with(i,standing===0?1:2);
  assert.deepEqual(b.trust,expected);
}
const preparedTown=villageState({works:['well','tower','bell'],drill:true});
const prep=prepared(preparedTown,2);
const normal=start({fireId:'squall',seed:2});
const ready=start({...normal,prep});
assert.equal(ready.water,6);
assert.equal(Math.max(...ready.heat),Math.max(...normal.heat));
const work=w=>start({...normal,prep:prepared(villageState({works:[w]}),2)});
assert.equal(work('well').water,7);
assert.equal(Math.max(...work('tower').heat),Math.max(...normal.heat)-1);
assert.deepEqual(ready.energy,sites.map(()=>4));
assert.deepEqual(replay(JSON.parse(JSON.stringify(save(run(ready))))),run(ready));
assert.deepEqual(start({day:'2027-01-01',prep}),start({day:'2027-01-01'}));
assert.throws(()=>replaySeason({seed:1,fires:[{moves:[],choices:[['drill']]}]}));
assert.throws(()=>replaySeason({seed:1,fires:[{moves:Array(15).fill([]),choices:[]}]}));

// A drill is still available after an easy relay. Only one short relay benefits.
const drilled=start({fireId:'buckets',prep:{shift:0,works:[],drill:true,ruin:-1}});
const relay=(s,heat)=>play({...s,heat:[heat,0,0,0,0,0],trust:[2,2,2,2,2,2],
  energy:[4,4,4,4,4,4],sparks:s.sparks.map(()=>[])},[0,0,1]);
const easy=relay(drilled,6), hard=relay(easy,8);
assert.ok(!easy.drilled && hard.drilled);
assert.equal(hard.heat[0],0);
assert.equal(relay(hard,8).heat[0],2);

const data=fresh();
for (const day of ['2020-01-02','2020-01-01','2020-01-03','2020-01-03']) {
  noteFire(data,{day,outcome:'won'},{facts:[],refused:1});
}
assert.deepEqual(streak(data.ledger,'2020-01-04'),{current:3,best:3});
assert.deepEqual(streak(data.ledger,'2020-01-05'),{current:0,best:3});
noteFire(data,{day:'2020-01-05',outcome:'lost'},{facts:[],refused:0});
assert.ok(data.ledger.goals.includes('streak'));
assert.equal(data.ledger.days.length,3);
assert.equal(rank(ledgerState({goals:['rest','dry','word']}))[0],3);

for (const fault of ['broken','goat','loss','none']) {
  const d=fresh();
  for (const p of d.town.people) p.standing=3;
  for (const fireId of ['pass','oath','crest']) {
    const mid=fireId==='oath';
    noteFire(d,{fireId,outcome:mid && fault==='loss'?'lost':'won'},
      {facts:mid?[{kept:1,[fault]:1}]:[],refused:1});
  }
  // One chapter can complete three goals. The other two carry over, through
  // a reload, to the next two different fires without new chapter credit.
  d.ledger=ledgerState(JSON.parse(JSON.stringify(d.ledger)));
  if (fault==='none') assert.deepEqual(d.ledger.pending,['goats','high']);
  for (const fireId of ['crust','ford']) noteFire(d,{fireId,outcome:'won'},{facts:[],refused:1});
  assert.deepEqual(d.ledger.pending,[]);
  const got=k=>d.ledger.goals.includes(k);
  assert.equal(got('word'),fault!=='broken' && fault!=='loss');
  assert.equal(got('goats'),fault!=='goat' && fault!=='loss');
  assert.equal(got('high'),fault!=='loss');
}

const junk=fresh({town:{people:[{standing:-1,last:{toString:'x'},events:{safe:1,sit:-1}},{standing:4}],
    works:['well',5,'bogus','tower'],drill:'true',evenings:300},seenRules:0,
  ledger:{days:['bad','2027-01-01','2027-02-30'],goals:['bad','dry'],chapter:{next:'5'}},
  dry:{seed:1,fires:[null]},campaignLast:save(fire),current:{moves:null},fires:{buckets:['heat:23','bad']}});
assert.deepEqual(junk.town.people[0],{events:{safe:1},last:'',damage:[],standing:2});
assert.equal(junk.town.people[1].standing,4);
assert.deepEqual(junk.town.works,['well','tower']);
assert.ok(!junk.town.drill && !junk.town.evenings && !junk.dry && !junk.current);
assert.deepEqual(junk.seenRules,[]);
assert.deepEqual(junk.ledger.days,['2027-01-01']);
assert.deepEqual(junk.ledger.goals,['dry']);
assert.deepEqual(junk.fires.buckets,['heat:23']);
assert.deepEqual(junk.campaignLast,save(fire));
console.log('Village memories, standing, works, ledger, seasons and malformed fields passed.');
