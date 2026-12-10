# Making Sessions Longer

The short version: **don't write more scenes. Write more reasons to stay in the one you're in.**

---

## Why Act One felt short

Run the linter and it tells you:

```
campaign                   scenes   words  dwell   ≈play
Echoes of the Umbra            78    8785     17     26m
The Vial and the Oath          86   16729     57     43m
```

Both campaigns have roughly the same number of scenes. One takes twice as long to play.

The difference is the **dwell** column: optional choices that loop back to the scene you're already in. Umbra has 17 across 78 scenes. Oath has 57 across 86.

A scene with one exit is a corridor. You read 114 words, pick the only real option, and leave. Four "sessions" of corridors is twenty-six minutes.

---

## The dwell hub

This is the whole technique. One scene, five optional branches that return to it, and an exit that only unlocks once you've taken two.

```json
"v1_hall": {
  "title": "Greywater Hall",
  "text": [ "...the scene..." ],
  "choices": [
    { "text": "Watch Aldric.",            "goto": "v1_aldric", "once": true },
    { "text": "Read the room.",           "goto": "v1_room",   "once": true },
    { "text": "Find Corvin and his bride.","goto": "v1_bride",  "once": true },
    { "text": "Sit with your own hands.", "goto": "v1_self",   "once": true },
    {
      "text": "Go up. You have had enough of this room.",
      "requires": {
        "visitedAnyOf": {
          "scenes": ["v1_aldric", "v1_room", "v1_bride", "v1_self"],
          "min": 2
        }
      },
      "showLocked": true,
      "lockedText": "Not yet. You have not finished looking.",
      "goto": "v1_toast"
    }
  ]
}
```

Each branch is a short scene ending in `"goto": "v1_hall"`. That's it.

**What this buys you, from one hub:**

- One map node becomes fifteen to twenty minutes of play.
- The player chooses their own depth — some read everything, some leave at two.
- Replay value, because nobody sees all of it in one run.
- **Every branch can set a flag**, so the hub quietly builds the state the rest of the act keys off.

`once: true` retires a choice after it's been taken. The gate stops people skating past the whole scene, and `lockedText` tells them *why* without giving away what's behind it.

Rule of thumb: **every major beat gets a hub. Four to six branches. Gate the exit at two.**

---

## The other four levers

### 1. Write longer at the nodes that matter

Act One averages 114 words per scene. The Oath campaign averages 195, and the key nodes — the toast, the crypt, the kitchen, the oath reveal — run 400 to 600.

Not every scene. A corridor scene should be short. But the moment the whole act turns on deserves a page, not a paragraph.

### 2. Conditional paragraphs

The cheapest depth there is. The same scene, different for each player:

```json
"text": [
  "The graves are open.",
  { "if": { "flags": { "gift": "voice" } },
    "text": "And two floors down, eleven dead Vanes are paying attention." },
  { "if": { "flags": { "knowsTheDrop": true } },
    "text": "*He asked which rooms had the long drop.*" }
]
```

Four `gift` variants × a handful of flags, and a scene reads differently on every run without you writing a second scene.

### 3. Split a beat into three

One assassination becomes: footsteps → the attempt → the struggle → the window → the roof. Each is short. Together they're a sequence with momentum, and the player makes four decisions instead of one.

### 4. Make the player sit with something

`v2_breathe` has no mechanical effect worth mentioning. It's thirty seconds of Lilith realising she isn't grieving. Players remember it more than the fight.

Every act wants one scene where nothing happens.

---

## Targets

| | Corridor scene | Hub scene | Set piece |
|---|---|---|---|
| Words | 60–120 | 150–250 | 350–600 |
| Choices | 1–2 | 4–6 (`once`) | 2–4 real ones |

**Per session:** aim for 20–25 scenes, 3–5 hubs, 3500–4500 words. That plays in about 35–45 minutes, which is the right size for one sitting.

Check as you go:

```bash
npm run check
```

The dwell column goes yellow below 0.35 per scene. That's your corridor warning.
