// The page of version 3: the path, what comes before and after a match, the squad, the daily, settings. The pitch and every
// touch on it belong to touch.js, the steps and their order to path.js, the rules to v3.js. The first season is classic.html.
import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { isPauseKey, onControl } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { dayShare } from '../kit/share.js';
import { siteOf } from '../kit/daycard.js';
import { squad, start, setPuzzle, play, swap, HEARTS, IDS } from './v3.js';
import * as path from './path.js';
import { playScreen, story, tell } from './touch.js';
import { words as pitchWords } from './touch-words.js';
import { person, captain, ball, cup } from './coach-figures.js';
import { makeSave, oldClub, stateOf, KEY, CUPS } from './save.js';
import { tables } from './coach-words.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const hide = (id, on) => { $(id).hidden = Boolean(on); };
const el = (tag, content, cls) => { const e = document.createElement(tag); if (content !== undefined) e.textContent = content; if (cls) e.className = cls; return e; };
const drawn = (html, cls) => { const e = el('span', undefined, cls); e.innerHTML = html; return e; };
const query = new URLSearchParams(location.search), auto = query.get('auto') === '1';
const { STEPS, CHAPTERS } = path;
const { t, lang, setLang, apply } = words(tables);
playZoom({ surface:'#pitch' });
// version 5: rules version 3. Nothing is recorded before the notice on the path has been shown (kit/lab.js).
const rec = auto ? null : lab('substitute', { lang, version:'5', notice:'a' });
rec?.notice($('notice'));
rec?.toggle($('record'));
hubLink('#more', { lang });

const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full';
const set = settings('substitute', { sound:{ values:['on','off'], def:'on' }, motion:{ values:['full','still'], def:calmly, live:true }, pace:{ values:['calm','quick'], def:'calm' } }, { rec });
const save = makeSave(path, { off:auto, onStuck:() => warn('storage') });
const old = auto ? null : oldClub();
function warn(key) { text('warning', key ? t(key) : ''); hide('warning', !key); }

const say = x => typeof x === 'string' ? x : x?.[lang()] ?? x?.en ?? '';      // {en,tr} from path.js
const stepOf = id => STEPS.find(s => s.id === id), chapterOf = id => CHAPTERS.find(c => c.steps.includes(id)), nameOf = id => squad[id].name;
const numberOf = chapter => CHAPTERS.indexOf(chapter) + 1;
const isDone = id => save.data.p.done.includes(id), isPassed = id => save.data.p.passed.includes(id);
const nextId = () => { const n = path.nextStep(save.data.p); return typeof n === 'string' ? n : n?.id ?? null; };
const joinStep = id => STEPS.find(s => s.joins === id);
const firstDaily = () => CHAPTERS[1].steps.at(-1);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const live = (tag, id, content, on) => { const b = el(tag, content); b.id = id; b.onclick = on; return b; };

// ----- which page is showing -----
let screen = '', from = 'path', run = null, view = null, ended = null, asked = 0;
const pages = ['path','chapter','before','play','pause','end','squad','how','settings'];
const heads = { path:'title', chapter:'chapterTitle', before:'beforeTitle', pause:'pauseTitle', end:'outcome', squad:'squadTitle', how:'howTitle', settings:'settingsTitle' };
const show = screens(pages, page => {
  const moved = screen && screen !== page;
  screen = document.body.dataset.screen = page;
  if (!moved) return;
  window.scrollTo(0, 0);
  if (heads[page]) $(heads[page]).focus({ preventScroll:true });
});
function words2() { apply(); document.title = t('title'); langLabel($('language'), lang()); document.body.classList.toggle('still', auto || set.get('motion') === 'still'); }
for (const b of document.querySelectorAll('.back')) b.onclick = () => back();
function back() {
  if (['how','settings'].includes(screen) && from === 'pause') return pause();
  drawPath();
}
const side = page => () => { from = screen; ({ how:drawHow, settings:drawSettings })[page](); };
$('howGo').onclick = $('howPause').onclick = side('how');
$('options').onclick = $('optionsPause').onclick = side('settings');
$('squadGo').onclick = () => drawSquad();
$('language').onclick = () => { setLang(targetOf(lang())); drawPath(); };
$('toPath').onclick = () => drawPath();

