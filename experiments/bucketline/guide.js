import { start, save, play, council, losses, burning, downwind, hottest, RUIN, SPREAD } from './sim.js';
import { advice, falling, goatOwner, landing } from './aims.js';
import { label, shown as names } from './words.js';

// A pre-guide save with a play history has already learnt the controls.
// A setting change or a look around the map is not play.
export function newcomer(d) {
  return !d.last && !d.campaignLast && !d.current && !d.dailyCurrent && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && !Object.keys(d.best).length &&
    !d.town.people.some(p=>p.last);
}

// Who still needs the guide on the first campaign fire. A daily has no guide
// of its own, so playing one teaches none of this.
const isDay=k=>/^\d{4}-/.test(k);
export function untaught(d) {
  return !(d.last && !d.last.day) && !d.campaignLast && !d.current && !d.dry?.fires.length &&
    !d.campaignCurrent?.moves.length && !Object.keys(d.fires).length && Object.keys(d.best).every(isDay);
}

// The first fire that still teaches this player, or none. Fire 2 is taught to
// someone whose first fire was, until they win it or skip.
export function taught(d,fireId) {
  const {step}=d.guidance??{};
  if (d.fires[fireId] || step==='done') return false;
  return fireId==='buckets' || fireId==='pasture' && d.paced===true && step==='evening';
}

// The first fire brings in one readout at a time, in the order they are told.
// Each test holds before the readout can change what the player should do.
const parted={
  lost:s=>losses(s)>0 || play(s,[]).heat.includes(RUIN),
  spread:s=>s.heat.some(h=>burning(h) && h>=SPREAD) || s.heat.filter(h=>burning(h) && h>=SPREAD-1).length>1,
  trust:s=>s.heat.some(h=>burning(h) && h>=SPREAD) || s.trust.filter(n=>n===3).length>1,
  energy:s=>s.energy.some(n=>n<=2),
  embers:(s,asked)=>s.turn>0 || asked || s.sparks[0].length>0,
};
// Fire 2 opens with what fire 1 ended with. The wind shows from the start,
// because the hottest roof can spread at once. Its sentence follows the goat's.
const refuses=s=>s.favours.find(i=>{ const r=council(s,hottest(s))[i]; return r.action!==r.plan && r.action!=='rescue'; });
const favourDue=s=>s.favours?.length>0 && (refuses(s)!==undefined || s.turn>=4);
const second={
  lost:parted.lost,
  goat:s=>s.goat>=0,
  spread:()=>true,
  favour:favourDue,
  // Fire 1 explained the hearts. They come back, without a sentence, when
  // trust has moved or a favour would cost it. main.js also shows them once
  // someone who is asked refuses for lack of trust.
  trust:s=>s.trust.some((n,i)=>n!==start(save({...s,moves:[]})).trust[i]) || favourDue(s),
};
const lessons={
  buckets:{parts:parted,open:[],silent:[]},
  pasture:{parts:second,open:['embers','energy'],silent:['trust']},
};
// What the guided fires say about a part when it comes in.
export function newsText(t,part,s) {
  const i=part==='favour'?refuses(s) ?? s.favours[0]:goatOwner(s);
  return label(t,'new',part,{name:names[i],own:t('own'+i)});
}
// Rebuilt from the orders, so a reload keeps the stage and the save needs no
// new field. One sentence a turn. The rest wait their turn.
export function stages(final,asked) {
  let s=start(save(final)), news;
  const {parts,open,silent}=lessons[final.fireId];
  const shown=new Set(open), due=new Set(), order=Object.keys(parts);
  let waiting=[];
  for (let k=0;;k++) {
    const move=final.moves[k];
    for (const part of order) if (!due.has(part) && parts[part](s,move?move.length>0:asked)) {
      due.add(part);
      shown.add(part);
      if (!silent.includes(part)) waiting.push(part);
    }
    // A favour already used needs no sentence.
    if (!s.favours?.length) waiting=waiting.filter(part=>part!=='favour');
    waiting.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
    news=waiting.shift();
    if (!s.heat.some(burning)) shown.add('falls');
    if (!move) return {shown,news};
    s=play(s,move);
  }
}

