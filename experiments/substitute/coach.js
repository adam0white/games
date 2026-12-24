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
import { squad, start, setPuzzle, play, swap, orders, reply, col, row as rowOf, HEARTS, FAR, IDS } from './v3.js';
import * as path from './path.js';
import { playScreen, story, tell } from './touch.js';
import { words as pitchWords } from './touch-words.js';
import { person, captain, ball, cup, lock } from './coach-figures.js';
import { makeSave, oldClub, resumed, rulesOf, stateOf, RULES, KEY, CUPS } from './save.js';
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
// lab.js counts the notice as shown once it is laid out and visible, also below the edge of a small phone. So it stays invisible (coach.css) until it is in view.
if (rec) {
  const seen = () => $('notice').classList.add('seen');
  if (globalThis.IntersectionObserver) { const eye = new IntersectionObserver(list => { if (list.some(e => e.intersectionRatio >= .95)) { seen(); eye.disconnect(); } }, { threshold:[.95, 1] }); eye.observe($('notice')); } else seen();
}
rec?.toggle($('record'));
hubLink('#more', { lang });

const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full';
const set = settings('substitute', { sound:{ values:['on','off'], def:'on' }, motion:{ values:['full','still'], def:calmly, live:true }, pace:{ values:['calm','quick'], def:'calm' } }, { rec });
const save = makeSave(path, { off:auto, onStuck:stuck => warn(stuck ? 'storage' : ''), onRepair:() => refresh() });
const old = auto ? null : oldClub();
function warn(key) { text('warning', key ? t(key) : ''); hide('warning', !key); }

const say = x => typeof x === 'string' ? x : x?.[lang()] ?? x?.en ?? '';      // {en,tr} from path.js
const stepOf = id => STEPS.find(s => s.id === id), chapterOf = id => CHAPTERS.find(c => c.steps.includes(id)), nameOf = id => squad[id].name;
const numberOf = chapter => CHAPTERS.indexOf(chapter) + 1;
const isDone = id => save.data.p.done.includes(id), isPassed = id => save.data.p.passed.includes(id);
const nextId = () => { const n = path.nextStep(save.data.p); return typeof n === 'string' ? n : n?.id ?? null; };
const joinStep = id => STEPS.find(s => s.joins === id);
// Today's match asks for everything taught up to the match path.js names.
const DAILY_AFTER = chapterOf(path.DAILY_AFTER), learned = () => path.dailyOpen(save.data.p);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const live = (tag, id, content, on) => { const b = el(tag, content); b.id = id; b.onclick = on; return b; };

// ----- which page is showing -----
let screen = '', from = 'path', run = null, view = null, ended = null, asked = 0;
const pages = ['path','chapter','moments','meet','talk','before','play','pause','early','end','squad','how','settings'];
const heads = { path:'title', chapter:'chapterTitle', moments:'momentsTitle', meet:'meetTitle', talk:'talkTitle', before:'beforeTitle', pause:'pauseTitle', early:'earlyTitle', end:'outcome', squad:'squadTitle', how:'howTitle', settings:'settingsTitle' };
const turn = screens(pages, page => {
  const moved = screen && screen !== page;
  screen = document.body.dataset.screen = page;
  if (!moved) return;
  window.scrollTo(0, 0);
  if (heads[page]) $(heads[page]).focus({ preventScroll:true });
});
// These two cards come by themselves, over the pitch. A finger already on its way to the pitch must not press what is suddenly under it.
let came = -1e9;
const LATE = ['end','early'];
for (const id of LATE) $(id).addEventListener('click', e => { if (e.detail && performance.now() - came < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
// The pitch draws only while it is the page that shows.
function show(page) { if (page !== 'path' && (rulesDue() || page === 'play') && !isMet(NEWS)) meet(NEWS); if (page === 'play') view?.go?.(); else if (screen === 'play' && LATE.includes(page)) came = performance.now(); turn(page); if (page !== 'play') view?.stop?.(); }
// The rules changed once for people who had already played: they read it once, above the path. New players never do.
const NEWS = 'rules6', rulesDue = () => { const d = save.data; return !auto && !isMet(NEWS) && Boolean(d.p.done.length || d.p.passed.length || d.over.length || Object.keys(d.open).length || Object.keys(d.days).length); };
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
  $('goWord').className = st && open ? 'open' : ''; text('goWord', t(!st ? 'allDoneGo' : open ? 'inPlay' : d.p.done.length || d.p.passed.length ? 'goOn' : 'start'));
  $('go').onclick = () => st ? enter(next) : drawChapter(CHAPTERS.at(-1));
  drawMomentGo(); drawMomentsGo();
  $('chapters').replaceChildren(...CHAPTERS.filter(c => !isLast(c) || path.isOpen(d.p, c.steps[0])).map((c, i) => row(c, i, next)));
  hide('changed', !rulesDue()); wayTo(); text('changedText', [t('rulesNewText'), d.found.some(id => !findOf(id)) ? t('rulesNewFinds') : ''].join(' ').trim()); $('changedOk').onclick = () => { meet(NEWS); hide('changed', true); $('title').focus({ preventScroll:true }); };
  text('dailyNote', note || dailyNote());
  shownDay = utcDay();
  $('daily').setAttribute('aria-disabled', String(!dailyOpen() || !dailyBegun()));
  text('dailyFrom', !dailyBegun() ? t('dailyFrom', { day:firstDay() }) : !dailyOpen() ? t('dailyAfter', { name:say(DAILY_AFTER.name) }) : [t.day(shownDay), d.days[shownDay]?.goals.join(' : ') ?? say(path.daily(shownDay)?.title)].filter(Boolean).join(' · '));      // with the first result once it is played
  const old = earlierDay(); hide('dailyOld', !old); if (old) { text('dailyOld', t(d.open['daily:' + old] ? 'dailyLeft' : 'dailyLinked', { day:t.day(old) })); $('dailyOld').onclick = () => openDaily(old); }
}
// The lessons that are new with these rules, each with a way to it once the path is there.
const NEWER = ['4.3','5.2'];
let shownDay = '';      // the day whose match the button of today names
function wayTo() { $('changedTo').replaceChildren(...NEWER.filter(id => path.isOpen(save.data.p, id)).map(id => { const b = live('button', 'new-' + id, titleOf(stepOf(id)), () => { meet(NEWS); enter(id); }); return b; })); }
// The seventh chapter comes after the six and is listed once it is open. Its twelve steps are a number, not dots.
const isLast = c => c.id === 'again';
const titleOf = st => st.kind === 'match' ? say(st.title) || say(chapterOf(st.id).name) : say(st.title);
const markOf = (id, next) => isDone(id) ? 'done' : isPassed(id) ? 'passed' : id === next ? 'now' : path.isOpen(save.data.p, id) ? 'open' : 'shut';
const markWord = { done:'done', passed:'passed', now:'nowOpen', open:'nowOpen', shut:'shut' };
function row(c, i, next) {
  const li = el('li'), b = live('button', 'chapter-' + c.id, undefined, () => drawChapter(c)), marks = c.steps.map(id => markOf(id, next));
  const beaten = c.steps.every(id => isDone(id) || isPassed(id)), coming = c.steps.map(id => stepOf(id).joins).filter(x => x !== null && x !== undefined);
  b.className = 'band' + (beaten ? ' won' : marks.every(m => m === 'shut') ? ' far' : '');
  const here = c.steps.includes(next), shut = marks.every(m => m === 'shut'), name = el('span', undefined, 'name'); name.append(el('b', say(c.name)));
  if (here && !isLast(c)) { b.classList.add('here'); name.append(el('small', sizeOf(c))); }
  const dots = el('span', undefined, 'dots');
  if (isLast(c)) { dots.classList.add('count'); dots.textContent = t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }); }
  else if (shut) { dots.classList.add('closed'); dots.append(drawn(lock)); }
  else { dots.classList.toggle('many', c.steps.length > 5); dots.append(...dotsOf(c, marks)); }
  const heads = el('span', undefined, 'heads');
  for (const id of coming) heads.append(drawn(person(id, { headOnly:true, shade:!people().includes(id) }), 'face'));
  b.append(drawn(captain(c.team, { headOnly:true, mood:beaten ? 'low' : 'calm' }), 'face'), name, dots, heads);
  const joinText = coming.map(id => people().includes(id) ? '' : t('joinsHere', { name:nameOf(id) })).filter(Boolean);
  b.setAttribute('aria-label', [t('chapterOf', { n:i + 1, name:say(c.name) }), t('stepOf', { i:marks.filter(m => m === 'done' || m === 'passed').length, n:c.steps.length }), shut ? t('shut') : '', ...joinText].filter(Boolean).join('. '));
  li.append(b);
  return li;
}
// What a chapter is made of: 4 drills, 1 match.
const sizeOf = c => { const n = c.steps.filter(id => stepOf(id).kind === 'match').length, k = c.steps.length - n; return `${t(k === 1 ? 'drillOne' : 'drillMany', { n:k })} · ${t(n === 1 ? 'matchOne' : 'matchMany', { n })}`; };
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
    const nth = c.steps.slice(0, n + 1).filter(x => stepOf(x).kind === 'puzzle').length, words = el('span'); words.append(el('small', st.kind === 'match' ? t('matchVs') : t('drill') + ' ' + nth), el('b', titleOf(st)));
    const more = [save.data.open['step:' + id] ? t('inPlay') : t(markWord[mark]), mark === 'shut' && st.joins !== null && st.joins !== undefined ? t('joinsHere', { name:nameOf(st.joins) }) : ''].filter(Boolean);
    b.append(st.kind === 'match' ? drawn(ball, 'dot match ' + mark) : el('i', mark === 'done' ? '✓' : String(nth), 'dot ' + mark), words, el('em', more.join('. ')));
    li.append(b);
    return li;
  }));
  const own = isLast(c) ? [] : findsOf(c.team), open = own.length && findsOpen(c.team);
  hide('chapterMoments', !open); if (open) { text('chapterMoments', t('findsHere', { n:own.filter(m => isFound(m.id)).length, of:own.length })); $('chapterMoments').onclick = () => drawMoments(c.team); }
}

