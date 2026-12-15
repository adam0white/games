// What Neighbours keeps on a device, for the save export at /saves/neighbours/.
export const SPEC = {
  game: 'neighbours',
  title: 'Neighbours',
  closes: '2026-12-15',
  // Who the player follows and the guide skip (src/App.tsx, src/ui/useVisitorSession.ts); not the name typed for feedback.
  local: ['alder-follow', 'neighbours-guide-skipped'],
  // The town, its previous copy, named towns and the save revision (src/ui/persistence.ts); a town prepared to receive a character (src/prepared-town-store.ts).
  dbs: ['alder-quay', 'neighbours-hf4-prepared'],
};
