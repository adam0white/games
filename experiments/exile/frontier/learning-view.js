import { button, icon, esc } from './icons.js';
import { level, xpAt, available, canStudy, skillSummary, GOODS, LIVED_TECH as TECH, inventions, pathTitle, talentIndex, RECIPES, formatGoods, funds } from './progress.js';
import { practiceLock, practiceNeeded, riverSafety } from './training.js';
import { practiceBook, practiceLink } from './practice-book.js';
import { pathTo, researchLock } from './learning.js';
import { makeHere } from './make-here.js';
import { guideOn } from './supply-route.js';
import { atSea } from './tidewater.js';

const signs={fieldcraft:'grain',craft:'hammer',road:'horse',guard:'shield',sea:'sail',care:'health',trade:'coin',
  kiln:'craft',weaving:'anchor',garden:'branch'};
const sign=(p,key)=>key==='guard'&&riverSafety(p)?'anchor':signs[key];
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
export function learnButton(id,learner,disabled,overseas=false){
  const item=learner?talentIndex(learner)[id]:TECH[id];
  const price=learner?' · 1 point':'<small>Spend '+esc(formatGoods(item.cost))+'</small>';
  const name=overseas?'Learn in the valley':'Learn '+esc(item.name);
  return button('act','<span>'+name+price+'</span>',{css:'mainBtn learnAction',disabled:disabled||overseas,
    value:JSON.stringify({kind:learner?'study':'research',id})});
}
export function recipeLinks(id){
  return Object.entries(RECIPES).filter(([,r])=>r.tech===id).map(([key,r])=>
    button('recipeLink','<span>View recipe · '+esc(r.slot?r.name:formatGoods(r.yield))+'</span>',{value:key})).join('');
}
export function learnedInvention(item){
  return '<p class="already">'+icon('check')+'Known throughout the valley</p>'+
    '<p class="learnCost">Learning cost · '+esc(formatGoods(item.cost))+'</p>';
}
// Walking and riding count for two successive talents. Each minute
// counts towards both. A single scale shows each threshold on the path.
function practicePath(p,steps,index){
  const scales=new Map();
  for(const id of steps){
    const r=practiceNeeded(p,id);
    if(!r)continue;
    const earlier=scales.get(r.disciplines)||[];
    earlier.push({...r,name:index[id].name});
    scales.set(r.disciplines,earlier);
  }
  return Array.from(scales.values(),path=>{
    const {name,label,goal,now}=path.at(-1);
    const first=path.slice(0,-1).map(q=>'<small>'+esc(q.name)+' at '+q.goal+' min</small>').join('');
    return '<span>'+esc(label)+'</span>'+
      '<progress aria-label="'+esc(name)+' · in-game minutes" value="'+now+'" max="'+goal+'"></progress>'+first;
  }).join('');
}
function details(app,selected,personal,plan,root,overview){
  const {p,pin}=app;
  const {steps,ready,next,index}=plan;
  const selectedNode=index[selected],done=!next,locked=steps.length>1;
  const path=personal?pathTitle(p,root):families[root],rank=personal?' · '+labels[selectedNode.tier-1]:'';
  const pointCount=steps.length===1?'1 point':steps.length+' points';
  const earned=available(p),current=level(p);
  const more=personal&&earned<steps.length?xpAt(current+steps.length-earned,p)-p.xp:0;
  const ids=steps.slice(0,-1);
  const precedes=ids.length?'<div class="precedes">First learn '+ids.map((id,i)=>
    button('inspect',esc(index[id].name),{value:id,css:'stepLink'})+(i===ids.length-1?'':' → ')).join('')+'</div>':'';
  // On a short screen the prerequisite links can fill the rest of the card.
  // Keep the time and the point cost together above those links.
  const practice=personal&&practicePath(p,steps,index);
  // A single step already gives its price on the button and the XP
  // shortfall above the tree. Keep the total for paths and practice.
  const points=locked||practice?esc(pointCount)+(more?' · '+more+' XP to finish':''):'';
  const requirements=practice?'<p class="planCost practiceCost">'+points+practice+'</p>':'';
  const price=points&&!practice?'<p class="planCost">'+points+'</p>':'';
  const cost=personal?price:done?'':stock(p,TECH[next].cost);
  const overseas=!personal&&atSea(p.x);
  const claim=done?'':learnButton(next,personal&&p,!ready,overseas);
  const follow=pin==='learn-'+selected;
  const track=personal||overseas?'':button('pin',follow?'Stop tracking':guideOn(app)?'Track supplies':'Track project',{icon:'compass',value:follow?'':'learn-'+selected});
  const recipes=personal?'':recipeLinks(selected);
  const known=personal?'<p class="already">'+icon('check')+'Learned</p>':learnedInvention(selectedNode);
  const lock=plan.lock?'<p class="planCost">'+esc(plan.lock)+'</p>':'';
  const progress=done?known:precedes+cost+lock+'<div class="planActions">'+claim+track+'</div>'+
    (personal||overseas?'':makeHere(app.w,p,TECH[next].cost));
  const effect='<p>'+esc(selectedNode.desc||selectedNode.text)+'</p>';
  const links=recipes?'<div class="planActions">'+recipes+'</div>':'';
  return '<section class="studyCard" id="studyCard" role="region" tabindex="0" data-pane="detail-'+esc(selected)+'" aria-label="Details · '+esc(selectedNode.name)+'" aria-live="polite"><div class="studySeal">'+icon(sign(p,root),36)+'</div>'+
    '<h3>'+esc(path+rank)+'</h3><h2>'+esc(selectedNode.name)+'</h2>'+
    requirements+(done&&links?progress+links+effect:effect+progress+overview+links)+'</section>';
}
export function tree(app){
  const {w,p,panel,pin}=app;
  const personal=panel.page==='skills',index=personal?talentIndex(p):inventions(w);
  const learned=personal?p.skills:w.tech;
  const overseas=!personal&&atSea(p.x);
  const ready=id=>personal?canStudy(p,id):!learned.includes(id)&&(!index[id].parent||learned.includes(index[id].parent))&&
    funds(p.bag,index[id].cost)&&!researchLock(w,p,id);
  const roots=Object.keys(index).filter(id=>!index[id].parent);
  const aim=!personal&&pin?.startsWith('learn-')?pin.slice(6):null;
  const journal=personal&&panel.detail==='practice'&&practiceBook(p,app.room);
  const selected=[panel.detail,aim].find(id=>id&&Object.hasOwn(index,id))||
    Object.keys(index).find(ready)||Object.keys(index).find(id=>!learned.includes(id))||roots[0];
  // Remember even an implicit choice until the player leaves this page.
  if(!journal)panel.detail=selected;
  const plan=pathTo(w,p,panel.page,selected);
  let root=selected;
  while(index[root].parent)root=index[root].parent;
  if(personal)root=index[root].path;
  const summary=personal?skillSummary(p):
    '<b>'+learned.length+' / '+Object.keys(index).length+'</b> · Shared inventions';
  const node=(id,depth)=>{
    const entry=index[id],done=learned.includes(id),active=!journal&&id===selected;
    const mode=done?'known':!overseas&&ready(id)?'ready':'later';
    const state=done?'Learned':overseas?'Return to the valley first.':mode==='ready'?'Ready to learn':entry.parent&&!learned.includes(entry.parent)?
      'Requires '+index[entry.parent].name:personal?practiceLock(p,id)||'Earn a point':researchLock(w,p,id)||'Gather materials';
    const cls='studyNode '+mode+' tier'+(depth+1)+(!journal&&plan.steps.includes(id)?' planned':'');
    const title=entry.name+' · '+state;
    const label='<span class="degree">'+(done?'<b aria-hidden="true">✓</b>':labels[depth])+'</span><span data-plain>'+esc(entry.name)+'</span>';
    const kids=Object.keys(index).filter(k=>index[k].parent===id);
    return '<div class="studyFork">'+button('inspect',label,{value:id,css:cls,active,title})+
      (kids.length?'<div class="studyKids">'+kids.map(k=>node(k,depth+1)).join('')+'</div>':'')+'</div>';
  };
  const paths=roots.map(id=>{
    const key=personal?index[id].path:id,label=personal?pathTitle(p,key):families[key];
    return '<div class="studyRow'+(key==='kiln'||key==='weaving'&&index.ledger?' four':'')+(!journal&&key===root?' current':'')+'" role="group" aria-label="'+esc(label)+'">'+
      '<div class="pathName">'+icon(sign(p,key),20)+'<small>'+esc(label)+'</small></div>'+node(id,0)+'</div>';
  }).join('');
  const overview=!personal&&plan.steps.length>1?'<section class="studyTotal"><h3>Whole path · '+plan.steps.length+
    ' inventions</h3>'+stock(p,plan.total,true)+'</section>':'';
  return '<div class="planning '+(personal?'personal':'shared')+'">'+
    '<div class="treeMap" role="region" aria-label="Paths" tabindex="0" data-pane="paths">'+switchView(app,summary)+(personal?practiceLink(p,!!journal):'')+paths+'</div>'+
    (journal?'<section class="studyCard" id="studyCard" role="region" tabindex="0" data-pane="detail-practice" aria-label="Your practice" aria-live="polite">'+journal+'</section>':
      details(app,selected,personal,plan,root,overview))+'</div>';
}
