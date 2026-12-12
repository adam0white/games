import {cut, oval, line, star} from './cast/paper.js';

const ink='#291527', cream='#fffbd1', berry='#932b39';
export function windSign(set,t) {
  const gust=set.gusts.findLast(g=>t>=Math.max(1,g.at-36) && t<g.fall);
  return gust ? Math.sign(gust.size)*Math.min(1.1,.68+Math.abs(gust.size)*.14) : 0;
}

// A single sign drives all the moving silhouettes, including the WebGL overlay.
export function breeze(c,p,w,h,r,reduced) {
  const d=Math.sign(p.lean);
  if (!d) return;
  const clock=reduced?0:p.time;
  c.save();
  c.lineCap='round';
  const s=Math.min(39,Math.max(21,r));
  c.translate(p.candleX,p.candleY-3);
  c.scale(d*s/25,s/25);
  // Ink border against the lamp pool. The white core stays visible in shadow.
  cut(c,'M0 2 C-20 -19 8 -24 32 -37 C20 -22 20 0 0 2Z','#ff9639',ink,3);
  cut(c,'M1 -1 Q-8 -15 17 -23 Q9 -3 1 -1Z',cream);
  for (const [colour,width] of [[ink,5],[cream,2.2]]) {
    c.beginPath();c.moveTo(29,-36);
    c.bezierCurveTo(41,-48+5*Math.sin(clock*6),49,-33,62,-42);
    c.lineTo(56,-43);c.moveTo(62,-42);c.lineTo(59,-36);
    c.strokeStyle=colour;c.lineWidth=width;c.stroke();
  }
  c.restore();
  c.save();
  for (const side of [-1,1]) {
    const x=w*(.5+.46*side);
    c.beginPath(); c.moveTo(x-side*6,0);
    for(let j=0;j<=20;j++) {
      const u=j/20;
      c.lineTo(x+d*u*(9+5*Math.sin(10*u-6*clock)),u*h*.69);
    }
    c.lineTo(x-25*side,h*.69);c.lineTo(x-25*side,0);
    c.fillStyle='#6c1e35';c.fill(); c.strokeStyle='#e9955a';c.lineWidth=2;c.stroke();
  }
  // A stitched hem with displaced pleats and a stream of tapered flecks.
  for(let i=0;i<20;i++){
    const x=w*i/19, y=h*.86;
    const shift=d*(8+5*Math.sin(i-d*clock*5));
    line(c,x,y,x+shift,y-15,'#783a38aa',3);
    line(c,x+1,y,x+shift+1,y-15,'#ffd187cf',1);
  }
  for(let i=0;i<14;i++) {
    const u=(.618*i+clock*(.31+i*.014))%1;
    const x=(d>0?u:1-u)*w, y=h*(.26+((i*13)%17)*.026);
    if(Math.hypot(x-p.mx,y-p.my)<r*2) continue;
    line(c,x-d*(9+i%4*5),y+1,x,y,'#5221368c',2.4);
    oval(c,x,y,2.7,1.7,cream);
  }
  c.restore();
}

export function expression(c,p,g,w,h,r,reduced) {
  const side=p.leftHand?-1:1;
  const d=r*Math.min(1.84,w/r*.077);
  const time=reduced?0:p.time;
  const proud=!!g.proud, smiling=proud || p.falling && (g.copy||g.current)?.caught || p.review;
  const focus=!!g.copy && g.phase==='copy';
  const anxious=g.phase==='handoff';
  const blink=!reduced && time%3.7>3.56;
  c.save();
  c.translate(side<0?r*.47:w-r*.47,h*.527+r*.038*Math.sin(time*1.8));
  c.scale(side*d/100,d/100);c.rotate(.025*Math.sin(time*2)+p.nod*.18);
  cut(c,'M-100 -8 Q-57 -67 12 -27 Q28 24 1 62 Q-8 110 -47 113 Q-84 114 -86 84 L-93 68 -114 56 -91 29Z','#ef9960',ink,4);
  cut(c,'M-96 4 Q-96 -80 39 -78 L20 54 Q-15 23 -21 -22 L-40 0 -41 -29 -62 -7 -60 -31Z',ink);
  cut(c,'M-84 -83L-106 -140L-56 -118L-11 -150L-20 -87L-54 -100Z',berry,'#ffb548',4);
  star(c,-55,-106,17,'#ffd977',time*.15);
  oval(c,-43,59,21,10,'#db5b44');
  for(const x of [-57,-48,-39]) oval(c,x,55+Math.sin(x)*3,2,2,cream);
  if(blink || smiling) cut(c,'M-93 32Q-74 10 -54 30',null,ink,7);
  else {
    oval(c,-73,29,20,focus?12:18,cream);
    const x=-81+Math.max(-5,Math.min(6,p.hand*side*2)), y=focus?25:35;
    oval(c,x,y,9,10,ink);oval(c,x-3,y-4,3.6,3.6,cream);
  }
  cut(c,focus?'M-94 14L-55 1':'M-92 9Q-77 -6 -56 4',null,ink,6);
  if(anxious) cut(c,'M-93 74Q-75 82 -54 68Q-71 103 -93 74Z',berry,ink,4);
  else if(focus || proud) cut(c,'M-91 78Q-79 84 -63 72',null,ink,5);
  else cut(c,smiling?'M-92 74Q-69 84 -48 67Q-66 113 -92 74Z':'M-91 77Q-75 82 -58 72Q-72 100 -91 77Z',berry,ink,4);
  c.restore();
}
