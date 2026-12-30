import { DIFFICULTIES, HZ, peaceful } from './mechanics.js';
import { sectionLink, settingNav, syncStatus, vitals } from './folio.js';
import { MAX_LEVEL } from './progress.js';
import { priorRules } from './rules.js';
import { atSea } from './tidewater.js';
import { PLACES, hallAt, siteAt } from './valley.js';
import { routeGoal } from './wayfinding.js';
import { gone } from './absence.js';
import { openingWait } from './market-traffic.js';
import { itinerary } from './roadbook.js';
import { routeTime } from './journey.js';
import { TRAVELLERS, CLOTH, STYLES, FRAMES, SCARVES, nameLimit } from './traveller.js';
import { readName } from './fitting.js';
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
export const pair=(label,control,heading=esc(label))=>'<div class="pair" role="group" aria-label="'+esc(label)+'"><b>'+heading+'</b><div class="line">'+control+'</div></div>';
export const join=(...a)=>a.filter(Boolean).join('');
const screens={three:'Three.js',unity:'Unity',map:'Live map'};
export const edition=(view,detail)=>'Exile '+BUILD+' · '+screens[rendererName(view)]+(detail?' · '+detail:'');
// The preview leaves Options open under a transparent backdrop. A tap uses
// the same setting handler. Read back the new controls after each redraw.
export function previewPicture(trigger,app){
  const host=trigger.closest('#startPanel,#panel');
  if(!host||document.querySelector('dialog[open]'))return;
  const sheet=document.createElement('dialog');
  sheet.className='pictureTry';
  sheet.setAttribute('aria-label','Picture preview');
  const live=host.id==='panel'&&app.room;
  // Focusing the select on entry opens the iOS picker over the lighting
  // controls. Put focus on the way back and let the player open the picker.
  sheet.innerHTML=(live?'<div class="pictureClock"><span>Live · <time data-clock></time></span>'+vitals(app.p)+'</div>':'')+
    '<header><select aria-label="Picture setting"></select>'+
    '<button type="button" autofocus>'+icon('back')+'Options</button></header><div class="choicesNow" role="group"></div>';
  const list=sheet.querySelector('select'),back=sheet.querySelector('button');
  const area=sheet.querySelector('.choicesNow');
  function draw(){
    if(!host.querySelector('.tryPicture')||host.closest('[hidden]')){sheet.close();return;}
    if(live)syncStatus(app.w,app.p,sheet);
    const setting=area.contains(document.activeElement)?document.activeElement.dataset.value:null;
    const prev=list.value;
    list.replaceChildren();
    const rows=new Map();
    for(const key of ['look','quality','resolution','dynamic','distant']){
      const pair=host.querySelector('.preferenceList [data-value^="'+key+'|"]')?.closest('.pair');
      if(!pair)continue;
      rows.set(key,pair);
      list.add(new Option(pair.getAttribute('aria-label'),key));
    }
    if(rows.has(prev))list.value=prev;
    area.setAttribute('aria-label',list.selectedOptions[0].textContent);
    area.replaceChildren(rows.get(list.value).querySelector('.line').cloneNode(true));
    if(setting){
      const same=area.querySelector('[data-value="'+setting+'"]:enabled');
      (same||area.querySelector('button:enabled'))?.focus({preventScroll:true});
    }
  }
  // Close on a forced return to the field or fallback to the live map.
  const watch=new MutationObserver(draw);
  list.onchange=draw;
  back.onclick=()=>sheet.close();
  sheet.onkeydown=e=>e.stopPropagation();
  sheet.onclose=()=>{
    watch.disconnect();
    sheet.remove();
    host.querySelector('.tryPicture')?.focus({preventScroll:true});
  };
  document.body.append(sheet);
  watch.observe(host,{childList:true,attributes:true,attributeFilter:['hidden']});
  if(host.id==='startPanel')watch.observe(document.getElementById('opening'),{attributes:true,attributeFilter:['hidden']});
  sheet.showModal();
  draw();
}
export function preferences(app){
  const set=app.settings;
  const row=(id,label,choices)=>pair(label,(Array.isArray(choices)?choices:Object.entries(choices)).map(([v,name])=>opt(id+'|'+v,name,{active:set.get(id)===v})).join(''));
  const yn={0:'Off',1:'On'};
  const tab=(app.panel||app.title)?.optionGroup;
  let rows;
  if(tab==='access'){
    rows=row('scale','Text size',{1:'Regular','1.18':'Large'})+
      row('motion','Motion',{full:'Full',reduced:'Reduced'})+
      row('findMaterials','Guide to gathering spots',yn)+
      row('warnings','Attack direction and timing',yn)+
      row('learning','Skills and inventions',{tree:'Tree',list:'List'});
  }else if(tab==='sound'){
    rows=row('sound','Game sound',yn)+
      row('voices','Voiced dialogue',yn)+
      row('stereo','Nearby sounds',{1:'Directional',0:'Centred'})+
      pair('Pocket Picnic',btn('music',musicOn()?'Music on':'Music off',{active:musicOn(),icon:'sound'}));
  }else if(tab==='controls'){
    rows=row('touch','Touch controls',{auto:'Automatic',on:'Always',off:'Never'})+
      row('gain','Look sensitivity',[['.65','Gentle'],['1','Normal'],['1.55','Fast']])+
      row('invert','Invert vertical look',yn)+row('follow','Align behind rider',yn)+
      (set.ids?.includes('keyboardRun')?row('keyboardRun','Keyboard run',{hold:'Hold Shift',toggle:'Tap Shift'})+
        (set.get('keyboardRun')==='toggle'?'<p class="small">Tap Shift to switch pace. Opening a menu resets to walking.</p>':''):'')+
      row('hints','Key hints',yn);
  }else{
    const manual=app.fine&&set.get('quality')!=='auto';
    const resolution=manual?Number(app.fine.get('resolution')):100;
    const fine=(key,label,off,on)=>pair(label,[off,on].map((name,i)=>
      opt(key+'|'+i,name,{active:app.fine.get(key)===String(i)})).join(''));
    const display=app.view?.atlas&&!app.mapChoice?'':pair('Display',
      opt('display|auto',app.engine==='auto'?'Auto 3D':'3D',{active:!app.mapChoice})+
      opt('display|map','Live map',{active:!!app.mapChoice}));
    const light=row('look','Lighting',Object.fromEntries(Object.entries(LOOKS).map(([id,o])=>[id,o.name])));
    rows='<div class="pictureLine"><p class="edition">'+edition(app.view,app.detail)+'</p>'+
      (app.view?.atlas?'':btn('previewPicture','Preview',{icon:'eye',css:'tryPicture'}))+'</div>'+(app.view?.atlas?screenButton(app.touch)+display:light)+
      (app.view?.atlas?row('mapScale','Map scale',MAP_SCALES)+(app.slowDisplay?btn('retry3d',manual?'Use Light 3D':'Try light 3D'):'')+light:
        row('quality','Detail',{auto:'Auto',light:'Light',full:'Standard',high:'High'})+
        (manual?'<div class="finePicture">'+pair('Resolution',
          btn('setting','−',{value:'resolution|down',css:'glyph',title:'Lower resolution',disabled:resolution<=65})+
          '<span class="cap" aria-live="polite">'+resolution+'%</span>'+
          btn('setting','+',{value:'resolution|up',css:'glyph',title:'Raise resolution',disabled:resolution>=100}))+
          (set.get('quality')==='light'?'<p class="lightSettings">Near scenery · No cast shadows</p>':
            fine('dynamic','Cast shadows','Off','On')+fine('distant','Scenery','Near','Far'))+'</div>':'')+
        screenButton(app.touch)+display+row('camera','Camera',CAMERAS)+row('talkFrame','Conversation',{close:'Close',medium:'Medium'}));
  }
  return '<section class="preferenceList">'+rows+'</section>';
}
// Give the next control the player needs. Opening Help or its map preview
// cannot move the player, set a route or spend a fare.
function nextStep(app){
  const {w,p,touch,panel}=app;
  const line=(title,detail,action='')=>'<p class="lead">'+esc(title)+'</p><p>'+esc(detail)+'</p>'+action;
  if((!panel||!p.story.opening&&siteAt(p)==='camp'&&!app.pin&&!w.trial)&&(!w||!gone(w,'mara'))){
    const wait=panel&&openingWait(w,p);
    if(wait)return line('Seven sacks on a cart',wait);
    return line('Meet Mara by the fire.',touch?'Left thumb to walk. Drag right to look. Tap Talk at the fire.':
      'Walk with W A S D. '+(app.view?.atlas?'Drag to look.':'Drag to turn or tap Alt or Y for mouse look.')+' Press E at the fire.');
  }
  const link=(page,name,icon)=>btn('panel',name,{value:page,icon});
  if(hallAt(p.x))return line('Find the way out','Choose Path outside on the floor plan. Follow the red line.',
    link('map','Floor plan','map'));
  if(atSea(p.x)){
    if(app.ferryPin&&!p.aboard){
      const goal=routeGoal(app);
      if(goal?.viaFerry)return line(goal.title,goal.text,link('map','Sea chart','map'));
    }
    if(p.aboard&&p.id!==p.aboard)return line('Help the crew',touch?'Push forward to row.':'Hold W to row.',
      link('crew','Sailing orders','sail'));
    return line('The Straits',p.aboard?'Hold forward to sail. Slow down at a striped pier.':
      'Choose an island on the chart. Find a boat at the striped pier.',link('map','Sea chart','map'));
  }
  const goal=routeGoal(app),site=goal?.site;
  if(goal?.trek)return line(goal.title,(touch?'Tap Face, then hold forward. ':'Press R, then hold W. ')+
    'Stay within 12 m of your teacher and arrive together.',link('workshops','Workshops','craft'));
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
  const rows=app.view?.atlas?BINDINGS.filter(([k])=>k!=='Mouse look'):BINDINGS;
  const controls='<dl class="controls">'+rows.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(k==='Run'&&app.settings?.ids?.includes('keyboardRun')&&app.settings.get('keyboardRun')==='toggle'?
    'Tap Shift alone to switch pace · push the stick to the edge':v)+'</dd>').join('')+'</dl>';
  const party=app.room;
  const minutes=app.w&&Math.round(app.w.dayLength/(HZ*60));
  const rules=[
    ['keys','Controls','settings',()=>'<p>On a phone, push the stick farther to run. The arrows cycle through nearby actions. Tap the middle button to act.</p>'+controls],
    ['roads','Roads and rivers','compass',()=>'<p>Choose Set route, then hold forward. Steer to leave the road. Press R or tap Face to follow it again. Red marks a swim.</p>'+
      '<p>At Long Quay, take the free ferry to South Roads. When steering a boat, hold forward to sail and release to stop. Land at a striped pier.</p>'],
    ['prices','Trade and prices','basket',()=>'<p>Open Trade at a stall to copy its prices. Elsewhere you see the prices you last saw there. A ? marks a price you haven’t seen.</p>'+
      '<p>Trade routes compare what you pay here with another stall’s last offer. Allow for fares. Each sale or purchase can change the next price.</p>'],
    ...calm?[]:[['guard','Guard and recover','shield',()=>'<p>Face the amber arc. Guard just before the blow, then strike. A companion can help you up. After nine seconds you wake at camp with your gear and fewer crowns.</p>']],
    ['time','Time and rest','clock',()=>'<p>Dawn is at 08:00. A season lasts four days.'+(app.panel&&minutes?' A full day here takes '+minutes+' minutes of play.':'')+'</p>'+
      '<p>'+(party?'Time passes in menus and conversations. Watch your food. Choose Keep up to follow a moving trader.</p>'+
        '<p>Everyone online must agree to rest. Votes expire after 30 seconds or at dawn, whichever comes first.':
        'Menus pause solo play. Walking with a trader lets time pass while you talk. In a party the shared clock keeps running.')+'</p>'],
    ['party','Multiplayer','party',()=>'<p>Up to six people share markets, inventions and buildings. Everyone online must agree to rest or start a challenge.'+
      (calm?'':' Both travellers must agree to a duel.')+'</p><p>When everyone leaves, the valley pauses. Come back within 30 days to keep it.</p>'],
  ];
  const active=rules.find(([id])=>id===(app.panel||app.title)?.section);
  if(active)return '<article class="readingPage"><h3 tabindex="-1">'+active[1]+'</h3>'+active[3]()+'</article>';
  return nextStep(app)+(party?'':rideLink())+
    '<div class="kicker">Quick lessons'+(party?' · Separate valley':'')+'</div>'+practiceView(null,!calm&&!party)+
    '<nav class="readingList" aria-label="Field guide">'+rules.map(([id,title,mark])=>sectionLink(id,title,mark)).join('')+'</nav>';
}
const subtitle='<div class="subtitle"><i></i>The Medieval Hunt<i></i></div>';
const logo='<div class="logo"><img src="./frontier/mark.svg" alt=""><h1>EXILE</h1>'+subtitle+'</div>';
function heading(title,back='landing'){
  return '<div class="subHead">'+symbol('title','back','Back',back)+'<h2>'+title+'</h2></div>';
}
const choice=(action,label,ic,value,primary=false,extra='')=>btn(action,'<span>'+label+extra+'</span>'+icon('next',15),{icon:ic,value,css:'heroBtn'+(primary?' mainBtn':'')});
const rules=q=>!q.full?' · Early edition':priorRules(q);
function householdHint(saved){
  const previous=saved.some(s=>s.lived===1&&s.hf===undefined);
  if(saved.some(s=>!s.lived))return ' New households gain speed with practice'+
    (previous?', build in stages, learn from the smith and sell imports at piers.':' and build in stages.');
  return previous?' New households can learn from the smith and sell imports at the piers.':'';
}
function slotLine(q){
  return '<span data-plain>'+esc(q.name)+'</span> · '+DIFFICULTIES[q.difficulty].name+' · Day '+q.day+' · Level '+Math.min(q.level,MAX_LEVEL)+rules(q);
}
const deck=(label,text,iconName)=>'<div class="outlook">'+icon(iconName,24)+'<div><b>'+label+'</b><span>'+text+'</span></div></div>';
const swatch=n=>typeof n==='number'?'#'+n.toString(16).padStart(6,'0'):n;
function grouping(card,id,label,items,heading){
  return pair(label,items.map(([v,text,name],i)=>{
    const sample=text.startsWith('#');
    const title=sample?label+' '+(i+1)+(name?', '+name:''):text;
    return btn('style',sample?'<i class="swatch" style="background:'+text+'"></i>':esc(text),
      {value:id+'|'+v,active:card[id]===v,title,css:sample?'sample':''});
  }).join(''),heading);
}
const dyes={
  color:{label:'Cloth',colours:CLOTH,names:['blue','brick red','green','ochre','purple','brown']},
  scarfDye:{label:'Scarf',colours:SCARVES,names:['cream','red','teal','gold','violet','charcoal']},
};
function routeChoice(t){
  return choice('title',t.mode==='join'?'Enter a code':'Choose difficulty','go',t.mode==='join'?'join':'world',true);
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
    '<h2>Your face</h2>'+symbol('shuffle','shuffle','Randomize face')+btn('resetFace',t.beforeReset?'Undo':'Reset',{disabled:!changed&&!t.beforeReset})+'</div>'+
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
  const hint=t.mode==='solo'?'Fictional name · Up to '+nameLimit+' characters':'Visible to your party · Up to '+nameLimit+' characters';
  const name=t.draft??x.alias??TRAVELLERS[x.name];
  const selected=t.dye||'color';
  const dye=key=>btn('dye',dyes[key].label,{value:key,active:key===selected});
  const {label,colours,names}=dyes[selected];
  return '<div class="subHead fitHeading">'+symbol('title','back','Back',t.back)+
    '<h2>Your traveller</h2>'+btn('shuffle','Randomize',{icon:'shuffle',size:17})+'</div>'+
    '<div class="nameField">'+symbol('style','back','Previous name','name|'+((x.name+TRAVELLERS.length-1)%TRAVELLERS.length))+
    '<input id="travellerName" type="text" aria-label="Traveller name" aria-describedby="nameHint" autocorrect="off" autocomplete="off" spellcheck="false" maxlength="64" value="'+esc(name)+'">'+
    symbol('style','go','Next name','name|'+((x.name+1)%TRAVELLERS.length))+
    '<small id="nameHint" role="status" data-hint="'+hint+'">'+hint+'</small></div>'+
    '<div class="fitBody">'+options('sex','Build',[['female','Woman'],['male','Man']])+
    faceField(x,'frame','Frame',FRAMES)+'</div>'+
    '<div class="fitHead">'+pair('Face',symbol('style','back','Previous face','face|'+((x.face+shapes.length-1)%shapes.length))+
      btn('turn',shapes[x.face],{icon:'eye',size:15,title:'Edit face',value:'focus',css:'editFace'})+
      symbol('style','go','Next face','face|'+((x.face+1)%shapes.length)))+
    pair('Style',symbol('style','back','Previous hairstyle','style|'+STYLES[item(STYLES,x.style,-1)])+'<span class="cap">'+esc(x.style)+'</span>'+symbol('style','go','Next hairstyle','style|'+STYLES[item(STYLES,x.style,1)]))+
    '</div><div class="fitSkin">'+options('skin','Skin',skins.map((n,i)=>[i,swatch(n)]))+
    btn('style','Beard',{active:x.beard,value:'beard|'+!x.beard,css:'beard',icon:x.beard?'check':'',size:15})+'</div>'+
    options('hair','Hair',hairs.map((n,i)=>[i,swatch(n)]))+
    '<div class="fitDyes">'+grouping(x,selected,label,colours.map((c,i)=>[c,c,names[i]]),dye('color')+dye('scarfDye'))+'</div>'+
    routeChoice(t);
}
export const offerFirstBlock=t=>t.step==='world'&&t.mode==='solo'&&!peaceful(t);
function selectWorld(t){
  const online=t.mode==='host';
  const custom=!online&&CUSTOMS[t.inherit?.custom];
  return heading(online?'Host a party':custom?'New Game+':'Choose difficulty','origin')+
    (!online&&t.unavailable?'<p>Temporary game. Export a file before you leave.</p>':'')+
    (custom?'<p class="lead">'+custom.name+' · Household '+t.slot+'</p>':'')+
    '<div class="pickList">'+Object.entries(DIFFICULTIES).map(([id,d])=>btn('difficulty','<span><b>'+esc(d.name)+'</b><small>'+esc(d.days)+'</small></span>',
      {icon:id==='hearth'?'home':id==='winter'?'moon':id==='road'?'compass':'sword',active:id===t.difficulty,value:id})).join('')+'</div>'+
    '<div class="line seed"><label for="seed" title="The same seed creates the same map">Map seed</label><input id="seed" type="text" inputmode="numeric" maxlength="10" value="'+esc(t.seed)+'">'+symbol('seed','compass','Pick a new map seed')+'</div>'+
    (online?'<p class="small">Six seats. Your party sees your traveller’s name. Empty parties pause. The server keeps the valley for 30 days after the last visit.</p>':'')+
    choice('begin',online?'Create private party':'Enter Greywood',online?'party':'fire','',true)+
    (offerFirstBlock(t)?btn('ride','Practise blocking',{icon:'shield',value:'guard'}):'');
}
export function front(app){
  const t=app.title,saved=app.saves,last=saved[0];
  const open=SLOTS.find(n=>!saved.some(g=>g.slot===n));
  const retry=t.unavailable?choice('retrySlots','Retry households','home','',true,
    '<small>Couldn’t read saves on this device.</small>'):'';
  const account=t.copy?choice('accountCopy','Account copy','home'):'';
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
      if(t.unavailable){
        html=heading('Households')+retry+saved.map(s=>choice('exportSlot','Export early household '+s.slot,
          'book',s.slot,false,'<small>'+slotLine(s)+'</small>')).join('')+account;
        break;
      }
      html=heading('Households')+'<p>Saved on this device.'+
        householdHint(saved)+'</p>'+
        SLOTS.map(n=>{
          const s=saved.find(q=>q.slot===n);
          return s?'<div class="slot">'+choice('continue','<span data-plain>'+esc(s.name)+'</span> · Level '+Math.min(s.level,MAX_LEVEL),'home',n,false,
            '<small>Household '+n+' · '+DIFFICULTIES[s.difficulty].name+' · Day '+s.day+
            (s.generation>1?' · Generation '+s.generation:'')+(customId(s.custom)?' · '+CUSTOMS[s.custom].name:'')+rules(s)+(s.backup?' · Backup':'')+'</small>')+
            '<div class="slotFiles">'+(s.full&&Array.isArray(s.customs)&&s.customs.some(customId)?
              btn('inherit','New Game+',{value:n,title:'Carry one custom to a new household'}):'')+btn('exportSlot','Export',{value:n,title:'Export household '+n})+
            btn('overwrite','Replace…',{value:n,css:'faint',title:'Replace household '+n})+'</div></div>':
            choice('new','Empty household '+n,'plus',n);
        }).join('')+saved.filter(s=>s.earlier).map(s=>choice('exportEarly','Export early household '+s.slot,'book',s.slot,false,
          '<small>'+slotLine(s.earlier)+(s.earlier.backup?' · Backup':'')+'</small><small>Import this file into an empty slot to play.</small>')).join('')+
        choice('import','Import household','book')+
        account+
        '<input hidden type="file" accept=".json,application/json" id="householdFile">';
      break;
    case 'import':{
      const w=t.imported,p=w.players.p1;
      html=heading('Import household','slots')+
        '<p class="lead"><span data-plain>'+esc(p.title)+'</span> · Day '+w.day+' · '+DIFFICULTIES[w.difficulty].name+
        '</p><p>Valley '+w.seed+' · Generation '+p.story.generation+rules({full:!!t.file,lived:w.lived,hf:w.hf,rules:w.rules})+'</p>'+
        (!t.file&&!open&&saved.every(s=>s.full)?'<p>All three households are full. Import this early edition in another browser with an empty household. Your file is unchanged.</p>':
          SLOTS.map(n=>{
            const old=saved.find(s=>s.slot===n);
            if(!t.file&&old?.full)return '';
            return choice('adopt',old?'Replace household '+n+'…':'Import to household '+n,old?'home':'plus',n,!old,old?'<small>'+slotLine(old)+'</small>':'');
          }).join(''));
      break;
    }
    case 'replace':
      html=heading('Replace household',t.inherit?'branch':'slots')+'<p class="lead">'+slotLine(saved.find(q=>q.slot===t.slot))+'</p>'+
        '<p>Starting a new game in this slot will replace that save when you enter Greywood.</p>'+
        choice('new','Choose a new traveller','plus',t.slot);
      break;
    case 'party':
      if(app.partyUpdate){
        html=heading('Ride together')+'<p class="lead">'+esc(app.partyUpdate)+'</p>'+
          choice('reloadParty','Reload Exile','go','',true)+
          '<p class="small">Then choose Return to party. Check your pack and journal before repeating an action.</p>';
        break;
      }
      html=heading('Ride together')+
        (app.returnIssue?'<p class="lead" role="alert">'+esc(app.returnIssue)+'</p>':
          '<p class="lead">'+(app.lastRoom?'Return opens your last party. Before switching, save its link with Party → Copy invite.':
            'Up to six travellers can ride, build and trade in one valley.')+'</p>')+
        (app.lastRoom?choice('resume','Return to party','go','',!app.returnIssue):'')+
        choice('host','Host a party','fire','',!app.lastRoom)+choice('joiner','Join by code','party')+
        '<p class="small">Keep invites private. This browser remembers your last six seats with a cookie. The server saves each valley for 30 days after the last visit.</p>';
      break;
    case 'join':
      html=heading('Join a party','origin')+
        '<label class="kicker" for="code">Party code</label><input id="code" autocomplete="off" autocapitalize="characters" class="code" maxlength="16" placeholder="ABCDE–23456" value="'+esc(t.code||'')+'">'+
        choice('begin','Join party','party','',true)+
        '<p class="small">Use the ten characters from your host. If this browser remembers your seat, you’ll return as your traveller. Otherwise you’ll join as a new traveller and share your chosen name.</p>';
      break;
    case 'options':html=heading('Options')+settingNav(t)+preferences(app);break;
    case 'help':html=heading('Field guide',t.section?'help':'landing')+fieldGuide(app);break;
    default:
      html=logo+'<div class="primary">'+
        (retry?retry+choice('new','Start a temporary game','fire','',false,'<small>Export a file before you leave.</small>'):
          (last?choice('continue','Continue','go',last.slot,true,'<small>'+slotLine(last)+'</small>'):'')+
          (open?choice('new',last?'New household':'Begin your exile','fire',open,!last,
            last&&!last.lived?'<small>Get faster with practice. Build in stages.</small>':''):''))+
        rideLink()+
        (!window.PORTAL?choice('title','Play with friends','party','party'):'')+
        (retry&&!t.copy?(last?choice('title','Export early saves','book','slots'):''):
          choice('title','Households','home','slots',false,
            !open&&!last.lived?'<small>All slots full. Export a save before replacing it.</small>':''))+'</div>'+
        '<div class="homeTools">'+btn('title','Options',{value:'options',icon:'settings'})+btn('title','Field guide',{value:'help',icon:'book'})+'</div>'+screenButton(app.touch,true);
      caption=deck('Greywood Camp',app.view?.atlas?'Alder Valley · Live map':'Alder Valley','compass');
  }
  const start=document.getElementById('startPanel');
  start.innerHTML=html;
  if(t.step==='origin'&&!t.detail&&(t.draft!=null||t.look.alias))readName(t,document.getElementById('travellerName'));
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
