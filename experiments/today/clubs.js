// "Your clubs" on /today/: small private boards for friends, joined by link (kit/club.js, workers/lab-ai/src/club.mjs).
// Each club shows the scores its members shared on the daily boards, without numbered places
// (owner rule, 2026-11-30: social play yes, compulsion loops no). Opening /today/?club=CODE shows that club's name with a
// Join button (2026-12-01); only a tap joins, and Join or Not now drops the parameter. Names arrive cleaned by the server
// and still go in as text only.
import { clubs, makeClub, joinClub, leaveClub, readClub, clubLink, clubFromLink, CLUB_MAX, CLUB_NAME } from '../kit/club.js';
import { shareLink } from '../kit/room.js';
import { el, scoreText, scoreRefresh, onScoreReturn } from './pulse.js';

// Keep the same order as CLUB.games in the Worker. Append new games at the end.
export const CLUB_GAMES = ['lantern-daily', 'sling-daily'];

// One club's card, from what the server said. Pure but for the document: the check and scripts/today.test.mjs pass one.
export function renderClub(doc, club, info, { t, num }) {
  const box = el(doc, 'section', 'club'); box.setAttribute('data-code', club.c);
  box.append(el(doc, 'h3', 'club-name', info?.name ?? club.n));
  if (!info || info.error) {
    box.append(el(doc, 'p', 'club-line', info?.error === 'none' ? t('clubGone') : t('clubOff')));
    return box;
  }
  for (const g of CLUB_GAMES) {
    const rows = info.rows.filter(r => r.g === g).sort((a, z) => z.s - a.s);
    const head = el(doc, 'p', 'club-who');
    head.append(el(doc, 'b', null, t('b_' + g)), doc.createTextNode(' · ' + t('clubPlayed', { n: num(rows.length), of: num(info.members) })));
    box.append(head);
    if (rows.length) {
      const list = el(doc, 'ul', 'club-rows');
      for (const r of rows) { const li = el(doc, 'li', 'club-row'); li.append(el(doc, 'span', 'nm', r.n), el(doc, 'span', 'score', scoreText(g, r.s, { t, num }))); list.append(li); }
      box.append(list);
    }
    // A gentle line: an invitation, never a judgement. A club of one is asked once, below its boards.
    if (info.members < 2) continue;
    let line;
    if (!rows.length) line = g === 'sling-daily' ? 'clubGardenNobody' : 'clubNobody';
    else if (rows.length >= info.members) line = 'clubEveryone';
    else line = g === 'sling-daily' ? 'clubGardenSome' : 'clubSome';
    // A club of one gets its invitation once, not under every board.
    if (line !== 'clubAlone' || g === CLUB_GAMES.at(-1)) box.append(el(doc, 'p', 'club-line', t(line)));
  }
  if (info.members < 2) box.append(el(doc, 'p', 'club-line', t('clubAlone')));
  return box;
}

// The card for a club link: its name, a question, Join and Not now. invite is { code, name }. Pure but for the document.
export function renderInvite(doc, invite, { t }) {
  const box = el(doc, 'section', 'club club-ask'); box.setAttribute('data-code', invite.code);
  box.append(el(doc, 'h3', 'club-name', invite.name), el(doc, 'p', 'club-line', t('clubJoinAsk')));
  const tools = el(doc, 'p', 'club-tools');
  const join = el(doc, 'button', 'club-join', t('clubJoin')); join.type = 'button';
  const skip = el(doc, 'button', 'club-skip', t('clubNotNow')); skip.type = 'button';
  tools.append(join, skip); box.append(tools);
  return { box, join, skip };
}

