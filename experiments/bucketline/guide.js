import { start, save, play, council, losses, burning, hottest, RUIN, SPREAD } from './sim.js';
import { advice, coolest, falling, goatOwner, landing } from './aims.js';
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
const refuses=s=>s.favours.find(i=>{ const r=council(s,hottest(s))[i]; return r.action!==r.plan; });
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
  // Praise a pair only when it does what the tip asked for.
  function judge(s,roof,pair,plan,t) {
    const now=plan.cool[roof], name=names[roof];
    if (now>=Math.min(s.heat[roof],7)) return t('guideSend');
    const {most,plain,call}=coolest(s,roof);
    if (now>=most) return t('guideBest',{name});
    const mine=coolest(s,roof,...pair);
    if (now>=plain || mine.most>plain) return t('guideCall',{who:names[mine.most>plain?mine.call:call],name});
    return t(now?'guideWeak':'guideMiss',{name});
  }
  function prompt(s,pair,speaker,replies,t,plan,post) {
    if (step==='done') return '';
    const {kind,roof,goat,falls,risk,call}=advice(s);
    const lost=plan && (falls || risk)?falling(s,plan):[];
    const list=homes=>homes.map(i=>names[i]).join(t('and'));
    // A home falls this turn and some order keeps it. Nothing comes before that.
    if (falls && step!=='read' && !(step==='pick' && post===roof && call===undefined)) {
      if (plan && !lost.length) return t('guideSend');
      if (plan && post===roof && call===undefined) return t('guideFalls',{homes:list(lost)});
      return t(falls.includes(roof)?'guideSave':'guideSaveFor',{name:names[roof],n:s.heat[roof],homes:list(falls)})+
        (call===undefined?'':' '+t('byFavour'));
    }
    if (risk && lost.length && step!=='read') return post===roof?t('guideFalls',{homes:list(lost)})
      :t(goat?'guideGoat':'guideNext',{name:names[goat?s.goat:roof],roof:names[roof],n:s.heat[roof]});
    if (step==='roof' && s.heat.some(burning)) {
      const i=hottest(s);
      return t('guideRoof',{name:names[i],n:s.heat[i]});
    }
    if (step==='pick' && pair.length<2)
      return t(replies.filter(r=>r.action===r.plan).length<2?'guideCounter':'guidePick');
    if (step==='read' && pair.length===2) return t('guideRead',{name:names[speaker]});
    if (step==='send' && plan) return judge(s,burning(s.heat[post])?post:hottest(s),pair,plan,t);
    if (step!=='evening') return '';
    if (goat) {
      const name=names[s.goat];
      if (!plan?.actions.includes('rescue')) return t('guideGoat',{name,roof:names[roof],n:s.heat[roof]});
      if (plan.cool[roof]) return t('guideGo');
      return t(coolest(s,roof,s.goat).most?'guideGoatAdd':'guideFrees',{name,roof:names[roof]});
    }
    if (!plan && spareTip(s)) {
      const i=s.spare.findIndex(Boolean);
      return t(s.spare[i]>1?'helpSpare':'helpSpareLast',{name:names[i]});
    }
    // Praise the pair only when both of them help.
    const both=(...jobs)=>plan.actions.every(action=>jobs.includes(action));
    if (plan && kind==='wet' && plan.cool[roof]) return t(both('line','screen')?'guideGo':'guideWets',{name:names[roof]});
    if (plan && kind==='water' && plan.water+plan.refill>s.water)
      return t(both('pump')?'guideGo':'guidePumps',{n:plan.water+plan.refill-s.water});
    if (kind==='water') return t(replies.some(r=>r.action==='pump')?'guideWater':'guideWaterRest');
    if (kind==='cool' && plan && post===roof) return judge(s,roof,pair,plan,t);
    const next=landing(s);
    return t({hold:'guideHold',wet:'guideWet',rest:'guideRest',cool:'guideNext'}[kind],{name:names[roof],n:s.heat[roof],
      names:list(next.roofs),when:when(t,s,next.wait)});
  }
  return {
    begin,store,prompt,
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
