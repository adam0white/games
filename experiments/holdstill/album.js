import { shareImage } from '../kit/share.js';
import { caption } from './lines.js';
import { relative, venues } from './sim.js';

export const filters = {
  honey: 'none', cool:'hue-rotate(18deg) saturate(.85)', silver:'grayscale(1) contrast(1.13)', rose:'sepia(.33) hue-rotate(-27deg)',
};
export const names = plan => [plan.id,plan.withId].map(id=>relative(id).name).join(' & ');

function paper(w,h) {
  const page=document.createElement('canvas');
  page.width=w;
  page.height=h;
  return page;
}

// Copy immediately after drawing. WebGL may discard its buffer on return
// to the event loop. No photos, blobs or data URLs enter the save or lab.
export function print(source, render, shot, width=900) {
  const {plan,choice:{ms,lens,film}}=shot;
  const page=paper(width,width*.8), ctx=page.getContext('2d');
  render(plan,ms,lens);
  ctx.filter=filters[film];
  ctx.drawImage(source,0,0,page.width,page.height);
  return page;
}
export function share(run, shots, draw, t, lang) {
  const h=944, page=paper(1000, 120+h*shots.length), ctx=page.getContext('2d');
  ctx.fillStyle='#faf0db';
  ctx.fillRect(0,0,page.width,page.height);
  ctx.fillStyle='#163e39';
  ctx.font='bold italic 52px Georgia';
  ctx.fillText(t('title'),50,78);
  ctx.textAlign='right';
  ctx.font='29px Georgia';
  ctx.fillText(t(venues[run.venue])+'   '+run.day,950,78);
  shots.forEach((shot,i)=>{
    const y=117+h*i;
    ctx.fillStyle='#fffdf5';
    ctx.fillRect(28,y-20,944,h-26);
    ctx.drawImage(draw(shot),50,y);
    ctx.fillStyle='#ad3524';
    ctx.font='bold 26px monospace';
    ctx.textAlign='center';
    ctx.fillText(names(shot.plan),500,y+770);
    ctx.fillStyle='#163e39';
    ctx.font='italic 38px Georgia';
    const words=caption(shot,lang()).split(' ');
    let line='', baseline=y+824;
    for(const word of words){
      if(ctx.measureText(line+word).width>865){ctx.fillText(line.trim(),500,baseline);line='';baseline+=44;}
      line+=word+' ';
    }
    ctx.fillText(line.trim(),500,baseline);
  });
  return shareImage(page,{name:'holdstill-'+venues[run.venue]+'.png'});
}
