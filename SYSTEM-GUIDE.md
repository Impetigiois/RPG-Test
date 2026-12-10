# The Omen System

A house system for `The Vial and the Oath`. Borrows the d20 from D&D and the
two-questions idea from Daggerheart, and is neither.

---

## The core

**Two dice. Two questions. They are independent.**

```
d20 + Trait  vs Difficulty   →  Did it work?
d6 Omen die                  →  What did it cost?
```

The Omen die doesn't touch the result. A roll can succeed on an Ill Omen (you
got what you wanted and the world took something for it) or fail on a Fair one
(it didn't work, but you're better placed than you were).

That split is the whole point. Most systems make "how well did it go" one axis.
This makes it two, and the second one is where the story happens.

| Omen | Means |
|---|---|
| **4–6 · Fair** | +1 Resolve to the player |
| **1–3 · Ill** | +1 Dread to the GM |

**Natural 20 is a Triumph. Natural 1 is a Ruin.** Both ignore the Difficulty;
neither ignores the Omen.

### Six outcome keys

```json
"outcomes": {
  "triumph":     { "text": "…", "goto": "…" },
  "successFair": { "text": "…", "goto": "…" },
  "successIll":  { "text": "…", "goto": "…" },
  "failFair":    { "text": "…", "goto": "…" },
  "failIll":     { "text": "…", "goto": "…" },
  "ruin":        { "text": "…", "goto": "…" }
}
```

You never have to write all six. Missing branches fall back — `triumph` →
`successFair` → `success`, `ruin` → `failIll` → `fail`. Two branches is a
perfectly good minor roll:

```json
"outcomes": {
  "success": { "goto": "v2_water", "effects": { "hope": 1 } },
  "fail":    { "goto": "v2_caught", "effects": { "stress": 2 } }
}
```

### Difficulties

| | Difficulty |
|---|---|
| A thing most people manage | 10 |
| Takes doing | 12–13 |
| Hard | 14–15 |
| You should not be attempting this | 16+ |

Traits run −1 to +3. A +2 character hits a 13 about 50% of the time.

### Resolve and Dread

Same shape as Hope and Fear, renamed per campaign in the manifest:

```json
"stats": { "hope": "Resolve", "fear": "Dread", "stress": "Strain", "hp": "Wounds" }
```

Spend **Resolve** to invoke an Experience (+2 on a named roll). **Dread**
accumulates for the GM. Rename them per campaign and the whole UI follows.

### Picking a system

Per campaign in `story/manifest.json`:

```json
{ "id": "oath", "system": "omen", ... }
{ "id": "umbra", "system": "duality", ... }
```

Or per roll with `"system": "omen"` inside the `roll` block. Both systems work
side by side; they share the same outcome plumbing.

---

## Hidden abilities

**You choose who fights beside you knowing only a name and an impression. You
find out what they are the first time it matters.**

The roster lives in `story/oath-companions.json`. Until a companion is revealed,
the player sees `name` and `epithet` and nothing else — not traits, not
abilities, not even a hint of a stat line.

```json
"cadoc": {
  "name": "Cadoc",
  "epithet": "the big one who has not spoken since the gate",
  "title": "Quarryman",
  "abilities": [
    { "name": "Nothing Gets Past", "text": "He plants himself in a gap and the gap closes." },
    { "name": "He Will Not Strike First", "text": "Not reluctance. A rule." }
  ],
  "reveal": "He does not move until something comes at him, and then he moves once…"
}
```

**Recruiting** — in a muster scene, each choice shows only the impression:

```json
{
  "text": "**Cadoc** — enormous across the shoulders, holds himself like a man expecting to be told to leave.",
  "goto": "v3_muster",
  "once": true,
  "effects": { "recruit": "cadoc" }
}
```

**Revealing** — after the fight that earns it:

```json
"onEnter": { "revealCompanion": "cadoc" }
```

The character sheet shows unrevealed companions with their epithet and an
`UNKNOWN` tag, and revealed ones with their title and ability names.

**Conditions** you can gate on:

```json
{ "hasCompanion": "noose" }
{ "lacksCompanion": "ferrant" }
{ "minCompanions": 4 }
```

### Why it works

Three things, and the third is the real one:

1. **Real stakes on a blind choice.** You pick four faces out of eight in a
   market square. You cannot optimise. Nobody can tell you you chose wrong,
   because there was no information to choose on.
2. **The reveal is a scene, not a stat block.** `v4_rev_ferrant` isn't "Ferrant
   has Loyalty 3." It's a surcoat riding up and a crest you've slept under for
   six years.
3. **It reframes the whole act.** Ser Ferrant is the *best* of them — first to
   step forward, best-equipped, saves two of your people. Picking him is
   correct on every visible axis. He is also your husband's man, and he was
   waiting at Harrowgate before you got there.

That only lands because you had no way to know. If the muster screen had shown
`A Vane Man` under his name, there would be no scene.

**Writing one:** give a hidden quality that *isn't* a drawback as often as one
that is. If hidden always means bad, players learn to read the epithets as
warnings and the mechanic dies.
