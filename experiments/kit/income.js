// The one switch for anything that earns money (owner, 2026-11-30: get fully ready for income, but nothing earns until
// the employment and IP check, todo item lab-f83, is cleared). While INCOME.on is false every helper here draws nothing,
// loads nothing and links nowhere, so a game can call them today and stay free.
//
//   import { incomeOn, supportButton, supportUrl } from '../kit/income.js';
//   supportUrl('lantern')                                                  'https://<itch>.itch.io/lantern', or null while off
//   supportButton(el, { game: 'lantern', label: 'Support the games' })     an <a> to that page inside el, or nothing
//   supportButton(el, { game: 'about', profile: true })                    an <a> to the itch.io profile (all games)
//   incomeOn('tips')                                                       true only when the switch and a tips link are on
//
// Turning it on is one reviewed change here: set on, cleared and itch (the owner's itch.io username), after the owner
// clears lab-f83 and has made the itch.io pages from docs/store/. docs/income.md lists the order. Every game's support
// link then comes from itch; ITCH_PAGES lists the games whose itch.io page name differs from their slug here.
// scripts/income.test.mjs fails if the switch is on without `cleared` naming the owner's decision, if a link is not
// https, or if any served file loads a known payment or ad script.
export const INCOME = Object.freeze({
  on: false,
  cleared: null,            // when on: 'YYYY-MM-DD lab-f83 <owner words>' — the decision that allowed it
  itch: null,               // when on: the owner's itch.io username; each game's page is https://<itch>.itch.io/<page>
  channels: Object.freeze({
    tips: null,             // optional: a tip page other than the itch.io profile; a link out, no script
    store: null,            // faith-adjacent products page, later
  }),
});

// Slugs here whose itch.io page name is different. Check the names when the pages are made (docs/store/<slug>.md).
export const ITCH_PAGES = Object.freeze({ kitchen: 'sky-kitchen' });

// itch.io usernames become a subdomain: lower-case letters, digits and hyphens.
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, PAGE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const https = v => typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v);
const live = cfg => cfg?.on === true && typeof cfg.cleared === 'string';
const profileUrl = cfg => live(cfg) && NAME.test(cfg.itch ?? '') ? `https://${cfg.itch}.itch.io/` : null;

// Where a tip goes: channels.tips when set, else the itch.io profile. Null while off.
export const tipsUrl = (cfg = INCOME) => !live(cfg) ? null : https(cfg.channels?.tips) ? cfg.channels.tips : profileUrl(cfg);

// A game's own itch.io page. Null while off, without a username, or for a name that is not a page name.
export function supportUrl(game, cfg = INCOME, pages = ITCH_PAGES) {
  const base = profileUrl(cfg), page = Object.hasOwn(pages, game ?? '') ? pages[game] : game;
  return base && PAGE.test(page ?? '') ? `${base}${page}` : null;
}

export const incomeOn = (channel, cfg = INCOME) => live(cfg) && (!channel || (channel === 'tips' ? tipsUrl(cfg) !== null : https(cfg.channels?.[channel])));

// A plain link, never a script: no payment code runs in a game. On a portal copy (window.PORTAL) nothing is drawn,
// because portals keep their own revenue rules.
export function supportButton(el, { game, label = 'Support the games', rec = null, profile = false } = {}) {
  if (!el || !incomeOn('tips') || (typeof globalThis.PORTAL === 'string' && globalThis.PORTAL)) return null;
  const href = (!profile && supportUrl(game)) || tipsUrl();
  if (!href) return null;
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = label;
  a.className = 'kit-support';
  a.addEventListener('click', () => rec?.event?.('support_click', { game }));
  el.append(a);
  return a;
}
