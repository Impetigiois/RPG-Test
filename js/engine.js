/* ============================================================
   Echoes of the Umbra — Engine
   ------------------------------------------------------------
   Pure game logic. No DOM. No story content.
   Everything here is driven by the JSON in /story.
   ============================================================ */

export const TRAITS = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'];

/* ---------- dice -------------------------------------------- */

const d = (sides) => 1 + Math.floor(Math.random() * sides);

/**
 * THE OMEN SYSTEM — the house system for newer campaigns.
 *
 * Two dice answer two different questions, and they are independent:
 *   d20 + trait vs Difficulty  ->  "Did it work?"
 *   d6 Omen die                ->  "What did it cost?"  (1-3 Ill, 4-6 Fair)
 *
 * Natural 20 is a Triumph, natural 1 a Ruin, whatever the Omen says.
 * Fair omens pay the player; Ill omens pay the GM. Six outcome keys:
 *   triumph · successFair · successIll · failFair · failIll · ruin
 */
export function rollOmen(modifier = 0, difficulty = 12, advantage = 0) {
  let face = d(20);
  if (advantage) {
    const other = d(20);
    face = advantage > 0 ? Math.max(face, other) : Math.min(face, other);
  }
  const omen = d(6);
  const total = face + modifier;
  const triumph = face === 20;
  const ruin = face === 1;
  const success = triumph || (!ruin && total >= difficulty);
  const fair = omen >= 4;

  return {
    system: 'omen',
    face, omen, modifier, difficulty, total, advantage,
    triumph, ruin, success,
    fair, withHope: fair,
    hope: face, fear: omen,
    key: triumph ? 'triumph' : ruin ? 'ruin'
       : (success ? 'success' : 'fail') + (fair ? 'Fair' : 'Ill'),
    label: triumph ? 'Triumph' : ruin ? 'Ruin'
         : `${success ? 'Success' : 'Failure'} · ${fair ? 'Fair Omen' : 'Ill Omen'}`
  };
}

/**
 * Daggerheart duality roll: two d12, one Hope one Fear.
 * Matching dice = critical success (and always a success).
 * Whichever die is higher decides whether you rolled
 * "with Hope" (you gain Hope) or "with Fear" (the GM gains Fear).
 */
export function rollDuality(modifier = 0, difficulty = 10, advantage = 0) {
  const hope = d(12);
  const fear = d(12);
  const bonus = advantage > 0 ? d(6) : 0;
  const penalty = advantage < 0 ? d(6) : 0;
  const total = hope + fear + modifier + bonus - penalty;
  const crit = hope === fear;
  const success = crit || total >= difficulty;
  const withHope = crit ? true : hope > fear;

  return {
    hope, fear, bonus, penalty, modifier, difficulty, total,
    crit, success, withHope,
    // key used to look up the outcome in the story data
    key: crit ? 'critical' : (success ? 'success' : 'fail') + (withHope ? 'Hope' : 'Fear'),
    label: crit
      ? 'Critical Success'
      : `${success ? 'Success' : 'Failure'} with ${withHope ? 'Hope' : 'Fear'}`
  };
}

/* ---------- state ------------------------------------------- */

export function newState(character, campaignId = null) {
  return {
    version: 1,
    campaign: campaignId,
    characterId: character.id,
    name: character.name,
    pronoun: character.pronoun || 'they',
    traits: { ...character.traits },
    experiences: character.experiences.map((e) => ({ ...e })),

    scene: null,
    chapter: null,

    hope: 2,
    fear: 2,          // the GM's pool — starts stocked, as the prep says
    stress: 0,
    maxStress: character.maxStress ?? 6,
    hp: 0,            // damage marked, counting up
    maxHp: character.maxHp ?? 6,

    flags: { ...(character.startFlags || {}) },
    inventory: [],
    companions: [],      // { id, revealed } — abilities stay hidden until earned
    recollections: [],   // index cards from the Vestibules
    whispers: [],         // things this character can no longer say aloud
    surrendered: [],      // recollections given to Mourncross

    visited: {},
    takenChoices: {},
    history: [],
    journal: [],
    dead: false,
    ending: null
  };
}

