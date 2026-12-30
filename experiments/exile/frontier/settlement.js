// Site selectors only inspect a quote. The only bill sent to the authority
// is the named part (or the complete building in first-edition households).
import { button as btn, icon, esc } from './icons.js';
import { buildQuote, WORKS, knows, funds, skill, formatGoods, goodName } from './progress.js';
import { canSpare, keepFor, TRADE_SITES } from './economy.js';
import { depth, PLACES, siteAt } from './valley.js';
import { HZ, peaceful, restFood } from './mechanics.js';
import { FULL_REVISION } from './simulation.js';
import { currentRules, learningRules } from './rules.js';
import { makeHere } from './make-here.js';
import { marshBellPanel } from './bell-house.js';
import { guideOn, findLink } from './supply-route.js';
import { workLeft } from './overland.js';
import { skyline } from './dawn-sky.js';

const marks={house:'home',field:'grain',granary:'basket',tower:'shield',forge:'hammer',bridge:'gate',boat:'sail',clinic:'health',levee:'cloud',bell:'flag'};
const project=(id,label,opts)=>btn('siteWork',label,{value:id,...opts});
const hint=text=>'<p class="small">'+esc(text)+'</p>';
const meter=(done,total)=>'<progress aria-label="Parts fitted" max="'+total+'" value="'+done+'"></progress>';
const finished=q=>q.jobs?.filter(j=>j.paid).length||0;
const running=q=>q.jobs?.some(j=>j.worker);

function state(p,q,local){
  if(q.id==='bell')return q.rank===3?'Complete':q.rank+'/3 stages';
  if(q.rank===q.limit)return 'Complete';
  if(q.today)return 'Rank '+q.rank;
  if(q.lock)return 'Study first';
  if(running(q))return 'Building';
  if(finished(q))return finished(q)+'/'+q.jobs.length+' fitted';
  if(!local)return q.rank?'Rank '+q.rank:'Not built';
  const ready=q.jobs?q.jobs.filter(j=>canSpare(p,j.material,j.amount)).length:Number(funds(p.bag,q.cost));
  return !ready?'Need supplies':ready===(q.jobs?.length||1)?'Ready':ready+'/'+q.jobs.length+' ready';
}
function choices(p,list,local){
  return list.map(q=>project(q.id,
    '<span data-plain>'+esc(q.name)+'<small>'+esc(state(p,q,local))+'</small></span>',
    {icon:marks[q.id]})).join('');
}

function workEffect(w,p,q){
  const rank=Math.min(q.limit,q.rank+1);
  const next=q.rank<q.limit&&q.rank?'At rank '+rank+' · ':'';
  switch(q.id){
    case 'house':return next+'Rest heals '+12*rank+' extra health.'+
      (!q.rank?' Includes a bed and household chest.':'')+(rank===1&&restFood(w,0)>restFood(w,1)?' Rest uses up to '+restFood(w,1)+' Food instead of '+restFood(w,0)+'.':'');
    case 'clinic':return next+'Rest heals '+8*rank+' extra health.'+(!q.rank?' Opens the Marsh Bell project.':'');
    case 'field':return next+'Harvest '+(2+2*rank)+' barley, or '+((4+2*rank)*(skill(p,'orchard')?2:1))+' if you tend it.';
    case 'granary':return next+'Store '+2*rank+' barley each dawn, up to 16. Take up to '+(2+rank)+' a day.'+
      (currentRules(w)?' Give your share to road kitchens. Wagon deliveries open paid road work.':
        learningRules(w)?' You can give today’s share to the road kitchens.':
        w.version===FULL_REVISION?' Road kitchens can take the surplus.':'');
    case 'tower':return peaceful(w)?'No raiders in this valley. The tower will stand idle.':
      next+'Hit one enemy within '+(16+2*rank)+' m for 12 damage every '+Math.ceil(30/rank)/HZ+' s.';
    case 'forge':return next+'Forge gear at camp. Repairs cost up to '+rank+' crown'+(rank>1?'s':'')+' less here.';
    case 'levee':return next+'Cut natural floodwater by '+Math.round(100*(1-1/(1+.62*rank)))+'%. Mill pond holds '+(480+120*Math.min(2,rank))+' m³.';
    default:return q.text;
  }
}

