// Specification for both vocabulary and first disclosure. The third field
// is a specimen from the real caption table, the fourth its required meaning.
import assert from 'node:assert/strict';
import {step} from './sim.js';
import {words as W} from './text.js';
import {theatre} from './scenes.js';
import {oldSave} from './fixtures.mjs';
import {environment,page,Element,through,tree,trace} from './harness.mjs';
import {pathToFileURL} from 'node:url';
import {aids,prepare} from './guide.js';

export const teaching=[
  ['Grade','First pay equation',W.gradeKey(40),/Score 40.*grade/],
  ['Top grade','First maximum grade',W.gradeKey(),/Top grade/],
  ['Listener','First new listener',W.audienceGain,/listener.*pay/],
  ['Applause','First bow',W.chapters.encore[3],/applause.*give up/],
  ['Catching up','First dip after a bow',W.catchHelp,/pre-bow pay/],
  ['Request','First request for a saved move',W.askHelp,/move.*3%/],
  ['First try','First unplayed part with a pay preview',W.previewHelp,/estimates.*echoes/],
  ['Helper','First handoff',W.inHouse(W.helpers[0]),/Helper Nell.*while you are here/],
  ['Skill','First Practice with a helper',W.learnedLine(W.helpers[1],68,74),/Helper Pip.*skill.*68.*74 of 100/],
  ['Example','Helper sheet',W.helperExample(98),/example.*98 of 100/],
  ['Stretch','Moon helper sheet',W.teachShort,/five-second/],
  ['Tellings','First helper replay',W.watchingYou(W.helpers[0],7),/copies.*7 tellings/],
  ['Helper earnings','First paid interval',W.inWallet('Helpers',2384),/earned.*during play.*Already counted/],
  ['Helper rate','First paid Practice',W.helpRate,/echoes a second/],
  ['Assistant','First School placement',W.placement,/Assistants.*28%.*Sparks/],
  ['Sparks','Opening night requirement',W.sparkLine(4,6,'Lamp'),/Sparks 4 of 6.*Lamp Shows/],
  ['Lamp','Opening night part name',W.atRig('Lamp'),/Lamp part/],
  ['Records','Opening night preview',W.recordGain(2),/2% to every telling/],
  ['School repeat','School before manual class three',W.lockedOrder(2,'school'),/3 classes.*hand.*2 of 3/],
  ['Opening repeat','Part before manual opening three',W.lockedOrder(2,'open'),/3 openings here.*hand.*2 of 3/],
  ['Switch','First purchase button',W.switchCost(W.repeatNow(W.school),2),/automatically.*2 stars/],
  ['Repeat automatically','Repeat switch appears',W.switchHelp,/Keep.*switch.*automatically/],
  ['Best rate','First repeat threshold',W.orderPeak,/rewards.*time played/],
  ['Rate recovery','First reset preview',W.progressTime(0),/rate rises immediately/],
  ['Bookings','Tour scene',W.chapters.tour[2],/play for bookings/],
  ['Invitations','Answer gate',W.invitations(8),/8 of 8.*Answer/],
  ['Part links','First link map',W.thread,/How parts connect/],
  ['Critic','Call scene',W.chapters.call[1],/critic.*write/],
  ['Call','Call continues',W.partsText.call.bankOrPlay(2.8),/^Next call$/],
  ['Sections','Show progress',W.partsLeft(3),/3 Show sections/],
  ['Ring speed','Moon mastery',W.mastery,/90.*faster rings/],
  ['Timing help','General setting',W.nextPace,/Pace.*telling/],
  ['Steadiness','First low Moon score',W.tipsMeters[0],/Smooth hold/],
  ['Release','First low Moon score',W.tipsMeters[1],/Release timing/],
  ['Stars','First Trick result',W.firstStar,/First trick earns 1 star.*Bronze 60.*silver 75.*gold 90/],
  ['Peck timing','Weakest Bird score',W.rhythmTip,/Peck timing.*Lift.*three/],
  ['Prop levels','First upgraded receipt',W.propFactor,/levels.*1/],
  ['Price change','First reset with props',W.priceLine(W.wicks,134,2592),/134 echoes.*2592 echoes/],
  ['Leaving','First long return',W.leaving,/rest.*close/]
];
export function glossaryTest(rows=teaching){
  assert.equal(new Set(rows.map(r=>r[0])).size,39);
  for(const [name,when,example,meaning] of rows){
    assert.ok(when.length>=8,name);
    assert.match(example,meaning,name+' at '+when);
    assert.doesNotMatch(example,/~|undefined|NaN/);
  }
  const cast=[...W.helpers,...W.guests,...W.moreGuests,...W.pupilNames];
  assert.equal(new Set(cast.map(s=>s.split(' ').slice(1).join(' '))).size,cast.length);
  assert.ok(cast.every(s=>/^(Helper|Listener|Assistant) /.test(s)));
}
export function disclosureTest(){
  glossaryTest();
  const bad=structuredClone(teaching);
  bad.find(row=>row[0]==='Sparks')[2]='6 more points';
  assert.throws(()=>glossaryTest(bad),/Sparks at Opening/);
  const h={job:1,unlocked:[],company:{gear:{},tours:4,schools:45,completed:9,auto:{},jobs:[{job:1},{job:2}]}};
  prepare(h);
  for(const name of ['repeatschool','repeatopen'])assert.equal(aids[name](h),false);
  for(let n=0;n<4;n++){
    h.manualOpen[1]=h.manual.school=n;
    assert.equal(aids.repeatopen(h),n===3);
    assert.equal(aids.repeatschool(h),n===3);
  }
  h.job=2;
  assert.ok(!aids.repeatopen(h) && aids.repeatschool(h));
  assert.deepEqual(h.company.auto,{});
}
export async function sceneTest(){
  environment();
  const keys=['moon','encore','bird','tour','bite','school','lamp','open','call','street','answer','towns','night'];
  assert.deepEqual(Object.keys(W.chapters),keys);
  const elements={},get=id=>elements[id]??=new Element();
  Object.assign(get('sceneArt'),{width:480,height:320});
  const audio={paper(){},note(){}}, seen=[];
  const show=theatre(get,audio,()=>true,(id,replay)=>seen.push([id,replay]));
  for(const id of keys){
    show.start(id);
    for(let t=0;t<900;t++){
      if(t && t%300===0)get('sceneContinue').click();
      assert.equal(get('sceneContinue').textContent,W.continueScene);
      assert.equal(get('sceneSkip').textContent,W.skip);
      assert.ok(get('scene').open);
      assert.equal(get('sceneSkip').disabled,false);
      assert.equal(get('sceneSkip').hidden,false);
      assert.equal(get('sceneLine').textContent,W.chapters[id][1+Math.floor(t/300)]);
      show.step();
    }
    assert.ok(get('scene').open);
    get('sceneSkip').click();
    assert.ok(!get('scene').open);
    assert.deepEqual(seen.at(-1),[id,false]);
    show.start(id,true);
    for(let t=0;t<180;t++)show.step();
    get('sceneSkip').click();
    assert.deepEqual(seen.at(-1),[id,true]);
  }
  const p=await page(320,568,undefined,'',false,false);
  p.press('begin');p.frame();p.frames(100);
  assert.equal(p.get('stage').dataset.guide,'show');
  // Migrate a save made while the old chapter was on screen.
  const old=p.state();old.run.chapters=[];old.run.inScene='moon';
  const q=await page(320,568,JSON.stringify(old),'',false,false);
  q.press('begin');q.frame();q.frames(181);
  assert.ok(!q.get('scene').open && q.state().run.chapters.includes('moon'));
  // Exercise the actual rod release, signal and renderer at known offsets.
  const {create,sets,bots}=await import('./jobs/bird/rules.js');
  const {mount}=await import('./jobs/bird/view.js');
  for(const [offset,verdict] of [[-10,'Early'],[0,'On beat'],[12,'Late']]){
    const calls=[], signals=[];
    const view=mount(document.createElement('canvas'),{sound:{
      note:()=>calls.push('note'),knock:loud=>calls.push(loud?'strike':'knock')
    }});
    const sim=create({seed:12,mode:'take',set:sets(12,1),inherit:{}});
    for(let n=0;n<2400;n++){
      const g=sim.view();
      const input=bots.careful(sim);
      if(g.f.peck){
        input.down=g.t+1!==g.f.beat+offset;
        delete input.key;
      }
      sim.step(input);
      const state=sim.view();
      state.host=true;
      if(state.signal?.tick===state.tickCount)signals.push(state.signal.kind);
      if(state.peckAt===state.tickCount){
        assert.equal(state.peckOffset,offset);
        const paint=trace(()=>view.draw(state));
        assert.ok(paint.some(([op,label])=>op==='fillText' && label===verdict),verdict);
        break;
      }
      if(state.signal?.tick===state.tickCount)view.draw(state);
    }
    assert.deepEqual(signals.filter(s=>s==='lead'),['lead','lead']);
    assert.ok(calls.includes('strike') && calls.includes('note'));
    if(offset>=0)assert.ok(calls.includes('knock'));
    view.dispose();
  }
  console.log('PASS Bird renderer and sound calls for early, exact and late releases');
  const r=await page(320,568,q.leave(),'',false,false);
  assert.ok(!r.get('scene').open);
  const data=JSON.stringify({...oldSave(),at:Date.now()});
  const base=await page(320,568,data);through(base);
  const save=base.state(),h=save.run;
  h.company.stars=0;
  assert.ok(h.company.jobs[0].rehearsal.openings>0);
  h.company.jobs[0].rehearsal.points=4;
  h.unlocked=h.unlocked.filter(id=>!['orders','stars'].includes(id));
  const load=async()=>{
    const surface=await page(320,568,JSON.stringify({...save,at:Date.now()}));
    through(surface);return surface;
  };
  for(const count of [2,3]){
    h.manual.school=count;
    const s=await load();s.click('school');through(s);
    assert.ok(s.get('planOrderschool').hidden);
    s.click('close');s.click('stars');
    const offer=s.get('wares').children.flatMap(row=>row.children).find(b=>b.dataset.action==='license-school');
    assert.ok(offer.disabled);
    assert.equal(offer.textContent.includes(W.frame.afterSchool),count<3||h.company.schools<3);
    s.click('close');
    assert.match(s.get('openingName').textContent,/8 more sparks/);
    assert.ok(!s.get('openingCost'));
    assert.ok(Math.abs(parseFloat(s.get('openingRow').style['--fill'])-100/3)<.01);
  }
  const library=await load();
  library.click('library');
  const replay=library.get('archive').children[1];
  assert.ok(replay.getAttribute('aria-label').startsWith(W.replayScene));
  replay.click();
  // The Book queues replays during the initial quiet period. Measure
  // the three seconds in the scene independently of that wait.
  for(let i=0;i<1320 && !library.get('scene').open;i++)library.frame();
  assert.ok(library.get('scene').open);
  const before=library.state().run.company;
  library.frames(180);library.skipScene();
  assert.ok(library.get('drawer').open && !library.get('scene').open);
  const after=library.state().run.company;
  const elapsed=after.work-before.work;
  assert.ok(elapsed>=2.99 && elapsed<=3.1);
  // A replay may earn the same passive income as any other sheet.
  const expected=step(structuredClone(before),3);
  const rounded=o=>JSON.parse(JSON.stringify(o,(_,x)=>typeof x==='number'?+x.toPrecision(10):x));
  assert.deepEqual(rounded(after),rounded(expected));
  assert.ok(tree(library.get,'archive').length);
  console.log('PASS Book replay, only passive progress, paid repeat gates, 4 of 12 Sparks');
  console.log('PASS 13 chapters × 900 ticks, explicit Continue, replay, interrupted and completed reload');
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  disclosureTest();await sceneTest();
}
