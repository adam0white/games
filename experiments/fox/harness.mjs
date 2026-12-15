import { compact } from './traces.js';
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
  removeAttribute(key) { if(this.attributes)delete this.attributes[key]; }
  getAttribute(key) { return this.attributes?.[key] ?? null; }
  click() { if (!this.disabled) this.fire('click'); }
  focus() {
    if(document.activeElement===this)return;
    document.activeElement?.blur();
    document.activeElement=this;
    this.fire('focus');
  }
  blur() {
    if(document.activeElement===this){document.activeElement=null;this.fire('blur');}
  }
  matches(s){return s===':focus-visible' && document.activeElement===this;}
  closest(s){
    if(s.includes('button, a[href]') && this.tag==='button')return this;
    return null;
  }
  getContext(name) {
    if(name!=='2d')return null;
    if(this.id!=='finger')return context;
    // Observe the first translation of the actual example hand.
    return this.spy??=new Proxy(context,{get:(target,k)=>k==='translate'?(x,y)=>{
      this.tip??={x,y};target.translate(x,y);
    }:k==='arc'?(x,y,r,...rest)=>{
      if((r===10 || r===16) && target.lineWidth===3 && target.strokeStyle==='#fff')this.ring={x,y,r};
      target.arc(x,y,r,...rest);
    }:k==='clearRect'?(...args)=>{this.tip=null;target.clearRect(...args);}:target[k]});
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
    if(name==='click' && this.tag==='button'){
      window.fire('click');onTap?.(this);
    }
    this.dispatchEvent(Object.assign(new Event(name), data));
  }
}
export function environment() {
  const root = new Element();
  const ids = new Map([...source('index.html').matchAll(/<[^>]* id="(\w+)"[^>]*>/g)].map((m) =>
    [m[1], Object.assign(new Element(), {id:m[1],width:Number(m[0].match(/width="(\d+)"/)?.[1]??300),height:Number(m[0].match(/height="(\d+)"/)?.[1]??150),attributes:Object.fromEntries([...m[0].matchAll(/ (aria-[\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])),tag:m[0].slice(1).split(/[\s>]/)[0],className:m[0].match(/class="([^"]+)"/)?.[1]??'',hidden:/\shidden\b/.test(m[0])})]));
  const get = (id) => ids.get(id);
  Object.assign(globalThis, {
    window: root,
    addEventListener: root.addEventListener.bind(root),
    Path2D: class {},
    document: Object.assign(new Element(), {
      head: new Element(),
      body: new Element(),
      createElement: () => {
        const el=new Element();
        let name;
        Object.defineProperty(el,'id',{get:()=>name,set:id=>{name=id;ids.set(id,el);}});
        return el;
      },
      querySelector: () => null,
      getElementById: get,
    }),
  });
  return get;
}

// Like a browser navigation, each test page evaluates its own URL flags.
import {registerHooks} from 'node:module';
registerHooks({resolve(name,context,next){
  const found=next(name,context);
  if(name==='../kit/pause.js' && context.parentURL?.includes('main.js?test='))
    return {...found,url:found.url+new URL(context.parentURL).search};
  return found;
}});
let serial = 0;
export async function page(width, height, raw, search = '', hidden = false, autoSkip = true, cold = false, setup) {
  const get = environment(),
    stage = get('stage'),
    key = 'fox:run:v1';
  let clock = 1,
    next=[];
  document.hidden=hidden;
  const reads=new Set();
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
    localStorage: {
      get length() { return store.size; }, key: (i) => [...store.keys()][i] ?? null,
      getItem: (k) => {reads.add(k);return store.get(k) ?? null;}, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
    },
    requestIdleCallback: fn => jobs.push(fn),
    matchMedia: () => Object.assign(new Element(),{matches:false}),
    performance: { now: () => clock },
    requestAnimationFrame: (fn) => {
      next.push(fn);
    },
  });
  setup?.(get);
  // Synchronous test controls run without yielding between frames. Resolve
  // idle imports up front. load-check exercises a separate cold module graph.
  if(!cold){
    await import('./test-roster.mjs');
    await (await import('./scenes.js')).warmArt();
  }
  const host=await (await import('./main.js?test=' + ++serial)).ready;
  if(!cold)await host.warm();
  // A test can inspect the current checkpoint without simulating an actual
  // storage write. Only leave() and the game clock exercise persistence.
  function snapshot(){return JSON.stringify(compact(host.snapshot()));}
  const state = () => {
    idle();
    return library().load(JSON.parse(snapshot()));
  };
  const leave=()=>{window.fire('pagehide');return store;};
  const frame = (n = 1, drain = true) => {
    clock += (n * 1000) / 60;
    labels=[];
    for(const fn of next.splice(0))fn(clock);
    if (drain) idle();
    observer?.(get,labels,store.get(key),host.run,snapshot);
  };
  const frames = (n) => {
    while (n > 0) {
      frame(Math.min(6, n));
      n -= 6;
    }
  };
  const event = (type, x, el = stage, y = height * 0.81, pointerId = 1, pointerType = width > 600 ? 'mouse' : 'touch') => {
    const e = new Event('pointer' + type);
    Object.defineProperty(e, 'timeStamp', { value: clock });
    // This DOM has no bubbling. Dispatch the window capture listener too.
    if(type!=='move'){
      const capture=new Event('pointer'+type);
      Object.defineProperties(capture,{target:{value:el},pointerId:{value:pointerId}});
      window.dispatchEvent(capture);
    }
    el.dispatchEvent(
      Object.assign(e, {
        pointerType,
        pointerId,
        clientX: x,
        clientY: y,
        button: 0,
        isPrimary: pointerId === 1,
      })
    );
  };
  function skipScene(){
    if(!autoSkip || !get('scene').open)return;
    frame(0);
    for(let i=0;i<31 && get('sceneSkip').disabled;i++)frame(6);
    assert.ok(!get('sceneSkip').disabled);
    get('sceneSkip').click();idle();
  }
  const press = (id) => {
    if(id==='open')return hold(id);
    const el = get(id);
    assert.ok(!el.hidden && !el.disabled, id);
    el.fire('click');skipScene();
    // Existing opening fixtures start at the first scored take.
    if(id==='begin' && autoSkip && !get('skip').hidden && get('stage').dataset.guide==='show' &&
      state()?.run?.job===1 && state().run.mode==='learn'){
      if(autoSkip==='watch')while(get('stage').dataset.guide==='show')frame();
      get('skip').click();
    }
    idle();
    onPress?.(get,[]);
  };
  const parts=['moon','bird','bite','lamp','call','street','answer','towns','night'];
  function goPage(name){
    if(get('drawer').open)press('close');
    if(get('house').dataset.page!==name){
      const tab=get('marks').children.find(b=>b.dataset.action==='page-'+name);
      assert.ok(tab && !tab.hidden && !get('marks').hidden,name);
      tab.click();idle();onPress?.(get,[]);
    }
    assert.equal(get('house').dataset.page,name);
  }
  let rung='encore';
  function hold(id,n=37) {
    if(id==='reset' && rung==='school')id='classReset';
    const button=typeof id==='string'?get(id):id;
    assert.ok(!button.disabled && !button.hidden,id);
    event('down',width/2,button);
    frames(n);
    event('up',width/2,button);
    skipScene();idle();onPress?.(get,[]);
  }
  function click(id){
    skipScene();
    if(get('returnChart').open && id!=='closeChart')press('closeChart');
    if(id==='begin' && get('title').hidden)return;
    if(['reset','classReset','loft','square','restart'].includes(id))return hold(id);
    if(!get('house').hidden && get('paper').hidden){
      const n=parts.indexOf(id)+1;
      if(n){
        goPage(n===1?'stage':'parts');
        if(n>1){
          press('partTitle');
          const choice=get('rigs').children[n-1].children[0];
          assert.ok(!choice.disabled,id);
          choice.click();idle();
          if(get('climb').dataset.to==='lesson')press('climb');
          else if(!state().run.company.jobs[n-1].take)press('moonTale');
        }
        return;
      }
      if(['encore','tour','school'].includes(id)){
        if(!get('drawer').open)press('curtain');
        rung=id;
        assert.equal(get(id==='school'?'classReset':id==='tour'?'loft':'reset').dataset.target,id);
        return;
      }
      if(id==='trick'||id==='propBuyer'){
        if(!get('drawer').open)press('stars');
        const row=id==='trick'?get('tricks').children[state().run.job-1]:get('wares').children[0];
        const b=row.children[1];assert.ok(!b.disabled && b.tag==='button',id);
        b.click();idle();skipScene();
        if(id==='propBuyer')press('close');
        return;
      }
      if(id==='open' && get('openingRow').hidden){
        assert.equal(get('climb').dataset.to,'open');press('climb');
      }
      if(['wicks','cloth','seats','auto'].includes(id))goPage('stage');
      if(id==='retake')return press('moonTale');
      if(id==='perform')return press('playNext');
    }
    press(id);
  }
  function place(i){
    goPage('school');
    i??=get('pupils').children.findIndex(r=>!r.children[2].disabled);
    assert.ok(i>=0,'No useful placement');
    const b=get('pupils').children[i].children[2];
    assert.ok(!b.disabled);b.click();idle();
  }
  labels=[];
  if(!cold)idle();
  for(const fn of next.splice(0))fn(clock);skipScene();
  observer?.(get,labels,store.get(key),host.run,snapshot);
  return { elapse:ms=>{clock+=ms;}, target:()=>rung, warm:host.warm,leave,snapshot,goPage,hold,skipScene, idle, get, event, frame, frames, state, store, reads, click, press, place, key };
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

// A stationary test hand. Count active frames only. Every missed picture
// needs another deliberate press, even when testing a completely idle hand.
export function holdFrames(p,x,frames){
  for(let i=0;i<frames && p.get('card').hidden;i++){
    if(p.get('stage').dataset.wait){
      p.event('up',x);
      p.event('down',x);
    }
    p.frame();
  }
}
export function flatMoon(p,x,at=140){
  p.event('down',x);
  holdFrames(p,x,at);
  p.event('up',x);
  p.frames(165);
  if(p.get('card').hidden){
    p.event('down',x);
    holdFrames(p,x,2200);
    p.event('up',x);
    p.frames(165);
  }
  through(p);
}