// Never infer a charge from elapsed time or another traveller's work.
function receipt({w,p,panel},q){
  const job=panel.fitting;
  if(job?.build!==q.id)return '';
  const event=w.events.find(e=>e.seq>job.seq&&e.actor===p.id&&(e.kind==='build'||e.kind==='miss'));
  if(!event)return '';
  const text=event.kind==='miss'?event.text:'You fitted '+formatGoods({[job.material]:job.amount})+'.';
  return '<p role="status" class="fittingResult">'+esc(text)+'</p>';
}

function parts(app,q){
  const {p,w}=app;
  const wait=p.mounted?'Dismount to work.':p.aboard||p.swimming||depth(w,p.x,p.z)>.84?'Stand on dry ground.':'';
  const find=[];
  let shop=false,canWork=false;
  const jobs=q.jobs.map(({material,amount,paid,worker,seconds,label})=>{
    const cost=formatGoods({[material]:amount});
    if(paid)return '<span class="fitted">'+icon('check')+' '+label+'<small>'+cost+' fitted</small></span>';
    if(worker){
      const who=w.players[worker],left=Math.ceil((who.until-w.tick)/HZ);
      return '<span>'+label+'<small>'+esc(who.title)+' · '+left+' s left</small></span>';
    }
    const spare=canSpare(p,material,amount);
    if(spare)canWork=true;
    const seed=q.id==='field'&&!q.rank&&material==='grain';
    const held=keepFor(p,material),n=p.bag[material]||0,total=amount+held+(seed?1:0),need=Math.max(0,total-n);
    if(need){
      const link=guideOn(app)&&findLink(material,total,'camp');
      if(link)find.push(link);
      else if(material==='rope')find.push(btn('recipeLink','Rope recipe',{value:'rope',icon:'craft'}));
      else shop=true;
    }
    const note=cost+' · Have '+n+(held?' · '+held+' reserved':'')+(need&&!seed?' · Need '+need+' more':'');
    const action={kind:'build',id:q.id,rank:q.rank,material,amount};
    return btn('act',label+' · '+seconds+' s<small>'+esc(note)+'</small>',
      {value:JSON.stringify(action),disabled:!!wait||!spare||!!p.work});
  }).join('');
  if(shop&&TRADE_SITES.includes(q.site))find.push(btn('panel','Shop for supplies',{value:'market',icon:'basket'}));
  return '<div class="workParts">'+jobs+'</div>'+
    (wait?hint(wait):canWork?hint('You pay on completion. Move to stop.'):'')+
    (find.length?'<div class="line">'+find.join('')+'</div>':'')+makeHere(w,p,workLeft(q).cost);
}