// ----- somebody new: a player or an opponent, once, on a card of their own -----
// A player who joins after a puzzle is met on the card of that puzzle (drawEnd). Everybody else is met here, before the step opens.
const isMet = key => save.data.met.includes(key), meet = key => save.update(d => { if (!d.met.includes(key)) d.met.push(key); });
const newFor = id => { const c = chapterOf(id), st = stepOf(id); return id !== nextId() ? [] : [c.id, st.joins === null || st.joins === undefined ? '' : 'p' + st.joins].filter(k => k && !isMet(k)); };
const hello = i => t('hi' + i);      // whom she is angry with is told by the step in which that begins to count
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
    return { pick:k, who, other, peace, lines:(k.lines ?? [k.says]).map(say).filter(Boolean), gives:t(peace ? 'givesPeace' : who === 2 && save.data.p.hearts[2] === FAR - 1 ? 'givesUp' : 'givesHeart', names) };
  });
}
function enter(id) {
  const st = stepOf(id), going = save.data.open['step:' + id], fresh = newFor(id);
  if (going) return resume(going);
  if (fresh.length) return drawMeet(id, fresh[0]);
  if (quiet !== id && talksFor(st).length) return drawTalk(id);
  if (st.kind === 'match') return drawBefore(id);      // also without a choice: the plays and the score of the kick-off stand there
  begin(id, null);
}
// One player at a time, large and speaking. The small heads above are the others who want a word. The answer is the talk: the rest of the lines come after it.
function drawTalk(id, at = 0) {
  const st = stepOf(id), list = talksFor(st), k = list[at] ?? list[0]; if (!k) return enter(id);      // another tab had the talk
  const heartsOf = i => path.people(save.data.p).includes(i) ? save.data.p.hearts[i] : 0;
  // Who starts for certain: that may decide who gets the heart.
  const sure = st.kind !== 'match' ? [] : needsChoice(st) ? st.must ?? [] : st.at.on; hide('talkMust', !sure.length); const out = sure.length ? roomFor(st) : [];
  text('talkMust', [sure.length ? t('talkMust', { names:listOf(sure.map(nameOf)) }) : '', out.length ? t((needsChoice(st) ? 'talkElse' : 'talkRoom') + (out.length > 1 ? 's' : ''), { names:listOf(out.map(nameOf)) }) : ''].filter(Boolean).join(' '));
  words2(); show('talk');
  hide('talkFaces', list.length < 2); hide('talkSkip', false);
  $('talkFaces').replaceChildren(...list.map((x, n) => {
    const b = live('button', 'talk-' + n, undefined, () => redraw(() => drawTalk(id, n)));
    b.className = 'pick head' + (x === k ? ' on' : ''); b.setAttribute('aria-pressed', String(x === k));
    b.setAttribute('aria-label', nameOf(x.who) + ', ' + t('hearts', { n:heartsOf(x.who) }) + (x.peace ? ', ' + t('sore', { name:nameOf(x.other) }) : ''));
    b.append(drawn(person(x.who, { headOnly:true, mood:x.peace ? 'low' : 'calm' }), 'face'), el('b', nameOf(x.who)), hearts(heartsOf(x.who)), ...(x.peace ? [el('small', '✕ ' + nameOf(x.other))] : []));
    return b;
  }));
  const h = heartsOf(k.who);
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
    // What is different in the next match, as the rules have it.
    const names = { name:nameOf(k.who), other:k.other >= 0 ? nameOf(k.other) : '', n:now };
    text('talkGives', t(k.peace ? 'gotPeace' : 'gotHeart', names) + ' ' + t(k.peace ? 'nowPasses' : k.who === 2 && h < FAR && now >= FAR ? 'nowFar' : now > 2 ? 'nowMost' : now > 1 ? 'nowMore' : 'nowRuns', names));
    if (k.who === 2 && h < FAR && now >= FAR) meet('more-far');
    hide('talkFaces', true); hide('talkSkip', true);
    const rest = k.peace ? [t('thanksPeace', { other:nameOf(k.other) })] : [...k.lines.slice(1), t('thanks' + k.who)];
    const line = n => { text('talkSay', rest[n]); const last = n === rest.length - 1; text('talkGo', t(last ? 'talkNext' : 'talkMore')); $('talkGo').onclick = () => last ? enter(id) : line(n + 1); };
    line(0);
  };
}
// The three the page begins with before a match, and who of the match before has to make room for them.
function starters(st) {
  const here = people(), kept = save.data.lineup.filter(i => here.includes(i));
  return needsChoice(st) ? [...new Set([...st.must ?? [], ...kept, ...st.at.on, ...here])].filter(i => here.includes(i)).slice(0, 3) : st.at.on.slice();
}
function roomFor(st) {
  const last = save.data.p.last && stepOf(save.data.p.last.id), was = last && !needsChoice(last) ? last.at.on : save.data.lineup.length === 3 ? save.data.lineup : [], on = starters(st);
  return was.filter(i => !on.includes(i) && people().includes(i)).sort((a, b) => a - b);
}
// What is written on a card can grow: a gift that was learned, the second heart of Umut. The cards that have been seen without it are kept in met, and the first page with it says so, once. The card of the lesson that teaches a gift tells it too.
function grown(at, here) {
  const all = here.flatMap(i => [[i, squad[i].gift, at.met.includes(squad[i].gift)], ...(i === 2 ? [[2, 'far', at.hearts[2] >= FAR]] : [])]).filter(([i]) => i !== 4);
  const fresh = all.filter(([, key, has]) => has && isMet('less-' + key) && !isMet('more-' + key) && !STEPS.some(s => s.teaches === key && save.data.p.done.includes(s.id))), before = all.filter(([, key, has]) => !has && !isMet('less-' + key));
  if (fresh.length || before.length) save.update(d => { for (const k of [...fresh.map(x => 'more-' + x[1]), ...before.map(x => 'less-' + x[1])]) if (!d.met.includes(k)) d.met.push(k); });
  return fresh.map(([i, key]) => ({ i, key:'card' + key[0].toUpperCase() + key.slice(1) }));
}
function drawBefore(id, same = false) {
  const st = stepOf(id), ch = chapterOf(id), must = st.must ?? [], here = people();
  if (!same || plan?.id !== id) {
    plan = { id, p:structuredClone(save.data.p), on:starters(st), note:'', grown:null };      // p: what this page tells is worked out from it, and so is the match that begins here
  }
  words2(); show('before');
  text('beforeTitle', titleOf(st));
  text('beforeAbout', say(st.line) || say(ch.about));
  const at = path.setup(plan.p, id, { on:plan.on.slice().sort((a, b) => a - b), seed:1 }), [us, them] = at.goals, board = el('span', `${us} : ${them}`, 'board'); board.setAttribute('aria-hidden', 'true');
  cast('beforeCast', [...plan.on.slice().sort((a, b) => a - b).map(i => drawn(person(i, { mood:'calm' }), 'who')), board, drawn(captain(st.at.team), 'who rival')]);
  hide('who', !(st.choose > 0));
  const full = plan.on.length === 3;
  text('whoCount', t('whoCount', { n:plan.on.length })); 
  if (st.choose > 0) plan.grown ??= grown(at, here); const more = plan.grown ?? [];
  text('whoHelp', plan.note || (full && more.length ? more.length > 1 ? t('cardNews', { names:listOf([...new Set(more.map(x => nameOf(x.i)))]) }) : t('cardNew', { name:nameOf(more[0].i), text:t(more[0].key) }) : '') || t(full ? 'whoHelp' : 'whoMore', { n:3 - plan.on.length }));
  const has = i => at.met.includes(squad[i].gift);      // what they can do in this match, which need not be all they have learned by now
  $('five').replaceChildren(...here.slice().sort((a, b) => a - b).map(i => {
    const on = plan.on.includes(i), fixed = must.includes(i), b = live('button', 'pick-' + i, undefined, () => pick(i, must)), words = el('span', undefined, 'words'), place = t(fixed ? 'hasTo' : on ? 'starts' : 'bench');
    const can = [at.sore[i] >= 0 ? t('sore', { name:nameOf(at.sore[i]) }) + '.' : '', [0,1,3].includes(i) && !has(i) ? pitchWords(lang()).about[i](false) : t('can' + i + (i === 2 ? (has(2) ? 'Keeps' : '') + (at.hearts[2] >= FAR ? 'Far' : '') : ''))].filter(Boolean).join(' ');
    b.className = 'line' + (on ? ' on' : ''); b.setAttribute('aria-pressed', String(on));
    const name = el('span'); name.append(el('b', nameOf(i)), hearts(at.hearts[i])); words.append(name, el('small', can));
    const spot = el('span', undefined, 'spot'); if (fixed) spot.append(drawn(lock)); spot.append(el('em', place));
    b.append(drawn(person(i, { headOnly:true, mood:at.hearts[i] ? 'calm' : 'low' }), 'face'), words, spot);
    b.setAttribute('aria-label', [nameOf(i), place, t('hearts', { n:at.hearts[i] }), can].join('. '));
    return b;
  }));
  text('kickFacts', [playsWord(at.limit), us < them ? t('startDown', { n:them - us }) : `${us} : ${them}`, plan.p.done.includes(id) ? '' : t('winToGo')].filter(Boolean).join(' · '));
  const easy = path.easier(plan.p, id); hide('kinder', !easy); text('kinder', say(easy?.line));
  $('kick').disabled = needsChoice(st) && plan.on.length < 3;
  $('kick').onclick = () => { const p = plan.p; if (!needsChoice(st)) return begin(id, null, '', p); const on = plan.on.slice().sort((a, b) => a - b); save.update(d => { d.lineup = on; }); begin(id, on, '', p); };
}
const listOf = names => new Intl.ListFormat(lang()).format(names);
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
const screenOf = () => view ??= playScreen($('pitch'), { lang, setting:name => auto && name === 'sound' ? 'off' : set.get(name), onState, onEnd, onMenu:() => pause(), onEvent, history:() => run ? pastOf(run) : [], told:key => isMet('tip-' + key), tell:key => meet('tip-' + key) });
// The states before each play already made, for Back one play after a reload.
const pastOf = r => [r.from, ...states(r.from, r.moves)].slice(0, r.moves.length);
let film = false, thinking = 0;
// What is told about a run: nothing at all once a play of it was made with recording off, not even after a reload with recording on again.
const log = (r, name, data) => { if (r?.send) rec?.event(name, data); };
let told = null;
const logStart = (r, more) => { told = null; if (!r.send) return; told = r; rec?.start({ ...set.snapshot(), step:r.step ?? r.find ?? r.day, try:r.tries, rules:RULES, from:slim(r.from), moves:r.moves.length ? r.moves : undefined, ...more }); };
const logEnd = (r, outcome, more) => { if (told === r) rec?.end(outcome, more); told = null; };
// p: the progress the page before the kick-off showed. What it promised is played, whatever another tab has won or lost since.
function begin(id, on, note = '', p = null) {
  const going = save.sync().open['step:' + id]; if (going) return resume(going, 'moved');      // another tab began it meanwhile
  p ??= save.data.p; const s = path.setup(p, id, { on:on ?? undefined, seed:save.seed(id) });      // the same position however often the page is opened before the first play
  openRun({ uid:uid(), slot:'step:' + id, kind:'step', step:id, tries:path.failed(p, id) + 1, from:s, moves:[] }, s, note);
}
function resume(going, note = '') {
  const s = resumed(going);
  if (!s) return startOver(going);
  if (!s.outcome) return openRun(going, s, note);
  run = going; ended = null; settle(s); if (ended) onEnd(s); else { run = null; drawPath(); }      // saved with its last play, but never counted
}
// Saved under other rules: they lead somewhere else now. The step begins again; it is no failed try and costs nothing.
function startOver(r) {
  save.close(r, () => {}, { anew:false });
  if (r.kind === 'daily') return openDaily(r.day, 'oldRules');
  if (r.kind === 'moment') return openMoment('oldRules');
  if (r.kind === 'find') return openFind(r.find, 'oldRules');
  begin(r.step, r.from.on, 'oldRules');
}
const aimWord = (aim, n) => t({ score:'momentFindGoal', ball:'momentBallGoal' }[aim] ?? 'momentStopGoal', { k:playsWord(n) });
const playsWord = n => t(n === 1 ? 'playOne' : 'playMany', { n });
const goalFrom = s => t('matchGoal', { k:playsWord(s.limit), a:s.goals[0], b:s.goals[1] });
function describe(r) {
  const st = r.step && stepOf(r.step), team = r.from.team;
  if (r.kind === 'daily') return { kind:r.from.puzzle ? 'puzzle' : 'match', title:t('daily'), goal:say(r.title), line:say(r.title) + '.', team, guide:null, hints:[], canBack:false };
  if (r.kind === 'moment' || r.kind === 'find') return { kind:'puzzle', title:r.find ? say(findOf(r.find)?.title) : t('yourMoment'), goal:aimWord(r.aim, r.from.limit - r.from.turn), line:r.kind === 'moment' && r.from.bench.length && !r.from.subs ? t('momentNoBench') : '', team, from:r.from.turn, guide:null, hints:r.find ? hintsOf(r.find) : [], canBack:true };
  // Of a match: the plays and the score this run began with, which are kinder after a lost one. The page before the kick-off says so too, but a match without a choice of players begins without that page.
  const match = st.kind === 'match', easy = match ? path.kinderIn(st.id, r.from) : null;
  return { kind:st.kind, title:titleOf(st), goal:match ? goalFrom(r.from) : say(st.goal), line:say(easy?.line) || say(st.line), team, guide:st.guide && !isDone(st.id) ? { ...st.guide, text:say(st.guide.text) } : null,
    hints:(st.hints ?? []).map(h => h.text ? { ...h, text:say(h.text) } : h), canBack:st.kind === 'puzzle' };
}
function openRun(r, s = r.from, note = '') {
  if (!r.moves.length) r.no = [...new Set([...r.no ?? [], ...save.data.no[r.slot] ?? []])];      // refused before the first play, and the page was opened again
  run = r; ended = null; film = false; warn(note || (save.stuck ? 'storage' : ''));
  r.send = r.moves.length ? r.send === true : Boolean(rec?.on);
  words2(); show('play');
  logStart(r, { mode:r.kind === 'step' ? stepOf(r.step).kind : r.kind, resumed:r.moves.length > 0 || undefined, turn:s.turn });
  thinking = performance.now();
  const v = describe(r);
  screenOf().open(s, v);
  if (r.kind === 'step' && stepOf(r.step).kind === 'puzzle' && r.tries > 2 && !r.moves.length || r.kind === 'find' && r.tries > 2 && !r.moves.length) hint();
  else if (r.kind === 'step' && stepOf(r.step).lead && !r.moves.length && !isDone(r.step)) { const { lead } = stepOf(r.step), one = x => ({ ...x, text:say(x.text) }); view.hint(Array.isArray(lead) ? lead.map(one) : one(lead)); }      // points at an order and leaves the others free
  if (r.moves.length) weigh(s);
}
// What another run of the rules needs to rebuild the start: no arrows, no events.
const slim = s => { const { intent, events, acts, moves, end, args, ...rest } = s; return rest; };
const hintsOf = id => (finds?.hints?.(id) ?? []).map(h => h.text ? { ...h, text:say(h.text) } : h);
const hintLevel = () => run?.kind === 'find' ? Math.min(hintsOf(run.find).length, Math.max(0, run.tries - (ended ? 1 : 2))) : run?.kind === 'step' && stepOf(run.step).kind === 'puzzle' ? Math.min(stepOf(run.step).hints?.length ?? 0, Math.max(0, path.failed(save.data.p, run.step) - 1)) : 0;
function hint() { const n = hintLevel(); if (n && view.hint(n)) log(run, 'hint', { level:n }); }

