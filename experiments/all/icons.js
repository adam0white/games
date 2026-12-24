// Square art for small game controls and stickers. Keep the subject inside the
// central 42-unit circle so a round sticker can use the same image.
const tile = (color, subject) => `<rect width="48" height="48" fill="${color}"/>${subject}`;

export const ICONS = {
  // MAIN
  // The boat carries the flame.
  lantern: tile('#192e46', `
    <path fill="#ffb347" d="M23 29c-8 0-10-8-4-13 0 3 3 4 3 1 0-4 3-6 6-9-1 7 4 9 4 14 0 4-4 7-9 7z"/>
    <path fill="#ffebbd" d="M23 28c-4-1-3-5 2-9-1 4 4 6 0 9z"/>
    <path fill="#9ad1c4" d="M6 28q17 7 36-1l-6 9q-12 6-24 0z"/>
    <path fill="#528d8e" d="M12 36q12 2 26-3l-2 3q-12 6-24 0z"/>`),
  'ant-promotion': tile('#3d263d', `
    <g transform="rotate(33 24 24)">
      <path d="M16 9l5 5m11-5-5 5M13 17v5l9 3 4 4 9-7v-5M13 31l7-4h8l7 4m-20 5 6-5h6l6 5" fill="none" stroke="#fa94ad" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="24" cy="34" rx="7" ry="8" fill="#f57896"/>
      <ellipse cx="24" cy="24" rx="4.5" ry="6" fill="#f57896"/>
      <ellipse cx="24" cy="16" rx="7" ry="5" fill="#ffd0d5"/>
    </g>`),
  // The strawberry is one of the first ingredients the tray catches.
  kitchen: tile('#45302b', `
    <path fill="#f3786b" d="M24 16c9-7 18 0 14 9-3 8-10 15-14 15S12 33 9 25c-4-9 5-16 15-9z"/>
    <path fill="#be4d53" d="M36 17c7 7-6 23-12 23-3 0-6-3-9-6 9 5 18-4 21-17z"/>
    <path fill="#9ad1c4" d="M12 13l8 1-1-6 7 5 7-4-1 6 6 1-8 5-6-3-7 2z"/>
    <path d="M16 24l1.5 2M25 24l-.5 2.5M21 31l1.5 2M32 27l-1 2" stroke="#ffe0b1" stroke-width="2.8" stroke-linecap="round"/>`),
  haul: tile('#293357', `
    <path d="M9 14q0-5 5-5h13q-1 5 4 7 0 6 8 6v11q0 5-5 5H14q-5 0-5-5z" fill="#c58446"/>
    <path d="M9 14q0-5 5-5h13q-1 5 4 7 0 6 8 6v7q0 5-5 5H14q-5 0-5-5z" fill="#ffcf84"/>
    <path d="M16 17h.1m7-.1h.1M16 26h.1m7 0h.1m7 0h.1" stroke="#a25e40" stroke-width="3.5" stroke-linecap="round"/>`),
  cinderhill: tile('#303d2c', `
    <path fill="#bd8e5c" d="M5 23c10-3 11-9 19-9s11 8 19 9c-3 9-8 15-19 15S8 32 5 23z"/>
    <path fill="#edc492" d="M5 23c10-3 11-9 19-9s11 8 19 9q-19 6-38 0z"/>
    <path d="M20 18v7l-5 5m5-5 9 4" fill="none" stroke="#49332f" stroke-width="3.5" stroke-linecap="round"/>
    <path fill="#49332f" d="M10 31q4-7 10 0c0 5-10 5-10 0zm15 0q5-8 13-2c2 6-12 9-13 2z"/>`),
  exile: tile('#293748', `
    <path fill="#c9d9ed" d="M10 15h5v5h5V10h5v5h5v-5h5v10h5v11l-6 7H15l-5-6z"/>
    <path fill="#8398ba" d="M33 19h7v12l-6 7H15l-5-6h23z"/>
    <path fill="#293748" d="M20 38V27a4 4 0 0 1 8 0v11zM23 18h4v4h-4z"/>`),
  crumbwar: tile('#512638', `
    <path fill="#f7b177" d="M8 24l10-13 10-4a5 5 0 0 0 6 6 6 6 0 0 0 5 7l2 8-9 12-16-2z"/>
    <path fill="#c67050" d="M8 24l12 8 12 2 9-6-9 12-16-2z"/>
    <path fill="#ffd6a1" d="M8 24l10-13 10-4-7 11-8 9zm16 0 6-4 3 5-7 4z"/>`),
  defence: tile('#342853', `
    <path fill="#beadf4" d="M8 20c-1-6 6-12 13-12 5 0 7 5 12 5 7 0 10 5 10 10 0 7-7 9-11 13-5 6-13 6-18 0-4-4-10-8-6-16z"/>
    <path fill="#9684d1" d="M8 20c-1 8 13 17 22 13 4-2 9-3 13-10 0 7-7 9-11 13-5 6-13 6-18 0-4-4-10-8-6-16z"/>
    <path fill="#5e4889" d="M18 15c5-1 7 3 5 6-2 4 0 5 4 3 5-3 8 2 4 6-6 5-16 2-18-5-1-4 1-8 5-10z"/>
    <circle cx="30" cy="18" r="2.5" fill="#f2ddff"/>`),
  fox: tile('#432d29', `
    <path fill="#f28a4e" d="M10 10l12 8h5l11-8-2 17q-1 5-12 13-11-8-12-13z"/>
    <path fill="#a95046" d="M12 15l8 6-6 3zm24 0-8 6 6 3z"/>
    <path fill="#ffe2b8" d="M12 25c6 0 9 2 12 7 4-5 7-7 12-7q0 6-12 15Q12 31 12 25z"/>
    <path stroke="#0b0d14" stroke-width="2.8" stroke-linecap="round" d="M16 26l3 1m13-1-3 1m-6 7h2"/>`),
  murmur: tile('#333454', `
    <path fill="#dfddf7" d="M22 7c9 0 16 6 16 15l4 5-6 2-1 6h-8v5H14v-9C3 22 10 7 22 7z"/>
    <path fill="#a9a5d4" d="M14 31c-4-4-6-8-5-13 3 10 14 15 26 13l-1 4h-7v5H14z"/>
    <path fill="#504974" d="M12 18c0-5 11-5 11 0 0 3-4 5-5 5l-3 3v-5c-2 0-3-1-3-3zm13 3c0-5 10-5 10 0 0 2-2 4-5 4v4l-3-4c-2-1-2-2-2-4z"/>`),
  stairwell: tile('#434028', `
    <path fill="#edd38d" d="M9 29h9v-8h9v-8h9v22H9z"/>
    <path fill="#b88547" d="M36 13l4 4v18l-5 5H13l-4-5h27z"/>
    <path fill="#fff0c1" d="M9 29h9v4H9zm9-8h9v4h-9zm9-8h9v4h-9z"/>`),
  watch: tile('#233b38', `
    <path fill="#9ad1c4" d="M9 18l15-10 15 10-4 8h-3l4 13h-6l-6-7-6 7h-6l4-13h-3z"/>
    <path fill="#579c96" d="M24 8l15 10-4 8h-3l4 13h-6l-7-10 3-3 4-8z"/>
    <path fill="#ffcc82" d="M15 18h18l-2 5H17z"/>
    <path fill="#233b38" d="M22 18h4v5h-4z"/>`),
  pass: tile('#512b39', `
    <path d="M8 32h32l-3 5H11z" fill="#efb0a4"/>
    <path d="M10 29c0-8 5-14 11-15v-3h6v3c7 1 11 7 11 15z" fill="#f7d1bd"/>
    <path d="M23 14c7 3 10 8 10 15h5c0-8-4-14-11-15z" fill="#c77c79"/>
    <path d="M15 25q1-5 6-7" fill="none" stroke="#fff1d8" stroke-width="3" stroke-linecap="round"/>`),
  glance: tile('#253452', `
    <path fill="#9ac7e9" d="M6 28a18 18 0 0 1 36 0v7H6z"/>
    <path fill="#5a8eb9" d="M6 31h36v4H6z"/>
    <path fill="none" stroke="#263552" stroke-width="3" stroke-linecap="round" d="M12 26l3 1m3-8 2 3m9-2-5 8m12-2-3 1"/>
    <circle cx="24" cy="29" r="3.7" fill="#263552"/>`),
  // The climbing rope loop with its tied base.
  rope: tile('#3c3b2a', `
    <path d="M12 33l18-9c9-5 7-15-1-16-7-1-17 10-16 16 1 8 11 7 18 4l6-3m-18 5 7 9" fill="none" stroke="#ad7849" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 32l18-9c8-4 7-13-1-15-7-1-17 10-16 16 1 7 11 6 18 3l6-3m-18 5 7 9" fill="none" stroke="#ffd598" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M14 27l7 5" stroke="#ffe9bc" stroke-width="5" stroke-linecap="round"/>`),

  // SMALL
  'night-bells': tile('#2a324e', `
    <circle cx="24" cy="36" r="5" fill="#e99b51"/>
    <path fill="#ffb347" d="M21 8h6v5c6 2 7 7 7 12l4 6v3H10v-3l4-6c0-6 2-10 7-12z"/>
    <path fill="#cb7e47" d="M27 13c5 6 3 13 8 18h3v3H10v-3h19c-2-5 0-12-2-18z"/>
    <path d="M18 24q0-5 3-7" fill="none" stroke="#ffe5ae" stroke-width="3" stroke-linecap="round"/>`),
  'wild-pour': tile('#204049', `
    <g transform="rotate(-23 24 24)">
      <path d="M27 15h6c10 0 9 16-1 16h-6" fill="none" stroke="#9ad1c4" stroke-width="4"/>
      <path fill="#d8f4e6" d="M9 12h23v20a5 5 0 0 1-5 5h-8a5 5 0 0 1-5-5V20z"/>
      <path fill="#62b7be" d="M17 23q4 2 12 0v9a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z"/>
      <path fill="#9ad1c4" d="M9 12h23v4H12z"/>
    </g>`),
  'night-podwire': tile('#423223', `
    <path fill="#f4b56e" d="M11 34C6 21 18 10 37 12c-9 4-11 9-14 16-2 6-7 9-12 6z"/>
    <path fill="#c8794f" d="M13 38c13-2 17-14 26-20-1 12-9 24-26 20z"/>
    <path d="M14 29q3-9 11-12" fill="none" stroke="#ffe2ac" stroke-width="3.5" stroke-linecap="round"/>`),
  'wild2-face-shift': tile('#412957', `
    <path fill="#eb9ccb" d="M9 17c2-7 9-3 16-5s10-4 13 2 1 19-7 24c-7 4-7-6-16-7-8-1-9-8-6-14z"/>
    <path fill="#c16d9f" d="M9 26c6 4 14 1 18 8 2 3 7-2 10-7-1 6-4 9-6 11-7 4-7-6-16-7-3 0-5-2-6-5z"/>
    <path stroke="#382042" stroke-width="4" stroke-linecap="round" d="M16 20h2m12-2h2m-11 8q5 6 11-1" fill="none"/>`),
  'night-channels': tile('#273d35', `
    <path fill="#b38b63" d="M8 19c4-9 16-13 21-6 4 5 1 7 5 10 9 6 4 13-4 15S15 36 13 31c-2-5-7-5-5-12z"/>
    <path d="M16 17c-5 3-3 7 2 7h9c5 0 7 7 1 10" fill="none" stroke="#356e7b" stroke-width="8" stroke-linecap="round"/>
    <path d="M16 16c-5 4-3 7 2 7h9c5 0 7 7 1 10" fill="none" stroke="#a6ded5" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="5" fill="#a6ded5"/>`),
  'night-sand': tile('#3e3049', `
    <path d="M29 20l7-8" stroke="#ffe3ad" stroke-width="5" stroke-linecap="round"/>
    <path fill="#ffbf69" d="M22 14l12 12-13 13q-5 3-12-5-3-5 1-8z"/>
    <path fill="#bc764e" d="M30 22l4 4-13 13q-5 3-12-5 6 2 9-1z"/>
    <path fill="#ffe3ad" d="M10 26l12-12 4 4c-6 1-10 7-13 12z"/>`),
  'night-splitlight': tile('#263853', `
    <path d="M8 25h10" stroke="#ffe8c3" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M26 25l12-7" stroke="#ffb347" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M26 26l14 5" stroke="#9ad1c4" stroke-width="3.5" stroke-linecap="round"/>
    <path fill="#ffe8c3" d="M24 8l10 27H14z"/>
    <path fill="#789bd1" d="M24 8l10 27-10-5-10 5z"/>`),
  ring: tile('#354225', `
    <circle cx="24" cy="24" r="16.5" stroke="#d5dc78" stroke-width="4" fill="none"/>
    <path fill="#f4efba" d="M24 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>
    <path fill="#ffb347" d="M24 20l4 4-4 4-4-4z"/>`),
  pitch: tile('#353c62', `
    <path fill="#b2c7e3" d="M12 12h7V7h10v5h7v24h-7v5H19v-5h-7z"/>
    <path fill="#eff0dd" d="M12 12h7V7h10v5h7v20H12z"/>
    <path d="M19 31l9-7-8-5 5-5" fill="none" stroke="#4269a1" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="25" cy="13" r="3.3" fill="#26365a"/>`),
  'night-saltplate': tile('#6b687e', `
    <circle cx="24" cy="24" r="17" fill="#211e2e" stroke="#423e54" stroke-width="3"/>
    <g fill="#fff2d8">
      <circle cx="24" cy="13" r="2"/><circle cx="20" cy="18.5" r="2"/><circle cx="28" cy="18.5" r="2"/>
      <circle cx="16" cy="24" r="2"/><circle cx="32" cy="24" r="2"/>
      <circle cx="20" cy="29.5" r="2"/><circle cx="28" cy="29.5" r="2"/><circle cx="24" cy="35" r="2"/>
    </g>`),
  'night-rubbing': tile('#38423d', `
    <path fill="#e2dbbf" d="M8 22c-5-8 8-15 16-15s21 7 16 15L30 35l-2 5h-8l-2-5z"/>
    <path fill="#aba68d" d="M8 22q13 12 32 0L30 35l-2 5h-8l-2-5z"/>
    <path d="M14 18l8 16m2-19v20m10-17-8 16" stroke="#605e55" stroke-width="2.8" stroke-linecap="round"/>`),
  thankful: tile('#4a304c', `
    <path fill="#9ad1c4" d="M22 42V28h4v6q5-6 12-5-2 10-12 9v4z"/>
    <path fill="#ef9fc2" d="M19 13c-3-8 10-9 10 0 7-5 13 5 5 9 5 7-3 13-10 7-5 7-14 1-10-6-8-2-4-13 5-10z"/>
    <path fill="#f9cae0" d="M19 13c-3-8 10-9 10 0-4 4-9 5-15 10-8-2-4-13 5-10z"/>
    <circle cx="24" cy="21" r="4" fill="#ffc77d"/>`),
  fixit: tile('#333b52', `
    <path fill="#b8d2e8" d="M32 8l-6 6 2 5 6 1 6-6q2 14-12 14L16 39q-4 3-7-1-3-3 0-6l12-12Q19 8 32 8z"/>
    <path fill="#829ec5" d="M9 32q0 5 5 4l13-13q6 4 13-9 2 14-12 14L16 39q-4 3-7-1-3-3 0-6z"/>
    <circle cx="13" cy="35" r="2.3" fill="#333b52"/>`),
  ducklings: tile('#244949', `
    <path fill="#ffe496" d="M7 22c8 5 13 3 17 0-5-5-1-13 6-13 5 0 8 4 8 9l-4 5c3 9-2 15-12 15C12 38 7 32 7 22z"/>
    <path fill="#e5b760" d="M8 27q11 9 26 1c0 7-5 10-12 10S10 34 8 27z"/>
    <path fill="#ffb347" d="M35 16l8 2-2 4h-7z"/>
    <circle cx="31" cy="15" r="2" fill="#292c32"/>`),
  harvest: tile('#3b432c', `
    <g transform="rotate(29 24 24)">
      <path d="M24 12v29" stroke="#e8ac54" stroke-width="4" stroke-linecap="round"/>
      <path fill="#f6c46a" d="M22 32c-8 0-11-3-11-8 6 0 10 2 11 8zm4 0c8 0 11-3 11-8-6 0-10 2-11 8zm-4-8c-6 0-9-3-9-9 6 1 9 4 9 9zm4 0c6 0 9-3 9-9-6 1-9 4-9 9z"/>
      <path fill="#ffe4a0" d="M24 18c-6-5-4-9 0-13 4 4 6 8 0 13z"/>
    </g>`),
  duel: tile('#522e45', `
    <path d="M24 7v34" stroke="#ffd9a0" stroke-width="7" stroke-linecap="round"/>
    <path d="M23 9l3 4m-3 21 3 4" stroke="#c4846c" stroke-width="2.8" stroke-linecap="round"/>
    <path fill="#f58c9b" d="M12 23l12-9 12 9-12 10z"/>
    <path fill="#ffc0bf" d="M12 23l12-9 12 9-12 3z"/>`),
  alibi: tile('#303755', `
    <circle cx="24" cy="25" r="15" fill="#a6bce5"/>
    <circle cx="24" cy="24" r="12" fill="#e0e8f7"/>
    <path fill="#e0e8f7" d="M20 7h8v6h-8z"/>
    <path d="M24 17v8l-6 3" stroke="#3d517d" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path fill="#ffb347" d="M14 17l-5 4-1-9 9 1z"/>`),
  grapevine: tile('#43334c', `
    <path fill="#e2b5e8" d="M42 22c0 7-7 13-17 13h-3l-9 5 1-9c-5-2-8-6-8-10 0-8 8-13 18-13s18 6 18 14z"/>
    <path fill="#ac7cb4" d="M9 26q13 10 32-1c-2 6-8 10-16 10h-3l-9 5 1-9z"/>
    <path fill="#663d71" d="M24 13l3 6 6 3-6 3-3 5-3-5-6-3 6-3z"/>`),
  borrowed: tile('#413631', `
    <path fill="#ffb347" d="M24 7c2 6 8 9 6 14-1 5-10 5-12 0-2-5 3-8 6-14z"/>
    <path fill="#fff1c5" d="M24 16c1 3 4 5 1 8-4 1-5-3-1-8z"/>
    <path fill="#f2d0a2" d="M15 26q3-4 7 0 2 2 6 0h5v14H15z"/>
    <path fill="#bb916f" d="M28 26h5v14H15v-3h13z"/>`),
  flock: tile('#2d4642', `
    <path fill="#e8e4cc" d="M10 18c-1-6 7-10 11-6 4-6 12-4 14 2 7 0 8 10 3 12 0 7-7 10-12 6-4 5-10 3-13-1-7 0-10-9-3-13z"/>
    <path fill="#aeafa1" d="M10 26q13 7 28 0c0 7-7 10-12 6-4 5-10 3-13-1-2 0-3-2-3-5z"/>
    <path fill="#343741" d="M16 30h4v8h-4zm12 0h4v8h-4z"/>
    <path fill="#343741" d="M11 18c10-8 13 10 5 12-5 0-10-8-5-12z"/>
    <circle cx="14" cy="21" r="1.6" fill="#f5ead8"/>`),
  advisors: tile('#484025', `
    <path fill="#c6ae75" d="M15 9h18l4 5v22l-4 5H15l-4-5V14z"/>
    <path fill="#f4dfb1" d="M15 8h18l4 5v21l-4 4H15l-4-4V13z"/>
    <path fill="#c67c39" d="M20 15l4 7-4 8-4-8z"/>
    <path fill="#3c8080" d="M28 15l4 7-4 8-4-8z"/>`),
  pair: tile('#553547', `
    <path fill="#b86c91" d="M8 18l15-8 17 8v13L25 39 8 31z"/>
    <path fill="#f6b9ca" d="M8 17l15-8 17 8v11l-15 8L8 28z"/>
    <path fill="#d987a6" d="M25 20l15-3v11l-15 8z"/>
    <path d="M14 22l3 4 4-6m8 4 3 3 4-6" fill="none" stroke="#683553" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  sling: tile('#28443b', `
    <path fill="none" stroke="#dbc18d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" d="M24 40V26L13 13m11 13 11-13"/>
    <path fill="none" stroke="#f1dbad" stroke-width="3" stroke-linecap="round" d="M24 37V26L13 13"/>
    <path fill="none" stroke="#9ad1c4" stroke-width="3" stroke-linecap="round" d="M13 13q11-4 22 0"/>
    <ellipse cx="24" cy="12" rx="5" ry="4" fill="#ffb347"/>`),
  vine: tile('#3b2b50', `
    <path d="M16 39c-4-10 15-10 15-20 0-6-5-10-10-7-5 3-3 8 1 8" fill="none" stroke="#9ad1c4" stroke-width="4.5" stroke-linecap="round"/>
    <path fill="#71b4a3" d="M27 29c3-6 9-8 15-7-2 7-8 11-15 7zm-9 6c-6 0-11-5-12-10 8 0 12 4 12 10z"/>
    <path fill="#c7e8b4" d="M27 13c2-5 5-7 9-6 1 5-3 7-9 6z"/>`),
  bucketline: tile('#2f4a52', `
    <path fill="none" stroke="#dbc18d" stroke-width="3" stroke-linecap="round" d="M13 25C13 7 35 7 35 25"/>
    <path fill="#e8483b" d="M17 24q-2-7 5-13 1 4 3 5 1-4 4-5 4 7 2 13z"/>
    <path fill="#c6803f" d="M10 24h28l-4 17H14z"/>
    <path fill="#88d6e8" d="M10 24q3.5-4 7 0t7 0 7 0 7 0l-1 5H11z"/>`),
};

const urls = new Map();
export function iconUrl(slug) {
  if (!Object.hasOwn(ICONS, slug)) return undefined;
  if (!urls.has(slug)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${ICONS[slug]}</svg>`;
    urls.set(slug, 'data:image/svg+xml;base64,' + btoa(svg));
  }
  return urls.get(slug);
}
