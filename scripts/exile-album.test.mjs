import test from 'node:test';
import assert from 'node:assert/strict';
import { caption, collections, folio, heading, yearPrint, hasDetail, printLayout } from '../experiments/exile/frontier/plates.js';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';

test('a picture carries public scenery and an in-game date only',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const before=JSON.stringify(w);
  const data=caption(w,p);
  assert.deepEqual(data,{place:'Greywood Camp',day:1,season:'spring',weather:'clear',clock:'08:00'});
  assert.equal(heading(data),'Spring · Day 1 · 08:00 · clear');
  assert.equal(JSON.stringify(w),before);
});

test('a print takes the newest view per season at one named place, even when visits arrive out of order',async()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const pictures=[];
  while(w.day<=13){
    pictures.unshift(caption(w,p));
    assert.equal(command(w,p.id,{kind:'rest'}).ok,true);
  }
  const others=pictures.slice(1);
  others.unshift({...pictures[0],place:'Long Quay'});
  const book=folio(others,'Greywood Camp');
  assert.equal(book.count,3);
  assert.deepEqual(book.missing,['winter']);
  await assert.rejects(yearPrint(book),/Four seasons/);
  const all=collections(pictures,'Long Quay');
  assert.deepEqual(all.map(x=>[x.place,x.count]),[['Greywood Camp',4],['Long Quay',0]]);
  assert.deepEqual(all[0].bySeason.map(q=>q.day),[4,8,12,13]);
  assert.deepEqual(all[0].missing,[]);
  assert.equal(pictures.length,13);
});

test('a blank frame is rejected and a mixed-format album preserves upright pictures',()=>{
  assert.equal(hasDetail(new Uint32Array(256).fill(0xff000000)),false);
  assert.equal(hasDetail(new Uint32Array(256).fill(0xffffffff)),false);
  assert.equal(hasDetail(new Uint32Array([0xfffafa49,0xfffafa47])),true);
  const upright={width:390,height:844},wide={width:1130,height:758};
  const print=printLayout({bySeason:[upright,wide,upright,upright]});
  assert(print.height>print.width);
  assert(print.top+print.pitch+print.ch+44<print.height-22);
  assert.equal(2*(print.margin+print.cw)+24,print.width);
});
