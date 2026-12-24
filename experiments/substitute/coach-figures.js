// Drawn people for the pages around the pitch: the five and the six captains, as SVG text. Same hair and shirts as on the pitch
// (v3-stage.js), so a player is known by sight in both places. shade: only the outline of somebody who is not here yet.
export const HAIR = ['#ff5a4e','#8b5bff','#1d2438','#ff9a1f','#12b886'];
const US = '#ffd23f', THEM = '#ff4356', TRIM = ['#ffffff','#1c2340','#ff9d3c','#c7d0e6','#5fd4e8','#ffd9a0'], SKIN = ['#f0b98d','#c98557','#a5673f','#e3a577','#7d4a2f'], THEIRS = ['#e8b48c','#b87a4f','#8a5636','#f1c39d','#a86d45','#5f3a26'];
// Behind the head, then in front of it. Head: centre 40,29, radius 15.
const back = [
  () => '', c => `<path d="M22 30q-1-20 18-20t18 20q2 12-3 17H25q-5-5-3-17z" fill="${c}"/>`, () => '',
  c => `<g fill="${c}"><circle cx="24" cy="25" r="7"/><circle cx="56" cy="25" r="7"/><circle cx="29" cy="15" r="8"/><circle cx="51" cy="15" r="8"/><circle cx="40" cy="11" r="9"/></g>`,
  c => `<g fill="${c}"><circle cx="24" cy="11" r="8.5"/><circle cx="56" cy="11" r="8.5"/></g>`];
const front = [
  c => `<path d="M24 27l-4-12 8 3 1-12 8 8 5-11 5 11 9-6-1 11 8-1-6 10q-3-7-16-7t-17 6z" fill="${c}"/>`,
  c => `<path d="M24 31q0-17 17-17 15 0 15 16-7-1-12-8-6 8-20 9z" fill="${c}"/>`,
  c => `<path d="M25 26q1-13 15-13t15 13q-5-5-15-5t-15 5z" fill="${c}"/><path d="M25 31q2 17 15 17t15-17q-3 7-8 7-7-4-14 0-5 0-8-7z" fill="${c}"/>`,
  c => `<g fill="${c}"><circle cx="30" cy="19" r="5.5"/><circle cx="37" cy="16" r="5.5"/><circle cx="44" cy="16" r="5.5"/><circle cx="50" cy="19" r="5.5"/></g>`,
  c => `<path d="M24 28q1-15 16-15t16 15q-6-7-16-7t-16 7z" fill="${c}"/><path d="M25 22q15-8 30 0" stroke="#fff" stroke-width="3" fill="none"/>`];
