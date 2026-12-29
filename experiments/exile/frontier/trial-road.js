// A challenge road belongs to this run, not to the household's saved pin.
// Keep only stable values across party snapshots. Each new leg still needs
// a fresh Face and forward input.
import { trialGoal, trialAction, TRIAL_REACH } from './challenges.js';
import { PLACES, distance, siteAt } from './valley.js';
import { button } from './icons.js';
import { direction } from './chart.js';

export function trialLeg({w,p,pin,trialRoad}){
  const g=trialGoal(w,p);
  if(!g||g.id==='raid')return null;
  const key=g.id+'-'+w.trial.start,range=distance(p,PLACES[g.site]);
  const plan=trialRoad?.key===key&&trialRoad.pin===pin?trialRoad:null;
  const text=g.text.replace('1 on the road','1 cart coming').replace('2 on the road','2 carts coming');
  return {...g,text,label:trialAction(g),key,mode:plan?.mode,detour:plan?.detour,range,ready:range<TRIAL_REACH};
}

export function chooseLeg(app,value){
  const leg=trialLeg(app),[mode,key,site,to]=value.split('|');
  if(!leg||leg.key!==key||leg.site!==site||!Object.hasOwn(PLACES,to)||!['road','direct','clear'].includes(mode))return false;
  const detour=to!==site?to:null;
  if(mode!=='clear'&&(detour?siteAt(app.p)===to:leg.ready))return false;
  app.trialRoad=mode==='clear'?null:{mode,key,detour,pin:app.pin};
  return mode;
}

export function legNotice(app,e){
  if(e.actor!==app.p.id||!e.text||!['cargo','smoke'].includes(e.kind))return '';
  const leg=trialLeg(app);
  if(!leg||e.kind!==(leg.id==='relay'?'smoke':'cargo'))return '';
  const done=e.kind==='smoke'?'Beacon lit':leg.action==='unload'?'Seed loaded':'Seed delivered';
  return !leg.detour&&leg.mode==='road'&&leg.action&&!leg.ready?
    done+' · '+(app.touch?'Face':'R')+' → '+PLACES[leg.site].name:done;
}

export function legButtons(leg,p,mapSite){
  const site=mapSite||leg.site,place=PLACES[site],task=site===leg.site;
  const mode=site===(leg.detour||leg.site)&&leg.mode;
  const here=task?leg.ready:siteAt(p)===site;
  const act=(id,label,css='')=>button('trialWay',label,
    {value:[id,leg.key,leg.site,site].join('|'),icon:'compass',css,title:label+' · '+place.name});
  const follow=here?(task?button('close','Back to field',{icon:'flag'}):''):
    act('road',mode==='road'?'Resume route':'Set route','mainBtn');
  const clear=mode?act('clear','Clear route'):'';
  const direct=!here&&mapSite&&mode!=='direct'?
    act('direct','Direct · '+Math.ceil(distance(p,place))+' m '+direction(p,place)):'';
  return follow+clear+direct;
}
