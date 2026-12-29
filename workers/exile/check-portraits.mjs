// Exercise the whole renderer. A flat swatch never sees the point light
// in front of the fitting camera or the shadow cast by the nose.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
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
      // The first HF shift can arrive just after Talk. The speaker is
      // already standing while the last visible assignment is still rest.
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
  assert.deepEqual(errors,[]);
  const {rows,drift,glare}=results;
  assert.ok(Math.max(...glare)<=4,'a catchlight obscured the iris · '+glare.join(', '));
  assert.ok(drift<5,'a new shift displaced the standing speaker by '+drift.toFixed(1)+' px');
  console.log(engine,'shift change moved the eye line by',drift.toFixed(2),'px');
  console.table(rows);
  for(const [i,row] of rows.entries()){
    const label=row.look+' complexion '+row.skin;
    assert.ok(row.p95<250&&row.nearWhite<100,'retain detail in highlights · '+label);
    assert.ok(row.median>68&&row.p95-row.median>3,'readable modelling · '+label);
    if(row.skin)assert.ok(rows[i-1].median>row.median+3,'distinct from previous complexion · '+label);
  }
}finally{await browser.close();}