// ----- the path -----
const people = () => path.people(save.data.p);
function cast(host, list) { $(host).replaceChildren(...list); }
const who = (id, opts) => { const e = drawn(person(id, opts), 'who'); e.append(el('b', nameOf(id))); return e; };
function drawPath(note = '') {
  words2(); show('path'); save.sync();
  const d = save.data, next = nextId(), st = next && stepOf(next), ch = st && chapterOf(next), here = people(), joins = st?.joins ?? null;
  const team = IDS.filter(i => here.includes(i) && i !== joins).map(i => who(i, { mood:'calm' }));
  if (joins !== null) { const e = who(joins, { mood:'glad' }); e.classList.add('coming'); e.append(el('em', t('joinsHere', { name:nameOf(joins) }))); e.querySelector('b')?.remove(); team.push(e); }
  if (st?.kind === 'match' || !st) team.push(drawn(captain(st ? st.at.team : 5), 'who rival'));
  team.splice(Math.ceil(team.length / 2), 0, drawn(ball, 'kickball'));
  cast('cast', team);
  const open = next && d.open['step:' + next];
  text('goWhere', st ? `${t('chapterOf', { n:numberOf(ch), name:say(ch.name) })} · ${t('stepOf', { i:ch.steps.indexOf(next) + 1, n:ch.steps.length })}` : t('title'));
  text('goTitle', st ? titleOf(st) : t('allDone'));
  text('goWord', t(!st ? 'allDoneGo' : open ? 'inPlay' : d.p.done.length || d.p.passed.length ? 'goOn' : 'start'));
  $('go').onclick = () => st ? enter(next) : drawChapter(CHAPTERS.at(-1));
  hide('oldOpen', !old?.open);
  hide('momentGo', !d.moment);
  $('chapters').replaceChildren(...CHAPTERS.filter(c => !isLast(c) || path.isOpen(d.p, c.steps[0])).map((c, i) => row(c, i, next)));
  text('dailyNote', note || dailyNote());
  $('daily').setAttribute('aria-disabled', String(!dailyOpen()));
}
// The seventh chapter comes after the six and is listed once it is open. Its twelve steps are a number, not dots.
const isLast = c => c.id === 'again';
const titleOf = st => st.kind === 'match' ? say(st.title) || say(chapterOf(st.id).name) : say(st.title);
const markOf = (id, next) => isDone(id) ? 'done' : isPassed(id) ? 'passed' : id === next ? 'now' : path.isOpen(save.data.p, id) ? 'open' : 'shut';
const markWord = { done:'done', passed:'passed', now:'nowOpen', open:'nowOpen', shut:'shut' };
function row(c, i, next) {
  const li = el('li'), b = live('button', 'chapter-' + c.id, undefined, () => drawChapter(c)), marks = c.steps.map(id => markOf(id, next));
  const beaten = c.steps.every(id => isDone(id) || isPassed(id)), coming = c.steps.map(id => stepOf(id).joins).filter(x => x !== null && x !== undefined);
  b.className = 'band' + (beaten ? ' won' : marks.every(m => m === 'shut') ? ' far' : '');
  const name = el('span', undefined, 'name'); name.append(el('b', say(c.name)));
  if (old?.beaten.includes(c.id)) { const s = el('small', '★'); s.title = t('oldWon'); name.append(s); }
  const dots = el('span', undefined, 'dots');
  if (isLast(c)) { dots.classList.add('count'); dots.textContent = t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }); }
  else dots.append(...dotsOf(c, marks));
  const heads = el('span', undefined, 'heads');
  for (const id of coming) heads.append(drawn(person(id, { headOnly:true, shade:!people().includes(id) }), 'face'));
  b.append(drawn(captain(c.team, { headOnly:true, mood:beaten ? 'low' : 'calm' }), 'face'), name, dots, heads);
  const joinText = coming.map(id => people().includes(id) ? '' : t('joinsHere', { name:nameOf(id) })).filter(Boolean);
  b.setAttribute('aria-label', [t('chapterOf', { n:i + 1, name:say(c.name) }), t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }), ...joinText].join('. '));
  li.append(b);
  return li;
}
const dotsOf = (c, marks) => c.steps.map((id, n) => stepOf(id).kind === 'match' ? drawn(ball, 'dot match ' + marks[n]) : el('i', marks[n] === 'done' ? '✓' : '', 'dot ' + marks[n]));
$('oldOpen').onclick = () => { location.href = classicUrl(); };
$('momentGo').onclick = () => openMoment();
const classicUrl = () => './classic.html' + (lang() === 'tr' ? '?lang=tr' : '');

