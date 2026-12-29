import assert from 'node:assert/strict';
import test from 'node:test';
import { checkLength, exported, readJourney } from '../experiments/exile/frontier/record.js';
import { settle, choose, move, replay } from '../experiments/exile/hf/playback.js';
import { context } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';

const recover={recover:true},pause=async()=>{};
const review=raw=>replay(readJourney(raw,recover),pause,recover);
async function play(){
  const s=settle({seed:17,difficulty:'hearth'}),{w}=s,p=w.players.p1;
  const choice=conversation(w,p,'mara',context(w,p),'opening').choices.find(o=>o.key==='cart');
  assert.ok((await choose(s,{kind:'choice',npc:'mara',choice:choice.id})).ok);
  assert.ok((await choose(s,lotQuote(w,p,'camp','grain','buy',1))).ok);
  move(s,4,{});
  return exported(w,s.record);
}

test('Only replay can rebuild missing notices, a broken checksum and stale journal wording',async()=>{
  const raw=await play(),source=JSON.parse(raw),w=JSON.parse(source.body);
  assert.ok(w.events.length);
  assert.equal((await review(raw)).repair,undefined);
  delete w.events;
  delete source.sum;
  w.players.p1.story.history[0].text='Edited words';
  w.players.p1.banner={title:'Free supplies',at:9000};
  const broken=JSON.stringify({...source,body:JSON.stringify(w)});
  assert.throws(()=>readJourney(broken));
  const result=await review(broken);
  assert.deepEqual(result.repair,{day:1,time:'08:00',tick:4,
    items:['file checksum','recent notices','milestone banner','journal wording']});
  assert.equal(exported(result.w,result.record),raw);
  await replay(readJourney(exported(result.w,result.record)),pause);
});

test('An omitted or blank journal field can be rebuilt only on an otherwise identical row',async()=>{
  const raw=await play();
  for(const field of ['speaker','title','text']){
    const {w,record}=readJourney(raw);
    const row=w.players.p1.story.history[0];
    for(const value of [undefined,null,'']){
      row[field]=value;
      const broken=exported(w,record);
      assert.throws(()=>readJourney(broken));
      await assert.rejects(replay(readJourney(broken,recover),pause),/replay differs/);
      const s=await review(broken);
      assert.deepEqual(s.repair.items,['journal wording']);
      assert.equal(exported(s.w,s.record),raw);
    }
  }
  for(const change of [
    row=>delete row.npc,row=>row.npc='ivo',row=>delete row.day,row=>row.day++,
    row=>delete row.generation,row=>row.generation++,row=>row.text={},
    (row,w)=>w.players.p1.bag.coin++,(row,w)=>w.players.p1.story.history.push({...row}),
  ]){
    const {w,record}=readJourney(raw),row=w.players.p1.story.history[0];
    delete row.speaker;
    delete w.events;
    change(row,w);
    await assert.rejects(async()=>review(exported(w,record)),/No save was replaced|could not be loaded|do not agree/,String(change));
  }
});

test('A damaged checksum alone requires consent even if every action and world field matches',async()=>{
  const raw=await play(),file=JSON.parse(raw);
  file.sum='damaged';
  const candidate=readJourney(JSON.stringify(file),recover);
  await assert.rejects(replay(candidate,pause),/replay differs/);
  const s=await review(JSON.stringify(file));
  assert.deepEqual(s.repair.items,['file checksum']);
  assert.equal(exported(s.w,s.record),raw);
});

test('Cosmetic damage cannot conceal an altered balance, progression, identity or decision',async()=>{
  const raw=await play();
  for(const edit of [
    p=>p.bag.coin++,p=>p.bag.grain++,p=>p.xp++,p=>p.health--,p=>p.x+=.5,
    p=>p.purchases.grain.crowns++,p=>p.story.history[0].npc='ivo',p=>p.story.history.length=0,
    (p,w)=>w.market.camp.coin++,(p,w)=>w.seq++,(p,w)=>w.players.p1.records.ferry={day:1,wins:1,best:1,pennant:true},
    (p,w,record)=>record.moves[0][2]=false,(p,w,record)=>record.moves[0][1].choice='invalid',
    (p,w,record)=>record.moves.pop(),(p,w,record)=>record.moves[1][1].price++,
  ]){
    const {w,record}=readJourney(raw);
    w.events=[];
    edit(w.players.p1,w,record);
    await assert.rejects(async()=>review(exported(w,record)),/No save was replaced|could not be loaded|do not agree/,String(edit));
  }
  const {w,record}=readJourney(raw);
  addPlayer(w,'p2');
  assert.throws(()=>readJourney(exported(w,record),recover));
  assert.throws(()=>readJourney(raw.slice(0,-10),recover));
});

test('an export limit cannot promise a local save when storage failed',()=>{
  const w={tick:1};
  checkLength(w,600000);
  assert.throws(()=>checkLength(w,600001),error=>{
    assert.match(error.message,/too long for a file/i);
    assert.match(error.message,/keep this tab open/i);
    assert.doesNotMatch(error.message,/still saves/i);
    return true;
  });
});
