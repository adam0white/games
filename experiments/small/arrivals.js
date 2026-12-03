// Previews for the games that joined the home from the experiments page (they live at their own top-level addresses):
// on 2026-11-29 Alibi, Borrowed Time, Grapevine, Fix-It Stall, Follow Me, Night Vine, Night Flock, Harvest Morning,
// Seed Sling and Thumb Duel; on 2026-12-02 Two Advisors, Body Defence, Know Each Other and Intern to CEO.
// Same contract as art.js, which merges these in: a still per game drawn without CSS (its first fill is the ground),
// and a live preview in the 160 x 120 box. Colours read from each game's own screen at 390 x 844 (on the day each
// joined). scripts/small-catalog.test.mjs fails for a SMALL game with no still or no live preview here or in art.js.
import { TAU, clamp01, seg, ease, out, rand, circle, line, finger, along, lengthOf, sparks } from './draw.js';

export const ART = {
  alibi: `<rect width="160" height="120" fill="#272036"/><circle cx="134" cy="16" r="9" fill="#f7be69" opacity=".55"/>
    <path d="M14 14 L80 4 L146 14z" fill="#523b4c"/><rect x="18" y="14" width="124" height="66" fill="#523b4c"/>
    <rect x="21" y="17" width="58" height="29" fill="#ffdbac"/><rect x="21" y="40" width="58" height="6" fill="#cb8265"/>
    <rect x="81" y="17" width="58" height="29" fill="#efb7ae"/><rect x="81" y="40" width="58" height="6" fill="#ac7184"/>
    <rect x="21" y="49" width="118" height="28" fill="#bcd6ac"/><rect x="21" y="71" width="118" height="6" fill="#78a18b"/>
    <ellipse cx="38" cy="38" rx="8" ry="3" fill="#fff1ce"/><path d="M33 37q5-7 10 0z" fill="#f2b84b"/>
    <g><circle cx="110" cy="33" r="5.5" fill="#e59a55"/><path d="M105 30l1-7 4 4zM115 30l-1-7-4 4z" fill="#e59a55"/><ellipse cx="110" cy="36" rx="3" ry="2" fill="#fff1ce"/></g>
    <g><circle cx="60" cy="64" r="5" fill="#e9d3f6"/><rect x="56" y="52" width="2.6" height="9" rx="1.3" fill="#e9d3f6"/><rect x="61.4" y="52" width="2.6" height="9" rx="1.3" fill="#e9d3f6"/></g>
    <g><circle cx="122" cy="64" r="5.5" fill="#b0826a"/><circle cx="117.5" cy="59.5" r="2.2" fill="#b0826a"/><circle cx="126.5" cy="59.5" r="2.2" fill="#b0826a"/></g>
    <path d="M22 104h116" stroke="#fff1ce" stroke-width="2" stroke-linecap="round" opacity=".6"/><g fill="#fff1ce" opacity=".6"><rect x="21" y="100" width="2" height="8"/><rect x="60" y="100" width="2" height="8"/><rect x="98" y="100" width="2" height="8"/><rect x="137" y="100" width="2" height="8"/></g>
    <g class="s14" style="transform-origin:40px 104px"><circle cx="40" cy="104" r="7" fill="#fff1ce" stroke="#342538" stroke-width="1.6"/><path d="M40 104v-4M40 104h3" stroke="#342538" stroke-width="1.4"/></g>`,
  borrowed: `<rect width="160" height="120" fill="#1c2822"/><path d="M0 34h160v24H0z" fill="#101c34"/><path d="M14 44h18M60 50h22M110 42h20" stroke="#2a3d63" stroke-width="2" stroke-linecap="round"/>
    <g fill="#5d6273"><path d="M40 70l8-10h12l4 10z"/><path d="M98 86l6-9h12l5 9z"/></g><g fill="#22342c"><circle cx="10" cy="80" r="10"/><circle cx="150" cy="94" r="11"/><circle cx="148" cy="16" r="10"/></g>
    <g class="s4" style="transform-origin:112px 66px"><circle cx="112" cy="66" r="11" fill="#e0b04a" opacity=".3"/><circle cx="112" cy="66" r="7" fill="#3a3060" stroke="#e0b04a" stroke-width="1.6"/><circle cx="112" cy="66" r="2.4" fill="#ffe9a8"/></g>
    <circle cx="70" cy="104" r="5" fill="#ecbf93"/><path d="M64 102q6-9 12 0z" fill="#6b3f28"/><rect x="65" y="108" width="10" height="7" rx="3" fill="#6f7fd0"/>
    <rect x="8" y="8" width="7" height="20" rx="2" fill="#fff3dc"/><path class="s3" d="M11.5 1q4 4 0 7q-4-3 0-7z" fill="#ffd34d"/>`,
  grapevine: `<rect width="160" height="120" fill="#241a46"/><rect width="160" height="120" fill="#4f3a5e" opacity=".55"/>
    <g fill="#2b2040"><path d="M0 30h14v-8l-7-6-7 6zM0 74h14v-8l-7-6-7 6zM146 52h14v-8l-7-6-7 6zM146 96h14v-8l-7-6-7 6z"/></g><g fill="#ecc074"><rect x="4" y="22" width="4" height="4"/><rect x="4" y="66" width="4" height="4"/><rect x="152" y="44" width="4" height="4"/><rect x="152" y="88" width="4" height="4"/></g>
    <path d="M80 104L116 72L80 44L80 18" fill="none" stroke="#b89474" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 104L44 72" stroke="#b8947466" stroke-width="2" stroke-dasharray="3 3"/>
    <circle cx="80" cy="16" r="9" fill="#c58fd8"/><circle cx="80" cy="44" r="8" fill="#a8d99a"/><circle cx="116" cy="72" r="8" fill="#f59bb0"/><path d="M109 67q7-8 14 0z" fill="#e8483b"/><circle cx="44" cy="72" r="8" fill="#a8d99a"/><circle cx="80" cy="104" r="9" fill="#f4a259"/>
    <g fill="#2b1830"><circle cx="77" cy="15" r="1"/><circle cx="83" cy="15" r="1"/><circle cx="77" cy="103" r="1"/><circle cx="83" cy="103" r="1"/></g>
    <rect x="96" y="6" width="18" height="15" rx="6" fill="#fff4dc"/><circle cx="105" cy="13.5" r="4" fill="#e8483b"/>
    <g class="s3"><circle cx="98" cy="88" r="4" fill="#3f8ff0" stroke="#fff4dc" stroke-width="1.4"/></g>`,
  fixit: `<rect width="160" height="120" fill="#a06037"/><path d="M0 52h160M0 70h160M0 88h160M0 106h160" stroke="#8f5330" stroke-width="1"/>
    <path d="M0 0h160v14H0z" fill="#e3a77f"/><g fill="#2f8f8a"><path d="M0 0h16v10q-8 6-16 0zM32 0h16v10q-8 6-16 0zM64 0h16v10q-8 6-16 0zM96 0h16v10q-8 6-16 0zM128 0h16v10q-8 6-16 0z"/></g><g fill="#fff1d6"><path d="M16 0h16v10q-8 6-16 0zM48 0h16v10q-8 6-16 0zM80 0h16v10q-8 6-16 0zM112 0h16v10q-8 6-16 0zM144 0h16v10q-8 6-16 0z"/></g>
    <rect x="0" y="34" width="160" height="4" fill="#6a3a1f"/><circle cx="128" cy="24" r="10" fill="#fff1d6"/><circle cx="128" cy="24" r="12" fill="none" stroke="#5fae5a" stroke-width="2.4"/><path d="M120 19q8-8 16 0z" fill="#3a2216"/><circle cx="124.5" cy="25" r="1.2" fill="#3a2216"/><circle cx="131.5" cy="25" r="1.2" fill="#3a2216"/>
    <g class="s1" style="transform-origin:72px 44px"><path d="M66 44h12v6H66z" fill="#3a2216"/><path d="M50 98q0-46 22-46t22 46z" fill="#d9a93e" stroke="#3a2216" stroke-width="2.6" stroke-linejoin="round"/><rect x="44" y="96" width="56" height="7" rx="3" fill="#9c7420" stroke="#3a2216" stroke-width="2"/></g>
    <circle cx="72" cy="78" r="8" fill="#9aa3a8" stroke="#3a2216" stroke-width="2"/><path d="M66 76l12 4" stroke="#3a2216" stroke-width="2"/>`,
  ducklings: `<rect width="160" height="120" fill="#85c6bd"/><path d="M0 0h18q-6 60 2 120H0z" fill="#9ccf7a"/><path d="M160 0h-18q6 60-2 120h20z" fill="#9ccf7a"/>
    <path d="M30 70h14M110 40h16M100 98h14M36 30h12" stroke="#a6d8d0" stroke-width="2" stroke-linecap="round"/><g fill="#82c166"><circle cx="122" cy="72" r="7"/><circle cx="34" cy="96" r="6"/></g><circle cx="122" cy="72" r="2" fill="#f4b3c8"/>
    <circle cx="80" cy="22" r="15" fill="#b8935c"/><circle cx="80" cy="22" r="9" fill="#e8d3a8"/><circle cx="80" cy="22" r="4" fill="none" stroke="#2f8f8a" stroke-width="1.2"/>
    <ellipse cx="94" cy="60" rx="8" ry="6" fill="#8b9a8a"/>
    <path d="M80 30 V100" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 3" opacity=".8"/>
    <g class="s4" style="transform-origin:80px 82px"><ellipse cx="80" cy="82" rx="5" ry="7.5" fill="#9a6b45"/><ellipse cx="80" cy="84" rx="2.6" ry="3.6" fill="#3d6fd0"/><circle cx="80" cy="74" r="3.2" fill="#805737"/><path d="M79 70.5h2l-1-3z" fill="#ff9a3c"/></g>
    <g fill="#ffd84d"><circle cx="80" cy="94" r="3"/><circle cx="80" cy="103" r="3"/><circle cx="80" cy="112" r="3"/></g>`,
  vine: `<rect width="160" height="120" fill="#262839"/><path d="M14 120V46Q80-12 146 46v74z" fill="#54465d"/><path d="M14 120V78q66-14 132 0v42z" fill="#9e6977" opacity=".55"/>
    <path d="M14 120V90q30-10 60-4t72-4v38z" fill="#3d5350"/><path d="M80 8v112M14 62h132M47 22v98M113 22v98" stroke="#262839" stroke-width="1.6" opacity=".7"/><path d="M14 120V46Q80-12 146 46v74" fill="none" stroke="#9b826c" stroke-width="2"/>
    <circle cx="120" cy="34" r="10" fill="#fff0bf" opacity=".3"/><path d="M114 40v-6a6 6 0 0 1 12 0v6z" fill="#e6c6ae" stroke="#9b826c" stroke-width="1"/>
    <g class="s3"><circle cx="44" cy="36" r="9" fill="#fff0bf" opacity=".35"/><circle cx="44" cy="36" r="3.4" fill="#fff0bf"/></g>
    <path d="M80 100q-10-22 0-40t-14-30" fill="none" stroke="#91ac78" stroke-width="2"/>
    <g fill="#6c9c70"><ellipse cx="72" cy="86" rx="6" ry="3" transform="rotate(-30 72 86)"/><ellipse cx="88" cy="72" rx="6" ry="3" transform="rotate(30 88 72)"/><ellipse cx="74" cy="56" rx="6" ry="3" transform="rotate(-35 74 56)"/><ellipse cx="72" cy="38" rx="5" ry="2.6" transform="rotate(25 72 38)"/></g>
    <path d="M68 100h24l-3 14H71z" fill="#397575" stroke="#1f4a4a" stroke-width="1"/><path d="M14 114h132v6H14z" fill="#2f3f3c"/>`,
  flock: `<rect width="160" height="120" fill="#2f5446"/><path d="M0 0h160v26H0z" fill="#3a3352"/><circle cx="26" cy="11" r="5" fill="#f3dfb4"/><circle cx="28.5" cy="9.5" r="4.4" fill="#3a3352"/>
    <path d="M0 26l26-12 22 10 30-14 30 12 26-10 26 14v10H0z" fill="#557568"/><path d="M0 120V30q40 6 80 0t80 4v86z" fill="#2f5446"/>
    <path d="M0 120V34l14 6v80z" fill="#24403a"/><path d="M146 120c-8-30 6-60 0-86l14-2v88z" fill="#485f70"/>
    <path d="M46 28V10h68v18" fill="#3f6a57" stroke="#8a8f86" stroke-width="2.4"/><path d="M46 28h26M88 28h26" stroke="#8a8f86" stroke-width="2.4"/><circle cx="72" cy="28" r="2" fill="#e6b578"/><circle cx="88" cy="28" r="2" fill="#e6b578"/>
    <path d="M80 36v26" stroke="#e6b578" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/>
    <g fill="#f3dfb4" stroke="#181f28" stroke-width=".6"><circle cx="72" cy="72" r="4"/><circle cx="80" cy="68" r="4"/><circle cx="88" cy="72" r="4"/><circle cx="76" cy="78" r="4"/><circle cx="85" cy="79" r="4"/><circle cx="80" cy="74" r="4"/></g>
    <g class="s17"><ellipse cx="81" cy="94" rx="4" ry="6" fill="#181f28"/><circle cx="81" cy="89" r="2.6" fill="#f3ebda"/></g>`,
  harvest: `<rect width="160" height="120" fill="#86ad55"/><rect x="6" y="3" width="148" height="7" rx="3.5" fill="#9fd3ef"/><path d="M9 3h40v7H9a3.5 3.5 0 0 1 0-7z" fill="#5b6476"/>
    <rect x="18" y="16" width="124" height="66" rx="4" fill="#b08850"/>
    <g stroke="#d9a63a" stroke-width="1.6" stroke-linecap="round">${Array.from({ length: 32 }, (_, k) => { const x = 27 + (k % 8) * 15, y = 30 + Math.floor(k / 8) * 15; return k >= 24 && k < 28 ? '' : `<path d="M${x} ${y}v-10M${x - 3} ${y}l-1-9M${x + 3} ${y}l1-9" stroke="#f0c24f"/>`; }).join('')}</g>
    <g fill="#d8b672">${[0, 1, 2, 3].map(i => `<rect x="${22 + i * 15}" y="66" width="12" height="4" rx="1"/>`).join('')}</g>
    <rect x="50" y="92" width="52" height="20" rx="4" fill="#9a6a3a" stroke="#5f3d1f" stroke-width="1.4"/><path d="M102 104l20 6" stroke="#5f3d1f" stroke-width="2.4"/>
    <g fill="#f0c24f" stroke="#c48a2a" stroke-width=".8"><rect x="56" y="96" width="14" height="6" rx="3"/><rect x="72" y="96" width="14" height="6" rx="3"/></g>
    <g class="s17"><circle cx="78" cy="78" r="6" fill="#3f6fc0"/><circle cx="78" cy="77" r="5" fill="#f0d070" stroke="#c49a3a" stroke-width="1"/><path d="M84 78q6-4 4-10" fill="none" stroke="#eef" stroke-width="1.6"/></g>`,
  sling: `<rect width="160" height="120" fill="#e9eedd"/><path d="M0 70h160v50H0z" fill="#f5f0dc"/><circle cx="118" cy="22" r="18" fill="#f3f1d6"/>
    <ellipse cx="120" cy="56" rx="30" ry="6" fill="#f2df9a" opacity=".7"/><rect x="92" y="54" width="56" height="7" rx="3.5" fill="#9b6e4a"/><path d="M93 54h54" stroke="#7b9b65" stroke-width="1.6"/>
    <rect x="12" y="90" width="44" height="7" rx="3.5" fill="#9b6e4a"/><path d="M13 90h42" stroke="#7b9b65" stroke-width="1.6"/>
    <path d="M34 90q-1-8 0-14" stroke="#557d62" stroke-width="1.6" fill="none"/><circle cx="34" cy="74" r="5" fill="#fffbed" stroke="#e5e0cc" stroke-width="1"/><circle cx="34" cy="74" r="1.8" fill="#785469"/>
    <path class="s12" d="M34 74Q72 16 116 52" fill="none" stroke="#446e5d" stroke-width="1.6" stroke-dasharray="2 4" stroke-linecap="round"/>
    <g fill="#e7b96a"><circle cx="102" cy="46" r="1.3"/><circle cx="130" cy="44" r="1.3"/><circle cx="116" cy="40" r="1.3"/></g>`,
  duel: `<rect width="160" height="120" fill="#211a33"/><rect x="10" y="4" width="140" height="112" rx="12" fill="#2d4a35" stroke="#f7e6c4" stroke-width="1.4"/>
    <path d="M20 34h120" stroke="#58d0c4" stroke-width="1.4" stroke-dasharray="4 3"/><path d="M20 86h120" stroke="#ff8a5c" stroke-width="1.4" stroke-dasharray="4 3"/>
    <path d="M80 8v104" stroke="#d9b77a" stroke-width="3"/><path d="M80 8v104" stroke="#a88a52" stroke-width="3" stroke-dasharray="1.5 4"/>
    <g class="s16" style="transform-origin:80px 60px"><path d="M72 56l8 4-8 4zM88 56l-8 4 8 4z" fill="#ff6b8a"/><circle cx="80" cy="60" r="2.4" fill="#ff6b8a"/></g>
    <ellipse cx="80" cy="18" rx="13" ry="10" fill="#58d0c4"/><circle cx="75" cy="20" r="2.4" fill="#fff"/><circle cx="85" cy="20" r="2.4" fill="#fff"/><circle cx="75" cy="21" r="1.2" fill="#1b1328"/><circle cx="85" cy="21" r="1.2" fill="#1b1328"/>
    <ellipse cx="80" cy="102" rx="13" ry="10" fill="#ff8a5c"/><circle cx="75" cy="100" r="2.4" fill="#fff"/><circle cx="85" cy="100" r="2.4" fill="#fff"/><circle cx="75" cy="99" r="1.2" fill="#1b1328"/><circle cx="85" cy="99" r="1.2" fill="#1b1328"/>
    <g fill="#58d0c4"><circle cx="24" cy="60" r="2"/><circle cx="31" cy="60" r="2"/><circle cx="38" cy="60" r="2"/></g><g fill="#ff8a5c"><circle cx="122" cy="60" r="2"/><circle cx="129" cy="60" r="2"/><circle cx="136" cy="60" r="2"/></g>`,
  // 2026-12-02
  advisors: `<rect width="160" height="120" fill="#2b1f45"/><rect y="44" width="160" height="34" fill="#c98a86" opacity=".3"/>
    <path d="M0 80q40-20 80-6t80-8v54H0z" fill="#3a2a55"/><path d="M0 100q50-8 100-2t60-2v24H0z" fill="#22183a"/>
    <rect x="48" y="8" width="64" height="62" rx="6" fill="#3d2f5c" stroke="#e9d4c4" stroke-width="1.4"/><rect x="52" y="12" width="56" height="36" rx="3" fill="#7c5a7e"/>
    <circle cx="86" cy="44" r="9" fill="#e7a07a" opacity=".85"/><path d="M52 44h56v4H52z" fill="#3d2f5c"/><g fill="#6b4a3a"><rect x="58" y="22" width="3" height="22"/><rect x="72" y="22" width="3" height="22"/><rect x="58" y="27" width="17" height="2.4"/><rect x="58" y="35" width="17" height="2.4"/></g>
    <circle cx="94" cy="28" r="4.6" fill="#f0c9a8"/><path d="M86 44q0-12 8-12t8 12z" fill="#4b3f6b"/><path d="M60 57h40M66 63h28" stroke="#e9d4c4" stroke-width="2" stroke-linecap="round" opacity=".75"/>
    <circle cx="24" cy="78" r="11" fill="#8fb8ff" opacity=".22"/><circle cx="24" cy="78" r="4.6" fill="#d6e4ff"/>
    <g class="s3"><circle cx="136" cy="78" r="12" fill="#ffb347" opacity=".3"/></g><circle cx="136" cy="78" r="4.8" fill="#ffe1a0"/>
    <g fill="#5d4466"><path d="M52 112v-8l6-5 6 5v8zM68 112v-9l7-6 7 6v9zM86 112v-8l6-5 6 5v8z"/></g><g fill="#ffd27a"><rect x="57" y="106" width="2" height="2"/><rect x="74" y="105" width="2" height="2"/><rect x="91" y="106" width="2" height="2"/></g>
    <path d="M112 112v-8" stroke="#6b4a3a" stroke-width="1.6"/><circle cx="112" cy="102" r="5" fill="#5f9a5a"/><circle cx="114" cy="101" r="1.2" fill="#f2a05a"/>`,
  defence: `<rect width="160" height="120" fill="#3b1d2c"/><g fill="#4a2434"><circle cx="20" cy="40" r="9"/><circle cx="134" cy="60" r="11"/><circle cx="104" cy="104" r="8"/><circle cx="10" cy="92" r="7"/></g>
    <rect width="160" height="20" fill="#1d3a44"/><path d="M0 22${Array.from({ length: 16 }, () => 'q5-11 10 0').join('')}V18H0z" fill="#e8908f"/>
    <path d="M60 14V48L40 72V120" fill="none" stroke="#7a3a52" stroke-width="17" stroke-linejoin="round"/><path d="M60 14V48L40 72V120" fill="none" stroke="#2a1220" stroke-width="13" stroke-linejoin="round"/>
    <path d="M60 18V48L40 72V120" fill="none" stroke="#7a3a52" stroke-width="1" stroke-dasharray="3 4" opacity=".7"/><rect y="112" width="160" height="8" fill="#8a2444"/>
    <circle cx="112" cy="84" r="10" fill="#4a2434" stroke="#c9a98a" stroke-width="1.2" stroke-dasharray="3 2.4"/><circle cx="84" cy="56" r="11" fill="#4a2434"/>
    <g fill="#f6ecdc"><circle cx="80" cy="53" r="3.6"/><circle cx="88" cy="52" r="3.4"/><circle cx="84" cy="60" r="3.6"/></g><g fill="#c9a98a"><circle cx="80" cy="53" r="1.2"/><circle cx="88" cy="52" r="1.2"/><circle cx="84" cy="60" r="1.2"/></g>
    <g><circle cx="124" cy="34" r="6.4" fill="#e7a09a"/><circle cx="124" cy="34" r="2.4" fill="#9a4a52"/></g><g><circle cx="20" cy="66" r="5.6" fill="#e7a09a"/><circle cx="20" cy="66" r="2" fill="#9a4a52"/></g>
    <g class="s17"><rect x="57" y="27" width="6" height="11" rx="3" fill="#8fdc6a" stroke="#3f7a2e" stroke-width="1"/></g><circle cx="66" cy="50" r="2.6" fill="#ffb347"/>
    <circle cx="40" cy="104" r="6.4" fill="#ffd98a" opacity=".45"/><circle cx="40" cy="104" r="4" fill="#ffd45a" stroke="#c08a1e" stroke-width="1"/>`,
  pair: `<rect width="160" height="120" fill="#ffd8c4"/><circle cx="18" cy="16" r="16" fill="#fff" opacity=".35"/><circle cx="148" cy="100" r="24" fill="#fff" opacity=".25"/><circle cx="14" cy="104" r="8" fill="#fff" opacity=".3"/>
    <rect x="26" y="8" width="108" height="104" rx="10" fill="#fffaf3"/>
    <ellipse cx="72" cy="22" rx="11" ry="8.5" fill="#ff6f61"/><path d="M66 28l-4 7 9-4z" fill="#ff6f61"/><ellipse cx="88" cy="22" rx="11" ry="8.5" fill="#ffb347" opacity=".95"/><path d="M94 28l4 7-9-4z" fill="#ffb347"/>
    <rect x="34" y="38" width="44" height="32" rx="7" fill="#c9e8d6"/><rect x="82" y="38" width="44" height="32" rx="7" fill="#ffd3b8"/><rect x="34" y="74" width="44" height="32" rx="7" fill="#d8d2f5"/><rect x="82" y="74" width="44" height="32" rx="7" fill="#ffe1a6"/>
    <g fill="none" stroke="#4a2338" stroke-width="1.8" stroke-linecap="round"><circle cx="56" cy="54" r="7"/><path d="M52 50l8 8M60 50l-8 8"/><circle cx="56" cy="90" r="7"/><path d="M53 92q3 3 6 0"/><circle cx="104" cy="90" r="7"/><path d="M101.5 88q0-3 2.5-3t2.5 2.5q0 2-2.5 3v1.5"/></g>
    <g class="s4" style="transform-origin:104px 54px"><path d="M104 60q-8-5-8-9.5a4 4 0 0 1 8-1.2a4 4 0 0 1 8 1.2q0 4.5-8 9.5z" fill="#fff4ee" stroke="#4a2338" stroke-width="1.8" stroke-linejoin="round"/></g><circle cx="57" cy="53" r="1" fill="#4a2338"/><circle cx="104" cy="96" r=".9" fill="#4a2338"/>`,
  intern: `<rect width="160" height="120" fill="#efe5cf"/><path d="M10 16h26M10 20h18M124 16h26M130 20h20" stroke="#cdbf9f" stroke-width="1"/>
    <rect x="12" y="28" width="30" height="30" fill="#7a9a86" stroke="#23302b" stroke-width="2.4"/><path d="M14 56l8-9 6 5 6-8 6 12z" fill="#4f6b5c"/><path d="M27 28v30M12 43h30" stroke="#23302b" stroke-width="2"/>
    <rect x="120" y="28" width="26" height="30" fill="#f7f0de" stroke="#23302b" stroke-width="1.8"/><path d="M125 36h16M125 41h12M125 46h14" stroke="#7a9a86" stroke-width="1.6"/>
    <rect y="78" width="160" height="42" fill="#d9c9a4"/><path d="M0 78h160" stroke="#23302b" stroke-width="2"/><path d="M14 88h20M110 92h26" stroke="#bfae86" stroke-width="1"/>
    <path d="M50 80h72q5 0 5 5H45q0-5 5-5z" fill="#c4623a" stroke="#23302b" stroke-width="1.6"/>
    <path d="M86 74L72 48L88 30" fill="none" stroke="#23302b" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="72" cy="48" r="3.4" fill="#c4623a" stroke="#23302b" stroke-width="1.4"/>
    <ellipse cx="86" cy="76" rx="18" ry="6" fill="#7a9a86" stroke="#23302b" stroke-width="2"/><circle cx="86" cy="73" r="1.6" fill="#c4623a"/>
    <path d="M76 16L104 22L98 38L70 32z" fill="#c4623a" stroke="#23302b" stroke-width="2" stroke-linejoin="round"/><path d="M80 21l10 2" stroke="#f4e6c8" stroke-width="1.4"/><circle cx="85" cy="37" r="4" fill="#f4e6c8" stroke="#23302b" stroke-width="1.4"/>
    <rect x="36" y="103" width="88" height="6" rx="3" fill="#cdbf9f" stroke="#23302b" stroke-width="1.2"/><path d="M104 99v14" stroke="#c4623a" stroke-width="2"/><circle cx="58" cy="106" r="4.6" fill="#23302b"/>`,
};

