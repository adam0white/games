// Forecast only the present day's shift. The drawing and the command use
// the same gate names, reservoir capacity, unit counts and party revision.
import { button, icon, esc } from './icons.js';
import { exchangeText, giftText } from './appraisal.js';
import { PLACES, siteAt } from './valley.js';
import { formatGoods, knows } from './progress.js';
import { millWatch, bellCost } from './sounder.js';
import { keyRule, keyTitle, millNotice } from './story/second-key.js';
import { sectionLink } from './folio.js';
import { capacity, collections, millPlan, perSack, perLayer, SLUICES } from './millrace.js';

function millSection(w,q){
  const r=w.race,size=capacity(w),water=108-63*r.pond/size,future=108-63*q.pond/size;
  const wheel=q.wheel>0,field=q.irrigation>0;
  const wet='#84d6d3',dry='#616965',brass='#d7b06c',wood='#583e2c';
  const spokes=Array.from({length:12},(_,i)=>
    '<path d="M 0 -7 V -36 l -5 -5 h 10" transform="rotate('+30*i+')" />').join('');
  const crop=Array.from({length:8},(_,i)=>
    '<path d="M0 0v-17m0 9q-10 0-10-9 10 0 10 9m0-4q0-10 9-11 0 10-9 11" transform="translate('+(425+i*19)+' '+(100-i%2*9)+')"/>').join('');
  return `<svg class="millPlate" viewBox="0 0 600 146" role="img" aria-label="Pond now ${r.pond} cubic metres, estimated ${q.pond} at dawn. The wheel ${wheel?'turns':'is idle'}.">
    <path fill="#172c35" d="M0 50L45 16l39 17 66-27 53 32 31-11 46 19 74 17 38-43 30 15 45-20 38 25 57-22L600 45V114H0Z"/>
    <path fill="#24596a" d="M30 ${water}H186V108H30Z"/>
    <path fill="none" stroke="${wet}" stroke-width="2.5" d="M30 ${water}H186"/>
    <path fill="none" stroke="${brass}" stroke-width="2.5" stroke-dasharray="6 6" d="M35 ${future}H181"/>
    <path fill="none" stroke="#a39374" stroke-width="5" d="M28 38v71h161V38h99v8M27 111h544"/>
    <path fill="none" stroke="${wheel?wet:dry}" stroke-width="5" d="M189 31H298v9"/>
    <path fill="none" stroke="${field?wet:dry}" stroke-width="4" d="M191 93h41l7 10h115l8-10h43v12h158"/>
    <g fill="none" stroke="#acc69d" stroke-width="2.4" stroke-linejoin="round">${crop}</g>
    <g transform="translate(296 67)"><g class="${wheel?'turnMill':''}" stroke="${brass}" stroke-width="3" fill="none">
      <circle r="35" fill="${wood}"/><circle r="30"/>${spokes}<circle r="7" fill="#18232b"/>
    </g></g>
    <path fill="none" stroke="#f0d7a4" stroke-width="4" d="M267 109l29-42 29 42"/>
    <g text-anchor="middle" font-size="18" fill="#f3e6cb" font-weight="600">
      <text x="106" y="136">Pond</text><text x="296" y="136">Wheel</text><text x="493" y="136">Paddocks</text>
    </g></svg>`;
}

function waterAccount(w,t){
  const row=(label,n)=>'<tr><th scope="row">'+label+'</th><td>'+n+' m³</td></tr>';
  const total=t.initial+t.incoming;
  return '<article class="waterAccount"><h3>Water at dawn · '+esc(SLUICES[t.mode][0])+'</h3>'+
    '<table><caption>Today’s supply</caption><tbody>'+row('Already stored',t.initial)+row('Spring, rain and snow',t.incoming)+
    '</tbody><tfoot>'+row('Available',total)+'</tfoot></table>'+
    '<table><caption>Where it goes</caption><tbody>'+row('Pond',t.pond)+row('Snow',t.snow)+row('Soil',t.soil)+
    row('Fields and evaporation',t.lost)+row('Downstream',t.outlet)+'</tbody><tfoot>'+
    row('Total',t.pond+t.snow+t.soil+t.lost+t.outlet)+'</tfoot></table>'+
    '<p>Pond capacity · '+capacity(w)+' m³. The first two levee upgrades enlarge the pond and the channel.</p>'+
    '<p>Silt at dawn · '+t.silt+' of 4 layers. Storms add silt. Each layer costs one shift. Flush uses '+perLayer+
    ' m³ per layer. The wheel needs '+perSack+' m³ per sack.</p>'+(w.season==='winter'?'<p>The fields close in winter.</p>':'')+'</article>';
}

