// Illustrations for Intern to CEO. Pure SVG: no timers, external assets, or player data.
const palettes = {
  lamp: { print: {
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
  } },
  kitchen: {
    print: { paper: "#f5e6cc", ink: "#3d2a22", jade: "#7d9a55", orange: "#c4513a", pale: "#fcf4e4", gold: "#efb446", shade: "#e3c79c" },
    blueprint: { paper: "#3b2b30", ink: "#f7e8d0", jade: "#9cb27a", orange: "#e8896a", pale: "#4c3b3f", gold: "#f5c766", shade: "#5a464b" },
  },
  garden: {
    print: { paper: "#e6eed6", ink: "#2c3a22", jade: "#679847", orange: "#b5643a", pale: "#f5f8e9", gold: "#e9c752", shade: "#a8865c" },
    blueprint: { paper: "#1e3a2e", ink: "#e7f0d4", jade: "#7db566", orange: "#d99a6a", pale: "#2b4a3b", gold: "#f0d878", shade: "#5c4a38" },
  },
};
// Night sky behind the crossings, and the three planets before and after work reaches them.
const skies = { lamp: "#203c3b", kitchen: "#2d1f2b", garden: "#152a37" };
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
    method === "kind1"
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
// A settlement as each theme draws it: a lit house, a dome with a warm kitchen, or a young tree.
const dome = (x, y, s = 1, on = true) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-36 0a36 34 0 0 1 72 0z" fill="var(--ink)"/>
    <path d="M-12-14h24v14h-24z" fill="${on ? "var(--gold)" : "var(--jade)"}"/>
    ${on ? `<path d="M-6-42q-6-8 0-15t0-15M8-42q-6-8 0-15" fill="none" stroke="var(--gold)" stroke-width="5" stroke-linecap="round"/>` : ""}
    </g>`;
const tree = (x, y, s = 1, on = true) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0v-26h8V0z" fill="var(--ink)"/>
    ${on ? `<circle cx="0" cy="-42" r="24" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <circle cx="-13" cy="-28" r="13" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>
    <circle cx="14" cy="-30" r="12" fill="var(--jade)" stroke="var(--ink)" stroke-width="4"/>` : `<path d="M0-24l-12-14m12 6 10-12" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/>`}
    </g>`;