// Polyline sampling without allocation: pre-measured segments, a point written into `to`.
function track(pts) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = acc.at(-1), to = [0, 0, 0];
  return { total, at(d) {
    d = Math.max(0, Math.min(total, d)); let i = 1; while (i < pts.length - 1 && acc[i] < d) i++;
    const k = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1), [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    to[0] = ax + (bx - ax) * k; to[1] = ay + (by - ay) * k; to[2] = Math.atan2(by - ay, bx - ax); return to;
  } };
}

// A leaf pair on a stem at (x, y), along direction a, grown by k (0..1).
function leaf(g, x, y, a, side, k, color) {
  if (k <= 0) return;
  g.save(); g.translate(x, y); g.rotate(a + side * 0.9); g.beginPath(); g.ellipse(5 * k, 0, 5.5 * k, 2.6 * k, 0, 0, TAU); g.fillStyle = color; g.fill(); g.restore();
}
// A sheep seen from above: a cream fleece and a dark head pointing up.
function sheep(g, x, y, s = 1) { circle(g, x, y - 3.6 * s, 1.6 * s, '#181f28'); circle(g, x, y, 3.6 * s, '#f3dfb4'); g.lineWidth = 0.5; g.strokeStyle = '#181f28'; g.stroke(); }
function beetle(g, x, y, body, dark, up) {
  const d = up ? -1 : 1;
  g.strokeStyle = dark; g.lineWidth = 1.4; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x + s * 9, y); g.lineTo(x + s * 15, y - 4 * d); } g.stroke();
  g.beginPath(); g.ellipse(x, y, 13, 10, 0, 0, TAU); g.fillStyle = body; g.fill();
  for (const s of [-1, 1]) { circle(g, x + s * 5, y + 2 * d, 2.6, '#fff'); circle(g, x + s * 5, y + 2.6 * d, 1.3, '#1b1328'); }
}

