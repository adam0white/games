import { words as host } from '../../text.js';
export const words = host.partsText.towns;

const W = words;
function prompt(g) {
  if (g.phase === 'end')
    return g.lost
      ? W.broken
      : g.mode === 'learn'
        ? W.learned
        : g.copy
          ? W.helper
          : g.mode === 'production'
            ? W.earned(g.work)
            : g.passed
              ? W.end
              : W.mode[g.mode];
  if (g.phase === 'ready')
    return g.mode === 'trick' ? W.startTrick : g.mode === 'production' ? W.startShow : W.start;
  if (g.copy) return W.helper;
  if (g.lesson) return g.lesson.reason === 'wrong' ? W.other : W.repeat;
  if (g.mode === 'learn') return (g.ready && !g.demonstrating ? W.hold : W.wait)[g.offer.loop];
  if (g.mode === 'production') return g.bank ? W.bankNow : g.offer.rare ? W.rare : W.loop;
  return W.together;
}
export function pieceAt(g, i) {
  return g.mode === 'trick' ? W.trickPieces[i] : i;
}
export function captions(g) {
  const end = g.phase === 'end',
    prod = g.mode === 'production',
    learn = g.mode === 'learn',
    trick = g.mode === 'trick';
  const f = g.feedback;
  const count = g.pieces.filter(Boolean).length;
  const found = g.pieces.length > 0 && (end || g.tickCount - g.last.tick < 110) && (!prod || g.i % 3 === 0);
  const index = pieceAt(g, found ? g.pieces.length - 1 : g.piece);
  const piece = W.pieces[index];
  const tile = (side) => {
    if (end) return '';
    const a = g.offer.films[side];
    if (!a.match) return prod ? W.opposite : '';
    if(learn)return g.ready && !g.demonstrating ? W.here : W.watch;
    const sign = g.open[side] ? W.tap : g.ready ? W.closed : W.watch;
    return prod ? (a.far ? W.far : W.near) + ' · ' + sign : sign;
  };
  return {
    line: prompt(g),
    live: W.live(W.towns[g.live.id]),
    status: prod
      ? W.chain(g.chain)
      : learn
        ? W.lesson(g.hits)
        : trick
          ? W.step(Math.min(g.i + 1, 3), 3)
          : W.crowd,
    count: prod ? W.stake(g.work) : learn ? W.practice : trick ? W.count(g.hits, 3) : W.found(count),
    piece: found ? (g.pieces.at(-1) ? W.won(piece) : W.missed(piece)) : piece,
    left: W.towns[g.tiles[0].id],
    right: W.towns[g.tiles[1].id],
    leftCue: tile(0),
    rightCue: tile(1),
    feedback: f ? W.feedback[f.kind] : '',
    timing: f && f.dt !== null ? W.timing(f.dt) : '',
    intro: g.phase === 'ready' ? W.intro(g.air) : '',
    bank: g.bank ? W.bankNow : '',
    next: prod && !end ? W.next((g.i % 3) + 1) : '',
  };
}