function planets(lit, finish = false, flight = false, theme = "lamp") {
  const count = Math.round(clamp(lit, 0, 3, finish ? 3 : 0));
  const routes = [
    "M18 205 Q35 118 83 162",
    "M83 162 Q155 75 230 143",
    "M230 143 Q307 64 381 130",
  ];
  const route = routes[Math.min(count, 2)];
  const green = theme === "garden";
  // In the garden theme a world turns green when its seeds arrive; elsewhere it keeps its colour and lights a home.
  const fill = (i, own) => (green ? (count > i ? "#6f9d4e" : ["#a09486", "#b98a6c", "#9a99a6"][i]) : own);
  const settle = theme === "kitchen" ? dome : theme === "garden" ? tree : house;
  const ending = {
    lamp: () => lamp(230, 237, 0.25, true),
    kitchen: () => pot(230, 236, 0.3, { steam: true, kind: 0 }),
    garden: () => sprout(230, 236, 0.5, 1),
  }[theme];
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
    <circle cx="83" cy="162" r="45" fill="${fill(0, "#769688")}" stroke="#f8efdc" stroke-width="3"/>
    <path d="M44 174q40-28 78 0" fill="none" stroke="#f8efdc" stroke-width="3"/>
    <circle cx="230" cy="143" r="57" fill="${fill(1, "#bd633e")}" stroke="#f8efdc" stroke-width="3"/>
    <path d="M181 151q50-26 98 4M190 169q38-16 77 1" fill="none" stroke="#f8efdc" opacity=".6" stroke-width="3"/>
    <circle cx="381" cy="130" r="39" fill="${fill(2, "#b2aa8e")}" stroke="#f8efdc" stroke-width="3"/>
    <path d="M334 142q48 15 96-15" fill="none" stroke="#f4d795" stroke-width="3"/>
    ${green ? [[83, 162, 45], [230, 143, 57], [381, 130, 39]].map(([x, y, r], i) => count > i
      ? `<path d="M${x - r * 0.6} ${y - r * 0.2}q${r * 0.3}-${r * 0.35} ${r * 0.6}-${r * 0.1}t${r * 0.5} ${r * 0.15}" fill="none" stroke="#a9cf7c" stroke-width="5" stroke-linecap="round"/>` : "").join("") : ""}
    <g style="--ink:#203c3b;--jade:#738d80;--gold:#ffe09b;--paper:#203c3b">
      ${settle(83, 157, 0.32, count >= 1)}
      ${settle(230, 138, 0.4, count >= 2)}
      ${settle(381, 125, 0.29, count >= 3)}
    </g>
    ${flight && count < 3 ? `<circle class="route-packet" r="5" fill="#ffe09b" style="offset-path:path('${route}')"/>` : ""}
    ${finish ? `<g transform="translate(0 -3)">${ending()}</g>` : ""}`;
}

// ---- Kitchen: a pot of soup on the family stove. The gauge is pinches of seasoning. ----
function tiles() {
  return `<path d="M0 0h460v189H0z" fill="var(--pale)"/>
    <path d="M0 40h460M0 80h460M0 120h460M0 160h460M40 0v189M100 0v189M160 0v189M300 0v189M360 0v189M420 0v189" stroke="var(--shade)" stroke-width="2"/>
    <path d="M22 52h96v8H22z" fill="var(--ink)"/>
    <path d="M30 22h18v30H30zM56 28h18v24H56zM82 18h20v34H82z" fill="var(--gold)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M30 30h18M56 36h18M82 27h20" stroke="var(--ink)" stroke-width="2"/>
    <path d="M354 30v44m-12-44v18q0 8 12 8t12-8V30" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
    <path d="M396 30v50m0-50q14 6 0 22" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="420" cy="38" r="9" fill="var(--jade)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M420 47v30" stroke="var(--ink)" stroke-width="3"/>`;
}
function stove() {
  return `<path d="M0 189h460v71H0z" fill="var(--shade)"/>
    <path d="M60 182h250v16H60z" fill="var(--ink)"/>
    <path d="M70 198h230v62H70z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M90 214h190v30H90z" fill="var(--pale)" stroke="var(--ink)" stroke-width="3"/>
    <circle cx="110" cy="206" r="4" fill="var(--orange)"/><circle cx="260" cy="206" r="4" fill="var(--orange)"/>`;
}
// kind 0 is lentil soup (golden), kind 1 bean stew (red with white beans).
function pot(x, y, s = 1, { lid = false, steam = false, kind = 0 } = {}) {
  const broth = kind === 1 ? "var(--orange)" : "var(--gold)";
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ink)" stroke-linejoin="round">
    ${steam ? `<path d="M-24-74q-10-14 0-26t0-26M0-80q-10-14 0-26t0-26M24-74q-10-14 0-26t0-26" fill="none" stroke="var(--shade)" stroke-width="6" stroke-linecap="round"/>` : ""}
    <path d="M-56-58h112l-8 58h-96z" fill="var(--jade)" stroke-width="4"/>
    <path d="M-56-58h-12m124 0h12" stroke-width="7" stroke-linecap="round"/>
    <path d="M-46-30h92" stroke="var(--pale)" stroke-width="3" opacity=".6"/>
    ${lid ? `<path d="M-60-60q60-30 120 0z" fill="var(--orange)" stroke-width="4"/><circle cx="0" cy="-74" r="6" fill="var(--ink)"/>`
      : `<ellipse cx="0" cy="-58" rx="54" ry="9" fill="${broth}" stroke-width="3"/>`}
    </g>`;
}
function bowl(x, y, s = 1, kind = 0) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ink)" stroke-width="3"><path d="M-30-18h60q-4 18-30 18t-30-18z" fill="var(--pale)"/>
    <ellipse cx="0" cy="-18" rx="30" ry="5" fill="${kind === 1 ? "var(--orange)" : "var(--gold)"}"/></g>`;
}
function seasoning(kind, dial, target, phase) {
  const d = Math.round(clamp(dial, 0, 10, 5)), t = clamp(target, 0, 10, 5);
  // The pinches already in the pot, at fixed places so the picture never jitters between frames.
  const spots = [[-20, -8], [14, -14], [-4, 10], [24, 6], [-28, 12], [6, -26], [-14, -22], [30, -10], [-34, -4], [18, 22]];
  const pinches = spots.slice(0, d).map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3.5" fill="var(--ink)"/>`).join("");
  const beans = kind === 1 ? `<ellipse cx="-12" cy="2" rx="7" ry="4" fill="var(--pale)"/><ellipse cx="16" cy="-4" rx="7" ry="4" fill="var(--pale)"/><ellipse cx="2" cy="20" rx="7" ry="4" fill="var(--pale)"/>` : "";
  return `<g transform="translate(312 120)"><circle r="57" fill="var(--pale)" stroke="var(--ink)" stroke-width="4"/>
    <circle r="44" fill="${kind === 1 ? "var(--orange)" : "var(--gold)"}" stroke="var(--ink)" stroke-width="4"/>${beans}${pinches}
    ${phase === "fitted" || phase === "lit" ? `<path d="M-10 32q10-12 22-8-6 10-22 8z" fill="var(--jade)" stroke="var(--ink)" stroke-width="2"/>` : ""}
    <path d="M34-50l18-20" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="30" cy="-44" rx="9" ry="6" fill="var(--shade)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M-42 64h84" stroke="var(--ink)" stroke-width="2"/>
    <path d="M${-42 + t * 8.4} 70v-10" stroke="var(--orange)" stroke-width="4"/>
    <path d="M${-42 + d * 8.4} 74v-10" stroke="var(--ink)" stroke-width="4"/>
    </g>`;
}
const cook = {
  title: () => `${tiles()}${stove()}<circle cx="190" cy="110" r="78" fill="var(--paper)" opacity=".7"/>${pot(190, 184, 1.15, { steam: true })}${bowl(330, 182, 1.2)}`,
  bench(phase, method, dial, target, solo) {
    const kind = method === "kind1" ? 1 : 0, opened = phase !== "closed", on = phase === "lit";
    return `${tiles()}${stove()}${pot(150, 184, 0.95, { lid: !opened, steam: on, kind })}${opened ? seasoning(kind, dial, target, phase) : `<path d="M215 120q50-30 90 10" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 5"/>
      <circle cx="311" cy="140" r="8" fill="var(--orange)" stroke="var(--ink)" stroke-width="2"/>`}${on ? bowl(245, 182, 0.8, kind) : ""}${solo ? person(416, 184, 0.72, "orange") : ""}`;
  },
  workshop: () => `${tiles()}<path d="M0 189h460v71H0z" fill="var(--shade)"/><path d="M26 189h408v14H26z" fill="var(--ink)"/>${person(90, 189, 1.1)}${person(370, 189, 1.1, "orange")}${pot(180, 189, 0.62, { steam: true })}${pot(275, 189, 0.62, { steam: true, kind: 1 })}${bowl(225, 222, 0.8)}`,
  business: () => `${clouds}<path d="M0 209h460v51H0z" fill="var(--shade)"/>
    <path d="M60 207V80h160v127z" fill="var(--pale)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M52 80h176l-8 26H60z" fill="var(--orange)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M80 80l-4 26m40-26v26m40-26v26m40-26 4 26" stroke="var(--pale)" stroke-width="8"/>
    <path d="M76 122h80v46H76z" fill="var(--gold)" stroke="var(--ink)" stroke-width="4"/>${bowl(116, 160, 0.8)}
    <path d="M172 207v-62h34v62" fill="var(--ink)"/>
    <path d="M262 190h70M297 190v18" stroke="var(--ink)" stroke-width="5"/>${bowl(284, 190, 0.5, 1)}${bowl(312, 190, 0.5)}${person(250, 208, 0.75)}${person(352, 208, 0.75, "orange")}${dome(415, 208, 0.6)}`,
  icon: dome,
};

