import test from 'node:test';
import assert from 'node:assert/strict';
import { notebook, partyCopy } from '../experiments/exile/frontier/notebook.js';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { newSave, loadSlot, exportFile } from '../experiments/exile/frontier/archive.js';
import { accountGroup } from '../experiments/kit/account-sync.js';
import { travels } from '../experiments/kit/move.js';
import { householdCopy } from '../experiments/exile/frontier/households.js';
import { tickMs } from '../experiments/exile/frontier/field-notes.js';
import { DAY_LENGTH } from '../experiments/exile/frontier/mechanics.js';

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

test('Only this traveller records a purchase. Retry a full disk, continue, age it out, or hand on the house.',t=>{
  const {w,p,store,open}=start(t);
  Object.assign(w,{seq:0,events:[],tick:5*DAY_LENGTH});
  Object.assign(p,{id:'p1',purchases:{},story:{generation:1}});
  const book=open(),write=store.setItem;
  store.setItem=()=>{throw Error('quota');};
  p.purchases.wood={units:3,crowns:13};
  book.observeTrade(w,p);
  assert.equal(book.acquisitions.get('wood')[0].cash,13);
  assert.equal(open().acquisitions.size,0);
  store.setItem=write;
  book.pricesSaved(1);
  book.observeTrade(w,p);
  const [row]=open().acquisitions.get('wood');
  assert.deepEqual(row,{receipt:'b3',at:w.tick*tickMs,kind:'buy',units:3,cash:13,workMs:0});
  assert.equal(open(2).acquisitions.size,0);
  assert.equal(notebook(w,p,'party',true,1).acquisitions.size,0);
  const stale=open();
  w.tick+=28*DAY_LENGTH+1;
  book.observeTrade(w,p);
  assert.equal(book.acquisitions.size,0);
  assert.equal(open().acquisitions.size,0);
  p.story.generation++;
  book.observeTrade(w,p);
  p.purchases.wood={units:4,crowns:21};
  book.observeTrade(w,p);
  stale.rememberPrices();
  assert.equal(open().acquisitions.get('wood')?.[0].cash,8);
});

test('An older observation on a second tab cannot erase a later receipt for the same seat',t=>{
  const {w,p,copy}=start(t);
  Object.assign(w,{seq:0,events:[],tick:5*DAY_LENGTH});
  Object.assign(p,{id:'p1',purchases:{}});
  const open=()=>notebook(w,p,'party',true,461);
  const old=open(),live=open();
  w.tick+=300;
  p.purchases.grain={units:2,crowns:7};
  live.observeTrade(w,p);
  copy(old);
  assert.equal(old.acquisitions.size,0,'no future knowledge');
  const next=open();
  assert.equal(next.acquisitions.get('grain')?.[0].cash,7);
  assert.equal(next.seenPrices.get('wood').size,2);
});

test('Pier notes require a landing and a quay good, and survive beside overland quotes',t=>{
  const {open,copy,p}=start(t);
  const book=open(1,false);
  const pier={site:'roads',day:5,buy:15,sell:11,stock:3,bids:[11]};
  p.coasts=['roads'];
  book.seenPrices.set('salve',new Map([
    ['roads',pier],['green',{...pier,site:'green'}],['arch',{...pier,site:'arch',day:9}],
  ]));
  book.seenPrices.set('iron',new Map([['roads',pier]]));
  copy(book);
  assert.deepEqual(open().seenPrices.get('salve'),new Map([['roads',pier]]));
  assert.equal(open().seenPrices.get('iron'),undefined);
  assert.equal(open().seenPrices.get('wood').size,2);
  p.coasts=[];
  assert.equal(open().seenPrices.get('salve'),undefined);
  assert.equal(open(2).seenPrices.size,0);
});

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
  assert.equal(local.size,6); // Two solo slots, three distinct party seats and their order.
  for(const [k,v] of local)if(k!==recent)assert.deepEqual(Object.keys(JSON.parse(v)).sort(),['copy','difficulty','rows','seed']);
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

const party='exile:alder:prices:party',recent=party+':recent';

test('Two parties on the same seed keep separate boards on A → B → A → B',t=>{
  const {w,p,copy,local}=start(t);
  const open=id=>notebook(w,p,'party',true,id);
  const a=open(11);copy(a,4);
  local.delete(recent); // A browser with the original single party book.
  const b=open(12);
  assert.equal(b.seenPrices.size,0);
  copy(b,5);
  assert.deepEqual(open(11).seenPrices,a.seenPrices);
  assert.deepEqual(open(12).seenPrices,b.seenPrices);
  w.difficulty='hearth';
  assert.equal(open(12).seenPrices.size,0);
  w.difficulty='road';
  assert.deepEqual(open(11).seenPrices,a.seenPrices);
  w.seed++;
  const newWorld=open(11);
  assert.equal(newWorld.seenPrices.size,0);
  copy(newWorld,6);
  copy(a,3);
  assert.deepEqual(open(11).seenPrices,newWorld.seenPrices,'a stale world cannot replace the new one');
});

