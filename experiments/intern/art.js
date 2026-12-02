// Illustrations for Intern to CEO. Pure SVG: no timers, external assets, or player data.
const palettes = {
  print: {
    paper: "#eee2c6",
    ink: "#293f3b",
    jade: "#769688",
    orange: "#bd633e",
    pale: "#f8efdc",
    gold: "#e9bb6a",
    shade: "#d5c5a5",
  },
  blueprint: {
    paper: "#294d54",
    ink: "#edf0d9",
    jade: "#83a7a0",
    orange: "#e2a475",
    pale: "#375d62",
    gold: "#f4d795",
    shade: "#416d70",
  },
};
const clamp = (n, lo, hi, fallback) =>
  Number.isFinite(Number(n)) ? Math.max(lo, Math.min(hi, Number(n))) : fallback;
const person = (x, y, s = 1, coat = "jade") =>
  `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-48" r="12" fill="var(--pale)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M-11-53q4-12 17-7l5 8q-11-4-22 2z" fill="var(--ink)"/>
    <path d="M-19-5l3-25q4-10 16-10t16 10l3 25z" fill="var(--${coat})" stroke="var(--ink)" stroke-width="3"/>
    <path d="M-12-5v10m24-10v10M-15-26l-12 14" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
    <path class="worker-arm" d="M15-26l12 14" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
    </g>`;
const lamp = (x, y, s = 1, on = false) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ink)" stroke-linejoin="round"><ellipse cx="0" cy="2" rx="49" ry="12" fill="var(--ink)"/>
    <path d="M-43-3q4-16 43-17t43 17q-42 13-86 0z" fill="var(--jade)" stroke-width="3"/>
    <circle cx="0" cy="-13" r="4" fill="var(--orange)"/>
    <path d="M5-21l23-62-5-2-28 62z" fill="var(--ink)"/>
    <circle cx="26" cy="-84" r="7" fill="var(--orange)" stroke-width="3"/>
    <path d="M22-88l-31-38 5-5 36 38z" fill="var(--ink)"/>
    <path d="M-40-137q24-20 52-5l15 27-73 11z" fill="var(--orange)" stroke-width="4"/>
    <path d="M-46-104l73-11q-29 19-73 11z" fill="var(--pale)" stroke-width="3"/>
    <path d="M-28-104q3 11 13 10t11-14" fill="${on ? "var(--gold)" : "var(--shade)"}" stroke-width="2"/>${on ? `<path class="lamp-glow" d="M-24-91l-22 39 54-9-20-31z" fill="var(--gold)" opacity=".36" stroke="none"/>
    <path d="M-45-88l-9 7m39-5 1 10m22-21 10 3" stroke="var(--orange)" stroke-width="3" stroke-linecap="round"/>` : ""}<path d="M-31-132l29-6M-31-127l20-4" fill="none" stroke="var(--pale)" opacity=".55" stroke-width="2"/>
    </g>`;
const house = (x, y, s = 1, on = true) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34 0v-38l34-25 34 25V0z" fill="var(--ink)"/>
    <path d="M-39-37L0-66l39 29" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-20-32h13v13h-13zm27 0h13v13H7z" fill="${on ? "var(--gold)" : "var(--jade)"}"/>
    <path d="M-5 0v-18H5V0" fill="var(--paper)"/>
    </g>`;