let chapterAt = null;
function drawChapter(c) {
  chapterAt = c; words2(); show('chapter');
  const i = CHAPTERS.indexOf(c), next = nextId(), coming = c.steps.map(id => stepOf(id).joins).filter(x => x !== null && x !== undefined);
  text('chapterTitle', t('chapterOf', { n:i + 1, name:say(c.name) }));
  text('chapterAbout', say(c.about));
  cast('chapterCast', [...(isLast(c) ? [0,1,2,3,4,5] : [c.team]).map(n => drawn(captain(n), 'who rival')), ...coming.map(id => who(id, { shade:!people().includes(id) }))]);
  $('steps').replaceChildren(...c.steps.map((id, n) => {
    const st = stepOf(id), li = el('li'), mark = markOf(id, next), b = live('button', 'step-' + id, undefined, () => enter(id));
    b.className = 'step ' + mark; b.disabled = mark === 'shut';
    const nth = c.steps.slice(0, n + 1).filter(x => stepOf(x).kind === 'puzzle').length, words = el('span'); words.append(el('small', st.kind === 'match' ? t('matchVs') : t('puzzle') + ' ' + nth), el('b', titleOf(st)));
    const more = [save.data.open['step:' + id] ? t('inPlay') : t(markWord[mark]), mark === 'shut' && st.joins !== null && st.joins !== undefined ? t('joinsHere', { name:nameOf(st.joins) }) : ''].filter(Boolean);
    b.append(st.kind === 'match' ? drawn(ball, 'dot match ' + mark) : el('i', mark === 'done' ? '✓' : String(nth), 'dot ' + mark), words, el('em', more.join('. ')));
    li.append(b);
    return li;
  }));
}

// ----- before a match -----
let plan = null;      // { id, on:[ids], talked }
const needsChoice = st => st.kind === 'match' && (st.choose > 0 || talksFor(st).length > 0);
const talksFor = st => st.id === nextId() ? path.talks(save.data.p) ?? [] : [];
function enter(id) {
  const st = stepOf(id), going = save.data.open['step:' + id];
  if (going) return resume(going);
  if (needsChoice(st)) return drawBefore(id);
  begin(id, null);
}
const seedOf = () => 1 + Math.floor(Math.random() * 1e9);
function drawBefore(id, same = false) {
  const st = stepOf(id), ch = chapterOf(id), must = st.must ?? [], here = people();
  if (!same || plan?.id !== id) {
    const size = 3, kept = save.data.lineup.filter(i => here.includes(i)), on = [...new Set([...must, ...kept, ...st.at.on, ...here])].filter(i => here.includes(i)).slice(0, size);
    plan = { id, on, talked:'', note:'' };
  }
  words2(); show('before');
  text('beforeTitle', titleOf(st));
  text('beforeAbout', say(st.line) || say(ch.about));
  cast('beforeCast', [drawn(captain(st.at.team), 'who rival')]);
  hide('who', !(st.choose > 0));
  const at = path.setup(save.data.p, id, { on:plan.on.slice().sort((a, b) => a - b), seed:1 });
  text('whoHelp', plan.note || (plan.on.length < 3 ? t('whoMore', { n:3 - plan.on.length }) : t('whoHelp')));
  $('five').replaceChildren(...here.slice().sort((a, b) => a - b).map(i => {
    const on = plan.on.includes(i), b = live('button', 'pick-' + i, undefined, () => pick(i, must));
    b.className = 'pick' + (on ? ' on' : ''); b.setAttribute('aria-pressed', String(on));
    b.append(drawn(person(i, { mood:at.hearts[i] ? 'calm' : 'low' }), 'who'), el('b', nameOf(i)), el('small', t(on ? 'starts' : 'bench')), hearts(at.hearts[i]));
    if (at.sore[i] >= 0) b.append(el('em', t('sore', { name:nameOf(at.sore[i]) })));
    b.setAttribute('aria-label', [nameOf(i), t(on ? 'starts' : 'bench'), t('hearts', { n:at.hearts[i] }), at.sore[i] >= 0 ? t('sore', { name:nameOf(at.sore[i]) }) : ''].filter(Boolean).join('. '));
    return b;
  }));
  drawTalks(st);
  $('kick').disabled = plan.on.length < 3;
  $('kick').onclick = () => { const on = plan.on.slice().sort((a, b) => a - b); if (st.choose > 0) save.update(d => { d.lineup = on; }); begin(id, on); };
}
const hearts = n => { const e = el('span', '♥'.repeat(n) + '♡'.repeat(HEARTS - n), 'hearts'); e.setAttribute('aria-hidden', 'true'); return e; };
function pick(i, must) {
  const on = plan.on.includes(i);
  plan.note = on && must.includes(i) ? t('mustStart', { name:nameOf(i) }) : !on && plan.on.length === 3 ? t('whoFull') : '';
  if (!plan.note) plan.on = on ? plan.on.filter(x => x !== i) : [...plan.on, i];
  redraw(() => drawBefore(plan.id, true));
}
// Redraws replace the pressed button; the focus goes to the new one.
function redraw(draw) { const id = document.activeElement?.id; draw(); if (id && document.activeElement?.id !== id) $(id)?.focus({ preventScroll:true }); }
function drawTalks(st) {
  const list = talksFor(st);
  hide('talk', !list.length && !plan.talked);
  text('talkHelp', plan.talked ? t('talked', { name:plan.talked }) : t('talkHelp'));
  $('talks').replaceChildren(...(plan.talked ? [] : list).map((k, n) => live('button', 'talk-' + n, t(k.t === 'settle' ? 'settle' : 'listen', { name:nameOf(k.id), other:k.other >= 0 ? nameOf(k.other) : '' }), () => {
    save.update(d => { d.p = path.talk(d.p, k); });
    rec?.event('talk', { with:k.id, how:k.t });
    plan.talked = nameOf(k.id);
    redraw(() => drawBefore(st.id, true));
  })));
}

