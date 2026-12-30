// These are the humans rendered outside the eight town posts and six
// workshops. A room owns one body per role. A raid owns just its current wave.
import { speaker } from '../frontier/story/treaty.js';
import { seaPeople } from '../frontier/story/straits.js';
import { HALLS } from '../frontier/vaults.js';
import { roll } from '../frontier/valley.js';
import { toMs, workday } from '../frontier/workdays.js';

export const HOUR=3600000,DAY=24*HOUR,ORIGIN=8*HOUR;
// The original constants remain available to earlier replay fixtures.
export const interval=workday().hourTicks/2;
export const unit=toMs(1);
export const at=(tick,w)=>ORIGIN+toMs(tick,w);
export const due=(ms,w)=>Math.ceil((ms-ORIGIN)/toMs(1,w));
export const source={type:'host',id:'alder'};
export function witness(id,time,kind,channel,valence,summary){
  return {id,occurredAt:time,kind,channel,valence,summary,near:true,salience:1,claims:[],norms:[],
    advice:[],consequences:[],withdrawConsequences:[],witnesses:[],reports:[],provenance:['duty:'+kind]};
}

export function townsfolk(w){
  const guest=(id,job)=>({...speaker(w,id),job});
  const coast=seaPeople.map(p=>({...p,job:p.site==='roads'?'tally':'sound'}));
  return [
    guest('dena','splice'),guest('lev','bake'),...coast,
    {id:'ferrin',name:HALLS.mine.person,role:'Miner',age:38,sex:'male',site:'mine',job:'ore'},
    {id:'sedge',name:HALLS.ruins.person,role:'Keeper',age:53,sex:'female',site:'ruins',job:'line'},
    {id:'drover',name:'The drover',role:'Drover',age:48,sex:'male',job:'check'},
  ];
}
export function watchers(w,raid=false){
  const all=w.enemies.filter(e=>e.kind!=='wolf'&&!!e.raid===raid);
  // Fallen raiders remain in the valley through the regroup. The latest
  // wave survives with those same identities if a room sleeps mid-fight.
  const t=w.trial;
  if(raid&&(!t?.wave||t.id!=='raid'))return [];
  const wave=raid?t.members.length+(t.wave===1?1:2)+Number(t.wave===3&&w.difficulty==='iron'):0;
  const bodies=raid?all.slice(-wave):all;
  if(bodies.length!==wave&&raid)throw Error('Incomplete wave.');
  return bodies.map(({id,kind})=>({id,kind,name:kind==='archer'?'Bowman':kind==='raider'?'Toll raider':'Banner captain',
      role:kind,age:28,sex:'male',job:raid?'push':'watch',raid}));
}

const action=(id,label,effort,focus,mode='awake',capacity=null)=>[id,{
  id,label,demands:{effort,focus,mode:mode==='sleep'?'sleep':'awake',requires:capacity?{[capacity]:.32}:{},
    ...(mode==='work'?{skill:{id,difficulty:.48,domain:'motor'}}:{})},
  tags:mode==='awake'?[]:[mode],norms:[],
}];
export const actions=Object.fromEntries([
  action('eat','Have a meal',.05,.04),
  action('drink','Drink water',.03,.04),
  action('stepout','Take a moment alone',.04,.03),
  action('rest','Catch a breath',0,.05,'rest'),
  action('sleep','Sleep',0,0,'sleep'),
  action('splice','Twist a spare line',.43,.54,'work','manipulation'),
  action('bake','Bake flatbread',.42,.45,'work','manipulation'),
  action('tally','Check an incoming manifest',.19,.67,'work','manipulation'),
  action('sound','Mark a safe berth',.55,.71,'work','moving'),
  action('check','Check the lashings',.49,.61,'work','manipulation'),
  action('drive','Hold the reins',.48,.53,'work'),
  action('call','Signal from the refuge',.25,.39,'work'),
  action('ore','Sort the iron',.57,.47,'work','manipulation'),
  action('line','Rig a rope for the ferry',.48,.55,'work','manipulation'),
  action('watch','Watch the road',.34,.61,'work'),
  action('push','Press the attack',.74,.62,'work','moving'),
]);

