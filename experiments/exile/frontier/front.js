import { DIFFICULTIES } from './mechanics.js';
import { TRAVELLERS, CLOTH, STYLES } from './simulation.js';
import { shapes, traits, featureKeys, featuresOf, eyeShades } from './faces.js';
import { skins, hairs } from './art/index.js';
import { SLOTS } from './archive.js';
import { button as btn, symbol, icon, key, esc } from './icons.js';
import { LOOKS } from './land.js';
import { CAMERAS, MAP_SCALES, BINDINGS } from './input.js';
import { musicOn } from '../../kit/audio.js';
export const opt=(value,name,extra={})=>btn('setting',esc(name),{...extra,value});
export const pair=(label,control)=>'<div class="pair"><b>'+label+'</b><div class="line">'+control+'</div></div>';
export const join=(...a)=>a.filter(Boolean).join('');
export function preferences(app){
  const set=app.settings;
  const row=(id,label,choices)=>pair(label,Object.entries(choices).map(([v,name])=>opt(id+'|'+v,name,{active:set.get(id)===v})).join(''));
  const yn={0:'Off',1:'On'};
  return '<h3>Picture</h3>'+
    (app.view?.atlas?row('mapScale','Map scale',MAP_SCALES):row('camera','Camera',CAMERAS))+row('look','Light',Object.fromEntries(Object.entries(LOOKS).map(([id,o])=>[id,o.name])))+
    row('talkFrame','Conversation',{close:'Close',medium:'Medium'})+
    (app.view?.atlas?'<p class="small">Live map · Drag to turn. Press C to change scale. Your household works in both the map and the 3D view.</p>':row('quality','Detail',{auto:'Automatic',full:'Full',light:'Light'}))+
    row('motion','Motion',{full:'Full',reduced:'Reduced'})+
    row('learning','Skills and inventions',{tree:'Tree',list:'List'})+
    row('scale','Text size',{1:'Regular','1.18':'Large'})+
    '<h3>Sound</h3>'+row('sound','Game sound',yn)+
    row('stereo','Nearby sounds',{1:'Directional',0:'Centred'})+
    pair('Music',btn('music',musicOn()?'Music on':'Music off',{active:musicOn(),icon:'sound'}))+
    '<p class="small">The music switch also applies to the other Pocket Picnic games.</p>'+
    '<h3>Controls</h3>'+row('gain','Look sensitivity',{'.65':'Gentle','1':'Normal','1.55':'Fast'})+
    row('invert','Invert vertical look',yn)+row('follow','Align behind rider',yn)+
    row('warnings','Attack direction and timing',yn)+
    row('touch','Touch controls',{auto:'Automatic',on:'Always',off:'Never'})+
    row('hints','Key hints',yn);
}
export function fieldGuide(){
  return '<p class="lead">Walk to the fire. Talk to Mara. Choose what to keep from the wreck.</p>'+
    '<h3>On a phone</h3><p>Slide your left thumb to walk. Push farther to run. Drag the landscape with your right thumb to look. Tap the named action to interact. Use the small arrow to cycle nearby actions.</p>'+
    '<h3>On a keyboard</h3><dl class="controls">'+BINDINGS.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+
    '<h3>Finding the road</h3><p>Choose a place on the map. Set bearing points straight there. Follow road marks the next stretch of road and favours a crossing your horse can use. A red route requires a swim. Steer around trees and buildings. Press R to look at the marker. Press H to call your horse, then G to mount. With directional sound, listen for hooves on your left or right as it comes.</p>'+
    '<h3>Making a home</h3><p>Gather pale barley, small grey rocks and timber. A standing tree leaves a stump until the next growth. Bake in Craft. Build works at a settlement. The first house makes resting cheaper. In a hard winter, a cloak buys time on the mountain.</p>'+
    '<h3>On Lambing Hill</h3><p>In the first generation, choose Personal when you talk to Oda. Look for the lamb with blue wool tied round her ear. Dismount and stand still by the cottage. When she reaches you, walk a few steps toward the fold. Your name for her stays private.</p>'+
    '<h3>On the water</h3><p>Look for ripples near a bank. Cast, wait until the float dips and reel. After dark, watch for fireflies. When the prompt says Cast into the run, trout bite sooner and you have 2.8 seconds to reel.</p>'+
    '<p>Wade through the northern or southern ford, repair the bridge or build a boat. Swimming spends stamina.</p>'+
    '<h3>Travelling workshops</h3><p>The green diamonds on the map are craftspeople with goods to sell. Find them through Craft. Meet one before the last 28 m of a journey, stay within 12 m for the distance shown and reach the next stall together. Your household keeps the pattern. You can part company or try another day.</p>'+
    '<h3>Friends</h3><p>In a party you share markets, inventions, buildings and challenges. Your choices, equipment and relationships are your own. Every online player must opt in to rest or start a challenge.</p>'+
    '<h3>The Straits</h3><p>Find Long Quay on the map and take the free packet to South Roads. Five islands keep different accounts of the Tern. Ask Maud for the roll or set out on your own. At each striped pier you can take a boat, join a crew, buy supplies or accept sealed freight. A household keeps its crate and its papers through a change of heir.</p>'+
    '<p>Hold forward to set sail. Turn with left and right. Looking around leaves the helm steady. Pull back to slow down, then reverse. Release the controls to stop. The blue arrow shows which way the wind blows. Keep clear of pale shoals. At a pier, use Interact to land. Open Sailing orders for help, crew transfers or a tow back to the last port.</p>'+
    '<h3>In a fight</h3><p>Watch for an amber arc. Raise your guard just before the blow to parry. Strike again while your opponent recovers. A third stroke hits harder. Watch your stamina. Equip a bow to fight at range. You can only hit another player during a bout you both accept.</p>'+
    '<p>Watch the direction and time at the right. Face the attacker before you block. A captain opens with two swings. Parry the first to interrupt the second. When the shield comes up, circle behind or use an axe or hammer to break the guard.</p>'+
    '<p>At Greywood, stand between the torch and the grain cart. Face the bearer and block as the torch descends. Your free arm carries a shield unless you wield a bow, pick or hammer. A roll with the Shield wall talent can put out a fire.</p>'+
    '<h3>If you fall</h3><p>A companion can help you up. Otherwise you return to camp after nine seconds, paying a fraction of your coins for the trip. Your gear stays with you.</p>';
}
const subtitle='<div class="subtitle"><i></i>The Medieval Hunt<i></i></div>';
const logo='<div class="logo"><img src="./frontier/mark.svg" alt=""><h1>EXILE</h1>'+subtitle+'</div>';
function heading(title,back='landing'){
  return '<div class="subHead">'+symbol('title','back','Back',back)+'<h2>'+title+'</h2></div>';
}
const choice=(action,label,ic,value,primary=false,extra='')=>btn(action,'<span>'+label+extra+'</span>'+icon('next',15),{icon:ic,value,css:'heroBtn'+(primary?' mainBtn':'')});
function slotLine(q){
  return esc(q.name)+' · '+DIFFICULTIES[q.difficulty].name+' · Day '+q.day+' · Level '+q.level;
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
  return heading(online?'Host a party':'Choose a valley','origin')+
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
    case 'slots':
      html=heading('Households')+'<p>Each household keeps a separate save on this device.</p>'+
        SLOTS.map(n=>{
          const s=saved.find(q=>q.slot===n);
          return s?'<div class="slot">'+choice('continue',slotLine(s),'home',n,false,'<small>Household '+n+' · Generation '+s.generation+(s.backup?' · Backup':'')+'</small>')+
            btn('overwrite','Replace…',{value:n,css:'faint'})+'</div>':
            choice('new','Empty household '+n,'plus',n);
        }).join('')+choice('import','Import household','book')+
        '<input hidden type="file" accept=".json,application/json" id="householdFile">';
      break;
    case 'import':{
      const w=t.imported,p=w.players.p1;
      html=heading('Import household','slots')+
        '<p class="lead">'+esc(p.title)+' · Day '+w.day+' · '+DIFFICULTIES[w.difficulty].name+
        '</p><p>Valley '+w.seed+' · Generation '+p.story.generation+'</p>'+
        SLOTS.map(n=>{
          const old=saved.find(s=>s.slot===n);
          return choice('adopt',old?'Replace household '+n+'…':'Import to household '+n,old?'home':'plus',n,!old,old?'<small>'+slotLine(old)+'</small>':'');
        }).join('');
      break;
    }
    case 'replace':
      html=heading('Replace household','slots')+'<p class="lead">'+slotLine(saved.find(q=>q.slot===t.slot))+'</p>'+
        '<p>Starting a new game in this slot will replace that save when you enter Greywood.</p>'+
        choice('new','Choose a new traveller','plus',t.slot);
      break;
    case 'party':
      html=heading('Ride together')+
        '<p class="lead">One valley, up to six travellers. Ride together, trade at a stall or go your own ways.</p>'+
        (app.lastRoom?choice('resume','Return to party','go','',true):'')+
        choice('host','Host a party','fire','',!app.lastRoom)+choice('joiner','Join by code','party')+
        '<p class="small">A private invitation lets someone take a place. Use a browser you trust. The server saves your party, inventory and story for 30 days. Your seat uses a cookie on this browser.</p>';
      break;
    case 'join':
      html=heading('Join a party','origin')+
        '<label class="kicker" for="code">Party code</label><input id="code" autocomplete="off" autocapitalize="characters" class="code" maxlength="16" placeholder="ABCDE–23456" value="'+esc(t.code||'')+'">'+
        choice('begin','Join party','party','',true)+
        '<p class="small">Enter the ten characters from your host. If this browser already has a seat, you’ll return as your saved traveller, including their face.</p>';
      break;
    case 'options':html=heading('Options')+preferences(app);break;
    case 'help':html=heading('Field guide')+fieldGuide();break;
    default:
      html=logo+'<div class="primary">'+
        (last?choice('continue','Continue','go',last.slot,true,'<small>'+slotLine(last)+'</small>'):'')+
        (open?choice('new',last?'New household':'Begin your exile','fire',open,!last):'')+
        (!window.PORTAL?choice('title','Play with friends','party','party'):'')+
        choice('title','Households','home','slots')+'</div>'+
        '<div class="homeTools">'+btn('title','Options',{value:'options',icon:'settings'})+btn('title','Field guide',{value:'help',icon:'book'})+'</div>'+
        (!window.PORTAL?'<a class="convoy" href="./convoy.html">'+icon('gate',17)+'<span>Original campaign</span>'+icon('next',12)+'</a>':'');
      caption=deck('Greywood Camp',app.view?.atlas?'Alder Valley · Live map':'Alder Valley','compass');
  }
  const start=document.getElementById('startPanel');
  start.innerHTML=html;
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
