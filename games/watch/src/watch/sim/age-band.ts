export type AgeBand = 'child' | 'young' | 'grown' | 'old';

export function ageBand(age: number): AgeBand {
  return age < 13 ? 'child' : age < 20 ? 'young' : age < 58 ? 'grown' : 'old';
}
