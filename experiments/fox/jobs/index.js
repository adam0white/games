// Jobs are ordinary same-origin ES modules. The house can run while an
// optional pair of modules is missing. A gap never skips a predecessor.
import { jobs } from '../econ.js';

export const list = jobs.map(job => job.id);

const modules = id => Promise.all([
  import('./' + id + '/rules.js'), import('./' + id + '/view.js'),
  list.indexOf(id) >= 6 ? import('./' + id + '/text.js') : null,
]);

export async function loadJobs(load = modules) {
  const roster = new Map();
  await Promise.all(
    list.map(async (id, index) => {
      try {
        const [rules, view, text] = await load(id);
        if (
          rules.meta.id !== id ||
          rules.meta.number !== index + 1 ||
          (index >= 6 && (!rules.meta.parts?.length || !rules.bots?.styles?.length ||
            !rules.meta.parts.every(k => rules.bots?.isolate?.[k]?.length === 2) ||
            ![rules.carried, ...['careful', 'retry', 'sloppy', 'still', 'repeat', 'primary'].map(k => rules.bots?.[k])]
              .every(fn => typeof fn === 'function'))) ||
          ![rules.sets, rules.create, rules.replay, view.mount, view.thumb].every(
            (f) => typeof f === 'function'
          )
        )
          return index ? undefined : Promise.reject(Error('Incomplete job ' + id));
        const words = text?.words;
        const links = words?.links ?? (words?.link ? { lastLift: words.link } : {});
        roster.set(index + 1, { tips: words?.tip, keys: words?.keys, ...rules, ...view,
          linkNames: new Map(Object.entries(links).map(([k, label]) => [label, k])),
        });
      } catch (error) {
        if (!index) throw error;
        if (error.code !== 'ERR_MODULE_NOT_FOUND' && !(error instanceof TypeError)) console.error(error);
      }
    })
  );
  return roster;
}

export const roster = new Map();
export const jobsReady = loadJobs().then(loaded => {
  for (const [n, job] of loaded) roster.set(n, job);
});

export function companySize() {
  let n = 1;
  while (roster.has(n + 1)) n++;
  return n;
}