// ----- playing -----
const screenOf = () => view ??= playScreen($('pitch'), { lang, setting:name => auto && name === 'sound' ? 'off' : set.get(name), onState, onEnd, onMenu:() => pause(), onEvent });
let film = false, thinking = 0;
function begin(id, on) {
  const going = save.sync().open['step:' + id]; if (going) return resume(going, 'moved');      // another tab began it meanwhile
  const st = stepOf(id), s = path.setup(save.data.p, id, { on:on ?? undefined, seed:seedOf() });
  openRun({ uid:uid(), slot:'step:' + id, kind:'step', step:id, tries:path.failed(save.data.p, id) + 1, from:s, moves:[] });
}
function resume(going, note = '') {
  let s;
  try { s = stateOf(going); } catch (error) { console.error(error); save.close(going); return drawPath(); }
  if (s.outcome) { save.close(going); return drawPath(); }     // already counted when its last play was made
  openRun(going, s, note);
}
function describe(r) {
  const st = r.step && stepOf(r.step), team = r.from.team;
  if (r.kind === 'daily') return { kind:r.from.puzzle ? 'puzzle' : 'match', title:t('daily'), goal:say(r.title), line:'', team, guide:null, hints:[], canBack:false };
  if (r.kind === 'moment') return { kind:'puzzle', title:t('yourMoment'), goal:t(r.aim === 'score' ? 'momentFindGoal' : 'momentStopGoal'), line:'', team, guide:null, hints:[], canBack:true };
  return { kind:st.kind, title:titleOf(st), goal:say(st.goal), line:say(st.line), team, guide:st.guide && !isDone(st.id) ? { ...st.guide, text:say(st.guide.text) } : null,
    hints:(st.hints ?? []).map(h => h.text ? { ...h, text:say(h.text) } : h), canBack:st.kind === 'puzzle' };
}
function openRun(r, s = r.from, note = '') {
  run = r; ended = null; film = false; warn(note);
  words2(); show('play');
  rec?.start({ ...set.snapshot(), mode:r.kind === 'step' ? stepOf(r.step).kind : r.kind, step:r.step ?? r.day, try:r.tries, rules:3, resumed:r.moves.length > 0 || undefined, turn:s.turn, from:slim(r.from), moves:r.moves.length ? r.moves : undefined });
  thinking = performance.now();
  const v = describe(r);
  if (r.moves.length) v.guide = null, v.hints = [];      // both are about the first play
  screenOf().open(s, v);
  if (r.kind === 'step' && stepOf(r.step).kind === 'puzzle' && r.tries > 2 && !r.moves.length) hint();
}
// What another run of the rules needs to rebuild the start: no arrows, no events.
const slim = s => { const { intent, events, acts, moves, end, args, ...rest } = s; return rest; };
const hintLevel = () => run?.kind === 'step' && stepOf(run.step).kind === 'puzzle' ? Math.min(stepOf(run.step).hints?.length ?? 0, Math.max(0, path.failed(save.data.p, run.step) - 1)) : 0;
function hint() { const n = hintLevel(); if (n && view.hint(n)) rec?.event('hint', { level:n }); }

// After every play, before its film: save first, so a reload during the film loses nothing.
function onState(s) {
  if (!run) return;
  const move = s.moves.at(-1), now = performance.now();
  if (s.moves.length > run.moves.length && move) rec?.event('play', { turn:s.turn - 1, sub:move.sub ?? null, calls:move.calls, acts:s.acts, events:s.events.map(e => e.t), goals:s.goals, ms:Math.round(now - thinking) });
  thinking = now;
  const how = save.keep(run, s.moves);
  if (how !== 'kept') return elsewhere(how);
  if (s.outcome) settle(s);
}
function elsewhere(how) {
  const there = save.data.open[run.slot];
  rec?.end('left', { turn:run.moves.length, tab:how });
  view.close(); run = null;
  if (how === 'moved' && there) return resume(there, 'moved');
  drawPath(t('over'));
}
// What touch.js tells about touches, holds and refusals goes to the recorder as it is; `back` also changes the saved match.
// `play`, `goal` and `hint` are left out: this page records those itself, with what came of them.
function onEvent(name, data) {
  if (!run) return;
  if (!['play','goal','hint'].includes(name)) rec?.event(name, data);
  if (name === 'back') { const how = save.keep(run, view.state().moves); if (how !== 'kept') elsewhere(how); }
}

