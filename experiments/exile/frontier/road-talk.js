import { timeLeft } from './driver.js';
import { exchangeText } from './appraisal.js';
import { button as btn, esc, symbol } from './icons.js';
import { PLACES } from './valley.js';
import { GUILDS, workshopName } from './guilds.js';
import { GOODS, RECIPES } from './progress.js';
import { toolUse } from './inventory.js';
import { marker, schedule } from './wayfarers.js';
import { repairWork } from './workshop-costs.js';
import { workshopTalk } from './story/workshops.js';
import { HZ } from './mechanics.js';
import { duration } from './journey.js';
import { nav } from './folio.js';
import { arrivalTick, clockAt } from './workdays.js';

const item=k=>GOODS[k].name.toLowerCase();
const line=text=>'<p class="speech">'+esc(text)+'</p>';
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const heading=text=>'<h2 id="heading">'+esc(text)+'</h2>';
const choice=(label,detail,n)=>'<span class="ordinal">'+n+'</span><span><b>'+esc(label)+'</b><small>'+esc(detail)+'</small></span>';

export const patternLink=(guild,label='Use pattern')=>btn('recipeLink',esc(label),{value:guild.pattern,icon:'craft'});
// A finished piece never conveys the pattern. Offer the ordinary recipe
// for that kind of gear. Craft will check its technology, forge and cost.
const alternatives={joiner:'axe',tailor:'cloak',smith:'hammer',sailor:'spear',cobbler:'leather',bowyer:'bow'};
export function closedWorkshop(w,p,trade){
  const g=GUILDS[trade],known=p.patterns[trade],other=alternatives[trade];
  const name=workshopName(w.seed,trade),held=p.gear.filter(item=>item.type===g.pattern).length;
  const record=known?name+' taught your household at '+PLACES[known.site].name+' on day '+known.day+'.':
    name+' died. Your household can no longer learn this pattern.';
  const link=known?patternLink(g):btn('recipeLink','View '+esc(RECIPES[other].name)+' recipe',{value:other,icon:'craft'});
  return '<article class="entry"><b>'+esc(RECIPES[g.pattern].name)+'</b>'+
    hint('Workshop closed · '+g.role+(held?' · '+held+' in pack':''))+hint(record)+
    '<div class="line">'+link+'</div></article>';
}
const money=n=>n+(n===1?' crown':' crowns');
function fieldLine(c){
  const r=c.trip?.forage?null:c.receipt;
  const f=r?r.forage:c.trip.forage;
  const crop=item(f.key),place=PLACES[r?.site??c.site].name;
  if(f.found===undefined){
    if(f.mealAsk)return 'They wanted '+money(f.mealAsk.price)+' for '+item(f.mealAsk.key)+' at '+place+
      '. I’ve got '+money(c.coin)+'. I’ll try selling wild '+crop+' there.';
    if(f.forFood)return 'I’ll eat one measure of barley and try to sell the rest at '+place+'.';
    const purse=c.coin?money(c.coin)+' left.':c.meal?'I spent my last crowns on '+item(c.meal)+'.':'My purse is empty.';
    return purse+' I’ll try selling wild '+crop+' at '+place+'.';
  }
  if(f.reason==='taken')return 'Someone got to the '+crop+' before me. I came away empty.';
  if(f.reason==='missed')return 'I couldn’t finish gathering the '+crop+' in time. I left the patch untouched.';
  if(f.reason==='last')return 'That was the last patch of '+crop+' I could reach. I left it for the next traveller.';
  if(!f.found)return 'I couldn’t get through to the '+crop+'. I had to turn back.';
  const haul='I gathered '+f.found+(f.key==='grain'?' measures of barley.':' bundles of yarrow.')+(f.ate?' I ate one.':'');
  if(!r)return haul+' I’ll see what the stall will pay.';
  return haul+(r.units?' I sold '+r.units+' for '+money(r.earned)+' at '+place+'.':
    ' The stall at '+place+' couldn’t take any.');
}
function journeyLine(c){
  if(c.trip?.late)return c.trip.hire?'They paid for this load. It’s at the door. Give me a moment.':
    'I need a moment. I haven’t sold this load yet.';
  if(c.trip?.hire?.bell)return 'Hear the bell? My name’s in the clinic book beside '+c.count+' '+item(c.key)+'. I promised to put it on the high shelf.';
  if(c.trip?.hire)return 'The kitchens at '+PLACES[c.trip.to].name+' have paid for these '+c.count+' '+item(c.key)+'.';
  const r=c.receipt;
  if(!c.trip&&r?.handoff==='missed')return 'I had to stop before I could sell the '+item(r.key)+' at '+PLACES[r.site].name+'. No payment from the stall.';
  if(!c.trip&&r?.handoff==='collected')return (r.hire.bell?'The clinic':'The kitchen')+' took all '+r.units+' '+item(r.key)+' at the door. They’d already paid me '+money(r.earned)+'.';
  if(!c.trip&&r?.handoff==='late'&&!r.units)return 'I tried the stall after a rest. I came away without a sale.';
  if(c.trip?.forage||r?.forage)return fieldLine(c);
  if(r?.hire?.bell)return 'I took '+r.units+' '+item(r.key)+' to the clinic when the bell rang. The stall paid me '+r.earned+' crowns before I left.';
  if(r?.hire)return 'I took '+r.units+' '+item(r.key)+' from '+PLACES[r.hire.from].name+' to '+PLACES[r.site].name+'. They paid me '+r.earned+' crowns for the walk.';
  if(r?.units)return 'I sold '+r.units+' '+item(r.key)+' at '+PLACES[r.site].name+' for '+r.earned+' crowns.';
  return '';
}

