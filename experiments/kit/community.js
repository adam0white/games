// Community links for the site's own pages (/today/). Each is off until the owner sets it up (Discord on since 2026-12-01); while off, the page draws
// nothing for them at all (no hidden form, no dead button). scripts/today.test.mjs checks that.
//   newsletter: false, or the https address a sign-up form posts to (an `email` field, POST). Picking a provider is an
//               owner decision: it stores a new kind of personal data (AGENTS.md, "a new kind of personal data").
//   discord:    '', or the https invite link of the site's Discord server.
// No payment or tip link belongs here: those go through kit/income.js and its switch.
export const COMMUNITY = Object.freeze({ newsletter: false, discord: 'https://discord.gg/nrGeCnhXFH' });

const https = v => typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v);
export const newsletterOn = (c = COMMUNITY) => https(c.newsletter);
export const discordOn = (c = COMMUNITY) => https(c.discord);

// Where a player asks for another language (community thread, 2026-12-01): the #language-requests channel of the site's
// Discord server. The language button's request form links here (kit/lang.js). '' hides the link.
export const LANG_DISCORD = 'https://discord.gg/nrGeCnhXFH';