// After every play, before its film: save first, so a reload during the film loses nothing. The last play is saved together with what it brings.
function onState(s) {
  if (!run) return;
  const move = s.moves.at(-1), now = performance.now();
  if (!rec?.on) run.send = false;
  if (s.moves.length > run.moves.length && move) log(run, 'play', { turn:s.turn - 1, sub:move.sub ?? null, calls:move.calls, acts:s.acts, events:s.events.map(e => e.t), goals:s.goals, ms:Math.round(now - thinking) });
  thinking = now;
  if (s.outcome) return settle(s);
  const how = save.keep(run, s);
  if (how !== 'kept') return elsewhere(how);
  weigh(s);
}
function elsewhere(how) {
  const there = save.data.open[run.slot];
  logEnd(run, 'left', { turn:run.moves.length, tab:how });
  view?.close(); run = null;
  if (how === 'moved' && there) return resume(there, 'moved');
  drawPath(t('over'));
}
// Before this page changes a run: false when another tab has played on in it or finished it, and then the page shows that instead.
function current() {
  const how = run && !ended ? save.where(run) : 'kept';
  if (how !== 'kept') elsewhere(how);
  return how === 'kept';
}
// What touch.js tells about touches, holds and refusals goes to the recorder as it is; `back` also changes the saved match.
// `play`, `goal` and `hint` are left out: this page records those itself, with what came of them.
function onEvent(name, data) {
  if (!run) return;
  if (!['play','goal','hint'].includes(name)) log(run, name, data);
  if (name === 'order' && data?.cause) said(run, data.id + '.' + data.cause);
  if (name === 'back') { const how = save.keep(run, view.state()); if (how !== 'kept') elsewhere(how); }
}
// Every order that somebody refused in this run, once each: 'person.cause'.
function said(r, no) {
  if (r.no?.includes(no)) return;
  r.no = [...r.no ?? [], no]; save.refuse(r, no);
}

