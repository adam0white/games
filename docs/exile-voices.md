# Exile 2.3 · Mara and Oda

The first ride, the camp decision and Oda's crowded barn have twelve recorded lines. The subtitles and choices work without audio. Replay repeats the last spoken line without repeating a decision or extending a visit. The voiced dialogue switch is local. Game sound also mutes speech.

## Origin

On 2026-12-30 we wrote the English dialogue, designed two fictional voices with [Voice Design](https://elevenlabs.io/docs/api-reference/text-to-voice/design) (`eleven_ttv_v4`) and used [speech with timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps) (`eleven_v4`). The output came from an active paid Starter subscription. No actor was cloned. We excluded free-plan audio, auditions, reference recordings, voice IDs and account details. The game makes no synthesis requests. It fetches individual files from the game origin.

Before replacing a take, check the [model list](https://elevenlabs.io/docs/overview/models), [publication terms](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform), [ElevenAPI terms](https://elevenlabs.io/elevenapi-terms) and [beta exclusions](https://elevenlabs.io/bsa). Keep experimental or free-plan output out of the release. Recheck the account, current service terms and spend approval each time.

| Take | SHA-256 of issued MP3 | Bytes | Credits |
|---|---|---:|---:|
| wreck | 3202d91b8bdae11db9cf527531853a014fbac6b0c5bc379edf75c194394c4fbc | 281329 | 101 |
| ride | 00df276185651c47c0582d9361369ce3b373357d1c27b069df28610b83e960e8 | 139223 | 58 |
| offer | f45bb872deb74d41210aaa918639d9e981702576dccfbd5124f3b9dc5bf277fd | 144238 | 72 |
| breakfast | f2748a750a6e97c2af2ed1686e802fa14e9261d48c06838184d7f251a99fefef | 176421 | 62 |
| heard | 9a8799421f02beff312e3d67267c95754af6d8052f3836fc37c62752d8806602 | 52287 | 17 |
| fifth | 4246778294f77003f7ed712208056263863ca6b967b40bafb8d6bb64aaadd276 | 47272 | 19 |
| grain | 0c8d3ceabf577e63ef7a524daaf5fa6096839c468e0d0e5e0ea66a446521daf5 | 99517 | 45 |
| cart | 812c0cca2d3735a0d22a584eb0d583611cc8b29c6db08f03dae98300db61f9e9 | 127938 | 51 |
| letter | ed6136c813f8d00a4630d3aa376b2f4aa33cff1b50e9bf1af8325187b91ac16a | 100771 | 43 |
| loft | 3894267d4988d289edb43b04b0f9d973c09476e4f38a23a70ee00152c2a2e61a | 155941 | 68 |
| sixth | d72f515a33e4acd37d70c44659c891bf94f7576347bd9b720c0438fa492a66cb | 39331 | 17 |
| shift | 63025787ddba0246660b77c2d9c2f02d131dc3af5a33062202026dd8a177ea51 | 43510 | 19 |

## Timing and checks

1. Match the speaker and the exact caption. Keep directions and pronunciation hints out of captions. Record the response in the same acoustic setting as the question. Listen to the handoff and the last sound of each sentence.
2. Align the word intervals to character timestamps. Check each word's phonemes and pauses by ear. Use the ARPABET targets in `art/articulation.js`. Mark bilabial closures and rounded vowels separately. Mark questions by time.
3. Sample pitch and intensity in 45 ms windows at 10 ms intervals. Weight stressed syllables by local emphasis. These values guide blinks, nods and gestures. They don't classify emotions. The scene sets the expression.
4. Measure each take's integrated loudness and peak. Set playback gain toward −21.6 LUFS, capped at −2 dB peak. Ship the original audio bytes and the timeline in `frontier/voices`. Compare normal speed, half speed, a long rendering frame and reduced motion.
5. Run `node --test scripts/exile-{voice,phonemes,speech,talk-terms}.test.mjs`. With the experiments served on localhost, run `node workers/exile/check-voice.mjs chromium http://127.0.0.1:4563` and repeat in WebKit. Exercise the trip with `check-ride.mjs` too.

The audio clock drives the face. A late or failed load falls back to text timing. Leaving, hiding the game or changing the line cancels the source. Old saves keep the original decision text. No dialogue state or recorded sample enters the simulation.
