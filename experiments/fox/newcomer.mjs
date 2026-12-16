import {unpack as unpackMoon} from './jobs/moon/rules.js';
// 60 Hz desktop. Read the moon from actual drawing commands. For the other
// guest jobs drive pointers from a parallel run of the same visible cues.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

import { page, trace, moonX, turn } from './harness.mjs';
import {key as saveKey,library} from './storage.js';
import { handFor, compare, prior } from './page-bot.mjs';
import { roster } from './test-roster.mjs';
import { follower } from './jobs/bird/players.js';
import { player } from './jobs/bite/hands.js';
import { words as W } from './text.js';
import {number} from './frame.js';
import { advice, view, liveUnit } from './sim.js';
import { mulberry32 } from '../kit/seed.js';
import { radius } from './jobs/moon/theatre.js';

export const clumsy={lag:36,noise:10,w:414,h:725,captions:true,nudge:38};
export const slow600={lag:36,noise:10,w:390,h:844};
export const confused={lag:36,noise:10,w:320,h:568,confused:true};
export const ordinary = { lag: 36, noise: 10, w: 1222, h: 883 };
export const strong = { lag: 10, noise: 1, w: 414, h: 774 };
export const critic={...strong,critic:true,w:1222,h:883};
const skilled=profile=>profile===strong || profile===critic;
const clock = (n) =>
  n == null ? '—' : Math.floor(n / 3600) + ':' + String(Math.floor(n / 60) % 60).padStart(2, '0');
