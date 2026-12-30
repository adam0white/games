// The warning follows the accepted traveller snapshot, including while a
// panel is open. Its thresholds never change the simulation or the clock.
import { busy, crossing } from './mechanics.js';
import { foodSearch, quickUse, warmMeal } from './life.js';
import { provision } from './provisions.js';
import { canSpare } from './economy.js';
import { GOODS } from './progress.js';
import { icon, esc } from './icons.js';
import { illustrate, itemIcon } from './goods-art.js';

const thresholds={health:[40,20],hunger:[34,15],warmth:[34,12]};
const level=(value,[low,critical],last=0)=>value<critical+(last===2?5:0)?2:
  value<low+(last?5:0)?1:0;
export function survivalState(p,previous={}){
  if(!p||p.health<=0||p.recovering)return {};
  const result={};
  for(const [key,limits] of Object.entries(thresholds))
    result[key]=level(p[key],limits,previous[key]);
  if(p.swimming&&!p.sailing&&p.stamina<=(previous.current?5:1))result.current=2;
  return result;
}

export function survivalMessage(w,p,levels){
  const {health,hunger,warmth,current}=levels;
  if(!health&&!hunger&&!warmth&&!current)return null;
  const labels=[];
  if(current)labels.push('Exhausted in water');
  if(hunger)labels.push(hunger===2?'Starving':'Hungry');
  if(warmth)labels.push(warmth===2?'Freezing':'Cold');
  if(health)labels.push(health===2?'Critical health':'Low health');
  const draining=w.difficulty!=='hearth'&&w.tick>=p.protectedUntil&&
    (p.hunger===0||p.warmth===0||p.swimming&&!p.sailing&&p.stamina<=1);
  const severity=draining||[health,hunger,warmth,current].includes(2)?'critical':'warning';
  const base={title:labels.join(' · '),severity,icon:current?'stamina':hunger?'grain':warmth?'fire':'health',
    danger:draining?'Losing health':null};
  const advise=(advice,quote=null)=>({...base,advice,action:quote?.action,
    button:quote?.action?(quote.action.key==='salve'||quote.action.key==='herb'?'Use ':'Eat ')+GOODS[quote.action.key].name.toLowerCase():null});
  if(p.cart)return advise('Get off the cart first');
  if(crossing(p))return advise('Wait until you land');
  if(current)return advise('Get ashore now');
  const food=()=>quickUse(w,p,'food');
  const medicine=()=>quickUse(w,p,'salve');
  // Stop ongoing damage before treating the wound. A shortcut may never
  // spend a delivery's reserved stock, and only stew can provide warmth.
  const treatFirst=health===2&&p.hunger>0&&p.warmth>0&&medicine().action;
  if(treatFirst)return advise('Treat yourself',{action:treatFirst});
  const wantsFood=hunger&&(p.hunger===0||!warmth||p.warmth>0);
  if(warmth&&!wantsFood){
    const q=food();
    if(q.action?.key==='meal')return advise('Warm up',q);
    if(p.swimming)return advise('Get ashore');
    if(busy(w,p)&&p.bag.meal&&canSpare(p,'meal',1))return advise('Finish action, then eat stew');
    const stew=!p.aboard&&!busy(w,p)&&warmMeal(w,p);
    if(stew?.cost)return {...base,advice:'Cook '+stew.amount+' fish stews',recipe:'meal'};
    return advise(p.aboard?'Land and find a fire':'Find a fire or eat fish stew');
  }
  if(wantsFood){
    const q=food();
    if(q.action)return advise('Eat now',q);
    if(busy(w,p)&&['meal','bread','grain'].some(k=>p.bag[k]&&canSpare(p,k,1)))return advise('Finish action, then eat');
    if(['meal','bread','grain'].some(k=>p.bag[k]))return advise('Reserved food in Pack');
    return advise(foodSearch(p));
  }
  if(health){
    const q=medicine();
    if(q.action)return advise('Treat yourself',q);
    if(busy(w,p)&&['salve','herb'].some(k=>p.bag[k]&&canSpare(p,k,1)))return advise('Finish action, then heal');
    return advise(p.bag.salve||p.bag.herb?'Check medicine in Pack':'Rest by a fire');
  }
}

