// Store only changes in availability. A private actor step can cross
// both the start and the end of a pause before either reaches the valley.
// Committed edges are discarded each tick. One horizon remains at most.
export function recordPauses(h, events) {
  for (const { person, at, data } of events) {
    if (data.kind !== 'body-change') continue;
    const { kind } = data.change;
    if (kind === 'downed' || kind === 'stood') {
      (h.pauses ??= []).push([person, kind === 'downed', at]);
    }
  }
}

export function applyPauses(h, through, change) {
  if (!h.pauses) return;
  const later = [];
  for (const edge of h.pauses) {
    if (edge[2] > through) later.push(edge);
    else change(...edge);
  }
  if (later.length) h.pauses = later;
  else delete h.pauses;
}
