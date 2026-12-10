# Writing Guide

Everything about the story lives in `/story`. You never need to touch `/js` to add
content — scenes, choices, dice rolls, branches and endings are all data.

---

## Adding a new session

1. Create `story/act2-session5.json`
2. Add one line to `story/manifest.json`:

```json
{ "id": "session-05", "file": "story/act2-session5.json" }
```

3. Point something at it. The last scene of session 4 ends with
   `"goto": "END"` — change that to your new chapter's first scene id.

Scene ids are **global**, so prefix them by session (`s5_arrival`, `s5_pyre`) to
avoid collisions. The engine warns in the browser console if two files use the
same id.

---

Pictures are optional everywhere and have their own guide:
**[ART-GUIDE.md](ART-GUIDE.md)**.

---

## Scene anatomy

```json
"s5_gate": {
  "title": "The Gate of Desperloch",
  "art": "art/scenes/desperloch.webp",
  "text": [
    "A plain paragraph.",
    "> A paragraph starting with > renders as read-aloud: indented, italic, ember rule.",
    { "if": { "flags": { "tookRope": true } }, "text": "Only shown if that flag is set." }
  ],
  "aside": "A boxed GM-style note, shown under the prose.",
  "onEnter": { "stress": 1 },
  "onEnterOnce": true,
  "choices": [ ... ]
}
```

A scene with no `choices` needs a `goto` instead, and gets a single
continue button (label it with `continueText`).

### Automatic branching with `redirect`

Checked on entry, in order, before anything renders. The first match wins.
Good for "this scene is different if…" without showing the player a choice.

```json
"redirect": [
  { "requires": { "flags": { "unpaidDebt": true } }, "goto": "s5_gate_debt" },
  { "requires": { "flags": { "knowsAboutList": true } }, "goto": "s5_gate_list" }
]
```

---

## Choices

```json
{
  "text": "Open the gate.",
  "note": "A small caption under the choice.",
  "goto": "s5_inside",
  "effects": { "hope": 1, "flags": { "wentIn": true } },
  "requires": { "flags": { "hasKey": true } },
  "showLocked": true,
  "lockedText": "You have no key.",
  "once": true,
  "hideIfWhispered": "theName"
}
```

| Key | Effect |
|---|---|
| `requires` | Fails → choice is hidden |
| `showLocked` | …or shown greyed out, with `lockedText` |
| `once` | Hidden once its `goto` has been visited — this is what makes hub scenes work |
| `hideIfWhispered` | Hidden if the player sold that whisper. The line is simply gone. |

### Hub scenes

The carnival midway (`s4_midway`) is the pattern: a list of `once: true`
choices that each `goto` an attraction, and each attraction `goto`s back to the
hub. Add a gated "move on" choice with `requires: { "visited": "s4_larder" }`.

---

## Dice rolls

Daggerheart duality: two d12, one Hope one Fear. Matching dice are a critical.
Whichever die is higher decides Hope/Fear, and the engine awards the Hope or
Fear token automatically.

```json
{
  "text": "Read the numbers on the sarcophagi.",
  "roll": {
    "trait": "knowledge",
    "difficulty": 13,
    "experience": "Fragmented Visions",
    "advantage": 0
  },
  "outcomes": {
    "critical":    { "text": "…", "goto": "...", "effects": { "hope": 2 } },
    "successHope": { "text": "…", "goto": "..." },
    "successFear": { "text": "…", "goto": "...", "effects": { "stress": 1 } },
    "failHope":    { "text": "…", "goto": "..." },
    "failFear":    { "text": "…", "goto": "...", "effects": { "hp": 1 } }
  }
}
```

You don't have to write all five. Missing branches fall back sensibly —
`critical` → `successHope` → `success`, `failHope` → `fail`, and so on. Writing
just `success` and `fail` is perfectly fine for a minor roll.

`experience` is optional: if the character has an Experience by that name and
has at least 1 Hope, the engine spends it and adds the bonus.

Traits: `agility`, `strength`, `finesse`, `instinct`, `presence`, `knowledge`.

---

## Effects

```json
{
  "hope": 1,
  "fear": 2,
  "stress": -2,
  "clearStress": true,
  "hp": 1,
  "flags": { "knowsList": true, "grief": { "inc": 1 } },
  "addItem": "brass_key",
  "removeItem": "brass_key",
  "addRecollection": { "id": "spoon", "label": "A spoon worn on one side", "text": "…" },
  "surrenderRecollection": "first",
  "whisper": { "id": "theName", "label": "I never said {firstWord} out loud" },
  "addExperience": { "name": "I know I loved someone", "bonus": 2 },
  "countdown": { "id": "unpaidDebt", "tick": 1 },
  "journal": "A line recorded in the run's log."
}
```

