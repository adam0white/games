// Evidence from the same run only. A hidden window is not play, and an
// open page by itself is not proof that somebody was reading or confused.
import { actionKey, screenKey, stepKey } from '../experiments/exile/frontier/signals.js';

const list = x => Array.isArray(x) ? x : [];
const add = (map, k) => map.set(k, (map.get(k) || 0) + 1);
const mins = ms => Math.round(ms / 6000) / 10;

function visibleClock(d) {
  if (!d.joined?.complete || d.truncated || !Array.isArray(d.trace) ||
      !Number.isSafeInteger(d.started) || !Number.isSafeInteger(d.ended)) return null;
  const length = d.ended - d.started;
  if (length < 0 || !Number.isSafeInteger(length)) return null;
  const edges = [];
  let hidden = false;
  for (const row of d.trace) {
    if (!Array.isArray(row)) return null;
    const [at, kind] = row;
    if (kind !== 'hide' && kind !== 'show') continue;
    if (!Number.isSafeInteger(at) || at > length) return null;
    // The recorder can attach input and visibility from before Start.
    if (at < 0 && !edges.length) { hidden = kind === 'hide'; continue; }
    if (at < (edges.at(-1)?.at ?? 0)) return null;
    edges.push({ at, hidden: kind === 'hide' });
  }
  let visible = 0, cursor = 0, edge = 0;
  return (at = length) => {
    if (!Number.isSafeInteger(at) || at < cursor || at > length) return null;
    while (edge < edges.length && edges[edge].at <= at) {
      if (!hidden) visible += edges[edge].at - cursor;
      cursor = edges[edge].at;
      hidden = edges[edge++].hidden;
    }
    if (!hidden) visible += at - cursor;
    cursor = at;
    return visible;
  };
}

// The kit samples animation callbacks while visible. These are browser
// intervals, not server ticks or proof the GPU presented every frame.
// Keep only complete ten-second samples with a single known renderer,
// no navigation or connection change, and no time spent hidden.
const pictures = ['unityReady', 'unityUnavailable', 'mapFallback'];
const interruptions = ['lostSeat','backIn','partyWaiting','partyMoving','autoLighter','autoSharper'];
const followed = ['pin','route','load','delivered','claimLesson','replayLesson','finishLesson','tradeMap','followNews'];
function fieldIntervals(d) {
  const clock = visibleClock(d);
  let display = d.start?.renderer;
  if (!clock || !['three','unity','map'].includes(display)) return [];
  const events = list(d.events).filter(e => e?.type === 'screen' ||
    e?.type === 'setting' && ['quality','display'].includes(e.data?.name) ||
    e?.type === 'step' && (pictures.includes(e.data?.step) || interruptions.includes(e.data?.step)));
  if (events.some((e,i) => !Number.isSafeInteger(e.t) || e.t < (events[i-1]?.t ?? 0))) return [];
  const windows = [];
  let index = 0, previous = 0, visible = 0, field = true, connected = true, waiting = false;
  for (const [at,kind,mid,tail,peak,n] of d.trace) {
    if (kind !== 'fps') continue;
    const elapsed = clock(at);
    if (elapsed === null) return [];
    const duration = at - previous;
    const steady = elapsed - visible === duration && duration >= 9500 && duration <= 11000;
    previous = at; visible = elapsed;
    let changed = false;
    while (index < events.length && events[index].t <= at) {
      const e = events[index++];
      changed = true;
      if (e.type === 'screen') field = e.data?.page === 'field';
      // Switching to Auto can still leave a failed 3D request on the map.
      // Wait for renderer evidence before attributing another interval.
      else if (e.type === 'setting') {
        if (e.data.name === 'display') display = e.data.to === 'map' ? 'map' : null;
      }
      else if (e.data.step === 'lostSeat') connected = false;
      else if (e.data.step === 'backIn') { connected = true; waiting = false; }
      else if (e.data.step === 'partyWaiting') waiting = true;
      else if (e.data.step === 'partyMoving') waiting = false;
      else if (pictures.includes(e.data.step)) display = e.data.step === 'unityReady' ? 'unity' : e.data.step === 'mapFallback' || display === 'map' ? 'map' : 'three';
    }
    if (!steady || changed || !field || !connected || waiting || !display || !Number.isSafeInteger(n) || n < 10) continue;
    if ([mid,tail,peak].every(Number.isFinite) && mid > 0 && mid <= tail && tail <= peak && peak <= 5000)
      windows.push({ display, mid, tail, peak });
  }
  return windows;
}

