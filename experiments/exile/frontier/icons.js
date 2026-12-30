// One stroke width, round joins, no Unicode pictographs or remote fonts.
const paths={
 bearing:'M12 21V3m-7 7 7-7 7 7',
 shuffle:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3',
 letter:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 6l9 7 9-7',
 landscape:'M4 6h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM18.5 10v4M6 15l4-5 4 5Z',
 icons:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M4 5h1M4 12h1M4 19h1M9 5h12M9 12h12M9 19h12',
 sail:'M12 3 3 14h9zM15 6v8h6zM2 17l3 4h13l4-4ZM12 2v15',
 anchor:'M14.5 4.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M12 7v15M7 10h10M2 14q1 6 10 8 9-2 10-8m-20 4v-4l4 2m12 0 4-2v4',
 pack:'M5 9a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M5 10q7 3 14 0M12 10v4M8 21v-5h8v5',
 map:'m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17M5 9l1 2m11 4 2-3',
 book:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M6 8h2m-2 4h2m8-4h2m-2 4h2',
 bow:'M4 3q17 9 0 18V3Zm-2 9h20m-4-4 4 4-4 4',
 target:'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16ZM2 12h6m8 0h6M12 2v6m0 8v6',
 sword:'M4 20 19 5l2-2-1 5L9 19M5 13l6 6M3 18l3 3',
 duel:'M3 3l4 1 13 15m-6-2 5-5m2-9-4 1L4 19m6-2-5-5',
 shield:'M12 2 3 6v5q0 6 9 11 9-5 9-11V6zM12 5v12',
 roll:'M5 6c8-7 20 3 14 12-4 5-13 2-12-4 1-5 7-5 7-1M5 2v5h5',
 horse:'m5 22 2-7-3-1-2-4 5-4 2-5 3 3 4-1-1 3q7 4 6 16H5ZM8 9h1M6 16l6-4M4 9l4 5m7-7 2 7-1 6',
 fire:'M12 2c5 5-1 6 5 9l2-3q6 11-6 14-14-2-8-15l3 4q4-3 4-9ZM9 20q-1-4 3-7 5 4 3 7',
 star:'M12 1 14 9 22 12 14 14 12 23 10 14 2 12 10 9Z',
 marker:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 menu:'M3 6h18M3 12h18M3 18h18',
 x:'M5 5l14 14M19 5 5 19', back:'M21 12H3m8-8-8 8 8 8',go:'M3 12h18m-8-8 8 8-8 8',next:'m8 5 7 7-7 7',
 check:'m3 13 6 6L21 5',plus:'M12 4v16M4 12h16',less:'M5 12h14',
 party:'M2 20v-2q0-5 6-5t6 5v2ZM8 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8m8 1a3.5 3.5 0 1 1 0 7m1 2q5 1 5 6h-5',
 craft:'M5 5 8 2l8 3 5 5-3 3-4-4L4 22l-2-2L12 7 9 5 6 7z',
 hammer:'M3 20 15 8m-6-3 3-3 10 10-3 3zM3 5l4 4M14 16l5 5',
 branch:'M12 22V10m0 7L5 10m7 7 7-7M9 6l3-4 3 4-3 4zM2 8l2-2 3 2-3 3zm15 0 3-2 2 2-2 3z',
 crown:'M3 6 8 11 12 3l4 8 5-5-2 11H5ZM6 21h12',
 home:'M2 11 12 2l10 9m-17-2v12h14V9M10 21v-7h4v7',
 flag:'M6 22V3m0 2 5-2 4 2 6-1v10l-6 1-4-2-5 2',
 sun:'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 moon:'M9 3a9 9 0 1 0 12 12A10 10 0 0 1 9 3Z',
 cloud:'M6 15a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 1 8H6Zm1 3-1 3m6-3-1 3m6-3-1 3',
 settings:'M3 6h8m5 0h5M3 12h3m5 0h10M3 18h11m5 0h2M12 4h4v4h-4zM6 10h4v4H6zm8 6h4v4h-4z',
 coin:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 6l4 6-4 6-4-6z',
 health:'M12 21 3 12C-2 4 7 0 12 7c5-7 14-3 9 5Z',
 stamina:'m14 2-10 12h7l-1 8 10-13h-7z',
 grain:'M5 21 18 7M8 17l-5-1-1-6 5 2 1 5 6 1-1-5m-1-1-6-3V4l5 2 1 6 6 1 3-4-6-1m-2 1 2-6 6-1-2 5',
 clock:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 6v6l5 3',
 compass:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M17 7l-3 7-7 3 3-7z',
 bed:'M2 4v17m20-9v9M2 17h20v-5H2m8 0V7q12-1 12 5M5 6a2 2 0 1 0 1 4 2 2 0 1 0-1-4',
 basket:'M3 10h18l-2 11H5ZM6 10l5-8m7 8-5-8m-4 12v4m6-4v4',
 gate:'M2 22V3h3v4h3V3h3v9h2V3h3v4h3V3h3v19h-7v-5a3 3 0 0 0-6 0v5Z',
 camera:'M3 7h5l2-3h4l2 3h5v13H3ZM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7',
 help:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M8 9a4 4 0 1 1 6 3c-1 .5-2 1-2 2m0 3v.5',
 eye:'M1 12q11-16 22 0-11 16-22 0ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
 save:'M4 3h13l4 4v14H3V3Zm3 0v7h9V3m-8 18v-7h8v7',
 copy:'M8 7h12v14H8zM4 16V3h11', link:'M9 8 13 4c5-5 12 2 7 7l-4 4M8 9l-4 4c-5 5 2 12 7 7l4-4m-7 0 8-8',
 sound:'m3 9 5 0 6-6v18l-6-6H3ZM17 7q5 5 0 10M20 4q6 8 0 16',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 shrink:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
 leave:'M13 3H3v18h10m-3-9h12l-4-4m0 8 4-4',
 talk:'M21 12a8 8 0 0 1-9 7l-8 2 1-5A8 8 0 0 1 4 7c5-7 17-4 17 5ZM8 11h.1m4 0h.1m4 0h.1',
};
export function icon(k,size=20){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[k]||paths.star)+'"/></svg>';
}
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const key=k=>'<kbd>'+esc(k)+'</kbd>';
export function button(id,label,opts={}){
  return '<button type="button" data-do="'+esc(id)+'"'+(opts.value!==undefined?' data-value="'+esc(opts.value)+'"':'')+
    (opts.title?' title="'+esc(opts.title)+'" aria-label="'+esc(opts.title)+'"':'')+
    (opts.active!==undefined?' aria-pressed="'+(!!opts.active)+'"':'')+' class="'+esc(opts.css||'')+'"'+(opts.disabled?' disabled':'')+'>'+
    (opts.icon?icon(opts.icon,opts.size):'')+label+(opts.key?key(opts.key):'')+'</button>';
}
export const symbol=(id,name,title,value,css='glyph')=>button(id,'',{icon:name,title,value,css});
