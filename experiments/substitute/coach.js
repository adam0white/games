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
import { squad, start, setPuzzle, play, swap, orders, reply, HEARTS, IDS } from './v3.js';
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
const pages = ['path','chapter','meet','talk','before','play','pause','end','squad','how','settings'];
const heads = { path:'title', chapter:'chapterTitle', meet:'meetTitle', talk:'talkTitle', before:'beforeTitle', pause:'pauseTitle', end:'outcome', squad:'squadTitle', how:'howTitle', settings:'settingsTitle' };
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
  quiet = '';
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
  hide('momentGo', !d.moment);
  $('chapters').replaceChildren(...CHAPTERS.filter(c => !isLast(c) || path.isOpen(d.p, c.steps[0])).map((c, i) => row(c, i, next)));
  text('dailyNote', note || dailyNote());
  $('daily').setAttribute('aria-disabled', String(!dailyOpen() || !dailyBegun()));
  hide('dailyFrom', dailyBegun()); text('dailyFrom', dailyBegun() ? '' : t('dailyFrom', { day:firstDay() }));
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
  const dots = el('span', undefined, 'dots');
  if (isLast(c)) { dots.classList.add('count'); dots.textContent = t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }); }
  else { dots.classList.toggle('many', c.steps.length > 5); dots.append(...dotsOf(c, marks)); }
  const heads = el('span', undefined, 'heads');
  for (const id of coming) heads.append(drawn(person(id, { headOnly:true, shade:!people().includes(id) }), 'face'));
  b.append(drawn(captain(c.team, { headOnly:true, mood:beaten ? 'low' : 'calm' }), 'face'), name, dots, heads);
  const joinText = coming.map(id => people().includes(id) ? '' : t('joinsHere', { name:nameOf(id) })).filter(Boolean);
  b.setAttribute('aria-label', [t('chapterOf', { n:i + 1, name:say(c.name) }), t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }), ...joinText].join('. '));
  li.append(b);
  return li;
}
const dotsOf = (c, marks) => c.steps.map((id, n) => stepOf(id).kind === 'match' ? drawn(ball, 'dot match ' + marks[n]) : el('i', marks[n] === 'done' ? '✓' : '', 'dot ' + marks[n]));
$('momentGo').onclick = () => openMoment();
const classicUrl = () => './classic.html' + (lang() === 'tr' ? '?lang=tr' : '');

