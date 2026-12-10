# Art Guide

Art is **optional everywhere.** A scene with no image renders fine — it gets a
procedural seal instead. That's deliberate: you can add pictures one at a time
over months without ever breaking the game or blocking a writing session.

---

## The three levels

Work down this list. Most games never need level 3.

### 1. Chapter art — one image per session

Cheapest by far, and it carries the whole mood. Add `art` to the top of a
chapter file and every scene in it inherits the image.

```json
{
  "id": "session-05",
  "title": "Arrival in Desperloch",
  "art": { "src": "art/scenes/desperloch.webp", "credit": "After Piranesi" },
  "scenes": { ... }
}
```

**Four images cover all of Act One.** Start here.

### 2. Scene art — override the chapter for set pieces

Save these for moments that deserve their own picture: the Grave-Steward's
chamber, the Plaza of Nine Wardens, the pyre going out.

```json
"s1_judgment": {
  "title": "Judgment",
  "art": {
    "src": "art/scenes/the-ledger.webp",
    "alt": "A thin man in grey robes behind a ledger the size of a door.",
    "position": "center top",
    "credit": "Doré, 1861"
  },
  "text": [ ... ]
}
```

| Field | Does |
|---|---|
| `src` | Path, relative to the repo root. Supports `{flagName}` templating. |
| `alt` | Screen-reader text. Defaults to the scene title; write a real one for set pieces. |
| `fit` | `cover` (default) or `contain` for maps and diagrams you don't want cropped. |
| `position` | CSS `object-position` — use `center top` when the subject is up high. |
| `credit` | Small caption, bottom right. Use it for public-domain sources. |

### 3. Conditional art — the picture changes with the story

A list, first match wins. This is how the same place looks different after
something happens to it.

```json
"art": [
  { "if": { "flags": { "pyreLit": false } }, "src": "art/scenes/pyre-dead.webp" },
  { "src": "art/scenes/pyre-burning.webp" }
]
```

Worth doing exactly once per act, at the moment it will land hardest.

---

## Character portraits

Add `portrait` to a character in `story/characters.json`:

```json
{
  "id": "sable",
  "name": "Sable Quorn",
  "portrait": "art/portraits/sable.webp",
  ...
}
```

Shown on the character-select cards, masked and graded to match. A missing file
removes itself rather than showing a broken image, so you can add them one at a
time. Portraits want a **square-ish crop with the face in the upper third** —
the card shows the top of the image and fades the bottom out.

---

## The seal (no art needed)

Scenes with no image get a line-drawn seal generated from the scene's id —
deterministic, so a given scene always gets the same one, and no two scenes look
alike. It makes the game feel finished on day one.

Turn it off for one scene with `"seal": false`, for a whole chapter with
`"seal": false` at the chapter level, or everywhere with `"seals": false` in
`story/manifest.json`.

---

## Where to actually get art

This is the real bottleneck, so: **public-domain engravings are the best match
for this game, they're free, and they're legal to ship.**

The Age of Umbra wants cold stone, impossible architecture, bad weather and
figures dwarfed by their surroundings. That describes an entire century of
printmaking.

| Source | Why it fits | Where |
|---|---|---|
| **Piranesi**, *Carceri d'invenzione* | Vaulted stone, stairs that don't resolve, prisons of invention. Almost literally the Ossuary and the Barrow. | Met Museum Open Access |
| **Gustave Doré** | Dante, Milton, the Bible. Huge skies, tiny people, pure grimdark. The default answer. | Internet Archive, Wikimedia |
| **Goya**, *Los Desastres* / *Caprichos* | Figures in the dark doing terrible things. For the Umbra and the Unsated. | Met, Prado Open |
| **Arnold Böcklin**, *Isle of the Dead* | Mourncross exactly. | Wikimedia |
| **John Martin** | Apocalyptic landscapes, collapsing cities. Act 4. | Tate (check each image's rights) |
| **Rijksmuseum / Met / Smithsonian Open Access** | Searchable, high-res, explicitly public domain or CC0. | rijksmuseum.nl, metmuseum.org, si.edu |

Two things make this work better than it sounds:

1. **The CSS grades everything.** Every image is desaturated, darkened and
   slightly warmed on the way in, so a Doré engraving, a Böcklin painting and an
   AI render still read as one game.
2. **Crop hard.** A detail of a Piranesi arch at 1600×700 looks like concept art.
   The whole plate looks like a museum scan.

Keep the `credit` field filled in anyway. It costs nothing and it's the right
thing to do.

**If you generate art instead** (Midjourney, Stable Diffusion, etc.), lock one
style prompt and reuse it for every image — consistency matters far more than
any individual picture. Something like: *charcoal and ink wash, monochrome, high
contrast, heavy grain, no figures in frame, 19th-century engraving.*

---

## Files and sizes

```
art/
  scenes/      1600×700 — the wide band at the top of a scene
  portraits/    600×600 — character cards
```

- **Use WebP.** Quality 70–80 is plenty under this much grading. A 1600×700
  scene image should land around 40–120 KB.
- **Budget the whole game, not the image.** Chapter art for 16 sessions is ~16
  files. Per-scene art for 300 scenes at 100 KB is 30 MB, which is slow on a
  phone and over GitHub's comfortable repo size. Chapter art plus a dozen set
  pieces per act is the right shape.
- Converting: `cwebp -q 75 in.png -o out.webp`, or any online converter.

Nothing is bundled or built — the browser loads `art/...` straight from the repo,
so adding a picture is adding a file and a line of JSON.

---

## Placeholders

```bash
python3 tools/make-placeholder.py --all          # the four demo images
python3 tools/make-placeholder.py barrow vault   # one, in a named style
```

Styles: `vault`, `wall`, `horizon`, `forest`. Output is deterministic — the same
name always makes the same picture — so a placeholder won't change under you.

These are scaffolding, not art. Replace the file; the story JSON doesn't change.

---

## What the engine does for you

- **Preloads ahead.** On every scene, the art for every scene reachable from it
  is fetched in the background, so page turns never pop.
- **Falls back on error.** A missing or broken image file drops to the seal
  instead of showing a broken-image icon.
- **Grades on the way in.** One filter in `css/style.css` under `.scenery img`:

  ```css
  filter: grayscale(.72) contrast(1.12) brightness(.62) sepia(.18);
  ```

  This is the single knob that matters most. Turn `grayscale` down if you want
  colour, `brightness` up if your art is already dark. Change it once and every
  image in the game moves together.

- **Masks the bottom edge** so pictures bleed into the page instead of sitting in
  a box. Also in `.scenery img`, as `mask-image`.
