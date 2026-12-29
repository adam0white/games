import { distance, bearing, hallAt, siteAt, inFootprint, BARLEY_FIELD, DOORS, INNS } from './valley.js';
import { roadStep, steering } from './road-step.js';
import { localCast } from './residents.js';
import { residentSpot } from './economy.js';
import { carrierSpot, wayfarer, marker } from './wayfarers.js';
import { FOE_NAMES, clearPath } from './combat.js';
import { gone, unavailable } from './absence.js';
import { wakeAt } from './attendance.js';
import { HALLS } from './vaults.js';
import { ISLANDS, atSea } from './tidewater.js';
import { seaPeople } from './story/straits.js';
import { NEEDLE_BELL } from './needle.js';
import { button, esc } from './icons.js';
import { illustrate } from './goods-art.js';

const headings=['north','northeast','east','southeast','south','southwest','west','northwest'];
export const headingName=angle=>headings[(8+Math.round(angle*4/Math.PI)%8)%8];

export function fieldReading(p){
  const point=BARLEY_FIELD,d=distance(p,point),here=inFootprint(p.x,p.z,point,0);
  return {id:'field',name:'Barley field',point,d,place:here?'here':Math.round(d)+' m '+headingName(bearing(p,point)),here};
}

// The south tent blocks a direct walk from the household chest. Guide
// forward input around it and stop just inside the rows.
export function fieldRoute(w,p,touch=false){
  if(!w.built.field||hallAt(p.x)||atSea(p.x))return null;
  const meters=distance(p,BARLEY_FIELD);
  const point=meters>25?steering(w,[p,BARLEY_FIELD],p.mounted,false):roadStep(w,p,BARLEY_FIELD);
  return {route:true,title:'Barley field',text:'Look for the gold stalk on the blue sign.',
    place:touch?'Push the stick up':'',point,meters,here:meters<2.15||distance(p,point)<.01};
}

// Projected points only. Recheck a live party before facing a speaker who
// may have just left. Do not reveal an enemy behind a wall or offer a hit.
export function nearbyReadings(w,p){
  const rows=[];
  const add=(id,name,point,reason='',limit=24)=>{
    if(!point)return;
    const d=distance(p,point);
    if(!(d<=limit))return;
    const place=d<.5?'here':Math.round(d)+' m '+headingName(bearing(p,point));
    rows.push({id,name,point,d,place,reason});
  };
  const resident=(id,name,q)=>{
    if(gone(w,id))return;
    add('person-'+id,name,q,unavailable(w,id)?'Resting':wakeAt(w,id)?'Asleep':'',32);
  };
  if(atSea(p.x)){
    for(const c of seaPeople)resident(c.id,c.name,ISLANDS[c.site].keeper);
  }else if(!hallAt(p.x)){
    for(const c of localCast(p.story,w))resident(c.id,c.name,residentSpot(w,c.id));
    for(const c of w.carriers)resident(marker(c.trade),wayfarer(w.seed,c.trade).name,carrierSpot(w,c));
    for(const q of Object.values(DOORS))if(q.id!=='inn'||w.built.house)add('door-'+q.id,HALLS[q.id].name,q,'Entrance');
    const step=INNS[siteAt(p)];
    if(step)add('inn-'+step.site,'Inn door',step,'Warm up',32);
    if(w.built.field&&siteAt(p)==='camp')rows.push(fieldReading(p));
    if(!p.mounted)add('horse','Horse',p.horse);
    add('bell','Survey bell',NEEDLE_BELL);
  }
  for(const q of Object.values(w.players))if(q!==p&&q.id!==p.id&&q.online&&!(p.aboard&&p.aboard===q.aboard))
    add('seat-'+q.id,q.title,q,q.health>0?'Party':'Needs help');
  for(const e of w.enemies)if(e.health>0&&!gone(w,e.id)&&distance(p,e)<=24&&clearPath(w,p,e))
    add('foe-'+e.id,FOE_NAMES[e.kind],e,unavailable(w,e.id)?'Resting':'Foe');
  return rows.sort((a,b)=>a.d-b.d);
}

const label=({name,reason})=>name+(reason?' · '+reason:'');
const title=({id,name,reason,place,here})=>(id==='field'&&!here?'Find ':'Face ')+name+(reason?', '+reason:'')+', '+place;
const rowButton=row=>button('faceNearby','<span>'+esc(label(row))+'</span><small>'+row.place+'</small>',{
  value:row.id,title:title(row),icon:'compass',
});
export function nearbyList(w,p){
  const rows=nearbyReadings(w,p);
  return '<details class="mapLegend surroundings" data-fold="nearby"'+(rows.length?'':' hidden')+'>'+
    '<summary>Nearby · '+rows.length+' <kbd>Q</kbd></summary><div>'+rows.map(rowButton).join('')+'</div></details>';
}

// A companion can come into range or leave without a new map. Keep the
// open list in reading order so riders never swap places under a tap or Q.
export function syncNearby(w,p,host){
  const list=host.querySelector('details[data-fold=nearby]');
  if(!list)return;
  const rows=nearbyReadings(w,p),empty=rows.length===0;
  if(empty&&list.hidden)return;
  const summary=list.querySelector('summary'),box=list.querySelector('div');
  const old=new Map([...box.children].map(el=>[el.dataset.value,el]));
  if(old.size!==rows.length)summary.firstChild.nodeValue='Nearby · '+rows.length+' ';
  for(const [index,row] of rows.entries()){
    let el=old.get(row.id);
    if(!el){
      box.insertAdjacentHTML('beforeend',rowButton(row));
      el=box.lastElementChild;illustrate(el);
    }else{
      old.delete(row.id);
      const next=title(row);
      if(el.title!==next){
        el.title=next;
        el.setAttribute('aria-label',next);
        const name=el.querySelector('span');name.textContent=label(row);illustrate(name);
        el.querySelector('small').textContent=row.place;
      }
    }
    if(!list.open&&box.children[index]!==el)box.insertBefore(el,box.children[index]);
  }
  // Never let Enter face another person after the selected one has left.
  const active=host.ownerDocument.activeElement;
  if(empty&&list.contains(active))host.querySelector('#heading')?.focus({preventScroll:true});
  else if(active&&old.get(active.dataset.value)===active)summary.focus({preventScroll:true});
  for(const el of old.values())el.remove();
  if(list.hidden!==empty)list.hidden=empty;
}
export function stepNearby(panel,step=1){
  const list=panel.querySelector('details[data-fold=nearby]');
  if(!list)return false;
  const rows=[...list.querySelectorAll('button')];
  if(!rows.length)return false;
  list.open=true;
  const i=rows.indexOf(document.activeElement);
  const start=i<0&&step<0?0:i;
  rows[(start+step+rows.length)%rows.length].focus();
  return true;
}
