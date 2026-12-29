// Only the practice folio and its return ride borrow this level and branch.
// The worker's traveller, inventory and campaign progression stay untouched.
import { button, esc, icon } from './icons.js';
import { available, PATHS, skill, study, xpAt } from './progress.js';
import { pathTo } from './learning.js';
import { travelPace } from './mechanics.js';
import { practiceNeeded, training } from './training.js';

const branch=['wind','rider'];
const rideMinutes=practiceNeeded({training:training(1)},'rider').goal;
export function practiceTraveller(p,practice){
  return {...p,training:undefined,xp:xpAt(1+branch.length),skills:[...(practice.travelSkills||[])]};
}

export function chooseSkill({p,practice,panel},action,id){
  if(panel.page!=='skills'||!branch.includes(id))return false;
  if(action==='inspect'){
    practice.travelFocus=id;
    return true;
  }
  if(action!=='study'||id!==(practice.travelFocus||branch[0]))return false;
  const copy=practiceTraveller(p,practice);
  if(study(copy,id))return false;
  practice.travelSkills=copy.skills;
  return true;
}

export function rideSkills(app){
  const {practice}=app,p=practiceTraveller(app.p,practice);
  const selected=practice.travelFocus||branch[0],points=available(p);
  const {index,steps,next}=pathTo(app.w,p,'skills',selected);
  const item=index[selected],title=PATHS[item.path][0];
  const pace=skills=>travelPace({skills},true);
  const faster=Math.round(100*(pace(branch)/pace([])-1));
  const effect=selected==='rider'?'Ride '+faster+'% faster. In a new household, walk or ride for '+rideMinutes+' in-game minutes.':item.desc;
  const node=(id,i)=>{
    const {name,parent}=index[id],known=skill(p,id),needs=parent&&!skill(p,parent);
    const status=known?'Learned':needs?'Requires '+index[parent].name:'Ready to learn';
    const css='studyNode '+(known?'known':needs?'later':'ready');
    const label='<span class="degree">'+(known?'✓':i?'II':'I')+'</span><span>'+esc(name)+'</span>';
    return button('inspect',label,{css,value:id,active:id===selected,title:name+' · '+status});
  };
  const action=!next?'<p class="already">'+icon('check')+'Learned</p>':
    steps.length>1?button('inspect','First learn '+esc(index[next].name),{value:next,icon:'back'}):
    button('study','Learn '+esc(item.name)+' · 1 point',{value:selected,css:'mainBtn'});
  return '<div class="rideSkills">'+
    '<div class="planHead"><span>'+icon('horse')+'<b>'+esc(title)+'</b></span>'+
      '<span>'+points+' practice point'+(points===1?'':'s')+'</span></div>'+
    '<div class="treeMap" role="group" aria-label="'+esc(title)+'"><div class="studyRow current">'+
      '<div class="studyFork">'+node(branch[0],0)+'<div class="studyKids"><div class="studyFork">'+
        node(branch[1],1)+'</div></div></div></div></div>'+
    '<section class="studyCard" aria-live="polite"><h2>'+esc(item.name)+'</h2><p>'+esc(effect)+'</p>'+
      '<div class="planActions">'+action+'</div></section></div>';
}
