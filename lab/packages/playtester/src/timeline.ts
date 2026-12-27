/** Local, standalone view of a simulated session. Never serialize the player or visible event text. */
import type { ShownEvent } from './adapter.ts';
import { readSession } from './reading.ts';
import { acted } from './replies.ts';
import type { SessionTrace } from './session.ts';

interface Row {
  t: number;
  input: string | null;
  shown: number;
  /** null means this screen had replies but retained no attention evidence. */
  noticed: number | null;
}

function isReply({ a }: ShownEvent) {
  if (!a) return false;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === 'object' && 'batch' in a) return a.batch.length > 0;
  return true;
}

/** Count response events. A single receipt for several inputs is one visible event. */
export function traceTimeline(trace: SessionTrace) {
  const rows: Row[] = [];
  let inputs = 0,
    shown = 0,
    noticed = 0,
    unknown = 0;
  const add = (t: number, input: string | null, events: ShownEvent[], indices?: number[]) => {
    const seen = indices ? new Set(indices) : null;
    let replies = 0,
      attended = 0;
    for (const [index, event] of events.entries()) {
      if (!isReply(event)) continue;
      replies++;
      if (seen?.has(index)) attended++;
    }
    if (input === null && !replies) return;
    if (input !== null) inputs++;
    shown += replies;
    noticed += attended;
    if (!seen) unknown += replies;
    rows.push({ t, input, shown: replies, noticed: replies && !seen ? null : attended });
  };
  for (const beat of trace.beats)
    add(beat.t, acted(beat) ? beat.kind : null, beat.shown, beat.noticedIndices);
  if (trace.closingShown) add(trace.ended.t, null, trace.closingShown, trace.closingNoticedIndices);
  const { seconds, startSecond } = readSession(trace).longestLull;
  return {
    rows,
    inputs,
    shown,
    noticed,
    unknown,
    duration: trace.ended.t,
    ending: trace.ended.reason,
    quitAt: trace.ended.reason === 'quit' ? trace.ended.t : null,
    lull: seconds ? { start: startSecond, end: startSecond + seconds, seconds } : null,
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function clock(t: number) {
  const cs = Math.round(100 * t);
  const fraction = cs % 100;
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}
const endings = {
  quit: 'Voluntary quit',
  agenda: 'Prior commitment',
  'time-limit': 'Session limit',
  'game-over': 'Game ended',
};

const style = `
:root{--paper:#f8f7f1;--ink:#182f33;--sub:#405e62;--line:#c4d0cd;--input:#27528d;--seen:#116a4a;--quiet:#edca78;--stop:#a53d23;color-scheme:light}
*{box-sizing:border-box}body{margin:auto;padding:clamp(16px,4vw,52px);max-width:1150px;background:var(--paper);color:var(--ink);font:16px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header{border-top:5px solid var(--ink);display:flex;justify-content:space-between;flex-wrap:wrap;align-items:baseline;gap:0 1em}
h1{font:550 clamp(2.15rem,5vw,3.6rem)/1.1 Georgia,serif;margin:.5em 0 .28em}
p{margin:.4em 0 1.2em;color:var(--sub)}
b{font-weight:650}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,132px),1fr));gap:1rem}
dt{font-size:.85rem;color:var(--sub)}dd{margin:0;font-size:1.65rem}
figure{margin:1.4em 0 2em;padding-top:12px;border-block:1px solid var(--line)}
.plot{padding-inline:88px 42px}svg{display:block;width:100%;height:232px;overflow:visible;color:var(--sub)}text{font-size:15px;fill:currentColor}
figcaption{margin:.5rem 0 1.2rem}
table{border-collapse:collapse;width:100%;font-size:.91rem}
th,td{text-align:right;border-bottom:1px solid var(--line);padding:.45em .2em}
th:nth-child(2),td:nth-child(2){text-align:left;padding-left:.85em;overflow-wrap:anywhere}
summary{font-weight:650;cursor:pointer;padding:8px 0}

@media(max-width:630px){.plot{padding-inline:73px 30px}text{font-size:13px}.minor{display:none}circle{r:3.5px}dt{font-size:.8rem}table{font-size:.83rem}}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--paper:#122124;--ink:#fff6dc;--sub:#bed3d2;--line:#45636a;--input:#91bcfa;--seen:#75d9ab;--quiet:#755827;--stop:#ff9e77}}
`;

export function timelineHtml(trace: SessionTrace) {
  const data = traceTimeline(trace);
  const { duration, rows, lull } = data;
  // Position marks in elapsed time. Keep labels at reading size on a narrow screen.
  const x = (t: number) => `${(100 * t) / (duration || 1)}%`;
  const grid = [0, 1, 2, 3, 4]
    .map((n) => {
      const t = (duration * n) / 4;
      if (n && duration === 0) return '';
      return `<line x1="${x(t)}" x2="${x(t)}" y1="16" y2="192" stroke="var(--line)" stroke-dasharray="4 5"/><text class="${n % 2 ? 'minor' : 'major'}" x="${x(t)}" y="215" text-anchor="middle">${clock(t)}</text>`;
    })
    .join('');
  const tracks = ['Inputs', 'Shown', 'Noticed', 'Report']
    .map((title, i) => {
      const y = 38 + 42 * i;
      return `<line x1="0" x2="100%" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="-72" y="${y + 5}">${title}</text>`;
    })
    .join('');
  const marks = rows
    .map((r) => {
      const at = x(r.t);
      const note = [
        clock(r.t),
        r.input,
        `${r.shown} shown`,
        r.noticed === null ? 'Attention unavailable' : `${r.noticed} noticed`,
      ]
        .filter(Boolean)
        .join(' · ');
      return `<g><title>${escapeHtml(note)}</title>${r.input === null ? '' : `<line x1="${at}" x2="${at}" y1="27" y2="49" stroke-width="3" stroke="var(--input)"/>`}${r.shown ? `<circle cx="${at}" cy="80" r="5" fill="var(--paper)" stroke="var(--ink)" stroke-width="2"/>` : ''}${r.noticed === null ? `<text x="${at}" y="127" text-anchor="middle">?</text>` : r.noticed ? `<circle cx="${at}" cy="122" r="5" fill="var(--seen)"/>` : ''}</g>`;
    })
    .join('');
  const lullText = lull
    ? `Longest lull from ${clock(lull.start)} to ${clock(lull.end)}.`
    : 'No lull in this session.';
  const end = `${endings[data.ending]} at ${clock(duration)}.`;
  const report = `${lullText} ${end}`;
  const chart = `<svg role="img" aria-label="${report} Each mark represents one screen. The table gives exact counts.">
    ${grid}${tracks}${marks}
    ${lull ? `<rect x="${x(lull.start)}" y="153" width="${x(lull.end - lull.start)}" height="22" rx="4" fill="var(--quiet)"><title>${lullText}</title></rect>` : ''}
    <line x1="${x(duration)}" x2="${x(duration)}" y1="147" y2="181" stroke="${data.quitAt === null ? 'var(--ink)' : 'var(--stop)'}" stroke-width="4"><title>${end}</title></line></svg>`;
  const table = rows
    .map(
      (r) =>
        `<tr><td>${clock(r.t)}</td><td>${r.input === null ? '—' : escapeHtml(r.input)}</td><td>${r.shown}</td><td>${r.noticed ?? '?'}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Simulated session timeline</title><style>${style}</style>
  <header><h1>Session timeline</h1><b>Simulated player</b></header>
  <p>Elapsed play time in minutes and seconds. One mark per screen on each row. A reply can acknowledge several inputs.</p>
  <dl><div><dt>Inputs</dt><dd>${data.inputs}</dd></div><div><dt>Replies shown</dt><dd>${data.shown}</dd></div><div><dt>Replies noticed</dt><dd>${data.unknown ? '≥ ' : ''}${data.noticed}</dd></div><div><dt>Longest lull</dt><dd>${clock(lull?.seconds ?? 0)}</dd></div></dl>
  <figure><div class="plot">${chart}</div>
  <figcaption><b>${report}</b> A lull begins when engagement drops below 0.45.${data.unknown ? ` Attention evidence is missing for ${data.unknown} replies, marked ?.` : ''}</figcaption></figure>
  <details open><summary>Inputs and replies · ${rows.length} screens</summary><table><thead><tr><th>Time</th><th>Input kind</th><th>Shown</th><th>Noticed</th></tr></thead><tbody>${table}</tbody></table></details></html>\n`;
}
