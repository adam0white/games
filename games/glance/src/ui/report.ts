/** The morning page: what the water did, what the desk was told, and what the night leaves behind. */
import { clock, type Dawn, nightTitle } from '../sim/dam.ts';
import { NAMES } from '../sim/keepers.ts';
import { spoken } from '../sim/reading.ts';
import { catchWords } from './watch-copy.ts';

const esc = (x: string) =>
  x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
type Miss = Dawn['misses'][number];

const CAUSE: Record<string, string> = {
  fresh: 'awake, and still wrong',
  sleepy: 'more tired than he felt',
  trough: 'reading in the small hours, when eyes are at their worst',
  spent: 'worn out from turning the wheel',
  weather: 'with rain in his face and a dim flashlight',
  afraid: 'frightened, and reading high to be safe',
  skipped: 'copying the last figure from the book, without walking down',
  unattributed: 'looking at the steps in the dark',
};

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n: number) => WORDS[n] ?? String(n);
const name = (who: Miss['who']) => (who === 'nerys' ? 'Nerys' : NAMES[who]);

function houseRow(n: number, fate: Dawn['mill']): string {
  return Array.from(
    { length: n },
    (_, i) =>
      `<svg class="house ${fate}" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 18 V9 L10 3 L17 9 V18 Z" fill="${fate === 'flooded' ? 'var(--sky)' : 'none'}" fill-opacity="${fate === 'flooded' ? 0.45 : 0}" stroke="currentColor" stroke-width="1.4"/>${fate === 'saved' ? `<line x1="4" y1="15" x2="16" y2="${15 + (i % 2)}" stroke="var(--sky)" stroke-width="1.4"/>` : ''}</svg>`,
  ).join('');
}

export function fateWords(d: Dawn): string {
  if (d.daytimeLoss)
    return `The day keeper saw the water go over the top of the dam at ${clock(d.daytimeLoss.at)}. The chart below shows the night before it.`;
  if (d.overtopped) {
    const at = d.series.at(-1)?.m;
    return `The water went over the top of the dam${at === undefined ? '' : ` at ${clock(at)}`}. The record stops there.`;
  }
  const parts: string[] = [];
  const warned = d.warnedAt === null ? '' : clock(d.warnedAt);
  parts.push(
    d.mill === 'dry'
      ? 'Mill Lane stayed dry.'
      : d.mill === 'saved'
        ? 'Water came into Mill Lane. People had been warned, and their things were upstairs.'
        : d.warnedAt === null
          ? 'Water came into Mill Lane. Nobody had been warned.'
          : d.heed === 'at once'
            ? `Water came into Mill Lane. I sent the warden at ${warned}, and that was too late to move anything.`
            : d.heed === 'slowly'
              ? `Water came into Mill Lane. The warden knocked at ${warned}. They had been got up for nothing once this week, and they were slow.`
              : `Water came into Mill Lane. The warden knocked at ${warned}, and nobody got out of bed. They had been got up for nothing twice this week.`,
  );
  if (d.square !== 'dry') parts.push('It reached the square as well.');
  if (d.falseAlarm)
    parts.push(
      `I got Mill Lane out of bed at ${warned}, and the river never came near the top step. It was a false alarm. Nerys was got up too.`,
    );
  if (d.closeCall)
    parts.push(
      `I sent the warden at ${warned}. The river stopped one step below the lane. Nobody holds that warning against me.`,
    );
  if (d.spilled && !d.overtopped) parts.push('The water rose over the spillway lip.');
  return parts.join(' ');
}

function missLine(m: Miss): string {
  const say = (v: number) =>
    m.gauge === 'level'
      ? spoken(v)
      : m.gauge === 'weir'
        ? v.toFixed(2)
        : v >= 6
          ? 'water in the square'
          : v === 5
            ? 'water in the lane'
            : `step ${v}`;
  return `<li><span class="t">${clock(m.at)}</span> ${m.gauge === 'weir' ? 'at the weir, ' : ''}said <b>${say(m.said)}</b>. It was ${say(m.truth)}.${m.caught ? ' <span class="caught">You caught it.</span>' : ''}</li>`;
}

