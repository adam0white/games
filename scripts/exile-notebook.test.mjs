import test from 'node:test';
import assert from 'node:assert/strict';
import { notebook, partyCopy } from '../experiments/exile/frontier/notebook.js';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { newSave, loadSlot, exportFile } from '../experiments/exile/frontier/archive.js';
import { householdCopy } from '../experiments/exile/frontier/households.js';

function start(t){
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),local=new Map();
  const store={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)};
  Object.defineProperty(globalThis,'localStorage',{value:store,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'localStorage',saved);else delete globalThis.localStorage;});
  const w={seed:42,day:6,difficulty:'road'},p={visited:['camp','mill']};
  const owners=new Map();
  let next=0;
  const open=(slot=1,resume=true)=>{
    if(!resume||!owners.has(slot))owners.set(slot,++next);
    return notebook(w,p,slot,resume,owners.get(slot));
  };
  const copy=(q,day=5)=>{
    q.seenPrices.set('wood',new Map([
      ['camp',{site:'camp',day,buy:0,sell:3,stock:0,bids:[3,6]}],
      ['mill',{site:'mill',day,buy:6,sell:0,stock:2,bids:[]}],
    ]));
    q.rememberPrices();
  };
  return {open,copy,w,p,store,local};
}

test('The notebook follows Continue but never another seat, fresh game, import or reused seed',t=>{
  const {open,copy,w,local}=start(t);
  const first=open(1,false);
  copy(first);
  assert.deepEqual(open().seenPrices,first.seenPrices);
  assert.equal(open(2).seenPrices.size,0);assert.equal(open('party').seenPrices.size,0);
  const party=open('party',false);copy(party);
  assert.deepEqual(open('party').seenPrices,party.seenPrices);
  assert.equal(open('party',false).seenPrices.size,0);
  const replacement=open(1,false);
  assert.equal(replacement.seenPrices.size,0);
  copy(first);
  assert.equal(open(1).seenPrices.size,0,'a stale tab cannot replace a new notebook');
  copy(replacement);
  w.seed++;
  assert.equal(open().seenPrices.size,0);
  assert.equal(local.size,3);
  for(const v of local.values())assert.deepEqual(Object.keys(JSON.parse(v)).sort(),['copy','difficulty','rows','seed']);
});

test('Future dates, unknown stalls, corrupt bids and unvisited sites are ignored separately',t=>{
  const {open,copy,w,p,store}=start(t);
  const book=open();copy(book);w.day=4;
  assert.equal(open().seenPrices.size,0);
  w.day=6;p.visited.pop();
  assert.equal(open().seenPrices.get('wood').size,1);
  const key='exile:alder:prices:1',date=JSON.parse(store.getItem(key));
  for(const row of [
    ['coal','camp',7,2,1,1,[1]],['grain','camp',4,0,6,1,[6]],['bread','camp',5,8,1,2,[3]],
    ['arrow','camp',1,4,2,1,[2,1]],['stone','camp',1,5,2,1,[2,3,4,5,6,7,8]],
    ['iron','camp',2,3,1,2,[1,88]],['rope','camp',3,4,1,-1,[1]],['wood','__proto__',1,2,1,1,[1]],
    [null,'camp',1,4,2,1,[2]],null,{},'',
  ])date.rows.push(row);
  store.setItem(key,JSON.stringify(date));
  assert.deepEqual([...open().seenPrices.keys()],['wood']);
  store.setItem(key,'{');
  assert.equal(open().seenPrices.size,0);
});

test('A full disk does not block trade or discard current-session prices',t=>{
  const {open,copy,store}=start(t);
  store.setItem=()=>{throw Error('quota');};
  const book=open();copy(book);
  assert.equal(book.seenPrices.get('wood').get('camp').sell,3);
});

test('A failed notebook reset cannot bring prices into another household, even after reload',t=>{
  const {w,p,copy,store}=start(t);
  const open=(owner,resume=true)=>notebook(w,p,1,resume,owner);
  const first=open(73,false);copy(first);
  const write=store.setItem;
  store.setItem=()=>{throw Error('quota');};
  const replacement=open(74,false);
  assert.equal(replacement.seenPrices.size,0);
  assert.deepEqual(open(73).seenPrices,first.seenPrices);
  store.setItem=write;
  assert.equal(open(74).seenPrices.size,0);
  copy(first);
  assert.equal(open(74).seenPrices.size,0);
});

