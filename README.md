# Echoes of the Umbra

Branching narrative RPGs in a shared grimdark setting. **Two campaigns, 164
scenes, two dice systems, thirteen endings** — all driven by JSON, with no build
step.

| Campaign | Dice | Scenes | ≈Play |
|---|---|---|---|
| **Echoes of the Umbra** — you wake in a necromancer's ossuary standing over your own grave | Daggerheart duality | 78 | ~26 min |
| **The Vial and the Oath** — your husband tried to have you killed at his cousin's wedding | The Omen system | 86 | ~43 min |

---

## Run it

The story loads over HTTP, so opening `index.html` straight off disk won't work.
Any static server will do:

```bash
python3 -m http.server 8000
# or: npx serve
```

Then open <http://localhost:8000>.

## Put it online

The repo is a plain static site with no build step, so GitHub Pages serves it as-is:

1. Push to GitHub.
2. **Settings → Pages → Source: GitHub Actions.**
3. The included workflow (`.github/workflows/deploy.yml`) deploys on every push to `main`.

Your game lands at `https://<you>.github.io/<repo>/`.

---

## How it's built

```
index.html            the shell
css/style.css         all styling
js/engine.js          state, flags, conditions, dice, save/load — no DOM, no story
js/art.js             picks scene art, preloads ahead, draws the fallback seal
js/ui.js              rendering only
js/main.js            loads the story, moves between scenes
story/manifest.json   lists the CAMPAIGNS
story/*-characters.json  playable characters, per campaign
story/act1-*.json        Echoes of the Umbra
story/oath-*.json        The Vial and the Oath
story/endings.json    endings, checked in order
art/scenes/           wide images, one per chapter or per set piece
art/portraits/        character cards
tools/check-story.mjs story linter — run it before you push
```

The point of the split: **the story is data.** Adding a session means writing one
JSON file and adding one line to the manifest. You should never need to open
`/js` to write content. See **[WRITING-GUIDE.md](WRITING-GUIDE.md)** — it covers
scenes, choices, dice outcomes, flags, conditions and endings with examples
pulled from the existing story.

| Guide | For |
|---|---|
| **[DEPTH-GUIDE.md](DEPTH-GUIDE.md)** | Making sessions longer. Start here — it's the dwell hub, and it's the whole trick. |
| **[WRITING-GUIDE.md](WRITING-GUIDE.md)** | Scenes, choices, flags, conditions, endings. |
| **[SYSTEM-GUIDE.md](SYSTEM-GUIDE.md)** | The Omen system and hidden-ability companions. |
| **[ART-GUIDE.md](ART-GUIDE.md)** | Adding pictures, and where to get them free. |

### What the engine actually does

- **Two dice systems, side by side.** *Duality* (2d12, Hope vs Fear, matching
  crits) and the *Omen system* (d20 + trait vs Difficulty for whether it worked,
  a separate d6 for what it cost). Set per campaign, or per roll. Both share the
  same outcome plumbing, and missing branches fall back sensibly so you can write
  two and move on.
- **Hidden abilities.** Recruit companions knowing only a name and an impression.
  What they can actually do is revealed after the fight that earns it — and not
  one moment before. See SYSTEM-GUIDE.md.
- **Dwell hubs.** Optional choices that loop back, gated with `visitedAnyOf`, so
  one map node is twenty minutes of play. The linter reports dwell density per
  campaign and warns when a story is reading as a corridor.
- **Flags.** Arbitrary key/value state. Any text, choice or ending can be gated on
  them, and `{flagName}` in prose is substituted at render time — which is how the
  name you say in session 1 gets spoken back to you in session 4.
- **Hope / Fear / Stress / HP.** Marked and cleared by effects. Filling HP forces
  the death ending.
- **Whispers.** Sell a secret to the carnival and the engine removes every
  dialogue option tagged with it, permanently, for the rest of the run. You keep
  the memory. You lose the telling.
- **Recollections.** Index cards you pick up in the Vestibules, which Mourncross
  later asks you to hand back.
- **Hub scenes.** `once: true` choices plus visit tracking, so the carnival midway
  works as an open sandbox.
- **Link validation.** On load, the console tells you whether every `goto` in the
  story resolves. `npm run check` does the same without a browser.
- **Optional art.** Per chapter, per scene, or conditional on flags so a place
  can look different after something happens to it. Scenes with no image get a
  procedural seal, art is preloaded a scene ahead, and a missing file falls back
  instead of breaking. One CSS filter grades every image to the same palette.
- **Autosave** to `localStorage` after every move.

---

## Checking your work

```bash
npm run check
```

Parses every campaign, and reports duplicate scene ids, broken `goto` targets,
rolls missing a success or failure branch, companions referenced but not in the
roster, flags checked but never set, and scenes unreachable from the start.

It also prints a density table — scenes, words, dwell choices and estimated play
time per campaign — which is the fastest way to see whether a session is too
thin. No dependencies.

---

## Where the story stands

**Echoes of the Umbra**

| Act | Sessions | Status |
|---|---|---|
| 1 — Grave Beginnings | 1–4 | **Written.** Ossuary, Mourncross, the Vestibules, the Whispering Wares. |
| 2 — The Dying Light | 5–8 | Outlined. Desperloch, the Sacred Pyre, the Triarch's edict. |
| 3 — Crusade for the Branch | 9–12 | Outlined. Screaming Forest, Barrow of Blind Repose. |
| 4 — Hope Amidst Darkness | 13–16 | Outlined. The siege, the rekindling, the Usurper. |

**The Vial and the Oath**

| Act | Sessions | Status |
|---|---|---|
| 1 | The Window · The Long Green Dark · Uthred the Honest · The Crossroads | **Written.** Six endings. |
| 2 | Aurelene, Calder Moor, or back to Greywater Hall — the crossroads decides | Open. Each ending names where it picks up. |

Act One's last scene ends with `"goto": "END"`. Point it at your session 5 and the
endings move with it — `story/endings.json` is just a list checked in order, so new
finales go above the current ones.

### Threads Act One plants

Each of these is a flag you can gate Act 2+ content on. The full table is in the
writing guide.

- **The list.** Somebody above the Grave-Steward selected these six by name. He
  cleans his spectacles for a long time when you ask who.
- **The sequence.** The party are numbers in a very long inventory. There were
  forty-one thousand attempts before them.
- **The second hand.** Someone writes in the Steward's ledger after he does.
- **The brass figure.** In the carnival's junk wagon: an empty chest cavity, four
  posts and a spindle. The Triarch's clank in session 8 has the music box.
- **The Blessed Branch.** Pellam Oyes sells a fake one and explains, for free,
  exactly how the real ones work. Four sessions before anyone needs to know.
- **The unpaid debt.** Refuse Mourncross's toll and a countdown starts. Nothing
  collects on it yet.

---

## Licence / credits

*Daggerheart* and the Age of Umbra campaign frame are by Darrington Press.
This is a personal fan project; the engine code is yours to do as you like with.
