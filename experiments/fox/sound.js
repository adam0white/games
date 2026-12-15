// The kit owns phone unlock, the AudioContext and interruption recovery.
// Its fire-and-forget tones would resume mid-note after a pause. Keep the
// actual sources here so a teardown also cancels every pending strike.
import { sound } from '../kit/audio.js';
import { mulberry32 } from '../kit/seed.js';
import { HZ } from './jobs/moon/lesson.js';

const pitches = [392, 493.88, 587.33, 783.99];
const roomHz = [87.3, 131.1, 132.4];
const limit = 0.9;
const tau = 2 * Math.PI;
export function makeSound(enabled, tick = () => {}, bytes) {
  const audio = sound({ on: enabled, setup(ctx) {
    // The kit defaults to playback. Let other audio keep the foreground.
    const session = globalThis.navigator?.audioSession;
    if (!session) return;
    try {
      session.type = 'ambient';
      session.addEventListener?.('statechange', () => {
        if (bus) bus.gain.setTargetAtTime?.(session.state === 'active' ? 1 : .2, ctx.currentTime, .025);
      });
    } catch { /* The OS controls audio focus where no session is exposed. */ }
  } });
  const cache = new Map(), playing = new Set();
  let ac, bus, scheduled, recording;
  async function loadApplause() {
    try {
      const clip=(bytes ?? (await import('./applause.js')).applauseBytes)();
      return clip ? await ac.decodeAudioData(clip) : null;
    } catch { return null; }
  }

  function remove(voice) {
    playing.delete(voice);
    voice.source.disconnect();
    voice.gain.disconnect();
  }
  function kill(voice) {
    voice.source.stop();
    remove(voice);
  }
  function add(source, peak, duration, at, kind) {
    // Reserve even future voices. Use the full peak until the end of
    // each tail. The sum bounds the signal for every possible phase.
    let room = limit;
    const times = [at];
    for (const voice of playing)
      if (at < voice.at && voice.at < at + duration) times.push(voice.at);
    // Peak load can only rise at a start. Consecutive, disjoint knocks
    // should consume only one reservation during a long note.
    for (const t of times) {
      let free = limit;
      for (const v of playing) if (v.at <= t && t < v.end) free -= v.peak;
      room = Math.min(room, free);
    }
    if (room < 0.001) return;
    const gain = ac.createGain();
    gain.gain.value = Math.min(room, peak);
    source.connect(gain);
    gain.connect(bus);
    const voice = { source, gain, peak: gain.gain.value, at, end: at + duration, kind };
    playing.add(voice);
    source.onended = () => remove(voice);
    source.start(at);
    return voice;
  }
  function start() {
    if (!enabled() || document.hidden) return;
    audio.release();
    ac = audio.unlock();
    if (!ac || bus) return;
    bus = ac.createGain();
    bus.gain.setValueAtTime?.(0, ac.currentTime);
    bus.gain.linearRampToValueAtTime?.(1, ac.currentTime + .012);
    bus.connect(ac.destination);
    for (const frequency of roomHz) {
      const source = ac.createOscillator();
      source.frequency.value = frequency;
      add(source, 0.003, Infinity, ac.currentTime, 'room');
    }
  }
  // Never let the OS choose a fallback service. If English is unavailable
  // locally the player still gets the identical line on the cloth.
  let speaking;
  function hush() {
    if (!speaking) return;
    speaking = null;
    try { window.speechSynthesis.cancel(); } catch { /* Already gone. */ }
  }
  function tell(line) {
    if (!bus || !enabled() || document.hidden) return;
    hush();
    try {
      const synth = window.speechSynthesis;
      const voice = synth?.getVoices().find(v => v.localService === true && /^en([-_]|$)/i.test(v.lang));
      if (!voice || !window.SpeechSynthesisUtterance) return;
      const speech = new window.SpeechSynthesisUtterance(line.replace(/[“”]/g, ''));
      speech.voice = voice;
      speech.lang = voice.lang;
      speech.volume = .55;
      speech.onend = speech.onerror = () => { if (speaking === speech) speaking = null; };
      speaking = speech;
      synth.speak(speech);
    } catch { speaking = null; }
  }
  function stop() {
    hush();
    if (bus) {
      bus.disconnect();
      bus = null;
      for (const voice of playing) kill(voice);
    }
    scheduled = null;
    audio.hold();
  }
  function cancel() {
    hush();
    if (!bus) return;
    for (const voice of playing)
      if (voice.kind === 'wood' && voice.at > ac.currentTime) kill(voice);
    scheduled = null;
  }

  // Render short sounds once on the kit context. Normalise each buffer
  // independently, including resonant noise, before reserving its peak.
  function cue(kind, duration, peak, waves, at = ac?.currentTime) {
    if (!bus || !enabled() || document.hidden) return;
    if (!cache.has(kind)) {
      const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
      const data = buffer.getChannelData(0);
      const random = mulberry32(173);
      for (const [hz, length, level, slide = 0, type = 'sine', decay = 9] of waves) {
        const w = tau * hz / ac.sampleRate, a = Math.sin(w) / 1.6;
        let prev = 0, last = 0, x1 = 0, x2 = 0;
        for (let i = 0; i < data.length && i < length * ac.sampleRate; i++) {
          const t = i / ac.sampleRate, u = t / length;
          let sample;
          if (type === 'noise') {
            const x = random() * 2 - 1;
            sample = (a * (x - x2) + 2 * Math.cos(w) * prev - (1 - a) * last) / (1 + a);
            last = prev;
            prev = sample;
            x2 = x1;
            x1 = x;
          } else {
            sample = Math.sin(tau * t * (hz + slide * u / 2));
            if (type === 'triangle') sample = 2 * Math.asin(sample) / Math.PI;
          }
          data[i] += level * sample * Math.min(1, t * 1200) * Math.exp(-u * decay);
        }
      }
      let high = 1e-9;
      for (const x of data) high = Math.max(high, Math.abs(x));
      for (let i = 0; i < data.length; i++) data[i] /= high;
      cache.set(kind, buffer);
    }
    const source = ac.createBufferSource();
    source.buffer = cache.get(kind);
    add(source, peak, source.buffer.duration, at, kind);
  }
  function rhythm(set, t) {
    if (!bus || !enabled() || !set.step || t < set.first - HZ / 2 || t > set.third || scheduled === set) return;
    cancel();
    scheduled = set;
    const now = ac.currentTime;
    for (const k of set.knocks) if (k >= t)
      cue('wood', .26, .22, [[208, .26, .29, -46.8], [330.72, .26, .14, -74.412],
        [104, .26, .09, -23.4], [1206.4, .26, .18, -271.44, 'sine', 47],
        [2371.2, .26, .12, -533.52, 'sine', 78]], now + (k - t) / HZ);
  }
  function paper() {
    cue('paper', .26, .041, [[3700, .12, .044, 0, 'noise'], [1770, .26, .036, 0, 'noise']]);
  }
  function knock(answer = false) {
    tick();
    const r = answer ? 272 : 208;
    cue(answer ? 'high' : 'low', .27, .14, [[1230, .032, .17, 0, 'noise'],
      [r, .19, .2, -37], [r * 1.59, .13, .091, -64], [r * 3.08, .053, .041, -95, 'triangle'],
      [r * .5, .27, .047, -14]]);
  }
  return {
    start, stop, cancel, rhythm, paper, knock, tell,
    unfold(weight,visitor) {
      if (!bus || !enabled()) return;
      paper();
      const notes = weight==='large' ? [0,1,2,3] : weight==='medium' ? [0,2] : [1];
      for(const [i,n] of notes.entries()) {
        const f=visitor ? 240+visitor*28 : pitches[n];
        cue('fold'+f,.64,.05,[[f,.64,1,3],[2*f,.36,.23],[3*f,.19,.1]],ac.currentTime+i*.103);
      }
    },
    gust: () => cue('gust', .45, .025, [[610, .45, 1, 0, 'noise', 5]]),
    retell(n) {
      knock(true);
      if (!bus || !enabled()) return;
      // A neighbour's short answering vowel, rising by a third.
      const hz = [247,294,330][n%3];
      cue('voice'+n%3, .46, .085, [[hz,.46,.73,28,'sine',4],
        [2*hz,.38,.51,56],[3*hz,.38,.28,84],[5*hz,.36,.12,140]], ac.currentTime+.14);
    },
    async applaud(bow = false) {
      if (!bus || !enabled() || document.hidden) return;
      const output = bus;
      const buffer = await (recording ??= loadApplause());
      // A pending download must never play through a later session.
      if (!bus || output !== bus || !enabled() || document.hidden) return;
      if (buffer) {
        const at = ac.currentTime, source = ac.createBufferSource();
        source.buffer = buffer;
        const length = bow ? buffer.duration : Math.min(2.5, buffer.duration);
        const voice = add(source, bow ? .32 : .19, length, at, 'crowd');
        if (voice && !bow) {
          const volume = voice.gain.gain;
          volume.setValueAtTime(volume.value, at + length * .72);
          volume.linearRampToValueAtTime(0, at + length);
          source.stop(at + length);
        }
        return;
      }
      for (let i=0;i<26;i++) {
        const hz=650+175*(i%4);
        cue('clap'+i%4,.12,.042,[[hz,.12,1,0,'noise',4],[2*hz,.067,.58,11,'noise']],
          ac.currentTime+.16+.064*i+.04*Math.sin(i*7.2));
      }
    },
    catch() {
      if(!bus || !enabled() || document.hidden)return;
      for(const [i,hz] of [392,587.33,784].entries())
        cue('catch'+i,.34,.063,[[hz,.34,1,2],[hz*2,.16,.21,7]],ac.currentTime+i*.063);
    },
    echo() {
      knock(true);
      cue('ring', 1.9, .038, [[816, 1.9, 1, 6, 'sine', 6]]);
    },
    light(n,last) {
      // Short, quiet notes leave room for the final, longer answer.
      const f=last?1046.5:pitches[(n-1)%pitches.length];
      const length=last?.55:.15;
      cue('light'+f,length,.035,[[f,length,1,3],[f*2,.08,.21]]);
    },
    note(i) {
      const hz = pitches[i];
      if (hz) cue('note' + i, .94, .051, [[hz, .94, .042], [hz * 2, .42, .009]]);
    },
    prop(item) {
      if (item === 'wicks') cue('wick', .24, .055, [[1280, .24, 1, 0, 'noise']]);
      else if (item === 'cloth') paper();
      else cue('seats', .29, .064, [[178, .29, .047, -44, 'triangle'], [353, .25, .017, -78]]);
    },
  };
}