test('A second tab reading a different stall cannot roll back a new quote in the same household',t=>{
  const {open,copy,w,p}=start(t);
  copy(open());
  const a=open(),b=open();
  const note=(book,site,stock)=>{
    const rows=book.seenPrices.get('wood');
    rows.set(site,{...rows.get(site),day:6,stock,buy:4});
    book.rememberPrices();
  };
  note(a,'camp',2);
  note(b,'mill',7);
  const later=open().seenPrices.get('wood');
  assert.equal(later.get('camp').stock,2);
  assert.equal(later.get('mill').stock,7);
  const behind=notebook(w,{visited:['camp']},1,true,1);
  assert.equal(behind.seenPrices.get('wood').has('mill'),false);
  note(behind,'camp',3);
  assert.equal(notebook(w,p,1,true,1).seenPrices.get('wood').get('mill').stock,7);
});

test('An existing household can record a board and reload before the first autosave after an update',t=>{
  const {w,p,copy}=start(t);
  const old={revision:crypto.randomUUID()};
  const open=head=>notebook(w,p,1,true,householdCopy(head));
  const first=open(old);copy(first);
  assert.deepEqual(open({...old}).seenPrices,first.seenPrices);
  const saved={revision:crypto.randomUUID(),priceCopy:householdCopy(old)};
  assert.deepEqual(open(saved).seenPrices,first.seenPrices);
  assert.equal(open({revision:crypto.randomUUID()}).seenPrices.size,0);
});

test('Only a committed save can take the notebook. A retry keeps the prices seen while storage was unavailable.',t=>{
  const {w,p,copy,store}=start(t);
  const first=notebook(w,p,1,false,73);copy(first);
  const fresh=notebook(w,p,1,false);
  copy(fresh,6);
  assert.deepEqual(notebook(w,p,1,true,73).seenPrices,first.seenPrices);
  const write=store.setItem;
  store.setItem=()=>{throw Error('quota');};
  fresh.pricesSaved(74);
  store.setItem=write;
  fresh.pricesSaved(74);
  copy(first);
  assert.deepEqual(notebook(w,p,1,true,74).seenPrices,fresh.seenPrices);
});

test('An early-edition slot follows successful saves and rejects a different household brought to the same slot',t=>{
  const {store,copy}=start(t);
  const make=name=>{
    const w=createWorld({seed:17,difficulty:'hearth'});
    addPlayer(w,'p1',{name});
    return w;
  };
  const w=make(0),book=notebook(w,w.players.p1,1,false);
  const save=newSave(1,book.pricesSaved);
  assert.equal(save(w),'');
  copy(book,1);
  const stale=newSave(1,book.pricesSaved);
  tick(w);
  assert.equal(save(w),'');
  assert.match(stale(make(1)),/Another tab/);
  const resume=()=>{
    const {w,p,revision}=loadSlot(1);
    return notebook(w,p,1,true,revision);
  };
  assert.equal(resume().seenPrices.get('wood').get('camp').sell,3);
  const second=make(1);
  store.setItem('exile:alder:slot-1',JSON.stringify({...JSON.parse(exportFile(second)),when:Date.now()}));
  assert.equal(resume().seenPrices.size,0);
  assert.deepEqual(Object.keys(JSON.parse(store.getItem('exile:alder:slot-1'))).sort(),['body','format','sum','when']);
});

test('Return to party needs the same seat. An unavailable digest leaves the book in memory only.',async t=>{
  const {w,p,copy,local}=start(t);
  const open=async selector=>notebook(w,p,'party',true,await partyCopy(selector));
  const first=await open('first-synthetic-seat');copy(first);
  assert.deepEqual((await open('first-synthetic-seat')).seenPrices,first.seenPrices);
  const failed=t.mock.method(crypto.subtle,'digest',()=>{throw Error('unavailable');});
  const unreadable=await open('first-synthetic-seat');
  failed.mock.restore();
  assert.equal(unreadable.seenPrices.size,0);
  copy(unreadable,6);
  assert.deepEqual((await open('first-synthetic-seat')).seenPrices,first.seenPrices);
  assert.doesNotMatch([...local.values()].join(''),/synthetic-seat/);
  assert.equal((await open('other-synthetic-seat')).seenPrices.size,0);
});