// ---- Garden: one seed in the family garden. The gauge is planting depth. ----
function sky() {
  return `<circle cx="398" cy="52" r="24" fill="var(--gold)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M398 14v-8m0 100v-8m38-38h8m-100 0h8m30-30-5-5m5 76-5 5" stroke="var(--gold)" stroke-width="4" stroke-linecap="round"/>
    <path d="M30 70q6-14 21-9 10-16 27-4 14-2 17 11" fill="none" stroke="var(--jade)" stroke-width="4" stroke-linecap="round"/>`;
}
function bed(on, kind) {
  return `<path d="M0 176h460v84H0z" fill="var(--jade)"/>
    <path d="M60 172h250v34H60z" fill="var(--shade)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M60 206h250v14H60z" fill="var(--orange)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M100 206v14m50-14v14m50-14v14m50-14v14" stroke="var(--ink)" stroke-width="2"/>
    <path d="M86 180q8 4 16 0m60 4q8 4 16 0m80-4q8 4 16 0" stroke="var(--ink)" stroke-width="2" fill="none" opacity=".5"/>
    <path d="M96 172v-40h34v14H96" fill="var(--pale)" stroke="var(--ink)" stroke-width="3"/>
    ${on ? sprout(184, 174, 0.7, kind) : `<ellipse cx="184" cy="176" rx="16" ry="4" fill="var(--ink)" opacity=".35"/>`}`;
}
function sprout(x, y, s = 1, kind = 0) {
  const leaf = kind === 1 ? "q-30-8-30-32 26 2 30 32zm4 0q4-30 34-30-2 26-34 30z" : "q-22-4-26-24 22 0 26 24zm4 0q2-22 26-24-2 22-26 24z";
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round">
    <path d="M0 0v-40" stroke="var(--jade)" stroke-width="6" stroke-linecap="round"/>
    <path class="grow-in" d="M-2-38${leaf}" fill="var(--jade)"/></g>`;
}
function can(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round">
    <path d="M-20 0v-34h40V0z" fill="var(--orange)"/><path d="M20-26l26-22h8" fill="none" stroke-width="5"/>
    <path d="M-20-24q-16 0-14 18" fill="none" stroke-width="4"/></g>`;
}
function depth(kind, dial, target, phase) {
  const d = clamp(dial, 0, 10, 5), t = clamp(target, 0, 10, 5), ground = -22;
  const seedY = ground + 6 + d * 6.2, markY = ground + 6 + t * 6.2;
  const seed = kind === 1
    ? `<path d="M-9 ${seedY}q0-8 9-7t9 5q0 9-9 8t-9-6z" fill="var(--pale)" stroke="var(--ink)" stroke-width="2.5"/>`
    : `<circle cx="0" cy="${seedY}" r="6" fill="var(--orange)" stroke="var(--ink)" stroke-width="2.5"/>`;
  const up = phase === "lit"
    ? `<path d="M0 ${seedY - 5}V${ground - 18}" stroke="var(--jade)" stroke-width="5" stroke-linecap="round"/>
      <path class="grow-in" d="M0 ${ground - 16}q-18-2-20-16 16 0 20 16zm0 0q2-16 20-16-2 14-20 16z" fill="var(--jade)" stroke="var(--ink)" stroke-width="2"/>`
    : phase === "fitted" ? `<path d="M0 ${seedY - 5}v-8" stroke="var(--jade)" stroke-width="3" stroke-linecap="round"/>` : "";
  return `<g transform="translate(312 120)"><clipPath id="soilcut"><circle r="55"/></clipPath>
    <g clip-path="url(#soilcut)"><path d="M-60-60h120v${60 + ground}h-120z" fill="var(--pale)"/>
    <path d="M-60 ${ground}h120v90h-120z" fill="var(--shade)"/>
    <path d="M-40 ${ground + 20}h6m30 14h6m22-26h6m-60 46h6m40 4h6" stroke="var(--ink)" stroke-width="2" opacity=".4"/>
    <path d="M-12 ${ground}q12 ${8 + d * 6.2} 24 0" fill="var(--ink)" opacity=".18"/>${seed}${up}</g>
    <circle r="57" fill="none" stroke="var(--ink)" stroke-width="4"/>
    <path d="M-38 ${ground + 6}v62" stroke="var(--ink)" stroke-width="2"/>
    <path d="M-44 ${markY}h12" stroke="var(--orange)" stroke-width="4"/>
    <path d="M-42 ${seedY}h8" stroke="var(--ink)" stroke-width="4"/>
    </g>`;
}
const grow = {
  title: () => `${sky()}${bed(true, 1)}${sprout(130, 174, 0.55, 0)}${sprout(250, 174, 0.6, 0)}${can(360, 200, 1.2)}`,
  bench(phase, method, dial, target, solo) {
    const kind = method === "kind1" ? 1 : 0, opened = phase !== "closed";
    return `${sky()}${bed(phase === "lit", kind)}${opened ? depth(kind, dial, target, phase) : `<path d="M200 168q50-26 98-6" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 5"/>
      <circle cx="311" cy="160" r="8" fill="var(--orange)" stroke="var(--ink)" stroke-width="2"/>`}${can(392, 228, 0.9)}${solo ? person(430, 184, 0.62, "orange") : ""}`;
  },
  workshop: () => `${sky()}<path d="M0 150h460v110H0z" fill="var(--jade)"/>
    ${[176, 204, 232].map(y => `<path d="M30 ${y}h400" stroke="var(--shade)" stroke-width="14" stroke-linecap="round"/>`).join("")}
    ${[70, 130, 190, 250, 310].map(x => sprout(x, 172, 0.45, x % 3 ? 0 : 1)).join("")}${person(370, 196, 1)}${person(150, 236, 0.9, "orange")}`,
  business: () => `${sky()}<path d="M0 209h460v51H0z" fill="var(--jade)"/>
    <path d="M70 100h200l-10 30H80z" fill="var(--orange)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M100 100l-4 30m44-30v30m44-30v30m40-30 4 30" stroke="var(--pale)" stroke-width="8"/>
    <path d="M84 130v77m172-77v77" stroke="var(--ink)" stroke-width="5"/>
    <path d="M90 168h160v26H90z" fill="var(--shade)" stroke="var(--ink)" stroke-width="4"/>
    <circle cx="112" cy="162" r="9" fill="var(--orange)" stroke="var(--ink)" stroke-width="2"/><circle cx="130" cy="164" r="8" fill="var(--orange)" stroke="var(--ink)" stroke-width="2"/>
    <path d="M160 168q-4-18 8-22 6 12-8 22zm20 0q2-20 14-20 0 14-14 20z" fill="var(--jade)" stroke="var(--ink)" stroke-width="2"/>
    <ellipse cx="220" cy="162" rx="16" ry="8" fill="var(--gold)" stroke="var(--ink)" stroke-width="2"/>
    ${person(320, 208, 0.8)}${person(390, 208, 0.75, "orange")}`,
  icon: tree,
};

