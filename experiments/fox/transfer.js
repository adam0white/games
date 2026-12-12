import { line, oval, star, moon, bird } from './cast/index.js';
import { words as W } from './text.js';

const mix = (a, b, t) => a + (b - a) * t;
const ease = t => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(t, 1)));
const gold = '#ffde8c', ink = '#542230', green = '#11615b';

// One small strip of actual positions, never a generated substitute.
// Keep the shape on the thread as it lifts off the little stage.
export function transfer(links, takeFor) {
  return links.map(link => {
    const take = takeFor(link.origin);
    const start = Math.max(0, link.from.tick - 90);
    const points = Array.from({ length: 61 }, (_, k) => {
      const p = take.path[Math.min(take.ticks, start + k * 2)];
      return take.job === 'moon' ? Math.tanh(p[3]) : (p[2] - (p[3] ?? 0)) / 3200;
    });
    return { ...link, points };
  });
}

function paper(c, x, y, isMoon, u) {
  c.save();
  c.globalAlpha = 1 - ease((u - 0.5) * 2);
  c.fillStyle = ink;
  c.fillRect(x - 26, y - 18, 52, 36);
  c.fillStyle = gold;
  c.fillRect(x - 23, y - 15, 46, 30);
  if (isMoon) moon(c, x, y, 9);
  else bird(c, x, y, 8, -0.4);
  c.restore();
}
function trace(c, points, start, finish, u, color) {
  c.beginPath();
  for (let i = 0; i < points.length; i++) {
    const t = i / (points.length - 1);
    const [x, y] = finish(t, points[i]);
    c.lineTo(mix(start[0] + (t - 0.5) * 42, x, u),
      mix(start[1] + 9 * points[i], y, u) - Math.sin(Math.PI * u) * 20);
  }
  c.lineWidth = 5;
  c.strokeStyle = gold;
  c.stroke();
  c.lineWidth = 2.5;
  c.strokeStyle = color;
  c.stroke();
}
export function streamer(c, g, w, h, reduced) {
  const { age, links } = g.thread;
  const wobble = links.find(l => l.label === W.links.breeze);
  const beat = links.find(l => l.label === W.links.beat);
  if (!wobble || !beat) return;
  const u = reduced ? 1 : ease((age - 16) / 76);
  const v = reduced ? 1 : ease((age - 55) / 78);
  const x = w * mix(g.rod, g.bird, 0.22), y = h * mix(0.225, g.height - g.rise, 0.22);
  const side = x > w * 0.5 ? -1 : 1;
  const reach = Math.min(w * 0.2, 110);
  const from = [w * 0.14, h * 0.127];
  c.save();
  c.lineCap = 'round';
  if (age < 140) paper(c, ...from, true, v);
  trace(c, wobble.points, from, (t, p) => [
    x + t * (side * reach * 0.84 + g.air * reach * 7),
    y + t * (9 * p + (reduced ? 0 : Math.sin(t * 7 - g.t / 8) * 4)),
  ], u, green);
  // Four beads, with the last one spaced by the answer offset.
  for (let i = 0; i < 4; i++) {
    const k = i + (i === 3 ? beat.value / 60 : 0);
    const ax = mix(from[0] + 10 * (i - 1.5), x + side * reach * (0.14 + 0.2 * k), v);
    const ay = mix(from[1] + 21, y - 11, v) - Math.sin(v * Math.PI) * 22;
    const hit = i === g.i % 4 && Math.abs(g.t - g.f.beat) <= 12;
    oval(c, ax, ay, hit ? 7 : 4, hit ? 7 : 4, ink);
    oval(c, ax, ay, hit ? 5 : 2, hit ? 5 : 2, hit ? '#9bffd5' : gold);
  }
  c.restore();
}

export function dropTrace(c, g, w, h, reduced, falling) {
  const { age, links } = g.thread;
  const swing = links.find(l => l.label === W.links.swing);
  const drop = links.find(l => l.label === W.links.drop);
  if (!swing || !drop || age >= 180) return;
  const u = reduced ? 1 : ease((age - 12) / 76);
  const v = reduced ? 1 : ease((age - 35) / 80);
  const left = [w * 0.13, h * 0.15], right = [w * 0.87, h * 0.15];
  const d = g.d;
  c.save();
  c.globalAlpha = 1 - ease((age - 143) / 37);
  c.lineCap = 'round';
  paper(c, ...right, false, v);
  paper(c, ...left, true, u);
  trace(c, swing.points, right, (t, p) => {
    const at = falling(d, mix(d.release, d.hit, t));
    return [at.x * w + (1 - v) * p * 32, at.y * h];
  }, v, green);
  const x = mix(left[0], d.from * w, u), y = mix(left[1], d.top * h, u);
  const radius = Math.min(w * 0.09, h * 0.093);
  const angle = -Math.PI / 2 + (drop.value / 60) * Math.PI;
  line(c, x, y - radius, x, y - radius - 7, ink, 2);
  star(c, x + radius * Math.cos(angle), y + radius * Math.sin(angle), 9, ink);
  star(c, x + radius * Math.cos(angle), y + radius * Math.sin(angle), 5, gold);
  c.restore();
}
