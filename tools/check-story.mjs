#!/usr/bin/env node
/* ============================================================
   Story linter. No dependencies.
     node tools/check-story.mjs
   Exits non-zero if anything is broken, so CI can gate on it.
   ============================================================ */

import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const C = { r: '\x1b[31m', y: '\x1b[33m', g: '\x1b[32m', d: '\x1b[2m', x: '\x1b[0m' };

const errors = [];
const warnings = [];

const TRAITS = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'];
const WIN_KEYS = ['critical', 'success', 'successHope', 'successFear', 'triumph', 'successFair', 'successIll'];
const LOSE_KEYS = ['fail', 'failHope', 'failFear', 'ruin', 'failFair', 'failIll'];
const OUTCOME_KEYS = [...WIN_KEYS, ...LOSE_KEYS];

function read(p) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
  } catch (e) {
    console.log(`  ${C.r}✗${C.x} ${p} — ${e.message}`);
    process.exit(1);
  }
}

/* ---------- walk one campaign ---------- */

function checkCampaign(cam) {
  const fail = (m) => errors.push(`[${cam.id}] ${m}`);
  const warn = (m) => warnings.push(`[${cam.id}] ${m}`);

  const characters = read(cam.characters).characters;
  const endings = read(cam.endings).endings;
  const roster = cam.companions ? read(cam.companions).companions : {};

  const scenes = {};
  const origin = {};
  for (const entry of cam.chapters) {
    const ch = read(entry.file);
    if (!ch.scenes) fail(`${entry.file} has no "scenes" object`);
    for (const [id, scene] of Object.entries(ch.scenes || {})) {
      if (scenes[id]) fail(`Duplicate scene id "${id}" (${origin[id]} and ${entry.file})`);
      scenes[id] = scene;
      origin[id] = entry.file;
    }
  }

  const ids = new Set(Object.keys(scenes));
  const endingIds = new Set(endings.map((e) => e.id));

  const resolves = (t) => {
    if (!t) return true;
    if (t === 'END' || t.startsWith('@')) return true;
    if (t.startsWith('ending:')) {
      if (!endingIds.has(t.slice(7))) fail(`"${t}" names an ending that doesn't exist`);
      return true;
    }
    return ids.has(t);
  };

  if (!resolves(cam.start)) fail(`start "${cam.start}" is not a scene`);

  /* collectors */
  const setFlags = new Set();
  const usedFlags = new Set();
  const sceneRefs = new Set();
  const compRefs = new Set();

  const walkEffects = (fx) => {
    if (!fx) return;
    for (const k of Object.keys(fx.flags || {})) setFlags.add(k);
    if (fx.countdown?.id) setFlags.add(`countdown_${fx.countdown.id}`);
    for (const c of [].concat(fx.recruit || [], fx.revealCompanion || [], fx.dismiss || [])) compRefs.add(c);
  };
  const walkCond = (c) => {
    if (!c) return;
    for (const k of Object.keys(c.flags || {})) usedFlags.add(k);
    for (const k of Object.keys(c.anyFlag || {})) usedFlags.add(k);
    for (const v of [].concat(c.visited || [], c.notVisited || [], c.visitedAnyOf?.scenes || [])) sceneRefs.add(v);
    for (const x of [].concat(c.hasCompanion || [], c.lacksCompanion || [])) compRefs.add(x);
    (c.any || []).forEach(walkCond);
    (c.all || []).forEach(walkCond);
    walkCond(c.not);
  };

  /* structure */
  for (const [id, sc] of Object.entries(scenes)) {
    const where = `${id} (${path.basename(origin[id])})`;

    walkEffects(sc.onEnter);
    for (const p of sc.text || []) if (typeof p === 'object') walkCond(p.if);

    if (sc.goto && !resolves(sc.goto)) fail(`${where}: goto -> "${sc.goto}" does not exist`);
    for (const r of sc.redirect || []) {
      walkCond(r.requires);
      if (!resolves(r.goto)) fail(`${where}: redirect -> "${r.goto}" does not exist`);
    }
    if (!sc.choices?.length && !sc.goto && !sc.redirect?.length) {
      fail(`${where} is a dead end: no choices, no goto, no redirect`);
    }

    for (const [i, c] of (sc.choices || []).entries()) {
      const label = `${where} choice ${i + 1} ("${String(c.text || '').slice(0, 34)}")`;
      walkEffects(c.effects);
      walkCond(c.requires);

      if (!c.text) fail(`${label}: no text`);
      if (c.showLocked && !c.requires) warn(`${label}: showLocked with no requires — it will never lock`);

      if (c.roll) {
        if (!TRAITS.includes(c.roll.trait)) fail(`${label}: unknown trait "${c.roll.trait}"`);
        if (typeof c.roll.difficulty !== 'number') fail(`${label}: roll has no numeric difficulty`);
        if (!c.outcomes || !Object.keys(c.outcomes).length) fail(`${label}: roll with no outcomes`);
        for (const [k, o] of Object.entries(c.outcomes || {})) {
          walkEffects(o.effects);
          if (!OUTCOME_KEYS.includes(k)) warn(`${label}: unknown outcome key "${k}"`);
          if (!o.goto) fail(`${label}: outcome "${k}" has no goto`);
          else if (!resolves(o.goto)) fail(`${label}: outcome "${k}" -> "${o.goto}" does not exist`);
        }
        if (!WIN_KEYS.some((k) => c.outcomes?.[k])) fail(`${label}: no success outcome`);
        if (!LOSE_KEYS.some((k) => c.outcomes?.[k])) fail(`${label}: no failure outcome`);
      } else {
        if (!c.goto) fail(`${label}: no goto and no roll`);
        else if (!resolves(c.goto)) fail(`${label}: goto -> "${c.goto}" does not exist`);
      }
    }
  }

  /* reachability */
  const seen = new Set();
  const queue = [cam.start, ...Object.keys(scenes).filter((id) => scenes[id].entry)];
  while (queue.length) {
    const id = queue.pop();
    if (!id || id === 'END' || id.startsWith('@') || id.startsWith('ending:') || seen.has(id)) continue;
    seen.add(id);
    const sc = scenes[id];
    if (!sc) continue;
    const push = (t) => { if (t) queue.push(t); };
    push(sc.goto);
    for (const r of sc.redirect || []) push(r.goto);
    for (const c of sc.choices || []) {
      push(c.goto);
      for (const o of Object.values(c.outcomes || {})) push(o.goto);
    }
  }
  for (const id of ids) if (!seen.has(id)) warn(`${id} cannot be reached from the start`);

  /* endings */
  if (!endings.length) fail('No endings defined');
  else if (endings[endings.length - 1].requires) {
    warn('The last ending has a "requires" — add a condition-free fallback');
  }
  for (const e of endings) {
    walkCond(e.requires);
    for (const p of e.text || []) if (typeof p === 'object') walkCond(p.if);
    if (!e.id) fail('An ending has no id');
    if (!e.title) fail(`Ending "${e.id}" has no title`);
  }

  /* characters */
  for (const c of characters) {
    for (const t of TRAITS) {
      if (typeof c.traits?.[t] !== 'number') fail(`Character "${c.id}" is missing trait ${t}`);
    }
    for (const k of Object.keys(c.startFlags || {})) setFlags.add(k);
    if (!c.experiences?.length) warn(`Character "${c.id}" has no Experiences`);
  }

  /* cross-references */
  for (const c of compRefs) if (!roster[c]) fail(`Companion "${c}" is referenced but not in the roster`);
  for (const v of sceneRefs) if (!ids.has(v)) fail(`A condition names scene "${v}", which does not exist`);

  const builtin = new Set(['__never', 'dead', 'faced_death', '__deathReturn']);
  for (const f of usedFlags) {
    if (!setFlags.has(f) && !builtin.has(f)) warn(`Flag "${f}" is checked but never set`);
  }

  /* density — the thing that actually tells you if a session is too short */
  let words = 0, choices = 0, dwell = 0;
  for (const sc of Object.values(scenes)) {
    for (const p of sc.text || []) words += String(typeof p === 'string' ? p : p.text || '').split(/\s+/).length;
    for (const c of sc.choices || []) { choices++; if (c.once) dwell++; }
  }
  return {
    label: cam.title || cam.id,
    scenes: ids.size, endings: endings.length, characters: characters.length,
    companions: Object.keys(roster).length,
    words, choices, dwell,
    minutes: Math.round((words * 0.42) / 200 + choices * 0.07)
  };
}

