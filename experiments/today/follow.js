// The newsletter form and the Discord button under "Follow along". They exist only when kit/community.js turns them on:
// with the switch off this returns nothing, so the page holds no hidden form and no dead button.
import { COMMUNITY, newsletterOn, discordOn } from '../kit/community.js';
import { el } from './pulse.js';

export function renderFollow(doc, t, config = COMMUNITY) {
  const out = [];
  if (newsletterOn(config)) {
    const form = el(doc, 'form', 'newsletter'); form.setAttribute('method', 'post'); form.setAttribute('action', config.newsletter);
    const label = el(doc, 'label', null, t('newsletter')), input = el(doc, 'input');
    for (const [k, v] of [['type', 'email'], ['name', 'email'], ['required', ''], ['autocomplete', 'email'], ['placeholder', t('email')]]) input.setAttribute(k, v);
    label.append(input); form.append(label, el(doc, 'button', null, t('subscribe'))); out.push(form);
  }
  if (discordOn(config)) { const a = el(doc, 'a', 'discord', t('discord')); a.setAttribute('href', config.discord); a.setAttribute('rel', 'noopener'); out.push(a); }
  return out;
}
