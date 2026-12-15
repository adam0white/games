import {readPage} from './attention.mjs';
import {tree,watch,watchPress} from './harness.mjs';
import {newcomer,ordinary} from './newcomer.mjs';
export const normal=t=>String(t??'').replace(/[0-9]+(?:[,.][0-9]+)*/g,'#').replace(/\s+/g,' ').trim();
// Compare one visible card at a time, before the template audit removes prices.
export function checkCard(get) {
  const seen=new Map();
  for(const {control,name,label} of tree(get,'card')){
    if(!control)continue;
    const text=label.replace(/\s+/g,' ').trim();
    if(seen.has(text))throw Error('Duplicate button label "'+text+'" on '+seen.get(text)+' and '+name);
    seen.set(text,name);
  }
}
const statusIds=new Set(['line','learnFirst','actionCue','beatStory','advice','scoreRule','earnings','payout','showSplit','echoLesson','learned','lessonGain','starterProp','notice','drawerNotice','alert','sale','banner','flourish','sceneLine','discovery','earlyReturn','change','high','leftCount','earned','paceHint','helperPay','moveCue']);
export async function collect(test) {
  let frames=0;
  function inspect(get,labels) {
    if(!get('card').hidden)checkCard(get);
    const room=get('house').dataset.room;
    const stage=get('stage').dataset;
    const place=get('sheet').open?'settings':!get('paper').hidden?'lesson':!get('house').hidden?(room||'theatre'):!get('card').hidden?'result':stage.scene;
    const visit=(id,label,button,el)=>{
      const name=normal(label);
      if(name)test({key:id+'|'+name,label:name,button,id,el,get,place,frames});
    };
    const lines=new Map();
    readPage(get,labels,(el,tag,id)=>{
      const button=tag==='button',k=id||(el.dataset.stop?'mark'+el.dataset.stop:'')||el.dataset.stage||(get('wallet').children.includes(el)?'currency'+el.dataset.coin:el.dataset.ticket?'ticket'+el.dataset.ticket:tag)||'mark';
      const text=el.textContent||el.dataset.caption||'';
      // Inspect both visible status lines and the secondary text on controls.
      // caption announces the aria-hidden actionCue and is not printed.
      for(const line of [statusIds.has(id)?text:'',button?el.dataset.detail:'']){
        if(!line)continue;
        const old=lines.get(line);
        if(old && old!==el)throw Error('Duplicate status '+line+' on '+old.id+' and '+id);
        lines.set(line,el);
      }
      visit(k,text,button,el);
      for(const line of [el.getAttribute?.('aria-label'),el.title]) if(line && line!==text)visit(k+'@',line,false,el);
      if(button && !text){
        const slot={auto:'autoLabel',settings:'settingsWord',wicks:'prop0',cloth:'prop1',seats:'prop2',counter:'meter',unfold:'turn'}[id];
        const visible=get(slot)?.textContent||el.children.flatMap(a=>[a.textContent,...a.children.map(c=>c.textContent)]).join(' ').trim()||
          (id==='settings'||id==='pauseTake'||el.dataset.stop?el.getAttribute('aria-label'):'');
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
