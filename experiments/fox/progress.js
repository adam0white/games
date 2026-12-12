// Derive every gate from the company's current forecast, including the
// gross earned before a purchase. The wallet is never an unlock threshold.
import { takeFactor } from './sim.js';
import { jobs } from './econ.js';
import { words as W } from './text.js';

const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const compact = n => n < 10000 ? String(Math.floor(n)) : short.format(n);

const ratio = f => f.now.gain ? 1 : Math.min(1, f.now.amount / f.next.amount);
const remaining = f => compact(Math.max(0, Math.ceil(f.next.amount - f.now.amount)));

export function ladder(v, current, installed, run) {
  const played = Math.min(installed, Math.max(v.completed, run?.played ?? current));
  const gate = ['','forecast','tourChoice','class'][played] ?? 'school';
  const curtain = played < installed && (!run || run.unlocked.includes(gate));
  return jobs.slice(0,played+Number(curtain)).map(({ id, job, school, audience }, i) => {
    const name = W.stageNames[i];
    const rule = W.openingRule[i] ?? W.pupilsNeeded(school);
    const done = job <= v.completed;
    const open = job <= installed && job <= v.job && job <= v.completed + 1;
    const fraction = job <= v.job ? 1 : job > 4 ? Math.min(1, v.apprentices / school)
      : ratio(v.forecasts[v.jobs[i].requires]);
    if (job > played) {
      const condition = open ? W.nextCurtain : rule;
      return { job, id:'curtain', name:'', scale:'', title:condition, rule:condition,
        open:false, done:false, current:false, fraction, curtain:true };
    }
    return {
      job, name, id, done, open, current: current === job, fraction,
      scale: W.audiences[i],
      title: W.stageLine(job, name, audience.toLocaleString('en'), W.places[i]),
      rule: job > installed ? W.planned(rule) : open ? W.openJob(name) : rule,
    };
  });
}

export function goal(v, run, installed, ticket = '', { progress = 0, finished = false, hard = false } = {}) {
  const make = (line, fraction = 1, reset = '') => ({ line: W.goalLine(line), fraction, reset });
  const ready = Math.min(v.job, v.completed + 1, installed);
  if (run.book && !ticket && ready>run.played && !run.unlocked.includes(jobs[ready-1].id))
    return make(W.practiceNow);
  if (run.book && !ticket && v.schools && !run.unlocked.includes('pupils')) return make(W.practiceNow);
  if (run.book && !ticket && !run.unlocked.includes('production')) return make(W.noThread);
  const openings = v.jobs[run.job - 1].rehearsal.forecast;
  if (!ticket && run.played && run.screen === 'house' && ready > run.played)
    return make(W.newPart);
  if (!ticket && run.played && !v.schools && ready <= v.completed) {
    const target = !v.encores ? 'forecast' : !v.tours ? 'tourChoice' : 'class';
    if (!run.unlocked.includes(target))
      return make(run.job === 1 ? W.perform : W.playJob(W.stageNames[run.job - 1]));
  }
  if (run.teaching) return make(W.goalClass(W.stageNames[run.job - 1]));
  if (!ticket && run.screen !== 'replay' && run.mode === 'take' &&
      run.change && !run.copied?.includes(run.job) && run.job <= v.completed && run.screen !== 'house')
    return make(W.goalCopy(W.helpers[run.job - 1]));
  if (!ticket && ready > v.completed) {
    const name = W.stageNames[ready - 1];
    const learning = !finished && run.screen === 'play' && run.job === ready && run.mode === 'learn';
    return make(learning ? W.goalLearn(name) : W.goalTake(name), run.job === ready ? progress : 0);
  }
  if (!ticket && run.screen === 'house' && v.completed && !v.schools) {
    const reset = !v.encores ? 'encore' : !v.tours ? 'tour' : 'school';
    const forecast = v.forecasts[reset];
    if (!forecast.canReset) {
      const name = run.job === 1 ? hard ? W.hardShow : W.perform : W.playJob(W.rig[jobs[run.job - 1].id]);
      return make(W.playFor(name, W.goalTarget[reset]), ratio(forecast), reset);
    }
  }
  if (!ticket && v.schools) {
    const unplaced = v.apprentices - run.assignments.filter(Boolean).length;
    if (unplaced) return make(W.goalPupils(unplaced), 1 - unplaced / v.apprentices);
    if (run.played && !run.unlocked.includes('open')) return make(W.practiceNow);
    if (!run.unlocked.includes('opening') && !openings.canReset) {
      const first = v.jobs.find(j => j.rehearsal.forecast.canReset && j.job <= installed);
      if (first) return make(W.chooseOpening(W.stageNames[first.job - 1]));
    }
    if (run.unlocked.includes('opening') && !openings.canReset) {
      const next = jobs.find(j => j.school > v.apprentices && j.job <= installed);
      if (next && v.forecasts.school.canReset) return make(W.goalReady.school, 1, 'school');
      if (next && v.bookings) return make(W.pupilsOnly(next.school - v.apprentices), ratio(v.forecasts.school));
      if (!next) return make(W.goalKeep);
      return make(v.applause ? W.goalTour : W.goalEncore, ratio(v.applause ? v.forecasts.tour : v.forecasts.encore));
    }
  }
  const target = ticket || (!v.encores ? 'encore' : !v.tours ? 'tour' : !v.schools ? 'school' : 'open');
  const f = target === 'open' ? openings : v.forecasts[target];
  if (!f.ready) {
    if (target === 'tour' && !v.applause) return make(W.goalEncore, ratio(v.forecasts.encore), 'encore');
    if (target === 'school' && !v.bookings) return make(W.goalTour, ratio(v.forecasts.tour), 'tour');
    return make(W.goalTake(W.stageNames[ready - 1]), progress);
  }
  const action = target === 'encore' && v.encores ? W.goalEncore :
    target === 'tour' && v.tours ? W.goalTour : W.goalReady[target];
  const line = f.canReset ? action : target === 'open' ? W.needPoints(remaining(f)) :
    W.needEchoes(v[target + 's'] ? W[target] : W.goalTarget[target], remaining(f));
  return make(line, ratio(f), target);
}

