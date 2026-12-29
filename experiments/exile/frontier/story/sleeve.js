// The coat is drawn in inks on the family page. One fold and the gloved
// hand pull together. No timing input, sound or animation is required.
const cloth = `
<path fill="#173541" d="M7 20Q32 0 76 6L159 14L172 57Q104 75 14 62Z"/>
<path fill="#356374" d="M13 13Q50 5 83 9L148 17L152 53L75 61L18 56Z"/>
<path fill="#284859" d="M15 31Q88 20 113 33L144 53L80 59L18 54Z"/>
<path fill="#538080" d="M11 14Q42 5 83 9L120 15L50 14Z"/>
<path fill="#17333e" d="M19 43L79 48L44 50L15 47ZM63 21L114 26L65 26Z"/>
<path fill="none" stroke="#84a79d" opacity=".63" d="M16 22L68 19M38 38L83 41M65 16L95 18M45 51L89 52M30 29L58 26"/>
<path fill="#1b3944" stroke="#132937" stroke-width="2" d="M79 19L141 19L142 45L112 55L81 45Z"/>
<path fill="#446c73" d="M80 23L139 20L140 43L112 52L82 44Z"/>
<path fill="none" stroke="#ecbc76" stroke-width="1.55" stroke-dasharray="4 4" d="M84 27L86 42L112 49L131 43M44 14L48 55"/>
<path fill="#152c38" d="M83 23L138 19L140 24L99 26Z"/>
<path fill="#cd8d56" d="M98 35Q95 30 100 29L136 25L138 33L102 39Z"/>
<path fill="#0c1b24" d="M99 35Q99 31 104 30L136 27L136 32L101 37Z"/>`;
const glove = `
<path fill="#0b202a" opacity=".56" d="M106 40L139 27L172 27L214 35L241 25L241 57L199 63L162 62L136 50L115 48Z"/>
<path fill="#d39a57" stroke="#422f26" stroke-width="1.65" d="M230 22L195 26Q183 24 166 21L139 18L118 21Q111 23 117 29L143 29L156 32L111 32Q104 36 110 41L145 43L141 49Q140 55 148 56L157 58Q162 62 171 60L198 56L232 55Z"/>
<path fill="#ab663e" d="M112 39L151 39L166 43L183 52L169 47L158 57L146 54L151 42L112 41ZM146 26L164 32L152 32L141 29L117 28Z"/>
<path fill="#e9b977" d="M117 24L139 20L167 23L184 30L163 28L145 23L120 26ZM111 35L144 33L154 36L115 37Z"/>
<path fill="none" stroke="#855031" stroke-width="1.5" d="M186 37L171 45L159 45L151 52M178 47L166 50L161 56M151 27L149 31M137 35L136 41"/>
<path fill="#884b3a" stroke="#422f26" stroke-width="1.4" d="M203 23L227 17L232 57L202 59L196 48L196 34Z"/>
<path fill="#ad6846" d="M207 24L225 20L224 32L204 36Z"/>
<path fill="none" stroke="#f2c080" stroke-dasharray="3 3" d="M201 39L203 50L207 56M221 23L225 45"/>
<path fill="#21404c" d="M228 15L249 10L249 59L229 58L223 28Z"/>`;
const loop = `
<path fill="none" stroke="#513126" stroke-width="8" d="M104 34Q112 8 126 23Q134 34 125 50"/>
<path fill="none" stroke="#dfa559" stroke-width="5" d="M104 34Q112 8 126 23Q134 34 125 50"/>
<path fill="none" stroke="#ffdf9d" stroke-width="1.75" stroke-dasharray="3 2" d="M103 34Q111 8 126 23Q134 34 124 49"/>
<path fill="none" stroke="#e58b52" stroke-width="2.5" d="M121 46L129 50M122 50L128 53M102 31L108 34"/>`;
const ash = `
<path fill="#161e23" opacity=".81" d="M73 23L68 17L90 24L81 28L103 31L99 37L82 32L83 37L58 26Z"/>
<path fill="#f9e7bf" opacity=".8" d="M25 37L52 31L46 36L63 38L47 41L53 43L36 44Z"/>
<g fill="#f9e7bf"><circle cx="33" cy="32" r="1.7"/><circle cx="61" cy="42" r="1.2"/>
<circle cx="53" cy="47" r="1.2"/><circle cx="21" cy="43" r="1.7"/></g>`;

export function sleeve(panel, stage) {
  if (!['loop', 'ash', 'pull', 'count'].includes(stage)) return '';
  const tug = stage === 'pull' || stage === 'count';
  // A live reprice can replace the panel mid-gesture. Don't add a third
  // pull or play the answer twice on the next projection.
  if (tug && panel.coatReceipt !== panel.reply) {
    panel.coatReceipt = panel.reply;
    panel.coatPullTime = performance.now();
  }
  const elapsed = tug ? Math.min(1600, Math.round(performance.now() - panel.coatPullTime)) : 0;
  return '<figure class="coatPage' + (tug ? ' tug' : '') + '" style="--elapsed:-' + elapsed + 'ms">' +
    '<svg viewBox="0 0 ' + (tug ? 243 : 177) + ' 70" aria-hidden="true">' +
    cloth + (stage === 'ash' || stage === 'count' ? ash : '') +
    '<g class="fold">' + (tug ? glove : '') + loop + '</g></svg>' +
    (tug ? '<figcaption>Two pulls</figcaption>' : '') + '</figure>';
}
