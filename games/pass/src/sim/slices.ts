/**
 * Long work as short pieces. A sliced function does its work in the same order as before and pauses between
 * framework steps, yielding where it has got to. `drain` runs every piece at once, so the plain
 * functions and the sliced ones share one body and cannot disagree.
 */
/** Where a pause falls: the kitchen minute reached, or the cook who is answering next. */
export type Pause = number | { answering: string };
export type Slices<T> = Generator<Pause, T, void>;

export function drain<T>(work: Slices<T>): T {
  for (;;) {
    const piece = work.next();
    if (piece.done) return piece.value;
  }
}
