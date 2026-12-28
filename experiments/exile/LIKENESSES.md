# Exile character art

On 28 December 2026 Adam selected **Measured profile** and **Revised fit** after comparing both in conversation, profile and full figure. Keep the Chisel lighting and shadows. Use the same facial geometry at rest and during speech. High adds one local subdivision pass. Keep the traveller’s saved face, hair, mark and dye choices independent.

## Faces

The base comes from the project’s Blender script in `scripts/exile-blender-face.py`. In `frontier/art/midface.js`, the close face shares the original cheek and nose bridge vertices. The nostril rings turn inward. The lips continue around both corners into a closed oral cavity. The upper lip, lower lip and tongue have separate controls. The lower lip and tongue inherit the jaw. Speech timing comes from `articulation.js` and follows the written line. It estimates pronunciation without audio.

The Blender Studio Human Base Meshes v1.4.1 male and female profile cross sections gave a useful scale reference. The tip of the nose projected about 9 and 10 mm ahead of the upper lip in those two heads. The selected face uses original control points. No Blender Studio vertices or textures ship with the game. The Mara regression samples the surface with rays in head coordinates and measures about 9.5 mm in both modes. This check concerns Mara and those reference profiles only.

`subdivision.js` caches face topology and refines the near surface. Boundary triangles share split edges, including when an adjacent triangle lies outside the refined area. Use all four influences on the new vertices. The distant head keeps a coarse nose with the same projection. Passing wayfarers use the smaller street rig.

In both renderers the matte paint inside the nostrils and lip corners attenuates the cool sky reflection. Ordinary skin keeps the full reflection at five sheen units. Check the corners while Mara speaks in close view. Blue glints there can look like gaps in the lips.

## Listening and speaking

[Delivery](frontier/art/articulation.js) leaves short replies to the face. A free hand starts moving 460 ms before a selected accent and settles within 680 ms afterwards. A new line lets an unfinished gesture return over 440 ms. [Mara](frontier/art/chores.js) follows the moving strap with her free hand. The [speech tests](../../scripts/exile-speech.test.mjs) check her fingertips, grip, interruptions and reduced motion.

On 28 December, Mara's opening at seed 321 lasted 16 seconds. In Chromium at 1200 × 740 with Medium and River light, her projected palm travelled up to 137 CSS pixels while speaking and 12 while listening. The old Unity listening pose travelled 144. At 390 × 844 the new movement was 93 and 7 pixels. Both renderers agreed within one pixel. These phone dimensions ran on the Mac.

For mouth visibility, sample a 10 × 12 CSS pixel area around the centre of the lips during the first 5.6 seconds. Using the [actor check](../../workers/exile/check-unity-actors.mjs) thresholds for jaw angle and luma, Unity averaged 7.3 dark pixels open and 1.6 closed on desktop, 5.2 and 0.1 at phone size. Three.js averaged 30.2 and 5.1 on desktop, 18.7 and 2.4 at phone size. Compare each renderer with its own closed pose. Lighting affects the count.

The [Medium camera](frontier/view.js) follows the posed stance. A resident can stand up to speak while the last reported task still says rest. The [portrait check](../../workers/exile/check-portraits.mjs) switches that assignment from rest to haul. The standing speaker's eye line previously moved 107 pixels. It held steady in Chromium and WebKit after the correction.

## Clothing and movement

`figure.js` sets shoulder spacing and build. `tailoring.js` fits the collar and pins. The bone origins at the wrists remain compatible with hand tools and the riding pose. Keep the crown and knot connected in profile. The hanging braid shares the head near the root and follows a chest joint lower down. The shoulder braid wraps the scarf. The hood follows the collar at its lower edge.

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
