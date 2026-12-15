/** Scene lab: every place, time and look without running the game. Served by `vite` in dev at
 * /murmur/scene-lab.html; it is not a build input. State lives in the URL hash so a view can be linked. */
import '../style.css';
import './lab.css';
import { PLACE_PROPS, sceneForMoment } from './data.ts';
import { mountScene } from './scene.ts';
import type { ActKind, Look, Place, Props, SceneHandle, SceneSpec } from './types.ts';
import { ACT_KINDS, PLACES } from './types.ts';

const TIMES: [string, number][] = [
  ['06:40', 400],
  ['12:40', 760],
  ['18:10', 1090],
  ['21:30', 1290],
];

/** A real moment for each place, so the mock card shows real words. */
type Sample = { id: string; scene: string; pull: string; opts: [string, string][] };
const SAMPLES: Partial<Record<Place, Sample>> = {
  bed: {
    id: 'alarm-1',
    scene: 'It is 06:40 on Monday. Her alarm rings. The unfinished shelf is in the corner.',
    pull: 'Sleep for five more minutes. You don’t have to obey the alarm.',
    opts: [
      ['Get up and put your feet on the floor.', 'if pushed'],
      ['Sleep for five more minutes.', 'yes'],
    ],
  },
  home: {
    id: 'shelf-4',
    scene:
      'Dilan is home. The unfinished shelf is still there. The screws have been in their little bag since March.',
    pull: 'Watch a show. The shelf has waited since March.',
    opts: [
      ['Build the shelf.', 'rather not'],
      ['Watch a show.', 'yes'],
      ['Ask Aylin to help on Saturday.', 'later'],
    ],
  },
  phone: {
    id: 'gym-5',
    scene: 'An email from the gym says, “We miss you! Your membership renews Friday.” It is Friday.',
    pull: 'Leave it for now. It renews by itself.',
    opts: [
      ['Cancel the gym membership.', 'if pushed'],
      ['Go tonight, after work.', 'rather not'],
      ['Leave it for now.', 'yes'],
    ],
  },
  depot: {
    id: 'late-1',
    scene: 'It is 08:25. Murat looks at the clock, then at her. “Did traffic hold you up?”',
    pull: 'Say the ring road delayed you. He has a whole shift to think about.',
    opts: [
      ['Say you overslept.', 'if pushed'],
      ['Say the ring road delayed you.', 'yes'],
    ],
  },
  canteen: {
    id: 'lunch-1',
    scene: 'It is lunchtime. Murat is doing an impression of Ece crying in her van. People are laughing.',
    pull: 'Laugh along. It costs nothing.',
    opts: [
      ['Laugh along.', 'yes'],
      ['Eat outside.', 'if pushed'],
      ['“She found it, didn’t she?”', 'rather not'],
    ],
  },
  yard: {
    id: 'lunch-12',
    scene: 'Dilan is eating lunch on the loading dock. Aylin texts: “Are we still all right for later?”',
    pull: 'Say yes. Let one thing stay simple.',
    opts: [
      ['Say yes.', 'yes'],
      ['Say you’re busy.', 'rather not'],
    ],
  },
  bus: {
    id: 'bus-1',
    scene: 'Dilan is on the bus home. She can call Mum or look at other things on her phone.',
    pull: 'You spoke to her as recently as the weekend. You can wait before talking again.',
    opts: [
      ['Call Mum.', 'if pushed'],
      ['Scroll for a bit.', 'yes'],
      ['Text Mum and promise to call tomorrow.', 'later'],
    ],
  },
  aylin: {
    id: 'family-10',
    scene: 'Dilan is in Aylin’s kitchen. Aylin hands her a spoon. “Taste that. Don’t just say it’s nice.”',
    pull: 'Say it’s nice. It is nice.',
    opts: [
      ['Say yes.', 'yes'],
      ['Leave it.', 'rather not'],
      ['Sit with Ece.', 'later'],
    ],
  },
  bowling: {
    id: 'bowl-5',
    scene:
      'They are on lane six. Ece bowls like she drives. Murat keeps score in pen. Dilan’s phone is in her pocket.',
    pull: 'Play another game. Mum will still be there tomorrow.',
    opts: [
      ['Call Mum from the car park.', 'if pushed'],
      ['Play another game.', 'yes'],
    ],
  },
};

/** Halil's rooms have their own pictures list (src/campaign/halil/pictures.ts); here they show bare. */
const SAMPLE = (place: Place): Sample =>
  SAMPLES[place] ?? {
    id: place,
    scene: 'A room in Halil’s month.',
    pull: 'It is only bread. Stand.',
    opts: [['Sit down for it.', 'yes']],
  };

