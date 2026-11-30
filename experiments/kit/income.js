// The one switch for anything that earns money (owner, 2026-11-30: get fully ready for income, but nothing earns until
// the employment and IP check, todo item lab-f83, is cleared). While INCOME.on is false every helper here draws nothing,
// loads nothing and links nowhere, so a game can call them today and stay free.
//
//   import { incomeOn, supportButton } from '../kit/income.js';
//   supportButton(el, { game: 'lantern', label: 'Support the games' })   an <a> inside el, or nothing while off
//   incomeOn('tips')                                                       true only when the switch and that channel are on
//
// Turning it on: set INCOME.on and the channel's url here in one reviewed change, after the owner clears lab-f83 and the
// payment account exists. docs/income.md lists the order. scripts/income.test.mjs fails if the switch is on without
// `cleared` naming the owner's decision, or if any game file loads a payment or ad script.
export const INCOME = Object.freeze({
  on: false,
  cleared: null,            // when on: 'YYYY-MM-DD lab-f83 <owner words>' — the decision that allowed it
  channels: Object.freeze({
    tips: null,             // e.g. an itch.io page or a tip page; a link out, no script
    store: null,            // faith-adjacent products page, later
  }),
});

export const incomeOn = channel => INCOME.on === true && typeof INCOME.cleared === 'string' && (!channel || typeof INCOME.channels[channel] === 'string');

// A plain link, never a script: no payment code runs in a game. On a portal copy (window.PORTAL) nothing is drawn,
// because portals keep their own revenue rules.
export function supportButton(el, { game, label = 'Support the games', rec = null } = {}) {
  if (!el || !incomeOn('tips') || (typeof globalThis.PORTAL === 'string' && globalThis.PORTAL)) return null;
  const a = document.createElement('a');
  a.href = INCOME.channels.tips;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = label;
  a.className = 'kit-support';
  a.addEventListener('click', () => rec?.event?.('support_click', { game }));
  el.append(a);
  return a;
}
