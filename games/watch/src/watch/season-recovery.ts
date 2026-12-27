/** Explicit recovery of an existing local season page; never infer ownership from a seed or shelf head. */
import { canonicalPersona, matchesLifePreparation, portablePersonOwner } from '@adam0white/lab-client';
import { chapterPeople } from '../shared/cast-chapter.ts';
import type { Snapshot } from './sim/run.ts';
import { scenarioForState } from './sim/run.ts';
import type { PageInfo } from './store.ts';

export function canRestoreSeason(page: PageInfo, snap: Snapshot | null): boolean {
  try {
    if (
      page.kind !== 'season' ||
      !page.id.startsWith(`${page.chronicle}:`) ||
      !snap ||
      page.old ||
      snap.fileOrigin ||
      snap.castLocalOnly !== false ||
      snap.castAuthority?.mode !== 'shared' ||
      snap.scenario !== page.scenario ||
      snap.scenario !== scenarioForState(snap.state, snap.scenario) ||
      snap.seed !== page.seed ||
      snap.state.seed !== snap.seed ||
      !snap.state.castChapter
    )
      return false;
    const people = chapterPeople(snap.state.castChapter);
    const authority = snap.castAuthority;
    const owned = snap.castOwnership ?? {};
    if (!people.length || Object.keys(owned).length !== people.length) return false;
    return people.every(({ input, claim }) => {
      const { revision, ...body } = input.parent;
      const head = owned[body.castId];
      if (
        !claim ||
        !head ||
        authority.denied.includes(body.castId) ||
        authority.expectedHeads[body.castId] !== revision ||
        body.transfer.castPassport !== 'hf-portable-person/2' ||
        portablePersonOwner(input.parent) !== undefined ||
        portablePersonOwner(claim) !== 'watch' ||
        (input.peerOrder !== undefined && !matchesLifePreparation(input)) ||
        canonicalPersona(head) !== canonicalPersona(claim)
      )
        return false;
      // Receiving a portable person preserves the source's game and rules. Reconstruct
      // the receiving receipt without asking for a new write to the shelf.
      const { revision: _revision, ...payload } = claim;
      return (
        canonicalPersona(payload) ===
        canonicalPersona({
          ...body,
          parentRevision: revision,
          transfer: { ...body.transfer, portableClaim: { game: 'watch' }, life: input.life },
        })
      );
    });
  } catch {
    return false;
  }
}
