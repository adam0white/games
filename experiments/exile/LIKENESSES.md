# Exile character art

On 28 December 2026 Adam selected **Measured profile** and **Revised fit** after comparing both in conversation, profile and full figure. Keep the Chisel lighting and shadows. Use the same facial geometry at rest and during speech. High adds one local subdivision pass. Keep the traveller’s saved face, hair, mark and dye choices independent.

On 29 December 2026 Adam chose B in both portrait comparisons. Keep the fuller lips, the softer seam and the different mouth shapes. Use the fuller nose and round the lips on “ooh” in both renderers. Voice casting was a separate trial.

## Faces

The base comes from the project’s Blender script in `scripts/exile-blender-face.py`. In `frontier/art/midface.js`, the close face shares the original cheek and nose bridge vertices. The nostril rings turn inward. The lips continue around both corners into a closed oral cavity. The upper lip, lower lip and tongue have separate controls. The lower lip and tongue inherit the jaw. Speech timing comes from `articulation.js`. It samples a supplied speech track or estimates pronunciation from the written line.

The Blender Studio Human Base Meshes v1.4.1 male and female profile cross sections gave a useful scale reference. The tip of the nose projected about 9 and 10 mm ahead of the upper lip in those two heads. The selected face uses original control points. No Blender Studio vertices or textures ship with the game. The Mara regression samples the surface with rays in head coordinates and measures about 9 mm in both modes. This check concerns Mara and those reference profiles only.

`subdivision.js` caches face topology and refines the near surface. Boundary triangles share split edges, including when an adjacent triangle lies outside the refined area. Use all four influences on the new vertices. The distant head keeps a coarse nose with the same projection. Passing wayfarers use the smaller street rig.

In both renderers the matte paint inside the nostrils and lip corners attenuates the cool sky reflection. Ordinary skin keeps the full reflection at five sheen units. Check the corners while Mara speaks in close view. Blue glints there can look like gaps in the lips.

## Lip shape and movement

The first eight adults have independent mouth proportions in [likeness.js](frontier/art/likeness.js). Their identities carry the shape, including when a sibling leaves the throne. New residents take their curve from their own features. The fitting still chooses the traveller’s lip cut. Keep the lip width adjustment separate from jaw width.

