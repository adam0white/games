import { read, write } from '../../kit/save.js';

const options = {
  home: { values: ['climb', 'doors', 'arena'], def: 'climb' },
  botTips: { values: ['on', 'off'], def: 'on' },
  grooves: { values: ['on', 'off'], def: 'on' },
  cloth: { values: ['off', 'on'], def: 'off' },
};

export function haulSettings(settings, rec) {
  for (const [id, { values }] of Object.entries(options)) {
    const key = `haul:set:${id}`;
    if (read(key) !== null) continue;
    const previous = read(`crumbwar-haul:set:${id}`);
    if (values.includes(previous)) write(key, previous);
  }
  return settings('haul', options, { rec });
}