// What the village shows. Someone whose first fire was on this build meets one
// new part per campaign win. Everyone else, and any part already used, stays.
export function parts(d) {
  const wins=Object.keys(d.fires).length;
  // An evening can only come from a fire, so that save is not a new one.
  const paced=d.paced===true || (newcomer(d) && !d.town.evenings);
  const badges=d.ledger.goals.length+d.ledger.pending.length;
  const opened=Array.isArray(d.guidance?.seen) && d.guidance.seen.includes('ledger');
  const from=(n,used)=>!paced || wins>=n || Boolean(used);
  return {
    trust:from(2),
    works:from(2,d.town.works.length || d.town.drill || d.ledger.workWins.length),
    // A badge can come with any win, a daily's too. Show where it went.
    ledger:from(3,badges),
    early:paced && wins<3 && badges>0 && !opened,
    watch:from(4),
    dry:from(5,d.dry || d.ledger.dryBest),
    // Not again when a badge brought the ledger early and it has been opened.
    fresh:paced && !(wins===3 && opened) ? {2:'newWorks',3:'newLedger',4:'newWatch',5:'newDry'}[wins] : undefined,
  };
}

// Embers this turn, next turn or later. Say which.
export const when=(t,s,wait)=>t(['thisTurn','nextTurn'][wait]??'onTurn',{n:s.turn+wait+1});

