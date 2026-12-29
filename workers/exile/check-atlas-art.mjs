// Draw real frames from the authority on an unobscured canvas. Read pixels in
// world coordinates so a marker, HUD label or DOM node cannot satisfy a check.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{args:['--disable-gpu']}:{});
try{
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.route(origin+'/atlas-art',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'}));
  await page.goto(origin+'/atlas-art');
  const failures=await page.evaluate(async()=>{
    const {atlas}=await import('/exile/frontier/atlas.js');
    const {createWorld,addPlayer}=await import('/exile/frontier/simulation.js');
    const {riverX,blocked,BUILDINGS,LIMIT}=await import('/exile/frontier/valley.js');
    const {jaySites}=await import('/exile/frontier/nature-sites.js');
    const {moveHero}=await import('/exile/frontier/mechanics.js');
    const {NEEDLE_ROUTE,NEEDLE_BELL,needleSection}=await import('/exile/frontier/needle.js');
    const canvas=document.querySelector('canvas'),view=atlas(canvas),c=canvas.getContext('2d');
    const w=createWorld({seed:87201}),failures=[];
    addPlayer(w,'p1');
    const p=w.players.p1;
    const check=(ok,msg)=>{if(!ok)failures.push(msg)};
    function render(q,yaw=0){
      p.x=q.x;p.z=q.z;
      const before=JSON.stringify(w);
      view.frame(w,p,{yaw,pitch:.17,mode:'follow',zoom:1,reduced:true});
      check(before===JSON.stringify(w),'Map mutated the simulation');
    }
    const at=q=>view.project(q.x,null,q.z);
    function light(q){
      const {x,y,visible}=at(q);
      if(!visible)throw Error('Expected visible sample '+JSON.stringify(q));
      const [r,g,b]=c.getImageData(x,y,1,1).data;
      return r*.21+g*.72+b*.07;
    }
    // Compare the stone steps with the impassable shoulder on BOTH sides
    // of every flight, including the section tapering into the landing.
    for(let i=0;i<NEEDLE_ROUTE.length-1;i++){
      render(needleSection(i,.11),i*.52);
      for(const side of [-1,1]){
        let total=0,distinct=0;
        for(let n=0;n<17;n++){
          const t=.35+.018*n,a=needleSection(i,t,side*.33),b=needleSection(i,t,side*1.14);
          if(blocked(w,a.x,a.z)||!blocked(w,b.x,b.z))throw Error('Bad stair fixture');
          if(light(a)-light(b)>34)distinct++;
          total++;
        }
        check(distinct>=total*.6,'Stair '+i+' side '+side+' blends into cliff ('+distinct+'/'+total+')');
      }
    }
    render(NEEDLE_BELL,3.81);
    const bell=at(NEEDLE_BELL);
    const detail=c.getImageData(bell.x-100,bell.y-225,200,145).data;
    let bronze=0;
    for(let i=0;i<detail.length;i+=4)if(detail[i]>190&&detail[i+1]>113&&detail[i+1]-detail[i+2]>58)bronze++;
    check(bronze>320,'No bronze bell over the survey platform');
    // An ordinary rise of just 7 cm changes the result. Old paper stayed
    // cached for a 14 cm rise, and the old colour boundary was 9 cm late.
    const ford={x:riverX(-111,w.seed),z:-111};
    function fordAt(flood){
      w.flood=flood;
      render({x:ford.x-3,z:ford.z});
      const rider={...p,...ford,mounted:true,horse:{...p.horse}};
      moveHero(w,rider);
      return {swimming:rider.swimming,light:light(ford)};
    }
    const low=fordAt(.44),high=fordAt(.51),again=fordAt(.44);
    check(!low.swimming&&high.swimming&&!again.swimming,'Bad ford fixture');
    check(low.light-high.light>45&&again.light-high.light>45,'Ford does not change with dismount depth');
    // Compare the same solid cottage viewed from both sides. A coloured
    // roof alone will not leave a shadowed wall along the near edge.
    const hut=BUILDINGS.find(b=>b.site==='fort'&&b.kind==='cottage');
    for(const s of [-1,1]){
      const angle=hut.angle+(s===1?0:Math.PI);
      const q=(x,z)=>({x:hut.x+x*Math.cos(angle)+z*Math.sin(angle),z:hut.z-x*Math.sin(angle)+z*Math.cos(angle)});
      const face=hut.depth*.5;
      render(q(0,face+3),-angle);
      let wall=0;
      for(let i=-7;i<=7;i++){
        const inside=q(i*.3,face-.27),outside=q(i*.3,face+.72);
        if(!blocked(w,inside.x,inside.z)||blocked(w,outside.x,outside.z))throw Error('Bad cottage fixture');
        if(light(outside)-light(inside)>58)wall++;
      }
      check(wall>=9,'Cottage near wall does not stand out from the path ('+wall+'/15)');
    }
    const grove=jaySites()[0];
    for(const q of [grove,...grove.plots]){
      render({x:q.x+2,z:q.z+1});
      check(blocked(w,q.x,q.z)&&light(q)<110,'Invisible collision at '+q.id);
    }
    // Test each edge over a few metres. The short hatching on the far
    // side of the line can be as light as grass at an individual pixel.
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2;
      const edge=(x,d)=>({x:x*Math.cos(a)-(LIMIT-d)*Math.sin(a),z:-x*Math.sin(a)-(LIMIT-d)*Math.cos(a)});
      render(edge(-31,3),-a);
      const drops=[];
      for(let i=0;i<13;i++)drops.push(light(edge(-30+i*.217,.7))-light(edge(-30+i*.217,-.7)));
      check(drops.sort((x,y)=>x-y)[6]>78,'No cliff at valley boundary '+k);
    }
    // The actual mine wolf must differ from a person, even with identical
    // heading, location, weather and camera. Test all outdoor foes too.
    const den=w.enemies.find(q=>q.x>1900&&q.kind==='wolf');
    den.yaw=Math.PI/2;
    render({x:den.x+3,z:den.z+2});
    const xy=at(den);
    const metre=at({x:den.x+1,z:den.z}).x-xy.x;
    // Check the head and tail beyond a human's shoulders. Stay above the
    // ring and well inside the heading arrow. A tunic recolour must fail.
    const profile=()=>[-1,1].map(side=>c.getImageData(xy.x+metre*side-6,xy.y-metre*.875,12,26).data);
    const wolf=profile(),health=den.health;
    den.health=0;render(p);
    for(const [index,blank] of profile().entries()){
      let changed=0;
      for(let i=0;i<blank.length;i+=4)if(Math.abs(blank[i]-wolf[index][i])>30)changed++;
      check(changed>55,'Missing wolf '+(index?'muzzle':'tail'));
    }
    den.health=health;
    const drawings=[];
    for(const kind of ['wolf','raider','archer','captain']){
      den.kind=kind;
      render(p);
      const pixels=c.getImageData(xy.x-72,xy.y-105,144,115).data;
      for(const other of drawings){
        let different=0;
        for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-other[i])>32)different++;
        check(different>220,kind+' has the same silhouette as a previous foe');
      }
      drawings.push(pixels);
    }
    // One unchanged speaker with no mood change. The atlas must use the
    // actual sleep state and release its cached seated pose on waking.
    const wake={...p,x:-31,z:10};
    const portrait=asleep=>{
      w.postTraffic=asleep?{varric:{action:'sleep',until:w.tick+600}}:{};
      view.frame(w,wake,{yaw:0,pitch:.17,mode:'follow',zoom:1,reduced:true,speaker:'varric'});
      return c.getImageData(42,102,324,426).data;
    };
    const awake=portrait(false),sleeping=portrait(true),returned=portrait(false);
    let moved=0;
    for(let i=0;i<awake.length;i+=4)if(Math.abs(awake[i]-sleeping[i])>28)moved++;
    check(moved>1400,'Sleeping speaker still upright');
    check(awake.every((v,i)=>v===returned[i]),'Sleeper never woke');
    view.dispose();
    return failures;
  });
  assert.deepEqual(failures,[]);
  console.log(engine,'PASS map stairs, cliffs, survey bell, rising and receding ford, walls, grove, cave wolf and human foes');
}finally{await browser.close();}
