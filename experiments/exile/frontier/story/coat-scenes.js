// Only explicit choices write the family story. An unread sleeve and an
// unanswered offer leave every old replay, turn and transfer unchanged.
import { plankEntry } from './lead.js';
import { FULL_REVISION } from '../simulation.js';
import { gone, unavailable } from '../absence.js';
import { onDuty, wakeAt } from '../attendance.js';
import { speaker } from './treaty.js';
import { entries as missions, conversation as visit, decide as answer } from './notch.js';
import { balance, coda, coatTitle, dated, passenger, shiftLine, split, witnessed, workSite } from './coat.js';
import { offerAt, quote, receipt, refuse, take } from './coat-post.js';
import { chest, answerAtHome, landing, pulls, fire, count } from './coat-pages.js';
import { lineOffer, finishLine } from './coat-work.js';

const eligible = (w, p) => w.version === FULL_REVISION && witnessed(p.story);
const closed = (w, p, npc) => !!p.story.memorial?.[npc] || gone(w, npc);
const archive = (w, p) => p.story.generation > 1 || closed(w, p, 'ivo');
const loanOpen = s => s.generation === 1 && s.coat && !s.coat.loan && !s.coat.refused;
const address = w => speaker(w, 'dena').site;
const away = (w, p, npc) => closed(w, p, npc) || unavailable(w, npc) || !!w.postTraffic?.[npc]?.point || !!wakeAt(w, npc);

function account(w, p) {
  const r = p.story.coat, n = balance(r);
  if (!r.loan) return 'No wool borrowed.';
  const owing = n ? 'Return ' + n + ' wool at ' + workSite(r.loan.site) + '. Open Trade → Market.' : 'Your house returned 2 wool.';
  const partial = n === 2 && split(w, p) ? 'You can return 1 wool at a time.' : '';
  return [owing, partial, shiftLine(w, r.loan)].filter(Boolean).join(' ');
}

const home = { npc: 'home', site: 'camp' };
function goal(w, p) {
  const s = p.story, r = s.coat;
  if (!r) return archive(w, p) ?
    { ...home, text: 'A coat came back without the king. Look in the chest at home.' } :
    { npc: 'ivo', site: 'crossing', text: 'The palace paid to sew Ivo’s coat pocket shut. Ask him why he opened it again.' };
  if (loanOpen(s) && !closed(w, p, 'dena')) {
    const site = address(w);
    return { npc: 'dena', site, text: 'Ask Dena at ' + workSite(site) + ' about borrowing 2 wool. You can decline.' };
  }
  if (s.generation === 1) return { ...home, done: true, text: 'The coat stays with this household. After handover, the next holder can try the loop. ' + account(w, p) };
  if (!r.read) return { ...home, text: 'The old sleeve is tied to your keys. Look in the chest at home.' };
  if (!r.held) return away(w, p, 'ivo') ?
    { ...home, text: 'Use the peg on the chest at home. See what the passenger held.' } :
    { npc: 'ivo', site: 'crossing', text: 'Try the sleeve at the ferry rail. Why leave the pocket open?' };
  if (s.generation < 3) return { ...home, done: true, text: 'Two pulls on the sleeve. Leave it for the next holder.' };
  if (r.end) return { ...home, done: true, text: coda(s) };
  if (r.plan && !away(w, p, 'dena')) return { npc: 'dena', site: address(w),
    text: 'Make rope with Dena at ' + workSite(address(w)) + '. Bring 2 barley and 1 wool.' +
      (balance(r) ? '' : ' Dena may supply the wool.') + ' You can choose again at home.' };
  const text = r.fire ? 'Choose what to do with the cloth.' : 'The cook counted five at the gate. Six went in.';
  return away(w, p, 'nell') ? { ...home, text: 'At home, read the cook’s page. ' + text } : { npc: 'nell', site: 'mill', text };
}

export function entries(w, p, ctx) {
  const list = missions(w, p, ctx);
  const plank = plankEntry(w,p);
  if (plank) list.unshift(plank);
  if (!eligible(w, p)) return list;
  list.push({ id: 'coat', title: coatTitle, campaign: 'Household', optional: true, done: false, ...goal(w, p) });
  const s = p.story, r = s.coat;
  if (Object.keys(s.endings).length === 3) {
    const title = s.handover ? 'Review the transfer' : s.heir ? 'Your spare key' : 'Charters settled';
    const text = s.heir ? 'Read the terms at home. Keep playing or sign to play as ' + s.heir.name + '.' :
      'Choose a successor at home when you like. You keep playing until you sign.';
    list.push({ id: 'keys', topic: 'home', title, text, campaign: 'Household', ...home, done: false, optional: true });
  }
  if (balance(r)) list.push({ id: 'coatReturn', title: 'Borrowed wool', campaign: 'Household', optional: true,
    done: false, site: r.loan.site, text: account(w, p) });
  return list;
}

function opening(w, p, npc) {
  const record = archive(w, p), first = passenger(w, p) ? 'You know how a passenger holds the sleeve. Who first opened the pocket? ' : '';
  return {
    sleeve: 'loop',
    text: first + (record ? 'The chest holds a coat with a palace tag. “Returned by the palace. One coat borrowed by the king.” ' +
      'Someone opened the stitches along the pocket.' :
      '“Your father borrowed my coat for the crossing. The palace sent it back after he died.” ' +
      'Ivo slips a finger into the pocket. “They paid to sew this shut. It took me an hour to open the stitches.”'),
    choices: [quote(w, p, npc, 'open', [], 'Feel inside the pocket',
      'Keep the pattern for your household. No cost or promise.')],
  };
}