// Larger scenes keep one layout and swap the settlement each theme draws.
function spread(icon) {
  return `${clouds}<path d="M0 210h460v50H0z" fill="var(--shade)"/>
    <path d="M27 208h406" stroke="var(--ink)" stroke-width="3" stroke-dasharray="8 7"/>${icon(75, 209, 0.95, true)}${icon(230, 209, 1.25, true)}${icon(385, 209, 0.95, true)}${person(145, 208, 0.6, "orange")}${person(315, 208, 0.6)}<path d="M75 120q75-46 155-34t155 34" fill="none" stroke="var(--orange)" stroke-width="3" stroke-dasharray="5 6"/>
    <circle cx="75" cy="120" r="5" fill="var(--orange)"/>
    <circle cx="230" cy="86" r="5" fill="var(--orange)"/>
    <circle cx="385" cy="120" r="5" fill="var(--orange)"/>`;
}
function network(icon) {
  return `<path d="M0 207h460v53H0z" fill="var(--shade)"/>
    <path d="M30 208h400" stroke="var(--ink)" stroke-width="4"/>
    ${[60, 130, 200, 270, 340, 410].map((x, i) => icon(x, 207, i % 2 ? 0.7 : 0.9, true)).join("")}
    <path d="M60 80q170-70 350 0" fill="none" stroke="var(--orange)" stroke-width="3" stroke-dasharray="6 6"/>
    <circle cx="60" cy="80" r="6" fill="var(--orange)"/>
    <circle cx="235" cy="28" r="6" fill="var(--orange)"/>
    <circle cx="410" cy="80" r="6" fill="var(--orange)"/>`;
}
function globe(theme) {
  const extra = theme === "garden"
    ? [[190, 80], [262, 96], [210, 186], [300, 150], [160, 140]].map(([x, y]) => tree(x, y, 0.28)).join("")
    : theme === "kitchen" ? [[180, 104], [276, 118], [214, 176]].map(([x, y]) => dome(x, y, 0.3)).join("") : "";
  return world() + extra;
}

