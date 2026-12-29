// A call carries farther than a conversation. Only the usual workshop
// interaction within six metres can start a walk or sell anything.
import { clearPath } from './combat.js';
import { danger } from './life.js';
import { busy } from './mechanics.js';
import { GOODS } from './progress.js';
import { atSea } from './tidewater.js';
import { bearing, deltaAngle, distance, hallAt } from './valley.js';
import { carrierSpot, schedule } from './wayfarers.js';

// Each question follows the maker's lesson in the Walk together tab.
const lesson = {
  joiner: 'Ever cut a hinge without iron?',
  tailor: 'Can you fasten a cloak one-handed?',
  smith: 'Can you hear a flaw in iron?',
  sailor: 'Ever bound a spear with cord?',
  cobbler: 'Know how to stitch a reed coat?',
  bowyer: 'Ever made a single-ring bow?',
};

function call(c, q) {
  if (q.forage) {
    const { key, found } = c.trip.forage, crop = GOODS[key].name.toLowerCase();
    if (q.forage.state === 'out') return 'I’m after wild ' + crop + '. Want to know why?';
    if (found > 0) return 'I found wild ' + crop + '. Ask how much I picked.';
    if (found === 0) return 'No ' + crop + ' this time. Ask me what happened.';
    return null;
  }
  if (!c.count) return null;
  const cargo = GOODS[c.key].name;
  if (q.hire?.bell) return cargo + ' for the clinic. Did you hear the bell?';
  if (q.hire) return cargo + ' for a kitchen. Want to know where?';
  if (!q.price) return null;
  if (q.canLearn) return cargo + ' for sale. ' + lesson[c.trade];
  return '1 ' + cargo + ' for ' + q.price + (q.price === 1 ? ' crown' : ' crowns') + '. Interested?';
}

export function roadVoice(w, p) {
  if (!p?.online || p.health <= 0 || p.aboard || p.swimming || atSea(p.x) || hallAt(p.x) ||
      p.trek || p.work || p.attack || p.block || p.sleepUntil > w.tick || w.trial || busy(w, p) && !p.cart || danger(w, p)) return null;
  let nearest = 16, voice = null;
  for (const c of w.carriers) {
    if (!c.trip || c.trip.closed || c.trip.late || (!c.count && !c.trip.forage)) continue;
    const at = carrierSpot(w, c);
    if (!at.speed) continue;
    const d = distance(p, at);
    if (d > nearest || Math.abs(deltaAngle(p.yaw, bearing(p, at))) > Math.PI / 3 || !clearPath(w, p, at)) continue;
    const q = schedule(w, c, p);
    if (q.closed || q.sleeping || q.paused) continue;
    const text = call(c, q);
    if (text) {
      voice = { id: c.trade, name: q.who.name, text };
      nearest = d;
    }
  }
  return voice;
}
