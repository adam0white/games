// The closing notice at the top of the game, with Export my save and Import a save. /kit/ is served on the play
// site only; under a game's own dev or preview server the import fails quietly and the game runs without it.
import { SPEC } from './spec.js';
import('/kit/save-export.js').then(({ archiveNotice }) => archiveNotice(SPEC), () => {});
