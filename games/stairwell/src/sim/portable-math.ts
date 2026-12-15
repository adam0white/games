// biome-ignore lint/suspicious/noApproximativeNumericConstant: Pin the binary64 coefficient for this edition.
const LN2 = 0.6931471805599453;

export function portableLogOdds(credence: number): number {
  if (!(credence > 0 && credence < 1)) throw new RangeError('Credence must be between zero and one.');

  let odds = credence / (1 - credence);
  let scale = 0;
  while (odds >= 2) {
    odds /= 2;
    scale++;
  }
  while (odds < 1) {
    odds *= 2;
    scale--;
  }

  // log(odds) = 2(z + z³/3 + z⁵/5 + …), for z = (odds − 1)/(odds + 1).
  // With 1 ≤ odds < 2, z < 1/3 and the tail after 18 terms is below 2e−19.
  // Each arithmetic operation has specified binary64 rounding in JavaScript.
  const z = (odds - 1) / (odds + 1);
  const square = z * z;
  let term = z;
  let sum = z;
  for (let denominator = 3; denominator <= 35; denominator += 2) {
    term *= square;
    sum += term / denominator;
  }
  return scale * LN2 + 2 * sum;
}