export function returnLine(v, amount, installed, run) {
  if (run && !run.unlocked.includes('counter')) return W.sinceStart;
  if (run && amount<1) return W.sinceStart;
  if (run) return W.retold(Math.floor(Math.max(0,amount)).toLocaleString('en'));
  if (!v.completed) return W.sinceStart;
  const prop = ['wicks', 'cloth', 'seats'].find(k => v.shop[k].max && (k === 'wicks' || v.gear.wicks));
  const ready = ['school', 'tour', 'encore'].find(key => v.forecasts[key].canReset);
  const next = v.completed < Math.min(v.job, installed) ? W.stageNames[v.completed] :
    ready ? W[ready] : v.jobs.some(j => j.rehearsal.forecast.canReset) ? W.open :
    prop ? W[prop] : '';
  return W.since(compact(Math.max(0, amount)), next ? W.readyAgain(next) : W.canResume);
}

export function consequence(run, v, before, after) {
  const i = run.job - 1, helper = W.helpers[i];
  if (run.played && !v.jobs[i].take) return W.untouched(W.stageNames[i]);
  if (run.played && (run.job >= run.played || run.mode === 'production'))
    return run.mode === 'production' ? W.showResult(compact(run.change.points), W.rig[jobs[i].id]) :
      run.replaced ? W.different : W.unchanged;
  if (!after) return W.untouched(W.stageNames[i]);
  if (!run.replaced && run.mode === 'production') {
    const target = !v.encores ? W.encore : !v.tours ? W.tour : !v.schools ? W.school : W.open;
    return v.schools || !run.change.burst ? W.showResult(compact(run.change.points), W.open)
      : W.productionTarget(compact(run.change.burst), target);
  }
  if (!run.replaced) return W.stillUsing(helper, after.id, W.retainedNext[i]);
  const next = !i && before && before.value !== after.value ?
    W.breezeChange[Number(before.value < after.value)] : W.onStageNext[i];
  return W.copied(helper, takeFactor(i + 1, v.jobs[i].take).toFixed(2), next);
}
