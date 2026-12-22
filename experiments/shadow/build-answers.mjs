// node experiments/shadow/build-answers.mjs : asks HF every situation once.
import { writeFile } from 'node:fs/promises';
import { ask, version } from '../kit/people/hf.js';
import { briefing, situations, keyOf, pack } from './people.js';

const out = {};
for (const s of situations()) out[keyOf(s)] = pack(ask(briefing(s)));
const body = `// Made by build-answers.mjs from Human Framework ${version}. Do not edit.\nexport const HF = '${version}';\nexport const TABLE = ${JSON.stringify(out)};\n`;
await writeFile(new URL('./answers.js', import.meta.url), body);
console.log(Object.keys(out).length, 'answers');