// Draft steps last until the next order or pause. This keeps preview
// clicks out of the writer's revision sequence.
export function guide() {
  let step,seen,dirty=false;
  function begin(d) {
    const saved=d.guidance;
    step=['roof','pick','read','send','evening','done'].includes(saved?.step)
      ? saved.step : untaught(d)?'roof':'done';
    seen=new Set(Array.isArray(saved?.seen)?saved.seen:[]);
    // Save the first step too. A rest is play, so without this a reload
    // would take the player for someone who had already learnt the controls.
    dirty=!saved?.step && step==='roof';
  }
  function set(next) {
    if (next!==step) { step=next; dirty=true; }
  }
  function store(d) {
    if (!dirty) return false;
    d.guidance={step,seen:[...seen]};
    dirty=false;
    return true;
  }
  // Not while water or embers come first. One piece of advice at a time.
  const spareTip=s=>{
    if (step!=='evening' || seen.has('helpSpare') || !s.spare.some(Boolean)) return false;
    const {kind,goat,falls}=advice(s);
    return kind==='cool' && !goat && !falls;
  };
  const list=(t,homes)=>homes.map(i=>names[i]).join(t('and'));
  // Praise a pair that ends about as well as the advice (`ok`). Name who to change
  // when another pair at that roof does. Empty when that roof has none.
  function judge(s,post,pair,call,plan,t) {
    const {good}=advice(s), lost=falling(s,plan), ok=text=>({text,ok:true});
    const here=good.filter(o=>o.roof===post), shared=o=>pair.filter(i=>o.move.slice(1,3).includes(i)).length;
    if (here.some(o=>o.call===call && shared(o)===2)) {
      if (lost.length) return ok(t('guideLoses'));
      if (plan.actions.every(action=>!['dry','watchRoof'].includes(action))) return ok(t('guideGo'));
      if (plan.cool.some(Boolean)) return ok(t('guideSend'));
      return ok(plan.actions.includes('rescue')?t('guideFrees',{name:names[s.goat]}):t('guidePumps',{n:plan.water+plan.refill-s.water}));
    }
    if (!here.length) return {text:''};
    // Never send the player to someone whose arms are folded while two who
    // will carry do as well.
    const willing=o=>Number(o.plan.actions.every(action=>action==='line'));
    const best=[...here].sort((a,b)=>willing(b)-willing(a) || shared(b)-shared(a))[0], [a,b]=best.move.slice(1,3);
    const who=pair.includes(a)?b:a, out=pair.find(i=>i!==a && i!==b);
    const saved=lost.filter(i=>!falling(s,best.plan).includes(i));
    const change=[['guidePair',{a:names[a],b:names[b]}],
      [who===s.goat && best.freed?'guideSwapGoat':'guideSwap',{who:names[who],out:names[out]}],
      best.call===undefined?['guideKeep',{who:names[call]}]:['guideCall',{who:names[best.call]}]][shared(best)];
    return {text:(saved.length?t('guideFalls',{homes:list(t,saved)})+' ':'')+t(...change),
      falls:saved.length?t('guideFalls',{homes:list(t,saved)}):'', change:t(...change), swap:shared(best)===1?{who,out}:undefined};
  }
  // Whether the wind carries that fire to a dry roof this turn or next.
  const spreads=(s,i)=>[0,1].some(k=>{
    const to=downwind(i,s.wind[s.turn+k]);
    return to>=0 && s.heat[to]!==RUIN && !s.wet[to];
  });
  // What to do this turn, and the one reason for it.
  function tip(s,t) {
    const {kind,roof,goat,falls,call,good}=advice(s), n=s.heat[roof], name=names[roof];
    const say=(key,vars)=>t(key,{name,n,...vars})+(call===undefined?'':' '+t('byFavour'));
    if (kind==='own') return say(s.water<2?'guideWater':'guidePair',{a:names[good[0].move[1]],b:names[good[0].move[2]]});
    if (falls) return falls.includes(roof)?say('guideSave'):say('guideSaveFor',{homes:list(t,falls)});
    if (goat) return say('guideGoat',{name:names[s.goat],own:t('own'+roof)});
    if (kind==='cool') return say(n===s.heat[hottest(s)]?'guideNext':good[0].plan.cool[roof]>=n?'guideOut':spreads(s,roof)?'guideSpread':'guideCool');
    const next=landing(s), here=next.roofs.includes(roof);
    if (kind==='wet' && !here) return say('guideReach');
    return say({hold:'guideHold',wet:'guideWet',rest:'guideRest',tired:'guideTired'}[kind],
      {names:list(t,next.roofs),when:when(t,s,next.wait)});
  }
  function prompt(s,pair,speaker,replies,t,plan,post,call) {
    if (step==='done') return '';
    const {roof,falls}=advice(s);
    if (step==='read' && pair.length===2) return t('guideRead',{name:names[speaker]});
    if (plan) return judge(s,post,pair,call,plan,t).text || tip(s,t);
    // A home falls this turn and some order keeps it. Nothing comes before that.
    if (falls && !(step==='pick' && post===roof)) return tip(s,t);
    if (step==='roof' && s.heat.some(burning)) {
      const i=burning(s.heat[roof])?roof:hottest(s);
      return t('guideRoof',{name:names[i],n:s.heat[i]});
    }
    if (step==='pick') return t(replies.filter(r=>r.action===r.plan).length<2?'guideCounter':'guidePick');
    if (step!=='evening') return '';
    if (spareTip(s)) {
      const i=s.spare.findIndex(Boolean);
      return t(s.spare[i]>1?'helpSpare':'helpSpareLast',{name:names[i]});
    }
    return tip(s,t);
  }
  return {
    begin,store,prompt,judge,tip,
    get step(){ return step; },
    roof(){ if (step==='roof') set('pick'); },
    // A pause, reload, rest or changed roof drops the pair. Go back to picking.
    picked(ready){
      if (ready && (step==='pick' || step==='roof')) set('read');
      if (!ready && (step==='read' || step==='send')) set('pick');
    },
    read(){ if (step==='read') set('send'); },
    sent(s){
      if (spareTip(s)) { seen.add('helpSpare'); dirty=true; }
      if (step!=='done') set('evening');
    },
    skip(){ set('done'); },
  };
}
