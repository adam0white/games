// A small landscape stamp for the open journal. Sky, water and wheel stay
// separate so the light can change without downloading a second picture.
const pine=(x,y,size)=>'<path transform="translate('+x+' '+y+') scale('+size+')" d="M-1 2v-5l-8 1 5-9-4 2 5-10-3 1 6-15 6 15-3-1 5 10-4-2 5 9-8-1v5Z"/>';
const trees=(a,b,y,size)=>Array.from({length:b-a},(_,i)=>pine(a*8+i*8,y-Math.sin(i*.47)*3,size*(.8+.25*Math.cos(i*4.5)))).join('');
const ridge=trees(0,9,105,1.8)+trees(9,18,108,.94)+trees(35,63,102,.92);
const near=trees(0,11,149,2.8)+pine(340,134,1.4)+pine(360,143,1.85)+pine(375,130,1.2)+
  pine(403,136,2.5)+pine(428,147,3.5)+pine(452,144,2)+pine(474,137,3)+pine(492,161,3.4);

export function valleyStamp(w){
  const late=w.weather==='storm'||w.weather==='rain',snow=w.season==='winter';
  return `<svg class="panorama" aria-hidden="true" viewBox="0 0 500 160" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="${late?'#537488':snow?'#70919f':'#669da5'}"/>
        <stop offset=".63" stop-color="${late?'#a9b6aa':snow?'#f6f3df':'#eed693'}"/>
        <stop offset="1" stop-color="#e5b166"/>
      </linearGradient>
    </defs>
    <path fill="url(#dusk)" d="M0 0h500v160H0z"/>
    <circle fill="#ffe8a5" cx="322" cy="48" r="22" opacity="${late?.26:.9}"/>
    <path fill="#fff2c3" opacity=".42" d="M256 43q49-2 66-2l53 3zM162 33l44-3 51 4zM336 29l78-6 66 3-78 4z"/>
    <path fill="#79948c" d="m0 38 65-35 15 14L93 9l25 18 10-4 37 20 12-7 42 34 29-18 23 8 25 14 77-49 12 10 19-18 35 28L500 22v88H0Z"/>
    <path fill="#ecdeb2" d="m56 9 9-6 15 14L93 9l25 18 10-4 37 20-34-13-1 4-21-11 7 8-23-14-11 7-6-4-15 12 4-12-21 13zM346 43l27-18 12 10 19-18 35 28-34-17-13 14-2-6-16 12 2-13z"/>
    <path fill="#476c67" d="M0 33q84 21 123 30l20-5 25 8 41 6 43 17 53-5 16-5 24-4 52-22 24 6 79-41v90H0Z"/>
    <path fill="${snow?'#b1c7c5':'#729071'}" d="m0 83 47-19 70 12 37-1 82 23 48-10 62 1 57-16 97-5v64H0Z"/>
    <g fill="#355958">${ridge}</g>
    <path fill="${snow?'#d5d9cb':'#adab68'}" d="M0 90q63-5 179 14l58 8 89-13 174-8v69H0Z"/>
    <path fill="#7da9a0" d="M266 104c-154 14 120 12 35 27-22 4-53 4-19 29H129q25-21 124-34c-35-4-99-14 13-22Z"/>
    <path fill="#f4df9b" d="m190 146 72-4-32 4zm48-14 42-4 7 2-18 1zm39-8h34l-3 2zM202 154l53 2-86 1z"/>
    <g stroke="#403d32" stroke-width="3" stroke-linejoin="round">
      <path fill="#d8b069" d="M211 115V78l26-19 32 23v31z"/>
      <path fill="#95523d" d="m201 84 19-29 34 2 23 27-42-1-14-17-9 15z"/>
      <path fill="#624737" d="M237 83v31h-25V84l11-18zm5-41h8v15h-8z"/>
      <path d="M219 115V94h10v21m8-24h32m-30 15h30m-17-22v20" fill="none"/>
      <path fill="#ffe19a" d="M237 92h10v10h-10Zm19 0h9v10h-9Z"/>
      <circle cx="271" cy="106" r="14" fill="#805a3a"/>
      <circle cx="271" cy="106" r="10" fill="#b99b58"/>
      <path d="M271 94v24m-12-12h24m-20-9 16 18m0-18-16 18" fill="none"/>
      <path d="M236 138q57-13 100-10m-90 18v-18m75 7v-16m-60 18v-14m41 11v-15m-59 3q37-8 83-8" fill="none"/>
    </g>
    <path fill="#25463f" d="M0 118q85 12 180 42H0ZM500 98q-45 25-98 26T276 160h224Z"/>
    <g fill="#17383a">${near}</g>
    <path fill="none" stroke="#273d39" stroke-width="1.7" stroke-linecap="round" d="M294 35q4 0 7 4 1-5 8-7m-38-7q2 0 4 2 3-4 6-4m5-7q4-1 6 2 1-3 4-4"/>
  </svg>`;
}