const marks = `<path d="M20 24h42M20 30h26M395 24h45M410 30h30M20 237h26M414 237h26" fill="none" stroke="var(--ink)" stroke-width="1.5" opacity=".35"/>`;
function wall() {
  return `<path d="M0 189h460v71H0z" fill="var(--shade)"/>
    <path d="M0 189h460M0 195h460" stroke="var(--ink)" stroke-width="2"/>
    <path d="M22 38h76v87H22z" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M28 44h64v75H28zM60 44v75M28 80h64" fill="none" stroke="var(--pale)" stroke-width="3"/>
    <path d="M31 111l16-16 11 9 15-24 15 31" fill="var(--ink)" opacity=".45"/>
    <path d="M360 39h63v77h-63z" fill="var(--pale)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M370 55h43M370 64h34M370 73h40M370 82h24" stroke="var(--jade)" stroke-width="3"/>`;
}
function tools() {
  return `<g stroke="var(--ink)" stroke-linecap="round" stroke-linejoin="round"><path d="M55 205l38 23" stroke-width="7"/>
    <path d="M49 201l9 2 5 7-4 6-11-4-4-7z" fill="var(--orange)" stroke-width="3"/>
    <path d="M350 218l32-16" stroke-width="6"/>
    <path d="M379 200l12-5 7 5-9 5 6 7-6 3-9-8z" fill="var(--jade)" stroke-width="3"/>
    <circle cx="322" cy="222" r="5" fill="var(--orange)" stroke-width="2"/>
    <circle cx="336" cy="226" r="3" fill="var(--ink)"/>
    </g>`;
}
function contact(method, dial, target, phase) {
  const d = clamp(dial, 0, 10, 5),
    t = clamp(target, 0, 10, 5),
    bend = 18 - d * 2.2;
  const shape =
    method === "coil"
      ? `<path d="M-42 21h12q-9-${4 + d * 0.5} 0-${8 + d}t0-${8 + d}q-9-${4 + d * 0.5} 0-${8 + d}h8" fill="none" stroke="var(--orange)" stroke-width="7" stroke-linecap="round"/>`
      : `<path d="M-46 22h20q8-2 11-13l${18 + bend} -43" fill="none" stroke="var(--orange)" stroke-width="7" stroke-linecap="round"/>`;
  return `<g transform="translate(312 125)"><circle r="57" fill="var(--pale)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M-43 28h86v12h-86z" fill="var(--jade)" stroke="var(--ink)" stroke-width="3"/>
    <rect x="4" y="-25" width="31" height="49" rx="5" fill="var(--shade)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M19-25v-7" stroke="var(--ink)" stroke-width="5"/>${shape}${phase === "fitted" || phase === "lit" ? `<circle cx="-26" cy="21" r="5" fill="var(--ink)"/>
    <path d="M-28 21h4m-2-2v4" stroke="var(--pale)" stroke-width="1"/>` : ""}<path d="M-42-43h31M-42-37h19M-42-31h13" stroke="var(--jade)" stroke-width="2"/>
    <path d="M${-42 + t * 5.5} 44v-7" stroke="var(--orange)" stroke-width="3"/>
    <path d="M${-42 + d * 5.5} 50v-8" stroke="var(--ink)" stroke-width="3"/>
    </g>`;
}
function bench(phase, method, dial, target, solo) {
  const opened = phase !== "closed",
    on = phase === "lit";
  return `${wall()}<path d="M75 190q8-8 45-8h236q25 0 31 8v12H75z" fill="var(--orange)" stroke="var(--ink)" stroke-width="3"/>${lamp(184, 183, 1.05, on)}${opened ? contact(method, dial, target, phase) : `<path d="M265 176q33-11 70 1" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 5"/>
    <circle cx="311" cy="166" r="7" fill="var(--orange)" stroke="var(--ink)" stroke-width="2"/>`}${tools()}<path d="M135 207h90m-74 5h61m-38 5h44" stroke="var(--ink)" stroke-width="1.5" opacity=".28"/>
    <ellipse cx="184" cy="190" rx="48" ry="5" fill="var(--ink)" opacity=".12"/>
    ${solo ? person(416, 184, 0.72, "orange") : ""}`;
}
const clouds = `<path d="M32 61q5-14 20-9 10-17 27-5 15-2 18 11M350 51q6-12 19-8 9-14 24-4 13-2 17 10" fill="none" stroke="var(--jade)" stroke-width="4" stroke-linecap="round"/>`;
function workshop() {
  return `${wall()}<path d="M26 195h408v12H26z" fill="var(--orange)" stroke="var(--ink)" stroke-width="3"/>${person(105, 189, 1.1)}${person(345, 189, 1.1, "orange")}${lamp(221, 189, 0.92, true)}<path d="M50 223h360" stroke="var(--ink)" stroke-width="3"/>${tools()}`;
}
function business() {
  return `${clouds}<path d="M0 209h460v51H0z" fill="var(--jade)"/>
    <path d="M69 207V89l62-36 62 36v118z" fill="var(--pale)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M62 91l69-42 69 42" fill="none" stroke="var(--ink)" stroke-width="5"/>
    <path d="M88 105h86v56H88z" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M91 105h80l-7 18h-66z" fill="var(--orange)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M128 105v56" stroke="var(--ink)" stroke-width="3"/>${lamp(131, 155, 0.34, true)}<path d="M114 207v-35h34v35" fill="var(--ink)"/>${person(245, 206, 0.85)}${person(310, 206, 0.8, "orange")}${house(384, 207, 0.72, true)}`;
}
function company() {
  return `${clouds}<path d="M0 210h460v50H0z" fill="var(--shade)"/>
    <path d="M27 208h406" stroke="var(--ink)" stroke-width="3" stroke-dasharray="8 7"/>${house(75, 209, 0.95, true)}${house(230, 209, 1.25, true)}${house(385, 209, 0.95, true)}${person(145, 208, 0.6, "orange")}${person(315, 208, 0.6)}<path d="M75 120q75-46 155-34t155 34" fill="none" stroke="var(--orange)" stroke-width="3" stroke-dasharray="5 6"/>
    <circle cx="75" cy="120" r="5" fill="var(--orange)"/>
    <circle cx="230" cy="86" r="5" fill="var(--orange)"/>
    <circle cx="385" cy="120" r="5" fill="var(--orange)"/>`;
}
function conglomerate() {
  return `<path d="M0 207h460v53H0z" fill="var(--shade)"/>
    <path d="M30 208h400" stroke="var(--ink)" stroke-width="4"/>
    <path d="M38 193V107h110v86M167 193V70h107v123M293 193V91h127v102" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M54 123h76v50H54zm132-35h69v68h-69zm126 19h89v57h-89z" fill="var(--pale)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M92 123v50m128-68v38m-17-19h34m120-17v57" stroke="var(--ink)" stroke-width="3"/>
    <path d="M85 77q138-62 280 0" fill="none" stroke="var(--orange)" stroke-width="3" stroke-dasharray="6 6"/>
    <circle cx="85" cy="77" r="6" fill="var(--orange)"/>
    <circle cx="220" cy="35" r="6" fill="var(--orange)"/>
    <circle cx="365" cy="77" r="6" fill="var(--orange)"/>
    <path d="M192 193v-24h55v24" fill="var(--ink)"/>${person(145, 207, 0.63, "orange")}${person(282, 207, 0.63)}`;
}
function world() {
  return `<circle cx="230" cy="128" r="96" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M169 58l32-13 15 11-3 16 20 8-5 18-20 5-5 19-16 2-5-20-22-9-11-17zm97 20 21-3 18 14-4 18-17 5 7 22-12 27-18-9-5-22-21-14 9-21zM193 163l28 5 7 19-13 26-21-7-10-23z" fill="var(--pale)" opacity=".85"/>
    <path d="M139 125q91-55 182 0M143 161q85-46 174 0M230 33q-50 96 0 190M230 33q50 96 0 190" fill="none" stroke="var(--ink)" stroke-width="1.5" opacity=".3"/>
    <path d="M168 101q54-37 121 14M175 159q49 28 102-19" fill="none" stroke="var(--orange)" stroke-width="3" stroke-dasharray="5 5"/>
    <circle cx="168" cy="101" r="6" fill="var(--orange)"/>
    <circle cx="289" cy="115" r="6" fill="var(--orange)"/>
    <circle cx="175" cy="159" r="6" fill="var(--gold)"/>
    <circle cx="277" cy="140" r="6" fill="var(--gold)"/>`;
}
function planets(lit, finish = false, flight = false) {
  const count = Math.round(clamp(lit, 0, 3, finish ? 3 : 0));
  const routes = [
    "M18 205 Q35 118 83 162",
    "M83 162 Q155 75 230 143",
    "M230 143 Q307 64 381 130",
  ];
  const route = routes[Math.min(count, 2)];
  return `
    <path d="M0 0h460v260H0z" fill="var(--space)"/>
    <g fill="#f8efdc" opacity=".8">
      <circle cx="44" cy="42" r="2"/>
    <circle cx="104" cy="68" r="2"/>
      <circle cx="179" cy="30" r="2"/>
    <circle cx="266" cy="57" r="2"/>
      <circle cx="350" cy="34" r="2"/>
    <circle cx="424" cy="91" r="2"/>
      <circle cx="28" cy="179" r="2"/>
    <circle cx="430" cy="195" r="2"/>
    </g>
    <circle cx="18" cy="205" r="12" fill="#769688" stroke="#f8efdc" stroke-width="2"/>
    ${flight && count < 3 ? `<path d="${route}" fill="none" stroke="#e2a475" stroke-width="3" stroke-dasharray="5 7"/>` : ""}
    <circle cx="83" cy="162" r="45" fill="#769688" stroke="#f8efdc" stroke-width="3"/>
    <path d="M44 174q40-28 78 0" fill="none" stroke="#f8efdc" stroke-width="3"/>
    <circle cx="230" cy="143" r="57" fill="#bd633e" stroke="#f8efdc" stroke-width="3"/>
    <path d="M181 151q50-26 98 4M190 169q38-16 77 1" fill="none" stroke="#f8efdc" opacity=".6" stroke-width="3"/>
    <circle cx="381" cy="130" r="39" fill="#b2aa8e" stroke="#f8efdc" stroke-width="3"/>
    <path d="M334 142q48 15 96-15" fill="none" stroke="#f4d795" stroke-width="3"/>
    <g style="--ink:#203c3b;--jade:#738d80;--gold:#ffe09b;--paper:#203c3b">
      ${house(83, 157, 0.32, count >= 1)}
      ${house(230, 138, 0.4, count >= 2)}
      ${house(381, 125, 0.29, count >= 3)}
    </g>
    ${flight && count < 3 ? `<circle class="route-packet" r="5" fill="#ffe09b" style="offset-path:path('${route}')"/>` : ""}
    ${finish ? `<g transform="translate(0 -3)">${lamp(230, 237, 0.25, true)}</g>` : ""}`;
}