// The result counts at once, on the play that brings it: the end of the run and everything it brings are one write. The card comes after the film.
// early: how many plays were left when the match was stopped, 0 when it was played out. played: the match without the plays nobody gave orders for.
// search: whether the card of this match looks for its moment. Until that is done the save says so (`look`), because a reload can come during the last film.
function settle(s, early = 0, played = s, search = true) {
  const r = run, before = people(), was = { daily:dailyOpen(), sore:save.data.p.sore.slice(), done:Boolean(r.kind === 'step' && isDone(r.step)) };
  const marks = r.kind === 'daily' ? marksOf(r.from, s.moves) : [], won = s.outcome === 'won', of = r.kind === 'moment' ? save.data.moment : null; let got = null;
  const look = search && r.kind === 'step' && !r.from.puzzle && !was.done ? { uid:r.uid, step:r.step, tries:r.tries, send:r.send, from:r.from, moves:played.moves, outcome:played.outcome } : null;
  const how = save.close(r, (d, { no, again }) => {
    let news = []; const own = earned({ ...r, no }, s);
    if (r.kind === 'step') { const out = won || !again ? path.finish(d.p, r.step, s, no) : { p:d.p }; d.p = out.p; news = out.news ?? []; if (won && d.moment?.step === r.step) { d.moment = null; dropRun(d); } if (look) d.look = look; }
    if (r.kind === 'find' && won && !d.found.includes(r.find)) d.found.push(r.find);
    if (r.kind === 'moment' && won && of && belongs(r, of)) { if (d.moment?.uid === of.uid) d.moment = null; if (pays(d.p, r.step) && !d.over.includes(of.uid) && !d.owed.some(o => o.uid === of.uid)) d.owed.push({ ...of, solved:true }); }
    if (r.kind === 'daily') { d.days[r.day] ??= { goals:s.goals, outcome:s.outcome, marks }; if (won) { d.days[r.day].won = true; if (d.won.length < 3 && !d.won.includes(r.day)) d.won.push(r.day); } }      // the first result stays; a win later that day, or on a later day, counts for the trophy
    const cups = [...own, ...(r.kind === 'daily' && d.won.length >= 3 ? ['days'] : []), ...(r.kind === 'find' ? findCups(d.found) : [])].filter(c => !d.cups.includes(c));
    d.cups.push(...cups); got ??= { news, cups };
  });
  if (how !== 'kept') return elsewhere(how);
  if (r.kind === 'daily' && r.day === linked) linkUsed = true;
  ended = { r, s, played, ...got, early, first:!was.done, joined:people().filter(i => !before.includes(i)), dailyNew:!was.daily && dailyOpen() && dailyBegun(), sore:was.sore, moment:null, looking:false };
}
// Whether a solved moment of this match brings a heart: once for each match, and only while the match is still to be won. Who gets it can wait (`owed`).
const pays = (p, id) => stepOf(id)?.kind === 'match' && !p.done.includes(id) && !p.eased.includes(id);
function states(from, moves) { let s = from; return moves.map(m => (s = play(s, m))); }
function marksOf(from, moves) { let g = from.goals; return states(from, moves).map(s => { const m = s.goals[0] > g[0] ? 'hit' : s.goals[1] > g[1] ? 'near' : 'miss'; g = s.goals; return m; }); }
function earned(r, s) {
  const out = [], all = states(r.from, s.moves), match = !r.from.puzzle;
  if (match && s.outcome === 'won') {
    if (s.goals[1] === r.from.goals[1]) out.push('clean');
    if (!r.no?.length) out.push('agree');      // a refused order never reaches the play, so the plays cannot tell
  }
  if (match && s.goals[0] - r.from.goals[0] >= 4) out.push('four');
  if (match && all.some(x => x.events.some(e => e.t === 'mend'))) out.push('peace');
  if (r.kind === 'moment' && s.outcome === 'won') out.push('moment');
  return out;
}

// ----- the pause card -----
function pause() {
  if (!run || ended || !current()) return;
  const s = view.state(), v = describe(run);
  words2(); show('pause'); asked = 0;
  text('pauseTitle', v.title); text('pauseGoal', v.goal);
  hide('hint', !hintLevel() || s.moves.length > 0);      // the hints are about the first play
  text('restart', t(v.kind === 'match' ? 'restartMatch' : 'restart'));
  hide('restart', run.kind === 'daily');
  hide('skip', !maySkip());
  hide('leave', false); hide('finish', view.busy() || !canFinish(s));
  $('restart').disabled = !s.moves.length;
}
const maySkip = () => run?.kind === 'step' && stepOf(run.step).kind === 'puzzle' && !isDone(run.step) && !isPassed(run.step) && path.failed(save.data.p, run.step) >= 3;
$('resume').onclick = () => { if (!current()) return; words2(); show('play'); view.refresh?.(); thinking = performance.now(); if (run && canFinish(view.state())) tellEarly(view.state()); };
$('finish').onclick = () => stopHere();
$('hint').onclick = () => { show('play'); hint(); };
$('leave').onclick = () => { logEnd(run, 'left', { turn:view.state().turn }); view.close(); const { find } = run; run = null; find ? drawMoments(findOf(find)?.team) : drawPath(); };
// A match thrown away asks once more; a puzzle does not.
$('restart').onclick = () => {
  if (!current()) return;
  if (!run.from.puzzle && !asked) { asked = 1; text('restart', t('leaveSure')); return; }
  const r = run, s = view.state(), step = r.kind === 'step' && stepOf(r.step).kind === 'match'; if (save.close(r, d => { if (step) d.p = path.gaveUp(d.p, r.step, s); }) !== 'kept') return current(); logEnd(r, 'restart', { turn:view.state().turn }); again(r);
};
$('skip').onclick = () => skip();
function skip() {
  const r = run ?? ended.r, open = run && !ended, pass = d => { const out = path.pass(d.p, r.step); d.p = out.p ?? out; };
  if (open) { if (save.close(r, pass) !== 'kept') return current(); } else save.update(pass);
  if (open) logEnd(r, 'skipped', { turn:view.state().turn, tries:r.tries }); else log(r, 'skipped', { step:r.step, tries:r.tries });
  view?.close(); run = null;
  const next = nextId();
  if (next && newFor(next).length) enter(next); else drawPath();      // whoever joins is met even when the puzzle was left open
}
function again(r) {
  if (r.kind === 'step') return stepOf(r.step).kind === 'match' && needsChoice(stepOf(r.step)) ? (view?.close(), run = null, drawBefore(r.step)) : begin(r.step, r.from.on);
  if (r.kind === 'moment') return openMoment('', r.tries);
  if (r.kind === 'find') return openFind(r.find, '', r.tries);
  openDaily(r.day);
}

