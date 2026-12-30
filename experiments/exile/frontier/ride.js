// This scene borrows the display and input surface only. The household,
// route pin, party, and campaign buttons never see a practice command.
import { practiceScreen } from './practice-screen.js';
import { Household } from './household-client.js';
import { practicePath } from './ride-path.js';
import { rideBook, reveal } from './ride-book.js';
import { available } from './progress.js';
import { inTown, quick, roadArrow } from './wayfinding.js';
import { trailGoal } from './roadbook.js';
import { errandArrival, fieldBar, fieldCue, rideMenu, ridePanel } from './ride-copy.js';
import { button, esc } from './icons.js';
import { illustrate } from './goods-art.js';
import { recordedLine } from './dialogue-voice.js';
import { bearing, deltaAngle, distance, floorAt, siteAt } from './valley.js';

const byId=id=>document.getElementById(id);
const keys={KeyE:'use',KeyH:'whistle',KeyG:'mount',KeyR:'orient'};
const names={mara:'mara',offer:'oda',choice:'oda',result:'oda',home:'mara'};
const actions={offer:['four','five'],choice:['sell','keep']};
const field=['walk','talk','call','coming','mount','face','ride','market','homeward','handoff'];
const show=(node,html)=>{node.innerHTML=html;illustrate(node);};