function ending(w, p, npc, site) {
  const r = p.story.coat;
  const choices = [];
  const line = lineOffer(w, p, npc, site);
  const learned = w.custom === 'seam';
  choices.push(quote(w, p, npc, 'seam', [], learned ? 'Pass on the travelling mend' : 'Learn the travelling mend',
    learned ? 'End this chapter. Leave your stitch in the lining. Keep your supplies.' :
      'End this chapter with a free lesson. In Pack, mend your coat to 100%. If it’s sound and you’re cold, line it for +25 warmth. Either job costs 1 wool and 1 yarrow.'));
  if (line) choices.push(line);
  if (npc !== 'dena' && !r.plan && !closed(w, p, 'dena')) {
    const stop = address(w);
    choices.push(quote(w, p, npc, 'seek', [stop], 'Ask Dena about rope',
      'Decide at ' + workSite(stop) + '. The work needs 2 barley and 1 wool. Dena may supply the wool if stock allows and you owe none. Nothing is taken now.'));
  }
  choices.push(quote(w, p, npc, 'tell', [], 'Keep the sleeve as it is',
    'End this chapter. Keep the story. Spend nothing.'));
  const help = balance(r) ? 'Your house still owes ' + balance(r) + ' wool at ' + workSite(r.loan.site) + '. Bring your own supplies.' :
    line?.crew ? '“Bring the barley. We can spare the wool.”' : '“I need the wool here. Can you bring yours?”';
  const bill = 'The palace tailor’s bill reads “Mended one torn pocket.” Underneath, Ivo wrote, “I cut it that way. Two fingers fit through.”';
  return { sleeve: 'ash', text: npc === 'dena' ? help : bill + ' What will the next person find?', choices };
}

function sceneAt(w, p, npc, ctx) {
  if (!eligible(w, p) || w.day !== ctx.day || ctx.day < p.story.day || !ctx.site || away(w, p, npc)) return;
  const s = p.story, r = s.coat;
  if (npc === 'dena') {
    if (ctx.site !== address(w) || onDuty(w, npc)?.site !== ctx.site) return;
    if (loanOpen(s)) return offerAt(w, p, ctx.site);
    if (r?.fire && !r.end) return ending(w, p, npc, ctx.site);
    if (balance(r)) return { text: account(w, p), returnSite: r.loan.site, choices: [] };
    return;
  }
  const atHome = npc === 'home' && ctx.site === 'camp';
  const q = goal(w, p);
  if (!q.done && npc === q.npc && ctx.site === q.site) {
    if (!r) return opening(w, p, npc);
    if (s.generation > 1) {
      if (!r.read) return chest(w, p);
      if (!r.held) return landing(w, p, npc);
      if (!r.fire) return fire(w, p, npc);
      return ending(w, p, npc, ctx.site);
    }
  }
  if (atHome && r) {
    if (r.plan) return ending(w, p, npc, 'camp');
    return { text: (coda(s) || 'A loop of thread runs down inside the pocket.') + ' ' + account(w, p), choices: [] };
  }
}

export function conversation(w, p, npc, ctx, topic) {
  const scene = visit(w, p, npc, ctx, topic);
  if (!scene) return scene;
  const extra = sceneAt(w, p, npc, ctx);
  if (!extra) return scene;
  const topics = [...scene.topics, { id: 'coat', label: 'Coat' }];
  return topic === 'coat' ? { title: coatTitle, speaker: scene.speaker, topic, topics, ...extra } : { ...scene, topics };
}

export function decide(w, p, npc, choice, ctx) {
  if (typeof choice !== 'string' || !choice.startsWith('coat.')) return answer(w, p, npc, choice, ctx);
  const item = sceneAt(w, p, npc, ctx)?.choices.find(q => q.id === choice);
  if (!item || item.disabled) return refuse(item?.disabled);
  const s = p.story, r = s.coat, key = item.key, now = dated(w, p);
  const reply = (message, sleeve) => ({ ...receipt(w, p, npc, item, message), ...(sleeve ? { sleeve } : {}) });
  if (key === 'open') {
    s.coat = now;
    if (s.generation > 1) s.coat.read = dated(w, p);
    return reply('Your fingers catch on a loop, low down in the lining. You save the pattern.', 'loop');
  }
  if (key === 'borrow' || key === 'leave') return take(w, p, ctx.site, item);
  if (key === 'ask') {
    r.read = now;
    return reply(answerAtHome(w, p), 'loop');
  }
  if (['hand', 'watch', 'peg'].includes(key) && !r.held) {
    r.held = { ...now, method: key };
    return reply(pulls(w, p, key), 'pull');
  }
  if (['wear', 'follow', 'peg'].includes(key)) {
    r.fire = { ...now, side: key };
    return reply(count(key), 'count');
  }
  if (key === 'seek') {
    r.plan = true;
    return reply('The crew works at ' + workSite(address(w)) + '. You can change your mind there or at home.');
  }
  if (key === 'bundle') return finishLine(w, p, npc, ctx.site, item);
  delete r.plan;
  r.end = { ...now, kind: key };
  return reply(coda(s) + ' Family story complete.');
}
