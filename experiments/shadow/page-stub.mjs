// A small stand-in for a browser, so page-check.mjs can run the real main.js in Node. It parses index.html,
// keeps focus, storage and events, and hands out frames one at a time. It has no layout and no WebGL.
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('./', import.meta.url);
// The page asks view.js for a stage. With globalThis.fakeView set it gets that one.
registerHooks({ load(url, context, next) {
  const out = next(url, context);
  // The paper room is the real one, and the check can ask what it drew.
  if (url.startsWith(here.href + 'flat.js')) return { ...out, source:String(out.source).replace('export function stage(', 'export const stage = (...a) => (globalThis.paperView = realStage(...a));\nfunction realStage(') };
  if (!url.startsWith(here.href + 'view.js')) return out;
  return { ...out, source:String(out.source).replace('export function stage(', 'export const stage = (...a) => globalThis.fakeView || realStage(...a);\nfunction realStage(') };
} });

let page;                       // the document in use
export const pen = () => new Proxy({ globalAlpha:1 }, { get:(o, k) => (k in o ? o[k] : (...a) => { for (const x of a) if (typeof x === 'number' && !Number.isFinite(x)) throw Error(String(k) + ' got ' + x); return { addColorStop() {} }; }), set:(o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw Error(`${String(k)} is no number`); o[k] = v; return true; } });
class Target {
  constructor() { this.heard = {}; }
  addEventListener(type, fn) { (this.heard[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.heard[type] = (this.heard[type] || []).filter(f => f !== fn); }
  dispatch(type, extra = {}) {
    const event = { type, target:this, timeStamp:performance.now(), defaultPrevented:false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
    this['on' + type]?.(event);
    for (const fn of this.heard[type] || []) fn(event);
    return event;
  }
}
class Node extends Target {
  constructor(tag) {
    super();
    this.tag = tag; this.tagName = tag.toUpperCase(); this.kids = []; this.attrs = {}; this.dataset = {}; this.parent = null; this.disabled = false; this.words = '';
    this.style = { setProperty(k, v) { this[k] = v; } };
    const self = this;
    const names = () => (self.attrs.class || '').split(' ').filter(Boolean);
    this.classList = { contains:c => names().includes(c), add:c => this.classList.toggle(c, true), remove:c => this.classList.toggle(c, false),
      toggle(c, on = !names().includes(c)) { self.attrs.class = [...names().filter(x => x !== c), ...(on ? [c] : [])].join(' '); return on; } };
  }
  get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = v; }
  get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = v; }
  get hidden() { return 'hidden' in this.attrs; } set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  set tabIndex(v) { this.attrs.tabindex = String(v); }
  get children() { return this.kids; }
  get isConnected() { return this === page.body || Boolean(this.parent?.isConnected); }
  get textContent() { return this.words + this.kids.map(k => k.textContent).join(''); }
  set textContent(v) { this.replaceChildren(); this.words = String(v); }
  set innerHTML(v) { this.replaceChildren(); }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  append(...xs) { for (const x of xs) { const n = x instanceof Node ? x : Object.assign(new Node('#text'), { words:String(x) }); n.parent?.kids.splice(n.parent.kids.indexOf(n), 1); n.parent = this; this.kids.push(n); } }
  prepend(...xs) { this.append(...xs); }
  replaceChildren(...xs) { for (const k of this.kids) k.parent = null; this.kids = []; this.words = ''; this.append(...xs); }
  remove() { if (this.parent) this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; }
  *walk() { for (const k of this.kids) { yield k; yield* k.walk(); } }
  is(sel) {
    const m = /^([a-z0-9]*)((?:[#.][\w-]+|\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/i.exec(sel);
    if (!m || (m[1] && m[1] !== this.tag)) return false;
    return [...m[2].matchAll(/([#.])([\w-]+)|\[([\w-]+)(?:="?([^\]"]*)"?)?\]/g)].every(([, k, v, a, w]) =>
      k === '#' ? this.id === v : k === '.' ? this.classList.contains(v) : w === undefined ? a in this.attrs : this.attrs[a] === w);
  }
  querySelectorAll(sel) { const last = sel.split(',').map(s => s.trim().replace(/^:scope\s*>\s*/, '').split(/\s+/).pop()); return [...this.walk()].filter(n => last.some(s => n.is(s))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  contains(n) { for (; n; n = n.parent) if (n === this) return true; return false; }
  closest(sel) { for (let n = this; n; n = n.parent) if (sel.split(',').some(s => n.is(s.trim()))) return n; return null; }
  get shut() { for (let n = this; n; n = n.parent) if (n.hidden) return true; return false; }
  focus() { if (!this.disabled && this.isConnected && !this.shut && (this.tag === 'button' || this.tag === 'a' || 'tabindex' in this.attrs)) page.focused = this; }
  scrollIntoView() { page.scrolled = this.id; }
  getClientRects() { return [1]; } getBoundingClientRect() { return { left:0, top:0, width:1, height:1 }; }
  click() { if (!this.disabled) this.dispatch('click'); }
  // No WebGL. The 2D picture takes every stroke and keeps none.
  getContext(kind) { return kind === '2d' && !globalThis.noPen ? (this.pen ??= pen()) : null; }
  insertBefore(n, at) { n.parent?.kids.splice(n.parent.kids.indexOf(n), 1); n.parent = this; this.kids.splice(this.kids.indexOf(at), 0, n); } get parentNode() { return this.parent; }
}
function parse(html) {
  const root = new Node('html'), stack = [root];
  for (const m of html.replace(/<!doctype[^>]*>/i, '').matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
    const top = stack.at(-1);
    if (m[4]) { if (m[4].trim()) top.append(m[4]); continue; }
    if (m[1]) { stack.pop(); continue; }
    if (m[2] === 'html') continue;
    const n = new Node(m[2]);
    for (const [, k, v = ''] of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      n.attrs[k] = v;
      if (k.startsWith('data-')) n.dataset[k.slice(5).replace(/-(.)/g, (_, c) => c.toUpperCase())] = v;
    }
    top.append(n);
    if (!['meta', 'link'].includes(m[2])) stack.push(n);
  }
  return root;
}

let loads = 0;
// Opens the page. storage: a Map that outlives it. still: the system asks for reduced motion. view: false for no WebGL.
export async function open({ query = '', storage = new Map(), still = false, view = true, day = '' } = {}) {
  const root = parse(fs.readFileSync(new URL('index.html', here), 'utf8')), win = new Target(), frames = [], sent = [];
  const doc = page = Object.assign(new Target(), { documentElement:root, head:root.querySelector('head'), body:root.querySelector('body'), hidden:false, visibilityState:'visible', focused:null, title:'',
    createElement:tag => new Node(tag), getElementById:id => root.querySelector('#' + id), querySelector:s => root.querySelector(s), querySelectorAll:s => root.querySelectorAll(s) });
  Object.defineProperty(doc, 'activeElement', { get:() => doc.focused?.isConnected && !doc.focused.disabled && !doc.focused.shut ? doc.focused : doc.body });
  const clock = { now:1000, date:day ? Date.parse(day) : Date.UTC(2027, 0, 2, 12) };
  const RealDate = open.Date ??= Date;
  class PageDate extends RealDate { constructor(...a) { super(...(a.length ? a : [clock.date])); } static now() { return clock.date; } }
  const store = { getItem:k => storage.has(k) ? storage.get(k) : null, setItem(k, v) { if (storage.full) throw Error('full'); storage.set(k, String(v)); }, removeItem:k => storage.delete(k) };
  const session = new Map();
  const put = (k, v) => Object.defineProperty(globalThis, k, { value:v, configurable:true, writable:true });
  const env = { document:doc, window:globalThis, localStorage:store, sessionStorage:{ getItem:k => session.get(k) ?? null, setItem:(k, v) => session.set(k, v), removeItem:k => session.delete(k) },
    location:new URL('http://localhost/shadow/' + query), history:{ replaceState() {}, length:1 }, navigator:{ language:'en', languages:['en'] }, Date:PageDate,
    matchMedia:() => ({ matches:still, addEventListener() {} }), requestAnimationFrame:fn => frames.push(fn), scrollTo() {}, innerWidth:390, innerHeight:844,
    MutationObserver:class { observe() {} }, addEventListener:win.addEventListener.bind(win), removeEventListener:win.removeEventListener.bind(win),
    fetch:async (_, o) => { sent.push(o); return { status:200, json:async () => ({}) }; }, fakeView:view ? { warn:c => { self.crosses = c; }, react:(...a) => self.seen.push(['react', ...a]), title:o => self.seen.push(['title', o.bond]), place:el => self.seen.push(['place', el.id]), load:(room, more = {}) => { self.room = room; self.look = more.look; self.page = more.page; }, show:(st, snap, held) => { self.st = st; self.held = held; }, frame() {}, fit() {}, spot:() => [0, 0], cellAt:() => -1, mark:cells => { self.marked = [...cells]; } } : null,
    performance:{ now:() => clock.now, timeOrigin:0, getEntriesByType:() => [] } };
  for (const [k, v] of Object.entries(env)) put(k, v);
  const $ = id => doc.getElementById(id);
  const self = { seen:[], crosses:[], $, doc, win, storage, sent, clock, marked:[],
    save:() => JSON.parse(storage.get('shadow:save') || 'null'),
    // One frame each 40 ms of page time.
    async frames(n = 1) { for (let i = 0; i < n; i++) { clock.now += 40; for (const fn of frames.splice(0)) fn(clock.now); await new Promise(r => setImmediate(r)); } },
    click(id) { const b = $(id); if (!b) throw Error('no #' + id); b.focus(); b.click(); },
    // Another tab wrote the save.
    other(value) { storage.set('shadow:save', JSON.stringify(value)); win.dispatch('storage', { key:'shadow:save', newValue:JSON.stringify(value) }); },
    screen:() => doc.body.dataset.screen };
  const ready = import('./main.js?page=' + ++loads);
  await ready;
  return self;
}
