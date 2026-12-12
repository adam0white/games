import { face } from './cast/room.js';
import * as cast from './cast/index.js';
import { cards } from './unlock.js';
import { words as W } from './text.js';

// One cut-out vignette per sheet. Coordinates are in the same 300 x 124
// aperture for the unfolded card and the miniature in the book.
export function print(canvas,id,density=2) {
  canvas.width=300*density;
  canvas.height=124*density;
  const c=canvas.getContext('2d');
  c.save();
  c.scale(density,density);
  const gold='#fff2af', ink='#381725', red='#932e25';
  const light=c.createRadialGradient(150,70,7,150,68,140);
  light.addColorStop(0,'#fff8cb');
  light.addColorStop(.55,'#ffb85f');
  light.addColorStop(1,'#b64830');
  cast.oval(c,150,63,148,59,light);
  c.beginPath(); c.ellipse(150,63,147,58,0,0,2*Math.PI); c.clip();
  for(let i=0;i<34;i++) cast.star(c,(79*i)%300,8+(41*i)%102,1.3+i%3,gold,i);
  for(const sign of [-1,1]) {
    c.save();
    if(sign<0) { c.translate(300,0); c.scale(-1,1); }
    cast.cut(c,'M0 0 H108 Q90 49 46 71 L81 118 L0 124 Z',ink);
    cast.cut(c,'M0 0 H94 Q79 40 37 66 L54 120 L0 124 Z',red);
    cast.line(c,16,72,59,62,'#e4a64f',5);
    cast.star(c,53,64,9,gold);
    c.restore();
  }
  const key=id.split('_')[0];
  if(id.startsWith('face')) face(c,150,65,40,+id.slice(4)-1,0,false);
  else if (['reels','factor','compare','waiting','thread'].includes(key)) {
    cast.line(c,101,36,199,36,ink,5);
    cast.line(c,101,93,199,93,ink,5);
    for(const x of [101,199]) {
      cast.oval(c,x,64,31,31,ink);
      cast.oval(c,x,64,25,25,red);
      for(let j=0;j<5;j++) {
        const angle=j*2*Math.PI/5+(x===101?.6:0);
        cast.oval(c,x+16*Math.cos(angle),64+16*Math.sin(angle),7,7,gold);
      }
      cast.star(c,x,64,8,gold);
    }
    cast.moon(c,150,64,13);
  } else if (['production','windows','hard','cloth','wide','seats'].includes(key)) {
    for(let i=0;i<3;i++) {
      const x=77+i*51,y=42-16*(i%2);
      c.fillStyle=ink;c.fillRect(x-3,y-3,48,60);
      c.fillStyle=gold;c.fillRect(x,y,42,54);
      if (i===1) cast.moon(c,x+21,y+27,15);
      else face(c,x+21,y+24,16,i,0,false);
    }
    if(key==='seats') cast.crowd(c,112,97,13,8);
  } else if (key==='counter'||key==='flow'||key==='call') {
    face(c,110,66,35,0,0,false);
    for(let j=0;j<3;j++) {
      c.beginPath();c.arc(128,78,31+j*21,-.68,.44);
      c.strokeStyle=j===1?red:ink;c.lineWidth=5;c.stroke();
    }
    cast.star(c,224,64,14,ink);
  } else if (key==='towns'||key==='tour'||key==='tourChoice'||key==='street') {
    cast.moon(c,144,36,22);
    for(let i=0;i<7;i++) {
      c.save(); c.translate(58+i*27,89-(i%3)*6);
      cast.cut(c,'M-15 30 V-9 L0 -29 L15 -9 V30Z',i%2?red:ink);
      c.fillStyle=gold; c.fillRect(-5,-8,10,16);
      c.restore();
    }
  } else if (['stars','trick','opening'].includes(key)) {
    for(const x of [96,204,150]) {
      const y=x===150?50:75,r=x===150?36:22;
      cast.star(c,x,y,r+5,ink);cast.star(c,x,y,r,gold);cast.star(c,x,y,r*.58,red);
    }
  } else if(['groups','crowd','school','pupils','class','specialty','answer'].includes(key)) {
    if(key==='crowd'||key==='answer') for(let i=0;i<5;i++) cast.crowd(c,62+i*39,57,7,12);
    const n=key==='groups'?4:5;
    for(let i=0;i<n;i++) face(c,150+(i-(n-1)/2)*42+(key==='groups'?(i<2?-10:10):0),81-i%2*15,19,key==='groups'?8+i:i,0,false);
  } else if (['knock','offer','copy','encore','retake','settings','return','result'].includes(key)) {
    cast.rod(c,109,49,136,129,22);
    cast.moon(c,109,49,27);
    face(c,186,72,34,12,0,false);
  } else if (key==='bird') {
    cast.moon(c,103,48,24);
    cast.line(c,186,0,186,71,ink,2);
    cast.bird(c,186,73,44,-.3);
  } else if (['wick','longWick','gust','auto','buyer','lamp','night'].includes(key)) {
    for(const x of [101,199,150]) cast.lamp(c,x,x===150?57:80,x===150?33:20,(x-150)/75,0,true);
  } else if (['fox','bite','ending','open','telling'].includes(key)) {
    cast.moon(c,109,31,21);
    cast.fox(c,127,69,40,.82);
  } else {
    cast.rod(c,150,53,139,135,30);
    cast.moon(c,150,53,34,-.22);
    for (const x of [88,212]) cast.star(c,x,48,12,ink,.1);
  }
  if (id.includes('_')) {
    cast.line(c,65,97,235,97,red,4);
    for(const x of [67,150,233]) cast.star(c,x,97,9,gold);
  }
  c.restore();
}
export function album(container,ids) {
  const el=(name,text='')=>{const node=document.createElement(name);node.textContent=text;return node;};
  container.replaceChildren(...ids.map(id=>{
    const item=el('article'), picture=el('canvas');
    item.dataset.page=id;
    picture.setAttribute('aria-hidden','true');
    print(picture,id,1);
    const card=cards[id], text=el('div');
    if (card.cause) text.append(el('i',card.cause));
    text.append(el('h3',card.name),el('p',card.line ?? card.what));
    if(card.why) text.append(el('p',card.why));
    item.append(picture,text);
    return item;
  }));
}
export function sheet(get,id,motion) {
  const card=cards[id], b=get('unfold');
  print(get('vignette'),id);
  b.dataset.page=id;
  b.dataset.weight=card.weight;
  b.dataset.motion=motion;
  for(const [k,v] of Object.entries({cause:card.cause,prize:card.name,what:card.line ?? card.what,why:card.why,turn:card.line?'':W.unfold})) {
    get(k).textContent=v||'';
    get(k).hidden=!v;
  }
  b.hidden=false;
  b.focus?.({preventScroll:true});
}
