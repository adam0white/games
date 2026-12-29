import { button, icon, esc } from './icons.js';
import { level, xpAt, available, skillSummary, GOODS, TECH, PATHS, SKILLS, RECIPES, formatGoods, funds } from './progress.js';
import { pathTo } from './learning.js';
import { makeHere } from './make-here.js';
import { atSea } from './tidewater.js';

const signs={fieldcraft:'grain',craft:'hammer',road:'horse',guard:'shield',sea:'sail',care:'health',trade:'coin',
  kiln:'craft',weaving:'anchor',garden:'branch'};
const talents=Object.fromEntries(SKILLS.map(s=>[s.id,s]));
const families={kiln:'Metalwork',weaving:'Rigging',garden:'Farming'};
const labels=['I','II','III','IV'];

export function switchView(app,summary){
  const mode=app.settings.get('learning');
  return '<div class="planHead"><span>'+summary+'</span><div class="switchPlan" role="group" aria-label="Learning view">'+
    ['tree','list'].map((view,i)=>button('setting',i?'List':'Tree',{value:'learning|'+view,active:mode===view})).join('')+'</div></div>';
}
function stock(p,cost,summary=false){
  const open=summary?'<div class="supplyPlan">':'<div class="supplyPlan onHand">Have ';
  return open+Object.entries(cost).map(([key,n])=>{
    const got=p.bag[key]||0;
    const label=summary?esc(GOODS[key].name)+' <b>'+got+' / '+n+'</b>':'<b>'+got+'</b> '+esc(GOODS[key].name.toLowerCase());
    return '<span class="'+(got>=n?'stocked':'lacking')+'">'+label+'</span>';
  }).join('')+'</div>';
}
// Prices apply to the one command on the button, even on a longer path.
export function learnButton(id,personal,disabled,overseas=false){
  const item=personal?talents[id]:TECH[id];
  const price=personal?' · 1 point':'<small>Spend '+esc(formatGoods(item.cost))+'</small>';
  const name=overseas?'Learn in the valley':'Learn '+esc(item.name);
  return button('act','<span>'+name+price+'</span>',{css:'mainBtn learnAction',disabled:disabled||overseas,
    value:JSON.stringify({kind:personal?'study':'research',id})});
}
export function recipeLinks(id){
  return Object.entries(RECIPES).filter(([,r])=>r.tech===id).map(([key,r])=>
    button('recipeLink','<span>View recipe · '+esc(r.slot?r.name:formatGoods(r.yield))+'</span>',{value:key})).join('');
}
export function learnedInvention(item){
  return '<p class="already">'+icon('check')+'Known throughout the valley</p>'+
    '<p class="learnCost">Learning cost · '+esc(formatGoods(item.cost))+'</p>';
}
function details(app,selected,personal,plan,root,overview){
  const {p,pin}=app;
  const {steps,ready,next,index}=plan;
  const selectedNode=index[selected],done=!next,locked=steps.length>1;
  const path=personal?PATHS[root][0]:families[root],rank=personal?' · '+labels[selectedNode.tier-1]:'';
  const pointCount=steps.length===1?'1 point':steps.length+' points';
  const earned=available(p),current=level(p);
  const more=personal&&earned<steps.length?xpAt(current+steps.length-earned)-p.xp:0;
  const ids=steps.slice(0,-1);
  const precedes=ids.length?'<div class="precedes">First learn '+ids.map((id,i)=>
    button('inspect',esc(index[id].name),{value:id,css:'stepLink'})+(i===ids.length-1?'':' → ')).join('')+'</div>':'';
  const points=locked||more?'<p class="planCost">'+esc(pointCount)+(more?' · '+more+' XP to finish':'')+'</p>':'';
  const cost=personal?points:done?'':stock(p,TECH[next].cost);
  const overseas=!personal&&atSea(p.x);
  const claim=done?'':learnButton(next,personal,!ready,overseas);
  const follow=pin==='learn-'+selected;
  const track=personal||overseas?'':button('pin',follow?'Stop tracking':'Track supplies',{icon:'compass',value:follow?'':'learn-'+selected});
  const recipes=personal?'':recipeLinks(selected);
  const known=personal?'<p class="already">'+icon('check')+'Learned</p>':learnedInvention(selectedNode);
  const progress=done?known:precedes+cost+'<div class="planActions">'+claim+track+'</div>'+
    (personal||overseas?'':makeHere(app.w,p,TECH[next].cost));
  const effect='<p>'+esc(selectedNode.desc||selectedNode.text)+'</p>';
  const links=recipes?'<div class="planActions">'+recipes+'</div>':'';
  return '<section class="studyCard" id="studyCard" role="region" tabindex="0" data-pane="detail-'+esc(selected)+'" aria-label="Details" aria-live="polite"><div class="studySeal">'+icon(signs[root],36)+'</div>'+
    '<h3>'+esc(path+rank)+'</h3><h2>'+esc(selectedNode.name)+'</h2>'+
    (done&&links?progress+links+effect:effect+progress+overview+links)+'</section>';
}
export function tree(app){
  const {w,p,panel,pin}=app;
  const personal=panel.page==='skills',index=personal?talents:TECH;
  const learned=personal?p.skills:w.tech;
  const canStudy=id=>!learned.includes(id)&&(!index[id].parent||learned.includes(index[id].parent))&&
    (personal?available(p)>0:funds(p.bag,index[id].cost));
  const roots=Object.keys(index).filter(id=>!index[id].parent);
  const aim=!personal&&pin?.startsWith('learn-')?pin.slice(6):null;
  const selected=[panel.detail,aim].find(id=>id&&Object.hasOwn(index,id))||
    Object.keys(index).find(canStudy)||Object.keys(index).find(id=>!learned.includes(id))||roots[0];
  // Remember even an implicit choice until the player leaves this page.
  panel.detail=selected;
  const plan=pathTo(w,p,panel.page,selected);
  let root=selected;
  while(index[root].parent)root=index[root].parent;
  if(personal)root=index[root].path;
  const summary=personal?skillSummary(p):
    '<b>'+learned.length+' / '+Object.keys(index).length+'</b> · Shared inventions';
  const node=(id,depth)=>{
    const entry=index[id],done=learned.includes(id),active=id===selected;
    const mode=done?'known':canStudy(id)?'ready':'later';
    const state=done?'Learned':mode==='ready'?'Ready to learn':entry.parent&&!learned.includes(entry.parent)?
      'Requires '+index[entry.parent].name:personal?'Earn a point':'Gather materials';
    const cls='studyNode '+mode+(plan.steps.includes(id)?' planned':'');
    const title=entry.name+' · '+state;
    const label='<span class="degree">'+(done?'<b aria-hidden="true">✓</b>':labels[depth])+'</span><span data-plain>'+esc(entry.name).replace(/^(Counter|Water|Steel|Stone|Bell|Bloom|Char|Rope|Infir|Kitch)/,'$1&shy;').replace(/(found|mak)ing$/,'$1&shy;ing')+'</span>';
    const kids=Object.keys(index).filter(k=>index[k].parent===id);
    return '<div class="studyFork">'+button('inspect',label,{value:id,css:cls,active,title})+
      (kids.length?'<div class="studyKids">'+kids.map(k=>node(k,depth+1)).join('')+'</div>':'')+'</div>';
  };
  const paths=roots.map(id=>{
    const key=personal?index[id].path:id,label=personal?PATHS[key][0]:families[key];
    return '<div class="studyRow'+(key==='kiln'?' four':'')+(key===root?' current':'')+'" role="group" aria-label="'+esc(label)+'">'+
      '<div class="pathName">'+icon(signs[key],20)+'<small>'+esc(label)+'</small></div>'+node(id,0)+'</div>';
  }).join('');
  const overview=!personal&&plan.steps.length>1?'<section class="studyTotal"><h3>Whole path · '+plan.steps.length+
    ' inventions</h3>'+stock(p,plan.total,true)+'</section>':'';
  return '<div class="planning '+(personal?'personal':'shared')+'">'+
    '<div class="treeMap" role="region" aria-label="Paths" tabindex="0" data-pane="paths">'+switchView(app,summary)+paths+'</div>'+
    details(app,selected,personal,plan,root,overview)+'</div>';
}