/* ---------- condition testing -------------------------------- */

/**
 * A condition block looks like:
 * {
 *   flags:   { knowsList: true, grief: { gte: 2 } },
 *   anyFlag: { a: true, b: true },
 *   hasItem: "brass_key"  |  ["a","b"],
 *   lacksItem: "...",
 *   whispered: "mother_name",
 *   notWhispered: "mother_name",
 *   visited: "s2_corvane",
 *   notVisited: "s2_corvane",
 *   minHope: 2, maxHope: 5,
 *   minFear: 4,
 *   minStress: 3,
 *   trait: { instinct: 2 },
 *   not: { ...condition... }
 * }
 * All keys present must pass (AND). Missing block = always true.
 */
export function test(cond, s) {
  if (!cond) return true;

  if (cond.flags) {
    for (const [k, want] of Object.entries(cond.flags)) {
      if (!compare(s.flags[k], want)) return false;
    }
  }

  if (cond.anyFlag) {
    const hit = Object.entries(cond.anyFlag).some(([k, want]) => compare(s.flags[k], want));
    if (!hit) return false;
  }

  if (cond.hasItem) {
    const need = [].concat(cond.hasItem);
    if (!need.every((i) => s.inventory.includes(i))) return false;
  }
  if (cond.lacksItem) {
    const no = [].concat(cond.lacksItem);
    if (no.some((i) => s.inventory.includes(i))) return false;
  }

  if (cond.hasCompanion) {
    const need = [].concat(cond.hasCompanion);
    if (!need.every((i) => s.companions.some((c) => c.id === i))) return false;
  }
  if (cond.lacksCompanion) {
    const no = [].concat(cond.lacksCompanion);
    if (no.some((i) => s.companions.some((c) => c.id === i))) return false;
  }
  if (cond.minCompanions != null && s.companions.length < cond.minCompanions) return false;

  if (cond.whispered && !s.whispers.includes(cond.whispered)) return false;
  if (cond.notWhispered && s.whispers.includes(cond.notWhispered)) return false;

  if (cond.visited) {
    const need = [].concat(cond.visited);
    if (!need.every((v) => s.visited[v])) return false;
  }
  if (cond.notVisited) {
    const no = [].concat(cond.notVisited);
    if (no.some((v) => s.visited[v])) return false;
  }

  if (cond.visitedAnyOf) {
    const { scenes = [], min = 1 } = cond.visitedAnyOf;
    if (scenes.filter((v) => s.visited[v]).length < min) return false;
  }

  if (cond.minHope != null && s.hope < cond.minHope) return false;
  if (cond.maxHope != null && s.hope > cond.maxHope) return false;
  if (cond.minFear != null && s.fear < cond.minFear) return false;
  if (cond.minStress != null && s.stress < cond.minStress) return false;
  if (cond.minRecollections != null && s.recollections.length < cond.minRecollections) return false;
  if (cond.minSurrendered != null && s.surrendered.length < cond.minSurrendered) return false;
  if (cond.minWhispers != null && s.whispers.length < cond.minWhispers) return false;

  if (cond.trait) {
    for (const [t, min] of Object.entries(cond.trait)) {
      if ((s.traits[t] ?? 0) < min) return false;
    }
  }

  if (cond.not && test(cond.not, s)) return false;
  if (cond.all && !cond.all.every((c) => test(c, s))) return false;
  if (cond.any && !cond.any.some((c) => test(c, s))) return false;

  return true;
}

function compare(have, want) {
  if (want === null || typeof want !== 'object') {
    // `false` should match "unset or false"
    if (want === false) return !have;
    return have === want;
  }
  const n = typeof have === 'number' ? have : 0;
  if (want.gte != null && !(n >= want.gte)) return false;
  if (want.gt != null && !(n > want.gt)) return false;
  if (want.lte != null && !(n <= want.lte)) return false;
  if (want.lt != null && !(n < want.lt)) return false;
  if (want.eq != null && have !== want.eq) return false;
  if (want.ne != null && have === want.ne) return false;
  if (want.oneOf != null && !want.oneOf.includes(have)) return false;
  return true;
}

