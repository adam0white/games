import test from 'node:test';
import assert from 'node:assert/strict';
import { appearance, addPlayer, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { randomTraveller, travellerName, CLOTH, SCARVES } from '../experiments/exile/frontier/traveller.js';
import { newFitting, preview, shuffle } from '../experiments/exile/frontier/fitting.js';
import { front } from '../experiments/exile/frontier/front.js';
import { travellerModel } from '../experiments/exile/frontier/faces.js';
import { project, wireVersion } from '../experiments/exile/frontier/protocol.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { fresh, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { settle, move, replay } from '../experiments/exile/hf/playback.js';
import { packHousehold, unpackHousehold } from '../experiments/exile/frontier/account-file.js';
import { person, animate, setGear, dispose } from '../experiments/exile/frontier/art/index.js';
import { motion } from '../experiments/exile/frontier/art/rig.js';

test('fictional names stay short, printable and filtered at admission and restore',()=>{
  for(const [input,accepted] of [['  Nin  Li ','Nin Li'],['O’Neill','O’Neill'],['Jose\u0301','José'],
    ['Søren','Søren'],['Nazim','Nazim'],['Lian-Mei','Lian-Mei'],['小林','小林']]){
    assert.equal(travellerName(input),accepted);
    assert.equal(appearance({alias:input}).alias,accepted);
  }
  const w=createWorld(),p=addPlayer(w,'p1',{alias:'Alba',frame:1,scarfDye:SCARVES[0]});
  for(const bad of ['Nazı\u202E','\u0000Ali','A\u200DB','<i>name</i>','Alba 2','A@b','a.b','abcde'.repeat(3),
    'nazi','Na-zi','Názî','fu ck','Ｈｉｔｌｅｒ','  ','-',42,null,{},[]]){
    assert.equal(travellerName(bad),'');
    assert.equal(appearance({alias:bad}).alias,undefined);
    assert.throws(()=>restore(JSON.stringify({...w,players:{p1:{...p,look:{...p.look,alias:bad}}}})));
  }
  const changed={...p,title:'Alba 3',story:{...p.story,name:'Alba 3'}};
  assert.throws(()=>restore(JSON.stringify({...w,players:{p1:changed}})));
  for(const change of [{frame:3},{frame:true},{scarfDye:'url(no)'},{alias:'  Alba'}]){
    assert.throws(()=>restore(JSON.stringify({...w,players:{p1:{...p,look:{...p.look,...change}}}})));
  }
});

test('a new fitting rolls a complete appearance once and a face roll leaves the outfit alone',()=>{
  const t={};
  newFitting(t,4);
  assert.deepEqual(t.look,randomTraveller(4));
  assert.deepEqual(appearance(t.look),t.look);
  const first=t.look;
  shuffle(t,4);
  assert.notEqual(t.look.name,first.name);
  assert.notEqual(t.look.pattern,first.pattern);
  t.look.alias='Alba';t.detail=true;
  const before=t.look;
  shuffle(t,5);
  assert.notEqual(before.pattern,t.look.pattern);
  for(const k of ['name','alias','color','scarfDye','skin','hair','frame','sex','style','beard'])assert.equal(before[k],t.look[k]);
  newFitting(t,6);
  assert.equal(t.detail,false);assert.equal(t.look.alias,undefined);
  assert.deepEqual(appearance(),{name:0,sex:'male',face:0,skin:2,hair:1,style:'crop',color:'#33536b',beard:false});
});

test('every dye names its garment and colour without announcing the palette buttons',t=>{
  const original=globalThis.document, panel={};
  globalThis.document={getElementById:id=>id==='startPanel'?panel:{dataset:{}}};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const look=randomTraveller(4);
  for(const [dye,garment,colours,fourth] of [['color','Cloth',CLOTH,'ochre'],['scarfDye','Scarf',SCARVES,'gold']]){
    front({saves:[],title:{step:'origin',look,dye}});
    const html=panel.innerHTML.split('class="fitDyes"')[1];
    assert.ok(html.includes('role="group" aria-label="'+garment+'"'));
    assert.doesNotMatch(html,/&lt;button/);
    const labels=[...html.matchAll(/data-do="style"[^>]*aria-label="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(labels.length,colours.length);
    for(const [i,label] of labels.entries())assert.match(label,new RegExp('^'+garment+' '+(i+1)+', [a-z ]+$'));
    assert.equal(labels[3],garment+' 4, '+fourth);
  }
});

test('six seats keep distinct names and fitted bodies across projections and restore',()=>{
  const w=createWorld({seed:321});
  for(let i=1;i<=6;i++){
    const p=addPlayer(w,'p'+i,{...randomTraveller(i),alias:i%2?'Ayla':'ayla'});
    assert.equal(p.title,(i%2?'Ayla':'ayla')+(i===1?'':' '+i));
    assert.equal(p.story.name,p.title);
    assert.equal(travellerModel(p).alias,undefined);
  }
  assert.equal(wireVersion,13);
  const loaded=restore(JSON.stringify(w));
  for(const p of Object.values(loaded.players)){
    const q=project(loaded,'p3').players[p.id];
    assert.equal(q.title,p.title);
    assert.deepEqual(q.look,p.look);
    if(p.id!=='p3')assert.equal(q.story.name,undefined);
  }
  const reserved=createWorld();
  assert.equal(addPlayer(reserved,'p1',{alias:'Ari'}).title,'Ari 1');
  assert.equal(addPlayer(reserved,'p2',{alias:'Mara'}).title,'Mara 2');
  assert.equal(addPlayer(reserved,'p3',{alias:'RowAn'}).title,'RowAn');
  assert.equal(addPlayer(reserved,'p4',{name:0}).title,'Rowan 4');
});

for(const [edition,options] of [['2.2',{lived:true}],['2.3',fresh]])
test(edition+' replays the exact character after file transfer and private clock restore',async()=>{
  const look=edition==='2.2'?{name:4}:{...randomTraveller(5),alias:'Seán Óg'};
  const run=settle({seed:211,difficulty:'hearth',...options,look});
  move(run,3,{x:1,z:0,yaw:1});
  const data=snapshot(run.w),back=reopen(data);
  assert.deepEqual(back.players.p1.look,appearance(look));
  assert.equal(back.players.p1.title,look.alias||'Kestrel');
  const file=exported(run.w,run.record);
  const restored=await unpackHousehold(await packHousehold(file));
  const exact=await replay(readJourney(restored.file),async()=>{});
  assert.equal(exported(exact.w,exact.record),file);
  assert.deepEqual(snapshot(exact.w),data);
});

test('a change of face or body keeps the rendered stance, even in the middle of a turn',()=>{
  const style=look=>travellerModel({id:'p1',look:appearance(look),story:{age:25,generation:1}});
  const first=style({pattern:0,sex:'male',frame:1}),last=style({pattern:10,sex:'female',frame:2,face:3,skin:5,scarfDye:SCARVES[3]});
  const actor=person(first),target=person(last);
  const pose=dt=>{
    animate(actor,{time:3.1,dt,fitting:'head',drawn:false});
    actor.updateMatrixWorld(true);
    return actor.getObjectByName('head').matrixWorld.toArray();
  };
  const positions=()=>actor.children[0].geometry.attributes.position.array;
  try{
    actor.rotation.y=2.17;
    const start=pose(.04),before=positions().slice(),end=target.children[0].geometry.attributes.position.array;
    const n=motion(actor).surface*3;
    assert.notDeepEqual(before.slice(0,n),end.slice(0,n));
    setGear(actor,last,true);
    assert.deepEqual(pose(0),start,'the support leg and animation phase changed on edit');
    assert.deepEqual(positions().slice(0,n),before.slice(0,n));
    pose(.05);
    const middle=positions().slice(0,n);
    assert.notDeepEqual(middle,before.slice(0,n));assert.notDeepEqual(middle,end.slice(0,n));
    setGear(actor,style({pattern:4,frame:1}),true);pose(0);
    assert.deepEqual(positions().slice(0,n),middle,'an interrupted edit resumes at the visible surface');
    setGear(actor,last,true);
    for(let i=0;i<6;i++)pose(.05);
    assert.deepEqual(positions(),end);
    assert.deepEqual(actor.children[0].geometry.attributes.color.array,target.children[0].geometry.attributes.color.array);
    assert.equal(motion(actor).refit,null);
    assert.equal(actor.rotation.y,2.17);
  }finally{dispose(actor);dispose(target);}
});

test('zoom and turn keep their intermediate state on reversal and skip easing with reduced motion',()=>{
  const camera=preview(),t={angle:Math.PI/4,detail:true};
  const first=camera.frame(t,.04,false);
  assert.ok(first.angle>0&&first.angle<t.angle&&first.detailMix>0&&first.detailMix<1);
  const middle=camera.frame(t,.04,false);
  const back=camera.frame({...t,detail:false},.04,false);
  assert.ok(back.detailMix<middle.detailMix&&back.detailMix>0);
  assert.ok(back.angle>middle.angle);
  assert.deepEqual(camera.frame(t,.01,true),{...t,detailMix:1});
});
