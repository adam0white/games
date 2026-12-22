// A club's tables use the same links as a friend would open. Keep codes out of button text.
import { ROOM_GAMES, labelWords, setTable, removeTable } from '../kit/clubroom.js';
import { clubs } from '../kit/club.js';
import { newCode } from '../kit/room.js';
import { fnv1a } from '../kit/seed.js';
import { settings } from '../kit/settings.js';
import { gameOf } from './art.js';
import { utcDay, withLang } from './dailies.js';
import { gameName } from './names.js';
import { BOARDS, botChip, botLabel, el, scoreText } from './pulse.js';

const QUIET_KEY = 'kit:room:quiet', RESIDENTS_KEY = 'kit:room:residents';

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

function renderResidents(doc, picks, { t, num, lang }) {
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
    invite.setAttribute('href', withLang(BOARDS[daily], lang));
    row.append(invite);
    block.append(row);
  });
  return block;
}

function age(t, now, { t: word, num }) {
  const minutes = Math.floor((now - t) / 60000);
  if (minutes < 1) return word('clubNow');
  if (minutes < 60) return word('clubMinutes', { n: num(minutes) });
  return word('clubHours', { n: num(Math.floor(minutes / 60)) });
}

export function renderRoom(doc, club, room, { t, num, lang, link = href => href, view = {}, changed, botRows = [] }) {
  const box = el(doc, 'section', 'club-room');
  const title = g => g === 'lantern-race' ? t('clubRace') : gameName(g, lang);
  const here = el(doc, 'p', 'club-here');
  here.append(el(doc, 'b', null, t('clubHere')));
  for (const person of room.here) {
    const label = labelWords(person.w, lang);
    here.append(el(doc, 'span', 'club-label', person.me ? t('clubYou', { label }) : label));
  }
  box.append(here);
  if (!room.here.some(p => !p.me)) box.append(el(doc, 'p', 'club-line', t('clubSolo')));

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
    view.error = out.error === 'many' ? 'clubMany' : 'clubRoomOff';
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
    sit.setAttribute('href', link(game.href(code, table.mine === true)));
    tools.append(sit);
    if (table.mine) tools.append(button('club-take-' + code + ' club-take', t('clubTake'), () =>
      change(() => removeTable(club, code), () => {
        room.tables = room.tables.filter(item => item !== table);
        row.remove(); set.focus(); changed?.();
      })));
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
          doc.defaultView.location.href = link(game.href(code, true));
        }
        changed?.();
      });
    }));
  }
  tools.append(set);
  box.append(list, tools, choices, note);
  const picks = residents(club.c, botRows);
  if (picks.length) box.append(renderResidents(doc, picks, { t, num, lang }));
  return box;
}

// The public score read can redraw the cards at any time. Keep the room, its picker and the last
// request time independent of those redraws. A room update replaces only its own section.
export function startRooms(doc, { t, num, roomRead, getPulse }) {
  const sheet = doc.getElementById('clubsSheet'), list = doc.getElementById('clubs');
  const prefs = settings('club', {
    quiet: { key: QUIET_KEY, values: ['0', '1'], def: '0' },
    residents: { key: RESIDENTS_KEY, values: ['0', '1'], def: '1' },
  });
  const quiet = () => prefs.get('quiet') === '1';
  const showBots = () => prefs.get('residents') === '1';
  function toggle(cls, word, checked, change) {
    const setting = el(doc, 'label', cls), check = el(doc, 'input'), caption = el(doc, 'span');
    check.type = 'checkbox';
    check.onchange = () => change(check.checked);
    setting.append(check, caption);
    sheet.querySelector('.sheet-body').append(setting);
    return () => { caption.textContent = t(word); check.checked = checked(); };
  }
  const presence = toggle('club-presence', 'clubShowHere', () => !quiet(), on => prefs.set('quiet', on ? '0' : '1'));
  const bots = toggle('club-show-bots', 'clubShowBots', showBots, on => {
    prefs.set('residents', on ? '1' : '0');
    repaint();
  });

  const views = new Map(), last = new Map(), stopped = new Set();
  let timer;
  // A new pulse or a setting change must not start another room poll.
  function repaint() { for (const view of views.values()) paint(view); }
  function paint(view) {
    const { club, room } = view;
    if (!room || views.get(club.c) !== view) return;
    const card = list.querySelector(`[data-code="${club.c}"]`);
    if (!card) return;
    const active = doc.activeElement;
    const focus = view.box?.contains(active) && active.classList[0];
    const changed = error => {
      if (error === 'member' || error === 'none') stop(view);
      else paint(view);
    };
    const pulse = showBots() && getPulse?.();
    const botRows = pulse?.day === utcDay() ? pulse.botRows : [];
    const box = renderRoom(doc, club, room, { t, num, lang: doc.documentElement.lang, view, changed, botRows });
    view.box?.remove(); card.append(box); view.box = box;
    if (focus) box.querySelector('.' + focus)?.focus({ preventScroll: true });
  }
  function stop(view) {
    stopped.add(view.club.c);
    view.box?.remove(); view.room = null;
  }
  async function ask(view) {
    const { club } = view;
    last.set(club.c, Date.now());
    const read = roomRead(club, { quiet: quiet() });
    view.pendingRead = read;
    const answer = await read;
    if (views.get(club.c) !== view || stopped.has(club.c)) return;
    if (answer.error === 'member' || answer.error === 'none') return stop(view);
    if (!answer.error && view.pendingRead === read) { view.room = answer; paint(view); }
  }
  function poll() {
    clearTimeout(timer);
    if (!sheet.open || doc.visibilityState !== 'visible') return;
    let wait = Infinity;
    for (const club of clubs()) {
      const view = views.get(club.c);
      if (!view || view.club.k !== club.k || stopped.has(club.c)) continue;
      const elapsed = Date.now() - (last.get(club.c) ?? -Infinity);
      if (!view.busy && elapsed >= 25000) ask(view);
      wait = Math.min(wait, Math.max(1000, 30000 - (Date.now() - last.get(club.c))));
    }
    if (Number.isFinite(wait)) timer = setTimeout(poll, wait);
  }
  const observer = new doc.defaultView.MutationObserver(poll);
  observer.observe(sheet, { attributes: true, attributeFilter: ['open'] });
  doc.addEventListener('visibilitychange', poll);
  function draw() {
    presence(); bots();
    const mine = clubs();
    for (const [code, view] of views) if (!mine.some(x => x.c === code && x.k === view.club.k)) views.delete(code);
    for (const club of mine) {
      if (!views.has(club.c)) views.set(club.c, { club, sheet });
      paint(views.get(club.c));
    }
    poll();
  }
  draw();
  return { draw, repaint, counts(code) {
    const room = views.get(code)?.room;
    return room ? { here: room.here.length, tables: room.tables.length } : null;
  } };
}