export function renderArt({
  scene = "bench",
  phase = "closed",
  method = "leaf",
  dial = 5,
  target = 5,
  solo = false,
  lit = 0,
  look = "print",
  flight = false,
} = {}) {
  const p = palettes[look] || palettes.print;
  const sky = scene === "planets" || scene === "finish" ? "#203c3b" : p.paper;
  const styles = Object.entries(p)
    .map(([key, value]) => `--${key}:${value}`)
    .join(";");
  const illustrations = {
    title: () =>
      `${wall()}<circle cx="230" cy="111" r="91" fill="var(--pale)" opacity=".6"/>${lamp(230, 202, 1.25, true)}${tools()}`,
    bench: () => bench(phase, method, dial, target, solo),
    workshop,
    business,
    company,
    conglomerate,
    world,
    planets: () => planets(lit, false, flight),
    finish: () => planets(3, true),
  };
  const body = (illustrations[scene] || illustrations.bench)();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 260" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" style="display:block;width:100%;height:100%;background:${sky};--space:${sky};${styles}">
  <style>
    .lamp-glow { transform-box: fill-box; transform-origin: top center; animation: glow-settle 2.4s ease-out both; }
    .worker-arm { transform-box: fill-box; transform-origin: top left; animation: work 2.8s ease-in-out infinite; }
    .route-packet { animation: travel 5s linear infinite; }
    @keyframes glow-settle { from { opacity: 0; transform: scaleY(.65); } to { opacity: .36; transform: scaleY(1); } }
    @keyframes work { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-12deg); } }
    @keyframes travel { from { offset-distance: 0%; } to { offset-distance: 100%; } }
    @media (prefers-reduced-motion: reduce) { .lamp-glow, .worker-arm, .route-packet { animation: none; } .route-packet { offset-distance: 50%; } }
  </style><path fill="var(--paper)" d="M0 0h460v260H0z"/>${body}${marks}</svg>`;
}