export const LIVE = {
  // The finger scrubs the clock along the evening: the fox leaves the sofa and the cake goes. Its alibi says sofa;
  // the finger taps the fox and the stamp comes down.
  alibi() {
    const fox = (g, x, y) => { g.fillStyle = '#e59a55'; g.beginPath(); g.moveTo(x - 5, y - 3); g.lineTo(x - 4, y - 10); g.lineTo(x, y - 6); g.lineTo(x + 4, y - 10); g.lineTo(x + 5, y - 3); g.fill(); circle(g, x, y, 5.5, '#e59a55'); g.beginPath(); g.ellipse(x, y + 3, 3, 2, 0, 0, TAU); g.fillStyle = '#fff1ce'; g.fill(); circle(g, x - 2, y - 1, 0.9, '#342538'); circle(g, x + 2, y - 1, 0.9, '#342538'); };
    const rabbit = (g, x, y) => { g.fillStyle = '#e9d3f6'; g.fillRect(x - 4, y - 12, 2.6, 9); g.fillRect(x + 1.4, y - 12, 2.6, 9); circle(g, x, y, 5, '#e9d3f6'); circle(g, x - 1.8, y - 0.5, 0.9, '#342538'); circle(g, x + 1.8, y - 0.5, 0.9, '#342538'); };
    const bear = (g, x, y) => { circle(g, x - 4.5, y - 4.5, 2.2, '#b0826a'); circle(g, x + 4.5, y - 4.5, 2.2, '#b0826a'); circle(g, x, y, 5.5, '#b0826a'); circle(g, x - 2, y - 1, 0.9, '#342538'); circle(g, x + 2, y - 1, 0.9, '#342538'); };
    return (g, t) => {
      const P = 5.6, p = (t % P) / P, scrub = ease(seg(p, 0.08, 0.5)), fade = 1 - seg(p, 0.92, 1);
      g.fillStyle = '#272036'; g.fillRect(0, 0, 160, 120); circle(g, 134, 14, 9, '#4a3a48');
      g.fillStyle = '#523b4c'; g.beginPath(); g.moveTo(14, 14); g.lineTo(80, 4); g.lineTo(146, 14); g.fill(); g.fillRect(18, 14, 124, 66);
      const glow = 0.6 + 0.4 * Math.sin(t * 2);
      g.fillStyle = '#ffdbac'; g.fillRect(21, 17, 58, 29); g.fillStyle = '#cb8265'; g.fillRect(21, 40, 58, 6);
      g.fillStyle = '#efb7ae'; g.fillRect(81, 17, 58, 29); g.fillStyle = '#ac7184'; g.fillRect(81, 40, 58, 6);
      g.fillStyle = '#bcd6ac'; g.fillRect(21, 49, 118, 28); g.fillStyle = '#78a18b'; g.fillRect(21, 71, 118, 6);
      g.globalAlpha = glow * 0.5; circle(g, 50, 20, 2, '#f7be69'); circle(g, 110, 20, 2, '#f7be69'); g.globalAlpha = 1;
      // the sofa in the right room, the cake on its plate in the left
      g.fillStyle = '#c96f7e'; g.fillRect(116, 32, 18, 6); g.fillRect(116, 28, 4, 10); g.fillRect(130, 28, 4, 10);
      g.beginPath(); g.ellipse(38, 38, 8, 3, 0, 0, TAU); g.fillStyle = '#fff1ce'; g.fill();
      const eaten = seg(scrub, 0.55, 0.75);
      if (eaten < 1) { g.globalAlpha = 1 - eaten; g.beginPath(); g.moveTo(32, 37); g.quadraticCurveTo(38, 28, 44, 37); g.fillStyle = '#f2b84b'; g.fill(); g.fillStyle = '#e8483b'; g.fillRect(37, 30, 2, 2); g.globalAlpha = 1; }
      // the fox walks from the sofa to the cake and back as the clock moves
      const go = seg(scrub, 0.15, 0.55), back = seg(scrub, 0.78, 1), fx = 124 - 76 * ease(go) + 76 * ease(back), bob = Math.abs(Math.sin(fx * 0.3)) * (go > 0 && go < 1 || back > 0 && back < 1 ? 1.5 : 0);
      fox(g, fx, 34 - bob);
      rabbit(g, 60 + 6 * Math.sin(scrub * 6), 64); bear(g, 122, 64);
      // the fox's alibi: a bubble that says sofa
      if (p > 0.5) {
        const k = out(seg(p, 0.5, 0.58)) * fade; g.globalAlpha = k;
        g.fillStyle = '#fff1ce'; g.beginPath(); g.roundRect ? g.roundRect(100, 2, 22, 13, 5) : g.rect(100, 2, 22, 13); g.fill(); g.beginPath(); g.moveTo(110, 15); g.lineTo(116, 15); g.lineTo(118, 21); g.fill();
        g.fillStyle = '#c96f7e'; g.fillRect(104, 8, 14, 4); g.fillRect(104, 5, 2.5, 7); g.fillRect(115.5, 5, 2.5, 7); g.globalAlpha = 1;
      }
      // the timeline and its clock
      g.globalAlpha = 0.6; line(g, [[22, 104], [138, 104]], '#fff1ce', 2); g.fillStyle = '#fff1ce'; for (const x of [21, 60, 98, 137]) g.fillRect(x, 100, 2, 8); g.globalAlpha = 1;
      const kx = 24 + 112 * scrub;
      circle(g, kx, 104, 7, '#fff1ce'); g.lineWidth = 1.6; g.strokeStyle = '#342538'; g.beginPath(); g.arc(kx, 104, 7, 0, TAU); g.stroke();
      const hand = scrub * TAU * 2; line(g, [[kx, 104], [kx + Math.sin(hand) * 4.5, 104 - Math.cos(hand) * 4.5]], '#342538', 1.3); line(g, [[kx, 104], [kx + 3, 104]], '#342538', 1.3);
      // the stamp on the liar
      const stamp = seg(p, 0.7, 0.76);
      if (stamp > 0) {
        const s = 1 + 1.2 * (1 - out(stamp)); g.save(); g.globalAlpha = fade; g.translate(fx, 32); g.rotate(-0.25); g.scale(s, s);
        g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.lineWidth = 2.4; g.strokeStyle = '#e8483b'; g.stroke(); line(g, [[-6, -6], [6, 6]], '#e8483b', 2.4); line(g, [[6, -6], [-6, 6]], '#e8483b', 2.4); g.restore();
        sparks(g, fx, 32, seg(p, 0.74, 0.92), '#f7be69', 10, 20);
      }
      // In the game a bare tap on a suspect only inspects; the accusation is the stamp (bottom right) dragged onto them,
      // so the finger goes from the clock to the stamp, then carries it to the fox.
      const reach = ease(seg(p, 0.56, 0.63)), carry = ease(seg(p, 0.64, 0.7)), SX = 151, SY = 104;
      const ux = p < 0.64 ? kx + 4 + (SX + 2 - kx - 4) * reach : SX + 2 + (fx + 3 - SX - 2) * carry, uy = p < 0.64 ? 109 : 109 + (38 - 109) * carry;
      const held = p > 0.64 && p < 0.7, sx = held ? ux - 3 : SX, sy = held ? uy - 7 : SY;
      if (p < 0.7 || p > 0.9) { g.save(); g.globalAlpha = held ? 0.9 : 0.75; g.fillStyle = '#403047'; g.beginPath(); g.arc(sx, sy, 7, 0, TAU); g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#e8483b'; g.stroke(); g.fillStyle = '#987184'; g.fillRect(sx - 1.5, sy - 5, 3, 5); g.fillRect(sx - 4, sy, 8, 2.5); g.restore(); }
      finger(g, p < 0.56 ? kx + 4 : ux, p < 0.56 ? 109 : uy, (p > 0.08 && p < 0.5) || (p > 0.62 && p < 0.72), seg(p, 0, 0.08) * (1 - seg(p, 0.8, 0.9)));
    };
  },
  // A tap on the island: the borrowed child walks there, the candle burns down as they go, and the memory opens.
  borrowed() {
    const r = rand(41), grass = Array.from({ length: 22 }, () => [r() * 160, 60 + r() * 60, r()]);
    const walk = track([[70, 108], [70, 90], [92, 90], [92, 74], [106, 70]]);
    return (g, t) => {
      const P = 5, p = (t % P) / P, d = ease(seg(p, 0.16, 0.6)) * walk.total, open = seg(p, 0.6, 0.85), fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#1c2822'; g.fillRect(0, 0, 160, 120);
      g.strokeStyle = '#24332b'; g.lineWidth = 0.6; g.beginPath(); for (let x = 0; x <= 160; x += 16) { g.moveTo(x, 58); g.lineTo(x, 120); } for (let y = 58; y <= 120; y += 16) { g.moveTo(0, y); g.lineTo(160, y); } g.stroke();
      for (const [x, y, k] of grass) { g.fillStyle = k > 0.5 ? '#c79a5a' : '#3b5a3e'; g.fillRect(x, y, 1.6, 1.6); }
      g.fillStyle = '#101c34'; g.fillRect(0, 30, 160, 26);
      for (let i = 0; i < 5; i++) { const x = (i * 37 + t * 8) % 180 - 10; line(g, [[x, 38 + (i % 3) * 6], [x + 16, 38 + (i % 3) * 6]], '#2a3d63', 1.6); }
      g.fillStyle = '#5d6273'; for (const [x, y] of [[42, 72], [118, 96], [24, 104]]) { g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x - 5, y - 10); g.lineTo(x + 6, y - 10); g.lineTo(x + 10, y); g.fill(); }
      g.fillStyle = '#22342c'; for (const [x, y, rr] of [[8, 76, 10], [152, 80, 11], [148, 12, 10], [12, 12, 0]]) if (rr) circle(g, x, y, rr, '#22342c');
      // the memory: glows, then opens into a picture frame of light
      const mx = 112, my = 66, pulse = 0.5 + 0.5 * Math.sin(t * 4);
      if (open === 0) { g.globalAlpha = 0.25 + 0.2 * pulse; circle(g, mx, my, 12, '#e0b04a'); g.globalAlpha = 1; circle(g, mx, my, 7, '#3a3060'); g.lineWidth = 1.6; g.strokeStyle = '#e0b04a'; g.beginPath(); g.arc(mx, my, 7, 0, TAU); g.stroke(); circle(g, mx, my, 2.4, '#ffe9a8'); }
      else {
        const k = out(open) * fade; sparks(g, mx, my, open, '#ffe9a8', 12, 26);
        g.save(); g.globalAlpha = k; g.translate(mx, my - 22 * k); g.fillStyle = '#fff3dc'; g.fillRect(-14, -11, 28, 22); g.fillStyle = '#c39bff'; g.fillRect(-11, -8, 22, 12);
        circle(g, 0, -2, 4, '#ecbf93'); g.fillStyle = '#3a2a1a'; g.font = 'bold 7px Georgia, serif'; g.textAlign = 'center'; g.fillText('?', 0, 9.5); g.restore();
      }
      // the child, walking tile by tile
      const [cx, cy] = walk.at(d), step = d > 0 && d < walk.total ? Math.abs(Math.sin(d * 0.5)) * 1.6 : 0;
      g.fillStyle = '#6f7fd0'; g.fillRect(cx - 5, cy + 3 - step, 10, 7); circle(g, cx, cy - step, 5, '#ecbf93'); g.fillStyle = '#6b3f28'; g.beginPath(); g.moveTo(cx - 6, cy - 2 - step); g.quadraticCurveTo(cx, cy - 11 - step, cx + 6, cy - 2 - step); g.fill();
      // the candle burns while the island is in play
      const left = 1 - 0.45 * seg(p, 0.16, 0.6) * fade - 0.45 * (1 - fade);
      const h = 22 * left; g.fillStyle = '#fff3dc'; g.fillRect(8, 30 - h, 7, h); g.fillStyle = '#e0b04a'; g.fillRect(6, 29, 11, 3);
      const fl = 1 + 0.15 * Math.sin(t * 13); g.beginPath(); g.moveTo(11.5, 30 - h - 9 * fl); g.quadraticCurveTo(16, 30 - h - 3, 11.5, 30 - h - 1); g.quadraticCurveTo(7, 30 - h - 3, 11.5, 30 - h - 9 * fl); g.fillStyle = '#ffd34d'; g.fill();
      // the finger taps the spot by the memory, then lifts while the child walks
      finger(g, 104, 76, p > 0.08 && p < 0.16, seg(p, 0, 0.07) * (1 - seg(p, 0.2, 0.3)));
      if (p > 0.08 && p < 0.3) { g.globalAlpha = 1 - seg(p, 0.12, 0.3); g.beginPath(); g.arc(104, 72, 4 + 10 * seg(p, 0.08, 0.3), 0, TAU); g.strokeStyle = '#ffe9a8'; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1; }
    };
  },
  // The finger draws a route from the teller up through the painter, who turns the blue news red, to the listener
  // who wanted red. The news runs the route and arrives right.
  grapevine() {
    const route = track([[80, 104], [116, 72], [80, 44], [80, 16]]);
    const face = (g, x, y, r, body) => { circle(g, x, y + 1.5, r, '#00000033'); circle(g, x, y, r, body); circle(g, x - r * 0.35, y - 1, 1, '#2b1830'); circle(g, x + r * 0.35, y - 1, 1, '#2b1830'); g.beginPath(); g.arc(x, y + 1.5, r * 0.3, 0.2, Math.PI - 0.2); g.strokeStyle = '#2b1830'; g.lineWidth = 0.9; g.stroke(); };
    return (g, t) => {
      const P = 5.4, p = (t % P) / P, drawn = ease(seg(p, 0.08, 0.46)) * route.total, run = seg(p, 0.5, 0.82) * route.total, fade = 1 - seg(p, 0.92, 1);
      g.fillStyle = '#241a46'; g.fillRect(0, 0, 160, 120); g.globalAlpha = 0.55; g.fillStyle = '#4f3a5e'; g.fillRect(0, 0, 160, 120); g.globalAlpha = 1;
      g.fillStyle = '#2b2040'; for (const [x, y] of [[0, 30], [0, 74], [146, 52], [146, 96]]) { g.fillRect(x, y - 10, 14, 10); g.beginPath(); g.moveTo(x - 1, y - 10); g.lineTo(x + 7, y - 17); g.lineTo(x + 15, y - 10); g.fill(); }
      g.fillStyle = '#ecc074'; for (const [x, y] of [[4, 22], [4, 66], [152, 44], [152, 88]]) { g.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2 + x + y); g.fillRect(x, y, 4, 4); } g.globalAlpha = 1;
      for (const x of [30, 64, 96, 130]) { g.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3 + x); circle(g, x, 3, 2.5, '#ffb347'); } g.globalAlpha = 1;
      // the unused lane to the honest villager on the left, and the route being drawn
      g.setLineDash([3, 3]); line(g, [[80, 104], [44, 72]], '#b8947466', 2); g.setLineDash([]);
      line(g, [[80, 104], [116, 72], [80, 44], [80, 16]], '#b8947455', 2);
      if (drawn > 0) { g.beginPath(); g.moveTo(80, 104); let acc = 0; for (const [ax, ay, bx, by] of [[80, 104, 116, 72], [116, 72, 80, 44], [80, 44, 80, 16]]) { const L = Math.hypot(bx - ax, by - ay); if (acc + L <= drawn) g.lineTo(bx, by); else { const k = (drawn - acc) / L; g.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k); break; } acc += L; } g.strokeStyle = '#b89474'; g.lineWidth = 3.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = fade; g.stroke(); g.globalAlpha = 1; }
      face(g, 44, 72, 8, '#a8d99a'); face(g, 80, 44, 8, '#a8d99a');
      face(g, 116, 72, 8, '#f59bb0'); g.beginPath(); g.moveTo(108, 67); g.quadraticCurveTo(116, 58, 124, 67); g.fillStyle = '#e8483b'; g.fill();
      face(g, 80, 104, 9, '#f4a259'); face(g, 80, 16, 9, '#c58fd8');
      // what the listener wants
      g.fillStyle = '#fff4dc'; g.beginPath(); g.roundRect ? g.roundRect(96, 6, 18, 15, 6) : g.rect(96, 6, 18, 15); g.fill(); circle(g, 105, 13.5, 4, '#e8483b');
      // the news: blue until the painter, red after
      const arrived = run >= route.total;
      if (p > 0.5 && !arrived) { const [x, y] = route.at(run), red = run > 45; circle(g, x, y, 4.4, '#fff4dc'); circle(g, x, y, 3.4, red ? '#e8483b' : '#3f8ff0'); }
      else if (p <= 0.5) { circle(g, 96, 94, 4.4, '#fff4dc'); circle(g, 96, 94, 3.4, '#3f8ff0'); }
      if (arrived) { sparks(g, 80, 16, seg(p, 0.82, 0.95), '#ffd166', 12, 22); g.globalAlpha = fade; g.fillStyle = '#ffd166'; g.font = 'bold 11px Georgia, serif'; g.textAlign = 'center'; g.fillText('★', 80, 36 - 6 * seg(p, 0.82, 0.95)); g.globalAlpha = 1; }
      const [fx, fy] = route.at(drawn);
      finger(g, fx + 3, fy + 4, p > 0.08 && p < 0.46, seg(p, 0, 0.08) * (1 - seg(p, 0.46, 0.56)));
    };
  },
  // A customer waits with a loose bell. The finger turns the screw round; the dashed ring fills, the bell rings,
  // and a coin jumps up before the patience ring runs out.
  fixit() {
    return (g, t) => {
      const P = 4.6, p = (t % P) / P, turn = seg(p, 0.1, 0.55), done = seg(p, 0.55, 0.62), fade = 1 - seg(p, 0.92, 1);
      g.fillStyle = '#a06037'; g.fillRect(0, 0, 160, 120);
      g.strokeStyle = '#8f5330'; g.lineWidth = 1; g.beginPath(); for (const y of [52, 70, 88, 106]) { g.moveTo(0, y); g.lineTo(160, y); } g.stroke();
      g.fillStyle = '#e3a77f'; g.fillRect(0, 0, 160, 34); g.fillStyle = '#c98a62'; for (let x = 4; x < 160; x += 22) g.fillRect(x, 16, 12, 16);
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#fff1d6' : '#2f8f8a'; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 16, 0); g.lineTo(i * 16 + 16, 9); g.quadraticCurveTo(i * 16 + 8, 15, i * 16, 9); g.fill(); }
      g.fillStyle = '#6a3a1f'; g.fillRect(0, 34, 160, 4);
      // the customer and the patience ring
      const patience = 1 - 0.55 * seg(p, 0.05, 0.6) * (done ? 0 : 1) - (done ? 0.55 * seg(p, 0.05, 0.55) : 0);
      circle(g, 128, 30, 9, '#f6d3b3'); g.fillStyle = '#3a2216'; g.beginPath(); g.arc(128, 26, 9, Math.PI, 0); g.fill();
      circle(g, 124.5, 30, 1.1, '#3a2216'); circle(g, 131.5, 30, 1.1, '#3a2216');
      g.beginPath(); if (done) g.arc(128, 32.5, 3, 0.1, Math.PI - 0.1); else { g.moveTo(125, 34); g.lineTo(131, 34); } g.strokeStyle = '#3a2216'; g.lineWidth = 1; g.stroke();
      g.beginPath(); g.arc(128, 28, 12.5, -Math.PI / 2, -Math.PI / 2 + TAU * patience); g.strokeStyle = patience > 0.5 ? '#5fae5a' : '#d9a93e'; g.lineWidth = 2.4; g.stroke();
      // the bell, swinging once it is mended
      const ring = p > 0.6 ? 0.35 * Math.exp(-(p - 0.6) * P * 2.2) * Math.sin((p - 0.6) * P * 16) : 0;
      g.save(); g.translate(72, 46); g.rotate(ring);
      g.fillStyle = '#3a2216'; g.fillRect(-6, -2, 12, 6);
      g.beginPath(); g.moveTo(-24, 52); g.quadraticCurveTo(-24, 6, 0, 6); g.quadraticCurveTo(24, 6, 24, 52); g.closePath(); g.fillStyle = '#d9a93e'; g.fill(); g.lineWidth = 2.6; g.strokeStyle = '#3a2216'; g.lineJoin = 'round'; g.stroke();
      g.globalAlpha = 0.35; g.beginPath(); g.ellipse(-12, 24, 3, 12, 0.1, 0, TAU); g.fillStyle = '#fff1d6'; g.fill(); g.globalAlpha = 1;
      g.fillStyle = '#9c7420'; g.fillRect(-29, 50, 58, 7); g.strokeRect(-29, 50, 58, 7);
      // the dashed ring of progress round the screw
      g.setLineDash([3, 2.4]); g.beginPath(); g.arc(0, 32, 13, -Math.PI / 2, -Math.PI / 2 + TAU * turn); g.strokeStyle = '#fff1d6'; g.lineWidth = 1.8; g.stroke(); g.setLineDash([]);
      const slot = turn * TAU * 2.2 + 0.3; circle(g, 0, 32, 7.5, '#9aa3a8'); g.lineWidth = 1.8; g.strokeStyle = '#3a2216'; g.beginPath(); g.arc(0, 32, 7.5, 0, TAU); g.stroke();
      line(g, [[-Math.cos(slot) * 5.5, 32 - Math.sin(slot) * 5.5], [Math.cos(slot) * 5.5, 32 + Math.sin(slot) * 5.5]], '#3a2216', 1.8);
      g.restore();
      if (p > 0.58) { sparks(g, 72, 78, seg(p, 0.58, 0.8), '#fff1d6', 10, 30); const k = seg(p, 0.6, 0.88); g.globalAlpha = (1 - seg(p, 0.8, 0.9)) * fade; circle(g, 104, 60 - 22 * out(k), 5, '#d9a93e'); g.lineWidth = 1.2; g.strokeStyle = '#9c7420'; g.beginPath(); g.arc(104, 60 - 22 * out(k), 5, 0, TAU); g.stroke(); g.fillStyle = '#9c7420'; g.font = 'bold 6px Georgia, serif'; g.textAlign = 'center'; g.fillText('+', 104, 62 - 22 * out(k)); g.globalAlpha = 1; }
      // the finger goes round the screw
      const a = -Math.PI / 2 + turn * TAU * 2.2;
      finger(g, 72 + Math.cos(a) * 15, 78 + Math.sin(a) * 15, p > 0.1 && p < 0.55, seg(p, 0.02, 0.1) * (1 - seg(p, 0.55, 0.65)));
    };
  },
  // The finger leads the mother duck round the rock; every duckling swims exactly her line, and they reach the nest.
  ducklings() {
    const path = track([[80, 128], [80, 104], [60, 84], [58, 62], [70, 42], [80, 26]]), N = 4, GAP = 9;
    const r = rand(53), ripples = Array.from({ length: 9 }, () => [24 + r() * 112, r() * 120, 8 + r() * 8]);
    return (g, t) => {
      const P = 5.6, p = (t % P) / P, lead = 24 + ease(seg(p, 0.04, 0.72)) * (path.total - 24 + 1), home = seg(p, 0.72, 0.9), fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#85c6bd'; g.fillRect(0, 0, 160, 120);
      g.strokeStyle = '#a6d8d0'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); for (const [x, y, w] of ripples) { const yy = (y + t * 4) % 124 - 2; g.moveTo(x, yy); g.lineTo(x + w, yy); } g.stroke();
      g.fillStyle = '#9ccf7a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(18, 0); g.quadraticCurveTo(12, 60, 20, 120); g.lineTo(0, 120); g.fill(); g.beginPath(); g.moveTo(160, 0); g.lineTo(142, 0); g.quadraticCurveTo(148, 60, 140, 120); g.lineTo(160, 120); g.fill();
      g.fillStyle = '#add48d'; g.fillRect(0, 0, 3, 120); g.fillRect(157, 0, 3, 120);
      circle(g, 122, 76, 7, '#82c166'); circle(g, 122, 76, 2, '#f4b3c8'); circle(g, 34, 100, 6, '#82c166');
      circle(g, 80, 22, 15, '#b8935c'); circle(g, 80, 22, 9, '#e8d3a8'); g.beginPath(); g.arc(80, 22, 4, 0, TAU); g.strokeStyle = '#2f8f8a'; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); g.ellipse(84, 66, 9, 7, 0, 0, TAU); g.fillStyle = '#8b9a8a'; g.fill(); g.beginPath(); g.ellipse(82, 64, 4, 2.5, 0, 0, TAU); g.fillStyle = '#a3b0a2'; g.fill();
      // the line she swam, faint behind her
      g.globalAlpha = 0.6 * fade; g.setLineDash([2, 3]); g.beginPath(); for (let d = 24; d <= lead; d += 4) { const [x, y] = path.at(d); d === 24 ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = '#ffffff'; g.lineWidth = 1.1; g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      for (let k = N; k >= 1; k--) {
        const d = lead - k * GAP; if (d < 0) continue; const [x, y, a] = path.at(d), sink = home > 0 ? Math.min(1, home * 1.6 - (k - 1) * 0.1) : 0;
        if (sink >= 1) continue; const s = 1 - 0.5 * Math.max(0, sink);
        g.save(); g.translate(x, y + Math.sin(t * 6 + k) * 0.5); g.rotate(a + Math.PI / 2); g.scale(s, s); circle(g, 0, 0, 3, '#ffd84d'); circle(g, 0, -2.6, 2, '#ffd84d'); g.fillStyle = '#ff9a3c'; g.fillRect(-0.7, -5.4, 1.4, 1.4); g.restore();
      }
      const [mx, my, ma] = path.at(lead);
      g.save(); g.translate(mx, my); g.rotate(ma + Math.PI / 2);
      g.beginPath(); g.ellipse(0, 1, 5, 7.5, 0, 0, TAU); g.fillStyle = '#9a6b45'; g.fill(); g.beginPath(); g.ellipse(0, 3, 2.6, 3.6, 0, 0, TAU); g.fillStyle = '#3d6fd0'; g.fill();
      circle(g, 0, -7, 3.2, '#805737'); g.fillStyle = '#ff9a3c'; g.beginPath(); g.moveTo(-1, -10); g.lineTo(1, -10); g.lineTo(0, -12.5); g.fill(); g.restore();
      if (home > 0) { sparks(g, 80, 22, home, '#ffd84d', 12, 22); g.globalAlpha = fade * (1 - home * 0.5); g.fillStyle = '#e8483b'; g.font = '9px Georgia, serif'; g.textAlign = 'center'; g.fillText('♥', 80, 8 - 4 * home); g.globalAlpha = 1; }
      // the finger runs just ahead of her: where she is going
      const [fx, fy] = path.at(Math.min(path.total, lead + 16));
      finger(g, fx + 3, fy + 3, p > 0.04 && p < 0.72, seg(p, 0, 0.04) * (1 - seg(p, 0.72, 0.82)));
    };
  },
  // The finger taps by the window; the lamp glides there and the vine grows to it, leaf by leaf, until the window lights.
  vine() {
    const r = rand(41), stars = Array.from({ length: 10 }, () => [20 + r() * 120, 8 + r() * 40, r() * 9]);
    const from = [80, 98], ctl = [52, 60], to = [116, 38];
    const pts = Array.from({ length: 31 }, (_, i) => { const u = i / 30, v = 1 - u; return [v * v * from[0] + 2 * u * v * ctl[0] + u * u * to[0], v * v * from[1] + 2 * u * v * ctl[1] + u * u * to[1]]; });
    const L = lengthOf(pts);
    return (g, t) => {
      const P = 5.2, p = (t % P) / P, fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#262839'; g.fillRect(0, 0, 160, 120);
      const arch = () => { g.beginPath(); g.moveTo(14, 120); g.lineTo(14, 46); g.quadraticCurveTo(80, -12, 146, 46); g.lineTo(146, 120); g.closePath(); };
      arch(); g.fillStyle = '#54465d'; g.fill();
      g.save(); arch(); g.clip();
      g.fillStyle = '#9e6977'; g.globalAlpha = 0.55; g.fillRect(0, 74, 160, 46); g.globalAlpha = 1;
      for (const [x, y, k] of stars) { g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 2 + k); g.fillStyle = '#fff0bf'; g.fillRect(x, y, 1.1, 1.1); }
      g.globalAlpha = 1; g.beginPath(); g.moveTo(0, 92); g.quadraticCurveTo(50, 80, 90, 88); g.quadraticCurveTo(130, 94, 160, 84); g.lineTo(160, 120); g.lineTo(0, 120); g.fillStyle = '#3d5350'; g.fill();
      g.strokeStyle = 'rgba(38,40,57,.7)'; g.lineWidth = 1.4; g.beginPath(); for (const x of [47, 80, 113]) { g.moveTo(x, 0); g.lineTo(x, 120); } g.moveTo(0, 62); g.lineTo(160, 62); g.stroke();
      g.restore();
      arch(); g.strokeStyle = '#9b826c'; g.lineWidth = 2; g.stroke();
      // the window: lit when the vine reaches it
      const reach = seg(p, 0.7, 0.78) * fade;
      if (reach > 0) { const gr = g.createRadialGradient(120, 34, 1, 120, 34, 26); gr.addColorStop(0, `rgba(255,240,191,${0.8 * reach})`); gr.addColorStop(1, 'rgba(255,240,191,0)'); g.fillStyle = gr; g.fillRect(90, 6, 60, 56); }
      g.beginPath(); g.moveTo(114, 41); g.lineTo(114, 34); g.arc(120, 34, 6, Math.PI, 0); g.lineTo(126, 41); g.closePath(); g.fillStyle = reach > 0.5 ? '#ffe7a8' : '#e6c6ae'; g.fill(); g.strokeStyle = '#9b826c'; g.lineWidth = 1; g.stroke();
      // the lamp glides from its corner to where the finger tapped
      const move = ease(seg(p, 0.12, 0.3)) * fade, lx = 40 + (110 - 40) * move, ly = 34 + (44 - 34) * move;
      const glow = g.createRadialGradient(lx, ly, 1, lx, ly, 16); glow.addColorStop(0, 'rgba(255,240,191,.65)'); glow.addColorStop(1, 'rgba(255,240,191,0)'); g.fillStyle = glow; g.fillRect(lx - 16, ly - 16, 32, 32);
      circle(g, lx, ly, 3.2, '#fff0bf'); line(g, [[lx, ly - 3], [lx, ly - 8]], '#9b826c', 1);
      // the vine grows towards the lamp, then on to the window
      const d = (0.22 + 0.78 * ease(seg(p, 0.22, 0.74))) * L * (0.25 + 0.75 * fade);
      const grown = along(pts, d);
      line(g, grown, '#91ac78', 2.2);
      for (let s = 8, i = 0; s < d; s += 9, i++) { const [x, y] = along(pts, s).at(-1), [x2, y2] = along(pts, s + 1).at(-1); leaf(g, x, y, Math.atan2(y2 - y, x2 - x), i % 2 ? 1 : -1, clamp01((d - s) / 8), i % 3 ? '#6c9c70' : '#497e69'); }
      const [tx, ty] = grown.at(-1);
      if (reach > 0 && reach < 1) sparks(g, 120, 34, reach, '#fff0bf', 10, 18);
      if (p > 0.74 && fade > 0.5) { circle(g, tx - 6, ty + 6, 2.2, '#785a8a'); circle(g, tx - 3, ty + 8, 2.2, '#785a8a'); circle(g, tx - 5, ty + 10, 2.2, '#785a8a'); }
      g.beginPath(); g.moveTo(68, 100); g.lineTo(92, 100); g.lineTo(89, 114); g.lineTo(71, 114); g.closePath(); g.fillStyle = '#397575'; g.fill();
      g.fillStyle = '#e6c6ae'; for (const x of [74, 80, 86]) g.fillRect(x - 0.8, 106, 1.6, 1.6);
      g.fillStyle = '#2f3f3c'; g.fillRect(14, 114, 132, 6);
      finger(g, 112, 48, p > 0.08 && p < 0.16, seg(p, 0.0, 0.08) * (1 - seg(p, 0.18, 0.3)));
    };
  },
  // The finger drags the sheepdog up behind the flock; the sheep trot ahead of it through the lit gate into the fold.
  flock() {
    const r = rand(53), flock = Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4) * (3 + (i % 3) * 4), Math.sin(i * 2.4) * (2 + (i % 3) * 3.5), r() * TAU]);
    const pens = flock.map((_, i) => [54 + (i % 5) * 12 + (Math.floor(i / 5) % 2) * 6, 14 + Math.floor(i / 5) * 8]);
    return (g, t) => {
      const P = 5.6, p = (t % P) / P, fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#2f5446'; g.fillRect(0, 0, 160, 120);
      g.fillStyle = '#3a3352'; g.fillRect(0, 0, 160, 26); circle(g, 26, 11, 5, '#f3dfb4'); circle(g, 28.5, 9.5, 4.4, '#3a3352');
      g.beginPath(); g.moveTo(0, 26); for (const [x, y] of [[26, 14], [48, 24], [78, 10], [108, 22], [134, 12], [160, 26]]) g.lineTo(x, y); g.lineTo(160, 32); g.lineTo(0, 32); g.fillStyle = '#557568'; g.fill();
      g.fillStyle = '#35604f'; for (let y = 44; y < 120; y += 16) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(80, y - 6, 160, y); g.lineTo(160, y + 6); g.quadraticCurveTo(80, y, 0, y + 6); g.fill(); }
      g.fillStyle = '#24403a'; for (let y = 30; y < 120; y += 11) { g.beginPath(); g.moveTo(2, y + 12); g.lineTo(9, y); g.lineTo(16, y + 12); g.fill(); }
      g.beginPath(); g.moveTo(148, 120); g.bezierCurveTo(140, 90, 154, 62, 147, 32); g.lineTo(160, 30); g.lineTo(160, 120); g.fillStyle = '#485f70'; g.fill();
      // the fold: stone walls, a lit gate
      g.fillStyle = '#3f6a57'; g.fillRect(46, 8, 68, 20);
      line(g, [[72, 28], [46, 28], [46, 8], [114, 8], [114, 28], [88, 28]], '#8a8f86', 2.6);
      const lit = 0.6 + 0.4 * Math.sin(t * 3);
      for (const x of [72, 88]) { g.globalAlpha = 0.25 * lit; circle(g, x, 28, 6, '#e6b578'); g.globalAlpha = 1; circle(g, x, 28, 2, '#e6b578'); }
      // the flock walks up while the dog pushes; each sheep that passes the gate settles in the fold
      const drive = ease(seg(p, 0.14, 0.76)), cy = 84 - 66 * drive, cx = 80 + 10 * Math.sin(drive * Math.PI) * (1 - drive);
      let home = 0;
      g.save(); g.globalAlpha = fade * seg(p, 0, 0.08);
      flock.forEach(([ox, oy, ph], i) => {
        const y = cy + oy, x = cx + ox * (y < 40 ? Math.max(0.15, (y - 26) / 14) : 1);
        if (y < 30) { home++; const k = clamp01((30 - y) / 10), [px, py] = pens[i]; sheep(g, x + (px - x) * k, 26 + (py - 26) * k, 0.9); }
        else sheep(g, x + Math.sin(t * 6 + ph) * 0.5, y + Math.cos(t * 5 + ph) * 0.4);
      });
      g.restore();
      if (p > 0.76) { g.globalAlpha = fade; g.fillStyle = '#f3dfb4'; g.font = 'bold 10px Georgia, serif'; g.textAlign = 'center'; g.fillText(`${home} / ${flock.length}`, 136, 21); g.globalAlpha = 1; sparks(g, 80, 18, seg(p, 0.76, 0.92), '#e6b578', 10, 20); }
      const dy = Math.max(cy, 30) + 22, dx = cx;
      g.save(); g.globalAlpha = p > 0.86 ? fade : 1; g.beginPath(); g.ellipse(dx, dy, 3.4, 5.4, 0, 0, TAU); g.fillStyle = '#181f28'; g.fill(); circle(g, dx, dy - 5, 2.6, '#f3ebda'); circle(g, dx, dy - 6, 1.4, '#181f28'); g.restore();
      finger(g, dx + 8, dy + 10, p > 0.12 && p < 0.78, seg(p, 0.04, 0.12) * (1 - seg(p, 0.78, 0.88)));
    };
  },
  // The finger is held down and moves; the farmer follows it along the row, cutting wheat, then hauls the sheaves to the cart as the storm comes.
  harvest() {
    const tufts = Array.from({ length: 32 }, (_, k) => [27 + (k % 8) * 15, 30 + Math.floor(k / 8) * 15]);
    const path = [[78, 92], [24, 72], [134, 72], [134, 58], [24, 58], [50, 88], [78, 96]], L = lengthOf(path);
    const cutAt = tufts.map(([x, y]) => { let best = Infinity; for (let s = 0; s <= L; s += 1) { const [px, py] = along(path, s).at(-1); if (Math.hypot(px - x, py - (y - 4)) < 8) { best = s; break; } } return best; });
    return (g, t) => {
      const P = 6.4, p = (t % P) / P, fade = 1 - seg(p, 0.92, 1), d = ease(seg(p, 0.06, 0.84)) * L;
      g.fillStyle = '#86ad55'; g.fillRect(0, 0, 160, 120);
      g.fillStyle = '#9fd3ef'; g.fillRect(6, 3, 148, 7);
      const storm = 30 + 90 * seg(p, 0, 0.9); g.fillStyle = '#5b6476'; g.fillRect(6, 3, storm, 7); circle(g, 6 + storm, 6.5, 4.6, '#5b6476'); circle(g, 150, 6.5, 2.6, '#f0c24f');
      g.fillStyle = '#b08850'; g.fillRect(18, 16, 124, 66);
      let carried = 0;
      tufts.forEach(([x, y], i) => {
        if (d >= cutAt[i] && fade > 0.02) { carried++; g.fillStyle = '#d8b672'; g.fillRect(x - 5, y - 2, 10, 3); return; }
        const sw = Math.sin(t * 2.4 + x * 0.2) * 0.8;
        g.strokeStyle = '#f0c24f'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath();
        g.moveTo(x, y); g.lineTo(x + sw, y - 10); g.moveTo(x - 3, y); g.lineTo(x - 4 + sw, y - 9); g.moveTo(x + 3, y); g.lineTo(x + 4 + sw, y - 9); g.stroke();
        circle(g, x + sw, y - 10, 1.4, '#d9a63a');
      });
      // the cart, with the sheaves already in
      g.fillStyle = '#9a6a3a'; g.fillRect(50, 92, 52, 20); g.strokeStyle = '#5f3d1f'; g.lineWidth = 1.4; g.strokeRect(50, 92, 52, 20); line(g, [[102, 104], [124, 110]], '#5f3d1f', 2.4);
      const loaded = p > 0.8 ? Math.min(6, Math.ceil(carried / 3)) : 1;
      for (let i = 0; i < loaded; i++) { g.fillStyle = '#f0c24f'; g.fillRect(55 + (i % 3) * 15, 99 - Math.floor(i / 3) * 5, 13, 5); }
      const [fx, fy] = along(path, d).at(-1);
      if (carried && p < 0.84) { g.fillStyle = '#f0c24f'; g.fillRect(fx - 7, fy - 12, 14, 4); }
      circle(g, fx, fy, 5.6, '#3f6fc0'); circle(g, fx, fy - 1, 4.6, '#f0d070'); g.lineWidth = 0.8; g.strokeStyle = '#c49a3a'; g.stroke();
      const swing = Math.sin(t * 14) * 0.6; g.beginPath(); g.arc(fx + 4, fy, 6, -1.2 + swing, 0.2 + swing); g.strokeStyle = '#eef0f6'; g.lineWidth = 1.4; g.stroke();
      if (p > 0.84 && p < 0.9) { g.fillStyle = '#5b6476'; for (let i = 0; i < 12; i++) g.fillRect((i * 37 + t * 60) % 160, (i * 23 + t * 140) % 120, 1, 4); }
      finger(g, fx + 10, fy + 10, p > 0.06 && p < 0.84, seg(p, 0, 0.06) * (1 - seg(p, 0.84, 0.92)));
    };
  },
  // The finger pulls back from the flower and lets go; the seed arcs over to the glowing patch, and a new flower opens there.
  sling() {
    const r = rand(61), motes = Array.from({ length: 10 }, () => [r() * 160, r() * 120, r() * TAU]);
    const flower = (g, x, y, k, bend = 0) => {
      if (k <= 0) return;
      line(g, [[x, y + 14 * k], [x + bend, y]], '#557d62', 1.6);
      g.save(); g.translate(x + bend, y); g.scale(k, k);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; line(g, [[0, 0], [Math.cos(a) * 5.4, Math.sin(a) * 5.4]], '#fffbed', 1.4); }
      circle(g, 0, 0, 2.2, '#785469'); g.restore();
    };
    return (g, t) => {
      const P = 4.8, p = (t % P) / P, fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#e9eedd'; g.fillRect(0, 0, 160, 120); circle(g, 118, 22, 18, '#f3f1d6');
      g.fillStyle = '#ffffffb0'; for (const [x, y, ph] of motes) g.fillRect((x + t * 4) % 160, y + Math.sin(t + ph) * 3, 1.2, 1.2);
      const bloom = out(seg(p, 0.62, 0.74)) * fade;
      g.globalAlpha = (0.45 + 0.25 * Math.sin(t * 4)) * (1 - bloom); g.beginPath(); g.ellipse(120, 56, 30, 6, 0, 0, TAU); g.fillStyle = '#f2df9a'; g.fill(); g.globalAlpha = 1;
      for (const [x, w] of [[92, 56], [12, 44]]) { const y = x > 50 ? 54 : 90; g.fillStyle = '#9b6e4a'; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, 7, 3.5) : g.rect(x, y, w, 7); g.fill(); line(g, [[x + 1, y], [x + w - 1, y]], '#7b9b65', 1.6); }
      // pull back from the flower, the dotted arc shows the throw, release
      const pull = ease(seg(p, 0.08, 0.36)), released = p > 0.38, fx = 34 - 16 * pull, fy = 76 + 22 * pull;
      const sx = 34, sy = 76, tx = 118, ty = 52, H = 30 + 6 * pull;
      const at = u => [sx + (tx - sx) * u, sy + (ty - sy) * u - H * 4 * u * (1 - u)];
      if (!released && pull > 0.05) { g.fillStyle = '#446e5d'; for (let u = 0.06; u < 0.55 * pull + 0.1; u += 0.07) { const [x, y] = at(u); circle(g, x, y, 0.9, '#446e5d'); } line(g, [[sx, sy], [fx, fy]], '#446e5dAA', 1); }
      flower(g, 34, 76, 1, released ? Math.sin((p - 0.38) * 40) * 3 * (1 - seg(p, 0.38, 0.5)) : -pull * 4);
      const fly = seg(p, 0.38, 0.62);
      if (released && fly < 1) { const [x, y] = at(ease(fly)); circle(g, x, y, 1.8, '#785469'); line(g, [[x, y], [x - 2, y - 2.6]], '#fffbed', 1); line(g, [[x, y], [x + 2, y - 2.6]], '#fffbed', 1); }
      flower(g, 120, 40, bloom, 0);
      sparks(g, 120, 46, seg(p, 0.62, 0.82), '#e7b96a', 10, 20);
      finger(g, released ? 18 : fx, released ? 98 : fy, p > 0.08 && p < 0.38, seg(p, 0, 0.08) * (1 - seg(p, 0.4, 0.5)));
    };
  },
  // Two thumbs, one phone: each player taps on their own half; the faster one pulls the ribbon over their line and wins the duel.
  // 2026-12-02. Two Advisors: a card of the day between the two lights. The finger drags it to the warm light, which
  // flares; the card goes, and a tree grows in the village below.
  advisors() {
    const houses = [[52, 112, 6], [68, 112, 7], [86, 112, 6]];
    const glow = (g, x, y, r, halo, core, k) => { g.globalAlpha = 0.18 + 0.3 * k; circle(g, x, y, r * (1 + 0.5 * k), halo); g.globalAlpha = 1; circle(g, x, y, 4.6 + k, core); };
    return (g, t) => {
      const P = 5.6, p = (t % P) / P, drag = ease(seg(p, 0.14, 0.44)), go = seg(p, 0.44, 0.56), grow = out(seg(p, 0.56, 0.8)), fade = 1 - seg(p, 0.92, 1);
      g.fillStyle = '#2b1f45'; g.fillRect(0, 0, 160, 120); g.globalAlpha = 0.3; g.fillStyle = '#c98a86'; g.fillRect(0, 44, 160, 34); g.globalAlpha = 1;
      g.fillStyle = '#3a2a55'; g.beginPath(); g.moveTo(0, 80); g.quadraticCurveTo(40, 60, 80, 74); g.quadraticCurveTo(120, 82, 160, 66); g.lineTo(160, 120); g.lineTo(0, 120); g.fill();
      g.fillStyle = '#22183a'; g.beginPath(); g.moveTo(0, 100); g.quadraticCurveTo(50, 92, 100, 98); g.quadraticCurveTo(130, 100, 160, 96); g.lineTo(160, 120); g.lineTo(0, 120); g.fill();
      // the lights: the warm one answers the drag, the cool one dims
      glow(g, 24, 78, 11, '#8fb8ff', '#d6e4ff', 0.2 * (1 - drag) + 0.1 * Math.sin(t * 2));
      glow(g, 136, 78, 12, '#ffb347', '#ffe1a0', Math.max(drag, 1 - go * 1.2) * 0.8 * (go > 0 ? 1 - go : 1) + 0.15 * Math.sin(t * 3) + 0.15);
      if (go > 0 && go < 1) sparks(g, 136, 78, go, '#ffe1a0', 12, 20);
      // the village, and the tree the choice plants
      for (const [x, y, w] of houses) { g.fillStyle = '#5d4466'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 8); g.lineTo(x + w, y - 13); g.lineTo(x + 2 * w, y - 8); g.lineTo(x + 2 * w, y); g.fill(); g.fillStyle = '#ffd27a'; g.fillRect(x + w - 1, y - 6, 2, 2); }
      if (grow > 0) { line(g, [[112, 112], [112, 112 - 9 * grow]], '#6b4a3a', 1.6); circle(g, 112, 112 - 10 * grow, 6 * grow, '#5f9a5a'); circle(g, 114, 111 - 11 * grow, 1.3 * grow, '#f2a05a'); }
      // the card: in from the top, then dragged right, tilting, and away
      const enter = out(seg(p, 0, 0.1)), dx = 40 * drag + 90 * go * go, rot = 0.28 * drag + 0.3 * go;
      if (go < 1) {
        g.save(); g.globalAlpha = enter * (1 - go) * fade; g.translate(80 + dx, 39 + 8 * (1 - enter)); g.rotate(rot);
        g.beginPath(); g.roundRect ? g.roundRect(-32, -31, 64, 62, 6) : g.rect(-32, -31, 64, 62); g.fillStyle = '#3d2f5c'; g.fill(); g.strokeStyle = '#e9d4c4'; g.lineWidth = 1.4; g.stroke();
        g.fillStyle = '#7c5a7e'; g.fillRect(-28, -27, 56, 36); circle(g, 6, 5, 9, '#e7a07a'); g.fillStyle = '#3d2f5c'; g.fillRect(-28, 5, 56, 4);
        g.fillStyle = '#6b4a3a'; g.fillRect(-22, -17, 3, 22); g.fillRect(-8, -17, 3, 22); g.fillRect(-22, -12, 17, 2.4); g.fillRect(-22, -4, 17, 2.4);
        circle(g, 14, -11, 4.6, '#f0c9a8'); g.fillStyle = '#4b3f6b'; g.beginPath(); g.moveTo(6, 5); g.quadraticCurveTo(6, -7, 14, -7); g.quadraticCurveTo(22, -7, 22, 5); g.fill();
        g.globalAlpha *= 0.75; line(g, [[-20, 18], [20, 18]], '#e9d4c4', 2); line(g, [[-14, 24], [14, 24]], '#e9d4c4', 2);
        g.restore();
      }
      finger(g, 84 + dx * 0.95, 46 + 2 * drag, p > 0.14 && p < 0.44, seg(p, 0.06, 0.14) * (1 - seg(p, 0.44, 0.52)));
    };
  },
  // Body Defence: bacteria come down the lane from the gut. The finger opens a pool of eater cells in an empty niche;
  // a cell reaches out and eats one, it leaves a protein drop, and the collector carries the drop home.
  defence() {
    const lane = track([[60, 14], [60, 48], [40, 72], [40, 122]]), NICHE = [84, 56], STOP = 36.5;
    const bug = (g, x, y, a, k = 1) => { if (k <= 0) return; g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); g.scale(k, k); g.beginPath(); g.roundRect ? g.roundRect(-3, -5.5, 6, 11, 3) : g.rect(-3, -5.5, 6, 11); g.fillStyle = '#8fdc6a'; g.fill(); g.strokeStyle = '#3f7a2e'; g.lineWidth = 1; g.stroke(); g.restore(); };
    const host = (g, x, y, r) => { circle(g, x, y, r, '#e7a09a'); circle(g, x, y, r * 0.38, '#9a4a52'); };
    return (g, t) => {
      const P = 5.6, p = (t % P) / P, open = out(seg(p, 0.22, 0.32)), eat = seg(p, 0.48, 0.58), fetch = seg(p, 0.6, 0.76), back = seg(p, 0.78, 0.92), fade = 1 - seg(p, 0.93, 1);
      g.fillStyle = '#3b1d2c'; g.fillRect(0, 0, 160, 120);
      for (const [x, y, r] of [[20, 40, 9], [134, 60, 11], [104, 104, 8], [10, 92, 7]]) circle(g, x, y, r, '#4a2434');
      g.fillStyle = '#1d3a44'; g.fillRect(0, 0, 160, 20);
      g.fillStyle = '#e8908f'; g.beginPath(); g.moveTo(0, 18); for (let x = 0; x < 160; x += 10) { const w = 1.2 * Math.sin(t * 2 + x * 0.3); g.lineTo(x, 22); g.quadraticCurveTo(x + 5, 11 + w, x + 10, 22); } g.lineTo(160, 18); g.lineTo(0, 18); g.fill();
      line(g, [[60, 14], [60, 48], [40, 72], [40, 120]], '#7a3a52', 17); line(g, [[60, 14], [60, 48], [40, 72], [40, 120]], '#2a1220', 13);
      g.setLineDash([3, 4]); g.lineDashOffset = -t * 8; line(g, [[60, 18], [60, 48], [40, 72], [40, 120]], '#7a3a52', 1); g.setLineDash([]); g.lineDashOffset = 0;
      g.fillStyle = '#8a2444'; g.fillRect(0, 112, 160, 8);
      host(g, 124, 34, 6.4); host(g, 20, 66, 5.6);
      // the empty niches; the tapped one fills with eater cells
      g.setLineDash([3, 2.4]); for (const [x, y, r] of [[112, 84, 10], [NICHE[0], NICHE[1], 11]]) { circle(g, x, y, r, '#4a2434'); g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = '#c9a98a'; g.lineWidth = 1.2; g.stroke(); } g.setLineDash([]);
      const cells = [[-4, -3], [4, -4], [0, 4]];
      if (open > 0) for (const [cx, cy] of cells) { const wob = 0.25 * Math.sin(t * 4 + cx); circle(g, NICHE[0] + cx * open, NICHE[1] + cy * open, (3.6 + wob) * open, '#f6ecdc'); circle(g, NICHE[0] + cx * open, NICHE[1] + cy * open, 1.2 * open, '#c9a98a'); }
      // one bacterium walks down to the niche and is eaten; another follows far behind
      const d = STOP * seg(p, 0.02, 0.48), [bx, by, ba] = lane.at(d);
      if (eat < 1) {
        if (eat > 0) { g.globalAlpha = 1 - eat * 0.5; line(g, [[NICHE[0] - 4, NICHE[1] - 3], [bx + (NICHE[0] - 4 - bx) * eat * 0.6, by + (NICHE[1] - 3 - by) * eat * 0.6]], '#f6ecdc', 3); g.globalAlpha = 1; }
        bug(g, bx + (NICHE[0] - bx) * eat * 0.7, by + (NICHE[1] - by) * eat * 0.7, ba, 1 - eat);
      }
      const [b2x, b2y, b2a] = lane.at((t * 9) % 30); bug(g, b2x, b2y, b2a, 0.85 * fade);
      // the protein drop, and the collector that takes it home
      const home = [40, 104], drop = [66, 50], col = fetch < 1 ? [home[0] + (drop[0] - home[0]) * ease(fetch), home[1] + (drop[1] - home[1]) * ease(fetch)] : [drop[0] + (home[0] - drop[0]) * ease(back), drop[1] + (home[1] - drop[1]) * ease(back)];
      if (eat >= 1 && fetch < 1) circle(g, drop[0], drop[1], 2.6 + 0.4 * Math.sin(t * 6), '#ffb347');
      g.globalAlpha = 0.45; circle(g, home[0], home[1], 6.4 + 0.8 * Math.sin(t * 3), '#ffd98a'); g.globalAlpha = 1;
      circle(g, col[0], col[1], 4, '#ffd45a'); g.beginPath(); g.arc(col[0], col[1], 4, 0, TAU); g.strokeStyle = '#c08a1e'; g.lineWidth = 1; g.stroke();
      if (fetch >= 1 && back < 1) circle(g, col[0] + 3, col[1] - 3, 2.2, '#ffb347');
      if (back >= 1) sparks(g, home[0], home[1], seg(p, 0.92, 0.99), '#ffd45a', 10, 16);
      finger(g, NICHE[0] + 3, NICHE[1] + 4, p > 0.2 && p < 0.26, seg(p, 0.08, 0.16) * (1 - seg(p, 0.28, 0.36)));
    };
  },
  // Know Each Other: the first player picks an answer in secret, the card turns as the phone is handed over, the second
  // player guesses the same one, and both bubbles jump.
  pair() {
    const TILES = [[34, 38, '#c9e8d6'], [82, 38, '#ffd3b8'], [34, 74, '#d8d2f5'], [82, 74, '#ffe1a6']], INK = '#4a2338';
    const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
    const heart = (g, x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-9, 0, -9, -7, -4, -7); g.bezierCurveTo(-2, -7, 0, -5, 0, -3); g.bezierCurveTo(0, -5, 2, -7, 4, -7); g.bezierCurveTo(9, -7, 9, 0, 0, 6); g.fillStyle = '#fff4ee'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.lineJoin = 'round'; g.stroke(); g.restore(); };
    const icons = (g, pulse) => {
      g.lineWidth = 1.8; g.strokeStyle = INK; g.lineCap = 'round';
      g.beginPath(); g.arc(56, 54, 7, 0, TAU); g.moveTo(52, 50); g.lineTo(60, 58); g.moveTo(60, 50); g.lineTo(52, 58); g.stroke();
      g.beginPath(); g.arc(56, 90, 7, 0, TAU); g.stroke(); g.beginPath(); g.arc(56, 90, 3.5, 0.3, Math.PI - 0.3); g.stroke(); circle(g, 53.5, 88, 0.9, INK); circle(g, 58.5, 88, 0.9, INK);
      g.beginPath(); g.arc(104, 90, 7, 0, TAU); g.stroke(); g.beginPath(); g.arc(104, 88, 2.5, Math.PI, 0.4); g.lineTo(104, 91.5); g.stroke(); circle(g, 104, 94.5, 0.9, INK);
      heart(g, 104, 55, 1 + 0.12 * pulse);
    };
    return (g, t) => {
      const P = 6, p = (t % P) / P, tap1 = p > 0.16 && p < 0.22, chosen = p > 0.18 && p < 0.36, turn = seg(p, 0.36, 0.52), tap2 = p > 0.62 && p < 0.68, match = seg(p, 0.66, 0.9), fade = 1 - seg(p, 0.93, 1);
      g.fillStyle = '#ffd8c4'; g.fillRect(0, 0, 160, 120);
      g.globalAlpha = 0.3; circle(g, 18 + 3 * Math.sin(t * 0.7), 16, 16, '#fff'); circle(g, 148, 100 + 3 * Math.cos(t * 0.6), 24, '#fff'); circle(g, 14, 104, 8, '#fff'); g.globalAlpha = 1;
      // the card turns about its middle while the phone changes hands; the second player sees the same four answers
      const sx = Math.max(0.04, Math.abs(Math.cos(turn * Math.PI)));
      g.save(); g.translate(80, 60); g.scale(sx, 1); g.translate(-80, -60);
      rr(g, 26, 8, 108, 104, 10); g.fillStyle = '#fffaf3'; g.fill();
      const hop = match > 0 && match < 1 ? Math.abs(Math.sin(match * Math.PI * 3)) * 4 * (1 - match) : 0;
      for (const [x, dir, c] of [[72, -1, '#ff6f61'], [88, 1, '#ffb347']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, 22 - hop, 11, 8.5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x + dir * -6, 28 - hop); g.lineTo(x + dir * -10, 35 - hop); g.lineTo(x + dir * -1, 31 - hop); g.fill(); }
      if (turn > 0.3 && turn < 0.7) { rr(g, 72, 44, 16, 26, 4); g.fillStyle = '#ffe1a6'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); }
      else {
        for (const [x, y, c] of TILES) { rr(g, x, y, 44, 32, 7); g.fillStyle = c; g.fill(); }
        if (chosen || match > 0) { rr(g, 81, 37, 46, 34, 8); g.strokeStyle = match > 0 ? '#ff6f61' : INK; g.lineWidth = 2.4; g.stroke(); }
        icons(g, match > 0 ? Math.sin(match * Math.PI) : 0);
      }
      g.restore();
      if (match > 0) { sparks(g, 80, 22, match, '#ff6f61', 12, 26); g.globalAlpha = fade * seg(p, 0.68, 0.74); circle(g, 80, 22, 7, '#fffaf3'); g.strokeStyle = '#2f8f5a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(76.5, 22); g.lineTo(79, 25); g.lineTo(84, 18.5); g.stroke(); g.globalAlpha = 1; }
      // the first finger comes from below, the second (the other player, holding the phone the other way) from above
      finger(g, 108, 60, tap1, seg(p, 0.06, 0.14) * (1 - seg(p, 0.24, 0.32)));
      finger(g, 108, 58, tap2, seg(p, 0.54, 0.6) * (1 - seg(p, 0.7, 0.78)));
    };
  },
  // Intern to CEO: the finger slides the contact gauge to its mark, the lamp lights, and the first light rises to the
  // first of three planets.
  intern() {
    const INK = '#23302b', RUST = '#c4623a', SAGE = '#7a9a86';
    return (g, t) => {
      const P = 5.4, p = (t % P) / P, slide = ease(seg(p, 0.1, 0.42)), lit = seg(p, 0.46, 0.54), fly = seg(p, 0.58, 0.84), fade = 1 - seg(p, 0.92, 1);
      g.fillStyle = '#efe5cf'; g.fillRect(0, 0, 160, 120);
      line(g, [[10, 16], [36, 16]], '#cdbf9f', 1); line(g, [[10, 20], [28, 20]], '#cdbf9f', 1);
      // the window, and the night sky with three planets in it once the lamp is lit
      g.fillStyle = SAGE; g.fillRect(12, 28, 30, 30); g.fillStyle = '#4f6b5c'; g.beginPath(); g.moveTo(14, 56); g.lineTo(22, 47); g.lineTo(28, 52); g.lineTo(34, 44); g.lineTo(40, 56); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.4; g.strokeRect(12, 28, 30, 30); line(g, [[27, 28], [27, 58]], INK, 2, 'butt'); line(g, [[12, 43], [42, 43]], INK, 2, 'butt');
      g.fillStyle = '#f7f0de'; g.fillRect(120, 28, 26, 30); g.lineWidth = 1.8; g.strokeRect(120, 28, 26, 30);
      for (const [y, w] of [[36, 16], [41, 12], [46, 14]]) line(g, [[125, y], [125 + w * (y === 46 ? 0.4 + 0.6 * seg(p, 0.86, 0.9) : 1), y]], SAGE, 1.6);
      const planets = [[112, 10, 3.2], [132, 8, 2.6], [148, 14, 2.2]];
      planets.forEach(([x, y, r], i) => { circle(g, x, y, r, i === 0 && fly >= 1 ? '#f2b84b' : '#cdbf9f'); g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); });
      if (fly >= 1) sparks(g, 112, 10, seg(p, 0.84, 0.94), '#f2b84b', 8, 12);
      // the desk and the lamp
      g.fillStyle = '#d9c9a4'; g.fillRect(0, 78, 160, 42); line(g, [[0, 78], [160, 78]], INK, 2, 'butt');
      if (lit > 0) { g.save(); g.globalAlpha = 0.35 * lit * fade + 0.05 * Math.sin(t * 5) * lit; g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(80, 36); g.lineTo(52, 80); g.lineTo(124, 80); g.lineTo(94, 38); g.fill(); g.restore(); }
      g.fillStyle = RUST; g.beginPath(); g.moveTo(50, 80); g.lineTo(122, 80); g.quadraticCurveTo(127, 80, 127, 85); g.lineTo(45, 85); g.quadraticCurveTo(45, 80, 50, 80); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
      line(g, [[86, 74], [72, 48], [88, 30]], INK, 3.4); circle(g, 72, 48, 3.4, RUST);
      g.beginPath(); g.ellipse(86, 76, 18, 6, 0, 0, TAU); g.fillStyle = SAGE; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.moveTo(76, 16); g.lineTo(104, 22); g.lineTo(98, 38); g.lineTo(70, 32); g.closePath(); g.fillStyle = RUST; g.fill(); g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
      if (lit > 0) { g.globalAlpha = 0.5 * lit; circle(g, 85, 37, 9, '#ffe9a8'); g.globalAlpha = 1; }
      circle(g, 85, 37, 4, lit > 0.5 ? '#fff3c4' : '#f4e6c8'); g.beginPath(); g.arc(85, 37, 4, 0, TAU); g.lineWidth = 1.4; g.stroke();
      if (lit > 0 && lit < 1) sparks(g, 85, 37, lit, '#f2b84b', 10, 16);
      // the first light, on its way up
      if (fly > 0 && fly < 1) { const k = ease(fly), x = 85 + (112 - 85) * k, y = 37 + (10 - 37) * k - 14 * Math.sin(k * Math.PI); g.setLineDash([2, 3]); line(g, [[85, 37], [x, y]], '#c4623a88', 1); g.setLineDash([]); circle(g, x, y, 2.4, '#f2b84b'); }
      // the gauge: the contact's bend, to the mark
      g.beginPath(); g.roundRect ? g.roundRect(36, 103, 88, 6, 3) : g.rect(36, 103, 88, 6); g.fillStyle = '#cdbf9f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
      const kx = 58 + (104 - 58) * slide, on = slide >= 1;
      line(g, [[104, 99], [104, 113]], on ? '#5f9a5a' : RUST, 2, 'butt');
      circle(g, kx, 106, 4.6, INK);
      finger(g, kx + 2, 110, p > 0.1 && p < 0.42, seg(p, 0.02, 0.1) * (1 - seg(p, 0.42, 0.5)));
    };
  },
  duel() {
    const r = rand(71), stars = Array.from({ length: 8 }, () => [r() * 160, r() * 120, r() * TAU]);
    return (g, t) => {
      const P = 4.2, p = (t % P) / P, fade = 1 - seg(p, 0.9, 1);
      g.fillStyle = '#211a33'; g.fillRect(0, 0, 160, 120);
      for (const [x, y, ph] of stars) { g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 2 + ph); g.fillStyle = '#f7e6c4'; g.fillRect(x, y, 1, 1); }
      g.globalAlpha = 1; g.beginPath(); g.roundRect ? g.roundRect(10, 4, 140, 112, 12) : g.rect(10, 4, 140, 112); g.fillStyle = '#2d4a35'; g.fill(); g.strokeStyle = '#f7e6c4'; g.lineWidth = 1.4; g.stroke();
      // the bottom thumb taps faster than the top one: the rope drifts down, with a tug on every tap
      const tapB = (p * 16) % 1 < 0.42 && p > 0.06 && p < 0.7, tapT = (p * 10 + 0.3) % 1 < 0.42 && p > 0.06 && p < 0.7;
      const won = seg(p, 0.7, 0.74), off = (26 * ease(seg(p, 0.06, 0.72)) + (tapB ? 1.4 : 0) - (tapT ? 1.2 : 0)) * fade;
      g.setLineDash([4, 3]); line(g, [[20, 34], [140, 34]], '#58d0c4', 1.4, 'butt'); line(g, [[20, 86], [140, 86]], won > 0 ? '#ffb48f' : '#ff8a5c', 1.4 + won, 'butt'); g.setLineDash([]);
      line(g, [[80, 8 + off], [80, 112]], '#d9b77a', 3, 'butt');
      g.setLineDash([1.5, 4]); g.lineDashOffset = -off; line(g, [[80, 8 + off], [80, 112]], '#a88a52', 3, 'butt'); g.setLineDash([]); g.lineDashOffset = 0;
      const ry = 60 + off; g.fillStyle = '#ff6b8a'; g.beginPath(); g.moveTo(72, ry - 4); g.lineTo(80, ry); g.lineTo(72, ry + 4); g.moveTo(88, ry - 4); g.lineTo(80, ry); g.lineTo(88, ry + 4); g.fill(); circle(g, 80, ry, 2.4, '#ff6b8a');
      beetle(g, 80, 18 + off * 0.5, '#58d0c4', '#2a8f86', true);
      const hop = won > 0 && p < 0.9 ? Math.abs(Math.sin((p - 0.72) * 30)) * 3 : 0;
      beetle(g, 80, 102 - hop, '#ff8a5c', '#c9502a', false);
      const pts = won > 0 ? 3 : 2;
      for (let i = 0; i < 3; i++) { circle(g, 24 + i * 7, 60, 2, i < 1 ? '#58d0c4' : '#58d0c455'); circle(g, 122 + i * 7, 60, 2, i < pts ? '#ff8a5c' : '#ff8a5c55'); }
      sparks(g, 80, 86, seg(p, 0.72, 0.9), '#ffd166', 12, 24);
      const a = seg(p, 0, 0.06) * (1 - seg(p, 0.72, 0.8));
      finger(g, 120, 96, tapB, a); finger(g, 40, 24, tapT, a);
    };
  },
};
