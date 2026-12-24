// Where everything stands on the fire screen. Pure sums, no three.js, so the
// canvas and the buttons over it share one set of places.
// The houses keep their order, three across and two down, because the wind
// carries fire between them that way. The square with the well lies between.
const UP=.66391, DEEP=.74785;   // the camera's tilt, see stage() in village.js
export const HUD=72;            // px the turn, the night's track and Pause take from the top
// Where the goat lies, from the middle of its house. Clear of the edge in the third column.
export const goatAt=i=>[i%3===2?1.1:1.32,.6];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

export function plan(w,h) {
  const k=Math.min(w/10.75,(h-HUD)/12.9), room=(h-HUD)/k, tall=clamp((room-12.9)/5,0,1);
  const rise=1+.32*tall, column=Math.min(Math.max(3.62,Math.min(5,120/k)),(w/k-.4)/3);
  // Down the screen from under the turn, in world units.
  const near=.55+1.72*rise, feet=1.95+.25*tall;
  const under=near+feet+.62;
  const far=room-feet-1.35-.35*tall, well=(under+far-1.72*rise)/2+1.02;
  const depth=u=>(u-well)/DEEP;
  const shift=HUD+well*k-h/2-.23*UP*k;
  const row=i=>i<3?near:far;
  const house=i=>[(i%3-1)*column,depth(row(i))];
  const home=i=>[(i%3-1)*column+-.92,depth(row(i)+feet)];
  // The two or three places in the line, from the well to the roof.
  function slots(post,n) {
    const side=post%3-1, z=.12;
    if (n===3) return [[-3.3,z],[-1.65,z],[1.65,z]];
    return side?[[side*1.75,z],[side*3.45,z]]:[[-1.75,z],[1.75,z]];
  }
  // Where someone in the order goes. Their own answer decides it.
  function stand(i,k,act,post,n) {
    if (k<0 || ['home','watchRoof','shed'].includes(act) || act==='screen' && i===post) return home(i);
    // Beside the goat, which lies right of the door.
    if (act==='rescue') { const [x,z]=home(i); return [x+1.15,z]; }
    if (act==='screen') { const [x,z]=home(post); return [x+1.85,z]; }
    if (act==='pump' || act==='dry') {
      const side=post%3-1;
      return side?[-side*(1.6+1.6*k),.12]:slots(post,2)[k];
    }
    return slots(post,n)[k];
  }
  return {
    w,h,k,rise,column,house,home,slots,stand,
    key:w+','+h,
    // The boat lies at the left end, clear of what stands by the first door.
    dock:-Math.min((w/2-38)/k,column+2.1), river:depth(room-.5), top:depth(-2.5), box:{x:w/2/k,up:(h/2+shift)/k,down:(h/2-shift)/k},
    // From the world to a pixel on the board.
    at:([x,z],y=0)=>[w/2+x*k,h/2+shift+(z*DEEP-(y-.23)*UP)*k],
    person:clamp(k*2,60,88),
  };
}