export function observePlay(d) {
  const events = list(d.events);
  const total = visibleClock(d)?.();
  // Older versions omit navigation. Keep that distinct from an observed
  // session where the player never opened a screen.
  const measured = d.start?.screens === 1;
  let clock = measured ? visibleClock(d) : null;
  const screens = new Map(), failures = new Map(), steps = new Map();
  let opened = null, visits = 0, menuTime = 0, accepted = 0, refused = 0;
  const close = at => {
    if (!opened) return;
    if (at === null) clock = null;
    if (clock) {
      const span = at - opened.at;
      menuTime += span;
      opened.row.ms += span;
      if (span < 2000 && !opened.used) opened.row.short++;
    }
    if (opened.used) opened.row.used++;
    opened = null;
  };
  for (const e of events) {
    const page = measured && e?.type === 'screen' && screenKey(e.data?.page);
    if (page) {
      if (opened?.page === page) continue;
      const at = clock ? clock(e.t ?? null) : null;
      if (at === null) clock = null;
      close(at);
      if (page !== 'field') {
        const row = screens.get(page) ?? { visits: 0, used: 0, short: 0, ms: 0, resumed: 0 };
        row.visits++;
        if(e.data.resumed===true)row.resumed++;
        visits++;
        screens.set(page, row);
        opened = { page, at, used: false, row };
      }
    } else if (e?.type === 'action') {
      accepted++;
      if (opened && actionKey(e.data?.kind)) opened.used = true;
    } else if (measured && e?.type === 'refused') {
      const key = actionKey(e.data?.kind);
      if (key) { add(failures, key); refused++; }
    } else if (measured && e?.type === 'step') {
      const key = stepKey(e.data?.step);
      if (key) {
        add(steps, key);
        if (opened && followed.includes(key)) opened.used = true;
      }
    }
  }
  close(clock ? clock() : null);
  const tracedErrors = list(d.trace).filter(e => Array.isArray(e) && e[1] === 'err').length;
  return {
    visibleMinutes: total == null ? '' : mins(total), menuMinutes: clock ? mins(menuTime) : '',
    visits: measured ? visits : '', refused: measured ? refused : '',
    actions: accepted, errors: tracedErrors + events.filter(e => e?.type === 'error' || e?.type === 'pageError').length,
    _reading: measured ? { screens, failures, steps, timed: !!clock, intervals: fieldIntervals(d) } : null,
  };
}

// The kit bounds events and the browser coalesces rapid repeats. Never
// declare success, intent, or the absence of a feature from an old record.
export function playReport(rows, table) {
  const current = rows.filter(r => r._reading);
  if (!current.length) return [];
  const screens = new Map(), failures = new Map(), steps = new Map();
  const group = (summary, source) => {
    for (const [k,n] of source) {
      const pair = summary.get(k) ?? [0, 0];
      pair[0]++; pair[1] += n;
      summary.set(k, pair);
    }
  };
  for (const { _reading: { screens: visits, failures: blocked, steps: progress, timed } } of current) {
    for (const [page,v] of visits) {
      const r = screens.get(page) ?? { runs: 0, opens: 0, returned: 0, use: 0, quick: 0, seen: 0, ms: 0, resumed: 0 };
      r.runs++; r.opens += v.visits; r.use += v.used;
      r.resumed += v.resumed;
      if (v.visits - v.resumed > 1) r.returned++;
      if (timed) { r.seen += v.visits; r.quick += v.short; r.ms += v.ms; }
      screens.set(page, r);
    }
    group(failures, blocked);
    group(steps, progress);
  }
  const out = ['\nNavigation · ' + current.length + ' measured runs',
    'Returning means opening the same screen again. Automatic returns after work count toward opens and time only once per visit and never trigger returning. Used means an accepted action or a follow-up such as setting a bearing.',
    'Short means under two visible seconds without a recorded follow-up. Only complete timed visits count there. Check the screen before inferring why.'];
  if (screens.size) out.push(table(['screen','runs','opens','returning runs','used','timed','short','visible s','automatic'],
    [...screens].sort((a,b) => b[1].runs - a[1].runs).map(([key, r]) =>
      [key, r.runs, r.opens, r.returned, r.use, r.seen, r.seen ? r.quick : '', r.seen ? Math.round(r.ms / 1000) : '', r.resumed])));
  for (const [label, data] of [['Refused actions', failures], ['Progress', steps]]) {
    if (data.size) out.push('\n' + label + ' · rapid repeats within two seconds count once',
      table(['step','runs','events'], [...data].map(([key, pair]) => [key, ...pair])));
  }
  const pace = new Map();
  for (const row of current) {
    const mode = row.mode || 'unknown';
    for (const {display,mid,tail,peak} of row._reading.intervals) {
      const key = mode + '/' + display;
      if (!pace.has(key)) pace.set(key,{mode, display, runs:new Set(), mids:[], tails:[], peak:0});
      const g = pace.get(key);
      g.runs.add(row); g.mids.push(mid); g.tails.push(tail); g.peak = Math.max(g.peak,peak);
    }
  }
  const median = xs => xs.sort((a,b)=>a-b)[xs.length>>1];
  if (pace.size) out.push('\nStable field intervals · browser animation callbacks in ms',
    'Ten-second windows with one renderer and no hidden time or menus. P50 and P95 are medians of window percentiles. Peak is the longest recorded callback interval.',
    table(['mode','renderer','runs','windows','P50','P95','peak'],[...pace.values()].map(g=>
      [g.mode,g.display,g.runs.size,g.mids.length,median(g.mids),median(g.tails),g.peak])));
  return out;
}