// The result counts at once, on the play that brings it. The card comes after the film.
function settle(s) {
  const r = run, before = people(), was = { daily:dailyOpen() };
  let news = [], cups = [];
  const first = save.close(r);
  if (r.kind === 'step' && (first || s.outcome === 'won')) save.update(d => {
    const out = path.finish(d.p, r.step, s); d.p = out.p; news = out.news ?? [];
    if (s.outcome === 'won' && d.moment?.step === r.step) d.moment = null;
  });
  if (r.kind === 'daily') save.update(d => { d.days[r.day] ??= { goals:s.goals, outcome:s.outcome, marks:marksOf(r.from, s.moves) }; });
  cups = earned(r, s);
  if (cups.length) save.update(d => { cups = cups.filter(c => !d.cups.includes(c)); d.cups.push(...cups); });
  ended = { r, s, news, cups, joined:people().filter(i => !before.includes(i)), dailyNew:!was.daily && dailyOpen(), moment:null };
}
function states(from, moves) { let s = from; return moves.map(m => (s = play(s, m))); }
function marksOf(from, moves) { let g = from.goals; return states(from, moves).map(s => { const m = s.goals[0] > g[0] ? 'hit' : s.goals[1] > g[1] ? 'near' : 'miss'; g = s.goals; return m; }); }
function earned(r, s) {
  const out = [], all = states(r.from, s.moves), match = !r.from.puzzle;
  if (match && s.outcome === 'won') {
    if (s.goals[1] === r.from.goals[1]) out.push('clean');
    if (all.every((x, n) => x.acts.every((a, k) => a === s.moves[n].calls[k]))) out.push('agree');
  }
  if (match && s.goals[0] - r.from.goals[0] >= 4) out.push('four');
  if (match && all.some(x => x.events.some(e => e.t === 'mend'))) out.push('peace');
  if (r.kind === 'moment' && s.outcome === 'won') out.push('moment');
  if (r.kind === 'daily' && Object.values(save.data.days).filter(d => d.outcome === 'won').length >= 3) out.push('days');
  return out;
}

// ----- the pause card -----
function pause() {
  if (!run || ended) return;
  const s = view.state(), v = describe(run);
  words2(); show('pause'); asked = 0;
  text('pauseTitle', v.title); text('pauseGoal', v.goal);
  hide('hint', !hintLevel() || s.moves.length > 0);      // the hints are about the first play
  text('restart', t(v.kind === 'match' ? 'restartMatch' : 'restart'));
  hide('restart', run.kind === 'daily');
  hide('skip', !maySkip());
  hide('leave', false);
  $('restart').disabled = !s.moves.length;
}
const maySkip = () => run?.kind === 'step' && stepOf(run.step).kind === 'puzzle' && !isDone(run.step) && !isPassed(run.step) && path.failed(save.data.p, run.step) >= 3;
$('resume').onclick = () => { words2(); show('play'); view.refresh?.(); thinking = performance.now(); };
$('hint').onclick = () => { show('play'); hint(); };
$('leave').onclick = () => { rec?.end('left', { turn:view.state().turn }); view.close(); run = null; drawPath(); };
// A match thrown away asks once more; a puzzle does not.
$('restart').onclick = () => {
  if (!run.from.puzzle && !asked) { asked = 1; text('restart', t('leaveSure')); return; }
  const r = run; rec?.end('restart', { turn:view.state().turn }); save.close(r); again(r);
};
$('skip').onclick = () => skip();
function skip() {
  const r = run ?? ended.r;
  save.close(r);
  let news = [];
  const before = people();
  save.update(d => { const out = path.pass(d.p, r.step); d.p = out.p ?? out; news = out.news ?? []; });
  if (run && !ended?.told) rec?.end('skipped', { turn:view.state().turn, tries:r.tries }); else rec?.event('skipped', { step:r.step, tries:r.tries });
  view.close(); run = null;
  drawPath(people().filter(i => !before.includes(i)).map(i => t('joined', { name:nameOf(i) })).join(' '));
}
function again(r) {
  if (r.kind === 'step') return stepOf(r.step).kind === 'match' && needsChoice(stepOf(r.step)) ? (view.close(), run = null, drawBefore(r.step)) : begin(r.step, r.from.on);
  if (r.kind === 'moment') return openMoment();
  openDaily();
}
addEventListener('keydown', e => {
  if (!isPauseKey(e) || (e.key !== 'Escape' && onControl(e))) return;
  if (screen === 'play' && !ended) pause(); else if (screen === 'pause') $('resume').click(); else if (screen !== 'path' && screen !== 'end') back();
});

