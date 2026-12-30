// One reusable symbol per good. Keep the name in text alongside the silhouette.
import { GOODS } from './progress.js';

const line=(d,color='433729',width=1.45)=>'<path d="'+d+'" stroke="#'+color+'" stroke-width="'+width+'" fill="none"/>';
const shape=(color,d)=>'<path d="'+d+'" fill="#'+color+'"/>';
const dot=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#'+color+'"/>';
const shapes={
  wood:shape('ac6842','M3 21V11L19 3l9 3v11L13 28Z')+
    shape('df9959','M3 11l16-8 9 3-15 10Z')+shape('ffd197','m3 11 10 5v12L3 21Z')+
    line('m6 16 4 2v5l-4-3Zm10 2 10-7m-9 11 6-4m-13-7 8-4'),
  grain:line('M7 29 23 7','ffd776',3)+
    shape('ffcd56','M20 12Q18 5 26 2q1 8-6 10ZM15 17Q9 13 14 6q6 4 1 11ZM16 18q4-8 12-5-3 7-12 5ZM10 23q-7-3-3-11 7 4 3 11ZM10 24q6-7 13-4-5 7-13 4Z'),
  stone:shape('879aa4','M2 22 8 9l12-5 8 7 2 11-7 5H9Z')+
    shape('c2d3d8','m2 22 6-13 12-5 8 7-13 3-6 13Z')+
    shape('687a84','m15 14 13-3 2 11-7 5Z')+shape('edf0e8','M8 9 20 4l8 7-13 3Z'),
  herb:line('m10 29 7-20m-3 9 8-5m-6 1-6-4','9ace75',2.6)+
    shape('76b976','M12 23Q3 23 3 14q8-1 9 9ZM11 26q6-8 14-5-6 9-14 5Z')+
    dot(9,10,5,'fff1c4')+dot(16,6,5,'fff1c4')+dot(23,11,5,'fff1c4')+
    line('M8 10h1m6-4h1m6 5h1','edac48',3),
  iron:shape('7e8999','m2 19 6-9 16-5 6 9v5L11 28l-9-5Z')+
    shape('b6d6ec','m2 19 6-9 9 4-6 10Z')+shape('ecf5f7','m8 10 16-5 6 9-13 0Z')+
    shape('7796b5','m11 24 6-10 13 0v5L11 28Z')+line('m19 17 8-1','ffd596'),
  fish:shape('499fa8','m9 19-6-2 2 11 6-6Q27 25 30 7 13 1 9 19Z')+
    shape('ace2db','M10 22Q21 21 30 7q-2 18-20 15Z')+
    shape('ee9168','m11 14-4-4 9-1m0 14 4 4 2-6')+line('M20 7q-1 6 6 9')+dot(25,10,1.4,'253742'),
  bread:shape('bb683d','M2 19C2 7 28 1 30 14v5C27 30 3 29 2 19Z')+
    '<ellipse fill="#e8aa57" cx="16" cy="15" rx="14" ry="9" transform="rotate(-10 16 15)"/>'+
    line('m9 13 3 5m2-8 4 7m2-7 3 5','ffe5a7',2.8),
  salve:shape('913e56','M10 7h12v4l5 4v10l-4 4H9l-4-4V15l5-4Z')+
    '<rect x="8" y="3" width="16" height="6" rx="2" fill="#f4b872"/>'+
    shape('dd6a6d','M5 15h22v10H5Z')+shape('fff0d0','M14 15h4v3h3v4h-3v3h-4v-3h-3v-4h3Z'),
  meal:shape('b56239','M2 15q1 13 14 14 12 0 14-14Z')+
    '<ellipse fill="#f7b654" cx="16" cy="15" rx="14" ry="5"/>'+
    line('M12 9q-3-3 0-6m6 6q-3-3 0-6','f2ede1',2.4)+line('M9 15h2m8-1h3','529a72',3)+line('M14 16h2','ffe2a6'),
  rope:line('M26 28 8 16C2 11 7 3 16 4c13 1 14 19 1 21-10 2-13-9-5-13q8-4 8 5','433729',6.5)+
    line('M26 28 8 16C2 11 7 3 16 4c13 1 14 19 1 21-10 2-13-9-5-13q8-4 8 5','e1ad62',4.6)+
    line('M9 7h2m7-3h-1m7 6h1m-3 12h1m-14-4h1m7 2v2m6 3v2','fff1bb',2.3),
  wool:shape('decba7','M3 16Q0 8 10 8q5-10 12-1 9 0 7 10 3 8-6 9-6 6-13 0-9 0-7-10Z')+
    shape('fffaf0','M3 16Q0 8 10 8q5-10 12-1 9 0 7 10-4-5-8 0-5-5-8 1-6-6-10-2Z')+
    line('M10 8q-3 6 3 5m9-6q3 6-3 5m-9 13q-2-5 3-5m5-2q-2 5 3 5'),
  arrow:shape('f6e3b5','M3 29 21 8l3 3L6 29Z')+shape('b6d3e1','m14 9 15-7-5 16-3-7Z')+
    shape('e06d4d','m4 23 1-8 6-4-1 7Zm4 4 6-6 7-1-5 6Z'),
  coal:'<g stroke="#b6bcca">'+shape('3a3d46','M2 20 4 10l8-6 9 3 4 11-3 7-14 2Z')+
    shape('717585','m4 10 8-6 9 3-8 9Z')+shape('232835','m13 16 8-9 4 11-3 7-14 2Z')+
    shape('4c5061','m19 24 2-8 7 2 2 7-6 3Z')+'</g>',
  glass:shape('44a99c','m3 18 8-13 11-3 7 10-3 11-14 7Z')+
    shape('b1f5ed','m3 18 8-13 11-3-8 11Z')+shape('77dfd0','m14 13 8-11 7 10-3 11Z')+
    shape('278e94','m3 18 11-5-2 17Z')+line('m18 10 3-6','eefdf6',2.1),
  coin:dot(16,16,14,'ce8932')+dot(15,15,12.5,'ffd779')+dot(15,15,10,'f0b348')+
    shape('fff1b9','m7 11 5 3 3-6 3 6 5-3-2 9H9Z')+line('M10 22h10'),
};