const scenes = {
  lamp: {
    title: () =>
      `${wall()}<circle cx="230" cy="111" r="91" fill="var(--pale)" opacity=".6"/>${lamp(230, 202, 1.25, true)}${tools()}`,
    bench,
    workshop,
    business,
    company,
    conglomerate,
  },
  kitchen: { ...cook, company: () => spread(dome), conglomerate: () => network(dome) },
  garden: { ...grow, company: () => spread(tree), conglomerate: () => network(tree) },
};

export const ART_THEMES = Object.keys(scenes);

export function renderArt({
  scene = "bench",
  theme = "lamp",
  phase = "closed",
  method = "kind0",
  dial = 5,
  target = 5,
  solo = false,
  lit = 0,
  look = "print",
  flight = false,
} = {}) {
  if (!scenes[theme]) theme = "lamp";
  const p = palettes[theme][look] || palettes[theme].print;
  const sky = scene === "planets" || scene === "finish" ? skies[theme] : p.paper;
  const styles = Object.entries(p)
    .map(([key, value]) => `--${key}:${value}`)
    .join(";");
  const own = scenes[theme];
  const illustrations = {
    title: own.title,
    bench: () => own.bench(phase, method, dial, target, solo),
    workshop: own.workshop,
    business: own.business,
    company: own.company,
    conglomerate: own.conglomerate,
    world: () => globe(theme),
    planets: () => planets(lit, false, flight, theme),
    finish: () => planets(3, true, false, theme),
  };
  const body = (illustrations[scene] || illustrations.bench)();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 260" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" style="display:block;width:100%;height:100%;background:${sky};--space:${sky};${styles}">
  <style>
    .lamp-glow { transform-box: fill-box; transform-origin: top center; animation: glow-settle 2.4s ease-out both; }
    .worker-arm { transform-box: fill-box; transform-origin: top left; animation: work 2.8s ease-in-out infinite; }
    .route-packet { animation: travel 5s linear infinite; }
    .grow-in { transform-box: fill-box; transform-origin: bottom center; animation: grow-in 1.6s ease-out both; }
    @keyframes glow-settle { from { opacity: 0; transform: scaleY(.65); } to { opacity: .36; transform: scaleY(1); } }
    @keyframes work { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-12deg); } }
    @keyframes grow-in { from { opacity: 0; transform: scale(.3); } to { opacity: 1; transform: scale(1); } }
    @keyframes travel { from { offset-distance: 0%; } to { offset-distance: 100%; } }
    @media (prefers-reduced-motion: reduce) { .lamp-glow, .worker-arm, .route-packet, .grow-in { animation: none; } .route-packet { offset-distance: 50%; } }
  </style><path fill="var(--paper)" d="M0 0h460v260H0z"/>${body}${marks}</svg>`;
}
