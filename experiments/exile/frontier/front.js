import { DIFFICULTIES, peaceful } from './mechanics.js';
import { MAX_LEVEL } from './progress.js';
import { atSea } from './tidewater.js';
import { PLACES, hallAt, siteAt } from './valley.js';
import { currentGoal } from './wayfinding.js';
import { gone } from './absence.js';
import { itinerary } from './roadbook.js';
import { routeTime } from './journey.js';
import { TRAVELLERS, CLOTH, STYLES } from './simulation.js';
import { shapes, traits, featureKeys, featuresOf, eyeShades } from './faces.js';
import { skins, hairs } from './art/index.js';
import { SLOTS } from './archive.js';
import { CUSTOMS, customId } from './story/customs.js';
import { button as btn, symbol, icon, esc } from './icons.js';
import { LOOKS } from './land.js';
import { CAMERAS, MAP_SCALES, BINDINGS } from './input.js';
import { practiceView } from './lessons.js';
import { rideLink } from './ride-copy.js';
import { illustrate } from './goods-art.js';
import { screenButton } from './screen.js';
import { musicOn } from '../../kit/audio.js';
import { BUILD, rendererName } from './signals.js';
export const opt=(value,name,extra={})=>btn('setting',esc(name),{...extra,value});
export const pair=(label,control)=>'<div class="pair"><b>'+label+'</b><div class="line">'+control+'</div></div>';
export const join=(...a)=>a.filter(Boolean).join('');
const screens={three:'Three.js',unity:'Unity',map:'Live map'};
export const edition=view=>'Exile '+BUILD+' · '+screens[rendererName(view)];
export function preferences(app){
  const set=app.settings;
  const row=(id,label,choices)=>pair(label,Object.entries(choices).map(([v,name])=>opt(id+'|'+v,name,{active:set.get(id)===v})).join(''));
  const yn={0:'Off',1:'On'};
  const display=app.view?.atlas&&!app.mapChoice?'':pair('Display',
    opt('display|auto',app.engine==='auto'?'Auto 3D':'3D',{active:!app.mapChoice})+
    opt('display|map','Live map',{active:!!app.mapChoice}));
  return screenButton(app.touch)+'<h3>Picture</h3><p class="edition">'+edition(app.view)+'</p>'+display+
    (app.view?.atlas?row('mapScale','Map scale',MAP_SCALES)+(app.slowDisplay?btn('retry3d','Try light 3D'):''):row('camera','Camera',CAMERAS))+row('look','Light',Object.fromEntries(Object.entries(LOOKS).map(([id,o])=>[id,o.name])))+
    (app.view?.atlas?'':row('quality','Detail',{auto:'Auto',light:'Light',full:'Standard',high:'High'})+
      row('talkFrame','Conversation',{close:'Close',medium:'Medium'}))+
    row('motion','Motion',{full:'Full',reduced:'Reduced'})+
    row('learning','Skills and inventions',{tree:'Tree',list:'List'})+
    row('scale','Text size',{1:'Regular','1.18':'Large'})+
    '<h3>Sound</h3>'+row('sound','Game sound',yn)+
    pair('Pocket Picnic',btn('music',musicOn()?'Music on':'Music off',{active:musicOn(),icon:'sound'}))+
    '<details class="guide" data-fold="advanced"><summary>Controls and audio</summary>'+
    row('stereo','Nearby sounds',{1:'Directional',0:'Centred'})+
    row('gain','Look sensitivity',{'.65':'Gentle','1':'Normal','1.55':'Fast'})+
    row('invert','Invert vertical look',yn)+row('follow','Align behind rider',yn)+
    row('warnings','Attack direction and timing',yn)+
    row('touch','Touch controls',{auto:'Automatic',on:'Always',off:'Never'})+
    (set.ids?.includes('keyboardRun')?row('keyboardRun','Keyboard run',{hold:'Hold Shift',toggle:'Tap Shift'})+
      (set.get('keyboardRun')==='toggle'?'<p class="small">Tap Shift to switch pace. Opening a menu resets to walking.</p>':''):'')+
    row('hints','Key hints',yn)+'</details>';
}
// Give the next control the player needs. Opening Help or its map preview
// cannot move the player, set a route or spend a fare.
function nextStep(app){
  const {w,p,touch,panel}=app;
  const line=(title,detail,action='')=>'<p class="lead">'+esc(title)+'</p><p>'+esc(detail)+'</p>'+action;
  if((!panel||!p.story.opening&&siteAt(p)==='camp'&&!app.pin&&!w.trial)&&(!w||!gone(w,'mara'))){
    return line('Meet Mara by the fire.',touch?'Left thumb to walk. Drag right to look. Tap Talk at the fire.':
      'Walk with W A S D. Drag to look. Press E at the fire.');
  }
  const link=(page,name,icon)=>btn('panel',name,{value:page,icon});
  if(hallAt(p.x))return line('Find the way out','Choose Path outside on the floor plan. Follow the red line.',
    link('map','Floor plan','map'));
  if(atSea(p.x)){
    if(p.aboard&&p.id!==p.aboard)return line('Help the crew',touch?'Push forward to row.':'Hold W to row.',
      link('crew','Sailing orders','sail'));
    return line('The Straits',p.aboard?'Hold forward to sail. Slow down at a striped pier.':
      'Choose an island on the chart. Find a boat at the striped pier.',link('map','Sea chart','map'));
  }
  const goal=currentGoal(w,p,app.pin,app.roomMark,app.seenPrices),site=goal?.site;
  if(goal?.record&&siteAt(p)===site)return line(goal.text,touch?
    'Walk to the diamond. Tap “Read the record”.':'Walk to the diamond. Press E when “Read the record” appears.');
  const route=itinerary(w,p,site);
  if(route)return line('Reach '+PLACES[site].name,(touch?'Tap Face, then hold forward. ':'Press R, then hold W. ')+routeTime(p,route.meters)+
    (route.water?.swim?' · Dismount to swim.':''),btn('place','See route',{value:site,icon:'map'}));
  if(goal)return line(goal.title,goal.text);
  return line('Choose a direction','Look for work or a neighbour who needs a hand.',link('outlook','Read the news','clock'));
}

