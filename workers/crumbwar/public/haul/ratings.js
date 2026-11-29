// Only settled human ranked games establish a rating.
export const PROVISIONAL_GAMES = 5;
export const botUnlockElo = bot => bot.elo - 100;

// Without a guest, the lobby shows the same ladder a new guest will receive.
export function botListing(anchors, tier, { rating = 1500, earned = false, used = 0 } = {}) {
  const bot = anchors.bots[tier];
  const unlockElo = botUnlockElo(bot);
  const unlocked = tier < 3 || earned || rating >= unlockElo;
  let reason = 'eligible';
  if (bot.id === 'practice') reason = 'practice';
  else if (!unlocked) reason = 'locked';
  else if (used >= 3) reason = 'bot-cap';
  else if (Math.abs(bot.elo - rating) > 200) reason = 'range';
  const rated = reason === 'eligible';
  return { id: bot.id, version: anchors.version, elo: bot.elo, unlockElo, unlocked, rated, reason,
    k: rated ? 16 : 0 };
}
