// "Your clubs" on /today/: small private boards for friends, joined by link (kit/club.js, workers/lab-ai/src/club.mjs).
// Each club shows who played today's river among its members and their scores, with no places: friends, not a ladder
// (owner rule, 2026-11-30: social play yes, compulsion loops no). Opening /today/?club=CODE joins that club on this device
// and drops the parameter. Names arrive cleaned by the server and still go in as text only.
import { clubs, makeClub, joinClub, leaveClub, readClub, clubLink, clubFromLink, CLUB_MAX, CLUB_NAME } from '../kit/club.js';
import { shareLink } from '../kit/room.js';
import { el } from './pulse.js';

// The games a club shows, in order, with the word key for each. Sling's daily joins here when the server allows it.
export const CLUB_GAMES = ['lantern-daily'];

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
      for (const r of rows) { const li = el(doc, 'li', 'club-row'); li.append(el(doc, 'span', 'nm', r.n), el(doc, 'span', 'score', num(r.s))); list.append(li); }
      box.append(list);
    }
    // A gentle line: an invitation, never a judgement.
    const line = info.members < 2 ? 'clubAlone' : !rows.length ? 'clubNobody' : rows.length >= info.members ? 'clubEveryone' : 'clubSome';
    box.append(el(doc, 'p', 'club-line', t(line)));
  }
  return box;
}

export function startClubs({ doc = document, t, num, where = location, onChange = () => {} }) {
  const $ = id => doc.getElementById(id);
  let infos = {}, note = '', noteCode = '', joining = clubFromLink(where), busy = false;
  const state = () => ({ clubs: clubs().map(x => ({ code: x.c, name: x.n, members: infos[x.c]?.members ?? null, rows: infos[x.c]?.rows?.length ?? null, error: infos[x.c]?.error ?? null })), note, joining });

  function draw() {
    const list = $('clubs'); if (!list) return;
    list.replaceChildren();
    const mine = clubs();
    for (const club of mine) {
      const card = renderClub(doc, club, infos[club.c], { t, num });
      const tools = el(doc, 'p', 'club-tools');
      const invite = el(doc, 'button', 'club-invite', t('clubInvite')); invite.type = 'button';
      invite.addEventListener('click', () => invitePressed(club));
      const leave = el(doc, 'button', 'club-leave', t('clubLeave')); leave.type = 'button';
      leave.addEventListener('click', async () => { if (busy) return; busy = true; await leaveClub(club.c); delete infos[club.c]; note = t('clubLeft', { name: club.n }); noteCode = ''; busy = false; draw(); onChange(); });
      tools.append(invite, leave); card.append(tools);
      if (noteCode === club.c && note) { const p = el(doc, 'p', 'club-note', note); card.append(p); }
      list.append(card);
    }
    if (!mine.length) list.append(el(doc, 'p', 'quiet club-none', t('clubNone')));
    $('clubNote').textContent = noteCode ? '' : note; $('clubNote').hidden = !note || !!noteCode;
    $('clubMake').hidden = mine.length >= CLUB_MAX;
    $('clubMax').hidden = mine.length < CLUB_MAX;
    $('clubName').maxLength = CLUB_NAME;
  }

  async function invitePressed(club) {
    const url = clubLink(club.c, where);
    const how = await shareLink(url, t('clubInviteText', { name: club.n }));
    note = how === 'copied' ? t('clubCopied') : how === 'shared' ? '' : t('clubShow', { url }); noteCode = club.c;
    draw();
  }

  async function refresh() {
    const mine = clubs();
    const got = await Promise.all(mine.map(c => readClub(c.c)));
    infos = Object.fromEntries(mine.map((c, i) => [c.c, got[i]]));
    draw(); onChange();
  }

  async function join(code) {
    const url = new URL(where.href); url.searchParams.delete('club'); history.replaceState(history.state, '', url);
    const out = await joinClub(code);
    joining = '';
    note = out.error ? t(out.error === 'full' ? 'clubFull' : out.error === 'none' ? 'clubNoSuch' : out.error === 'max' ? 'clubTooMany' : 'clubJoinOff') : t('clubJoined', { name: out.name });
    noteCode = '';
    await refresh();
  }

  $('clubMake').addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return;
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
  if (joining) join(joining); else refresh();
  return { draw, refresh, state };
}
