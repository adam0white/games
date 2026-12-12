import {readPage} from './attention.mjs';
import {watch,watchPress} from './harness.mjs';
import {newcomer,ordinary} from './newcomer.mjs';
export const normal=t=>String(t??'').replace(/[0-9]+(?:[,.][0-9]+)*/g,'#').replace(/\s+/g,' ').trim();
export async function collect(test) {
  let frames=0;
  function inspect(get,labels) {
    const room=get('house').dataset.room;
    const stage=get('stage').dataset;
    const place=get('sheet').open?'settings':!get('paper').hidden?'lesson':!get('house').hidden?(room||'theatre'):!get('card').hidden?'result':stage.scene;
    const visit=(id,label,button,el)=>{
      const name=normal(label);
      if(name)test({key:id+'|'+name,label:name,button,id,el,get,place,frames});
    };
    readPage(get,labels,(el,tag,id)=>{
      const button=tag==='button',k=id||el.dataset.stage||(get('wallet').children.includes(el)?'currency'+el.dataset.coin:el.dataset.ticket?'ticket'+el.dataset.ticket:tag)||'mark';
      const text=el.textContent||el.dataset.caption||'';
      visit(k,text,button,el);
      for(const line of [el.getAttribute?.('aria-label'),el.title]) if(line && line!==text)visit(k+'@',line,false,el);
      if(button && !text){
        const slot={troupe:'companyName',spools:'rollName',brass:'starName',banner:'bannerText',wicks:'prop0',cloth:'prop1',seats:'prop2',counter:'meter',unfold:'turn'}[id];
        const visible=el.children.map?.(a=>a.textContent).join(' ').trim()||get(slot)?.textContent||
          (id==='settings'?el.getAttribute('aria-label'):'');
        if(!visible && !el.dataset.caption)throw Error('Missing visible label on '+k);
        visit(k,visible||el.dataset.caption,true,el);
      }
    });
    for(const t of labels)visit('drawing',t,false);
  }
  watch((g,l)=>{frames++;inspect(g,l);});watchPress(inspect);
  try {await newcomer(false,12,{...ordinary,w:414,h:725},false,22);}finally{watch(null);watchPress(null);}
  return frames;
}
