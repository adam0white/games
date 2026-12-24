// A club's tables use the same links as a friend would open. Keep codes out of button text.
import { ROOM_GAMES, labelWords, setTable, removeTable } from './clubroom.js';
import { clubs } from '../kit/club.js';
import { newCode } from '../kit/room.js';
import { lendLabel } from '../kit/my-name.js';
import { fnv1a } from '../kit/seed.js';
import { settings } from '../kit/settings.js';
import { read, write } from '../kit/save.js';
import { gameOf } from './art.js';
import { utcDay, withLang } from './dailies.js';
import { gameName } from './names.js';
import { BOARDS, botChip, botLabel, el, scoreText } from './pulse.js';

const QUIET_KEY = 'kit-room:quiet', RESIDENTS_KEY = 'kit:room:residents';

// Rank names independently of scores, day and board order. Careful plays both games.
const dailyGames = ['lantern-daily', 'sling-daily'];
export function residents(code, botRows) {
  const byName = new Map();
  for (const { game, n, s, bot } of botRows) {
    if (bot !== true || !dailyGames.includes(game) || s < 1) continue;
    if (!byName.has(n)) byName.set(n, {});
    byName.get(n)[game] = s;
  }
  const rank = n => fnv1a(code + ':' + n);
  const names = [...byName.keys()].sort(); // Break hash ties by name in every language.
  return names.sort((a, b) => rank(a) - rank(b)).slice(0, 2)
    .map(n => ({ n, scores: byName.get(n) }));
}

function renderResidents(doc, picks, { t, num, lang, link }) {
  const block = el(doc, 'section', 'club-residents');
  block.append(el(doc, 'h4', null, t('clubResidents')));
  picks.forEach(({ n, scores }, i) => {
    const games = dailyGames.filter(g => scores[g]);
    // Invite to both dailies when the pair can cover them.
    const daily = games.find(g => !picks[1 - i]?.scores[g]) ?? games[0];
    const row = el(doc, 'div', 'club-resident');
    const name = el(doc, 'b', null, botLabel(n, t));
    name.append(doc.createTextNode(' '), botChip(doc, t));
    row.append(name);
    for (const g of games) {
      row.append(el(doc, 'span', 'score', gameName(gameOf(g), lang) + ' · ' + scoreText(g, scores[g], { t, num })));
    }
    const invite = el(doc, 'a', 'club-beat-' + i + ' club-beat', t(daily === 'lantern-daily' ? 'clubBeatRiver' : 'clubBeatGarden'));
    invite.setAttribute('href', link(BOARDS[daily]));
    row.append(invite);
    block.append(row);
  });
  return block;
}

// Lab options in this page's own address go along to the game (docs/agent-play.md), so an agent's run stays marked as one.
const LAB = ['labRunSource', 'labNoAutoPause', 'keys', 'hint'];
export function withLab(href, search = globalThis.location?.search ?? '') {
  const from = new URLSearchParams(search), add = LAB.filter(k => from.has(k)).map(k => `${k}=${encodeURIComponent(from.get(k))}`);
  return add.length ? href + (href.includes('?') ? '&' : '?') + add.join('&') : href;
}

function age(t, now, { t: word, num }) {
  const minutes = Math.floor((now - t) / 60000);
  if (minutes < 1) return word('clubNow');
  if (minutes < 60) return word('clubMinutes', { n: num(minutes) });
  return word('clubHours', { n: num(Math.floor(minutes / 60)) });
}

