// Opens the real coach.js in Node on the stand-in browser of page-stub.mjs. path.js and v3.js are the real ones. touch.js is
// replaced by a small pitch without pictures: it keeps to the same interface, and a check plays by giving it orders.
import { registerHooks } from 'node:module';
import { open } from './page-stub.mjs';

const here = new URL('./', import.meta.url).href;
const pitch = `
import { play } from './v3.js';
export { story, tell } from './touch.js?real';
export function playScreen(root, opts) {
  let s = null, view = null, shut = true;
  const past = () => { const h = view.history ?? opts.history, list = typeof h === 'function' ? h(s) : h; return Array.isArray(list) && list.at(-1)?.turn === s.turn - 1 ? list.slice() : []; };
  const me = globalThis.pitchStub = { opts, hints:[], past:[], opened:0, film:true, busy:false, drawing:true, sel:-1,
    get state() { return s; }, get view() { return view; }, get shut() { return shut; },
    // One play. The film ends at once unless film is false; then end() ends it.
    play(calls, sub = null) { if (shut) throw Error('the pitch is closed'); me.past.push(s); s = play(s, { calls, sub }); opts.onState(s); if (s.outcome && me.film) me.end(); return s; },
    end() { opts.onEnd(s); },
    move(m) { return me.play(m.calls, m.sub); } };
  return { open(state, v) { s = state; view = v; shut = false; me.past = past(); me.opened++; }, close() { shut = true; }, state:() => s, busy:() => me.busy, peek:() => ({ calls:[], sub:null, sel:me.sel, coming:-1 }), stop() { me.drawing = false; }, go() { me.drawing = true; }, news(text, label, on) { me.news = { text:text(), label:label?.() ?? '', on }; }, dispose() {},
    back() { if (!me.past.length) return false; s = me.past.pop(); opts.onEvent('back'); return true; }, hint(n) { me.hints.push(n); return true; } };
}`;
registerHooks({ load(url, context, next) { return !globalThis.realPitch && url === here + 'touch.js' ? { format:'module', source:pitch, shortCircuit:true } : next(url, context); },
  resolve(name, context, next) { if (name === './moments.js' && globalThis.noMoments) name = './moments-not-there.js';
    return name === './touch.js' ? { url:here + name.slice(2), shortCircuit:true } : next(name, context); } });

export const KEY = 'substitute:path';
export async function coach(options = {}) {
  const page = await open({ day:'2027-01-02T12:00:00Z', ...options, file:'index.html', entry:'./coach.js', key:KEY });
  return Object.assign(page, { pitch:() => globalThis.pitchStub, text:id => page.$(id).textContent, seen:id => !page.$(id).shut, went:() => globalThis.location.went ?? '' });
}
