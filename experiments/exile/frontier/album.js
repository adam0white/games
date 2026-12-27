// A local camera in the existing pause surface. It owns its lens and never
// sends it to the room. A shutter request lasts only for this panel's lifetime.
import { canvasBlob, shareImage } from '../../kit/share.js';
import { downloadBlob } from './archive.js';
import { cameraCopy, caption, heading, access, AlbumFull, collections, yearPrint, hasDetail, LIMIT } from './plates.js';
import { clamp } from './valley.js';
import { CAMERAS, MAP_SCALES } from './input.js';
import { esc, symbol, button as btn } from './icons.js';

const finderName='finder',galleryName='album';
export const photographic=id=>id===finderName||id===galleryName;
const line=msg=>'<p class="small">'+esc(msg)+'</p>';
const cap=title=>'<h2 id="heading">'+esc(title)+'</h2>';
const action=(v,name,opts={})=>btn('field',name,{value:v,...opts});
const iconButton=(v,icon,title)=>symbol('field',icon,title,v);
const close=()=>symbol('close','x','Resume game');
const camera=(label='Frame a view')=>action('finder',label,{icon:'camera',css:'mainBtn'});
const plain=err=>err instanceof AlbumFull?'Album full. Save this picture to a file or make space for a new one.':
  'Could not keep this picture on this device. You can still share or download it.';
const cover=(q,src)=>'<img src="'+esc(src)+'" alt="'+esc(q.place+' · '+heading(q))+'">';
function fileActions(blob,print=false){
  let canShare=false;
  try{canShare=!!navigator.canShare?.({files:[new File([blob],'exile.jpg',{type:blob.type})]});}catch{}
  return action('export',print?'Download print':'Download',{icon:'copy',css:print?'mainBtn':''})+
    (canShare?action('share','Share',{icon:'link'}):'');
}
const dateLine=q=>'<div class="kicker">'+esc(heading(q))+'</div><h3>'+esc(q.place)+'</h3>';
const note='This browser keeps one album across households. Pictures stay out of saves and play records. Anyone visible in the game will appear in your picture.';
const state=(panel,control)=>panel.lens??={
  mode:'follow',yaw:control.yaw,pitch:control.pitch,zoom:control.zoom,focal:1,
};
const nav=(q,index)=>action('see.'+index,cover(q,URLFor(q.thumb))+
  '<span>'+esc(q.place)+'<small>'+esc(heading(q))+'</small></span>',{css:'fieldThumb'});