// ----- after a match or puzzle -----
function onEnd(s) {
  if (!ended || ended.told) return;
  ended.told = true;
  if (!s.puzzle || s.outcome === 'won') view.close();      // a lost puzzle can still go back one play
  const { r } = ended;
  // One position of a lost match that could have gone better. Offered once for each match until it is solved.
  if (r.kind === 'step' && !r.from.puzzle && s.outcome !== 'won') {
    let m = null;
    try { m = path.moment(s); } catch (error) { console.error(error); }
    if (m) { ended.moment = { uid:uid(), step:r.step, ...m }; save.update(d => { if (!(d.p.eased ?? []).includes(r.step)) d.moment = ended.moment; else ended.moment = null; }); }
    rec?.event('moment', { offered:Boolean(ended.moment), aim:ended.moment?.aim, turn:ended.moment?.turn });
  }
  if (r.kind === 'moment') rec?.event('moment', { solved:s.outcome === 'won' });
  rec?.end(s.outcome, { step:r.step ?? r.day, try:r.tries, turn:s.turn, goals:s.goals, hearts:s.hearts, subs:s.subs });
  drawEnd();
}
const newsText = n => n.text ? say(n.text) : n.t === 'opens' && !chapterOf(n.id).steps.includes(ended.r.step) ? t('opens', { title:say(chapterOf(n.id).name) }) : n.t === 'joins' || n.t === 'opens' ? '' : n.t === 'gift' ? t('giftNew', { text:t('gift' + n.gift[0].toUpperCase() + n.gift.slice(1)) }) : '';
function button(id, label, on) { hide(id, !label); if (label) { text(id, label); $(id).onclick = on; } }
const share = dayShare($('share'), () => shareWords(), { lang });
// A lost puzzle says what the last play brought, in the words the pitch used.
function lastPlay({ from }, s) {
  const b = [from, ...states(from, s.moves)].at(-2), x = story(swap(b, s.moves.at(-1).sub ?? null), s), T = pitchWords(lang());
  return tell(T, x, true) + (['theirs','cut','robbed','noline'].includes(x.key) ? ' ' + T.why[x.why](x.p < 0 ? '' : nameOf(x.p)) : '');
}
function drawEnd() {
  const { r, s, news, cups, joined, moment, dailyNew } = ended, won = s.outcome === 'won', st = r.step && stepOf(r.step), puzzle = Boolean(r.from.puzzle), next = nextId();
  words2(); show('end'); document.body.dataset.result = won ? 'won' : 'not';
  text('outcome', puzzle ? t(won ? 'solved' : 'notSolved') : t(s.outcome));
  text('score', puzzle ? '' : `${s.goals[0]} : ${s.goals[1]}`); hide('score', puzzle);
  text('report', won ? (r.kind === 'step' ? say(st.win) : '') : puzzle ? lastPlay(r, s) : r.kind === 'daily' ? '' : t(s.outcome === 'drew' ? 'drewNote' : 'lossFree') + (moment ? '' : ' ' + say(chapterOf(r.step).about)));
  const ch = r.kind === 'step' && chapterOf(r.step), dots = ch && !isLast(ch);
  hide('endDots', !dots); $('endDots').replaceChildren(...(dots ? dotsOf(ch, ch.steps.map(id => markOf(id, next))) : []));
  const team = joined.length ? joined.map(i => who(i, { mood:'glad' })) : s.on.map(i => who(i, { mood:won ? 'glad' : 'low' }));
  if (!puzzle) team.push(drawn(captain(r.from.team, { mood:won ? 'low' : 'glad' }), 'who rival'));
  cast('endCast', team);
  const lines = [...joined.map(i => t('joined', { name:nameOf(i) })), ...news.map(newsText).filter(Boolean), ...(dailyNew ? [t('dailyOpen')] : []), ...cups.map(c => t('newCup', { text:t('cup_' + c) })), ...(won && r.kind === 'step' && !next ? [t('pathDone')] : [])];
  $('news').replaceChildren(...[...new Set(lines)].map(x => el('li', x)));
  hide('moment', !moment); if (moment) text('momentText', `${t(moment.aim === 'score' ? 'momentFind' : 'momentStop', { n:moment.turn })} ${t('momentPays')}`);
  hide('toPath', false); hide('gift', true); button('third', ''); button('second', ''); share.show(r.kind === 'daily');
  tomorrow($('tomorrow'), { on:r.kind === 'daily', zone:'utc', day:r.day, lang });
  const replay = t(puzzle ? 'tryAgain' : 'playAgain');
  if (r.kind === 'moment') {
    if (won) return giveHeart(r);
    button('next', t('backOne'), backOne); button('second', replay, () => again(r)); button('third', t('momentSkip'), () => { dropMoment(r); enter(r.step); });
  } else if (r.kind === 'daily') { button('next', replay, () => again(r)); }
  else if (won) {
    button('next', next ? t('next', { title:titleOf(stepOf(next)) }) : t('toPath'), () => next ? enter(next) : drawPath());
    button('second', next === r.step ? '' : t('playAgain'), () => enter(r.step));
  } else if (puzzle) {
    button('next', t('backOne'), backOne); button('second', replay, () => again(r));
    button('third', maySkip() ? t('skip') : hintLevel() ? t('hint') : '', () => maySkip() ? skip() : (again(r), hint()));
  } else if (moment) { button('next', t('solveIt'), openMoment); button('second', replay, () => again(r)); }
  else button('next', replay, () => again(r));
}
// Back from the card of a puzzle: the last play is taken back and the puzzle goes on.
function backOne() {
  const r = ended.r;
  Object.assign(r, { uid:uid(), rev:undefined, at:0 }); ended = null; run = r;
  words2(); show('play');
  rec?.start({ ...set.snapshot(), mode:r.kind === 'step' ? 'puzzle' : r.kind, step:r.step, try:r.tries, rules:3, back:true, from:slim(r.from), moves:r.moves });
  if (!view.back()) screenOf().open(stateOf({ ...r, moves:r.moves.slice(0, -1) }), { ...describe(r), guide:null, hints:[] });      // after a reload the pitch has nothing to go back to
  save.keep(run, view.state().moves); thinking = performance.now();
}

