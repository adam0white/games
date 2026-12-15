// Keep the optional lighting geometry and shaders off the title path.
import { mark as startCost, end as endCost } from '../profile.js';
let light,T;
export async function init(){
  light??=await import('./light-set.js');
  T=light.T;
}
export function makeSet(){return light.makeSet();}

export function surface(w, h, draw) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(w);
  sheet.height = Math.ceil(h);
  const c = sheet.getContext('2d');
  if (!c) throw Error('Missing paper surface');
  draw(c);
  return sheet;
}

// Average frame spacing, including GPU backpressure. Ignore setup,
// duplicate layout draws and background-tab gaps. Leave HUD density alone.
export function frameBudget() {
  let prior,
    total = 0,
    frames = 0,
    fast = 0,
    highRefresh = false,
    tier = 0;
  return {
    sample(now, phone) {
      const delta = now - prior;
      prior = now;
      if (!(delta >= 4 && delta < 1000)) return tier;
      if (delta < 11) fast++;
      total += Math.min(100, delta);
      if (++frames === 45) {
        if (fast >= 12) highRefresh = true;
        fast = 0;
        const limit = tier === 2 ? 34 : highRefresh ? 11.5 : phone ? 19 : 18.5;
        if (total / frames > limit) tier++;
        total = frames = 0;
      }
      return tier;
    },
  };
}

export function reducedPower() {
  return (
    globalThis.navigator?.connection?.saveData === true ||
    globalThis.matchMedia?.('(prefers-reduced-data: reduce), (update: slow)')?.matches === true
  );
}

function webgl(canvas) {
  if (!T || reducedPower()) throw Error('Light unavailable');
  const config = { antialias: true, alpha: false, stencil: false, failIfMajorPerformanceCaveat: true };
  const context = canvas.getContext('webgl2', config);
  if (!context) throw Error('WebGL2 unavailable');
  try {
    return new T.WebGLRenderer({ ...config, canvas, context });
  } catch (error) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
}

// The front canvas carries only lettering and play marks. The host owns
// input, the clock, and replacing the whole surface on a failed frame.
export function lightView(canvas, paint, createRenderer = webgl) {
  const engine = createRenderer(canvas);
  const set = makeSet(),
    budget = frameBudget();
  const front = document.createElement('canvas');
  const frame = { set, c: null, w: 0, h: 0, hud: 0, now: 0 };
  let lost = false,
    disposed = false,
    w,
    h,
    hud,
    density,
    shadow,
    tier;
  const failed = () => {
    lost = true;
  };
  engine.debug.onShaderError = failed;
  engine.info.autoReset = false;
  canvas.addEventListener('webglcontextlost', failed);
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', failed);
    front.remove();
    set.dispose();
    engine.dispose();
    if (!engine.getContext().isContextLost()) engine.forceContextLoss();
  }
  function resize(level = tier || 0, cached=false) {
    if (lost || disposed) return false;
    const width = cached?w:Math.max(1, canvas.clientWidth),
      height = cached?h:Math.max(1, canvas.clientHeight);
    const ratio = cached?hud:Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2200000 / (width * height)));
    if (width === w && height === h && ratio === hud && tier === level) return;
    if (width !== w || height !== h || ratio !== hud) {
      set.clear();
      w = width;
      h = height;
      hud = ratio;
      front.width = Math.round(w * hud);
      front.height = Math.round(h * hud);
    }
    tier = level;
    canvas.dataset.tier = String(tier);
    const max = Math.sqrt([1650000, 1200000, 850000][level] / (w * h));
    density = Math.min(hud, [2, 1.4, 1][level], Math.max(1, max));
    shadow = density * [1, 0.82, 0.65][level];
    engine.setSize(Math.round(w * density), Math.round(h * density), false);
    frame.w = w;
    frame.h = h;
    frame.hud = hud;
  }
  try {
    const c = frame.c = front.getContext('2d');
    if (!c) throw Error('Missing marks');
    front.style.pointerEvents = 'none';
    front.setAttribute('aria-hidden', 'true');
    canvas.after(front);
    resize();
    return {
      resize,
      dispose,
      draw(g, t, slip, options, moment, age, drag, scene) {
        if (lost || disposed || engine.getContext().isContextLost() || c.isContextLost?.()) return false;
        const now = performance.now(),
          next = budget.sample(now, w < 700);
        if (next > 2) return false;
        if (next !== tier) resize(next,true);
        c.setTransform(front.width / w, 0, 0, front.height / h, 0, 0);
        c.clearRect(0, 0, w, h);
        engine.info.reset();
        frame.now = now;
        set.frame.revision = typeof t === 'number' ? Math.floor(t * 60 + 1e-6) : null;
        const show = paint(frame, g, t, slip, options, moment, age, drag, scene);
        if (show !== false) set.render(engine, shadow);
        const draws = engine.info.render?.calls;
        if (draws !== undefined && canvas.dataset.draws !== String(draws))
          canvas.dataset.draws = String(draws);
        return !lost;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
