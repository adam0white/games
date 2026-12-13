import {words as W} from './text.js';

// The horizontal scale is elapsed input samples. The Moon uses signed
// distance from the moving ring, including wind. Other jobs use hand travel.
export function graph(canvas,take,set,samples=[]){
  const c=canvas.getContext('2d'), w=640,h=214;
  canvas.width=w;canvas.height=h;
  const path=take?take.path.map(p=>p[3]):samples;
  const last=Math.max(1,path.length-1), end=Math.max(last,take?set.third:0);
  const x=i=>16+(w-32)*i/end;
  const y=v=>take?94-22*Math.max(-3.6,Math.min(3.6,v)):160-133*Math.max(0,Math.min(1,v/1000));
  const line=(a,b,d,e,color,width=2)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();
  };
  c.fillStyle='#351a29';c.fillRect(0,0,w,h);
  for(let i=1;i<8;i++)line(16+i*76,12,16+i*76,168,'#fff1bc18');
  if(take){
    c.fillStyle='#35716788';c.fillRect(0,72,w,44);
    for(const [i,k] of set.knocks.entries()){
      line(x(k),14,x(k),167,i===2?'#ffd478':'#e8bb8270',i===2?4:2);
    }
  }
  line(0,94,w,94,'#fff4c468');
  c.beginPath();
  for(let i=0;i<path.length;i++)c[i?'lineTo':'moveTo'](x(i),y(path[i]));
  c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#ffe39b';c.stroke();
  if(path.length){
    c.fillStyle='#ff865e';c.beginPath();c.arc(x(last),y(path.at(-1)),9,0,Math.PI*2);c.fill();
  }
  c.font='bold 27px system-ui';c.fillStyle='#fff2ce';c.textAlign='left';
  c.fillText(take?W.ringTrace:W.handTrace,16,201,w*.54);
  const when=take && (!take.score ? take.verdict==='early'?W.earlyHint:W.coachWords.noRings:
    W.timing(Math.round(Math.abs(take.lift)/6)/10,take.lift>0));
  if(take){
    c.textAlign='right';
    c.fillText(when,w-16,201,w*.40);
  }
  canvas.setAttribute('aria-label',take?W.ringTrace+' · '+when:W.handTrace);
}
