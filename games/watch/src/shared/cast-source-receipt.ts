/**
 * What a person who leaves says of the run they left: the engine, the time, and a SHA-256 of the whole state at that
 * moment. The run itself is not kept beside the person. Its seed and input log give it again, and it is megabytes.
 */
import { castRole } from './cast-chapter.ts';

export const SOURCE_RECEIPT = 'hf-run-check/1';

/** Refuses a person whose receipt does not name this game, this role and the moment they were read at. */
export function checkSourceReceipt(game: string, castId: string, transfer: Record<string, unknown>): void {
  const receipt = transfer.checkpoint as Record<string, unknown> | undefined;
  if (
    transfer.castPassport !== 'hf-portable-person/2' ||
    transfer.sourceRole !== castId.split('.')[2] ||
    receipt?.kind !== SOURCE_RECEIPT ||
    receipt.person !== castRole(game, castId) ||
    typeof receipt.engine !== 'string' ||
    !Number.isSafeInteger(receipt.sourceAt) ||
    typeof receipt.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(receipt.sha256)
  )
    throw new Error('The source receipt does not fit this person.');
}
