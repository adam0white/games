// Bare night (round seventeen, the meta knob, opened last). It takes help away, one layer a step; the page reads r.v.bare (index.html
// bareStep). 1: no hazard outlines, rim glints or edge glows. 2: and no warnings, hints or the lit route. 3: and the HUD is not drawn
// (hearts, flame meter, dawn bar; their screen-reader text stays). 4: and no sound cues. Pause stays, the result card always shows, and
// it never applies to Today's river or the endless river (story nights only, as every modifier). The sim is not touched.
export default {
  id: 'bare', bit: 12, group: 'meta', conflicts: [],
  name: { en: 'Bare night', tr: 'Çıplak gece' },
  rule: { en: 'Take the help away, a layer a step: outlines, then warnings, then the HUD, then sound cues.', tr: 'Yardımı katman katman kaldır: çizgiler, sonra uyarılar, sonra gösterge, sonra ses ipuçları.' },
  steps: [['0', 0], ['1', 1], ['2', 2], ['3', 3], ['4', 4]], def: '0', legacy: '1',
  label: code => code === '0' ? { en: 'Off', tr: 'Kapalı' } : code,
  k: () => ({}),
  nums: () => [], // the sheet shows what each step hides (words bareWhat_<n>)
};
