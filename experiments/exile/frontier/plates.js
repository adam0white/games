// Shared only between the camera and its local album. No room, save or
// recording code imports this file. The headings describe the rendered scene.
import { SEASONS } from './survey.js';
import { clockText } from './mechanics.js';
import { activeSite } from './wayfinding.js';

export const LIMIT=24;
export const caption=(w,p)=>({place:activeSite(w,p),day:w.day,season:w.season,
  weather:w.weather,clock:clockText(w)});
export const heading=q=>q.season[0].toUpperCase()+q.season.slice(1)+' · Day '+q.day+' · '+q.clock+' · '+q.weather;

export function folio(plates,place){
  const bySeason=SEASONS.map(season=>plates.find(q=>q.place===place&&q.season===season));
  return {place,bySeason,count:bySeason.filter(Boolean).length,missing:SEASONS.filter((_,i)=>!bySeason[i])};
}
export function collections(plates,here){
  // Group by named place across visits. Two photographs on one day are
  // separate pictures but the season counts once.
  const places=new Set([here,...plates.map(p=>p.place)]);
  return [...places].map(id=>folio(plates,id)).sort((a,b)=>b.count-a.count);
}

// Keep the pictures out of localStorage. Filling an album must not prevent
// the household's next ordinary save. Count and add in one transaction so
// two open tabs cannot fill the same final space or replace another picture.
export class AlbumFull extends Error {}
const database='exile:field-album:v1';
// Some WebKit browsing contexts reject Blob values in IndexedDB. Convert
// them before opening a transaction. An await inside it could release the
// last space between count and add.
export async function access(operation,record){
  if(operation==='keep'){
    const {image,thumb}=record;
    record={...record,image:await image.arrayBuffer(),thumb:await thumb.arrayBuffer()};
  }
  const result=await transaction(operation,record);
  if(operation!=='list')return result;
  const jpeg=data=>new Blob([data],{type:'image/jpeg'});
  return result.map(q=>({...q,image:jpeg(q.image),thumb:jpeg(q.thumb)}));
}
function transaction(operation,record){
  return new Promise((resolve,reject)=>{
    let done=false;
    const opening=indexedDB.open(database,1);
    const failed=error=>{done=true;reject(error);};
    opening.onupgradeneeded=()=>opening.result.createObjectStore('views',{keyPath:'id',autoIncrement:true});
    opening.onblocked=()=>failed(new Error('Storage blocked'));
    opening.onerror=()=>failed(opening.error);
    opening.onsuccess=()=>{
      const db=opening.result;
      if(done){db.close();return;}
      try{
        const tx=db.transaction('views',operation==='list'?'readonly':'readwrite');
        let result,cause;
        tx.oncomplete=()=>{db.close();resolve(result);};
        tx.onabort=()=>{db.close();failed(cause||tx.error||new Error('Transaction stopped'));};
        const views=tx.objectStore('views');
        if(operation==='list'){
          const read=views.getAll();
          read.onsuccess=()=>{result=read.result.reverse();};
        }else if(operation==='keep'){
          const count=views.count();
          count.onsuccess=()=>{
            if(count.result>=LIMIT){cause=new AlbumFull();tx.abort();return;}
            try{
              const entry=views.add(record);
              entry.onsuccess=()=>{result=entry.result;};
            }catch(error){cause=error;tx.abort();}
          };
        }else if(operation==='remove'&&Number.isSafeInteger(record)&&record>0){
          views.delete(record);
        }else tx.abort();
      }catch(error){db.close();failed(error);}
    };
  });
}

// Capture the colour buffer synchronously after the WebGL draw. No DOM text,
// interface, session data or player names enter the image. Keep a small preview
// for the contact sheet so opening 24 views need not decode 24 full frames.
export function cameraCopy(surface,limit){
  const scale=Math.min(1,limit/Math.max(surface.width,surface.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(surface.width*scale));
  canvas.height=Math.max(1,Math.round(surface.height*scale));
  const c=canvas.getContext('2d',{alpha:false});
  c.imageSmoothingQuality='high';
  c.drawImage(surface,0,0,canvas.width,canvas.height);
  return canvas;
}

// Inspect the small copy before committing a view. Some systems return a
// flat black canvas during a surface change. A solitary colour cannot record
// a scene. Retry on the next draw while the finder is open.
export function hasDetail(samples){
  const first=samples[0];
  return samples.some(colour=>colour!==first);
}

// Four photographs of a place form a single printable year. The portrait
// sheet gives upright phone pictures the full column. Fit mixed aspect
// ratios to the paper without trimming the player's picture.
export const printLayout=book=>book.bySeason.filter(q=>q.height>q.width).length>=3?
  {width:1120,height:2400,margin:60,top:142,cw:488,ch:1032,pitch:1110,type:26}:
  {width:1920,height:1480,margin:76,top:157,cw:872,ch:536,pitch:642,type:31};
export async function yearPrint(book){
  if(book.count!==4)throw Error('Four seasons required.');
  const canvas=document.createElement('canvas');
  const {width:w,height:h,margin,top,cw,ch,pitch,type}=printLayout(book);
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d',{alpha:false});
  c.fillStyle='#efe7d4';c.fillRect(0,0,w,h);
  c.strokeStyle='#ab8548';c.lineWidth=2;c.strokeRect(22,22,w-44,h-44);
  c.fillStyle='#1a312f';c.font='bold 58px Georgia,serif';c.fillText(book.place,margin,104,w-2*margin-365);
  c.font='24px system-ui';c.textAlign='right';c.fillText('EXILE    /    FOUR SEASONS',w-margin,99);c.textAlign='left';
  c.imageSmoothingQuality='high';
  for(const [i,q] of book.bySeason.entries()){
    const image=new Image(),url=URL.createObjectURL(q.image);
    try{
      image.src=url;await image.decode();
      const x=margin+(cw+24)*(i%2),y=top+pitch*Math.floor(i/2);
      const scale=Math.min(cw/image.width,ch/image.height);
      const width=image.width*scale,height=image.height*scale;
      const left=Math.round(x+(cw-width)/2),above=Math.round(y+(ch-height)/2);
      c.strokeStyle='#b9a783';c.strokeRect(left-4,above-4,width+8,height+8);
      c.drawImage(image,left,above,width,height);
      c.fillStyle='#253b37';c.font='bold '+type+'px Georgia,serif';
      c.fillText(heading(q),x,y+ch+44,cw-5);
    }finally{URL.revokeObjectURL(url);}
  }
  return canvas;
}
