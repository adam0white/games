import { colors } from './village.js';

// The badge, the coat and the door share a colour. Keep the silhouette
// and accessory fixed when the eyebrows, eyes and mouth change.
const ink='#262039', oak='#813f34', cream='#fff5db', gold='#ffc044';
const heads={
  round:'M17 48C17 8 79 8 79 48C79 88 17 88 17 48',
  square:'M18 49Q15 16 48 16T78 49L76 65Q74 78 48 78T20 65Z',
  heart:'M17 46C17 7 79 7 79 46Q79 69 48 79Q17 69 17 46',
};
const faces=[
  { // Ada · flour cloth
    skin:'#f3b57f', head:'round', hair:oak,
    back:'M13 50Q8 22 35 15C35 -4 72 -5 68 19Q86 26 82 51Z',
    fringe:'M16 49Q7 13 46 13T80 48Q69 39 64 23Q51 32 26 28L20 49Z',
    accessory:color=>[path(cream,'M12 39Q34 1 81 31Q41 14 12 46ZM24 23Q4 10 10 31L23 29Q19 12 31 7Q37 19 24 23'),
      dot(color,23,25,5)],
  },
  { // Can · slouch cap
    skin:'#b97149', head:'square', hair:ink,
    fringe:'M15 52Q4 17 45 15Q84 7 80 49L72 42L70 24Q63 33 54 26Q42 31 35 27Q24 33 22 29L21 53Z',
    accessory:color=>[path(color,'M13 30C-1 16 50 -9 74 10L82 23Z',ink,3),
      path(ink,'M12 29Q69 8 92 18Q89 27 64 27Z'),path('none','M37 11Q58 6 64 17',cream,3)],
  },
  { // Ece · round frames
    skin:'#e39968', head:'heart', hair:ink,
    back:'M6 68Q10 64 12 37C13 -3 82 -3 84 37L89 72Q48 89 6 68',
    fringe:'M14 56Q10 14 47 14Q86 14 82 53L74 55L70 27L52 29L48 22L46 29H25L21 57Z',
    accessory:()=>[path('none','M21 47H24M45 48Q48 46 51 48M72 47H75',ink,4),
      dot('none',35,50,10,ink,3),dot('none',61,50,10,ink,3)],
  },
  { // Ali · ribbed watch cap
    skin:'#9f5e48', head:'square', hair:ink,
    fringe:'M14 31H22L23 52Q26 62 31 62Q32 78 48 78Q64 78 65 62Q70 62 73 52L74 31H82Q81 87 48 86Q15 87 14 31',
    accessory:color=>[path(color,'M15 29Q16 4 49 4T81 32Z',ink,3),
      path('none','M38 8L34 23M49 8V23M60 9L64 24',ink,3),
      path(color,'M14 31Q9 29 13 19Q48 13 83 20Q87 28 82 32Q49 25 14 31Z',ink,3)],
  },
  { // Nur · sunflower
    skin:'#f5bc85', head:'round', hair:oak,
    back:'M22 77Q-1 75 10 51Q0 36 18 28Q15 7 38 11Q49 -3 61 11Q84 7 80 27Q97 41 83 53Q97 75 72 78Z',
    fringe:'M15 50Q8 5 57 13Q79 14 83 44Q59 35 51 20Q36 33 20 33L19 50Z',
    accessory:()=>[path(gold,'M71 15C78 -2 84 9 80 18C98 14 93 27 83 27C95 38 81 43 76 32C67 48 60 36 67 28C50 28 55 15 67 20C58 10 65 5 71 15'),
      dot(oak,74,23,5)],
  },
  { // Cem · knotted neckerchief
    skin:'#d79367', head:'heart', hair:cream,
    fringe:'M16 51Q6 36 17 29Q7 8 34 10Q56 14 68 3Q73 13 69 19Q90 21 79 50L72 46L67 28Q48 36 24 28L22 49Z '+
      'M48 58Q35 56 28 64Q41 66 48 60Q57 66 68 64Q61 56 48 58',
    accessory:color=>[path(color,'M20 71Q46 87 75 71L66 83L52 91L30 82Z M62 80L79 72L80 83L70 82L74 92L62 89Z',ink,2)],
  },
];

// Left brow and eye, mirrored about the nose.
const expressions={
  calm:    ['M28 37Q34 33 41 36',null,'M39 66Q48 71 57 66'],
  strained:['M28 35L41 39','M29 50L41 51','M40 69L55 66'],
  relieved:['M28 38Q35 32 41 37','M29 51Q35 42 41 51','M37 65Q48 77 59 65'],
  hurt:    ['M28 39Q36 38 42 32',null,'M39 70Q48 61 57 70'],
};

function shape(tag,attrs) {
  const el=document.createElementNS?.('http://www.w3.org/2000/svg',tag) ?? document.createElement(tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,String(value));
  return el;
}
const path=(fill,d,stroke='none',width=0)=>shape('path',{fill,d,stroke,'stroke-width':width});
const dot=(fill,cx,cy,r,stroke='none',width=0)=>shape('circle',{fill,cx,cy,r,stroke,'stroke-width':width});

export function face(i,mood='calm',size=32) {
  const {skin,head,hair,back,fringe,accessory}=faces[i];
  const color=colors[i];
  const [brow,eyes,mouth]=expressions[mood];
  const svg=shape('svg',{class:'portrait',viewBox:'0 0 96 96',width:size,height:size,
    'data-mood':mood,'aria-hidden':true,focusable:false,'stroke-linecap':'round','stroke-linejoin':'round'});
  svg.append(dot(color,48,48,46,ink,4));
  if (back) svg.append(path(hair,back));
  svg.append(path(ink,'M13 78Q48 53 83 78Q50 111 13 78'));
  svg.append(dot(skin,18,51,8),dot(skin,78,51,8),path(skin,heads[head]),path(hair,fringe));
  for (const mirror of [false,true]) {
    const side=shape('g',mirror?{transform:'translate(96 0) scale(-1 1)'}:{});
    side.append(shape('ellipse',{cx:27,cy:58,rx:6,ry:3,fill:'#ff7361',opacity:.6}),path('none',brow,ink,4));
    if (eyes) side.append(path('none',eyes,ink,4));
    else side.append(dot(ink,35,50,5),dot(cream,34,48,1.6));
    svg.append(side);
  }
  svg.append(path('none','M46 55Q48 58 51 55',oak,3),path('none',mouth,ink,4),...accessory(color));
  return svg;
}