// ----- a match whose result is certain -----
// path.settled proves it by trying everything, a slice in each frame. A proof that goes against the score of now is not told: the card would show both. What is proven stays true for the rest of the match.
let verdict = null, weighs = 0;
function weigh(s) {
  const r = run, nth = ++weighs;
  if (r.from.puzzle || s.outcome || s.limit - s.turn < 2) return;      // with one play left there is nothing to save
  if (verdict?.uid === r.uid) return tellEarly(s);
  if (!path.settled) { if (stillWon(s)) tellEarly(s); return; }
  let g; try { g = path.settled(s); } catch (error) { console.error(error); return; }
  requestAnimationFrame(() => inSlices(g, () => nth === weighs && run === r && !ended, value => { if (value && (value === 'won') === s.goals[0] > s.goals[1]) { verdict = { uid:r.uid, value }; log(r, 'settled', { value, turn:s.turn }); } if (verdict?.uid === r.uid || stillWon(s)) tellEarly(s); }));
}
// The end of the match when everybody stands still from here on, or null when that does not win it. It is what the forecast shows, play after play.
// A won match is finished with it: goals, hearts, trophies and marks are those of playing on that way. True for the position it is asked for, not for the rest of the match.
function stillWon(s) { let x = s; while (!x.outcome) x = play(x, { calls:x.on.map(() => 'hold'), sub:null }); return x.outcome === 'won' ? x : null; }
const canFinish = s => !s.puzzle && !s.outcome && s.limit - s.turn > 1 && s.moves.length > 0 && Boolean(verdict?.uid === run?.uid || stillWon(s));
// Works on a generator for SLICE ms of each frame. done(value, late): late when it took more than the first slice.
const SLICE = 8;
function inSlices(g, alive, done, wait = () => {}, late = false) {
  if (!alive()) return;
  const until = performance.now() + SLICE; let x;
  try { do x = g.next(); while (!x.done && performance.now() < until); } catch (error) { console.error(error); x = { done:true, value:null }; }
  if (x.done) return done(x.value ?? null, late);
  wait(); requestAnimationFrame(() => inSlices(g, alive, done, wait, true));
}
// s: the position it is true for. A match that cannot be won any more goes on, and the line on the pitch says it. A match that is won may be finished on a page of its own.
// That page opens once, after the film, and not while the player is giving orders. Then it waits for the next play.
function tellEarly(s) {
  const r = run; if (verdict?.uid === r.uid && verdict.value !== 'won') return tellLost(r, s); if (r.earlyTold) return;
  const wait = () => {
    if (run !== r || ended || r.earlyTold || screen !== 'play') return;
    if (view.busy()) return requestAnimationFrame(wait);
    const x = view.peek?.(); if (x && (x.sub || x.sel >= 0 || x.coming >= 0 || x.calls?.some(c => c && c !== 'hold'))) return;
    if (canFinish(view.state())) drawEarly();
  };
  wait();
}
// Said once in each match, and again when the page was opened anew: with the play after which no win was possible any more, where that can be proved, or that too few plays are left.
let lostTold = '';
function tellLost(r, s) {
  if (lostTold === r.uid) return; lostTold = r.uid; const live = () => run === r && !ended, all = [r.from, ...states(r.from, s.moves)];
  const why = now => { const n = now.goals[1] - now.goals[0] + 1; return { g:t(n === 1 ? 'needOne' : 'needMany', { n }), k:playsWord(now.limit - now.turn) }; };
  const tell = words => { if (!live()) return; if (view.busy()) return requestAnimationFrame(() => tell(words)); const now = view.state(); if (now.outcome) return; view.news?.(() => words(now), r.kind === 'step' ? () => t('tryAgain') : null, () => stopHere(() => again(r))); };
  if (path.tooFew(s)) return tell(now => t('lostFew', why(now)));
  const back = i => { if (i < 0) return tell(now => t('lostPlain', why(now))); inSlices(path.winnable(all[i]), live, could => could === false ? back(i - 1) : tell(now => could ? t('lostBy', { ...why(now), n:i + 1 }) : t('lostPlain', why(now)))); };
  back(s.moves.length - 1);
}
// The match as it is, with the result it is certain to have. The plays that are left are not played.
const certain = s => ({ ...s, outcome:verdict.value === 'won' ? 'won' : s.goals[0] < s.goals[1] ? 'lost' : 'drew' });
function drawEarly() {
  const r = run, s = view.state(), sure = verdict?.uid === r.uid, end = stillWon(s);
  r.earlyTold = sure ? 'sure' : 'still'; words2(); show('early');
  cast('earlyCast', s.on.map(i => who(i, { mood:'glad' })));
  text('earlyTitle', t(sure ? 'earlyWon' : 'earlyStill')); text('earlyScore', s.goals.join(' : '));
  text('earlyText', t(sure ? 'earlyWonText' : 'earlyStillText', { k:playsWord(s.limit - s.turn), a:end.goals[0], b:end.goals[1] })); $('earlyFinish').onclick = () => stopHere(); $('earlyOn').onclick = playOn;
}
function playOn() { if (!current()) return; log(run, 'early', { on:true }); words2(); show('play'); view.refresh?.(); thinking = performance.now(); }
// Ends the match here. Then its card, or whatever the pressed button is for.
function stopHere(then = null) {
  if (!current()) return;
  const now = view.state(), end = verdict?.uid === run.uid && verdict.value !== 'won' ? null : stillWon(now), s = end ?? certain(now); log(run, 'early', { on:false }); settle(s, now.limit - now.turn, end ? { ...now, outcome:'won' } : s, !then);
  if (!ended) return;
  if (!then) return onEnd(s);
  view.close(); record(); then();
}
addEventListener('keydown', e => {
  if (!isPauseKey(e) || (e.key !== 'Escape' && onControl(e))) return;
  if (screen === 'play' && !ended) pause(); else if (screen === 'pause') $('resume').click(); else if (screen === 'early') playOn(); else if (screen !== 'path' && screen !== 'end') back();
});

