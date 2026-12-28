import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fieldGuide} from '../experiments/exile/frontier/front.js';
import {conversation} from '../experiments/exile/frontier/story/treaty.js';
import {context} from '../experiments/exile/frontier/life.js';
import {createWorld,addPlayer,command} from '../experiments/exile/frontier/simulation.js';
import {PLACES,OFFSETS} from '../experiments/exile/frontier/valley.js';
import {TIDE_X} from '../experiments/exile/frontier/tidewater.js';

test('How to play follows the claim at the cart, even after a detour',()=>{
  for(const [i,site] of ['mill','mill','fort'].entries()){
    const w=createWorld({seed:87201,difficulty:i?'hearth':'road'}),p=addPlayer(w,'p1');
    const app={w,p,panel:{page:'help'},touch:!!i};
    const before=fieldGuide(app);
    assert.match(before,/Meet Mara by the fire/);
    assert.match(before,i?/Tap Talk/:/Press E/);
    assert.equal(before.includes('Guard and recover'),!i);
    const choice=conversation(w,p,'mara',context(w,p),'opening').choices[i].id;
    assert(command(w,p.id,{kind:'choice',npc:'mara',choice}).ok);
    const snapshot=JSON.stringify(w),guide=fieldGuide(app);
    assert.doesNotMatch(guide,/Meet Mara by the fire/);
    assert(guide.includes('Reach '+PLACES[site].name));
    assert(guide.includes('data-value="'+site+'"'));
    assert(guide.includes(' m · ~'));
    assert(fieldGuide({...app,pin:'mine'}).includes('Reach '+PLACES.mine.name));
    assert.equal(JSON.stringify(w),snapshot);
    p.x=OFFSETS.inn;
    assert.match(fieldGuide(app),/Floor plan/);
    p.x=TIDE_X;
    assert.match(fieldGuide(app),/Sea chart/);
    p.aboard='p2';
    assert.match(fieldGuide(app),/Help the crew/);
  }
});
