# Brand mark (2026-12-09, bead lab-72tc)

Four candidate marks for Pocket Picnic Party in the night-picnic look the owner picked on 2026-12-08 (`experiments/all/hub.css`, `.title .brand`): ember #ffb347, teal rule #9ad1c4, night ground #0b0d14. Each is hand-written SVG on a 64-unit grid with its own night ground, so it reads on a white browser tab. None uses a font.

| File | Idea |
| --- | --- |
| `mark-a.svg` | The wordmark's own ornaments: the ember dot over the short teal rule. **Shipped** as `experiments/all/mark.svg` |
| `mark-b.svg` | A folded picnic-blanket corner with the ember above it |
| `mark-c.svg` | A lowercase italic "p" whose bowl holds the ember, with the teal rule |
| `mark-d.svg` | A basket under a teal handle, lit by the ember |

A shipped because it repeated the original wordmark and kept the dot and rule legible at 16 px. Since 2026-12-22 (owner’s pick from five looks, “4&5 combined … also 3 … kinda like all of the above”) the room title is gold “pocket picnic”, a small raised ember that breathes and now and then drifts like a firefly, mint “party”, over a mint rule (`experiments/all/rooms.css`, `.rbrand`). The name is the same in every language (“don’t translate to other languages, use as is across”): `SITE_NAME` in `experiments/all/site.js`. Games carry the same title in small beside their way back to the hub (`experiments/kit/mark.js`, drawn by `home()`; not in Lantern while it is frozen, and Lantern’s own result card still writes the old Turkish name until its next labelled build). The tabs use lowercase italic serif labels, with the Daily disc between Picnic and Party. To pick another app icon, copy that file to `experiments/all/mark.svg` and make the two bitmaps from it.

1. Render the SVG in Chromium (Playwright: an `<img>` of the SVG, `omitBackground: true`) to `icon-16.png`, `icon-32.png` and `icon-48.png` as drawn, and to `icon-180.png` with the ground's `rx="14"` set to `0` (iOS rounds the corners itself). ImageMagick's own SVG reader draws the gradients poorly, so do not use it here.
2. `magick icon-16.png icon-32.png icon-48.png experiments/all/favicon.ico`
3. `magick icon-180.png -alpha off -strip PNG24:experiments/all/apple-touch-icon.png`
4. Run `node experiments/all/share.mjs root` (with `PLAYWRIGHT=`): the root's share picture carries the mark.

`experiments/all/icon.svg` stays Lantern's flame: the frozen Lantern page links it.