// ----- after a match or puzzle -----
function onEnd(s) {
  if (!ended || ended.told) return;
  if (!s.puzzle || s.outcome === 'won') view?.close();      // a lost puzzle can still go back one play
  record();
  if (ended.r.kind === 'step' && !ended.r.from.puzzle && ended.first) wantsMoment(ended.r) ? look(ended) : looked(ended.r);
  drawEnd();
}
function record() {
  const { r, s, early, played } = ended; ended.told = true;
  if (r.kind === 'moment') log(r, 'moment', { solved:s.outcome === 'won' });
  if (r.kind === 'find') log(r, 'find', { id:r.find, solved:s.outcome === 'won' });
  logEnd(r, s.outcome, { step:r.step ?? r.find ?? r.day, try:r.tries, turn:played.turn, goals:s.goals, hearts:s.hearts, subs:s.subs, early:Boolean(early) || undefined });
}
// One position of a match that could have gone better, offered once for each match until it is solved. The search can take longer than
// a frame (inSlices). The card is there from the first slice on; the button joins when it is found.
const wantsMoment = r => !(save.data.p.eased ?? []).includes(r.step) && !save.data.owed.some(o => o.step === r.step);
// Its id comes from the match, so two pages that search the same match find one moment and not two.
const keepMoment = (r, found) => { const m = { uid:'m' + r.uid, step:r.step, send:r.send, ...found }; save.update(d => { if (d.look?.uid === r.uid) d.look = null; if (d.moment?.uid === m.uid || d.over.includes(m.uid) || d.owed.some(o => o.step === m.step)) return; d.moment = m; dropRun(d); }); return m; };
const looked = r => save.update(d => { if (d.look?.uid === r.uid) d.look = null; });
// The match whose last film a reload cut short: it is searched when the page opens.
function lookAgain() {
  const x = save.data.look; if (!x) return;
  if (rulesOf(x.from) !== RULES || !wantsMoment(x)) return looked(x);
  let played; try { played = { ...stateOf(x), outcome:x.outcome }; } catch (error) { console.error(error); return looked(x); }
  look({ r:x, played, late:true });
}
let looks = 0;
function look(mine) {
  const { r, played } = mine, nth = ++looks;
  let g = null; try { g = path.searchMoment(played); } catch (error) { console.error(error); return looked(r); }
  inSlices(g, () => nth === looks, (found, late) => {      // a later match may have ended since
    mine.looking = false;
    if (found && wantsMoment(r)) mine.moment = keepMoment(r, found); else looked(r);
    log(r, 'moment', { step:r.step, try:r.tries, offered:Boolean(mine.moment), aim:mine.moment?.aim, turn:mine.moment?.turn });
    if (!late && !mine.late) return;
    if (ended === mine && screen === 'end') drawMoment(); else if (screen === 'path') drawMomentGo();
  }, () => { mine.looking = true; });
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
// that was not taken, unless we kept the ball and scored soon after; else what is true of the plays after our last goal, or of all of them when we have none.
function turning(r, s) {
  const P = playsOf(r, s), scored = (x, side) => x.n.goals[side] > x.b.goals[side], g = P.findLastIndex(x => scored(x, 1));
  if (g >= 0) {
    let j = g; while (j >= 0 && P[j].b.side && !(j < g && (scored(P[j], 0) || scored(P[j], 1)))) j--;
    const x = P[j], lost = x && j < g && !scored(x, 0) && !scored(x, 1) && x.b.side === 0;      // else they had it from a kick-off
    if (!lost) return t('turnGoal', { n:g + 1, what:pitchSays(story(P[g].b, P[g].n)) });
    const no = x.n.acts[x.b.k] !== x.move.calls[x.b.k] ? pitchWords(lang()).why.no(nameOf(x.b.on[x.b.k])) + ' ' : '';
    return t('turnLost', { n:j + 1, what:no + pitchSays(story(x.b, x.n)), m:g + 1 });
  }
  const paid = i => { while (i < P.length && !P[i].b.side && !scored(P[i], 0)) i++; return i < P.length && !P[i].b.side; };
  const shot = P.findLast(({ b, n, move, i }) => b.side === 0 && !paid(i) && !scored({ b, n }, 0) && move.calls[b.k] !== 'shoot' && orders(b, b.k).includes('shoot') && !reply(b, b.k, 'shoot').cause
    && scored({ b, n:play(b, { calls:move.calls.map((c, k) => k === b.k ? 'shoot' : c), sub:null }) }, 0));      // played again with the shot, it is a goal
  if (shot) return t('turnShot', { n:shot.i + 1, name:nameOf(shot.b.on[shot.b.k]) });
  const last = P.findLastIndex(x => scored(x, 0)), rest = P.slice(last + 1), had = rest.filter(x => x.b.side === 0);
  const no = had.findLast(({ b }) => orders(b, b.k).includes('shoot'));      // open, and he did not want to: Kaan has just run
  if (no) return t('turnRest', { n:no.i + 1, name:nameOf(no.b.on[no.b.k]) });
  if (last < 0) return t('turnNone', { n:had.length, of:P.length });
  return rest.length ? t('turnAfter', { g:last + 1, n:had.length, of:rest.length }) : t('turnLate', { g:last + 1 });
}
// The play that decided a match won, in one sentence: the goal that put us ahead for good, and what opened the way to it.
function beaten(r, s) {
  const P = playsOf(r, s), lead = x => x.goals[0] - x.goals[1], g = P.findLastIndex(x => lead(x.n) > 0 && lead(x.b) <= 0);
  if (g < 0) return '';
  const { b, move } = P[g], name = nameOf(b.on[b.k]), at = b.pos[b.k], was = g && lead(P[g - 1].n) === lead(P[g - 1].b) ? P[g - 1] : null;      // was: the play before, unless a kick-off lies between
  const of = kind => was?.n.events.find(e => e.t === kind), pass = of('pass'), stop = of('stop'), step = was?.n.events.find(e => e.t === 'move' && e.ball);
  const what = move.sub && move.sub[0] === b.k ? 'beatFresh' : pass ? (pass.through ? 'beatThrough' : 'beatPass') : stop ? (was.b.intent.acts.length > 1 ? 'beatBoth' : 'beatStop') : of('tackle') ? 'beatTackle'
    : step ? (col(step.from) !== col(step.at) ? 'beatSide' : 'beatUp') : 'beatOpen';
  return t('decided', { n:g + 1, what:t(what, { name, other:pass ? nameOf(was.b.on[pass.k]) : '', c:'KLMN'[col(at)], r:rowOf(at) + 1 }) });
}
// Who scored and when: [{ id, n }].
const goalsOf = (r, s) => playsOf(r, s).flatMap(({ b, n, i }) => n.events.filter(e => e.t === 'goal' && !e.side).map(e => ({ id:b.on[e.i], n:i + 1 })));
// The part of the card that waits for the search. The buttons keep their places: the first is shut until then, and when nothing
// is found "Play again" moves down to where it was already.
function drawMoment() {
  const { r, s, moment, looking } = ended, replay = t('playAgain');
  if (s.outcome === 'won') {      // a side offer in one button. The way on stays where it is, and so does this place when nothing is found.
    const b = $('third'), had = !b.hidden; hide('moment', true); hide('third', !looking && !moment && !had); b.disabled = !moment; b.className = 'over' + (looking || moment ? '' : ' empty'); b.onclick = () => openMoment();
    b.replaceChildren(el('b', t(looking ? 'looking' : 'yourMoment') + (moment && pays(save.data.p, r.step) ? ' · ♥' : '')), el('small', moment ? t(moment.aim === 'score' ? 'momentWonFind' : 'momentWonStop', { n:moment.turn }) : '\u00a0')); return;
  }
  hide('moment', !moment); if (moment) text('momentText', [t(moment.aim === 'score' ? 'momentFind' : 'momentStop', { n:moment.turn, k:playsWord(moment.plays) }), pays(save.data.p, r.step) ? t('momentPays') : ''].join(' ').trim());
  $('next').disabled = looking;
  if (looking || moment) { button('next', t(looking ? 'looking' : 'solveIt'), () => openMoment()); button('second', replay, () => again(r)); }
  else { button('next', replay, () => again(r)); button('second', ''); }
}
function drawEnd() {
  const { r, s, news, cups, joined, dailyNew } = ended, won = s.outcome === 'won', st = r.step && stepOf(r.step), puzzle = Boolean(r.from.puzzle), next = nextId();
  const fresh = next && r.kind === 'step' ? newFor(next) : [], guest = won && puzzle && fresh.length === 1 && fresh[0][0] === 'p' && joined.length ? joined[0] : -1;
  const ch = r.kind === 'step' && chapterOf(r.step), six = won && r.kind === 'step' && news.length > 0 && r.step === CHAPTERS[5].steps.at(-1), all = won && r.kind === 'step' && !next && r.step === STEPS.at(-1).id, goals = puzzle ? [] : goalsOf(r, s);
  words2(); show('end'); document.body.dataset.result = won ? 'won' : s.outcome === 'drew' ? 'drew' : 'not';
  text('outcome', puzzle ? t(won ? 'solved' : 'notSolved') : t(s.outcome)); $('third').disabled = false; $('third').className = '';
  text('score', puzzle ? '' : `${s.goals[0]} : ${s.goals[1]}`); hide('score', puzzle);
  hide('scorers', !goals.length); text('scorers', goals.length ? t('scorers', { list:goals.map(g => t('inPlayN', { name:nameOf(g.id), n:g.n })).join(', ') }) : '');
  text('report', (ended.early ? t('stoppedWith', { k:playsWord(ended.early) }) + ' ' : '') + (won ? [puzzle ? '' : beaten(r, s), r.kind === 'step' && !ended.early ? say(st.win) : r.kind === 'find' ? foundWord(r, s) : r.kind === 'moment' && r.aim ? t(r.aim === 'score' ? 'momentSolvedGoal' : 'momentSolvedStop') : ''].filter(Boolean).join(' ') : puzzle ? lastPlay(r, s) + (r.kind === 'step' ? ' ' + t('goalWas', { goal:say(st.goal) }) : '') : [r.kind === 'step' ? t(s.outcome === 'drew' ? 'drewNote' : 'lossFree') : '', turning(r, s), r.kind === 'daily' ? t('turnTip') : ''].filter(Boolean).join(' ')));
  const dots = won && ch && !isLast(ch);      // the way through the chapter, so only when a step of it is done
  hide('endDots', !dots); $('endDots').replaceChildren(...(dots ? dotsOf(ch, ch.steps.map(id => markOf(id, next))) : []));
  // The one who joins stands in front and speaks. After the last team everybody comes, with the cup.
  const mood = won ? 'glad' : s.outcome === 'drew' ? 'even' : 'low', team = guest >= 0 ? [guest] : six || all ? IDS : won ? [...new Set([...s.on, ...goals.map(g => g.id)])] : s.on;
  const crowd = team.map(i => { const e = who(i, { mood:i === guest ? 'glad' : mood }); if (won && goals.some(g => g.id === i)) e.classList.add('scorer'); return e; });
  if (six || all) crowd.splice(3, 0, drawn(cup(true), 'prize')); else if (!puzzle) crowd.push(drawn(captain(r.from.team, { mood:won ? 'low' : s.outcome === 'drew' ? 'even' : 'glad' }), 'who rival'));
  cast('endCast', crowd);
  hide('endSay', guest < 0); text('endSay', guest < 0 ? '' : hello(guest)); if (guest >= 0) meet('p' + guest);
  const p = save.data.p, sore = r.kind === 'step' ? people().flatMap(i => p.sore[i] === ended.sore[i] || p.sore[i] >= 0 ? [] : [t('peaceNow', { name:nameOf(i), other:nameOf(ended.sore[i]) })]) : [];
  const lines = [...joined.map(i => t('joined', { name:nameOf(i) })), ...(six ? [t('yourCup')] : []), ...news.map(newsText).filter(Boolean), ...sore, ...(dailyNew ? [t('dailyOpen')] : []), ...(r.kind === 'find' && won ? [t('findsHere', { n:findsOf(r.from.team).filter(m => isFound(m.id)).length, of:findsOf(r.from.team).length })] : []), ...(cups.length > 1 ? [t('newCups', { n:cups.length })] : cups.map(c => t('newCup', { text:t('cup_' + c) }))), ...(all ? [t('pathDone')] : [])];
  $('news').replaceChildren(...[...new Set(lines)].map(x => el('li', x)));
  hide('toPath', false); hide('gift', true); hide('moment', true); $('next').disabled = false; button('third', ''); button('second', ''); share.show(r.kind === 'daily');
  tomorrow($('tomorrow'), { on:r.kind === 'daily', zone:'utc', day:r.day, lang });
  const replay = t(puzzle ? 'tryAgain' : 'playAgain');
  if (r.kind === 'moment') {
    if (won && owedOf(r)) return giveHeart(r);
    if (won) return onward(r);
    backOrAgain(r, s, replay); button('third', t('momentSkip'), () => { dropMoment(r); enter(r.step); });
  } else if (r.kind === 'find') {
    const { team } = findOf(r.find), more = nextFind(team), all = () => drawMoments(more && won ? more.team : team);
    if (won) { button('next', more ? t('next', { title:say(more.title) }) : t('toMoments'), () => more ? openFind(more.id) : all()); button('second', t('playAgain'), () => again(r)); button('third', more ? t('toMoments') : '', all); hide('toPath', Boolean(more)); }      // three buttons, as after a drill: Next stays at its place
    else { backOrAgain(r, s, replay); button('third', hintLevel() ? t('hint') : t('toMoments'), hintLevel() ? () => { again(r); hint(); } : all); }
  } else if (r.kind === 'daily') { button('next', replay, () => again(r)); if (!learned()) button('second', t('toLessons'), () => enter(nextId())); }
  else if (won) {
    button('next', next ? t('next', { title:fresh.length && guest < 0 ? say(chapterOf(next).name) : titleOf(stepOf(next)) }) : t('toPath'), () => next ? enter(next) : drawPath());
    if (!next) hide('toPath', true);
    button('second', next === r.step ? '' : t('playAgain'), () => enter(r.step));
    if (!puzzle) drawMoment();
  } else if (puzzle) {
    backOrAgain(r, s, replay);
    button('third', maySkip() ? t('skip') : hintLevel() ? t('hint') : '', () => maySkip() ? skip() : (again(r), hint()));
  } else drawMoment();
}
// Back from the card of a puzzle: the last play is taken back and the puzzle goes on.
// The pitch goes back to the last position from which the puzzle can still be solved; that may be more than one play.
// When that is the first position, one button says it: the way back and the new try would be the same.
function backOrAgain(r, s, replay) {
  const n = view?.backBy?.() || 1;
  if (n >= s.moves.length) { button('next', replay, () => again(r)); button('second', ''); return; }
  button('next', n > 1 ? t('backMore', { n }) : t('backOne'), backOne); button('second', replay, () => again(r));
}
function backOne() {
  const r = ended.r; run = null;      // the pitch tells of the step back; it is saved below, under a name of its own
  Object.assign(r, { uid:uid(), rev:undefined, at:0 }); if (r.kind === 'find') r.tries++;      // for the hints: they count the tries that ended
  ended = null;
  words2(); show('play');
  if (!view?.back()) {      // after a reload the pitch has nothing to go back to
    r.moves = r.moves.slice(0, -1); run = r; const s = r.moves.reduce(play, structuredClone(r.from)); screenOf().open(s, describe(r));
  }
  run = r; const how = save.keep(r, view.state()); if (how !== 'kept') return elsewhere(how);
  logStart(r, { mode:r.kind === 'step' ? 'puzzle' : r.kind, back:true }); thinking = performance.now();
}

// ----- your moment -----
// Whether a run plays this moment. A run from before runs carried the number of their moment (`of`) is known by what it plays.
const belongs = (r, m) => r.of ? r.of === m.uid : r.step === m.step && r.turn === m.turn && String(r.from?.pos) === String(m.state.pos);
// Inside a change of the save: the run of a moment that is gone or replaced goes too, or it would open in place of the next one.
const dropRun = d => { const r = d.open.moment; if (r && !(d.moment && belongs(r, d.moment))) { d.over.push(r.uid); delete d.open.moment; } };
function openMoment(note = '', tries = 0) {
  save.sync(); if (save.data.open.moment) { const r = save.data.open.moment; if (!save.data.moment || !belongs(r, save.data.moment)) save.update(dropRun); }
  const m = save.data.moment, going = save.data.open.moment;
  if (!m) return drawPath(note && t(note));
  if (going && going.uid !== run?.uid) return resume(going);
  if (rulesOf(m.state) !== RULES) { dropMoment(); return drawPath(t('oldMoment')); }
  openRun({ uid:uid(), slot:'moment', kind:'moment', of:m.uid, step:m.step, aim:m.aim, turn:m.turn, tries:tries + 1, from:m.state, moves:[] }, m.state, note);
}
// r: the run whose moment goes. Another tab may have put a new one in its place, and that one stays.
function dropMoment(r = null) { const m = save.sync().moment, id = m && (!r || belongs(r, m)) ? m.uid : ''; save.update(d => { if (id && d.moment?.uid === id) { d.over.push(id); d.moment = null; dropRun(d); } }); }
function drawMomentGo() {
  if (save.data.moment && rulesOf(save.data.moment.state) !== RULES) dropMoment();      // saved under other rules: it cannot be played, so nothing is offered for it
  const m = save.data.moment, heart = m && pays(save.data.p, m.step), gift = save.data.owed[0];
  hide('giftGo', !gift); if (gift) text('giftGo', '♥ ' + t('momentGift'));
  hide('momentGo', !m); if (m) text('momentGo', (heart ? '♥ ' : '') + t(isDone(m.step) ? 'momentExtra' : 'momentWaits'));
  // From a match that was not won it comes first. From a match that was won it is an extra: below the way on, and not in the colour of a fault.
  const extra = Boolean(m && isDone(m.step)); $('momentGo').className = extra ? 'slim' : 'slim moment'; $(extra ? 'extra' : 'waiting').append($('momentGo'));
}
// After a solved moment: its match again while that is not won, else the next step of the path.
function onward(r) {
  const next = isDone(r.step) ? nextId() : r.step;
  button('next', next === r.step ? t('playAgain') : next ? t('next', { title:titleOf(stepOf(next)) }) : t('toPath'), () => next ? enter(next) : drawPath()); hide('toPath', !next);
}
// The heart a solved moment owes: of the one just solved, or of the one the path asked about.
const owedOf = r => save.data.owed.find(o => o.uid === r.of) ?? (r.of ? null : save.data.owed.find(o => belongs(r, o)) ?? null);
// It waits in the save until somebody gets it, also over a reload and over later matches.
function openGift() {
  save.sync(); const m = save.data.owed[0]; if (!m) return drawPath();
  ended = { r:{ kind:'moment', of:m.uid, step:m.step, aim:m.aim, turn:m.turn, from:m.state, send:m.send }, s:{ ...m.state, outcome:'won' }, news:[], cups:[], joined:[], told:true }; run = null; drawEnd();
}
$('giftGo').onclick = () => openGift();
function giveHeart(r) {
  const { uid:id, step } = owedOf(r), full = i => save.data.p.hearts[i] >= HEARTS, here = people().slice().sort((a, b) => a - b);
  const close = words => { hide('gift', true); hide('toPath', false); text('report', words); button('second', ''); onward(r); $('next').focus({ preventScroll:true }); };
  if (here.every(full)) { save.update(d => { d.owed = d.owed.filter(o => o.uid !== id); if (!d.over.includes(id)) d.over.push(id); }); return close(t('momentFull')); }
  hide('gift', false); button('next', ''); button('second', ''); hide('toPath', true);
  $('gifts').replaceChildren(...here.map(i => {
    const n = save.data.p.hearts[i], b = live('button', 'gift-' + i, undefined, () => {
      let given = false;      // only a heart that is really added uses the reward up: another tab may have given this one the third heart meanwhile
      save.update(d => {
        if (!d.owed.some(o => o.uid === id)) return; const p = path.easeWith(d.p, step, i, true); if (p.hearts[i] <= d.p.hearts[i]) return;
        d.p = p; d.owed = d.owed.filter(o => o.uid !== id); d.over.push(id); given = true;
      });
      if (given) log(r, 'moment', { given:i }); else if (owedOf(r)) return giveHeart(r);
      close(given ? t('momentGiven', { name:nameOf(i) }) : t('over'));
    });
    b.className = 'pick'; b.disabled = full(i); b.setAttribute('aria-label', `${nameOf(i)}, ${t('hearts', { n })}`);
    b.append(drawn(person(i, { mood:'calm' }), 'who'), el('b', nameOf(i)), hearts(n));
    return b;
  }));
}

// ----- the moments: positions out of matches, six for each opponent (moments.js) -----
// Loaded on its own, so the page works without that file; then the moments are not there. An opponent's six open when the match against
// that opponent is won or passed (today `clean()` of path.js lets nobody pass a match). Solved ones are ids in the save (`found`). They give no heart: hearts come from your own matches.
const finds = await import('./moments.js').catch(error => { console.error(error); return null; });
const FINDS = (finds?.MOMENTS ?? []).map(m => ({ ...m, team:typeof m.team === 'string' ? CHAPTERS.find(c => c.id === m.team).team : m.team }));
const findOf = id => FINDS.find(m => m.id === id), findsOf = team => FINDS.filter(m => m.team === team), isFound = id => save.data.found.includes(id), TEAMS = CHAPTERS.filter(c => !isLast(c));
const findsOpen = team => { const id = TEAMS.find(c => c.team === team)?.steps.findLast(id => stepOf(id).kind === 'match'); return Boolean(id) && (isDone(id) || isPassed(id)); };
// The sentence of a moment tells its own way to solve it, with names. Somebody who found another way reads what is true of every way.
const foundWord = (r, s) => { const { win, line, aim } = findOf(r.find), same = s.moves.length === line.length && s.moves.every((m, i) => String(m.calls) === String(line[i].calls) && String(m.sub ?? '') === String(line[i].sub ?? '')); return same && win ? say(win) : t({ score:'foundGoal', ball:'foundBall' }[aim] ?? 'foundStop'); };
// The next one not solved: of this opponent, else of the first open opponent that has one.
// A position that needs a change waits for the drill that teaches one. Solved ones stay open.
const CHANGE = '4.3', needsChange = m => m.line.some(x => x.sub), findReady = m => isFound(m.id) || Boolean(save.data.open['find:' + m.id]) || !needsChange(m) || isDone(CHANGE) || isPassed(CHANGE);
const nextFind = team => [team, ...TEAMS.map(c => c.team)].filter(findsOpen).flatMap(findsOf).find(m => !isFound(m.id) && findReady(m)) ?? null;
const findCups = done => [...(TEAMS.some(c => findsOf(c.team).length && findsOf(c.team).every(m => done.includes(m.id))) ? ['six'] : []), ...(FINDS.every(m => done.includes(m.id)) ? ['every'] : [])];
function openFind(id, note = '', tries = 0) {
  if (!findOf(id)) return drawPath(); if (!findReady(findOf(id))) return drawMoments(findOf(id).team);
  const going = save.sync().open['find:' + id]; if (going) return resume(going);
  const x = finds.openMoment(id), from = x.state ?? x;
  openRun({ uid:uid(), slot:'find:' + id, kind:'find', find:id, aim:from.aim, tries:tries + 1, from, moves:[] }, from, note);
}
function drawMomentsGo() {
  hide('momentsGo', !FINDS.length); const open = TEAMS.map(c => c.team).filter(findsOpen).flatMap(findsOf);
  text('momentsCount', open.length ? t('stepOf', { i:open.filter(m => isFound(m.id)).length, n:open.length }) : t('afterFirst'));
}
$('momentsGo').onclick = () => drawMoments();
let findTeam = -1;
function drawMoments(team = findTeam >= 0 ? findTeam : nextFind(-1)?.team ?? TEAMS[0].team) {
  findTeam = team; words2(); show('moments'); save.sync();
  const mine = findsOf(team), open = findsOpen(team), next = open ? mine.find(m => !isFound(m.id) && findReady(m)) : null, name = say(TEAMS.find(c => c.team === team).name);
  $('findTeams').replaceChildren(...TEAMS.map(c => {
    const own = findsOf(c.team), shut = !findsOpen(c.team), n = own.filter(m => isFound(m.id)).length, b = live('button', 'findTeam-' + c.id, undefined, () => redraw(() => drawMoments(c.team)));
    b.className = 'pick head' + (c.team === team ? ' on' : '') + (shut ? ' far' : ''); b.setAttribute('aria-pressed', String(c.team === team)); b.setAttribute('aria-label', say(c.name) + ', ' + (shut ? t('shut') : t('stepOf', { i:n, n:own.length })));
    b.append(drawn(captain(c.team, { headOnly:true, mood:!shut && n === own.length ? 'low' : 'calm' }), 'face'), shut ? drawn(lock) : el('small', `${n}/${own.length}`));
    return b;
  }));
  text('findName', name); text('findNote', t(open ? 'findsAbout' : 'findsShut', { name }));
  $('findList').replaceChildren(...(open ? mine : []).map((m, n) => {
    const li = el('li'), on = isFound(m.id), b = live('button', 'find-' + m.id, undefined, () => openFind(m.id)), words = el('span');
    const shut = !findReady(m); b.disabled = shut;
    b.className = 'step ' + (on ? 'done' : m === next ? 'now' : shut ? 'shut' : 'open'); words.append(el('b', say(m.title)), el('small', shut ? t('findChange', { name:titleOf(stepOf(CHANGE)) }) : aimWord(m.aim, m.plays) + ' · ' + t('findWas', { n:m.was.play, a:m.was.goals[0], b:m.was.goals[1] })));
    b.append(el('i', on ? '✓' : String(n + 1), 'dot ' + (on ? 'done' : m === next ? 'now' : 'open')), words, el('em', save.data.open['find:' + m.id] ? t('inPlay') : on ? t('done') : ''));
    li.append(b); return li;
  }));
  const go = next ?? nextFind(team);
  hide('findGo', !go); if (go) { text('findGo', t('next', { title:say(go.title) }) + (go.team === team ? '' : ' · ' + say(TEAMS.find(c => c.team === go.team).name))); $('findGo').onclick = () => openFind(go.id); }
}

// ----- today's match -----
// Version 3's days begin on a date path.js knows. Before it the button is shut and says the date; nothing else happens.
const dailyBegun = () => Boolean(path.daily(utcDay()));
function firstDay() {
  let at = Date.parse(utcDay() + 'T00:00:00Z'); for (let i = 0; i < 400 && !path.daily(utcDay(at)); i++) at += 864e5;
  return new Intl.DateTimeFormat(lang(), { day:'numeric', month:'long', timeZone:'UTC' }).format(at);
}
const dailyOpen = () => learned() || Boolean(old) || query.has('daily');
function dailyNote() {
  if (!dailyBegun() || !dailyOpen()) return '';      // the button itself says when; pressed while shut, the page says it in a sentence
  return learned() || save.data.days[utcDay()] ? '' : t('dailyLessons');      // here by a link or from the first season: the lessons are offered, not asked for
}
function openDaily(day = utcDay(), note = '') {
  const d = path.daily(day);
  if (!d) return;
  const slot = 'daily:' + day, going = save.sync().open[slot];
  if (going) return resume(going);
  const from = d.args.pos ? setPuzzle(d.args) : start(d.args);
  openRun({ uid:uid(), slot, kind:'daily', day, title:d.title, tries:save.data.days[day] ? 2 : 1, from, moves:[] }, from, note);
}
// The button starts the match it names, also when midnight has passed since it was drawn.
$('daily').onclick = () => { if (!dailyBegun()) return; if (dailyOpen()) path.daily(shownDay) ? openDaily(shownDay) : drawPath(); else drawPath(t('dailyShut', { name:say(DAILY_AFTER.name) })); };
// A link names its day: ?daily=2026-12-31. Without one, or with a day that has not come, it means today.
let linkUsed = false;      // its match has been played to the end since this page was opened
const asked1 = query.get('daily'), linked = asked1 && asked1 <= utcDay() && path.daily(asked1) ? asked1 : '';
// The match of an earlier day that can be played: the one of the link, played before or not, or the last one left open. The first result of a day stays.
function earlierDay() {
  const today = utcDay(), open = Object.values(save.data.open).filter(r => r.kind === 'daily' && r.day < today).map(r => r.day).sort();
  return linked && linked < today && (open.includes(linked) || !linkUsed) ? linked : open.at(-1) ?? '';
}
// The result and when the goals fell, not how: a friend can still play the same match.
const MARK = { hit:'🟦', near:'🟥', miss:'⬜' };
function shareWords() {
  const { r, s } = ended, first = save.data.days[r.day] ?? { goals:s.goals, outcome:s.outcome, marks:[] };
  return [t('shareTitle', { day:t.day(r.day) }), `${(first.marks ?? []).map(m => MARK[m] ?? '').join('')} ${first.goals.join('-')}`.trim(), `${siteOf(location.origin)}/substitute/?daily=${r.day}&src=friend`].join('\n');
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
// Two short pages, each of which fits the smallest phone: a play, then passes and players.
const HOW = [['rule1','howTouch','rule2','rule5','rule6'], ['rule3','rule4','howPeople','howHearts'], ['howLegs','howOff','ruleOurs','ruleArrive']], PAGE = ['howFirst','howSecond','howThird'];
function drawHow(at = 0) {
  words2(); show('how'); window.scrollTo(0, 0);
  $('rules').replaceChildren(...HOW[at].map(k => el('li', t(k)))); $('rules').setAttribute('start', String(HOW.slice(0, at).flat().length + 1)); $('rules').className = ['','second','third'][at];
  const then = (at + 1) % HOW.length; text('howMore', t(PAGE[then])); $('howMore').onclick = () => redraw(() => drawHow(then));
}
let panel = null;
function drawSettings() { words2(); show('settings'); panel ??= set.panel($('prefs'), { label:id => t('set_' + id), name:(id, v) => t(v), onChange:() => document.body.classList.toggle('still', set.get('motion') === 'still') }); panel(); }

// Another tab changed the save.
addEventListener('storage', e => { if (!auto && e.key === KEY) { save.check(); refresh(); } });
function refresh() {
  if (screen === 'path') drawPath(); else if (screen === 'squad') drawSquad(); else if (screen === 'chapter') drawChapter(chapterAt); else if (screen === 'moments') drawMoments();
  else if (run && !ended && ['play','pause','early'].includes(screen) && !view.busy()) current();
}
addEventListener('pageshow', e => { if (e.persisted && !auto) { save.check(); refresh(); } });

drawPath();
if (!auto) lookAgain();
if (query.has('daily') && !auto) openDailyLink();
// A shared link shows the path with today's match ready, so the recording notice has been seen before anything starts.
function openDailyLink() {
  if (!dailyBegun()) return;      // the button itself says the date
  const b = $(linked && linked === earlierDay() ? 'dailyOld' : 'daily');
  text('dailyNote', b.id === 'dailyOld' ? '' : dailyNote() || t('dailyOpen')); b.classList.add('call'); b.focus({ preventScroll:true });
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
