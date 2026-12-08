// What this game keeps on a device, for the save export (experiments/kit/save-export.js). The game closes on
// 2026-12-22 (owner, 2026-12-08); on that day this folder becomes the page at /neighbours/ so the export stays reachable.
export const SPEC = {
  game: 'neighbours',
  title: 'Neighbours',
  closes: '2026-12-22',
  // Who the player follows and the guide skip (src/App.tsx, src/ui/useVisitorSession.ts); not the name typed for feedback.
  local: ['alder-follow', 'neighbours-guide-skipped'],
  // The town, its previous copy, named towns and the save revision (src/ui/persistence.ts); a town prepared to receive a character (src/prepared-town-store.ts).
  dbs: ['alder-quay', 'neighbours-hf4-prepared'],
};