// ----- your moment -----
function openMoment() {
  const m = save.sync().moment, r = ended?.r.kind === 'moment' ? ended.r : null;
  if (!m) return drawPath();
  if (save.data.open.moment?.uid && !r) return resume(save.data.open.moment);
  openRun({ uid:uid(), slot:'moment', kind:'moment', step:m.step, aim:m.aim, turn:m.turn, tries:(r?.tries ?? 0) + 1, from:m.state, moves:[] });
}
function dropMoment() { save.update(d => { if (d.moment) d.over.push(d.moment.uid); d.moment = null; }); }
function giveHeart(r) {
  // The heart is given before the card is left: on the path the moment would wait as if it were not solved.
  hide('gift', false); button('next', ''); button('second', ''); hide('toPath', true);
  $('gifts').replaceChildren(...people().slice().sort((a, b) => a - b).map(i => {
    const b = live('button', 'gift-' + i, undefined, () => {
      let given = false;
      save.update(d => { if (!d.moment) return; d.p = path.easeWith(d.p, d.moment.step, i); d.over.push(d.moment.uid); d.moment = null; given = true; });
      rec?.event('moment', { given:i });
      hide('gift', true); hide('toPath', false); text('report', given ? t('momentGiven', { name:nameOf(i) }) : t('over'));
      button('second', ''); button('next', t('playAgain'), () => enter(r.step)); $('next').focus({ preventScroll:true });
    });
    b.className = 'pick'; b.append(drawn(person(i, { mood:'calm' }), 'who'), el('b', nameOf(i)));
    return b;
  }));
}

// ----- today's match -----
const dailyOpen = () => isDone(firstDaily()) || Boolean(old) || query.has('daily');
function dailyNote() {
  if (!dailyOpen()) return t('dailyShut', { name:say(CHAPTERS[1].name) });
  const today = save.data.days[utcDay()];
  return today ? t('dailyPlayed', { score:today.goals.join(' : ') }) : path.daily(utcDay()) ? '' : t('dailyClassic');
}
function openDaily() {
  const day = utcDay(), d = path.daily(day);
  if (!d) { location.href = classicUrl(); return; }
  const slot = 'daily:' + day, going = save.sync().open[slot];
  if (going) return resume(going);
  openRun({ uid:uid(), slot, kind:'daily', day, title:d.title, tries:save.data.days[day] ? 2 : 1, from:d.args.pos ? setPuzzle(d.args) : start(d.args), moves:[] });
}
$('daily').onclick = () => { if (dailyOpen()) openDaily(); else drawPath(); };
// The result and when the goals fell, not how: a friend can still play the same match.
const MARK = { hit:'🟦', near:'🟥', miss:'⬜' };
function shareWords() {
  const { r, s } = ended, first = save.data.days[r.day] ?? { goals:s.goals, outcome:s.outcome, marks:[] };
  return [t('shareTitle', { day:t.day(r.day) }), `${(first.marks ?? []).map(m => MARK[m] ?? '').join('')} ${first.goals.join('-')}`.trim(), `${siteOf(location.origin)}/substitute/?daily&src=friend`].join('\n');
}

