// Jobs are ordinary same-origin ES modules. The house can run while an
// optional pair of modules is missing. A gap never skips a predecessor.
export const list = ['moon', 'bird', 'bite'];

const modules = (id) => Promise.all([import('./' + id + '/rules.js'), import('./' + id + '/view.js')]);

export async function loadJobs(load = modules) {
  const roster = new Map();
  await Promise.all(
    list.map(async (id, index) => {
      try {
        const [rules, view] = await load(id);
        if (
          rules.meta.id !== id ||
          rules.meta.number !== index + 1 ||
          ![rules.sets, rules.create, rules.replay, view.mount, view.thumb].every(
            (f) => typeof f === 'function'
          )
        )
          throw Error('Incomplete job ' + id);
        roster.set(index + 1, { ...rules, ...view });
      } catch (error) {
        if (!index) throw error;
        if (error.code !== 'ERR_MODULE_NOT_FOUND' && !(error instanceof TypeError)) console.error(error);
      }
    })
  );
  return roster;
}

export const roster = await loadJobs();

export function companySize() {
  let n = 1;
  while (roster.has(n + 1)) n++;
  return n;
}