export function firstRide(app,{inGame,audio,mark,prepare,leave}){
  const {control}=app,pad=byId('touchArea'),afterPad=pad.nextSibling;
  const bar=byId('quick'),afterBar=bar.nextSibling,stored=[...bar.childNodes];
  const {scene,host,restore}=practiceScreen(control,'Mara’s errand');
  show(host,'<div class="errandGame"><nav class="errandNav" aria-label="Tutorial">'+
    button('ride','Exit',{value:'exit',icon:'x',title:'Exit tutorial'})+'</nav>'+
    button('ride','<span>Skip ride<br>Arrive '+errandArrival+'</span>',{value:'direct',css:'errandSkip'})+
    '<div class="errandPin" aria-hidden="true"></div><div class="errandAnchor" aria-hidden="true"></div>'+
    '<div class="errandCue" role="status" aria-atomic="true"></div>'+
    '<div class="errandSheet" tabindex="-1"></div></div>'+
    '<section id="rideBook" hidden role="dialog" aria-modal="true" aria-labelledby="rideBookHeading" data-layout="folio"></section>');
  document.body.append(host);
  const game=host.firstElementChild;
  game.append(pad,bar);
  const child=s=>host.querySelector('.errand'+s);
  const skip=child('Skip'),nav=host.querySelector('nav'),tag=child('Pin'),anchor=child('Anchor'),cue=child('Cue'),sheet=child('Sheet');
  let worker,path,m,chapter=0,previous,stage='',busy='',menu=false,closed=false;
  let last='',line='',current,stamp=null,completed,seen=0,points,returnFocus,steering;
  let routeIntroduced=false,feeding=0;
  const book=rideBook(byId('rideBook'),{close:closeBook,
    follow:()=>{routeIntroduced=true;closeBook();choose('orient');},mark});
  function openBook(page,chooseStop=false){
    if(!book.visible){
      const button=document.activeElement;
      returnFocus=button?.matches('#ride button')?
        {where:bar.contains(button)?bar:game,value:button.dataset.value}:null;
      steering=control.following;
      reset();game.hidden=true;scene.inert=true;
    }
    book.shortcut(page,{stage,m,w:path?.w||m.scene,settings:app.settings,chapter,fromGuide:app.title.step==='help',inGame,chooseStop});
    audio.cue('page');
  }
  function closeBook(){
    book.hide();game.hidden=false;
    if(path)book.prepareRider(path.p);
    if(steering&&path)orient();
    else paint();
    if(returnFocus){
      const buttons=returnFocus.where.querySelectorAll('button');
      [...buttons].find(b=>b.dataset.value===returnFocus.value)?.focus({preventScroll:true});
    }
    audio.cue('page');
  }
  function toolbar(t){
    if(!busy)reveal(stage,book.opened);
    bar.hidden=bar.inert=!!busy||!m||['parts','lost','error','blocked'].includes(t);
    if(bar.hidden)return;
    const p=book.traveller(path?.p||m.scene.players.p1);
    if(book.opened.size===seen&&available(p)===points)return;
    const all=[...book.opened];
    show(bar,quick(p,{practice:all}));
    if(seen&&all.length>seen){
      bar.querySelector('[data-value="'+all.at(-1)+'"]')?.classList.add('newShortcut');
    }
    seen=all.length;points=available(p);
  }
  function reset(){control.clear();last='';}
  function paint(){
    const t=menu?'parts':busy?'loading':stage;
    const touch=app.touch;
    const focus=field.includes(t);
    const offCourse=t==='walk'&&Math.abs(deltaAngle(control.yaw,bearing(path.p,path.target)))>.29;
    const signature=[t,chapter,touch,offCourse,control.following,path?.stuck,busy].join('|');
    if(last===signature)return;
    const changing=!last||host.dataset.stage!==t;
    last=signature;host.dataset.stage=t;
    host.classList.toggle('inField',focus);
    pad.hidden=!['walk','ride','homeward'].includes(t);
    skip.hidden=t!=='homeward';
    nav.hidden=t==='parts';
    scene.inert=!focus;
    tag.hidden=anchor.hidden=true;
    toolbar(t);
    sheet.inert=cue.inert=false;
    host.removeAttribute('aria-busy');
    cue.hidden=false;
    sheet.hidden=focus;
    const data={stage,m,touch,previous,inGame,fromGuide:app.title.step==='help',chapter,hasSave:app.title.unavailable||!!app.saves.length};
    line='';
    if(focus){
      current=fieldCue(t,{touch,following:control.following,stuck:path.stuck,offCourse});
      host.dataset.forward=String(!!current.hint&&!pad.hidden);
      show(cue,fieldBar(current,touch));sheet.textContent='';
      if(changing)scene.focus({preventScroll:true});
    }else{
      cue.textContent='';current=null;
      const text=t==='parts'?{html:rideMenu(data)}:
        t==='loading'?{html:'<div role="status" class="errandWait">'+busy+'</div>'}:ridePanel(data);
      line=text.line||'';
      show(sheet,text.html);
      if(app.settings.get('sound')==='1'&&app.settings.get('voices')==='1'&&recordedLine(names[stage],line)){
        sheet.querySelector('#rideHeading')?.insertAdjacentHTML('afterend',
          button('ride','<span>Replay</span>',{value:'listen',icon:'sound',title:'Replay voice',css:'hearAgain'}));
      }
      sheet.setAttribute('role',t==='loading'?'status':'region');
      if(line||menu)sheet.setAttribute('aria-labelledby','rideHeading');
      else sheet.removeAttribute('aria-labelledby');
      if(changing){
        sheet.scrollTop=0;
        sheet.focus({preventScroll:true});
      }
    }
  }
  function showStage(next){
    // Face works while already holding forward in live play. Don't drop
    // that key on the frame the lesson changes from facing to riding.
    if(stage==='face'&&next==='ride')last='';
    else reset();
    stage=next;busy='';
    if(next==='result'){
      completed={carried:m.carried,rope:m.rope,coins:m.coins};
      mark('traded');audio.cue('bell');
    }
    if(next==='home'){
      if(!m.fed&&!m.missed)mark('finished');
      if(m.fed)feeding=performance.now();
      audio.cue(m.fed?'mount':'page');
      if(!m.carried||m.missed)worker.close();
    }
    if(next==='call')control.align(path.p.yaw,true);
    if(next==='market')mark('arrived');
    if(next==='mara')mark('met');
    if(next==='face')mark('mounted');
    if(next==='lost'||next==='blocked')mark('offRoad');
    paint();
  }
  async function ask(action){
    const active=worker;
    reset();
    busy=!action?'Opening Greywood…':action==='arrive'?'Opening the stall…':
      action==='deliver'?'Returning to Greywood…':action==='feed'?'Calling your horse…':
      action==='four'||action==='five'?'Breakfast at Lambing Hill…':'The morning shift…';
    // Keep the speaker in view on fast replies. A slower host gets a
    // status, and an exit, without flashing an extra card on every tap.
    let pending;
    if(action&&!menu){
      sheet.inert=cue.inert=true;host.setAttribute('aria-busy','true');
      pending=setTimeout(()=>{if(!closed&&worker===active&&busy)paint();},450);
    }else paint();
    // The real household can spend an arbitrary time restoring a save.
    // Practice never writes. It can be discarded and retried if a shift stalls.
    const deadline=setTimeout(()=>active.close(),30000);
    try{
      const {moment}=await active.ask('errand',action);
      if(closed||worker!==active)return;
      if(!moment?.scene?.players?.p1)throw Error('Practice unavailable');
      m=moment;
      book.visit(m.scene);
      // No decision remains when four sacks leave both shifts supplied.
      // Resolve the actual shift without an acknowledgement screen.
      if(m.stage==='choice'&&!m.short)return ask('keep');
      if(m.stage==='walk'){
        if(chapter===2)return ask('arrive');
        path=practicePath(m.scene,chapter===1?'call':'walk');
        control.align(path.p.yaw);
        prepare(m.scene);
        showStage(path.stage);
      }else{
        path=null;
        if(m.stage==='offer'||m.stage==='home')prepare(m.scene);
        showStage(m.stage);
      }
    }catch{
      if(closed||worker!==active)return;
      active?.close();mark('failed');
      if(action==='feed'&&m?.stage==='home'){
        m.missed=true;showStage('home');return;
      }
      showStage('error');
    }finally{clearTimeout(deadline);clearTimeout(pending);}
  }
  function start(part){
    if(completed){previous=completed;completed=null;}
    if(worker){mark(part>chapter?'skip':'retry');worker.close();}
    worker=null;path=m=null;menu=false;chapter=part;feeding=0;
    book.reset();game.hidden=false;
    audio.reset();
    try{worker=new Household({});}
    catch{mark('failed');showStage('error');return;}
    void ask();
  }
  function dispose(done){
    if(closed)return;
    closed=true;
    if(stage!=='home')mark('left');
    worker?.close();reset();audio.reset();
    byId('hud').insertBefore(pad,afterPad);pad.hidden=false;
    bar.hidden=false;bar.inert=false;bar.replaceChildren(...stored);byId('hud').insertBefore(bar,afterBar);
    restore(done,leave);
  }
  function parts(){
    if(!menu&&m&&!busy&&!['error','blocked','lost'].includes(stage))return openBook('pause');
    menu=!menu;reset();paint();
  }
  function orient(){
    const goal=path.goal();
    if(!goal)return;
    control.focus(goal.point,path.p,path.goal);
    path.p.yaw=control.yaw;
    paint();
  }
  function choose(value,event){
    if(closed)return;
    if(value==='listen'){audio.speech.stop();return;}
    if(event?.detail>0&&value!=='exit'&&value!=='parts'){
      // One location can change from opening Pack to spending a sack,
      // or from spending to leaving. Check before the new page acts.
      // Mount and Face can share a target. Neither starts a ride.
      const page=book.visible?'book-'+book.page:stage==='home'&&(m.fed||m.missed)?'afterFeed':stage;
      if(stamp&&stamp.page!==page&&value!=='orient'&&event.timeStamp-stamp.at<320&&Math.hypot(event.clientX-stamp.x,event.clientY-stamp.y)<18)return;
      stamp={page,at:event.timeStamp,x:event.clientX,y:event.clientY};
    }
    if(book.visible){
      if(book.page==='pause'){
        if(value==='exit')return dispose(false);
        if(value==='resume')return closeBook();
        if(/^chapter[012]$/.test(value))return start(Number(value.at(-1)));
      }
      if(book.page==='pack'&&stage==='home'&&value==='feed'&&m.carried===1&&!m.missed){
        closeBook();
        return void ask('feed');
      }
      if(book.page!=='market'||!['four','five','sell','keep','arrive'].includes(value))return;
      closeBook();
    }
    if(value==='exit')return dispose(false);
    if(value==='parts'||value==='resume'&&menu)return parts();
    if(busy&&!menu)return;
    if(/^chapter[012]$/.test(value)&&(menu||['home','result','lost','blocked','error'].includes(stage)))
      return start(Number(value.at(-1)));
    if(busy||menu)return;
    if(book.allowed(value)&&value!=='pause')return openBook(value);
    if(value==='finish'&&stage==='home')return dispose(true);
    if(value==='use')value=current?.key==='E'?current.action:null;
    if(!value)return;
    if(completed&&['result','lost'].includes(stage)&&value==='return'){
      try{
        // Keep the post-trade state intact so a missed turn never has to
        // replay the purchase or re-run the shift.
        path=practicePath(structuredClone(m.scene),'homeward');
        book.prepareRider(path.p);
        control.align(path.p.yaw);
      }catch{mark('failed');return void ask('deliver');}
      showStage(path.stage);
      // Teach the route picker on the optional second trip. Closing it
      // still leaves Face camp. Neither a retry nor a replay opens it twice.
      if(!routeIntroduced){
        routeIntroduced=true;
        openBook('map',true);
      }
      return;
    }
    if(completed&&value==='direct'&&['result','homeward','lost'].includes(stage)){
      mark(stage==='result'?'direct':'shortcut');
      return void ask('deliver');
    }
    if(value==='deliver'&&stage==='handoff')return void ask('deliver');
    if(actions[stage]?.includes(value)){
      if(value==='sell'&&!m.short)return;
      audio.cue('coin');
      return void ask(value);
    }
    if(stage==='market'&&value==='arrive'){
      chapter=2;
      return void ask('arrive');
    }
    if(!path)return;
    if(value==='orient'&&['walk','ride','homeward'].includes(stage))return orient();
    if(!path.act(value))return;
    if(value==='accept')chapter=1;
    audio.cue(value==='whistle'||value==='mount'?value:'page');
    showStage(path.stage);
    if(stage==='ride')orient();
  }
  function key(e){
    if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(e.code==='Escape'){if(book.visible)closeBook();else parts();return;}
    if(menu||busy)return;
    const page=book.key(e.code);
    if(page&&m&&!['error','lost','blocked'].includes(stage))return openBook(page);
    if(book.visible)return;
    if(['Digit1','Digit2'].includes(e.code)){
      const reply=sheet.querySelectorAll('.errandAnswers button')[Number(e.code.at(-1))-1];
      if(reply&&['mara','offer','choice'].includes(stage))reply.click();
    }else if(keys[e.code])choose(keys[e.code]);
  }
  let roadLabel='';
  function place(view){
    if(!current)return;
    const {p,target,w}=path;
    const to=stage==='homeward'?'camp':stage==='ride'||stage==='face'?'hill':null;
    const travelling=!!to||stage==='walk';
    const d=Math.round(distance(p,target));
    cue.hidden=travelling&&!!current.hint&&p.speed>.1;
    // Keep the destination and range in one place on the road. Inside
    // the destination, label the person even on a detour around a tent.
    const site=to&&siteAt(p);
    if(to&&site!==to){
      let arrow='';
      if(!inTown(site)){
        const point=control.following&&path.waypoint||trailGoal(w,p,to).point;
        arrow=roadArrow(deltaAngle(control.yaw,bearing(p,point)));
      }
      const html=arrow+esc(current.name)+' · '+d+' m';
      if(roadLabel!==html){anchor.innerHTML=html;roadLabel=html;}
      tag.hidden=true;anchor.hidden=false;
      return;
    }
    if(roadLabel){anchor.textContent='';roadLabel='';}
    // Both morning contacts sit. Mara stands to receive the barley.
    const seated=['walk','talk','ride','market'].includes(stage);
    const pixel=view.project(target.x,floorAt(w,target.x,target.z)+(seated?1.65:2.2),target.z);
    const visible=pixel.visible&&pixel.y>105&&pixel.y<innerHeight-96&&pixel.x>69&&pixel.x<innerWidth-69;
    const node=visible?tag:anchor;
    const name=to==='hill'?'Oda':to==='camp'?'Mara':current.name;
    const label=travelling?name+' · '+d+' m':'';
    if(node.textContent!==label)node.textContent=label;
    tag.hidden=!visible;anchor.hidden=visible||!label;
    if(visible)tag.style.transform='translate('+Math.round(pixel.x)+'px,'+Math.round(pixel.y)+'px) translate(-50%,-100%)';
  }
  function frame(now,dt,options){
    if(!m)return;
    const w=path?.w||m.scene,p=w.players.p1;
    const active=!menu&&!busy&&!book.visible&&field.includes(stage);
    if(active){
      const input=control.read(w,p,dt,false);
      path.step(input,dt);
      if(path.stage!==stage)showStage(path.stage);
      else paint();
      audio.stepWorld(w,p,dt,now,control.visibleYaw,app.view.atlas);
    }
    const speaker=menu||feeding||host.dataset.stage==='loading'?null:names[stage];
    app.view.frame(w,p,{...options,dt,practice:true,mode:'follow',yaw:control.frameYaw(dt),pitch:control.pitch,zoom:control.zoom,
      motionTick:path?.motionTick,
      approach:path?.p.mounted&&['ride','market','homeward','handoff'].includes(stage)?path.target:null,
      feeding:feeding?Math.max(0,now-feeding)/1000:undefined,
      speaker,line,reading:audio.speech.read(speaker,line,book.visible),mood:stage==='choice'?'concern':line?'welcome':null,
      paused:!active,hoof:active?audio.hoof:null});
    if(active)place(app.view);
  }
  mark('start');
  start(0);
  return {frame,choose,key,close:()=>dispose(false),get enabled(){return !menu&&!busy&&!book.visible&&field.includes(stage);},
    get world(){return path?.w||m?.scene;},get stage(){return stage;}};
}