const NIGHT = {
  id: 'bed-1',
  scene:
    'It is 21:30. Dilan is in bed. The phone is warm in her hand. The beach photo is still on its lock screen.',
  pull: 'You’ve had a long Monday. Watch other people’s lives for a bit.',
  opts: [
    ['Write the day down.', 'rather not'],
    ['Watch one more video.', 'yes'],
    ['Put the phone on the floor and go to sleep.', 'if pushed'],
  ] as [string, string][],
};

interface State {
  place: Place;
  t: number;
  look: Look;
  people: string;
  tired: number;
  tense: number;
  props: Props;
  view: 'all' | 'card' | 'strip';
  act: string;
  freeze: number;
  voice: string;
  still: boolean;
  theme: string;
  sound: boolean;
  gap: boolean;
  first: boolean;
}

function readHash(): State {
  const q = new URLSearchParams(location.hash.slice(1));
  const place = (PLACES as readonly string[]).includes(q.get('place') ?? '')
    ? (q.get('place') as Place)
    : 'bed';
  const props: Props = {};
  for (const pair of (q.get('props') ?? '').split(',')) {
    const [key, raw] = pair.split(':');
    if (!key || raw === undefined) continue;
    props[key] = raw === 'true' ? true : raw === 'false' ? false : Number(raw);
  }
  return {
    place,
    t: Number(q.get('t') ?? 400),
    look: (['ink', 'lamp', 'off'] as const).find((l) => l === q.get('look')) ?? 'ink',
    people: q.get('people') ?? 'auto',
    tired: Number(q.get('tired') ?? 0),
    tense: Number(q.get('tense') ?? 0),
    props,
    view: (['all', 'card', 'strip'] as const).find((v) => v === q.get('view')) ?? 'all',
    act: q.get('act') ?? '',
    freeze: Number(q.get('freeze') ?? -1),
    voice: q.get('voice') ?? '',
    still: q.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches,
    theme: q.get('theme') ?? '',
    sound: false,
    gap: q.get('gap') === '1',
    first: q.get('first') === '1',
  };
}

const state = readHash();
if (state.theme) document.documentElement.dataset.theme = state.theme;
const host = document.getElementById('scene-lab') as HTMLElement;
const handles: SceneHandle[] = [];

function specFor(place: Place, t: number): SceneSpec {
  const m = sceneForMoment(place === 'bed' && t > 900 ? 'bed-1' : SAMPLE(place).id, place);
  return {
    place,
    minuteOfDay: t,
    day: 1,
    people: state.people === 'auto' ? m.people : state.people.split(',').filter(Boolean),
    mood: { tired: state.tired, tense: state.tense },
    props: { ...m.props, ...state.props },
  };
}

function cardHtml(place: Place): string {
  const sample = place === 'bed' && state.t > 900 ? NIGHT : SAMPLE(place);
  const clock = `${String(Math.floor(state.t / 60)).padStart(2, '0')}:${String(state.t % 60).padStart(2, '0')}`;
  const card = `<div class="sheet open" id="sheet"><div class="card">
      <div class="card-text">
        <p class="scene">${sample.scene}</p>
        <p class="voice-label other-label" data-voice="other">Other voice</p><p class="pull notebook-text other-voice">${sample.pull}</p>
      </div>
      <div class="opts card-actions"><p class="voice-label your-label" data-voice="you">Your voice</p>${sample.opts
        .map(
          ([ink, lean]) =>
            `<button class="opt"><span class="fill"></span><span class="ink">${ink}</span><span class="lean notebook-text">${lean}</span></button>`,
        )
        .join('')}
        <button class="hush">Say nothing</button>
      </div>
    </div></div>`;
  const gap = `<div class="sheet" id="sheet"><div class="gap-actions"><p class="soft desktop-only">Her day continues. Her next choice will appear here.</p><button class="quiet" id="hurry" aria-label="Next choice">Next choice ⏩</button></div></div>`;
  return `<div id="app"><div class="day${state.gap ? '' : ' has-card'}" id="dayroot">
    <header class="top"><span class="when"><span class="dayname notebook-text"><span class="long">Monday</span></span> <span class="clock">${clock}</span></span><div class="top-controls"><button class="info-btn" aria-label="Information">i</button><button class="menu-btn" aria-label="Game menu">≡</button></div></header>
    <div class="state-strip" role="status"><span>${state.gap ? 'She is answering.' : '52 seconds to answer.'}</span><svg class="timer" viewBox="0 0 300 6" preserveAspectRatio="none" aria-hidden="true"${state.gap ? ' hidden' : ''}><path pathLength="100" stroke-dasharray="78 100" d="M2,3H298"/></svg></div>
    <div class="journal" id="journal">${
      state.gap
        ? `<div class="journal-entry"><p class="jl jscene">${sample.scene}</p></div><div class="journal-entry"><p class="record-yours">You suggested “${sample.opts[0]?.[0] ?? ''}”</p></div>`
        : state.first
          ? ''
          : '<div class="journal-entry"><p class="jl n"><span class="jt">earlier</span> (An earlier line of her day sits here in the game.)</p></div>'
    }</div>
    <div class="day-scene" data-scene></div>
    ${state.gap ? gap : card}
  </div></div>`;
}

