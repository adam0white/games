// Keep a deliberate choice through travel. A trial, ship, companion or
// indoor route can temporarily take over the steering without writing here.
export const missionPin = (p, q) => 'task-' + p.story.generation + '-' + q.id;
export const selected = (p, rows, pin) => pin?.startsWith('task-') ?
  rows.find(q => !q.done && missionPin(p, q) === pin) : undefined;

// This is the seat’s record of a conversation it had. The nearby
// speaker still owns the offer and the check that permits each action.
export function plankEntry(w,p) {
  const q = w.ferryPromise;
  if (!q) return;
  const due = q.day + (q.step === 'give' ? 1 : 2);
  const task = { id:'plank', title:'The loose plank', campaign:'A promise to Mara', done:false, due };
  if (q.step === 'give') return { ...task, site:'crossing', npc:'ivo', topic:'assistance',
    text:p.pact?.npc === 'ivo' ? 'Settle Ivo’s job first. Give him 1 timber before dawn.' :
      'Give Ivo 1 timber at Bell Ferry before dawn.' };
  const when = q.day === w.day ? 'today or tomorrow.' : 'before dawn.';
  const line = q.step === 'report' ? 'Tell Mara it’s the third plank from the boat.' : 'Tell Mara you couldn’t ask Ivo.';
  return { ...task, site:'camp', npc:'mara', topic:'workday', text:line + ' Visit her ' + when };
}

// Preview a loss before the rest vote. Resting is still a valid choice.
export function dawnLoss(w,p) {
  const q = w.ferryPromise, job = p.pact;
  const note = q?.step === 'give' ? 'Rest now and you’ll miss Ivo.' :
    q && w.day > q.day ? 'Tell Mara before dawn or the errand ends.' : '';
  const order = job?.held && job.due === w.day+1 ? 'Resting will cost you ' + job.name + '’s job.' : '';
  return [note, order].filter(Boolean).join(' ');
}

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
