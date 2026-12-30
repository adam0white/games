// The last published clock is the starting point. Both authorities send
// whole percentages of the remaining night, never intermediate player state.
import { clockAt, restReading } from './mechanics.js';

const stars=Array.from({length:39},(_,i)=>{
  const x=5+(i*71)%349,y=4+((i*i+3)*17)%47;
  return i%7?'<circle cx="'+x+'" cy="'+y+'" r=".85"/>':
    '<path d="M'+x+' '+y+'l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>';
}).join('');
const pines=Array.from({length:33},(_,i)=>
  '<path transform="translate('+11*i+' '+(78-9*Math.cos(i/3))+') scale('+(1+.6*Math.cos(5*i))+')" d="M0-19l-5 12 2-1-5 10h16L3-8l2 1Z"/>').join('');

function skyTime(w,part){
  const tick=w.dayTime+Math.floor((w.dayLength-w.dayTime)*part);
  const angle=(tick/w.dayLength+2/24)*Math.PI*2;
  const high=Math.sin(angle),day=Math.min(1,Math.max(0,.46+high*1.25));
  // East at left. Set the sun behind the hills, then lift the moon.
  const x=146*Math.cos(angle),y=62*Math.sin(angle);
  return {clock:clockAt(w,tick),style:'--light:'+day+';--sun-x:'+(-x)+'px;--sun-y:'+(-y)+'px'};
}

export function skyline(w,rest=false){
  const prefix=rest?'rest':'town';
  return '<svg class="townSky" aria-hidden="true" viewBox="0 0 360 96" preserveAspectRatio="xMidYMid slice" style="'+skyTime(w,0).style+'">'+
    '<defs><linearGradient id="'+prefix+'Day" x2="0" y2="1">'+
    '<stop stop-color="#488c9b"/><stop offset=".64" stop-color="#f2c787"/><stop offset="1" stop-color="#d87851"/></linearGradient>'+
    '<linearGradient id="'+prefix+'Night" x2="0" y2="1"><stop stop-color="#0e1b37"/><stop offset="1" stop-color="#796e8a"/></linearGradient></defs>'+
    '<path fill="url(#'+prefix+'Night)" d="M0 0h360v96H0z"/><g fill="#fcf3ce">'+stars+
    '<path class="nightMoon" d="M181 55a12 12 0 1 0 13 16 14 14 0 0 1-13-16Z"/></g>'+
    '<g class="daySky"><path fill="url(#'+prefix+'Day)" d="M0 0h360v96H0z"/>'+
    '<path fill="#fff1da" opacity=".46" d="M110 19l66-3 21 4Zm110 9 57-4 65 6ZM37 38l25-4 47 4Z"/></g>'+
    '<g class="daySun" fill="#fff0b6"><circle cx="180" cy="69" r="24" opacity=".16"/><circle cx="180" cy="69" r="13"/></g>'+
    '<path fill="#466470" d="m0 32 28-13 52 38 26-16 48 20 21-14 32 18 37-15 12 6 23-21 13 8 27-25 41 24v54H0z"/>'+
    '<path fill="#ead5ae" d="m268 45 11-10 13 8 27-25 30 17-26-9 2 6-10-4-24 20-11-8Z"/>'+
    '<path fill="#22494f" d="M0 27q107 34 177 39T360 37v59H0z"/><g fill="#13343b">'+pines+'</g>'+
    '<path fill="#0b252e" d="M0 75q98 22 172 8t188-10v23H0zM55 77V58h-6l23-18h37l22 18h-6v19zm18-41 4 4h5V29h7v12Z"/>'+
    '<path fill="#d89158" d="M65 64h6v7h-6zm14 0h6v7h-6Zm20 0h6v7h-6Zm14 0h6v7h-6Z"/></svg>';
}

export function drawNight(notice,w,p,percent,reduced){
  const part=Math.min(99,Math.max(0,percent));
  let card=notice.querySelector('.nightCrossing');
  if(!card){
    const {food,health}=restReading(w,p);
    notice.innerHTML='<div class="nightCrossing">'+skyline(w,true)+
      '<b>Until dawn · 08:00</b><span aria-live="off"></span>'+
      '<progress aria-label="Until dawn" max="100"></progress>'+
      '<small>At dawn · Food '+food.join(' → ')+' · Health '+health.join(' → ')+'</small></div>';
    notice.hidden=false;
    card=notice.firstElementChild;
    card.dataset.day=w.day;
  }
  const meter=card.querySelector('progress');
  if(meter.hasAttribute('value')&&meter.value>=part)return;
  const {clock,style}=skyTime(w,part/100);
  if(!reduced)card.firstElementChild.setAttribute('style',style);
  card.querySelector('span').textContent='≈ '+clock;
  meter.value=part;
  meter.setAttribute('aria-valuetext',part+'% · About '+clock);
}