/* ---------- run ---------- */

const manifest = read('story/manifest.json');
const campaigns = manifest.campaigns || [{ id: 'main', ...manifest }];
const stats = campaigns.map(checkCampaign);

console.log('');
console.log(`${C.d}${'campaign'.padEnd(26)}${'scenes'.padStart(7)}${'words'.padStart(8)}${'dwell'.padStart(7)}${'≈play'.padStart(8)}${C.x}`);
for (const s of stats) {
  const thin = s.dwell / Math.max(s.scenes, 1) < 0.35;
  console.log(
    `${s.label.slice(0, 25).padEnd(26)}` +
    `${String(s.scenes).padStart(7)}${String(s.words).padStart(8)}` +
    `${(thin ? C.y : C.g) + String(s.dwell).padStart(7) + C.x}` +
    `${(s.minutes + 'm').padStart(8)}`
  );
}
console.log(`${C.d}dwell = optional choices that loop back. Under ~0.35 per scene reads as a corridor.${C.x}`);

if (warnings.length) {
  console.log(`\n${C.y}${warnings.length} warning${warnings.length > 1 ? 's' : ''}${C.x}`);
  warnings.forEach((w) => console.log(`  ${C.y}·${C.x} ${w}`));
}
if (errors.length) {
  console.log(`\n${C.r}${errors.length} error${errors.length > 1 ? 's' : ''}${C.x}`);
  errors.forEach((e) => console.log(`  ${C.r}✗${C.x} ${e}`));
  console.log('');
  process.exit(1);
}
console.log(`\n${C.g}✓ All campaigns sound.${C.x}\n`);
