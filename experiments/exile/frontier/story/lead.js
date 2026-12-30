// Keep a deliberate choice through travel. A trial, ship, companion or
// indoor route can temporarily take over the steering without writing here.
export const missionPin = (p, q) => 'task-' + p.story.generation + '-' + q.id;
export const selected = (p, rows, pin) => pin?.startsWith('task-') ?
  rows.find(q => !q.done && missionPin(p, q) === pin) : undefined;

export function leadMission(p, rows, pin) {
  const chosen = selected(p, rows, pin);
  if (chosen) return chosen;
  // The story already orders commitments, then the last charter the
  // player worked on. Family scenes can lead a quiet new household.
  const first = rows.find(q => !q.done && !q.optional);
  if (first && !['bread', 'river', 'crown'].includes(first.id)) return first;
  const s = p.story;
  const coat = rows.find(q => q.id === 'coat' && !q.done);
  if (first) return coat && s.coat && s.generation > 1 && !s.lastCampaign ? coat : first;
  const keys = rows.find(q => q.id === 'keys' && !q.done);
  if (keys && s.handover) return keys;
  if (coat) return coat;
  if (keys && !s.heir && !s.coat?.end) return keys;
  // Leave debts, the barn and the toll book for a deliberate choice.
  return rows.find(q => !q.done && !['coatReturn','shelf','secondKey'].includes(q.id));
}