/** Every wrong figure, gathered under who said it and why, so a reason is given once and none is left out. */
export function missGroups(misses: readonly Miss[]): { heading: string; misses: Miss[] }[] {
  const groups = new Map<string, Miss[]>();
  for (const m of misses) {
    // Callum is frightened, and tiredness makes him read high.
    const cause =
      m.who === 'callum' && m.said > m.truth && ['sleepy', 'trough', 'afraid'].includes(m.cause)
        ? 'afraid'
        : // The body's worst hours can begin before midnight for a tired man. The page speaks of the small hours only then.
          m.cause === 'trough' && (m.at % 1440 < 60 || m.at % 1440 > 420)
          ? 'sleepy'
          : m.cause;
    const key = `${name(m.who)}, ${CAUSE[cause] ?? 'reading the gauge'}`;
    const group = groups.get(key);
    if (group) group.push(m);
    else groups.set(key, [m]);
  }
  return [...groups].map(([heading, misses]) => ({ heading, misses }));
}

export function reportBody(d: Dawn, sample = false): string {
  const caught = d.misses.filter((m) => m.caught).length;
  const groundless = d.doubts.filter((r) => !r.wrong).length;
  const left = d.series.at(-1)?.level;
  const said = d.misses.length
    ? `<h3>What I was told, and what it was</h3>${missGroups(d.misses)
        .map(
          (g) =>
            `<p class="cause">${esc(g.heading)}:</p><ul class="misses">${g.misses.map(missLine).join('')}</ul>`,
        )
        .join(
          '',
        )}<p class="soft">${caught ? `You caught ${count(caught)} of ${count(d.misses.length)}.` : `You caught none of the ${count(d.misses.length)}.`} ${catchWords()}</p>`
    : sample
      ? ''
      : '<p>Every figure I was given tonight was close to the truth.</p>';
  return `    <h2>${sample ? 'A sample morning' : `${nightTitle(d.night)}, first light`}</h2>
    <p>${esc(fateWords(d))}</p>
    <canvas id="chart" class="chart" aria-label="${sample ? 'In this sample night, opening the gate lowered the water behind the dam. The river rose later. The water stayed below the top of the dam and the town stayed dry.' : 'The true water level, the reported readings, the gate and the river'}"></canvas>
    <p class="soft legend"><span class="key red"></span> The true level. <span class="key dot"></span> What was reported. Below them: how far the gate was open, and the river at the inn.</p>
    <div class="houses"><span class="soft">Mill Lane</span>${houseRow(4, d.overtopped ? 'flooded' : d.mill)}<span class="soft">square</span>${houseRow(6, d.overtopped ? 'flooded' : d.square)}</div>
    ${said}
    ${groundless ? `<p class="soft">You doubted ${count(groundless)} ${groundless === 1 ? 'figure that was' : 'figures that were'} right.</p>` : ''}
    ${d.dozes.map((z) => `<p class="soft">${NAMES[z.who]} fell asleep on watch, from ${clock(z.from)} to ${clock(z.to)}.</p>`).join('')}
    ${d.strain.map((id) => `<p class="soft">${NAMES[id]} hurt his shoulder turning the wheel tonight. He did not tell me.</p>`).join('')}
    ${d.lines.map((l) => `<div class="keeperline"><b>${NAMES[l.id]}</b><p class="hand">${esc(l.aboutYou)}</p></div>`).join('')}
    ${!sample && d.night < 5 && left !== undefined && !d.overtopped && !d.daytimeLoss ? `<p class="left-behind">The water stands at <b>${left.toFixed(1)}</b>. By day the keeper lets out only what comes in, so tonight starts from there.</p>` : ''}
`;
}
