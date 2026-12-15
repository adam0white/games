# Dai's Morgan question fixture

`dai-morgan-seed7-1511.json.gz` is the complete current-engine export for game version `glance@hf417-2` (regenerated 2026-12-15 when saves stopped holding the engine history), using published Human Framework `4.17.0`, seed 7, no inputs, and native replay frontier minute 1511. It was generated in the game directory with Node 26.12.0:

```js
const state = replay(7, [], 1511);
const bytes = gzipSync(JSON.stringify(exportRun(state, '4.17.0')), { level: 9 });
```

SHA-256 of the gzip bytes: `0e69d7ff5a4fc41d7fd85b1b76f600d575e04c8dce2b84f65e86b06e4a9569e4`. The focused test regenerates and compares the complete uncompressed export bytes, proves the question first appears at this frontier, and checks that the original minute 1520 has the same undiscovered and available-talk conditions. The UI test still loads the stored run through the real current replay validation.