// Keep one node per active surface. Folio redraws can remove it; putting
// it back does not re-create the warning or restart the edge animation.
export function survivalWarning(app,onUse){
  const edge=document.createElement('div');
  edge.id='survivalEdge';edge.hidden=true;edge.setAttribute('aria-hidden','true');
  document.body.append(edge);
  const strip=document.createElement('section');
  strip.id='survivalWarning';strip.hidden=true;
  strip.innerHTML='<span class="survivalIcon" aria-hidden="true"></span><div class="survivalWords" role="status" aria-atomic="true"><strong></strong><span></span></div><button type="button" class="survivalUse"></button>';
  const [mark,words,use]=strip.children,[title,detail]=words.children;
  // Keep navigation and spending on different nodes. If a party update
  // replaces the recipe under a finger, its release cannot eat a serving.
  const recipe=document.createElement('button');
  recipe.type='button';recipe.className='survivalUse';
  recipe.dataset.do='recipeLink';recipe.dataset.value='meal';
  recipe.setAttribute('aria-label','See fish stew recipe');
  recipe.innerHTML=itemIcon('meal')+'<span>Recipe</span>';
  let activeButton=use;
  const panel=document.getElementById('panel'),actions=document.getElementById('actions');
  let previous={},priorState=null,lastPulse=-Infinity,buttonKey=null,focused=false,focusPanel=null;
  use.addEventListener('click',()=>{
    if(use.getAttribute('aria-disabled')==='true'||!buttonKey)return;
    // A live purchase, protection change or another serving may have
    // changed the quote. Confirm the same named item against this snapshot.
    const current=survivalMessage(app.w,app.p,survivalState(app.p,previous));
    if(current?.action?.key===buttonKey){
      focused=document.activeElement===use;focusPanel=app.panel;
      onUse(current.action);
    }
  });
  function returnFocus(){
    (app.panel?panel.querySelector('[data-do=close]'):document.getElementById('scene'))?.focus({preventScroll:true});
  }
  function clear(){
    if(document.activeElement===activeButton||focused&&focusPanel===app.panel&&document.activeElement===document.body)
      returnFocus();
    focused=false;focusPanel=null;
    previous={};priorState=null;buttonKey=null;
    app.survival=false;
    if(edge.hidden&&!strip.isConnected)return;
    strip.hidden=edge.hidden=true;strip.remove();
    edge.classList.remove('pulse');
    document.body.classList.remove('survivalPulse');
    delete document.body.dataset.survival;
  }
  function update(active,blocked){
    if(!active||!app.p)return clear();
    const {w,p}=app;
    const next=survivalState(p,previous);
    const message=survivalMessage(w,p,next);
    app.survival=!!message;
    if(!message)return clear();
    const entered=Object.keys(next).some(k=>next[k]>(previous[k]||0));
    const now=performance.now();
    previous=next;
    const severity=message.severity;
    // Pulses are slow, finite and rate limited even if several needs
    // cross thresholds in quick succession. The static rim stays visible.
    if((entered||severity==='critical'&&priorState!=='critical')&&now-lastPulse>=5400){
      lastPulse=now;edge.classList.remove('pulse');
      void edge.offsetWidth;edge.classList.add('pulse');
    }
    priorState=severity;
    edge.hidden=false;
    if(document.body.dataset.survival!==severity)document.body.dataset.survival=severity;
    document.body.classList.toggle('survivalPulse',now-lastPulse<5400);
    const dialog=panel.querySelector('dialog[open]')||
      (app.panel?.page==='options'&&document.querySelector('dialog.pictureTry[open]'));
    // A native picker owns the input. Show its warning in the top layer,
    // but keep its existing selection and click/keyboard semantics.
    const modal=dialog&&app.panel;
    const body=modal?dialog:app.panel&&!panel.hidden?panel.querySelector('.folioBody')||panel:actions;
    const wasFocused=document.activeElement===activeButton||
      focused&&focusPanel===app.panel&&!strip.isConnected&&document.activeElement===document.body;
    if(strip.parentElement!==body)body.prepend(strip);
    strip.hidden=false;
    if(mark.dataset.icon!==message.icon){
      mark.dataset.icon=message.icon;mark.innerHTML=icon(message.icon,20);
    }
    if(title.textContent!==message.title)title.textContent=message.title;
    let advice=message.advice;
    const atRecipe=message.recipe&&app.panel?.page==='craft'&&app.panel.item===message.recipe;
    const showRecipe=message.recipe&&!modal&&!atRecipe&&!app.panel?.walking&&app.panel?.page!=='talk';
    const nextButton=showRecipe?recipe:use;
    if(nextButton!==activeButton){activeButton.replaceWith(nextButton);activeButton=nextButton;}
    if(atRecipe){
      const heat=provision(p,'meal').gains.find(g=>g.key==='warmth');
      advice='Warmth +'+heat.amount+' per bowl';
    }else if(message.recipe&&!showRecipe)advice='Pack → '+advice;
    if(modal&&message.action)advice='Close this window to '+(message.button.startsWith('Eat')?'eat':'heal');
    else if(!app.room&&app.panel&&!app.panel.walking&&busy(w,p)&&advice.startsWith('Finish action,'))advice='Resume to finish, then '+(advice.endsWith('heal')?'heal':'eat');
    const stopped=app.panel&&!app.room&&!app.panel.walking;
    const text=[message.danger&&(stopped?'Health loss on resume':message.danger),
      modal||!message.action?advice:null].filter(Boolean).join(' · ');
    if(detail.textContent!==text){
      detail.textContent=text;
      illustrate(detail);
    }
    use.hidden=!message.action||!!modal;
    buttonKey=message.action?.key;
    if(message.button&&use.textContent!==message.button){
      use.innerHTML=itemIcon(buttonKey)+'<span>'+esc(message.button)+'</span>';
      use.title=message.button+' · One serving, 0.5 s';
    }
    const disabled=String(!!blocked);
    if(recipe.disabled!==!!blocked)recipe.disabled=!!blocked;
    if(use.getAttribute('aria-disabled')!==disabled)use.setAttribute('aria-disabled',disabled);
    if(wasFocused){
      if(activeButton.hidden||activeButton.disabled)returnFocus();
      else if(document.activeElement!==activeButton)activeButton.focus({preventScroll:true});
    }
    focused=document.activeElement===activeButton;focusPanel=app.panel;
  }
  return {update,clear};
}