function brief(app,q,local){
  if(q.id==='bell')return marshBellPanel(app);
  const {w,p}=app;
  const first=q.rank&&w.annals?.find(([,id])=>id===q.id);
  const year=first&&Math.ceil(first[0]/16);
  const age=year&&year<Math.ceil(w.day/16)?' · Built in Year '+year:'';
  const rank=q.rank?' · Rank '+q.rank:'';
  const done=finished(q);
  const title=q.name+rank+(done?' · '+done+'/'+q.jobs.length+' fitted':'')+age;
  const full=q.rank===q.limit;
  const effect=workEffect(w,p,q);
  const {cost,note}=workLeft(q);
  const fitted=q.jobs&&q.jobs.filter(j=>j.paid).map(j=>formatGoods({[j.material]:j.amount})+' fitted');
  const materials=Object.entries(cost).map(([k,n])=>{
    const have=p.bag[k]||0,held=q.jobs?keepFor(p,k):0;
    const label=n+' '+goodName(k,n)+' · Have '+have+(held?' · '+held+' reserved':'');
    const short=n+held>have;
    const link=guideOn(app)&&short&&findLink(k,n+held,'camp','','Find · '+esc(label));
    return link||'<span class="'+(short?'short':'')+'">'+esc(label)+'</span>';
  }).join('');
  const stage=full?'Complete':q.today?'Upgrade after dawn':q.rank?'Upgrade to rank '+(q.rank+1):'Build';
  const tally=q.jobs&&!done&&!q.today?' · 0/'+q.jobs.length+' fitted':'';
  let plan=stage+tally;
  if(q.id==='field'&&!q.rank)
    plan=cost.grain?cost.grain+' barley for bins + 1 to sow':(q.cost.grain?'Filling bins':'Bins filled')+' · 1 barley to sow';
  const progress='<div class="siteTally"><span>'+esc(plan)+'</span>'+
    (q.jobs&&!q.today?meter(done,q.jobs.length):full||q.today?icon('check'):'')+'</div>';
  const costLine=(fitted?.length?hint(fitted.join(' · ')):'')+(note?hint(note):'')+
    (materials?'<div class="tokens">'+materials+'</div>':'');
  const study=!full&&q.lock?btn('researchLink',esc(q.lock),{value:q.rank>=2?'hoist':q.tech,icon:'branch'}):'';
  const route=!local?btn('place','Map · '+esc(PLACES[q.site].name),{value:q.site,icon:'marker'}):'';
  const commit=!local||full||q.lock||q.today?'':q.jobs?parts(app,q):
    btn('act',esc(stage+' · '+q.name),{value:JSON.stringify({kind:'build',id:q.id,rank:q.rank}),icon:'hammer',disabled:!funds(p.bag,q.cost)});
  return '<article class="siteBrief" data-project="'+q.id+'"><b tabindex="-1" data-plain>'+esc(title)+'</b>'+
    progress+receipt(app,q)+(q.today?hint(workEffect(w,p,{...q,limit:q.rank}))+hint('Next · '+effect):hint(effect))+
    (!full&&(!local||!q.jobs||q.lock||q.today)?costLine:'')+commit+
    (study||route?'<div class="line">'+study+route+'</div>':'')+
    (!full&&!q.lock&&!q.today&&(!local||!q.jobs)?makeHere(w,p,cost):'')+'</article>';
}

export function settlement(app,{place,rest,service,farm,share,more}){
  const {w,p,panel}=app,here=siteAt(p),sites=new Map();
  for(const id of Object.keys(WORKS)){
    const q=buildQuote(w,p,id);
    if(!sites.has(q.site))sites.set(q.site,[]);
    sites.get(q.site).push({id,...q});
  }
  if(knows(w,'bellfounding'))sites.get('marsh').push({id:'bell',site:'marsh',name:'Marsh Bell',rank:w.marshBell?.phase||0});
  const local=sites.get(here)||[];
  const selected=panel.detail??p.work?.build;
  const q=[...sites.values()].flat().find(job=>job.id===selected);
  const home=project('',esc(place),{icon:'back'});
  const anywhere=project('away','Other sites',{icon:'map'});
  if(selected==='away'){
    const rows=[...sites].filter(([site])=>site!==here).map(([site,list])=>
      '<section><h3>'+esc(PLACES[site].name)+'</h3><div class="siteList">'+choices(p,list,false)+'</div></section>').join('');
    return '<div class="townElsewhere"><header>'+home+'<h3>Other sites</h3></header>'+rows+'</div>';
  }
  if(q){
    const hereNow=q.site===here;
    const links=hereNow?home:project('away','Other sites',{icon:'back'});
    const localAction=!hereNow?'':q.id==='field'?farm:q.id==='granary'?share:'';
    const scope=hereNow?'Shared project':esc('Away · '+PLACES[q.site].name);
    return '<div class="townProject"><header>'+links+'<span class="townScope">'+scope+
      '<small>'+(hereNow?'':'Shared project · ')+'Your supplies</small></span></header>'+
      brief(app,q,hereNow)+localAction+'</div>';
  }
  const mast='<header class="townMast">'+skyline(w)+'<h3>'+esc(place)+'</h3><small>'+
    esc(w.season[0].toUpperCase()+w.season.slice(1)+' · '+w.weather)+'</small></header>';
  return '<div class="town"><section class="townHere">'+mast+rest+service+farm+share+'</section>'+
    '<section class="townWorks"><h3>'+(local.length?'Build here':'Public works')+'</h3>'+
    '<div class="siteList">'+choices(p,local,true)+anywhere+'</div></section></div>'+more;
}