let chapterAt = null;
function drawChapter(c) {
  chapterAt = c; words2(); show('chapter');
  const i = CHAPTERS.indexOf(c), next = nextId(), coming = c.steps.map(id => stepOf(id).joins).filter(x => x !== null && x !== undefined);
  text('chapterTitle', t('chapterOf', { n:i + 1, name:say(c.name) }));
  text('chapterAbout', say(c.about)); text('chapterSay', t('cap_' + c.id));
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

// ----- somebody new: a player or an opponent, once, on a card of their own -----
// A player who joins after a puzzle is met on the card of that puzzle (drawEnd). Everybody else is met here, before the step opens.
const isMet = key => save.data.met.includes(key), meet = key => save.update(d => { if (!d.met.includes(key)) d.met.push(key); });
const newFor = id => { const c = chapterOf(id), st = stepOf(id); return id !== nextId() ? [] : [c.id, st.joins === null || st.joins === undefined ? '' : 'p' + st.joins].filter(k => k && !isMet(k)); };
const hello = i => t('hi' + i) + (save.data.p.sore?.[i] >= 0 && i === 1 ? ' ' + t('hiSore', { other:nameOf(save.data.p.sore[i]) }) : '');
function drawMeet(id, key) {
  const c = chapterOf(id), i = key[0] === 'p' && key.length === 2 ? +key[1] : -1;
  words2(); show('meet'); $('meet').className = $('meet').className.replace(' many', '') + (i < 0 && isLast(c) ? ' many' : '');
  text('meetWhere', t(i < 0 ? 'chapterNew' : 'playerNew'));
  cast('meetCast', i < 0 ? (isLast(c) ? [0,1,2,3,4,5] : [c.team]).map(n => drawn(captain(n), 'who rival')) : [drawn(person(i, { mood:'glad' }), 'who')]);
  text('meetSay', i < 0 ? t('cap_' + c.id) : hello(i));
  text('meetTitle', i < 0 ? t('chapterOf', { n:numberOf(c), name:say(c.name) }) : t('joined', { name:nameOf(i) }));
  text('meetAbout', i < 0 ? say(c.about) : '');
  $('meetGo').onclick = () => { meet(key); enter(id); };
}

// ----- before a match -----
let plan = null, quiet = '';      // { id, on:[ids], note }; quiet: the match for which the player wanted no talk
const needsChoice = st => st.kind === 'match' && st.choose > 0;
// What path.js offers, in one shape: { pick (what path.talk takes back), who, other, peace, lines (what they say, one after the other), gives }.
function talksFor(st) {
  if (st.kind !== 'match' || st.id !== nextId()) return [];
  return (path.talks(save.data.p) ?? []).map(k => {
    const who = k.who ?? k.id, sore = save.data.p.sore[who], peace = k.gives ? k.gives.peace >= 0 : k.t === 'settle', other = k.gives?.peace ?? (k.other >= 0 ? k.other : peace ? sore : -1), names = { name:nameOf(who), other:other >= 0 ? nameOf(other) : '' };
    return { pick:k, who, other, peace, lines:(k.lines ?? [k.says]).map(say).filter(Boolean), gives:t(peace ? 'givesPeace' : who === 2 && save.data.p.hearts[2] === 1 ? 'givesUp' : 'givesHeart', names) };
  });
}
function enter(id) {
  const st = stepOf(id), going = save.data.open['step:' + id], fresh = newFor(id);
  if (going) return resume(going);
  if (fresh.length) return drawMeet(id, fresh[0]);
  if (quiet !== id && talksFor(st).length) return drawTalk(id);
  if (needsChoice(st)) return drawBefore(id);
  begin(id, null);
}
// One player at a time, large and speaking. The small heads above are the others who want a word. The answer is the talk: the rest of the lines come after it.
function drawTalk(id, at = 0) {
  const list = talksFor(stepOf(id)), k = list[at] ?? list[0];
  words2(); show('talk');
  hide('talkFaces', list.length < 2); hide('talkSkip', false);
  $('talkFaces').replaceChildren(...list.map((x, n) => {
    const b = live('button', 'talk-' + n, undefined, () => redraw(() => drawTalk(id, n)));
    b.className = 'pick head' + (x === k ? ' on' : ''); b.setAttribute('aria-pressed', String(x === k));
    b.setAttribute('aria-label', nameOf(x.who) + (x.peace ? ', ' + t('sore', { name:nameOf(x.other) }) : ''));
    b.append(drawn(person(x.who, { headOnly:true, mood:x.peace ? 'low' : 'calm' }), 'face'), el('b', nameOf(x.who)), el('small', x.peace ? '✕ ' + nameOf(x.other) : '♥'));
    return b;
  }));
  const h = path.people(save.data.p).includes(k.who) ? save.data.p.hearts[k.who] : 0;
  const speaker = who(k.who, { mood:k.peace ? 'low' : 'calm' }); speaker.append(hearts(h));
  cast('talkCast', k.other >= 0 ? [speaker, who(k.other, { mood:'calm' })] : [speaker]);
  text('talkSay', k.lines[0] ?? t('saysPeace', { other:k.other >= 0 ? nameOf(k.other) : '' })); text('talkGives', k.gives); text('talkGo', t(k.peace ? 'talkPeace' : 'talkHear'));
  $('talkSkip').onclick = () => { quiet = id; enter(id); };
  $('talkGo').onclick = () => {
    let done = false;
    save.update(d => { const was = d.p.talk; d.p = path.talk(d.p, k.pick); done = was && !d.p.talk; });
    if (!done) return enter(id);      // another tab had the talk
    rec?.event('talk', { with:k.who, how:k.peace ? 'settle' : 'listen' });
    const glad = who(k.who, { mood:'glad' }), now = save.data.p.hearts[k.who]; glad.classList.add('pleased'); glad.append(hearts(now));
    cast('talkCast', k.other >= 0 ? [glad, who(k.other, { mood:'glad' })] : [glad]);
    text('talkGives', t(k.peace ? 'gotPeace' : 'gotHeart', { name:nameOf(k.who), other:k.other >= 0 ? nameOf(k.other) : '', n:now }));
    hide('talkFaces', true); hide('talkSkip', true);
    const rest = k.peace ? [t('thanksPeace', { other:nameOf(k.other) })] : [...k.lines.slice(1), t('thanks' + k.who)];
    const line = n => { text('talkSay', rest[n]); const last = n === rest.length - 1; text('talkGo', t(last ? 'talkNext' : 'talkMore')); $('talkGo').onclick = () => last ? enter(id) : line(n + 1); };
    line(0);
  };
}
function drawBefore(id, same = false) {
  const st = stepOf(id), ch = chapterOf(id), must = st.must ?? [], here = people();
  if (!same || plan?.id !== id) {
    const size = 3, kept = save.data.lineup.filter(i => here.includes(i)), on = [...new Set([...must, ...kept, ...st.at.on, ...here])].filter(i => here.includes(i)).slice(0, size);
    plan = { id, on, note:'' };
  }
  words2(); show('before');
  text('beforeTitle', titleOf(st));
  text('beforeAbout', say(st.line) || say(ch.about));
  const board = el('span', (st.at.score ?? [0,1]).join(' : '), 'board'); board.setAttribute('aria-hidden', 'true');
  cast('beforeCast', [...plan.on.slice().sort((a, b) => a - b).map(i => drawn(person(i, { mood:'calm' }), 'who')), board, drawn(captain(st.at.team), 'who rival')]);
  text('beforeGoal', say(st.goal));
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

// ----- playing -----
const screenOf = () => view ??= playScreen($('pitch'), { lang, setting:name => auto && name === 'sound' ? 'off' : set.get(name), onState, onEnd, onMenu:() => pause(), onEvent });
let film = false, thinking = 0;
function begin(id, on) {
  const going = save.sync().open['step:' + id]; if (going) return resume(going, 'moved');      // another tab began it meanwhile
  const st = stepOf(id), s = path.setup(save.data.p, id, { on:on ?? undefined, seed:save.seed(id) });      // the same position however often the page is opened before the first play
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
  else if (r.kind === 'step' && stepOf(r.step).lead && !r.moves.length && !isDone(r.step)) { const { lead } = stepOf(r.step); view.hint({ ...lead, text:say(lead.text) }); }      // points at the first order and leaves the others free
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
  const r = run, before = people(), was = { daily:dailyOpen(), sore:save.data.p.sore.slice() };
  let news = [], cups = [];
  const first = save.close(r);
  if (r.kind === 'step' && (first || s.outcome === 'won')) save.update(d => {
    const out = path.finish(d.p, r.step, s); d.p = out.p; news = out.news ?? [];
    if (s.outcome === 'won' && d.moment?.step === r.step) d.moment = null;
  });
  if (r.kind === 'daily') save.update(d => { d.days[r.day] ??= { goals:s.goals, outcome:s.outcome, marks:marksOf(r.from, s.moves) }; });
  cups = earned(r, s);
  if (cups.length) save.update(d => { cups = cups.filter(c => !d.cups.includes(c)); d.cups.push(...cups); });
  ended = { r, s, news, cups, joined:people().filter(i => !before.includes(i)), dailyNew:!was.daily && dailyOpen() && dailyBegun(), sore:was.sore, moment:null, looking:false };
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
  save.update(d => { const out = path.pass(d.p, r.step); d.p = out.p ?? out; });
  if (run && !ended?.told) rec?.end('skipped', { turn:view.state().turn, tries:r.tries }); else rec?.event('skipped', { step:r.step, tries:r.tries });
  view.close(); run = null;
  const next = nextId();
  if (next && newFor(next).length) enter(next); else drawPath();      // whoever joins is met even when the puzzle was left open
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
  if (r.kind === 'moment') rec?.event('moment', { solved:s.outcome === 'won' });
  rec?.end(s.outcome, { step:r.step ?? r.day, try:r.tries, turn:s.turn, goals:s.goals, hearts:s.hearts, subs:s.subs });
  if (r.kind === 'step' && !r.from.puzzle && s.outcome !== 'won' && !isDone(r.step) && !(save.data.p.eased ?? []).includes(r.step)) look(ended);
  drawEnd();
}
// One position of a match not won that could have gone better, offered once for each match until it is solved. The search can take
// longer than a frame, so it gets SLICE ms of each one. The card is there from the first slice on; the button joins when it is found.
const SLICE = 8;
let looks = 0;
function look(mine) {
  const { r, s } = mine, nth = ++looks;
  let g = null; try { g = path.searchMoment(s); } catch (error) { console.error(error); return; }
  const slice = () => {
    if (nth !== looks) return;      // a later match has ended since
    const until = performance.now() + SLICE;
    let x; try { do x = g.next(); while (!x.done && performance.now() < until); } catch (error) { console.error(error); x = { done:true, value:null }; }
    if (!x.done) { mine.looking = true; requestAnimationFrame(slice); return; }
    const late = mine.looking; mine.looking = false;
    if (x.value) save.update(d => { if (!(d.p.eased ?? []).includes(r.step) && !d.p.done.includes(r.step)) d.moment = mine.moment = { uid:uid(), step:r.step, ...x.value }; });
    rec?.event('moment', { step:r.step, try:r.tries, offered:Boolean(mine.moment), aim:mine.moment?.aim, turn:mine.moment?.turn });
    if (!late) return;
    if (ended === mine && screen === 'end') drawMoment(); else if (screen === 'path') hide('momentGo', !save.data.moment);
  };
  slice();
}
const newsText = n => n.text ? say(n.text) : n.t === 'opens' && !chapterOf(n.id).steps.includes(ended.r.step) ? t('opens', { title:say(chapterOf(n.id).name) }) : n.t === 'joins' || n.t === 'opens' ? '' : n.t === 'gift' ? t('giftNew', { text:t('gift' + n.gift[0].toUpperCase() + n.gift.slice(1)) }) : '';
function button(id, label, on) { hide(id, !label); if (label) { text(id, label); $(id).onclick = on; } }
const share = dayShare($('share'), () => shareWords(), { lang });
const pitchSays = x => { const T = pitchWords(lang()); return tell(T, { ...x, then:'' }, true) + (['theirs','cut','robbed','noline'].includes(x.key) ? ' ' + T.why[x.why](x.p < 0 ? '' : nameOf(x.p)) : ''); };
// Every play of a match or puzzle: b before it (after a change), n after it, move.
const playsOf = ({ from }, s) => { const all = [from, ...states(from, s.moves)]; return s.moves.map((move, i) => ({ b:swap(all[i], move.sub ?? null), n:all[i + 1], move, i })); };
// A lost puzzle says what the last play brought, in the words the pitch used.
const lastPlay = (r, s) => { const { b, n } = playsOf(r, s).at(-1); return pitchSays(story(b, n)); };
// The play that decided a match not won: where the ball was lost before the last goal against. Without such a goal: the last open shot
// that was not taken, or how often he had the ball.
function turning(r, s) {
  const P = playsOf(r, s), scored = (x, side) => x.n.goals[side] > x.b.goals[side], g = P.findLastIndex(x => scored(x, 1));
  if (g >= 0) {
    let j = g; while (j >= 0 && P[j].b.side && !(j < g && (scored(P[j], 0) || scored(P[j], 1)))) j--;
    const x = P[j], lost = x && j < g && !scored(x, 0) && !scored(x, 1) && x.b.side === 0;      // else they had it from a kick-off
    if (!lost) return t('turnGoal', { n:g + 1, what:pitchSays(story(P[g].b, P[g].n)) });
    const no = x.n.acts[x.b.k] !== x.move.calls[x.b.k] ? pitchWords(lang()).why.no(nameOf(x.b.on[x.b.k])) + ' ' : '';
    return t('turnLost', { n:j + 1, what:no + pitchSays(story(x.b, x.n)), m:g + 1 });
  }
  const shot = P.findLast(({ b, n, move }) => b.side === 0 && !scored({ b, n }, 0) && move.calls[b.k] !== 'shoot' && orders(b, b.k).includes('shoot') && !reply(b, b.k, 'shoot').cause
    && scored({ b, n:play(b, { calls:move.calls.map((c, k) => k === b.k ? 'shoot' : c), sub:null }) }, 0));      // played again with the shot, it is a goal
  if (shot) return t('turnShot', { n:shot.i + 1, name:nameOf(shot.b.on[shot.b.k]) });
  return t('turnNone', { n:P.filter(x => x.b.side === 0).length, of:P.length });
}
// Who scored and when: [{ id, n }].
const goalsOf = (r, s) => playsOf(r, s).flatMap(({ b, n, i }) => n.events.filter(e => e.t === 'goal' && !e.side).map(e => ({ id:b.on[e.i], n:i + 1 })));
// The part of the card that waits for the search. The buttons keep their places: the first is shut until then, and when nothing
// is found "Play again" moves down to where it was already.
function drawMoment() {
  const { r, moment, looking } = ended, replay = t('playAgain');
  hide('moment', !moment); if (moment) text('momentText', `${t(moment.aim === 'score' ? 'momentFind' : 'momentStop', { n:moment.turn })} ${t('momentPays')}`);
  $('next').disabled = looking;
  if (looking || moment) { button('next', t(looking ? 'looking' : 'solveIt'), openMoment); button('second', replay, () => again(r)); }
  else { button('next', replay, () => again(r)); button('second', ''); }
}
function drawEnd() {
  const { r, s, news, cups, joined, dailyNew } = ended, won = s.outcome === 'won', st = r.step && stepOf(r.step), puzzle = Boolean(r.from.puzzle), next = nextId();
  const fresh = next && r.kind === 'step' ? newFor(next) : [], guest = won && puzzle && fresh.length === 1 && fresh[0][0] === 'p' && joined.length ? joined[0] : -1;
  const ch = r.kind === 'step' && chapterOf(r.step), six = won && r.kind === 'step' && news.length > 0 && r.step === CHAPTERS[5].steps.at(-1), all = won && r.kind === 'step' && !next && r.step === STEPS.at(-1).id, goals = puzzle ? [] : goalsOf(r, s);
  words2(); show('end'); document.body.dataset.result = won ? 'won' : s.outcome === 'drew' ? 'drew' : 'not';
  text('outcome', puzzle ? t(won ? 'solved' : 'notSolved') : t(s.outcome));
  text('score', puzzle ? '' : `${s.goals[0]} : ${s.goals[1]}`); hide('score', puzzle);
  hide('scorers', !goals.length); text('scorers', goals.length ? t('scorers', { list:goals.map(g => t('inPlayN', { name:nameOf(g.id), n:g.n })).join(', ') }) : '');
  text('report', won ? (r.kind === 'step' ? say(st.win) : '') : puzzle ? lastPlay(r, s) + (r.kind === 'step' ? ' ' + t('goalWas', { goal:say(st.goal) }) : '') : [r.kind === 'step' ? t(s.outcome === 'drew' ? 'drewNote' : 'lossFree') : '', turning(r, s), r.kind === 'daily' ? t('turnTip') : ''].filter(Boolean).join(' '));
  const dots = ch && !isLast(ch);
  hide('endDots', !dots); $('endDots').replaceChildren(...(dots ? dotsOf(ch, ch.steps.map(id => markOf(id, next))) : []));
  // The one who joins stands in front and speaks. After the last team everybody comes, with the cup.
  const mood = won ? 'glad' : s.outcome === 'drew' ? 'calm' : 'low', team = guest >= 0 ? [guest] : six || all ? IDS : s.on;
  const crowd = team.map(i => { const e = who(i, { mood:i === guest ? 'glad' : mood }); if (won && goals.some(g => g.id === i)) e.classList.add('scorer'); return e; });
  if (six || all) crowd.splice(3, 0, drawn(cup(true), 'prize')); else if (!puzzle) crowd.push(drawn(captain(r.from.team, { mood:won ? 'low' : s.outcome === 'drew' ? 'calm' : 'glad' }), 'who rival'));
  cast('endCast', crowd);
  hide('endSay', guest < 0); text('endSay', guest < 0 ? '' : hello(guest)); if (guest >= 0) meet('p' + guest);
  const p = save.data.p, sore = r.kind === 'step' ? people().flatMap(i => p.sore[i] === ended.sore[i] ? [] : p.sore[i] >= 0 ? [t('soreNow', { name:nameOf(i), other:nameOf(p.sore[i]) })] : [t('peaceNow', { name:nameOf(i), other:nameOf(ended.sore[i]) })]) : [];
  const lines = [...joined.map(i => t('joined', { name:nameOf(i) })), ...(six ? [t('yourCup')] : []), ...news.map(newsText).filter(Boolean), ...sore, ...(dailyNew ? [t('dailyOpen')] : []), ...(cups.length > 1 ? [t('newCups', { n:cups.length })] : cups.map(c => t('newCup', { text:t('cup_' + c) }))), ...(all ? [t('pathDone')] : [])];
  $('news').replaceChildren(...[...new Set(lines)].map(x => el('li', x)));
  hide('toPath', false); hide('gift', true); hide('moment', true); $('next').disabled = false; button('third', ''); button('second', ''); share.show(r.kind === 'daily');
  tomorrow($('tomorrow'), { on:r.kind === 'daily', zone:'utc', day:r.day, lang });
  const replay = t(puzzle ? 'tryAgain' : 'playAgain');
  if (r.kind === 'moment') {
    if (won) return giveHeart(r);
    button('next', t('backOne'), backOne); button('second', replay, () => again(r)); button('third', t('momentSkip'), () => { dropMoment(r); enter(r.step); });
  } else if (r.kind === 'daily') { button('next', replay, () => again(r)); }
  else if (won) {
    button('next', next ? t('next', { title:fresh.length && guest < 0 ? say(chapterOf(next).name) : titleOf(stepOf(next)) }) : t('toPath'), () => next ? enter(next) : drawPath());
    if (!next) hide('toPath', true);
    button('second', next === r.step ? '' : t('playAgain'), () => enter(r.step));
  } else if (puzzle) {
    button('next', t('backOne'), backOne); button('second', replay, () => again(r));
    button('third', maySkip() ? t('skip') : hintLevel() ? t('hint') : '', () => maySkip() ? skip() : (again(r), hint()));
  } else drawMoment();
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
// Version 3's days begin on a date path.js knows. Before it the button is shut and says the date; nothing else happens.
const dailyBegun = () => Boolean(path.daily(utcDay()));
function firstDay() {
  let at = Date.parse(utcDay() + 'T00:00:00Z'); for (let i = 0; i < 400 && !path.daily(utcDay(at)); i++) at += 864e5;
  return new Intl.DateTimeFormat(lang(), { day:'numeric', month:'long', timeZone:'UTC' }).format(at);
}
const dailyOpen = () => isDone(firstDaily()) || Boolean(old) || query.has('daily');
function dailyNote() {
  if (!dailyBegun()) return '';
  if (!dailyOpen()) return t('dailyShut', { name:say(CHAPTERS[1].name) });
  const today = save.data.days[utcDay()];
  return today ? t('dailyPlayed', { score:today.goals.join(' : ') }) : '';
}
function openDaily() {
  const day = utcDay(), d = path.daily(day);
  if (!d) return;
  const slot = 'daily:' + day, going = save.sync().open[slot];
  if (going) return resume(going);
  openRun({ uid:uid(), slot, kind:'daily', day, title:d.title, tries:save.data.days[day] ? 2 : 1, from:d.args.pos ? setPuzzle(d.args) : start(d.args), moves:[] });
}
$('daily').onclick = () => { if (!dailyBegun()) return; if (dailyOpen()) openDaily(); else drawPath(); };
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
  $('classic').href = classicUrl(); text('classic', t(old?.open ? 'classicOpen' : 'classic'));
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
function openDailyLink() {
  if (!dailyBegun()) return;      // the button itself says the date
  text('dailyNote', dailyNote() || t('dailyOpen')); $('daily').classList.add('call'); $('daily').focus({ preventScroll:true });
}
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
