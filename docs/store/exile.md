# Exile: store page draft (on hold, no portal copy)

Facts from `experiments/exile/NOTES.md` on 2026-11-30. Exile is on hold (owner, 2026-11-30); nothing here should be
posted until it is picked up again.

## Why there is no portal copy now

- Exile is a Unity WebGL build (`experiments/exile/Build/`, about 16 MB). `scripts/portal-zip.mjs` copies code and
  pictures only, so its copy leaves out the three `.unityweb` files and will not run; since 2026-11-30 the script lists
  them as left out instead of reporting success.
- Unity's compressed `.unityweb` files expect the server to send a matching `Content-Encoding` header or the build's
  decompression fallback (from memory; check the build settings). A portal copy should be a fresh Unity build made for it
  (`Build.WebGL` in the private Unity project), not this folder.
- It is made for a computer first (keyboard and mouse); a phone held sideways gets touch controls.

If it is picked up: make a portal build in the Unity project, upload it to itch.io as an HTML project (landscape, for
example 1280x720, fullscreen on), and check a real portal frame. Until then, an itch.io page can link out.

## itch.io (external link page), when no longer on hold

- **Title:** Exile
- **Short description (one line):** Build a forest camp, fend off a raid, then march on your brother's keep.
- **Kind of project:** a page whose main link is `https://play.adamwhite.work/exile/?src=itch`.
- **Pricing:** No payments while lab-f83 is open.
- **Genre / tags:** Action; third-person, medieval, base building, 3D, singleplayer.
- **Body:**

  > Framed for your father's death, you do not take the old throne back. You found your own kingdom in a forest camp,
  > hold it through a raid, free a witness at the toll fort, and march on your brother's keep.
  >
  > - Build a hall, farms, a watchtower and a barracks; arm your followers
  > - Strike, block and parry, roll, and rally your people
  > - Best with keyboard and mouse; touch controls on a phone held sideways
  >
  > Made in spare time by one person, with help from AI tools. Models: KayKit by Kay Lousberg (CC0). English only.

- **Screenshots and cover:** not made.
