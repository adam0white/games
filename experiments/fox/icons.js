import {glossary} from './text.js';

const colours=['#ffda81','#ff937f','#edb349','#87e5cf','#c09bff','#91ccff',
  '#f6b99d','#ffa651','#ffbc58','#fff2bf','#f48d68','#f4b586','#93e2ff','#ffc458','#87e5cf','#ffda81','#fff0af'];
const paths=[
  'M4 10Q4 4 10 4H14Q21 4 21 11Q21 18 14 18H11L5 22L6 17Q4 15 4 10ZM8 9H17V11H8ZM8 13H14V15H8Z',
  'M3 10L6 12L5 4L8 3L10 10L11 2H14L14 10L17 4L20 5L17 15Q16 22 11 22Q7 22 5 17Z',
  'M12 1L15 8L23 9L17 15L19 23L12 19L5 23L7 15L1 9L9 8Z',
  'M1 5H23V10Q18 12 23 14V19H1V14Q6 12 1 10ZM14 7V17H16V7Z',
  'M7 7a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M2 22Q2 13 12 13Q22 13 22 22Z',
  'M12 1A11 11 0 1 0 12 23A11 11 0 1 0 12 1M12 7A5 5 0 1 0 12 17A5 5 0 1 0 12 7',
  'M1 21Q0 13 6 13Q12 13 11 21ZM2 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M13 21Q12 13 18 13Q24 13 23 21ZM14 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  'M2 7H7V3H17V7H22V21H2ZM9 5V7H15V5ZM3 12H10V15H14V12H21V11H3Z',
  'M12 1Q4 7 11 9Q17 10 12 1ZM8 10H16V19L20 22H4L8 19Z',
  'M1 3H23V6H21V18H23V21H1V18H3V6H1ZM7 9L9 15L12 17L15 15L17 9L13 11H11Z',
  'M2 4H22V10H2ZM1 12H23V16H20V21H17V16H7V21H4V16H1Z',
  'M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0 -22M10 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16 11a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M14 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 11a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  'M12 12A6 6 0 1 1 15 15L8 22H2V17ZM14 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  'M1 20V16H4V20ZM6 20V13H9V20ZM11 20V10H14V20ZM16 20V7H19V20ZM21 20V4H24V20Z',
  'M4 4H11V10H8L6 7Q2 13 8 18Q15 23 20 14L23 15Q18 27 6 21Q-3 14 4 5ZM11 16L19 3L23 6L15 18L10 21Z',
  'M1 3H23V21H17Q17 16 20 12Q14 11 12 5Q10 11 4 12Q7 16 7 21H1ZM12 11L14 14L17 14L15 17L16 20L12 18L9 20L10 17L7 14L10 14Z',
  'M12 1L15 9L22 12L15 15L12 23L9 15L2 12L9 9Z'
];
const art=paths.map((path,i)=>'url("data:image/svg+xml,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill-rule="evenodd" fill="'+colours[i]+'" stroke="#461f27" stroke-width=".9" d="'+path+'"/></svg>')+'")');
export const keys=Object.keys(glossary);
const index=key=>typeof key==='number'?key:keys.indexOf(key);
export const coinImage=key=>art[index(key)];
export function symbol(c,key,x,y,size) {
  const i=index(key);
  if(!art[i])throw Error('Unknown icon '+key);
  c.save(); c.translate(x-size/2,y-size/2); c.scale(size/24,size/24);
  c.fillStyle=colours[i];c.strokeStyle='#461f27';c.lineWidth=.9;
  const path=new Path2D(paths[i]);
  c.fill(path,'evenodd');c.stroke(path);c.restore();
}
export function markCoin(el,i) {
  delete el.dataset.multiple;
  if(Array.isArray(i)) {
    for(const key of i)if(!art[key])throw Error('Unknown icon '+key);
    if(i.length>1){
      el.dataset.multiple=i.join('-');
      el.style.setProperty('--strip-width',19*i.length+'px');
      el.style.setProperty('--strip-art',i.map((k,p)=>art[k]+' '+p*19+'px center/19px 19px no-repeat').join(','));
    }
    i=i[0];
  }
  if(i==null){delete el.dataset.coin;return;}
  i=index(i);
  if(!art[i])throw Error('Unknown icon '+i);
  el.dataset.coin=i;
  el.style.setProperty('--coin',art[i]);
}
// Match nouns only. "Start" and "Record a telling" introduce no currency.
const names=[/\becho(?:es)?\b/i,/\bapplause\b/i,/\bstars?\b/i,/\bbookings?\b/i,/\bhelpers?\b/i,
  /\brecords?\b(?!\s+(?:a|an|your|the)\b)/i,/\blisteners?\b/i,/\bprops?\b/i,/\bLight\b/,/\bScreen\b/,/\bSeats\b/,
  /\btellings?\b/i,/\bwatchman\b/i,/\bgrade\b/i,/\bPractice\b/,/\bShow(?:$| · about| the )/,/\bsparks?\b/i];
export const coinFor=text=>names.flatMap((re,i)=>re.test(text)?[i]:[]);
export const pageIcons=Object.freeze({counter:'echoes',flow:'echoes',auto:'wicks',wick:'wicks',cloth:'cloth',seats:'seats',copy:'helpers',
  buyer:'stars',stars:'stars',trick:'stars',forecast:'applause',encore:'applause',tour:'bookings',tourChoice:'bookings',
  class:'helpers',school:'helpers',pupils:'helpers',reels:'tellings',retake:'practice',production:'show',windows:'show',compare:'tellings',open:'records',opening:'records'});
