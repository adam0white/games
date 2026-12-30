// Exercise the whole renderer. A flat swatch never sees the point light
// in front of the fitting camera or the shadow cast by the nose.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:{width:1140,height:740},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240));});
  await page.route(origin+'/fitting',r=>r.fulfill({contentType:'text/html',body:
    '<body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>'}));
  await page.goto(origin+'/fitting');
  const results=await page.evaluate(async()=>{
    const {createWorld,addPlayer}=await import('/exile/frontier/simulation.js');
    const {makeView}=await import('/exile/frontier/view.js');
    const {Vector3}=await import('/kitchen/vendor/r187/three.module.js');
    const w=createWorld({seed:87201}),p=addPlayer(w,'p1');
    w.dayTime=300;
    const c=document.querySelector('canvas'),view=makeView(c,w.seed,{quality:'full'});
    const sample=document.createElement('canvas'),read=sample.getContext('2d',{willReadFrequently:true});
    sample.width=sample.height=294;
    const rows=[];
    let drift;
    const glare=[];
    try{
      // Reduced motion can show the seated then standing poses on
      // consecutive frames. The lens must keep up with that change.
      function eyeLine(task){
        w.residents.mara.task=task;
        view.frame(w,p,{speaker:'mara',line:'Seven sacks.',talkFrame:'medium',
          quality:'full',look:'river',paused:true,reduced:true,dt:1/30});
        const {x,y,z}=view.actors.get('mara').getObjectByName('socket').getWorldPosition(new Vector3());
        return view.project(x,y,z).y;
      }
      drift=Math.abs(eyeLine('rest')-eyeLine('haul'));
      // At 1× resolution some eyelashes and catchlights are narrower
      // than a pixel. Multisample antialiasing used to turn either eye
      // into a white flare during a nod, even in the shadow of the hat.
      for(const dt of [0,.102,.102]){
        view.frame(w,p,{speaker:'mara',line:'Ooh',mood:'welcome',talkFrame:'medium',
          quality:'high',look:'river',paused:true,dt});
        const socket=view.actors.get('mara').getObjectByName('socket');
        for(const s of [-1,1]){
          const {x,y,z}=socket.localToWorld(new Vector3(s*.034,0,.019)),at=view.project(x,y,z);
          read.drawImage(c,Math.round(at.x)-10,Math.round(at.y)-4,20,8,0,0,20,8);
          const pixels=read.getImageData(0,0,20,8).data;
          let hot=0;
          for(let i=0;i<pixels.length;i+=4){
            if(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]>182)hot++;
          }
          glare.push(hot);
        }
      }
      for(const look of ['river','north','ember'])for(let skin=0;skin<6;skin++){
        p.look={...p.look,style:'braid',sex:'female',face:3,hair:1,skin};
        view.reset();
        view.frame(w,p,{dt:.061,yaw:.97,pitch:.07,zoom:.87,mode:'follow',look,quality:'full',scale:1,reduced:true,
          intro:true,paused:false,portrait:true,angle:0,detail:true,speaker:null});
        const head=view.actors.get(p.id).getObjectByName('head');
        const {x,y,z}=head.localToWorld(new Vector3(0,.096,0)),at=view.project(x,y,z);
        const scale=c.width/c.clientWidth;
        read.drawImage(c,(at.x-176)*scale,(at.y-176)*scale,352*scale,352*scale,0,0,294,294);
        const pixels=read.getImageData(109,115,74,65).data;
        const red=[];
        for(let i=0;i<pixels.length;i+=4)red.push(pixels[i]);
        red.sort((a,b)=>a-b);
        rows.push({look,skin,median:red[red.length>>1],p95:red[Math.floor(.95*red.length)],
          nearWhite:red.filter(v=>v>250).length});
      }
    }finally{view.dispose();}
    return {rows,drift,glare};
  });
  const observe=async wide=>{
    const {createWorld,addPlayer}=await import('/exile/frontier/simulation.js');
    const {makeView}=await import('/exile/frontier/view.js');
    const {residentSpot}=await import('/exile/frontier/economy.js');
    const {bearing}=await import('/exile/frontier/valley.js');
    const w=createWorld({seed:87201}),p=addPlayer(w,'p1'),spot=residentSpot(w,'mara');
    const view=makeView(document.querySelector('canvas'),w.seed,{quality:'light'});
    const gaps=[.034,.033,.066,.017,.05,.029,.041,.083,.022,.025];
    const front=bearing(spot,p);
    function approach(angle){
      const yaw=front+angle;
      p.x=spot.x+Math.sin(yaw)*2.5;p.z=spot.z-Math.cos(yaw)*2.5;
      p.yaw=bearing(p,spot);
      view.reset();
    }
    const talk={speaker:'mara',paused:true,line:'Did anyone get through?',talkFrame:'medium'};
    const close={...talk,talkFrame:'close'};
    let frame=0;
    function draw(count,opts={}){
      const samples=[];
      for(let i=0;i<count;i++){
        view.frame(w,p,{dt:gaps[frame++%gaps.length],yaw:p.yaw,pitch:.17,quality:'light',...opts});
        const npc=view.actors.get('mara'),at=name=>npc.getObjectByName(name).getWorldPosition(npc.position.clone());
        const eye=at('socket'),{x,y,visible}=view.project(eye.x,eye.y,eye.z);
        const hero=view.actors.get(p.id);
        const head=hero.getObjectByName('head').getWorldPosition(hero.position.clone()).project(view.camera);
        samples.push({x,y,visible,hero:hero.visible,margin:Math.abs(head.x),hips:at('root').y-npc.position.y,
          voice:view.talking,jaw:npc.getObjectByName('jaw').rotation.x,
          depth:-eye.applyMatrix4(view.camera.matrixWorldInverse).z});
      }
      return samples;
    }
    try{
      // Mara can turn towards us while the camera is passing the
      // shield. With the words to one side try the opposite bearing.
      approach(wide?-3:-.86);
      const pass=[...draw(8),...draw(36,close),...draw(36)];
      if(wide)return {pass};
      // Both endpoint views include Mara. The straight line between
      // them passes through her face on the way in and on the way out.
      approach(Math.PI);
      const turn=[...draw(8),...draw(36,talk),...draw(14,close),...draw(36)];
      approach(.63);
      draw(8);draw(36,close);
      // An unquoted receipt can remain open throughout a shift.
      w.residents.mara.task='rest';
      const seated=draw(44,{...close,line:''});
      w.residents.mara.task='haul';
      const standing=draw(44,{...close,line:'Yes. Meet me at the mill.'});
      return {pass,turn,seated,standing};
    }finally{view.dispose();}
  };
  await page.setViewportSize({width:390,height:844});
  const {pass,turn,seated,standing}=await page.evaluate(observe,false);
  await page.setViewportSize({width:844,height:390});
  const wide=await page.evaluate(observe,true);
  assert.deepEqual(errors,[]);
  const step=rows=>Math.max(...rows.slice(1).map(({x,y},i)=>Math.hypot(x-rows[i].x,y-rows[i].y)));
  for(const rows of [pass,wide.pass]){
    const edges=rows.flatMap((q,i)=>i&&q.hero!==rows[i-1].hero?[q.hero?q.margin:rows[i-1].margin]:[]);
    assert(edges.length===2&&edges.every(m=>m>1.35),'hid the traveller in frame · '+edges.join(', '));
  }
  assert(turn.every(q=>q.visible&&q.depth>1.5),'lost Mara while circling the speaker');
  assert(step(turn)<45&&Math.abs(turn[0].y-turn.at(-1).y)<10,'did not return smoothly to the road');
  assert(seated.every(q=>!q.voice&&q.jaw===0),'the receipt was spoken');
  assert(seated.at(-1).hips<.25&&standing.at(-1).hips>.84,'did not complete both changes of stance');
  const shift=[...seated,...standing];
  assert(shift.every(q=>Math.abs(q.x-195)<52&&q.y>95&&q.y<160)&&step(shift)<25,'lost the seated speaker');
  console.log(engine,'largest eye step on approach / return and rest / haul',step(turn).toFixed(1),step(shift).toFixed(1),'px');
  const {rows,drift,glare}=results;
  assert.ok(Math.max(...glare)<=4,'a catchlight obscured the iris · '+glare.join(', '));
  assert.ok(drift<5,'a new shift displaced the speaker by '+drift.toFixed(1)+' px');
  console.log(engine,'shift change moved the eye line by',drift.toFixed(2),'px');
  console.table(rows);
  for(const [i,row] of rows.entries()){
    const label=row.look+' complexion '+row.skin;
    assert.ok(row.p95<250&&row.nearWhite<100,'retain detail in highlights · '+label);
    assert.ok(row.median>68&&row.p95-row.median>3,'readable modelling · '+label);
    if(row.skin)assert.ok(rows[i-1].median>row.median+3,'distinct from previous complexion · '+label);
  }
}finally{await browser.close();}
