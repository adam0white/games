import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, connect, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { fresh, openValley } from '../experiments/exile/hf/host.js';
import { seaObjective, windDial } from '../experiments/exile/frontier/sailing-guide.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';

function show(w,p,page='party',solo=false){
  const view=structuredClone(project(w,p.id)),self=view.players[p.id];
  const host={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='.scroll'?{scrollTop:0}:null};
  const old=globalThis.document;
  globalThis.document={getElementById:()=>host};
  try{
    renderPanel({w:view,p:self,room:solo?null:{code:'2222222222'},panel:{page},settings:{get:()=>'tree'}});
    return {html:host.innerHTML,key:panelStateKey(view,self,page)};
  }finally{
    if(old)globalThis.document=old;else delete globalThis.document;
  }
}
const act=(w,p,a)=>assert.deepEqual(command(w,p.id,a).ok,true,a.kind);
const wait=(w,n)=>{for(let i=0;i<n;i++)tick(w);};
function paused(w,p,mode){
  for(const page of ['pack','pause']){
    const text='Resume '+mode+' · '+Math.ceil((p.until-w.tick)/20)+'s';
    const html=show(w,p,page,true).html;
    const button=html.match(/<button [^>]*data-do="close"[^>]*>(?:(?!<\/button>)[\s\S])*<\/button>/g)?.find(b=>b.includes(text));
    assert.ok(button&&!button.includes('disabled'),page+' · '+text);
    const footer=html.match(/<footer class="where">([\s\S]*?)<\/footer>/)?.[1];
    assert.ok(footer?.includes(text),'Resume stays outside the scrolling page');
    assert.equal(html.split(text).length-1,1);
  }
  assert.doesNotMatch(show(w,p,'pack').html,/Resume (cart|ferry|tow)/);
}

test('the ferry distinguishes play time from valley time before boarding',()=>{
  for(const [dayLength,seconds] of [[6000,6.25],[12000,12.5]]){
    const w=openValley({seed:258,difficulty:'road',...fresh,dayLength});
    const p=addPlayer(w,'p1');
    Object.assign(p,{x:PLACES.harbour.x,z:PLACES.harbour.z});
    const {html}=show(w,p,'ferry');
    assert.ok(html.includes(seconds+'s of play'));
    assert.ok(html.includes('30 game minutes'));
    assert.ok(html.includes('08:30'));
  }
});

test('Only public motion and arrival identify a passenger. No bout can start until both travellers are free.',()=>{
  for(const lived of [null,false,true]){
    const w=(lived===null?createWorld:openValley)({seed:258,difficulty:'road',lived});
    const p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
    const before=show(w,q);
    assert.match(before.html,/Invite to bout/);
    p.visited.push('mill');
    const ticket=cartTicket(w,p,'mill');
    assert.equal(ticket.ticks,265);
    act(w,p,ticket);
    const peer=project(w,q.id).players.p1;
    assert.equal(peer.cart,undefined);
    const riding=show(w,q);
    assert.notEqual(before.key,riding.key);
    assert.match(riding.html,/Cart · Arrive 09:03/);
    assert.ok(!riding.html.includes(PLACES.mill.name));
    for(const rider of [p,q])assert.doesNotMatch(show(w,rider).html,/Invite to bout|Accept bout/);
    for(const [from,to] of [[q,p],[p,q]]){
      const state=JSON.stringify(w);
      assert.equal(command(w,from.id,{kind:'duel',id:to.id}).ok,false);
      assert.equal(JSON.stringify(w),state);
    }
    paused(w,p,'cart');
    act(w,p,{kind:'alight',id:ticket.id,since:p.since});
    assert.match(show(w,q).html,/Invite to bout/);
    act(w,q,{kind:'duel',id:p.id});
    assert.match(show(w,p).html,/Accept bout/);
    act(w,p,{kind:'duel',id:q.id});
    assert.equal(p.duel,q.id);
  }
});