export function fieldGuide(app){
  if(app.lesson)return practiceView(app.lesson);
  const calm=app.panel&&peaceful(app.w);
  const controls='<dl class="controls">'+BINDINGS.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(k==='Run'&&app.settings?.ids?.includes('keyboardRun')&&app.settings.get('keyboardRun')==='toggle'?
    'Tap Shift alone to switch pace · push the stick to the edge':v)+'</dd>').join('')+'</dl>';
  const fold=(name,body)=>'<details class="guide"><summary>'+name+'</summary>'+body+'</details>';
  return nextStep(app)+
    (app.room?'':rideLink())+'<div class="kicker">Quick lessons'+(app.room?' · Separate valley':'')+'</div>'+practiceView(null,!calm&&!app.room)+
    fold('Controls','<p>On touchscreens, push farther to run. Use the arrows to select an action. Tap the middle button to do it.</p>'+controls)+
    fold('Roads and rivers','<p>Choose Set route, then hold forward. Steer to leave the road. R or Face resumes guidance. Red means a swim.</p>'+
      '<p>At Long Quay take the free packet to South Roads. At the wheel, hold forward to sail and release to stop. Land at a striped pier.</p>')+
    fold('Trade and price notes','<p>Open Trade at a stall to copy the whole board. Away from the stall, you see the last prices you noted there. A ? means you have no price for that item.</p>'+
      '<p>Best means this price beats the others in your notes. After you buy an item, compare prices with your average cost instead. Load estimates use past bids. Check the new bid when you arrive.</p>')+
    (calm?'':fold('Guard and recover','<p>Face the amber arc. Guard just before the blow, then strike. If you fall, a companion can help you up. After nine seconds you return to camp with your gear and fewer crowns.</p>'))+
    fold('Time','<p>Days start at 08:00. Each season lasts four days. Solo menus pause the valley.</p>')+
    fold('Multiplayer','<p>Up to six people share markets, inventions and buildings. Everyone online must agree to rest or start a challenge.'+(calm?'':' Duels require both players.')+'</p>');
}
const subtitle='<div class="subtitle"><i></i>The Medieval Hunt<i></i></div>';
const logo='<div class="logo"><img src="./frontier/mark.svg" alt=""><h1>EXILE</h1>'+subtitle+'</div>';
function heading(title,back='landing'){
  return '<div class="subHead">'+symbol('title','back','Back',back)+'<h2>'+title+'</h2></div>';
}
const choice=(action,label,ic,value,primary=false,extra='')=>btn(action,'<span>'+label+extra+'</span>'+icon('next',15),{icon:ic,value,css:'heroBtn'+(primary?' mainBtn':'')});
const rules=q=>!q.full?' · Early edition':q.lived===1?'':' · Earlier rules';
function slotLine(q){
  return '<span data-plain>'+esc(q.name)+'</span> · '+DIFFICULTIES[q.difficulty].name+' · Day '+q.day+' · Level '+Math.min(q.level,MAX_LEVEL)+rules(q);
}
const deck=(label,text,iconName)=>'<div class="outlook">'+icon(iconName,24)+'<div><b>'+label+'</b><span>'+text+'</span></div></div>';
const swatch=n=>typeof n==='number'?'#'+n.toString(16).padStart(6,'0'):n;
function grouping(card,id,label,items){
  return pair(label,items.map(([v,text],i)=>btn('style',text.startsWith('#')?'<i class="swatch" style="background:'+text+'"></i>':esc(text),
    {value:id+'|'+v,active:card[id]===v,title:text.startsWith('#')?label+' '+(i+1):text,css:text.startsWith('#')?'sample':''})).join(''));
}
function routeChoice(t){
  return choice('title',t.mode==='join'?'Enter a code':'Choose a valley','go',t.mode==='join'?'join':'world',true);
}
function faceField(look,key,label,items){
  const i=look[key]||0,word=label.toLowerCase();
  return pair(label,symbol('style','back','Previous '+word,key+'|'+((i+items.length-1)%items.length))+
    '<span class="cap" aria-live="polite">'+esc(items[i])+'</span>'+
    symbol('style','go','Next '+word,key+'|'+((i+1)%items.length)));
}
function faceEditor(t){
  const x=t.look,values=featuresOf(x);
  const changed=x.face||featureKeys.some(k=>values[k]);
  const field=k=>faceField(values,k,...traits[k]);
  const eyes=eyeShades.map(([name,n],i)=>btn('style','<i class="iris" style="--tone:'+swatch(n)+'"></i>',
    {value:'eyeShade|'+i,active:values.eyeShade===i,title:name+' eyes',css:'sample'})).join('');
  return '<div class="subHead faceHeading">'+symbol('turn','back','Return to outfit','focus')+
    '<h2>Your face</h2>'+btn('resetFace',t.beforeReset?'Undo':'Reset',{disabled:!changed&&!t.beforeReset})+'</div>'+
    '<div class="faceFields">'+field('pattern')+
    faceField(x,'face','Shape',shapes)+pair('Eyes',eyes)+
    ['eyeCut','browCut','noseCut','lipCut','jawCut','detailMark'].map(field).join('')+
    '</div>'+routeChoice(t);
}
function origin(t){
  if(t.detail)return faceEditor(t);
  const x=t.look;
  const options=(key,label,items)=>grouping(x,key,label,items);
  const item=(list,id,delta)=>((list.indexOf(id)+list.length+delta)%list.length);
  return heading('Your traveller',t.back)+
    '<div class="nameField">'+symbol('style','back','Previous name','name|'+((x.name+TRAVELLERS.length-1)%TRAVELLERS.length))+'<strong>'+esc(TRAVELLERS[x.name])+'</strong>'+symbol('style','go','Next name','name|'+((x.name+1)%TRAVELLERS.length))+'</div>'+
    options('sex','Build',[['female','Woman'],['male','Man']])+
    pair('Face',symbol('style','back','Previous face','face|'+((x.face+shapes.length-1)%shapes.length))+
      btn('turn',shapes[x.face],{icon:'eye',size:15,title:'Edit face',value:'focus',css:'editFace'})+
      symbol('style','go','Next face','face|'+((x.face+1)%shapes.length)))+
    options('skin','Skin',skins.map((n,i)=>[i,swatch(n)]))+
    options('hair','Hair',hairs.map((n,i)=>[i,swatch(n)]))+
    pair('Style',symbol('style','back','Previous hairstyle','style|'+STYLES[item(STYLES,x.style,-1)])+'<span class="cap">'+esc(x.style)+'</span>'+symbol('style','go','Next hairstyle','style|'+STYLES[item(STYLES,x.style,1)]))+
    options('beard','Beard',[[false,'Off'],[true,'On']])+
    options('color','Cloth',CLOTH.map(c=>[c,c]))+
    routeChoice(t);
}
function selectWorld(t){
  const online=t.mode==='host';
  const custom=!online&&CUSTOMS[t.inherit?.custom];
  return heading(online?'Host a party':custom?'New Game+':'Choose a valley','origin')+
    (custom?'<p class="lead">'+custom.name+' · Household '+t.slot+'</p>':'')+
    '<div class="pickList">'+Object.entries(DIFFICULTIES).map(([id,d])=>btn('difficulty','<span><b>'+esc(d.name)+'</b><small>'+esc(d.days)+'</small></span>',
      {icon:id==='hearth'?'home':id==='winter'?'moon':id==='road'?'compass':'sword',active:id===t.difficulty,value:id})).join('')+'</div>'+
    '<div class="line seed"><label for="seed">Valley seed</label><input id="seed" type="text" inputmode="numeric" maxlength="10" value="'+esc(t.seed)+'">'+symbol('seed','compass','Generate another valley seed')+'</div>'+
    (online?'<p class="small">Up to six travellers. The party pauses when everyone leaves. The server keeps this valley for 30 days after the last visit.</p>':'')+
    choice('begin',online?'Create private party':'Enter Greywood',online?'party':'fire','',true);
}
export function front(app){
  const t=app.title,saved=app.saves,last=saved[0];
  const open=SLOTS.find(n=>!saved.some(g=>g.slot===n));
  let html='',caption='';
  switch(t.step){
    case 'origin':html=origin(t);break;
    case 'world':html=selectWorld(t);break;
    case 'inherit':{
      const source=saved.find(q=>q.slot===t.source);
      html=heading('New Game+','slots')+
        '<p class="lead">Keep one custom from '+esc(source.name)+'’s household.</p>'+
        '<p>Your original save stays here. You start over with a new traveller.</p>'+
        source.customs.filter(customId).map(id=>{
          const c=CUSTOMS[id];
          return choice('takeCustom',c.name,c.icon,id,false,'<small>'+c.detail+'</small>');
        }).join('');
      break;
    }
    case 'branch':{
      const c=CUSTOMS[t.inherit.custom];
      html=heading('New household','inherit')+
        '<p class="lead">'+c.name+' · New Game+</p>'+
        SLOTS.filter(n=>n!==t.inherit.slot).map(n=>{
          const old=saved.find(s=>s.slot===n);
          return old?choice('overwrite','Replace household '+n+'…','home',n,false,'<small>'+slotLine(old)+'</small>'):
            choice('new','Empty household '+n,'plus',n);
        }).join('')+'<p class="small">Your export includes the earlier journey to verify this custom.</p>';
      break;
    }
    case 'slots':
      html=heading('Households')+'<p>Saved on this device.'+
        (saved.some(s=>!s.lived)?' New households gain speed with practice and build in stages.':'')+'</p>'+
        SLOTS.map(n=>{
          const s=saved.find(q=>q.slot===n);
          return s?'<div class="slot">'+choice('continue','<span data-plain>'+esc(s.name)+'</span> · Level '+Math.min(s.level,MAX_LEVEL),'home',n,false,
            '<small>Household '+n+' · '+DIFFICULTIES[s.difficulty].name+' · Day '+s.day+
            (s.generation>1?' · Generation '+s.generation:'')+(customId(s.custom)?' · '+CUSTOMS[s.custom].name:'')+rules(s)+(s.backup?' · Backup':'')+'</small>')+
            '<div class="slotFiles">'+(s.full&&Array.isArray(s.customs)&&s.customs.some(customId)?
              btn('inherit','New Game+',{value:n,title:'Carry one custom to a new household'}):'')+btn('exportSlot','Export',{value:n,title:'Export household '+n})+
            btn('overwrite','Replace…',{value:n,css:'faint',title:'Replace household '+n})+'</div></div>':
            choice('new','Empty household '+n,'plus',n);
        }).join('')+choice('import','Import household','book')+
        '<input hidden type="file" accept=".json,application/json" id="householdFile">';
      break;
    case 'import':{
      const w=t.imported,p=w.players.p1;
      html=heading('Import household','slots')+
        '<p class="lead"><span data-plain>'+esc(p.title)+'</span> · Day '+w.day+' · '+DIFFICULTIES[w.difficulty].name+
        '</p><p>Valley '+w.seed+' · Generation '+p.story.generation+rules({full:!!t.file,lived:w.lived})+'</p>'+
        SLOTS.map(n=>{
          const old=saved.find(s=>s.slot===n);
          return choice('adopt',old?'Replace household '+n+'…':'Import to household '+n,old?'home':'plus',n,!old,old?'<small>'+slotLine(old)+'</small>':'');
        }).join('');
      break;
    }
    case 'replace':
      html=heading('Replace household',t.inherit?'branch':'slots')+'<p class="lead">'+slotLine(saved.find(q=>q.slot===t.slot))+'</p>'+
        '<p>Starting a new game in this slot will replace that save when you enter Greywood.</p>'+
        choice('new','Choose a new traveller','plus',t.slot);
      break;
    case 'party':
      html=heading('Ride together')+
        '<p class="lead">'+(app.lastRoom?'Return opens your last party. Before switching, save its link with Party → Copy invite.':
          'Up to six travellers can ride, build and trade in one valley.')+'</p>'+
        (app.lastRoom?choice('resume','Return to party','go','',true):'')+
        choice('host','Host a party','fire','',!app.lastRoom)+choice('joiner','Join by code','party')+
        '<p class="small">Keep invites private. This browser remembers your last six seats with a cookie. The server saves each valley for 30 days after the last visit.</p>';
      break;
    case 'join':
      html=heading('Join a party','origin')+
        '<label class="kicker" for="code">Party code</label><input id="code" autocomplete="off" autocapitalize="characters" class="code" maxlength="16" placeholder="ABCDE–23456" value="'+esc(t.code||'')+'">'+
        choice('begin','Join party','party','',true)+
        '<p class="small">Enter the ten characters from your host. If this browser already has a seat, you’ll return as your saved traveller, including their face.</p>';
      break;
    case 'options':html=heading('Options')+preferences(app);break;
    case 'help':html=heading('Field guide')+fieldGuide(app);break;
    default:
      html=logo+'<div class="primary">'+
        (last?choice('continue','Continue','go',last.slot,true,'<small>'+slotLine(last)+'</small>'):'')+
        (open?choice('new',last?'New household':'Begin your exile','fire',open,!last,
          last&&!last.lived?'<small>Get faster with practice. Build in stages.</small>':''):'')+
        rideLink()+
        (!window.PORTAL?choice('title','Play with friends','party','party'):'')+
        choice('title','Households','home','slots',false,
          !open&&!last.lived?'<small>All slots full. Export a save before replacing it.</small>':'')+'</div>'+
        '<div class="homeTools">'+btn('title','Options',{value:'options',icon:'settings'})+btn('title','Field guide',{value:'help',icon:'book'})+'</div>'+screenButton(app.touch,true);
      caption=deck('Greywood Camp',app.view?.atlas?'Alder Valley · Live map':'Alder Valley','compass');
  }
  const start=document.getElementById('startPanel');
  const keepAdvanced=t.step==='options'&&start.querySelector('details[open][data-fold=advanced]');
  start.innerHTML=html;
  if(keepAdvanced)start.querySelector('[data-fold=advanced]').open=true;
  illustrate(start);
  document.getElementById('turns').innerHTML=t.step==='origin'?
    symbol('turn','back','Turn traveller left','left')+
    btn('turn',t.detail?'Outfit':'Face',{icon:'eye',value:'focus',title:t.detail?'See the outfit':'See the face'})+
    symbol('turn','go','Turn traveller right','right'):'';
  document.getElementById('outlook').innerHTML=caption;
  document.getElementById('opening').dataset.step=t.step;
  document.getElementById('homeLink').hidden=t.step!=='landing';
  document.getElementById('privacy').hidden=!['landing','world','join','options'].includes(t.step);
  document.getElementById('openingBody').scrollTop=0;
}
