import { portableWriteBlockers } from '@adam0white/lab-client';
import { RESIDENTS, type Rid } from '../sim/building-cast.ts';

const blockers = (id: Rid) => portableWriteBlockers(RESIDENTS[id].castId, 'stairwell');
/** True while another game that shares this person runs a version that cannot read the shared history. */
export const portableWriteBlocked = (id: Rid): boolean => blockers(id).length > 0;

export function requirePortableWrite(id: Rid): void {
  const blocked = blockers(id);
  if (blocked.length)
    throw new Error(
      `This person is read-only until ${blocked.join(', ')} supports safe shared histories. Keep the source chapter.`,
    );
}