export function specification(w,people,group){
  const ids=new Set(['eat','drink','stepout','rest','sleep']);
  for(const c of people){
    ids.add(c.job);
    if(c.kind)ids.add('push');
    if(c.job==='check')ids.add('drive');
    if(c.job==='ore'||c.job==='line')ids.add('call');
  }
  const work=Array.from(ids,id=>actions[id]);
  return {
    id:'valley-'+group,seed:w.seed,start:at(w.tick,w),
    host:{id:source.id,edition:'ensemble',schema:'1'},
    definitions:{
      actions:work,skills:work.filter(a=>a.demands.skill).map(({id,label})=>({id,label,domain:'motor'})),
      norms:[],marriageCustoms:[],skillTransfers:[],methods:[],routines:[],sources:[source],
      lexicon:{names:Object.fromEntries(people.map(p=>[p.id,p.name])),roles:{},prefer:'name',
        actions:Object.fromEntries(work.map(a=>[a.id,{base:a.label}]))},
      calendar:{id:'alder',epoch:{id:'epoch',simulationAt:0,dayIndex:0,msOfDay:0},dayMs:DAY,
        days:[0,1].map(dayIndex=>({dayIndex,start:dayIndex*DAY,windows:[]}))},
    },
    lifecycle:{kinPremises:[],kinScopes:[]},
    world:{revision:0,facts:[],hostState:null},
  };
}

export function author(w,c){
  const {id,name,age,sex,job}=c,time=at(w.tick,w),stranded=c.site&&w.halls[c.site]&&!w.halls[c.site].rescued;
  const vary=key=>roll(w.seed,id,'life:'+key);
  const profile=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,.26+.52*vary(k)]));
  const duty=stranded?'call':job;
  const role=[...new Set([job,duty,...(job==='check'?['drive']:c.kind?['push']:[])])];
  const purpose=stranded?[duty,job]:role;
  const traits=profile('honesty emotionality extraversion agreeableness conscientiousness openness');
  const values=profile('benevolence universalism tradition conformity security achievement power hedonism stimulation selfDirection');
  return {
    id,identity:{name,sex,birthAt:time-age*365.25*DAY},biography:[],
    origin:{kind:'authored',basis:{kind:'evidence',id:'cast:'+id},
      traits:{kind:'explicit-authoring',evidence:{kind:'evidence',id:'story:'+id}}},
    state:{
      traits,values,
      body:{
        satiety:(stranded?.22:.44)+.2*vary('food'),hydration:.53+.26*vary('water'),
        sleepPressure:(c.raid?.2:.12)+.2*vary('sleep'),sleepDebtHours:0,
        depletion:stranded?.12:0,exertion:c.raid?.32:.06,fitness:.5+.32*vary('fitness'),
        health:stranded?.83:1,pain:0,circadianPeakMs:16*HOUR,asleep:false,since:time,
        doze:{context:{posture:'upright',stimulation:.5},basis:{kind:'authored',author:source.id,at:time}},
        bladder:{fill:.16,pending:0},injuries:stranded?[{
          id:'refuge',part:id==='ferrin'?'shoulder':'hand',severity:.25,healRatePerDay:.06,
          affects:{manipulation:.18},since:time,
        }]:[],illnesses:[],exposures:[],
      },
      needs:{safety:stranded?.36:.76,belonging:.66,esteem:.57,autonomy:.62,competence:.6,leisure:.56,meaning:.51},
      skills:role.map(k=>({id:k,level:.54+.29*vary(k),practicedMs:480*HOUR,lastPracticed:time})),
      heldNorms:[],beliefs:[],consequences:[],sourceTrust:[],relationships:[],voices:[],
      context:{scarcity:{kind:'unobserved'},smoking:{kind:'unobserved'}},
      agenda:{
        exemptions:{traveling:{kind:'unobserved'},illnessSeverity:{kind:'unobserved'}},
        commitments:[{id:'shift:'+id,kind:'job',label:actions[job].label,actions:purpose,
          from:time,until:time+12*HOUR,completion:'end',importance:c.kind?.48:.63,recurEveryMs:DAY,exemptWhen:['illness']}],
        goals:[{id:'work:'+id,label:actions[job].label,serves:['security','competence'],progress:0,
          advancedBy:purpose.map(action=>({action,amount:.25})),importance:.57,baseImportance:.57,
          completionHalfLifeMs:6*HOUR}],precommitments:[],owed:[],
      },
      family:{contactCovered:[],aptitudes:{}},groups:[],reserve:{},
      retention:{trace:6,chronicleDays:32},habits:[],expectations:[],
      affect:{mood:{valence:stranded?-.13:0,arousal:.27},regulation:.4,emotions:[]},
      promptings:{reading:'none',responses:[]},review:{style:'accounting',atMsOfDay:21*HOUR},
      bonds:{courtships:[],marriages:[]},
    },
  };
}
