/* ============================================================
   Echoes of the Umbra — Art
   ------------------------------------------------------------
   Picks the image for a scene, preloads what's coming next, and
   draws a procedural seal when there's no image at all.

   Art is ALWAYS optional. A scene with no art renders fine.
   That is the whole design: you can add pictures one at a time
   over months without ever breaking the game.
   ============================================================ */

import { test, render } from './engine.js';

/**
 * Resolve the art for a scene. Falls back scene -> chapter -> none.
 *
 * In a story file, `art` is either a path:
 *   "art": "art/scenes/ossuary.webp"
 *
 * …or a list of conditional options, first match wins:
 *   "art": [
 *     { "if": { "flags": { "pyreLit": true } }, "src": "art/pyre-lit.webp" },
 *     { "src": "art/pyre-dead.webp" }
 *   ]
 */
export function resolveArt(scene, chapter, state) {
  const pick = (art) => {
    if (!art) return null;
    if (typeof art === 'string') return { src: art };
    if (Array.isArray(art)) {
      const hit = art.find((o) => typeof o === 'string' || test(o.if, state));
      return hit ? (typeof hit === 'string' ? { src: hit } : hit) : null;
    }
    return art.src ? art : null;
  };

  const found = pick(scene?.art) || pick(chapter?.art);
  if (!found) return null;

  return {
    src: render(found.src, state),
    alt: found.alt ? render(found.alt, state) : (scene?.title || ''),
    // "cover" (default) fills the band; "contain" letterboxes, for maps/diagrams
    fit: found.fit || 'cover',
    // vertical focus, e.g. "top" when the subject is in the sky
    position: found.position || 'center',
    credit: found.credit || null
  };
}

/* ---------- preloading ---------------------------------------
   Fetch the art for every scene a player could reach from here,
   so the next page turn never pops. Images already requested are
   skipped; the browser cache does the rest.
----------------------------------------------------------------*/

const requested = new Set();

export function preloadNext(scene, scenes, chapterOf, state) {
  const targets = [];
  const push = (t) => { if (t && t !== 'END' && !t.startsWith('@') && !t.startsWith('ending:')) targets.push(t); };

  push(scene.goto);
  for (const r of scene.redirect || []) push(r.goto);
  for (const c of scene.choices || []) {
    push(c.goto);
    for (const o of Object.values(c.outcomes || {})) push(o.goto);
  }

  for (const id of targets.slice(0, 12)) {
    const next = scenes[id];
    if (!next) continue;
    const art = resolveArt(next, chapterOf(id), state);
    if (!art || requested.has(art.src)) continue;
    requested.add(art.src);
    const img = new Image();
    img.decoding = 'async';
    img.src = art.src;
  }
}

/* ---------- procedural seal ----------------------------------
   Scenes with no image get a deterministic line-drawn seal built
   from their id, so the game looks finished before any art exists
   and every scene keeps its own identity. Turn it off per chapter
   with "seal": false, or globally in manifest.json.
----------------------------------------------------------------*/

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function sealSVG(sceneId) {
  const h = hash(sceneId);
  const sides = 3 + (h % 7);                 // 3–9
  const inner = 3 + ((h >> 4) % 5);          // 3–7
  const rot = (h >> 8) % 360;
  const ticks = 8 + ((h >> 12) % 17);
  const rings = 1 + ((h >> 18) % 3);

  const poly = (n, r, turn) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (turn * Math.PI) / 180 - Math.PI / 2;
      pts.push(`${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)}`);
    }
    return pts.join(' ');
  };

  let tickMarks = '';
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const r1 = 44, r2 = i % 3 === 0 ? 39 : 41.5;
    tickMarks += `<line x1="${(50 + Math.cos(a) * r1).toFixed(2)}" y1="${(50 + Math.sin(a) * r1).toFixed(2)}"
      x2="${(50 + Math.cos(a) * r2).toFixed(2)}" y2="${(50 + Math.sin(a) * r2).toFixed(2)}"/>`;
  }

  let ringEls = '';
  for (let i = 0; i < rings; i++) ringEls += `<circle cx="50" cy="50" r="${46 - i * 3.5}"/>`;

  // one off-centre mark, so no two seals read as symmetrical
  const mx = 50 + Math.cos((h % 360) * Math.PI / 180) * 14;
  const my = 50 + Math.sin((h % 360) * Math.PI / 180) * 14;

  return `<svg viewBox="0 0 100 100" class="seal" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" stroke-width="0.4" vector-effect="non-scaling-stroke">
      ${ringEls}
      ${tickMarks}
      <polygon points="${poly(sides, 32, rot)}"/>
      <polygon points="${poly(inner, 20, rot + 180 / inner)}" stroke-width="0.3"/>
      <circle cx="50" cy="50" r="6.5" stroke-width="0.3"/>
      <circle cx="${mx.toFixed(2)}" cy="${my.toFixed(2)}" r="1.6" fill="currentColor" stroke="none"/>
    </g>
  </svg>`;
}
