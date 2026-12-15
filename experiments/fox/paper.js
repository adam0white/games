import {markCoin,pageIcons} from './icons.js';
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
  } else if (key==='encore') {
    // A bow under footlights, framed by two banks of clapping hands.
    cast.line(c,62,93,238,93,ink,8);
    cast.fox(c,129,61,33,.15);
    for(const side of [-1,1]){
      const x=150+side*72;
      for(const offset of [-1,1])cast.hand(c,x+9*offset,84,15,-1.57-.32*offset,false);
      for(let i=0;i<3;i++)cast.star(c,x+side*(i-1)*20,44-13*(i%2),6+i,red);
    }
    for(let i=0;i<7;i++)cast.oval(c,84+22*i,94,5,5,gold);
  } else if (['knock','offer','copy','retake','settings','return','result'].includes(key)) {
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
export function album(container,ids,path) {
  const el=(name,text='')=>{const node=document.createElement(name);node.textContent=text;return node;};
  container.replaceChildren(...ids.map(id=>{
    const item=el('article'), picture=el('canvas');
    item.dataset.page=id;
    picture.setAttribute('aria-hidden','true');
    print(picture,id,1);
    const card=cards[id], text=el('div');
    const title=el('h3',card.name);
    markCoin(title,pageIcons[id]??(/^face/.test(id)?'listeners':null));
    text.append(title);
    text.append(el('p',W.lessons[id]??card.line??card.what));
    if(W.lessons[id]) {
      const example=el('canvas');
      example.className='example';example.setAttribute('aria-hidden','true');
      demonstrateChange(example,id,1,path);text.append(example);
    }
    item.append(picture,text);
    return item;
  }));
}
export function sheet(get,id,motion) {
  const card=cards[id], b=get('unfold');
  print(get('vignette'),id);
  markCoin(get('prize'),pageIcons[id]??(/^face/.test(id)?'listeners':null));
  b.dataset.page=id;
  b.dataset.weight=card.weight;
  b.dataset.motion=motion;
  for(const [k,v] of Object.entries({cause:card.cause,prize:card.name,what:card.line ?? card.what,why:card.why,turn:card.line?'':W.unfold})) {
    get(k).textContent=v||'';
    get(k).hidden=!v;
  }
  b.setAttribute('aria-label',['cause','prize','what','why','turn'].map(k=>get(k).textContent).filter(Boolean).join(W.frame.dot));
  b.hidden=false;
  b.focus?.({preventScroll:true});
}

// The gold mark always follows the thing the hand is about to change.
// One 2D rendering for the live strip and the last frame in the book.
export function demonstrateChange(canvas,id,t,path) {
  const c=canvas.getContext('2d'), gold='#ffcf69', mint='#8ff5cb';
  if(canvas.width!==232 || canvas.height!==84){canvas.width=232;canvas.height=84;}
  c.setTransform(2,0,0,2,0,0);
  c.fillStyle='#341c29';c.fillRect(0,0,116,42);
  const ring=(x,y,r,col=gold,end=1)=>{
    c.beginPath();c.arc(x,y,r,-Math.PI/2,Math.PI*(2*end-.5));c.lineWidth=2;c.strokeStyle=col;c.stroke();
  };
  const bar=(x,y,w,col=gold)=>{c.fillStyle=col;c.fillRect(x,y,w,4);};
  const dot=(x,y,r,col=gold)=>cast.oval(c,x,y,r,r,col);
  const u=Math.min(1,t*1.3);
  const arrow=()=>{bar(46,19,20);cast.line(c,60,14,67,21,gold,2);cast.line(c,60,28,67,21,gold,2);};
  if(['moon','production','hard','bird'].includes(id)){
    ring(24,14,9);dot(24,14+16*u,5);
    for(let k=0;k<3;k++)ring(49+12*k,28,4,k<3*u?gold:'#826449');
    if(id==='bird') cast.bird(c,96,20,11,-u,0,false);else cast.star(c,95,21,4+8*u,mint);
  }else if(id==='class'||id==='pupils'){
    cast.lamp(c,66,35,13,0,0,true);
    ring(66,17,14);
    face(c,16+50*u,17,11,1,0,false);
    bar(84,23,13);bar(84,14,13+15*u,mint);
  }else if(id==='orders'||id==='bow'||id==='encore'){
    ring(19,21,13,gold,u);cast.star(c,19,21,7,gold);
    cast.line(c,39,12,61,34,gold,2);
    cast.line(c,61,34,61+44*u,34-27*u,mint,2);dot(61+44*u,34-27*u,3,mint);
  }else if(id==='forecast'){
    for(let i=0;i<3;i++){
      const x=16+31*i;
      bar(x,29,19);
      for(let k=0;k<=i;k++)cast.star(c,x+3+k*7,21-k*4,4,i===Math.round(2*u)?mint:gold);
    }
    ring(25+31*Math.round(2*u),20,16,mint);
  }else if(['wick','seats','thread'].includes(id)){
    cast.line(c,9,29,108,29,gold,1);
    for(let i=0;i<4;i++) {
      const x=19+i*26;
      if(i<2 || i-2<u*2) face(c,x,22,10,i,0,false);
      if(i>=2)ring(x,21,12);
    }
  }else if(['copy','reels','compare','retake','factor'].includes(id)){
    for(let j=1;j<=32;j++){
      const y=k=>{
        const drift=path?.[Math.round(((path?.length??1)-1)*k/32)]?.[3];
        return 19+(Number.isFinite(drift)?Math.max(-11,Math.min(11,drift*1.8)):7*Math.sin(.34*k));
      };
      cast.line(c,5+2*j,y(j-1),7+2*j,y(j),gold,2);
      if(j<=u*32)cast.line(c,5+2*j,y(j-1)+5,7+2*j,y(j)+5,mint,1.6);
    }
    ring(94,21,14);ring(94,21,10,mint,.35+u*.52);
  }else if(id==='cloth'){
    c.strokeStyle=gold;c.lineWidth=2;c.strokeRect(35-u*25,6,46+u*50,30);
    cast.moon(c,58,21,10,0,false);
  }else if(id==='trick'||id==='buyer'){
    cast.star(c,20,21,12,gold);arrow();ring(93,21,14,mint,u);
    if(id==='buyer')cast.lamp(c,93,29,9,0,0,true);else cast.star(c,93,21,9*u,gold);
  }else if(id==='tourChoice'){
    cast.fox(c,10,21,10,0,false);arrow();
    cast.cut(c,'M77 36V15L92 5L107 15V36Z',gold);dot(92,21,6);
    dot(92,21+u*9,4,'#5e2231');
  }else{
    if(id==='counter')face(c,21,21,14,0,0,false);
    else for(let i=0;i<3;i++)bar(8,10+i*9,28*(id==='open'?1-u:1));
    arrow();
    if(id==='open')cast.star(c,93,21,13*u,gold);
    else for(let i=0;i<3;i++)bar(76,28-i*9,12+u*i*9,mint);
  }
}