export function moonHand(p, production, random, predict, profile) {
  const { lag, noise, w, h } = profile;
  // Track at ~7 Hz. In crossings project the last 200 ms of motion 225 ms ahead.
  const stride = skilled(profile) ? (production ? 6 : 5) : (production ? 12 : 9);
  let previous;
  let x = w / 2,
    from = x,
    to = x,
    k = 0,
    next = 0,
    lift = Infinity;
  const seen = [],
    knocks = [];
  p.event('down', x);
  return () => {
    if(p.get('stage').dataset.wait){
      p.event('up',x);p.event('down',x);
    }
    if (profile.confused && k===37 && !p.confused) {
      p.confused=true;
      p.event('up',x);p.frame();return false;
    }
    if(!p.get('card').hidden){p.event('up',x);return false;}
    if (k === lift || p.get('stage').dataset.hold==='drop') {
      p.event('up', x);
      p.frame();
      if(p.get('stage').dataset.wait==='lift'){
        lift=k+lag;
        k++;
        return true;
      }
      return false;
    }
    if (k === next + lag) {
      from = x;
      const target = seen.shift();
      to =
        target +
        (production ? 1.125 * (target - (previous ?? target)) : 0) +
        (random() < 0.5 ? -noise : noise);
      next += stride;
      previous = target;
    }
    const u = ((Math.max(k - lag, 0) % stride) + 1) / stride;
    x = Math.max(11, Math.min(w - 11, Math.round(from + (to - from) * u * u * (3 - 2 * u))));
    p.event('move', x);
    if (k % stride === 0) {
      const ops = profile.captions ? (p.frame(),[]) : trace(p.frame);
      const ring = ops.find(([op, , , r]) => op === 'arc' && Math.abs(r - radius(w, h) * 1.56) < 0.001);
      if(!p.get('card').hidden){p.event('up',x);return false;}
      if (!profile.captions) assert.ok(ring,'visible target');
      const tip=p.get('tip');
      const line=production && !tip.hidden ? tip.textContent : p.get('line').textContent;
      seen.push(profile.captions ?
        x + (line===W.right ? profile.nudge : line===W.left ? -profile.nudge : 0) : x + ring[1] - moonX(ops));
    } else p.frame();
    k++;
    if (knocks.length < 3 && p.get('line').textContent === W.count[knocks.length]) {
      knocks.push(k);
      if (predict && knocks.length === 2) lift = Math.max(k + lag, 2 * k - knocks[0] + (skilled(profile) ? 5 : 0));
      if (!predict && knocks.length === 3) lift = k + lag;
    }
    return true;
  };
}
export async function newcomer(verbose = false, seed = 12, profile = ordinary, guided = false, duration = guided ? 10 : 45, onReset, firstRead = 0) {
  const { lag, noise, w, h } = profile;

  const p = await page(w,h,undefined,'',false,guided?'watch':true),
    { get, click, frame, state, event } = p;
  const stage=get('stage');
  const gates={bird:'bird',bite:'bite',lamp:'lamp',tour:'tourChoice',school:'class',encore:'forecast',open:'open',
    trick:'trick',spools:'reels',challenge:'hard'};
  function visible(id){
    if(gates[id])return stage.dataset.met.split(' ').includes(gates[id]);
    if(id==='perform'||id==='retake')return !get('landing').hidden && !get(id==='perform'?'playNext':'moonTale').disabled;
    return !get(id).hidden;
  }
  function ready(id){
    if(!visible(id))return false;
    if(['tour','school','encore'].includes(id))return get('curtain').dataset[id]==='yes';
    if(id==='open')return !get('open').disabled;
    if(gates[id])return true;
    return get(id).dataset.ready==='yes';
  }
  const look = mulberry32(seed),
    random = mulberry32(seed ^ 139);
  const delay = () => Math.round((profile===critic ? 2 + 2*look() : skilled(profile) ? 0.75 + 0.5 * look() : 4 + 4 * look()) * 60);
  const times = {},
    receipts = [],
    scores = [],
    careful = [],
    gear = ['wicks', 'cloth', 'seats'];
  let t = 0,
    gap = 0,
    wait = 0,
    idle = 0,
    earned = 0,
    retry = false,
    retaken = false,
    triedTrick = false;
  let outcome,
    endTime,
    hand,
    guest,
    last = '',
    next = 0,
    opening,
    paid = true,
    sampled = -1,
    best = 0;
  let activeShare,
    improved = false;
  const log = (...a) => {
    if (verbose) console.log(clock(t), ...a);
  };
  const sales=[], prices=[], market={peak:0,unaffordable:0,longest:0};
  let dry=0;
  function observeShop() {
    if (t>=54000 || !times.purchase || !visible('house') || get('stock').hidden || get('drawer').open)return;
    const prop=visible('house') && gear.filter(visible).sort((a,b)=>+get(a).dataset.cost-get(b).dataset.cost)[0];
    const offer=prop?get(prop):visible('wallet') && get('echo').dataset.cost?get('echo'):visible('progress')?get('nextProp'):null;
    assert.ok(offer && !offer.disabled,'no offer at '+clock(t)+' '+stage.dataset.scene);
    const {balance,cost,rate}=offer.dataset, n=Number(balance);
    const tag=get({wicks:'wickPrice',cloth:'clothPrice',seats:'seatPrice'}[prop]).textContent;
    assert.ok(+cost>0 && (tag===number(+cost) || n<+cost && /^affordable in /.test(tag)),'price '+tag+' '+cost+' at '+clock(t));
    market.peak=Math.max(market.peak,n);
    if(n>=+cost) dry=0;
    else {
      market.unaffordable=Math.max(market.unaffordable,n);
      market.longest=Math.max(market.longest,++dry);
      assert.equal(offer.dataset.ready,'');
      assert.equal(+offer.dataset.missing,+cost-n,'whole price less current balance');
    }
  }
  const tap = (id) => {
    gap = 0;
    log(id);
    const pill=['lightWick','hangCloth','addSeats'].indexOf(id);
    const item=id==='starterProp'?get(id).dataset.item:pill>=0?gear[pill]:gear.includes(id)?id:null;
    const prior=item && state().run.company.gear[item];
    const cost=item && view(state().run.company).shop[item].price;
    const before=onReset && ['reset','loft','open'].includes(id) && state().run.company;
    click(id);
    // Compare the quote with the commit itself. A prop clock can tick
    // between the end of a hold and the caller's next animation frame.
    if(before)onReset(before,library().load(JSON.parse(p.store.get(saveKey))).run.company);
    if(get('returnChart').open)click('closeChart');
    if (item && t<108000) {
      const c=state().run.company;
      assert.equal(c.gear[item],prior+1,'purchase did not land '+id);
      const price=Math.ceil(cost);
      prices.push(price);
      sales.push(clock(t)+' '+item+' '+c.gear[item]+' for '+price);
    }
  };
  function manage() {
    const { run } = state(),
      c = run.company;
    if (get('drawer').open && !get('ladder').hidden) {
      const target=p.target();
      if(profile===critic && target==='encore' && Number(get('rates').dataset.recovery)>=90)return tap('close');
      if(target==='tour')tap('loft');
      else if(!get(target==='school'?'classReset':'reset').disabled)tap('reset');
      else return tap('close');
      times[target]??=t;
      return;
    }
    if (view(c).unplaced) { gap=0;p.place();return; }
    if (run.page==='school')return tap('moon');
    if (ready('open') && !run.unlocked.includes('opening') && (!get('openingRow').hidden || get('climb').dataset.to==='open')){
      tap('open');times.opening=t;return;
    }
    for (const name of ['bird', 'bite', 'lamp']) {
      if (!times[name] && ready(name)) {
        tap(name);
        assert.ok(visible('paper') || stage.dataset.guest==='yes');
        times[name] = t;
        return;
      }
    }
    for (const id of ['school', 'tour', 'encore']) if ((!times[id] || profile===critic && id==='encore' && !c.tours && (firstRead?advice(c).best==='encore':get('curtain').dataset.worth==='yes')) && ready(id)) return tap(id);
    if (visible('trick') && !triedTrick) {
      if (run.job !== 1) return tap('moon');
      triedTrick = true;
      retry = false;
      return tap('trick');
    }
    if(run.page!=='stage')return tap('moon');
    // Finish the guided shopper's basket before switching on Auto.
    // Otherwise Auto can buy several levels between two manual receipts.
    if(c.encores && !c.auto.wicks && c.stars>=3 && run.triedTrick &&
      (!guided || !gear.some(ready)))return tap('propBuyer');
    if(ready('open') && !run.unlocked.includes('opening') && get('climb').dataset.to==='open'){
      tap('open');times.opening=t;return;
    }
    if (gear.filter(ready).length>=2) times.choice??=t;
    const shop=view(c).shop;
    // After the first bow weight a live echo by the actual share earned on stage.
    const value=key=>{
      const {gain,liveGain,price}=shop[key];
      const share=(c.personal??0)/Math.max(1,c.lifetime);
      return profile===critic && c.encores ? (gain*(1-share)+liveGain*share)/price : 1/price;
    };
    // Once hired, let Auto spend the next second's budget. Comparing
    // manual receipts across a dozen intervening levels is meaningless.
    const item = gear.filter(k=>ready(k) && (!c.auto[k]||c.paused[k])).sort((a,b)=>value(b)-value(a))[0];
    if (item) {times.purchase??=t;return tap(item);}
    // The guided player tries a show once the house points to it or
    // they have bought a wick. Never count browsing or an unaffordable tap.
    if (!visible('perform')) return;
    if (guided && !receipts.length && !c.gear.wicks &&
        get('playNext').textContent!==W.frame.show) return;
    if (!retaken && receipts.length && visible('retake')) {
      retaken = true;
      retry = false;
      return tap('retake');
    }
    // Sample once, then give new scenery another try. A bonus worth
    // less than passive receipts isn't an activity to fill the wait.
    const kinds = gear.slice(1).filter((k) => c.gear[k]).length;
    if (!paid && kinds <= sampled) return;
    sampled = kinds;
    if (run.job !== 1) return tap('moon');
    times.show ??= t;
    const levels=gear.reduce((sum,_,i)=>sum+Number((get('prop'+i).title||get('prop'+i).textContent).match(/\d+$/)?.[0]??0),0);
    const quoted=Number(get('playNext').dataset.detail.match(/\d[\d.,]*/)?.[0]?.replaceAll(',',''));
    const scale=/\dK/.test(get('playNext').dataset.detail)?1000:/\dM/.test(get('playNext').dataset.detail)?1e6:1;
    tap('perform');
    const openingRun = state().run;
    opening = { t, quoted:Number.isFinite(quoted)?(quoted+.5)*scale:openingRun.showOffer?.amount,lifetime: openingRun.company.lifetime, levels, company:openingRun.company };
    const v = view(openingRun.company);
    log('gross', Math.floor(c.school.gross), 'rate', v.perSecond.toFixed(2),'listeners',openingRun.company.listeners,'carry',openingRun.company.liveCarry,'rate',liveUnit(openingRun.company));
    for (const j of openingRun.company.jobs.filter((j) => j.take)){
      const ratio=compare(openingRun.company, roster.get(j.job), 1, prior(openingRun));
      if(ratio<5)log('careful',j.job,ratio,openingRun.company.gear,openingRun.company.lifetime);
      careful.push(ratio);
    }
  }
  function card() {
    if(visible('starterProp')){
      tap('starterProp');
      times.purchase??=t;
    }
    const { run, scene, result } = outcome;
    const mode = run.mode;
    const passed = result?.passed ?? scene?.top?.passed;
    if (run.job===1 && !run.unlocked.includes('copy')) {
      times.tale ??= t;
      if(run.rounds>1) times.again ??= t;
      if(run.watchers) times.watchers ??= t;
      if(run.unlocked.includes('counter')) times.counter ??= t;
      if(run.unlocked.includes('offer')) times.offer ??= t;
    }

    // The guided opener has no displayed score. Keep measuring the hand
    // internally for the motor benchmark, separate from the player's best.
    const score = run.change?.guided && scene?.top ? unpackMoon(scene.top).score :
      Number(get('verdict').textContent.match(/\d+/)?.[0]);
    log(run.job, mode, score, passed);
    if (run.job === 4 && passed) times['lamp_' + mode] ??= t;
    if (mode==='take' && run.job===1 && run.change.factor>run.change.oldFactor && run.change.training)improved=true;
    if(run.change?.guided && mode!=='learn' && !(!run.unlocked.includes('copy') && run.job===1)){
      paid=true;retry=false;tap('retry');
      if(mode==='production'){
        const start=state().run,company=start.company;
        opening={t,quoted:start.showOffer?.amount,lifetime:company.lifetime,company,levels:start.openingLevels};
      }
      return;
    }
    if (mode === 'production') {
      if(run.change.bill){
        const line=W.liveSum(run.receipt.bill);
        assert.equal(get('payout').textContent,W.paid(W.exact(run.change.liveEchoes))+(!run.change.showStar&&run.change.stars?W.frame.dot+W.stars(run.change.stars):''));
        if(run.change.showStar)assert.equal(get('showStar').textContent,W.starReason(run.change.showStar));
        const fields=line.match(/^(\d+) × (\d+) listeners?(?: \+ (\d+) for play)?(?: \+ (\d+) from (\d+) prop levels?)?(?: \+ (\d+) streak)?(?: \+ (\d+) faster)?(?: \+ (\d+) for score)? = (\d+) echo(?:es)?$/);
        assert.ok(fields && !get('payout').hidden,line);
        const [,each,count,play,gear,levels,streak,hard,band,total]=fields.map(x=>Number(x??0));
        assert.equal(count,run.change.beforeAudience);
        if(gear)assert.equal(levels,run.openingLevels);
        assert.equal(each*count+play+gear+streak+hard+band,total);
        if(band)assert.ok(total<=opening.quoted+1 && result.banked>0);
        assert.equal(total,run.change.liveEchoes);
        // Reprice the same play independently from the opening state.
        // The receipt rounds at wallet boundaries, so each marginal
        // credit can differ from its real-valued amount by <1 echo.
        const c=opening.company;
        assert.equal(count,c.listeners);
        if(gear)assert.equal(levels,opening.levels);
        const full=liveUnit(c);
        const bare=opening.levels ? Math.min(full,liveUnit({...c,gear:{wicks:0,cloth:0,seats:0},auto:{}})) : full;
        const time=Math.min(300,result.creditedSeconds??result.seconds);
        const points=run.change.points;
        const units=time*(4.45+2.65*points/(points+30));
        const earned=result.streak>=3 && c.jobs[0].rehearsal.bestStreak<3 ? 48*full : 0;
        const check=(n,x)=>assert.ok(Math.abs(n-x)<1.00001,JSON.stringify({n,x,line}));
        check(each*count+play,bare*units);
        check(gear,(full-bare)*units);
        check(streak,earned);
        check(hard,run.set.hard ? .35*(full*units+earned) : 0);
      }
      const bonus = run.change.burst;
      const waiting = run.company.lifetime - opening.lifetime - bonus;
      if (run.change.waiting !== undefined) {
        assert.ok(Math.abs(waiting - run.change.waiting) < 1e-6,JSON.stringify({t,waiting,opening,actual:run.change,lifetime:run.company.lifetime}));
        if (run.receipt) {
          const shown=run.change.liveEchoes+run.change.helperEchoes;
          assert.ok(Math.abs(shown-(waiting+bonus))<1.000001,'receipt reconciles to whole echoes');
        }
      }
      const ratio = bonus / waiting;
      paid = ratio >= 1;
      receipts.push({
        purchases:view(run.company).shop.wicks.max,
        ratio,
        hits: result.hits,
        total: result.attempts,
        bonus,
        waiting,
        seconds: (endTime - opening.t) / 60,
      });
      log(receipts.at(-1));
    } else if (mode !== 'learn') {
      if (mode === 'take') {
        scores.push([run.job, score, passed, t]);
        if (run.job === 1) best = Math.max(best, score);
      }
      if (!passed && !retry && visible('retry') && !(run.job===1 && !run.unlocked.includes('copy') && run.unlocked.includes('offer'))) {
        retry = true;
        return tap('retry');
      }
    }
    retry = false;
    // This walk plays one trick. Back keeps that policy when Next is offered.
    tap(mode==='trick' && visible('homeNow')?'homeNow':'go');
  }
  turn(p);
  const began=performance.now();
  tap('begin');
  t+=Math.round((performance.now()-began)*.06);
  frame();
  times.training=t;
  let reading=0,interrupted;
  const cards=[];
  const features=[], seen=new Set(), visibleFeatures=[],demos=[];
  // Independently sample the actual controls. The destination is part
  // of its ticket. It is reached only after accepting that ticket.
  const houseFeatures={bird:'bird',trick:'trick',auto:'buyer',tour:'tourChoice',school:'class',
    seats:'seats',spools:'reels',open:'open',challenge:'hard'};
  let lastFeature;
  while (t < duration * 3600) {
    if(get('scene').open){p.skipScene();continue;}
    if (profile===critic && visible('house') && !visible('paper')) {
      for (const [key,id] of Object.entries(houseFeatures)) if (!seen.has(id) && (key==='auto'?stage.dataset.met.split(' ').includes('buyer'):visible(key))) {
        seen.add(id);visibleFeatures.push([t,id]);
      }
    }
    const {feature,featureAt,demo}=stage.dataset;
    if(demo && demo!==demos.at(-1)?.[1]) demos.push([Number(stage.dataset.taughtAt),demo]);
    if (featureAt && featureAt!==lastFeature) {
      features.push([t,feature]);
      lastFeature=featureAt;
    }
    if(get('returnChart').open)click('closeChart');
    if(visible('paper') || visible('inspection')) {
      const id=visible('unfold')?get('unfold').dataset.page:stage.dataset.prompt;
      if (!reading) {
        if (visible('unfold')) { cards.push([t,id]); if (id==='counter') times.echo??=t; }
        const weight=get('unfold').dataset.weight;
        reading=!visible('unfold') ? lag : weight==='small'?120:skilled(profile)?90:weight==='large'?228:168;
        log('paper',id,reading);
      }
      if(!--reading) {
        if (id==='windows') opening={t,lifetime:state().run.company.lifetime};
        assert.ok(turn(p));
      }
      gap=0;
      frame();
      t++;
      continue;
    }
    observeShop();
    if (stage.dataset.scene==='replay' && visible('skip') && get('payoff').dataset.answer==='yes') {
      tap('skip');frame();t++;continue;
    }
    if(stage.dataset.example) {
      const example=stage.dataset.example;
      times[example+'Ticks']=(times[example+'Ticks']??0)+1;
      assert.ok(times[example+'Ticks']<=(example==='nan'?480:300));
      frame();t++;gap=0;continue;
    }
    const phase = stage.dataset.hold;
    const screen = visible('card')
      ? 'card'
      : visible('house')
        ? 'house'
        : stage.dataset.guest === 'yes'
          ? 'guest'
          : phase;
    if (last !== screen) {
      if (screen === 'card') {
        outcome = state();
        const {run}=outcome;
        if(run.job===1 && !run.unlocked.includes('copy')) {
          if (!times.result) cards.push([t,'result']);
          times.result ??= t;
          if(run.watchers) times.gather ??= t;
          if(run.unlocked.includes('counter')) times.echo ??= t;
          if(run.unlocked.includes('offer')) times.asks ??= t;
        }
        if (outcome.run.mode !== 'learn') earned += outcome.run.change?.burst ?? 0;
        endTime = t;
      }
      if (screen === 'house') times.copy ??= t;
      if (last==='card' && screen==='ready') times.retry ??= t;
      if (stage.dataset.scene==='replay') times.tries ??= t;
      if (screen === 'house' && improved) {
        assert.ok(state().run.change.factor>state().run.change.oldFactor);
        improved = false;
      }
      last = screen;
      next = t + Math.max(0,delay()-gap);
      if (screen==='ready' && (!times.result || stage.dataset.mode==='production')) next=t+lag;
      // For a paired control only, place the first press at the old
      // example's end. All ordinary runs press immediately after lag.
      if(screen==='ready' && t===times.show+1)next+=firstRead;
      if (screen !== 'guest') guest = null;
      if (screen === 'guest') {
        const save = state();
        const fn =
          save.run.job === 4 ? roster.get(4).bots[retry ? 'slowRetry' : 'slow600'] :
          save.run.job === 2
            ? follower(lag, (noise * 390) / w, retry ? 13 : skilled(profile) ? 5 : 0)
            : player(lag, noise, { early: 18, w, h });
        guest = handFor(save, w, h, event, fn);
      }
    }
    if (screen === 'house' && visible('perform') && get('playNext').textContent===W.frame.show)
      times.invite ??= t;
    if (times.copy && !times.counter && t % 60 === 0 && state().run.unlocked.includes('counter')) times.counter = t;
    if (t >= next && ['card', 'house'].includes(screen)) {
      if (screen === 'card') card();
      else manage();
      next = t + delay();
    } else if ((screen==='ready' || screen==='hold' && stage.dataset.mode==='production') && !hand && t>=next) {
      const { mode } = state().run;
      hand = moonHand(p, mode === 'production', random, mode !== 'learn' && !profile.captions, profile);
    }
    const busy = hand || (guest && t >= next);
    // The required 13-second debut is a performance, not a gap
    // between input opportunities. Check its duration separately.
    if(stage.dataset.scene==='replay' && !times.copy){
      times.debutTicks=(times.debutTicks??0)+1;
      assert.ok(times.debutTicks<=780);
      gap=0;
    }else if (!busy) {
      ++gap;
      if(gap>wait && t<108000) {wait=gap;if (gap>480 && gap%60===1)log('gap',screen,gap);}
      idle++;
    } else gap = 0;
    if (hand) {
      if (duration===60 && !interrupted && t>=58*3600 && t%120===0 && stage.dataset.mode==='production'){
        const sample=p.snapshot();
        const scene=state().scene;
        if(scene?.path?.length>150 && scene.credited>0)interrupted=sample;
      }
      if (!hand()) hand = null;
    } else {
      if (busy) guest();
      frame();
    }
    t++;
    if (t === duration * 3600) activeShare = earned / state().run.company.lifetime;
  }
  const minimum = Math.min(...receipts.map((r) => r.ratio));
  const good = Math.min(...careful);
  const { encore, bird, tour, bite, school } = times;
  const {result,gather,echo,purchase,asks,choice,invite,show,copy} = times;
  const unaided = scores.slice(1).filter(([job])=>job===1);
  const firstTen = scores.filter(([job,,,at])=>job===1 && at<36000);
  const taps=cards.filter(([at])=>at<54000);
  const spaced=taps.every(([at],i)=>!i || at-taps[i-1][0]>=3600) && taps.filter(([at])=>at<6000).length<=2;
  const pace = result<=50*60 && gather>result && gather<=75*60 && echo<=120*60 && purchase<=135*60 &&
    asks<=210*60 && choice<=240*60;
  const floor=gather<=100*60 && echo<=180*60 && asks<=360*60;
  if(profile===clumsy && duration>=10) {
    const mean=scores.slice(0,5).reduce((n,[,score])=>n+score,0)/5;
    assert.ok(mean>=12 && mean<=30,'caption-only hand '+mean);
  }
  // Preserve the prior 336 s control within the owner's 10% tolerance.
  // Its first five seconds of demonstration are no longer mandatory.
  const bow=profile===strong ? Math.abs(encore/(336*60)-1)<=.1 && bird-encore<=120 :
    encore>=420*60 && encore<=540*60 && bird-encore<=8*60+1;
  const ok = guided ? spaced && floor && (profile!==ordinary && profile!==strong ||
    pace && bow && wait<=20*60 && invite-copy<=5*60 && show-copy<=35*60 &&
    minimum>=1 && receipts.length>0 && (profile!==strong ||
      best>=88 && firstTen.every(([,score])=>score>=85 && score<=95) && receipts[0].hits>=7)) :
    wait <= 40 * 60 &&
    encore >= 6 * 3600 &&
    encore <= 11 * 3600 &&
    bird - encore <= 8 * 60 + 1 &&
    tour >= 14 * 3600 &&
    bite >= tour &&
    bite <= 24 * 3600 &&
    school <= 35 * 3600 &&
    activeShare > 0.5 &&
    receipts.length > 0 &&
    minimum >= 2.5 &&
    Number.isFinite(good) &&
    good >= 5 &&
    best >= 55 && best <= 80 && unaided.some(([,score])=>score>=55 && score<=70) &&
    times.lamp_learn < times.lamp_take && times.opening < t &&
    state().run.company.jobs.some(j => j.rehearsal.record > 0) &&
    [1, 2, 3, 4].every((n) => scores.some(([job, , passed]) => job === n && passed)) &&
    scores.slice(1).every(([job,score,passed],i)=>{
      const guided=job>1 && !scores.slice(0,i+1).some(([n])=>job===n);
      return !passed || (score>=55 && score<=(guided?90:job===4?80:70));
    });
  const row = {
    copy: clock(times.copy), counter: clock(times.counter), show: clock(times.show),
    wait: (wait / 60).toFixed(1) + 's',
    encore: clock(encore),
    bird: clock(bird),
    tour: clock(tour),
    bite: clock(bite),
    school: clock(school), opening: clock(times.opening), lamp: clock(times.lamp),
    learned: clock(times.lamp_learn), passed: clock(times.lamp_take),
    bonus: receipts.map((r) => r.ratio.toFixed(2)).join(' / '),
    careful: good.toFixed(2),
    takes: scores.map(([, s]) => s).join(' / '),
    check: ok ? 'PASS' : 'FAIL',
  };
  if(duration>=30) assert.ok(wait<=480,'first 30 minutes gap '+wait);
  if (guided && duration>=30 && [ordinary,strong].includes(profile)) {
    assert.ok(prices.length>=15 && prices.every((cost,i)=>!i || cost<=2.5*prices[i-1]),sales.join(', '));
    if (profile===strong) {
      const early=receipts.slice(0,3).map(r=>r.purchases);
      console.log('Strong · affordable after first three shows',early);
      assert.ok(early.every(n=>n>=2 && n<=4));
    }
  }
  if (guided && [ordinary,strong].includes(profile)) console.log(profile===strong?'Strong':'Newcomer','purchases through minute',Math.min(30,duration),sales.join(', '),market);
  if (profile===critic) console.log('First visible controls',visibleFeatures.map(([t,id])=>clock(t)+' '+id).join(', '));
  return { row, ok, receipts, scores, times, idle, activeShare, cards, sales, market,features,visibleFeatures,demos,interrupted,save:p.leave().get(p.key) };
}
export async function openingRuns() {
  const rows = [];
  for (const [name,profile] of Object.entries({newcomer:ordinary,strong,clumsy,slow600,confused})) {
    const {row,ok,times,cards} = await newcomer(false,12,profile,true,[ordinary,strong].includes(profile)?30:15);
    const path=['result','gather','echo','purchase','choice','asks','tries','copy','show','encore','bird'];
    const counts=Array.from({length:15},(_,m)=>cards.filter(([at])=>Math.floor(at/3600)===m).length);
    console.log(name, 'cards per minute',counts.join(' '), 'takes',row.takes);
    rows.push({player:name,...Object.fromEntries(path.map(k=>[k,clock(times[k])])),check:ok?'PASS':'FAIL'});
  }
  console.table(rows);
  assert.ok(rows.every(r => r.check === 'PASS'), 'guided first ten minutes');
}
export async function criticRun() {
  const {features,row,times,visibleFeatures}=await newcomer(false,12,critic,true,25);
  const first=Object.fromEntries(visibleFeatures.map(([t,id])=>[id,t]));
  assert.ok(first.seats<first.trick && first.trick<=first.bird && first.trick<first.buyer);
  assert.ok(first.bird<first.tourChoice && first.tourChoice<first.class);
  assert.ok(times.tour<=25*3600);
  console.log('Critic',row,'new elements',features.map(([t,id])=>clock(t)+' '+id).join(', '));
  return visibleFeatures;
}
export async function report(verbose = false) {
  const { row, ok, activeShare } = await newcomer(verbose);
  // Same driver against 57a4a1b3, recorded once. No git or browser needed to run this gate.
  const before = {
    wait: '255.7s',
    encore: '25:00',
    bird: '25:06',
    tour: '—',
    bite: '—',
    school: '—',
    bonus: '0.25 / 0.26 / 0.00',
    careful: '6.44',
    takes: '65 / 69 / 57',
    check: 'Historical miss',
  };
  console.table({ '0.2.1 recorded': before, '0.45.0 · 45 min': row });
  console.log('Extra echoes from play at 45 min', (activeShare * 100).toFixed(1) + '% of gross');
  assert.ok(ok, 'newcomer pacing and production pay');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  if (process.argv.includes('--ten')) await openingRuns();
  else await report(process.argv.includes('--trace'));

export async function tapBudget(){
  const {countTaps}=await import('./harness.mjs');
  let taps=0,closes=0;
  countTaps(el=>{
    taps++;
    if(['close','dismiss','shutShop','closeChart','closeBook','back','cancel'].includes(el.id) || el.textContent===W.close)closes++;
  });
  try {await newcomer(false,12,{...ordinary,w:414,h:725},false,30);}
  finally {countTaps(null);}
  console.log('30 minutes · Close',closes,'/',taps,(100*closes/taps).toFixed(1)+'%');
  assert.ok(taps>50 && closes*10<taps);
}