test('A seventh seat retires only the least recently opened book, even with an old tab open',t=>{
  const {w,p,copy,local}=start(t);
  const open=id=>notebook(w,p,'party',true,id);
  const books=[10,11,12,13,14,15].map((id,i)=>{const b=open(id);copy(b,i+1);return b;});
  assert.deepEqual(open(10).seenPrices,books[0].seenPrices);
  const seventh=open(16);
  assert.equal(seventh.seenPrices.size,0);
  copy(seventh,5);
  const saved=new Map(local);
  copy(books[1],6);
  assert.deepEqual(local,saved,'the evicted tab cannot reclaim its slot');
  for(const i of [0,2,3,4,5])assert.deepEqual(open(10+i).seenPrices,books[i].seenPrices);
  assert.deepEqual(open(16).seenPrices,seventh.seenPrices);
  assert.equal(local.size,7);
  assert.equal(open(11).seenPrices.size,0);
});

test('Alternate tabs keep changes to both parties and merge separate stalls in one seat',t=>{
  const {w,p,copy}=start(t);
  const open=id=>notebook(w,p,'party',true,id);
  const first=open(10);copy(first,4);
  const otherTab=open(10),second=open(11);copy(second,3);
  const change=(book,site,stock,day=6)=>{
    const rows=book.seenPrices.get('wood');
    rows.set(site,{...rows.get(site),day,stock,buy:4});
    book.rememberPrices();
  };
  change(first,'camp',2);
  change(second,'camp',9);
  change(otherTab,'mill',7);
  change(otherTab,'camp',8,5);
  const a=open(10).seenPrices.get('wood');
  assert.equal(a.get('camp').stock,2);
  assert.equal(a.get('mill').stock,7);
  assert.deepEqual(open(11).seenPrices,second.seenPrices);
});

test('Party storage keeps one local marker per seat and only validated prices, outside transfers and sync',async t=>{
  const {w,p,copy,local}=start(t);
  p.visited.push('fort');
  const seen=new Set();
  for(let n=0;n<6;n++){
    const id=await partyCopy('synthetic-seat-'+n);seen.add(id);
    const book=notebook(w,p,'party',true,id);copy(book);
    book.seenPrices.get('wood').set('fort',{day:6,buy:2,sell:1,stock:1,bids:[1],selector:'synthetic-seat-'+n});
    book.seenPrices.get('wood').set('mill',{day:6,buy:2,sell:1,stock:1,bids:[1,0]});
    book.rememberPrices();
  }
  assert.equal(local.size,7);
  for(const [key,text] of local){
    assert.equal(accountGroup(key),null);
    for(const mode of ['same-browser','another-device'])assert.equal(travels(key,mode),false);
    assert.doesNotMatch(key+text,/synthetic-seat/);
    const book=JSON.parse(text);
    if(key===recent){assert.deepEqual(book.sort(),[0,1,2,3,4,5]);continue;}
    assert.match(key,/^exile:alder:prices:party(?::[1-5])?$/);
    assert.deepEqual(Object.keys(book).sort(),['copy','difficulty','rows','seed']);
    assert(seen.delete(book.copy));
    assert.deepEqual(book.rows.map(r=>r[1]),['camp','mill','fort']);
    assert.deepEqual(book.rows[1],['wood','mill',5,6,0,2,[]]);
    assert.deepEqual(book.rows[2],['wood','fort',6,2,1,1,[1]]);
  }
  assert.equal(seen.size,0);
});

test('A full disk, interrupted write or lost order cannot discard an existing party book',t=>{
  const {w,p,local,store,copy}=start(t);
  const open=id=>notebook(w,p,'party',true,id);
  for(let id=1;id<=6;id++)copy(open(id),id);
  const saved=new Map(local),write=store.setItem;
  for(const fail of [key=>key===recent,key=>key!==recent]){
    store.setItem=(key,v)=>{if(fail(key))throw Error('quota');write(key,v);};
    const book=open(7);copy(book,3);
    assert.equal(book.seenPrices.get('wood').get('mill').day,3);
    assert.deepEqual(local,saved);
  }
  store.setItem=write;
  local.set(recent,'[5,5,5,5,5,5]');
  const damaged=new Map(local);
  copy(open(7),6);
  assert.deepEqual(local,damaged);
  for(let id=1;id<=6;id++)assert.equal(open(id).seenPrices.get('wood').get('mill').day,id);
});
