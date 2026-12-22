// Runs in the page after the Wolf skill and eating checks.
export function fillPracticeBar(s = window.__ant.s) {
  // A Pack wolf can eat again after the reset, before the next animation frame (PR 1103).
  s.items = s.items.filter(item => item.k !== 'wolf');
  s.player.xp = 99;
}