// ----- squad, rules, settings -----
function drawSquad() {
  words2(); show('squad'); save.sync();
  const here = people(), id = STEPS.filter(s => s.kind === 'match').find(s => !isDone(s.id))?.id ?? STEPS.filter(s => s.kind === 'match').at(-1).id;
  let at = null; try { at = path.setup(save.data.p, id, { seed:1 }); } catch (error) { console.error(error); }
  const gifts = path.gifts(save.data.p);
  $('people').replaceChildren(...IDS.map(i => {
    const e = el('div', undefined, 'player' + (here.includes(i) ? '' : ' away')), body = el('div');
    body.append(el('b', nameOf(i)));
    if (!here.includes(i)) body.append(el('p', t('notYet', { n:joinStep(i) ? numberOf(chapterOf(joinStep(i).id)) : '' })));
    else {
      const h = hearts(at?.hearts[i] ?? 1); body.append(h, el('p', `${t('hearts', { n:at?.hearts[i] ?? 1 })} · ${t('legs', { n:squad[i].max })}`));
      body.append(el('p', pitchWords(lang()).about[i](gifts.includes(squad[i].gift))));      // the same words as on the pitch: what this one can and cannot do
      if (at?.sore[i] >= 0) body.append(el('p', t('sore', { name:nameOf(at.sore[i]) })));
    }
    e.append(drawn(person(i, { shade:!here.includes(i) }), 'who'), body);
    return e;
  }));
  const trophy = (on, words) => { const li = el('li', undefined, on ? 'on' : ''); li.append(drawn(cup(on)), el('span', words)); return li; };
  $('cups').replaceChildren(...CHAPTERS.map(c => trophy(c.steps.every(id => stepOf(id).kind !== 'match' || isDone(id)), isLast(c) ? t('beatAgain') : t('beat', { name:say(c.name) }))), ...CUPS.map(c => trophy(save.data.cups.includes(c), t('cup_' + c))));
  hide('oldRoom', !old);
  if (old) {
    const names = CHAPTERS.filter(c => old.beaten.includes(c.id)).map(c => say(c.name) + (old.stars.includes(c.id) ? ' ★' : ''));
    text('oldBeaten', names.length ? t('oldBeaten', { names:names.join(', ') }) : t('oldNone'));
    $('oldCups').replaceChildren(...old.cups.map(c => trophy(true, t(c))));
  }
  $('classic').href = classicUrl();
}
function drawHow() { words2(); show('how'); $('rules').replaceChildren(...[1,2,3,4,5].map(n => el('li', t('rule' + n)))); }
let panel = null;
function drawSettings() { words2(); show('settings'); panel ??= set.panel($('prefs'), { label:id => t('set_' + id), name:(id, v) => t(v), onChange:() => document.body.classList.toggle('still', set.get('motion') === 'still') }); panel(); }

// Another tab changed the save.
addEventListener('storage', e => {
  if (auto || e.key !== KEY) return;
  save.sync();
  if (screen === 'path') drawPath(); else if (screen === 'squad') drawSquad(); else if (screen === 'chapter') drawChapter(chapterAt);
  else if (run && !ended && ['play','pause'].includes(screen) && !view.busy()) {
    if (save.data.over.includes(run.uid)) elsewhere('over'); else if (save.data.open[run.slot]?.uid === run.uid && save.data.open[run.slot].rev !== run.rev) elsewhere('moved');
  }
});
addEventListener('pageshow', e => { if (e.persisted && screen === 'path') drawPath(); });

drawPath();
if (query.has('daily') && !auto) openDailyLink();
// A shared link shows the path with today's match ready, so the recording notice has been seen before anything starts.
function openDailyLink() { text('dailyNote', dailyNote() || t('dailyOpen')); $('daily').classList.add('call'); $('daily').focus({ preventScroll:true }); }
// ?auto=1 plays the first match by itself, without sound, save or record, for the phone check: body[data-auto] says how it ended.
if (auto) autoPlay();
async function autoPlay() {
  const { choose } = await import('./v3-bots.js');
  const id = STEPS.find(s => s.kind === 'match').id, frame = () => new Promise(done => requestAnimationFrame(done));
  let s, all = [], from;
  for (let seed = 1; seed < 20 && s?.outcome !== 'won'; seed++) { all = [s = from = path.setup(save.data.p, id, { seed })]; while (!s.outcome) all.push(s = play(s, choose(s))); await frame(); }
  openRun({ uid:'auto', slot:'step:' + id, kind:'step', step:id, tries:1, from, moves:[] });
  for (const x of all.slice(1)) { await frame(); view.open(x, describe(run)); }
  settle(s); onEnd(s);
  document.body.dataset.auto = s.outcome;
}