test('Passing the helm changes who steers and keeps each chart private',()=>{
  const w=openValley({seed:7,difficulty:'hearth',...fresh});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  for(const p of [a,b]){
    Object.assign(p,{x:PLACES.harbour.x,z:PLACES.harbour.z});
    act(w,p,{kind:'passage',ticks:125});
  }
  wait(w,125);
  const goal=p=>{
    const v=structuredClone(project(w,p.id));
    return seaObjective(v,v.players[p.id]);
  };
  const crew=p=>show(w,p,'crew').html;
  act(w,a,{kind:'sail',id:'roads'});
  act(w,b,{kind:'join',id:a.id});
  act(w,a,{kind:'course',id:'green'});
  assert.equal(goal(a).title,'Make for Orchard Priory');
  assert.equal(goal(b).title,a.title+' steers');
  assert.equal(goal(b).here,true);
  assert.match(crew(b),/Your chart · No course set.*Only the skipper steers.*Land at South Roads/);
  assert.doesNotMatch(crew(b),/Orchard Priory|Offer helm/);
  assert.match(show(w,b,'map').html,/Set my course/);
  act(w,a,{kind:'offerHelm',id:b.id});
  assert.match(crew(b),/Take the helm/);
  act(w,b,{kind:'helm',id:a.id});
  assert.equal(goal(b).title,'Choose a course');
  assert.equal(goal(a).title,b.title+' steers');
  assert.equal(goal(a).place,'Your chart · Orchard Priory');
  assert.match(crew(b),/Your chart · No course set.*Offer helm/);
  assert.doesNotMatch(crew(a),/Offer helm/);
  const order={kind:'course',id:'salt'};
  assert.equal(actionFeedback(order,command(w,a.id,order),a),'Your chart · Salt Pans');
  assert.match(show(w,a,'map').html,/Your chart · Salt Pans.*The skipper steers/);
  assert.equal(goal(b).title,'Choose a course');
  assert.equal(project(w,b.id).players[a.id].course,undefined);
  act(w,b,{kind:'course',id:'roads'});
  assert.equal(goal(b).title,'Line ready');
  assert.equal(goal(a).place,'Your chart · Salt Pans');
  const pilot={...a,straits:{ending:{ending:'pilot'},marks:[],raised:[]}};
  assert.match(windDial(w,pilot),/Your chart · |Shoal ahead/);
});

test('The party sees departure, absence, revised arrival and landing. Paused menus resume the ferry and tow.',()=>{
  const w=createWorld({seed:258,difficulty:'road'});
  const p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  for(const traveller of [p,q]){
    traveller.visited.push('harbour');
    Object.assign(traveller,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  }
  const before=show(w,q);
  act(w,p,{kind:'passage',ticks:125});
  const sailing=show(w,q);
  assert.notEqual(before.key,sailing.key);
  assert.match(sailing.html,/Ferry · Arrive 08:30/);
  assert.doesNotMatch(sailing.html,/Invite to bout|South Roads/);
  paused(w,p,'ferry');
  wait(w,25);
  assert.equal(show(w,q).key,sailing.key);
  connect(w,p.id,false);
  const away=show(w,q);
  assert.match(away.html,/Away/);
  assert.doesNotMatch(away.html,/Ferry · Arrive/);
  wait(w,25);
  connect(w,p.id,true);
  assert.match(show(w,q).html,/Ferry · Arrive 08:36/);
  wait(w,100);
  assert.doesNotMatch(show(w,q).html,/Ferry · Arrive/);
  act(w,p,{kind:'sail',id:'roads'});
  act(w,p,{kind:'tow',id:'roads',ticks:125});
  assert.match(show(w,q).html,/Tow · Arrive 09:06/);
  paused(w,p,'tow');
  wait(w,125);
  act(w,p,{kind:'packet',id:'roads',ticks:125});
  assert.match(show(w,q).html,/Ferry · Arrive 09:36/);
  wait(w,125);
  assert.match(show(w,q).html,/Invite to bout/);
});
