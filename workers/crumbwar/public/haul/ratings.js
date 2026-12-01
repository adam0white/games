export const PROVISIONAL_GAMES = 5;
export const DAY_MS = 86_400_000;
export const botUnlockElo = bot => bot.elo - 100;

export function botListing(anchors, tier, { rating = 1500, provisional = true, earned = false, won = false, testerUnlock = false, testerGrant = false, used = 0, day } = {}) {
  const bot = anchors.bots[tier];
  const unlockElo = botUnlockElo(bot);
  const eligible = tier < 3 || earned || rating >= unlockElo;
  const unlocked = eligible || testerUnlock || testerGrant;
  let reason = 'eligible';
  if (bot.id === 'practice') reason = 'practice';
  else if (!unlocked) reason = 'locked';
  else if (!eligible) reason = 'tester-unlock';
  else if (used >= 3) reason = 'bot-cap';
  // Bots above you always count, so a player who has slid down can climb back. Only bots far below stop counting.
  else if (!provisional && rating - bot.elo > 200) reason = 'range';
  const rated = reason === 'eligible';
  return { id: bot.id, version: anchors.version, elo: bot.elo, unlockElo, unlocked, won, beaten: won || testerUnlock, rated, reason,
    day, ratedLeft: bot.id === 'practice' ? 0 : Math.max(0, 3 - used), k: rated ? (provisional ? 32 : 16) : 0 };
}