Use [the adult 3D measurements in Table 1](https://plasticsurgerygroup.co.uk/media/1q3nmp4j/3d-stereophotogrammetry-quantitative-lip-analysis.pdf#page=6) for scale. The closed mouths in that sample averaged 50.1 mm wide and 16.2 mm high across the vermilion. The sample describes one group of adults. Individual faces differ.

Measured on 29 December 2026, in millimetres before the actor’s height scale. In the posed High mesh, measure width between the two commissures on the contact ring. At the centre, take each red border halfway between the last transition ring and the first fully pigmented ring. Measure philtrum length vertically from the base of the septum to the upper border. Compare the same corners in the quiet and welcome poses.

| Person | Width | Red height | Philtrum | Corner travel, left and right |
| --- | ---: | ---: | ---: | ---: |
| Mara | 52.9 | 17.1 | 13.7 | 5.6 and 4.9 |
| Oda | 51.2 | 16.5 | 15.2 | 3.7 and 4.3 |
| Tam | 58.8 | 15.2 | 14.8 | 3.3 and 3.9 |

The lip margins roll toward one another at the sides on rounded vowels. The lower margin tucks behind the upper incisors on F and V. The tongue lifts behind them on T and advances between the arches on TH. On wide vowels the dorsal surface rises behind the lower lip. The cheek grain follows the curved face. A planar cloth projection compressed the grain on one cheek. The nasolabial fold moves with the skin.

The [likeness checks](../../scripts/exile-likenesses.test.mjs) cast rays through the posed mesh. They check the visible pigment against the surrounding skin and the order of lip, tongue and tooth on TH. The pigment check measures perceived width of the colour band and can include its feathered edge. Its result differs from the anatomical border measured above. A separate check compares UV density on both cheeks. All three failed on the previous mesh under the same speech timing.

On 29 December 2026 we checked the three heads above at 218 ms into “Ooh” in the welcome pose. The [aperture test](../../scripts/exile-likenesses.test.mjs) counts rays reaching the cavity at the centre and 8 mm to each side. In Full and High the centre showed 10.5–12 mm of cavity and neither side exceeded 2.5 mm. On Mara at Full the previous mesh showed 5.5 mm on the left. Disabling lateral compression increased that to 9.5 mm. The new lip margins preserve the closed dimensions above. The alar groove is deeper and the wings follow the cheek. Mara’s measured nose projection remains 9.0 mm at High and 9.1 mm at Full.

The eyelid opening is slightly taller, with the upper arch highest toward the nose. Check Oda and Tam in Medium conversation and the [blink test](../../scripts/exile-faces.test.mjs) across fitted faces. Keep iris colour and gaze independent of the lids.

Tam wears five tapered locks above the lip. To check the fit, compare projected hair depth with the front of the upper lip on a 0.25 mm grid. We checked 17 speech poses on 29 December 2026. Across three expressions at Full and High, the previous moustache covered part of the upper lip in 10 of 102 frontal samples. The new one left it clear in all 102. A second pass used High and the welcome expression with yaw at −14°, 0° and 14° and pitch at −9°, 0° and 9°. Cover fell from 19 of 153 samples to zero. These counts only describe the sampled views.

In the 2.2 test build we checked Mara, Oda, Safiye, Tam and Nell on
seed 87201 at 1280 × 800 with River light and High quality. Each had six
poses at Medium and Close in Unity and Three.js. All 120 poses matched
the selected study. The 24 crops of Tam changed after the moustache
adjustment. Substituting the study’s beard alone reproduced all 120
reference crops pixel for pixel.

## Listening and speaking

In 2.3 the lids cover the iris during a blink. Speakers make short glances
between gestures and return to the listener. The [speech track](frontier/art/articulation.js)
lets the jaw settle in a pause. A question can land on a different beat
from a statement. The public game uses timing derived from text. The private
recordings are absent from the game.

For a recorded performance, mark the last word of each question in
`track.questions` with a time in seconds from the start of the clip.
Use increasing times strictly between zero and `duration`. The gaze
uses the same clock as the phonemes. A missing or invalid list leaves
the lip movements intact. Reduced motion suppresses the look.

The ride tutorial brings the speaker closer on tall phones at Medium.
Ordinary conversations keep more space for hands and tools. In the
390 × 844 comparison, moving the camera in further put Mara’s rope
hand behind the choice card. Ivo and Varric have separate locks above
the lip so that the beard no longer moves like one solid piece.

[Delivery](frontier/art/articulation.js) leaves short replies to the face. A free hand starts moving 460 ms before a selected accent and settles within 680 ms afterwards. A new line lets an unfinished gesture return over 440 ms. [Mara](frontier/art/chores.js) follows the moving strap with her free hand. The [speech tests](../../scripts/exile-speech.test.mjs) check her fingertips, grip, interruptions and reduced motion.

On 28 December, Mara's opening at seed 321 lasted 16 seconds. In Chromium at 1200 × 740 with Medium and River light, her projected palm travelled up to 137 CSS pixels while speaking and 12 while listening. The old Unity listening pose travelled 144. At 390 × 844 the new movement was 93 and 7 pixels. Both renderers agreed within one pixel. These phone dimensions ran on the Mac.

For mouth visibility, sample a 10 × 12 CSS pixel area around the centre of the lips during the first 5.6 seconds. Using the [actor check](../../workers/exile/check-unity-actors.mjs) thresholds for jaw angle and luma, Unity averaged 7.3 dark pixels open and 1.6 closed on desktop, 5.2 and 0.1 at phone size. Three.js averaged 30.2 and 5.1 on desktop, 18.7 and 2.4 at phone size. Compare each renderer with its own closed pose. Lighting affects the count.

The [portrait camera](frontier/view.js) follows the eye socket as a seated speaker leans forward to stand. An unquoted receipt keeps the resident listening in place. With reduced motion the pose can change in one frame. The [portrait check](../../workers/exile/check-portraits.mjs) switches Mara between rest and haul and checks that the camera keeps up.

When the two shots show opposite sides of the same person, [interpolate](frontier/frame-change.js) their projected position and log depth. A straight line between camera positions can run through the face. The [camera test](../../scripts/exile-camera.test.mjs) interrupts the turn and drags the view on return. The [traveller check](../../workers/exile/check-traveller.mjs) measures both turns between the title and the fitting, then checks the camera stays fixed during edits.

## Clothing and movement

`figure.js` sets shoulder spacing and build. `tailoring.js` fits the collar and pins. The bone origins at the wrists remain compatible with hand tools and the riding pose. Keep the crown and knot connected in profile. The hanging braid shares the head near the root and follows a chest joint lower down. The shoulder braid wraps the scarf. The hood follows the collar at its lower edge.

The tunic panels converge inside the belt. Each pouch follows its own thigh on a leather tab. A free hand arcs outside the purse on its way up. When Oda listens, her spindle follows a small breath. When she resumes spinning, the full stroke returns. Safiye keeps the spool above the fletching and the arrow in front of her cuff.

The guard carries the shield ahead of the shoulder during patrol and in the saddle. A back-mounted pole follows the leather loop on the coat or cloak. It slides along its own axis when the wearer sits. A loaded cloak flares less at speed.

On 29 December 2026 the [likeness checks](../../scripts/exile-likenesses.test.mjs) caught six failures on the previous bodies. The guard’s sleeve crossed the board. Oda’s crook crossed her cloak. Mara’s hand crossed her purse and the tunic covered the back of her belt. Oda kept spinning as she listened. Safiye’s arrow passed through her cuff. To check the changes in motion, run the actor check below and inspect both sides of the patrol stride. The shaft can overlap the shield in projection even when the meshes stay apart.

Two leather loops on the shield hold the guard’s spear. The axe uses closer loops so the metal bindings clear the top strap. `gear.js` defines the shaft in shield coordinates. `pose.js` applies the same transform after the cloak moves. Crouching slides the shaft through the loops. `swing.js` keeps the long heel outside the shoulder and raises the point toward the centre line. The shaft regression traces the axis and a ring outside the grip against the posed shield triangles. The previous guard failed on the first idle frame. The mounted traveller’s axe failed on the first ride frame. The cape and forearm check casts rays through the actual board. It caught the captain’s hem crossing the rim in the saddle. The rim now rises over the pleats, and a prone character sets the shield clear of the arm.

A 210° turn in the fitting exposed the scabbard through Rowan’s cape. The blade-side hem now turns under the belt. The empty scabbard moves back as the wearer crouches. The off hand steadies the pommel during travel and carries the shield forward when the weapon comes out. The grip check measures the nearest hand surface to the pommel on four blades. A mounted cloak lifts over the bedroll. The saddle test uses ray intersections with the horse’s posed mesh.

During a roll the traveller tucks both arms beside the hips. The forearm turns around the line from the elbow to the palm to keep the fingers around a level shaft. The empty sheath swings across the hips under the cloak. Check both the distance and the angle of the grasp. A handle can turn across the fingers even when its centre sits in the palm.

The starter fitting at seed 87201 put the soles within 1 mm of the visible terrain at three turns. The broad contact shadow appeared behind the boots from the low camera. The local traveller now adds an instanced contact at each heel and toe while standing. A first-person walk from Greywood to Bell Ferry showed the same gap under Tamsin and Ivo. Up to four residents within seven metres share the extra contacts. Seated residents receive them under the seat and grounded heels. The Unity renderer adds a smaller second patch at each boot contact to compensate for its lighter linear blend. Both renderers reuse the same texture and draw call at all quality levels.

The shared skin skips the leading tool triangles when the player is empty-handed. Recheck the active range on tool changes, especially when switching detail in a conversation. The cloth and mail channels share one texture with skin and hair. Keep linear colours and the `portrait` and `sheen` attributes when converting a skinned mesh.

## Verification

Run the targeted checks from the games checkout.

```sh
node lab/scripts/suite-lock.ts -- node --test scripts/exile-{art,faces,speech,likenesses}.test.mjs
```

The silhouette test detects the detached knot on Nell’s earlier fit. The turn test catches the previous braid entering the shoulder. The profile check rejects the earlier nose projection. The speech and portrait tests cover contact, blink and detail changes.

Use a local server with the Unity browser build and the local fixture host enabled. Run each browser check in Chromium and WebKit.

```sh
for engine in chromium webkit
do
  PLAYWRIGHT="$PWD/lab" node workers/exile/check-portraits.mjs "$engine" http://127.0.0.1:4563
  PLAYWRIGHT="$PWD/lab" node workers/exile/check-unity-contacts.mjs "$engine" http://127.0.0.1:4563
  PLAYWRIGHT="$PWD/lab" node workers/exile/check-unity-actors.mjs "$engine" http://127.0.0.1:4563
done
```

The contact check projects each boot’s lowest skinned vertex into the Unity frame. It requires less than 2 mm of separation or penetration and at least 10% lower luma directly under the sole than on nearby soil. It samples the traveller from two angles in the fitting, then walks to Tamsin in first person. It runs at Standard on desktop and Light in both phone orientations. The extra patches raised Tamsin’s weakest contact from 8% to 35% on desktop and from 7% to 21% in landscape in Chromium. All 36 boot samples passed in Chromium and WebKit on the development Mac.

For a visual check, use seed 87201 and walk from Greywood Camp to Bell Ferry in first person. Check Tamsin on the road, Ivo with the net and Lute on the seat. At 1200 × 740 Chromium selected Unity for both Auto and High. In WebKit, Auto selected Three at Light for 390 × 844 and High selected Unity for 844 × 390. Those phone layouts ran on the Mac.

The actor check runs the Unity player at High on desktop and Light in landscape. It compares the visible opening between Mara’s lips in open and closed jaw frames. It then equips the traveller with mail and a spear at seed 87201. The brown shaft should appear in front of the blue shield at over 80% of the sampled points. Moving the shaft behind the shield dropped this measure to 62% on the development Mac. The check also tests the skinned shield against the shaft axis while stowed, mounted, blocking, striking and rolling. It measures both grips in the three active poses and the direction of each palm through the roll. These geometry checks read the posed model that the game sends to Unity. The mouth and shaft samples come from the Unity image.

On the development Mac, a sample of the eight first residents and two travellers used 4,650 KiB of vertex and index arrays at Full and 6,315 KiB at High. Their combined near draws contained 143,286 and 207,546 triangles. Median initial construction per actor was about 3.7 and 4.5 ms. Median animation and matrix update took about 0.009 ms in Node. These measurements exclude GPU work, browser presentation and Unity transfer.