export function renderRoom(doc, club, room, { t, num, lang, link = href => withLab(withLang(href, lang)), view = {}, changed, botRows = [] }) {
  const box = el(doc, 'section', 'club-room');
  const lend = () => { const me = (view.room ?? room).here?.find(p => p.me); lendLabel(me ? labelWords(me.w, lang) : ''); }; // the name to start with (kit/my-name.js)
  const title = g => g === 'lantern-race' ? t('clubRace') : gameName(g, lang);
  if (room.here) {
    const here = el(doc, 'p', 'club-here');
    here.append(el(doc, 'b', null, t('clubHere')));
    for (const person of room.here) {
      const label = labelWords(person.w, lang);
      here.append(el(doc, 'span', 'club-label', person.me ? t('clubYou', { label }) : label));
    }
    box.append(here);
    if (!room.here.some(p => !p.me)) box.append(el(doc, 'p', 'club-line', t('clubSolo')));
  }

  const note = el(doc, 'p', 'club-room-note', view.error ? t(view.error) : '');
  note.setAttribute('role', 'status');
  const buttons = [];
  function button(cls, text, press) {
    const b = el(doc, 'button', cls, text);
    b.type = 'button'; b.onclick = press; b.disabled = !!view.busy;
    buttons.push(b);
    return b;
  }
  async function change(request, success) {
    if (view.busy) return;
    view.pendingRead = null; // A read begun before Take away must not put the table back.
    view.busy = true; view.error = ''; note.textContent = '';
    for (const b of buttons) b.disabled = true;
    const out = await request();
    view.busy = false;
    for (const b of buttons) b.disabled = false;
    if (out.ok) return success();
    view.error = out.error === 'many' ? 'clubMany' : out.error === 'rest' ? 'clubRoomRest' : 'clubRoomOff';
    note.textContent = t(view.error);
    changed?.(out.error);
  }

  const list = el(doc, 'ul', 'club-tables');
  for (const table of room.tables) {
    const { g, code, w } = table, game = ROOM_GAMES.find(item => item.g === g);
    const row = el(doc, 'li', 'club-table');
    const by = t('clubBy', { label: labelWords(w, lang) });
    row.append(el(doc, 'b', null, title(g)), el(doc, 'span', 'club-by', by + ' · ' + age(table.t, room.now, { t, num })));
    const tools = el(doc, 'div', 'club-tools');
    const sit = el(doc, 'a', 'club-sit-' + code + ' club-sit', t('clubSit'));
    sit.setAttribute('aria-label', t('clubSit') + ' · ' + title(g));
    sit.setAttribute('href', link(game.href(code, table.mine === true)));
    sit.addEventListener('click', lend);
    tools.append(sit);
    if (table.mine) {
      // A second tap takes it away, as with Leave. `view` keeps the first one through a redraw.
      const sure = view.armed === code;
      const take = button('club-take-' + code + ' club-take' + (sure ? ' armed' : ''), t(sure ? 'clubTakeSure' : 'clubTake'), () => {
        if (view.armed !== code) {
          view.armed = code; clearTimeout(view.disarm); view.disarm = setTimeout(() => { if (view.armed === code) { view.armed = ''; changed?.(); } }, 5000);
          view.disarm?.unref?.(); changed?.(); return;
        }
        clearTimeout(view.disarm); // it stays as it is until the server answers
        const hadFocus = doc.activeElement === take;
        return change(() => removeTable(club, code).then(answer => { view.armed = ''; return answer; }), () => {
          // An unchanged row may have survived a newer answer.
          const latest = view.room ?? room;
          latest.tables = latest.tables.filter(item => item.code !== code);
          if (row.contains(doc.activeElement) || (hadFocus && doc.activeElement === doc.body)) set.focus(); // focus anywhere in the row leaves with it
          row.remove();
          changed?.();
        });
      });
      take.setAttribute('aria-label', t(sure ? 'clubTakeSure' : 'clubTake') + ' · ' + title(g));
      tools.append(take);
    }
    row.append(tools); list.append(row);
  }
  const tools = el(doc, 'div', 'club-tools');
  const choices = el(doc, 'div', 'club-tools club-choices');
  const set = button('club-set', t('clubSet'), () => expand(!view.expanded));
  function expand(open) {
    view.expanded = open; choices.hidden = !open;
    set.setAttribute('aria-expanded', String(open));
  }
  expand(!!view.expanded);
  for (const game of ROOM_GAMES) {
    choices.append(button('club-game-' + game.g, title(game.g), () => {
      const code = newCode();
      return change(() => setTable(club, game.g, code), () => {
        if ((view.box ?? box).isConnected !== false && view.sheet?.open !== false) {
          lend();
          doc.defaultView.location.href = link(game.href(code, true));
        }
        changed?.();
      });
    }));
  }
  tools.append(set);
  box.append(list, tools, choices, note);
  const picks = residents(club.c, botRows);
  if (picks.length) box.append(renderResidents(doc, picks, { t, num, lang, link }));
  return box;
}

