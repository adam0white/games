import { library } from './storage.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

// Static descendants come from HTML. The test DOM holds dynamic children.
const html=source('index.html');
const children=new Map(),stack=[],ids=[];
for(const [tag,end,name,attrs] of html.matchAll(/<(\/?)(\w+)([^>]*)>/g)){
  if(end){stack.pop();continue;}
  const id=attrs.match(/ id="(\w+)"/)?.[1],parent=stack.findLast(Boolean);
  if(id){
    ids.push(id);
    if(!children.has(parent))children.set(parent,[]);
    children.get(parent).push(id);
  }
  if(!tag.endsWith('/>') && !['link','meta','br'].includes(name))stack.push(id);
}
function tree(get,root){
  const list=[];
  function visit(el){
    if(el.hidden || el.tag==='option'&&!el.selected || el.tag==='dialog'&&!el.open || el.className==='spoken')return '';
    const item={el,control:el.tag==='button',name:el.id||el.dataset.ticket||el.tag};
    list.push(item);
    const text=[el.textContent,...(el.id==='tools' && !el.open?[]:children.get(el.id)??[]).filter(()=>el.id).map(k=>visit(get(k))),
      ...el.children.filter(c=>c.tag).map(visit)].filter(Boolean).join(' ');
    return item.label=text || (el.id==='settings'||el.dataset.stop?el.getAttribute('aria-label'):'');
  }
  visit(get(root));return list;
}
export {tree,children,ids};
// Command spies catch invalid geometry and broken event wiring. They
// neither rasterise a pixel nor emulate WebGL, layout or an audio device.
export let calls = 0;
const drawing = [];
let capture = false;
let onTap;
export function countTaps(fn){onTap=fn;}
let observer, labels=[],onPress;
export function watchPress(fn){onPress=fn;}
export function watch(fn) { observer=fn; }
const observe =
  (name) =>
  (...args) => {
    operation(...args);
    if (observer && (name==='fillText'||name==='strokeText')) labels.push(args[0]);
    if (capture) drawing.push([name, ...args]);
  };
