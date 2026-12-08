// What this game keeps on a device, for the save export (experiments/kit/save-export.js). The game closes on
// 2026-12-22 (owner, 2026-12-08); on that day this folder becomes the page at /smallworks/ so the export stays reachable.
export const SPEC = {
  game: 'smallworks',
  title: 'Small Works',
  closes: '2026-12-22',
  // The workshop, its outcomes and journal (src/workshop-storage.ts), intro skips; not the name typed for feedback.
  local: ['small-works-'],
  skip: ['small-works-hf-lab-feedback-name'],
  // A save written before the database existed stays in localStorage under these keys.
  saves: ['small-works-cast-local-v2', 'small-works-cast-outcomes-v1', 'small-works-source-journal-v2'],
  dbs: ['small-works-saves-hf4'],
};