// People, minutes and residents change every few seconds. They are changed in place, so that a button about to be pressed
// is still the same button; only a change to the tables or the buttons draws the room again. Returns whether that was enough.
const LOOSE = ['.club-here', '.club-line', '.club-residents'];
function freshen(old, next) {
  const bare = box => { const b = box.cloneNode(true); for (const s of LOOSE) b.querySelector(s)?.remove(); for (const by of b.querySelectorAll('.club-by')) by.textContent = ''; return b; };
  if (!bare(old).isEqualNode(bare(next)) || LOOSE.some(s => !old.querySelector(s) !== !next.querySelector(s))) return false;
  const by = next.querySelectorAll('.club-by');
  old.querySelectorAll('.club-by').forEach((e, i) => { if (e.textContent !== by[i].textContent) e.textContent = by[i].textContent; });
  for (const s of LOOSE) {
    const a = old.querySelector(s), b = next.querySelector(s);
    if (a && !a.isEqualNode(b)) a.replaceWith(b);
  }
  return true;
}

// Server timestamps need only the elapsed time on this page. Expire data even between retries.
function current(view) {
  if (!view?.room) return null;
  const { room } = view, elapsed = Math.max(0, Date.now() - view.received);
  const now = room.now + elapsed, here = elapsed <= 90000 ? room.here : null;
  let next = here ? 90001 - elapsed : Infinity;
  const tables = room.tables.filter(({ g, t }) => {
    const ttl = g === 'duel' || g === 'lantern-race' ? 20 * 60000 : 24 * 3600000;
    const age = now - t;
    if (age > ttl) return false;
    const unit = age < 3600000 ? 60000 : 3600000;
    next = Math.min(next, ttl - age + 1, unit - age % unit);
    return true;
  });
  return { now, here, tables, next };
}