export function trace(fn) {
  drawing.length = 0;
  capture = true;
  try {
    fn();
  } finally {
    capture = false;
  }
  return drawing.slice();
}
function operation(...args) {
  for (const v of args)
    if (typeof v === 'number' && !Number.isFinite(v)) assert.fail('Non-finite canvas argument');
  calls++;
}
const gradient = (...args) => {
  operation(...args);
  return { addColorStop: operation };
};
const context = new Proxy(
  {
    ...Object.fromEntries(
      [
        'fillText', 'strokeText',
        'translate',
        'drawImage',
        'arc',
        'ellipse',
        'scale',
        'lineTo',
        'moveTo',
        'rotate',
        'setLineDash',
        'fillRect',
      ].map((k) => [k, observe(k)])
    ),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  },
  {
    get: (obj, k) => obj[k] ?? operation,
  }
);
export class Element extends EventTarget {
  constructor() {
    super();
    this.style = { setProperty(k, v) { this[k] = v; } };
    this.dataset = {};
    this.className='';
    const toggle=(k,on)=>{
      const set=new Set(this.className.split(/\s+/).filter(Boolean));
      if(on??!set.has(k))set.add(k);else set.delete(k);
      this.className=[...set].join(' ');
    };
    this.classList = {add:k=>toggle(k,true),toggle,contains:k=>this.className.split(' ').includes(k)};
    this.clientWidth = 320;
    this.clientHeight = 568;
    this.children = [];
    this.textContent = '';
    this.open = false;
  }
  addEventListener(type,...args) {
    (this.handlers??=new Set()).add(type);super.addEventListener(type,...args);
  }
  set textContent(text) {
    this.text = text;
    this.children = [];
  }
  get textContent() {
    return this.text;
  }
  after() {}
  remove() {}
  append(...items) {
    this.children.push(...items);
  }
  prepend(...items) {
    this.children.unshift(...items);
  }
  replaceChildren(...items) {
    this.children = items;
  }
  setAttribute(key, value) {
    (this.attributes ??= {})[key] = String(value);
  }
  getAttribute(key) { return this.attributes?.[key] ?? null; }
  click() { if (!this.disabled) this.fire('click'); }
  blur() {}
  getContext(name) {
    return name === '2d' ? context : null;
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  setPointerCapture(id) {
    this.held = id;
  }
  hasPointerCapture(id) {
    return id === this.held;
  }
  releasePointerCapture() {
    this.held = null;
  }
  fire(name, data = {}) {
    if(name==='click' && this.tag==='button')onTap?.(this);
    this.dispatchEvent(Object.assign(new Event(name), data));
  }
}
export function environment() {
  const root = new Element();
  const ids = new Map([...source('index.html').matchAll(/<[^>]* id="(\w+)"[^>]*>/g)].map((m) =>
    [m[1], Object.assign(new Element(), {id:m[1],width:Number(m[0].match(/width="(\d+)"/)?.[1]??300),height:Number(m[0].match(/height="(\d+)"/)?.[1]??150),attributes:Object.fromEntries([...m[0].matchAll(/ (aria-[\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])),tag:m[0].slice(1).split(/[\s>]/)[0],className:m[0].match(/class="([^"]+)"/)?.[1]??'',hidden:/\bhidden\b/.test(m[0])})]));
  const get = (id) => ids.get(id);
  Object.assign(globalThis, {
    window: root,
    addEventListener: root.addEventListener.bind(root),
    Path2D: class {},
    document: Object.assign(new Element(), {
      head: new Element(),
      body: new Element(),
      createElement: () => new Element(),
      querySelector: () => null,
      getElementById: get,
    }),
  });
  return get;
}

let serial = 0;
export function classicPage(w,h,raw,...args){
  const store=raw instanceof Map?new Map(raw):new Map([['fox:run:v1',raw??'{broken']]);
  store.set('fox:set:layout','classic');
  return page(w,h,store,...args);
}
export async function page(width, height, raw, search = '', hidden = false, autoSkip = true) {
  const get = environment(),
    stage = get('stage'),
    key = 'fox:run:v1';
  let clock = 1,
    next;
  document.hidden=hidden;
  const store = new Map(raw instanceof Map ? raw : [[key, raw ?? '{broken']]);
  const jobs = [];
  const idle = () => { while (jobs.length) jobs.shift()(); };
  Object.assign(stage, { clientWidth: width, clientHeight: height });
  const create = document.createElement;
  document.createElement = (name) =>
    Object.assign(create(name), { tag:name, clientWidth: width, clientHeight: height });
  Object.assign(globalThis, {
    PORTAL: 'test-no-recorder',
    location: { search },
    confirm: () => true,
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    requestIdleCallback: fn => jobs.push(fn),
    matchMedia: () => new Element(),
    performance: { now: () => clock },
    requestAnimationFrame: (fn) => {
      next = fn;
    },
  });
  await (await import('./main.js?test=' + ++serial)).ready;
  const state = () => {
    idle();
    return library().load(JSON.parse(store.get(key)), k => JSON.parse(store.get(k) ?? 'null'));
  };
  const frame = (n = 1, drain = true) => {
    clock += (n * 1000) / 60;
    labels=[];
    next(clock);
    if (drain) idle();
    observer?.(get,labels,store.get(key));
  };
  const frames = (n) => {
    while (n > 0) {
      frame(Math.min(6, n));
      n -= 6;
    }
  };
  const event = (type, x, el = stage, y = height * 0.81, pointerId = 1) => {
    const e = new Event('pointer' + type);
    Object.defineProperty(e, 'timeStamp', { value: clock });
    el.dispatchEvent(
      Object.assign(e, {
        pointerType: width > 600 ? 'mouse' : 'touch',
        pointerId,
        clientX: x,
        clientY: y,
        button: 0,
        isPrimary: pointerId === 1,
      })
    );
  };
  const prices=['wicks','cloth','seats'];
  document.elementFromPoint=(x,y)=>{
    const id=prices.find(k=>{
      const rect=n=>parseFloat(get(k).style['--floor-'+n]);
      return !get(k).hidden && x>=rect('x') && x<rect('x')+rect('w') && y>=rect('y') && y<rect('y')+rect('h');
    });
    return id && {closest:()=>({id})};
  };
  function skipScene(){
    if(!autoSkip || !get('scene').open)return;
    frame(0);
    for(let i=0;i<21 && get('sceneSkip').disabled;i++)frame(6);
    assert.ok(!get('sceneSkip').disabled);
    get('sceneSkip').click();idle();
  }
  const press = (id) => {
    const el = get(id);
    assert.ok(!el.hidden && !el.disabled, id);
    el.fire('click');skipScene();
    idle();
    onPress?.(get,[]);
  };
  // Traverse real controls, including their containing rooms. A bot may
  // name a destination, but must use the same path as a player.
  const click = id=>{
    if(get('returnChart').open && id!=='closeChart')press('closeChart');
    if(id==='begin' && get('title').hidden)return; // already resumed
    if(!get('house').hidden && get('paper').hidden && get('inspection').hidden) {
      const via={backstage:'troupe',company:'nell'};
      const room=['stretch','keepWay'].includes(id)?'company':
        ['mapKey','perform','retake','trick','challenge','inspectLight','inspectScreen','inspectSeats',
         'moon','bird','bite','lamp','call','street','answer','towns','night'].includes(id)?'backstage':null;
      if(['nell','spools','encore','tour','school','open','troupe'].includes(id)){
        if(!get('rooms').hidden && !get('cancel').hidden)press('cancel');
        else if(!get('rooms').hidden && !get('dismiss').hidden)press('dismiss');

      }
      if(['encore','tour','school','open'].includes(id) && get(id).hidden && !get('curtain').hidden){
        press('curtain');
        const row=get('curtains').children.find(el=>el.dataset.ticket===id);
        assert.ok(row && !get('curtains').hidden,'Curtain row '+id);
        row.click();skipScene();idle();return;
      }
      if(['tour','school','open'].includes(id) && get(id).hidden && !get('travel').hidden){
        const mark=get('marks').children.find(b=>b.dataset.stop===id);
        assert.ok(mark,'room '+id);
        mark.click();skipScene();idle();return;
      }
      if(id==='auto' && get('auto').hidden) click('inspectLight');
      if(room && get(room).hidden) {
        if(!get('rooms').hidden && !get('cancel').hidden)press('cancel');
        else if(!get('rooms').hidden && !get('dismiss').hidden)press('dismiss');

        if(!get('landing').hidden){
          if(!get('tryPart').hidden && id===['moon','bird','bite','lamp','call','street','answer','towns','night'][state().run.company.completed])return press('tryPart');
          if (get('playNext').dataset.target===id && state().run.job===1) return press('playNext');
          if (!get('landmark').hidden && get('landmark').dataset.place===id) return press('landmark');

        }

        if(via[room]) click(via[room]);
        assert.ok(!get('rooms').hidden && !get(room).hidden,'access '+id);
      }
    }
    press(id);
    if(['moon','bird','bite','lamp','call','street','answer','towns','night'].includes(id)
      && !get('tryPart').hidden && get('rooms').hidden
      && ['moon','bird','bite','lamp','call','street','answer','towns','night'].indexOf(id)>=state().run.company.completed)press('tryPart');
  };
  const place = child=>{
    if(get('bench').hidden) click('nell');
    if(get('house').dataset.room==='company')child.click();
    assert.ok(!get('bench').hidden && !child.hidden);
    const target=get(prices[+child.dataset.index%3]);
    const rect=n=>parseFloat(target.style['--floor-'+n]);
    const x=rect('x')+rect('w')/2,y=rect('y')+rect('h')-22;
    event('down',width/2,child,height*.8);
    event('move',x,child,y);
    event('up',x,child,y);
  };
  labels=[];
  idle();
  next(clock);skipScene();
  observer?.(get,labels,store.get(key));
  return { skipScene, idle, get, event, frame, frames, state, store, click, press, place, key };
}

// Locate the cut paper moon by its unblurred sprite bounds. Read the
// actual translation sent to canvas, in CSS px before device scaling.
export function moonX(ops) {
  const end = ops.findLastIndex(
    ([op, , x, y, w]) => op === 'drawImage' && x === -111 && y === -111 && w === 222
  );
  assert.ok(end > 0, 'visible paper moon');
  return ops
    .slice(0, end)
    .filter(([op]) => op === 'translate')
    .at(-2)[1];
}

// Use real controls, including the inspection and return that finish
// the Thread lesson. Tests that need precise timing drive these separately.
export function turn(p) {
  const {get}=p;
  if(get('scene').open)p.skipScene();
  else if(get('returnChart').open)get('closeChart').click();
  else if (!get('unfold').hidden) get('unfold').click();
  else if (!get('spot').hidden) get('spot').click();
  else if (!get('inspection').hidden) get('resume').click();
  else if (!get('audition').hidden && !get('house').hidden) get(get('cancel').hidden?'dismiss':'cancel').click();
  else return false;
  p.idle?.();
  return true;
}
export function through(p) {
  for(let i=0;p.get('scene').open || !p.get('paper').hidden || p.get('returnChart').open;i++) {
    assert.ok(i<32 && turn(p),'unanswered card');
  }
}

export function threePips(ops) {
  const dots=ops.filter(([op,x,y,a,b])=>op==='ellipse' && a===b && a>=4 && a<=12);
  const inset=dots.filter(([,x,y,a])=>dots.some(([,u,v,b])=>x===u && y===v && b===a+2));
  assert.equal(inset.length,3,'three rim pips');
  assert.ok(inset[0][1]<inset[1][1] && inset[1][1]<inset[2][1]);
  assert.ok(inset[1][2]<inset[0][2] && inset[1][2]<inset[2][2]);
}
export function gentler(p){
  p.click('settings');
  p.get('choices').children.find(row=>row.dataset.setting==='pace').children.find(c=>c.dataset.value==='gentler').click();
  p.click('back');
}