const urls=new Map();
function URLFor(blob){
  if(!urls.has(blob))urls.set(blob,URL.createObjectURL(blob));
  return urls.get(blob);
}
let handlers;
export function clearFilm(){
  handlers?.abort();handlers=null;
  for(const url of urls.values())URL.revokeObjectURL(url);
  urls.clear();
}
function cameraPanel(app,host){
  const {panel,control,w,p}=app,lens=state(panel,control),here=caption(w,p);
  const live=app.room?' · Live party':'';
  host.innerHTML='<div class="fieldTop">'+cap(here.place)+'<span>'+esc(here.clock+live)+'</span>'+close()+'</div>'+
    '<div class="finderDrag" aria-hidden="true"></div>'+
    '<div class="fieldBottom">'+
    '<div class="fieldTools">'+iconButton('less','less','Zoom out')+
    '<output id="fieldZoom" aria-label="Zoom"></output>'+iconButton('more','plus','Zoom in')+
    action('mode',esc((app.view.atlas?MAP_SCALES:CAMERAS)[lens.mode]),{icon:'camera'})+'</div>'+
    '<div class="fieldTools">'+iconButton('album','book','Field album')+
    action('shutter','Take picture',{icon:'camera',css:'mainBtn'})+'</div></div>';
  const target=host.querySelector('.finderDrag');
  let start;
  const on=(type,fn,el=target)=>el.addEventListener(type,fn,{signal:handlers.signal});
  const adjust=(yaw,pitch)=>{
    lens.yaw+=yaw;lens.pitch=clamp(lens.pitch+pitch,-.83,1.18);
  };
  const zoom=factor=>{
    lens.focal=clamp(lens.focal*factor,1,2.8);
    host.querySelector('output').textContent=lens.focal.toFixed(1)+'×';
  };
  panel.zoom=zoom;
  zoom(1);
  on('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    target.setPointerCapture(e.pointerId);
    start={x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  on('pointermove',e=>{
    if(start?.id!==e.pointerId)return;
    const k=2/(Math.min(innerHeight,innerWidth)*lens.focal);
    adjust((e.clientX-start.x)*k,(e.clientY-start.y)*k);
    start.x=e.clientX;start.y=e.clientY;
  });
  on('lostpointercapture',()=>{start=null;});
  on('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001));},host);
  on('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    const k=.065/lens.focal;
    switch(e.code){
      case 'ArrowLeft':adjust(-k,0);break;
      case 'ArrowRight':adjust(k,0);break;
      case 'ArrowUp':adjust(0,-k);break;
      case 'ArrowDown':adjust(0,k);break;
      case 'Equal':zoom(1.1);break;
      case 'Minus':zoom(1/1.1);break;
      default:return;
    }
    e.preventDefault();
  },host);
  host.querySelector('[data-value=shutter]').focus({preventScroll:true});
}
function gallery(panel,here){
  const data=panel.data;
  if(!data)return '<p role="status">Opening the field album…</p>';
  if(data.offline)return camera()+line('Photo storage is unavailable. You can still make a picture and download it.')+line(note);
  const {plates}=data;
  const books=collections(plates,here.place);
  const top=books[0],ready=books.filter(book=>book.count===4);
  const shelf=ready.map((book,i)=>action('print.'+i,esc(book.place)+' · Four seasons',{icon:'book'})).join('');
  const next=books.find(b=>b.place===here.place);
  const seasons='<div class="fieldSeasons">'+['spring','summer','autumn','winter'].map((s,i)=>
    '<span class="'+(top.bySeason[i]?'recorded':'')+'">'+(top.bySeason[i]?'✓ ':'')+s+'</span>').join('')+'</div>';
  return '<div class="line">'+camera()+'<strong>'+plates.length+' / '+LIMIT+'</strong></div>'+
    line('Drag or use the arrows to turn. Zoom with the wheel or + and −. Take a picture, then choose Keep.')+
    '<article class="entry"><div class="kicker">A year in one place</div><h3>'+esc(top.place)+'</h3>'+seasons+
    (top.count<4?line('Keep a view of the same place in all four seasons for a printable set. Each season lasts four days.'):
      '<div class="line">'+shelf+'</div>')+
    (top.place!==here.place?line('Here at '+here.place+' · '+next.count+' of 4 seasons'):'')+'</article>'+
    (plates.length?'<div class="fieldSheet">'+plates.map(nav).join('')+'</div>':'')+line(note);
}
function focusPage(panel){
  const q=panel.record;
  const tools=panel.confirm?
    '<p>Remove this picture from the local album?</p><div class="line">'+action('cancel','Keep it')+action('remove','Remove picture')+'</div>':
    '<div class="line">'+(!q.id? action('keep','Keep',{icon:'check',css:'mainBtn'}):'')+
    fileActions(q.image)+
    (q.id?action('confirm','Remove'):camera('Retake'))+'</div>';
  const print=panel.print;
  return '<figure class="fieldView">'+(print?'<img src="'+esc(URLFor(print))+'" alt="Four views of '+esc(q.place)+'">':
    cover(q,URLFor(q.image)))+'</figure>'+
    (print?'<h3>'+esc(q.place)+' · Four seasons</h3>':dateLine(q))+
    (print?'<div class="line">'+fileActions(print,true)+'</div>':tools)+
    (!q.id?line('Keep adds this view to your album in this browser. Retake or close to discard it.'):'');
}
export function renderField(app,host){
  const panel=app.panel;
  handlers=new AbortController();
  if(panel.page===finderName)return cameraPanel(app,host);
  const here=caption(app.w,app.p),single=!!panel.record;
  host.innerHTML='<div class="panelHead">'+(single?iconButton('album','back','Field album'):symbol('panel','menu','All pages','pause'))+
    cap(single?'Picture':'Field album')+close()+'</div><div class="scroll">'+
    (single?focusPage(panel):gallery(panel,here))+'<p id="fieldStatus" role="status"></p></div>';
  if(!single&&!panel.data){
    const token=handlers;
    const finish=data=>{
      if(token.signal.aborted||app.panel!==panel)return;
      panel.data=data;clearFilm();renderField(app,host);
    };
    access('list').then(plates=>finish({plates}),()=>finish({offline:true}));
  }
  const preferred=panel.confirm?'cancel':single?panel.record.id?'album':'keep':'finder';
  (host.querySelector('[data-value="'+preferred+'"]')||host.querySelector('button'))?.focus({preventScroll:true});
}
function disableButtons(disabled){
  for(const b of document.querySelectorAll('#panel [data-do=field]'))b.disabled=disabled;
}
export async function fieldAction(app,v,page){
  const {panel}=app;
  if(!panel||!photographic(panel.page)||panel.working)return;
  const {lens,data,record}=panel;
  const [id,pos]=v.split('.');
  const album=extras=>page(galleryName,{lens,...extras});
  const message=text=>{if(app.panel===panel)document.getElementById('fieldStatus').textContent=text;};
  switch(id){
    case 'finder':page(finderName,{lens});return;
    case 'mode':{
      const modes=['follow','eyes','high'];
      lens.mode=modes[(modes.indexOf(lens.mode)+1)%modes.length];
      page(finderName,{lens});return;
    }
    case 'more':panel.zoom(1.25);return;
    case 'less':panel.zoom(.8);return;
    case 'shutter':panel.release=true;return;
    case 'album':album();return;
    case 'see':album({record:data.plates[Number(pos)]});return;
    case 'cancel':case 'confirm':album({record,confirm:id==='confirm'});return;
  }
  panel.working=true;disableButtons(true);
  try{
    if(id==='keep'){
      const key=await access('keep',record);
      if(app.panel!==panel)return;
      album({record:{...record,id:key}});app.notify('Kept in this browser.');
    }else if(id==='remove'&&panel.confirm){
      await access('remove',record.id);
      if(app.panel===panel)album();
    }else if(id==='print'){
      const all=collections(data.plates,caption(app.w,app.p).place).filter(b=>b.count===4);
      const book=all[Number(pos)];
      const print=await canvasBlob(await yearPrint(book),'image/jpeg');
      if(!print)throw Error('Print unavailable');
      if(app.panel===panel)album({record:book.bySeason[0],print});
    }else if(id==='export'||id==='share'){
      const suffix=panel.print?'four-seasons':'day-'+record.day;
      const image=panel.print||record.image,name='exile-'+suffix+'.jpg';
      if(id==='export'){downloadBlob(image,name);message('Download started.');return;}
      const result=await shareImage(image,{name});
      message(({failed:'Could not save the view.',saved:'Download started.',shared:'Shared.'})[result]||'');
    }
  }catch(error){
    message(id==='keep'?plain(error):id==='remove'?'Could not remove this picture. Try again.':'Could not prepare this picture.');
  }finally{
    if(app.panel===panel){panel.working=false;disableButtons(false);}
  }
}
export function takePicture(app,surface,page){
  const {panel,w,p}=app;
  if(!panel?.release||panel.working)return;
  panel.release=false;panel.working=true;disableButtons(true);
  const meta=caption(w,p);
  const fail=()=>{
    if(app.panel!==panel)return;
    panel.working=false;disableButtons(false);app.notify('Could not take the picture. Try again.');
  };
  try{
    const c=cameraCopy(surface,1920),t=cameraCopy(c,320);
    const pixels=t.getContext('2d').getImageData(0,0,t.width,t.height).data;
    if(!hasDetail(new Uint32Array(pixels.buffer))){
      panel.retries=(panel.retries||0)+1;
      if(panel.retries>2){panel.retries=0;fail();return;}
      panel.working=false;panel.release=true;return;
    }
    meta.width=c.width;meta.height=c.height;
    Promise.all([canvasBlob(c,'image/jpeg'),canvasBlob(t,'image/jpeg')]).then(([image,thumb])=>{
      if(!image||!thumb){fail();return;}
      if(app.panel===panel)page(galleryName,{lens:panel.lens,record:{...meta,image,thumb}});
    },fail);
  }catch{fail();}
}