// The public score read can redraw the cards at any time. Keep the room, its picker and the last
// request time independent of those redraws. A room update replaces only its own section.
export function startRooms(doc, { t, num, roomRead, getPulse, awaitingInvite = () => false }) {
  const sheet = doc.getElementById('clubsSheet'), list = doc.getElementById('clubs');
  const prefs = settings('club', {
    residents: { key: RESIDENTS_KEY, values: ['0', '1'], def: '1' },
  });
  // settings.get remembers choices on this page. A different tab can withdraw presence at any time.
  let unsavedOptOut = false;
  const quiet = () => read(QUIET_KEY) === '1' || unsavedOptOut;
  const showBots = () => prefs.get('residents') === '1';
  function toggle(cls, word, checked, change) {
    const setting = el(doc, 'label', cls), check = el(doc, 'input'), caption = el(doc, 'span');
    check.type = 'checkbox';
    check.onchange = () => change(check.checked);
    setting.append(check, caption);
    sheet.querySelector('.sheet-body').append(setting);
    return () => { caption.textContent = t(word); check.checked = checked(); };
  }
  const presence = toggle('club-presence', 'clubShowHere', () => !quiet(), on => {
    unsavedOptOut = !write(QUIET_KEY, on ? '0' : '1') && !on;
    if (!on) poll(true);
    else for (const view of views.values()) view.withdraw = false;
  });
  const bots = toggle('club-show-bots', 'clubShowBots', showBots, on => {
    prefs.set('residents', on ? '1' : '0');
    repaint();
  });

  const views = new Map(), inFlight = new Set();
  const visible = () => sheet.open && doc.visibilityState === 'visible';
  let timer, interval = 30000, retryAt = 0;
  // A new pulse or a setting change must not start another room poll.
  function repaint() { for (const view of views.values()) paint(view); }
  function paint(view) {
    clearTimeout(view.expiry);
    const { club } = view, room = current(view);
    if (!room || views.get(club.c) !== view) return;
    const card = list.querySelector(`[data-code="${club.c}"]`);
    if (!card) return;
    if (visible() && Number.isFinite(room.next)) view.expiry = setTimeout(() => paint(view), room.next);
    const active = doc.activeElement;
    const focus = view.box?.contains(active) && active.classList[0];
    const changed = error => {
      if (error === 'member' || error === 'none') stop(view);
      else paint(view);
    };
    const pulse = showBots() && getPulse?.();
    const botRows = pulse?.day === utcDay() ? pulse.botRows : [];
    const box = renderRoom(doc, club, room, { t, num, lang: doc.documentElement.lang, view, changed, botRows });
    if (view.box && card.contains(view.box) && (view.box.isEqualNode(box) || freshen(view.box, box))) return;
    view.box?.remove(); card.append(box); view.box = box;
    if (focus) (box.querySelector('.' + focus) ?? box.querySelector('.club-set')).focus({ preventScroll: true });
  }
  function stop(view) {
    clearTimeout(view.expiry);
    view.stopped = true;
    view.box?.remove(); view.room = null;
  }
  async function ask(view, silent, round) {
    const { club } = view;
    view.last = round.start;
    view.withdraw = false;
    inFlight.add(club.c);
    const read = roomRead(club, { quiet: silent });
    view.pendingRead = view.busy ? null : read;
    const answer = await read;
    inFlight.delete(club.c);
    if (views.get(club.c) !== view || view.stopped) return poll();
    if (answer.error === 'member' || answer.error === 'none') return stop(view);
    // Only a read started when retries were due can change the delay. Concurrent
    // answers can neither multiply it per club nor cancel another club's 429.
    if (round.start >= retryAt) {
      if (answer.error === 'rest') {
        interval = 300000; retryAt = round.start + interval;
      } else if (answer.error === 'busy' || answer.error === 'net') {
        interval = Math.min(300000, round.interval * 2);
        retryAt = round.start + interval;
      } else if (!answer.error) {
        interval = 30000; retryAt = 0;
      }
    }
    if (answer.error === 'rest' && view.error !== 'clubRoomRest') { view.error = 'clubRoomRest'; paint(view); }
    if (!answer.error && view.pendingRead === read && !view.withdraw) {
      view.room = answer; view.received = Date.now(); paint(view);
    }
    poll(); // Also drain an opt-out as soon as this club's own read finishes.
  }
  function poll(withdraw = false) {
    clearTimeout(timer);
    presence();
    const open = visible(), silent = quiet() || awaitingInvite();
    const now = Date.now(), round = { start: now, interval };
    let wait = Infinity;
    for (const club of clubs()) {
      const view = views.get(club.c);
      if (!view || view.club.k !== club.k || view.stopped) continue;
      if (withdraw) view.withdraw = true;
      if (inFlight.has(club.c)) continue;
      const due = Math.max(retryAt, view.last + interval);
      if (view.withdraw || (open && !view.busy && now >= due)) {
        ask(view, view.withdraw || silent, round);
      } else if (open) wait = Math.min(wait, due > now ? due - now : 1000);
    }
    if (Number.isFinite(wait)) timer = setTimeout(poll, wait);
  }
  function resume() {
    if (visible()) repaint();
    poll();
  }
  const observer = new doc.defaultView.MutationObserver(resume);
  observer.observe(sheet, { attributes: true, attributeFilter: ['open'] });
  doc.addEventListener('visibilitychange', resume);
  function draw() {
    bots();
    const mine = clubs();
    for (const [code, view] of views) {
      if (mine.some(x => x.c === code && x.k === view.club.k)) continue;
      clearTimeout(view.expiry);
      views.delete(code);
    }
    for (const club of mine) {
      if (!views.has(club.c)) views.set(club.c, { club, sheet, last: -Infinity });
      paint(views.get(club.c));
    }
    poll();
  }
  draw();
  return { draw, repaint, counts(code) {
    const room = current(views.get(code));
    return room ? { here: room.here?.length ?? 0, tables: room.tables.length } : null;
  } };
}