const face = (mood, skin) => {
  const y = 30, eyes = mood === 'glad' ? '<path d="M31 30q3-4 6 0M43 30q3-4 6 0" stroke="#151a2c" stroke-width="2" fill="none" stroke-linecap="round"/>' : `<circle cx="34" cy="${y}" r="2.1" fill="#151a2c"/><circle cx="46" cy="${y}" r="2.1" fill="#151a2c"/>`;
  const mouth = { glad:'<path d="M34 36q6 8 12 0z" fill="#7a1f2b"/>', low:'<path d="M35 40q5-4 10 0" stroke="#7a1f2b" stroke-width="2" fill="none" stroke-linecap="round"/>', calm:'<path d="M35 37q5 4 10 0" stroke="#7a1f2b" stroke-width="2" fill="none" stroke-linecap="round"/>', even:'<path d="M35 38h10" stroke="#7a1f2b" stroke-width="2" fill="none" stroke-linecap="round"/>' }[mood];
  return eyes + mouth + `<circle cx="24.5" cy="31" r="3" fill="${skin}"/><circle cx="55.5" cy="31" r="3" fill="${skin}"/>`;
};
const arms = { calm:['M28 55l-9 20','M52 55l9 20'], glad:['M28 55l-12-16','M52 55l12-16'], low:['M28 55l-6 21','M52 55l6 21'], even:['M28 55l-12 10 9 9','M52 55l12 10-9 9'] };      // even: hands on the hips, after a draw
// Three layers: hair behind the head, the body, the head.
function parts({ skin, shirt, shorts, boots, mood, headOnly, sign, hair, look }) {
  const limb = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`, [l, r] = arms[mood];
  const low = headOnly ? '' : limb('M34 86v24', skin, 8) + limb('M47 86v24', skin, 8) + limb('M34 101v8', '#fff', 8.5) + limb('M47 101v8', '#fff', 8.5) + limb('M33 114h-4', boots, 8) + limb('M48 114h4', boots, 8)
    + `<path d="M27 76h27l1 17H43l-2-8-3 8H26z" fill="${shorts}"/>` + limb(l, skin, 7) + limb(r, skin, 7) + `<path d="M28 48q12 5 24 0l8 7-5 9-3-2v18H28V62l-3 2-5-9z" fill="${shirt}"/>${sign}`;
  return [back[look]?.(hair) || '', low, `<path d="M36 40h8v9q-4 3-8 0z" fill="${skin}"/><circle cx="40" cy="29" r="15" fill="${skin}"/>${face(mood, skin)}${front[look]?.(hair) || ''}`];
}
const body = o => parts(o).join('');
const svg = (inside, headOnly, cls) => `<svg class="man ${cls}" viewBox="${headOnly ? '14 0 52 50' : '8 0 64 120'}" preserveAspectRatio="xMidYMax" aria-hidden="true" focusable="false">${headOnly ? '' : '<ellipse cx="40" cy="116" rx="21" ry="4" fill="#0004"/>'}<g class="sway">${inside}</g></svg>`;
export function person(id, { mood = 'calm', headOnly = false, shade = false } = {}) {
  const wide = `<text x="40" y="72" text-anchor="middle" font-size="14" font-weight="900" fill="#1b2a5c">${[9,10,5,7,8][id]}</text>`;
  return svg(body({ skin:SKIN[id], shirt:US, shorts:'#2447a8', boots:HAIR[id], mood, headOnly, sign:wide, hair:HAIR[id], look:id }), headOnly, shade ? 'shade' : '');
}
// One captain a team: shorts in the team's colour, a band on the arm, short dark hair or a cap.
export function captain(team, { mood = 'calm', headOnly = false } = {}) {
  const cap = team % 2 ? `<path d="M24 25q2-13 16-13t16 13z" fill="${TRIM[team]}"/><path d="M22 25h23" stroke="${TRIM[team]}" stroke-width="4" stroke-linecap="round"/>` : `<path d="M24 28q-1-16 16-16t16 16q-3-7-6-8-10 3-20 0-4 2-6 8z" fill="#231a26"/><path d="M26 21q14-5 28 0" stroke="${TRIM[team]}" stroke-width="3.5" fill="none"/>`;
  const sign = `<path d="M52 56l7 5" stroke="${TRIM[team]}" stroke-width="5"/><text x="40" y="72" text-anchor="middle" font-size="14" font-weight="900" fill="#fff">${team + 1}</text>`;
  return svg(body({ skin:THEIRS[team], shirt:THEM, shorts:TRIM[team], boots:'#1c2340', mood, headOnly, sign, hair:'', look:9 }) + cap, headOnly, 'them');
}
// The same people for the pitch without 3D (v3-flat.js), without an svg around them: larger head, shorter legs, the feet at 0,0 and TALL high.
// Theirs carry the sign of their job on the shirt; the three who guard the goal wear a cap.
export const TALL = 110;
const JOB = { press:'<path d="M43 54l-9 12h6l-3 10 10-13h-6z" fill="#fff"/>', mark:'<circle cx="40" cy="65" r="7" fill="none" stroke="#fff" stroke-width="3"/><circle cx="40" cy="65" r="2.500" fill="#fff"/>',
  keep:'<path d="M34 66v4q0 6 6 6t6-6v-9M34 66v-7M38 65v-9M42 65v-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>', guard:'<path d="M32 56h16v8q0 8-8 12-8-4-8-12z" fill="#fff"/>', mid:'<path d="M32 61h15l-4-4M48 70H33l4 4" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' };
export function pitchman({ us, look, job, team = 0 }, mood = 'calm') {
  const goal = ['keep','guard','mid'].includes(job), o = us ? { skin:SKIN[look], shirt:US, shorts:'#2447a8', boots:HAIR[look], hair:HAIR[look], look, sign:`<text x="40" y="72" text-anchor="middle" font-size="17" font-weight="900" fill="#1b2a5c">${[9,10,5,7,8][look]}</text>` } : { skin:THEIRS[team % 6], shirt:THEM, shorts:TRIM[team % 6], boots:'#1c2340', hair:'', look:9, sign:JOB[job] || JOB.mark }, [behind, low, head] = parts({ ...o, mood });
  const hat = us ? '' : goal ? `<path d="M24 25q2-13 16-13t16 13z" fill="#1c2340"/><path d="M22 25h36" stroke="#1c2340" stroke-width="4" stroke-linecap="round"/>` : '<path d="M24 28q-1-16 16-16t16 16q-3-7-6-8-10 3-20 0-4 2-6 8z" fill="#231a26"/>', big = x => `<g transform="translate(-16 -18.400) scale(1.400)">${x}</g>`;
  return `<g transform="translate(-40 -104)">${big(behind)}<g transform="translate(0 9.600) scale(1 .8)">${low}</g>${big(head + hat)}</g>`;
}
export const ball = '<svg class="ball" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="11" fill="#fff"/><path d="M12 7l5 3.6-2 5.8H9L7 10.600zM12 1v6M17 10.600l5.500-2M15 16.400l3.400 4.600M9 16.400L5.600 21M7 10.600L1.500 8.600" fill="#1c2340" stroke="#1c2340" stroke-width="1.200"/></svg>';
export const cup = on => `<svg class="cup" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M9 7h22v6q0 11-11 13Q9 24 9 13zM9 9H4q0 9 7 10M31 9h5q0 9-7 10M20 26v5M12 35h16M15 31h10" fill="${on ? '#ffd23f' : 'none'}" stroke="${on ? '#ffd23f' : '#6b7fb8'}" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const lock = '<svg class="lock" viewBox="0 0 16 18" aria-hidden="true" focusable="false"><path d="M4.500 8V5.500a3.500 3.500 0 0 1 7 0V8" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="8" width="12" height="9" rx="2" fill="currentColor"/></svg>';