export function cargoLine(c){
  const line=journeyLine(c),r=c.receipt;
  if(c.trip?.late||c.trip?.hire||c.trip?.forage||!r)return line;
  const bills=[line];
  if(r.lodging){
    const bed=money(r.lodging)+' for a bed',fix=r.repair;
    bills.push('I paid '+bed+(fix?' and '+money(fix.price)+' for '+item(fix.key)+' to '+repairWork(c.trade,fix.key):'')+'.');
  }
  if(r.supper){
    const food=GOODS[r.supper.key].name;
    bills.push(food+' for supper cost '+money(r.supper.price)+(line?'':' at '+PLACES[r.site].name)+'.');
  }
  return bills.filter(Boolean).join(' ');
}
export function unavailablePage({room,panel},name,extra=''){
  panel.mood=null;
  return heading(name+' is resting')+hint(room?'Try again later.':'Choose Leave to let time pass. Try again later.')+
    '<div class="line">'+btn('close','Leave',{icon:'go',css:'mainBtn'})+extra+'</div>';
}
export function sleepingPage({w,room,panel},name,wake,extra=''){
  panel.mood=null;
  const later=wake>w.tick;
  const time=later?'Try around '+clockAt(w,wake):'Try again in a little while';
  const wait=later&&!room?' · about '+duration((wake-w.tick)/HZ)+' of play':'';
  return heading(name+' is asleep')+hint(time+wait+'.')+
    (room?'':hint('Choose Leave to let time pass.'))+
    '<div class="line">'+btn('close','Leave',{icon:'go',css:'mainBtn'})+extra+'</div>';
}
const collecting={
  mara:'My horses are due their barley. I’m trying another stall before we set out.',
  ivo:'The landing needs timber. I’m on my way to see what the other stall can spare.',
  nell:'I need yarrow for the mill. It dries well under the eaves, if the flour doesn’t get to it first.',
  tam:'I’m after trout for supper. My apprentice swears he can cook the next one without burning it.',
  sefa:'I’m collecting barley for the watch. Someone drew a loaf beside every name on the list.',
  varric:'I’m fetching iron for the keep. The smith says the next gate hinge will need a new pin.',
  oda:'The shearers need medicine. I’m hoping the next stall has a pot they can spare.',
  ren:'Wool for the splints. A hard edge can keep a patient awake all night.',
};
export function passingTalk({w,panel,room},who,close){
  const q=w.postTraffic[who.id],place=PLACES[who.site].name;
  const back=btn('pin','Meet at '+esc(place),{value:'road-'+who.site,icon:'compass'});
  const leave='<div class="line">'+back+btn('close','Leave',{icon:'go'})+'</div>';
  panel.mood=null;
  if(!close)return heading(who.name+' has moved on')+hint('Wait at '+place+' for their return.')+leave;
  if(q.action==='sleep')return sleepingPage({w,panel,room},who.name,q.retryAt,back);
  const goods=q.point.freight;
  const words=q.action==='seek'?collecting[who.id]:
    q.action==='glean'?'If I find enough barley, I’ll eat one measure and take the rest home.':
    q.action==='bring'?goods?'I’ve got the '+item(goods)+'. I’ll drop it at the stall when I get back.':
    'Nothing to carry back this time. I still have to tell the others.':
    'Give me a moment. I still have the walk home.';
  panel.mood='attentive';
  return '<div class="dialogTop"><div class="kicker">'+esc(who.name+' · '+who.role)+'</div>'+
    (panel.passing?timeLeft(panel):'')+symbol('close','x','End conversation')+'</div>'+heading(q.label||'On the road')+line(words)+
    hint('For work or deliveries, wait at '+place+' until '+who.name+' gets back.'+(room?' Time passes online.':''))+leave;
}
export function lessonReadings(w,c,q){
  const {who,status,lesson,need,next,forage}=q;
  const arrival=c.trip&&!c.trip.closed?duration((arrivalTick(c.trip)-w.tick)/HZ):'';
  const when=q.waiting&&!forage&&arrival?'Leaves in '+duration((c.trip.depart-w.tick)/HZ)+' · '+PLACES[next].name+' in '+arrival:
    status+(arrival?' · '+arrival+' to arrival':'');
  const distance=lesson?Math.max(0,Math.ceil(lesson.needed-lesson.walked)):need;
  const goal=(!lesson?'Follow '+who.name+' yourself. Stay within 12 m for '+distance+' m. ':
    distance?'Stay within 12 m as '+who.name+' walks '+distance+' m more. ':'')+
    'Arrive together'+(forage?' at '+PLACES[next].name:'')+' for the pattern and 22 XP.';
  return {when,goal};
}
export function roadTalk(app){
  const {w,p,panel,room}=app;
  const c=w.carriers.find(q=>q.trade===panel.trade);
  if(!c)return heading('The road is quiet')+nav('workshops');
  const g=GUILDS[c.trade],lessonName=RECIPES[g.pattern].name;
  const q=schedule(w,c,p);
  const {who,status,lesson,price,close,canLearn,next,forage}=q;
  if(q.closed){
    panel.mood=null;
    return heading('Workshop record')+closedWorkshop(w,p,c.trade)+nav('workshops','Other workshops')+btn('close','Leave');
  }
  if(q.paused)return unavailablePage({room,panel},who.name,nav('workshops','Other workshops'));
  const head='<div class="dialogTop"><div class="kicker">'+esc(who.name+' · '+g.role)+'</div>'+symbol('close','x','End conversation')+'</div>';
  if(!close){
    panel.mood='attentive';
    return head+heading(who.name+' has moved on')+hint(status+'. Catch up to keep talking.')+
      btn('pin','Find '+esc(who.name),{value:marker(c.trade),icon:'compass'});
  }
  if(q.sleeping)return sleepingPage({w,room,panel},who.name,w.workshopWake?.[c.trade],nav('workshops','Other workshops'));
  if(q.late)return head+heading('At the stall')+line(cargoLine(c))+hint(status+'.')+
    btn('close','Give them a moment',{icon:'go'});
  const {line:greeting,thread}=workshopTalk(w,p,c);
  const known=p.patterns[c.trade];
  const topic=panel.topic||'hello';
  panel.mood=topic==='thread'?'personal':p.workshopTales?.[c.trade]?'welcome':'attentive';
  const tab=(key,title)=>btn('topic',esc(title),{value:key,active:topic===key});
  const goodsTab=forage?'Gathering':price?'Buy goods':c.receipt?.forage&&!q.hire?'Last walk':'Cargo';
  const tabs='<nav class="topic" aria-label="Conversation">'+tab('hello','Talk')+tab('learn',known?'Pattern':'Lesson')+
    (forage||c.count||c.receipt||topic==='goods'?tab('goods',goodsTab):'')+'</nav>';
  const act=(action,title,fields={},opts={})=>btn('act',title,{...opts,value:JSON.stringify({kind:'road',id:c.trade,day:w.day,action,...fields})});
  const start=head+tabs;
  const where=hint(status+'.');
  if(topic==='thread'){
    return start+heading(thread.title)+line(thread.choices.length?thread.text:greeting)+
      (thread.choices.length?'<div class="choices">'+thread.choices.map((v,i)=>
        act('answer',choice(v.label,v.detail,i+1),{reply:v.reply})).join('')+'</div>':hint(thread.text))+
      '<div class="line">'+btn('topic',thread.choices.length?'Think it over':'Keep talking',{value:'hello',icon:'back'})+
      btn('topic',known?'Pattern':'Lesson',{value:'learn',icon:'go'})+'</div>';
  }
  if(topic==='learn'){
    const {when,goal}=lessonReadings(w,c,q);
    const use=toolUse(RECIPES[g.pattern],w);
    // Put the objective and the decision ahead of the anecdote while
    // the lesson is still open. Keep the speaker's line in the scene.
    const offer=!known&&!lesson&&canLearn;
    const words=line(g.teaching);
    return start+'<div class="patternTerms">'+heading(lessonName)+(offer?'':words)+(use?hint(use):'')+
      (known?hint('Learned on day '+known.day+' at '+PLACES[known.site].name+'.')+patternLink(g,'Craft from pattern'):
      lesson||canLearn?'<p class="small" data-lesson-when>'+esc(when)+'</p>'+
        '<p class="small" data-lesson-goal>'+esc(goal)+'</p>'+
        (w.trial?.members.includes(p.id)?hint('The marker will follow '+who.name+'. The challenge clock keeps running as you walk.'):'')+
        '<div class="line">'+(lesson?btn('pin','Keep walking',{value:marker(c.trade),icon:'go',css:'mainBtn'})+act('leave','Part company'):
          act('learn','Start lesson · Free',{},{icon:'go',css:'mainBtn'}))+'</div>':
        where+hint(p.trek?'Finish your current walk or part company first.':
          q.open?'No route yet. '+(room?'A job may still come up today.':'Close the menu to resume time.'):
            'Ask again after dawn. Lessons start with at least 28 m of road ahead.'))+
      (offer?words:'')+'</div>'+nav('workshops','Other workshops');
  }
  if(topic==='goods'){
    if(forage){
      if(c.trip?.closed)return start+heading('Wild '+item(forage.key))+line(cargoLine(c))+hint(status+'.');
      const left=duration((arrivalTick(c.trip)-w.tick)/HZ);
      const detail=forage.state==='missed'?'':forage.state==='return'?'The stall gets first choice.':
        'You have priority if you start gathering before '+who.name+' finishes.';
      return start+heading('Wild '+item(forage.key))+line(cargoLine(c))+
        (detail?hint(detail):'')+hint('Back at '+PLACES[next].name+' in '+left+(room?' · Time passes online.':'.'));
    }
    // The button buys one unit. Keep that offer above the maker's
    // previous receipts, which can run to several lines on a phone.
    if(price){
      const available=p.bag.coin>=price;
      const value=exchangeText(app,c.key,{side:'buy',total:price,available,here:true});
      return start+heading('From my pack')+where+
        hint(who.name+' carries '+c.count+' '+item(c.key)+' from '+PLACES[c.from].name+'. You have '+money(p.bag.coin)+'.')+
        act('buy','<span>Buy 1 '+esc(item(c.key))+' · '+money(price)+
          '<small class="itemWorth">'+esc(value)+' · 1 XP</small></span>',
          {price,key:c.key,left:c.count,sales:c.sales},{icon:'basket',disabled:!available})+
        line(cargoLine(c)||g.life);
    }
    const receipt=c.receipt?.forage&&!q.hire;
    return start+heading(q.hire?.bell?'The Marsh Bell':q.hire?'Kitchen delivery':receipt?'Day '+c.receipt.day+' · '+GOODS[c.receipt.forage.key].name:'An empty pack')+
      line(cargoLine(c)||g.life)+where+
      (q.hire?.bell?hint('The stall paid '+money(q.hire.price)+' for the food and '+money(q.hire.fee)+' for delivery.'):
      q.hire?hint('This load belongs to the destination.'):hint('Nothing for sale just now.'));
  }
  return start+heading(thread.title)+line(greeting)+
    (thread.choices.length?btn('topic','Tell me more',{value:'thread',icon:'talk',css:'mainBtn'}):hint(thread.text))+
    where+hint((known?'You learned the ':'Walk together to learn the ')+lessonName.toLowerCase()+'.');
}