export function startClubs({ doc = document, t, num, where = location, onChange = () => {} }) {
  const $ = id => doc.getElementById(id);
  let infos = {}, note = '', noteCode = '', joining = clubFromLink(where), invite = null, busy = false;
  // Finishing a link lookup, even for a club already joined, isn't a player action.
  let quietInvite = !!joining;
  if (quietInvite) $('clubsSheet')?.addEventListener('click', e => {
    if (['BUTTON', 'INPUT', 'A'].includes(e.target.tagName)) quietInvite = false;
  }, true);
  // Leave takes a second tap: the first turns the button into "Tap again to leave" for this club only (no dialog). It
  // turns back when focus leaves it, after a few seconds, or on any other club action.
  let armed = '', disarm = 0;
  const LEAVE_WAIT = 5000;
  const unarm = () => {
    clearTimeout(disarm); armed = '';
    for (const b of $('clubs')?.querySelectorAll('.club-leave.armed') ?? []) { b.classList.remove('armed'); b.textContent = t('clubLeave'); }
  };
  let rooms, pulse;
  // The pulse and the optional room module can arrive in either order.
  function setPulse(value) { pulse = value; rooms?.repaint?.(); }
  async function loadRooms() {
    try {
      const [{ startRooms }, { roomRead }] = await Promise.all([import('./room.js'), import('./clubroom.js')]);
      rooms = startRooms(doc, { t, num, roomRead, getPulse: () => pulse, awaitingInvite: () => quietInvite });
    } catch { /* An older offline copy can still show the public club boards. */ }
  }
  const state = () => ({ clubs: clubs().map(x => ({ code: x.c, name: x.n, members: infos[x.c]?.members ?? null, rows: infos[x.c]?.rows?.length ?? null, error: infos[x.c]?.error ?? null, room: rooms?.counts(x.c) ?? null })), note, joining, invite, armed });

  function draw() {
    const list = $('clubs'); if (!list) return;
    // A background refresh should leave the keyboard on the same club action.
    const active = doc.activeElement;
    const code = list.contains(active) && active.closest('[data-code]')?.dataset.code;
    list.replaceChildren();
    if (invite) {
      const ask = renderInvite(doc, invite, { t });
      ask.join.addEventListener('click', () => join(invite.code));
      ask.skip.addEventListener('click', () => { dropLink(); joining = ''; invite = null; note = ''; draw(); onChange(); });
      list.append(ask.box);
    }
    const mine = clubs();
    for (const club of mine) {
      const card = renderClub(doc, club, infos[club.c], { t, num });
      const tools = el(doc, 'p', 'club-tools');
      const invite = el(doc, 'button', 'club-invite', t('clubInvite')); invite.type = 'button';
      invite.addEventListener('click', () => invitePressed(club));
      const leave = el(doc, 'button', 'club-leave' + (armed === club.c ? ' armed' : ''), t(armed === club.c ? 'clubLeaveSure' : 'clubLeave')); leave.type = 'button';
      const calm = () => { if (armed === club.c) unarm(); };
      leave.addEventListener('blur', calm);
      leave.addEventListener('click', async () => {
        if (busy) return;
        if (armed !== club.c) {
          // The label changes in place, so the focus (and a keyboard's second press) stays on this button.
          unarm(); armed = club.c; leave.textContent = t('clubLeaveSure'); leave.classList.add('armed'); disarm = setTimeout(calm, LEAVE_WAIT); return;
        }
        unarm(); busy = true; const left = await leaveClub(club.c);
        // 'store': this device could not write the change, so the club and its seat stay (kit/club.js).
        if (left?.error === 'store') { note = t('clubLeaveOff'); noteCode = club.c; busy = false; draw(); return; }
        delete infos[club.c]; note = t('clubLeft', { name: club.n }); noteCode = ''; busy = false; draw(); onChange();
      });
      tools.append(invite, leave); card.append(tools);
      if (noteCode === club.c && note) { const p = el(doc, 'p', 'club-note', note); card.append(p); }
      list.append(card);
    }
    if (!mine.length && !invite) list.append(el(doc, 'p', 'quiet club-none', t('clubNone')));
    $('clubNote').textContent = noteCode ? '' : note; $('clubNote').hidden = !note || !!noteCode;
    $('clubMake').hidden = mine.length >= CLUB_MAX;
    $('clubMax').hidden = mine.length < CLUB_MAX;
    $('clubName').maxLength = CLUB_NAME;
    rooms?.draw();
    if (code) list.querySelector(`[data-code="${code}"] .${active.classList[0]}`)?.focus({ preventScroll: true });
  }

  async function invitePressed(club) {
    unarm();
    const url = clubLink(club.c, where);
    const how = await shareLink(url, t('clubInviteText', { name: club.n }));
    note = how === 'copied' ? t('clubCopied', { url }) : how === 'shared' ? '' : t('clubShow', { url }); noteCode = club.c;
    draw();
  }

  const load = scoreRefresh(codes => Promise.all(codes.map(async code => {
    const info = await readClub(code);
    return [code, info.error === 'net' ? await readClub(code) : info];
  })), entries => {
    infos = Object.fromEntries(entries);
    draw(); onChange();
  });
  const refresh = () => load(clubs().map(c => c.c));
  onScoreReturn(doc, refresh);

  function dropLink() { const url = new URL(where.href); url.searchParams.delete('club'); history.replaceState(history.state, '', url); }
  // A link: show the club's name and ask. A club this device is in already, or one that is gone, needs no question.
  async function ask(code) {
    if (clubs().some(x => x.c === code)) { dropLink(); joining = ''; return refresh(); }
    const info = await readClub(code);
    if (info.error === 'none') { dropLink(); joining = ''; note = t('clubNoSuch'); noteCode = ''; return refresh(); }
    if (info.error) { joining = ''; note = t(info.error === 'busy' ? 'clubBusy' : 'clubJoinOff'); noteCode = ''; return refresh(); }
    invite = { code, name: info.name };
    await refresh();
  }

  async function join(code) {
    if (busy) return; busy = true; unarm();
    dropLink();
    const out = await joinClub(code);
    busy = false; joining = ''; invite = null;
    note = out.error ? t(out.error === 'full' ? 'clubFull' : out.error === 'none' ? 'clubNoSuch' : out.error === 'max' ? 'clubTooMany' : 'clubJoinOff') : t('clubJoined', { name: out.name });
    noteCode = '';
    await refresh();
  }

  $('clubMake').addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return; unarm();
    const name = $('clubName').value.trim();
    if (!name) { $('clubName').focus(); return; }
    busy = true; $('clubMakeGo').disabled = true;
    const out = await makeClub(name);
    busy = false; $('clubMakeGo').disabled = false;
    if (out.error) { note = t(out.error === 'max' ? 'clubTooMany' : out.error === 'busy' ? 'clubBusy' : 'clubMakeOff'); noteCode = ''; draw(); return; }
    $('clubName').value = '';
    note = t('clubMade'); noteCode = out.code;
    await refresh();
  });

  draw();
  if ($('clubsSheet')) loadRooms();
  if (joining) ask(joining); else refresh();
  return { draw, refresh, state, setPulse };
}
