// Use the party motion stream without a server. Focus and keyboard behaviour
// here require a browser, even when the player has only the map renderer.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {addPlayer, createWorld} from '../experiments/exile/frontier/simulation.js';
import {HZ} from '../experiments/exile/frontier/mechanics.js';
import {project, motion} from '../experiments/exile/frontier/protocol.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||root+'lab','package.json'))('playwright');
const engine=process.argv[2]||'chromium';
assert(['chromium','webkit'].includes(engine));
const w=createWorld({seed:7,difficulty:'road'}),p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
function frame(tick,x){
  w.tick=tick;q.x=p.x+x;q.z=p.z;
  return structuredClone(motion(w,p.id));
}
frame(0,2);
const camp=structuredClone(project(w,p.id));
const ride=Array.from({length:HZ},(_,i)=>frame(i+1,2+20*(i+1)/HZ));
const gone=frame(2*HZ,30),back=frame(3*HZ,-20);
Object.assign(p,{x:40,z:104,mounted:true});
const empty=structuredClone(project(w,p.id));
const arrival=frame(4*HZ,-4),departure=frame(5*HZ,26);

const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:390,height:803}});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1')return route.abort();
    if(url.pathname==='/experiments/exile/')return route.fulfill({contentType:'text/html',
      body:'<!doctype html><div id="veil"></div><section id="panel"></section>'});
    if(!/^\/experiments\/(exile|kitchen|kit)\//.test(url.pathname))return route.abort();
    return route.fulfill({path:root+url.pathname.slice(1),contentType:'application/javascript'});
  });
  await page.goto('http://127.0.0.1/experiments/exile/');
  await page.evaluate(async({camp,ride,gone,back,empty,arrival,departure})=>{
    const {renderPanel,syncPanelReadings}=await import('./frontier/panels.js');
    const {applyMotion}=await import('./frontier/protocol.js');
    const {stepNearby}=await import('./frontier/field-list.js');
    const host=document.getElementById('panel');
    const check=(ok,message)=>{if(!ok)throw Error(message);};
    const app={room:{code:'2222222222'},settings:{get:()=> 'medium'}};
    function show(w){
      Object.assign(app,{w,p:w.players.p1,panel:{page:'map'}});
      renderPanel(app);
      syncPanelReadings(app,host);
    }
    function move(data){applyMotion(app.w,data);syncPanelReadings(app,host);}
    const seat=()=>host.querySelector('[data-value=seat-p2]');
    const count=()=>host.querySelector('.nearbyOpen').textContent;
    show(camp);
    const atlas=host.querySelector('canvas'),row=seat(),select=host.querySelector('#destination');
    check(stepNearby(host)&&document.activeElement===row,'Q should select the closest companion');
    const open=()=>host.querySelector('.nearbyDialog:modal');
    check(open(),'Q should open the list above the map');
    const initial=count();
    let changes=0;
    for(const packet of ride){
      const before=row.textContent;
      move(packet);
      if(before!==row.textContent)changes++;
      check(document.activeElement===row&&seat()===row,'motion stole focus or replaced the button');
      check(row===row.parentNode.firstElementChild,'a rider changed the reading order in an open list');
    }
    check(row.textContent.includes('22 m east')&&row.getAttribute('aria-label').includes('22 m east'),'stale companion distance');
    check(changes<=4,'the list changed more than four times in one second');
    move(gone);
    check(!open()&&!seat()&&count()!==initial&&document.activeElement.matches('.nearbyOpen'),'departure should not target a different person');
    select.focus();
    move(back);
    check(count()===initial&&seat()?.textContent.includes('20 m west'),'missing returning companion');
    check(select===document.activeElement&&atlas===host.querySelector('canvas'),'the chart was replaced or its focus lost');
    show(empty);
    check(!stepNearby(host),'empty land should not have a selection');
    move(arrival);
    check(stepNearby(host)&&seat()===document.activeElement,'first arrival did not open on Q');
    move(departure);
    check(!open()&&!stepNearby(host)&&!seat()&&document.activeElement===host.querySelector('#heading'),'last departure should return focus to the map');
  },{camp,ride,gone,back,empty,arrival,departure});
  console.log('PASS '+engine+' · party movement, Nearby focus, arrivals and departures');
}finally{await browser.close()}