`hp` counts **up** toward `maxHp`. Reaching it forces the death ending.

---

## Conditions

Everything in a `requires` or `if` block must pass.

```json
{
  "flags": { "tookRope": true, "grief": { "gte": 2 } },
  "anyFlag": { "tookRope": true, "cutRope": true },
  "hasItem": "brass_key",
  "lacksItem": "sealed_letter",
  "whispered": "theName",
  "notWhispered": "theName",
  "visited": "s2_corvane",
  "notVisited": "s2_corvane",
  "minHope": 2, "maxHope": 5, "minFear": 4, "minStress": 3,
  "minRecollections": 1, "minSurrendered": 1, "minWhispers": 2,
  "trait": { "instinct": 2 },
  "not": { "flags": { "dead": true } },
  "any": [ {...}, {...} ],
  "all": [ {...}, {...} ]
}
```

Number comparisons take `gte`, `gt`, `lte`, `lt`, `eq`, `ne`, `oneOf`.
A flag set to `false` matches "unset or false", so you can write
`{ "flags": { "paidToll": false } }` without initialising anything.

---

## Templating

`{flagName}` in any text or label is replaced with that flag's value. This is
how a choice in session 1 gets spoken back in session 4:

```json
"effects": { "flags": { "firstWord": "Maren" } }
```

```json
"text": "> “—**{firstWord}**, would you *leave it*—”"
```

Also available: `{name}`, and `{they}` / `{them}` / `{their}` from the
character's pronoun.

Inline formatting: `*italic*` and `**bold**`.

---

## Endings

`story/endings.json` is checked **top to bottom; first match wins.** Put the most
specific ones first and leave the last one with no `requires` as a fallback.

```json
{
  "id": "the_named",
  "title": "The Named",
  "requires": { "flags": { "knowsAboutList": true, "sharedTheList": true } },
  "text": ["…"],
  "epitaph": "**{name}** · *{epitaphWord}* · Failed experiment. Working as intended."
}
```

Send the player there with `"goto": "END"` to evaluate conditions, or
`"goto": "ending:the_named"` to force a specific one.

When you add Acts 2–4, move the current endings down the file and put the real
finales above them. Nothing else needs changing.

---

## While you write

Open the browser console. On load you get:

```
Story loaded: 74 scenes, no broken links.
```

…or a list of every `goto` that points at a scene that doesn't exist. There's
also `window.__umbra` — `__umbra.state` shows the live state object, which is
the fastest way to find out why a condition isn't firing.

To check the whole story without a browser:

```bash
npm run check
```

---

## Flags currently in play

Worth knowing before you write Act 2, because these are the threads Act 1 plants.

| Flag | Set by | Means |
|---|---|---|
| `firstWord` | Session 1 | The name they said on waking. Echoes everywhere. |
| `swallowedName` | Session 1 | They kept it in. |
| `epitaphWord` / `epitaphLie` | Session 1 | Their gravestone's kind word, and why it's false. |
| `knowsSequence` | Session 1 | They read the inventory numbers. Not the first attempt. |
| `knowsAboutList` | Session 1 | They asked who gave Vashiel the list. He didn't answer. |
| `sawSecondHand` | Session 1 | A second hand writes in the Steward's ledger. |
| `reliquaryItem` | Session 1 | What was kept of them. |
| `tookRope` / `cutRope` / `refusedRope` | Session 2 | Corvane. |
| `witness` / `keptRinging` | Session 2 | They understood what the bell was for. |
| `knowsTollingMan` | Session 2 | The thing from the east never left. |
| `paidToll` / `unpaidDebt` | Session 3 | Mourncross's wall. `unpaidDebt` has a countdown. |
| `sawPyre`, `sawBrass`, `sawTrees`, `sawBranch`, `sawFive` | Session 3 | Which futures they looked at. |
| `knowsAboutBranches` | Session 4 | Pellam told them how Blessed Branches work. |
| `notedTheBrass` | Session 4 | Four empty posts and a spindle. |
| `sawOwnName` | Session 4 | Their name on the Wall, dated tomorrow. |
| `countdown_unpaidDebt` | Sessions 3–4 | Ticks up. Nothing collects on it yet. That's for you. |