/** The address of the card view that matches the controls. */
function cardHash(): string {
  const props = Object.entries(state.props)
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  const q = new URLSearchParams({
    view: 'card',
    place: state.place,
    t: String(state.t),
    look: state.look,
    people: state.people,
    tired: String(state.tired),
    tense: String(state.tense),
    theme: state.theme,
    still: state.still ? '1' : '0',
  });
  if (props) q.set('props', props);
  return q.toString();
}

function mount(el: HTMLElement, look: Look, spec: SceneSpec, still = state.still): SceneHandle {
  const h = mountScene(el, { look, reducedMotion: still, sound: state.sound });
  h.show(spec);
  handles.push(h);
  return h;
}

function afterMount(h: SceneHandle) {
  if (state.voice === 'pencil' || state.voice === 'you') h.voice(state.voice);
  if ((ACT_KINDS as readonly string[]).includes(state.act)) {
    h.act(state.act as ActKind);
    if (state.freeze >= 0) h.freezeAct(state.freeze);
  }
}

function build() {
  for (const h of handles.splice(0)) h.destroy();
  host.innerHTML = '';
  const spec = specFor(state.place, state.t);
  if (state.view === 'card') {
    host.className = 'lab-bare';
    host.innerHTML = cardHtml(state.place);
    afterMount(mount(host.querySelector('[data-scene]') as HTMLElement, state.look, spec));
    return;
  }
  if (state.view === 'strip') {
    host.className = 'lab-wide';
    for (const look of state.look === 'off' ? (['ink', 'lamp'] as const) : [state.look]) {
      const strip = document.createElement('div');
      strip.className = 'lab-strip';
      host.append(strip);
      afterMount(mount(strip, look, spec));
    }
    return;
  }
  host.className = 'lab';
  const btn = (label: string, on: boolean, data: string) =>
    `<button aria-pressed="${on}" ${data}>${label}</button>`;
  const defaults = PLACE_PROPS[state.place];
  const current = { ...sceneForMoment(SAMPLE(state.place).id, state.place).props, ...state.props };
  host.innerHTML = `<h1>Two Voices: scene lab</h1>
  <div class="lab-bar">
    <div class="grp"><span>Place</span>${PLACES.map((p) => btn(p, p === state.place, `data-place="${p}"`)).join('')}</div>
    <div class="grp"><span>Time</span>${TIMES.map(([label, t]) => btn(label, t === state.t, `data-t="${t}"`)).join('')}<input type="range" min="0" max="1439" step="5" value="${state.t}" data-range="t" aria-label="Minute of day"></div>
    <div class="grp"><span>Look</span>${(['ink', 'lamp', 'off'] as const).map((l) => btn(l, l === state.look, `data-look="${l}"`)).join('')}</div>
    <div class="grp"><span>She</span>${ACT_KINDS.map((a) => `<button data-act="${a}">${a}</button>`).join('')}<button data-reset>rest</button></div>
    <div class="grp"><span>Voice</span><button data-voice-btn="pencil">pencil</button><button data-voice-btn="you">you</button><button data-tick>tick</button></div>
    <div class="grp"><span>People</span>${['auto', '', 'aylin', 'ece', 'murat', 'ece,murat'].map((p) => btn(p || 'alone', p === state.people, `data-people="${p}"`)).join('')}</div>
    <div class="grp"><span>Tired</span><input type="range" min="0" max="1" step="0.1" value="${state.tired}" data-range="tired" aria-label="Tired"><span>Tense</span><input type="range" min="0" max="1" step="0.1" value="${state.tense}" data-range="tense" aria-label="Tense"></div>
    <div class="grp"><span>Objects</span>${Object.entries(defaults)
      .map(([key, fallback]) =>
        typeof fallback === 'boolean'
          ? btn(key, !!current[key], `data-prop="${key}"`)
          : `<label>${key} <input type="range" min="0" max="${key === 'pins' ? 10 : key === 'shelf' ? 4 : 1}" step="${key === 'boardRed' ? 0.1 : 1}" value="${current[key]}" data-num="${key}"></label>`,
      )
      .join('')}</div>
    <div class="grp">${btn('Sound', state.sound, 'data-sound')}${btn('Reduced motion', state.still, 'data-still')}${btn('Dark paper', state.theme === 'dark', 'data-theme-btn')}</div>
  </div>
  <div class="lab-stages"><iframe class="lab-phone" title="The scene in the game's card, phone size"></iframe><div style="flex:1 1 420px;display:flex;flex-direction:column;gap:10px"><div class="lab-strip" data-strip="ink"></div><div class="lab-strip" data-strip="lamp"></div></div></div>
  <h2>Every place, four times of day, both looks (still)</h2>
  <div class="lab-sheet" id="lab-sheet"></div>`;
  // The phone is a frame of this same page, so the game's own media queries see a phone-sized window.
  const phone = host.querySelector('iframe') as HTMLIFrameElement;
  phone.src = `scene-lab.html#${cardHash()}`;
  let nudge = 0;
  const inPhone = (extra: string) => {
    nudge += 1;
    phone.contentWindow?.location.replace(`scene-lab.html#${cardHash()}&${extra}&n=${nudge}`);
  };
  const main: SceneHandle[] = [];
  for (const strip of host.querySelectorAll<HTMLElement>('[data-strip]'))
    main.push(mount(strip, strip.dataset.strip as Look, spec));
  for (const h of main) afterMount(h);

  // The contact sheet mounts a cell only when it scrolls into view.
  const sheet = host.querySelector('#lab-sheet') as HTMLElement;
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        const cell = e.target as HTMLElement;
        mount(
          cell,
          cell.dataset.look as Look,
          specFor(cell.dataset.p as Place, Number(cell.dataset.t)),
          true,
        );
      }
    },
    { rootMargin: '200px' },
  );
  for (const place of PLACES)
    for (const look of ['ink', 'lamp'] as const)
      for (const [label, t] of TIMES) {
        const cell = document.createElement('div');
        cell.className = 'lab-cell';
        cell.dataset.p = place;
        cell.dataset.t = String(t);
        cell.dataset.look = look;
        cell.innerHTML = `<b>${place} ${label} ${look}</b>`;
        sheet.append(cell);
        seen.observe(cell);
      }

  const on = (sel: string, fn: (el: HTMLElement) => void, rebuild = true) => {
    for (const el of host.querySelectorAll<HTMLElement>(sel))
      el.addEventListener(el instanceof HTMLInputElement ? 'change' : 'click', () => {
        fn(el);
        if (rebuild) build();
      });
  };
  on('[data-place]', (el) => {
    state.place = el.dataset.place as Place;
    state.props = {};
  });
  on('[data-t]', (el) => {
    state.t = Number(el.dataset.t);
  });
  on('[data-look]', (el) => {
    state.look = el.dataset.look as Look;
  });
  on('[data-people]', (el) => {
    state.people = el.dataset.people ?? 'auto';
  });
  on('[data-range]', (el) => {
    const key = el.dataset.range as 't' | 'tired' | 'tense';
    state[key] = Number((el as HTMLInputElement).value);
  });
  on('[data-prop]', (el) => {
    const key = el.dataset.prop ?? '';
    state.props[key] = !current[key];
  });
  on('[data-num]', (el) => {
    state.props[el.dataset.num ?? ''] = Number((el as HTMLInputElement).value);
  });
  on('[data-still]', () => {
    state.still = !state.still;
  });
  on('[data-theme-btn]', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
  });
  on('[data-sound]', () => {
    state.sound = !state.sound;
  });
  on(
    '[data-act]',
    (el) => {
      for (const h of main) h.act(el.dataset.act as ActKind);
      inPhone(`gap=1&act=${el.dataset.act}`);
    },
    false,
  );
  on('[data-reset]', () => {});
  on(
    '[data-voice-btn]',
    (el) => {
      for (const h of main) h.voice(el.dataset.voiceBtn as 'pencil' | 'you');
      inPhone(`voice=${el.dataset.voiceBtn}`);
    },
    false,
  );
  on('[data-tick]', () => main[0]?.tick(), false);
}

build();
addEventListener('hashchange', () => {
  Object.assign(state, readHash(), { sound: state.sound });
  build();
});