export function sluicePage(app){
  const {w,p,panel}=app;
  if(!knows(w,'waterwheel'))return '<p>Learn the waterwheel in Inventions to open the west spring.</p>'+
    button('panel','Inventions',{value:'tech',icon:'star'});
  const r=w.race,here=siteAt(p)==='mill',mode=panel.gate||r.mode;
  const t=millPlan(w,mode),h=r.last,m=w.market.mill;
  if(panel.section==='water')return waterAccount(w,t);
  const controls=(action,label,fields={},disabled=false,css='',worth='')=>button('act',
    worth?'<span>'+esc(label)+'<small>'+esc(worth)+'</small></span>':esc(label),
    {css,disabled:!here||disabled,value:JSON.stringify({kind:'mill',day:w.day,revision:r.revision,action,...fields})});
  const pair=(name,value)=>'<div><small>'+esc(name)+'</small><b>'+esc(value)+'</b></div>';
  const bread=n=>n+' flatbread';
  const loaves=q=>2*(q.privateSacks+q.publicSacks);
  const shelf=p.milling,field=millWatch(w);
  const key=p.story.secondKey,pickups=collections(w,p);
  const notice=key?.deed?'<h3>'+keyTitle+'</h3><p>'+esc(keyRule(key.deed.keeper))+'</p>'+
    (key.last?'<p class="small">'+esc(millNotice(w,key))+'</p>':'')+
    (shelf?.bread&&!pickups.some(q=>q.give)?'<p>The road kitchens are full. You keep all the bread.</p>':''):'';
  const collect=({deed,give})=>{
    const keep=shelf.bread-Number(!!give);
    const returns=['grain','bread'].filter(k=>shelf[k]).map(k=>
      (shelf.grain&&shelf.bread?(k==='grain'?'Barley':'Flatbread')+' · ':'')+
      exchangeText(app,k,{side:'receive',units:k==='bread'?keep:shelf.grain,here:true})).join(' · ');
    const label=deed?'Keep '+keep+' flatbread'+(give?' · Give 1 to road kitchens':'')+(shelf.grain?' · Take '+shelf.grain+' barley':''):'Collect all';
    return controls('take',label,{deed,give},false,deed?'':'mainBtn',returns);
  };
  const ownShelf=shelf?'Here for you · '+shelf.grain+' barley and '+shelf.bread+' flatbread.':
    'Leave up to three sacks. Each sack makes two flatbreads. Take everything back at any time.';
  const note=mode!=='mill'&&mode!=='share'?'The gate is shut to the wheel.':
    !m.wood?'The ovens are cold. Bring timber.':
    r.queued>0&&!t.privateSacks?'No shift available. Check the silt and pond.':
    r.queued>t.privateSacks?'Unmilled sacks stay in line tomorrow.':'';
  const crop=t.harvest+' barley';
  const workshop=PLACES.mill.name;
  const table='<div class="millCount">'+pair('Pond · now → dawn',r.pond+' → '+t.pond+' m³')+
    pair('Water to fields',t.irrigation+' m³')+pair('Harvest',crop)+pair('Sent downstream',t.outlet+' m³')+
    pair('For travellers',bread(t.privateSacks*2))+
    pair('For the stall',bread(t.publicSacks*2))+'</div>';
  return '<div class="ribbon"><span>'+esc(workshop)+' · Day '+w.day+'</span><span>'+icon('sun',16)+' '+esc(w.weather)+'</span></div>'+
    '<div class="millSetting">'+Object.entries(SLUICES).map(([k,[name]])=>button('gate',name,{value:k,active:k===mode})).join('')+'</div>'+
    '<p class="small">'+esc(SLUICES[mode][1])+'</p><section class="millSurvey">'+millSection(w,t)+table+'</section>'+
    '<div class="line apart"><b>Gate in use · '+SLUICES[r.mode][0]+'</b>'+
    (here?(r.mode===mode?'<small>Applies at dawn</small>':controls('gate','Set to '+SLUICES[mode][0],{mode},false,'mainBtn')):
      button('place','Go to '+esc(workshop),{value:'mill',icon:'marker'}))+'</div>'+
    (!here?'<p class="small">Preview any setting here. Visit the mill to change it for the whole valley.</p>':'')+
    '<p class="small">The dotted line estimates the pond at dawn. Travellers have queued '+r.queued+
    (r.queued===1?' sack.':' sacks.')+' Stock and new deliveries can change the result.</p>'+
    (field?'<div class="line"><span>'+esc(field.text)+'</span>'+
       (field.point?button('pin','Find the field · '+esc(formatGoods(bellCost(w,p))),{value:'paddock',icon:'marker'}):'')+'</div>':'')+
    '<h3>Your sacks</h3>'+(note?'<b class="millPause">'+esc(note)+'</b>':'')+'<p>'+esc(ownShelf)+'</p>'+
    notice+(here?'<div class="line">'+(shelf?pickups.map(collect).join(''):[1,2,3].map(n=>
      controls('leave','Leave '+n+' barley',{count:n},n>p.bag.grain,'',giftText(app,'grain',n))).join(''))+
      button('panel','Market',{icon:'basket',value:'market'})+'</div>':'')+
    '<p class="small">You carry '+p.bag.grain+' barley. The mill has '+m.grain+' barley and '+m.wood+
    ' timber. The ovens burn one timber for up to three sacks. Your turn comes before the stall. Every household gets a turn before any gets a second.</p>'+
    (here&&m.wood<6?'<div class="line">'+controls('fuel','Give 1 timber',{},!p.bag.wood,'',giftText(app,'wood'))+'</div>':'')+
    (h?'<h3>Yesterday · '+SLUICES[h.mode][0]+'</h3><p>'+loaves(h)+' flatbread, '+h.harvest+' barley harvested, '+h.wood+
      ' timber burned. '+(h.grazed?'The sow took one barley before the shift. ':'')+h.spill+' m³ spilled over the lip.</p>':'')+
    sectionLink('water','Water at dawn','book',SLUICES[mode][0]+' · '+t.silt+' of 4 silt layers');
}