export function installGoods(){
  document.body.insertAdjacentHTML('afterbegin',
    '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute"><defs>'+
    Object.keys(GOODS).map(k=>'<symbol id="item-'+k+'" viewBox="0 0 32 32"><g stroke="#433729" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round">'+shapes[k]+'</g></symbol>').join('')+'</defs></svg>');
}
export const itemIcon=k=>'<svg width="24" height="24" class="itemIcon" aria-hidden="true" viewBox="0 0 32 32"><use href="#item-'+k+'"/></svg>';

const names=new Map(Object.entries(GOODS).map(([k,v])=>[v.name.toLowerCase(),k]));
// Names without the catalogue's plural or with an ordinary count suffix.
for(const [word,key] of Object.entries({
  crown:'coin',arrow:'arrow',flatbreads:'bread',ropes:'rope','fish stews':'meal',
}))names.set(word,key);
const words=new RegExp('\\b('+[...names.keys()].join('|')+')\\b','gi');
function good(text,m){
  const key=names.get(m[1].toLowerCase());
  const before=text.slice(0,m.index),after=text.slice(m.index+m[0].length);
  // A place, title, difficulty or control isn't a unit of stock.
  if(key==='coin'&&m[1].toLowerCase()==='crown'&&(/\b(?:a|the) $/i.test(before)||/^(?: Arch\b|[’']s\b)/i.test(after)))return;
  if(key==='grain'&&/^ (?:Mill|Vale)\b/i.test(after))return;
  if(key==='stone'&&(/^ (?:kiln|bridge|hall|road|yard|hammer|weights?|post|bag|arch)\b/i.test(after)||
    /^ by stone\b/i.test(after)||/\bstone by $/i.test(before)))return;
  if(key==='coal'&&/^ kiln\b/i.test(after))return;
  if(key==='iron'&&/^ oath\b/i.test(after))return;
  if(key==='arrow'&&(/\b(?:blue|red|left|right|up|down|W A S D or) $/i.test(before)||/^ keys?\b/i.test(after)||
    /\buse the $/i.test(before)&&/^ to (?:select|turn)\b/i.test(after)))return;
  return key;
}

// Decorate each changed surface once. Text nodes keep words and punctuation
// intact. Repainting a nested surface never duplicates an existing icon.
const skip='svg,script,style,select,textarea,input,.itemLabel,.errandGood,.srShelf,[aria-hidden="true"],[data-plain]';
export function illustrate(host){
  if(!host?.ownerDocument)return;
  const doc=host.ownerDocument;
  const iter=doc.createTreeWalker(host,NodeFilter.SHOW_TEXT);
  const changes=[];
  for(let n=iter.nextNode();n;n=iter.nextNode()){
    if(!n.data.match(words)||n.parentElement.closest(skip))continue;
    changes.push(n);
  }
  for(const n of changes){
    const frag=doc.createDocumentFragment();
    let offset=0;
    for(const m of n.data.matchAll(words)){
      const key=good(n.data,m);
      if(!key)continue;
      const before=n.data.slice(offset,m.index);
      // Keep small monetary amounts with their currency on a narrow card.
      const amount=key==='coin'&&n.parentElement.closest('.itemWorth,.kitchenGifts,.row small,output')&&
        before.match(/(?:^| )(\d{1,4}(?:\.\d{1,2})? )$/)?.[1];
      frag.append(amount?before.slice(0,-amount.length):before);
      const e=doc.createElement('span');
      e.className='itemLabel';
      e.innerHTML=itemIcon(key);
      e.append(m[1]);
      if(amount){
        const price=doc.createElement('span');
        price.className='coinAmount';
        price.append(amount,e);
        frag.append(price);
      }else frag.append(e);
      offset=m.index+m[0].length;
    }
    if(!offset)continue;
    frag.append(n.data.slice(offset));
    n.replaceWith(frag);
  }
}