/* ---------- effects ----------------------------------------- */

/**
 * An effect block looks like:
 * {
 *   hope: 1, fear: 1, stress: -2, hp: 1,
 *   clearStress: true,
 *   flags: { knowsList: true, grief: { inc: 1 } },
 *   addItem: "brass_key" | ["a","b"],
 *   removeItem: "...",
 *   addRecollection: { id, label, text },
 *   surrenderRecollection: "id" | "choose",
 *   whisper: { id, label },
 *   addExperience: { name, bonus },
 *   journal: "A line for the log.",
 *   countdown: { id: "unpaidDebt", tick: 1 }
 * }
 */
export function apply(effects, s) {
  if (!effects) return [];
  const notes = [];

  if (effects.hope) {
    s.hope = clamp(s.hope + effects.hope, 0, 12);
    notes.push(effects.hope > 0 ? `+${effects.hope} Hope` : `${effects.hope} Hope`);
  }
  if (effects.fear) {
    s.fear = clamp(s.fear + effects.fear, 0, 12);
    notes.push(effects.fear > 0 ? `GM gains ${effects.fear} Fear` : `GM loses ${-effects.fear} Fear`);
  }
  if (effects.stress) {
    s.stress = clamp(s.stress + effects.stress, 0, s.maxStress);
    notes.push(effects.stress > 0 ? `${effects.stress} Stress marked` : `${-effects.stress} Stress cleared`);
  }
  if (effects.clearStress) {
    if (s.stress > 0) notes.push('All Stress cleared');
    s.stress = 0;
  }
  if (effects.hp) {
    s.hp = clamp(s.hp + effects.hp, 0, s.maxHp);
    notes.push(effects.hp > 0 ? `${effects.hp} HP marked` : `${-effects.hp} HP cleared`);
    if (s.hp >= s.maxHp) s.dead = true;
  }

  if (effects.flags) {
    for (const [k, v] of Object.entries(effects.flags)) {
      if (v && typeof v === 'object' && v.inc != null) {
        s.flags[k] = (typeof s.flags[k] === 'number' ? s.flags[k] : 0) + v.inc;
      } else {
        s.flags[k] = v;
      }
    }
  }

  if (effects.addItem) {
    for (const i of [].concat(effects.addItem)) {
      if (!s.inventory.includes(i)) { s.inventory.push(i); notes.push(`Gained: ${i.replace(/_/g, ' ')}`); }
    }
  }
  if (effects.removeItem) {
    for (const i of [].concat(effects.removeItem)) {
      s.inventory = s.inventory.filter((x) => x !== i);
    }
  }

  if (effects.addRecollection) {
    const r = { ...effects.addRecollection };
    r.label = render(r.label, s);
    if (r.text) r.text = render(r.text, s);
    if (!s.recollections.find((x) => x.id === r.id)) {
      s.recollections.push(r);
      notes.push(`Recollection kept: “${r.label}”`);
    }
  }

  if (effects.surrenderRecollection) {
    const id = effects.surrenderRecollection;
    // "first" / "any" means whichever one they happen to be holding
    const i = (id === 'first' || id === 'any')
      ? (s.recollections.length ? 0 : -1)
      : s.recollections.findIndex((x) => x.id === id);
    if (i >= 0) {
      const [r] = s.recollections.splice(i, 1);
      s.surrendered.push(r);
      notes.push(`Surrendered to the wall: “${r.label}”`);
    }
  }

  if (effects.whisper) {
    const w = typeof effects.whisper === 'string'
      ? { id: effects.whisper, label: effects.whisper }
      : { ...effects.whisper };
    w.label = render(w.label, s);
    if (!s.whispers.find((x) => x.id === w.id)) {
      s.whispers.push(w);
      notes.push(`Whisper sold: “${w.label}” — you cannot say this again.`);
    }
  }

  if (effects.recruit) {
    for (const id of [].concat(effects.recruit)) {
      if (!s.companions.find((c) => c.id === id)) {
        s.companions.push({ id, revealed: false });
        notes.push('Someone agreed to come with you.');
      }
    }
  }

  if (effects.dismiss) {
    for (const id of [].concat(effects.dismiss)) {
      s.companions = s.companions.filter((c) => c.id !== id);
    }
  }

  if (effects.revealCompanion) {
    for (const id of [].concat(effects.revealCompanion)) {
      const c = s.companions.find((x) => x.id === id);
      if (c && !c.revealed) { c.revealed = true; notes.push('You know what they are now.'); }
    }
  }

  if (effects.addExperience) {
    s.experiences.push({ ...effects.addExperience });
    notes.push(`New Experience: ${effects.addExperience.name} +${effects.addExperience.bonus ?? 2}`);
  }

  if (effects.countdown) {
    const { id, tick = 1 } = effects.countdown;
    const key = `countdown_${id}`;
    s.flags[key] = (typeof s.flags[key] === 'number' ? s.flags[key] : 0) + tick;
  }

  if (effects.journal) s.journal.push(effects.journal);

  return notes;
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/* ---------- text templating --------------------------------- */

/**
 * Replaces {flagName} with the flag's value, so a choice made in
 * session one can be spoken back to the player in session four.
 * Also handles {name} and {they}/{them}/{their}.
 */
export function render(str, s) {
  if (typeof str !== 'string') return '';
  const pr = PRONOUNS[s.pronoun] || PRONOUNS.they;
  return str.replace(/\{(\w+)\}/g, (m, key) => {
    if (key === 'name') return s.name;
    if (pr[key] != null) return pr[key];
    const v = s.flags[key];
    return v == null || v === true || v === false ? m : String(v);
  });
}

const PRONOUNS = {
  they: { they: 'they', them: 'them', their: 'their', theirs: 'theirs', are: 'are', s: '' },
  she:  { they: 'she', them: 'her', their: 'her', theirs: 'hers', are: 'is', s: 's' },
  he:   { they: 'he', them: 'him', their: 'his', theirs: 'his', are: 'is', s: 's' }
};

/**
 * Story text is an array of strings, or objects with an `if` block.
 * Returns the paragraphs that should be shown for this state.
 */
export function visibleText(text, s) {
  if (!text) return [];
  return [].concat(text)
    .filter((p) => typeof p === 'string' || test(p.if, s))
    .map((p) => render(typeof p === 'string' ? p : p.text, s));
}

/* ---------- choices ----------------------------------------- */

/**
 * Filters a scene's choices against state.
 * - `requires` failing hides the choice entirely
 * - `showLocked: true` shows it greyed out with `lockedText`
 * - `once: true` hides it if its target has been visited
 * - `hideIfWhispered` hides a line you literally can no longer say
 */
export function availableChoices(scene, s) {
  if (!s.takenChoices) s.takenChoices = {};
  return (scene.choices || []).map((c, i) => ({
    ...c,
    // identity is the choice itself, not where it leads — so a hub that
    // loops back to itself can still retire its options one at a time
    __key: `${scene.__id || scene.title || '?'}#${i}`
  })).filter((c) => {
    if (c.once && s.takenChoices[c.__key]) return false;
    if (c.hideIfWhispered && s.whispers.find((w) => w.id === c.hideIfWhispered)) return false;
    if (c.requires && !test(c.requires, s)) return !!c.showLocked;
    return true;
  }).map((c) => ({
    ...c,
    locked: c.requires ? !test(c.requires, s) : false
  }));
}

export function traitMod(s, trait) {
  return s.traits[trait] ?? 0;
}

/* ---------- endings ----------------------------------------- */

/**
 * Endings are checked in order; the first whose condition passes wins.
 * Put the most specific ones first. The last should have no condition
 * so there is always a fallback.
 */
export function resolveEnding(endings, s) {
  for (const e of endings) {
    if (test(e.requires, s)) return e;
  }
  return endings[endings.length - 1] || null;
}

/* ---------- save / load ------------------------------------- */

const KEY = 'umbra.save.v1';

export function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch (_) {
    return false;
  }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (_) {}
}
